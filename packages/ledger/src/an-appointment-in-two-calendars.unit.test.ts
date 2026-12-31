// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN APPOINTMENT IN TWO CALENDARS, FROM GOOGLE TO A CALENDAR SERVER (0092 T14, 2026-12-31).
 *
 * The pass is held to it in `packages/core/src/an-appointment-in-two-calendars.unit.test.ts`. Here
 * every part is the real one but the two servers: the reader, the pass, the writer, the ledger on
 * PGlite as `app_user`, and the check that ends a migration. The new account's server does as a
 * Nextcloud does: one UID is once in a calendar, and may be in another one too.
 *
 * UUID family 00920014-e29b-41d4-a716-4466554414XX, unused elsewhere in the repo.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRealVerificationDeps, runCalendarSync } from '@openmig/core';
import { asMappingId, asTenantId, calendarNaturalKeyHash, placeKeyHash } from '@openmig/shared';
import { CalDAVSource } from '../../connectors/src/caldav-source.ts';
import { FAKE_CALDAV_URL, FAKE_HOME, GoogleLikeCalDav } from '../../connectors/src/__testing__/google-like-caldav.ts';
import { CalDAVTargetWriter, type HttpClient } from '../../engines/src/caldav-target-writer.ts';
import { createLedgerVerificationReader, pgliteDriver, PgCursorStore, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';
import type { PgDatabase } from './db-types.ts';

const P = '00920014-e29b-41d4-a716-4466554414';
const TENANT = asTenantId(`${P}01`);
const MAPPING = asMappingId(`${P}31`);
const KEY = calendarNaturalKeyHash('meeting');

let driver: LedgerDriver;
const db = <T>(run: (handle: PgDatabase) => Promise<T>): Promise<T> => withTenant(driver, TENANT, run);

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'two calendars']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','caldav','c','{}'::jsonb,'connected')`,
    [`${P}11`, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','c@example.invalid')`,
    [`${P}21`, TENANT, `${P}11`],
  );
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [
    MAPPING,
    TENANT,
    `${P}21`,
  ]);
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
beforeEach(async () => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
  await sql('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
  await sql('DELETE FROM cursor WHERE tenant_id = $1', [TENANT]);
});

/** A calendar server that takes writes: calendars by address, and in each its objects by name. */
class CalendarServer {
  readonly calendars = new Map<string, Map<string, { readonly body: string; readonly etag: string }>>();
  private n = 0;

