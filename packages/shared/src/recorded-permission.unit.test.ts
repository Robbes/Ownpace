// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A SIGN-IN RECORDED, AND WHEN (workplan 0189 T15, F24).
 *
 * A person's own page says what the provider recorded for as long as the
 * grant stands, and thanks them while the sign-in is recent. Both come from
 * what is stored with the grant. This holds the two readings of it.
 */

import { describe, it, expect } from 'vitest';
import { RECORDED_PERMISSIONS, THANKS_AFTER_A_SIGN_IN_MS, givenJustNow, recordedPermissionFrom } from './recorded-permission.ts';

describe('what the provider recorded, as stored', () => {
  it.each(RECORDED_PERMISSIONS)('%s is read as itself', (permission) => {
    expect(recordedPermissionFrom(permission)).toBe(permission);
  });

  it.each([null, undefined, '', 'read', 'READ-ONLY', 'write', 42, {}])('%j is none: the page then says nothing of it', (stored) => {
    expect(recordedPermissionFrom(stored)).toBeNull();
  });
});

describe('a sign-in recent enough to thank for', () => {
  const now = new Date('2026-12-29T10:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms);

  it('the thanks lasts one hour', () => {
    expect(THANKS_AFTER_A_SIGN_IN_MS).toBe(60 * 60 * 1000);
  });

  it('given a moment ago, and given 59 minutes ago: yes', () => {
    expect(givenJustNow(now, now)).toBe(true);
    expect(givenJustNow(ago(1_000), now)).toBe(true);
    expect(givenJustNow(ago(59 * 60 * 1000), now)).toBe(true);
  });

  it('given an hour ago or longer: no', () => {
    expect(givenJustNow(ago(60 * 60 * 1000), now)).toBe(false);
    expect(givenJustNow(ago(24 * 60 * 60 * 1000), now)).toBe(false);
  });

  it('never given: no', () => {
    expect(givenJustNow(null, now)).toBe(false);
    expect(givenJustNow(undefined, now)).toBe(false);
  });

  it('given after now is a clock that disagrees, and nothing is claimed on it', () => {
    expect(givenJustNow(new Date(now.getTime() + 5_000), now)).toBe(false);
  });
});
