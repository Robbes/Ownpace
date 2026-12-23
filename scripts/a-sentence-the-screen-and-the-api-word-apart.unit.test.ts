// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SENTENCE THE SCREEN AND THE API WORD APART (workplan 0136 T3).
 *
 * The managed API answers a Test at an address the tester typed in English,
 * in the result's `reason` and each refused face's `detail`, and keeps the
 * parts beside it, so the screen can say the same thing in its reader's
 * language. Under `en` the screen says it from the parts too. So one answer
 * has two English renderings: the API's, which a script, the smoke and the log
 * read, and the screen's. This holds that they are the same words, so a
 * sentence reworded on one side fails here, rather than the screen and the API
 * telling one tester two different things.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { log, type WhatHappened } from '@openmig/shared';
import type { AccountQualification, QualifiedDomain } from '@openmig/orchestration/account-qualification';
import { probeAnswers } from '../apps/api/src/probe-answer.ts';
import { probeText, qualificationEvidence, saidText } from '../apps/web/src/i18n/probe-text.ts';
import { STRINGS, type StringKey } from '../apps/web/src/i18n/strings.ts';

/** The screen's `t` under `en`, with the app's interpolation. */
const en = (key: StringKey, vars?: Readonly<Record<string, string | number>>): string =>
  STRINGS.en[key].replace(/\{(\w+)\}/g, (whole, name: string) => (vars && name in vars ? String(vars[name]) : whole));

/** One of each thing that can happen at a typed address. */
const HAPPENINGS: ReadonlyArray<[string, WhatHappened]> = [
  ['a server that sent something else', { kind: 'answered', protocol: 'dav', status: 500 }],
  ['a server’s own error document', { kind: 'answered', protocol: 'dav', status: 401, providerWords: 'Sabre\\DAV\\Exception\\NotAuthenticated — No public access' }],
  ['a mail server’s NO', { kind: 'answered', protocol: 'imap', providerWords: 'NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)' }],
  ['a JMAP server without a status', { kind: 'answered', protocol: 'jmap' }],
  ['nothing that answered', { kind: 'unreachable' }],
  ['a certificate that did not verify', { kind: 'certificate' }],
  ['an address inside our own network', { kind: 'insideOurNetwork' }],
  ['a server that sent more than a test reads', { kind: 'tooLarge' }],
  ['anything else', { kind: 'unknown' }],
];

beforeEach(() => {
  // The API logs the full text under the reference; nothing here reads it.
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the Test result: the API’s reason is the screen’s English', () => {
  it.each(HAPPENINGS)('%s', (_what, said) => {
    const answered = probeAnswers('testing a connection').result({
      ok: false,
      reason: 'the full text, which only the log keeps',
      outcome: { code: 'providerRefused' },
      said,
    });
    if (answered.ok) throw new Error('a refusal answered as a pass');
    expect(answered.said?.reference, 'the answer keeps the parts with the reference').toMatch(/^[0-9a-f]{8}$/);
    expect(saidText(en, answered.said)).toBe(answered.reason);
  });
});

describe('a refused face: the API’s detail is the screen’s English line', () => {
  const unasked: QualifiedDomain = { answer: 'unknown', reason: 'notAskable', detail: 'This connection carries no mail server address.' };

  it.each(HAPPENINGS)('%s', (_what, said) => {
    const face: QualifiedDomain = { answer: 'unknown', reason: 'refused', detail: 'the full text', said };
    const measured: AccountQualification = {
      domains: { mail: unasked, calendar: face, contact: unasked, file: unasked, task: unasked },
    };
    const answered = probeAnswers('testing a connection').qualification(measured);
    expect(answered.domains.calendar.said?.reference).toMatch(/^[0-9a-f]{8}$/);
    expect(qualificationEvidence(en, answered)).toContain(`Calendar: ${answered.domains.calendar.detail}`);
  });
});

describe('a sign-in the server turned down: both say it plainly first, in the same words (2026-12-23)', () => {
  const refusals = HAPPENINGS.filter(([, said]) => said.kind === 'answered');

  it.each(refusals)('%s', (_what, said) => {
    const answers = probeAnswers('testing a connection');
    const result = answers.result({
      ok: false,
      reason: 'the full text, which only the log keeps',
      outcome: { code: 'providerRefused' },
      refusedLogin: true,
      said,
    });
    if (result.ok) throw new Error('a refusal answered as a pass');
    expect(probeText(en, result.outcome, result.reason, 'en', result.said, result.plain, result.refusedLogin)).toBe(
      result.reason,
    );
    expect(result.reason, 'the plain sentence went missing on both sides at once').not.toBe(
      saidText(en, result.said),
    );

    const face: QualifiedDomain = { answer: 'unknown', reason: 'refused', detail: 'the full text', refusedLogin: true, said };
    const unasked: QualifiedDomain = { answer: 'unknown', reason: 'notAskable', detail: 'Not asked.' };
    const measured = answers.qualification({
      domains: { mail: unasked, calendar: face, contact: unasked, file: unasked, task: unasked },
    });
    expect(qualificationEvidence(en, measured)).toContain(`Calendar: ${measured.domains.calendar.detail}`);
  });
});
