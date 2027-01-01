// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHOLE PASSES OVER MAILBOXES IN WHICH SEVERAL EMAILS HAVE ONE MESSAGE-ID (0092 T17, 2027-01-01).
 *
 * A scanner or a printer can give every scan the same Message-ID. Of three in one folder the first arrived, and nobody was told of
 * the others. Now the date in the email itself tells them apart (`letters-under-one-id.ts`), and each of them goes the way of any
 * other email: copied, marked, filed, thrown away, asked about and removed by itself.
 *
 * Two builds before this one went by numbers, moments of arrival and bytes. Four readings found where that goes wrong, and what
 * they found is among these weeks.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, MESSAGE_IDS_OF_SEVERAL_KEY, naturalKeyHash, type MailFolder, type MailItem, type SyncCursor } from '@openmig/shared';
import { applyDeletion } from './apply-deletion.ts';
import { failureSideOf } from './failure-side.ts';
import { runShadowPass } from './reconcile.ts';
import { atNine, Graph, Imap, journey, later, MAPPING, SCAN, TENANT } from './__testing__/mailboxes-with-letters.ts';

beforeEach(() => {
  atNine(vi);
  (['warn', 'log', 'info'] as const).forEach((one) => vi.spyOn(console, one).mockImplementation(() => undefined));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const mailboxes = [
  ['over IMAP', () => new Imap()],
  ['at Microsoft', () => new Graph()],
] as const;

/** The texts of the copies that somebody is asked to remove. */
const askedAbout = async ({ ledger, target, open }: ReturnType<typeof journey>): Promise<string[]> => {
  const rows = [...ledger.rows.values()];
  return (await open()).filter(({ evidence }) => evidence !== 'inferred').map((line) => target.text.get(rows.find((row) => row.naturalKeyHash === line.naturalKeyHash)!.targetId)!).sort();
};
const passes = async ({ pass }: ReturnType<typeof journey>, many: number): Promise<void> => {
  for (let n = 0; n < many; n += 1) await pass();
};

describe.each(mailboxes)('the scans of one scanner, %s', (_how, mailbox) => {
  it('each arrive, and a pass after that reads nothing and writes nothing', async () => {
    const source = mailbox();
    for (const page of ['one', 'two', 'three']) source.put('INBOX', SCAN, page);
    source.put('Scans', SCAN, 'four');
    const m = journey(source);
    await m.pass();
    expect(m.target.holds()).toEqual(['four', 'one', 'three', 'two']);
    expect(m.rows().map(({ status, placeOf, collection }) => [status, placeOf, collection])).toEqual(Array.from({ length: 4 }, (_, n) => ['copied', undefined, n === 3 ? 'Scans' : 'INBOX']));
    // A migration that began before this pass reads everything once more. This one began with it.
    source.fetched = [];
    await passes(m, 3);
    expect(source.fetched).toEqual([]);
    expect(m.target.written).toHaveLength(4);
  });

  it('each arrive as they come in, also where the one before is thrown away by then', async () => {
    const source = mailbox();
    source.folder('Trash');
    const m = journey(source);
    for (const page of ['one', 'two', 'three']) {
      const scan = source.put('INBOX', SCAN, page);
      await m.pass();
      source.move(scan, 'Trash');
    }
    await m.pass();
    expect(m.target.holds()).toEqual(['one', 'three', 'two']);
    expect(await askedAbout(m)).toEqual(['one', 'three', 'two']);
  });

  it('are asked about one by one: what was thrown away, and nothing that is there', async () => {
    const source = mailbox();
    source.folder('Trash');
    const [one] = ['one', 'two'].map((page) => source.put('INBOX', SCAN, page));
    const filed = source.put('Scans', SCAN, 'three');
    const m = journey(source);
    await m.pass();
    source.move(one!, 'Trash');
    source.move(filed, 'INBOX');
    await passes(m, 2);
    expect(await askedAbout(m)).toEqual(['one']);
    const [line] = await m.open();
    const removed = await applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger: m.ledger, target: m.target, stillTheAuthority: () => Promise.resolve(true) }, line!.naturalKeyHash);
    expect(removed).toMatchObject({ ok: true });
    expect(m.target.holds()).toEqual(['three', 'two']);
    await passes(m, 3);
    expect(m.target.holds(), 'and it stays away').toEqual(['three', 'two']);
    expect(await askedAbout(m)).toEqual([]);
  });

  it('a new one is copied after the copy of an older one was removed, and that one stays away when it is put back', async () => {
    const source = mailbox();
    source.folder('Trash');
    const one = source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    await m.pass();
    const binned = source.move(one, 'Trash');
    await m.pass();
    const [line] = await m.open();
    await m.ledger.applyDeletion(TENANT, MAPPING, 'email', line!.naturalKeyHash);
    m.target.loses(m.rows()[0]!.targetId);
    source.put('INBOX', SCAN, 'two');
    source.move(binned, 'INBOX');
    await passes(m, 3);
    expect(m.target.holds()).toEqual(['two']);
  });

  it('are each followed where they are filed, with their own copy, and read for nothing', async () => {
    const source = mailbox();
    const [one, two, three] = ['one', 'two', 'three'].map((page) => source.put('INBOX', SCAN, page));
    source.folder('Scans');
    source.folder('Projects');
    const m = journey(source);
    await m.pass();
    source.fetched = [];
    source.move(two!, 'Scans');
    source.move(one!, 'Projects');
    await passes(m, 2);
    source.put('Scans', SCAN, 'four');
    await passes(m, 2);
    const isIn = Object.fromEntries(m.rows().map((row) => [m.target.text.get(row.targetId), row.movedToCollection ?? row.collection]));
    expect(isIn).toEqual({ one: 'Projects', two: 'Scans', three: 'INBOX', four: 'Scans' });
    expect(source.fetched).toHaveLength(1);
    expect(m.target.written).toHaveLength(4);
    expect(three).toBeDefined();
  });

  it('have a copy in each folder where somebody put one in a second, as any email has', async () => {
    const source = mailbox();
    for (const page of ['one', 'two']) source.put('INBOX', SCAN, page);
    const m = journey(source);
    await m.pass();
    source.put('Projects', SCAN, 'two');
    source.put('Projects', SCAN, 'three');
    await passes(m, 2);
    expect(m.target.holds()).toEqual(['one', 'three', 'two', 'two']);
    expect(await askedAbout(m)).toEqual([]);
  });

  it('are marked each on its own copy, also on the day on which the second one comes in', async () => {
    const source = mailbox();
    const one = source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    await m.pass();
    source.mark(one, ['$seen']);
    const two = source.put('INBOX', SCAN, 'two');
    await m.pass();
    expect([m.target.marksOf('one'), m.target.marksOf('two')]).toEqual([[['$seen']], [[]]]);
    source.mark(one, []);
    source.mark(two, ['$flagged']);
    await m.pass();
    expect([m.target.marksOf('one'), m.target.marksOf('two')]).toEqual([[[]], [['$flagged']]]);
  });

  it('a mark goes to no copy of one that was filed from there', async () => {
    const source = mailbox();
    source.folder('Scans');
    const one = source.put('Sent', SCAN, 'one');
    const two = source.put('Projects', SCAN, 'two');
    const m = journey(source);
    await m.pass();
    source.move(one, 'Scans');
    const there = source.move(two, 'Sent');
    await passes(m, 2);
    source.mark(there, ['$seen']);
    await passes(m, 2);
    // A copy keeps the marks it has once its email was filed (0171). And those of the other one are not its own.
    expect([m.target.marksOf('one'), m.target.marksOf('two')]).toEqual([[[]], [[]]]);
  });

  it('one that the new account refuses is told as that, and is no failure once it is copied or gone', async () => {
    const source = mailbox();
    source.folder('Scans');
    source.folder('Trash');
    const [, two, three] = ['one', 'two', 'three'].map((page) => source.put('INBOX', SCAN, page));
    const m = journey(source);
    const upsert = m.target.upsertEmail.bind(m.target);
    let refused = ['two', 'three'];
    m.target.upsertEmail = async (...asked) => {
      if (refused.some((page) => new TextDecoder().decode(asked[1].rfc822).endsWith(page))) throw new Error('NO [TOOBIG]');
      return upsert(...asked);
    };
    const failed = async () => (await m.ledger.listFailures(TENANT, MAPPING)).length;
    await m.pass();
    expect([m.target.holds(), await failed()]).toEqual([['one'], 2]);
    // Filed, and not taken for the one that was copied. And the other one is thrown away.
    source.move(two!, 'Scans');
    source.move(three!, 'Trash');
    refused = ['three'];
    await passes(m, 3);
    expect([m.target.holds(), await failed()]).toEqual([['one', 'two'], 0]);
  });

  it('one that cannot be read at first is not taken for another that left its folder meanwhile', async () => {
    const source = mailbox();
    for (const box of ['Trash', 'Scans']) source.folder(box);
    const one = source.put('Scans', SCAN, 'one');
    const m = journey(source);
    await m.pass();
    const two = source.put('INBOX', SCAN, 'two');
    const fetch = source.fetch.bind(source);
    source.fetch = (item) => (item.sourceRef === two ? Promise.reject(new Error('Socket timeout')) : fetch(item));
    await m.pass();
    source.fetch = fetch;
    source.move(one, 'Trash');
    source.move(two, 'Scans');
    await passes(m, 2);
    expect(m.target.holds()).toEqual(['one', 'two']);
    expect(await askedAbout(m)).toEqual(['one']);
  });

  it('wait for no folder that cannot be opened', async () => {
    const source = mailbox();
    source.put('Scans', SCAN, 'one');
    const m = journey(source);
    await m.pass();
    const list = source.listSince.bind(source);
    source.listSince = ((folder: MailFolder, cursor?: SyncCursor) => (folder.path === 'Scans' ? Promise.reject(new Error('NO [NOPERM]')) : list(folder, cursor))) as never;
    source.put('INBOX', SCAN, 'two');
    await m.pass();
    expect(m.target.holds()).toEqual(['one', 'two']);
  });

  it('are found again where everything is read anew: after *Try again*, and by a migration that is made once more', async () => {
    const source = mailbox();
    for (const page of ['one', 'two', 'three']) source.put('INBOX', SCAN, page);
    const m = journey(source);
    await m.pass();
    expect(await m.cursors.get(TENANT, MAPPING, MESSAGE_IDS_OF_SEVERAL_KEY)).toBeDefined();
    for (const key of ['INBOX', MESSAGE_IDS_OF_SEVERAL_KEY]) await m.cursors.forget(TENANT, MAPPING, key);
    await passes(m, 2);
    expect([m.target.written.length, m.rows().length]).toEqual([3, 3]);
    const again = journey(source, m.target);
    source.put('INBOX', SCAN, 'four');
    await passes(again, 2);
    expect(m.target.holds()).toEqual(['four', 'one', 'three', 'two']);
    expect(again.rows().map(({ status }) => status).sort()).toEqual(['adopted', 'adopted', 'adopted', 'copied']);
  });

  it('are copied once after a switch as well, and come along after a way back', async () => {
    const source = mailbox();
    source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    await passes(m, 2);
    source.put('INBOX', SCAN, 'two');
    for (let n = 0; n < 2; n += 1) await m.pass({ decides: false });
    expect(m.target.holds()).toEqual(['one', 'two']);
    source.put('INBOX', SCAN, 'three');
    await passes(m, 3);
    expect(m.target.holds()).toEqual(['one', 'three', 'two']);
  });

  it('each arrive once, wherever a pass is cut off', async () => {
    const week = async (cutAfter: number) => {
      atNine(vi);
      const source = mailbox();
      source.folder('Trash');
      const one = source.put('INBOX', SCAN, 'one');
      const m = journey(source);
      await m.pass();
      for (const page of ['two', 'three']) source.put('INBOX', SCAN, page);
      source.move(one, 'Trash');
      let left = cutAfter;
      const mortal = <T extends object>(it: T): T =>
        new Proxy(it, {
          get: (of, name) => {
            const value = Reflect.get(of, name) as unknown;
            if (typeof value !== 'function') return value;
            return (...args: unknown[]) => ((left -= 1) < 0 ? Promise.reject(new Error('killed')) : (value as (...all: unknown[]) => unknown).apply(of, args));
          },
        });
      await runShadowPass({
        tenantId: TENANT, mappingId: MAPPING, source, target: mortal(m.target), ledger: mortal(m.ledger), cursors: mortal(m.cursors), sourceIsAuthorityOnExistence: true, stillTheAuthority: () => Promise.resolve(true),
      }).catch(() => undefined);
      await passes(m, 3);
      return { holds: m.target.holds(), asked: await askedAbout(m), cut: left < 0 };
    };
    for (let after = 0, cut = true; cut; after += 1) {
      const { cut: wasCut, ...end } = await week(after);
      expect(end, `cut off after ${after}`).toEqual({ holds: ['one', 'three', 'two'], asked: ['one'] });
      cut = wasCut;
    }
  });
});

