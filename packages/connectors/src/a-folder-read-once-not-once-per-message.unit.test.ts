// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FOLDER READ ONCE, NOT ONCE PER MESSAGE (workplan 0006 §AD, an outside,
 * read-only check read on 2026-12-20).
 *
 * `ImapFlowDavMailTarget.findByNaturalKey` asked "is this Message-ID already
 * here?" by fetching the envelope of every message in the folder, and
 * `upsertEmail` asked it for every message it wrote. A first copy of n
 * messages into one folder read n(n-1)/2 envelopes: about fifty million for
 * ten thousand messages. Nothing was lost and nothing written twice; it was
 * only slow, and slower the further a copy got. The JMAP writer had the same
 * shape and keeps a snapshot of the account's keys (`keySnapshot` in
 * `jmap-target.ts`).
 *
 * Now the writer reads a folder once, per folder and connection, into a map of
 * Message-ID to UID, and keeps it current:
 *
 * - a UID the server reports for an APPEND (APPENDUID) goes into the map;
 * - a key the map does not hold is looked for among the messages newer than
 *   the newest one read, `UID FETCH <newest + 1>:*`, never the whole folder;
 * - a key it holds is confirmed by fetching that UID's own envelope first;
 * - a changed UIDVALIDITY means every UID held names another message, so the
 *   folder is read again from the start.
 *
 * Not by `SEARCH HEADER Message-ID`, which would ask the server to look:
 * workplan 0032 saw Stalwart's search miss a message that was there, and a
 * miss here is a duplicate.
 *
 * The fake below is held to what imapflow and the server do, where a kinder
 * fake would hide a defect: its lock is a queue, as imapflow's is, so two
 * lookups never run at once on one connection; and a UID set is read as RFC
 * 9051 §9 reads it, where `*` is the highest UID in the folder, so `51:*` in a
 * folder whose newest message is 50 still answers message 50. And a connection
 * knows of the messages it was told of: what another one put there is told at
 * the end of its own next command, as Dovecot does, or at a NOOP (0092 T38).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { RawMessage } from '@openmig/shared';

/** One message in the fake server. */
interface FakeMsg {
  uid: number;
  messageId?: string;
}

let boxes: Map<string, FakeMsg[]>;
let uidValidity: bigint;
let nextUid: number;
/** Whether APPEND answers APPENDUID (UIDPLUS); without it, no UID and no UIDVALIDITY. */
let appendUid: boolean;
/** Every UID FETCH, as `<mailbox> <uid set>`, in order. */
let reads: string[];
/** How many envelopes those fetches returned, in all. */
let envelopesRead: number;
/** When set, the next UID FETCH fails with it, whatever it asks. */
let failNextRead: Error | null;
/** How many times a connection asked to be told of what came in. */
let noops: number;
/** When set, runs once as an APPEND arrives, before it takes its UID: another client's delivery. */
let duringNextAppend: (() => void) | null;

/** The UIDs among `uids` that a UID set names (RFC 9051 §9: `*` is the highest UID, `a:b` is `b:a`). */
function namedBy(set: string, uids: number[]): Set<number> {
  const highest = uids.length === 0 ? undefined : Math.max(...uids);
  const named = new Set<number>();
  for (const part of set.split(',')) {
    const [from = '', to = from] = part.split(':');
    const a = from === '*' ? highest : Number(from);
    const b = to === '*' ? highest : Number(to);
    // `*` in an empty folder names no message.
    if (a === undefined || b === undefined) continue;
    for (const uid of uids) if (uid >= Math.min(a, b) && uid <= Math.max(a, b)) named.add(uid);
  }
  return named;
}

