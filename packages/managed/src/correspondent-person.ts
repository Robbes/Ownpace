// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE MAILBOX A LIST OF WHO WRITES IS, AND HOW OFTEN IT MAY BE READ, ON
 * MANAGED (workplan 0188 §4, §8.4, T5; ADR-0056).
 *
 * Two things only the managed edition knows of a list, kept out of the shared
 * code (hard rule 5): a person, and a plan.
 *
 * ## The person
 *
 * A list is only for the person signed in, for their own mailbox (0188 §10
 * D4). On managed a mailbox is yours when its migration is with the person
 * you said you are: `person_migration` names the migration's person, and
 * `person.user_id` the member that person is (ADR-0050). The rule itself is
 * `listIsYours` (`@openmig/shared`); this module reads the two facts it
 * decides on. A migration with nobody, or with a person who is no member,
 * answers null, and is nobody's.
 *
 * ## The plan
 *
 * On Free a scan follows the pace of a pass (0188 §11 A12; workplan 0157):
 * one a day outside the Alpha, and no wait during it. `nextScanByPace` is the
 * moment the next scan may start, or null when it may start now.
 */

import { sql } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger';
import type { TenantId } from '@openmig/shared';
import { billedTierNow, leastMinutesBetweenPasses, nextPassByPace } from './pace.ts';

type Row = Record<string, unknown>;
const rowsOf = (result: unknown): Row[] => ((result as { rows?: Row[] }).rows ?? []) as Row[];

/**
 * The member a migration's person is (`person.user_id`), or null when the
 * migration is with nobody or its person is no member.
 */
export async function memberOfMigrationsPerson(db: PgDatabase, tenantId: string, mappingId: string): Promise<string | null> {
  const [row] = rowsOf(
    await db.execute(sql`
      SELECT p.user_id
        FROM person_migration pm
        JOIN person p ON p.id = pm.person_id AND p.tenant_id = pm.tenant_id
       WHERE pm.tenant_id = ${tenantId}::uuid AND pm.mapping_id = ${mappingId}::uuid`),
  );
  const member = row?.user_id;
  return typeof member === 'string' && member !== '' ? member : null;
}

/** The migrations that are with the person this member is, oldest first. Empty for a member who is nobody's person. */
export async function migrationsOfMember(db: PgDatabase, tenantId: string, userId: string | undefined): Promise<string[]> {
  if (!userId) return [];
  return rowsOf(
    await db.execute(sql`
      SELECT pm.mapping_id
        FROM person_migration pm
        JOIN person p ON p.id = pm.person_id AND p.tenant_id = pm.tenant_id
       WHERE pm.tenant_id = ${tenantId}::uuid AND p.user_id = ${userId}
       ORDER BY pm.added_at, pm.mapping_id`),
  ).map((row) => String(row.mapping_id));
}

/**
 * When the next scan of a mailbox may start by the organisation's plan, or
 * null when it may start now: never scanned, a plan with no wait, or the wait
 * is over.
 */
export async function nextScanByPace(
  db: PgDatabase,
  tenantId: string,
  lastStartedAt: Date | null,
  now: Date,
  stage: string | undefined,
): Promise<Date | null> {
  if (lastStartedAt === null) return null;
  const least = leastMinutesBetweenPasses(await billedTierNow(db, tenantId as TenantId, now), stage);
  if (least <= 0) return null;
  const next = nextPassByPace(lastStartedAt, least);
  return next.getTime() > now.getTime() ? next : null;
}
