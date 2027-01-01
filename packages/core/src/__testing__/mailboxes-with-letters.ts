// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * MAILBOXES IN WHICH SEVERAL LETTERS HAVE ONE MESSAGE-ID (0092 T17), for whole passes.
 *
 * Each letter says in its `Date:` line when it was sent. Each scan of a scanner says another moment. Of any other Message-ID there is one
 * letter, and whatever words are put down for it, they are a version of it with its one date, as a mail to oneself has two. The clock of
 * these tests is a made one, and between two passes some time goes by (`later`).
 * Two kinds of old account: IMAP, whose listing sees the whole folder and whose numbers begin again with one where a server gives
 * them out anew, and Microsoft's, which names what changed and what left, and gives a letter another number in another folder.
 */
import {
  asMappingId,
  asTenantId,
  contentHash,
  normalizeMessageId,
  MESSAGE_IDS_OF_SEVERAL_KEY,
  oldMovesAskedKey,
  readMessageId,
  type MailFolder,
  type MailItem,
  type MailKeyword,
  type RawMessage,
  type RemovalResult,
  type SourceConnector,
  type SyncCursor,
  type TargetRemover,
} from '@openmig/shared';
import { runShadowPass } from '../reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './memory.ts';

/** The made clock of a test, which hands over its `vi`: this file is no test, so it loads no test runner. */
interface MadeClock {
  useFakeTimers(how: { toFake: ['Date']; now: Date }): unknown;
  setSystemTime(now: number): unknown;
}
let clock: MadeClock | undefined;

/** Called before each test. */
export function atNine(of: MadeClock): void {
  clock = of;
  of.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T09:00:00Z') });
  dates.clear();
}
/** Some time goes by. */
export const later = (minutes = 20): void => void clock!.setSystemTime(Date.now() + minutes * 60_000);

export const TENANT = asTenantId('00920016-e29b-41d4-a716-446655440001');
export const MAPPING = asMappingId('00920016-e29b-41d4-a716-446655440002');
export const SCAN = '<scan@printer.example>';
type Use = NonNullable<MailFolder['specialUse']>;

/** A letter as its sender wrote it. */
interface Letter {
  readonly id: string;
  readonly text: string;
  /** In seconds since 1970. Undefined for one without a `Date:` line. */
  readonly sent: number | undefined;
}
/** When each letter of a test was sent, seven seconds after the one before. */
const dates = new Map<string, number>();
function dateOf(id: string, text: string): number {
  const letter = id.startsWith('<scan') ? `${id} ${text}` : id;
  const sent = dates.get(letter) ?? Math.floor(Date.now() / 1000) + 7 * dates.size;
  dates.set(letter, sent);
  return sent;
}
/** What a listing says of when a letter was sent: nothing of a draft, as both sources do, and nothing at all to a release that did not ask. */
const sentAt = ({ sent, keywords }: { sent: number | undefined; keywords: ReadonlyArray<MailKeyword> }): { sentAt?: number } =>
  sent === undefined || keywords.includes('$draft') ? {} : { sentAt: sent };

