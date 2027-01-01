// Copyright 2026 The Ownpace authors (Apache-2.0)
/** When an email was sent, by its own `Date:` line, in whatever way its sender wrote that (0092 T17, 2027-01-01). */
import { describe, expect, it } from 'vitest';
import { letterKeyHash, naturalKeyHash } from './hash.ts';
import { dateLineOf, inSeconds, readSentAt, saysItsTimeZone, sentAtAnotherMoment } from './sent-at.ts';

const mail = (...lines: string[]): Uint8Array => new TextEncoder().encode(`${[...lines, '', 'Date: Mon, 1 Jan 2001 00:00:00 +0000', 'text'].join('\r\n')}`);
const NINE = Date.UTC(2027, 0, 1, 9, 0, 0) / 1000;

describe('when an email was sent', () => {
  it.each([
    ['as most write it', 'Date: Fri, 1 Jan 2027 10:00:00 +0100'],
    ['in another time zone', 'Date: Fri, 01 Jan 2027 04:00:00 -0500'],
    ['without a name of the day', 'Date: 1 Jan 2027 09:00:00 GMT'],
    ['with the name of the zone behind it', 'Date: Fri, 1 Jan 2027 10:00:00 +0100 (CET)'],
    ['in small letters, and with more spaces', 'date:    Fri,  1 Jan 2027   10:00:00 +0100  '],
    ['on two lines', 'Date: Fri, 1 Jan 2027\r\n 10:00:00 +0100'],
  ])('is read %s', (_how, line) => {
    expect(readSentAt(mail('Received: from a by b; Fri, 1 Jan 2027 12:00:00 +0000', line, 'Subject: s'))).toBe(NINE);
  });

  it('is not said where there is no such line, or it is no date, or there are two that say something else', () => {
    expect(readSentAt(mail('Subject: s'))).toBeUndefined();
    expect(readSentAt(mail('Date: yesterday', 'Subject: s'))).toBeUndefined();
    expect(readSentAt(mail('Date:', 'Subject: s'))).toBeUndefined();
    expect(readSentAt(mail('Date: 1 Jan 2027 09:00:00 GMT', 'Date: 2 Jan 2027 09:00:00 GMT'))).toBeUndefined();
    expect(readSentAt(mail('Date: 1 Jan 2027 09:00:00 GMT', 'Date: 1 Jan 2027 09:00:00 GMT'))).toBe(NINE);
    expect(readSentAt(mail('Resent-Date: 1 Jan 2027 09:00:00 GMT')), 'who sent it on did not write it').toBeUndefined();
  });

  it('is the same in the one list of lines that a server answers as in the bytes, whatever stands before the name', () => {
    expect(dateLineOf([{ name: 'Subject', value: 's' }, { name: ' DATE ', value: ' 1 Jan 2027  09:00:00 GMT' }])).toBe('1 Jan 2027 09:00:00 GMT');
    expect(dateLineOf([])).toBeUndefined();
  });

  it('counts in whole seconds, as a header does', () => {
    expect([inSeconds(new Date('2027-01-01T09:00:00.999Z')), inSeconds('2027-01-01T09:00:00Z'), inSeconds(undefined), inSeconds(''), inSeconds(new Date(Number.NaN))]).toEqual([NINE, NINE, undefined, undefined, undefined]);
  });
});

it.each([
  ['Fri, 1 Jan 2027 10:00:00 +0100', true],
  ['Fri, 1 Jan 2027 10:00:00 -0000', true],
  ['Fri, 1 Jan 2027 10:00:00 +0100 (Central European Time)', true],
  ['1 Jan 2027 10:00:00 GMT', true],
  ['1 Jan 2027 10:00:00 est', true],
  ['1 Jan 2027 10:00:00 Z', true],
  ['1 Jan 2027 10:00:00', false],
  ['2027-01-01 10:00', false],
])('a date of which the moment does not hang on the machine that reads it: %s is %s', (line, says) => {
  expect(saysItsTimeZone(mail(`Date: ${line}`))).toBe(says);
});

it('a long line of what looks like a time zone is read in no time', () => {
  const started = performance.now();
  for (const piece of ['+0000 (', '+0000', ' (a', '(', ' GMT (x']) saysItsTimeZone(mail(`Date: ${piece.repeat(60_000)}`));
  expect(performance.now() - started).toBeLessThan(2_000);
});

it('two emails are not one where both say when they were sent, and it is not the same moment', () => {
  expect([sentAtAnotherMoment(1, 2), sentAtAnotherMoment(1, 1), sentAtAnotherMoment(undefined, 2), sentAtAnotherMoment(1, undefined), sentAtAnotherMoment(undefined, undefined)]).toEqual([true, false, false, false, false]);
});

it('the key of one of several is made of the id as every key is, and of the moment', () => {
  for (const same of ['scan@printer', ' <scan@printer> ']) expect([naturalKeyHash(same), letterKeyHash(same, 100)]).toEqual([naturalKeyHash('<scan@printer>'), letterKeyHash('<scan@printer>', 100)]);
  expect(letterKeyHash('<scan@printer>', 100)).not.toBe(letterKeyHash('<scan@printer>', 101));
  expect(letterKeyHash('<scan@printer>', 100)).not.toBe(naturalKeyHash('<scan@printer>'));
});
