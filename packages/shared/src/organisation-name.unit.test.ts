// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT AN ORGANISATION MAY BE CALLED (the owner, 2026-12-25: *"Yes, and check
 * it in mail too"*).
 *
 * The name goes into the invitation mail, which Ownpace sends to any address
 * an owner or admin names. These hold the shape a name is held to where it is
 * typed, by what real names look like and by what the rule is there to keep
 * out, and the second reading a mail does of what is stored.
 */

import { describe, it, expect } from 'vitest';
import {
  ORGANISATION_NAME_MAX_LENGTH,
  ORGANISATION_NAME_REFUSED,
  ORGANISATION_NAME_REFUSED_SAID,
  organisationNameForMail,
  organisationNameFrom,
} from './organisation-name.ts';

describe('a name as people know it is taken', () => {
  it.each([
    'Family Jansen',
    'Familie de Vries-van den Berg',
    'Jansen B.V.',
    'Bakkerij ’t Hoekje V.O.F.',
    'Müller & Söhne GmbH',
    'Stichting Vrienden van het Park (Utrecht)',
    'Studio 54',
    'Studio 2.0',
    '24/7 Bouw',
    'A+B Advies',
    'St. Maarten School',
    'No.1 Fietsen',
    'A.Jansen Bouw',
    'P.de Vries en Zonen',
    'Team #1',
    'Kids@Home',
    'Smoke Grant 20261225081234-12345',
    'Ελληνική Εταιρεία',
    '株式会社サンプル',
  ])('%s', (name) => {
    expect(organisationNameFrom(name)).toEqual({ ok: true, name });
  });

  it('loses the spaces at its ends and keeps one where several stood', () => {
    expect(organisationNameFrom('  Family   Jansen ')).toEqual({ ok: true, name: 'Family Jansen' });
  });

  it('may be as long as the limit, counted as a person counts characters', () => {
    const eighty = 'é'.repeat(ORGANISATION_NAME_MAX_LENGTH);
    expect(organisationNameFrom(eighty)).toEqual({ ok: true, name: eighty });
    expect(ORGANISATION_NAME_MAX_LENGTH).toBe(80);
  });
});

describe('what the rule keeps out of a mail of ours', () => {
  it.each([
    ['a web address with its scheme', 'Visit https://prize.example now'],
    ['a web address without one', 'Your bank: prize.example'],
    ['a web address with digits in it', 'Go to bank24.example'],
    ['a web address of one letter', 'Go to x.com now'],
    ['a short link', 'See t.co/prize'],
    ['www', 'www.prize-for-you today'],
    ['an email address', 'Write to help@prize.example'],
    // Its domain is one letter under a long ending, which no rule for web addresses knows.
    ['an email address that only the rule for addresses can tell', 'Mail jan@x.amsterdam'],
    ['a second line', 'Family Jansen\nYour account is closed'],
    ['a carriage return', 'Family Jansen\rYour account is closed'],
    ['a tab', 'Family\tJansen'],
    ['a character nobody sees', 'Family\u200bJansen'],
    ['a mark that turns the direction', 'Family \u202eJansen'],
    ['a line separator', 'Family\u2028Jansen'],
    ['one character too many', 'a'.repeat(ORGANISATION_NAME_MAX_LENGTH + 1)],
    ['nothing', ''],
    ['spaces alone', '   '],
    ['no letter and no digit', '!!! ???'],
  ])('%s', (_what, name) => {
    expect(organisationNameFrom(name)).toEqual({
      ok: false,
      code: ORGANISATION_NAME_REFUSED,
      said: ORGANISATION_NAME_REFUSED_SAID,
    });
  });

  it('says why in both languages, with the number it holds and an example', () => {
    expect(ORGANISATION_NAME_REFUSED_SAID).toEqual({
      en:
        'An organisation\'s name cannot contain a web address, an email address or a line break, and is at most 80 characters. ' +
        'Write the name as people know it, for example "Family Jansen".',
      nl:
        'De naam van een organisatie mag geen webadres, e-mailadres of regeleinde bevatten en is hooguit 80 tekens lang. ' +
        'Schrijf de naam zoals mensen die kennen, bijvoorbeeld ‘Familie Jansen’.',
    });
    expect(ORGANISATION_NAME_REFUSED).toBe('organisation_name_refused');
  });
});

