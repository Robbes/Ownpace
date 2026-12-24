// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What the two holds share: the platform's (`platform-pause.ts`, migration
 * 0023) and one organisation's (`organisation-hold.ts`, migration 0075). Both
 * are a row an operator begins and ends, with a sentence of their own that is
 * shown as it was typed.
 */

import { HOLD_MESSAGE_MAX } from '@openmig/shared';

/** What an operator typed, as a hold keeps it: trimmed, cut at the longest, and NULL for nothing. */
export function holdMessage(typed: string | undefined): string | null {
  const message = typed?.trim().slice(0, HOLD_MESSAGE_MAX) ?? '';
  return message === '' ? null : message;
}

/**
 * A moment out of a raw statement, as the API sends one: `2026-12-24T03:28:00.123Z`.
 *
 * A raw statement answers a time as PostgreSQL writes it, `2026-12-24
 * 03:28:00.123456+00`: Drizzle takes node-postgres's date parser away for it.
 * That is not the `date-time` the API description promises, and which browsers
 * read it is each browser's own choice, where `new Date` of a time it cannot
 * read is a page that breaks while it says since when we are holding. A value
 * that is no time at all throws, and is never sent as one.
 */
export function isoTime(value: unknown): string {
  return (value instanceof Date ? value : new Date(String(value))).toISOString();
}
