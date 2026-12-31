// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DRAFT RESTS BEFORE IT IS COPIED (0092 T19; the owner, 2026-12-31: *"Yes, so this is for drafts."*).
 *
 * A pass comes by itself, at any moment, and copied the mail somebody was in the middle of. The new
 * account then held the first half of a sentence, and kept it until the mail was sent. So a pass that
 * nobody asked for leaves a draft alone until a day has gone by since somebody wrote to it, and one
 * that a person asks for takes it as it stands.
 *
 * Driven through the real mail pass, by a clock of its own, over three kinds of mailbox. On an
 * ordinary mail server and at Gmail every save makes a new message and takes the last one away, so
 * the message's own date says when it was written to. At Microsoft it stays one message, received
 * when it was begun, with a date beside it for the last change.
 */
import { describe, it, expect } from 'vitest';
import {
  asMappingId,
  asTenantId,
  A_DRAFT_RESTS_MS,
  wasJustWrittenTo,
  type MailFolder,
  type MailItem,
  type RawMessage,
  type ReconcileDeps,
  type SourceConnector,
  type SyncCursor,
} from '@openmig/shared';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';

const TENANT = asTenantId('0092d019-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0092d019-e29b-41d4-a716-446655440002');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const START = Date.parse('2026-12-31T09:00:00.000Z');

type Kind = 'imap' | 'microsoft' | 'gmail';
const FOLDERS: ReadonlyArray<MailFolder> = [
  { path: 'INBOX', specialUse: 'inbox' },
  { path: 'Concepten', specialUse: 'drafts' },
  { path: 'Verzonden', specialUse: 'sent' },
];

interface Mail {
  /** The server's own number for the message, and where it stands among the changes. */
  readonly id: number;
  readonly n: number;
  readonly name: string;
  readonly text: string;
  readonly began: number;
  readonly written: number;
  readonly noId?: true;
}

