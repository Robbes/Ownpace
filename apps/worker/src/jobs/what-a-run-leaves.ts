// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A RUN LEAVES IN THE JOB RUNNER'S OWN RECORDS (workplan 0134, open
 * question 3, answered (a) on 2026-09-27; the runner pg-boss since workplan
 * 0167, Trigger.dev removed in alpha.18).
 *
 * The runner keeps a failed run's error and a run's output in its own tables
 * (pg-boss's `pgboss.job`), which every dump of the database carries. A
 * tester's words could get in through two doors: a failed run's error, and
 * discovery's output. Each can hold a folder or file name, a mailbox name, an
 * address, or the provider's own sentence. So a dump would be a backup of
 * testers' data, and `BACKUP_RETENTION_DAYS=0` would not be true. (Trigger.dev
 * kept a third door, the run's logs, in its own database, `triggerdb`, while
 * it ran the jobs; that database went with it.)
 *
 * Each door lets through a reference and a category instead, as the Test
 * button's answer does (0136 T3):
 *
 * - **A failed run's error.** Every task's `run` is wrapped in
 *   {@link leavesAReference}, so whatever it throws leaves as
 *   {@link planeErrorFor}'s error: the task or data type, a category, and a
 *   reference, or one of each for every data type of a pass that failed
 *   ({@link planeErrorForEach}).
 * - **Discovery's output.** {@link outcomesForThePlane} keeps a failed data
 *   type's category and reference, and drops its error text.
 *
 * The text itself is not lost. It is written to the container's output on a
 * line with the same reference, and it stays in the application's own records
 * where it always was: a pass's run log and status, discovery's own row, a
 * verification run, an apply receipt, a cutover's ledger. The erasure reaches
 * those. `app_event` holds the reference and the category for the operator's
 * log page (0129 T1), and no text: it has no column for any.
 *
 * Except a fault of our own on a row a person reads back: a verification run
 * and an apply receipt keep our sentence and its reference instead
 * ({@link whatTheRowKeeps}, workplan 0182 T6), and the text is on the
 * container's output under that reference alone.
 */

import { PassAbortError, failureSideOf, networkIfAway } from '@openmig/core';
import {
  classifyFailure,
  faultOnOurSide,
  isCredentialRefusal,
  isOurApplicationRefused,
  isOurDatabaseFailing,
  log,
  newReference,
  recordAppEvent,
  statedFailureCategoryOf,
  type FailureCategory,
} from '@openmig/shared';

/** Which task failed, and for whom. */
export interface RunWhere {
  /** The task's id, as `schemaTask` registers it. */
  readonly task: string;
  readonly tenantId?: string;
  readonly mappingId?: string;
}

/**
 * A failure the caller has already logged with its full text and recorded as
 * an event: the pass's own catch does both for a data type (0129 T1), so the
 * error only has to carry the same reference.
 */
export interface AlreadyRecorded {
  /** What was being done, from code: `email sync`, never a sentence. */
  readonly doing: string;
  readonly reference: string;
  readonly category: FailureCategory;
}

/**
 * One data type's failure in a pass, as the pass's own catch recorded it: what
 * it threw, kept for its class (whether the run may be retried), and what was
 * said of it.
 */
export interface RecordedFailure {
  readonly error: unknown;
  readonly recorded: AlreadyRecorded;
}

/** The errors this module made, so a second pass through it changes nothing. */
const made = new WeakSet<object>();

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error) ?? String(error);
  } catch {
    return '';
  }
}

/**
 * A run's verdict: the error a task throws to fail its run once, never
 * retried. The worker settles a run by the error's name
 * (`NOT_RETRIED_ERROR_NAMES` in `@openmig/scheduler/pg-boss`), so the name is
 * the pg-boss runner's own, `RunNotRetried`. Declared here, not imported from
 * the runner, so a job's process loads no pg-boss to say it.
 */
export class RunNotRetried extends Error {
  override name = 'RunNotRetried';
}

/** A task's own verdict: an error it threw on purpose to fail its run once. */
const isVerdict = (error: unknown): boolean => error instanceof Error && error.name === 'RunNotRetried';

