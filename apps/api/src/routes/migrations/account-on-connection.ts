// Copyright 2026 The Ownpace authors (Apache-2.0)

import { SecretStore } from '@openmig/core/secret-store';
import { DISCOVERY_DOMAINS, isAddress, signsInToMailApart, type DiscoveryDomain } from '@openmig/shared';
import { grantProviderOfKind } from '../grant-providers.ts';
import { accountNamed, sameAccountAt, sameNamedAccount } from './signed-in-account.ts';

/**
 * WHICH ACCOUNT A CONNECTION SIGNS IN AS, for the detail route to print.
 *
 * THE DEFECT (owner, 2026-09-17): *"in the migration overview or 'Migration
 * Details' view ... it doesnt list the username within the source and username
 * within target ... please that those in this overview."* The screen printed
 * neither, and for his migration this route could not have supplied them: it
 * read the account out of the encrypted credential record alone.
 *
 * TWO PLACES, because two kinds of connection keep it in different ones:
 *
 *  - a PASSWORD kind (imap, the DAV targets) stores `{username, password}`
 *    encrypted together, so the account is in the secret;
 *  - an OAUTH kind (every Google, Microsoft and Apple row — the doors most
 *    customers now come through) has no password and stores no username at
 *    all: `sourceCredentialRecord` writes the client pair and the refresh
 *    token, and the ADDRESS goes in the connection's own config as `user`.
 *    The single Google Drive card and Dropbox kept none until 2026-12-23, so
 *    a row of either from before then may have no answer here.
 *
 * The secret first and the config second, so a row that has both answers with
 * the credential it actually signs in with. `password` is never returned by
 * the route whatever this finds; an address is not a secret, and a screen that
 * cannot say whose mailbox is being read is the one the owner met.
 */
export function accountOnConnection(
  conn: { readonly secretRef?: string | null; readonly config?: unknown } | null | undefined,
): string | undefined {
  const fromConfig = (conn?.config as { user?: unknown } | null | undefined)?.user;
  const fallback = typeof fromConfig === 'string' && fromConfig !== '' ? fromConfig : undefined;
  if (!conn?.secretRef) return fallback;
  try {
    // A secret this process cannot read is a fact for the connection card to
    // report (0094 T5), not a reason to print nothing here.
    return SecretStore.decryptCredentials(conn.secretRef).username ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * WHICH ACCOUNT ONE MIGRATION READS OR WRITES, on a connection several may share
 * (workplan 0108 T8a).
 *
 * Migration 0021's split: a connection answers *as whom do we sign in*, a
 * mapping answers *whose data*. So the mapping's own `user` (its source or
 * target override, written at create for exactly this case) wins, and the
 * connection's account answers only where the mapping names none. The run path
 * merges the override over the connection's config key by key, so this is the
 * account a pass actually uses, not the one the connection was made for.
 */
export function accountOfMapping(
  conn: { readonly secretRef?: string | null; readonly config?: unknown } | null | undefined,
  override: unknown,
): string | undefined {
  const own = (override as { user?: unknown } | null | undefined)?.user;
  if (typeof own === 'string' && own.trim() !== '') return own;
  return accountOnConnection(conn);
}

/** A name an account signs in with, and the data types that go by it. */
export interface SavedLogin {
  readonly name: string;
  readonly carries: ReadonlyArray<DiscoveryDomain>;
}

/** What a saved account is saved as, each as it reads, and null for none. */
export interface SavedAs {
  /** The address or the login it signs in with; Box names an account by a user id. */
  readonly name: string | null;
  /** Every name it goes by: that one alone, or first with another beside it (below). */
  readonly logins: ReadonlyArray<SavedLogin>;
  /** The one of them that stands beside its password or its key. */
  readonly besideTheSecret: string | null;
  /** The mailbox's own login beside that one, where a kind signs in to mail apart (0161 T1). */
  readonly mailLogin: string | null;
  /** The tenant a Microsoft account is asked at. */
  readonly tenantId: string | null;
  /** Whether a name or the tenant is stored with a character nobody can see, or a space around it. */
  readonly unseen: boolean;
}

/** These read their mailbox under the name in their settings, whichever stands beside the secret. */
const READ_AS_THEIR_SETTINGS_SAY: ReadonlySet<string> = new Set(['imap', 'o365']);

/**
 * WHAT A SAVED ACCOUNT IS SAVED AS, which *Reconnect* compares with and can put
 * right (2026-12-24; `../saved-address.ts`).
 *
 * The login beside the password first, as `accountOnConnection`, and the
 * settings where a kind keeps none there, as every sign-in does. But the
 * settings alone for the two kinds above: their login is stored and not used.
 *
 * TWO NAMES. Until that day *Reconnect* wrote another login into the
 * credentials alone, and what goes by the one in the settings stayed there: the
 * mail of an account with a password, and all but the files of a Google one
 * with a service account's key. So such an account has two, each with the data
 * types that go by it, and a change is judged for each.
 */
export function savedAs(
  conn: { readonly kind: string; readonly secretRef?: unknown; readonly config?: unknown },
): SavedAs {
  const config = (conn.config ?? {}) as Record<string, unknown>;
  let creds: Record<string, string> = {};
  try {
    if (conn.secretRef) creds = SecretStore.decryptCredentials(conn.secretRef as object);
  } catch {
    // Credentials nobody can read name nobody, as above.
  }
  const first = (...found: unknown[]) =>
    found.find((value): value is string => typeof value === 'string' && accountNamed(value) !== null) ?? null;
  const settings = first(config.user, config.mailbox, config.userId);
  const login = first(creds.username);
  const ofTheKey = creds.serviceAccountKey === undefined ? null : first(creds.subject);
  const mailApart = signsInToMailApart(conn.kind);

  const name = (READ_AS_THEIR_SETTINGS_SAY.has(conn.kind) ? (settings ?? login) : (login ?? settings)) ?? ofTheKey;
  // Where another name can stand beside that one, and what goes by it there.
  const [other, carried]: [string | null, ReadonlyArray<DiscoveryDomain>] =
    ofTheKey !== null ? [ofTheKey, ['file']] : mailApart ? [null, []] : [settings, ['email']];
  const all = DISCOVERY_DOMAINS.filter((domain) => !(mailApart && domain === 'email'));
  const named = accountNamed(name);
  const alsoNamed = accountNamed(other);
  const two = named !== null && alsoNamed !== null && alsoNamed !== named;
  const tenantId = first(config.tenantId, creds.tenantId);
  return {
    name: named,
    logins: [
      ...(named === null ? [] : [{ name: named, carries: two ? all.filter((domain) => !carried.includes(domain)) : all }]),
      ...(two ? [{ name: alsoNamed, carries: carried }] : []),
    ],
    besideTheSecret: accountNamed(ofTheKey ?? login),
    mailLogin: accountNamed(first(creds.mailUsername)),
    tenantId: accountNamed(tenantId),
    unseen: [name, other, tenantId].some((one) => one !== accountNamed(one)),
  };
}

/**
 * Whether two names are one account's, for a kind of account: Google's own fold
 * at Google, and nothing but the case of an address anywhere else. A login that
 * is no address is only itself, since a server may tell `Jan` from `jan`.
 */
export function oneSavedName(kind: string, a: string, b: string): boolean {
  if (accountNamed(a) === accountNamed(b)) return true;
  if (!isAddress(a) || !isAddress(b)) return false;
  const provider = grantProviderOfKind(kind)?.id;
  return provider === undefined ? sameAccountAt(a, { address: b, confirmed: true }) : sameNamedAccount(provider, a, b);
}
