// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LIST OF WHO WRITES TO A MAILBOX, AS BOTH EDITIONS SERVE IT (workplan
 * 0188 §8.5, T5; ADR-0056, ADR-0026).
 *
 * One contract for the managed API (`/api/correspondents`) and the appliance
 * (`/correspondents`): the shapes each door answers, the codes it refuses
 * with, and every refusal's sentence in English and Dutch (workplan 0182).
 * The rules that decide (who may see a list, whether a scan may start) are
 * small pure functions here too, so the two editions cannot come to differ on
 * them.
 *
 * ## The yes is given to words
 *
 * `CORRESPONDENT_NOTICE` names the version of the notice the yes screen
 * carries (0188 §6.1). A yes names the notice it was given to, and a door
 * refuses one given to another (`wrong_notice`), so a row never says yes to
 * words its person did not have in front of them. A change of those words is
 * a new value here.
 *
 * ## Nothing is sent, so a way is something a person does
 *
 * `waysOf` turns one message's header lines, read again from the mailbox,
 * into what the person can do: open a link themselves, or send a mail from
 * their own mail program. Only for a message the old provider confirmed
 * (0188 §2.5). A link is answered with its host beside it, and a `mailto:` is
 * built from parsed parts; neither is ever stored.
 *
 * ## The old provider's own subscriptions page
 *
 * `PROVIDER_SUBSCRIPTION_PAGES` is EMPTY in this version. Each entry must come
 * from the provider's own page, named beside it with the date it was read,
 * as `NOT_TAKEN_ALONG` is held (`address-forms.ts`), and no such page could
 * be read on 2026-12-25. An entry is never written from memory.
 */

import {
  factsOfMessage,
  howOften,
  type CorrespondentKind,
  type HowOften,
  type MessageRead,
  type Offers,
} from './correspondents.ts';
import { firstLine, mailtoHref, unsubscribeWays } from './list-headers.ts';
import type { Bilingual } from './link-holder-refusals.ts';

/**
 * The version of the yes screen's notice (0188 §6.1). A change of its words is a new value.
 *
 * - `2026-12-25`: six sentences in a list, as the list was first built.
 * - `2026-12-26b`: five labelled lines, in the order of the privacy policy's
 *   §4.7 (what is read, what is kept, who sees it, what is sent, how long),
 *   and on managed the way to that policy beside the yes. The same things
 *   said, in fewer words; a list that exists keeps the notice its yes was
 *   given to.
 *
 * The words themselves are the web app's (`whoWrites.yes.*`), and
 * `a-yes-given-to-other-words.unit.test.ts` there holds them to this value:
 * words that change under the same value fail it.
 */
export const CORRESPONDENT_NOTICE = '2026-12-26b';

/**
 * The version of the notice a yes for AN ACCOUNT'S list is given to (0188
 * §12). Other words than a migration's: it says that the yes is for the
 * person's own mailbox, and that the list is kept 90 days from the yes. So it
 * is another notice, and a yes names which of the two it read.
 *
 * - `2026-12-26-account`: seven sentences in a list.
 * - `2026-12-26b-account`: the member's own word first, then the five
 *   labelled lines of a migration's notice, with an account's own term.
 */
export const CORRESPONDENT_ACCOUNT_NOTICE = '2026-12-26b-account';

/** The notice a yes for a list must name now, by what the list hangs on. */
export function correspondentNoticeFor(of: CorrespondentListOf): string {
  return of === 'account' ? CORRESPONDENT_ACCOUNT_NOTICE : CORRESPONDENT_NOTICE;
}

/** Who said yes, or marked a sender, on the appliance's own page: nobody signs in there. */
export const CORRESPONDENT_OPERATOR = 'operator';

// ---------------------------------------------------------------------------
// The scan's state
// ---------------------------------------------------------------------------

export const SCAN_STATES = ['never', 'queued', 'reading', 'finished', 'stopped'] as const;
export type ScanState = (typeof SCAN_STATES)[number];

/**
 * Why a scan that did not finish stopped, as a category and never a
 * provider's words: its time ran out, the source refused, access to the
 * source ended (a sign-in refused, a grant taken back, an organisation
 * closed, or a mailbox that is no longer its yes's person's or whose mail is
 * no longer copied), the source cannot be read for this, the list is switched off
 * where the reading runs, an operator's hold is open (`held`: it goes on by
 * itself when the hold ends), the run that read was cut short (`interrupted`:
 * the appliance was started again), or a fault of ours.
 */
export const SCAN_STOPPED_BECAUSE = [
  'time',
  'source_refused',
  'access_ended',
  'source_cannot',
  'switched_off',
  'held',
  'interrupted',
  'failed',
] as const;
export type ScanStoppedBecause = (typeof SCAN_STOPPED_BECAUSE)[number];

/** Messages one reading of a folder asks for at most; each part is written with its cursor. */
export const SCAN_PART = 500;

/**
 * A scan that is READING and last wrote this long ago is not under way any
 * more, whatever its row says: its job has an hour and stops taking work ten
 * minutes before (0188 §8.4), so a row untouched for longer belongs to a run
 * that died.
 */
export const SCAN_STALE_AFTER_MINUTES = 75;

