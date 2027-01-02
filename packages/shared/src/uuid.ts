// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ID THAT IS NO UUID NAMES NO ROW (workplan 0178, the owner's answer A1 of
 * 2026-11-26).
 *
 * Every row here is known by a `uuid`, and Postgres refuses a question about
 * anything else. So both editions look at an id before they ask, and answer as
 * for a row that is not there.
 */

/** A UUID as Postgres writes one: 8-4-4-4-12 hexadecimal digits, in either case. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/** What the answer says. A wrong id and one that is no id get the same one. */
export const NOTHING_BY_THAT_ID = 'There is nothing here by that id.';
