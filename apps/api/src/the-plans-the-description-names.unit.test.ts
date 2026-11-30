// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE PLANS THE API'S DESCRIPTION NAMES (workplan 0180 T7).
 *
 * The owner decided on 2026-11-24 that there are four plans, Free, Small,
 * Medium and Large: Extra large goes. Every enum of plan ids in
 * `docs/openapi.yaml` is the table's (`MANAGED_TIERS`), all four or the three
 * paid ones, and no enum names `xl`: a client built from the description is
 * offered no plan the API refuses. The routes' own refusals of `xl` are held
 * beside them (`routes/billing/a-tier-a-person-picks.unit.test.ts`,
 * `a-year-ordered.unit.test.ts`, `a-yes-before-more-run-at-once.unit.test.ts`,
 * `a-yes-before-the-ceiling-moves.unit.test.ts`).
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { MANAGED_TIERS } from '@openmig/managed';

const SPEC = parse(readFileSync(join(import.meta.dirname, '..', 'docs', 'openapi.yaml'), 'utf8')) as unknown;

/** Every `enum` in the document, with the path to it. */
function enumsIn(node: unknown, at: string, found: Array<{ at: string; values: readonly unknown[] }> = []) {
  if (Array.isArray(node)) {
    node.forEach((item, i) => enumsIn(item, `${at}[${i}]`, found));
  } else if (node !== null && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'enum' && Array.isArray(value)) found.push({ at, values: value });
      else enumsIn(value, `${at}.${key}`, found);
    }
  }
  return found;
}

const ALL = MANAGED_TIERS.map((t) => t.id);
const PAID = MANAGED_TIERS.filter((t) => t.monthlyCents > 0).map((t) => t.id);

describe("the API's description names the four plans, and no other", () => {
  const enums = enumsIn(SPEC, '$');
  // An enum of plan ids names two plans of the table or more: one word alone,
  // `free` or `large`, may mean something else in another enum.
  const planIds = enums.filter((e) => e.values.filter((v) => (ALL as readonly unknown[]).includes(v)).length >= 2);

  it('finds the enums of plan ids, so the checks below are not vacuous', () => {
    expect(ALL).toEqual(['free', 'small', 'medium', 'large']);
    expect(planIds.length).toBeGreaterThanOrEqual(3);
  });

  it("each is the table's ids, all four or the three paid, in the table's order", () => {
    for (const e of planIds) {
      expect([ALL, PAID], e.at).toContainEqual(e.values);
    }
  });

  it('no enum names Extra large', () => {
    const named = enums.filter((e) => e.values.some((v) => v === 'xl' || v === 'Extra large'));
    expect(named.map((e) => e.at)).toEqual([]);
  });
});