/**
 * A scan that WAITS is believed for longer. The queue hands out one scan at a
 * time across every organisation (as each on-demand queue does), and one may
 * read for fifty minutes, so a scan with two before it waits past the limit
 * above while nothing is wrong. Four hours: room for four parts of other
 * mailboxes ahead of it, each an hour of its queue at most. A starting point,
 * chosen and not measured; a scan that waits under an operator's hold touches
 * its row each time it asks again, so a long hold does not use this up.
 */
export const SCAN_QUEUED_STALE_AFTER_MINUTES = 240;

/** Is a scan under way now? Reading, or waiting, and touched within the limit of that state. */
export function scanUnderWay(state: ScanState, touchedAt: Date | null, now: Date): boolean {
  if (state !== 'queued' && state !== 'reading') return false;
  if (touchedAt === null) return false;
  const believedFor = state === 'queued' ? SCAN_QUEUED_STALE_AFTER_MINUTES : SCAN_STALE_AFTER_MINUTES;
  return now.getTime() - touchedAt.getTime() < believedFor * 60_000;
}

/**
 * The state a person is shown: a scan whose run died reads as stopped, with
 * our own fault as the reason, never as reading for ever (hard rule 10).
 */
export function shownScanState(
  state: ScanState,
  touchedAt: Date | null,
  now: Date,
): { readonly state: ScanState; readonly died: boolean } {
  if ((state === 'queued' || state === 'reading') && !scanUnderWay(state, touchedAt, now)) {
    return { state: 'stopped', died: true };
  }
  return { state, died: false };
}

// ---------------------------------------------------------------------------
// What a person marked
// ---------------------------------------------------------------------------

/** What a person can say they did about a sender. `cleared` takes a mark off. */
export const CORRESPONDENT_ACTIONS = ['stopped', 'moved', 'kept', 'cleared'] as const;
export type CorrespondentAction = (typeof CORRESPONDENT_ACTIONS)[number];
/** A sender's mark: its newest action, where that is not `cleared`. */
export type CorrespondentMark = Exclude<CorrespondentAction, 'cleared'>;

export function isCorrespondentAction(value: unknown): value is CorrespondentAction {
  return typeof value === 'string' && (CORRESPONDENT_ACTIONS as ReadonlyArray<string>).includes(value);
}

// ---------------------------------------------------------------------------
// As stored (the store's shapes, `@openmig/ledger`)
// ---------------------------------------------------------------------------

/** One mailbox's list as its row holds it. */
/**
 * What a list hangs on (ledger migration 0079; workplan 0188 §12): a
 * migration, or an account that is in no migration of mail.
 */
export type CorrespondentListOf = 'migration' | 'account';

export interface StoredCorrespondentList {
  /** The list's key: the id of its migration, or of its account (`of`). */
  readonly anchorId: string;
  readonly of: CorrespondentListOf;
  readonly consentedBy: string;
  readonly consentedAt: Date;
  readonly notice: string;
  readonly periodFrom: Date | null;
  readonly scanState: ScanState;
  readonly scanStartedAt: Date | null;
  readonly scanTouchedAt: Date | null;
  readonly scanEndedAt: Date | null;
  readonly foldersTotal: number | null;
  readonly foldersRead: number;
  readonly messagesRead: number;
  readonly stoppedBecause: string | null;
  /** Where each folder's reading ended, by folder path. */
  readonly folderCursors: Readonly<Record<string, string>>;
  /** Which mail server stamped how many of the messages read (`stampOf`). */
  readonly stampCounts: Readonly<Record<string, number>>;
}

/** One sender as its row holds it, with its newest mark. */
export interface StoredCorrespondent {
  readonly id: string;
  readonly senderKey: string;
  readonly kind: CorrespondentKind;
  readonly displayName: string | null;
  readonly nameAt: Date | null;
  readonly domain: string;
  readonly listId: string | null;
  readonly messages: number;
  readonly confirmedMessages: number;
  readonly firstSeenAt: Date | null;
  readonly lastSeenAt: Date | null;
  readonly lastRef: string | null;
  readonly offers: Offers;
  readonly lastConfirmed: boolean;
  readonly mark: CorrespondentMark | null;
  readonly markedAt: Date | null;
}

// ---------------------------------------------------------------------------
// On the wire
// ---------------------------------------------------------------------------

/** `GET /correspondents`: is the feature on here, and which mailboxes are yours. */
export interface CorrespondentOverview {
  readonly enabled: boolean;
  /** The mailboxes of your own migrations. */
  readonly mailboxes: ReadonlyArray<CorrespondentMailbox>;
  /**
   * The accounts a list can be made from before they are in any migration
   * (0188 §12): empty wherever that is not turned on, and always on the
   * appliance, which has no account apart from its migrations.
   */
  readonly accounts: ReadonlyArray<CorrespondentAccount>;
}

/** One account, in no migration of mail, that a list can be made from. */
export interface CorrespondentAccount {
  readonly accountId: string;
  /** The account's address, or its name where it has none. */
  readonly mailbox: string;
  /** Whether the one asking gave a yes for it. */
  readonly consented: boolean;
}

