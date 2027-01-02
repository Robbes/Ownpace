// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ALL OLD COPIES OF FILES THAT MOVED, WITH ONE PRESS, ON THE MANAGED API (workplan 0058 T31).
 *
 * The real doors over a real in-process ledger (PGlite), under the role that the API has, with only the queue's producer
 * replaced. What a pass makes of the order is core's (`all-old-copies-with-one-press` there), and the appliance's own doors are
 * in `all-old-copies-with-one-press-on-the-appliance`.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, PgCursorStore, runMigrations, withTenant } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import type { LedgerDriver } from '@openmig/ledger';
import { OLD_COPIES_CHANGED, OLD_COPIES_NOT_RUNNING, asMappingId, asTenantId, noteOldCopiesGone, oldCopiesOf, askedFor, type ItemMove } from '@openmig/shared';
import { M, specChecker } from '../../__tests__/doors-that-start-work.ts';

// UUID family 0058a310-…, unused elsewhere in the repo.
const TENANT = '0058a310-e29b-41d4-a716-446655440001';
const CONN = '0058a310-e29b-41d4-a716-446655440011';
const BOX = '0058a310-e29b-41d4-a716-446655440021';
const MAPPING = '0058a310-e29b-41d4-a716-446655440031';
const OTHER = '0058a310-e29b-41d4-a716-446655440032';
const NOWHERE = '0058a310-e29b-41d4-a716-446655440039';

const CHECKER = specChecker(join(import.meta.dirname, '..', '..', '..', 'docs', 'openapi.yaml'));
const answersAs = (path: string, method: 'get' | 'post', status: string, body: unknown): boolean =>
  CHECKER.satisfies(CHECKER.responseSchema({ spec: `${M}/${path}`, method } as unknown as Parameters<typeof CHECKER.responseSchema>[0], status).schema, body);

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

const { queue } = vi.hoisted(() => {
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return { queue: { asked: [] as string[], fails: false } };
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('../../__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (taskId: string) => {
    if (queue.fails) throw new Error('the queue takes nothing');
    queue.asked.push(taskId);
    return `run-${queue.asked.length}`;
  }),
);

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

const key = (n: number): string => n.toString(16).padStart(64, '0');
const TOLD = (minute: number) => new Date(Date.UTC(2027, 0, 2, 9, minute)).toISOString();

/** So many files that moved from *photos* to *Photos*, each with both copies, told a minute apart from `first` on. */
async function moved(many: number, { first = 1, mapping = MAPPING, number = (n: number) => `id:${n}`, now = (n: number) => `h:${n}` } = {}): Promise<void> {
  const ns = Array.from({ length: many }, (_, i) => first + i);
  await sql(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, source_ref_href, content_hash, status,
                       moved_to_collection, moved_to_natural_key_hash, moved_recorded_at)
     SELECT $1, $2, 'file', 'Photos', 'photos/' || n || '.jpg', old, 'id:' || n, 'h:' || n, 'copied', 'Photos', new, at
     FROM unnest($3::int[], $4::text[], $5::text[], $6::timestamptz[]) AS row(n, old, new, at)`,
    [TENANT, mapping, ns, ns.map((n) => key(2 * n)), ns.map((n) => key(2 * n + 1)), ns.map(TOLD)],
  );
  await sql(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, source_ref_href, content_hash, status)
     SELECT $1, $2, 'file', 'Photos', 'Photos/' || n || '.jpg', new, number, content, 'copied'
     FROM unnest($3::int[], $4::text[], $5::text[], $6::text[]) AS row(n, new, number, content)`,
    [TENANT, mapping, ns, ns.map((n) => key(2 * n + 1)), ns.map(number), ns.map(now)],
  );
}

