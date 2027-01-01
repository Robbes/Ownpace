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
import { askedByAnEarlierReleaseKey, contentHash, keepsOneOfEachMessageId, naturalKeyHash, oldMovesAskedKey } from '@openmig/shared';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';
import { atNine, bytes, Graph, Imap, journey, later, MAPPING, SCAN, TENANT } from './__testing__/mailboxes-with-letters.ts';

beforeEach(atNine);
afterEach(() => vi.useRealTimers());

const KEY = naturalKeyHash(SCAN);
const mailboxes = [
  ['an IMAP mailbox', () => new Imap()],
  ['a Microsoft mailbox', () => new Graph()],
] as const;

describe.each(mailboxes)('two letters under one Message-ID, in %s', (_name, mailbox) => {
  it('brings every one of three scans in one folder, once', async () => {
    const source = mailbox();
    for (const page of ['one', 'two', 'three']) source.put('INBOX', SCAN, page);
    const { target, pass } = journey(source);
    expect(await pass()).toMatchObject({ created: 3, adopted: 0, moved: 0 });
    expect(target.written.sort()).toEqual(['INBOX one', 'INBOX three', 'INBOX two']);
    expect(await pass()).toMatchObject({ created: 0, adopted: 0, moved: 0 });
    expect(target.size()).toBe(3);
  });

  it('brings a later one, though the first is there still', async () => {
    const source = mailbox();
    source.put('INBOX', SCAN, 'one');
    const { target, pass } = journey(source);
    await pass();
    source.put('INBOX', SCAN, 'two');
    expect(await pass()).toMatchObject({ created: 1, adopted: 0, moved: 0 });
    source.put('INBOX', SCAN, 'three');
    expect(await pass()).toMatchObject({ created: 1, adopted: 0, moved: 0 });
    expect(target.written).toEqual(['INBOX one', 'INBOX two', 'INBOX three']);
  });

  it('brings today’s scan, when yesterday’s was thrown away', async () => {
    const source = mailbox();
    const first = source.put('INBOX', SCAN, 'one');
    const { target, pass } = journey(source);
    await pass();
    source.drop(first);
    source.put('INBOX', SCAN, 'a second one');
    await pass();
    expect(target.written).toEqual(['INBOX one', 'INBOX a second one']);
  });

  it('takes a letter that left and came back for what it is', async () => {
    const source = mailbox();
    source.folder('Later');
    const first = source.put('INBOX', SCAN, 'one');
    const { target, rows, pass } = journey(source);
    await pass();
    const again = source.move(source.move(first, 'Later'), 'INBOX');
    expect(await pass()).toMatchObject({ created: 0 });
    expect(target.written).toEqual(['INBOX one']);
    expect(rows().map(({ sourceRef }) => sourceRef)).toEqual([again]);
    expect(source.fetched, 'and it is not read again for that').toEqual([first]);
  });

  it('brings today’s scan in another folder, and does not tell it as yesterday’s that moved', async () => {
    const source = mailbox();
    source.put('Scans', SCAN, 'nothing');
    const first = source.put('INBOX', SCAN, 'one');
    const { target, pass } = journey(source);
    await pass();
    source.drop(first);
    source.put('Scans', SCAN, 'a second one');
    const summary = await pass();
    expect(target.written.sort()).toEqual(['INBOX one', 'Scans a second one', 'Scans nothing']);
    expect(summary).toMatchObject({ created: 1 });
  });

  it('keeps what each of them was read, in step', async () => {
    const source = mailbox();
    source.put('INBOX', SCAN, 'one');
    const second = source.put('INBOX', SCAN, 'two');
    const { target, rows, pass } = journey(source);
    await pass();
    source.mark(second, ['$seen']);
    await pass();
    const { targetId } = rows().find(({ sourceRef }) => sourceRef === second)!;
    expect(target.keywordPatches).toEqual([{ targetId, add: ['$seen'], remove: [] }]);
    expect(target.written).toHaveLength(2);
    await pass();
    expect(target.keywordPatches).toHaveLength(1);
    // And marked as unread again, it is that one alone.
    source.mark(second, []);
    await pass();
    expect(target.keywordPatches.slice(1)).toEqual([{ targetId, add: [], remove: ['$seen'] }]);
  });

  it('keeps away the one whose copy was removed, and follows its other copy when it is put back (0092 T34)', async () => {
    const source = mailbox();
    const first = source.put('INBOX', SCAN, '1');
    source.put('INBOX', SCAN, '2');
    const elsewhere = source.put('Archive', SCAN, '1');
    const { target, ledger, pass, open } = journey(source);
    for (const _again of [1, 2]) await pass();
    expect([...target.written].sort()).toEqual(['Archive 1', 'INBOX 1', 'INBOX 2']);

    const row = (await ledger.findBySourceRef(TENANT, MAPPING, 'email', first))!;
    source.drop(first);
    await pass();
    await ledger.recordReportedDeletion(TENANT, MAPPING, 'email', row.naturalKeyHash);
    expect(await ledger.applyDeletion(TENANT, MAPPING, 'email', row.naturalKeyHash)).toBe(true);
    target.loses(row.targetId);

    source.move(elsewhere, 'INBOX');
    for (const _again of [1, 2, 3]) await pass();
    expect(target.written, 'nothing is copied once more').toHaveLength(3);
    expect((await open()).filter(({ decided }) => decided !== 'applied'), 'each of the two is in the old account').toEqual([]);
  });

  it('finds each its own copy, in a migration that is made anew', async () => {
    const source = mailbox();
    source.put('INBOX', SCAN, 'one');
    source.put('INBOX', SCAN, 'two');
    const { target, pass } = journey(source);
    await pass();
    expect(target.size()).toBe(2);
    // The new account has both, and the ledger lost what it knew (ADR-0020).
    const anew = journey(source, target, new MemoryLedger(), new MemoryCursorStore());
    expect(await anew.pass()).toMatchObject({ created: 0, adopted: 2 });
    expect(target.size()).toBe(2);
    expect(new Set(anew.rows().map(({ targetId }) => targetId)).size).toBe(2);
  });
});