describe.each(mailboxes)('an update from a release that knew an email by its Message-ID alone, %s', (_how, mailbox) => {
  /** Three scans in one folder and one in another, of which that release brought the first of each, and a letter to oneself. */
  const before = async () => {
    const source = mailbox();
    source.folder('Trash');
    const scans = ['one', 'two', 'three'].map((page) => source.put('INBOX', SCAN, page));
    source.put('Scans', SCAN, 'four');
    for (const path of ['INBOX', 'Sent']) source.put(path, '<to-myself@example.org>', `to myself, in ${path}`);
    const m = journey(source);
    m.byIdAlone();
    await passes(m, 2);
    expect(m.target.holds()).toEqual(['four', 'one', 'to myself, in INBOX', 'to myself, in Sent']);
    return { ...m, source, scans, m };
  };

  it('brings what that release passed by, each once, and reads every folder from its beginning one time', async () => {
    const { m, source } = await before();
    await m.update();
    await passes(m, 3);
    expect(m.target.holds()).toEqual(['four', 'one', 'three', 'to myself, in INBOX', 'to myself, in Sent', 'two']);
    expect(m.rows().map(({ placeOf, sentAt, status }) => [placeOf, sentAt !== undefined, status])).toEqual(Array.from({ length: 4 }, () => [undefined, true, 'copied']));
    expect([...source.fromTheBeginning].sort(), 'the bin too').toEqual(['INBOX', 'Scans', 'Sent', 'Trash']);
    source.fetched = [];
    const asked = m.target.datesAsked.length;
    await passes(m, 3);
    expect([source.fetched, m.target.datesAsked.length - asked, m.target.written.length, source.fromTheBeginning.length]).toEqual([[], 0, 6, 4]);
  });

  it('brings the second of two where the first was thrown away meanwhile, and asks about that one alone', async () => {
    const { m, source, scans } = await before();
    source.move(scans[0]!, 'Trash');
    source.move(scans[1]!, 'Trash');
    await m.update();
    await passes(m, 3);
    expect(m.target.holds()).toEqual(['four', 'one', 'three', 'to myself, in INBOX', 'to myself, in Sent']);
    expect(await askedAbout(m)).toEqual(['one']);
  });

  it('brings the new one that comes in with the first pass after it, and says nothing twice', async () => {
    const { m, source } = await before();
    await m.update();
    source.put('INBOX', SCAN, 'five');
    source.put('Projects', SCAN, 'six');
    await passes(m, 3);
    expect(m.target.holds()).toEqual(['five', 'four', 'one', 'six', 'three', 'to myself, in INBOX', 'to myself, in Sent', 'two']);
  });

  it('asks about nothing that was answered, though the bin is read from its beginning once more', async () => {
    const source = mailbox();
    source.folder('Trash');
    const idOf = (text: string) => `<${text.replace(' ', '-')}@example.org>`;
    const was = new Map(['kept', 'removed', 'waits', 'is there'].map((text) => [text, source.put('INBOX', idOf(text), text)]));
    for (const page of ['one', 'two']) source.put('INBOX', SCAN, page);
    const m = journey(source);
    m.byIdAlone();
    await passes(m, 2);
    for (const text of ['kept', 'removed', 'waits']) source.move(was.get(text)!, 'Trash');
    source.put('Trash', idOf('is there'), 'is there');
    await passes(m, 2);
    expect(await askedAbout(m)).toEqual(['kept', 'removed', 'waits']);
    const rowOf = (text: string) => [...m.ledger.rows].find(([, { targetId }]) => m.target.text.get(targetId) === text)!;
    const [at, kept] = rowOf('kept');
    m.ledger.rows.set(at, { ...kept, deletionAcknowledgedAt: new Date().toISOString() });
    await applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger: m.ledger, target: m.target, stillTheAuthority: () => Promise.resolve(true) }, rowOf('removed')[1].naturalKeyHash);
    await m.update();
    await passes(m, 3);
    expect([await askedAbout(m), m.target.holds(), source.fromTheBeginning.includes('Trash')]).toEqual([['waits'], ['is there', 'kept', 'one', 'two', 'waits'], true]);
  });

  it('reads nothing once more after the switch, and brings what is new', async () => {
    const { m, source } = await before();
    await m.update();
    source.put('INBOX', SCAN, 'five');
    for (let n = 0; n < 3; n += 1) await m.pass({ decides: false });
    expect(m.target.holds()).toEqual(['five', 'four', 'one', 'to myself, in INBOX', 'to myself, in Sent']);
    expect(source.fromTheBeginning).toEqual([]);
  });

  it('copies nothing twice where the new account does not say when a copy was sent', async () => {
    const { m, source, scans } = await before();
    m.target.sentAtOfCopies = (copies) => Promise.resolve(copies.map(() => undefined));
    await m.update();
    await passes(m, 2);
    expect(m.target.holds()).toEqual(['four', 'one', 'three', 'to myself, in INBOX', 'to myself, in Sent', 'two']);
    source.mark(scans[0]!, ['$seen']);
    await passes(m, 2);
    expect([m.target.marksOf('one'), m.target.written.length, await m.open()]).toEqual([[['$seen']], 6, []]);
  });

  it('takes the one that is left for the one that was copied, where nobody can tell: that is one, and what comes after it is brought', async () => {
    const source = mailbox();
    source.folder('Trash');
    const one = source.put('INBOX', SCAN, 'one');
    source.put('INBOX', SCAN, 'two');
    const m = journey(source);
    m.byIdAlone();
    await passes(m, 2);
    source.drop(one);
    // The first is gone in the old account, and the new one does not say any more which one its copy is of.
    m.target.sentAtOfCopies = (copies) => Promise.resolve(copies.map(() => undefined));
    await m.update();
    await passes(m, 3);
    expect(m.target.holds()).toEqual(['one']);
    for (const page of ['three', 'four']) source.put('INBOX', SCAN, page);
    await passes(m, 3);
    expect(m.target.holds()).toEqual(['four', 'one', 'three']);
  });

  it.each(['the old account does not list it', 'the new account does not make it'])('comes to each folder by itself: one that is refused on every pass, for %s, keeps no other one waiting', async (who) => {
    const { m, source } = await before();
    source.put('Locked', '<locked@example.org>', 'locked');
    const [list, ensure] = [source.listSince.bind(source) as Imap['listSince'], m.target.ensureMailbox.bind(m.target)];
    const no = (): Promise<never> => Promise.reject(new Error('NO [NOPERM] not for you'));
    if (who.startsWith('the old')) source.listSince = ((folder: MailFolder, cursor?: SyncCursor) => (folder.path === 'Locked' ? no() : list(folder, cursor))) as never;
    else m.target.ensureMailbox = (folder) => (folder.path === 'Locked' ? no() : ensure(folder));
    await m.update();
    await passes(m, 4);
    expect(m.target.holds()).toEqual(['four', 'one', 'three', 'to myself, in INBOX', 'to myself, in Sent', 'two']);
  });

  it('comes to a folder as well that was not on the list in the first pass', async () => {
    const { m, source } = await before();
    await m.update();
    const folders = source.listFolders.bind(source);
    source.listFolders = async () => (await folders()).filter(({ path }) => path !== 'INBOX');
    await m.pass();
    source.listFolders = folders;
    await passes(m, 3);
    expect(m.target.holds()).toEqual(['four', 'one', 'three', 'to myself, in INBOX', 'to myself, in Sent', 'two']);
  });

  it.each(['INBOX', 'Scans'])('undoes nothing that its owner did in the new account: of a scan that they threw away or filed there no second copy comes, and the next one is in %s', async (second) => {
    for (const what of ['loses', 'files'] as const) {
      const source = mailbox();
      const m = journey(source);
      source.put('INBOX', SCAN, 'one');
      m.byIdAlone();
      await m.pass();
      source.put(second, SCAN, 'two');
      await m.pass();
      m.target[what](m.rows().find(({ placeOf }) => placeOf === undefined)!.targetId);
      await m.update();
      await passes(m, 4);
      expect(m.target.holds(), what).toEqual(what === 'loses' ? ['two'] : ['one', 'two']);
    }
  });

  it('keeps the only copy of a scan that is put in the archive afterwards, where the copy of another one was, which its owner threw away in the new account', async () => {
    const source = mailbox();
    for (const box of ['Archive', 'INBOX', 'Trash']) source.folder(box);
    const one = source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    m.byIdAlone();
    await m.pass();
    source.put('Archive', SCAN, 'two');
    await passes(m, 2);
    expect(m.target.holds()).toEqual(['one', 'two']);
    m.target.loses(m.rows().find(({ placeOf }) => placeOf !== undefined)!.targetId);
    await m.update();
    await passes(m, 4);
    source.move(one, 'Archive');
    await passes(m, 3);
    expect([await m.open(), m.target.holds().includes('one')]).toEqual([[], true]);
  });

  it.each([
    ['INBOX', 'Scans'],
    ['Scans', 'INBOX'],
  ])('offers no copy of a scan that is there, where it lies in two folders beside another one and its first copy is gone: %s is read before %s', async (...order) => {
    for (const what of ['loses', 'files'] as const) {
      const source = mailbox();
      for (const box of [...order, 'Trash']) source.folder(box);
      const first = source.put('INBOX', SCAN, 'one');
      const m = journey(source);
      m.byIdAlone();
      await m.pass();
      for (const page of ['one', 'two']) source.put('Scans', SCAN, page);
      await passes(m, 2);
      expect(m.target.holds()).toEqual(['one', 'one']);
      m.target[what](m.rows().find(({ placeOf }) => placeOf === undefined)!.targetId);
      await m.update();
      await passes(m, 4);
      expect([new Set(m.target.holds()), await askedAbout(m)], what).toEqual([new Set(['one', 'two']), []]);
      // And it goes on as one email in two folders: what is thrown away in the one has its copy in the other.
      source.move(first, 'Trash');
      await passes(m, 3);
      for (const { naturalKeyHash: key, evidence } of await m.open()) {
        if (evidence !== 'inferred') await applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger: m.ledger, target: m.target, stillTheAuthority: () => Promise.resolve(true) }, key);
      }
      expect(new Set(m.target.holds()), what).toEqual(new Set(['one', 'two']));
    }
  });

  it('makes the second copy of a scan that was put in a new folder as well right before it', async () => {
    const source = mailbox();
    source.folder('Trash');
    const first = source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    m.byIdAlone();
    await m.pass();
    source.put('Sent', SCAN, 'two');
    await passes(m, 2);
    source.put('New', SCAN, 'two');
    source.drop(first);
    await m.update();
    await passes(m, 3);
    expect([m.target.holds(), await askedAbout(m)]).toEqual([['one', 'two', 'two'], m.target.holds().length === 3 && source instanceof Graph ? ['one'] : []]);
  });

  it('copies nothing once more of a letter to oneself whose two versions say two dates, and of which the second changed right before', async () => {
    const TO_MYSELF = '<scan-to-myself@example.org>';
    const source = mailbox();
    source.put('INBOX', TO_MYSELF, 'received');
    const sent = source.put('Sent', TO_MYSELF, 'sent');
    const m = journey(source);
    m.byIdAlone();
    await passes(m, 2);
    // And its copy has another number by now, so that it cannot be asked.
    const rows = () => [...m.ledger.rows.values()];
    m.target.files(rows().find(({ placeOf }) => placeOf !== undefined)!.targetId);
    source.mark(sent, ['$seen']);
    await m.update();
    await passes(m, 4);
    expect([m.target.holds(), rows().length]).toEqual([['received', 'sent'], 2]);
  });

  it('brings each with its own marks', async () => {
    const { m, source, scans } = await before();
    source.mark(scans[1]!, ['$flagged']);
    await m.update();
    await passes(m, 3);
    expect(['one', 'two', 'three'].map((page) => m.target.marksOf(page))).toEqual([[[]], [['$flagged']], [[]]]);
  });

  it('ends the pass where our own books refuse, and blames no folder for it', async () => {
    const { m, source } = await before();
    await m.update();
    await m.pass();
    source.put('INBOX', SCAN, 'five');
    const findMany = m.ledger.findMany.bind(m.ledger);
    m.ledger.findMany = () => Promise.reject(new Error('canceling statement due to statement timeout'));
    const refused = await m.pass().catch((err: unknown) => err);
    expect([(refused as Error).message, failureSideOf(refused)]).toEqual(['canceling statement due to statement timeout', undefined]);
    // And while the bin is looked at, which a pass goes on without where it is the old account that refuses it.
    source.put('Trash', '<binned@example.org>', 'binned');
    m.ledger.findMany = (...asked) => (asked[3].includes(naturalKeyHash('<binned@example.org>')) ? Promise.reject(new Error('out of order')) : findMany(...asked));
    await expect(m.pass()).rejects.toThrow('out of order');
    m.ledger.findMany = findMany;
    await passes(m, 3);
    expect(m.target.holds()).toContain('five');
  });

  it.each([
    ['with our own button, and *Try again* is pressed', true, 'startOver'],
    ['by its owner, and *Try again* is pressed', false, 'startOver'],
    ['with our own button, and the cursors are lost', true, 'clear'],
    ['by its owner, and the cursors are lost', false, 'clear'],
  ] as const)('keeps the copy of a scan that lies alone by then. The first one is gone in both accounts, its copy removed %s', async (_then, byUs, forgets) => {
    const source = mailbox();
    for (const box of ['Scans', 'Trash']) source.folder(box);
    const m = journey(source);
    const [first, second, third] = ['first', 'second', 'third'].map((page) => source.put('INBOX', SCAN, page)) as [string, string, string];
    m.byIdAlone();
    await passes(m, 2);
    const [row] = m.rows();
    if (byUs) {
      source.move(first, 'Trash');
      await m.ledger.recordTrashedDeletion(TENANT, MAPPING, 'email', row!.naturalKeyHash);
      expect(await applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger: m.ledger, target: m.target, stillTheAuthority: () => Promise.resolve(true) }, row!.naturalKeyHash)).toMatchObject({ ok: true });
    } else {
      source.drop(first);
      m.target.loses(row!.targetId);
    }
    await m.pass();
    await m.update();
    await passes(m, 5);
    expect(m.target.holds()).toEqual(['second', 'third']);
    source.move(third, 'Scans');
    await passes(m, 3);
    await m.cursors[forgets](TENANT, MAPPING);
    await passes(m, 4);
    // It is marked, filed and thrown away as any other, and it is asked about once it is gone.
    source.mark(second, ['$seen']);
    await passes(m, 2);
    expect(m.target.marksOf('second')).toEqual([['$seen']]);
    const filed = source.move(second, 'Scans');
    await passes(m, 3);
    expect(await askedAbout(m)).toEqual([]);
    source.move(filed, 'Trash');
    await passes(m, 3);
    expect([await askedAbout(m), m.target.holds()]).toEqual([['second'], ['second', 'third']]);
  });

  it('tells of a scan that was filed, also where its old folder has nothing of the last ninety days any more', async () => {
    const window = { since: new Date('2026-10-01T00:00:00Z'), only: true as const };
    const source = mailbox();
    for (const box of ['INBOX', 'Scans', 'Trash']) source.folder(box);
    source.put('Scans', '<other@example.org>', 'other');
    const one = source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    m.byIdAlone();
    for (let n = 0; n < 2; n += 1) await m.pass({ window });
    await m.update();
    await m.pass({ window });
    const filed = source.move(one, 'Scans');
    for (let n = 0; n < 4; n += 1) await m.pass({ window });
    expect(m.rows().map(({ collection, movedToCollection }) => [collection, movedToCollection])).toEqual([['INBOX', 'Scans']]);
    // And it is known where it went: once it is deleted for good there, Microsoft says so, and its owner is asked about its copy.
    source.drop(filed);
    for (let n = 0; n < 3; n += 1) await m.pass({ window });
    expect((await m.open()).map(({ evidence }) => evidence)).toEqual(source instanceof Graph ? ['reported'] : []);
  });

  it('asks our books for no more than five hundred emails at once, also for what is in a large bin', async () => {
    const source = mailbox();
    const gone = source.put('INBOX', '<gone@example.org>', 'gone');
    source.put('INBOX', '<here@example.org>', 'here');
    source.folder('Trash');
    const m = journey(source);
    m.byIdAlone();
    await m.pass();
    for (let n = 0; n < 1100; n += 1) source.put('Trash', `<${n}@example.org>`, String(n));
    await m.update();
    source.move(gone, 'Trash');
    const asked = vi.spyOn(m.ledger, 'findMany');
    await passes(m, 2);
    // By two keys each: that of its id, and its own.
    expect(Math.max(...asked.mock.calls.map(([, , , keys]) => keys.length))).toBe(1000);
    expect(await askedAbout(m)).toEqual(['gone']);
  });

  it('leaves out a folder whose copies the new account would not speak of for a moment, and says that it is that one which refused', async () => {
    const { m } = await before();
    const says = m.target.sentAtOfCopies.bind(m.target);
    let times = 0;
    m.target.sentAtOfCopies = (copies) => ((times += 1) === 1 ? Promise.reject(new Error('Internal error occurred')) : says(copies));
    await m.update();
    const leftOut = [];
    for (let n = 0; n < 4; n += 1) leftOut.push(...((await m.pass()).unreadCollections ?? []));
    expect(leftOut).toMatchObject([{ collection: 'INBOX', side: 'target' }]);
    expect(m.target.holds()).toEqual(['four', 'one', 'three', 'to myself, in INBOX', 'to myself, in Sent', 'two']);
  });

  it('asks again with the next pass where the new account refuses to say it, and puts that down to the new account', async () => {
    const { m } = await before();
    const says = m.target.sentAtOfCopies.bind(m.target);
    m.target.sentAtOfCopies = () => Promise.reject(new Error('Too many requests in flight'));
    await m.update();
    await m.pass().catch(() => undefined);
    const failed = await m.pass().catch((err: unknown) => err);
    expect([(failed as Error).message, failureSideOf(failed)]).toEqual(['Too many requests in flight', 'target']);
    m.target.sentAtOfCopies = says;
    await passes(m, 2);
    expect(m.target.holds()).toEqual(['four', 'one', 'three', 'to myself, in INBOX', 'to myself, in Sent', 'two']);
  });
});

