// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The link flow's ending: the token is stored, and nobody sees it (0108 T4).
 *
 * The owner's consent and the migrator's consent share a beginning, a code
 * exchange and a callback address. They differ in exactly one place — **who may
 * see the refresh token** — and this file is that place. In the owner's ending
 * the token goes to the owner's own wizard window, because it is their
 * credential. Here it goes into the database and no further: not to the page,
 * not through a postMessage, not into a log, not into the response.
 *
 * ## The order is the security property
 *
 * **Spend the link first, store the credential second.** `spendMappingLink`
 * re-checks revocation and expiry inside its own UPDATE, so a link the owner
 * revoked while this consent was in flight claims nothing — and a consent that
 * cannot claim the link stores no credential. The other order would write a
 * credential and *then* discover the owner had said no, which is the one
 * outcome a kill switch exists to prevent.
 *
 * **Between the two, whose account it is** (0108 T8 (b), the owner's decision
 * of 2026-09-23). The account that signed in must be the one the migration
 * names, read in this same transaction, so it is the account named at the
 * moment the credential would be written. Checked AFTER the claim, so a link
 * that is dead says so first, whoever signed in; and a wrong account rolls the
 * claim back, so the link still works for the right one.
 *
 * All of it runs in ONE tenant-scoped transaction, so a failure to write the
 * credential un-spends the link rather than leaving a migrator holding a dead
 * link and a mapping holding nothing.
 *
 * ## A wrong account's token is dropped, not revoked
 *
 * It is never stored, never logged and never shown, and it goes out of scope
 * with this request. It is NOT revoked at Google, deliberately: the consent
 * asks with `include_granted_scopes`, and revoking a token that represents a
 * combined grant revokes every scope of that grant. The wrong account is often
 * one the same person is migrating on another link, through the same Google
 * application, and revoking would stop that migration. What stays behind is an
 * entry under that account's third-party access that nothing here can use.
 *
 * ## What is stored is only the migrator's half
 *
 * `{ refreshToken }` and nothing else. The client id and secret stay on the
 * connection where the owner put them; migration 0032's merge puts the two
 * halves together at build time. Copying the client here would duplicate a
 * secret for no reason and quietly detach this mapping from an owner's future
 * rotation.
 */

import type { Pool } from 'pg';
import { eq, and } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import {
  DEFAULT_MAPPING_VIEW_LINK_EXPIRY_DAYS,
  PgLedger,
  expiryFromDays,
  issueMappingLink,
  spendMappingLink,
  type LedgerDriver,
} from '@openmig/ledger';
import { SecretStore } from '@openmig/core/secret-store';
import {
  LINK_SPENT,
  log,
  organisationClosedRefusal,
  reasonPair,
  type RecordedPermission,
  type TenantId,
  withoutTrailing,
} from '@openmig/shared';
import { readOrganisationClosure } from '@openmig/managed';
import { withTenantDb } from '../../middleware/auth.ts';
import { progressPageUrl, type ProgressPageUrl } from './progress-page-url.ts';
import { holdForAGrant, namedAccount, readGrantRows, whereFromAndTo } from './grant-subject.ts';
import { liftTheHold } from './withdrawal-hold.ts';
import type { GrantProviderId, StoredSourceSecret } from '../grant-providers.ts';
import {
  signedInAccountRefusal,
  type SignedInAccount,
  type SignedInAccountRefusal,
  type SignedInAccountRefusalCode,
} from './signed-in-account.ts';

/**
 * THE AUDIT LINE (0108 T8 (d), the owner's decision of 2026-09-23: *"yes, all
 * those, so auditline, limit and report"*). What a grant is recorded under in
 * `audit_log`: which link, which account granted, and which destination; the
 * tenant and the moment are the row's own. Written in the grant's own
 * transaction, so a grant and its record commit together or not at all, for
 * `mapping-status-audit.ts`'s reason.
 */
