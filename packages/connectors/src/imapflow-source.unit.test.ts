// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * `ImapFlowSource` against a fake imapflow client (workplan 0032 T1).
 *
 * The gate this connector passed before the 2026-08-06 cutover was
 * `imap-parity.integration.test.ts` (removed with `ImapSource`), which ran it
 * beside `ImapSource` against a live Stalwart and named every field they
 * disagreed about. These tests do the thing that harness could not: pin the
 * decisions that are ours rather than the server's, and pin them where a fake
 * can make the wrong answer reachable on demand.
 *
 * Four of them matter:
 *
 *   1. **Special-use comes from the server's LIST flags, never imapflow's
 *      name-based inference.** imapflow will happily decide that a folder
 *      called "Gelöschte Elemente" is `\Trash`. Believing it would change
 *      which folders `excludeSpecialUse` keeps out of the migration AND which
 *      folder the deletion signal reads as the owner's bin — an owner-visible
 *      scope change smuggled inside a client swap.
 *   2. **The natural key is produced by the SHARED helper.** Angle brackets
 *      kept when present, added when not, and an absent id counted as
 *      `unkeyable` rather than dropped.
 *   3. **The cursor arithmetic is `ImapSource`'s, exactly.** A resume filters
 *      `uid >= cursor.uidNext`; a UIDVALIDITY change falls back to a full scan;
 *      the next cursor is `max(uid) + 1`.
 *   4. **An empty mailbox is not fetched, and a failure is never an empty
 *      listing.** "This folder has no mail" and "this folder could not be
 *      read" are answers the sync loop treats very differently (hard rule 9).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { MailFolder } from '@openmig/shared';
import {
  HostInsideOurNetwork,
  refuseInternalAddresses,
  type ResolveAll,
} from '@openmig/shared/reachable-host';

/** One message as the fake server holds it. */
interface FakeMessage {
  uid: number;
  flags?: Set<string>;
  envelope?: { messageId?: string; subject?: string };
  internalDate?: Date;
  size?: number;
  source?: Buffer;
  /** Its MODSEQ, on a server with CONDSTORE (workplan 0171 §5.3). */
  modseq?: bigint;
}

/** What the fake server is configured to be, per test. */
let mailboxes: Array<{
  path: string;
  name: string;
  flags: Set<string>;
  specialUse?: string;
  delimiter?: string;
}>;
let messages: FakeMessage[];
let boxState: { uidValidity: bigint; uidNext: number; exists: number; highestModseq?: bigint };
let openable: boolean;
/** Every call the connector made, so a test can assert what was NOT called. */
let calls: string[];
/** Every mailbox the connector opened, and the options it opened it with. */
let opens: Array<{ how: 'mailboxOpen' | 'getMailboxLock'; path: string; options: unknown }>;
let connects: number;
let logouts: number;
/** Set to make the next N operations fail, e.g. to drive the auth-retry path. */
let failNextOperations: { count: number; error: Error } | null;
/** The options the LAST FakeImapFlow was constructed with, for TLS assertions. */
let lastOptions: Record<string, unknown> | undefined;
/** Whether the fake server answers SEARCH with NO (imapflow resolves `false`). */
let searchRefused: boolean;
/** The zone the fake server reads an internal date's DATE in, for SEARCH SINCE. */
let serverZoneHours: number;
/** Set to make connect() itself throw, e.g. a certificate refusal. */
let connectError: Error | null;
/** The 'error' handler the connector registered on the LAST client, if any. */
let lastErrorHandler: ((err: Error) => void) | undefined;

vi.mock('imapflow', () => {
  class FakeImapFlow {
    mailbox: unknown = false;
    public readonly options: Record<string, unknown>;
    constructor(options: Record<string, unknown>) {
      this.options = options;
      lastOptions = options;
      calls.push(`new(${String(options.host)}:${String(options.port)})`);
    }
    on(event: string, handler: (err: Error) => void): void {
      calls.push(`on(${event})`);
      if (event === 'error') lastErrorHandler = handler;
    }
    async connect(): Promise<void> {
      connects++;
      calls.push('connect');
      if (connectError) throw connectError;
    }
    async logout(): Promise<void> {
      logouts++;
      calls.push('logout');
    }
    close(): void {
      calls.push('close');
    }
    async list() {
      calls.push('list');
      maybeFail();
      return mailboxes;
    }
    async mailboxOpen(path: string, options?: unknown) {
      calls.push(`mailboxOpen(${path})`);
      opens.push({ how: 'mailboxOpen', path, options });
      if (!openable) throw new Error('NONEXISTENT');
      this.mailbox = { path, ...boxState };
      return this.mailbox;
    }
    async getMailboxLock(path: string, options?: unknown) {
      calls.push(`lock(${path})`);
      opens.push({ how: 'getMailboxLock', path, options });
      maybeFail();
      // What a server does with a name LIST marked `\Noselect`: a tagged NO.
      // Gmail answers exactly this for `[Gmail]`, and imapflow turns it into
      // the constant 'Command failed' with the facts on the error object.
      const listedAs = mailboxes.find((m) => m.path === path);
      if (listedAs && [...listedAs.flags].some((f) => f.toLowerCase() === '\\noselect')) {
        throw imapRefusal('NO', `[NONEXISTENT] Unknown Mailbox: ${path} (Failure)`, `SELECT "${path}"`);
      }
      if (!openable) throw new Error('NONEXISTENT');
      this.mailbox = { path, ...boxState };
      return { path, release: () => calls.push(`release(${path})`) };
    }
    async fetchAll(range: string, query: Record<string, unknown>, options?: { uid?: boolean; changedSince?: bigint }) {
      const since = options?.changedSince;
      calls.push(
        `fetchAll(${range},${Object.keys(query).sort().join('+')}${options?.uid ? ',uid' : ''}` +
          `${since !== undefined ? `,changedSince=${since}` : ''})`,
      );
      // CHANGEDSINCE, as a CONDSTORE server answers it: only what changed after.
      const changed = (m: FakeMessage) => since === undefined || (m.modseq !== undefined && m.modseq > since);
      if (!options?.uid) return messages.filter(changed);
      const wanted = uidsOf(range);
      return messages.filter((m) => wanted.has(m.uid) && changed(m));
    }
    /**
     * `UID SEARCH SINCE`, as a server answers it: the DATE of each message's
     * internal date, read in the server's zone (`serverZoneHours`), against
     * the date asked, with the time disregarded (RFC 3501 §6.4.4).
     */
    async search(query: { since?: Date }, options?: { uid?: boolean }) {
      calls.push(`search(since=${query.since?.toISOString().slice(0, 10)},uid=${String(options?.uid)})`);
      if (searchRefused) return false;
      const asked = query.since!.toISOString().slice(0, 10);
      return messages
        .filter((m) => {
          const local = new Date(m.internalDate!.getTime() + serverZoneHours * 3_600_000);
          return local.toISOString().slice(0, 10) >= asked;
        })
        .map((m) => m.uid);
    }
    async fetchOne(seq: string, query: Record<string, unknown>, options: Record<string, unknown>) {
      calls.push(`fetchOne(${seq},uid=${String(options.uid)})`);
      const found = messages.find((m) => String(m.uid) === seq);
      return found ?? false;
    }
  }
  return { ImapFlow: FakeImapFlow };
});

/** The UIDs an IMAP sequence set names, `3:5,9` → {3,4,5,9}. */
function uidsOf(range: string): Set<number> {
  const out = new Set<number>();
  for (const part of range.split(',')) {
    const [a, b] = part.split(':').map(Number);
    for (let uid = a!; uid <= (b ?? a!); uid++) out.add(uid);
  }
  return out;
}

function maybeFail(): void {
  if (failNextOperations && failNextOperations.count > 0) {
    failNextOperations.count--;
    throw failNextOperations.error;
  }
}

