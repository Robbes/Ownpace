// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PASS OUR OWN DATABASE FAILED IS FILED AS OURS (workplan 0182 T10; the
 * owner's words of 2026-12-02), in the appliance's and command-line worker's
 * loop, driven here for real.
 *
 * A data type's status row and its `sync.<type>.failed` event carry the
 * failure's category, and the category chooses the line the progress page
 * says beside it. Read off the words, our own database refusing our own role
 * (`28P01`, *password authentication failed*) was `auth_expired`, whose
 * remedy is to reconnect an account that is fine. The catch now hands on the
 * category of what threw (`categoryOfAnAccountsFailure`): `fault_on_our_side`
 * for our own database, `network` for an account's server that was away (0030
 * T2), nothing for a refusal, whose words decide as before.
 *
 * AND WHAT THE ROW KEEPS (the owner's "3 and 4: yes", 2026-12-02). A fault of
 * ours kept its error's own words on the status row, under the right advice:
 * the status row now keeps the sentence every fault on our side is said in,
 * with the event's reference, and the reference finds the error on the log
 * line. A refusal keeps its words.
 *
 * Each pass fails at its first step, marking its data type in progress, with
 * what the case throws: the catch files what threw, wherever it threw it. The
 * managed worker's catch hands on the same, pinned by reading its source
 * (`failure-side-recorded.unit.test.ts`).
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { inspect } from 'node:util';
import { withFailureSide } from '@openmig/core';
import {
  classifyFailure,
  faultOnOurSide,
  parseMappingConfig,
  phasesOfTheMigration,
  setAppEventSink,
  type AppEvent,
  type FailureCategory,
  type FailureSide,
  type MigrationStatusStore,
  type SwitchedOffState,
} from '@openmig/shared';
import { runAllDomains } from './orchestration.ts';
import type { PgDatabase } from '@openmig/ledger';

/** The reader the pass asks again, answering what the firing's own reading answers. */
const ACTIVE_NOW = async () => ({ anyRuns: true, grantWithdrawnAt: null, phaseOf: phasesOfTheMigration('active') });

/** The pass is handed its ledger; nothing here reaches a query through it. */
const NO_QUERIES = { ledgerDb: {} as unknown as PgDatabase };

// UUID family 0182bc00-…, unused elsewhere in the repo.
const TENANT = '0182bc00-e29b-41d4-a716-446655440001';
const MAPPING = '0182bc00-e29b-41d4-a716-446655440002';

const davEnd = {
  type: 'caldav',
  url: 'https://cloud.example.invalid/remote.php/dav',
  user: 'someone',
  auth: { kind: 'login', passwordFromEnv: 'A_PASSWORD_NOBODY_SET_0182' },
};

const mapping = () =>
  parseMappingConfig({
    tenantId: TENANT,
    mappingId: MAPPING,
    source: davEnd,
    target: davEnd,
    domains: { calendar: { enabled: true, source: davEnd, target: davEnd } },
  });

/** Our own database refusing our own role, as node-postgres carries it: a SQLSTATE and a severity. */
const ourRoleRefused = () =>
  Object.assign(new Error('password authentication failed for user "ledger_writer"'), {
    code: '28P01',
    severity: 'FATAL',
  });

/** A target that refused the token it was handed: its grant expired. */
const targetsGrantExpired = () =>
  withFailureSide('target', new Error('POST https://login.example.test/token answered 400: invalid_grant'));

interface Marked {
  readonly error: string;
  readonly side: FailureSide | undefined;
  readonly reference: string | undefined;
  readonly stated: FailureCategory | undefined;
}

/** One pass that fails with `thrown`: what `markFailed` was handed, the events recorded, what the pass returned and the lines it wrote. */
async function aPassThatThrows(thrown: unknown) {
  const events: AppEvent[] = [];
  setAppEventSink({ record: async (e) => void events.push(e) });
  const lines: string[] = [];
  vi.spyOn(console, 'error').mockImplementation(
    (...args: unknown[]) =>
      void lines.push(args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 8 }))).join(' ')),
  );
  const marked: Marked[] = [];
  const store: MigrationStatusStore = {
    initDomainStatus: async () => {},
    markInProgress: async () => {
      throw thrown;
    },
    markCompleted: async () => {},
    markPaused: async () => {},
    markFailed: async (_t, _m, _d, error, side, reference, stated) => void marked.push({ error, side, reference, stated }),
    markSwitchedOff: async (): Promise<SwitchedOffState> => ({ state: 'skipped' }),
    markSwitchedOn: async () => {},
    getStatus: async () => [],
  };
  const results = await runAllDomains(mapping(), store, phasesOfTheMigration('active'), ACTIVE_NOW, NO_QUERIES);
  return { marked, events, results, lines };
}

