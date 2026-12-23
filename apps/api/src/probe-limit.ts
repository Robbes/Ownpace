// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LIMIT ON TESTS, PER MEMBER (workplan 0136 T3).
 *
 * Five doors connect to an address somebody typed (0136 §1): the Test door,
 * the add, test and rotate doors of `/api/connections`, and the permission
 * report. Each is behind `authenticate` and nothing else, so any member of any
 * organisation could call them as fast as a script can, and every call is a
 * connection from inside our network to an address of their choosing. The
 * answer no longer reads the remote aloud (`probe-answer.ts`), but a status, a
 * category and how long it took still tell a scanner something.
 *
 * So one refusing limit, shared by the five doors, per member. A person
 * pressing Test by hand never meets it; a script trying names and ports does.
 * It is `createKnockLimiter`, the limiter the problem report uses, with that
 * limiter's caveat: the counters live in this process, so with several API
 * replicas the limit is that many times this. The managed API runs one.
 *
 * A door counts a request only when it is about to connect: a request refused
 * for its shape, or for an archive on this machine, has connected to nothing.
 *
 * AND FOUR AT ONCE (2026-12-23). A Test holds what the server sent in this
 * process's memory while it reads it (`what-an-answer-may-take.ts` says how
 * much), so sixty in one minute are sixty answers held together. One is under
 * way until its door has answered, also when the browser that asked has gone.
 */

import type { Response } from 'express';
import { PROBE_DEADLINE_MS } from '@openmig/orchestration/probe-connection';
import { createKnockLimiter, type KnockLimitConfig, type KnockLimiter } from './knock-limit.ts';
import { writeRefusal } from './write-refusal.ts';

/** Sixty tests an hour, per member, across the five doors. */
export const PROBE_TEST_LIMIT: KnockLimitConfig = { windowMs: 60 * 60 * 1000, max: 60 };

/** Tests one member may have under way at once, across the five doors. */
export const TESTS_AT_ONCE = 4;

let limiter: KnockLimiter = createKnockLimiter(PROBE_TEST_LIMIT);
const underWay = new Map<string, number>();

/** A fresh window, for tests: their cases must not share one. */
export function resetProbeTestLimit(config: KnockLimitConfig = PROBE_TEST_LIMIT): void {
  limiter = createKnockLimiter(config);
  underWay.clear();
}

/** How often a Test whose browser has gone is looked at, and how long at most. */
const LOOK_EVERY_MS = 500;
const NO_LONGER_THAN_MS = 10 * 60 * 1000;

/** Count a Test as under way until its door has answered. */
function underWayUntilAnswered(key: string, res: Response): void {
  underWay.set(key, (underWay.get(key) ?? 0) + 1);
  const over = (): void => {
    const others = (underWay.get(key) ?? 1) - 1;
    if (others > 0) underWay.set(key, others);
    else underWay.delete(key);
  };
  res.once('close', () => {
    if (res.writableEnded) return over();
    // The browser left before the answer. The door goes on, and ends its
    // answer to nobody: that is when the Test is over.
    const since = Date.now();
    const looking = setInterval(() => {
      if (!res.writableEnded && Date.now() - since < NO_LONGER_THAN_MS) return;
      clearInterval(looking);
      over();
    }, LOOK_EVERY_MS);
    looking.unref();
  });
}

/**
 * Count one test for this member, or answer 429 with when to try again.
 * `true` when the request was refused, and the door must stop there.
 */
export function refusedOverTestLimit(
  who: { readonly tenantId?: string; readonly userId?: string },
  res: Response,
): boolean {
  const key = `${who.tenantId ?? ''}:${who.userId ?? ''}`;
  // Asked first, so that a refused press is not one of the hour's sixty.
  if ((underWay.get(key) ?? 0) >= TESTS_AT_ONCE) {
    res.set('Retry-After', String(PROBE_DEADLINE_MS / 1000));
    writeRefusal(res, 429, {
      error: 'tests_under_way',
      message: 'Four of your tests are still running. Wait until one has answered, then test again.',
    });
    return true;
  }
  if (limiter.take(key)) {
    underWayUntilAnswered(key, res);
    return false;
  }
  res.set('Retry-After', String(limiter.retryAfterSeconds(key)));
  // Its sentence as `message`, where it said it as `reason` (0182 T3).
  writeRefusal(res, 429, {
    error: 'too_many_tests',
    message: 'You have tested a lot of connections in the last hour. Wait a little, then test again.',
  });
  return true;
}
