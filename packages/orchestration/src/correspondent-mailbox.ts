// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE MAILBOX A LIST OF WHO WRITES IS FOR, FROM A MIGRATION'S ROWS (workplan
 * 0188 T4, T5; ADR-0056).
 *
 * The managed edition's reading of `CorrespondentMailboxFacts`
 * (`@openmig/shared`): which mailbox a migration reads, by which addresses
 * the account goes, whether its first copy of mail is in, and when its mail
 * migration finished (the day a list's 90 days are counted from). The doors and
 * the scan's job both ask it, so they cannot come to differ on whose mail is
 * skipped or on whether a scan may start. The appliance says the same facts
 * from its own configuration.
 *
 * The addresses are found as a pass finds them (`accountAddressesOf`): every
 * value of the source connection's settings that is an address, under a key
 * that names no secret, and the mailbox's own address where its row has one.
 * No credential is read for it.
 */

import { and, eq } from 'drizzle-orm';
import { addressKey, isAddress, type CorrespondentMailboxFacts } from '@openmig/shared';
import {
  connection as connectionTable,
  mailbox as mailboxTable,
  mailboxMapping,
  readFirstCopyFacts,
  readMailMigrationEnd,
  type PgDatabase,
} from '@openmig/ledger';
import { accountAddressesOf } from './address-changes-for-pass.ts';

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

/**
 * One migration's mailbox, or null when the organisation has no such
 * migration. Takes a handle inside `withTenant`, and filters by the tenant
 * itself as well.
 */
export async function readCorrespondentMailbox(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
): Promise<CorrespondentMailboxFacts | null> {
  const [row] = await db
    .select({
      name: mailboxMapping.name,
      override: mailboxMapping.sourceConfigOverride,
      primaryAddress: mailboxTable.primaryAddress,
      externalId: mailboxTable.externalId,
      kind: connectionTable.kind,
      config: connectionTable.config,
    })
    .from(mailboxMapping)
    .leftJoin(mailboxTable, and(eq(mailboxTable.id, mailboxMapping.sourceMailboxId), eq(mailboxTable.tenantId, tenantId)))
    .leftJoin(connectionTable, and(eq(connectionTable.id, mailboxTable.connectionId), eq(connectionTable.tenantId, tenantId)))
    .where(and(eq(mailboxMapping.tenantId, tenantId), eq(mailboxMapping.id, mappingId)));
  if (row === undefined) return null;

  const own = new Set(accountAddressesOf(record(row.config), record(row.override)));
  const named = [row.primaryAddress, row.externalId].filter(
    (value): value is string => typeof value === 'string' && isAddress(value),
  );
  for (const address of named) own.add(addressKey(address));
  const ownKeys = [...own].sort();

  const facts = await readFirstCopyFacts(db, tenantId, mappingId);
  const mail = facts.dataTypes.find((type) => type.domain === 'email');
  return {
    mappingId,
    shown: named[0] ?? ownKeys[0] ?? row.name ?? mappingId,
    ownKeys,
    sourceKind: row.kind ?? 'unknown',
    copiesMail: mail !== undefined,
    firstCopyOfMailIn: mail?.completed === true,
    mailMigrationEndedAt: await readMailMigrationEnd(db, tenantId, mappingId),
  };
}
