// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE COPY THAT TWO MIGRATIONS NAME IN THEIR OWN WAY (0092 T24, 2027-01-01).
 *
 * A migration can bring all its files into one folder of the new account (`targetFolderPrefix`), and a file's id there
 * is its path inside that folder. So the one file `Work/report.pdf` is `Work/report.pdf` to one migration, and
 * `report.pdf` to another that brings its files into *Work*. And two files that stand apart are both `Readme.md`.
 */

import { applyTargetFolderPrefix, withoutEither, type DiscoveryDomain, type MappingId } from '@openmig/shared';

/** One migration, and the folder in the new account that it brings its files into, if there is one. */
export interface IntoAFolder {
  readonly id: string;
  readonly intoFolder?: string | undefined;
}

/**
 * Which migrations bring another old account to the new account of this one, for a data type
 * (`Ledger.copiesOfOtherMigrations`), from a caller whose accounts are not in the database: an appliance's.
 */
export type OthersInto = (mappingId: MappingId, domain: DiscoveryDomain) => { readonly mine: IntoAFolder; readonly others: ReadonlyArray<IntoAFolder & AnotherAccount> };

/**
 * Whether its old account is another one FOR SURE: both have a name, and not the same (0092 T41).
 *
 * Where nobody wrote a name down, two migrations count as two old accounts. That is the safe side for the press, which then
 * removes nothing. For the check before the switch it is the other way round: one account that was connected twice would
 * vouch for its own copies.
 */
export interface AnotherAccount {
  readonly surely?: true;
}

/**
 * What another migration has for the id of this file, by the folder of each: nothing where it stands outside the
 * other's. Some servers give a file a number, which is the same one for both. What has no sign that only a path has
 * could be either, and is looked for as both.
 */
export function idsAtAnother(id: string, mine: string | null | undefined, its: string | null | undefined): ReadonlyArray<string> {
  const [from, to] = [withoutEither(mine ?? '', '/'), withoutEither(its ?? '', '/')];
  if (from === to || id === '') return [id];
  const path = applyTargetFolderPrefix(from, id);
  const inIt = to === '' ? path : path.startsWith(`${to}/`) ? path.slice(to.length + 1) : undefined;
  return [...new Set([...(/^[\w-]+$/.test(id) ? [id] : []), ...(inIt !== undefined ? [inIt] : [])])];
}
