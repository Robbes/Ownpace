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
 * - **its state**, *Done*, *Needs you*, *Can wait* or *Not yet*, and on Confirmed
 *   alone *Optional*;
 * - which migrations it comes from, so the row opens each migration's own
 *   page for that step.
 *
 * WHAT DECIDES A STATE:
 * - Failures need the person while anything waits in them, since they hold
 *   Finish back. Deletions and Moves *can wait*: nothing stops for them, and
 *   the number beside *Needs you* leaves them out (`needs-you.ts`, workplan
 *   0189 T18). All three are done when nothing waits. Where none of the migrations has
 *   started, nothing was compared yet, so an empty queue is *Not yet*, not
 *   *Done*. A finished migration's are no longer read by anybody: it counts
 *   in none of the three, and where every one is finished the row says they
 *   no longer report, and claims no state (2026-12-23).
 * - Sharing is worked right after the switch (ADR-0032 §5; workplan 0189 T1,
 *   F22; the owner, 2026-12-29: *"Right after the switch, as the rule says"*).
 *   Before it the step asks for one thing, the list, because that is read from
 *   the old account: it needs the person while a migration that copies was
 *   never read for it. The list is read only when somebody asks for it, so an
 *   empty one is no word that nothing was shared; a reading that found nothing
 *   is, and asks for nothing any more (2027-01-02). With shares on it, it waits
 *   for the switch, *Not yet*. From the switch on (`isAfterCutover`, the phases
 *   a share may be applied in) it needs the person while a share is open. It is
 *   done when every share is settled. A migration that has switched is asked
 *   for no list any more, and one that has copied nothing yet is *Not yet*.
 * - Check is done when every migration's check has passed, or the migration
 *   is already in its cutover, done, or kept in step after its switch, which
 *   only a passed check lets it be. A check that did not pass, or never ran, is
 *   *Not yet*: the copy may still be catching up, and the check's own page says
 *   what differed.
 * - Confirmed rests on the read-back alone (workplan 0189 T1, F22; the owner,
 *   2026-12-29): *Optional* until one has finished of every migration, then
 *   *Done*, a list ready to read. Nobody needs it to switch and it takes hours,
 *   so it is never *Not yet*, which would say that something waits for it. It
 *   said *Done* once the check passed, with nothing read back. It is never a
 *   queue, so it has no count.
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
import { isAfterCutover, leastAdvancedStage, type CheckFacts, type MappingAttention, type Stage } from '@openmig/shared';

export type StepKey = 'deletions' | 'moves' | 'failures' | 'sharing' | 'check' | 'confirmed' | 'finish';
export type StepState = 'done' | 'needsYou' | 'canWait' | 'notYet' | 'optional';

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
 * What Sharing's row says beside its name, where that is more than *None*: the
 * shares due now, a list nobody read in, or the shares that wait for the switch.
 */
export type SharingSaid =
  | { readonly kind: 'due'; readonly n: number }
  | { readonly kind: 'noList' }
  | { readonly kind: 'waits'; readonly n: number };

