// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE PRESS THAT LEAVES MANY AS THEY ARE, ON THE MANAGED API (workplan 0164
 * T6).
 *
 * *Keep all copies* and *Leave them all where they are* name the rows on the
 * page by their keys. The page asked for each row by itself, all at the same
 * moment, and the API's limit of 1,200 requests a minute refused most of a
 * long list. Pressed here through the real routes over a real in-process
 * ledger (PGlite); the appliance's own are
 * `many-kept-with-one-press-on-the-appliance`. So this holds, for both queues:
 *
 *  1. it closes what is open among the rows it names and says how many, in
 *     words for more, for one and for none, in the shape `openapi.yaml` gives;
 *  2. a key twice, one that was decided, one of another migration, and one of
 *     no row at all are passed over, and nothing of another migration changes;
 *  3. 501 keys, no keys, what is no key, and any action but *keep* are refused
 *     under a code, and change nothing;
 *  4. it is open whenever the row's own press is, whatever the migration's state.
 *
 * And *Migrate without all of these*, at the door that decides a group of
 * failures: the rows by their keys are one more way to say which.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { KEPT_AT_ONCE, MAPPING_LIFECYCLES, QUEUE_EFFECTS, decisionEffectFields, failureGroupEffect } from '@openmig/shared';
import { M, specChecker } from '../../__tests__/doors-that-start-work.ts';

// UUID family 0164a601-…, unused elsewhere in the repo.
const TENANT = '0164a601-e29b-41d4-a716-446655440001';
const CONN = '0164a601-e29b-41d4-a716-446655440011';
const BOX = '0164a601-e29b-41d4-a716-446655440021';
const MAPPING = '0164a601-e29b-41d4-a716-446655440031';
const OTHER = '0164a601-e29b-41d4-a716-446655440032';
const NOWHERE = '0164a601-e29b-41d4-a716-446655440039';

const CHECKER = specChecker(join(import.meta.dirname, '..', '..', '..', 'docs', 'openapi.yaml'));

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'pat', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: migrationRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

/** A key as the ledger makes one: 64 characters of hex. */
const key = (n: number): string => n.toString(16).padStart(64, '0');
const LONG_AGO = '2026-12-01T09:00:00.000Z';

type Queue = 'deletions' | 'moves';
/** What makes a row wait on each queue, and what says that it was decided. */
const OPEN: Record<Queue, string> = {
  deletions: 'deletion_reported_at = now()',
  moves: `moved_to_collection = 'Archief', moved_recorded_at = now()`,
};
const DECIDED: Record<Queue, string> = { deletions: 'deletion_acknowledged_at', moves: 'move_acknowledged_at' };

async function rows(queue: Queue, mapping: string, keys: readonly string[], decidedAt?: string): Promise<void> {
  await sql(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
     SELECT $1, $2, 'file', 'Foto', key, key, 'copied' FROM unnest($3::text[]) AS key`,
    [TENANT, mapping, keys],
  );
  await sql(
    `UPDATE item SET ${OPEN[queue]}, ${DECIDED[queue]} = $3 WHERE mapping_id = $1 AND natural_key_hash = ANY($2::text[])`,
    [mapping, keys, decidedAt ?? null],
  );
}

/** The keys that were decided, and when, in one migration. */
async function decided(queue: Queue, mapping: string): Promise<Record<string, string>> {
  const found = await sql(
    `SELECT natural_key_hash AS key, ${DECIDED[queue]} AS at FROM item WHERE mapping_id = $1 AND ${DECIDED[queue]} IS NOT NULL ORDER BY 1`,
    [mapping],
  );
  return Object.fromEntries(found.map((r) => [String(r.key), new Date(r.at as string).toISOString()]));
}

const press = (path: string, body: unknown, mapping = MAPPING) =>
  request(app)
    .post(`/api/migrations/${mapping}/${path}`)
    .send(body as object);
const keep = (queue: Queue, naturalKeyHashes: unknown) => press(queue, { action: 'keep', naturalKeyHashes });

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'many']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','google','g','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','m@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  for (const mapping of [MAPPING, OTHER]) {
    await sql(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`,
      [mapping, TENANT, BOX],
    );
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await sql('DELETE FROM item');
  await sql(`UPDATE mailbox_mapping SET status = 'active'`);
});

