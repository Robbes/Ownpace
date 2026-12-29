// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The cases migration 0080 is held to, written once and run twice: on PGlite
 * in `what-a-sign-in-recorded.unit.test.ts`, which every pull request runs, and
 * on a real Postgres in `what-a-sign-in-recorded.integration.test.ts`. The
 * appliance applies the ledger chain on either, so a CHECK or a trigger that
 * one of them reads differently is a rule one edition has and the other has
 * not (as `the-marker-column.ts` says of 0070).
 *
 * What is held: the three words the column takes, and that the two facts of a
 * grant never describe another token than the one beside them. A statement
 * that replaces or empties the token without naming either fact is how a
 * build from before the columns writes, and how a rollback's replay does; the
 * database empties both then, so no page says *read-only* about a sign-in
 * nobody recorded as that.
 *
 * Each case makes its own organisation, with ids drawn fresh, so a database
 * the integration tier shares with other files is never read for someone
 * else's rows.
 */

import { randomUUID } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { runAsHolder, type LedgerConnection } from '../driver.ts';

/** What the cases need from the database under test. */
export interface RecordedDatabase {
  /** A connection to run statements on; released by the case that took it. */
  acquire(): Promise<LedgerConnection>;
}

/** What the row holds of its grant. */
interface Held {
  readonly token: string | null;
  readonly permission: string | null;
  readonly at: string | null;
}

