// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A NEW ACCOUNT WHOSE SERVER IS AWAY (2026-12-30; workplan 0030 T2).
 *
 * A Nextcloud is updated at night, a mail server is moved, a line is down. The
 * day after a first copy a pass has a handful of new items, and each of them
 * was counted a try where its folder was made ready. The pass read as finished,
 * and after five passes, five hours at the ordinary pace, everything that had
 * come in meanwhile waited for somebody to decide about it. It went on waiting
 * once the server was back. And whatever a pass did say of it was *We do not
 * know what went wrong here*, because `fetch failed` and a 503 name no network.
 *
 * What these hold, through the real `runDomainSync` with memory stores:
 *
 *  1. a pass whose server answered for no folder fails as the network's, on the
 *     destination's side, and nothing is counted against an item, however many
 *     passes meet it. The first one after it copies what was waiting;
 *  2. where it answered for another folder, the one it did not answer for is
 *     left out and named, and asked for again by the next pass from the same
 *     place in its listing. Three in a row end the pass;
 *  3. an item's own write that is cut off is still the item's try, and a folder
 *     that is refused still its items';
 *  4. a source that is away is called so too.
 *
 * What counts as away is `a-server-that-was-away.unit.test.ts` in shared.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { categoryOfAnAccountsFailure } from './an-accounts-failure.ts';
import { runDomainSync } from './domain-sync.ts';
import { failureSideOf } from './failure-side.ts';
import { MemoryLedger, MemoryCursorStore } from './__testing__/memory.ts';
import {
  asTenantId,
  asMappingId,
  classifyFailure,
  setLogLevel,
  resetLogLevel,
  wouldNotMakeIt,
  type PassStopReason,
  type UpsertResult,
} from '@openmig/shared';

const TENANT = asTenantId('7e550000-e29b-41d4-a716-4466554406c1');
const MAPPING = asMappingId('7e550000-e29b-41d4-a716-4466554406c2');

beforeEach(() => setLogLevel('error'));
afterEach(() => resetLogLevel());

/** undici's word for a request that got no answer, with the socket's error under it. */
const NO_ANSWER = (code = 'ECONNREFUSED') =>
  new TypeError('fetch failed', { cause: Object.assign(new Error(`connect ${code} 192.0.2.7:443`), { code }) });
/** A Nextcloud in maintenance, as the calendar writer passes it on. */
const IN_MAINTENANCE = () =>
  new Error(
    'MKCALENDAR failed for calendars/anna/work/ with status 503: Sabre\\DAV\\Exception\\ServiceUnavailable — System in maintenance mode.',
  );
/** imapflow's, for a server that takes no connection. */
const NO_CONNECTION = () => Object.assign(new Error('Failed to establish connection in required time'), { code: 'CONNECT_TIMEOUT' });

/** A folder and what it holds. The top folder's path is empty. */
type Holds = Record<string, readonly string[]>;

