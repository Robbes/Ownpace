// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE UNIT FOR A SIZE (the owner, 2026-12-29: *"use the same: 1,024 MB is 1
 * GB"*; ADR-0014, *Amendment 2026-12-29*; workplan 0189, small finding q).
 *
 * Two units stood side by side for months: sizes on a screen went by 1,024,
 * and everything about a plan by 1,000. Each number was right by itself, so
 * no test of either noticed. One mailbox read 3,2 GB on one line and 3,4 GB on
 * the next. It had happened once before, within one file (`routes/billing`,
 * 2026-09-09), and was mended there by hand.
 *
 * The unit now lives in one place, `packages/shared/src/gb.ts`. This guard
 * holds that it stays the only one:
 *
 *  1. no source file of the service, the app, the jobs or a connector writes
 *     a GB as a thousand million bytes, or a TB as a thousand GB;
 *  2. the site's own table, which cannot import the app's, counts a TB as the
 *     app does;
 *  3. the sizes a screen writes for things a person can count step by the
 *     same number (`formatBytes`).
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GB_PER_TB, UNITS_PER_STEP } from '../packages/shared/src/gb.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Where a size is worked out or written: about a plan, and about a file a destination will not take. */
const TREES = [
  'packages/managed/src',
  'apps/api/src',
  'apps/worker/src',
  'apps/web/src',
  'packages/ledger/src',
  'packages/shared/src',
  'packages/core/src',
  'packages/connectors/src',
  'packages/engines/src',
];

/** A line one of the shapes below meets that is no size, with what it is instead. */
const NOT_A_SIZE: Readonly<Record<string, string>> = {
  'packages/shared/src/unreadable-answer.ts': 'how many keys an answer may have',
};

/** Every source file under a tree that ships: no test, no fixture. */
function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__testing__' || entry.name === 'node_modules' ? [] : sources(path);
    return /\.(ts|tsx|mjs)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

/**
 * A GB written as a thousand million bytes, or a TB as a thousand GB: the
 * shapes the old unit was written in. A number of milliseconds or of rows is
 * none of them.
 */
const BY_THE_THOUSAND = [
  /\b1e9\b/,
  /\b1_000_000_000\b/,
  /\b1000000000\b/,
  /\b1000\s*\*\*\s*3\b/,
  /GB_PER_TB\s*=\s*1000\b/,
  /\bgb\s*>=\s*1000\b/,
  /\bgb\s*\/\s*1000?\b/,
  // A MB as a thousand thousand bytes, or a GB as a thousand of those.
  /\b1000\s*\*\s*(?:1000|KB|MB)\b/,
];

describe('one unit for a size', () => {
  it('reads enough files to say anything', () => {
    for (const tree of TREES) expect(sources(tree).length, tree).toBeGreaterThan(10);
  });

  it('is the only one: no file of the service, the app, the jobs or a connector counts by the thousand', () => {
    const found: string[] = [];
    for (const file of TREES.flatMap(sources).filter((f) => !(f in NOT_A_SIZE))) {
      const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
      lines.forEach((line, i) => {
        // What a comment says about the unit that was is history, not arithmetic.
        const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '');
        if (BY_THE_THOUSAND.some((shape) => shape.test(code))) found.push(`${relative(ROOT, join(ROOT, file))}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(found, `\nA size is counted by 1,024 (packages/shared/src/gb.ts). These count by the thousand:\n${found.join('\n')}\n`).toEqual([]);
  });

  it('is the site’s too: its table counts a TB as the app’s does', () => {
    // Read, not imported: the site's module asks for its build's settings as it loads.
    const prices = readFileSync(join(ROOT, 'site/prices.mjs'), 'utf8');
    const written = /^export const GB_PER_TB = (\d+);$/m.exec(prices);
    expect(written, 'site/prices.mjs no longer writes GB_PER_TB as a number: say here how it counts a TB').not.toBeNull();
    expect(Number(written![1])).toBe(GB_PER_TB);
  });

  it('is the screens’ own: a size somebody can count steps by the same number', () => {
    const bytes = readFileSync(join(ROOT, 'apps/web/src/i18n/bytes.ts'), 'utf8');
    const steps = [...bytes.matchAll(/n\s*(?:>=|\/=)\s*(\d+)/g)].map((m) => Number(m[1]));
    expect(steps.length, 'formatBytes no longer reads as it did: say here how it steps').toBeGreaterThan(0);
    for (const step of steps) expect(step).toBe(UNITS_PER_STEP);
  });
});
