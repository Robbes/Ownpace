// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CALENDAR SOMEBODY ELSE SHARES IS NOT PROMISED BEFORE START (workplan 0171
 * T6), on the appliance, over a real ledger on PGlite.
 *
 * The mapping file's `calendars` says which of them are copied. It has to
 * reach three places, and one that did not would show only in the numbers: the
 * source, which then asks whose each calendar is; the count; and the pass. So
 * the real builders, the real CalDAV source, the real count, store and pass
 * run here against a server that answers as a Nextcloud does, with one calendar
 * of the account's own and two that colleagues share with it.
 *
 *  1. the count promises what the pass copies, whichever the file chooses, and
 *     the pass says in the log how many it left, and never which;
 *  2. a file without the setting sends the server what it always sent, and
 *     copies all three;
 *  3. the stored count reads with the choice as it is NOW (managed's *Copy
 *     anyway* writes it into the migration, and nothing is counted again);
 *  4. Google's calendars are asked about by the same setting, in both editions.
 *
 * The rule itself is `a-calendar-somebody-else-shares` in the shared package,
 * and managed's whole way is `a-shared-calendar-left-to-its-owner` in the
 * worker, against a real Nextcloud.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { createPgliteDb, PgDiscoveryStore, runMigrations, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import { CalDAVSource, GoogleCalendarsWithOwners } from '@openmig/connectors';
import {
  asMappingId,
  asTenantId,
  DISCOVERY_DOMAINS,
  log,
  parseMappingConfig,
  phasesOfTheMigration,
  type CalendarFolder,
  type CalendarsSetting,
  type MigrationStatus,
  type MigrationStatusStore,
  type RawCalendarEvent,
  type SwitchedOffState,
} from '@openmig/shared';

/** What the pass wrote, by calendar: the target is the only thing here that is not the real one. */
const written = vi.hoisted(() => [] as string[]);

vi.mock('@openmig/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/core')>();
  const target = {
    ensureCalendar: async (folder: CalendarFolder) => folder.name ?? '',
    upsertCalendarEvent: async (calendar: string, raw: RawCalendarEvent) => {
      written.push(`${calendar}: ${raw.item.uid}`);
      return { targetId: `${calendar}/${raw.item.uid}`, created: true };
    },
    findCalendarByNaturalKey: async () => undefined,
  };
  return {
    ...actual,
    runCalendarSync: ({ recordTargetScheduling: _asksTheTarget, ...deps }: Parameters<typeof actual.runCalendarSync>[0]) =>
      actual.runCalendarSync({ ...deps, target }),
  };
});

const { discoverAllDomains, runAllDomains } = await import('./orchestration.ts');
const { buildDomainDeps } = await import('./build-deps.ts');
const { buildCalendarSourceFromConnection } = await import('./build-deps-from-mapping.ts');

const TENANT = asTenantId('01710006-e29b-41d4-a716-446655440011');
const MAPPING = asMappingId('01710006-e29b-41d4-a716-446655440012');
const PASSWORD_ENV = 'A_PASSWORD_FOR_THE_SHARED_CALENDARS_TEST';

const OLD = 'https://old.example.invalid/remote.php/dav';
const HOME = '/remote.php/dav/calendars/bea/';
const TEAM = `${HOME}team_shared_by_anna/`;
const CALENDARS = [
  { path: `${HOME}personal/`, name: 'Personal', owner: 'bea', events: ['mine-1', 'mine-2', 'mine-3'] },
  { path: TEAM, name: 'Team (Anna)', owner: 'anna', events: ['team-1', 'team-2'] },
  { path: `${HOME}rota_shared_by_carl/`, name: 'Rota (Carl)', owner: 'carl', events: ['rota-1'] },
] as const;

/** Every request the old server was sent, as `METHOD path` with its body. */
const asked: Array<{ readonly request: string; readonly body: string }> = [];

const multistatus = (responses: string, after = ''): Response =>
  new Response(
    `<d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav" xmlns:nc="http://nextcloud.com/ns">${responses}${after}</d:multistatus>`,
    { status: 207, headers: { 'content-type': 'application/xml; charset=utf-8' } },
  );