/** The category the status row is written with, as `PgMigrationStatusStore.markFailed` writes it. */
const storedAs = (m: Marked) => classifyFailure(m.error, m.side, m.stated);

afterEach(() => {
  setAppEventSink(undefined);
  vi.restoreAllMocks();
});

describe('28P01 from our own database is not auth_expired; a target’s expired grant still is', () => {
  it('our database refusing our own role: fault_on_our_side, on the status row and the event', async () => {
    const { marked, events } = await aPassThatThrows(ourRoleRefused());

    expect(marked).toHaveLength(1);
    expect(marked[0]!.stated).toBe('fault_on_our_side');
    expect(storedAs(marked[0]!)).toBe('fault_on_our_side');
    expect(events).toEqual([
      expect.objectContaining({ event: 'sync.calendar.failed', category: 'fault_on_our_side', reference: marked[0]!.reference }),
    ]);
  });

  it('a target’s expired grant: auth_expired, on the target’s side, as before', async () => {
    const { marked, events } = await aPassThatThrows(targetsGrantExpired());

    expect(marked).toHaveLength(1);
    expect(marked[0]!.stated).toBeUndefined();
    expect(marked[0]!.side).toBe('target');
    expect(storedAs(marked[0]!)).toBe('auth_expired');
    expect(events).toEqual([expect.objectContaining({ category: 'auth_expired' })]);
  });
});

describe('an account’s server that was away is the network’s, and not something nobody knows (0030 T2)', () => {
  it.each<[string, FailureSide, () => Error]>([
    ['an old account that gives no answer', 'source', () => new TypeError('fetch failed', { cause: Object.assign(new Error('no address'), { code: 'ENOTFOUND' }) })],
    ['a new one in maintenance', 'target', () => new Error('MKCALENDAR failed for calendars/anna/work/ with status 503: System in maintenance mode.')],
  ])('%s, on the status row and the event', async (_what, side, away) => {
    const thrown = away();
    const { marked, events } = await aPassThatThrows(withFailureSide(side, thrown));

    expect(marked[0]).toMatchObject({ side, stated: 'network', error: thrown.message });
    expect(storedAs(marked[0]!)).toBe('network');
    expect(events).toEqual([expect.objectContaining({ event: 'sync.calendar.failed', category: 'network' })]);
  });
});

describe('what the status row keeps (the owner’s "3 and 4: yes", 2026-12-02)', () => {
  it('our database refusing our own role: our sentence, under the event’s reference, which finds the error in the log', async () => {
    const { marked, events, results, lines } = await aPassThatThrows(ourRoleRefused());

    const reference = events[0]!.reference;
    expect(marked[0]!.reference).toBe(reference);
    expect(marked[0]!.error).toBe(faultOnOurSide('copying the calendar', reference));
    // And what the pass returns, which the appliance keeps in its run's log.
    expect(results.find((r) => r.domain === 'calendar')?.error).toBe(marked[0]!.error);
    const logged = lines.filter((line) => line.includes(`[ref ${reference}]`));
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain('password authentication failed for user "ledger_writer"');
  });

  it('a target’s expired grant: its own words, as before', async () => {
    const { marked, results } = await aPassThatThrows(targetsGrantExpired());

    expect(marked[0]!.error).toBe('POST https://login.example.test/token answered 400: invalid_grant');
    expect(results.find((r) => r.domain === 'calendar')?.error).toBe(marked[0]!.error);
  });
});
