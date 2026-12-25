// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SHARED CALENDAR LEFT TO ITS OWNER (workplan 0171 T6, D1 (a); the owner's
 * "yes to all", 2026-12-24).
 *
 * Somebody shares a calendar with an account that migrates. Both people moving
 * used to give each of them a copy, and one person's later change never reached
 * the other's. A migration now leaves such a calendar to its owner's own
 * migration, says which one it left, and copies it when the person asks.
 *
 * The unit tests hold each part to an answer written by hand
 * (`whose-each-calendar-is`, `a-calendar-left-to-its-owner`,
 * `the-count-knows-whose-a-calendar-is`). This holds the whole to a Nextcloud
 * where one person really shares a calendar with another: what that server says
 * of a calendar's owner is the server's own, and the managed count and pass run
 * whole, over the accounts as the create door stores them.
 *
 *  1. The count: the account's own events alone are its total, and the shared
 *     calendar is listed with its owner and how much is in it.
 *  2. The pass copies the account's own and not the shared one, and the run log
 *     says how many calendars it left, not which. A further pass, with nothing
 *     new at this server, warns of no listing that may be failing (2026-12-25:
 *     a pass since its cursors that finds nothing new said so of every one).
 *  3. Chosen, by the path the count gave: the stored count includes it without
 *     counting again, and the next pass copies it.
 *  4. No longer chosen: what is new in it stays behind, its copy at the new
 *     account stays there, and nothing is offered for deletion.
 *  5. A migration from before the choice existed copies every calendar the
 *     account lists, as it did, and its count lists none of them apart.
 *
 * UUID family: `01710006-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SecretStore } from '@openmig/core/secret-store';
import { createPgDb, PgDiscoveryStore, PgLedger } from '@openmig/ledger';
import { asMappingId, asTenantId } from '@openmig/shared';
import { asAppUser, asSystemRole, byName, NOTHING_ASKED } from '../../../../packages/testing/src/managed-job.ts';
import { seedMigration } from '../../../../packages/testing/src/seeded-migration.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const NEXTCLOUD_WEBDAV_URL = process.env.NEXTCLOUD_WEBDAV_URL;
const ADMIN = process.env.NEXTCLOUD_USERNAME || 'testadmin';
const ADMIN_PASSWORD = process.env.NEXTCLOUD_PASSWORD || 'testadmin_password';

if (!NEXTCLOUD_WEBDAV_URL) {
  console.warn('[a-shared-calendar-left-to-its-owner] Skipping: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
  describe.skip('a shared calendar left to its owner (real Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '01710006-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);

  const address = new URL(NEXTCLOUD_WEBDAV_URL);
  const HOST = byName(address.hostname);
  const DAV = `${address.protocol}//${HOST}${address.port ? `:${address.port}` : ''}${address.pathname.replace(/\/+$/, '')}`;

  interface Person {
    readonly user: string;
    readonly name: string;
    readonly password: string;
  }
  /** An account of this test's own; its password is long and mixed, for the password policy Nextcloud ships enabled. */
  const person = (role: string, name: string): Person => ({
    user: `${role}-${randomUUID().slice(0, 8)}`,
    name,
    password: `${randomBytes(18).toString('base64url')}-Aa1`,
  });
  /** Who migrates, who shares a calendar with them, and the new account. */
  const MOVER = person('mover', 'Who migrates');
  const COLLEAGUE = person('colleague', 'Who shares');
  const NEW = person('new', 'The new account');

  const basic = (user: string, password: string): string => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

  /** One call to Nextcloud's user API as the test admin; it throws when the server does not take it. */
  async function asAdmin(method: string, path: string, form?: Record<string, string>): Promise<void> {
    const answer = await fetch(`${new URL(DAV).origin}/ocs/v2.php/cloud/users${path}?format=json`, {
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
      throw new Error(`Nextcloud's user API answered ${method} ${path || '/'} with ${answer.status}: ${body.slice(0, 300)}`);
    }
  }

  /** One CalDAV call under a person's own calendars, as that person; it throws on a refusal. */
  async function calendars(who: Person, method: string, path: string, body?: string, headers: Record<string, string> = {}): Promise<string> {
    const answer = await fetch(`${DAV}/calendars/${who.user}/${path}`, {
      method,
      headers: {
        Authorization: basic(who.user, who.password),
        ...(body === undefined ? {} : { 'Content-Type': 'application/xml; charset=utf-8' }),
        ...headers,
      },
      ...(body === undefined ? {} : { body }),
    });
    const text = await answer.text();
    if (answer.status >= 300) throw new Error(`Nextcloud answered ${method} on ${path || 'the calendars'} with ${answer.status}: ${text.slice(0, 300)}`);
    return text;
  }

  const makeCalendar = (who: Person, id: string, name: string) =>
    calendars(
      who,
      'MKCALENDAR',
      `${id}/`,
      `<?xml version="1.0" encoding="utf-8"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>${name}</d:displayname><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`,
    );

  /** An hour next week, so that the first pass, which begins with the recent ones, has it. */
  const stamp = (at: Date): string => at.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const START = new Date(Date.now() + 7 * 86_400_000);
  const addEvent = (who: Person, calendar: string, name: string) => {
    const uid = `${name}-${P}@shared-calendar.test`;
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Ownpace//test//EN',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(START)}`,
      `DTEND:${stamp(new Date(START.getTime() + 3_600_000))}`,
      `SUMMARY:${name}`,
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ];
    return calendars(who, 'PUT', `${calendar}/${name}.ics`, lines.join('\r\n'), { 'Content-Type': 'text/calendar; charset=utf-8' });
  };

  /** Lets a person read a calendar, as Nextcloud's own calendar page asks it. */
  const share = (owner: Person, calendar: string, reader: Person) =>
    calendars(
      owner,
      'POST',
      `${calendar}/`,
      `<?xml version="1.0" encoding="utf-8"?><o:share xmlns:d="DAV:" xmlns:o="http://owncloud.org/ns"><o:set><d:href>principal:principals/users/${reader.user}</d:href></o:set></o:share>`,
    );

  /** This test's own events; a new Nextcloud account may hold an example of its own beside them. */
  const OURS = ['a-rehearsal', 'my-next-meeting', 'my-own-meeting', 'the-concert'];
  /** Those of them that a person sees, whichever of their calendars holds them. */
  async function eventsOf(who: Person): Promise<string[]> {
    const home = await calendars(
      who,
      'PROPFIND',
      '',
      '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>',
      { Depth: '1' },
    );
    const root = `/calendars/${who.user}/`;
    const found: string[] = [];
    for (const response of home.split(/<\/(?:\w+:)?response>/)) {
      // Not the home itself, the bin or the box of invitations: a calendar says that it is one.
      if (!/<(?:\w+:)?calendar[\s/>]/.test(response)) continue;
      const href = decodeURIComponent(/<(?:\w+:)?href>([^<]*)</.exec(response)?.[1] ?? '');
      const path = href.slice(href.indexOf(root) + root.length);
      const held = await calendars(
        who,
        'REPORT',
        path,
        '<?xml version="1.0" encoding="utf-8"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"/></c:comp-filter></c:filter></c:calendar-query>',
        { Depth: '1' },
      );
      // The end of a line is `&#13;` and a newline in Nextcloud's XML.
      const lines = held.replace(/&#13;|\r/g, '').split('\n');
      found.push(...lines.filter((line) => line.startsWith('SUMMARY:')).map((line) => line.slice('SUMMARY:'.length)));
    }
    return found.filter((name) => OURS.includes(name)).sort();
  }

  describe('a shared calendar left to its owner (real Nextcloud)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    let count: () => Promise<unknown>;
    let pass: () => Promise<unknown>;
    /** The shared calendar as the count names it: what the choice is made with. */
    let path = '';

    const query = async <R>(text: string, values: unknown[]): Promise<R[]> => (await db.$pool.query(text, values)).rows as R[];
    /** The choice in the migration's own settings, as the create door and the tick write it; `null` for a migration from before. */
    const choose = (copyNotOwned: ReadonlyArray<string> | null) =>
      query('UPDATE mailbox_mapping SET source_config_override = $2 WHERE id = $1', [
        MAPPING,
        copyNotOwned === null ? null : JSON.stringify({ calendars: { copyNotOwned } }),
      ]);
    /** The stored count, as the owner's screen reads it: its total, a row for each calendar, and which are somebody else's. */
    const counted = async () => {
      const [calendar] = await new PgDiscoveryStore(db).getDiscovery(TENANT, MAPPING);
      const rows = calendar?.perCollection ?? [];
      return { items: calendar?.items, rows, shared: rows.filter((row) => row.notOwned !== undefined) };
    };
    /**
     * What a total has to be, from the count's own rows. Not from a look at the
     * account: a new Nextcloud account is not empty, and it can hold a calendar
     * that no migration copies, as the one Nextcloud makes of birthdays.
     */
    const total = (rows: ReadonlyArray<{ readonly items: number }>): number => rows.reduce((sum, row) => sum + row.items, 0);
    /** What the last run's log says of calendars it left. */
    const logged = () =>
      query<{ message: string; detail: unknown }>(
        `SELECT e.message, e.detail FROM run_event e JOIN run r ON r.id = e.run_id
          WHERE r.mapping_id = $1 AND e.message LIKE '%left to their owner%'
            AND r.started_at = (SELECT max(started_at) FROM run WHERE mapping_id = $1)`,
        [MAPPING],
      );

    beforeAll(async () => {
      for (const { user, name, password } of [MOVER, COLLEAGUE, NEW]) {
        await asAdmin('POST', '', { userid: user, password, displayName: name });
      }
      await makeCalendar(MOVER, 'own-work', 'Own work');
      await addEvent(MOVER, 'own-work', 'my-own-meeting');
      await makeCalendar(COLLEAGUE, 'choir', 'Choir');
      await addEvent(COLLEAGUE, 'choir', 'a-rehearsal');
      await share(COLLEAGUE, 'choir', MOVER);

      const stored = ({ user, password }: Person): string =>
        JSON.stringify(SecretStore.encryptCredentials({ username: user, password }).encrypted);
      await seedMigration(db.$pool, P, {
        source: { kind: 'caldav', config: { host: '', url: `${DAV}/` }, secretRef: stored(MOVER) },
        target: { kind: 'nextcloud', config: { url: DAV }, secretRef: stored(NEW) },
      });
      await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'calendar', true)`, [TENANT, MAPPING]);
      await choose([]);

      // The worker's environment, before the jobs are imported. The Alpha holds nobody at a ceiling.
      process.env.APP_DATABASE_URL = asAppUser(PG_CONNECTION_STRING);
      process.env.SYSTEM_DATABASE_URL = asSystemRole(PG_CONNECTION_STRING);
      process.env.OWNPACE_REACHABLE_HOSTS = HOST;
      process.env.OWNPACE_STAGE = 'alpha';
      const { runDiscoveryRun } = await import('./run-discovery.ts');
      const { runDeltaSyncRun } = await import('./run-delta-sync.ts');
      count = () => runDiscoveryRun({ tenantId: TENANT, mappingId: MAPPING, domains: ['calendar'] }, NOTHING_ASKED);
      pass = () => runDeltaSyncRun({ tenantId: TENANT, mappingId: MAPPING }, NOTHING_ASKED);
    }, 180_000);

    afterAll(async () => {
      await query('DELETE FROM app_event WHERE tenant_id = $1', [TENANT]);
      await query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      for (const { user } of [MOVER, COLLEAGUE, NEW]) await asAdmin('DELETE', `/${user}`);
    }, 120_000);

    it('the count: the shared calendar is listed with its owner, and is in no total', async () => {
      // What makes the rest a proof: the account's own list does hold it.
      expect(await eventsOf(MOVER)).toEqual(['a-rehearsal', 'my-own-meeting']);

      await count();

      const { items, rows, shared } = await counted();
      const own = rows.filter((row) => row.notOwned === undefined);
      expect(own).toContainEqual(expect.objectContaining({ name: 'Own work', items: 1 }));
      expect(items).toBe(total(own));
      expect(shared).toEqual([
        expect.objectContaining({
          name: expect.stringContaining('Choir'),
          items: 1,
          notOwned: { path: expect.stringContaining('choir'), owner: COLLEAGUE.name, copied: false },
        }),
      ]);
      path = shared[0]!.notOwned!.path!;
    }, 120_000);

    it('the pass copies the account’s own calendar and not the shared one, and says how many it left', async () => {
      await pass();

      expect(await eventsOf(NEW)).toEqual(['my-own-meeting']);
      const said = await logged();
      expect(said).toEqual([
        {
          message: expect.stringMatching(/^calendar: 1 calendar\(s\) somebody else shares with this account were left to their owner's migration\. Nothing failed\./),
          detail: { domain: 'calendar', leftToTheirOwner: 1 },
        },
      ]);
      // How many, and never which or whose.
      expect(JSON.stringify(said)).not.toMatch(new RegExp(`choir|${COLLEAGUE.user}|${COLLEAGUE.name}`, 'i'));
    }, 120_000);

    it('a further pass, with nothing new, says of no calendar that its listing may be failing', async () => {
      // The pass above kept a cursor for the calendar it copied. Asked since
      // that cursor, this server answers with nothing, which is what a read
      // since a cursor is for. The run log warned all the same, for any pass
      // that listed a calendar and scanned no item (2026-12-25).
      await pass();

      const lines = await query<{ level: string; message: string }>(
        `SELECT e.level, e.message FROM run_event e JOIN run r ON r.id = e.run_id
          WHERE r.mapping_id = $1 AND e.message ~ '^calendar: [0-9]+ created'
            AND r.started_at = (SELECT max(started_at) FROM run WHERE mapping_id = $1)`,
        [MAPPING],
      );
      // One line of counts, with nothing copied: nothing was new.
      expect(lines).toHaveLength(1);
      expect(lines[0]!.message).toMatch(/^calendar: 0 created, 0 updated, \d+ skipped/);
      expect(lines[0]!.level).toBe('info');
      expect(lines[0]!.message).not.toMatch(/NOT ONE ITEM|failing/);
      expect(await eventsOf(NEW)).toEqual(['my-own-meeting']);
    }, 120_000);

    it('chosen, by the path the count gave: the stored count has it, and the next pass copies it', async () => {
      const before = (await counted()).items!;
      await choose([path]);
      expect(await counted()).toMatchObject({ items: before + 1, shared: [{ notOwned: { copied: true } }] });

      await pass();

      expect(await eventsOf(NEW)).toEqual(['a-rehearsal', 'my-own-meeting']);
      expect(await logged()).toEqual([]);
    }, 120_000);

    it('no longer chosen: what is new in it stays behind, its copy stays, and nothing is offered for deletion', async () => {
      await choose([]);
      await addEvent(COLLEAGUE, 'choir', 'the-concert');
      await addEvent(MOVER, 'own-work', 'my-next-meeting');

      await pass();

      expect(await eventsOf(NEW)).toEqual(['a-rehearsal', 'my-next-meeting', 'my-own-meeting']);
      expect(await ledger.listDeletions(TENANT, MAPPING, 'calendar')).toEqual([]);
      expect(await logged()).toHaveLength(1);
    }, 120_000);

    it('a migration from before the choice copies every calendar the account lists, and its count lists none apart', async () => {
      await choose(null);

      await pass();
      await count();

      expect(await eventsOf(NEW)).toEqual(OURS);
      expect(await logged()).toEqual([]);
      const { items, rows, shared } = await counted();
      expect(shared).toEqual([]);
      expect(rows).toContainEqual(expect.objectContaining({ name: expect.stringContaining('Choir'), items: 2 }));
      expect(items).toBe(total(rows));
    }, 120_000);
  });
}
