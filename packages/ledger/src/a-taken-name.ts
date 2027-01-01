// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FILE WHOSE NAME ANOTHER FILE HAS IN THE NEW ACCOUNT (`LedgerRecord.nameTaken`, 0058 T23), as the table has it.
 *
 * Its row is `adopted`, as that of any item that was found there, and `target_ref` says beside the id of what stands there
 * that it is another one: `{"id": "cv.pdf", "taken": true}`. So it goes wherever the id goes, and a row that is written
 * again loses it with the id it was about. An earlier release reads the id alone.
 */

import { and, eq, isNull, sql } from 'drizzle-orm';
import { item } from './schema-pg.ts';

/** Another file stands under the name of this one, as the last pass that looked found it. */
export const ITS_NAME_IS_TAKEN = and(eq(item.status, 'adopted'), sql`coalesce(${item.targetRef}->>'taken', '') = 'true'`)!;

/**
 * And the old account still has it under that name. Of one that was thrown away there, or went elsewhere, nothing is
 * missed any more: under another name it has a row of its own.
 */
export const IS_MISSED_FOR_ITS_NAME = and(
  ITS_NAME_IS_TAKEN,
  isNull(item.deletionReportedAt),
  isNull(item.deletionTrashedAt),
  isNull(item.movedToCollection),
)!;