it('over IMAP the bin is heard again for the scans alone: nobody is asked about the sent one of a letter to oneself, for the received one is in it', async () => {
  const source = new Imap();
  for (const box of ['INBOX', 'Sent', 'Trash']) source.folder(box);
  for (const page of ['one', 'two']) source.put('INBOX', SCAN, page);
  const [received, sent] = ['INBOX', 'Sent'].map((box) => source.put(box, '<to-myself@example.org>', box === 'INBOX' ? 'received' : 'sent'));
  const m = journey(source);
  m.byIdAlone();
  await passes(m, 2);
  source.move(received!, 'Trash');
  await passes(m, 2);
  source.move(sent!, 'In 2026');
  await m.update();
  for (let n = 0; n < 4; n += 1) {
    await m.pass();
    expect(await askedAbout(m)).not.toContain('sent');
  }
  expect([m.target.holds(), source.fromTheBeginning.includes('Trash')]).toEqual([['one', 'received', 'sent', 'two'], true]);
});

describe('an update, where the folders show each other\u2019s mail', () => {
  const shows = (source: Imap, path: string, said: Partial<MailFolder>): Imap => {
    const folders = source.listFolders.bind(source);
    source.listFolders = async () => (await folders()).map((folder) => (folder.path === path ? { ...folder, ...said } : folder));
    return source;
  };
  it.each([
    ['as the labels of Gmail do', () => shows(Object.assign(new Imap(), { severalPlacesAtOnce: true as const }), '[Gmail]/All Mail', { catchAll: true }), true],
    ['as one with all that is starred does', () => shows(new Imap(), 'Starred', { listAttributes: ['\\Flagged'] }), false],
  ])('%s: the scans that were passed by come over', async (_how, mailbox, again) => {
    const source = mailbox();
    for (const path of ['INBOX', ...(again ? ['[Gmail]/All Mail'] : [])]) for (const page of ['one', 'two', 'three']) source.put(path, SCAN, page);
    if (!again) source.folder('Starred');
    const m = journey(source);
    m.byIdAlone();
    await passes(m, 2);
    expect(m.target.holds()).toEqual(['one']);
    await m.update();
    await passes(m, 3);
    expect(m.target.holds()).toEqual(['one', 'three', 'two']);
  });
});

