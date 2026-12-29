// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE MICROSOFT'S NEW REFRESH TOKEN IS KEPT (ADR-0052, amended 2026-12-22;
 * 0006 §AG).
 *
 * Microsoft answers every refresh-token redemption with a new refresh token,
 * does not revoke the old one on use, and asks that the old one be dropped;
 * for a confidential client each lasts 90 days, which cannot be configured
 * (learn.microsoft.com, "Refresh tokens in the Microsoft identity platform",
 * updated 2026-12-10, read 2026-12-22). A pass starts from the token stored
 * where the grant is kept, so until this a person's grant stopped working 90
 * days after their consent, however often their sync had run since.
 *
 * So a pass stores the successor where the token it redeemed was read:
 *
 * - THE MIGRATION'S OWN GRANT (`mailbox_mapping.source_secret_ref`) when its
 *   record carries a refresh token: the person's consent through a link,
 *   which wins over the connection's, key by key (`sourceCredentialsFor`);
 * - otherwise THE CONNECTION'S (`connection.secret_ref`), for an account
 *   connected with a consent of its own.
 *
 * ## Only over the very token it succeeded
 *
 * Under the row's lock (`SELECT … FOR UPDATE`) the stored record is
 * decrypted, and the successor is written only while the record's refresh
 * token is still the one this pass redeemed, by an UPDATE that also compares
 * the ciphertext it read. Anything else stores nothing:
 *
 * - a grant WITHDRAWN (the migration's secret emptied, `grant_withdrawn_at`
 *   set), or a token removed from the record: `gone`, never written back, so
 *   a pass that was running when the person took their grant back cannot
 *   give it back to itself;
 * - a grant REPLACED by a new consent, or moved on by another pass that
 *   redeemed the same token first: `moved_on`, and the newer token stays.
 *
 * Unlike Cirrux's store (`cirrux-grant-store.ts`), no lock is held across the
 * call to Microsoft: Microsoft retires no token on use, so two passes that
 * redeem the same token both succeed, and the first to store moves the row on.
 *
 * Only the one key is replaced; every other key of the record stays as it
 * was, encrypted again through `SecretStore`, the one credential store
 * (ADR-0037). No token is logged, and no error text that could carry a
 * query's parameters.
 *
 * ## It is the same grant, so what was recorded of it stays
 *
 * A migration's row keeps beside the token what the provider recorded for
 * the grant and when the person gave it (ledger 0080; workplan 0189 T15),
 * and the person's own page says the first. The database empties both when a
 * statement replaces the token and names neither: that is how a build from
 * before those columns stores a NEW sign-in, and the two cannot be told
 * apart by the statement. A rotation is the same grant under a new token, so
 * both are read under the row's lock and written back in the same
 * transaction, in a statement that does not name the token.
 */

import { and, eq } from 'drizzle-orm';
import type { Pool } from 'pg';
import { connection as connectionTable, mailboxMapping, withTenant, type LedgerDriver } from '@openmig/ledger';
import { SecretStore } from '@openmig/core/secret-store';
import { log } from '@openmig/shared';

/** The key a stored Microsoft grant keeps its refresh token under, on both rows. */
export const MICROSOFT_REFRESH_TOKEN_KEY = 'refreshToken';

/** Where the refresh token a pass redeems was read from. */
export type MicrosoftGrantHome =
  | { readonly at: 'mapping'; readonly mappingId: string }
  | { readonly at: 'connection'; readonly connectionId: string };

/** What storing a successor found under the row's lock. */
export type SuccessorKept =
  /** The row held the token redeemed; the successor replaced it. */
  | 'stored'
  /** The row holds another token now: a new consent, or another pass first. Nothing written. */
  | 'moved_on'
  /** No grant to write to: withdrawn, removed, or the row gone. Nothing written. */
  | 'gone';

const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/**
 * The home of the refresh token in a pass's merged credentials: the
 * migration's own grant when its record has one, else the connection's when
 * its own record has one, else none (an application flow, a password).
 *
 * `connectionCreds` is the connection's record as decrypted from its
 * `secret_ref`, before anything is merged over it. Credentials a connection
 * keeps unencrypted in its config (a test row) have no row to be written to,
 * and the caller passes none.
 */
export function microsoftGrantHome(
  ids: { readonly mappingId: string; readonly connectionId: string },
  connectionCreds: Readonly<Record<string, string>> | undefined,
  mappingSecretRef: string | null | undefined,
): MicrosoftGrantHome | undefined {
  if (mappingSecretRef) {
    const own = SecretStore.decryptCredentials(mappingSecretRef);
    if (nonEmpty(own[MICROSOFT_REFRESH_TOKEN_KEY])) return { at: 'mapping', mappingId: ids.mappingId };
  }
  if (connectionCreds && nonEmpty(connectionCreds[MICROSOFT_REFRESH_TOKEN_KEY])) {
    return { at: 'connection', connectionId: ids.connectionId };
  }
  return undefined;
}

