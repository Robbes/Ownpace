// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LINK HOLDER READS A REFUSAL IN THE PAGE'S LANGUAGE (workplan 0145 T6;
 * 0182 T2, the review of #2291).
 *
 * The grant and view pages say every refusal through `linkRefusal`, and
 * `/api/grant` and `/api/view` sit behind the API's rate limit, which answered
 * its 429 with `message`, and with `reason` and its Dutch, `reasonNl`, beside
 * it, and no `messageNl`. The reader took `message` and its `messageNl` only,
 * so a Dutch link holder read the limit in English. It reads the Dutch of the
 * sentence it shows, as `serverMessage` does, and never the Dutch of another
 * one. Since 0182 T3's last group the limiter answers `messageNl`
 * (`apps/api/src/api-rate-limit.ts`); the old pair is still read, until T7.
 */

import { describe, it, expect } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import { linkRefusal, refusalSentence, refusalSentences } from './link-refusal.ts';
import type { StringKey } from '../i18n/strings.ts';

const config = { headers: new AxiosHeaders() };
const refused = (status: number, data: unknown) =>
  new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, {}, {
    status,
    statusText: '',
    headers: {},
    config,
    data,
  });
/** The page's own words stand in as their key. */
const t = (key: StringKey) => `<${key}>`;

const EN =
  'That is more requests than we expected from one place in a minute. Wait a moment, then try again. Nothing is lost.';
const NL =
  'Dat waren meer verzoeken dan wij in een minuut van één plek verwachten. Wacht even en probeer het dan opnieuw. Er gaat niets verloren.';
/** What the limiter answers: `{ error: 'rate_limited', ...messagePair(API_TOO_MANY_REQUESTS) }`. */
const TOO_MANY = { error: 'rate_limited', message: EN, messageNl: NL };
/** What it answered until 0182 T3's last group: the Dutch as `reasonNl`, beside a `reason` that is `message`. */
const OLD_PAIR = { error: 'Too many requests', message: EN, reason: EN, reasonNl: NL };

describe('linkRefusal: the Dutch of the sentence it shows', () => {
  it('nl: the rate limit is said in Dutch', () => {
    expect(linkRefusal(refused(429, TOO_MANY), 'nl', t)).toBe(NL);
  });
  it('en: the rate limit is said in English', () => {
    expect(linkRefusal(refused(429, TOO_MANY), 'en', t)).toBe(EN);
  });
  it('nl: `messageNl` first, where both Dutch fields are there', () => {
    expect(linkRefusal(refused(409, { ...TOO_MANY, messageNl: 'De zin.' }), 'nl', t)).toBe('De zin.');
  });
  it('nl: a `reasonNl` of another sentence than `message` is not said for it', () => {
    const two = { message: 'The first sentence.', reason: 'Another sentence.', reasonNl: 'Een andere zin.' };
    expect(linkRefusal(refused(409, two), 'nl', t)).toBe(two.message);
  });
  it('nl: the old pair, `reasonNl` beside a `reason` that is `message`, is still said in Dutch, until T7', () => {
    expect(linkRefusal(refused(429, OLD_PAIR), 'nl', t)).toBe(NL);
  });
  it('nl: a refusal that says why in `reason` alone, in its `reasonNl`', () => {
    expect(linkRefusal(refused(410, { reason: 'Gone.', reasonNl: 'Weg.' }), 'nl', t)).toBe('Weg.');
  });
  it('nl, with no Dutch: the English as served', () => {
    expect(linkRefusal(refused(429, { ...TOO_MANY, messageNl: '' }), 'nl', t)).toBe(EN);
    expect(linkRefusal(refused(429, { ...OLD_PAIR, reasonNl: '' }), 'nl', t)).toBe(EN);
  });
  it("a failure with no sentence is the page's own", () => {
    expect(linkRefusal(refused(502, '<html>Bad gateway</html>'), 'nl', t)).toBe('<link.unreadable>');
    expect(linkRefusal(new AxiosError('Network Error', 'ERR_NETWORK', config), 'nl', t)).toBe('<link.unreachable>');
    expect(linkRefusal(new Error('not a request'), 'nl', t)).toBe('<link.unreadable>');
  });
});

/**
 * WHAT A LINK PAGE SAYS IN ITS OWN WORDS, whatever English the server sends
 * beside it (workplan 0182 T3): a validation's refusal, whose sentence is the
 * schema's English summed up, and an address with nothing at it. Each carried
 * no sentence before, and each is said as it was then, in the page's language.
 */
describe('linkRefusal: a page that went wrong, in the page’s own words', () => {
  const INVALID = {
    error: 'invalid_body',
    message: 'Invalid email address',
    details: [{ code: 'invalid_format', path: ['email'], message: 'Invalid email address' }],
  };
  const NOTHING = { error: 'route_not_found', message: 'There is nothing at this address.' };

  it.each(['nl', 'en'] as const)('%s: a validation’s refusal is the page’s own sentence, never the schema’s English', (locale) => {
    expect(linkRefusal(refused(400, INVALID), locale, t)).toBe('<link.unreadable>');
  });

  it.each(['nl', 'en'] as const)('%s: an address with nothing at it is the page’s own sentence', (locale) => {
    expect(linkRefusal(refused(404, NOTHING), locale, t)).toBe('<link.unreadable>');
  });

  it('a refusal written for the person keeps its sentence, its code whatever it is (the progress page’s withdrawal)', () => {
    const written = {
      error: 'invalid_body',
      message: 'Send { account } or { destination } as this page read it.',
      messageNl: 'Stuur { account } of { destination } zoals deze pagina het las.',
    };
    expect(linkRefusal(refused(400, written), 'nl', t)).toBe(written.messageNl);
    expect(linkRefusal(refused(400, written), 'en', t)).toBe(written.message);
  });
});

/**
 * THE ONE RULE, FOR EVERY READER OF A LINK'S REFUSAL (workplan 0182 T3). The
 * grant and view pages, the password card and the code door read a refusal's
 * body by it, whether an axios error carried the body or `fetch` did.
 */
describe('refusalSentence: the sentence of a refusal’s body, by the one rule', () => {
  /** A refusal of the link pages in the one shape: `message` and `messageNl`. */
  const MOVED = { error: 'not_ready', message: 'Not ready.', messageNl: 'Nog niet klaar.' };

  it('reads a refusal in the one shape in each language', () => {
    expect(refusalSentence(MOVED, 'en')).toBe('Not ready.');
    expect(refusalSentence(MOVED, 'nl')).toBe('Nog niet klaar.');
    expect(refusalSentences(MOVED)).toEqual({ en: 'Not ready.', nl: 'Nog niet klaar.' });
  });

  it('reads the rate limit in Dutch, in the one shape and in the old pair', () => {
    expect(refusalSentences(TOO_MANY)).toEqual({ en: EN, nl: NL });
    expect(refusalSentences(OLD_PAIR)).toEqual({ en: EN, nl: NL });
  });

  it('says the English twice where the server has no Dutch, as `linkRefusal` does', () => {
    expect(refusalSentences({ error: 'too_many_reports', message: 'Many reports.' })).toEqual({
      en: 'Many reports.',
      nl: 'Many reports.',
    });
  });

  it('has nothing to say for a body with no sentence in it', () => {
    expect(refusalSentence({ error: 'json_only' }, 'nl')).toBeNull();
    expect(refusalSentences('<html>Bad gateway</html>')).toBeNull();
    expect(refusalSentences(null)).toBeNull();
  });
});
