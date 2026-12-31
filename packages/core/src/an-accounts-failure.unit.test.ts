// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A PASS OR A FOLDER IS FILED UNDER WHEN ITS SERVER WAS AWAY (2026-12-30;
 * workplan 0030 T2).
 *
 * The words of such a failure say nothing of a network, or say it as a refusal,
 * so they give way to what threw. A narrower word stands, and so does what
 * stated itself: an account that asks for less, or one that is full, a refusal
 * of ours, and our own database, whose socket fails with the same codes.
 */

import { describe, it, expect } from 'vitest';
import { classifyFailure, withFailureCategory, type FailureCategory, type FailureSide } from '@openmig/shared';
import { categoryOfAnAccountsFailure } from './an-accounts-failure.ts';
import { withFailureSide } from './failure-side.ts';

const NO_ANSWER = () => new TypeError('fetch failed', { cause: Object.assign(new Error('no address'), { code: 'ENOTFOUND' }) });
/** As a status row gets it: what threw first, and its words where that says nothing. */
const filed = (thrown: Error, side: FailureSide): FailureCategory =>
  classifyFailure(thrown.message, side, categoryOfAnAccountsFailure(withFailureSide(side, thrown)));

describe('an account’s server that was away', () => {
  it.each<[string, Error]>([
    ['no answer', NO_ANSWER()],
    ['no answer, in a sentence of ours', new Error('Looking for the calendars failed', { cause: NO_ANSWER() })],
    ['a 503 told as a refusal', new Error('Google refused the token request (503): Service Unavailable')],
    ['twenty-five items in a row that got none', new Error('email: 25 items failed in a row. Last error: fetch failed', { cause: NO_ANSWER() })],
  ])('is the network’s on either side: %s', (_what, thrown) => {
    expect(filed(thrown, 'source')).toBe('network');
    expect(filed(thrown, 'target')).toBe('network');
  });
});

describe('what stands', () => {
  it.each<[string, Error, FailureCategory]>([
    ['a 503 that asks for less', new Error('PROPFIND failed with status 503: Too Many Requests, rate limit exceeded'), 'rate_limited'],
    ['a full account behind one', new Error('APPEND failed with status 503: Quota exceeded (mailbox for user is full)'), 'target_full'],
    ['a refusal that is one', new Error('MKCOL failed for Work with status 403: Forbidden'), 'target_refused'],
    ['what its throw site stated', withFailureCategory('policy_refused', NO_ANSWER()), 'policy_refused'],
    ['something nobody knows', new Error('the frobnicator declined to frobnicate'), 'unknown'],
  ])('%s', (_what, thrown, category) => {
    expect(filed(thrown, 'target')).toBe(category);
  });

  it('our own database, whose connection was refused by the same code', () => {
    const ours = Object.assign(new Error('connect ECONNREFUSED 192.0.2.9:5432'), { code: 'ECONNREFUSED', severity: 'FATAL' });
    const inAQueryOfOurs = new Error('Failed query: select 1', { cause: Object.assign(ours, { code: '57P03' }) });
    expect(classifyFailure(inAQueryOfOurs.message, undefined, categoryOfAnAccountsFailure(inAQueryOfOurs))).toBe('fault_on_our_side');
  });
});
