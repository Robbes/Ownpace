// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * MAILBOXES IN WHICH SEVERAL LETTERS HAVE ONE MESSAGE-ID (0092 T17), for whole passes.
 *
 * Each letter says when it came in, for that is what tells a new scan from an older one that moved. So the clock of these
 * tests is a made one, and between two passes some time goes by (`later`). Two kinds of old account: IMAP, whose listing
 * sees the whole folder and whose numbers begin again with one where a server gives them out anew, and Microsoft's, which
 * names what changed and what left, and gives a letter another number in another folder.
 */
import { vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  contentHash,
  naturalKeyHash,
  type MailFolder,
  type MailItem,
  type MailKeyword,
  type RawMessage,
  type SourceConnector,
  type SyncCursor,
} from '@openmig/shared';
import { runShadowPass } from '../reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './memory.ts';

/** Called before each test. */
export const atNine = (): void => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T09:00:00Z') });
/** Some time goes by. */
export const later = (minutes = 20): void => void vi.setSystemTime(Date.now() + minutes * 60_000);

export const TENANT = asTenantId('00920016-e29b-41d4-a716-446655440001');
export const MAPPING = asMappingId('00920016-e29b-41d4-a716-446655440002');
export const SCAN = '<scan@printer.example>';
type Use = NonNullable<MailFolder['specialUse']>;

/** IMAP as it is: a number for each message, which begins again with one when the server numbers a folder again. */
export class Imap implements SourceConnector {
  readonly boxes = new Map<string, { use: Use; validity: number; next: number; list: Array<{ uid: number; id: string; text: string; keywords: MailKeyword[]; at: string }> }>();
  fetched: string[] = [];
  /** Throws for a fetch, when a test says so. */
  refuses: (handle: string, times: number) => boolean = () => false;
  sizes = true;
  folder(path: string, use: Use = path === 'INBOX' ? 'inbox' : path === 'Trash' ? 'trash' : 'normal') {
    const box = this.boxes.get(path) ?? { use, validity: 1, next: 1, list: [] };
    this.boxes.set(path, box);
    return box;
  }
  put(path: string, id: string, text: string, keywords: MailKeyword[] = [], at = new Date().toISOString()): string {
    const box = this.folder(path);
    const uid = box.next++;
    box.list.push({ uid, id, text, keywords, at });
    return `${path}:${uid}`;
  }
  private at(handle: string) {
    const cut = handle.lastIndexOf(':');
    const box = this.folder(handle.slice(0, cut));
    return { box, one: box.list.find((m) => m.uid === Number(handle.slice(cut + 1)))! };
  }
  drop(handle: string): void {
    const { box, one } = this.at(handle);
    box.list = box.list.filter((m) => m !== one);
  }
  move(handle: string, to: string): string {
    const { one } = this.at(handle);
    this.drop(handle);
    return this.put(to, one.id, one.text, one.keywords, one.at);
  }
  mark(handle: string, keywords: MailKeyword[]): void {
    this.at(handle).one.keywords = keywords;
  }
  numberAgain(path: string): void {
    const box = this.folder(path);
    box.validity += 1;
    box.next = 1;
    for (const one of box.list) one.uid = box.next++;
  }
  handles(path: string): string[] {
    return this.folder(path).list.map((m) => `${path}:${m.uid}`);
  }
  listFolders(): Promise<MailFolder[]> {
    return Promise.resolve([...this.boxes].map(([path, { use }]) => ({ path, specialUse: use })));
  }
  listSince(folder: MailFolder, cursor?: SyncCursor) {
    const box = this.folder(folder.path);
    const [validity, next] = (cursor?.value ?? '0:0').split(':').map(Number);
    const known = validity === box.validity ? next! : 0;
    const all = box.list.map((m): MailItem => ({
      messageId: m.id,
      folder,
      keywords: [...m.keywords],
      receivedAt: m.at,
      ...(this.sizes ? { size: bytes(m.id, m.text).byteLength } : {}),
      sourceRef: `${folder.path}:${m.uid}`,
    }));
    const isNew = (one: MailItem) => Number(one.sourceRef.slice(one.sourceRef.lastIndexOf(':') + 1)) >= known;
    const twins = all.filter((one) => all.some((other) => other !== one && other.messageId === one.messageId));
    return Promise.resolve({
      items: all.filter(isNew),
      nextCursor: { value: `${box.validity}:${box.next}` },
      alsoHere: all.filter((one) => !isNew(one)).map((one) => one.messageId),
      alsoHereAs: all.filter((one) => !isNew(one)).map((one) => one.sourceRef),
      keywordChanges: all.filter((one) => !isNew(one)),
      ...(twins.length > 0 ? { sameIdHere: twins } : {}),
      ...(cursor && validity !== box.validity ? { startedOver: true as const } : {}),
    });
  }
  fetch(item: MailItem): Promise<RawMessage> {
    this.fetched.push(item.sourceRef);
    if (this.refuses(item.sourceRef, this.fetched.filter((one) => one === item.sourceRef).length)) return Promise.reject(new Error('Socket timeout'));
    const { one } = this.at(item.sourceRef);
    if (!one) return Promise.reject(new Error('gone'));
    return Promise.resolve({ item, rfc822: bytes(one.id, one.text) });
  }
}
export const bytes = (id: string, text: string): Uint8Array => new TextEncoder().encode(`Message-ID: ${id}\r\nSubject: s\r\n\r\n${text}`);

