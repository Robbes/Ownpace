// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ANSWER A DUTCH TESTER READ IN ENGLISH (workplan 0136 T3, the web half).
 *
 * The managed Test button answers a typed address from its parts (#1227): a
 * status, a server's own words only when they came as an error document we
 * know, or what kind of failure it was, and a reference that finds the full
 * text in the log. That answer arrived as an English sentence in `reason`, and
 * the screens render `reason` for any code they do not know, so a Dutch tester
 * read *"Nothing answered at that address"* and *"That address is inside this
 * service's own network"* in English, and every refused face the same way.
 *
 * The API now keeps the parts beside its sentence, with the reference, and
 * the screens say them in the reader's language. What this holds:
 *
 * - every kind of failure reads in Dutch under `nl` and in English under
 *   `en`, and ends with the reference;
 * - a server's own words stay exactly as they came, in both languages;
 * - the parts win over the outcome code, which for a server that answered is
 *   still the probe's own;
 * - without a reference the parts are not an answer of the managed API's (the
 *   appliance, whose owner reads the full text, or a record stored before),
 *   and the screen shows the text it was given, as before;
 * - a refused face reads the same way on the connection card and the panels;
 * - the limit on tests is ours too, and reads in the reader's language;
 * - so is a data type the migration page will not add (UX sweep, 2026-10-17):
 *   the rule's English stays for the API, and its `code` reads in Dutch;
 * - and so is the measure's own sentence under a data type (2026-12-24), which
 *   a JMAP server that refused the password still said in English: `detailNl`
 *   beside `detail`, and for a Soverin mailbox not told apart `reasonNl`.
 */

import { describe, it, expect } from 'vitest';
import axios, { AxiosError, AxiosHeaders } from 'axios';
import type { ProbeOutcome, WhatHappenedAnswer } from '@openmig/shared';
import { probeText, qualificationEvidence, saidText } from './probe-text.ts';
import { STRINGS, type StringKey } from './strings.ts';
import { testsUnderWay, tooManyTests } from '../services/api.ts';
import { refusedKindWords } from './kind-refusal-words.ts';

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
const SABRE = 'Sabre\\DAV\\Exception\\NotAuthenticated — No public access';

describe('what happened at a typed address, in the reader’s language', () => {
  it.each<[string, WhatHappenedAnswer, string, string]>([
    [
      'a DAV server that sent something that is not an error document',
      { kind: 'answered', protocol: 'dav', status: 500, reference: REF },
      `The server answered 500 with something that is not a DAV, JMAP or IMAP error. Reference ${REF}.`,
      `De server antwoordde 500 met iets dat geen DAV-, JMAP- of IMAP-foutmelding is. Referentie ${REF}.`,
    ],
    [
      'a DAV server’s own error document',
      { kind: 'answered', protocol: 'dav', status: 401, providerWords: SABRE, reference: REF },
      `The server answered 401: ${SABRE}. Reference ${REF}.`,
      `De server antwoordde 401: ${SABRE}. Referentie ${REF}.`,
    ],
    [
      'a mail server’s NO, which has no status',
      { kind: 'answered', protocol: 'imap', providerWords: 'NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)', reference: REF },
      `The mail server answered: NO [AUTHENTICATIONFAILED] Invalid credentials (Failure). Reference ${REF}.`,
      `De mailserver antwoordde: NO [AUTHENTICATIONFAILED] Invalid credentials (Failure). Referentie ${REF}.`,
    ],
    [
      'a server that answered without a status or an error document',
      { kind: 'answered', protocol: 'jmap', reference: REF },
      `The server answered with something that is not a DAV, JMAP or IMAP error. Reference ${REF}.`,
      `De server antwoordde met iets dat geen DAV-, JMAP- of IMAP-foutmelding is. Referentie ${REF}.`,
    ],
    [
      'nothing that answered',
      { kind: 'unreachable', reference: REF },
      `Nothing answered at that address: name did not resolve, connection was refused, or a timeout. Check the host name and the port. Reference ${REF}.`,
      `Op dat adres antwoordde niets: de naam werd niet gevonden, de verbinding werd geweigerd, of er kwam een timeout. Controleer de hostnaam en de poort. Referentie ${REF}.`,
    ],
    [
      'a certificate that did not verify',
      { kind: 'certificate', reference: REF },
      `The server's certificate did not verify for that name, or has expired, so the test stopped before signing in. Reference ${REF}.`,
      `Het certificaat van de server kwam niet overeen of is verlopen, waardoor de test stopte voordat er werd ingelogd. Referentie ${REF}.`,
    ],
    [
      'an address inside our own network',
      { kind: 'insideOurNetwork', reference: REF },
      `We did not connect to that address. Enter an internet address of the server. Reference ${REF}.`,
      `Geen verbinding gemaakt met dat adres. Vul een internetadres van de server in. Referentie ${REF}.`,
    ],
    [
      'a server that sent more than a test reads',
      { kind: 'tooLarge', reference: REF },
      `The server sent far more than a test reads, so the test stopped. Check the address. If it is right, send us this reference. Reference ${REF}.`,
      `De server stuurde veel meer dan een test leest, dus de test is gestopt. Controleer het adres. Klopt het, stuur ons dan deze referentie. Referentie ${REF}.`,
    ],
    [
      'anything else',
      { kind: 'unknown', reference: REF },
      `The test failed, and what came back is not shown here. Check the address and the port. Reference ${REF}.`,
      `De test mislukte door onbekende reden. Controleer het adres en de poort. Referentie ${REF}.`,
    ],
  ])('%s', (_what, said, english, dutch) => {
    expect(saidText(en, said)).toBe(english);
    expect(saidText(nl, said)).toBe(dutch);
  });

  it('keeps a server’s own words exactly as they came, and stops a sentence they did not', () => {
    const said: WhatHappenedAnswer = { kind: 'answered', protocol: 'dav', status: 403, providerWords: 'accessNotConfigured — CalDAV API has not been used in project 1 before or it is disabled.', reference: REF };
    // The words end with their own stop, so none is added.
    expect(saidText(nl, said)).toBe(
      `De server antwoordde 403: accessNotConfigured — CalDAV API has not been used in project 1 before or it is disabled. Referentie ${REF}.`,
    );
  });
});

