// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * FLAGS KEPT IN STEP (workplan 0171 §5.3, §5.4; the owner's D2 (a)).
 *
 * A person reads mail at the old provider during a shadow run and expects the
 * new mailbox to show it read. Until 0171 a message's keywords were written
 * once, at its first copy, and every later pass skipped it whatever its flags.
 * These tests pin the rules the pass keeps now, through the mail wrapper
 * (`runShadowPass`) and the in-memory doubles:
 *
 * - the source's change is applied as a difference, never as the whole set,
 *   so a keyword changed only at the destination is left alone;
 * - a row that recorded no keywords (every row before 0171) is given the
 *   source's whole set once, then recorded;
 * - nothing after the data type's cutover, and nothing on a copy found already
 *   there (hard rule 2);
 * - a destination that cannot change a keyword leaves the copy, and says so
 *   once per pass;
 * - a known message's keywords are compared, never copied;
 * - a window's pass compares only what its window holds (§5.4).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { runShadowPass } from './reconcile.ts';
import { MemorySource, MemoryTarget, MemoryLedger, MemoryCursorStore } from './__testing__/memory.ts';
import {
  asTenantId,
  asMappingId,
  setLogLevel,
  resetLogLevel,
  keywordCursorKey,
  windowCursorKey,
  naturalKeyHash,
  log,
  type ListOptions,
  type MailFolder,
  type MailItem,
  type MailKeyword,
  type SourceConnector,
  type SyncCursor,
  type TargetWriter,
  type LedgerRecord,
} from '@openmig/shared';

const TENANT = asTenantId('c0171000-e29b-41d4-a716-4466554410aa');
const MAPPING = asMappingId('c0171000-e29b-41d4-a716-4466554410bb');
const INBOX: MailFolder = { path: 'INBOX', specialUse: 'inbox' };

beforeEach(() => setLogLevel('error'));
afterEach(() => {
  resetLogLevel();
  vi.restoreAllMocks();
});

function seeded(...messages: Array<{ id: string; keywords?: MailKeyword[]; receivedAt?: string }>) {
  const source = new MemorySource();
  for (const m of messages) {
    source.add({
      folderPath: 'INBOX',
      messageId: `<${m.id}@dev.local>`,
      rfc822: `Message-ID: <${m.id}@dev.local>\r\nSubject: ${m.id}\r\n\r\nbody`,
      ...(m.keywords ? { keywords: m.keywords } : {}),
      ...(m.receivedAt ? { receivedAt: m.receivedAt } : {}),
    });
  }
  return source;
}

function pass(
  source: SourceConnector,
  target: TargetWriter,
  ledger: MemoryLedger,
  cursors: MemoryCursorStore,
  extra: { readonly beforeCutover?: boolean; readonly window?: { since: Date; only: boolean } } = {},
) {
  const before = extra.beforeCutover ?? true;
  return runShadowPass({
    sourceIsAuthorityOnExistence: before,
    stillTheAuthority: async () => before,
    tenantId: TENANT,
    mappingId: MAPPING,
    source,
    target,
    ledger,
    cursors,
    ...(extra.window ? { window: extra.window } : {}),
  });
}

async function rowOf(ledger: MemoryLedger, id: string) {
  return ledger.find(TENANT, MAPPING, 'email', naturalKeyHash(`<${id}@dev.local>`));
}

/** What a person does at the destination: the copy's own keywords, changed there. */
async function changedAtTheDestination(target: MemoryTarget, ledger: MemoryLedger, id: string, add: MailKeyword[], remove: MailKeyword[]) {
  const row = await rowOf(ledger, id);
  const mailboxId = await target.ensureMailbox(INBOX);
  await target.updateKeywords(mailboxId, row!.targetId, { add, remove });
  target.keywordPatches.length = 0;
}