/**
 * An imapflow refusal, shaped exactly as the library builds one.
 *
 * `new Error('Command failed')` — one constant for every tagged NO and BAD —
 * with the facts hung on the object: `imap-flow.js` sets `responseStatus`,
 * `responseText` and `executedCommand` (the last already redacted, which is
 * why it is safe to show). Every test below that asserts a sentence asserts it
 * against THIS shape, so a library upgrade that moved a field would turn them
 * red rather than quietly restore "Command failed".
 */
function imapRefusal(status: 'NO' | 'BAD', text: string, command?: string): Error {
  const err = new Error('Command failed') as Error & {
    responseStatus?: string;
    responseText?: string;
    executedCommand?: string;
  };
  err.responseStatus = status;
  err.responseText = text;
  if (command) err.executedCommand = command;
  return err;
}

// Imported AFTER the mock is declared, the way vitest hoisting requires.
const { RemoteRefusal } = await import('@openmig/shared');
const { ImapFlowSource, isCertificateError, isSelectableFolder, imapRefusalDetail, packUids, searchSinceFor } =
  await import('./imapflow-source.ts');
const { decodeImapCursor: decodeSharedImapCursor } = await import('@openmig/shared');

function source(extra: Record<string, unknown> = {}) {
  return new ImapFlowSource({
    host: 'imap.test',
    port: 993,
    tls: true,
    auth: { user: 'source@dev.local', password: 'pw' },
    ...extra,
  } as ConstructorParameters<typeof ImapFlowSource>[0]);
}

const INBOX: MailFolder = { path: 'INBOX', name: 'INBOX', specialUse: 'inbox' };

/** A byte meter that only records — the semantics live in @openmig/shared. */
function fakeMeter() {
  const spends: Array<{ tenantId: string; provider: string; bytes: number }> = [];
  const state = {
    spentBytes: 0,
    ceilingBytes: 1000,
    remainingBytes: 1000,
    windowResetsAt: null,
  };
  return {
    spends,
    budget: {
      spend: async (tenantId: string, provider: string, bytes: number) => {
        spends.push({ tenantId, provider, bytes });
        return state;
      },
      state: async () => state,
    },
  };
}

beforeEach(() => {
  calls = [];
  opens = [];
  connects = 0;
  logouts = 0;
  openable = true;
  failNextOperations = null;
  lastOptions = undefined;
  connectError = null;
  lastErrorHandler = undefined;
  searchRefused = false;
  serverZoneHours = 0;
  mailboxes = [
    { path: 'INBOX', name: 'INBOX', flags: new Set(['\\HasNoChildren']) },
    { path: 'Sent', name: 'Sent', flags: new Set(['\\Sent']) },
  ];
  boxState = { uidValidity: 42n, uidNext: 10, exists: 0 };
  messages = [];
});

// =======================================================================
// 1. Special-use: the server's flags, not imapflow's guess
// =======================================================================

describe('special-use', () => {
  it('reads the roles the server actually advertised', async () => {
    const folders = await source().listFolders();
    expect(folders.map((f) => [f.path, f.specialUse])).toEqual([
      ['INBOX', 'normal'],
      ['Sent', 'sent'],
    ]);
  });

  it('IGNORES imapflow’s name-based inference', async () => {
    // imapflow infers a role from a LOCALISED FOLDER NAME when the server does
    // not advertise RFC 6154 — here it has decided a folder called "Gelöschte
    // Elemente" is the trash, with no server flag behind it.
    //
    // Believing that would change which folders `excludeSpecialUse` keeps out
    // of the migration, and would make a folder nobody classified as a bin
    // start being read as evidence the owner deleted things (§11.1). That is
    // an owner-visible scope change, and shipping it inside a client swap is
    // exactly what 0032's harness exists to prevent. So: `normal`.
    mailboxes = [
      { path: 'Gelöschte Elemente', name: 'Gelöschte Elemente', flags: new Set(), specialUse: '\\Trash' },
      { path: 'Verzonden', name: 'Verzonden', flags: new Set(), specialUse: '\\Sent' },
    ];
    const folders = await source().listFolders();
    expect(folders.map((f) => f.specialUse)).toEqual(['normal', 'normal']);
  });

  // 2026-12-23: a folder deleted in a mail program goes into Trash with its
  // mail and no role of its own, and was copied like any other.
  it('says which Trash or Spam a folder lies in, at any depth, and of no folder that only sounds like it', async () => {
    const box = (path: string, flags: string[] = [], delimiter = '.') => ({
      path,
      name: path.split(delimiter).at(-1)!,
      flags: new Set(flags),
      delimiter,
    });
    mailboxes = [
      box('INBOX'),
      box('INBOX.Prullenbak', ['\\Trash']),
      box('INBOX.Prullenbak.Oud'),
      box('INBOX.Prullenbak.Oud.2019'),
      box('INBOX.Prullenbak-archief'),
      // A container the pass never opens still says what is in it.
      box('INBOX.Spam', ['\\Junk', '\\Noselect']),
      box('INBOX.Spam.Nieuwsbrieven'),
      box('INBOX.Projecten.Trash'),
    ];
    const folders = await source().listFolders();
    expect(folders.map((f) => [f.path, f.specialUse, f.insideOf])).toEqual([
      ['INBOX', 'normal', undefined],
      ['INBOX.Prullenbak', 'trash', undefined],
      ['INBOX.Prullenbak.Oud', 'normal', 'trash'],
      ['INBOX.Prullenbak.Oud.2019', 'normal', 'trash'],
      ['INBOX.Prullenbak-archief', 'normal', undefined],
      ['INBOX.Spam.Nieuwsbrieven', 'normal', 'junk'],
      ['INBOX.Projecten.Trash', 'normal', undefined],
    ]);
  });

  it('falls back to INBOX when the server lists nothing but can open it', async () => {
    mailboxes = [];
    const folders = await source().listFolders();
    // An account with mail in it reported as empty is the failure hard rule 9
    // forbids, so a LIST that returns nothing is probed rather than believed.
    expect(folders).toEqual([{ path: 'INBOX', name: 'INBOX', specialUse: 'inbox' }]);
  });

  it('throws when the server lists nothing AND INBOX cannot be opened', async () => {
    mailboxes = [];
    openable = false;
    await expect(source().listFolders()).rejects.toThrow(/INBOX cannot be opened/);
  });
});

// =======================================================================
// 2. The natural key
// =======================================================================

