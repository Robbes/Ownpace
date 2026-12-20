// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Ending the service says what it will not touch (workplan 0085 T6).
 *
 * Somebody calling `DELETE /api/tenants/:id` is trying to end the
 * relationship. The refusal already tells them where to go instead; what it did
 * not tell them is what closing does to the two mailboxes they actually care
 * about — and "delete my data" is the one phrase a person could reasonably read
 * as meaning we take the migrated mail back out of their new account.
 *
 * Tested through the exported builder rather than over HTTP because the body is
 * a pure value and standing up Postgres to read one JSON object proves nothing
 * extra. The close response carries the same text and is asserted in
 * `tenants.integration.test.ts`, where a database is actually needed.
 */

import { describe, it, expect } from 'vitest';
import { deleteTenantRefusal } from './index.ts';
import { CLOSE_WINDOWS_DAYS, erasureScopeText, erasureNeverTouches } from '@openmig/shared';

describe('the refusal that redirects to close', () => {
  const body = deleteTenantRefusal();

  it('still says where to go instead (rule 9)', () => {
    expect(body.error).toBe('use_close');
    // The sentence is `message` (workplan 0182 T3).
    expect(body.message).toContain('/close');
  });

  it('also says what erasure will never touch', () => {
    expect(body.neverTouched).toBe(erasureScopeText('en'));
  });

  it('and that text covers both the source and the target', () => {
    for (const boundary of erasureNeverTouches('en')) {
      expect(body.neverTouched).toContain(boundary.heading);
    }
  });

  it('names the ambiguity rather than leaving the reader to resolve it', () => {
    expect(body.neverTouched).toMatch(/Delete my data/i);
    expect(body.neverTouched).toMatch(/our data about you/i);
  });
});

/**
 * Which windows can be undone (0006 §AD: an outside, read-only check of
 * 2026-12-20, RSK-01). The sentence named a window of 0 among the four and
 * then said the close "can be undone until then", of all of them. At 0 nothing
 * can: `reopenTenant` finds no `purge_after` still ahead and refuses, and the
 * close answers `canReopenUntil: null`. The close route's own refusal already
 * said so; this one now says it the same way.
 */
describe('the refusal says which windows can be undone', () => {
  const { message } = deleteTenantRefusal();
  /** Its sentences and the clauses a semicolon parts. */
  const clauses = message.split(/(?<=[.;])\s+/);
  const aboveZero = CLOSE_WINDOWS_DAYS.filter((days) => days > 0);

  it('names every window CLOSE_WINDOWS_DAYS holds', () => {
    for (const days of CLOSE_WINDOWS_DAYS) expect(message).toMatch(new RegExp(`\\b${days}\\b`));
    const all = [...CLOSE_WINDOWS_DAYS];
    expect(message).toContain(`windowDays of ${all.slice(0, -1).join(', ')} or ${all[all.length - 1]}`);
  });

  it('says that 0 cannot be undone', () => {
    expect(message).toContain('0 erases at the next purge and cannot be undone');
  });

  it('promises a reopen only for the windows above 0, and names the reopen', () => {
    const promises = clauses.filter((c) => /can be undone|undoes the close|reopen/i.test(c) && !/cannot be undone/.test(c));
    expect(promises.length, message).toBeGreaterThan(0);
    for (const promise of promises) {
      const windows = (promise.match(/\b\d+\b/g) ?? []).map(Number);
      expect(windows, promise).toEqual(aboveZero);
    }
    expect(message).toContain('POST /api/tenants/:tenantId/reopen');
  });
});