it('the last ninety days at Microsoft, which names what is older as well: that one is no sign of life of the one that was copied', async () => {
  const source = new Graph();
  const one = source.put('Scans', SCAN, 'one');
  source.folder('INBOX');
  const m = journey(source);
  const pass = () => m.pass({ window: { since: new Date('2026-10-01T00:00:00Z'), only: true } });
  for (let n = 0; n < 2; n += 1) await pass();
  source.put('INBOX', SCAN, 'of last year', [], '2026-02-01T09:00:00.000Z');
  source.drop(one);
  for (let n = 0; n < 2; n += 1) await pass();
  expect([m.target.holds(), (await m.open()).map(({ evidence }) => evidence)]).toEqual([['one'], ['reported']]);
});

it('at Microsoft, a scan whose folder is gone is where it was put, and its new folder is not read from the beginning on every pass', async () => {
  const source = new Graph();
  const [one] = ['one', 'two'].map((page) => source.put('INBOX', SCAN, page));
  const m = journey(source);
  m.byIdAlone();
  await passes(m, 2);
  const inOld = source.move(one!, 'Old');
  await passes(m, 2);
  await m.update();
  await passes(m, 3);
  source.move(inOld, 'New');
  source.boxes.delete('Old');
  await passes(m, 6);
  expect([m.target.holds(), await askedAbout(m), source.fromTheBeginning.filter((path) => path === 'New').length]).toEqual([['one', 'two'], [], 1]);
});

