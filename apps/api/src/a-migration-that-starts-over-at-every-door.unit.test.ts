// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHILE A MIGRATION STARTS OVER, NO OTHER DOOR CHANGES IT OR STARTS WORK ON IT (workplan 0190 T6).
 *
 * Its copies are being removed from the new account. A door that forgot to ask could have a pass put them back beside that, or have
 * somebody decide about a copy that is gone a moment later. There are more than thirty such doors, in two routers, and the next one is written by
 * somebody who thinks of something else. So this does not list them. It walks the real app:
 *
 *  1. EVERY ROUTE THAT CHANGES SOMETHING OF ONE MIGRATION (any method but GET, with `:mappingId` in its path) has the one handler that asks,
 *     `notWhileItStartsOver`, or stands in `NOT_ASKED` with the reason.
 *  2. IT ASKS FIRST: after sign-in and the role, and before the door's own handler.
 *  3. EACH IS PRESSED, over a real in-process ledger, while an order stands. Each answers 409 `starting_over` in both languages, as the description
 *     has it. Nothing was enqueued, and nothing was written.
 *  4. What starts a pass WITHOUT A PRESS asks too: the press that a repaired connection makes, and a grant that lands.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { join } from 'node:path';
import type express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations, startOverOf, withTenant, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { SecretStore } from '@openmig/core/secret-store';
import { START_OVER_STANDS, asMappingId, orderStartOver, startOverStands, stopStartOver } from '@openmig/shared';
import { specChecker } from './__tests__/doors-that-start-work.ts';

// UUID family 0190d700-…, unused elsewhere in the repo.
const TENANT = '0190d700-e29b-41d4-a716-446655440001';
const CONN = '0190d700-e29b-41d4-a716-446655440011';
const BOX = '0190d700-e29b-41d4-a716-446655440021';
const MAPPING = '0190d700-e29b-41d4-a716-446655440031';
const AN_ID = '0190d700-e29b-41d4-a716-446655440041';

/** The doors that stay open while an order stands, and why. */
const NOT_ASKED: Readonly<Record<string, string>> = {
  'POST /:mappingId/start-over': 'A second press is answered with the order that stands.',
  'POST /:mappingId/start-over/confirm': 'It is the next step of the order.',
  'POST /:mappingId/start-over/stop': 'It ends the order.',
  'POST /:mappingId/start-over/places': 'It is the last step of the order.',
  'POST /:mappingId/visit': 'The page sends it as it opens, and it only writes down that somebody looked.',
  'POST /:mappingId/moves/old-copies/stop': 'It stops a removal, and starts nothing.',
  'POST /:mappingId/links': 'Who may see the migration. Nothing of its copies, and no pass.',
  'DELETE /:mappingId/links/:linkId': 'The same.',
  'POST /:mappingId/finish/mx-check': 'It asks the DNS where mail goes, and changes nothing.',
  'PUT /:mappingId/consent': 'A yes to a list that is made from the old account. The scan that reads it asks.',
  'DELETE /:mappingId': 'Of the list of who writes: that list goes, and nothing of the migration. The migration\'s own delete asks, below.',
  'POST /:mappingId/senders/:correspondentId/actions': 'What a person does with one sender, in their own mailbox. No copy, and no pass.',
};
/** This one path is a door of two routers. The migration's own has to ask. */
const TWICE = 'DELETE /:mappingId';