/** One mailbox of yours that a list can be made for. */
export interface CorrespondentMailbox {
  readonly mappingId: string;
  /** The mailbox's address, or the migration's name where it has none. */
  readonly mailbox: string;
  /** Whether a yes was given for it. */
  readonly consented: boolean;
  /** Why no reading of it can start now (`whyNoReadingNow`), or null where one can. */
  readonly cannotStart: CannotStart | null;
  /**
   * The account this mailbox's mail is read from, where the edition has a
   * page of accounts: that page leads from the account's row to this list
   * (0188 §12.4). Null on the appliance, which has no such page, and for a
   * mailbox whose row names no account.
   */
  readonly accountId: string | null;
}

/** How far the reading came, as a person is shown it. */
export interface CorrespondentScan {
  readonly state: ScanState;
  readonly startedAt: string | null;
  readonly endedAt: string | null;
  readonly foldersTotal: number | null;
  readonly foldersRead: number;
  readonly messagesRead: number;
  /** A category (`SCAN_STOPPED_BECAUSE`), or null. */
  readonly stoppedBecause: string | null;
  /** The start of the period looked at, once a scan began. */
  readonly periodFrom: string | null;
}

/**
 * Whether a new address is CONFIRMED for the mailbox: then a sender can be
 * moved or stopped, else only stopped (0188 §1.2). `changes: false` says that
 * no confirmed row names this mailbox, and nothing more: the address may stay,
 * or it may change with nobody having confirmed the new one yet. No sentence
 * built on it may say that the address stays (the owner's first reading on
 * the OTA stack, 2026-12-26: a mailbox leaving its provider was told so).
 */
export type CorrespondentAddress =
  | { readonly changes: true; readonly newAddress: string }
  | { readonly changes: false };

/** One sender as the list shows it. Never a link, never a reference into the mailbox. */
export interface CorrespondentRow {
  readonly id: string;
  readonly kind: CorrespondentKind;
  /** The name beside the address or the list's own phrase. Always shown with `domain`. */
  readonly name: string | null;
  readonly domain: string;
  readonly messages: number;
  readonly firstSeenAt: string | null;
  readonly lastSeenAt: string | null;
  readonly howOften: HowOften | null;
  /** Which kinds of unsubscribe its newest message offers. */
  readonly offers: Offers;
  /** Did the old provider confirm its newest message's sender? */
  readonly confirmed: boolean;
  readonly mark: CorrespondentMark | null;
  readonly markedAt: string | null;
}

/** `GET /correspondents/{mappingId}`. */
export interface CorrespondentListView {
  /** What the list hangs on: a migration, or an account that is in no migration of mail (0188 §12). */
  readonly of: CorrespondentListOf;
  /** The migration, for a migration's list; null for an account's. */
  readonly mappingId: string | null;
  /** The account, for a list made from an account; null for a migration's. */
  readonly accountId: string | null;
  readonly mailbox: string;
  /** The notice a yes must name now (`correspondentNoticeFor`). */
  readonly notice: string;
  /** The yes, or null while none was given: then nothing below was read. */
  readonly consent: { readonly at: string; readonly notice: string } | null;
  readonly scan: CorrespondentScan | null;
  /**
   * Why no reading of this mailbox can start now (`whyNoReadingNow`), or null
   * where one can: the list's 90 days are over. The page says it BEFORE
   * anything is pressed: it asks no yes and offers no start that would only
   * be refused.
   */
  readonly cannotStart: CannotStart | null;
  readonly address: CorrespondentAddress;
  readonly senders: ReadonlyArray<CorrespondentRow>;
}

/** One thing a person can do about a sender. Nothing here is done by Ownpace. */
export type CorrespondentWay =
  | { readonly kind: 'link'; readonly url: string; readonly host: string }
  | { readonly kind: 'mail'; readonly href: string; readonly address: string; readonly subject: string | null }
  | { readonly kind: 'provider_page'; readonly url: string; readonly host: string; readonly provider: string };

/** Why no way is offered: the sender was not confirmed, or its last message is no longer where it was. */
export type CorrespondentWithheld = 'not_confirmed' | 'message_gone';

/** `GET /correspondents/{mappingId}/senders/{correspondentId}`. */
export interface CorrespondentDetail {
  readonly sender: CorrespondentRow;
  readonly ways: ReadonlyArray<CorrespondentWay>;
  readonly withheld: CorrespondentWithheld | null;
  readonly address: CorrespondentAddress;
}

/** `POST /correspondents/{mappingId}/scan`: a scan was started, or one already under way was joined. */
export interface CorrespondentScanStarted {
  readonly started: true;
  readonly scan: CorrespondentScan;
}

const iso = (at: Date | null): string | null => (at === null ? null : at.toISOString());

/** A stored list's scan as a person is shown it, a dead run read as stopped. */
export function scanViewOf(list: StoredCorrespondentList, now: Date): CorrespondentScan | null {
  if (list.scanState === 'never') return null;
  const shown = shownScanState(list.scanState, list.scanTouchedAt, now);
  return {
    state: shown.state,
    startedAt: iso(list.scanStartedAt),
    endedAt: shown.died ? iso(list.scanTouchedAt) : iso(list.scanEndedAt),
    foldersTotal: list.foldersTotal,
    foldersRead: list.foldersRead,
    messagesRead: list.messagesRead,
    stoppedBecause: shown.died ? 'failed' : list.stoppedBecause,
    periodFrom: iso(list.periodFrom),
  };
}

