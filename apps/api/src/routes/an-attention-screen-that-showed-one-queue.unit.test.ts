// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ATTENTION SCREEN THAT SHOWED ONE QUEUE OUT OF FIVE.
 *
 * The tab is labelled "Attention" (`nav.decisions`) and renders
 * `/api/decisions` — the drift queue — and nothing else. So an owner whose
 * weekly digest opened with
 *
 *     Migration: Gmail to Nextcloud
 *       - 34 items that could not be copied
 *
 * clicked the tab it pointed at and found it empty (owner report,
 * 2026-09-14). Neither half was broken on its own: the digest counted five
 * queues, the page read one, and nothing connected them.
 *
 * `GET /api/attention` is the read the page was missing, and the property
 * that matters is not "it returns numbers" — it is that the numbers are the
 * DIGEST's. Both call `summariseQueues`, so these tests pin the rules that
 * function applies, at the shape the route hands the screen:
 *
 *   - a failure still inside its retry budget is the machine's problem and is
 *     NOT counted; one that gave up is;
 *   - a deletion still being watched has not been established as real yet, so
 *     it is not waiting on anybody;
 *   - a `done` migration's queues are not read at all — a finished migration
 *     keeps its history and stops nagging — and its sharing checklist, which
 *     is worked after finishing, is (2026-12-23);
 *   - a queue that could not be READ is a blind spot carrying the reason, and
 *     the migration stays on screen because of it. "I found nothing" and "I
 *     could not look" arriving as the same empty page is how somebody decides
 *     a migration is finished when it is not.
 *
 * Tested through `summariseQueues` and `wantsAttention` rather than through
 * express, because those are what the route delegates to and what the digest
 * shares — a test of the wiring would pass while the counting drifted, which
 * is exactly the failure above.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  log,
  summariseQueues,
  wantsAttention,
  reportsToDigest,
  type DeletionRow,
  type MoveRow,
  type FailureRow,
  type QueueReads,
} from '@openmig/shared';
import {
  ATTENTION_MAPPINGS_SQL,
  collectTenantAttention,
  type AttentionReaders,
} from './attention.ts';

/** A list that could not be read, as the screen says it (the owner, 2026-10-14). */
const unread = (what: string) =>
  new RegExp(`^${what} could not be read just now, so these numbers may be low\\. Reference [0-9a-f]{8}\\.$`);
let logError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logError = vi.spyOn(log, 'error').mockImplementation(() => {});
});
afterEach(() => {
  logError.mockRestore();
});

const MAPPING = { id: '0cc9a844-4075-4d65-a562-374df8299b77', name: 'Gmail to Nextcloud' };

function reads(over: Partial<QueueReads> = {}): QueueReads {
  return {
    deletions: [],
    moves: [],
    failures: [],
    pendingDecisions: 0,
    status: 'active',
    autoApplied: 0,
    sharingOpen: 0,
    blindSpots: [],
    ...over,
  };
}

const failure = (needsDecision: boolean): FailureRow => ({ needsDecision }) as FailureRow;
const deletion = (confirmed: boolean, acknowledgedAt?: string): DeletionRow =>
  ({ confirmed, ...(acknowledgedAt ? { acknowledgedAt } : {}) }) as DeletionRow;
const move = (acknowledgedAt?: string): MoveRow =>
  ({ ...(acknowledgedAt ? { acknowledgedAt } : {}) }) as MoveRow;

