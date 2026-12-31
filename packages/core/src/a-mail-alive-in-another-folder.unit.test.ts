// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL ALIVE IN ANOTHER FOLDER IS NEVER OFFERED AS DELETED (2026-12-23).
 *
 * One mail can be in two folders at once: sent to yourself, it is in *Sent* and
 * in *Inbox*. Until 2026-12-31 it was copied once, and the second folder was
 * written on its row as a move. Since then each folder gets a copy, with a row
 * of its own (`a-mail-in-two-folders`), and what is held here is for the rows
 * from before (`asAnEarlierVersion`), and for a mail that did move.
 *
 * Put the *Inbox* one in the bin, and the bin alone was believed: the
 * mail was offered on *Deleted on the old system*, and *Delete all of these
 * here too* removed the only copy, which no later pass makes again. A removal
 * the source reports has refused such a row since workplan 0164 T2; the bin did
 * not. And the claim stood, because a pass with a cursor is handed only what
 * is new, so none ever said that the mail was still there.
 *
 * What holds now, for every data type that can say "in the bin":
 *
 *  - a row with a second place on record gets no claim, from the bin or from a
 *    reported removal, and one made before is on no queue, is refused by every
 *    press, and is taken back by the next pass;
 *  - a change to the mail where it was copied does not forget the second place;
 *  - a listing that sees a mail alive says so, handed over or not, and that
 *    takes a claim back too;
 *  - a file renamed on the old system, whose new name has no copy here yet, is
 *    not read as deleted either.
 *
 * Driven through the real mail pass over two kinds of mailbox: IMAP's, whose
 * listing sees the whole folder, and one that lists only what changed, as
 * Microsoft Graph's delta does.
 */

import { describe, it, expect, vi } from 'vitest';
import {
  applyEachInTurn,
  asMappingId,
  asTenantId,
  fileNaturalKeyHash,
  naturalKeyHash,
  type FileFolder,
  type MailFolder,
  type MailItem,
  type RawFileItem,
  type RawMessage,
  type RemovalResult,
  type SourceConnector,
  type SyncCursor,
  type UpsertResult,
} from '@openmig/shared';
import { applyDeletion, autoApplyRelocations, evaluateApplyDeletion } from './apply-deletion.ts';
import { runFileSync } from './dav-sync.ts';
import { runDomainSync } from './domain-sync.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource, MemoryTarget } from './__testing__/memory.ts';

const TENANT = asTenantId('b1200000-e29b-41d4-a716-4466554412aa');
const MAPPING = asMappingId('b1200000-e29b-41d4-a716-4466554412bb');

const M = '<to-myself@example.org>';
const KEY = naturalKeyHash(M);

/** A target that can remove, and says what it was asked to. */
function removingTarget() {
  const target = new MemoryTarget();
  const removeItem = vi.fn(async (): Promise<RemovalResult> => ({ kind: 'deleted' }));
  return { target, removeItem, writer: Object.assign(target, { removeItem }) };
}

/** One migration's ledger, cursors and target, and its passes. */
function migration(source: SourceConnector) {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const { target, removeItem, writer } = removingTarget();
  const pass = (options: { fromTheStart?: boolean } = {}) =>
    runShadowPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      source,
      target,
      ledger,
      ...(options.fromTheStart ? {} : { cursors }),
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
    });
  const press = {
    tenantId: TENANT,
    mappingId: MAPPING,
    domain: 'email' as const,
    ledger,
    target: writer,
    stillTheAuthority: async () => true,
  };
  return {
    ledger,
    target,
    removeItem,
    pass,
    press,
    row: () => ledger.find(TENANT, MAPPING, 'email', KEY),
    offered: () => ledger.listDeletions(TENANT, MAPPING, 'email'),
  };
}

/** The next passes as a version before 2026-12-31 ran them: one row for an item, wherever it lies. Undone by what it gives back. */
function asAnEarlierVersion(ledger: MemoryLedger): () => void {
  const placesOf = ledger.placesOf.bind(ledger);
  Object.assign(ledger, { placesOf: undefined });
  return () => void Object.assign(ledger, { placesOf });
}

const text = (id: string) => `Message-ID: ${id}\r\nSubject: x\r\n\r\nbody`;

/** An IMAP mailbox: *Inbox*, *Sent* and the bin, with M in the folders named. */
function imap(...folders: string[]) {
  const source = new MemorySource();
  source.add({ folderPath: 'INBOX', messageId: '<other@example.org>', rfc822: text('<other@example.org>') });
  for (const folderPath of folders) source.add({ folderPath, messageId: M, rfc822: text(M) });
  source.add({ folderPath: 'Trash', specialUse: 'trash', messageId: '<old@example.org>', rfc822: text('<old@example.org>') });
  return source;
}

