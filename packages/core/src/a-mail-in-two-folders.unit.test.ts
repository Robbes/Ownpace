// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A MAIL IN TWO FOLDERS ARRIVES IN BOTH (0092 T13, 2026-12-31).
 *
 * A mail server keeps a message once for every folder it lies in, and one somebody sent to
 * themselves lies in *Inbox* and in *Sent* under one Message-ID. It was copied into the first
 * folder. The second was put on record as where the message had moved to, so *Moved in the old
 * account* told a move nobody had made, and a mailbox with three of them stayed at 4 of 7.
 *
 * Driven through the real mail pass over two kinds of mailbox: IMAP's, whose listing sees the whole
 * folder, and one that lists only what changed and names what left, as Microsoft Graph's does.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  naturalKeyHash,
  placeKeyHash,
  type MailFolder,
  type MailItem,
  type MailKeyword,
  type RawMessage,
  type RemovalResult,
  type SourceConnector,
  type SyncCursor,
} from '@openmig/shared';
import { applyDeletion } from './apply-deletion.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource, MemoryTarget } from './__testing__/memory.ts';

const TENANT = asTenantId('00920013-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00920013-e29b-41d4-a716-446655440002');

const M = '<to-myself@example.org>';
const text = (id: string) => (id === '' ? 'Subject: x\r\nDate: Thu, 31 Dec 2026 09:00:00 +0100\r\n\r\nbody' : `Message-ID: ${id}\r\nSubject: x\r\n\r\nbody`);

/** What a person does in the old mailbox, whichever kind it is. */
interface OldMailbox extends SourceConnector {
  put(folder: string, messageId: string): void;
  move(messageId: string, from: string, to: string): unknown;
  read(messageId: string, folder: string): void;
}

/** IMAP: every listing sees the whole folder, and hands over what is new. */
class ImapMailbox extends MemorySource implements OldMailbox {
  constructor(...paths: string[]) {
    super();
    // A folder is there before its first mail, as on a server.
    for (const path of paths) {
      const seed = `<${path}@seed>`;
      this.add({ folderPath: path, messageId: seed, rfc822: text(seed), ...(path === 'Trash' ? { specialUse: 'trash' as const } : {}) });
      this.expunge(seed, path);
    }
  }
  put(folder: string, messageId: string): void {
    this.add({ folderPath: folder, messageId, rfc822: text(messageId), ...(folder === 'Trash' ? { specialUse: 'trash' as const } : {}) });
  }
  read(messageId: string, folder: string): void {
    expect(this.setKeywords(messageId, folder, ['$seen'])).toBe(true);
  }
}

/** Microsoft Graph: a listing from a cursor has what changed and what left, by id, and no more. */
class GraphMailbox implements OldMailbox {
  readonly namesWhatLeft = true as const;
  private seq = 0;
  private readonly folders = new Map<string, MailFolder>();
  private readonly held = new Map<string, Array<{ id: string; messageId: string; seq: number; keywords: MailKeyword[] }>>();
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
    this.held.get(folder)!.push({ id: `id-${this.seq}`, messageId, seq: this.seq, keywords: [] });
  }
  move(messageId: string, from: string, to: string): void {
    const at = this.held.get(from)!.findIndex((m) => m.messageId === messageId);
    const [left] = this.held.get(from)!.splice(at, 1);
    this.seq += 1;
    this.gone.get(from)!.push({ id: left!.id, seq: this.seq });
    this.put(to, messageId);
  }
  read(messageId: string, folder: string): void {
    this.seq += 1;
    const it = this.held.get(folder)!.find((m) => m.messageId === messageId)!;
    it.seq = this.seq;
    it.keywords = ['$seen'];
  }
  async listFolders() {
    return [...this.folders.values()];
  }
  async listSince(folder: MailFolder, cursor?: SyncCursor) {
    const since = cursor ? Number(cursor.value) : 0;
    const items: MailItem[] = this.held
      .get(folder.path)!
      .filter((m) => m.seq > since)
      .map((m) => ({ messageId: m.messageId, folder, keywords: m.keywords, receivedAt: '2026-12-01T00:00:00Z', sourceRef: m.id }));
    const removed = this.gone.get(folder.path)!.filter((g) => g.seq > since && cursor !== undefined).map((g) => g.id);
    return { items, nextCursor: { value: String(this.seq) }, ...(removed.length > 0 ? { removed } : {}) };
  }
  async fetch(item: MailItem): Promise<RawMessage> {
    return { item, rfc822: new TextEncoder().encode(text(item.messageId)) };
  }
}

