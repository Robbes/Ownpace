// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DELIBERATE STOP, RETRIED THREE TIMES (live 2026-09-11).
 *
 * A file pass tripped the 25-in-a-row tripwire and threw `PassAbortError` —
 * the pass saying "the world is broken, stop". `run-delta-sync` rethrew it as
 * an ordinary error, so `trigger.config.ts`'s default retry (3 attempts,
 * 5s/10s/20s apart) ran it twice more. ONE tick produced four failed runs
 * inside 13:01, against a target that had already refused 25 items in a row,
 * and the only way to halt them was `docker stop` on the worker containers.
 *
 * Retrying was pointless by construction: the pass had just proven the same
 * thing twenty-five times. `RunNotRetried` fails the run once and the sync
 * tick's failing-backoff ladder spaces the next attempts out — the layer built
 * for that.
 *
 * **The other half is what must NOT be aborted**, and it is the half a fix
 * like this gets wrong: a thrown pool error, an OOM, a provider 500 are all
 * worth another go, and a blanket abort here would turn one bad minute into a
 * migration that never resumes on its own. So both directions are asserted.
 *
 * **Since 2026-09-27 neither carries the words** (workplan 0134, open question
 * 3 (a)). Trigger.dev kept what a run failed with, with no limit, until
 * alpha.18, and the last item's error can name a tester's file. So the rule lives in `planeErrorFor`,
 * which every task's error goes through, and the words go to the container's
 * output under the reference the error carries. The class still decides the
 * retry; `a-run-that-kept-a-testers-words` holds the words.
 *
 * **On the pg-boss runner (workplan 0167 T6)** a run's error crosses from its
 * process as a name and a message, and the runner settles it by the name, on
 * its one list, `NOT_RETRIED_ERROR_NAMES`. This module keeps no list of its
 * own for a runner to read: the two names its Trigger.dev mapping went by were
 * private, since a third there (`ZodError`, say) would have changed what
 * Trigger.dev retried. What the plane is handed settles on pg-boss as it did
 * on Trigger.dev.
 *
 * **And an answer that five seconds do not change (2026-12-23).** A pass whose
 * sign-in was refused was run again after five seconds and after ten, so every
 * pass on a dead connection was three refused sign-ins in a row, at a provider
 * that may lock an account for that. A provider that asked us to slow down was
 * asked twice more in fifteen seconds. Such a pass now fails once, and the sync
 * tick brings the next one. Only for a pass's data types, whose category the
 * pass recorded, and only for those answers: a network that did not reach and a
 * fault of ours are still tried again at once.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { PassAbortError } from '@openmig/core';
import { settlementFor } from '@openmig/scheduler/pg-boss';
import * as whatARunLeaves from './what-a-run-leaves.ts';
import { planeErrorFor, planeErrorForEach, RunNotRetried, type RecordedFailure } from './what-a-run-leaves.ts';
import { FAILURE_CATEGORIES, OurApplicationRefused, withFailureCategory, type FailureCategory } from '@openmig/shared';

const where = { task: 'run-delta-sync' };

// The words go to the container's output; this file does not read them.
afterEach(() => vi.restoreAllMocks());
const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {});
/** A verdict is said as a warning: quiet that too. */
const quieter = () => {
  quiet();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
};

describe('a pass that stopped on purpose', () => {
  it('fails the task once instead of retrying it', async () => {
    quiet();
    const mapped = await planeErrorFor(new PassAbortError('25 items failed in a row'), where);
    expect(mapped).toBeInstanceOf(RunNotRetried);
  });

  it('says the pass stopped itself, with its category and reference, in place of the last item’s words', async () => {
    // The operator reads this, not the class name: "stopped itself" is the
    // diagnosis, and the reference finds the rest in the container's output.
    // The last item's words are what the plane must not keep.
    quiet();
    const mapped = await planeErrorFor(
      new PassAbortError("25 items failed in a row. Last error: 403 on 'Belastingaangifte 2025.pdf'"),
      where,
    );
    expect(mapped.message).toMatch(
      /^run-delta-sync stopped itself after items failed in a row \([a-z_]+\)\. Reference [0-9a-f]{8}\.$/,
    );
    expect(mapped.message).not.toContain('Belastingaangifte');
  });

  it('nor asks a new account that is full again at once, and says that it is', async () => {
    quiet();
    const mapped = await planeErrorFor(
      withFailureCategory('target_full', new PassAbortError("file: the new account has no room left. Last error: 507 on 'Belastingaangifte 2025.pdf'")),
      where,
    );
    expect(mapped).toBeInstanceOf(RunNotRetried);
    expect(mapped.message).toMatch(/^run-delta-sync found no room in the new account \(target_full\)\. Reference [0-9a-f]{8}\.$/);
    expect(mapped.message).not.toContain('Belastingaangifte');
  });
});

