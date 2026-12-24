// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ORGANISATION OF ONE'S OWN THAT HOLDS NOTHING GIVES WAY (the owner,
 * 2026-12-24; workplan 0006 §AH, question 11).
 *
 * An account has one organisation (`one-organisation.ts`). Somebody we let in
 * has one of their own from their first sign-in, made for them, with nobody
 * else in it. When their family then invited them, *Join* refused: they were in
 * one already, and only an operator could end it, by hand
 * (docs/operator-runbook.md, *Somebody in two organisations*). Asked whether
 * the empty one gives way, the owner said: *"let their empty organisation give
 * way"*.
 *
 * So *Join* first takes somebody out of their own organisation, when all of
 * this is so:
 *
 *  - it is the only one they are in, their membership of it is active, and
 *    they are an owner of it;
 *  - it is open (`active`): not suspended, closed or being erased;
 *  - nobody else is in it, and nobody is invited to it;
 *  - it holds nothing somebody made or is owed: no account (and so no
 *    migration, which needs one), no person, no invoice, no billing details or
 *    payment method, and no recommendation given from it.
 *
 * In any other case the answer is what it was: `already_in_an_organisation`,
 * with nothing written.
 *
 * NOTHING IS ERASED. The membership ends as *Remove* on the Team page ends
 * one: the row is deleted, and `member.removed` records whom, with this door
 * as its `via`. The organisation stays as it is, with nobody in it. The
 * operator's housekeeping lists such a one with what it holds
 * (`empty-tenant`, `scripts/operator-housekeeping.ts`), and removes it when
 * told to. So a question asked wrongly here costs a row somebody can be put
 * back on, and never anybody's data.
 *
 * SAID BEFORE THE PRESS. `GET /api/me` marks an invitation `leavesOwn` when
 * joining it would do this (`pendingInvitations`, `middleware/auth.ts`), and
 * the invitation's page says so above its buttons.
 *
 * IN THE TRANSACTION THAT ACCEPTS, as the subject. What an organisation holds
 * is read through its own row security, so its scope is set for these
 * statements and taken away again (`inItsScope`). That is the scope every
 * request of an owner runs in, for the one organisation this subject is an
 * owner of: it is read from their own membership, which they may see
 * (`own_membership_select`, managed 0003), never from the request. If the
 * invitation turns out to be gone once they have left, the caller throws, and
 * the leaving is rolled back with everything else.
 */

import { and, eq, inArray, sql } from 'drizzle-orm';
import { PgLedger, type PgDatabase } from '@openmig/ledger';
import { tenantMember } from '@openmig/managed/schema-managed';
import type { TenantId } from '@openmig/shared';

/**
 * The audit action, as the Team page's *Remove* and `operator.sh leave` spell
 * it (`MEMBER_REMOVED_ACTION`, `MEMBERSHIP_REMOVED_ACTION`): the strays duty
 * and the purge's statement read this one spelling.
 * `a-member-removed-is-recorded.unit.test.ts` holds the three to it.
 */
export const MEMBER_LEFT_OWN_ACTION = 'member.removed';

/** The door, as the record's `via` names it. */
export const VIA_JOINING_ANOTHER = 'Join, on an invitation to another organisation';

/** The one organisation an account is in, where it would give way. */
export interface OwnEmptyOrganisation {
  readonly tenantId: string;
  readonly memberId: string;
  readonly role: string;
}

/**
 * What stands between this account and an invitation:
 *  - `none`: it is in no organisation;
 *  - `givesWay`: it is in one of its own that holds nothing (`own`);
 *  - `stands`: it is in one that does not give way.
 */
export type OwnOrganisation =
  | { readonly state: 'none' }
  | { readonly state: 'givesWay'; readonly own: OwnEmptyOrganisation }
  | { readonly state: 'stands' };

/** What the organisation is asked, in its own scope: its state, and a count of each thing that makes it stand. */
interface Held {
  readonly status: string | null;
  readonly others: number;
  readonly accounts: number;
  readonly people: number;
  readonly invoices: number;
  readonly buyers: number;
  readonly payments: number;
  readonly gifts: number;
}

