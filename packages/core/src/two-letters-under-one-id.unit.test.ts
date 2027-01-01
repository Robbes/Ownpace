// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * TWO LETTERS UNDER ONE MESSAGE-ID, IN ONE FOLDER (0092 T17, 2026-12-31).
 *
 * A scanner that gives every scan the same Message-ID, or a letter that came directly and through
 * a list. Of three such scans the first arrived. The others were counted as something the new
 * account had already, and nobody was told.
 *
 * Driven through the real mail pass over two kinds of mailbox: IMAP's, whose listing sees the whole
 * folder, and one that lists only what changed and names what left, as Microsoft Graph's does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  askedByAnEarlierReleaseKey,
  contentHash,
  naturalKeyHash,
  oldMovesAskedKey,
  type MailFolder,
  type MailItem,
  type MailKeyword,
  type RawMessage,
  type SourceConnector,
  type SyncCursor,
} from '@openmig/shared';
import { LETTERS_READ_TO_TELL } from './letters-under-one-id.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';

// The letters below say when they came in, and a pass holds that to when a copy was made.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T09:00:00Z') });
});
afterEach(() => vi.useRealTimers());

const TENANT = asTenantId('00920016-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00920016-e29b-41d4-a716-446655440002');
const ID = '<scan@printer.example>';
const scan = (page: string): string => `Message-ID: ${ID}\r\nSubject: Scan\r\n\r\npage ${page}`;

interface OldMailbox extends SourceConnector {
  /** Puts a scan in a folder, and answers the handle it has there. */
  put(folder: string, page: string): string;
  /** Takes a scan out of a folder. */
  drop(folder: string, handle: string): void;
  read(folder: string, handle: string, seen?: boolean): void;
}

/** IMAP: every listing sees the whole folder, and hands over what is new. */
class ImapMailbox implements OldMailbox {
  private uid = 0;
  private readonly held = new Map<string, Array<{ uid: number; page: string; keywords: MailKeyword[] }>>();
  /** Sizes as a server says them that does not count the bytes. */
  sizesAreGuesses = false;
  fetched = 0;
  private validity = 1;

  private in(folder: string) {
    const list = this.held.get(folder) ?? [];
    this.held.set(folder, list);
    return list;
  }
  put(folder: string, page: string): string {
    this.uid += 1;
    this.in(folder).push({ uid: this.uid, page, keywords: [] });
    return `${folder}:${this.uid}`;
  }
  drop(folder: string, handle: string): void {
    this.held.set(folder, this.in(folder).filter((m) => `${folder}:${m.uid}` !== handle));
  }
  read(folder: string, handle: string, seen = true): void {
    this.in(folder).find((m) => `${folder}:${m.uid}` === handle)!.keywords = seen ? ['$seen'] : [];
  }
  /** The server gives every message another number (UIDVALIDITY). */
  numberAgain(): void {
    this.validity += 1;
    for (const list of this.held.values()) for (const one of list) one.uid = (this.uid += 1);
  }
  listFolders(): Promise<MailFolder[]> {
    return Promise.resolve([...this.held.keys()].map((path) => ({ path, specialUse: path === 'INBOX' ? 'inbox' : 'normal' })));
  }
  listSince(folder: MailFolder, cursor?: SyncCursor) {
    const [validity, from] = (cursor?.value ?? '0:0').split(':').map(Number);
    const start = validity === this.validity ? from! : 0;
    const items = this.in(folder.path).map((m): MailItem => ({
      messageId: ID,
      folder,
      keywords: [...m.keywords],
      receivedAt: '2026-12-31T09:00:00.000Z',
      size: scan(m.page).length + (this.sizesAreGuesses ? 7 : 0),
      sourceRef: `${folder.path}:${m.uid}`,
    }));
    const isNew = (one: MailItem) => Number(one.sourceRef.split(':')[1]) > start;
    return Promise.resolve({
      items: items.filter(isNew),
      nextCursor: { value: `${this.validity}:${this.uid}` },
      alsoHere: items.filter((one) => !isNew(one)).map((one) => one.messageId),
      keywordChanges: items.filter((one) => !isNew(one)),
      ...(items.length > 1 ? { sameIdHere: items } : {}),
      ...(cursor && validity !== this.validity ? { startedOver: true as const } : {}),
    });
  }
  fetch(item: MailItem): Promise<RawMessage> {
    this.fetched += 1;
    const one = this.in(item.folder.path).find((m) => `${item.folder.path}:${m.uid}` === item.sourceRef);
    if (!one) throw new Error('gone');
    return Promise.resolve({ item, rfc822: new TextEncoder().encode(scan(one.page)) });
  }
}

