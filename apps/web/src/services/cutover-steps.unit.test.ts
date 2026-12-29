// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE STEPS BEFORE A SWITCH (workplan 0153 T5, 0154 T4): the hub's seven, for
 * one migration or summed across a person's, each with a state in words.
 * Every rule `cutover-steps.ts`'s header states is held here.
 */
import { describe, it, expect } from 'vitest';
import { PHASES_PAST_A_CUTOVER, type CheckFacts, type MappingAttention } from '@openmig/shared';
import { checksOf, cutoverSteps, readBacksOf, type Step, type StepsMigration } from './cutover-steps.ts';

const quiet = (mappingId: string, over: Partial<MappingAttention> = {}): MappingAttention => ({
  mappingId,
  pendingDecisions: 0,
  deletionsWaiting: 0,
  movesWaiting: 0,
  failuresWaiting: 0,
  readyForCutover: false,
  autoApplied: 0,
  sharingOpen: 0,
  ...over,
});

const byKey = (steps: Step[]) => Object.fromEntries(steps.map((s) => [s.key, s]));
const checks = (...rows: [string, CheckFacts][]) => new Map(rows);
const NOT_RUN: CheckFacts = { state: 'not_run' };
const AT = '2026-10-01T09:05:00.000Z';

/** No read-back of any of these has finished: the progress read says so of each. */
const noneReadBack = (migrations: readonly StepsMigration[]) => new Map(migrations.map((m): [string, boolean] => [m.id, false]));
/** The queues' rules, with every migration's check read and not run, and nothing read back. */
const stepsWith = (migrations: StepsMigration[], attention: ReadonlyMap<string, MappingAttention> | undefined) =>
  cutoverSteps(
    migrations,
    attention,
    checks(...migrations.map((m): [string, CheckFacts] => [m.id, NOT_RUN])),
    noneReadBack(migrations),
  );
const read = (...rows: MappingAttention[]) => new Map(rows.map((r) => [r.mappingId, r]));

