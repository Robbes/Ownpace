// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Minimal WebDAV 207 Multi-Status reader, shared by the DAV target reindexers.
 *
 * Deliberately namespace-prefix agnostic. DAV: is bound to whatever prefix the
 * server likes — SabreDAV/Nextcloud emit `<d:response>`/`<d:href>`, others emit
 * `<D:href>`, some emit no prefix at all. The existing per-writer regexes only
 * matched the literal `D:href`, which silently returns "not found" against a
 * lowercase-prefix server rather than failing. For reindexing, "silently found
 * nothing" is the dangerous answer: it reads as an empty target.
 *
 * This is not a general XML parser and does not try to be. It splits a 207 body
 * into <response> blocks and pulls out the href, the status, and a named child
 * element's text. That is the whole shape these reindexers need, and keeping it
 * small keeps it testable without pulling an XML dependency into the engines
 * package.
 */

import { elementsIn, namesElement, underAddress, type XmlElement, withoutTrailing } from '@openmig/shared';

/** One <response> element of a 207 Multi-Status body. */
export interface MultiStatusResponse {
  /** The (still percent-encoded) href, exactly as the server wrote it. */
  readonly href: string;
  /** The whole <response> block, for pulling further properties out of. */
  readonly xml: string;
}

/** A namespace prefix, `d:`, at the start of a tag. */
const PREFIX = /^[A-Za-z0-9._-]+:/;

/** An opening tag's rest after its name: nothing, or attributes after a space. */
const opensHere = (rest: string): boolean => rest === '' || /^\s/.test(rest);

/**
 * The elements with this local name, ignoring any namespace prefix: as
 * `<(?:p:)?name(?:\s[^>]*)?>([\s\S]*?)<\/(?:p:)?name>` read them, in time linear
 * in the body's length (`elementsIn`, workplan 0163).
 */
function elements(xml: string, localName: string, first: boolean): XmlElement[] {
  return elementsIn(
    xml,
    (tag) => namesElement(tag, localName, PREFIX, opensHere),
    (tag) => tag.startsWith('/') && namesElement(tag.slice(1), localName, PREFIX, (rest) => rest === ''),
    first,
  );
}

/** Split a 207 body into its <response> blocks. */
export function parseMultiStatus(xml: string): MultiStatusResponse[] {
  const out: MultiStatusResponse[] = [];
  for (const { text: block } of elements(xml, 'response', false)) {
    const href = firstElementText(block, 'href');
    if (href === undefined) continue; // a <response> without an href is not addressable
    out.push({ href: href.trim(), xml: block });
  }
  return out;
}

/** Text of the first element with this local name, or undefined. */
export function firstElementText(xml: string, localName: string): string | undefined {
  return elements(xml, localName, true)[0]?.text;
}

/** Does this response describe a collection (a directory / calendar / address book)? */
export function isCollection(responseXml: string): boolean {
  return hasResourceType(responseXml, 'collection');
}

/** Does this response's resourcetype include the given DAV collection kind? */
export function hasResourceType(responseXml: string, localName: string): boolean {
  const resourceType = firstElementText(responseXml, 'resourcetype');
  if (resourceType === undefined) return false;
  // `<(?:p:)?name(?:\s[^>]*)?/?>`, a tag at a time (workplan 0163).
  const tags = resourceType.matchAll(/<([^<>]*)>/g);
  return [...tags].some((m) => namesElement(m[1] ?? '', localName, PREFIX, (rest) => rest === '/' || opensHere(rest)));
}

/**
 * Decode an href into a path, undoing percent-encoding.
 *
 * Servers percent-encode hrefs (`Meeting%20notes.txt`), while the natural keys
 * the ledger stores come from the source connector's decoded paths. Comparing
 * the two without decoding would make every file with a space or non-ASCII
 * character look missing on the target.
 */
export function decodeHref(href: string): string {
  try {
    return decodeURIComponent(href);
  } catch {
    // A malformed escape sequence. Returning the raw href would mis-key the
    // entry; the caller must not treat this as "no such item".
    throw new Error(`Cannot decode DAV href: ${href}`);
  }
}

