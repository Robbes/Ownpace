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
 * it is or nothing is there any more, and not where it failed, was left behind,
 * or was removed. And it is this very file: a name is not. Google Drive and
 * Dropbox give each file a number, which the list has and our books have. Where
 * those two differ, another file got the name since the list was read.
 *
 * OF A FOLDER, which has no row: it stands there under its own name, whole and
 * alone. At least one such file came from it or from below it, each of those
 * stands in the folder of that name, and nothing of ours that came from another
 * folder does. What was renamed after the switch keeps its copies under the old
 * name (0058 T22), so a folder can have got another one's place. Then nobody can
 * share the one without the other.
 */

import { sql } from 'drizzle-orm';
import { fileNaturalKeyHash } from '@openmig/shared';
import type { PgDatabase } from './db-types.ts';

/** Something that is shared, by its path in what the migration copies. */
export interface SharedPath {
  readonly path: string;
  /** Absent where the old account did not say. Then it is looked for as both. */
  readonly isContainer?: boolean;
  /** What the old account calls this very file, where it has a number for one. */
  readonly number?: string;
}

/** What our books say of each of them. */
export interface FilesAtTarget {
  /**
   * The place of its copy, inside the folder of the new account that the migration brings its files into. Undefined where
   * there is none that is this thing's own, or nobody can say.
   */
  (one: SharedPath): string | undefined;
  /** Whether that is because another file of the old account has the name by now. */
  readonly anotherHasItsName: (one: SharedPath) => boolean;
  /** Or because the folder is there, and does not hold what the one in the old account does. */
  readonly holdsOtherFiles: (one: SharedPath) => boolean;
}

/** The copy of this very file is there. */
const ITS_COPY_IS_THERE = sql`(
  coalesce(item.target_ref ->> 'id', '') <> ''
  AND (item.status IN ('copied', 'updated', 'deleted_source')
       OR (item.status = 'adopted'
           AND (item.target_ref -> 'taken' = 'false'::jsonb
                OR (item.target_ref -> 'taken' IS NULL AND item.target_version IS NOT NULL))))
)`;

/** Something of ours stands there, also where the last try to write it over failed. As `whereCopiesStand` counts them. */
const A_COPY_OF_OURS = sql`(
  coalesce(item.target_ref ->> 'id', '') <> ''
  AND item.status NOT IN ('left_behind', 'tombstoned', 'superseded')
  AND coalesce(jsonb_typeof(item.target_ref -> 'taken'), '') <> 'string'
)`;

/** Whether what a row has of its file is a number. An early release kept the path in its place. */
const isANumber = (kept: string | null, name: string): kept is string =>
  kept !== null && kept !== '' && kept !== name && !kept.includes('/');

/** Where the copy of each of these is. Read once, for all rows of one press. */
export async function readFilesAtTarget(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  shared: ReadonlyArray<SharedPath>,
): Promise<FilesAtTarget> {
  const rowsOf = async <Row>(query: ReturnType<typeof sql>): Promise<Row[]> =>
    ((await db.execute(query)) as unknown as { rows: Row[] }).rows;
  const ofThisMigration = sql`item.tenant_id = ${tenantId}::uuid AND item.mapping_id = ${mappingId}::uuid AND item.domain = 'file'`;
  const listOf = (texts: readonly string[]) => sql.join(texts.map((text) => sql`${text}`), sql`, `);

  const files = new Map<string, { readonly at: string; readonly number?: string }>();
  const asFiles = [...new Set(shared.filter((one) => one.isContainer !== true && one.path !== '').map((one) => one.path))];
  if (asFiles.length > 0) {
    const byHash = new Map(asFiles.map((path) => [fileNaturalKeyHash(path), path]));
    const rows = await rowsOf<{ hash: string; id: string; number: string | null }>(
      sql`SELECT item.natural_key_hash AS hash, item.target_ref ->> 'id' AS id, item.source_ref_href AS number FROM item
           WHERE ${ofThisMigration} AND ${ITS_COPY_IS_THERE} AND item.natural_key_hash IN (${listOf([...byHash.keys()])})`,
    );
    for (const { hash, id, number } of rows) {
      const path = byHash.get(hash)!;
      files.set(path, { at: id, ...(isANumber(number, path) ? { number } : {}) });
    }
  }

  const [folders, mixed] = [new Set<string>(), new Set<string>()];
  for (const path of new Set(shared.filter((one) => one.isContainer !== false && one.path !== '').map((one) => one.path))) {
    // To a Nextcloud a name is one however its accents are written, and it can have written them in the other way than the
    // old account did (0058 T19).
    const spelled = [...new Set([path, path.normalize('NFC'), path.normalize('NFD')])].map((one) => `${one}/`);
    const isInIt = (text: ReturnType<typeof sql>) => sql`(${sql.join(spelled.map((inIt) => sql`starts_with(${text}, ${inIt})`), sql` OR `)})`;
    // A file that went to another folder of the old account before the switch is of that one now, wherever its copy stands.
    const cameFromIt = sql`(${isInIt(sql`item.natural_key`)} AND (item.moved_to_collection IS NULL OR ${isInIt(sql`item.moved_to_collection || '/'`)}))`;
    const standsInIt = isInIt(sql`(item.target_ref ->> 'id')`);
    const [said] = await rowsOf<{ whole: boolean | null; mixed: boolean | null }>(
      sql`SELECT bool_or(${cameFromIt} AND ${standsInIt} AND ${ITS_COPY_IS_THERE}) AS whole, bool_or(${cameFromIt} <> ${standsInIt}) AS mixed
            FROM item WHERE ${ofThisMigration} AND ${A_COPY_OF_OURS} AND (${isInIt(sql`item.natural_key`)} OR ${standsInIt})`,
    );
    if (said?.whole === true) (said.mixed === true ? mixed : folders).add(path);
  }

  const fileOf = ({ path, isContainer }: SharedPath) => (isContainer === true ? undefined : files.get(path));
  const anotherHasItsName = (one: SharedPath): boolean => {
    const there = fileOf(one)?.number;
    return there !== undefined && one.number !== undefined && there !== one.number;
  };
  const placeOf = (one: SharedPath): string | undefined => {
    if (anotherHasItsName(one)) return undefined;
    return fileOf(one)?.at ?? (one.isContainer !== false && folders.has(one.path) ? one.path : undefined);
  };
  const holdsOtherFiles = (one: SharedPath): boolean => one.isContainer !== false && mixed.has(one.path);
  return Object.assign(placeOf, { anotherHasItsName, holdsOtherFiles });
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