describe('the natural key', () => {
  beforeEach(() => {
    boxState = { uidValidity: 42n, uidNext: 10, exists: 3 };
    messages = [
      { uid: 1, envelope: { messageId: '<plain@dev.local>' }, size: 10, internalDate: new Date(0) },
      { uid: 2, envelope: { messageId: 'unbracketed@dev.local' }, size: 20, internalDate: new Date(0) },
      { uid: 3, envelope: {}, size: 30, internalDate: new Date(0) },
    ];
  });

  it('keeps angle brackets, adds them when missing, and counts what has none', async () => {
    const listed = await source().listSince(INBOX);
    expect(listed.items.map((i) => i.messageId)).toEqual([
      // Verbatim. `MailItem.messageId` documents "including angle brackets as
      // received", and this is the string `naturalKeyForItem` hashes.
      '<plain@dev.local>',
      '<unbracketed@dev.local>',
      // Emitted with an EMPTY id rather than dropped: the sync derives one from
      // the body bytes and writes it in. Dropping it made such messages
      // invisible to both halves of the verification gate at once.
      '',
    ]);
    // And the customer is told how many of their messages we had to give an id
    // to, because we modified those messages.
    expect(listed.unkeyable).toBe(1);
  });

  it('counts an id that is empty inside its brackets as none', async () => {
    // An outside, read-only check of 2026-12-01 (RSK-01 F23). `<>` and `< >`
    // came back verbatim, and normalised to nothing they gave every such
    // message one shared natural key: only the first was ever copied.
    messages = [
      { uid: 1, envelope: { messageId: '<>' }, size: 10, internalDate: new Date(0) },
      { uid: 2, envelope: { messageId: '< >' }, size: 20, internalDate: new Date(0) },
      { uid: 3, envelope: { messageId: '<plain@dev.local>' }, size: 30, internalDate: new Date(0) },
    ];
    const listed = await source().listSince(INBOX);
    expect(listed.items.map((i) => i.messageId)).toEqual(['', '', '<plain@dev.local>']);
    expect(listed.unkeyable).toBe(2);
  });

  it('omits the unkeyable count entirely when there is nothing to report', async () => {
    messages = messages.slice(0, 1);
    boxState = { ...boxState, exists: 1 };
    const listed = await source().listSince(INBOX);
    // Absent, not zero — the same shape `ImapSource` returns, so the parity
    // harness compares like with like.
    expect(listed.unkeyable).toBeUndefined();
  });

  it('builds sourceRef as folder:uid, which is what fetch reads back', async () => {
    const listed = await source().listSince(INBOX);
    expect(listed.items.map((i) => i.sourceRef)).toEqual(['INBOX:1', 'INBOX:2', 'INBOX:3']);
  });

  it('carries flags, size and the internal date', async () => {
    messages = [
      {
        uid: 7,
        flags: new Set(['\\Seen', '\\Flagged']),
        envelope: { messageId: '<x@dev.local>' },
        internalDate: new Date('2026-08-06T10:00:00.000Z'),
        size: 512,
      },
    ];
    boxState = { ...boxState, exists: 1 };
    const [item] = (await source().listSince(INBOX)).items;
    expect([...item!.keywords].sort()).toEqual(['$flagged', '$seen']);
    expect(item!.receivedAt).toBe('2026-08-06T10:00:00.000Z');
    expect(item!.size).toBe(512);
  });

  it('carries the subject from the envelope it already fetched, and nothing when it has none (workplan 0162)', async () => {
    // imapflow hands the envelope's Subject over decoded (RFC 2047): what a
    // test migration's marker is matched against, before any body is read.
    messages = [
      { uid: 1, envelope: { messageId: '<a@example.test>', subject: 'Re: [Ownpace-test] Plan' }, size: 1, internalDate: new Date(0) },
      { uid: 2, envelope: { messageId: '<b@example.test>' }, size: 1, internalDate: new Date(0) },
    ];
    boxState = { ...boxState, exists: 2 };
    const listed = await source().listSince(INBOX);
    expect(listed.items[0]!.subject).toBe('Re: [Ownpace-test] Plan');
    expect(listed.items[1]).not.toHaveProperty('subject');
    // The listing asked for what it always asked for, and read no body.
    expect(calls).toContain('fetchAll(1:*,envelope+flags+internalDate+size+uid)');
    expect(calls.some((c) => c.startsWith('fetchOne'))).toBe(false);
  });
});

// =======================================================================
// 3. The cursor
// =======================================================================

describe('the cursor', () => {
  beforeEach(() => {
    boxState = { uidValidity: 42n, uidNext: 10, exists: 2 };
    messages = [
      { uid: 4, envelope: { messageId: '<a@dev.local>' }, size: 1, internalDate: new Date(0) },
      { uid: 9, envelope: { messageId: '<b@dev.local>' }, size: 1, internalDate: new Date(0) },
    ];
  });

  it('encodes UIDVALIDITY:maxUid+1, converting imapflow’s bigint', async () => {
    const listed = await source().listSince(INBOX);
    // imapflow types UIDVALIDITY as a bigint; the cursor is decimal text either
    // way. A `42n` leaking into the string would make every resume mis-parse.
    expect(listed.nextCursor.value).toBe('42:10');
  });

  it('resumes at uid >= the cursor, including the message AT the boundary', async () => {
    const listed = await source().listSince(INBOX, { value: '42:9' });
    // `>=`, not `>`. Off by one here silently skips exactly one message per
    // pass, forever.
    expect(listed.items.map((i) => i.sourceRef)).toEqual(['INBOX:9']);

    // AND THE CURSOR DOES NOT ADVANCE PAST IT — `42:9`, not `42:10`.
    //
    // That is `ImapSource`'s arithmetic reproduced exactly, quirk included:
    // it seeds `maxUidNext` from the CURSOR and only bumps on `uid > maxUidNext`,
    // so the highest message re-lists on every subsequent pass. Harmless (the
    // ledger skips it) and NOT fixed here on purpose: T1 is a client swap, and
    // a cursor that advanced differently is precisely the disagreement the
    // parity harness would report — correctly, since one of the two clients
    // would then be resuming from a different place than the other.
    //
    // This expectation was written as `42:10` first and the test caught it,
    // which is the only reason it is stated rather than assumed.
    expect(listed.nextCursor.value).toBe('42:9');
  });

  it('falls back to a full scan when UIDVALIDITY changed', async () => {
    const listed = await source().listSince(INBOX, { value: '41:9' });
    // The server re-numbered the mailbox, so the cursor's UIDs now name
    // different messages. Resuming from one would skip real mail.
    expect(listed.items.map((i) => i.sourceRef)).toEqual(['INBOX:4', 'INBOX:9']);
  });

  it('falls back to a full scan on a malformed cursor', async () => {
    const listed = await source().listSince(INBOX, { value: 'not-a-cursor' });
    expect(listed.items).toHaveLength(2);
  });
});

// =======================================================================
// 3a. Keywords kept in step: the known messages' flags (workplan 0171 §5.3)
// =======================================================================

