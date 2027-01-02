// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT WAITS ON SOMEBODY, COUNTED ONE WAY (workplan 0153 T3).
 *
 * Two places show a count from `GET /api/attention`: a person's card on
 * Migrations (*Needs you: 3*), and the menu beside *Needs you*. They count the
 * same things, so the menu's number is what the cards say added up, plus
 * what belongs to no card:
 *
 * - a migration's failures, which hold Finish back until somebody decides, and
 *   each data type whose grace period ended while nobody chose, which is no
 *   longer copied;
 * - a migration that failed until somebody acts (2026-12-23), as one thing: a
 *   sign-in that ended stops every data type, and is one button to press;
 * - a migration that is starting over and whose count waits for an answer
 *   (workplan 0190), as one thing: until then it copies nothing;
 * - the organisation's own decisions about a new mailbox, which belong to no
 *   migration. The read hangs them on the first migration that reports, or
 *   on the organisation's line when none does, so no card claims them and
 *   the menu counts them wherever they ride.
 *
 * NOT ITS DELETIONS AND MOVES (workplan 0189 T18, small finding d; the owner's
 * yes, 2026-12-29). Nothing stops for them: the copying goes on, and Finish
 * does not ask about them. They were in the number, so it grew whenever
 * somebody tidied their mailbox, and a number that does that gets ignored.
 * `canWait` counts them apart, for the quieter words beside the number.
 *
 * Not *Ready to switch*, which a card says in its stage, and not the sharing
 * checklist, which is worked after finishing and blocks nothing.
 *
 * NOR THE QUESTION WHETHER TO KEEP A MIGRATION in which nothing is left to do
 * (workplan 0189 T21). Nothing stops for it either, and it is no count: it is
 * said in words where the migration stands, and has a mail of its own. But
 * once it carries a day, that is the day the migration stops unless somebody
 * answers, since nobody confirmed it for a year. Then it is one thing that waits.
 *
 * A COUNT THAT COULD NOT BE TAKEN IS UNDEFINED, never zero (hard rule 9): a
 * failed read, or a queue the read could not look in (a blind spot). Not a
 * finished migration's, whose row holds its sharing checklist and nothing
 * counted here: one of those that could not be read left the menu with no
 * number for everything else (2026-12-23). *Needs you* names it itself.
 */
import type { MappingAttention, TenantAttention } from '@openmig/shared';

/** What waits on a person about one of their migrations. Undefined when it could not be counted. */
export const waitingOn: Count = (a, attentionRead) =>
  counted(
    a,
    attentionRead,
    (m) => m.failuresWaiting + (m.graceEnded?.length ?? 0) + [hasStopped(m), startOverWaits(m), stopsSoon(m)].filter(Boolean).length,
  );

/** What somebody may look at when it suits them: nothing stops for it. Undefined when it could not be counted. */
export const canWait: Count = (a, attentionRead) => counted(a, attentionRead, (m) => m.deletionsWaiting + m.movesWaiting);

/** One of the two counts of one migration; undefined when it could not be taken. */
type Count = (a: MappingAttention | undefined, attentionRead: boolean) => number | undefined;

function counted(
  a: MappingAttention | undefined,
  attentionRead: boolean,
  of: (m: MappingAttention) => number,
): number | undefined {
  if (!attentionRead) return undefined;
  if (!a || a.finished === true) return 0;
  if ((a.blindSpots?.length ?? 0) > 0) return undefined;
  return of(a);
}

/** One of the two counts, over a person's migrations. Undefined when any of it could not be counted. */
export function addedUp(
  attention: ReadonlyArray<MappingAttention | undefined>,
  attentionRead: boolean,
  count: Count,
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

/** Whether it is starting over, and its count waits for an answer. */
const startOverWaits = (a: MappingAttention | undefined): boolean => a?.startOverWaits === true;

/** Whether it stops on a day that was said, unless somebody confirms it (terms §8). */
const stopsSoon = (a: MappingAttention | undefined): boolean => a?.keepOrFinish?.stopsFrom !== undefined;

/**
 * Where on a person's page what waits on them is said: beside their migrations
 * when one has stopped, stops soon or is starting over, since the steps before
 * switching say nothing of that; else the steps, which say the rest.
 */
export function whereItWaits(attention: ReadonlyArray<MappingAttention | undefined>): '#migrations' | '#before-you-switch' {
  return attention.some((a) => hasStopped(a) || startOverWaits(a) || stopsSoon(a)) ? '#migrations' : '#before-you-switch';
}

/** Everything waiting on the organisation, for the menu. Undefined when any of it could not be counted. */
export function needsYouTotal(attention: {
  readonly mappings: readonly MappingAttention[];
  readonly tenant?: TenantAttention;
}): number | undefined {
  if ((attention.tenant?.blindSpots?.length ?? 0) > 0) return undefined;
  const total = addedUp(attention.mappings, true, waitingOn);
  if (total === undefined) return undefined;
  return attention.mappings.reduce((sum, m) => sum + m.pendingDecisions, total + (attention.tenant?.pendingDecisions ?? 0));
}

/** Everything that can wait, for the quieter words under the menu's entry. Undefined as above. */
export function canWaitTotal(attention: { readonly mappings: readonly MappingAttention[] }): number | undefined {
  return addedUp(attention.mappings, true, canWait);
}