/** One migration of a mailbox: its passes, what the new account holds, and what its owner is told. */
function migration(source: SourceConnector, target = new MemoryTarget()) {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const removeItem = vi.fn(async (): Promise<RemovalResult> => ({ kind: 'deleted' }));
  const said = { tenantId: TENANT, mappingId: MAPPING, ledger, stillTheAuthority: async () => true };
  const pass = (more: object = {}) =>
    runShadowPass({ ...said, source, target, cursors, sourceIsAuthorityOnExistence: true, ...more });
  return {
    ledger,
    cursors,
    target,
    removeItem,
    pass,
    row: (key: string) => ledger.find(TENANT, MAPPING, 'email', key),
    /** The folders of the new account that hold the mail, by the name each has in the old one. */
    async holds(messageId: string): Promise<string[]> {
      const folders = new Map<string, string>();
      for (const path of target.mailboxNames()) folders.set(await target.ensureMailbox({ path, specialUse: 'normal' }), path);
      const found: string[] = [];
      for await (const entry of target.listEntries()) if (entry.naturalKey === messageId) found.push(folders.get(entry.mailboxId)!);
      return found.sort();
    },
    /** The moves somebody still has to look at. */
    moves: async () =>
      (await ledger.listMoves(TENANT, MAPPING, 'email'))
        .filter((move) => move.acknowledgedAt === undefined)
        .map(({ from, to }) => `${from} to ${to}`),
    /** The copies *Deleted on the old system* asks about, by the folder each came from. */
    offered: async () =>
      (await ledger.listDeletions(TENANT, MAPPING, 'email'))
        .filter((claim) => claim.acknowledgedAt === undefined)
        .map((claim) => claim.collection)
        .sort(),
    press: (key: string) =>
      applyDeletion({ ...said, domain: 'email', target: Object.assign(target, { removeItem }) }, key),
  };
}

const KINDS = [
  ['an IMAP mailbox', (...paths: string[]): OldMailbox => new ImapMailbox(...paths)],
  ['a mailbox at Microsoft', (...paths: string[]): OldMailbox => new GraphMailbox(...paths)],
] as const;

