// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT LEFT A COLLECTION BEFORE IT IS READ FROM ITS BEGINNING (0092 T30, 2027-01-01).
 *
 * Outlook, Google Calendar and a Nextcloud name what left a folder since a cursor, and they name it once. A
 * folder that is read from its beginning has no cursor. That is so when it starts over (`listInFullNext`), and
 * at the first copy for as long as something in it fails, or a pass has to stop half-way. Whatever its owner
 * threw away between two such passes was never named. Its copy stayed, and nobody was asked about it.
 *
 * So the cursor that it had, or that the reading before gave, is kept beside its own
 * (`beforeItStartedOverKey`). The next pass reads the folder from its beginning all the same, and asks what
 * left it since then as well. Once the folder has a cursor of its own again, that one hears the rest.
 */
import { beforeItStartedOverKey, type CursorStore, type MappingId, type SyncCursor, type TenantId } from '@openmig/shared';

type Store = Pick<CursorStore, 'get' | 'set'> & Required<Pick<CursorStore, 'forget'>>;

interface Reading {
  /** The cursor it was asked from, when it was read from its beginning before this pass as well. */
  readonly before?: SyncCursor;
  /** The cursor that this reading gave. None, where there was nothing in it. */
  readonly next?: SyncCursor;
  /** How many it named that left since. */
  readonly named: number;
}

export class WhatLeftMeanwhile {
  readonly #store: Store;
  readonly #tenantId: TenantId;
  readonly #mappingId: MappingId;
  /** What this pass read from its beginning, by the key of the collection's own cursor. */
  readonly #read = new Map<string, Reading>();

  constructor(store: Store, tenantId: TenantId, mappingId: MappingId) {
    this.#store = store;
    this.#tenantId = tenantId;
    this.#mappingId = mappingId;
  }

  /** What left a collection that this pass reads from its beginning, since the cursor that is kept beside its own. */
  async of(cursorKey: string, next: SyncCursor, since: (before: SyncCursor) => Promise<ReadonlyArray<string>>): Promise<ReadonlyArray<string>> {
    const before = (await this.#store.get(this.#tenantId, this.#mappingId, beforeItStartedOverKey(cursorKey))) ?? undefined;
    const left = before === undefined ? [] : await since(before);
    this.#read.set(cursorKey, { ...(before ? { before } : {}), next, named: left.length });
    return left;
  }

  /** There was nothing in it, and nothing had left it: then nothing of it has a copy to ask about. */
  nothingIn(cursorKey: string): void {
    const reading = this.#read.get(cursorKey);
    if (reading) this.#read.set(cursorKey, { ...(reading.before ? { before: reading.before } : {}), named: 0 });
  }

  /** The next pass reads it from its beginning, and it had this cursor until then. */
  async startsOver(cursorKey: string, had: SyncCursor | undefined): Promise<void> {
    if (had === undefined) return;
    this.#read.delete(cursorKey);
    await this.#store.set(this.#tenantId, this.#mappingId, beforeItStartedOverKey(cursorKey), had);
  }

  /**
   * At the end of the pass. `hasItsOwn` says whether a collection has a cursor of its own by now. Where it has none,
   * and something left it, the next pass hears that again: this one may not have reached every collection, and then
   * it judged nothing. To hear a removal twice is no harm, for the ledger keeps the first.
   */
  async settle(hasItsOwn: (cursorKey: string) => boolean): Promise<void> {
    for (const [cursorKey, { before, next, named }] of this.#read) {
      const key = beforeItStartedOverKey(cursorKey);
      if (hasItsOwn(cursorKey) || next === undefined) {
        if (before !== undefined) await this.#store.forget(this.#tenantId, this.#mappingId, key);
      } else if (named === 0) {
        await this.#store.set(this.#tenantId, this.#mappingId, key, next);
      }
    }
  }
}
