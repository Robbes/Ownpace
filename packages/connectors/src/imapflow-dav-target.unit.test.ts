// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * `ImapFlowDavMailTarget` against a fake imapflow client (workplan 0032 T2).
 *
 * The parity harness compares this writer with the proven one against a real
 * server. These tests do what that cannot: make the dangerous answers
 * REACHABLE ON DEMAND — a server without UIDPLUS, a MOVE the server refuses, an
 * EXPUNGE it accepts and ignores, a mailbox recreated under us.
 *
 * The headline is the first block. **imapflow's `messageDelete` silently falls
 * back to a bare EXPUNGE when the server lacks UIDPLUS** — its own source reads
 * `byUid = options.uid && hasCapability(connection, 'UIDPLUS')` — and a bare
 * EXPUNGE removes every message in the mailbox that anyone has flagged
 * `\Deleted`, including ones another client flagged and never committed. That
 * is data nobody in this product ever looked at. The capability is therefore
 * checked HERE, before the call, and these tests fail the moment that check is
 * removed.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { TargetEntry, RawMessage } from '@openmig/shared';
import { contentHash } from '@openmig/shared';
import {
  HostInsideOurNetwork,
  refuseInternalAddresses,
  type ResolveAll,
} from '@openmig/shared/reachable-host';

/** One message in the fake server. */
interface FakeMsg {
  uid: number;
  messageId?: string;
  /** Of its `Date:` line, as imapflow reads it in the envelope. */
  date?: Date;
  size?: number;
  source?: Buffer;
  flags?: string[];
}

let boxes: Map<string, FakeMsg[]>;
let mailboxFlags: Map<string, Set<string>>;
let uidValidity: bigint;
let capabilities: Set<string>;
let calls: string[];
/** Mailboxes that the server will not open, by the code of its answer. */
const notOpened = new Map<string, string>();
/** Mailboxes with a numbering of their own, where a test says so. */
const numberedOtherwise = new Map<string, number>();
let nextUid: number;
/** APPENDUID support: when false, `append` returns no uid. */
let appendReturnsUid: boolean;
/** The arrival time each `append` was given (its fourth argument), in order. */
let appendDates: Array<Date | string | undefined>;
/** Make messageMove / messageDelete report refusal by return value. */
let moveSucceeds: boolean;
let deleteSucceeds: boolean;
/** Leave the message in place even though the server said OK. */
let removalIsALie: boolean;
let failNext: { count: number; error: Error } | null;
/** Set to make connect() itself throw, e.g. a certificate refusal. */
let connectError: Error | null = null;
/** The 'error' handler the writer registered on the LAST client, if any. */
let lastErrorHandler: ((err: Error) => void) | undefined;
/** Make the FETCH itself fail, which is a different branch from the lock. */
let failFetch: Error | null;
/**
 * Make `search` give a NON-ANSWER after `afterCalls` real ones.
 *
 * imapflow returns `undefined` when no mailbox is selected and `false` when the
 * SEARCH came back empty-handed. Neither shape can be produced by seeding
 * messages, so without this knob the only path a presence check has is the
 * happy one — which is how `undefined` went unnoticed through all of 1.x.
 */
let searchNonAnswer: { value: false | undefined; afterCalls: number } | null;
/** What `exists` was when each mailbox was first SELECTed — see getMailboxLock. */
let selectedExists: Map<string, number>;
/**
 * The PERMANENTFLAGS each mailbox's SELECT answers, when it answers any
 * (workplan 0171 §5.3). Absent, the fake sends none, which RFC 3501 reads as
 * every flag kept.
 */
let permanentFlags: Map<string, Set<string>>;
/** The options the LAST client was built with: where it connects, and its TLS name. */
let lastOptions: Record<string, unknown> | undefined;

