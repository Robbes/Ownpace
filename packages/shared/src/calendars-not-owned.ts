// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CALENDAR SOMEBODY ELSE SHARES WITH THE ACCOUNT (workplan 0171 T6, D1 (a);
 * the owner's "yes to all", 2026-12-24).
 *
 * Copied with the account's own calendars, it became a separate copy that
 * nobody else sees: a change its owner makes after the switchover never
 * reaches it, and two people who share a calendar and both move end with a
 * copy each. So it is left to its owner's migration, shown before *Start*
 * with how much is in it, and copied only when somebody chooses it: *Copy
 * anyway*, for the calendar whose owner is not moving.
 *
 * WRITTEN INTO A MIGRATION WHEN IT IS MADE, never assumed of one that says
 * nothing. A migration from before this has no setting, and goes on copying
 * what it copied: a calendar that stops being copied halfway through is not
 * something a person should find out from its last date.
 */

import type { CalendarFolder } from './calendar.ts';
import type { DiscoveryCollection } from './discovery.ts';
import { withoutTrailing } from './runs-at-the-ends.ts';

/**
 * What a migration does with the calendars that are not the account's own, as
 * `mailbox_mapping.source_config_override` stores it under `calendars` and
 * `MappingConfig.calendars` carries it. Absent: all of them are copied, as
 * before 2026-12-24.
 */
export interface CalendarsSetting {
  /**
   * The ones to copy anyway, by the path the source lists them under, or
   * `'all'`. An empty list leaves every one of them to its owner's migration.
   *
   * `'all'` is what the owner of a migration chooses for an account that a
   * person connected themselves: that page says how many calendars there are
   * and not which (ADR-0035 decision 5), so it cannot name one.
   */
  readonly copyNotOwned: 'all' | ReadonlyArray<string>;
}

/** The key the setting is stored under, in the override and in a mapping file. */
export const CALENDARS_FIELD = 'calendars';

/**
 * WHAT A NEW MIGRATION IS MADE WITH: the default of D1, in one place.
 *
 * Both editions read a migration's setting from the migration itself, so this
 * is used once, where managed makes one, and stands in the appliance's example
 * mapping. Changing it changes the migrations made from then on, and none that
 * exists.
 */
export const CALENDARS_OF_A_NEW_MIGRATION: CalendarsSetting = { copyNotOwned: [] };

/**
 * A calendar's path as two spellings of it compare: decoded, with no host and
 * no slash at its end. One migration reads one account, whose server may name
 * itself by more than one host.
 */
function comparable(path: string): string {
  const bare = withoutTrailing(path.replace(/^https?:\/\/[^/]+/i, ''), '/');
  try {
    return decodeURIComponent(bare);
  } catch {
    // A `%` that starts no escape: the path as it is written.
    return bare;
  }
}

/** Whether the setting copies this calendar of somebody else's. */
function chosen(setting: CalendarsSetting, path: string): boolean {
  if (setting.copyNotOwned === 'all') return true;
  const wanted = comparable(path);
  return setting.copyNotOwned.some((one) => comparable(one) === wanted);
}

/**
 * Whether this migration leaves a calendar to its owner's: the one rule, asked
 * by the pass (`runCalendarSync`) and by both editions' count before *Start*.
 *
 * Only where the source SAID it is somebody else's. A source that does not say
 * leaves `owned` absent, and that calendar is copied (hard rule 9: a calendar
 * nobody copied because we guessed is found out too late).
 */
export function leftToItsOwner(
  calendar: Pick<CalendarFolder, 'path' | 'ownership'>,
  setting: CalendarsSetting | undefined,
): boolean {
  if (setting === undefined || calendar.ownership?.owned !== false) return false;
  return !chosen(setting, calendar.path);
}

/**
 * What a count's row says of a calendar that is somebody else's, or undefined
 * for every other one, and for a migration with no setting.
 */
export function notOwnedInTheCount(
  calendar: Pick<CalendarFolder, 'path' | 'ownership'>,
  setting: CalendarsSetting | undefined,
): DiscoveryCollection['notOwned'] {
  if (setting === undefined || calendar.ownership?.owned !== false) return undefined;
  const { owner } = calendar.ownership;
  return {
    path: calendar.path,
    ...(owner !== undefined ? { owner } : {}),
    copied: !leftToItsOwner(calendar, setting),
  };
}

/**
 * A stored count as the migration's setting reads it NOW: a calendar chosen
 * since is in the total, and one no longer chosen is out of it.
 *
 * Worked out when the count is read rather than written into it when a choice
 * is made: the numbers are the same either way, counting an account again
 * takes minutes, and a choice made while a count runs would be overwritten by
 * it. `setting` absent leaves the row as it was counted, which is right on the
 * appliance too, whose setting stands in its mapping file and which counts
 * again whenever it starts.
 */
export function countedAsChosen<T extends { readonly items: number; readonly perCollection?: ReadonlyArray<DiscoveryCollection> }>(
  row: T,
  setting: CalendarsSetting | undefined,
): T {
  if (setting === undefined || !row.perCollection?.some((c) => c.notOwned !== undefined)) return row;
  let items = row.items;
  const perCollection = row.perCollection.map((c) => {
    if (c.notOwned?.path === undefined) return c;
    const copied = chosen(setting, c.notOwned.path);
    if (copied === c.notOwned.copied) return c;
    items += copied ? c.items : -c.items;
    return { ...c, notOwned: { ...c.notOwned, copied } };
  });
  return { ...row, items, perCollection };
}
