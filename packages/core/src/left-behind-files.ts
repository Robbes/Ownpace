// Copyright 2027 The Ownpace authors (Apache-2.0)

/**
 * THE FILES THAT THEIR OWNER CHOSE TO MIGRATE WITHOUT, AS A PASS KNOWS THEM (0058 T28, 2027-01-02).
 *
 * *big.zip* was too large, and they pressed *Migrate without this item*. That was said of the file that they saw, and its row was kept by its
 * name. So a new *big.zip* in its place was left behind as well, for good, and nobody was told. Dropbox, OneDrive, Google Drive and Box give
 * each file a number of its own, and with that the two are told apart. Now the row of the first one steps aside, under a key that its number is
 * part of (`removedFileKeyHash`), and the new one has a row of its own.
 *
 * The first one still stays behind when it is back, and that is what its row is kept for. WHICH OF THEM THE LISTS SPEAK OF is the one that lies
 * under the name: a report that says of *big.zip* that it was not copied, with *big.zip* in the new account, is of no use to anybody. So its row
 * says whether it gave its name away (`Ledger.renameItem`, `gaveWayTo`), and that changes as often as the files do (`liesThere`).
 *
 * Only files without a copy. Where they did without a change, the copy of before is in the new account and has the name.
 */

import { hasACopy } from './further-places.ts';
import { removedFileKeyHash, type DiscoveryDomain, type Ledger, type MappingId, type TenantId } from '@openmig/shared';

/**
 * The key of the one line beside the row that has a name (0058 T29): of a new file that lies there in the old account, and was not copied, for
 * the old copy of one that moved away has that name in the new one. Made as the key of a file that steps aside is, of what no provider calls a
 * file.
 */
export const keyBeside = (itemKey: string): string => removedFileKeyHash(itemKey, 'beside');

interface LeftBehind {
  readonly number: string | undefined;
  name: string | undefined;
  gaveWay: boolean;
}

export class LeftBehindFiles {
  readonly #ledger: Pick<Ledger, 'leftBehindFiles' | 'renameItem' | 'find'>;
  readonly #of: readonly [TenantId, MappingId, DiscoveryDomain];
  #read: Promise<Map<string, LeftBehind>> | undefined;
  /** The keys of those of a name. One that has another name by now can stand under both. */
  readonly #named = new Map<string, Set<string>>();

  constructor(ledger: Pick<Ledger, 'leftBehindFiles' | 'renameItem' | 'find'>, tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain) {
    this.#ledger = ledger;
    this.#of = [tenantId, mappingId, domain];
  }

  /** Asked once in a pass, and not at all by one whose source gives its files no numbers. */
  #rows(): Promise<Map<string, LeftBehind>> {
    return (this.#read ??= (async () => {
      const rows = new Map<string, LeftBehind>();
      for (const row of (await this.#ledger.leftBehindFiles?.(...this.#of)) ?? []) {
        rows.set(row.naturalKeyHash, { number: row.sourceRef, name: row.naturalKey, gaveWay: row.supersededByNaturalKeyHash !== undefined });
        this.#isNamed(row.naturalKey, row.naturalKeyHash);
      }
      return rows;
    })());
  }

  #isNamed(name: string | undefined, key: string): void {
    if (name !== undefined) this.#named.set(name, (this.#named.get(name) ?? new Set()).add(key));
  }

  /** Whether there is any. Most migrations have none, and then nothing else is asked. */
  async areThere(): Promise<boolean> {
    return (await this.#rows()).size > 0;
  }

  /** Whether the row under this key is of such a file. */
  async has(key: string): Promise<boolean> {
    return (await this.#rows()).has(key);
  }

  /** Another file lies under the name of the one of this row: it gets a row of its own. False where that could not be. */
  async stepsAside(itemKey: string, number: string): Promise<boolean> {
    return this.#goesUnderItsNumber(itemKey, itemKey, number, true);
  }

  async #goesUnderItsNumber(from: string, itemKey: string, number: string, gaveWay: boolean): Promise<boolean> {
    const aside = removedFileKeyHash(itemKey, number);
    if (!(await this.#ledger.renameItem?.(...this.#of, from, { naturalKeyHash: aside, placeOf: null, gaveWayTo: gaveWay ? itemKey : null }))) return false;
    const rows = await this.#rows();
    const row = rows.get(from);
    rows.delete(from);
    rows.set(aside, { number, name: row?.name, gaveWay });
    this.#isNamed(row?.name, aside);
    return true;
  }

  /**
   * A file is listed under a name. Of those that were left behind and are called so, the lists speak of this very one, and of no other. True
   * where it is one that gave the name away, and is back under it: it stays behind, whatever row the name has by now.
   *
   * One that got the name after the switch (`isCalledNow`) is no more than called so. Where a file goes by its name again, for the switch was
   * undone (`goesByName`), it is tried under it like any other, and has a row of its own. A row of an early release has no number, or the path
   * in its place. Nobody can tell there, and the name stays closed.
   */
  async liesThere(file: {
    readonly name: string;
    readonly collection: string;
    readonly itemKey: string;
    readonly number: string;
    readonly goesByName: boolean;
  }): Promise<boolean> {
    const rows = await this.#rows();
    // One that was declined on the line beside the name is known by its number from here on, and that line is free for the next one.
    const declined = rows.get(keyBeside(file.itemKey));
    if (declined?.number !== undefined) await this.#goesUnderItsNumber(keyBeside(file.itemKey), file.itemKey, declined.number, declined.number !== file.number);
    const aside = removedFileKeyHash(file.itemKey, file.number);
    const itself = rows.get(aside);
    if (itself !== undefined && (itself.gaveWay || itself.name !== file.name)) await this.isCalledNow(aside, file.name, file.collection);
    for (const key of this.#named.get(file.name) ?? []) {
      const row = rows.get(key);
      if (row === undefined || key === aside || row.name !== file.name) continue;
      const nobodyCanTell = row.number === undefined || row.number === row.name;
      const isIt =
        key === file.itemKey ? nobodyCanTell || row.number === file.number : row.number === file.number && !file.goesByName && !(await this.#wasCopiedSince(file));
      if (row.gaveWay === !isIt) continue;
      row.gaveWay = !isIt;
      await this.#ledger.renameItem?.(...this.#of, key, { naturalKeyHash: key, placeOf: null, gaveWayTo: isIt ? null : file.itemKey });
    }
    return itself !== undefined;
  }

  /** Once a switch was undone it was copied under the name that it got after that one, and a row of its own says so. */
  async #wasCopiedSince(file: { readonly itemKey: string; readonly number: string }): Promise<boolean> {
    const row = await this.#ledger.find(...this.#of, file.itemKey);
    return row !== undefined && row.sourceRef === file.number && hasACopy(row);
  }

  /**
   * It is met under another name after the switch, and stays behind there as well: the lists speak of it once more, as what it is called now.
   * Its row keeps its key, by which it is known when it is back under the first name.
   */
  async isCalledNow(key: string, name: string, collection: string): Promise<void> {
    const row = (await this.#rows()).get(key);
    if (row) {
      row.gaveWay = false;
      row.name = name;
      this.#isNamed(name, key);
    }
    await this.#ledger.renameItem?.(...this.#of, key, { naturalKeyHash: key, placeOf: null, gaveWayTo: null, naturalKey: name, collection });
  }
}
