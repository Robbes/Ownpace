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
  const pass = () =>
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
    });
  const row = (key = KEY) => ledger.find(TENANT, MAPPING, 'email', key);
  const kept = async () => JSON.parse((await cursors.get(TENANT, MAPPING, MESSAGE_IDS_OF_SEVERAL_KEY))?.value ?? '[]') as unknown;
  return { ledger, cursors, letters: await pass(), pass, asked, read, row, kept, requests: () => requests };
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
    await letters.lookAt([letter(100, { at: 'Scans:9' })]);
    expect(await letters.isOfAnother((await row())!, letter(100, { at: 'Scans:9' }))).toBe(false);
    await letters.lookAt([letter(200)]);
    expect(await letters.isOfAnother((await row())!, letter(200))).toBe(true);
    expect(letters.keyOf(SCAN, 200)).toBe(letterKeyHash(SCAN, 200));
    expect([asked, read, await kept(), letters.readAllAgain]).toEqual([[], [], [{ messageId: SCAN, first: 100, rowsAreRight: true }], false]);
  });

  it('is not asked about what says no date, or is being written', async () => {
    const { letters, row } = await given([{ sentAt: 100 }]);
    expect(await letters.isOfAnother((await row())!, letter(undefined))).toBe(false);
    expect(await letters.isOfAnother((await row())!, letter(200, { at: 'Mine:1' }))).toBe(false);
    const draft = await given([{ collection: 'Mine' }], { copy: 50 });
    await draft.letters.lookAt([letter(200)]);
    expect([await draft.letters.isOfAnother((await draft.row())!, letter(200)), draft.asked], 'one that was sent is not another one than its draft').toEqual([false, []]);
  });
});

