// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SIGN-IN REPLACED WHILE A PASS WAS COPYING WITH THE ONE BEFORE IT
 * (2026-12-30; workplans 0094 T5 and 0176 T4).
 *
 * A data type's pass reads the two accounts' sign-ins once, when it is built,
 * and a pass of a large first copy runs for most of an hour. Whoever replaces
 * a password does it in the safe order: the new one is stored here first, and
 * then the old one is taken back at the provider. So the pass that was running
 * is refused, on a password nobody uses any more.
 *
 * That was said as a sign-in that ended: on Accounts, of an account reconnected
 * a minute before; by mail, to the organisation's owners and admins; and on a
 * relative's own link, which asked again for what they had just typed. It stood
 * until a later pass got through.
 *
 * So a data type that is refused on its sign-in asks whether what is stored is
 * still what it began with. If it is not, it has its turn again, once, in the
 * same pass, and is built from what is stored now. Refused again, it is said,
 * as it always was.
 *
 * ## What is compared, and why nothing is opened for it
 *
 * The stored records as they are stored, encrypted. Each store of one is
 * encrypted under a new nonce, so any store at all makes them differ. That
 * includes one of the pass's own: Microsoft and Cirrux answer a refresh with a
 * new token, and it is written back (ADR-0052). Then a sign-in that really
 * ended costs one more try, which is refused at its first question, and it is
 * said in the same pass all the same. To tell the two apart would take opening
 * both records here, and knowing how each provider renews a grant.
 *
 * A grant that was TAKEN BACK while the pass ran is a change too. The turn
 * then begins with the read every turn begins with (`passStepBefore`), which
 * stops the pass and says who did that.
 *
 * This module has no side effects at import, for the reason `stopping-a-pass.ts`
 * gives.
 */

import { and, eq } from 'drizzle-orm';
import type { Pool } from 'pg';
import type { FailureSide, MappingId, TenantId } from '@openmig/shared';
import { withTenant, type LedgerDriver } from '@openmig/ledger';
import { connection, mailbox, mailboxMapping } from '@openmig/ledger/schema-pg';

/** What is stored of each side's sign-in, as it is stored. To be compared, and never opened, kept or logged. */
export type StoredSignIns = Readonly<Record<FailureSide, string>>;

/**
 * What is stored of the two sign-ins this migration copies with. The old
 * account's is in two places: with the account, and with the migration, where
 * a person's own link stores it (`sourceCredentialsFor` lays the second over
 * the first). An account that cannot be found reads as nothing stored.
 */
export async function storedSignIns(
  pool: Pool | LedgerDriver,
  tenantId: TenantId,
  mappingId: MappingId,
): Promise<StoredSignIns> {
  return withTenant(pool, tenantId, async (db) => {
    const [migration] = await db
      .select({
        from: mailboxMapping.sourceMailboxId,
        to: mailboxMapping.targetMailboxId,
        throughALink: mailboxMapping.sourceSecretRef,
      })
      .from(mailboxMapping)
      .where(and(eq(mailboxMapping.tenantId, tenantId), eq(mailboxMapping.id, mappingId)));
    const withTheAccount = async (mailboxId: string | null | undefined): Promise<string> => {
      if (!mailboxId) return '';
      const [account] = await db
        .select({ stored: connection.secretRef })
        .from(connection)
        .innerJoin(mailbox, eq(mailbox.connectionId, connection.id))
        .where(and(eq(mailbox.id, mailboxId), eq(connection.tenantId, tenantId)));
      return account?.stored ?? '';
    };
    return {
      source: `${await withTheAccount(migration?.from)} ${migration?.throughALink ?? ''}`,
      target: await withTheAccount(migration?.to),
    };
  });
}

/**
 * Was the sign-in this data type was refused on replaced since it began? On
 * the side it was refused at, or on either where the pass could not tell.
 */
export function signInWasReplaced(
  before: StoredSignIns,
  now: StoredSignIns,
  side: FailureSide | undefined,
): boolean {
  if (side !== undefined) return before[side] !== now[side];
  return before.source !== now.source || before.target !== now.target;
}

/**
 * Each data type, in order, and right after its turn once more when that turn
 * put it in `again`. Never a third time: `again` keeps it.
 */
export function* turnsOf<T>(all: ReadonlyArray<T>, again: ReadonlySet<T>): Generator<T, void, undefined> {
  for (const one of all) {
    yield one;
    if (again.has(one)) yield one;
  }
}
