// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Removing a copy this tool wrote, over DAV.
 *
 * Shared by the three DAV target writers because the sequence is identical and the
 * two subtleties are easy to get differently wrong in three places — and a
 * difference between them would be a difference in whether somebody's data is
 * recoverable.
 *
 * SUBTLETY ONE: ownership is checked by the SERVER, in the DELETE itself
 * (workplan 0149 T3). The DELETE carries `If-Match` with the version we
 * recorded, so there is no window between reading the version and deleting,
 * and this is the operation where that window costs the most. It used to be a
 * HEAD and a comparison first, with the DELETE a separate request after it.
 * And a copy with no version recorded, or only a weak one, is not removed at
 * all: there is no way to tell whether somebody changed it (the owner's D1).
 *
 * SUBTLETY TWO: whether a DELETE is recoverable is a property of the SERVER, not
 * of DAV. Nextcloud moves a deleted file to its trashbin and keeps it for a
 * retention window; a plain WebDAV server removes it outright. RFC 4918 §9.6 says
 * nothing either way. So the kind is reported from what we can actually tell, and
 * the honest default is the pessimistic one: claiming `binned` when the bytes are
 * gone would tell an operator their mistake is recoverable when it is not.
 */

import { ifMatchFor, standsByVersion } from './dav-target-version.ts';
import { requestWithDavRetry } from './dav-retry.ts';
import { namesGuests } from '@openmig/shared';
import type { RemovalResult, RemovalKind, StandsAs } from '@openmig/shared';

/**
 * The minimum an HTTP client must do for this helper.
 *
 * Matches the `HttpClient`/`HttpResponse` shape each of the three DAV writers
 * already declares (and the shared one in `dav-http.types.ts`) — `headers` is
 * always present, never optional, because every real implementation normalises
 * it that way before handing a response back.
 */
interface DavRequest {
  method: string;
  url: string;
  headers?: Record<string, string>;
}
interface DavResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

/**
 * Does a DELETE on this URL go to a recoverable bin?
 *
 * True only for Nextcloud's files endpoint, whose trashbin behaviour is
 * documented and which this repo already reads on the source side
 * (`nextcloudTrashbinUrl` in the connectors package — the same convention, matched
 * the same way, deliberately duplicated as one regex rather than made into a
 * cross-package dependency).
 *
 * CALENDAR AND CONTACTS ANSWER FALSE even on Nextcloud. Recent versions do keep a
 * deleted calendar object for a while, but that is version-dependent and this code
 * cannot tell which version it is talking to. Reporting `deleted` when the server
 * may in fact have kept a copy is the safe direction to be wrong in; the reverse
 * would promise a recovery path that might not exist.
 */
export function davDeleteIsRecoverable(url: string): boolean {
  try {
    return /\/dav\/files\/[^/]+/.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

export interface RemoveDavResourceDeps {
  /** Absolute URL of the resource to remove. */
  readonly url: string;
  readonly authorization: string;
  readonly request: (options: DavRequest) => Promise<DavResponse>;
  /**
   * The version we recorded for our copy. Sent as `If-Match`, so the server
   * removes nothing unless it still holds that version. Absent, or weak,
   * nothing is removed and the answer is `unversioned`.
   */
  readonly expectedTargetVersion?: string;
  /**
   * Force the reported kind instead of deriving it from the URL.
   *
   * Used by the calendar and contact writers, which answer `deleted` regardless —
   * see the note on `davDeleteIsRecoverable`.
   */
  readonly kind?: RemovalKind;
  /**
   * The target mails each guest of an event a cancellation when the event is
   * deleted (Cirrux, workplan 0160). Set, the copy is read just before the
   * DELETE, and one that still lists a guest (`namesGuests`) is not removed:
   * the answer is `keptForGuests`. Set only by the calendar writer, and only
   * for such a target.
   */
  readonly keepIfItListsGuests?: boolean;
  /**
   * Go through all of it, answer what would come of it, and send no DELETE (workplan 0190). In the place of the DELETE goes a HEAD, and its version
   * says what `If-Match` would have said. One that proves nothing now is `unversioned`: nobody is promised that such a copy goes.
   */
  readonly onlyLook?: boolean;
  /** How the copy stands there, where the caller asked that a moment ago: then `onlyLook` does not ask it again. */
  readonly stands?: StandsAs;
}

/**
 * A removal needs a resource to remove.
 *
 * Every DAV writer turns its `targetId` into a URL with `buildUrl(targetId)`,
 * and `buildUrl('')` is the COLLECTION — so an empty handle does not fail, it
 * silently aims the DELETE at the whole calendar, address book or folder.
 * Applying one deletion would remove the container and everything in it.
 *
 * That was reachable: `PgLedger` stored `target_ref` double-encoded, so
 * `mapRowToRecord` read `undefined` and handed `''` to every caller, and
 * `apply-deletion.ts` passes that straight to `removeItem`. The storage bug is
 * fixed and migration 0027 repairs the rows, but the guard belongs here too —
 * a handle we do not have must never widen into permission to delete its
 * container (ADR-0024: nothing is removed outside the gated apply path, and
 * certainly not more than was asked for).
 */
export function assertRemovableTargetId(targetId: string, what: string): void {
  if (targetId.trim() === '') {
    throw new Error(
      `Refusing to remove ${what}: the ledger holds no target handle for it. ` +
        'An empty handle would address the collection itself, and deleting a ' +
        'container is never what a single-item removal meant. Nothing was changed.',
    );
  }
}

/** DELETE one DAV resource, refusing if the owner has edited it since. */
export async function removeDavResource(deps: RemoveDavResourceDeps): Promise<RemovalResult> {
  const { url, authorization, request, expectedTargetVersion } = deps;
  const send = (options: DavRequest) => requestWithDavRetry(() => request(options));

  // NO VERSION, NO REMOVAL (workplan 0149 T3, the owner's D1).
  //
  // This used to skip the check when no version was recorded, and remove the
  // copy anyway. That was a row written before versions existed, a row from a
  // server that returns no ETag on PUT, and every row a 412 on create recorded
  // as a copy. With nothing to compare there is no way to tell whether somebody
  // changed the copy since. A weak version is no better: `If-Match` compares
  // strongly, so it could never match (D4).
  const ifMatch = ifMatchFor(expectedTargetVersion);
  if (ifMatch === undefined) return { unversioned: true };

  // A COPY THAT STILL LISTS GUESTS STAYS, at a target that mails them a
  // cancellation for its deletion (workplan 0160, 2026-11-19). Cirrux did for
  // an event deleted in its own screens. Whether it honours `Schedule-Reply`
  // below is not known, and a mail cannot be taken back, so it is not tried.
  // Read just before the DELETE: a guest added after this read changes the
  // version, and the `If-Match` below then removes nothing. Gone already is
  // the answer a DELETE would give. A read that cannot say, a refusal or an
  // answer with no calendar object in it, throws, and nothing is removed.
  if (deps.keepIfItListsGuests) {
    const held = await send({ method: 'GET', url, headers: { Authorization: authorization } });
    if (held.status === 404 || held.status === 410) return { kind: 'deleted', ...(deps.onlyLook ? { gone: true as const } : {}) };
    const answered = held.status >= 200 && held.status < 300;
    if (!answered || !/BEGIN:VCALENDAR/i.test(held.body)) {
      throw new Error(
        `GET ${url} ${answered ? 'answered with no calendar object' : `failed with status ${held.status}`}, ` +
          'so whether the copy lists guests is unknown, and this target mails each guest a cancellation ' +
          'when such a copy is deleted. Nothing was removed.',
      );
    }
    if (namesGuests(held.body)) return { keptForGuests: true };
  }

  const kind = deps.kind ?? (davDeleteIsRecoverable(url) ? 'binned' : 'deleted');
  if (deps.onlyLook) {
    // `identity`, for an Apache in front marks the version of an answer that it compresses (0058 T31).
    const stands =
      deps.stands ??
      standsByVersion(await send({ method: 'HEAD', url, headers: { 'Accept-Encoding': 'identity', Authorization: authorization } }), expectedTargetVersion, url);
    if (stands === 'gone') return { kind: 'deleted', gone: true };
    if (stands === 'changed') return { conflicted: true };
    return stands === 'written' ? { kind } : { unversioned: true };
  }

  const response = await send({
    method: 'DELETE',
    url,
    // Schedule-Reply: F (RFC 6638 §8.1) — this DELETE is a migration's
    // bookkeeping, not a person declining a meeting. On a scheduling server
    // it suppresses the iTIP reply/cancel a bare DELETE can fan out to the
    // organiser and attendees; elsewhere it is an unknown header, ignored
    // (0103 T5, ADR-0043). Belt to the writer's SCHEDULE-AGENT=CLIENT
    // braces: either alone silences an honouring server, and a server
    // honouring neither is T3's measurement to expose.
    //
    // If-Match: the server removes nothing unless it still holds the version
    // we recorded, decided in this request (workplan 0149 T3).
    headers: { Authorization: authorization, 'Schedule-Reply': 'F', 'If-Match': ifMatch },
  });

  // 404/410 mean it is already gone. Reported as a successful removal rather than
  // an error: the end state the owner asked for is the end state that exists, and
  // failing here would leave a queue entry nobody can ever close.
  if (response.status === 404 || response.status === 410) {
    return { kind: 'deleted' };
  }

  // 412: THE OBJECT IS NOT THE ONE WE WROTE — or it is not there at all, since
  // RFC 9110 §13.1.1 evaluates `If-Match` as false with no current
  // representation. One HEAD tells which. Gone keeps today's answer; there
  // means somebody changed it; a HEAD that cannot say throws, and nothing was
  // removed either way.
  if (response.status === 412) {
    const head = await send({ method: 'HEAD', url, headers: { Authorization: authorization } });
    if (head.status === 404 || head.status === 410) return { kind: 'deleted' };
    if (head.status >= 200 && head.status < 300) return { conflicted: true };
    throw new Error(
      `DELETE ${url} was refused with 412, and the HEAD that should say why failed with ` +
        `status ${head.status}. Nothing was removed.`,
    );
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `DELETE ${url} failed with status ${response.status}${response.body ? `: ${response.body.slice(0, 200)}` : ''}`,
    );
  }

  return { kind };
}
