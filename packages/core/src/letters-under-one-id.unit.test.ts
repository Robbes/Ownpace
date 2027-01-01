// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHICH EMAIL A ROW IS OF, where several have one Message-ID (0092 T17, 2027-01-01). Whole passes are held to it in
 * `several-letters-under-one-id.unit.test.ts`. This holds the choice alone: which copies are asked when they were sent, and
 * which emails are read for it. Both are requests to a server, and an ordinary mailbox has to cost none of them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, contentHash, letterKeyHash, MESSAGE_IDS_OF_SEVERAL_KEY, naturalKeyHash, placeKeyHash, type LedgerRecord, type MailItem } from '@openmig/shared';
import { isCalledDrafts, LettersUnderOneId } from './letters-under-one-id.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('00920173-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00920173-e29b-41d4-a716-446655440002');
const SCAN = '<scan@printer.example>';
const KEY = naturalKeyHash(SCAN);
/** When the copies of the tests were made. */
const NINE = '2027-01-01T09:00:00.000Z';

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date(NINE) }));
afterEach(() => void vi.useRealTimers());

const letter = (sentAt: number | undefined, more: Partial<MailItem> & { at?: string } = {}): MailItem => {
  const { at = 'INBOX:1', ...rest } = more;
  return {
    messageId: SCAN,
    folder: { path: at.split(':')[0]!, specialUse: 'normal' },
    keywords: [],
    receivedAt: '2027-01-01T08:00:00.000Z',
    sourceRef: at,
    ...(sentAt === undefined ? {} : { sentAt }),
    ...rest,
  };
};
const text = (sentAt: number | undefined, says = `page of ${sentAt}`): Uint8Array =>
  new TextEncoder().encode(`Message-ID: ${SCAN}\r\n${sentAt === undefined ? '' : `Date: ${new Date(sentAt * 1000).toUTCString()}\r\n`}\r\n${says}`);

/** The row of a further folder. */
const place = (collection: string, targetId: string, more: Partial<LedgerRecord> = {}): Partial<LedgerRecord> => ({ collection, targetId, naturalKeyHash: placeKeyHash(KEY, collection), placeOf: KEY, sourceRef: `${collection}:1`, ...more });

/** A ledger with these rows, and what the new and the old account say when they are asked. */
async function given(rows: ReadonlyArray<Partial<LedgerRecord>> = [], says: Readonly<Record<string, number | undefined>> = {}, reads: (item: MailItem) => Uint8Array = (item) => text(item.sentAt)) {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  for (const row of rows) {
    await ledger.recordIfAbsent({
      tenantId: TENANT, mappingId: MAPPING, itemType: 'email', naturalKeyHash: KEY, naturalKey: 'scan@printer.example', contentHash: contentHash(text(100)), targetId: 'copy', createdAt: NINE,
      status: 'copied', collection: 'INBOX', sourceRef: 'INBOX:1', ...row,
    });
  }
  const asked: string[] = [];
  const read: string[] = [];
  let requests = 0;
  /** Judged by what a listing shows, as after the switch. Before it a folder waits until it is read whole (`isReadNext`). */
  const pass = (isReadNext = false) =>
    LettersUnderOneId.of({
      tenantId: TENANT,
      mappingId: MAPPING,
      ledger,
      cursors,
      isOfDrafts: (path) => path === 'Mine',
      askTheCopies: async (some) => {
        asked.push(...some.map(({ targetId }) => targetId));
        requests += 1;
        return some.map(({ targetId }) => says[targetId]);
      },
      read: async (item) => {
        read.push(item.sourceRef);
        return reads(item);
      },
      isReadNext,
    });
  const row = (key = KEY) => ledger.find(TENANT, MAPPING, 'email', key);
  /** The ids that several emails have, as they are kept for the next pass. */
  const several = async () => (JSON.parse((await cursors.get(TENANT, MAPPING, MESSAGE_IDS_OF_SEVERAL_KEY))?.value ?? '{"several":[]}') as { several: unknown[] }).several;
  const letters = await pass();
  return { ledger, cursors, letters, pass, asked, read, row, several, requests: () => requests };
}

/** All there is in a folder, as one that is read from its beginning. */
const WHOLE = true;
const LATE = { receivedAt: '2027-01-01T09:30:00.000Z' };
/** Two moments after the copies of the tests were made, as an email says it. */
const [TEN, ELEVEN] = [10, 11].map((hour) => Date.UTC(2027, 0, 1, hour) / 1000) as [number, number];

describe('the key of an email', () => {
  it('is that of its Message-ID, and has its date in it where that is the key of one that was sent at another moment', async () => {
    const { letters, several } = await given();
    expect([letters.keyOf(SCAN, 100), letters.keyOf(SCAN, 200)]).toEqual([KEY, KEY]);
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' }), letter(100, { at: 'INBOX:3' })]);
    expect([letters.keyOf(SCAN, 100), letters.keyOf(SCAN, 200), letters.keyOf(SCAN, undefined)]).toEqual([KEY, letterKeyHash(SCAN, 200), KEY]);
    expect(letters.keyOf('<hello@home.example>', 200)).toBe(naturalKeyHash('<hello@home.example>'));
    expect(await several()).toEqual([{ messageId: SCAN, first: 100 }]);
  });

  it('is the same on the next pass, whichever of them that one sees first', async () => {
    const { letters, pass } = await given();
    await letters.lookAt('INBOX', [letter(100), letter(200)]);
    const next = await pass();
    await next.lookAt('INBOX', [letter(300), letter(200), letter(100)]);
    expect([next.keyOf(SCAN, 100), next.keyOf(SCAN, 200), next.keyOf(SCAN, 300)]).toEqual([KEY, letterKeyHash(SCAN, 200), letterKeyHash(SCAN, 300)]);
  });

  it('is that of the id alone for two with one date, among drafts, and for what has no id or no date', async () => {
    const { letters, several } = await given();
    await letters.lookAt('INBOX', [letter(100), letter(100, { at: 'INBOX:2' }), letter(undefined, { at: 'INBOX:3' })]);
    await letters.lookAt('Mine', [letter(100, { at: 'Mine:1' }), letter(200, { at: 'Mine:2' })]);
    await letters.lookAt('INBOX/Concepten', [letter(100, { at: 'INBOX/Concepten:1' }), letter(200, { at: 'INBOX/Concepten:2' })]);
    await letters.lookAt('INBOX', [letter(100, { messageId: '<>' }), letter(200, { messageId: '<>' })]);
    expect(await several()).toEqual([]);
    expect([letters.sentAt(letter(100)), letters.sentAt(letter(100, { at: 'Mine:1' })), letters.sentAt(letter(100, { at: 'Templates:1' }))]).toEqual([100, undefined, undefined]);
  });

  it('is found for what a listing only names, by the date beside each', async () => {
    const { letters } = await given();
    await letters.lookAt('INBOX', [letter(100), letter(200)]);
    expect(letters.keysIn('INBOX', [SCAN, SCAN, '<>', '<hello@home.example>'], [100, 200, 300, undefined])).toEqual([KEY, letterKeyHash(SCAN, 200), naturalKeyHash('<hello@home.example>')]);
    expect(letters.keysIn('Mine', [SCAN], [200])).toEqual([KEY]);
    expect(letters.keysIn('INBOX', [SCAN]), 'a source that names no dates').toEqual([KEY]);
  });

  it('counts the folders of what is still being written by their own names too, and no others', () => {
    const these = ['Drafts', 'INBOX.Concepten', 'Mail/Entwürfe', 'INBOX\\Brouillons', 'Sjablonen', ' Templates ', 'Drafts (1)', 'Черновики', 'Te verzenden'];
    for (const path of these) expect([path, isCalledDrafts(path)]).toEqual([path, true]);
    for (const path of ['INBOX', 'Drafts of the book', 'Concepten/Done', 'Scans', 'Sent']) expect([path, isCalledDrafts(path)]).toEqual([path, false]);
  });
});

