// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LINE THAT IS CUT RIGHT BEFORE A SPACE (0058 T13, 2026-12-31).
 *
 * A calendar file holds no line of more than 75 bytes. A program cuts a longer one where
 * it is full, and puts one space before the rest (RFC 5545 §3.1). Where it cuts before a
 * space of the text itself, the next line begins with two. We took off both. So in a
 * long description about one word in six that came after a cut was glued to the one
 * before it: *tot morgen* arrived as *totmorgen*. Nothing said so. Google, iCloud and
 * Nextcloud's own calendar all cut their lines.
 *
 * The test at a real Nextcloud had a description of ten thousand characters, on one line.
 *
 * And the last line of a card lost half its end. A server writes a carriage return as
 * `&#13;` in its XML, with the line feed after it as it is, and the line feed was taken
 * for white space around the card.
 */

import { describe, expect, it } from 'vitest';
import { CalDAVSource } from './caldav-source.ts';
import { CarddavSource } from './carddav-source.ts';
import type { HttpClient, HttpResponse } from './dav-http.types.ts';

/** As a program writes a long line: at most 75 bytes, and one space or tab before the rest. */
function folded(line: string, sign: ' ' | '\t' = ' '): string {
  const rows: string[] = [];
  let row = '';
  for (const c of line) {
    if (Buffer.byteLength(row + c) > (rows.length === 0 ? 75 : 74)) {
      rows.push(row);
      row = '';
    }
    row += c;
  }
  return [...rows, row].join(`\r\n${sign}`);
}
/** As Nextcloud writes it in its answer. */
const inXml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');

const answering = (property: string, text: string): HttpClient => ({
  request: async ({ method }): Promise<HttpResponse> =>
    method !== 'REPORT'
      ? { status: 404, headers: {}, body: '' }
      : {
          status: 207,
          headers: {},
          body:
            '<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav" xmlns:card="urn:ietf:params:xml:ns:carddav">' +
            `<d:response><d:href>/dav/bas/1</d:href><d:propstat><d:prop><d:getetag>"1"</d:getetag>\n   <${property}>${inXml(text)}</${property}>\n  </d:prop>` +
            '<d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response><d:sync-token>t1</d:sync-token></d:multistatus>',
        },
});
const account = { url: 'https://dav.example.org/', username: 'bas', password: 'pw' };
const eventOf = async (text: string) =>
  (await new CalDAVSource(account, { httpClient: answering('cal:calendar-data', text) }).listSince({ path: '/dav/bas/', name: 'Home' })).items[0]!;
const cardOf = async (text: string) =>
  (await new CarddavSource(account, { httpClient: answering('card:address-data', text) }).listSince({ path: '/dav/bas/', name: 'Friends' })).items[0]!;

const WORDS = 'Neem je zwemspullen mee en een handdoek, want we gaan na de lunch nog even naar het strand als het weer het toelaat 🌊 en tot morgen dan';
/** The same words behind a few signs more each time, so that a cut falls at every place in them. */
const EVERY_CUT = Array.from({ length: 75 }, (_, more) => `${'.'.repeat(more)}${WORDS}`);

describe('a long line of an event', () => {
  const calendar = (line: string): string => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:a', line, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');

  it('keeps every space it has, wherever a program cut it', async () => {
    const cutBeforeASpace = EVERY_CUT.filter((text) => /\r\n {2}/.test(folded(`DESCRIPTION:${text}`)));
    expect(cutBeforeASpace.length, 'or this says nothing').toBeGreaterThan(5);
    for (const text of EVERY_CUT) {
      const line = `DESCRIPTION:${text}`;
      expect((await eventOf(calendar(folded(line)))).icalendar).toBe(calendar(line));
      expect((await eventOf(calendar(folded(line, '\t')))).icalendar).toBe(calendar(line));
    }
  });

  it('keeps them in its title too, by which the app names it', async () => {
    const title = EVERY_CUT.find((text) => folded(`SUMMARY:${text}`).includes('\r\n  '))!;
    expect((await eventOf(calendar(folded(`SUMMARY:${title}`)))).item.summary).toBe(title);
  });
});

describe('a card', () => {
  const card = (...lines: string[]): string => ['BEGIN:VCARD', 'VERSION:3.0', 'UID:a', 'FN:Anna', ...lines, 'END:VCARD', ''].join('\r\n');

  it('goes over as the server holds it, its last line end included', async () => {
    const text = card(folded(`NOTE:${WORDS}`));
    expect((await cardOf(text)).vcard).toBe(text);
    // And one without an end to its last line, or with bare line feeds, is not given one.
    expect((await cardOf(text.trimEnd())).vcard).toBe(text.trimEnd());
    expect((await cardOf(text.replaceAll('\r', ''))).vcard).toBe(text.replaceAll('\r', ''));
  });
});
