// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * *APPLY THE NEW ADDRESSES HERE TOO*, SENT WHERE EACH EDITION'S DOOR IS
 * (workplan 0168 D5; the data-path review's S5 (b), (d); the screens' review
 * S3).
 *
 * The press went to `/migrations/{id}/…` in both editions, and the appliance
 * answers `/mappings/{id}/…`, so on the appliance it reached nothing. Now it
 * goes under the mapping's own path, as the decisions do, and it names the
 * table the page showed by its press digest, which the page takes with the
 * browser's own SHA-256: pinned here to the digest both servers compare
 * (`addressTablePressDigest`), or every press would be refused as a table
 * that moved.
 *
 * AND WHERE THE BROWSER HAS NO `crypto.subtle` (an outside, read-only check of
 * 2026-12-01, RSK-01 F17). A browser offers `crypto.subtle` only in a secure
 * context: https, or localhost. The appliance opened over plain http on a
 * home-network address is neither, so every press of the address table said
 * "Not saved: Cannot read properties of undefined (reading 'digest')". There
 * the page now takes the same SHA-256 in plain TypeScript (`sha256.ts`), pinned
 * below to the published test vectors and to `crypto.subtle` itself.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { addressKey, addressTablePressDigest } from '@openmig/shared';

const { postMock, edition } = vi.hoisted(() => ({
  postMock: vi.fn(),
  edition: { selfhost: false },
}));

vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('axios')>();
  return {
    ...actual,
    default: {
      ...actual.default,
      create: () => ({
        get: vi.fn(),
        post: postMock,
        put: vi.fn(),
        delete: vi.fn(),
        interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
      }),
    },
  };
});

// VITE_EDITION is baked in at build time, so the edition is swapped here
// rather than through the environment (edition.unit.test.ts explains why).
vi.mock('./edition.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./edition.ts')>();
  return {
    ...actual,
    isSelfHost: () => edition.selfhost,
    mappingPath: (id: string) => actual.mappingPathFor(edition.selfhost ? 'selfhost' : 'managed', id),
  };
});

import { applyAddressChangesHere, pressDigestOf } from './address-change-service.ts';
import { sha256 } from './sha256.ts';

const row = (oldAddress: string, newAddress: string, state: 'confirmed' | 'proposed' = 'confirmed') => ({
  oldKey: addressKey(oldAddress),
  oldAddress,
  newAddress,
  state,
});

beforeEach(() => {
  postMock.mockReset();
  postMock.mockResolvedValue({ data: { applied: true } });
});

describe('the press, sent where each edition’s door is', () => {
  it.each([
    [false, '/migrations/m%201/address-changes/apply'],
    [true, '/mappings/m%201/address-changes/apply'],
  ] as const)('on the appliance %s, posts to %s with the digest the page showed', async (selfhost, path) => {
    edition.selfhost = selfhost;
    await applyAddressChangesHere('m 1', 'a'.repeat(64));
    expect(postMock).toHaveBeenCalledWith(path, { digest: 'a'.repeat(64) });
  });
});

const TABLES = [
  [],
  [row('ana@old.example.org', 'ana@example.org')],
  [row('Ben.Old@Old.Example.org', 'Ben@Example.org'), row('ana@old.example.org', 'ana@example.org')],
  [row('ana@old.example.org', 'ana@example.org'), row('carla@old.example.org', 'carla@example.org', 'proposed')],
  [row('dörte@old.example.org', 'dörte@example.org')],
];

describe('the digest the page sends', () => {
  it('is the press digest both servers compare, of the confirmed rows only', async () => {
    for (const rows of TABLES) {
      const confirmed = rows.filter((r) => r.state === 'confirmed');
      expect(await pressDigestOf(rows)).toBe(addressTablePressDigest(confirmed));
    }
  });
});

/** The browser's own, kept before any case below takes `crypto.subtle` away. */
const real = globalThis.crypto;
const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

describe('the digest, where the browser has no crypto.subtle (plain http on a home-network address)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is still the press digest both servers compare', async () => {
    // What such a browser has: `crypto`, with `getRandomValues`, and no `subtle`.
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) });
    expect(globalThis.crypto.subtle).toBeUndefined();
    for (const rows of TABLES) {
      const confirmed = rows.filter((r) => r.state === 'confirmed');
      expect(await pressDigestOf(rows)).toBe(addressTablePressDigest(confirmed));
    }
  });

  it('is still the press digest where the browser has no crypto at all', async () => {
    vi.stubGlobal('crypto', undefined);
    const rows = TABLES[2]!;
    expect(await pressDigestOf(rows)).toBe(addressTablePressDigest(rows));
  });
});

describe('the SHA-256 the page falls back on', () => {
  it('answers the published test vectors (FIPS 180-2, appendix B, and the million a)', () => {
    const text = (s: string) => new TextEncoder().encode(s);
    expect(hex(sha256(text('')))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(hex(sha256(text('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(hex(sha256(text('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')))).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
    expect(
      hex(
        sha256(
          text(
            'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu',
          ),
        ),
      ),
    ).toBe('cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1');
    expect(hex(sha256(text('a'.repeat(1_000_000))))).toBe(
      'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0',
    );
  });

  it('answers byte for byte what crypto.subtle answers, at every length across the block edges', async () => {
    // Every length from 0 to 200 crosses the padding's three cases (room for
    // the length in this block, not, and exactly a block), and the larger
    // ones walk many blocks. Random bytes, so a byte-order slip cannot hide
    // behind an input made of one repeated character.
    const lengths = [...Array.from({ length: 201 }, (_, i) => i), 511, 512, 513, 4096, 65_536];
    for (const length of lengths) {
      const bytes = real.getRandomValues(new Uint8Array(length));
      const expected = new Uint8Array(await real.subtle.digest('SHA-256', bytes));
      expect(hex(sha256(bytes)), `length ${length}`).toBe(hex(expected));
    }
  });
});
