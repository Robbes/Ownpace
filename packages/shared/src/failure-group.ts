// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT IS SENT TO DECIDE A WHOLE GROUP OF FAILED ITEMS (workplans 0125, 0178
 * T7).
 *
 * The action, and WHICH failures it is for: a data type, a category, a part of
 * the error, the rows by their keys, or any of them together. Each edition read this by itself, in the
 * same lines and the same words, and both made a text of whatever was sent. An
 * object need not have one, so `{"action": {"toString": 1}}` ended as a fault
 * on our side.
 *
 * Nothing that was sent is left out. A field that is dropped makes the group
 * wider than the one that was asked for, and more rows change than the count
 * on the page promised.
 *
 * Both editions read the body with this (ADR-0026).
 */

import { DISCOVERY_DOMAINS, type DiscoveryDomain } from './discovery.ts';
import { FAILURE_CATEGORIES, isFailureCategory } from './failure-category.ts';
import { ITEM_KEYS_REQUIRED, keysNamed } from './keep-many.ts';
import type { FailureGroupMatch } from './operating-contract.ts';

/** What was asked of a group, or the refusal it gets, in the one shape of refusals. */
export type FailureGroupAsked =
  | { readonly ok: true; readonly action: 'retry' | 'accept'; readonly match: FailureGroupMatch }
  | {
      readonly ok: false;
      readonly refusal: {
        readonly error: 'unknown_action' | 'unknown_domain' | 'unknown_category' | 'invalid_body' | 'item_keys_required' | 'match_required';
        readonly message: string;
      };
    };

const refused = (
  error: Extract<FailureGroupAsked, { ok: false }>['refusal']['error'],
  message: string,
): FailureGroupAsked => ({ ok: false, refusal: { error, message } });

/** A value as a sentence quotes it: an object need not have any text. */
const quoted = (value: unknown): string => (typeof value === 'object' && value !== null ? '' : String(value));

/** Read a request to decide a whole group of failed items. */
export function failureGroupAsked(body: unknown): FailureGroupAsked {
  const sent = (typeof body === 'object' && body !== null ? body : {}) as {
    readonly action?: unknown;
    readonly domain?: unknown;
    readonly category?: unknown;
    readonly errorContains?: unknown;
    readonly naturalKeyHashes?: unknown;
  };
  const { action, domain, category } = sent;
  if (action !== 'retry' && action !== 'accept') {
    return refused('unknown_action', `Unknown action '${quoted(action ?? '')}'. A group of failed items can be retried or accepted.`);
  }
  if (domain !== undefined && !(DISCOVERY_DOMAINS as readonly unknown[]).includes(domain)) {
    return refused('unknown_domain', `Unknown domain '${quoted(domain)}'. One of ${DISCOVERY_DOMAINS.join(', ')}.`);
  }
  // THE PRODUCT'S OWN GROUPING VOCABULARY (the owner, 2026-09-17: *"why now
  // detail groups that share sumilarities and offer those to pick from to do
  // bulk actions?"*). Held to it rather than passed through: an unknown word
  // would match no row, and a press that silently changes nothing is how
  // somebody concludes the screen is broken.
  if (category !== undefined && !isFailureCategory(category)) {
    return refused('unknown_category', `Unknown category '${quoted(category)}'. One of ${FAILURE_CATEGORIES.join(', ')}.`);
  }
  // A number is a text here: `404` is a part of many an error.
  const errorContains = typeof sent.errorContains === 'number' ? String(sent.errorContains) : sent.errorContains;
  if (errorContains !== undefined && typeof errorContains !== 'string') {
    return refused('invalid_body', 'Send `errorContains` as text, or leave it out. Nothing was changed.');
  }

  const naturalKeyHashes = keysNamed(sent.naturalKeyHashes);
  if (sent.naturalKeyHashes !== undefined && naturalKeyHashes === undefined) return { ok: false, refusal: ITEM_KEYS_REQUIRED };

  // IT MUST NARROW. Not because a retry is dangerous: it writes nothing to
  // anybody's account. But this queue also holds policy refusals, which
  // re-park the moment they are seen again. An unnarrowed press costs a
  // refetch per undecidable item and changes nothing about them, which is not
  // what the person meant by it.
  if (domain === undefined && category === undefined && naturalKeyHashes === undefined && (errorContains === undefined || errorContains === '')) {
    return refused(
      'match_required',
      'A group decision has to say WHICH failures it is for. Send a domain, a category, an ' +
        'errorContains substring, the naturalKeyHashes of the items, or any combination. The queue holds refusals that will not ' +
        'change on a retry, so "all of them" is almost never the intent.',
    );
  }
  return {
    ok: true,
    action,
    match: {
      ...(domain !== undefined ? { domain: domain as DiscoveryDomain } : {}),
      ...(category !== undefined ? { category } : {}),
      ...(errorContains !== undefined ? { errorContains } : {}),
      ...(naturalKeyHashes !== undefined ? { naturalKeyHashes } : {}),
    },
  };
}