/** An old account and the person in it, on a clock the test moves. */
class OldMailbox implements SourceConnector {
  now = START;
  private seq = 0;
  private readonly held = new Map<string, Mail[]>(FOLDERS.map((f) => [f.path, []]));
  private readonly gone: Array<{ path: string; ref: string; seq: number }> = [];
  readonly fetched: string[] = [];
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
  private take(path: string, name: string): Mail | undefined {
    const mail = this.held.get(path)!.find((m) => m.name === name);
    if (!mail) return undefined;
    this.held.set(path, this.held.get(path)!.filter((m) => m !== mail));
    this.gone.push({ path, ref: this.ref(path, mail.id), seq: (this.seq += 1) });
    return mail;
  }
  /** Writes in a draft, and its program saves it. */
  writes(name: string, text: string, how: { noId?: true } = {}): void {
    const before = this.kind === 'microsoft' ? this.held.get('Concepten')!.find((m) => m.name === name) : this.take('Concepten', name);
    this.seq += 1;
    // One message through every save at Microsoft: the same id, and named again as changed.
    const saved: Mail = { id: before && this.kind === 'microsoft' ? before.id : this.seq, n: this.seq, name, text, began: before?.began ?? this.now, written: this.now, ...how };
    const kept = this.held.get('Concepten')!.filter((m) => m !== before);
    this.held.set('Concepten', [...kept, saved]);
  }
  sends(name: string): void {
    const draft = this.take('Concepten', name)!;
    this.seq += 1;
    this.held.get('Verzonden')!.push({ ...draft, id: this.seq, n: this.seq, written: this.now, began: this.now });
  }
  throwsAway(name: string): void {
    this.take('Concepten', name);
  }
  /** A letter arrives, at Gmail in no folder but *All Mail* when a filter archives it. */
  receives(name: string, where: 'INBOX' | 'no label' = 'INBOX'): void {
    this.seq += 1;
    if (!this.held.has(where)) this.held.set(where, []);
    this.held.get(where)!.push({ id: this.seq, n: this.seq, name, text: 'hello', began: this.now, written: this.now });
  }
  listFolders(): Promise<MailFolder[]> {
    const allMail: MailFolder = { path: 'Archive', specialUse: 'archive', catchAll: true };
    return Promise.resolve([...FOLDERS, ...(this.kind === 'gmail' ? [allMail] : [])]);
  }
  listSince(folder: MailFolder, cursor?: SyncCursor) {
    const from = Number(cursor?.value ?? 0);
    const here = folder.catchAll
      ? [...this.held.entries()].flatMap(([path, mails]) => mails.map((m) => ({ ...m, path })))
      : this.held.get(folder.path)!.map((m) => ({ ...m, path: folder.path }));
    const item = (m: Mail & { path: string }): MailItem => ({
      messageId: m.noId ? '' : `<${m.name}@example.org>`,
      folder,
      keywords: m.path === 'Concepten' ? ['$draft', '$seen'] : ['$seen'],
      receivedAt: new Date(this.kind === 'microsoft' ? m.began : m.written).toISOString(),
      ...(this.kind === 'microsoft' && m.path === 'Concepten' ? { changedAt: new Date(m.written).toISOString() } : {}),
      sourceRef: this.ref(folder.path, m.id),
    });
    const removed = cursor ? this.gone.filter((m) => m.path === folder.path && m.seq > from).map((m) => m.ref) : [];
    return Promise.resolve({
      items: here.filter((m) => m.n > from).map(item),
      nextCursor: { value: String(this.seq) },
      ...(this.kind === 'microsoft'
        ? removed.length > 0
          ? { removed }
          : {}
        : { alsoHere: here.filter((m) => m.n <= from && !m.noId).map((m) => `<${m.name}@example.org>`) }),
    });
  }
  fetch(item: MailItem): Promise<RawMessage> {
    const id = Number(item.sourceRef.split(/[:-]/).at(-1));
    const mail = [...this.held.values()].flat().find((m) => m.id === id)!;
    this.fetched.push(mail.name);
    const messageId = mail.noId ? '' : `Message-ID: <${mail.name}@example.org>\r\n`;
    return Promise.resolve({ item, rfc822: new TextEncoder().encode(`${messageId}Subject: ${mail.name}\r\n\r\n${mail.text}`) });
  }
}

/** A new account that says what was written in it, and where. */
class NewMailbox extends MemoryTarget {
  readonly written: string[] = [];
  /** Refuses everything while this is set. */
  shut = false;
  override async upsertEmail(...asked: Parameters<MemoryTarget['upsertEmail']>): ReturnType<MemoryTarget['upsertEmail']> {
    if (this.shut) throw new Error('not now');
    const answer = await super.upsertEmail(...asked);
    const [, raw] = asked;
    if (answer.created) this.written.push(`${raw.item.folder.path}: ${new TextDecoder().decode(raw.rfc822).split('\r\n\r\n')[1]}`);
    return answer;
  }
}

function journey(kind: Kind) {
  const old = new OldMailbox(kind);
  const target = new NewMailbox();
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const run = (more: Partial<ReconcileDeps>) =>
    runShadowPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      source: old,
      target,
      ledger,
      cursors,
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
      now: () => old.now,
      ...more,
    });
  return {
    old,
    target,
    ledger,
    /** A pass that came by itself, and one that somebody pressed *Sync now* for. */
    byItself: (more: Partial<ReconcileDeps> = {}) => run({ draftsRest: true, ...more }),
    asked: () => run({}),
    after: (ms: number) => (old.now += ms),
    deletions: () => ledger.listDeletions(TENANT, MAPPING, 'email'),
  };
}

