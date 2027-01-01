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
  const pass = () =>
    LettersUnderOneId.of({
      tenantId: TENANT,
      mappingId: MAPPING,
      ledger,
      cursors,
      isOfDrafts: (path) => path === 'Mine',
      askTheCopy: async ({ targetId }) => {
        asked.push(targetId);
        return says[targetId];
      },
      read: async (item) => {
        read.push(item.sourceRef);
        return reads(item);
      },
    });
  const row = (key = KEY) => ledger.find(TENANT, MAPPING, 'email', key);
  const kept = async () => JSON.parse((await cursors.get(TENANT, MAPPING, MESSAGE_IDS_OF_SEVERAL_KEY))?.value ?? '[]') as unknown;
  return { ledger, cursors, letters: await pass(), pass, asked, read, row, kept };
}

describe('the key of an email', () => {
  it('is that of its Message-ID, and has its date in it where that is the key of one that was sent at another moment', async () => {
    const { letters, kept } = await given();
    expect([letters.keyOf(SCAN, 100), letters.keyOf(SCAN, 200)]).toEqual([KEY, KEY]);
    await letters.lookAt([letter(100), letter(200, { at: 'INBOX:2' }), letter(100, { at: 'INBOX:3' })]);
    expect([letters.keyOf(SCAN, 100), letters.keyOf(SCAN, 200), letters.keyOf(SCAN, undefined)]).toEqual([KEY, letterKeyHash(SCAN, 200), KEY]);
    expect(letters.keyOf('<hello@home.example>', 200)).toBe(naturalKeyHash('<hello@home.example>'));
    expect(await kept()).toEqual([{ messageId: SCAN, first: 100, rowsAreRight: true }]);
  });

  it('is the same on the next pass, whichever of them that one sees first', async () => {
    const { letters, pass } = await given();
    await letters.lookAt([letter(100), letter(200)]);
    const next = await pass();
    await next.lookAt([letter(300), letter(200), letter(100)]);
    expect([next.keyOf(SCAN, 100), next.keyOf(SCAN, 200), next.keyOf(SCAN, 300)]).toEqual([KEY, letterKeyHash(SCAN, 200), letterKeyHash(SCAN, 300)]);
  });

  it('is that of the id alone for two with one date, among drafts, and for what has no id or no date', async () => {
    const { letters, kept } = await given();
    await letters.lookAt([letter(100), letter(100, { at: 'INBOX:2' }), letter(undefined, { at: 'INBOX:3' })]);
    await letters.lookAt([letter(100, { at: 'Mine:1' }), letter(200, { at: 'Mine:2' })]);
    await letters.lookAt([letter(100, { at: 'INBOX/Concepten:1' }), letter(200, { at: 'INBOX/Concepten:2' })]);
    await letters.lookAt([letter(100, { messageId: '<>' }), letter(200, { messageId: '<>' })]);
    expect(await kept()).toEqual([]);
    expect([letters.sentAt(letter(100)), letters.sentAt(letter(100, { at: 'Mine:1' })), letters.sentAt(letter(100, { at: 'Templates:1' }))]).toEqual([100, undefined, undefined]);
  });

  it('is found for what a listing only names, by the date beside each', async () => {
    const { letters } = await given();
    await letters.lookAt([letter(100), letter(200)]);
    expect(letters.keysIn('INBOX', [SCAN, SCAN, '<>', '<hello@home.example>'], [100, 200, 300, undefined])).toEqual([KEY, letterKeyHash(SCAN, 200), naturalKeyHash('<hello@home.example>')]);
    expect(letters.keysIn('Mine', [SCAN], [200])).toEqual([KEY]);
    expect(letters.keysIn('INBOX', [SCAN]), 'a source that names no dates').toEqual([KEY]);
  });

  it('counts the folders of drafts and of templates by their own names too, and no others', () => {
    for (const path of ['Drafts', 'INBOX.Concepten', 'Mail/Entwürfe', 'INBOX\\Brouillons', 'Sjablonen', ' Templates ']) expect([path, isCalledDrafts(path)]).toEqual([path, true]);
    for (const path of ['INBOX', 'Drafts of the book', 'Concepten/Done', 'Scans']) expect([path, isCalledDrafts(path)]).toEqual([path, false]);
  });
});