/** Microsoft Graph: a listing from a cursor has what changed and what left, by id, and no more. */
class GraphMailbox implements OldMailbox {
  readonly namesWhatLeft = true as const;
  private seq = 0;
  private readonly held = new Map<string, Array<{ id: string; page: string; seq: number; keywords: MailKeyword[] }>>();
  private readonly gone = new Map<string, Array<{ id: string; seq: number }>>();

  private in(folder: string) {
    const list = this.held.get(folder) ?? [];
    this.held.set(folder, list);
    return list;
  }
  put(folder: string, page: string): string {
    this.seq += 1;
    this.in(folder).push({ id: `id-${this.seq}`, page, seq: this.seq, keywords: [] });
    return `id-${this.seq}`;
  }
  drop(folder: string, handle: string): void {
    this.seq += 1;
    this.held.set(folder, this.in(folder).filter((m) => m.id !== handle));
    this.gone.set(folder, [...(this.gone.get(folder) ?? []), { id: handle, seq: this.seq }]);
  }
  read(folder: string, handle: string, seen = true): void {
    this.seq += 1;
    Object.assign(this.in(folder).find((m) => m.id === handle)!, { keywords: seen ? ['$seen'] : [], seq: this.seq });
  }
  listFolders(): Promise<MailFolder[]> {
    return Promise.resolve([...this.held.keys()].map((path) => ({ path, specialUse: path === 'INBOX' ? 'inbox' : 'normal' })));
  }
  listSince(folder: MailFolder, cursor?: SyncCursor) {
    const from = Number(cursor?.value ?? 0);
    const items = this.in(folder.path)
      .filter((m) => m.seq > from)
      .map((m): MailItem => ({ messageId: ID, folder, keywords: [...m.keywords], receivedAt: '2026-12-31T09:00:00.000Z', sourceRef: m.id }));
    const removed = cursor ? (this.gone.get(folder.path) ?? []).filter((m) => m.seq > from).map((m) => m.id) : [];
    return Promise.resolve({ items, nextCursor: { value: String(this.seq) }, ...(removed.length > 0 ? { removed } : {}) });
  }
  fetch(item: MailItem): Promise<RawMessage> {
    const one = this.in(item.folder.path).find((m) => m.id === item.sourceRef);
    if (!one) throw new Error('gone');
    return Promise.resolve({ item, rfc822: new TextEncoder().encode(scan(one.page)) });
  }
}

/** A new account that can say what is in it, page by page. */
class NewMailbox extends MemoryTarget {
  readonly written: string[] = [];
  /** What each copy says, by its id, and how often that was asked. */
  readonly says = new Map<string, Uint8Array>();
  read = 0;
  contentHashFor({ targetId }: { targetId: string }): Promise<string | undefined> {
    this.read += 1;
    const bytes = this.says.get(targetId);
    return Promise.resolve(bytes && contentHash(bytes));
  }
  /** What the press does to a copy. */
  loses(targetId: string): void {
    const { store } = this as unknown as { store: Map<string, { targetId: string }> };
    for (const [at, copy] of [...store]) if (copy.targetId === targetId) store.delete(at);
  }
  override upsertEmail(...asked: Parameters<MemoryTarget['upsertEmail']>): ReturnType<MemoryTarget['upsertEmail']> {
    return super.upsertEmail(...asked).then((answer) => {
      if (answer.created) this.says.set(answer.targetId, asked[1].rfc822);
      if (answer.created) this.written.push(`${asked[1].item.folder.path} ${new TextDecoder().decode(asked[1].rfc822).split('page ')[1]}`);
      return answer;
    });
  }
}

