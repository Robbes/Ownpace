// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A COUNT THAT READS LIKE A REFUSAL (workplan 0006 §AD, an outside, read-only
 * check read on 2026-12-20).
 *
 * The last rule of `classifyFailure` reads a refusal, `target_refused`, or
 * `source_refused` when the source sent it. It matched 403, 409, 412, 422 and
 * 507 as bare numbers, though the same rule refuses a bare 500 for exactly
 * this reason ("500 MB"): a count, a size or a file's name read as the
 * destination saying no. Being last, it only ever relabelled what would read
 * `unknown`, and both need a person, so no retry was paced differently; but
 * the remedy shown was the wrong one.
 *
 * Those numbers now count only as a status, in the words this codebase writes
 * one with (`with status 412`, `HTTP 412`, `answered 403`, `Drive API 403
 * for`, `(403):`, `(MKCOL 403);`), or by their reason phrase (`412
 * Precondition Failed`). A 507 is read the same way, and since 2026-12-23 as a
 * destination that is full (`target_full`).
 */

import { describe, it, expect } from 'vitest';
import { classifyFailure } from './failure-category.ts';

describe('a number that is not a status is not a refusal', () => {
  it.each([
    ['a count — the finding', 'copied 412 of 900, then the connection closed'],
    ["a file's name", 'could not read invoice-409.pdf'],
    ['a copy numbered by a file manager', 'nothing came back for scan (403).png'],
    ['a size', 'the archive part of 507 KB came back empty'],
    ['an item number', 'item 422 stopped half way'],
  ])('%s', (_what, message) => {
    expect(classifyFailure(message)).toBe('unknown');
    expect(classifyFailure(message, 'source')).toBe('unknown');
  });
});

describe('a status still is, in every way this codebase writes one', () => {
  it.each([
    ['its reason phrase', '403 Forbidden'],
    ['"with status"', 'PROPPATCH failed for /calendars/anna/work/ with status 412'],
    ['"HTTP"', 'The target could not say whether 7.ics is still there (HTTP 409).'],
    ['HTTP with its version', 'HTTP/1.1 422 from the target'],
    ['"answered"', 'OCS answered 403: the share could not be made'],
    ["an API's own word", 'Box API 409 for https://api.box.com/2.0/folders/0/items: item_name_in_use'],
    ['in parentheses, before a colon', 'Dropbox refused the export of "notes.paper" as markdown (409): too_large'],
    ['beside the method that was refused', '[carddav] no address book can be made for Friends (MKCOL 409); left for later'],
    ["422's reason phrase", '422 Unprocessable Content'],
  ])('%s', (_what, message) => {
    expect(classifyFailure(message)).toBe('target_refused');
    expect(classifyFailure(message, 'source')).toBe('source_refused');
  });

  it.each([
    ['"with status"', 'PUT failed for /Photos/a.jpg with status 507: '],
    ['"HTTP"', 'JMAP Email/import failed: HTTP 507 - about:blank'],
    ['beside the method that was refused', '[carddav] no address book can be made for Friends (MKCOL 507); left for later'],
    ['its reason phrase', '507 Insufficient Storage'],
  ])('a 507 as a destination that is full: %s', (_what, message) => {
    expect(classifyFailure(message)).toBe('target_full');
    expect(classifyFailure(message, 'source')).toBe('source_refused');
  });
});
