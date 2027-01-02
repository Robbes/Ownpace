// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A READING OF THE SHARING LEFT OUT, EACH IN ONE SHORT LINE (ADR-0032; the
 * owner, 2027-01-01).
 *
 * The Sharing page said what it had not read in the report's own paragraphs
 * (`permissions.ts`). Three of them under each other said one thing three
 * times: Ownpace does not read this, nobody looked, and the access ends at the
 * switch. On the page its title and its closing line say that, once. What is
 * left for each of them is a line: what it is about, and where a person finds
 * it. The report keeps its paragraphs, since each stands on its own there.
 *
 * A line is about one kind of thing, so a page can leave out what its
 * migration does not copy.
 */

import { classifyFailure } from './failure-category.ts';
import type { Bilingual } from './link-holder-refusals.ts';
import type { PermissionListing, PermissionSubject } from './permissions.ts';
import { whatHappened } from './remote-refusal.ts';
import { statedFailureCategoryOf } from './stated-failure-category.ts';
import { shortened } from './whole-characters.ts';

/** One thing that was not read, as the page lists it. */
export interface NotReadLine extends Bilingual {
  /** What it is about: who else could open the mailbox, or who the calendars or the files were shared with. */
  readonly about: PermissionSubject;
  /**
   * Set where a next reading can bring it: it was asked for and failed, and not
   * in a way that stays so. For the reading itself, and never on the wire.
   */
  readonly mayPass?: true;
}

/** A line as a reading answers it (`POST …/sharing/rescan`). */
export interface NotRead extends Bilingual {
  /** Absent for a reason that came whole, from somebody who did not say what it is about. */
  readonly about?: PermissionSubject;
  /** Whether its own kind of data has switched already: then it is looked up in the old account, and no longer noted beforehand. */
  readonly switched: boolean;
  /** What would help, where anything does: a permission that the account can still be given, or signing in once more. */
  readonly needs?: 'permission' | 'signIn';
  /** The account to do that for, on the page Accounts. Absent where nobody can do it there, as on the appliance. */
  readonly connectionId?: string;
}

/**
 * WHAT THE LAST READING SAID, KEPT (workplan 0052 T8). It stood on the page until
 * somebody left it: what to note by hand before the switch, and whether an empty
 * list had been read at all. Only a reading after which a next one brings no more
 * is kept. Where a permission, a sign-in or another moment would help, the list
 * stays one to ask for.
 */
export interface SharingReading {
  readonly at: string;
  /** How many kinds of thing it did read, as `RefreshShareGrantsResult.kindsRead`. */
  readonly kindsRead: number;
  readonly fromOthers: boolean;
  readonly apartInTheirs: boolean;
  /** What Ownpace does not read there, in the lines that were said of it. */
  readonly notRead: ReadonlyArray<NotRead>;
}

const both = (en: string, nl: string): Bilingual => ({ en, nl });
const line = (about: PermissionSubject, ...said: readonly Bilingual[]): NotReadLine => ({
  about,
  en: said.map((s) => s.en).join(' '),
  nl: said.map((s) => s.nl).join(' '),
});

/** Where somebody finds it themselves. No path through the menus: a provider moves those. */
const FOUND_IN = {
  outlook: both("Outlook's settings say so.", 'Dat staat in de instellingen van Outlook.'),
  // An organisation's own mailboxes: only its administrator can look this up.
  exchange: both(
    "Your organisation's administrator can look it up in Exchange.",
    'De beheerder van uw organisatie kan het opzoeken in Exchange.',
  ),
  gmail: both("Gmail's settings say so.", 'Dat staat in de instellingen van Gmail.'),
  googleCalendar: both("Google Calendar's settings say so.", 'Dat staat in de instellingen van Google Agenda.'),
  oldProvider: both("Your old provider's settings say so.", 'Dat staat in de instellingen van uw oude aanbieder.'),
} as const satisfies Record<string, Bilingual>;

/** Why it was not read, where an account of this kind could have been. */
const WHY = {
  /** A server that is busy, away or slow. Said of nothing else, for nothing else passes by itself (`whyNotRead`). */
  again: both('It could not be read just now. Try again later.', 'Het lezen lukte nu niet. Probeer het later opnieuw.'),
  /** The one folder that the migration copies was renamed, moved or thrown away since. */
  gone: both('The folder that this migration copies is no longer there.', 'De map die deze migratie kopieert, staat daar niet meer.'),
  /** Somebody took back what they gave through their link, so nothing was asked. */
  withdrawn: both('The permission to read it was withdrawn.', 'De toestemming om dat te lezen is ingetrokken.'),
} as const satisfies Record<string, Bilingual>;

