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
import { mailAccountOverJmap } from '../../connectors/src/__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource } from './__testing__/memory.ts';
import { runShadowPass } from './reconcile.ts';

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
function twoOldAccounts(login: string, random: () => number) {
  const server = mailAccountOverJmap({ login, onTheWay: () => wait(5 + random() * 25) });
  vi.stubGlobal('fetch', server.fetch);
  const ledger = new MemoryLedger();
  for (const [n, id] of OLD.entries()) ledger.accountsOf.set(id, { from: `old-${n}`, to: 'new' });
  const accounts = OLD.map((mappingId) => {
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
          rfc822: `Message-ID: ${messageId}\r\nSubject: x\r\n\r\nbody\r\n`,
          ...(folderPath === 'Trash' ? { specialUse: 'trash' as const } : {}),
        }),
      pass: (): Promise<ReconcileResult> =>
        runShadowPass({
          tenantId: T,
          mappingId,
          source,
          target: new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: login, password: 'pw' }),
          ledger,
          cursors: new MemoryCursorStore(),
          concurrency: 4,
          excludeSpecialUse: [],
          sourceIsAuthorityOnExistence: true,
          stillTheAuthority: () => Promise.resolve(true),
        }),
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
    ['Sent', 'sent', 'sent from the first to the second', 'at once'],
    ['Trash', 'trash', 'kept in the second, and thrown away in the first, whose bin comes along', 'at once'],
    ['Sent', 'sent', 'sent from the first to the second', 'one after the other'],
    ['Trash', 'trash', 'kept in the second, and thrown away in the first, whose bin comes along', 'one after the other'],
  ])('is in both folders of the new one: %s (%s, %s), %s', async (folder, mailbox, _what, when) => {
    const { server, accounts } = twoOldAccounts(`folders-${mailbox}-${when.length}@example.com`, numbers(99));
    for (const messageId of LETTERS) {
      accounts[0]!.add(folder, messageId);
      accounts[1]!.add('INBOX', messageId);
    }
    if (when === 'at once') await untilDone(Promise.all(accounts.map((account) => account.pass())));
    else for (const account of accounts) await untilDone(account.pass());
    expect(server.holds('inbox')).toEqual(LETTERS);
    expect(server.holds(mailbox)).toEqual(LETTERS);

    // And there it ends: another pass of each, which knows nothing of the ones before it in its cursors, writes nothing.
    for (const account of accounts) expect(await untilDone(account.pass())).toMatchObject({ created: 0 });
    expect(server.holds()).toHaveLength(2 * LETTERS.length);
  });

  it('is not written again where the first had it in that folder too, and its owner filed the copy elsewhere since', async () => {
    const { server, accounts } = twoOldAccounts('filed-since@example.com', numbers(7));
    accounts[0]!.add('INBOX', '<filed@mail.org>');
    accounts[1]!.add('Inbox', '<filed@mail.org>');
    await untilDone(accounts[0]!.pass());
    server.file('E1', 'junk');
    expect(await untilDone(accounts[1]!.pass())).toMatchObject({ created: 0, adopted: 1 });
    expect(server.holds()).toEqual(['<filed@mail.org>']);
  });

  it('nor where the account had it before either of them came, wherever each of them has it', async () => {
    const { server, accounts } = twoOldAccounts('had-it@example.com', numbers(7));
    server.put('<theirs@mail.org>', 'junk');
    accounts[0]!.add('Sent', '<theirs@mail.org>');
    accounts[1]!.add('INBOX', '<theirs@mail.org>');
    for (const account of accounts) expect(await untilDone(account.pass())).toMatchObject({ created: 0, adopted: 1 });
    expect(server.holds()).toEqual(['<theirs@mail.org>']);
  });
});
