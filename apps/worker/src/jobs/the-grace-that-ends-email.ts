// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE MAIL THAT A GRACE PERIOD ENDS (workplan 0189 T22, finding F34; the
 * owner, 2026-12-29: *"ok, in that order"*).
 *
 * After a switch a migration goes on copying for a while, 72 hours as a rule,
 * and then it stops by itself (0128 T2). The summary said so afterwards. This
 * is one organisation's half of the morning job (`managed-cadence-email.ts`,
 * which opens the scopes, asks whom to tell, and sends), in that organisation's
 * own scope:
 *
 * 1. **Which.** Each migration with a data type that stops copying before
 *    tomorrow is over, by its day in UTC, while nobody chose
 *    (`readCopyingStopsBefore`, ledger). So a period of 72 hours is said on
 *    exactly one morning, the one before the day it ends. A migration whose
 *    access was taken back copies nothing, and is not among them. Nor is any
 *    while a hold is on, for everybody or for this organisation: nothing is
 *    copied then, so the mail would say what is not so, and the operator writes
 *    to them (the runbook's *Holding one organisation*). It stays to be said.
 * 2. **Once for each period.** What was said is a record on the organisation's
 *    own audit log (`GRACE_END_SAID`), as the summary keeps when it went: the
 *    data type, and until when. It counts for the period it was said in, so a
 *    migration that was switched back and over again is told again.
 * 3. **Owed until it went.** The record is written after the send. A mail the
 *    server refused, or that had no channel or nobody to go to, is tried the
 *    next morning, while the period still runs. It then says *today*. What can
 *    happen is a second copy, when the worker stops between the two: a moment
 *    of somebody's time, against a stop that nobody heard of.
 * 4. **To whom.** The organisation's active owners and admins, in its language
 *    (`whomToTell`). One mail for each migration, because the choice is made on
 *    the migration's own page.
 */

import { sql } from 'drizzle-orm';
import { PgLedger, readCopyingStopsBefore, type CopyingStops, type PgDatabase } from '@openmig/ledger';
import { momentInWords, readOpenPause, readOrganisationHold, readPersonOfMigration } from '@openmig/managed';
import {
  renderEvent,
  type NotificationEvent,
  type NotificationLocale,
  type NotificationMessage,
  type TenantId,
} from '@openmig/shared';
import { whereTheAppIs } from './where-the-app-is.ts';

/** The action one data type's end is recorded under once it was said. */
export const GRACE_END_SAID = 'grace_end_said';
const SAID_BY = 'system:grace';

/** One migration to tell of. */
export interface GraceToSay extends CopyingStops {
  readonly mappingId: string;
  readonly name: string | null;
  readonly person: string | undefined;
}

/** The rows a statement answers in a scope: node-postgres carries them under `rows`. */
const rowsOf = <R>(result: unknown): R[] => (result as { rows: R[] }).rows;

/** The end of tomorrow, by its day in UTC. */
function endOfTomorrow(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 2));
}

/**
 * What this organisation is to be told of this morning, and whether a hold is
 * on, for everybody or for it: then nothing is copied, and nobody is told.
 */
export async function gracePeriodsToSay(
  db: PgDatabase,
  tenantId: string,
  now: Date,
): Promise<{ readonly toSay: readonly GraceToSay[]; readonly held: boolean }> {
  const toSay = await whatToSay(db, tenantId, now);
  return { toSay, held: (await readOpenPause(db)) !== null || (await readOrganisationHold(db, tenantId)) !== null };
}

async function whatToSay(db: PgDatabase, tenantId: string, now: Date): Promise<GraceToSay[]> {
  const migrations = rowsOf<{ id: string; name: string | null }>(
    await db.execute(sql`
      SELECT DISTINCT m.id, m.name
        FROM cutover_state c
        JOIN mailbox_mapping m ON m.id = c.mapping_id AND m.tenant_id = c.tenant_id
       WHERE c.tenant_id = ${tenantId} AND c.copies_through_grace AND m.grant_withdrawn_at IS NULL
       ORDER BY m.name, m.id`),
  );
  const toSay: GraceToSay[] = [];
  for (const { id, name } of migrations) {
    const { stops, partly } = await readCopyingStopsBefore(db, tenantId, id, { now, before: endOfTomorrow(now) });
    if (stops.length === 0) continue;
    const lastSaid = new Map(
      rowsOf<{ domain: string; at: Date | string }>(
        await db.execute(sql`
          SELECT detail ->> 'domain' AS domain, max(at) AS at FROM audit_log
           WHERE tenant_id = ${tenantId} AND action = ${GRACE_END_SAID} AND detail ->> 'mappingId' = ${id}
           GROUP BY 1`),
      ).map((r) => [r.domain, new Date(r.at).getTime()]),
    );
    const news = stops.filter((s) => (lastSaid.get(s.domain) ?? 0) < s.since.getTime());
    if (news.length === 0) continue;
    const whose = await readPersonOfMigration(db, tenantId, id);
    toSay.push({ mappingId: id, name, person: whose?.displayName, stops: news, partly: partly || news.length < stops.length });
  }
  return toSay;
}

/** The mail about one migration, in the organisation's language. */
export function graceMail(one: GraceToSay, now: Date, locale: NotificationLocale): NotificationMessage {
  return renderEvent(eventOf(one, now, locale), locale);
}

function eventOf(one: GraceToSay, now: Date, locale: NotificationLocale): NotificationEvent {
  const first = Math.min(...one.stops.map((s) => s.until.getTime()));
  const today = new Date(first).toISOString().slice(0, 10) === now.toISOString().slice(0, 10);
  const app = whereTheAppIs();
  return {
    kind: 'grace_ends_soon',
    mapping: { id: one.mappingId, name: one.name },
    ...(one.person === undefined ? {} : { person: one.person }),
    when: today ? 'today' : 'tomorrow',
    ...(one.partly ? { partly: true } : {}),
    ends: one.stops.map((s) => ({ domain: s.domain, at: momentInWords(s.until, locale) })),
    ...(app === undefined ? {} : { url: `${app}/mappings/${one.mappingId}/finish` }),
  };
}

/** That this one was told of, on the organisation's own audit log: each data type, and until when it copies. */
export async function recordGraceSaid(db: PgDatabase, tenantId: string, one: GraceToSay): Promise<void> {
  const ledger = new PgLedger(db);
  for (const { domain, until } of one.stops) {
    await ledger.recordAuditEvent(tenantId as TenantId, {
      actor: SAID_BY,
      action: GRACE_END_SAID,
      entity: 'mapping',
      detail: { mappingId: one.mappingId, domain, until: until.toISOString() },
    });
  }
}