describe('two letters under one Message-ID, and a new account that keeps one of each', () => {
  /** RFC 8621 §4.8 lets a server refuse a second message with the same Message-ID, and name the one it has. */
  const keepsOne = (source: Imap) => {
    const m = journey(source);
    const upsert = m.target.upsertEmail.bind(m.target);
    m.target.upsertEmail = async (...asked) => {
      const kept = asked[3]?.ofOtherLetters?.[0];
      if (!kept) return upsert(...asked);
      if (!kept.same) throw keepsOneOfEachMessageId();
      return { targetId: kept.targetId, created: false, adopted: true };
    };
    return m;
  };

  it('tells the second letter as one that could not be copied, and why', async () => {
    const source = new Imap();
    source.put('INBOX', SCAN, 'one');
    source.put('INBOX', SCAN, 'two');
    const { rows, pass } = keepsOne(source);
    await pass();
    expect(rows().map(({ status, lastError }) => [status, lastError])).toEqual([
      ['copied', undefined],
      ['failed', expect.stringContaining('one message for each Message-ID')],
    ]);
  });

  it('counts the very same letter twice as there: its copy is both', async () => {
    const source = new Imap();
    source.put('INBOX', SCAN, 'one');
    source.put('INBOX', SCAN, 'one');
    const { rows, pass } = keepsOne(source);
    await pass();
    expect(new Set(rows().map(({ targetId }) => targetId)).size).toBe(1);
    expect(rows().map(({ status }) => status)).toEqual(['copied', 'adopted']);
  });
});

describe('two letters under one Message-ID, one of which failed', () => {
  /** A new account that takes each letter but the first, until it is told to. */
  const refusesTheFirst = (source: Imap) => {
    const m = journey(source);
    const upsert = m.target.upsertEmail.bind(m.target);
    const refuse = { now: true };
    m.target.upsertEmail = (...asked) =>
      refuse.now && new TextDecoder().decode(asked[1].rfc822).endsWith('one') ? Promise.reject(new Error('no')) : upsert(...asked);
    return { ...m, refuse };
  };

  it('writes that one beside the other’s copy, also when the other has left the folder since', async () => {
    const source = new Imap();
    source.put('INBOX', SCAN, 'one');
    const second = source.put('INBOX', SCAN, 'two');
    source.put('Elsewhere', SCAN, 'three');
    const { target, rows, pass, refuse } = refusesTheFirst(source);
    await pass();
    source.drop(second);
    refuse.now = false;
    await pass();
    expect(target.written.sort()).toEqual(['Elsewhere three', 'INBOX one', 'INBOX two']);
    expect(new Set(rows().map(({ targetId }) => targetId)).size).toBe(3);
  });

  it('gives it its own copy, when the second was there before it', async () => {
    const source = new Imap();
    source.put('INBOX', SCAN, 'one');
    source.put('INBOX', SCAN, 'two');
    const { target, rows, pass, refuse } = refusesTheFirst(source);
    expect(await pass()).toMatchObject({ created: 1, adopted: 0 });
    refuse.now = false;
    expect(await pass()).toMatchObject({ created: 1, adopted: 0 });
    expect(target.written).toEqual(['INBOX two', 'INBOX one']);
    expect(new Set(rows().map(({ targetId }) => targetId)).size).toBe(2);
  });
});

