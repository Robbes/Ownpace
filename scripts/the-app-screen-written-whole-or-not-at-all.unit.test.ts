// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE APP SCREEN, WRITTEN WHOLE OR NOT AT ALL (workplan 0006 §AD: an outside,
 * read-only check of 2026-12-20, RSK-01).
 *
 * `scripts/shoot-the-app-screen.mjs` photographs the person's page four times,
 * in two languages at two widths, and writes five files to `site/app-screen/`:
 * the four pictures and `screen.json`, their sizes and their words. Its header
 * said it "refuses to write anything when the page asked for an answer the
 * fixture does not have". It wrote each picture as soon as it was taken, and
 * looked for such answers once a page, so a refusal on the third page left two
 * pictures replaced and the rest as they were: a set whose sizes and words no
 * longer agree. A request the last page made after its own look was never
 * caught. Development only: the files are tracked, and the home page's guard
 * and the UI smoke catch most mixed sets, though not every one.
 *
 * Now every picture is kept in memory until the last is taken, the misses are
 * looked at once more after the browser has closed, and only then is anything
 * written. Read from the script's source, because running it needs a browser:
 *
 *  1. nothing inside the loop over the pages writes a file;
 *  2. after the loop, a look at `misses` that refuses comes before the first
 *     write in the script;
 *  3. the pictures, from memory, and `screen.json` are written after it.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = readFileSync(join(REPO_ROOT, 'scripts/shoot-the-app-screen.mjs'), 'utf8');

/**
 * The script without its comments, which say what it writes in words a call
 * would match. Block comments, then line comments that do not follow a colon,
 * so `http://` in a string stays.
 */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

/** A call that puts something on disk, or takes it off. */
const WRITE =
  /\b(?:writeFileSync|writeFile|appendFileSync|appendFile|mkdirSync|mkdir|createWriteStream|copyFileSync|copyFile|renameSync|rename|cpSync|rmSync|unlinkSync)\s*\(/g;

/** A look at `misses` that refuses: `if (misses.size > 0) throw …`. */
const REFUSES_ON_A_MISS = /if\s*\(\s*misses\.size\s*>\s*0\s*\)\s*\{?\s*throw\b/g;

/** Where the loop over the languages starts and ends, its braces counted. */
function theLoop(): { start: number; end: number } {
  const start = CODE.indexOf('for (const locale of LOCALES)');
  expect(start, 'the loop over the languages').toBeGreaterThan(-1);
  let depth = 0;
  for (let i = CODE.indexOf('{', start); i < CODE.length; i += 1) {
    if (CODE[i] === '{') depth += 1;
    else if (CODE[i] === '}' && --depth === 0) return { start, end: i };
  }
  throw new Error('the loop over the languages never closes');
}

const at = (pattern: RegExp): number[] => [...CODE.matchAll(pattern)].map((m) => m.index);

describe('the app screen is written whole, or not at all', () => {
  const loop = theLoop();
  const body = CODE.slice(loop.start, loop.end);

  it('takes every picture inside the loop, and writes none of them there (1)', () => {
    // The loop found is the one that photographs: its pages are shot in it.
    expect(body).toContain('page.screenshot(');
    expect(body.match(WRITE), 'a write inside the loop').toBeNull();
  });

  it('refuses on a miss after the loop, before the first write in the script (2)', () => {
    const writes = at(WRITE);
    expect(writes.length).toBeGreaterThan(0);
    const after = at(REFUSES_ON_A_MISS).filter((i) => i > loop.end);
    expect(after.length, 'a look at the misses after the loop').toBeGreaterThan(0);
    expect(Math.min(...writes)).toBeGreaterThan(after[0]!);
  });

  it('writes the pictures from memory, and screen.json, after that look (3)', () => {
    const look = at(REFUSES_ON_A_MISS).filter((i) => i > loop.end)[0] ?? Infinity;
    const rest = CODE.slice(look);
    expect(rest).toMatch(/for\s*\(\s*const\s*\[\s*file\s*,\s*bytes\s*\]\s*of\s+\w+\s*\)\s*writeFileSync\(\s*join\(\s*OUT\s*,\s*file\s*\)\s*,\s*bytes\s*\)/);
    expect(rest).toMatch(/writeFileSync\(\s*join\(\s*OUT\s*,\s*'screen\.json'\s*\)/);
  });
});