describe('a row that says when its email was sent', () => {
  it('tells at once that one with another date is another email, and nobody is asked', async () => {
    const { letters, asked, read, several } = await given([{ sentAt: 100 }]);
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:9' })]);
    expect(await several()).toEqual([]);
    await letters.lookAt('INBOX', [letter(200)]);
    expect([letters.keyOf(SCAN, 200), asked, read, await several()]).toEqual([letterKeyHash(SCAN, 200), [], [], [{ messageId: SCAN, first: 100 }]]);
  });

  it('is not asked about what says no date, or is being written, and the row of a draft tells nothing of what was sent', async () => {
    const { letters, several } = await given([{ sentAt: 100 }]);
    await letters.lookAt('INBOX', [letter(undefined)]);
    await letters.lookAt('Mine', [letter(200, { at: 'Mine:1' })]);
    expect(await several()).toEqual([]);
    const draft = await given([{ collection: 'Mine' }], { copy: 50 });
    await draft.letters.lookAt('INBOX', [letter(200)], WHOLE);
    expect([await draft.several(), draft.asked]).toEqual([[], []]);
  });

  it('keeps the number of its email, whatever comes beside it', async () => {
    const { letters, row } = await given([{ sentAt: 100 }]);
    await letters.lookAt('Scans', [letter(200, { at: 'Scans:1' })], WHOLE);
    expect((await row())!.sourceRef).toBe('INBOX:1');
  });
});

describe('a row of an earlier release, which does not say it', () => {
  it('has its copy asked when its email is met, once, and says it from then on', async () => {
    const { letters, asked, read, row, several, pass } = await given([{}], { copy: 100 });
    await letters.lookAt('INBOX', [letter(100)]);
    expect([(await row())!.sentAt, asked, read, await several()]).toEqual([100, ['copy'], [], []]);
    for (const again of [letters, await pass()]) await again.lookAt('Scans', [letter(100, { at: 'Scans:2' })]);
    expect(asked).toEqual(['copy']);
  });

  it.each([
    ['is where the row has it, with the number that the row has', letter(200)],
    ['came in later', letter(200, LATE)],
    ['is in another folder', letter(200, { at: 'Scans:2' })],
  ])('is found out to be of another one, where the one that is met %s', async (_how, other) => {
    for (const all of [false, WHOLE]) {
      const { letters, read, several, row } = await given([{}], { copy: 100 });
      await letters.lookAt(other.folder.path, [other], all);
      expect([read, await several(), (await row())!.sentAt]).toEqual([[other.sourceRef], [{ messageId: SCAN, first: 100 }], 100]);
      expect(letters.keyOf(SCAN, 200)).toBe(letterKeyHash(SCAN, 200));
    }
  });

  it('has the number of its own email once all of its folder is seen, for that release gave it that of the last one that it saw there', async () => {
    const number = async (...there: MailItem[]) => {
      const { letters, row } = await given([{ sourceRef: 'INBOX:2' }], { copy: 100 });
      await letters.lookAt('Scans', [letter(200, { at: 'Scans:1' })], WHOLE);
      expect((await row())!.sourceRef, 'another folder does not say it').toBe('INBOX:2');
      await letters.lookAt('INBOX', there, WHOLE);
      return (await row())!.sourceRef;
    };
    expect(await number(letter(100), letter(200, { at: 'INBOX:2' }))).toBe('INBOX:1');
    expect(await number(letter(200, { at: 'INBOX:2' })), 'and none where it is there no more').toBeUndefined();
  });

  it('is of another one than all that are there, and one of them is read for it', async () => {
    const { letters, read, several } = await given([{}], { copy: 50 });
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' }), letter(300, { at: 'INBOX:3' })], WHOLE);
    expect([read, await several()]).toEqual([['INBOX:1'], [{ messageId: SCAN, first: 50 }]]);
  });

  it('is of another one only where the email says so itself: it is read before it is called that', async () => {
    const { letters, asked, read, row, several } = await given([{}], { copy: 100 }, () => text(100));
    // The listing and the copy do not say the same. The email does.
    await letters.lookAt('INBOX', [letter(101)]);
    expect([asked, read, await several(), (await row())!.sentAt]).toEqual([['copy'], ['INBOX:1'], [], 101]);
    // And where it says what neither of them does, it is no proof that they are one.
    const neither = await given([{}], { copy: 100 }, () => text(205));
    await neither.letters.lookAt('INBOX', [letter(200)]);
    expect(await neither.several()).toEqual([{ messageId: SCAN, first: 100 }]);
  });

  it('is read for the one that no copy knows, and not for one that is known', async () => {
    const { letters, row, read } = await given([{}, place('Sent', 'in Sent')], { copy: 201, 'in Sent': 100 }, (item) => text(item.sentAt === 200 ? 201 : item.sentAt));
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })]);
    expect([read, (await row())!.sentAt]).toEqual([['INBOX:2'], 200]);
  });

  it('is of another one where that cannot be read just now: then that one is tried, and told if it cannot be copied', async () => {
    const { letters, several } = await given([{}], { copy: 100 }, () => {
      throw new Error('Socket timeout');
    });
    await letters.lookAt('INBOX', [letter(200)]);
    expect(await several()).toEqual([{ messageId: SCAN, first: 100 }]);
  });

  it('is not of another one where the email has two dates, and each account goes by another of them', async () => {
    const two = new TextEncoder().encode(`Message-ID: ${SCAN}\r\nDate: ${new Date(100_000).toUTCString()}\r\nDate: ${new Date(200_000).toUTCString()}\r\n\r\nhello`);
    const { letters, several, row } = await given([{}], { copy: 100 }, () => two);
    await letters.lookAt('INBOX', [letter(200)]);
    expect([await several(), (await row())!.sentAt]).toEqual([[], 200]);
  });

  it('is not held against a draft, whose date is that of its last save', async () => {
    const { letters, asked, read, several } = await given([{ collection: 'Sent' }], { copy: 200 });
    await letters.lookAt('Mine', [letter(100, { at: 'Mine:1' })]);
    expect([asked, read, await several()]).toEqual([[], [], []]);
  });

  it('is not asked about where there is no copy, or none any more', async () => {
    for (const none of [{ status: 'failed' as const, targetId: '', contentHash: '' }, { status: 'tombstoned' as const }]) {
      const { letters, asked } = await given([none], { '': 100, copy: 100 });
      await letters.lookAt('INBOX', [letter(200)]);
      expect(asked).toEqual([]);
    }
  });

  it('is asked with a whole mailbox of them at once, and of no more than three hundred the email is read to be sure', async () => {
    const mailbox = Array.from({ length: 1200 }, (_, n) => letter(1000 + n, { messageId: `<${n}@home.example>`, at: `INBOX:${n}` }));
    const rows = mailbox.map((item, n) => ({ naturalKeyHash: naturalKeyHash(item.messageId), naturalKey: item.messageId, targetId: `c${n}` }));
    const right = await given(rows, Object.fromEntries(mailbox.map((item, n) => [`c${n}`, item.sentAt])));
    await right.letters.lookAt('INBOX', mailbox, WHOLE);
    expect([right.requests(), right.read.length, [...right.ledger.rows.values()].filter(({ sentAt }) => sentAt === undefined).length]).toEqual([3, 0, 0]);
    // The new account reads no date as the old one does. That says nothing of any of them.
    const askew = await given(rows, Object.fromEntries(mailbox.map((item, n) => [`c${n}`, item.sentAt! + 1])), (item) => text(item.sentAt! + 1));
    await askew.letters.lookAt('INBOX', mailbox, WHOLE);
    expect([askew.read.length, await askew.several(), [...askew.ledger.rows.values()].every(({ sentAt }, n) => sentAt === 1000 + n)]).toEqual([300, [], true]);
    // And an ordinary mailbox whose copies were all filed elsewhere is read for nothing.
    const filed = await given(rows);
    await filed.letters.lookAt('INBOX', mailbox, WHOLE);
    expect([filed.read.length, await filed.several()]).toEqual([0, []]);
  });
});

