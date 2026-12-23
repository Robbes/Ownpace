// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REFUSAL'S WORDS, AND ITS DUTCH WHERE THE SERVER SENT IT (workplan 0182 T3,
 * T4, T7).
 *
 * The screens that read a refused press themselves read it through one
 * helper, with the rule `serverMessage` keeps for every other refusal: both
 * editions' `message` and `messageNl` (the appliance's since 0182 T4), and
 * nothing else since T7. The old fields are read no more: the pair the API's
 * rate limit answered until 0182 T3's last group, its Dutch only as
 * `reasonNl` beside a `reason` that was the same sentence as `message` (0182
 * §2.4), a bare `reason`, and a `hint`. No server says any of them.
 */

import { afterEach, describe, it, expect } from 'vitest';
import { faultOnOurSide } from '@openmig/shared';
import { publishLocale } from '../i18n/active-locale.ts';
import { STRINGS } from '../i18n/strings.ts';
import { refusalSentence, refusalWords, sentenceForThePerson } from './refusal-words.ts';

afterEach(() => publishLocale('en'));

/** The API's rate limit, in its own words (`api-rate-limit.ts`, held there by `api.unit.test.ts`). */
const TOO_MANY_EN =
  'That is more requests than we expected from one place in a minute. Wait a moment, then try again. Nothing is lost.';
const TOO_MANY_NL =
  'Dat waren meer verzoeken dan wij in een minuut van één plek verwachten. Wacht even en probeer het dan opnieuw. Er gaat niets verloren.';
/** What the limiter answers: `{ error: 'rate_limited', ...messagePair(API_TOO_MANY_REQUESTS) }`. */
const TOO_MANY = { error: 'rate_limited', message: TOO_MANY_EN, messageNl: TOO_MANY_NL };
/** What it answered until 0182 T3's last group: the Dutch as `reasonNl`, beside a `reason` that is `message`. */
const OLD_PAIR = { error: 'Too many requests', message: TOO_MANY_EN, reason: TOO_MANY_EN, reasonNl: TOO_MANY_NL };

const SHARE_EN = 'The new system refused this share (status 403). Reference 0136f5aa.';
const SHARE_NL = 'Het nieuwe systeem weigerde dit delen (status 403). Referentie 0136f5aa.';

