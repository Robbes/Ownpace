// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE COUNT BEFORE START KNOWS WHOSE A CALENDAR IS (workplan 0171 T6), on
 * managed.
 *
 * The passes leave a calendar somebody else shares to its owner's migration.
 * The appliance's count, held against the pass itself, is
 * `a-shared-calendar-is-not-promised.unit.test.ts`; here is what the managed
 * job adds: that it counts by the setting its own passes are handed, and asks
 * that of calendars only. The whole way, against a real Nextcloud, is
 * `a-shared-calendar-left-to-its-owner.integration.test.ts`.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarFolder, CalendarsSetting } from '@openmig/shared';

const TEAM = '/dav/calendars/bea/team_shared_by_anna/';
const CALENDARS: ReadonlyArray<CalendarFolder & { readonly events: number }> = [
  { path: '/dav/calendars/bea/personal/', name: 'Personal', ownership: { owned: true }, events: 3 },
  { path: TEAM, name: 'Team', ownership: { owned: false, owner: 'Anna' }, events: 2 },
];

const built = vi.hoisted(() => ({ calendars: undefined as unknown }));

vi.mock('@openmig/orchestration/build-deps-from-mapping', () => ({
  readRecentOnly: () => Promise.resolve(undefined),
  // What the builder of a pass hands on: the source, and the migration's own setting.
  buildDomainDepsFromMapping: () =>
    Promise.resolve({
      source: {
        listFolders: () => Promise.resolve(CALENDARS),
        listSince: (calendar: (typeof CALENDARS)[number]) =>
          Promise.resolve({
            items: Array.from({ length: calendar.events }, (_, n) => ({ item: { uid: `${calendar.name}-${n}` } })),
            nextCursor: { value: '' },
          }),
      },
      ...(built.calendars ? { calendars: built.calendars } : {}),
      close: () => Promise.resolve(),
    }),
}));

// The job opens its pools at module load and refuses without either URL;
// nothing here connects.
process.env.APP_DATABASE_URL ??= 'postgres://discovery.test.invalid/none';
process.env.SYSTEM_DATABASE_URL ??= 'postgres://discovery.test.invalid/none';

vi.mock('@openmig/ledger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/ledger')>()),
  // Asked before each calendar: here the organisation is open and the grant holds.
  accessEndedNow: () => () => Promise.resolve(null),
}));

const { buildTask } = await import('./run-discovery.ts');
const count = async (domain: 'calendar' | 'task', calendars?: CalendarsSetting) => {
  built.calendars = calendars;
  const { items, perCollection } = await buildTask({} as never, 't' as never, 'm' as never, domain).run();
  return [items, (perCollection ?? []).map((c) => c.notOwned)];
};

beforeEach(() => {
  built.calendars = undefined;
});

describe('the managed count of calendars', () => {
  it('leaves a shared one out of the total, and lists it with its owner', async () => {
    expect(await count('calendar', { copyNotOwned: [] })).toEqual([3, [undefined, { path: TEAM, owner: 'Anna', copied: false }]]);
  });

  it('takes it in where the migration copies it anyway', async () => {
    expect(await count('calendar', { copyNotOwned: [TEAM] })).toEqual([5, [undefined, { path: TEAM, owner: 'Anna', copied: true }]]);
  });

  it('counts all of them for a migration from before the setting, as its passes copy them', async () => {
    expect(await count('calendar')).toEqual([5, [undefined, undefined]]);
  });

  it('asks it of no other data type: a shared to-do list is copied, and counted', async () => {
    expect(await count('task', { copyNotOwned: [] })).toEqual([5, [undefined, undefined]]);
  });
});
