// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION AS A PASS ASKS ABOUT IT: its phases (`readPathPhases`), and whether it is starting over (workplan 0190).
 *
 * Until 2027-01-02 the phases were all there was to ask. An order to start over pauses the migration, so they say that no pass runs. But
 * that is a status that somebody can change, and while the order stands nothing may be copied into an account that is being emptied. So
 * whoever asks before copying asks the order too, here, in the same transaction.
 *
 * Apart from `readPathPhases`, which many readers ask that only want a phase: an order has up to three entries to read, and a count of a
 * large account is a large one.
 */

import { startOverStands, type MappingId, type PassPhases, type TenantId } from '@openmig/shared';
import { PgCursorStore } from './cursor-store.ts';
import type { PgDatabase } from './db.ts';
import { readPathPhases } from './path-phases.ts';

export async function readPassPhases(db: PgDatabase, tenantId: string, mappingId: string): Promise<PassPhases> {
  const phases = await readPathPhases(db, tenantId, mappingId);
  if (phases === null) return null;
  const startingOver = await startOverStands({ cursors: new PgCursorStore(db), tenantId: tenantId as TenantId, mappingId: mappingId as MappingId });
  return startingOver ? { ...phases, startingOver } : phases;
}
