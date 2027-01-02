// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT WE PUT IN A NEW NEXTCLOUD, TAKEN OUT OF IT AGAIN (workplan 0190, 2027-01-02).
 *
 * A DELETE of a folder or a calendar takes along whatever is in it, so each is held to what was seen in it a moment before. How a Nextcloud answers that was
 * read and not tried, and this asks it, in an account of its own:
 *
 *  1. it refuses to remove a calendar or an address book that changed since (`If` with its sync token, RFC 6578 §5);
 *  2. what it says to a folder's `If-Match` is written down for whoever reads the log, and whatever that is: a folder with something in it stays, and an
 *     empty one goes to the bin;
 *  3. what was told as made is told once, and nothing else is. Of a folder the number that it has there is told with it, which one that is made
 *     under its name later does not have, so that one stays;
 *  4. what went can be copied again: the same appointment into the same calendar, and a calendar by the same name. A Nextcloud keeps both in a bin for a while;
 *  5. it gives our mark back on each guest and on the organiser, so an appointment that we wrote goes, and one without it stays (`canMailSomebody`).
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, type Ledger, type PlaceMade, type RawCalendarEvent, type RawContact, type RawFileItem, type TargetPlaces } from '@openmig/shared';
import { CalDAVTargetWriter } from '../../engines/src/caldav-target-writer.ts';
import { CardDAVTargetWriter } from '../../engines/src/carddav-target-writer.ts';
import { WebDAVTargetWriter } from '../../engines/src/webdav-target-writer.ts';

const NEXTCLOUD_WEBDAV_URL = process.env.NEXTCLOUD_WEBDAV_URL;
const ADMIN = process.env.NEXTCLOUD_USERNAME || 'testadmin';
const ADMIN_PASSWORD = process.env.NEXTCLOUD_PASSWORD || 'testadmin_password';

