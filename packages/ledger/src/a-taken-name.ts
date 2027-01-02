// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FILE WHOSE NAME ANOTHER FILE HAS IN THE NEW ACCOUNT (`LedgerRecord.nameTaken`, 0058 T23), as the table has it.
 *
 * Its row is `adopted`, as that of any item that was found there, and `target_ref` says beside the id of what stands there
 * which other one it is: `{"id": "cv.pdf", "taken": "\"6a4f\""}`. So it goes wherever the id goes, and a row that is written
 * again loses it with the id it was about. An earlier release reads the id alone. `false` says that it was held against
 * what stands there and is the same file, and a row without the word was found by an earlier release, which did not look.
 * `null` says that somebody looked and nothing had the name any more: no other file, and no copy either.
 */

import { and, eq, isNull, lt, ne, sql } from 'drizzle-orm';
import { DELETION_CONFIRMATIONS } from '@openmig/shared';
import { item } from './schema-pg.ts';

/**
 * Another file stands under the name of this one, as the last pass that looked found it. Yes or no, and never NULL: a row without
 * the word would be neither, and fall out of every count that leaves these out.
 */
export const ITS_NAME_IS_TAKEN = and(eq(item.status, 'adopted'), sql`coalesce(jsonb_typeof(${item.targetRef}->'taken'), '') = 'string'`)!;

/** The old account has it under this name still, by all that was heard of it. */
const IS_STILL_THERE = and(
  isNull(item.deletionReportedAt),
  isNull(item.deletionTrashedAt),
  isNull(item.movedToCollection),
  lt(item.absentPasses, DELETION_CONFIRMATIONS),
)!;

/**
 * And the old account still has it under that name. Of one that was thrown away there, or went elsewhere, nothing is
 * missed any more: under another name it has a row of its own. After the switch nobody counts what is gone, and then the
 * word itself is emptied (`LedgerRecord.nameTaken`).
 */
export const IS_MISSED_FOR_ITS_NAME = and(ITS_NAME_IS_TAKEN, sql`coalesce(${item.targetRef}->>'taken', '') <> ''`, IS_STILL_THERE)!;

/**
 * Found there by an earlier release, which did not look at it. Not a copy of ours that its owner edited since: that is theirs as
 * well, and it has the version on its row that we wrote.
 */
export const NOBODY_LOOKED_AT_IT = and(
  eq(item.status, 'adopted'),
  sql`${item.targetRef}->'taken' IS NULL`,
  isNull(item.targetVersion),
  // Of a row without a name, from before they were written down, nobody can ask. A thousand of those, and no other had its turn.
  ne(item.naturalKey, ''),
  IS_STILL_THERE,
)!;