/** Microsoft Graph: what changed and what left, by id. It says no sizes, as `graph-mail-source.ts` does not. */
export class Graph implements SourceConnector {
  readonly namesWhatLeft = true as const;
  private seq = 0;
  readonly boxes = new Map<string, { use: Use; list: Array<{ ref: string; id: string; text: string; seq: number; keywords: MailKeyword[]; at: string }>; gone: Array<{ ref: string; seq: number }> }>();
  fetched: string[] = [];
  folder(path: string, use: Use = path === 'INBOX' ? 'inbox' : path === 'Trash' ? 'trash' : 'normal') {
    const box = this.boxes.get(path) ?? { use, list: [], gone: [] };
    this.boxes.set(path, box);
    return box;
  }
  put(path: string, id: string, text: string, keywords: MailKeyword[] = [], at = new Date().toISOString()): string {
    this.seq += 1;
    this.folder(path).list.push({ ref: `id-${this.seq}`, id, text, seq: this.seq, keywords, at });
    return `id-${this.seq}`;
  }
  private at(ref: string) {
    for (const box of this.boxes.values()) for (const one of box.list) if (one.ref === ref) return { box, one };
    throw new Error(`no ${ref}`);
  }
  text(ref: string): string {
    return this.at(ref).one.text;
  }
  drop(ref: string): void {
    const { box } = this.at(ref);
    this.seq += 1;
    box.list = box.list.filter((m) => m.ref !== ref);
    box.gone.push({ ref, seq: this.seq });
  }
  move(ref: string, to: string): string {
    const { one } = this.at(ref);
    this.drop(ref);
    return this.put(to, one.id, one.text, one.keywords, one.at);
  }
  mark(ref: string, keywords: MailKeyword[]): void {
    this.seq += 1;
    Object.assign(this.at(ref).one, { keywords, seq: this.seq });
  }
  listFolders(): Promise<MailFolder[]> {
    return Promise.resolve([...this.boxes].map(([path, { use }]) => ({ path, specialUse: use })));
  }
  listSince(folder: MailFolder, cursor?: SyncCursor) {
    const from = Number(cursor?.value ?? 0);
    const box = this.folder(folder.path);
    const items = box.list
      .filter((m) => m.seq > from)
      .map((m): MailItem => ({ messageId: m.id, folder, keywords: [...m.keywords], receivedAt: m.at, sourceRef: m.ref }));
    const removed = cursor ? box.gone.filter((m) => m.seq > from).map((m) => m.ref) : [];
    return Promise.resolve({ items, nextCursor: { value: String(this.seq) }, ...(removed.length > 0 ? { removed } : {}) });
  }
  fetch(item: MailItem): Promise<RawMessage> {
    this.fetched.push(item.sourceRef);
    const { one } = this.at(item.sourceRef);
    return Promise.resolve({ item, rfc822: bytes(one.id, one.text) });
  }
}

/** The new account, that can say of each copy what is in it and how it is marked. */
export class NewAccount extends MemoryTarget {
  readonly text = new Map<string, string>();
  readonly written: string[] = [];
  /** How often it was asked what a copy says. */
  asked = 0;
  private readonly fingerprints = new Map<string, string>();
  contentHashFor({ targetId }: { targetId: string }): Promise<string | undefined> {
    this.asked += 1;
    return Promise.resolve(this.fingerprints.get(targetId));
  }
  private get copies() {
    return (this as unknown as { store: Map<string, { targetId: string; mailboxId: string; messageId: string; keywords: ReadonlyArray<MailKeyword> }> }).store;
  }
  loses(targetId: string): void {
    for (const [at, copy] of [...this.copies]) if (copy.targetId === targetId) this.copies.delete(at);
  }
  marksOf(text: string): ReadonlyArray<MailKeyword>[] {
    return [...this.copies.values()].filter(({ targetId }) => this.text.get(targetId) === text).map(({ keywords }) => keywords);
  }
  holds(): string[] {
    return [...this.copies.values()].map(({ targetId }) => this.text.get(targetId)!).sort();
  }
  override async upsertEmail(...asked: Parameters<MemoryTarget['upsertEmail']>): ReturnType<MemoryTarget['upsertEmail']> {
    const answer = await super.upsertEmail(...asked);
    const text = new TextDecoder().decode(asked[1].rfc822).split('\r\n\r\n')[1]!;
    if (answer.created) {
      this.text.set(answer.targetId, text);
      this.fingerprints.set(answer.targetId, contentHash(asked[1].rfc822));
      this.written.push(`${asked[1].item.folder.path} ${text}`);
    }
    return answer;
  }
}

export function journey(source: SourceConnector, target = new NewAccount(), ledger = new MemoryLedger(), cursors = new MemoryCursorStore()) {
  const pass = async (how: { decides?: boolean } = {}) => {
    const done = await runShadowPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      source,
      target,
      ledger,
      cursors,
      sourceIsAuthorityOnExistence: how.decides !== false,
      stillTheAuthority: () => Promise.resolve(how.decides !== false),
    });
    later();
    return done;
  };
  const rows = (id = SCAN) => [...ledger.rows.values()].filter((row) => (row.placeOf ?? row.naturalKeyHash) === naturalKeyHash(id));
  const open = async () => (await ledger.listDeletions(TENANT, MAPPING, 'email')).filter(({ acknowledgedAt }) => acknowledgedAt === undefined);
  return { target, ledger, cursors, pass, rows, open };
}
