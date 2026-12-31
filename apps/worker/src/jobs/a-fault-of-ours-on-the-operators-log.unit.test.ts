// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FAULT OF OURS ON THE OPERATOR'S LOG PAGE (workplan 0182 T10; the owner's
 * words of 2026-12-02).
 *
 * A task that fails leaves a `task.<id>.failed` event on the operator's log
 * page, and its category in the run's own error (`recordTaskFailure`,
 * `planeErrorFor`). The category was read off the error's words, so our own
 * database refusing our own role (`28P01`, *password authentication failed*)
 * was filed `auth_expired`, whose remedy is *Reconnect*: the operator was sent
 * to an account that was fine.
 *
 * What the worker's catch-alls keep as a sentence of ours (`isAFaultOfOurs`,
 * #2292: our database, a query of ours, an error in our code) is now filed
 * `fault_on_our_side`; a refusal is filed as before, a target's expired grant
 * still `auth_expired`. An account's server that was away is the network's
 * since 2026-12-30 (0030 T2); by its words it was something nobody knew. The
 * addresses are invented or documentation addresses.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import pg from 'pg';
import { failureSideOf, withFailureSide } from '@openmig/core';
import {
  CredentialRefusalError,
  classifyFailure,
  organisationClosedRefusal,
  setAppEventSink,
  statedFailureCategoryOf,
  type AppEvent,
} from '@openmig/shared';
import { planeErrorFor, recordTaskFailure } from './what-a-run-leaves.ts';

const WHERE = { task: 'run-verification', tenantId: '0182bb00-e29b-41d4-a716-446655440001' } as const;

/** node-postgres's error for our own database refusing our own role. */
const ourRoleRefused = () =>
  Object.assign(new pg.DatabaseError('password authentication failed for user "jobs_writer"', 0, 'error'), {
    severity: 'FATAL',
    code: '28P01',
  });

/** A target that refused the token it was handed: its grant expired. */
const targetsGrantExpired = () =>
  withFailureSide('target', new Error('POST https://login.example.test/token answered 400: invalid_grant'));

/** The events a call records. */
function watch(): AppEvent[] {
  const events: AppEvent[] = [];
  setAppEventSink({ record: async (event) => void events.push(event) });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  return events;
}

afterEach(() => {
  setAppEventSink(undefined);
  vi.restoreAllMocks();
});

describe('28P01 from our own database is not auth_expired; a target’s expired grant still is', () => {
  it('our database refusing our own role: fault_on_our_side, on the log page and in the run’s error', async () => {
    const events = watch();
    const said = await recordTaskFailure(ourRoleRefused(), WHERE);

    expect(said.category).toBe('fault_on_our_side');
    expect(events).toEqual([expect.objectContaining({ event: 'task.run-verification.failed', category: 'fault_on_our_side' })]);
    const failed = await planeErrorFor(ourRoleRefused(), WHERE, said);
    expect(failed.message).toBe(`run-verification failed (fault_on_our_side). Reference ${said.reference}.`);
  });

  it('a target’s expired grant: auth_expired, as before', async () => {
    const events = watch();
    const said = await recordTaskFailure(targetsGrantExpired(), WHERE);

    expect(said.category).toBe('auth_expired');
    expect(events).toEqual([expect.objectContaining({ category: 'auth_expired' })]);
  });
});

describe('what the catch-alls keep as a sentence of ours is filed as ours, and nothing else is', () => {
  it.each([
    ['a query of ours whose cause is our database’s error', () => new Error('could not read the mapping', { cause: ourRoleRefused() })],
    ['an error in our code', () => new TypeError("Cannot read properties of undefined (reading 'targetRef')")],
  ])('%s: fault_on_our_side', async (_what, make) => {
    watch();
    expect((await recordTaskFailure(make(), WHERE)).category).toBe('fault_on_our_side');
  });

  /** What a refusal was filed as before: its words, its side and what its throw site stated. */
  const asBefore = (error: Error) => classifyFailure(error.message, failureSideOf(error), statedFailureCategoryOf(error));

  it.each([
    ['a target’s refusal', () => new Error('DELETE https://dav.example.test/a.txt failed with status 403: Forbidden')],
    ['a refusal of ours written for the person, our database’s error under it', () =>
      Object.assign(new CredentialRefusalError(organisationClosedRefusal({ closedAt: null, purgeAfter: null })), {
        cause: ourRoleRefused(),
      })],
  ])('%s: filed as before', async (_what, make) => {
    watch();
    const error = make();
    const category = (await recordTaskFailure(error, WHERE)).category;
    expect(category).toBe(asBefore(error));
    expect(category).not.toBe('fault_on_our_side');
  });

  it.each([
    ['a server that gives no answer', () =>
      Object.assign(new TypeError('fetch failed'), {
        cause: Object.assign(new Error('connect ECONNREFUSED 203.0.113.9:443'), { code: 'ECONNREFUSED' }),
      })],
    ['a server in maintenance', () => withFailureSide('source', new Error('PROPFIND failed with status 503: System in maintenance mode.'))],
  ])('%s: the network’s, and no fault of ours', async (_what, make) => {
    const events = watch();
    expect((await recordTaskFailure(make(), WHERE)).category).toBe('network');
    expect(events).toEqual([expect.objectContaining({ category: 'network' })]);
  });
});