describe('the source’s change, as a difference (0171 §5.3)', () => {
  it('records the keywords a copy was written with', async () => {
    const source = seeded({ id: 'a', keywords: ['$seen'] }, { id: 'b' });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    expect((await pass(source, target, ledger, cursors)).created).toBe(2);
    expect((await rowOf(ledger, 'a'))?.sourceVersion).toBe('kw:$seen');
    // No keywords is a message nobody has read: recorded as such, not as unknown.
    expect((await rowOf(ledger, 'b'))?.sourceVersion).toBe('kw:');
  });

  it('patches what the source changed, and only that, keeping what the person changed at the destination', async () => {
    const source = seeded({ id: 'a', keywords: ['$seen'] });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(source, target, ledger, cursors);
    await changedAtTheDestination(target, ledger, 'a', ['$answered'], []);

    expect(source.setKeywords('<a@dev.local>', 'INBOX', ['$seen', '$flagged'])).toBe(true);
    const second = await pass(source, target, ledger, cursors);

    expect(target.keywordPatches).toEqual([{ targetId: (await rowOf(ledger, 'a'))!.targetId, add: ['$flagged'], remove: [] }]);
    expect([...target.keywordsOf('<a@dev.local>')!].sort()).toEqual(['$answered', '$flagged', '$seen']);
    expect((await rowOf(ledger, 'a'))?.sourceVersion).toBe('kw:$flagged $seen');
    expect(second.created).toBe(0);
    expect(target.size()).toBe(1);

    // A third pass with nothing changed writes nothing.
    await pass(source, target, ledger, cursors);
    expect(target.keywordPatches).toHaveLength(1);
  });

  it('takes off what the source took off', async () => {
    const source = seeded({ id: 'a', keywords: ['$seen', '$flagged'] });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(source, target, ledger, cursors);
    source.setKeywords('<a@dev.local>', 'INBOX', ['$seen']);
    await pass(source, target, ledger, cursors);
    expect(target.keywordPatches.map((p) => [p.add, p.remove])).toEqual([[[], ['$flagged']]]);
    expect(target.keywordsOf('<a@dev.local>')).toEqual(['$seen']);
  });

  it('leaves alone a keyword changed only at the destination', async () => {
    const source = seeded({ id: 'a', keywords: ['$seen'] });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(source, target, ledger, cursors);
    // Marked unread at the destination; the source did not change.
    await changedAtTheDestination(target, ledger, 'a', [], ['$seen']);
    await pass(source, target, ledger, cursors);
    expect(target.keywordPatches).toEqual([]);
    expect(target.keywordsOf('<a@dev.local>')).toEqual([]);
  });

  it('gives a row that recorded no keywords the source’s whole set once, then records it', async () => {
    const source = seeded({ id: 'a', keywords: ['$seen'] });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    // Copied as every message was before 0171: no keywords recorded.
    const unrecorded = withItems(source, (item) => ({ ...item, readStateUnknown: true as const }));
    await pass(unrecorded, target, ledger, cursors);
    expect((await rowOf(ledger, 'a'))?.sourceVersion).toBeUndefined();
    await changedAtTheDestination(target, ledger, 'a', ['$flagged'], []);

    await pass(source, target, ledger, cursors);
    expect(target.keywordPatches).toEqual([
      {
        targetId: (await rowOf(ledger, 'a'))!.targetId,
        add: ['$seen'],
        remove: ['$flagged', '$draft', '$answered', '$forwarded', '$junk', '$notjunk'],
      },
    ]);
    expect(target.keywordsOf('<a@dev.local>')).toEqual(['$seen']);
    expect((await rowOf(ledger, 'a'))?.sourceVersion).toBe('kw:$seen');

    // Once: the next pass finds it recorded and writes nothing.
    await pass(source, target, ledger, cursors);
    expect(target.keywordPatches).toHaveLength(1);
  });

  it('compares nothing for a message whose read state the source could not tell', async () => {
    const source = seeded({ id: 'a', keywords: ['$seen'] });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(source, target, ledger, cursors);
    source.setKeywords('<a@dev.local>', 'INBOX', ['$seen', '$flagged']);
    const unknown = withItems(source, (item) => ({ ...item, readStateUnknown: true as const }));
    await pass(unknown, target, ledger, cursors);
    expect(target.keywordPatches).toEqual([]);
  });
});

