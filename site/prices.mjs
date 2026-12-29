// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The published price list — ONE copy, and this is it.
 *
 * WHY IT LIVES HERE AND NOT IN `packages/managed`. Workplan 0088 T4 asks for a
 * drift guard between the page and the invoice, and it cannot be an import:
 * `site/` deliberately depends on nothing in the workspace, which is what lets
 * the public pages be split out later without a migration (workplan 0086 T7).
 * So the numbers are copied and the COPY IS GUARDED — `site/site.unit.test.ts`
 * reads ADR-0014's own table and fails if this file disagrees with it.
 *
 * That direction is deliberate. ADR-0014 is where the decision was taken and
 * amended eight times in one day; a page that quietly quotes a price the ADR no
 * longer says is the exact failure the guard exists to stop, and it is visible
 * to a customer rather than to us.
 *
 * Money is in integer CENTS (workplan 0152 T6 (d)): a year shown per month is
 * €2.50 for Small, and a float would sooner or later print €2.4999999. There is
 * no setup fee any more (ADR-0014, 2026-10-03): a tier is a monthly price and a
 * yearly one, and a year costs six months — `site/site.unit.test.ts` holds that
 * for every paid tier.
 */

/** @typedef {{ id: string, name: string, people: number, paths: number, dataGb: number, monthly: number, annual: number }} Tier */

/**
 * Sizes are quoted in whole GB up to 1 TB and in TB above it. A TB is 1,024 GB,
 * as a GB is 1,024 MB: the one unit every size has since the owner's decision
 * of 2026-12-29 (`packages/shared/src/gb.ts`, which the app's table takes it
 * from; `site/site.unit.test.ts` holds this table to that one).
 */
export const GB_PER_TB = 1024;

/**
 * What one person counts for: twelve migrations at the same time (the owner,
 * 2026-12-06). A person leaving both Google and Microsoft has up to ten, mail,
 * contacts, calendar, files and tasks from each, and two to spare.
 */
export const PATHS_PER_PERSON = 12;

/** A plan for `people`, with the migrations at the same time they count for. */
const forPeople = (people) => ({ people, paths: people * PATHS_PER_PERSON });

/**
 * ADR-0014's four, in ascending order: Free, Small, Medium and Large (the owner
 * decided on 2026-11-24 that Extra large goes and Large is the last). Each is
 * counted in people since 2026-12-06: one person, two, a family of up to five,
 * and up to ten; the paths follow from them, and the copy says the people.
 * @type {Tier[]}
 */
export const TIERS = [
  {
    id: 'free',
    name: 'Free',
    ...forPeople(1),
    dataGb: 150,
    monthly: 0,
    annual: 0,
  },
  {
    id: 'small',
    name: 'Small',
    ...forPeople(2),
    dataGb: 500,
    monthly: 500,
    annual: 3000,
  },
  {
    id: 'medium',
    name: 'Medium',
    ...forPeople(5),
    dataGb: 1.5 * GB_PER_TB,
    monthly: 1200,
    annual: 7200,
  },
  {
    id: 'large',
    name: 'Large',
    ...forPeople(10),
    dataGb: 6 * GB_PER_TB,
    monthly: 4000,
    annual: 24000,
  },
];

/**
 * Past the published scale we look at the actual case before quoting: past the
 * last plan, Large, on any axis. Taken from the table's last row, so the two
 * cannot disagree. No price, floor or amount past it is published (the owner,
 * 2026-11-24). The words that say so are each page's own (`copy.mjs`'s
 * `beyond`): an English "Talk to us" here was lower-cased into the Dutch
 * sentence.
 */
export const BEYOND = {
  people: TIERS[TIERS.length - 1].people,
  paths: TIERS[TIERS.length - 1].paths,
  dataGb: TIERS[TIERS.length - 1].dataGb,
};

export const SUPPORT_EMAIL = 'support@ownpace.eu';

/**
 * Where the site's call to action sends somebody (workplan 0093 T4).
 *
 * The FIRST environment-dependent value in the site build, which until now
 * needed none: every page is a self-contained document and every link is
 * relative. The environment is a domain LEVEL (workplan 0091), so the test
 * site must point at the test app or a visitor to `www.ota.ownpace.eu` is
 * handed production — which is precisely the boundary 0091 T4 exists to make
 * real.
 *
 * THERE IS NO DEFAULT, AND THERE USED TO BE. It was `https://app.ownpace.eu`,
 * on the argument that "a forgotten variable should land on the safe side of
 * that boundary". That argument is backwards, and on 2026-08-24 it cost what
 * it was written to prevent: the OTA site was rebuilt without the variable and
 * every "Request access" button on `www.ota.ownpace.eu` pointed at
 * `https://app.ownpace.eu/request-access`. A click there does not land a test
 * visitor on a test form — it files a real access request against the real
 * tenant.
 *
 * Production is not the safe side of this boundary. NEITHER side is: the build
 * that forgets is by definition the one whose value is not the default, so a
 * default can only ever be wrong silently. Being told is the safe side, so the
 * build refuses rather than guessing (hard rule 9).
 *
 * Trailing slashes are stripped so the joined path cannot come out doubled.
 */
