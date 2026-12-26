// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO WRITES TO A MAILBOX, BY WRITTEN RULES (workplan 0188 §2.3 to §2.5, T1;
 * ADR-0056).
 *
 * From a message's header lines (`list-headers.ts`) this module works out
 * whether the message is a list's, a machine's or nobody's for the list, which
 * sender it belongs to, and, over many messages, each sender's first and last
 * day, how many there were and how often. It is pure, and it is the whole of
 * the sorting: no language model reads anything (0188 §10 D6), so every row
 * can be explained by a line the person can look up.
 *
 * ## The name in code
 *
 * A sender on this list is a CORRESPONDENT. *Subscription* already means a
 * customer's plan, and `sender.ts` already means the person who sends a link
 * (0188 §8.1).
 *
 * ## A person who simply wrote is not kept
 *
 * `factsOfMessage` answers null for a message with no sign of a list or a
 * machine, and nothing downstream ever sees it: no count, no row. A friend, a
 * colleague, somebody at a club writing by hand: none of them becomes a row
 * (ADR-0056). An automatic reply and a bounce are answers to the person's own
 * mail and are nobody's for this list either.
 *
 * ## Counting in parts
 *
 * A scan reads a mailbox in batches, and may stop and go on another day. So a
 * tally is made to be added up: `mergeTallies` is associative and commutative,
 * and a tally of two halves merged is the tally of the whole
 * (`correspondents.unit.test.ts` holds both). Which message is a sender's last
 * is decided by its time and then by its reference, never by the order the
 * messages came in.
 */

import { addressKey } from './address-forms.ts';
import {
  autoSubmitted,
  confirmsFrom,
  providerVerdict,
  firstLine,
  fromLineOf,
  listIdOf,
  precedenceOfAList,
  saysOneClick,
  unsubscribeWays,
  type HeaderLine,
} from './list-headers.ts';
import type { MailFolder } from './mail.ts';

/** How many months back the first scan looks (0188 §11 A4). */
export const MONTHS_LOOKED_BACK = 12;

/** The start of the period a first scan looks at: `MONTHS_LOOKED_BACK` months before `now`. */
export function periodStart(now: Date): Date {
  const start = new Date(now.getTime());
  start.setUTCMonth(start.getUTCMonth() - MONTHS_LOOKED_BACK);
  return start;
}

// ---------------------------------------------------------------------------
// Which folders are read
// ---------------------------------------------------------------------------

/** The roles whose folders are never read for the list (0188 §2.3). */
const ROLES_NOT_READ: ReadonlySet<MailFolder['specialUse']> = new Set(['junk', 'trash', 'sent', 'drafts']);

/**
 * The folders a scan reads. Where the source has a folder that holds every
 * message once (Gmail's All Mail, `catchAll`), that folder alone, so that no
 * message is counted once per label. Otherwise every folder but Junk, Trash,
 * Sent and Drafts, and but any folder inside Junk or Trash.
 */
export function foldersToRead(folders: ReadonlyArray<MailFolder>): MailFolder[] {
  const everything = folders.filter((folder) => folder.catchAll === true);
  if (everything.length > 0) return everything;
  return folders.filter((folder) => !ROLES_NOT_READ.has(folder.specialUse) && folder.insideOf === undefined);
}

// ---------------------------------------------------------------------------
// The organisation's domain
// ---------------------------------------------------------------------------

/**
 * The labels that stand before a country's two letters as a public second
 * level: `co.uk`, `com.au`, `org.nz`. A written set, fetched from nowhere
 * (0188 §11 A6): under a suffix it does not know, two organisations can fall
 * into one row, and the plan says so.
 */
export const SECOND_LEVEL_NAMES: ReadonlySet<string> = new Set([
  'ac',
  'ad',
  'asn',
  'co',
  'com',
  'edu',
  'ed',
  'go',
  'gob',
  'gov',
  'govt',
  'gr',
  'gv',
  'id',
  'lg',
  'ltd',
  'me',
  'mil',
  'ne',
  'net',
  'nhs',
  'nom',
  'or',
  'org',
  'plc',
  'police',
  'sch',
]);

