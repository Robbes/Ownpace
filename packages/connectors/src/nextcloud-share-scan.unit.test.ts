// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The Nextcloud source-share scan (0104 T2). What these hold:
 *
 *  1. A GET, origin-rooted, with the OCS header — the same three lessons
 *     the share CREATE already paid for. And a second one, whether anybody
 *     shares something with this account, which is copied as well.
 *  2. A link becomes `viaLink` with NO grantee (the queue's manual lane); a
 *     user or mail share becomes a grantee `mapGrant` can judge.
 *  3. Role words match the queue's fixtures: write-ish bits say 'writer'.
 *  4. A server without OCS becomes an honest blind spot, never a crash —
 *     the inventory's own refusal shape.
 */

import { describe, it, expect } from 'vitest';
import type { HttpClient, HttpRequestOptions } from './dav-http.types.ts';
import {
  ACCOUNT_ROOT,
  roleFromPermissionBits,
  scanNextcloudShares,
} from './nextcloud-share-scan.ts';
import { fileSharingLine, groupShareGrants } from '@openmig/shared';

function fakeHttp(status: number, body: string) {
  const calls: HttpRequestOptions[] = [];
  const httpClient: HttpClient = {
    async request(options) {
      calls.push(options);
      return { status, body, headers: {} };
    },
  };
  return { httpClient, calls };
}

const OPTIONS = (httpClient: HttpClient) => ({
  webdavUrl: 'https://cloud.example.nl/remote.php/dav/files/anna/',
  username: 'anna',
  password: 'secret',
  httpClient,
});

function envelope(data: unknown) {
  return JSON.stringify({ ocs: { meta: { status: 'ok', statuscode: 200 }, data } });
}

describe('scanNextcloudShares', () => {
  it('GETs the ORIGIN-rooted shares endpoint with the OCS header', async () => {
    const { httpClient, calls } = fakeHttp(200, envelope([]));

    const listing = await scanNextcloudShares(OPTIONS(httpClient));

    expect(listing).toEqual({ kind: 'listed', grants: [] });
    expect(calls[0]!.url).toBe(
      'https://cloud.example.nl/ocs/v2.php/apps/files_sharing/api/v1/shares?format=json',
    );
    expect(calls[0]!.method).toBe('GET');
    expect(calls[0]!.headers!['OCS-APIRequest']).toBe('true');
  });

  it('maps a mail share and a user share to grantees, a link to viaLink with none', async () => {
    const { httpClient } = fakeHttp(
      200,
      envelope([
        { share_type: 4, share_with: 'anna@example.nl', path: '/Projects/budget.xlsx', permissions: 19 },
        { share_type: 0, share_with: 'bram', path: '/Plans', permissions: 1 },
        { share_type: 3, path: '/Public.pdf', permissions: 1 },
      ]),
    );

    const listing = await scanNextcloudShares(OPTIONS(httpClient));
    if (listing.kind !== 'listed') throw new Error(listing.reason);

    expect(listing.grants).toHaveLength(3);
    expect(listing.grants[0]).toMatchObject({
      subject: 'drive_item',
      on: 'Projects/budget.xlsx',
      grantee: 'anna@example.nl',
      role: 'writer',
    });
    expect(listing.grants[1]).toMatchObject({ on: 'Plans', grantee: 'bram', role: 'reader' });
    expect(listing.grants[2]).toMatchObject({ on: 'Public.pdf', viaLink: true });
    expect(listing.grants[2]!.grantee).toBeUndefined();
  });

  /** In the new account a name is another one's, or nobody's: a group `admin` is there too, as who runs the server. */
  it('says beside the right who has it, where that is no person of this server and no address', async () => {
    const rights = async (share_type: number | undefined, share_with: string) => {
      const { httpClient } = fakeHttp(200, envelope([{ share_type, share_with, path: '/Accounts', permissions: 31 }]));
      const listing = await scanNextcloudShares(OPTIONS(httpClient));
      return listing.kind === 'listed' ? listing.grants.map(({ grantee, role }) => `${grantee}: ${role}`) : [];
    };
    expect(await rights(0, 'bram')).toEqual(['bram: writer']);
    expect(await rights(4, 'bram@example.org')).toEqual(['bram@example.org: writer']);
    // A group, a team, a group on another server and a room of Talk.
    for (const kind of [1, 7, 9, 10]) expect(await rights(kind, 'admin'), String(kind)).toEqual(['admin: writer (group)']);
    expect(await rights(6, 'bram@cloud.example.org')).toEqual(['bram@cloud.example.org: writer (another server)']);
    // And one that nobody here knows, or that the server did not say.
    for (const kind of [12, undefined]) expect(await rights(kind, '27'), String(kind)).toEqual(['27: writer (no address)']);
  });

  it('says the name each shared thing was given, apart from its folders, and none without a path (0162)', async () => {
    const { httpClient } = fakeHttp(
      200,
      envelope([
        { share_type: 0, share_with: 'anna', path: '/Projects/[Ownpace-test] budget.xlsx', permissions: 1 },
        { share_type: 0, share_with: 'bram', path: '/[Ownpace-test] Plans/', permissions: 1, item_type: 'folder' },
        { share_type: 0, share_with: 'carla', path: '/Top.pdf', permissions: 1 },
        { share_type: 0, share_with: 'dora', permissions: 1 },
      ]),
    );

    const listing = await scanNextcloudShares(OPTIONS(httpClient));
    if (listing.kind !== 'listed') throw new Error(listing.reason);

    expect(listing.grants.map((g) => g.ownName)).toEqual([
      '[Ownpace-test] budget.xlsx',
      '[Ownpace-test] Plans',
      'Top.pdf',
      undefined,
    ]);
    expect(listing.grants[3]).not.toHaveProperty('ownName');
  });

  it('a server without OCS is a blind spot with the body shown, never a crash', async () => {
    const { httpClient } = fakeHttp(404, '<html>plain WebDAV, no OCS here</html>');

    const listing = await scanNextcloudShares(OPTIONS(httpClient));

    expect(listing.kind).toBe('not_discoverable');
    if (listing.kind === 'not_discoverable') expect(listing.reason).toContain('no OCS here');
  });

  it("a refusal inside the envelope carries the server's own sentence", async () => {
    const { httpClient } = fakeHttp(
      401,
      JSON.stringify({ ocs: { meta: { status: 'failure', statuscode: 997, message: 'Current user is not logged in' } } }),
    );

    const listing = await scanNextcloudShares(OPTIONS(httpClient));

    expect(listing.kind).toBe('not_discoverable');
    if (listing.kind === 'not_discoverable')
      expect(listing.reason).toContain('Current user is not logged in');
  });

  // For the page (workplan 0052 T7): whoever is told to try again later may.
  it('says that asking again may help only where it may', async () => {
    const lineAfter = async (status: number, body = '') => {
      const listing = await scanNextcloudShares(OPTIONS(fakeHttp(status, body).httpClient));
      return listing.kind === 'listed' ? 'listed' : listing.line;
    };
    const again = fileSharingLine(undefined, 'again');
    const envelope = JSON.stringify({ ocs: { meta: { status: 'failure', message: 'in maintenance mode' } } });
    expect(await lineAfter(503, '<html>bad gateway</html>')).toEqual(again);
    expect(await lineAfter(503, envelope)).toEqual(again);
    expect(await lineAfter(429, envelope)).toEqual(again);
    // No OCS: the same tomorrow. And whatever else a Nextcloud answers is said as it came.
    expect(await lineAfter(404, '<html>plain WebDAV</html>')).toBeUndefined();
    expect(await lineAfter(403, envelope)).toEqual(fileSharingLine(undefined, { said: 'in maintenance mode' }));
    const unreachable = { request: async () => Promise.reject(new Error('ECONNREFUSED')) } as unknown as Parameters<typeof OPTIONS>[0];
    const listing = await scanNextcloudShares(OPTIONS(unreachable));
    expect(listing).toMatchObject({ kind: 'not_discoverable', line: again });
  });

  it('tells a sign-in that is refused, as after a changed password, from all of those', async () => {
    const refused = JSON.stringify({ ocs: { meta: { status: 'failure', statuscode: 997, message: 'Current user is not logged in' } } });
    for (const body of [refused, '<html>sign in</html>']) {
      const listing = await scanNextcloudShares(OPTIONS(fakeHttp(401, body).httpClient));
      expect(listing).toMatchObject({ kind: 'not_discoverable', needs: 'signIn' });
      expect(listing).not.toHaveProperty('line');
    }
  });

  /** One that answers each of the two questions for itself. */
  const cloud = (own: unknown, received: { status: number; body: string }, webdavUrl = 'https://cloud.example.nl/remote.php/dav/files/anna/') =>
    scanNextcloudShares({
      ...OPTIONS({
        request: async ({ url }) => ({ headers: {}, ...(url.includes('shared_with_me=true') ? received : { status: 200, body: envelope(own) }) }),
      }),
      webdavUrl,
    });
  const shared = (path: string) => ({ share_type: 0, share_with: 'bram', permissions: 1, item_type: 'folder', path });
  const none = { status: 200, body: envelope([]) };

  it('says that somebody else shares with the account, and so it does where the server does not say that nobody does', async () => {
    expect(await cloud([], none)).toEqual({ kind: 'listed', grants: [] });
    for (const received of [{ status: 200, body: envelope([shared('/Family')]) }, { status: 500, body: 'busy' }, { status: 200, body: envelope({}) }]) {
      expect(await cloud([], received)).toEqual({ kind: 'listed', grants: [], fromOthers: true });
    }
  });

  it('lists what is in the folder that its address ends in, and each folder around it, and nothing beside it', async () => {
    const own = ['/Work', '/Work/Ada', '/Work/Ada/Plans', '/Work/Ada 2', '/Home'].map(shared);
    const listing = await cloud(own, { status: 200, body: envelope([shared('/Family')]) }, 'https://cloud.example.nl/remote.php/dav/files/anna/Work/Ada/');
    expect(listing.kind === 'listed' && listing.grants.map((g) => g.on)).toEqual(['Work', 'Work/Ada', 'Work/Ada/Plans']);
    // And what somebody shares beside that folder is not copied.
    expect(listing).not.toHaveProperty('fromOthers');
  });
});

describe('roleFromPermissionBits', () => {
  it('write-ish bits say writer; bare read says reader — the words mapGrant judges', () => {
    expect(roleFromPermissionBits(1)).toBe('reader');
    expect(roleFromPermissionBits(17)).toBe('reader'); // read + share, still no writes
    expect(roleFromPermissionBits(15)).toBe('writer');
    expect(roleFromPermissionBits(3)).toBe('writer');
    expect(roleFromPermissionBits(undefined)).toBe('reader');
  });
});

/**
 * WHERE THE THING SITS — the two fields this scan was already being handed
 * and was throwing away (2026-09-19).
 *
 * The fold (workplan 0123 T4) turns a shared folder and its contents into one
 * row. It was built for Google Drive and had never worked on a Nextcloud
 * source at all: every row came back unplaced, so every row was listed on its
 * own and a folder press had no folder to press. OCS answers `path` and
 * `item_type` in the response the scan already makes.
 *
 * The last test here is the one that matters: it runs the REAL grouping rule
 * over what this scan produces, because "the fields are populated" and "a
 * folder folds" are different claims, and only the second is the feature.
 */
describe('where a shared thing sits', () => {
  const folderShare = {
    share_type: 4,
    share_with: 'anna@example.test',
    path: '/Photos',
    item_type: 'folder',
    permissions: 1,
  };
  const childShare = {
    share_type: 4,
    share_with: 'anna@example.test',
    path: '/Photos/IMG_1.jpg',
    item_type: 'file',
    permissions: 1,
  };

  it('reads the container out of the path, and the root for a top-level share', async () => {
    const { httpClient } = fakeHttp(200, envelope([folderShare, childShare]));
    const listing = await scanNextcloudShares(OPTIONS(httpClient));

    expect(listing.kind).toBe('listed');
    if (listing.kind !== 'listed') return;
    expect(listing.grants[0]).toMatchObject({
      itemKey: 'Photos',
      parentKey: ACCOUNT_ROOT,
      isContainer: true,
    });
    expect(listing.grants[1]).toMatchObject({
      itemKey: 'Photos/IMG_1.jpg',
      parentKey: 'Photos',
      isContainer: false,
    });
  });

  it('says NOTHING about a share whose item_type OCS did not give', async () => {
    // `false` is the claim "this is not a folder", and the fold treats a
    // container differently from a thing inside one. Hard rule 9: an OCS that
    // did not say must not be read as one that said no.
    const { httpClient } = fakeHttp(
      200,
      envelope([{ share_type: 0, share_with: 'bram', path: '/Notes.txt', permissions: 1 }]),
    );
    const listing = await scanNextcloudShares(OPTIONS(httpClient));

    expect(listing.kind).toBe('listed');
    if (listing.kind !== 'listed') return;
    expect(listing.grants[0]).toMatchObject({ itemKey: 'Notes.txt', parentKey: ACCOUNT_ROOT });
    expect(listing.grants[0]).not.toHaveProperty('isContainer');
  });

  it('places a share with no path NOWHERE, rather than at the root', async () => {
    // The root is a real answer. "OCS gave us no path" is a different one, and
    // a row placed at the root on the strength of a missing field would fold
    // in beside shares it may have nothing to do with.
    const { httpClient } = fakeHttp(200, envelope([{ share_type: 3, permissions: 1 }]));
    const listing = await scanNextcloudShares(OPTIONS(httpClient));

    expect(listing.kind).toBe('listed');
    if (listing.kind !== 'listed') return;
    expect(listing.grants[0]).not.toHaveProperty('itemKey');
    expect(listing.grants[0]).not.toHaveProperty('parentKey');
  });

  it('FOLDS: the real grouping rule turns the folder and its child into one group', async () => {
    // The claim the whole change exists for, checked against the rule itself
    // rather than against the shape of the fields. Before this, both rows came
    // back unplaced and `groups` was empty — which is what a folder press
    // answers `no_such_folder` to.
    const { httpClient } = fakeHttp(200, envelope([folderShare, childShare]));
    const listing = await scanNextcloudShares(OPTIONS(httpClient));
    if (listing.kind !== 'listed') throw new Error('the scan did not list');

    const grouped = groupShareGrants(
      listing.grants.map((g, i) => ({
        id: `row-${i}`,
        onLabel: g.on,
        role: g.role,
        ...(g.grantee ? { grantee: g.grantee } : {}),
        ...(g.itemKey ? { itemKey: g.itemKey } : {}),
        ...(g.parentKey ? { parentKey: g.parentKey } : {}),
        ...(g.isContainer !== undefined ? { isContainer: g.isContainer } : {}),
      })),
    );

    expect(grouped.groups).toHaveLength(1);
    expect(grouped.groups[0]).toMatchObject({
      parentKey: 'Photos',
      label: 'Photos',
      items: 2,
      containerShared: true,
    });
    expect(grouped.standalone).toEqual([]);
  });
});
