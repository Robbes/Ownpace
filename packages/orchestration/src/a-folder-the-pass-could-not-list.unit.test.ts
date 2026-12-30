// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DATA TYPE WITH A FOLDER ITS PASS COULD NOT LIST IS NOT A FINISHED ONE
 * (2026-09-29; workplan 0055 T3 (e), the owner's "2a").
 *
 * The shared loop skips a folder the source will not list and carries on. The
 * runner decides what the status row says, and in both processes that run a
 * pass it must say the same: not `completed`, because the folder is asked for
 * again on the next pass, and the folder named, after any pause's write so
 * that write cannot clear it. A pass that listed everything clears an earlier
 * note.
 *
 * And a pass that has part of the last 90 days, and leaves the rest to the next
 * one, is not a finished one either; what an earlier pass failed on is over all
 * the same, because this one threw nothing (2026-12-30).
 *
 * The appliance's loop is driven for real, with the calendar sync replaced by
 * one whose result is set per test; the managed worker's task is pinned by
 * reading its source, the way `a-failure-with-its-reference.unit.test.ts` pins
 * it.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPgliteDb, runMigrations, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import {
  log,
  parseMappingConfig,
  phasesOfTheMigration,
  type BudgetPause,
  type MigrationStatus,
  type MigrationStatusStore,
  type SwitchedOffState,
  type UnreadCollection,
} from '@openmig/shared';

const next = vi.hoisted(() => ({
  unread: undefined as ReadonlyArray<unknown> | undefined,
  budgetPause: undefined as unknown,
}));

vi.mock('@openmig/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/core')>();
  return {
    ...actual,
    runCalendarSync: async () => ({
      collectionsListed: 2,
      scanned: 1,
      created: 1,
      skipped: 0,
      adopted: 0,
      updated: 0,
      failed: 0,
      moved: 0,
      deletions: [],
      ...(next.unread ? { unreadCollections: next.unread } : {}),
      ...(next.budgetPause ? { budgetPause: next.budgetPause } : {}),
    }),
  };
});

const { runAllDomains } = await import('./orchestration.ts');

/** The reader the pass asks again (2026-10-05), answering what the firing's own reading answers. */
const ACTIVE_NOW = async () => ({ anyRuns: true, grantWithdrawnAt: null, phaseOf: phasesOfTheMigration('active') });

const TENANT = '00000000-0000-4000-8000-0000000002a0';
const MAPPING = '11111111-1111-4111-8111-1111111102a0';
const PASSWORD_ENV = 'A_PASSWORD_FOR_THE_2A_UNREAD_FOLDER_TEST';

const dav = {
  type: 'caldav',
  url: 'https://cloud.example.invalid/remote.php/dav',
  user: 'someone',
  auth: { kind: 'login', passwordFromEnv: PASSWORD_ENV },
};

const mapping = () =>
  parseMappingConfig({
    tenantId: TENANT,
    mappingId: MAPPING,
    source: dav,
    target: dav,
    domains: { calendar: { enabled: true, source: dav, target: dav } },
  });

const TEAM: UnreadCollection = {
  collection: '/calendars/someone/team/',
  name: 'Team',
  error: '503 Service Unavailable',
  errorWithoutNames: '503 Service Unavailable',
  category: 'unknown',
  reference: '2a2a2a2a',
};

const CEILING: BudgetPause = {
  provider: 'caldav.example.invalid',
  spentBytes: 10,
  ceilingBytes: 10,
  windowResetsAt: null,
};

/** Every write the pass made to the status row, in order, with what it wrote. */
const writes: Array<[string, unknown?]> = [];

const recording = (withNote: boolean, copiedOnce = true): MigrationStatusStore => ({
  initDomainStatus: async () => {},
  markInProgress: async () => void writes.push(['markInProgress']),
  markCompleted: async () => void writes.push(['markCompleted']),
  markPaused: async () => void writes.push(['markPaused']),
  markFailed: async (_t, _m, _d, error) => void writes.push(['markFailed', error]),
  markSwitchedOff: async (): Promise<SwitchedOffState> => ({ state: 'skipped' }),
  markSwitchedOn: async () => {},
  // The calendar copied once before, so the pass owes no last 90 days first
  // (workplan 0170): what is under test is the unread folder.
  getStatus: async () =>
    copiedOnce ? [{ domain: 'calendar', completedAt: '2026-09-01T00:00:00.000Z' } as MigrationStatus] : [],
  ...(withNote
    ? {
        forgetTheLastFailure: async () => void writes.push(['forgetTheLastFailure']),
        noteUnreadCollections: async (_t, _m, _d, unread) =>
          void writes.push(['noteUnreadCollections', unread.map((u) => u.name)]),
      }
    : {}),
});

let driver: LedgerDriver;
let ledgerDb: PgDatabase;

beforeAll(async () => {
  process.env[PASSWORD_ENV] = 'not-a-real-password';
  const made = await createPgliteDb({});
  driver = made.driver;
  ledgerDb = made.db;
  await runMigrations({ driver, logger: () => {} });
}, 120_000);
afterAll(async () => {
  delete process.env[PASSWORD_ENV];
  await driver?.end();
});
beforeEach(() => {
  writes.length = 0;
  next.unread = undefined;
  next.budgetPause = undefined;
});
afterEach(() => vi.restoreAllMocks());

const pass = (withNote = true, copiedOnce = true) =>
  runAllDomains(mapping(), recording(withNote, copiedOnce), phasesOfTheMigration('active'), ACTIVE_NOW, { ledgerDb });

