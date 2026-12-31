// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * COPIES THAT MISS A SPACE ARE WRITTEN AGAIN, AND NO OTHERS (0058 T15, 2026-12-31).
 *
 * Until then this source glued two words together where a program had cut a long line
 * right before a space (`a-line-cut-before-a-space.unit.test.ts`). The copies made that
 * way stay as they are: an event is copied again when it changes in the old account, and
 * these did not. A calendar that is asked what has changed since a token names none.
 *
 * So a token from before costs one whole listing, and an event that was read wrongly has
 * another version in it. Here a made-up server answers as Nextcloud does, and keeps what
 * it was asked. What a pass does with those versions is in core.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { isOnlyReadBetter, readBetter, type SyncCursor } from '@openmig/shared';
import { CalDAVSource } from './caldav-source.ts';
import type { HttpClient, HttpResponse } from './dav-http.types.ts';

const HOME = { path: '/dav/bas/home/', name: 'Home' };
const EVENTS: Readonly<Record<string, string>> = {
  // Cut before a space of the text itself, as three programs in four do sooner or later.
  long: 'DESCRIPTION:Neem je zwemspullen mee en een handdoek en je\r\n  goede humeur',
  tab: 'LOCATION:Kamerlingh Onneslaan\r\n\t 3',
  // Cut within a word, and not at all.
  within: 'DESCRIPTION:Neem je zwemspullen mee en een hand\r\n doek',
  short: 'SUMMARY:Lunch',
};

let asked: string[];
let changed: string[];
let gone: string[];
let refusesTheWhole: boolean;

const inXml = (text: string): string => text.replace(/\r/g, '&#13;');
const member = (uid: string): string =>
  `<d:response><d:href>${HOME.path}${uid}.ics</d:href><d:propstat><d:prop><d:getetag>"${uid}-1"</d:getetag><c:calendar-data>` +
  inXml(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', `UID:${uid}`, EVENTS[uid]!, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')) +
  '</c:calendar-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>';
const httpClient: HttpClient = {
  request: async ({ method, body }): Promise<HttpResponse> => {
    if (method !== 'REPORT') return { status: 404, headers: {}, body: '' };
    const token = /<[A-Za-z]:sync-token>([^<]*)</.exec(String(body))?.[1];
    const whole = String(body).includes('calendar-query');
    asked.push(whole ? 'the whole calendar' : `what changed since ${token || 'nothing'}`);
    if (whole && refusesTheWhole) return { status: 504, headers: {}, body: 'too slow' };
    const names = whole || !token ? Object.keys(EVENTS) : changed;
    const removed = whole || !token ? [] : gone;
    return {
      status: 207,
      headers: {},
      body:
        `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${names.map(member).join('')}` +
        removed.map((uid) => `<d:response><d:href>${HOME.path}${uid}.ics</d:href><d:status>HTTP/1.1 404 Not Found</d:status></d:response>`).join('') +
        `${whole ? '' : '<d:sync-token>t2</d:sync-token>'}</d:multistatus>`,
    };
  },
};
const listed = async (cursor?: string) => {
  const source = new CalDAVSource({ url: 'https://dav.example.org/', username: 'bas', password: 'pw' }, { httpClient });
  const result = await source.listSince(HOME, cursor === undefined ? undefined : ({ value: cursor } as SyncCursor));
  return { versions: Object.fromEntries(result.items.map(({ item }) => [item.uid, item.etag])), next: result.nextCursor.value, removed: result.removed ?? [] };
};
const AS_READ_NOW = { long: '"long-1";read/2', tab: '"tab-1";read/2', within: '"within-1"', short: '"short-1"' };

beforeEach(() => {
  asked = [];
  changed = [];
  gone = [];
  refusesTheWhole = false;
});

describe('a calendar that was read by the version before', () => {
  it('is listed whole once, with another version for each event that lost a space, and for no other', async () => {
    gone = ['tidied-away'];
    const first = await listed('sync-token:t1');
    expect(asked).toEqual(['what changed since t1', 'the whole calendar']);
    // What the token still says is kept: an event thrown away meanwhile, and where to go on from.
    expect(first).toEqual({ versions: AS_READ_NOW, next: 'sync-token/2:t2', removed: [`${HOME.path}tidied-away.ics`] });

    asked = [];
    changed = ['long'];
    expect((await listed(first.next)).versions).toEqual({ long: '"long-1";read/2' });
    expect(asked).toEqual(['what changed since t2']);
  });

  it('is listed whole also when something in it changed, which that listing names as well', async () => {
    changed = ['short'];
    expect((await listed('sync-token:t1')).versions).toEqual(AS_READ_NOW);
  });
});

describe('a server that does not give the whole calendar', () => {
  it('is copied from as before, and asked for it again the next time', async () => {
    refusesTheWhole = true;
    changed = ['short'];
    gone = ['tidied-away'];
    const first = await listed('sync-token:t1');
    expect(first).toEqual({ versions: { short: '"short-1"' }, next: 'sync-token:t2', removed: [`${HOME.path}tidied-away.ics`] });

    refusesTheWhole = false;
    changed = [];
    gone = [];
    expect(await listed(first.next)).toEqual({ versions: AS_READ_NOW, next: 'sync-token/2:t2', removed: [] });
  });
});

describe('a calendar that is read for the first time', () => {
  it('gives each event the version it keeps, so no later pass writes it again', async () => {
    const first = await listed();
    expect(first).toEqual({ versions: AS_READ_NOW, next: 'sync-token/2:t2', removed: [] });
    expect(asked).toEqual(['what changed since nothing']);
  });
});

describe('the version of an item that is read better', () => {
  it('is told from one that changed', () => {
    expect(isOnlyReadBetter('"1"', readBetter('"1"'))).toBe(true);
    for (const [was, is] of [['"1"', '"1"'], ['"1"', '"2"'], ['"1"', readBetter('"2"')], [readBetter('"1"'), '"1"'], [undefined, readBetter('"1"')], ['"1"', undefined]] as const) {
      expect(isOnlyReadBetter(was, is), `${was} ${is}`).toBe(false);
    }
  });
});