/** The record with the successor in place of the token redeemed, or why not. */
function successorRecord(read: string, redeemed: string, successor: string): string | 'moved_on' | 'gone' {
  const creds = SecretStore.decryptCredentials(read);
  const stored = creds[MICROSOFT_REFRESH_TOKEN_KEY];
  if (!nonEmpty(stored)) return 'gone';
  if (stored !== redeemed) return 'moved_on';
  return JSON.stringify(
    SecretStore.encryptCredentials({ ...creds, [MICROSOFT_REFRESH_TOKEN_KEY]: successor }).encrypted,
  );
}

/**
 * Store Microsoft's successor where the token it succeeded was read, in one
 * transaction in the organisation's scope, under the row's lock. See the
 * module's header for what is written and when nothing is.
 */
export async function keepMicrosoftSuccessor(
  pool: Pool | LedgerDriver,
  tenantId: string,
  home: MicrosoftGrantHome,
  redeemed: string,
  successor: string,
): Promise<SuccessorKept> {
  return withTenant(pool, tenantId, async (db) => {
    if (home.at === 'mapping') {
      const rows = await db
        .select({
          secretRef: mailboxMapping.sourceSecretRef,
          withdrawnAt: mailboxMapping.grantWithdrawnAt,
          permission: mailboxMapping.sourceGrantPermission,
          grantedAt: mailboxMapping.sourceGrantedAt,
        })
        .from(mailboxMapping)
        .where(and(eq(mailboxMapping.id, home.mappingId), eq(mailboxMapping.tenantId, tenantId)))
        .for('update');
      const row = rows[0];
      if (!row || !row.secretRef || row.withdrawnAt !== null) return 'gone';
      const next = successorRecord(row.secretRef, redeemed, successor);
      if (next === 'gone' || next === 'moved_on') return next;
      const written = await db
        .update(mailboxMapping)
        .set({ sourceSecretRef: next })
        .where(
          and(
            eq(mailboxMapping.id, home.mappingId),
            eq(mailboxMapping.tenantId, tenantId),
            eq(mailboxMapping.sourceSecretRef, row.secretRef),
          ),
        )
        .returning({ id: mailboxMapping.id });
      if (written.length !== 1) return 'moved_on';
      // The same grant under a new token: what was recorded of it is written
      // back (the header's last section). Nothing to write where it had none.
      if (row.permission !== null || row.grantedAt !== null) {
        await db
          .update(mailboxMapping)
          .set({ sourceGrantPermission: row.permission, sourceGrantedAt: row.grantedAt })
          .where(and(eq(mailboxMapping.id, home.mappingId), eq(mailboxMapping.tenantId, tenantId)));
      }
      return 'stored';
    }
    const rows = await db
      .select({ secretRef: connectionTable.secretRef })
      .from(connectionTable)
      .where(and(eq(connectionTable.id, home.connectionId), eq(connectionTable.tenantId, tenantId)))
      .for('update');
    const row = rows[0];
    if (!row || !row.secretRef) return 'gone';
    const next = successorRecord(row.secretRef, redeemed, successor);
    if (next === 'gone' || next === 'moved_on') return next;
    const written = await db
      .update(connectionTable)
      .set({ secretRef: next })
      .where(
        and(
          eq(connectionTable.id, home.connectionId),
          eq(connectionTable.tenantId, tenantId),
          eq(connectionTable.secretRef, row.secretRef),
        ),
      )
      .returning({ id: connectionTable.id });
    return written.length === 1 ? 'stored' : 'moved_on';
  });
}

/** The words a log line says a successor was not stored in. */
const NOT_STORED: Readonly<Record<Exclude<SuccessorKept, 'stored'>, string>> = {
  moved_on: 'a newer one is stored already, from a new consent or another pass, and stays',
  gone: 'the grant is no longer there (withdrawn or removed), and is not written back',
};

/** An error's database code, never its message: a failed query's text can carry its parameters. */
function errorCode(err: unknown): string {
  const own = (err as { code?: unknown } | null)?.code;
  const cause = (err as { cause?: { code?: unknown } } | null)?.cause?.code;
  const code = typeof own === 'string' ? own : typeof cause === 'string' ? cause : undefined;
  return code ? `database code ${code}` : err instanceof Error ? err.name : 'an unknown error';
}

/**
 * The `keepSuccessor` a pass hands Microsoft's token provider
 * (`TokenProviderConfig.keepSuccessor`): it stores the successor and says in
 * one line, without the token, when it did not. It never throws; a failure is
 * a warning, and the pass goes on with the successor in memory, the stored
 * token still valid until its own 90 days end.
 */
export function microsoftSuccessorKeeper(
  pool: Pool | LedgerDriver,
  tenantId: string,
  home: MicrosoftGrantHome,
): (successor: string, redeemed: string) => Promise<void> {
  const whose = home.at === 'mapping' ? `migration ${home.mappingId}` : `account ${home.connectionId}`;
  return async (successor, redeemed) => {
    try {
      const kept = await keepMicrosoftSuccessor(pool, tenantId, home, redeemed, successor);
      if (kept !== 'stored') log.info(`[grant] Microsoft's new refresh token for ${whose} was not stored: ${NOT_STORED[kept]}.`);
    } catch (err) {
      log.warn(
        `[grant] Microsoft's new refresh token for ${whose} could not be stored (${errorCode(err)}). ` +
          'The pass goes on with it; the stored one stays valid until its own 90 days end.',
      );
    }
  };
}
