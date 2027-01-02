// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ADDRESS THE APPLIANCE CANNOT READ IS THE CALLER'S 400 (workplan 0178, A1).
 *
 * Each route here decodes the parts of its path by itself, and
 * `decodeURIComponent` throws on `%` codes that are no text (`%ED`, `%zz`). That
 * ended as *this is a fault in the appliance, not something your input caused*,
 * with a line in its log. So did a NUL (`%00`) in the path or in the query,
 * which Postgres refuses. The hosted edition answers both 400
 * (`undecodable-path.ts`, `unreadable-body.ts`), and so does this, in the same
 * words, before any route is asked.
 *
 * A query is not held to the first rule: `?search=100%` is a text somebody may
 * look for, and `URLSearchParams` reads it as it stands.
 */

import { PATH_UNREADABLE, unstorableRefusal, unstorableText } from '@openmig/shared';

/** Why a request's address cannot be read, or null where it can. */
export function unreadableAddress(
  url: string | undefined,
): { readonly error: string; readonly message: string; readonly messageNl?: string } | null {
  const [path = '', ...query] = (url ?? '').split('?');
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return PATH_UNREADABLE;
  }
  const found = unstorableText(decoded) ?? unstorableText([...new URLSearchParams(query.join('?'))].flat());
  return found === undefined ? null : unstorableRefusal(found);
}
