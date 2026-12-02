// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REFUSAL'S WORDS, AND ITS DUTCH WHERE THE SERVER SENT IT (workplan 0182 T3).
 *
 * The screens that read a refused press themselves read it through one
 * helper, with the rule `serverMessage` keeps for every other refusal: the
 * managed API's `message` and `messageNl`; the API's rate limit, which says
 * its Dutch only as `reasonNl`, beside a `reason` that is the same sentence
 * as `message` (0182 §2.4); and the appliance's `reason`, `reasonNl` and
 * `hint`, until it moves too (0182 T4).
 */

import { describe, it, expect } from 'vitest';
import { refusalSentence, refusalWords } from './refusal-words.ts';

/** The API's rate limit, in its own words (`api-rate-limit.ts`, held there by `api.unit.test.ts`). */
const TOO_MANY_EN =
  'That is more requests than we expected from one place in a minute. Wait a moment, then try again. Nothing is lost.';
const TOO_MANY_NL =
  'Dat waren meer verzoeken dan wij in een minuut van één plek verwachten. Wacht even en probeer het dan opnieuw. Er gaat niets verloren.';
/** What the limiter answers: `{ error, message: en, ...reasonPair(API_TOO_MANY_REQUESTS) }`. */
const TOO_MANY = { error: 'Too many requests', message: TOO_MANY_EN, reason: TOO_MANY_EN, reasonNl: TOO_MANY_NL };

const SHARE_EN = 'The new system refused this share (status 403). Reference 0136f5aa.';
const SHARE_NL = 'Het nieuwe systeem weigerde dit delen (status 403). Referentie 0136f5aa.';

describe('a refusal on these routes, in its words', () => {
  it('reads `message`, the one shape the managed API answers', () => {
    expect(refusalWords({ error: 'deletion_not_found', message: 'No confirmed, open disappearance under that natural key.' })).toBe(
      'No confirmed, open disappearance under that natural key.',
    );
  });

  it("still reads the appliance's `reason`, then its `hint`, then the code", () => {
    expect(refusalWords({ error: 'not_ours', reason: 'It was there before this migration ran.' })).toBe(
      'It was there before this migration ran.',
    );
    expect(refusalWords({ error: 'no open move under that natural key', hint: 'It may have been moved back.' })).toBe(
      'It may have been moved back.',
    );
    expect(refusalWords({ error: 'already_settled' })).toBe('already_settled');
  });

  it('says `messageNl` to a Dutch reader, and `message` to everyone else', () => {
    const refused = { error: 'target_refused', message: SHARE_EN, messageNl: SHARE_NL };
    expect(refusalWords(refused, 'nl')).toBe(SHARE_NL);
    expect(refusalWords(refused, 'en')).toBe(SHARE_EN);
    expect(refusalWords(refused)).toBe(SHARE_EN);
  });

  it("says the rate limit's 429 in Dutch to a Dutch reader: `reasonNl`, beside a `reason` that is the same sentence as `message` (0182 §2.4)", () => {
    expect(refusalWords(TOO_MANY, 'nl')).toBe(TOO_MANY_NL);
    expect(refusalWords(TOO_MANY, 'en')).toBe(TOO_MANY_EN);
  });

  it('never says a `reasonNl` of another sentence for `message`', () => {
    expect(
      refusalWords({ error: 'target_refused', message: SHARE_EN, reason: 'Another sentence.', reasonNl: SHARE_NL }, 'nl'),
    ).toBe(SHARE_EN);
  });

  it("says the appliance's `reasonNl` beside its `reason`, until it moves too", () => {
    expect(refusalWords({ error: 'target_refused', reason: SHARE_EN, reasonNl: SHARE_NL }, 'nl')).toBe(SHARE_NL);
    expect(refusalWords({ error: 'target_refused', reason: SHARE_EN, reasonNl: SHARE_NL }, 'en')).toBe(SHARE_EN);
  });

  it('says the English to a Dutch reader where no Dutch came', () => {
    expect(refusalWords({ error: 'not_cut_over', message: 'Shares are applied at or after cutover.' }, 'nl')).toBe(
      'Shares are applied at or after cutover.',
    );
  });
});

describe('the sentence a body says', () => {
  it('is both halves where the server sent both, and the English alone where it sent no Dutch', () => {
    expect(refusalSentence({ error: 'target_refused', message: SHARE_EN, messageNl: SHARE_NL })).toEqual({
      en: SHARE_EN,
      nl: SHARE_NL,
    });
    expect(refusalSentence(TOO_MANY)).toEqual({ en: TOO_MANY_EN, nl: TOO_MANY_NL });
    expect(refusalSentence({ error: 'address_unstated', reason: SHARE_EN })).toEqual({ en: SHARE_EN });
  });

  it('is nothing for a body that says no sentence, so the page says its own line', () => {
    for (const body of [
      undefined,
      null,
      'Too many requests',
      {},
      { error: 'already_settled' },
      { error: 'x', hint: 'A hint is no sentence of the refusal.' },
      { message: '' },
      { message: 3 },
      { reason: '' },
    ]) {
      expect(refusalSentence(body), JSON.stringify(body)).toBeUndefined();
    }
  });

  it('takes no Dutch that is not a sentence', () => {
    expect(refusalSentence({ message: SHARE_EN, messageNl: '' })).toEqual({ en: SHARE_EN });
    expect(refusalSentence({ message: SHARE_EN, messageNl: 7 })).toEqual({ en: SHARE_EN });
  });
});