describe('what it never does (0171 §5.3)', () => {
  it('writes nothing after the cutover', async () => {
    const source = seeded({ id: 'a' });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(source, target, ledger, cursors);
    source.setKeywords('<a@dev.local>', 'INBOX', ['$seen']);
    const after = await pass(source, target, ledger, cursors, { beforeCutover: false });
    expect(target.keywordPatches).toEqual([]);
    expect(target.keywordsOf('<a@dev.local>')).toEqual([]);
    expect(after.keywordsLeft).toBeUndefined();
    expect((await rowOf(ledger, 'a'))?.sourceVersion).toBe('kw:');
  });

  it('leaves a copy found already at the destination as it is (hard rule 2)', async () => {
    const source = seeded({ id: 'a' });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    // The destination already holds it: the pass adopts it rather than copying.
    const mailboxId = await target.ensureMailbox(INBOX);
    const listed = await source.listSince(INBOX);
    await target.upsertEmail(mailboxId, await source.fetch(listed.items[0]!), ['$draft']);
    expect((await pass(source, target, ledger, cursors)).adopted).toBe(1);

    source.setKeywords('<a@dev.local>', 'INBOX', ['$seen']);
    await pass(source, target, ledger, cursors);
    expect(target.keywordPatches).toEqual([]);
    expect(target.keywordsOf('<a@dev.local>')).toEqual(['$draft']);
  });

  it('copies nothing from the keywords of a message the ledger does not hold', async () => {
    const source = seeded({ id: 'a' });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(source, target, ledger, cursors);
    const stranger: MailItem = {
      messageId: '<stranger@dev.local>',
      folder: INBOX,
      keywords: ['$seen'],
      receivedAt: new Date(0).toISOString(),
      sourceRef: 'INBOX:999',
    };
    const withStranger = withListing(source, (listed) => ({
      ...listed,
      keywordChanges: [...(listed.keywordChanges ?? []), stranger],
    }));
    const second = await pass(withStranger, target, ledger, cursors);
    expect(second.created).toBe(0);
    expect(target.size()).toBe(1);
    expect(await rowOf(ledger, 'stranger')).toBeUndefined();
    expect(target.keywordPatches).toEqual([]);
  });
});

describe('what it cannot tell, it leaves (the review of 2026-12-05)', () => {
  it('passes over a row that names no collection: where its copy is cannot be told', async () => {
    const source = seeded({ id: 'a' });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(source, target, ledger, cursors);
    writtenBeforeCollections(ledger, 'a');
    expect(source.setKeywords('<a@dev.local>', 'INBOX', ['$seen'])).toBe(true);

    // Among the known messages: passed over, nothing patched or recorded.
    const second = await pass(source, target, ledger, cursors);
    expect(second.keywordsUpdated).toBeUndefined();
    expect(target.keywordPatches).toEqual([]);
    expect((await rowOf(ledger, 'a'))?.sourceVersion).toBeUndefined();

    // Listed again whole (the content cursor lost): skipped, as before 0171.
    const third = await pass(source, target, ledger, new MemoryCursorStore());
    expect(third.created).toBe(0);
    expect(target.keywordPatches).toEqual([]);
    expect((await rowOf(ledger, 'a'))?.sourceVersion).toBeUndefined();
  });

  // Until 0092 T17 there was one copy for both, and neither was compared: whose flags were they?
  it('keeps each of two messages that one folder lists under one Message-ID as its own is', async () => {
    const source = seeded({ id: 'a' });
    source.add({
      folderPath: 'INBOX',
      messageId: '<a@dev.local>',
      rfc822: 'Message-ID: <a@dev.local>\r\nSubject: a\r\n\r\nbody',
      keywords: ['$seen'],
    });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(source, target, ledger, cursors);
    expect(target.size()).toBe(2);
    expect(target.keywordPatches).toEqual([]);
    const written = async () => {
      const first = (await rowOf(ledger, 'a'))!;
      const further = await ledger.placesOf(first.tenantId, first.mappingId, 'email', [first.naturalKeyHash]);
      return [first, ...further].map((row) => row.sourceVersion);
    };
    expect(await written()).toEqual(['kw:', 'kw:$seen']);

    // Pass after pass: each copy keeps what it was written with, among the
    // known messages and listed again whole alike.
    for (const store of [cursors, cursors, new MemoryCursorStore()]) {
      await pass(source, target, ledger, store);
      expect(target.keywordPatches).toEqual([]);
      expect(await written()).toEqual(['kw:', 'kw:$seen']);
    }
    expect(target.size()).toBe(2);
  });
});

