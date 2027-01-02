// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE NAME OF THE OLD ACCOUNT LEADS TO THE NEW ONE BY NOW (workplan 0190 T10, 2027-01-02). Whoever moves a domain keeps the name of its mail server and the login. So once that
 * name is pointed at the new provider, a look into the old account is a look into the new one. Each of our own copies proved that the old account still
 * had its item, nothing was missing anywhere, and all of it went. So after the first copy of a kind went, the old account is asked for that
 * very item once more. Gone there as well, the order ends with that one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { orderStartOver, type DiscoveryDomain, type LedgerRecord } from '@openmig/shared';
import { bytes, type Imap } from './__testing__/mailboxes-with-letters.ts';
import { MAPPING, startingOver, TENANT } from './__testing__/start-over.ts';
import { KINDS_OF_DATA } from './__testing__/two-accounts-that-live.ts';
import { booksInMemory, Life } from './__testing__/weeks-and-a-start-over.ts';
import { ASKED_AGAIN_AFTER_MS } from './start-over.ts';

let served: typeof globalThis.fetch;
beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/**
 * Files at two servers that give no number, and a version by what is in a file. `leadsToTheNewOne`: from then on a look into the old account is a look into the new
 * one, as it was so many milliseconds ago.
 */
async function files(many = 15) {
  const all = startingOver({ numbered: false });
  for (let n = 0; n < many; n += 1) all.put(`Photos/${n}.txt`);
  await all.pass();
  vi.useFakeTimers({ toFake: ['Date'] });
  const source = all.passDeps.source as { listSince: (folder: { path: string }, cursor?: unknown) => Promise<{ items: readonly unknown[] }> };
  const real = source.listSince.bind(source);
  let lag: number | undefined;
  const goneAt = new Map<string, number>();
  all.state.before = (what, path) => void (what === 'remove' && goneAt.set(path, Date.now()));
  source.listSince = async (folder, cursor) => {
    const answer = await real(folder, cursor);
    if (lag === undefined) return answer;
    const shows = (path: string) => all.there.has(path) || (goneAt.has(path) && Date.now() - goneAt.get(path)! < lag!);
    return { ...answer, items: (answer.items as Array<{ item: { path: string } }>).filter(({ item }) => shows(item.path)) };
  };
  await all.press();
  await all.carryOut();
  await all.confirm();
  return {
    all,
    leadsToTheNewOne: (ms = 0) => void (lag = ms),
    /** Each wait takes its time, and each copy one second. */
    run: (until?: number) => all.carryOut({ wait: async (ms) => void vi.setSystemTime(Date.now() + ms) }, until),
  };
}