describe('the line the owner was looking for', () => {
  it('counts the failures that gave up, which is what the digest said', () => {
    // The reported shape: 34 waiting, on a migration whose Attention tab was
    // empty. One line, named, with the number the email carried.
    const m = summariseQueues(
      MAPPING,
      reads({ failures: Array.from({ length: 34 }, () => failure(true)) }),
    );
    expect(m.failuresWaiting).toBe(34);
    expect(m.name).toBe('Gmail to Nextcloud');
    expect(wantsAttention(m)).toBe(true);
  });

  it('does NOT count a failure still being retried', () => {
    // Still inside its budget: the tool is working on it and wants nobody.
    // Counting these would put a migration on an attention screen for
    // something nobody can help with, every fifteen minutes.
    const m = summariseQueues(MAPPING, reads({ failures: [failure(false), failure(false)] }));
    expect(m.failuresWaiting).toBe(0);
    expect(wantsAttention(m)).toBe(false);
  });

  it('counts a confirmed, unacknowledged deletion and no other kind', () => {
    const m = summariseQueues(
      MAPPING,
      reads({
        deletions: [
          deletion(true), // waiting
          deletion(false), // still being watched — not established as real
          deletion(true, '2026-09-01T00:00:00Z'), // already answered
        ],
      }),
    );
    expect(m.deletionsWaiting).toBe(1);
  });

  it('counts an unacknowledged move and no other kind', () => {
    const m = summariseQueues(MAPPING, reads({ moves: [move(), move('2026-09-01T00:00:00Z')] }));
    expect(m.movesWaiting).toBe(1);
  });

  it('says a verified migration is ready for its owner to finish', () => {
    expect(summariseQueues(MAPPING, reads({ status: 'cutover' })).readyForCutover).toBe(true);
    expect(summariseQueues(MAPPING, reads({ status: 'active' })).readyForCutover).toBe(false);
  });

  it('counts one tenant-wide decision ONCE, not once per migration', () => {
    // The route hands `pendingDecisions` to the first reportable mapping and
    // zero to the rest. A decision about a new mailbox belongs to no mapping,
    // so two migrations each claiming it would double it on the screen.
    const first = summariseQueues(MAPPING, reads({ pendingDecisions: 2 }));
    const second = summariseQueues({ id: 'other' }, reads({ pendingDecisions: 0 }));
    expect(first.pendingDecisions + second.pendingDecisions).toBe(2);
  });
});

describe('what the screen must NOT show', () => {
  it('omits a finished migration before it reads a single queue', () => {
    // `reportsToDigest` is the rule, and the route applies it BEFORE the
    // reads — four queries less per finished migration as well as no line.
    expect(reportsToDigest('done')).toBe(false);
    expect(reportsToDigest('active')).toBe(true);
    expect(reportsToDigest('cutover')).toBe(true);
    expect(reportsToDigest(undefined)).toBe(true);
  });

  it('leaves a quiet migration off, unless the caller asks for all of them', () => {
    // The default is the digest's rule. `?all=true` exists so a screen can
    // say "these four are quiet" rather than implying they do not exist.
    const quiet = summariseQueues(MAPPING, reads());
    expect(wantsAttention(quiet)).toBe(false);
  });

  it('does not let auto-applied removals put a migration on the screen', () => {
    // The route reports `autoApplied: 0` deliberately — it is news the digest
    // bounds by the window since the last one, and a page has no window. A
    // migration whose only news is "3 old copies removed automatically" would
    // otherwise sit on an attention screen for ever, asking for nothing.
    const asTheRouteReportsIt = summariseQueues(MAPPING, reads({ autoApplied: 0 }));
    expect(wantsAttention(asTheRouteReportsIt)).toBe(false);
    // …and the proof that the zero is doing work: unzeroed, it would show.
    expect(wantsAttention(summariseQueues(MAPPING, reads({ autoApplied: 3 })))).toBe(true);
  });
});

describe('a queue that could not be read is not an empty queue', () => {
  it('keeps the migration on screen, carrying the reason verbatim', () => {
    const m = summariseQueues(
      MAPPING,
      reads({ blindSpots: ['the failures queue: connection terminated unexpectedly'] }),
    );
    expect(m.blindSpots).toEqual(['the failures queue: connection terminated unexpectedly']);
    // Nothing is waiting as far as the counts go — and it still shows, because
    // the counts are not trustworthy. An empty page here would say "you are
    // done" about a queue nobody managed to look at.
    expect(m.failuresWaiting).toBe(0);
    expect(wantsAttention(m)).toBe(true);
  });
});

describe('the query names the column the digest forgot', () => {
  it('selects `name`, so the screen can label a migration the way its owner does', () => {
    // The digest shipped with `SELECT id, status` and printed a UUID at every
    // owner for want of this column (#946). Pinned rather than trusted,
    // because a route's own tests would stay green while every label on the
    // screen went back to a UUID.
    expect(ATTENTION_MAPPINGS_SQL).toContain('name');
    expect(ATTENTION_MAPPINGS_SQL).toContain('status');
    expect(ATTENTION_MAPPINGS_SQL).toContain('tenant_id = $1');
  });
});

