// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE LINE PER DATA TYPE: ITS STAGE, AND ONE SENTENCE UNDER IT (workplan 0154
 * T1 (b) and (d)).
 *
 * A person's card and their page drew every data type of a migration with the
 * migration's stage, read from the list's lifecycle word, and a last pass. With
 * the progress read (`progress-service.ts`) each data type has its own stage,
 * from its own phase, stop and pass, and a sentence that says how far it is:
 *
 * | stage            | the sentence |
 * |------------------|--------------|
 * | Copying          | *1,204 of ~2,000 · last active 4 minutes ago* |
 * | Kept in step     | *18,234 of ~19,000 · last pass 2 minutes ago* |
 * |                  | *All 412 copied · last pass 2 minutes ago* (once the copies are all of it) |
 * |                  | *210 of ~612 · 402 left as they are* (the last pass dropped for the budget) |
 * | Ready to switch  | *The check passed yesterday* |
 * | Failed, Paused   | *18,234 of ~19,000 · last pass 3 days ago* |
 * | Switching, Done  | *18,234 of ~19,000* |
 * | Not started      | nothing: the stage says it |
 *
 * The count is T2's (`progress-totals.ts`): *of ~* a total discovery found,
 * *total not known* where it found none, never *of 0*. Files lead with their
 * bytes when both sides were measured, *12.4 of ~38 GB*, as the drawing
 * has them (`wf-migrations-page.svg`): for files the bytes are the measure a
 * person knows. T3's time left joins the sentence when it is built.
 *
 * READY TO SWITCH IS NEVER GUESSED. It needs the check passed, as the Finish
 * page reads it, and the failures that block Finish counted: where they could
 * not be counted, the line stays *Kept in step* (hard rule 9). A migration of
 * only the last 90 days never says it (the owner's D8, workplan 0170).
 *
 * Pure, so a test can hold every rule; the component draws what this returns.
 */
import {
  isWindowedDomain,
  leastAdvancedStage,
  stageOf,
  type CheckFacts,
  type DiscoveryDomain,
  type MigrationWindowView,
  type DomainProgress,
  type FailureCategory,
  type MappingAttention,
  type MigrationProgressReport,
  type ProgressReport,
  type Stage,
} from '@openmig/shared';
import type { Locale } from '../i18n/strings.ts';
import { allCopied, bytesOfAbout, progressTotals } from './progress-totals.ts';

/** What a line's sentence reads of a row: its counts and its last pass. */
export type LineRow = Pick<
  DomainProgress,
  | 'domain'
  | 'itemsSynced'
  | 'itemsFound'
  | 'itemsAdopted'
  | 'bytesTransferred'
  | 'bytesFound'
  | 'lastSyncedAt'
  | 'lastActiveAt'
  | 'listedButEmpty'
> & {
  /**
   * What failed, is tried again or waits for a decision, where the row says
   * so itself: a person's progress page does (`ViewRow`), a member's progress
   * read does not. Read by *All N copied* alone (`nothingWaits`).
   */
  readonly itemsFailed?: number;
  readonly itemsRetrying?: number;
  readonly itemsNeedingDecision?: number;
};

/**
 * What a line's sentence is read from: a row's counts and the migration's
 * check. A person's progress page has these and not a row's phase, since its
 * stage is worked out on the server (0154 T8), so the sentence asks for no more.
 */
export interface SentenceFacts {
  readonly row: LineRow | undefined;
  readonly check: CheckFacts;
  /**
   * The failures that wait on a member, where the reader counted them: a
   * member's card does, from the attention read, and says undefined where
   * that could not look. Absent on a person's page, whose rows carry their
   * own counts. Read by *All N copied* alone (`nothingWaits`).
   */
  readonly failuresWaiting?: number | undefined;
}

/**
 * Whether nothing of a data type is known to have failed, to be tried again
 * or to wait, AND that was counted: by the row's own counts where it carries
 * them, else by what waits on a member. Where neither says, the answer is no
 * (hard rule 9): *All 412 copied* is never said on a guess.
 */
function nothingWaits(f: SentenceFacts): boolean {
  const row = f.row;
  if (!row) return false;
  if ((row.itemsFailed ?? 0) > 0 || (row.itemsRetrying ?? 0) > 0 || (row.itemsNeedingDecision ?? 0) > 0) return false;
  return f.failuresWaiting === undefined ? row.itemsFailed !== undefined : f.failuresWaiting === 0;
}

/** What one line is read from. */
export interface LineFacts extends SentenceFacts {
  /** The data type's row from the progress read; absent when no pass has touched it. */
  readonly row: DomainProgress | undefined;
  /** The migration's lifecycle word, for a data type with no row. */
  readonly migrationStatus: string;
  /** The migration's check. */
  readonly check: CheckFacts;
  /** The failures that block Finish, or undefined when they could not be counted. */
  readonly failuresWaiting: number | undefined;
  /** It copies only the last 90 days: not switched over before *Copy everything* (workplan 0170, D8). */
  readonly recentOnly?: boolean;
  /** Its migration is starting over (workplan 0190 T7). */
  readonly startingOver?: boolean;
}

/** A data type's stage, from its own facts. */
export function lineStage(f: LineFacts): Stage | undefined {
  const row = f.row;
  return stageOf({
    phase: row?.phase ?? f.migrationStatus,
    ...(row?.stopped ? { stopped: true } : {}),
    ...(row ? { domainState: row.state } : {}),
    ...(row?.lastErrorCategory ? { lastErrorCategory: row.lastErrorCategory } : {}),
    completedOnce: Boolean(row?.lastSyncedAt),
    checkPassed: f.check.state === 'passed' && f.failuresWaiting !== undefined,
    unresolvedFailures: f.failuresWaiting ?? 0,
    ...(f.recentOnly ? { recentOnly: true } : {}),
  });
}

/**
 * WHAT A MEMBER'S CHIP SAYS: A STAGE, OR THAT IT WAITS FOR THEM (workplan 0189
 * T2; the owner's Q2, 2026-12-27: *"Wacht op u"*).
 *
 * A data type whose sign-in ended has the stage `failed`, and its chip said
 * *Failed* in red (2026-12-23). Nothing failed there: Google ends a sign-in
 * after about seven days while its application is in Testing, and a tester
 * read the worst word on the first screen about once a week. For that one
 * cause the chip says *Needs you* in amber, and the line under the migration
 * says what happened and where it is mended (`SignInEnded.tsx`). *Failed*
 * stays the chip of every other cause only a person can end: a destination
 * that is full, an address inside our network.
 *
 * ONLY THE CHIP. The stage is the server's, and every rule that reads it reads
 * `failed` as before: what waits on a person, the steps before a switch, a
 * relative's own page, which says *Ligt stil* for it.
 */
export type ChipStage = Stage | 'needs_you' | 'starting_over';

/** The chip of a stage, given why its last pass failed, and whether its migration is starting over (workplan 0190 T7). */
export function chipOf(stage: Stage | undefined, cause: FailureCategory | undefined, startingOver = false): ChipStage | undefined {
  if (startingOver && (stage === 'paused' || stage === 'not_started')) return 'starting_over';
  return stage === 'failed' && cause === 'auth_expired' ? 'needs_you' : stage;
}

/** A data type's chip, from its own facts. */
export function lineChip(f: LineFacts): ChipStage | undefined {
  return chipOf(lineStage(f), f.row?.lastErrorCategory, f.startingOver);
}

/**
 * A person's chip, or a migration's, from its data types': the least advanced,
 * as `leastAdvancedStage` reads it. *Needs you* stands where *Failed* does, and
 * one data type that did fail says *Failed* for all of them.
 */
export function leastAdvancedChip(chips: readonly (ChipStage | undefined)[]): ChipStage | undefined {
  const least = leastAdvancedStage(chips.map((chip) => (chip === 'needs_you' ? 'failed' : chip === 'starting_over' ? 'paused' : chip)));
  if (least === 'paused' && chips.includes('starting_over')) return 'starting_over';
  return least === 'failed' && !chips.includes('failed') ? 'needs_you' : least;
}

/** One part of the sentence; the component says it in the reader's language. */
export type LinePart =
  | { readonly kind: 'ofAbout'; readonly done: number; readonly total: number }
  /** Every one of them is copied, and a pass completed (`allCopied`; workplan 0189, small finding e). */
  | { readonly kind: 'allCopied'; readonly count: number }
  | { readonly kind: 'bytesOfAbout'; readonly done: string; readonly total: string }
  | { readonly kind: 'totalNotKnown'; readonly done: number }
  | { readonly kind: 'noneFound' }
  /** Calendars found and no event read from them: said in amber, never as *none found* (`listedButEmpty`). */
  | { readonly kind: 'listedButEmpty'; readonly count: number }
  | { readonly kind: 'leftAsIs'; readonly count: number }
  | { readonly kind: 'lastPass'; readonly at: string }
  /** When a pass last touched a data type still in its first copy (workplan 0189, F16). */
  | { readonly kind: 'lastActive'; readonly at: string }
  | { readonly kind: 'checkPassed'; readonly at: string };

/**
 * How far it is: all of them once they are (`allCopied`), else the bytes for
 * files when both sides were measured, the items otherwise. All of them comes
 * before a file's bytes: *37.2 of ~38 GB* under a copy that is complete would
 * say less than all, and sizes are an estimate where counts are not.
 */
function countPart(row: LineRow | undefined, locale: Locale, nothingWaiting: boolean): LinePart | undefined {
  if (!row) return undefined;
  if (row.listedButEmpty !== undefined) return { kind: 'listedButEmpty', count: row.listedButEmpty };
  const all = allCopied(row, nothingWaiting);
  if (all !== undefined) return { kind: 'allCopied', count: all };
  if (row.domain === 'file') {
    const bytes = bytesOfAbout(row, locale);
    if (bytes) return { kind: 'bytesOfAbout', done: bytes.done, total: bytes.total };
  }
  const totals = progressTotals(row);
  if (totals.kind === 'ofAbout') return { kind: 'ofAbout', done: row.itemsSynced, total: totals.total };
  if (totals.kind === 'noneFound') return { kind: 'noneFound' };
  return { kind: 'totalNotKnown', done: row.itemsSynced };
}

/** The sentence's parts for a data type at `stage`, most important first. */
export function lineParts(stage: Stage | undefined, f: SentenceFacts, locale: Locale): LinePart[] {
  const count = countPart(f.row, locale, nothingWaits(f));
  // What the count leaves out but the new system holds: without it, contacts
  // kept in step read *210 of ~612*, a third done, while the other 402
  // were already there (0124 T2).
  const left: LinePart | undefined =
    f.row?.itemsAdopted !== undefined && f.row.itemsAdopted > 0 ? { kind: 'leftAsIs', count: f.row.itemsAdopted } : undefined;
  const lastPass: LinePart | undefined = f.row?.lastSyncedAt ? { kind: 'lastPass', at: f.row.lastSyncedAt } : undefined;
  // A SIGN OF LIFE (workplan 0189, F16). A first copy can run for days before
  // it completes anything, and its line was the count alone: one a pass
  // touched four minutes ago read as one it last touched yesterday. Only
  // while it copies: once a pass completed, *last pass* is the stronger claim.
  const lastActive: LinePart | undefined = f.row?.lastActiveAt ? { kind: 'lastActive', at: f.row.lastActiveAt } : undefined;
  const parts: (LinePart | undefined)[] = (() => {
    switch (stage) {
      case 'copying':
        return [count, left, lastActive];
      case 'switching':
      case 'done':
        return [count, left];
      case 'kept_in_step':
      case 'failed':
      case 'paused':
        return [count, left, lastPass];
      case 'ready_to_switch':
        return f.check.state === 'passed' ? [{ kind: 'checkPassed', at: f.check.at }] : [count, left];
      default:
        return [];
    }
  })();
  return parts.filter((p): p is LinePart => p !== undefined);
}

/** 0118's budget for a line under a stage. */
export const LINE_WORDS = 12;

/**
 * The sentence, within the budget: parts are dropped from the least important
 * end until it fits, and the first is never dropped. `said` is each part in
 * words, in the order `lineParts` gave them.
 */
export function fitLine(said: readonly string[], words = LINE_WORDS): string[] {
  const kept = [...said];
  const count = (parts: readonly string[]) => parts.join(' ').split(/\s+/).filter(Boolean).length;
  while (kept.length > 1 && count(kept) > words) kept.pop();
  return kept;
}

/** What a migration's lines read beyond the list: its progress, and what blocks its Finish. */
export interface LinesProgress {
  readonly report: MigrationProgressReport;
  /** Failures that block Finish, or undefined when they could not be counted. */
  readonly failuresWaiting: number | undefined;
}

/**
 * One migration's lines' facts, from the progress read and the attention read.
 * Undefined while the progress read has no row for it, and the lines then draw
 * what the list carries. The failures that block Finish are the ones needing a
 * decision, which is what `failuresWaiting` counts and what the Finish button
 * refuses on; a read that failed, or one that could not look, counts none.
 */
export function linesProgressOf(
  progress: ProgressReport | undefined,
  mappingId: string,
  attention: MappingAttention | undefined,
  attentionRead: boolean,
): LinesProgress | undefined {
  const report = progress?.mappings.find((m) => m.mappingId === mappingId);
  if (!report) return undefined;
  const counted = attentionRead && (attention?.blindSpots?.length ?? 0) === 0;
  return { report, failuresWaiting: counted ? (attention?.failuresWaiting ?? 0) : undefined };
}

// ---------------------------------------------------------------------------
// THE LAST 90 DAYS FIRST (workplan 0170 §7.2, §7.3)
// ---------------------------------------------------------------------------

/** One part of the window's line; the page says it in the reader's language. */
export type WindowPart =
  /** A migration of only the last 90 days, kept in step for them. */
  | { readonly kind: 'keptForRecent' }
  /** Phase A: the last 90 days of some data type are still being copied. */
  | { readonly kind: 'recentFirst' }
  /** The milestone: every windowed data type's last 90 days are in. */
  | { readonly kind: 'recentIn' }
  /** Phase B: the older items of a data type whose last 90 days are in. */
  | { readonly kind: 'olderComing' };

/**
 * WHAT A MIGRATION'S WINDOW SAYS, under its name: one line for the whole
 * migration, from the window's read and each data type's own stage.
 *
 * | the migration | its data types with a window | the line |
 * |---|---|---|
 * | only the last 90 days | kept in step (none copying) | *Kept in step for the last 90 days.* |
 * | everything | one still copying its last 90 days (phase A) | *Copying your last 90 days first.* |
 * | everything | all in, one still copying older items (phase B) | *Your last 90 days are in. Older items are still coming.* |
 * | everything | some in, none in phase A, one in phase B | *Older items are still coming.* |
 * | anything else | | nothing |
 *
 * Only the data types this migration carries and a window applies to count:
 * contacts and tasks are copied whole. A data type whose stage is not read
 * yet claims no phase B, so the line never says something is still coming on
 * a read it does not have (hard rule 9).
 *
 * NOR DOES ONE WITH SOMETHING LEFT OUT (`leftOut`, 2026-12-24): a folder the old
 * account would not open, or the new one would not make. It never completes a
 * pass, so it stays *Copying* long after the older items of its other folders
 * are in, and its last 90 days are not all in either. Its own row names the
 * folder; this line claims neither.
 */
export function windowParts(
  window: MigrationWindowView | undefined,
  domains: ReadonlyArray<DiscoveryDomain>,
  stages: Partial<Record<DiscoveryDomain, Stage>>,
  leftOut: ReadonlyArray<DiscoveryDomain>,
): WindowPart[] {
  if (!window) return [];
  const windowed = domains.filter(isWindowedDomain);
  if (windowed.length === 0) return [];
  if (window.recentOnly) {
    const kept = windowed.every((d) => stages[d] === 'kept_in_step');
    return kept ? [{ kind: 'keptForRecent' }] : [];
  }
  if (windowed.some((d) => window.copying.includes(d))) return [{ kind: 'recentFirst' }];
  const isIn = (d: (typeof windowed)[number]) => window.in.includes(d) && !leftOut.includes(d);
  const allIn = windowed.every(isIn);
  const older = windowed.some((d) => isIn(d) && stages[d] === 'copying');
  if (!older) return [];
  return allIn ? [{ kind: 'recentIn' }, { kind: 'olderComing' }] : [{ kind: 'olderComing' }];
}
