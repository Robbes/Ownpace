// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What the appliance's digest collects, separated from what it reads from
 * (workplan 0030 T3, tested after the fact — the same treatment the managed
 * loop got, and for the same reason).
 *
 * The appliance and managed collect differently on purpose: the appliance
 * walks the mappings it was configured with and asks each one's own lifecycle
 * status, while managed enumerates tenants from a database. What they must
 * NOT differ on is what any of it MEANS — so both hand their rows to
 * `summariseQueues` in shared, and both apply the rules pinned here:
 *
 *  - a `done` mapping is skipped BEFORE its reads (a finished migration keeps
 *    its history but stops nagging);
 *  - a read that failed is a BLIND SPOT carrying the server's own words, not
 *    a zero — "I found nothing" and "I could not look" must never arrive as
 *    the same email (hard rule 9);
 *  - the pending-decision count is taken ONCE per tenant, because a decision
 *    about a new mailbox belongs to no mapping yet and two mappings each
 *    claiming it would double it.
 *
 * The seam is here rather than inline in `start()` because that function is
 * a thousand lines of wiring, and a rule buried in wiring is a rule with no
 * test.
 */

import type { DiscoveryDomain, TenantAttention } from '@openmig/shared';
import {
  finishedAttention,
  summariseQueues,
  reportsToDigest,
  type MappingAttention,
  type DeletionRow,
  type MoveRow,
  type FailureRow,
  type SharingCount,
} from '@openmig/shared';

/** One configured mapping, as the collector needs to see it. */
export interface CollectMapping {
  /** The id an owner sees and the digest prints. */
  readonly mappingId: string;
  /** The tenant this mapping belongs to — the scope of the decision count. */
  readonly tenantId: string;
}

export interface CollectDeps {
  readonly mappings: readonly CollectMapping[];
  /** The mapping's own lifecycle status, or a throw this turns into a blind spot. */
  status(mapping: CollectMapping): Promise<string | undefined>;
  listDeletions(mapping: CollectMapping): Promise<readonly DeletionRow[]>;
  listMoves(mapping: CollectMapping): Promise<readonly MoveRow[]>;
  listFailures(mapping: CollectMapping): Promise<readonly FailureRow[]>;
  /** Relocations auto-applied for this mapping in the digest window (ADR-0031, 0048). */
  countAutoApplied(mapping: CollectMapping): Promise<number>;
  /** This mapping's sharing checklist: its open rows, and whether it has any (ADR-0032, 0052 T6a). */
  countSharing(mapping: CollectMapping): Promise<SharingCount>;
  /**
   * The data types whose grace period ended while nobody chose (0128 D7, T5
   * slice 7c). Optional: a caller that does not ask reports none.
   */
  graceEndedWithoutAChoice?(mapping: CollectMapping): Promise<readonly DiscoveryDomain[]>;
  /**
   * The data types whose last pass failed for a cause only a person can end
   * (2026-12-23). Optional, as the one above.
   */
  failingUntilSomebodyActs?(mapping: CollectMapping): Promise<readonly DiscoveryDomain[]>;
  /**
   * Whether it is starting over and its count waits for a yes (workplan 0190). The screen asks it, and
   * the digest does not. Optional, as the two above.
   */
  startOverWaits?(mapping: CollectMapping): Promise<boolean>;
  countPendingDecisions(tenantId: string): Promise<number>;
}

/** What the digest would say right now. Never throws for one queue's sake. */
export async function collectAttention(deps: CollectDeps): Promise<MappingAttention[]> {
  const out: MappingAttention[] = [];
  const decisionsCountedFor = new Set<string>();

  for (const mapping of deps.mappings) {
    const blindSpots: string[] = [];
    const guarded = async <T>(what: string, read: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await read();
      } catch (err) {
        blindSpots.push(`${what}: ${err instanceof Error ? err.message : String(err)}`);
        return fallback;
      }
    };

    const status = await guarded(
      "the migration's own status",
      () => deps.status(mapping),
      undefined,
    );
    // Checked before the reads, so a finished migration costs the digest four
    // queries less as well as costing its owner no email.
    if (!reportsToDigest(status)) continue;

    const deletions = await guarded('the deletions queue', () => deps.listDeletions(mapping), []);
    const moves = await guarded('the moves queue', () => deps.listMoves(mapping), []);
    const failures = await guarded('the failures queue', () => deps.listFailures(mapping), []);
    const autoApplied = await guarded(
      'the auto-apply record',
      () => deps.countAutoApplied(mapping),
      0,
    );
    const sharing = await guarded('the sharing checklist', () => deps.countSharing(mapping), {
      open: 0,
      notRead: false,
    });
    const graceEnded = deps.graceEndedWithoutAChoice
      ? await guarded('the grace periods', () => deps.graceEndedWithoutAChoice!(mapping), [] as readonly DiscoveryDomain[])
      : [];
    const failing = deps.failingUntilSomebodyActs
      ? await guarded(
          'what the last passes failed on',
          () => deps.failingUntilSomebodyActs!(mapping),
          [] as readonly DiscoveryDomain[],
        )
      : [];
    const startOverWaits = deps.startOverWaits
      ? await guarded('whether it is starting over', () => deps.startOverWaits!(mapping), false)
      : false;

    // Once per tenant. The FIRST reportable mapping of a tenant carries the
    // count; the rest report zero rather than repeating it.
    const first = !decisionsCountedFor.has(mapping.tenantId);
    decisionsCountedFor.add(mapping.tenantId);
    const pendingDecisions = first
      ? await guarded('the decision queue', () => deps.countPendingDecisions(mapping.tenantId), 0)
      : 0;

    out.push(
      // No `name`: on the appliance `mappingId` IS the config's own name —
      // `index.ts` writes it into `mailbox_mapping.name` — so the id it prints
      // is already the one the operator chose. The managed side is where `id`
      // is a UUID and the name lives in its own column.
      summariseQueues({ id: mapping.mappingId }, {
        deletions,
        moves,
        failures,
        pendingDecisions,
        status,
        autoApplied,
        sharingOpen: sharing.open,
        sharingNotRead: sharing.notRead,
        graceEnded,
        failing,
        startOverWaits,
        blindSpots,
      }),
    );
  }

  return out;
}