describe('the collector, on the rules a screen full of migrations depends on', () => {
  const readers = (over: Partial<AttentionReaders> = {}): AttentionReaders => ({
    deletions: async () => [],
    moves: async () => [],
    failures: async () => [],
    sharing: async () => ({ open: 0, notRead: false }),
    pendingDecisions: async () => 0,
    ...over,
  });

  const row = (id: string, status = 'active', name: string | null = null) => ({ id, name, status });

  it('names a grace period nobody chose at, as the digest does, and a failed read as a blind spot (0128 D7)', async () => {
    const out = await collectTenantAttention(
      [row('a'), row('b')],
      readers({
        graceEnded: async (id) => {
          if (id === 'b') throw new Error('the ledger is locked');
          return ['calendar'];
        },
      }),
    );
    expect(out.mappings[0]!.graceEnded).toEqual(['calendar']);
    expect(out.mappings[1]!.blindSpots).toEqual([expect.stringMatching(unread('The grace periods'))]);
  });

  it('names what failed until somebody acts, and a failed read of it as a blind spot (2026-12-23)', async () => {
    // A migration whose sign-in ended has nothing in any queue. The screen said
    // that every migration was running by itself.
    const out = await collectTenantAttention(
      [row('a'), row('b')],
      readers({
        failing: async (id) => {
          if (id === 'b') throw new Error('the ledger is locked');
          return ['email', 'calendar'];
        },
      }),
    );
    expect(out.mappings[0]!.failing).toEqual(['email', 'calendar']);
    expect(wantsAttention(out.mappings[0]!)).toBe(true);
    expect(out.mappings[1]!.blindSpots).toEqual([expect.stringMatching(unread('What the last passes failed on'))]);
  });

  it('says that the count of one that is starting over waits for a yes, and a failed read of it as a blind spot (0190)', async () => {
    const out = await collectTenantAttention(
      [row('a'), row('b', 'paused'), row('c', 'paused')],
      readers({
        startOverWaits: async (id) => {
          if (id === 'c') throw new Error('the ledger is locked');
          return id === 'b';
        },
      }),
    );
    expect(out.mappings.map(({ startOverWaits }) => startOverWaits)).toEqual([undefined, true, undefined]);
    expect(out.mappings[2]!.blindSpots).toEqual([expect.stringMatching(unread('Whether it is starting over'))]);
  });

  it('asks the decision queue ONCE across three migrations', async () => {
    // The bug this forbids: three migrations, one drift decision, and a
    // screen that says three. Counted once, on the first that reports.
    let asked = 0;
    const out = await collectTenantAttention(
      [row('a'), row('b'), row('c')],
      readers({
        pendingDecisions: async () => {
          asked++;
          return 2;
        },
      }),
    );
    expect(asked).toBe(1);
    expect(out.mappings.map((m) => m.pendingDecisions)).toEqual([2, 0, 0]);
    // It rode on the first mapping, so there is no organisation line to draw.
    expect(out.tenant).toBeUndefined();
  });

  it('skips a finished migration WITHOUT reading any of its queues', async () => {
    const touched: string[] = [];
    const out = await collectTenantAttention(
      [row('done-one', 'done'), row('live-one', 'active')],
      readers({
        failures: async (id) => {
          touched.push(id);
          return [];
        },
      }),
    );
    expect(out.mappings.map((m) => m.mappingId)).toEqual(['live-one']);
    expect(touched, 'a finished migration must cost four queries less, not four more').toEqual([
      'live-one',
    ]);
  });

  it('turns a read that THREW into a blind spot, naming the queue and the reason', async () => {
    const out = await collectTenantAttention(
      [row('m')],
      readers({
        failures: async () => {
          throw new Error('connection terminated unexpectedly');
        },
      }),
    );
    // Which list, that the numbers may be low, and a reference; the error
    // itself is in the log under it, never on the screen (the owner,
    // 2026-10-14).
    expect(out.mappings[0]?.blindSpots).toEqual([expect.stringMatching(unread('The list of failures'))]);
    expect(out.mappings[0]?.blindSpots?.[0]).not.toContain('connection terminated');
    const ref = /Reference ([0-9a-f]{8})/.exec(out.mappings[0]!.blindSpots![0]!)![1]!;
    const logged = logError.mock.calls.map((c: unknown[]) => c.map(String).join(' ')).join('\n');
    expect(logged).toContain(`[ref ${ref}]`);
    expect(logged).toContain('connection terminated unexpectedly');
    // And the other queues were still read — one broken queue must not take
    // the rest of the migration's counts down with it.
    expect(out.mappings[0]?.failuresWaiting).toBe(0);
    expect(wantsAttention(out.mappings[0]!)).toBe(true);
  });

  it('keeps going after one migration is unreadable, rather than losing the rest', async () => {
    const out = await collectTenantAttention(
      [row('broken'), row('fine')],
      readers({
        moves: async (id) => {
          if (id === 'broken') throw new Error('no');
          return [move()];
        },
      }),
    );
    expect(out.mappings).toHaveLength(2);
    expect(out.mappings[1]?.movesWaiting).toBe(1);
  });

  it('reports autoApplied as zero whatever else it found', async () => {
    const out = await collectTenantAttention([row('m')], readers());
    expect(out.mappings[0]?.autoApplied).toBe(0);
  });

  it('carries the name through, so the screen can label it as its owner does', async () => {
    const out = await collectTenantAttention([row('m', 'active', 'Gmail to Nextcloud')], readers());
    expect(out.mappings[0]?.name).toBe('Gmail to Nextcloud');
  });
});


