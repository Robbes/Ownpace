// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO INVITED LEAVES WITH ITS MEMBER (workplan 0189 T18, small finding i;
 * managed migration 0081).
 *
 * An open invitation says who invited: the address that member signs in
 * with, and the name they gave, as a copy on the invitation's own row. The
 * copy is there for one reader, the invited person, and for as long as the
 * invitation is open.
 *
 * A member who is removed from the organisation is no longer somebody an
 * invitation should name: the page would put a person's name and address in
 * front of a stranger after that person had left. So their name leaves the
 * open invitations they made, in the transaction that removes them. The
 * invitations stand, since the organisation invited, and name nobody; the
 * next *Send again* names whoever sends it.
 *
 * By the address, as the rest of the system decides two addresses are one
 * person (`lower(btrim(...))`, managed 0059): the copy is the address the
 * member signed in with when they invited, and their row holds the same one.
 *
 * ONE STATEMENT FOR EVERY DOOR, as the links a removed member made have
 * (`links-a-removed-member-made.ts`). The Team page's *Remove* runs it
 * through its own transaction (`forgetWhoInvited`); `operator.sh leave` sends
 * the same text over the owner's connection (`WHO_INVITED_FORGOTTEN`,
 * `scripts/operator.ts`).
 */

import { sql } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger/db';

/** The statement: `$1` the organisation, `$2` the address of the member who was removed. */
export const WHO_INVITED_FORGOTTEN = `UPDATE tenant_member
        SET invited_by_email = NULL, invited_by_name = NULL
      WHERE tenant_id = $1::uuid
        AND status = 'invited'
        AND lower(btrim(invited_by_email)) = lower(btrim($2::text))`;

/**
 * Take a removed member's name off the open invitations they made in this
 * organisation, in the caller's transaction, whose scope is that organisation.
 */
export async function forgetWhoInvited(
  db: PgDatabase,
  input: { readonly tenantId: string; readonly email: string },
): Promise<void> {
  const values: readonly unknown[] = [input.tenantId, input.email];
  // Odd places hold a number: `a $1 b $2 c` splits to a, 1, b, 2, c.
  await db.execute(
    sql.join(
      WHO_INVITED_FORGOTTEN.split(/\$(\d+)/).map((part, place) =>
        place % 2 === 1 ? sql`${values[Number(part) - 1]}` : sql.raw(part),
      ),
    ),
  );
}