/** Who else had access to the mailbox, which no source is asked. */
export function mailboxAccessLine(foundIn: 'outlook' | 'exchange' | 'gmail' | 'oldProvider'): NotReadLine {
  return line(
    'mailbox',
    both('Who else could open your mailbox or send from it.', 'Wie uw postvak nog meer kon openen of eruit kon verzenden.'),
    FOUND_IN[foundIn],
  );
}

/** Who the calendars were shared with: where to find it, or why it was not read this time. */
export function calendarSharingLine(
  foundInOrWhy: 'outlook' | 'googleCalendar' | 'oldProvider' | keyof typeof WHY,
): NotReadLine {
  return {
    ...line(
      'calendar',
      both('Who you shared each calendar with.', 'Met wie u elke agenda deelde.'),
      { ...FOUND_IN, ...WHY }[foundInOrWhy],
    ),
    ...(foundInOrWhy === 'again' ? { mayPass: true } : {}),
  };
}

/**
 * Who the files and folders were shared with. `place` is where they are, by the
 * name its owner knows it by, and `why` is said where they could have been
 * read: not this time, or they are more than the list can hold. `said` is the
 * old account's own answer, where it is one that we have no words for.
 */
export function fileSharingLine(
  place?: string,
  why?: keyof typeof WHY | { readonly moreThan: number } | { readonly said: string },
): NotReadLine {
  const what =
    place === undefined
      ? both('Who you shared files and folders with.', 'Met wie u bestanden en mappen deelde.')
      : both(`Who you shared files and folders with in ${place}.`, `Met wie u bestanden en mappen deelde in ${place}.`);
  if (why === undefined) return line('drive_item', what);
  if (typeof why === 'string') return { ...line('drive_item', what, WHY[why]), ...(why === 'again' ? { mayPass: true } : {}) };
  if ('said' in why) {
    return { ...line('drive_item', what, both(`The answer was: ${why.said}`, `Het antwoord was: ${why.said}`)), mayPass: true };
  }
  return line(
    'drive_item',
    what,
    both(
      `More than ${why.moreThan} of them are shared, and this list cannot hold that many.`,
      `Het zijn er meer dan ${why.moreThan}, en zoveel kan deze lijst niet bevatten.`,
    ),
  );
}

/**
 * Whose an old account is, as far as its sharing goes. `microsoft` is an
 * organisation's Microsoft 365 through its own app, and `microsoftAccount` one
 * person's own sign-in there: only the first has an administrator to ask.
 */
export type SharingSource = 'microsoft' | 'microsoftAccount' | 'google' | 'dropbox' | 'box' | 'other';

/** Where each kind of account shows who else has access to the mailbox and the calendars, and what its files are in. */
const SHOWN_IN = {
  microsoft: { mailbox: 'exchange', calendars: 'outlook', files: 'OneDrive' },
  microsoftAccount: { mailbox: 'outlook', calendars: 'outlook', files: 'OneDrive' },
  google: { mailbox: 'gmail', calendars: 'googleCalendar', files: 'Google Drive' },
  dropbox: { mailbox: 'oldProvider', calendars: 'oldProvider', files: 'Dropbox' },
  box: { mailbox: 'oldProvider', calendars: 'oldProvider', files: 'Box' },
  other: { mailbox: 'oldProvider', calendars: 'oldProvider', files: undefined },
} as const satisfies Record<SharingSource, object>;

/**
 * The three lines of one kind of account, for a page to say what was not read
 * there. `why` is what kept the two that can be read from being read.
 */
export function sharingLinesOf(
  source: SharingSource,
  why?: keyof typeof WHY,
): { readonly mailbox: NotReadLine; readonly calendars: NotReadLine; readonly files: NotReadLine } {
  const { mailbox, calendars, files } = SHOWN_IN[source];
  return {
    mailbox: mailboxAccessLine(mailbox),
    calendars: calendarSharingLine(why ?? calendars),
    files: fileSharingLine(files, why),
  };
}

/**
 * What a reading was about: on a list, so that it can take the last one's place,
 * and as this line on one that was not read, unless whoever asked wrote one
 * that says more.
 */
export function withItsLine(listing: PermissionListing, said: NotReadLine): PermissionListing {
  if (listing.kind === 'listed') return { ...listing, about: said.about };
  return listing.line !== undefined ? listing : { ...listing, line: said };
}

/** The most of an old account's own answer that a line repeats. */
const MOST_OF_AN_ANSWER = 300;

/**
 * WHY A READING FAILED, AS FAR AS IT CHANGES WHAT SOMEBODY DOES. `again` is what
 * passes by itself: a server that is busy, away or slow, or a fault of ours.
 * `signIn` is a sign-in that was taken back or has run out, and then nothing
 * passes. Everything else has the old account's own words, as `said`: to try
 * again later was said of all of them, and never helped. They are what the error
 * carries as `said`. Its message can begin with the address that we asked, which
 * filled the whole line, and that is never said.
 */
