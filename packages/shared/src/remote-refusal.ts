// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REFUSAL FROM A SERVER A TENANT NAMED, IN PARTS (workplan 0136 T3).
 *
 * The managed Test button connects to a host a tester typed and says what came
 * back. It used to say it in the remote's own bytes: a DAV source's refusal put
 * the response body into its message, the message was the answer, and a socket
 * error named the address it tried. So any address a tester could name, their
 * own server or one inside our network, could be read aloud through the
 * button: an HTML error page, a JSON document of some other kind, whatever
 * answered there.
 *
 * So a refusal carries its parts beside its message:
 *
 * - the HTTP status, when the server answered over HTTP;
 * - the provider's own words, ONLY when what it sent is an error document of a
 *   kind we know, as the document itself and not as something inside another
 *   page: Google's GData `errors` or its JSON error document, a WebDAV `error`
 *   (Sabre's, which is Nextcloud's, among them), a JMAP problem document, an
 *   OAuth 2.0 token endpoint's error response (RFC 6749 §5.2), or an IMAP `NO`
 *   or `BAD` line. Capped. Anything else has no words.
 *
 * The managed API answers from the parts (`apps/api/src/probe-answer.ts`). The
 * MESSAGE does not change: the appliance's owner reads it whole, the ledger
 * keeps it for the operator, and on managed the API logs it under the
 * reference its answer carries.
 */

import { gdataRefusalWords, sabreRefusalWords } from './dav-refusal.ts';
import type { Bilingual } from './link-holder-refusals.ts';
import { shortened } from './whole-characters.ts';

/** The longest the provider's own words may be in an answer. */
export const PROVIDER_WORDS_CAP = 300;

/** What kind of server answered, which decides the error documents that apply. */
export type RefusalProtocol = 'dav' | 'jmap' | 'imap';

export interface RemoteRefusalParts {
  readonly protocol: RefusalProtocol;
  /** The HTTP status, when there was one. */
  readonly status?: number;
  /** The provider's words from a recognised error document, capped; absent otherwise. */
  readonly providerWords?: string;
}

/** A server's refusal, with the parts an answer may be built from. */
export class RemoteRefusal extends Error {
  readonly protocol: RefusalProtocol;
  readonly status: number | undefined;
  readonly providerWords: string | undefined;

  constructor(message: string, parts: RemoteRefusalParts, options?: { cause?: unknown }) {
    super(message);
    // `cause` by hand, as `Error`'s own options would set it: the browser's
    // program compiles this index against ES2020, where `Error` takes one
    // argument.
    if (options !== undefined && 'cause' in options) {
      Object.defineProperty(this, 'cause', { value: options.cause, writable: true, configurable: true });
    }
    this.name = 'RemoteRefusal';
    this.protocol = parts.protocol;
    this.status = parts.status;
    this.providerWords = parts.providerWords;
  }
}

function capped(words: string): string | undefined {
  const flat = words.replace(/\s+/g, ' ').trim();
  if (flat === '') return undefined;
  return shortened(flat, PROVIDER_WORDS_CAP);
}

/**
 * The root element of an XML document: its prefix, its local name, what its
 * start tag declares, and where that tag ends. Only an XML declaration and
 * comments may come before it, so a page that merely CONTAINS an error
 * document somewhere is not one. The prefix's character class leaves out `.`,
 * which is legal in an XML name and was a metacharacter in the pattern once
 * built from it below.
 *
 * Read in one pass: the white space, the declaration and each comment are
 * skipped by searching for where they end, and the root's start tag is then
 * matched where they stop. A comment ends at its first `-->`, and anything else
 * before the root means there is none. So the time taken grows with the
 * body's length and no more.
 */
const SPACE = /\s*/y;
const ROOT_TAG = /<(?:([A-Za-z_][A-Za-z0-9_-]*):)?([A-Za-z_][A-Za-z0-9_-]*)\b([^>]*)>/y;

function afterSpace(body: string, at: number): number {
  SPACE.lastIndex = at;
  SPACE.exec(body);
  return SPACE.lastIndex;
}