/**
 * A mailbox that lists only what changed since the cursor, and reports what
 * left a folder, by id, as Microsoft Graph's delta does. A message moved gets a
 * new id where it goes.
 */
class DeltaMailbox implements SourceConnector {
  private seq = 0;
  private readonly folders = new Map<string, MailFolder>();
  private readonly held = new Map<string, Array<{ id: string; messageId: string; seq: number }>>();
  private readonly gone = new Map<string, Array<{ id: string; seq: number }>>();

  constructor(...paths: string[]) {
    for (const path of paths) {
      this.folders.set(path, { path, specialUse: path === 'Trash' ? 'trash' : path === 'INBOX' ? 'inbox' : 'normal' });
      this.held.set(path, []);
      this.gone.set(path, []);
    }
  }
  put(folder: string, messageId: string): void {
    this.seq += 1;
    this.held.get(folder)!.push({ id: `id-${this.seq}`, messageId, seq: this.seq });
  }
  move(messageId: string, from: string, to: string): void {
    const at = this.held.get(from)!.findIndex((m) => m.messageId === messageId);
    const [left] = this.held.get(from)!.splice(at, 1);
    this.seq += 1;
    this.gone.get(from)!.push({ id: left!.id, seq: this.seq });
    this.put(to, messageId);
  }
  /** Read, flagged, categorised: the same message, listed again. */
  touch(messageId: string, folder: string): void {
    this.seq += 1;
    this.held.get(folder)!.find((m) => m.messageId === messageId)!.seq = this.seq;
  }
  async listFolders() {
    return [...this.folders.values()];
  }
  async listSince(folder: MailFolder, cursor?: SyncCursor) {
    const since = cursor ? Number(cursor.value) : 0;
    const items: MailItem[] = this.held
      .get(folder.path)!
      .filter((m) => m.seq > since)
      .map((m) => ({ messageId: m.messageId, folder, keywords: [], receivedAt: '2026-12-01T00:00:00Z', sourceRef: m.id }));
    const removed = this.gone.get(folder.path)!.filter((g) => g.seq > since && cursor !== undefined).map((g) => g.id);
    return { items, nextCursor: { value: String(this.seq) }, ...(removed.length > 0 ? { removed } : {}) };
  }
  async fetch(item: MailItem): Promise<RawMessage> {
    return { item, rfc822: new TextEncoder().encode(text(item.messageId)) };
  }
}

describe('a mail in Inbox and in Sent, copied once, whose Inbox one is put in the bin', () => {
  it('is not offered as deleted, and a full rescan has nothing to put back', async () => {
    const source = new DeltaMailbox('INBOX', 'Sent', 'Trash');
    source.put('INBOX', M);
    source.put('Sent', M);
    const m = migration(source);
    const since = asAnEarlierVersion(m.ledger);
    expect((await m.pass()).created, 'copied once').toBe(1);
    expect((await m.row())?.movedToCollection, 'and its second folder is on the row').toBe('Sent');
    since();

    source.move(M, 'INBOX', 'Trash');
    const second = await m.pass();
    expect(second.deletions).toBeUndefined();
    expect(await m.offered()).toEqual([]);
    expect((await m.row())?.deletionTrashedAt).toBeUndefined();

    const rescan = await m.pass({ fromTheStart: true });
    expect(rescan).toMatchObject({ created: 0 });
    expect(rescan.reappearedAfterRemoval).toBeUndefined();
    expect(m.removeItem).not.toHaveBeenCalled();
  });

  it('is not offered after the Inbox one changed first: the second folder is not forgotten', async () => {
    const source = new DeltaMailbox('INBOX', 'Sent', 'Trash');
    source.put('INBOX', M);
    source.put('Sent', M);
    const m = migration(source);
    const since = asAnEarlierVersion(m.ledger);
    await m.pass();
    since();

    // Read in *Inbox*: that folder lists it again, *Sent* lists nothing.
    source.touch(M, 'INBOX');
    await m.pass();
    source.move(M, 'INBOX', 'Trash');
    expect((await m.pass()).deletions).toBeUndefined();
    expect(await m.offered()).toEqual([]);
  });

  it('still forgets a move the owner undid', async () => {
    const source = new DeltaMailbox('INBOX', 'Sent', 'Trash');
    source.put('INBOX', M);
    const m = migration(source);
    await m.pass();
    source.move(M, 'INBOX', 'Sent');
    await m.pass();
    expect((await m.row())?.movedToCollection).toBe('Sent');

    source.move(M, 'Sent', 'INBOX');
    await m.pass();
    expect((await m.row())?.movedToCollection, 'back where it was copied from').toBeUndefined();

    // So binning it now is a deletion like any other.
    source.move(M, 'INBOX', 'Trash');
    expect((await m.pass()).deletions).toEqual([expect.objectContaining({ naturalKeyHash: KEY })]);
  });
});