/**
 * Make an href relative to a base URL's path.
 *
 * Hrefs may be absolute URLs or absolute paths; the writers address everything
 * relative to their own configured endpoint. Returns undefined when the href
 * does not live under the base at all (a server pointing elsewhere).
 *
 * BY ITS NAMES (`underAddress`, 2026-12-30). This decoded the href and not the
 * base, so a base with anything escaped in it held nothing: every file in it
 * was passed over, and the check said that not one had arrived.
 *
 * An absolute href is read as a URL FIRST and decoded after. Decoded first, the
 * reading escaped it again, and a name with a space came out as `Mijn%20map`.
 */
export function hrefRelativeTo(href: string, baseUrl: string): string | undefined {
  const basePath = new URL(baseUrl).pathname;
  const under = underAddress(basePath, /^https?:\/\//i.test(href) ? new URL(href).pathname : href);
  if (under === undefined) return undefined;
  const relative = withoutTrailing(decodeHref(under), '/');
  return withoutTrailing(basePath, '/') === '' ? relative.replace(/^\/+/, '') : relative;
}

/**
 * A server href as a `targetId` — the coordinate system `buildUrl` consumes.
 *
 * `hrefRelativeTo` answers "where does this sit under my base", and says
 * undefined when the href sits nowhere under it. For a COLLECTION that is a
 * question with a safe answer, and the writers drop what is not theirs to
 * read. For an ITEM it is not. A dropped item reads as missing from a target
 * that holds it, and an item keyed by the raw server href reads as present at
 * a path that does not resolve: `buildUrl` prepends the endpoint again, the
 * result carries the DAV prefix twice, and every request built from it 404s.
 * So this throws exactly where `hrefRelativeTo` returns undefined.
 *
 * The leading slash is not cosmetic. The write path records
 * `${calendarId}${filename}`, which carries one, so without it a ledger would
 * hold `/calendars/a.ics` for an item it wrote and `calendars/a.ics` for the
 * same item it adopted — two names for one resource, and a verification pass
 * with no way to see that they match.
 */
export function targetIdRelativeTo(href: string, baseUrl: string): string {
  const relative = hrefRelativeTo(href, baseUrl);
  if (relative === undefined || relative === '') {
    throw new Error(
      `DAV href ${href} is not addressable under ${baseUrl}; refusing to key an item by it.`,
    );
  }
  return `/${relative}`;
}

/**
 * The `getcontentlength` a response reports, as a spreadable `{ sizeBytes }`.
 *
 * Returns `{}` — not `{ sizeBytes: 0 }` — when the server omits the property or
 * sends something unparseable. Zero is a real size, and a fabricated zero would
 * quietly drag `totalBytesTarget` below the source total, which reads as data
 * loss rather than as a gap in measurement.
 */
export function sizeOf(responseXml: string): { sizeBytes?: number } {
  const raw = firstElementText(responseXml, 'getcontentlength');
  if (raw === undefined) return {};
  const parsed = Number(raw.trim());
  return Number.isInteger(parsed) && parsed >= 0 ? { sizeBytes: parsed } : {};
}

/** When a response says that its file last changed (`getlastmodified`), as a spreadable `{ date }`. */
export function dateOf(responseXml: string): { date?: Date } {
  const at = Date.parse(firstElementText(responseXml, 'getlastmodified') ?? '');
  return Number.isNaN(at) ? {} : { date: new Date(at) };
}

/** XML's five predefined entities (XML 1.0 §4.6). */
const NAMED_ENTITIES: Readonly<Record<string, string>> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };

/**
 * Undo XML escaping (and unwrap CDATA) for a text node.
 *
 * `calendar-data` / `address-data` carry an iCalendar or vCard body inside XML,
 * so `&` in a UID arrives as `&amp;` — and some servers wrap the whole body in
 * CDATA instead. Reading the UID without undoing that would key the entry by a
 * string the ledger never stored.
 *
 * ONE PASS, each reference read once (an outside, read-only check of
 * 2026-12-01, RSK-01 F25):
 *
 * - **Both forms of a character reference.** A server may write a CR as
 *   `&#13;` or as `&#xD;`. Only the first was decoded, so on a target writing
 *   the second, `&#xD;` stayed in every card's UID: verification found none
 *   of its cards, and no lookup by UID matched.
 * - **Once.** Entity by entity, `&#38;amp;` became `&amp;` and then `&`. It is
 *   the text `&amp;`.
 * - **A reference to no character stays as it was written**: one past
 *   U+10FFFF, on which `String.fromCodePoint` threw, or a surrogate.
 */