describe('the Test result: the parts first, and the text it was given without them', () => {
  const unreachable: WhatHappenedAnswer = { kind: 'unreachable', reference: REF };
  const reason = `Nothing answered at that address … Reference ${REF}.`;

  it('the parts win over the outcome code, which for a server that answered is the probe’s own', () => {
    const outcome: ProbeOutcome = { code: 'providerRefused' };
    const said: WhatHappenedAnswer = { kind: 'answered', protocol: 'dav', status: 500, reference: REF };
    expect(probeText(nl, outcome, 'The server answered 500 …', 'nl', said)).toMatch(/^De server antwoordde 500 /);
  });

  it('the new codes read in Dutch through the parts', () => {
    expect(probeText(nl, { code: 'unreachable' }, reason, 'nl', unreachable)).toMatch(/^Op dat adres antwoordde niets/);
    expect(
      probeText(nl, { code: 'insideOurNetwork' }, reason, 'nl', { kind: 'insideOurNetwork', reference: REF }),
    ).toMatch(/^Geen verbinding gemaakt met dat adres\./);
  });

  it('without a reference the parts are not ours to say: the appliance’s full text shows, as before', () => {
    const full = 'PROPFIND failed with status 500: Internal Server Error';
    const said: WhatHappenedAnswer = { kind: 'answered', protocol: 'dav', status: 500 };
    expect(saidText(nl, said)).toBeNull();
    expect(probeText(nl, { code: 'providerRefused' }, full, 'nl', said)).toBe(full);
    expect(probeText(nl, { code: 'providerRefused' }, full, 'nl')).toBe(full);
  });
});

describe('a face refused at a typed address', () => {
  const said: WhatHappenedAnswer = { kind: 'answered', protocol: 'dav', status: 500, reference: REF };
  const detail = `Unmeasured — the server answered 500 with something that is not a DAV, JMAP or IMAP error. Reference ${REF}.`;
  const record = { domains: { calendar: { answer: 'unknown' as const, reason: 'refused' as const, detail, said } } };

  it('reads in Dutch under nl, and as the server wrote it under en', () => {
    expect(qualificationEvidence(nl, record)).toEqual([
      `Agenda: Niet gemeten — de server antwoordde 500 met iets dat geen DAV-, JMAP- of IMAP-foutmelding is. Referentie ${REF}.`,
    ]);
    expect(qualificationEvidence(en, record)).toEqual([`Calendar: ${detail}`]);
  });

  it('a face stored before, or on the appliance, without a reference, shows its detail as before', () => {
    const { reference: _gone, ...parts } = said;
    const older = { domains: { calendar: { answer: 'unknown' as const, reason: 'refused' as const, detail: 'PROPFIND failed with status 500', said: parts } } };
    expect(qualificationEvidence(nl, older)).toEqual(['Agenda: PROPFIND failed with status 500']);
  });
});