/** IMAP as it is: a number for each message, which begins again with one when the server numbers a folder again. */
export class Imap implements SourceConnector {
  readonly boxes = new Map<string, { use: Use; validity: number; next: number; list: Array<Letter & { uid: number; keywords: MailKeyword[]; at: string }> }>();
  fetched: string[] = [];
  /** Whether a listing says when a letter was sent. A release before alpha.61 did not ask (`journey.byIdAlone`). */
  says = true;
  /** How often a folder was read from its beginning. */
  fromTheBeginning: string[] = [];
  /** Throws for a fetch, when a test says so. */
  refuses: (handle: string, times: number) => boolean = () => false;
  sizes = true;
  folder(path: string, use: Use = path === 'INBOX' ? 'inbox' : path === 'Trash' ? 'trash' : 'normal') {
    const box = this.boxes.get(path) ?? { use, validity: 1, next: 1, list: [] };
    this.boxes.set(path, box);
    return box;
  }
  put(path: string, id: string, text: string, keywords: MailKeyword[] = [], at = new Date().toISOString(), sent: number | undefined | 'its own' | 'not said' = 'its own'): string {
    const box = this.folder(path);
    const uid = box.next++;
    box.list.push({ uid, id, text, sent: sent === 'its own' ? dateOf(id, text) : sent === 'not said' ? undefined : sent, keywords, at });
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
    return this.put(to, one.id, one.text, one.keywords, one.at, one.sent ?? 'not said');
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
    if (known === 0) this.fromTheBeginning.push(folder.path);
    const all = box.list.map((m): MailItem => ({
      messageId: m.id,
      folder,
      keywords: [...m.keywords],
      receivedAt: m.at,
      ...(this.says ? sentAt(m) : {}),
      ...(this.sizes ? { size: bytes(m).byteLength } : {}),
      sourceRef: `${folder.path}:${m.uid}`,
    }));
    const isNew = (one: MailItem) => Number(one.sourceRef.slice(one.sourceRef.lastIndexOf(':') + 1)) >= known;
    return Promise.resolve({
      items: all.filter(isNew),
      nextCursor: { value: `${box.validity}:${box.next}` },
      alsoHere: all.filter((one) => !isNew(one)).map((one) => one.messageId),
      alsoHereSentAt: all.filter((one) => !isNew(one)).map((one) => one.sentAt),
      keywordChanges: all.filter((one) => !isNew(one)),
      ...(cursor && validity !== box.validity ? { startedOver: true as const } : {}),
    });
  }
  fetch(item: MailItem): Promise<RawMessage> {
    this.fetched.push(item.sourceRef);
    if (this.refuses(item.sourceRef, this.fetched.filter((one) => one === item.sourceRef).length)) return Promise.reject(new Error('Socket timeout'));
    const { one } = this.at(item.sourceRef);
    if (!one) return Promise.reject(new Error('gone'));
    return Promise.resolve({ item, rfc822: bytes(one) });
  }
}
export const bytes = ({ id, text, sent }: Letter): Uint8Array =>
  new TextEncoder().encode(`Message-ID: ${id}\r\n${sent === undefined ? '' : `Date: ${new Date(sent * 1000).toUTCString()}\r\n`}Subject: s\r\n\r\n${text}`);

/** Microsoft Graph: what changed and what left, by id. It says no sizes, as `graph-mail-source.ts` does not. */
export class Graph implements SourceConnector {
  readonly namesWhatLeft = true as const;
  private seq = 0;
  says = true;
  fromTheBeginning: string[] = [];
  readonly boxes = new Map<string, { use: Use; list: Array<Letter & { ref: string; seq: number; keywords: MailKeyword[]; at: string }>; gone: Array<{ ref: string; seq: number }> }>();
  fetched: string[] = [];
  folder(path: string, use: Use = path === 'INBOX' ? 'inbox' : path === 'Trash' ? 'trash' : 'normal') {
    const box = this.boxes.get(path) ?? { use, list: [], gone: [] };
    this.boxes.set(path, box);
    return box;
  }
  put(path: string, id: string, text: string, keywords: MailKeyword[] = [], at = new Date().toISOString(), sent: number | undefined | 'its own' | 'not said' = 'its own'): string {
    this.seq += 1;
    this.folder(path).list.push({ ref: `id-${this.seq}`, id, text, sent: sent === 'its own' ? dateOf(id, text) : sent === 'not said' ? undefined : sent, seq: this.seq, keywords, at });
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
    return this.put(to, one.id, one.text, one.keywords, one.at, one.sent ?? 'not said');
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
    if (from === 0) this.fromTheBeginning.push(folder.path);
    const box = this.folder(folder.path);
    const items = box.list
      .filter((m) => m.seq > from)
      .map((m): MailItem => ({ messageId: m.id, folder, keywords: [...m.keywords], receivedAt: m.at, ...(this.says ? sentAt(m) : {}), sourceRef: m.ref }));
    const removed = cursor ? box.gone.filter((m) => m.seq > from).map((m) => m.ref) : [];
    return Promise.resolve({ items, nextCursor: { value: String(this.seq) }, ...(removed.length > 0 ? { removed } : {}) });
  }
  fetch(item: MailItem): Promise<RawMessage> {
    this.fetched.push(item.sourceRef);
    const { one } = this.at(item.sourceRef);
    return Promise.resolve({ item, rfc822: bytes(one) });
  }
}

