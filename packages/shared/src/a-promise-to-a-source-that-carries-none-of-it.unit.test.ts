// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PROMISE TO A SOURCE THAT CARRIES NONE OF IT (workplan 0013, 2026-10-16).
 *
 * *What migrates, and what does not* is filtered by the source's family, and a
 * row with no `appliesTo` is shown to every family. Until 2026-10-16 four rows
 * had none: Email, Calendar, Contacts and *Mail with no Message-ID*. So a
 * Dropbox migration, a Box migration and a Takeout export of photos were each
 * confirmed under
 *
 *     Email — Every folder, Sent, Drafts and Archive included, with flags,
 *     tags and dates.
 *
 * while the code reads files and nothing else from all three
 * (`SOURCE_TYPE_DOMAINS`: `dropbox`, `box` and `archive` are `['file']`, the
 * archive's by owner decision D5).
 *
 * And the other way round: the code reads Microsoft To Do (`graph-todo-source`)
 * and Apple Reminders (task lists in the calendar account), and the only Tasks
 * row on the screen was Google's. A Microsoft or Apple migration with Tasks
 * ticked was told nothing about them.
 *
 * So this holds each data row to the families whose sources carry that data,
 * read from the code's own tables rather than typed again here: a family that
 * carries a type has its row, and a family that does not is never shown one.
 */

import { describe, it, expect } from 'vitest';
import {
  SCOPE_MANIFEST,
  SCOPE_FAMILIES,
  scopeFamilyOf,
  scopeFamilyOfConnectionKind,
  scopeFamilyOfSourceCard,
  scopeManifestFor,
  type ScopeFamily,
  type ScopeManifestEntry,
} from './scope-manifest.ts';
import { SOURCE_TYPE_DOMAINS, type WizardSourceType } from './target-domains.ts';
import { connectableTypes } from './credential-fields.ts';
import { DISCOVERY_DOMAINS, type DiscoveryDomain } from './discovery.ts';

const COLUMNS = ['migrates', 'partial', 'doesNotMigrate'] as const;

const rowsOf = (families: ReadonlyArray<ScopeFamily>): ScopeManifestEntry[] => {
  const scoped = scopeManifestFor(SCOPE_MANIFEST, families);
  return COLUMNS.flatMap((c) => [...scoped[c]]);
};

/**
 * The cards with no row in `SOURCE_TYPE_DOMAINS`, because what they read is the
 * protocol's: one mailbox's mail (`docs/guides/en/imap.md`, and
 * `microsoft.md`'s *"Both cards read one mailbox's mail"*). The same three the
 * site's guard names (`leaving-pages-say-what-the-app-says`).
 */
const MAIL_ONLY = ['imap', 'graph', 'oauth2'];

/** What a source card carries, as the app decides it. */
const carries = (card: string): ReadonlyArray<DiscoveryDomain> =>
  SOURCE_TYPE_DOMAINS[card as WizardSourceType] ?? (MAIL_ONLY.includes(card) ? ['email'] : []);

/** The data a row is about, by its English item: the rows that promise one type each. */
const ROW_DOMAIN: Readonly<Record<string, DiscoveryDomain>> = {
  Email: 'email',
  'Mail without a message identifier': 'email',
  Calendar: 'calendar',
  Contacts: 'contact',
  Tasks: 'task',
  // What a mailbox or a calendar list leaves behind or changes (2026-12-23),
  // for exactly the families that carry one.
  'Trash and Spam': 'email',
  'Shared calendars': 'calendar',
};

/** The families a row is shown to: its `appliesTo`, or every family where it has none. */
const familiesOf = (entry: ScopeManifestEntry): ReadonlyArray<ScopeFamily> => entry.appliesTo ?? SCOPE_FAMILIES;

describe('each data row is shown to the families whose sources carry that data', () => {
  it('knows what every source card carries, and its family', () => {
    for (const card of connectableTypes('source')) {
      expect(carries(card).length, `${card}: this guard does not know what the card reads`).toBeGreaterThan(0);
      expect(scopeFamilyOfSourceCard(card), `${card}: no family`).toBeDefined();
    }
  });

  it.each(['email', 'calendar', 'contact', 'task'] as const)(
    'shows a %s row to exactly the families that carry it',
    (domain) => {
      const carrying = new Set(
        connectableTypes('source')
          .filter((card) => carries(card).includes(domain))
          .map((card) => scopeFamilyOfSourceCard(card)!),
      );
      const items = Object.entries(ROW_DOMAIN).filter(([, d]) => d === domain).map(([item]) => item);
      for (const item of items) {
        const rows = COLUMNS.flatMap((c) => SCOPE_MANIFEST[c].filter((e) => e.item === item));
        expect(rows.length, `no "${item}" row`).toBeGreaterThan(0);
        const shownTo = new Set(rows.flatMap(familiesOf));
        expect([...shownTo].sort(), `"${item}" is shown to`).toEqual([...carrying].sort());
      }
    },
  );

  it('shows the Files rows to every family that carries files', () => {
    const carrying = new Set(
      connectableTypes('source')
        .filter((card) => carries(card).includes('file'))
        .map((card) => scopeFamilyOfSourceCard(card)!),
    );
    const shownTo = new Set(SCOPE_MANIFEST.migrates.filter((e) => e.item === 'Files').flatMap(familiesOf));
    for (const family of carrying) expect(shownTo, `${family} carries files`).toContain(family);
  });
});

describe('a files-only source is told about files only', () => {
  it.each([
    ['Dropbox', scopeFamilyOfConnectionKind('dropbox')],
    ['Box', scopeFamilyOfConnectionKind('box')],
    ['a Takeout export', scopeFamilyOfConnectionKind('archive')],
  ])('%s: no Email, Calendar, Contacts or Tasks row', (_name, family) => {
    expect(family).toBeDefined();
    const items = rowsOf([family!]).map((e) => e.item);
    for (const item of Object.keys(ROW_DOMAIN)) expect(items, item).not.toContain(item);
    expect(items).toContain('Files');
  });
});

/**
 * An IMAP server holds mail and nothing else (2026-10-16). The IMAP card, the
 * `imap` connection kind and the appliance's `imap-oauth2` type shared the
 * `standards` family with an Apple account, so a migration from a bare IMAP
 * server was shown Calendar, Contacts, Files and Apple's Tasks rows it can
 * never carry.
 */
describe('a mail-only source is told about mail only', () => {
  const MAIL_ROWS = ['Email', 'Mail without a message identifier'];
  const NOT_MAIL = ['Calendar', 'Contacts', 'Tasks', 'Files'];

  it.each([
    ['the IMAP card', scopeFamilyOfSourceCard('imap')],
    ['the imap connection kind', scopeFamilyOfConnectionKind('imap')],
    ['the appliance’s imap-oauth2 type', scopeFamilyOf('imap-oauth2')],
  ])('%s: Email and mail without an identifier, and no Calendar, Contacts, Tasks or Files row', (_name, family) => {
    expect(family).toBeDefined();
    const items = rowsOf([family!]).map((e) => e.item);
    for (const item of MAIL_ROWS) expect(items, item).toContain(item);
    for (const item of NOT_MAIL) expect(items, item).not.toContain(item);
  });

  it.each([
    ['the Apple card', scopeFamilyOfSourceCard('apple')],
    ['the apple connection kind', scopeFamilyOfConnectionKind('apple')],
  ])('%s keeps its mail, calendar, contacts and Reminders rows', (_name, family) => {
    expect(family).toBeDefined();
    const items = rowsOf([family!]).map((e) => e.item);
    for (const item of [...MAIL_ROWS, 'Calendar', 'Contacts', 'Tasks']) expect(items, item).toContain(item);
  });

  it('shows an appliance with an IMAP and a calendar source what it showed before', () => {
    // An Apple account on the appliance is three mappings, `imap-oauth2`,
    // `caldav` and `carddav`; the confirm page shows the union of their rows.
    const families = [scopeFamilyOf('imap-oauth2')!, scopeFamilyOf('caldav')!];
    expect(rowsOf(families)).toEqual(rowsOf([scopeFamilyOf('caldav')!]));
  });
});

describe('tasks, for each source that reads them', () => {
  const tasks = (family: ScopeFamily) => rowsOf([family]).filter((e) => e.item === 'Tasks');

  it('tells a Microsoft migration about Microsoft To Do, in both languages', () => {
    const rows = tasks(scopeFamilyOfConnectionKind('microsoft')!);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.detail).toMatch(/^Microsoft To Do:/);
    expect(rows[0]!.nl?.detail).toMatch(/^Microsoft To Do:/);
    // Said where something stays behind.
    expect(rows[0]!.more).toMatch(/attached to a task do not come across/);
    expect(rows[0]!.nl?.more).toMatch(/komen niet mee/);
  });

  it('tells an Apple migration about its Reminders, and links the guide that says the rest', () => {
    const rows = tasks(scopeFamilyOfConnectionKind('apple')!);
    expect(rows).toHaveLength(1);
    // Said as what it is: upgraded Reminders (iOS 13 and later) live where only
    // Apple's apps read them, so the row is Partial and says so.
    expect(rows[0]!.detail).toMatch(/upgraded Apple Reminders cannot be read/);
    expect(rows[0]!.nl?.detail).toMatch(/bijgewerkte Apple-herinneringen zijn onleesbaar/);
    expect(rows[0]!.more).toMatch(/iOS 13/);
    expect(rows[0]!.nl?.more).toMatch(/iOS 13/);
    expect(SCOPE_MANIFEST.partial).toContain(rows[0]);
    expect(rows[0]!.guide).toBe('apple#reminders');
  });

  it('still tells a Google migration about Google Tasks, and nobody else', () => {
    expect(tasks('google').map((e) => e.detail)).toEqual([expect.stringMatching(/^Google Tasks:/)]);
    for (const family of ['microsoft', 'standards', 'imap'] as const) {
      expect(tasks(family).some((e) => /Google/.test(e.detail)), family).toBe(false);
    }
  });
});