describe('over IMAP, a server that numbers its folders again', () => {
  it('has each scan keep its copy, its marks and its row, and nothing is read for it', async () => {
    const source = new Imap();
    const first = source.put('INBOX', '<before@example.org>', 'before');
    for (const page of ['one', 'two', 'three']) source.put('INBOX', SCAN, page);
    const m = journey(source);
    await m.pass();
    source.fetched = [];
    source.drop(first);
    source.numberAgain('INBOX');
    source.put('Projects', SCAN, 'two');
    await passes(m, 2);
    expect(m.target.holds()).toEqual(['before', 'one', 'three', 'two', 'two']);
    expect(source.fetched, 'the one in its second folder').toEqual(['Projects:1']);
    source.mark('INBOX:1', ['$seen']);
    await m.pass();
    expect(['one', 'two', 'three'].map((page) => m.target.marksOf(page))).toEqual([[['$seen']], [[], []], [[]]]);
  });

  it('right at the update, is read from its beginning once, and not once more for what rows do not say yet', async () => {
    const source = new Imap();
    for (const page of ['one', 'two']) source.put('INBOX', SCAN, page);
    const m = journey(source);
    m.byIdAlone();
    await passes(m, 2);
    source.numberAgain('INBOX');
    await m.update();
    await passes(m, 3);
    expect([m.target.holds(), source.fromTheBeginning]).toEqual([['one', 'two'], ['INBOX']]);
  });
});