/** A source and a destination the passes share, and what each does with the next pass. */
function world() {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const written: string[] = [];
  const fetched: string[] = [];
  const madeReady: string[] = [];
  /** From where in its listing each folder was read, by the last pass. */
  const readFrom = new Map<string, string | undefined>();
  let folderRefusal: ((path: string) => unknown) | undefined;
  let writeRefusal: ((key: string) => unknown) | undefined;
  let listingRefusal: ((path: string) => unknown) | undefined;
  let told: PassStopReason | null = null;
  /** The pass's clock: it asks whether it still may run once an interval is over. */
  let clock = 0;
  let passes = 0;

  const pass = (holds: Holds, concurrency = 1) => {
    passes += 1;
    readFrom.clear();
    return runDomainSync<unknown, unknown, { key: string }, { path: string }>({
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
      tenantId: TENANT,
      mappingId: MAPPING,
      domain: 'file',
      source: {},
      target: {},
      ledger,
      cursors,
      concurrency,
      whyItStops: async () => told,
      now: () => clock,
      listFolders: async () => Object.keys(holds).map((path) => ({ path })),
      listSince: async (folder, cursor) => {
        const refused = listingRefusal?.(folder.path);
        if (refused !== undefined) throw refused;
        readFrom.set(folder.path, cursor?.value);
        return { items: (holds[folder.path] ?? []).map((key) => ({ key })), nextCursor: { value: `pass ${passes}` } };
      },
      fetchRaw: async (i) => {
        fetched.push(i.key);
        return { raw: i.key, sizeBytes: i.key.length };
      },
      upsert: async (collectionId, _raw, item): Promise<UpsertResult> => {
        const refused = writeRefusal?.(item.key);
        if (refused !== undefined) throw refused;
        written.push(item.key);
        return { targetId: `${collectionId}/${item.key}`, created: true };
      },
      naturalKey: (i) => i.key,
      contentHash: (raw) => `h:${raw as string}`,
      ensureCollection: async (folder) => {
        madeReady.push(folder.path);
        const refused = folderRefusal?.(folder.path);
        if (refused !== undefined) throw refused;
        return `target:${folder.path}`;
      },
    });
  };

  return {
    written,
    fetched,
    madeReady,
    readFrom,
    pass,
    /** What a pass was ended by: its side, and the category a run's status gets from it. */
    endedBy: async (holds: Holds, concurrency?: number) => {
      const err = await pass(holds, concurrency).then(
        (r) => {
          throw new Error(`the pass finished, with ${r.failed} item(s) failed`);
        },
        (e: unknown) => e as Error,
      );
      const side = failureSideOf(err);
      return { message: err.message, side, category: classifyFailure(err.message, side, categoryOfAnAccountsFailure(err)) };
    },
    away: (with_: ((path: string) => unknown) | undefined) => {
      folderRefusal = with_;
    },
    cutOff: (with_: ((key: string) => unknown) | undefined) => {
      writeRefusal = with_;
    },
    oldOneAway: (with_: ((path: string) => unknown) | undefined) => {
      listingRefusal = with_;
    },
    tellToStop: () => {
      told = 'no_longer_runs';
      clock += 60 * 60_000;
    },
    failed: () => ledger.listFailures(TENANT, MAPPING),
  };
}

/** A world whose first copy is done: each folder was made ready and has its place in its listing. */
async function copiedOnce(folders: Holds = { '': ['plan.txt'], Work: ['a.txt'], Photos: ['one.jpg'] }) {
  const w = world();
  expect((await w.pass(folders)).created).toBe(Object.values(folders).flat().length);
  for (const done of [w.written, w.fetched, w.madeReady]) done.length = 0;
  return w;
}

describe('a pass whose server answers for no folder', () => {
  it.each<[string, () => unknown]>([
    ['takes no connection', () => NO_ANSWER()],
    ['has no address any more', () => NO_ANSWER('ENOTFOUND')],
    ['is in maintenance', IN_MAINTENANCE],
    ['takes no mail connection', NO_CONNECTION],
  ])('fails as the network’s when it %s, and counts nothing against an item', async (_what, away) => {
    const w = await copiedOnce();
    w.away(away);

    expect(await w.endedBy({ Work: ['b.txt', 'c.txt'] })).toMatchObject({ side: 'target', category: 'network' });
    expect(await w.failed()).toEqual([]);
    expect(w.written).toEqual([]);
  });

  it('in its own words, with several items written at the same time, and asks once per folder', async () => {
    const w = await copiedOnce();
    w.away(IN_MAINTENANCE);

    const ended = await w.endedBy({ '': ['new.txt', 'newer.txt', 'newest.txt', 'last.txt'], Work: ['b.txt'] }, 3);
    expect(ended).toMatchObject({ category: 'network', message: IN_MAINTENANCE().message });
    expect(w.madeReady).toEqual(['', 'Work']);
    expect(await w.failed()).toEqual([]);
  });

  it('reads no more of the old account than what met it', async () => {
    const w = await copiedOnce();
    w.away(IN_MAINTENANCE);
    await w.endedBy({ Work: ['film.mov', 'b.txt', 'c.txt'] });
    expect(w.fetched).toEqual(['film.mov']);
  });

  it('copies all that was waiting once it is back, however many passes met it, and nothing waits for a person', async () => {
    const w = await copiedOnce();
    const waiting: Holds = { '': ['new.txt'], Work: ['b.txt'] };
    w.away(IN_MAINTENANCE);
    // Longer than an item is tried before it is left for somebody to decide.
    for (let n = 1; n <= 8; n += 1) expect(await w.endedBy(waiting), `pass ${n}`).toMatchObject({ category: 'network' });

    w.away(undefined);
    const again = await w.pass(waiting);
    expect({ created: again.created, failed: again.failed, needsDecision: again.needsDecision }).toEqual({ created: 2, failed: 0, needsDecision: 0 });
    expect(w.written.sort()).toEqual(['b.txt', 'new.txt']);
  });

  it('says it of a folder it sees for the first time, beside one with nothing new in it', async () => {
    const w = await copiedOnce();
    w.away(() => NO_ANSWER());
    expect(await w.endedBy({ Work: [], New: ['z.txt'] })).toMatchObject({ side: 'target', category: 'network' });
    expect(await w.failed()).toEqual([]);
  });

  it('is ended by the third folder in a row, and asks for no other', async () => {
    const five = { A: ['1'], B: ['2'], C: ['3'], D: ['4'], E: ['5'] };
    const w = await copiedOnce(five);
    w.away(() => NO_ANSWER());
    expect(await w.endedBy({ A: ['1b'], B: ['2b'], C: ['3b'], D: ['4b'], E: ['5b'] })).toMatchObject({ category: 'network' });
    expect(w.madeReady).toEqual(['A', 'B', 'C']);
  });

  it('but not a pass that was told to stop, which says that it stopped', async () => {
    const w = await copiedOnce();
    w.away(() => {
      w.tellToStop();
      return NO_ANSWER();
    });
    const r = await w.pass({ '': ['new.txt'], Work: ['b.txt'] });
    expect(r.haltPause?.reason).toBe('no_longer_runs');
    expect(await w.failed()).toEqual([]);
  });
});

