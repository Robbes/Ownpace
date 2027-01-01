// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVENTS, TASKS AND PEOPLE AS THEY ARE IN REAL ACCOUNTS, between two of them at a
 * real Nextcloud (0058 T13, 2026-12-31).
 *
 * The tests copied an event with a title and an hour, and a contact with a name.
 * People have a weekly meeting of which one was moved and one was called off, an
 * appointment in Outlook's own time zone, a birthday from 1952, two alarms, a
 * description of ten thousand characters with emoji in it. And people with a photo,
 * with Apple's own labels, or without the year they were born in. (A card of version
 * 2.1, from an old phone, cannot stand in such an account: the standard forbids it.)
 *
 * So each stands in an old account, one pass copies it, and what the new account
 * gives back is compared with what the old one gave: every line of it, in any order,
 * once the lines are unfolded. What Ownpace changes on purpose is named below, and
 * nothing else may differ. Then the next pass has nothing to do, and the check finds
 * each item and nothing extra.
 *
 * UUID family: `00580002-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, oldMovesAskedKey } from '@openmig/shared';
import { CalDAVSource } from '../../connectors/src/caldav-source.ts';
import { applyDeletion } from '../../core/src/apply-deletion.ts';
import { runCalendarSync, runContactSync, runTaskSync } from '../../core/src/dav-sync.ts';
import { runVerification } from '../../core/src/verification.ts';
import { createRealVerificationDeps } from '../../core/src/verification-implementations.ts';
import { CalDAVTargetWriter } from '../../engines/src/caldav-target-writer.ts';
import { CardDAVTargetWriter } from '../../engines/src/carddav-target-writer.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { createLedgerVerificationReader } from '../../ledger/src/verification-queries.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { confirmedList } from '../../testing/src/the-confirmed-list.ts';
import { davEndpointFromCreds } from './dav-endpoint.ts';
import { buildCalendarSource, buildContactSource, buildTaskSource } from './dav-factories.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

const NEXTCLOUD_WEBDAV_URL = process.env.NEXTCLOUD_WEBDAV_URL;
const ADMIN = process.env.NEXTCLOUD_USERNAME || 'testadmin';
const ADMIN_PASSWORD = process.env.NEXTCLOUD_PASSWORD || 'testadmin_password';

if (!NEXTCLOUD_WEBDAV_URL) {
  console.warn('[events-and-people-as-they-are] Skipping: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
  describe.skip('events, tasks and people as they are (real Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '00580002-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);
  const DAV = NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '');

  const RUN = randomUUID().slice(0, 8);
  const OLD = `as-is-old-${RUN}`;
  const NEW = `as-is-new-${RUN}`;
  /** Long and mixed, for the password policy app Nextcloud ships enabled. */
  const PASSWORD = `${randomBytes(18).toString('base64url')}-Aa1`;

  const basic = (user: string): string =>
    `Basic ${Buffer.from(`${user}:${user === ADMIN ? ADMIN_PASSWORD : PASSWORD}`).toString('base64')}`;

  /** One call to Nextcloud's user API as the test admin; it throws when the server does not take it. */
  async function asAdmin(method: string, path: string, form?: Record<string, string>): Promise<void> {
    const answer = await fetch(`${new URL(DAV).origin}/ocs/v2.php/cloud/users${path}?format=json`, {
      method,
      headers: {
        Authorization: basic(ADMIN),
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

  /** A DAV call of the test's own, as one of the two accounts, at a path under the DAV root. */
  async function dav(user: string, method: string, path: string, type?: string, body?: string): Promise<{ status: number; text: string }> {
    const answer = await fetch(`${DAV}/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method,
      headers: { Authorization: basic(user), ...(type === undefined ? {} : { 'Content-Type': type }) },
      ...(body === undefined ? {} : { body }),
    });
    return { status: answer.status, text: await answer.text() };
  }

  /** What stands in one of an account's collections, by its address: every one but the collection's own, which ends in a `/`. */
  async function objectsIn(user: string, collection: string): Promise<string[]> {
    const listing = await fetch(`${DAV}/${collection.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'PROPFIND',
      headers: { Authorization: basic(user), Depth: '1' },
    });
    expect(listing.status, collection).toBe(207);
    return [...(await listing.text()).matchAll(/<(?:\w+:)?href>([^<]*[^/<])<\//gi)].map(([, href]) => href!);
  }

  /**
   * What Nextcloud puts in a new account by itself, taken out of one of its collections. By no ending
   * in `.ics` or `.vcf`: version 34 calls its example contact by a name without one.
   */
  async function emptied(user: string, collection: string): Promise<void> {
    for (const href of await objectsIn(user, collection)) {
      const gone = await fetch(new URL(href, DAV), { method: 'DELETE', headers: { Authorization: basic(user) } });
      expect(gone.status, href).toBe(204);
    }
    expect(await objectsIn(user, collection), collection).toEqual([]);
  }


  interface Item {
    readonly what: string;
    readonly uid: string;
    readonly text: string;
  }
  const crlf = (lines: readonly string[]): string => `${lines.join('\r\n')}\r\n`;
  let number = 0;
  const uidOf = (): string => `${++number}-${RUN}`;

  const AMSTERDAM = [
    'BEGIN:VTIMEZONE', 'TZID:Europe/Amsterdam',
    'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
    'END:VTIMEZONE',
  ];
  const OUTLOOK = AMSTERDAM.map((line) => (line === 'TZID:Europe/Amsterdam' ? 'TZID:W. Europe Standard Time' : line)).filter((line) => !line.startsWith('TZNAME'));

  /** As a program writes a long line: at most 75 bytes, and one space before the rest, wherever that falls. */
  function cut(line: string): string {
    const rows: string[] = [];
    let row = '';
    for (const c of line) {
      if (Buffer.byteLength(row + c) > (rows.length === 0 ? 75 : 74)) {
        rows.push(row);
        row = '';
      }
      row += c;
    }
    return [...rows, row].join('\r\n ');
  }
  const LETTER = 'Neem je zwemspullen mee en een handdoek\\, want we gaan na de lunch nog even naar het strand als het weer het toelaat 🌊 en tot morgen dan. '.repeat(20);

  /** One calendar object: its parts between the calendar's own lines. */
  function event(what: string, parts: (uid: string) => readonly string[], more: { readonly zones?: readonly string[]; readonly uid?: string } = {}): Item {
    const uid = more.uid ?? uidOf();
    return { what, uid, text: crlf(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Somebody//Their program//EN', ...(more.zones ?? []), ...parts(uid), 'END:VCALENDAR']) };
  }
  const vevent = (uid: string, ...lines: string[]): string[] => ['BEGIN:VEVENT', `UID:${uid}`, 'DTSTAMP:20261230T100000Z', ...lines, 'END:VEVENT'];
  const vtodo = (uid: string, ...lines: string[]): string[] => ['BEGIN:VTODO', `UID:${uid}`, 'DTSTAMP:20261230T100000Z', ...lines, 'END:VTODO'];
  const HOUR = ['DTSTART:20270105T090000Z', 'DTEND:20270105T100000Z'];

  const EVENTS: readonly Item[] = [
    event('a weekly meeting, one of it moved and one called off', (uid) => [
      ...vevent(uid, 'SUMMARY:Overleg', 'DTSTART;TZID=Europe/Amsterdam:20260907T100000', 'DTEND;TZID=Europe/Amsterdam:20260907T110000', 'RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=20', 'EXDATE;TZID=Europe/Amsterdam:20260921T100000'),
      ...vevent(uid, 'RECURRENCE-ID;TZID=Europe/Amsterdam:20260914T100000', 'SUMMARY:Overleg (verzet)', 'DTSTART;TZID=Europe/Amsterdam:20260915T140000', 'DTEND;TZID=Europe/Amsterdam:20260915T150000'),
    ], { zones: AMSTERDAM }),
    event("an hour in Outlook's own time zone", (uid) => vevent(uid, 'SUMMARY:Tandarts', 'DTSTART;TZID=W. Europe Standard Time:20270112T083000', 'DTEND;TZID=W. Europe Standard Time:20270112T090000', 'X-MICROSOFT-CDO-BUSYSTATUS:OOF', 'X-ALT-DESC;FMTTYPE=text/html:<b>Tandarts</b>'), { zones: OUTLOOK }),
    event('a time zone that the event names and does not describe', (uid) => vevent(uid, 'SUMMARY:Bellen', 'DTSTART;TZID=America/New_York:20270113T083000', 'DTEND;TZID=America/New_York:20270113T090000')),
    event('an hour of no zone at all', (uid) => vevent(uid, 'SUMMARY:Ontbijt', 'DTSTART:20270114T080000', 'DTEND:20270114T083000')),
    event('three whole days', (uid) => vevent(uid, 'SUMMARY:Terschelling', 'DTSTART;VALUE=DATE:20270501', 'DTEND;VALUE=DATE:20270504', 'TRANSP:TRANSPARENT')),
    event('a birthday from 1952, every year', (uid) => vevent(uid, 'SUMMARY:Oma jarig 🎂', 'DTSTART;VALUE=DATE:19520229', 'RRULE:FREQ=YEARLY')),
    event('a duration, and no end', (uid) => vevent(uid, 'SUMMARY:Rennen', 'DTSTART:20270106T060000Z', 'DURATION:PT1H30M')),
    event('two alarms and a mail', (uid) => vevent(uid, 'SUMMARY:Trein', ...HOUR,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Trein', 'TRIGGER:-PT15M', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:AUDIO', 'TRIGGER;RELATED=END:PT5M', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:EMAIL', 'SUMMARY:Trein', 'DESCRIPTION:Morgen', 'ATTENDEE:mailto:anna@example.test', 'TRIGGER;VALUE=DATE-TIME:20270104T180000Z', 'END:VALARM')),
    event('a meeting with guests, who answered', (uid) => vevent(uid, 'SUMMARY:Kwartaaloverleg', ...HOUR,
      'ORGANIZER;CN=Anna de Vries:mailto:anna@example.test', 'ATTENDEE;CN=Anna de Vries;PARTSTAT=ACCEPTED;ROLE=CHAIR:mailto:anna@example.test',
      'ATTENDEE;CN="Bram, van de administratie";PARTSTAT=TENTATIVE;ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:bram@example.test', 'ATTENDEE;CUTYPE=ROOM;PARTSTAT=ACCEPTED:mailto:zaal2@example.test')),
    event('a description of ten thousand characters', (uid) => vevent(uid, 'SUMMARY:Notulen', ...HOUR, `DESCRIPTION:${'één \\, twee \\; drie\\n🙂 '.repeat(500)}`)),
    event('a long letter in it, cut into lines by its program', (uid) => vevent(uid, 'SUMMARY:Strand', ...HOUR, cut(`DESCRIPTION:${LETTER}`), cut(`LOCATION:${LETTER.slice(0, 200)}`))),
    event('what else an event can say of itself', (uid) => vevent(uid, 'SUMMARY:Feest\\, met taart\\; en meer', ...HOUR, 'LOCATION:Café ’t Hoekje\\, Utrecht', 'GEO:52.0907;5.1214', 'URL:https://example.test/feest?a=1&b=2', 'CATEGORIES:Familie,Vrienden \\, enzo', 'CLASS:PRIVATE', 'PRIORITY:1', 'STATUS:TENTATIVE', 'COLOR:tomato', 'SEQUENCE:7', 'CREATED:20200101T120000Z', 'LAST-MODIFIED:20261229T120000Z', 'X-APPLE-TRAVEL-DURATION;VALUE=DURATION:PT45M')),
    event('a file inside it, and a link to one', (uid) => vevent(uid, 'SUMMARY:Contract', ...HOUR, `ATTACH;FMTTYPE=application/pdf;ENCODING=BASE64;VALUE=BINARY;X-FILENAME=contract.pdf:${Buffer.alloc(90_000, 'Ownpace').toString('base64')}`, 'ATTACH:https://example.test/bijlage.pdf')),
    event('a name with a slash, a space and more in it', (uid) => vevent(uid, 'SUMMARY:Vreemde naam', ...HOUR), { uid: `https://example.test/a b/${RUN}?x=1&y=é#z` }),
    event("Outlook's own long name for it", (uid) => vevent(uid, 'SUMMARY:Uit Outlook', ...HOUR), { uid: `040000008200E00074C5B7101A82E008${'0'.repeat(80)}${RUN.toUpperCase()}` }),
  ];

  const TASKS: readonly Item[] = [
    event('a task that is done', (uid) => vtodo(uid, 'SUMMARY:Verven', 'STATUS:COMPLETED', 'COMPLETED:20261201T100000Z', 'PERCENT-COMPLETE:100', 'PRIORITY:5')),
    event('a task inside another, with a day and an alarm', (uid) => vtodo(uid, 'SUMMARY:Kwast kopen', 'STATUS:NEEDS-ACTION', `RELATED-TO:${number - 1}-${RUN}`, 'DUE;VALUE=DATE:20270201', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Kwast', 'TRIGGER;RELATED=END:-P1D', 'END:VALARM')),
    event('a task of every month, half done', (uid) => vtodo(uid, 'SUMMARY:Btw\\, elke maand', 'STATUS:IN-PROCESS', 'PERCENT-COMPLETE:50', 'DTSTART;TZID=Europe/Amsterdam:20260105T090000', 'DUE;TZID=Europe/Amsterdam:20260105T170000', 'RRULE:FREQ=MONTHLY', 'CATEGORIES:Werk'), { zones: AMSTERDAM }),
  ];

  const DOT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  function card(what: string, lines: readonly string[], version = '3.0', uid = uidOf()): Item {
    return { what, uid, text: crlf(['BEGIN:VCARD', `VERSION:${version}`, `UID:${uid}`, ...lines, 'END:VCARD']) };
  }
  const PEOPLE: readonly Item[] = [
    card('one with a photo', ['FN:Anna de Vries', 'N:Vries;Anna;;;', `PHOTO;ENCODING=b;TYPE=PNG:${DOT}`]),
    card("one with Apple's own labels", ['FN:Bram Bakker', 'N:Bakker;Bram;;;', 'item1.EMAIL;type=INTERNET;type=pref:bram@example.test', 'item1.X-ABLabel:_$!<Other>!$_', 'item2.TEL:+31 6 12345678', 'item2.X-ABLabel:Boot', 'X-SOCIALPROFILE;type=mastodon:https://example.test/@bram']),
    card('one born in no year', ['FN:Céline', 'N:;Céline;;;', 'BDAY;X-APPLE-OMIT-YEAR=1604:1604-05-01']),
    card('one with three addresses, and a note of five thousand characters', ['FN:Daan', 'N:;Daan;;;', 'ADR;TYPE=HOME:;;Straat 1\\nachter;Utrecht;;1234 AB;Nederland', 'ADR;TYPE=WORK:;;Plein 2;Den Haag;;;', 'ADR:;;;;;;', `NOTE:${'Regel één\\, en nog een\\n'.repeat(200)}`]),
    card('one of version 4, with what that can say', ['FN:Eva', 'N:;Eva;;;', 'GENDER:F', 'LANG:nl', 'RELATED;TYPE=friend:urn:uuid:f81d4fae-7dec-11d0-a765-00a0c91e6bf6', 'ANNIVERSARY:20100618', `PHOTO:data:image/png;base64,${DOT}`, 'BDAY:--0501'], '4.0'),
    card('one with a long letter for a note, cut into lines by its program', ['FN:Fien', 'N:;Fien;;;', cut(`NOTE:${LETTER}`)]),
    card('a group with two in it', ['FN:Familie', 'N:Familie;;;;', 'X-ADDRESSBOOKSERVER-KIND:group', 'X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:1', 'X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:2']),
    card('a company without a person', ['FN:Bakkerij ’t Hoekje', 'N:;;;;', 'ORG:Bakkerij ’t Hoekje;Winkel', 'TITLE:', 'URL:https://example.test', 'CATEGORIES:Winkels,Buurt', 'IMPP;X-SERVICE-TYPE=Signal:signal:0612345678']),
    card('one with odd signs in the name of the card', ['FN:Raar', 'N:;Raar;;;'], '3.0', `urn:uuid:${RUN}/a b@é`),
  ];

  /** The lines of an object, unfolded and sorted: what it says, in any order. */
  const said = (text: string): string[] => text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/).filter((line) => line !== '').sort();
  /**
   * What Ownpace changes on purpose: every guest and organiser is marked as not the server's
   * to mail (0103 T1), or each of them would get an invitation for a meeting of years ago.
   * An alarm that mails somebody has an address of the same kind.
   */
  const withOurMark = (text: string): string => text.replace(/^(ATTENDEE|ORGANIZER)(?=[;:])/gm, '$1;SCHEDULE-AGENT=CLIENT');
  /** What differs between two of them, in the lines that only one has. */
  function difference(was: string, is: string): string {
    const before = said(was);
    const after = said(is);
    const only = (some: string[], others: string[]) => {
      const left = [...others];
      return some.filter((line) => {
        const at = left.indexOf(line);
        if (at >= 0) left.splice(at, 1);
        return at < 0;
      });
    };
    const shown = (lines: string[]) => lines.map((line) => (line.length > 120 ? `${line.slice(0, 120)}… (${line.length})` : line)).join(' | ');
    const gone = only(before, after);
    const come = only(after, before);
    return gone.length + come.length === 0 ? 'the same' : `gone: ${shown(gone) || 'nothing'}; come: ${shown(come) || 'nothing'}`;
  }

  /** Every object of an account's collections, by its UID. */
  async function held(user: string, home: string): Promise<Map<string, string[]>> {
    const listing = await fetch(`${DAV}/${home}/`, { method: 'PROPFIND', headers: { Authorization: basic(user), Depth: '1' } });
    expect(listing.status, home).toBe(207);
    const collections = [...(await listing.text()).matchAll(/<(?:\w+:)?href>([^<]*\/)<\//gi)].map(([, href]) => decodeURI(href!)).filter((href) => !href.endsWith(`${home}/`));
    const all = new Map<string, string[]>();
    for (const href of collections) {
      const collection = href.slice(href.indexOf(home)).replace(/\/$/, '');
      if (/z-(app|server)-generated|contact_birthdays|inbox$|outbox$|trashbin$/.test(collection)) continue;
      for (const object of await objectsIn(user, `${collection}/`)) {
        const text = await (await fetch(new URL(object, DAV), { headers: { Authorization: basic(user) } })).text();
        const uid = said(text).find((line) => line.startsWith('UID:'))?.slice(4) ?? object;
        all.set(uid, [...(all.get(uid) ?? []), text]);
      }
    }
    return all;
  }
  /** What became of each item: `the same`, or what differs. */
  function compared(items: readonly Item[], was: Map<string, string[]>, is: Map<string, string[]>): Record<string, string> {
    return Object.fromEntries(
      items.map((one) => {
        const before = was.get(one.uid);
        const after = is.get(one.uid) ?? [];
        if (before?.length !== 1) return [one.what, `${before?.length ?? 0} in the old account`];
        return [one.what, after.length === 1 ? difference(withOurMark(before[0]!), after[0]!) : `${after.length} copies`];
      }),
    );
  }
  const allTheSame = (items: readonly Item[], but: Record<string, string> = {}): Record<string, string> =>
    Object.fromEntries(items.map((one) => [one.what, but[one.what] ?? 'the same']));

  describe('events, tasks and people as they are (real Nextcloud)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);
    const from = davEndpointFromCreds('source', { url: `${DAV}/` }, { username: OLD, password: PASSWORD });
    const to = davEndpointFromCreds('target', { url: `${DAV}/` }, { username: NEW, password: PASSWORD }, 'nextcloud');
    const written = { ledger, tenantId: TENANT, mappingId: MAPPING };
    const ends = () => ({
      calendar: new CalDAVTargetWriter(to, { ...written, domain: 'calendar' }),
      tasks: new CalDAVTargetWriter(to, { ...written, domain: 'task' }),
      contacts: new CardDAVTargetWriter(to, written),
    });

    /** One pass of each. With a UID, the new account is one that does not take what has it. */
    async function pass(refused?: string) {
      const shared = { ...written, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };
      const end = ends();
      if (refused !== undefined) {
        const refuse = (uid: string) => {
          if (uid === refused) throw new Error('this is not allowed here');
        };
        for (const writer of [end.calendar, end.tasks]) {
          const upsert = writer.upsertCalendarEvent.bind(writer);
          writer.upsertCalendarEvent = async (...sent) => (refuse(sent[1].item.uid), upsert(...sent));
        }
        const upsert = end.contacts.upsertContact.bind(end.contacts);
        end.contacts.upsertContact = async (...sent) => (refuse(sent[1].item.uid), upsert(...sent));
      }
      return {
        calendar: await runCalendarSync({ ...shared, source: buildCalendarSource(from), target: end.calendar }),
        tasks: await runTaskSync({ ...shared, source: buildTaskSource(from), target: end.tasks }),
        contacts: await runContactSync({ ...shared, source: buildContactSource(from), target: end.contacts }),
      };
    }

    beforeAll(async () => {
      await seedMigration(db.$pool, P, { source: { kind: 'caldav' }, target: { kind: 'nextcloud' } });
      for (const user of [OLD, NEW]) {
        await asAdmin('POST', '', { userid: user, password: PASSWORD });
        expect((await dav(user, 'PROPFIND', `principals/users/${user}/`)).status, user).toBe(207);
        await emptied(user, `calendars/${user}/personal/`);
        await emptied(user, `addressbooks/users/${user}/contacts/`);
      }
      // Nextcloud's first calendar takes no tasks: a list of tasks is a calendar of its own.
      const list = `<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>Taken</d:displayname><c:supported-calendar-component-set><c:comp name="VTODO"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`;
      expect((await dav(OLD, 'MKCALENDAR', `calendars/${OLD}/taken/`, 'application/xml', list)).status).toBe(201);
      // Under names of the test's own: the item's UID is what some of these are about.
      const refused: string[] = [];
      for (const [items, collection, type, ending] of [
        [EVENTS, `calendars/${OLD}/personal`, 'text/calendar', 'ics'],
        [TASKS, `calendars/${OLD}/taken`, 'text/calendar', 'ics'],
        [PEOPLE, `addressbooks/users/${OLD}/contacts`, 'text/vcard', 'vcf'],
      ] as const) {
        for (const [at, one] of items.entries()) {
          const answer = await dav(OLD, 'PUT', `${collection}/item-${at}.${ending}`, type, one.text);
          if (answer.status !== 201) refused.push(`${one.what}: ${answer.status} ${answer.text.replace(/\s+/g, ' ').slice(0, 300)}`);
        }
      }
      expect(refused).toEqual([]);
    }, 180_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      for (const user of [OLD, NEW]) await asAdmin('DELETE', `/${encodeURIComponent(user)}`);
    }, 120_000);

    it('go over as they were, each once, and the next pass finds nothing left to do', async () => {
      const first = await pass();
      const failed = await ledger.listFailures(TENANT, MAPPING);
      expect(failed.map((f) => `${f.displayName ?? f.naturalKeyHash}: ${f.lastError}`)).toEqual([]);
      expect(compared([...EVENTS, ...TASKS], await held(OLD, `calendars/${OLD}`), await held(NEW, `calendars/${NEW}`))).toEqual(allTheSame([...EVENTS, ...TASKS]));
      expect(compared(PEOPLE, await held(OLD, `addressbooks/users/${OLD}`), await held(NEW, `addressbooks/users/${NEW}`))).toEqual(allTheSame(PEOPLE));
      expect(first.calendar).toMatchObject({ created: EVENTS.length });
      expect(first.tasks).toMatchObject({ created: TASKS.length });
      expect(first.contacts).toMatchObject({ created: PEOPLE.length });

      const next = await pass();
      for (const done of Object.values(next)) expect(done).toMatchObject({ created: 0, updated: 0, failed: 0, moves: [], deletions: [] });
    }, 240_000);

    /** What the check says of every calendar, list of tasks and address book. */
    const check = () =>
      runVerification(
        createRealVerificationDeps({
          tenantId: TENANT,
          mappingId: MAPPING,
          config: {
            checksumSamplePercentage: 100,
            minSampleSize: 50,
            maxSampleSize: 1000,
            requiredMatchPercentage: 1,
            maxDiscrepancyPercentage: 0,
            verifyMail: false,
            verifyCalendar: true,
            verifyContacts: true,
            verifyFiles: false,
            verifyTasks: true,
          },
          verificationReader: createLedgerVerificationReader({ db }),
          targetReindexers: ends(),
        }),
      );
    /** And the confirmed list, which was asked of a real server for tasks alone until 2026-12-31 (0117 T2). */
    const list = () => {
      const { calendar, tasks: task, contacts: contact } = ends();
      return confirmedList({ pool: db.$pool, tenantId: TENANT, mappingId: MAPPING, targets: { calendar, task, contact } });
    };
    const all = (said: Record<string, number> | undefined) => Object.values(said ?? {}).reduce((one, other) => one + other, 0);

    it('are all found again, by the check and by the confirmed list', async () => {
      const result = await check();
      for (const [part, items] of [[result.calendar, EVENTS], [result.tasks, TASKS], [result.contacts, PEOPLE]] as const) {
        expect(part).toMatchObject({ status: 'PASS', sourceCount: items.length, targetCount: items.length, missingOnTarget: 0, extraOnTarget: 0 });
      }
      const said = await list();
      for (const [part, items] of [[said.calendar, EVENTS], [said.task, TASKS], [said.contact, PEOPLE]] as const) {
        expect(all(part)).toBe(items.length);
        expect([part?.missing, part?.differs, part?.unchecked]).toEqual([undefined, undefined, undefined]);
      }
    }, 180_000);

    it('are mended once where the version before glued their words together, but for one its owner edited (0058 T15)', async () => {
      const calendar = (user: string) => `calendars/${user}/personal`;
      const letters = ['one letter', 'another letter'].map((what) => event(what, (uid) => vevent(uid, `SUMMARY:${what}`, ...HOUR, cut(`DESCRIPTION:${LETTER}`))));
      for (const [at, one] of letters.entries()) {
        expect((await dav(OLD, 'PUT', `${calendar(OLD)}/letter-${at}.ics`, 'text/calendar', one.text)).status).toBe(201);
      }
      const copyOf = async ({ uid }: Item): Promise<string> => (await held(NEW, `calendars/${NEW}`)).get(uid)![0]!;

      // As the version before 2026-12-31 left them: its text, its versions and its tokens.
      const before = vi.spyOn(CalDAVSource.prototype as unknown as { unfoldLines: (text: string) => string }, 'unfoldLines');
      before.mockImplementation((text) => text.replace(/[\r\n]+[ \t]+/g, ''));
      expect((await pass()).calendar).toMatchObject({ created: 2, failed: 0 });
      before.mockRestore();
      await db.$pool.query(`UPDATE item SET source_version = replace(source_version, ';read/2', '') WHERE mapping_id = $1`, [MAPPING]);
      await db.$pool.query(`UPDATE cursor SET cursor_value = replace(cursor_value, 'sync-token/2:', 'sync-token:') WHERE mapping_id = $1`, [MAPPING]);
      const [glued, edited] = letters as [Item, Item];
      expect(difference(withOurMark(glued.text), await copyOf(glued))).toMatch(/^gone: DESCRIPTION/);

      // Its owner changes the second one in the new account.
      const theirs = (await copyOf(edited)).replace('SUMMARY:another letter', 'SUMMARY:my own words');
      for (const href of await objectsIn(NEW, `${calendar(NEW)}/`)) {
        const url = new URL(href, DAV);
        const headers = { Authorization: basic(NEW) };
        if ((await (await fetch(url, { headers })).text()).includes(`UID:${edited.uid}`)) {
          expect((await fetch(url, { method: 'PUT', headers: { ...headers, 'Content-Type': 'text/calendar' }, body: theirs })).status).toBe(204);
        }
      }

      // The other one that was cut by its program in `EVENTS` is written again too: its copy is right already.
      expect((await pass()).calendar).toMatchObject({ created: 0, updated: 2, conflicted: 0, changedAfterCutover: 0, failed: 0, moves: [], deletions: [] });
      expect(difference(withOurMark(glued.text), await copyOf(glued))).toBe('the same');
      expect(difference(theirs, await copyOf(edited))).toBe('the same');
      expect(compared(EVENTS, await held(OLD, `calendars/${OLD}`), await held(NEW, `calendars/${NEW}`))).toEqual(allTheSame(EVENTS));
      expect((await pass()).calendar).toMatchObject({ created: 0, updated: 0, conflicted: 0, failed: 0 });
    }, 240_000);

    it('one that is in two calendars is in both, and each copy follows its own calendar (0092 T14)', async () => {
      const club = `<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>Club</d:displayname><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`;
      expect((await dav(OLD, 'MKCALENDAR', `calendars/${OLD}/club/`, 'application/xml', club)).status).toBe(201);
      const uid = uidOf();
      const meeting = (title: string) => event(title, (u) => vevent(u, `SUMMARY:${title}`, ...HOUR), { uid }).text;
      // Nextcloud keeps a UID once in a calendar, and takes the same one in another calendar.
      for (const calendar of ['personal', 'club']) {
        expect((await dav(OLD, 'PUT', `calendars/${OLD}/${calendar}/both.ics`, 'text/calendar', meeting('Vergadering'))).status, calendar).toBe(201);
      }
      const titles = async () =>
        ((await held(NEW, `calendars/${NEW}`)).get(uid) ?? []).map((text) => said(text).find((line) => line.startsWith('SUMMARY:'))).sort();

      expect((await pass()).calendar).toMatchObject({ created: 2, failed: 0, moves: [] });
      expect(await titles()).toEqual(['SUMMARY:Vergadering', 'SUMMARY:Vergadering']);

      expect((await dav(OLD, 'PUT', `calendars/${OLD}/club/both.ics`, 'text/calendar', meeting('Vergadering in de zaal'))).status).toBe(204);
      expect((await pass()).calendar).toMatchObject({ created: 0, updated: 1, failed: 0, moves: [] });
      expect(await titles()).toEqual(['SUMMARY:Vergadering', 'SUMMARY:Vergadering in de zaal']);

      expect((await dav(OLD, 'DELETE', `calendars/${OLD}/club/both.ics`)).status).toBe(204);
      const { deletions, moves } = (await pass()).calendar;
      expect(deletions.map(({ collection, evidence }) => [collection.split('/').filter(Boolean).at(-1), evidence])).toEqual([['club', 'reported']]);
      expect(moves).toEqual([]);
      expect(await titles(), 'its owner is asked first').toHaveLength(2);
      expect((await pass()).calendar).toMatchObject({ created: 0, updated: 0, failed: 0 });
    }, 240_000);

    it('a task that was put in another list, and ticked off there, is done in the new account too (0092 T18)', async () => {
      const list = `<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>Klussen</d:displayname><c:supported-calendar-component-set><c:comp name="VTODO"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`;
      expect((await dav(OLD, 'MKCALENDAR', `calendars/${OLD}/klussen/`, 'application/xml', list)).status).toBe(201);
      const uid = uidOf();
      const task = (...lines: string[]) => event('a task', (u) => vtodo(u, 'SUMMARY:Lamp ophangen', ...lines), { uid }).text;
      const copies = async () => ((await held(NEW, `calendars/${NEW}`)).get(uid) ?? []).map((text) => /STATUS:([A-Z-]+)/.exec(text)?.[1]);
      expect((await dav(OLD, 'PUT', `calendars/${OLD}/taken/lamp.ics`, 'text/calendar', task('STATUS:NEEDS-ACTION'))).status).toBe(201);
      expect((await pass()).tasks).toMatchObject({ created: 1, failed: 0 });
      expect(await copies()).toEqual(['NEEDS-ACTION']);

      // Out of the one list, and into the other.
      expect((await dav(OLD, 'DELETE', `calendars/${OLD}/taken/lamp.ics`)).status).toBe(204);
      expect((await dav(OLD, 'PUT', `calendars/${OLD}/klussen/lamp.ics`, 'text/calendar', task('STATUS:NEEDS-ACTION'))).status).toBe(201);
      expect((await pass()).tasks).toMatchObject({ created: 0, moved: 1, failed: 0, deletions: [] });
      expect((await dav(OLD, 'PUT', `calendars/${OLD}/klussen/lamp.ics`, 'text/calendar', task('STATUS:COMPLETED'))).status).toBe(204);
      expect((await pass()).tasks).toMatchObject({ created: 0, updated: 1, failed: 0 });
      expect(await copies(), 'one copy, where it stood').toEqual(['COMPLETED']);
      expect((await pass()).tasks).toMatchObject({ created: 0, updated: 0, failed: 0 });
    }, 240_000);

    it('somebody in two address books is in both, and one who was put in another still gets their new number (0092 T22)', async () => {
      const book = '<?xml version="1.0"?><d:mkcol xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav"><d:set><d:prop><d:resourcetype><d:collection/><card:addressbook/></d:resourcetype><d:displayname>Werk</d:displayname></d:prop></d:set></d:mkcol>';
      expect((await dav(OLD, 'MKCOL', `addressbooks/users/${OLD}/werk/`, 'application/xml', book)).status).toBe(201);
      const [both, other] = [uidOf(), uidOf()];
      const put = async (at: string, uid: string, tel: string, status = 201) => {
        const { text } = card('somebody', ['FN:Noor Voorbeeld', 'N:Voorbeeld;Noor;;;', `TEL:${tel}`], '3.0', uid);
        expect((await dav(OLD, 'PUT', `addressbooks/users/${OLD}/${at}/${uid}.vcf`, 'text/vcard', text)).status, at).toBe(status);
      };
      const numbers = async (uid: string) =>
        ((await held(NEW, `addressbooks/users/${NEW}`)).get(uid) ?? []).map((text) => said(text).find((line) => line.startsWith('TEL'))?.split(':')[1]).sort();
      await put('contacts', both, '06 1');
      await put('werk', both, '06 1');
      await put('contacts', other, '06 7');
      expect((await pass()).contacts).toMatchObject({ created: 3, failed: 0, moves: [] });
      expect(await numbers(both)).toEqual(['06 1', '06 1']);

      // The one gets another number at work, and the other goes to that address book.
      await put('werk', both, '020 5', 204);
      const from = `${DAV}/addressbooks/users/${OLD}`;
      const moved = await fetch(`${from}/contacts/${other}.vcf`, { method: 'MOVE', headers: { Authorization: basic(OLD), Destination: `${from}/werk/${other}.vcf` } });
      expect(moved.status).toBe(201);
      expect((await pass()).contacts).toMatchObject({ created: 0, updated: 1, moved: 1, failed: 0, deletions: [] });
      expect(await numbers(both)).toEqual(['020 5', '06 1']);
      await put('werk', other, '06 8', 204);
      expect((await pass()).contacts).toMatchObject({ created: 0, updated: 1, failed: 0 });
      expect(await numbers(other), 'one copy, where it stood').toEqual(['06 8']);
      expect((await pass()).contacts).toMatchObject({ created: 0, updated: 0, failed: 0 });
    }, 240_000);

    it('what could not be copied is on the list no more, once it was thrown away (0092 T28)', async () => {
      const uid = uidOf();
      const things = [
        [`calendars/${OLD}/personal/${uid}.ics`, 'text/calendar', event('an event', (u) => vevent(u, 'SUMMARY:Gaat niet door', ...HOUR), { uid }).text],
        [`calendars/${OLD}/taken/${uid}.ics`, 'text/calendar', event('a task', (u) => vtodo(u, 'SUMMARY:Hoeft niet meer'), { uid }).text],
        [`addressbooks/users/${OLD}/contacts/${uid}.vcf`, 'text/vcard', card('somebody', ['FN:Noor Voorbeeld', 'N:Voorbeeld;Noor;;;'], '3.0', uid).text],
      ] as const;
      for (const [path, type, text] of things) expect((await dav(OLD, 'PUT', path, type, text)).status, path).toBe(201);
      const notCopied = async () => (await ledger.listFailures(TENANT, MAPPING)).map((failure) => failure.domain).sort();
      const before = await pass(uid);
      expect([before.calendar.failed, before.tasks.failed, before.contacts.failed]).toEqual([1, 1, 1]);
      expect(await notCopied()).toEqual(['calendar', 'contact', 'task']);

      for (const [path] of things) expect((await dav(OLD, 'DELETE', path)).status, path).toBe(204);
      await pass();
      expect(await notCopied(), 'it left its calendar, and may be in another: that is looked for first (T32)').toEqual(['calendar', 'contact', 'task']);
      const after = await pass();
      expect(await notCopied()).toEqual([]);
      for (const { created, deletions } of [after.calendar, after.tasks, after.contacts]) expect({ created, deletions }).toEqual({ created: 0, deletions: [] });
    }, 240_000);

    it('events and tasks of one calendar both arrive, and so do the ones that come later (0092 T31)', async () => {
      // Made without a word of what it is for, a calendar takes both. Nextcloud's first one takes no tasks (above).
      const both = `<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>Samen</d:displayname></d:prop></d:set></c:mkcalendar>`;
      expect((await dav(OLD, 'MKCALENDAR', `calendars/${OLD}/samen/`, 'application/xml', both)).status).toBe(201);
      const put = async (one: Item) => expect((await dav(OLD, 'PUT', `calendars/${OLD}/samen/${one.uid}.ics`, 'text/calendar', one.text)).status, one.what).toBe(201);
      const some = [
        event('an event there', (u) => vevent(u, 'SUMMARY:Tandarts', ...HOUR)),
        event('a task there', (u) => vtodo(u, 'SUMMARY:Melk halen')),
        event('an event that came later', (u) => vevent(u, 'SUMMARY:Eten bij Noor', ...HOUR)),
        event('a task that came later', (u) => vtodo(u, 'SUMMARY:Bank bellen')),
      ];
      for (const one of some.slice(0, 2)) await put(one);
      const first = await pass();
      expect([first.calendar.created, first.tasks.created]).toEqual([1, 1]);
      for (const one of some.slice(2)) await put(one);
      const second = await pass();
      expect([second.calendar.created, second.tasks.created]).toEqual([1, 1]);
      expect(compared(some, await held(OLD, `calendars/${OLD}`), await held(NEW, `calendars/${NEW}`))).toEqual(allTheSame(some));

      for (const one of some.slice(0, 2)) expect((await dav(OLD, 'DELETE', `calendars/${OLD}/samen/${one.uid}.ics`)).status, one.what).toBe(204);
      const third = await pass();
      expect([third.calendar.deletions.length, third.tasks.deletions.length]).toEqual([1, 1]);
      const quiet = await pass();
      for (const { scanned, created } of [quiet.calendar, quiet.tasks]) expect({ scanned, created }).toEqual({ scanned: 0, created: 0 });
    }, 240_000);

    it('what was thrown away before a calendar is read from its beginning again is asked about (0092 T30)', async () => {
      const uid = uidOf();
      const things = [
        ['calendar', `calendars/${OLD}/personal/${uid}.ics`, 'text/calendar', event('an event', (u) => vevent(u, 'SUMMARY:Vervalt', ...HOUR), { uid }).text],
        ['task', `calendars/${OLD}/taken/${uid}.ics`, 'text/calendar', event('a task', (u) => vtodo(u, 'SUMMARY:Vervalt'), { uid }).text],
        ['contact', `addressbooks/users/${OLD}/contacts/${uid}.vcf`, 'text/vcard', card('somebody', ['FN:Sam Voorbeeld', 'N:Voorbeeld;Sam;;;'], '3.0', uid).text],
      ] as const;
      for (const [, path, type, text] of things) expect((await dav(OLD, 'PUT', path, type, text)).status, path).toBe(201);
      const first = await pass();
      expect([first.calendar.created, first.tasks.created, first.contacts.created]).toEqual([1, 1, 1]);
      // As the first pass after an upgrade does it: everything is read once more by the next one.
      for (const [domain] of things) await cursors.forget(TENANT, MAPPING, oldMovesAskedKey(domain));
      await pass();

      for (const [, path] of things) expect((await dav(OLD, 'DELETE', path)).status, path).toBe(204);
      const after = await pass();
      for (const [domain, { deletions }] of [['calendar', after.calendar], ['task', after.tasks], ['contact', after.contacts]] as const) {
        expect(deletions.map(({ evidence }) => evidence), domain).toEqual(['reported']);
      }
      const quiet = await pass();
      for (const { scanned, created } of [quiet.calendar, quiet.tasks, quiet.contacts]) expect({ scanned, created }).toEqual({ scanned: 0, created: 0 });
    }, 240_000);

    it('what is put back where its copy was removed is not offered, and the copy that is left goes along with it (0092 T34)', async () => {
      const choir = `<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>Koor</d:displayname><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`;
      expect((await dav(OLD, 'MKCALENDAR', `calendars/${OLD}/koor/`, 'application/xml', choir)).status).toBe(201);
      const uid = uidOf();
      const at = (calendar: string) => `calendars/${OLD}/${calendar}/${uid}.ics`;
      const put = async (calendar: string, title: string, status = 201) =>
        expect((await dav(OLD, 'PUT', at(calendar), 'text/calendar', event(title, (u) => vevent(u, `SUMMARY:${title}`, ...HOUR), { uid }).text)).status, calendar).toBe(status);
      const takeOut = async (calendar: string) => expect((await dav(OLD, 'DELETE', at(calendar))).status, calendar).toBe(204);
      const titles = async () => ((await held(NEW, `calendars/${NEW}`)).get(uid) ?? []).map((text) => said(text).find((line) => line.startsWith('SUMMARY:'))).sort();
      /** The copies of it that its owner can have removed on *Deleted in the old account*. */
      const offered = async () => {
        const open = (await ledger.listDeletions(TENANT, MAPPING, 'calendar')).filter((claim) => claim.decided === undefined && claim.acknowledgedAt === undefined && claim.evidence !== 'inferred');
        const rows = await Promise.all(open.map((claim) => ledger.find(TENANT, MAPPING, 'calendar', claim.naturalKeyHash)));
        return rows.filter((row) => row?.naturalKey?.includes(uid)).map((row) => row!.naturalKeyHash);
      };

      await put('personal', 'Repetitie');
      await put('koor', 'Repetitie');
      expect((await pass()).calendar).toMatchObject({ created: 2, failed: 0 });
      await takeOut('personal');
      await pass();
      const [first, ...more] = await offered();
      expect([first === undefined, more.length]).toEqual([false, 0]);
      const removed = await applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'calendar', ledger, target: ends().calendar, stillTheAuthority: async () => true }, first!);
      expect(removed).toMatchObject({ ok: true });
      expect(await titles()).toEqual(['SUMMARY:Repetitie']);

      // Out of the other one, and back into the first. Nextcloud names what left a calendar once.
      await takeOut('koor');
      await put('personal', 'Repetitie');
      expect((await pass()).calendar).toMatchObject({ created: 0, failed: 0 });
      expect(await offered()).toEqual([]);
      await put('personal', 'Repetitie om acht uur', 204);
      expect((await pass()).calendar).toMatchObject({ created: 0, updated: 1, failed: 0 });
      expect(await titles(), 'one copy, which says what the event says now').toEqual(['SUMMARY:Repetitie om acht uur']);
      await pass();
      expect(await offered()).toEqual([]);
    }, 240_000);

    it('calendars of one name, or of a name in another script, stay apart, and a list of tasks with that name has its own (0092 T21)', async () => {
      const make = async (at: string, name: string, kind: 'VEVENT' | 'VTODO') => {
        const body = `<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>${name}</d:displayname><c:supported-calendar-component-set><c:comp name="${kind}"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`;
        expect((await dav(OLD, 'MKCALENDAR', `calendars/${OLD}/${at}/`, 'application/xml', body)).status, at).toBe(201);
      };
      let n = 0;
      const put = async (at: string, title: string, kind: 'VEVENT' | 'VTODO' = 'VEVENT') => {
        const { text } = event(title, (u) => (kind === 'VTODO' ? vtodo(u, `SUMMARY:${title}`) : vevent(u, `SUMMARY:${title}`, ...HOUR)), { uid: uidOf() });
        expect((await dav(OLD, 'PUT', `calendars/${OLD}/${at}/of-one-name-${(n += 1)}.ics`, 'text/calendar', text)).status, title).toBe(201);
      };
      /** What stands together in the new account, by the name its calendar shows: of these titles alone. */
      const ours = ['Weekstart', 'Planning', 'Rapport af', 'Зустріч', 'День народження', 'Jaarplan', 'Borrel'];
      const together = async () => {
        const listing = await fetch(`${DAV}/calendars/${NEW}/`, {
          method: 'PROPFIND',
          headers: { Authorization: basic(NEW), Depth: '1', 'Content-Type': 'application/xml' },
          body: '<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:displayname/></d:prop></d:propfind>',
        });
        expect(listing.status).toBe(207);
        const found: string[] = [];
        for (const one of (await listing.text()).split(/<\/(?:\w+:)?response>/)) {
          // One in the bin is no calendar any more, though it keeps its address.
          if (!/<(?:\w+:)?calendar[\s/>]/.test(one)) continue;
          const href = decodeURI(/<(?:\w+:)?href>([^<]*)</.exec(one)![1]!);
          const titles: string[] = [];
          for (const object of await objectsIn(NEW, `${href.slice(href.indexOf(`calendars/${NEW}`))}`)) {
            const text = await (await fetch(new URL(object, DAV), { headers: { Authorization: basic(NEW) } })).text();
            titles.push(said(text).find((line) => line.startsWith('SUMMARY:'))?.slice(8) ?? '');
          }
          const its = titles.filter((title) => ours.includes(title)).sort();
          if (its.length > 0) found.push(`${/<(?:\w+:)?displayname>([^<]*)</.exec(one)?.[1]}: ${its.join(', ')}`);
        }
        return found.sort();
      };

      await make('werk-1', 'Werk', 'VEVENT');
      await make('werk-2', 'Werk', 'VEVENT');
      await make('werk-lijst', 'Werk', 'VTODO');
      await make('robota', 'Робота', 'VEVENT');
      await make('rodyna', 'Родина', 'VEVENT');
      await put('werk-1', 'Weekstart');
      await put('werk-2', 'Planning');
      await put('werk-lijst', 'Rapport af', 'VTODO');
      await put('robota', 'Зустріч');
      await put('rodyna', 'День народження');
      const first = await pass();
      expect(first.calendar).toMatchObject({ created: 4, failed: 0 });
      expect(first.tasks).toMatchObject({ created: 1, failed: 0 });
      expect(await together()).toEqual(['Werk: Planning', 'Werk: Weekstart', 'Werk: Rapport af', 'Робота: Зустріч', 'Родина: День народження'].sort());

      // Renamed in the old account: it goes on where its copies are.
      const renamed = '<d:propertyupdate xmlns:d="DAV:"><d:set><d:prop><d:displayname>Werk 2026</d:displayname></d:prop></d:set></d:propertyupdate>';
      expect((await dav(OLD, 'PROPPATCH', `calendars/${OLD}/werk-1/`, 'application/xml', renamed)).status).toBe(207);
      await put('werk-1', 'Jaarplan');
      expect((await pass()).calendar).toMatchObject({ created: 1, failed: 0 });
      expect(await together()).toContain('Werk: Jaarplan, Weekstart');

      // Thrown away in the new account: what comes after that is not written in the bin.
      const thrown = (await fetch(`${DAV}/calendars/${NEW}/werk/`, { method: 'DELETE', headers: { Authorization: basic(NEW) } })).status;
      expect(thrown).toBe(204);
      await put('werk-1', 'Borrel');
      await put('werk-2', 'Borrel');
      expect((await pass()).calendar).toMatchObject({ created: 2, failed: 0 });
      expect(await together()).toEqual(['Werk 2026: Borrel', 'Werk: Borrel, Planning', 'Werk: Rapport af', 'Робота: Зустріч', 'Родина: День народження'].sort());
      expect((await pass()).calendar).toMatchObject({ created: 0, updated: 0, failed: 0 });
    }, 240_000);

    it('and after all of that the confirmed list misses what the check misses, and nothing else (0117 T2)', async () => {
      // Two calendars, two lists and two address books with the same item, and what the tests threw away there.
      const { calendar, tasks, contacts } = await check();
      const said = await list();
      expect({ calendar: said.calendar?.missing ?? 0, tasks: said.task?.missing ?? 0, contacts: said.contact?.missing ?? 0 }).toEqual({
        calendar: calendar?.missingOnTarget,
        tasks: tasks?.missingOnTarget,
        contacts: contacts?.missingOnTarget,
      });
      expect([said.calendar?.unchecked, said.task?.unchecked, said.contact?.unchecked]).toEqual([undefined, undefined, undefined]);
    }, 180_000);
  });
}
