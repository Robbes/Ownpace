// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT *START A MIGRATION* DECIDES (workplan 0153 T4): every rule
 * `start-plan.ts`'s header states, held here.
 */
import { describe, it, expect } from 'vitest';
import { DISCOVERY_DOMAINS, sourceFaceIsExperimental } from '@openmig/shared';
import {
  START_PROVIDERS,
  cannotGive,
  carrierOf,
  connectionsFor,
  destinationsFor,
  exportDestinations,
  exportMigration,
  exportOf,
  folderKeyOf,
  folderValue,
  foldersListable,
  destinationByLink,
  grantableByLink,
  grantProvidersServed,
  migrationsFor,
  nextcloudAddress,
  nextcloudDavUrl,
  offers,
  offersOneFolder,
  folderNamedAfter,
  sharesItsDestination,
  type PlannedMigration,
  type Route,
  exportFolderOf,
  TAKEOUT_FOLDER,
} from './start-plan.ts';

/** What `/api/provider-accounts` answers where Google's restricted scopes are declared. */
const RESTRICTED = { google: DISCOVERY_DOMAINS };
/** And where they are not, which is the default and every appliance. */
const NARROW = { google: ['calendar', 'contact', 'task'] } as const;

describe('what a provider can give here (step 3)', () => {
  it('lists the drawing’s six, then the three DAV protocols (workplan 0169), in its order', () => {
    expect(START_PROVIDERS).toEqual(['google', 'microsoft', 'apple', 'dropbox', 'box', 'imap', 'caldav', 'carddav', 'webdav']);
  });

  it('offers Google’s five whichever way the deployment asks for them', () => {
    expect(offers('google', NARROW)).toEqual([...DISCOVERY_DOMAINS]);
    expect(offers('google', RESTRICTED)).toEqual([...DISCOVERY_DOMAINS]);
  });

  it('never offers Apple’s files, which Apple gives nobody (0115)', () => {
    expect(offers('apple')).toEqual(['email', 'calendar', 'contact', 'task']);
    expect(cannotGive('apple')).toEqual(['file']);
  });

  it('offers a single-purpose provider its one type, and says what it cannot give', () => {
    expect(offers('dropbox')).toEqual(['file']);
    expect(offers('box')).toEqual(['file']);
    expect(offers('imap')).toEqual(['email']);
    expect(cannotGive('dropbox')).toEqual(['email', 'calendar', 'contact', 'task']);
  });

  it('reads Microsoft’s faces from the deployment where it answered', () => {
    expect(offers('microsoft')).toEqual([...DISCOVERY_DOMAINS]);
    expect(offers('microsoft', { microsoft: ['email', 'calendar'] })).toEqual(['email', 'calendar']);
  });
});

describe('which card carries a type, and whose verdict its tag reads (step 3)', () => {
  it('is the provider’s own card, except Google’s mail and files where the restricted scopes are not declared', () => {
    expect(carrierOf('google', 'calendar', NARROW)).toBe('google');
    expect(carrierOf('google', 'email', NARROW)).toBe('gmail');
    expect(carrierOf('google', 'file', NARROW)).toBe('google-drive');
    expect(carrierOf('google', 'email', RESTRICTED)).toBe('google');
    expect(carrierOf('microsoft', 'email')).toBe('microsoft');
    expect(carrierOf('imap', 'email')).toBe('imap');
  });

  it('tags no data type of Google’s, whichever card carries it', () => {
    // Both have met a real account: the products' own cards before the record, and the account's
    // mail and tasks on the owner's word of 2026-12-31 (0141 T5).
    for (const consent of [NARROW, RESTRICTED]) {
      for (const type of DISCOVERY_DOMAINS) {
        expect(sourceFaceIsExperimental(carrierOf('google', type, consent), type), type).toBe(false);
      }
    }
  });

  it('is a company’s own app for Microsoft’s mail where it chose one, and only for the mail (0153 open question 5)', () => {
    expect(carrierOf('microsoft', 'email', {}, { microsoftMail: 'graph' })).toBe('graph');
    expect(carrierOf('microsoft', 'email', {}, { microsoftMail: 'oauth2' })).toBe('oauth2');
    expect(carrierOf('microsoft', 'calendar', {}, { microsoftMail: 'graph' })).toBe('microsoft');
    // Another provider's mail is untouched by Microsoft's choice.
    expect(carrierOf('google', 'email', NARROW, { microsoftMail: 'graph' })).toBe('gmail');
    expect(carrierOf('imap', 'email', {}, { microsoftMail: 'graph' })).toBe('imap');
  });
});

