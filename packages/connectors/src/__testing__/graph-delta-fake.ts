// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FAKE GRAPH THAT KEEPS ITS DELTA FEEDS, AND ANSWERS BY ADDRESS, NEVER BY
 * CALL ORDER.
 *
 * Every feed here is a collection whose changes are numbered, so a test can
 * change it between two passes and see what a stored link reads. The shapes
 * are the ones Microsoft documents
 * (https://learn.microsoft.com/en-us/graph/delta-query-overview and
 * https://learn.microsoft.com/en-us/graph/api/driveitem-delta?view=graph-rest-1.0,
 * read 2026-12-23):
 *
 *  - `{collection}/delta` with no token lists what the collection holds now,
 *    in pages. *"Resources that were deleted before the initial delta query
 *    aren't returned"*, though an `@removed` one *"can be returned in the
 *    initial delta query response"* (`rememberRemoval`);
 *  - with a `$deltatoken` it lists what changed after it: a changed entry
 *    whole, and a removed one as its id and `@removed`, or as `deleted` on a
 *    drive;
 *  - a token in `refused` gets that answer instead (`tokenGone` builds the
 *    documented 410, `graphErrorAnswer` any other).
 *
 * Anything else is a 404 the source has to report.
 */

import type { HttpClient, HttpRequestOptions, HttpResponse } from '../dav-http.types.ts';

export const FAKE_GRAPH_BASE = 'https://graph.microsoft.com/v1.0/me';

type Entry = Readonly<Record<string, unknown>> & { readonly id: string };

interface Feed {
  /** How this collection says an entry is gone: `@removed`, or a drive's `deleted`. */
  readonly saysGone: (reason: string) => Readonly<Record<string, unknown>>;
  seq: number;
  readonly live: Map<string, { readonly entry: Entry; readonly at: number }>;
  readonly gone: Map<string, { readonly at: number; readonly reason: string }>;
  /** Removals a first listing names too (`rememberRemoval`). */
  readonly remembered: Set<string>;
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): HttpResponse {
  const text = JSON.stringify(body);
  return {
    status,
    body: text,
    bodyBytes: new TextEncoder().encode(text),
    headers: { 'content-type': 'application/json', ...headers },
  };
}

/** Graph's error document, with the `innerError` it always sends. */
export function graphErrorAnswer(
  status: number,
  code: string,
  message: string,
  extra: { readonly inner?: string; readonly location?: string } = {},
): HttpResponse {
  return json(
    status,
    { error: { code, message, innerError: { ...(extra.inner ? { code: extra.inner } : {}), 'request-id': 'fake' } } },
    extra.location ? { location: extra.location } : {},
  );
}

export class FakeGraphDelta {
  /** Every address asked for, in order. */
  readonly asked: string[] = [];
  /** What a stored token is answered with instead of its changes, until taken out. */
  readonly refused = new Map<string, HttpResponse>();
  /** Answers of a test's own, by address without its query. */
  readonly routes = new Map<string, HttpResponse>();
  pageSize = 100;
  private readonly feeds = new Map<string, Feed>();

  /** A collection with a delta of its own, at `path` under `/me`. */
  collection(path: string, kind: 'outlook' | 'drive' = 'outlook'): void {
    this.feeds.set(path, {
      saysGone: (reason) => (kind === 'drive' ? { deleted: { state: reason } } : { '@removed': { reason } }),
      seq: 0,
      live: new Map(),
      gone: new Map(),
      remembered: new Set(),
    });
  }

  /** Add an entry, or change one the collection holds. */
  put(path: string, entry: Entry): void {
    const feed = this.feed(path);
    feed.seq += 1;
    feed.gone.delete(entry.id);
    feed.live.set(entry.id, { entry, at: feed.seq });
  }

  /** The entry is deleted at Microsoft. */
  remove(path: string, id: string, reason = 'deleted'): void {
    const feed = this.feed(path);
    feed.seq += 1;
    feed.live.delete(id);
    feed.gone.set(id, { at: feed.seq, reason });
  }