/**
 * The organisation's domain of a host: its last two labels, or its last three
 * where the top level is a country's two letters and the label before it is
 * one of `SECOND_LEVEL_NAMES`. Null for an address literal, a single label or
 * anything that is not a host name.
 */
export function organisationDomain(host: string | undefined): string | null {
  if (host === undefined) return null;
  const name = host.trim().toLowerCase().replace(/\.$/, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(name) || /^[0-9.]+$/.test(name)) return null;
  const labels = name.split('.');
  const top = labels[labels.length - 1]!;
  const second = labels[labels.length - 2]!;
  const take = labels.length >= 3 && top.length === 2 && SECOND_LEVEL_NAMES.has(second) ? 3 : 2;
  return labels.slice(-take).join('.');
}

// ---------------------------------------------------------------------------
// One message
// ---------------------------------------------------------------------------

/** The three groups a sender is shown in (0188 §2.4). */
export type CorrespondentKind = 'list' | 'automated' | 'unsure';
export const CORRESPONDENT_KINDS: ReadonlyArray<CorrespondentKind> = ['list', 'automated', 'unsure'];

/** Which kinds of unsubscribe a message offers. Kinds only: a link is never kept. */
export interface Offers {
  readonly link: boolean;
  readonly mail: boolean;
  readonly oneClick: boolean;
}

/** One message as a source read it: its header lines, when it arrived, and where it is. */
export interface MessageRead {
  readonly lines: ReadonlyArray<HeaderLine>;
  /** When the server received it (ISO 8601), where the server says. */
  readonly receivedAt?: string;
  /** The source's own reference to the message, opaque here. */
  readonly ref: string;
}

/** What the rules make of one message that is a list's or a machine's. */
export interface MessageFacts {
  /** `list:‹list-id›`, `bulk:‹domain›` or `auto:‹domain›`. */
  readonly key: string;
  readonly kind: CorrespondentKind;
  /** The organisation's domain of `From`, or of the list's identifier where `From` names none. */
  readonly domain: string;
  readonly name?: string;
  readonly listId?: string;
  /** When it arrived, in milliseconds. */
  readonly at: number;
  /** Did the old provider confirm the sender (0188 §2.5)? */
  readonly confirmed: boolean;
  /** Who stamped the line that says so: the server's own name, or `''` where the line gives none. Absent without a readable line. */
  readonly stampedBy?: string;
  readonly offers: Offers;
  readonly ref: string;
}

/** A local part that says no answer is read: `noreply`, `no-reply`, `do_not_reply`, `notifications`. */
export function isANoReplyName(local: string): boolean {
  const plain = local.toLowerCase().replace(/[._-]/g, '');
  return plain.startsWith('noreply') || plain.startsWith('donotreply') || plain === 'notification' || plain === 'notifications';
}

/** When a message arrived: the server's time, else its `Date` line, else null. */
function arrivalOf(message: MessageRead): number | null {
  for (const candidate of [message.receivedAt, firstLine(message.lines, 'Date')]) {
    if (candidate === undefined) continue;
    const at = Date.parse(candidate);
    if (Number.isFinite(at)) return at;
  }
  return null;
}

/**
 * What the written rules make of one message (0188 §2.4), or null when it is
 * nobody's for the list: no sign of a list or a machine, sent by the mailbox
 * itself (`own`: its address, or each of its addresses), without a time, or
 * without a domain to name it by.
 *
 * 1. A list's: a `List-Unsubscribe` with a usable URI, a well-formed
 *    `List-Id`, or `Precedence: bulk` or `list`.
 * 2. A machine's: `Auto-Submitted` says generated or notified, a
 *    `Feedback-ID`, or a no-reply name before the `@`.
 * 3. Nobody's: everything else.
 */