const answer = (path: string, prop: string): string =>
  `<d:response><d:href>${path}</d:href><d:propstat><d:prop>${prop}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
const principal = (name: string): string => `<d:href>/remote.php/dav/principals/users/${name}/</d:href>`;
const whose = (owner: string): string =>
  `<d:owner>${principal(owner)}</d:owner><d:current-user-principal>${principal('bea')}</d:current-user-principal>`;
const event = (uid: string): string =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fixture//EN', 'BEGIN:VEVENT', `UID:${uid}`, 'DTSTART:20270104T090000Z', 'DTEND:20270104T100000Z', `SUMMARY:${uid}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');

/** The old server, a Nextcloud as far as a calendar source asks one; and a new one that holds nothing. */
async function answers(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  const body = typeof init?.body === 'string' ? init.body : '';
  if (url.host !== new URL(OLD).host) return multistatus('');
  asked.push({ request: `${init?.method ?? 'GET'} ${url.pathname}`, body });
  const calendar = CALENDARS.find(({ path }) => path === url.pathname);
  if (init?.method === 'REPORT' && calendar) {
    return multistatus(
      calendar.events
        .map((uid) => answer(`${calendar.path}${uid}.ics`, `<d:getetag>"${uid}"</d:getetag><cal:calendar-data>${event(uid)}</cal:calendar-data>`))
        .join(''),
      `<d:sync-token>http://sabre.io/ns/sync/${calendar.events.length}</d:sync-token>`,
    );
  }
  if (init?.method === 'PROPFIND' && url.pathname === HOME) {
    // As Nextcloud does, it says whose each one is only when that is asked.
    const said = (owner: string): string => (body.includes('<D:owner/>') ? whose(owner) : '');
    return multistatus(
      answer(HOME, `<d:resourcetype><d:collection/></d:resourcetype>${said('bea')}`) +
        CALENDARS.map(({ path, name, owner }) =>
          answer(path, `<d:displayname>${name}</d:displayname><d:resourcetype><d:collection/><cal:calendar/></d:resourcetype>${said(owner)}`),
        ).join(''),
    );
  }
  if (init?.method === 'PROPFIND') {
    return multistatus(answer(url.pathname, `<cal:calendar-home-set><d:href>${HOME}</d:href></cal:calendar-home-set>`));
  }
  return new Response('', { status: 404 });
}

const caldav = (url: string, user: string) => ({ type: 'caldav', url, user, auth: { kind: 'login', passwordFromEnv: PASSWORD_ENV } });

/** The mapping file, with `calendars` as it is given or without it. */
const mapping = (calendars?: CalendarsSetting) =>
  parseMappingConfig({
    tenantId: TENANT,
    mappingId: MAPPING,
    source: caldav(OLD, 'bea'),
    target: caldav('https://new.example.invalid/remote.php/dav', 'bea'),
    domains: {
      calendar: {
        enabled: true,
        source: caldav(OLD, 'bea'),
        target: caldav('https://new.example.invalid/remote.php/dav', 'bea'),
      },
    },
    ...(calendars ? { calendars } : {}),
  });

const store: MigrationStatusStore = {
  initDomainStatus: async () => {},
  markInProgress: async () => {},
  markCompleted: async () => {},
  markPaused: async () => {},
  markFailed: async () => {},
  markSwitchedOff: async (): Promise<SwitchedOffState> => ({ state: 'skipped' }),
  markSwitchedOn: async () => {},
  // Every data type copied once before, so no pass here owes the last 90 days
  // first (workplan 0170), which `runs-the-last-90-days-first` holds.
  getStatus: async () =>
    DISCOVERY_DOMAINS.map((domain) => ({ domain, completedAt: '2026-12-01T00:00:00.000Z' }) as MigrationStatus),
};

let driver: LedgerDriver;
let ledgerDb: PgDatabase;