vi.mock('imapflow', () => {
  class FakeImapFlow {
    mailbox: unknown = false;
    capabilities = new Map<string, boolean>();
    public readonly options: Record<string, unknown>;
    constructor(options: Record<string, unknown>) {
      this.options = options;
      lastOptions = options;
    }
    on(event: string, handler: (err: Error) => void): void {
      calls.push(`on(${event})`);
      if (event === 'error') lastErrorHandler = handler;
    }
    async connect(): Promise<void> {
      calls.push('connect');
      if (connectError) throw connectError;
      for (const c of capabilities) this.capabilities.set(c, true);
    }
    async noop(): Promise<void> {}
    async logout(): Promise<void> {
      calls.push('logout');
    }
    close(): void {
      calls.push('close');
    }
    async list(options?: { statusQuery?: { uidValidity?: boolean } }) {
      calls.push('list');
      maybeFail();
      return [...boxes.keys()].map((path) => ({
        path,
        name: path.split('/').pop(),
        flags: mailboxFlags.get(path) ?? new Set<string>(),
        ...(options?.statusQuery?.uidValidity && !notOpened.has(path) ? { status: { path, uidValidity: BigInt(numberedOtherwise.get(path) ?? uidValidity) } } : {}),
      }));
    }
    async mailboxCreate(path: string) {
      calls.push(`mailboxCreate(${path})`);
      const created = !boxes.has(path);
      if (created) boxes.set(path, []);
      return { path, created };
    }
    async getMailboxLock(path: string) {
      calls.push(`lock(${path})`);
      maybeFail();
      // As imapflow says it, after a LIST that does not name the folder either.
      if (!boxes.has(path)) throw Object.assign(new Error(`NONEXISTENT ${path}`), { responseStatus: 'NO', mailboxMissing: true });
      if (notOpened.has(path)) throw Object.assign(new Error('Command failed'), { responseStatus: 'NO', serverResponseCode: notOpened.get(path), responseText: 'not now' });
      // **`exists` IS A SNAPSHOT FROM SELECT TIME, and this fake now says so.**
      // imapflow does not re-SELECT a mailbox that is already open, so
      // `client.mailbox.exists` keeps the count from the FIRST select for the
      // life of the selection. The earlier fake refreshed it on every lock,
      // which made a stale-`exists` short-circuit look correct in every unit
      // test — and the parity harness then found it against a real Stalwart on
      // its first run. A fake that is kinder than the library cannot catch what
      // the library does.
      if (!selectedExists.has(path)) selectedExists.set(path, boxes.get(path)!.length);
      this.mailbox = {
        path,
        uidValidity: numberedOtherwise.get(path) ?? uidValidity,
        uidNext: nextUid,
        exists: selectedExists.get(path),
        ...(permanentFlags.has(path) ? { permanentFlags: permanentFlags.get(path) } : {}),
      };
      return { path, release: () => calls.push(`release(${path})`) };
    }
    async fetchAll(range: string, query: Record<string, unknown>, options?: Record<string, unknown>) {
      const box = (this.mailbox as { path: string }).path;
      calls.push(`fetchAll(${box},${range},${Object.keys(query).sort().join('+')},uid=${String(options?.uid ?? false)})`);
      if (failFetch) throw failFetch;
      return (boxes.get(box) ?? []).map((m) => ({
        uid: m.uid,
        ...(query.envelope ? { envelope: { messageId: m.messageId, ...(m.date ? { date: m.date } : {}) } } : {}),
        ...(query.size ? { size: m.size } : {}),
      }));
    }
    async fetchOne(seq: string, query: Record<string, unknown>, _o: Record<string, unknown>) {
      const box = (this.mailbox as { path: string }).path;
      calls.push(`fetchOne(${box},${seq})`);
      const m = (boxes.get(box) ?? []).find((x) => String(x.uid) === seq);
      if (!m) return false;
      return { uid: m.uid, ...(query.source ? { source: m.source } : {}), ...(query.envelope ? { envelope: { messageId: m.messageId, ...(m.date ? { date: m.date } : {}) } } : {}) };
    }
    async append(path: string, content: Buffer, flags?: string[], idate?: Date | string) {
      calls.push(`append(${path},[${(flags ?? []).join(',')}])`);
      appendDates.push(idate);
      const uid = nextUid++;
      const text = content.toString('utf8');
      const messageId = /Message-ID:\s*([^\r\n]+)/i.exec(text)?.[1]?.trim().replace(/[<>]/g, '');
      const date = /^Date:\s*([^\r\n]+)/im.exec(text)?.[1];
      const box = boxes.get(path) ?? [];
      boxes.set(path, box);
      box.push({
        uid,
        ...(messageId ? { messageId } : {}),
        ...(date ? { date: new Date(date) } : {}),
        size: content.byteLength,
        source: content,
        flags,
      });
      return { destination: path, ...(appendReturnsUid ? { uid } : {}) };
    }
    async search(query: { uid?: string }, _o: Record<string, unknown>) {
      const box = (this.mailbox as { path: string }).path;
      calls.push(`search(${box},uid=${String(query.uid)})`);
      if (searchNonAnswer) {
        if (searchNonAnswer.afterCalls > 0) searchNonAnswer.afterCalls--;
        else return searchNonAnswer.value;
      }
      const uid = Number(query.uid);
      return (boxes.get(box) ?? []).filter((m) => m.uid === uid).map((m) => m.uid);
    }
    /** `UID STORE +FLAGS`: the flags set, every other flag kept. */
    async messageFlagsAdd(range: string, flags: string[], options: { uid?: boolean }) {
      calls.push(`messageFlagsAdd(${range},[${flags.join(',')}],uid=${String(options.uid ?? false)})`);
      const box = (this.mailbox as { path: string }).path;
      const m = (boxes.get(box) ?? []).find((x) => String(x.uid) === range);
      if (m) m.flags = [...new Set([...(m.flags ?? []), ...flags])];
      return true;
    }
    /** `UID STORE -FLAGS`: the flags taken off, every other flag kept. */
    async messageFlagsRemove(range: string, flags: string[], options: { uid?: boolean }) {
      calls.push(`messageFlagsRemove(${range},[${flags.join(',')}],uid=${String(options.uid ?? false)})`);
      const box = (this.mailbox as { path: string }).path;
      const m = (boxes.get(box) ?? []).find((x) => String(x.uid) === range);
      if (m) m.flags = (m.flags ?? []).filter((f) => !flags.includes(f));
      return true;
    }
    async messageMove(range: string, destination: string, _o: Record<string, unknown>) {
      calls.push(`messageMove(${range}->${destination})`);
      if (!moveSucceeds) return false;
      if (removalIsALie) return { path: 'x', destination };
      const from = (this.mailbox as { path: string }).path;
      const box = boxes.get(from) ?? [];
      const i = box.findIndex((m) => String(m.uid) === range);
      if (i >= 0) {
        const [m] = box.splice(i, 1);
        (boxes.get(destination) ?? boxes.set(destination, []).get(destination)!).push(m!);
      }
      return { path: from, destination };
    }
    async messageDelete(range: string, _o: Record<string, unknown>) {
      // The real one computes `byUid = options.uid && hasCapability('UIDPLUS')`
      // and issues a BARE EXPUNGE otherwise. Recorded so a test can assert this
      // is never reached without the capability.
      calls.push(`messageDelete(${range})`);
      if (!deleteSucceeds) return false;
      if (removalIsALie) return true;
      const from = (this.mailbox as { path: string }).path;
      const box = boxes.get(from) ?? [];
      const i = box.findIndex((m) => String(m.uid) === range);
      if (i >= 0) box.splice(i, 1);
      return true;
    }
  }
  return { ImapFlow: FakeImapFlow };
});

function maybeFail(): void {
  if (failNext && failNext.count > 0) {
    failNext.count--;
    throw failNext.error;
  }
}

const { ImapFlowDavMailTarget } = await import('./imapflow-dav-target.ts');

function target() {
  return new ImapFlowDavMailTarget({
    host: 'imap.test',
    port: 993,
    tls: true,
    username: 'target@dev.local',
    password: 'pw',
  });
}

function rawMessage(id = 'msg-1@dev.local', body = 'hello'): RawMessage {
  const bytes = new TextEncoder().encode(
    [`Message-ID: <${id}>`, 'From: a@dev.local', 'To: b@dev.local', '', body].join('\r\n'),
  );
  return { rfc822: bytes } as unknown as RawMessage;
}

beforeEach(() => {
  boxes = new Map([['INBOX', []]]);
  mailboxFlags = new Map([['INBOX', new Set(['\\HasNoChildren'])]]);
  uidValidity = 42n;
  capabilities = new Set(['UIDPLUS']);
  calls = [];
  nextUid = 1;
  appendReturnsUid = true;
  appendDates = [];
  moveSucceeds = true;
  deleteSucceeds = true;
  removalIsALie = false;
  failNext = null;
  failFetch = null;
  searchNonAnswer = null;
  connectError = null;
  lastErrorHandler = undefined;
  selectedExists = new Map();
  permanentFlags = new Map();
  lastOptions = undefined;
});

// =======================================================================
// 1. THE HEADLINE: a bare EXPUNGE is never issued
// =======================================================================

