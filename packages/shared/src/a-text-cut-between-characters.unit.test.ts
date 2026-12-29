// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TEXT THAT IS CUT NEVER ENDS IN HALF A CHARACTER (workplan 0178, 2026-12-29).
 *
 * A JavaScript string counts UTF-16 units, and an emoji is two of them. A
 * `slice` at a limit can land between the two, and the half that stays is no
 * character at all. Three things then went wrong, each by one emoji at one
 * place in somebody else's text:
 *
 *  1. A mail's subject ended in a question mark in a box, where a long name
 *     was cut (0189 T22 put names into subjects).
 *  2. An unsubscribe line's draft could not be made into a link:
 *     `encodeURIComponent` throws on half a character, so asking for that one
 *     sender's ways to unsubscribe was answered as a fault of ours.
 *  3. PostgreSQL refuses half a character in a `jsonb` column, and the answer
 *     of an account's test keeps the provider's words in one. So the whole
 *     answer was not stored, for its last character
 *     (`packages/ledger/src/half-a-character-is-not-stored.unit.test.ts`).
 *
 * One pair of functions cuts now (`whole-characters.ts`), and
 * `scripts/a-cut-that-keeps-whole-characters.unit.test.ts` holds that nothing
 * else shortens a text by itself.
 */

import { describe, it, expect } from 'vitest';
import { mailtoHref, shownName, unsubscribeWays } from './list-headers.ts';
import { renderEvent, type NotificationEvent } from './notifications.ts';
import { providerAnswerFromError } from './provider-answer.ts';
import { PROVIDER_WORDS_CAP, RemoteRefusal, providerErrorWords } from './remote-refusal.ts';
import { cutTo, hasHalfACharacter, shortened } from './whole-characters.ts';

const THUMB = '\u{1F44D}';
const [FIRST_HALF, SECOND_HALF] = [THUMB.charAt(0), THUMB.charAt(1)];

describe('cutTo', () => {
  it('leaves a text that fits as it is', () => {
    expect(cutTo('abc', 3)).toBe('abc');
    expect(cutTo('', 3)).toBe('');
    expect(cutTo(`a${THUMB}`, 3)).toBe(`a${THUMB}`);
  });

  it('cuts at the limit between two characters', () => {
    expect(cutTo('abcdef', 3)).toBe('abc');
    expect(cutTo(`a${THUMB}bc`, 3)).toBe(`a${THUMB}`);
  });

  it('leaves out a character that only half fits', () => {
    expect(cutTo(`ab${THUMB}c`, 3)).toBe('ab');
    expect(cutTo(THUMB, 1)).toBe('');
  });
});

describe('shortened', () => {
  it('leaves a text that fits as it is, with no ellipsis', () => {
    expect(shortened('abcd', 4)).toBe('abcd');
  });

  it('is never longer than the limit, the ellipsis counted', () => {
    expect(shortened('abcdef', 4)).toBe('abc…');
    expect(shortened('abc def', 5)).toBe('abc…');
    expect(shortened(`ab${THUMB}cd`, 4)).toBe('ab…');
  });
});

describe('hasHalfACharacter', () => {
  it('tells half an emoji from a whole one', () => {
    expect(hasHalfACharacter(`x${THUMB}y`)).toBe(false);
    expect(hasHalfACharacter('Zoë, 家族')).toBe(false);
    expect(hasHalfACharacter(`x${FIRST_HALF}`)).toBe(true);
    expect(hasHalfACharacter(`${SECOND_HALF}x`)).toBe(true);
    expect(hasHalfACharacter(`${SECOND_HALF}${FIRST_HALF}`)).toBe(true);
  });
});

describe('a long name in a mail’s subject (1)', () => {
  // Cut at 60, the ellipsis the last: the emoji stands on units 59 and 60.
  const name = `${'n'.repeat(58)}${THUMB}${'m'.repeat(8)}`;

  it('ends in a whole character, for a person and for an organisation', () => {
    const invited = {
      kind: 'member_invited',
      organisation: name,
      appUrl: 'https://app.example.test',
      email: 'guest@example.test',
      privacyPolicy: 'https://site.example.test/privacy.html',
    } as const;
    const first = { kind: 'first_copy_complete', person: name, counts: [], stillWaiting: [] } as unknown as NotificationEvent;
    for (const event of [invited, first]) {
      for (const locale of ['en', 'nl'] as const) {
        const { subject } = renderEvent(event, locale);
        expect(subject).toContain(`${'n'.repeat(58)}…`);
        expect(hasHalfACharacter(subject), subject).toBe(false);
      }
    }
  });
});

describe('a line somebody else’s mail carries (2)', () => {
  const wayOf = (query: string) => {
    const [way] = unsubscribeWays(`<mailto:stop@example.org?${query}>`);
    if (way?.kind !== 'mailto') throw new Error('expected a draft');
    return way;
  };

  it('a draft whose subject or text is cut in an emoji still makes a link', () => {
    const subject = wayOf(`subject=${'s'.repeat(199)}${encodeURIComponent(THUMB)}`);
    expect(subject.subject).toBe('s'.repeat(199));
    expect(mailtoHref(subject)).toBe(`mailto:stop@example.org?subject=${'s'.repeat(199)}`);
    const body = wayOf(`body=${'b'.repeat(499)}${encodeURIComponent(THUMB)}`);
    expect(body.body).toBe('b'.repeat(499));
    expect(() => mailtoHref(body)).not.toThrow();
  });

  it('a sender’s name is cut between characters', () => {
    const shown = shownName(`${'n'.repeat(78)}${THUMB}${'m'.repeat(8)}`);
    expect(shown).toBe(`${'n'.repeat(78)}…`);
  });
});

describe('a provider’s own words (3)', () => {
  it('are cut between characters, from a document and from a refusal', () => {
    // `invalid_grant — ` is sixteen units, so the emoji stands on 299 and 300.
    const words = providerErrorWords(
      JSON.stringify({ error: 'invalid_grant', error_description: `${'d'.repeat(282)}${THUMB}${'e'.repeat(40)}` }),
    );
    expect(words).toBe(`invalid_grant — ${'d'.repeat(282)}…`);

    const long = `${'w'.repeat(PROVIDER_WORDS_CAP - 2)}${THUMB}${'v'.repeat(40)}`;
    const answer = providerAnswerFromError(new RemoteRefusal('refused', { protocol: 'dav', status: 403, providerWords: long }), 'Nextcloud');
    expect(answer).toEqual({ kind: 'answered', provider: 'Nextcloud', status: 403, words: `${'w'.repeat(PROVIDER_WORDS_CAP - 2)}…` });
  });
});
