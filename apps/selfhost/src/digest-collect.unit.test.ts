// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The appliance's digest collection (workplan 0030 T3).
 *
 * The twin of `managed-digest-run.unit.test.ts`, and deliberately so: the two
 * editions collect differently — the appliance walks the mappings in its
 * config file and asks each one's own lifecycle status, managed enumerates
 * tenants from a database — but they must agree on what any of it MEANS.
 * Where the two files assert the same rule in the same words, that is the
 * point, not duplication.
 *
 * The rules under test are the ones that decide whether an owner is told
 * something, or told nothing, or told a zero that was really a failure.
 */

import { describe, it, expect, vi } from 'vitest';
import {
  attentionForScreen,
  collectAttention,
  collectFinished,
  type CollectDeps,
  collectTenantAttention,
} from './digest-collect.ts';
import { standsUnderNeedsYou, wantsAttention } from '@openmig/shared';

const MAPPING = { mappingId: 'm-1', tenantId: 't-1' };

function deps(overrides: Partial<CollectDeps> = {}): CollectDeps {
  return {
    mappings: [MAPPING],
    status: async () => 'shadow',
    listDeletions: async () => [],
    listMoves: async () => [],
    listFailures: async () => [],
    countAutoApplied: async () => 0,
    countSharing: async () => ({ open: 0, notRead: false }),
    countPendingDecisions: async () => 0,
    ...overrides,
  };
}

describe('a finished migration stops nagging', () => {
  it('leaves a done mapping out entirely', async () => {
    expect(await collectAttention(deps({ status: async () => 'done' }))).toEqual([]);
  });

  it('does not even read its queues', async () => {
    // Not just "reports nothing": a finished migration should cost the
    // appliance no queries every morning for the rest of its life.
    const listFailures = vi.fn(async () => []);
    await collectAttention(deps({ status: async () => 'done', listFailures }));
    expect(listFailures).not.toHaveBeenCalled();
  });

  it('still reports a mapping whose status could not be READ', async () => {
    // Unknown is not done. The mapping whose status failed to load is exactly
    // the one worth mentioning, and the failure rides along in its own words.
    const [one] = await collectAttention(
      deps({
        status: async () => {
          throw new Error('database is starting up');
        },
      }),
    );
    expect(one).toBeDefined();
    expect(one?.blindSpots?.[0]).toContain('database is starting up');
    expect(wantsAttention(one!)).toBe(true);
  });
});

/** The managed twin is *a finished migration, whose sharing is worked now* (2026-12-23). */
describe('a finished migration’s sharing, for the screen and never the digest', () => {
  const never = async (): Promise<never> => {
    throw new Error('a finished migration’s queue was read');
  };

  it('reports its open sharing rows and reads nothing else of it', async () => {
    const finished = await collectFinished(
      deps({
        status: never,
        listDeletions: never,
        listMoves: never,
        listFailures: never,
        countAutoApplied: never,
        countPendingDecisions: never,
        countSharing: async () => ({ open: 3, notRead: false }),
      }),
      [],
    );
    expect(finished).toEqual([expect.objectContaining({ mappingId: 'm-1', finished: true, sharingOpen: 3 })]);
    expect(finished[0]!.blindSpots).toBeUndefined();
    expect(wantsAttention(finished[0]!)).toBe(true);
  });

  it('leaves out one that still reports, and one whose status could not be read: the digest’s collector has both', async () => {
    for (const status of [async () => 'active', never]) {
      const reported = await collectAttention(deps({ status }));
      expect(await collectFinished(deps({ status, countSharing: never }), reported)).toEqual([]);
    }
  });

  // It read each status again itself, and one that failed that time left a
  // finished migration off the screen with nothing said (2026-12-24).
  it('is never left off by a status that cannot be read a second time', async () => {
    let asked = 0;
    const read = deps({
      status: async () => {
        asked += 1;
        if (asked > 1) throw new Error('the ledger is locked');
        return 'done';
      },
      countSharing: async () => ({ open: 3, notRead: false }),
    });
    const reported = await collectAttention(read);
    expect(reported).toEqual([]);
    expect(await collectFinished(read, reported)).toEqual([
      expect.objectContaining({ mappingId: 'm-1', finished: true, sharingOpen: 3 }),
    ]);
  });

  it('says a checklist it could not read as that, never as none', async () => {
    const [one] = await collectFinished(
      deps({
        status: async () => 'done',
        countSharing: async () => {
          throw new Error('the ledger is locked');
        },
      }),
      [],
    );
    expect(one!.blindSpots).toEqual(['the sharing checklist: the ledger is locked']);
  });
});

