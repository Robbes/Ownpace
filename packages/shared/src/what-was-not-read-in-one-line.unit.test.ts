// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT WAS NOT READ, IN ONE SHORT LINE EACH (the owner, 2027-01-01). The
 * Sharing page of a Microsoft account showed a yellow box with three long
 * paragraphs that said one thing three times, and told somebody whose migration
 * was finished to note it *before you switch over*. The page's title and its
 * closing line say those things now, once. So a line may say neither: it is
 * what was not read, and where somebody finds it.
 */

import { describe, expect, it } from 'vitest';
import {
  DROPBOX_SHARING_TO_ALLOW,
  DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE,
  calendarSharingLine,
  fileSharingLine,
  mailboxAccessLine,
  sharingLinesOf,
  whyNotRead,
  withItsLine,
  withWhatHelps,
  type NotReadLine,
  type SharingSource,
} from './sharing-not-read.ts';
import { fileRole, fileShareIn } from './file-shares.ts';

const LINES: ReadonlyArray<NotReadLine> = [
  ...(['outlook', 'exchange', 'gmail', 'oldProvider'] as const).map(mailboxAccessLine),
  ...(['outlook', 'googleCalendar', 'oldProvider', 'again', 'withdrawn'] as const).map((at) => calendarSharingLine(at)),
  fileSharingLine(),
  ...['OneDrive', 'Google Drive', 'Dropbox', 'Box'].flatMap((place) => [
    fileSharingLine(place),
    fileSharingLine(place, 'again'),
    fileSharingLine(place, 'withdrawn'),
    fileSharingLine(place, 'gone'),
    fileSharingLine(place, { moreThan: 500 }),
  ]),
];

describe('a line on the Sharing page', () => {
  it('of a Microsoft account with its own sign-in is in the words that were decided', () => {
    expect(mailboxAccessLine('outlook')).toEqual({
      about: 'mailbox',
      en: "Who else could open your mailbox or send from it. Outlook's settings say so.",
      nl: 'Wie uw postvak nog meer kon openen of eruit kon verzenden. Dat staat in de instellingen van Outlook.',
    });
    expect(calendarSharingLine('outlook')).toEqual({
      about: 'calendar',
      en: "Who you shared each calendar with. Outlook's settings say so.",
      nl: 'Met wie u elke agenda deelde. Dat staat in de instellingen van Outlook.',
    });
    expect(fileSharingLine('OneDrive')).toEqual({
      about: 'drive_item',
      en: 'Who you shared files and folders with in OneDrive.',
      nl: 'Met wie u bestanden en mappen deelde in OneDrive.',
    });
  });

  it('of a Dropbox that may not be read yet says what to do, in the words that were decided', () => {
    expect(DROPBOX_SHARING_TO_ALLOW).toEqual({
      about: 'drive_item',
      en: 'Ownpace may not read yet who you share with in Dropbox. Allow it under Accounts, and read it again here afterwards.',
      nl: 'Ownpace mag nog niet lezen met wie u deelt in Dropbox. Geef daar toestemming voor bij Accounts, en lees het hier daarna opnieuw in.',
    });
    // The appliance has no page of that name, and a Dropbox app of its own.
    for (const said of [DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE.en, DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE.nl]) {
      expect(said).not.toContain('Accounts');
      expect(said).toContain('sharing.read');
    }
  });

  it('never says what the page’s title and its closing line say already', () => {
    for (const { en, nl } of LINES) {
      expect(en).not.toMatch(/switch over|by hand|not read by Ownpace|nothing was looked at|stops working/i);
      expect(nl).not.toMatch(/overstap|noteer|leest Ownpace niet|niets bekeken|werkt .* niet meer/i);
    }
  });

  it('is short, without a dash or a semicolon, and says u hebt (VOICE.md)', () => {
    for (const { en, nl } of [...LINES, DROPBOX_SHARING_TO_ALLOW, DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE]) {
      for (const text of [en, nl]) {
        expect(text).not.toMatch(/[\u2013\u2014;]/);
        for (const sentence of text.split(/(?<=\.)\s/)) expect(sentence.split(' ').length, sentence).toBeLessThanOrEqual(25);
      }
      expect(nl).not.toMatch(/\bu heeft\b|\bje\b|^Kon\b/);
    }
  });

  it('is about one kind of data, so that a page can leave out what its migration does not copy', () => {
    expect(new Set(LINES.map(({ about }) => about))).toEqual(new Set(['mailbox', 'calendar', 'drive_item']));
    expect(LINES.filter(({ about }) => about === 'mailbox').every(({ nl }) => nl.includes('postvak'))).toBe(true);
    expect(LINES.filter(({ about }) => about === 'calendar').every(({ nl }) => nl.includes('agenda'))).toBe(true);
    expect(LINES.filter(({ about }) => about === 'drive_item').every(({ nl }) => nl.includes('bestanden en mappen'))).toBe(true);
  });
});