describe('a refusal on these routes, in its words', () => {
  it('reads `message`, the one shape the managed API answers', () => {
    expect(refusalWords({ error: 'deletion_not_found', message: 'No confirmed, open disappearance under that natural key.' })).toBe(
      'No confirmed, open disappearance under that natural key.',
    );
  });

  it("reads the appliance's refusal in the same shape, `message` (0182 T4)", () => {
    const said =
      'No open move under that natural key. It may have been moved back on the source, or already been decided: ' +
      'kept, or its old copy removed.';
    expect(refusalWords({ error: 'move_not_found', message: said })).toBe(said);
  });

  it('reads no `reason`, which no server says since 0182 T7: a body with only the old field says its code', () => {
    // As a door in front of the API's routes said it until 0182 T3's last group.
    const old: unknown = { error: 'not_ours', reason: 'It was there before this migration ran.' };
    expect(refusalWords(old as { error: string })).toBe('not_ours');
    expect(refusalWords({ error: 'already_settled' })).toBe('already_settled');
  });

  it('says the code where a body says only a `hint`: no server says one since the appliance moved (0182 T4)', () => {
    // As the appliance answered before alpha.28: its sentence in `error`, what to do in `hint`.
    const old = { error: 'move_not_found', hint: 'It may have been moved back on the source.' };
    expect(refusalWords(old)).toBe('move_not_found');
  });

  it('says `messageNl` to a Dutch reader, and `message` to everyone else', () => {
    const refused = { error: 'target_refused', message: SHARE_EN, messageNl: SHARE_NL };
    expect(refusalWords(refused, 'nl')).toBe(SHARE_NL);
    expect(refusalWords(refused, 'en')).toBe(SHARE_EN);
    expect(refusalWords(refused)).toBe(SHARE_EN);
  });

  it("says the rate limit's 429 in Dutch to a Dutch reader: its `messageNl`", () => {
    expect(refusalWords(TOO_MANY, 'nl')).toBe(TOO_MANY_NL);
    expect(refusalWords(TOO_MANY, 'en')).toBe(TOO_MANY_EN);
  });

  it('reads the old pair no more: a `reasonNl` is no Dutch of the refusal, only `messageNl` is (0182 T7)', () => {
    const asUnknown = (body: unknown) => body as { error: string; message?: string };
    expect(refusalWords(asUnknown(OLD_PAIR), 'nl')).toBe(TOO_MANY_EN);
    expect(refusalWords(asUnknown(OLD_PAIR), 'en')).toBe(TOO_MANY_EN);
    expect(refusalWords(asUnknown({ error: 'target_refused', reason: SHARE_EN, reasonNl: SHARE_NL }), 'nl')).toBe(
      'target_refused',
    );
  });

  // Five screens called it without a language, and showed a Dutch reader the
  // English of a refusal that had come with its Dutch (2026-12-23).
  it('says it in the language the screen is in, when the caller names none', () => {
    const refused = { error: 'target_refused', message: SHARE_EN, messageNl: SHARE_NL };
    publishLocale('nl');
    expect(refusalWords(refused)).toBe(SHARE_NL);
    publishLocale('en');
    expect(refusalWords(refused)).toBe(SHARE_EN);
  });

  it('says a fault of ours in the reader’s language, with its reference, as `serverMessage` does', () => {
    const fault = { error: 'keep_failed', message: faultOnOurSide('keeping this copy', '0a1b2c3d') };
    publishLocale('nl');
    expect(refusalWords(fault)).toBe(STRINGS.nl['answer.fault'].replace('{reference}', '0a1b2c3d'));
    publishLocale('en');
    expect(refusalWords(fault)).toBe(STRINGS.en['answer.fault'].replace('{reference}', '0a1b2c3d'));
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
    expect(refusalSentence({ error: 'address_unstated', message: SHARE_EN })).toEqual({ en: SHARE_EN });
    // The old pair's `message` is a sentence; its `reasonNl` is no Dutch of it (0182 T7).
    expect(refusalSentence(OLD_PAIR)).toEqual({ en: TOO_MANY_EN });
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
      { error: 'not_ours', reason: SHARE_EN },
      { error: 'target_refused', reason: SHARE_EN, reasonNl: SHARE_NL },
    ]) {
      expect(refusalSentence(body), JSON.stringify(body)).toBeUndefined();
    }
  });

  it('takes no Dutch that is not a sentence', () => {
    expect(refusalSentence({ message: SHARE_EN, messageNl: '' })).toEqual({ en: SHARE_EN });
    expect(refusalSentence({ message: SHARE_EN, messageNl: 7 })).toEqual({ en: SHARE_EN });
  });
});

/**
 * WHAT A SCREEN THAT READS A REFUSAL ITSELF SAYS (workplan 0182 T3): the
 * refusal's sentence, where it was written for the person who pressed; never
 * a validation's, whose sentence is the schema's own English summed up for a
 * program (`refuseInvalid`, its issues as `details`). The Team and Attention
 * pages said their own line for those before they carried a sentence, in the
 * reader's language, and still do.
 */
describe('the sentence a screen says for a refused press, or none for its own line', () => {
  it("is the refusal's sentence, in Dutch where the server sent it", () => {
    const written = { error: 'already_invited', message: 'pat@example.org already has an open invitation (as admin).' };
    expect(sentenceForThePerson(written, 'en')).toBe(written.message);
    expect(sentenceForThePerson(written, 'nl')).toBe(written.message);
    const both = { error: 'address_unstated', message: SHARE_EN, messageNl: SHARE_NL };
    expect(sentenceForThePerson(both, 'nl')).toBe(SHARE_NL);
    expect(sentenceForThePerson(both, 'en')).toBe(SHARE_EN);
    expect(sentenceForThePerson(TOO_MANY, 'nl')).toBe(TOO_MANY_NL);
  });

  it("is none for a validation's refusal, whose sentence is the schema's English: the screen says its own line", () => {
    const invalid = {
      error: 'invalid_body',
      message: 'Invalid email address',
      details: [{ code: 'invalid_format', path: ['email'], message: 'Invalid email address' }],
    };
    expect(sentenceForThePerson(invalid, 'en')).toBeUndefined();
    expect(sentenceForThePerson(invalid, 'nl')).toBeUndefined();
  });

  it('is none where the body says no `message`, as these screens read it: no body, a code alone, a `reason` alone', () => {
    for (const body of [undefined, null, 'text', {}, { error: 'invalid_json' }, { error: 'invalid_json', reason: 'Unexpected token } in JSON' }]) {
      expect(sentenceForThePerson(body, 'en'), JSON.stringify(body)).toBeUndefined();
    }
  });
});