const at = (path: string, mapping = MAPPING) => `/api/migrations/${mapping}/moves${path}`;
const press = (body: unknown, mapping = MAPPING) => request(app).post(at('/old-copies', mapping)).send(body as object);
const list = async (mapping = MAPPING) => (await request(app).get(at('', mapping))).body[mapping] as { open: ItemMove[]; oldCopies?: Record<string, unknown> };
/** What the page sends: what it counts on the list. */
const asOnThePage = async () => askedFor(oldCopiesOf((await list()).open))!;
const audited = () => sql(`SELECT actor, action, entity, detail FROM audit_log WHERE tenant_id = $1 AND action LIKE 'apply_relocation%' ORDER BY at`, [TENANT]);
const ofThis = { tenantId: asTenantId(TENANT), mappingId: asMappingId(MAPPING) };

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'old copies']);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','dropbox','d','{}'::jsonb,'connected')`, [CONN, TENANT]);
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`, [BOX, TENANT, CONN]);
  for (const mapping of [MAPPING, OTHER]) {
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [mapping, TENANT, BOX]);
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await sql('DELETE FROM item');
  await sql('DELETE FROM cursor');
  await sql(`UPDATE mailbox_mapping SET status = 'active', grant_withdrawn_at = NULL`);
  queue.asked.length = 0;
  queue.fails = false;
  vi.restoreAllMocks();
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

describe('the press for all old copies', () => {
  it('keeps what was ordered, asks for one pass, and says so wherever the list is read', async () => {
    await moved(30);
    const before = await request(app).get(at('/old-copies'));
    expect([before.status, before.body]).toEqual([200, {}]);
    expect((await list()).oldCopies).toBeUndefined();

    const res = await press(await asOnThePage());
    expect(res.status, JSON.stringify(res.body)).toBe(202);
    expect(res.body).toEqual({ oldCopies: { orderedAt: expect.any(String), count: 30, removed: 0, stayed: [], state: 'going' } });
    expect(answersAs('moves/old-copies', 'post', '202', res.body)).toBe(true);
    expect(queue.asked).toEqual(['run-delta-sync']);
    expect((await request(app).get(at('/old-copies'))).body).toEqual(res.body);
    expect((await list()).oldCopies).toEqual(res.body.oldCopies);
    // Who ordered it, and for how many: once, and no file is named.
    expect((await audited()).slice(-1)).toEqual([{ actor: 'pat', action: 'apply_relocation.all_ordered', entity: 'mapping', detail: { mappingId: MAPPING, count: 30 } }]);
    // Nothing is removed by the press itself.
    expect((await list()).open).toHaveLength(30);
  });

  it('a second press while it goes is the same one, and starts nothing', async () => {
    await moved(3);
    const asked = await asOnThePage();
    const first = await press(asked);
    const before = (await audited()).length;
    const second = await press(asked);
    expect([second.status, second.body]).toEqual([202, first.body]);
    expect(queue.asked).toHaveLength(1);
    expect(await audited()).toHaveLength(before);
  });

  it('counts the rows of one file beyond doubt, and no others', async () => {
    await moved(5);
    // One whose new copy has another number, one whose content is another by now, one that was answered, and one of another migration.
    await moved(1, { first: 11, number: () => 'id:another' });
    await moved(1, { first: 12, now: () => 'h:changed since' });
    await moved(1, { first: 13 });
    await sql('UPDATE item SET move_acknowledged_at = now() WHERE natural_key_hash = $1', [key(26)]);
    // And two that went on since: one to a name under which a file of its owner's stood, and one that went on from there as well.
    await moved(2, { first: 14 });
    await sql(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, source_ref_href, content_hash, status, moved_to_collection)
       VALUES ($1,$2,'file','Album','Album/14.jpg',$3,'id:14','h:14','adopted',NULL), ($1,$2,'file','Album','Album/15.jpg',$4,'id:15','h:15','adopted','Photos')`,
      [TENANT, MAPPING, key(1014), key(1015)],
    );
    await moved(4, { mapping: OTHER });
    const { open } = await list();
    expect(open.filter(({ sameFile }) => sameFile).map(({ displayName }) => displayName)).toEqual(['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg', '15.jpg']);
    expect(open.filter(({ sameFile }) => !sameFile).map(({ displayName }) => displayName)).toEqual(['11.jpg', '12.jpg', '14.jpg']);
    // And each says where its two copies stand.
    expect(open[0]).toMatchObject({ from: 'photos', to: 'Photos' });
    expect((await press(await asOnThePage())).body.oldCopies).toMatchObject({ count: 6 });
  });

  it('is refused where the list is another one by now: more, fewer, or told since', async () => {
    await moved(5);
    const asked = await asOnThePage();
    for (const body of [{ ...asked, count: 4 }, { ...asked, count: 6 }, { ...asked, upTo: TOLD(3) }]) {
      const res = await press(body);
      expect([res.status, res.body]).toEqual([409, { ...OLD_COPIES_CHANGED }]);
      expect(answersAs('moves/old-copies', 'post', '409', res.body)).toBe(true);
    }
    // What was told after the page was read is no reason: it is not among them, and waits for its own.
    await moved(2, { first: 21 });
    expect((await press(asked)).body.oldCopies).toMatchObject({ count: 5, state: 'going' });
  });

  it.each([[{}], [{ count: 0, upTo: TOLD(1) }], [{ count: 1.5, upTo: TOLD(1) }], [{ count: '5', upTo: TOLD(1) }], [{ count: 5 }], [{ count: 5, upTo: 'yesterday' }], [[1]]])('what says nothing of how many, or until when, is refused: %j', async (body) => {
    await moved(5);
    const res = await press(body);
    expect([res.status, res.body.error]).toEqual([400, 'count_required']);
    expect((await request(app).get(at('/old-copies'))).body).toEqual({});
  });

  it('is refused where no pass would carry it out, and after the switch, and keeps nothing', async () => {
    await moved(5);
    const asked = await asOnThePage();
    const refused = async (status: number, error: string) => {
      const res = await press(asked);
      expect([res.status, res.body.error]).toEqual([status, error]);
      expect(queue.asked).toEqual([]);
      expect((await request(app).get(at('/old-copies'))).body).toEqual({});
      return res.body as { message: string; messageNl?: string };
    };
    await sql(`UPDATE mailbox_mapping SET status = 'paused'`);
    await refused(409, 'paused');
    await sql(`UPDATE mailbox_mapping SET status = 'done'`);
    expect(['not_running', 'after_cutover']).toContain((await press(asked)).body.error);
    await sql(`UPDATE mailbox_mapping SET status = 'active', grant_withdrawn_at = now()`);
    await refused(409, 'grant_withdrawn');
    expect(OLD_COPIES_NOT_RUNNING.messageNl).toMatch(/verwijderd/);
    expect((await press(asked, NOWHERE)).status).toBe(404);
    expect((await request(app).get(at('/old-copies', NOWHERE))).status).toBe(404);
    expect((await request(app).post(at('/old-copies/stop', NOWHERE))).status).toBe(404);
  });

  it('where no pass could be asked for, nothing was ordered', async () => {
    await moved(5);
    queue.fails = true;
    const res = await press(await asOnThePage());
    expect(res.status).toBe(500);
    expect((await request(app).get(at('/old-copies'))).body).toEqual({});
    queue.fails = false;
    expect((await press(await asOnThePage())).status).toBe(202);
  });
});