describe('a server that answers for one folder and not for another', () => {
  it('leaves that one out, names it, and copies the rest', async () => {
    const w = await copiedOnce();
    w.away((path) => (path === 'Work' ? NO_ANSWER('UND_ERR_HEADERS_TIMEOUT') : undefined));

    const r = await w.pass({ Work: ['b.txt', 'c.txt'], Photos: ['two.jpg'] });
    expect({ created: r.created, failed: r.failed, scanned: r.scanned }).toEqual({ created: 1, failed: 0, scanned: 1 });
    expect(r.unreadCollections).toMatchObject([{ collection: 'Work', side: 'target', category: 'network' }]);
    expect(await w.failed()).toEqual([]);

    // The next pass reads it from the same place, and the other from where this one left it.
    w.away(undefined);
    expect((await w.pass({ Work: ['b.txt', 'c.txt'], Photos: [] })).created).toBe(2);
    expect(w.readFrom.get('Work')).toBe('pass 1');
    expect(w.readFrom.get('Photos')).toBe('pass 2');
  });

  it('and does not count to three across one that it answered for', async () => {
    const w = await copiedOnce({ A: ['1'], B: ['2'], C: ['3'], D: ['4'], E: ['5'] });
    w.away((path) => (path === 'C' ? undefined : NO_ANSWER()));
    const r = await w.pass({ A: ['1b'], B: ['2b'], C: ['3b'], D: ['4b'], E: ['5b'] });
    expect(r.created).toBe(1);
    expect(r.unreadCollections?.map((u) => u.collection)).toEqual(['A', 'B', 'D', 'E']);
  });

  it('nor fails for it where it refused another folder: it was there to do so', async () => {
    const w = await copiedOnce();
    w.away((path) => (path === 'Work' ? NO_ANSWER() : new Error('MKCOL failed for Photos with status 403: Forbidden')));
    const r = await w.pass({ Work: ['b.txt'], Photos: ['two.jpg'] });
    expect(r.failed).toBe(1);
    expect((await w.failed()).map((f) => [f.category, f.attempts])).toEqual([['target_refused', 1]]);
  });
});

describe('what is not a server that is away', () => {
  it('a folder that it refuses, whatever stands in the folder’s name', async () => {
    const w = await copiedOnce({ 'Our TLS': ['a.txt'] });
    w.away(() => wouldNotMakeIt(new Error('MKCOL failed for Our TLS with status 403: Forbidden'), []));
    const r = await w.pass({ 'Our TLS': ['b.txt'] });
    expect({ failed: r.failed, unread: r.unreadCollections }).toEqual({ failed: 1, unread: undefined });
    expect((await w.failed())[0]!.attempts).toBe(1);

    // Nor one that it sees for the first time: left out, and the pass goes on.
    w.away((path) => (path === 'New TLS' ? wouldNotMakeIt(new Error('MKCOL failed for New TLS with status 403: Forbidden'), []) : undefined));
    expect((await w.pass({ 'Our TLS': [], 'New TLS': ['c.txt'] })).unreadCollections).toHaveLength(1);
  });

  it.each<[string, () => unknown]>([
    ['a proxy cut it off', () => new Error('PUT failed for film.mov with status 504: Gateway Time-out')],
    ['the connection was cut off under it', () => NO_ANSWER('ECONNRESET')],
  ])('an item’s own write, where %s: it is the item’s try, and the others are copied', async (_what, cut) => {
    const w = await copiedOnce();
    w.cutOff((key) => (key === 'film.mov' ? cut() : undefined));
    for (let n = 1; n <= 5; n += 1) await w.pass({ Work: ['film.mov', `letter ${n}`] });
    expect(w.written).toHaveLength(5);
    expect((await w.failed()).map((f) => [f.attempts, f.needsDecision])).toEqual([[5, true]]);
  });

  it('but twenty-five of those in a row are, and the pass says so', async () => {
    const w = await copiedOnce();
    w.cutOff(() => NO_ANSWER());
    const ended = await w.endedBy({ Work: Array.from({ length: 30 }, (_, n) => `${n}.txt`) });
    expect(ended).toMatchObject({ side: 'target', category: 'network' });
    expect(ended.message).toContain('25 items failed in a row');
  });
});