function xmlRoot(
  body: string,
): { readonly prefix: string | undefined; readonly name: string; readonly attributes: string; readonly end: number } | undefined {
  let at = afterSpace(body, 0);
  if (body.startsWith('<?xml', at)) {
    const close = body.indexOf('>', at + 5);
    if (close === -1 || close - 1 < at + 5 || body[close - 1] !== '?') return undefined;
    at = afterSpace(body, close + 1);
  }
  while (body.startsWith('<!--', at)) {
    const close = body.indexOf('-->', at + 4);
    if (close === -1) return undefined;
    at = afterSpace(body, close + 3);
  }
  ROOT_TAG.lastIndex = at;
  const tag = ROOT_TAG.exec(body);
  if (!tag) return undefined;
  return { prefix: tag[1], name: tag[2]!, attributes: tag[3] ?? '', end: ROOT_TAG.lastIndex };
}

function declares(attributes: string, prefix: string | undefined, uri: string): boolean {
  const name = prefix === undefined ? 'xmlns' : `xmlns:${prefix}`;
  return attributes.includes(`${name}="${uri}"`) || attributes.includes(`${name}='${uri}'`);
}

/**
 * The words of an XML error document we know, or `undefined`.
 *
 * - Google's GData `errors`: its code and its reason.
 * - A WebDAV `error` (RFC 4918 §16) that is Sabre's: its exception and message.
 * - Any other WebDAV `error`: the names of the conditions it holds, such as
 *   `DAV:need-privileges`, or `DAV:error` when it names none.
 */
function xmlErrorWords(body: string): string | undefined {
  const root = xmlRoot(body);
  if (!root) return undefined;
  const { prefix, name, attributes, end } = root;
  if (name === 'errors' && prefix === undefined && declares(attributes, undefined, 'http://schemas.google.com/g/2005')) {
    return gdataRefusalWords(body) || undefined;
  }
  if (name !== 'error' || !declares(attributes, prefix, 'DAV:')) return undefined;
  const sabre = sabreRefusalWords(body);
  if (sabre) return sabre;
  // Each `<p:name\b` after the root's tag, as `matchAll` of that pattern found them, with the
  // prefix compared as written rather than built into a pattern (workplan 0163).
  const rest = body.slice(end);
  const lead = `<${prefix === undefined ? '' : `${prefix}:`}`;
  const word = /[A-Za-z][A-Za-z0-9-]*\b/y;
  const names: string[] = [];
  for (let at = rest.indexOf(lead); at !== -1; ) {
    word.lastIndex = at + lead.length;
    const m = word.exec(rest);
    if (m) names.push(m[0]);
    at = rest.indexOf(lead, m ? word.lastIndex : at + 1);
  }
  const conditions = [...new Set(names.filter((n) => n !== 'error'))];
  return conditions.length > 0 ? conditions.map((n) => `DAV:${n}`).join(', ') : 'DAV:error';
}

/**
 * Google's JSON error document, in the shape Google's APIs answer with:
 * `{"error":{"code":400,"message":"…","status":"INVALID_ARGUMENT"}}`. All three
 * fields, and the status in Google's canonical form, because `{"error":…}` alone
 * is how half the JSON on the internet refuses.
 */
function googleJsonWords(parsed: unknown): string | undefined {
  if (typeof parsed !== 'object' || parsed === null) return undefined;
  const error = (parsed as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return undefined;
  const { code, message, status } = error as { code?: unknown; message?: unknown; status?: unknown };
  if (typeof code !== 'number' || typeof message !== 'string' || typeof status !== 'string') return undefined;
  if (!/^[A-Z][A-Z_]*$/.test(status)) return undefined;
  return message.trim() === '' ? status : `${status} — ${message}`;
}

/** A JMAP problem document (RFC 8620 §3.6.1): a `type` in JMAP's error namespace. */
function jmapProblemWords(parsed: unknown): string | undefined {
  if (typeof parsed !== 'object' || parsed === null) return undefined;
  const { type, detail } = parsed as { type?: unknown; detail?: unknown };
  if (typeof type !== 'string' || !type.startsWith('urn:ietf:params:jmap:error:')) return undefined;
  return typeof detail === 'string' && detail.trim() !== '' ? `${type} — ${detail}` : type;
}

/**
 * The error codes RFC 6749 §5.2 registers for a token endpoint's refusal, and
 * only those: `{"error":"…"}` with a word of the server's own choosing is how
 * half the JSON on the internet refuses, while these six are the token
 * endpoint's own vocabulary, the one Google, Microsoft, Dropbox and Box answer
 * a refresh in.
 */
const OAUTH_TOKEN_ERRORS: ReadonlySet<string> = new Set([
  'invalid_request',
  'invalid_client',
  'invalid_grant',
  'unauthorized_client',
  'unsupported_grant_type',
  'invalid_scope',
]);

/**
 * An OAuth 2.0 token endpoint's error response (RFC 6749 §5.2):
 * `{"error":"invalid_grant","error_description":"Token has been expired or revoked."}`.
 * Its code, then ` — ` and its description when it sent one. These are the
 * words a person acts on when a refresh token stops working, and the rule
 * replaced them with "not a DAV, JMAP or IMAP error" while this kind was not
 * on the list (2026-11-15).
 */
function oauthErrorWords(parsed: unknown): string | undefined {
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined;
  const { error, error_description: description } = parsed as { error?: unknown; error_description?: unknown };
  if (typeof error !== 'string' || !OAUTH_TOKEN_ERRORS.has(error)) return undefined;
  if (description === undefined) return error;
  if (typeof description !== 'string') return undefined;
  return description.trim() === '' ? error : `${error} — ${description}`;
}

/**
 * The provider's own words, when a body is an error document of a kind we
 * know, capped; `undefined` for anything else, which an answer then replaces
 * with a sentence of ours.
 */
export function providerErrorWords(body: string): string | undefined {
  const xml = xmlErrorWords(body);
  if (xml !== undefined) return capped(xml);
  const trimmed = body.trim();
  if (!trimmed.startsWith('{')) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return undefined;
  }
  const words = googleJsonWords(parsed) ?? jmapProblemWords(parsed) ?? oauthErrorWords(parsed);
  return words === undefined ? undefined : capped(words);
}

