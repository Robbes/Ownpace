// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT EVERY DOOR OF THE LIST OF WHO WRITES SHARES (ADR-0056; workplan 0188
 * §8.5, §12).
 *
 * The doors of a migration's list (`../correspondents.ts`) and of a list made
 * from an account (`./accounts.ts`) refuse through one writer, ask the same
 * pool, and say the same of an address that changes. Kept here so that
 * neither file imports the other.
 */

import type { Response } from 'express';
import { PgLedger } from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger/db';
import {
  addressOfMailbox,
  correspondentRefusalStatus,
  stampOf,
  whoWritesAvailability,
  whoWritesNotEnabled,
  type CorrespondentAddress,
  type CorrespondentRefusal,
  type TenantId,
} from '@openmig/shared';
import { getDbPool } from '../../middleware/auth.ts';
import type { AuthenticatedRequest } from '../../types/api.ts';
import { writeRefusal } from '../../write-refusal.ts';

/** A refusal of the list's, through the one writer (workplan 0182 T3). */
export function refuse(res: Response, refusal: CorrespondentRefusal): void {
  const { error, message, messageNl, ...names } = refusal;
  writeRefusal(res, correspondentRefusalStatus(refusal), { error, message, messageNl }, names);
}

let shared: ReturnType<typeof getDbPool> | null = null;
export const pool = () => (shared ??= getDbPool());

/** The tenant, or the 401 the other routes answer without one. */
export function tenantOf(req: AuthenticatedRequest, res: Response): string | undefined {
  if (req.tenantId) return req.tenantId;
  writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
  return undefined;
}

export const paramOf = (req: AuthenticatedRequest, name: string): string => {
  const value = req.params[name];
  return typeof value === 'string' ? value : '';
};

/**
 * Whether a new address is confirmed for a mailbox, from the organisation's
 * confirmed address changes (ADR-0055), by the mailbox's own addresses. The
 * table is the organisation's and not a migration's, so it answers for an
 * account in no migration as it does for a migration's mailbox.
 */
export async function addressOfKeys(db: PgDatabase, tenantId: string, ownKeys: ReadonlyArray<string>): Promise<CorrespondentAddress> {
  return addressOfMailbox(ownKeys, await new PgLedger(db).listConfirmedAddressChanges(tenantId as TenantId));
}

/** Does this mailbox have a provider that stamps its mail? Without one, no sender is confirmed. */
export const stampedMailbox = (list: { stampCounts: Readonly<Record<string, number>>; messagesRead: number } | null): boolean =>
  list !== null && stampOf(list.stampCounts, list.messagesRead) !== null;

/** Is the list switched on here? Off, the door is refused and false is returned. */
export function switchedOn(res: Response): boolean {
  if (whoWritesAvailability(process.env)) return true;
  refuse(res, whoWritesNotEnabled());
  return false;
}
