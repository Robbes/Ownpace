// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * SCANS FROM ONE MAILBOX TO ANOTHER, WITH THE REAL IMAP SOURCE AND THE REAL IMAP WRITER (0092 T17, 2027-01-01).
 *
 * A scanner can give every scan one Message-ID, and the date in each tells them apart. Each part has its own tests. This is the
 * whole way, over one stand-in for imapflow that serves both accounts by the name one signs in with: what a pass copies and marks,
 * what its owner is asked and what a press takes, and then the check before the switch. That one lists the new account by
 * Message-ID. So it found one of three scans, called the other two missing, and nobody could have switched over.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, MESSAGE_IDS_OF_SEVERAL_KEY, oldMovesAskedKey, readMessageId } from '@openmig/shared';
import { runShadowPass } from '../../core/src/reconcile.ts';
import { applyDeletion } from '../../core/src/apply-deletion.ts';
import { MemoryCursorStore, MemoryLedger, verificationReaderOf } from '../../core/src/__testing__/memory.ts';
import { createRealVerificationDeps } from '../../core/src/verification-implementations.ts';
import { runVerification } from '../../core/src/verification.ts';

interface Msg { uid: number; source: Buffer; flags: Set<string>; modseq: bigint; internalDate: Date }
interface Box { validity: bigint; next: number; msgs: Msg[]; flags: Set<string> }
let accounts: Map<string, Map<string, Box>>;
let clock = 1n;
/** Whether a listing says when an email was sent. A release before alpha.61 did not look at it, in the old account or in the new one. */
let asksForDates = true;
/** What was read whole, and of whom. */
let fetches: string[] = [];

const box = (user: string, path: string, ...flags: string[]): Box => {
  const all = accounts.get(user) ?? new Map<string, Box>();
  accounts.set(user, all);
  const one = all.get(path) ?? { validity: 100n + BigInt(all.size), next: 1, msgs: [], flags: new Set(flags) };
  all.set(path, one);
  return one;
};
const put = (user: string, path: string, source: Buffer | string, ...flags: string[]): number => {
  const at = box(user, path);
  const uid = at.next++;
  at.msgs.push({ uid, source: Buffer.from(source as string), flags: new Set(flags), modseq: (clock += 1n), internalDate: new Date() });
  return uid;
};
const move = (user: string, from: string, uid: number, to: string): number => {
  const at = box(user, from);
  const one = at.msgs.find((m) => m.uid === uid)!;
  at.msgs = at.msgs.filter((m) => m !== one);
  const now = put(user, to, one.source, ...one.flags);
  box(user, to).msgs.at(-1)!.internalDate = one.internalDate;
  return now;
};
const mark = (user: string, path: string, uid: number, flag: string): void => {
  const one = box(user, path).msgs.find((m) => m.uid === uid)!;
  one.flags.add(flag);
  one.modseq = clock += 1n;
};
const numberAgain = (user: string, path: string): void => {
  const at = box(user, path);
  at.validity += 1n;
  at.next = 1;
  for (const one of at.msgs) one.uid = at.next++;
};
const idOf = (m: Msg): string => /^Message-ID:\s*([^\r\n]+)/im.exec(m.source.toString('latin1'))?.[1]?.trim() ?? '';
const dateOf = (m: Msg): Date => new Date(/^Date:\s*([^\r\n]+)/im.exec(m.source.toString('latin1'))![1]!);
const textOf = (m: Msg): string => m.source.toString('utf8').split('\r\n\r\n')[1]!;
const holds = (user: string, path: string): string[] => box(user, path).msgs.map((m) => `${textOf(m)}${m.flags.has('\\Seen') ? '*' : ''}`);

