// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A REQUEST THAT FAILED IS LET GO, AND NOTHING ELSE IS (workplan 0006 §AI and §AK).
 *
 * Two places let go of what went wrong with `.catch(() => undefined)`: the
 * sign-out behind a sign-in that failed (`endSession`, 2026-12-24) and the
 * first question of the signed-in tree, where somebody in no organisation
 * belongs (`AppRoutes.tsx`, 2026-12-25). Each can do without its answer, so a
 * request that fails changes nothing. But that form lets go of a fault of our
 * own as well, and an outside, read-only check named it both times. The rule
 * is one function: a request that failed is let go, and anything else is
 * thrown.
 */
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';
import { signInClient } from './api.ts';
import { endSession, letGoOfARequestThatFailed } from './session.ts';

const REFUSED = new AxiosError('Request failed with status code 503', 'ERR_BAD_RESPONSE');
const NO_ANSWER = new AxiosError('Network Error', 'ERR_NETWORK');
const OURS = [new TypeError('a fault of ours'), new Error('another'), 'a string somebody threw', undefined, null] as const;

describe('the rule', () => {
  it.each([REFUSED, NO_ANSWER])('lets go of a request that failed: %s', (failed) => {
    expect(letGoOfARequestThatFailed(failed)).toBeUndefined();
  });

  it.each(OURS)('throws anything else, as it came: %s', (ours) => {
    let thrown: unknown = 'nothing was thrown';
    try {
      letGoOfARequestThatFailed(ours);
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBe(ours);
  });
});

describe('the sign-out behind a sign-in that failed', () => {
  const before = signInClient.defaults.adapter;
  afterEach(() => {
    signInClient.defaults.adapter = before;
  });
  const answering = (how: (config: InternalAxiosRequestConfig) => Promise<never>): void => {
    signInClient.defaults.adapter = how;
  };

  it('ends, whatever the API answered', async () => {
    answering(async (config) => ({ status: 204, statusText: '', headers: {}, config, data: '' }) as never);
    await expect(endSession()).resolves.toBeUndefined();
  });

  it.each([REFUSED, NO_ANSWER])('lets go of a request that failed: %s', async (failed) => {
    answering(async () => {
      throw failed;
    });
    await expect(endSession()).resolves.toBeUndefined();
  });

  it('and throws a fault of ours', async () => {
    const ours = new TypeError('a fault of ours');
    answering(async () => {
      throw ours;
    });
    await expect(endSession()).rejects.toBe(ours);
  });
});
