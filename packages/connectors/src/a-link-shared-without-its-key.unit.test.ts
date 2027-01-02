// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LINK SHARED WITHOUT ITS KEY (workplan 0006 §AD, an outside, read-only
 * check read on 2026-12-20).
 *
 * The sharing scan keeps each grant in the source's own words, as `raw`
 * (ADR-0032), and the ledger stores it in `share_grant.raw`, which both
 * editions' sharing door returns with the whole row. For a link share those
 * words held what opens the item to anyone who has it: Nextcloud's `token`,
 * the link's `url`, and its password's hash, in `password` and again in
 * `share_with`; Graph's `link.webUrl`. Nothing reads them: a link share is
 * never applied on the target (share-queue.ts), and no page shows `raw`.
 *
 * So the scans now leave out what opens a share, and keep everything else:
 * where it is, who it is for, its type and its permissions. A key that carries
 * nothing (a user share's `"token": null`) stays as it came, so a share
 * without a secret is stored exactly as before.
 *
 * Dropbox's links are read since 2027-01-01 (workplan 0055 T6), and a link's
 * `url` is the whole key there. Its `raw` is made of the fields that say what
 * the link is, by name, so an address has no way in, whatever Dropbox calls it.
 */

import { describe, it, expect, vi } from 'vitest';
import type { HttpClient } from './dav-http.types.ts';
import { scanNextcloudShares } from './nextcloud-share-scan.ts';
import { listDriveItemPermissions } from './graph-permissions.ts';
import { DropboxFileSource } from './dropbox-file-source.ts';

/** An answer to every request, as the scans' HTTP client gives one. */
function answering(body: unknown): HttpClient {
  return {
    request: vi.fn(async () => ({ status: 200, body: JSON.stringify(body), headers: {} })),
  } as unknown as HttpClient;
}

async function nextcloudRaw(item: Record<string, unknown>): Promise<Record<string, unknown>> {
  const listing = await scanNextcloudShares({
    webdavUrl: 'https://cloud.example.nl/remote.php/dav/files/anna/',
    username: 'anna',
    password: 'pw',
    httpClient: answering({ ocs: { meta: { status: 'ok', statuscode: 200 }, data: [item] } }),
  });
  if (listing.kind !== 'listed') throw new Error(listing.reason);
  return JSON.parse(listing.grants[0]!.raw) as Record<string, unknown>;
}

async function graphRaw(entry: Record<string, unknown>): Promise<Record<string, unknown>> {
  const listing = await listDriveItemPermissions(
    'drive-1',
    'item-1',
    'Projects/budget.xlsx',
    async () => 'tok',
    answering({ value: [entry] }),
    { applicationPermissions: true },
  );
  if (listing.kind !== 'listed') throw new Error(listing.reason);
  return JSON.parse(listing.grants[0]!.raw) as Record<string, unknown>;
}

/** What the Dropbox scan keeps of one link, from a Dropbox that holds the file and nothing else. */
async function dropboxRaw(link: Record<string, unknown>): Promise<string> {
  const source = new DropboxFileSource(
    async (url) => {
      const body = url.endsWith('/sharing/list_shared_links')
        ? { links: [link], has_more: false, cursor: 'a-cursor' }
        : { entries: [], cursor: 'a-cursor', has_more: false };
      return {
        ok: true,
        status: 200,
        json: async () => (url.endsWith('/sharing/list_folders') ? { entries: [] } : body),
        arrayBuffer: async () => new ArrayBuffer(0),
        text: async () => '',
      };
    },
    { apiBaseUrl: 'https://api.test/2' },
  );
  const listing = await source.listOwnedShareGrants();
  if (listing.kind !== 'listed') throw new Error(listing.reason);
  return listing.grants[0]!.raw;
}

/** A password-protected public link, every key as OCS sends it. */
const NEXTCLOUD_LINK = {
  id: '12',
  share_type: 3,
  uid_owner: 'anna',
  displayname_owner: 'Anna',
  permissions: 1,
  can_edit: true,
  can_delete: true,
  stime: 1765000000,
  parent: null,
  expiration: null,
  token: 'AnyoneWithThisToken',
  uid_file_owner: 'anna',
  note: '',
  label: 'for the accountant',
  path: '/Projects/budget.xlsx',
  item_type: 'file',
  share_with: '3|$argon2id$v=19$m=65536,t=4,p=1$fakesalt$fakehash',
  share_with_displayname: '(Shared link)',
  password: '3|$argon2id$v=19$m=65536,t=4,p=1$fakesalt$fakehash',
  send_password_by_talk: false,
  url: 'https://cloud.example.nl/s/AnyoneWithThisToken',
  mail_send: 0,
  hide_download: 0,
};

describe('a Nextcloud share is kept without what opens it', () => {
  it('a public link keeps its path, type and permissions, and loses its token, its address and its password hash — the finding', async () => {
    const raw = await nextcloudRaw(NEXTCLOUD_LINK);

    for (const key of ['token', 'url', 'password', 'share_with']) expect(raw, key).not.toHaveProperty(key);
    expect(JSON.stringify(raw)).not.toContain('AnyoneWithThisToken');
    expect(JSON.stringify(raw)).not.toContain('argon2id');
    expect(raw).toMatchObject({
      share_type: 3,
      path: '/Projects/budget.xlsx',
      permissions: 1,
      item_type: 'file',
      label: 'for the accountant',
      share_with_displayname: '(Shared link)',
      send_password_by_talk: false,
    });
  });

  it('a link without a password keeps the empty share_with it came with', async () => {
    const raw = await nextcloudRaw({ ...NEXTCLOUD_LINK, share_with: null, password: null });

    expect(raw).toMatchObject({ share_with: null, password: null });
    expect(raw).not.toHaveProperty('token');
    expect(raw).not.toHaveProperty('url');
  });

  it('a share by mail loses the token its recipient was sent and its password hash, and keeps the address', async () => {
    const raw = await nextcloudRaw({
      id: '13',
      share_type: 4,
      share_with: 'bram@example.nl',
      token: 'TheRecipientsToken',
      password: '3|$argon2id$v=19$m=65536,t=4,p=1$fakesalt$fakehash',
      path: '/Plans',
      permissions: 1,
    });

    expect(raw).toEqual({ id: '13', share_type: 4, share_with: 'bram@example.nl', path: '/Plans', permissions: 1 });
  });

  it('a user share is stored as Nextcloud sent it', async () => {
    const item = {
      id: '14',
      share_type: 0,
      uid_owner: 'anna',
      share_with: 'carla',
      share_with_displayname: 'Carla',
      token: null,
      path: '/Plans',
      item_type: 'folder',
      permissions: 31,
    };

    expect(await nextcloudRaw(item)).toEqual(item);
  });
});

describe('a Graph share is kept without what opens it', () => {
  it('a link loses its address, the embed code that carries it and its share token, and keeps its type and scope', async () => {
    const raw = await graphRaw({
      id: 'p-1',
      roles: ['write'],
      shareId: 'u!AnyoneWithThisShareId',
      hasPassword: false,
      link: {
        scope: 'anonymous',
        type: 'edit',
        webUrl: 'https://contoso-my.sharepoint.com/:x:/g/personal/anna/AnyoneWithThisUrl',
        webHtml: '<iframe src="https://contoso-my.sharepoint.com/AnyoneWithThisUrl"></iframe>',
        preventsDownload: false,
      },
    });

    expect(raw).toEqual({
      id: 'p-1',
      roles: ['write'],
      hasPassword: false,
      link: { scope: 'anonymous', type: 'edit', preventsDownload: false },
    });
  });

  it('a person’s grant is stored as Graph sent it', async () => {
    const entry = {
      id: 'p-2',
      roles: ['read'],
      grantedToV2: { user: { displayName: 'Carla', email: 'carla@example.nl' } },
      shareId: 'carla-invite',
    };

    expect(await graphRaw(entry)).toEqual(entry);
  });
});

describe('a Dropbox link is kept without what opens it', () => {
  it('keeps what the link is, and loses its address under whatever name it came', async () => {
    const raw = await dropboxRaw({
      '.tag': 'file',
      id: 'id:a4ayc_80_OEAAAAAAAAAXw',
      url: 'https://www.dropbox.com/scl/fi/abc/budget.xlsx?rlkey=AnyoneWithThisKey&dl=0',
      // No such field is in Dropbox's description today. One it adds later is left out as well.
      preview_url: 'https://www.dropbox.com/scl/fi/abc/budget.xlsx?rlkey=AnyoneWithThisKey',
      name: 'budget.xlsx',
      path_lower: '/projects/budget.xlsx',
      expires: '2999-12-31T00:00:00Z',
      team_member_info: { display_name: 'Anna', team_info: { id: 'dbtid:AnyoneWithThisKey', name: 'A team' } },
      link_permissions: {
        resolved_visibility: { '.tag': 'password' },
        link_access_level: { '.tag': 'viewer' },
        require_password: true,
        can_revoke: true,
      },
    });

    expect(raw).not.toContain('AnyoneWithThisKey');
    expect(raw).not.toMatch(/https?:|url/);
    expect(JSON.parse(raw)).toEqual({
      '.tag': 'file',
      id: 'id:a4ayc_80_OEAAAAAAAAAXw',
      name: 'budget.xlsx',
      expires: '2999-12-31T00:00:00Z',
      link_permissions: {
        resolved_visibility: { '.tag': 'password' },
        link_access_level: { '.tag': 'viewer' },
        require_password: true,
      },
    });
  });
});