it('the writer that marks a copy hears when its email was sent, for the copy can have another number by then', async () => {
  const source = new Graph();
  const two = ['one', 'two'].map((page) => source.put('INBOX', SCAN, page))[1]!;
  const m = journey(source);
  await m.pass();
  const updateKeywords = vi.spyOn(m.target, 'updateKeywords');
  source.mark(two, ['$seen']);
  await m.pass();
  const row = m.rows().find(({ targetId }) => m.target.text.get(targetId) === 'two')!;
  expect(updateKeywords.mock.calls.map((asked: unknown[]) => [asked[1], asked[3]])).toEqual([[row.targetId, expect.objectContaining({ naturalKey: SCAN, sentAt: row.sentAt })]]);
});

it('in a test migration one that was not chosen says nothing of one that was, and that one is asked about', async () => {
  const source = new Graph();
  source.folder('Trash');
  const [one, two] = ['one', 'two'].map((page) => source.put('INBOX', SCAN, page));
  const list = source.listSince.bind(source);
  source.listSince = (async (folder: MailFolder, cursor?: SyncCursor) => {
    const { items, ...rest } = await list(folder, cursor);
    const isChosen = ({ sourceRef }: MailItem): boolean => sourceRef === one;
    return { ...rest, items: items.filter(isChosen), unmarked: items.filter((item) => !isChosen(item)) };
  }) as never;
  const m = journey(Object.assign(source, { markedOnly: true as const }));
  await m.pass();
  expect(m.target.holds()).toEqual(['one']);
  source.move(one!, 'Trash');
  source.mark(two!, ['$seen']);
  await passes(m, 2);
  expect([m.target.holds(), await askedAbout(m)]).toEqual([['one'], ['one']]);
});

