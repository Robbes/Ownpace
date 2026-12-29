// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The customer's usage screen quoted a price list nothing would bill them at,
 * in a unit its own file already knew was wrong (workplan 0121 T4).
 *
 * TWO DEFECTS, ONE SCREEN, AND NEITHER WAS A BROKEN CALCULATION.
 *
 * 1. **A retired model, itemised and totalled.** `GET /api/billing/usage`
 *    served `calculateCost` — base fee, per-GB storage and egress, per-hour
 *    compute, VAT, a total — and the screen laid it out as line items summing
 *    to a bold blue number. ADR-0014 replaced metered billing with five tiers
 *    on 2026-08-20, and on 2026-08-27 this same API started REFUSING to mint
 *    an invoice from the old model (`no-bill-we-do-not-sell.ts`, a 409). So
 *    the product would not put that arithmetic on a bill, and did put it on
 *    the customer's screen, where it read exactly like one.
 *
 * 2. **Decimal GB in one half of the file, binary in the other.** (Since
 *    2026-12-29 the unit is the binary one everywhere, by the owner's
 *    decision, and it lives in one place. The defect described here is why
 *    this guard exists, whichever the unit.) The route
 *    file defines `BYTES_PER_GB = 1_000_000_000` — "a price list is not
 *    binary" — and `/usage/history` uses it. `/usage`, three hundred lines
 *    up, divided by 1024³. Same screen, same tenant, same bytes: the current
 *    month rendered ~7% smaller than the months beside it, and smaller than
 *    the figure that decides which tier the tenant is on. Neither number was
 *    wrong on its own. That is why it survived review twice.
 *
 * WHAT REPLACED IT, AND THE RULE THAT SHAPES IT: the tier, with the evidence
 * that decided it. Derived through `observedTier` and never `currentTier` —
 * the latter performs T2's documented true-up, which WRITES the peak it is
 * about to read, because it runs at a moment that prices something. A
 * customer opening their own usage screen prices nothing. 0109 T4 made that
 * rule for the operator's screen; this holds the tenant's own to it.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
/** The dictionary's source: its composer and every area file (`strings/`). */
const dictionarySource = (root: string): string =>
  ['strings.ts', ...readdirSync(join(root, 'apps/web/src/i18n/strings')).map((f) => `strings/${f}`)]
    .map((f) => readFileSync(join(root, 'apps/web/src/i18n', f), 'utf8'))
    .join('\n');

const BILLING_ROUTES = 'apps/api/src/routes/billing/index.ts';
const USAGE_HISTORY = 'apps/api/src/services/usage-history.ts';
const WEB_SCHEMA = 'apps/web/src/services/billing-service.ts';
const WEB_SCREEN = 'apps/web/src/pages/Billing.tsx';

/**
 * The handler under test, sliced out so a match elsewhere cannot pass for it,
 * and stripped of COMMENTS.
 *
 * The stripping is not tidiness. Without it this guard failed on its own
 * subject: the handler carries a paragraph explaining why `currentCost` and
 * `calculateCost` were removed, and a guard that reads prose would forbid
 * naming the very defect it exists to prevent — so the only way to keep it
 * green would be to delete the explanation. Guards read code.
 */
