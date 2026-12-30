// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOM A MAIL ABOUT AN ORGANISATION'S MIGRATIONS IS FOR, AND ITS LANGUAGE.
 *
 * The organisation's active owners and admins, who run its migrations, in the
 * language its notification settings name (the Team page's *Language*). One
 * reader for the jobs' mails and the API's. The jobs had it three times, and
 * the mail about a finished migration goes out from a request (workplan 0189
 * T22).
 *
 * In the organisation's own scope (`withTenant`), so row security holds both
 * reads to it. Somebody invited who has not signed in yet, or removed, is not
 * active. `to` is empty where nobody is, which is the caller's to say in its
 * log.
 */

import { sql } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger/db';
import { readTenantNotificationPrefs, type NotificationLocale } from '@openmig/shared';

/** The addresses a mail goes to, and the language it is written in. */
export interface WhomToTell {
  readonly to: readonly string[];
  readonly locale: NotificationLocale;
}

/** The rows a statement answers in a scope: node-postgres carries them under `rows`. */
const rowsOf = <R>(result: unknown): R[] => (result as { rows: R[] }).rows;

export async function whomToTell(db: PgDatabase, tenantId: string): Promise<WhomToTell> {
  const to = rowsOf<{ email: string }>(
    await db.execute(
      sql`SELECT email FROM tenant_member
           WHERE tenant_id = ${tenantId} AND status = 'active' AND role IN ('owner', 'admin')`,
    ),
  ).map((r) => r.email);
  const [organisation] = rowsOf<{ settings: unknown }>(
    await db.execute(sql`SELECT settings FROM tenant WHERE id = ${tenantId}`),
  );
  return { to, locale: readTenantNotificationPrefs(organisation?.settings).locale };
}
