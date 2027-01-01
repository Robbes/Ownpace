// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A QUIET PASS ON THE APPLIANCE SAYS WHAT IT WAS (live, 2026-12-25).
 *
 * The appliance's line for a data type ended, for any pass that listed
 * collections and scanned no item, with *"N collection(s) listed and NOT ONE
 * ITEM scanned in any of them"*: the words for a data type that got nothing
 * out of any collection, said of every pass in which nothing was new. The
 * pass now says which it was (`a-pass-that-scanned-nothing.ts`, held in
 * `packages/shared` and, against the pass itself, in `packages/core`).
 *
 * What is held here is that the appliance's loop carries that through to its
 * line, for every data type it maps by hand. The loop is driven for real, with each data type's sync replaced
 * by one whose result is set per test, as
 * `a-folder-the-pass-could-not-list.unit.test.ts` drives it.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { createPgliteDb, runMigrations, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import {
  log,
  parseMappingConfig,
  phasesOfTheMigration,
  type MigrationStatus,
  type MigrationStatusStore,
  type ScannedNothing,
  type SwitchedOffState,
} from '@openmig/shared';

const next = vi.hoisted(() => ({
  scannedNothing: undefined as unknown,
  namesTaken: undefined as number | undefined,
}));

vi.mock('@openmig/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/core')>();
  /** A pass that listed one collection and scanned no item, with what it found. */
  const quiet = async () => ({
    collectionsListed: 1,
    scanned: 0,
    created: 0,
    skipped: 0,
    adopted: 0,
    updated: 0,
    failed: 0,
    moved: 0,
    deletions: [],
    ...(next.scannedNothing ? { scannedNothing: next.scannedNothing } : {}),
    ...(next.namesTaken ? { namesTaken: next.namesTaken } : {}),
  });
  return { ...actual, runShadowPass: quiet, runCalendarSync: quiet, runContactSync: quiet, runTaskSync: quiet, runFileSync: quiet };
});

const { runAllDomains } = await import('./orchestration.ts');

const ACTIVE_NOW = async () => ({ anyRuns: true, grantWithdrawnAt: null, phaseOf: phasesOfTheMigration('active') });

const TENANT = '00000000-0000-4000-8000-0000000025c0';
const MAPPING = '11111111-1111-4111-8111-1111111125c0';
const PASSWORD_ENV = 'A_PASSWORD_FOR_THE_QUIET_PASS_TEST';

const dav = (type: 'caldav' | 'carddav') => ({
  type,
  url: 'https://cloud.example.invalid/remote.php/dav',
  user: 'someone',
  auth: { kind: 'login', passwordFromEnv: PASSWORD_ENV },
});

const login = { kind: 'login', passwordFromEnv: PASSWORD_ENV };
const files = { type: 'webdav', url: 'https://cloud.example.invalid/remote.php/dav/files/someone/', user: 'someone', auth: login };
const mailFrom = { type: 'imap-oauth2', host: 'imap.example.invalid', port: 993, user: 'someone@example.invalid', auth: login };
const mailTo = {
  type: 'jmap',
  baseUrl: 'https://mail.example.invalid',
  user: 'someone@example.invalid',
  auth: { kind: 'basic', passwordFromEnv: PASSWORD_ENV },
};

/** The five data types the loop maps by hand, as its line names them. */
const DATA_TYPES = ['email', 'calendar', 'contact', 'task', 'file'] as const;
type DataType = (typeof DATA_TYPES)[number];
/** What the configuration calls each, and the two accounts it is copied between. */
const IN_THE_CONFIGURATION: Record<DataType, { readonly key: string; readonly source: unknown; readonly target: unknown }> = {
  email: { key: 'mail', source: mailFrom, target: mailTo },
  calendar: { key: 'calendar', source: dav('caldav'), target: dav('caldav') },
  contact: { key: 'contacts', source: dav('carddav'), target: dav('carddav') },
  task: { key: 'tasks', source: dav('caldav'), target: dav('caldav') },
  file: { key: 'files', source: files, target: files },
};

