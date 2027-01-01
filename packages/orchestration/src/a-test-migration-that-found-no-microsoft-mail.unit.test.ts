// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TEST MIGRATION FROM A MICROSOFT ACCOUNT COPIES ITS MARKED MAIL (workplan
 * 0162 §2 (a); the owner, on live, 2026-12-24).
 *
 * The owner sent a mail with `[Ownpace-test]` in its subject from a Microsoft
 * account, got an answer to it, and the test migration's screen kept saying
 * *none found to copy* for Email, while the calendar, the contact and the
 * task beside it were copied. A test migration picks its mail by the subject
 * the listing read (`MarkedOnlyMail`, `carriesMarker(item.subject, …)`), and
 * Graph's listing named no subject, so no message carried the marker. The plan
 * had written that down as not done, on the day the marker was built.
 *
 * `a-test-migration-copies-only-what-is-marked` asks the marker's rules of a
 * source written for that test, which lists a subject on every message, and
 * so it never met this. Here the source is the product's own
 * (`GraphMailSource`), wrapped by the function the builders call
 * (`markedOnlyMail`) and run by the real `runShadowPass` over memory stores.
 * What stands in is Microsoft's mailbox, held to the two things its
 * documentation says of this listing
 * (https://learn.microsoft.com/en-us/graph/api/message-delta?view=graph-rest-1.0
 * and https://learn.microsoft.com/en-us/graph/delta-query-messages, read
 * 2026-12-24):
 *
 *  - a message comes with the fields the listing's first request named and no
 *    others (*"The id property is always returned."*);
 *  - a link goes on with the fields of the request it came from (*"Microsoft
 *    Graph automatically encodes any specified parameters into the token
 *    portion of the `@odata.nextLink` or `@odata.deltaLink` URL"*), so one
 *    made without subjects gives none for a message that arrives later.
 *
 * And every class that is a mail source is named at the end of this file,
 * with where its subjects are proven, so that the next one is asked the same.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { runShadowPass } from '@openmig/core';
import { GraphMailSource, type HttpClient, type HttpResponse } from '@openmig/connectors';
import { asMappingId, asTenantId, resetLogLevel, setLogLevel, type SourceConnector, type TokenProvider } from '@openmig/shared';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from '../../core/src/__testing__/memory.ts';
import { markedOnlyMail } from './marked-only.ts';

const TENANT = asTenantId('01620000-e29b-41d4-a716-4466554403a1');
const MAPPING = asMappingId('01620000-e29b-41d4-a716-4466554403a2');
const MARKER = '[Ownpace-test]';
const BASE = 'https://graph.microsoft.com/v1.0';

beforeEach(() => setLogLevel('error'));
afterEach(() => resetLogLevel());

interface Message {
  readonly id: string;
  readonly folder: string;
  readonly subject: string;
}

const FOLDERS = [
  { id: 'id-inbox', wellKnown: 'inbox', displayName: 'Inbox' },
  { id: 'id-sent', wellKnown: 'sentitems', displayName: 'Sent Items' },
] as const;
const WELL_KNOWN = ['inbox', 'sentitems', 'drafts', 'archive', 'junkemail', 'deleteditems'];

const json = (status: number, body: unknown): HttpResponse => ({ status, body: JSON.stringify(body), headers: {} });

/** Microsoft's mailbox, as far as a mail pass asks it. */
class Mailbox {
  /** Every address asked, in order. */
  readonly asked: string[] = [];
  private readonly messages: Message[] = [];
  /** A link's token: the folder, the fields its listing named, and how many messages it has given. */
  private readonly links = new Map<string, { readonly folder: string; readonly fields: ReadonlyArray<string>; readonly given: number }>();

  readonly client: HttpClient = {
    request: async ({ url }) => {
      this.asked.push(url);
      return this.answer(url);
    },
  };

  add(folder: (typeof FOLDERS)[number]['id'], subject: string): void {
    this.messages.push({ id: `m${this.messages.length + 1}`, folder, subject });
  }

  /** The Message-ID a message is listed and copied under. */
  static key(message: Message): string {
    return `<${message.id}@example.test>`;
  }

  subjectOf(key: string): string | undefined {
    return this.messages.find((m) => Mailbox.key(m) === key)?.subject;
  }

  /** The addresses of the links handed out so far. */
  linksGiven(): string[] {
    return [...this.links.keys()].map((token) => `${BASE}/delta?$deltatoken=${token}`);
  }

  private page(folder: string, fields: ReadonlyArray<string>, from: number): HttpResponse {
    const all = this.messages.filter((m) => m.folder === folder);
    const whole: Record<string, (m: Message) => unknown> = {
      internetMessageId: (m) => Mailbox.key(m),
      receivedDateTime: () => '2026-12-24T20:30:00Z',
      isRead: () => true,
      isDraft: () => false,
      flag: () => ({ flagStatus: 'notFlagged' }),
      subject: (m) => m.subject,
    };
    const value = all.slice(from).map((m) => ({
      id: m.id,
      ...Object.fromEntries(fields.filter((f) => f in whole).map((f) => [f, whole[f]!(m)])),
    }));
    const token = `t${this.links.size + 1}`;
    this.links.set(token, { folder, fields, given: all.length });
    return json(200, { value, '@odata.deltaLink': `${BASE}/delta?$deltatoken=${token}` });
  }

  private answer(url: string): HttpResponse {
    const { pathname, searchParams } = new URL(url);
    const path = pathname.replace(/^\/v1\.0\/me\//, '');
    const token = searchParams.get('$deltatoken');
    if (path === 'delta' || (pathname === '/v1.0/delta' && token)) {
      const link = token ? this.links.get(token) : undefined;
      if (!link) return json(410, { error: { code: 'SyncStateNotFound' } });
      return this.page(link.folder, link.fields, link.given);
    }
    if (path === 'mailFolders') {
      return json(200, { value: FOLDERS.map(({ id, displayName }) => ({ id, displayName, childFolderCount: 0 })) });
    }
    const [, first, second, third] = /^mailFolders\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(path) ?? [];
    if (first && !second) {
      const folder = FOLDERS.find((f) => f.wellKnown === first);
      if (folder) return json(200, { id: folder.id, displayName: folder.displayName });
      if (WELL_KNOWN.includes(first)) return json(404, { error: { code: 'ErrorItemNotFound' } });
    }
    if (first && second === 'childFolders') return json(200, { value: [] });
    if (first && second === 'messages' && third === 'delta') {
      return this.page(first, (searchParams.get('$select') ?? '').split(','), 0);
    }
    const message = /^messages\/([^/]+)\/\$value$/.exec(path)?.[1];
    const found = this.messages.find((m) => m.id === message);
    if (found) {
      const bytes = new TextEncoder().encode(`Message-ID: ${Mailbox.key(found)}\r\nSubject: ${found.subject}\r\n\r\nHello.\r\n`);
      return { status: 200, body: '', bodyBytes: bytes, headers: {} };
    }
    throw new Error(`the stand-in mailbox has no answer for ${url}`);
  }
}

const token = { accessToken: 'tok', expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
const tokenProvider = {
  getToken: async () => token,
  refresh: async () => token,
  isTokenValid: () => true,
  getTokenStatus: () => ({ isValid: true, timeUntilExpiry: 3600 }),
} as unknown as TokenProvider;

/** The first request of a listing: the one that names its fields. */
const namesItsFields = (url: string): boolean => url.includes('/messages/delta?$select=');

/**
 * The listing as every release before 2026-12-24 made it: it did not hear what
 * it was asked for. So the cursors a pass through it stores are the ones a
 * migration of that time holds.
 */
const asBefore = (inner: SourceConnector): SourceConnector => ({
  listFolders: () => inner.listFolders(),
  listSince: (folder, cursor) => inner.listSince(folder, cursor),
  fetch: (item) => inner.fetch(item),
});

function world(marker: string | null) {
  const mailbox = new Mailbox();
  const graph = new GraphMailSource(tokenProvider, 'tenant-1', undefined, { httpClient: mailbox.client });
  const target = new MemoryTarget();
  const stores = { ledger: new MemoryLedger(), cursors: new MemoryCursorStore() };
  const pass = (source: SourceConnector = graph) =>
    runShadowPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      source: markedOnlyMail(source, marker),
      target,
      ...stores,
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
    });
  const copied = async (): Promise<string[]> => {
    const subjects: string[] = [];
    for await (const entry of target.listEntries()) subjects.push(mailbox.subjectOf(entry.naturalKey) ?? entry.naturalKey);
    return subjects.sort();
  };
  return { mailbox, graph, pass, copied };
}

/** The owner's mailbox of that evening, and one message that is not the test's. */
function theOwnersMail(mailbox: Mailbox): void {
  mailbox.add('id-inbox', 'Kies, klik, klaar');
  mailbox.add('id-sent', '[Ownpace-test] test mail');
  mailbox.add('id-inbox', 'RE: [ownpace-TEST] test mail');
}

describe('a test migration from a Microsoft account', () => {
  it('copies the mail whose subject carries the marker, an answer to it too, and nothing else', async () => {
    const { mailbox, pass, copied } = world(MARKER);
    theOwnersMail(mailbox);

    const result = await pass();

    expect(result.created).toBe(2);
    expect(await copied()).toEqual(['RE: [ownpace-TEST] test mail', '[Ownpace-test] test mail']);
    // Every listing of the pass asked Graph for the subject it picks by.
    const listings = mailbox.asked.filter(namesItsFields);
    expect(listings).toHaveLength(2);
    expect(listings.every((url) => url.endsWith(',subject'))).toBe(true);
  });

  it('finds them in a migration whose folders were last read without subjects, as every one was until then', async () => {
    const { mailbox, graph, pass, copied } = world(MARKER);
    theOwnersMail(mailbox);

    // What the owner saw: the pass ran, and no mail was found to copy.
    const before = await pass(asBefore(graph));
    expect(before.created).toBe(0);
    expect(await copied()).toEqual([]);
    const linksOfThen = mailbox.linksGiven();
    expect(linksOfThen).toHaveLength(2);

    // The next pass, with nothing new in the mailbox: both are copied.
    const next = await pass();
    expect(next.created).toBe(2);
    expect(await copied()).toEqual(['RE: [ownpace-TEST] test mail', '[Ownpace-test] test mail']);
    // The links of then were not asked: what they answer carries no subject.
    expect(mailbox.asked.filter((url) => linksOfThen.includes(url))).toEqual([]);

    // Once. A mail that arrives later is found from the links that reading ended on.
    mailbox.add('id-inbox', '[Ownpace-test] a second one');
    const sofar = mailbox.asked.length;
    const later = await pass();
    expect(later.created).toBe(1);
    expect(mailbox.asked.slice(sofar).filter(namesItsFields)).toEqual([]);
  });

  it('is the only one that has Graph read a subject: a migration that copies everything asks for none', async () => {
    const { mailbox, pass, copied } = world(null);
    theOwnersMail(mailbox);

    const result = await pass();

    expect(result.created).toBe(3);
    expect(await copied()).toHaveLength(3);
    const listings = mailbox.asked.filter(namesItsFields);
    expect(listings).toHaveLength(2);
    expect(listings.filter((url) => url.includes('subject'))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Every mail source, asked the same
// ---------------------------------------------------------------------------

/**
 * Each class that is a mail source, and where it is shown that a marker finds
 * its mail: that its listing carries a subject on what it lists, at least when
 * asked for titles (`ListOptions.titles`), or that it hands a listing on with
 * what it was asked.
 */
const WHERE_ITS_SUBJECTS_ARE_PROVEN: Readonly<Record<string, string>> = {
  GraphMailSource: 'asks for subjects when asked for titles: above, and graph-mail-source.unit.test.ts, "with titles"',
  ImapFlowSource: 'reads the envelope it fetches anyway: imapflow-source.unit.test.ts, "carries the subject from the envelope"',
  MailSourceWithGraphFallback: 'hands on what it was asked: its own unit test, "forwards the window to IMAP, and to Graph"',
  GmailFolderView: 'hands on what it was asked: gmail-source-factory.unit.test.ts, the listing with `since`',
  MarkedOnlyMail: 'the marker itself, which asks: above',
  MemorySource: 'a store for tests, which lists what a test gave it',
  SeededMailbox:
    'a mailbox in memory for the tests of the list of who writes (0188), which lists no mail at all; a test ' +
    "migration's marker on that list is MarkedOnlyMail's: a-wrapper-that-forgot-the-header-lines.unit.test.ts",
  Imap: 'a mailbox made for the tests of several emails with one Message-ID (0092 T17), which are never of a test migration',
  Graph: 'the same, which lists as Microsoft does',
};

const PACKAGES = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function sourcesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'dist' ? [] : sourcesIn(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

describe('every mail source the product has', () => {
  it('is named here with where a marker is shown to find its mail', () => {
    const found = sourcesIn(PACKAGES).flatMap((path) =>
      [...readFileSync(path, 'utf8').matchAll(/^(?:export )?class (\w+)[^{\n]*\bimplements\b[^{\n]*\bSourceConnector\b/gm)].map(
        (m) => `${m[1]} (${relative(PACKAGES, path)})`,
      ),
    );
    // Found by reading the tree: a pattern that finds none would prove nothing.
    expect(found).toContain('GraphMailSource (connectors/src/graph-mail-source.ts)');
    expect(found.map((line) => line.split(' ')[0]).sort()).toEqual(Object.keys(WHERE_ITS_SUBJECTS_ARE_PROVEN).sort());
  });
});
