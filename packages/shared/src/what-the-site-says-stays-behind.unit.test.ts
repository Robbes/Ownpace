// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT THE SITE SAYS STAYS BEHIND IS IN THE APP'S OWN LIST (workplan 0189 T18,
 * small finding c).
 *
 * The site's page *Known limitations* named six things a person cannot take
 * along that the app's list before *Start* did not:
 *
 *  1. a mailbox's filter rules, signatures and out-of-office replies;
 *  2. a calendar's colours and default notifications;
 *  3. a file's earlier versions, comments and stars, which the list said for
 *     Google Drive alone, and of versions only;
 *  4. single files somebody shares with you in Google Drive;
 *  5. two files with the same name in one folder of Google Drive;
 *  6. team folders in a business Dropbox.
 *
 * A person reads the site weeks before they start, or never. They read the
 * app's list at the moment they decide. So each is a row under *Does not
 * migrate* now, in the site's own sentences where a column holds them, for
 * the providers it is true of and the kind of data it is about: a migration
 * of mail alone is not told about files.
 *
 * `scripts/a-limitation-the-tester-can-read` holds that the site's page still
 * names each row, and `scripts/leaving-pages-say-what-the-app-says` that each
 * *Leaving…* page lists what its provider's migration is told here.
 */

import { describe, it, expect } from 'vitest';
import {
  SCOPE_MANIFEST,
  scopeManifestFor,
  scopeManifestWords,
  type ScopeFamily,
  type ScopeManifestEntry,
} from './scope-manifest.ts';

const row = (item: string): ScopeManifestEntry => {
  const found = SCOPE_MANIFEST.doesNotMigrate.filter((e) => e.item === item);
  expect(found, `${item}: not one row under Does not migrate`).toHaveLength(1);
  return found[0]!;
};

/** What a migration from these providers, of these kinds of data, is told stays behind. */
const told = (families: ScopeFamily[], domains: Parameters<typeof scopeManifestFor>[2]): string[] =>
  scopeManifestFor(SCOPE_MANIFEST, families, domains).doesNotMigrate.map((e) => e.item);

describe('the six, each for its providers and its kind of data', () => {
  it.each([
    ['Mailbox settings', ['google', 'microsoft', 'standards', 'imap'], ['email']],
    ['Calendar colours and notifications', ['google', 'microsoft', 'standards'], ['calendar']],
    ['Earlier versions and comments', ['google', 'microsoft', 'dropbox', 'box'], ['file']],
    ['Single files shared with you in Drive', ['google'], ['file']],
    ['Two files with the same name in one folder', ['google'], ['file']],
    ['Team folders in a business Dropbox', ['dropbox'], ['file']],
  ] as const)('%s', (item, families, domains) => {
    const entry = row(item);
    expect(entry.appliesTo).toEqual(families);
    expect(entry.domains).toEqual(domains);
  });

  it('the versions of a file are said once: the row for Google Drive alone is that row now', () => {
    expect(SCOPE_MANIFEST.doesNotMigrate.map((e) => e.item)).not.toContain('Revision history');
  });
});