vi.mock('imapflow', () => {
  class Fake {
    mailbox: unknown = false;
    capabilities = new Map<string, boolean>([['UIDPLUS', true], ['CONDSTORE', true], ['MOVE', true]]);
    private readonly user: string;
    private open = '';
    constructor(options: { auth: { user: string } }) {
      this.user = options.auth.user;
    }
    on(): void {}
    async connect(): Promise<void> {}
    async noop(): Promise<void> {}
    async logout(): Promise<void> {}
    close(): void {}
    async list(options?: { statusQuery?: { uidValidity?: boolean } }) {
      const numbered = options?.statusQuery?.uidValidity === true;
      return [...accounts.get(this.user)!].map(([path, one]) => ({ path, name: path, delimiter: '/', flags: one.flags, ...(numbered ? { status: { path, uidValidity: one.validity } } : {}) }));
    }
    async mailboxCreate(path: string) {
      const created = !accounts.get(this.user)!.has(path);
      box(this.user, path);
      return { path, created };
    }
    async getMailboxLock(path: string) {
      if (path === '') throw Object.assign(new Error('Command failed'), { responseStatus: 'NO', serverResponseCode: 'CANNOT', responseText: 'Invalid mailbox name' });
      const one = accounts.get(this.user)!.get(path);
      if (!one) throw Object.assign(new Error(`NONEXISTENT ${path}`), { responseStatus: 'NO', mailboxMissing: true });
      this.open = path;
      const highest = one.msgs.reduce((most, m) => (m.modseq > most ? m.modseq : most), 1n);
      this.mailbox = { path, uidValidity: one.validity, uidNext: one.next, exists: one.msgs.length, highestModseq: highest };
      return { path, release: () => undefined };
    }
    async fetchAll(range: string, query: Record<string, unknown>, options?: { uid?: boolean }) {
      const { msgs } = accounts.get(this.user)!.get(this.open)!;
      const wanted = (uid: number): boolean =>
        options?.uid !== true ||
        range.split(',').some((part) => {
          const [from, to] = part.split(':');
          return to === undefined ? uid === Number(from) : uid >= Number(from) && (to === '*' || uid <= Number(to));
        });
      return msgs
        .filter((m) => wanted(m.uid))
        .map((m) => ({
          uid: m.uid,
          flags: new Set(m.flags),
          modseq: m.modseq,
          internalDate: m.internalDate,
          ...(query.envelope ? { envelope: { messageId: idOf(m), subject: 's', ...(asksForDates ? { date: dateOf(m) } : {}) } } : {}),
          ...(query.size ? { size: m.source.byteLength } : {}),
        }));
    }
    async fetchOne(uid: string) {
      fetches.push(`${this.user} ${this.open}:${uid}`);
      const one = accounts.get(this.user)!.get(this.open)!.msgs.find((m) => m.uid === Number(uid));
      return one ? { uid: one.uid, source: one.source, envelope: { messageId: idOf(one), date: dateOf(one) } } : false;
    }
    async append(path: string, content: Buffer, flags: string[] = []) {
      const uid = put(this.user, path, content, ...flags);
      return { destination: path, uid, uidValidity: box(this.user, path).validity };
    }
    async search(query: { uid?: string }) {
      return accounts.get(this.user)!.get(this.open)!.msgs.filter((m) => m.uid === Number(query.uid)).map((m) => m.uid);
    }
    async messageFlagsAdd(uid: string, flags: string[]) {
      for (const flag of flags) mark(this.user, this.open, Number(uid), flag);
      return true;
    }
    async messageFlagsRemove(uid: string, flags: string[]) {
      for (const flag of flags) box(this.user, this.open).msgs.find((m) => m.uid === Number(uid))!.flags.delete(flag);
      return true;
    }
    async messageMove(uid: string, to: string) {
      move(this.user, this.open, Number(uid), to);
      return { path: this.open, destination: to };
    }
    async messageDelete(uid: string) {
      const at = box(this.user, this.open);
      at.msgs = at.msgs.filter((m) => m.uid !== Number(uid));
      return true;
    }
  }
  return { ImapFlow: Fake };
});

const { ImapFlowSource } = await import('./imapflow-source.ts');
const { ImapFlowDavMailTarget } = await import('./imapflow-dav-target.ts');

const [OLD, NEW] = ['old@example.com', 'new@example.com'];
const TENANT = asTenantId('00920016-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00920016-e29b-41d4-a716-446655440002');
const sent = new Map<string, number>();
/** Each scan at a minute of its own. */
const scan = (page: string): string => {
  sent.set(page, sent.get(page) ?? sent.size);
  return `Message-ID: <scan@printer.example>\r\nDate: ${new Date(Date.UTC(2026, 11, 1) + sent.get(page)! * 60_000).toUTCString()}\r\nSubject: Scan\r\n\r\n${page}`;
};
const letter = (id: string, text: string): string => `Message-ID: <${id}@example.org>\r\nDate: Tue, 01 Dec 2026 10:00:00 +0000\r\nSubject: x\r\n\r\n${text}`;

