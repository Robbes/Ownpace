// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE STEPS BEFORE A SWITCH, AS ONE LIST (workplan 0153 T5, 0154 T4).
 *
 * Seven steps in cutover order (0034's, and its numbers): Deletions, Moves,
 * Failures, Sharing, Check, Confirmed, Finish. A migration's page lists them
 * for that migration, and a person's page sums each across that person's
 * migrations. Each row has three things (0154 T4):
 *
 * - **its count**, from the read the queue pages and the menu share
 *   (`GET /api/attention`), or *could not be read* where a queue was not read.
 *   The check's is what it last said, from the progress read
 *   (`MigrationProgressReport.check`): not run, running, could not run, not
 *   passed, or passed, and when;
 * - **its state**, *Done*, *Needs you*, *Optional* or *Not yet*;
 * - which migrations it comes from, so the row opens each migration's own
 *   page for that step.
 *
 * WHAT DECIDES A STATE:
 * - Failures need the person while anything waits in them: a failure that
 *   waits blocks the switch. Deletions and Moves are *Optional* while
 *   anything waits in them (workplan 0189 T18, small finding d; the owner,
 *   2026-12-29): the copy stays as it is until somebody decides, so nothing
 *   stops and nothing is blocked. They said *Needs you* until then, which
 *   0154 T4 had for all three. Each of the three is done when nothing waits.
 *   Where none of the migrations has started, nothing was compared yet, so an
 *   empty queue is *Not yet*, not *Done*. A finished migration's are no
 *   longer read by anybody: it counts in none of the three, and where every
 *   one is finished the row says they no longer report, and claims no state
 *   (2026-12-23).
 * - Sharing is worked after finishing, so it is *Not yet* until every one of
 *   the migrations has switched (done, or kept in step after its switch); then
 *   it needs the person while rows are open.
 * - Check is done when every migration's check has passed, or the migration
 *   is already in its cutover, done, or kept in step after its switch, which
 *   only a passed check lets it be. A check that did not pass, or never ran, is
 *   *Not yet*: the copy may still be catching up, and the check's own page says
 *   what differed.
 * - Confirmed follows the check: *Not yet* until it passes. Then it is
 *   *Optional* until every migration was read back, and *Done* after that
 *   (workplan 0189 T1, F22; the owner, 2026-12-29). It said *Done* as soon as
 *   the check passed, which 0154 T4 meant as "a list ready to read". Nothing
 *   had been read back then, and its button starts a job of hours that the
 *   switch does not wait for. Whether one was read back is in the progress
 *   read (`MigrationProgressReport.readBack`). Where that does not say, as a
 *   server from before this does not, the step says that it may still be
 *   done, and never that it was. It is never a queue, so it has no count.
 * - Finish needs the person while a migration is in its cutover or ready to
 *   switch, and is done when every one has switched. Ready is a passed check,
 *   no failure that blocks Finish, and what its own lines say: one of its data
 *   types at least *Ready to switch*, and none still at its first copy or
 *   stopped by a failure. A check on its own is not enough: after *Copy
 *   everything* the older items are still to come, and the migration's line
 *   says *Copying* (2026-12-23). A migration of only the last 90 days is never
 *   ready, because no line of it says so (workplan 0170, D8). A data type its
 *   owner stopped does not hold the others back. Where one is kept in step
 *   after its switch, the row says so.
 *
 * A check the progress read did not reach is unread, never *not run* (hard
 * rule 9): *"nobody ran it"* and *"we could not ask"* are different claims.
 * So is a migration the attention read does not list: its queues are unread,
 * and not empty.
 *
 * Pure, so a test can hold every rule; the list draws what this returns.
 */
import {
  isAfterCutover,
  leastAdvancedStage,
  type CheckFacts,
  type MappingAttention,
  type ReadBackFacts,
  type Stage,
} from '@openmig/shared';

export type StepKey = 'deletions' | 'moves' | 'failures' | 'sharing' | 'check' | 'confirmed' | 'finish';
/**
 * `optional`: something is there to look at, and it may be done and need not
 * be. Nothing stops for it and the switch does not wait for it.
 */
export type StepState = 'done' | 'needsYou' | 'optional' | 'notYet';

export interface StepsMigration {
  readonly id: string;
  /**
   * The migration's lifecycle, as the list or the status carries it;
   * undefined where it could not be read, which leaves Sharing's state and
   * Finish unknown rather than guessed.
   */
  readonly status: string | undefined;
  /**
   * The stage of each of its data types, as its lines draw them (`lineStages`),
   * so the steps and the lines cannot say two things of one migration. *Not
   * started* for all of them: an empty queue then says nothing was compared,
   * so it is *Not yet*, never *Done*. Finish asks for *Ready to switch* here.
   */
  readonly stages?: ReadonlyArray<Stage | undefined>;
}

/**
 * What the check row says. Of one migration, its own facts and when. Of
 * several, how many passed, and *not run* only when none of them ran.
 */
export type CheckSaid =
  | { readonly kind: 'passed'; readonly at?: string }
  | { readonly kind: 'partly'; readonly passed: number; readonly total: number }
  | { readonly kind: 'notRun' }
  | { readonly kind: 'running' }
  | { readonly kind: 'couldNotRun'; readonly at: string }
  | { readonly kind: 'notPassed'; readonly at?: string };

/**
 * What the Confirmed row says once the check passed. Of several migrations,
 * *done* only when every one was read back, and then with no moment: there is
 * no one moment for two read-backs. Else what changes next: one that runs,
 * one that did not finish, or none.
 */
export type ReadBackSaid =
  | { readonly kind: 'notRun' }
  | { readonly kind: 'running' }
  | { readonly kind: 'unfinished' }
  | { readonly kind: 'done'; readonly at?: string };

export interface Step {
  readonly key: StepKey;
  /** What waits in this step across the migrations; undefined when it could not be read. */
  readonly count: number | undefined;
  /** Each migration's own count for this step, for the row's links; `closed` where its queue no longer reports. */
  readonly perMigration: ReadonlyArray<{
    readonly id: string;
    readonly count: number | undefined;
    readonly closed?: true;
  }>;
  /** Undefined when the count could not be read: a state from half a read would be a guess. */
  readonly state: StepState | undefined;
  /** The check row's words; undefined on the other rows, and where the check could not be read. */
  readonly check?: CheckSaid;
  /** The Confirmed row's words once the check passed; undefined before that, and on the other rows. */
  readonly readBack?: ReadBackSaid;
  /** On Finish, once done: one of the migrations is kept in step after its switch. */
  readonly continuous?: boolean;
  /** Every migration is finished, so this queue no longer reports: neither counted nor unread. */
  readonly closed?: true;
}

const QUEUE: Readonly<Record<'deletions' | 'moves' | 'failures' | 'sharing', keyof MappingAttention>> = {
  deletions: 'deletionsWaiting',
  moves: 'movesWaiting',
  failures: 'failuresWaiting',
  sharing: 'sharingOpen',
};

/**
 * Past its check: only a passed check lets a migration into its cutover, and
 * on to done or the continuous lane after it (`isAfterCutover`).
 */
const pastCheck = (m: StepsMigration): boolean => m.status !== undefined && isAfterCutover(m.status);

/** Switched: finished, or kept in step after its switch (the continuous lane). */
const switched = (m: StepsMigration): boolean => m.status === 'done' || m.status === 'continuous';

/**
 * The seven steps for one migration, or for a person's several. `attention`
 * and `checks` are keyed by migration id, and undefined when their read
 * failed: every count resting on one is then unknown, and so is every state.
 * `readBacks` likewise, and a migration it does not list is one nobody said
 * was read back.
 */
export function cutoverSteps(
  migrations: readonly StepsMigration[],
  attention: ReadonlyMap<string, MappingAttention> | undefined,
  checks: ReadonlyMap<string, CheckFacts> | undefined,
  readBacks?: ReadonlyMap<string, ReadBackFacts> | undefined,
): Step[] {
  const lifecycleUnread = migrations.some((m) => m.status === undefined);
  const noneStarted = migrations.length > 0 && migrations.every((m) => leastAdvancedStage(m.stages ?? []) === 'not_started');
  const read = (m: StepsMigration): MappingAttention | 'unread' => {
    const a = attention?.get(m.id);
    return a === undefined || (a.blindSpots?.length ?? 0) > 0 ? 'unread' : a;
  };

  const queueStep = (key: 'deletions' | 'moves' | 'failures' | 'sharing'): Step => {
    // Sharing is worked after finishing; the other three stop reporting then.
    const closed = (m: StepsMigration): boolean => key !== 'sharing' && m.status === 'done';
    const perMigration = migrations.map((m) => {
      if (closed(m)) return { id: m.id, count: undefined, closed: true as const };
      const a = read(m);
      return { id: m.id, count: a === 'unread' ? undefined : Number(a[QUEUE[key]] ?? 0) };
    });
    if (migrations.length > 0 && migrations.every(closed)) {
      return { key, count: undefined, perMigration, state: undefined, closed: true };
    }
    const counted = perMigration.filter((p) => p.closed !== true);
    const count = counted.some((p) => p.count === undefined)
      ? undefined
      : counted.reduce((sum, p) => sum + (p.count ?? 0), 0);
    let state: StepState | undefined;
    if (count === undefined) state = undefined;
    else if (key === 'sharing') {
      const allSwitched = migrations.length > 0 && migrations.every(switched);
      state = lifecycleUnread ? undefined : !allSwitched ? 'notYet' : count > 0 ? 'needsYou' : 'done';
    } else if (count > 0) state = key === 'failures' ? 'needsYou' : 'optional';
    // Nothing has run, so nothing was compared: not done, only not yet.
    else state = noneStarted ? 'notYet' : 'done';
    return { key, count, perMigration, state };
  };

  // Each migration's check: past it by its lifecycle, or what the progress
  // read says of it. A migration the read does not list is unread: the read
  // is older than the migration, and says nothing of it.
  const factsOf = (m: StepsMigration): CheckFacts | undefined => checks?.get(m.id);
  const checkUnread = migrations.some((m) => !pastCheck(m) && factsOf(m) === undefined);
  const passed = (m: StepsMigration): boolean => pastCheck(m) || factsOf(m)?.state === 'passed';
  const passedCount = migrations.filter(passed).length;
  const everyCheckPassed = migrations.length > 0 && passedCount === migrations.length;

  const said = ((): CheckSaid | undefined => {
    if (checkUnread || migrations.length === 0) return undefined;
    if (migrations.length === 1) {
      const m = migrations[0]!;
      const facts = factsOf(m);
      if (pastCheck(m)) return facts?.state === 'passed' ? { kind: 'passed', at: facts.at } : { kind: 'passed' };
      switch (facts!.state) {
        case 'passed':
          return { kind: 'passed', at: facts!.at };
        case 'not_passed':
          return { kind: 'notPassed', at: facts!.at };
        case 'could_not_run':
          return { kind: 'couldNotRun', at: facts!.at };
        case 'running':
          return { kind: 'running' };
        case 'not_run':
          return { kind: 'notRun' };
      }
    }
    if (everyCheckPassed) return { kind: 'passed' };
    if (passedCount > 0) return { kind: 'partly', passed: passedCount, total: migrations.length };
    return migrations.every((m) => factsOf(m)?.state === 'not_run') ? { kind: 'notRun' } : { kind: 'notPassed' };
  })();

  const check: Step = {
    key: 'check',
    count: checkUnread ? undefined : passedCount,
    perMigration: migrations.map((m) => ({ id: m.id, count: passed(m) ? 1 : 0 })),
    state: checkUnread ? undefined : everyCheckPassed ? 'done' : 'notYet',
    ...(said ? { check: said } : {}),
  };

  const inCutover = migrations.filter((m) => m.status === 'cutover').length;
  const allSwitched = migrations.length > 0 && migrations.every(switched);
  // READY TO SWITCH, as its lines say it (see the header): active, the check
  // passed, no failure that blocks Finish, and nothing it copies still at its
  // first copy or failed. Failures that could not be counted are never none,
  // so such a migration is never ready (hard rule 9).
  const readyToSwitch = (m: StepsMigration): boolean => {
    if (m.status !== 'active' || factsOf(m)?.state !== 'passed') return false;
    const a = read(m);
    if (a === 'unread' || a.failuresWaiting > 0) return false;
    const stages = m.stages ?? [];
    return stages.includes('ready_to_switch') && !stages.some((s) => s === 'copying' || s === 'failed');
  };
  // WHETHER IT WAS READ BACK (0189 F22), once the check passed. Nobody having
  // said is not a read-back: *Done* is only for one that got through.
  const readBack = ((): ReadBackSaid | undefined => {
    if (checkUnread || !everyCheckPassed) return undefined;
    const facts = migrations.map((m) => readBacks?.get(m.id));
    if (facts.every((f) => f?.state === 'done')) {
      const only = facts.length === 1 ? facts[0] : undefined;
      return only?.state === 'done' ? { kind: 'done', at: only.at } : { kind: 'done' };
    }
    if (facts.some((f) => f?.state === 'running')) return { kind: 'running' };
    if (facts.some((f) => f?.state === 'unfinished')) return { kind: 'unfinished' };
    return { kind: 'notRun' };
  })();
  const confirmed: Step = {
    key: 'confirmed',
    count: undefined,
    perMigration: migrations.map((m) => ({ id: m.id, count: undefined })),
    state: checkUnread ? undefined : readBack === undefined ? 'notYet' : readBack.kind === 'done' ? 'done' : 'optional',
    ...(readBack ? { readBack } : {}),
  };
  const finishState: StepState | undefined = lifecycleUnread
    ? undefined
    : allSwitched
      ? 'done'
      : inCutover > 0 || migrations.some(readyToSwitch)
        ? 'needsYou'
        : 'notYet';
  const finish: Step = {
    key: 'finish',
    count: lifecycleUnread ? undefined : migrations.filter(switched).length,
    perMigration: migrations.map((m) => ({
      id: m.id,
      count: m.status === undefined ? undefined : switched(m) ? 1 : 0,
    })),
    state: finishState,
    ...(finishState === 'done' && migrations.some((m) => m.status === 'continuous') ? { continuous: true } : {}),
  };

  return [
    queueStep('deletions'),
    queueStep('moves'),
    queueStep('failures'),
    queueStep('sharing'),
    check,
    confirmed,
    finish,
  ];
}

/** Each migration's read-back, by id, from the progress read; undefined where that read is not in. One the read says nothing of is left out. */
export function readBacksOf(
  progress:
    | { readonly mappings: ReadonlyArray<{ readonly mappingId: string; readonly readBack?: ReadBackFacts | undefined }> }
    | undefined,
): ReadonlyMap<string, ReadBackFacts> | undefined {
  if (progress === undefined) return undefined;
  const said = new Map<string, ReadBackFacts>();
  for (const m of progress.mappings) if (m.readBack !== undefined) said.set(m.mappingId, m.readBack);
  return said;
}

/** Each migration's check, by id, from the progress read; undefined where that read is not in. */
export function checksOf(
  progress: { readonly mappings: ReadonlyArray<{ readonly mappingId: string; readonly check: CheckFacts }> } | undefined,
): ReadonlyMap<string, CheckFacts> | undefined {
  return progress === undefined ? undefined : new Map(progress.mappings.map((m) => [m.mappingId, m.check]));
}