vi.mock('imapflow', () => {
  /** imapflow's lock queue: the next `getMailboxLock` waits until the last one is released. */
  let lockTail: Promise<void> = Promise.resolve();

  class FakeImapFlow {
    mailbox: unknown = false;
    capabilities = new Map<string, boolean>([['UIDPLUS', true]]);
    /** The UIDs this connection was told of, in the folder it has open. */
    private told = new Set<number>();
    private tell(path: string): void {
      this.told = new Set((boxes.get(path) ?? []).map((m) => m.uid));
    }
    async noop(): Promise<void> {
      noops += 1;
      this.tell((this.mailbox as { path: string }).path);
    }
    on(): void {}
    async connect(): Promise<void> {}
    async logout(): Promise<void> {}
    close(): void {}
    async list() {
      return [...boxes.keys()].map((path) => ({ path, name: path, flags: new Set<string>() }));
    }
    async getMailboxLock(path: string) {
      let release!: () => void;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      const before = lockTail;
      lockTail = before.then(() => held);
      await before;
      if (!boxes.has(path)) {
        release();
        throw new Error(`NONEXISTENT ${path}`);
      }
      const open = this.mailbox as { path?: string; uidValidity?: bigint };
      if (open.path !== path || open.uidValidity !== uidValidity) this.tell(path);
      this.mailbox = { path, uidValidity, uidNext: nextUid, exists: boxes.get(path)!.length };
      return { path, release };
    }
    async fetchAll(range: string, query: { envelope?: boolean }, options?: { uid?: boolean }) {
      const path = (this.mailbox as { path: string }).path;
      if (options?.uid !== true) throw new Error('this fake answers UID FETCH only');
      reads.push(`${path} ${range}`);
      if (failNextRead) {
        const failure = failNextRead;
        failNextRead = null;
        throw failure;
      }
      const box = (boxes.get(path) ?? []).filter((m) => this.told.has(m.uid));
      const named = namedBy(range, box.map((m) => m.uid));
      const answered = box
        .filter((m) => named.has(m.uid))
        .sort((x, y) => x.uid - y.uid)
        .map((m) => ({ uid: m.uid, ...(query.envelope ? { envelope: { messageId: m.messageId } } : {}) }));
      envelopesRead += answered.length;
      this.tell(path);
      return answered;
    }
    async append(path: string, content: Buffer) {
      const other = duringNextAppend;
      duringNextAppend = null;
      other?.();
      const uid = nextUid++;
      const messageId = /Message-ID:\s*([^\r\n]+)/i.exec(content.toString('utf8'))?.[1]?.trim().replace(/[<>]/g, '');
      boxes.get(path)!.push({ uid, ...(messageId ? { messageId } : {}) });
      this.tell(path);
      return { destination: path, ...(appendUid ? { uid, uidValidity } : {}) };
    }
  }
  return { ImapFlow: FakeImapFlow };
});

const { ImapFlowDavMailTarget } = await import('./imapflow-dav-target.ts');

function target(username = 'target@dev.local') {
  return new ImapFlowDavMailTarget({
    host: 'imap.test',
    port: 993,
    tls: true,
    username,
    password: 'pw',
  });
}

function raw(id: string): RawMessage {
  const bytes = new TextEncoder().encode([`Message-ID: <${id}>`, 'From: a@dev.local', 'To: b@dev.local', '', 'x'].join('\r\n'));
  return { rfc822: bytes } as unknown as RawMessage;
}

/** `count` messages already in INBOX, UIDs 1 to `count`. */
function seed(count: number): void {
  boxes.set('INBOX', Array.from({ length: count }, (_, i) => ({ uid: i + 1, messageId: `old-${i + 1}@dev.local` })));
  nextUid = count + 1;
}

/** Another client delivers a message: it takes the next UID, as any new message does. */
function deliver(messageId: string): number {
  const uid = nextUid++;
  boxes.get('INBOX')!.push({ uid, messageId });
  return uid;
}

/** How many times the whole of INBOX was fetched. */
function wholeFolderReads(): number {
  return reads.filter((r) => r === 'INBOX 1:*').length;
}

function copiesOf(messageId: string): number {
  return boxes.get('INBOX')!.filter((m) => m.messageId === messageId).length;
}

beforeEach(() => {
  boxes = new Map([['INBOX', []]]);
  uidValidity = 42n;
  nextUid = 1;
  appendUid = true;
  reads = [];
  envelopesRead = 0;
  failNextRead = null;
  duringNextAppend = null;
  noops = 0;
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T10:00:00Z') });
});
afterEach(() => vi.useRealTimers());
/** So much later on the clock. */
const later = (seconds: number): void => void vi.setSystemTime(Date.now() + seconds * 1000);

