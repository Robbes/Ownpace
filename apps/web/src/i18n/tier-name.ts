// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PLAN'S NAME IN THE PAGE'S LANGUAGE (workplan 0180 T6).
 *
 * The owner decided on 2026-11-24: Dutch names in Dutch copy, Gratis, Klein,
 * Middel and Groot; the ids (`free`, `small`, `medium`, `large`) and the
 * English names stay. The server names a plan by its id and in English
 * (`name`); a page says it in its own language, by the id, in the same four
 * words the request form offers (`access.tier.*`, the owner's decisions of
 * 2026-11-26). An id the page does not know, which no screen should meet, is
 * said as the server named it rather than left out.
 */

import type { StringKey } from './strings.ts';

const KEY: Readonly<Record<string, StringKey>> = {
  free: 'access.tier.free',
  small: 'access.tier.small',
  medium: 'access.tier.medium',
  large: 'access.tier.large',
};

export function tierName(t: (key: StringKey) => string, tier: { readonly id: string; readonly name: string }): string {
  const key = KEY[tier.id];
  return key ? t(key) : tier.name;
}