describe("a person's steps before they switch (0154 T4)", () => {
  it('lists the seven in cutover order', () => {
    expect(stepsWith([{ id: 'm1', status: 'active' }], read(quiet('m1'))).map((s) => s.key)).toEqual([
      'deletions',
      'moves',
      'failures',
      'sharing',
      'check',
      'confirmed',
      'finish',
    ]);
  });

  it('sums each queue across the migrations: failures need the person, deletions and moves can wait (0189 T18, d)', () => {
    const steps = byKey(
      stepsWith(
        [
          { id: 'm1', status: 'active' },
          { id: 'm2', status: 'active' },
        ],
        read(quiet('m1', { deletionsWaiting: 2, failuresWaiting: 1 }), quiet('m2', { failuresWaiting: 3, movesWaiting: 1 })),
      ),
    );
    expect(steps['deletions']).toMatchObject({ count: 2, state: 'canWait' });
    expect(steps['deletions']!.perMigration).toEqual([
      { id: 'm1', count: 2 },
      { id: 'm2', count: 0 },
    ]);
    expect(steps['failures']).toMatchObject({ count: 4, state: 'needsYou' });
    expect(steps['moves']).toMatchObject({ count: 1, state: 'canWait' });
  });

  // 2026-12-23. The three queues of a finished migration are no longer read,
  // and each read *None*, *Done*: a count nobody took. Its sharing, worked only
  // then, was read off the same absence.
  it('claims no count and no state for the queues of a finished migration, which nobody reads any more', () => {
    const done = byKey(stepsWith([{ id: 'm1', status: 'done' }], read(quiet('m1', { finished: true, sharingOpen: 2 }))));
    for (const key of ['deletions', 'moves', 'failures']) {
      expect(done[key], key).toMatchObject({ count: undefined, state: undefined, closed: true });
    }
    expect(done['sharing']).toMatchObject({ count: 2, state: 'needsYou' });
    expect(done['sharing']!.closed).toBeUndefined();
  });

  it('counts only the migrations that still report where a person has both', () => {
    const both = byKey(
      stepsWith(
        [
          { id: 'm1', status: 'done' },
          { id: 'm2', status: 'active' },
        ],
        read(quiet('m1', { finished: true }), quiet('m2', { deletionsWaiting: 2 })),
      ),
    );
    expect(both['deletions']).toMatchObject({ count: 2, state: 'canWait' });
    expect(both['deletions']!.closed).toBeUndefined();
    expect(both['deletions']!.perMigration).toEqual([
      { id: 'm1', count: undefined, closed: true },
      { id: 'm2', count: 2 },
    ]);
    expect(both['moves']).toMatchObject({ count: 0, state: 'done' });
  });

  // The page asks for every migration, quiet ones too (`?all=true`), so one that
  // is not in the answer was not asked about: this read it as four empty queues.
  it('reads a migration the answer does not list as unread, never as nothing waiting', () => {
    const absent = byKey(stepsWith([{ id: 'm1', status: 'active' }], read()));
    for (const key of ['deletions', 'moves', 'failures', 'sharing']) {
      expect(absent[key], key).toMatchObject({ count: undefined, state: undefined });
      expect(absent[key]!.closed, key).toBeUndefined();
    }
  });

  it('passes the check when every migration’s check passed, or it is already in or past its cutover', () => {
    const two: StepsMigration[] = [
      { id: 'm1', status: 'active' },
      { id: 'm2', status: 'active' },
    ];
    const partly = byKey(
      cutoverSteps(
        two,
        read(quiet('m1'), quiet('m2')),
        checks(['m1', { state: 'passed', at: AT }], ['m2', NOT_RUN]),
        noneReadBack(two),
      ),
    );
    expect(partly['check']).toMatchObject({ count: 1, state: 'notYet', check: { kind: 'partly', passed: 1, total: 2 } });

    const all = byKey(
      cutoverSteps(
        [
          { id: 'm1', status: 'active' },
          { id: 'm2', status: 'cutover' },
        ],
        read(quiet('m1'), quiet('m2')),
        checks(['m1', { state: 'passed', at: AT }], ['m2', NOT_RUN]),
        noneReadBack(two),
      ),
    );
    expect(all['check']).toMatchObject({ count: 2, state: 'done', check: { kind: 'passed' } });
  });

  it('needs the person to finish while a migration is in its cutover, and is done when all are', () => {
    const cutting = byKey(
      stepsWith(
        [
          { id: 'm1', status: 'cutover' },
          { id: 'm2', status: 'done' },
        ],
        read(quiet('m1')),
      ),
    );
    expect(cutting['finish']!.state).toBe('needsYou');
    const finished = byKey(
      stepsWith(
        [
          { id: 'm1', status: 'done' },
          { id: 'm2', status: 'done' },
        ],
        read(),
      ),
    );
    expect(finished['finish']!.state).toBe('done');
    const early = byKey(stepsWith([{ id: 'm1', status: 'active' }], read(quiet('m1'))));
    expect(early['finish']!.state).toBe('notYet');
  });

  it('says a count could not be read, and claims no state, when the read failed (hard rule 9)', () => {
    const steps = byKey(stepsWith([{ id: 'm1', status: 'active' }], undefined));
    for (const key of ['deletions', 'moves', 'failures', 'sharing']) {
      expect(steps[key]!.state, `${key} claims a state it could not read`).toBeUndefined();
    }
    expect(steps['deletions']!.count).toBeUndefined();
    // The check has a read of its own, and says what it read.
    expect(steps['check']).toMatchObject({ state: 'notYet', check: { kind: 'notRun' } });
    const neither = byKey(cutoverSteps([{ id: 'm1', status: 'active' }], undefined, undefined, undefined));
    for (const key of ['deletions', 'moves', 'failures', 'sharing', 'check', 'confirmed']) {
      expect(neither[key]!.state, `${key} claims a state it could not read`).toBeUndefined();
    }
  });

  it('says so too for a migration whose queue could not be read (a blind spot)', () => {
    const steps = byKey(
      stepsWith(
        [
          { id: 'm1', status: 'active' },
          { id: 'm2', status: 'active' },
        ],
        read(quiet('m1', { deletionsWaiting: 2 }), quiet('m2', { blindSpots: ['the deletions queue: timeout'] })),
      ),
    );
    expect(steps['deletions']).toMatchObject({ count: undefined, state: undefined });
    expect(steps['deletions']!.perMigration).toEqual([
      { id: 'm1', count: 2 },
      { id: 'm2', count: undefined },
    ]);
  });
});

