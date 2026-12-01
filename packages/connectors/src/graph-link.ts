// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A link Graph hands back is followed only on the origin the connection was
 * configured with (an outside, read-only check of 2026-12-01, RSK-01 F4 and
 * F18).
 *
 * Graph pages a listing by naming the next page's full address
 * (`@odata.nextLink`), and ends a delta read with the address the next read
 * starts from (`@odata.deltaLink`), which a source stores as its cursor. Every
 * loop that follows one sends the connection's bearer token with the request,
 * and none checked where the address pointed. Nothing could reach that today:
 * the links come only from Graph's own answers over TLS, and undici drops
 * `Authorization` when a redirect leaves the origin. It is held here all the
 * same, in one place every such loop asks, a stored cursor included: a link to
 * any other origin stops that listing, with a sentence that names where it
 * pointed, and is never requested.
 *
 * Compared with the base URL's origin, never with a fixed host, so a national
 * cloud's base (`https://graph.microsoft.us/v1.0`) keeps working, and a
 * test's own base with it.
 */

/** A URL's origin, or undefined when it is not an absolute URL with one. */
function originOf(url: string): string | undefined {
  try {
    const origin = new URL(url).origin;
    // `null` is the origin of a URL that has none to compare, `data:` say.
    return origin === 'null' ? undefined : origin;
  } catch {
    return undefined;
  }
}

/**
 * Why `link` is not followed from a connection whose base URL is `base`, or
 * undefined when it may be: on the same origin. The sentence names the origin
 * and never the link itself, whose query carries a paging token.
 */
export function linkOffOrigin(link: string, base: string): string | undefined {
  const own = originOf(base);
  const pointed = originOf(link);
  if (own !== undefined && pointed === own) return undefined;
  return (
    `Graph answered with a link to ${pointed ?? 'something that is not a URL with an origin'}, not to ` +
    `${own ?? `the base URL (${base})`}, where this connection sends its requests: it was not ` +
    "followed with the connection's token"
  );
}

/**
 * `link`, when it is on the origin of `base`; otherwise a throw that begins
 * with `what` and says where the link pointed. For a listing whose failures
 * are thrown; one that reports them as a value asks `linkOffOrigin`.
 */
export function linkOnOrigin(link: string, base: string, what: string): string {
  const refusal = linkOffOrigin(link, base);
  if (refusal !== undefined) throw new Error(`${what}: ${refusal}.`);
  return link;
}
