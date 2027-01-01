// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DRAFT THAT WAS SENT (0092 T16, 2026-12-31).
 *
 * A mail has its Message-ID from the moment it is begun, and keeps it when it is sent. A pass that came
 * while somebody was writing copied the draft. The mail they sent was then told as one that had moved
 * from *Drafts* to *Sent*, and nothing was written: the new account had half a letter in *Drafts*, and
 * nothing in *Sent*. On a migration that looks every hour that is a mail or two a day.
 *
 * Driven through the real mail pass over IMAP's kind of mailbox, over Microsoft's, and over Gmail's,
 * where one message is in several places at once.
 */
import { describe, it, expect } from 'vitest';
import {
  asMappingId,
  asTenantId,
  naturalKeyHash,
  oldMovesAskedKey,
  placeKeyHash,
  type MailFolder,
  type MailItem,
  type RawMessage,
  type SourceConnector,
  type SyncCursor,
} from '@openmig/shared';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';

const TENANT = asTenantId('0092d016-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0092d016-e29b-41d4-a716-446655440002');
const ID = '<being-written@example.org>';
const KEY = naturalKeyHash(ID);

type Kind = 'imap' | 'microsoft' | 'gmail';
const FOLDERS: ReadonlyArray<MailFolder> = [
  { path: 'INBOX', specialUse: 'inbox' },
  { path: 'Concepten', specialUse: 'drafts' },
  { path: 'Klad', specialUse: 'drafts' },
  { path: 'Verzonden', specialUse: 'sent' },
  { path: 'Archief', specialUse: 'normal' },
];

/** An old mailbox, read as one of the three is. */
class OldMailbox implements SourceConnector {
  private seq = 0;
  private readonly held = new Map<string, Array<{ n: number; text: string }>>(FOLDERS.map((f) => [f.path, []]));
  private readonly gone = new Map<string, Array<{ ref: string; seq: number }>>(FOLDERS.map((f) => [f.path, []]));
  readonly namesWhatLeft?: true;
  readonly severalPlacesAtOnce?: true;
  private readonly kind: Kind;

  constructor(kind: Kind) {
    this.kind = kind;
    if (kind === 'microsoft') this.namesWhatLeft = true;
    if (kind === 'gmail') this.severalPlacesAtOnce = true;
  }
  private ref(path: string, n: number): string {
    return this.kind === 'microsoft' ? `id-${n}` : `${path}:${n}`;
  }
  /** The text is in this folder now. */
  put(path: string, text: string): void {
    this.seq += 1;
    this.held.get(path)!.push({ n: this.seq, text });
  }
  /** What was in this folder is not any more. */
  empty(path: string): void {
    for (const { n } of this.held.get(path)!) this.gone.get(path)!.push({ ref: this.ref(path, n), seq: (this.seq += 1) });
    this.held.set(path, []);
  }
  listFolders(): Promise<MailFolder[]> {
    const catchAll: MailFolder = { path: 'All Mail', specialUse: 'normal', catchAll: true };
    return Promise.resolve([...FOLDERS, ...(this.kind === 'gmail' ? [catchAll] : [])]);
  }
  listSince(folder: MailFolder, cursor?: SyncCursor) {
    const from = Number(cursor?.value ?? 0);
    const all = folder.catchAll ? [...this.held.values()].flat() : this.held.get(folder.path)!;
    const item = ({ n }: { n: number }): MailItem => ({
      messageId: ID,
      folder,
      keywords: ['$seen'],
      receivedAt: '2026-12-31T09:00:00.000Z',
      sourceRef: this.ref(folder.path, n),
    });
    const known = all.filter((m) => m.n <= from);
    const removed = cursor ? (this.gone.get(folder.path) ?? []).filter((m) => m.seq > from).map((m) => m.ref) : [];
    return Promise.resolve({
      items: all.filter((m) => m.n > from).map(item),
      nextCursor: { value: String(this.seq) },
      ...(this.kind === 'microsoft' ? (removed.length > 0 ? { removed } : {}) : { alsoHere: known.map(() => ID) }),
    });
  }
  fetch(item: MailItem): Promise<RawMessage> {
    const n = Number(item.sourceRef.split(/[:-]/).at(-1));
    const { text } = [...this.held.values()].flat().find((m) => m.n === n)!;
    return Promise.resolve({ item, rfc822: new TextEncoder().encode(`Message-ID: ${ID}\r\nSubject: hello\r\n\r\n${text}`) });
  }
}

