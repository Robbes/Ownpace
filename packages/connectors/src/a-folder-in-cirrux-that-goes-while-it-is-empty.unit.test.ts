// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT THE CIRRUX WRITER WOULD REMOVE, AND THE FOLDERS THAT IT MADE (workplan 0190, 2027-01-02). Its trash takes a folder with all that is in it, and has no word
 * for "only while it is empty". It can be had back for 30 days, so an empty one goes there after a look.
 */
import { describe, expect, it } from 'vitest';
import { canOnlyLook, hasPlaces } from '@openmig/shared';
import { CirruxDriveApi } from './cirrux-drive-api.ts';
import { CirruxDriveTarget } from './cirrux-drive-target.ts';
import { CirruxTokenProvider } from './cirrux-token-provider.ts';
import { FakeCirrux, MemoryRotatingGrantStore } from './__testing__/cirrux-fake.ts';

function setup(instead?: (method: string, url: string) => Response | undefined) {
  const cirrux = new FakeCirrux({ refreshToken: 'rt-0' });
  const tokens = new CirruxTokenProvider({ clientId: 'test-client', store: new MemoryRotatingGrantStore('rt-0'), fetchImpl: cirrux.fetch });
  const fetchImpl = (async (url: string, init?: RequestInit) => instead?.(init?.method ?? 'GET', String(url)) ?? cirrux.fetch(url, init)) as typeof fetch;
  const target = new CirruxDriveTarget({ api: new CirruxDriveApi({ tokens, fetchImpl }), targetFolderPrefix: 'Old' });
  const told: Array<{ targetId: string }> = [];
  target.tellWhatYouMake(async (made) => void told.push(made));
  const changing = () => cirrux.requests.filter(({ method }) => method !== 'GET').map(({ method, path }) => `${method} ${path}`);
  return { cirrux, target, told, changing };
}

describe('a folder in Cirrux Drive', () => {
  it('is told as it is made, with those above it and our own one, and not where it was there', async () => {
    const { cirrux, target, told, changing } = setup();
    expect([canOnlyLook(target), hasPlaces(target)]).toEqual([true, true]);
    const old = cirrux.addFolder('old');
    await target.ensureDirectory({ path: 'Trips/2024' } as never);
    await target.ensureDirectory({ path: 'Trips/2024' } as never);
    expect(told).toMatchObject([{ name: 'Trips', depth: 1 }, { name: '2024', depth: 2 }]);
    const before = changing().length;
    expect(await target.placesOf({ path: 'Trips/2024' })).toMatchObject([{ targetId: old.uuid, name: 'old', depth: 0 }, ...told.map(({ targetId }) => ({ targetId }))]);
    expect(await target.placesOf({ path: 'Trips/2025' })).toHaveLength(2);
    expect(changing()).toHaveLength(before);
  });

  it('goes to the trash while it is empty, the deepest first', async () => {
    const { cirrux, target, changing } = setup();
    const [top, below] = [cirrux.addFolder('Trips'), ''];
    const inIt = cirrux.addFolder('2024', top.uuid);
    expect(await target.removePlace(top.uuid)).toEqual({ stays: 'not_empty', onlyPlaces: [inIt.uuid] });
    expect(await target.removePlace(inIt.uuid, { onlyLook: true })).toEqual({ removed: 'binned' });
    expect(changing()).toEqual([]);
    for (const { uuid } of [inIt, top]) expect(await target.removePlace(uuid)).toEqual({ removed: 'binned' });
    expect(await target.removePlace(top.uuid)).toEqual({ stays: 'gone' });
    await expect(target.removePlace(below)).rejects.toThrow('Nothing was changed');
  });

  it('stays with a file in it, one that is still on its way up too', async () => {
    const { cirrux, target, changing } = setup();
    const { uuid } = cirrux.addFolder('Trips');
    cirrux.addFile('film.mov', new Uint8Array(3), uuid).upload_status = 'uploading';
    expect(await target.removePlace(uuid)).toEqual({ stays: 'not_empty' });
    expect(changing()).toEqual([]);
  });

  it('stays where Cirrux says no, and nothing is said to be gone that it did not confirm', async () => {
    const trash = (status: number, body: object) => (method: string, url: string) => (method === 'POST' && url.endsWith('/trash') ? new Response(JSON.stringify(body), { status }) : undefined);
    const refused = setup(trash(403, { error: 'forbidden' }));
    expect(await refused.target.removePlace(refused.cirrux.addFolder('Trips').uuid)).toEqual({ stays: 'refused' });
    for (const [status, body] of [[200, {}], [503, {}]] as const) {
      const odd = setup(trash(status, body));
      await expect(odd.target.removePlace(odd.cirrux.addFolder('Trips').uuid)).rejects.toThrow();
    }
  });
});

describe('a look at a file in Cirrux Drive', () => {
  it('says what the removal does, and changes nothing', async () => {
    const { cirrux, target, changing } = setup();
    const { uuid } = cirrux.addFile('cv.pdf', new Uint8Array(3));
    const ours = { expectedTargetVersion: `cirrux:0:${uuid}`, onlyLook: true };
    expect(await target.removeItem(uuid, ours)).toEqual({ kind: 'binned' });
    expect(await target.removeItem(uuid, { onlyLook: true })).toEqual({ unversioned: true });
    cirrux.editInCirrux(uuid, new Uint8Array(4));
    expect(await target.removeItem(uuid, ours)).toEqual({ conflicted: true });
    cirrux.files.get(uuid)!.trashed = true;
    expect(await target.removeItem(uuid, ours)).toEqual({ kind: 'binned', gone: true });
    cirrux.files.delete(uuid);
    expect(await target.removeItem(uuid, ours)).toEqual({ kind: 'deleted', gone: true });
    expect(changing()).toEqual([]);
  });
});