describe('everything else still gets another go', () => {
  it('hands an ordinary error back as one that is retried', async () => {
    // The retry ladder reads the class: a plain Error is retried. What it said
    // is in the container's output, under the reference this one carries.
    quiet();
    const mapped = await planeErrorFor(new Error('Connection terminated unexpectedly'), where);
    expect(mapped).not.toBeInstanceOf(RunNotRetried);
    expect(mapped.name).toBe('Error');
    expect(mapped.message).toMatch(/^run-delta-sync failed \([a-z_]+\)\. Reference [0-9a-f]{8}\.$/);
  });

  it('does not abort on an error that merely mentions a pass abort', async () => {
    // The decision is the CLASS, never the words. A provider whose 500 body
    // quotes our own message back at us must not switch off this migration's
    // retries.
    quiet();
    const lookalike = new Error('upstream said: PassAbortError: 25 items failed in a row');
    expect(await planeErrorFor(lookalike, where)).not.toBeInstanceOf(RunNotRetried);
  });

  it('does not reshape a non-Error throw into an abort', async () => {
    // A library that throws a string or a plain object must not become an
    // abort on its way past.
    quiet();
    expect(await planeErrorFor('boom', where)).not.toBeInstanceOf(RunNotRetried);
    expect(await planeErrorFor({ code: 'ECONNRESET' }, where)).not.toBeInstanceOf(RunNotRetried);
  });

  it('is idempotent: an error it made is handed back as it is', async () => {
    // So a caller that routes an error through this twice does not bury the
    // pass's reference inside a second one.
    quiet();
    const once = await planeErrorFor(new PassAbortError('25 items failed in a row'), where);
    expect(await planeErrorFor(once, where)).toBe(once);
  });
});

describe('a pass that was given an answer five seconds do not change (2026-12-23)', () => {
  /** One data type's failure, as the pass's own catch records it. */
  const failedOn = (domain: string, category: FailureCategory): RecordedFailure => ({
    error: new Error(`the words of ${domain}`),
    recorded: { doing: `${domain} sync`, reference: '1a2b3c4d', category },
  });

  /** The answers that say no to the asking itself: signed out, too much, or enough for today. */
  const NOT_AGAIN_AT_ONCE: readonly FailureCategory[] = ['auth_expired', 'rate_limited', 'quota_exceeded'];

  it.each(NOT_AGAIN_AT_ONCE)('fails the pass once on %s, and says it as it always did', (category) => {
    const mapped = planeErrorForEach([failedOn('email', category)]);
    expect(mapped).toBeInstanceOf(RunNotRetried);
    expect(settlementFor(mapped)).toBe('deadletter');
    expect(mapped.message).toBe(`email sync failed (${category}). Reference 1a2b3c4d.`);
  });

  it.each(FAILURE_CATEGORIES.filter((c) => !NOT_AGAIN_AT_ONCE.includes(c)))('still tries again at once on %s', (category) => {
    const mapped = planeErrorForEach([failedOn('email', category)]);
    expect(mapped).not.toBeInstanceOf(RunNotRetried);
    expect(settlementFor(mapped)).toBe('failed');
  });

  it('fails once when a provider refused our own application, a fault of ours that five seconds do not mend (2026-12-30)', () => {
    const { recorded } = failedOn('email', 'fault_on_our_side');
    const refused = withFailureCategory('fault_on_our_side', new OurApplicationRefused('invalid_client'));
    for (const error of [refused, new Error('listing the folders failed', { cause: refused })]) {
      const mapped = planeErrorForEach([{ error, recorded }]);
      expect(mapped).toBeInstanceOf(RunNotRetried);
      expect(mapped.message).toBe('email sync failed (fault_on_our_side). Reference 1a2b3c4d.');
    }
  });

  it('fails once when any of the data types that failed was refused so, since a retry asks for all of them', () => {
    const mapped = planeErrorForEach([failedOn('calendar', 'network'), failedOn('email', 'auth_expired')]);
    expect(mapped).toBeInstanceOf(RunNotRetried);
    expect(mapped.message).toBe(
      'calendar sync failed (network). Reference 1a2b3c4d. email sync failed (auth_expired). Reference 1a2b3c4d.',
    );
  });

  it('fails once when something else ended the pass after a data type was refused so', async () => {
    quiet();
    const ended = await planeErrorFor(new Error('Connection terminated unexpectedly'), where, undefined, [
      failedOn('email', 'auth_expired'),
    ]);
    expect(ended).toBeInstanceOf(RunNotRetried);
  });

  it('leaves the other tasks as they were: a check whose sign-in was refused is still tried again', async () => {
    // Nobody brings a check, a discovery or a removal its next turn as the tick
    // brings a pass its next one, so this says nothing about them.
    quiet();
    const mapped = await planeErrorFor(new Error('401 Unauthorized'), { task: 'run-verification' });
    expect(mapped.message).toMatch(/^run-verification failed \(auth_expired\)\./);
    expect(mapped).not.toBeInstanceOf(RunNotRetried);
  });
});

