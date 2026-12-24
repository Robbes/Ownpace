// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * COPY EVERYTHING, AND WHAT IT TAKES BACK (workplan 0170 §5.3; 2026-12-23).
 *
 * `PUT /api/migrations/:mappingId` with `recentOnly: false` takes the last 90
 * days off a migration, and its next pass copies what is older. What was said
 * of those 90 days as if they were the whole account goes with them, in the
 * transaction that writes the setting (`forgetWhatTheWindowSaid`):
 *
 *  - THE FIRST COPY of mail, files and calendars is open again
 *    (`reopenFirstCopy`, ledger). Its pass reached the end of the 90 days.
 *  - THEIR COUNTS go (`forgetDiscovery`, ledger). They counted the 90 days, so
 *    a page set 1,200 copied against 1,200 found, over an account of 40,000.
 *  - THE CHECKS go. One that passed had compared 90 days with 90 days, and
 *    every page read it as the migration's: the steps said *Check that
 *    everything arrived: Done* and *Finish: Needs you* while nothing older had
 *    been copied. Without a row every reader says that it was not run. A check
 *    under way lands on a row that is gone, and says nothing.
 *  - THE MAIL about their person's first copy is owed again, where it was sent
 *    before the older items were in: `person.first_copy_announced_at` is the
 *    claim that sends it once (`the-first-copy-email.ts`).
 *
 * What was copied stays, and so do the data types' phases and their stops.
 *
 * ## A new count, after it
 *
 * The page says what is left, and how long it takes, from a count, so a new
 * one is asked for once the transaction has committed (`countEverythingAgain`).
 * The press stands whatever becomes of it: nothing is answered here and
 * nothing is thrown. A closed organisation, an operator's hold and a queue that
 * could not be reached are each logged, and the pages then say that the total
 * is not known, which it is not (hard rule 9).
 *
 * The appliance has no press: its mapping file broadens, and its next boot does
 * the same (`applyRecentOnlyAnchor`), where the check is in memory and gone,
 * the mail is asked for afresh, and every boot counts.
 */

import { and, eq, inArray } from 'drizzle-orm';
import type { Pool } from 'pg';
import * as schema from '@openmig/ledger';
import { PgDiscoveryStore, PgMigrationStatusStore, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import { person, personMigration } from '@openmig/managed/schema-managed';
import { WINDOWED_DOMAINS, asMappingId, asTenantId, log, loggableError, type DiscoveryDomain } from '@openmig/shared';
import { enqueueIfFree } from '../../enqueue-unless-held.ts';
import { discoveryTriggerOptions, resolveDiscoveryJob } from './job-resolution.ts';

/**
 * Take back what was said of the last 90 days, for a migration that copies
 * everything from now on. Inside the transaction that takes the setting off
 * its row, so no reader sees the one without the other.
 *
 * And of an account under an address that was put right before anything was
 * copied (2026-12-24, `../saved-address.ts`): the same is taken back, for
 * every data type.
 */
export async function forgetWhatTheWindowSaid(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  domains: ReadonlyArray<DiscoveryDomain> = WINDOWED_DOMAINS,
): Promise<void> {
  const tenant = asTenantId(tenantId);
  const mapping = asMappingId(mappingId);
  await new PgMigrationStatusStore(db).reopenFirstCopy(tenant, mapping, domains);
  await new PgDiscoveryStore(db).forgetDiscovery(tenant, mapping, domains);
  await db
    .delete(schema.verificationRun)
    .where(and(eq(schema.verificationRun.tenantId, tenantId), eq(schema.verificationRun.mappingId, mappingId)));
  const itsPerson = db
    .select({ id: personMigration.personId })
    .from(personMigration)
    .where(and(eq(personMigration.tenantId, tenantId), eq(personMigration.mappingId, mappingId)));
  await db
    .update(person)
    .set({ firstCopyAnnouncedAt: null })
    .where(and(eq(person.tenantId, tenantId), inArray(person.id, itsPerson)));
}

/**
 * Ask for a count of everything the migration now copies: the count the
 * confirm screen asks for, joined by the same key. `updatedAt` is the row's own
 * after the press, so it never joins a count of the 90 days that was begun
 * before it. Never throws: see the header.
 */
export async function countEverythingAgain(
  source: Pool | LedgerDriver,
  input: { readonly tenantId: string; readonly mappingId: string; readonly updatedAt: Date },
): Promise<void> {
  const { tenantId, mappingId, updatedAt } = input;
  try {
    const free = await enqueueIfFree(tenantId, source);
    if ('stopped' in free) {
      const why = free.stopped === 'held' ? 'an operator hold is open' : 'the organisation is closed';
      log.info(`[api] mapping ${mappingId} begins a new count, and is not counted: ${why}`);
      return;
    }
    const { taskId, payload } = resolveDiscoveryJob(tenantId, mappingId, {});
    await free.enqueue(taskId, payload, discoveryTriggerOptions(tenantId, mappingId, { updatedAt }));
  } catch (error) {
    log.error(
      `[api] mapping ${mappingId} begins a new count, and it was not queued:`,
      loggableError(error),
    );
  }
}