describe('and whose copy cannot be asked: its owner filed it elsewhere, or threw it away', () => {
  it('is of the one email that lies where it was copied from, once all of that folder is seen', async () => {
    const { letters, read, row, several } = await given([{}]);
    await letters.lookAt('INBOX', [letter(100)]);
    await letters.lookAt('Scans', [letter(300, { at: 'Scans:2' })], WHOLE);
    expect((await row())!.sentAt, 'only what changed there, or another folder, says nothing of it').toBeUndefined();
    await letters.lookAt('INBOX', [letter(100)], WHOLE);
    expect([(await row())!.sentAt, read, await several()]).toEqual([100, [], []]);
    await letters.lookAt('Scans', [letter(300, { at: 'Scans:2' })]);
    expect(letters.keyOf(SCAN, 300), 'and from then on another one is known').toBe(letterKeyHash(SCAN, 300));
  });

  it('and where the old account tells of it as moved, of the one that lies there', async () => {
    const { letters, row } = await given([{ movedToCollection: 'Scans' }]);
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:2' })], WHOLE);
    expect((await row())!.sentAt).toBe(100);
  });

  it('is not of one that was sent and came in after the copy was made, in whatever folder that is', async () => {
    const { letters, several, row, pass } = await given([{}]);
    await letters.lookAt('Scans', [letter(TEN, { at: 'Scans:1', receivedAt: new Date(TEN * 1000).toISOString() })]);
    expect(await several()).toEqual([{ messageId: SCAN, first: null, others: [TEN] }]);
    const next = await pass();
    await next.lookAt('INBOX', [letter(ELEVEN, { at: 'INBOX:3', receivedAt: new Date(ELEVEN * 1000).toISOString() })]);
    expect([TEN, ELEVEN, 100].map((at) => next.keyOf(SCAN, at))).toEqual([letterKeyHash(SCAN, TEN), letterKeyHash(SCAN, ELEVEN), KEY]);
    // And once its own is met, it has the key of the id alone.
    await next.lookAt('INBOX', [letter(100), letter(ELEVEN, { at: 'INBOX:3', receivedAt: new Date(ELEVEN * 1000).toISOString() })], WHOLE);
    expect([(await row())!.sentAt, await several()]).toEqual([100, [{ messageId: SCAN, first: 100 }]]);
    // Also where it is the only one that lies there.
    const gone = await given([{}]);
    await gone.letters.lookAt('INBOX', [letter(TEN, { receivedAt: new Date(TEN * 1000).toISOString() })], WHOLE);
    expect([(await gone.row())!.sentAt, await gone.several()]).toEqual([undefined, [{ messageId: SCAN, first: null, others: [TEN] }]]);
  });

  it.each([
    ['one with a date of before it, that came in later, as a letter that came through a mailing list as well', letter(100, LATE)],
    ['one with a date of after it, that was there already, as from a computer with a wrong clock', letter(TEN)],
    ['one of some minutes later, as the clocks of two servers differ', letter(Date.parse(NINE) / 1000 + 540, { receivedAt: '2027-01-01T09:09:00.000Z' })],
  ])('can be of %s', async (_which, item) => {
    const { letters, several } = await given([{}]);
    await letters.lookAt('INBOX', [item]);
    expect(await several()).toEqual([]);
  });

  it('is of the one with the bytes that were copied, where several lie there, and that one has its number', async () => {
    const { letters, read, row, several } = await given([{ contentHash: contentHash(text(200)), sourceRef: 'INBOX:3' }]);
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' }), letter(300, { at: 'INBOX:3' })], WHOLE);
    expect([(await row())!.sentAt, (await row())!.sourceRef, await several(), read]).toEqual([200, 'INBOX:2', [{ messageId: SCAN, first: 200 }], ['INBOX:1', 'INBOX:2']]);
  });

  it('and of two versions of one email, which have one date, the first counts: that is the one that was copied', async () => {
    const { letters, row } = await given([{ contentHash: contentHash(text(100)) }], {}, ({ sourceRef, sentAt }) => (sourceRef === 'INBOX:2' ? text(sentAt, 'through the list') : text(sentAt)));
    await letters.lookAt('INBOX', [letter(100), letter(100, { at: 'INBOX:2' }), letter(200, { at: 'INBOX:3' })], WHOLE);
    expect((await row())!.sentAt).toBe(100);
  });

  it('for which those of nearly its size are read first, and not more than twenty-five', async () => {
    const many = Array.from({ length: 40 }, (_, n) => letter(100 + n, { at: `INBOX:${n}`, size: 1000 + n }));
    const found = await given([{ contentHash: contentHash(text(130)), sizeBytes: 1030 }]);
    await found.letters.lookAt('INBOX', many, WHOLE);
    expect([found.read, (await found.row())!.sentAt]).toEqual([['INBOX:30'], 130]);
    const nowhere = await given([{ contentHash: contentHash(text(7)), sizeBytes: 1030 }]);
    await nowhere.letters.lookAt('INBOX', many, WHOLE);
    expect(nowhere.read.length).toBe(25);
  });

  it('is of nobody where none of several has those bytes: each of them has a key of its own, or one would stay away for good', async () => {
    const { letters, row, several } = await given([{ contentHash: contentHash(text(7)) }]);
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
    expect([await several(), (await row())!.sentAt, (await row())!.sourceRef]).toEqual([[{ messageId: SCAN, first: null }], undefined, undefined]);
    // And so has any other one that is met from here on, wherever it comes from and whenever it came in.
    expect([100, 200, 7].map((at) => letters.keyOf(SCAN, at))).toEqual([100, 200, 7].map((at) => letterKeyHash(SCAN, at)));
    await letters.lookAt('Scans', [letter(300, { at: 'Scans:1' })], WHOLE);
    await letters.lookAt('INBOX', [letter(TEN, { at: 'INBOX:3', receivedAt: new Date(TEN * 1000).toISOString() })]);
    expect(await several()).toEqual([{ messageId: SCAN, first: null }]);
  });

  it('nor where its own folder was seen before, without it', async () => {
    const { letters, several } = await given([{}]);
    await letters.lookAt('INBOX', [letter(100, { messageId: '<hello@home.example>' })], WHOLE);
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:1' }), letter(200, { at: 'Scans:2' })], WHOLE);
    expect(await several()).toEqual([{ messageId: SCAN, first: null }]);
  });

  it('and then its row ends, for the check would miss its copy for good, and so does that of one in a further folder that nobody can tell there', async () => {
    const { letters, row } = await given([{ contentHash: contentHash(text(7)) }, place('Scans', 'in Scans', { contentHash: contentHash(text(7)) }), place('Later', 'in Later')]);
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
    const status = async () => Promise.all([KEY, ...['Scans', 'Later'].map((folder) => placeKeyHash(KEY, folder))].map(async (key) => (await row(key))?.status));
    expect(await status()).toEqual(['superseded', 'copied', 'copied']);
    await letters.lookAt('Scans', [letter(300, { at: 'Scans:1' }), letter(400, { at: 'Scans:2' })], WHOLE);
    expect(await status()).toEqual(['superseded', 'superseded', 'copied']);
  });

  it('but not one whose copy says it, nor the first while it can be found yet', async () => {
    const { letters, row } = await given([{ contentHash: contentHash(text(7)) }, place('Scans', 'in Scans')], { 'in Scans': 300 });
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
    expect(await row(letterKeyHash(SCAN, 300))).toMatchObject({ targetId: 'in Scans', status: 'copied' });
    const beside = await given([{ contentHash: contentHash(text(7)) }, place('INBOX', 'beside it', { movedToCollection: 'INBOX' })], { 'beside it': 200 });
    await beside.letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
    expect(await beside.row(letterKeyHash(SCAN, 200))).toMatchObject({ targetId: 'beside it', status: 'copied' });
    const later = await given([{}, place('INBOX', 'in INBOX')], { 'in INBOX': TEN });
    await later.letters.lookAt('INBOX', [letter(100, { messageId: '<hello@home.example>' })], WHOLE);
    await later.letters.lookAt('INBOX', [letter(TEN, { at: 'INBOX:3', receivedAt: new Date(TEN * 1000).toISOString() })]);
    expect([await later.several(), (await later.row())!.status]).toEqual([[{ messageId: SCAN, first: null, others: [TEN] }], 'copied']);
  });

  it('and a copy in a further folder is not of one that has a row, where that is the only one there by now', async () => {
    const ofAnother = { naturalKeyHash: letterKeyHash(SCAN, 200), targetId: 'copy of 200', sentAt: 200 };
    const { letters, read, row } = await given([{ sentAt: 100 }, ofAnother, place('Scans', 'in Scans'), place('Sent', 'in Sent')]);
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
    await letters.lookAt('Scans', [letter(200, { at: 'Scans:1' })], WHOLE);
    expect((await row(placeKeyHash(KEY, 'Scans')))!.sentAt).toBeUndefined();
    // And of one that has none it is, without a look at what it says.
    await letters.lookAt('Sent', [letter(300, { at: 'Sent:1' })], WHOLE);
    expect([await row(letterKeyHash(SCAN, 300)), read]).toEqual([expect.objectContaining({ targetId: 'in Sent' }), []]);
  });

  it('and of an email that shares its id with no other our books are asked once, however many of them there are', async () => {
    const { letters, ledger, read, row } = await given([{}]);
    const asked = vi.spyOn(ledger, 'findMany');
    await letters.lookAt('INBOX', [letter(100)], WHOLE);
    expect([asked.mock.calls.length, read, (await row())!.sentAt]).toEqual([1, [], 100]);
  });

  it('and two that lie together in another folder are two, whichever of them was copied, once all of that folder was seen', async () => {
    const { letters, several, pass } = await given([{}]);
    const two = [letter(100, { at: 'Scans:1' }), letter(200, { at: 'Scans:2' })];
    await letters.lookAt('Scans', two);
    expect(await several()).toEqual([]);
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:9', messageId: '<hello@home.example>' })], WHOLE);
    await (await pass()).lookAt('Scans', two);
    expect(await several()).toEqual([{ messageId: SCAN, first: null, others: [100, 200] }]);
    const atOnce = await given([{}]);
    await atOnce.letters.lookAt('Scans', two, WHOLE);
    expect(await atOnce.several()).toEqual([{ messageId: SCAN, first: null, others: [100, 200] }]);
  });

  it('and a copy in a further folder goes with its own email then, so that it is not made twice', async () => {
    const { letters, several, row } = await given([{}, place('Scans', 'in Scans')], { 'in Scans': 100 });
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:1' }), letter(200, { at: 'Scans:2' })], WHOLE);
    expect(await several()).toEqual([{ messageId: SCAN, first: null, others: [100, 200] }]);
    expect(await row(letterKeyHash(SCAN, 100))).toMatchObject({ targetId: 'in Scans', sentAt: 100 });
    expect((await row(letterKeyHash(SCAN, 100)))!.placeOf).toBeUndefined();
    // What was surely another one is not the first after all, whether it is the only one in its folder or its copy can be asked again.
    await letters.lookAt('INBOX', [letter(100)], WHOLE);
    expect([(await row())!.sentAt, letters.keyOf(SCAN, 100)]).toEqual([undefined, letterKeyHash(SCAN, 100)]);
    await letters.lookAt('INBOX', [letter(100), letter(300, { at: 'INBOX:3' })], WHOLE);
    expect([letters.keyOf(SCAN, 100), letters.keyOf(SCAN, 300)]).toEqual([letterKeyHash(SCAN, 100), letterKeyHash(SCAN, 300)]);
  });

  it('and a copy in a further folder stays one of the first, also where the first itself could not be copied', async () => {
    const { letters, row } = await given([{ status: 'failed', targetId: '', contentHash: '', sentAt: 100 }, place('Scans', 'in Scans')], { 'in Scans': 100 });
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:1' }), letter(200, { at: 'Scans:2' })], WHOLE);
    expect([(await row())!.status, await row(placeKeyHash(KEY, 'Scans'))]).toEqual(['failed', expect.objectContaining({ targetId: 'in Scans', placeOf: KEY, sentAt: 100 })]);
  });

  it('and a copy in a further folder that cannot be asked either goes with the one that lies there', async () => {
    const { letters, row } = await given([{}, place('Scans', 'in Scans')]);
    await letters.lookAt('Projects', [letter(100, { at: 'Projects:1' }), letter(200, { at: 'Projects:2' })], WHOLE);
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:1' })], WHOLE);
    expect(await row(letterKeyHash(SCAN, 100))).toMatchObject({ targetId: 'in Scans', sentAt: 100 });
  });

  it('and one in another folder waits for the folder of the first, which can say yet which one that is', async () => {
    const { letters, several, row } = await given([{}, place('Scans', 'in Scans')], { 'in Scans': 100 });
    await letters.lookAt('Projects', [letter(300, { at: 'Projects:1' })], WHOLE);
    await letters.lookAt('INBOX', [letter(100)], WHOLE);
    expect([await several(), (await row())!.sentAt]).toEqual([[], 100]);
  });

  it('and what could not be copied is none of those that are surely another one', async () => {
    const { letters, row } = await given([{ status: 'failed', targetId: '', contentHash: '', sourceRef: 'INBOX:9' }]);
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:1' }), letter(200, { at: 'Scans:2' })], WHOLE);
    await letters.lookAt('INBOX', [letter(100), letter(300, { at: 'INBOX:3' })], WHOLE);
    expect((await row())!.sentAt).toBe(300);
  });

  it('is the one that the books say where those were made anew since, and not the one that was kept', async () => {
    const { letters, pass, ledger } = await given([{ sentAt: 100 }]);
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
    for (const [at, one] of ledger.rows) ledger.rows.set(at, { ...one, sentAt: 200 });
    const next = await pass();
    await next.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })]);
    expect([next.keyOf(SCAN, 200), next.keyOf(SCAN, 100)]).toEqual([KEY, letterKeyHash(SCAN, 100)]);
  });

  it('and of the next one in a folder nobody thinks that it is there already, for the copy there says another date', async () => {
    const { letters, several, row, pass } = await given([{}, place('Scans', 'in Scans')], { 'in Scans': 100 });
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:1' })], WHOLE);
    expect([await several(), (await row(placeKeyHash(KEY, 'Scans')))!.sentAt]).toEqual([[], 100]);
    await (await pass()).lookAt('Scans', [letter(100, { at: 'Scans:1' })], WHOLE);
    const next = await pass();
    await next.lookAt('Scans', [letter(200, { at: 'Scans:2' })]);
    expect([next.keyOf(SCAN, 200), next.keyOf(SCAN, 100)]).toEqual([letterKeyHash(SCAN, 200), letterKeyHash(SCAN, 100)]);
    expect(await row(letterKeyHash(SCAN, 100))).toMatchObject({ targetId: 'in Scans' });
  });

  it('and a copy that can be asked again says nothing any more, once its email is another one', async () => {
    const says: Record<string, number | undefined> = {};
    const { letters, several, row } = await given([{}], says, () => text(7));
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
    says['copy'] = 100;
    await letters.lookAt('INBOX', [letter(100)]);
    expect([await several(), (await row())!.sentAt]).toEqual([[{ messageId: SCAN, first: null }], undefined]);
  });

  it('nor is the row the one of an email that got its own in another folder, when its copy says so after all', async () => {
    const says: Record<string, number | undefined> = {};
    const { letters, row } = await given([{}], says);
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:1' }), letter(200, { at: 'Scans:2' })], WHOLE);
    says['copy'] = 100;
    await letters.lookAt('INBOX', [letter(100)], WHOLE);
    expect([letters.keyOf(SCAN, 100), (await row())!.sentAt]).toEqual([letterKeyHash(SCAN, 100), undefined]);
  });

  it('nor is it one that has a row of its own, where nothing is known of the id any more: not where it lies alone, and not among others', async () => {
    const { cursors, pass } = await given([{}, { naturalKeyHash: letterKeyHash(SCAN, 200), targetId: 'copy of 200', sentAt: 200 }]);
    for (const listed of [[letter(200)], [letter(200), letter(300)]]) {
      await cursors.forget(TENANT, MAPPING, MESSAGE_IDS_OF_SEVERAL_KEY);
      const next = await pass(true);
      await next.lookAt('INBOX', listed, WHOLE);
      expect(next.keyOf(SCAN, 200), `${listed.length} there`).toBe(letterKeyHash(SCAN, 200));
    }
    // And seen elsewhere it is no other one's move.
    await cursors.forget(TENANT, MAPPING, MESSAGE_IDS_OF_SEVERAL_KEY);
    const next = await pass(true);
    await next.lookAt('Scans', [letter(200, { at: 'Scans:1' })], WHOLE);
    expect(next.keyOf(SCAN, 200)).toBe(letterKeyHash(SCAN, 200));
  });

  it('is what was kept, where a pass was cut off before it stood on the row', async () => {
    const says: Record<string, number | undefined> = { copy: 100 };
    const { letters, several, row, pass, ledger } = await given([{}], says);
    ledger.recordSentAts = () => Promise.reject(new Error('cut off'));
    await expect(letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE)).rejects.toThrow('cut off');
    delete (ledger as Partial<MemoryLedger>).recordSentAts;
    // And its owner throws the copy away in between.
    delete says['copy'];
    const next = await pass();
    await next.lookAt('INBOX', [letter(200, { at: 'INBOX:2' }), letter(TEN, { at: 'INBOX:3', receivedAt: new Date(TEN * 1000).toISOString() })], WHOLE);
    expect([await several(), (await row())!.sentAt]).toEqual([[{ messageId: SCAN, first: 100 }], 100]);
  });

  it('is not taken for the last one that no other row has', async () => {
    const { letters, several, row } = await given([{ contentHash: contentHash(text(7)) }, place('Scans', 'in Scans')], { 'in Scans': 100 });
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
    expect([(await row())!.sentAt, await several()]).toEqual([undefined, [{ messageId: SCAN, first: null }]]);
  });

  it('and what was removed on its owner’s word is known again where it is put back, also by a listing of what is new', async () => {
    const back = async (status: LedgerRecord['status'], sentAt: number, more: Partial<MailItem> = {}) => {
      const { letters, row, pass } = await given([{ sentAt: 100 }, place('Sent', 'in Sent', { status })]);
      await letters.lookAt('INBOX', [letter(100), letter(300, { at: 'INBOX:3' })], WHOLE);
      await letters.lookAt('Sent', [letter(100, { at: 'Sent:9', messageId: '<hello@home.example>' })], WHOLE);
      await (await pass(true)).lookAt('Sent', [letter(sentAt, { at: 'Sent:2', ...more })]);
      return (await row(letterKeyHash(SCAN, sentAt)))?.targetId;
    };
    expect(await back('tombstoned', 200)).toBe('in Sent');
    expect(await back('tombstoned', TEN, { receivedAt: new Date(TEN * 1000).toISOString() }), 'a new one is another one').toBeUndefined();
    expect(await back('copied', 200), 'and one that was only filed elsewhere comes once more').toBeUndefined();
  });

  it('is not of one that has a row of its own', async () => {
    const { letters, row, read } = await given([{}, { naturalKeyHash: letterKeyHash(SCAN, 200), targetId: 'its own', sentAt: 200 }]);
    await letters.lookAt('INBOX', [letter(200, { at: 'INBOX:2' }), letter(100)], WHOLE);
    expect([(await row())!.sentAt, read]).toEqual([100, ['INBOX:1']]);
  });

  it('that never had one is of the one that was tried, by its number, or else of the first there', async () => {
    const failed = { status: 'failed' as const, targetId: '', contentHash: '' };
    for (const [sourceRef, sentAt] of [['INBOX:2', 200], ['INBOX:9', 100]] as const) {
      const { letters, row, read } = await given([{ ...failed, sourceRef }]);
      await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
      expect([(await row())!.sentAt, read]).toEqual([sentAt, []]);
    }
  });

  it('and that somebody chose to go without is of the one with its number, or of nobody: no other one goes with it', async () => {
    const without = { status: 'left_behind' as const, targetId: '', contentHash: '' };
    for (const [sourceRef, first] of [['INBOX:2', 200], ['INBOX:9', null]] as const) {
      const { letters, several } = await given([{ ...without, sourceRef }]);
      await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
      expect(await several()).toMatchObject([{ first }]);
    }
  });
});

