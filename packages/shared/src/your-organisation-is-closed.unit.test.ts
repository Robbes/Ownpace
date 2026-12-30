// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * YOUR ORGANISATION IS CLOSED, AND A MAIL SAYS SO (workplan 0189 T22, finding
 * F34; the owner, 2026-12-29: *"ok, in that order"*, to three new mails, this
 * one second).
 *
 * The operator was mailed about a close since workplan 0144 T8, and nobody in
 * the organisation was. Whoever pressed *Yes, close it* read once what it
 * means. The others found it on the line at the top of the app. And from the
 * erasure on nobody can open the app, while the list of accesses that only
 * they can end is what they need most then.
 *
 * So the mail says what the app says on that page, in the app's own sentences,
 * which are held to it here. It adds who closed it. The days are the close's
 * own (`erasureTimelineText`), with each day in words.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { erasureTimeline, erasureTimelineText } from './erasure-timeline.ts';
import { renderEvent, type NotificationEvent } from './notifications.ts';

const PAGE = 'https://app.example.test/tenants';
const POLICY = 'https://ownpace.example.test/privacy';

/** Closed on 29 December, to be erased thirty days later. */
const closed = {
  kind: 'your_organisation_closed',
  organisation: 'Familie De Boer',
  closedBy: 'pat@example.invalid',
  windowDays: 30,
  erasedFrom: '28 January 2027',
  completes: 'We remove your data from the live service on 28 January 2027. So the erasure completes by 4 February 2027.',
  privacyPolicy: POLICY,
  access: [
    { heading: 'Settings → Devices', body: 'The app password still works.', where: 'your account' },
    { heading: 'Third-party apps', body: 'The consent still stands.', where: 'https://accounts.example.test' },
  ],
  url: PAGE,
} as const satisfies NotificationEvent;

const inDutch = {
  ...closed,
  erasedFrom: '28 januari 2027',
  completes: 'Wij verwijderen uw gegevens op 28 januari 2027 uit de actieve dienst. De verwijdering is daarmee voltooid op 4 februari 2027.',
  access: [{ heading: 'Instellingen → Apparaten', body: 'Het app-wachtwoord werkt nog.', where: 'uw account' }],
} as const satisfies NotificationEvent;

/** What the web app writes for a key, English and then Dutch. */
function inTheApp(key: string): string[] {
  const strings = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'apps', 'web', 'src', 'i18n', 'strings', 'organisation.ts'),
    'utf8',
  );
  return [...strings.matchAll(new RegExp(`'${key.replaceAll('.', '\\.')}':\\s+'([^']+)'`, 'g'))].map((m) => m[1]!);
}