/** The migration's rows, new for each test: what an earlier pass copied is the ledger's to remember. */
async function theMigrationsRows(): Promise<void> {
  await ledgerDb.execute(sql`DELETE FROM tenant WHERE id = ${TENANT}`);
  await ledgerDb.execute(sql`INSERT INTO tenant (id, name, status) VALUES (${TENANT}, 'shares', 'active')`);
  await ledgerDb.execute(
    sql`INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
        VALUES (${TENANT}, ${TENANT}, 'source', 'caldav', 'fixture', 'connected', '{}'::jsonb)`,
  );
  await ledgerDb.execute(
    sql`INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address)
        VALUES (${TENANT}, ${TENANT}, ${TENANT}, 'src', 'bea@example.org')`,
  );
  await ledgerDb.execute(
    sql`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES (${MAPPING}, ${TENANT}, ${TENANT}, 'active')`,
  );
}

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
beforeEach(async () => {
  asked.length = 0;
  written.length = 0;
  vi.stubGlobal('fetch', answers);
  await theMigrationsRows();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const count = async (calendars?: CalendarsSetting) => {
  await discoverAllDomains(mapping(calendars), new PgDiscoveryStore(ledgerDb), TENANT, MAPPING, { ledgerDb });
  return storedCount();
};
const storedCount = async () => {
  const [counted] = await new PgDiscoveryStore(ledgerDb).getDiscovery(TENANT, MAPPING);
  expect(counted?.lastError).toBeUndefined();
  return counted!;
};

/** One pass of the appliance over the file, and every line it wrote about calendars left out. */
const pass = async (calendars?: CalendarsSetting) => {
  const said = vi.spyOn(log, 'info').mockImplementation(() => {});
  const phaseOf = phasesOfTheMigration('active');
  const [result] = (
    await runAllDomains(mapping(calendars), store, phaseOf, async () => ({ anyRuns: true, grantWithdrawnAt: null, phaseOf }), { ledgerDb })
  ).filter((r) => r.domain === 'calendar');
  const lines = said.mock.calls.map(([line]) => String(line)).filter((line) => line.includes('somebody else shares'));
  said.mockRestore();
  return { result: result!, lines };
};

/** The names of the calendars the count or a pass opened. */
const opened = () => CALENDARS.filter(({ path }) => asked.some(({ request }) => request === `REPORT ${path}`)).map(({ name }) => name);

describe("the appliance's count before Start, and the pass after it", () => {
  it.each([
    ['none of them', { copyNotOwned: [] }, 3, 2, ['Personal']],
    ['one of them', { copyNotOwned: [TEAM] }, 5, 1, ['Personal', 'Team (Anna)']],
    ['all of them', { copyNotOwned: 'all' }, 6, 0, ['Personal', 'Team (Anna)', 'Rota (Carl)']],
  ] as const)('a file that copies %s: the count promises it, and the pass copies that', async (_which, calendars, items, left, calendarsCopied) => {
    const counted = await count(calendars);
    expect(counted).toMatchObject({ domain: 'calendar', collections: 3, items });
    expect(counted.perCollection?.map(({ name, notOwned }) => [name, notOwned?.owner, notOwned?.copied])).toEqual([
      ['Personal', undefined, undefined],
      ['Team (Anna)', 'anna', calendarsCopied.includes('Team (Anna)' as never)],
      ['Rota (Carl)', 'carl', calendarsCopied.includes('Rota (Carl)' as never)],
    ]);

    asked.length = 0;
    const { result, lines } = await pass(calendars);
    expect(result).toMatchObject({ created: items, failed: 0 });
    expect(written).toHaveLength(items);
    expect(opened()).toEqual(calendarsCopied);
    // Who they are shared with is for the sharing report alone (T7).
    expect(asked.map(({ body }) => body).join('')).not.toMatch(/invite|publish-url/);

    // How many, and what to write in the file: never whose, or what it is called.
    expect(lines).toHaveLength(left > 0 ? 1 : 0);
    if (left > 0) expect(lines[0]).toContain(`calendar: ${left} calendar(s) somebody else shares with this account`);
    expect(lines.join('')).not.toMatch(/Team|Rota|anna|carl/i);
  });

  it('a file from before the setting: the same requests as ever, and all three are copied', async () => {
    const counted = await count();
    expect(counted.items).toBe(6);
    expect(counted.perCollection?.some((c) => c.notOwned !== undefined)).toBe(false);
    const { result, lines } = await pass();
    expect(result.created).toBe(6);
    expect(lines).toEqual([]);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.map(({ body }) => body).join('')).not.toMatch(/owner|nextcloud\.com/);
  });
});

describe('the stored count, read with the choice as it is now', () => {
  /** The migration's row as managed keeps it, its choice beside what it says of the source. */
  const choose = async (calendars?: CalendarsSetting): Promise<void> => {
    const override = JSON.stringify({ user: 'bea', ...(calendars ? { calendars } : {}) });
    await ledgerDb.execute(sql`UPDATE mailbox_mapping SET source_config_override = ${override}::jsonb WHERE id = ${MAPPING}`);
  };
  const said = async () => {
    const { items, perCollection } = await storedCount();
    return [items, perCollection?.map((c) => c.notOwned?.copied)];
  };

  it('takes in a calendar chosen since, and lets go of one no longer chosen, with nothing counted again', async () => {
    await choose({ copyNotOwned: [] });
    await count({ copyNotOwned: [] });
    asked.length = 0;
    expect(await said()).toEqual([3, [undefined, false, false]]);

    await choose({ copyNotOwned: [TEAM] });
    expect(await said()).toEqual([5, [undefined, true, false]]);
    await choose({ copyNotOwned: 'all' });
    expect(await said()).toEqual([6, [undefined, true, true]]);
    await choose({ copyNotOwned: [] });
    expect(await said()).toEqual([3, [undefined, false, false]]);
    expect(asked).toEqual([]);
  });

  it('is the count as it was made where the migration itself holds no choice, as on the appliance', async () => {
    await count({ copyNotOwned: [TEAM] });
    await choose();
    expect(await said()).toEqual([5, [undefined, true, false]]);
  });
});

describe('whose each calendar is, is asked by the setting and by nothing else', () => {
  const row = { kind: 'caldav', config: { url: `${OLD}/` }, creds: { username: 'bea', password: 'not-a-real-password' } };
  const google = { clientId: 'client-1.apps.googleusercontent.com', clientSecret: 'placeholder', refreshToken: 'placeholder' };

  it('managed: the builder of a pass asks when it is told to; the connection’s Test, which calls it bare, does not', async () => {
    const asks = async (options?: { readonly readOwners: boolean }) => {
      asked.length = 0;
      const folders = await buildCalendarSourceFromConnection(row, undefined, ...(options ? [options] : [])).listFolders();
      return [folders.map((f) => f.ownership?.owned), asked.some(({ body }) => body.includes('<D:owner/>'))];
    };
    expect(await asks({ readOwners: true })).toEqual([[true, false, false], true]);
    expect(await asks({ readOwners: false })).toEqual([[undefined, undefined, undefined], false]);
    expect(await asks()).toEqual([[undefined, undefined, undefined], false]);
  });

  it('managed, Google: its calendars, and beside them the list that says whose they are', () => {
    const src = { kind: 'google', config: { user: 'bea@example.com' }, creds: google };
    expect(buildCalendarSourceFromConnection(src, undefined, { readOwners: true })).toBeInstanceOf(GoogleCalendarsWithOwners);
    expect(buildCalendarSourceFromConnection(src, undefined)).toBeInstanceOf(CalDAVSource);
  });

  it('the appliance, Google: by the mapping file', () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', google.clientId);
    vi.stubEnv('GOOGLE_CLIENT_SECRET', google.clientSecret);
    vi.stubEnv('GOOGLE_CALENDAR_REFRESH_TOKEN', google.refreshToken);
    try {
      const file = (calendars?: CalendarsSetting) => {
        const { domains, ...rest } = mapping(calendars);
        const source = { type: 'google-calendar', user: 'bea@example.com' } as const;
        return parseMappingConfig({ ...rest, domains: { calendar: { ...domains!.calendar, source } } });
      };
      const built = (calendars?: CalendarsSetting) => buildDomainDeps(file(calendars), 'calendar', { ledgerDb }).source;
      expect(built({ copyNotOwned: [] })).toBeInstanceOf(GoogleCalendarsWithOwners);
      expect(built()).toBeInstanceOf(CalDAVSource);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
