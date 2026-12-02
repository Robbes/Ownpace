// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A refusal to somebody holding a link, in the page's language (workplan 0145
 * T6).
 *
 * The grant and view pages are read by somebody with no account, and every
 * refusal they show is the server's sentence, written to be forwarded to the
 * person who sent the link. Since 0145 T6 the server sends each of those in
 * both languages, from the pairs in `@openmig/shared`: the Dutch half beside
 * the English one, under the same name with `Nl` added. Since workplan 0182
 * T3 that is `message` and `messageNl` on every route of these pages, the
 * API's rate limit's included since T3's last group (it said its Dutch as
 * `reasonNl` beside a `reason` that was its `message` again, a pair still
 * read until T7), and the appliance says `reason` until it moves too.
 *
 * The English is the sentence `serverMessage` would show, `message` first and
 * then `reason`, in its own order. Under `nl` this reads the Dutch half OF THAT
 * SENTENCE, so the two languages can never be two different refusals. A
 * server sentence without a Dutch half (an older server, a fault, a sentence
 * nobody has paired yet) is shown in the English as served, rather than as
 * nothing. That one rule is `refusalSentence`, which every reader of these
 * pages' refusals reads a body by, whether axios or `fetch` brought it.
 *
 * A failure the server wrote no sentence for is the page's own, from the
 * dictionary, in the page's language (0145 T6, review). Until then it fell
 * back to the error's own message: zod's JSON dump of its issues for a
 * subject this page could not read, axios's English *Network Error* for a
 * connection that dropped, or *Request failed with status code 502* for a
 * proxy's HTML. None of those is a sentence, and none is in the page's
 * language. The failure is still shown as one: which sentence, not whether.
 */

import axios from 'axios';
import type { Locale, StringKey } from '../i18n/strings.ts';

const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v !== '';

/**
 * A refusal's sentence in `locale`, by `serverMessage`'s rule: `message`, and
 * for a Dutch reader its `messageNl`, else `reasonNl` when `reason` is the
 * same sentence as `message`; an answer that says why in `reason` alone, in
 * `reason` and its `reasonNl`. Null for a body with no sentence in it: a
 * proxy's page, or a body that names only a code.
 */
export function refusalSentence(data: unknown, locale: Locale): string | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as { message?: unknown; messageNl?: unknown; reason?: unknown; reasonNl?: unknown };
  if (nonEmpty(d.message)) {
    if (locale !== 'nl') return d.message;
    if (nonEmpty(d.messageNl)) return d.messageNl;
    // Or its Dutch is `reasonNl`, beside a `reason` that is the same
    // sentence: the API's rate limit answered its 429 so until 0182 T3's last
    // group, and `/api/grant` and `/api/view` sit behind it (0182 T2, as
    // `serverMessage`). No door answers it now; T7 drops it.
    return d.reason === d.message && nonEmpty(d.reasonNl) ? d.reasonNl : d.message;
  }
  if (nonEmpty(d.reason)) return locale === 'nl' && nonEmpty(d.reasonNl) ? d.reasonNl : d.reason;
  return null;
}

/**
 * Both halves of a refusal's sentence, by the same rule, for a page that
 * keeps a refusal and says it again when the reader changes language (the
 * code door, the password card); null for a body with no sentence in it.
 */
export function refusalSentences(data: unknown): { readonly en: string; readonly nl: string } | null {
  const en = refusalSentence(data, 'en');
  const nl = refusalSentence(data, 'nl');
  return en === null || nl === null ? null : { en, nl };
}

/**
 * The answers a link page says in its own words, whatever English the server
 * sends beside them (workplan 0182 T3): a validation's refusal, whose sentence
 * is the schema's own words summed up for a program (`refuseInvalid` in the
 * API, its issues as `details`), and an address with nothing at it
 * (`route_not_found`). Each is a page that went wrong, and each carried no
 * sentence before that refusal moved, so the reader read the page's own, in
 * its language; it still does. A refusal written for the person keeps its
 * sentence, whatever its code.
 */
function saidByThePage(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const d = data as { error?: unknown; details?: unknown };
  return Array.isArray(d.details) || d.error === 'route_not_found';
}

export function linkRefusal(err: unknown, locale: Locale, t: (key: StringKey) => string): string {
  if (!axios.isAxiosError(err)) {
    // Not a request that failed: a subject or an answer this page could not
    // read, which is a bug or a newer server, and nothing the reader can fix.
    return t('link.unreadable');
  }
  // No answer at all: the connection dropped, or the request timed out.
  if (!err.response) return t('link.unreachable');
  const data: unknown = err.response.data;
  if (saidByThePage(data)) return t('link.unreadable');
  // An answer with no sentence in it is the page's own failure to say.
  return refusalSentence(data, locale) ?? t('link.unreadable');
}

/**
 * A request that got no answer at all: the connection dropped, or it timed
 * out. A page that refreshes keeps what it showed then (workplan 0176 T6.4),
 * where an answer that refuses the link replaces it.
 */
export function isUnreachable(err: unknown): boolean {
  return axios.isAxiosError(err) && !err.response;
}