  readonly client = {
    request: async (o: { method: string; url: string; body?: unknown; headers?: Record<string, string> }) => {
      const path = decodeURIComponent(new URL(o.url).pathname).replace(/^\/dav\/calendars\/owner\//, '');
      const [calendar = '', name = ''] = path.split('/');
      const held = this.calendars.get(calendar);
      const say = (status: number, body = '', headers: Record<string, string> = {}) => ({ status, body, headers });
      const list = (parts: string[]) =>
        say(207, `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav">${parts.join('')}</d:multistatus>`);
      const ofCalendar = (at: string) =>
        `<d:response><d:href>/dav/calendars/owner/${at}/</d:href><d:propstat><d:prop><d:displayname>${at}</d:displayname>` +
        '<d:resourcetype><d:collection/><cal:calendar/></d:resourcetype><cal:supported-calendar-component-set><cal:comp name="VEVENT"/>' +
        '</cal:supported-calendar-component-set></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>';
      if (o.method === 'PROPFIND' && calendar === '') return list([...this.calendars.keys()].map(ofCalendar));
      if (o.method === 'MKCALENDAR') {
        this.calendars.set(calendar, new Map());
        return say(201);
      }
      if (!held) return say(404);
      if (o.method === 'PROPFIND') return list([ofCalendar(calendar)]);
      if (o.method === 'REPORT') {
        return list(
          [...held].map(
            ([at, { body, etag }]) =>
              `<d:response><d:href>/dav/calendars/owner/${calendar}/${at}</d:href><d:propstat><d:prop><d:getetag>${etag}</d:getetag>` +
              `<cal:calendar-data>${body}</cal:calendar-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`,
          ),
        );
      }
      const there = held.get(name);
      if (o.method === 'PUT') {
        const uid = /\r?\nUID:([^\r\n]*)/.exec(String(o.body))?.[1];
        if (o.headers?.['If-None-Match'] === '*' && there) return say(412);
        if (o.headers?.['If-Match'] !== undefined && o.headers['If-Match'] !== there?.etag) return say(412);
        if ([...held].some(([at, { body }]) => at !== name && body.includes(`\nUID:${uid}\r\n`))) {
          return say(400, 'Calendar object with uid already exists in this calendar collection.');
        }
        const etag = `"${(this.n += 1)}"`;
        held.set(name, { body: String(o.body), etag });
        return say(there ? 204 : 201, '', { etag });
      }
      return there ? say(200, there.body, { etag: there.etag }) : say(404);
    },
  } as unknown as HttpClient;

  /** Each calendar's appointments, by title. */
  titles(): Record<string, string[]> {
    return Object.fromEntries(
      [...this.calendars].map(([at, held]) => [at, [...held.values()].map(({ body }) => /SUMMARY:([^\r\n]*)/.exec(body)?.[1] ?? '').sort()]),
    );
  }
}

function migration() {
  const google = new GoogleLikeCalDav();
  const mine = google.addCalendar('mine', 'mine');
  const team = google.addCalendar('team', 'team');
  for (const calendar of [mine, team]) google.add(calendar, 'meeting', 'Meeting');
  google.add(mine, 'dentist', 'Dentist');
  google.add(team, 'party', 'Party');
  const source = new CalDAVSource(
    { url: FAKE_CALDAV_URL, username: 'owner@example.com', password: 'app-password' },
    { httpClient: google.client },
  );
  (source as unknown as { calendarHomeSet: string }).calendarHomeSet = FAKE_HOME;
  const server = new CalendarServer();
  const inSeveral = placeKeyHash(KEY, team);
  const writer = (handle: PgDatabase) =>
    new CalDAVTargetWriter(
      { url: 'https://cal.example.org/dav', username: 'owner', password: 'pw' },
      { domain: 'calendar', ledger: new PgLedger(handle), tenantId: TENANT, mappingId: MAPPING, httpClient: server.client } as never,
    );
  return {
    google,
    mine,
    team,
    server,
    inSeveral,
    pass: () =>
      db((handle) =>
        runCalendarSync({
          tenantId: TENANT,
          mappingId: MAPPING,
          source,
          target: writer(handle),
          ledger: new PgLedger(handle),
          cursors: new PgCursorStore(handle),
          sourceIsAuthorityOnExistence: true,
          stillTheAuthority: async () => true,
        }),
      ),
    row: (key: string) => db((handle) => new PgLedger(handle).find(TENANT, MAPPING, 'calendar', key)),
    check: () =>
      db(async (handle) => {
        const deps = createRealVerificationDeps({
          tenantId: TENANT,
          mappingId: MAPPING,
          config: { minSampleSize: 0 } as never,
          targetReindexers: { calendar: writer(handle) },
          verificationReader: createLedgerVerificationReader({ db: handle }),
        });
        return {
          source: await deps.getSourceCount('calendar'),
          target: await deps.getTargetCount('calendar'),
          missing: (await deps.findMissingOnTarget('calendar')).map(({ id }) => id),
          extra: (await deps.findExtraOnTarget!('calendar')).length,
        };
      }),
  };
}

describe('an appointment in two calendars, written to a calendar server', () => {
  it('is in both, with a row for each copy, and the check finds them', async () => {
    const m = migration();
    expect(await m.pass()).toMatchObject({ scanned: 4, created: 4, failed: 0 });
    expect(m.server.titles()).toEqual({ mine: ['Dentist', 'Meeting'], team: ['Meeting', 'Party'] });

    const [first, further] = [await m.row(KEY), await m.row(m.inSeveral)];
    expect(first).toMatchObject({ collection: m.mine, status: 'copied', naturalKey: 'meeting', displayName: 'Meeting' });
    expect(first?.placeOf).toBeUndefined();
    expect(further).toMatchObject({ collection: m.team, status: 'copied', placeOf: KEY, naturalKey: 'meeting', displayName: 'Meeting' });
    expect(further?.targetId).toContain('team/');
    expect(first?.targetId).toContain('mine/');
    expect(await m.check()).toEqual({ source: 4, target: 4, missing: [], extra: 0 });
    expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
  });

  it('each copy follows its own calendar, and is written over in place', async () => {
    const m = migration();
    await m.pass();
    m.google.change(m.team, 'meeting', 'Meeting, another room');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1, failed: 0 });
    expect(m.server.titles()).toEqual({ mine: ['Dentist', 'Meeting'], team: ['Meeting, another room', 'Party'] });
    expect(await m.check()).toEqual({ source: 4, target: 4, missing: [], extra: 0 });
  });

