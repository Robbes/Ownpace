// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE SIGN-IN CAME BACK TO A MEMBER'S OWN DOOR (2026-12-23; workplan 0108
 * T8 (e)).
 *
 * *Connect with Google*, *Microsoft* and *Dropbox*: the page names an account,
 * a window signs in, and the sign-in is saved under the name. Nobody compared
 * the two. Google Drive and Tasks, and everything at Microsoft and Dropbox,
 * read the account that SIGNED IN, whatever address stands beside it, so
 * somebody preparing a relative's move in a browser of their own could copy
 * their own files into the relative's new account while every screen named the
 * relative. A grant link has asked since 2026-09-23 (`signed-in-account.ts`);
 * this asks at the member's own door, by the same rules.
 *
 * ## Three answers
 *
 * - `same`: the named account signed in. Saved at once, as before.
 * - `another`: two addresses that are two accounts. Nothing is handed back and
 *   nothing is saved; the window and the page say who signed in, who was
 *   named, and what to do.
 * - `to_check`: nobody can tell. The sign-in is handed back, and the page says
 *   what is known and saves nothing until the person presses its button.
 *
 * ## Why this door does not refuse what a link refuses
 *
 * A link's check keeps out somebody the link was forwarded to, so where the
 * provider confirms nobody, a link refuses. Here the one who signs in is the
 * member, who may save any sign-in they hold and can paste one by hand. The
 * check is against a mistake, and a mistake is prevented by saying it. A
 * refusal would leave a person whose provider, or whose own app there, does
 * not say who signed in with no way to connect anything at all. So here:
 *
 * - an address the provider has not verified (Dropbox says so) still says
 *   which account this is. It proves nothing about who owns the address, which
 *   is a link's question and not this one's;
 * - a name that is no address is not compared. Microsoft's may be a phone
 *   number, and an account may have been saved under a name;
 * - an account saved without an address of its own is not refused for want of
 *   one: `OwnAccount.from` says which.
 */

import { and, eq } from 'drizzle-orm';
import type { Response } from 'express';
import { z } from 'zod';
import * as schema from '@openmig/ledger';
import { isAddress, log, messagePair, type Bilingual } from '@openmig/shared';
import { getDbPool, withTenantDb } from '../../middleware/auth.ts';
import { writeRefusal } from '../../write-refusal.ts';
import { grantProviderOfKind } from '../grant-providers.ts';
import { oneSavedName, savedAs } from './account-on-connection.ts';
import { PROVIDER_NAME, consentResultPage, type ConsentLocale, type ForThePage } from './google-consent.ts';
import { accountNamed, signedInAccountRefusal, type SignedInAccount } from './signed-in-account.ts';

/** The providers a member's own consent signs in at. */
export type OwnProviderId = keyof typeof PROVIDER_NAME;

/** Whose account a member's own consent is for, kept on the pending consent. */
export interface OwnAccount {
  /** What the sign-in is compared with, or null when nothing names an account. */
  readonly named: string | null;
  /**
   * - `form`: an account being added, by what its form says. And *Reconnect*
   *   with another address typed in the panel's box (2026-12-24): whoever signs
   *   in has to be that one, and the door that saves it says whether the
   *   account may change to it (`../saved-address.ts`).
   * - `saved`: *Reconnect*, by the saved account's own address.
   * - `unnamed`: *Reconnect* on an account saved without an address. A Dropbox
   *   account and the single Google Drive card kept none until 2026-12-23.
   *   Compared with what the panel's box says, and never called the same: the
   *   box is the person's word, not the account's. The door that saves it asks
   *   the sign-in the account has as well (`../saved-address.ts`).
   */
  readonly from: 'form' | 'saved' | 'unnamed';
  /**
   * *Reconnect*: the saved account itself, which the window's answer names. A
   * page can have two of them open, and a window is one per provider.
   */
  readonly connectionId?: string;
}

/** What the three authorize calls send of the account, beside the client and the language. */
export const OWN_ACCOUNT_FIELDS = {
  /** The address in the form, or in *Reconnect*'s panel. */
  account: z.string().max(320).optional(),
  /** *Reconnect*: the saved account this sign-in is for. */
  connectionId: z.string().uuid().optional(),
};

/** No account was named: the page before this change, still open, or a caller of the API. */
export const ACCOUNT_REQUIRED: Bilingual = {
  en:
    'Fill in the username of the account first: the sign-in is compared with it. If it is ' +
    'filled in, reload this page and try again.',
  nl:
    'Vul eerst de gebruikersnaam van het account in: de aanmelding wordt daarmee vergeleken. Is ' +
    'die al ingevuld, laad deze pagina dan opnieuw en probeer het nog eens.',
};