describe('a row of an earlier release, which does not say it', () => {
  const late = { receivedAt: '2027-01-01T09:30:00.000Z' };

  it('has its copy asked when its email is met, once, and says it from then on', async () => {
    const { letters, asked, read, row, kept, pass } = await given([{}], { copy: 100 });
    await letters.lookAt([letter(100)]);
    expect([(await row())!.sentAt, asked, read, await kept()]).toEqual([100, ['copy'], [], []]);
    for (const again of [letters, await pass()]) await again.lookAt([letter(100, { at: 'Scans:2' })]);
    expect(asked).toEqual(['copy']);
  });

  it.each([
    ['is where the row has it, with the number that the row has', letter(200)],
    ['came in later', letter(200, late)],
    ['is in another folder', letter(200, { at: 'Scans:2' })],
  ])('is found out to be of another one, where the one that is met %s', async (_how, other) => {
    const { letters, read, kept, row } = await given([{}], { copy: 100 });
    await letters.lookAt([other]);
    expect([read, await kept()]).toEqual([[other.sourceRef], [{ messageId: SCAN, first: 100, rowsAreRight: true }]]);
    expect(letters.keyOf(SCAN, 200)).toBe(letterKeyHash(SCAN, 200));
    expect((await row())!.sourceRef, 'that release gave it the number of the last one that it saw').toBeUndefined();
  });

  it('is of another one only where the email says so itself: it is read before it is called that', async () => {
    const { letters, asked, read, row, kept } = await given([{}], { copy: 100 }, () => text(100));
    // The listing and the copy do not say the same. The email does.
    await letters.lookAt([letter(101)]);
    expect([asked, read, await kept(), (await row())!.sentAt]).toEqual([['copy'], ['INBOX:1'], [], 101]);
  });

  it.each([['its owner had the copy removed', { status: 'tombstoned' as const }], ['the email came in later', {}]])(
    'is held against what the email says where the copy cannot be asked, and %s: another text is another email',
    async (_why, more) => {
      const { letters, read, kept } = await given([more]);
      await letters.lookAt([letter(200, late)]);
      expect([read, await kept()]).toEqual([['INBOX:1'], [{ messageId: SCAN, first: null, rowsAreRight: true, readAllAgain: true }]]);
      // Then nobody knows which the first was, so each has a key of its own.
      expect([letters.keyOf(SCAN, 100), letters.keyOf(SCAN, 200), letters.keyOf(SCAN, undefined)]).toEqual([letterKeyHash(SCAN, 100), letterKeyHash(SCAN, 200), KEY]);
      const same = await given([more]);
      await same.letters.lookAt([letter(100, late)]);
      expect([await same.kept(), (await same.row())!.sentAt]).toEqual([[], 100]);
    },
  );

  it('stays the row of an email that was there before the copy where nobody can say it, and nothing is read for it', async () => {
    const { letters, read, row, kept } = await given([{}]);
    // The clocks of two servers differ by some minutes.
    await letters.lookAt([letter(200, { at: 'Scans:2', receivedAt: '2027-01-01T09:09:00.000Z' })]);
    expect([read, (await row())!.sentAt, await letters.isOfAnother((await row())!, letter(200)), await kept()]).toEqual([[], undefined, false, []]);
  });

  it('is not held against a draft, whose date is that of its last save', async () => {
    const { letters, asked, read, kept } = await given([{ collection: 'Sent' }], { copy: 200 });
    await letters.lookAt([letter(100, { at: 'Mine:1' })]);
    expect([asked, read, await kept()]).toEqual([[], [], []]);
  });

  it('of which the copy was removed has that copy not asked, and nothing read where its words say nothing', async () => {
    const removed = await given([{ status: 'tombstoned' }], { copy: 200 });
    await removed.letters.lookAt([letter(100)]);
    expect([removed.asked, removed.read, (await removed.row())!.sentAt]).toEqual([[], ['INBOX:1'], 100]);
    const wordless = await given([{ status: 'tombstoned', contentHash: '' }]);
    await wordless.letters.lookAt([letter(200)]);
    expect([wordless.read, await wordless.kept()]).toEqual([[], []]);
    const ofOldWords = await given([{ status: 'tombstoned', contentHash: `mail1:${'f'.repeat(64)}` }]);
    await ofOldWords.letters.lookAt([letter(200)]);
    expect(await ofOldWords.kept(), 'a fingerprint that was made in another way').toEqual([]);
  });

  it('is found out where two are seen that no listing hands over, as their marks changed: the copy says which it has', async () => {
    const { letters, kept } = await given([{ sourceRef: 'INBOX:2' }], { copy: 100 });
    await letters.lookAt([], [letter(100), letter(200, { at: 'INBOX:2' })]);
    expect(await kept()).toMatchObject([{ first: 100 }]);
  });

  it('has its own date once a folder shows two and one of them has its number and its words', async () => {
    const { letters, row } = await given([{}]);
    await letters.lookAt([letter(100), letter(200, { at: 'INBOX:2' })]);
    expect((await row())!.sentAt).toBe(100);
  });

  it('is asked about by the bin too: what was thrown away is not the one that it has', async () => {
    const { letters } = await given([{}], { copy: 100 });
    expect(await letters.keysOfTheBin([letter(200, { at: 'Trash:1' })])).toEqual([letterKeyHash(SCAN, 200)]);
  });

  it('is not asked about where there is no copy yet', async () => {
    const { letters, asked, read, kept } = await given([{ status: 'failed', targetId: '', contentHash: '' }], { '': 100 });
    await letters.lookAt([letter(200, late)]);
    expect([asked, read, await kept()]).toEqual([[], [], []]);
  });

  it('has all mail read from its beginning where its copy does not say it, for others passed for it, and one time', async () => {
    const { letters, pass } = await given([{}]);
    await letters.lookAt([letter(100), letter(200, { at: 'INBOX:2' })]);
    expect([letters.readAllAgain, (await pass()).readAllAgain]).toEqual([true, true]);
    await letters.willBeReadAgain();
    expect([letters.readAllAgain, (await pass()).readAllAgain]).toEqual([false, false]);
    expect((await pass()).keyOf(SCAN, 200)).toBe(letterKeyHash(SCAN, 200));
  });

  it('and one time as well where nobody will ever know which it was', async () => {
    const { letters, pass, read, kept } = await given([{ status: 'tombstoned' }]);
    await letters.lookAt([letter(200)]);
    expect([letters.readAllAgain, await kept()]).toMatchObject([true, [{ first: null }]]);
    await letters.willBeReadAgain();
    const next = await pass();
    await next.lookAt([letter(200), letter(300)]);
    expect([next.readAllAgain, read]).toEqual([false, ['INBOX:1']]);
  });

  it('is asked with a whole mailbox of them at once, and of no more than three hundred the email is read to be sure', async () => {
    const mailbox = Array.from({ length: 1200 }, (_, n) => letter(1000 + n, { messageId: `<${n}@home.example>`, at: `INBOX:${n}` }));
    const keyOf = ({ messageId }: MailItem) => naturalKeyHash(messageId);
    const rows = mailbox.map((item, n) => ({ naturalKeyHash: keyOf(item), naturalKey: item.messageId, targetId: `c${n}` }));
    const right = await given(rows, Object.fromEntries(mailbox.map((item, n) => [`c${n}`, item.sentAt])));
    await right.letters.lookAt(mailbox);
    expect([right.requests(), right.read.length, [...right.ledger.rows.values()].filter(({ sentAt }) => sentAt === undefined).length]).toEqual([3, 0, 0]);
    // The new account reads no date as the old one does. That says nothing of any of them.
    const askew = await given(rows, Object.fromEntries(mailbox.map((item, n) => [`c${n}`, item.sentAt! + 1])), (item) => text(item.sentAt! + 1));
    await askew.letters.lookAt(mailbox);
    expect([askew.read.length, await askew.kept()]).toEqual([300, []]);
    const removed = await given(rows.map((row) => ({ ...row, status: 'tombstoned' as const })));
    await removed.letters.lookAt(mailbox);
    expect([removed.read.length, removed.requests()], 'each was removed, and came back').toEqual([300, 0]);
  });
});

