// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHICH OTHER MIGRATIONS BRING ANOTHER OLD ACCOUNT TO THE SAME NEW ONE, by the accounts in the database (0092 T24).
 *
 * The press that removes a copy asks it (`PgLedger.copiesOfOtherMigrations`), and so does the check before the switch (T41). An
 * appliance has its accounts in the operator's files and says it itself (`OthersInto`).
 *
 * Another migration of the same old account is none of them, for what is gone there is gone for both. Starting over asks for it as well
 * (`sameOldAccountToo`, workplan 0190): it removes what the old account still has, and that migration can have found our copy and count on it.
 */

import { and, eq, ne, or, sql, type AnyColumn } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { MappingId, TenantId } from '@openmig/shared';
import type { OthersInto } from './a-copy-of-two-migrations.ts';
import type { PgDatabase } from './db-types.ts';
import * as schemaPg from './schema-pg.ts';

export async function othersIntoTheSameAccount(db: PgDatabase, tenantId: TenantId, mappingId: MappingId, sameOldAccountToo = false): Promise<ReturnType<OthersInto>> {
  // One account is one mailbox, or two of one address where somebody connected it twice. An old one can have
  // the address of another at another provider, so there the kind has to be the same as well. And one whose
  // address nobody wrote down has none (an empty one counted as one, until 2027-01-01): two of those are two.
  const written = (address: AnyColumn) => sql`nullif(lower(trim(${address})), '')`;
  const [one, other] = [alias(schemaPg.mailboxMapping, 'one'), alias(schemaPg.mailboxMapping, 'other')];
  const [to, otherTo] = [alias(schemaPg.mailbox, 'to_account'), alias(schemaPg.mailbox, 'other_to_account')];
  const [from, otherFrom] = [alias(schemaPg.mailbox, 'from_account'), alias(schemaPg.mailbox, 'other_from_account')];
  const [at, otherAt] = [alias(schemaPg.connection, 'at_provider'), alias(schemaPg.connection, 'other_at_provider')];
  const found = await db
    .select({ id: other.id, intoFolder: other.targetFolderPrefix, mine: one.targetFolderPrefix })
    .from(one)
    .innerJoin(other, and(eq(other.tenantId, one.tenantId), ne(other.id, one.id)))
    .innerJoin(to, eq(to.id, one.targetMailboxId))
    .innerJoin(otherTo, eq(otherTo.id, other.targetMailboxId))
    .innerJoin(from, eq(from.id, one.sourceMailboxId))
    .innerJoin(otherFrom, eq(otherFrom.id, other.sourceMailboxId))
    .innerJoin(at, eq(at.id, from.connectionId))
    .innerJoin(otherAt, eq(otherAt.id, otherFrom.connectionId))
    .where(
      and(
        eq(one.tenantId, tenantId),
        eq(one.id, mappingId),
        or(eq(otherTo.id, to.id), sql`lower(${otherTo.primaryAddress}) = lower(${to.primaryAddress})`),
        sameOldAccountToo ? undefined : sql`(${otherFrom.id} = ${from.id} OR (${written(otherFrom.primaryAddress)} = ${written(from.primaryAddress)} AND ${otherAt.kind} = ${at.kind})) IS NOT TRUE`,
      ),
    );
  const others = found.map(({ id, intoFolder }) => ({ id, intoFolder: intoFolder ?? undefined }));
  return { mine: { id: mappingId, intoFolder: found[0]?.mine ?? undefined }, others };
}
