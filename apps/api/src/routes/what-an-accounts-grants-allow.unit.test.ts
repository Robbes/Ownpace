// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT ONE ACCOUNT'S GRANTS ALLOW, SAID ONCE (workplan 0189 T15, F24).
 *
 * A person's page says one sentence per account about what the permission
 * allows. An account's migrations can hold more than one grant: a second
 * link, signed in through later, for a migration added since. This holds
 * which word the page then says: the widest, and nothing where one of the
 * grants is not known. Never *read-only* about a grant nobody recorded as
 * that.
 */

import { describe, it, expect } from 'vitest';
import { widestPermission } from './person-progress.ts';

describe('what one account’s grants allow', () => {
  it('one grant: its own word', () => {
    expect(widestPermission(['read-only'])).toBe('read-only');
    expect(widestPermission(['allows-changes'])).toBe('allows-changes');
    expect(widestPermission(['widened'])).toBe('widened');
  });

  it('read-only only when every grant is', () => {
    expect(widestPermission(['read-only', 'read-only'])).toBe('read-only');
    expect(widestPermission(['read-only', 'widened'])).toBe('widened');
    expect(widestPermission(['read-only', 'allows-changes'])).toBe('allows-changes');
  });

  it('a permission the link asked for is said before one the provider added', () => {
    // Both end in the same fact: one of them allows changes, and Ownpace makes none.
    expect(widestPermission(['widened', 'allows-changes'])).toBe('allows-changes');
    expect(widestPermission(['allows-changes', 'widened', 'read-only'])).toBe('allows-changes');
  });

  it('one grant that is not known leaves the account’s not known', () => {
    expect(widestPermission([null])).toBeNull();
    expect(widestPermission(['read-only', null])).toBeNull();
    expect(widestPermission([null, 'allows-changes'])).toBeNull();
  });

  it('a word this build does not know is not known', () => {
    expect(widestPermission(['something-newer'])).toBeNull();
    expect(widestPermission(['read-only', 'READ-ONLY'])).toBeNull();
  });

  it('no grant at all says nothing', () => {
    expect(widestPermission([])).toBeNull();
  });
});
