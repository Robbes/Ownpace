// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * *BEGIN OPNIEUW* / *START OVER* ON THE REAL APPLIANCE (workplan 0190 T6), over PGlite.
 *
 * One web bundle serves both editions, so the page asks the appliance what it asks the managed API (`start-over-at-its-doors.unit.test.ts`
 * there): the same five doors, the same refusals in the same words, the same answer. And while it stands, everything else that is sent to
 * the migration is refused. Every door of this edition under `/mappings/{id}` is read from its source, so one that is added later is pressed too.
 *
 * PGlite has one connection, so what a pass would write is written while the appliance is stopped.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver, startOverOf, withTenant } from '@openmig/ledger';
import {
  START_OVER_AFTER_CUTOVER,
  START_OVER_COUNT_CHANGED,
  START_OVER_KINDS_REQUIRED,
  START_OVER_PLACES_CHANGED,
  START_OVER_STANDS,
  noteStartOverCounted,
  noteStartOverRemoved,
  startOverOrdered,
  type StartOverOf,
  type StartOverResponse,
} from '@openmig/shared';
import { start, type SelfhostHandle } from './index.ts';
import { mappingSeed, uuidFromString } from './config-dir.ts';

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

// UUID family 0190d800-…, unused elsewhere in the repo.
const TENANT = '0190d800-e29b-41d4-a716-446655440001';
const MAPPING = '0190d800-e29b-41d4-a716-446655440002';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));
const COUNTED_AT = '2027-01-02T10:05:00.000Z';
const PLACE = { domain: 'file' as const, id: 'Work', name: 'Work' };

function configDir(): string {
  const dir = tempDir('ownpace-start-over-cfg-');
  const webdav = { type: 'webdav', url: 'http://localhost:1/dav/', user: 'nobody@invalid', auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' } };
  writeFileSync(
    join(dir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: webdav,
      target: webdav,
      domains: { files: { enabled: true, source: webdav, target: webdav } },
    }),
  );
  return dir;
}

const [cfg, dataDir] = [configDir(), tempDir('ownpace-start-over-db-')];
const boot = (): Promise<SelfhostHandle> => start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: 'localhost' });
async function whileItRuns<T>(fn: (ask: (path: string, body?: object, method?: string) => Promise<{ status: number; body: StartOverResponse & { error?: string } }>) => Promise<T>): Promise<T> {
  const handle = await boot();
  try {
    return await fn(async (path, body, method = body === undefined ? 'GET' : 'POST') => {
      const res = await fetch(`http://localhost:${handle.port}${path.startsWith('/') ? path : `/mappings/${MAPPING}/${path}`}`, {
        method,
        ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      });
      return { status: res.status, body: (await res.json()) as StartOverResponse & { error?: string } };
    });
  } finally {
    await handle.stop();
  }
}
async function inTheDatabase<T>(fn: (driver: ReturnType<typeof pgliteDriver>) => Promise<T>): Promise<T> {
  const driver = pgliteDriver({ dataDir });
  try {
    return await fn(driver);
  } finally {
    await driver.end();
  }
}
const sql = (text: string, params: unknown[] = []) =>
  inTheDatabase(async (driver) => {
    const conn = await driver.acquire();
    try {
      return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
    } finally {
      conn.release();
    }
  });
/** As a pass writes it. */
const asAPass = (fn: (of: StartOverOf) => Promise<void>) => inTheDatabase((driver) => withTenant(driver, TENANT, (db) => fn(startOverOf(db, TENANT, ROW))));

