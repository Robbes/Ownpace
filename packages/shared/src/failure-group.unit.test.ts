// Copyright 2027 The Ownpace authors (Apache-2.0)

/**
 * WHAT IS SENT TO DECIDE A WHOLE GROUP OF FAILED ITEMS (workplans 0125, 0178 T7).
 *
 * Both editions read such a request in the same lines, each by itself, and both made a text of whatever was in it. This holds the one reader
 * they have now: what it takes, what each kind of wrong gets, and that no field is left out, for a field that is dropped makes the group
 * wider than the one that was asked for.
 */

import { describe, expect, it } from 'vitest';
import { DISCOVERY_DOMAINS } from './discovery.ts';
import { FAILURE_CATEGORIES } from './failure-category.ts';
import { failureGroupAsked } from './failure-group.ts';
import { KEPT_AT_ONCE } from './keep-many.ts';

/** Everything that JSON can hold in the place of a text, an object without a text of its own among it. */
const NO_TEXT: readonly unknown[] = [null, true, false, [], ['file'], {}, { a: 1 }, { toString: 1 }, { toString: null, valueOf: null }];
const errorOf = (body: unknown) => {
  const asked = failureGroupAsked(body);
  return asked.ok ? 'taken' : asked.refusal.error;
};

describe('what is sent to decide a whole group of failed items', () => {
  it.each(['retry', 'accept'] as const)('takes %s, with each way to say which', (action) => {
    for (const domain of DISCOVERY_DOMAINS) expect(failureGroupAsked({ action, domain })).toEqual({ ok: true, action, match: { domain } });
    for (const category of FAILURE_CATEGORIES) expect(failureGroupAsked({ action, category })).toEqual({ ok: true, action, match: { category } });
    const all = { domain: 'file', category: 'network', errorContains: '(50%)' };
    expect(failureGroupAsked({ action, ...all })).toEqual({ ok: true, action, match: all });
  });

  it('takes a number for a part of the error, and hands on an empty one beside another field', () => {
    expect(failureGroupAsked({ action: 'retry', errorContains: 404 })).toEqual({ ok: true, action: 'retry', match: { errorContains: '404' } });
    expect(failureGroupAsked({ action: 'retry', domain: 'file', errorContains: '' })).toEqual({ ok: true, action: 'retry', match: { domain: 'file', errorContains: '' } });
  });

  it('takes the rows by their keys, as many as one request holds, by themselves and beside another field (0164 T6)', () => {
    const keys = Array.from({ length: KEPT_AT_ONCE + 1 }, (_, n) => n.toString(16).padStart(64, '0'));
    const most = keys.slice(0, KEPT_AT_ONCE);
    expect(failureGroupAsked({ action: 'accept', naturalKeyHashes: most })).toEqual({ ok: true, action: 'accept', match: { naturalKeyHashes: most } });
    expect(failureGroupAsked({ action: 'accept', domain: 'file', naturalKeyHashes: [keys[0]] })).toEqual({ ok: true, action: 'accept', match: { domain: 'file', naturalKeyHashes: [keys[0]] } });
    // Never left out where it is wrong: the group would be wider than the one that was asked for.
    for (const odd of [...NO_TEXT, 'a', keys, ['h-1'], [1]]) expect(errorOf({ action: 'accept', domain: 'file', naturalKeyHashes: odd }), JSON.stringify(odd)?.slice(0, 60)).toBe('item_keys_required');
  });

  it.each([[{}], [null], [undefined], ['retry'], [[]], [{ action: 'retry', errorContains: '' }]])('refuses %j, which does not say which, or what to do', (body) => {
    expect(['unknown_action', 'match_required']).toContain(errorOf(body));
  });

  it('refuses what is no text in the place of one, under the field that it is in, and never leaves it out', () => {
    for (const odd of NO_TEXT) {
      const said = JSON.stringify(odd);
      expect(errorOf({ action: odd, domain: 'file' }), said).toBe('unknown_action');
      // Each of these has another field that would do by itself.
      expect(errorOf({ action: 'retry', domain: odd, category: 'network' }), said).toBe('unknown_domain');
      expect(errorOf({ action: 'retry', category: odd, domain: 'file' }), said).toBe('unknown_category');
      expect(errorOf({ action: 'retry', errorContains: odd, domain: 'file' }), said).toBe('invalid_body');
    }
  });

  it('says the word that it does not know, and nothing of an object', () => {
    const message = (body: unknown) => {
      const asked = failureGroupAsked(body);
      return asked.ok ? '' : asked.refusal.message;
    };
    expect(message({ action: 'forget', domain: 'file' })).toBe("Unknown action 'forget'. A group of failed items can be retried or accepted.");
    expect(message({ action: 'retry', domain: 'mail' })).toBe(`Unknown domain 'mail'. One of ${DISCOVERY_DOMAINS.join(', ')}.`);
    expect(message({ action: 'retry', category: 'broken' })).toBe(`Unknown category 'broken'. One of ${FAILURE_CATEGORIES.join(', ')}.`);
    expect(message({ action: { toString: 1 } })).toBe("Unknown action ''. A group of failed items can be retried or accepted.");
  });
});