describe('what an earlier release took for one email in two folders', () => {
  it('and was two of them: the second has its own key from then on, with its copy, and with what was said of it', async () => {
    const { letters, ledger, row } = await given([{}, place('Scans', 'copy of 200', { deletionReportedAt: NINE })], { copy: 100, 'copy of 200': 200 });
    await letters.lookAt('INBOX', [letter(100), letter(200)]);
    const own = (await row(letterKeyHash(SCAN, 200)))!;
    expect(own).toMatchObject({ targetId: 'copy of 200', collection: 'Scans', sentAt: 200, deletionReportedAt: NINE });
    expect([own.placeOf, own.sourceRef], 'its number is of the last one that was seen there, whichever that was').toEqual([undefined, undefined]);
    expect([ledger.rows.size, (await row())!.sentAt]).toEqual([2, 100]);
  });

  it('and was two of them in three folders: each keeps its own', async () => {
    const { letters, row, ledger } = await given([{}, place('Sent', 'the same'), place('Scans', 'copy of 200')], { copy: 100, 'the same': 100, 'copy of 200': 200 });
    await letters.lookAt('INBOX', [letter(100)]);
    expect([(await row(placeKeyHash(KEY, 'Sent')))!.targetId, (await row(letterKeyHash(SCAN, 200)))!.targetId, ledger.rows.size]).toEqual(['the same', 'copy of 200', 3]);
  });

  it('and the second says its date already, while the first does not: it has its own key once that one is known', async () => {
    const { letters, row } = await given([{}, place('Scans', 'copy of 200', { sentAt: 200 })]);
    await letters.lookAt('Scans', [letter(200, { at: 'Scans:1' })], WHOLE);
    expect(await row(letterKeyHash(SCAN, 200))).toBeUndefined();
    await letters.lookAt('INBOX', [letter(100)], WHOLE);
    expect(await row(letterKeyHash(SCAN, 200))).toMatchObject({ targetId: 'copy of 200' });
  });

  it.each([
    ['there is one in that folder', [letter(200, { at: 'Scans:1' })]],
    ['the first is there as well', [letter(100, { at: 'Scans:2' }), letter(200, { at: 'Scans:1' })]],
  ])('and nobody can ask the copy in the second: it is of the one there that is not the first, where %s', async (_how, there) => {
    const { letters, row } = await given([{ sentAt: 100 }, place('Scans', 'filed elsewhere', { contentHash: 'other bytes each time' })]);
    await letters.lookAt('Scans', there, WHOLE);
    expect(await row(letterKeyHash(SCAN, 200))).toMatchObject({ targetId: 'filed elsewhere', sentAt: 200, sourceRef: 'Scans:1' });
    expect(await row(placeKeyHash(KEY, 'Scans'))).toBeUndefined();
  });

  it('and a try at the second made no copy, before this was put right: that row gives way', async () => {
    const own = letterKeyHash(SCAN, 200);
    const { letters, row } = await given([{}, place('Scans', 'copy of 200'), { naturalKeyHash: own, status: 'failed', targetId: '', contentHash: '', sentAt: 200 }], { copy: 100, 'copy of 200': 200 });
    await letters.lookAt('INBOX', [letter(100)]);
    expect(await row(own)).toMatchObject({ status: 'copied', targetId: 'copy of 200' });
    expect((await row(own))!.placeOf).toBeUndefined();
  });

  it('and so with two ids at once: each row goes with its own', async () => {
    const LABEL = '<label@printer.example>';
    const ofLabel = naturalKeyHash(LABEL);
    const { letters, row, ledger } = await given(
      [{}, place('Scans', 'a'), { naturalKeyHash: ofLabel, naturalKey: 'label@printer.example', targetId: 'label' }, { ...place('Scans', 'b'), naturalKeyHash: placeKeyHash(ofLabel, 'Scans'), placeOf: ofLabel, naturalKey: 'label@printer.example' }],
      { copy: 100, a: 200, label: 100, b: 300 },
    );
    await letters.lookAt('INBOX', [letter(100), letter(100, { messageId: LABEL })]);
    expect([(await row(letterKeyHash(SCAN, 200)))?.targetId, (await row(letterKeyHash(LABEL, 300)))?.targetId, ledger.rows.size]).toEqual(['a', 'b', 4]);
  });

  it.each([
    ['the draft was copied first', 'Mine', 'Sent'],
    ['the draft was copied later', 'Sent', 'Mine'],
  ])('and was a draft and what was sent of it: the two are one email, with two dates, and %s', async (_which, first, second) => {
    const says = (folder: string) => (folder === 'Mine' ? 100 : 200);
    const { letters, row, asked, read, several } = await given([{ collection: first }, place(second, 'second')], { copy: says(first), second: says(second) });
    await letters.lookAt('Sent', [letter(200, { at: 'Sent:1' }), letter(100, { at: 'Mine:1' })], WHOLE);
    const dates = [(await row())!.sentAt, (await row(placeKeyHash(KEY, second)))!.sentAt];
    expect(dates, 'the row of a draft says none').toEqual(first === 'Mine' ? [undefined, 200] : [200, undefined]);
    expect([await several(), asked, read]).toEqual([[], [first === 'Mine' ? 'second' : 'copy'], []]);
  });

  it('and a draft lies beside two that were sent: it keeps its row, and each of the others has its own key', async () => {
    const { letters, row, ledger } = await given([{}, place('Mine', 'the draft'), place('Scans', 'copy of 200')], { copy: 100, 'the draft': 300, 'copy of 200': 200 });
    await letters.lookAt('INBOX', [letter(100)]);
    expect([(await row(placeKeyHash(KEY, 'Mine')))!.targetId, (await row(letterKeyHash(SCAN, 200)))!.targetId, ledger.rows.size]).toEqual(['the draft', 'copy of 200', 3]);
  });

  it('and was one of them in two others: one has the key, and the other is its further folder', async () => {
    const { letters, row } = await given([{}, place('Scans', 'a'), place('Sent', 'b')], { copy: 100, a: 200, b: 200 });
    await letters.lookAt('INBOX', [letter(100), letter(200)]);
    const own = letterKeyHash(SCAN, 200);
    const one = (await row(own))!;
    const further = (await row(placeKeyHash(own, one.collection === 'Scans' ? 'Sent' : 'Scans')))!;
    expect([one, further].map(({ targetId, sentAt }) => `${targetId} ${sentAt}`).sort()).toEqual(['a 200', 'b 200']);
    expect([one.placeOf, further.placeOf]).toEqual([undefined, own]);
  });

  it('and is one of them: it stays what it was', async () => {
    const { letters, row } = await given([{}, place('Sent', 'the same')], { copy: 100, 'the same': 100 });
    await letters.lookAt('INBOX', [letter(100), letter(200)]);
    expect(await row(placeKeyHash(KEY, 'Sent'))).toMatchObject({ targetId: 'the same', placeOf: KEY, sentAt: 100 });
  });

  it('and is one of them: the copies are held against each other, and not against the date that the old account has', async () => {
    // The two do not read the same date. Both copies say the same, so it is one email.
    const { letters, row, several } = await given([{}, place('Sent', 'in Sent')], { copy: 101, 'in Sent': 101 }, () => text(101));
    await letters.lookAt('Projects', [letter(100, { at: 'Projects:4' })]);
    expect([await several(), (await row())!.sentAt, (await row(placeKeyHash(KEY, 'Sent')))!.sentAt]).toEqual([[], 100, 100]);
  });

  it('and one of the two was removed: the other one says nothing of that one', async () => {
    const { letters, row, several } = await given([{ status: 'tombstoned' }, place('Sent', 'in Sent')], { 'in Sent': 200 });
    await letters.lookAt('Sent', [letter(200, { at: 'Sent:1' })]);
    expect([await several(), (await row())!.sentAt, (await row(placeKeyHash(KEY, 'Sent')))!.sentAt]).toEqual([[], undefined, 200]);
  });

  it('is put right when the folder is looked at again, where this was cut off before it was', async () => {
    const { letters, ledger, pass, row, several } = await given([{}, place('Scans', 'copy of 200')], { copy: 100, 'copy of 200': 200 });
    const rename = ledger.renameItem.bind(ledger);
    ledger.renameItem = () => Promise.reject(new Error('killed'));
    await expect(letters.lookAt('INBOX', [letter(100), letter(200)], WHOLE)).rejects.toThrow('killed');
    expect([await several(), letters.wasRead('INBOX')]).toEqual([[{ messageId: SCAN, first: 100 }], false]);
    ledger.renameItem = rename;
    await (await pass()).lookAt('INBOX', [letter(100), letter(200)], WHOLE);
    expect(await row(letterKeyHash(SCAN, 200))).toMatchObject({ targetId: 'copy of 200' });
  });
});

