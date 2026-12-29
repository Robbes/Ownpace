// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE A STORED SIGN-IN LANDED, as a test reads it (workplan 0189 T15, F24).
 *
 * A sign-in through a link that was stored ends with a redirect to an address
 * that can be asked again: the person's own page, or their link while
 * accounts are left on it (`link-landing.ts`). The callback's own answer is
 * that redirect and nothing else. One reading of it for every test that
 * drives a callback to a stored sign-in, so each says what it holds about the
 * landing and none repeats what a redirect is.
 */

import { expect } from 'vitest';

/** A callback's answer, as supertest hands it back. */
interface Answer {
  readonly status: number;
  readonly text?: string;
  readonly headers: Record<string, unknown>;
}

/**
 * The address a stored sign-in landed on. Fails unless the answer is the
 * redirect, carries no page of its own, and is not to be kept by a cache: the
 * address holds a link's secret, and a body would say it a second time.
 */
export function landedOn(answer: Answer): string {
  expect(answer.status, answer.text).toBe(303);
  expect(answer.text ?? '').toBe('');
  expect(String(answer.headers['cache-control'])).toContain('no-store');
  const address = answer.headers.location;
  expect(typeof address).toBe('string');
  return String(address);
}
