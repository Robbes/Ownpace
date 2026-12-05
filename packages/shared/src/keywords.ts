// Copyright 2026 The Ownpace authors (Apache-2.0)
import type { MailKeyword } from './mail.ts';

/**
 * Map IMAP system flags (RFC 3501) to the JMAP keywords we model, and back.
 * Our `MailKeyword` values ARE the JMAP keyword names ($seen/$flagged/$draft/$answered).
 */
const IMAP_FLAG_TO_KEYWORD: Readonly<Record<string, MailKeyword>> = {
  '\\Seen': '$seen',
  '\\Flagged': '$flagged',
  '\\Draft': '$draft',
  '\\Answered': '$answered',
  $Forwarded: '$forwarded',
  $Junk: '$junk',
  $NotJunk: '$notjunk',
};

const KEYWORD_TO_IMAP_FLAG: Readonly<Record<MailKeyword, string>> = {
  $seen: '\\Seen',
  $flagged: '\\Flagged',
  $draft: '\\Draft',
  $answered: '\\Answered',
  $forwarded: '$Forwarded',
  $junk: '$Junk',
  $notjunk: '$NotJunk',
};

/** IMAP system flag (e.g. "\\Seen") -> JMAP keyword, or undefined if we don't model it. */
export function imapFlagToKeyword(flag: string): MailKeyword | undefined {
  return IMAP_FLAG_TO_KEYWORD[flag];
}

/** JMAP keyword -> IMAP system flag (e.g. "$seen" -> "\\Seen"). */
export function keywordToImapFlag(keyword: MailKeyword): string {
  return KEYWORD_TO_IMAP_FLAG[keyword];
}

/** Map a set of IMAP flags to modeled keywords (unmodeled flags dropped, de-duplicated, stable order). */
export function imapFlagsToKeywords(flags: Iterable<string>): MailKeyword[] {
  const out = new Set<MailKeyword>();
  for (const f of flags) {
    const k = imapFlagToKeyword(f);
    if (k) out.add(k);
  }
  return [...out];
}

// ---------------------------------------------------------------------------
// Kept in step (workplan 0171 §5.3)
// ---------------------------------------------------------------------------

/** Every keyword a message carries across, in one order: `MailKeyword`'s. */
export const CARRIED_KEYWORDS: ReadonlyArray<MailKeyword> = [
  '$seen',
  '$flagged',
  '$draft',
  '$answered',
  '$forwarded',
  '$junk',
  '$notjunk',
];

const CARRIED = new Set<string>(CARRIED_KEYWORDS);

/** The keywords the ledger records for a message, after this prefix. */
const KEYWORD_VERSION_PREFIX = 'kw:';

/**
 * What the ledger keeps of a message's keywords: `kw:` and the sorted
 * keywords joined by a space, in `item_ledger.source_version` (workplan 0171
 * §5.3). `kw:` alone is a message with none: unread, unflagged. Sorted and
 * de-duplicated, so the same keywords make the same text whatever order a
 * source lists them in; only the keywords carried across count.
 */
export function keywordVersion(keywords: Iterable<string>): string {
  const kept = [...new Set([...keywords].filter((k) => CARRIED.has(k)))].sort();
  return `${KEYWORD_VERSION_PREFIX}${kept.join(' ')}`;
}

/**
 * The keywords a `keywordVersion` names, or `undefined` when the text is not
 * one (a row that predates 0171, or another data type's version).
 */
export function keywordsOfVersion(version: string | undefined): MailKeyword[] | undefined {
  if (version === undefined || !version.startsWith(KEYWORD_VERSION_PREFIX)) return undefined;
  const rest = version.slice(KEYWORD_VERSION_PREFIX.length);
  if (rest === '') return [];
  return rest.split(' ').filter((k): k is MailKeyword => CARRIED.has(k));
}

/** What a destination is asked to change: these keywords set, those taken off. */
export interface KeywordChange {
  readonly add: ReadonlyArray<MailKeyword>;
  readonly remove: ReadonlyArray<MailKeyword>;
}

/**
 * The source's change since the keywords last written, as a difference
 * (workplan 0171 §5.3): what is new is added, what went is removed, and a
 * keyword in neither is not named at all, so whatever the person did to it at
 * the destination stays as they left it.
 */
export function keywordDifference(written: Iterable<string>, now: Iterable<string>): KeywordChange {
  const before = new Set([...written].filter((k) => CARRIED.has(k)));
  const after = new Set([...now].filter((k) => CARRIED.has(k)));
  return {
    add: CARRIED_KEYWORDS.filter((k) => after.has(k) && !before.has(k)),
    remove: CARRIED_KEYWORDS.filter((k) => before.has(k) && !after.has(k)),
  };
}

/**
 * The source's keywords as a whole set, for a copy whose last written keywords
 * were never recorded (every mail row before 0171): each keyword carried
 * across is set or taken off as the source has it. Keywords this product does
 * not carry are not named, so they stay as they are.
 */
export function wholeKeywordSet(now: Iterable<string>): KeywordChange {
  const after = new Set([...now].filter((k) => CARRIED.has(k)));
  return {
    add: CARRIED_KEYWORDS.filter((k) => after.has(k)),
    remove: CARRIED_KEYWORDS.filter((k) => !after.has(k)),
  };
}

/** Nothing to change. */
export function isNoKeywordChange(change: KeywordChange): boolean {
  return change.add.length === 0 && change.remove.length === 0;
}
