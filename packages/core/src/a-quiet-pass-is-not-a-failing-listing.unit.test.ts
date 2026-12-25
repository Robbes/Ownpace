// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A QUIET PASS IS NOT A FAILING LISTING (live, 2026-12-25).
 *
 * A test migration from a Microsoft account had copied its contacts the day
 * before. Its next pass asked the address book what had changed, was told
 * nothing, and the run log said in red:
 *
 *   contact: 0 created, 0 updated, 0 skipped — 1 collection(s) listed and NOT
 *   ONE ITEM scanned in any of them. […] either the listing inside them is
 *   failing or they are genuinely empty.
 *
 * Neither was so. The warning was written for a data type that got nothing
 * out of any collection (`a-cursor-that-retired-what-nobody-copied`), and it
 * asked two numbers that a pass with nothing new also produces: collections
 * listed, items scanned.
 *
 * The pass knows which it is, by each collection it read, and says so in its
 * result (`scannedNothing`). Held here against the pass itself, with a ledger
 * and a cursor store:
 *
 * - every collection read from the beginning, and nothing in any: *nothing
 *   anywhere*, on that pass and on every pass after it, since such a read
 *   keeps no cursor;
 * - a pass since the cursors an earlier one kept, with nothing new: *nothing
 *   changed*, for mail as for the rest;
 * - an empty collection beside one that is followed, a read whose every item a
 *   test migration's marker set aside, a read since a cursor that reports a
 *   removal, and mail whose flags changed: neither;
 * - a pass that scanned an item, and one that stopped before it had read every
 *   collection: neither.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { runDomainSync } from './domain-sync.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryLedger, MemoryCursorStore, MemorySource, MemoryTarget } from './__testing__/memory.ts';
import { asTenantId, asMappingId, setLogLevel, resetLogLevel, type UpsertResult } from '@openmig/shared';

const TENANT = asTenantId('7e560000-e29b-41d4-a716-4466554404aa');
const MAPPING = asMappingId('7e560000-e29b-41d4-a716-4466554404bb');

beforeEach(() => setLogLevel('error'));
afterEach(() => resetLogLevel());

interface Item {
  key: string;
  body: string;
}
type Folder = { path: string };
type Answer = { items: Item[]; unmarked?: Item[]; removed?: string[]; token: string };

/** One pass over `folders`, each answering what `answer` says for the cursor it is asked with. */
function pass(
  ledger: MemoryLedger,
  cursors: MemoryCursorStore,
  folders: ReadonlyArray<Folder>,
  answer: (folder: Folder, since: string | undefined) => Answer,
  clock?: { deadline: number; now: () => number },
) {
  return runDomainSync<unknown, unknown, Item, Folder>({
    sourceIsAuthorityOnExistence: true,
    stillTheAuthority: async () => true,
    tenantId: TENANT,
    mappingId: MAPPING,
    domain: 'contact',
    source: {},
    target: {},
    ledger,
    cursors,
    ...(clock ?? {}),
    listFolders: async () => folders,
    listSince: async (folder, cursor) => {
      const a = answer(folder, cursor?.value);
      return {
        items: a.items,
        nextCursor: { value: a.token },
        ...(a.unmarked ? { unmarked: a.unmarked } : {}),
        ...(a.removed ? { removed: a.removed } : {}),
      };
    },
    fetchRaw: async (i) => ({ raw: i.body, sizeBytes: i.body.length }),
    upsert: async (): Promise<UpsertResult> => ({ targetId: 't', created: true }),
    naturalKey: (i) => i.key,
    contentHash: (raw) => `h:${raw as string}`,
    ensureCollection: async (f) => f.path,
  });
}

const ADDRESS_BOOK: Folder[] = [{ path: '/contacts' }];
const TWO_CARDS: Item[] = [
  { key: 'card-1', body: 'BEGIN:VCARD 1' },
  { key: 'card-2', body: 'BEGIN:VCARD 2' },
];
/** A source that answers what changed: everything at first, nothing since. */
const whatChanged =
  (holds: Item[]) =>
  (_folder: Folder, since: string | undefined): Answer =>
    since === undefined ? { items: holds, token: 'delta:1' } : { items: [], token: 'delta:2' };

describe('a pass since its cursors, with nothing new', () => {
  it('says that nothing changed, and not that the listing may be failing', async () => {
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();

    const first = await pass(ledger, cursors, ADDRESS_BOOK, whatChanged(TWO_CARDS));
    expect(first).toMatchObject({ collectionsListed: 1, scanned: 2, created: 2 });
    expect(first.scannedNothing).toBeUndefined();

    // The live case: the same address book, asked since the cursor it kept.
    const quiet = await pass(ledger, cursors, ADDRESS_BOOK, whatChanged(TWO_CARDS));
    expect(quiet).toMatchObject({ collectionsListed: 1, scanned: 0, created: 0, skipped: 0 });
    expect(quiet.scannedNothing).toEqual({ found: 'nothing-changed', collections: 1 });
  });

  it('counts every collection it read that way', async () => {
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    const books: Folder[] = [{ path: '/contacts' }, { path: '/contactFolders/a/contacts' }, { path: '/contactFolders/b/contacts' }];
    const each = (folder: Folder, since: string | undefined): Answer =>
      since === undefined
        ? { items: [{ key: `card of ${folder.path}`, body: `BEGIN:VCARD ${folder.path}` }], token: 'delta:1' }
        : { items: [], token: 'delta:2' };

    await pass(ledger, cursors, books, each);
    expect((await pass(ledger, cursors, books, each)).scannedNothing).toEqual({ found: 'nothing-changed', collections: 3 });
  });
});

