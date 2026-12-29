// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHY A CUT TEXT MUST END IN A WHOLE CHARACTER (workplan 0178, 2026-12-29).
 *
 * The answer of an account's test is one `jsonb` value, and it keeps the
 * provider's words, shortened. `JSON.stringify` writes half an emoji as
 * `\ud83d`, which is JSON, and PostgreSQL refuses it: the whole answer is not
 * stored, for its last character. This asks a real database, so the reason
 * `packages/shared/src/whole-characters.ts` gives stays true or fails here.
 */

import { afterAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { shortened } from '@openmig/shared';

const db = new PGlite();
afterAll(async () => {
  await db.close();
});

const stored = async (words: string): Promise<unknown> =>
  (await db.query<{ v: { words: string } }>('SELECT $1::jsonb AS v', [JSON.stringify({ words })])).rows[0]?.v.words;

describe('a provider’s words in a jsonb column', () => {
  const said = `${'w'.repeat(9)}\u{1F44D} and more`;

  it('are refused when they end in half a character', async () => {
    await expect(stored(`${said.slice(0, 10)}…`)).rejects.toThrow(/json/i);
  });

  it('are stored when they are shortened by the shared rule', async () => {
    expect(await stored(shortened(said, 11))).toBe('wwwwwwwww…');
  });

  it('keep a whole emoji', async () => {
    expect(await stored(shortened(said, 13))).toBe('wwwwwwwww\u{1F44D}…');
  });
});