describe('the export under a provider’s tile (step 3; 0153 open question 5, item 2)', () => {
  it('is Google’s Takeout, which this build reads', () => {
    expect(exportOf('google')).toEqual({ archive: 'google-takeout', readable: true });
  });

  it('is Apple’s export, which a reader opens since alpha.20 (0171 T1), and nothing for a provider with no export', () => {
    expect(exportOf('apple')).toEqual({ archive: 'apple-privacy', readable: true });
    expect(exportOf('dropbox')).toBeUndefined();
    expect(exportOf('imap')).toBeUndefined();
  });

  it('has a folder of its own for each export, so that two exports never share one (0189, small finding s)', () => {
    // The reader refuses two different exports in one folder, and a person who
    // leaves Google and Apple ticks both. Each folder is named for its export.
    expect(exportFolderOf('google-takeout')).toBe('Takeout');
    expect(exportFolderOf('apple-privacy')).toBe('Apple-export');
    expect(TAKEOUT_FOLDER).toBe('Takeout');
  });

  it('is read from destinations whose files serve byte ranges, and never from a JMAP destination', () => {
    expect(exportDestinations()).toEqual(['webdav', 'nextcloud']);
    for (const card of exportDestinations()) expect(destinationsFor('file')).toContain(card);
  });

  it('makes one migration of files from the archive to the destination, with no account to sign in to', () => {
    expect(exportMigration('google', { card: 'nextcloud', connectionId: 'nc-1', username: 'anna' })).toEqual({
      provider: 'google',
      sourceCard: 'archive',
      sourceConnectionId: 'export:google',
      sourceUsername: '',
      targetCard: 'nextcloud',
      targetConnectionId: 'nc-1',
      targetUsername: 'anna',
      types: ['file'],
    });
  });
});

describe('which accounts to connect for what was ticked (step 4)', () => {
  it('asks Google once for everything where the restricted scopes are declared', () => {
    expect(connectionsFor('google', ['file', 'email', 'calendar'], RESTRICTED)).toEqual([
      { provider: 'google', card: 'google', types: ['email', 'calendar', 'file'] },
    ]);
  });

  it('asks mail and files apart where they are not, and only for what was ticked', () => {
    expect(connectionsFor('google', DISCOVERY_DOMAINS.filter((d) => d !== 'task'), NARROW)).toEqual([
      { provider: 'google', card: 'google', types: ['calendar', 'contact'] },
      { provider: 'google', card: 'gmail', types: ['email'] },
      { provider: 'google', card: 'google-drive', types: ['file'] },
    ]);
    // Files alone: no account consent at all, only Drive's.
    expect(connectionsFor('google', ['file'], NARROW)).toEqual([
      { provider: 'google', card: 'google-drive', types: ['file'] },
    ]);
  });

  it('reads the narrow default where the deployment has not answered', () => {
    expect(connectionsFor('google', ['email'])).toEqual([{ provider: 'google', card: 'gmail', types: ['email'] }]);
  });

  it('asks every other provider once, for its ticked types that it can give', () => {
    expect(connectionsFor('microsoft', ['task', 'email'])).toEqual([
      { provider: 'microsoft', card: 'microsoft', types: ['email', 'task'] },
    ]);
    // A type the provider cannot give is never asked for, even if it arrives ticked.
    expect(connectionsFor('apple', ['email', 'file'])).toEqual([
      { provider: 'apple', card: 'apple', types: ['email'] },
    ]);
  });

  it('asks nothing of a provider with nothing ticked', () => {
    expect(connectionsFor('dropbox', [])).toEqual([]);
    expect(connectionsFor('apple', ['file'])).toEqual([]);
  });

  it('asks a company’s own app for Microsoft’s mail apart, and the account for the rest', () => {
    expect(connectionsFor('microsoft', ['email', 'calendar', 'file'], {}, { microsoftMail: 'graph' })).toEqual([
      { provider: 'microsoft', card: 'microsoft', types: ['calendar', 'file'] },
      { provider: 'microsoft', card: 'graph', types: ['email'] },
    ]);
    // Mail alone needs the company's app alone.
    expect(connectionsFor('microsoft', ['email'], {}, { microsoftMail: 'oauth2' })).toEqual([
      { provider: 'microsoft', card: 'oauth2', types: ['email'] },
    ]);
  });
});

