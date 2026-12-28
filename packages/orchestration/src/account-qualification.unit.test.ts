// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The probe-qualified record (0106 T0) — what must hold: yes needs an
 * answer, NO also needs an answer (a refusal is never a no), everything
 * else is unknown WITH WORDS, and the scheduling verdict rides only a
 * calendar face that actually answered.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { RemoteRefusal } from '@openmig/shared';
import {
  isDropboxKind,
  isQualifiableKind,
  qualifyDropbox,
  qualifyAccount,
  qualifyGoogleGrant,
  qualificationReportLines,
  volumeSentence,
} from './account-qualification.ts';

const CREDS = { username: 'probe', password: 'pw' };
const DAV_CONFIG = { url: 'https://dav.example.net/dav/' };

/** One entry that is at once a calendar and an address book, carrying every
 *  home set a discovery hop could ask for — the all-purpose multistatus. */
const MULTISTATUS = `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav" xmlns:cal="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>/dav/things/probe/x/</d:href>
    <d:propstat>
      <d:prop>
        <d:current-user-principal><d:href>/dav/principals/probe/</d:href></d:current-user-principal>
        <card:addressbook-home-set><d:href>/dav/addressbooks/probe/</d:href></card:addressbook-home-set>
        <cal:calendar-home-set><d:href>/dav/calendars/probe/</d:href></cal:calendar-home-set>
        <d:resourcetype><d:collection/><card:addressbook/><cal:calendar/></d:resourcetype>
        <d:displayname>x</d:displayname>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`;

type FetchInit = { method?: string; body?: string };

const davAnsweringFetch = (options?: { refuseCalendarFace?: boolean }) =>
  vi.fn(async (url: string, init?: FetchInit) => {
    if (init?.method === 'OPTIONS') {
      return new Response('', {
        status: 200,
        headers: { DAV: '1, 2, calendar-access, calendar-auto-schedule' },
      });
    }
    const asksCalendar =
      String(init?.body ?? '').includes('calendar-home-set') || url.includes('/calendars');
    if (options?.refuseCalendarFace && asksCalendar) {
      return new Response('unauthorized', { status: 401 });
    }
    return new Response(MULTISTATUS, {
      status: 207,
      headers: { 'content-type': 'application/xml; charset=utf-8' },
    });
  });

