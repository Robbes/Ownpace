// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// The managed `apply` pair (workplan 0017 T4), against real Postgres.
//
// What is covered: the synchronous ledger-side refusals over HTTP — including
// the one that matters most, the flag DEFAULTING to off — the joined-receipt
// short-circuit (which answers before evaluate or enqueue, so it needs no
// job queue), the receipt mapper over every row shape, the
// enqueue-death landing (a receipt is never left `queued` pointing at a job
// that was never queued), and the scope/auth guards.
//
// The live enqueue itself follows the discovery and verify suites' precedent:
// it needs a job queue this environment does not run, and mocking a
// SUCCESSFUL enqueue would only assert the mock. The failure branch is a
// different animal — there the mock is nothing but the fault injector, and
// everything asserted (the 502, the receipt landing `failed`, the mapper's
// `failed` shape) is real route code against real Postgres.
//
// UUID Family: 5b4b0000-e29b-41d4-a716-44665544xxxx

process.env.JWT_SECRET = 'test-secret-for-integration-tests';
process.env.SECRET_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { DISCOVERY_DOMAINS } from '@openmig/shared';

// The job queue (pg-boss's producer), replaced by one whose every enqueue THROWS. Two reasons:
// it makes the enqueue-failure landing testable (the one branch of the
// destructive route the refusal tests never reach), and it turns any
// accidental enqueue in this file into a loud failure instead of a connection
// to whatever jobs database happens to be configured. Everything else the API
// pulls from the scheduler package stays real.
vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (__testing__/a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('../../__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), () => {
    throw new Error('no job queue in this environment (deliberate)');
  }),
);

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const appUserUrl = (u: string): string => {
  const url = new URL(u);
  url.username = 'app_user';
  url.password = 'app_password';
  return url.toString();
};
process.env.APP_DATABASE_URL = appUserUrl(PG);

import app from '../../index.ts';
import { seedMembership } from '../../__tests__/seed-membership.ts';

const TENANT = '5b4b0000-e29b-41d4-a716-446655440001';
const CONN = '5b4b0000-e29b-41d4-a716-446655440010';
const SRC_MB = '5b4b0000-e29b-41d4-a716-446655440020';
const TGT_MB = '5b4b0000-e29b-41d4-a716-446655440021';
const MAPPING = '5b4b0000-e29b-41d4-a716-446655440030';
const NO_SUCH = '5b4b0000-e29b-41d4-a716-4466554400ff';

// Ledger items, one per case the evaluator must answer over HTTP.
const HASH_CONFIRMED = 'a'.repeat(64); // reported deletion, copied → permitted
const HASH_UNCONFIRMED = 'b'.repeat(64); // no evidence → not_confirmed
const HASH_ADOPTED = 'c'.repeat(64); // adopted bytes → not_ours
const HASH_NONE = 'd'.repeat(64); // no such item
const HASH_QUEUEFAIL = 'e'.repeat(64); // permitted, but the enqueue dies
const HASH_KEPT = 'f'.repeat(64); // reported deletion the owner answered with keep → already_kept

function token(tenantId: string): string {
  return jwt.sign(
    { sub: `user-${tenantId}`, tenantId, role: 'owner', email: `user@${tenantId}.test` },
    process.env.JWT_SECRET!,
  );
}