export function factsOfMessage(message: MessageRead, own?: string | ReadonlyArray<string>): MessageFacts | null {
  const { lines } = message;
  const from = fromLineOf(firstLine(lines, 'From'));
  if (from !== null && own !== undefined) {
    const sender = addressKey(from.address);
    if ((typeof own === 'string' ? [own] : own).some((address) => addressKey(address) === sender)) return null;
  }

  const at = arrivalOf(message);
  if (at === null) return null;

  const ways = unsubscribeWays(firstLine(lines, 'List-Unsubscribe'));
  const listId = listIdOf(firstLine(lines, 'List-Id'));
  const aList = ways.length > 0 || listId !== null || precedenceOfAList(firstLine(lines, 'Precedence'));

  const saidByALine =
    autoSubmitted(firstLine(lines, 'Auto-Submitted')) === 'machine' || firstLine(lines, 'Feedback-ID') !== undefined;
  const aMachine = saidByALine || (from !== null && isANoReplyName(from.local));
  if (!aList && !aMachine) return null;

  const fromDomain = from === null ? null : organisationDomain(from.domain);
  const domain = fromDomain ?? (listId === null ? null : organisationDomain(listId.id));
  if (domain === null) return null;

  // What the topmost such line says. Whether that line is the mailbox's own
  // provider's is asked where a way is offered (`waysOf`, with the list's stamp).
  const verdict = providerVerdict(firstLine(lines, 'Authentication-Results'));
  const confirmed = from !== null && confirmsFrom(verdict, from.domain);

  const offers: Offers = {
    link: ways.some((way) => way.kind === 'https'),
    mail: ways.some((way) => way.kind === 'mailto'),
    oneClick: saysOneClick(firstLine(lines, 'List-Unsubscribe-Post')) && ways.some((way) => way.kind === 'https'),
  };
  const name = (aList ? listId?.phrase : undefined) ?? from?.name;
  // A list's identifier is whatever its sender wrote, so a row is the list
  // AND the organisation it is from: mail under another organisation's name
  // that borrows the identifier is a row of its own, with its own count, and
  // never adds itself to the list it imitates. Where the identifier is the
  // sender's own (the same organisation), the identifier alone is the key.
  const listKey =
    listId === null
      ? null
      : fromDomain === null || organisationDomain(listId.id) === fromDomain
        ? `list:${listId.id}`
        : `list:${listId.id}|${fromDomain}`;
  const key = aList ? (listKey ?? `bulk:${domain}`) : `auto:${domain}`;
  const kind: CorrespondentKind = aList ? 'list' : saidByALine ? 'automated' : 'unsure';
  return {
    key,
    kind,
    domain,
    ...(name !== undefined ? { name } : {}),
    ...(aList && listId !== null ? { listId: listId.id } : {}),
    at,
    confirmed,
    ...(verdict !== null ? { stampedBy: verdict.stampedBy } : {}),
    offers,
    ref: message.ref,
  };
}

/**
 * Who stamped each of these messages, counted: every message, a person's
 * included, because a provider stamps all the mail it takes in. A message
 * with no such line, or one that cannot be read, counts under no name.
 */
export function stampsOf(messages: ReadonlyArray<MessageRead>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const message of messages) {
    const verdict = providerVerdict(firstLine(message.lines, 'Authentication-Results'));
    if (verdict !== null) counts[verdict.stampedBy] = (counts[verdict.stampedBy] ?? 0) + 1;
  }
  return counts;
}

// ---------------------------------------------------------------------------
// Many messages: a tally per sender
// ---------------------------------------------------------------------------

/** What is counted for one sender. The `last*` fields are its newest message's. */
export interface SenderTally {
  readonly key: string;
  readonly kind: CorrespondentKind;
  readonly domain: string;
  readonly name?: string;
  /** When the message that gave `name` arrived: a newer name replaces an older one. */
  readonly nameAt?: number;
  readonly listId?: string;
  readonly messages: number;
  readonly confirmedMessages: number;
  readonly firstAt: number;
  readonly lastAt: number;
  readonly lastRef: string;
  readonly lastOffers: Offers;
  readonly lastConfirmed: boolean;
}

