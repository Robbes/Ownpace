// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHEN AN EMAIL WAS SENT, by its own `Date:` line (0092 T17, 2027-01-01).
 *
 * A Message-ID is meant to be one email's own, and mostly it is. But a scanner or a printer can give every scan the same one. All
 * copies of one email have the same date, in whatever folder or account they lie, and whatever lines the servers that it passed
 * wrote above it. Two scans have not. So the two together say which email it is. Exchange goes by the same two when it looks for
 * doubles, and for this very reason (https://techcommunity.microsoft.com/blog/exchange/how-does-duplicate-detection-work/610180).
 *
 * Said of nothing where the line is not there, or is not a date: then the Message-ID is all there is, as it was before this.
 */
import { headerSection, unfoldedLines } from './mail-headers.ts';

/** A moment in whole seconds since 1970. Read as imapflow reads an ENVELOPE, so that both say the same of one line. */
export function inSeconds(date: Date | string | undefined): number | undefined {
  const at = date instanceof Date ? date.getTime() : Date.parse(date ?? '');
  return Number.isNaN(at) ? undefined : Math.floor(at / 1000);
}

/** The text of the `Date:` line, out of all the lines of a header. Undefined where there is none, or two that do not say the same. */
export function dateLineOf(lines: Iterable<{ readonly name: string; readonly value: string }>): string | undefined {
  const said = new Set<string>();
  for (const { name, value } of lines) if (name.trim().toLowerCase() === 'date') said.add(value.replace(/\s+/g, ' ').trim());
  return said.size === 1 ? [...said][0] : undefined;
}

/** When this message says that it was sent, in seconds since 1970. */
export function readSentAt(rfc822: Uint8Array): number | undefined {
  return inSeconds(dateLineOf(unfoldedLines(headerSection(rfc822))));
}

/**
 * Whether its `Date:` line names a time zone. Without one it is read in the zone of the machine that reads it. That is right
 * for two that are read at one time, and not to be written down for later, when it can be another machine.
 */
export function saysItsTimeZone(rfc822: Uint8Array): boolean {
  return /(?:[+-]\d{4}|\b(?:GMT|UTC?|Z|[ECMP][SD]T))(?: \([^()]*\))?$/i.test(dateLineOf(unfoldedLines(headerSection(rfc822))) ?? '');
}

/** Whether two emails with one Message-ID are not one email: both say when they were sent, and it is not the same moment. */
export function sentAtAnotherMoment(one: number | undefined, other: number | undefined): boolean {
  return one !== undefined && other !== undefined && one !== other;
}
