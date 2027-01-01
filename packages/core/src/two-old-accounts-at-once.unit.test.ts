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

describe('two old accounts with the same mail, into one new account', () => {
  it.each([
    ['at the same moment', 0],
    ['the second a little later, which then catches up', 5_000],
  ])('bring every letter once: %s', async (_when, secondStartsAfter) => {
    const random = numbers(20270101 + secondStartsAfter);
    const login = `at-once-${secondStartsAfter}@example.com`;
    const server = mailAccountOverJmap({ login, onTheWay: () => wait(5 + random() * 25) });
    vi.stubGlobal('fetch', server.fetch);
    const ledger = new MemoryLedger();
    const all = new Set<string>();

    const passes = OLD.map(async (mappingId, n): Promise<ReconcileResult> => {
      const source = new MemorySource();
      const add = (messageId: string): void => {
        all.add(messageId);
        source.add({ folderPath: 'INBOX', messageId, rfc822: `Message-ID: ${messageId}\r\nSubject: x\r\n\r\nbody\r\n` });
      };
      for (let i = 0; i < SHARED; i += 1) {
        add(`<both-${i}@mail.org>`);
        if (random() < 0.1) add(`<own-${n}-${i}@mail.org>`);
      }
      const fetchOne = source.fetch.bind(source);
      source.fetch = async (item) => {
        await wait(20 + random() * 80);
        return fetchOne(item);
      };
      await wait(n * secondStartsAfter);
      return runShadowPass({
        tenantId: T,
        mappingId,
        source,
        target: new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: login, password: 'pw' }),
        ledger,
        cursors: new MemoryCursorStore(),
        concurrency: 4,
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: () => Promise.resolve(true),
      });
    });
    let ended = false;
    const both = Promise.all(passes).finally(() => (ended = true));
    for (let seconds = 0; !ended && seconds < 600; seconds += 1) await vi.advanceTimersByTimeAsync(1_000);
    const [one, other] = await both;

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
