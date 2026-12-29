// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT WAITS ON SOMEBODY, COUNTED ONE WAY (workplan 0153 T3).
 *
 * Two places show a count from `GET /api/attention`: a person's card on
 * Migrations (*Needs you: 3*), and the menu beside *Needs you*. They count the
 * same things, so the menu's number is what the cards say added up, plus
 * what belongs to no card. ONLY WHAT STOPS OR BLOCKS (workplan 0189 T18, small
 * finding d; the owner, 2026-12-29):
 *
 * - a migration's failures waiting, which hold up finishing, and each data
 *   type whose grace period ended while nobody chose;
 * - a migration that failed until somebody acts (2026-12-23), as one thing: a
 *   sign-in that ended stops every data type, and is one button to press;
 * - the organisation's own decisions about a new mailbox, which belong to no
 *   migration. The read hangs them on the first migration that reports, or
 *   on the organisation's line when none does, so no card claims them and
 *   the menu counts them wherever they ride.
 *
 * DELETIONS AND MOVES ARE COUNTED APART (`toLookAt`), and said beside it more
 * quietly: *3 to look at*. Nothing stops for them and nothing in the new
 * account changes while they wait. They were in the number until 2026-12-29,
 * so it grew whenever somebody tidied their mailbox, and a number that does
 * that gets ignored.
 *
 * Not *Ready to switch*, which a card says in its stage, and not the sharing
 * checklist, which is worked after finishing and blocks nothing.
 *
 * A COUNT THAT COULD NOT BE TAKEN IS UNDEFINED, never zero (hard rule 9): a
 * failed read, or a queue the read could not look in (a blind spot). Not a
 * finished migration's, whose row holds its sharing checklist and nothing
 * counted here: one of those that could not be read left the menu with no
 * number for everything else (2026-12-23). *Needs you* names it itself.
 */
import type { MappingAttention, TenantAttention } from '@openmig/shared';

/** What stops or blocks one of a person's migrations until they act. Undefined when it could not be counted. */
export function waitingOn(a: MappingAttention | undefined, attentionRead: boolean): number | undefined {
  if (!attentionRead) return undefined;
  if (!a || a.finished === true) return 0;
  if ((a.blindSpots?.length ?? 0) > 0) return undefined;
  return a.failuresWaiting + (a.graceEnded?.length ?? 0) + (hasStopped(a) ? 1 : 0);
}

/** Its deletions and moves nobody has looked at yet: nothing stops for them. Undefined when it could not be counted. */
export function toLookAt(a: MappingAttention | undefined, attentionRead: boolean): number | undefined {
  if (waitingOn(a, attentionRead) === undefined) return undefined;
  if (!a || a.finished === true) return 0;
  return a.deletionsWaiting + a.movesWaiting;
}

/** One of the two counts over several migrations. Undefined when any of them could not be counted. */
export function countOver(
  count: typeof waitingOn,
  attention: ReadonlyArray<MappingAttention | undefined>,
  attentionRead: boolean,
): number | undefined {
  let total = 0;
  for (const a of attention) {
    const n = count(a, attentionRead);
    if (n === undefined) return undefined;
    total += n;
  }
  return total;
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

/** Everything that stops or blocks in the organisation, and its own decisions, for the menu. Undefined when any of it could not be counted. */
export function needsYouTotal(attention: {
  readonly mappings: readonly MappingAttention[];
  readonly tenant?: TenantAttention;
}): number | undefined {
  if ((attention.tenant?.blindSpots?.length ?? 0) > 0) return undefined;
  const stops = countOver(waitingOn, attention.mappings, true);
  if (stops === undefined) return undefined;
  return attention.mappings.reduce((sum, m) => sum + m.pendingDecisions, stops + (attention.tenant?.pendingDecisions ?? 0));
}