describe('the check, as the row says it (0154 T4)', () => {
  const one = (facts: CheckFacts | undefined, status = 'active') =>
    byKey(cutoverSteps([{ id: 'm1', status }], read(quiet('m1')), facts ? checks(['m1', facts]) : new Map(), new Map()))['check']!;

  it('says each of the five things a check can be, and when, for one migration', () => {
    expect(one({ state: 'passed', at: AT })).toMatchObject({ state: 'done', check: { kind: 'passed', at: AT } });
    expect(one({ state: 'not_passed', at: AT })).toMatchObject({ state: 'notYet', check: { kind: 'notPassed', at: AT } });
    expect(one({ state: 'could_not_run', at: AT })).toMatchObject({
      state: 'notYet',
      check: { kind: 'couldNotRun', at: AT },
    });
    expect(one({ state: 'running', since: AT })).toMatchObject({ state: 'notYet', check: { kind: 'running' } });
    expect(one(NOT_RUN)).toMatchObject({ state: 'notYet', check: { kind: 'notRun' } });
  });

  /** Only a passed check lets a migration into its cutover. */
  it('is passed for a migration in or past its cutover, with the day where the read has it', () => {
    expect(one({ state: 'passed', at: AT }, 'cutover').check).toEqual({ kind: 'passed', at: AT });
    // The appliance holds no report after a restart: still passed, with no day.
    expect(one(NOT_RUN, 'done')).toMatchObject({ state: 'done', check: { kind: 'passed' } });
    expect(one(NOT_RUN, 'done').check).not.toHaveProperty('at');
  });

  /** Hard rule 9: *nobody ran it* and *we could not ask* are different claims. */
  it('is unread, never not run, for a migration the progress read does not list, or where it failed', () => {
    const unlisted = one(undefined);
    expect(unlisted).toMatchObject({ count: undefined, state: undefined });
    expect(unlisted.check).toBeUndefined();
    const failed = byKey(cutoverSteps([{ id: 'm1', status: 'active' }], read(quiet('m1')), undefined, undefined));
    expect(failed['check']).toMatchObject({ count: undefined, state: undefined });
    expect(failed['confirmed']!.state).toBeUndefined();
  });

  it('needs no read for migrations all past their check', () => {
    const past = byKey(cutoverSteps([{ id: 'm1', status: 'done' }], read(), undefined, undefined));
    expect(past['check']).toMatchObject({ count: 1, state: 'done', check: { kind: 'passed' } });
  });

  it('says not run for several only when none of them ran, and not passed otherwise', () => {
    const two: StepsMigration[] = [
      { id: 'm1', status: 'active' },
      { id: 'm2', status: 'active' },
    ];
    const attention = read(quiet('m1'), quiet('m2'));
    const said = (rows: [string, CheckFacts][]) => byKey(cutoverSteps(two, attention, checks(...rows), noneReadBack(two)))['check']!.check;
    expect(said([['m1', NOT_RUN], ['m2', NOT_RUN]])).toEqual({ kind: 'notRun' });
    expect(said([['m1', NOT_RUN], ['m2', { state: 'not_passed', at: AT }]])).toEqual({ kind: 'notPassed' });
  });
});

/**
 * READY TO SWITCH NEEDS THE PERSON AT FINISH (UX sweep, 2026-10-17). The stage
 * said *Ready to switch* while Finish said *Not yet*, hiding the next action.
 * The steps read the facts the stage reads: active, a passed check, and no
 * failure that blocks Finish, counted. And since 2026-12-23 the stages
 * themselves: after *Copy everything* the older items are still to come, so a
 * check that passed over the last 90 days is not the last word.
 */
