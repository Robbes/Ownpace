// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The one way this API enqueues a task, and the platform hold, a closed
 * organisation and a held one at every door (workplan 0132 T6 (b); 0131 §6 R7
 * step 4; 0085 T2; 0143 T2d).
 *
 * An operator hold (managed migration 0023, `routes/platform-pause.ts`) is a
 * drain: start nothing new, wait until the tick's log says no pass is still
 * in flight, deploy, lift the hold. The sync tick read it. The eight places
 * here that enqueue on a person's request did not: *Sync now*, a cutover's
 * preparation, a discovery count, the first pass on *Start*, a verification,
 * a deletion or a relocation followed through, and a confirmation pass. So a
 * tester who pressed *Sync now* during a deploy started a pass after the
 * operator had watched the in-flight count reach 0, on tasks about to be
 * replaced.
 *
 * Every enqueue now goes through `enqueueUnlessHeld`. It reads the open hold.
 * While one is open it answers 409 `platform_held` with the hold's sentence
 * as `message` and when it began as `since`, and hands back nothing, and the
 * door returns having written and enqueued nothing.
 * Otherwise it hands back the enqueue, which holds the only pg-boss enqueue
 * in `apps/api/src` (0167 T6; the runner `job-runner.ts` reads).
 * `a-hold-that-holds-every-door.unit.test.ts` sweeps the source for any other.
 *
 * *Sync now*'s gates live in `routes/migrations/sync-now.ts` (`pressSyncNow`),
 * which the route and the machine's press for live's pass check
 * (`scripts/live-pass.ts`, workplan 0132 T9) both call, and a stored rotation
 * too, for the migrations failing on the connection it repaired
 * (`routes/connections.ts`), and a stored grant, for the running migrations it
 * reaches (`routes/migrations/start-when-granted.ts`). Held, each of those
 * presses is refused here.
 *
 * ## Asked before the first write
 *
 * Four doors write before they enqueue. *Start* activates the migration, a
 * verification opens its row, and each apply records a receipt and who
 * ordered it. A refusal after those writes would leave an active migration
 * with no first pass, a row saying `running` with nothing behind it, or a
 * removal recorded as ordered that never was. So those doors ask before their
 * first write, and use the enqueue they are handed afterwards. Every door asks
 * after its own refusals (a migration not found, a grant withdrawn, a gate the
 * ledger shuts), because those still stand once the hold is lifted.
 *
 * ## Joins
 *
 * A press the route itself joins to work already under way enqueues nothing
 * and is not asked: *Start* on a migration already active, a verification
 * already running, an apply whose receipt is still queued, a confirmation
 * already running. A confirmation with no run row yet is joined by the enqueue
 * itself (`joinUnsettled`, 2026-12-23), which a hold refuses as it does any
 * other. Discovery is different. Its join is the runner's alone (the
 * idempotency key in `discoveryTriggerOptions`), decided inside the enqueue,
 * so the door asks first, and while a hold is open a discovery press is
 * refused even when it would only have joined a count begun in the last
 * `DISCOVERY_JOIN_WINDOW`. That count still lands. The confirm screen that
 * starts it shows the refusal's sentence under whatever rows arrive, and
 * counts again once it reads the hold lifted (`ConfirmMigration.tsx`).
 *
 * ## The sentence
 *
 * The operator's own words, verbatim (ADR-0024's prose boundary). During the
 * alpha the operator writes them in Dutch when starting the hold (0132 D6, T6
 * step 2). When they typed none, the door says `HELD_DEFAULT`, which is ours
 * and so in both languages (2026-12-23). The banner above every screen has its
 * own default in the reader's language (`pause.hold.default` in the web app).
 *
 * ## A hold on one organisation (0143 T2d)
 *
 * An operator can hold one organisation while every other goes on (managed
 * migration 0075, `organisation-hold.ts` in `@openmig/managed`). It is read
 * here in the same transaction, and answered in the same shape: 409
 * `organisation_held`, with the operator's words as `message`, or
 * `ORGANISATION_HELD_DEFAULT` when they typed none, and when it began as
 * `since`. A code of its own, because the two are lifted apart: a screen that
 * waits for the platform's hold to end would wait for the wrong one.
 *
 * It comes before the platform's hold and after the close, by the same rule:
 * what outlasts the other is said first. A deploy's hold is over within the
 * hour, and a person told to try again when *that* one ends would meet this
 * one.
 *
 * ## A closed organisation (0085 T2)
 *
 * Closing an organisation stops everything that would start a pass, and these
 * eight doors all would. So the close is read here too, in the same
 * transaction as the hold and before it: 409 `account_closed`, with the
 * sentence that names the close and the day the data is removed
 * (`closed-organisation.ts`), and nothing enqueued or written. The close
 * comes first because it outlasts a hold: once the hold is lifted, the
 * organisation is still closed. A reopen sets it open again, and the next
 * press goes through.
 *
 * ## A read that fails is not "no hold"
 *
 * Hard rule 9. The error goes to the door's own catch, which answers 500. A
 * hold or a close that could not be read must not start the pass it would
 * have stopped.
 *
 * ## A start nobody pressed
 *
 * Two starts have nobody to answer, and `enqueueIfFree` asks the same
 * questions for them and says which stopped it instead of answering 409.
 *
 * A migration that starts by itself when its person's grant lands
 * (`start-when-granted.ts`; ADR-0035's amendment, the owner's answer of
 * 2026-10-03). A closed organisation's migration then stays as it was. Under a
 * hold, the platform's or its organisation's own, it becomes active and nothing
 * is enqueued, so the tick starts it once the hold is lifted (2026-12-23).
 *
 * And the count after *Copy everything* (`copy-everything.ts`, 2026-12-23):
 * the press was answered by the change it made, and stands. Stopped, the
 * migration is not counted again, and its pages say that the total is not
 * known.
 */

