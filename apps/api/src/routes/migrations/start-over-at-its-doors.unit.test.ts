// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * *BEGIN OPNIEUW* / *START OVER* AT THE MANAGED API'S DOORS (workplan 0190 T6).
 *
 * The real doors over a real in-process ledger (PGlite), under the role that the API has, with only the queue's producer replaced. What a pass makes
 * of an order is core's. What a pass writes is written here by hand, with the functions that it uses. The same story on a PostgreSQL with two
 * connections at once is `starting-over-at-its-doors.integration.test.ts` in the ledger, and the appliance has its own file.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { PgCursorStore, StartingOver, applyMappingStatusChange, pgliteDriver, runMigrations, startOverOf, withTenant } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import type { LedgerDriver } from '@openmig/ledger';
import {
  START_OVER_AFTER_CUTOVER,
  START_OVER_COUNT_CHANGED,
  START_OVER_FINISHED,
  START_OVER_KINDS_REQUIRED,
  START_OVER_PLACES_CHANGED,
  START_OVER_PLACES_REQUIRED,
  START_OVER_STANDS,
  START_OVER_SWITCH_UNDER_WAY,
  noteStartOverCounted,
  noteStartOverRemoved,
  startOverOrdered,
  type StartOverOf,
  type StartOverResponse,
  type StartOverSoFar,
} from '@openmig/shared';
import { M, specChecker } from '../../__tests__/doors-that-start-work.ts';

// UUID family 0190d600-…, unused elsewhere in the repo.
const TENANT = '0190d600-e29b-41d4-a716-446655440001';
const OTHER_TENANT = '0190d600-e29b-41d4-a716-446655440002';
const CONN = '0190d600-e29b-41d4-a716-446655440011';
const BOX = '0190d600-e29b-41d4-a716-446655440021';
const MAPPING = '0190d600-e29b-41d4-a716-446655440031';
const NOWHERE = '0190d600-e29b-41d4-a716-446655440039';

const CHECKER = specChecker(join(import.meta.dirname, '..', '..', '..', 'docs', 'openapi.yaml'));
const answersAs = (path: string, method: 'get' | 'post', status: string, body: unknown): boolean =>
  CHECKER.satisfies(CHECKER.responseSchema({ spec: `${M}/${path}`, method } as unknown as Parameters<typeof CHECKER.responseSchema>[0], status).schema, body);