/** A stored sender as the list shows it. */
/**
 * One sender as its row is shown. `stamped` is whether this mailbox has a
 * provider that stamps its mail (`stampOf`): without one no line confirms
 * anything, and the row says so rather than repeat what a sender wrote of
 * itself.
 */
export function correspondentRowOf(stored: StoredCorrespondent, stamped = true): CorrespondentRow {
  return {
    id: stored.id,
    kind: stored.kind,
    name: stored.displayName,
    domain: stored.domain,
    messages: stored.messages,
    firstSeenAt: iso(stored.firstSeenAt),
    lastSeenAt: iso(stored.lastSeenAt),
    howOften:
      stored.firstSeenAt === null || stored.lastSeenAt === null
        ? null
        : howOften(stored.messages, stored.firstSeenAt.getTime(), stored.lastSeenAt.getTime()),
    offers: stored.offers,
    confirmed: stored.lastConfirmed && stamped,
    mark: stored.mark,
    markedAt: iso(stored.markedAt),
  };
}

// ---------------------------------------------------------------------------
// The old provider's own subscriptions page
// ---------------------------------------------------------------------------

/** One provider's own page where its users manage their subscriptions. */
export interface ProviderSubscriptionPage {
  /** The source kind it is offered for (`connection.kind`). */
  readonly kind: string;
  readonly provider: string;
  readonly url: string;
  /** The provider's own page that says so, and the day it was read. */
  readonly source: string;
  readonly readOn: string;
}

/**
 * EMPTY, on purpose (see the header): no provider's page could be read on
 * 2026-12-25, and an entry is never written from memory.
 */
export const PROVIDER_SUBSCRIPTION_PAGES: ReadonlyArray<ProviderSubscriptionPage> = [];

// ---------------------------------------------------------------------------
// What a person can do about one sender
// ---------------------------------------------------------------------------

/**
 * The ways one message offers, read again from the mailbox (0188 §6.3).
 *
 * `message_gone` when the message is no longer where it was, or what is there
 * now is not this sender's. `not_confirmed` when the old provider did not
 * confirm the sender: then nothing is offered, whatever the message says.
 * Otherwise each `https:` link with its host and each `mailto:` as a draft's
 * address, in the message's own order, then the provider's own page where
 * the list has one for this kind of source.
 */
export function waysOf(
  message: MessageRead | null,
  sender: { readonly senderKey: string },
  /**
   * The server that stamps this mailbox's mail (`stampOf` of the list's own
   * counts), or null where none does. A line that says a sender was confirmed
   * counts only when that server wrote it: without this, a sender's own line
   * would confirm itself at a provider that writes none.
   */
  stamp: string | null,
  sourceKind?: string,
): { readonly ways: CorrespondentWay[]; readonly withheld: CorrespondentWithheld | null } {
  if (message === null) return { ways: [], withheld: 'message_gone' };
  const facts = factsOfMessage(message);
  if (facts === null || facts.key !== sender.senderKey) return { ways: [], withheld: 'message_gone' };
  if (!facts.confirmed || stamp === null || facts.stampedBy !== stamp) return { ways: [], withheld: 'not_confirmed' };
  const ways: CorrespondentWay[] = unsubscribeWays(firstLine(message.lines, 'List-Unsubscribe')).map((way) =>
    way.kind === 'https'
      ? { kind: 'link', url: way.url, host: way.host }
      : { kind: 'mail', href: mailtoHref(way), address: way.address, subject: way.subject ?? null },
  );
  for (const page of PROVIDER_SUBSCRIPTION_PAGES) {
    if (page.kind !== sourceKind) continue;
    ways.push({ kind: 'provider_page', url: page.url, host: new URL(page.url).hostname, provider: page.provider });
  }
  return { ways, withheld: null };
}

// ---------------------------------------------------------------------------
// The switch
// ---------------------------------------------------------------------------

/** The deployment switch's name (0188 §8.7). Off by default in both editions. */
export const WHO_WRITES_SWITCH = 'OWNPACE_WHO_WRITES';

/**
 * Is the list of who writes turned on in this deployment? Only exactly
 * `true` is on. On managed it may be set only after the privacy texts that
 * say it are approved by the owner and merged (ADR-0056).
 */
export function whoWritesAvailability(env: Readonly<Record<string, string | undefined>>): boolean {
  return env[WHO_WRITES_SWITCH] === 'true';
}

/** The second switch's name (0188 §12): a list made from an account. Off by default. */
export const WHO_WRITES_ACCOUNTS_SWITCH = 'OWNPACE_WHO_WRITES_ACCOUNTS';

/**
 * May a list be made from an account that is in no migration, in this
 * deployment? Only where the list itself is on AND this second switch is
 * exactly `true`. A switch of its own, because the privacy policy does not
 * say this yet: it names a mailbox's mail migration, and an account in no
 * migration has none. So this is off wherever the first switch is on today,
 * until somebody sets it (0188 §12).
 */
