// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * `GET /ready` — the one health answer that can be NO (workplan 0094 T1).
 *
 * ## Why this exists next to `/health`
 *
 * `/health` returns `{ status: 'ok' }` from a literal. It never touches the
 * database, the identity provider, or anything else, so it answers exactly one
 * question — *is this process running* — and answers it correctly. Compose
 * healthchecks and the smoke script depend on that, and it stays.
 *
 * What it cannot do is tell a status page anything. A page probing `/health`
 * reports green while Postgres is unreachable and every request is 500ing,
 * which is worse than having no page: it is a green light somebody trusts.
 *
 * ## What it checks, and what it deliberately does not
 *
 * Only things whose failure means CUSTOMERS CANNOT BE SERVED:
 *
 *  - **the database** — nothing works without it, so this is the one that
 *    turns the whole answer to `down`;
 *  - **sign-in** — the issuer's discovery document, the same one `auth.ts`
 *    reads `jwks_uri` from. Its being unreachable does not stop existing
 *    sessions, so it is `degraded`, not `down`. That distinction is the
 *    difference between orange and red on the page.
 *
 * Not the worker, not the job queues, not the demo backends. A sync that is behind
 * is a real thing to know and NOT a reason to tell the world the service is
 * down; it belongs on a queue-depth metric, not here.
 *
 * ## It says up or down and NOTHING else
 *
 * This is publicly reachable — the web image proxies `/api/*`, and a status
 * page has to be able to read it without a credential. So a check reports
 * `up`, `down` or `off` and the reason goes to the LOG, where an operator can
 * see it and a stranger cannot. A readiness endpoint that echoes
 * `getaddrinfo ENOTFOUND db.internal` has published an internal hostname to
 * everybody who asks.
 *
 * ## One check for everybody who asks in the same second
 *
 * It is public, and the request limit passes it, so that a status page is
 * never told to come back later (`api-rate-limit.ts`). Each answer used to run
 * its own checks: a query, and a request to the identity provider. So whoever
 * asked a thousand times a second had this API ask both a thousand times a
 * second, with no credential and no limit. `keptForAMoment` runs the checks
 * once for everybody who asks while they run and in the second after.
 */

import { Router } from 'express';
import { idsThatAreNoUuid } from '../an-id-that-is-no-uuid.ts';
import type { Request, Response } from 'express';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { log, withoutTrailing } from '@openmig/shared';
import { readTickBeat } from '@openmig/managed';
import { getDbPool } from '../middleware/auth.ts';
import { jobRunner, type JobRunnerName } from '../job-runner.ts';

const router = idsThatAreNoUuid(Router());

/** One component's answer. `off` means "not configured here", not "broken". */
export type CheckState = 'up' | 'down' | 'off';

export interface Readiness {
  /** `down` when nothing can be served; `degraded` when something is off. */
  readonly status: 'ok' | 'degraded' | 'down';
  readonly database: CheckState;
  readonly signIn: CheckState;
}

/**
 * Roll the components up into one word.
 *
 * The database is the only check that can make it `down`, because it is the
 * only one whose absence means no request can be served at all. Everything else
 * degrades: the product keeps working for the people already inside it, and
 * saying "down" when that is true would cry wolf at exactly the service whose
 * value proposition is that somebody is looking after their mail.
 */
export function rollUp(checks: Omit<Readiness, 'status'>): Readiness['status'] {
  if (checks.database === 'down') return 'down';
  if (Object.values(checks).includes('down')) return 'degraded';
  return 'ok';
}

/** How long an answer is given again after it came: a second. The status page asks once a minute. */
export const READY_ANSWER_KEPT_MS = 1_000;

/** An answer that is asked for once, however many read it in the same moment. */
export interface KeptAnswer<T> {
  /** The answer of the check that is running or that ended under a second ago, or of a new one. */
  read(): Promise<T>;
  /** The next reader asks again. */
  forget(): void;
}

/**
 * AT MOST ONE CHECK AT A TIME, AND AT MOST ONE A SECOND.
 *
 * Whoever reads while a check runs waits for that one, however long it
 * takes: a second caller never starts a second check beside it. Its answer is
 * then given for `READY_ANSWER_KEPT_MS`, counted from when it CAME, not from
 * when it was asked for, so a check that took five seconds is not thrown away
 * the moment it lands. A check that threw has no answer to keep, and the next
 * reader asks again. So does the first reader after the machine's clock was
 * set back: an answer from "later" is never kept until the clock catches up.
 */
export function keptForAMoment<T>(check: () => Promise<T>, now: () => number = () => Date.now()): KeptAnswer<T> {
  interface Kept {
    readonly answer: Promise<T>;
    cameAt: number | null;
  }
  let kept: Kept | null = null;
  const stillGiven = (k: Kept): boolean => {
    if (k.cameAt === null) return true;
    const age = now() - k.cameAt;
    return age >= 0 && age < READY_ANSWER_KEPT_MS;
  };
  return {
    read() {
      if (kept !== null && stillGiven(kept)) return kept.answer;
      const mine: Kept = { answer: check(), cameAt: null };
      kept = mine;
      mine.answer.then(
        () => {
          mine.cameAt = now();
        },
        () => {
          if (kept === mine) kept = null;
        },
      );
      return mine.answer;
    },
    forget() {
      kept = null;
    },
  };
}

/** The pool is built once: a readiness probe that opens a pool per request is
 *  a load test pointed at the thing it is meant to be reassuring you about. */
let _pool: Pool | null = null;
function pool(): Pool {
  if (!_pool) _pool = getDbPool();
  return _pool;
}