describe("the appliance's pass, for a data type with a folder it could not list", () => {
  it('does not mark it completed, and names the folder', async () => {
    next.unread = [TEAM];
    vi.spyOn(log, 'warn').mockImplementation(() => {});

    await pass();

    expect(writes).toEqual([['markInProgress'], ['noteUnreadCollections', ['Team']]]);
  });

  it('names the folder after the pause is written, so the pause cannot clear it', async () => {
    next.unread = [TEAM];
    next.budgetPause = CEILING;
    vi.spyOn(log, 'warn').mockImplementation(() => {});
    vi.spyOn(log, 'info').mockImplementation(() => {});

    await pass();

    expect(writes).toEqual([['markInProgress'], ['markPaused'], ['noteUnreadCollections', ['Team']]]);
  });

  it('says so in its log with the references and without the names, which are the owner’s', async () => {
    next.unread = [TEAM];
    const said = vi.spyOn(log, 'warn').mockImplementation(() => {});

    await pass();

    const lines = said.mock.calls.map((c) => c.join(' ')).filter((l) => l.includes('could not be listed'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('2a2a2a2a');
    expect(lines[0]).not.toContain('Team');
  });

  it('says the destination’s one answer once, however many calendars it refused', async () => {
    const refused = { side: 'target', errorWithoutNames: 'status 403', reference: '3b3b3b3b' } as const;
    next.unread = [
      { ...TEAM, ...refused },
      { ...TEAM, ...refused, collection: '/calendars/someone/choir/', name: 'Choir' },
    ];
    const said = vi.spyOn(log, 'warn').mockImplementation(() => {});

    await pass();

    const [line, ...others] = said.mock.calls.map((c) => c.join(' ')).filter((l) => l.includes('at the destination'));
    expect(others).toEqual([]);
    expect(line).toContain('2 collection(s) could not be made at the destination');
    expect(line).toMatch(/Refs: 3b3b3b3b\.$/);
    expect(writes).toEqual([['markInProgress'], ['noteUnreadCollections', ['Team', 'Choir']]]);
  });

  it('still does not mark it completed with a store that cannot hold the note', async () => {
    next.unread = [TEAM];
    vi.spyOn(log, 'warn').mockImplementation(() => {});

    await pass(false);

    expect(writes).toEqual([['markInProgress']]);
  });
});

describe("the appliance's pass, for a data type that listed every folder", () => {
  it('marks it completed, and clears any note an earlier pass wrote', async () => {
    await pass();

    expect(writes).toEqual([['markInProgress'], ['markCompleted'], ['noteUnreadCollections', []]]);
  });
});

const HERE = dirname(fileURLToPath(import.meta.url));

describe("the appliance's pass, for a data type whose last 90 days are not all in yet", () => {
  // The window is kept beside the cursors, and a cursor belongs to a migration.
  beforeAll(async () => {
    const conn = await driver.acquire();
    try {
      await conn.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'fixture', 'active')`, [TENANT]);
      await conn.query(
        `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
         VALUES ($1, $1, 'source', 'caldav', 'fixture', 'connected', '{}'::jsonb)`,
        [TENANT],
      );
      await conn.query(
        `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $1, $1, 'src', '<mailbox>')`,
        [TENANT],
      );
      await conn.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $2, 'active')`, [
        MAPPING,
        TENANT,
      ]);
    } finally {
      conn.release();
    }
  });

  it('does not mark it completed, and takes off what an earlier pass failed on', async () => {
    await pass(true, false);
    expect(writes).toEqual([['markInProgress'], ['forgetTheLastFailure'], ['noteUnreadCollections', []]]);
  });

  it('names a folder it could not list after that, so nothing takes the name off', async () => {
    next.unread = [TEAM];
    vi.spyOn(log, 'warn').mockImplementation(() => {});
    await pass(true, false);
    expect(writes).toEqual([['markInProgress'], ['forgetTheLastFailure'], ['noteUnreadCollections', ['Team']]]);
  });
});

describe("the managed worker's task", () => {
  const worker = readFileSync(join(HERE, '../../..', 'apps/worker/src/jobs/run-delta-sync.ts'), 'utf8');

  it('marks a data type completed only when the pass neither paused nor left a folder unread', () => {
    expect(worker).toMatch(/const unread = result\.unreadCollections \?\? \[\];/);
    // Nor held new items at the data ceiling (0109 T6), the third thing it
    // asks; nor left its last 90 days short of the end (workplan 0170), the fourth.
    // A migration of only the last 90 days has a mark of its own (2026-12-23),
    // which asks whether *Copy everything* was pressed meanwhile: under the
    // same four, and each mark is made in this one place.
    const marks = /if \(!pause && unread\.length === 0 && held === 0 && !firstCopyOwed\) \{([\s\S]*?)\n {10}\} else if \(pause\) \{/.exec(worker)?.[1];
    expect(marks, 'the branch that marks a data type completed').toBeDefined();
    for (const mark of [/\.markCompleted\(/g, /\.markWindowCompleted\(/g]) {
      expect(marks!.match(mark), String(mark)).toHaveLength(1);
      expect(worker.match(mark), String(mark)).toHaveLength(1);
    }
  });

  it('names the folders after the pause is written, on every pass that returned', () => {
    const paused = worker.indexOf('.markPaused(');
    const noted = worker.indexOf('.noteUnreadCollections(tenantId, mappingId, domain, unread)');
    expect(paused).toBeGreaterThan(0);
    expect(noted).toBeGreaterThan(paused);
    // Outside the pause's branch: the note is written or cleared either way.
    expect(worker.slice(paused, noted)).toMatch(/\n {10}\}\n/);
  });
});