describe('what an earlier release took for one email in two folders', () => {
  it('and was two of them: the second has its own key from then on, with its copy, and with what was said of it', async () => {
    const { letters, ledger, row } = await given([{}, place('Scans', 'copy of 200', { deletionReportedAt: NINE })], { copy: 100, 'copy of 200': 200 });
    await letters.lookAt([letter(100), letter(200)]);
    expect(await row(letterKeyHash(SCAN, 200))).toMatchObject({ targetId: 'copy of 200', collection: 'Scans', sentAt: 200, deletionReportedAt: NINE });
    const own = (await row(letterKeyHash(SCAN, 200)))!;
    expect([own.placeOf, own.sourceRef], 'that release gave it the number of the last one that it saw there').toEqual([undefined, undefined]);
    expect([ledger.rows.size, (await row())!.sentAt]).toEqual([2, 100]);
  });

  it('and was two of them in three folders: each keeps its own', async () => {
    const { letters, row, ledger } = await given([{}, place('Sent', 'the same'), place('Scans', 'copy of 200')], { copy: 100, 'the same': 100, 'copy of 200': 200 });
    await letters.lookAt([letter(100)]);
    expect([(await row(placeKeyHash(KEY, 'Sent')))!.targetId, (await row(letterKeyHash(SCAN, 200)))!.targetId, ledger.rows.size]).toEqual(['the same', 'copy of 200', 3]);
  });

  it('and the second says its date already, while the first does not: it has its own key as well', async () => {
    const { letters, row, kept } = await given([{}, place('Scans', 'copy of 200', { sentAt: 200 })], { 'copy of 200': 200 });
    await letters.lookAt([letter(100, { at: 'Projects:1' })]);
    expect([(await row(letterKeyHash(SCAN, 200)))?.targetId, await kept()]).toMatchObject(['copy of 200', [{ first: null }]]);
  });

  it('and a try at the second made no copy, before this was put right: that row gives way', async () => {
    const own = letterKeyHash(SCAN, 200);
    const { letters, row } = await given([{}, place('Scans', 'copy of 200'), { naturalKeyHash: own, status: 'failed', targetId: '', contentHash: '', sentAt: 200 }], { copy: 100, 'copy of 200': 200 });
    await letters.lookAt([letter(100)]);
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
    await letters.lookAt([letter(100), letter(100, { messageId: LABEL })]);
    expect([(await row(letterKeyHash(SCAN, 200)))?.targetId, (await row(letterKeyHash(LABEL, 300)))?.targetId, ledger.rows.size]).toEqual(['a', 'b', 4]);
  });

  it.each([
    ['the draft was copied first', 'Mine', 'Sent'],
    ['the draft was copied later', 'Sent', 'Mine'],
  ])('and was a draft and what was sent of it: the two are one email, with two dates, and %s', async (_which, first, second) => {
    const says = (folder: string) => (folder === 'Mine' ? 100 : 200);
    const { letters, row, asked, read, kept } = await given([{ collection: first }, place(second, 'second')], { copy: says(first), second: says(second) });
    await letters.lookAt([letter(200, { at: 'Sent:1' })], [letter(100, { at: 'Mine:1' })]);
    const dates = [(await row())!.sentAt, (await row(placeKeyHash(KEY, second)))!.sentAt];
    expect(dates, 'the row of a draft says none').toEqual(first === 'Mine' ? [undefined, 200] : [200, undefined]);
    expect([await kept(), asked, read, letters.readAllAgain]).toEqual([[], [first === 'Mine' ? 'second' : 'copy'], [], false]);
  });

  it('and a draft lies beside two that were sent: it keeps its row, and each of the others has its own key', async () => {
    const { letters, row, ledger } = await given([{}, place('Mine', 'the draft'), place('Scans', 'copy of 200')], { copy: 100, 'the draft': 300, 'copy of 200': 200 });
    await letters.lookAt([letter(100)]);
    expect([(await row(placeKeyHash(KEY, 'Mine')))!.targetId, (await row(letterKeyHash(SCAN, 200)))!.targetId, ledger.rows.size]).toEqual(['the draft', 'copy of 200', 3]);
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

  it('is found out as soon as one of them is met: the copies do not say the same', async () => {
    const { letters, row, asked, read } = await given([{}, place('Scans', 'copy of 200', { deletionReportedAt: NINE })], { copy: 100, 'copy of 200': 200 });
    await letters.lookAt([letter(100, { at: 'Projects:4' })]);
    expect(await row(letterKeyHash(SCAN, 200))).toMatchObject({ targetId: 'copy of 200', collection: 'Scans', deletionReportedAt: NINE });
    expect([asked.slice(0, 2), read, letters.readAllAgain]).toEqual([['copy', 'copy of 200'], [], false]);
  });

  it('and is one of them: the copies are held against each other, and not against the date that the old account has', async () => {
    // The two do not read the same date. Both copies say the same, so it is one email.
    const { letters, row, kept } = await given([{}, place('Sent', 'in Sent')], { copy: 101, 'in Sent': 101 }, () => text(101));
    await letters.lookAt([letter(100, { at: 'Projects:4' })]);
    expect([await kept(), (await row())!.sentAt, (await row(placeKeyHash(KEY, 'Sent')))!.sentAt]).toEqual([[], 100, 100]);
  });

  it('and one of the two was removed: the other one says nothing of that one', async () => {
    const { letters, row, kept } = await given([{ status: 'tombstoned' }, place('Sent', 'in Sent')], { 'in Sent': 200 });
    await letters.lookAt([letter(200, { at: 'Sent:1' })]);
    expect([await kept(), (await row())!.sentAt, (await row(placeKeyHash(KEY, 'Sent')))!.sentAt]).toEqual([[], undefined, 200]);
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
  expect(await first({ status: 'tombstoned', targetId: '', sourceRef: 'INBOX:2' }), 'it has the number of another one').toBe(100);
  expect(await first({ status: 'tombstoned', targetId: '', contentHash: contentHash(text(200)) }), 'it was the second').toBe(200);
  expect(await first({ status: 'tombstoned', targetId: '', contentHash: contentHash(text(300)) }), 'it was neither').toBeNull();
  // There before the copy was made, and no copy can be asked.
  expect(await first({})).toBe(100);
  expect(await first({ sourceRef: 'INBOX:2' }), 'it has the number of another one').toBeNull();
  const { letters, row } = await given([{ sourceRef: 'INBOX:2' }]);
  await letters.lookAt(two);
  expect((await row())!.sourceRef, 'which is taken off the row, or that one would be told as gone with it').toBeUndefined();
  expect(await first({ sourceRef: 'INBOX:3' }), 'nothing here has its number').toBeNull();
  expect(await first({ status: 'failed', targetId: '', contentHash: '', sourceRef: 'INBOX:2' }), 'one that failed is tried again under its number').toBe(200);
});

it('the bin gives the key of the very one that is in it, and asks for all rows at once', async () => {
  const { letters, ledger } = await given([{ sentAt: 100 }]);
  const findMany = vi.spyOn(ledger, 'findMany');
  const keys = await letters.keysOfTheBin([letter(200, { at: 'Trash:1' }), letter(100, { at: 'Trash:2' }), letter(300, { at: 'Trash:3', messageId: '<>' }), letter(300, { at: 'Trash:4', messageId: '<hello@home.example>' })]);
  expect(keys).toEqual([letterKeyHash(SCAN, 200), KEY, naturalKeyHash('<hello@home.example>')]);
  expect(findMany.mock.calls.length).toBeLessThanOrEqual(2);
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