/** One organisation with a migration that holds no grant yet. */
async function aMigration(conn: LedgerConnection): Promise<{ tenant: string; mapping: string }> {
  const tenant = randomUUID();
  const connection = randomUUID();
  await conn.query(`INSERT INTO tenant (id, name) VALUES ($1, 'recorded cases')`, [tenant]);
  await conn.query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name)
     VALUES ($1, $2, 'source', 'imap', 'source')`,
    [connection, tenant],
  );
  const mailbox = await conn.query<{ id: string }>(
    `INSERT INTO mailbox (tenant_id, connection_id, external_id, kind)
     VALUES ($1, $2, $3, 'user') RETURNING id`,
    [tenant, connection, `owner-${tenant}@example.test`],
  );
  const made = await conn.query<{ id: string }>(
    `INSERT INTO mailbox_mapping (tenant_id, source_mailbox_id, target_folder_prefix)
     VALUES ($1, $2, $3) RETURNING id`,
    [tenant, mailbox.rows[0]!.id, `prefix-${randomUUID()}`],
  );
  return { tenant, mapping: made.rows[0]!.id };
}

async function heldBy(conn: LedgerConnection, mapping: string): Promise<Held> {
  const rows = await conn.query<{ token: string | null; permission: string | null; at: string | null }>(
    `SELECT source_secret_ref AS token,
            source_grant_permission AS permission,
            to_char(source_granted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at
       FROM mailbox_mapping WHERE id = $1`,
    [mapping],
  );
  return rows.rows[0]!;
}

/** A sign-in as this build stores it: the token with both facts, in one statement. */
async function aSignIn(
  conn: LedgerConnection,
  mapping: string,
  token: string,
  permission: string | null,
  at: string,
): Promise<void> {
  await conn.query(
    `UPDATE mailbox_mapping
        SET source_secret_ref = $2, source_grant_permission = $3, source_granted_at = $4::timestamptz, updated_at = now()
      WHERE id = $1`,
    [mapping, token, permission, at],
  );
}

const FIRST = '2026-12-29T10:00:00Z';
const LATER = '2026-12-29T11:30:00Z';
const NOTHING: Held = { token: null, permission: null, at: null };

/** The CHECK's refusal, by name: Postgres and PGlite both say which constraint. */
const CHECK_REFUSAL = /mailbox_mapping_source_grant_permission_check/;

export function whatASignInRecorded(database: RecordedDatabase): void {
  async function withConnection<T>(work: (conn: LedgerConnection) => Promise<T>): Promise<T> {
    const conn = await database.acquire();
    try {
      return await runAsHolder(conn, () => work(conn));
    } finally {
      conn.release();
    }
  }

  describe('a migration nobody signed in for', () => {
    it('reads nothing for either fact', () =>
      withConnection(async (conn) => {
        const { mapping } = await aMigration(conn);
        expect(await heldBy(conn, mapping)).toEqual(NOTHING);
      }));
  });

  describe('what the permission allows', () => {
    it.each(['read-only', 'allows-changes', 'widened'])('keeps %s as it was written, with the moment', (word) =>
      withConnection(async (conn) => {
        const { mapping } = await aMigration(conn);
        await aSignIn(conn, mapping, 'token-1', word, FIRST);
        expect(await heldBy(conn, mapping)).toEqual({ token: 'token-1', permission: word, at: FIRST });
      }));

    it.each([
      ['another word', 'read-write'],
      ['the word in capitals', 'Read-only'],
      ['the word with a space after it', 'read-only '],
      ['nothing at all', ''],
    ])('refuses %s, at the CHECK', (_what, word) =>
      withConnection(async (conn) => {
        const { mapping } = await aMigration(conn);
        await expect(aSignIn(conn, mapping, 'token-1', word, FIRST)).rejects.toThrow(CHECK_REFUSAL);
        expect(await heldBy(conn, mapping)).toEqual(NOTHING);
      }));

    it('keeps the moment with no word: a password is recorded by no provider', () =>
      withConnection(async (conn) => {
        const { mapping } = await aMigration(conn);
        await aSignIn(conn, mapping, 'password-1', null, FIRST);
        expect(await heldBy(conn, mapping)).toEqual({ token: 'password-1', permission: null, at: FIRST });
      }));
  });

  describe('the two facts are of the token beside them, and of no other', () => {
    it('a second sign-in that writes both replaces both, the same word or another', () =>
      withConnection(async (conn) => {
        const { mapping } = await aMigration(conn);
        await aSignIn(conn, mapping, 'token-1', 'read-only', FIRST);

        await aSignIn(conn, mapping, 'token-2', 'read-only', LATER);
        expect(await heldBy(conn, mapping)).toEqual({ token: 'token-2', permission: 'read-only', at: LATER });

        await aSignIn(conn, mapping, 'token-3', 'widened', LATER);
        expect(await heldBy(conn, mapping)).toEqual({ token: 'token-3', permission: 'widened', at: LATER });

        // A password typed where a sign-in was: the word goes, the moment is new.
        await aSignIn(conn, mapping, 'password-4', null, FIRST);
        expect(await heldBy(conn, mapping)).toEqual({ token: 'password-4', permission: null, at: FIRST });
      }));

    // How a build from before these columns stores a sign-in (ADR-0017: it
    // runs on this schema). Left alone, *read-only* would stand beside a
    // sign-in the provider may have recorded as more.
    it('a statement that replaces the token and names neither empties both', () =>
      withConnection(async (conn) => {
        const { mapping } = await aMigration(conn);
        await aSignIn(conn, mapping, 'token-1', 'read-only', FIRST);

        await conn.query(`UPDATE mailbox_mapping SET source_secret_ref = 'token-2', updated_at = now() WHERE id = $1`, [
          mapping,
        ]);

        expect(await heldBy(conn, mapping)).toEqual({ token: 'token-2', permission: null, at: null });
      }));

    // How that build takes access back, and how a rollback's replay does
    // (`deploy/compose/copy-before-update.sh`, step 5).
    it('a statement that empties the token and names neither empties both', () =>
      withConnection(async (conn) => {
        const { mapping } = await aMigration(conn);
        await aSignIn(conn, mapping, 'token-1', 'allows-changes', FIRST);

        await conn.query(
          `UPDATE mailbox_mapping SET source_secret_ref = NULL, grant_withdrawn_at = now() WHERE id = $1`,
          [mapping],
        );

        expect(await heldBy(conn, mapping)).toEqual(NOTHING);
      }));

    it('no statement leaves a fact beside no token, whatever it names', () =>
      withConnection(async (conn) => {
        const { mapping } = await aMigration(conn);
        // Written where there is no token at all.
        await conn.query(
          `UPDATE mailbox_mapping SET source_grant_permission = 'read-only', source_granted_at = $2::timestamptz WHERE id = $1`,
          [mapping, FIRST],
        );
        expect(await heldBy(conn, mapping)).toEqual(NOTHING);

        // The token emptied in a statement that names one of them and keeps it.
        await aSignIn(conn, mapping, 'token-1', 'read-only', FIRST);
        await conn.query(
          `UPDATE mailbox_mapping SET source_secret_ref = NULL, source_granted_at = $2::timestamptz WHERE id = $1`,
          [mapping, LATER],
        );
        expect(await heldBy(conn, mapping)).toEqual(NOTHING);
      }));

    // A Microsoft rotation: the same grant under a new token. It replaces the
    // token, which empties both, and writes them back under the row's lock
    // (`microsoft-grant-keeper.ts`).
    it('both can be written back in a statement that does not name the token', () =>
      withConnection(async (conn) => {
        const { mapping } = await aMigration(conn);
        await aSignIn(conn, mapping, 'token-1', 'read-only', FIRST);
        await conn.query(`UPDATE mailbox_mapping SET source_secret_ref = 'token-2' WHERE id = $1`, [mapping]);

        await conn.query(
          `UPDATE mailbox_mapping SET source_grant_permission = 'read-only', source_granted_at = $2::timestamptz WHERE id = $1`,
          [mapping, FIRST],
        );

        expect(await heldBy(conn, mapping)).toEqual({ token: 'token-2', permission: 'read-only', at: FIRST });
      }));

    it('every other update of the row leaves them, and one that sets the token to itself', () =>
      withConnection(async (conn) => {
        const { mapping } = await aMigration(conn);
        await aSignIn(conn, mapping, 'token-1', 'widened', FIRST);

        await conn.query(
          `UPDATE mailbox_mapping
              SET status = 'paused', name = 'renamed', schedule = '0 * * * *', updated_at = now()
            WHERE id = $1`,
          [mapping],
        );
        await conn.query(`UPDATE mailbox_mapping SET source_secret_ref = source_secret_ref WHERE id = $1`, [mapping]);
        await conn.query(`UPDATE mailbox_mapping SET source_secret_ref = 'token-1', updated_at = now() WHERE id = $1`, [
          mapping,
        ]);

        expect(await heldBy(conn, mapping)).toEqual({ token: 'token-1', permission: 'widened', at: FIRST });
      }));

    it('holds for the request path too, in the organisation’s own scope', () =>
      withConnection(async (conn) => {
        const { tenant, mapping } = await aMigration(conn);
        await aSignIn(conn, mapping, 'token-1', 'read-only', FIRST);
        await conn.query('BEGIN');
        try {
          await conn.query('SET LOCAL ROLE app_user');
          await conn.query("SELECT set_config('app.current_tenant', $1, true)", [tenant]);
          await conn.query(`UPDATE mailbox_mapping SET source_secret_ref = 'token-2' WHERE id = $1`, [mapping]);
          await conn.query('COMMIT');
        } catch (error) {
          await conn.query('ROLLBACK');
          throw error;
        }
        expect(await heldBy(conn, mapping)).toEqual({ token: 'token-2', permission: null, at: null });
      }));

    it('leaves a new row as it was written: nothing here refuses an insert', () =>
      withConnection(async (conn) => {
        const { tenant } = await aMigration(conn);
        const mailbox = await conn.query<{ id: string }>(
          `SELECT source_mailbox_id AS id FROM mailbox_mapping WHERE tenant_id = $1`,
          [tenant],
        );
        const made = await conn.query<{ id: string }>(
          `INSERT INTO mailbox_mapping (tenant_id, source_mailbox_id, target_folder_prefix, source_secret_ref, source_grant_permission, source_granted_at)
           VALUES ($1, $2, $3, 'token-1', 'read-only', $4::timestamptz) RETURNING id`,
          [tenant, mailbox.rows[0]!.id, `prefix-${randomUUID()}`, FIRST],
        );
        expect(await heldBy(conn, made.rows[0]!.id)).toEqual({ token: 'token-1', permission: 'read-only', at: FIRST });
      }));
  });
}