describe('the safe directions, where nothing is claimed', () => {
  it('a mail moved from Inbox to Sent and then binned from Sent keeps its copy', async () => {
    const source = new DeltaMailbox('INBOX', 'Sent', 'Trash');
    source.put('INBOX', M);
    const m = migration(source);
    await m.pass();
    source.move(M, 'INBOX', 'Sent');
    await m.pass();
    source.move(M, 'Sent', 'Trash');
    expect((await m.pass()).deletions).toBeUndefined();
    expect(await m.offered()).toEqual([]);
    expect(m.target.size(), 'its copy stays where it was copied').toBe(1);
  });

  it('the same mail binned in both folders keeps its copy', async () => {
    const source = new DeltaMailbox('INBOX', 'Sent', 'Trash');
    source.put('INBOX', M);
    source.put('Sent', M);
    const m = migration(source);
    const since = asAnEarlierVersion(m.ledger);
    await m.pass();
    since();
    source.move(M, 'INBOX', 'Trash');
    source.move(M, 'Sent', 'Trash');
    expect((await m.pass()).deletions).toBeUndefined();
    expect(await m.offered()).toEqual([]);
    expect(m.target.size()).toBe(1);
  });

  it('a mail that was only ever in one folder is still offered once it is binned', async () => {
    const source = new DeltaMailbox('INBOX', 'Sent', 'Trash');
    source.put('INBOX', M);
    const m = migration(source);
    await m.pass();
    source.move(M, 'INBOX', 'Trash');
    expect((await m.pass()).deletions).toEqual([
      expect.objectContaining({ naturalKeyHash: KEY, evidence: expect.stringMatching(/^(reported|trashed)$/) }),
    ]);
  });
});

/** The row as an earlier version left it: the second folder known, and claimed from the bin all the same. */
async function withAnOldClaim(how: 'trashed' | 'reported' = 'trashed') {
  const source = new DeltaMailbox('INBOX', 'Sent', 'Trash');
  source.put('INBOX', M);
  source.put('Sent', M);
  const m = migration(source);
  const since = asAnEarlierVersion(m.ledger);
  await m.pass();
  source.move(M, 'INBOX', 'Trash');
  await m.pass();
  since();
  if (how === 'trashed') await m.ledger.recordTrashedDeletion(TENANT, MAPPING, 'email', KEY);
  else await m.ledger.recordReportedDeletion(TENANT, MAPPING, 'email', KEY);
  return m;
}

describe('a claim made before, on a mail that is alive in another folder', () => {
  for (const how of ['trashed', 'reported'] as const) {
    it(`is refused by every press, and nothing is removed (${how})`, async () => {
      const m = await withAnOldClaim(how);

      expect(await evaluateApplyDeletion(m.press, KEY)).toMatchObject({ ok: false, code: 'not_confirmed' });
      expect(await applyDeletion(m.press, KEY)).toMatchObject({ ok: false, code: 'not_confirmed' });
      // *Delete all of these here too*, from a page read before.
      const all = await applyEachInTurn([{ naturalKeyHash: KEY, domain: 'email' }], (item) =>
        applyDeletion({ ...m.press, domain: item.domain }, item.naturalKeyHash),
      );
      expect(all).toEqual([
        expect.objectContaining({ answered: expect.objectContaining({ ok: false, code: 'not_confirmed' }) }),
      ]);
      // And the one removal nobody presses: it takes only a file's old name.
      const unattended = await autoApplyRelocations(
        { ...m.press, autoApplyRelocations: true },
        new Date(Date.now() + 60_000).toISOString(),
      );
      expect(unattended).toMatchObject({ considered: 0, applied: [] });

      expect(m.removeItem).not.toHaveBeenCalled();
      expect((await m.row())?.status).toBe('copied');
    });

    it(`is on no queue, and the next pass takes it back (${how})`, async () => {
      const m = await withAnOldClaim(how);
      expect(await m.offered(), 'not offered, whether or not a pass runs again').toEqual([]);

      // Nothing changed: no folder hands the mail over, and the bin was read.
      await m.pass();
      const row = await m.row();
      expect(row?.deletionTrashedAt).toBeUndefined();
      expect(row?.deletionReportedAt).toBeUndefined();
      expect(row?.movedToCollection, 'the second folder stays on record').toBe('Sent');
    });
  }

  it('leaves a claim that stands as it was', async () => {
    const source = new DeltaMailbox('INBOX', 'Sent', 'Trash');
    source.put('INBOX', M);
    const m = migration(source);
    await m.pass();
    source.move(M, 'INBOX', 'Trash');
    await m.pass();
    const claimed = await m.offered();
    expect(claimed).toHaveLength(1);
    await m.pass();
    expect(await m.offered()).toEqual(claimed);
    expect(await applyDeletion(m.press, KEY)).toMatchObject({ ok: true });
  });
});

