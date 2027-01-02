// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE THE COPY OF A SHARED FILE OR FOLDER STANDS (workplan 0055 T6), for the
 * press that shares it again in the new account, in both editions.
 *
 * A PRESS SHARES THE COPY OF THAT VERY THING, OR NOTHING. A row names a thing by
 * its path in the old account, as its owner knows it, and under that path can
 * stand another thing in the new one. So the books say whether its copy is
 * there, and where (`readFilesAtTarget`). Around that place stand two folders
 * that no row knows of: the one the migration brings everything into
 * (`targetFolderPrefix`), and the one that the new account's own address ends
 * in, where somebody typed such an address.
 *
 * THAT VERY THING IS TOLD BY ITS NUMBER, where the old account gives a file one.
 * The name on a row can have gone to another file since the list was read.
 *
 * THE FOLDER A MIGRATION BEGAN AT, AND ONE AROUND IT, IS NEVER SHARED. What was
 * in it stands at the top of the new account, or in the folder that everything
 * went into. Neither is its copy alone: the first is all of the account, and the
 * second can hold another old account too, or what was there before.
 */

import { dropboxRootPath, folderOfAFilesAddress } from '@openmig/connectors';
import { readFilesAtTarget, readOpenFileShares, type PgDatabase, type SharedPath } from '@openmig/ledger';
import {
  ANOTHER_FILE_HAS_THIS_NAME,
  A_NAME_IS_NO_ADDRESS,
  NO_COPY_OF_IT_THERE,
  NO_FOLDER_OF_ITS_OWN_THERE,
  NO_GRANTEE_TO_SHARE_WITH,
  READ_THIS_LIST_AGAIN,
  type Bilingual,
  type ShareGrantRow,
} from '@openmig/shared';
import { davUrl } from './dav-endpoint.ts';
import { DROPBOX_CONNECTION_KIND } from './dropbox-source-factory.ts';

/** An account as a pass opens it: its kind, and its settings with the migration's own over them. */
export interface SideOfAMigration {
  readonly kind: string;
  readonly config: Readonly<Record<string, unknown>>;
}

const parts = (path: string): string[] => path.split('/').filter((part) => part !== '');
/** In any capitals: Dropbox makes no difference between them, and a folder may have been typed in any. */
const begins = (long: readonly string[], short: readonly string[]): boolean =>
  short.length <= long.length && short.every((part, i) => part.toLowerCase() === long[i]!.toLowerCase());

/** The folder that an account's address ends in. One made through Nextcloud's own card is opened at all of its files. */
export function folderOfItsFiles({ kind, config }: SideOfAMigration): string | undefined {
  const typed = config['fileBaseUrl'];
  if (typeof typed === 'string' && typed !== '') return folderOfAFilesAddress(typed);
  if (kind === 'nextcloud') return '';
  return kind === 'webdav' ? folderOfAFilesAddress(davUrl({ ...config })) : undefined;
}

/** The folder of the old account that a migration copies, or none for all of it. */
function folderItBeganAt(from: SideOfAMigration | undefined): string[] {
  if (from === undefined) return [];
  if (from.kind === DROPBOX_CONNECTION_KIND) {
    const root = from.config['rootPath'];
    return parts(dropboxRootPath(typeof root === 'string' ? root : undefined));
  }
  return parts(folderOfItsFiles(from) ?? '');
}

/** What a press knows of a shared thing. */
type SharedRow = Pick<ShareGrantRow, 'onLabel' | 'itemKey' | 'raw'>;

/**
 * What the old account's own words say of the file (`PermissionGrant.raw`): its
 * number there, as Google Drive and Dropbox give each file one, which tells it
 * from another that has its name by now. A Nextcloud's share says none that our
 * books have too. And whether the row has a bare name: Drive's evidence has the
 * path beside the number since 2027-01-01.
 */