function usageHandler(): string {
  const src = read(BILLING_ROUTES);
  const start = src.indexOf("router.get('/usage',");
  const end = src.indexOf("router.get('/usage/history'", start);
  expect(start, `${BILLING_ROUTES} no longer declares GET /usage`).toBeGreaterThan(-1);
  expect(end, `${BILLING_ROUTES} no longer declares GET /usage/history`).toBeGreaterThan(start);
  return src
    .slice(start, end)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('a screen that quoted a retired price', () => {
  /**
   * THE UNIT CHANGED, THE RULE DID NOT (the owner, 2026-12-29: *"use the same:
   * 1,024 MB is 1 GB"*; ADR-0014, *Amendment 2026-12-29*). These two cases
   * held both files to a thousand million bytes, because the price table
   * counted that way and the screens' sizes did not. The owner chose the
   * screens' unit for everything. What the cases guard is what they always
   * guarded: two readers of the same bytes, on one screen, must not divide by
   * different numbers. So neither keeps a divisor of its own any more. Both
   * take the one in `packages/shared/src/gb.ts`, whose value its own test
   * holds, and `scripts/one-unit-for-a-size.unit.test.ts` holds the rest.
   */
  it('no billing surface keeps a divisor of its own, in either unit', () => {
    // A GB written out as bytes, by the thousand or by 1,024, any way a hurried edit reaches for.
    const ownDivisor =
      /BYTES_PER_GB\s*=|1024\s*\*\s*1024\s*\*\s*1024|1024\s*\*\*\s*3|1073741824|1_000_000_000|\b1e9\b|1000\s*\*\*\s*3/;
    const stripped = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/gm, '$1');
    const offenders = [BILLING_ROUTES, USAGE_HISTORY].filter((f) => ownDivisor.test(stripped(f)));
    expect(
      offenders,
      'these files write a GB out as bytes themselves. The unit is one constant, ' +
        '`BYTES_PER_GB` in `@openmig/shared`: a second copy is how one screen came to show ' +
        'the same bytes as two sizes.',
    ).toEqual([]);
  });

  it('both readers of these bytes take the one divisor', () => {
    // Three until 0111 slice 4a removed the retired generator, the third.
    for (const f of [BILLING_ROUTES, USAGE_HISTORY]) {
      const src = read(f);
      expect(src, `${f} no longer divides by BYTES_PER_GB`).toMatch(/\/ BYTES_PER_GB\b/);
      const imported = /import\s*\{[^}]*\bBYTES_PER_GB\b[^}]*\}\s*from\s*'@openmig\/shared'/.test(src);
      expect(imported, `${f} does not take BYTES_PER_GB from @openmig/shared`).toBe(true);
    }
  });

  it('the usage read derives the tier WITHOUT writing — observedTier, never currentTier', () => {
    const handler = usageHandler();
    expect(handler).toContain('observedTier');
    expect(
      handler,
      'currentTier performs the true-up: it WRITES this month\'s peak before reading it, ' +
        'because it runs at a moment that prices something. A customer opening their own ' +
        'usage screen prices nothing, and must not move a billing mark by looking.',
    ).not.toMatch(/currentTier|recordCurrentOccupancy/);
  });

  it('the usage read serves no metered money at all', () => {
    const handler = usageHandler();
    expect(
      handler,
      'GET /usage is serving a metered cost again. ADR-0014 retired that model on ' +
        '2026-08-20 and this API refuses to invoice from it (409, 0109 T0) — so putting it ' +
        'on the customer\'s screen quotes a euro figure nothing will ever charge them.',
    ).not.toMatch(/calculateCost|currentCost/);
    expect(handler, 'the tier is what replaced it, and it must actually be served').toContain(
      'tier:',
    );
  });

  it('the client parses the tier and no longer parses a cost breakdown', () => {
    const schema = read(WEB_SCHEMA);
    expect(schema).toContain('TierSchema');
    expect(
      schema,
      'the response schema still declares currentCost. A field the server no longer sends ' +
        'fails the parse and blanks the whole screen.',
    ).not.toMatch(/^\s*currentCost:/m);
  });

  it("the tier's CENTS reach a formatter that takes cents, unscaled", () => {
    // Until 2026-10-03 the tier was in whole euros and the screen had to scale
    // it; the price list of 2026-09-29 moved every copy to integer cents (a year
    // per month is €2.50 on Small). Scaling a cents figure again prints a
    // HUNDRED times the price, so the guard turned round with the unit.
    // Since 2026-10-04 the panel prints the tier it names (`shownTier`: what
    // the month bills, or during the alpha what was used) as `tier`, so either
    // spelling is the tier.
    const screen = read(WEB_SCREEN);
    for (const field of ['monthlyCents', 'annualCents']) {
      expect(
        screen,
        `Billing.tsx no longer passes tier.${field} to currency() as it is.`,
      ).toMatch(new RegExp(`currency\\(\\s*(usage\\.)?tier\\.${field}\\s*,`));
      expect(
        screen,
        `Billing.tsx scales tier.${field}, which is already cents: that prints a hundred times the price.`,
      ).not.toMatch(new RegExp(`\\btier\\.${field}\\s*\\*\\s*100`));
    }
    expect(screen, 'a setup fee is back on the Billing screen; ADR-0014 dropped them').not.toMatch(
      /\btier\.setup/,
    );
  });

  it('every string the tier block renders exists in BOTH languages', () => {
    const screen = read(WEB_SCREEN);
    const strings = dictionarySource(ROOT);
    const keys = [...screen.matchAll(/t\('(billing\.(?:tier|yourTier)[A-Za-z]*)'\)/g)].map(
      (m) => m[1]!,
    );
    expect(keys.length, 'the tier block renders no translated strings at all').toBeGreaterThan(4);
    for (const key of new Set(keys)) {
      const declared = strings.split(`'${key}':`).length - 1;
      expect(
        declared,
        `${key} is declared ${declared} time(s); it needs one per language (en + nl). ` +
          'A missing Dutch entry renders the key itself to a Dutch-speaking customer.',
      ).toBe(2);
    }
  });
});