/** The parts of a DAV server's refusal: its status, and its words when it sent an error document. */
export function davRefusalParts(response: { readonly status: number; readonly body: string }): RemoteRefusalParts {
  const words = providerErrorWords(response.body);
  return { protocol: 'dav', status: response.status, ...(words === undefined ? {} : { providerWords: words }) };
}

/** The parts of a JMAP server's refusal, the same way. */
export function jmapRefusalParts(response: { readonly status: number; readonly body: string }): RemoteRefusalParts {
  const words = providerErrorWords(response.body);
  return { protocol: 'jmap', status: response.status, ...(words === undefined ? {} : { providerWords: words }) };
}

/**
 * A JMAP refusal's body as the MESSAGE carries it, for the operator: a problem
 * document's type and detail, or else the first 300 characters as they came,
 * which is what the session loader always put there. `davRefusalBody`'s twin:
 * the envelope goes, and nothing else changes. An answer to a tester is built
 * from the parts instead.
 */
export function jmapRefusalBody(body: string): string {
  const trimmed = body.trim();
  if (trimmed.startsWith('{')) {
    try {
      const words = jmapProblemWords(JSON.parse(trimmed));
      if (words !== undefined) return capped(words) ?? body.slice(0, 300);
    } catch {
      // Not JSON after all: the body as it came, below.
    }
  }
  return body.slice(0, 300);
}

/**
 * An IMAP `NO` or `BAD` line in the server's words, capped: the status, the
 * response code when the server gave one (`AUTHENTICATIONFAILED`, RFC 5530),
 * and its text.
 */
export function imapRefusalWords(
  status: string | undefined,
  text: string | undefined,
  code?: string,
): string | undefined {
  if (status !== 'NO' && status !== 'BAD') return undefined;
  const bracketed = code && /^[A-Z][A-Z0-9-]*$/i.test(code) ? ` [${code}]` : '';
  return capped(`${status}${bracketed} ${text ?? ''}`);
}

/**
 * What a failed attempt comes to, for an answer that must not carry the
 * remote's bytes. `answered` holds only the parts above. The others hold
 * nothing at all, so the address a socket tried cannot ride along:
 *
 * - `unreachable`: nothing usable answered at the address;
 * - `certificate`: the server's certificate did not verify;
 * - `insideOurNetwork`: the rule for a host a tenant gives us refused it
 *   (0136 T1), the host as typed or one a redirect named;
 * - `tooLarge`: the server sent more than is read here
 *   (`what-an-answer-may-take.ts`), so the connection was closed;
 * - `unknown`: everything else.
 */
export type WhatHappened =
  | {
      readonly kind: 'answered';
      readonly protocol: RefusalProtocol;
      readonly status?: number;
      readonly providerWords?: string;
    }
  | { readonly kind: 'unreachable' }
  | { readonly kind: 'certificate' }
  | { readonly kind: 'insideOurNetwork' }
  | { readonly kind: 'tooLarge' }
  | { readonly kind: 'unknown' };