describe('which destinations take a type (step 5)', () => {
  it('offers only a destination that can write the type', () => {
    expect(destinationsFor('email')).toEqual(['jmap', 'imap', 'soverin', 'cirrux', 'infomaniak']);
    expect(destinationsFor('file')).toEqual(['jmap', 'webdav', 'nextcloud']);
    expect(destinationsFor('task')).toEqual(['caldav', 'soverin', 'nextcloud', 'cirrux', 'infomaniak']);
    // Nextcloud is no mail server, so mail never goes there.
    expect(destinationsFor('email')).not.toContain('nextcloud');
    // And Cirrux Drive has no WebDAV, so files never go there (workplan 0160).
    expect(destinationsFor('file')).not.toContain('cirrux');
    // Nor do they to Infomaniak: kDrive is not written to yet (workplan 0161).
    expect(destinationsFor('file')).not.toContain('infomaniak');
  });
});

describe('the migrations that follow (underneath)', () => {
  const route = (over: Partial<Route>): Route => ({
    type: 'email',
    provider: 'google',
    sourceCard: 'google',
    sourceConnectionId: 'src-google',
    sourceUsername: 'anna@example.com',
    targetCard: 'soverin',
    targetConnectionId: 'dst-soverin',
    ...over,
  });

  it('makes one migration per pair of accounts, holding every type between them', () => {
    const planned = migrationsFor([
      route({ type: 'calendar' }),
      route({ type: 'email' }),
      route({ type: 'file', targetCard: 'nextcloud', targetConnectionId: 'dst-nextcloud' }),
      route({ type: 'contact' }),
    ]);
    expect(planned).toHaveLength(2);
    expect(planned[0]).toMatchObject({
      sourceConnectionId: 'src-google',
      targetConnectionId: 'dst-soverin',
      types: ['email', 'calendar', 'contact'],
    });
    expect(planned[1]).toMatchObject({ targetCard: 'nextcloud', types: ['file'] });
  });

  it('keeps two accounts of one provider apart, as two migrations', () => {
    const planned = migrationsFor([
      route({ type: 'email', sourceCard: 'gmail', sourceConnectionId: 'src-gmail' }),
      route({ type: 'calendar' }),
    ]);
    expect(planned.map((m) => m.sourceCard)).toEqual(['gmail', 'google']);
  });

  it('lists the migrations in the order a person reads data types, whichever provider came first', () => {
    const planned = migrationsFor([
      route({ type: 'file', provider: 'dropbox', sourceCard: 'dropbox', sourceConnectionId: 'src-dropbox', targetCard: 'nextcloud', targetConnectionId: 'dst-nextcloud' }),
      route({ type: 'email', provider: 'imap', sourceCard: 'imap', sourceConnectionId: 'src-imap' }),
    ]);
    expect(planned.map((m) => m.types[0])).toEqual(['email', 'file']);
  });

  it('counts a type once, even if it arrives twice', () => {
    expect(migrationsFor([route({}), route({})])[0]!.types).toEqual(['email']);
  });
});

