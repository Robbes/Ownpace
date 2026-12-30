// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHEN A PERSON'S FIRST COPY IS IN (workplan 0154 T7).
 *
 * The owner, 2026-09-28, on the first-copy email: *"One per person"*. It is
 * sent once, when the last of a person's migrations finishes its first
 * complete pass, and names each data type. This is the rule for "finished",
 * for both editions: the managed worker asks it about a person, the appliance
 * about its one person, who is every migration it has.
 *
 * A DATA TYPE HAS ARRIVED when a pass over it reached the end: its
 * `migration_status.completed_at`, which `markCompleted` alone writes. It is
 * the stages' *copied once* (`completedOnce`, `stage.ts`) and the managed
 * tick's *first copy finished* (0156 T5). One thing clears it: *Copy
 * everything* (`reopenFirstCopy`, ledger), because the end it reached was the
 * end of the last 90 days.
 *
 * WHICH DATA TYPES COUNT: those in the migration's scope that will be copied.
 * Not one its owner stopped (0128 T4), not one waiting to start (`ready`,
 * photos waiting for a Takeout export), and not one ended (`done`, 0128 T3)
 * before it arrived, whose passes stopped with the ending: any of them would
 * hold the news of the mail back for a copy nobody is making, and the ended
 * one did, for good (an outside, read-only check of 2026-12-01, RSK-01 F14).
 * One paused, or ended, after it arrived has still arrived. So has one that
 * gave its place back because nobody confirmed it for a year (`ready` again,
 * 0189 T21).
 *
 * A MIGRATION IS IN when it has a data type that counts and every one that
 * counts has arrived. One with none, made and never started, is not: nothing
 * has arrived. Nor is one of only the last 90 days, however complete its
 * window is (workplan 0170; 2026-12-23): what is older is still at the old
 * address. It is in once it was broadened and the older items were copied
 * too. A PERSON IS IN when every migration of theirs is.
 *
 * WHAT THE MAIL THEN SAYS is counts, never *everything* (`FirstCopyCount`): a
 * pass reaches the end with items it could not copy, and leaves the mail in
 * Trash and Spam where it is.
 */
import { DISCOVERY_DOMAINS, type DiscoveryDomain } from './discovery.ts';

/** One data type of one migration, as its first copy reads it (`readFirstCopyFacts`, ledger). */
export interface FirstCopyDataType {
  readonly domain: DiscoveryDomain;
  /** Its phase: its path's state, or the migration's status where it has no path. */
  readonly phase: string;
  /** Stopped by its owner (0128 T4). */
  readonly stopped: boolean;
  /** A pass over it reached the end (`completed_at`). */
  readonly completed: boolean;
}

/** One migration's data types, as its first copy reads them. */
export interface FirstCopyFacts {
  readonly dataTypes: readonly FirstCopyDataType[];
  /** It copies only the last 90 days, until its owner broadens it (workplan 0170). */
  readonly recentOnly?: boolean;
}

export interface FirstCopy {
  /** Every migration's first copy is in. */
  readonly complete: boolean;
  /** The data types that count, across the migrations, each once, in the product's order. */
  readonly domains: readonly DiscoveryDomain[];
}

/** Whether a first copy of this data type is still to be waited for, or has arrived. */
const counts = (d: FirstCopyDataType): boolean =>
  !d.stopped && !((d.phase === 'ready' || d.phase === 'done') && !d.completed);

/** Whether a person's migrations have all finished their first copy (0154 T7). */
export function firstCopyOf(migrations: readonly FirstCopyFacts[]): FirstCopy {
  const counted = migrations.map((m) => m.dataTypes.filter(counts));
  const complete =
    counted.length > 0 &&
    !migrations.some((m) => m.recentOnly === true) &&
    counted.every((types) => types.length > 0 && types.every((d) => d.completed));
  const named = new Set(counted.flat().map((d) => d.domain));
  return { complete, domains: DISCOVERY_DOMAINS.filter((d) => named.has(d)) };
}

/** What one data type's first copy came to (`readFirstCopyCounts`, ledger). */
export interface FirstCopyCounts {
  /** Copied by a pass: the report's *Arrived*. */
  readonly arrived: number;
  /** Left as they are: already on the new system, or changed there since (0124 T2). */
  readonly leftAsIs: number;
  /** Not copied: still tried or waiting for a decision, or left behind by one. */
  readonly notCopied: number;
}

/** One migration's data types beside what its copy came to, for the mail. */
export interface CountedFirstCopy {
  readonly facts: FirstCopyFacts;
  readonly counts: Partial<Record<DiscoveryDomain, FirstCopyCounts>>;
}

/** One data type's line in the first-copy mail. */
export interface FirstCopyCount extends FirstCopyCounts {
  readonly domain: DiscoveryDomain;
}

/**
 * The counts of several migrations as one line per data type, in the product's
 * order. A data type copied to the end with nothing in it is said as 0, never
 * left out.
 *
 * Of each migration, only the data types whose first copy counts there
 * (`counts`): one its owner stopped part-way holds the mail back for nobody,
 * and until 2026-12-23 its half copy was added to the line of another
 * migration's data type of the same name.
 */
export function countFirstCopy(migrations: readonly CountedFirstCopy[]): FirstCopyCount[] {
  return firstCopyOf(migrations.map((m) => m.facts)).domains.map((domain) => {
    const mine = migrations.flatMap((m) =>
      m.facts.dataTypes.some((d) => d.domain === domain && counts(d)) ? (m.counts[domain] ?? []) : [],
    );
    const sum = (of: keyof FirstCopyCounts) => mine.reduce((n, c) => n + c[of], 0);
    return { domain, arrived: sum('arrived'), leftAsIs: sum('leftAsIs'), notCopied: sum('notCopied') };
  });
}
