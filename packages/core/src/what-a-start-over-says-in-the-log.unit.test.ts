// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT A START OVER SAYS IN THE OPERATOR'S LOG (workplan 0190 T10, 2027-01-02). It is about what somebody is throwing away, and other people read that log. A line called
 * a folder by the first signs of a hash, and then repeated what the server had said of it: the whole address, with the login in it and the folder's
 * name at its end. No name, no login and no address is in any of these lines, whichever of the accounts says no, and at which step. What was answered is.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aboutThese, asMappingId, asTenantId, type Ledger, type PlaceRemoval } from '@openmig/shared';
import { davAccount } from '../../engines/src/__testing__/dav-account.ts';
import { WebDAVTargetWriter } from '../../engines/src/webdav-target-writer.ts';
import { startingOver } from './__testing__/start-over.ts';
import { withoutWhatIsTheirs } from './start-over.ts';

let said: string[] = [];
beforeEach(() => {
  said = [];
  for (const how of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, how).mockImplementation((...args: unknown[]) => void said.push(args.map(String).join(' ')));
});
afterEach(() => vi.restoreAllMocks());

const THEIRS = /Psychiater|brief|robin|example/i;
const ROOT = '/remote.php/dav/files/robin.jansen';
const at = (path: string): string => `https://cloud.example.com${ROOT}/${encodeURI(path)}`;
/** The lines that hold these words, and that none of all lines has anything of theirs. */
const lines = (words: string): string[] => {
  expect(said.filter((line) => THEIRS.test(line))).toEqual([]);
  return said.filter((line) => line.includes(words));
};

async function copied() {
  const all = startingOver();
  all.put('Psychiater/Brieven/brief aan Robin.txt');
  for (let n = 0; n < 4; n += 1) all.put(`Work/${n}.txt`);
  await all.pass();
  return all;
}

describe('a line of a start over names nobody and nothing', () => {
  it('where a Nextcloud has a folder locked, and so it stays', async () => {
    const all = await copied();
    const account = davAccount(ROOT, {});
    for (const path of ['', '/Psychiater', '/Psychiater/Brieven', '/Work']) account.put(`${ROOT}${path}`, 'folder');
    const locked = { status: 423, headers: {}, body: 'locked', bodyBytes: new Uint8Array() };
    const writer = new WebDAVTargetWriter(
      { url: `https://cloud.example.com${ROOT}`, username: 'robin.jansen', password: 'p' },
      {
        ledger: {} as Ledger, tenantId: asTenantId('01900190-e29b-41d4-a716-446655440001'), mappingId: asMappingId('01900190-e29b-41d4-a716-446655440002'),
        httpClient: { request: async (asked: { method: string }) => (asked.method === 'DELETE' ? locked : account.client.request(asked as never)) } as never,
      },
    );
    // What the books say that the folder was made as is the other account's word for it, which this one does not know.
    Object.assign(all.target, { removePlace: (path: string, options?: { readonly onlyLook?: boolean }): Promise<PlaceRemoval> => writer.removePlace(`/${path}`, options?.onlyLook ? { onlyLook: true } : {}) });
    await all.startsOver();
    expect(all.there.size).toBe(0);
    expect(lines('could not be removed, so it stays').length).toBeGreaterThan(0);
    expect(lines('423')).toEqual(lines('could not be removed, so it stays'));
  });

  it('where nobody can say whether a folder is there, and what the server was asked about is one that it lies in', async () => {
    const all = await copied();
    Object.assign(all.target, {
      placesOf: async ({ path }: { readonly path: string }) => {
        const above = path.split('/')[0]!;
        throw new Error(path.includes('/') ? `PROPFIND on ${above} failed with status 503: later` : `PROPFIND on ${at(above)}/ failed with status 503: later`);
      },
    });
    await all.startsOver();
    expect(lines('could not be looked for')).toHaveLength(3);
    expect(lines('status 503: later')).toHaveLength(3);
  });

  it('where the new account gives no answer about a copy', async () => {
    const all = await copied();
    await all.startsOver(() => {
      all.state.before = (what, path) => {
        if (what === 'look' || what === 'remove') throw new Error(`HEAD on ${at(path)} for robin@mail.example.com failed with status 502`);
      };
    });
    expect(lines('failed with status 502').length).toBeGreaterThan(4);
  });

  it('where the old one says no to a folder, and then to all of them', async () => {
    const all = await copied();
    const source = all.passDeps.source as { listSince: typeof all.passDeps.source.listSince };
    const list = source.listSince.bind(source);
    const refuses = new Set(['Psychiater/Brieven']);
    source.listSince = async (folder, cursor) => {
      if (refuses.has(folder.path)) throw new Error(`The server closed "${folder.path}" of robin@mail.example.com (${at(folder.path)}): 429`);
      return list(folder, cursor);
    };
    await all.press();
    await all.carryOut();
    expect(lines('could not be read, so what was copied from it stays')).toHaveLength(1);
    await all.confirm();
    for (const path of ['', 'Psychiater', 'Work']) refuses.add(path);
    await all.carryOut();
    expect(lines('no answer, so this run ends here')).toHaveLength(1);
    expect(lines('429').length).toBeGreaterThan(4);
  });
});

it('of an error\'s words every address goes, and each part of a name that it is about', () => {
  const err = (words: string, ...names: string[]) => withoutWhatIsTheirs(aboutThese(new Error(words), names.slice(0, 1)), names.slice(1));
  expect(err('GET https://cal.example.com/robin%20jansen/Werk/ said 500')).toBe('GET [address left out] said 500');
  expect(err('DELETE /dav/files/robin/a.txt said 423')).toBe('DELETE [address left out] said 423');
  expect(err('No mailbox for <robin@mail.example.com>: 550')).toBe('No mailbox for <[address left out]>: 550');
  expect(err('"Trips/Lisbon 2024" and Trips and Lisbon 2024: gone', 'Work', 'Trips/Lisbon 2024')).toBe('"[name left out]" and [name left out] and [name left out]: gone');
  expect(err('https://cal.example.com/u/Lisbon%202024/ and then 503', 'Lisbon 2024')).toBe('[address left out] and then 503');
  // And what says what was wrong stays.
  for (const words of ['connect ECONNREFUSED 10.0.0.5:993', 'HTTP/1.1 503 and/or later', 'JMAP Email/set failed: serverFail', 'TLS 1.2 // 1.3']) expect(err(words)).toBe(words);
});
