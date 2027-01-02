// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A FILE'S OR A FOLDER'S RIGHT IS, BESIDE ITS WORD (workplan 0055 T6).
 *
 * A right keeps the source's own word (`PermissionGrant.role`), and a row of
 * the sharing list has no field for anything beside it. Some rights no press may
 * make again, and it is not the word that says so: a group has one, or a whole
 * organisation, or somebody of whom the old account gives a name and no address,
 * which could be another person's name in the new one, or the name that somebody
 * has on another server. Or the person had less of what is in the folder than a
 * share of it gives: a part of it, or one of two folders that are one in the new
 * account. So the role says it behind the word, as a calendar's does
 * (`calendarRole`): `editor (group)`. `fileShareIn` reads the two apart again,
 * for the table that judges a row and for the page that shows it.
 */

/** What can stand behind the word, as it is written there. */
const BEHIND = {
  group: 'group',
  domain: 'domain',
  name: 'no address',
  elsewhere: 'another server',
  partly: 'not all of it',
  twins: 'two of this name',
} as const;

export type FileMark = keyof typeof BEHIND;
const MARKS = Object.keys(BEHIND) as FileMark[];

/** A right as a row carries it: the source's word, and what there is to say beside it. */
export function fileRole(word: string, ...marks: readonly FileMark[]): string {
  return marks.length === 0 ? word : `${word} (${marks.map((mark) => BEHIND[mark]).join(', ')})`;
}

/**
 * Who has a share of a Nextcloud, by its `share_type`, where that is nobody a
 * press can share with again: undefined for a person of that very server (0), a
 * link (3) and an address (4). Of a kind that is not among these there is a name
 * and no more.
 */
export function nextcloudHolder(shareType: unknown): FileMark | undefined {
  switch (shareType) {
    case 0:
    case 3:
    case 4:
      return undefined;
    case 6:
      return 'elsewhere';
    case 1:
    case 7:
    case 9:
    case 10:
      return 'group';
    default:
      return 'name';
  }
}

/** The source's word, and what stands beside it. A word with other brackets of its own stays as it is. */
export function fileShareIn(role: string): { readonly word: string; readonly marks: ReadonlyArray<FileMark> } {
  const [, word, behind] = /^(.*) \(([^()]+)\)$/.exec(role) ?? [];
  const marks = behind?.split(', ').map((said) => MARKS.find((mark) => BEHIND[mark] === said));
  return word === undefined || marks === undefined || marks.includes(undefined)
    ? { word: role, marks: [] }
    : { word, marks: marks as FileMark[] };
}

/**
 * The right, and who has it, without what it says of the folder: that somebody had a part of it, or one of two of that name. Those two words
 * go when the rest of it is cleared out of the old account. Whose right it is does not.
 */
export function rightOfWhom(role: string): string {
  const { word, marks } = fileShareIn(role);
  return fileRole(word, ...marks.filter((mark) => mark !== 'partly' && mark !== 'twins'));
}

/** A row of Google Drive that alpha.60 or an earlier release read: it has the bare name of a file, and since 2027-01-01 there is the path. */
export function hasABareName(raw: string): boolean {
  try {
    const { fileId, path } = (JSON.parse(raw) ?? {}) as { readonly fileId?: unknown; readonly path?: unknown };
    return typeof fileId === 'string' && path === undefined;
  } catch {
    return false;
  }
}