describe('how far it is, and the press that ends it', () => {
  it('tells what a pass noted, and after Stop that somebody stopped it', async () => {
    await moved(30);
    const { body } = await press(await asOnThePage());
    await withTenant(driver, TENANT, (db) =>
      noteOldCopiesGone({ cursors: new PgCursorStore(db), ...ofThis }, { of: body.oldCopies.orderedAt, removed: 12, stayed: { edited_on_target: 1, no_answer: 2 }, after: key(1) }),
    );
    expect((await request(app).get(at('/old-copies'))).body.oldCopies).toMatchObject({
      count: 30, removed: 12, state: 'going', stayed: [{ code: 'no_answer', count: 2 }, { code: 'edited_on_target', count: 1 }],
    });
    const stopped = await request(app).post(at('/old-copies/stop'));
    expect([stopped.status, stopped.body.oldCopies]).toEqual([200, expect.objectContaining({ removed: 12, state: 'stopped', stoppedBecause: 'stopped_by_hand', endedAt: expect.any(String) })]);
    expect(answersAs('moves/old-copies/stop', 'post', '200', stopped.body)).toBe(true);
    expect(answersAs('moves/old-copies', 'get', '200', (await request(app).get(at('/old-copies'))).body)).toBe(true);
    // Once stopped it can be pressed again, for what is there then.
    expect((await press(await asOnThePage())).body.oldCopies).toMatchObject({ count: 30, removed: 0, state: 'going' });
  });

  it('waits while the migration is paused, and is over once it is finished, also where it runs again', async () => {
    await moved(5);
    await press(await asOnThePage());
    const now = async () => [(await request(app).get(at('/old-copies'))).body.oldCopies, (await list()).oldCopies];
    await sql(`UPDATE mailbox_mapping SET status = 'paused'`);
    for (const order of await now()) expect(order).toMatchObject({ state: 'going', waits: true });
    await sql(`UPDATE mailbox_mapping SET status = 'active'`);
    for (const order of await now()) expect(order).toEqual({ orderedAt: expect.any(String), count: 5, removed: 0, stayed: [], state: 'going' });
    await sql(`UPDATE mailbox_mapping SET status = 'done'`);
    const over = { state: 'stopped', stoppedBecause: 'not_running', endedAt: expect.any(String) };
    for (const order of await now()) expect(order).toMatchObject(over);
    // What somebody was told is over stays so.
    await sql(`UPDATE mailbox_mapping SET status = 'active'`);
    for (const order of await now()) expect(order).toMatchObject(over);
    expect((await press(await asOnThePage())).body.oldCopies).toMatchObject({ count: 5, state: 'going' });
  });

  it('a Stop where nothing was ordered says nothing was', async () => {
    const res = await request(app).post(at('/old-copies/stop'));
    expect([res.status, res.body]).toEqual([200, {}]);
  });
});