function journey() {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const target = () => {
    const writer = new ImapFlowDavMailTarget({ host: 'imap.test', port: 993, tls: true, username: NEW, password: 'pw' });
    if (asksForDates) return writer;
    // The writer of a release before alpha.61 looked for the Message-ID alone, and for one email after the other.
    const write = writer.upsertEmail.bind(writer);
    let before: Promise<unknown> = Promise.resolve();
    writer.upsertEmail = (...asked) => {
      const answer = before.then(async () => {
        const there = await writer.findByNaturalKey(asked[0], readMessageId(asked[1].rfc822)!);
        return there === undefined ? write(...asked) : { targetId: there, created: false, adopted: true };
      });
      before = answer;
      return answer;
    };
    return writer;
  };
  const pass = async () => {
    const done = await runShadowPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      source: new ImapFlowSource({ host: 'imap.test', port: 993, tls: true, authType: 'PLAIN', auth: { user: OLD, password: 'pw' } } as never),
      target: target(),
      ledger,
      cursors,
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: () => Promise.resolve(true),
    });
    vi.setSystemTime(Date.now() + 20 * 60_000);
    return done;
  };
  const open = async () => (await ledger.listDeletions(TENANT, MAPPING, 'email')).filter(({ acknowledgedAt }) => acknowledgedAt === undefined);
  const press = (key: string) =>
    applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger, target: target(), stillTheAuthority: () => Promise.resolve(true) }, key);
  /** The check before the switch, over every letter. */
  const check = async () => {
    const said = await runVerification(
      createRealVerificationDeps({
        tenantId: TENANT,
        mappingId: MAPPING,
        config: { checksumSamplePercentage: 100, minSampleSize: 50, maxSampleSize: 1000, requiredMatchPercentage: 1, maxDiscrepancyPercentage: 0, verifyMail: true, verifyCalendar: false, verifyContacts: false, verifyFiles: false, verifyTasks: false },
        verificationReader: verificationReaderOf(ledger),
        targetReindexer: target(),
      } as never),
    );
    const { missingOnTarget, extraOnTarget, checksumMismatches, status } = said.mail as unknown as Record<string, unknown>;
    return { missingOnTarget, extraOnTarget, checksumMismatches, status, mayFinish: said.canProceedToCutover };
  };
  /** What came before this was the work of a release before alpha.61. */
  const update = async () => {
    asksForDates = true;
    await cursors.set(TENANT, MAPPING, oldMovesAskedKey('email'), { value: 'asked' });
    await cursors.forget(TENANT, MAPPING, MESSAGE_IDS_OF_SEVERAL_KEY);
  };
  return { pass, open, press, check, update, ledger };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T09:00:00Z') });
  accounts = new Map();
  asksForDates = true;
  fetches = [];
  sent.clear();
  box(OLD, 'INBOX', '\\Inbox');
  box(NEW, 'INBOX', '\\Inbox');
});

const ALL_IS_WELL = { missingOnTarget: 0, extraOnTarget: 0, checksumMismatches: 0, status: 'PASS', mayFinish: true };

