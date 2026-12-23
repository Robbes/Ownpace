// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The connection probe (workplan 0046) — what can be proven without a
 * provider on the wire: that a refusal arrives as an ANSWER ({ok:false,
 * reason}) carrying the same verbatim sentence a sync pass would have failed
 * with, that the probe interprets the STORED shapes through the same builders
 * a pass uses, and that an unprobeable kind says so honestly instead of
 * passing vacuously.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { GOOGLE_STORED_LABELS } from './drive-source-factory.ts';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { fileURLToPath } from 'node:url';
import { tenantFetch } from '@openmig/shared/reachable-host';
import {
  PROBE_DEADLINE_MS,
  measureTargetScheduling,
  probeSourceConnection,
  probeTargetConnection,
  withProbeDeadline,
} from './probe-connection.ts';

describe('the deadline (2026-09-02): a probe that does not answer is an answer', () => {
  // The owner's whole-Dropbox Test outlived the browser's 30 s while the API
  // kept walking, and the connection appeared minutes later. Every probe now
  // runs under a deadline; past it the answer is timedOut, with the seconds.
  afterEach(() => vi.useRealTimers());

  it('answers timedOut with the seconds, instead of hanging past the browser', async () => {
    vi.useFakeTimers();
    const never = withProbeDeadline(() => new Promise<never>(() => {}));
    await vi.advanceTimersByTimeAsync(PROBE_DEADLINE_MS);
    const result = await never;
    expect(result.ok).toBe(false);
    expect(result.outcome).toEqual({ code: 'timedOut', seconds: 20 });
    if (!result.ok) expect(result.reason).toContain('did not answer within 20 seconds');
    // Under the web client's 30 s, with room for the row write and the answer.
    expect(PROBE_DEADLINE_MS).toBeLessThan(30_000);
  });

  it('a probe that answers in time is untouched, and no timer lingers', async () => {
    vi.useFakeTimers();
    const quick = await withProbeDeadline(async () => ({
      ok: true,
      detail: 'Connected.',
      outcome: { code: 'connectedSession' },
    }));
    expect(quick.ok).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a probe that throws is still an answer, labelled a refusal', async () => {
    const thrown = await withProbeDeadline(async () => {
      throw new Error('boom');
    });
    expect(thrown).toMatchObject({ ok: false, reason: 'boom', outcome: { code: 'providerRefused' } });
  });

  it('the deadline closes the connection the probe is still reading (2026-12-23)', async () => {
    // The answer came in time, and the server went on being read behind it.
    const sockets: Socket[] = [];
    const server = createServer((_req, res) => void res.write('<')); // and never the rest
    server.on('connection', (socket) => sockets.push(socket));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    try {
      const probing = withProbeDeadline(async () => {
        await (await tenantFetch(`http://127.0.0.1:${port}/`)).text();
        return { ok: true, detail: 'read', outcome: { code: 'connectedSession' } };
      }, 250);
      await expect.poll(() => sockets.length).toBe(1);
      expect(sockets[0]!.destroyed).toBe(false);

      expect((await probing).outcome).toEqual({ code: 'timedOut', seconds: 0 });
      // The first: Node's client may open another for its next request, and sends nothing on it.
      await expect.poll(() => sockets[0]!.destroyed, { timeout: 2_000 }).toBe(true);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('both exported probes run under it — pinned in the source, since a hang cannot be awaited', () => {
    const source = readFileSync(fileURLToPath(new URL('./probe-connection.ts', import.meta.url)), 'utf8');
    expect(source).toContain('return withProbeDeadline(() => probeSourceNow(kind, config, rawCreds, deps));');
    expect(source).toContain('return withProbeDeadline(() => probeTargetNow(targetType, config, creds));');
  });
});

describe('the Dropbox probe asks the top level only (2026-09-02)', () => {
  it('one non-recursive list_folder, never a walk of the tree', async () => {
    const fetchMock = vi.fn(async (url: string, init?: { body?: string }) => {
      const answer = (payload: unknown) => ({
        ok: true,
        status: 200,
        json: async () => payload,
        text: async () => JSON.stringify(payload),
      });
      if (url.includes('/oauth2/token')) {
        return answer({ access_token: 'at', token_type: 'bearer', expires_in: 14400 });
      }
      if (url.endsWith('/files/list_folder')) {
        return answer({
          entries: [
            { '.tag': 'folder', id: 'id:1', name: 'Docs', path_display: '/Docs' },
            { '.tag': 'file', id: 'id:2', name: 'x.txt', path_display: '/x.txt', size: 1 },
          ],
          cursor: 'c',
          has_more: false,
        });
      }
      throw new Error(`the probe asked ${url}${init?.body ? ` with ${init.body}` : ''}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await probeSourceConnection(
        'dropbox',
        { rootPath: '' },
        { clientId: 'app-key', clientSecret: 'app-secret', refreshToken: 'refresh' },
      );
      expect(result).toMatchObject({
        ok: true,
        outcome: { code: 'connected', count: 2, unit: 'folder' },
      });
      const listing = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/files/list_folder'));
      expect(listing, 'no list_folder was asked').toBeDefined();
      expect(JSON.parse(String(listing![1]?.body))).toMatchObject({ recursive: false, limit: 1000 });
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('list_folder/continue'))).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('probeSourceConnection: refusals are answers, in the builders\' own words', () => {
  it('a gmail source with missing credentials refuses in the STORED vocabulary', async () => {
    const result = await probeSourceConnection('gmail', { type: 'gmail', user: 'a@gmail.com' }, {});
    expect(result.ok).toBe(false);
    if (!result.ok) {
      // The exact refusal buildGmailSourceFrom throws — the probe adds
      // nothing and loses nothing (rule 9).
      expect(result.reason).toContain('Client ID');
      expect(result.reason).toContain("this account's saved details, on the Accounts page");
      expect(result.reason).not.toContain('GOOGLE_MAIL_REFRESH_TOKEN');
    }
  });

  it('a google-calendar source names ITS scope in the refusal', async () => {
    const result = await probeSourceConnection(
      'google_calendar',
      { type: 'google-calendar', user: 'a@x.com' },
      { clientId: 'cid' },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('auth/calendar');
  });

  it('an imap source with no usable credential refuses with the mail builder\'s sentence', async () => {
    const result = await probeSourceConnection(
      'imap',
      { type: 'imap-oauth2', host: 'imap.example.net', port: 993, user: 'u@example.net' },
      {},
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/access token.*password.*app registration/);
  });

  it('an unknown kind is a wiring gap, said honestly — never a vacuous pass', async () => {
    const result = await probeSourceConnection('carrier_pigeon', {}, {});
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("'carrier_pigeon'");
      expect(result.reason).toContain('wiring gap');
    }
  });
});

describe('probeTargetConnection: read-only questions only', () => {
  it('a jmap target asks the session document and reports a 401 as reachable-but-refused', async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await probeTargetConnection(
        'jmap',
        { type: 'jmap', baseUrl: 'https://mail.example.net' },
        { username: 'u', password: 'p' },
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toContain('/.well-known/jmap');
        expect(result.reason).toContain('did not accept these sign-in details');
      }
      // And it asked with Basic auth, GET only.
      const call = fetchMock.mock.calls[0] as unknown as [string, { headers: Record<string, string> }];
      expect(call[0]).toBe('https://mail.example.net/.well-known/jmap');
      expect(call[1].headers.Authorization).toContain('Basic ');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a jmap target that answers is a pass', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200 })));
    try {
      const result = await probeTargetConnection(
        'jmap',
        { type: 'jmap', baseUrl: 'https://mail.example.net' },
        { username: 'u', password: 'p' },
      );
      // The English `detail` is unchanged and still the fallback an appliance
      // or an API consumer reads; `outcome` is what lets a Dutch screen say it
      // in Dutch (workplan 0080). Asserted in full rather than loosened to
      // `toMatchObject`, because the shape IS the contract. `tls` is what the
      // probe's connections used (workplan 0185 T2): none here, as the
      // stubbed `fetch` opens no socket.
      expect(result).toEqual({
        ok: true,
        detail: 'Connected. The JMAP session document answered.',
        outcome: { code: 'connectedSession' },
        tls: [],
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a dav target with unresolvable credentials refuses with the endpoint resolver\'s words', async () => {
    const result = await probeTargetConnection(
      'webdav',
      { host: 'cloud.example.net', port: 443, useSsl: true },
      {},
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason.length).toBeGreaterThan(0);
  });
});

describe('whose refusal is it? (workplan 0083)', () => {
  it("labels OUR credential refusal as ours, and carries both languages", async () => {
    // A gmail source with nothing stored refuses in one of our own factories.
    // Before 0083 this arrived as `providerRefused` — the code that means
    // "render verbatim, it is somebody else's string" — which is why a Dutch
    // operator read it in English. It is not Dropbox's or Google's sentence.
    // We wrote it.
    const result = await probeSourceConnection('gmail', { type: 'gmail', user: 'a@gmail.com' }, {});
    expect(result.ok).toBe(false);
    expect(result.outcome?.code).toBe('credentialsRefused');
    if (result.outcome?.code === 'credentialsRefused') {
      const { refusal } = result.outcome;
      expect(refusal.nl).not.toBe(refusal.en);
      expect(refusal.nl.length).toBeGreaterThan(20);
      // Each field survives translation, as the Dutch form names it (since
      // 2026-10-14, the owner: the form's label, not the stored key).
      for (const field of refusal.fields) {
        expect(refusal.nl).toContain(GOOGLE_STORED_LABELS.nl[field] ?? field);
      }
      // And `reason` is still the English, so every caller that only knows
      // about `reason` is unchanged.
      if (!result.ok) expect(result.reason).toBe(refusal.en);
    }
  });

  it('carries the guide our refusal names beside its words, not in them (0148 T7)', async () => {
    const result = await probeSourceConnection('gmail', { type: 'gmail', user: 'a@gmail.com' }, {});
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.guide).toBe('google#own-app');
      expect(result.reason).not.toMatch(/docs\/[\w./-]+\.md/);
    }
    if (result.outcome?.code === 'credentialsRefused') {
      expect(result.outcome.refusal.guide).toBe('google#own-app');
      expect(result.outcome.refusal.nl).not.toMatch(/docs\/[\w./-]+\.md/);
    }
  });

  it("leaves a PROVIDER's refusal labelled as theirs", async () => {
    // An unprobeable kind is ours too, but a genuine provider error must not
    // be swept into the translated bucket — that would be 0080's defect in
    // reverse, and it is the more damaging direction: `invalid_client` is the
    // string somebody pastes into a provider's console.
    const result = await probeSourceConnection('carrier_pigeon', {}, {});
    expect(result.outcome?.code).not.toBe('credentialsRefused');
  });
});

describe('the scheduling verdict: measured at test time, never assumed (0105 T0)', () => {
  const verdictFor = (dav: string | undefined, status = 200) =>
    measureTargetScheduling('https://dav.example.net/dav/', 'probe', 'pw', {
      request: async ({ method, headers }) => {
        // One OPTIONS, authenticated the same way the writes would be —
        // an anonymous answer could describe a different server face.
        expect(method).toBe('OPTIONS');
        expect(headers?.Authorization).toBe(`Basic ${Buffer.from('probe:pw').toString('base64')}`);
        const responseHeaders: Record<string, string> = dav === undefined ? {} : { DAV: dav };
        return { status, body: '', headers: responseHeaders };
      },
    });

  it('calendar-auto-schedule advertised: fan-out is REAL here, and the sentence says the neutralising is load-bearing', async () => {
    const verdict = await verdictFor('1, 2, calendar-access, calendar-auto-schedule');
    expect(verdict.capability).toBe('auto-schedule');
    expect(verdict.sentence).toContain('neutralises');
    expect(verdict.sentence).toContain('measured on this target, not assumed');
  });

  it('a DAV header without the class: RFC 6638 fan-out cannot happen on this target', async () => {
    const verdict = await verdictFor('1, 2, calendar-access');
    expect(verdict.capability).toBe('none');
    expect(verdict.sentence).toContain('cannot happen here');
  });

  it('no DAV header at all is UNMEASURED — reported as unmeasured, never as safe (the run-#6 lesson)', async () => {
    const verdict = await verdictFor(undefined);
    expect(verdict.capability).toBe('unknown');
    expect(verdict.sentence).toContain('UNMEASURED');
    expect(verdict.sentence).toContain('not safe');
  });

  // The wiring: the verdict rides the SAME probe result the test-connection
  // button already renders, so no consumer has to know it exists to show it.
  const COLLECTION_MULTISTATUS = `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav">
  <d:response>
    <d:href>/dav/addressbooks/probe/contacts/</d:href>
    <d:propstat>
      <d:prop>
        <d:current-user-principal><d:href>/dav/principals/probe/</d:href></d:current-user-principal>
        <card:addressbook-home-set><d:href>/dav/addressbooks/probe/</d:href></card:addressbook-home-set>
        <d:resourcetype><d:collection/><card:addressbook/></d:resourcetype>
        <d:displayname>contacts</d:displayname>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`;

  const davAnsweringFetch = (dav: string) =>
    vi.fn(async (_url: string, init?: { method?: string }) =>
      init?.method === 'OPTIONS'
        ? new Response('', { status: 200, headers: { DAV: dav } })
        : new Response(COLLECTION_MULTISTATUS, {
            status: 207,
            headers: { 'content-type': 'application/xml; charset=utf-8' },
          }),
    );

  it('a webdav target probe carries the verdict, appended to the detail every consumer already shows', async () => {
    const fetchMock = davAnsweringFetch('1, 2, calendar-access, calendar-auto-schedule');
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await probeTargetConnection(
        'webdav',
        { url: 'https://dav.example.net/dav/files/probe/' },
        { username: 'probe', password: 'pw' },
      );
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.scheduling?.capability).toBe('auto-schedule');
        // Appended, not replacing: the count sentence still leads.
        expect(result.detail).toMatch(
          /^Connected\. \d+ collections? visible\. This target runs calendar auto-scheduling/,
        );
      }
      // Measured on the exact endpoint the listing proved — not some other URL.
      const options = fetchMock.mock.calls.find(
        (c) => (c[1] as { method?: string } | undefined)?.method === 'OPTIONS',
      );
      expect(options?.[0]).toBe('https://dav.example.net/dav/files/probe/');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // `cirrux` since workplan 0160: the rule is the account table, so the second
  // named account target is asked the same way without a list naming it.
  it.each(['soverin', 'cirrux', 'infomaniak'] as const)('a %s target’s headline is its CALENDAR face, verdict riding it (0106 T4a)', async (kind) => {
    // The account kind answers like caldav at the headline: the most
    // informative single face, and the one the scheduling verdict belongs
    // to — the qualification beside it carries the rest of the account.
    const ACCOUNT_MULTISTATUS = `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>/dav/calendars/probe/personal/</d:href>
    <d:propstat>
      <d:prop>
        <d:current-user-principal><d:href>/dav/principals/probe/</d:href></d:current-user-principal>
        <cal:calendar-home-set><d:href>/dav/calendars/probe/</d:href></cal:calendar-home-set>
        <d:resourcetype><d:collection/><cal:calendar/></d:resourcetype>
        <d:displayname>personal</d:displayname>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`;
    const fetchMock = vi.fn(async (_url: string, init?: { method?: string; body?: string }) =>
      init?.method === 'OPTIONS'
        ? new Response('', {
            status: 200,
            headers: { DAV: '1, 2, calendar-access, calendar-auto-schedule' },
          })
        : new Response(ACCOUNT_MULTISTATUS, {
            status: 207,
            headers: { 'content-type': 'application/xml; charset=utf-8' },
          }),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await probeTargetConnection(
        kind,
        { url: 'https://dav.example.net/dav/' },
        { username: 'probe', password: 'pw' },
      );
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.scheduling?.capability).toBe('auto-schedule');
        expect(result.detail).toMatch(/^Connected\. \d+ collections? visible\./);
      }
      // The face that was asked is the calendar one — a PROPFIND that speaks
      // calendar-home-set (or walks /calendars/), never the file listing.
      const askedCalendar = fetchMock.mock.calls.some(
        (c) =>
          String((c[1] as { body?: string } | undefined)?.body ?? '').includes('calendar') ||
          String(c[0]).includes('/calendars'),
      );
      expect(askedCalendar).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a carddav target has no scheduling to measure: no verdict, and no OPTIONS ever sent', async () => {
    const fetchMock = davAnsweringFetch('1, 2, calendar-access, calendar-auto-schedule');
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await probeTargetConnection(
        'carddav',
        { url: 'https://dav.example.net/dav/' },
        { username: 'probe', password: 'pw' },
      );
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.scheduling).toBeUndefined();
        expect(result.detail).not.toContain('auto-schedul');
      }
      const methods = fetchMock.mock.calls.map((c) => (c[1] as { method?: string } | undefined)?.method);
      expect(methods).not.toContain('OPTIONS');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('what a host the tester typed said, in parts (workplan 0136 T3)', () => {
  // The managed API answers from `said` and logs `reason`; see
  // `apps/api/src/probe-answer.ts`. Here: which probes carry it, and that it
  // holds no more than the parts.
  afterEach(() => vi.unstubAllGlobals());

  const PAGE = '<!doctype html><html><body><p>an internal admin page</p></body></html>';

  it('a DAV target that refuses: its status, no words from an HTML page, and the full text kept in reason', async () => {
    vi.stubGlobal('fetch', async () => new Response(PAGE, { status: 500 }));
    const result = await probeTargetConnection(
      'caldav',
      { type: 'caldav', url: 'https://dav.example.net/dav/' },
      { username: 'u', password: 'p' },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.said).toEqual({ kind: 'answered', protocol: 'dav', status: 500 });
    expect(result.reason).toContain('an internal admin page');
  });

  it('a target where nothing answers: unreachable, and nothing of the address', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error('connect ECONNREFUSED 10.1.2.3:8080'), { code: 'ECONNREFUSED' }),
      });
    });
    const result = await probeTargetConnection(
      'webdav',
      { type: 'webdav', url: 'https://files.example.net/dav/' },
      { username: 'u', password: 'p' },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.said).toEqual({ kind: 'unreachable' });
  });

  it("a provider's fixed host carries no parts: its words stay its own (workplan 0080)", async () => {
    // Google's token endpoint refusing, for a Google calendar source: not an
    // address anybody typed.
    vi.stubGlobal('fetch', async () => new Response('{"error":"invalid_grant"}', { status: 400 }));
    const result = await probeSourceConnection(
      'google_calendar',
      { type: 'google_calendar', user: 'a@example.net' },
      { clientId: 'id', clientSecret: 'secret', refreshToken: 'rt' },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.said).toBeUndefined();
  });

  it('an o365 source on Graph names no host, so its failure is Microsoft\'s words: no parts', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"error":"invalid_client"}', { status: 401 }));
    const result = await probeSourceConnection(
      'o365',
      { type: 'graph-mail', tenantId: 'contoso.example', mailbox: 'u@contoso.example' },
      { clientId: 'id', clientSecret: 'secret' },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.said).toBeUndefined();
  });

  it('an o365 source on IMAP reaches the host in its row, so its failure carries parts', async () => {
    const result = await probeSourceConnection(
      'o365',
      { type: 'imap-oauth2', host: '127.0.0.1', port: 1, user: 'u', tls: false, useSsl: false },
      { password: 'p' },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.said).toEqual({ kind: 'unreachable' });
  });

  it('an IMAP source names its host, so its failure carries parts', async () => {
    // A port nothing listens on: the refusal is the socket's, and says so.
    // The config shape the door stores for an IMAP source (`sourceConnectionConfig`).
    const result = await probeSourceConnection(
      'imap',
      { type: 'imap-oauth2', host: '127.0.0.1', port: 1, user: 'u', tls: false, useSsl: false },
      { password: 'p' },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.said).toEqual({ kind: 'unreachable' });
  });
});
