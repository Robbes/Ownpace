// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE NEXT ROUND OF AN ORDER FOR OLD COPIES, ON THE APPLIANCE (workplan 0058 T32): what the sync tick does in the managed edition.
 *
 * A pass gives *Remove all old copies* a quarter of an hour, and here the next one came when the schedule said so, often an hour later. So
 * somebody with thousands of them waited most of a day for nothing. A round that got further and had no time left says so beside the order, and
 * each minute this has the next pass run for it. `goesOnAtOnce` in shared is the rule for both editions: a pass that began since has to say it
 * anew, so a round that came to nothing leaves the next one to the schedule.
 */

import { goesOnAtOnce, log, loggableWords, OLD_COPIES_REMOVED_KEY, type CursorStore, type MappingId, type TenantId } from '@openmig/shared';
import type { LoadedMapping } from './config-dir.ts';

export class OldCopiesThatGoOn {
  readonly #cursors: Pick<CursorStore, 'get'>;
  /** When the last pass of each migration began. Forgotten by a restart, and then an order that goes on does so at once. */
  readonly #began = new Map<string, Date>();

  constructor(cursors: Pick<CursorStore, 'get'>) {
    this.#cursors = cursors;
  }

  aPassBegan(m: LoadedMapping, at: Date = new Date()): void {
    this.#began.set(m.config.mappingId, at);
  }

  /** Have those go on whose order had no time left. `run` is the migration's own pass on the scheduler, which joins one that is going. */
  async goOn(running: readonly LoadedMapping[], run: (m: LoadedMapping) => void): Promise<void> {
    for (const m of running) {
      try {
        const kept = await this.#cursors.get(m.config.tenantId as TenantId, m.mailboxMappingId as MappingId, OLD_COPIES_REMOVED_KEY);
        if (goesOnAtOnce(kept?.value, this.#began.get(m.config.mappingId) ?? null)) run(m);
      } catch (err) {
        // The schedule still has its next pass, and the next minute asks again.
        log.error(`[selfhost] ${m.config.mappingId}: could not ask whether its order for old copies goes on:`, loggableWords(err));
      }
    }
  }
}