describe('a Nextcloud is its address (T7 (c))', () => {
  it('derives the DAV root from what a person types', () => {
    expect(nextcloudDavUrl('cloud.example.eu')).toBe('https://cloud.example.eu/remote.php/dav');
    expect(nextcloudDavUrl(' https://cloud.example.eu/ ')).toBe('https://cloud.example.eu/remote.php/dav');
    // Installed under a path: the path stays.
    expect(nextcloudDavUrl('example.eu/nextcloud')).toBe('https://example.eu/nextcloud/remote.php/dav');
    // Copied from the address bar, or typed whole: what follows the install goes.
    expect(nextcloudDavUrl('https://cloud.example.eu/apps/files/?dir=/')).toBe(
      'https://cloud.example.eu/remote.php/dav',
    );
    expect(nextcloudDavUrl('cloud.example.eu/index.php/apps/dashboard/')).toBe(
      'https://cloud.example.eu/remote.php/dav',
    );
    expect(nextcloudDavUrl('https://cloud.example.eu/remote.php/dav/files/anna')).toBe(
      'https://cloud.example.eu/remote.php/dav',
    );
    // A scheme typed stays as typed.
    expect(nextcloudDavUrl('http://nas.example.eu')).toBe('http://nas.example.eu/remote.php/dav');
    expect(nextcloudDavUrl('   ')).toBe('');
  });

  it('gives the address back for a box drawn again', () => {
    expect(nextcloudAddress('https://cloud.example.eu/remote.php/dav')).toBe('cloud.example.eu');
    expect(nextcloudAddress(nextcloudDavUrl('example.eu/nextcloud'))).toBe('example.eu/nextcloud');
  });
});

describe('what somebody else can connect themselves, by a grant link (0108)', () => {
  const OWN_CLIENT = { ...NARROW, googleClient: 'deployment' } as const;

  it('is Google’s account, for calendars, contacts and tasks, through the deployment’s own client', () => {
    expect(grantableByLink('google', OWN_CLIENT)).toBe(true);
  });

  it('is Gmail and Drive only where the deployment declared Google’s restricted scopes', () => {
    expect(grantableByLink('gmail', OWN_CLIENT)).toBe(false);
    expect(grantableByLink('google-drive', OWN_CLIENT)).toBe(false);
    const restricted = { ...RESTRICTED, googleClient: 'deployment' } as const;
    expect(grantableByLink('gmail', restricted)).toBe(true);
    expect(grantableByLink('google-drive', restricted)).toBe(true);
  });

  it('is nothing where the deployment carries no Google client, or has not said', () => {
    expect(grantableByLink('google', { ...NARROW, googleClient: 'connection' })).toBe(false);
    expect(grantableByLink('google', NARROW)).toBe(false);
  });

  it('is the Microsoft account, where the deployment serves Microsoft’s link (0171 §3.3)', () => {
    expect(grantableByLink('microsoft', { ...NARROW, grantProviders: ['microsoft'] })).toBe(true);
    // A company's own app reads with application permissions: no sign-in grants it.
    for (const card of ['graph', 'oauth2']) {
      expect(grantableByLink(card, { ...NARROW, grantProviders: ['google', 'microsoft'] })).toBe(false);
    }
    // Served for Microsoft only: Google's cards are not.
    expect(grantableByLink('google', { ...NARROW, grantProviders: ['microsoft'] })).toBe(false);
  });

  it('reads the providers from the deployment’s own applications', () => {
    expect(grantProvidersServed({ google: { client: 'deployment' }, microsoft: { client: 'connection' } })).toEqual(['google']);
    expect(grantProvidersServed({ google: { client: 'connection' }, microsoft: { client: 'deployment' } })).toEqual(['microsoft']);
    expect(grantProvidersServed(undefined)).toEqual([]);
  });

  it('is Dropbox, where the deployment carries its own Dropbox app (0174 §6)', () => {
    // Dropbox has no account kind, so its fact is the provider clients read's.
    expect(grantProvidersServed({}, { dropbox: 'deployment' })).toEqual(['dropbox']);
    expect(grantProvidersServed({}, { dropbox: 'connection' })).toEqual([]);
    expect(grantProvidersServed({}, undefined)).toEqual([]);
    expect(grantableByLink('dropbox', { ...NARROW, grantProviders: ['dropbox'] })).toBe(true);
    // Served for Dropbox only: no other card; served for the others: not Dropbox.
    expect(grantableByLink('box', { ...NARROW, grantProviders: ['dropbox'] })).toBe(false);
    expect(grantableByLink('google', { ...NARROW, grantProviders: ['dropbox'] })).toBe(false);
    expect(grantableByLink('dropbox', { ...NARROW, grantProviders: ['google', 'microsoft'] })).toBe(false);
  });

  it('is nothing for a provider with no link at all', () => {
    // Microsoft's link needs the deployment's own application (served above);
    // Box, a company's own Microsoft app and an export are organisation-held
    // or hold no credential (0174 §13).
    for (const card of ['microsoft', 'box', 'graph', 'oauth2', 'archive']) {
      expect(grantableByLink(card, OWN_CLIENT)).toBe(false);
    }
  });

  it('is Dropbox beside the password kinds once T2 and T6 meet: each by its own rule (0174 §6, §8.1)', () => {
    // A deployment that serves Dropbox: Dropbox and every password source.
    const dropbox = { ...NARROW, grantProviders: ['dropbox'] } as const;
    for (const card of ['dropbox', 'imap', 'apple', 'caldav', 'carddav', 'webdav']) {
      expect(grantableByLink(card, dropbox), card).toBe(true);
    }
    // One that does not: the password sources still, Dropbox not.
    expect(grantableByLink('dropbox', { ...NARROW, grantProviders: [] })).toBe(false);
    expect(grantableByLink('imap', { ...NARROW, grantProviders: [] })).toBe(true);
  });

  it('is every password source, served or not: the person types it themselves (0174 §8.1)', () => {
    for (const card of ['imap', 'apple', 'caldav', 'carddav', 'webdav']) {
      expect(grantableByLink(card, OWN_CLIENT), card).toBe(true);
      expect(grantableByLink(card), card).toBe(true);
      expect(grantableByLink(card, { ...NARROW, grantProviders: [] }), card).toBe(true);
    }
  });

  it('asks whose a destination is for every password destination, Cirrux and Soverin among them (0174 §8.1)', () => {
    for (const card of ['jmap', 'imap', 'caldav', 'carddav', 'webdav', 'soverin', 'nextcloud', 'cirrux', 'infomaniak']) {
      expect(destinationByLink(card), card).toBe(true);
    }
    for (const card of ['google', 'microsoft', 'dropbox', 'apple', 'archive']) {
      expect(destinationByLink(card), card).toBe(false);
    }
  });
});