describe('idempotent with a keyword change (hard rule 1)', () => {
  it('with a lost cursor store, the full re-list patches once and copies nothing twice', async () => {
    const source = seeded({ id: 'a' }, { id: 'b', keywords: ['$seen'] });
    const [target, ledger] = [new MemoryTarget(), new MemoryLedger()];
    await pass(source, target, ledger, new MemoryCursorStore());
    source.setKeywords('<a@dev.local>', 'INBOX', ['$flagged']);

    const lost = new MemoryCursorStore();
    const second = await pass(source, target, ledger, lost);
    expect(second.created).toBe(0);
    expect(target.size()).toBe(2);
    expect(target.keywordPatches.map((p) => [p.add, p.remove])).toEqual([[['$flagged'], []]]);

    const third = await pass(source, target, ledger, lost);
    expect(third.created).toBe(0);
    expect(target.keywordPatches).toHaveLength(1);
  });

  it('with a wiped ledger, every copy is found already there: adopted, nothing patched, nothing copied twice', async () => {
    const source = seeded({ id: 'a' }, { id: 'b' });
    const target = new MemoryTarget();
    await pass(source, target, new MemoryLedger(), new MemoryCursorStore());
    source.setKeywords('<a@dev.local>', 'INBOX', ['$seen']);

    const wiped = new MemoryLedger();
    const second = await pass(source, target, wiped, new MemoryCursorStore());
    expect(second.created).toBe(0);
    expect(second.adopted).toBe(2);
    expect(target.size()).toBe(2);
    expect(target.keywordPatches).toEqual([]);
  });
});

describe('a destination that cannot change a keyword', () => {
  it('leaves the copies and their records as they were, and says so once per pass', async () => {
    const source = seeded({ id: 'a' }, { id: 'b' });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(source, target, ledger, cursors);
    source.setKeywords('<a@dev.local>', 'INBOX', ['$seen']);
    source.setKeywords('<b@dev.local>', 'INBOX', ['$seen']);

    const plain: TargetWriter = {
      ensureMailbox: (folder) => target.ensureMailbox(folder),
      upsertEmail: (mailboxId, raw, keywords) => target.upsertEmail(mailboxId, raw, keywords),
      findByNaturalKey: (mailboxId, key) => target.findByNaturalKey(mailboxId, key),
    };
    setLogLevel('warn');
    const warn = vi.spyOn(log, 'warn');
    const second = await pass(source, plain, ledger, cursors);
    const said = warn.mock.calls.filter((c) => String(c[0]).includes('cannot change a message'));
    expect(said).toHaveLength(1);
    expect(second.keywordsLeft).toBe(2);
    expect((await rowOf(ledger, 'a'))?.sourceVersion).toBe('kw:');

    // Still owed: a destination that can, on the next pass, gets the change.
    await pass(source, target, ledger, cursors);
    expect(target.keywordPatches.map((p) => p.add)).toEqual([['$seen'], ['$seen']]);
  });

  it('leaves a copy whose patch was refused, and tries again on the next pass', async () => {
    const source = seeded({ id: 'a' });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(source, target, ledger, cursors);
    source.setKeywords('<a@dev.local>', 'INBOX', ['$flagged']);
    const second = await pass(source, refusing(target), ledger, cursors);
    expect(second.keywordsLeft).toBe(1);
    expect((await rowOf(ledger, 'a'))?.sourceVersion).toBe('kw:');
    await pass(source, target, ledger, cursors);
    expect(target.keywordsOf('<a@dev.local>')).toEqual(['$flagged']);
  });
});