describe('the known messages’ keywords (workplan 0171 §5.3)', () => {
  beforeEach(() => {
    boxState = { uidValidity: 42n, uidNext: 10, exists: 3 };
    messages = [
      { uid: 4, flags: new Set(['\\Seen', '\\Flagged']), envelope: { messageId: '<a@dev.local>' }, size: 1, internalDate: new Date(0), modseq: 50n },
      { uid: 5, flags: new Set(['$Junk']), envelope: { messageId: '<b@dev.local>' }, size: 1, internalDate: new Date(0), modseq: 120n },
      { uid: 9, flags: new Set(), envelope: { messageId: '<c@dev.local>' }, size: 1, internalDate: new Date(0), modseq: 130n },
    ];
  });

  it('returns the messages below the cursor as keywordChanges, never as items, from the one listing fetch', async () => {
    const listed = await source().listSince(INBOX, { value: '42:9' });
    expect(listed.items.map((i) => i.sourceRef)).toEqual(['INBOX:9']);
    expect(listed.keywordChanges?.map((i) => [i.sourceRef, i.keywords])).toEqual([
      ['INBOX:4', ['$seen', '$flagged']],
      ['INBOX:5', ['$junk']],
    ]);
    expect(calls.filter((c) => c.startsWith('fetchAll'))).toHaveLength(1);
  });

  it('reads no FLAGS as unread: the read state is always known', async () => {
    const listed = await source().listSince(INBOX, { value: '42:9' });
    expect(listed.items[0]!.keywords).toEqual([]);
    expect(listed.items[0]!.readStateUnknown).toBeUndefined();
  });

  it('without CONDSTORE compares every known message, and keeps no keyword cursor', async () => {
    const listed = await source().listSince(INBOX, { value: '42:9' }, { keywordCursor: { value: 'kw:42:100' } });
    expect(listed.keywordChanges).toHaveLength(2);
    expect(listed.nextKeywordCursor).toBeUndefined();
  });

  it('with CONDSTORE returns only the known messages changed since the keyword cursor, and the next one', async () => {
    boxState = { ...boxState, highestModseq: 130n };
    const listed = await source().listSince(INBOX, { value: '42:9' }, { keywordCursor: { value: 'kw:42:100' } });
    expect(listed.keywordChanges?.map((i) => i.sourceRef)).toEqual(['INBOX:5']);
    expect(listed.nextKeywordCursor).toEqual({ value: 'kw:42:130' });
    // The content cursor is untouched by it.
    expect(listed.nextCursor.value).toBe('42:9');
  });

  it('drops a keyword cursor kept under another UIDVALIDITY, and compares every known message', async () => {
    boxState = { ...boxState, highestModseq: 130n };
    const listed = await source().listSince(INBOX, { value: '42:9' }, { keywordCursor: { value: 'kw:41:100' } });
    expect(listed.keywordChanges?.map((i) => i.sourceRef)).toEqual(['INBOX:4', 'INBOX:5']);
    expect(listed.nextKeywordCursor).toEqual({ value: 'kw:42:130' });
  });

  it('asks a window’s known messages with CHANGEDSINCE where the server has CONDSTORE', async () => {
    boxState = { ...boxState, highestModseq: 130n };
    const since = new Date('1969-12-01T00:00:00Z');
    const listed = await source().listSince(INBOX, { value: '42:9' }, { since, keywordCursor: { value: 'kw:42:100' } });
    expect(calls).toContain('fetchAll(4:5,envelope+flags+internalDate+size+uid,uid,changedSince=100)');
    expect(listed.keywordChanges?.map((i) => i.sourceRef)).toEqual(['INBOX:5']);
    expect(listed.items.map((i) => i.sourceRef)).toEqual(['INBOX:9']);
  });

  /**
   * WHAT IS STILL HERE (2026-12-23). The full listing sees every message in the
   * folder, and dropped the ones below the cursor that had not changed. So the
   * sync loop read a mail in the bin as deleted while the same mail stood in
   * this folder, and never heard that it did.
   */
  it('names every message below the cursor as still here, changed or not, but one flagged as deleted', async () => {
    boxState = { ...boxState, highestModseq: 130n };
    messages.push({
      uid: 6,
      flags: new Set(['\\Seen', '\\DELETED']),
      envelope: { messageId: '<d@dev.local>' },
      size: 1,
      internalDate: new Date(0),
      modseq: 60n,
    });
    const listed = await source().listSince(INBOX, { value: '42:9' }, { keywordCursor: { value: 'kw:42:100' } });
    // Unchanged (a), changed (b), and the new one is handed over, not named.
    expect(listed.alsoHere).toEqual(['<a@dev.local>', '<b@dev.local>']);
    expect(listed.alsoHereAs, 'and each by its number (0092 T17)').toEqual(['INBOX:4', 'INBOX:5']);
    expect(listed.items.map((i) => i.messageId)).toEqual(['<c@dev.local>']);
    expect(calls.filter((c) => c.startsWith('fetchAll')), 'from the one listing fetch').toHaveLength(1);
  });

  /**
   * TWO LETTERS WITH ONE MESSAGE-ID (0092 T17, 2026-12-31): both named on every listing, whichever
   * pass listed them first, so that the second is not taken for the first.
   */
  it('names the messages that share a Message-ID, listed before or new, but one flagged as deleted', async () => {
    const twin = (uid: number, more: object = {}) => ({
      uid,
      flags: new Set<string>(),
      envelope: { messageId: '<scan@printer>' },
      size: uid,
      internalDate: new Date(0),
      modseq: 60n,
      ...more,
    });
    expect((await source().listSince(INBOX, { value: '42:9' })).sameIdHere, 'every Message-ID is one message’s').toBeUndefined();
    messages.push(twin(7), twin(8, { flags: new Set(['\\Deleted']) }), twin(11));
    const listed = await source().listSince(INBOX, { value: '42:9' });
    expect(listed.sameIdHere?.map((one) => [one.messageId, one.sourceRef, one.size])).toEqual([
      ['<scan@printer>', 'INBOX:7', 7],
      ['<scan@printer>', 'INBOX:11', 11],
    ]);
    const windowed = await source().listSince(INBOX, { value: '42:9' }, { since: new Date('1969-12-01T00:00:00Z') });
    expect(windowed.sameIdHere, 'a window does not see the whole folder').toBeUndefined();
  });

  it('says that it began again when the server has numbered the folder again', async () => {
    expect((await source().listSince(INBOX, { value: '42:9' })).startedOver).toBeUndefined();
    expect((await source().listSince(INBOX)).startedOver).toBeUndefined();
    expect((await source().listSince(INBOX, { value: '41:9' })).startedOver).toBe(true);
  });

  it('says so of an empty folder and of a first listing, and says nothing from a window', async () => {
    expect((await source().listSince(INBOX)).alsoHere).toEqual([]);
    const windowed = await source().listSince(INBOX, { value: '42:9' }, { since: new Date('1969-12-01T00:00:00Z') });
    expect(windowed.alsoHere, 'a window does not see the whole folder').toBeUndefined();
    messages = [];
    boxState = { ...boxState, exists: 0 };
    expect((await source().listSince(INBOX, { value: '42:9' })).alsoHere).toEqual([]);
  });

  it('passes over a known message with no Message-ID: it has no key to compare under', async () => {
    messages = [{ uid: 4, flags: new Set(['\\Seen']), envelope: {}, size: 1, internalDate: new Date(0) }];
    const listed = await source().listSince(INBOX, { value: '42:9' });
    expect(listed.keywordChanges).toBeUndefined();
    expect(listed.unkeyable).toBeUndefined();
  });
});

// =======================================================================
// 3b. The window: SEARCH SINCE, and a cursor that names it (workplan 0170)
// =======================================================================