describe.each(KINDS)('a mail in two folders of %s', (_name, mailbox) => {
  it('arrives in both, and nobody is told that it moved', async () => {
    const source = mailbox('INBOX', 'Sent');
    for (const id of ['<1@me>', '<2@me>', '<3@me>']) for (const folder of ['INBOX', 'Sent']) source.put(folder, id);
    source.put('Sent', '<to-somebody@example.org>');
    const m = migration(source);

    expect(await m.pass()).toMatchObject({ scanned: 7, created: 7, moved: 0 });
    expect(await m.holds('<2@me>')).toEqual(['INBOX', 'Sent']);
    expect(await m.moves()).toEqual([]);
    const further = await m.row(placeKeyHash(naturalKeyHash('<2@me>'), 'Sent'));
    expect(further).toMatchObject({ collection: 'Sent', placeOf: naturalKeyHash('<2@me>'), status: 'copied', naturalKey: '2@me' });

    expect(await m.pass(), 'and the next pass has nothing to do').toMatchObject({ created: 0, moved: 0 });
    expect(await m.pass({ cursors: undefined }), 'nor one that reads everything again').toMatchObject({ created: 0, adopted: 0, moved: 0 });
    expect(m.target.size()).toBe(7);
  });

  it('arrives in both when a pass saw it in the later folder first', async () => {
    // Sent between the pass's reading of *Inbox* and of *Sent*: one pass finds it in *Sent*, the next in *Inbox*.
    const source = mailbox('INBOX', 'Sent');
    source.put('Sent', M);
    const m = migration(source);
    await m.pass();
    source.put('INBOX', M);
    expect(await m.pass()).toMatchObject({ scanned: 1, created: 1, moved: 0 });
    expect(await m.holds(M)).toEqual(['INBOX', 'Sent']);
    expect(await m.pass()).toMatchObject({ created: 0, moved: 0 });
  });

  it('gets a copy where its owner puts one, in as many folders as they like', async () => {
    const source = mailbox('INBOX', 'Paris', 'Work');
    source.put('INBOX', M);
    const m = migration(source);
    await m.pass();
    source.put('Work', M);
    await m.pass();
    source.put('Paris', M);
    await m.pass();
    expect(await m.holds(M)).toEqual(['INBOX', 'Paris', 'Work']);
    expect(await m.moves()).toEqual([]);
  });

  it.each([
    ['a later folder', 'INBOX', 'Work'],
    ['an earlier folder', 'Work', 'INBOX'],
  ])('is told as a move, and copied no second time, when it did move to %s', async (_to, from, to) => {
    const source = mailbox('INBOX', 'Work');
    source.put(from, M);
    const m = migration(source);
    await m.pass();
    source.move(M, from, to);
    expect(await m.pass()).toMatchObject({ created: 0, moved: 1 });
    expect(await m.holds(M)).toEqual([from]);
    expect(await m.moves()).toEqual([`${from} to ${to}`]);
  });

  it('of the two, the one that moved is told, and the other stays as it is', async () => {
    const source = mailbox('INBOX', 'Sent', 'Work');
    source.put('INBOX', M);
    source.put('Sent', M);
    const m = migration(source);
    await m.pass();
    source.move(M, 'Sent', 'Work');
    expect(await m.pass()).toMatchObject({ created: 0, moved: 1 });
    expect(await m.moves()).toEqual(['Sent to Work']);
    expect(await m.holds(M)).toEqual(['INBOX', 'Sent']);
  });

  it('thrown away from one folder, only that copy is offered, and the press takes no other', async () => {
    const source = mailbox('INBOX', 'Sent', 'Trash');
    source.put('INBOX', M);
    source.put('Sent', M);
    const m = migration(source);
    await m.pass();
    source.move(M, 'INBOX', 'Trash');
    await m.pass();
    expect(await m.offered()).toEqual(['INBOX']);

    const inbox = (await m.row(naturalKeyHash(M)))!;
    expect(await m.press(naturalKeyHash(M))).toMatchObject({ ok: true });
    expect(m.removeItem.mock.calls).toEqual([[inbox.targetId, expect.anything()]]);

    // Read in *Sent* meanwhile: that says nothing of the one from *Inbox*.
    source.read(M, 'Sent');
    await m.pass();
    expect(await m.offered()).toEqual([]);
    source.move(M, 'Sent', 'Trash');
    await m.pass();
    expect(await m.offered()).toEqual(['Sent']);
  });

  it('an offer stands while the other folder changes, and goes when the mail is back in its own', async () => {
    const source = mailbox('INBOX', 'Sent', 'Trash');
    source.put('INBOX', M);
    source.put('Sent', M);
    const m = migration(source);
    await m.pass();
    source.move(M, 'Sent', 'Trash');
    await m.pass();
    expect(await m.offered()).toEqual(['Sent']);
    source.read(M, 'INBOX');
    await m.pass();
    expect(await m.offered()).toEqual(['Sent']);
    source.move(M, 'Trash', 'Sent');
    await m.pass();
    expect(await m.offered()).toEqual([]);
    expect(await m.moves()).toEqual([]);
  });

  it('read in one folder, it is read there and nowhere else', async () => {
    const source = mailbox('INBOX', 'Sent');
    source.put('INBOX', M);
    source.put('Sent', M);
    const m = migration(source);
    await m.pass();
    source.read(M, 'Sent');
    await m.pass();
    const sent = (await m.row(placeKeyHash(naturalKeyHash(M), 'Sent')))!;
    expect(m.target.keywordPatches).toEqual([{ targetId: sent.targetId, add: ['$seen'], remove: [] }]);
  });

  it('a copy that could not be made is on Failures, and the next pass makes it', async () => {
    const source = mailbox('INBOX', 'Sent');
    source.put('INBOX', M);
    source.put('Sent', M);
    const target = new MemoryTarget();
    const m = migration(source, target);
    const upsert = target.upsertEmail.bind(target);
    let full = true;
    target.upsertEmail = async (mailboxId, raw, keywords) => {
      if (full && raw.item.folder.path === 'Sent') throw new Error('NO [TOOBIG] not this one');
      return upsert(mailboxId, raw, keywords);
    };
    expect(await m.pass()).toMatchObject({ created: 1 });
    expect(await m.ledger.listFailures(TENANT, MAPPING, 'email')).toEqual([
      expect.objectContaining({ naturalKeyHash: placeKeyHash(naturalKeyHash(M), 'Sent') }),
    ]);
    full = false;
    expect(await m.pass()).toMatchObject({ created: 1 });
    expect(await m.holds(M)).toEqual(['INBOX', 'Sent']);
    expect(await m.ledger.listFailures(TENANT, MAPPING, 'email')).toEqual([]);
  });

  it('a pass that stops before it can tell leaves the folder to be read again', async () => {
    const source = mailbox('INBOX', 'Sent');
    source.put('Sent', M);
    const m = migration(source);
    await m.pass();
    source.put('INBOX', M);
    // The folder it was copied from is refused this time, so nobody knows whether it moved.
    const listSince = source.listSince.bind(source);
    source.listSince = (async (folder: MailFolder, ...rest: [SyncCursor?]) => {
      if (folder.path === 'Sent') throw new Error('NO [NOPERM] Permission denied');
      return listSince(folder, ...rest);
    }) as SourceConnector['listSince'];
    expect(await m.pass()).toMatchObject({ created: 0, moved: 0 });
    expect(await m.moves()).toEqual([]);

    source.listSince = listSince as SourceConnector['listSince'];
    expect(await m.pass()).toMatchObject({ created: 1, moved: 0 });
    expect(await m.holds(M)).toEqual(['INBOX', 'Sent']);
  });

  it('without a Message-ID it arrives in both too', async () => {
    const source = mailbox('INBOX', 'Sent');
    source.put('INBOX', '');
    source.put('Sent', '');
    const m = migration(source);
    expect(await m.pass()).toMatchObject({ created: 2, moved: 0 });
    expect(m.target.size()).toBe(2);
    expect(await m.pass({ cursors: undefined })).toMatchObject({ created: 0 });
    expect(m.target.size()).toBe(2);
  });

  it('its second copy is asked of the writer as one of its own, and no other is', async () => {
    // A JMAP writer knows a mail in the whole account, and would take the first copy for this one.
    const source = mailbox('INBOX', 'Sent');
    source.put('INBOX', M);
    source.put('Sent', M);
    source.put('Sent', '<to-somebody@example.org>');
    const target = new MemoryTarget();
    const upsert = vi.spyOn(target, 'upsertEmail');
    await migration(source, target).pass({ concurrency: 1 });
    expect(upsert.mock.calls.map(([, raw, , options]) => [raw.item.folder.path, raw.item.messageId, options?.ownCopyHere ?? false])).toEqual([
      ['INBOX', M, false],
      ['Sent', M, true],
      ['Sent', '<to-somebody@example.org>', false],
    ]);
  });

  it('a new account that has both already keeps them, with an empty administration too', async () => {
    const source = mailbox('INBOX', 'Sent');
    source.put('INBOX', M);
    source.put('Sent', M);
    const target = new MemoryTarget();
    await migration(source, target).pass();
    const again = migration(source, target);
    expect(await again.pass()).toMatchObject({ created: 0, adopted: 2, moved: 0 });
    expect(target.size()).toBe(2);
  });
});

