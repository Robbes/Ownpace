// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE SCAN THAT MAKES THE LIST OF WHO WRITES (workplan 0188 T4; ADR-0056).
 *
 * The engine on a seeded mailbox and a store in memory: which folders it
 * reads and with which names, that it writes each part with its cursor, that
 * every way out ends the scan on the row with its reason, and that a scan
 * started again counts nothing twice. The same engine on a real database is
 * `a-scan-started-twice-counts-once.integration.test.ts`.
 */

import { describe, expect, it } from 'vitest';
import {
  CredentialRefusalError,
  HEADER_LINES_READ,
  MailReadRefused,
  RemoteRefusal,
  namesItIsAbout,
  SCAN_PART,
  SCAN_STOPPED_BECAUSE,
  mergeTallies,
  type MailFolder,
  type ScanStoppedBecause,
  type SenderTally,
  type SourceConnector,
  type StoredCorrespondentList,
} from '@openmig/shared';
import {
  SourceCannotReadHeaderLines,
  scanCorrespondents,
  stopIsAnAnswer,
  stoppedBecauseOf,
  type CorrespondentScanStore,
} from './correspondent-scan.ts';
import { SeededMailbox, accountMail, newsletter, personalMail, seeded } from './__testing__/who-writes-fakes.ts';

const NOW = new Date('2026-12-25T23:00:00.000Z');
const LATER = new Date('2026-12-25T23:50:00.000Z');

/** The store in memory: the row, the senders by key, and every call made. */
class MemoryStore implements CorrespondentScanStore {
  list: StoredCorrespondentList | null;
  senders = new Map<string, SenderTally>();
  ended: Array<{ state: string; because?: ScanStoppedBecause }> = [];
  parts: Array<{ folder: string; cursor: string; messagesRead: number; folderDone: boolean }> = [];
  recounts = 0;
  /** Take the yes back before this many parts were written. */
  yesGoesAfterParts = Number.POSITIVE_INFINITY;

  constructor(consented = true) {
    this.list = consented
      ? {
          anchorId: 'm',
          of: 'migration',
          consentedBy: 'p',
          consentedAt: NOW,
          notice: 'n',
          periodFrom: null,
          scanState: 'queued',
          scanStartedAt: NOW,
          scanTouchedAt: NOW,
          scanEndedAt: null,
          foldersTotal: null,
          foldersRead: 0,
          messagesRead: 0,
          stoppedBecause: null,
          folderCursors: {},
          stampCounts: {},
        }
      : null;
  }

  /** Who stamped each part's messages, as the engine handed it over. */
  readonly stamps: Array<Record<string, number>> = [];

  async begin(scan: { now: Date; periodFrom: Date; foldersTotal: number }) {
    if (this.list === null) return null;
    this.list = {
      ...this.list,
      scanState: 'reading',
      periodFrom: this.list.periodFrom ?? scan.periodFrom,
      foldersTotal: scan.foldersTotal,
      foldersRead: 0,
    };
    return this.list;
  }
  async recount() {
    if (this.list === null) return false;
    this.recounts += 1;
    this.senders.clear();
    this.list = { ...this.list, folderCursors: {}, messagesRead: 0, foldersRead: 0 };
    return true;
  }
  async writePart(part: Parameters<CorrespondentScanStore['writePart']>[0]) {
    if (this.parts.length >= this.yesGoesAfterParts) this.list = null;
    if (this.list === null) return false;
    this.parts.push({ folder: part.folder, cursor: part.cursor, messagesRead: part.messagesRead, folderDone: part.folderDone });
    this.stamps.push({ ...(part.stamps ?? {}) });
    for (const tally of part.tallies) {
      const so = this.senders.get(tally.key);
      this.senders.set(tally.key, so === undefined ? tally : mergeTallies(so, tally));
    }
    this.list = {
      ...this.list,
      folderCursors: { ...this.list.folderCursors, [part.folder]: part.cursor },
      messagesRead: this.list.messagesRead + part.messagesRead,
      foldersRead: this.list.foldersRead + (part.folderDone ? 1 : 0),
    };
    return true;
  }
  async end(end: { state: 'finished' } | { state: 'stopped'; because: ScanStoppedBecause }) {
    this.ended.push(end.state === 'stopped' ? { state: end.state, because: end.because } : { state: end.state });
    if (this.list === null) return false;
    this.list = { ...this.list, scanState: end.state, stoppedBecause: end.state === 'stopped' ? end.because : null };
    return true;
  }
  counts(): Record<string, number> {
    return Object.fromEntries([...this.senders.entries()].map(([key, tally]) => [key, tally.messages]).sort());
  }
}