describe('a listing with since (workplan 0170 §4.1)', () => {
  const DAY = 86_400_000;
  /** The window's start: a UTC midnight, as `windowSince` makes it. */
  const SINCE = new Date('2026-08-26T00:00:00Z');

  beforeEach(() => {
    boxState = { uidValidity: 42n, uidNext: 20, exists: 4 };
    messages = [
      { uid: 3, envelope: { messageId: '<old@dev.local>' }, size: 1, internalDate: new Date(SINCE.getTime() - 400 * DAY) },
      { uid: 7, envelope: { messageId: '<eve@dev.local>' }, size: 1, internalDate: new Date(SINCE.getTime() - 2 * 3_600_000) },
      { uid: 8, envelope: { messageId: '<edge@dev.local>' }, size: 1, internalDate: new Date(SINCE.getTime() + 30 * 60_000) },
      { uid: 9, envelope: { messageId: '<new@dev.local>' }, size: 1, internalDate: new Date(SINCE.getTime() + 60 * DAY) },
    ];
  });

  it('without since lists as it always did: every message, no SEARCH, a plain cursor', async () => {
    const listed = await source().listSince(INBOX);
    expect(listed.items.map((i) => i.sourceRef)).toEqual(['INBOX:3', 'INBOX:7', 'INBOX:8', 'INBOX:9']);
    expect(calls.some((c) => c.startsWith('search'))).toBe(false);
    expect(calls).toContain('fetchAll(1:*,envelope+flags+internalDate+size+uid)');
    expect(listed.nextCursor.value).toBe('42:20');
  });

  it('asks the server SEARCH SINCE a day early, and fetches only the UIDs it answered', async () => {
    const listed = await source().listSince(INBOX, undefined, { since: SINCE });
    expect(calls).toContain('search(since=2026-08-25,uid=true)');
    // By UID, as one packed set: never `1:*`, and never the 400-day-old one.
    expect(calls).toContain('fetchAll(7:9,envelope+flags+internalDate+size+uid,uid)');
    // The message from the evening before `since` is the margin's extra: a
    // source MAY return items before `since`, and the loop sets it aside.
    expect(listed.items.map((i) => i.sourceRef)).toEqual(['INBOX:7', 'INBOX:8', 'INBOX:9']);
  });

  it('never answers fewer when the server reads dates far west of UTC', async () => {
    // At UTC-12, a message received 00:30 UTC on `since`'s day is dated the
    // day before. Asking SINCE `since`'s own day would leave it out for good.
    serverZoneHours = -12;
    const listed = await source().listSince(INBOX, undefined, { since: SINCE });
    expect(listed.items.map((i) => i.sourceRef)).toContain('INBOX:8');
    expect(listed.items.map((i) => i.sourceRef)).toContain('INBOX:9');
  });

  it('searches from the UTC day before, whatever the time in since', () => {
    expect(searchSinceFor(new Date('2026-08-26T00:00:00Z')).toISOString()).toBe('2026-08-25T00:00:00.000Z');
    expect(searchSinceFor(new Date('2026-08-26T23:59:59Z')).toISOString()).toBe('2026-08-25T00:00:00.000Z');
    expect(searchSinceFor(new Date('2026-03-01T00:00:00Z')).toISOString()).toBe('2026-02-28T00:00:00.000Z');
  });

  it('an empty answer fetches nothing and lists nothing', async () => {
    messages = [messages[0]!];
    const listed = await source().listSince(INBOX, undefined, { since: SINCE });
    expect(listed.items).toEqual([]);
    expect(calls.some((c) => c.startsWith('fetchAll'))).toBe(false);
  });

  describe('a server that refuses SEARCH SINCE: the folder listed whole, the window kept by date', () => {
    // A refusal resolves `false` in imapflow. Read as "no messages" it would
    // end the folder's first copy with nothing copied (hard rule 9); thrown,
    // it failed the pass on a server that can list the folder perfectly well.
    // So the folder is listed whole and the window is kept here, by date.
    const refs = (listed: { items: ReadonlyArray<{ sourceRef: string }> }) => listed.items.map((i) => i.sourceRef);

    it('lists the same messages as a server that answers SINCE, never an empty window', async () => {
      const answered = await source().listSince(INBOX, undefined, { since: SINCE });
      calls = [];
      searchRefused = true;
      const refused = await source().listSince(INBOX, undefined, { since: SINCE });

      expect(refs(refused)).toEqual(refs(answered));
      expect(refs(refused)).toEqual(['INBOX:7', 'INBOX:8', 'INBOX:9']);
      expect(refused.items).toEqual(answered.items);
      expect(refused.nextCursor).toEqual(answered.nextCursor);
      // It asked, was refused, and listed the folder whole instead.
      expect(calls).toContain('search(since=2026-08-25,uid=true)');
      expect(calls).toContain('fetchAll(1:*,envelope+flags+internalDate+size+uid)');
    });

    it('resumes from a cursor inside the window the same way', async () => {
      const answered = await source().listSince(INBOX, { value: '42:8' }, { since: SINCE });
      searchRefused = true;
      const refused = await source().listSince(INBOX, { value: '42:8' }, { since: SINCE });

      expect(refs(refused)).toEqual(['INBOX:8', 'INBOX:9']);
      expect(refused.items).toEqual(answered.items);
      expect(refused.nextCursor).toEqual(answered.nextCursor);
    });

    it('answers nothing when nothing is inside the window, as the search would', async () => {
      messages = [messages[0]!];
      searchRefused = true;
      const listed = await source().listSince(INBOX, undefined, { since: SINCE });
      expect(listed.items).toEqual([]);
      expect(listed.nextCursor.value).toBe(`since:${SINCE.getTime()}:42:20`);
    });

    it('keeps a message whose date it cannot read, for the loop to date and decide', async () => {
      messages = [{ uid: 5, envelope: { messageId: '<nodate@dev.local>' }, size: 1, internalDate: undefined }];
      searchRefused = true;
      const listed = await source().listSince(INBOX, undefined, { since: SINCE });
      expect(refs(listed)).toEqual(['INBOX:5']);
    });
  });

  it('resumes from a plain cursor inside the window: only UIDs at or after it are fetched', async () => {
    const listed = await source().listSince(INBOX, { value: '42:9' }, { since: SINCE });
    expect(calls).toContain('fetchAll(9,envelope+flags+internalDate+size+uid,uid)');
    expect(listed.items.map((i) => i.sourceRef)).toEqual(['INBOX:9']);
  });

  it('copies nothing when the cursor is past every UID the search answered, and fetches only the window’s known messages, for their keywords', async () => {
    const listed = await source().listSince(INBOX, { value: '42:15' }, { since: SINCE });
    expect(listed.items).toEqual([]);
    // Workplan 0171 §5.4: the window's known messages are compared, so their
    // flags are fetched; nothing older than the window is (uid 3 is not asked).
    expect(calls.filter((c) => c.startsWith('fetchAll'))).toEqual([
      'fetchAll(7:9,envelope+flags+internalDate+size+uid,uid)',
    ]);
    expect(listed.keywordChanges?.map((i) => i.sourceRef)).toEqual(['INBOX:7', 'INBOX:8', 'INBOX:9']);
  });

  describe('the cursor rule: a window cursor never claims the older messages were seen', () => {
    it('names its window, so no reader of a plain IMAP cursor can take it for one', async () => {
      const listed = await source().listSince(INBOX, undefined, { since: SINCE });
      expect(listed.nextCursor.value).toBe(`since:${SINCE.getTime()}:42:20`);
      // Neither decoder in this repository reads it as `uidValidity:uidNext`.
      expect(decodeSharedImapCursor(listed.nextCursor)).toBeUndefined();
    });

    it('so an empty window names its window too', async () => {
      boxState = { uidValidity: 42n, uidNext: 20, exists: 0 };
      const listed = await source().listSince(INBOX, undefined, { since: SINCE });
      expect(listed.nextCursor.value).toBe(`since:${SINCE.getTime()}:42:20`);
    });

    it('is a full listing when a listing WITHOUT since is handed it: the older messages are not skipped', async () => {
      const windowed = await source().listSince(INBOX, undefined, { since: SINCE });
      calls = [];
      const full = await source().listSince(INBOX, windowed.nextCursor);
      expect(full.items.map((i) => i.sourceRef)).toEqual(['INBOX:3', 'INBOX:7', 'INBOX:8', 'INBOX:9']);
      expect(calls).toContain('fetchAll(1:*,envelope+flags+internalDate+size+uid)');
      // And what that full listing returns is a plain cursor again.
      expect(full.nextCursor.value).toBe('42:20');
    });

    it('is not honoured by a WIDER window either', async () => {
      const cursor = { value: `since:${SINCE.getTime()}:42:9` };
      const wider = await source().listSince(INBOX, cursor, { since: new Date(SINCE.getTime() - 400 * DAY - DAY) });
      expect(wider.items.map((i) => i.sourceRef)).toEqual(['INBOX:3', 'INBOX:7', 'INBOX:8', 'INBOX:9']);
    });

    it('is honoured by the same window, which is how a 90-day migration resumes', async () => {
      const listed = await source().listSince(INBOX, { value: `since:${SINCE.getTime()}:42:9` }, { since: SINCE });
      expect(listed.items.map((i) => i.sourceRef)).toEqual(['INBOX:9']);
      expect(listed.nextCursor.value).toBe(`since:${SINCE.getTime()}:42:9`);
    });

    it('a plain cursor handed to a window listing comes back as a window cursor', async () => {
      const listed = await source().listSince(INBOX, { value: '42:5' }, { since: SINCE });
      expect(listed.nextCursor.value.startsWith(`since:${SINCE.getTime()}:`)).toBe(true);
    });

    it('a window cursor from another UIDVALIDITY is a full window search', async () => {
      const listed = await source().listSince(INBOX, { value: `since:${SINCE.getTime()}:41:9` }, { since: SINCE });
      expect(listed.items.map((i) => i.sourceRef)).toEqual(['INBOX:7', 'INBOX:8', 'INBOX:9']);
    });
  });
});

describe('packUids', () => {
  it('writes consecutive runs as ranges, in order, once each', () => {
    expect(packUids([9, 3, 4, 5, 7, 5])).toBe('3:5,7,9');
    expect(packUids([1])).toBe('1');
    expect(packUids([2, 3])).toBe('2:3');
  });
});

// =======================================================================
// 4. Empty is not the same as broken
// =======================================================================