/** Every door of this edition that is for one migration and is not a GET, with something in the place of each name in it. */
function doorsInTheSource(): Array<{ method: string; path: string }> {
  const source = readFileSync(join(import.meta.dirname, 'index.ts'), 'utf8');
  const found = [...source.matchAll(/\/\^\\\/mappings\\\/\(\[\^\/\??\]\+\)([^\n]*?)\$\/\.exec\(req\.url\)/g)].map((m) => m[1]!);
  return [...new Set(found.flatMap((rest) => (rest.endsWith('(\\/stop)?') ? [rest.slice(0, -9), `${rest.slice(0, -9)}\\/stop`] : [rest])))].flatMap((rest) => {
    const path = rest
      .replace(/\(\?:\\\?\(\.\*\)\)\?/g, '') // a query
      .replaceAll('\\/', '/')
      .replace(/\/domains\/\(\[\^\/\??\]\+\)/, '/domains/file')
      .replace(/\(\[\^\/\??\]\+\)/g, 'a1');
    const choices = /\(([a-z|-]+)\)/.exec(path)?.[1]?.split('|');
    return (choices ? choices.map((one) => path.replace(/\([a-z|-]+\)/, one)) : [path]).map((one) => ({ method: one === '' ? 'PUT' : one.endsWith('/apply-deletions') ? 'PATCH' : 'POST', path: one }));
  });
}

