// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE HEADER LINES THE LIST OF WHO WRITES IS READ FROM (workplan 0188 §2.2,
 * T1; ADR-0056).
 *
 * The list of who writes to a mailbox (*Abonnementen/diensten*) is made from
 * a written list of header lines and from nothing else of a message: never
 * its text, its subject or its attachments. This module is that list of
 * names, and the reading of each line's value. It is pure: strings in, facts
 * out, no network and no clock, so every rule can be held against a line a
 * person can look up in their own mail.
 *
 * ## The names
 *
 * `HEADER_LINES_READ` is the whole list. A line that no rule here reads is
 * not on it, so it is never fetched (ADR-0056: *header lines only, by a
 * written list*). The owner's outline also named `Sender`, `Reply-To`, `To`,
 * `Delivered-To` and `DKIM-Signature`; no rule uses them yet, and adding one
 * is adding its name here (0188 §11 A10).
 *
 * ## A link is what its sender typed
 *
 * `List-Unsubscribe` comes from whoever sent the message. So a URI is kept
 * only when it is `https:` or `mailto:`, and every other scheme is refused,
 * `http:` among them (RFC 2369: a comma-separated list of URIs in angle
 * brackets; what stands outside the brackets is comment). An `https:` link
 * must name a host by a name, with no user or password in it and on the
 * default port, and is at most `LINK_MAX_LENGTH` characters. A `mailto:`
 * keeps one address, and of its parameters only `subject` and `body`, cut
 * short and with control characters removed. Nothing here ever opens a link:
 * the first version sends nothing (0188 §10 D5).
 *
 * ## Who confirmed the sender
 *
 * A name in `From` is whatever the sender typed too. The old provider's own
 * verdict is the TOPMOST `Authentication-Results` line: a receiving server
 * writes its line above any that came with the message. `providerVerdict`
 * reads that one line for `dkim=pass` and `dmarc=pass`, the domains they were
 * given for, and who stamped it; `confirmsFrom` says whether that is the
 * `From` domain. Microsoft writes the line without a server name in front, so
 * a first part that already holds a verdict is read as one, stamped by the
 * empty name. A provider that writes no such line leaves a sender's own on
 * top, so a line counts only from the server that stamps most of the
 * mailbox's mail (`stampOf`). A line with a quote in it confirms nothing.
 */

import { isAddress } from './address-forms.ts';
import { decodeEncodedWords } from './mail-subject.ts';
import { cutTo, shortened } from './whole-characters.ts';

/** One header line of a message: its name as written, and its value unfolded. */
export interface HeaderLine {
  readonly name: string;
  readonly value: string;
}

/**
 * Every header line the list is read from, and no other (0188 §2.2). The
 * sources fetch exactly these names (`readHeaderLines`), and Graph's answer,
 * which cannot be narrowed, is cut to them before anything else sees it.
 */
export const HEADER_LINES_READ = [
  'From',
  'Date',
  'List-Id',
  'List-Unsubscribe',
  'List-Unsubscribe-Post',
  'Precedence',
  'Auto-Submitted',
  'Feedback-ID',
  'Authentication-Results',
] as const;

/** A link is refused past this length: no honest unsubscribe link needs more. */
export const LINK_MAX_LENGTH = 2000;
/** A `mailto:` draft's subject and body are cut to these lengths. */
export const MAILTO_SUBJECT_MAX_LENGTH = 200;
export const MAILTO_BODY_MAX_LENGTH = 500;
/** A name shown beside a domain is cut to this length. */
export const SENDER_DISPLAY_MAX_LENGTH = 80;
/** A list's identifier is at most this long (RFC 2919). */
export const LIST_ID_MAX_LENGTH = 255;
/** At most this many URIs of one `List-Unsubscribe` are looked at. */
const URIS_LOOKED_AT = 8;

const CONTROL_CHARACTERS = /\p{Cc}/gu;