let _pool: ReturnType<typeof getDbPool> | null = null;
function pool(): ReturnType<typeof getDbPool> {
  if (!_pool) _pool = getDbPool();
  return _pool;
}

/**
 * Whose account the consent about to begin is for, or null once the refusal
 * is answered. *Reconnect* names the saved account by its id, and its address
 * is read here, inside the organisation, so the page cannot name another.
 */
export async function ownAccountFor(
  res: Response,
  tenantId: string | undefined,
  provider: OwnProviderId,
  asked: { readonly account?: string | undefined; readonly connectionId?: string | undefined },
): Promise<OwnAccount | null> {
  const typed = accountNamed(asked.account);
  const { connectionId } = asked;
  if (connectionId === undefined) {
    if (typed !== null) return { named: typed, from: 'form' };
    writeRefusal(res, 400, { error: 'account_required', ...messagePair(ACCOUNT_REQUIRED) });
    return null;
  }
  const rows =
    tenantId === undefined
      ? []
      : await withTenantDb(tenantId, pool(), (db) =>
          db
            .select({
              role: schema.connection.role,
              kind: schema.connection.kind,
              config: schema.connection.config,
              secretRef: schema.connection.secretRef,
            })
            .from(schema.connection)
            .where(and(eq(schema.connection.id, connectionId), eq(schema.connection.tenantId, tenantId))),
        );
  const row = rows[0];
  if (row?.role !== 'source' || grantProviderOfKind(row.kind)?.id !== provider) {
    writeRefusal(res, 404, { error: 'connection_not_found', message: 'No such connection.' });
    return null;
  }
  return { ...savedAccount(row, typed), connectionId };
}

/**
 * A saved account's own address; the one typed in its place, where that is
 * another; or, where it has none, what was typed beside it.
 */
export function savedAccount(
  row: { readonly kind: string; readonly secretRef?: string | null; readonly config?: unknown },
  typed: string | null | undefined,
): OwnAccount {
  const saved = savedAs(row).name;
  const box = accountNamed(typed);
  if (saved === null) return { named: box, from: 'unnamed' };
  if (box !== null && isAddress(box) && !oneSavedName(row.kind, saved, box)) return { named: box, from: 'form' };
  return { named: saved, from: 'saved' };
}

/**
 * The named account as an address for Google to offer first, where it is one.
 * Dropbox takes none, and Microsoft asks which account instead
 * (`microsoft-consent.ts`).
 */
export function offeredFirst(own: OwnAccount): { readonly loginHint?: string } {
  return own.named !== null && isAddress(own.named) ? { loginHint: own.named } : {};
}

/**
 * Ask the provider who signed in. A fault while asking is logged and answered
 * as not told, which the page says: it is not another account, and it does
 * not stop a sign-in at this door (the header says why).
 */
export async function askedWho(
  provider: OwnProviderId,
  ask: () => Promise<SignedInAccount | null>,
): Promise<SignedInAccount | null> {
  try {
    return await ask();
  } catch (error) {
    log.warn(`[api] ${PROVIDER_NAME[provider]} could not be asked who signed in at a member's own door:`, error);
    return null;
  }
}

/** What a member's own sign-in turned out to be (the header's three answers). */
export type OwnSignIn =
  | {
      readonly verdict: 'same' | 'to_check';
      /** Who signed in, as the provider names them, or null when it did not say. */
      readonly signedInAs: string | null;
      readonly named: string | null;
      /**
       * The provider named the account that was named. Always so for `same`; for
       * `to_check` where that name was only the box's word (`unnamed`).
       */
      readonly isNamed: boolean;
    }
  | { readonly verdict: 'another'; readonly signedInAs: string; readonly named: string };

/** Compare the account that signed in with the one that was named, by the link's own rules. */
export function compareOwnSignIn(
  provider: OwnProviderId,
  own: OwnAccount,
  who: SignedInAccount | null,
): OwnSignIn {
  const { named } = own;
  const signedInAs = who?.address ?? null;
  if (who === null || ![who.address, ...(who.alsoKnownAs ?? [])].some(isAddress)) {
    return { verdict: 'to_check', signedInAs, named, isNamed: false };
  }
  const refusal = signedInAccountRefusal(named, { ...who, confirmed: true }, provider);
  if (named !== null && refusal?.code === 'another_account') {
    return { verdict: 'another', signedInAs: who.address, named };
  }
  const isNamed = refusal === null;
  return { verdict: isNamed && own.from !== 'unnamed' ? 'same' : 'to_check', signedInAs, named, isNamed };
}