describe('the bin says which of them was thrown away', () => {
  it('and is read from its beginning one time', async () => {
    const source = new Imap();
    source.folder('Trash');
    const one = source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    await m.pass();
    source.move(one, 'Trash');
    await passes(m, 4);
    expect([source.fromTheBeginning.sort(), await askedAbout(m)]).toEqual([['INBOX', 'Trash'], ['one']]);
  });

  it('and one that was never copied says nothing of one that was: an older one, or one that came and went between two passes', async () => {
    const source = new Imap();
    source.folder('Trash');
    source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    await m.pass();
    source.put('Trash', SCAN, 'never copied');
    await passes(m, 2);
    expect(await askedAbout(m)).toEqual([]);
  });

  it('also in a migration of the last ninety days, which sees no whole folder', async () => {
    const source = new Imap();
    const list = source.listSince.bind(source);
    source.listSince = (async (folder: MailFolder, cursor?: SyncCursor) => {
      const { alsoHere: _all, alsoHereSentAt: _dates, ...rest } = await list(folder, cursor);
      return rest;
    }) as never;
    source.folder('Trash');
    const old = source.put('INBOX', SCAN, 'of last year', [], '2026-02-01T09:00:00.000Z');
    source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    const pass = async () => {
      const window = { since: new Date('2026-10-01T00:00:00Z'), only: true };
      await runShadowPass({ tenantId: TENANT, mappingId: MAPPING, source, target: m.target, ledger: m.ledger, cursors: m.cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: () => Promise.resolve(true), window } as never);
      later();
    };
    await pass();
    source.move(old, 'Trash');
    source.put('INBOX', SCAN, 'two');
    for (let n = 0; n < 2; n += 1) await pass();
    expect([m.target.holds(), await askedAbout(m)]).toEqual([['one', 'two'], []]);
  });

  it('also where the one that is there lies in a folder that is left out of the migration', async () => {
    const source = new Imap();
    for (const box of ['Trash', 'Junk'] as const) source.folder(box, box === 'Junk' ? 'junk' : 'trash');
    const [one, two] = ['one', 'two'].map((page) => source.put('INBOX', SCAN, page));
    const m = journey(source);
    await m.pass();
    source.move(one!, 'Junk');
    source.move(two!, 'Trash');
    await passes(m, 2);
    expect(await askedAbout(m)).toEqual(['two']);
  });
});

it('Gmail, where a folder shows once more what lies in the others: each scan arrives, and once', async () => {
  const source = Object.assign(new Imap(), { severalPlacesAtOnce: true as const });
  const folders = source.listFolders.bind(source);
  source.listFolders = async () => (await folders()).map((folder) => (folder.path === '[Gmail]/All Mail' ? { ...folder, catchAll: true as const } : folder)) as MailFolder[];
  for (const page of ['one', 'two', 'three']) source.put('INBOX', SCAN, page);
  for (const page of ['one', 'two', 'three', 'without a label']) source.put('[Gmail]/All Mail', SCAN, page);
  const m = journey(source);
  await passes(m, 2);
  expect(m.target.holds()).toEqual(['one', 'three', 'two', 'without a label']);
});

it('two old accounts that get the scans of one scanner, into one new account: each arrives once', async () => {
  const [first, second] = [new Imap(), new Graph()];
  for (const page of ['one', 'sent to both']) first.put('INBOX', SCAN, page);
  for (const page of ['sent to both', 'two']) second.put('INBOX', SCAN, page);
  const a = journey(first);
  await a.pass();
  const b = journey(second, a.target);
  await passes(b, 2);
  await a.pass();
  expect(a.target.holds()).toEqual(['one', 'sent to both', 'two']);
});

