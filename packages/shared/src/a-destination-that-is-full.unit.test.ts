// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DESTINATION THAT IS FULL IS NOT A DAY'S LIMIT (2026-12-23).
 *
 * The quota rule had no side. A mailbox or a drive with no room left at the
 * destination answers in the words of a limit (`Quota exceeded`), so it read
 * `quota_exceeded`, whose sentence says *"Copying carries on tomorrow. You do
 * not need to do anything."* and which keeps a migration on its normal pace. Nothing
 * resumes there until somebody makes room. It is `target_full` now, and the
 * limits that do come back by themselves stay `quota_exceeded`, whichever side
 * says so.
 *
 * The messages are the ones our writers make of what a server sends: RFC 5530
 * §3 (`OVERQUOTA`) with Dovecot's own default words, RFC 8620 §5.3
 * (`overQuota`), RFC 4918 §11.5 (507) with the exception Nextcloud answers it
 * with, and Stalwart's answer recorded in `http-rate-limit.ts` for the upload
 * allowance that comes back.
 */

import { describe, expect, it } from 'vitest';
import { classifyFailure } from './failure-category.ts';

/** No room at the destination, in each protocol's words. */
const FULL: ReadonlyArray<readonly [string, string]> = [
  ['IMAP, Dovecot', 'The IMAP server refused: NO [OVERQUOTA] Quota exceeded (mailbox for user is full)'],
  ['IMAP, the code with other words', 'The IMAP server refused: NO [OVERQUOTA] Not enough disk space'],
  ['JMAP mail', 'Failed to import email: overQuota - Unknown error'],
  ['JMAP mail, in the words of a limit', 'Failed to import email: overQuota - Account quota exceeded.'],
  ['JMAP contacts', 'ContactCard/set refused 5d1c: overQuota'],
  ['a JMAP mailbox that could not be made', 'Failed to create mailbox: {"new":{"type":"overQuota"}}'],
  [
    'WebDAV, Nextcloud',
    'PUT failed for /Photos/a.jpg with status 507: Sabre\\DAV\\Exception\\InsufficientStorage — ' +
      'Insufficient space in /Photos, 5242880 required, 1024 available',
  ],
  ['WebDAV, the status alone', 'PUT failed for /Photos/a.jpg with status 507: '],
  ['a folder that could not be made', 'MKCOL failed for /Photos with status 507: '],
  ['by its reason phrase', '507 Insufficient Storage'],
  ['in plain words', 'APPEND failed: mailbox full'],
  ['in plain words, as a sentence', 'NO Mailbox is full'],
  // A number that is no status, beside the words of a quota.
  ['a size that reads as a 429', 'Failed to import email: overQuota - 429 of 400 MB used: quota exceeded'],
];

/** A limit for a time: it comes back by itself, at either end. */
const COMES_BACK: ReadonlyArray<readonly [string, string]> = [
  // The same status and the same title a full account could have; the 429 is
  // what says "in a given time" (RFC 6585 §4).
  [
    "Stalwart's allowance for uploads",
    'Blob upload failed: HTTP 429 - {"type":"about:blank","status":429,"title":"Quota exceeded",' +
      '"detail":"You have exceeded the blob upload quota of 1000 files or 50000000 bytes."}',
  ],
  // JSON has no order: the same answer with its title first.
  ['the same, its title before its status', 'Blob upload failed: {"title":"Quota exceeded","status":429}'],
  // RFC 5530's code, for a limit on traffic and not on room.
  [
    "Gmail's daily limit on IMAP",
    'The IMAP server refused: NO [OVERQUOTA] Account exceeded command or bandwidth limits. (Failure)',
  ],
  ['a day’s ceiling, in words', 'daily limit exceeded for this account, try again tomorrow'],
  ["this product's own ceiling", 'refusing to start: this pass would exceed the 2500 MB bytes per day ceiling'],
];

describe('no room at the destination', () => {
  it.each(FULL)('%s', (_what, message) => {
    expect(classifyFailure(message, 'target')).toBe('target_full');
  });

  it.each(FULL)('%s: never the destination when the source threw it', (_what, message) => {
    expect(['quota_exceeded', 'source_refused']).toContain(classifyFailure(message, 'source'));
  });
});

describe('a limit that comes back by itself', () => {
  it.each(COMES_BACK)('%s, at either end', (_what, message) => {
    for (const side of ['target', 'source', undefined] as const) {
      expect(classifyFailure(message, side)).toBe('quota_exceeded');
    }
  });
});

describe('a quota with no side on record', () => {
  it('reads as it did, a limit that comes back: nothing says it is the destination’s room', () => {
    expect(classifyFailure('Quota exceeded')).toBe('quota_exceeded');
    expect(classifyFailure('quotaExceeded: the project is over quota')).toBe('quota_exceeded');
  });
});

describe('an answer of any length', () => {
  // A refusal can carry a server's whole body. One that repeats the status and
  // never names a quota is read in a time that grows with its length, not with
  // its square: fifteen seconds for this one, with a pattern that looked for
  // the quota again after every status.
  it('is read in linear time', () => {
    const body = 'HTTP 429 '.repeat(60_000);
    const began = performance.now();
    expect(classifyFailure(body, 'target')).toBe('rate_limited');
    // Far above the milliseconds it takes, and far below the seconds it took.
    expect(performance.now() - began).toBeLessThan(1500);
  });
});

describe('what only looks like it', () => {
  it.each([
    ['a size', 'the archive part of 507 KB came back empty', 'unknown'],
    ['a file named after it', 'could not read quota.xlsx', 'unknown'],
    ['a permission', 'insufficient permission on /Photos', 'target_refused'],
    ['a server over its own capacity', 'the service is over capacity', 'target_refused'],
  ])('%s', (_what, message, category) => {
    expect(classifyFailure(message, 'target')).toBe(category);
  });
});
