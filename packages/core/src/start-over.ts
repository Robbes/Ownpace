// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * STARTING OVER, CARRIED OUT (workplan 0190; ADR-0024, amended 2027-01-02). How an order is kept and told is in shared
 * (`start-over.ts`). This is the pass's half, which both editions call in the place of copying.
 */

import type { CursorStore, DiscoveryDomain, Ledger, LedgerRecord, MappingId, RemovalKind, TenantId, WhyItEnded } from '@openmig/shared';

/** Whether the old account still has the item of a row, from listings that came to their end in this run. */
export type IsItThere = 'there' | 'not_there' | 'not_read' | 'cannot_tell';

/** What was read of one kind in the old account. */
export interface WhatTheOldAccountHolds {
  readonly has: (row: LedgerRecord) => IsItThere;
  /** Its collections, for the places that they have in the new account. */
  readonly collections: ReadonlyArray<{ readonly path: string; readonly name?: string }>;
}

/** One kind, opened by the edition: the same dependencies that its pass would have. */
export interface OpenedForStartingOver {
  /** Read the old account whole. Throws where it did not let us in. */
  readonly read: () => Promise<WhatTheOldAccountHolds>;
  readonly target: unknown;
  readonly targetFolderPrefix?: string;
  readonly close: () => Promise<void>;
}

export interface StartOverDeps {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly ledger: Ledger;
  readonly cursors: CursorStore;
  readonly open: (domain: DiscoveryDomain) => Promise<OpenedForStartingOver>;
  /** Whether no kind of this migration has switched over (`beforeEverySwitch`), read afresh each time it is asked. */
  readonly beforeEverySwitch: () => Promise<boolean>;
  /**
   * Why this run stops, or null where it goes on: the organisation closed or is held, or the run is told to end. Not that the migration is
   * paused, for that it is. `grant_withdrawn` ends the order.
   */
  readonly whyItStops?: () => Promise<string | null>;
  /** Where the edition keeps a record of each removal. */
  readonly onRemoved?: (one: { readonly domain: DiscoveryDomain; readonly naturalKeyHash: string; readonly kind: RemovalKind }) => Promise<void>;
}

/** What one run did of it. */
export interface StartOverInThisPass {
  readonly step: 'count' | 'removal' | 'places';
  /** Counted as going, or removed. */
  readonly went: number;
  readonly stayed: number;
  /** `goes_on`: its time was up, or the run was told to stop, and the next one goes on. */
  readonly ended: 'goes_on' | 'done' | 'stopped' | 'by_hand';
  readonly because?: WhyItEnded | string;
}

/**
 * Carry out what was ordered, until `until` at most (milliseconds since 1970). Undefined where nothing stands, and then the caller's pass
 * copies. An order that stands and waits for its owner (`counted`) is an answer too: then there is nothing to do, and nothing is copied.
 */
export async function carryOutStartOver(_deps: StartOverDeps, _until: number): Promise<StartOverInThisPass | 'waits_for_its_owner' | undefined> {
  throw new Error('Starting over is not built yet (workplan 0190 T3).');
}