let driver: LedgerDriver;
const signedIn = { tenantId: TENANT, userId: 'robin', userRole: 'owner' };

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, signedIn);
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
const { default: attentionRoutes } = await import('../attention.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);
app.use('/api/attention', attentionRoutes);

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

let row = 0;
const copies = async (domain: string, status = 'copied'): Promise<void> => {
  row += 1;
  await sql(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status) VALUES ($1,$2,$3,'c',$4,$5,$6)`,
    [TENANT, MAPPING, domain, `k${row}`, row.toString(16).padStart(64, '0'), status],
  );
};
const path = (domain: string, state: string) =>
  sql(`INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, updated_at) VALUES ($1,$2,$3,$4,now(),now())
       ON CONFLICT (mapping_id, domain) DO UPDATE SET state = EXCLUDED.state`, [TENANT, MAPPING, domain, state]);
const status = async () => (await sql('SELECT status FROM mailbox_mapping WHERE id = $1', [MAPPING]))[0]!.status;
const set = (column: string, value: unknown) => sql(`UPDATE mailbox_mapping SET ${column} = $2 WHERE id = $1`, [MAPPING, value]);

const url = (rest = '', mapping = MAPPING) => `/api/migrations/${mapping}/start-over${rest}`;
const read = async () => (await request(app).get(url())).body as StartOverResponse;
const press = (rest: string, body: object = {}) => request(app).post(url(rest)).send(body);
const audited = async (like = 'start_over.%') =>
  (await sql('SELECT actor, action, detail FROM audit_log WHERE tenant_id = $1 AND action LIKE $2 ORDER BY at', [TENANT, like])).map(({ actor, action, detail }) => [actor, action, detail]);

/** As a pass, in the migration's own books. */
const asAPass = <T>(fn: (of: StartOverOf) => Promise<T>): Promise<T> => withTenant(driver, TENANT, (db) => fn(startOverOf(db, TENANT, MAPPING)));
const COUNTED_AT = '2027-01-02T10:05:00.000Z';
const counted = (kinds: StartOverSoFar['kinds'] = { email: { goes: 3, alreadyGone: 0, stays: { only_copy: { count: 1, names: ['Invoice 12'] } }, done: true } }) =>
  asAPass(async (of) => noteStartOverCounted(of, { of: (await startOverOrdered(of))!.at, kinds, endedAt: COUNTED_AT }));
const PLACES = [
  { domain: 'file' as const, id: 'Photos', name: 'Photos' },
  { domain: 'file' as const, id: 'Work', name: 'Work' },
];
/** The removal came to its end, the books are as a draft's, and it asks about two places. */
const removedAll = () =>
  asAPass(async (of) => {
    await noteStartOverRemoved(of, { of: (await startOverOrdered(of))!.confirmed!.at, kinds: { email: { goes: 3, alreadyGone: 0, stays: {} } }, places: { removed: 1, asked: PLACES }, endedAt: COUNTED_AT });
  }).then(() => sql(`DELETE FROM item WHERE status <> 'tombstoned'`));
async function toItsEnd(): Promise<void> {
  await press('', { kinds: ['email'] });
  await counted();
  await press('/confirm', { countedAt: COUNTED_AT, goes: 3 });
  await removedAll();
  queue.asked.length = 0;
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  for (const id of [TENANT, OTHER_TENANT]) await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [id, `o ${id}`]);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','d','{}'::jsonb,'connected')`, [CONN, TENANT]);
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`, [BOX, TENANT, CONN]);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [MAPPING, TENANT, BOX]);
  for (const domain of ['email', 'file']) await sql('INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)', [TENANT, MAPPING, domain]);
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  for (const table of ['item', 'cursor', 'audit_log', 'share_grant', 'cutover_state', 'platform_pause']) await sql(`DELETE FROM ${table}`);
  await sql(`UPDATE mailbox_mapping SET status = 'active', grant_withdrawn_at = NULL, source_secret_ref = NULL`);
  for (const domain of ['email', 'file']) await path(domain, 'active');
  Object.assign(signedIn, { tenantId: TENANT, userId: 'robin', userRole: 'owner' });
  queue.asked.length = 0;
  queue.fails = false;
  vi.restoreAllMocks();
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

describe('whether the button is there', () => {
  it('offers the kinds of which there is a copy of ours, and no other', async () => {
    await copies('email');
    await copies('file', 'updated');
    await copies('calendar', 'adopted');
    await copies('contact', 'failed');
    await copies('task', 'tombstoned');
    const res = await request(app).get(url());
    expect([res.status, res.body]).toEqual([200, { offered: { ok: true, kinds: ['email', 'file'] } }]);
    expect(answersAs('start-over', 'get', '200', res.body)).toBe(true);
  });

  it('says why it is not: nothing of ours, switched over, or finished', async () => {
    expect((await read()).offered).toEqual({ ok: false, why: 'nothing_copied' });
    await copies('email');
    // One data type is enough, and here the migration goes on with the other.
    await path('email', 'cutover');
    expect((await read()).offered).toEqual({ ok: false, why: 'after_cutover' });
    await set('status', 'done');
    expect((await read()).offered).toEqual({ ok: false, why: 'finished' });
  });

  // The page and the press asked each for itself, and a button stood there whose press was refused whatever was chosen (2027-01-02).
  it.each([
    ['finished', () => set('status', 'done'), 'finished'],
    ['after_cutover', () => path('file', 'cutover'), 'after_cutover'],
    ['nothing_copied', () => sql('DELETE FROM item'), 'kinds_required'],
    ['grant_withdrawn', () => set('grant_withdrawn_at', '2027-01-01T10:00:00Z'), 'grant_withdrawn'],
    ['switch_under_way', () => sql(`INSERT INTO cutover_state (tenant_id, mapping_id, state) VALUES ($1,$2,'READY_FOR_CUTOVER')`, [TENANT, MAPPING]), 'switch_under_way'],
  ])('where its press is refused it is not there, and the page is told why: %s', async (why, arrange, error) => {
    await copies('email');
    expect((await read()).offered).toEqual({ ok: true, kinds: ['email'] });
    await arrange();
    const body = await read();
    expect(body).toEqual({ offered: { ok: false, why } });
    expect(answersAs('start-over', 'get', '200', body)).toBe(true);
    expect((await press('', { kinds: ['email'] })).body.error).toBe(error);
  });
});

describe('not after the switch', () => {
  beforeEach(async () => {
    await copies('email');
    await copies('file');
  });
  const neither = async () => {
    const { offered } = await read();
    const res = await press('', { kinds: ['email'] });
    expect([offered, res.status, res.body.error]).toEqual([{ ok: false, why: 'after_cutover' }, 409, 'after_cutover']);
  };

  it('of a data type that an appliance has switched off in its file since', async () => {
    await path('file', 'cutover');
    // What its start writes for `"files": { "enabled": false }` (`recordScope`).
    await sql(`UPDATE scope_selection SET included = false WHERE mapping_id = $1 AND domain = 'file'`, [MAPPING]);
    try {
      await neither();
    } finally {
      await sql('UPDATE scope_selection SET included = true WHERE mapping_id = $1', [MAPPING]);
    }
  });

  it('of one data type, where an operator has paused the migration by hand since', async () => {
    await path('file', 'cutover');
    // The incident runbook's own statement. It leaves the data types as they are, and every gate goes by the status then.
    await sql(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [MAPPING]);
    await neither();
  });

  it('in every state that the two data types can be in', async () => {
    const states = ['ready', 'active', 'paused', 'cutover', 'continuous', 'done'] as const;
    const wrong: string[] = [];
    for (const whole of ['active', 'paused', 'cutover', 'continuous'] as const) {
      for (const mail of states) for (const file of states) {
        await set('status', whole);
        await path('email', mail);
        await path('file', file);
        const { offered } = await read();
        if (offered.ok && [mail, file].some((one) => ['cutover', 'continuous', 'done'].includes(one))) wrong.push(`${whole}: mail ${mail}, files ${file}`);
      }
    }
    expect(wrong, 'offered, though a data type has switched over').toEqual([]);
  }, 60_000);
});

describe('the press', () => {
  it('pauses the migration, keeps the order and asks for one pass', async () => {
    await copies('email');
    await copies('file');
    const res = await press('', { kinds: ['file', 'email'] });
    expect(res.status, JSON.stringify(res.body)).toBe(202);
    expect(res.body).toEqual({ startOver: { state: 'counting', orderedAt: expect.any(String), kinds: ['email', 'file'] }, offered: { ok: true, kinds: ['email', 'file'] } });
    expect(answersAs('start-over', 'post', '202', res.body)).toBe(true);
    expect(queue.asked).toEqual(['run-delta-sync']);
    expect(await status()).toBe('paused');
    expect((await sql('SELECT DISTINCT state FROM path_lifecycle WHERE mapping_id = $1', [MAPPING])).map((r) => r.state)).toEqual(['paused']);
    expect(await audited()).toEqual([['robin', 'start_over.ordered', { mappingId: MAPPING, kinds: ['email', 'file'] }]]);
    expect(await audited('mapping.status')).toEqual([['robin', 'mapping.status', { mappingId: MAPPING, from: 'active', to: 'paused', via: 'start_over' }]]);
  });

  it('a second one is answered with the one that stands, and asks for nothing more', async () => {
    await copies('email');
    await copies('file');
    const first = await press('', { kinds: ['email'] });
    const second = await press('', { kinds: ['file'] });
    expect([second.status, second.body]).toEqual([202, first.body]);
    expect(queue.asked).toHaveLength(1);
    expect(await audited()).toHaveLength(1);
  });

  it('of a migration that is paused records no other pause', async () => {
    await copies('email');
    await set('status', 'paused');
    for (const domain of ['email', 'file']) await path(domain, 'paused');
    expect((await press('', { kinds: ['email'] })).status).toBe(202);
    expect(await audited('mapping.status')).toEqual([]);
  });

  it('says of what was chosen how many things are shared, and with how many people', async () => {
    await copies('file');
    const grant = (hash: string, subject: string, item: string, grantee: string | null, state: string) =>
      sql(`INSERT INTO share_grant (tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, raw, verdict, verdict_target, state, item_key, decided_at)
           VALUES ($1,$2,$3,$4,$5,$6,'reader','r','clean','t',$7,$5,CASE WHEN $7 = 'open' THEN NULL ELSE now() END)`, [TENANT, MAPPING, hash, subject, item, grantee, state]);
    await grant('1', 'drive_item', 'plan', 'sam@example.test', 'applied');
    await grant('2', 'drive_item', 'plan', 'Kim@example.test', 'done_manual');
    await grant('3', 'drive_item', 'notes', 'kim@example.test', 'applied');
    await grant('4', 'drive_item', 'open', 'noor@example.test', 'open');
    await grant('5', 'calendar', 'other kind', 'noor@example.test', 'applied');
    await grant('6', 'drive_item', 'by link', null, 'applied');
    expect((await press('', { kinds: ['file'] })).body.startOver.shared).toEqual({ things: 3, people: 2 });
  });

  it.each([
    ['names no kind', {}],
    ['names one that has no copy of ours', { kinds: ['email', 'file'] }],
  ])('that %s is refused, and nothing was paused', async (_what, body) => {
    await copies('email');
    const res = await press('', body);
    expect([res.status, res.body]).toEqual([400, { ...START_OVER_KINDS_REQUIRED }]);
    expect(await status()).toBe('active');
    expect(queue.asked).toEqual([]);
  });

  it.each([
    ['one data type has switched over', () => path('file', 'cutover'), START_OVER_AFTER_CUTOVER],
    ['the migration is finished', () => set('status', 'done'), START_OVER_FINISHED],
    ['a cutover is prepared', () => sql(`INSERT INTO cutover_state (tenant_id, mapping_id, state) VALUES ($1,$2,'READY_FOR_CUTOVER')`, [TENANT, MAPPING]), START_OVER_SWITCH_UNDER_WAY],
  ])('is refused once %s', async (_when, arrange, refusal) => {
    await copies('email');
    await arrange();
    const before = await status();
    const res = await press('', { kinds: ['email'] });
    expect([res.status, res.body]).toEqual([409, { ...refusal }]);
    expect(await status()).toBe(before);
    expect(queue.asked).toEqual([]);
    expect((await read()).startOver).toBeUndefined();
  });

  it('is refused where the person took their permission back', async () => {
    await copies('email');
    await set('grant_withdrawn_at', '2027-01-01T10:00:00Z');
    const res = await press('', { kinds: ['email'] });
    expect([res.status, res.body.error]).toEqual([409, 'grant_withdrawn']);
    expect(await status()).toBe('active');
  });

  it('that could not ask for a pass did nothing: nothing stands, and the migration runs as it did', async () => {
    await copies('email');
    queue.fails = true;
    const res = await press('', { kinds: ['email'] });
    expect([res.status, res.body.error]).toEqual([500, 'start_over_order_failed']);
    expect(await read()).toEqual({ offered: { ok: true, kinds: ['email'] } });
    expect(await status()).toBe('active');
    expect((await sql('SELECT DISTINCT state FROM path_lifecycle WHERE mapping_id = $1', [MAPPING])).map((r) => r.state)).toEqual(['active']);
  });
});

describe('the confirmation', () => {
  beforeEach(async () => {
    await copies('email');
    await press('', { kinds: ['email'] });
    queue.asked.length = 0;
  });

  it('with the number that was counted has a pass begin', async () => {
    await counted();
    expect((await read()).startOver).toMatchObject({ state: 'counted', counted: { at: COUNTED_AT, goes: 3 } });
    const res = await press('/confirm', { countedAt: COUNTED_AT, goes: 3 });
    expect([res.status, res.body.startOver.state]).toEqual([202, 'removing']);
    expect(answersAs('start-over/confirm', 'post', '202', res.body)).toBe(true);
    expect(queue.asked).toEqual(['run-delta-sync']);
    expect((await audited()).at(-1)).toEqual(['robin', 'start_over.confirmed', { mappingId: MAPPING, kinds: ['email'], count: 3 }]);
  });

  it.each([
    ['another number', { countedAt: COUNTED_AT, goes: 4 }],
    ['another count', { countedAt: '2027-01-02T10:04:00.000Z', goes: 3 }],
    ['nothing', {}],
  ])('with %s is refused, and nothing goes', async (_what, body) => {
    await counted();
    const res = await press('/confirm', body);
    expect([res.status, res.body]).toEqual([409, { ...START_OVER_COUNT_CHANGED }]);
    expect((await read()).startOver?.state).toBe('counted');
    expect(queue.asked).toEqual([]);
  });

  it('is refused before there is a count, and after a Stop', async () => {
    expect((await press('/confirm', { countedAt: COUNTED_AT, goes: 0 })).status).toBe(409);
    await counted();
    await press('/stop');
    expect((await press('/confirm', { countedAt: COUNTED_AT, goes: 3 })).body.error).toBe('count_changed');
    expect((await read()).startOver).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
  });

  // Two windows, or an answer that was lost on the way. It read that nothing was removed, beside how many were gone (2027-01-02).
  it('that was given already is no refusal: it is told how far the order is, at each step', async () => {
    await counted();
    const again = () => press('/confirm', { countedAt: COUNTED_AT, goes: 3 });
    expect((await again()).status).toBe(202);
    queue.asked.length = 0;
    await asAPass(async (of) => noteStartOverRemoved(of, { of: (await startOverOrdered(of))!.confirmed!.at, kinds: { email: { goes: 2, alreadyGone: 0, stays: {} } } }));
    const going = await again();
    expect([going.status, going.body.startOver]).toEqual([202, expect.objectContaining({ state: 'removing', removed: expect.objectContaining({ goes: 2 }) })]);
    expect(answersAs('start-over/confirm', 'post', '202', going.body)).toBe(true);
    // Nothing was written for it, and no pass was asked for.
    expect([queue.asked, (await audited()).filter(([, action]) => action === 'start_over.confirmed')]).toEqual([[], [expect.anything()]]);
    await press('/stop');
    expect((await again()).body.startOver).toMatchObject({ state: 'ended', because: 'stopped_by_hand', removed: { goes: 2 } });
    await path('file', 'cutover');
    expect((await again()).status).toBe(202);
    // And another number is refused still.
    expect((await press('/confirm', { countedAt: COUNTED_AT, goes: 4 })).status).toBe(409);
  });

  it('after a switch is refused, and the order has ended for good', async () => {
    await counted();
    await path('file', 'cutover');
    const res = await press('/confirm', { countedAt: COUNTED_AT, goes: 3 });
    expect([res.status, res.body]).toEqual([409, { ...START_OVER_AFTER_CUTOVER }]);
    // The switch undone does not bring it back.
    await path('file', 'paused');
    expect((await read()).startOver).toMatchObject({ state: 'ended', because: 'after_cutover' });
  });

  it('that could not ask for a pass leaves the count as it was, to be confirmed again', async () => {
    await counted();
    queue.fails = true;
    expect((await press('/confirm', { countedAt: COUNTED_AT, goes: 3 })).status).toBe(500);
    expect((await read()).startOver?.state).toBe('counted');
    expect(await status()).toBe('paused');
    queue.fails = false;
    expect((await press('/confirm', { countedAt: COUNTED_AT, goes: 3 })).status).toBe(202);
  });
});

describe('an order that stands while a data type switched over', () => {
  it('ends where somebody only looks, and stays over when the switch is undone', async () => {
    await copies('email');
    await press('', { kinds: ['email'] });
    await path('file', 'cutover');
    expect((await read()).startOver).toMatchObject({ state: 'ended', because: 'after_cutover' });
    await path('file', 'paused');
    expect((await read()).startOver).toMatchObject({ state: 'ended', because: 'after_cutover' });
  });
});

describe('Stop', () => {
  it('ends it at any step, and the migration stays paused', async () => {
    await copies('email');
    await press('', { kinds: ['email'] });
    queue.asked.length = 0;
    const res = await press('/stop');
    expect([res.status, res.body.startOver]).toEqual([200, expect.objectContaining({ state: 'ended', because: 'stopped_by_hand' })]);
    expect(answersAs('start-over/stop', 'post', '200', res.body)).toBe(true);
    expect(res.body).not.toHaveProperty('isADraft');
    expect(await status()).toBe('paused');
    expect(queue.asked).toEqual([]);
    expect((await audited()).at(-1)).toEqual(['robin', 'start_over.stopped', { mappingId: MAPPING, kinds: ['email'], count: 0 }]);
  });

  it('is there for a closed or held organisation too, and where nothing stands it changes nothing', async () => {
    expect((await press('/stop')).body).toEqual({ offered: { ok: false, why: 'nothing_copied' } });
    await copies('email');
    await press('', { kinds: ['email'] });
    await sql(`INSERT INTO platform_pause (started_by) VALUES ('operator')`);
    expect((await press('/stop')).body.startOver.state).toBe('ended');
    expect(await audited()).toHaveLength(2);
  });
});

describe('the places at the end', () => {
  beforeEach(async () => {
    await copies('email');
    await toItsEnd();
  });

  it('are asked about, and it says that the migration is a draft', async () => {
    const body = await read();
    expect(body).toMatchObject({ startOver: { state: 'ended', places: PLACES }, isADraft: true, offered: { ok: false, why: 'nothing_copied' } });
    expect(answersAs('start-over', 'get', '200', body)).toBe(true);
  });

  it('that somebody ticked are kept, with the names that the pass wrote, and a pass is asked for', async () => {
    const res = await press('/places', { which: [{ domain: 'file', id: 'Work', name: 'another name' }] });
    expect([res.status, res.body.startOver]).toEqual([202, expect.objectContaining({ state: 'removing', placesGoing: 1 })]);
    expect(answersAs('start-over/places', 'post', '202', res.body)).toBe(true);
    expect(queue.asked).toEqual(['run-delta-sync']);
    expect((await asAPass(startOverOrdered))?.places?.which).toEqual([1]);
    expect((await audited()).at(-1)).toEqual(['robin', 'start_over.places', { mappingId: MAPPING, kinds: ['email'], count: 1 }]);
    // Until a pass is through with them nothing starts.
    expect((await request(app).post(`/api/migrations/${MAPPING}/start`)).body.error).toBe('starting_over');
  });

  it('all left need no pass, and a hold does not stop that answer', async () => {
    await sql(`INSERT INTO platform_pause (started_by) VALUES ('operator')`);
    const res = await press('/places', { which: [] });
    expect([res.status, res.body.startOver.state]).toEqual([202, 'ended']);
    expect(res.body.startOver).not.toHaveProperty('places');
    expect(queue.asked).toEqual([]);
  });

  it('that it did not ask about are refused, and so is what cannot be read', async () => {
    const other = await press('/places', { which: [{ domain: 'file', id: 'Work' }, { domain: 'file', id: 'Private' }] });
    expect([other.status, other.body]).toEqual([409, { ...START_OVER_PLACES_CHANGED }]);
    const unread = await press('/places', { which: 'all' });
    expect([unread.status, unread.body]).toEqual([400, { ...START_OVER_PLACES_REQUIRED }]);
    expect((await read()).startOver?.places).toEqual(PLACES);
  });

  it.each([
    ['one of them', [{ domain: 'file', id: 'Work' }], 'removing'],
    ['none of them', [], 'ended'],
  ])('the same answer once more is no refusal either (%s)', async (_what, which, state) => {
    expect((await press('/places', { which })).status).toBe(202);
    queue.asked.length = 0;
    const again = await press('/places', { which: [...which, ...which] });
    expect([again.status, again.body.startOver.state]).toEqual([202, state]);
    expect([queue.asked, (await audited()).filter(([, action]) => action === 'start_over.places')]).toEqual([[], [expect.anything()]]);
    // Another one comes too late.
    expect((await press('/places', { which: [{ domain: 'file', id: 'Photos' }] })).body.error).toBe('places_changed');
  });

  it('are asked no more once it was started again, and once it copied something again', async () => {
    await copies('email');
    expect((await read()).startOver).not.toHaveProperty('places');
    expect((await press('/places', { which: [] })).body.error).toBe('places_changed');
    await sql('DELETE FROM item');
    await applyMappingStatusChange(driver, TENANT, { mappingId: MAPPING, from: 'paused', to: 'active', actor: 'robin', via: 'start' });
    expect(await read()).not.toHaveProperty('isADraft');
    expect((await press('/places', { which: [{ domain: 'file', id: 'Work' }] })).body.error).toBe('places_changed');
    await path('email', 'cutover');
    expect((await press('/places', { which: [] })).body.error).toBe('after_cutover');
  });

  it('what was removed earlier stays written down, and is no copy', async () => {
    await copies('email', 'tombstoned');
    expect(await read()).toMatchObject({ isADraft: true, startOver: { places: PLACES } });
  });

  // Its copies were gone by then, and the page said that the rest of them was still there (2027-01-02).
  it('a Stop while they go ends that, and the migration is at its beginning all the same', async () => {
    await press('/places', { which: [PLACES[1]!] });
    expect(await read()).not.toHaveProperty('isADraft');
    const { body } = await press('/stop');
    expect(body).toMatchObject({ isADraft: true, startOver: { state: 'ended', because: 'stopped_by_hand', removed: { goes: 3 } } });
    expect(body.startOver).not.toHaveProperty('places');
    expect(answersAs('start-over/stop', 'post', '200', body)).toBe(true);
  });
});

// The page goes by the status: it says nothing of an order while the migration runs. So a pause, weeks later, had the whole result come back: three items
// were removed, and once it is started Ownpace copies again what is gone, while all of it had been copied again (2027-01-02).
describe('once the migration ran again', () => {
  const runsAndIsPaused = async (): Promise<void> => {
    await applyMappingStatusChange(driver, TENANT, { mappingId: MAPPING, from: 'paused', to: 'active', actor: 'robin', via: 'start' });
    expect(await read(), 'while it runs').not.toHaveProperty('startOver');
    await applyMappingStatusChange(driver, TENANT, { mappingId: MAPPING, from: 'active', to: 'paused', actor: 'robin', via: 'update' });
  };

  it('nothing is told of its last order, whether that came to its end or was stopped, and the button is there', async () => {
    await copies('email');
    await toItsEnd();
    await copies('email');
    await runsAndIsPaused();
    expect(await read()).toEqual({ offered: { ok: true, kinds: ['email'] } });
    // The next one is another order, and is told.
    expect((await press('', { kinds: ['email'] })).body.startOver).toMatchObject({ state: 'counting' });
    await press('/stop');
    expect((await read()).startOver).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
    await runsAndIsPaused();
    expect(await read()).toEqual({ offered: { ok: true, kinds: ['email'] } });
  });

  it('one that copied nothing in the meantime is at its beginning still, which an appliance asks', async () => {
    await copies('email');
    await toItsEnd();
    await runsAndIsPaused();
    expect(await read()).toEqual({ offered: { ok: false, why: 'nothing_copied' }, isADraft: true });
    // And what it asked about the folders is not asked any more: they can hold what it copied.
    expect((await press('/places', { which: [PLACES[1]!] })).body.error).toBe('places_changed');
  });
});

describe('who', () => {
  beforeEach(() => copies('email'));

  it.each(['admin', 'member', 'viewer', ''])('a role "%s" orders and confirms nothing, and may read how far it is and stop it', async (role) => {
    await press('', { kinds: ['email'] });
    await counted();
    signedIn.userRole = role;
    for (const rest of ['', '/confirm', '/places']) {
      const res = await press(rest, { kinds: ['email'], countedAt: COUNTED_AT, goes: 3, which: [] });
      expect([rest, res.status, res.body.error]).toEqual([rest, 403, 'not_permitted']);
    }
    expect((await read()).startOver?.state).toBe('counted');
    // While it stands they can start, pause or delete nothing of it, and each of those says to press Stop.
    expect((await request(app).post(`/api/migrations/${MAPPING}/start`).send({})).body).toEqual({ ...START_OVER_STANDS });
    expect([START_OVER_STANDS.message, START_OVER_STANDS.messageNl]).toEqual([expect.stringMatching(/press Stop/i), expect.stringContaining('Stoppen')]);
    const stopped = await press('/stop');
    expect([stopped.status, stopped.body.startOver]).toEqual([200, expect.objectContaining({ state: 'ended', because: 'stopped_by_hand' })]);
  });

  it('another organisation finds no such migration, and changes nothing of it', async () => {
    await press('', { kinds: ['email'] });
    await counted();
    signedIn.tenantId = OTHER_TENANT;
    expect((await request(app).get(url())).status).toBe(404);
    for (const rest of ['', '/confirm', '/stop', '/places']) {
      const res = await press(rest, { kinds: ['email'], countedAt: COUNTED_AT, goes: 3, which: [] });
      expect([rest, res.status, res.body.error]).toEqual([rest, 404, 'migration_not_found']);
    }
    signedIn.tenantId = TENANT;
    expect((await read()).startOver?.state).toBe('counted');
    expect((await request(app).get(url('', NOWHERE))).status).toBe(404);
  });

  it.each([
    ['source_secret_ref', 'a-sealed-record'],
    ['grant_withdrawn_at', '2027-01-01T10:00:00Z'],
  ])('of an account that its person granted nothing is named (%s)', async (column, value) => {
    await press('', { kinds: ['email'] });
    await counted();
    expect(JSON.stringify(await read())).toContain('Invoice 12');
    await set(column, value);
    const body = await read();
    expect(JSON.stringify(body)).not.toContain('Invoice 12');
    expect(body.startOver?.counted?.kinds[0]?.stays).toEqual([{ why: 'only_copy', count: 1 }]);
    const stopped = await press('/stop');
    expect(JSON.stringify(stopped.body)).not.toContain('Invoice 12');
  });
});

// A count that nobody answers holds the migration for good, and nobody is mailed of it (2027-01-02).
describe('Needs you', () => {
  const needsYou = async (all = '') => (await request(app).get(`/api/attention${all}`)).body.mappings as Array<{ mappingId: string; startOverWaits?: true }>;

  it('lists a count that waits for an answer, and no other step', async () => {
    await copies('email');
    await press('', { kinds: ['email'] });
    expect(await needsYou(), 'while it is counted').toEqual([]);
    await counted();
    expect(await needsYou()).toEqual([expect.objectContaining({ mappingId: MAPPING, startOverWaits: true })]);
    // To an admin as well, who can stop it.
    signedIn.userRole = 'admin';
    expect(await needsYou()).toHaveLength(1);
    signedIn.userRole = 'owner';
    await press('/confirm', { countedAt: COUNTED_AT, goes: 3 });
    expect(await needsYou(), 'while it is removed').toEqual([]);
    expect((await needsYou('?all=true'))[0]).not.toHaveProperty('startOverWaits');
    await press('/stop');
    expect(await needsYou(), 'once it was stopped').toEqual([]);
  });

  it('and not one that a switch has ended since', async () => {
    await copies('email');
    await press('', { kinds: ['email'] });
    await counted();
    await path('file', 'cutover');
    expect(await needsYou()).toEqual([]);
  });
});

describe('the floor under the doors', () => {
  it('a status that would have it run is not written while it starts over, whoever writes it', async () => {
    const { movePathsWithMapping, CutoverStore } = await import('@openmig/ledger');
    await copies('email');
    await press('', { kinds: ['email'] });
    for (const to of ['active', 'cutover', 'continuous'] as const) {
      await expect(applyMappingStatusChange(driver, TENANT, { mappingId: MAPPING, from: 'paused', to, actor: 'cli', via: 'cutover' })).rejects.toThrow(StartingOver);
      await expect(withTenant(driver, TENANT, (db) => movePathsWithMapping(db, TENANT, MAPPING, { from: 'paused', to }))).rejects.toThrow(StartingOver);
    }
    await expect(withTenant(driver, TENANT, (db) => new CutoverStore(db).initializeCutover({ tenantId: TENANT as never, mappingId: MAPPING as never }))).rejects.toThrow(/starting over/);
    expect(await status()).toBe('paused');
    await press('/stop');
    await applyMappingStatusChange(driver, TENANT, { mappingId: MAPPING, from: 'paused', to: 'active', actor: 'cli', via: 'start' });
    expect(await status()).toBe('active');
  });

  it('a switch that is undone ends an order that nobody had looked at since', async () => {
    await copies('email');
    await press('', { kinds: ['email'] });
    await applyMappingStatusChange(driver, TENANT, { mappingId: MAPPING, from: 'cutover', to: 'active', actor: 'cli', via: 'rollback' });
    expect((await read()).startOver).toMatchObject({ state: 'ended', because: 'after_cutover' });
  });

  it('keeps what was ordered beside the cursors, where no pass lists it as a folder', async () => {
    await copies('email');
    await press('', { kinds: ['email'] });
    await withTenant(driver, TENANT, (db) => new PgCursorStore(db).startOver(TENANT as never, MAPPING as never));
    expect((await read()).startOver?.state).toBe('counting');
  });
});