describe.each([
  ['under a key with its date, and the other under the Message-ID alone', ['one', 'sent to both'], ['sent to both']],
  ['under the Message-ID alone, and the other under a key with its date', ['sent to both'], ['two', 'sent to both']],
])('the copy of a scan that came to two old accounts, of which the first knows it %s', (_how, inTheFirst, inTheSecond) => {
  const OTHER = asMappingId('00920016-e29b-41d4-a716-446655440003');
  const given = async () => {
    const [first, second] = [new Imap(), new Imap()];
    for (const box of [first, second]) box.folder('Trash');
    const theirs = new Map(inTheFirst.map((page) => [page, first.put('INBOX', SCAN, page)]));
    const its = new Map(inTheSecond.map((page) => [page, second.put('INBOX', SCAN, page)]));
    const m = journey(first);
    m.ledger.accountsOf.set(MAPPING, { from: 'first', to: 'new' });
    m.ledger.accountsOf.set(OTHER, { from: 'second', to: 'new' });
    const passOfTheOther = () =>
      runShadowPass({ tenantId: TENANT, mappingId: OTHER, source: second, target: m.target, ledger: m.ledger, cursors: m.cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: () => Promise.resolve(true) });
    const press = async () => {
      const [line] = await m.open();
      return applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger: m.ledger, target: m.target, stillTheAuthority: () => Promise.resolve(true) }, line!.naturalKeyHash);
    };
    await m.pass();
    await passOfTheOther();
    return { m, first, second, passOfTheOther, press, both: theirs.get('sent to both')!, bothInTheSecond: its.get('sent to both')! };
  };
  const all = [...new Set([...inTheFirst, ...inTheSecond])].sort();

  it('is not removed for the one while the other has it', async () => {
    const { m, first, second, passOfTheOther, press, both, bothInTheSecond } = await given();
    expect(m.target.holds()).toEqual(all);
    first.move(both, 'Trash');
    await passes(m, 2);
    expect(await press()).toMatchObject({ ok: false });
    expect(m.target.holds()).toEqual(all);
    second.move(bothInTheSecond, 'Trash');
    await passOfTheOther();
    expect(await press(), 'once it is gone in both').toMatchObject({ ok: true });
    expect(m.target.holds()).toEqual(all.filter((page) => page !== 'sent to both'));
  });

  it('is removed by its date, and the writer hears which copies the other has of it', async () => {
    const { m, first, second, passOfTheOther, press, both, bothInTheSecond } = await given();
    second.put('Work', SCAN, 'sent to both');
    await passOfTheOther();
    second.move(bothInTheSecond, 'Trash');
    first.move(both, 'Trash');
    await passes(m, 2);
    await passOfTheOther();
    const atWork = [...m.ledger.rows.values()].find(({ mappingId, collection }) => mappingId === OTHER && collection === 'Work')!;
    const removeItem = vi.spyOn(m.target, 'removeItem');
    expect(await press()).toMatchObject({ ok: true });
    expect(removeItem.mock.calls.map((asked: unknown[]) => asked.find((one) => typeof one === 'object'))).toMatchObject([{ sentAt: atWork.sentAt, otherCopies: expect.arrayContaining([atWork.targetId]) as string[] }]);
    expect(m.target.holds()).toEqual(all);
  });
});

describe('what is one email, as it always was', () => {
  it('one in two folders with other words in each, as a letter to oneself has: a copy in each, and it is read for nothing else', async () => {
    const source = new Imap();
    source.put('INBOX', '<me@example.org>', 'as it came in');
    const sent = source.put('Sent', '<me@example.org>', 'as it was sent');
    const m = journey(source);
    await m.pass();
    source.fetched = [];
    source.folder('Archive');
    source.move(sent, 'Archive');
    await passes(m, 2);
    expect([m.target.holds(), source.fetched, await askedAbout(m)]).toEqual([['as it came in', 'as it was sent'], [], []]);
    expect(JSON.parse((await m.cursors.get(TENANT, MAPPING, MESSAGE_IDS_OF_SEVERAL_KEY))!.value)).toMatchObject({ several: [] });
  });

  it.each([
    ['a mail program that gives what it files a new date of arrival', (source: Imap) => source],
    ['a server that writes the same email in other bytes each time', (source: Imap) => {
      let times = 0;
      const fetch = source.fetch.bind(source);
      source.fetch = async (item: MailItem) => {
        const raw = await fetch(item);
        return { ...raw, rfc822: new TextEncoder().encode(`X-Written: ${(times += 1)}\r\n${new TextDecoder().decode(raw.rfc822)}`) };
      };
      return source;
    }],
  ] as const)('one that was filed, for %s', async (_who, made) => {
    const source = made(new Imap());
    for (let n = 1; n <= 30; n += 1) source.put('INBOX', `<${n}@example.org>`, `letter ${n}`);
    source.folder('Archive');
    const m = journey(source);
    await m.pass();
    source.fetched = [];
    for (let n = 1; n <= 30; n += 1) {
      source.drop(`INBOX:${n}`);
      source.put('Archive', `<${n}@example.org>`, `letter ${n}`);
    }
    await passes(m, 2);
    expect([m.target.size(), source.fetched.length]).toEqual([30, 0]);
  });

  it.each([
    ['in a folder with that role', 'Mine', 'drafts'],
    ['in a folder that is called so', 'INBOX.Concepten', 'normal'],
    ['among templates', 'Templates', 'normal'],
  ] as const)('one that is being written, %s: each save has another date', async (_where, path, use) => {
    const source = new Imap();
    source.folder(path, use);
    const m = journey(source);
    for (let save = 1; save <= 4; save += 1) {
      for (const handle of source.handles(path)) source.drop(handle);
      source.put(path, '<draft@example.org>', `save ${save}`, [], undefined, 1_800_000_000 + save * 60);
      later(60 * 25);
      await m.pass();
    }
    expect(m.target.size()).toBe(1);
  });

  it('and where it is sent after that, what was sent is copied beside it, and no more than that', async () => {
    const source = new Imap();
    source.folder('Drafts', 'drafts');
    const draft = source.put('Drafts', '<letter@example.org>', 'not done', [], undefined, 1_800_000_000);
    const m = journey(source);
    later(60 * 25);
    await m.pass();
    source.drop(draft);
    source.put('Sent', '<letter@example.org>', 'done', ['$seen'], undefined, 1_800_009_000);
    await passes(m, 2);
    expect(m.target.holds()).toEqual(['done', 'not done']);
  });

  it('several without a date, of which the first arrives: the Message-ID is all there is', async () => {
    const source = new Imap();
    for (const page of ['one', 'two']) source.put('INBOX', SCAN, page, [], undefined, 'not said');
    const m = journey(source);
    await passes(m, 2);
    expect([m.target.holds(), m.rows().map(({ sentAt }) => sentAt)]).toEqual([['one'], [undefined]]);
  });
});

it('the first row has the key that every email has, and each of the others one with its date', async () => {
  const source = new Imap();
  for (const page of ['one', 'two']) source.put('INBOX', SCAN, page);
  const m = journey(source);
  await m.pass();
  const [one, two] = m.rows();
  expect(one).toMatchObject({ naturalKeyHash: naturalKeyHash(SCAN), sentAt: 1_798_794_000 });
  expect(two).toMatchObject({ naturalKey: one!.naturalKey, sentAt: 1_798_794_007 });
  expect(two!.naturalKeyHash).not.toBe(one!.naturalKeyHash);
});
