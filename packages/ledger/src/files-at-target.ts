// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE THE COPY OF A SHARED FILE OR FOLDER IS (workplan 0055 T6), for the
 * press that shares it again in the new account, as `calendars-at-target.ts`
 * says it of a calendar.
 *
 * A PRESS SHARES A COPY OR NOTHING. It went by the path, and under that path
 * can be another file that had the name already, one that was there before the
 * migration, or nothing. So our books say it, one row for each file.
 *
 * OF A FILE: its own row says that its copy is there. A copy that we made, also
 * one that its owner changed since, or the very file that they had there
 * already. Not where another file has the name, where nobody looked which one
 * it is, and not where it failed, was left behind, or was removed.
 *
 * OF A FOLDER, which has no row: at least one such file in it, or below it. And
 * the place is the row's too. What was renamed in the old account after the
 * switch has its copy under the old name (0058 T22).
 */

import { sql } from 'drizzle-orm';
import { fileNaturalKeyHash } from '@openmig/shared';
import type { PgDatabase } from './db-types.ts';

/** Something that is shared, by its path in what the migration copies. */
export interface SharedPath {
  readonly path: string;
  /** Absent where the old account did not say. Then it is looked for as both. */
  readonly isContainer?: boolean;
}

/** The copy of this very file is there. */
const ITS_COPY_IS_THERE = sql`(
  coalesce(item.target_ref ->> 'id', '') <> ''
  AND (item.status IN ('copied', 'updated', 'deleted_source')
       OR (item.status = 'adopted'
           AND (item.target_ref -> 'taken' = 'false'::jsonb
                OR (item.target_ref -> 'taken' IS NULL AND item.target_version IS NOT NULL))))
)`;

/**
 * Where the copy of each of these is, inside the folder of the new account that
 * the migration brings its files into. Nothing for one that has no copy, or
 * whose files stand in several places. Read once, for all rows of one press.
 */
export async function readFilesAtTarget(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  shared: ReadonlyArray<SharedPath>,
): Promise<(one: SharedPath) => string | undefined> {
  const rowsOf = async <Row>(query: ReturnType<typeof sql>): Promise<Row[]> =>
    ((await db.execute(query)) as unknown as { rows: Row[] }).rows;
  const ofThisMigration = sql`item.tenant_id = ${tenantId}::uuid AND item.mapping_id = ${mappingId}::uuid AND item.domain = 'file' AND ${ITS_COPY_IS_THERE}`;
  const listOf = (texts: readonly string[]) => sql.join(texts.map((text) => sql`${text}`), sql`, `);

  const files = new Map<string, string>();
  const asFiles = [...new Set(shared.filter((one) => one.isContainer !== true && one.path !== '').map((one) => one.path))];
  if (asFiles.length > 0) {
    const byHash = new Map(asFiles.map((path) => [fileNaturalKeyHash(path), path]));
    const rows = await rowsOf<{ hash: string; id: string }>(
      sql`SELECT item.natural_key_hash AS hash, item.target_ref ->> 'id' AS id FROM item
           WHERE ${ofThisMigration} AND item.natural_key_hash IN (${listOf([...byHash.keys()])})`,
    );
    for (const row of rows) files.set(byHash.get(row.hash)!, row.id);
  }

  const folders = new Map<string, string>();
  for (const path of new Set(shared.filter((one) => one.isContainer !== false && one.path !== '').map((one) => one.path))) {
    const inIt = `${path}/`;
    // One copy that stands in the folder of this name settles it. Else the one
    // place that all of them stand in, which is its old name.
    const [stands] = await rowsOf<{ one: number }>(
      sql`SELECT 1 AS one FROM item
           WHERE ${ofThisMigration} AND starts_with(item.natural_key, ${inIt}) AND starts_with(item.target_ref ->> 'id', ${inIt}) LIMIT 1`,
    );
    if (stands !== undefined) {
      folders.set(path, path);
      continue;
    }
    const places = await rowsOf<{ place: string | null }>(
      sql`SELECT DISTINCT CASE WHEN right(item.target_ref ->> 'id', length(item.natural_key) - length(${path}::text)) = substr(item.natural_key, length(${path}::text) + 1)
                               THEN left(item.target_ref ->> 'id', length(item.target_ref ->> 'id') - (length(item.natural_key) - length(${path}::text))) END AS place
            FROM item WHERE ${ofThisMigration} AND starts_with(item.natural_key, ${inIt}) LIMIT 2`,
    );
    const only = places.length === 1 ? places[0]!.place : undefined;
    if (only) folders.set(path, only);
  }

  return ({ path, isContainer }) =>
    (isContainer === true ? undefined : files.get(path)) ?? (isContainer === false ? undefined : folders.get(path));
}

/** The files and folders that a press can still share: this migration's open rows, or the one that is pressed. */
export async function readOpenFileShares(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  only?: string,
): Promise<ReadonlyArray<{ readonly onLabel: string; readonly raw: string; readonly itemKey?: string; readonly isContainer?: boolean }>> {
  const { rows } = (await db.execute(sql`
    SELECT on_label, raw, item_key, is_container FROM share_grant
     WHERE tenant_id = ${tenantId}::uuid AND mapping_id = ${mappingId}::uuid
       AND subject = 'drive_item' AND state = 'open' AND NOT via_link
       ${only === undefined ? sql`` : sql`AND id::text = ${only}`}`)) as unknown as {
    rows: Array<{ on_label: string; raw: string; item_key: string | null; is_container: boolean | null }>;
  };
  return rows.map((row) => ({
    onLabel: row.on_label,
    raw: row.raw,
    ...(row.item_key === null ? {} : { itemKey: row.item_key }),
    ...(row.is_container === null ? {} : { isContainer: row.is_container }),
  }));
}