describe('a source card names the family the other two vocabularies do', () => {
  it('agrees with the source type and the connection kind wherever they name the same thing', () => {
    for (const card of connectableTypes('source')) {
      const family = scopeFamilyOfSourceCard(card);
      const asType = scopeFamilyOf(card);
      if (asType !== undefined) expect(family, `${card} as a source type`).toBe(asType);
      const asKind = scopeFamilyOfConnectionKind(card);
      if (asKind !== undefined) expect(family, `${card} as a connection kind`).toBe(asKind);
    }
    // The cards Start a migration makes that neither of the others knows.
    expect(scopeFamilyOfSourceCard('apple')).toBe('standards');
    expect(scopeFamilyOfSourceCard('imap')).toBe('imap');
    expect(scopeFamilyOfSourceCard('graph')).toBe('microsoft');
    expect(scopeFamilyOfSourceCard('oauth2')).toBe('microsoft');
  });

  it('answers undefined for a card it does not know, rather than guessing', () => {
    for (const notACard of ['', 'jmap', 'soverin', 'constructor', 'google_drive']) {
      expect(scopeFamilyOfSourceCard(notACard), notACard).toBeUndefined();
    }
  });
});

/**
 * A PROMISE ABOUT DATA NOBODY TICKED (the UX sweep, 2026-10-17). The rows were
 * narrowed by family alone, so a Google migration of a calendar and contacts
 * was confirmed under Email, Files, Tasks, *Mail with no Message-ID* and
 * *Google-native files* — five rows about data it does not carry, one of them
 * saying the documents are converted while the default leaves them behind.
 * Each row about one kind of data now says which (`domains`), and the screens
 * that know what was ticked pass it.
 */