describe('a move that a pass told before, and that was none', () => {
  /** A ledger as the build before this one had it: one row for an item, and no more. */
  const before = (ledger: MemoryLedger) => {
    const placesOf = ledger.placesOf.bind(ledger);
    Object.assign(ledger, { placesOf: undefined });
    return () => Object.assign(ledger, { placesOf });
  };

  it('is taken back, and the second folder gets its copy', async () => {
    const source = new ImapMailbox('INBOX', 'Sent', 'Work');
    for (const folder of ['INBOX', 'Sent']) source.put(folder, M);
    source.put('Work', '<moved@example.org>');
    const m = migration(source);
    const now = before(m.ledger);
    await m.pass();
    source.move('<moved@example.org>', 'Work', 'Sent');
    await m.pass();
    expect(await m.moves()).toEqual(expect.arrayContaining(['INBOX to Sent', 'Work to Sent']));
    expect(await m.holds(M)).toEqual(['INBOX']);

    now();
    await m.pass();
    expect(await m.pass()).toMatchObject({ created: 1 });
    expect(await m.holds(M)).toEqual(['INBOX', 'Sent']);
    expect(await m.moves(), 'the one that did move stays').toEqual(['Work to Sent']);

    // And no pass after that reads the folder in full again.
    expect(await m.pass()).toMatchObject({ scanned: 0, created: 0 });
  });

  it('at Microsoft, where a listing shows only what changed, every folder is read once more', async () => {
    const source = new GraphMailbox('INBOX', 'Sent', 'Work', 'Other');
    for (const folder of ['INBOX', 'Sent']) source.put(folder, M);
    source.put('Work', '<moved@example.org>');
    source.put('Other', '<nothing-happened@example.org>');
    const m = migration(source);
    const now = before(m.ledger);
    await m.pass();
    source.move('<moved@example.org>', 'Work', 'Sent');
    await m.pass();
    expect(await m.moves()).toEqual(expect.arrayContaining(['INBOX to Sent', 'Work to Sent']));

    now();
    expect(await m.pass(), 'one pass as any other').toMatchObject({ scanned: 0, created: 0 });
    expect(await m.pass(), 'then all four, for what may lie in one that no move names').toMatchObject({ scanned: 4, created: 1 });
    expect(await m.holds(M)).toEqual(['INBOX', 'Sent']);
    expect(await m.moves(), 'the one that did move stays').toEqual(['Work to Sent']);
    source.move('<moved@example.org>', 'Sent', 'INBOX');
    await m.pass();
    expect(await m.pass(), 'and never again').toMatchObject({ scanned: 0, created: 0 });
  });

  it('is taken back of a mail that came back while its second folder could not be read', async () => {
    const source = new ImapMailbox('INBOX', 'Work');
    source.put('INBOX', M);
    const m = migration(source);
    await m.pass();
    source.move(M, 'INBOX', 'Work');
    await m.pass();
    expect(await m.moves()).toEqual(['INBOX to Work']);

    source.move(M, 'Work', 'INBOX');
    const listSince = source.listSince.bind(source);
    source.listSince = async (folder, cursor) => {
      if (folder.path === 'Work') throw new Error('NO [NOPERM] Permission denied');
      return listSince(folder, cursor);
    };
    await m.pass();
    expect(await m.moves(), 'it can lie in both, for all this pass knows').toEqual(['INBOX to Work']);
    source.listSince = listSince;
    expect(await m.pass()).toMatchObject({ created: 0 });
    expect(await m.moves()).toEqual([]);
  });

  it('gets its second copy also where its owner had said to leave it: they were asked about a move that was none (T30)', async () => {
    const source = new ImapMailbox('INBOX', 'Sent');
    for (const folder of ['INBOX', 'Sent']) source.put(folder, M);
    const m = migration(source);
    const now = before(m.ledger);
    await m.pass();
    expect(await m.ledger.resolveMove(TENANT, MAPPING, naturalKeyHash(M), 'keep')).toBe(true);
    now();
    await m.pass();
    expect(await m.pass()).toMatchObject({ created: 1 });
    expect(await m.pass()).toMatchObject({ scanned: 0, created: 0 });
    expect(await m.holds(M)).toEqual(['INBOX', 'Sent']);
    expect(await m.moves(), 'and nobody is asked once more').toEqual([]);
  });

  it('of a mail in three folders, the one in between gets its copy as well (T30)', async () => {
    for (const Mailbox of [ImapMailbox, GraphMailbox]) {
      const source = new Mailbox('INBOX', 'Sent', 'Work', 'Other');
      for (const folder of ['INBOX', 'Sent', 'Work']) source.put(folder, M);
      source.put('Other', '<nothing-happened@example.org>');
      const m = migration(source);
      const now = before(m.ledger);
      await m.pass();
      expect(await m.moves(), 'only the last one is on record').toEqual(['INBOX to Work']);

      now();
      await m.pass();
      expect(await m.pass()).toMatchObject({ created: 2 });
      expect(await m.holds(M)).toEqual(['INBOX', 'Sent', 'Work']);
      expect(await m.moves()).toEqual([]);
      for (let time = 0; time < 2; time += 1) expect(await m.pass(), 'and never again').toMatchObject({ scanned: 0, created: 0 });
    }
  });
});