describe.each<[string, Kind]>([
  ['an ordinary mail server', 'imap'],
  ['Microsoft', 'microsoft'],
  ['Gmail', 'gmail'],
])('a draft, at %s', (_name, kind) => {
  it('waits while somebody writes it, and arrives once with its last words a day after the last of them', async () => {
    const { old, target, byItself, after } = journey(kind);
    old.writes('to-jan', 'Dear Jan, I');
    expect(await byItself()).toMatchObject({ created: 0, draftsWaiting: 1 });
    after(20 * HOUR);
    old.writes('to-jan', 'Dear Jan, I wanted to say');
    after(20 * HOUR);
    // Begun forty hours ago, and written to twenty hours ago.
    expect(await byItself()).toMatchObject({ created: 0, draftsWaiting: 1 });
    after(4 * HOUR + MINUTE);
    const pass = await byItself();
    expect(pass.created).toBe(1);
    expect(pass.draftsWaiting).toBeUndefined();
    expect(target.written).toEqual(['Concepten: Dear Jan, I wanted to say']);
    expect(await byItself()).toMatchObject({ created: 0 });
    expect(target.size()).toBe(1);
  });

  it('goes along as it stands when a person asks for the pass', async () => {
    const { old, target, byItself, asked } = journey(kind);
    old.writes('to-jan', 'Dear Jan, I');
    await byItself();
    const pass = await asked();
    expect(pass).toMatchObject({ created: 1 });
    expect(pass.draftsWaiting).toBeUndefined();
    expect(target.written).toEqual(['Concepten: Dear Jan, I']);
    // It has its copy, so nothing waits for its writer any more.
    old.writes('to-jan', 'Dear Jan, I wanted');
    expect((await byItself()).draftsWaiting).toBeUndefined();
    expect(target.written).toHaveLength(1);
  });

  it('that is written in again after its copy was made keeps that one copy, and arrives once it is sent', async () => {
    const { old, target, byItself, after } = journey(kind);
    old.writes('to-jan', 'Dear Jan, I');
    after(25 * HOUR);
    await byItself();
    for (const words of ['Dear Jan, I wanted', 'Dear Jan, I wanted to say']) {
      old.writes('to-jan', words);
      after(25 * HOUR);
      await byItself();
    }
    expect(target.written).toEqual(['Concepten: Dear Jan, I']);
    old.sends('to-jan');
    await byItself();
    expect(target.written).toEqual(['Concepten: Dear Jan, I', 'Verzonden: Dear Jan, I wanted to say']);
  });

  it('that somebody asked for and the new account refused is tried again by the next pass, rested or not', async () => {
    const { old, target, byItself, asked } = journey(kind);
    old.writes('to-jan', 'Dear Jan, I');
    target.shut = true;
    await asked();
    target.shut = false;
    expect(await byItself()).toMatchObject({ created: 1 });
    expect(target.written).toEqual(['Concepten: Dear Jan, I']);
  });

  it('that is sent before it rested arrives as it was sent, and nowhere else', async () => {
    const { old, target, byItself, after, deletions } = journey(kind);
    old.writes('to-jan', 'Dear Jan, I');
    await byItself();
    after(HOUR);
    old.writes('to-jan', 'Dear Jan, I wanted to say that it is done.');
    old.sends('to-jan');
    expect(await byItself()).toMatchObject({ created: 1 });
    after(30 * HOUR);
    await byItself();
    expect(target.written).toEqual(['Verzonden: Dear Jan, I wanted to say that it is done.']);
    expect(await deletions()).toEqual([]);
  });

  it('that is thrown away before it rested never arrives, and is no deletion to decide on', async () => {
    const { old, target, byItself, after, deletions } = journey(kind);
    old.writes('to-jan', 'Dear Jan, I');
    await byItself();
    old.throwsAway('to-jan');
    after(30 * HOUR);
    await byItself();
    expect(target.written).toEqual([]);
    expect(await deletions()).toEqual([]);
  });

  it('keeps nobody else waiting: older drafts and new mail go at once', async () => {
    const { old, target, byItself, after } = journey(kind);
    old.writes('to-mum', 'Dear mum,');
    after(3 * 24 * HOUR);
    old.writes('to-jan', 'Dear Jan, I');
    old.receives('from-piet');
    expect(await byItself()).toMatchObject({ created: 2, draftsWaiting: 1 });
    expect(target.written.sort()).toEqual(['Concepten: Dear mum,', 'INBOX: hello']);
    // Nothing happens in the old account from here on, and the one that waited still arrives.
    after(25 * HOUR);
    expect(await byItself()).toMatchObject({ created: 1 });
    expect(target.written).toContain('Concepten: Dear Jan, I');
    expect(target.size()).toBe(3);
  });

  it('without a Message-ID waits as well, and is not downloaded for it', async () => {
    const { old, target, byItself, after } = journey(kind);
    old.writes('to-jan', 'Dear Jan, I', { noId: true });
    expect(await byItself()).toMatchObject({ created: 0, draftsWaiting: 1 });
    expect(old.fetched).toEqual([]);
    after(25 * HOUR);
    await byItself();
    await byItself();
    expect(target.written).toEqual(['Concepten: Dear Jan, I']);
  });

  it('does not keep the last 90 days from being in', async () => {
    const { old, byItself } = journey(kind);
    old.writes('to-jan', 'Dear Jan, I');
    const since = new Date(START - 90 * 24 * HOUR);
    expect(await byItself({ window: { since, only: false } })).toMatchObject({ windowComplete: true, draftsWaiting: 1 });
  });

  it('is left behind with its folder, and waits for nothing, when that is what its owner chose', async () => {
    const { old, target, byItself } = journey(kind);
    old.writes('to-jan', 'Dear Jan, I');
    const pass = await byItself({ excludeSpecialUse: ['drafts', 'archive'] });
    expect(pass.draftsWaiting).toBeUndefined();
    expect(target.written).toEqual([]);
  });

  it('waits only where a folder of drafts is read: All Mail alone would never show it again', async () => {
    const { old, target, byItself } = journey(kind);
    old.writes('to-jan', 'Dear Jan, I');
    const pass = await byItself({ excludeSpecialUse: ['drafts'] });
    expect(pass.draftsWaiting).toBeUndefined();
    expect(target.written).toEqual(kind === 'gmail' ? ['Archive: Dear Jan, I'] : []);
  });
});