describe('removal never widens into a bare EXPUNGE', () => {
  beforeEach(() => {
    boxes.set('INBOX', [{ uid: 7, messageId: 'm@dev.local' }]);
  });

  it('REFUSES to expunge on a server without UIDPLUS, and does not call messageDelete', async () => {
    capabilities = new Set(); // no UIDPLUS
    // No \Trash mailbox either, so expunge is the only route — and it is closed.
    // An answer and no error (workplan 0190): whoever pressed, or has it counted, is told why it stays.
    expect(await target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' })).toEqual({ othersWouldGo: true });

    // THE ASSERTION THAT MATTERS. imapflow's `messageDelete` would have issued
    // a bare EXPUNGE here — removing every \Deleted-flagged message in the
    // mailbox, including ones another client flagged and never committed. The
    // refusal has to happen BEFORE the call, so reaching the call at all is the
    // failure.
    expect(calls.some((c) => c.startsWith('messageDelete'))).toBe(false);
    // And the message is still there.
    expect(boxes.get('INBOX')).toHaveLength(1);
  });

  it('REFUSES to move to the bin on a server with neither MOVE nor UIDPLUS, where messageMove ends in that same call', async () => {
    // What the library sends there is in `a-letter-that-would-take-others-along.unit.test.ts`, by the library itself.
    capabilities = new Set();
    boxes.set('Prullenbak', []);
    mailboxFlags.set('Prullenbak', new Set(['\\Trash']));
    for (const onlyLook of [true, false]) {
      expect(await target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42', onlyLook })).toEqual({ othersWouldGo: true });
    }
    expect(calls.some((c) => c.startsWith('messageMove') || c.startsWith('messageDelete'))).toBe(false);
    expect(boxes.get('INBOX')).toHaveLength(1);
  });

  it.each([
    ['MOVE', ['MOVE'], 'binned'],
    ['IMAP4rev2 alone, which has both in it', ['IMAP4rev2'], 'binned'],
    ['IMAP4rev2 beside the one before it, which is then spoken', ['IMAP4rev1', 'IMAP4rev2'], undefined],
  ] as const)('goes by the rule that the library goes by: %s', async (_what, says, kind) => {
    capabilities = new Set(says);
    boxes.set('Prullenbak', []);
    mailboxFlags.set('Prullenbak', new Set(['\\Trash']));
    expect(await target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' })).toEqual(kind ? { kind } : { othersWouldGo: true });
  });

  it('expunges by UID when the server supports UIDPLUS', async () => {
    const result = await target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' });
    expect(result.kind).toBe('deleted');
    expect(calls).toContain('messageDelete(7)');
    expect(boxes.get('INBOX')).toHaveLength(0);
  });

  it('prefers the bin, found by RFC 6154 flag rather than by name', async () => {
    // Named in Dutch on purpose: a `/trash/i` match finds none of "Prullenbak",
    // "Deleted Items" or "[Gmail]/Bin", and the failure is silent — no bin
    // found means the message is expunged outright, turning a recoverable
    // removal into an unrecoverable one.
    boxes.set('Prullenbak', []);
    mailboxFlags.set('Prullenbak', new Set(['\\Trash']));

    const result = await target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' });
    expect(result.kind).toBe('binned');
    expect(calls).toContain('messageMove(7->Prullenbak)');
    expect(boxes.get('Prullenbak')).toHaveLength(1);
  });
});

// =======================================================================
// 2. imapflow reports failure by RETURN VALUE, not by throwing
// =======================================================================

describe('a refused removal is never recorded as a success', () => {
  beforeEach(() => {
    boxes.set('INBOX', [{ uid: 7, messageId: 'm@dev.local' }]);
  });

  it('surfaces a MOVE the server refused', async () => {
    boxes.set('Trash', []);
    mailboxFlags.set('Trash', new Set(['\\Trash']));
    moveSucceeds = false;
    await expect(target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' })).rejects.toThrow(/refused to move/);
  });

  it('surfaces an EXPUNGE the server refused', async () => {
    // imapflow's expunge command catches its own error, logs a warning and
    // returns false. A caller that ignores that records a removal that never
    // happened.
    deleteSucceeds = false;
    await expect(target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' })).rejects.toThrow(
      /refused to expunge/,
    );
  });

  it('refuses to record a removal the server accepted and did not perform', async () => {
    // A server can accept a MOVE, answer OK, and leave the message where it
    // was. Without the read-back the ledger tombstones a copy still sitting on
    // the target, and nothing ever looks again — the row says it was removed,
    // so verification does not expect it either.
    boxes.set('Trash', []);
    mailboxFlags.set('Trash', new Set(['\\Trash']));
    removalIsALie = true;
    await expect(target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' })).rejects.toThrow(
      /accepted but the message is still there/,
    );
  });

  it('refuses when the presence check itself got no answer, and removes nothing', async () => {
    // imapflow returns `undefined` from `search` when no mailbox is selected.
    // That is NOT "the message is gone" — nothing was checked at all. Reading
    // it as absence would make `removeItem` report "already gone" for a message
    // still sitting on the target, tombstoning a copy nobody looks at again.
    //
    // imapflow 1.x declared the return `number[] | false` while already
    // returning `undefined` here, so a `=== false` guard fell through to
    // `undefined.includes` and threw an unreadable TypeError instead.
    searchNonAnswer = { value: undefined, afterCalls: 0 };
    await expect(target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' })).rejects.toThrow(
      /UID search in INBOX was refused, so presence could not be checked/,
    );
    expect(calls.some((c) => c.startsWith('messageMove') || c.startsWith('messageDelete'))).toBe(
      false,
    );
  });

  it('refuses when the SEARCH came back empty-handed, and removes nothing', async () => {
    searchNonAnswer = { value: false, afterCalls: 0 };
    await expect(target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' })).rejects.toThrow(
      /UID search in INBOX was refused, so presence could not be checked/,
    );
    expect(calls.some((c) => c.startsWith('messageMove') || c.startsWith('messageDelete'))).toBe(
      false,
    );
  });

  it('refuses to record a removal whose read-back got no answer', async () => {
    // The pre-check answers, the EXPUNGE goes through, and then the read-back
    // cannot say whether the message left. Recording a tombstone on that is the
    // same silent, permanent loss the read-back exists to prevent.
    searchNonAnswer = { value: undefined, afterCalls: 1 };
    await expect(target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' })).rejects.toThrow(
      /UID search in INBOX was refused, so presence could not be checked/,
    );
    expect(calls.some((c) => c.startsWith('messageDelete'))).toBe(true);
  });
});

// =======================================================================
// 3. The UID is a weak handle: mailbox scope and UIDVALIDITY
// =======================================================================

describe('the guards around a UID', () => {
  beforeEach(() => {
    boxes.set('INBOX', [{ uid: 7, messageId: 'm@dev.local' }]);
  });

  it('refuses to remove without a mailbox rather than guessing INBOX', async () => {
    // A UID only identifies a message within one mailbox. Guessing would remove
    // message number N from the inbox because number N in some other folder was
    // deleted on the source.
    await expect(target().removeItem('7')).rejects.toThrow(/no mailbox was supplied/);
    expect(calls.some((c) => c.startsWith('messageDelete'))).toBe(false);
  });

  it('refuses a non-numeric targetId', async () => {
    await expect(target().removeItem('not-a-uid', { collection: 'INBOX' })).rejects.toThrow(
      /is not a UID/,
    );
  });

  it('refuses "0" and negatives, which are numbers but never UIDs', async () => {
    // Found by mutation on 2026-08-07, the only survivor of seven against this
    // method: relaxing `uid <= 0` to a bare integer check. `'not-a-uid'` was
    // covered; `'0'` was not, and they take different branches of the same
    // condition.
    //
    // `"0"` is not hypothetical here. `upsertEmail` recorded the literal string
    // "0" as `targetId` for every mail item ever migrated until 2026 — it read
    // `Email/import`'s created map by our own creation-id key instead of the
    // server's `.id` — and it went unnoticed until ADR-0024's apply path fed
    // one back to a real Stalwart. A ledger written during that window still
    // holds those rows. RFC 3501 §2.3.1.1 makes UIDs strictly positive, so on
    // IMAP a "0" is the one value guaranteed to name nothing, and this is where
    // it has to stop rather than reaching `messageMove`.
    for (const bad of ['0', '-1', '-0']) {
      await expect(
        target().removeItem(bad, { collection: 'INBOX' }),
        bad,
      ).rejects.toThrow(/is not a UID/);
    }
    // Nothing was touched on the way to refusing.
    expect(calls.some((c) => c.startsWith('messageDelete') || c.startsWith('messageMove'))).toBe(
      false,
    );
    expect(boxes.get('INBOX')).toHaveLength(1);
  });

  it('THROWS on a UIDVALIDITY change rather than reporting a conflict', async () => {
    await expect(
      target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '41' }),
    ).rejects.toThrow(/has been recreated since/);
    // Deliberately not `conflicted`: that word tells the operator "somebody
    // edited your copy", which is a specific and here FALSE explanation. This
    // is a stale handle.
    expect(boxes.get('INBOX')).toHaveLength(1);
  });

  it('removes nothing for a row that recorded no UIDVALIDITY (workplan 0149 T3)', async () => {
    // It compared only when one was recorded, and removed without one. A UID
    // alone cannot be trusted to name the message we wrote: without the
    // UIDVALIDITY it was issued under, a recreated mailbox is invisible.
    const result = await target().removeItem('7', { collection: 'INBOX' });

    expect(result).toEqual({ unversioned: true });
    expect(boxes.get('INBOX')).toHaveLength(1);
    expect(
      calls.filter((c) => c.startsWith('messageMove') || c.startsWith('messageDelete')),
      'nothing moved to the bin, nothing expunged',
    ).toHaveLength(0);
  });

  it('reports no removal — not a success — for a UID that is already gone', async () => {
    boxes.set('INBOX', []);
    const result = await target().removeItem('7', { collection: 'INBOX', expectedTargetVersion: '42' });
    // The ledger row then still says the item is on the target, which §20
    // surfaces as `missingOnTarget`. Loud and correctable beats a tombstone
    // recorded for something this never touched.
    expect(result).toEqual({});
  });

  it('takes a UID that is gone as removed when the caller says that counts, as the removal itself would have left it', async () => {
    // Our own earlier try took it and could not be written down (2026-12-24).
    const gone = { collection: 'INBOX', expectedTargetVersion: '42', goneCounts: true };
    boxes.set('INBOX', []);
    expect(await target().removeItem('7', gone)).toEqual({ kind: 'deleted' });
    boxes.set('Prullenbak', []);
    mailboxFlags.set('Prullenbak', new Set(['\\Trash']));
    expect(await target().removeItem('7', gone)).toEqual({ kind: 'binned' });
    expect(calls.filter((c) => c.startsWith('messageMove') || c.startsWith('messageDelete'))).toHaveLength(0);

    // And one that is still there is removed, as ever.
    boxes.set('INBOX', [{ uid: 7, messageId: 'm@dev.local' }]);
    expect(await target().removeItem('7', gone)).toEqual({ kind: 'binned' });
    expect(calls).toContain('messageMove(7->Prullenbak)');
  });

  it('records UIDVALIDITY as decimal text, not as a bigint literal', async () => {
    const result = await target().upsertEmail('INBOX', rawMessage(), ['$seen']);
    // imapflow types it as a bigint; a `42n` reaching the ledger would compare
    // unequal to the `42` the other writer records, and every later removal
    // would refuse with a stale-handle error.
    expect(result.targetVersion).toBe('42');
  });
});

// =======================================================================
// 4. Writing: adoption, APPENDUID, and never guessing a UID
// =======================================================================

describe('upsertEmail', () => {
  it('appends a new message and takes its UID from APPENDUID', async () => {
    const result = await target().upsertEmail('INBOX', rawMessage(), ['$seen', '$flagged']);
    expect(result.created).toBe(true);
    expect(result.targetId).toBe('1');
    expect(calls).toContain('append(INBOX,[\\Seen,\\Flagged])');
  });

  it("writes the message with the source's arrival time, not the moment of copying", async () => {
    // Its Date: line disagrees, so this also shows which of the two wins.
    const bytes = new TextEncoder().encode(
      ['Message-ID: <dated@dev.local>', 'Date: Mon, 1 Jun 2026 10:00:00 +0000', 'From: a@dev.local', '', 'x'].join('\r\n'),
    );
    const raw = { item: { receivedAt: '2009-09-18T19:35:00.000Z' }, rfc822: bytes } as unknown as RawMessage;
    await target().upsertEmail('INBOX', raw, ['$seen']);
    expect(appendDates).toHaveLength(1);
    expect(appendDates[0]).toBeInstanceOf(Date);
    expect((appendDates[0] as Date).toISOString()).toBe('2009-09-18T19:35:00.000Z');
  });

  it("falls back to the message's Date: line when the source gave no time", async () => {
    const bytes = new TextEncoder().encode(
      ['Message-ID: <undated@dev.local>', 'Date: Fri, 18 Sep 2009 21:35:00 +0200', 'From: a@dev.local', '', 'x'].join('\r\n'),
    );
    await target().upsertEmail('INBOX', { rfc822: bytes } as unknown as RawMessage, []);
    expect((appendDates[0] as Date).toISOString()).toBe('2009-09-18T19:35:00.000Z');
  });

  it("leaves the time to the server when there is none to give", async () => {
    await target().upsertEmail('INBOX', rawMessage('timeless@dev.local'), []);
    expect(appendDates).toEqual([undefined]);
  });

  it('adopts on a second pass instead of appending a duplicate', async () => {
    const t = target();
    await t.upsertEmail('INBOX', rawMessage(), ['$seen']);
    const again = await t.upsertEmail('INBOX', rawMessage(), ['$seen']);
    // A duplicate is a SUCCESSFUL write nobody notices until a mailbox is twice
    // its size — hard rule 1.
    expect(again.created).toBe(false);
    expect(again.adopted).toBe(true);
    expect(boxes.get('INBOX')).toHaveLength(1);
  });

  /** SEVERAL EMAILS WITH ONE MESSAGE-ID, as a scanner makes them: each was sent at another moment (0092 T17). */
  describe('of several with one Message-ID', () => {
    const scan = (n: number): RawMessage => ({ rfc822: new TextEncoder().encode(`Message-ID: <scan@printer>\r\nDate: Tue, 01 Sep 2026 10:00:0${n} +0000\r\n\r\npage ${n}`) }) as RawMessage;
    const SENT = Date.UTC(2026, 8, 1, 10, 0, 0) / 1000;

    it('writes each beside the others, and finds each again: by this connection, and by one that read nothing yet', async () => {
      const t = await target();
      const made = [];
      for (const n of [1, 2, 3]) made.push(await t.upsertEmail('INBOX', scan(n), []));
      expect(made.map(({ targetId, created }) => [targetId, created])).toEqual([['1', true], ['2', true], ['3', true]]);
      for (const again of [t, await target()]) {
        for (const n of [3, 1, 2]) expect(await again.upsertEmail('INBOX', scan(n), [])).toMatchObject({ targetId: String(n), created: false, adopted: true });
      }
      expect(boxes.get('INBOX')).toHaveLength(3);
    });

    it('finds the one that it wrote where the server gives no number for it', async () => {
      const t = await target();
      await t.upsertEmail('INBOX', scan(1), []);
      appendReturnsUid = false;
      expect(await t.upsertEmail('INBOX', scan(2), [])).toMatchObject({ targetId: '2', created: true });
    });

    it('writes one that somebody took away once more, though another is there', async () => {
      const t = await target();
      for (const n of [1, 2]) await t.upsertEmail('INBOX', scan(n), []);
      boxes.get('INBOX')!.shift();
      expect(await t.upsertEmail('INBOX', scan(1), [])).toMatchObject({ targetId: '3', created: true });
    });

    it('takes one that says no date for the one that is there, which is all that can be known', async () => {
      const t = await target();
      await t.upsertEmail('INBOX', scan(1), []);
      expect(await t.upsertEmail('INBOX', rawMessage('<scan@printer>'), [])).toMatchObject({ targetId: '1', adopted: true });
    });

    it('a copy says when it was sent, and nothing where its number names nothing there any more, or another one', async () => {
      const t = await target();
      boxes.set('Scans', []);
      await t.upsertEmail('INBOX', scan(4), []);
      await t.upsertEmail('Scans', scan(5), []);
      const at = { expectedTargetVersion: String(uidValidity) };
      const copies = [
        { mailboxId: 'Scans', targetId: '2', ...at },
        { mailboxId: 'INBOX', targetId: '9', ...at },
        { mailboxId: 'INBOX', targetId: '1', expectedTargetVersion: '41' }, // The mailbox was made anew.
        { mailboxId: 'INBOX', targetId: '1' }, // The row does not say of which mailbox the number is.
        { mailboxId: 'Gone', targetId: '1', ...at },
        { mailboxId: 'INBOX', targetId: '1', ...at },
      ];
      expect(await t.sentAtOfCopies(copies), 'in the order they are asked in').toEqual([SENT + 5, undefined, undefined, undefined, undefined, SENT + 4]);
      const entries: Array<number | undefined> = [];
      for await (const { sentAt } of t.listEntries()) entries.push(sentAt);
      expect(entries).toEqual([SENT + 4, SENT + 5]);
    });
  });

  it('of two copies of one email the one with the lowest number is found, in whatever order they are listed', async () => {
    boxes.set('INBOX', [5, 2, 9].map((uid) => ({ uid, messageId: 'twice@home', date: new Date(1000) })));
    expect(await (await target()).findByNaturalKey('INBOX', '<twice@home>')).toBe('2');
  });

  it('a mailbox that is not for this account to look into, or does not open any more, says nothing of its copies, and one that is busy is asked again', async () => {
    boxes.set('Closed', [{ uid: 1, messageId: 'scan@printer', date: new Date(1000) }]);
    const t = await target();
    const ask = () => t.sentAtOfCopies([{ mailboxId: 'Closed', targetId: '1', expectedTargetVersion: String(uidValidity) }]);
    expect(await ask()).toEqual([1]);
    try {
      for (const code of ['NOPERM', '', 'SERVERBUG', 'LIMIT']) {
        notOpened.set('Closed', code);
        expect(await ask(), code).toEqual([undefined]);
      }
      for (const code of ['UNAVAILABLE', 'INUSE']) {
        notOpened.set('Closed', code);
        await expect(ask(), code).rejects.toThrow('not now');
      }
      // One that opens, and does not give what is in it.
      notOpened.clear();
      failFetch = Object.assign(new Error('Command failed'), { responseStatus: 'NO', responseText: 'Input/output error' });
      expect(await ask()).toEqual([undefined]);
      failFetch = Object.assign(new Error('Command failed'), { responseStatus: 'NO', serverResponseCode: 'UNAVAILABLE', responseText: 'not now' });
      await expect(ask()).rejects.toThrow('not now');
    } finally {
      notOpened.clear();
      failFetch = null;
    }
  });

  it('a copy of which the row does not say the mailbox, as none did before alpha.57, is the one with its number and its Message-ID where they are numbered so', async () => {
    try {
      boxes.set('INBOX', [{ uid: 1, messageId: 'hello@home', date: new Date(1000) }, { uid: 2, messageId: 'scan@printer', date: new Date(2000) }]);
      boxes.set('Sent', [{ uid: 1, messageId: 'answer@home', date: new Date(3000) }, { uid: 2, messageId: 'scan@printer', date: new Date(4000) }]);
      boxes.set('Anew', [{ uid: 1, messageId: 'hello@home', date: new Date(5000) }]);
      numberedOtherwise.set('Anew', 7);
      const t = await target();
      const copy = (targetId: string, naturalKey?: string, its = String(uidValidity)) => ({ targetId, expectedTargetVersion: its, ...(naturalKey ? { naturalKey } : {}) });
      calls = [];
      const sent = await t.sentAtOfCopies([copy('1', '<hello@home>'), copy('1', 'answer@home'), copy('1', 'gone@home'), copy('1', 'hello@home', '7'), copy('1', 'hello@home', '8'), copy('1'), copy('2', 'scan@printer')]);
      expect(sent, 'the last one is there twice, and nobody can say which of them it is').toEqual([1, 3, undefined, 5, undefined, undefined, undefined]);
      await t.sentAtOfCopies([copy('1', 'hello@home')]);
      expect(calls.filter((call) => call === 'list'), 'the mailboxes are asked for once').toHaveLength(1);
    } finally {
      numberedOtherwise.clear();
    }
  });

  it('a whole mailbox is asked when its emails were sent in lines that a server takes', async () => {
    boxes.set('INBOX', Array.from({ length: 450 }, (_, n) => ({ uid: n + 1, messageId: `${n}@home`, date: new Date(n * 1000) })));
    const t = await target();
    calls = [];
    const sent = await t.sentAtOfCopies(Array.from({ length: 450 }, (_, n) => ({ mailboxId: 'INBOX', targetId: String(n + 1), expectedTargetVersion: String(uidValidity) })));
    expect(sent).toEqual(Array.from({ length: 450 }, (_, n) => n));
    expect(calls.filter((call) => call.startsWith('fetchAll')).map((call) => call.split(',').length - 3)).toEqual([200, 200, 50]);
    expect(calls.at(-1), 'and the mailbox is free again').toBe('release(INBOX)');
  });

  it('falls back to a COMPLETE rescan when the server gives no APPENDUID', async () => {
    appendReturnsUid = false;
    const result = await target().upsertEmail('INBOX', rawMessage(), []);
    expect(result.created).toBe(true);
    expect(result.targetId).toBe('1');
  });

  it('refuses to guess a UID when the rescan cannot find what it just wrote', async () => {
    appendReturnsUid = false;
    // A message with no Message-ID header at all: appended, unfindable.
    const raw = { rfc822: new TextEncoder().encode('From: a\r\n\r\nno id') } as unknown as RawMessage;
    // Caught before the append, in fact — but the point stands either way: the
    // recorded id is what a later removal acts on, so guessing is not an option.
    await expect(target().upsertEmail('INBOX', raw, [])).rejects.toThrow(/No Message-ID found/);
  });

  it('refuses a Message-ID that is empty inside its brackets, rather than adopt another such message', async () => {
    // An outside, read-only check of 2026-12-01 (RSK-01 F23). `< >` was read
    // as a space, the lookup normalised that to nothing, and any message
    // already there whose own id normalised to nothing matched it: this one
    // would have been recorded as that one, and never written.
    boxes.set('INBOX', [{ uid: 3, messageId: ' ' }]);
    const raw = {
      rfc822: new TextEncoder().encode(['Message-ID: < >', 'From: a@dev.local', '', 'another'].join('\r\n')),
    } as unknown as RawMessage;

    await expect(target().upsertEmail('INBOX', raw, [])).rejects.toThrow(/No Message-ID found/);
    expect(boxes.get('INBOX')).toHaveLength(1);
  });

  // THE DEFECT 0171 §5.1 FOUND (workplan 0171 §5.3). The writer sent `\Seen`
  // whenever the flags were empty, so a message unread at the source with no
  // other flag landed READ, while an unread flagged one landed unread. Every
  // mail source reports read state (`MailItem.keywords`), so no flags is a
  // message the person has not read, and it lands unread; a source that cannot
  // tell lists `$seen` itself.
  it('writes a message unread at the source, with no other flag, unread', async () => {
    await target().upsertEmail('INBOX', rawMessage(), []);
    expect(calls).toContain('append(INBOX,[])');
    expect(calls.some((c) => c.startsWith('append(') && c.includes('Seen'))).toBe(false);
  });

  it('writes a read message read, and an unread flagged one unread and flagged', async () => {
    const t = target();
    await t.upsertEmail('INBOX', rawMessage('read@dev.local'), ['$seen']);
    await t.upsertEmail('INBOX', rawMessage('flagged@dev.local'), ['$flagged']);
    expect(calls).toContain('append(INBOX,[\\Seen])');
    expect(calls).toContain('append(INBOX,[\\Flagged])');
  });

  it("passes $Forwarded, $Junk and $NotJunk through where the mailbox keeps keywords", async () => {
    permanentFlags.set('INBOX', new Set(['\\Seen', '\\Flagged', '\\*']));
    await target().upsertEmail('INBOX', rawMessage(), ['$seen', '$forwarded', '$junk']);
    expect(calls).toContain('append(INBOX,[\\Seen,$Forwarded,$Junk])');
  });

  it('leaves the keywords off, and writes the flags, where the mailbox keeps none', async () => {
    // A server may refuse a whole APPEND over one keyword it does not keep.
    permanentFlags.set('INBOX', new Set(['\\Seen', '\\Flagged', '\\Answered', '\\Draft', '\\Deleted']));
    await target().upsertEmail('INBOX', rawMessage(), ['$seen', '$notjunk']);
    expect(calls).toContain('append(INBOX,[\\Seen])');
  });
});

// =======================================================================
// 4b. Keywords kept in step: STORE +FLAGS / -FLAGS by UID (workplan 0171)
// =======================================================================

describe('updateKeywords', () => {
  beforeEach(() => {
    boxes.set('INBOX', [{ uid: 5, messageId: 'a@dev.local', flags: ['\\Seen', '\\Answered'] }]);
  });

  it('sets what the source set and takes off what it took off, by UID, and keeps every other flag', async () => {
    await target().updateKeywords('INBOX', '5', { add: ['$flagged'], remove: ['$seen'] }, { expectedTargetVersion: '42' });
    expect(calls).toContain('messageFlagsAdd(5,[\\Flagged],uid=true)');
    expect(calls).toContain('messageFlagsRemove(5,[\\Seen],uid=true)');
    // `\Answered`, set by the person at the destination, is not named and stays.
    expect(boxes.get('INBOX')![0]!.flags).toEqual(['\\Answered', '\\Flagged']);
  });

  it('sends nothing for a change with nothing in it', async () => {
    await target().updateKeywords('INBOX', '5', { add: [], remove: [] }, { expectedTargetVersion: '42' });
    expect(calls.some((c) => c.startsWith('messageFlags'))).toBe(false);
  });

  it('refuses a row that recorded no UIDVALIDITY, and changes nothing', async () => {
    await expect(target().updateKeywords('INBOX', '5', { add: ['$flagged'], remove: [] })).rejects.toThrow(
      /no UIDVALIDITY was recorded/,
    );
    expect(calls.some((c) => c.startsWith('messageFlags'))).toBe(false);
  });

  // 0092 T29: the copy is not where it was written any more, and under this UID it never is again.
  // Thrown, each pass asked for it anew.
  it.each([
    ['its owner filed it elsewhere, or threw it away', 'INBOX', '6', '42'],
    ['its folder was made again since, so this UID names another message', 'INBOX', '5', '41'],
    ['its folder is not there any more', 'Werk', '5', '42'],
  ])('answers that the copy is out of reach, and changes nothing: %s', async (_why, mailbox, uid, version) => {
    // `$forwarded` asks the folder first which keywords it keeps.
    for (const add of [['$flagged'], ['$forwarded']] as const) {
      expect(await target().updateKeywords(mailbox, uid, { add: [...add], remove: [] }, { expectedTargetVersion: version })).toEqual({
        outOfReach: true,
      });
    }
    expect(calls.some((c) => c.startsWith('messageFlags'))).toBe(false);
    expect(boxes.get('INBOX')![0]!.flags).toEqual(['\\Seen', '\\Answered']);
  });

  it('throws when the folder cannot be opened for another reason: then the change is still owed', async () => {
    failNext = { count: 1, error: Object.assign(new Error('Command failed'), { responseStatus: 'NO', serverResponseCode: 'INUSE' }) };
    await expect(
      target().updateKeywords('INBOX', '5', { add: ['$flagged'], remove: [] }, { expectedTargetVersion: '42' }),
    ).rejects.toThrow(/Command failed/);
  });

  it('refuses a target id that is not a UID', async () => {
    await expect(
      target().updateKeywords('INBOX', 'email-1', { add: ['$seen'], remove: [] }, { expectedTargetVersion: '42' }),
    ).rejects.toThrow(/not a UID/);
  });

  it('leaves a keyword off where the mailbox keeps none, and still writes the flags', async () => {
    permanentFlags.set('INBOX', new Set(['\\Seen', '\\Flagged']));
    await target().updateKeywords('INBOX', '5', { add: ['$junk', '$flagged'], remove: [] }, { expectedTargetVersion: '42' });
    expect(calls).toContain('messageFlagsAdd(5,[\\Flagged],uid=true)');
  });
});

// =======================================================================
// 5. A failed lookup is never "not present"
// =======================================================================

describe('findByNaturalKey', () => {
  it('throws rather than reporting absence when the mailbox cannot be opened', async () => {
    failNext = { count: 1, error: new Error('connection reset') };
    // `upsertEmail` reads undefined as "append it", so a swallowed failure here
    // writes a duplicate.
    await expect(target().findByNaturalKey('INBOX', 'm@dev.local')).rejects.toThrow(
      /refusing to treat this as "not present"/,
    );
  });

  it('throws rather than reporting absence when the FETCH fails', async () => {
    // A SEPARATE BRANCH from the one above, and this test exists because a
    // mutation proved the difference mattered: swallowing the fetch failure as
    // "not present" passed all 26 tests, because the only lookup-failure test
    // was exercising the lock-acquisition catch and never reached this one.
    // That is the vacuous-pass shape this repo keeps finding, in a test written
    // to guard against exactly it — and it is only known because the mutation
    // was run rather than assumed.
    boxes.set('INBOX', [{ uid: 3, messageId: 'm@dev.local' }]);
    failFetch = new Error('server closed the connection mid-FETCH');
    await expect(target().findByNaturalKey('INBOX', 'm@dev.local')).rejects.toThrow(
      /refusing to treat this as "not present"/,
    );
  });

  it('does not let a failed lookup become a duplicate append', async () => {
    // The consequence, asserted end to end rather than left to inference: if
    // the lookup swallowed its failure, `upsertEmail` would read undefined as
    // "not on the target" and append a second copy of a message that is there.
    boxes.set('INBOX', [{ uid: 3, messageId: 'msg-1@dev.local' }]);
    failFetch = new Error('server closed the connection mid-FETCH');
    await expect(target().upsertEmail('INBOX', rawMessage(), [])).rejects.toThrow(/Lookup failed/);
    expect(boxes.get('INBOX')).toHaveLength(1);
    expect(calls.some((c) => c.startsWith('append'))).toBe(false);
  });

  it('matches regardless of angle brackets on either side', async () => {
    boxes.set('INBOX', [{ uid: 3, messageId: 'm@dev.local' }]);
    const t = target();
    expect(await t.findByNaturalKey('INBOX', 'm@dev.local')).toBe('3');
    // A ledger row can carry either form; a message that IS there reading as
    // absent gets appended again.
    expect(await t.findByNaturalKey('INBOX', '<m@dev.local>')).toBe('3');
  });

  it('finds a message appended AFTER the mailbox was selected while empty', async () => {
    // THE BUG THE PARITY HARNESS FOUND, as a unit test.
    //
    // `upsertEmail` selects the mailbox (to read UIDVALIDITY) while it is
    // still empty, then appends. imapflow does not re-SELECT an already-open
    // mailbox, so `client.mailbox.exists` is still 0 — and a short-circuit on
    // that value answers "not present" for a message that is right there,
    // which `upsertEmail` turns into a duplicate APPEND on the next pass.
    const t = target();
    const first = await t.upsertEmail('INBOX', rawMessage(), []);
    expect(first.created).toBe(true);

    // Same instance, same open mailbox, stale `exists`.
    expect(await t.findByNaturalKey('INBOX', 'msg-1@dev.local')).toBe(first.targetId);

    const again = await t.upsertEmail('INBOX', rawMessage(), []);
    expect(again.adopted).toBe(true);
    expect(boxes.get('INBOX')).toHaveLength(1);
  });

  it('scans by UID range, which is what makes an empty mailbox safe to fetch', async () => {
    // A sequence FETCH of `1:*` against an empty mailbox is an error on some
    // servers; a UID FETCH matching nothing returns no data (RFC 3501). That
    // is why there is no `exists` guard in front of it — the guard was the bug.
    expect(await target().findByNaturalKey('INBOX', 'nobody@dev.local')).toBeUndefined();
    expect(calls.some((c) => c.startsWith('fetchAll(INBOX,1:*') && c.includes('uid=true'))).toBe(true);
  });

  it('answers undefined only after a complete scan that matched nothing', async () => {
    boxes.set('INBOX', [{ uid: 3, messageId: 'other@dev.local' }]);
    expect(await target().findByNaturalKey('INBOX', 'm@dev.local')).toBeUndefined();
  });
});

// =======================================================================
// 6. Reindex refuses to key by UID
// =======================================================================

describe('listEntries', () => {
  it('carries the natural key and the size', async () => {
    boxes.set('INBOX', [{ uid: 3, messageId: 'm@dev.local', size: 120 }]);
    const entries: TargetEntry[] = [];
    for await (const e of target().listEntries('INBOX')) entries.push(e);
    expect(entries).toEqual([
      { naturalKey: 'm@dev.local', targetId: '3', mailboxId: 'INBOX', sizeBytes: 120 },
    ]);
  });

  it('refuses to key an entry by UID when the message has no Message-ID', async () => {
    boxes.set('INBOX', [{ uid: 3, size: 10 }]);
    // A UID-keyed ledger row can never match the message's real Message-ID, so
    // the next sync treats it as unknown and re-appends it — a duplicate
    // created by the reindex meant to prevent one.
    await expect(async () => {
      for await (const _ of target().listEntries('INBOX')) void _;
    }).rejects.toThrow(/refusing to key the entry by UID/);
  });

  it('refuses a partial view rather than skipping a mailbox it cannot read', async () => {
    boxes.set('Archive', []);
    mailboxFlags.set('Archive', new Set());
    failNext = { count: 2, error: new Error('SELECT failed') };
    await expect(async () => {
      for await (const _ of target().listEntries()) void _;
    }).rejects.toThrow(/refusing/);
  });
});

// =======================================================================
// 7. Verification
// =======================================================================

describe('contentHashFor', () => {
  it('hashes the stored bytes so §20 compares like with like', async () => {
    const raw = rawMessage();
    await target().upsertEmail('INBOX', raw, []);
    const hash = await target().contentHashFor({
      naturalKey: 'msg-1@dev.local',
      targetId: '1',
      mailboxId: 'INBOX',
    });
    expect(hash).toBe(contentHash(raw.rfc822));
  });

  it('reports unavailable rather than hashing nothing', async () => {
    boxes.set('INBOX', [{ uid: 3, messageId: 'm@dev.local' }]); // no source
    const hash = await target().contentHashFor({
      naturalKey: 'm@dev.local',
      targetId: '3',
      mailboxId: 'INBOX',
    });
    // Hashing zero bytes would produce a real-looking hash of nothing, and
    // verification would score it as a mismatch — reporting a healthy message
    // as corrupt.
    expect(hash).toBeUndefined();
  });
});

// =======================================================================
// 8. Mailboxes
// =======================================================================

describe('ensureMailbox', () => {
  it('returns an existing mailbox without creating it', async () => {
    expect(await target().ensureMailbox({ path: 'INBOX', name: 'INBOX', specialUse: 'inbox' })).toBe(
      'INBOX',
    );
    expect(calls.some((c) => c.startsWith('mailboxCreate'))).toBe(false);
  });

  it('creates a missing one and does not try to set a special-use flag', async () => {
    const name = await target().ensureMailbox({ path: 'Archive', name: 'Archive', specialUse: 'archive' });
    expect(name).toBe('Archive');
    expect(calls).toContain('mailboxCreate(Archive)');
    // RFC 6154 assigns special use at CREATE time or by server policy; there is
    // no command to attach one afterwards. The old writer once called a
    // `setFlags` that existed on nothing and logged a warning about a real
    // limitation produced by a call that was never going to work.
  });
});

/**
 * THE DESTINATION'S OWN ARCHIVE FOLDER (2026-11-24). Gmail's All Mail lands in
 * the collection `Archive`. On an IMAP destination that goes to the folder the
 * server marks `\Archive` (RFC 6154), whatever it is called, and a folder
 * called Archive is made only on a server that marks none. A removal opens the
 * same folder: it knows only the ledger's collection path, so both sides
 * resolve by that path.
 */
describe("the destination's own archive folder", () => {
  it('writes Archive into the folder the server marks \\Archive, and creates nothing', async () => {
    boxes.set('Archief', []);
    mailboxFlags.set('Archief', new Set(['\\HasNoChildren', '\\Archive']));

    const name = await target().ensureMailbox({ path: 'Archive', name: 'Archive', specialUse: 'archive' });

    expect(name).toBe('Archief');
    expect(calls.some((c) => c.startsWith('mailboxCreate'))).toBe(false);
    expect(boxes.has('Archive')).toBe(false);
  });

  it('creates a folder called Archive when the server marks none', async () => {
    boxes.set('Old mail', []);
    mailboxFlags.set('Old mail', new Set(['\\HasNoChildren']));

    const name = await target().ensureMailbox({ path: 'Archive', name: 'Archive', specialUse: 'archive' });

    expect(name).toBe('Archive');
    expect(calls).toContain('mailboxCreate(Archive)');
  });

  it("removes from the server's archive folder, the one the copy was written to", async () => {
    boxes.set('Archief', [{ uid: 7, messageId: 'm@dev.local' }]);
    mailboxFlags.set('Archief', new Set(['\\Archive']));

    const result = await target().removeItem('7', { collection: 'Archive', expectedTargetVersion: '42' });

    expect(result.kind).toBe('deleted');
    expect(calls).toContain('lock(Archief)');
    expect(calls).not.toContain('lock(Archive)');
    expect(boxes.get('Archief')).toHaveLength(0);
  });

  it('leaves Archive under a folder prefix as it is, as the JMAP role does', async () => {
    boxes.set('Archief', []);
    mailboxFlags.set('Archief', new Set(['\\Archive']));

    const name = await target().ensureMailbox({ path: 'Gmail/Archive', name: 'Archive', specialUse: 'archive' });

    expect(name).toBe('Gmail/Archive');
    expect(calls).toContain('mailboxCreate(Gmail/Archive)');
  });
});

// =======================================================================
// Certificate refusal names the knob (same treatment as the source)
// =======================================================================

describe('certificate verification', () => {
  it('has always verified by default, and now says which knob exists when it refuses', async () => {
    connectError = Object.assign(new Error('self-signed certificate'), {
      code: 'DEPTH_ZERO_SELF_SIGNED_CERT',
    });
    const err = await target().listEntries()[Symbol.asyncIterator]().next().then(
      () => undefined,
      (e: Error) => e,
    );
    expect(err).toBeDefined();
    expect(err!.message).toContain('"tlsVerify": false');
    // The original stays: recognising an error never replaces it (rule 9).
    expect(err!.message).toContain('self-signed certificate');
  });

  it('leaves an ordinary refused connection alone', async () => {
    connectError = new Error('connect ECONNREFUSED 127.0.0.1:993');
    await expect(target().listEntries()[Symbol.asyncIterator]().next()).rejects.toThrow(/ECONNREFUSED/);
    await expect(target().listEntries()[Symbol.asyncIterator]().next()).rejects.not.toThrow(/tlsVerify/);
  });
});

// =======================================================================
// A dying socket must not take the process with it (see the source's test)
// =======================================================================

describe('socket-level errors', () => {
  it('registers an error listener, and a fired error drops the CACHED client', async () => {
    // This writer HOLDS its connection between calls, so a socket dying while
    // idle is even more likely here than on the per-call source. The handler
    // must both absorb the event (no process crash) and un-cache the dead
    // client, or the next write goes into a corpse.
    const t = target();
    await t.listEntries()[Symbol.asyncIterator]().next();
    expect(lastErrorHandler).toBeDefined();

    const connectsBefore = calls.filter((c) => c === 'connect').length;
    expect(() =>
      lastErrorHandler!(Object.assign(new Error('write ECONNABORTED'), { code: 'ECONNABORTED' })),
    ).not.toThrow();

    // The next operation RECONNECTS rather than reusing the dead socket.
    await t.listEntries()[Symbol.asyncIterator]().next();
    const connectsAfter = calls.filter((c) => c === 'connect').length;
    expect(connectsAfter).toBe(connectsBefore + 1);
  });
});

// =======================================================================
// A container is not a mailbox to write into (2026-09-03)
// =======================================================================

/**
 * The writer's half of the defect the owner's Gmail exposed on the SOURCE
 * side. `ensureMailbox` reads this listing to decide whether a name already
 * exists, so a `\Noselect` container of the same name would answer "it does"
 * and hand the writer a name no SELECT can ever open — a migration that
 * reports a destination it cannot write to. The server's own LIST flag is the
 * only thing that says which it is.
 */
describe('a container is not a mailbox to write into', () => {
  it('creates the real mailbox even when a \\Noselect container carries the name', async () => {
    boxes.set('Archive', []);
    mailboxFlags.set('Archive', new Set(['\\HasChildren', '\\Noselect']));
    await target().ensureMailbox({ path: 'Archive', name: 'Archive', specialUse: 'normal' });
    expect(calls).toContain('mailboxCreate(Archive)');
  });

  it('still adopts a mailbox the server listed as selectable', async () => {
    boxes.set('Archive', []);
    await target().ensureMailbox({ path: 'Archive', name: 'Archive', specialUse: 'normal' });
    expect(calls).not.toContain('mailboxCreate(Archive)');
  });
});

// =======================================================================
// A host we are asked to reach (0136 T1)
// =======================================================================

describe('a host we are asked to reach (0136 T1)', () => {
  /**
   * The same as the IMAP source's: on managed, the typed host is resolved and
   * checked before anything is opened, and the writer connects to the checked
   * address with the typed name kept for TLS. With the rule off, as on the
   * appliance, the host goes through as typed.
   */
  let release: (() => void) | undefined;
  afterEach(() => {
    release?.();
    release = undefined;
  });
  const resolveTo =
    (address: string): ResolveAll =>
    async () => [{ address, family: 4 }];

  it('connects to the host as typed while the rule is off, as the appliance does', async () => {
    await target().connect();
    expect(lastOptions?.host).toBe('imap.test');
    expect(lastOptions).not.toHaveProperty('servername');
  });

  it('connects to the checked address, with the typed name kept for TLS', async () => {
    release = refuseInternalAddresses({ resolve: resolveTo('203.0.113.20') });
    await target().connect();
    expect(lastOptions?.host).toBe('203.0.113.20');
    expect(lastOptions?.servername).toBe('imap.test');
  });

  it('refuses a name that resolves inside our network, before any socket', async () => {
    release = refuseInternalAddresses({ resolve: resolveTo('192.168.7.7') });
    await expect(target().connect()).rejects.toBeInstanceOf(HostInsideOurNetwork);
    expect(lastOptions).toBeUndefined();
    expect(calls).not.toContain('connect');
  });
});
