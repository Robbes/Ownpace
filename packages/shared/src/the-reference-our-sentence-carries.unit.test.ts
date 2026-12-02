// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE REFERENCE OUR SENTENCE CARRIES (workplan 0182 T10; the owner's "3 and 4:
 * yes" of 2026-12-02).
 *
 * A failure filed `fault_on_our_side` keeps the sentence every fault on our
 * side is said in (`faultOnOurSide`), with the reference its error is logged
 * under, in place of the error's text. Its category's remedy asks the reader
 * to *send it to us with the reference*, so a screen that shows the sentence
 * hands that reference on to *Send it to us*. It reads it back here, beside
 * the function that writes it, so the two cannot drift; and only from a
 * sentence of ours, never from a provider's text that says *Reference*.
 */

import { describe, it, expect } from 'vitest';
import { faultOnOurSide, referenceInFaultOnOurSide } from './fault-on-our-side.ts';

describe('the reference a sentence of ours carries', () => {
  it.each(['copying the contacts', 'copying this item', 'running the scan', 'checking the mail'])(
    'is read back from the sentence written for %s',
    (doing) => {
      expect(referenceInFaultOnOurSide(faultOnOurSide(doing, '0a1b2c3d'))).toBe('0a1b2c3d');
    },
  );

  it.each([
    ['a provider’s text that names a reference of its own', 'PUT failed with status 409: Reference 0a1b2c3d is locked'],
    ['our database’s own words', 'password authentication failed for user "ledger_writer"'],
    ['our sentence with something after it', `${faultOnOurSide('copying this item', '0a1b2c3d')} And more.`],
    ['nothing', ''],
  ])('is nothing for %s', (_what, text) => {
    expect(referenceInFaultOnOurSide(text)).toBeUndefined();
  });
});