describe('an empty mailbox', () => {
  it('is not fetched at all, and still returns a usable cursor', async () => {
    boxState = { uidValidity: 42n, uidNext: 5, exists: 0 };
    const listed = await source().listSince(INBOX);
    expect(listed.items).toEqual([]);
    // `1:*` against zero messages errors on some servers and returns nothing on
    // others. A thrown error would read as "this folder could not be listed",
    // which the sync loop treats very differently from "this folder is empty".
    expect(calls.some((c) => c.startsWith('fetchAll'))).toBe(false);
    expect(listed.nextCursor.value).toBe('42:5');
  });

  it('surfaces a listing failure rather than reporting no messages', async () => {
    failNextOperations = { count: 1, error: new Error('server said NO') };
    await expect(source().listSince(INBOX)).rejects.toThrow(/server said NO/);
  });
});

// =======================================================================
// 4b. Read-only: EXAMINE, never SELECT (workplan 0149 T5)
// =======================================================================

describe('every mailbox is opened read-only', () => {
  it('passes readOnly to all four opens, so imapflow sends EXAMINE', async () => {
    // imapflow sends SELECT unless it is told `readOnly`. A SELECTed mailbox
    // accepts STORE and EXPUNGE, and a CLOSE expunges it; an EXAMINEd one
    // refuses both, and its CLOSE removes nothing. Nothing here sends those
    // today, which is this code's own discipline. EXAMINE is the server's.
    boxState = { uidValidity: 42n, uidNext: 10, exists: 1 };
    messages = [{ uid: 7, envelope: { messageId: '<a@dev.local>' }, size: 4, source: Buffer.from('body') }];

    await source().measureMailbox(); // one lock per listed folder
    await source().listSince(INBOX); // one lock
    await source().fetch({
      messageId: '<a@dev.local>',
      folder: INBOX,
      keywords: [],
      receivedAt: '2026-08-06T10:00:00.000Z',
      size: 4,
      sourceRef: 'INBOX:7',
    }); // one lock
    mailboxes = [];
    await source().listFolders(); // the INBOX fallback's mailboxOpen

    expect(new Set(opens.map((o) => o.how))).toEqual(new Set(['mailboxOpen', 'getMailboxLock']));
    expect(opens.length, 'measure (2), listing, fetch and the fallback').toBe(5);
    for (const open of opens) {
      expect(open.options, `${open.how}(${open.path})`).toEqual({ readOnly: true });
    }
  });
});

// =======================================================================
// 5. Fetching bytes
// =======================================================================

describe('fetch', () => {
  const item = {
    messageId: '<a@dev.local>',
    folder: INBOX,
    keywords: [],
    receivedAt: '2026-08-06T10:00:00.000Z',
    size: 4,
    sourceRef: 'INBOX:7',
  };

  it('reads the UID out of sourceRef and returns the bytes verbatim', async () => {
    const bytes = Buffer.from('From: a\r\n\r\nbody');
    messages = [{ uid: 7, source: bytes }];
    const raw = await source().fetch(item);
    expect(raw.rfc822).toBe(bytes);
    // By UID, not by sequence number: a sequence number changes when anything
    // ahead of it is expunged, so fetching by one would return a different
    // message than the listing named.
    expect(calls).toContain('fetchOne(7,uid=true)');
  });

  it('retries a message that is not there yet, then gives up loudly', async () => {
    messages = [];
    await expect(source().fetch(item)).rejects.toThrow(/Message not found: INBOX:7/);
    // Three attempts, matching `ImapSource` — the race belongs to the server
    // (a message APPENDed moments ago), not to the client library.
    expect(calls.filter((c) => c.startsWith('fetchOne'))).toHaveLength(3);
  });

  it('refuses a message whose bytes did not arrive', async () => {
    messages = [{ uid: 7 }];
    // Returning an empty buffer would copy a zero-byte message and count it a
    // success — the worst thing this method could do.
    await expect(source().fetch(item)).rejects.toThrow(/No body found/);
  });

  it('releases the mailbox lock even when the fetch fails', async () => {
    messages = [];
    await expect(source().fetch(item)).rejects.toThrow(/Message not found: INBOX:7/);
    expect(calls).toContain('release(INBOX)');
  });

  // The daily download meter (workplan 0090 T3). Counted on FETCH, with the
  // body's actual length — the provider's cap is on what it sent, so this is
  // the one place the number is true.
  describe('the download meter', () => {
    it('spends the meter with the fetched body length, under the configured key', async () => {
      const bytes = Buffer.from('From: a\r\n\r\na longer body than the listing said');
      messages = [{ uid: 7, source: bytes }];
      const meter = fakeMeter();
      const s = source({
        byteMeter: { budget: meter.budget, tenantId: 'tenant-1', provider: 'gmail-imap' },
      });
      await s.fetch(item);
      expect(meter.spends).toEqual([
        { tenantId: 'tenant-1', provider: 'gmail-imap', bytes: bytes.length },
      ]);
    });

    it('spends NOTHING without a meter — a server with no ceiling gets no invented cap', async () => {
      messages = [{ uid: 7, source: Buffer.from('From: a\r\n\r\nbody') }];
      await expect(source().fetch(item)).resolves.toBeDefined();
    });

    it('does not spend on a fetch that failed — no bytes arrived to count', async () => {
      messages = [{ uid: 7 }];
      const meter = fakeMeter();
      const s = source({
        byteMeter: { budget: meter.budget, tenantId: 'tenant-1', provider: 'gmail-imap' },
      });
      await expect(s.fetch(item)).rejects.toThrow(/No body found/);
      expect(meter.spends).toEqual([]);
    });

    it('does not spend on a listing — bodies are what the meter counts', async () => {
      const meter = fakeMeter();
      const s = source({
        byteMeter: { budget: meter.budget, tenantId: 'tenant-1', provider: 'gmail-imap' },
      });
      await s.listFolders();
      expect(meter.spends).toEqual([]);
    });
  });
});

// =======================================================================
// 6. Connections and tokens
// =======================================================================

describe('the connection', () => {
  it('logs out after a successful operation', async () => {
    await source().listFolders();
    expect(connects).toBe(1);
    expect(logouts).toBe(1);
  });

  it('logs out after a failed one, without replacing the error', async () => {
    failNextOperations = { count: 1, error: new Error('LIST exploded') };
    await expect(source().listFolders()).rejects.toThrow(/LIST exploded/);
    // A logout that swallowed the real error would leave the operator with a
    // meaningless message about a socket (hard rule 9).
    expect(logouts).toBe(1);
  });

  it('refreshes the token ONCE on an auth failure and retries', async () => {
    let refreshes = 0;
    failNextOperations = { count: 1, error: new Error('AUTHENTICATIONFAILED') };
    const folders = await source({
      authType: 'XOAUTH2',
      tokenProvider: {
        getToken: async () => ({ accessToken: 'tok', expiresAt: new Date().toISOString() }),
        refresh: async () => {
          refreshes++;
          return { accessToken: 'tok2', expiresAt: new Date().toISOString() };
        },
      },
    }).listFolders();

    expect(refreshes).toBe(1);
    expect(folders).toHaveLength(2);
    // Once, deliberately: a token still rejected after a refresh is a
    // configuration problem, and looping turns a clear failure into a slow one.
    expect(connects).toBe(2);
  });

  it('does not retry an auth failure when there is no token provider', async () => {
    failNextOperations = { count: 5, error: new Error('AUTHENTICATIONFAILED') };
    await expect(source().listFolders()).rejects.toThrow(/AUTHENTICATIONFAILED/);
    expect(connects).toBe(1);
  });

  it('passes the configured host, port and TLS through', async () => {
    await source().listFolders();
    expect(calls[0]).toBe('new(imap.test:993)');
  });
});

// =======================================================================
// 6. Certificate verification: on unless the mapping says otherwise
// =======================================================================