describe('a blind spot is never a zero (hard rule 9)', () => {
  it('names the queue and keeps the server’s words', async () => {
    const [one] = await collectAttention(
      deps({
        listMoves: async () => {
          throw new Error('no such table: item');
        },
      }),
    );
    expect(one?.blindSpots).toEqual(['the moves queue: no such table: item']);
    // Every count is zero and it STILL wants attention — otherwise "I could
    // not look" would arrive as "nothing is waiting".
    expect(wantsAttention(one!)).toBe(true);
  });

  it('collects several blind spots rather than stopping at the first', async () => {
    const boom = async () => {
      throw new Error('boom');
    };
    const [one] = await collectAttention(
      deps({ listDeletions: boom, listMoves: boom, listFailures: boom }),
    );
    expect(one?.blindSpots).toHaveLength(3);
  });

  it('still counts the queues it COULD read', async () => {
    const [one] = await collectAttention(
      deps({
        listDeletions: async () => {
          throw new Error('boom');
        },
        listMoves: async () => [{}, {}],
      }),
    );
    expect(one?.movesWaiting).toBe(2);
    expect(one?.blindSpots).toHaveLength(1);
  });

  it('reports no blind spots at all when everything could be read', async () => {
    const [one] = await collectAttention(deps());
    expect(one?.blindSpots).toBeUndefined();
    expect(wantsAttention(one!)).toBe(false);
  });
});

describe('the decision count belongs to the tenant', () => {
  it('is taken once, however many mappings that tenant has', async () => {
    const countPendingDecisions = vi.fn(async () => 3);
    const result = await collectAttention(
      deps({
        mappings: [MAPPING, { mappingId: 'm-2', tenantId: 't-1' }],
        countPendingDecisions,
      }),
    );

    expect(countPendingDecisions).toHaveBeenCalledTimes(1);
    // Carried by the first, zero on the rest — three decisions reported twice
    // would tell the owner there are six.
    expect(result.map((r) => r.pendingDecisions)).toEqual([3, 0]);
  });

  it('is taken per tenant when the appliance serves more than one', async () => {
    const countPendingDecisions = vi.fn(async (tenantId: string) => (tenantId === 't-1' ? 1 : 2));
    const result = await collectAttention(
      deps({
        mappings: [MAPPING, { mappingId: 'm-2', tenantId: 't-2' }],
        countPendingDecisions,
      }),
    );
    expect(countPendingDecisions).toHaveBeenCalledTimes(2);
    expect(result.map((r) => r.pendingDecisions)).toEqual([1, 2]);
  });

  it('does not let a DONE first mapping swallow its tenant’s count', async () => {
    // The done mapping is skipped before the count is taken, so the next
    // reportable mapping carries it. Getting this wrong would silently drop
    // every pending decision for a tenant whose first mapping had finished.
    const result = await collectAttention(
      deps({
        mappings: [MAPPING, { mappingId: 'm-2', tenantId: 't-1' }],
        status: async (m) => (m.mappingId === 'm-1' ? 'done' : 'shadow'),
        countPendingDecisions: async () => 4,
      }),
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.pendingDecisions).toBe(4);
  });

  it('turns an unreadable decision queue into a blind spot, not a zero', async () => {
    const [one] = await collectAttention(
      deps({
        countPendingDecisions: async () => {
          throw new Error('permission denied for table decision');
        },
      }),
    );
    expect(one?.pendingDecisions).toBe(0);
    expect(one?.blindSpots?.[0]).toContain('permission denied for table decision');
    expect(wantsAttention(one!)).toBe(true);
  });
});