/**
 * Somebody signed in with another account than the one that was named: who,
 * which, and what to do about it. For the window, the page behind it, and the
 * doors that save a sign-in. The Dutch is a proposal the owner reads.
 */
export function anotherAccountSignedIn(
  provider: OwnProviderId,
  own: OwnAccount,
  { signedInAs, named }: { readonly signedInAs: string; readonly named: string },
): Bilingual {
  const name = PROVIDER_NAME[provider];
  // Dropbox cannot be told an account, and offers the one this browser is
  // signed in to, so pressing again alone would bring the same one back.
  const first =
    provider === 'dropbox'
      ? { en: `Sign out of ${name} in this browser first. `, nl: `Meld u in deze browser eerst af bij ${name}. ` }
      : { en: '', nl: '' };
  const again = {
    en: `${first.en}Press Connect with ${name} again and sign in as ${named}.`,
    nl: `${first.nl}Druk opnieuw op Verbinden met ${name} en meld u aan als ${named}.`,
  };
  if (own.from === 'saved') {
    // The two reasons to meet this, and what each needs: the address was wrong
    // from the start (2026-12-24), or this is somebody else's.
    return {
      en:
        `You signed in to ${name} as ${signedInAs}, but this account is ${named}. Nothing was ` +
        `replaced: the sign-in it had is still there. ${again.en} Is ${named} a typing mistake, or ` +
        `another address of the same account? Then fill in ${signedInAs} as the username first. Is ` +
        `${signedInAs} another account? Then add it as an account of its own.`,
      nl:
        `U hebt zich bij ${name} aangemeld als ${signedInAs}, maar dit account is ${named}. Er is ` +
        `niets vervangen: de aanmelding die het had, is er nog. ${again.nl} Is ${named} een tikfout, ` +
        `of een ander adres van hetzelfde account? Vul dan eerst ${signedInAs} in als gebruikersnaam. ` +
        `Is ${signedInAs} een ander account? Voeg dat dan toe als apart account.`,
    };
  }
  return {
    en:
      `You signed in to ${name} as ${signedInAs}, but the username you filled in is ${named}. ` +
      `Nothing was saved. ${again.en} If you meant ${signedInAs}, fill that in as the username.`,
    nl:
      `U hebt zich bij ${name} aangemeld als ${signedInAs}, maar als gebruikersnaam hebt u ` +
      `${named} ingevuld. Er is niets opgeslagen. ${again.nl} Bedoelde u ${signedInAs}, vul dat ` +
      'dan in als gebruikersnaam.',
  };
}

/**
 * How a member's own consent ends, at any of the three: the page that hands
 * the sign-in back, or, for another account's, the sentence its callback
 * refuses with, in the window and on the page behind it.
 *
 * Another account's token goes out of scope here. It is not revoked, for the
 * reason a link's is not (`grant-ending.ts`): it may be one grant with a
 * sign-in the same person uses in another migration.
 */
export function ownEnding(p: {
  readonly provider: OwnProviderId;
  /** From the pending consent; absent reads as an account nothing names. */
  readonly own: OwnAccount | undefined;
  readonly who: SignedInAccount | null;
  readonly granted: { readonly refreshToken: string; readonly grantedScopes: ReadonlyArray<string> };
  readonly webOrigin: string | undefined;
  readonly locale: ConsentLocale | undefined;
  /** The state the consent was begun with: which press this answers. */
  readonly state: string;
}):
  | { readonly ok: true; readonly html: string }
  | { readonly ok: false; readonly said: Bilingual; readonly toThePage: ForThePage } {
  const own: OwnAccount = p.own ?? { named: null, from: 'unnamed' };
  const { connectionId } = own;
  const signIn = compareOwnSignIn(p.provider, own, p.who);
  if (signIn.verdict === 'another') {
    // No address: they are two people's, and the log keeps them longer than the page does.
    log.warn(`[api] a Connect with ${PROVIDER_NAME[p.provider]} was signed in with another account than the one named; nothing was kept`);
    const said = anotherAccountSignedIn(p.provider, own, signIn);
    return { ok: false, said, toThePage: { said, connectionId } };
  }
  return {
    ok: true,
    html: consentResultPage({
      provider: p.provider,
      state: p.state,
      ...(p.webOrigin === undefined ? {} : { webOrigin: p.webOrigin }),
      ...(p.locale === undefined ? {} : { locale: p.locale }),
      outcome: {
        ok: true,
        refreshToken: p.granted.refreshToken,
        grantedScopes: p.granted.grantedScopes,
        signIn,
        connectionId,
      },
    }),
  };
}