describe.each([
  { queue: 'deletions' as const, one: QUEUE_EFFECTS.deletionKept, more: QUEUE_EFFECTS.deletionsKept },
  { queue: 'moves' as const, one: QUEUE_EFFECTS.moveKept, more: QUEUE_EFFECTS.movesKept },
])('POST …/$queue', ({ queue, one, more }) => {
  const words = (said: { en: string; nl: string }, count: number) => ({
    effect: said.en.split('{count}').join(String(count)),
    effectNl: said.nl.split('{count}').join(String(count)),
  });

  it('closes them, and says how many in both languages: more, one, and none', async () => {
    await rows(queue, MAPPING, [1, 2, 3, 4].map(key));
    const spec = { spec: `${M}/${queue}`, method: 'post' } as unknown as Parameters<typeof CHECKER.responseSchema>[0];

    const three = await keep(queue, [1, 2, 3].map(key));
    expect(three.status).toBe(200);
    expect(three.body).toEqual({ status: 'ok', action: 'keep', matched: 3, ...words(more, 3) });
    expect(CHECKER.satisfies(CHECKER.responseSchema(spec, '200').schema, three.body)).toBe(true);
    expect(Object.keys(await decided(queue, MAPPING))).toEqual([1, 2, 3].map(key));

    // One says what its own press says, and a press that found none says so.
    expect((await keep(queue, [3, 4].map(key))).body).toEqual({
      status: 'ok',
      action: 'keep',
      matched: 1,
      ...decisionEffectFields(one),
    });
    const none = await keep(queue, [1, 2, 3, 4].map(key));
    expect(none.status).toBe(200);
    expect(none.body).toEqual({ status: 'ok', action: 'keep', matched: 0, ...decisionEffectFields(QUEUE_EFFECTS.keptNone) });
  });

  it('passes over a key that comes twice, one that was decided, one of another migration and one of no row', async () => {
    await rows(queue, MAPPING, [key(1)]);
    await rows(queue, MAPPING, [key(2)], LONG_AGO);
    await rows(queue, OTHER, [key(1), key(3)]);

    const res = await keep(queue, [1, 1, 2, 3, 4].map(key));
    expect(res.status).toBe(200);
    expect(res.body.matched).toBe(1);
    const now = await decided(queue, MAPPING);
    expect(Object.keys(now)).toEqual([key(1), key(2)]);
    expect(now[key(2)], 'the decision of before keeps its time').toBe(LONG_AGO);
    // The other migration holds a row under each of those keys, and none of them was pressed for.
    expect(await decided(queue, OTHER)).toEqual({});
  });

  it(`takes ${KEPT_AT_ONCE} keys, and refuses one more without closing any`, async () => {
    const all = Array.from({ length: KEPT_AT_ONCE + 1 }, (_, i) => key(i + 1));
    await rows(queue, MAPPING, all);
    const spec = { spec: `${M}/${queue}`, method: 'post' } as unknown as Parameters<typeof CHECKER.responseSchema>[0];

    const tooMany = await keep(queue, all);
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error).toBe('item_keys_required');
    expect(tooMany.body.message).toContain('1 to 500 keys');
    expect(CHECKER.satisfies(CHECKER.responseSchema(spec, '400').schema, tooMany.body)).toBe(true);
    expect(await decided(queue, MAPPING)).toEqual({});

    expect((await keep(queue, all.slice(0, KEPT_AT_ONCE))).body.matched).toBe(KEPT_AT_ONCE);
  });

  it.each([
    ['no keys', []],
    ['no list', key(1)],
    ['none at all', undefined],
    ['a key that is no key', [key(1), 'h-1']],
    ['a key with more behind it', [`${key(1)}\n`]],
    ['a number', [1]],
  ])('refuses %s under its code, and closes nothing', async (_what, keys) => {
    await rows(queue, MAPPING, [key(1)]);
    const res = await keep(queue, keys);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'item_keys_required', message: expect.stringMatching(/^Say which items: naturalKeyHashes, /) });
    expect(await decided(queue, MAPPING)).toEqual({});
  });

  it.each([
    ['apply', 'apply'],
    ['keep-all', 'keep-all'],
    ['', ''],
    // What is no text is refused the same way, and never as a fault of ours.
    [undefined, ''],
    [7, ''],
    [{ toString: 'keep' }, ''],
  ])('takes no action but keep: %j is refused, and nothing is closed', async (action, quoted) => {
    await rows(queue, MAPPING, [key(1)]);
    const res = await press(queue, { action, naturalKeyHashes: [key(1)] });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'unknown_action',
      message: `Unknown action '${quoted}'. Many items at once can only be kept: send 'keep'.`,
    });
    expect(await decided(queue, MAPPING)).toEqual({});
  });

  it('is open in every state the row’s own press is open in, and for no migration that is not there', async () => {
    for (const status of MAPPING_LIFECYCLES) {
      await sql('DELETE FROM item');
      await rows(queue, MAPPING, [key(1), key(2)]);
      await sql('UPDATE mailbox_mapping SET status = $2 WHERE id = $1', [MAPPING, status]);
      const own = await press(`${queue}/${key(1)}/keep`, {});
      const many = await keep(queue, [key(2)]);
      expect([many.status, many.body.matched], status).toEqual([own.status, 1]);
    }
    const [own, many] = [
      await press(`${queue}/${key(1)}/keep`, {}, NOWHERE),
      await press(queue, { action: 'keep', naturalKeyHashes: [key(1)] }, NOWHERE),
    ];
    expect(many.status).toBe(404);
    expect(many.body).toEqual(own.body);
  });
});