describe('a folder is read once, not once per message', () => {
  it('reads the folder once for 200 new messages, where it read it 200 times — the finding', async () => {
    seed(50);
    const t = target();
    for (let i = 1; i <= 200; i++) {
      const written = await t.upsertEmail('INBOX', raw(`new-${i}@dev.local`), []);
      expect(written).toMatchObject({ created: true, targetId: String(50 + i), targetVersion: '42' });
    }

    expect(wholeFolderReads()).toBe(1);
    // What was there once, then about one envelope a message: before, 50 + k
    // for the k-th, 29,900 in all.
    expect(envelopesRead).toBeLessThanOrEqual(50 + 2 * 200);
    const ids = boxes.get('INBOX')!.map((m) => m.messageId);
    expect(ids).toHaveLength(250);
    expect(new Set(ids).size).toBe(250);
  });

  it('reads it once when a pass writes four at a time, and writes nothing twice', async () => {
    seed(50);
    const t = target();
    const names = Array.from({ length: 40 }, (_, i) => `four-${i % 20}@dev.local`);
    for (let i = 0; i < names.length; i += 4) {
      await Promise.all(names.slice(i, i + 4).map((id) => t.upsertEmail('INBOX', raw(id), [])));
    }

    expect(wholeFolderReads()).toBe(1);
    for (let i = 0; i < 20; i++) expect(copiesOf(`four-${i}@dev.local`)).toBe(1);
  });

  it('finds what it just wrote by reading only the newer messages, on a server without UIDPLUS', async () => {
    seed(50);
    appendUid = false;
    const t = target();
    for (let i = 1; i <= 3; i++) {
      const written = await t.upsertEmail('INBOX', raw(`plain-${i}@dev.local`), []);
      expect(written).toMatchObject({ created: true, targetId: String(50 + i) });
    }
    expect(wholeFolderReads()).toBe(1);
  });
});

describe('what the folder held then is not trusted blindly now', () => {
  it('adopts a message another client added after the folder was read, and writes no second copy', async () => {
    seed(3);
    const t = target();
    await t.upsertEmail('INBOX', raw('first@dev.local'), []);
    const theirs = deliver('theirs@dev.local');
    later(10);

    const written = await t.upsertEmail('INBOX', raw('theirs@dev.local'), []);

    expect(written).toMatchObject({ created: false, adopted: true, targetId: String(theirs) });
    expect(copiesOf('theirs@dev.local')).toBe(1);
    expect(wholeFolderReads()).toBe(1);
  });

  it('sees at once what another pass of ours put there, and asks for news before every letter while that one writes (0092 T38)', async () => {
    seed(3);
    const [one, other] = [target('Two@dev.local'), target('two@DEV.local')];
    await one.upsertEmail('INBOX', raw('first@dev.local'), []);
    await other.upsertEmail('INBOX', raw('of-the-other@dev.local'), []);
    for (const id of ['a', 'b', 'c']) {
      expect(await one.upsertEmail('INBOX', raw(`${id}@dev.local`), [])).toMatchObject({ created: true });
      expect(await other.upsertEmail('INBOX', raw(`${id}@dev.local`), [])).toMatchObject({ created: false, adopted: true });
      expect(copiesOf(`${id}@dev.local`)).toBe(1);
    }
    expect(noops).toBe(8);
  });

  it('asks for news now and then while it writes alone, not before every letter', async () => {
    seed(3);
    const t = target('alone@dev.local');
    for (let i = 0; i < 60; i += 1) {
      await t.upsertEmail('INBOX', raw(`alone-${i}@dev.local`), []);
      later(1);
    }
    expect(noops).toBe(6);
  });

  it('writes a letter once when two passes come to it at the same moment', async () => {
    seed(3);
    const [one, other] = [target('both@dev.local'), target('both@dev.local')];
    const names = Array.from({ length: 30 }, (_, i) => `both-${i}@dev.local`);
    for (const id of names) await Promise.all([one, other].map((t) => t.upsertEmail('INBOX', raw(id), [])));
    for (const id of names) expect(copiesOf(id)).toBe(1);
  });

  it('adopts a message delivered between its lookup and its APPEND, below the UID the APPEND got', async () => {
    // Why the UID an APPEND reports moves nothing but its own key: taken as
    // "read up to here", it would hide the message delivered just before it.
    seed(3);
    const t = target();
    let theirs = 0;
    duringNextAppend = () => {
      theirs = deliver('theirs@dev.local');
    };
    const mine = await t.upsertEmail('INBOX', raw('mine@dev.local'), []);
    expect(Number(mine.targetId)).toBeGreaterThan(theirs);

    const written = await t.upsertEmail('INBOX', raw('theirs@dev.local'), []);

    expect(written).toMatchObject({ created: false, adopted: true, targetId: String(theirs) });
    expect(copiesOf('theirs@dev.local')).toBe(1);
  });

  it('takes no UID that now carries another Message-ID, even under the same UIDVALIDITY', async () => {
    // A server that broke the rule that a UID names one message for good.
    boxes.set('INBOX', [{ uid: 5, messageId: 'x@dev.local' }]);
    nextUid = 6;
    const t = target();
    expect(await t.findByNaturalKey('INBOX', 'x@dev.local')).toBe('5');
    boxes.set('INBOX', [{ uid: 5, messageId: 'y@dev.local' }]);

    const written = await t.upsertEmail('INBOX', raw('x@dev.local'), []);

    expect(written).toMatchObject({ created: true, targetId: '6' });
    expect(copiesOf('x@dev.local')).toBe(1);
  });

  it('writes a message again whose UID was removed since the folder was read', async () => {
    boxes.set('INBOX', [
      { uid: 1, messageId: 'a@dev.local' },
      { uid: 5, messageId: 'x@dev.local' },
    ]);
    nextUid = 6;
    const t = target();
    expect(await t.findByNaturalKey('INBOX', 'x@dev.local')).toBe('5');
    // Another client deletes it.
    boxes.set('INBOX', boxes.get('INBOX')!.filter((m) => m.uid !== 5));

    const written = await t.upsertEmail('INBOX', raw('x@dev.local'), []);

    expect(written).toMatchObject({ created: true, targetId: '6' });
    expect(copiesOf('x@dev.local')).toBe(1);
    // Asked about by its own UID, not by reading the folder again.
    expect(reads).toContain('INBOX 5');
    expect(wholeFolderReads()).toBe(1);
  });

  it('reads the folder again when its UIDVALIDITY changed, and takes no UID from before', async () => {
    boxes.set('INBOX', [
      { uid: 1, messageId: 'a@dev.local' },
      { uid: 2, messageId: 'b@dev.local' },
      { uid: 5, messageId: 'x@dev.local' },
    ]);
    nextUid = 6;
    const t = target();
    expect(await t.findByNaturalKey('INBOX', 'x@dev.local')).toBe('5');
    // The folder is removed and made again: its UIDs start over, and 5 names nothing.
    uidValidity = 43n;
    boxes.set('INBOX', [
      { uid: 1, messageId: 'x@dev.local' },
      { uid: 2, messageId: 'c@dev.local' },
    ]);
    nextUid = 3;

    const written = await t.upsertEmail('INBOX', raw('x@dev.local'), []);

    expect(written).toMatchObject({ created: false, adopted: true, targetId: '1', targetVersion: '43' });
    expect(copiesOf('x@dev.local')).toBe(1);
    expect(wholeFolderReads()).toBe(2);
  });
});

