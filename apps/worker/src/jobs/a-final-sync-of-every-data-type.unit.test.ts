// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FINAL SYNC OF EVERY DATA TYPE (workplan 0128 T1; the owner, 2026-09-23:
 * "Cutover final sync: yes, I acknowledge your advice").
 *
 * The cutover's final sync was the mail reconcile alone, and its gate built the
 * mail source and target before measuring anything. So a migration of
 * calendars, contacts and files went into its cutover with those unsynced since
 * the last scheduled pass, and a migration without mail could not be prepared
 * at all. What these hold:
 *
 *  - the final sync is `run-delta-sync`, triggered and waited for on the
 *    migration's own queue, and it reports a count per data type;
 *  - a data type it did not finish (its deadline, the day's download budget,
 *    or never reached) is named, and the cutover is not ready: the gate is not
 *    even asked, and the verdict is recorded once, never retried;
 *  - a data type it moved past, because its owner stopped it (0128 T4) or it
 *    no longer runs passes, is named as passed over, not as unfinished, and the
 *    preparation goes on to the gate, which skips a stopped one too (D6);
 *  - the gate verifies the data types the migration has, and no others, in
 *    both doors, without building mail it never used.
 *
 * The task bodies are read as text where no runtime can reach them (a
 * run waiting on another, which needs the runner and its database), as `a-domain-the-dispatchers-forgot`
 * reads the dispatchers. The gate itself, against a real ledger, is in
 * `a-cutover-without-mail.integration.test.ts`.
 */

import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CutoverRefused, type VerificationResult } from '@openmig/core';
import { finalSyncReport } from './final-sync.ts';
import { gateScope, verificationConfigFor } from './cutover-gate.ts';
import {
  CutoverGateFailed,
  FinalSyncNotFinished,
  prepareCutover,
  preparationFailurePolicy,
} from './run-cutover.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const TENANT = '0e128000-e29b-41d4-a716-446655440001';
const MAPPING = '0e128000-e29b-41d4-a716-446655440002';

const counts = (created: number, updated: number, skipped: number) => ({ created, updated, adopted: 0, skipped });

/** A cutover ledger in memory: the five calls the preparation makes. */
function memoryLedger() {
  let state: string | undefined;
  const events: { toState: string }[] = [];
  const store = {
    // The whole migration's ledger only: no data type has its own (0128 T5, slice 5b).
    loadLedgers: async () => (state ? [{ state }] : []),
    initializeCutover: async () => {
      state = 'PREPARING';
      events.push({ toState: state });
      return { state, currentState: state };
    },
    loadCutoverState: async () => (state ? { state, currentState: state } : null),
    transitionState: async (_t: unknown, _m: unknown, to: string) => {
      state = to;
      events.push({ toState: to });
      return { state: to, currentState: to };
    },
    getEventHistory: async () => events,
  };
  return { store, state: () => state };
}

const PASSING = {
  overallStatus: 'PASS',
  canProceedToCutover: true,
  score: 1,
  totalItemsSource: 3,
  totalItemsTarget: 3,
  totalDiscrepancies: 0,
  recommendations: [],
} as unknown as VerificationResult;

function prepare(runFinalSync: Parameters<typeof prepareCutover>[0]['runFinalSync'], runGate = vi.fn(async () => PASSING)) {
  const ledger = memoryLedger();
  const logs: string[] = [];
  const done = prepareCutover({
    tenantId: TENANT,
    mappingId: MAPPING,
    cutoverStore: ledger.store as unknown as Parameters<typeof prepareCutover>[0]['cutoverStore'],
    log: (line) => logs.push(line),
    runFinalSync,
    runGate,
  });
  return { done, logs, runGate, state: ledger.state };
}

