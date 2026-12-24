// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CALENDAR SHARED AT NEXTCLOUD (workplan 0171 T7), asked of a stand-in that
 * is as strict as the real one (`nextcloud-calendars-fake.ts`).
 *
 * Nextcloud answers 200 to a share it did not make: a person it does not know,
 * or may not share with, is passed over in silence. So what is held here is
 * that a share is believed only when the calendar's own list has the person,
 * with the access they had; that a share which is there already is never
 * touched, whoever made it; and that nobody is guessed between.
 */

import { describe, expect, it } from 'vitest';
import type { HttpClient, HttpResponse } from './dav-http.types.ts';
import { shareNextcloudCalendar } from './nextcloud-calendar-share.ts';
import { FAKE_CLOUD, FakeNextcloudCalendars, calendarOf, type FakeAccount } from './__testing__/nextcloud-calendars-fake.ts';

const BEA: FakeAccount = { name: 'bea', email: 'bea@example.org' };
const ANNA: FakeAccount = { name: 'anna', email: 'anna@example.org' };
const CAS: FakeAccount = { name: 'cas de b', email: 'cas@example.org' };
/** A Nextcloud since 35, and one before it, which takes a mail address for the account's name. */
const EITHER = [{}, { before35: true }] as const;

/** One press: Bea's family calendar at that server, shared with somebody. */
function press(
  cloud: HttpClient & { readonly password?: string },
  shareWith: string,
  access: 'read' | 'write' = 'read',
  over: { readonly url?: string; readonly calendar?: string; readonly password?: string } = {},
) {
  return shareNextcloudCalendar(
    {
      url: over.url ?? `${FAKE_CLOUD}/remote.php/dav`,
      username: 'bea',
      password: over.password ?? cloud.password ?? 'pw',
      httpClient: cloud,
    },
    { calendar: over.calendar ?? '/calendars/bea/family/', shareWith, access },
  );
}
const why = (outcome: Awaited<ReturnType<typeof press>>) =>
  outcome.ok ? 'shared' : outcome.said.kind === 'calendar' ? outcome.said.why : outcome.said.kind;

describe('the person is in the calendar’s list afterwards, with the access they had', () => {
  it('an account by its name: read-only, or with write access', async () => {
    for (const [access, there] of [['read', 'read'], ['write', 'read-write']] as const) {
      const family = calendarOf('bea', 'family');
      const cloud = new FakeNextcloudCalendars([BEA, ANNA], [family]);
      expect(await press(cloud, 'anna', access)).toEqual({ ok: true });
      expect([...family.shares]).toEqual([['users/anna', there]]);
      expect(cloud.shared).toHaveLength(1);
      expect(cloud.shared[0]!.url).toBe(`${FAKE_CLOUD}/remote.php/dav/calendars/bea/family/`);
      // As Nextcloud's own calendar library sends it, to the letter.
      expect(cloud.shared[0]!.headers).toMatchObject({ 'Content-Type': 'application/xml; charset=utf-8' });
      expect(cloud.shared[0]!.body).toBe(
        '<?xml version="1.0" encoding="utf-8"?>\n<O:share xmlns:D="DAV:" xmlns:O="http://owncloud.org/ns"><O:set>' +
          `<D:href>principal:principals/users/anna</D:href>${access === 'write' ? '<O:read-write/>' : ''}</O:set></O:share>`,
      );
    }
  });

  it('a name with capitals, spaces or an address for a name is found as Nextcloud finds it', async () => {
    const family = calendarOf('bea', 'family');
    const cloud = new FakeNextcloudCalendars([BEA, ANNA, CAS, { name: 'dora@example.org' }], [family]);
    for (const name of ['Anna', 'cas de b', 'dora@example.org']) expect(await press(cloud, name), name).toEqual({ ok: true });
    expect([...family.shares.keys()]).toEqual(['users/anna', 'users/cas de b', 'users/dora@example.org']);
  });

  it('an address, by the one account that has it', async () => {
    for (const version of EITHER) {
      const family = calendarOf('bea', 'family');
      const cloud = new FakeNextcloudCalendars([BEA, ANNA, CAS], [family], version);
      expect(await press(cloud, 'Cas@Example.org', 'write'), JSON.stringify(version)).toEqual({ ok: true });
      expect([...family.shares]).toEqual([['users/cas de b', 'read-write']]);
      // The server is given the account's name, and not the address it was found by.
      expect(cloud.shared.map(({ body }) => /principals\/users\/([^<]*)</.exec(String(body))?.[1])).toEqual(['cas%20de%20b']);
    }
  });

  it('an address that is a part of somebody else’s too: only the account whose whole address it is', async () => {
    const family = calendarOf('bea', 'family');
    const cloud = new FakeNextcloudCalendars([BEA, { name: 'joanna', email: 'joanna@example.org' }, ANNA], [family]);
    expect(await press(cloud, 'anna@example.org')).toEqual({ ok: true });
    expect([...family.shares.keys()]).toEqual(['users/anna']);
  });

  it('wherever the connection’s address ends', async () => {
    for (const [url, calendar] of [
      [`${FAKE_CLOUD}/remote.php/dav/`, '/calendars/bea/family/'],
      [`${FAKE_CLOUD}/remote.php/dav`, 'calendars/bea/family'],
      [`${FAKE_CLOUD}/`, '/remote.php/dav/calendars/bea/family/'],
    ] as const) {
      const cloud = new FakeNextcloudCalendars([BEA, ANNA], [calendarOf('bea', 'family')]);
      expect(await press(cloud, 'anna', 'read', { url, calendar }), url).toEqual({ ok: true });
    }
  });
});