describe('a data type that got nothing out of any collection', () => {
  const FIVE: Folder[] = ['a', 'b', 'c', 'd', 'e'].map((n) => ({ path: `/calendars/${n}/` }));
  const nothing = (): Answer => ({ items: [], token: 'sync-token:claims-nothing' });

  it('says nothing anywhere, with how many it read', async () => {
    const result = await pass(new MemoryLedger(), new MemoryCursorStore(), FIVE, nothing);
    expect(result).toMatchObject({ collectionsListed: 5, scanned: 0 });
    expect(result.scannedNothing).toEqual({ found: 'nothing-anywhere', collections: 5 });
  });

  it('and says it again on the next pass: a first read that saw nothing keeps no cursor', async () => {
    // What kept the warning alive for a domain that stayed wedged, and still
    // does: no pass of it is ever a read since a cursor.
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    await pass(ledger, cursors, FIVE, nothing);
    expect((await pass(ledger, cursors, FIVE, nothing)).scannedNothing).toEqual({ found: 'nothing-anywhere', collections: 5 });
  });
});

describe('what is neither', () => {
  it('an empty collection beside one that is followed', async () => {
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    const books: Folder[] = [{ path: '/contacts' }, { path: '/contactFolders/empty/contacts' }];
    const answer = (folder: Folder, since: string | undefined): Answer =>
      folder.path === '/contacts' ? whatChanged(TWO_CARDS)(folder, since) : { items: [], token: 'delta:empty' };

    await pass(ledger, cursors, books, answer);
    const quiet = await pass(ledger, cursors, books, answer);
    expect(quiet).toMatchObject({ collectionsListed: 2, scanned: 0 });
    // One read since its cursor, one from the beginning that gave nothing:
    // an empty address book beside a full one is ordinary.
    expect(quiet.scannedNothing).toBeUndefined();
  });

  it('a first read whose every item a test migration’s marker set aside', async () => {
    // The read saw them; the marker kept them out. That is not a listing that
    // fails, and not an empty collection.
    const result = await pass(new MemoryLedger(), new MemoryCursorStore(), ADDRESS_BOOK, () => ({
      items: [],
      unmarked: TWO_CARDS,
      token: 'delta:1',
    }));
    expect(result).toMatchObject({ collectionsListed: 1, scanned: 0 });
    expect(result.scannedNothing).toBeUndefined();
  });

  it('a read since a cursor that reports a removal: something did change', async () => {
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    await pass(ledger, cursors, ADDRESS_BOOK, whatChanged(TWO_CARDS));

    const result = await pass(ledger, cursors, ADDRESS_BOOK, () => ({
      items: [],
      removed: ['/contacts/card-1'],
      token: 'delta:3',
    }));
    expect(result).toMatchObject({ collectionsListed: 1, scanned: 0 });
    expect(result.scannedNothing).toBeUndefined();
  });

  it('a pass that scanned an item', async () => {
    const result = await pass(new MemoryLedger(), new MemoryCursorStore(), ADDRESS_BOOK, whatChanged(TWO_CARDS));
    expect(result.scannedNothing).toBeUndefined();
  });

  it('a pass that stopped before it had read every collection', async () => {
    // Its deadline arrives once the first collection has answered with
    // nothing. It read one collection, from the beginning, and saw nothing:
    // but it did not finish looking, so it says neither.
    const TWO: Folder[] = [{ path: '/calendars/a/' }, { path: '/calendars/b/' }];
    let listed = 0;
    const result = await pass(
      new MemoryLedger(),
      new MemoryCursorStore(),
      TWO,
      () => {
        listed += 1;
        return { items: [], token: 'sync-token:claims-nothing' };
      },
      { deadline: 5_000, now: () => (listed === 0 ? 0 : 10_000) },
    );
    expect(listed).toBe(1);
    expect(result.deadlinePause).toBeDefined();
    expect(result.scannedNothing).toBeUndefined();
  });
});

describe('mail, whose result is reshaped on the way', () => {
  const LETTER = (id: string) => `Message-ID: <${id}@example.org>\r\nSubject: a letter\r\n\r\nbody\r\n`;

  function mailbox() {
    const source = new MemorySource();
    for (const id of ['one', 'two']) {
      source.add({ folderPath: 'INBOX', messageId: `<${id}@example.org>`, rfc822: LETTER(id) });
    }
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    const target = new MemoryTarget();
    const aPass = () =>
      runShadowPass({
        tenantId: TENANT,
        mappingId: MAPPING,
        source,
        target,
        ledger,
        cursors,
        concurrency: 1,
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
      });
    return { source, aPass };
  }

  it('says that nothing changed on a pass with no new mail', async () => {
    const { aPass } = mailbox();
    expect(await aPass()).toMatchObject({ scanned: 2, created: 2 });

    const quiet = await aPass();
    expect(quiet).toMatchObject({ collectionsListed: 1, scanned: 0, created: 0 });
    expect(quiet.scannedNothing).toEqual({ found: 'nothing-changed', collections: 1 });
  });

  it('and does not say it of a pass that carried a flag across: something did change', async () => {
    const { source, aPass } = mailbox();
    await aPass();
    // Somebody reads a letter at the old account: no new mail, one flag.
    expect(source.setKeywords('<one@example.org>', 'INBOX', ['$seen'])).toBe(true);

    const result = await aPass();
    expect(result).toMatchObject({ scanned: 0, created: 0, keywordsUpdated: 1 });
    expect(result.scannedNothing).toBeUndefined();
  });
});