/**
 * A FINISHED MIGRATION'S SHARING (2026-12-23). Its queues stop reporting, and
 * its sharing checklist starts: ADR-0032 has it worked after finishing. The
 * collector left a finished migration out whole, so the one list that waits
 * then was never on *Needs you*, and the steps on its own page read its
 * absence as four zeros, each *Done*.
 */
describe('a finished migration, whose sharing is worked now', () => {
  const never = async () => {
    throw new Error('a finished migration’s queue was read');
  };
  const readers = (over: Partial<AttentionReaders> = {}): AttentionReaders => ({
    deletions: never,
    moves: never,
    failures: never,
    graceEnded: never,
    sharing: async () => ({ open: 0, notRead: false }),
    pendingDecisions: async () => 0,
    ...over,
  });
  const DONE = { id: 'ended', name: 'Files to Nextcloud', status: 'done' };

  it('reports its open sharing rows, reads nothing else of it, and says it is finished', async () => {
    const out = await collectTenantAttention([DONE], readers({ sharing: async () => ({ open: 3, notRead: false }) }));
    expect(out.finished).toEqual([
      expect.objectContaining({ mappingId: 'ended', name: 'Files to Nextcloud', finished: true, sharingOpen: 3 }),
    ]);
    expect(out.finished[0]!.blindSpots).toBeUndefined();
    expect(wantsAttention(out.finished[0]!)).toBe(true);
    // Not among those that report: the organisation's decisions never ride on it.
    expect(out.mappings).toEqual([]);
  });

  it('wants nobody once every row is settled', async () => {
    const out = await collectTenantAttention([DONE], readers());
    expect(out.finished[0]).toMatchObject({ finished: true, sharingOpen: 0 });
    expect(wantsAttention(out.finished[0]!)).toBe(false);
  });

  it('says a checklist it could not read as that, never as none', async () => {
    const out = await collectTenantAttention([DONE], readers({ sharing: never }));
    expect(out.finished[0]!.blindSpots).toEqual([expect.stringMatching(unread('The sharing checklist'))]);
    expect(wantsAttention(out.finished[0]!)).toBe(true);
  });
});

/** Whether anybody asked for the list of shares (workplan 0189 T1, F22): the step list says so. */
describe('a sharing checklist with no row at all', () => {
  it('is told from one whose every row is settled, and is no reason to want a person by itself', async () => {
    const reads = (notRead: boolean): AttentionReaders => ({
      deletions: async () => [],
      moves: async () => [],
      failures: async () => [],
      sharing: async () => ({ open: 0, notRead }),
      pendingDecisions: async () => 0,
    });
    const runs = [{ id: 'm', name: null, status: 'active' }];
    const [unread] = (await collectTenantAttention(runs, reads(true))).mappings;
    expect(unread).toMatchObject({ sharingOpen: 0, sharingNotRead: true });
    expect(wantsAttention(unread!)).toBe(false);
    expect((await collectTenantAttention(runs, reads(false))).mappings[0]).not.toHaveProperty('sharingNotRead');
  });
});

