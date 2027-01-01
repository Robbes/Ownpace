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
import { runShadowPass } from './reconcile.ts';
import { atNine, Graph, Imap, journey, later, MAPPING, SCAN, TENANT } from './__testing__/mailboxes-with-letters.ts';

beforeEach(() => {
  atNine();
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
      atNine();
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
});

describe('the bin says which of them was thrown away', () => {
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

it('the copy of a scan that came to two old accounts is not removed for the one while the other has it, by whatever key each knows it', async () => {
  const [first, second] = [new Imap(), new Imap()];
  first.folder('Trash');
  first.put('INBOX', SCAN, 'one');
  const both = first.put('INBOX', SCAN, 'sent to both');
  const theirs = second.put('INBOX', SCAN, 'sent to both');
  const m = journey(first);
  const OTHER = asMappingId('00920016-e29b-41d4-a716-446655440003');
  m.ledger.accountsOf.set(MAPPING, { from: 'first', to: 'new' });
  m.ledger.accountsOf.set(OTHER, { from: 'second', to: 'new' });
  const passOfTheOther = () =>
    runShadowPass({ tenantId: TENANT, mappingId: OTHER, source: second, target: m.target, ledger: m.ledger, cursors: m.cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: () => Promise.resolve(true) });
  await m.pass();
  await passOfTheOther();
  expect(m.target.holds()).toEqual(['one', 'sent to both']);

  // The first has it under a key with its date. The second met no other one, and has it under the Message-ID alone.
  first.move(both, 'Trash');
  await passes(m, 2);
  const press = async () => {
    const [line] = await m.open();
    return applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger: m.ledger, target: m.target, stillTheAuthority: () => Promise.resolve(true) }, line!.naturalKeyHash);
  };
  expect(await press()).toMatchObject({ ok: false });
  expect(m.target.holds()).toEqual(['one', 'sent to both']);

  second.folder('Trash');
  second.move(theirs, 'Trash');
  await passOfTheOther();
  expect(await press(), 'once it is gone in both').toMatchObject({ ok: true });
  expect(m.target.holds()).toEqual(['one']);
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
    expect(await m.cursors.get(TENANT, MAPPING, MESSAGE_IDS_OF_SEVERAL_KEY)).toBeUndefined();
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