describe('a row that says when its email was sent', () => {
  it('tells it at once, and nobody is asked', async () => {
    const { letters, asked, read, row, kept } = await given([{ sentAt: 100 }]);
    expect(await letters.isOfAnother((await row())!, letter(100, { at: 'Scans:9' }), false)).toBe(false);
    expect(await letters.isOfAnother((await row())!, letter(200), false)).toBe(true);
    expect(letters.keyOf(SCAN, 200)).toBe(letterKeyHash(SCAN, 200));
    expect([asked, read, await kept(), letters.readAllAgain]).toEqual([[], [], [{ messageId: SCAN, first: 100, rowsAreRight: true }], false]);
  });

  it('is not asked about what says no date, or is being written', async () => {
    const { letters, row } = await given([{ sentAt: 100 }]);
    expect(await letters.isOfAnother((await row())!, letter(undefined), false)).toBe(false);
    expect(await letters.isOfAnother((await row())!, letter(200, { at: 'Mine:1' }), false)).toBe(false);
    const draft = await given([{ collection: 'Mine' }], { copy: 50 });
    expect(await draft.letters.isOfAnother((await draft.row())!, letter(200), false), 'one that was sent is not another one than its draft').toBe(false);
    expect(draft.asked).toEqual([]);
  });
});

describe('a row of an earlier release, which does not say it', () => {
  const late = { receivedAt: '2027-01-01T09:30:00.000Z' };

  it('is not asked about where its email is where it was, or its server numbered the folder again', async () => {
    const { letters, asked, row } = await given([{}], { copy: 100 });
    expect(await letters.isOfAnother((await row())!, letter(100), false)).toBe(false);
    expect(await letters.isOfAnother((await row())!, letter(100, { at: 'INBOX:77' }), true)).toBe(false);
    // The clocks of two servers differ by some minutes.
    expect(await letters.isOfAnother((await row())!, letter(100, { receivedAt: '2027-01-01T09:09:00.000Z' }), false)).toBe(false);
    expect(asked).toEqual([]);
  });

  it.each([
    ['came in after the copy was made', letter(100, late), letter(200, late)],
    ['has another number there', letter(100, { at: 'INBOX:2' }), letter(200, { at: 'INBOX:2' })],
    ['is in another folder', letter(100, { at: 'Scans:2' }), letter(200, { at: 'Scans:2' })],
  ])('has its copy asked once for an email that %s, and says it from then on', async (_why, same, other) => {
    const { letters, asked, read, row } = await given([{}], { copy: 100 });
    expect(await letters.isOfAnother((await row())!, same, false)).toBe(false);
    expect([asked, read, (await row())!.sentAt]).toEqual([['copy'], [], 100]);
    expect(await letters.isOfAnother((await row())!, other, false)).toBe(true);
    expect([asked, read]).toEqual([['copy'], []]);
  });

  it('is of another one only where the email says so itself: it is read before it is called that', async () => {
    const { letters, asked, read, row, kept } = await given([{}], { copy: 100 }, () => text(100));
    // The listing and the copy do not say the same. The email does.
    expect(await letters.isOfAnother((await row())!, letter(101, late), false)).toBe(false);
    expect([asked, read, await kept(), (await row())!.sentAt]).toEqual([['copy'], ['INBOX:1'], [], 101]);
  });

  it('is held against what the email says where its copy cannot be asked: another text is another email', async () => {
    const { letters, read, row, kept } = await given([{ status: 'tombstoned' }]);
    expect(await letters.isOfAnother((await row())!, letter(200, late), false)).toBe(true);
    expect([read, await kept()]).toEqual([['INBOX:1'], [{ messageId: SCAN, first: null, rowsAreRight: true, readAllAgain: true }]]);
    // Then nobody knows which the first was, so each has a key of its own.
    expect([letters.keyOf(SCAN, 100), letters.keyOf(SCAN, 200), letters.keyOf(SCAN, undefined)]).toEqual([letterKeyHash(SCAN, 100), letterKeyHash(SCAN, 200), KEY]);
    const same = await given([{ status: 'tombstoned' }]);
    expect(await same.letters.isOfAnother((await same.row())!, letter(100, late), false)).toBe(false);
  });

  it('stays the row of an email that moved where nobody can say it', async () => {
    const { letters, read, row } = await given([{}]);
    expect(await letters.isOfAnother((await row())!, letter(200, { at: 'Scans:2' }), false)).toBe(false);
    expect([read, (await row())!.sentAt]).toEqual([[], undefined]);
  });

  it('is not asked about where there is no copy yet', async () => {
    const { letters, asked, row } = await given([{ status: 'failed', targetId: '', contentHash: '' }], { '': 100 });
    expect(await letters.isOfAnother((await row())!, letter(200, late), false)).toBe(false);
    expect(asked).toEqual([]);
  });

  it('has all mail read from its beginning once it is known, and one time', async () => {
    const { letters, pass, row } = await given([{}], { copy: 100 });
    await letters.isOfAnother((await row())!, letter(200, late), false);
    expect([letters.readAllAgain, (await pass()).readAllAgain]).toEqual([true, true]);
    await letters.willBeReadAgain();
    expect([letters.readAllAgain, (await pass()).readAllAgain]).toEqual([false, false]);
    expect((await pass()).keyOf(SCAN, 200)).toBe(letterKeyHash(SCAN, 200));
  });

  it('loses its number, which that release gave it from the last one that it saw', async () => {
    const { letters, row } = await given([{}], { copy: 100 });
    await letters.isOfAnother((await row())!, letter(200, late), false);
    expect((await row())!.sourceRef).toBeUndefined();
  });

  it('is asked about three hundred times in a pass for each of the two reasons, and not once more', async () => {
    const { letters, asked, row } = await given([{}]);
    const one = (await row())!;
    for (let n = 0; n < 320; n += 1) await letters.isOfAnother(one, letter(200, { at: `Scans:${n}` }), false);
    expect([asked.length, letters.asked]).toEqual([300, { cameInLater: 0, standsElsewhere: 300, inSeveralFolders: 0 }]);
    await letters.isOfAnother(one, letter(200, late), false);
    expect(letters.asked).toEqual({ cameInLater: 1, standsElsewhere: 300, inSeveralFolders: 0 });
  });
});