export function unescapeXml(text: string): string {
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(text);
  const raw = cdata ? cdata[1]! : text;
  return raw.replace(
    /&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi,
    (reference: string, hex: string | undefined, decimal: string | undefined, name: string | undefined) => {
      if (name !== undefined) return NAMED_ENTITIES[name.toLowerCase()]!;
      const code = hex !== undefined ? parseInt(hex, 16) : Number(decimal);
      const isCharacter = code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
      return isCharacter ? String.fromCodePoint(code) : reference;
    },
  );
}

/**
 * Pull the UID out of an iCalendar or vCard body.
 *
 * Both formats fold long lines by starting the continuation with a space or tab
 * (RFC 5545 §3.1 / RFC 6350 §3.2), and a UID is easily long enough to be folded
 * by a server that re-serializes what it stored. Unfolding first is what makes
 * this correct rather than usually-correct.
 */
export function extractUid(body: string): string | undefined {
  const unfolded = body.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const match = /^UID(?:;[^:\r\n]*)?:(.*)$/im.exec(unfolded);
  const uid = match?.[1]?.trim();
  return uid && uid.length > 0 ? uid : undefined;
}

/**
 * The href of the one resource in this 207 whose UID is exactly `uid`.
 *
 * THE PER-ITEM EXISTENCE CHECK, WHICH DECIDES CREATE-VS-UPDATE. Both DAV
 * writers had their own copy of this, and both read:
 *
 *     const hrefMatches = response.matchAll(/<D:href>([^<]+)<\/D:href>/g);
 *     for (const match of hrefMatches) {
 *       if (match[1].includes(searchUid)) return match[1];
 *     }
 *
 * Two failures, and this file's own header already names the first: `D:` is
 * whatever prefix the server chose. SabreDAV and Nextcloud emit `<d:href>`,
 * so against the target this product is most often pointed at, that regex
 * matched nothing and every item took the create path. The reindexers were
 * moved onto `parseMultiStatus` for exactly that reason; these two copies sat
 * in the per-item fallback and were not.
 *
 * The second is worse where the first does not bite. A vCard whose UID is
 * `1234` is "found" at `/…/12345.vcf`, because the test was whether the UID
 * appeared ANYWHERE IN THE PATH — and hrefs are frequently the UID plus an
 * extension, which is what made it look like it worked. Adopting the wrong
 * resource means the next write PUTs one person's card over another's.
 *
 * So the answer comes from the DATA, not the path: the response's
 * `address-data` / `calendar-data` (both queries ask for it), unescaped,
 * unfolded, and its UID compared exactly. A CardDAV `text-match` is
 * case-insensitive by default and a CalDAV one has no `match-type` at all
 * (RFC 4791 has no equality option), so the server's answer is a superset and
 * this comparison is what narrows it to one.
 *
 * A response the server sent no data for is NOT a match. That is deliberate
 * and it is the safe direction: an unconfirmed "yes" overwrites somebody's
 * card, an unconfirmed "no" writes a second copy that a person can see and
 * delete.
 *
 * @param dataLocalName `address-data` for CardDAV, `calendar-data` for CalDAV.
 */
export function findHrefByUid(
  body: string,
  uid: string,
  dataLocalName: 'address-data' | 'calendar-data',
): string | undefined {
  for (const item of parseMultiStatus(body)) {
    const data = firstElementText(item.xml, dataLocalName);
    if (data === undefined) continue; // the collection itself, or a propstat that 404'd
    if (extractUid(unescapeXml(data)) !== uid) continue;
    // Decoded, because that is what the collection listing keys by and what
    // the ledger therefore holds; the two must agree or a second pass
    // re-adopts nothing.
    return decodeHref(item.href);
  }
  return undefined;
}