/** Run `ask` with one organisation's rows in sight, and none afterwards. */
async function inItsScope<T>(db: PgDatabase, tenantId: string, ask: () => Promise<T>): Promise<T> {
  await db.execute(sql`SELECT set_config('app.current_tenant', ${tenantId}, true)`);
  try {
    return await ask();
  } finally {
    // The empty text, which every policy reads as no organisation (managed 0004).
    await db.execute(sql`SELECT set_config('app.current_tenant', '', true)`);
  }
}

async function whatItHolds(db: PgDatabase, tenantId: string, memberId: string): Promise<Held> {
  const answer = (await db.execute(sql`
    SELECT (SELECT status FROM tenant WHERE id = ${tenantId}::uuid) AS status,
           (SELECT count(*) FROM tenant_member
             WHERE tenant_id = ${tenantId}::uuid AND id <> ${memberId}::uuid
               AND status IN ('active', 'suspended', 'invited'))::int AS others,
           (SELECT count(*) FROM connection WHERE tenant_id = ${tenantId}::uuid)::int AS accounts,
           (SELECT count(*) FROM person WHERE tenant_id = ${tenantId}::uuid)::int AS people,
           (SELECT count(*) FROM invoice WHERE tenant_id = ${tenantId}::uuid)::int AS invoices,
           (SELECT count(*) FROM billing_party WHERE tenant_id = ${tenantId}::uuid)::int AS buyers,
           (SELECT count(*) FROM payment_method WHERE tenant_id = ${tenantId}::uuid)::int AS payments,
           (SELECT count(*) FROM gift WHERE tenant_id = ${tenantId}::uuid)::int AS gifts
  `)) as unknown as { rows: Held[] };
  const held = answer.rows[0];
  if (!held) throw new Error('the question what an organisation holds had no answer');
  return held;
}

/** Whether it holds nothing and nobody else, and is open. */
function holdsNothing(held: Held): boolean {
  const { status, ...counts } = held;
  return status === 'active' && Object.values(counts).every((n) => n === 0);
}

/**
 * Where this account stands, read and nothing else. The caller holds the
 * account's lock when it is about to act on the answer (`inAnOrganisationAlready`).
 */
export async function ownOrganisation(db: PgDatabase, userId: string): Promise<OwnOrganisation> {
  const mine = await db
    .select({ id: tenantMember.id, tenantId: tenantMember.tenantId, role: tenantMember.role, status: tenantMember.status })
    .from(tenantMember)
    .where(and(eq(tenantMember.userId, userId), inArray(tenantMember.status, ['active', 'suspended'])));
  if (mine.length === 0) return { state: 'none' };
  const [only] = mine;
  if (mine.length !== 1 || !only || only.status !== 'active' || only.role !== 'owner') return { state: 'stands' };
  const held = await inItsScope(db, only.tenantId, () => whatItHolds(db, only.tenantId, only.id));
  return holdsNothing(held)
    ? { state: 'givesWay', own: { tenantId: only.tenantId, memberId: only.id, role: only.role } }
    : { state: 'stands' };
}

/**
 * Take the account out of its own organisation, and record it. For an answer
 * `ownOrganisation` gave in this same transaction. False when the row was not
 * there to delete any more, with nothing written.
 */
export async function leaveOwnOrganisation(db: PgDatabase, userId: string, own: OwnEmptyOrganisation): Promise<boolean> {
  return inItsScope(db, own.tenantId, async () => {
    const [gone] = await db
      .delete(tenantMember)
      .where(
        and(
          eq(tenantMember.id, own.memberId),
          eq(tenantMember.tenantId, own.tenantId),
          // Their own row and no other, whatever the caller hands in.
          eq(tenantMember.userId, userId),
        ),
      )
      .returning({ id: tenantMember.id, userId: tenantMember.userId, role: tenantMember.role, status: tenantMember.status });
    if (!gone) return false;
    // The subject and no address, as every removal is recorded (0137 T4).
    await new PgLedger(db).recordAuditEvent(own.tenantId as TenantId, {
      actor: userId,
      action: MEMBER_LEFT_OWN_ACTION,
      entity: 'member',
      detail: { memberId: gone.id, userId: gone.userId, role: gone.role, status: gone.status, via: VIA_JOINING_ANOTHER },
    });
    return true;
  });
}
