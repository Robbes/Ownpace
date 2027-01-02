// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE PRESS THAT LEAVES MANY AS THEY ARE (workplan 0164 T6).
 *
 * *Keep all copies* on *Deleted in the old account*, and *Leave them all where
 * they are* on *Moved in the old account*. Somebody who gives one folder
 * another name has thousands of rows there at once. A request for each of them
 * met the API's limit of 1,200 a minute from one address, and every refused one
 * said so in a sentence of its own.
 *
 * The page sends the keys of the rows it shows, in pieces of `KEPT_AT_ONCE`.
 * The keys, and not *everything that is open*: the press names how many the
 * person saw, and a row that came in since was not among them.
 *
 * Nothing is removed by it, on either side. That is why it may be one press
 * without a second one to confirm it, and why no other action is taken here.
 *
 * Both editions read the body with this, so what one of them takes, the other
 * takes too (ADR-0026).
 */

import type { DecisionEffectFields } from './decision-words.ts';

/**
 * How many keys one request may hold. Far inside what either edition reads of
 * a body (100 kB: 500 keys are 34 kB), and 6,000 rows are twelve requests.
 */
export const KEPT_AT_ONCE = 500;

/** What a row's key looks like: a SHA-256 in lowercase hex (`naturalKeyHash`, `hash.ts`). */
const A_KEY = /^[0-9a-f]{64}$/;

/** What the page sends to have many rows left as they are. */
export interface KeepManyDecision {
  readonly action: 'keep';
  /** The rows, by key: 1 to `KEPT_AT_ONCE` of them. */
  readonly naturalKeyHashes: readonly string[];
}

/**
 * Many rows left as they are, and how many that were. A row that was decided
 * already, or came back in the old account, is passed over and not counted.
 */
export interface ManyKeptAccepted extends DecisionEffectFields {
  readonly status: 'ok';
  readonly action: 'keep';
  readonly matched: number;
}

/** The keys a request names, or the refusal it gets, in the one shape of refusals. */
export type ManyToKeep =
  | { readonly ok: true; readonly naturalKeyHashes: readonly string[] }
  | {
      readonly ok: false;
      readonly refusal: { readonly error: 'unknown_action' | 'item_keys_required'; readonly message: string };
    };

/** The keys that a request names, or undefined where they are not 1 to `KEPT_AT_ONCE` keys of rows. */
export function keysNamed(sent: unknown): readonly string[] | undefined {
  if (!Array.isArray(sent) || sent.length === 0 || sent.length > KEPT_AT_ONCE) return undefined;
  return sent.every((key): key is string => typeof key === 'string' && A_KEY.test(key)) ? sent : undefined;
}

/** What a request gets that should have named rows by their keys, and did not. */
export const ITEM_KEYS_REQUIRED = {
  error: 'item_keys_required',
  message:
    `Say which items: naturalKeyHashes, a list of 1 to ${KEPT_AT_ONCE} keys as the queue lists them, ` +
    'each 64 characters long, of the digits 0 to 9 and the letters a to f. Nothing was changed.',
} as const;

/** Read a request to leave many as they are: the action, and 1 to `KEPT_AT_ONCE` keys. */
export function manyToKeep(body: unknown): ManyToKeep {
  const asked = (typeof body === 'object' && body !== null ? body : {}) as {
    readonly action?: unknown;
    readonly naturalKeyHashes?: unknown;
  };
  if (asked.action !== 'keep') {
    // Quoted only where it is text: an object sent here need not have any.
    const sent = typeof asked.action === 'string' ? asked.action : '';
    return {
      ok: false,
      refusal: {
        error: 'unknown_action',
        message: `Unknown action '${sent}'. Many items at once can only be kept: send 'keep'.`,
      },
    };
  }
  const keys = keysNamed(asked.naturalKeyHashes);
  return keys === undefined ? { ok: false, refusal: ITEM_KEYS_REQUIRED } : { ok: true, naturalKeyHashes: keys };
}