describe('the organisation, which is not one of its migrations', () => {
  const readers = (over: Partial<AttentionReaders> = {}): AttentionReaders => ({
    deletions: async () => [],
    moves: async () => [],
    failures: async () => [],
    sharing: async () => ({ open: 0, notRead: false }),
    pendingDecisions: async () => 0,
    ...over,
  });

  const row = (id: string, status = 'active', name: string | null = null) => ({ id, name, status });

  it('still ASKS the decision queue when every migration is finished', async () => {
    // The hole this closes. A tenant whose every migration is `done` reported
    // no mapping, the decision count was only ever attached to a mapping, and
    // so the question was never asked at all — while the screen said "Nothing
    // is waiting. Every migration is running by itself" over a drift queue
    // that was not empty. Neither clause was true.
    let asked = 0;
    const out = await collectTenantAttention(
      [row('a', 'done'), row('b', 'done')],
      readers({
        pendingDecisions: async () => {
          asked++;
          return 3;
        },
      }),
    );
    expect(asked, 'the tenant with nothing running is the one nobody is watching').toBe(1);
    expect(out.mappings).toEqual([]);
    expect(out.tenant?.pendingDecisions).toBe(3);
  });

  it('asks it for a tenant with no migrations at all', async () => {
    const out = await collectTenantAttention([], readers({ pendingDecisions: async () => 1 }));
    expect(out.tenant?.pendingDecisions).toBe(1);
  });

  it('says nothing about the organisation when a migration carried the count', async () => {
    // One decision must not appear twice — once on the first mapping and
    // again as the organisation's. That would be the multiply-by-migrations
    // bug wearing a different hat.
    const out = await collectTenantAttention(
      [row('live')],
      readers({ pendingDecisions: async () => 2 }),
    );
    expect(out.mappings[0]?.pendingDecisions).toBe(2);
    expect(out.tenant).toBeUndefined();
  });

  it('omits the organisation entirely when it has nothing to say', async () => {
    const out = await collectTenantAttention([row('x', 'done')], readers());
    expect(out.mappings).toEqual([]);
    expect(out.tenant, 'an empty object would render an empty heading').toBeUndefined();
  });

  it('carries a decision read that THREW as the organisation blind spot', async () => {
    // Rule 9 at tenant scope: "I could not look" must not arrive as "nothing
    // is waiting" just because no mapping was there to carry the reason.
    const out = await collectTenantAttention(
      [row('x', 'done')],
      readers({
        pendingDecisions: async () => {
          throw new Error('permission denied for table decision');
        },
      }),
    );
    expect(out.tenant?.blindSpots).toEqual([expect.stringMatching(unread('The list of decisions'))]);
    expect(out.tenant?.pendingDecisions).toBeUndefined();
  });

  it('puts that same failure on the FIRST migration when one reports', async () => {
    const out = await collectTenantAttention(
      [row('live'), row('other')],
      readers({
        pendingDecisions: async () => {
          throw new Error('no');
        },
      }),
    );
    expect(out.mappings[0]?.blindSpots).toEqual([expect.stringMatching(unread('The list of decisions'))]);
    // Absent, not empty: `summariseQueues` omits the key when there is
    // nothing to report. What matters is that the decision's failure did not
    // follow it here and get counted as a second hole.
    expect(out.mappings[1]?.blindSpots ?? []).toEqual([]);
    expect(out.tenant).toBeUndefined();
  });

  it('does not let a broken decision read cost the migrations their counts', async () => {
    const out = await collectTenantAttention(
      [row('live')],
      readers({
        pendingDecisions: async () => {
          throw new Error('no');
        },
        failures: async () => [failure(true), failure(true)],
      }),
    );
    expect(out.mappings[0]?.failuresWaiting).toBe(2);
  });
});