describe('a source that is away', () => {
  it('fails the pass as the network’s, on its own side', async () => {
    const w = await copiedOnce();
    w.oldOneAway(() => NO_ANSWER('ENOTFOUND'));
    expect(await w.endedBy({ Work: [], Photos: [] })).toMatchObject({ side: 'source', category: 'network' });
  });

  it('and for one folder names the network, not something that nobody knows', async () => {
    const w = await copiedOnce();
    w.oldOneAway((path) => (path === 'Work' ? new Error('PROPFIND failed with status 502: Bad Gateway') : undefined));
    const r = await w.pass({ Work: ['b.txt'], Photos: ['two.jpg'] });
    expect(r.created).toBe(1);
    expect(r.unreadCollections).toMatchObject([{ collection: 'Work', category: 'network' }]);
  });
});

describe('a change of a message’s keywords', () => {
  type Message = { readonly key: string; readonly keywords: string };
  /** Mailboxes whose messages carry their keywords as their version, and those the new account's server is away for. */
  function mailboxes() {
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    const away = new Set<string>();
    const patched: string[] = [];
    const pass = (holds: Record<string, readonly Message[]>) =>
      runDomainSync<unknown, unknown, Message, { path: string }>({
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
        tenantId: TENANT,
        mappingId: MAPPING,
        domain: 'email',
        source: {},
        target: {},
        ledger,
        cursors,
        concurrency: 1,
        listFolders: async () => Object.keys(holds).map((path) => ({ path })),
        listSince: async (folder) => ({ items: holds[folder.path]!, nextCursor: { value: 'c' } }),
        fetchRaw: async (i) => ({ raw: i.key, sizeBytes: 2 }),
        upsert: async (_collectionId, _raw, item): Promise<UpsertResult> => ({ targetId: `copy of ${item.key}`, created: true }),
        naturalKey: (i) => i.key,
        contentHash: (raw) => `h:${raw as string}`,
        sourceVersion: (i) => i.keywords,
        versionIsKeywords: true,
        updateKeywords: async (targetId) => {
          patched.push(targetId);
        },
        ensureCollection: async (folder) => {
          if (away.has(folder.path)) throw NO_CONNECTION();
          return folder.path;
        },
      });
    return { away, patched, pass };
  }
  const unread = [{ key: 'm1', keywords: 'kw:' }];
  const read = [{ key: 'm1', keywords: 'kw:$seen' }];

  it('with nothing else to write fails the pass as a new item does, and is made once the server is back', async () => {
    const box = mailboxes();
    expect((await box.pass({ INBOX: unread })).created).toBe(1);

    box.away.add('INBOX');
    const err = await box.pass({ INBOX: read }).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(failureSideOf(err)).toBe('target');
    expect(categoryOfAnAccountsFailure(err)).toBe('network');

    box.away.clear();
    expect((await box.pass({ INBOX: read })).failed).toBe(0);
    expect(box.patched).toEqual(['copy of m1']);
  });

  it('is not counted as one the server refused, where it answered for another folder', async () => {
    const box = mailboxes();
    await box.pass({ INBOX: unread, Archive: [] });

    box.away.add('INBOX');
    const r = await box.pass({ INBOX: read, Archive: [{ key: 'm2', keywords: 'kw:' }] });
    expect({ created: r.created, keywordsLeft: r.keywordsLeft ?? 0 }).toEqual({ created: 1, keywordsLeft: 0 });
    expect(r.unreadCollections).toMatchObject([{ collection: 'INBOX', category: 'network' }]);
  });
});