describe('each row about one kind of data says which, and an unticked kind is not shown', () => {
  const every = COLUMNS.flatMap((c) => [...SCOPE_MANIFEST[c]]);

  it('names only data types the code knows, and never an empty list', () => {
    for (const entry of every) {
      if (entry.domains === undefined) continue;
      expect(entry.domains.length, entry.item).toBeGreaterThan(0);
      for (const d of entry.domains) expect(DISCOVERY_DOMAINS, `${entry.item}: ${d}`).toContain(d);
    }
  });

  it('ties every data row to its own data type', () => {
    for (const entry of every) {
      const domain = ROW_DOMAIN[entry.item] ?? (entry.item === 'Files' ? 'file' : undefined);
      if (domain !== undefined) expect(entry.domains, entry.item).toEqual([domain]);
    }
    const byItem = (item: string) => every.filter((e) => e.item === item);
    for (const item of ['Shared mailboxes', 'Distribution lists']) {
      expect(byItem(item)[0]!.domains, item).toEqual(['email']);
    }
    for (const item of ['Google-native files', 'Earlier versions and comments', 'SharePoint extras']) {
      expect(byItem(item)[0]!.domains, item).toEqual(['file']);
    }
    // True whatever was ticked: what is listed for the person, and what stays behind.
    for (const entry of byItem('Permissions')) expect(entry.domains, 'Permissions').toBeUndefined();
    for (const item of ['Google Keep', 'Google Photos', 'Teams chat & calls']) {
      expect(byItem(item)[0]!.domains, item).toBeUndefined();
    }
  });

  it('tells a Google calendar-and-contacts migration about calendars and contacts, and not mail, files or tasks', () => {
    const scoped = scopeManifestFor(SCOPE_MANIFEST, ['google'], ['calendar', 'contact']);
    const items = COLUMNS.flatMap((c) => scoped[c].map((e) => e.item));
    for (const item of ['Calendar', 'Contacts', 'Permissions', 'Google Keep', 'Google Photos']) {
      expect(items, item).toContain(item);
    }
    for (const item of ['Email', 'Mail without a message identifier', 'Files', 'Tasks', 'Google-native files', 'Earlier versions and comments']) {
      expect(items, item).not.toContain(item);
    }
  });

  it('keeps every row of the family where the data types are not given', () => {
    expect(scopeManifestFor(SCOPE_MANIFEST, ['google'], undefined)).toEqual(scopeManifestFor(SCOPE_MANIFEST, ['google']));
  });

  it('says the Google documents are converted or left behind, as chosen, in both languages', () => {
    const native = SCOPE_MANIFEST.partial.find((e) => e.item === 'Google-native files')!;
    expect(native.detail).toBe('Converted to the format you chose, or left in Google and reported by name.');
    expect(native.nl?.detail).toBe(
      'Omgezet naar het formaat dat u koos, of ze blijven staan in Google, elk met naam gemeld.',
    );
    // Which documents they are is said in the fold, in both languages.
    expect(native.more).toMatch(/^Google keeps Docs, Sheets, Slides and Drawings as online documents/);
    expect(native.nl?.more).toMatch(/^Google bewaart Documenten, Spreadsheets, Presentaties en Tekeningen/);
  });
});