export function whoWritesFromAccountsAvailability(env: Readonly<Record<string, string | undefined>>): boolean {
  return whoWritesAvailability(env) && env[WHO_WRITES_ACCOUNTS_SWITCH] === 'true';
}

// ---------------------------------------------------------------------------
// Whose mailbox it is
// ---------------------------------------------------------------------------

/**
 * WHO MAY SEE A LIST (0188 §4, D4; ADR-0056): only the person signed in, for
 * their own mailbox. On managed a mailbox is yours when its migration is with
 * the person you said you are (`person.user_id`, ADR-0050). Not an owner's or
 * admin's view of somebody else's, not a mailbox with nobody, and no role
 * changes that. The appliance has no sign-in and one implicit person, whoever
 * types on its page (0188 §11 A1): `signedIn: false` there.
 */
export function listIsYours(who: {
  /** Does this deployment sign people in? False on the appliance. */
  readonly signedIn: boolean;
  /** The signed-in member's own id, where there is one. */
  readonly viewer?: string | null;
  /** The member the migration's person is, or null where it is with nobody or its person is no member. */
  readonly personIsMember?: string | null;
}): boolean {
  if (!who.signedIn) return true;
  if (who.viewer === undefined || who.viewer === null || who.viewer === '') return false;
  return who.personIsMember === who.viewer;
}

/**
 * WHO MAY MAKE, SEE AND USE A LIST MADE FROM AN ACCOUNT (0188 §12, §11 A23).
 *
 * An account in no migration is with no person, so the rule above has
 * nothing to ask. What holds instead:
 *
 *  - only somebody SIGNED IN, as everywhere on managed;
 *  - while there is no list, any member may give the yes, and the yes says
 *    that the mailbox is their own: the notice an account's yes is given to
 *    says so in its first line (`CORRESPONDENT_ACCOUNT_NOTICE`);
 *  - once there is a list, it is its yes's member's and nobody else's. No
 *    owner's or admin's view, and no second yes beside it.
 *
 * WHAT THIS RESTS ON, SAID PLAINLY: the member's own word that the mailbox is
 * theirs. Who added an account is recorded nowhere, and in a household it is
 * often the owner who adds everybody's. It is the trust a migration's list
 * rests on too, where any member can say which person they are (0188 §4).
 */
export function accountListIsYours(who: {
  /** The signed-in member's own id. */
  readonly viewer?: string | null;
  /** The member whose yes the account's list carries, or null while there is none. */
  readonly listBy: string | null;
}): boolean {
  if (who.viewer === undefined || who.viewer === null || who.viewer === '') return false;
  return who.listBy === null || who.listBy === who.viewer;
}

/**
 * AN ACCOUNT, AS A LIST READS IT (0188 §12). What the managed API says of one
 * `connection` row before a list is made from it; the rule below reads only
 * this. The appliance has no such thing: its accounts are its migrations'.
 */
export interface CorrespondentAccountFacts {
  readonly accountId: string;
  /** The account's address as a person knows it, or its name where it has none. */
  readonly shown: string;
  /** Every address of the account, as matching keys (`addressKey`): what it sent itself is skipped. */
  readonly ownKeys: ReadonlyArray<string>;
  /** The kind of the account (`connection.kind`). */
  readonly sourceKind: string;
  /** Is it an account mail is copied FROM? A destination is never read for a list. */
  readonly isSource: boolean;
  /** Does an account of this kind carry mail at all? */
  readonly carriesMail: boolean;
  /**
   * Does the account hold its own sign-in? One saved for a person to connect
   * through their link does not: its sign-in is that person's, on their
   * migrations, and so is its list.
   */
  readonly holdsItsSignIn: boolean;
  /** Is this a test organisation? It reads only what is marked, and a marker is a migration's. */
  readonly testOrganisation: boolean;
  /** The migrations that copy mail from this account. With one, its list is that migration's. */
  readonly mailMigrations: ReadonlyArray<string>;
}

/**
 * May a list be made from this account, as far as the account goes? Null
 * where it may. In this order, so that the sentence is about the first thing
 * that is in the way.
 */
export function accountListMayBe(account: CorrespondentAccountFacts): CorrespondentRefusal | null {
  if (!account.isSource) return notASourceAccount();
  if (!account.carriesMail) return accountHasNoMail();
  if (account.mailMigrations.length > 0) return inAMigration(account.mailMigrations[0]!);
  if (!account.holdsItsSignIn) return accountNotConnected();
  if (account.testOrganisation) return notInATestOrganisation();
  return null;
}

// ---------------------------------------------------------------------------
// The mailbox a list is for
// ---------------------------------------------------------------------------

/**
 * What each edition says of the mailbox a list is for, from its own records:
 * the managed API from the migration's rows, the appliance from its
 * configuration. The rules below read only this.
 */
export interface CorrespondentMailboxFacts {
  readonly mappingId: string;
  /** The mailbox's address as a person knows it, or the migration's name where it has none. */
  readonly shown: string;
  /** Every address of the account, as matching keys (`addressKey`): what it sent itself is skipped. */
  readonly ownKeys: ReadonlyArray<string>;
  /** The kind of the source it is read from (`connection.kind`). */
  readonly sourceKind: string;
  /** Does the migration copy mail at all? */
  readonly copiesMail: boolean;
  /**
   * When the mailbox's mail migration finished (its mail data type is `done`),
   * or null while it has not. A list is deleted 90 days after this, so none
   * is made once those days are over (`listTermOver`).
   */
  readonly mailMigrationEndedAt: Date | null;
}