/**
 * The error a task fails with, given the one it threw: the same verdict for
 * the runner, and none of the words.
 *
 * **A DELIBERATE STOP IS NOT RETRIED.** `PassAbortError` is the pass saying "25
 * items failed in a row, the world is broken, stop". Rethrown as an ordinary
 * error it went through the runner's default retry (three attempts, 5s/10s/20s
 * apart), so ONE tick produced three failed runs inside a minute against a
 * target that had already said no (live, 2026-09-11: four failed passes inside
 * 13:01, and the only way to halt them was `docker stop` on the worker).
 * {@link RunNotRetried} fails the run ONCE, and the sync tick's failing-backoff
 * ladder spaces the next attempts out. A task's own `RunNotRetried`, a verdict
 * such as a refused cutover, stays one too. So is a pass that found no room in
 * the new account for anything it had to write, however little that was
 * (2026-12-30): ten seconds make no room, and each try is one of the five an
 * item has before it waits for somebody to decide.
 *
 * **Everything else is still retried**, and that half matters as much: a thrown
 * pool error, an OOM, a provider 500 are all worth another go, and a blanket
 * abort here would turn one bad minute into a migration that never resumes on
 * its own. The decision is the CLASS, never the words. For the data types of a
 * pass, and for those alone, three recorded categories decide it too
 * ({@link NOT_ASKED_AGAIN_AT_ONCE}).
 *
 * **What it says:** what was being done, the category and the reference, for
 * example `email sync failed (target_refused). Reference 1a2b3c4d.` Nothing a
 * tester or a provider wrote. Unless the caller has {@link AlreadyRecorded} it,
 * the full text goes to the container's output under the same reference, and
 * the operator's log page gets a `task.<id>.failed` event.
 *
 * Never rejects, and the event is written before it resolves: a run that
 * throws may be the process's last act. Returns an error it made itself
 * unchanged.
 *
 * `failedBefore` are the data types of a pass that failed before `error` ended
 * it (workplan 0143 T5, 2026-11-19). A failed data type no longer ends the
 * pass, so something else may end it after one has failed, a read between two
 * data types for instance. They are named first, as {@link planeErrorForEach}
 * names them, so the plane's error still names every data type that failed.
 */
export async function planeErrorFor(
  error: unknown,
  where: RunWhere,
  recorded?: AlreadyRecorded,
  failedBefore: readonly RecordedFailure[] = [],
): Promise<Error> {
  if (typeof error === 'object' && error !== null && made.has(error)) return error as Error;

  const said = recorded ?? (await recordTaskFailure(error, where));
  return planeErrorOf([...failedBefore.map(sentenceOfADataType), sentenceOf({ error, recorded: said })]);
}

/**
 * A task's failure said where the operator reads it, under one new reference:
 * its full text on the container's output, and a `task.<id>.failed` event on
 * the operator's log page (0129 T1), with the category and no text: a fault
 * of ours ({@link isAFaultOfOurs}) as `fault_on_our_side`. What
 * {@link planeErrorFor} records for a failure no caller recorded; its own, for
 * a run that tells a person the reference itself ({@link whatTheRowKeeps}),
 * and then fails with it, so the plane's error carries the same one.
 *
 * Never rejects, and the event is written before it resolves.
 */
export async function recordTaskFailure(error: unknown, where: RunWhere): Promise<AlreadyRecorded> {
  const verdict = isVerdict(error);
  // A fault of ours is filed as one (workplan 0182 T10), told by what threw
  // it: by its words, our database refusing our own role read `auth_expired`.
  // And an account's server that was away as the network's (0030 T2).
  const stated = isAFaultOfOurs(error) ? 'fault_on_our_side' : (statedFailureCategoryOf(error) ?? networkIfAway(error));
  const category = classifyFailure(messageOf(error), failureSideOf(error), stated);
  const said: AlreadyRecorded = { doing: where.task, reference: newReference(), category };
  // A task's own verdict is an answer; everything else went wrong.
  const level = verdict ? 'warn' : 'error';
  // The words, where the operator can read them and the plane cannot keep
  // them: the container's output. With the error itself, for its stack.
  log[level](`[${where.task}] failed [ref ${said.reference}]:`, error);
  await recordAppEvent({
    level,
    event: `task.${where.task}.failed`,
    reference: said.reference,
    ...(where.tenantId !== undefined ? { tenantId: where.tenantId } : {}),
    ...(where.mappingId !== undefined ? { mappingId: where.mappingId } : {}),
    category: said.category,
  });
  return said;
}

/**
 * Node's codes for a value it would not take that somebody may have typed: an
 * address that is not a URL, a character a header cannot carry, a port that is
 * not one. A TLS setting or certificate it would not take is `ERR_TLS_*`.
 */
const A_VALUE_SOMEBODY_TYPED: ReadonlySet<string> = new Set([
  'ERR_INVALID_URL',
  'ERR_INVALID_CHAR',
  'ERR_SOCKET_BAD_PORT',
]);

