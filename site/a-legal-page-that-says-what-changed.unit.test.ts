// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LEGAL PAGE THAT SAYS WHAT CHANGED (workplan 0189 T18, small finding o; the
 * owner, 2026-12-29: "18: yes to each").
 *
 * The privacy policy, the terms and the Alpha conditions kept their number,
 * 1.0, while their words changed on some days after the launch, and no page
 * said so. Each text now lists those days under its *Last updated* line, with
 * what changed. `scripts/a-version-the-tester-accepted.unit.test.ts` holds each
 * text's list to the legal README. This file holds what a reader is shown.
 *
 * On each of the six pages the list is drawn as a list, directly under the
 * header and before the list of sections. Each line opens with its day, a day
 * stays on one line, and the last line is the day the header calls *Last
 * updated*. The page shows as many days as the text writes.
 *
 * That last one is why this file exists. The build's `markdown()` takes a
 * wrapped line into the item above it only when the line is indented. A line
 * of the list wrapped without its two spaces ends the list there: the rest of
 * the sentence is drawn as a paragraph of its own, and the days after it as a
 * second list. The text would still hold every day, and the guard on the texts
 * would pass.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

// The build asks which app its buttons reach; the OTA's, as `site.unit.test.ts` sets it.
process.env.OWNPACE_APP_URL ??= 'https://app.ota.ownpace.eu';

/** The launch, as `scripts/a-version-the-tester-accepted.unit.test.ts` names it: the day each list counts from. */
const LAUNCH = '2026-12-22';

interface Page {
  readonly locale: string;
  readonly key: string;
  readonly file: string;
  readonly html: string;
}

/** Each page, the text it is drawn from, and the words its list opens with. */
const PAGES = [
  { file: 'privacy.html', source: 'privacy.md', opens: 'What changed since the Alpha opened on' },
  { file: 'nl/privacy.html', source: 'privacy.nl.md', opens: 'Wat er is gewijzigd sinds het begin van de Alpha op' },
  { file: 'terms.html', source: 'terms.md', opens: 'What changed since the Alpha opened on' },
  { file: 'nl/voorwaarden.html', source: 'terms.nl.md', opens: 'Wat er is gewijzigd sinds het begin van de Alpha op' },
  { file: 'alpha.html', source: 'alpha.md', opens: 'What changed since the Alpha opened on' },
  { file: 'nl/alpha.html', source: 'alpha.nl.md', opens: 'Wat er is gewijzigd sinds het begin van de Alpha op' },
] as const;

const DAY = '<span class="nowrap">(\\d{4}-\\d{2}-\\d{2})</span>';

/** The days a text writes as lines of its list: `- **2026-12-24.** ...`. No line of a comment opens so. */
const writtenDays = (source: string): string[] =>
  [...readFileSync(join(HERE, 'legal', source), 'utf8').matchAll(/^- \*\*(\d{4}-\d{2}-\d{2})\.\*\*/gm)].map((m) => m[1]!);

/** What a page draws under its header: the day of *Last updated*, the list's opening line, its items, and what comes next. */
function underTheHeader(html: string): { updated: string; opening: string; from: string; items: string[]; next: string } | undefined {
  const main = html.split('<main')[1]?.split('</main>')[0] ?? '';
  const drawn = new RegExp(
    `<strong>(?:Last updated|Laatst bijgewerkt):</strong> ${DAY}</p>\\s*` +
      `<p><strong>([^<]*) ${DAY}\\.</strong>[^<]*</p>\\s*<ul>([\\s\\S]*?)</ul>\\s*(<[a-z]+)`,
  ).exec(main);
  if (drawn === null) return undefined;
  const [, updated = '', opening = '', from = '', list = '', next = ''] = drawn;
  return { updated, opening, from, items: [...list.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]!), next };
}

describe('a legal page that says what changed (0189 T18, small finding o)', () => {
  it.each(PAGES)('$file draws the list under its header, a day to a line, up to the day it was last updated', async ({ file, source, opens }) => {
    const { rendered } = (await import('./build.mjs')) as unknown as { rendered: Page[] };
    const page = rendered.find((p) => p.file === file);
    expect(page, `${file} is not among the pages the build renders`).toBeDefined();
    const drawn = underTheHeader(page!.html);
    expect(drawn, `${file}: no list of what changed directly under the header's Last updated line`).toBeDefined();
    const { updated, opening, from, items, next } = drawn!;

    expect(opening, `${file}: the list does not open in the page's own language`).toBe(opens);
    expect(from, `${file}: the list does not count from the launch`).toBe(LAUNCH);

    const days = items.map((item) => new RegExp(`^<strong>${DAY}\\.</strong> \\S`).exec(item)?.[1]);
    expect(days, `${file}: a line of the list does not open with its day and say something`).not.toContain(undefined);
    expect(days, `${file} draws other days than site/legal/${source} writes: a wrapped line without its two spaces ends the list`).toEqual(
      writtenDays(source),
    );
    expect(days.length, `site/legal/${source} writes no day, so this case compares nothing`).toBeGreaterThan(1);
    expect(days[days.length - 1], `${file}: the last line of the list is not the day the header calls Last updated`).toBe(updated);

    // What follows the list is the page as it was: a note in a box, or the rule above the list of sections.
    expect(['<blockquote', '<hr'], `${file}: a paragraph of its own follows the list, where a line fell out of it`).toContain(next);
    const main = page!.html.split('<main')[1] ?? '';
    expect(main.indexOf('<ul>'), `${file}: the list of what changed comes after the list of sections`).toBeLessThan(main.indexOf('<nav class="toc"'));
  });
});