function journey(source: OldMailbox) {
  const target = new NewMailbox();
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const pass = () =>
    runShadowPass({ tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: () => Promise.resolve(true) });
  /** The ledger's rows of these letters, as [handle, status, copy, what went wrong]. */
  const rows = async () => {
    const key = naturalKeyHash(ID);
    const first = await ledger.find(TENANT, MAPPING, 'email', key);
    const all = [...(first ? [first] : []), ...(await ledger.placesOf(TENANT, MAPPING, 'email', [key]))];
    return all.map((row) => [row.sourceRef, row.status, row.targetId, row.lastError]);
  };
  return { target, ledger, cursors, pass, rows };
}

describe.each([
  ['an IMAP mailbox', () => new ImapMailbox()],
  ['a Microsoft mailbox', () => new GraphMailbox()],
])('two letters under one Message-ID, in %s', (_name, mailbox) => {
  it('brings every one of three scans in one folder, once', async () => {
    const source = mailbox();
    for (const page of ['one', 'two', 'three']) source.put('INBOX', page);
    const { target, pass } = journey(source);
    expect(await pass()).toMatchObject({ created: 3, adopted: 0, moved: 0 });
    expect(target.written.sort()).toEqual(['INBOX one', 'INBOX three', 'INBOX two']);
    expect(await pass()).toMatchObject({ created: 0, adopted: 0, moved: 0 });
    expect(target.size()).toBe(3);
  });

  it('brings a later one, though the first is there still', async () => {
    const source = mailbox();
    source.put('INBOX', 'one');
    const { target, pass } = journey(source);
    await pass();
    source.put('INBOX', 'two');
    expect(await pass()).toMatchObject({ created: 1, adopted: 0, moved: 0 });
    source.put('INBOX', 'three');
    expect(await pass()).toMatchObject({ created: 1, adopted: 0, moved: 0 });
    expect(target.written).toEqual(['INBOX one', 'INBOX two', 'INBOX three']);
  });

  it('brings today’s scan, when yesterday’s was thrown away', async () => {
    const source = mailbox();
    const first = source.put('INBOX', 'one');
    const { target, pass } = journey(source);
    await pass();
    source.drop('INBOX', first);
    source.put('INBOX', 'a second one');
    await pass();
    expect(target.written).toEqual(['INBOX one', 'INBOX a second one']);
  });

  it('takes a letter that left and came back for what it is', async () => {
    const source = mailbox();
    const first = source.put('INBOX', 'one');
    const { target, rows, pass } = journey(source);
    await pass();
    source.drop('INBOX', first);
    const again = source.put('INBOX', 'one');
    expect(await pass()).toMatchObject({ created: 0 });
    expect(target.written).toEqual(['INBOX one']);
    expect((await rows()).map(([handle]) => handle)).toEqual([again]);
  });

  it('brings today’s scan in another folder, and does not tell it as yesterday’s that moved', async () => {
    const source = mailbox();
    source.put('Scans', 'nothing');
    const first = source.put('INBOX', 'one');
    const { target, pass } = journey(source);
    await pass();
    source.drop('INBOX', first);
    source.put('Scans', 'a second one');
    const summary = await pass();
    expect(target.written.sort()).toEqual(['INBOX one', 'Scans a second one', 'Scans nothing']);
    expect(summary).toMatchObject({ created: 1 });
  });

  it('keeps what each of them was read, in step', async () => {
    const source = mailbox();
    source.put('INBOX', 'one');
    const second = source.put('INBOX', 'two');
    const { target, rows, pass } = journey(source);
    await pass();
    source.read('INBOX', second);
    await pass();
    const copyOfTheSecond = (await rows()).find(([handle]) => handle === second)![2];
    expect(target.keywordPatches).toEqual([{ targetId: copyOfTheSecond, add: ['$seen'], remove: [] }]);
    expect(target.written).toHaveLength(2);
    await pass();
    expect(target.keywordPatches).toHaveLength(1);
    // And marked as unread again, it is that one alone.
    source.read('INBOX', second, false);
    await pass();
    expect(target.keywordPatches.slice(1)).toEqual([{ targetId: copyOfTheSecond, add: [], remove: ['$seen'] }]);
  });

  it('keeps away the one whose copy was removed, and follows its other copy when it is put back (0092 T34)', async () => {
    const source = mailbox();
    const first = source.put('INBOX', '1');
    source.put('INBOX', '2');
    const elsewhere = source.put('Archive', '1');
    const { target, ledger, pass } = journey(source);
    for (const _again of [1, 2]) await pass();
    expect([...target.written].sort()).toEqual(['Archive 1', 'INBOX 1', 'INBOX 2']);

    source.drop('INBOX', first);
    await pass();
    const row = (await ledger.findBySourceRef(TENANT, MAPPING, 'email', first))!;
    await ledger.recordReportedDeletion(TENANT, MAPPING, 'email', row.naturalKeyHash);
    expect(await ledger.applyDeletion(TENANT, MAPPING, 'email', row.naturalKeyHash)).toBe(true);
    target.loses(row.targetId);

    source.put('INBOX', '1');
    source.drop('Archive', elsewhere);
    for (const _again of [1, 2, 3]) await pass();
    expect(target.written, 'nothing is copied once more').toHaveLength(3);
    const asked = (await ledger.listDeletions(TENANT, MAPPING, 'email')).filter(({ decided }) => decided !== 'applied');
    expect(asked, 'each of the two is in the old account').toEqual([]);
  });

  it('writes the second one again after a pass that stopped before it was on record, and only once', async () => {
    const source = mailbox();
    source.put('INBOX', 'one');
    source.put('INBOX', 'two');
    const { target, pass } = journey(source);
    await pass();
    expect(target.size()).toBe(2);
    // The new account has both, and the ledger lost what it knew (ADR-0020).
    const empty = { ledger: new MemoryLedger(), cursors: new MemoryCursorStore() };
    const said = { tenantId: TENANT, mappingId: MAPPING, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };
    expect(await runShadowPass({ ...said, source, target, ...empty })).toMatchObject({ created: 0, adopted: 2 });
    expect(target.size()).toBe(2);
  });
});