describe('a server that numbers the folder again', () => {
  it('has each scan told by what it says, each of them read once, and nothing copied again', async () => {
    const source = new Imap();
    for (let n = 1; n <= 40; n += 1) source.put('INBOX', SCAN, `scan ${n}`);
    const { target, rows, pass } = journey(source);
    await pass();
    source.drop('INBOX:1');
    source.numberAgain('INBOX');
    source.fetched = [];
    expect(await pass()).toMatchObject({ created: 0 });
    expect(source.fetched).toHaveLength(39);
    expect(target.written).toHaveLength(40);
    expect(new Set(rows().slice(1).map(({ sourceRef }) => sourceRef)).size).toBe(39);
    source.put('INBOX', SCAN, 'scan 41');
    expect(await pass()).toMatchObject({ created: 1 });
  });
});

/**
 * An account whose copying began with a release before this one. There one row was all that such letters had: the first was
 * copied, the others were counted as there, and the row was given the number of the last one that was seen.
 */
describe.each(mailboxes.flatMap(([name, mailbox]) => [
  [name, 'began with that release', mailbox, false] as const,
  // Its one row was written by this release, which went back for a day.
  [name, 'this release went back to it', mailbox, true] as const,
]))('the scans that an earlier release left behind, in %s, where %s', (_name, _how, mailbox, saysWhenItCame) => {
  /** Each of these in the inbox in turn: the first copied, the others passed by, and the folder read to its end. */
  async function asItWasLeft(source: Imap | Graph, pages: string[]) {
    const handles = [source.put('INBOX', SCAN, pages[0]!)];
    const one = journey(source);
    await one.pass();
    for (const page of pages.slice(1)) handles.push(source.put('INBOX', SCAN, page));
    await readBefore(source, one.cursors);
    await one.ledger.recordSourceRef!(TENANT, MAPPING, 'email', KEY, handles.at(-1)!);
    if (!saysWhenItCame) for (const [key, row] of one.ledger.rows) one.ledger.rows.set(key, { ...row, arrivedAt: undefined });
    await one.cursors.forget(TENANT, MAPPING, oldMovesAskedKey('email'));
    later();
    return { ...one, handles };
  }
  /** That release read the folder to its end. */
  async function readBefore(source: Imap | Graph, cursors: MemoryCursorStore) {
    await cursors.set(TENANT, MAPPING, 'INBOX', (await source.listSince({ path: 'INBOX', specialUse: 'inbox' })).nextCursor);
    await cursors.set(TENANT, MAPPING, askedByAnEarlierReleaseKey('email'), { value: 'asked' });
  }

  it('each come over after the update, and none of them twice', async () => {
    const { target, pass } = await asItWasLeft(mailbox(), ['one', 'two', 'three']);
    for (let i = 0; i < 4; i += 1) await pass();
    expect(target.written).toEqual(['INBOX one', 'INBOX two', 'INBOX three']);
  });

  it('the one that is left of them comes over, where those before it were thrown away', async () => {
    const source = mailbox();
    const { target, handles, pass } = await asItWasLeft(source, ['yesterday', 'today']);
    source.drop(handles[0]!);
    for (let i = 0; i < 4; i += 1) await pass();
    expect(target.written).toEqual(['INBOX yesterday', 'INBOX today']);
  });

  it('come over as well where the row has the bytes of one that was not copied', async () => {
    const { target, ledger, rows, pass } = await asItWasLeft(mailbox(), ['one', 'two']);
    const row = (await ledger.find(TENANT, MAPPING, 'email', KEY))!;
    // That release wrote the row anew, and it does not know of the moment that a letter came in.
    await ledger.recordUpdate({ ...row, arrivedAt: undefined, contentHash: contentHash(bytes(SCAN, 'two')) });
    for (let i = 0; i < 4; i += 1) await pass();
    expect(target.written).toEqual(['INBOX one', 'INBOX two']);
    expect(new Set(rows().map(({ targetId }) => targetId)).size, 'each row with a copy of its own').toBe(2);
    const before = target.asked;
    await pass();
    expect(target.asked, 'and the new account is not asked again on a quiet day').toBe(before);
  });

  it('and the one that it had copied is read once for it, and not again when the next one comes', async () => {
    const source = mailbox();
    const { target, pass } = await asItWasLeft(source, ['one']);
    for (let i = 0; i < 2; i += 1) await pass();
    source.fetched = [];
    const asked = target.asked;
    const two = source.put('INBOX', SCAN, 'two');
    await pass();
    expect(source.fetched).toEqual([two]);
    expect(target.asked, 'nor is its copy').toBe(asked);
    expect(target.holds()).toEqual(['one', 'two']);
  });

  it('are asked about once more where that release ran again in between', async () => {
    const source = mailbox();
    const { cursors, target, pass } = await asItWasLeft(source, ['one', 'two']);
    for (let i = 0; i < 3; i += 1) await pass();
    expect(await cursors.get(TENANT, MAPPING, askedByAnEarlierReleaseKey('email'))).toBeUndefined();
    // Back to that release for a day, which passes a third one by, and up again.
    source.put('INBOX', SCAN, 'three');
    await readBefore(source, cursors);
    for (let i = 0; i < 3; i += 1) await pass();
    expect(target.written).toEqual(['INBOX one', 'INBOX two', 'INBOX three']);
  });
});