export const GRANT_ACTION = 'mapping.granted';

/**
 * What a sign-in the ending refused is recorded under (0108 T8 (b)'s refusals).
 * WITHOUT the address that signed in: that belongs to somebody who granted
 * nothing, and `audit_log` is never pruned (`retention.ts`). The code says
 * which refusal it was, and the link which door was tried.
 */
export const GRANT_REFUSED_ACTION = 'mapping.grant_refused';

/** Who acted: a link holder, who has no user id to be recorded under. */
export const GRANT_ACTOR = 'grant-link';

/** The link the consent belonged to, as the pending state recorded it. */
export interface GrantTarget {
  readonly linkId: string;
  readonly mappingId: string;
  readonly tenantId: string;
}

/** What the person's consent brought back, as far as the ending may use it. */
export interface GrantedAccess {
  readonly refreshToken: string;
  /**
   * The account the provider says signed in, or null when it did not say
   * (0108 T8 (b)). A string is Google's verified address, as its ending has
   * always passed it; another provider passes the seam's `SignedInAccount`
   * (workplan 0171 §3.2).
   */
  readonly signedInAs: SignedInAccount | string | null;
  /** Whose sign-in this was; absent is Google, every ending before alpha.20. */
  readonly provider?: GrantProviderId;
  /**
   * What is stored beside the refresh token: Microsoft's directory
   * (`tenantId`), so a pass refreshes the token where it was granted. Never a
   * client id or secret; those stay on the connection.
   */
  readonly alsoStore?: StoredSourceSecret;
  /**
   * What the permission the provider recorded allows (workplan 0189 T15,
   * F24; ledger 0080): kept with the token, so the person's own page can say
   * it for as long as the grant stands. Absent is not known, and is kept as
   * none.
   */
  readonly permission?: RecordedPermission;
}

/**
 * WHAT IS KEPT OF THE PERMISSION, WITH A SIGN-IN'S TOKEN (workplan 0189 T15,
 * F24; ledger 0080): what the provider recorded when that is known, and
 * nothing when it is not. One function for both stores, so a migration's link
 * and a person's cannot keep different things. Each statement that writes it
 * spells its two columns out, `sourceGrantPermission` and `sourceGrantedAt`,
 * so the guard on every update of `mailbox_mapping` can read what it writes
 * (`scripts/a-test-marker-only-a-create-writes.unit.test.ts`).
 */
export function permissionKept(granted: Pick<GrantedAccess, 'permission'>): RecordedPermission | null {
  return granted.permission ?? null;
}

/** The address a grant is recorded under: the one the provider confirmed. */
export function grantedAddress(signedInAs: GrantedAccess['signedInAs']): string | null {
  return typeof signedInAs === 'string' ? signedInAs : (signedInAs?.address ?? null);
}

/** The encrypted secret a grant stores on the migration: the person's half only. */
export function grantedSecret(granted: GrantedAccess): string {
  return JSON.stringify(
    SecretStore.encryptCredentials({ ...granted.alsoStore, refreshToken: granted.refreshToken }).encrypted,
  );
}

export type GrantStoreResult =
  | { ok: true }
  | {
      ok: false;
      reason: string;
      /** The same sentence in Dutch (workplan 0145 T6); the ending shows the one it is in. */
      reasonNl: string;
      /** True when the link was left unspent, so the SAME link can be used again. */
      linkStillWorks?: boolean;
      /**
       * True when nothing reached the link at all: its organisation was closed
       * (0085 T2). Not spent, and of no use until the organisation is reopened.
       */
      linkUnused?: boolean;
    };

/**
 * Thrown inside the transaction to roll the claim back when the wrong account
 * signed in, and caught outside it. A return would commit the spent link.
 */
class AnotherAccountSignedIn extends Error {
  readonly refusal: SignedInAccountRefusal;
  constructor(refusal: SignedInAccountRefusal) {
    super('the account that signed in is not the one the migration names');
    this.refusal = refusal;
  }
}