describe('at Gmail, a letter that a filter archives', () => {
  it('stands in All Mail alone, is nobody’s draft, and is copied at once', async () => {
    const { old, target, byItself } = journey('gmail');
    old.writes('to-jan', 'Dear Jan, I');
    old.receives('newsletter', 'no label');
    expect(await byItself()).toMatchObject({ created: 1, draftsWaiting: 1 });
    expect(target.written).toEqual(['Archive: hello']);
  });
});

describe('when a draft was last written to', () => {
  const at = (receivedAt: string, changedAt?: string) => wasJustWrittenTo({ receivedAt, ...(changedAt ? { changedAt } : {}) }, START);
  const iso = (ms: number) => new Date(START + ms).toISOString();

  it('is within the last day, to the minute', () => {
    expect(at(iso(-A_DRAFT_RESTS_MS + MINUTE))).toBe(true);
    expect(at(iso(-A_DRAFT_RESTS_MS))).toBe(false);
    expect(at(iso(0))).toBe(true);
  });
  it('is its last change, where the server says one', () => {
    expect(at(iso(-40 * HOUR), iso(-HOUR))).toBe(true);
    expect(at(iso(-HOUR), iso(-40 * HOUR))).toBe(false);
  });
  it('never waits for a clock that is wrong', () => {
    // A server a few minutes ahead of us is in order.
    expect(at(iso(5 * MINUTE))).toBe(true);
    expect(at(iso(400 * 24 * HOUR))).toBe(false);
    expect(at('not a date')).toBe(false);
  });
});