describe('a failed read still throws', () => {
  it('throws, and writes nothing, when the read for a key the folder did not hold fails', async () => {
    seed(3);
    const t = target();
    await t.upsertEmail('INBOX', raw('first@dev.local'), []);
    failNextRead = new Error('server closed the connection mid-FETCH');

    await expect(t.upsertEmail('INBOX', raw('second@dev.local'), [])).rejects.toThrow(
      /Lookup failed for Message-ID second@dev\.local in mailbox INBOX; refusing to treat this as "not present"/,
    );
    expect(copiesOf('second@dev.local')).toBe(0);
  });

  it('throws, and writes nothing, when the read that confirms a UID fails', async () => {
    boxes.set('INBOX', [{ uid: 5, messageId: 'x@dev.local' }]);
    nextUid = 6;
    const t = target();
    expect(await t.findByNaturalKey('INBOX', 'x@dev.local')).toBe('5');
    failNextRead = new Error('server closed the connection mid-FETCH');

    await expect(t.upsertEmail('INBOX', raw('x@dev.local'), [])).rejects.toThrow(/refusing to treat this as "not present"/);
    expect(copiesOf('x@dev.local')).toBe(1);
  });

  it('keeps nothing it read before a failure: the next lookup reads the folder again', async () => {
    seed(3);
    const t = target();
    await t.upsertEmail('INBOX', raw('first@dev.local'), []);
    failNextRead = new Error('server closed the connection mid-FETCH');
    await expect(t.findByNaturalKey('INBOX', 'second@dev.local')).rejects.toThrow(/Lookup failed/);
    reads = [];

    expect(await t.findByNaturalKey('INBOX', 'old-2@dev.local')).toBe('2');
    expect(reads).toEqual(['INBOX 1:*']);
  });
});