describe('an account whose folders are not mailboxes of their own', () => {
  it('where a message has labels (Gmail) it arrives once, as it did', async () => {
    const source = Object.assign(new ImapMailbox('INBOX', 'Travel'), { severalPlacesAtOnce: true as const });
    source.put('INBOX', M);
    source.put('Travel', M);
    const m = migration(source);
    expect(await m.pass()).toMatchObject({ created: 1, moved: 0 });
    expect(await m.holds(M)).toEqual(['INBOX']);
  });

  it.each(['\\All', '\\Flagged', '\\Important'])('where a folder shows the mail of the others (%s), nothing is copied twice', async (attribute) => {
    const source = new ImapMailbox('INBOX', 'Everything');
    source.put('INBOX', M);
    source.put('Everything', M);
    const listFolders = source.listFolders.bind(source);
    source.listFolders = async () =>
      (await listFolders()).map((folder) => (folder.path === 'Everything' ? { ...folder, listAttributes: ['\\HasNoChildren', attribute] } : folder));
    const m = migration(source);
    expect(await m.pass()).toMatchObject({ created: 1 });
    expect(await m.holds(M)).toEqual(['INBOX']);
  });
});

describe('a new account that keeps every message once, and shows it in both folders', () => {
  it('no copy is offered or removed while the other folder has it', async () => {
    const source = new GraphMailbox('INBOX', 'Sent', 'Trash');
    source.put('INBOX', M);
    source.put('Sent', M);
    const target = new MemoryTarget();
    const m = migration(source, target);
    // The answer of such a server's writer: the id of the message it already had.
    const upsert = target.upsertEmail.bind(target);
    let only: string | undefined;
    target.upsertEmail = async (...asked) => {
      const written = await upsert(...asked);
      only ??= written.targetId;
      return { ...written, targetId: only };
    };
    expect(await m.pass()).toMatchObject({ created: 2 });
    source.move(M, 'INBOX', 'Trash');
    await m.pass();
    expect(await m.offered()).toEqual([]);
    await m.ledger.recordReportedDeletion(TENANT, MAPPING, 'email', naturalKeyHash(M));
    expect(await m.press(naturalKeyHash(M))).toMatchObject({ ok: false, code: 'not_confirmed' });
    expect(m.removeItem).not.toHaveBeenCalled();
  });
});