/**
 * TEST SEAM ONLY. Point readiness at a different pool, or `null` to rebuild
 * from the environment.
 *
 * It exists because the case worth proving is the one where the database is
 * UNREACHABLE, and there is no other way to arrange that against a live
 * Postgres without taking it away from every other test sharing it.
 *
 * An answer about the pool before is forgotten with it.
 */
export function __setPoolForTests(replacement: Pool | null): void {
  _pool = replacement;
  answer.forget();
  schedulerAnswer.forget();
}

async function checkDatabase(): Promise<CheckState> {
  try {
    // Through the same pool the request path uses — including PgBouncer when
    // one is in front — so this proves the route customers take, not a
    // different one that happens to work.
    await pool().query('SELECT 1');
    return 'up';
  } catch (error) {
    log.error('[ready] database unreachable:', error);
    return 'down';
  }
}

/**
 * WHERE THIS ASKS, AND WHY IT IS NOT ALWAYS THE ISSUER.
 *
 * `middleware/auth.ts` resolves the key source as
 * `JWT_JWKS_URI || discoverJwksUri(JWT_ISSUER)` — the environment variable
 * short-circuits discovery entirely. That escape hatch exists for a real
 * topology: on a stack where something fronts the provider, the issuer ORIGIN
 * is a public name that this container cannot reach as-is, because compose
 * gives the provider a network alias of exactly that name and it resolves to
 * the container rather than to the ingress.
 *
 * A readiness check that ignored `JWT_JWKS_URI` therefore probed an address
 * NOTHING uses, and reported `signIn: down` on a stack whose sign-in works —
 * a red light for a service that is fine, which costs exactly as much trust as
 * a green one for a service that is not.
 *
 * So it asks in the same order the verifier asks, and the status belongs to the
 * thing that actually happens on every request.
 */
export function signInProbeUrl(issuer: string): string {
  const configured = process.env.JWT_JWKS_URI?.trim();
  if (configured) return configured;
  return `${withoutTrailing(issuer, '/')}/.well-known/openid-configuration`;
}

async function checkSignIn(): Promise<CheckState> {
  const issuer = process.env.JWT_ISSUER;
  // No issuer configured is not a failure: the self-host edition has none, and
  // a managed deployment that has not run the identity setup yet is in a
  // documented state, not a broken one.
  if (!issuer) return 'off';

  const url = signInProbeUrl(issuer);
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
    if (!response.ok) {
      // The URL goes to the log, not to the body: a readiness endpoint a status
      // page reads without a credential must not publish internal hostnames.
      log.error(`[ready] the issuer's key source answered ${response.status} at ${url}`);
      return 'down';
    }
    return 'up';
  } catch (error) {
    log.error(`[ready] the issuer's key source at ${url} is unreachable:`, error);
    return 'down';
  }
}

/**
 * Both checks at once, not one after the other: a probe that takes the sum of
 * every timeout is a probe that times out itself and reports a red that is its
 * own fault.
 */
export async function readiness(): Promise<Readiness> {
  const [database, signIn] = await Promise.all([checkDatabase(), checkSignIn()]);
  const checks = { database, signIn };
  return { status: rollUp(checks), ...checks };
}

/** The scheduler's answer: one field (workplan 0142 T2). */
export interface SchedulerReadiness {
  readonly scheduler: CheckState;
}

/**
 * DID THE SYNC TICK RUN LATELY (workplan 0142 T2)?
 *
 * A sibling of `/api/ready`, not a field of it. `/api/ready` answers whether
 * this service can serve a customer, and a tick that stopped does not stop
 * that: it stops every migration from moving, and nothing else said so. The
 * same rule holds here: `up`, `down` or `off`, and the reason goes to the log.
 *
 * `up` when the tick's beat is under five minutes old (`readTickBeat`); `down`
 * when it is older, missing, or cannot be read. `off` is "not configured
 * here": a deployment whose runner is not configured runs no tick, and its
 * beat would never come: pg-boss without `JOBS_DATABASE_URL` (0167 T6). The
 * tick writes the shared beat, `managed-sync-tick`, which the status page's
 * row reads. A switch set to a value it may not hold, `trigger` among them
 * since alpha.18 (0167 T9), is `down`, said in the log.
 */
export async function schedulerReadiness(now: Date = new Date()): Promise<SchedulerReadiness> {
  let runner: JobRunnerName;
  try {
    runner = jobRunner();
  } catch (error) {
    log.error('[ready] the job runner is not one this API knows:', error);
    return { scheduler: 'down' };
  }
  if (runner !== 'pg-boss' || !process.env.JOBS_DATABASE_URL?.trim()) return { scheduler: 'off' };
  try {
    return { scheduler: await readTickBeat(drizzle(pool()), now) };
  } catch (error) {
    log.error("[ready] the sync tick's beat could not be read:", error);
    return { scheduler: 'down' };
  }
}

/** What the two public addresses answer from: one check for everybody who asks in the same second. */
const answer = keptForAMoment(() => readiness());
const schedulerAnswer = keptForAMoment(() => schedulerReadiness());

const handler = async (_req: Request, res: Response): Promise<void> => {
  const body = await answer.read();
  // 503 only when nothing can be served. `degraded` is a 200 on purpose: the
  // API IS serving, and a load balancer that pulled it out of rotation for a
  // sign-in outage would turn a partial problem into a total one.
  res.status(body.status === 'down' ? 503 : 200).json(body);
};

router.get('/', handler);

const schedulerHandler = async (_req: Request, res: Response): Promise<void> => {
  // A 200 whatever it says: the API is serving, and the page reads the body.
  res.json(await schedulerAnswer.read());
};

router.get('/scheduler', schedulerHandler);

export default router;
export { handler as readyHandler };