function saidOfTheFile(raw: string): { readonly number?: string; readonly bareName?: true } {
  try {
    const { fileId, path, id } = (JSON.parse(raw) ?? {}) as { readonly fileId?: unknown; readonly path?: unknown; readonly id?: unknown };
    if (typeof fileId === 'string') return { number: fileId, ...(path === undefined ? { bareName: true } : {}) };
    return typeof id === 'string' && id.startsWith('id:') ? { number: id } : {};
  } catch {
    return {};
  }
}

/** A shared thing's path in what the migration copies, or why a press has none to look up. */
export function pathInTheMigration(
  { onLabel, itemKey, raw }: SharedRow,
  from: SideOfAMigration | undefined,
): { readonly path: string } | { readonly refusal: Bilingual } {
  if (saidOfTheFile(raw).bareName) return { refusal: READ_THIS_LIST_AGAIN };
  const [path, folder] = [parts(onLabel), folderItBeganAt(from)];
  // A Google Drive's paths begin in the folder that the migration began at, so that one is told by its id.
  const began = itemKey !== undefined && itemKey === from?.config['rootFolderId'];
  if (began || (path.length > 0 && begins(folder, path))) return { refusal: NO_FOLDER_OF_ITS_OWN_THERE };
  return path.length > folder.length && begins(path, folder)
    ? { path: path.slice(folder.length).join('/') }
    : { refusal: NO_COPY_OF_IT_THERE };
}

/**
 * Whom a file or a folder is shared with: what a person confirmed for this row,
 * and else the address that the old account has for them. A name without one is
 * nobody in particular in the new account.
 */
export function whoToShareWith(
  { grantee }: Pick<ShareGrantRow, 'grantee'>,
  confirmed: string | undefined,
): { readonly who: string } | { readonly refusal: Bilingual } {
  const who = confirmed ?? grantee;
  if (!who) return { refusal: NO_GRANTEE_TO_SHARE_WITH };
  return confirmed === undefined && !who.includes('@') ? { refusal: A_NAME_IS_NO_ADDRESS } : { who };
}

/** What a press does with a row: the path to share in the new account, or what it says instead. */
export type WhereToShare = (
  row: SharedRow & Pick<ShareGrantRow, 'isContainer'>,
) => { readonly path: string } | { readonly refusal: Bilingual };

/**
 * Where each open file's or folder's share can be made again, read once for all
 * rows of a press, or for the one row that is pressed. Undefined where the new
 * account's address does not say which folder its files are written in: then
 * nothing there can be named.
 */
export async function whereFilesAreShared(
  db: PgDatabase,
  of: { readonly tenantId: string; readonly mappingId: string; readonly only?: string },
  from: SideOfAMigration | undefined,
  to: SideOfAMigration & { readonly into: string | null | undefined },
): Promise<WhereToShare | undefined> {
  const account = folderOfItsFiles(to);
  if (account === undefined) return undefined;
  const sharedAs = ({ raw, isContainer }: Pick<ShareGrantRow, 'raw' | 'isContainer'>, path: string): SharedPath => {
    const { number } = saidOfTheFile(raw);
    return { path, ...(isContainer === undefined ? {} : { isContainer }), ...(number === undefined ? {} : { number }) };
  };
  const asked = (await readOpenFileShares(db, of.tenantId, of.mappingId, of.only)).flatMap((row) => {
    const inside = pathInTheMigration(row, from);
    return 'path' in inside ? [sharedAs(row, inside.path)] : [];
  });
  const copyOf = await readFilesAtTarget(db, of.tenantId, of.mappingId, asked);
  return (row) => {
    const inside = pathInTheMigration(row, from);
    if ('refusal' in inside) return inside;
    const one = sharedAs(row, inside.path);
    const copy = copyOf(one);
    if (copy !== undefined) return { path: [...parts(account), ...parts(to.into ?? ''), ...parts(copy)].join('/') };
    return { refusal: copyOf.anotherHasItsName(one) ? ANOTHER_FILE_HAS_THIS_NAME : NO_COPY_OF_IT_THERE };
  };
}