describe('0170’s window (0171 §5.4)', () => {
  it('compares the known messages its window holds, and nothing it set aside', async () => {
    const since = new Date('2026-09-01T00:00:00Z');
    const source = seeded(
      { id: 'old', receivedAt: '2026-01-15T10:00:00Z' },
      { id: 'new', receivedAt: '2026-10-15T10:00:00Z' },
    );
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    const window = { since, only: true };
    expect((await pass(source, target, ledger, cursors, { window })).created).toBe(1);

    source.setKeywords('<old@dev.local>', 'INBOX', ['$seen']);
    source.setKeywords('<new@dev.local>', 'INBOX', ['$seen']);
    const asked: string[] = [];
    const watched = withListing(source, (listed) => {
      for (const item of listed.keywordChanges ?? []) asked.push(item.messageId);
      return listed;
    });
    await pass(watched, target, ledger, cursors, { window });

    expect(asked, 'the fixture listed both as known, so the window had something to set aside').toEqual([
      '<old@dev.local>',
      '<new@dev.local>',
    ]);
    expect(target.keywordPatches.map((p) => p.add)).toEqual([['$seen']]);
    expect(target.keywordsOf('<new@dev.local>')).toEqual(['$seen']);
    expect(await rowOf(ledger, 'old')).toBeUndefined();
    expect(target.size()).toBe(1);
  });
});

describe('the keyword cursor (0171 §5.3)', () => {
  it('is kept under its own key, given back to the next listing, and never in the content cursor’s place', async () => {
    const source = seeded({ id: 'a' });
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    const given: Array<SyncCursor | undefined> = [];
    const condstore = withListing(
      source,
      (listed) => ({ ...listed, nextKeywordCursor: { value: 'kw:42:1001' } }),
      (options) => given.push(options?.keywordCursor),
    );
    await pass(condstore, target, ledger, cursors);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1001' });
    expect((await cursors.get(TENANT, MAPPING, 'INBOX'))?.value).toBe('1');

    await pass(condstore, target, ledger, cursors);
    expect(given).toEqual([undefined, { value: 'kw:42:1001' }]);
  });

  it('is held where a patch was refused, so the next pass is listed the change again and tries it', async () => {
    const source = seeded({ id: 'a' });
    const { connector, setKeywords, given } = withCondstore(source);
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(connector, target, ledger, cursors);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1000' });

    setKeywords('a', 'INBOX', ['$flagged']);
    const second = await pass(connector, refusing(target), ledger, cursors);
    expect(second.keywordsLeft).toBe(1);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1000' });

    // Asked from the held cursor, the source lists the change again, and a
    // destination that takes it gets it; only then does the cursor move.
    const third = await pass(connector, target, ledger, cursors);
    expect(given).toEqual([undefined, 'kw:42:1000', 'kw:42:1000']);
    expect(third.keywordsUpdated).toBe(1);
    expect(target.keywordsOf('<a@dev.local>')).toEqual(['$flagged']);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1001' });
  });

  it('moves on past a copy that is not where it was put any more: that is asked once for each change (0092 T29)', async () => {
    const source = seeded({ id: 'a' }, { id: 'b' });
    const { connector, setKeywords, given } = withCondstore(source);
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(connector, target, ledger, cursors);
    // Its owner files one of the two elsewhere in the new account, and then reads both in the old one.
    target.takeOut('<a@dev.local>');
    setKeywords('a', 'INBOX', ['$seen']);
    setKeywords('b', 'INBOX', ['$seen']);

    setLogLevel('info');
    const info = vi.spyOn(log, 'info');
    const second = await pass(connector, target, ledger, cursors);
    expect(second).toMatchObject({ keywordsUpdated: 1, keywordsLeft: 1, created: 0 });
    expect(info.mock.calls.map(([line]) => String(line)).filter((line) => line.includes('not where'))).toEqual([
      expect.stringContaining('1 copy is not where this product put it any more'),
    ]);
    expect((await rowOf(ledger, 'a'))?.sourceVersion).toBe('kw:$seen');
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1002' });

    // No pass after it asks again, from a server that lists every flag each time neither.
    target.keywordsAsked.length = 0;
    const third = await pass(connector, target, ledger, cursors);
    const fourth = await pass(source, target, ledger, cursors);
    for (const quiet of [third, fourth]) {
      expect(quiet.keywordsLeft).toBeUndefined();
      expect(quiet.keywordsUpdated).toBeUndefined();
    }
    expect(target.keywordsAsked).toEqual([]);
    expect(given.slice(-1)).toEqual(['kw:42:1002']);
    expect(target.size(), 'and it is not made again').toBe(1);

    // The next change is a question of its own.
    setKeywords('a', 'INBOX', ['$seen', '$flagged']);
    expect((await pass(connector, target, ledger, cursors)).keywordsLeft).toBe(1);
    expect((await pass(connector, target, ledger, cursors)).keywordsLeft).toBeUndefined();
  });

  it('is held only in the collection where a patch was refused', async () => {
    const source = seeded({ id: 'a' });
    source.add({
      folderPath: 'Archive',
      messageId: '<b@dev.local>',
      rfc822: 'Message-ID: <b@dev.local>\r\nSubject: b\r\n\r\nbody',
    });
    const { connector, setKeywords } = withCondstore(source);
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(connector, target, ledger, cursors);

    // Listed first, INBOX's refusal holds INBOX's cursor and not Archive's.
    setKeywords('a', 'INBOX', ['$flagged']);
    await pass(connector, refusing(target), ledger, cursors);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1000' });
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('Archive'))).toEqual({ value: 'kw:42:1001' });
  });

  it('is held as well where the refused patch was on a known message listed again as an item', async () => {
    const source = seeded({ id: 'a' });
    const { connector, setKeywords } = withCondstore(source);
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(connector, target, ledger, cursors);

    setKeywords('a', 'INBOX', ['$flagged']);
    // The content cursor lost (ADR-0020): the message is listed whole again,
    // and its change is compared on the way, before the known messages.
    await cursors.set(TENANT, MAPPING, 'INBOX', { value: '0' });
    const second = await pass(connector, refusing(target), ledger, cursors);
    expect(second.keywordsLeft).toBe(1);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1000' });
  });

  it('is a 90-day window’s own, so a later pass of everything starts from the cursor it kept itself', async () => {
    const source = seeded(
      { id: 'old', receivedAt: '2026-01-15T10:00:00Z' },
      { id: 'new', receivedAt: '2026-10-15T10:00:00Z' },
    );
    const { connector, setKeywords, given } = withCondstore(source);
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    expect((await pass(connector, target, ledger, cursors)).created).toBe(2);

    // Then only the last 90 days: a change older than the window is not its
    // pass's to compare, and the cursor that pass keeps says nothing of it.
    setKeywords('old', 'INBOX', ['$seen']);
    const window = { since: new Date('2026-09-01T00:00:00Z'), only: true };
    await pass(connector, target, ledger, cursors, { window });
    expect(target.keywordPatches).toEqual([]);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey(windowCursorKey('INBOX')))).toEqual({
      value: 'kw:42:1001',
    });

    // Everything again: asked from its own cursor, the change is still ahead.
    await pass(connector, target, ledger, cursors);
    expect(given).toEqual([undefined, undefined, 'kw:42:1000']);
    expect(target.keywordsOf('<old@dev.local>')).toEqual(['$seen']);
  });

  it('kept by a window-only pass is not given to a later pass of everything, which starts with none', async () => {
    const source = seeded({ id: 'new', receivedAt: '2026-10-15T10:00:00Z' });
    const { connector, given } = withCondstore(source);
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    const window = { since: new Date('2026-09-01T00:00:00Z'), only: true };
    await pass(connector, target, ledger, cursors, { window });
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey(windowCursorKey('INBOX')))).toEqual({
      value: 'kw:42:1000',
    });
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toBeUndefined();

    // Broadened to everything: that pass is given no keyword cursor, and keeps its own.
    await pass(connector, target, ledger, cursors);
    expect(given).toEqual([undefined, undefined]);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1000' });
  });
});