describe('a listing that sees the whole folder, and hands over only what is new', () => {
  it('no claim for a mail still in Inbox, when only a copy of it was binned', async () => {
    const source = imap('INBOX');
    const m = migration(source);
    await m.pass();

    // Copied to a folder and that copy binned, between two passes.
    source.add({ folderPath: 'Trash', specialUse: 'trash', messageId: M, rfc822: text(M) });
    const second = await m.pass();
    expect(second.scanned, 'nothing new was handed over').toBe(0);
    expect(second.deletions).toBeUndefined();
    expect(await m.offered()).toEqual([]);
  });

  it('takes back a claim made before, on the next pass', async () => {
    const source = imap('INBOX');
    const m = migration(source);
    await m.pass();
    await m.ledger.recordTrashedDeletion(TENANT, MAPPING, 'email', KEY);
    expect(await m.offered(), 'the bin alone was believed').toHaveLength(1);

    await m.pass();
    expect(await m.offered()).toEqual([]);
  });

  it('reads a mail flagged as deleted, and not yet expunged, as deleted', async () => {
    const source = imap('INBOX');
    const m = migration(source);
    await m.pass();
    expect(source.flagDeleted(M, 'INBOX')).toBe(true);
    source.add({ folderPath: 'Trash', specialUse: 'trash', messageId: M, rfc822: text(M) });
    expect((await m.pass()).deletions).toEqual([
      expect.objectContaining({ naturalKeyHash: KEY, evidence: 'trashed' }),
    ]);
  });
});

