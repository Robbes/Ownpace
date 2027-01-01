// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A FILE'S OR A FOLDER'S RIGHT IS, BESIDE ITS WORD (workplan 0055 T6).
 *
 * A right keeps the source's own word (`PermissionGrant.role`), and a row of
 * the sharing list has no field for anything beside it. Some rights no press may
 * make again, and it is not the word that says so: a group has one, or a whole
 * organisation, or somebody of whom the old account gives a name and no address,
 * which could be another person's name in the new one. Or the person had less of
 * what is in the folder than a share of it gives. So the role says it behind the
 * word, as a calendar's does (`calendarRole`): `editor (group)`. `fileShareIn`
 * reads the two apart again, for the table that judges a row and for the page
 * that shows it.
 */

/** What can stand behind the word, as it is written there. */
const BEHIND = {
  group: 'group',
  domain: 'domain',
  name: 'no address',
  partly: 'not all of it',
} as const;

export type FileMark = keyof typeof BEHIND;
const MARKS = Object.keys(BEHIND) as FileMark[];

/** A right as a row carries it: the source's word, and what there is to say beside it. */
export function fileRole(word: string, ...marks: readonly FileMark[]): string {
  return marks.length === 0 ? word : `${word} (${marks.map((mark) => BEHIND[mark]).join(', ')})`;
}

/** The source's word, and what stands beside it. A word with other brackets of its own stays as it is. */
export function fileShareIn(role: string): { readonly word: string; readonly marks: ReadonlyArray<FileMark> } {
  const [, word, behind] = /^(.*) \(([^()]+)\)$/.exec(role) ?? [];
  const marks = behind?.split(', ').map((said) => MARKS.find((mark) => BEHIND[mark] === said));
  return word === undefined || marks === undefined || marks.includes(undefined)
    ? { word: role, marks: [] }
    : { word, marks: marks as FileMark[] };
}