describe('a migration that shares its destination (0153 open question 5, item 4)', () => {
  const m = (source: string, target: string, types: PlannedMigration['types']): PlannedMigration => ({
    provider: 'imap',
    sourceCard: 'imap',
    sourceConnectionId: source,
    sourceUsername: `${source}@example.nl`,
    targetCard: 'soverin',
    targetConnectionId: target,
    types,
  });

  it('is one whose data types another migration also sends to its destination', () => {
    const a = m('a', 'sov', ['email']);
    const b = m('b', 'sov', ['email', 'calendar']);
    expect(sharesItsDestination(a, [a, b])).toBe(true);
    expect(sharesItsDestination(b, [a, b])).toBe(true);
  });

  it('is not one that shares only the destination, or only the data types', () => {
    const mail = m('a', 'sov', ['email']);
    const calendar = m('b', 'sov', ['calendar']);
    const elsewhere = m('c', 'other', ['email']);
    expect(sharesItsDestination(mail, [mail, calendar, elsewhere])).toBe(false);
    expect(sharesItsDestination(mail, [mail])).toBe(false);
  });
});

describe('where a migration’s files start (0153 open question 5, item 4)', () => {
  it('is a folder by id on Google and Box, and by path on Dropbox; Microsoft’s files have none yet', () => {
    expect(folderKeyOf('google')).toBe('rootFolderId');
    expect(folderKeyOf('google-drive')).toBe('rootFolderId');
    expect(folderKeyOf('box')).toBe('rootFolderId');
    expect(folderKeyOf('dropbox')).toBe('rootPath');
    expect(folderKeyOf('microsoft')).toBeUndefined();
    expect(folderKeyOf('imap')).toBeUndefined();
  });

  it('is offered under Files for Google whichever card carries them, Dropbox and Box, and not for Microsoft', () => {
    // Without the restricted scopes Google's files come through the Drive card; with them, the account.
    expect(offersOneFolder('google')).toBe(true);
    expect(offersOneFolder('google', { google: [...DISCOVERY_DOMAINS] })).toBe(true);
    expect(offersOneFolder('dropbox')).toBe(true);
    expect(offersOneFolder('box')).toBe(true);
    expect(offersOneFolder('microsoft')).toBe(false);
    expect(offersOneFolder('apple')).toBe(false);
  });

  it('lists the folders of a Google or Dropbox account, and not of Box, whose folder is typed', () => {
    expect(['google', 'google-drive', 'dropbox'].every(foldersListable)).toBe(true);
    expect(foldersListable('box')).toBe(false);
  });

  it('reads a folder’s id out of its Google Drive or Box address, and keeps an id as typed', () => {
    expect(folderValue('google', 'https://drive.google.com/drive/folders/1AbC_d-9?usp=sharing')).toBe('1AbC_d-9');
    expect(folderValue('google-drive', 'https://drive.google.com/drive/u/0/folders/0AFi9x')).toBe('0AFi9x');
    expect(folderValue('google', 'https://drive.google.com/open?id=1Xyz')).toBe('1Xyz');
    expect(folderValue('box', 'https://app.box.com/folder/123456789')).toBe('123456789');
    expect(folderValue('google', '  1AbC  ')).toBe('1AbC');
    expect(folderValue('google', '   ')).toBe('');
  });

  it('starts a Dropbox path at the top, without a slash at its end, and reads it out of an address', () => {
    expect(folderValue('dropbox', 'Photos/2019/')).toBe('/Photos/2019');
    expect(folderValue('dropbox', '/Photos')).toBe('/Photos');
    expect(folderValue('dropbox', 'https://www.dropbox.com/home/Holiday%202019')).toBe('/Holiday 2019');
    // The whole Dropbox is not one folder.
    expect(folderValue('dropbox', '/')).toBe('');
  });
});

