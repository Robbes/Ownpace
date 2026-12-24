// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Where the page of known limitations is, for every link the app makes to it
 * (workplan 0144 T2, 0131 T2 (b)).
 *
 * A page of the same public site as the accessibility statement, and like it
 * no legal text: nobody accepts it and it has no version. So it has a table of
 * its own here, on the origin `legalSiteFrom` makes from `VITE_LEGAL_SITE_URL`
 * (the production site when that is unset). Every build of the site writes it,
 * for the Alpha or not, so every build of the app links it, the appliance's
 * too: whether a source has met a real account is a fact about the software.
 *
 * Linked from the fold behind the *Experimental* tag (`ExperimentalTag.tsx`).
 *
 * `scripts/a-policy-link-that-answers.unit.test.ts` builds the site and fails
 * when an address below is not the file it writes for that language, or when
 * another shipped file in the web app names the page's file.
 */

import type { Locale } from '../i18n/strings.ts';
import { legalSiteFrom, type LegalSiteEnv } from './legal-links.ts';

/** The page's file on the site, per language, as the site build names it (`site/copy.mjs`). */
export const LIMITATIONS_FILES: Readonly<Record<Locale, string>> = {
  en: 'known-limitations.html',
  nl: 'nl/bekende-beperkingen.html',
};

/** See `legal-links.ts`: under vitest, `import.meta.env` is not shared between modules. */
const buildEnv = (): LegalSiteEnv =>
  (import.meta as unknown as { env?: LegalSiteEnv }).env ?? {};

/** The page's address, in the reader's language. */
export function limitationsUrl(locale: Locale, source: LegalSiteEnv = buildEnv()): string {
  return `${legalSiteFrom(source)}/${LIMITATIONS_FILES[locale]}`;
}
