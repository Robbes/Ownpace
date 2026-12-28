// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The qualification gate's three-state spine (workplan 0106 T3a): only a
 * well-formed MEASURED `no` constrains. Unknown never refuses, absence never
 * refuses, garbage never refuses — each pinned here, because the failure
 * mode this guards against is exactly the plausible-looking shortcut where
 * "not yes" quietly becomes "no" (the Soverin app-password lesson, again).
 */

import { describe, it, expect } from 'vitest';
import { measuredNoRefusal, qualifiedAnswerFor } from './qualification-gate.ts';

const QUALIFICATION = {
  domains: {
    mail: { answer: 'yes', detail: '12 folders visible.' },
    calendar: { answer: 'unknown', detail: 'Not measured: the probe was refused: 401.' },
    contact: {
      answer: 'no',
      detail: 'The session answered and does not advertise contacts.',
      detailNl: 'De server antwoordde, en zegt dat hij geen contacten aanbiedt.',
    },
    file: { answer: 'unknown', detail: 'No standard capability announces files.' },
  },
};

describe('qualifiedAnswerFor — the record in the wizard vocabulary', () => {
  it("maps 'email' onto the record's 'mail' answer", () => {
    expect(qualifiedAnswerFor(QUALIFICATION, 'email')).toEqual({
      answer: 'yes',
      detail: '12 folders visible.',
    });
  });

  it('answers undefined for a missing, null or malformed record — the same as unmeasured', () => {
    expect(qualifiedAnswerFor(undefined, 'contact')).toBeUndefined();
    expect(qualifiedAnswerFor(null, 'contact')).toBeUndefined();
    expect(qualifiedAnswerFor({ domains: 'garbage' }, 'contact')).toBeUndefined();
    expect(qualifiedAnswerFor({ domains: { contact: { answer: 'maybe' } } }, 'contact')).toBeUndefined();
  });
});

describe('measuredNoRefusal — only a measured no refuses', () => {
  it('refuses the measured-no domain, carrying the account’s own evidence and the remedy', () => {
    const msg = measuredNoRefusal(QUALIFICATION, ['email', 'contact'])!;
    expect(msg.en).toContain("'contact'");
    expect(msg.en).not.toContain("'email'");
    expect(msg.en).toContain('MEASURED');
    expect(msg.en).toContain('does not advertise contacts');
    expect(msg.en).toContain('test the connection again');
    // And in Dutch, with the evidence in Dutch (2026-12-24).
    expect(msg.nl).toBe(
      'Uit de laatste test van dit account blijkt dat het dit niet kan: contacten. De server antwoordde, en zegt dat ' +
        'hij geen contacten aanbiedt. Is het account sindsdien veranderd, test het dan opnieuw. Laat anders deze ' +
        'gegevenstypen weg.',
    );
  });

  it('quotes the English evidence in the Dutch where an older record holds no other', () => {
    const older = { domains: { contact: { answer: 'no', detail: 'It does not offer contacts.' } } };
    expect(measuredNoRefusal(older, ['contact'])!.nl).toContain('contacten. It does not offer contacts. Is het account');
    expect(measuredNoRefusal({ domains: { contact: { answer: 'no' } } }, ['contact'])!.nl).toContain(
      'Het account antwoordde dat het dit niet heeft.',
    );
  });

  it('never refuses on unknown — a refusal is never a no, and neither is silence', () => {
    expect(measuredNoRefusal(QUALIFICATION, ['calendar', 'file'])).toBeNull();
  });

  it('never refuses on a connection with NO stored record — unqualified is not disqualified', () => {
    expect(measuredNoRefusal(undefined, ['email', 'calendar', 'contact', 'file'])).toBeNull();
    expect(measuredNoRefusal(null, ['contact'])).toBeNull();
  });

  it('never refuses on a malformed record — garbage reads as unmeasured, not as a wall', () => {
    expect(measuredNoRefusal('not-an-object', ['contact'])).toBeNull();
    expect(measuredNoRefusal({ domains: { contact: { answer: 'nope' } } }, ['contact'])).toBeNull();
    expect(measuredNoRefusal({ wrong: 'shape' }, ['contact'])).toBeNull();
  });

  it('lists every measured-no domain in one sentence', () => {
    const q = {
      domains: {
        mail: { answer: 'no', detail: 'No mail capability.' },
        calendar: { answer: 'no', detail: 'No calendar capability.' },
        contact: { answer: 'yes', detail: '' },
        file: { answer: 'unknown', detail: '' },
      },
    };
    const msg = measuredNoRefusal(q, ['email', 'calendar', 'contact', 'file'])!;
    expect(msg.en).toContain("'email', 'calendar'");
    expect(msg.en).toContain('No mail capability.');
    expect(msg.en).toContain('No calendar capability.');
    expect(msg.nl).toContain("e-mail, agenda's. ");
  });
});
