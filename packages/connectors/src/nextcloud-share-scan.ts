// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What a Nextcloud SOURCE has shared with other people (workplan 0104 T2).
 *
 * The §14.2 inventory read Graph and Google Drive; a Nextcloud source was a
 * blind spot — its outbound shares never became sharing-queue rows, so the
 * one-go press had nothing to press on the one platform the demo gate runs
 * against. OCS answers the question in one request: every share the
 * authenticated account created, path, grantee and level included.
 *
 * Read-only by construction: two GETs, no writes, no mail — listing what is
 * shared cannot notify anybody. The second asks only whether anybody shares
 * something with this account: a pass copies that as well, and who else has it
 * is not ours to list. The refusal shape is the inventory's own
 * (`not_discoverable` with the server's words), so a WebDAV server that is
 * not a Nextcloud becomes an honest blind-spot line, never a crash.
 *
 * share_type mapping, from Nextcloud's constants:
 *   0 user, 1 group, 3 public link, 4 by-mail, 6 federated, 7 circle (a team),
 *   9 a group on another server, 10 a room of Talk.
 * A link (3) has no grantee — `viaLink`, the queue's manual lane. Of the others
 * a press can share again with two: a person of this very server, and an
 * address. Everybody else carries a name that is another one's in the new
 * account, or nobody's: a group called `admin` is there too, as the account
 * that runs the server. So their right says who they are (`fileRole`), and
 * `mapGrant` makes them a person's step.
 *
 * ## WHERE THE THING SITS, for free (2026-09-19)
 *
 * The fold (workplan 0123 T4) turns a shared folder and its contents into one
 * row, keyed on the container each item sits in. It was built for Google
 * Drive, which answers `parents` on the listing the scan already makes — and
 * it had never worked on a Nextcloud source at all, because this scan said
 * nothing about placement. Every row came back unplaced, so every row was
 * listed on its own and a folder press had no folder to press.
 *
 * OCS already answers both facts in the response above: `path` carries the
 * hierarchy in plain sight, and `item_type` says whether the subject is a
 * folder. No second request, no new permission — the scan was simply not
 * reading two fields it was already being handed.
 */

import { fileRole, fileSharingLine, nextcloudHolder, whyNotRead, type NotReadLine } from '@openmig/shared';
import { folderOfAFilesAddress, ocsOriginFrom, type NextcloudShareOptions } from './nextcloud-ocs.ts';

/** The inventory's grant shape (shared's PermissionGrant, structurally). */
export interface ScannedGrant {
  readonly subject: 'drive_item';
  readonly on: string;
  readonly grantee?: string;
  readonly role: string;
  readonly viaLink?: boolean;
  readonly raw: string;
  /** The path itself: unique within an account, and what a child points at. */
  readonly itemKey?: string;
  /** The path up to the last slash — `ACCOUNT_ROOT` for a top-level share. */
  readonly parentKey?: string;
  /** From `item_type`. ABSENT when OCS did not say, never guessed `false`. */
  readonly isContainer?: boolean;
  /**
   * The name the shared file or folder was given: the path's last segment,
   * which is what a Nextcloud name is (workplan 0162, a test migration's
   * marker). ABSENT for a share OCS gave no path.
   */
  readonly ownName?: string;
}

/**
 * What a top-level share sits in.
 *
 * A path cannot BE `/` — Nextcloud will not share an account root — so this
 * cannot collide with a real subject, and a slash is what the account root is
 * called everywhere else in this protocol.
 *
 * It has to be a value rather than an absence, because the container of a
 * shared top-level FOLDER is exactly as real as the folder: leaving it out
 * would make the folder itself unplaced while its children grouped under it,
 * and the fold would render the folder loose beside the group it heads.
 */
export const ACCOUNT_ROOT = '/';

export type NextcloudShareListing =
  | {
      readonly kind: 'listed';
      readonly grants: readonly ScannedGrant[];
      /** Somebody else shares something with this account, or the server does not say that nobody does. */
      readonly fromOthers?: true;
    }
  | {
      readonly kind: 'not_discoverable';
      readonly reason: string;
      /** A refused sign-in, which stays refused until somebody signs in once more. */
      readonly needs?: 'signIn';
      /**
       * For the Sharing page: to try again where that may help, for nothing
       * answered, the server had a fault of its own, or it asks to be asked
       * less. Else what the server answered.
       */
      readonly line?: NotReadLine;
    };

interface OcsShareItem {
  readonly share_type?: number;
  readonly share_with?: string;
  readonly path?: string;
  readonly permissions?: number;
  /** `file` or `folder`. Absent on an OCS that does not say — see below. */
  readonly item_type?: string;
}

/**
 * Write-ish is any bit beyond read: update (2), create (4), delete (8).
 * The words match the queue's fixtures so `mapGrant` reads them the same way.
 */
export function roleFromPermissionBits(permissions: number | undefined): string {
  return ((permissions ?? 1) & (2 | 4 | 8)) !== 0 ? 'writer' : 'reader';
}

/** The right, and beside it who has it, where that is not one person of this server or an address. */
function rightOf(item: OcsShareItem): string {
  const [word, mark] = [roleFromPermissionBits(item.permissions), nextcloudHolder(item.share_type)];
  return mark === undefined ? word : fileRole(word, mark);
}

/**
 * The keys of an OCS share that open it without its owner (workplan 0006 §AD):
 * the token a link, a share by mail or a federated share is reached with, a
 * link's address, which carries the token, and a password's hash.
 */
const KEYS_THAT_OPEN_A_SHARE: ReadonlySet<string> = new Set(['token', 'url', 'password']);

/**
 * An OCS share item less what opens it, everything else as Nextcloud sent it.
 *
 * These went into `share_grant.raw`, which the sharing door returns with the
 * whole row, and nothing reads them: a link share is never applied. On a link,
 * `share_with` holds the password's hash as well: OCS deprecated it for that
 * in Nextcloud 15, in favour of `password`, and still fills it. So on a link
 * it goes too. A key that carries nothing, a user share's `"token": null`,
 * stays as it came.
 */
function withoutItsKey(item: OcsShareItem): Record<string, unknown> {
  const opensIt = (key: string) => KEYS_THAT_OPEN_A_SHARE.has(key) || (key === 'share_with' && item.share_type === 3);
  return Object.fromEntries(
    Object.entries(item).filter(([key, value]) => !(opensIt(key) && value !== null && value !== '')),
  );
}

/** A share path's last segment, a folder's trailing slash aside: `{}` when there is none. */
function ownNameOf(path: string): { readonly ownName?: string } {
  const segments = path.split('/').filter((s) => s !== '');
  const name = segments[segments.length - 1];
  return name === undefined ? {} : { ownName: name };
}

export async function scanNextcloudShares(
  options: NextcloudShareOptions,
): Promise<NextcloudShareListing> {
  const origin = ocsOriginFrom(options.webdavUrl);
  if (!origin) {
    return {
      kind: 'not_discoverable',
      reason: `The source's WebDAV url (${options.webdavUrl}) has no readable server origin, so its OCS endpoint cannot be derived.`,
    };
  }

  const ask = (query: string) =>
    options.httpClient.request({
      url: `${origin}/ocs/v2.php/apps/files_sharing/api/v1/shares?format=json${query}`,
      method: 'GET',
      headers: {
        Authorization: `Basic ${Buffer.from(`${options.username}:${options.password}`).toString('base64')}`,
        'OCS-APIRequest': 'true',
        Accept: 'application/json',
      },
    });
  const notRead = (reason: string, thrown: unknown): NextcloudShareListing => {
    const why = whyNotRead(thrown);
    return {
      kind: 'not_discoverable',
      reason,
      ...(why === 'signIn' ? { needs: 'signIn' as const } : { line: fileSharingLine(undefined, why) }),
    };
  };
  let response;
  try {
    response = await ask('');
  } catch (err) {
    return notRead(err instanceof Error ? err.message : String(err), err);
  }

  const { status } = response;
  let data: OcsShareItem[] | undefined;
  try {
    const parsed = JSON.parse(response.body) as {
      ocs?: { meta?: { status?: string; message?: string }; data?: OcsShareItem[] };
    };
    if (response.status >= 200 && response.status < 300 && parsed.ocs?.meta?.status === 'ok') {
      data = parsed.ocs.data ?? [];
    } else {
      const said = parsed.ocs?.meta?.message?.trim() || response.body.slice(0, 300);
      return notRead(`OCS answered ${status}: ${said}`, Object.assign(new Error(said), { status }));
    }
  } catch {
    const reason = `OCS answered ${status} with a body that is not its JSON envelope — a WebDAV server without OCS, most likely: ${response.body.slice(0, 200)}`;
    // Of a server without this there is nothing to quote: its answer is a page of its own.
    return status === 401 || status === 408 || status === 429 || status >= 500
      ? notRead(reason, Object.assign(new Error(''), { status }))
      : { kind: 'not_discoverable', reason };
  }

  // ONLY WHAT IS IN THE FOLDER THAT THE MIGRATION COPIES, where its address ends
  // in one, and a folder around it: whoever can open that one can open this.
  const folder = folderOfAFilesAddress(options.webdavUrl) ?? '';
  const concernsIt = (path: string): boolean =>
    folder === '' || path === '' || path === folder || path.startsWith(`${folder}/`) || folder.startsWith(`${path}/`);
  const pathOf = (item: OcsShareItem): string => (item.path ?? '').replace(/^\//, '').replace(/\/$/, '');

  const grants: ScannedGrant[] = data.filter((item) => concernsIt(pathOf(item))).map((item) => {
    const path = (item.path ?? '').replace(/^\//, '');
    const viaLink = item.share_type === 3;
    const cut = path.lastIndexOf('/');
    return {
      subject: 'drive_item' as const,
      on: path,
      ...(viaLink || !item.share_with ? {} : { grantee: item.share_with }),
      role: rightOf(item),
      ...(viaLink ? { viaLink: true } : {}),
      // The grant in the source's own words — evidence, never parsed
      // downstream (the queue stores it; `shareGrantHash` does not include it)
      // — less what opens the item to whoever holds it (`withoutItsKey`).
      raw: JSON.stringify(withoutItsKey(item)),
      // WHERE IT SITS, from what OCS already said. A share with no path at all
      // is placed nowhere rather than at the root: hard rule 9 — the answer to
      // "where is this" was missing, and the root is a real answer.
      ...(path
        ? {
            itemKey: path,
            parentKey: cut < 0 ? ACCOUNT_ROOT : path.slice(0, cut),
          }
        : {}),
      // Three answers, deliberately. An OCS that did not say leaves this
      // ABSENT, because `false` is the claim "this is not a folder" and the
      // fold treats a container differently from a thing inside one.
      ...(item.item_type === 'folder'
        ? { isContainer: true }
        : item.item_type === 'file'
          ? { isContainer: false }
          : {}),
      // Its own name, apart from the folders `on` names it under: a test
      // migration's marker is read in the name only, as a file is copied by
      // its own name (workplan 0162).
      ...ownNameOf(path),
    };
  });
  return { kind: 'listed', grants, ...((await sharedWithIt()) ? { fromOthers: true as const } : {}) };

  /** Whether the migration copies something that somebody else shares with this account. A server that does not say may hold some. */
  async function sharedWithIt(): Promise<boolean> {
    try {
      const answer = await ask('&shared_with_me=true');
      const received = (JSON.parse(answer.body) as { ocs?: { data?: OcsShareItem[] } }).ocs?.data;
      return !Array.isArray(received) || received.some((item) => concernsIt(pathOf(item)));
    } catch {
      return true;
    }
  }
}
