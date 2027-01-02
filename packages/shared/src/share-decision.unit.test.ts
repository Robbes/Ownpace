// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT IS SENT TO SETTLE ONE ROW OF *SHARING* (workplans 0052 T7, 0178 T7).
 *
 * The page sends an action, and beside it a reason or an address as text. The
 * door took the address for text without asking, so a request with anything
 * else in its place ended as a fault on our side. This holds how both editions
 * read such a request now, and what each kind of wrong gets. The doors
 * themselves are held by `a-share-refused-in-our-words` and, on the appliance,
 * by `a-refusal-in-one-shape-on-the-appliance` and
 * `a-press-that-meets-the-share-limit-on-the-appliance`.
 */

import { describe, expect, it } from 'vitest';
import { shareDecisionAsked } from './share-decision.ts';

describe('what is sent to settle one row of Sharing', () => {
  it.each(['apply', 'done', 'skip'])('takes %s, by itself and with what was typed beside it', (action) => {
    expect(shareDecisionAsked({ action })).toEqual({ ok: true, action });
    expect(shareDecisionAsked({ action, reason: ' by phone ', grantee: ' anna@example.invalid ' })).toEqual({
      ok: true,
      action,
      // A reason is kept as it was typed. An address has no spaces around it.
      reason: ' by phone ',
      grantee: 'anna@example.invalid',
    });
  });

  it('takes a field that is empty or null for one that was not sent', () => {
    for (const grantee of ['', '   ', null, undefined]) {
      expect(shareDecisionAsked({ action: 'apply', grantee })).toEqual({ ok: true, action: 'apply' });
    }
    expect(shareDecisionAsked({ action: 'skip', reason: null })).toEqual({ ok: true, action: 'skip' });
  });

  it.each([[null], [undefined], ['apply'], [7], [[]], [{}], [{ action: 'share' }], [{ action: ['apply'] }], [{ action: null }]])(
    'refuses %j, which names no action',
    (body) => {
      expect(shareDecisionAsked(body)).toEqual({
        ok: false,
        refusal: { error: 'unknown_action', message: expect.stringContaining('Unknown action') },
      });
    },
  );

  // Not left out: the press would then share with the address that the row
  // names, and the target writes to that person by itself.
  it.each([[[null]], [['anna@example.invalid']], [{ trim: 'x' }], [{}], [[]], [7], [0], [true], [false]])(
    'refuses %j in the place of a text, and says which field it is',
    (value) => {
      for (const field of ['grantee', 'reason']) {
        for (const action of ['apply', 'done', 'skip']) {
          expect(shareDecisionAsked({ action, [field]: value })).toEqual({
            ok: false,
            refusal: { error: 'invalid_body', message: `Send \`${field}\` as text, or leave it out. Nothing was changed.` },
          });
        }
      }
    },
  );
});