/** Comments are prose about code, not code (see `a-domain-the-dispatchers-forgot`). */
function code(file: string): string {
  return readFileSync(join(HERE, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
}

describe("the pass's own report, read for the cutover", () => {
  const complete = finalSyncReport({
    asked: ['calendar', 'contact', 'file'],
    domains: { calendar: counts(2, 1, 40), contact: counts(0, 3, 900), file: counts(5, 0, 120) },
  });

  it('counts each data type, and adds them up', () => {
    expect(complete.byDomain).toEqual({
      calendar: counts(2, 1, 40),
      contact: counts(0, 3, 900),
      file: counts(5, 0, 120),
    });
    expect(complete.total).toEqual({ created: 7, updated: 4, adopted: 0, skipped: 1060 });
    expect(complete.notFinished).toEqual([]);
  });

  it('names a data type that stopped at its deadline or at the download budget', () => {
    const report = finalSyncReport({
      asked: ['email', 'file'],
      domains: { email: { ...counts(9, 0, 0), stopped: 'budget' }, file: { ...counts(1, 0, 3), stopped: 'deadline' } },
    });

    expect(report.notFinished).toEqual([
      "email stopped at the day's download budget",
      "file stopped at the pass's own deadline",
    ]);
    // What it did copy still counts.
    expect(report.total.created).toBe(10);
  });

  it('names every data type the pass never reached, because the migration stopped running', () => {
    const report = finalSyncReport({
      asked: ['calendar', 'contact', 'file'],
      domains: { calendar: counts(0, 0, 40) },
      stoppedBefore: 'contact',
    });

    expect(report.notFinished).toEqual([
      'contact was not reached, because the migration was paused or finished while the pass ran',
      'file was not reached, because the migration was paused or finished while the pass ran',
    ]);
  });

  it('says so when the person being migrated took their grant back (0108 T8 (c))', () => {
    const report = finalSyncReport({
      asked: ['email', 'calendar'],
      domains: { email: counts(3, 0, 0) },
      stoppedBefore: 'calendar',
      stoppedBecause: 'grant_withdrawn',
    });

    // Not "paused or finished": nobody here paused anything, and what brings
    // the migration back is a new grant, not the owner's Resume.
    expect(report.notFinished).toEqual([
      'calendar was not reached, because the person being migrated withdrew their permission while the pass ran',
    ]);
  });

  it('names a data type it was asked for and said nothing about', () => {
    const report = finalSyncReport({ asked: ['task'], domains: {} });

    expect(report.notFinished).toEqual(['task reported nothing']);
    expect(report.passedOver).toEqual([]);
  });

  it('names a data type its owner stopped as passed over, not as unfinished (0128 T4)', () => {
    const report = finalSyncReport({
      asked: ['email', 'calendar'],
      domains: { calendar: counts(2, 0, 40) },
      passedOver: { email: 'stopped_by_its_owner' },
    });

    expect(report.notFinished).toEqual([]);
    expect(report.passedOver).toEqual(['email: passed over, because you stopped it']);
    expect(report.byDomain).toEqual({ calendar: counts(2, 0, 40) });
  });

  it('tells one that no longer runs passes from one its owner stopped, and still names what it never reached', () => {
    const report = finalSyncReport({
      asked: ['email', 'calendar', 'file'],
      domains: {},
      passedOver: { email: 'data_type_no_longer_runs' },
      stoppedBefore: 'calendar',
    });

    expect(report.passedOver).toEqual([
      'email: passed over, because it no longer runs passes (past its own cutover, or ended)',
    ]);
    // Moving past one is not a halt: the pass stopped before calendars, and
    // what it never reached is still behind.
    expect(report.notFinished).toEqual([
      'calendar was not reached, because the migration was paused or finished while the pass ran',
      'file was not reached, because the migration was paused or finished while the pass ran',
    ]);
  });
});

describe('a data type the pass was told to stop while it copied it (2026-09-29)', () => {
  // A pause, a withdrawn grant, a closed or a held organisation is now heard INSIDE a
  // data type's pass, not only between two of them. The data type it lands in
  // was neither finished nor never reached: it was stopped while it copied,
  // and the cutover must say so rather than call its target current.
  it('names it unfinished, in the words of what stopped it, and still counts what it copied', () => {
    for (const [why, sentence] of [
      ['no_longer_runs', 'file stopped while copying, because the migration was paused or finished while the pass ran'],
      [
        'grant_withdrawn',
        'file stopped while copying, because the person being migrated withdrew their permission while the pass ran',
      ],
      ['organisation_closed', 'file stopped while copying, because the organisation was closed while the pass ran'],
      ['organisation_held', 'file stopped while copying, because we paused copying for your organisation while the pass ran'],
    ] as const) {
      const report = finalSyncReport({
        asked: ['calendar', 'file'],
        domains: { calendar: counts(1, 0, 3), file: { ...counts(4, 0, 9), stopped: 'halt', haltedBecause: why } },
      });
      expect(report.notFinished, why).toEqual([sentence]);
      expect(report.passedOver, why).toEqual([]);
      expect(report.total.created, why).toBe(5);
    }
  });

  it('passes over one its owner stopped while the pass copied it, as the gate skips it (D6)', () => {
    const report = finalSyncReport({
      asked: ['email', 'file'],
      domains: { email: counts(1, 0, 0), file: { ...counts(4, 0, 9), stopped: 'halt', haltedBecause: 'stopped_by_its_owner' } },
    });

    expect(report.notFinished).toEqual([]);
    expect(report.passedOver).toEqual(['file: passed over, because you stopped it while the pass copied it']);
    // What it copied before the stop is real, and counted.
    expect(report.byDomain.file).toEqual(counts(4, 0, 9));
    expect(report.total.created).toBe(5);
  });

  it('passes over one that stopped running passes of its own while the pass copied it', () => {
    const report = finalSyncReport({
      asked: ['email'],
      domains: { email: { ...counts(2, 0, 0), stopped: 'halt', haltedBecause: 'data_type_no_longer_runs' } },
    });

    expect(report.notFinished).toEqual([]);
    expect(report.passedOver).toEqual([
      'email: passed over, because it no longer runs passes (past its own cutover, or ended) while the pass copied it',
    ]);
  });
});

describe('the preparation, with the final sync reporting per data type', () => {
  it('logs a count per data type and goes on to the gate', async () => {
    const { done, logs, runGate, state } = prepare(async () =>
      finalSyncReport({
        asked: ['calendar', 'contact', 'file'],
        domains: { calendar: counts(2, 1, 40), contact: counts(0, 3, 900), file: counts(5, 0, 120) },
      }),
    );

    const result = await done;

    expect(result.ready).toBe(true);
    expect(state()).toBe('READY_FOR_CUTOVER');
    expect(runGate).toHaveBeenCalledOnce();
    expect(result.finalSync).toEqual({ created: 7, updated: 4, adopted: 0, skipped: 1060 });
    expect(Object.keys(result.finalSyncByDomain ?? {})).toEqual(['calendar', 'contact', 'file']);
    expect(logs).toContain(
      'Final sync: calendar: 2 created, 1 updated, 40 skipped; contact: 0 created, 3 updated, 900 skipped; ' +
        'file: 5 created, 0 updated, 120 skipped',
    );
  });

  it('is not ready when the final sync left a data type unfinished, and does not ask the gate', async () => {
    const { done, runGate, state } = prepare(async () =>
      finalSyncReport({
        asked: ['calendar', 'file'],
        domains: { calendar: counts(0, 0, 40), file: { ...counts(1, 0, 3), stopped: 'deadline' } },
      }),
    );

    const failure = await done.catch((err: unknown) => err);

    expect(failure).toBeInstanceOf(FinalSyncNotFinished);
    expect(String((failure as Error).message)).toContain("file stopped at the pass's own deadline");
    expect(runGate).not.toHaveBeenCalled();
    expect(state()).toBe('PREPARING');
  });

  it('goes on to the gate past a data type its owner stopped, and says it passed it over (0128 T4)', async () => {
    const { done, logs, runGate, state } = prepare(async () =>
      finalSyncReport({
        asked: ['email', 'calendar'],
        domains: { calendar: counts(2, 0, 40) },
        passedOver: { email: 'stopped_by_its_owner' },
      }),
    );

    const result = await done;

    expect(result.ready).toBe(true);
    expect(state()).toBe('READY_FOR_CUTOVER');
    expect(runGate).toHaveBeenCalledOnce();
    expect(logs).toContain(
      'Final sync: calendar: 2 created, 0 updated, 40 skipped; email: passed over, because you stopped it',
    );
  });

  it('records that verdict once and does not retry it, as it does a failed gate', () => {
    expect(new FinalSyncNotFinished('behind')).toBeInstanceOf(CutoverGateFailed);
    expect(preparationFailurePolicy(new FinalSyncNotFinished('behind'))).toEqual({ recordFailed: true, retry: false });
  });

  it("does not prepare the whole migration once a data type has its own cutover, and records no failure (0128 T5, slice 5b)", async () => {
    const ledger = memoryLedger();
    const store = { ...ledger.store, loadLedgers: async () => [{ domain: 'email', state: 'GRACE_PERIOD' }] };
    const runFinalSync = vi.fn();
    const failure = await prepareCutover({
      tenantId: TENANT,
      mappingId: MAPPING,
      cutoverStore: store as unknown as Parameters<typeof prepareCutover>[0]['cutoverStore'],
      log: () => {},
      runFinalSync,
    }).catch((err: unknown) => err);

    expect(failure).toBeInstanceOf(CutoverRefused);
    expect((failure as Error).message).toContain('one at a time: email');
    expect(preparationFailurePolicy(failure)).toEqual({ recordFailed: false, retry: false });
    expect(runFinalSync).not.toHaveBeenCalled();
    expect(ledger.state()).toBeUndefined();
  });

  it("does not prepare a data type's own while the whole migration's is under way, and records no failure (0128 T5, slice 5c)", async () => {
    const ledger = memoryLedger();
    const store = { ...ledger.store, loadLedgers: async () => [{ state: 'APPROVED' }] };
    const runFinalSync = vi.fn();
    const failure = await prepareCutover({
      tenantId: TENANT,
      mappingId: MAPPING,
      domain: 'email',
      cutoverStore: store as unknown as Parameters<typeof prepareCutover>[0]['cutoverStore'],
      log: () => {},
      runFinalSync,
    }).catch((err: unknown) => err);

    expect(failure).toBeInstanceOf(CutoverRefused);
    expect((failure as Error).message).toContain('under way (APPROVED)');
    expect(preparationFailurePolicy(failure)).toEqual({ recordFailed: false, retry: false });
    expect(runFinalSync).not.toHaveBeenCalled();
    expect(ledger.state()).toBeUndefined();
  });

  it("prepares a data type's own beside another data type's, and says whose final sync it runs (0128 T5, slice 5c)", async () => {
    const ledger = memoryLedger();
    const store = { ...ledger.store, loadLedgers: async () => [{ domain: 'calendar', state: 'GRACE_PERIOD' }] };
    const logs: string[] = [];
    const result = await prepareCutover({
      tenantId: TENANT,
      mappingId: MAPPING,
      domain: 'email',
      cutoverStore: store as unknown as Parameters<typeof prepareCutover>[0]['cutoverStore'],
      log: (line) => logs.push(line),
      runFinalSync: async () => finalSyncReport({ asked: ['email'], domains: { email: counts(1, 0, 9) } }),
      runGate: vi.fn(async () => PASSING),
    });

    expect(result.ready).toBe(true);
    expect(logs).toContain('Running the final sync of email...');
  });

  it('says so when the migration has no data type selected, rather than printing nothing', async () => {
    const { done, logs } = prepare(async () => finalSyncReport({ asked: [], domains: {} }));

    await done;

    expect(logs).toContain('Final sync: no data type is selected for this migration');
  });
});

describe('the gate verifies the data types the migration has', () => {
  it('and for the cutover of one data type, that one alone (0128 T5, slice 5b)', () => {
    const carried = new Set(['email', 'calendar', 'file'] as const);
    expect([...gateScope(carried)]).toEqual(['email', 'calendar', 'file']);
    expect([...gateScope(carried, 'calendar')]).toEqual(['calendar']);
    expect(verificationConfigFor(gateScope(carried, 'calendar'))).toMatchObject({
      verifyMail: false,
      verifyCalendar: true,
      verifyFiles: false,
    });
    // Never one the migration does not carry.
    expect([...gateScope(carried, 'task')]).toEqual([]);
  });

  it('a migration of calendars, contacts and files is not asked about mail or tasks', () => {
    const config = verificationConfigFor(new Set(['calendar', 'contact', 'file']));

    expect(config).toMatchObject({
      verifyMail: false,
      verifyCalendar: true,
      verifyContacts: true,
      verifyFiles: true,
      verifyTasks: false,
    });
  });

  it("skips the data types their owner stopped, by the gate's own names (0128 T4, D6)", () => {
    const config = verificationConfigFor(new Set(['email', 'calendar', 'file']), new Set(['email', 'file']));
    expect(config.verifyMail).toBe(true);
    expect(config.stoppedByOwner).toEqual(['mail', 'files']);
    expect(verificationConfigFor(new Set(['email'])).stoppedByOwner).toEqual([]);
  });

  it("the managed Finish check asks the gate's own question, stops included (0128 T4, D6)", () => {
    const job = readFileSync(join(HERE, 'run-verification.ts'), 'utf8');
    expect(job).toMatch(/const stopped = await stoppedDomains\(pool, tenantId, mappingId\)/);
    // And a test migration's marker beside the stops (workplan 0162 T3).
    expect(job).toContain('config: verificationConfigFor(enabled, stopped, testMarker)');
    const gate = readFileSync(join(HERE, 'cutover-gate.ts'), 'utf8');
    expect(gate).toMatch(/const stopped = await stoppedDomains\(pool, tenantId, mappingId\)/);
    expect(gate).toContain('config: verificationConfigFor(selected, stopped, testMarker)');
  });

  it('a mail-only migration is asked about mail alone', () => {
    expect(verificationConfigFor(new Set(['email']))).toMatchObject({
      verifyMail: true,
      verifyCalendar: false,
      verifyContacts: false,
      verifyFiles: false,
      verifyTasks: false,
    });
  });

  it('asks as much of the data as it did before: the same sample and the same thresholds', () => {
    expect(verificationConfigFor(new Set(['task']))).toMatchObject({
      verifyTasks: true,
      checksumSamplePercentage: 5,
      minSampleSize: 10,
      maxSampleSize: 1000,
      requiredMatchPercentage: 0.99,
      maxDiscrepancyPercentage: 0.01,
    });
  });
});

describe('the doors, read as text', () => {
  it('the preparation runs no mail reconcile of its own and builds no mail it does not use', () => {
    const cutover = code('run-cutover.ts');

    expect(cutover).not.toContain('runShadowPass');
    expect(cutover).not.toContain('buildDepsFromMapping');
    expect(cutover).toContain('runCutoverGate(pool, tenantId, mappingId, domain)');
  });

  it("the final sync is run-delta-sync, waited for on the migration's own queue", () => {
    const cutover = code('run-cutover.ts');

    // Through the run's own runner (workplan 0167 T6, run-context.ts): on
    // Trigger.dev, until alpha.18, the pass's triggerAndWait.
    expect(cutover).toMatch(
      // The drafts too: no pass comes after it for the ones left to rest (0092 T19).
      /context\.runner\.enqueueAndWait\(\s*'run-delta-sync',\s*\{ tenantId, mappingId, draftsToo: true, \.\.\.\(domain !== undefined \? \{ domains: \[domain\] \} : \{\}\) \}/,
    );
    expect(cutover).toMatch(/serializeBy: mappingId/);
    expect(cutover).toContain('return finalSyncReport(pass.output);');
  });

  it("one data type's preparation writes its own ledger, and asks its own begin rule (0128 T5, slice 5c)", () => {
    const cutover = code('run-cutover.ts');

    expect(cutover).toContain(
      'const cutoverStore = domain === undefined ? wholeLedger : bindCutoverLedger(wholeLedger, domain);',
    );
    expect(cutover).toMatch(/prepareCutover\(\{\s*tenantId,\s*mappingId,\s*\.\.\.\(domain !== undefined \? \{ domain \} : \{\}\),/);
    expect(cutover).toContain('cutoverBeginRefusal(await deps.cutoverStore.loadLedgers(tenantId, mappingId), deps.domain)');
  });

  it('a pass that failed after its own retries is a verdict, not retried three times more', () => {
    const cutover = code('run-cutover.ts');
    const failed = cutover.slice(cutover.indexOf('if (!pass.ok) {'), cutover.indexOf('return finalSyncReport(pass.output);'));

    expect(failed).toContain('throw new FinalSyncNotFinished(');
    expect(failed).not.toContain('throw new Error(');
  });

  it('a --kind cutover moves that data type alone: its own ledger and its own path (0128 T5, slice 5b)', () => {
    const cli = code('../cli/index.ts');

    expect(cli).toContain('kind === undefined ? wholeLedger : bindCutoverLedger(wholeLedger, kind)');
    expect(cli).toContain('pathLifecyclePort(pool, tenantId, mappingId, kind, ');
    // And only a data type the migration carries.
    expect(cli).toContain('facts.carried.some((c) => c.domain === kind)');
  });

  it("the operator's verify runs the same gate, of the one data type a --kind cutover is of (0128 T5, slice 5b)", () => {
    expect(code('../cli/index.ts')).toContain(
      'runDataVerification: () => runCutoverGate(pool, tenantId, mappingId, kind)',
    );
  });

  it('the pass reports each data type, how it stopped, and where it stopped early', () => {
    const pass = code('run-delta-sync.ts');

    expect(pass).toMatch(/outcomes\[domain\] = \{/);
    // Each stop under its own name: the deadline is not the budget.
    expect(pass).toMatch(/result\.deadlinePause \? \{ stopped: 'deadline' as const \}/);
    expect(pass).toMatch(/result\.budgetPause \? \{ stopped: 'budget' as const \}/);
    // And new items held at the data ceiling are not finished either (0109 T6).
    expect(pass).toMatch(/held > 0 \? \{ stopped: 'ceiling' as const \}/);
    expect(pass).toMatch(/stoppedBefore = domain;\s*stoppedBecause = halt;\s*break;/);
    // Its line says which: a withdrawn grant is not "paused or finished".
    expect(pass).toMatch(
      /halt === 'grant_withdrawn'\s*\?\s*`pass stopped before \$\{domain\}: the person being migrated withdrew their permission/,
    );
    expect(pass).toMatch(/\.\.\.\(stoppedBecause !== undefined \? \{ stoppedBecause \} : \{\}\)/);
    expect(pass).toMatch(/asked: domains,\s*domains: outcomes,/);
    expect(pass).toMatch(/runId,\s*\.\.\.report,/);
  });

  it('the pass says which data types it moved past, and why (0128 T4)', () => {
    const pass = code('run-delta-sync.ts');
    const skip = pass.slice(pass.indexOf("if ('skip' in step) {"), pass.indexOf("if ('halt' in step) {"));

    expect(skip).toMatch(/passedOver\[domain\] = step\.skip;\s*continue;/);
    expect(pass).toMatch(
      /domains: outcomes,\s*\.\.\.\(Object\.keys\(passedOver\)\.length > 0 \? \{ passedOver \} : \{\}\),/,
    );
  });
});