describe('on the pg-boss runner, settled by its own list of names (workplan 0167 T6)', () => {
  /** A run's error as it crosses from the run's process: its name and its message. */
  const crossed = (error: Error): Error => Object.assign(new Error(error.message), { name: error.name });

  it('exports no list of its own for a runner to read: the runner has one, NOT_RETRIED_ERROR_NAMES', () => {
    expect(Object.keys(whatARunLeaves)).not.toContain('failsOnceByName');
    expect(Object.keys(whatARunLeaves)).not.toContain('FAILS_ONCE_NAMES');
  });

  it('reads each error the plane is handed as the plane does: a deliberate stop once, everything else again', async () => {
    quieter();
    const stopped = await planeErrorFor(new PassAbortError('25 items failed in a row'), where);
    const verdict = await planeErrorFor(new RunNotRetried('Cutover refused'), { task: 'run-cutover' });
    const ordinary = await planeErrorFor(new Error('Connection terminated unexpectedly'), where);
    for (const error of [stopped, verdict]) {
      expect(error).toBeInstanceOf(RunNotRetried);
      expect(settlementFor(crossed(error))).toBe('deadletter');
    }
    expect(ordinary).not.toBeInstanceOf(RunNotRetried);
    expect(settlementFor(crossed(ordinary))).toBe('failed');
  });

  it('keeps a task’s own RunNotRetried a verdict, as its own RunNotRetried is: not retried', async () => {
    // What a job throws since Trigger.dev went (ADR-0054, T9), in place of
    // AbortTaskRunError: the plane's error still fails the run once.
    quieter();
    const own = Object.assign(new Error('Rollback refused'), { name: 'RunNotRetried' });
    const mapped = await planeErrorFor(own, { task: 'run-rollback' });
    expect(mapped).toBeInstanceOf(RunNotRetried);
    expect(settlementFor(crossed(mapped))).toBe('deadletter');
    expect(mapped.message).toMatch(/^run-rollback ended, and is not retried \([a-z_]+\)\. Reference [0-9a-f]{8}\.$/);
  });

  it('a payload a schema refused is no verdict of a task: on Trigger.dev it is retried as it always was', async () => {
    // Trigger.dev parses a payload before the run, so a ZodError reaches the plane only from
    // inside a run, where it is an ordinary failure. The runner settles a refused payload
    // itself, before the run (`apps/worker/src/runner/serve-job.ts`).
    quieter();
    const zod = Object.assign(new Error('[]'), { name: 'ZodError' });
    expect(await planeErrorFor(zod, where)).not.toBeInstanceOf(RunNotRetried);
  });
});