import type { Response } from 'express';
import type { Pool } from 'pg';
import type { LedgerDriver } from '@openmig/ledger';
import { readOpenPause, readOrganisationClosure, readOrganisationHold } from '@openmig/managed';
import type { EnqueueOptions } from '@openmig/scheduler/pg-boss';
import { log, messagePair, type Bilingual } from '@openmig/shared';
import { withTenantDb } from './middleware/auth.ts';
import { accountClosedAnswer, refuseAsClosed } from './closed-organisation.ts';
import { jobRunner, pgBossProducer } from './job-runner.ts';
import { faultSentence } from './server-fault.ts';
import type { Answerable } from './types/api.ts';
import { writeRefusal } from './write-refusal.ts';

/** What a door asks of the enqueue besides the task and its payload, by the names the doors were written with (Trigger.dev's, until alpha.18). */
export interface EnqueueAsked {
  readonly tags?: readonly string[];
  /** One running run per value: pg-boss's singleton key. */
  readonly concurrencyKey?: string;
  /** The same key within `idempotencyKeyTTL` hands back the run it started. */
  readonly idempotencyKey?: string;
  /** A duration, as `job-resolution.ts` writes it: `<n>s`, `<n>m`, `<n>h` or `<n>d`. */
  readonly idempotencyKeyTTL?: string;
  /** Hand back a run with this `concurrencyKey` that has not ended, waiting or running, and start none. */
  readonly joinUnsettled?: EnqueueOptions['joinUnsettled'];
}

/**
 * The enqueue, on pg-boss (0167 T6), handed out only while no hold is open.
 * Every door reads the run's `id` and nothing else of what comes back, but for
 * a read-back's, which reads `joined`: whether an earlier run was handed back,
 * by its idempotency key or by the lane it waits or runs in.
 */
export type Enqueue = (
  taskId: string,
  payload: Record<string, unknown>,
  options?: EnqueueAsked,
) => Promise<{ readonly id: string; readonly joined?: boolean }>;

/** What a held door says when the operator typed no sentence. */
export const HELD_DEFAULT: Bilingual = {
  en: 'We have paused copying while we update the platform. Nothing was started. Try again when copying resumes.',
  nl:
    'We hebben het migreren gepauzeerd terwijl we het platform bijwerken. Er is niets gestart. Probeer het ' +
    'opnieuw zodra het migreren verdergaat.',
};

/** What a held organisation's door says when the operator typed no sentence (0143 T2d). */
export const ORGANISATION_HELD_DEFAULT: Bilingual = {
  en: 'We have paused copying for your organisation while we check something. Nothing was started. Try again when copying resumes.',
  nl:
    'We hebben het migreren voor uw organisatie gepauzeerd terwijl we iets nakijken. Er is niets gestart. ' +
    'Probeer het opnieuw zodra het migreren verdergaat.',
};

/** The organisation's close, its own hold and the platform's, read in one transaction, in the order they are said. */
async function whatStopsAStart(tenantId: string, source: Pool | LedgerDriver) {
  return withTenantDb(tenantId, source, async (db) => ({
    closure: await readOrganisationClosure(db, tenantId),
    ownHold: await readOrganisationHold(db, tenantId),
    hold: await readOpenPause(db),
  }));
}