describe('Finish, once a migration is ready to switch', () => {
  const PASSED: CheckFacts = { state: 'passed', at: AT };
  const finishOf = (
    attention: ReadonlyMap<string, MappingAttention> | undefined,
    check: CheckFacts = PASSED,
    stages: StepsMigration['stages'] = ['ready_to_switch'],
  ) => byKey(cutoverSteps([{ id: 'm1', status: 'active', stages }], attention, checks(['m1', check]), new Map()))['finish']!;

  it('needs the person once the check passed and no failure blocks Finish', () => {
    expect(finishOf(read(quiet('m1')))).toMatchObject({ state: 'needsYou' });
  });

  it('is not yet while a failure waits for a decision, or the check has not passed', () => {
    expect(finishOf(read(quiet('m1', { failuresWaiting: 2 })))).toMatchObject({ state: 'notYet' });
    expect(finishOf(read(quiet('m1')), { state: 'not_passed', at: AT })).toMatchObject({ state: 'notYet' });
  });

  it('is not yet while a line of it says otherwise, whatever the check said', () => {
    const at = (...stages: NonNullable<StepsMigration['stages']>) => finishOf(read(quiet('m1')), PASSED, stages).state;
    // Broadened, or a data type added: its first copy is still running.
    expect(at('copying')).toBe('notYet');
    expect(at('ready_to_switch', 'copying')).toBe('notYet');
    // A sign-in that ended: no pass does better until somebody acts.
    expect(at('ready_to_switch', 'failed')).toBe('notYet');
    // Only the last 90 days: every line of it says Kept in step (0170, D8).
    expect(at('kept_in_step', 'kept_in_step')).toBe('notYet');
    // Its lines not read yet.
    expect(finishOf(read(quiet('m1')), PASSED, []).state).toBe('notYet');
  });

  it('is not held back by a data type its owner stopped, or one that has not started', () => {
    expect(finishOf(read(quiet('m1')), PASSED, ['paused', 'ready_to_switch']).state).toBe('needsYou');
    expect(finishOf(read(quiet('m1')), PASSED, ['ready_to_switch', 'not_started', 'done']).state).toBe('needsYou');
  });

  /** Hard rule 9: failures nobody could count are never none. */
  it('is not yet where the failures could not be counted', () => {
    expect(finishOf(undefined)).toMatchObject({ state: 'notYet' });
    expect(finishOf(read(quiet('m1', { blindSpots: ['the failures queue: timeout'] })))).toMatchObject({
      state: 'notYet',
    });
  });
});

/**
 * KEPT IN STEP AFTER THE SWITCH (the continuous lane): past its check, and
 * switched. A person who chose to keep migrating on Finish came back to a list
 * that read as if it had started over.
 */
describe('a migration kept in step after its switch', () => {
  it('has its check done, with no check read, and claims nothing of a read-back it could not ask about', () => {
    const steps = byKey(cutoverSteps([{ id: 'm1', status: 'continuous' }], read(quiet('m1')), undefined, undefined));
    expect(steps['check']).toMatchObject({ count: 1, state: 'done', check: { kind: 'passed' } });
    expect(steps['confirmed']!.state).toBeUndefined();
  });

  it('needs the person for sharing while rows are open', () => {
    const steps = byKey(stepsWith([{ id: 'm1', status: 'continuous' }], read(quiet('m1', { sharingOpen: 3 }))));
    expect(steps['sharing']).toMatchObject({ count: 3, state: 'needsYou' });
  });

  it('has Finish done, and says it is kept in step', () => {
    const steps = byKey(
      stepsWith(
        [
          { id: 'm1', status: 'continuous' },
          { id: 'm2', status: 'done' },
        ],
        read(quiet('m1'), quiet('m2')),
      ),
    );
    expect(steps['finish']).toMatchObject({ count: 2, state: 'done', continuous: true });
    const finished = byKey(stepsWith([{ id: 'm1', status: 'done' }], read(quiet('m1'))));
    expect(finished['finish']).toMatchObject({ state: 'done' });
    expect(finished['finish']).not.toHaveProperty('continuous');
  });
});

/** A migration that has never run has compared nothing: its empty queues are not done. */
describe('a migration that has not started', () => {
  it('says its empty queues are not yet, with None as their count', () => {
    const steps = byKey(stepsWith([{ id: 'm1', status: 'paused', stages: ['not_started', 'not_started'] }], read(quiet('m1'))));
    for (const key of ['deletions', 'moves', 'failures']) {
      expect(steps[key], key).toMatchObject({ count: 0, state: 'notYet' });
    }
  });

  it('still says that something can wait, and is done once any has started', () => {
    const waiting = byKey(
      stepsWith([{ id: 'm1', status: 'paused', stages: ['not_started'] }], read(quiet('m1', { deletionsWaiting: 1 }))),
    );
    expect(waiting['deletions']).toMatchObject({ count: 1, state: 'canWait' });
    const oneRuns = byKey(
      stepsWith(
        [
          { id: 'm1', status: 'paused', stages: ['not_started'] },
          { id: 'm2', status: 'active', stages: ['not_started', 'copying'] },
        ],
        read(quiet('m1'), quiet('m2')),
      ),
    );
    expect(oneRuns['moves']).toMatchObject({ count: 0, state: 'done' });
  });
});

