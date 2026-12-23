// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REFUSED PASSWORD READ AS A STATUS CODE (2026-12-23).
 *
 * A member mistyped a password and pressed Test, and read *"The server
 * answered 401: Sabre\DAV\Exception\NotAuthenticated — …"* or *"The mail
 * server answered: NO [AUTHENTICATIONFAILED] …"*. The plain sentence existed:
 * a person typing the same password on a grant link read *"… did not accept
 * this password. Check it and try again."* The probe marked the refusal for
 * that page (`refusedLogin`, workplan 0174 D4), and nothing of a member's read
 * the mark.
 *
 * Now a member's Test says it plainly first, in the reader's language, and
 * the server's own words follow as they came (`docs/i18n-prose-boundary.md`:
 * beside the finding, never instead of it). What this holds:
 *
 * - every way a Test can carry the refusal: a typed address said from its
 *   parts, a JMAP server's status, a mail server's line passed on as it came;
 * - on a data type's line too, since a mailbox can have a login of its own
 *   beside a calendar that connected;
 * - it says *sign-in details*, not *password*: the same mark comes back for a
 *   token, where there is no password to check;
 * - and it is not said where a better sentence of ours stands already
 *   (Apple's, a provider's own service), nor for any other failure.
 */

import { describe, it, expect } from 'vitest';
import { REFUSED_LOGIN, type ProbeOutcome, type WhatHappenedAnswer } from '@openmig/shared';
import { probeText, qualificationEvidence } from './probe-text.ts';
import { STRINGS, type StringKey } from './strings.ts';

/** A `t` bound to one locale, with the same interpolation the app uses. */
const translator =
  (locale: 'en' | 'nl') =>
  (key: StringKey, vars?: Readonly<Record<string, string | number>>): string =>
    STRINGS[locale][key].replace(/\{(\w+)\}/g, (whole, name: string) =>
      vars && name in vars ? String(vars[name]) : whole,
    );

const en = translator('en');
const nl = translator('nl');

const REF = '1a2b3c4d';
const EN = 'The server did not accept these sign-in details. Check them and test again.';
const NL = 'De server accepteerde deze inloggegevens niet. Controleer ze en test opnieuw.';
const NO = 'NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)';
const theirs: ProbeOutcome = { code: 'providerRefused' };

describe('the sentence itself', () => {
  it('is one pair, and names no password: a token is refused with the same mark', () => {
    expect(REFUSED_LOGIN).toEqual({ en: EN, nl: NL });
    expect(`${EN} ${NL}`).not.toMatch(/password|wachtwoord/i);
  });
});

describe('a member’s Test, refused for its sign-in', () => {
  it.each<[string, WhatHappenedAnswer, string, string]>([
    [
      'a mail server',
      { kind: 'answered', protocol: 'imap', providerWords: NO, reference: REF },
      `The mail server answered: ${NO}. Reference ${REF}.`,
      `De mailserver antwoordde: ${NO}. Referentie ${REF}.`,
    ],
    [
      'a DAV server',
      { kind: 'answered', protocol: 'dav', status: 401, reference: REF },
      `The server answered 401 with something that is not a DAV, JMAP or IMAP error. Reference ${REF}.`,
      `De server antwoordde 401 met iets dat geen DAV-, JMAP- of IMAP-foutmelding is. Referentie ${REF}.`,
    ],
  ])('at a typed address, %s: ours first, then its answer', (_what, said, english, dutch) => {
    expect(probeText(en, theirs, 'the served English', 'en', said, undefined, true)).toBe(`${EN} ${english}`);
    expect(probeText(nl, theirs, 'the served English', 'nl', said, undefined, true)).toBe(`${NL} ${dutch}`);
  });

  it('a JMAP server: ours first, then the address and the status', () => {
    const outcome: ProbeOutcome = { code: 'targetStatus', url: 'https://mail.example.org/.well-known/jmap', status: 401 };
    expect(probeText(en, outcome, 'x', 'en')).toBe(
      `${EN} The server at https://mail.example.org/.well-known/jmap answered 401.`,
    );
    expect(probeText(nl, outcome, 'x', 'nl')).toBe(
      `${NL} De server op https://mail.example.org/.well-known/jmap antwoordde 401.`,
    );
    // Any other status is about the address, and still says so.
    expect(probeText(nl, { ...outcome, status: 404 }, 'x', 'nl')).toBe(
      'De server op https://mail.example.org/.well-known/jmap antwoordde 404. Controleer de host en poort van het doel.',
    );
  });

  it('a mail server at an address of the provider’s own: its line passes as it came, after ours', () => {
    // Gmail with an app password: the host is not typed, so the line is not
    // said from its parts, and it reached the screen alone.
    const line = `The IMAP server refused: ${NO}`;
    expect(probeText(nl, theirs, line, 'nl', undefined, undefined, true)).toBe(`${NL} ${line}`);
    expect(probeText(en, theirs, line, 'en', undefined, undefined, true)).toBe(`${EN} ${line}`);
  });

  it('a data type refused beside others that connected says it on its own line', () => {
    const said: WhatHappenedAnswer = { kind: 'answered', protocol: 'imap', providerWords: NO, reference: REF };
    const record = {
      domains: {
        calendar: { answer: 'yes' as const, detail: '2 calendars visible.', count: 2, unit: 'calendar' as const },
        mail: { answer: 'unknown' as const, reason: 'refused' as const, detail: 'x', refusedLogin: true as const, said },
      },
    };
    expect(qualificationEvidence(nl, record, { locale: 'nl' })).toEqual([
      `E-mail: Niet gemeten — de server accepteerde deze inloggegevens niet. Controleer ze en test opnieuw. De mailserver antwoordde: ${NO}. Referentie ${REF}.`,
    ]);
    expect(qualificationEvidence(en, record, { locale: 'en' })).toEqual([
      `Email: Unmeasured — the server did not accept these sign-in details. Check them and test again. The mail server answered: ${NO}. Reference ${REF}.`,
    ]);
  });
});

describe('where it is not said', () => {
  it('Apple’s refusal keeps our own sentence, which says what to make instead', () => {
    const refusal = { code: 'credentials_missing' as const, fields: ['password'], en: 'Make an app-specific password.', nl: 'Maak een app-specifiek wachtwoord.' };
    expect(probeText(nl, { code: 'credentialsRefused', refusal }, 'x', 'nl', undefined, undefined, true)).toBe(refusal.nl);
  });

  it('a provider’s own service says it in its own sentence already', () => {
    const plain = { kind: 'answered' as const, provider: 'Dropbox', status: 401 };
    expect(probeText(nl, theirs, 'x', 'nl', undefined, plain, true)).toBe(
      'Dropbox antwoordde 401: de aanmelding is niet aanvaard.',
    );
  });

  it('a server that is down, or that refused something else, says nothing of the sign-in', () => {
    const down: WhatHappenedAnswer = { kind: 'unreachable', reference: REF };
    const forbidden: WhatHappenedAnswer = { kind: 'answered', protocol: 'dav', status: 403, reference: REF };
    for (const said of [down, forbidden]) {
      expect(probeText(nl, theirs, 'x', 'nl', said)).not.toContain('inloggegevens');
    }
    expect(probeText(nl, theirs, 'invalid_client', 'nl')).toBe('invalid_client');
  });
});