/** What a held door says: the operator's sentence once, as `message` (workplan 0182 T3), or ours; never an empty one. */
const saidOf = (hold: { readonly message?: string }, ours: Bilingual) =>
  hold.message?.trim() ? { message: hold.message } : messagePair(ours);

/**
 * Ask whether the organisation is closed, then whether it is held, then the
 * platform hold; answer 409 and return null when any of them stops the press.
 *
 * Otherwise returns the enqueue. The producer is made when the enqueue is
 * called, not here, so a deployment without `JOBS_DATABASE_URL` still fails
 * where each door already lands that failure on its own row.
 */
export async function enqueueUnlessHeld(
  res: Answerable,
  tenantId: string,
  source: Pool | LedgerDriver,
): Promise<Enqueue | null> {
  const { closure, ownHold, hold } = await whatStopsAStart(tenantId, source);
  if (closure) {
    refuseAsClosed(res, accountClosedAnswer(closure));
    return null;
  }
  if (ownHold) {
    writeRefusal(
      res,
      409,
      { error: 'organisation_held', ...saidOf(ownHold, ORGANISATION_HELD_DEFAULT) },
      { since: ownHold.startedAt },
    );
    return null;
  }
  if (hold) {
    writeRefusal(res, 409, { error: 'platform_held', ...saidOf(hold, HELD_DEFAULT) }, { since: hold.startedAt });
    return null;
  }
  return enqueue;
}

/**
 * `enqueueUnlessHeld` for a start with nobody to answer: the same questions,
 * in the same order. Hands back the enqueue, or says what stopped it: `held`
 * for either hold, because what follows is the same.
 */
export async function enqueueIfFree(
  tenantId: string,
  source: Pool | LedgerDriver,
): Promise<{ readonly enqueue: Enqueue } | { readonly stopped: 'closed' | 'held' }> {
  const { closure, ownHold, hold } = await whatStopsAStart(tenantId, source);
  if (closure) return { stopped: 'closed' };
  if (ownHold ?? hold) return { stopped: 'held' };
  return { enqueue };
}

/**
 * Answer the organisation's own hold as `enqueueUnlessHeld` does, for a door
 * that starts nothing: a saved account's address put right (2026-12-24,
 * `routes/saved-address.ts`), whose migrations then begin again.
 */
export async function refusedAsHeld(res: Answerable, tenantId: string, source: Pool | LedgerDriver): Promise<boolean> {
  const { ownHold } = await whatStopsAStart(tenantId, source);
  if (!ownHold) return false;
  writeRefusal(
    res,
    409,
    { error: 'organisation_held', ...saidOf(ownHold, ORGANISATION_HELD_DEFAULT) },
    { since: ownHold.startedAt },
  );
  return true;
}

/**
 * The one enqueue in this API, handed out only by the two doors above: the
 * producer's. The switch is read first, so an old `.env` that still names
 * Trigger.dev fails the press rather than enqueueing; its sentence is the
 * log's, and the person who pressed is told a fault, as for any failed
 * enqueue (`enqueueFailedSentence`).
 */
const enqueue: Enqueue = async (taskId, payload, options = {}) => {
  jobRunner();
  return enqueueOnPgBoss(taskId, payload, options);
};

/**
 * The enqueue itself, reached only through the enqueue the two doors above hand
 * out; not exported, so no door can enqueue round the hold through it
 * (`a-hold-that-holds-every-door`). A queue the worker has not made (it never
 * started on this schema) fails here, naming the queue and the schema, which is
 * for the log: a door lands a fault with a reference on its row, as for any
 * failed enqueue. A connection that failed is thrown as `QUEUE_UNREACHABLE`,
 * which names no address, and logged as it was: node-postgres names the host
 * and port it could not reach. The five doors that catch a failed enqueue say
 * that sentence as it is, and a fault for anything else
 * (`enqueueFailedSentence`); the three that let it go to `serverFault` say a
 * fault for both. None says an error's text to the person who pressed.
 */
async function enqueueOnPgBoss(
  taskId: string,
  payload: Record<string, unknown>,
  options: EnqueueAsked,
): Promise<{ readonly id: string; readonly joined: boolean }> {
  let enqueued: { runId: string | null; joined: boolean };
  try {
    const producer = await pgBossProducer();
    enqueued = await producer.enqueue(taskId, payload, pgBossOptionsFor(options));
  } catch (err) {
    if (!isUnreachable(err)) throw err;
    log.error(`[jobs] the job queue could not be reached to enqueue "${taskId}":`, err);
    // The cause is for the server's log; the person is told this sentence at most.
    throw new Error(QUEUE_UNREACHABLE, { cause: err });
  }
  // Only a `stately` queue turns a run away without an id, and none of the
  // queues this API enqueues on is one; said, never returned as a run.
  if (enqueued.runId === null) throw new Error(`pg-boss turned the run on "${taskId}" away: one is already waiting.`);
  return { id: enqueued.runId, joined: enqueued.joined };
}