export const APP_URL = (() => {
  const raw = (process.env.OWNPACE_APP_URL ?? '').trim();
  if (!raw) {
    throw new Error(
      [
        'OWNPACE_APP_URL is not set, so this build does not know which app its',
        '"Request access" buttons should point at. There is deliberately no',
        'default: the build that forgets is the one whose value is not the',
        'default, so guessing can only ever be wrong silently.',
        '',
        '  production   OWNPACE_APP_URL=https://app.ownpace.eu node site/build.mjs --public',
        '               (deploy-live.sh builds live’s, with live’s own OWNPACE_STAGE, GOOGLE_ACCOUNT_SCOPE_CLASS',
        '               and OWNPACE_COUNTRY)',
        '  test (OTA)   . deploy/compose/env-read.sh',
        '               OWNPACE_APP_URL=https://app.ota.ownpace.eu \\',
        '               GOOGLE_ACCOUNT_SCOPE_CLASS="$(env_value deploy/compose/.env GOOGLE_ACCOUNT_SCOPE_CLASS)" \\',
        '               OWNPACE_COUNTRY="$(env_value deploy/compose/.env OWNPACE_COUNTRY)" \\',
        '               OWNPACE_STAGE="$(env_value deploy/compose/.env OWNPACE_STAGE)" node site/build.mjs',
        '',
        'See deploy/compose/www.yml and docs/managed-bring-up.md.',
      ].join('\n'),
    );
  }
  return raw.replace(/\/+$/, '');
})();

/**
 * The production site's app, named ONCE so that `--public` and `OWNPACE_APP_URL`
 * can be checked against each other rather than trusted to agree.
 *
 * They are two ways of saying which environment a build is for — `--public`
 * decides `noindex` and `robots.txt`, this decides where every "Request access"
 * button points — and until 2026-08-24 nothing compared them. A public build
 * linking to the test app, or a noindex build linking to production, both
 * produced happily. The second of those is the bug that put production links on
 * `www.ota.ownpace.eu`; making the variable required stopped the *silent* case
 * and left the *contradictory* one. `build.mjs` refuses both now.
 */
export const PUBLIC_APP_URL = 'https://app.ownpace.eu';

/** The page a visitor asks for an account on. Invite-only: asking is not signing up. */
export const REQUEST_ACCESS_URL = `${APP_URL}/request-access`;

/**
 * The app's sign-in page, which the header's *Sign in* links (workplan 0152
 * T2). Built from APP_URL, like the request page, so a test site never sends
 * anybody to production's sign-in.
 */
export const SIGN_IN_URL = `${APP_URL}/login`;

/**
 * Where "is Ownpace down?" is answerable.
 *
 * DERIVED from APP_URL rather than configured beside it, for the reason
 * PUBLIC_APP_URL exists at all: two settings that both name an environment
 * drift, and the drift is silent. `app.` and `status.` are siblings on the same
 * domain by deployment convention (docs/status-page.md: "put it behind the
 * reverse proxy at status.<your domain> alongside the app"), so one variable
 * can name both and no test host can link to production's status page.
 *
 * `OWNPACE_STATUS_URL` overrides it for a deployment that puts the page
 * somewhere else — which is the eventual plan: a status page hosted on the
 * machine it watches cannot answer the question when that machine is the
 * problem.
 *
 * Refuses rather than guesses when APP_URL is not an `app.` host: a wrong
 * status link is worse than none, because it answers "is it down" about
 * something else.
 */
export const STATUS_URL = (() => {
  const override = process.env.OWNPACE_STATUS_URL?.trim();
  if (override) return override.replace(/\/+$/, '');
  const url = new URL(APP_URL);
  if (!url.hostname.startsWith('app.')) {
    throw new Error(
      `Cannot derive a status URL from OWNPACE_APP_URL=${APP_URL}: its host does not\n` +
        `start with "app.", so "status." is a guess rather than a sibling.\n` +
        'Set OWNPACE_STATUS_URL explicitly.',
    );
  }
  url.hostname = `status.${url.hostname.slice('app.'.length)}`;
  url.pathname = '/';
  return url.toString().replace(/\/+$/, '');
})();

/**
 * The decimal mark a page's language writes (the UX sweep, 2026-10-17): a
 * comma in Dutch, as the app writes it, and a point otherwise. Without a
 * locale it is English, so ADR-0014's strings and every English page stay as
 * they were.
 *
 * @param {string} [locale]
 */
export function decimalMark(locale) {
  return locale === 'nl' ? ',' : '.';
}

/**
 * Integer cents as the site writes a price: whole euros bare (`€5`), anything
 * else with its two decimals (`€2.50`, and `€2,50` in Dutch). Never a float in,
 * never a rounding out: a price that is not whole cents is a broken price, and
 * says so.
 *
 * @param {number} cents
 * @param {string} [locale] the page's language; English when absent
 */
export function money(cents, locale) {
  if (!Number.isInteger(cents)) throw new Error('a price must be whole cents, not ' + cents);
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  return '\u20ac' + euros + (rest === 0 ? '' : decimalMark(locale) + (rest < 10 ? '0' : '') + rest);
}

/**
 * A tier that costs nothing (Free, since 2026-09-24): nothing a month, nothing
 * a year, and no invoice. Every page says "free" for it and never a zero
 * amount, which reads as a price that could be billed.
 *
 * @param {{monthly:number,annual:number}} tier
 */
export function freeTier(tier) {
  return tier.monthly === 0 && tier.annual === 0;
}

/**
 * A ceiling as the pages publish it, in the page's decimals: "1.5 TB", and
 * "1,5 TB" in Dutch. Without a locale it is English, which is what ADR-0014's
 * table writes and `site/site.unit.test.ts` holds it to.
 * @param {number} gb @param {string} [locale]
 */
export const size = (gb, locale) =>
  (gb >= GB_PER_TB ? `${gb / GB_PER_TB} TB` : `${gb} GB`).replace('.', decimalMark(locale));

/**
 * What a paid tier costs over `months`, paying monthly. Derived rather than
 * typed, so a published total cannot drift from the column beside it — which
 * is the defect ADR-0014 found in its own table on the day it was written.
 * @param {Tier} tier @param {number} months
 */
export const total = (tier, months) => tier.monthly * months;