describe('the three lines of one kind of account', () => {
  const OWN: Readonly<Record<SharingSource, readonly string[]>> = {
    microsoft: ['Exchange', 'Outlook', 'OneDrive'],
    microsoftAccount: ['Outlook', 'OneDrive'],
    google: ['Gmail', 'Google'],
    dropbox: ['Dropbox'],
    box: ['Box'],
    other: [],
  };
  const NAMES = ['Exchange', 'Outlook', 'OneDrive', 'Gmail', 'Google', 'Dropbox', 'Box'];

  it.each(Object.keys(OWN) as SharingSource[])('of %s name its own provider and no other', (source) => {
    const { mailbox, calendars, files } = sharingLinesOf(source);
    expect([mailbox.about, calendars.about, files.about]).toEqual(['mailbox', 'calendar', 'drive_item']);
    for (const language of ['en', 'nl'] as const) {
      const said = [mailbox, calendars, files].map((l) => l[language]).join(' ');
      expect(NAMES.filter((name) => new RegExp(`\\b${name}\\b`).test(said)).sort()).toEqual([...OWN[source]].sort());
    }
  });

  it('say why the two that could have been read were not, where that is known', () => {
    const { mailbox, calendars, files } = sharingLinesOf('google', 'withdrawn');
    expect(calendars.nl).toBe('Met wie u elke agenda deelde. De toestemming om dat te lezen is ingetrokken.');
    expect(files.en).toBe('Who you shared files and folders with in Google Drive. The permission to read it was withdrawn.');
    // Nobody is ever asked who else could open a mailbox, so nothing was withdrawn there.
    expect(mailbox).toEqual(sharingLinesOf('google').mailbox);
  });

  it('go on what was not read, and never over a line that says more, nor on a list', () => {
    const { files } = sharingLinesOf('dropbox');
    const again = fileSharingLine('Dropbox', 'again');
    expect(withItsLine({ kind: 'not_discoverable', reason: 'r' }, files)).toEqual({ kind: 'not_discoverable', reason: 'r', line: files });
    expect(withItsLine({ kind: 'not_discoverable', reason: 'r', line: again }, files)).toMatchObject({ line: again });
    // A list says what it is about, so that it can take the last one's place.
    expect(withItsLine({ kind: 'listed', grants: [] }, files)).toEqual({ kind: 'listed', grants: [], about: 'drive_item' });
  });
});

describe('a file’s right that no press may make again', () => {
  it('says why behind the old provider’s word, and is read apart again', () => {
    expect(fileRole('editor')).toBe('editor');
    expect(fileRole('editor', 'group')).toBe('editor (group)');
    expect(fileRole('viewer', 'name', 'partly')).toBe('viewer (no address, not all of it)');
    expect(fileShareIn('editor')).toEqual({ word: 'editor', marks: [] });
    expect(fileShareIn('viewer (no address, not all of it)')).toEqual({ word: 'viewer', marks: ['name', 'partly'] });
    for (const mark of ['group', 'domain', 'name', 'elsewhere', 'partly', 'twins'] as const) expect(fileShareIn(fileRole('reader', mark))).toEqual({ word: 'reader', marks: [mark] });
    // A word with brackets of its own is that word.
    expect(fileShareIn('reader (not answered)')).toEqual({ word: 'reader (not answered)', marks: [] });
  });
});