describe('the old account is asked for the first one that went', () => {
  it('over IMAP, where the new one is asked over JMAP: one email lies in the bin, and no more go', async () => {
    const mail = KINDS_OF_DATA((fetch) => { served = fetch; vi.stubGlobal('fetch', fetch); }).find(([name]) => name === 'mail from IMAP to JMAP')![1];
    const life = new Life(mail, booksInMemory());
    const old = life.olds[0].source as Imap;
    const sent = new Map(Array.from({ length: 25 }, (_, n) => ({ id: `<m${n}@mail.example>`, text: `word9${n}x`, sent: Date.UTC(2026, 10, 1) / 1000 + n * 61 })).map((one) => [one.id, one]));
    for (const { id, text, sent: at } of sent.values()) old.put('INBOX', id, text, [], undefined, at);
    await life.pass(0);
    expect(life.anew.live()).toHaveLength(25);

    // The old server is switched off. Under its name the new one answers now, over IMAP, with what it holds.
    const jmap = async (method: string, args: Record<string, unknown>) => {
      const said = await served('https://mail.example.com/jmap', { method: 'POST', body: JSON.stringify({ methodCalls: [[method, args, 'c1']] }) });
      return ((await said.json()) as { methodResponses: [[string, Record<string, unknown>, string]] }).methodResponses[0][1];
    };
    const itself = old.listSince.bind(old);
    old.listSince = (async (folder: { path: string }) => {
      const { ids } = await jmap('Email/query', { filter: { inMailbox: 'inbox' } });
      const { list } = (await jmap('Email/get', { ids: folder.path === 'INBOX' ? ids : [] })) as { list: Array<{ headers: Array<{ value: string }> }> };
      const items = list.map(({ headers }, n) => {
        const one = sent.get(headers[0]!.value.trim())!;
        return { messageId: one.id, folder, keywords: [], receivedAt: '2026-11-01T00:00:00Z', sentAt: one.sent, size: bytes(one).byteLength, sourceRef: `INBOX:${n + 1}` };
      });
      return { items, nextCursor: { value: '9:99' } };
    }) as never;
    const over = await life.startsOver(0);
    expect([over.counted!.goes, over.removed!.goes, over.because]).toEqual([25, 1, 'one_account']);
    expect(life.anew.live()).toHaveLength(24);

    // Its address is put right, and the one that went comes back.
    old.listSince = itself;
    for (let n = 0; n < 2; n += 1) await life.pass(0);
    expect(life.anew.live().sort()).toEqual(life.olds[0].live().sort());
  });

  it('and once more after a while, for a server can be slow to show that something went', async () => {
    const { all, leadsToTheNewOne, run } = await files();
    leadsToTheNewOne(ASKED_AGAIN_AFTER_MS.at(-1)! - 5_000);
    await run();
    expect([await all.told(), all.there.size]).toMatchObject([{ because: 'one_account', removed: { goes: 1 } }, 14]);
  });

  it('and by each reading that comes later, where it was slower than that', async () => {
    const { all, leadsToTheNewOne, run } = await files(40);
    leadsToTheNewOne(2 * 60_000);
    const itself = all.state.before!;
    all.state.before = (what, path) => {
      void itself(what, path);
      if (what === 'remove') vi.setSystemTime(Date.now() + 60_000);
    };
    await run();
    const told = (await all.told())!;
    expect(told.because).toBe('one_account');
    // What went in the minutes of one reading, and not one more.
    expect([told.removed!.goes, all.there.size]).toEqual([5, 35]);
  });

  it('also where that came between two runs: then not one more goes', async () => {
    const { all, leadsToTheNewOne, run } = await files();
    all.state.before = (what) => void (what === 'remove' && vi.setSystemTime(Date.now() + 60_000));
    await run(Date.now() + 4 * 60_000);
    const went = (await all.told())!.removed!.goes;
    expect([went > 0, (await all.told())!.state]).toEqual([true, 'removing']);
    leadsToTheNewOne();
    await run();
    expect([await all.told(), all.there.size]).toMatchObject([{ because: 'one_account', removed: { goes: went } }, 15 - went]);
  });

  it('and where the worker was killed right after it went, by the reading of the next run', async () => {
    const { all, leadsToTheNewOne, run } = await files();
    leadsToTheNewOne();
    const forget = vi.spyOn(all.ledger, 'forgetCopy').mockImplementation(() => new Promise(() => undefined));
    // It dies as it asks the old account again.
    void all.carryOut({ wait: () => new Promise(() => undefined) });
    await vi.waitFor(() => expect(all.there.size).toBe(14));
    forget.mockRestore();
    await run();
    expect([await all.told(), all.there.size]).toMatchObject([{ because: 'one_account', removed: { goes: 1 } }, 14]);
  });
});

describe('a run that has no time left to ask', () => {
  /** Three folders of five files, each of which takes twenty minutes to list, and runs of a hundred. The order is confirmed. */
  async function slow() {
    const all = startingOver();
    for (const folder of ['A', 'B', 'C']) for (let n = 0; n < 5; n += 1) all.put(`${folder}/${n}.txt`);
    await all.pass();
    await all.press();
    await all.carryOut();
    await all.confirm();
    vi.useFakeTimers({ toFake: ['Date'] });
    const source = all.passDeps.source as { listSince: typeof all.passDeps.source.listSince };
    const list = source.listSince.bind(source);
    const listed: string[] = [];
    source.listSince = async (folder, cursor) => {
      if (folder.path !== '') {
        listed.push(folder.path);
        vi.setSystemTime(Date.now() + 20 * 60_000);
      }
      return list(folder, cursor);
    };
    const run = async () => {
      listed.length = 0;
      await all.carryOut({}, Date.now() + 100 * 60_000);
      return { left: all.there.size, listed: [...listed], told: (await all.told())! };
    };
    return { all, run };
  }

  it('leaves it to the next one, which lists the folder of that one before all others, and goes on', async () => {
    const { all, run } = await slow();
    // All three were listed, and then the folder of the first one that went, once.
    const first = await run();
    expect([first.left, first.listed.length]).toEqual([14, 4]);
    const lay = all.changes[0]!.slice(0, 1);
    expect(first.listed.at(-1)).toBe(lay);
    const next = await run();
    expect([next.left, next.listed[0], next.told.because]).toEqual([0, lay, undefined]);
    expect(next.told).toMatchObject({ state: 'ended', removed: { goes: 15 } });
  });

  it('and by which it ends where the two are one', async () => {
    const { all, run } = await slow();
    await run();
    // What is gone there is gone here.
    for (const path of all.changes) all.old.delete(`id:${path}`);
    expect(await run()).toMatchObject({ left: 14, told: { because: 'one_account', removed: { goes: 1 } } });
  });
});