/** A migration of one data type. */
const mapping = (domain: DataType) => {
  const { key, source, target } = IN_THE_CONFIGURATION[domain];
  return parseMappingConfig({
    tenantId: TENANT,
    mappingId: MAPPING,
    source,
    target,
    domains: { [key]: { enabled: true, source, target } },
  });
};

/** A status row store that keeps nothing: what is under test is the line. */
const store = (domain: string): MigrationStatusStore => ({
  initDomainStatus: async () => {},
  markInProgress: async () => {},
  markCompleted: async () => {},
  markPaused: async () => {},
  markFailed: async () => {},
  markSwitchedOff: async (): Promise<SwitchedOffState> => ({ state: 'skipped' }),
  markSwitchedOn: async () => {},
  // Copied once before, so the pass owes no last 90 days first (workplan 0170).
  getStatus: async () => [{ domain, completedAt: '2026-09-01T00:00:00.000Z' } as MigrationStatus],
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
  next.scannedNothing = undefined;
  next.namesTaken = undefined;
});
afterEach(() => vi.restoreAllMocks());

/** The appliance's line for the data type, after one pass of it. */
async function lineOf(domain: DataType): Promise<string> {
  const said = vi.spyOn(log, 'info').mockImplementation(() => {});
  vi.spyOn(log, 'warn').mockImplementation(() => {});
  await runAllDomains(mapping(domain), store(domain), phasesOfTheMigration('active'), ACTIVE_NOW, { ledgerDb });
  const lines = said.mock.calls.map((c) => c.join(' ')).filter((l) => l.includes(`[Worker] ${domain} sync `));
  expect(lines, `the line of ${domain}`).toHaveLength(1);
  return lines[0]!;
}

const CHANGED: ScannedNothing = { found: 'nothing-changed', collections: 1 };
const ANYWHERE: ScannedNothing = { found: 'nothing-anywhere', collections: 1 };

describe("the appliance's line for a data type whose pass scanned nothing", () => {
  it.each(DATA_TYPES)('%s: says that nothing changed, where the pass read since its cursors', async (domain) => {
    next.scannedNothing = CHANGED;
    const line = await lineOf(domain);
    expect(line).toMatch(/scanned=0, created=0, updated=0, adopted=0, skipped=0 — nothing new or changed in 1 collection\(s\) since the last pass\.$/);
    expect(line).not.toMatch(/NOT ONE ITEM|failing/);
  });

  it.each(DATA_TYPES)('%s: says nothing anywhere, where every read was from the beginning and gave nothing', async (domain) => {
    next.scannedNothing = ANYWHERE;
    expect(await lineOf(domain)).toMatch(/skipped=0 — 1 collection\(s\) listed and NOT ONE ITEM scanned in any of them\./);
  });

  it('says its counts and no more, where the pass found neither', async () => {
    // An empty calendar beside one that is followed: one collection listed
    // here, no item scanned, and nothing to add. Before, this warned.
    expect(await lineOf('calendar')).toMatch(/scanned=0, created=0, updated=0, adopted=0, skipped=0$/);
  });
});

describe('the line of a file whose name another file has in the new account (0058 T23)', () => {
  const taken = async () => {
    const said = vi.spyOn(log, 'info').mockImplementation(() => {});
    vi.spyOn(log, 'warn').mockImplementation(() => {});
    await runAllDomains(mapping('file'), store('file'), phasesOfTheMigration('active'), ACTIVE_NOW, { ledgerDb });
    return said.mock.calls.map((c) => c.join(' ')).filter((line) => line.includes('has the name at the destination'));
  };

  it('says how many, and is not there where there are none', async () => {
    expect(await taken()).toEqual([]);
    next.namesTaken = 2;
    expect(await taken()).toEqual([expect.stringContaining('[Worker] file: 2 file(s) not copied')]);
  });
});
