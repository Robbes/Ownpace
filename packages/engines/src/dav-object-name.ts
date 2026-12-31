// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What a copy is called in its calendar or address book.
 */

import { createHash } from 'node:crypto';

/**
 * Its UID, as the standard advises (RFC 4791 §5.3.2) and as every copy has been called.
 *
 * BUT NOT ONE WITH A SLASH IN IT (0058 T13, 2026-12-31). A UID is any text: a whole web
 * address, or base64. As a name that one is a path through folders that are not there, and
 * a real Nextcloud answered *Calendar object not found*. Such an event, task or contact was
 * refused on every pass. A backslash goes out as a slash (the URL standard, for `https`).
 *
 * So that one gets a name of its own, the same each time: a rewrite and a removal must
 * open what was written. No copy can stand under the name it had, so none is passed by.
 */
export function davObjectName(uid: string, ending: 'ics' | 'vcf'): string {
  return `${/[/\\]/.test(uid) ? createHash('sha256').update(uid).digest('hex') : uid}.${ending}`;
}
