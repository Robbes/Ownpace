// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A PRESS LOOKS UP FOR A SHARED FILE OR FOLDER (workplan 0055 T6). A row of
 * the Sharing page says the path in the old account. Our books know a thing by
 * its path in what the migration copies, so the folder that it began at comes
 * off. That folder itself has no copy of its own in the new account: what was in
 * it stands at the top, or in a folder that can hold more than that. And a new
 * account can be given by an address that ends in a folder, where every copy
 * goes. The rest is the books' (`where-the-copy-of-a-shared-file-is`).
 */

import { describe, expect, it } from 'vitest';
import {
  A_NAME_IS_NO_ADDRESS,
  NO_COPY_OF_IT_THERE,
  NO_FOLDER_OF_ITS_OWN_THERE,
  NO_GRANTEE_TO_SHARE_WITH,
  READ_THIS_LIST_AGAIN,
} from '@openmig/shared';
import { folderOfItsFiles, pathInTheMigration, whoToShareWith, type SideOfAMigration } from './file-share.ts';

const dropbox = (rootPath?: string): SideOfAMigration => ({ kind: 'dropbox', config: rootPath === undefined ? {} : { rootPath } });
const files = (url: string, kind = 'webdav'): SideOfAMigration => ({ kind, config: { url } });
const inside = (onLabel: string, from: SideOfAMigration | undefined, itemKey?: string, raw = '{}') =>
  pathInTheMigration({ onLabel, raw, ...(itemKey === undefined ? {} : { itemKey }) }, from);
const NO_FOLDER = { refusal: NO_FOLDER_OF_ITS_OWN_THERE };
const NO_COPY = { refusal: NO_COPY_OF_IT_THERE };

describe('the path of a shared thing in what the migration copies', () => {
  it('is the same where a whole account is copied', () => {
    for (const from of [dropbox(), dropbox(''), dropbox('/Dropbox'), files('https://old.example.org/remote.php/dav', 'nextcloud'), files('https://old.example.org/remote.php/dav/files/ada/'), undefined]) {
      expect(inside('Team Docs/Plan.pdf', from)).toEqual({ path: 'Team Docs/Plan.pdf' });
    }
  });

  it('is without the folder that the migration began at, in whatever capitals that was typed', () => {
    for (const from of [dropbox('/Team Docs'), dropbox('team docs/'), files('https://old.example.org/remote.php/dav/files/ada/Team%20Docs/')]) {
      expect(inside('Team Docs/2026/Plan.pdf', from)).toEqual({ path: '2026/Plan.pdf' });
    }
  });

  it('is none for that folder and one around it: neither has a copy of its own, wherever the migration brings things', () => {
    for (const on of ['Clients/Ada', 'Clients', 'clients/ada']) {
      expect(inside(on, dropbox('/Clients/Ada'))).toEqual(NO_FOLDER);
      expect(inside(on, files('https://old.example.org/remote.php/webdav/Clients/Ada'))).toEqual(NO_FOLDER);
    }
    // A Google Drive's paths begin in that folder, so a folder in it can have its name.
    const drive: SideOfAMigration = { kind: 'google_drive', config: { rootFolderId: 'f-work' } };
    expect(inside('Work', drive, 'f-work')).toEqual(NO_FOLDER);
    expect(inside('Work', drive, 'f-another')).toEqual({ path: 'Work' });
  });

  it('is none for a Google Drive’s row of an earlier release, whose bare name can be in any folder', () => {
    const drive: SideOfAMigration = { kind: 'google_drive', config: {} };
    expect(inside('Budget', drive, 'd-1', JSON.stringify({ fileId: 'd-1', type: 'user', role: 'reader' }))).toEqual({ refusal: READ_THIS_LIST_AGAIN });
    expect(inside('Budget', drive, 'd-1', JSON.stringify({ fileId: 'd-1', path: 'Budget', type: 'user', role: 'reader' }))).toEqual({ path: 'Budget' });
  });

  it('is none for what that migration does not copy: beside it, called almost the same, or without a path', () => {
    for (const on of ['Home/Will.pdf', 'Team Docs 2/Plan.pdf', 'Team Docs 2']) expect(inside(on, dropbox('/Team Docs'))).toEqual(NO_COPY);
    for (const from of [undefined, dropbox('/Team Docs')]) expect(inside('', from)).toEqual(NO_COPY);
  });
});

describe('whom it is shared with', () => {
  it('is who a person confirmed, and else the address that the old account has, and never a name alone', () => {
    expect(whoToShareWith({ grantee: 'bram@example.org' }, undefined)).toEqual({ who: 'bram@example.org' });
    expect(whoToShareWith({ grantee: 'bram@example.org' }, 'bram')).toEqual({ who: 'bram' });
    expect(whoToShareWith({ grantee: 'bram' }, 'bram')).toEqual({ who: 'bram' });
    expect(whoToShareWith({ grantee: 'bram' }, undefined)).toEqual({ refusal: A_NAME_IS_NO_ADDRESS });
    expect(whoToShareWith({}, undefined)).toEqual({ refusal: NO_GRANTEE_TO_SHARE_WITH });
  });
});

describe('the folder of the new account that its address ends in', () => {
  it.each([
    ['https://new.example.org/remote.php/dav/files/ada/Backup/', 'Backup'],
    ['https://new.example.org/cloud/remote.php/dav/files/ada/Old%20things/2026', 'Old things/2026'],
    ['https://new.example.org/remote.php/webdav/Backup', 'Backup'],
    ['https://new.example.org/remote.php/dav/files/ada/', ''],
    ['https://new.example.org/remote.php/dav', ''],
    // Not a Nextcloud's address of files: it does not say where it leads.
    ['https://files.example.org/ada/Backup/', undefined],
    ['https://new.example.org/remote.php/dav/calendars/ada/', undefined],
    ['not an address', undefined],
  ])('is read from %s', (url, folder) => {
    expect(folderOfItsFiles(files(url))).toBe(folder);
  });

  it('is none of a Nextcloud through its own card, and that of the address of its files where one was typed beside it', () => {
    expect(folderOfItsFiles(files('https://new.example.org/remote.php/dav', 'nextcloud'))).toBe('');
    const typed = { url: 'https://new.example.org/remote.php/dav', fileBaseUrl: 'https://new.example.org/remote.php/dav/files/ada/Backup/' };
    expect(folderOfItsFiles({ kind: 'nextcloud', config: typed })).toBe('Backup');
  });
});