const folder = (path: string, specialUse: MailFolder['specialUse'], more: Partial<MailFolder> = {}): MailFolder => ({
  path,
  specialUse,
  ...more,
});

const FOLDERS = [
  folder('INBOX', 'inbox'),
  folder('Receipts', 'normal'),
  folder('Sent', 'sent'),
  folder('Drafts', 'drafts'),
  folder('Junk', 'junk'),
  folder('Trash', 'trash'),
  folder('Trash/Old', 'normal', { insideOf: 'trash' }),
];

function mailbox(): SeededMailbox {
  return new SeededMailbox(FOLDERS)
    .put('INBOX', newsletter(1, '2026-03-01T10:00:00Z'), personalMail(2, '2026-03-02T10:00:00Z'), newsletter(3, '2026-04-01T10:00:00Z'))
    .put('Receipts', accountMail(1, '2026-05-01T10:00:00Z'), accountMail(2, '2026-06-01T10:00:00Z'))
    .put('Sent', seeded(1, '2026-05-01T10:00:00Z', { From: 'Me <me@old.example>', Precedence: 'bulk' }))
    .put('Junk', newsletter(1, '2026-05-01T10:00:00Z', 'spam.example'))
    .put('Trash', newsletter(1, '2026-05-01T10:00:00Z', 'gone.example'))
    .put('Trash/Old', newsletter(1, '2026-05-01T10:00:00Z', 'older.example'));
}

const scan = (source: SourceConnector, store: MemoryStore, more: Partial<Parameters<typeof scanCorrespondents>[0]> = {}) =>
  scanCorrespondents({ source, store, deadline: LATER, now: () => NOW, ...more });

