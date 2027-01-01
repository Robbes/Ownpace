// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * TWO OLD ACCOUNTS WITH THE SAME MAIL, COPIED INTO ONE NEW ACCOUNT AT THE SAME TIME (0092 T38, 2027-01-01).
 *
 * Somebody forwarded their mail from one account to the other for years, and now brings both to a new one. Much of the mail
 * is in both. An organisation has two passes at once, so the two first copies run side by side. Each pass asked the new
 * account for a letter and then put it there, and between the two lies the letter's upload. The pass that is behind finds
 * what the other brought, so it is faster and catches up. From then on they kept pace, and both wrote.
 *
 * Two real passes here, and the real JMAP writer, over a server whose answers take their time. Without the turns
 * (`packages/shared/src/turns.ts`) 200 letters become more than 300. IMAP's writer is held to the same in
 * `packages/connectors/src/a-folder-read-once-not-once-per-message.unit.test.ts`, and both to real servers in
 * `two-old-accounts-at-once.integration.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, naturalKeyHash, type ReconcileResult } from '@openmig/shared';
import { mailAccountOverJmap, type Refusal } from '../../connectors/src/__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource, verificationReaderOf } from './__testing__/memory.ts';
import { runShadowPass } from './reconcile.ts';
import { createRealVerificationDeps } from './verification-implementations.ts';
import { runVerification } from './verification.ts';

const T = asTenantId('00920038-e29b-41d4-a716-446655440001');
const OLD = [asMappingId('00920038-e29b-41d4-a716-446655440002'), asMappingId('00920038-e29b-41d4-a716-446655440003')];
const SHARED = 200;

/** The same numbers on every run, for how long each thing takes. */
function numbers(seed: number): () => number {
  let at = seed;
  return () => (at = (at * 48271) % 2147483647) / 2147483647;
}
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(() => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  vi.useFakeTimers({ now: new Date('2027-01-01T10:00:00Z') });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Everything the two old accounts need: the new one, and a pass of each. */
function twoOldAccounts(login: string, random: () => number, refuses?: (method: string) => Refusal | undefined) {
  const server = mailAccountOverJmap({ login, onTheWay: () => wait(5 + random() * 25), ...(refuses ? { refuses } : {}) });
  vi.stubGlobal('fetch', server.fetch);
  const ledger = new MemoryLedger();
  for (const [n, id] of OLD.entries()) ledger.accountsOf.set(id, { from: `old-${n}`, to: 'new' });
  const target = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: login, password: 'pw' });
  const accounts = OLD.map((mappingId, n) => {
    const source = new MemorySource();
    const fetchOne = source.fetch.bind(source);
    source.fetch = async (item) => {
      await wait(20 + random() * 80);
      return fetchOne(item);
    };
    return {
      add: (folderPath: string, messageId: string): void =>
        source.add({
          folderPath,
          messageId,
          // Each account has the lines of the servers that the letter passed on its way there.
          rfc822: `Received: from a by mx${n}.mail.org; Fri, 1 Jan 2027 09:00:00 +0000\r\nMessage-ID: ${messageId}\r\nSubject: x\r\n\r\nbody\r\n`,
          ...(folderPath === 'Trash' ? { specialUse: 'trash' as const } : {}),
          ...(/^(?:inbox|postvak in)$/i.test(folderPath) ? { specialUse: 'inbox' as const } : {}),
        }),
      pass: (): Promise<ReconcileResult> =>
        runShadowPass({
          tenantId: T,
          mappingId,
          source,
          target: target(),
          ledger,
          cursors: new MemoryCursorStore(),
          concurrency: 4,
          excludeSpecialUse: [],
          sourceIsAuthorityOnExistence: true,
          stillTheAuthority: () => Promise.resolve(true),
        }),
      /** The check before the switch, which reads back every letter. */
      check: async () => {
        const config = { checksumSamplePercentage: 100, minSampleSize: 1, maxSampleSize: 1_000, requiredMatchPercentage: 0.99, maxDiscrepancyPercentage: 0.01 };
        const types = { verifyMail: true, verifyCalendar: false, verifyContacts: false, verifyFiles: false, verifyTasks: false };
        const { mail, canProceedToCutover } = await runVerification(
          createRealVerificationDeps({ tenantId: T, mappingId, config: { ...config, ...types }, verificationReader: verificationReaderOf(ledger), targetReindexers: { mail: target() } }),
        );
        return { ...mail, canProceedToCutover };
      },
    };
  });
  return { server, ledger, accounts };
}

/** Lets the clock run until it is done. */
async function untilDone<X>(work: Promise<X>): Promise<X> {
  let ended = false;
  const done = work.finally(() => (ended = true));
  done.catch(() => undefined);
  for (let seconds = 0; !ended && seconds < 600; seconds += 1) await vi.advanceTimersByTimeAsync(1_000);
  return done;
}

describe('two old accounts with the same mail, into one new account', () => {
  it.each([
    ['at the same moment', 0],
    ['the second a little later, which then catches up', 5_000],
  ])('bring every letter once: %s', async (_when, secondStartsAfter) => {
    const random = numbers(20270101 + secondStartsAfter);
    const { server, ledger, accounts } = twoOldAccounts(`at-once-${secondStartsAfter}@example.com`, random);
    const all = new Set<string>();
    for (const [n, account] of accounts.entries()) {
      for (let i = 0; i < SHARED; i += 1) {
        for (const messageId of [`<both-${i}@mail.org>`, ...(random() < 0.1 ? [`<own-${n}-${i}@mail.org>`] : [])]) {
          all.add(messageId);
          account.add('INBOX', messageId);
        }
      }
    }
    const [one, other] = await untilDone(Promise.all(accounts.map((account, n) => wait(n * secondStartsAfter).then(account.pass))));

    expect(server.holds()).toEqual([...all].sort());
    // Each letter of both was brought by one of the two passes, and the other found it there.
    expect(one!.created + other!.created).toBe(all.size);
    expect(one!.adopted + other!.adopted).toBe(SHARED);
    expect(Math.min(one!.created, other!.created)).toBeGreaterThan(0);
    for (let i = 0; i < SHARED; i += 20) {
      const rows = await Promise.all(OLD.map((mappingId) => ledger.find(T, mappingId, 'email', naturalKeyHash(`<both-${i}@mail.org>`))));
      expect(rows.map((row) => row?.status).sort()).toEqual(['adopted', 'copied']);
      expect(rows[0]?.targetId).toBe(rows[1]?.targetId);
    }
  });
});

describe('a letter that lies in another folder in each of the two old accounts', () => {
  const LETTERS = Array.from({ length: 40 }, (_, i) => `<both-${i}@mail.org>`).sort();

  it.each([
    ['Sent', 'sent', 'sent from the first to the second'],
    ['Trash', 'trash', 'kept in the second, and thrown away in the first, whose bin comes along'],
  ])('is in both folders of the new one: %s (%s, %s)', async (folder, mailbox, _what) => {
    const { server, accounts } = twoOldAccounts(`folders-${mailbox}@example.com`, numbers(99));
    for (const messageId of LETTERS) {
      accounts[0]!.add(folder, messageId);
      accounts[1]!.add('INBOX', messageId);
    }
    await untilDone(Promise.all(accounts.map((account) => account.pass())));
    expect(server.holds('inbox')).toEqual(LETTERS);
    expect(server.holds(mailbox)).toEqual(LETTERS);

    // And there it ends: another pass of each, which knows nothing of the ones before it in its cursors, writes nothing.
    for (const account of accounts) expect(await untilDone(account.pass())).toMatchObject({ created: 0 });
    expect(server.holds()).toHaveLength(2 * LETTERS.length);
  });

  // Microsoft calls the inbox of a Dutch account *Postvak IN*. What the first account brought has been filed by its owner since.
  it.each(['Postvak IN', 'Inbox', 'INBOX'])('does not come back where its owner filed it or threw it away before the second account came (%s)', async (inbox) => {
    const { server, accounts } = twoOldAccounts(`filed-since-${inbox.length}-${inbox.charCodeAt(1)}@example.com`, numbers(7));
    for (const messageId of LETTERS) {
      accounts[0]!.add(inbox, messageId);
      accounts[1]!.add('INBOX', messageId);
    }
    await untilDone(accounts[0]!.pass());
    for (const [n] of LETTERS.entries()) server.file(`E${n + 1}`, n % 2 === 0 ? 'junk' : 'trash');
    expect(await untilDone(accounts[1]!.pass())).toMatchObject({ created: 0, adopted: LETTERS.length });
    expect(server.holds()).toEqual(LETTERS);
  });
});

describe('the check before the switch, of each of the two', () => {
  const LETTERS = Array.from({ length: 20 }, (_, i) => `<both-${i}@mail.org>`);
  /** Twenty letters in both, in this folder of the first and in the inbox of the second, and eighty of each alone. */
  const brought = async (folder: string, atOnce: boolean) => {
    const made = twoOldAccounts(`check-${folder.toLowerCase()}-${atOnce}@example.com`, numbers(41));
    const { accounts } = made;
    for (const messageId of LETTERS) {
      accounts[0]!.add(folder, messageId);
      accounts[1]!.add('INBOX', messageId);
    }
    for (const [n, account] of accounts.entries()) for (let i = 0; i < 80; i += 1) account.add('INBOX', `<own-${n}-${i}@mail.org>`);
    if (atOnce) await untilDone(Promise.all(accounts.map((account) => account.pass())));
    else for (const account of accounts) await untilDone(account.pass());
    return { ...made, checks: () => untilDone(Promise.all(accounts.map((account) => account.check()))) };
  };

  it('holds each to its own copy, where the new account has one of both', async () => {
    const { checks } = await brought('Sent', true);
    for (const check of await checks()) {
      expect(check).toMatchObject({ sourceCount: 100, targetCount: 100, missingOnTarget: 0, extraOnTarget: 100, checksumMatches: 100, checksumMismatches: 0, canProceedToCutover: true });
      expect(check.cameAlong).toBeUndefined();
    }
  });

  it.each(['INBOX', 'Sent'])('calls it no fault of the second that the letters it found there are the first one’s (%s)', async (folder) => {
    const { checks } = await brought(folder, false);
    const [first, second] = await checks();
    expect(first).toMatchObject({ checksumMatches: 100, checksumMismatches: 0, canProceedToCutover: true });
    expect(second).toMatchObject({ targetCount: 100, missingOnTarget: 0, checksumMatches: 80, checksumMismatches: 0, checksumUnavailable: 20, cameAlong: 20, canProceedToCutover: true });
    expect(second!.issues).toContainEqual(expect.objectContaining({ id: 'CAME_ALONG_mail', severity: 'WARNING' }));
    expect(second!.issues.map(({ id }) => id)).not.toContain('CHECKSUM_UNAVAILABLE_mail');
  });

  it('still holds a copy that was spoiled against the one whose copy it is, and against the one that found it there', async () => {
    const { server, ledger, checks } = await brought('INBOX', false);
    const rows = await Promise.all(LETTERS.map((messageId) => ledger.find(T, OLD[0]!, 'email', naturalKeyHash(messageId))));
    for (const row of rows) server.spoil(row!.targetId);
    const [first, second] = await checks();
    expect(first).toMatchObject({ status: 'FAIL', checksumMismatches: 20, canProceedToCutover: false });
    expect(second).toMatchObject({ status: 'FAIL', checksumMismatches: 20, canProceedToCutover: false });
    expect(second!.cameAlong).toBeUndefined();
  });

  it('holds a migration that was made anew to the bytes of the copies it finds, which were its own', async () => {
    const { server, ledger, accounts } = twoOldAccounts('made-anew@example.com', numbers(43));
    for (const messageId of LETTERS) accounts[0]!.add('INBOX', messageId);
    await untilDone(accounts[0]!.pass());
    for (const n of [5, 9]) server.spoil((await ledger.find(T, OLD[0]!, 'email', naturalKeyHash(LETTERS[n]!)))!.targetId);
    ledger.clear();
    expect(await untilDone(accounts[0]!.pass())).toMatchObject({ created: 0, adopted: 20 });
    expect(await untilDone(accounts[0]!.check())).toMatchObject({ status: 'FAIL', checksumMatches: 18, checksumMismatches: 2, canProceedToCutover: false });
  });
});

describe('a server that does not say for a second what came in', () => {
  it.each([1, 5])('stops neither of the two passes, and every letter is there once (%s s)', async (seconds) => {
    const from = Date.now() + 2_000;
    let refused = 0;
    const { server, accounts } = twoOldAccounts(`for-a-moment-${seconds}@example.com`, numbers(seconds), (method) => {
      if (method !== 'Email/changes' || Date.now() < from || Date.now() >= from + seconds * 1_000) return undefined;
      refused += 1;
      return { refused: 'serverUnavailable' };
    });
    const all = new Set<string>();
    for (const [n, account] of accounts.entries()) {
      for (let i = 0; i < SHARED; i += 1) {
        const messageId = i % 4 === 0 ? `<both-${i}@mail.org>` : `<own-${n}-${i}@mail.org>`;
        all.add(messageId);
        account.add('INBOX', messageId);
      }
    }
    for (const { created, adopted } of await untilDone(Promise.all(accounts.map((account) => account.pass())))) expect(created + adopted).toBe(SHARED);
    expect(refused).toBeGreaterThan(0);
    expect(server.holds()).toEqual([...all].sort());
  });
});
