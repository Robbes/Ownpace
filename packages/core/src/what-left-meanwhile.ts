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
 *
 * It says one thing more, and that of every old account: this folder was read before (`startsOver`). One that is
 * read for the first time is made in the new account, also when it is empty. Of one that starts over its owner may
 * have thrown away the calendar or the folder there by now, and it would come back with nothing in it.
 */
import { beforeItStartedOverKey, type CursorStore, type MappingId, type SyncCursor, type TenantId } from '@openmig/shared';

type Store = Pick<CursorStore, 'get' | 'set'> & Required<Pick<CursorStore, 'forget'>>;

interface Reading {
  /** The cursor it was asked from, when it was read from its beginning before this pass as well. */
  readonly before?: SyncCursor;
  /** That cursor lay in the place that all data types shared (0092 T31), so it can be another one's. */
  readonly shared?: true;
  /** The cursor that this reading gave. */
  readonly next?: SyncCursor;
  /** How many it named that left since. */
  readonly named: number;
  /** There was nothing in it, and nothing had left it. */
  readonly empty?: true;
}

export class WhatLeftMeanwhile {
  readonly #store: Store;
  readonly #tenantId: TenantId;
  readonly #mappingId: MappingId;
  /** Whether the old account names what left a collection. One that does not is asked nothing. */
  readonly #isNamed: boolean;
  /** Whether it is asked with a cursor out of the shared place too. Files are not: a folder of mail can have the same name. */
  readonly #withAShared: boolean;
  /** What this pass read from its beginning, by the key of the collection's own cursor. */
  readonly #read = new Map<string, Reading>();

  constructor(store: Store, tenantId: TenantId, mappingId: MappingId, whatLeftIsNamed: boolean, withAShared = whatLeftIsNamed) {
    this.#store = store;
    this.#tenantId = tenantId;
    this.#mappingId = mappingId;
    this.#isNamed = whatLeftIsNamed;
    this.#withAShared = withAShared;
  }

  /**
   * Of a collection without a cursor of its own: whether it was read before, and starts over. `ofAll` is where
   * its cursor was while the data types shared one place (0092 T31): what is there says that it was read.
   */
  async startsOver(cursorKey: string, ofAll?: string): Promise<boolean> {
    const kept = (key: string) => this.#store.get(this.#tenantId, this.#mappingId, key);
    const own = (await kept(beforeItStartedOverKey(cursorKey))) ?? undefined;
    const before = own ?? (ofAll === undefined || ofAll === cursorKey ? undefined : await kept(ofAll)) ?? undefined;
    if (before !== undefined) this.#read.set(cursorKey, { before, ...(own === undefined ? { shared: true } : {}), named: 0 });
    return before !== undefined;
  }

  /** What left such a collection since the cursor that is kept beside its own, and the cursor that it gives now. */
  async of(cursorKey: string, next: SyncCursor, since: (before: SyncCursor) => Promise<ReadonlyArray<string>>): Promise<ReadonlyArray<string>> {
    const { before, shared } = this.#read.get(cursorKey) ?? {};
    if (!this.#isNamed) return [];
    const left = before === undefined || (shared && !this.#withAShared) ? [] : await since(before);
    this.#read.set(cursorKey, { ...(before ? { before } : {}), next, named: left.length });
    return left;
  }

  /** There was nothing in it, and nothing had left it. */
  nothingIn(cursorKey: string): void {
    const reading = this.#read.get(cursorKey);
    if (reading) this.#read.set(cursorKey, { ...reading, empty: true });
  }

  /**
   * Has the next pass know that it starts over, and the cursor it had until then. One that was read from its beginning by
   * this pass too has what it had beside its own already, and keeps that: an empty one would have its cursor back (below),
   * and where everything is to be read once, one collection or another was always left out (0092 T37).
   */
  async tellTheNext(cursorKey: string, had: SyncCursor | undefined): Promise<void> {
    this.#read.delete(cursorKey);
    if (had === undefined) return;
    await this.#store.set(this.#tenantId, this.#mappingId, beforeItStartedOverKey(cursorKey), had);
  }

  /**
   * At the end of the pass. `hasItsOwn` says whether a collection has a cursor of its own by now.
   *
   * ONE THAT TURNED OUT TO BE EMPTY has the cursor back that it had. A first reading that gives nothing keeps none, for
   * it may be a folder that could not be read. But this one was read before, and without a cursor it would be read
   * from its beginning on every pass, and made anew where its owner had thrown it away.
   *
   * WHERE SOMETHING LEFT IT and it has no cursor yet, the next pass hears that again: this one may not have reached
   * every collection, and then it judged nothing. To hear a removal twice is no harm, for the ledger keeps the first.
   */
  async settle(hasItsOwn: (cursorKey: string) => boolean): Promise<void> {
    const [tenantId, mappingId] = [this.#tenantId, this.#mappingId];
    for (const [cursorKey, { before, next, named, empty }] of this.#read) {
      const beside = beforeItStartedOverKey(cursorKey);
      if (hasItsOwn(cursorKey) || empty) {
        if (before === undefined) continue;
        if (!hasItsOwn(cursorKey)) await this.#store.set(tenantId, mappingId, cursorKey, before);
        await this.#store.forget(tenantId, mappingId, beside);
      } else if (next !== undefined && named === 0) {
        await this.#store.set(tenantId, mappingId, beside, next);
      }
    }
  }
}