/**
 * The finished migrations, for the SCREEN and never the digest: each with its
 * open sharing rows, which ADR-0032 has worked after finishing, and nothing
 * else read (2026-12-23). The managed twin is `finished` in
 * `routes/attention.ts`.
 *
 * Finished is every migration that `collectAttention`, just before, had
 * nothing to report of: that one names all the others, one whose status could
 * not be read among them. This read each status again itself until 2026-12-24,
 * and one that failed only that time was dropped, so a finished migration's
 * open shares were on no screen, with nothing said.
 */
export async function collectFinished(
  deps: CollectDeps,
  reported: readonly MappingAttention[],
): Promise<MappingAttention[]> {
  const goesOn = new Set(reported.map((m) => m.mappingId));
  const out: MappingAttention[] = [];
  for (const mapping of deps.mappings) {
    if (goesOn.has(mapping.mappingId)) continue;
    const ref = { id: mapping.mappingId };
    out.push(
      await deps.countSharing(mapping).then(
        ({ open }) => finishedAttention(ref, open),
        (err) =>
          finishedAttention(ref, 0, [`the sharing checklist: ${err instanceof Error ? err.message : String(err)}`]),
      ),
    );
  }
  return out;
}

/**
 * What is waiting on the TENANT rather than on any one migration (0043 T4).
 *
 * The appliance's twin of the managed rule, and it exists for parity as much as
 * for correctness: hard rule 5 says the editions do not differ, and a decision
 * that reaches a managed customer's inbox while an appliance owner gets only a
 * log line is exactly the kind of difference that rule forbids.
 *
 * Kept SEPARATE from `collectAttention` rather than folded into its return
 * type. Reshaping that signature would have churned its fourteen tests to prove
 * nothing new — the behaviour being added is not a change to how mappings are
 * collected, and a diff that says so is easier to review.
 *
 * The caller decides when to ask: only when no mapping reported, mirroring
 * managed. With live mappings the decisions already ride on the first one.
 */
/**
 * The Attention SCREEN's envelope: the migrations, and the organisation when
 * no migration reported (the same rule this file's digest caller applies).
 *
 * Extracted rather than left in the HTTP handler for the reason the managed
 * side gives in `routes/attention.ts`: a rule buried in a handler is a rule
 * with no test, and this one decides whether a tenant whose every migration
 * is `done` sees its pending decisions at all.
 *
 * `reported` is the UNFILTERED list. The `all=false` view can be empty while
 * migrations did report — a quiet one is still a report — and asking the
 * organisation on the strength of an empty VIEW would put its decisions on
 * screen twice: once on the quiet migration carrying them, once as the
 * organisation's own.
 */
export async function attentionForScreen(
  reported: readonly MappingAttention[],
  shown: readonly MappingAttention[],
  readOrganisation: () => Promise<TenantAttention>,
): Promise<{ mappings: readonly MappingAttention[]; tenant?: TenantAttention }> {
  if (reported.length > 0) return { mappings: shown };
  const tenant = await readOrganisation();
  // An empty object would render an empty heading; absent says "nothing".
  const wants = tenant.pendingDecisions !== undefined || tenant.blindSpots !== undefined;
  return { mappings: shown, ...(wants ? { tenant } : {}) };
}

export async function collectTenantAttention(deps: CollectDeps): Promise<TenantAttention> {
  const seen = new Set<string>();
  let pendingDecisions = 0;
  const blindSpots: string[] = [];

  for (const mapping of deps.mappings) {
    if (seen.has(mapping.tenantId)) continue;
    seen.add(mapping.tenantId);
    try {
      pendingDecisions += await deps.countPendingDecisions(mapping.tenantId);
    } catch (err) {
      // A queue that could not be READ is not a queue that is empty (rule 9).
      blindSpots.push(
        `the decision queue: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return {
    ...(pendingDecisions > 0 ? { pendingDecisions } : {}),
    ...(blindSpots.length > 0 ? { blindSpots } : {}),
  };
}

