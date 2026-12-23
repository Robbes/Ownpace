// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A DAV SERVER NAMED AND A SOURCE LEFT OUT WITHOUT A WORD (2026-12-23).
 *
 * An event or a card with no UID was passed over, and so was one whose reading
 * broke: no count, no line in the log, and a sync token that then retired it.
 * They are handed over with their href, name and reason now (`unreadableItems`),
 * and the sync loop records them as failures.
 *
 * And one that reached further. RFC 6578 lets a server name a changed member by
 * its href alone, without its data, as Google's calendars do (workplan 0164
 * T1). The calendar source reads those members since then; the contact source
 * passed them over. So a first reading that named every card that way, and one
 * card that was removed as well, read as an address book with nothing in it,
 * and the token it stored kept it that way: no card was ever copied.
 */

import { describe, it, expect } from 'vitest';
import { statedFailureCategoryOf } from '@openmig/shared';
import { CalDAVSource } from './caldav-source.ts';
import { CarddavSource } from './carddav-source.ts';
import type { HttpClient, HttpResponse } from './dav-http.types.ts';

const multistatus = (...inside: string[]): HttpResponse => ({
  status: 207,
  headers: {},
  body:
    '<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav" ' +
    `xmlns:card="urn:ietf:params:xml:ns:carddav">${inside.join('')}</d:multistatus>`,
});
const refused: HttpResponse = { status: 501, headers: {}, body: '' };
/** To the discovery, which then takes the usual place of an account's calendars or address books. */
const notFound: HttpResponse = { status: 404, headers: {}, body: '' };

/** One `<response>` with these properties, as 200. */
const having = (href: string, props: string) =>
  `<d:response><d:href>${href}</d:href><d:propstat><d:prop><d:getetag>"1"</d:getetag>${props}</d:prop>` +
  '<d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>';
const event = (href: string, ical: string) => having(href, `<cal:calendar-data>${ical}</cal:calendar-data>`);
const contact = (href: string, vcard: string) => having(href, `<card:address-data>${vcard}</card:address-data>`);
const gone = (href: string) =>
  `<d:response><d:href>${href}</d:href><d:status>HTTP/1.1 404 Not Found</d:status></d:response>`;
const token = (value: string) => `<d:sync-token>${value}</d:sync-token>`;

const ical = (component: string, ...lines: string[]) =>
  ['BEGIN:VCALENDAR', `BEGIN:${component}`, ...lines, `END:${component}`, 'END:VCALENDAR'].join('\r\n');
const vcard = (...lines: string[]) => ['BEGIN:VCARD', 'VERSION:3.0', ...lines, 'END:VCARD'].join('\r\n');

/** A server that answers each kind of report with what the test gives it, and keeps what it was asked. */
function server(answers: Partial<Record<'sync-collection' | 'calendar-query' | 'addressbook-query', HttpResponse>>) {
  const asked: string[] = [];
  const httpClient: HttpClient = {
    request: async ({ method, body }) => {
      if (method !== 'REPORT') return notFound;
      const report = (['sync-collection', 'calendar-query', 'addressbook-query'] as const).find((r) => String(body).includes(r));
      asked.push(report ?? 'something else');
      return (report && answers[report]) ?? refused;
    },
  };
  return { httpClient, asked };
}

const CAL = '/dav/calendars/bas/home/';
const BOOK = '/dav/addressbooks/bas/friends/';
const account = { url: 'https://dav.example.org/', username: 'bas', password: 'pw' };
const calendars = (httpClient: HttpClient, component?: 'VTODO') =>
  new CalDAVSource({ ...account, ...(component ? { component } : {}) }, { httpClient });
const contacts = (httpClient: HttpClient) => new CarddavSource(account, { httpClient });
const home = { path: CAL, name: 'Home' };
const friends = { path: BOOK, name: 'Friends' };

describe('an event the calendar source cannot read', () => {
  it('is handed over with its href, its title and why, beside the ones it could', async () => {
    const { httpClient } = server({
      'sync-collection': multistatus(
        event(`${CAL}1.ics`, ical('VEVENT', 'UID:a', 'SUMMARY:Lunch')),
        event(`${CAL}2.ics`, ical('VEVENT', 'SUMMARY:Dentist')),
        token('t1'),
      ),
    });
    const listed = await calendars(httpClient).listSince(home);
    expect(listed.items.map((i) => i.item.uid)).toEqual(['a']);
    expect(listed.unreadable).toBe(1);
    expect(listed.unreadableItems).toEqual([
      { ref: `${CAL}2.ics`, name: 'Dentist', error: expect.objectContaining({ message: expect.stringContaining('no UID') }) },
    ]);
  });

  it('is told by the data type it belongs to, and by no other', async () => {
    // One collection can hold events and tasks, and each source reads its own.
    const body = multistatus(event(`${CAL}t.ics`, ical('VTODO', 'SUMMARY:Pay the invoice')), token('t1'));
    const asCalendar = await calendars(server({ 'sync-collection': body }).httpClient).listSince(home);
    expect(asCalendar).toMatchObject({ items: [] });
    expect(asCalendar.unreadable).toBeUndefined();
    expect(asCalendar.unreadableItems).toBeUndefined();
    const asTasks = await calendars(server({ 'sync-collection': body }).httpClient, 'VTODO').listSince(home);
    expect(asTasks.unreadableItems).toEqual([expect.objectContaining({ ref: `${CAL}t.ics`, name: 'Pay the invoice' })]);
  });

  it('is one the whole listing names without its data, too', async () => {
    const whole = multistatus(
      event(`${CAL}1.ics`, ical('VEVENT', 'UID:a', 'SUMMARY:Lunch')),
      having(`${CAL}2.ics`, ''),
      having(CAL, ''),
    );
    const { httpClient } = server({ 'calendar-query': whole });
    for (const listed of [
      await calendars(httpClient).listSince(home),
      await calendars(httpClient).listSince(home, undefined, { since: new Date('2026-09-24T00:00:00Z') }),
    ]) {
      expect(listed.items).toHaveLength(1);
      expect(listed.unreadableItems?.map((i) => i.ref), 'and never the calendar itself').toEqual([`${CAL}2.ics`]);
      expect(statedFailureCategoryOf(listed.unreadableItems![0]!.error)).toBe('source_refused');
    }
  });
});