describe('an answer of 200 is not a share', () => {
  it('somebody the server passed over in silence is not called shared', async () => {
    const family = calendarOf('bea', 'family');
    const cloud = new FakeNextcloudCalendars([BEA, { ...ANNA, notToShareWith: true }], [family]);
    expect(why(await press(cloud, 'anna'))).toBe('calendarPassedOver');
    expect(cloud.shared).toHaveLength(1);
    expect(family.shares.size).toBe(0);
  });

  it('a list that cannot be read back afterwards is said as that', async () => {
    const cloud = new FakeNextcloudCalendars([BEA, ANNA], [calendarOf('bea', 'family')]);
    const flaky: HttpClient & { password: string } = {
      password: cloud.password,
      request: async (o) =>
        cloud.shared.length > 0 && o.method === 'PROPFIND' ? { status: 503, headers: {}, body: '' } : cloud.request(o),
    };
    expect(why(await press(flaky, 'anna'))).toBe('calendarNotConfirmed');
  });

  it('a line that broke once the share was asked for is said as that, and not as a server that was never reached', async () => {
    for (const breaks of ['POST', 'PROPFIND']) {
      const cloud = new FakeNextcloudCalendars([BEA, ANNA], [calendarOf('bea', 'family')]);
      const broken: HttpClient & { password: string } = {
        password: cloud.password,
        request: async (o) => {
          if (o.method === breaks && (breaks === 'POST' || cloud.shared.length > 0)) {
            throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } });
          }
          return cloud.request(o);
        },
      };
      expect(why(await press(broken, 'anna')), breaks).toBe('calendarNotConfirmed');
    }
  });
});

describe('nothing is asked for that a person has to decide first', () => {
  it('nobody by that name or address, or more than one: no share, and nobody is guessed', async () => {
    const twins = [{ name: 'eva', email: 'home@example.org' }, { name: 'finn', email: 'home@example.org' }];
    for (const version of EITHER) {
      const cloud = new FakeNextcloudCalendars([BEA, ANNA, ...twins], [calendarOf('bea', 'family')], version);
      expect(why(await press(cloud, 'gina'))).toBe('calendarNoAccount');
      // A name is no address, so no address is searched for.
      expect(cloud.requests.filter(({ method }) => method === 'REPORT')).toEqual([]);
      expect(why(await press(cloud, 'gina@example.org'))).toBe('calendarNoAccount');
      // Part of an address is nobody's.
      expect(why(await press(cloud, 'nna@example.org'))).toBe('calendarNoAccount');
      // A Nextcloud before 35 would take the first of them.
      expect(why(await press(cloud, 'home@example.org')), JSON.stringify(version)).toBe('calendarSeveralAccounts');
      expect(why(await press(cloud, 'bea@example.org')), JSON.stringify(version)).toBe('calendarWithItself');
      expect(cloud.shared).toEqual([]);
    }
  });

  it('shared with them already: left as it is, whatever the access', async () => {
    for (const [there, asked, said] of [
      ['read', 'read', 'calendarSharedAlready'],
      ['read-write', 'write', 'calendarSharedAlready'],
      ['read', 'write', 'calendarSharedToRead'],
      ['read-write', 'read', 'calendarSharedToWrite'],
    ] as const) {
      const family = calendarOf('bea', 'family', { 'users/anna': there });
      for (const version of EITHER) {
        const cloud = new FakeNextcloudCalendars([BEA, ANNA], [family], version);
        for (const name of ['Anna', 'anna@example.org']) {
          expect(why(await press(cloud, name, asked)), `${there} ${asked} ${name} ${JSON.stringify(version)}`).toBe(said);
        }
        expect(cloud.shared).toEqual([]);
        expect([...family.shares]).toEqual([['users/anna', there]]);
      }
    }
  });

  it('a group of the same name is not the person', async () => {
    const family = calendarOf('bea', 'family', { 'groups/anna': 'read-write' });
    const cloud = new FakeNextcloudCalendars([BEA, ANNA], [family]);
    expect(await press(cloud, 'anna')).toEqual({ ok: true });
    expect(family.shares.get('users/anna')).toBe('read');
  });

  it('a calendar that is gone, or in the bin, is not shared', async () => {
    const binned = { ...calendarOf('bea', 'family'), inTheBin: true };
    for (const calendars of [[], [binned]]) {
      const cloud = new FakeNextcloudCalendars([BEA, ANNA], calendars);
      expect(why(await press(cloud, 'anna'))).toBe('calendarGone');
      expect(cloud.shared).toEqual([]);
    }
  });

  it('a calendar server that keeps no such list is not asked to share', async () => {
    const cloud = new FakeNextcloudCalendars([BEA, ANNA], [calendarOf('bea', 'family')], { keepsNoList: true });
    expect(why(await press(cloud, 'anna'))).toBe('calendarListNotSaid');
    expect(cloud.shared).toEqual([]);
  });
});