describe('what it reports', () => {
  it('flags a mapping waiting at the cutover gate', async () => {
    const [one] = await collectAttention(deps({ status: async () => 'cutover' }));
    expect(one?.readyForCutover).toBe(true);
    expect(wantsAttention(one!)).toBe(true);
  });

  it('uses the id the OWNER knows, not the ledger row id', async () => {
    // The digest prints this; it has to match what the screens and the config
    // file call the mapping.
    const [one] = await collectAttention(deps());
    expect(one?.mappingId).toBe('m-1');
  });

  it('returns an empty list when the appliance has no mappings at all', async () => {
    expect(await collectAttention(deps({ mappings: [] }))).toEqual([]);
  });
});

describe('a count that waits for a yes, of a migration that is starting over (workplan 0190)', () => {
  it('is for the screen, and no reason for a mail', async () => {
    const [one] = await collectAttention(deps({ status: async () => 'paused', startOverWaits: async () => true }));
    expect(one?.startOverWaits).toBe(true);
    expect([standsUnderNeedsYou(one!), wantsAttention(one!)]).toEqual([true, false]);
  });

  it('is not said where nobody asked, and one that could not be read is a blind spot', async () => {
    const [quiet] = await collectAttention(deps());
    expect(quiet).not.toHaveProperty('startOverWaits');
    const [unread] = await collectAttention(
      deps({
        startOverWaits: async () => {
          throw new Error('the ledger is locked');
        },
      }),
    );
    expect(unread).not.toHaveProperty('startOverWaits');
    expect(unread?.blindSpots).toEqual(['whether it is starting over: the ledger is locked']);
  });
});

describe('a grace period nobody chose at (0128 D7)', () => {
  it('names the data types, and is reason enough to send on its own', async () => {
    const [one] = await collectAttention(deps({ graceEndedWithoutAChoice: async () => ['email', 'file'] }));
    expect(one?.graceEnded).toEqual(['email', 'file']);
    expect(wantsAttention(one!)).toBe(true);
  });

  it('turns an unreadable one into a blind spot, not a quiet line', async () => {
    const [one] = await collectAttention(
      deps({
        graceEndedWithoutAChoice: async () => {
          throw new Error('the ledger is locked');
        },
      }),
    );
    expect(one?.blindSpots).toEqual(['the grace periods: the ledger is locked']);
    expect(one && 'graceEnded' in one).toBe(false);
  });
});

describe('a migration that failed until somebody acts (2026-12-23)', () => {
  it('names the data types, and is reason enough to send on its own', async () => {
    const [one] = await collectAttention(deps({ failingUntilSomebodyActs: async () => ['email', 'file'] }));
    expect(one?.failing).toEqual(['email', 'file']);
    expect(wantsAttention(one!)).toBe(true);
  });

  it('turns an unreadable one into a blind spot, not a quiet line', async () => {
    const [one] = await collectAttention(
      deps({
        failingUntilSomebodyActs: async () => {
          throw new Error('the ledger is locked');
        },
      }),
    );
    expect(one?.blindSpots).toEqual(['what the last passes failed on: the ledger is locked']);
    expect(one && 'failing' in one).toBe(false);
  });
});