export function whyNotRead(thrown: unknown): 'again' | 'signIn' | { readonly said: string } {
  const what = whatHappened(thrown);
  const own = (thrown as { readonly status?: unknown } | null | undefined)?.status;
  const status = typeof own === 'number' ? own : what.kind === 'answered' ? what.status : undefined;
  if (status === 401) return 'signIn';
  if (what.kind === 'unreachable' || status === 408 || status === 429 || (status !== undefined && status >= 500)) return 'again';
  const message = thrown instanceof Error ? thrown.message : String(thrown);
  switch (classifyFailure(message, 'source', statedFailureCategoryOf(thrown))) {
    case 'auth_expired':
      return 'signIn';
    case 'rate_limited':
    case 'quota_exceeded':
    case 'network':
    case 'fault_on_our_side':
      return 'again';
    default: {
      const words = (thrown as { readonly said?: unknown } | null | undefined)?.said;
      const said = (typeof words === 'string' && words !== '' ? words : message).replace(/\bhttps?:\/\/\S+/gi, '…');
      return { said: shortened(said, MOST_OF_AN_ANSWER) };
    }
  }
}

/**
 * A SIGN-IN THAT WAS TAKEN BACK OR HAS RUN OUT, in the words that the app has
 * for it on the page of what could not be copied (`failure.authExpired`), with
 * what it means here. `elsewhere` is for one that somebody gave through a link:
 * the page Accounts has no button for it.
 */
const SIGN_IN_ENDED = {
  accounts: both(
    'The connection to this account has expired, so who you share with was not read. On the Accounts page, press ' +
      'Reconnect or Replace credentials, whichever its row shows. Then read it again here.',
    'De verbinding met dit account is verlopen, dus met wie u deelt is niet gelezen. Ga naar de pagina Accounts en druk ' +
      'daar op Opnieuw verbinden of Inloggegevens vervangen, welke van de twee er bij dit account staat. Lees het hier ' +
      'daarna opnieuw in.',
  ),
  elsewhere: both(
    'The connection to this account has expired, so who you share with was not read. Whoever signed in there has to do ' +
      'that once more.',
    'De verbinding met dit account is verlopen, dus met wie u deelt is niet gelezen. Wie zich daar aanmeldde, moet dat ' +
      'nog een keer doen.',
  ),
  appliance: both(
    'The old account no longer accepts this sign-in, so who you share with was not read. Get a new token or password ' +
      'for it, and read it again here afterwards.',
    'Het oude account accepteert deze aanmelding niet meer, dus met wie u deelt is niet gelezen. Haal een nieuw token of ' +
      'wachtwoord op, en lees het hier daarna opnieuw in.',
  ),
} as const satisfies Record<string, Bilingual>;

/**
 * What somebody can do about a reading that needs them, in the words of the
 * edition: on the page Accounts, at the account with this id, or on the
 * appliance, which has no such page. An account whose own person signed in
 * through a link has no button there, so nobody is sent.
 */
export function withWhatHelps(
  listing: PermissionListing,
  about: PermissionSubject,
  where: 'appliance' | { readonly account: string | undefined },
): PermissionListing {
  if (listing.kind === 'listed' || listing.needs === undefined) return listing;
  const { needs, ...unread } = listing;
  const ended = (words: Bilingual): NotReadLine => ({ about, ...words });
  if (where === 'appliance') {
    return { ...listing, line: needs === 'signIn' ? ended(SIGN_IN_ENDED.appliance) : DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE };
  }
  if (where.account === undefined) return needs === 'signIn' ? { ...listing, line: ended(SIGN_IN_ENDED.elsewhere) } : unread;
  return {
    ...listing,
    connectionId: where.account,
    line: needs === 'signIn' ? ended(SIGN_IN_ENDED.accounts) : DROPBOX_SHARING_TO_ALLOW,
  };
}

/** A Dropbox whose sign-in may not read this yet, where the page Accounts can change that (workplan 0055 T6). */
export const DROPBOX_SHARING_TO_ALLOW: NotReadLine = {
  about: 'drive_item',
  en: 'Ownpace may not read yet who you share with in Dropbox. Allow it under Accounts, and read it again here afterwards.',
  nl: 'Ownpace mag nog niet lezen met wie u deelt in Dropbox. Geef daar toestemming voor bij Accounts, en lees het hier daarna opnieuw in.',
};

/** The same on the appliance, which has no page Accounts: its Dropbox app and its sign-in are the operator's own. */
export const DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE: NotReadLine = {
  about: 'drive_item',
  en:
    'Ownpace may not read yet who you share with in Dropbox. Turn on sharing.read for your Dropbox app, get a new ' +
    'refresh token, and read it again here afterwards.',
  nl:
    'Ownpace mag nog niet lezen met wie u deelt in Dropbox. Zet sharing.read aan bij uw Dropbox-app, haal een nieuw ' +
    'refresh-token op, en lees het hier daarna opnieuw in.',
};