describe('the scan', () => {
  it('reads every folder but Junk, Trash, Sent and Drafts, with the written names and nothing else', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    const outcome = await scan(source, store);
    expect(outcome).toEqual({ ended: 'finished', folders: 2, messagesRead: 5 });
    expect(source.readings.map((r) => r.folder)).toEqual(['INBOX', 'Receipts']);
    for (const reading of source.readings) expect(reading.names).toEqual([...HEADER_LINES_READ]);
    expect(store.counts()).toEqual({ 'auto:bank.example': 2, 'list:news.shop.example': 2 });
    expect(JSON.stringify([...store.senders.values()])).not.toMatch(/spam\.example|gone\.example|older\.example|family\.example/);
    expect(store.list).toMatchObject({ scanState: 'finished', foldersTotal: 2, foldersRead: 2, messagesRead: 5 });
    expect(store.ended).toEqual([{ state: 'finished' }]);
  });

  it('looks twelve months back from the first scan, and keeps that start for every later one', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    await scan(source, store);
    expect(source.readings[0]!.since).toBe('2025-12-25T23:00:00.000Z');
    await scan(source, store, { now: () => new Date('2027-02-01T00:00:00Z'), deadline: new Date('2027-02-01T00:50:00Z') });
    expect(source.readings[source.readings.length - 1]!.since).toBe('2025-12-25T23:00:00.000Z');
  });

  it('skips what the mailbox sent itself', async () => {
    const source = new SeededMailbox([folder('Archive', 'archive', { catchAll: true }), folder('INBOX', 'inbox')])
      .put('Archive', newsletter(1, '2026-03-01T10:00:00Z'), seeded(2, '2026-03-02T10:00:00Z', { From: 'Me <me@old.example>', Precedence: 'bulk' }))
      .put('INBOX', newsletter(1, '2026-03-01T10:00:00Z'));
    const store = new MemoryStore();
    await scan(source, store, { ownAddress: 'me@old.example' });
    // The folder that holds every message once is read alone, so nothing is counted once per label.
    expect(source.readings.map((r) => r.folder)).toEqual(['Archive']);
    expect(store.counts()).toEqual({ 'list:news.shop.example': 1 });
  });

  it('writes each part with its folder’s cursor, in parts of at most SCAN_PART', async () => {
    const source = new SeededMailbox([folder('INBOX', 'inbox')]);
    for (let uid = 1; uid <= SCAN_PART + 3; uid += 1) source.put('INBOX', newsletter(uid, '2026-03-01T10:00:00Z'));
    const store = new MemoryStore();
    await scan(source, store);
    expect(store.parts).toEqual([
      { folder: 'INBOX', cursor: `seeded:1:${SCAN_PART}`, messagesRead: SCAN_PART, folderDone: false },
      { folder: 'INBOX', cursor: `seeded:1:${SCAN_PART + 3}`, messagesRead: 3, folderDone: true },
    ]);
    expect(source.readings[1]!.cursor).toBe(`seeded:1:${SCAN_PART}`);
    expect(store.counts()).toEqual({ 'list:news.shop.example': SCAN_PART + 3 });
  });

  it('started again counts nothing twice, and reads only what arrived since', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    await scan(source, store);
    const first = store.counts();
    await scan(source, store);
    expect(store.counts()).toEqual(first);

    source.put('INBOX', newsletter(4, '2026-07-01T10:00:00Z'));
    await scan(source, store);
    expect(store.counts()).toEqual({ ...first, 'list:news.shop.example': 3 });
    expect(store.recounts).toBe(0);
  });

  it('counts the whole list again from zero when a folder got a new numbering', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    await scan(source, store);
    source.renumber('Receipts');
    source.readings.length = 0;
    const outcome = await scan(source, store);
    expect(store.recounts).toBe(1);
    // Every folder is read again from its beginning, and each message is counted once.
    expect(source.readings.map((r) => [r.folder, r.cursor])).toEqual([
      ['INBOX', 'seeded:1:3'],
      ['Receipts', 'seeded:1:2'],
      ['INBOX', undefined],
      ['Receipts', undefined],
    ]);
    expect(store.counts()).toEqual({ 'auto:bank.example': 2, 'list:news.shop.example': 2 });
    expect(outcome).toEqual({ ended: 'finished', folders: 2, messagesRead: 5 });
  });

  it('counts the whole list again when a folder whose reading was kept is gone, so that a renamed folder is not counted twice', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    await scan(source, store);
    const first = store.counts();
    // Its mail now stands in a folder that has no cursor: read as new, it would all be counted again.
    source.rename('Receipts', 'Bills');
    const outcome = await scan(source, store);
    expect(store.recounts).toBe(1);
    expect(store.counts()).toEqual(first);
    expect(outcome).toEqual({ ended: 'finished', folders: 2, messagesRead: 5 });
    // And once counted under its new name, the next scan counts nothing again.
    await scan(source, store);
    expect(store.recounts).toBe(1);
    expect(store.counts()).toEqual(first);
  });

  it('hands each part’s stamps to the store: who stamped its messages, a person’s included', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    await scan(source, store);
    // INBOX: two newsletters and a person's mail; Receipts: two of an account. All stamped by the old provider.
    expect(store.stamps).toEqual([{ 'mx.old.example': 3 }, { 'mx.old.example': 2 }]);
  });

  it('marks a refusal as being about the folder it read, so that no log says the folder’s name', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    source.failNext = new RemoteRefusal('Failed to list messages in folder "INBOX": 503', { protocol: 'imap', status: undefined, providerWords: '' });
    const thrown = await scan(source, store).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(RemoteRefusal);
    expect(namesItIsAbout(thrown)).toContain('INBOX');
  });

  it('stops when its time is up, and says how far it came', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    let asked = 0;
    // The clock passes the deadline once INBOX is read.
    const now = () => (asked++ < 4 ? NOW : LATER);
    const outcome = await scanCorrespondents({ source, store, deadline: LATER, now });
    expect(outcome).toMatchObject({ ended: 'stopped', because: 'time', foldersRead: 1, messagesRead: 3 });
    expect(store.list).toMatchObject({ scanState: 'stopped', stoppedBecause: 'time', foldersTotal: 2, foldersRead: 1 });
    expect(store.ended).toEqual([{ state: 'stopped', because: 'time' }]);

    // The next scan goes on from the cursors and finishes.
    const next = await scan(source, store);
    expect(next).toMatchObject({ ended: 'finished' });
    expect(store.counts()).toEqual({ 'auto:bank.example': 2, 'list:news.shop.example': 2 });
  });

  it('stops when access to the source ended, before it reads another part', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    const outcome = await scan(source, store, { accessEnded: async () => true });
    expect(outcome).toMatchObject({ ended: 'stopped', because: 'access_ended', messagesRead: 0 });
    expect(source.readings).toEqual([]);
  });

  it('reads nothing for a mailbox nobody said yes to', async () => {
    const source = mailbox();
    const store = new MemoryStore(false);
    expect(await scan(source, store)).toEqual({ ended: 'no_yes' });
    expect(source.readings).toEqual([]);
    expect(store.parts).toEqual([]);
  });

  it('stops at once when the yes is taken back while it reads, and writes nothing more', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    store.yesGoesAfterParts = 1;
    expect(await scan(source, store)).toEqual({ ended: 'no_yes' });
    expect(store.parts.map((p) => p.folder)).toEqual(['INBOX']);
    expect(source.readings.map((r) => r.folder)).toEqual(['INBOX', 'Receipts']);
    expect(store.ended).toEqual([]);
  });

  it('never turns a source’s refusal into an empty list: it is recorded, and thrown on', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    source.failNext = new RemoteRefusal('the server said NO', { protocol: 'imap', status: undefined, providerWords: 'NO' });
    await expect(scan(source, store)).rejects.toThrow('the server said NO');
    expect(store.list).toMatchObject({ scanState: 'stopped', stoppedBecause: 'source_refused' });
  });

  it('says a fault of ours as one', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    source.failNext = new TypeError('undefined is not a function');
    await expect(scan(source, store)).rejects.toThrow(TypeError);
    expect(store.list).toMatchObject({ scanState: 'stopped', stoppedBecause: 'failed' });
  });

  it('refuses by name a source that cannot read header lines alone', async () => {
    const portOnly: SourceConnector = {
      listFolders: async () => [folder('INBOX', 'inbox')],
      listSince: async () => ({ items: [], nextCursor: { value: 'x' } }),
      fetch: async (item) => ({ item, rfc822: new Uint8Array() }),
    };
    const store = new MemoryStore();
    await expect(scan(portOnly, store)).rejects.toThrow(SourceCannotReadHeaderLines);
    expect(store.list).toMatchObject({ scanState: 'stopped', stoppedBecause: 'source_cannot' });
  });

  it('names why a scan that threw stopped', () => {
    expect(stoppedBecauseOf(new SourceCannotReadHeaderLines())).toBe('source_cannot');
    expect(stoppedBecauseOf(new RemoteRefusal('no', { protocol: 'imap', status: undefined, providerWords: undefined }))).toBe('source_refused');
    expect(stoppedBecauseOf(new Error('anything else'))).toBe('failed');
  });

  /**
   * A REFUSED SIGN-IN IS ACCESS THAT IS NOT THERE (the workers' fit review,
   * 2026-12-26). It was recorded as a fault of ours, or as a refusal that may
   * pass, so the page said *something went wrong, try again later* about a
   * mailbox Ownpace has no access to, and the queue signed in three times.
   * Each real way a sign-in is refused, as its source throws it:
   */
  it.each([
    [
      'a credential the connection does not hold',
      new CredentialRefusalError({ code: 'no_refresh_token', en: 'no token', nl: 'geen token', fields: ['refreshToken'] }),
    ],
    // imapflow marks a tagged NO to LOGIN; the source wraps it as a refusal with no status.
    [
      'an IMAP sign-in the server refused',
      new RemoteRefusal('imap: could not sign in', { protocol: 'imap' }, { cause: Object.assign(new Error('Command failed'), { authenticationFailed: true }) }),
    ],
    // Microsoft 365: IMAP refused and the Graph fallback refused too, as one plain error.
    [
      'a sign-in refused on both transports of a mailbox',
      new Error('mail: IMAP authentication failed AND the Graph fallback probe failed. IMAP: … | Graph: …', {
        cause: new MailReadRefused('Graph mail: resolving well-known folder "inbox" failed: 401 - …', 401),
      }),
    ],
    // A grant taken back at the provider: its token endpoint's own answer (RFC 6749 §5.2).
    ['a token the provider will not renew', new Error('Google refused to renew the access: 400 {"error":"invalid_grant"}')],
    ['Graph answering a read with 401', new MailReadRefused('Graph mail: listing folders failed: 401 - …', 401)],
    ['Graph answering a read with 403', new MailReadRefused('Graph mail: reading the header lines of "Inbox" failed: 403 - …', 403)],
    ['a JMAP server answering 401', new RemoteRefusal('no', { protocol: 'jmap', status: 401 })],
  ])('names %s as access that is not there', (_what, thrown) => {
    expect(stoppedBecauseOf(thrown)).toBe('access_ended');
    expect(stopIsAnAnswer(stoppedBecauseOf(thrown))).toBe(true);
  });

  it.each([
    ['Graph answering 503', new MailReadRefused('Graph mail: reading the header lines of "Inbox" failed: 503 - …', 503)],
    ['Graph answering 429', new MailReadRefused('Graph mail: listing folders failed: 429 - …', 429)],
    ['the limiter giving up on a provider that keeps saying slow down', new Error('Rate limited after 5 retries. Status: 429')],
    ['a JMAP server answering 500', new RemoteRefusal('no', { protocol: 'jmap', status: 500 })],
    ['an IMAP server saying NO to a search', new RemoteRefusal('NO [UNAVAILABLE]', { protocol: 'imap' })],
  ])('names %s as a refusal of the provider’s, which a later try may not get', (_what, thrown) => {
    expect(stoppedBecauseOf(thrown)).toBe('source_refused');
    expect(stopIsAnAnswer(stoppedBecauseOf(thrown))).toBe(false);
  });

  // Our own database refusing our own role speaks a login's words (workplan
  // 0182 T10). Read by them it would be *no access to this mailbox*, said to
  // the person, and never tried again. It is told by what threw it.
  it.each([
    [
      'our database refusing our role',
      Object.assign(new Error('password authentication failed for user "app_user"'), { code: '28P01', severity: 'FATAL' }),
    ],
    [
      'a query of ours our database did not take',
      new Error('Failed query: UPDATE correspondent_list …', {
        cause: Object.assign(new Error('permission denied for table correspondent_list'), { code: '42501', severity: 'ERROR' }),
      }),
    ],
  ])('names %s as a fault of ours, whatever its words say, and tries it again', (_what, thrown) => {
    expect(stoppedBecauseOf(thrown)).toBe('failed');
    expect(stopIsAnAnswer('failed')).toBe(false);
  });

  it('names what nothing recognises as a fault of ours', () => {
    expect(stoppedBecauseOf(new Error('connect ECONNRESET'))).toBe('failed');
    expect(stoppedBecauseOf(new TypeError("Cannot read properties of undefined (reading 'path')"))).toBe('failed');
    expect(stoppedBecauseOf('a string somebody threw')).toBe('failed');
  });

  it('says which stops another try does not change', () => {
    expect(SCAN_STOPPED_BECAUSE.filter(stopIsAnAnswer)).toEqual(['access_ended', 'source_cannot', 'switched_off']);
  });

  it('records a Graph sign-in refused while it lists the folders as access ended, and throws it on', async () => {
    const source = mailbox();
    source.listFolders = async () => {
      throw new MailReadRefused('Graph mail: listing folders failed: 401 - …', 401);
    };
    const store = new MemoryStore();
    await expect(scan(source, store)).rejects.toThrow(MailReadRefused);
    expect(store.ended).toEqual([{ state: 'stopped', because: 'access_ended' }]);
  });
});