describe('a lifecycle that could not be read (0154 T4)', () => {
  it('leaves Finish and Sharing’s state unknown, rather than guessed', () => {
    const steps = byKey(
      cutoverSteps(
        [{ id: 'm1', status: undefined }],
        read(quiet('m1', { sharingOpen: 2 })),
        checks(['m1', NOT_RUN]),
        new Map([['m1', false]]),
      ),
    );
    expect(steps['finish']).toMatchObject({ count: undefined, state: undefined });
    expect(steps['sharing']).toMatchObject({ count: 2, state: undefined });
    // The queues do not rest on it.
    expect(steps['failures']).toMatchObject({ count: 0, state: 'done' });
  });
});

describe('each migration’s check, from the progress read', () => {
  it('is keyed by migration, and nothing where the read is not in', () => {
    expect(checksOf(undefined)).toBeUndefined();
    const fromRead = checksOf({ mappings: [{ mappingId: 'm1', check: NOT_RUN }] });
    expect(fromRead?.get('m1')).toEqual(NOT_RUN);
    expect(fromRead?.get('m2')).toBeUndefined();
  });
});

/**
 * SHARED AGAIN RIGHT AFTER THE SWITCH (ADR-0032 §5; workplan 0189 T1, F22; the
 * owner, 2026-12-29: *"Right after the switch, as the rule says"*). Before it
 * the step asks for one thing: the list, which is read from the old account.
 */
describe('sharing: the list before the switch, the shares right after it', () => {
  const sharingOf = (migrations: StepsMigration[], ...rows: MappingAttention[]) =>
    byKey(stepsWith(migrations, read(...rows)))['sharing']!;
  const copying: StepsMigration = { id: 'm1', status: 'active', stages: ['copying'] };

  it('is not yet before anything was copied, whatever its list holds', () => {
    const draft: StepsMigration = { id: 'm1', status: 'paused', stages: ['not_started', 'not_started'] };
    expect(sharingOf([draft], quiet('m1', { sharingListEmpty: true }))).toMatchObject({ count: 0, state: 'notYet' });
    expect(sharingOf([draft], quiet('m1', { sharingListEmpty: true })).sharing).toBeUndefined();
    expect(sharingOf([draft], quiet('m1', { sharingOpen: 5 }))).toMatchObject({
      state: 'notYet',
      sharing: { kind: 'waits', n: 5 },
    });
  });

  it('needs the person before the switch for one thing: a list that has no share at all', () => {
    for (const status of ['active', 'paused']) {
      const step = sharingOf([{ ...copying, status }], quiet('m1', { sharingListEmpty: true }));
      expect(step, status).toMatchObject({ count: 0, state: 'needsYou', sharing: { kind: 'noList' } });
      expect(step.perMigration, status).toEqual([{ id: 'm1', count: 0, listEmpty: true }]);
    }
  });

  it('waits for the switch once there is a list, and asks for nothing', () => {
    for (const status of ['active', 'paused']) {
      expect(sharingOf([{ ...copying, status }], quiet('m1', { sharingOpen: 5 })), status).toMatchObject({
        count: 5,
        state: 'notYet',
        sharing: { kind: 'waits', n: 5 },
      });
    }
  });

  // The phases a share may be applied in (`PHASES_PAST_A_CUTOVER`): from the cutover on, not only once it is done.
  it('needs the person from the switch on, while a share is open', () => {
    for (const status of PHASES_PAST_A_CUTOVER) {
      expect(sharingOf([{ ...copying, status }], quiet('m1', { sharingOpen: 5 })), status).toMatchObject({
        count: 5,
        state: 'needsYou',
        sharing: { kind: 'due', n: 5 },
      });
    }
  });

  it('is done when the list has shares and every one is settled', () => {
    for (const status of ['active', ...PHASES_PAST_A_CUTOVER]) {
      const step = sharingOf([{ ...copying, status }], quiet('m1'));
      expect(step, status).toMatchObject({ count: 0, state: 'done' });
      expect(step.sharing, status).toBeUndefined();
    }
  });

  it('asks for no list any more once the migration has switched', () => {
    for (const status of PHASES_PAST_A_CUTOVER) {
      const step = sharingOf([{ ...copying, status }], quiet('m1', { sharingListEmpty: true }));
      expect(step, status).toMatchObject({ count: 0, state: 'done' });
      expect(step.sharing, status).toBeUndefined();
    }
  });

  it('of several, counts what is due and not what still waits', () => {
    const switched: StepsMigration = { id: 'm2', status: 'done' };
    expect(sharingOf([copying, switched], quiet('m1', { sharingOpen: 4 }), quiet('m2', { sharingOpen: 2 }))).toMatchObject({
      count: 6,
      state: 'needsYou',
      sharing: { kind: 'due', n: 2 },
    });
    expect(sharingOf([copying, switched], quiet('m1', { sharingOpen: 4 }), quiet('m2'))).toMatchObject({
      state: 'notYet',
      sharing: { kind: 'waits', n: 4 },
    });
  });

  it('of several, asks for the list one of them lacks, and is done only when every one is', () => {
    const draft: StepsMigration = { id: 'm2', status: 'paused', stages: ['not_started'] };
    const second: StepsMigration = { id: 'm2', status: 'active', stages: ['kept_in_step'] };
    expect(sharingOf([copying, second], quiet('m1', { sharingOpen: 3 }), quiet('m2', { sharingListEmpty: true }))).toMatchObject({
      state: 'needsYou',
      sharing: { kind: 'noList' },
    });
    expect(sharingOf([copying, second], quiet('m1'), quiet('m2')).state).toBe('done');
    // Settled where it copies, and the other has copied nothing yet.
    expect(sharingOf([copying, draft], quiet('m1'), quiet('m2')).state).toBe('notYet');
  });

  it('claims nothing of a list that could not be read', () => {
    const step = sharingOf([copying], quiet('m1', { blindSpots: ['the sharing checklist: timeout'] }));
    expect(step).toMatchObject({ count: undefined, state: undefined });
    expect(step.sharing).toBeUndefined();
  });
});