describe('keeping flags in step never fails a pass (the review of 2026-12-06)', () => {
  it('a record that fails leaves that copy as it is, holds the keyword cursor, and the pass goes on copying', async () => {
    const source = seeded({ id: 'a' }, { id: 'b' }, { id: 'c' });
    const { connector, setKeywords } = withCondstore(source);
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(connector, target, ledger, cursors);
    for (const id of ['a', 'b', 'c']) setKeywords(id, 'INBOX', ['$seen']);
    source.add({ folderPath: 'INBOX', messageId: '<d@dev.local>', rfc822: 'Message-ID: <d@dev.local>\r\nSubject: d\r\n\r\nbody' });

    // The ledger's write of what was last written fails once, on its second
    // call: before the fix it ended the pass, and the job's retry the same way.
    const warn = vi.spyOn(log, 'warn');
    const second = await pass(connector, target, failingRecordOn(ledger, 2), cursors);
    expect(second.created).toBe(1);
    expect(second.keywordsUpdated).toBe(2);
    expect(second.keywordsLeft).toBe(1);
    expect(warn.mock.calls.filter(([m]) => String(m).includes('reading or recording them failed'))).toHaveLength(1);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1000' });

    // From the held cursor the next pass compares all three again, patches the
    // one left (no change where the patch had landed) and records it.
    const third = await pass(connector, target, ledger, cursors);
    expect(third.created).toBe(0);
    expect(third.keywordsLeft).toBeUndefined();
    for (const id of ['a', 'b', 'c']) {
      expect((await rowOf(ledger, id))?.sourceVersion).toBe('kw:$seen');
      expect(target.keywordsOf(`<${id}@dev.local>`)).toEqual(['$seen']);
    }
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1003' });
  });

  it('a ledger that cannot read a known message leaves it, holds the keyword cursor, and the pass goes on copying', async () => {
    const source = seeded({ id: 'a' });
    const { connector, setKeywords } = withCondstore(source);
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(connector, target, ledger, cursors);
    setKeywords('a', 'INBOX', ['$flagged']);
    source.add({ folderPath: 'INBOX', messageId: '<d@dev.local>', rfc822: 'Message-ID: <d@dev.local>\r\nSubject: d\r\n\r\nbody' });

    const second = await pass(connector, target, unreadableRow(ledger, 'a'), cursors);
    expect(second.created).toBe(1);
    expect(second.keywordsLeft).toBe(1);
    expect(target.keywordsOf('<a@dev.local>')).toEqual([]);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1000' });

    const third = await pass(connector, target, ledger, cursors);
    expect(third.keywordsUpdated).toBe(1);
    expect(target.keywordsOf('<a@dev.local>')).toEqual(['$flagged']);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toEqual({ value: 'kw:42:1001' });
  });

  it('a keyword cursor the store cannot keep costs only a compare: the copies and the content cursor are kept', async () => {
    const source = seeded({ id: 'a' });
    const { connector } = withCondstore(source);
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    const first = await pass(connector, target, ledger, keywordCursorsFailing(cursors, 'keep'));
    expect(first.created).toBe(1);
    expect(await cursors.get(TENANT, MAPPING, keywordCursorKey('INBOX'))).toBeUndefined();
    expect((await cursors.get(TENANT, MAPPING, 'INBOX'))?.value).toBe('1');
  });

  it('a keyword cursor the store cannot read is a pass that compares every known message', async () => {
    const source = seeded({ id: 'a' });
    const { connector, setKeywords, given } = withCondstore(source);
    const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
    await pass(connector, target, ledger, cursors);
    setKeywords('a', 'INBOX', ['$seen']);

    const second = await pass(connector, target, ledger, keywordCursorsFailing(cursors, 'read'));
    expect(given).toEqual([undefined, undefined]);
    expect(second.keywordsUpdated).toBe(1);
    expect(target.keywordsOf('<a@dev.local>')).toEqual(['$seen']);
  });
});

