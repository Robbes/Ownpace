// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE OPERATOR HOLDS ONE ORGANISATION, OR LIFTS ITS HOLD (workplan 0143 T2d).
 *
 * `POST /api/support/tenants/{tenantId}/hold` with `{ message? }` stops that
 * organisation's migrations while every other goes on, and `DELETE` on the
 * same path lets them go on again. What a hold stops, and what it leaves alone,
 * is said where it is stored (`organisation-hold.ts` in `@openmig/managed`).
 *
 * Both doors ask in one transaction, in the organisation's own context, on the
 * model of its test marker's two (`test-organisation.ts`):
 *
 * 1. **Is the subject an appointed operator?** `actingAsAppointedOperator`,
 *    which from then on acts as that operator (`app.current_user`): managed
 *    0075's policies let nobody else begin or end a hold, and nobody in
 *    another's name. Anybody else gets `NotAnAppointedOperator`, and the route
 *    answers the 404 it gives for an organisation that does not exist.
 * 2. **Is it open?** Asked of a hold's beginning alone, held until it commits
 *    (`statusHeldUntilCommit`): a closed organisation copies nothing, so there
 *    is nothing to hold. A lift is allowed whatever its status, because a hold
 *    outlives a close, and an organisation reopened while it is held is held
 *    still.
 * 3. **Is it held already?** One hold at most, and the sentence of the one that
 *    is open stands: the second is refused and told since when, rather than
 *    dropped without a word. The same for a lift with nothing to lift.
 * 4. The write, and **an audit row** in the same transaction, `tenant.held` or
 *    `tenant.hold_lifted`, under the operator with `via: operator`. The
 *    sentence stays on the hold's own row, where the members read it.
 */

import type { Pool } from 'pg';
import { OPEN_ORGANISATION_STATUS, PgLedger, withTenant, type LedgerDriver } from '@openmig/ledger';
import {
  ORGANISATION_HELD_ACTION,
  ORGANISATION_HOLD_LIFTED_ACTION,
  holdOrganisation,
  liftOrganisationHold,
  readOrganisationHold,
  type OrganisationHold,
} from '@openmig/managed';
import type { TenantId } from '@openmig/shared';
import { NotAnAppointedOperator, actingAsAppointedOperator } from './close-account.ts';
import { statusHeldUntilCommit, type NotOpen } from './test-organisation.ts';

/** A hold, as the operator asked for it on the support page. */
export interface HoldCommand {
  readonly tenantId: string;
  /** The operator's subject. */
  readonly by: string;
  /** What the organisation's members read, as the operator typed it, or nothing. */
  readonly message?: string;
}

/** What asking for a hold did: the one it began; the one that was open already; or nothing, for an organisation that is not open. */
export type HoldOutcome = NotOpen | { readonly held: OrganisationHold } | { readonly alreadyHeld: OrganisationHold };

/**
 * A hold as every door here answers it, or that there is none: the platform
 * hold's own shape (`GET /api/platform-pause`). `held: false` is an answer and
 * not a 404, so that "we asked, and no" and "we could not ask" never look the
 * same to the screen. The operator's sentence as they typed it, and absent when
 * they typed none: the screen then says its own, in the reader's language.
 */
export type HoldAnswer =
  | { readonly held: false }
  | { readonly held: true; readonly since: string; readonly message?: string };

export function holdAnswer(hold: OrganisationHold | null): HoldAnswer {
  if (hold === null) return { held: false };
  return { held: true, since: hold.startedAt, ...(hold.message !== undefined ? { message: hold.message } : {}) };
}

/** Hold the organisation, as the operator asked. */
export async function holdAsOperator(source: Pool | LedgerDriver, command: HoldCommand): Promise<HoldOutcome> {
  const { tenantId, by, message } = command;
  return withTenant(source, tenantId, async (db) => {
    if (!(await actingAsAppointedOperator(db, by))) throw new NotAnAppointedOperator(by, 'held');
    const status = await statusHeldUntilCommit(db, tenantId);
    if (status !== OPEN_ORGANISATION_STATUS) return { notOpen: status };
    const held = await holdOrganisation(db, tenantId, { by, ...(message !== undefined ? { message } : {}) });
    if (held === null) {
      const open = await readOrganisationHold(db, tenantId);
      // Lifted between the two statements: nothing was begun and nothing is
      // open, which is neither answer below. The operator presses again.
      if (open === null) throw new Error(`the hold on organisation ${tenantId} was lifted while another was asked for`);
      return { alreadyHeld: open };
    }
    await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
      actor: by,
      action: ORGANISATION_HELD_ACTION,
      entity: 'tenant',
      detail: { via: 'operator' },
    });
    return { held };
  });
}

/** Lift the organisation's hold, as the operator asked. Answers the hold it ended, or null where none was open. */
export async function liftHoldAsOperator(
  source: Pool | LedgerDriver,
  command: { readonly tenantId: string; readonly by: string },
): Promise<OrganisationHold | null> {
  const { tenantId, by } = command;
  return withTenant(source, tenantId, async (db) => {
    if (!(await actingAsAppointedOperator(db, by))) throw new NotAnAppointedOperator(by, 'released from its hold');
    const lifted = await liftOrganisationHold(db, tenantId, by);
    // No hold was open, so nothing changed and nothing is recorded.
    if (lifted === null) return null;
    await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
      actor: by,
      action: ORGANISATION_HOLD_LIFTED_ACTION,
      entity: 'tenant',
      detail: { via: 'operator' },
    });
    return lifted;
  });
}
