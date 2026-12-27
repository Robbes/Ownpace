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
  ORGANISATION_NAME_DOT_SAID,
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
    'Fam. Jansen',
    'Ned. Herv. Kerk',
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

/**
 * A DOT ALONE (2026-12-27). *Fam.Jansen* is a name, written as many write it,
 * and it is refused: a dot between two words is how a domain is written, and
 * no rule can tell the two apart without a list of every ending a domain has.
 * The one sentence named a web address, an e-mail address and a line break,
 * and whoever typed *Fam.Jansen* saw none of the three. So that refusal, and
 * no other, says what the rule read and what to do about it.
 */
describe('a name refused for a dot between two words, and for nothing else, is told what to do (2026-12-27)', () => {
  const DOT = { ok: false, code: ORGANISATION_NAME_REFUSED, said: ORGANISATION_NAME_DOT_SAID };
  const ONE_SENTENCE = { ok: false, code: ORGANISATION_NAME_REFUSED, said: ORGANISATION_NAME_REFUSED_SAID };
  /** What the sentence asks for: a space after each dot that a letter follows. */
  const withItsSpaces = (name: string): string => name.replace(/\.(?=\p{L})/gu, '. ');

  it.each([
    'Fam.Jansen',
    'St.Jan',
    'Gebr.Bakker en Zn',
    'Chr.Lyceum Delft',
    'Ned.Herv.Kerk',
    'Jansen-de.Vries Advies',
    // A web address written bare is refused for its dot too, and is told the
    // same: with the space it is no address any more, and may be a name.
    'Your bank: prize.example',
    'Go to bank24.example',
  ])('%s', (name) => {
    expect(organisationNameFrom(name)).toEqual(DOT);
    // And what it is told to write is taken, as it is written.
    expect(organisationNameFrom(withItsSpaces(name))).toEqual({ ok: true, name: withItsSpaces(name) });
  });

  it('says in both languages what was read and what to do, with an example and nothing that was typed', () => {
    expect(ORGANISATION_NAME_DOT_SAID).toEqual({
      en: 'A dot between two words is read as a web address. Put a space after the dot, as in "Fam. Jansen".',
      nl: 'Een punt tussen twee woorden wordt gelezen als een webadres. Zet een spatie na de punt, zoals in ‘Fam. Jansen’.',
    });
    // The example is a name the rule takes.
    expect(organisationNameFrom('Fam. Jansen')).toEqual({ ok: true, name: 'Fam. Jansen' });
  });

  it.each([
    ['an e-mail address, whose domain has such a dot', 'Write to help@prize.example'],
    ['www before it', 'www.fam.jansen'],
    ['a scheme before it', 'https://fam.jansen'],
    ['a domain of one letter beside it', 'Fam.Jansen at x.com'],
    ['a second line', 'Fam.Jansen\nYour account is closed'],
    ['a character nobody sees', 'Fam.Jansen\u200b'],
  ])('keeps the one sentence where something else is wrong too: %s', (_what, name) => {
    expect(organisationNameFrom(name)).toEqual(ONE_SENTENCE);
  });

  it('keeps the one sentence where the space would make the name too long: the advice would be refused', () => {
    const atTheLimit = `Fam.${'a'.repeat(ORGANISATION_NAME_MAX_LENGTH - 4)}`;
    expect([...atTheLimit]).toHaveLength(ORGANISATION_NAME_MAX_LENGTH);
    expect(organisationNameFrom(atTheLimit)).toEqual(ONE_SENTENCE);
    // One character shorter, and the name with its space is exactly the limit.
    const oneShorter = `Fam.${'a'.repeat(ORGANISATION_NAME_MAX_LENGTH - 5)}`;
    expect(organisationNameFrom(oneShorter)).toEqual(DOT);
    expect(organisationNameFrom(withItsSpaces(oneShorter)).ok).toBe(true);
    // Every such dot gets its space: two of them make the name two longer.
    const twoDots = `Ned.Herv.${'a'.repeat(ORGANISATION_NAME_MAX_LENGTH - 10)}`;
    expect([...twoDots]).toHaveLength(ORGANISATION_NAME_MAX_LENGTH - 1);
    expect(organisationNameFrom(twoDots)).toEqual(ONE_SENTENCE);
    expect(organisationNameFrom(twoDots.slice(0, -1))).toEqual(DOT);
  });

  it('leaves alone what was a name already: a dot after one letter, before a digit, or with its space', () => {
    for (const name of ['A.Jansen Bouw', 'P.de Vries en Zonen', 'Studio 2.0', 'No.1 Fietsen', 'Jansen B.V.', 'St. Jan']) {
      expect(organisationNameFrom(name), name).toEqual({ ok: true, name });
    }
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

  it('the name a dot’s sentence would ask for is counted and never read: what was typed is all an expression reads', () => {
    // 79 characters, 80 with the space.
    const fits = judged(`Fam.${'a'.repeat(LIMIT - 5)}`);
    expect(fits.verdict).toEqual({ ok: false, code: ORGANISATION_NAME_REFUSED, said: ORGANISATION_NAME_DOT_SAID });
    expect(new Set(fits.read)).toEqual(new Set([LIMIT - 1]));
    expect(fits.counted).toBe(2);
    // 80 characters, 81 with the space.
    const tooLong = judged(`Fam.${'a'.repeat(LIMIT - 4)}`);
    expect(tooLong.verdict).toEqual({ ok: false, code: ORGANISATION_NAME_REFUSED, said: ORGANISATION_NAME_REFUSED_SAID });
    expect(new Set(tooLong.read)).toEqual(new Set([LIMIT]));
    expect(tooLong.counted).toBe(2);
    // A name refused for something else is counted once: no second name is made of it.
    expect(judged('Write to help@prize.example').counted).toBe(1);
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
