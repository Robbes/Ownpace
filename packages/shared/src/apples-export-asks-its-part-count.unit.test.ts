// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * APPLE'S EXPORT ASKS ITS PART COUNT (workplan 0171 T2, §2.3 and §2.5).
 *
 * Apple splits a large export into parts, and a part that was never
 * downloaded cannot be seen from the ones that were: the reader counts the
 * `.zip` files against the number the person gives (T1). Nothing asked for
 * that number until T2, so the reader's check never ran. The archive form now
 * asks it while Apple's export is the one chosen, and only then: Takeout's
 * reader counts nothing.
 *
 * And Apple's option no longer carries *To be tested*: it has a reader. What
 * it carries instead is the Advanced Data Protection line, because with that
 * on Apple leaves photos and Drive out of the export (§2.4).
 */

import { describe, it, expect } from 'vitest';
import { credentialFieldsFor, fieldsAsked } from './credential-fields.ts';

const fields = credentialFieldsFor('source', 'archive');
const field = (key: string) => fields.find((f) => f.key === key);

describe('the part count', () => {
  it('is a whole number the form asks, each export its own', () => {
    const parts = field('parts');
    expect(parts).toBeDefined();
    expect(parts?.labelKey).toBe('account.archiveProvider.apple.parts');
    expect(parts?.hintKey).toBe('account.archiveProvider.apple.parts.hint');
    expect(parts?.numeric).toBe(true);
    // The next export in a series is its own download, with its own parts.
    expect(parts?.perMapping).toBe(true);
    // Not demanded: an extracted export has no parts to count, and the reader
    // counts only where it is given a number.
    expect(parts?.required).not.toBe(true);
    expect(parts?.secret).not.toBe(true);
  });

  it('comes after the folder it counts', () => {
    const keys = fields.map((f) => f.key);
    expect(keys.indexOf('parts')).toBeGreaterThan(keys.indexOf('path'));
  });

  it("is asked while Apple's export is chosen, and not otherwise", () => {
    const asked = (provider?: string) =>
      fieldsAsked(fields, provider === undefined ? {} : { provider }).map((f) => f.key);
    expect(asked('apple-privacy')).toContain('parts');
    expect(asked('google-takeout')).not.toContain('parts');
    expect(asked()).not.toContain('parts');
    // Every other field is asked whatever the answer.
    expect(asked('google-takeout')).toEqual(fields.map((f) => f.key).filter((k) => k !== 'parts'));
  });

  it('leaves a field with no condition alone, for every kind', () => {
    const imap = credentialFieldsFor('source', 'imap');
    expect(fieldsAsked(imap, {})).toEqual(imap);
  });
});

describe("Apple's option", () => {
  const options = field('provider')?.options ?? [];
  const apple = options.find((o) => o.value === 'apple-privacy');
  const takeout = options.find((o) => o.value === 'google-takeout');

  it('is no longer tagged To be tested, and neither is Takeout', () => {
    expect(apple?.tagKey).toBeUndefined();
    expect(takeout?.tagKey).toBeUndefined();
  });

  it('carries the Advanced Data Protection line; Takeout carries none', () => {
    expect(apple?.hintKey).toBe('account.archiveProvider.apple.adp');
    expect(takeout?.hintKey).toBeUndefined();
  });
});
