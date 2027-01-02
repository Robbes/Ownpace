// Copyright 2027 The Ownpace authors (Apache-2.0)
/**
 * FIVE FAILURES ARE FIVE IN A ROW (0125 T9).
 *
 * An item that fails five times is put before its owner, and is not tried any more until they answer. The five were counted over all
 * the time of a migration. So an appointment that failed once in some months, and was written each time a pass later, was put before its
 * owner at the fifth hiccup, and its change waited for the answer. A copy that is written ends the run now.
 *
 * A first version of this ended it for anybody. Two cards of the old account can be written to one row here: a contact that stands in
 * two of its address books, where the new account has one; two appointments under one number in a calendar at Microsoft. Of those the one that
 * was refused was sent on every pass, for ever, for the other one that went well ended its run each time. And it was on no list, for the
 * row said that it was copied. A second reading found that. So only the same item ends it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GraphCalendarSource } from '../../connectors/src/graph-calendar-source.ts';
import { fakeGraphCalendars, type FakeCalendar } from '../../connectors/src/__testing__/graph-calendar-fake.ts';
import type { HttpRequestOptions, HttpResponse } from '../../connectors/src/dav-http.types.ts';
import * as books from './__testing__/address-books.ts';
import * as calendars from './__testing__/calendars.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => void vi.restoreAllMocks());

/** Passes, until nothing is tried any more: how often something was refused, and what *Could not be copied* says then. */
async function passesUntilItRests(pass: () => Promise<{ readonly failed: number }>, list: () => Promise<ReadonlyArray<{ readonly attempts: number; readonly needsDecision: boolean }>>) {
  let refused = 0;
  for (let n = 0; n < 12; n += 1) refused += (await pass()).failed;
  return { refused, said: (await list()).map(({ attempts, needsDecision }) => `${attempts}${needsDecision ? ', for its owner' : ''}`) };
}

/** A new account with one address book, which refuses a card with that number on it. */
class Refuses extends books.OneBook {
  override request(options: HttpRequestOptions): Promise<HttpResponse> {
    const refused = options.method === 'PUT' && String(options.body).includes('TEL:refused');
    return refused ? Promise.resolve({ status: 415, headers: {}, body: 'not such a card' }) : super.request(options);
  }
}

describe.each(books.BOOK_KINDS)('a contact that stands in more than one address book: %s', (_kind, made) => {
  // (The first book decides, and a card in the next one is written only where the first was not.)
  it.each([[['Contacts', 'Work']], [['Contacts', 'Work', 'Club']]] as const)('in %j, and the card in the first is refused: five times, and then its owner hears of it', async (inBooks) => {
    const old = made();
    for (const book of inBooks) old.put(book, 'noor', '1');
    const m = books.migration(old, { account: new Refuses() });
    for (let n = 0; n < 2; n += 1) await m.pass();
    old.put('Contacts', 'noor', 'refused');
    expect(await passesUntilItRests(() => m.pass(), () => m.ledger.listFailures(books.TENANT, books.MAPPING, 'contact'))).toEqual({ refused: 5, said: ['5, for its owner'] });
  });
});

/** An account at Microsoft, where each appointment has an id of its own, whatever the number is that it came with. */
function atMicrosoft(): calendars.OldAccount {
  const all: FakeCalendar[] = ['Mine', 'Team', 'Club'].map((name) => ({ id: `id-${name}`, name, events: [] }));
  const token = { accessToken: 't', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 };
  const tokens = { getToken: async () => token, refresh: async () => token } as never;
  let n = 0;
  const put = (calendar: string, uid: string, subject = uid) =>
    void all.find(({ name }) => name === calendar)!.events.push({
      id: `event-${(n += 1)}`,
      iCalUId: uid,
      changeKey: `ck-${n}`,
      subject,
      body: { contentType: 'text', content: '' },
      start: { dateTime: '2026-12-01T10:00:00.0000000', timeZone: 'UTC' },
      end: { dateTime: '2026-12-01T11:00:00.0000000', timeZone: 'UTC' },
      isAllDay: false,
      isCancelled: false,
      type: 'singleInstance',
    } as never);
  return {
    namesRemovals: true,
    source: new GraphCalendarSource(tokens, 'example.onmicrosoft.com', {}, { httpClient: fakeGraphCalendars(all).client }),
    pathOf: (calendar) => `/calendars/id-${calendar}`,
    put,
    change: put,
    remove: () => undefined,
  };
}

/** A migration of appointments, whose new account refuses one that is called so. */
function appointments(old: calendars.OldAccount, refuses: { now: boolean } = { now: true }) {
  const m = calendars.migration(old);
  const upsert = m.target.upsertCalendarEvent.bind(m.target);
  m.target.upsertCalendarEvent = (calendar, raw, options) =>
    refuses.now && raw.icalendar.includes('SUMMARY:refused') ? Promise.reject(new Error('PUT failed with status 415')) : upsert(calendar, raw, options);
  return m;
}
const listed = (m: ReturnType<typeof appointments>) => m.ledger.listFailures(calendars.TENANT, calendars.MAPPING, 'calendar');

it('two appointments under one number, at Microsoft, of which one is refused: five times, and then its owner hears of it', async () => {
  const old = atMicrosoft();
  old.put('Mine', 'meeting', 'fine');
  const m = appointments(old);
  for (let n = 0; n < 2; n += 1) await m.pass();
  old.put('Mine', 'meeting', 'refused');
  const { refused, said } = await passesUntilItRests(() => m.pass(), () => listed(m));
  expect(refused).toBeLessThanOrEqual(5);
  expect(said).toEqual(['5, for its owner']);
});

it.each(calendars.KINDS)('an appointment that fails now and then, and is written after that, never comes before its owner: %s', async (_kind, made) => {
  const old = made();
  const refuses = { now: false };
  old.put('Mine', 'meeting', 'fine');
  const m = appointments(old, refuses);
  await m.pass();
  for (const month of ['May', 'June', 'July']) {
    refuses.now = true;
    old.change('Mine', 'meeting', `refused in ${month}`);
    for (let n = 0; n < 3; n += 1) await m.pass();
    expect(await listed(m), month).toMatchObject([{ attempts: 3, needsDecision: false }]);
    refuses.now = false;
    await m.pass();
    expect(await listed(m), month).toEqual([]);
  }
  // Five in a row are five.
  refuses.now = true;
  old.change('Mine', 'meeting', 'refused for good');
  expect(await passesUntilItRests(() => m.pass(), () => listed(m))).toEqual({ refused: 5, said: ['5, for its owner'] });
});