/**
 * Record a refused sign-in, AFTER its transaction rolled back: in that
 * transaction the record would have rolled back with the claim. So it is its
 * own write, and a failure is logged rather than raised. The person has already
 * been refused and nothing was stored; a record that could not be written must
 * not turn their page into a fault.
 */
async function recordRefusedSignIn(
  source: Pool | LedgerDriver,
  target: GrantTarget,
  code: SignedInAccountRefusalCode,
): Promise<void> {
  try {
    await withTenantDb(target.tenantId, source, (db) =>
      new PgLedger(db).recordAuditEvent(target.tenantId as TenantId, {
        actor: GRANT_ACTOR,
        action: GRANT_REFUSED_ACTION,
        entity: 'mapping',
        detail: { mappingId: target.mappingId, linkId: target.linkId, refused: code },
      }),
    );
  } catch (error) {
    log.error('[api] recording a refused grant sign-in failed:', error);
  }
}

/**
 * Claim the link and store the granted token, or refuse having stored nothing.
 *
 * The refusal is deliberately the SAME sentence for a revoked link, an expired
 * one and one already spent — the same rule the store's own refusal follows,
 * and for the same reason: the person reading it cannot act on the difference,
 * and telling them the difference tells a forger which part failed.
 */
export async function storeGrantedToken(
  source: Pool | LedgerDriver,
  target: GrantTarget,
  granted: GrantedAccess,
): Promise<GrantStoreResult> {
  const encrypted = grantedSecret(granted);

  try {
    return await withTenantDb(target.tenantId, source, async (db) => {
      // A closed organisation takes no new grant (0085 T2): no token is stored,
      // a withdrawal is not lifted, and the link is not spent. Asked in this
      // transaction, before anything is written, whatever the callback asked
      // before the code exchange: a close can land in between.
      const closure = await readOrganisationClosure(db, target.tenantId);
      if (closure) {
        const refusal = organisationClosedRefusal(closure);
        return { ok: false as const, reason: refusal.en, reasonNl: refusal.nl, linkUnused: true };
      }
      const spent = await spendMappingLink(db, {
        tenantId: target.tenantId,
        linkId: target.linkId,
      });
      if (!spent) return { ok: false as const, ...reasonPair(LINK_SPENT) };

      await holdForAGrant(db, target.tenantId, 'source', [target.mappingId]);
      const rows = await readGrantRows(db, target.tenantId, target.mappingId);
      const refusal = signedInAccountRefusal(
        rows ? namedAccount(rows) : null,
        granted.signedInAs,
        granted.provider ?? 'google',
      );
      if (refusal) throw new AnotherAccountSignedIn(refusal);

      const now = new Date();
      const updated = await db
        .update(schema.mailboxMapping)
        // A new grant ends a withdrawal (0108 T8 (c), ledger migration 0063):
        // the person has given their permission again, so the account may be
        // read again, in this transaction, once the destination has a way in
        // too (`liftTheHold` below; a destination the person withdrew holds
        // the migration until they connect it again, 0174 §4.3).
        // What the provider recorded, and when, go in with the token (0189 T15).
        .set({
          sourceSecretRef: encrypted,
          sourceGrantPermission: permissionKept(granted),
          sourceGrantedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(schema.mailboxMapping.id, target.mappingId),
            eq(schema.mailboxMapping.tenantId, target.tenantId),
          ),
        )
        .returning({ id: schema.mailboxMapping.id });

      if (updated.length === 0) {
        // The mapping went away between the consent starting and finishing. Throw
        // rather than return: the transaction must roll back so the link is not
        // left spent for a grant that did not land (hard rule 9 — this is a
        // genuine fault, not a refusal, and the caller reports it as one).
        throw new Error(
          `grant ending: mapping ${target.mappingId} no longer exists for its tenant, so the ` +
            'granted credential has nowhere to go',
        );
      }

      await liftTheHold(db, target.tenantId, [target.mappingId]);

      await new PgLedger(db).recordAuditEvent(target.tenantId as TenantId, {
        actor: GRANT_ACTOR,
        action: GRANT_ACTION,
        // `entity` is the kind and the id rides in `detail`: the shape every
        // other writer uses (`mapping-status-audit.ts` says why).
        entity: 'mapping',
        detail: {
          mappingId: target.mappingId,
          linkId: target.linkId,
          // As the provider gave it: the named account, which the check just proved.
          account: grantedAddress(granted.signedInAs),
          to: (rows && whereFromAndTo(rows)?.to) ?? null,
        },
      });
      return { ok: true as const };
    });
  } catch (error) {
    // The one refusal that has to undo the claim. Everything else thrown is a
    // fault, and goes on up as one.
    if (error instanceof AnotherAccountSignedIn) {
      await recordRefusedSignIn(source, target, error.refusal.code);
      return {
        ok: false,
        reason: error.refusal.reason,
        reasonNl: error.refusal.reasonNl,
        linkStillWorks: true,
      };
    }
    throw error;
  }
}