if (!NEXTCLOUD_WEBDAV_URL) {
  console.warn('[folders-and-calendars-that-go] Skipping: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
  describe.skip('what we put in a new Nextcloud, taken out of it again (real Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const DAV = NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '');
  const USER = `over-${randomUUID().slice(0, 8)}`;
  /** Long and mixed, for the password policy app Nextcloud ships enabled. */
  const PASSWORD = `${randomBytes(18).toString('base64url')}-Aa1`;
  const basic = (user: string, password: string): string => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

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
  /** A request of the test's own, past our writers. */
  async function dav(method: string, path: string, headers: Record<string, string> = {}, body?: string): Promise<{ status: number; text: string }> {
    const answer = await fetch(`${DAV}${path}`, { method, headers: { Authorization: basic(USER, PASSWORD), ...headers }, ...(body === undefined ? {} : { body }) });
    return { status: answer.status, text: await answer.text() };
  }
  const property = async (path: string, name: string): Promise<string> => {
    const { text } = await dav('PROPFIND', path, { Depth: '0', 'Content-Type': 'application/xml' }, `<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:${name}/></d:prop></d:propfind>`);
    const found = new RegExp(`<d:${name}>([^<]+)</d:${name}>`).exec(text)?.[1];
    if (found === undefined) throw new Error(`Nextcloud gave no ${name} of ${path}: ${text.slice(0, 300)}`);
    return found.replaceAll('&quot;', '"');
  };

  // No books are kept here: each writer is told by the test what was written.
  const deps = {
    ledger: { find: async () => undefined, recordIfAbsent: async () => undefined } as unknown as Ledger,
    tenantId: asTenantId('01900190-e29b-41d4-a716-446655440001' as never),
    mappingId: asMappingId('01900190-e29b-41d4-a716-446655440002' as never),
  };
  const login = { username: USER, password: PASSWORD };
  const files = () => listening(new WebDAVTargetWriter({ url: `${DAV}/files/${USER}`, ...login, targetFolderPrefix: 'From the old one' }, deps));
  const calendars = () => listening(new CalDAVTargetWriter({ url: DAV, ...login }, { ...deps, domain: 'calendar' }));
  const contacts = () => listening(new CardDAVTargetWriter({ url: DAV, ...login }, deps));
  function listening<W extends TargetPlaces>(writer: W): { writer: W; told: PlaceMade[] } {
    const told: PlaceMade[] = [];
    writer.tellWhatYouMake(async (made) => void told.push(made));
    return { writer, told };
  }

  describe('what we put in a new Nextcloud, taken out of it again (real Nextcloud)', () => {
    beforeAll(async () => asAdmin('POST', '', { userid: USER, password: PASSWORD }), 120_000);
    afterAll(async () => asAdmin('DELETE', `/${USER}`), 120_000);

    it('a folder goes to the bin while it is empty, and stays with a file in it', { timeout: 180_000 }, async () => {
      const { writer, told } = files();
      await writer.ensureDirectory({ path: 'Trips & co/2024', name: '2024' } as never);
      await writer.ensureDirectory({ path: 'Trips & co/2024', name: '2024' } as never);
      const ids = ['/From the old one', '/From the old one/Trips & co', '/From the old one/Trips & co/2024'];
      expect(told.map(({ targetId }) => targetId)).toEqual(ids);
      expect(await files().writer.placesOf({ path: 'Trips & co/2024' })).toEqual(told.map(({ targetId, name, depth }) => ({ targetId, name, depth })));
      const [ours, trips, year] = ids as [string, string, string];
      // It says the number of a folder where it makes one (`OC-FileId`), and the same one where it is asked.
      const numberOf = async (id: string): Promise<string | undefined> =>
        />([^<]+)<\/oc:id>/.exec((await dav('PROPFIND', `/files/${USER}${encodeURI(id)}/`, { Depth: '0', 'Content-Type': 'application/xml' }, '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop><oc:id/></d:prop></d:propfind>')).text)?.[1];
      for (const { targetId, madeAs } of told) expect([targetId, madeAs]).toEqual([targetId, (await numberOf(targetId)) ?? 'a number']);

      const path = 'Trips & co/2024/.plan.txt';
      const file = await writer.upsertFile('', { item: { path, name: '.plan.txt', isDirectory: false, size: 6, modifiedAt: '2026-12-01T10:00:00.000Z', mimeType: 'text/plain', sourceRef: path }, content: new TextEncoder().encode('A plan') } as RawFileItem);
      const its = { expectedTargetVersion: file.targetVersion! };
      expect(await writer.removeItem(file.targetId, { ...its, onlyLook: true })).toEqual({ kind: 'binned' });
      expect(await writer.hasItem(file.targetId)).toBe(true);
      expect(await writer.removePlace(year)).toEqual({ stays: 'not_empty' });
      expect(await writer.removePlace(trips)).toEqual({ stays: 'not_empty', onlyPlaces: [year] });
      expect(await writer.removeItem(file.targetId, its)).toEqual({ kind: 'binned' });
      expect(await writer.removeItem(file.targetId, { ...its, onlyLook: true })).toEqual({ kind: 'deleted', gone: true });

      // What the writer's second look is for, asked of the server itself.
      const at = `/files/${USER}${encodeURI(year)}/`;
      const wrong = await dav('DELETE', at, { 'If-Match': '"not-its-version"' });
      const right = await dav('DELETE', at, { 'If-Match': await property(at, 'getetag') });
      process.stderr.write(`[folders-and-calendars-that-go] DELETE of an empty folder: ${wrong.status} with another version, ${right.status} with its own\n`);
      expect(wrong.status, 'a folder goes in no version but its own').toBe(412);

      // A writer that knows nothing of these folders yet, for the server may have taken that one.
      const next = files().writer;
      await next.ensureDirectory({ path: 'Trips & co/2024', name: '2024' } as never);
      expect(await next.removePlace(year, { onlyLook: true })).toEqual({ removed: 'binned' });
      expect((await dav('PROPFIND', at, { Depth: '0' })).status).toBe(207);

      // Thrown away and made again by its owner, and so another one.
      await dav('DELETE', at);
      expect((await dav('MKCOL', at)).status).toBe(201);
      for (const onlyLook of [true, false]) expect(await next.removePlace(year, { was: told[2]!, onlyLook })).toEqual({ stays: 'another_one' });
      expect(await next.removePlace(year, { was: { name: '2024' } })).toEqual({ removed: 'binned' });
      for (const was of [told[1]!, told[0]!]) expect(await next.removePlace(was.targetId, { was })).toEqual({ removed: 'binned' });
      expect(await next.removePlace(ours)).toEqual({ stays: 'gone' });
      expect((await dav('PROPFIND', `/trashbin/${USER}/trash/`, { Depth: '1' })).text).toContain('From%20the%20old%20one');
    });

    it('a calendar goes while it is empty, in the state that was seen, and can be filled again', { timeout: 180_000 }, async () => {
      const OLD = { path: '/old/trips/', name: 'Trips' };
      const icalendar = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//test//EN', 'BEGIN:VEVENT', 'UID:over-1', 'DTSTAMP:20261201T100000Z', 'DTSTART:20261224T100000Z', 'DTEND:20261224T110000Z', 'SUMMARY:The sea', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
      const event = { icalendar } as RawCalendarEvent;
      const { writer, told } = calendars();
      const calendar = await writer.ensureCalendar(OLD as never);
      await writer.ensureCalendar(OLD as never);
      expect(told).toEqual([{ targetId: calendar, name: 'Trips', depth: 0 }]);
      expect(await calendars().writer.placesOf(OLD)).toEqual(told);

      const before = await property(calendar, 'sync-token');
      const copy = await writer.upsertCalendarEvent(calendar, event);
      const its = { expectedTargetVersion: copy.targetVersion! };
      expect((await dav('DELETE', calendar, { If: `(<${before}>)` })).status, 'the server holds a calendar to its sync token').toBe(412);
      expect(await writer.removeItem(copy.targetId, { ...its, onlyLook: true })).toEqual({ kind: 'deleted' });
      expect(await writer.removePlace(calendar)).toEqual({ stays: 'not_empty' });
      expect(await writer.removeItem(copy.targetId, its)).toEqual({ kind: 'deleted' });
      expect(await writer.removeItem(copy.targetId, { ...its, onlyLook: true })).toEqual({ kind: 'deleted', gone: true });

      // The same one again in the same calendar, though the server keeps the old one in its bin.
      const again = await calendars().writer.upsertCalendarEvent(calendar, event);
      expect(again).toMatchObject({ created: true });
      await writer.removeItem(again.targetId, { expectedTargetVersion: again.targetVersion! });

      for (const onlyLook of [true, false]) expect(await writer.removePlace(calendar, { was: { name: 'Another name' }, onlyLook })).toEqual({ stays: 'another_one' });
      expect(await writer.removePlace(calendar, { was: told[0]!, onlyLook: true })).toEqual({ removed: 'deleted' });
      expect(await writer.removePlace(calendar, { was: told[0]! })).toEqual({ removed: 'deleted' });
      expect(await writer.removePlace(calendar)).toEqual({ stays: 'gone' });

      // And a calendar by that name, and the same one in it.
      const next = calendars();
      const made = await next.writer.ensureCalendar(OLD as never);
      expect(next.told).toMatchObject([{ targetId: made, name: 'Trips' }]);
      expect(await next.writer.upsertCalendarEvent(made, event)).toMatchObject({ created: true });
    });

    it('an appointment goes with the mark that we put on its guests, and stays where somebody is on it without one', { timeout: 180_000 }, async () => {
      const event = (uid: string, ...who: string[]): string =>
        ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//test//EN', 'BEGIN:VEVENT', `UID:${uid}`, 'DTSTAMP:20261201T100000Z', 'DTSTART:20261224T100000Z', 'DTEND:20261224T110000Z', 'SUMMARY:With Bea', ...who, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
      // A third party's meeting, so that no server mails anybody for what this test does.
      const WHO = ['ORGANIZER;CN=Cas:mailto:cas@example.invalid', 'ATTENDEE;CN=Bea;PARTSTAT=ACCEPTED:mailto:bea@example.invalid'];
      const { writer } = calendars();
      const calendar = await writer.ensureCalendar({ path: '/old/guests/', name: 'With guests' } as never);

      const ours = await writer.upsertCalendarEvent(calendar, { icalendar: event('over-guests-1', ...WHO) } as RawCalendarEvent);
      const stands = (await dav('GET', ours.targetId)).text.replace(/\r?\n[ \t]/g, '');
      expect(stands.match(/^(?:ORGANIZER|ATTENDEE)[;:].*$/gm)?.map((line) => line.includes('SCHEDULE-AGENT=CLIENT'))).toEqual([true, true]);
      expect(await writer.removeItem(ours.targetId, { expectedTargetVersion: ours.targetVersion!, onlyLook: true })).toEqual({ kind: 'deleted' });
      expect(await writer.removeItem(ours.targetId, { expectedTargetVersion: ours.targetVersion! })).toEqual({ kind: 'deleted' });

      const theirs = `${calendar}over-guests-2.ics`;
      expect((await dav('PUT', theirs, { 'Content-Type': 'text/calendar' }, event('over-guests-2', ...WHO))).status).toBe(201);
      const expectedTargetVersion = (await property(theirs, 'getetag')).replaceAll('"', '');
      for (const onlyLook of [true, false]) expect(await writer.removeItem(theirs, { expectedTargetVersion, onlyLook })).toEqual({ keptForGuests: true });
      expect((await dav('GET', theirs)).status).toBe(200);
    });

    it('an address book goes while it is empty, in the state that was seen', { timeout: 180_000 }, async () => {
      const OLD = { path: '/old/family/', name: 'Family' };
      const vcard = ['BEGIN:VCARD', 'VERSION:3.0', 'UID:over-card-1', 'FN:Noor', 'N:;Noor;;;', 'END:VCARD', ''].join('\r\n');
      const { writer, told } = contacts();
      const book = await writer.ensureContactFolder(OLD as never);
      await writer.ensureContactFolder(OLD as never);
      expect(told).toEqual([{ targetId: book, name: 'Family', depth: 0 }]);
      const before = await property(book, 'sync-token');
      const copy = await writer.upsertContact(book, { vcard } as RawContact);
      expect((await dav('DELETE', book, { If: `(<${before}>)` })).status).toBe(412);
      expect(await writer.removePlace(book)).toEqual({ stays: 'not_empty' });
      expect(await writer.removeItem(copy.targetId, { expectedTargetVersion: copy.targetVersion! })).toEqual({ kind: 'deleted' });
      expect(await writer.removePlace(book, { was: { name: 'Another name' } })).toEqual({ stays: 'another_one' });
      expect(await writer.removePlace(book, { was: told[0]! })).toEqual({ removed: 'deleted' });
      expect(await writer.removePlace(book)).toEqual({ stays: 'gone' });
    });
  });
}