/** A list is deleted this many days after its mailbox's mail migration finished (0188 §10 D7). */
export const CORRESPONDENT_LIST_KEPT_DAYS = 90;

/**
 * ARE THE LIST'S 90 DAYS OVER? A list is deleted at the latest 90 days after
 * its mailbox's mail migration finished (0188 §10 D7; the privacy policy's
 * §4.7), by the nightly clean-up. So none is MADE after that day either: a
 * yes given later would make a list that is kept past its term until the
 * next night, and then gone under the person's hands. A migration that is
 * kept copying has not finished, and its term has not begun.
 */
export function listTermOver(mailbox: Pick<CorrespondentMailboxFacts, 'mailMigrationEndedAt'>, now: Date): boolean {
  const ended = mailbox.mailMigrationEndedAt;
  return ended !== null && now.getTime() - ended.getTime() > CORRESPONDENT_LIST_KEPT_DAYS * 24 * 60 * 60 * 1000;
}

/** Why no reading of a mailbox can start now: a code a page says in its own words. */
export type CannotStart = typeof TERM_OVER;

/**
 * WHY NO READING CAN START NOW, as far as the mailbox goes, or null where
 * one can. The list's own answer carries it, so that a page says it BEFORE
 * anything is pressed, and the doors refuse by the same rule (`scanMayStart`,
 * and the yes for `term_over`).
 *
 * IT DOES NOT WAIT FOR THE FIRST COPY OF THE MAILBOX'S MAIL. Until
 * 2026-12-26 it did, so that a reading never competed with that copy for the
 * old provider's patience. The owner's first reading on the OTA stack met
 * that wait, and asked: *"Why can it not read it before a migration?? Maybe
 * one likes to cleanup first?"* Somebody who tidies up before or while their
 * mail is copied is the very person the list is for, and what the wait
 * guarded is guarded otherwise: a reading asks nine header lines a message
 * and no message, in parts, and a provider that refuses ends that part as
 * `source_refused`, to be gone on with later.
 */
export function whyNoReadingNow(mailbox: Pick<CorrespondentMailboxFacts, 'mailMigrationEndedAt'>, now: Date): CannotStart | null {
  return listTermOver(mailbox, now) ? TERM_OVER : null;
}

/**
 * May a scan of this mailbox start, as far as the mailbox goes? Not where
 * the migration copies no mail, and not once the list's 90 days are over.
 * Whether its first copy of mail is in is not asked (`whyNoReadingNow`).
 */
export function scanMayStart(
  mailbox: Pick<CorrespondentMailboxFacts, 'copiesMail' | 'mailMigrationEndedAt'>,
  now: Date,
): CorrespondentRefusal | null {
  if (!mailbox.copiesMail) return noMailHere();
  return whyNoReadingNow(mailbox, now) === TERM_OVER ? termOver() : null;
}

/**
 * Is a new address confirmed for the mailbox? It is when a CONFIRMED row of
 * the organisation's address changes has one of the mailbox's own addresses
 * for its old address (ADR-0055). Then a sender can be moved or stopped; else
 * only stopped (0188 §1.2). No row says only that none is confirmed.
 */
export function addressOfMailbox(
  ownKeys: ReadonlyArray<string>,
  confirmed: ReadonlyArray<{ readonly oldKey: string; readonly newAddress: string }>,
): CorrespondentAddress {
  const row = confirmed.find((change) => ownKeys.includes(change.oldKey));
  return row === undefined ? { changes: false } : { changes: true, newAddress: row.newAddress };
}

// ---------------------------------------------------------------------------
// Refusals
// ---------------------------------------------------------------------------

export const WHO_WRITES_NOT_ENABLED = 'not_enabled';
export const NOT_YOUR_MAILBOX = 'not_your_mailbox';
export const MAILBOX_NOT_FOUND = 'mailbox_not_found';
export const NO_MAIL_HERE = 'no_mail_here';
export const NO_YES = 'no_yes';
export const WRONG_NOTICE = 'wrong_notice';
export const TERM_OVER = 'term_over';
export const ALREADY_SCANNING = 'already_scanning';
export const SCAN_PACE = 'scan_pace';
export const SENDER_NOT_FOUND = 'sender_not_found';
export const NOTHING_TO_MOVE = 'nothing_to_move';
export const INVALID_CORRESPONDENT_REQUEST = 'invalid_request';
export const MAILBOX_NOT_READABLE = 'mailbox_not_readable';
export const ACCOUNTS_NOT_ENABLED = 'accounts_not_enabled';
export const ACCOUNT_NOT_FOUND = 'account_not_found';
export const LIST_IS_SOMEBODY_ELSES = 'list_is_somebody_elses';
export const NOT_A_SOURCE_ACCOUNT = 'not_a_source_account';
export const ACCOUNT_HAS_NO_MAIL = 'account_has_no_mail';
export const ACCOUNT_NOT_CONNECTED = 'account_not_connected';
export const IN_A_MIGRATION = 'in_a_migration';
export const NOT_IN_A_TEST_ORGANISATION = 'not_in_a_test_organisation';