/** A header name in ASCII lower case: field names are ASCII (RFC 5322 §3.6.8). */
function lower(name: string): string {
  return name.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/**
 * The header lines of a block of header text, in order, duplicates kept,
 * each value unfolded and trimmed. A line with no colon is passed over. The
 * block ends at the first blank line, as a message's header section does.
 */
export function headerLinesOf(section: string): HeaderLine[] {
  const end = /\r?\n\r?\n/.exec(section);
  const block = end === null ? section : section.slice(0, end.index);
  const unfolded = block.replace(/\r?\n[ \t]+/g, ' ');
  const lines: HeaderLine[] = [];
  for (const line of unfolded.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const name = line.slice(0, colon).trim();
    if (name === '' || /\s/.test(name)) continue;
    lines.push({ name, value: line.slice(colon + 1).trim() });
  }
  return lines;
}

/**
 * Only the lines whose name is on the list, in their order. What a source
 * hands over beyond the list (Graph hands over every line) ends here.
 */
export function onlyTheLinesRead(
  lines: ReadonlyArray<HeaderLine>,
  names: ReadonlyArray<string> = HEADER_LINES_READ,
): HeaderLine[] {
  const wanted = new Set(names.map(lower));
  return lines.filter((line) => wanted.has(lower(line.name))).map(({ name, value }) => ({ name, value }));
}

/** The first line of that name, case-insensitively, or undefined when absent or empty. */
export function firstLine(lines: ReadonlyArray<HeaderLine>, name: string): string | undefined {
  const wanted = lower(name);
  for (const line of lines) {
    if (lower(line.name) !== wanted) continue;
    const value = line.value.trim();
    return value === '' ? undefined : value;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// From
// ---------------------------------------------------------------------------

/** Who a `From` line names: the address in lower case, and the name beside it if any. */
export interface FromLine {
  readonly address: string;
  readonly domain: string;
  /** The local part, before the `@`, lower case. */
  readonly local: string;
  readonly name?: string;
}

/**
 * A name as it may be shown: encoded words decoded, control characters gone,
 * white space collapsed, quotes taken off, cut to `SENDER_DISPLAY_MAX_LENGTH`.
 * Undefined when nothing is left. It is only ever shown beside the domain.
 */
export function shownName(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  let name = (decodeEncodedWords(raw) ?? '').replace(CONTROL_CHARACTERS, ' ').replace(/\s+/g, ' ').trim();
  name = name.replace(/^"(.*)"$/, '$1').replace(/\\(.)/g, '$1').trim();
  if (name === '') return undefined;
  return shortened(name, SENDER_DISPLAY_MAX_LENGTH);
}

/**
 * The address a `From` line names, and the name written beside it. The
 * address in angle brackets where there is one (the last pair, since a quoted
 * name may hold a `<`), else the first word with an `@`. Null when the line
 * names no address.
 */
export function fromLineOf(value: string | undefined): FromLine | null {
  if (value === undefined) return null;
  const withoutComments = value.replace(/\([^()]*\)/g, ' ');
  let address: string | undefined;
  let rawName: string | undefined;
  const open = withoutComments.lastIndexOf('<');
  const close = withoutComments.indexOf('>', open + 1);
  if (open !== -1 && close !== -1) {
    address = withoutComments.slice(open + 1, close).trim();
    rawName = withoutComments.slice(0, open);
  } else {
    address = withoutComments.split(/[\s,;]+/).find((word) => word.includes('@'));
  }
  if (address === undefined) return null;
  address = address.toLowerCase();
  if (!isAddress(address)) return null;
  const at = address.lastIndexOf('@');
  const name = shownName(rawName);
  return {
    address,
    local: address.slice(0, at),
    domain: address.slice(at + 1),
    ...(name !== undefined && !name.includes('@') ? { name } : {}),
  };
}

// ---------------------------------------------------------------------------
// List-Id
// ---------------------------------------------------------------------------

/** A list's own name for itself: its identifier, lower case, and the phrase before it. */
export interface ListIdLine {
  readonly id: string;
  readonly phrase?: string;
}

/** What an identifier is written with: the characters of a dotted name (RFC 2919). */
const LIST_ID = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)+$/;

/**
 * A `List-Id` line's identifier: what stands in the last angle brackets, or
 * the whole value when it is one word. Labels joined by dots, at most
 * `LIST_ID_MAX_LENGTH` characters; anything else is no identifier.
 */
export function listIdOf(value: string | undefined): ListIdLine | null {
  if (value === undefined) return null;
  const open = value.lastIndexOf('<');
  const close = value.indexOf('>', open + 1);
  let id: string;
  let rawPhrase: string | undefined;
  if (open !== -1 && close !== -1) {
    id = value.slice(open + 1, close);
    rawPhrase = value.slice(0, open);
  } else {
    id = value;
  }
  id = id.trim().toLowerCase();
  if (id.length === 0 || id.length > LIST_ID_MAX_LENGTH || !LIST_ID.test(id)) return null;
  const phrase = shownName(rawPhrase);
  return { id, ...(phrase !== undefined ? { phrase } : {}) };
}

// ---------------------------------------------------------------------------
// List-Unsubscribe
// ---------------------------------------------------------------------------

/** One way a message offers to unsubscribe: a link, or a mail. */
export type UnsubscribeWay =
  | { readonly kind: 'https'; readonly url: string; readonly host: string }
  | { readonly kind: 'mailto'; readonly address: string; readonly subject?: string; readonly body?: string };

/** A host written as a name: labels of letters, digits and hyphens, with a dot, and not an address. */
function isAHostName(host: string): boolean {
  if (host.length === 0 || host.length > 253) return false;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return false;
  // Four numbers with dots between are an address, however a URL parser took them.
  return !/^[0-9.]+$/.test(host);
}

function httpsWay(uri: string): UnsubscribeWay | null {
  if (uri.length > LINK_MAX_LENGTH) return null;
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username !== '' || url.password !== '') return null;
  if (url.port !== '') return null;
  if (!isAHostName(url.hostname)) return null;
  if (url.href.length > LINK_MAX_LENGTH) return null;
  return { kind: 'https', url: url.href, host: url.hostname };
}

/** A percent-encoded value decoded, control characters removed, cut to a length; undefined when unreadable or empty. */
function draftText(encoded: string, max: number): string | undefined {
  let text: string;
  try {
    // A `+` is a plus here (RFC 6068), never a space: an unsubscribe token keeps its own.
    text = decodeURIComponent(encoded);
  } catch {
    return undefined;
  }
  text = text.replace(CONTROL_CHARACTERS, ' ').replace(/\s+/g, ' ').trim();
  if (text === '') return undefined;
  // A stranger wrote it, and `mailtoHref` cannot encode half a character.
  return cutTo(text, max);
}

function mailtoWay(uri: string): UnsubscribeWay | null {
  if (uri.length > LINK_MAX_LENGTH) return null;
  const rest = uri.slice('mailto:'.length);
  const question = rest.indexOf('?');
  const to = question === -1 ? rest : rest.slice(0, question);
  let address: string;
  try {
    address = decodeURIComponent(to).trim().toLowerCase();
  } catch {
    return null;
  }
  // One address only: a draft to several would write to somebody the line did not show.
  if (address.includes(',') || !isAddress(address)) return null;
  let subject: string | undefined;
  let body: string | undefined;
  if (question !== -1) {
    for (const pair of rest.slice(question + 1).split('&')) {
      const equals = pair.indexOf('=');
      if (equals === -1) continue;
      const key = pair.slice(0, equals).toLowerCase();
      const value = pair.slice(equals + 1);
      if (key === 'subject' && subject === undefined) subject = draftText(value, MAILTO_SUBJECT_MAX_LENGTH);
      if (key === 'body' && body === undefined) body = draftText(value, MAILTO_BODY_MAX_LENGTH);
    }
  }
  return {
    kind: 'mailto',
    address,
    ...(subject !== undefined ? { subject } : {}),
    ...(body !== undefined ? { body } : {}),
  };
}

/**
 * The ways a `List-Unsubscribe` line offers, in the line's own order: each
 * URI in angle brackets that is an `https:` link or a `mailto:` this module
 * accepts. Every other scheme is refused, and so is what stands outside the
 * brackets. White space inside a pair of brackets is dropped, as RFC 2369
 * asks of a client. A way named twice is answered once.
 */
export function unsubscribeWays(value: string | undefined): UnsubscribeWay[] {
  if (value === undefined) return [];
  const ways: UnsubscribeWay[] = [];
  const seen = new Set<string>();
  const inBrackets = /<([^<>]*)>/g;
  let looked = 0;
  for (let m = inBrackets.exec(value); m !== null && looked < URIS_LOOKED_AT; m = inBrackets.exec(value)) {
    looked += 1;
    const uri = m[1]!.replace(/\s+/g, '');
    const scheme = uri.slice(0, uri.indexOf(':') + 1).toLowerCase();
    const way = scheme === 'https:' ? httpsWay(uri) : scheme === 'mailto:' ? mailtoWay(uri) : null;
    if (way === null) continue;
    const key = way.kind === 'https' ? way.url : `mailto:${way.address}?${way.subject ?? ''}?${way.body ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    ways.push(way);
  }
  return ways;
}

/**
 * The `mailto:` address of a draft, built from the parsed parts and from
 * nothing else, so a header's raw text never becomes a link (0188 §8.6).
 */
export function mailtoHref(way: Extract<UnsubscribeWay, { kind: 'mailto' }>): string {
  const parameters: string[] = [];
  if (way.subject !== undefined) parameters.push(`subject=${encodeURIComponent(way.subject)}`);
  if (way.body !== undefined) parameters.push(`body=${encodeURIComponent(way.body)}`);
  const to = encodeURIComponent(way.address).replace(/%40/g, '@');
  return `mailto:${to}${parameters.length > 0 ? `?${parameters.join('&')}` : ''}`;
}

/** Does `List-Unsubscribe-Post` say `List-Unsubscribe=One-Click` (RFC 8058)? A fact about the sender; nothing is sent. */
export function saysOneClick(value: string | undefined): boolean {
  return value !== undefined && value.replace(/\s+/g, '').toLowerCase() === 'list-unsubscribe=one-click';
}

// ---------------------------------------------------------------------------
// Precedence, Auto-Submitted
// ---------------------------------------------------------------------------

/** `Precedence: bulk` or `list`: a sign of a list. */
export function precedenceOfAList(value: string | undefined): boolean {
  const word = value?.trim().toLowerCase();
  return word === 'bulk' || word === 'list';
}

/**
 * What `Auto-Submitted` says (RFC 3834): `machine` for `auto-generated` and
 * `auto-notified`, `reply` for `auto-replied`, an answer to the person's own
 * mail, and `no` for everything else, the line's absence included.
 */
export function autoSubmitted(value: string | undefined): 'machine' | 'reply' | 'no' {
  const word = value?.split(';')[0]?.trim().toLowerCase();
  if (word === 'auto-generated' || word === 'auto-notified') return 'machine';
  if (word === 'auto-replied') return 'reply';
  return 'no';
}

// ---------------------------------------------------------------------------
// Authentication-Results
// ---------------------------------------------------------------------------

/**
 * What the topmost `Authentication-Results` line says (RFC 8601), read so
 * that a doubt confirms nothing.
 *
 * WHOSE LINE IT IS. A sender can put such a line in its own mail. The line a
 * mailbox's own provider writes stands above it, so only the topmost is
 * read; and a provider that writes none leaves the sender's own on top. So
 * the line also says who stamped it (`stampedBy`, the name the server gave
 * itself, or the empty string where the line gives none, as Microsoft's do),
 * and a line counts only when that is the server that stamps most of this
 * mailbox's mail (`stampOf`).
 *
 * NO QUOTED TEXT. A provider repeats in this line what the sender claimed: an
 * envelope address, a signing identity. Inside quotes such a claim may hold a
 * semicolon and a whole result of its own (`smtp.mailfrom="x; dkim=pass
 * header.d=bank.example y"@evil.example`). Nothing that is read here needs
 * quotes, so a line with a quote or a backslash in it confirms nothing. The
 * same for a parenthesis left over once the comments are taken off.
 *
 * WHAT IS READ: `dkim=pass` with `header.d=‹domain›` or `header.i=‹x›@‹domain›`,
 * and `dmarc=pass` with `header.from=‹domain›`, each as one whole word.
 */
export interface ProviderVerdict {
  readonly stampedBy: string;
  /** The domains a signature that passed was made for. */
  readonly dkim: ReadonlyArray<string>;
  /** The `From` domains the provider itself found aligned (DMARC). */
  readonly dmarc: ReadonlyArray<string>;
}

/** The longest name of a stamping server that is kept or compared. */
export const STAMP_NAME_MAX = 100;

export function providerVerdict(topmost: string | undefined): ProviderVerdict | null {
  if (topmost === undefined) return null;
  if (/["\\]/.test(topmost)) return null;
  let text = topmost;
  // Comments, innermost first, until none is left. Bounded: a line is short.
  for (let i = 0; i < 20 && /\([^()]*\)/.test(text); i += 1) text = text.replace(/\([^()]*\)/g, ' ');
  if (/[()]/.test(text)) return null;

  const parts = text.split(';').map((part) => part.trim());
  const first = parts[0] ?? '';
  let stampedBy = '';
  if (first !== '' && !first.includes('=')) {
    // `‹name› [‹version›]`: the name alone, as a host name; anything else is no name.
    const name = first.split(/\s+/)[0]!.toLowerCase();
    if (!isAHostName(name) || name.length > STAMP_NAME_MAX) return null;
    stampedBy = name;
    parts.shift();
  }
  const dkim: string[] = [];
  const dmarc: string[] = [];
  const keep = (into: string[], domain: string | undefined): void => {
    if (domain !== undefined && isAHostName(domain) && !into.includes(domain)) into.push(domain);
  };
  for (const part of parts) {
    const words = part.toLowerCase().split(/\s+/);
    if (words[0] === 'dkim=pass') {
      for (const word of words.slice(1)) {
        keep(dkim, /^header\.d=([a-z0-9.-]+)$/.exec(word)?.[1]);
        keep(dkim, /^header\.i=[^@]*@([a-z0-9.-]+)$/.exec(word)?.[1]);
      }
    } else if (words[0] === 'dmarc=pass') {
      for (const word of words.slice(1)) keep(dmarc, /^header\.from=([a-z0-9.-]+)$/.exec(word)?.[1]);
    }
  }
  return { stampedBy, dkim, dmarc };
}

/**
 * Does the verdict confirm that a message is from `fromDomain`? Either the
 * provider itself found that `From` domain aligned (`dmarc=pass` for exactly
 * it: the provider knows where an organisation's domain ends, and this code
 * holds no list that does), or a signature passed for that domain, for a
 * domain it is under, or for one under it. Two domains side by side under a
 * third are not taken for one organisation here: `a.example.me.uk` and
 * `b.example.me.uk` are, and so are two customers of one registry.
 */
export function confirmsFrom(verdict: ProviderVerdict | null, fromDomain: string | undefined): boolean {
  if (verdict === null || fromDomain === undefined) return false;
  const from = fromDomain.trim().toLowerCase().replace(/\.$/, '');
  if (!isAHostName(from)) return false;
  if (verdict.dmarc.includes(from)) return true;
  const within = (inner: string, outer: string): boolean =>
    inner === outer || (inner.endsWith(`.${outer}`) && outer.split('.').length >= 2);
  return verdict.dkim.some((signed) => within(from, signed) || within(signed, from));
}

/** Under how many messages nothing is said about who stamps a mailbox's mail. */
export const STAMP_MIN_MESSAGES = 20;
/** How many names of stamping servers a list keeps counts for. */
export const STAMP_NAMES_KEPT = 12;

/**
 * Add what one part of a reading saw to the counts a list keeps of who
 * stamped its messages: one for each message whose topmost line names a
 * stamping server (or none, the empty name). The most seen stay, at most
 * `STAMP_NAMES_KEPT`: a mailbox's own provider is on nearly every message,
 * so it is never the one that is dropped.
 */
export function addStamps(
  kept: Readonly<Record<string, number>>,
  seen: Readonly<Record<string, number>>,
): Record<string, number> {
  const sum = new Map<string, number>(Object.entries(kept));
  for (const [name, count] of Object.entries(seen)) sum.set(name, (sum.get(name) ?? 0) + count);
  return Object.fromEntries(
    [...sum.entries()]
      .filter(([name, count]) => name.length <= STAMP_NAME_MAX && Number.isFinite(count) && count > 0)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, STAMP_NAMES_KEPT),
  );
}

/**
 * The server that stamps this mailbox's mail: the name on at least half of
 * all the messages read, once `STAMP_MIN_MESSAGES` were read. Null where no
 * name is: the provider writes no such line, and then every such line in the
 * mailbox is its sender's own, and none of them confirms anything.
 */
export function stampOf(counts: Readonly<Record<string, number>>, messagesRead: number): string | null {
  if (messagesRead < STAMP_MIN_MESSAGES) return null;
  let best: string | null = null;
  let most = 0;
  for (const [name, count] of Object.entries(counts)) {
    if (count > most) {
      best = name;
      most = count;
    }
  }
  return best !== null && most * 2 >= messagesRead ? best : null;
}