describe('a name that is too long is refused before anything reads it (2026-12-25)', () => {
  // Two of the rule's expressions take time that grows with the square of
  // what they read. The length stood as the second of six conditions, which
  // kept them from a long name only for as long as nobody moved it.
  /** The rule's verdict on `name`, with how long each text was that an expression read, and how often the characters were counted. */
  const judged = (name: string): { verdict: ReturnType<typeof organisationNameFrom>; read: number[]; counted: number } => {
    const read: number[] = [];
    let counted = 0;
    const test = RegExp.prototype.test;
    const characters = String.prototype[Symbol.iterator];
    RegExp.prototype.test = function (this: RegExp, text: string): boolean {
      read.push(String(text).length);
      return test.call(this, text);
    };
    String.prototype[Symbol.iterator] = function (this: string) {
      counted += 1;
      return characters.call(this);
    };
    try {
      return { verdict: organisationNameFrom(name), read, counted };
    } finally {
      RegExp.prototype.test = test;
      String.prototype[Symbol.iterator] = characters;
    }
  };
  const LIMIT = ORGANISATION_NAME_MAX_LENGTH;
  /** A letter that takes two code units. */
  const WIDE = '\u{1D49C}';

  it('a name of the limit is read by the expressions, each of them reading that much and no more', () => {
    const { verdict, read, counted } = judged('é'.repeat(LIMIT));
    expect(verdict.ok).toBe(true);
    expect(counted).toBe(1);
    expect(read.length).toBeGreaterThan(0);
    expect(new Set(read)).toEqual(new Set([LIMIT]));
  });

  it('one character more is refused, and no expression read it', () => {
    const { verdict, read, counted } = judged('é'.repeat(LIMIT + 1));
    expect(verdict.ok).toBe(false);
    expect(read).toEqual([]);
    expect(counted).toBe(1);
  });

  it('the worst a mail address expression can be handed is refused unread, and uncounted where its code units say enough', () => {
    for (const each of [500, 500_000]) {
      const { verdict, read, counted } = judged(`${'a'.repeat(each)}@${'a'.repeat(each)}`);
      expect(verdict.ok, String(each)).toBe(false);
      expect(read, String(each)).toEqual([]);
      expect(counted, String(each)).toBe(0);
    }
  });

  it('counts characters as a person does: the limit in letters of two code units passes, and one more does not', () => {
    const wide = WIDE.repeat(LIMIT);
    expect(wide).toHaveLength(2 * LIMIT);
    const fits = judged(wide);
    expect(fits.verdict).toEqual({ ok: true, name: wide });
    expect(fits.counted).toBe(1);
    expect(new Set(fits.read)).toEqual(new Set([2 * LIMIT]));
    const more = judged(wide + WIDE);
    expect(more.verdict.ok).toBe(false);
    expect(more.read).toEqual([]);
  });

  it('twice the limit in plain letters is counted, and refused for its characters', () => {
    const { verdict, read, counted } = judged('a'.repeat(2 * LIMIT));
    expect(verdict.ok).toBe(false);
    expect(read).toEqual([]);
    expect(counted).toBe(1);
  });
});

describe('read again where a mail would carry it', () => {
  it('gives a stored name that passes, as it would be stored today', () => {
    expect(organisationNameForMail('Family Jansen')).toBe('Family Jansen');
    expect(organisationNameForMail(' Family  Jansen ')).toBe('Family Jansen');
  });

  it('gives none for a name stored before the rule that would be refused now', () => {
    expect(organisationNameForMail('Claim your prize at prize.example')).toBeNull();
    expect(organisationNameForMail('Family Jansen\nYour account is closed')).toBeNull();
  });

  it('gives none for the name an organisation has that nobody named: its owner’s address', () => {
    expect(organisationNameForMail('anna@example.invalid')).toBeNull();
  });

  it('gives none for what is no text at all', () => {
    expect(organisationNameForMail(null)).toBeNull();
    expect(organisationNameForMail(undefined)).toBeNull();
    expect(organisationNameForMail(42)).toBeNull();
  });
});