/** As alpha.59 left the books: how long each letter is, and not when it came in, and that it had asked of everything. */
async function asAlpha59LeftIt({ ledger, cursors, target }: ReturnType<typeof journey>, source: Imap | Graph): Promise<void> {
  const letters = [...source.boxes.values()].flatMap(({ list }) => list as ReadonlyArray<{ readonly id: string; readonly text: string }>);
  for (const [key, row] of ledger.rows) {
    const text = target.text.get(row.targetId) ?? '';
    const id = letters.find((one) => one.text === text)?.id ?? SCAN;
    ledger.rows.set(key, { ...row, arrivedAt: undefined, sizeBytes: bytes(id, text).byteLength });
  }
  for (const path of source.boxes.keys()) await cursors.set(TENANT, MAPPING, path, (await source.listSince({ path, specialUse: 'normal' })).nextCursor);
  await cursors.set(TENANT, MAPPING, askedByAnEarlierReleaseKey('email'), { value: 'asked' });
  await cursors.forget(TENANT, MAPPING, oldMovesAskedKey('email'));
}

describe('of two scans that were there before the first copy, the one that an earlier release did not copy', () => {
  it.each([
    ['over IMAP, by how long it is, for its row has the number of the other one', () => new Imap(), true],
    ['at Microsoft, by its number', () => new Graph(), false],
  ] as const)('comes over after the update, also where it is the only one left: %s', async (_how, mailbox, hasItsNumber) => {
    const source = mailbox();
    const long = new Date(Date.now() - 86_400_000).toISOString();
    const one = source.put('INBOX', SCAN, 'one', [], long);
    const m = journey(source);
    await m.pass();
    const other = source.put('INBOX', SCAN, 'the other', [], long);
    await asAlpha59LeftIt(m, source);
    if (hasItsNumber) await m.ledger.recordSourceRef(TENANT, MAPPING, 'email', KEY, other);
    source.drop(one);
    for (let i = 0; i < 4; i += 1) await m.pass();
    expect(m.target.holds()).toEqual(['one', 'the other']);
  });
});

it.each(mailboxes)('a copy that an earlier release offered for removal by mistake is offered no more after the update, in %s', async (_name, mailbox) => {
  const source = mailbox();
  source.folder('Trash');
  const one = source.put('INBOX', SCAN, 'one');
  const two = source.put('Sent', SCAN, 'two');
  const m = journey(source);
  await m.pass();
  source.move(one, 'Trash');
  const now = source.move(two, 'INBOX');
  await asAlpha59LeftIt(m, source);
  // It took the second scan for the first, and so the copy of the second for one whose letter is gone.
  const ofTheSecond = m.rows().find(({ targetId }) => m.target.text.get(targetId) === 'two')!;
  await m.ledger.recordSourceRef(TENANT, MAPPING, 'email', KEY, now);
  await m.ledger.recordTrashedDeletion(TENANT, MAPPING, 'email', ofTheSecond.naturalKeyHash);
  expect(await m.open()).toHaveLength(1);
  for (let i = 0; i < 3; i += 1) await m.pass();
  expect(await m.open()).toEqual([]);
  expect(m.target.holds()).toEqual(['one', 'two']);
});