describe('two letters under one Message-ID, and a new account that keeps one of each', () => {
  /** RFC 8621 §4.8 lets a server refuse a second message with the same Message-ID, and name the one it has. */
  const keepsOne = (source: OldMailbox) => {
    const m = journey(source);
    const upsert = m.target.upsertEmail.bind(m.target);
    m.target.upsertEmail = async (...asked) => {
      const besides = asked[3]?.besides ?? [];
      return besides.length > 0 ? { targetId: besides[0]!, created: false, adopted: true } : upsert(...asked);
    };
    return m;
  };

  it('tells the second letter as one that could not be copied, and why', async () => {
    const source = new ImapMailbox();
    source.put('INBOX', 'one');
    source.put('INBOX', 'two');
    const { rows, pass } = keepsOne(source);
    await pass();
    expect((await rows()).map(([, status, , why]) => [status, why])).toEqual([
      ['copied', undefined],
      ['failed', expect.stringContaining('one message for each Message-ID')],
    ]);
  });

  it('counts the very same letter twice as there: its copy is both', async () => {
    const source = new ImapMailbox();
    source.put('INBOX', 'one');
    source.put('INBOX', 'one');
    const { rows, pass } = keepsOne(source);
    await pass();
    const both = await rows();
    expect(new Set(both.map(([, , copy]) => copy)).size).toBe(1);
    expect(both.map(([, status]) => status)).toEqual(['copied', 'adopted']);
  });
});

describe('two letters under one Message-ID, one of which failed', () => {
  it('writes that one beside the other’s copy, also when the other has left the folder since', async () => {
    const source = new ImapMailbox();
    source.put('INBOX', 'one');
    const second = source.put('INBOX', 'two');
    source.put('Elsewhere', 'three');
    const { target, rows, pass } = journey(source);
    const upsert = target.upsertEmail.bind(target);
    let refuse = true;
    target.upsertEmail = (...asked) =>
      refuse && new TextDecoder().decode(asked[1].rfc822).endsWith('one') ? Promise.reject(new Error('no')) : upsert(...asked);
    await pass();
    source.drop('INBOX', second);
    refuse = false;
    await pass();
    expect(target.written.sort()).toEqual(['Elsewhere three', 'INBOX one', 'INBOX two']);
    expect(new Set((await rows()).map(([, , copy]) => copy)).size).toBe(3);
  });
});