describe('in the words of the site, in both languages', () => {
  const said = (item: string, locale: 'en' | 'nl') => scopeManifestWords(row(item), locale);

  it('a mailbox’s settings', () => {
    expect(said('Mailbox settings', 'en').detail).toBe('Filter rules, signatures and out-of-office replies do not come along.');
    expect(said('Mailbox settings', 'nl')).toMatchObject({
      item: 'Instellingen van uw mailbox',
      detail: 'Filterregels, handtekeningen en afwezigheidsberichten gaan niet mee.',
    });
    // What to do about it, in the fold.
    expect(said('Mailbox settings', 'en').more).toContain('You set these up again at your new provider.');
    expect(said('Mailbox settings', 'nl').more).toContain('U stelt dat bij uw nieuwe aanbieder opnieuw in.');
  });

  it('a calendar’s colours and notifications', () => {
    expect(said('Calendar colours and notifications', 'en').detail).toBe('The colours and the default notifications do not come along.');
    expect(said('Calendar colours and notifications', 'nl')).toMatchObject({
      item: 'Kleuren en meldingen van uw agenda',
      detail: 'De kleuren en de standaardmeldingen gaan niet mee.',
    });
  });

  it('a file’s earlier versions, comments and stars', () => {
    expect(said('Earlier versions and comments', 'en').detail).toBe(
      'A file arrives as it is now. Its earlier versions, comments and stars stay behind.',
    );
    expect(said('Earlier versions and comments', 'nl')).toMatchObject({
      item: 'Eerdere versies en opmerkingen',
      detail: 'Een bestand komt aan zoals het nu is. Eerdere versies, opmerkingen en sterren niet.',
    });
  });

  it('single files somebody shares in Google Drive, with the way round it', () => {
    expect(said('Single files shared with you in Drive', 'en').detail).toBe(
      'Ownpace does not see those. Put a copy in your own Drive, and it comes along.',
    );
    expect(said('Single files shared with you in Drive', 'nl')).toMatchObject({
      item: 'Losse bestanden die iemand in Drive met u deelt',
      detail: 'Die ziet Ownpace niet. Zet een kopie in uw eigen Drive, dan gaat die mee.',
    });
    // A shared folder can come along, and the fold names the screen's own two labels.
    expect(said('Single files shared with you in Drive', 'en').more).toContain('at Which files, choose Only one folder');
    expect(said('Single files shared with you in Drive', 'nl').more).toContain('kies bij Welke bestanden voor Alleen één map');
  });

  it('two files of one name, with what to do first', () => {
    expect(said('Two files with the same name in one folder', 'en').detail).toBe(
      'They cannot both come along. Rename one of them in your old account.',
    );
    expect(said('Two files with the same name in one folder', 'nl')).toMatchObject({
      item: 'Twee bestanden met dezelfde naam in één map',
      detail: 'Ze kunnen niet allebei mee. Geef er in uw oude account een van een andere naam.',
    });
  });

  it('team folders in a business Dropbox, with what to do first', () => {
    // What to do is the line, a column wide. Why is in the fold.
    expect(said('Team folders in a business Dropbox', 'en')).toMatchObject({
      detail: 'Not read. First put a copy of what you need in your own folder.',
      more: 'Ownpace was not built to read those, and it has not been tried.',
    });
    expect(said('Team folders in a business Dropbox', 'nl')).toMatchObject({
      item: 'Teammappen in een zakelijke Dropbox',
      detail: 'Worden niet gelezen. Zet eerst een kopie van wat u nodig hebt in uw eigen map.',
      more: 'Ownpace is niet gemaakt om die te lezen, en het is niet geprobeerd.',
    });
  });
});

describe('who is told what', () => {
  it('a Gmail migration is told about its mailbox’s settings, and about no file or calendar', () => {
    const rows = told(['google'], ['email']);
    expect(rows).toContain('Mailbox settings');
    for (const item of [
      'Calendar colours and notifications',
      'Earlier versions and comments',
      'Single files shared with you in Drive',
      'Two files with the same name in one folder',
    ]) {
      expect(rows, item).not.toContain(item);
    }
  });

  it('a Google Drive migration is told the three things about files', () => {
    const rows = told(['google'], ['file']);
    for (const item of [
      'Earlier versions and comments',
      'Single files shared with you in Drive',
      'Two files with the same name in one folder',
    ]) {
      expect(rows, item).toContain(item);
    }
    expect(rows).not.toContain('Mailbox settings');
    expect(rows).not.toContain('Team folders in a business Dropbox');
  });

  it('a Dropbox migration is told about team folders and versions, and nothing of Google’s', () => {
    const rows = told(['dropbox'], ['file']);
    expect(rows).toEqual(['Earlier versions and comments', 'Team folders in a business Dropbox']);
  });

  it('a Box migration is told about versions and comments', () => {
    expect(told(['box'], ['file'])).toEqual(['Earlier versions and comments']);
  });

  it('a mailbox on any mail server is told about its settings', () => {
    expect(told(['imap'], ['email'])).toEqual(['Trash and Spam', 'Mailbox settings']);
  });

  it('a Microsoft calendar is told about colours, and an Apple account about both', () => {
    expect(told(['microsoft'], ['calendar'])).toContain('Calendar colours and notifications');
    const apple = told(['standards'], ['email', 'calendar', 'contact']);
    expect(apple).toContain('Mailbox settings');
    expect(apple).toContain('Calendar colours and notifications');
  });
});

describe('the list says that it changed', () => {
  it('carries the day these rows joined it', () => {
    expect(SCOPE_MANIFEST.version >= '2026-12-29', SCOPE_MANIFEST.version).toBe(true);
  });
});