it('two scans that an earlier release took for one another are told apart after the update', async () => {
  const source = new Imap();
  const one = source.put('Sent', SCAN, 'one');
  later();
  const two = source.put('Projects', SCAN, 'two');
  const m = journey(source);
  await m.pass();
  // The first was filed, and the second came to lie where that one was, with its very number.
  const filed = source.move(one, 'Scans');
  source.numberAgain('Sent');
  const there = source.move(two, 'Sent');
  expect(there).toBe(one);
  await asAlpha59LeftIt(m, source);
  const ofTheSecond = m.rows().find(({ targetId }) => m.target.text.get(targetId) === 'two')!;
  await m.ledger.recordMove(TENANT, MAPPING, 'email', ofTheSecond.naturalKeyHash, 'Scans', undefined, undefined, false);
  await m.ledger.recordMovedRef(TENANT, MAPPING, 'email', ofTheSecond.naturalKeyHash, filed);
  for (let i = 0; i < 3; i += 1) await m.pass();
  const isNow = Object.fromEntries(m.rows().map((row) => [m.target.text.get(row.targetId), [row.movedToCollection ?? row.collection, row.movedRef ?? row.sourceRef]]));
  expect(isNow).toEqual({ one: ['Scans', filed], two: ['Sent', there] });
  // A copy keeps the marks it has once its letter was filed (0171). And those of the other one are not its own.
  source.mark(there, ['$seen']);
  await m.pass();
  expect({ one: m.target.marksOf('one'), two: m.target.marksOf('two') }).toEqual({ one: [[]], two: [[]] });
});

it.each(mailboxes)('a mark goes to no copy of a letter that was filed from there, in %s', async (_name, mailbox) => {
  const source = mailbox();
  source.folder('Scans');
  const one = source.put('Sent', SCAN, 'one');
  later();
  const two = source.put('Projects', SCAN, 'two');
  const { target, pass } = journey(source);
  await pass();
  source.move(one, 'Scans');
  const there = source.move(two, 'Sent');
  for (let i = 0; i < 2; i += 1) await pass();
  source.mark(there, ['$seen']);
  for (let i = 0; i < 2; i += 1) await pass();
  expect({ one: target.marksOf('one'), two: target.marksOf('two') }).toEqual({ one: [[]], two: [[]] });
});

it('the scan that an earlier release left behind comes over after the update, also where the server numbered a full folder again that day', async () => {
  const source = new Imap();
  for (let n = 1; n <= 25; n += 1) source.put('INBOX', `<${n}@example.org>`, `letter ${n}`);
  const one = source.put('INBOX', SCAN, 'one');
  const m = journey(source);
  await m.pass();
  source.put('INBOX', SCAN, 'the other');
  await asAlpha59LeftIt(m, source);
  // So every letter there has another number than its row, and that says nothing of any of them.
  source.drop('INBOX:1');
  source.drop(one);
  source.numberAgain('INBOX');
  for (let i = 0; i < 4; i += 1) await m.pass();
  expect(m.target.holds().filter((text) => !text.startsWith('letter'))).toEqual(['one', 'the other']);
});

it('after the update a folder of ordinary mail that is numbered again is not read for it', async () => {
  const source = new Imap();
  for (let n = 1; n <= 5; n += 1) source.put('INBOX', `<${n}@example.org>`, `letter ${n}`);
  const m = journey(source);
  await m.pass();
  await asAlpha59LeftIt(m, source);
  for (let i = 0; i < 2; i += 1) await m.pass();
  source.drop('INBOX:1');
  source.numberAgain('INBOX');
  source.fetched = [];
  for (let i = 0; i < 2; i += 1) await m.pass();
  expect(source.fetched).toEqual([]);
  expect(m.target.size()).toBe(5);
});

it('a letter in many folders, each put back where it was: nothing is read, and nothing is copied', async () => {
  const source = new Imap();
  const letter = '<ordinary@example.org>';
  const folders = Array.from({ length: 30 }, (_, n) => `Folder ${n}`);
  source.folder('Later');
  const put = folders.map((path) => source.put(path, letter, 'hello'));
  const { target, pass } = journey(source);
  await pass();
  expect(target.written).toHaveLength(30);
  source.fetched = [];
  for (const [n, handle] of put.entries()) source.move(source.move(handle, 'Later'), folders[n]!);
  expect(await pass()).toMatchObject({ created: 0 });
  expect(source.fetched).toEqual([]);
});
