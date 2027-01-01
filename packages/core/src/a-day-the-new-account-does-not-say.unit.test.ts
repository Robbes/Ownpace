// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DAY OF WHICH THE NEW ACCOUNT DOES NOT SAY WHAT ARRIVED (0092 T42, 2027-01-01).
 *
 * In an account that is too large to list a letter is looked for on the days about its arrival. Where the server does not say it
 * of one day, nobody knows whether the letters of then are there already, and they are not written. A busy day has more
 * than 25 of those, and 25 failures in a row end a pass, for then it is the server and not a letter. So every pass ended at the
 * same place, and what comes after that day waited: eleven rounds for a day of sixty, fifty-one for one of three hundred.
 * Now they are left for the next pass and the rest goes on. Where the server says it of no day at all, the pass ends as ever.
 *
 * Real passes, and the real JMAP writer over an account that says it holds more than can be listed. Its search by header finds
 * nothing, as at a Stalwart out of the box.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, naturalKeyHash } from '@openmig/shared';
import { mailAccountOverJmap } from '../../connectors/src/__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource } from './__testing__/memory.ts';
import { runShadowPass } from './reconcile.ts';

const T = asTenantId('00920042-e29b-41d4-a716-446655440001');
const M = asMappingId('00920042-e29b-41d4-a716-446655440002');

beforeEach(() => {
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  vi.useFakeTimers({ now: new Date('2027-01-01T10:00:00Z') });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** A hundred letters before that day, this many on it, and a hundred after. And a pass over them, in the time that it takes. */
function account(login: string, many: number, saysNothingOf: (after: string) => boolean) {
  let silent = true;
  const server = mailAccountOverJmap({
    login,
    holdsBesides: 100_001,
    refuses: (method, _times, args) => {
      const after = (args.filter as { after?: string } | undefined)?.after;
      return silent && method === 'Email/query' && after !== undefined && saysNothingOf(after) ? { status: 504 } : undefined;
    },
  });
  vi.stubGlobal('fetch', server.fetch);
  // One that is there since long before.
  server.arrived(server.put('<oldest@mail.org>', 'inbox'), '2011-01-01T00:00:00Z');
  const source = new MemorySource();
  const add = (name: string, receivedAt: string): void =>
    source.add({ folderPath: 'INBOX', messageId: `<${name}@mail.org>`, rfc822: `Message-ID: <${name}@mail.org>\r\nSubject: x\r\n\r\nbody\r\n`, receivedAt });
  for (let n = 0; n < 100; n += 1) add(`before-${n}`, '2026-03-01T10:00:00Z');
  for (let n = 0; n < many; n += 1) add(`then-${n}`, '2026-03-15T10:00:00Z');
  for (let n = 0; n < 100; n += 1) add(`after-${n}`, '2026-04-01T10:00:00Z');
  const [ledger, cursors] = [new MemoryLedger(), new MemoryCursorStore()];
  return {
    server,
    ledger,
    saysItAgain: () => (silent = false),
    pass: async () => {
      let ended = false;
      const target = new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: login, password: 'pw' });
      const pass = runShadowPass({ tenantId: T, mappingId: M, source, target, ledger, cursors, concurrency: 4, sourceIsAuthorityOnExistence: true, stillTheAuthority: () => Promise.resolve(true) }).finally(() => (ended = true));
      pass.catch(() => undefined);
      for (let seconds = 0; !ended && seconds < 3_000; seconds += 1) await vi.advanceTimersByTimeAsync(1_000);
      return pass;
    },
  };
}

it.each([60, 300])('holds up the letters of that day alone, however many: %i', async (many) => {
  const { server, ledger, pass, saysItAgain } = account(`one-day-${many}@example.com`, many, (after) => after.startsWith('2026-03-14'));
  expect(await pass()).toMatchObject({ created: 200 });
  expect(server.holds().filter((id) => id.startsWith('<then-'))).toEqual([]);
  expect(await ledger.find(T, M, 'email', naturalKeyHash(`<then-${many - 1}@mail.org>`))).toMatchObject({ status: 'failed', attemptCount: 1 });
  // And they come as soon as it says it.
  saysItAgain();
  expect(await pass()).toMatchObject({ created: many });
  expect(server.holds()).toHaveLength(1 + 200 + many);
});

it('ends the pass after twenty-five where the server says it of no day at all', async () => {
  const { server, pass } = account('no-day@example.com', 60, () => true);
  await expect(pass()).rejects.toThrow('items failed in a row');
  expect(server.holds()).toHaveLength(1);
});
