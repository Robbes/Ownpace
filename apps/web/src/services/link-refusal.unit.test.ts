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
 * (`apps/api/src/api-rate-limit.ts`), and since T7 the old pair is read no
 * more: the one shape is `message` and `messageNl`, and nothing else.
 */

import { describe, it, expect } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import { faultOnOurSide } from '@openmig/shared';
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
/** The page's own words stand in as their key, with the reference where they carry one. */
const t = (key: StringKey, vars?: Record<string, string | number>) => `<${[key, vars?.reference].filter(Boolean).join(' ')}>`;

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
  it('nl: the old pair is read no more: a `reasonNl` is no Dutch of the refusal, only `messageNl` is (0182 T7)', () => {
    expect(linkRefusal(refused(429, OLD_PAIR), 'nl', t)).toBe(EN);
  });
  it("nl: a body that says why in `reason` alone says no sentence: the page's own (0182 T7)", () => {
    expect(linkRefusal(refused(410, { error: 'gone', reason: 'Gone.', reasonNl: 'Weg.' }), 'nl', t)).toBe('<link.unreadable>');
  });
  it('nl, with no Dutch: the English as served', () => {
    expect(linkRefusal(refused(429, { ...TOO_MANY, messageNl: '' }), 'nl', t)).toBe(EN);
  });
  // A fault of ours is one English sentence with a reference in it, whoever
  // reads it. The page says it in its own language, as `serverMessage` does on
  // the signed-in pages, and keeps the reference (2026-12-23).
  it.each(['nl', 'en'] as const)('%s: a fault on our side is the page’s own sentence, with its reference', (locale) => {
    const fault = { error: 'grant_read_failed', message: faultOnOurSide('reading this link', '0a1b2c3d') };
    expect(linkRefusal(refused(500, fault), locale, t)).toBe('<answer.fault 0a1b2c3d>');
  });
  it('and a 500 with another sentence is that sentence, as served', () => {
    const other = { error: 'failed', message: 'Something went wrong here. Look at the log.' };
    expect(linkRefusal(refused(500, other), 'nl', t)).toBe(other.message);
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

  it('reads the rate limit in Dutch in the one shape, and the old pair as its English alone (0182 T7)', () => {
    expect(refusalSentences(TOO_MANY)).toEqual({ en: EN, nl: NL });
    expect(refusalSentences(OLD_PAIR)).toEqual({ en: EN, nl: EN });
  });

  it('says the English twice where the server has no Dutch, as `linkRefusal` does', () => {
    expect(refusalSentences({ error: 'too_many_reports', message: 'Many reports.' })).toEqual({
      en: 'Many reports.',
      nl: 'Many reports.',
    });
  });

  it('has nothing to say for a body with no sentence in it', () => {
    expect(refusalSentence({ error: 'json_only' }, 'nl')).toBeNull();
    expect(refusalSentence({ error: 'gone', reason: 'Gone.', reasonNl: 'Weg.' }, 'en')).toBeNull();
    expect(refusalSentences('<html>Bad gateway</html>')).toBeNull();
    expect(refusalSentences(null)).toBeNull();
  });
});
