// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO A DROPBOX SHARES WITH, AS GRANTS (workplan 0055 T6; ADR-0032). What
 * `DropboxFileSource.listOwnedShareGrants` is answered, made into the rows of
 * the Sharing page. Nothing here asks Dropbox anything.
 *
 * A LINK'S ADDRESS IS A KEY: whoever has it, has what it opens. So `raw`, the
 * grant in Dropbox's own words, is built from the fields that say what the
 * grant is, by name, and no address is one of them. Building it up rather than
 * taking the keys out means that a field Dropbox adds later cannot bring one in.
 *
 * AND OF A PERSON ONLY WHOM IT WAS SHARED WITH: their address, which the privacy
 * policy names (§4.6). Dropbox's own number for them, their photo and their name
 * beside it say nothing that a share made again needs.
 *
 * ROLES ARE DROPBOX'S OWN WORDS (`editor`, `viewer`, …), and the table in core
 * reads them (`permission-map.ts`). What a press may not make again says so
 * behind the word (`fileRole`): a group, which has a name and is not one person,
 * somebody of whom Dropbox gives no address, and somebody who had less of a
 * folder in it. A right that Dropbox does not name is `other`, as it calls one
 * itself, and never one to read.
 */

import { fileRole, type FileMark, type PermissionGrant } from '@openmig/shared';
import { ACCOUNT_ROOT } from './nextcloud-share-scan.ts';
import type {
  DropboxGroupMember,
  DropboxInvitee,
  DropboxLink,
  DropboxMembers,
  DropboxTag,
  DropboxUserMember,
} from './dropbox-file-source.types.ts';

/** Something that is shared, and where it is. */
export interface SharedThing {
  /** The path as Dropbox shows it, without the slash in front. */
  readonly on: string;
  /** The path as Dropbox compares it: what tells one thing from another, and which folder it is in. */
  readonly lower: string;
  readonly isContainer: boolean;
  /** How Dropbox calls it: the shared folder's id, or the file's. */
  readonly id: Readonly<Record<string, string>>;
}

const tagOf = (said: DropboxTag | undefined): string | undefined => said?.['.tag'];

/** What every grant on one thing says of that thing. */
function placed({ on, lower, isContainer }: Omit<SharedThing, 'id'>) {
  const cut = lower.lastIndexOf('/');
  const name = on.slice(on.lastIndexOf('/') + 1);
  return {
    subject: 'drive_item' as const,
    on,
    ...(name === '' ? {} : { ownName: name }),
    itemKey: lower,
    parentKey: cut <= 0 ? ACCOUNT_ROOT : lower.slice(0, cut),
    isContainer,
  };
}

/** The people, groups and invitees of one page, each with who it is and what Dropbox calls them. */
function holdersOf(page: DropboxMembers): ReadonlyArray<{
  readonly member: DropboxUserMember | DropboxGroupMember | DropboxInvitee;
  readonly grantee: string | undefined;
  /** Whose the right is, where it is not one person's with an address. */
  readonly whose: readonly FileMark[];
  /** What tells them from anybody else, in any folder. */
  readonly who: string;
  readonly evidence: object;
}> {
  const person = (address: string | undefined): { readonly whose: readonly FileMark[]; readonly who: string } =>
    address ? { whose: [], who: address.toLowerCase() } : { whose: ['name'], who: '' };
  return [
    ...(page.users ?? []).map((member) => ({
      member,
      grantee: member.user?.email || member.user?.display_name,
      ...person(member.user?.email),
      evidence: { user: { email: member.user?.email } },
    })),
    ...(page.groups ?? []).map((member) => ({
      member,
      grantee: member.group?.group_name,
      whose: ['group'] as const,
      who: `group:${member.group?.group_id ?? ''}`,
      evidence: { group: { group_id: member.group?.group_id, group_name: member.group?.group_name } },
    })),
    ...(page.invitees ?? []).map((member) => ({
      member,
      grantee: member.invitee?.email || member.user?.email,
      ...person(member.invitee?.email || member.user?.email),
      evidence: { invitee: { '.tag': tagOf(member.invitee), email: member.invitee?.email } },
    })),
  ];
}