describe('the DAV family: three faces from one credential', () => {
  it('an account that answers everywhere is yes/yes/yes, mail unmeasured with words, scheduling folded in', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch());
    try {
      const q = await qualifyAccount('caldav', DAV_CONFIG, CREDS);
      expect(q?.domains.calendar.answer).toBe('yes');
      expect(q?.domains.contact.answer).toBe('yes');
      expect(q?.domains.file.answer).toBe('yes');
      // The count rides as DATA beside the sentence (2026-09-02), in the unit
      // a screen words — the one multistatus entry is a calendar and an
      // address book at once.
      expect(q?.domains.calendar).toMatchObject({ count: 1, unit: 'calendar' });
      expect(q?.domains.contact).toMatchObject({ count: 1, unit: 'addressBook' });
      // Not askable is UNKNOWN with the remedy, never a quiet no.
      expect(q?.domains.mail.answer).toBe('unknown');
      expect(q?.domains.mail.detail).toContain('no mail server address');
      // The 0105 verdict rides the calendar face it belongs to.
      expect(q?.scheduling?.capability).toBe('auto-schedule');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('kind soverin is DAV-shaped here: the two faces it has from the one app-password (0106 T4a)', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch());
    try {
      const q = await qualifyAccount('soverin', DAV_CONFIG, CREDS);
      expect(q?.domains.calendar.answer).toBe('yes');
      expect(q?.domains.contact.answer).toBe('yes');
      // The third DAV face is NOT one of this account's — see the describe
      // below. It used to read `yes` here, and on the owner's screen.
      expect(q?.domains.file.answer).toBe('no');
      // No stored mail server: unmeasured, with the remedy ON the sentence.
      expect(q?.domains.mail.answer).toBe('unknown');
      expect(q?.domains.mail.detail).toContain('mailHost');
      expect(q?.scheduling?.capability).toBe('auto-schedule');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a soverin account that NAMES its mail server gets the mail face measured too (0106 T4b)', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch());
    const asked: Array<Record<string, unknown>> = [];
    try {
      const q = await qualifyAccount(
        'soverin',
        { ...DAV_CONFIG, mailHost: 'imap.example.net', mailPort: 993 },
        CREDS,
        {
          imapListable: (cfg) => {
            asked.push(cfg);
            return { listFolders: async () => ['INBOX', 'Sent'] };
          },
        },
      );
      expect(q?.domains.mail).toMatchObject({ answer: 'yes', detail: '2 folders visible.' });
      // The face was asked at the STORED mail host, not the DAV endpoint.
      expect(asked[0]?.host).toBe('imap.example.net');
      // The DAV faces are unchanged beside it.
      expect(q?.domains.calendar.answer).toBe('yes');
      expect(q?.domains.contact.answer).toBe('yes');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a refused mail listing on a soverin account stays UNKNOWN — never a no', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch());
    try {
      const q = await qualifyAccount(
        'soverin',
        { ...DAV_CONFIG, mailHost: 'imap.example.net' },
        CREDS,
        {
          imapListable: () => ({
            listFolders: async () => {
              throw new Error('LOGIN failed');
            },
          }),
        },
      );
      expect(q?.domains.mail.answer).toBe('unknown');
      expect(q?.domains.mail.detail).toContain('LOGIN failed');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a per-protocol app-password shows as UNKNOWN on the refused face — never as no (the Soverin scenario)', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch({ refuseCalendarFace: true }));
    try {
      const q = await qualifyAccount('webdav', DAV_CONFIG, CREDS);
      // The refused face: a 401 may be scoping, not absence.
      expect(q?.domains.calendar.answer).toBe('unknown');
      expect(q?.domains.calendar.detail).toContain('Not measured');
      // The other faces still answered.
      expect(q?.domains.contact.answer).toBe('yes');
      expect(q?.domains.file.answer).toBe('yes');
      // No verdict about a calendar nobody reached.
      expect(q?.scheduling).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('each face is asked where that face lives (owner 2026-09-03: "Files ✓ 5 folders")', () => {
  // A Soverin account has no file store, and the screen said it had five
  // folders in one. Two independent causes, one per half of this block:
  // nobody asked whether the account HAS that face, and the probe that ran
  // anyway was pointed at the DAV root, where an account's principal,
  // calendar and address-book collections live — service collections read as
  // content, the same defect shape as `[Gmail]` counted as a mail folder.

  it('a soverin account has no file store, so the face is ANSWERED, not read off whatever the root exposes', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch());
    try {
      const q = await qualifyAccount('soverin', DAV_CONFIG, CREDS);
      // A MEASURED no: the product states what this account carries, so the
      // answer is known (0106 T3a) and constrains the tick, exactly as the
      // domain step already refuses `file` for a soverin connection.
      expect(q?.domains.file.answer).toBe('no');
      // The personal server answered and listed its collections, so this is a
      // personal mailbox, and its file face says why (workplan 0175 §6).
      expect(q?.domains.file.detail).toBe(
        'A personal Soverin mailbox has no file storage; a Soverin Suite licence adds it.',
      );
      // Nothing was counted, because nothing was read: a count beside a no
      // would be the old sentence wearing a new answer.
      expect(q?.domains.file.count).toBeUndefined();
      expect(q?.domains.file.unit).toBeUndefined();
      // The faces it does have are untouched by the gate — tasks among them
      // since 0113 T5, measured through the same DAV endpoint as calendars
      // with `component: 'VTODO'`, and counted in their own unit so "5
      // calendars" never absorbs somebody's to-do lists.
      expect(q?.domains.calendar.answer).toBe('yes');
      expect(q?.domains.contact.answer).toBe('yes');
      expect(q?.domains.task.answer).toBe('yes');
      expect(q?.domains.task.unit).toBe('taskList');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a soverin Test records which kind answered: personal, with the root and the principal the server gave (0175 T2)', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch());
    try {
      const q = await qualifyAccount('soverin', DAV_CONFIG, CREDS);
      expect(q?.soverin).toMatchObject({
        kind: 'personal',
        davRoot: DAV_CONFIG.url,
        principal: '/dav/principals/probe/',
      });
      expect(Date.parse(q?.soverin?.measuredAt ?? '')).not.toBeNaN();
      expect(q?.soverin?.reason).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a soverin Test the personal server refuses is unknown, with the refusal verbatim, and its file face stays the plain no', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('unauthorized', { status: 401, statusText: 'Unauthorized' })),
    );
    try {
      const q = await qualifyAccount('soverin', DAV_CONFIG, CREDS);
      expect(q?.soverin?.kind).toBe('unknown');
      expect(q?.soverin?.reason).toBe("Soverin's personal server refused this mailbox's login: 401 Unauthorized");
      expect(q?.soverin?.davRoot).toBeUndefined();
      // Nothing says this is a personal mailbox, so nothing says a Suite licence would add files to it.
      expect(q?.domains.file.detail).toBe(
        'A Soverin account carries email, calendar, contact and task; a file store is not a ' +
          'face of this connection.',
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('only a soverin Test records a kind of Soverin mailbox', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch());
    try {
      for (const kind of ['caldav', 'nextcloud', 'cirrux', 'infomaniak']) {
        const q = await qualifyAccount(kind, { ...DAV_CONFIG, mailHost: 'imap.example.net' }, CREDS, {
          imapListable: () => ({ listFolders: async () => [] }),
        });
        expect(q && 'soverin' in q, kind).toBe(false);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a cirrux account measures its four faces, and answers Files with why Drive is not there yet (0160)', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch());
    const asked: Array<Record<string, unknown>> = [];
    try {
      const q = await qualifyAccount(
        'cirrux',
        { ...DAV_CONFIG, mailHost: 'imap.cirrux.co', mailPort: 993 },
        CREDS,
        {
          imapListable: (cfg) => {
            asked.push(cfg);
            return { listFolders: async () => ['INBOX'] };
          },
        },
      );
      expect(q?.domains.calendar.answer).toBe('yes');
      expect(q?.domains.contact.answer).toBe('yes');
      expect(q?.domains.task.answer).toBe('yes');
      expect(q?.domains.mail.answer).toBe('yes');
      // Mail was asked at the IMAP host the row stores, never at the DAV root.
      expect(asked[0]?.host).toBe('imap.cirrux.co');
      // A measured no with the reason a person who HAS a Cirrux Drive needs,
      // never the generic "not a face of this connection": here, that this
      // deployment has no Cirrux client (0160 T5; the rest of the face's
      // answers are `a-drive-face-a-sign-in-adds.unit.test.ts`).
      expect(q?.domains.file).toMatchObject({ answer: 'no', reason: 'structural' });
      expect(q?.domains.file.detail).toContain('no Cirrux client on this deployment');
      expect(q?.domains.file.detail).not.toContain('is not a face of this connection');
      expect(q?.domains.file.count).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a cirrux account saved without its mail server says which field is missing', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch());
    try {
      const q = await qualifyAccount('cirrux', DAV_CONFIG, CREDS);
      expect(q?.domains.mail).toMatchObject({ answer: 'unknown', reason: 'incomplete' });
      expect(q?.domains.mail.detail).toContain('mailHost');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a calendar and a task list are counted apart — the component decides, not the collection', async () => {
    // THE T5 ASSERTION, and the one the owner's own account motivated: two
    // collections under one calendar home set, one declaring VEVENT and the
    // other VTODO. Before this, both faces were one face and both were called
    // "calendars" — "5 calendars visible" on an account with four calendars
    // and a to-do list.
    //
    // Same endpoint, same credential, one PROPFIND property apart (RFC 4791
    // §5.2.3): the CalDAV source is built twice, with `component: 'VEVENT'`
    // and `component: 'VTODO'`, and each lists only what carries its own.
    //
    // TWO calendars and ONE task list, deliberately. With one of each, a task
    // face that quietly read VEVENT would still answer "1" and the test would
    // pass on a coincidence — which is what the first draft of it did.
    const twoCollections = `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>/dav/calendars/probe/work/</d:href>
    <d:propstat>
      <d:prop>
        <d:resourcetype><d:collection/><cal:calendar/></d:resourcetype>
        <d:displayname>Work</d:displayname>
        <cal:supported-calendar-component-set><cal:comp name="VEVENT"/></cal:supported-calendar-component-set>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
  <d:response>
    <d:href>/dav/calendars/probe/family/</d:href>
    <d:propstat>
      <d:prop>
        <d:resourcetype><d:collection/><cal:calendar/></d:resourcetype>
        <d:displayname>Family</d:displayname>
        <cal:supported-calendar-component-set><cal:comp name="VEVENT"/></cal:supported-calendar-component-set>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
  <d:response>
    <d:href>/dav/calendars/probe/todo/</d:href>
    <d:propstat>
      <d:prop>
        <d:resourcetype><d:collection/><cal:calendar/></d:resourcetype>
        <d:displayname>Tasks</d:displayname>
        <cal:supported-calendar-component-set><cal:comp name="VTODO"/></cal:supported-calendar-component-set>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: FetchInit) => {
        if (init?.method === 'OPTIONS') {
          return new Response('', { status: 200, headers: { DAV: '1, 2, calendar-access' } });
        }
        // The collection listing is the PROPFIND that asks for the component
        // set; every other hop is home-set discovery.
        const body = String(init?.body ?? '');
        return new Response(
          body.includes('supported-calendar-component-set') ? twoCollections : MULTISTATUS,
          { status: 207, headers: { 'content-type': 'application/xml; charset=utf-8' } },
        );
      }),
    );
    try {
      const q = await qualifyAccount('caldav', DAV_CONFIG, CREDS);
      // One each, and each in its OWN unit — the unit is what makes the count
      // true when a screen words it.
      expect(q?.domains.calendar).toMatchObject({ answer: 'yes', count: 2, unit: 'calendar' });
      expect(q?.domains.task).toMatchObject({ answer: 'yes', count: 1, unit: 'taskList' });
      // Said in words, too: nobody reads "1 calendar" about a to-do list.
      expect(q?.domains.calendar.detail).toBe('2 calendars visible.');
      expect(q?.domains.task.detail).toBe('1 task list visible.');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('an undeclared component set is a yes for BOTH faces — absence is not evidence of absence', async () => {
    // RFC 4791 §5.2.3: a collection that declares no
    // `supported-calendar-component-set` MAY contain any component type. So
    // the all-purpose fixture — which declares none — is honestly counted
    // once as a calendar and once as a task list, rather than hidden from one
    // of them on a guess (0105's never-guess rule, pointed the other way).
    vi.stubGlobal('fetch', davAnsweringFetch());
    try {
      const q = await qualifyAccount('caldav', DAV_CONFIG, CREDS);
      expect(q?.domains.calendar.answer).toBe('yes');
      expect(q?.domains.task.answer).toBe('yes');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('the report line a person reads says Files ✗ with that sentence, never a folder count', () => {
    const lines = qualificationReportLines({
      domains: {
        mail: { answer: 'unknown', detail: 'x' },
        calendar: { answer: 'yes', detail: '1 calendar visible.' },
        contact: { answer: 'yes', detail: '1 address book visible.' },
        task: { answer: 'yes', detail: '1 task list visible.' },
        file: {
          answer: 'no',
          detail:
            'A Soverin account carries email, calendar, contact and task; a file store is not a ' +
            'face of this connection.',
        },
      },
    });
    expect(lines).toContain(
      'Files ✗: A Soverin account carries email, calendar, contact and task; a file store is not a ' +
        'face of this connection.',
    );
    // And tasks are a line of their own on that report, between the calendars
    // they are not and the contacts they never were (0113 T5).
    expect(lines).toContain('Tasks ✓: 1 task list visible.');
  });

  it('a nextcloud connection is measured where its files are — files/{username}/, not the DAV root', async () => {
    const fetchMock = davAnsweringFetch();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const q = await qualifyAccount('nextcloud', DAV_CONFIG, CREDS);
      // The SAME resolution the run path uses (`fileEndpointFromCreds`), so a
      // qualification cannot describe a different store than the one a pass
      // would copy.
      expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(
        'https://dav.example.net/dav/files/probe/',
      );
      expect(q?.domains.file.answer).toBe('yes');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a stored fileBaseUrl wins — the escape hatch a non-Nextcloud WebDAV backend needs', async () => {
    const fetchMock = davAnsweringFetch();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const q = await qualifyAccount(
        'nextcloud',
        { ...DAV_CONFIG, fileBaseUrl: 'https://files.example.net/remote.php/dav/files/probe/' },
        CREDS,
      );
      const asked = fetchMock.mock.calls.map(([url]) => String(url));
      expect(asked).toContain('https://files.example.net/remote.php/dav/files/probe/');
      // The convention did not fire beside it.
      expect(asked).not.toContain('https://dav.example.net/dav/files/probe/');
      expect(q?.domains.file.answer).toBe('yes');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a plain webdav connection already stores the path it wants enumerated, and is asked exactly there', async () => {
    const fetchMock = davAnsweringFetch();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const q = await qualifyAccount('webdav', DAV_CONFIG, CREDS);
      // A protocol kind names no provider, so the gate never closes on it and
      // no Nextcloud path is invented under a connection that is not one.
      expect(q?.domains.file.answer).toBe('yes');
      const asked = fetchMock.mock.calls.map(([url]) => String(url));
      expect(asked).toContain('https://dav.example.net/dav/');
      expect(asked.filter((url) => url.includes('/files/'))).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('the IMAP face', () => {
  it('a listing that answers is yes with a count; the DAV faces say why they were not measured', async () => {
    const q = await qualifyAccount(
      'imap',
      { host: 'imap.example.net', port: 993 },
      CREDS,
      { imapListable: () => ({ listFolders: async () => ['INBOX', 'Sent', 'Archive'] }) },
    );
    expect(q?.domains.mail).toMatchObject({ answer: 'yes', detail: '3 folders visible.' });
    expect(q?.domains.calendar.answer).toBe('unknown');
    expect(q?.domains.calendar.detail).toContain('no DAV address');
  });

  it('a refused listing is UNKNOWN carrying the refusal, never no', async () => {
    const q = await qualifyAccount('imap', { host: 'imap.example.net' }, CREDS, {
      imapListable: () => ({
        listFolders: async () => {
          throw new Error('LOGIN failed');
        },
      }),
    });
    expect(q?.domains.mail.answer).toBe('unknown');
    expect(q?.domains.mail.detail).toContain('LOGIN failed');
  });
});

describe('the JMAP face: the one place an honest NO exists', () => {
  it('an answered session yields measured yes AND measured no from its capability list', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ capabilities: { 'urn:ietf:params:jmap:core': {}, 'urn:ietf:params:jmap:mail': {} } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );
    try {
      const q = await qualifyAccount('jmap', { baseUrl: 'https://mail.example.net' }, CREDS);
      expect(q?.domains.mail.answer).toBe('yes');
      // The session ANSWERED and left contacts out — that is a measured no.
      expect(q?.domains.contact.answer).toBe('no');
      expect(q?.domains.contact.detail).toBe('The server answered, and says it does not offer contacts.');
      // A fact about US, stated as ours.
      expect(q?.domains.calendar.answer).toBe('no');
      expect(q?.domains.calendar.detail).toContain('Ownpace does not copy calendars over this kind of connection');
      // No workplan in a tester's sentence (the owner, 2026-10-14).
      for (const face of Object.values(q?.domains ?? {})) {
        expect(face.detail).not.toMatch(/\b0\d{3} T\d|urn:ietf|parked/);
      }
      // No capability announces files; unmeasured stays unmeasured.
      expect(q?.domains.file.answer).toBe('unknown');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a session that refuses leaves EVERY domain unknown — a 401 enumerates nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })));
    try {
      const q = await qualifyAccount('jmap', { baseUrl: 'https://mail.example.net' }, CREDS);
      for (const domain of ['mail', 'calendar', 'contact', 'file'] as const) {
        expect(q?.domains[domain].answer).toBe('unknown');
      }
      expect(q?.domains.mail.detail).toContain('401');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("says why in a tester's words, not the protocol's (the owner, 2026-10-16)", async () => {
    // "Unmeasured — the session document answered 401." named a JMAP term a
    // tester has never met, for a refusal of their own user name and password.
    for (const [status, words] of [
      [401, 'Not measured: the server did not accept this user name and password (it answered 401).'],
      [500, 'Not measured: the server answered 500 when Ownpace asked what it offers. Check the server address.'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status })));
      try {
        const q = await qualifyAccount('jmap', { baseUrl: 'https://mail.example.net' }, CREDS);
        expect(q?.domains.mail.detail).toBe(words);
        expect(q?.domains.mail.detail).not.toMatch(/session document|Unmeasured|JMAP/);
      } finally {
        vi.unstubAllGlobals();
      }
    }
  });
});

describe('the boundary', () => {
  it('covers exactly the Basic-auth account families; OAuth kinds are grant-qualified (T1), not probed', async () => {
    for (const kind of ['caldav', 'carddav', 'webdav', 'nextcloud', 'soverin', 'cirrux', 'infomaniak', 'imap', 'jmap']) {
      expect(isQualifiableKind(kind), kind).toBe(true);
    }
    for (const kind of ['gmail', 'google_drive', 'google_calendar', 'o365', 'dropbox', 'box']) {
      expect(isQualifiableKind(kind), kind).toBe(false);
      expect(await qualifyAccount(kind, {}, CREDS)).toBeUndefined();
    }
  });
});

describe('the Dropbox account: one face, two answers (2026-09-02)', () => {
  const dropboxFetch = (options: { refuseListing?: boolean; refuseUsage?: boolean } = {}) =>
    vi.fn(async (url: string, init?: { body?: string }) => {
      const answer = (payload: unknown, status = 200) => ({
        ok: status < 400,
        status,
        json: async () => payload,
        text: async () => JSON.stringify(payload),
      });
      if (url.includes('/oauth2/token')) {
        return answer({ access_token: 'at', token_type: 'bearer', expires_in: 14400 });
      }
      if (url.endsWith('/files/list_folder')) {
        if (options.refuseListing) return answer({ error_summary: 'invalid_access_token/' }, 401);
        return answer({
          entries: [
            { '.tag': 'folder', id: 'id:1', name: 'Docs', path_display: '/Docs' },
            { '.tag': 'folder', id: 'id:2', name: 'Photos', path_display: '/Photos' },
            { '.tag': 'file', id: 'id:3', name: 'x.txt', path_display: '/x.txt', size: 1 },
          ],
          cursor: 'c',
          has_more: false,
        });
      }
      if (url.endsWith('/users/get_space_usage')) {
        if (options.refuseUsage) return answer({ error_summary: 'missing_scope/account_info.read' }, 401);
        return answer({ used: 48_000_000, allocation: { '.tag': 'individual', allocated: 2e12 } });
      }
      throw new Error(`the qualifier asked ${url}${init?.body ? ` with ${init.body}` : ''}`);
    });
  const DROPBOX_CREDS = { clientId: 'app-key', clientSecret: 'app-secret', refreshToken: 'refresh' };

  it('files: yes with the top-level count AND the bytes in use; the other three faces a measured no', async () => {
    vi.stubGlobal('fetch', dropboxFetch());
    try {
      const q = await qualifyDropbox('dropbox', { rootPath: '' }, DROPBOX_CREDS);
      expect(q).toBeDefined();
      expect(q!.domains.file).toMatchObject({
        answer: 'yes',
        count: 3,
        unit: 'folder',
        volume: { bytes: 48_000_000 },
      });
      expect(q!.domains.file.detail).toBe('3 folders at the top level.');
      for (const face of ['mail', 'calendar', 'contact'] as const) {
        expect(q!.domains[face].answer, face).toBe('no');
        expect(q!.domains[face].detail).toContain('A Dropbox carries files only');
      }
      // No scheduling verdict: nothing here writes calendar objects.
      expect(q!.scheduling).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a refused listing is UNKNOWN carrying the refusal — never a no, and never a crash', async () => {
    vi.stubGlobal('fetch', dropboxFetch({ refuseListing: true }));
    try {
      const q = await qualifyDropbox('dropbox', {}, DROPBOX_CREDS);
      expect(q!.domains.file.answer).toBe('unknown');
      // Dropbox's status and a plain reason, never its body (2026-11-25).
      expect(q!.domains.file.detail).toBe('Dropbox answered 401: the sign-in was not accepted.');
      expect(q!.domains.file.reason).toBe('refused');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a listing that answers while the usage is refused keeps the yes, and says the measure failed', async () => {
    vi.stubGlobal('fetch', dropboxFetch({ refuseUsage: true }));
    try {
      const q = await qualifyDropbox('dropbox', {}, DROPBOX_CREDS);
      expect(q!.domains.file.answer).toBe('yes');
      expect(q!.domains.file.count).toBe(3);
      expect(q!.domains.file.volume?.bytes).toBeUndefined();
      expect(q!.domains.file.volume?.failed).toContain('space usage');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses the deployment's own Dropbox app where the row stores no pair (ADR-0041)", async () => {
    vi.stubEnv('DROPBOX_OAUTH_CLIENT_ID', 'deployment-app-key');
    vi.stubEnv('DROPBOX_OAUTH_CLIENT_SECRET', 'deployment-app-secret');
    const fetchMock = dropboxFetch();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const q = await qualifyDropbox('dropbox', {}, { refreshToken: 'refresh' });
      expect(q!.domains.file.answer).toBe('yes');
      const exchange = fetchMock.mock.calls.find(([url]) => String(url).includes('/oauth2/token'));
      expect(String(exchange![1]?.body)).toContain('client_id=deployment-app-key');
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it('answers nothing for any other kind — the Google and Basic-auth halves keep theirs', async () => {
    expect(await qualifyDropbox('gmail', {}, DROPBOX_CREDS)).toBeUndefined();
    expect(await qualifyDropbox('box', {}, DROPBOX_CREDS)).toBeUndefined();
    expect(isDropboxKind('dropbox')).toBe(true);
    expect(isDropboxKind('google_drive')).toBe(false);
  });
});

describe('the grant-qualified half: what a stored Google grant carries (0106 T1a)', () => {
  const GOOGLE_CREDS = { clientId: 'cid', clientSecret: 'sec', refreshToken: 'rt' };

  it('an answered exchange yields measured yes AND measured no, with the re-consent remedy', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: { body?: string }) =>
      new Response(
        JSON.stringify({
          access_token: 'at',
          scope:
            'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/carddav',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      const q = await qualifyGoogleGrant('google_calendar', GOOGLE_CREDS, { tokenEndpoint: 'https://stub/token' });
      expect(q?.domains.calendar.answer).toBe('yes');
      expect(q?.domains.contact.answer).toBe('yes');
      // Absent from an enumeration that ARRIVED — a measured no, and the
      // remedy is the grant world's own: asking is granting.
      expect(q?.domains.mail.answer).toBe('no');
      expect(q?.domains.mail.detail).toContain('re-consent');
      expect(q?.domains.file.answer).toBe('no');
      // The exchange went to the given endpoint with the stored trio.
      expect(fetchMock.mock.calls[0]?.[0]).toBe('https://stub/token');
      const sent = String(fetchMock.mock.calls[0]?.[1]?.body ?? '');
      expect(sent).toContain('grant_type=refresh_token');
      expect(sent).toContain('client_id=cid');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('the broader drive scope also satisfies the file domain', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ scope: 'https://www.googleapis.com/auth/drive' }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );
    try {
      const q = await qualifyGoogleGrant('google_drive', GOOGLE_CREDS, { tokenEndpoint: 'https://stub/token' });
      expect(q?.domains.file.answer).toBe('yes');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a refused exchange enumerates nothing: every domain unknown, carrying Google\'s words', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"error":"invalid_grant"}', { status: 400 })),
    );
    try {
      const q = await qualifyGoogleGrant('gmail', GOOGLE_CREDS, { tokenEndpoint: 'https://stub/token' });
      for (const domain of ['mail', 'calendar', 'contact', 'file'] as const) {
        expect(q?.domains[domain].answer).toBe('unknown');
        expect(q?.domains[domain].detail).toContain('invalid_grant');
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a service-account key is unknown-with-words and never exchanged — its scopes live in the admin console', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const q = await qualifyGoogleGrant(
        'google_drive',
        { serviceAccountKey: '{"type":"service_account"}' },
        { tokenEndpoint: 'https://stub/token' },
      );
      expect(q?.domains.file.answer).toBe('unknown');
      expect(q?.domains.file.detail).toContain('admin console');
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('missing refresh token is unknown naming the gap; a non-Google kind is not this half\'s to answer', async () => {
    const q = await qualifyGoogleGrant('gmail', { clientId: 'cid' }, { tokenEndpoint: 'https://stub/token' });
    expect(q?.domains.mail.answer).toBe('unknown');
    // In plain words, never the storage keys (2026-11-25).
    expect(q?.domains.mail.detail).toContain('holds no sign-in from Google yet');
    expect(q?.domains.mail.detail).not.toMatch(/clientId|refreshToken/);
    expect(q?.domains.mail.plain).toEqual({ kind: 'noSignIn', provider: 'Google' });
    expect(await qualifyGoogleGrant('imap', GOOGLE_CREDS, { tokenEndpoint: 'https://stub/token' })).toBeUndefined();
  });
});

describe('the grant, REACHED: each carried face is asked as a pass would ask it (owner 2026-09-02)', () => {
  // The owner's first Google account connection tested "5 calendars visible"
  // and said nothing about the three other faces it had just been granted:
  // the grant half read the scopes and stopped. A face whose API was off in
  // the client's project passed Test and would have failed at the first
  // migration.
  const GOOGLE_CREDS = { clientId: 'cid', clientSecret: 'sec', refreshToken: 'rt' };
  const CAL = 'https://www.googleapis.com/auth/calendar';
  const CARD = 'https://www.googleapis.com/auth/carddav';
  const MAIL = 'https://mail.google.com/';
  const DRIVE = 'https://www.googleapis.com/auth/drive.readonly';
  const grantOf = (scope: string) =>
    vi.fn(async () =>
      new Response(JSON.stringify({ access_token: 'at', scope }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  const listing = (n: number) => ({ listFolders: async () => Array.from({ length: n }, (_, i) => i) });

  it('counts ride each carried face in the unit a screen words; a face the grant does not carry is never asked', async () => {
    vi.stubGlobal('fetch', grantOf(`${CAL} ${CARD}`));
    const asked: string[] = [];
    const listable = vi.fn(
      (domain: string, _user: string, _creds: unknown, _config: unknown) => {
        asked.push(domain);
        return domain === 'calendar' ? listing(5) : listing(2);
      },
    );
    try {
      const q = await qualifyGoogleGrant('google', GOOGLE_CREDS, {
        tokenEndpoint: 'https://stub/token',
        reach: { user: 'owner@example.com', listable },
      });
      expect(q?.domains.calendar).toMatchObject({ answer: 'yes', count: 5, unit: 'calendar' });
      expect(q?.domains.calendar.detail).toContain('5 calendars visible');
      expect(q?.domains.contact).toMatchObject({ answer: 'yes', count: 2, unit: 'addressBook' });
      expect(q?.domains.contact.detail).toContain('2 address books visible');
      // Not carried: a measured no as before, and the face was never asked.
      expect(q?.domains.mail.answer).toBe('no');
      expect(q?.domains.file.answer).toBe('no');
      expect(asked.sort()).toEqual(['calendar', 'contact']);
      // The reach starts from the account address and the stored trio.
      expect(listable.mock.calls[0]?.[1]).toBe('owner@example.com');
      expect(listable.mock.calls[0]?.[2]).toMatchObject({ clientId: 'cid', refreshToken: 'rt' });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("a carried face that refuses is UNKNOWN with the refusal's words — never a no, never a yes on the strength of the scope", async () => {
    vi.stubGlobal('fetch', grantOf(`${CAL} ${CARD}`));
    const listable = (domain: string) =>
      domain === 'calendar'
        ? {
            listFolders: async () => {
              throw new Error(
                'PROPFIND failed with status 403: accessNotConfigured — CalDAV API has not ' +
                  'been used in project 123 before or it is disabled. Enable it by visiting ' +
                  'https://console.developers.google.com/apis/api/caldav.googleapis.com/overview?project=123 then retry.',
              );
            },
          }
        : listing(1);
    try {
      const q = await qualifyGoogleGrant('google', GOOGLE_CREDS, {
        tokenEndpoint: 'https://stub/token',
        reach: { user: 'owner@example.com', listable },
      });
      expect(q?.domains.calendar.answer).toBe('unknown');
      expect(q?.domains.calendar.detail).toContain('accessNotConfigured');
      expect(q?.domains.calendar.detail).toContain('caldav.googleapis.com');
      // The status and Google's own words; not the scope, not "face".
      expect(q?.domains.calendar.detail).toMatch(/^Google answered 403: accessNotConfigured/);
      expect(q?.domains.calendar.detail).not.toContain('face');
      expect(q?.domains.calendar.reason).toBe('refused');
      expect(q?.domains.calendar.count).toBeUndefined();
      // The neighbour that answered is unaffected.
      expect(q?.domains.contact).toMatchObject({ answer: 'yes', count: 1 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('mail and files count folders; all four faces are reached when all four are carried', async () => {
    vi.stubGlobal('fetch', grantOf(`${MAIL} ${CAL} ${CARD} ${DRIVE}`));
    const listable = (domain: string) =>
      ({ mail: listing(14), calendar: listing(5), contact: listing(2), file: listing(3) })[domain]!;
    try {
      const q = await qualifyGoogleGrant('google', GOOGLE_CREDS, {
        tokenEndpoint: 'https://stub/token',
        reach: { user: 'owner@example.com', listable },
      });
      expect(q?.domains.mail).toMatchObject({ answer: 'yes', count: 14, unit: 'folder' });
      expect(q?.domains.file).toMatchObject({ answer: 'yes', count: 3, unit: 'folder' });
      expect(q?.domains.calendar).toMatchObject({ answer: 'yes', count: 5, unit: 'calendar' });
      expect(q?.domains.contact).toMatchObject({ answer: 'yes', count: 2, unit: 'addressBook' });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('without a reach the grant is read as before: yes on the scope, and no count to word', async () => {
    vi.stubGlobal('fetch', grantOf(CAL));
    try {
      const q = await qualifyGoogleGrant('google', GOOGLE_CREDS, { tokenEndpoint: 'https://stub/token' });
      expect(q?.domains.calendar).toMatchObject({ answer: 'yes', detail: `The grant carries ${CAL}.` });
      expect(q?.domains.calendar.count).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('the reach MEASURES each face it reached (owner 2026-09-02: GB in Drive, contacts, GB of mail)', () => {
  const GOOGLE_CREDS = { clientId: 'cid', clientSecret: 'sec', refreshToken: 'rt' };
  const ALL =
    'https://mail.google.com/ https://www.googleapis.com/auth/calendar ' +
    'https://www.googleapis.com/auth/carddav https://www.googleapis.com/auth/drive.readonly';
  const grantOf = (scope: string) =>
    vi.fn(async () =>
      new Response(JSON.stringify({ access_token: 'at', scope }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  const folders = (n: number) => Array.from({ length: n }, (_, i) => ({ path: `f${i}` }));

  it('mail: messages and bytes with the estimate flag; contacts: cards over every address book; files: Drive usage — calendar claims nothing', async () => {
    vi.stubGlobal('fetch', grantOf(ALL));
    const listSince = vi.fn(async () => ({ items: [1, 2, 3], nextCursor: { value: '' } }));
    const sources: Record<string, unknown> = {
      mail: {
        listFolders: async () => folders(29),
        measureMailbox: async () => ({ folders: 29, messages: 12400, bytes: 3_400_000_000, estimated: true }),
      },
      calendar: { listFolders: async () => folders(5) },
      contact: { listFolders: async () => folders(2), listSince },
      file: {
        listFolders: async () => folders(6),
        storageUsage: async () => ({ bytes: 1_900_000_000, trashBytes: 0, nativeFilesExcluded: true }),
      },
    };
    try {
      const q = await qualifyGoogleGrant('google', GOOGLE_CREDS, {
        tokenEndpoint: 'https://stub/token',
        reach: { user: 'owner@example.com', listable: (domain: string) => sources[domain] as never },
      });
      expect(q?.domains.mail).toMatchObject({
        answer: 'yes',
        count: 29,
        volume: { items: 12400, bytes: 3_400_000_000, estimated: true },
      });
      expect(q?.domains.contact).toMatchObject({ answer: 'yes', count: 2, volume: { items: 6 } });
      expect(listSince).toHaveBeenCalledTimes(2);
      expect(q?.domains.file).toMatchObject({
        answer: 'yes',
        count: 6,
        volume: { bytes: 1_900_000_000, nativeFilesExcluded: true },
      });
      expect(q?.domains.calendar).toMatchObject({ answer: 'yes', count: 5 });
      expect(q?.domains.calendar.volume).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a measure that fails does not take the yes away — the listing is the evidence, and the failure is said in the sentence', async () => {
    vi.stubGlobal('fetch', grantOf('https://mail.google.com/'));
    const source = {
      listFolders: async () => folders(3),
      measureMailbox: async () => {
        throw new Error('FETCH timed out');
      },
    };
    try {
      const q = await qualifyGoogleGrant('gmail', GOOGLE_CREDS, {
        tokenEndpoint: 'https://stub/token',
        reach: { user: 'owner@example.com', listable: () => source as never },
      });
      expect(q?.domains.mail).toMatchObject({ answer: 'yes', count: 3 });
      // The failure is DATA beside the yes, for a screen to show on a phone.
      expect(q?.domains.mail.volume).toEqual({ failed: 'FETCH timed out' });
      expect(q?.domains.mail.detail).not.toContain('not measured');
      expect(
        qualificationReportLines(q!)[0],
      ).toContain('Measured: not measured — FETCH timed out.');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a source that offers no measure is listed and not measured — no volume is claimed', async () => {
    vi.stubGlobal('fetch', grantOf('https://www.googleapis.com/auth/drive.readonly'));
    try {
      const q = await qualifyGoogleGrant('google_drive', GOOGLE_CREDS, {
        tokenEndpoint: 'https://stub/token',
        reach: { user: '', listable: () => ({ listFolders: async () => folders(1) }) },
      });
      expect(q?.domains.file).toMatchObject({ answer: 'yes', count: 1 });
      expect(q?.domains.file.volume).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("the appliance's report lines carry the volume in English, ≈ only when estimated", () => {
    expect(volumeSentence('mail', { items: 12400, bytes: 3_400_000_000, estimated: true })).toBe(
      '12400 messages, ≈ 3.2 GB',
    );
    expect(volumeSentence('contact', { items: 1 })).toBe('1 card');
    expect(volumeSentence('file', { bytes: 1_900_000_000, nativeFilesExcluded: true })).toBe(
      '1.8 GB, Docs, Sheets and Slides not counted',
    );
    const lines = qualificationReportLines({
      domains: {
        mail: { answer: 'yes', detail: 'x', volume: { items: 2, bytes: 2048 } },
        calendar: { answer: 'yes', detail: 'x' },
        task: { answer: 'yes', detail: 'x' },
        contact: { answer: 'no', detail: 'x' },
        file: { answer: 'unknown', detail: 'x' },
      },
    });
    expect(lines[0]).toBe('Email ✓: x Measured: 2 messages, 2.0 KB.');
    expect(lines[1]).toBe('Calendar ✓: x');
  });
});

describe('a refused face at an address the tester typed carries its parts (workplan 0136 T3)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const PAGE = '<!doctype html><html><body><p>an internal admin page</p></body></html>';

  it('every DAV face of a caldav account: the status, and nothing of the page', async () => {
    vi.stubGlobal('fetch', async () => new Response(PAGE, { status: 500 }));
    const q = await qualifyAccount('caldav', DAV_CONFIG, CREDS);
    for (const face of [q?.domains.calendar, q?.domains.task, q?.domains.contact, q?.domains.file]) {
      expect(face?.answer).toBe('unknown');
      expect(face?.said).toEqual({ kind: 'answered', protocol: 'dav', status: 500 });
    }
    // Mail is not asked on a caldav row, so it has nothing to carry.
    expect(q?.domains.mail.said).toBeUndefined();
  });

  it("Apple's published roots are nobody's typed address: no parts", async () => {
    vi.stubGlobal('fetch', async () => new Response(PAGE, { status: 500 }));
    const q = await qualifyAccount('apple', {}, CREDS, {
      imapListable: () => ({
        listFolders: async () => {
          throw new Error('LOGIN failed');
        },
      }),
    });
    expect(q?.domains.calendar.answer).toBe('unknown');
    expect(q?.domains.calendar.said).toBeUndefined();
    expect(q?.domains.contact.said).toBeUndefined();
    expect(q?.domains.mail.said).toBeUndefined();
  });

  it("an imap row's mail face: the server's NO line as its part", async () => {
    const q = await qualifyAccount('imap', { host: 'imap.example.net' }, CREDS, {
      imapListable: () => ({
        listFolders: async () => {
          throw new RemoteRefusal('The IMAP server refused: NO Invalid credentials', {
            protocol: 'imap',
            providerWords: 'NO Invalid credentials',
          });
        },
      }),
    });
    expect(q?.domains.mail.said).toEqual({ kind: 'answered', protocol: 'imap', providerWords: 'NO Invalid credentials' });
  });

  it('a typed mail host: its refusal carries its parts too', async () => {
    vi.stubGlobal('fetch', davAnsweringFetch());
    const q = await qualifyAccount('soverin', { ...DAV_CONFIG, mailHost: 'imap.example.net' }, CREDS, {
      imapListable: () => ({
        listFolders: async () => {
          throw new Error('wrapped', {
            cause: Object.assign(new Error('connect ETIMEDOUT 10.9.9.9:993'), { code: 'ETIMEDOUT' }),
          });
        },
      }),
    });
    expect(q?.domains.mail.said).toEqual({ kind: 'unreachable' });
  });

  it('a JMAP session that cannot be read: every face carries what happened', async () => {
    vi.stubGlobal('fetch', async () => new Response(PAGE, { status: 200 }));
    const q = await qualifyAccount('jmap', { baseUrl: 'https://jmap.example.net' }, CREDS);
    for (const face of Object.values(q?.domains ?? {})) {
      expect(face.answer).toBe('unknown');
      expect(face.said).toEqual({ kind: 'unknown' });
      // Plain words before the error's own (the owner, 2026-10-16).
      expect(face.detail).toMatch(/^Not measured: the server's answer could not be read: /);
    }
  });
});