  /** A removal a first listing names as well, which Microsoft says can happen. */
  rememberRemoval(path: string, id: string): void {
    this.remove(path, id);
    this.feed(path).remembered.add(id);
  }

  /** The token the collection's link ends on now, for `refused`. */
  tokenOf(path: string): string {
    return `${path.replace(/\W+/g, '-')}.${this.feed(path).seq}`;
  }

  /** The addresses asked for under `path`'s delta, in order. */
  askedOf(path: string): string[] {
    return this.asked.filter((url) => new URL(url).pathname === new URL(`${FAKE_GRAPH_BASE}${path}/delta`).pathname);
  }

  readonly client: HttpClient = {
    request: (options: HttpRequestOptions) => Promise.resolve(this.answer(options.url, options.method)),
  };

  /** The same Graph for a source that calls `fetch` itself (the drive's). */
  readonly fetch = (input: unknown, init?: { method?: string }): Promise<Response> => {
    const { status, body, headers } = this.answer(String(input), init?.method ?? 'GET');
    return Promise.resolve(new Response(body, { status, headers }));
  };

  private feed(path: string): Feed {
    const feed = this.feeds.get(path);
    if (!feed) throw new Error(`no collection at ${path} in this fake`);
    return feed;
  }

  private answer(address: string, method: string): HttpResponse {
    this.asked.push(address);
    if (method !== 'GET') return graphErrorAnswer(405, 'ErrorInvalidRequest', `not supported: ${method}`);
    const url = new URL(address);
    const route = this.routes.get(`${url.origin}${url.pathname}`);
    if (route) return route;
    const path = decodeURIComponent(url.pathname).replace(new URL(FAKE_GRAPH_BASE).pathname, '');
    const feed = path.endsWith('/delta') ? this.feeds.get(path.slice(0, -'/delta'.length)) : undefined;
    if (!feed) return graphErrorAnswer(404, 'ErrorItemNotFound', 'The specified object was not found in the store.');
    return this.changes(path.slice(0, -'/delta'.length), feed, url);
  }

  private changes(path: string, feed: Feed, url: URL): HttpResponse {
    // `{from}.{upto}.{offset}` on a next page, `{name}.{from}` on a stored link.
    const skip = url.searchParams.get('$skiptoken')?.split('.').map(Number);
    const token = url.searchParams.get('$deltatoken');
    if (token !== null) {
      const refusal = this.refused.get(token);
      if (refusal) return refusal;
    }
    const from = skip ? skip[0]! : token === null || token === '' ? 0 : Number(token.split('.').at(-1));
    const upto = skip ? skip[1]! : feed.seq;
    const offset = skip ? skip[2]! : 0;
    const listed: Array<{ readonly at: number; readonly entry: unknown }> = [
      ...[...feed.live.values()].filter((e) => e.at > from && e.at <= upto),
      ...[...feed.gone]
        .filter(([id, g]) => g.at > from && g.at <= upto && (from > 0 || feed.remembered.has(id)))
        .map(([id, g]) => ({ at: g.at, entry: { id, ...feed.saysGone(g.reason) } })),
    ].sort((a, b) => a.at - b.at);
    const page = listed.slice(offset, offset + this.pageSize).map((e) => e.entry);
    const at = `${FAKE_GRAPH_BASE}${path}/delta`;
    return json(200, {
      value: page,
      ...(offset + this.pageSize < listed.length
        ? { '@odata.nextLink': `${at}?$skiptoken=${from}.${upto}.${offset + this.pageSize}` }
        : { '@odata.deltaLink': `${at}?$deltatoken=${path.replace(/\W+/g, '-')}.${upto}` }),
    });
  }
}

/**
 * *"Delta query can return a response code of `410 Gone` and a `Location`
 * header containing a request URL with an empty `$deltatoken`"*, with the code
 * a collection's kind documents.
 */
export function tokenGone(path: string, code = 'syncStateNotFound'): HttpResponse {
  return graphErrorAnswer(410, code, 'The sync state generation is not found; a full synchronization is needed.', {
    location: `${FAKE_GRAPH_BASE}${path}/delta?$deltatoken=`,
  });
}