describe('a sign-in that has ended', () => {
  const ended = { kind: 'not_discoverable', reason: 'invalid_grant', needs: 'signIn' } as const;
  const said = (where: Parameters<typeof withWhatHelps>[2]) => withWhatHelps(ended, 'calendar', where) as { line?: NotReadLine; connectionId?: string };

  it('says to connect again under Accounts, by the words on its buttons, and which account it is', () => {
    const { line, connectionId } = said({ account: 'an-account' });
    expect(connectionId).toBe('an-account');
    expect(line).toMatchObject({ about: 'calendar', en: expect.stringMatching(/expired.*Reconnect or Replace credentials/), nl: expect.stringMatching(/verlopen.*Opnieuw verbinden of Inloggegevens vervangen/) });
  });

  it('names no page that the edition does not have, and no button where somebody signed in through a link', () => {
    for (const { line, connectionId } of [said('appliance'), said({ account: undefined })]) {
      expect(connectionId).toBeUndefined();
      expect(`${line!.en} ${line!.nl}`).not.toMatch(/Accounts|Reconnect|Opnieuw verbinden/);
    }
  });

  it('leaves a list, and every other reason, as it came', () => {
    for (const listing of [{ kind: 'listed', grants: [] }, { kind: 'not_discoverable', reason: 'r' }] as const) {
      expect(withWhatHelps(listing, 'drive_item', { account: 'an-account' })).toEqual(listing);
    }
  });
});

/**
 * *TRY AGAIN LATER* ONLY WHERE THAT HELPS. It was said of every failure, also of
 * a sign-in that somebody took back, and then later is as now.
 */
describe('why a reading failed', () => {
  const answered = (status: number, words = 'some words') => Object.assign(new Error(words), { status });
  it.each([
    ['a server with a fault of its own', answered(503)],
    ['one that asks to be asked less', answered(429)],
    ['one that took too long', answered(408)],
    ['one that is not there', Object.assign(new Error('fetch failed'), { cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }) })],
    ['Google’s own word for too many questions', answered(403, '{"error":{"errors":[{"reason":"rateLimitExceeded"}]}}')],
  ])('is one that passes: %s', (_what, thrown) => {
    expect(whyNotRead(thrown)).toBe('again');
  });

  it.each([
    ['a refused sign-in', answered(401)],
    ['one that was taken back', new Error('Google refused the token request (400): {"error":"invalid_grant","error_description":"Token has been expired or revoked."}')],
  ])('is one to sign in for again: %s', (_what, thrown) => {
    expect(whyNotRead(thrown)).toBe('signIn');
  });

  it('is else what the old account said, cut off where that goes on for long', () => {
    expect(whyNotRead(answered(403, 'this team does not allow it'))).toEqual({ said: 'this team does not allow it' });
    expect(whyNotRead(answered(404, 'x'.repeat(900)))).toEqual({ said: `${'x'.repeat(300)}…` });
    expect(fileSharingLine('Dropbox', { said: 'no' })).toMatchObject({
      en: 'Who you shared files and folders with in Dropbox. The answer was: no',
      nl: 'Met wie u bestanden en mappen deelde in Dropbox. Het antwoord was: no',
    });
  });

  /** The address that we asked filled all of a line, and what Google answered was cut off behind it. */
  it('never has the address in it that we asked', () => {
    const address = `https://www.googleapis.com/drive/v3/files?q=${'x'.repeat(400)}`;
    const thrown = Object.assign(new Error(`Drive API 403 for ${address}: not here`), { status: 403 });
    expect(whyNotRead(thrown)).toEqual({ said: 'Drive API 403 for … not here' });
    expect(whyNotRead(Object.assign(thrown, { said: `Not here. See ${address}` }))).toEqual({ said: 'Not here. See …' });
  });
});
