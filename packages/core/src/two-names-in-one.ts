// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO NAMES THAT ARE ONE IN THE NEW ACCOUNT (0058 T19, 2026-12-31).
 *
 * To Cirrux Drive *photos* and *Photos* are one folder, and a name with an accent is one name however
 * the accent is written, as it is to a Nextcloud. In our books a file goes by its path, letter for
 * letter. So when somebody changed the capitals of a folder in the old account, each file in it was
 * another file to us, and something stood in its place already. That was taken for the new account's
 * own: not copied, and not followed any more. The copy that it was itself was told as gone from the old
 * account. And of two folders that stand beside each other there and are one here, a file that both
 * have was passed over in the second, without a word.
 *
 * So the pass asks what stands in the place of a file that has no copy (`FileTargetWriter.standsAt`).
 * Where that is a copy of its own, made under another name, the old account decides. It has no file of
 * that other name any more: then this is the same copy, and its row goes on under the new name
 * (`Ledger.renameItem`). It has both: then the second is not copied, and its owner reads which of the
 * two to rename. What the account had before we came is still taken as it is.
 */

import { aboutThese, markNeedsDecision, withFailureCategory, type DiscoveryDomain, type Ledger, type MappingId, type TenantId } from '@openmig/shared';

/** One spelling of a place: a server may write an accent in another way than the name we sent it. */
export const onePlace = (targetId: string): string => targetId.normalize('NFC');

/**
 * Whether two of a folder's files may be one in the new account: then they go one at a time, so that
 * the second finds the first. Wider than any account's own rule, and it refuses nothing by itself.
 * Cirrux leaves off the spaces around a name as well.
 */
export function someMayBeOne(paths: ReadonlyArray<string>): boolean {
  const asOne = (path: string): string => path.normalize('NFC').toLowerCase().split('/').map((name) => name.trim()).join('/');
  return new Set(paths.map(asOne)).size < paths.length;
}

/**
 * The refusal of a file whose place another one's copy has, in the old account's own names. That can be under
 * a name that is not the same at all. After the switch a copy stays where it is when its file moves (0058 T22),
 * and a new file that takes the name it had finds it there (`since`). And before it somebody may give a copy
 * another name in the new account, which is the name of this file then.
 */
export function anotherHasItsPlace(path: string, other: string, since?: 'the switch'): Error {
  const oneName = onePlace(path).toLowerCase() === onePlace(other).toLowerCase();
  const whose = since === undefined ? `the copy of “${other}” has that name` : `that name belongs to the copy of “${other}”, which was made before that file was moved`;
  return withFailureCategory(
    'format_refused',
    markNeedsDecision(
      aboutThese(
        new Error(
          oneName
            ? `“${path}” was not copied. To the new account its name is the same as “${other}”, and that file has its ` +
              'copy there: capitals, or accents written in another way, make no difference. Give one of the two another ' +
              'name in the old account and try again, or leave this one behind.'
            : `“${path}” was not copied. In the new account ${whose}. Give this file another name in the old account, or ` +
              'that copy another name in the new one, and try again. Or leave this one behind.',
        ),
        [path, other],
      ),
    ),
  );
}

/** This migration's copies by the place they have, read once, when the first file finds something in its own. */
export class CopiesByPlace {
  readonly #read: () => Promise<Map<string, string>>;
  #keys: Promise<Map<string, string>> | undefined;

  constructor(ledger: Required<Pick<Ledger, 'whereCopiesStand'>>, tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain) {
    this.#read = async () =>
      new Map((await ledger.whereCopiesStand(tenantId, mappingId, domain)).map(({ targetId, naturalKeyHash }) => [onePlace(targetId), naturalKeyHash]));
  }

  /** The key of the row whose copy stands there, or undefined: then the account had it before. */
  async keyAt(targetId: string): Promise<string | undefined> {
    return (await (this.#keys ??= this.#read())).get(onePlace(targetId));
  }

  /** A copy this pass made, or found to be another item's. Nothing to do while nobody has asked: the first question reads them all. */
  async stands(targetId: string, naturalKeyHash: string): Promise<void> {
    (await this.#keys)?.set(onePlace(targetId), naturalKeyHash);
  }
}
