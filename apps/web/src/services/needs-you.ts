// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT WAITS ON SOMEBODY, COUNTED ONE WAY (workplan 0153 T3).
 *
 * Two places show a count from `GET /api/attention`: a person's card on
 * Migrations (*Needs you: 3*), and the menu beside *Needs you*. They count the
 * same things, so the menu's number is what the cards say added up, plus
 * what belongs to no card:
 *
 * - a migration's failures waiting, and each data type whose grace period
 *   ended while nobody chose;
 * - a migration that failed until somebody acts (2026-12-23), as one thing: a
 *   sign-in that ended stops every data type, and is one button to press;
 * - the organisation's own decisions about a new mailbox, which belong to no
 *   migration. The read hangs them on the first migration that reports, or
 *   on the organisation's line when none does, so no card claims them and
 *   the menu counts them wherever they ride.
 *
 * Not *Ready to switch*, which a card says in its stage, and not the sharing
 * checklist, which is worked after finishing and blocks nothing.
 *
 * WHAT STOPS IS WHAT COUNTS (workplan 0189 T18, small finding d; the owner,
 * 2026-12-29). The count added a migration's deletions and moves to its
 * failures. A failure blocks the switch. A deletion or a move that waits
 * blocks nothing: the copy stays as it is until somebody decides. So the
 * count grew whenever somebody tidied their old mailbox, and a count that
 * always grows is a count nobody reads. Those two are counted apart now
 * (`optionalOn`, `optionalTotal`) and said beside the count, quieter, in the
 * words of a step that may be done and need not be.
 *
 * A COUNT THAT COULD NOT BE TAKEN IS UNDEFINED, never zero (hard rule 9): a
 * failed read, or a queue the read could not look in (a blind spot). Not a
 * finished migration's, whose row holds its sharing checklist and nothing
 * counted here: one of those that could not be read left the menu with no
 * number for everything else (2026-12-23). *Needs you* names it itself.
 */
import type { MappingAttention, TenantAttention } from '@openmig/shared';

/** What waits on a person about one of their migrations. Undefined when it could not be counted. */
export function waitingOn(a: MappingAttention | undefined, attentionRead: boolean): number | undefined {
  if (!attentionRead) return undefined;
  if (!a || a.finished === true) return 0;
  if ((a.blindSpots?.length ?? 0) > 0) return undefined;
  return a.failuresWaiting + (a.graceEnded?.length ?? 0) + (hasStopped(a) ? 1 : 0);
}

/**
 * What may be done about one of their migrations and need not be: the
 * deletions and the moves that wait. Nothing stops for them and nothing is
 * blocked. Undefined when it could not be counted.
 */
export function optionalOn(a: MappingAttention | undefined, attentionRead: boolean): number | undefined {
  if (!attentionRead) return undefined;
  if (!a || a.finished === true) return 0;
  if ((a.blindSpots?.length ?? 0) > 0) return undefined;
  return a.deletionsWaiting + a.movesWaiting;
}

/** Whether a data type of it failed until somebody acts (`failing`, by the server's own rule). */
const hasStopped = (a: MappingAttention | undefined): boolean => (a?.failing?.length ?? 0) > 0;

/**
 * Where on a person's page what waits on them is said: beside their migrations
 * when one has stopped, since the steps before switching say nothing of that;
 * else the steps, which say the rest.
 */
export function whereItWaits(attention: ReadonlyArray<MappingAttention | undefined>): '#migrations' | '#before-you-switch' {
  return attention.some(hasStopped) ? '#migrations' : '#before-you-switch';
}

/** Everything waiting on the organisation, for the menu. Undefined when any of it could not be counted. */
export function needsYouTotal(attention: {
  readonly mappings: readonly MappingAttention[];
  readonly tenant?: TenantAttention;
}): number | undefined {
  if ((attention.tenant?.blindSpots?.length ?? 0) > 0) return undefined;
  let total = attention.tenant?.pendingDecisions ?? 0;
  for (const m of attention.mappings) {
    const n = waitingOn(m, true);
    if (n === undefined) return undefined;
    total += n + m.pendingDecisions;
  }
  return total;
}

/**
 * Every deletion and move that waits in the organisation's migrations, for
 * the menu to say beside its count. Undefined when a migration's queues could
 * not be read. The organisation's own decisions are none of these, so a read
 * that could not look at those leaves this count standing.
 */
export function optionalTotal(attention: { readonly mappings: readonly MappingAttention[] }): number | undefined {
  let total = 0;
  for (const m of attention.mappings) {
    const n = optionalOn(m, true);
    if (n === undefined) return undefined;
    total += n;
  }
  return total;
}