describe('your organisation is closed (0189 T22)', () => {
  it('says that it is, by whom, until when it can be undone, and what is left to do: in English', () => {
    expect(renderEvent(closed, 'en')).toEqual({
      subject: 'Ownpace — Familie De Boer is closed',
      body: [
        'Organisation: Familie De Boer',
        'Closed by: pat@example.invalid',
        '',
        'This organisation is closed. Nothing is copied any more.',
        '',
        'You can reopen it until 28 January 2027. Your migrations then carry on. Until then you can still sign in, read, and download the reports of your migrations.',
        PAGE,
        '',
        'We remove your data from the live service on 28 January 2027. So the erasure completes by 4 February 2027.',
        '',
        'A few things stay longer. The privacy policy lists them in section 9.',
        POLICY,
        '',
        'What is at your old and your new provider stays where it is.',
        '',
        'Access that only you can end:',
        '  - Settings → Devices: The app password still works. (your account)',
        '  - Third-party apps: The consent still stands. (https://accounts.example.test)',
      ].join('\n'),
    });
  });

  it('and in Dutch', () => {
    expect(renderEvent(inDutch, 'nl')).toEqual({
      subject: 'Ownpace — Familie De Boer is gesloten',
      body: [
        'Organisatie: Familie De Boer',
        'Gesloten door: pat@example.invalid',
        '',
        'Deze organisatie is gesloten. Er wordt niets meer gekopieerd.',
        '',
        'Heropenen kan tot 28 januari 2027. Uw migraties gaan dan weer verder. Tot dan kunt u nog inloggen, lezen en de rapporten van uw migraties downloaden.',
        PAGE,
        '',
        'Wij verwijderen uw gegevens op 28 januari 2027 uit de actieve dienst. De verwijdering is daarmee voltooid op 4 februari 2027.',
        '',
        'Een paar dingen blijven langer staan. De privacyverklaring noemt ze in paragraaf 9.',
        POLICY,
        '',
        'Wat bij uw oude en uw nieuwe aanbieder staat, blijft daar staan.',
        '',
        'Toegang die alleen u kunt beëindigen:',
        '  - Instellingen → Apparaten: Het app-wachtwoord werkt nog. (uw account)',
      ].join('\n'),
    });
  });

  it('with a window of 0 it says that the data goes within the hour, for good, and offers no way back', () => {
    const atOnce = { ...closed, windowDays: 0 } as const;
    const en = renderEvent(atOnce, 'en').body;
    expect(en).toContain('\n\nIts data is erased within about an hour. You cannot undo this.\n\n');
    expect(en).not.toMatch(/reopen|sign in|download/);
    expect(en).not.toContain(PAGE);
    const nl = renderEvent({ ...inDutch, windowDays: 0 }, 'nl').body;
    expect(nl).toContain('\n\nDe gegevens worden binnen ongeveer een uur gewist. Dit kunt u niet ongedaan maken.\n\n');
    expect(nl).not.toMatch(/Heropenen|inloggen|downloaden/);
    expect(nl).not.toContain(PAGE);
  });

  it('leaves out who closed it, the way back’s address and the list, where there is none', () => {
    const { closedBy: _by, url: _url, ...rest } = closed;
    const { body } = renderEvent({ ...rest, access: [] }, 'en');
    expect(body).not.toMatch(/Closed by|undefined|Access that only you can end/);
    expect(body).not.toContain(PAGE);
    expect(body.split('\n').at(-1)).toBe('What is at your old and your new provider stays where it is.');
  });

  // The subject is a header, and a name can be typed by anybody (`organisation-name.ts`).
  it('names the organisation in the subject only by a name a mail may carry there', () => {
    const calledAfterAnAddress = { ...closed, organisation: 'pat@example.invalid' } as const;
    expect(renderEvent(calledAfterAnAddress, 'en').subject).toBe('Ownpace — your organisation is closed');
    expect(renderEvent(calledAfterAnAddress, 'nl').subject).toBe('Ownpace — uw organisatie is gesloten');
  });

  it('never sends its reader to the app to act', () => {
    for (const event of [closed, { ...closed, windowDays: 0 }] as const) {
      expect(renderEvent(event, 'en').body).not.toContain('Open the app to act on this');
      expect(renderEvent(event, 'nl').body).not.toContain('Open de app om te zien');
    }
  });

  it('says it in the sentences of the page it speaks of', () => {
    const until = inTheApp('tenants.closed.reopen.until').map((s, i) => s.replace('{when}', [closed, inDutch][i]!.erasedFrom));
    const heading = inTheApp('tenants.closed.heading');
    for (const [i, [locale, event]] of ([['en', closed], ['nl', inDutch]] as const).entries()) {
      const { body } = renderEvent(event, locale);
      expect(body).toContain(`${heading[i]}.`);
      expect(body).toContain(until[i]!);
      expect(body).toContain(inTheApp('tenants.close.untouched')[i]!);
      expect(body).toContain(inTheApp('tenants.close.longer')[i]!);
      expect(body).toContain(`${inTheApp('tenants.closed.theirs')[i]!}:`);
      // The page says there what to do first, and this mail is after it.
      expect(body).toContain(inTheApp('tenants.close.keep')[i]!.split('. ')[0]!);
    }
  });
});

describe('the days of an erasure, in words where a mail says them', () => {
  const timeline = erasureTimeline({ closedAt: new Date('2026-12-29T10:04:00Z'), windowDays: 30, backupRetentionDays: 7 });
  const inWords = (day: Date) => `<${day.toISOString().slice(0, 10)}>`;

  it('keeps the sentences and writes each day as it is asked to', () => {
    for (const locale of ['en', 'nl'] as const) {
      for (const alpha of [true, false]) {
        const plain = erasureTimelineText(timeline, locale, { alpha });
        const said = erasureTimelineText(timeline, locale, { alpha, day: inWords });
        expect(said).toBe(plain.replaceAll('2027-01-28', '<2027-01-28>').replaceAll('2027-02-04', '<2027-02-04>'));
        expect(said).toContain('<2027-01-28>');
        expect(said).toContain('<2027-02-04>');
      }
    }
  });
});