/** The source, with each listed item (new or known) changed by `change`. */
function withItems(source: MemorySource, change: (item: MailItem) => MailItem): SourceConnector {
  return withListing(source, (listed) => ({
    ...listed,
    items: listed.items.map(change),
    ...(listed.keywordChanges ? { keywordChanges: listed.keywordChanges.map(change) } : {}),
  }));
}

type Listing = Awaited<ReturnType<SourceConnector['listSince']>>;

/** The source, with its listing changed by `change`, and the options it was asked with seen by `asked`. */
function withListing(
  source: MemorySource,
  change: (listed: Listing) => Listing,
  asked?: (options: ListOptions | undefined) => void,
): SourceConnector {
  return {
    listFolders: () => source.listFolders(),
    listSince: async (folder, cursor, options) => {
      asked?.(options);
      return change(await source.listSince(folder, cursor));
    },
    fetch: (item) => source.fetch(item),
  };
}

/** The row as one written before collections were recorded, and before 0171. */
function writtenBeforeCollections(ledger: MemoryLedger, id: string): void {
  const rows = (ledger as unknown as { rows: Map<string, LedgerRecord> }).rows;
  const hash = naturalKeyHash(`<${id}@dev.local>`);
  for (const [k, row] of rows) {
    if (row.naturalKeyHash !== hash) continue;
    const { sourceVersion: _recorded, ...rest } = row;
    rows.set(k, { ...rest, collection: '' });
  }
}