describe('starting over, on the appliance', () => {
  it('goes through its steps, and refuses what the managed API refuses', async () => {
    // The first start writes the migration's rows; its copies go in beside them.
    await (await boot()).stop();
    await sql(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [ROW]);
    await whileItRuns(async (ask) => {
      expect(await ask('start-over')).toEqual({ status: 200, body: { offered: { ok: false, why: 'nothing_copied' } } });
      expect(await ask('start-over', { kinds: ['file'] })).toEqual({ status: 400, body: { ...START_OVER_KINDS_REQUIRED } });
      for (const step of ['', '/confirm', '/stop', '/places']) expect((await ask(`/mappings/no-such-migration/start-over${step}`, {})).status).toBe(404);
      expect((await ask('/mappings/no-such-migration/start-over')).status).toBe(404);
    });
    await sql(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status) VALUES ($1,$2,'file','Work','Work/plan.odt',$3,'copied')`,
      [TENANT, ROW, '1'.padStart(64, '0')],
    );

    await whileItRuns(async (ask) => {
      const pressed = await ask('start-over', { kinds: ['file'] });
      expect(pressed).toEqual({ status: 202, body: { startOver: { state: 'counting', orderedAt: expect.any(String), kinds: ['file'] }, offered: { ok: true, kinds: ['file'] } } });
      expect((await ask('start-over', { kinds: ['file'] })).body.startOver).toEqual(pressed.body.startOver);
      const all = (await ask('/status')).body as unknown as { mappings?: unknown };
      expect(JSON.stringify(all)).toContain('paused');

      // Nothing else is taken, by any door that the source has.
      const doors = doorsInTheSource().filter(({ path }) => !path.startsWith('/start-over'));
      const open = ['/moves/old-copies/stop', '/finish/mx-check'];
      expect(doors.map(({ path }) => path)).toEqual(expect.arrayContaining(['/start', '/run', '/finish', '', '/deletions/a1/apply', '/domains/file/resume', '/moves/old-copies', ...open]));
      expect(doors.length).toBeGreaterThan(20);
      for (const { method, path } of doors.filter((one) => !open.includes(one.path))) {
        expect([method, path, await ask(`/mappings/${MAPPING}${path}`, {}, method)]).toEqual([method, path, { status: 409, body: { ...START_OVER_STANDS } }]);
      }
      for (const path of ['/verify/start', '/confirm', `/correspondents/${MAPPING}/scan`]) expect(await ask(path, {})).toEqual({ status: 409, body: { ...START_OVER_STANDS } });
      for (const path of open) expect((await ask(`/mappings/${MAPPING}${path}`, {})).body.error).not.toBe('starting_over');
    });

    await asAPass(async (of) =>
      noteStartOverCounted(of, { of: (await startOverOrdered(of))!.at, kinds: { file: { goes: 1, alreadyGone: 0, stays: { only_copy: { count: 1, names: ['plan.odt'] } } } }, endedAt: COUNTED_AT }),
    );
    await whileItRuns(async (ask) => {
      // The operator's own account: nothing is left out.
      expect((await ask('start-over')).body.startOver).toMatchObject({ state: 'counted', counted: { at: COUNTED_AT, goes: 1, kinds: [{ stays: [{ why: 'only_copy', count: 1, names: ['plan.odt'] }] }] } });
      // It copies nothing until that is answered, so it stands under *Needs you*.
      const needsYou = async () => ((await ask('/attention')).body as unknown as { mappings: object[] }).mappings;
      expect(await needsYou()).toEqual([expect.objectContaining({ mappingId: MAPPING, startOverWaits: true })]);
      expect(await ask('start-over/confirm', { countedAt: COUNTED_AT, goes: 2 })).toEqual({ status: 409, body: { ...START_OVER_COUNT_CHANGED } });
      expect(await ask('start-over/confirm', { countedAt: COUNTED_AT, goes: 1 })).toMatchObject({ status: 202, body: { startOver: { state: 'removing' } } });
      expect(JSON.stringify(await needsYou())).not.toContain('startOverWaits');
      // The same one once more is no refusal (2027-01-02).
      expect(await ask('start-over/confirm', { countedAt: COUNTED_AT, goes: 1 })).toMatchObject({ status: 202, body: { startOver: { state: 'removing' } } });
    });

    await asAPass(async (of) =>
      noteStartOverRemoved(of, { of: (await startOverOrdered(of))!.confirmed!.at, kinds: { file: { goes: 1, alreadyGone: 0, stays: {} } }, places: { removed: 0, asked: [PLACE] }, endedAt: COUNTED_AT }),
    );
    await sql('DELETE FROM item WHERE mapping_id = $1', [ROW]);
    await whileItRuns(async (ask) => {
      expect((await ask('start-over')).body).toMatchObject({ isADraft: true, startOver: { state: 'ended', places: [PLACE] } });
      expect(await ask('start-over/places', { which: [{ domain: 'file', id: 'Private' }] })).toEqual({ status: 409, body: { ...START_OVER_PLACES_CHANGED } });
      expect(await ask('start-over/places', { which: [PLACE] })).toMatchObject({ status: 202, body: { startOver: { state: 'removing', placesGoing: 1 } } });
      expect((await ask('start', {})).body.error).toBe('starting_over');
      expect(await ask('start-over/stop', {})).toMatchObject({ status: 200, body: { startOver: { state: 'ended', because: 'stopped_by_hand' } } });
      // Over is over: it can be started.
      expect((await ask('start', {})).status).toBe(200);
    });
    const written = (await sql(`SELECT actor, action, detail FROM audit_log WHERE action LIKE 'start_over.%' ORDER BY at`)).map(({ actor, action, detail }) => [actor, action, detail] as const);
    // Nobody is at home at these accounts. A press has one run ask them, and not a second one right after it.
    expect(written.filter(([actor]) => actor !== 'operator').map(([actor, action]) => [actor, action])).toEqual([
      ['system:starting-over', 'start_over.counted'],
      ['system:starting-over', 'start_over.removed'],
      ['system:starting-over', 'start_over.removed'],
    ]);
    expect(written.filter(([actor]) => actor === 'operator')).toEqual([
      ['operator', 'start_over.ordered', { mappingId: ROW, kinds: ['file'] }],
      ['operator', 'start_over.confirmed', { mappingId: ROW, kinds: ['file'], count: 1 }],
      ['operator', 'start_over.places', { mappingId: ROW, kinds: ['file'], count: 1 }],
      ['operator', 'start_over.stopped', { mappingId: ROW, kinds: ['file'], count: 1 }],
    ]);

    await sql(`UPDATE path_lifecycle SET state = 'cutover' WHERE mapping_id = $1`, [ROW]);
    await sql(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [ROW]);
    await whileItRuns(async (ask) => {
      expect((await ask('start-over')).body.offered).toEqual({ ok: false, why: 'after_cutover' });
      expect(await ask('start-over', { kinds: ['file'] })).toEqual({ status: 409, body: { ...START_OVER_AFTER_CUTOVER } });
    });
  }, 180_000);
});