describe('certificate verification', () => {
  /**
   * Until 2026-08-09 the connector hardcoded `rejectUnauthorized: false` for
   * EVERY connection — the comment beside it justified the hole as matching
   * the 0032 parity reference's trust model, and the reference had already
   * been deleted. A production IMAP connection carrying a customer's password
   * or OAuth token accepted any certificate, so a machine in the middle could
   * answer as outlook.office365.com and collect either.
   *
   * The dav-target already defaulted to `?? true`; these pin the source
   * agreeing with it, and pin the opt-out being an opt-out rather than the
   * ambient state.
   */
  it('verifies by default — no config, no opt-out', async () => {
    await source().listFolders();
    expect((lastOptions?.tls as { rejectUnauthorized?: boolean }).rejectUnauthorized).toBe(true);
  });

  it('honours an explicit rejectUnauthorized: false, which is how dev servers opt out', async () => {
    await source({ rejectUnauthorized: false }).listFolders();
    expect((lastOptions?.tls as { rejectUnauthorized?: boolean }).rejectUnauthorized).toBe(false);
  });

  it('names tlsVerify when the certificate is refused, keeping the original error', async () => {
    // The rule-9 half: a verification failure against a self-signed dev box
    // must point at the knob, or it reads as a network fault — the same
    // misread the port-based TLS deduction produced.
    const certErr = Object.assign(new Error('self-signed certificate'), {
      code: 'DEPTH_ZERO_SELF_SIGNED_CERT',
    });
    connectError = certErr;
    const err = await source().listFolders().then(
      () => undefined,
      (e: Error) => e,
    );
    expect(err).toBeDefined();
    expect(err!.message).toContain('failed verification');
    expect(err!.message).toContain('"tlsVerify": false');
    // The original text survives inside the new message — recognising an
    // error must never replace it (hard rule 9).
    expect(err!.message).toContain('self-signed certificate');
    expect((err as Error & { cause?: unknown }).cause).toBe(certErr);
  });

  it('does not dress an ordinary connect failure up as a certificate problem', async () => {
    connectError = new Error('connect ECONNREFUSED 127.0.0.1:993');
    await expect(source().listFolders()).rejects.toThrow(/ECONNREFUSED/);
    // And specifically NOT the certificate wording, which would send the
    // operator to a TLS knob for a server that simply is not there.
    await expect(source().listFolders()).rejects.not.toThrow(/tlsVerify/);
  });
});

describe('isCertificateError', () => {
  it('recognises the OpenSSL verify codes', () => {
    for (const code of ['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'CERT_HAS_EXPIRED']) {
      expect(isCertificateError(Object.assign(new Error('x'), { code })), code).toBe(true);
    }
  });

  it('recognises the message forms imapflow re-wraps', () => {
    expect(isCertificateError(new Error('unable to verify the first certificate'))).toBe(true);
    expect(isCertificateError(new Error('self signed certificate'))).toBe(true);
  });

  it('does NOT match auth failures or plain refusals', () => {
    // An IMAP banner can contain the word "certificate"; matching broadly
    // would point operators at the wrong knob. These are the two neighbours
    // it must never absorb.
    expect(isCertificateError(new Error('AUTHENTICATIONFAILED'))).toBe(false);
    expect(isCertificateError(new Error('connect ECONNREFUSED'))).toBe(false);
    expect(isCertificateError('not even an error')).toBe(false);
  });
});

// =======================================================================
// 7. A dying socket must not take the process with it
// =======================================================================

describe('socket-level errors', () => {
  /**
   * 2026-08-09, 02:46, on a real laptop: the lid closed, the network died
   * mid-write, imapflow emitted 'error' (ECONNABORTED) with no listener, and
   * Node's rule for an unlistened 'error' event killed the whole appliance --
   * exit 1, Task Scheduler's retries burned while the machine slept, dead
   * until a human noticed. On a laptop a dropped socket is not an edge case;
   * it is what closing the lid does.
   */
  it('registers an error listener on every connection it opens', async () => {
    await source().listFolders();
    // The listener existing IS the fix: with it, Node delivers the error to
    // us instead of crashing the process.
    expect(lastErrorHandler).toBeDefined();
  });

  it('survives the error firing, and keeps working afterwards', async () => {
    const s = source();
    await s.listFolders();
    // The exact error from the crash log.
    expect(() =>
      lastErrorHandler!(Object.assign(new Error('write ECONNABORTED'), { code: 'ECONNABORTED' })),
    ).not.toThrow();
    // The connector is per-call, so the next call simply opens a new
    // connection -- nothing latched into a broken state.
    await expect(s.listFolders()).resolves.toHaveLength(2);
  });
});

describe('measureMailbox — how much mail, cheaply and honestly (2026-09-02)', () => {
  it('sums every size when the folder fits the sample: exact, and said so', async () => {
    boxState = { uidValidity: 42n, uidNext: 10, exists: 3 };
    messages = [
      { uid: 1, size: 100 },
      { uid: 2, size: 200 },
      { uid: 3, size: 300 },
    ];
    const m = await source().measureMailbox();
    expect(m).toEqual({ folders: mailboxes.length, messages: 3 * mailboxes.length, bytes: 600 * mailboxes.length, estimated: false });
    // The whole folder, by sequence, sizes only — no envelope, no flags.
    expect(calls).toContain('fetchAll(1:*,size)');
  });

  it('samples the NEWEST messages when the folder is larger than the sample, and marks the bytes as estimated', async () => {
    boxState = { uidValidity: 42n, uidNext: 10, exists: 1000 };
    messages = [
      { uid: 998, size: 1000 },
      { uid: 999, size: 3000 },
    ];
    const m = await source().measureMailbox({ sampleSize: 2 });
    // The tail of the mailbox: 999:* on 1000 messages.
    expect(calls).toContain('fetchAll(999:*,size)');
    // Average of the sample (2000) times what exists (1000), per folder.
    expect(m.bytes).toBe(2_000_000 * mailboxes.length);
    expect(m.messages).toBe(1000 * mailboxes.length);
    expect(m.estimated).toBe(true);
  });

  it('measures the folders it is GIVEN, without listing — a view over the mailbox decides what counts', async () => {
    boxState = { uidValidity: 42n, uidNext: 10, exists: 2 };
    messages = [
      { uid: 1, size: 10 },
      { uid: 2, size: 20 },
    ];
    const m = await source().measureMailbox({
      folders: [{ path: 'Only/This', name: 'This' } as MailFolder],
    });
    expect(m).toEqual({ folders: 1, messages: 2, bytes: 30, estimated: false });
    expect(calls).toContain('lock(Only/This)');
    expect(calls).not.toContain('list');
  });

  it('an empty folder counts as nothing and is never fetched', async () => {
    boxState = { uidValidity: 42n, uidNext: 1, exists: 0 };
    const m = await source().measureMailbox();
    expect(m.messages).toBe(0);
    expect(m.bytes).toBe(0);
    expect(m.estimated).toBe(false);
    expect(calls.some((c) => c.startsWith('fetchAll'))).toBe(false);
  });
});

// =======================================================================
// 8. A container is not a folder, and a refusal says what the server said
//    (2026-09-03, the owner's Gmail: `Command failed`, four screens deep)
// =======================================================================

/**
 * WHAT HAPPENED. A Google account whose Test reported 29 folders measured
 * nothing and scanned nothing: both answered `Command failed` and named
 * neither the folder nor the reason. Gmail lists `[Gmail]` as
 * `\HasChildren \Noselect` — the container its labels hang under — and every
 * consumer that OPENS what `listFolders` returns walked straight into it.
 * Two defects, one screen: a container offered as a folder, and imapflow's one
 * constant string standing in for everything a server can refuse.
 */
describe('a container is not a folder', () => {
  /** Gmail's own LIST answer, in the shape the fake server holds. */
  const gmailShape = () => {
    mailboxes = [
      { path: 'INBOX', name: 'INBOX', flags: new Set(['\\HasNoChildren']) },
      { path: '[Gmail]', name: '[Gmail]', flags: new Set(['\\HasChildren', '\\Noselect']) },
      { path: '[Gmail]/Sent Mail', name: 'Sent Mail', flags: new Set(['\\Sent']) },
    ];
  };

  it('leaves a \\Noselect container out of the listing, on the server’s own word', async () => {
    gmailShape();
    const folders = await source().listFolders();
    expect(folders.map((f) => f.path)).toEqual(['INBOX', '[Gmail]/Sent Mail']);
  });

  it('leaves a \\NonExistent name out too (RFC 5258)', async () => {
    mailboxes = [
      { path: 'INBOX', name: 'INBOX', flags: new Set(['\\HasNoChildren']) },
      { path: 'Gone', name: 'Gone', flags: new Set(['\\NonExistent']) },
    ];
    const folders = await source().listFolders();
    expect(folders.map((f) => f.path)).toEqual(['INBOX']);
  });

  it('never opens one while measuring — the failure the owner met', async () => {
    gmailShape();
    const measured = await source().measureMailbox();
    expect(calls).not.toContain('lock([Gmail])');
    expect(calls).toContain('lock(INBOX)');
    // Counted over what can be opened, so the folder count is honest too.
    expect(measured.folders).toBe(2);
  });

  it('never opens one while listing a folder’s mail either', async () => {
    gmailShape();
    const folders = await source().listFolders();
    for (const folder of folders) await source().listSince(folder);
    expect(calls).not.toContain('lock([Gmail])');
  });

  it('falls back to INBOX when the server lists containers ONLY', async () => {
    mailboxes = [{ path: 'Archive', name: 'Archive', flags: new Set(['\\Noselect']) }];
    const folders = await source().listFolders();
    // A LIST of nothing but containers is a LIST of nothing this connector can
    // read, so it is probed rather than believed — the same rule the empty
    // LIST already had.
    expect(folders).toEqual([{ path: 'INBOX', name: 'INBOX', specialUse: 'inbox' }]);
  });

  it('reads the flags case-insensitively, the way IMAP defines them', () => {
    expect(isSelectableFolder(['\\NOSELECT'])).toBe(false);
    expect(isSelectableFolder(['\\noselect'])).toBe(false);
    expect(isSelectableFolder(['\\HasChildren'])).toBe(true);
    expect(isSelectableFolder(undefined)).toBe(true);
  });
});

describe('a refusal says what the server said', () => {
  it('replaces imapflow’s one constant with the server’s own sentence', async () => {
    failNextOperations = {
      count: 1,
      error: imapRefusal('NO', '[OVERQUOTA] Not enough disk space', 'APPEND "INBOX"'),
    };
    // "Command failed" is what a mailbox that does not exist, a quota refusal
    // and an expired token all used to read as (hard rule 9).
    await expect(source().listFolders()).rejects.toThrow(/OVERQUOTA\] Not enough disk space/);
  });

  it('names the command that drew it, so the folder is in the sentence', async () => {
    failNextOperations = {
      count: 1,
      error: imapRefusal('NO', '[NONEXISTENT] Unknown Mailbox: [Gmail] (Failure)', 'SELECT "[Gmail]"'),
    };
    await expect(source().listFolders()).rejects.toThrow(/SELECT "\[Gmail\]"/);
  });

  it('keeps the original error as the cause', async () => {
    const original = imapRefusal('BAD', 'Could not parse command');
    failNextOperations = { count: 1, error: original };
    await expect(source().listFolders()).rejects.toMatchObject({ cause: original });
  });

  it('leaves an ordinary error exactly as it was', async () => {
    failNextOperations = { count: 1, error: new Error('LIST exploded') };
    await expect(source().listFolders()).rejects.toThrow(/^LIST exploded$/);
    failNextOperations = { count: 1, error: new Error('LIST exploded') };
    await expect(source().listFolders()).rejects.not.toBeInstanceOf(RemoteRefusal);
  });

  it('carries the NO line as its part, and not the command we sent (0136 T3)', async () => {
    failNextOperations = {
      count: 1,
      error: imapRefusal('NO', '[NONEXISTENT] Unknown Mailbox: [Gmail] (Failure)', 'SELECT "[Gmail]"'),
    };
    const refused = await source().listFolders().catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(RemoteRefusal);
    expect(refused).toMatchObject({
      protocol: 'imap',
      status: undefined,
      providerWords: 'NO [NONEXISTENT] Unknown Mailbox: [Gmail] (Failure)',
    });
    // The message the operator reads is the one it always was.
    expect((refused as Error).message).toBe(
      'The IMAP server refused: NO [NONEXISTENT] Unknown Mailbox: [Gmail] (Failure) (in answer to: SELECT "[Gmail]")',
    );
  });

  it('answers undefined for anything that is not one of imapflow’s refusals', () => {
    expect(imapRefusalDetail(new Error('Command failed'))).toBeUndefined();
    expect(imapRefusalDetail('not an error')).toBeUndefined();
  });

  it('refreshes the token when the auth failure is in the response CODE', async () => {
    // The case the retry exists for, and the one it never reached: an XOAUTH2
    // token the server stopped accepting arrives as a tagged NO whose message
    // is the constant, with AUTHENTICATIONFAILED on the response text.
    let refreshes = 0;
    failNextOperations = {
      count: 1,
      error: imapRefusal(
        'NO',
        '[AUTHENTICATIONFAILED] Invalid credentials (Failure)',
        'AUTHENTICATE XOAUTH2 "(* value hidden *)"',
      ),
    };
    const folders = await source({
      authType: 'XOAUTH2',
      tokenProvider: {
        getToken: async () => ({ accessToken: 'tok', expiresAt: new Date().toISOString() }),
        refresh: async () => {
          refreshes++;
          return { accessToken: 'tok2', expiresAt: new Date().toISOString() };
        },
      },
    }).listFolders();
    expect(refreshes).toBe(1);
    expect(folders).toHaveLength(2);
  });
});