/** What a door says, and stores, when the jobs database could not be reached. */
export const QUEUE_UNREACHABLE = 'The job queue could not be reached, so nothing was enqueued. Try again shortly.';

/**
 * What a door says, and stores, when its enqueue failed (workplan 0006 §Y).
 *
 * Five doors catch a failed enqueue themselves, so that nothing waits on a
 * job nobody queued: a verification and the two applies land the row they
 * opened as failed, a confirmation answers that it did not start, and Start
 * answers that its first pass was not queued. Each used to say the error's
 * own message, in its answer and on its row, and what a queue's driver says
 * names what it could not reach or read: a host, a port, a role, a table (an
 * outside, read-only check, 2026-12-01). Each says this instead.
 *
 * `QUEUE_UNREACHABLE` is ours, written for the person who pressed, and names
 * no address, so it is said as it is. Anything else is a fault on our side,
 * said as every fault is (`faultSentence`), with the reference its log line
 * keeps the error under. A door that keeps a row says the same sentence in
 * its answer and on the row, so the reference read later finds the same line.
 */
export function enqueueFailedSentence(
  res: Response,
  code: string,
  doing: string,
  error: unknown,
  mappingId: string,
): string {
  if (error instanceof Error && error.message === QUEUE_UNREACHABLE) {
    // The cause, with its address, was logged where `enqueueOnPgBoss` caught it.
    log.error(`[api] ${doing} failed (mapping ${mappingId}): ${QUEUE_UNREACHABLE}`);
    return QUEUE_UNREACHABLE;
  }
  return faultSentence(res, code, doing, error, mappingId);
}

/** Socket errors Node gives for a host it could not reach or that dropped the connection. */
const UNREACHABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
]);

/**
 * Whether the enqueue failed on the way to the database rather than in it:
 * a socket error, Postgres's connection-exception class (`08…`), a refused
 * login (`28…`), a server shutting down or not yet up (`57P0…`), or a
 * dropped or timed-out connection. Read
 * through `cause` and an `AggregateError`'s errors, which is how Node reports
 * a name that resolved to several addresses.
 */
export function isUnreachable(err: unknown, depth = 0): boolean {
  if (depth > 5 || err === null || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown; cause?: unknown; errors?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  if (UNREACHABLE_CODES.has(code) || /^(08|28|57P0)/.test(code)) return true;
  const message = typeof e.message === 'string' ? e.message : '';
  if (/Connection terminated|timeout expired when connecting|^connect E[A-Z]+ /.test(message)) return true;
  if (Array.isArray(e.errors) && e.errors.some((x) => isUnreachable(x, depth + 1))) return true;
  return isUnreachable(e.cause, depth + 1);
}

/** Trigger.dev's options in the runner's words: the singleton key, the idempotency key and its seconds, the tags. */
export function pgBossOptionsFor(options: EnqueueAsked): EnqueueOptions {
  if (options.idempotencyKey !== undefined && options.idempotencyKeyTTL === undefined) {
    throw new Error('An idempotency key was asked for without how long it holds (idempotencyKeyTTL).');
  }
  return {
    ...(options.concurrencyKey !== undefined ? { serializeBy: options.concurrencyKey } : {}),
    ...(options.idempotencyKey !== undefined
      ? { idempotency: { key: options.idempotencyKey, ttlSeconds: durationSeconds(options.idempotencyKeyTTL!) } }
      : {}),
    ...(options.joinUnsettled ? { joinUnsettled: options.joinUnsettled } : {}),
    ...(options.tags ? { tags: [...options.tags] } : {}),
  };
}

const UNIT_SECONDS: Readonly<Record<string, number>> = { s: 1, m: 60, h: 3_600, d: 86_400 };

/** `'15m'` → 900: the duration forms Trigger.dev's `idempotencyKeyTTL` takes. Throws on any other. */
export function durationSeconds(duration: string): number {
  const m = /^(\d+)([smhd])$/.exec(duration);
  if (!m) throw new Error(`"${duration}" is not a duration this API can read (a number and s, m, h or d).`);
  return Number(m[1]) * UNIT_SECONDS[m[2]!]!;
}