/** A new account that says what was written in it, and where. */
class NewMailbox extends MemoryTarget {
  readonly written: string[] = [];
  /** What the press does to a copy, or its owner. */
  loses(targetId: string): void {
    const { store } = this as unknown as { store: Map<string, { targetId: string }> };
    for (const [at, copy] of [...store]) if (copy.targetId === targetId) store.delete(at);
  }
  override async upsertEmail(...asked: Parameters<MemoryTarget['upsertEmail']>): ReturnType<MemoryTarget['upsertEmail']> {
    const answer = await super.upsertEmail(...asked);
    const [, raw] = asked;
    if (answer.created) this.written.push(`${raw.item.folder.path}: ${new TextDecoder().decode(raw.rfc822).split('\r\n\r\n')[1]}`);
    return answer;
  }
}

function journey(kind: Kind) {
  const source = new OldMailbox(kind);
  const target = new NewMailbox();
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const pass = (switched = false) =>
    runShadowPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      source,
      target,
      ledger,
      cursors,
      sourceIsAuthorityOnExistence: !switched,
      stillTheAuthority: async () => !switched,
    });
  const moves = async () => (await ledger.listMoves(TENANT, MAPPING, 'email')).map(({ from, to }) => [from, to]);
  return { source, target, ledger, cursors, pass, moves };
}