export interface Step {
  readonly key: StepKey;
  /** What waits in this step across the migrations; undefined when it could not be read. */
  readonly count: number | undefined;
  /** Each migration's own count for this step, for the row's links; `closed` where its queue no longer reports. */
  readonly perMigration: ReadonlyArray<{
    readonly id: string;
    readonly count: number | undefined;
    readonly closed?: true;
    readonly notRead?: true;
  }>;
  /** Undefined when the count could not be read: a state from half a read would be a guess. */
  readonly state: StepState | undefined;
  /** The check row's words; undefined on the other rows, and where the check could not be read. */
  readonly check?: CheckSaid;
  /** On Finish, once done: one of the migrations is kept in step after its switch. */
  readonly continuous?: boolean;
  /** Every migration is finished, so this queue no longer reports: neither counted nor unread. */
  readonly closed?: true;
  /** On Sharing: what its row says; undefined where nothing is open, and where it could not be read. */
  readonly sharing?: SharingSaid;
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
 * The seven steps for one migration, or for a person's several. `attention`,
 * `checks` and `readBacks` are keyed by migration id, and undefined when their
 * read failed: every count resting on one is then unknown, and so is every
 * state. `readBacks` says of each whether a read-back of it has finished.
 */
export function cutoverSteps(
  migrations: readonly StepsMigration[],
  attention: ReadonlyMap<string, MappingAttention> | undefined,
  checks: ReadonlyMap<string, CheckFacts> | undefined,
  readBacks: ReadonlyMap<string, boolean> | undefined,
): Step[] {
  const lifecycleUnread = migrations.some((m) => m.status === undefined);
  const notStarted = (m: StepsMigration): boolean => leastAdvancedStage(m.stages ?? []) === 'not_started';
  const noneStarted = migrations.length > 0 && migrations.every(notStarted);
  const read = (m: StepsMigration): MappingAttention | 'unread' => {
    const a = attention?.get(m.id);
    return a === undefined || (a.blindSpots?.length ?? 0) > 0 ? 'unread' : a;
  };

  /** It copies, has not switched, and nobody ever read in who has access: somebody has to ask for the list before the switch. */
  const wantsList = (m: StepsMigration, a: MappingAttention): boolean =>
    a.sharingNotRead === true && !notStarted(m) && !pastCheck(m);

  const queueStep = (key: 'deletions' | 'moves' | 'failures' | 'sharing'): Step => {
    // Sharing is worked after finishing; the other three stop reporting then.
    const closed = (m: StepsMigration): boolean => key !== 'sharing' && m.status === 'done';
    const perMigration = migrations.map((m): Step['perMigration'][number] => {
      if (closed(m)) return { id: m.id, count: undefined, closed: true };
      const a = read(m);
      if (a === 'unread') return { id: m.id, count: undefined };
      return {
        id: m.id,
        count: Number(a[QUEUE[key]] ?? 0),
        ...(key === 'sharing' && wantsList(m, a) ? { notRead: true } : {}),
      };
    });
    if (migrations.length > 0 && migrations.every(closed)) {
      return { key, count: undefined, perMigration, state: undefined, closed: true };
    }
    const counted = perMigration.filter((p) => p.closed !== true);
    const count = counted.some((p) => p.count === undefined)
      ? undefined
      : counted.reduce((sum, p) => sum + (p.count ?? 0), 0);
    if (key === 'sharing') return { key, count, perMigration, ...sharingSays(count, perMigration) };
    let state: StepState | undefined;
    if (count === undefined) state = undefined;
    else if (count > 0) state = key === 'failures' ? 'needsYou' : 'canWait';
    // Nothing has run, so nothing was compared: not done, only not yet.
    else state = noneStarted ? 'notYet' : 'done';
    return { key, count, perMigration, state };
  };

  /** Sharing's state and its words, by the header's rule. The count is the open shares, due or not. */
  const sharingSays = (count: number | undefined, own: Step['perMigration']): Pick<Step, 'state' | 'sharing'> => {
    if (count === undefined || lifecycleUnread) return { state: undefined };
    const due = migrations.reduce((n, m, i) => n + (pastCheck(m) ? (own[i]!.count ?? 0) : 0), 0);
    if (due > 0) return { state: 'needsYou', sharing: { kind: 'due', n: due } };
    if (own.some((p) => p.notRead === true)) return { state: 'needsYou', sharing: { kind: 'noList' } };
    if (count > 0) return { state: 'notYet', sharing: { kind: 'waits', n: count } };
    return { state: migrations.some(notStarted) ? 'notYet' : 'done' };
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
  // One the read does not list is unread, never *not read back* (hard rule 9).
  const readBackUnread = migrations.length === 0 || migrations.some((m) => readBacks?.get(m.id) === undefined);
  const confirmed: Step = {
    key: 'confirmed',
    count: undefined,
    perMigration: migrations.map((m) => ({ id: m.id, count: undefined })),
    state: readBackUnread ? undefined : migrations.every((m) => readBacks!.get(m.id)) ? 'done' : 'optional',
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

/** Each migration's check, by id, from the progress read; undefined where that read is not in. */
export function checksOf(
  progress: { readonly mappings: ReadonlyArray<{ readonly mappingId: string; readonly check: CheckFacts }> } | undefined,
): ReadonlyMap<string, CheckFacts> | undefined {
  return progress === undefined ? undefined : new Map(progress.mappings.map((m) => [m.mappingId, m.check]));
}

/** Whether a read-back of each migration has finished, by id, from the same read; undefined where that read is not in. */
export function readBacksOf(
  progress: { readonly mappings: ReadonlyArray<{ readonly mappingId: string; readonly readBack?: true }> } | undefined,
): ReadonlyMap<string, boolean> | undefined {
  return progress === undefined ? undefined : new Map(progress.mappings.map((m) => [m.mappingId, m.readBack === true]));
}