describe('apply evaluate-then-queue routes (0017 T4)', () => {
  let pool: Pool;
  const request = supertest(app);
  const auth = { Authorization: `Bearer ${token(TENANT)}` };

  /**
   * A ledger item as the sync loop would have left it. The real schema, not
   * the TS record's field names: the `domain` column doubles as the item type,
   * and the target handle lives inside the `target_ref` jsonb — there is no
   * `target_id` column for `PgLedger.mapRowToRecord` to read.
   */
  async function seedItem(
    hash: string,
    opts: { status?: string; reported?: boolean } = {},
  ): Promise<void> {
    await pool.query(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref, deletion_reported_at)
       VALUES ($1, $2, 'email', 'INBOX', $3, $3, $4, jsonb_build_object('id', 't-' || left($3, 8)), ${opts.reported ? 'now()' : 'NULL'})
       ON CONFLICT DO NOTHING`,
      [TENANT, MAPPING, hash, opts.status ?? 'copied'],
    );
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: PG });
    await pool.query(
      `INSERT INTO tenant (id, name, status, settings) VALUES ($1,'Apply T','active','{}') ON CONFLICT DO NOTHING`,
      [TENANT],
    );
    // Membership gate (0020 T1): the minted token must belong to its tenant.
    await seedMembership(pool, TENANT, `user-${TENANT}`);
    await pool.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','src','{}','connected') ON CONFLICT DO NOTHING`,
      [CONN, TENANT],
    );
    await pool.query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, status) VALUES ($1,$3,$2,'user','active'),($4,$3,$2,'user','active') ON CONFLICT DO NOTHING`,
      [SRC_MB, CONN, TENANT, TGT_MB],
    );
    // A mapping as Start makes one: no switch to turn on, since alpha.21
    // (ADR-0024, 2026-11-25), and no column for one since ledger 0076.
    await pool.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status) VALUES ($1,$2,$3,$4,'mirror','active') ON CONFLICT DO NOTHING`,
      [MAPPING, TENANT, SRC_MB, TGT_MB],
    );
    await seedItem(HASH_CONFIRMED, { reported: true });
    await seedItem(HASH_UNCONFIRMED, {});
    await seedItem(HASH_ADOPTED, { status: 'adopted', reported: true });
    await seedItem(HASH_QUEUEFAIL, { reported: true });
    await seedItem(HASH_KEPT, { reported: true });
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM apply_receipt WHERE tenant_id = $1`, [TENANT]);
    await pool.query(`DELETE FROM tenant WHERE id = $1`, [TENANT]);
    await pool.end();
  });

  it('no switch: on a fresh mapping the gates behind the old gate 1 answer (ADR-0024, 2026-11-25)', async () => {
    // Until alpha.21 this was 403 `not_enabled`: the column defaulted off and
    // the route read it. Nothing reads it now, so the press on a mapping
    // nobody turned anything on for reaches the gates that decide WHICH item
    // may go — here gate 4, adopted bytes are not ours.
    const res = await request
      .post(`/api/migrations/${MAPPING}/deletions/${HASH_ADOPTED}/apply`)
      .set(auth);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('not_ours');
  });

  it('a refused apply left no receipt behind — refusals are answers, not jobs', async () => {
    const res = await request
      .get(`/api/migrations/${MAPPING}/deletions/${HASH_ADOPTED}/receipt`)
      .set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ state: 'none' });
  });

  describe('on the same mapping, with nothing turned on', () => {
    it('404s an unknown item as item_not_found', async () => {
      const res = await request
        .post(`/api/migrations/${MAPPING}/deletions/${HASH_NONE}/apply`)
        .set(auth);
      expect(res.status).toBe(404);
      // The gates' `not_found`, which a 404 cannot carry in the one shape: the
      // status's own name (0182 T3). The sentence is `message`.
      expect(res.body.error).toBe('item_not_found');
      expect(res.body.message).toMatch(/^No migrated item under that natural key/);
    });

    it('404s an unconfirmed deletion as not_confirmed — absence is never evidence', async () => {
      const res = await request
        .post(`/api/migrations/${MAPPING}/deletions/${HASH_UNCONFIRMED}/apply`)
        .set(auth);
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('not_confirmed');
    });

    it('403s adopted bytes as not_ours — they were there before we arrived', async () => {
      const res = await request
        .post(`/api/migrations/${MAPPING}/deletions/${HASH_ADOPTED}/apply`)
        .set(auth);
      expect(res.status).toBe(403);
      expect(res.body.error).toBe('not_ours');
      expect(res.body.message).toMatch(/before this migration ran/i);
      expect(res.body).not.toHaveProperty('reason');
    });

    it('403s a deletion the owner already answered with keep — that answer holds, and nothing is queued', async () => {
      // `keep` and `apply` answer one question (2026-11-22). Through the
      // route's own keep, as the page presses it.
      const kept = await request
        .post(`/api/migrations/${MAPPING}/deletions/${HASH_KEPT}/keep`)
        .set(auth);
      expect(kept.status).toBe(200);
      expect(kept.body.action).toBe('keep');

      const res = await request
        .post(`/api/migrations/${MAPPING}/deletions/${HASH_KEPT}/apply`)
        .set(auth);
      expect(res.status).toBe(403);
      expect(res.body.error).toBe('already_kept');
      expect(res.body.message).toMatch(/chose to keep the target's copy/i);

      // Refused on the request: no receipt, no job, and no order recorded.
      const receipt = await request
        .get(`/api/migrations/${MAPPING}/deletions/${HASH_KEPT}/receipt`)
        .set(auth);
      expect(receipt.body).toEqual({ state: 'none' });
      const ordered = await pool.query(
        `SELECT 1 FROM audit_log
          WHERE tenant_id = $1 AND action = 'apply_deletion.ordered' AND detail ->> 'naturalKeyHash' = $2`,
        [TENANT, HASH_KEPT],
      );
      expect(ordered.rows).toHaveLength(0);
    });

    it('an open receipt is JOINED — 200, queued: false, before any evaluation', async () => {
      // Seeded directly, as the route would have left it after an enqueue.
      await pool.query(
        `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state)
         VALUES ($1, $2, $3, 'queued')`,
        [TENANT, MAPPING, HASH_CONFIRMED],
      );
      const res = await request
        .post(`/api/migrations/${MAPPING}/deletions/${HASH_CONFIRMED}/apply`)
        .set(auth);
      expect(res.status).toBe(200);
      expect(res.body.queued).toBe(false);
      expect(res.body.receipt.state).toBe('queued');
    });

    it('the receipt maps each terminal shape, and the LATEST row wins', async () => {
      // The worker landing the job, simulated the way the worker does it.
      await pool.query(
        `UPDATE apply_receipt SET state='refused', finished_at=now(), code='edited_on_target', reason='their changes now'
         WHERE tenant_id=$1 AND mapping_id=$2 AND natural_key_hash=$3`,
        [TENANT, MAPPING, HASH_CONFIRMED],
      );
      let res = await request
        .get(`/api/migrations/${MAPPING}/deletions/${HASH_CONFIRMED}/receipt`)
        .set(auth);
      expect(res.body).toMatchObject({
        state: 'refused',
        code: 'edited_on_target',
        reason: 'their changes now',
      });

      // A newer applied receipt for the same item outranks it.
      await pool.query(
        `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state, requested_at, finished_at, kind)
         VALUES ($1, $2, $3, 'applied', now() + interval '1 second', now() + interval '2 seconds', 'binned')`,
        [TENANT, MAPPING, HASH_CONFIRMED],
      );
      res = await request
        .get(`/api/migrations/${MAPPING}/deletions/${HASH_CONFIRMED}/receipt`)
        .set(auth);
      expect(res.body).toMatchObject({ state: 'applied', kind: 'binned' });
      expect(res.body.finishedAt >= res.body.requestedAt).toBe(true);
    });

    it('an enqueue that dies lands the receipt failed and answers 502 — never left queued', async () => {
      // Every ledger gate permits this item, so the route inserts a queued
      // receipt and enqueues on the job queue — which this file makes throw. The
      // property under test is the landing: a poller must never be left
      // waiting on a job that was never queued, about a REMOVAL of all
      // things, and the failure must carry its reason (hard rule 9).
      const res = await request
        .post(`/api/migrations/${MAPPING}/deletions/${HASH_QUEUEFAIL}/apply`)
        .set(auth);
      expect(res.status).toBe(502);
      // In the one shape (0182 T3): a code where the sentence was, the sentence as `message`.
      expect(res.body.error).toBe('removal_not_queued');
      // Said as a fault of ours, with a reference, and never in the error's
      // own words, which the log keeps under that reference (workplan 0006 §Y).
      expect(res.body.message).not.toMatch(/no job queue in this environment/);
      expect(res.body.message).toMatch(/fault on our side.*Reference [0-9a-f]{8}/);

      const receipt = await request
        .get(`/api/migrations/${MAPPING}/deletions/${HASH_QUEUEFAIL}/receipt`)
        .set(auth);
      expect(receipt.status).toBe(200);
      expect(receipt.body.state).toBe('failed');
      // The receipt says what the press answered: the same sentence, the same reference.
      expect(receipt.body.error).toBe(res.body.message);
      expect(receipt.body.finishedAt).toBeDefined();
    });

    it('records in audit_log that a NAMED person ordered the removal', async () => {
      // The receipt is operational and mapping-scoped: migration 0042 makes it
      // cascade, so deleting the migration takes it. What must outlive the
      // migration is WHO ordered a destructive action, and that is the
      // `audit_log` row — no foreign key to a mapping, not pruned by
      // retention.
      //
      // Until this row existed, only the AUTOMATIC path wrote one
      // (`autoApplyRelocations`, workplan 0048, actor `system:auto-apply`), so
      // a removal a named operator pressed for was recorded less well than one
      // the system made by itself. The press above is the one this asserts on:
      // its enqueue died, and the order still stands as an order.
      const rows = await pool.query(
        `SELECT actor, action, entity, detail FROM audit_log
          WHERE tenant_id = $1 AND detail ->> 'naturalKeyHash' = $2`,
        [TENANT, HASH_QUEUEFAIL],
      );

      expect(
        rows.rows.length,
        'No audit row for a removal an operator ordered. Once the migration is deleted the\n' +
          'receipt goes with it, and nothing anywhere records that a person asked for this.',
      ).toBe(1);
      const row = rows.rows[0];
      expect(row.actor, 'the subject from the token, never "unknown" for an authenticated press').toBe(
        `user-${TENANT}`,
      );
      expect(row.action).toBe('apply_deletion.ordered');
      expect(row.entity).toBe('item');
      expect(row.detail.mappingId).toBe(MAPPING);
    });
  });

  describe('the RELOCATION pair (ADR-0030): same shape, its own receipts', () => {
    // A relocated file: the old row knows where the item went, by key, and the
    // arrival carries the same bytes. Plus the refusal shapes that are this
    // route's own: an ordinary move (no key), and a move the owner already
    // answered with keep.
    const R_OLD = '1'.repeat(64);
    const R_NEW = '2'.repeat(64);
    const R_MOVEONLY = '3'.repeat(64);
    const R_KEPT = '4'.repeat(64);

    async function seedFileItem(
      hash: string,
      // contentHash is per-case on purpose: the ambiguity gate refuses a hash
      // more than TWO items share, so only the genuine pair may share one.
      contentHash: string,
      opts: { movedToKey?: string; movedToCollection?: string; kept?: boolean } = {},
    ): Promise<void> {
      await pool.query(
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash,
                           status, content_hash, target_ref, moved_to_collection,
                           moved_to_natural_key_hash, move_acknowledged_at)
         VALUES ($1, $2, 'file', 'Docs', $3, $3, 'copied', $4, jsonb_build_object('id', 't-' || left($3, 8)),
                 $5, $6, ${opts.kept ? 'now()' : 'NULL'})
         ON CONFLICT DO NOTHING`,
        [TENANT, MAPPING, hash, contentHash, opts.movedToCollection ?? null, opts.movedToKey ?? null],
      );
    }

    beforeAll(async () => {
      await seedFileItem(R_OLD, 'h-pair', { movedToKey: R_NEW, movedToCollection: 'Docs' });
      await seedFileItem(R_NEW, 'h-pair');
      await seedFileItem(R_MOVEONLY, 'h-moveonly', { movedToCollection: 'Archive' });
      await seedFileItem(R_KEPT, 'h-kept', { movedToKey: R_NEW, movedToCollection: 'Docs', kept: true });
    });

    it('404s an ordinary move as not_relocated — there is no second copy to point at', async () => {
      const res = await request
        .post(`/api/migrations/${MAPPING}/moves/${R_MOVEONLY}/apply`)
        .set(auth);
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('not_relocated');
    });

    it("403s a move the owner already answered with keep — that decision holds", async () => {
      const res = await request
        .post(`/api/migrations/${MAPPING}/moves/${R_KEPT}/apply`)
        .set(auth);
      expect(res.status).toBe(403);
      expect(res.body.error).toBe('already_kept');
      expect(res.body.message).toMatch(/leave the old copy alone/i);
    });

    it('a queued DELETION receipt on the same item is NOT joined — different question', async () => {
      // One item can be in both destructive queues at once (renamed, then the
      // new name deleted). Before migration 0010 this join would have answered
      // the relocation request with the deletion's receipt.
      await pool.query(
        `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, action, state)
         VALUES ($1, $2, $3, 'deletion', 'queued')`,
        [TENANT, MAPPING, R_OLD],
      );
      // Not joined ⇒ the route evaluates and tries to enqueue — which this
      // file's mock of the pg-boss producer makes die. A 502 here IS the proof: a joined
      // receipt would have answered 200 before ever reaching the enqueue.
      const res = await request
        .post(`/api/migrations/${MAPPING}/moves/${R_OLD}/apply`)
        .set(auth);
      expect(res.status).toBe(502);

      // And each poller is answered about the question IT asked.
      const moveReceipt = await request
        .get(`/api/migrations/${MAPPING}/moves/${R_OLD}/receipt`)
        .set(auth);
      expect(moveReceipt.body.state).toBe('failed');
      const delReceipt = await request
        .get(`/api/migrations/${MAPPING}/deletions/${R_OLD}/receipt`)
        .set(auth);
      expect(delReceipt.body.state).toBe('queued');
    });

    it('a queued RELOCATION receipt is joined — 200, queued: false', async () => {
      await pool.query(
        `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, action, state, requested_at)
         VALUES ($1, $2, $3, 'relocation', 'queued', now() + interval '1 second')`,
        [TENANT, MAPPING, R_OLD],
      );
      const res = await request
        .post(`/api/migrations/${MAPPING}/moves/${R_OLD}/apply`)
        .set(auth);
      expect(res.status).toBe(200);
      expect(res.body.queued).toBe(false);
      expect(res.body.receipt.state).toBe('queued');
    });

    it('no switch refuses a real relocation: it is permitted (no gate 1 since alpha.21)', async () => {
      // Until alpha.21 a mapping with its switch off answered 403
      // `not_enabled`. The switch is gone, and its column with it (ledger
      // 0076, workplan 0173 T2).
      // A fresh relocated pair of its own, so the joined-receipt short-circuit
      // above cannot answer first, and the arrival holds the same bytes.
      const R_FLAGGED = '5'.repeat(64);
      const R_FLAGGED_NEW = '6'.repeat(64);
      await seedFileItem(R_FLAGGED_NEW, 'h-flagged');
      await seedFileItem(R_FLAGGED, 'h-flagged', { movedToKey: R_FLAGGED_NEW, movedToCollection: 'Docs' });
      const res = await request
        .post(`/api/migrations/${MAPPING}/moves/${R_FLAGGED}/apply`)
        .set(auth);
      // Permitted, so the route queues — and this file's job queue throws.
      expect(res.body.error, JSON.stringify(res.body)).not.toBe('not_enabled');
      expect(res.status).toBe(502);
      expect(res.body.error).toBe('removal_not_queued');
    });
  });

  describe('after cutover (2026-10-05): an apply pressed by hand removes nothing', () => {
    // The owner, 2026-10-05, asked "should pressing Apply on a deletion or
    // move that was queued before cutover be refused?": "Refuse after
    // cutover (Recommended)". A migration of its own, so the cases above
    // keep theirs: past its cutover (no switch to turn on since alpha.21), holding the two
    // entries a pass before the cutover would have left (a deletion the old
    // system reported, a file it renamed).
    const CUT_MAPPING = '5b4b0000-e29b-41d4-a716-446655440031';
    const CUT_DELETION = '6'.repeat(64);
    const CUT_OLD = '7'.repeat(64);
    const CUT_NEW = '8'.repeat(64);

    const CUT_SRC_MB = '5b4b0000-e29b-41d4-a716-446655440022';
    const CUT_TGT_MB = '5b4b0000-e29b-41d4-a716-446655440023';

    beforeAll(async () => {
      // Mailboxes of its own: one pair of mailboxes is one migration.
      await pool.query(
        `INSERT INTO mailbox (id, tenant_id, connection_id, kind, status) VALUES ($1,$3,$2,'user','active'),($4,$3,$2,'user','active') ON CONFLICT DO NOTHING`,
        [CUT_SRC_MB, CONN, TENANT, CUT_TGT_MB],
      );
      await pool.query(
        `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status)
         VALUES ($1,$2,$3,$4,'mirror','continuous')`,
        [CUT_MAPPING, TENANT, CUT_SRC_MB, CUT_TGT_MB],
      );
      await pool.query(
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref, deletion_reported_at)
         VALUES ($1, $2, 'email', 'INBOX', $3, $3, 'copied', jsonb_build_object('id', 't-cut'), now())`,
        [TENANT, CUT_MAPPING, CUT_DELETION],
      );
      await pool.query(
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status,
                           content_hash, target_ref, moved_to_collection, moved_to_natural_key_hash)
         VALUES ($1, $2, 'file', 'Docs', $3, $3, 'copied', 'h-cut', jsonb_build_object('id', 't-cut-old'), 'Docs', $4),
                ($1, $2, 'file', 'Docs', $4, $4, 'copied', 'h-cut', jsonb_build_object('id', 't-cut-new'), NULL, NULL)`,
        [TENANT, CUT_MAPPING, CUT_OLD, CUT_NEW],
      );
    });

    it('refuses the deletion with after_cutover, on the request, and queues nothing', async () => {
      const res = await request
        .post(`/api/migrations/${CUT_MAPPING}/deletions/${CUT_DELETION}/apply`)
        .set(auth);
      expect(res.status).toBe(403);
      expect(res.body.error).toBe('after_cutover');
      expect(res.body.message).toMatch(/no longer decides what exists/);
      const receipt = await request
        .get(`/api/migrations/${CUT_MAPPING}/deletions/${CUT_DELETION}/receipt`)
        .set(auth);
      expect(receipt.body).toEqual({ state: 'none' });
    });

    it('refuses the relocation with after_cutover, on the request, and queues nothing', async () => {
      const res = await request.post(`/api/migrations/${CUT_MAPPING}/moves/${CUT_OLD}/apply`).set(auth);
      expect(res.status).toBe(403);
      expect(res.body.error).toBe('after_cutover');
      const receipt = await request.get(`/api/migrations/${CUT_MAPPING}/moves/${CUT_OLD}/receipt`).set(auth);
      expect(receipt.body).toEqual({ state: 'none' });
    });

    it('both queues say which data types are past their cutover, so no Apply is offered for them', async () => {
      const deletions = await request.get(`/api/migrations/${CUT_MAPPING}/deletions`).set(auth);
      expect(deletions.status).toBe(200);
      expect(deletions.body[CUT_MAPPING].afterCutover).toEqual([...DISCOVERY_DOMAINS]);
      const moves = await request.get(`/api/migrations/${CUT_MAPPING}/moves`).set(auth);
      expect(moves.body[CUT_MAPPING].afterCutover).toEqual([...DISCOVERY_DOMAINS]);
      // And a migration still copying names none.
      const before = await request.get(`/api/migrations/${MAPPING}/deletions`).set(auth);
      expect(before.body[MAPPING].afterCutover).toEqual([]);
    });

    it('after a rollback the old system decides again: the press passes every gate on the request', async () => {
      // ADR-0047: a rollback puts the migration back to `active`.
      await pool.query(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [CUT_MAPPING]);
      const moves = await request.get(`/api/migrations/${CUT_MAPPING}/moves`).set(auth);
      expect(moves.body[CUT_MAPPING].afterCutover).toEqual([]);
      // Every ledger gate permits now, so the route enqueues, which this
      // file's Trigger.dev mock makes die: the 502 IS the proof it was admitted.
      const res = await request
        .post(`/api/migrations/${CUT_MAPPING}/deletions/${CUT_DELETION}/apply`)
        .set(auth);
      expect(res.status).toBe(502);
    });
  });

  it('404s an unknown mapping and 401s a missing token', async () => {
    expect(
      (await request.post(`/api/migrations/${NO_SUCH}/deletions/${HASH_NONE}/apply`).set(auth))
        .status,
    ).toBe(404);
    expect(
      (await request.get(`/api/migrations/${MAPPING}/deletions/${HASH_NONE}/receipt`)).status,
    ).toBe(401);
  });

  describe('the apply-deletions flag API (0019 T3): automatic removal of moved files only', () => {
    // Since alpha.21 the one switch here is ADR-0031's; deleting by hand has
    // none (ADR-0024, 2026-11-25). Runs LAST in this file on purpose: it drives
    // the flag to known states itself rather than inheriting whatever the
    // gates' tests left behind.
    const ADMIN_SUB = `admin-${TENANT}`;
    const adminAuth = () => ({
      Authorization: `Bearer ${jwt.sign(
        { sub: ADMIN_SUB, tenantId: TENANT, role: 'owner', email: 'v@t.test' },
        process.env.JWT_SECRET!,
      )}`,
    });

    beforeAll(async () => {
      // A real admin's membership: the token above CLAIMS owner, and the 0020 T1
      // gate takes the role from this row instead — which is exactly what the
      // 403 below proves. A viewer stood here until managed migration 0078;
      // the switch is the owner's alone, so an admin proves the same.
      await seedMembership(pool, TENANT, ADMIN_SUB, 'admin');
    });

    it('reads off by default, with no deleting-by-hand field in the answer', async () => {
      const read = await request.get(`/api/migrations/${MAPPING}/apply-deletions`).set(auth);
      expect(read.status).toBe(200);
      expect(read.body).toEqual({ autoApplyRelocations: false, source: 'mapping' });
    });

    it('refuses the old switch by name — 400, and nothing changes', async () => {
      for (const value of [true, false]) {
        const res = await request
          .patch(`/api/migrations/${MAPPING}/apply-deletions`)
          .set(auth)
          .send({ allowApplyDeletions: value });
        expect(res.status).toBe(400);
        expect(res.body.error).toBe('invalid_body');
        expect(res.body.message).toMatch(/no switch since alpha\.21/);
      }
      const read = await request.get(`/api/migrations/${MAPPING}/apply-deletions`).set(auth);
      expect(read.body).toEqual({ autoApplyRelocations: false, source: 'mapping' });
    });

    it('an admin may READ the flag but not change it, which only an owner may — role from the ROW, not the token', async () => {
      const read = await request
        .get(`/api/migrations/${MAPPING}/apply-deletions`)
        .set(adminAuth());
      expect(read.status).toBe(200);

      const patched = await request
        .patch(`/api/migrations/${MAPPING}/apply-deletions`)
        .set(adminAuth())
        .send({ autoApplyRelocations: true });
      expect(patched.status).toBe(403);
      expect(patched.body.error).toBe('not_permitted');

      // And the refusal changed nothing.
      const after = await request.get(`/api/migrations/${MAPPING}/apply-deletions`).set(auth);
      expect(after.body.autoApplyRelocations).toBe(false);
    });

    it('rejects anything but a boolean — a truthy string must not arm the destructive path', async () => {
      const res = await request
        .patch(`/api/migrations/${MAPPING}/apply-deletions`)
        .set(auth)
        .send({ autoApplyRelocations: 'yes' });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('invalid_body');
    });

    it('an owner turns it on and off, and an unknown mapping 404s', async () => {
      const on = await request
        .patch(`/api/migrations/${MAPPING}/apply-deletions`)
        .set(auth)
        .send({ autoApplyRelocations: true });
      expect(on.status).toBe(200);
      expect(on.body).toEqual({ autoApplyRelocations: true, source: 'mapping' });
      const off = await request
        .patch(`/api/migrations/${MAPPING}/apply-deletions`)
        .set(auth)
        .send({ autoApplyRelocations: false });
      expect(off.body).toEqual({ autoApplyRelocations: false, source: 'mapping' });

      expect(
        (await request.get(`/api/migrations/${NO_SUCH}/apply-deletions`).set(auth)).status,
      ).toBe(404);
    });
  });

  /**
   * MANY LEFT AS THEY ARE WITH ONE PRESS (workplan 0164 T6). The unit test
   * presses these over one in-process connection, so it cannot have two at
   * once. Here a second window presses for the same rows at the same moment,
   * and names them in the other order: each row is closed by one of the two,
   * and neither waits for the other for good.
   */
  describe.each([
    { queue: 'deletions', decided: 'deletion_acknowledged_at', n: 4 },
    { queue: 'moves', decided: 'move_acknowledged_at', n: 6 },
  ] as const)('one press for many on $queue, from two windows at once (0164 T6)', ({ queue, decided, n }) => {
    const MANY = `5b4b0000-e29b-41d4-a716-44665544003${n}`;
    const KEYS = Array.from({ length: 500 }, (_, i) => (i + 1).toString(16).padStart(64, '0'));

    beforeAll(async () => {
      // Mailboxes of its own: one pair of mailboxes is one migration.
      const [source, target] = [`5b4b0000-e29b-41d4-a716-44665544002${n}`, `5b4b0000-e29b-41d4-a716-44665544002${n + 1}`];
      await pool.query(
        `INSERT INTO mailbox (id, tenant_id, connection_id, kind, status) VALUES ($1,$3,$2,'user','active'),($4,$3,$2,'user','active')`,
        [source, CONN, TENANT, target],
      );
      await pool.query(
        `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status)
         VALUES ($1,$2,$3,$4,'mirror','active')`,
        [MANY, TENANT, source, target],
      );
      // The same rows under the same keys in the migration beside it.
      for (const mapping of [MANY, MAPPING]) {
        await pool.query(
          `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status,
                             deletion_reported_at, moved_to_collection, moved_recorded_at)
           SELECT $1, $2, 'file', 'Foto', key, key, 'copied',
                  CASE WHEN $4 THEN now() END, CASE WHEN $4 THEN NULL ELSE 'Archief' END, CASE WHEN $4 THEN NULL ELSE now() END
           FROM unnest($3::text[]) AS key`,
          [TENANT, mapping, KEYS, queue === 'deletions'],
        );
      }
    });

    afterAll(async () => {
      await pool.query(`DELETE FROM item WHERE tenant_id = $1 AND natural_key_hash = ANY($2)`, [TENANT, KEYS]);
    });

    it('closes each row once, and none of the migration beside it', async () => {
      const press = (naturalKeyHashes: string[]) =>
        request.post(`/api/migrations/${MANY}/${queue}`).set(auth).send({ action: 'keep', naturalKeyHashes });
      const [one, other] = await Promise.all([press(KEYS), press([...KEYS].reverse())]);

      expect([one.status, other.status]).toEqual([200, 200]);
      expect(one.body.matched + other.body.matched).toBe(KEYS.length);
      const rows = await pool.query(
        `SELECT mapping_id, count(*)::int AS closed FROM item
         WHERE tenant_id = $1 AND natural_key_hash = ANY($2) AND ${decided} IS NOT NULL GROUP BY 1`,
        [TENANT, KEYS],
      );
      expect(rows.rows).toEqual([{ mapping_id: MANY, closed: KEYS.length }]);
      // And the list says so: none of them waits any more.
      const list = await request.get(`/api/migrations/${MANY}/${queue}`).set(auth);
      expect(list.body[MANY].acknowledged).toHaveLength(KEYS.length);
      expect(list.body[MANY][queue === 'deletions' ? 'confirmed' : 'open']).toEqual([]);
    });
  });
});
