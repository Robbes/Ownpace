// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE LANGUAGE A NEW ORGANISATION'S MAILS ARE IN (2026-12-23).
 *
 * An organisation's mails go out in its own language, the Team page's
 * *Language* (`settings.notifications.locale`), and one that never chose reads
 * as English (`readTenantNotificationPrefs`). Every organisation began without
 * a choice, so somebody who asked for access in Dutch, and was let in with a
 * Dutch mail, then got an English mail when their first copy was done, and the
 * people they invited got an English invitation.
 *
 * So the two doors that create an organisation write the language its first
 * person used there: a request granted from the queue, the request's; a
 * recommendation's code, the door's, which the yes mail is in too. The
 * language alone: how often the summary comes stays the default until somebody
 * chooses. What knows no language (the demo seed) writes nothing, which is
 * English.
 *
 * Organisations from before that day: one statement in
 * docs/operator-runbook.md, *The language of an organisation from before
 * 2026-12-23*.
 */

import { eq, sql } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger/db';
import { tenant } from '@openmig/ledger/schema-pg';
import type { NotificationLocale } from '@openmig/shared';

/** The settings a new organisation begins with. */
export function settingsInLanguage(locale: NotificationLocale): { notifications: { locale: NotificationLocale } } {
  return { notifications: { locale } };
}

/**
 * The same for the organisation managed migration 0066's function has just
 * made, in the transaction it was made in: the function writes `{}`.
 *
 * A row of `tenant` is changed only by a session scoped to it, and a code's
 * session is scoped to none, so what is left of the transaction is scoped to
 * the new one.
 */
export async function beginInLanguage(db: PgDatabase, tenantId: string, locale: NotificationLocale): Promise<void> {
  await db.execute(sql`SELECT set_config('app.current_tenant', ${tenantId}, true)`);
  const written = await db
    .update(tenant)
    .set({ settings: settingsInLanguage(locale) })
    .where(eq(tenant.id, tenantId))
    .returning({ id: tenant.id });
  // It was made a moment ago in this transaction, so this cannot happen; if it
  // ever does, nobody is let in half.
  if (written.length !== 1) throw new Error(`organisation ${tenantId}: its mail language could not be written`);
}