describe('what an earlier release took for one email in two folders', () => {
  const place = (collection: string, targetId: string, more: Partial<LedgerRecord> = {}): Partial<LedgerRecord> => ({ collection, targetId, naturalKeyHash: placeKeyHash(KEY, collection), placeOf: KEY, sourceRef: `${collection}:1`, ...more });

  it('and was two of them: the second has its own key from then on, with its copy, and with what was said of it', async () => {
    const { letters, ledger, row } = await given([{}, place('Scans', 'copy of 200', { deletionReportedAt: NINE })], { copy: 100, 'copy of 200': 200 });
    await letters.lookAt([letter(100), letter(200)]);
    expect(await row(letterKeyHash(SCAN, 200))).toMatchObject({ targetId: 'copy of 200', collection: 'Scans', sentAt: 200, deletionReportedAt: NINE });
    expect((await row(letterKeyHash(SCAN, 200)))!.placeOf).toBeUndefined();
    expect(ledger.rows.size).toBe(2);
  });

  it('and was one of them in two others: one has the key, and the other is its further folder', async () => {
    const { letters, row } = await given([{}, place('Scans', 'a'), place('Sent', 'b')], { copy: 100, a: 200, b: 200 });
    await letters.lookAt([letter(100), letter(200)]);
    const own = letterKeyHash(SCAN, 200);
    const one = (await row(own))!;
    const further = (await row(placeKeyHash(own, one.collection === 'Scans' ? 'Sent' : 'Scans')))!;
    expect([one, further].map(({ targetId }) => targetId).sort()).toEqual(['a', 'b']);
    expect([one.placeOf, further.placeOf]).toEqual([undefined, own]);
  });

  it('and is one of them: it stays what it was', async () => {
    const { letters, row } = await given([{}, place('Sent', 'the same')], { copy: 100, 'the same': 100 });
    await letters.lookAt([letter(100), letter(200)]);
    expect(await row(placeKeyHash(KEY, 'Sent'))).toMatchObject({ targetId: 'the same', placeOf: KEY });
  });

  it('is found out where the first one is put in another folder: otherwise nobody knows which of the two that was', async () => {
    const { letters, row, asked } = await given([{}, place('Scans', 'copy of 200')], { copy: 100, 'copy of 200': 200 });
    expect(await letters.isOfAnother((await row())!, letter(100, { at: 'Projects:4' }), false)).toBe(false);
    expect(await row(letterKeyHash(SCAN, 200))).toMatchObject({ targetId: 'copy of 200', collection: 'Scans' });
    expect(asked[0]).toBe('copy');
  });

  it('is found out where its owner is asked about the one that is there, for that release mixed the two up', async () => {
    const claimed = { deletionReportedAt: NINE };
    const { letters, row, asked } = await given([{}, place('Scans', 'copy of 200', claimed)], { copy: 100, 'copy of 200': 200 });
    await letters.lookAtOldClaims();
    expect(await row(letterKeyHash(SCAN, 200))).toMatchObject({ targetId: 'copy of 200', deletionReportedAt: NINE });
    expect([letters.readAllAgain, letters.keyOf(SCAN, 100), letters.keyOf(SCAN, 200)]).toEqual([true, KEY, letterKeyHash(SCAN, 200)]);
    // Nobody is asked about one that is one email, and of one that says nothing no more than that is known.
    for (const says of [100, undefined]) {
      const same = await given([{}, place('Sent', 'in Sent', claimed)], { copy: 100, 'in Sent': says });
      await same.letters.lookAtOldClaims();
      expect([same.asked, await same.kept()]).toEqual([['copy', 'in Sent'], []]);
    }
    const noClaim = await given([{}, place('Scans', 'copy of 200')], { copy: 100, 'copy of 200': 200 });
    await noClaim.letters.lookAtOldClaims();
    const answered = await given([{}, place('Scans', 'copy of 200', { ...claimed, deletionAcknowledgedAt: NINE })], { copy: 100, 'copy of 200': 200 });
    await answered.letters.lookAtOldClaims();
    expect([noClaim.asked, answered.asked, asked.slice(0, 2)]).toEqual([[], [], ['copy', 'copy of 200']]);
  });

  it('is held against its own copy there, and not against the date that the old account has of it', async () => {
    // The two do not read the same date. Both copies say the same, so it is one email.
    const { letters, row, kept } = await given([{}, place('Sent', 'in Sent')], { copy: 101, 'in Sent': 101 }, () => text(101));
    expect(await letters.isOfAnother((await row())!, letter(100, { at: 'Projects:4' }), false)).toBe(false);
    expect([await kept(), (await row())!.sentAt]).toEqual([[], 100]);
  });

  it('is put right by the next pass where this one was cut off before it was', async () => {
    const { letters, ledger, pass, row, kept } = await given([{}, place('Scans', 'copy of 200')], { copy: 100, 'copy of 200': 200 });
    const rename = ledger.renameItem.bind(ledger);
    ledger.renameItem = () => Promise.reject(new Error('killed'));
    await expect(letters.lookAt([letter(100), letter(200)])).rejects.toThrow('killed');
    expect(await kept()).toMatchObject([{ first: 100, rowsAreRight: false }]);
    ledger.renameItem = rename;
    await pass();
    expect(await row(letterKeyHash(SCAN, 200))).toMatchObject({ targetId: 'copy of 200' });
    expect(await kept()).toMatchObject([{ first: 100, rowsAreRight: true }]);
  });
});

