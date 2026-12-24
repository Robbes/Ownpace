// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Sharing one calendar at Nextcloud (workplan 0171 T7; ADR-0032).
 *
 * A calendar is not a file, and Nextcloud's share API for files
 * (`nextcloud-ocs.ts`) knows nothing of it. Its calendars are shared where
 * they live, over CalDAV: a POST to the calendar's own address, as Nextcloud's
 * own calendar library sends it, naming the account and whether it may change
 * the calendar. Whether Nextcloud tells that person, and how, is theirs and
 * its administrator's to set there; nothing is sent from here (ADR-0032 §4).
 *
 * ## 200 does not mean that it was shared
 *
 * Nextcloud passes over a person it does not know, or whom this account may
 * not share with, in silence, and answers 200. So the calendar's own list of
 * who it is shared with is read back, and only a person who is in it, with the
 * access that was asked for, has been shared with.
 *
 * ## What is there already stays
 *
 * The list is read before anything is asked too. A person who is in it already
 * was put there by hand, or by an earlier press, and stays as they are: after
 * the switch nothing of ours changes what somebody set there (ADR-0048).
 * Nextcloud itself would overwrite the access without a word.
 *
 * ## Who the person is there
 *
 * A calendar can be shared with an account alone; there is no share by mail as
 * a file has. The account by the name of the grantee is taken first, as the
 * share of a file takes it (`createNextcloudShare`): a login may be an address.
 * Then the one account that has the address (`nextcloud-accounts.ts`). None, or
 * several, and a person says which.
 *
 * A refusal is an answer, in parts (`ShareRefused`), and `reason` is for the
 * log: it holds what failed, and neither the calendar nor anybody's name.
 */

import {
  calendarShareIn,
  firstPlainTextOf,
  textsOf,
  whatHappened,
  withoutTrailing,
  type CalendarShareRefusal,
  type ShareRefused,
} from '@openmig/shared';
import type { HttpClient, HttpResponse } from './dav-http.types.ts';
import { sharingIn } from './dav-sharing.ts';
import { HREF, RESPONSE, accountIn, askDav, davNamed, isServersOwn, sameAccount, whoIsThere, xmlDecoded } from './nextcloud-accounts.ts';

export interface NextcloudCalendarOptions {
  /** The DAV address the target connection stores: what every address the migration keeps is under. */
  readonly url: string;
  readonly username: string;
  readonly password: string;
  readonly httpClient: HttpClient;
}

export interface CalendarShareRequest {
  /** The calendar there, by the address the migration keeps with what it copied into it. */
  readonly calendar: string;
  /** The name of an account there, or an address that one account has. */
  readonly shareWith: string;
  readonly access: 'read' | 'write';
}

export type CalendarShareOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string; readonly said: ShareRefused };

type Refused = Extract<CalendarShareOutcome, { ok: false }>;

const refused = (why: CalendarShareRefusal, reason: string, status?: number): Refused => ({
  ok: false,
  reason,
  said: { kind: 'calendar', why, ...(status === undefined ? {} : { status }) },
});

/** Who is known at the server, and what they may do, as the calendar's own list has it. */
type Access = 'read' | 'write' | undefined;

/** The calendar as it is there now, or why it cannot be shared. */
interface CalendarThere {
  readonly ok: true;
  /** The name of the account it is in. */
  readonly owner: string | undefined;
  /** Where accounts are, as its owner's address shows: `…/principals/users/`. */
  readonly accounts: string | undefined;
  readonly accessOf: (account: string) => Access;
}

const OWNER = davNamed('owner');

/**
 * Where accounts are, from the address the server gives the calendar's owner:
 * its path, at the server that was asked. The sign-in goes with every request,
 * so a host that an answer names is not followed (as in `jmap-target.ts`).
 */
function accountsAt(owner: string, address: string): string {
  const there = new URL(address);
  there.pathname = new URL('../', new URL(`${withoutTrailing(owner, '/')}/`, address)).pathname;
  return there.href;
}

class CalendarsAt {
  private readonly options: NextcloudCalendarOptions;

  constructor(options: NextcloudCalendarOptions) {
    this.options = options;
  }

  /** The address of something the migration keeps, as its writer builds it (`caldav-target-writer.ts`). */
  under(path: string): string {
    return `${withoutTrailing(this.options.url, '/')}/${path.replace(/^\/+/, '')}`;
  }

  ask(method: string, url: string, body: string, depth?: string): Promise<HttpResponse> {
    return askDav(this.options, { method, url, body, ...(depth === undefined ? {} : { depth }) });
  }
}

const serverAnswered = (status: number, asking: string): Refused => ({
  ok: false,
  reason: `the calendar server answered ${status} when asked ${asking}`,
  said: { kind: 'answered', status, ocs: false },
});
/** A status that is about the sign-in or the server, and not about this calendar or this person. */
const serversOwn = (status: number, asking: string): Refused | undefined =>
  isServersOwn(status) ? serverAnswered(status, asking) : undefined;