/**
 * An error in our own code, by the language's own classes: a `TypeError`, a
 * `ReferenceError` or a `RangeError`.
 *
 * - **Ours with no code**, the language's own (`Cannot read properties of
 *   undefined`) and undici's refusals of what our code handed fetch (a URL
 *   that carries credentials, a header value it will not send): what our code
 *   hands on is ours to have checked.
 * - **Ours with a code of Node's for an argument our code passed**:
 *   `ERR_INVALID_ARG_TYPE`, `ERR_INVALID_ARG_VALUE` and the rest.
 * - **Not one with a cause**: fetch says a network that did not reach as a
 *   `TypeError`, `fetch failed`, with the socket's error as its cause.
 * - **Not one whose code says Node would not take a value somebody may have
 *   typed** ({@link A_VALUE_SOMEBODY_TYPED}, `ERR_TLS_*`): said as before, for
 *   the person to correct.
 */
function isAnErrorInOurCode(error: unknown): boolean {
  if (!(error instanceof TypeError || error instanceof ReferenceError || error instanceof RangeError)) return false;
  if (error.cause !== undefined) return false;
  const code: unknown = (error as { code?: unknown }).code;
  return typeof code !== 'string' || !(A_VALUE_SOMEBODY_TYPED.has(code) || code.startsWith('ERR_TLS_'));
}

/**
 * Whether a run's failure is a fault of our own, told by what threw it and
 * never by its words (workplan 0182 T6):
 *
 * - **our database** (`isOurDatabaseFailing`, the rule the check's own
 *   measurement asks too, 0182 T9): an error that carries a SQLSTATE and a
 *   severity, here or along its `cause` chain; Drizzle's error for a query of
 *   ours that failed, the query and its parameters in its message, whatever is
 *   under it; or one the tenant scope tagged as our database failing to give a
 *   connection or to take the scope's own statements (`inTenantScope` in
 *   `packages/ledger/src/db.ts`), whose words are a socket's and say nothing
 *   of whose it is;
 * - **our code**: a `TypeError`, `ReferenceError` or `RangeError` of our own
 *   ({@link isAnErrorInOurCode}).
 *
 * - **our own application, refused by a provider** (`token-refusal.ts` in
 *   `@openmig/connectors`, 2026-12-30): the one refusal that states the fault
 *   is ours.
 *
 * Never another refusal, whatever its cause: an error that states its category
 * or its side, which only a refusal does, nor a refusal written for the person
 * (`CredentialRefusalError`: a closed organisation, a sign-in withdrawn).
 * Anything else is not known to be ours, and is said as before.
 */
export function isAFaultOfOurs(error: unknown): boolean {
  const stated = statedFailureCategoryOf(error);
  if (stated !== undefined) return stated === 'fault_on_our_side';
  if (failureSideOf(error) !== undefined) return false;
  if (isCredentialRefusal(error)) return false;
  return isOurDatabaseFailing(error) || isAnErrorInOurCode(error);
}

/**
 * WHAT A FAILED RUN KEEPS ON THE ROW A PERSON READS BACK (workplan 0182 T6,
 * the owner's D5 (a); 0006 §Y left it for alpha.28).
 *
 * Two runs land their failure on a row the API serves: the owner's Finish
 * check on its `verification_run` (`run-verification.ts`, read by the Check
 * page) and a removal on its `apply_receipt` (`apply-one-item.ts`, read by the
 * receipt the page polls). The API says both through its failure rule (0136
 * T3, `failure-answer.ts`), which reads a stored text by the words a refusal
 * is written in, and says the rest as stored. So the row keeps:
 *
 * - **a refusal as before**, for that rule to say: a target's words, one of
 *   ours written for the person (a closed organisation), a network that did
 *   not reach (said without its address), a value somebody typed that Node
 *   would not take;
 * - **a fault of ours** ({@link isAFaultOfOurs}) as the sentence every fault
 *   on our side is said in (`faultOnOurSide`), with a new reference. The error
 *   goes to the container's output and the operator's log page under that
 *   reference ({@link recordTaskFailure}), and the caller fails its run with
 *   `planeErrorFor(error, where, recorded)`, so one reference finds all three.
 *   What a database says names a role, a table, a host or a port, and a failed
 *   query's error is the query and its parameters: none of it is the person's
 *   to read, and the rule would have said it as stored.
 *
 * `doing` is what the run was doing, as the sentence says it: `'running the
 * scan'`.
 */