/** A refusal as it is answered: `{error, message, messageNl}`, and what it names. */
export interface CorrespondentRefusal {
  readonly error: string;
  readonly message: string;
  readonly messageNl: string;
  /** For `scan_pace`: when the next scan may start. */
  readonly nextScanAt?: string;
  /** For `in_a_migration`: the migration whose page the mailbox's list is on. */
  readonly mappingId?: string;
}

/** The status a refusal is answered with. */
export function correspondentRefusalStatus(refusal: CorrespondentRefusal): 400 | 403 | 404 | 409 {
  switch (refusal.error) {
    case NOT_YOUR_MAILBOX:
    case LIST_IS_SOMEBODY_ELSES:
      return 403;
    case MAILBOX_NOT_FOUND:
    case ACCOUNT_NOT_FOUND:
    case SENDER_NOT_FOUND:
      return 404;
    case INVALID_CORRESPONDENT_REQUEST:
      return 400;
    default:
      return 409;
  }
}

function refusal(error: string, text: Bilingual, extra: Partial<CorrespondentRefusal> = {}): CorrespondentRefusal {
  return { error, message: text.en, messageNl: text.nl, ...extra };
}

/** The switch is off in this deployment. */
export function whoWritesNotEnabled(): CorrespondentRefusal {
  return refusal(WHO_WRITES_NOT_ENABLED, {
    en: 'The list of who writes to a mailbox is not turned on here.',
    nl: 'De lijst van wie er naar een mailbox schrijft staat hier niet aan.',
  });
}

/** The mailbox is somebody else's, or nobody's. */
export function notYourMailbox(): CorrespondentRefusal {
  return refusal(NOT_YOUR_MAILBOX, {
    en:
      'This list is only for the person whose mailbox it is. Open one of your own migrations, ' +
      'or first say on the Migrations page which person you are.',
    nl:
      'Deze lijst is alleen voor de persoon van wie de mailbox is. Open een van uw eigen migraties, ' +
      'of geef eerst op de pagina Migraties aan welke persoon u bent.',
  });
}

export function mailboxNotFound(): CorrespondentRefusal {
  return refusal(MAILBOX_NOT_FOUND, {
    en: 'This migration was not found. It may have been deleted.',
    nl: 'Deze migratie is niet gevonden. Misschien is ze verwijderd.',
  });
}

/** A list made from an account is not turned on in this deployment (the second switch, 0188 §12). */
export function accountsNotEnabled(): CorrespondentRefusal {
  return refusal(ACCOUNTS_NOT_ENABLED, {
    en: 'Making this list from an account that is in no migration is not turned on here.',
    nl: 'Deze lijst maken van een account dat in geen migratie staat, staat hier niet aan.',
  });
}

export function accountNotFound(): CorrespondentRefusal {
  return refusal(ACCOUNT_NOT_FOUND, {
    en: 'This account was not found. It may have been deleted.',
    nl: 'Dit account is niet gevonden. Misschien is het verwijderd.',
  });
}

/** An account's list is its yes's member's, and nobody else's (`accountListIsYours`). */
export function listIsSomebodyElses(): CorrespondentRefusal {
  return refusal(LIST_IS_SOMEBODY_ELSES, {
    en: 'Another member made the list for this mailbox, and only they can see it.',
    nl: 'Een ander lid heeft de lijst voor deze mailbox gemaakt, en alleen dat lid kan haar zien.',
  });
}

/** A destination is never read for a list. */
export function notASourceAccount(): CorrespondentRefusal {
  return refusal(NOT_A_SOURCE_ACCOUNT, {
    en: 'This list is made from the mailbox you are leaving. This account is one you are going to.',
    nl: 'Deze lijst wordt gemaakt van de mailbox die u verlaat. Dit account is er een waar u naartoe gaat.',
  });
}

export function accountHasNoMail(): CorrespondentRefusal {
  return refusal(ACCOUNT_HAS_NO_MAIL, {
    en: 'This account has no mailbox, so there is nothing to make a list from.',
    nl: 'Dit account heeft geen mailbox, dus er is niets om een lijst van te maken.',
  });
}

/** An account saved for a person to connect: its sign-in, and its list, are that person's. */
export function accountNotConnected(): CorrespondentRefusal {
  return refusal(ACCOUNT_NOT_CONNECTED, {
    en: 'This account is waiting to be connected by the person whose it is. Their list is made on the page of their migration.',
    nl: 'Dit account wacht tot de persoon van wie het is het verbindt. De lijst wordt gemaakt op de pagina van de migratie van die persoon.',
  });
}

/** The account is read by a migration of mail: its list is that migration's. */
export function inAMigration(mappingId: string): CorrespondentRefusal {
  return refusal(
    IN_A_MIGRATION,
    {
      en: 'This mailbox is in a migration. Its list is on the page of that migration.',
      nl: 'Deze mailbox staat in een migratie. De lijst staat op de pagina van die migratie.',
    },
    { mappingId },
  );
}

