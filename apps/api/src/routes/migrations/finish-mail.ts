// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FINISHED MIGRATION IS MAILED (workplan 0189 T22, finding F34; the owner,
 * 2026-12-29: *"ok, in that order"*).
 *
 * From the request of the press that finished it: the whole migration's Finish,
 * or the *End* of its last data type. To the organisation's active owners and
 * admins, in its language (`whomToTell`), as every mail about a migration is.
 * It names whose the migration is, and the page where the report is.
 *
 * WHAT WAS NOT COPIED is counted as the migration's report counts it: what
 * still failed when it ended, and what a decision left behind
 * (`readFirstCopyCounts`). That is why the old account is not closed yet, so
 * it is said before that. The report names each of them and says why, so the
 * mail says that too; of an account a person connected themselves it says why
 * alone, as the report then does (2026-12-30).
 *
 * A PERSON MAY HAVE ANOTHER. Mail is moved to one provider and files to a
 * second, and the first to finish is not the end of their move. So the mail
 * counts their migrations that are not finished. A test migration is not
 * counted: it is deleted, and never finished (workplan 0162).
 *
 * NEVER IN THE PRESS'S WAY. The migration is finished when this runs, and the
 * press has its answer whatever becomes of the mail. A failure is a line in the
 * log, by the migration's id: the Finish page says all of this too.
 *
 * At most three a day for one migration, kept in this process like the
 * closings' (`closure-mail.ts`): a data type can be ended and kept in turn, and
 * the relay also carries the sign-in codes.
 */

import { and, count, eq, isNull, ne } from 'drizzle-orm';
import { mailboxMapping } from '@openmig/ledger/schema-pg';
import { readFirstCopyCounts } from '@openmig/ledger';
import { readPersonOfMigration, whomToTell } from '@openmig/managed';
import { personMigration } from '@openmig/managed/schema-managed';
import { log } from '@openmig/shared';
import { appUrl, tell } from '../../access-notify.ts';
import { createKnockLimiter, type KnockLimiter } from '../../knock-limit.ts';
import { withTenantDb, type getDbPool } from '../../middleware/auth.ts';
import { readsAPersonsGrant } from './whose-data.ts';

/** At most three of these mails a day for one migration. */
export const FINISH_MAILS_PER_DAY = { windowMs: 24 * 60 * 60 * 1000, max: 3 } as const;

let perMigration: KnockLimiter = createKnockLimiter(FINISH_MAILS_PER_DAY);

/** TEST SEAM ONLY: forget every count, so a test drives the real limit from zero. */
export function __forgetFinishMailsForTests(): void {
  perMigration = createKnockLimiter(FINISH_MAILS_PER_DAY);
}

/** Mail the organisation's owners and admins that this migration is finished. Never throws. */
export async function mailThatItIsFinished(
  pool: ReturnType<typeof getDbPool>,
  tenantId: string,
  mappingId: string,
): Promise<void> {
  try {
    if (!perMigration.take(mappingId)) {
      log.warn(`[finish] ${mappingId} was finished again today, and nobody was mailed about it again`);
      return;
    }
    const said = await withTenantDb(tenantId, pool, async (db) => {
      const [migration] = await db
        .select({
          name: mailboxMapping.name,
          sourceSecretRef: mailboxMapping.sourceSecretRef,
          grantWithdrawnAt: mailboxMapping.grantWithdrawnAt,
        })
        .from(mailboxMapping)
        .where(and(eq(mailboxMapping.id, mappingId), eq(mailboxMapping.tenantId, tenantId)));
      const whose = await readPersonOfMigration(db, tenantId, mappingId);
      const [others] = whose
        ? await db
            .select({ open: count() })
            .from(personMigration)
            .innerJoin(mailboxMapping, eq(mailboxMapping.id, personMigration.mappingId))
            .where(
              and(
                eq(personMigration.personId, whose.id),
                eq(personMigration.tenantId, tenantId),
                ne(mailboxMapping.id, mappingId),
                ne(mailboxMapping.status, 'done'),
                isNull(mailboxMapping.testMarker),
              ),
            )
        : [];
      const counts = Object.values(await readFirstCopyCounts(db, tenantId, mappingId));
      return {
        ...(await whomToTell(db, tenantId)),
        name: migration?.name ?? null,
        namesWithheld: migration !== undefined && readsAPersonsGrant(migration),
        person: whose?.displayName,
        othersOpen: others?.open ?? 0,
        notCopied: counts.reduce((sum, c) => sum + c.notCopied, 0),
      };
    });
    if (said.to.length === 0) {
      log.warn(`[finish] ${mappingId} is finished, and nobody was mailed: its organisation has no active owner or admin`);
      return;
    }
    const app = appUrl();
    const told = await tell(
      said.to,
      said.locale,
      {
        kind: 'migration_finished',
        mapping: { id: mappingId, name: said.name },
        ...(said.person === undefined ? {} : { person: said.person, othersOpen: said.othersOpen }),
        notCopied: said.notCopied,
        ...(said.namesWithheld ? { namesWithheld: true } : {}),
        ...(app === null ? {} : { url: `${app}/mappings/${encodeURIComponent(mappingId)}/finish` }),
      },
      `finished migration ${mappingId}`,
    );
    if (told !== 'sent') log.warn(`[finish] ${mappingId} is finished, and its organisation was not mailed (${told})`);
  } catch (error) {
    log.error(`[finish] ${mappingId} is finished, and its organisation could not be mailed:`, error);
  }
}