describe('a folder named after a login, as the create door takes one', () => {
  it('is the login itself where the door takes it', () => {
    for (const login of ['anna@example.nl', 'anna', 'Anna Jansen', 'anna.jansen']) {
      expect(folderNamedAfter(login)).toBe(login);
    }
  });

  it('joins what a backslash separates, and keeps both parts: two domains’ anna are two accounts', () => {
    expect(folderNamedAfter('KANTOOR\\anna')).toBe('KANTOOR-anna');
    expect(folderNamedAfter('A\\anna')).not.toBe(folderNamedAfter('B\\anna'));
  });

  it('is one folder, not a path, where a login holds a slash', () => {
    expect(folderNamedAfter('kantoor/anna')).toBe('kantoor-anna');
    expect(folderNamedAfter('/anna/')).toBe('anna');
  });

  it('leaves out the parts the door refuses: an empty one, a dot and two dots', () => {
    expect(folderNamedAfter('kantoor\\\\anna')).toBe('kantoor-anna');
    expect(folderNamedAfter('..\\anna')).toBe('anna');
    expect(folderNamedAfter('./anna')).toBe('anna');
    expect(folderNamedAfter('kantoor\\ \\anna')).toBe('kantoor-anna');
  });

  it('is empty where nothing is left, so the page falls back to the provider’s word', () => {
    for (const login of ['', '\\', '/', '..', './..']) {
      expect(folderNamedAfter(login)).toBe('');
    }
  });

  it('never makes what the door refuses, whatever the login', async () => {
    // The door's own rule, not a copy of it: `parseTargetFolderPrefix` is what
    // the create route and the appliance's file both call.
    const { parseTargetFolderPrefix } = await import('@openmig/shared');
    for (const login of ['KANTOOR\\anna', 'a/b\\c', '..\\..\\anna', 'anna@example.nl', '\\\\server\\anna', ' . / .. ']) {
      const folder = folderNamedAfter(login);
      expect(() => parseTargetFolderPrefix(folder), login).not.toThrow();
      // And it comes back as it went: the door trims and changes nothing else.
      expect(parseTargetFolderPrefix(folder) ?? '', login).toBe(folder);
    }
  });
});
