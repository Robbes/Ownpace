// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Pure formatter for the self-host `/status` payload (workplan 0010 T2). Turns
 * per-mapping migration_status rows into a JSON-serializable report. Errors are
 * surfaced verbatim (SAD §11.2 — never mask). Kept pure so it is unit-testable
 * without a database.
 *
 * The report SHAPES moved to `@openmig/shared` under ADR-0026 so the UI and the
 * managed edition compile against the same contract; this file keeps the
 * builder, which is self-host's own. Re-exported below so existing importers
 * (and the managed edition, when it implements `/status`) need not care where
 * the types live.
 */

import type { MigrationWindowView } from '@openmig/shared';
import type {
  DiscoveryDomain,
  FoundCount,
  ItemFailure,
  MigrationStatus,
  MappingLifecycle,
  PathEndingChoice,
  PathStopChoice,
  StartingOverStep,
} from '@openmig/shared';
import type { DomainStatusReport, StatusReport, NotificationChannelReport } from '@openmig/shared';
import { buildDomainStatusReports } from '@openmig/shared';

export type { DomainStatusReport, StatusReport, NotificationChannelReport };

export interface MappingStatusInput {
  readonly mappingId: string;
  /** Where the mapping is in its life — see `StatusReport`. */
  readonly migrationStatus: MappingLifecycle;
  /** The mapping's source type — see `StatusReport`. Optional for the same reason. */
  readonly sourceType?: string;
  /** Its destination type and its name, from its file — see `StatusReport`. Optional, as `sourceType` is. */
  readonly targetType?: string;
  readonly name?: string;
  readonly statuses: readonly MigrationStatus[];
  /** Unresolved item failures for this mapping, from the ledger. */
  readonly failures?: readonly ItemFailure[];
  /**
   * How many items each domain left as they already were (0124 T2), from
   * `countAdoptedByDomain`.
   *
   * Optional, and omitting it is not the same as passing an empty object: a
   * caller that did not count produces rows with no `itemsAdopted` at all,
   * which is what a screen needs in order to say nothing rather than "none".
   */
  readonly adopted?: Readonly<Partial<Record<DiscoveryDomain, number>>>;
  /**
   * What discovery found of each data type (0154 T2), from `foundByDomain`.
   * Optional by `adopted`'s rule: omitted, the rows carry no `itemsFound`,
   * and a page says the total is not known.
   */
  readonly found?: Readonly<Partial<Record<DiscoveryDomain, FoundCount>>>;
  /**
   * Each data type's stop as the page offers it (0128 T4, slice 3c), from
   * `pathStopChoices`. Omitted, the row has no `stops`, and the page offers
   * no stop rather than guessing one.
   */
  readonly stops?: readonly PathStopChoice[];
  /**
   * Each data type's ending as the Finish page offers it (0128 T5, slice 7b),
   * from `pathEndingChoices`. Omitted, as `stops` may be.
   */
  readonly endings?: readonly PathEndingChoice[];
  /** The last 90 days (workplan 0170 §5.4), from `readWindowView`. Omitted, as `stops` may be. */
  readonly window?: MigrationWindowView;
  /** Whether a read-back of it has finished, from `hasBeenReadBack`. The row says it only when one has. */
  readonly readBack?: boolean;
  /** At which step of starting over it is (workplan 0190), from `startingOverStep`. Absent while it is not. */
  readonly startingOver?: StartingOverStep;
  /** Whether it waits for another migration that starts over, from `waitsForAnother`. The row says it only while it does. */
  readonly waitsForAnother?: boolean;
}

/**
 * Build the payload, optionally reporting the notification channel's state.
 *
 * The channel is passed IN rather than read from the environment here, for the
 * same reason this file takes ledger rows rather than a database: it stays pure
 * and testable without booting an appliance. The caller already holds the
 * channel it built at startup.
 *
 * Omitting `notifications` is meaningful and not a default — see
 * `NotificationChannelReport`. A caller with no channel says nothing rather
 * than reporting `enabled: false`, which would send an owner hunting for a
 * setting nobody had asked about.
 */
export function buildStatusReport(
  inputs: readonly MappingStatusInput[],
  notifications?: NotificationChannelReport,
): StatusReport {
  return {
    status: 'ok',
    ...(notifications ? { notifications } : {}),
    mappings: inputs.map(
      ({ mappingId, migrationStatus, sourceType, targetType, name, statuses, failures = [], adopted, found, stops, endings, window, readBack, startingOver, waitsForAnother }) => ({
        mappingId,
        migrationStatus,
        // Spread, not `sourceType: sourceType`: a caller that did not supply
        // one produces a row WITHOUT the key, which is the difference the
        // contract asks for between "no source named" and "source unknown".
        ...(sourceType === undefined ? {} : { sourceType }),
        ...(targetType === undefined ? {} : { targetType }),
        ...(name === undefined ? {} : { name }),
      // The row derivation moved to @openmig/shared (0033 T5) so the managed
      // GET /migrations/{id} serves the SAME shape — before that, its raw
      // MigrationStatus rows lacked itemsRetrying/itemsNeedingDecision and a
      // UI reading them saw undefined where this edition served numbers.
        domains: buildDomainStatusReports(statuses, failures, adopted, found),
        ...(stops === undefined ? {} : { stops }),
        ...(endings === undefined ? {} : { endings }),
        ...(window === undefined ? {} : { window }),
        ...(readBack === true ? { readBack: true as const } : {}),
        ...(startingOver === undefined ? {} : { startingOver }),
        ...(waitsForAnother === true ? { waitsForAnother: true as const } : {}),
      }),
    ),
  };
}