describe('two letters under one Message-ID, in an IMAP mailbox that was copied by an earlier build', () => {
  /** The cursor is past all three, and there is one row and one copy: what an earlier build left behind. */
  const copiedBefore = async () => {
    const source = new ImapMailbox();
    source.put('INBOX', 'one');
    const m = journey(source);
    await m.pass();
    source.put('INBOX', 'two');
    source.put('INBOX', 'three');
    await m.cursors.set(TENANT, MAPPING, 'INBOX', (await source.listSince({ path: 'INBOX', specialUse: 'inbox' })).nextCursor);
    return { source, ...m };
  };

  it('gets the ones it took for the first, on the next pass, and no more after that', async () => {
    const { target, pass } = await copiedBefore();
    expect(await pass()).toMatchObject({ created: 2 });
    expect(target.written).toEqual(['INBOX one', 'INBOX two', 'INBOX three']);
    expect(await pass()).toMatchObject({ created: 0, scanned: 0 });
  });

  it('leaves them where the row says no handle, once each found its own', async () => {
    const { source, target, ledger, rows, pass } = await copiedBefore();
    const row = (await ledger.find(TENANT, MAPPING, 'email', naturalKeyHash(ID)))!;
    await ledger.recordUpdate({ ...row, sourceRef: undefined });
    await pass();
    expect(target.written).toEqual(['INBOX one', 'INBOX two', 'INBOX three']);
    expect((await rows()).map(([handle]) => handle).sort()).toEqual(['INBOX:1', 'INBOX:2', 'INBOX:3']);
    void source;
  });

  it('copies nothing again when the server numbers the folder again', async () => {
    const { source, target, rows, pass } = await copiedBefore();
    await pass();
    source.numberAgain();
    expect(await pass()).toMatchObject({ created: 0 });
    expect(target.size()).toBe(3);
    expect((await rows()).map(([handle]) => handle).sort()).toEqual(['INBOX:4', 'INBOX:5', 'INBOX:6']);
    source.put('INBOX', 'four');
    expect(await pass()).toMatchObject({ created: 1 });
  });

  it.each([false, true])('reads no more than a number of letters again to know them (sizes that are guesses: %s)', async (guesses) => {
    const source = new ImapMailbox();
    source.sizesAreGuesses = guesses;
    const { target, pass } = journey(source);
    const many = LETTERS_READ_TO_TELL + 15;
    const put = Array.from({ length: many }, (_, n) => source.put(`Folder ${n}`, 'one'));
    await pass();
    expect(target.written).toHaveLength(many);
    const before = source.fetched;
    // Each is taken out of its folder and put back, so each has another number.
    put.forEach((handle, n) => {
      source.drop(`Folder ${n}`, handle);
      source.put(`Folder ${n}`, 'one');
    });
    expect(await pass()).toMatchObject({ created: 0 });
    // One more when the size is a guess: that one says so.
    expect(source.fetched - before).toBeLessThanOrEqual(LETTERS_READ_TO_TELL + (guesses ? 4 : 0));
  });

  it('gives the first its own copy, when the second was there before it', async () => {
    const source = new ImapMailbox();
    source.put('INBOX', 'one');
    source.put('INBOX', 'two');
    const { target, rows, pass } = journey(source);
    const upsert = target.upsertEmail.bind(target);
    let refuse = true;
    target.upsertEmail = (...asked) =>
      refuse && new TextDecoder().decode(asked[1].rfc822).endsWith('one') ? Promise.reject(new Error('no')) : upsert(...asked);
    expect(await pass()).toMatchObject({ created: 1, adopted: 0 });
    refuse = false;
    expect(await pass()).toMatchObject({ created: 1, adopted: 0 });
    expect(target.written).toEqual(['INBOX two', 'INBOX one']);
    expect(new Set((await rows()).map(([, , copy]) => copy)).size).toBe(2);
  });
});

/**
 * An account whose copying began with alpha.59 or before. There one row was all that such letters had: the first was copied,
 * the others were counted as there, and the row was given the handle of the last one that was seen.
 */
