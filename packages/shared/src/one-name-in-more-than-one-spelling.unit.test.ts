// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE NAME, IN MORE THAN ONE SPELLING (2026-12-30).
 *
 * What a DAV server names stands under the address that was asked, or it does
 * not. An address and an answer can spell one name in two ways, and both ends
 * compared them as text (`under-an-address.ts` says what that did). Held here:
 *
 *  1. every pair of spellings of one name is one name;
 *  2. a name that only begins as ours does is another name;
 *  3. what is left is handed on as the server wrote it, because it goes on to be
 *     a natural key: nothing in it is decoded, and one slash is taken off.
 */

import { describe, expect, it } from 'vitest';
import { namesInPath, pathAsItReads, underAddress } from './under-an-address.ts';

/** A name, and the ways a URL may spell it. */
const SPELLINGS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['anna', ['anna', '%61nna']],
  ['anna@gmail.com', ['anna@gmail.com', 'anna%40gmail.com']],
  ['Van Google', ['Van%20Google', 'Van Google']],
  ['Financiën', ['Financi%C3%ABn', 'Financi%c3%abn', 'Financiën']],
  ["O'Brien", ["O'Brien", 'O%27Brien']],
  ['Huis, tuin & keuken', ['Huis,%20tuin%20&%20keuken', 'Huis%2C%20tuin%20%26%20keuken']],
  // A `%` that escapes nothing: typed as it is, and escaped by the server.
  ['100% zeker', ['100%%20zeker', '100%25%20zeker']],
];

describe('the names in a path', () => {
  it.each(SPELLINGS)('reads each spelling of %s as that name', (name, spelled) => {
    for (const one of spelled) expect(namesInPath(`/remote.php/dav/files/${one}/`), one).toEqual(['remote.php', 'dav', 'files', name]);
  });

  it('counts no name between two slashes, and keeps escaped bytes that are no text as they came', () => {
    expect(namesInPath('//files///anna//')).toEqual(['files', 'anna']);
    expect(namesInPath('/')).toEqual([]);
    expect(namesInPath('/files/caf%E9/')).toEqual(['files', 'caf%E9']);
  });
});

describe('a path as it reads', () => {
  it.each(['Mijn%20map/foto%E2%80%99s/zee.jpg', 'a%2Fb.txt', '/twice//over/', '100%25%20zeker', ''])('is what it always was: %s', (path) => {
    expect(pathAsItReads(path)).toBe(decodeURIComponent(path));
  });

  it('keeps a name that is no text as it was written, and reads the others', () => {
    expect(() => decodeURIComponent('Mijn%20map/caf%E9/100%/zee.jpg')).toThrow();
    expect(pathAsItReads('Mijn%20map/caf%E9/100%/zee.jpg')).toBe('Mijn map/caf%E9/100%/zee.jpg');
  });
});

describe('what stands under an address', () => {
  it.each(SPELLINGS)('finds a file under %s, however either side spells it', (_name, spelled) => {
    for (const ours of spelled) {
      for (const theirs of spelled) {
        expect(underAddress(`/files/${ours}/`, `/files/${theirs}/Mijn%20map/plan.txt`), `${ours} and ${theirs}`).toBe('Mijn%20map/plan.txt');
        // The folder itself, with a slash at its end or without.
        expect(underAddress(`/files/${ours}/`, `/files/${theirs}/`), `${ours} and ${theirs}`).toBe('');
        expect(underAddress(`/files/${ours}`, `/files/${theirs}`), `${ours} and ${theirs}`).toBe('');
      }
    }
  });

  it.each([
    ['another account whose name begins the same', '/files/anna/', '/files/annabel/brief.txt'],
    ['another account at the same address but for its case', '/files/anna/', '/files/Anna/brief.txt'],
    ['the folder above', '/files/anna/', '/files/'],
    ['another place at the server', '/files/anna/', '/calendars/anna/work/'],
  ])('leaves out %s', (_what, front, path) => {
    expect(underAddress(front, path)).toBeUndefined();
  });

  it('hands on what is left as the server wrote it', () => {
    expect(underAddress('/files/anna/', '/files/anna/100%25%20zeker/a%2Fb.txt')).toBe('100%25%20zeker/a%2Fb.txt');
    expect(underAddress('/files/anna/', '/files/anna//twice.txt')).toBe('/twice.txt');
    expect(underAddress('/files/anna/', '/files/anna/map/')).toBe('map/');
  });

  it('takes everything at a server for ours when the address is the server itself', () => {
    expect(underAddress('/', '/map/plan.txt')).toBe('map/plan.txt');
    expect(underAddress('', '/map/plan.txt')).toBe('map/plan.txt');
  });
});