/**
 * CONFIRMED IS DONE ONCE SOMETHING WAS READ BACK (workplan 0189 T1, F22; the
 * owner, 2026-12-29). It said *Done* as soon as the check passed, though
 * nothing was read back, and its button starts a job of hours.
 */
describe('Confirmed, before a read-back and after it', () => {
  const PASSED: CheckFacts = { state: 'passed', at: AT };
  const two: StepsMigration[] = [
    { id: 'm1', status: 'active' },
    { id: 'm2', status: 'active' },
  ];
  const confirmedOf = (readBacks: ReadonlyMap<string, boolean> | undefined, check: CheckFacts = PASSED, of = two) =>
    byKey(cutoverSteps(of, read(...of.map((m) => quiet(m.id))), checks(...of.map((m): [string, CheckFacts] => [m.id, check])), readBacks))[
      'confirmed'
    ]!.state;

  it('is optional until a read-back has finished, whatever the check said', () => {
    for (const check of [PASSED, NOT_RUN, { state: 'not_passed', at: AT } as const]) {
      expect(confirmedOf(noneReadBack(two), check), check.state).toBe('optional');
    }
  });

  it('is optional past the switch too, where nothing was read back', () => {
    for (const status of ['cutover', 'continuous', 'done']) {
      expect(confirmedOf(new Map([['m1', false]]), PASSED, [{ id: 'm1', status }]), status).toBe('optional');
    }
  });

  it('is done when every one was read back, and not when only some were', () => {
    expect(confirmedOf(new Map([['m1', true], ['m2', false]]))).toBe('optional');
    expect(confirmedOf(new Map([['m1', true], ['m2', true]]))).toBe('done');
  });

  it('rests on the read-back and not on the check', () => {
    expect(confirmedOf(new Map([['m1', true], ['m2', true]]), NOT_RUN)).toBe('done');
  });

  it('claims no state where the read failed, or does not list a migration', () => {
    expect(confirmedOf(undefined)).toBeUndefined();
    expect(confirmedOf(new Map([['m1', true]]))).toBeUndefined();
  });

  it('is keyed by migration, from the progress read', () => {
    expect(readBacksOf(undefined)).toBeUndefined();
    const fromRead = readBacksOf({ mappings: [{ mappingId: 'm1', readBack: true }, { mappingId: 'm2' }] });
    expect(fromRead?.get('m1')).toBe(true);
    expect(fromRead?.get('m2')).toBe(false);
    expect(fromRead?.get('m3')).toBeUndefined();
  });
});