describe('the folders that are read from their beginning once more', () => {
  it('are those that nobody has seen whole yet, and it is remembered of each', async () => {
    const { letters, pass } = await given();
    await letters.lookAt('INBOX', [letter(100)]);
    await letters.lookAt('Scans', [letter(100, { at: 'Scans:1' })], WHOLE);
    const wereRead = (one: LettersUnderOneId) => ['INBOX', 'Scans'].map((folder) => one.wasRead(folder));
    expect([wereRead(letters), wereRead(await pass())]).toEqual([
      [false, true],
      [false, true],
    ]);
  });

  it('and nothing in them is told apart before, for half of a folder says too little', async () => {
    const { pass, asked, several } = await given([{}], { copy: 100 });
    const letters = await pass(true);
    await letters.lookAt('INBOX', [letter(200, { at: 'INBOX:2' })]);
    expect([letters.keyOf(SCAN, 200), asked, await several(), letters.wasRead('INBOX')]).toEqual([KEY, [], [], false]);
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
    expect([letters.keyOf(SCAN, 200), asked]).toEqual([letterKeyHash(SCAN, 200), ['copy']]);
    // From there on what comes in is looked at as it comes.
    await (await pass(true)).lookAt('INBOX', [letter(300, { at: 'INBOX:3' })]);
    expect((await pass(true)).keyOf(SCAN, 300)).toBe(letterKeyHash(SCAN, 300));
  });

  it('and one that was empty is read so again once something came into it, for Microsoft names no dates past the place that an earlier release had reached in it', async () => {
    const { letters, pass } = await given();
    await letters.lookAt('INBOX', [], WHOLE);
    const next = await pass(true);
    await next.lookAt('INBOX', []);
    expect([letters.wasRead('INBOX'), next.wasRead('INBOX')]).toEqual([true, true]);
    await next.lookAt('INBOX', [letter(100)]);
    expect([next.wasRead('INBOX'), (await pass(true)).wasRead('INBOX')]).toEqual([false, false]);
    await next.lookAt('INBOX', [letter(100)], WHOLE);
    await (await pass(true)).lookAt('INBOX', [letter(200)]);
    expect((await pass(true)).wasRead('INBOX')).toBe(true);
  });

  it('nobody waits for one that was empty: what was copied from it lies elsewhere by now', async () => {
    const { letters, pass, several } = await given([{}]);
    const filed = [letter(100, { at: 'Scans:1' })];
    await letters.lookAt('Scans', filed, WHOLE);
    await letters.lookAt('INBOX', [], WHOLE);
    const next = await pass(true);
    await next.lookAt('Scans', filed, WHOLE);
    expect([(await pass(true)).wasRead('Scans'), next.keyOf(SCAN, 100), await several()]).toEqual([true, KEY, []]);
  });

  it('one more time where an email waits for the folder of the one that was copied, and no more than that', async () => {
    const { letters, pass, several } = await given([{}]);
    await letters.lookAt('Archive', [letter(200, { at: 'Archive:1' })], WHOLE);
    expect(letters.wasRead('Archive')).toBe(false);
    await letters.lookAt('INBOX', [letter(100)], WHOLE);
    const next = await pass(true);
    await next.lookAt('Archive', [letter(200, { at: 'Archive:1' })], WHOLE);
    expect([next.wasRead('Archive'), await several(), next.keyOf(SCAN, 200)]).toEqual([true, [{ messageId: SCAN, first: 100 }], letterKeyHash(SCAN, 200)]);
    // The folder of the first one never comes: it is gone, or refuses on every pass.
    const never = await given([{ collection: 'Gone' }]);
    for (const wasRead of [false, true]) {
      const one = await never.pass(true);
      await one.lookAt('Archive', [letter(200, { at: 'Archive:1' })], WHOLE);
      expect((await never.pass()).wasRead('Archive')).toBe(wasRead);
    }
    // Nor for a folder that was seen, and does not have it.
    const seen = await given([{}]);
    await seen.letters.lookAt('INBOX', [letter(100, { messageId: '<hello@home.example>' })], WHOLE);
    await seen.letters.lookAt('Archive', [letter(200, { at: 'Archive:1' })], WHOLE);
    expect(seen.letters.wasRead('Archive')).toBe(true);
    // And where each of them has its own key by now, or the first one is known, nothing waits.
    const two = await given([{}]);
    await two.letters.lookAt('Archive', [letter(200, { at: 'Archive:1' }), letter(300, { at: 'Archive:2' })], WHOLE);
    const known = await given([{}], { copy: 100 });
    await known.letters.lookAt('Archive', [letter(200, { at: 'Archive:1' })], WHOLE);
    await known.letters.lookAt('Sent', [letter(100, { at: 'Sent:1' })], WHOLE);
    expect([two.letters.wasRead('Archive'), known.letters.wasRead('Archive'), known.letters.wasRead('Sent')]).toEqual([true, true, true]);
  });

  it('and then the bin is heard once more, where what was taken for one email turned out to be several', async () => {
    const { letters, pass } = await given([{}], { copy: 100 });
    await letters.lookAt('New', [letter(100, { messageId: '<new@home.example>', at: 'New:1' }), letter(200, { messageId: '<new@home.example>', at: 'New:2' })], WHOLE);
    await letters.lookAt('Sent', [letter(100, { at: 'Sent:1' })], WHOLE);
    expect([letters.hearsTheBin, letters.isOfSeveral(SCAN)]).toEqual([false, false]);
    await letters.lookAt('INBOX', [letter(100), letter(200, { at: 'INBOX:2' })], WHOLE);
    expect([letters.hearsTheBin, letters.isOfSeveral(SCAN)]).toEqual([true, true]);
    // Also by the next pass, where this one was stopped before it came to the bin.
    const next = await pass();
    expect(next.hearsTheBin).toBe(true);
    await next.heardTheBin();
    expect([next.hearsTheBin, (await pass()).hearsTheBin]).toEqual([false, false]);
    // What comes in from there on is heard as it is.
    await next.lookAt('INBOX', [letter(300, { at: 'INBOX:3' })]);
    expect([next.keyOf(SCAN, 300), next.hearsTheBin]).toEqual([letterKeyHash(SCAN, 300), false]);
  });

  it('what is in the bin is looked at each time, and says nothing of what a folder holds', async () => {
    const { pass, several, row } = await given([{ collection: 'Trash' }], {});
    const letters = await pass(true);
    await letters.lookInTheBin('Trash', [letter(100, { at: 'Trash:1' })]);
    expect([letters.wasRead('Trash'), (await row())!.sentAt, await several()]).toEqual([false, undefined, []]);
    const known = await given([{ sentAt: 100 }]);
    await (await known.pass(true)).lookInTheBin('Trash', [letter(200, { at: 'Trash:1' })]);
    expect(await known.several()).toEqual([{ messageId: SCAN, first: 100 }]);
    // Two in it can be the one that was copied and another one, and that one is asked about by its id while nobody knows which it is.
    const two = await given([{}]);
    await (await two.pass(true)).lookInTheBin('Trash', [letter(100, { at: 'Trash:1' }), letter(200, { at: 'Trash:2' })]);
    expect(await two.several()).toEqual([]);
  });
});

describe('how it is written down', () => {
  const pair = (n: number) => [letter(100, { messageId: `<${n}@home.example>` }), letter(200, { messageId: `<${n}@home.example>` })];

  it('once for all that a folder shows, and nothing on a pass that finds nothing new', async () => {
    const { letters, cursors, pass, several } = await given();
    const set = vi.spyOn(cursors, 'set');
    await letters.lookAt('INBOX', Array.from({ length: 500 }, (_, n) => pair(n)).flat());
    expect([set.mock.calls.length, (await several()).length]).toEqual([1, 500]);
    await (await pass()).lookAt('INBOX', Array.from({ length: 500 }, (_, n) => pair(n)).flat());
    expect(set).toHaveBeenCalledTimes(1);
  });
});
