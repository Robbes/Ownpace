// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CALENDAR SOMEBODY ELSE SHARES IS LEFT TO ITS OWNER'S MIGRATION (workplan
 * 0171 T6, D1 (a); the owner's "yes to all", 2026-12-24).
 *
 * What every part of both editions shares: the one rule, the setting's shape,
 * the count as the setting reads it now, that count without names, and the
 * answer to whether the choice may change later. Held here because each of
 * them has a wrong direction that nobody would notice until a calendar turned
 * out to be missing, or turned up where it should not:
 *
 *  1. A migration with no setting copies what it copied before.
 *  2. A source that does not say whose a calendar is gets it copied.
 *  3. Only `owned: false` with the setting there, and nobody's choice, leaves
 *     one out.
 */

import { describe, it, expect } from 'vitest';
import {
  CALENDARS_FIELD,
  CALENDARS_OF_A_NEW_MIGRATION,
  countedAsChosen,
  leftToItsOwner,
  notOwnedInTheCount,
  type CalendarsSetting,
} from './calendars-not-owned.ts';
import type { CalendarOwnership } from './calendar.ts';
import { calendarsOf, ConfigError, parseCalendars, parseMappingConfig, withoutTheMigrationsOwn } from './config.ts';
import { compareRevision, mayRevise, revisionSnapshotOf } from './config-revision.ts';
import { withheldDiscovery, type DiscoveryRecord } from './discovery.ts';

const calendar = (path: string, ownership?: CalendarOwnership) => ({ path, ...(ownership ? { ownership } : {}) });
const TEAM = '/dav/calendars/anna/team_shared_by_boris/';
const theirs = calendar(TEAM, { owned: false, owner: 'boris' });

describe('which calendars a migration leaves to their owner', () => {
  it('a new migration leaves every one that is somebody else’s, and copies the account’s own', () => {
    expect(leftToItsOwner(theirs, CALENDARS_OF_A_NEW_MIGRATION)).toBe(true);
    expect(leftToItsOwner(calendar('/dav/calendars/anna/personal/', { owned: true }), CALENDARS_OF_A_NEW_MIGRATION)).toBe(false);
  });

  it('a migration with no setting copies all of them, as before it could be chosen', () => {
    expect(leftToItsOwner(theirs, undefined)).toBe(false);
    expect(notOwnedInTheCount(theirs, undefined)).toBeUndefined();
  });

  it('a calendar the source says nothing about is copied, never taken for somebody else’s', () => {
    for (const unsaid of [calendar(TEAM), calendar(TEAM, {}), calendar(TEAM, { owner: 'boris' })]) {
      expect(leftToItsOwner(unsaid, CALENDARS_OF_A_NEW_MIGRATION)).toBe(false);
      expect(notOwnedInTheCount(unsaid, CALENDARS_OF_A_NEW_MIGRATION)).toBeUndefined();
    }
  });

  it('one that was chosen is copied, and only that one', () => {
    const setting: CalendarsSetting = { copyNotOwned: [TEAM] };
    expect(leftToItsOwner(theirs, setting)).toBe(false);
    expect(leftToItsOwner(calendar('/dav/calendars/anna/choir_shared_by_boris/', { owned: false }), setting)).toBe(true);
  });

  it('finds a chosen calendar whichever way its path is written', () => {
    const spaced = calendar('/dav/calendars/anna/our%20team/', { owned: false });
    for (const written of [
      '/dav/calendars/anna/our%20team/',
      '/dav/calendars/anna/our team',
      '/dav/calendars/anna/our team/',
      'https://dav.example.org/dav/calendars/anna/our%20team/',
    ]) {
      expect(leftToItsOwner(spaced, { copyNotOwned: [written] }), written).toBe(false);
    }
    // And a path with a `%` that starts nothing is itself, not an error.
    expect(leftToItsOwner(calendar('/c/100%/', { owned: false }), { copyNotOwned: ['/c/100%'] })).toBe(false);
  });

  it('“all” copies every one of them', () => {
    expect(leftToItsOwner(theirs, { copyNotOwned: 'all' })).toBe(false);
  });
});

describe('what the count says of such a calendar', () => {
  it('its path, its owner as the source names them, and whether it is copied', () => {
    expect(notOwnedInTheCount(theirs, CALENDARS_OF_A_NEW_MIGRATION)).toEqual({ path: TEAM, owner: 'boris', copied: false });
    expect(notOwnedInTheCount(theirs, { copyNotOwned: 'all' })).toEqual({ path: TEAM, owner: 'boris', copied: true });
    expect(notOwnedInTheCount(calendar(TEAM, { owned: false }), CALENDARS_OF_A_NEW_MIGRATION)).toEqual({ path: TEAM, copied: false });
  });
});