/**
 * What happened, as the managed API answers it (0136 T3): the parts above,
 * and the reference the full text is logged under. The API keeps them on the
 * probe's answer and on the stored face, so a screen can say them in its
 * reader's language; they hold nothing the English sentence does not. The
 * reference is what marks the parts as an answer: a result without one, the
 * appliance's or a row stored before, renders its own text as it always did.
 */
export type WhatHappenedAnswer = WhatHappened & { readonly reference?: string };

/**
 * The code the rule's refusal carries (`HostInsideOurNetwork` in
 * `reachable-host.ts`, 0136 T1). Read as a code, not as the class: that module
 * is Node's alone, and this one is in the index the browser imports.
 */
export const HOST_INSIDE_OUR_NETWORK = 'host_inside_our_network';

/**
 * The code of an answer larger than is read here (`AnswerTooLarge` in
 * `what-an-answer-may-take.ts`). Here for the same reason: that module is
 * Node's alone too.
 */
export const ANSWER_TOO_LARGE = 'answer_too_large';

/** Socket and transport codes that mean nothing usable answered at the address. */
const UNREACHABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
]);

/** A certificate that did not verify, by the codes Node and OpenSSL give it. */
const CERTIFICATE_CODES = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'CERT_HAS_EXPIRED',
  'CERT_NOT_YET_VALID',
  'ERR_TLS_CERT_ALTNAME_INVALID',
]);

/** The error and the causes under it, a few levels deep. */
function chain(err: unknown): unknown[] {
  const all: unknown[] = [];
  let at: unknown = err;
  for (let depth = 0; depth < 6 && at !== undefined && at !== null; depth++) {
    all.push(at);
    at = (at as { cause?: unknown }).cause;
  }
  return all;
}

/** Sort a failure into what an answer may say about it. */
export function whatHappened(err: unknown): WhatHappened {
  const links = chain(err);
  const codes = links
    .map((e) => (typeof e === 'object' && e !== null ? (e as { code?: unknown }).code : undefined))
    .filter((c): c is string => typeof c === 'string');
  if (codes.includes(HOST_INSIDE_OUR_NETWORK)) return { kind: 'insideOurNetwork' };
  if (codes.includes(ANSWER_TOO_LARGE)) return { kind: 'tooLarge' };
  const refusal = links.find((e): e is RemoteRefusal => e instanceof RemoteRefusal);
  if (refusal) {
    return {
      kind: 'answered',
      protocol: refusal.protocol,
      ...(refusal.status === undefined ? {} : { status: refusal.status }),
      ...(refusal.providerWords === undefined ? {} : { providerWords: refusal.providerWords }),
    };
  }
  if (codes.some((c) => CERTIFICATE_CODES.has(c))) return { kind: 'certificate' };
  if (codes.some((c) => UNREACHABLE_CODES.has(c))) return { kind: 'unreachable' };
  return { kind: 'unknown' };
}

/**
 * Whether a failure is the server refusing the credentials (0174 §5.4), read
 * from the error and the causes under it: imapflow's `authenticationFailed`
 * (set only for a tagged NO or BAD to LOGIN or AUTHENTICATE), its
 * `AUTHENTICATIONFAILED` response code (RFC 5530), or an HTTP 401 from a DAV
 * or JMAP server. Never from a message's words alone.
 */
export function loginWasRefused(err: unknown): boolean {
  let at: unknown = err;
  for (let depth = 0; depth < 6 && typeof at === 'object' && at !== null; depth++) {
    const e = at as {
      authenticationFailed?: unknown;
      serverResponseCode?: unknown;
      status?: unknown;
      protocol?: unknown;
      cause?: unknown;
    };
    if (e.authenticationFailed === true) return true;
    if (typeof e.serverResponseCode === 'string' && e.serverResponseCode.toUpperCase() === 'AUTHENTICATIONFAILED') {
      return true;
    }
    if (e.status === 401 && (e.protocol === 'dav' || e.protocol === 'jmap')) return true;
    at = e.cause;
  }
  return false;
}

/**
 * What a member's Test says first when `loginWasRefused` (2026-12-23), in both
 * languages. The server's own words follow it: alone they are a status code or
 * a mail server's line, which is what somebody who mistyped a password read.
 * *Sign-in details*, not *password*: a token is refused the same way.
 */
export const REFUSED_LOGIN: Bilingual = {
  en: 'The server did not accept these sign-in details. Check them and test again.',
  nl: 'De server accepteerde deze inloggegevens niet. Controleer ze en test opnieuw.',
};