/** The target, refusing every keyword patch. */
function refusing(target: MemoryTarget): MemoryTarget {
  return Object.assign(Object.create(target) as MemoryTarget, {
    updateKeywords: () => Promise.reject(new Error('refused')),
  });
}

/**
 * The source with CONDSTORE, answering as the IMAP source does with it: each
 * change raises the MODSEQ, a listing given a keyword cursor lists only the
 * known messages changed after it, and every listing hands back the highest
 * MODSEQ as the next keyword cursor. `given` is the keyword cursor each
 * listing was asked with.
 */
function withCondstore(source: MemorySource) {
  let highest = 1000;
  const changedAt = new Map<string, number>();
  const given: Array<string | undefined> = [];
  const connector: SourceConnector = {
    listFolders: () => source.listFolders(),
    listSince: async (folder, cursor, options) => {
      given.push(options?.keywordCursor?.value);
      const { keywordChanges, ...listed } = await source.listSince(folder, cursor);
      const since = options?.keywordCursor ? Number(options.keywordCursor.value.split(':')[2]) : undefined;
      const changed = (keywordChanges ?? []).filter(
        (item) => since === undefined || (changedAt.get(item.messageId) ?? 0) > since,
      );
      return {
        ...listed,
        ...(changed.length > 0 ? { keywordChanges: changed } : {}),
        nextKeywordCursor: { value: `kw:42:${highest}` },
      };
    },
    fetch: (item) => source.fetch(item),
  };
  const setKeywords = (id: string, folderPath: string, keywords: MailKeyword[]): void => {
    highest += 1;
    changedAt.set(`<${id}@dev.local>`, highest);
    expect(source.setKeywords(`<${id}@dev.local>`, folderPath, keywords)).toBe(true);
  };
  return { connector, setKeywords, given };
}

/** The ledger, whose write of the keywords last written fails on its `nth` call. */
function failingRecordOn(ledger: MemoryLedger, nth: number): MemoryLedger {
  let calls = 0;
  return Object.assign(Object.create(ledger) as MemoryLedger, {
    recordSourceVersion: (...args: Parameters<MemoryLedger['recordSourceVersion']>) => {
      calls += 1;
      return calls === nth
        ? Promise.reject(new Error('the ledger could not be written'))
        : ledger.recordSourceVersion(...args);
    },
  });
}

/** The ledger, which cannot read the row of the message `id`, alone or in a batch. */
function unreadableRow(ledger: MemoryLedger, id: string): MemoryLedger {
  const hash = naturalKeyHash(`<${id}@dev.local>`);
  const unread = () => Promise.reject(new Error('the ledger could not be read'));
  return Object.assign(Object.create(ledger) as MemoryLedger, {
    find: (...args: Parameters<MemoryLedger['find']>) => (args[3] === hash ? unread() : ledger.find(...args)),
    findMany: (...args: Parameters<MemoryLedger['findMany']>) =>
      args[3].includes(hash) ? unread() : ledger.findMany(...args),
  });
}

/** The cursor store, which cannot keep, or cannot read, a keyword cursor; any other it can. */
function keywordCursorsFailing(cursors: MemoryCursorStore, how: 'keep' | 'read'): MemoryCursorStore {
  const isKeywordCursor = (key: string) => key.startsWith(keywordCursorKey(''));
  return Object.assign(
    Object.create(cursors) as MemoryCursorStore,
    how === 'keep'
      ? {
          set: (...args: Parameters<MemoryCursorStore['set']>) =>
            isKeywordCursor(args[2]) ? Promise.reject(new Error('the cursor could not be kept')) : cursors.set(...args),
        }
      : {
          get: (...args: Parameters<MemoryCursorStore['get']>) =>
            isKeywordCursor(args[2]) ? Promise.reject(new Error('the cursor could not be read')) : cursors.get(...args),
        },
  );
}