describe('the sign-in goes to this server alone', () => {
  it('whatever host its answer names for its accounts', async () => {
    const principal = '/remote.php/dav/principals/users/bea/';
    for (const [named, came] of [
      [`https://elsewhere.example${principal}`, 'shared'],
      [`//elsewhere.example${principal}`, 'shared'],
      [`${FAKE_CLOUD}//elsewhere.example/principals/users/bea/`, 'calendarNoAccount'],
    ] as const) {
      const cloud = new FakeNextcloudCalendars([BEA, ANNA], [calendarOf('bea', 'family')]);
      const asked = new Set<string>();
      const client: HttpClient & { password: string } = {
        password: cloud.password,
        request: async (o) => {
          asked.add(new URL(o.url).origin);
          const answer = await cloud.request(o);
          return { ...answer, body: answer.body.replaceAll(`<d:href>${principal}`, `<d:href>${named}`) };
        },
      };
      expect(why(await press(client, 'anna')), named).toBe(came);
      expect([...asked], named).toEqual([FAKE_CLOUD]);
    }
  });
});

describe('a server that refuses, or does not answer', () => {
  const answering = (status: number, to = /./) => {
    const cloud = new FakeNextcloudCalendars([BEA, ANNA], [calendarOf('bea', 'family')]);
    const client: HttpClient & { password: string } = {
      password: cloud.password,
      request: async (o): Promise<HttpResponse> =>
        to.test(o.method) ? { status, headers: {}, body: '<html>Bea’s family calendar</html>' } : cloud.request(o),
    };
    return client;
  };

  it('is said as what it was: the sign-in, its own error, or its refusal of this share', async () => {
    const cloud = new FakeNextcloudCalendars([BEA, ANNA], [calendarOf('bea', 'family')]);
    expect(await press(cloud, 'anna', 'read', { password: 'wrong' })).toMatchObject({ ok: false, said: { kind: 'answered', status: 401 } });
    expect(await press(answering(503), 'anna')).toMatchObject({ ok: false, said: { kind: 'answered', status: 503 } });
    expect(await press(answering(403, /POST/), 'anna')).toMatchObject({
      ok: false,
      said: { kind: 'calendar', why: 'calendarRefused', status: 403 },
    });
    const down: HttpClient = {
      request: async () => {
        throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
      },
    };
    expect(why(await press(down, 'anna'))).toBe('unreachable');
  });

  it('is no answer about the person: looked for by name or by address, nobody is called unknown for it', async () => {
    for (const status of [401, 429, 503]) {
      for (const question of ['PROPFIND', 'REPORT']) {
        const cloud = new FakeNextcloudCalendars([BEA, ANNA], [calendarOf('bea', 'family')]);
        const outcome = await press(
          {
            password: cloud.password,
            request: async (o) =>
              o.method === question && !o.url.includes('/calendars/') ? { status, headers: {}, body: '' } : cloud.request(o),
          },
          'anna@example.org',
        );
        expect(outcome, `${question} ${status}`).toMatchObject({ ok: false, said: { kind: 'answered', status, ocs: false } });
        expect(cloud.shared).toEqual([]);
      }
    }
  });

  it('and what is kept for the log names nobody and no calendar', async () => {
    const outcomes = [
      await press(answering(503), 'anna@example.org'),
      await press(answering(403, /POST/), 'anna@example.org'),
      await press(answering(404), 'anna@example.org'),
      await press(new FakeNextcloudCalendars([BEA], [calendarOf('bea', 'family')]), 'anna@example.org'),
      await press(new FakeNextcloudCalendars([BEA], [calendarOf('bea', 'family')]), 'anna'),
      await press(new FakeNextcloudCalendars([BEA, ANNA], []), 'anna'),
      await press(new FakeNextcloudCalendars([BEA, { ...ANNA, notToShareWith: true }], [calendarOf('bea', 'family')]), 'anna'),
      await press(new FakeNextcloudCalendars([BEA, ANNA], [calendarOf('bea', 'family', { 'users/anna': 'read' })]), 'anna'),
    ];
    for (const outcome of outcomes) {
      expect(outcome.ok).toBe(false);
      if (!outcome.ok) expect(outcome.reason).not.toMatch(/anna|bea|family|example/i);
    }
  });
});
