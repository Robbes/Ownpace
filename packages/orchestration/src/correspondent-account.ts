// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ACCOUNT A LIST OF WHO WRITES CAN BE MADE FROM (workplan 0188 §12;
 * ADR-0056's amendment log).
 *
 * The owner, on first using the list (2026-12-26): *"I want to use this new
 * features after a mailbox was added as an account. So, even before it was
 * added within a migration."* An account is one `connection` row, and on
 * managed it is one mailbox (`routes/migrations`, *one mailbox per
 * connection*). This reads what the rule `accountListMayBe`
 * (`@openmig/shared`) decides on, for the doors and for the scan's job, so
 * that they cannot come to differ on which account a list may hang on.
 *
 * WHAT AN ACCOUNT ALONE DOES NOT SAY is whose it is: that is the member's own
 * word, given with the yes (`accountListIsYours`), and no fact read here.
 *
 * IN A MIGRATION OF MAIL, AN ACCOUNT HAS NO LIST OF ITS OWN. Its list is that
 * migration's then, by that migration's rules (whose mailbox, how long), and
 * a list made from the account before moves into it
 * (`moveAccountListIntoMigration`, `@openmig/ledger`). So `mailMigrations`
 * is read here, and `accountOfMigration` the other way.
 *
 * Whether the organisation is a test organisation is the managed package's
 * to say (`testMarkerOfOrganisation`), and is handed in: this package does
 * not read it. The addresses are found as a pass finds them
 * (`accountAddressesOf`): no credential is read.
 */

import { sql } from 'drizzle-orm';
import { isAddress, isProviderAccountKind, providerAccountDomains, type CorrespondentAccountFacts } from '@openmig/shared';
import type { PgDatabase } from '@openmig/ledger';
import { accountAddressesOf } from './address-changes-for-pass.ts';

type Row = Record<string, unknown>;
const rowsOf = (result: unknown): Row[] => ((result as { rows?: Row[] }).rows ?? []) as Row[];

const record = (value: unknown): Record<string, unknown> | undefined => {
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : undefined;
};

/**
 * DOES AN ACCOUNT OF THIS SHAPE CARRY MAIL, ON THIS DEPLOYMENT? Asked of the
 * account's own type (`config.type`, which is what the mail builder reads),
 * and answered by the very cases `buildSourceConnectorFromCredentials` builds
 * a mail source for, so that a list is never offered for an account the
 * builder would then refuse:
 *
 *  - the mail protocols and single-purpose kinds: `imap-oauth2` (an IMAP
 *    mailbox, by password or by a sign-in), `graph-mail`, `gmail`;
 *  - a provider's account whose faces include mail on this deployment
 *    (`providerAccountDomains`): Microsoft's over Graph, Apple's and the like
 *    over IMAP, and the Google account only where this deployment's
 *    application was given the restricted scopes. By default it carries
 *    calendars, contacts and tasks, and no mail.
 *
 * Any other shape carries none: a drive, a calendar, an export archive.
 */
export function accountCarriesMail(type: string, env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  if (isProviderAccountKind(type)) return providerAccountDomains(type, env).includes('email');
  return type === 'imap-oauth2' || type === 'graph-mail' || type === 'gmail';
}

/** What is selected of an account's row, and of the migrations of mail that read it. */
const ACCOUNT = sql`
  c.id, c.role, c.kind, c.display_name, c.config, c.status, (c.secret_ref IS NOT NULL) AS has_secret,
  (SELECT mb.primary_address FROM mailbox mb
    WHERE mb.connection_id = c.id AND mb.tenant_id = c.tenant_id
    ORDER BY mb.created_at, mb.id LIMIT 1) AS primary_address,
  COALESCE((
    SELECT array_agg(mm.id ORDER BY mm.created_at, mm.id)
      FROM mailbox_mapping mm
      JOIN mailbox mb ON mb.id = mm.source_mailbox_id AND mb.tenant_id = mm.tenant_id
     WHERE mm.tenant_id = c.tenant_id AND mb.connection_id = c.id
       AND EXISTS (
         SELECT 1 FROM scope_selection s
          WHERE s.tenant_id = mm.tenant_id AND s.mapping_id = mm.id AND s.domain = 'email' AND s.included)
  ), ARRAY[]::uuid[]) AS mail_migrations`;

function factsOf(row: Row, about: { readonly testOrganisation: boolean }): CorrespondentAccountFacts {
  const config = record(row.config);
  const own = new Set(accountAddressesOf(config, undefined));
  const named = typeof row.primary_address === 'string' && isAddress(row.primary_address) ? row.primary_address : undefined;
  const ownKeys = [...own].sort();
  const migrations = Array.isArray(row.mail_migrations)
    ? row.mail_migrations.map(String)
    : typeof row.mail_migrations === 'string'
      ? row.mail_migrations.replace(/^\{|\}$/g, '').split(',').filter((id) => id !== '')
      : [];
  const kind = String(row.kind);
  // The builder's own key: the type the account's settings carry, or its kind where they carry none.
  const type = typeof config?.type === 'string' && config.type !== '' ? config.type : kind;
  return {
    accountId: String(row.id),
    shown: named ?? ownKeys[0] ?? (typeof row.display_name === 'string' && row.display_name !== '' ? row.display_name : String(row.id)),
    ownKeys,
    sourceKind: kind,
    isSource: row.role === 'source',
    carriesMail: accountCarriesMail(type),
    // An account saved for a person to connect, or one whose last sign-in
    // was refused, is not `connected`; and one with no record holds nothing.
    holdsItsSignIn: row.status === 'connected' && row.has_secret === true,
    testOrganisation: about.testOrganisation,
    mailMigrations: migrations,
  };
}

/**
 * One account, or null when the organisation has none of that id. Takes a
 * handle inside `withTenant`, and filters by the tenant itself as well.
 */
export async function readCorrespondentAccount(
  db: PgDatabase,
  tenantId: string,
  accountId: string,
  about: { readonly testOrganisation: boolean },
): Promise<CorrespondentAccountFacts | null> {
  const [row] = rowsOf(
    await db.execute(sql`
      SELECT ${ACCOUNT} FROM connection c
       WHERE c.tenant_id = ${tenantId}::uuid AND c.id = ${accountId}::uuid`),
  );
  return row === undefined ? null : factsOf(row, about);
}

/** Every account of an organisation mail is copied FROM, oldest first: what the first door reads its offers from. */
export async function readSourceAccounts(
  db: PgDatabase,
  tenantId: string,
  about: { readonly testOrganisation: boolean },
): Promise<CorrespondentAccountFacts[]> {
  return rowsOf(
    await db.execute(sql`
      SELECT ${ACCOUNT} FROM connection c
       WHERE c.tenant_id = ${tenantId}::uuid AND c.role = 'source'
       ORDER BY c.created_at, c.id`),
  ).map((row) => factsOf(row, about));
}

/**
 * The account a migration reads its mail from, or null where its source
 * mailbox names none (a legacy row). The way from a migration to the list its
 * person may have made from the account before.
 */
export async function accountOfMigration(db: PgDatabase, tenantId: string, mappingId: string): Promise<string | null> {
  const [row] = rowsOf(
    await db.execute(sql`
      SELECT mb.connection_id
        FROM mailbox_mapping mm
        JOIN mailbox mb ON mb.id = mm.source_mailbox_id AND mb.tenant_id = mm.tenant_id
       WHERE mm.tenant_id = ${tenantId}::uuid AND mm.id = ${mappingId}::uuid`),
  );
  const account = row?.connection_id;
  return typeof account === 'string' && account !== '' ? account : null;
}