let driver: LedgerDriver;
vi.mock('./middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'robin', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});
const { queue } = vi.hoisted(() => {
  process.env.SECRET_ENCRYPTION_KEY ??= '0190'.repeat(16);
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return { queue: { asked: [] as string[] } };
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('./__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (taskId: string) => {
    queue.asked.push(taskId);
    return 'run-1';
  }),
);

const { app } = await import('./index.ts');
const { default: migrationRoutes } = await import('./routes/migrations/index.ts');
const { default: correspondentRoutes } = await import('./routes/correspondents.ts');
const { notWhileItStartsOver } = await import('./routes/migrations/not-while-it-starts-over.ts');
const { startWhenGranted } = await import('./routes/migrations/start-when-granted.ts');
const { pressSyncNow } = await import('./routes/migrations/sync-now.ts');

interface Layer {
  readonly route?: { readonly path: string | string[]; readonly stack: ReadonlyArray<{ readonly method?: string; readonly handle: unknown }> };
  readonly handle?: { readonly stack?: Layer[] };
}
interface Door {
  readonly door: string;
  readonly method: string;
  readonly path: string;
  readonly handlers: readonly unknown[];
}
/** Every route under this router that changes something of one migration. */
function doorsOf(router: unknown): Door[] {
  return ((router as { stack?: Layer[] }).stack ?? []).flatMap(({ route, handle }) => {
    if (!route) return handle?.stack ? doorsOf(handle) : [];
    const methods = [...new Set(route.stack.map(({ method }) => method ?? 'all'))].filter((method) => !['get', 'head'].includes(method));
    return [route.path].flat().filter((path) => path.includes(':mappingId')).flatMap((path) =>
      methods.map((method) => ({ door: `${method.toUpperCase()} ${path}`, method, path, handlers: route.stack.filter((l) => (l.method ?? 'all') === method).map((l) => l.handle) })),
    );
  });
}
const asks = ({ handlers }: Door) => handlers.includes(notWhileItStartsOver);
const ofMigrations = doorsOf(migrationRoutes).map((door) => ({ ...door, under: '/api/migrations' }));
const ofLists = doorsOf(correspondentRoutes).map((door) => ({ ...door, under: '/api/correspondents' }));
const guarded = [...ofMigrations, ...ofLists].filter(asks);

const VALUES: Readonly<Record<string, string>> = { mappingId: MAPPING, domain: 'email', grantId: AN_ID, hash: 'a1'.repeat(32), action: 'retry' };
const filledIn = (path: string) => path.replace(/:([A-Za-z]+)/g, (_, name: string) => VALUES[name] ?? `no value for ${name}`);

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}
const inTheBooks = async () =>
  JSON.stringify([await sql('SELECT * FROM mailbox_mapping'), await sql('SELECT * FROM cursor'), await sql('SELECT * FROM scope_selection'), await sql('SELECT * FROM audit_log'), await sql('SELECT * FROM verification_run')]);

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'every door']);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','d','{}'::jsonb,'connected')`, [CONN, TENANT]);
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`, [BOX, TENANT, CONN]);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'paused')`, [MAPPING, TENANT, BOX]);
  await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'email',true)`, [TENANT, MAPPING]);
  await withTenant(driver, TENANT, (db) => orderStartOver(startOverOf(db, TENANT, MAPPING), { kinds: ['email'] }, new Date()));
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});

describe('every door that changes a migration asks whether it starts over', () => {
  it('finds the doors, so the rest is not vacuous', () => {
    expect(ofMigrations.length).toBeGreaterThan(30);
    expect(guarded.length).toBeGreaterThan(28);
    // And no other router of the app has one.
    expect(doorsOf((app as unknown as { router: unknown }).router)).toHaveLength(ofMigrations.length + ofLists.length);
  });

  it('or says here why it does not', () => {
    const silent = [...ofMigrations, ...ofLists].filter((door) => !asks(door));
    expect(silent.filter(({ door }) => !(door in NOT_ASKED)).map(({ door }) => door), 'give each `notWhileItStartsOver`, or say in NOT_ASKED why it stays open').toEqual([]);
    expect(silent.filter(({ door, under }) => door === TWICE && under === '/api/migrations')).toEqual([]);
    // Nothing is excused that is not there, or that asks.
    for (const door of Object.keys(NOT_ASKED)) expect(silent.map((one) => one.door), door).toContain(door);
  });

  it('asks before the door itself does anything', () => {
    for (const { door, handlers } of guarded) expect([door, handlers.indexOf(notWhileItStartsOver)]).toEqual([door, handlers.length - 2]);
  });

  const checker = specChecker(join(import.meta.dirname, '..', 'docs', 'openapi.yaml'));
  it.each(guarded.map((door) => [`${door.door} of ${door.under}`, door] as const))('%s answers that it is starting over, and does nothing', async (_name, { method, path, under }) => {
    const before = await inTheBooks();
    const res = await (request(app) as unknown as Record<string, (url: string) => request.Test>)[method]!(`${under}${filledIn(path)}`).send({});
    expect([res.status, res.body]).toEqual([409, { ...START_OVER_STANDS }]);
    const spec = `${under}${path.replace(/:([A-Za-z]+)/g, '{$1}')}`;
    const documented = (checker as unknown as { responseSchema: (door: object, status: string) => unknown }).responseSchema;
    // A door that describes its 409 without a body says it in words alone.
    let schema: { schema: Parameters<typeof checker.satisfies>[0] } | undefined;
    try {
      schema = documented({ spec, method }, '409') as typeof schema;
    } catch (error) {
      expect(String(error)).toMatch(/409 has no JSON body/);
    }
    if (schema) expect(checker.satisfies(schema.schema, res.body), spec).toBe(true);
    expect(await inTheBooks()).toBe(before);
    expect(queue.asked).toEqual([]);
  });
});

describe('what starts a pass without a press', () => {
  it('a press that a repaired connection makes says so too, and not that it is paused', async () => {
    let said: unknown;
    const res = { status: () => ({ json: (body: unknown) => void (said = body) }) };
    expect(await pressSyncNow(res, TENANT, MAPPING, {}, driver)).toBeNull();
    expect(said).toEqual({ ...START_OVER_STANDS });
  });

  it('a grant that lands starts nothing, where the same migration without an order would start', async () => {
    // Its person has another migration that runs, and it has a way in on both sides: what makes a grant start a draft.
    const [person, other] = ['0190d700-e29b-41d4-a716-446655440051', '0190d700-e29b-41d4-a716-446655440032'];
    await sql(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1,$2,'Robin')`, [person, TENANT]);
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [other, TENANT, BOX]);
    for (const mapping of [MAPPING, other]) await sql('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [mapping, person, TENANT]);
    const sealed = JSON.stringify(SecretStore.encryptCredentials({ password: 'an invented one' }).encrypted);
    await sql('UPDATE connection SET secret_ref = $1', [sealed]);
    const target = '0190d700-e29b-41d4-a716-446655440012';
    await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref) VALUES ($1,$2,'target','jmap','d','{}'::jsonb,'connected',$3)`, [target, TENANT, sealed]);
    const box = '0190d700-e29b-41d4-a716-446655440022';
    await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','n@example.invalid')`, [box, TENANT, target]);
    await sql('UPDATE mailbox_mapping SET target_mailbox_id = $1 WHERE id = $2', [box, MAPPING]);

    // One permission can be for several. The next one starts, as it does beside any that does not.
    const next = '0190d700-e29b-41d4-a716-446655440033';
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, target_folder_prefix) VALUES ($1,$2,$3,$4,'paused','next')`, [next, TENANT, BOX, box]);
    await sql('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [next, person, TENANT]);

    const land = () => startWhenGranted(driver, { tenantId: TENANT, mappingIds: [MAPPING, next], side: 'source' });
    expect(await land()).toEqual([next]);
    expect((await sql('SELECT status FROM mailbox_mapping WHERE id = $1', [MAPPING]))[0]!.status).toBe('paused');
    await withTenant(driver, TENANT, (db) => stopStartOver(startOverOf(db, TENANT, MAPPING), new Date()));
    expect(await withTenant(driver, TENANT, (db) => startOverStands(startOverOf(db, TENANT, MAPPING)))).toBe(false);
    expect(await land()).toEqual([asMappingId(MAPPING)]);
  });
});