it('a folder that shows two at once asks the copy which of them it has, and where that is gone, what the one with its number says', async () => {
  const two = [letter(100), letter(200, { at: 'INBOX:2' })];
  const first = async (rows: Partial<LedgerRecord>, says: Record<string, number> = {}, reads?: (item: MailItem) => Uint8Array) => {
    const { letters, kept } = await given([rows], says, reads);
    await letters.lookAt(two);
    return ((await kept()) as Array<{ first: number | null }>)[0]!.first;
  };
  expect(await first({ sentAt: 200 })).toBe(200);
  expect(await first({}, { copy: 200 })).toBe(200);
  expect(await first({ status: 'tombstoned', targetId: '' })).toBe(100);
  expect(await first({ status: 'tombstoned', targetId: '', sourceRef: 'INBOX:2' }), 'it has the number of another one').toBeNull();
  expect(await first({ status: 'tombstoned', targetId: '', sourceRef: 'INBOX:3' }), 'nothing here has its number').toBeNull();
  expect(await first({ status: 'failed', targetId: '', contentHash: '', sourceRef: 'INBOX:2' }), 'one that failed is tried again under its number').toBe(200);
});

it('the bin gives the key of the very one that is in it, and asks for all rows at once', async () => {
  const { letters, ledger } = await given([{ sentAt: 100 }]);
  const findMany = vi.spyOn(ledger, 'findMany');
  const keys = await letters.keysOfTheBin([letter(200, { at: 'Trash:1' }), letter(100, { at: 'Trash:2' }), letter(300, { at: 'Trash:3', messageId: '<>' }), letter(300, { at: 'Trash:4', messageId: '<hello@home.example>' })]);
  expect(keys).toEqual([letterKeyHash(SCAN, 200), KEY, naturalKeyHash('<hello@home.example>')]);
  expect(findMany).toHaveBeenCalledTimes(1);
});

