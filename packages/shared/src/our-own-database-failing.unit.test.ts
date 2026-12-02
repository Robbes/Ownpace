// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * OUR OWN DATABASE FAILING, TOLD BY WHAT THREW IT (workplan 0182 T9; the rule
 * T6 wrote into the worker's catch-alls, #2292).
 *
 * `isOurDatabaseFailing` is the part of the worker's `isAFaultOfOurs` that is
 * about our database, here so that the check's own measurement
 * (`runVerification` in `@openmig/core`) tells it the same way: the tag the
 * tenant scope sets, a database's own error, Drizzle's error for a failed query
 * of ours, on the error or along its causes. Never by its words: a target's
 * socket says what our database's does, and is not ours.
 */

import { describe, it, expect } from 'vitest';
import { fromOurDatabase, isOurDatabaseFailing } from './our-database.ts';

/** Postgres cancelling a statement past its timeout, as node-postgres and PGlite carry it. */
const timedOut = () =>
  Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014', severity: 'ERROR' });

/** Drizzle's error for a query of ours that failed (`DrizzleQueryError`). */
const failedQuery = (cause?: unknown) =>
  Object.assign(new Error('Failed query: select 1\nparams: ', cause === undefined ? {} : { cause }), {
    query: 'select 1',
    params: [],
  });

const OURS: Array<readonly [string, () => unknown]> = [
  ['a database’s own error: a SQLSTATE and a severity', timedOut],
  ['the same two causes down', () => new Error('outer', { cause: new Error('inner', { cause: timedOut() }) })],
  ['Drizzle’s failed query, whatever is under it', () => failedQuery(new Error('Connection terminated unexpectedly'))],
  ['a socket error the tenant scope tagged as ours', () => fromOurDatabase(new Error('connect ECONNREFUSED 192.0.2.10:6432'))],
  ['the same, as the cause of a plain error', () => new Error('could not land the run', { cause: fromOurDatabase(new Error('read ECONNRESET')) })],
];

const NOT_OURS: Array<readonly [string, () => unknown]> = [
  ['a target’s refusal', () => new Error('PROPFIND on / failed with status 401: Unauthorized')],
  ['a socket error nothing tagged as ours', () => Object.assign(new Error('connect ECONNREFUSED 203.0.113.9:443'), { code: 'ECONNREFUSED' })],
  ['a code of five capitals with no severity (Node’s EPIPE)', () => Object.assign(new Error('write EPIPE'), { code: 'EPIPE' })],
  ['words that only read like a failed query', () => new Error('Failed query: the server said so')],
  ['an error in our own code, which is ours but not our database', () => new TypeError('Cannot read properties of undefined')],
  ['nothing at all', () => undefined],
  ['a string', () => 'canceling statement due to statement timeout'],
];

describe('isOurDatabaseFailing', () => {
  it.each(OURS)('%s: our database', (_what, make) => {
    expect(isOurDatabaseFailing(make())).toBe(true);
  });

  it.each(NOT_OURS)('%s: not our database', (_what, make) => {
    expect(isOurDatabaseFailing(make())).toBe(false);
  });
});
