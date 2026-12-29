// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TEXT IS SHORTENED BY ONE RULE, WHICH KEEPS WHOLE CHARACTERS (workplan 0178, 2026-12-29).
 *
 * Ten places cut a text at a limit and put an ellipsis behind it, each with a
 * `slice` of its own. An emoji is two units of a JavaScript string, and a
 * `slice` between the two leaves half a character. A mail's subject then
 * ended in a question mark in a box, one sender's unsubscribe draft could not
 * be made into a link (`encodeURIComponent` throws on it), and PostgreSQL
 * refused the answer of an account's test, whose last word it was.
 *
 * `shortened` and `cutTo` (`packages/shared/src/whole-characters.ts`) cut
 * between characters. This reads the source of the service, the app, the jobs
 * and the packages, and refuses another `slice(0, …)` with an ellipsis behind
 * it. What it lets through by name is text that is never a person's or a
 * provider's: a hash in hexadecimal and an id.
 */

import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** A cut from the start with an ellipsis behind it, in a template or by joining. */
const CUT_WITH_AN_ELLIPSIS = /\.slice\(0,[^()]*(?:\([^()]*\)[^()]*)*\)(?:\.trim(?:End)?\(\))?(?:\}(?:…|\\u2026|\.\.\.)|\s*\+\s*['"`](?:…|\\u2026|\.\.\.))/g;

/** Cuts of what holds no emoji, each with what it is. */
const NOT_A_TEXT: ReadonlyMap<string, string> = new Map([
  ['apps/web/src/components/layout-context.ts', 'the middle of a migration’s id'],
  ['packages/connectors/src/apple-privacy-archive-reader.ts', 'a content hash, in hexadecimal'],
  ['packages/connectors/src/takeout-archive-reader.ts', 'a content hash, in hexadecimal'],
]);

const sources = execFileSync('git', ['ls-files', '--', ':(glob)apps/*/src/**', ':(glob)packages/*/src/**'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n')
  .filter((f) => /\.tsx?$/.test(f) && !/\.(?:unit|integration|e2e|ui)\.test\.tsx?$/.test(f))
  // Helpers of the tests: what they shorten is read by nobody but a builder.
  .filter((f) => !f.startsWith('packages/testing/') && !/\/__(?:tests|testing)__\//.test(f));

const cutsIn = (text: string): string[] => [...text.matchAll(CUT_WITH_AN_ELLIPSIS)].map((m) => m[0]);

describe('a text is shortened by one rule', () => {
  it('reads the source: hundreds of files, and the rule itself among them', () => {
    expect(sources.length).toBeGreaterThan(500);
    expect(sources).toContain('packages/shared/src/whole-characters.ts');
  });

  it('sees each way a cut was written before', () => {
    expect(cutsIn('`${flat.slice(0, CAP - 1)}…`')).toHaveLength(1);
    expect(cutsIn('`${plain.slice(0, MAX - 1).trimEnd()}…`')).toHaveLength(1);
    expect(cutsIn('`${text.slice(0, 400)}...`')).toHaveLength(1);
    expect(cutsIn("text.slice(0, limit(3)) + '…'")).toHaveLength(1);
    expect(cutsIn('`${iso.slice(0, 10)} and more`')).toHaveLength(0);
  });

  it('finds no other cut with an ellipsis behind it', () => {
    const found = sources
      .filter((f) => !NOT_A_TEXT.has(f))
      .flatMap((f) => cutsIn(readFileSync(join(ROOT, f), 'utf8')).map((cut) => `${f}: ${cut}`));
    expect(found, 'cut it with `shortened` or `cutTo` (packages/shared/src/whole-characters.ts)').toEqual([]);
  });

  it('lets through only files that still have such a cut', () => {
    for (const [file, what] of NOT_A_TEXT) {
      expect(cutsIn(readFileSync(join(ROOT, file), 'utf8')).length, `${file} (${what})`).toBeGreaterThan(0);
    }
  });
});
