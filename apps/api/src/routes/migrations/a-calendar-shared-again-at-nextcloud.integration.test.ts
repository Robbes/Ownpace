// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CALENDAR SHARED AGAIN AT A REAL NEXTCLOUD (workplan 0171 T7; ADR-0032).
 *
 * Bea moves to a new account. Her old calendars are shared: with Anna, who
 * could change one; with Carl, who could read; with a choir; and one is
 * public. The migration copies them, and nobody is told. After the switch
 * somebody presses for Anna and for Carl, and they have the calendar again.
 *
 * The unit tests hold every case to a stand-in
 * (`a-calendar-shared-again.unit.test.ts`, `nextcloud-calendars-fake.ts`).
 * What a Nextcloud really does is its own, and the rest is built on it, so
 * this asks it: the worker's own pass copies, the API's own routes list and
 * press, and what came of it is read as the person it was shared with.
 *
 *  1. Its own list of who a calendar is shared with, read with the calendars:
 *     each person, the group, the public address (which is kept nowhere), and
 *     nothing of a calendar that somebody shares with Bea.
 *  2. Not before the calendars switched. Then Anna sees the copy and can change
 *     it, and Carl, found by the address of his account, can only read it. An
 *     event marked as private stays Bea's.
 *  3. It answers 200 to a share with somebody it does not know, and shares
 *     with nobody: why a press reads its list back. Two accounts with one
 *     address are nobody either.
 *  4. What Bea shared there by hand stays as she set it.
 *  5. A calendar she threw away there is not shared. In the bin it keeps its
 *     address, and answers there.
 *
 * It runs on both majors (`nextcloud-second-major.yml`). They differ in who an
 * address is: a Nextcloud before 35 takes it for the account's name too, and
 * answers under it. So whoever is asked for by name here is by address as well.
 *
 * UUID family: `0171aa00-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

process.env.JWT_SECRET = 'test-secret-for-integration-tests';
process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { SecretStore } from '@openmig/core/secret-store';
import { shareRefusalSaid, type CalendarShareRefusal } from '@openmig/shared';
import { asAppUser, asSystemRole, byName, NOTHING_ASKED } from '../../../../../packages/testing/src/managed-job.ts';
import { seedMigration } from '../../../../../packages/testing/src/seeded-migration.ts';
import { seedMembership } from '../../__tests__/seed-membership.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const NEXTCLOUD_WEBDAV_URL = process.env.NEXTCLOUD_WEBDAV_URL;
const ADMIN = process.env.NEXTCLOUD_USERNAME || 'testadmin';
const ADMIN_PASSWORD = process.env.NEXTCLOUD_PASSWORD || 'testadmin_password';

if (!NEXTCLOUD_WEBDAV_URL) {
  console.warn('[a-calendar-shared-again-at-nextcloud] Skipping: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
  describe.skip('a calendar shared again (real Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '0171aa00-e29b-41d4-a716-4466554400';
  const [TENANT, MAPPING] = [`${P}01`, `${P}02`];

  const address = new URL(NEXTCLOUD_WEBDAV_URL);
  const HOST = byName(address.hostname);
  const DAV = `${address.protocol}//${HOST}${address.port ? `:${address.port}` : ''}${address.pathname.replace(/\/+$/, '')}`;

  interface Person {
    readonly user: string;
    readonly email: string;
    readonly password: string;
  }
  /** An account of this test's own; its password is long and mixed, for the password policy Nextcloud ships enabled. */
  const person = (name: string): Person => {
    const user = `${name}-${randomUUID().slice(0, 8)}`;
    return { user, email: `${user}@example.test`, password: `${randomBytes(18).toString('base64url')}-Aa1` };
  };
  const [OLD, NEW, ANNA, CARL, EVA] = [person('bea-old'), person('bea-new'), person('anna'), person('carl'), person('eva')];
  /** Somebody else with Eva's address. */
  const FINN: Person = { ...person('finn'), email: EVA.email };
  const EVERYBODY = [OLD, NEW, ANNA, CARL, EVA, FINN];
  const CHOIR = `choir-${randomUUID().slice(0, 8)}`;

  const basic = (user: string, password: string): string => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

  /** One call to Nextcloud's user API as the test admin; it throws when the server does not take it. */
  async function asAdmin(method: string, path: string, form?: Record<string, string>): Promise<void> {
    const answer = await fetch(`${new URL(DAV).origin}/ocs/v2.php/cloud/${path}?format=json`, {
      method,
      headers: {
        Authorization: basic(ADMIN, ADMIN_PASSWORD),
        'OCS-APIRequest': 'true',
        Accept: 'application/json',
        ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      ...(form ? { body: new URLSearchParams(form).toString() } : {}),
    });
    const body = await answer.text();
    if (answer.status !== 200 || !body.includes('"status":"ok"')) {
      throw new Error(`Nextcloud's user API answered ${method} ${path} with ${answer.status}: ${body.slice(0, 300)}`);
    }
  }

  /** One CalDAV call under a person's own calendars, as that person. */
  async function calendars(who: Person, method: string, path: string, body?: string, headers: Record<string, string> = {}) {
    const answer = await fetch(`${DAV}/calendars/${who.user}/${path}`, {
      method,
      headers: {
        Authorization: basic(who.user, who.password),
        ...(body === undefined ? {} : { 'Content-Type': 'application/xml; charset=utf-8' }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: body.startsWith('<') ? `<?xml version="1.0" encoding="utf-8"?>${body}` : body }),
    });
    return { status: answer.status, text: await answer.text() };
  }
  /** The same, where nothing but a yes will do. */
  async function done(...call: Parameters<typeof calendars>): Promise<string> {
    const { status, text } = await calendars(...call);
    if (status >= 300) throw new Error(`Nextcloud answered ${call[1]} on ${call[2] || 'the calendars'} with ${status}: ${text.slice(0, 300)}`);
    return text;
  }

  const makeCalendar = (who: Person, id: string, name: string) =>
    done(
      who,
      'MKCALENDAR',
      `${id}/`,
      `<c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>${name}</d:displayname><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`,
    );

  /** An hour next week, so that the first pass, which begins with the recent ones, has it. */
  const stamp = (at: Date): string => at.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const START = new Date(Date.now() + 7 * 86_400_000);
  const addEvent = (who: Person, calendar: string, name: string, marked = 'PUBLIC') =>
    calendars(
      who,
      'PUT',
      `${calendar}/${name}.ics`,
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Ownpace//test//EN',
        'BEGIN:VEVENT',
        `UID:${name}-${P}@shared-again.test`,
        `DTSTAMP:${stamp(new Date())}`,
        `DTSTART:${stamp(START)}`,
        `DTEND:${stamp(new Date(START.getTime() + 3_600_000))}`,
        `SUMMARY:${name}`,
        `CLASS:${marked}`,
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ].join('\r\n'),
      { 'Content-Type': 'text/calendar; charset=utf-8' },
    ).then(({ status }) => status);

  /** Shares a calendar with a person or a group, as Nextcloud's own calendar page asks it. */
  const share = (owner: Person, calendar: string, principal: string, write = false) =>
    calendars(
      owner,
      'POST',
      `${calendar}/`,
      `<o:share xmlns:d="DAV:" xmlns:o="http://owncloud.org/ns"><o:set><d:href>principal:principals/${principal}</d:href>${write ? '<o:read-write/>' : ''}</o:set></o:share>`,
    ).then(({ status }) => status);

  /** Who a calendar is shared with, in the server's own words: `anna read-write`. */
  async function peopleOf(owner: Person, calendar: string): Promise<string[]> {
    const listed = await done(owner, 'PROPFIND', `${calendar}/`, '<d:propfind xmlns:d="DAV:"><d:prop><o:invite xmlns:o="http://owncloud.org/ns"/></d:prop></d:propfind>', { Depth: '0' });
    return listed
      .split(/<\/\w+:user>/)
      .flatMap((entry) => {
        const [, who] = /principal:principals\/\w+\/([^<]+)</.exec(entry) ?? [];
        return who ? [`${decodeURIComponent(who)} ${/<\w+:read-write\s*\/>/.test(entry) ? 'read-write' : 'read'}`] : [];
      })
      .sort();
  }

  /** The calendar of one person that another one is given, by its address among that other's own, or undefined for none. */
  async function givenBy(owner: Person, reader: Person, calendar: string): Promise<string | undefined> {
    const home = await done(reader, 'PROPFIND', '', '<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:owner/></d:prop></d:propfind>', { Depth: '1' });
    for (const response of home.split(/<\/(?:\w+:)?response>/)) {
      const [, whose] = /<(?:\w+:)?owner>\s*<(?:\w+:)?href>[^<]*\/principals\/users\/([^<]*?)\/?</.exec(response) ?? [];
      const [, at] = /<(?:\w+:)?href>[^<]*\/calendars\/[^/]+\/([^<]*?)\/?</.exec(response) ?? [];
      if (decodeURIComponent(whose ?? '') === owner.user && at?.startsWith(calendar)) return at;
    }
    return undefined;
  }

  /** The events somebody sees in one calendar, by name. */
  async function eventsIn(who: Person, calendar: string): Promise<string[]> {
    const held = await done(
      who,
      'REPORT',
      `${calendar}/`,
      '<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"/></c:comp-filter></c:filter></c:calendar-query>',
      { Depth: '1' },
    );
    // The end of a line is `&#13;` and a newline in Nextcloud's XML.
    const lines = held.replace(/&#13;|\r/g, '').split('\n');
    return lines.filter((line) => line.startsWith('SUMMARY:')).map((line) => line.slice('SUMMARY:'.length)).sort();
  }

  describe('a calendar shared again (real Nextcloud)', () => {
    const pool = new Pool({ connectionString: PG_CONNECTION_STRING });
    let request: ReturnType<typeof supertest>;
    const owner = {
      Authorization: `Bearer ${jwt.sign({ sub: 'owner-0171aa00', tenantId: TENANT, role: 'owner', email: 'owner@example.test' }, process.env.JWT_SECRET!)}`,
    };
    const sharing = `/api/migrations/${MAPPING}/sharing`;

    interface Row {
      readonly id: string;
      readonly subject: string;
      readonly onLabel: string;
      readonly grantee?: string;
      readonly role: string;
      readonly verdict: string;
      readonly viaLink: boolean;
      readonly state: string;
      readonly raw: string;
    }
    const rows = async (): Promise<Row[]> => (await request.get(sharing).set(owner).expect(200)).body.grants;
    const rowOf = async (calendar: string, who: Person): Promise<Row> =>
      (await rows()).find(({ onLabel, grantee }) => onLabel === calendar && grantee === who.user)!;
    const press = async (row: Row, grantee?: string) =>
      request.post(`${sharing}/${row.id}/decision`).set(owner).send({ action: 'apply', ...(grantee ? { grantee } : {}) });
    /** A press the server or its calendar did not allow: our sentence for it, and the row still open. */
    const refusedAs = async (row: Row, why: CalendarShareRefusal, grantee?: string): Promise<void> => {
      const { status, body } = await press(row, grantee);
      expect([status, body.error, String(body.message).replace(/ Reference \w+\.$/, '')]).toEqual([
        409,
        'target_refused',
        shareRefusalSaid({ kind: 'calendar', why }).en,
      ]);
      expect((await rows()).find(({ id }) => id === row.id)!.state).toBe('open');
    };

    beforeAll(async () => {
      for (const { user, email, password } of EVERYBODY) await asAdmin('POST', 'users', { userid: user, password, email });
      await asAdmin('POST', 'groups', { groupid: CHOIR });

      for (const [at, name, event] of [
        ['family', 'Family', 'a-birthday'],
        ['work', 'Work', 'a-meeting'],
        ['plans', 'Plans', 'a-trip'],
      ] as const) {
        await makeCalendar(OLD, at, name);
        expect(await addEvent(OLD, at, event)).toBe(201);
      }
      expect(await addEvent(OLD, 'family', 'a-surprise', 'PRIVATE')).toBe(201);
      await makeCalendar(CARL, 'rota', 'Rota');
      expect(await addEvent(CARL, 'rota', 'a-shift')).toBe(201);
      for (const [from, calendar, principal, write] of [
        [OLD, 'family', `users/${ANNA.user}`, true],
        [OLD, 'family', `users/${CARL.user}`, false],
        [OLD, 'family', `groups/${CHOIR}`, false],
        [OLD, 'work', `users/${ANNA.user}`, false],
        [OLD, 'plans', `users/${CARL.user}`, false],
        [CARL, 'rota', `users/${OLD.user}`, false],
        [CARL, 'rota', `users/${ANNA.user}`, false],
      ] as const) {
        expect(await share(from, calendar, principal, write)).toBe(200);
      }
      // And one of them for everybody who has its address.
      await done(OLD, 'POST', 'work/', '<x:publish-calendar xmlns:x="http://calendarserver.org/ns/"/>');

      const stored = ({ user, password }: Person): string =>
        JSON.stringify(SecretStore.encryptCredentials({ username: user, password }).encrypted);
      await seedMigration(pool, P, {
        source: { kind: 'nextcloud', config: { url: DAV }, secretRef: stored(OLD) },
        target: { kind: 'nextcloud', config: { url: DAV }, secretRef: stored(NEW) },
      });
      await seedMembership(pool, TENANT, 'owner-0171aa00');
      await pool.query(`UPDATE mailbox SET primary_address = $2 WHERE tenant_id = $1`, [TENANT, OLD.email]);
      await pool.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'calendar', true)`, [TENANT, MAPPING]);
      // As the create door writes it since T6: a calendar somebody shares with Bea is left to its owner.
      await pool.query(`UPDATE mailbox_mapping SET source_config_override = '{"calendars": {"copyNotOwned": []}}' WHERE id = $1`, [MAPPING]);

      // Both programs read their environment when they are imported.
      process.env.APP_DATABASE_URL = asAppUser(PG_CONNECTION_STRING);
      process.env.SYSTEM_DATABASE_URL = asSystemRole(PG_CONNECTION_STRING);
      process.env.OWNPACE_REACHABLE_HOSTS = HOST;
      process.env.OWNPACE_STAGE = 'alpha';
      const { runDeltaSyncRun } = await import('../../../../worker/src/jobs/run-delta-sync.ts');
      await runDeltaSyncRun({ tenantId: TENANT, mappingId: MAPPING }, NOTHING_ASKED);
      const { default: app } = await import('../../index.ts');
      request = supertest(app);
    }, 240_000);

    afterAll(async () => {
      await pool.query('DELETE FROM app_event WHERE tenant_id = $1', [TENANT]);
      await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await pool.end();
      for (const { user } of EVERYBODY) await asAdmin('DELETE', `users/${user}`);
      await asAdmin('DELETE', `groups/${CHOIR}`);
    }, 120_000);

    it("lists who each of Bea's own calendars is shared with, and nothing of the one Carl shares with her", async () => {
      const { body } = await request.post(`${sharing}/rescan`).set(owner).send({}).expect(200);
      expect((body.blindSpots as string[]).join(' ')).not.toMatch(/calendar/i);

      const found = await rows();
      expect(found.map((g) => [g.onLabel, g.grantee ?? 'everybody', g.role, g.verdict]).sort()).toEqual(
        [
          ['Family', ANNA.user, 'read-write', 'clean'],
          ['Family', CARL.user, 'read', 'clean'],
          ['Family', CHOIR, 'read (group)', 'manual'],
          ['Plans', CARL.user, 'read', 'clean'],
          ['Work', ANNA.user, 'read', 'clean'],
          ['Work', 'everybody', 'read', 'manual'],
        ].sort(),
      );
      // The public address opens the calendar for whoever has it, so it is not kept.
      expect(found.filter((g) => g.viaLink)).toHaveLength(1);
      expect(JSON.stringify(found)).not.toMatch(/public-calendars/);
    }, 60_000);

    it('shares nothing before the calendars switched; then each has the copy, with the access they had', async () => {
      const family = await rowOf('Family', ANNA);
      const early = await press(family);
      expect([early.status, early.body.error]).toEqual([409, 'not_cut_over']);
      expect(await givenBy(NEW, ANNA, 'family')).toBeUndefined();

      await pool.query(
        `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1, $2, 'calendar', 'cutover', now())
         ON CONFLICT (mapping_id, domain) DO UPDATE SET state = 'cutover'`,
        [TENANT, MAPPING],
      );
      await pool.query(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [MAPPING]);

      const forAnna = await press(family);
      expect([forAnna.status, forAnna.body.grant?.state], forAnna.text).toEqual([200, 'applied']);
      // The name of Carl's account is not what the page has to be given: its address will do.
      const forCarl = await press(await rowOf('Family', CARL), CARL.email.toUpperCase());
      expect([forCarl.status, forCarl.body.grant?.state], forCarl.text).toEqual([200, 'applied']);
      expect(await peopleOf(NEW, 'family')).toEqual([`${ANNA.user} read-write`, `${CARL.user} read`].sort());

      const annas = await givenBy(NEW, ANNA, 'family');
      const carls = await givenBy(NEW, CARL, 'family');
      // The private one is Bea's alone, which a share does not change.
      expect(await eventsIn(NEW, 'family')).toEqual(['a-birthday', 'a-surprise']);
      expect(await eventsIn(ANNA, annas!)).toEqual(['a-birthday']);
      expect(await eventsIn(CARL, carls!)).toEqual(['a-birthday']);
      expect(await addEvent(ANNA, annas!, 'from-anna')).toBe(201);
      // To somebody who may only read, a Nextcloud says that there is nothing to write to.
      expect(await addEvent(CARL, carls!, 'from-carl')).toBe(404);
      expect(await eventsIn(NEW, 'family')).toEqual(['a-birthday', 'a-surprise', 'from-anna']);
    }, 120_000);

    it('a share with nobody it knows is answered with 200, so the list is what is believed', async () => {
      const before = await peopleOf(NEW, 'work');
      expect(await share(NEW, 'work', 'users/nobody-has-this-name')).toBe(200);
      expect(await peopleOf(NEW, 'work')).toEqual(before);

      const work = await rowOf('Work', ANNA);
      await refusedAs(work, 'calendarNoAccount', 'nobody-has-this-name');
      await refusedAs(work, 'calendarNoAccount', 'nobody@example.test');
      await refusedAs(work, 'calendarSeveralAccounts', EVA.email);
      for (const herself of [NEW.user, NEW.email]) await refusedAs(work, 'calendarWithItself', herself);
      expect(await peopleOf(NEW, 'work')).toEqual(before);
    }, 60_000);

    it('a share Bea made there by hand stays as she set it', async () => {
      expect(await share(NEW, 'work', `users/${ANNA.user}`, true)).toBe(200);
      for (const anna of [ANNA.user, ANNA.email]) await refusedAs(await rowOf('Work', ANNA), 'calendarSharedToWrite', anna);
      expect(await peopleOf(NEW, 'work')).toEqual([`${ANNA.user} read-write`]);
    }, 60_000);

    it('a calendar she threw away there is not shared', async () => {
      await done(NEW, 'DELETE', 'plans/');
      await refusedAs(await rowOf('Plans', CARL), 'calendarGone');
      expect(await givenBy(NEW, CARL, 'plans')).toBeUndefined();
    }, 60_000);
  });
}