export async function whatTheRowKeeps(
  error: unknown,
  where: RunWhere,
  doing: string,
): Promise<{ readonly text: string; readonly recorded?: AlreadyRecorded }> {
  if (!isAFaultOfOurs(error)) return { text: error instanceof Error ? error.message : String(error) };
  const recorded = await recordTaskFailure(error, where);
  return { text: faultOnOurSide(doing, recorded.reference), recorded };
}

/**
 * The error a pass fails with when one or more of its data types failed
 * (workplan 0143 T5, 2026-11-19). The pass no longer ends at the first one: the
 * data types after it still have their turn, and the pass fails once they have
 * had it, as hard rule 9 asks.
 *
 * **Each failure is said as {@link planeErrorFor} says one,** with the reference
 * and the category the pass's own catch recorded for it, in the order the pass
 * took them, and still without the words. One failure reads exactly as it
 * always did; two read `calendar sync failed (target_refused). Reference
 * 1a2b3c4d. email sync failed (source_unreachable). Reference 5e6f7a8b.` Each
 * reference is the one its data type's run event, status row and app event
 * carry, so the operator's log page finds every one of them.
 *
 * **Not retried if any of them may not be.** A retry runs the whole pass again,
 * so a data type that stopped itself after items failed in a row would be run
 * again against a target that had already said no, which is what the first
 * rule of {@link planeErrorFor} exists to stop. So would one whose sign-in was
 * refused, or whose provider asked for less ({@link NOT_ASKED_AGAIN_AT_ONCE}).
 * The others are named all the same, and the sync tick brings the next pass.
 * When every one of them is worth another go, the pass is retried, as a pass
 * with one such failure always was.
 *
 * At least one, by its type: a pass in which nothing failed has no error to fail
 * with.
 */
export function planeErrorForEach(failures: readonly [RecordedFailure, ...RecordedFailure[]]): Error {
  return planeErrorOf(failures.map(sentenceOfADataType));
}

/**
 * THE ANSWERS A PASS DOES NOT ASK FOR AGAIN AT ONCE (2026-12-23): a sign-in the
 * provider refused, a provider that asked us to slow down, and a daily ceiling
 * that is spent.
 *
 * Each says no to the asking itself, and five or ten seconds change none of
 * them. A pass that ended on one was still run again after five seconds and
 * after ten, so every pass on a dead connection was three refused sign-ins in a
 * row, at a provider that may lock an account for that, and a provider that had
 * asked for less was asked twice more. It now fails once and the sync tick
 * brings the next pass, at the migration's own pace or slower
 * (`failing-backoff.ts`).
 *
 * Read from the category the pass recorded, so from a provider's words where
 * the throw site stated none. What a wrong reading costs is bounded: no quick
 * second try, and the next pass at the next tick that is due.
 *
 * And a provider that refused our own application (`isOurApplicationRefused`,
 * 2026-12-30), told by its error: its category, a fault of ours, is asked again
 * at once as a rule, since our database may answer five seconds later. A
 * provider that does not accept our client secret will not.
 *
 * Only a pass's data types. A check, a discovery or a removal somebody asked
 * for has no tick behind it to bring the next one.
 */
const NOT_ASKED_AGAIN_AT_ONCE: ReadonlySet<FailureCategory> = new Set(['auth_expired', 'rate_limited', 'quota_exceeded']);

/** What the plane hears of one failure: whether it fails its run once, and its sentence. */
interface SaidOfAFailure {
  readonly failsOnce: boolean;
  readonly sentence: string;
}

/** One data type of a pass: as {@link sentenceOf} says it, and once only on {@link NOT_ASKED_AGAIN_AT_ONCE} too. */
function sentenceOfADataType(failure: RecordedFailure): SaidOfAFailure {
  const said = sentenceOf(failure);
  const saysNoToTheAsking =
    NOT_ASKED_AGAIN_AT_ONCE.has(failure.recorded.category) || isOurApplicationRefused(failure.error);
  return { ...said, failsOnce: said.failsOnce || saysNoToTheAsking };
}

/** One failure, as the plane hears it. */
function sentenceOf({ error, recorded }: RecordedFailure): SaidOfAFailure {
  const stopped = error instanceof PassAbortError;
  const failsOnce = stopped || isVerdict(error);
  const what = stopped
    ? recorded.category === 'target_full'
      ? 'found no room in the new account'
      : 'stopped itself after items failed in a row'
    : failsOnce
      ? 'ended, and is not retried'
      : 'failed';
  return { failsOnce, sentence: `${recorded.doing} ${what} (${recorded.category}). Reference ${recorded.reference}.` };
}

