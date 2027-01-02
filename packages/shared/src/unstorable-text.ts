// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TEXT THAT NOTHING HERE CAN STORE IS THE CALLER'S TO SEND ANOTHER (workplan
 * 0178, A1).
 *
 * Postgres stores no NUL (U+0000) in a `text` column, and no half a character
 * (half an emoji left alone, which JSON carries as `\ud83d`) in a `jsonb` one.
 * It refuses the whole statement, and a request that held one ended as a fault
 * of ours. So what a request holds is walked before any door reads it.
 *
 * One rule for both editions (ADR-0026). The hosted one has had it since
 * 2026-11-26, the appliance since 2027-01-02.
 */

import { hasHalfACharacter } from './whole-characters.ts';

/**
 * How many levels of objects and arrays a body may nest, the body's own object
 * or array being the first: how deep `unstorableText` walks (0006 §AD: an
 * outside, read-only check of 2026-12-20, RSK-01).
 *
 * No parser stops a deeper body first: `JSON.parse` sets no depth, and 100 kB
 * of `[` is fifty thousand levels. The walk once stopped here and said "no
 * NUL", so a NUL nested deeper went on to its handler and could end in the 500
 * this rule is for; a walk with no bound would end in a RangeError instead. So
 * a body nested deeper is the caller's 400.
 */
export const MAX_NESTING = 64;

/** Why nothing here can store a text, or a body: what `unstorableText` found. */
export type Unstorable = 'nul' | 'half_a_character' | 'too_deep';

/** Said for a text with a NUL in it, under `nul_in_text`. */
export const A_TEXT_WITH_A_NUL = 'A text in this request holds a NUL character, which cannot be stored.';

/** Said for a text with half a character in it, under `body_unreadable`. */
export const A_TEXT_WITH_HALF_A_CHARACTER =
  'A text in this request holds half of a character, such as half of an emoji, which cannot be stored.';

/** Said for a body nested past `MAX_NESTING`, under `body_unreadable`. */
export const A_BODY_NESTED_TOO_DEEP =
  `The request body nests objects and arrays deeper than ${MAX_NESTING} levels, which this service does not read.`;

/** The refusal of a path whose `%` codes are no text, a `400`. It says how to send it. */
export const PATH_UNREADABLE = {
  error: 'path_unreadable',
  message: 'The request path could not be read. Encode each part of it as encodeURIComponent does.',
  messageNl: 'Het pad van dit verzoek is niet te lezen. Codeer elk deel ervan zoals encodeURIComponent dat doet.',
} as const;

/** One text: a NUL in it, half a character in it, or neither. */
function unstorable(text: string): Unstorable | undefined {
  if (text.includes('\u0000')) return 'nul';
  return hasHalfACharacter(text) ? 'half_a_character' : undefined;
}

/**
 * What a parsed body or query holds that nothing here can store: a NUL
 * (U+0000) in a string or a key (`nul`), half a character in one
 * (`half_a_character`), or objects and arrays nested past `MAX_NESTING`
 * (`too_deep`), whichever the walk meets first; or none of them. Raw bytes are
 * not walked: a zero byte is ordinary there.
 */
export function unstorableText(value: unknown, depth = 0): Unstorable | undefined {
  if (typeof value === 'string') return unstorable(value);
  if (value === null || typeof value !== 'object' || ArrayBuffer.isView(value)) return undefined;
  if (depth >= MAX_NESTING) return 'too_deep';
  const entries: Iterable<readonly [string | undefined, unknown]> = Array.isArray(value)
    ? value.map((v) => [undefined, v] as const)
    : Object.entries(value);
  for (const [key, v] of entries) {
    const found = (key === undefined ? undefined : unstorable(key)) ?? unstorableText(v, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** The refusal each of them gets, a `400`, with nothing of the text in it. */
export function unstorableRefusal(found: Unstorable): {
  readonly error: 'nul_in_text' | 'body_unreadable';
  readonly message: string;
} {
  if (found === 'nul') return { error: 'nul_in_text', message: A_TEXT_WITH_A_NUL };
  return {
    error: 'body_unreadable',
    message: found === 'too_deep' ? A_BODY_NESTED_TOO_DEEP : A_TEXT_WITH_HALF_A_CHARACTER,
  };
}