describe('the scans of one scanner, from one real mailbox to another', () => {
  it('each arrive, are marked each by itself, and the check before the switch finds each of them', async () => {
    const [, two] = ['one', 'two', 'three'].map((page) => put(OLD, 'INBOX', scan(page)));
    put(OLD, 'INBOX', letter('lunch', 'an ordinary one'));
    const { pass, check } = journey();
    await pass();
    expect(holds(NEW, 'INBOX').sort()).toEqual(['an ordinary one', 'one', 'three', 'two']);
    mark(OLD, 'INBOX', two!, '\\Seen');
    put(OLD, 'INBOX', scan('four'));
    await pass();
    expect(holds(NEW, 'INBOX').sort()).toEqual(['an ordinary one', 'four', 'one', 'three', 'two*']);
    expect(await check()).toEqual(ALL_IS_WELL);
    fetches = [];
    await pass();
    expect(fetches, 'nothing is read on a quiet day').toEqual([]);
  });

  it('one that is thrown away is asked about, and a press takes that copy; the check counts the other two', async () => {
    box(OLD, 'Trash', '\\Trash');
    const [, two] = ['one', 'two', 'three'].map((page) => put(OLD, 'INBOX', scan(page)));
    const { pass, open, press, check } = journey();
    await pass();
    move(OLD, 'INBOX', two!, 'Trash');
    await pass();
    const lines = await open();
    expect(lines).toHaveLength(1);
    expect(await press(lines[0]!.naturalKeyHash)).toMatchObject({ ok: true });
    expect(holds(NEW, 'INBOX')).toEqual(['one', 'three']);
    for (let n = 0; n < 2; n += 1) await pass();
    expect([holds(NEW, 'INBOX'), await open()]).toEqual([['one', 'three'], []]);
    expect(await check()).toEqual(ALL_IS_WELL);
  });

  it('are found by a migration that is made anew, in whatever order they stand there, and what is lacking is copied', async () => {
    const [one] = ['one', 'two', 'three'].map((page) => put(OLD, 'INBOX', scan(page)));
    await journey().pass();
    // Somebody puts the first away in the old account, and back. So it comes last there. And the new account lost the third.
    box(OLD, 'Later');
    move(OLD, 'Later', move(OLD, 'INBOX', one!, 'Later'), 'INBOX');
    box(NEW, 'INBOX').msgs.pop();
    const { pass, check } = journey();
    await pass();
    expect(holds(NEW, 'INBOX')).toEqual(['one', 'two', 'three']);
    expect(await check()).toEqual(ALL_IS_WELL);
  });

  it('are found by the check where the new account gave one another number: by when it was sent', async () => {
    for (const page of ['one', 'two']) put(OLD, 'INBOX', scan(page));
    const { pass, check } = journey();
    await pass();
    box(NEW, 'Later');
    move(NEW, 'Later', move(NEW, 'INBOX', 1, 'Later'), 'INBOX');
    expect(holds(NEW, 'INBOX')).toEqual(['two', 'one']);
    expect(await check()).toEqual(ALL_IS_WELL);
  });

  it('one that the owner put in the new account themselves is no copy of another, and is not called missing', async () => {
    for (const page of ['one', 'two']) put(OLD, 'INBOX', scan(page));
    const { pass, check } = journey();
    await pass();
    put(NEW, 'INBOX', scan('their own'));
    expect(await check()).toEqual({ ...ALL_IS_WELL, extraOnTarget: 1, status: 'WARN' });
  });

  it('keep their copies where the old account numbers the folder again, and the next one is copied', async () => {
    const uids = ['1', '2', '3', '4'].map((page) => put(OLD, 'INBOX', scan(page)));
    const { pass, check } = journey();
    await pass();
    box(OLD, 'INBOX').msgs = box(OLD, 'INBOX').msgs.filter(({ uid }) => uid !== uids[0]);
    numberAgain(OLD, 'INBOX');
    await pass();
    put(OLD, 'INBOX', scan('5'));
    for (let n = 0; n < 2; n += 1) await pass();
    expect(holds(NEW, 'INBOX')).toEqual(['1', '2', '3', '4', '5']);
    expect(await check()).toEqual(ALL_IS_WELL);
  });
});

describe('an update from a release that knew an email by its Message-ID alone', () => {
  const before = async () => {
    for (const page of ['one', 'two', 'three']) put(OLD, 'INBOX', scan(page));
    box(OLD, 'Scans');
    put(OLD, 'Scans', scan('four'));
    put(OLD, 'INBOX', letter('lunch', 'an ordinary one'));
    asksForDates = false;
    const m = journey();
    for (let n = 0; n < 2; n += 1) await m.pass();
    expect([holds(NEW, 'INBOX'), holds(NEW, 'Scans')]).toEqual([['one', 'an ordinary one'], ['four']]);
    return m;
  };

  it('brings what that release passed by, each once, and the check finds all of them', async () => {
    const { pass, check, update, open } = await before();
    await update();
    for (let n = 0; n < 3; n += 1) await pass();
    expect([holds(NEW, 'INBOX').sort(), holds(NEW, 'Scans'), await open()]).toEqual([['an ordinary one', 'one', 'three', 'two'], ['four'], []]);
    expect(await check()).toEqual(ALL_IS_WELL);
    mark(OLD, 'Scans', 1, '\\Seen');
    await pass();
    expect([holds(NEW, 'INBOX').sort(), holds(NEW, 'Scans')]).toEqual([['an ordinary one', 'one', 'three', 'two'], ['four*']]);
  });

  it('also where a row does not say in which mailbox its copy is, as those from before alpha.57: that one is found by its numbering', async () => {
    const { pass, update, ledger, open } = await before();
    for (const [key, { targetCollection: _unknown, ...row }] of ledger.rows) ledger.rows.set(key, row);
    box(OLD, 'Trash', '\\Trash');
    move(OLD, 'INBOX', 1, 'Trash');
    await update();
    for (let n = 0; n < 3; n += 1) await pass();
    expect([holds(NEW, 'INBOX').sort(), holds(NEW, 'Scans')]).toEqual([['an ordinary one', 'one', 'three', 'two'], ['four']]);
    // So that the one that was thrown away is known to be the one that was copied, and its copy is asked about.
    expect((await open()).map(({ evidence }) => evidence)).toEqual(['trashed']);
  });
});