describe.each<[string, Kind]>([
  ['IMAP', 'imap'],
  ['Microsoft', 'microsoft'],
  ['Gmail', 'gmail'],
])('a mail that was a draft when it was copied, at %s', (_name, kind) => {
  it('arrives as it was sent, once, and is not told as moved', async () => {
    const { source, target, pass, moves } = journey(kind);
    source.put('Concepten', 'Dear Jan, I');
    await pass();
    source.empty('Concepten');
    source.put('Verzonden', 'Dear Jan, I wanted to say that it is done.');
    expect(await pass()).toMatchObject({ created: 1, moved: 0 });
    expect(target.written).toEqual(['Concepten: Dear Jan, I', 'Verzonden: Dear Jan, I wanted to say that it is done.']);
    expect(await moves()).toEqual([]);
    expect(await pass()).toMatchObject({ created: 0, moved: 0 });
    expect(target.size()).toBe(2);
  });

  it('is copied where it is, when somebody filed it before a pass came by', async () => {
    const { source, target, pass, moves } = journey(kind);
    source.put('Concepten', 'Dear');
    await pass();
    source.empty('Concepten');
    source.put('Archief', 'Dear Jan, thank you.');
    await pass();
    await pass();
    expect(target.written).toEqual(['Concepten: Dear', 'Archief: Dear Jan, thank you.']);
    expect(await moves()).toEqual([]);
  });

  it('is no move of a second copy of its draft either', async () => {
    const { source, target, pass, moves } = journey(kind);
    source.put('Concepten', 'Dear');
    source.put('Klad', 'Dear');
    await pass();
    source.empty('Concepten');
    source.empty('Klad');
    source.put('Verzonden', 'Dear Jan, thank you.');
    await pass();
    await pass();
    expect(target.written.filter((copy) => copy.startsWith('Verzonden'))).toEqual(['Verzonden: Dear Jan, thank you.']);
    expect(await moves()).toEqual([]);
  });

  it('is copied though its draft had been removed on its owner’s word', async () => {
    const { source, target, ledger, pass } = journey(kind);
    source.put('Concepten', 'Dear');
    await pass();
    const draft = (await ledger.find(TENANT, MAPPING, 'email', KEY))!;
    await ledger.recordUpdate({ ...draft, status: 'tombstoned' });
    source.empty('Concepten');
    source.put('Verzonden', 'Dear Jan, thank you.');
    expect(await pass()).toMatchObject({ created: 1 });
    expect(target.written.at(-1)).toBe('Verzonden: Dear Jan, thank you.');
  });

  it('stays away when its own copy was removed on its owner’s word, and it is put back', async () => {
    const { source, target, ledger, pass } = journey(kind);
    source.put('Concepten', 'Dear');
    await pass();
    source.empty('Concepten');
    source.put('Verzonden', 'Dear Jan, thank you.');
    await pass();
    expect(target.written).toHaveLength(2);
    source.empty('Verzonden');
    await pass();
    const sent = (await ledger.find(TENANT, MAPPING, 'email', placeKeyHash(KEY, 'Verzonden')))!;
    await ledger.recordUpdate({ ...sent, status: 'tombstoned' });
    target.loses(sent.targetId);
    source.put('Verzonden', 'Dear Jan, thank you.');
    for (const _again of [1, 2]) expect(await pass()).toMatchObject({ created: 0 });
    expect(target.written).toHaveLength(2);
  });

  it('is copied to each of its places when it was sent to oneself after the switch', async () => {
    const { source, target, pass } = journey(kind);
    source.put('Concepten', 'Dear me, I');
    await pass();
    await pass(true);
    source.empty('Concepten');
    source.put('Verzonden', 'Dear me, I am done.');
    await pass(true);
    source.put('INBOX', 'Dear me, I am done.');
    for (const _again of [1, 2]) await pass(true);
    // At Gmail one message has both, and one copy.
    expect(target.written).toEqual(['Concepten: Dear me, I', 'Verzonden: Dear me, I am done.', ...(kind === 'gmail' ? [] : ['INBOX: Dear me, I am done.'])]);
  });

  it.each([false, true])('comes by itself, when an earlier build told it as moved (its owner had answered that: %s)', async (answered) => {
    const { source, target, ledger, cursors, pass, moves } = journey(kind);
    source.put('Concepten', 'Dear Jan, I');
    await pass();
    source.empty('Concepten');
    source.put('Verzonden', 'Dear Jan, it is done.');
    // What that build left behind: the move on the row, and every cursor past the mail.
    await ledger.recordMove(TENANT, MAPPING, 'email', KEY, 'Verzonden');
    if (answered) expect(await ledger.resolveMove(TENANT, MAPPING, KEY, 'keep')).toBe(true);
    for (const folder of await source.listFolders()) {
      await cursors.set(TENANT, MAPPING, folder.path, (await source.listSince(folder)).nextCursor);
    }
    await cursors.forget(TENANT, MAPPING, oldMovesAskedKey('email'));
    await pass();
    await pass();
    expect(target.written).toEqual(['Concepten: Dear Jan, I', 'Verzonden: Dear Jan, it is done.']);
    expect(await moves()).toEqual([]);
    expect(await pass()).toMatchObject({ created: 0, scanned: 0 });
  });
});

describe('a mail that was a draft when it was copied', () => {
  it('is followed like any other once it was sent: filed later, it moved', async () => {
    const { source, target, pass, moves } = journey('imap');
    source.put('Concepten', 'Dear');
    await pass();
    source.empty('Concepten');
    source.put('Verzonden', 'Dear Jan, thank you.');
    await pass();
    source.empty('Verzonden');
    source.put('Archief', 'Dear Jan, thank you.');
    await pass();
    expect(target.written).toHaveLength(2);
    expect(await moves()).toEqual([['Verzonden', 'Archief']]);
  });

  it('leaves what is left of the draft to its owner, where the old account says that it is gone', async () => {
    const { source, ledger, pass } = journey('microsoft');
    source.put('Concepten', 'Dear');
    await pass();
    source.empty('Concepten');
    source.put('Verzonden', 'Dear Jan, thank you.');
    await pass();
    expect((await ledger.listDeletions(TENANT, MAPPING, 'email')).map((claim) => claim.collection)).toEqual(['Concepten']);
  });

  it('has one copy at Gmail, whatever labels it gets', async () => {
    const { source, target, pass } = journey('gmail');
    source.put('Concepten', 'Dear');
    await pass();
    source.empty('Concepten');
    source.put('Verzonden', 'Dear Jan, thank you.');
    source.put('Archief', 'Dear Jan, thank you.');
    await pass();
    await pass();
    expect(target.written).toEqual(['Concepten: Dear', 'Verzonden: Dear Jan, thank you.']);
  });
});