/** The new account, that can say of each copy what is in it and how it is marked, and take one away. */
export class NewAccount extends MemoryTarget implements TargetRemover {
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
  /** Its owner files a copy in another folder there, where it has another number, as over IMAP. */
  files(targetId: string): void {
    for (const [at, copy] of [...this.copies]) {
      if (copy.targetId !== targetId) continue;
      this.copies.delete(at);
      this.copies.set(`elsewhere ${at}`, { ...copy, targetId: `${targetId}, filed`, mailboxId: 'a folder of their own' });
      this.text.set(`${targetId}, filed`, this.text.get(targetId)!);
    }
  }
  removeItem(targetId: string): Promise<RemovalResult> {
    this.loses(targetId);
    return Promise.resolve({ kind: 'binned' });
  }
  marksOf(text: string): ReadonlyArray<MailKeyword>[] {
    return [...this.copies.values()].filter(({ targetId }) => this.text.get(targetId) === text).map(({ keywords }) => keywords);
  }
  holds(): string[] {
    return [...this.copies.values()].map(({ targetId }) => this.text.get(targetId)!).sort();
  }
  /** The writers of a release before alpha.61 looked in the mailbox for the Message-ID alone. */
  byIdAlone = false;
  override async upsertEmail(...asked: Parameters<MemoryTarget['upsertEmail']>): ReturnType<MemoryTarget['upsertEmail']> {
    const there = this.byIdAlone ? [...this.copies.values()].find(({ mailboxId, messageId }) => mailboxId === asked[0] && messageId === readMessageId(asked[1].rfc822)) : undefined;
    if (there) return { targetId: there.targetId, created: false, adopted: true };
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
  /** From here on a pass acts as one of a release before alpha.61: it knows an email by its Message-ID alone, and no row says when its email was sent. */
  const byIdAlone = (): void => {
    (source as Imap | Graph).says = false;
    target.byIdAlone = true;
  };
  /** And from here on it is this release, with the books that the other one left. */
  const update = async (): Promise<void> => {
    Object.assign(source, { says: true, fromTheBeginning: [] });
    target.byIdAlone = false;
    await cursors.set(TENANT, MAPPING, oldMovesAskedKey('email'), { value: 'asked' });
    await cursors.forget(TENANT, MAPPING, MESSAGE_IDS_OF_SEVERAL_KEY);
  };
  const pass = async (how: { decides?: boolean; window?: { since: Date; only: true } } = {}) => {
    const done = await runShadowPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      source,
      target,
      ledger,
      cursors,
      sourceIsAuthorityOnExistence: how.decides !== false,
      stillTheAuthority: () => Promise.resolve(how.decides !== false),
      ...(how.window ? { window: how.window } : {}),
    });
    later();
    return done;
  };
  /** The rows of all letters with this Message-ID. */
  const rows = (id = SCAN) => [...ledger.rows.values()].filter((row) => row.naturalKey === normalizeMessageId(id));
  const open = async () => (await ledger.listDeletions(TENANT, MAPPING, 'email')).filter(({ acknowledgedAt }) => acknowledgedAt === undefined);
  return { target, ledger, cursors, pass, byIdAlone, update, rows, open };
}