describe('POST …/failures, for the rows by their keys', () => {
  const failed = (mapping: string, keys: readonly string[], status = 'failed') =>
    sql(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
       SELECT $1, $2, 'file', 'Foto', key, key, $4 FROM unnest($3::text[]) AS key`,
      [TENANT, mapping, keys, status],
    );
  const stillFailed = async (mapping: string) =>
    (await sql(`SELECT natural_key_hash AS key FROM item WHERE mapping_id = $1 AND status = 'failed' ORDER BY 1`, [mapping])).map((r) => r.key);
  const without = (naturalKeyHashes: unknown, more: object = {}) => press('failures', { action: 'accept', naturalKeyHashes, ...more });

  it('migrates without those that still failed, and says how many, without the keys again', async () => {
    await failed(MAPPING, [1, 2, 3].map(key));
    await failed(MAPPING, [key(4)], 'copied');
    await failed(OTHER, [1, 2].map(key));
    const res = await without([1, 1, 2, 4, 9].map(key));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', action: 'accept', matched: 2, match: {}, ...decisionEffectFields(failureGroupEffect('accept', 2)) });
    const spec = { spec: `${M}/failures`, method: 'post' } as unknown as Parameters<typeof CHECKER.responseSchema>[0];
    expect(CHECKER.satisfies(CHECKER.responseSchema(spec, '200').schema, res.body)).toBe(true);
    expect([await stillFailed(MAPPING), await stillFailed(OTHER)]).toEqual([[key(3)], [1, 2].map(key)]);
  });

  it(`takes ${KEPT_AT_ONCE} of them, and refuses one more, no keys and what is no key, without an answer for any`, async () => {
    const all = Array.from({ length: KEPT_AT_ONCE + 1 }, (_, i) => key(i + 1));
    await failed(MAPPING, all);
    for (const wrong of [all, [], ['h-1'], key(1), null]) {
      expect(await without(wrong, { domain: 'file' })).toMatchObject({ status: 400, body: { error: 'item_keys_required' } });
    }
    expect(await stillFailed(MAPPING)).toHaveLength(KEPT_AT_ONCE + 1);
    expect((await without(all.slice(0, KEPT_AT_ONCE))).body.matched).toBe(KEPT_AT_ONCE);
  });
});