describe('the limit on tests is ours, so it reads in the reader’s language', () => {
  const refusal = (status: number, error: string) =>
    new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
      status,
      statusText: '',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { error, reason: 'You have tested a lot of connections in the last hour. Wait a little, then test again.' },
    });

  it('a 429 too_many_tests is the limit, and nothing else is', () => {
    expect(axios.isAxiosError(refusal(429, 'too_many_tests'))).toBe(true);
    expect(tooManyTests(refusal(429, 'too_many_tests'))).toBe(true);
    expect(tooManyTests(refusal(429, 'too_many_reports'))).toBe(false);
    expect(tooManyTests(refusal(400, 'too_many_tests'))).toBe(false);
    expect(tooManyTests(new Error('too_many_tests'))).toBe(false);
    expect(tooManyTests(refusal(429, 'tests_under_way'))).toBe(false);
  });

  it('a 429 tests_under_way is the four at once, and nothing else is', () => {
    expect(testsUnderWay(refusal(429, 'tests_under_way'))).toBe(true);
    expect(testsUnderWay(refusal(429, 'too_many_tests'))).toBe(false);
    expect(testsUnderWay(refusal(400, 'tests_under_way'))).toBe(false);
    expect(testsUnderWay(new Error('tests_under_way'))).toBe(false);
  });

  it('has a sentence in both languages', () => {
    expect(en('probe.tooManyTests')).toBe(
      'You have tested too many connections in the last hour. Wait a little, then test again.',
    );
    expect(nl('probe.tooManyTests')).toBe('U hebt het afgelopen uur (te) veel verbindingen getest. Wacht even en test dan opnieuw.');
  });
});

describe('a data type the migration page will not add, in the reader’s language', () => {
  /**
   * The rule's `reason` is English developer prose for the API, its logs and
   * the appliance (*"A kind can only be added before cutover…"*, *"This
   * account MEASURED that it cannot carry 'task'…"*), and the data types
   * panel showed it as served on a Dutch screen. The rule says which refusal
   * it was in `code` now, and that is what the page says.
   */
  const SERVED = 'A kind can only be added before cutover. From cutover on, the old account no longer decides.';

  it('after the switch, in Dutch under nl and in English under en', () => {
    const refused = { reason: SERVED, code: 'after_cutover' as const };
    expect(refusedKindWords(nl, refused)).toEqual({
      text: 'Kan niet meer worden toegevoegd nu de overstap is begonnen. Start hiervoor een nieuwe migratie.',
      english: false,
    });
    expect(refusedKindWords(en, refused)).toEqual({
      text: 'Can no longer be added once the switch has started. Start a new migration for it.',
      english: false,
    });
  });

  it('a measured no, in Dutch under nl, naming the button the Accounts page has', () => {
    const refused = { reason: "This account MEASURED that it cannot carry 'task': …", code: 'measured_no' as const };
    expect(refusedKindWords(nl, refused)).toEqual({
      text: 'Een van de twee accounts gaf aan dit niet te kunnen bewaren. Is dat veranderd? Druk dan op Testen op de pagina Accounts.',
      english: false,
    });
    expect(nl('connections.test')).toBe('Testen');
    expect(en('connections.test')).toBe('Test');
  });

  it('without a code, the served English, said as English', () => {
    expect(refusedKindWords(nl, { reason: SERVED })).toEqual({ text: SERVED, english: true });
  });
});

describe('the measure’s own sentence under a data type (2026-12-24)', () => {
  const refused = {
    answer: 'unknown' as const,
    reason: 'refused' as const,
    detail: 'Not measured: the server did not accept this user name and password (it answered 401).',
    detailNl: 'Niet gemeten: de server accepteerde deze gebruikersnaam en dit wachtwoord niet (antwoord: 401).',
  };

  it('reads in the reader’s language, after the data type’s name in it', () => {
    const measured = { domains: { mail: refused, contact: refused } };
    expect(qualificationEvidence(en, measured, { locale: 'en' })).toEqual([
      `Email: ${refused.detail}`,
      `Contacts: ${refused.detail}`,
    ]);
    expect(qualificationEvidence(nl, measured, { locale: 'nl' })).toEqual([
      `E-mail: ${refused.detailNl}`,
      `Contacten: ${refused.detailNl}`,
    ]);
  });

  it('says the English of a record stored before it, rather than nothing', () => {
    const { detailNl: _none, ...older } = refused;
    expect(qualificationEvidence(nl, { domains: { mail: older } }, { locale: 'nl' })).toEqual([`E-mail: ${refused.detail}`]);
  });

  it('and so for why a Soverin mailbox could not be told apart', () => {
    const soverin = {
      kind: 'unknown' as const,
      reason: "Soverin's personal server refused this mailbox's login: 401 Unauthorized",
      reasonNl: 'De persoonlijke server van Soverin weigerde de inloggegevens van deze mailbox: 401 Unauthorized',
      measuredAt: '2026-12-24T10:00:00.000Z',
    };
    const said = (locale: 'en' | 'nl') => qualificationEvidence(locale === 'nl' ? nl : en, { domains: {}, soverin }, { locale })[0];
    expect(said('nl')).toBe(`${STRINGS.nl['probe.soverin.unknown']} ${soverin.reasonNl}`);
    expect(said('en')).toBe(`${STRINGS.en['probe.soverin.unknown']} ${soverin.reason}`);
    const { reasonNl: _none, ...older } = soverin;
    expect(qualificationEvidence(nl, { domains: {}, soverin: older }, { locale: 'nl' })[0]).toContain(soverin.reason);
  });
});
