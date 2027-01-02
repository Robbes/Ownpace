// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE KEYBOARD GOES ALONG IN THE SAME STEP (0189 T17, F35; 2026-12-31).
 *
 * A button goes, and what it led to takes its place: a question, an answer, a box. The
 * keyboard goes with it. Where `useEffect` moved it, that was one step later than the
 * page: for a moment the focus was nowhere, which a screen reader can say and a key that
 * was still down can use. And a test that looked in between was red by chance (#2707).
 * `useLayoutEffect` runs before anybody sees the page, so there is no moment between.
 *
 * So the places where focus follows later are named here, each with what it waits for.
 * A new one is to be of the first kind, or gets its reason.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const WEB = import.meta.dirname;

/** Where focus may come later than the page, how often, and why. */
const LATER: Readonly<Record<string, readonly [number, string]>> = {
  'components/AddressStep.tsx': [1, 'it tells the step around it that the focus is taken'],
  'components/BroughtIntoView.tsx': [1, 'it waits until everything on the page is read'],
  'components/Layout.tsx': [1, 'the drawer slides in, and cannot take focus before it does'],
  'components/StartOverPanel.tsx': [1, 'it listens for focus that leaves the question'],
  'components/queues/DeleteAllPanel.tsx': [1, 'it listens for focus that leaves the dialog'],
  'components/queues/OldCopiesPanel.tsx': [1, 'it listens for focus that leaves the question'],
  'components/queues/primitives.tsx': [1, 'the row may stay for a while after its answer'],
  'pages/Sharing.tsx': [1, 'it looks after each drawing whether the button is still there'],
};

/** Each `useEffect` in a source, with all that is in it. */
function effectsOf(source: string): string[] {
  const found: string[] = [];
  for (const { index } of source.matchAll(/(?<!\w)useEffect\(/g)) {
    let depth = 0;
    let at = source.indexOf('(', index);
    do {
      depth += source[at] === '(' ? 1 : source[at] === ')' ? -1 : 0;
      at += 1;
    } while (depth > 0 && at < source.length);
    found.push(source.slice(index, at));
  }
  return found;
}

function files(dir = WEB): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const later = (source: string): number => effectsOf(source).filter((one) => one.includes('.focus(')).length;

describe('where the app moves the focus', () => {
  it('does so in the same step as the page, but for the places named above', () => {
    const found = Object.fromEntries(
      files()
        .map((path) => [relative(WEB, path).replace(/\\/g, '/'), later(readFileSync(path, 'utf8'))] as const)
        .filter(([, n]) => n > 0),
    );
    expect(found).toEqual(Object.fromEntries(Object.entries(LATER).map(([path, [n]]) => [path, n])));
  });

  it('sees one that comes later, also over several lines, and none that comes along', () => {
    expect(later('React.useEffect(() => box.current?.focus(), []);')).toBe(1);
    expect(later('useEffect(() => {\n  if (asking) no.current?.focus();\n}, [asking]);')).toBe(1);
    expect(later('React.useLayoutEffect(() => box.current?.focus(), []);')).toBe(0);
    expect(later('React.useEffect(() => read(), []);\nbutton.current?.focus();')).toBe(0);
  });
});