describe.each([
  ['an IMAP mailbox', () => new ImapMailbox()],
  ['a Microsoft mailbox', () => new GraphMailbox()],
])('the scans that an earlier release left behind, in %s', (_name, mailbox) => {
  const KEY = naturalKeyHash(ID);
  /** Each of these in the inbox in turn: the first copied, the others passed by, and the folder read to its end. */
  async function asItWasLeft(source: OldMailbox, pages: string[]) {
    const handles = [source.put('INBOX', pages[0]!)];
    const one = journey(source);
    await one.pass();
    for (const page of pages.slice(1)) handles.push(source.put('INBOX', page));
    const readTo = (await source.listSince({ path: 'INBOX', specialUse: 'inbox' })).nextCursor;
    await one.cursors.set(TENANT, MAPPING, 'INBOX', readTo);
    await one.ledger.recordSourceRef!(TENANT, MAPPING, 'email', KEY, handles.at(-1)!);
    await one.cursors.set(TENANT, MAPPING, askedByAnEarlierReleaseKey('email'), { value: 'asked' });
    await one.cursors.forget(TENANT, MAPPING, oldMovesAskedKey('email'));
    // The update comes later than that.
    vi.setSystemTime(Date.now() + 3_600_000);
    return { ...one, handles };
  }

  it('each come over after the update, and none of them twice', async () => {
    const { target, pass } = await asItWasLeft(mailbox(), ['one', 'two', 'three']);
    for (let i = 0; i < 4; i += 1) await pass();
    expect(target.written).toEqual(['INBOX one', 'INBOX two', 'INBOX three']);
  });

  it('the one that is left of them comes over, where those before it were thrown away', async () => {
    const source = mailbox();
    vi.setSystemTime(new Date('2026-12-30T09:00:00Z'));
    const { target, handles, pass } = await asItWasLeft(source, ['yesterday', 'today']);
    vi.setSystemTime(new Date('2027-01-01T09:00:00Z'));
    source.drop('INBOX', handles[0]!);
    for (let i = 0; i < 4; i += 1) await pass();
    expect(target.written).toEqual(['INBOX yesterday', 'INBOX today']);
  });

  it('come over as well where the row has the bytes of one that was not copied', async () => {
    const { target, ledger, rows, pass } = await asItWasLeft(mailbox(), ['one', 'two']);
    const row = (await ledger.find(TENANT, MAPPING, 'email', KEY))!;
    await ledger.recordUpdate({ ...row, contentHash: contentHash(new TextEncoder().encode(scan('two'))) });
    for (let i = 0; i < 4; i += 1) await pass();
    expect(target.written).toEqual(['INBOX one', 'INBOX two']);
    expect((await rows()).map(([, , copy]) => copy), 'each row with a copy of its own').toHaveLength(2);
    const before = target.read;
    await pass();
    expect(target.read, 'and the new account is not asked again on a quiet day').toBe(before);
  });

  it('are asked about once more where that release ran again in between', async () => {
    const source = mailbox();
    const { cursors, target, pass } = await asItWasLeft(source, ['one', 'two']);
    for (let i = 0; i < 3; i += 1) await pass();
    expect(await cursors.get(TENANT, MAPPING, askedByAnEarlierReleaseKey('email'))).toBeUndefined();
    // Back to alpha.59 for a day, which passes a third one by, and up again.
    source.put('INBOX', 'three');
    await cursors.set(TENANT, MAPPING, 'INBOX', (await source.listSince({ path: 'INBOX', specialUse: 'inbox' })).nextCursor);
    await cursors.set(TENANT, MAPPING, askedByAnEarlierReleaseKey('email'), { value: 'asked' });
    for (let i = 0; i < 3; i += 1) await pass();
    expect(target.written).toEqual(['INBOX one', 'INBOX two', 'INBOX three']);
  });
});

it('reads each of many scans once to tell whose row it is, where the server numbers the folder again', async () => {
  const source = new ImapMailbox();
  for (let n = 1; n <= 40; n += 1) source.put('INBOX', `scan ${n}`);
  const { target, pass } = journey(source);
  await pass();
  source.numberAgain();
  const before = source.fetched;
  expect(await pass()).toMatchObject({ created: 0 });
  expect(source.fetched - before).toBeLessThanOrEqual(40);
  expect(target.written).toHaveLength(40);
});