const counted: DiscoveryRecord = {
  domain: 'calendar',
  collections: 3,
  items: 40,
  discoveredAt: '2026-12-24T10:00:00.000Z',
  perCollection: [
    { name: 'Personal', items: 40 },
    { name: 'Team', items: 12, notOwned: { path: TEAM, owner: 'boris', copied: false } },
    { name: 'Choir', items: 0, notOwned: { path: '/dav/calendars/anna/choir_shared_by_clara/', owner: 'clara', copied: false } },
  ],
};

describe('a stored count, read with the choice as it is now', () => {
  it('takes a calendar chosen since the count into the total', () => {
    const now = countedAsChosen(counted, { copyNotOwned: [TEAM] });
    expect(now.items).toBe(52);
    expect(now.perCollection?.map((c) => c.notOwned?.copied)).toEqual([undefined, true, false]);
  });

  it('takes one that is no longer chosen out of it again', () => {
    const chosen = countedAsChosen(counted, { copyNotOwned: 'all' });
    expect(chosen.items).toBe(52);
    expect(countedAsChosen(chosen, CALENDARS_OF_A_NEW_MIGRATION)).toEqual(counted);
  });

  it('is the row itself where nothing changed, no calendar is somebody else’s, or there is no setting', () => {
    expect(countedAsChosen(counted, CALENDARS_OF_A_NEW_MIGRATION)).toEqual(counted);
    expect(countedAsChosen(counted, undefined)).toBe(counted);
    const own = { items: 40, perCollection: [{ name: 'Personal', items: 40 }] };
    expect(countedAsChosen(own, { copyNotOwned: 'all' })).toBe(own);
    const uncounted = { items: 0 };
    expect(countedAsChosen(uncounted, { copyNotOwned: 'all' })).toBe(uncounted);
  });
});

describe('the same count for an account the person connected themselves (ADR-0035 decision 5)', () => {
  it('says how many calendars there are and how much is in them, and names none', () => {
    const shown = withheldDiscovery(countedAsChosen(counted, CALENDARS_OF_A_NEW_MIGRATION));
    expect(shown.perCollection).toEqual([{ name: '', items: 12, notOwned: { copied: false, calendars: 2 } }]);
    expect(shown.items).toBe(40);
    const said = JSON.stringify(shown);
    for (const name of ['Personal', 'Team', 'Choir', 'boris', 'clara', 'anna']) expect(said, name).not.toContain(name);
  });

  it('keeps those that are copied apart from those that are left', () => {
    const shown = withheldDiscovery(countedAsChosen(counted, { copyNotOwned: [TEAM] }));
    expect(shown.perCollection).toEqual([
      { name: '', items: 12, notOwned: { copied: true, calendars: 1 } },
      { name: '', items: 0, notOwned: { copied: false, calendars: 1 } },
    ]);
  });

  it('beside what is left in Trash, one row each', () => {
    const shown = withheldDiscovery({
      ...counted,
      perCollection: [{ name: 'Deleted', items: 3, excluded: 'trash' }, ...(counted.perCollection ?? [])],
    });
    expect(shown.perCollection).toEqual([
      { name: '', items: 3, excluded: 'trash' },
      { name: '', items: 12, notOwned: { copied: false, calendars: 2 } },
    ]);
  });
});

