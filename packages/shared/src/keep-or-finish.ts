// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * KEEP IT, OR FINISH IT? What a screen, the summary and the mail say of a
 * migration in which nothing is left to do (terms §8; ADR-0014; workplan 0189
 * T21). When it is asked is the managed edition's rule
 * (`packages/managed/src/keep-or-finish.ts`): an appliance has no plan to
 * count for, and never asks.
 */

/** Why nothing is left to do in a migration that still holds its place. */
export const NOTHING_LEFT = [
  /** Everything it copies is copied, and it goes on looking for what is new. */
  'copied',
  /** The same, of the last 90 days only (workplan 0170): what is older waits for *Copy everything*. */
  'recent_copied',
  /** Its owner chose *Keep copying* after the switch (0117 T1). */
  'kept_copying',
  /** It is paused: it copies nothing, and it holds its place. */
  'paused',
] as const;
export type NothingLeft = (typeof NOTHING_LEFT)[number];

/**
 * Why it is asked. `a_year`: something may still be left to do, but nobody
 * confirmed it for a year (terms §8, the second commitment), and then it stops
 * on the day the question carries.
 */
export const WHY_ASKED = [...NOTHING_LEFT, 'a_year'] as const;
export type WhyAsked = (typeof WHY_ASKED)[number];

/** The question as it stands on one migration. */
export interface KeepOrFinishQuestion {
  readonly why: WhyAsked;
  /**
   * Since when, ISO: when everything was copied, when it was paused, or when
   * its owner chose to keep copying. For `a_year`, when it was last confirmed.
   */
  readonly since: string;
  /**
   * The plan this month bills, by its id, while the migration counts for one
   * that is paid for. Absent where the month costs nothing.
   */
  readonly plan?: string;
  /**
   * The day it stops without an answer, `YYYY-MM-DD`: nobody confirmed it for
   * twelve months, and that month is not billed. Only once that day was said,
   * about a month ahead, and never where the month costs nothing.
   */
  readonly stopsFrom?: string;
}