describe('collectTenantAttention (0043 T4)', () => {
  // The appliance twin of the managed rule. It exists for parity as much as for
  // correctness — hard rule 5 — and these assert the same things in the same
  // words as managed's, which is the point rather than duplication.

  it('counts a tenant decision even when every mapping is done', () => {
    // The hole: `collectAttention` skips a `done` mapping BEFORE its reads, so
    // an appliance whose migrations are finished never counted decisions at all.
    return expect(
      collectTenantAttention({
        mappings: [{ mappingId: 'm-1', tenantId: 't-1' }],
        status: async () => 'done',
        listDeletions: async () => [],
        listMoves: async () => [],
        listFailures: async () => [],
    countAutoApplied: async () => 0,
    countSharing: async () => ({ open: 0, notRead: false }),
        countPendingDecisions: async () => 2,
      }),
    ).resolves.toEqual({ pendingDecisions: 2 });
  });

  it('counts each tenant once, however many mappings it has', () => {
    // Several mappings must not each claim the same tenant-level decision, or
    // the owner is told there are three when there is one.
    let calls = 0;
    return expect(
      collectTenantAttention({
        mappings: [
          { mappingId: 'm-1', tenantId: 't-1' },
          { mappingId: 'm-2', tenantId: 't-1' },
        ],
        status: async () => 'done',
        listDeletions: async () => [],
        listMoves: async () => [],
        listFailures: async () => [],
    countAutoApplied: async () => 0,
    countSharing: async () => ({ open: 0, notRead: false }),
        countPendingDecisions: async () => {
          calls += 1;
          return 1;
        },
      }),
    ).resolves.toEqual({ pendingDecisions: 1 }).then(() => expect(calls).toBe(1));
  });

  it('reports a decision queue it could not READ, rather than zero', async () => {
    // "I could not look" is not "nothing is waiting" (rule 9).
    const out = await collectTenantAttention({
      mappings: [{ mappingId: 'm-1', tenantId: 't-1' }],
      status: async () => 'done',
      listDeletions: async () => [],
      listMoves: async () => [],
      listFailures: async () => [],
    countAutoApplied: async () => 0,
    countSharing: async () => ({ open: 0, notRead: false }),
      countPendingDecisions: async () => {
        throw new Error('decisions table unreachable');
      },
    });

    expect(out.pendingDecisions).toBeUndefined();
    expect(out.blindSpots?.[0]).toContain('decisions table unreachable');
  });

  it('says nothing at all when there is genuinely nothing pending', async () => {
    // Silence stays the signal: an empty result must render no email.
    const out = await collectTenantAttention({
      mappings: [{ mappingId: 'm-1', tenantId: 't-1' }],
      status: async () => 'done',
      listDeletions: async () => [],
      listMoves: async () => [],
      listFailures: async () => [],
    countAutoApplied: async () => 0,
    countSharing: async () => ({ open: 0, notRead: false }),
      countPendingDecisions: async () => 0,
    });

    expect(out).toEqual({});
  });
});


describe('attentionForScreen — the appliance answers for its organisation too (hard rule 5)', () => {
  const m = (id: string) => ({ mappingId: id }) as never;

  it('asks the organisation when no migration reported', async () => {
    // The hole, on the appliance side. Managed closed it in routes/attention.ts;
    // hard rule 5 says the editions must not differ in MEANING, so the same
    // tenant must see the same thing from either server.
    let asked = 0;
    const out = await attentionForScreen([], [], async () => {
      asked++;
      return { pendingDecisions: 4 };
    });
    expect(asked).toBe(1);
    expect(out.tenant?.pendingDecisions).toBe(4);
  });

  it('does NOT ask when a migration reported, so one decision is not shown twice', async () => {
    let asked = 0;
    const out = await attentionForScreen([m('a')], [m('a')], async () => {
      asked++;
      return { pendingDecisions: 4 };
    });
    expect(asked).toBe(0);
    expect(out.tenant).toBeUndefined();
  });

  it('judges on what REPORTED, not on what the filter left to show', async () => {
    // `all=false` hides the quiet migrations, so the shown list can be empty
    // while migrations did report. Asking the organisation on the strength of
    // an empty VIEW would put its decisions on screen twice — once on the
    // quiet migration already carrying them, once as the organisation's own.
    let asked = 0;
    const out = await attentionForScreen([m('quiet')], [], async () => {
      asked++;
      return { pendingDecisions: 4 };
    });
    expect(asked, 'the filtered view is not evidence that nothing reported').toBe(0);
    expect(out.tenant).toBeUndefined();
    expect(out.mappings).toEqual([]);
  });

  it('omits the organisation when it has nothing to say', async () => {
    const out = await attentionForScreen([], [], async () => ({}));
    expect(out.tenant, 'an empty object would render an empty heading').toBeUndefined();
  });

  it('carries a blind spot with no count', async () => {
    const out = await attentionForScreen([], [], async () => ({
      blindSpots: ['the decision queue: no'],
    }));
    expect(out.tenant?.blindSpots).toEqual(['the decision queue: no']);
  });

  it('passes the shown list through untouched', async () => {
    const shown = [m('a'), m('b')];
    const out = await attentionForScreen([m('a'), m('b'), m('c')], shown, async () => ({}));
    expect(out.mappings).toBe(shown);
  });
});
