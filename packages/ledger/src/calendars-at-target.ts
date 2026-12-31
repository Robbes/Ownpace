// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE A CALENDAR WE COPIED IS ON THE NEW SYSTEM (workplan 0171 T7), for the
 * press that shares it again there.
 *
 * The writer makes a calendar's address from its name, cuts it down to plain
 * letters, and on some servers is given another one (`dav-collection-place.ts`).
 * No table keeps the outcome for a calendar, but every item copied into it
 * does, in `item.target_ref`. So the address is read off the items that came
 * from that calendar, and never made again from the name: a name that changed
 * since would give the address of another calendar.
 *
 * ## Only one calendar's own copy may be shared
 *
 * A share shows everything in a calendar. Two calendars whose names come to
 * the same letters are copied into one, by two migrations of the same
 * organisation into one account, and until 2026-12-31 by one migration too
 * (0092 T21). Sharing that one would show each
 * calendar's people the other's events. So the answer says so instead of
 * giving the address. It compares addresses alone: two accounts of one name on
 * two servers read as one, which costs a share made by hand and shows nobody
 * anything.
 */

import { sql } from 'drizzle-orm';
import type { PgDatabase } from './db-types.ts';

export type CalendarAtTarget =
  /** Its address there, under the address the target connection stores. */
  | { readonly kind: 'at'; readonly path: string }
  /** No item of it was copied, so nothing says which calendar it is there. */
  | { readonly kind: 'notCopied' }
  /** Its items are in more than one calendar there: its name changed between two passes. */
  | { readonly kind: 'inSeveral' }
  /** The calendar it is in there also holds what was copied from another one. */
  | { readonly kind: 'withAnother' };

/**
 * Where each of a migration's calendars is on the new system, by its path at
 * the source (`item.collection`). Read once, for all rows of one press.
 */
export async function readCalendarsAtTarget(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
): Promise<(collection: string) => CalendarAtTarget> {
  // An item's own address there, less its last part. The statuses left out are
  // the ones with no copy at the target (`isOnTarget` in `@openmig/shared`).
  // Joined to the migrations, so that the items are found by the index that
  // starts with theirs.
  const { rows } = (await db.execute(sql`
    SELECT item.mapping_id = ${mappingId}::uuid AS mine, item.collection,
           regexp_replace(item.target_ref ->> 'id', '[^/]*$', '') AS path
      FROM mailbox_mapping mm
      JOIN item ON item.tenant_id = mm.tenant_id AND item.mapping_id = mm.id AND item.domain = 'calendar'
     WHERE mm.tenant_id = ${tenantId}::uuid
       AND item.status NOT IN ('failed', 'left_behind', 'tombstoned', 'superseded')
       AND item.target_ref ->> 'id' LIKE '%/%'
     GROUP BY 1, 2, 3`)) as unknown as { rows: Array<{ mine: boolean; collection: string; path: string }> };
  return (collection) => {
    const its = rows.filter((row) => row.mine && row.collection === collection);
    if (its.length === 0) return { kind: 'notCopied' };
    if (its.length > 1) return { kind: 'inSeveral' };
    const { path } = its[0]!;
    return rows.some((row) => row.path === path && !(row.mine && row.collection === collection))
      ? { kind: 'withAnother' }
      : { kind: 'at', path };
  };
}