/** One message's facts as a tally of one. */
export function tallyOfOne(facts: MessageFacts): SenderTally {
  return {
    key: facts.key,
    kind: facts.kind,
    domain: facts.domain,
    ...(facts.name !== undefined ? { name: facts.name, nameAt: facts.at } : {}),
    ...(facts.listId !== undefined ? { listId: facts.listId } : {}),
    messages: 1,
    confirmedMessages: facts.confirmed ? 1 : 0,
    firstAt: facts.at,
    lastAt: facts.at,
    lastRef: facts.ref,
    lastOffers: facts.offers,
    lastConfirmed: facts.confirmed,
  };
}

/** Is `a` the newer of two tallies' last messages? By time, then by reference, so order never decides. */
function isNewer(a: { lastAt: number; lastRef: string }, b: { lastAt: number; lastRef: string }): boolean {
  return a.lastAt !== b.lastAt ? a.lastAt > b.lastAt : a.lastRef > b.lastRef;
}

/**
 * Two tallies of one sender, added up. Counts add; the first day is the
 * earlier and the last the later; the last message's facts and the domain are
 * the newer message's; the name is the newest message's that had one; and a
 * sender that a header line once said is a machine stays *automated*
 * (`unsure` only while nothing but the address's name says so).
 */
export function mergeTallies(a: SenderTally, b: SenderTally): SenderTally {
  if (a.key !== b.key) throw new Error('mergeTallies: two senders cannot be added up as one');
  const newer = isNewer(a, b) ? a : b;
  const kind: CorrespondentKind =
    a.kind === 'list' || b.kind === 'list'
      ? 'list'
      : a.kind === 'automated' || b.kind === 'automated'
        ? 'automated'
        : 'unsure';
  const named = [a, b]
    .filter((t): t is SenderTally & { name: string; nameAt: number } => t.name !== undefined && t.nameAt !== undefined)
    .sort((x, y) => (x.nameAt !== y.nameAt ? y.nameAt - x.nameAt : x.name < y.name ? 1 : x.name > y.name ? -1 : 0))[0];
  const listId = newer.listId ?? a.listId ?? b.listId;
  return {
    key: a.key,
    kind,
    domain: newer.domain,
    ...(named !== undefined ? { name: named.name, nameAt: named.nameAt } : {}),
    ...(listId !== undefined ? { listId } : {}),
    messages: a.messages + b.messages,
    confirmedMessages: a.confirmedMessages + b.confirmedMessages,
    firstAt: Math.min(a.firstAt, b.firstAt),
    lastAt: Math.max(a.lastAt, b.lastAt),
    lastRef: newer.lastRef,
    lastOffers: newer.lastOffers,
    lastConfirmed: newer.lastConfirmed,
  };
}

/**
 * The tally of a batch of messages, by sender key. A message the rules make
 * nothing of leaves no trace in it.
 */
export function tallyMessages(
  messages: Iterable<MessageRead>,
  own?: string | ReadonlyArray<string>,
): Map<string, SenderTally> {
  const tallies = new Map<string, SenderTally>();
  for (const message of messages) {
    const facts = factsOfMessage(message, own);
    if (facts === null) continue;
    const one = tallyOfOne(facts);
    const so = tallies.get(one.key);
    tallies.set(one.key, so === undefined ? one : mergeTallies(so, one));
  }
  return tallies;
}

// ---------------------------------------------------------------------------
// How often
// ---------------------------------------------------------------------------

/** How often a sender writes, from the average gap between its messages. */
export type HowOften = 'few' | 'daily' | 'weekly' | 'monthly' | 'less';

const A_DAY = 24 * 60 * 60 * 1000;

/**
 * How often a sender writes: `few` under three messages, where an average
 * says nothing; else by the average gap between the first and the last:
 * about a day and a half or less is `daily`, ten days or less `weekly`,
 * forty-five days or less `monthly`, and anything rarer `less`.
 */
export function howOften(messages: number, firstAt: number, lastAt: number): HowOften {
  if (messages < 3) return 'few';
  const gap = (lastAt - firstAt) / (messages - 1);
  if (gap <= 1.5 * A_DAY) return 'daily';
  if (gap <= 10 * A_DAY) return 'weekly';
  if (gap <= 45 * A_DAY) return 'monthly';
  return 'less';
}