/** How much each of Dropbox's words allows. What is not in it allows nothing that anybody can be sure of. */
const ALLOWS: Readonly<Record<string, number>> = { viewer_no_comment: 1, viewer: 1, editor: 2, owner: 3 };

/** What each person and group may do in one folder, by what tells them apart. */
export function whoMayDoWhat(pages: ReadonlyArray<DropboxMembers>): ReadonlyMap<string, number> {
  return new Map(pages.flatMap(holdersOf).map(({ who, member }) => [who, ALLOWS[tagOf(member.access_type) ?? ''] ?? 0]));
}

/**
 * Who can open one folder or file, and what they may do.
 *
 * Left out: its owner, which is this account; what somebody was given through
 * a folder above it, which stands on that folder; and `no_access`, which is
 * somebody who opened a link and is, in Dropbox's own description, no member
 * yet. Somebody who was invited and has not accepted is a share like any other.
 *
 * `keptApart` are the folders in this one that do not take over who is in it,
 * each with who may do what there (`whoMayDoWhat`). Whoever may do less in one
 * of those had less than this folder, and a share of it would give them all.
 */
export function memberGrants(
  thing: SharedThing,
  pages: ReadonlyArray<DropboxMembers>,
  keptApart: ReadonlyArray<ReadonlyMap<string, number>> = [],
): PermissionGrant[] {
  return pages.flatMap(holdersOf).flatMap(({ member, grantee, whose, who, evidence }) => {
    const access = tagOf(member.access_type) ?? 'other';
    if (member.is_inherited === true || access === 'owner' || access === 'no_access') return [];
    const lessInside = keptApart.some((allowed) => (allowed.get(who) ?? 0) < (ALLOWS[access] ?? 0));
    return [
      {
        ...placed(thing),
        ...(grantee ? { grantee } : {}),
        role: fileRole(access, ...whose, ...(lessInside ? (['partly'] as const) : [])),
        raw: JSON.stringify({ ...thing.id, access_type: { '.tag': access }, ...evidence }),
      },
    ];
  });
}

/** What Dropbox says of a link that gives its reader nothing they did not have. */
const NOBODY: ReadonlySet<string> = new Set(['no_one', 'only_you', 'members', 'shared_folder_only']);

/**
 * Whether a link opens its file or folder for anybody at all. Not once it has
 * expired, and not when it only points the people who could open it already.
 * Dropbox says who a link is for in one of two fields, so both are read, and a
 * link that says nothing in either is listed: a share shown for nothing costs
 * less than one that nobody knew about.
 */
export function opensForSomebody(link: DropboxLink, now = Date.now()): boolean {
  if (link.expires !== undefined && Date.parse(link.expires) <= now) return false;
  const { resolved_visibility: resolved, effective_audience: audience } = link.link_permissions ?? {};
  const said = [tagOf(resolved), tagOf(audience)].filter((tag) => tag !== undefined);
  return said.length === 0 || said.some((tag) => !NOBODY.has(tag));
}

/** One link, without its address. */
export function linkGrant(thing: Omit<SharedThing, 'id'>, link: DropboxLink): PermissionGrant {
  const allowed = link.link_permissions;
  return {
    ...placed(thing),
    role: tagOf(allowed?.link_access_level) ?? 'other',
    viaLink: true,
    raw: JSON.stringify({
      '.tag': tagOf(link),
      id: link.id,
      name: link.name,
      expires: link.expires,
      link_permissions: {
        resolved_visibility: allowed?.resolved_visibility && { '.tag': tagOf(allowed.resolved_visibility) },
        effective_audience: allowed?.effective_audience && { '.tag': tagOf(allowed.effective_audience) },
        link_access_level: allowed?.link_access_level && { '.tag': tagOf(allowed.link_access_level) },
        require_password: allowed?.require_password,
      },
    }),
  };
}
