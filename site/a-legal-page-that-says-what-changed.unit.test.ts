// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LEGAL PAGE THAT SAYS WHAT CHANGED, WITH A NEW NUMBER (workplan 0189 T18,
 * small finding o).
 *
 * On 2026-12-29 the privacy policy, the terms and the Alpha conditions got a
 * list under their *Last updated* line: the days since the launch on which
 * their words had changed under 1.0. The owner took the lists out the next day:
 * *"Haal ook het noemen van de oudere wijzigingen weg, zodat die er alleen bij
 * komen bij versie wijzigingen."* The guard on the texts holds them to that, for
 * this number and for the next (`scripts/a-version-the-tester-accepted.unit.test.ts`).
 * This file holds what a reader is shown.
 *
 * On each of the six pages the header says the number and the day, and right
 * under it stands what always did: a note in a box, or the rule above the list
 * of sections. No list of changes, and no sentence that announces one.
 *
 * WHEN A TEXT TAKES A NEW NUMBER its page says what changed in that place, as a
 * list. Hold that here, in the same change. The build's `markdown()` takes a
 * wrapped line into the item above it only when the line is indented: a line
 * wrapped without its two spaces ends the list there, and the rest is drawn as
 * a paragraph of its own. The guard on the texts does not see that.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

// The build asks which app its buttons reach; the OTA's, as `site.unit.test.ts` sets it.
process.env.OWNPACE_APP_URL ??= 'https://app.ota.ownpace.eu';

interface Page {
  readonly locale: string;
  readonly key: string;
  readonly file: string;
  readonly html: string;
}

/** Each page, and the text it is drawn from. */
const PAGES = [
  { file: 'privacy.html', source: 'privacy.md' },
  { file: 'nl/privacy.html', source: 'privacy.nl.md' },
  { file: 'terms.html', source: 'terms.md' },
  { file: 'nl/voorwaarden.html', source: 'terms.nl.md' },
  { file: 'alpha.html', source: 'alpha.md' },
  { file: 'nl/alpha.html', source: 'alpha.nl.md' },
] as const;

/** The day on a text's *Last updated* line. */
const lastUpdatedOf = (source: string): string | undefined =>
  /^\*\*(?:Last updated|Laatst bijgewerkt):\*\* (\d{4}-\d{2}-\d{2})$/m.exec(readFileSync(join(HERE, 'legal', source), 'utf8'))?.[1];

/** What a page draws at its header: the number, the day of *Last updated*, and what comes right after them. */
function atTheHeader(html: string): { number: string; updated: string; next: string } | undefined {
  const main = html.split('<main')[1]?.split('</main>')[0] ?? '';
  const drawn = new RegExp(
    '<strong>(?:Version|Versie):</strong> (\\S+?)(?:<br\\s*/?>)?\\s*' +
      '<strong>(?:Last updated|Laatst bijgewerkt):</strong> <span class="nowrap">(\\d{4}-\\d{2}-\\d{2})</span></p>\\s*(<[a-z]+)',
  ).exec(main);
  return drawn === null ? undefined : { number: drawn[1]!, updated: drawn[2]!, next: drawn[3]! };
}

describe('a legal page that says what changed, with a new number (0189 T18, small finding o)', () => {
  it.each(PAGES)('$file says its number and its day, and nothing of what changed while the number is 1.0', async ({ file, source }) => {
    const { rendered } = (await import('./build.mjs')) as unknown as { rendered: Page[] };
    const page = rendered.find((p) => p.file === file);
    expect(page, `${file} is not among the pages the build renders`).toBeDefined();
    const header = atTheHeader(page!.html);
    expect(header, `${file}: no Version and Last updated line at its header`).toBeDefined();

    expect(header!.number, `${file} has a new number: its page says what changed under the header, and this case holds how it is drawn`).toBe('1.0');
    expect(header!.updated, `${file} says another day than site/legal/${source}`).toBe(lastUpdatedOf(source));
    expect(['<blockquote', '<hr'], `${file}: something stands between the header and the page as it was`).toContain(header!.next);
    expect(page!.html, `${file} still announces what changed`).not.toMatch(/What changed since the Alpha|is gewijzigd sinds het begin/);
  });
});