describe('how it is written down', () => {
  const pair = (n: number) => [letter(100, { messageId: `<${n}@home.example>` }), letter(200, { messageId: `<${n}@home.example>` })];

  it('once for all that a folder shows, and nothing on a pass that finds nothing new', async () => {
    const { letters, cursors, pass, kept } = await given();
    const set = vi.spyOn(cursors, 'set');
    await letters.lookAt(Array.from({ length: 500 }, (_, n) => pair(n)).flat());
    expect([set.mock.calls.length, ((await kept()) as unknown[]).length]).toEqual([1, 500]);
    await (await pass()).lookAt(Array.from({ length: 500 }, (_, n) => pair(n)).flat());
    expect(set).toHaveBeenCalledTimes(1);
  });

  it('with all that was found while the one before was on its way, and nobody goes on before theirs is', async () => {
    const { letters, cursors, kept } = await given();
    const real = cursors.set.bind(cursors);
    const onTheWay: Array<() => void> = [];
    cursors.set = async (...asked) => {
      await new Promise<void>((resolve) => onTheWay.push(resolve));
      return real(...asked);
    };
    const goesOn: number[] = [];
    const found = [0, 1, 2, 3].map((n) => letters.lookAt(pair(n)).then(() => goesOn.push(n)));
    const aWhile = () => new Promise((resolve) => setImmediate(resolve));
    await aWhile();
    const inTheFirst = onTheWay.length;
    onTheWay.shift()!();
    await aWhile();
    const written = ((await kept()) as unknown[]).length;
    expect([inTheFirst, goesOn.length]).toEqual([1, written]);
    onTheWay.shift()?.();
    await Promise.all(found);
    expect(((await kept()) as unknown[]).length).toBe(4);
    expect(onTheWay).toEqual([]);
  });
});
