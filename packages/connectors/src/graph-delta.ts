// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DELTA LINK GRAPH NO LONGER TAKES IS DROPPED, AND ITS COLLECTION READ FROM
 * THE BEGINNING, ONCE (2026-12-23).
 *
 * The contacts, mail and files sources store the `@odata.deltaLink` a reading
 * ended on, and start the next one from it. Microsoft can stop taking it at
 * any time (https://learn.microsoft.com/en-us/graph/delta-query-overview, read
 * 2026-12-23): a `410 Gone` *"is an indication that the application must
 * restart with a full synchronization"*, and an expired token is answered with
 * *"a 40X-series error with error codes such as syncStateNotFound"*. A drive
 * says 410 with a `resync…` code
 * (https://learn.microsoft.com/en-us/graph/api/driveitem-delta?view=graph-rest-1.0).
 *
 * Every source threw on that as on any refusal and the link stayed stored, so
 * each later pass asked with the same one, and that folder or drive was never
 * read again. Now it goes as it does for the sync token of a calendar server
 * (`syncCollection` in `caldav-source.ts`): the source reads the collection
 * whole in the same pass and hands back the link that reading ended on. The
 * pass is told nothing else, and concludes nothing else:
 *
 *  - what was copied already is found in the ledger, and is not copied again;
 *  - what is not listed is not taken as deleted. Contacts and mail never count
 *    an absence, and files only on a pass that held no cursor at all;
 *  - what was deleted while the link was dead is therefore not reported. It is
 *    in no answer Graph still gives.
 *
 * Refused from the beginning as well, the listing throws as it did, the link
 * stays, and the next pass tries both again.
 *
 * The `Location` a 410 carries is not followed. It names *"a request URL with
 * an empty $deltatoken (same as the initial query)"*, and that is the address
 * each source starts from by itself, with the fields it asks for.
 */

import { log, type SyncCursor } from '@openmig/shared';
import { graphFailure } from './graph-refusal.ts';

/** Graph's codes for a token it no longer takes, a drive's `resync…` ones included. */
const ABOUT_THE_TOKEN = /^(?:syncStateNotFound|resync\w+)$/i;

/** Every code in Graph's error document: the more specific ones are nested in `innererror`. */
function codesIn(body: string): string[] {
  let level: unknown;
  try {
    level = (JSON.parse(body) as { error?: unknown } | null)?.error;
  } catch {
    return [];
  }
  const codes: string[] = [];
  while (typeof level === 'object' && level !== null && codes.length < 8) {
    const { code, innerError, innererror } = level as Record<string, unknown>;
    if (typeof code === 'string') codes.push(code);
    level = innerError ?? innererror;
  }
  return codes;
}

/**
 * Whether an answer says the link it was asked with is the trouble.
 *
 * A stored link goes back exactly as Graph gave it, so a 400 is about the
 * token in it, and a 404 says what it names is gone, as a mail folder deleted
 * and made again under its old name is. Any other 4xx says so by its code. A
 * refusal of the account or a limit (401, 403, 429) and an outage do not.
 */
function refusesTheLink(response: { readonly status: number; readonly body: string }): boolean {
  if (response.status === 410 || response.status === 400 || response.status === 404) return true;
  return response.status > 400 && response.status < 500 && codesIn(response.body).some((code) => ABOUT_THE_TOKEN.test(code));
}

/** A delta request Graph refused because of the link it was sent. */
class DeltaLinkRefused extends Error {
  /** The status and Graph's codes, for the log. */
  readonly answer: string;
  constructor(message: string, answer: string) {
    super(message);
    this.answer = answer;
  }
}

/** The error for a delta request Graph did not answer with 200, in the words every Graph refusal has. */
export function deltaFailure(
  what: string,
  response: { readonly status: number; readonly body: string },
  face: { readonly face: string; readonly scope: string },
): Error {
  const message = graphFailure(what, response, face);
  if (!refusesTheLink(response)) return new Error(message);
  return new DeltaLinkRefused(message, [response.status, ...codesIn(response.body)].join(' '));
}

/**
 * What changed since a stored link, by `read`; or undefined when Graph refused
 * the link, and the caller reads the collection from the beginning. Any other
 * failure is thrown.
 */
export async function sinceTheLink<T>(face: string, read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read();
  } catch (err) {
    if (!(err instanceof DeltaLinkRefused)) throw err;
    log.warn(
      `[graph] ${face}: Graph refused the delta link a collection was last read up to (${err.answer}), so the ` +
        'link is dropped and the collection is read from the beginning, once. Deletions made since that link ' +
        'may not be reported.',
    );
    return undefined;
  }
}

/**
 * A listing read from the beginning for a pass that held a cursor.
 *
 * When it saw nothing it hands back an empty cursor, which claims nothing. The
 * pass keeps no cursor from a FIRST reading that saw nothing
 * (`firstReadSawNothing` in `domain-sync.ts`), because a link stored over an
 * answer that was wrong says "nothing here" for good. This is such a reading,
 * and the pass cannot tell: it held a cursor. What counts as seen is what counts
 * there, an item it found and could not read among it.
 */
export function fromTheBeginning<
  T extends {
    readonly items: ReadonlyArray<unknown>;
    readonly removed?: ReadonlyArray<string>;
    readonly unreadable?: number;
    readonly listedElsewhere?: number;
    readonly nextCursor: SyncCursor;
  },
>(listing: T): T {
  const saw =
    listing.items.length + (listing.removed?.length ?? 0) + (listing.unreadable ?? 0) + (listing.listedElsewhere ?? 0);
  return saw > 0 ? listing : { ...listing, nextCursor: { value: '' } };
}