  it('one that the new account’s own calendar holds already is left as it is, and counts', async () => {
    const m = migration();
    m.server.calendars.set(
      'team',
      new Map([['theirs.ics', { body: 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:meeting\r\nSUMMARY:Mine already\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n', etag: '"0"' }]]),
    );
    expect(await m.pass()).toMatchObject({ created: 3, adopted: 1, failed: 0 });
    expect(m.server.titles()).toEqual({ mine: ['Dentist', 'Meeting'], team: ['Mine already', 'Party'] });
    expect(await m.row(m.inSeveral)).toMatchObject({ status: 'adopted', placeOf: KEY });
    expect(await m.check()).toEqual({ source: 4, target: 4, missing: [], extra: 0 });
  });

  it('one that moved is written over where its copy stands, and what is said of it there is of its row (T15)', async () => {
    const m = migration();
    const dentist = calendarNaturalKeyHash('dentist');
    await m.pass();
    m.google.move('dentist', m.mine, m.team);
    expect(await m.pass()).toMatchObject({ created: 0, moved: 1, failed: 0 });
    expect(await m.row(dentist)).toMatchObject({
      collection: m.mine,
      movedToCollection: m.team,
      movedRef: m.google.hrefOf(m.team, 'dentist'),
      sourceRef: m.google.hrefOf(m.mine, 'dentist'),
    });
    m.google.change(m.team, 'dentist', 'Dentist at 11');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1, conflicted: 0, failed: 0 });
    expect(m.server.titles()).toEqual({ mine: ['Dentist at 11', 'Meeting'], team: ['Meeting', 'Party'] });
    expect(await m.check()).toEqual({ source: 4, target: 4, missing: [], extra: 0 });

    // Called off where it went: the server names it by its handle there.
    m.google.remove(m.team, 'dentist');
    expect((await m.pass()).deletions).toEqual([expect.objectContaining({ naturalKeyHash: dentist, collection: m.mine, evidence: 'reported' })]);
    const row = await m.row(dentist);
    expect(row?.movedToCollection).toBeUndefined();
    expect(row?.movedRef).toBeUndefined();
    expect(row?.deletionReportedAt).toBeDefined();
  });

  it('a handle where one went goes with its move, and is found again as long as that stands (T15)', async () => {
    const m = migration();
    await m.pass();
    const away = m.google.hrefOf(m.team, 'dentist');
    const dentist = calendarNaturalKeyHash('dentist');
    const ledger = <T>(run: (one: PgLedger) => Promise<T>) => db((handle) => run(new PgLedger(handle)));
    await ledger((one) => one.recordMovedRef(TENANT, MAPPING, 'calendar', dentist, away));
    expect(await m.row(dentist), 'of a row that did not move there is none to write').not.toHaveProperty('movedRef');
    await ledger((one) => one.recordMove(TENANT, MAPPING, 'calendar', dentist, m.team));
    await ledger((one) => one.recordMovedRef(TENANT, MAPPING, 'calendar', dentist, away));
    expect(await ledger((one) => one.findBySourceRef(TENANT, MAPPING, 'calendar', away))).toMatchObject({ naturalKeyHash: dentist, movedRef: away });
    await ledger((one) => one.recordMove(TENANT, MAPPING, 'calendar', dentist, m.team));
    expect(await m.row(dentist), 'told again, it stands').toMatchObject({ movedRef: away });
    await ledger((one) => one.recordMove(TENANT, MAPPING, 'calendar', dentist, 'elsewhere'));
    expect(await m.row(dentist), 'and somewhere else it is another').not.toHaveProperty('movedRef');
    await ledger((one) => one.recordMovedRef(TENANT, MAPPING, 'calendar', dentist, away));
    await ledger((one) => one.clearMove(TENANT, MAPPING, 'calendar', dentist));
    expect(await ledger((one) => one.findBySourceRef(TENANT, MAPPING, 'calendar', away))).toBeUndefined();
  });

  it('the check names the copy that is gone, by its own row', async () => {
    const m = migration();
    await m.pass();
    const team = m.server.calendars.get('team')!;
    const [name] = [...team].find(([, { body }]) => body.includes('SUMMARY:Meeting'))!;
    team.delete(name);
    expect(await m.check()).toMatchObject({ source: 4, target: 3, missing: [m.inSeveral] });
  });
});
