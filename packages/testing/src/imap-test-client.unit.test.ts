// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE LETTER HAS ONE DATE, in how many mailboxes a test puts it (0092 T17, 2027-01-02).
 *
 * Two emails under one Message-ID that were sent in different seconds are two emails, and each of them is copied. The letters that the integration tests put
 * into a real mailbox had the moment of the putting as their `Date:`. So where a test brings the same letter from two old mailboxes, and a second
 * went by between the two, the product made two copies of it, rightly, and the test was red: twice in one day, each time on one machine of the two.
 */

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { rfc822For } from './imap-test-client.ts';

const LETTER = { messageId: '<one@letter.dev.local>', subject: 'one letter', body: 'one letter' };
const dateOf = (raw: string): string => /^Date: (.*)\r$/m.exec(raw)![1]!;

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2027, 0, 2, 16, 15, 59, 990) }));
afterEach(() => void vi.useRealTimers());

it('a letter that is put in a second mailbox a moment later is the same letter', () => {
  const first = rfc822For(LETTER);
  vi.setSystemTime(Date.now() + 20);
  expect(rfc822For({ ...LETTER })).toBe(first);
  expect(dateOf(first)).toBe('Sat, 02 Jan 2027 16:15:59 GMT');
});

it('and one with other words under the same id, as a draft that was written on, was sent at its own moment', () => {
  rfc822For(LETTER);
  vi.setSystemTime(Date.now() + 20);
  expect(dateOf(rfc822For({ ...LETTER, subject: 'all of it' }))).toBe('Sat, 02 Jan 2027 16:16:00 GMT');
});