describe('the setting, as a mapping file and a stored migration write it', () => {
  it('reads a list, “all”, and nothing at all', () => {
    expect(parseCalendars(undefined)).toBeUndefined();
    expect(parseCalendars({ copyNotOwned: [] })).toEqual({ copyNotOwned: [] });
    expect(parseCalendars({ copyNotOwned: 'all' })).toEqual({ copyNotOwned: 'all' });
    expect(parseCalendars({ copyNotOwned: [TEAM, TEAM] })).toEqual({ copyNotOwned: [TEAM] });
  });

  it('refuses what it cannot be sure of, and says what to write', () => {
    for (const [value, says] of [
      [[], 'calendars: must be an object such as { "copyNotOwned": [] }'],
      [null, 'calendars: must be an object'],
      ['all', 'calendars: must be an object'],
      [{}, 'calendars.copyNotOwned: must be the paths of the calendars to copy, or "all"'],
      [{ copyNotOwned: true }, 'calendars.copyNotOwned: must be the paths'],
      [{ copyNotOwned: 'none' }, 'calendars.copyNotOwned: must be the paths'],
      [{ copyNotOwned: ['', TEAM] }, 'calendars.copyNotOwned: must be the paths'],
      [{ copyNotOwned: [7] }, 'calendars.copyNotOwned: must be the paths'],
      [{ copyNotOwned: [], copyOwned: true }, 'calendars.copyOwned: no such setting (expected copyNotOwned)'],
    ] as const) {
      expect(() => parseCalendars(value), JSON.stringify(value)).toThrow(ConfigError);
      expect(() => parseCalendars(value), JSON.stringify(value)).toThrow(says);
    }
  });

  it('is read off a mapping file whole, and off one that has none as nothing', () => {
    const file = {
      tenantId: 't',
      mappingId: 'm',
      source: { type: 'caldav', url: 'https://dav.example.org/', user: 'anna', auth: { kind: 'login', passwordFromEnv: 'P' } },
      target: { type: 'caldav', url: 'https://dav.example.net/', user: 'anna', auth: { kind: 'login', passwordFromEnv: 'Q' } },
    };
    expect(parseMappingConfig({ ...file, calendars: { copyNotOwned: [TEAM] } }).calendars).toEqual({ copyNotOwned: [TEAM] });
    expect('calendars' in parseMappingConfig(file)).toBe(false);
    expect(() => parseMappingConfig({ ...file, calendars: {} })).toThrow(ConfigError);
  });

  it('is read off a migration’s row, and is not handed on as a setting of the source', () => {
    const row = { user: 'anna', recentOnly: { days: 90 }, [CALENDARS_FIELD]: { copyNotOwned: 'all' } };
    expect(calendarsOf(row)).toEqual({ copyNotOwned: 'all' });
    expect(calendarsOf(null)).toBeUndefined();
    expect(calendarsOf({ user: 'anna' })).toBeUndefined();
    // A value nobody could have stored fails the pass rather than reading as everything.
    expect(() => calendarsOf({ [CALENDARS_FIELD]: { copyNotOwned: 1 } })).toThrow(ConfigError);
    expect(withoutTheMigrationsOwn(row)).toEqual({ user: 'anna' });
    expect(withoutTheMigrationsOwn(null)).toEqual({});
  });
});

describe('changing the choice on a migration that runs', () => {
  it('may be done at any time, and says that nothing is deleted', () => {
    for (const facts of [{}, { copiedAnything: true }, { copiedAnything: false }]) {
      const verdict = mayRevise('calendars.copyNotOwned', facts);
      expect(verdict.allowed).toBe(true);
      expect(verdict.allowed ? verdict.consequence : '').toMatch(/next pass.*nothing is deleted/s);
    }
  });

  it('is seen as a change by the appliance, and the order of the file is not', () => {
    const of = (calendars?: CalendarsSetting) =>
      revisionSnapshotOf({ source: { type: 'caldav' }, target: { type: 'caldav' }, calendars });
    const changed = (from?: CalendarsSetting, to?: CalendarsSetting) => compareRevision(of(from), of(to));

    expect(changed({ copyNotOwned: ['/a', '/b'] }, { copyNotOwned: ['/b', '/a'] }).changed).toEqual([]);
    // An empty list is not the same as no setting: the first copies none of them, the second all.
    for (const [from, to] of [
      [undefined, { copyNotOwned: [] }],
      [{ copyNotOwned: [] }, undefined],
      [{ copyNotOwned: [] }, { copyNotOwned: 'all' }],
      [{ copyNotOwned: ['/a'] }, { copyNotOwned: [] }],
    ] as ReadonlyArray<[CalendarsSetting | undefined, CalendarsSetting | undefined]>) {
      const verdict = changed(from, to);
      expect(verdict.changed, JSON.stringify([from, to])).toEqual(['calendars.copyNotOwned']);
      expect(verdict.refusals).toEqual([]);
    }
  });

  it('a file from before the setting reads as no change on the first start after it', () => {
    const before = revisionSnapshotOf({ source: { type: 'caldav' }, target: { type: 'caldav' } });
    expect(Object.keys(before)).not.toContain('calendars.copyNotOwned');
    expect(compareRevision(before, before).changed).toEqual([]);
  });
});