describe('where the two are two', () => {
  it('all of it goes, and the old account was asked twice for the first one alone', async () => {
    const all = startingOver();
    for (let n = 0; n < 15; n += 1) all.put(`Photos/${n}.txt`);
    await all.pass();
    await all.press();
    await all.carryOut();
    await all.confirm();
    const waited: number[] = [];
    await all.carryOut({ wait: async (ms) => void waited.push(ms) });
    expect([waited, all.there.size, (await all.told())!.because]).toEqual([ASKED_AGAIN_AFTER_MS.filter((ms) => ms > 0), 0, undefined]);
  });

  it('nothing else goes while the old account gives no answer about the first one, and then the next run asks', async () => {
    const all = startingOver();
    for (let n = 0; n < 15; n += 1) all.put(`Photos/${n}.txt`);
    await all.pass();
    await all.press();
    await all.carryOut();
    await all.confirm();
    all.state.before = (what) => void (what === 'remove' && all.state.refuses.add('Photos'));
    expect(await all.carryOut()).toMatchObject({ ended: 'goes_on', because: 'no_answer' });
    expect([all.there.size, all.ledger.rows.size]).toEqual([14, 15]);
    all.state.before = undefined;
    all.state.refuses.clear();
    await all.carryOut();
    expect([await all.told(), all.there.size]).toMatchObject([{ state: 'ended', removed: { goes: 15 } }, 0]);
    expect((await all.told())!.because).toBeUndefined();
  });

  it('that somebody writes on that very one in the old account meanwhile ends nothing: another one is asked for in its place', async () => {
    const all = startingOver({ numbered: false });
    for (let n = 0; n < 40; n += 1) all.put(`Photos/${n}.txt`);
    await all.pass();
    await all.press();
    await all.carryOut();
    await all.confirm();
    vi.useFakeTimers({ toFake: ['Date'] });
    all.state.before = (what) => {
      if (what !== 'remove') return;
      vi.setSystemTime(Date.now() + 60_000);
      if (all.changes.length === 3) all.old.get(`id:${all.changes[0]!}`)!.text = 'worked on since';
    };
    const waited: number[] = [];
    await all.carryOut({ wait: async (ms) => void waited.push(ms) });
    expect([(await all.told())!.because, all.there.size]).toEqual([undefined, 0]);
    expect(waited).toEqual([30_000, 30_000]);
  });

  it('somebody who throws that very one away at that moment ends it for nothing, and can order it again', async () => {
    const all = startingOver();
    for (let n = 0; n < 15; n += 1) all.put(`Photos/${n}.txt`);
    await all.pass();
    const over = await all.startsOver(() => {
      all.state.before = (what, path) => void (what === 'remove' && all.changes.length === 0 && all.old.delete(`id:${path}`));
    });
    expect([over.because, over.removed!.goes, all.there.size]).toEqual(['one_account', 1, 14]);
    all.state.before = undefined;
    expect(await all.startsOver()).toMatchObject({ state: 'ended', removed: { goes: 14 } });
    expect(all.there.size).toBe(0);
  });
});

it('what lies in a bin after it went goes first, so that the one copy can be had back', async () => {
  const all = startingOver();
  const kinds: DiscoveryDomain[] = ['calendar', 'contact', 'email'];
  for (const itemType of kinds) for (let n = 0; n < 3; n += 1) {
    await all.ledger.recordIfAbsent({ tenantId: TENANT, mappingId: MAPPING, itemType, naturalKeyHash: `${itemType}${n}`, contentHash: 'c', targetId: `${itemType}-${n}`, createdAt: '2026-12-01T00:00:00Z', status: 'copied', collection: 'A' } as LedgerRecord);
  }
  const there = new Set([...all.ledger.rows.values()].map(({ targetId }) => targetId));
  const target = {
    looksBeforeItRemoves: true,
    removeItem: async (id: string, { onlyLook }: { onlyLook?: boolean }) => {
      if (!there.has(id)) return { kind: 'deleted', gone: true };
      if (!onlyLook) there.delete(id);
      return { kind: id.startsWith('email') ? 'binned' : 'deleted' };
    },
  };
  // Each look into the old account is one into the new.
  const open = async () => ({ target, close: async () => undefined, read: async () => ({ has: ({ naturalKeyHash }: { naturalKeyHash: string }) => (there.has(naturalKeyHash.replace(/(\d)$/, '-$1')) ? 'there' as const : 'not_there' as const), collections: [] }) });
  await orderStartOver(all.of, { kinds }, all.now());
  await all.carryOut({ open });
  await all.confirm();
  await all.carryOut({ open });
  expect((await all.told())!.because).toBe('one_account');
  expect([...there].sort()).toEqual(['calendar-0', 'calendar-1', 'calendar-2', 'contact-0', 'contact-1', 'contact-2', 'email-1', 'email-2']);
});
