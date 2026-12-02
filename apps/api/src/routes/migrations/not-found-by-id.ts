// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ID OF THE MIGRATIONS' ROUTES THAT NAMES NOTHING, IN THE ONE SHAPE
 * (workplan 0182 T3).
 *
 * `idsThatAreNoUuid` answers a path id that is no UUID as a row that is not
 * there, before any handler runs and before the database is asked (workplan
 * 0178). Every router of `/api/migrations` that has such a route passes it
 * these answers, so a malformed id is refused under the code the same door
 * refuses a well-formed one it does not find with: a migration as `index.ts`
 * always answered it, in English and Dutch (`NO_SUCH_MIGRATION_HERE`); a link
 * and a sharing row in the id reader's own sentence (`NOT_FOUND`).
 */

import type { Response } from 'express';
import { NO_SUCH_MIGRATION_HERE } from '@openmig/shared';
import { NOT_FOUND, type IdsThatAreNoUuidOptions } from '../../an-id-that-is-no-uuid.ts';
import { writeRefusal } from '../../write-refusal.ts';

/** A migration this organisation does not have, or an id that names none. */
export const NO_SUCH_MIGRATION = {
  error: 'migration_not_found',
  message: NO_SUCH_MIGRATION_HERE.en,
  messageNl: NO_SUCH_MIGRATION_HERE.nl,
} as const;

/** The answers each router of `/api/migrations` gives `idsThatAreNoUuid`. */
export const NOT_FOUND_BY_ID: NonNullable<IdsThatAreNoUuidOptions['answers']> = {
  mappingId: (res: Response) => writeRefusal(res, 404, NO_SUCH_MIGRATION),
  linkId: (res: Response) => writeRefusal(res, 404, { error: 'link_not_found', message: NOT_FOUND }),
  grantId: (res: Response) => writeRefusal(res, 404, { error: 'share_not_found', message: NOT_FOUND }),
};
