// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A READ-BACK, IN PARTS (2026-12-23).
 *
 * *Read everything back* reads each item from the destination (`confirm` runs,
 * workplan 0117 T2). It was one job, and a job has an hour: at ten reads a
 * second some 36,000 items, after which it was killed, its run row left open,
 * and the next press began at the first item again. A larger account never
 * got to the end.
 *
 * So a read-back is made of parts. Each is a job and a run row of its own; it
 * stops taking items well before its job would be killed, asks for the next
 * one, and closes. They are one read-back by what each row keeps under
 * `stats.readBack` ({@link ReadBackPart}), and nothing else holds it together:
 * what is left to read is read off the items, by when each was last answered.
 *
 * Both editions run it by the same rules. The managed one's next part is a job
 * on its queue; the appliance's is the next turn of a loop.
 */

import { PASS_SOFT_DEADLINE_MS } from './pass-deadline.ts';
import { DISCOVERY_DOMAINS, type DiscoveryDomain } from './discovery.ts';

/**
 * How long one part may run: `run-confirmation`'s `maxDurationSeconds` in the
 * job catalog, in milliseconds; `a-read-back-asks-for-its-next-part` in
 * `apps/worker` holds the two together. A `running` row older than this has no
 * process any more: a part opens its row after its job began.
 */
export const READ_BACK_PART_LIMIT_MS = 3_600_000;

/** When a part stops taking items: 50 minutes after its job began, as a pass does and for its reasons. */
export const READ_BACK_PART_DEADLINE_MS = PASS_SOFT_DEADLINE_MS;

/**
 * When a part ends whatever it is reading: two minutes before its job is
 * killed. One large file can take longer to read than the ten minutes after the
 * deadline. A read that is left halfway has written nothing, and the next part
 * begins with that item.
 */
export const READ_BACK_PART_ENDS_BY_MS = READ_BACK_PART_LIMIT_MS - 2 * 60_000;

/**
 * How long a read-back is believed to go on between two parts without a
 * question: two hours from the moment the last one closed. A next part waits in
 * its queue behind other organisations' parts, an hour at most each, and behind
 * an operator's hold, which can take longer, so after this the queue is asked
 * (`goesOn` in `confirmed-list-read.ts`). One that never came (its job failed
 * before it opened a row, somebody cancelled it) would otherwise read as going
 * on for ever. A part that starts later shows itself by its own row.
 */
export const READ_BACK_NEXT_PART_WITHIN_MS = 2 * READ_BACK_PART_LIMIT_MS;

/** What a part's run row keeps of the read-back it belongs to, under `stats.readBack`. */
export interface ReadBackPart {
  /** The read-back's id: every part of it, and every attempt of a part, carries the same one. */
  readonly id: string;
  /**
   * When the read-back began (ISO 8601). It is about the items written to the
   * destination before this, and one of them is read when its answer is later.
   */
  readonly since: string;
  /** How many of its items were done when this part began. */
  readonly before: number;
  /** The data types it reads: those its first part could open. Absent until that part had tried. */
  readonly domains?: readonly DiscoveryDomain[];
  /** This part stopped at its deadline, and asked for a next one before it closed. */
  readonly continues?: true;
}

/**
 * The read-back a run row's `stats` name, or undefined. CHECKED, never cast:
 * another build may have written the column, and a screen counts with it.
 */
export function readBackPartOf(stats: unknown): ReadBackPart | undefined {
  const value = (stats as { readBack?: unknown } | null | undefined)?.readBack;
  if (typeof value !== 'object' || value === null) return undefined;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string' || typeof v.since !== 'string' || Number.isNaN(Date.parse(v.since))) return undefined;
  if (typeof v.before !== 'number' || !Number.isFinite(v.before)) return undefined;
  const domains = Array.isArray(v.domains) ? DISCOVERY_DOMAINS.filter((d) => (v.domains as unknown[]).includes(d)) : undefined;
  return {
    id: v.id,
    since: v.since,
    before: v.before,
    ...(domains !== undefined ? { domains } : {}),
    ...(v.continues === true ? { continues: true } : {}),
  };
}