describe('a card the contact source cannot read', () => {
  it('is handed over with its href, its name and why', async () => {
    const { httpClient, asked } = server({
      'sync-collection': multistatus(
        contact(`${BOOK}1.vcf`, vcard('UID:a', 'FN:Anna')),
        contact(`${BOOK}2.vcf`, vcard('FN:Piet')),
        token('t1'),
      ),
    });
    const listed = await contacts(httpClient).listSince(friends);
    expect(listed.items.map((i) => i.item.uid)).toEqual(['a']);
    expect(listed.unreadable).toBe(1);
    expect(listed.unreadableItems).toEqual([
      { ref: `${BOOK}2.vcf`, name: 'Piet', error: expect.objectContaining({ message: expect.stringContaining('no UID') }) },
    ]);
    expect(asked, 'with its data in the first answer, nothing more is asked').toEqual(['sync-collection']);
  });
});

describe('cards named without their data', () => {
  const whole = multistatus(
    contact(`${BOOK}1.vcf`, vcard('UID:a', 'FN:Anna')),
    contact(`${BOOK}2.vcf`, vcard('UID:p', 'FN:Piet')),
  );

  it('are read from a listing of the whole address book, a removal beside them or not', async () => {
    const { httpClient, asked } = server({
      'sync-collection': multistatus(
        having(`${BOOK}1.vcf`, ''),
        having(`${BOOK}2.vcf`, ''),
        gone(`${BOOK}3.vcf`),
        token('t1'),
      ),
      'addressbook-query': whole,
    });
    const source = contacts(httpClient);
    const first = await source.listSince(friends);
    expect(first.items.map((i) => i.item.uid)).toEqual(['a', 'p']);
    expect(first.removed, 'the removal the server reported is kept').toEqual([`${BOOK}3.vcf`]);
    expect(first.unreadableItems).toBeUndefined();
    expect(asked).toEqual(['sync-collection', 'addressbook-query']);

    // And on a reading that sends the token, which is how a changed card arrives.
    const later = await source.listSince(friends, first.nextCursor);
    expect(later.items).toHaveLength(2);
  });

  it('are read even where an earlier version stored a token over them, once', async () => {
    // Nothing in the old answer names those cards any more, and nothing on any
    // screen drops a token, so without this they would never be copied.
    const { httpClient, asked } = server({
      'sync-collection': multistatus(gone(`${BOOK}3.vcf`), token('t2')),
      'addressbook-query': whole,
    });
    const source = contacts(httpClient);
    const first = await source.listSince(friends, { value: 'sync-token:t1' });
    expect(first.items).toHaveLength(2);
    expect(first.removed, 'and what the token is for is not lost').toEqual([`${BOOK}3.vcf`]);
    asked.length = 0;
    expect((await source.listSince(friends, first.nextCursor)).items).toEqual([]);
    expect(asked).toEqual(['sync-collection']);
  });

  it('are handed over as not read when that listing has no data for one either', async () => {
    const { httpClient } = server({
      'sync-collection': multistatus(having(`${BOOK}2.vcf`, ''), gone(`${BOOK}3.vcf`), token('t1')),
      'addressbook-query': multistatus(
        contact(`${BOOK}1.vcf`, vcard('UID:a', 'FN:Anna')),
        having(`${BOOK}2.vcf`, ''),
        // The address book itself and a collection in it, which are no cards.
        having(BOOK, ''),
        having(`${BOOK}archive/`, '<d:resourcetype><d:collection/></d:resourcetype>'),
      ),
    });
    const listed = await contacts(httpClient).listSince(friends);
    expect(listed.items).toHaveLength(1);
    expect(listed.unreadableItems?.map((i) => i.ref)).toEqual([`${BOOK}2.vcf`]);
    expect(statedFailureCategoryOf(listed.unreadableItems![0]!.error)).toBe('source_refused');
  });

  it('the address book named among its own cards sends nobody to list it whole', async () => {
    const { httpClient, asked } = server({
      'sync-collection': multistatus(contact(`${BOOK}1.vcf`, vcard('UID:a', 'FN:Anna')), having(BOOK, ''), token('t1')),
    });
    expect((await contacts(httpClient).listSince(friends)).items).toHaveLength(1);
    expect(asked).toEqual(['sync-collection']);
  });
});
