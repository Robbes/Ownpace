// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A SCREEN UNDER A MIGRATION THAT THE BAR DOES NOT KNOW (2026-12-26).
 *
 * The bar reads which screen it is on from the address
 * (`mappingRouteContext`), by a list of its own: `MAPPING_SCREENS`. A route
 * `mappings/:mappingId/<segment>` that is not in that list reads as the
 * migration's own page. The bar then names no screen, and its arrow goes past
 * the migration to the list of migrations.
 *
 * It happened twice. Sharing, Confirmed, the report and Review were added as
 * routes and not to the list (the UX sweep, 2026-10). Then *who still writes
 * to a mailbox* was (workplan 0188), found by a review and not by a test.
 * Nothing held the two together, so this does: every route under a migration
 * is a screen the bar knows, has a name for, and goes up from to the
 * migration; and the list names no screen that has no route.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAPPING_SCREENS, mappingRouteContext, upHref } from './layout-context.ts';

const read = (relative: string): string => readFileSync(new URL(relative, import.meta.url), 'utf8');

/** The segment of every route that is one level under a migration. */
function screensRouted(): string[] {
  const routes = read('../AppRoutes.tsx');
  return [...routes.matchAll(/path="mappings\/:(?:mappingId|id)\/([^"/]+)"/g)].map((m) => m[1]!);
}

describe('every screen under a migration is one the bar knows', () => {
  const routed = screensRouted();

  it('finds the routes it is about', () => {
    // If the routes are written another way one day, this must fail, not pass on nothing.
    expect(routed.length).toBeGreaterThanOrEqual(10);
    expect(routed).toContain('who-writes');
    expect(routed).toContain('finish');
  });

  it('each route under a migration is in the bar’s list, and the list names no screen without a route', () => {
    expect([...new Set(routed)].sort()).toEqual([...MAPPING_SCREENS].sort());
  });

  it.each(screensRouted())('the bar names %s and goes up from it to the migration', (screen) => {
    const context = mappingRouteContext(`/mappings/x/${screen}`);
    expect(context).toEqual({ mappingId: 'x', screen });
    expect(upHref(context!)).toBe('/mappings/x');
  });

  it('the bar has a title for every screen in its list', () => {
    const layout = read('./Layout.tsx');
    const titles = layout.slice(layout.indexOf('const SCREEN_TITLE_KEY'), layout.indexOf('};', layout.indexOf('const SCREEN_TITLE_KEY')));
    for (const screen of MAPPING_SCREENS) {
      expect(titles, `SCREEN_TITLE_KEY names ${screen}`).toMatch(new RegExp(`(^|\\s)'?${screen}'?:`, 'm'));
    }
  });
});