/** The plane's error for what is said of each failure, in their order: see {@link planeErrorForEach}. */
function planeErrorOf(said: readonly SaidOfAFailure[]): Error {
  const sentence = said.map((s) => s.sentence).join(' ');
  const planeError = said.some((s) => s.failsOnce) ? new RunNotRetried(sentence) : new Error(sentence);
  made.add(planeError);
  return planeError;
}

/** The ids a task's payload carries, when it carries them. */
function whereFrom(task: string, payload: unknown): RunWhere {
  const p = (typeof payload === 'object' && payload !== null ? payload : {}) as Record<string, unknown>;
  return {
    task,
    ...(typeof p.tenantId === 'string' ? { tenantId: p.tenantId } : {}),
    ...(typeof p.mappingId === 'string' ? { mappingId: p.mappingId } : {}),
  };
}

/**
 * How a run hands over what it opened, to be ended once the run is over and,
 * if it failed, once its failure is recorded: `afterwards(() => pools.end())`.
 */
export type Afterwards = (end: () => Promise<void>) => void;

/**
 * A task's `run`, whose every throw leaves through {@link planeErrorFor}.
 *
 * Every task under `src/jobs` is defined with one (the guard
 * `a-run-that-kept-a-testers-words` reads them all), so a task added later
 * cannot let a tester's words out by forgetting. Each task file exports it as
 * its run, which the pg-boss worker serves (workplan 0167 T6) with the
 * context `run-context.ts` describes.
 *
 * **WHAT A RUN OPENED IS ENDED AFTER ITS FAILURE IS RECORDED.** The run gets a
 * third argument, {@link Afterwards}, and what it hands over there is ended
 * here, last handed first, once the run has returned or its failure is on the
 * operator's log page. That page is on the tenant pool a run opens
 * (`openTaskPools`), and the failure is recorded here, after the run: ended in
 * the run's own `finally`, as run-cutover and run-rollback ended theirs until
 * 0138 T1 step 2's review, the pool was gone by then, and every such failure
 * left a reference that named no event. An end that fails is said on the
 * container's output and changes neither the plane's error nor what the run
 * returned: the run's outcome is what happened, and a run failed for a pool
 * that would not close would be retried, a cutover or a rollback done twice.
 */
export function leavesAReference<P, C, R>(
  task: string,
  run: (payload: P, context: C, afterwards: Afterwards) => Promise<R>,
): (payload: P, context: C) => Promise<R> {
  return async (payload, context) => {
    const ends: Array<() => Promise<void>> = [];
    try {
      return await run(payload, context, (end) => {
        ends.push(end);
      });
    } catch (error) {
      throw await planeErrorFor(error, whereFrom(task, payload));
    } finally {
      for (const end of ends.reverse()) {
        try {
          await end();
        } catch (error) {
          log.error(`[${task}] could not end what the run opened:`, error);
        }
      }
    }
  };
}

/** One data type's count, as discovery hands it back. */
export interface CountedOutcome {
  readonly domain: string;
  readonly ok: boolean;
  readonly error?: string;
  readonly errorWithoutNames?: string;
}

/** The same, as the plane keeps it: a failure's category and reference, and no text. */
export type OutcomeForThePlane =
  | { readonly domain: string; readonly ok: true }
  | { readonly domain: string; readonly ok: false; readonly category: FailureCategory; readonly reference: string };

/**
 * Discovery's output, without the error text of a data type it could not count.
 *
 * The text is already in discovery's own row, where the wizard reads it
 * (`recordDiscoveryError`). Here it goes to the container's output under a new
 * reference, and the operator's log page gets `discovery.<domain>.failed`.
 * Nothing reads a run's output back: the wizard polls the row.
 */
export async function outcomesForThePlane(
  outcomes: readonly CountedOutcome[],
  where: RunWhere,
): Promise<OutcomeForThePlane[]> {
  const kept: OutcomeForThePlane[] = [];
  for (const outcome of outcomes) {
    if (outcome.ok) {
      kept.push({ domain: outcome.domain, ok: true });
      continue;
    }
    const reference = newReference();
    // Discovery only reads the source.
    const category = classifyFailure(outcome.error ?? '', 'source');
    log.warn(`[${where.task}] ${outcome.domain} could not be counted [ref ${reference}]:`, outcome.errorWithoutNames);
    await recordAppEvent({
      level: 'error',
      event: `discovery.${outcome.domain}.failed`,
      reference,
      ...(where.tenantId !== undefined ? { tenantId: where.tenantId } : {}),
      ...(where.mappingId !== undefined ? { mappingId: where.mappingId } : {}),
      category,
    });
    kept.push({ domain: outcome.domain, ok: false, category, reference });
  }
  return kept;
}