/**
 * Mint the progress link this person keeps, AFTER their grant has landed
 * (workplan 0122 T7, ADR-0035's second lifetime).
 *
 * ## Why this is not inside `storeGrantedToken`'s transaction
 *
 * That transaction has one job and it is the valuable one: spend the link,
 * store the credential, both or neither. Folding a third statement into it
 * would mean a failure to mint a *progress page* rolls back somebody's
 * *consent* — and the consent is the thing that took them ten minutes and a
 * decision, while the page is a convenience the owner can hand over later with
 * two clicks. So this runs after the commit, and a failure here is logged and
 * swallowed: the caller renders the ending without a link rather than telling
 * somebody their permission did not take.
 *
 * Returns null on any refusal, and the two of them are different:
 *
 * - **No `WEB_URL`.** The deployment cannot say what address to build, and
 *   0095 T3's lesson is that a link built without one goes out looking exactly
 *   like a working one. The same check `viewLinkRefusal` makes for the owner.
 * - **The write failed.** Logged as ours, because it is.
 *
 * ## Why a fresh one every time, rather than reusing a live link
 *
 * There is no reusing to be had: `mapping_link` stores a sha256 and the token
 * is returned exactly once, at issue. A second grant on a second link therefore
 * mints a second progress link, both live, both revocable, both on the owner's
 * panel. That is the honest consequence of the table holding no secret, not a
 * leak — and the owner can see and revoke every one of them.
 */
export async function mintProgressLink(
  source: Pool | LedgerDriver,
  target: GrantTarget,
): Promise<ProgressPageUrl | null> {
  const base = process.env.WEB_URL === undefined ? undefined : withoutTrailing(process.env.WEB_URL, '/');
  if (!base) return null;
  try {
    const issued = await withTenantDb(target.tenantId, source, (db) =>
      issueMappingLink(db, {
        tenantId: target.tenantId,
        mappingId: target.mappingId,
        purpose: 'view',
        // Not a user id: nobody was signed in. The owner's list shows this
        // beside the links they issued themselves, so it has to say plainly
        // that this one arrived on its own.
        createdBy: 'granted-by-link',
        // The dialog's own pre-filled value, and deliberately not a second
        // number invented here: ninety days is the product's opinion about how
        // long a progress page should live, and a machine minting one knows
        // nothing the dialog does not.
        expiresAt: expiryFromDays(DEFAULT_MAPPING_VIEW_LINK_EXPIRY_DAYS),
      }),
    );
    return progressPageUrl(base, issued.token);
  } catch (error) {
    // Ours, and not worth failing their grant over. The owner can issue one.
    log.error('[api] minting a progress link after a grant failed:', error);
    return null;
  }
}