/** The calendar and its own list of who it is shared with, as they are now. */
async function calendarThere(at: CalendarsAt, address: string): Promise<CalendarThere | Refused> {
  const answer = await at.ask(
    'PROPFIND',
    address,
    '<D:propfind xmlns:D="DAV:"><D:prop><D:resourcetype/><D:owner/><OC:invite xmlns:OC="http://owncloud.org/ns"/>' +
      '<NC:deleted-at xmlns:NC="http://nextcloud.com/ns"/></D:prop></D:propfind>',
    '0',
  );
  const down = serversOwn(answer.status, 'about the calendar');
  if (down) return down;
  if (answer.status === 404) return refused('calendarGone', 'the calendar is not at the address the migration keeps for it');
  if (answer.status !== 207) {
    return refused('calendarRefused', `the calendar server answered ${answer.status} when asked about the calendar`, answer.status);
  }
  const response = textsOf(answer.body, RESPONSE)[0] ?? '';
  // In Nextcloud's bin a calendar keeps its address and is no calendar any more. It says so only
  // where one of the calendar's own properties is asked for too, hence `deleted-at`.
  if (!/<(?:[A-Za-z][\w-]*:)?calendar[\s/>]/.test(response)) {
    return refused('calendarGone', 'what is at the address the migration keeps is no calendar any more');
  }
  const shares = sharingIn([response], xmlDecoded)[0];
  if (shares === undefined) return refused('calendarListNotSaid', 'the calendar server names no list of who the calendar is shared with');
  const owner = firstPlainTextOf(textsOf(response, OWNER)[0] ?? '', HREF, true);
  return {
    ok: true,
    owner: accountIn(owner),
    accounts: accountIn(owner) === undefined ? undefined : accountsAt(xmlDecoded(owner!).trim(), address),
    accessOf: (account) => {
      // Only a person's own entry: a group can have the same name.
      const entry = shares.find((share) => calendarShareIn(share).holder === undefined && sameAccount(share.grantee, account));
      const { access } = entry ? calendarShareIn(entry) : { access: undefined };
      return access === 'read' || access === 'write' ? access : undefined;
    },
  };
}

/** The account a grantee is there: by its name, else the one that has the address. */
async function accountFor(options: NextcloudCalendarOptions, accounts: string | undefined, grantee: string): Promise<string | Refused> {
  if (accounts === undefined) return refused('calendarListNotSaid', 'the calendar server does not say where its accounts are');
  const who = await whoIsThere(options, accounts, grantee);
  if (who.unanswered) return serverAnswered(who.unanswered.status, who.unanswered.asking);
  if (who.accounts.length > 1) return refused('calendarSeveralAccounts', `${who.accounts.length} accounts have that address`);
  return who.accounts[0] ?? refused('calendarNoAccount', 'the calendar server knows no account by that name or address');
}

/** What a share that is there says of the access asked for, or undefined where there is none. */
function sharedAlready(there: Access, asked: 'read' | 'write'): Refused | undefined {
  if (there === undefined) return undefined;
  if (there === asked) return refused('calendarSharedAlready', 'the calendar is shared with that account already');
  return there === 'read'
    ? refused('calendarSharedToRead', 'the calendar is shared with that account already, read-only')
    : refused('calendarSharedToWrite', 'the calendar is shared with that account already, with write access');
}

/** Share one calendar with one person. One right, one press, one answer. */
export async function shareNextcloudCalendar(
  options: NextcloudCalendarOptions,
  { calendar, shareWith, access }: CalendarShareRequest,
): Promise<CalendarShareOutcome> {
  const at = new CalendarsAt(options);
  const address = `${withoutTrailing(at.under(calendar), '/')}/`;
  let asked = false;
  try {
    const before = await calendarThere(at, address);
    if (!before.ok) return before;
    const account = await accountFor(options, before.accounts, shareWith);
    if (typeof account !== 'string') return account;
    if (sameAccount(account, before.owner)) return refused('calendarWithItself', 'that is the account the calendar is in');
    const already = sharedAlready(before.accessOf(account), access);
    if (already) return already;

    asked = true;
    const answer = await at.ask(
      'POST',
      address,
      '<O:share xmlns:D="DAV:" xmlns:O="http://owncloud.org/ns"><O:set>' +
        `<D:href>principal:principals/users/${encodeURIComponent(account)}</D:href>${access === 'write' ? '<O:read-write/>' : ''}` +
        '</O:set></O:share>',
    );
    const down = serversOwn(answer.status, 'to share the calendar');
    if (down) return down;
    if (answer.status < 200 || answer.status > 299) {
      return refused('calendarRefused', `the calendar server answered ${answer.status} when asked to share the calendar`, answer.status);
    }

    // What it says now is the answer, and not the 200.
    const after = await calendarThere(at, address);
    if (!after.ok) return refused('calendarNotConfirmed', `after the share was asked: ${after.reason}`);
    const there = after.accessOf(account);
    if (there === access) return { ok: true };
    return sharedAlready(there, access) ?? refused('calendarPassedOver', 'the calendar server answered yes, and that account is not in the list');
  } catch (err) {
    const what = whatHappened(err);
    if (asked) return refused('calendarNotConfirmed', `after the share was asked: ${what.kind}`);
    const kind = what.kind === 'answered' || what.kind === 'tooLarge' ? 'unknown' : what.kind;
    return { ok: false, reason: `the calendar server did not answer: ${what.kind}`, said: { kind } };
  }
}