describe('the other data types', () => {
  it('an event reported removed from one calendar and alive in another is not offered', async () => {
    // The same event in two calendars. It is edited in the first, which then
    // lists it again, and later deleted there.
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    let team: { items: Array<{ uid: string; href: string; v: string }>; removed: string[] } = { items: [], removed: [] };
    let shared: typeof team = { items: [], removed: [] };
    const run = () =>
      runDomainSync<unknown, unknown, { uid: string; href: string; v: string }, { path: string }>({
        tenantId: TENANT,
        mappingId: MAPPING,
        domain: 'calendar',
        source: {},
        target: {},
        ledger,
        cursors,
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
        listFolders: async () => [{ path: 'team' }, { path: 'shared' }],
        listSince: async (folder) => {
          const listed = folder.path === 'team' ? team : shared;
          return { items: listed.items, nextCursor: { value: 'x' }, removed: listed.removed };
        },
        fetchRaw: async (o) => ({ raw: o.v, sizeBytes: 1 }),
        upsert: async (): Promise<UpsertResult> => ({ targetId: 't', created: true }),
        naturalKey: (o) => o.uid,
        sourceVersion: (o) => o.v,
        sourceRef: (o) => o.href,
        contentHash: (raw) => `h:${raw as string}`,
        ensureCollection: async (folder) => folder.path,
      });
    team = { items: [{ uid: 'e1', href: '/team/e1.ics', v: '1' }], removed: [] };
    shared = { items: [{ uid: 'e1', href: '/shared/e1.ics', v: '1' }], removed: [] };
    await run();
    expect((await ledger.find(TENANT, MAPPING, 'calendar', 'e1'))?.movedToCollection).toBe('shared');

    team = { items: [{ uid: 'e1', href: '/team/e1.ics', v: '2' }], removed: [] };
    shared = { items: [], removed: [] };
    await run();
    team = { items: [], removed: ['/team/e1.ics'] };
    expect((await run()).deletions).toEqual([]);
    expect(await ledger.listDeletions(TENANT, MAPPING, 'calendar')).toEqual([]);
  });

  it('an item a selection set aside is alive, and takes a claim back', async () => {
    const ledger = new MemoryLedger();
    const listed = { items: ['c1'], unmarked: [] as string[] };
    const run = () =>
      runDomainSync<unknown, unknown, string, { path: string }>({
        tenantId: TENANT,
        mappingId: MAPPING,
        domain: 'contact',
        source: {},
        target: {},
        ledger,
        cursors: new MemoryCursorStore(),
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
        markedOnly: true,
        listFolders: async () => [{ path: 'book' }],
        listSince: async () => ({ ...listed, nextCursor: { value: 'x' } }),
        fetchRaw: async (o) => ({ raw: o, sizeBytes: 1 }),
        upsert: async (): Promise<UpsertResult> => ({ targetId: 't', created: true }),
        naturalKey: (o) => o,
        contentHash: (raw) => `h:${raw as string}`,
        ensureCollection: async (folder) => folder.path,
      });
    await run();
    await ledger.recordReportedDeletion(TENANT, MAPPING, 'contact', 'c1');
    listed.items = [];
    listed.unmarked = ['c1'];
    await run();
    expect(await ledger.listDeletions(TENANT, MAPPING, 'contact')).toEqual([]);
  });

  /** A Dropbox-like drive: whole listing each pass, and the old name of a rename in its bin. */
  function drive() {
    const files = new Map<string, string>();
    const bin = new Set<string>();
    let refused: string | undefined;
    const ledger = new MemoryLedger();
    const removed: string[] = [];
    const target = {
      ensureDirectory: async (folder: FileFolder) => `d/${folder.path}`,
      upsertFile: async (_parent: string, raw: RawFileItem): Promise<UpsertResult> => {
        if (raw.item.path === refused) throw new Error('507 Insufficient Storage');
        return { targetId: raw.item.path, created: true };
      },
      findFileByNaturalKey: async () => undefined,
      removeItem: async (id: string): Promise<RemovalResult> => {
        removed.push(id);
        return { kind: 'deleted' };
      },
    };
    const deps = {
      tenantId: TENANT,
      mappingId: MAPPING,
      source: {
        listFolders: async () => [{ path: '' }],
        listSince: async () => ({
          items: [...files].map(([path, id]) => ({
            item: { path, isDirectory: false, size: 4, modifiedAt: '2026-12-01T00:00:00Z', sourceRef: id, contentHash: id, etag: id },
          })),
          nextCursor: { value: 'whole' },
        }),
        listKeys: async () => [...files.keys()],
        listTrashedPaths: async () => ({ paths: [...bin], unnameable: 0 }),
        fetch: async (item: { path: string; sourceRef?: string }) => ({
          item: { ...item, isDirectory: false, size: 4, modifiedAt: '2026-12-01T00:00:00Z' },
          content: new TextEncoder().encode(files.get(item.path) ?? ''),
        }),
      },
      target,
      ledger,
      cursors: new MemoryCursorStore(),
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
    } as unknown as Parameters<typeof runFileSync>[0];
    return {
      files,
      bin,
      refuse: (path: string | undefined) => (refused = path),
      ledger,
      removed,
      run: () => runFileSync(deps),
      press: { tenantId: TENANT, mappingId: MAPPING, domain: 'file' as const, ledger, target, stillTheAuthority: async () => true },
    };
  }

  it('a renamed file whose new name could not be copied is not offered as deleted', async () => {
    const d = drive();
    d.files.set('report.pdf', 'id-1');
    await d.run();

    // Renamed on the old system: the old name reads as deleted there, and the
    // new name does not fit on the new system today.
    d.files.delete('report.pdf');
    d.files.set('summary.pdf', 'id-1');
    d.bin.add('report.pdf');
    d.refuse('summary.pdf');
    const old = fileNaturalKeyHash('report.pdf');
    const offeredAsDeleted = async () => (await d.ledger.find(TENANT, MAPPING, 'file', old))?.deletionTrashedAt;
    // Nothing this pass had to write fits, so it ends as that, and it learned the same on the way.
    await expect(d.run()).rejects.toThrow('the new account has no room left');
    expect(await d.ledger.listFailures(TENANT, MAPPING, 'file')).toHaveLength(1);
    expect(await offeredAsDeleted()).toBeUndefined();

    // A claim made before is taken back by such a pass too.
    await d.ledger.recordTrashedDeletion(TENANT, MAPPING, 'file', old);
    expect(await offeredAsDeleted()).toBeDefined();
    await expect(d.run()).rejects.toThrow('the new account has no room left');
    expect(await offeredAsDeleted()).toBeUndefined();
    expect(d.removed).toEqual([]);
  });

  it('a file really deleted is offered as before', async () => {
    const d = drive();
    d.files.set('report.pdf', 'id-1');
    await d.run();
    d.files.delete('report.pdf');
    d.bin.add('report.pdf');
    expect((await d.run()).deletions).toEqual([
      expect.objectContaining({ naturalKeyHash: fileNaturalKeyHash('report.pdf'), evidence: 'trashed' }),
    ]);
  });
});