/** A test organisation reads only what is marked, and a marker is a migration's (ADR-0053). */
export function notInATestOrganisation(): CorrespondentRefusal {
  return refusal(NOT_IN_A_TEST_ORGANISATION, {
    en: 'A test organisation reads only what is marked for the test, so no list is made from an account here. Make it from a migration.',
    nl: 'Een testorganisatie leest alleen wat voor de test is gemarkeerd. Daarom wordt hier geen lijst van een account gemaakt. Maak haar van een migratie.',
  });
}

/** The migration copies no mail, so there is no mailbox to read. */
export function noMailHere(): CorrespondentRefusal {
  return refusal(NO_MAIL_HERE, {
    en: 'This migration copies no mail, so there is no mailbox to make a list for.',
    nl: 'Deze migratie kopieert geen mail, dus er is geen mailbox om een lijst van te maken.',
  });
}

/** Nothing is read before the yes. */
export function noYes(): CorrespondentRefusal {
  return refusal(NO_YES, {
    en: 'Nothing is read for this list until you have said yes on its page. Open the page and read what it says first.',
    nl: 'Voor deze lijst wordt niets gelezen voordat u op de pagina ja hebt gezegd. Open de pagina en lees eerst wat er staat.',
  });
}

/** The yes named other words than the screen carries now. */
export function wrongNotice(): CorrespondentRefusal {
  return refusal(WRONG_NOTICE, {
    en: 'The words on this page have changed since it was opened. Reload the page, read them again, and then say yes.',
    nl: 'De tekst op deze pagina is veranderd sinds u haar opende. Laad de pagina opnieuw, lees de tekst nog eens, en zeg dan ja.',
  });
}

/** The list's 90 days are over (`listTermOver`): none is made any more, and no yes is taken for one. */
export function termOver(): CorrespondentRefusal {
  return refusal(TERM_OVER, {
    en: "This mailbox's mail migration finished more than 90 days ago, so a list can no longer be made for it.",
    nl: 'De mailmigratie van deze mailbox is meer dan 90 dagen geleden afgerond. Daarom kan er geen lijst meer voor worden gemaakt.',
  });
}

export function alreadyScanning(): CorrespondentRefusal {
  return refusal(ALREADY_SCANNING, {
    en: 'This mailbox is being read for the list right now. Wait until that is done.',
    nl: 'Deze mailbox wordt nu al gelezen voor de lijst. Wacht tot dat klaar is.',
  });
}

/** On Free a scan follows the pace of a pass (0188 §11 A12). */
export function scanPace(nextScanAt: Date): CorrespondentRefusal {
  return refusal(
    SCAN_PACE,
    {
      en: 'On Free this mailbox is read for the list once a day at most. You can look again later.',
      nl: 'Met Gratis wordt deze mailbox hooguit één keer per dag voor de lijst gelezen. U kunt later opnieuw kijken.',
    },
    { nextScanAt: nextScanAt.toISOString() },
  );
}

export function senderNotFound(): CorrespondentRefusal {
  return refusal(SENDER_NOT_FOUND, {
    en: 'This sender is not on the list any more. Reload the page.',
    nl: 'Deze afzender staat niet meer op de lijst. Laad de pagina opnieuw.',
  });
}

/**
 * *I gave them my new address* where no new address is confirmed for the
 * mailbox (0188 §1.2). It says what is known, that none is confirmed, and
 * never that the address stays: that is not known from a row's absence.
 */
export function nothingToMove(): CorrespondentRefusal {
  return refusal(NOTHING_TO_MOVE, {
    en: 'No new address is confirmed for this mailbox, so there is none to give a sender. You can mark it as stopped or kept.',
    nl: 'Voor deze mailbox is geen nieuw adres bevestigd, dus er is geen om aan een afzender door te geven. U kunt aangeven dat u bent gestopt of dat u het houdt.',
  });
}

/**
 * The old mailbox could not be read when a sender was opened. Said in our own
 * words: what the provider answered stays out of the answer.
 */
export function mailboxNotReadable(): CorrespondentRefusal {
  return refusal(MAILBOX_NOT_READABLE, {
    en: 'The old mailbox could not be read just now, so this sender’s ways to unsubscribe could not be looked up. Try again later.',
    nl: 'De oude mailbox kon nu niet worden gelezen, dus de manieren om u bij deze afzender af te melden konden niet worden opgezocht. Probeer het later opnieuw.',
  });
}

export function invalidCorrespondentRequest(text: Bilingual): CorrespondentRefusal {
  return refusal(INVALID_CORRESPONDENT_REQUEST, text);
}

/** A body that names no action a person can mark. */
export function notAnAction(): CorrespondentRefusal {
  return invalidCorrespondentRequest({
    en: 'Say what you did: stopped, moved, kept, or cleared to take the mark off.',
    nl: 'Geef aan wat u hebt gedaan: gestopt, aangepast, houden, of wissen om de markering weg te halen.',
  });
}

/** A yes that names no notice. */
export function noticeMissing(): CorrespondentRefusal {
  return invalidCorrespondentRequest({
    en: 'A yes names the notice it was given to. Reload the page and say yes there.',
    nl: 'Een ja noemt de tekst waarop het is gegeven. Laad de pagina opnieuw en zeg daar ja.',
  });
}
