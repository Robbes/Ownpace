// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FAULT OF OURS, IN THE OWNER'S WORDS (workplan 0182 T10; the owner's words
 * of 2026-12-02).
 *
 * Our own database refusing our own role was filed `auth_expired`, and its
 * remedy sent the reader to reconnect an account that was fine. A fault of
 * ours has a category of its own, `fault_on_our_side`, and two sentences: the
 * remedy on the progress page, and the line for someone who only follows a
 * migration, which a person's own page says with *u* or with *je*.
 *
 * The owner, on the first: *"'een van beide accounts' suggests two accounts.
 * Maybe one has more, so change into 'een van uw accounts' (take care of the
 * je and u). Further: approved"*; on the second: *"Approved"*. The English
 * follows the same reasoning, since *either* says two as well.
 *
 * The remedy's *je* form is the owner's too, and no page says it: the progress
 * page is the member's, which says *u*, and the informal layer holds only what
 * a person's own pages say (`every-u-has-its-je.unit.test.ts`).
 *
 * Literals, not the dictionary read back, so a word changed without the owner
 * is seen here.
 */
import { describe, it, expect } from 'vitest';
import { STRINGS } from './strings.ts';
import { NL_JE } from './informal.ts';
import { FAILURE_KEY } from './failure-key.ts';
import { VIEW_FAILURE_KEY } from './view-failure-key.ts';

const en = STRINGS.en as Record<string, string>;
const nl = STRINGS.nl as Record<string, string>;
const je = NL_JE as Record<string, string>;

describe('a fault of ours, in the owner’s words of 2026-12-02', () => {
  it('has a sentence of its own on both maps', () => {
    expect((FAILURE_KEY as Record<string, string>).fault_on_our_side).toBe('failure.faultOnOurSide');
    expect((VIEW_FAILURE_KEY as Record<string, string>).fault_on_our_side).toBe('view.failure.faultOnOurSide');
  });

  it('says the remedy on the progress page as the owner approved it', () => {
    expect(en['failure.faultOnOurSide']).toBe(
      'Something went wrong on our side, not at any of your accounts, so there is nothing for you to change. ' +
        'It carries on once we have put it right; if it stays, send it to us with the reference.',
    );
    expect(nl['failure.faultOnOurSide']).toBe(
      'Er ging bij ons iets mis, niet bij een van uw accounts, dus u hoeft niets te veranderen. ' +
        'Het gaat verder zodra wij het hebben hersteld; blijft het zo, stuur het dan naar ons met de referentie.',
    );
    expect(je['failure.faultOnOurSide']).toBeUndefined();
  });

  it('says the line for someone who only follows a migration, with u and with je', () => {
    expect(en['view.failure.faultOnOurSide']).toBe(
      'Something went wrong on our side, not at any of your accounts. It carries on once it is put right.',
    );
    expect(nl['view.failure.faultOnOurSide']).toBe(
      'Er ging bij ons iets mis, niet bij uw accounts. Het gaat verder zodra het is hersteld.',
    );
    expect(je['view.failure.faultOnOurSide']).toBe(
      'Er ging bij ons iets mis, niet bij je accounts. Het gaat verder zodra het is hersteld.',
    );
  });
});
