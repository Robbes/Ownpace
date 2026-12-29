// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * CUTTING A TEXT BETWEEN TWO CHARACTERS, NEVER THROUGH ONE (workplan 0178).
 *
 * A JavaScript string counts UTF-16 units, and an emoji is two of them
 * (a surrogate pair). `slice` at a limit can land between the two. What stays
 * is half a character, which is none:
 *
 * - a mail or a page shows a question mark in a box;
 * - `encodeURIComponent` throws on it, so a link with such a text is not made;
 * - PostgreSQL refuses it in a `jsonb` column, so a whole value is not stored
 *   for its last character
 *   (`packages/ledger/src/half-a-character-is-not-stored.unit.test.ts`).
 *
 * So a text for a person or for the ledger is cut here and nowhere else:
 * `scripts/a-cut-that-keeps-whole-characters.unit.test.ts` holds that. The
 * limits stay in units, as they were.
 */

/** The first `max` units of a text, less one where that would leave half a character at the end. */
export function cutTo(text: string, max: number): string {
  if (text.length <= max) return text;
  const last = text.charCodeAt(max - 1);
  // A high surrogate at the cut: its other half is past it.
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? max - 1 : max);
}

/** A text of at most `max` units: itself when it fits, or its start and an ellipsis. */
export function shortened(text: string, max: number): string {
  return text.length <= max ? text : `${cutTo(text, max - 1).trimEnd()}…`;
}

/**
 * Whether a text holds half a character anywhere. With the `u` flag a whole
 * emoji is one character, so only a half left alone is a surrogate.
 */
export function hasHalfACharacter(text: string): boolean {
  return /\p{Surrogate}/u.test(text);
}