// =======================================================================
describe('a host we are asked to reach (0136 T1)', () => {
  /**
   * On managed, the host a tenant typed is resolved and checked before
   * anything is opened, and imapflow connects to the checked address with the
   * typed name kept for TLS. On the appliance the rule is off and the host
   * goes through as typed. The rule itself is pinned in `@openmig/shared`;
   * these pin that this client asks it, and connects where it answers.
   */
  let release: (() => void) | undefined;
  afterEach(() => {
    release?.();
    release = undefined;
  });
  const resolveTo =
    (address: string): ResolveAll =>
    async () => [{ address, family: 4 }];

  it('connects to the host as typed while the rule is off, as the appliance does', async () => {
    await source().listFolders();
    expect(lastOptions?.host).toBe('imap.test');
    expect(lastOptions).not.toHaveProperty('servername');
  });

  it('connects to the checked address, with the typed name kept for TLS', async () => {
    release = refuseInternalAddresses({ resolve: resolveTo('203.0.113.10') });
    await source().listFolders();
    expect(lastOptions?.host).toBe('203.0.113.10');
    expect(lastOptions?.servername).toBe('imap.test');
  });

  it('refuses a name that resolves inside our network, before a socket or a token', async () => {
    release = refuseInternalAddresses({ resolve: resolveTo('10.1.2.3') });
    let tokens = 0;
    const refused = source({
      authType: 'XOAUTH2',
      tokenProvider: {
        getToken: async () => {
          tokens++;
          return { accessToken: 'tok', expiresAt: new Date().toISOString() };
        },
        refresh: async () => ({ accessToken: 'tok2', expiresAt: new Date().toISOString() }),
      },
    }).listFolders();
    await expect(refused).rejects.toBeInstanceOf(HostInsideOurNetwork);
    expect(lastOptions).toBeUndefined();
    expect(connects).toBe(0);
    expect(tokens).toBe(0);
  });

  it('refuses an internal address typed as one, and names it as typed', async () => {
    release = refuseInternalAddresses({ resolve: resolveTo('203.0.113.10') });
    await expect(source({ host: '127.0.0.1' }).listFolders()).rejects.toThrow(
      /^127\.0\.0\.1 is an address inside this service's own network/,
    );
    expect(lastOptions).toBeUndefined();
  });
});