/**
 * AN OPERATOR'S HOLD, ASKED BEFORE EVERY PART (the workers' fit review,
 * 2026-12-26). The door refuses a press under a hold, but a scan reads for
 * up to fifty minutes, and a hold opened meanwhile stopped nothing: the one
 * job on managed that read a provider through a hold. The engine asks whoever
 * runs it, as it asks whether access ended, and stops as `held` with its
 * cursors kept. An edition without holds (the appliance) gives no such hook.
 */
describe('an operator’s hold while a scan reads', () => {
  it('stops before the next part, says so on the row, and keeps what it read', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    let asked = 0;
    // Open from the second question on: INBOX is read, Receipts is not.
    const outcome = await scan(source, store, { held: async () => (asked += 1) > 1 });
    expect(outcome).toMatchObject({ ended: 'stopped', because: 'held', foldersRead: 1, messagesRead: 3 });
    expect(store.list).toMatchObject({ scanState: 'stopped', stoppedBecause: 'held', foldersRead: 1 });
    expect(source.readings.map((r) => r.folder)).toEqual(['INBOX']);
    expect(Object.keys(store.list!.folderCursors)).toEqual(['INBOX']);
    expect(store.counts()).toEqual({ 'list:news.shop.example': 2 });

    // The hold is lifted: the next part reads on, and counts nothing twice.
    store.list = { ...store.list!, scanState: 'queued', stoppedBecause: null };
    expect(await scan(source, store, { held: async () => false })).toMatchObject({ ended: 'finished' });
    expect(store.counts()).toEqual({ 'auto:bank.example': 2, 'list:news.shop.example': 2 });
  });

  it('reads nothing at all under a hold that is open from the start', async () => {
    const source = mailbox();
    const store = new MemoryStore();
    expect(await scan(source, store, { held: async () => true })).toMatchObject({ ended: 'stopped', because: 'held', messagesRead: 0 });
    expect(source.readings).toEqual([]);
  });

  it('access that ended is said first: a closed organisation is not a hold', async () => {
    const store = new MemoryStore();
    const outcome = await scan(mailbox(), store, { accessEnded: async () => true, held: async () => true });
    expect(outcome).toMatchObject({ ended: 'stopped', because: 'access_ended' });
  });

  it('fails as a fault, and reads no further, when the hold could not be asked after', async () => {
    const store = new MemoryStore();
    await expect(
      scan(mailbox(), store, {
        held: async () => {
          throw new Error('the database is away');
        },
      }),
    ).rejects.toThrow('the database is away');
    // Never "no hold" (hard rule 9): nothing was read, and the row says a fault.
    expect(store.ended).toEqual([{ state: 'stopped', because: 'failed' }]);
  });
});
