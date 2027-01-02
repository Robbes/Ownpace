// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The permission inventory's vocabulary (SAD §14.2, workplan 0029 T1).
 *
 * §14.2's promise is *covered, not necessarily automated*: discover every
 * right on the source, map what maps cleanly, guide the rest. This module is
 * the shape those findings take, kept in `shared` for the same reason
 * `DirectoryListing` is — the connector that produces them and the report
 * that consumes them are in different packages, and neither should own the
 * other's vocabulary.
 *
 * THE UNION IS THE DESIGN, again. A cutover that nobody inventoried is how
 * SendAs on the shared address, the assistant's FullAccess and the family
 * calendar share all break silently on day one. An inventory that came back
 * empty because nobody could look reads exactly like one that came back empty
 * because there was nothing to find — and the first is the dangerous one, so
 * they are different values (hard rule 9).
 */

import type { Bilingual } from './link-holder-refusals.ts';
import type { NotReadLine } from './sharing-not-read.ts';

/** What kind of thing a right was granted over. */
export type PermissionSubject = 'mailbox' | 'calendar' | 'drive_item';

/**
 * One right, as the source stated it.
 *
 * `raw` is the source's own words, kept verbatim — the report renders it
 * unchanged (the prose boundary: translate the frame, never the finding).
 * Everything else is a handle for grouping and mapping; nothing here is a
 * normalised model of "permission", because the whole §14.2 position is that
 * a fragile full ACL translator is what NOT to build.
 */
export interface PermissionGrant {
  readonly subject: PermissionSubject;
  /** What the right is over: an address, a calendar name, a file path. */
  readonly on: string;
  /** Who holds it, as the source names them. Empty for a link-style grant. */
  readonly grantee?: string;
  /** The source's own name for the right: `FullAccess`, `write`, `owner`. */
  readonly role: string;
  /**
   * The grant verbatim, for the report and for anybody re-checking it later.
   * Never parsed for meaning downstream — it is evidence, not a model.
   */
  readonly raw: string;
  /**
   * True when the right is held by a sharing LINK rather than a person —
   * "anyone with this link can edit" is a different risk from "Anna can
   * edit", and a report that flattened them would hide the one worth acting
   * on before cutover.
   */
  readonly viaLink?: boolean;
  /**
   * WHERE THE THING SITS, in the source's own ids (workplan 0123 T4).
   *
   * Optional, and absent is a real answer: a source that cannot cheaply say
   * where an item lives leaves all three off, and the sharing queue then lists
   * that row on its own rather than folding it under a container on a guess.
   * Hard rule 9 — not knowing where something lives is not the same as knowing
   * it lives with these others.
   *
   * `itemKey` is what a child's `parentKey` points AT. `isContainer` has three
   * answers on purpose: true, false, and absent for "the source did not say".
   *
   * Drive fills these because `parents` and `mimeType` ride along on the
   * `files.list` the scan already makes, for nothing. It deliberately does NOT
   * use Drive's own `permissionDetails.inherited`: that was measured to arrive
   * only on `permissions.list`, one request per item, and without the
   * `inheritedFrom` that would make it a grouping key at all (2026-09-18).
   */
  readonly itemKey?: string;
  readonly parentKey?: string;
  readonly isContainer?: boolean;
  /**
   * THE NAME THE THING WAS GIVEN, as the source gave it: a file's or a
   * folder's own name, a calendar's, and never the path or the address `on`
   * may carry around it (workplan 0162).
   *
   * What a test migration's marker is matched against: its sharing keeps a
   * grant only when the thing it is on carries the marker in its own name, as
   * a file is copied by its own name (`markedSharesOnly`). Absent where the
   * source gave no name, and a test migration then reads no sharing at all,
   * since a grant it cannot tie to a name is one it cannot keep or set aside.
   * Nothing else reads it.
   */
  readonly ownName?: string;
}

/**
 * What a source came back with when asked for the rights on something.
 *
 * `not_discoverable` carries the reason IN THE SOURCE'S TERMS, and it is not
 * a failure state: some rights genuinely cannot be read through the API this
 * tool uses, and saying so precisely is more useful than an empty list and
 * more honest than a silent skip.
 *
 * `reasonNl` is the same sentence in Dutch, where the sentence is ours and we
 * wrote it in both languages (the owner, 2026-10-16). Absent is a real answer:
 * a provider's own words, or a reason somebody else's code gave, has no Dutch,
 * and a Dutch screen then says the English as it came.
 */
export type PermissionListing =
  | {
      readonly kind: 'listed';
      readonly grants: readonly PermissionGrant[];
      /** What was read, all of it: then the list takes the place of the last one, also where nothing is on it. */
      readonly about?: PermissionSubject;
      /**
       * The migration copies things too that somebody else shares with this
       * account. Who else can open those is theirs to say, and not on the list.
       */
      readonly fromOthers?: true;
      /**
       * And a file in a folder of somebody else's is shared by itself as well.
       * By whom the old account does not say, so this account can be the one.
       * It is not on the list, and so nobody may read there that nothing is
       * shared (workplan 0052 T7).
       */
      readonly apartInTheirs?: true;
    }
  | {
      readonly kind: 'not_discoverable';
      readonly reason: string;
      readonly reasonNl?: string;
      /** The same as the Sharing page lists it: one short line, in both languages (`sharing-not-read.ts`). */
      readonly line?: NotReadLine;
      /**
       * What would let it be read after all. `permission`: the provider
       * answered that this sign-in was not given the right to read it, which
       * is no fault, and which whoever signs in can still give. `signIn`: that
       * sign-in was taken back or has run out, which never passes by itself.
       * Every other refusal leaves it out.
       */
      readonly needs?: 'permission' | 'signIn';
      /** With `needs`: the connection to give it to, where the edition has a page for that. */
      readonly connectionId?: string;
    };

/** The answer that says what was not read, and why. */
export type NotReadListing = Extract<PermissionListing, { readonly kind: 'not_discoverable' }>;

/**
 * What a source should SAY when it did not read a class of rights.
 *
 * In a tester's words since 2026-10-16 (the owner: every sentence a managed
 * Alpha tester reads is written for testers). It said *"These permissions
 * could not be inventoried … will stop working at cutover"*. The meaning is
 * kept, and it is the whole point of the frame: nothing was looked at, which
 * is never "nothing is shared" (hard rule 9), and what is not carried over
 * stops working the moment the person switches over.
 */
export function permissionsNotDiscoverable(reason: string): string {
  return (
    `Who has access here was not read: ${withoutStop(reason)}. This does not mean nothing is shared — ` +
    'nothing was looked at, and any access given here stops working without warning when ' +
    'you switch over.'
  );
}

/**
 * A reason without its closing stop, so the frame's own does not double it: a
 * reason another door wrote as a whole sentence read *"… setup.md).. This"*.
 */
function withoutStop(reason: string): string {
  return reason.replace(/\.\s*$/, '');
}

/** The same frame in Dutch, around a reason written in Dutch. */
export function permissionsNotDiscoverableNl(reasonNl: string): string {
  return (
    `Wie hier toegang heeft, is niet gelezen: ${withoutStop(reasonNl)}. Dat betekent niet dat er niets ` +
    'gedeeld is — er is niets bekeken, en toegang die hier is gegeven, werkt zonder ' +
    'waarschuwing niet meer zodra u overstapt.'
  );
}

/** A reason written in both languages, framed as a blind spot in each. */
export function notReadSaid(reason: Bilingual): Bilingual {
  return { en: permissionsNotDiscoverable(reason.en), nl: permissionsNotDiscoverableNl(reason.nl) };
}

/**
 * A blind spot of ours as a listing, its Dutch beside it. Takes the sentence
 * as said, already framed (`notReadSaid`, or one of the `…Said()` and
 * `microsoftAccount…NotRead()` below), so nothing is framed twice. `line` is
 * the same for the Sharing page's list.
 */
export function notReadListing(said: Bilingual, line?: NotReadLine): NotReadListing {
  return { kind: 'not_discoverable', reason: said.en, reasonNl: said.nl, ...(line === undefined ? {} : { line }) };
}

/**
 * Mailbox delegation, unread, in GOOGLE's words.
 *
 * The pair to `mailboxDelegations()` in the Graph connector, and it exists for
 * the reason two other branches in this codebase already exist: a Google
 * tenant handed an Exchange Online PowerShell instruction is being sent on a
 * *wrong errand* — `Get-MailboxPermission` will never run against their
 * account, so a reader who follows it learns nothing and concludes the tool
 * is broken rather than that the rights are unread.
 *
 * Deliberately no API claim. Gmail does expose delegation and send-as
 * settings to some callers, and this tool does not read them; saying "cannot
 * be read" would be a stronger statement than the evidence supports. What it
 * says is where a person can look, which is what the sentence is for.
 */
export function googleMailboxDelegationNotRead(): string {
  return googleMailboxDelegationNotReadSaid().en;
}

/** `googleMailboxDelegationNotRead`, in both languages. */
export function googleMailboxDelegationNotReadSaid(): Bilingual {
  return notReadSaid({
    en:
      'Gmail delegation and send-as are not read by Ownpace. Find them in Gmail under ' +
      'Settings → See all settings → Accounts and Import — "Grant access to your account" ' +
      'and "Send mail as" — and, for a Workspace account, in the Admin console under the ' +
      "user's Gmail settings. Note them by hand before you switch over, because they stop " +
      'working the moment the mailbox moves',
    nl:
      'Gmail-gemachtigden en verzenden-als leest Ownpace niet. U vindt ze in Gmail bij ' +
      'Instellingen, op het tabblad Accounts en import, en voor een Workspace-account ook in ' +
      'de Beheerconsole, bij de Gmail-instellingen van de gebruiker. Noteer ze zelf voordat u ' +
      'overstapt, want ze werken niet meer zodra het postvak is overgezet',
  });
}

/**
 * THE SOURCES THAT ARE NEITHER MICROSOFT NOR GOOGLE, in their own words (the
 * owner, 2026-10-14): an IMAP mailbox, Apple, Soverin, Dropbox, Box, Nextcloud,
 * an export archive.
 *
 * Every one of them was handed Microsoft's sentences on the managed report and
 * the Sharing checklist: Exchange Online PowerShell for who else had access to
 * the mailbox, *"this tenant has no Microsoft 365 source connection, and only
 * Graph can enumerate a directory"* for its calendars, and OneDrive and
 * SharePoint for its files. Each was a wrong errand, as Google's was before
 * `googleMailboxDelegationNotRead`.
 *
 * Neutral on purpose: nothing here names a provider's settings page, because
 * the family is too wide for one to be true of every member. And each still
 * says it as a blind spot (hard rule 9): Ownpace did not look, which is never
 * "there is nothing to find". Wrapped in `permissionsNotDiscoverable`, as
 * every other blind spot is.
 */
export function mailboxAccessNotReadForThisSource(): string {
  return mailboxAccessNotReadForThisSourceSaid().en;
}

/** `mailboxAccessNotReadForThisSource`, in both languages. */
export function mailboxAccessNotReadForThisSourceSaid(): Bilingual {
  return notReadSaid({
    en:
      'who else could open this account or send mail from it is not read by Ownpace for this ' +
      "kind of account. Note it from your old provider's settings before you switch over",
    nl:
      'wie dit account nog meer kon openen of eruit kon verzenden, leest Ownpace niet bij dit ' +
      'soort account. Noteer het vanuit de instellingen van uw oude aanbieder voordat u overstapt',
  });
}

/**
 * WHY WHO A CALENDAR IS SHARED WITH WAS NOT READ (workplan 0171 T7), for the
 * sources Ownpace does read it from: a CalDAV server and Google. Each ends in
 * what a person does instead. None of them holds a word the server wrote.
 */
const NOTE_IT_YOURSELF: Bilingual = {
  en: 'Note who you shared each calendar with before you switch over',
  nl: 'Noteer met wie u elke agenda deelde voordat u overstapt',
};

/** The server keeps no list of who a calendar is shared with, or none it says. */
export const CALENDAR_SHARING_NOT_SAID: Bilingual = {
  en: `the calendar server does not say who a calendar is shared with. ${NOTE_IT_YOURSELF.en}`,
  nl: `de agendaserver zegt niet met wie een agenda gedeeld is. ${NOTE_IT_YOURSELF.nl}`,
};

/**
 * Google refused to say. `answer` is its status and its own one-word reason,
 * and `apiOff` whether that reason is that the project has no Calendar API.
 */
export function googleCalendarSharingRefused(answer: string, apiOff: boolean): Bilingual {
  return {
    en:
      `Google did not say who each calendar is shared with (${answer}). ` +
      (apiOff ? 'It does once the Google Calendar API is on in the Google Cloud project. ' : '') +
      NOTE_IT_YOURSELF.en,
    nl:
      `Google zei niet met wie elke agenda gedeeld is (${answer}). ` +
      (apiOff ? 'Dat zegt Google wel zodra de Google Calendar API aanstaat in het Google Cloud-project. ' : '') +
      NOTE_IT_YOURSELF.nl,
  };
}

/**
 * Nothing usable came back this time. To try again later is said of a server
 * that is busy, away or slow, and of no other answer: nothing else passes.
 */
export function calendarSharingNotReadNow(passes: boolean, status?: number): Bilingual {
  const at = status === undefined ? '' : ` (status ${status})`;
  return {
    en: `who each calendar is shared with could not be read just now${at}. ${passes ? 'Try again later. ' : ''}${NOTE_IT_YOURSELF.en}`,
    nl: `met wie elke agenda gedeeld is, kon zojuist niet worden gelezen${at}. ${passes ? 'Probeer het later opnieuw. ' : ''}${NOTE_IT_YOURSELF.nl}`,
  };
}

/**
 * A KIND OF DATA THIS MIGRATION DOES NOT COPY, so there is no sharing of it to
 * carry over and nobody looked. Whole sentences, without `notReadSaid`'s frame:
 * that one says the access ends at the switch, and what a migration does not
 * copy does not switch with it. A Dropbox's report said so of a mailbox it does
 * not have. The Sharing page says none of the three.
 */
export const CALENDAR_SHARING_OF_NO_CALENDARS: Bilingual = {
  en: 'This migration does not copy calendars, so who they are shared with was not read.',
  nl: "Deze migratie kopieert geen agenda's, dus met wie ze gedeeld zijn, is niet gelezen.",
};

/** The same of who else could open a mailbox. */
export const MAILBOX_ACCESS_OF_NO_MAIL: Bilingual = {
  en: 'This migration does not copy mail, so who else could open a mailbox was not read.',
  nl: 'Deze migratie kopieert geen mail, dus wie er nog meer bij een postvak kon, is niet gelezen.',
};

/** And of files and folders. */
export const FILE_SHARING_OF_NO_FILES: Bilingual = {
  en: 'This migration does not copy files, so who they are shared with was not read.',
  nl: 'Deze migratie kopieert geen bestanden, dus met wie ze gedeeld zijn, is niet gelezen.',
};

/**
 * AN ORGANISATION'S MICROSOFT 365 IS READ BY ADDRESS, and this migration says
 * none. The one reading that needs one: every other opens the account that
 * signed in, whatever it is called.
 */
export const SHARING_NEEDS_AN_ADDRESS: Bilingual = {
  en: 'this migration does not say which mailbox it reads, and Microsoft 365 is asked by its address',
  nl: 'deze migratie zegt niet welk postvak ze leest, en Microsoft 365 vraagt om het adres ervan',
};

/**
 * DROPBOX SAID THAT THIS SIGN-IN MAY NOT READ WHO THINGS ARE SHARED WITH
 * (workplan 0055 T6): its own permission, which *Connect with Dropbox* asks for
 * only where somebody chose it (0140, open question 5). Not a fault, and not
 * *nobody*.
 */
export const DROPBOX_SHARING_NEEDS_A_PERMISSION: Bilingual = {
  en: 'Ownpace was given no permission yet to read who you share with in Dropbox',
  nl: 'Ownpace heeft nog geen toestemming om te lezen met wie u deelt in Dropbox',
};

/** An address asked for directly, which names no migration (`GET /api/permissions/report?mailbox=`). */
export const CALENDAR_SHARING_IS_PER_MIGRATION: Bilingual = {
  en:
    'calendar sharing is read for one migration, and this list is of the whole organisation. ' +
    'Get the list of the migration that copies the calendars',
  nl:
    "het delen van agenda's wordt per migratie gelezen, en deze lijst is van de hele organisatie. " +
    "Haal de lijst op van de migratie die de agenda's kopieert",
};

/** File and folder sharing, for the same sources. */
export function fileSharingNotReadForThisSource(): string {
  return fileSharingNotReadForThisSourceSaid().en;
}

/** `fileSharingNotReadForThisSource`, in both languages. */
export function fileSharingNotReadForThisSourceSaid(): Bilingual {
  return notReadSaid({
    en:
      'file and folder sharing is not read by Ownpace for this kind of account. Note who you ' +
      'shared files and folders with before you switch over',
    nl:
      'delen van bestanden en mappen leest Ownpace niet bij dit soort account. Noteer met wie u ' +
      'bestanden en mappen deelde voordat u overstapt',
  });
}

/**
 * A MICROSOFT ACCOUNT CONNECTED WITH ONE PERSON'S OWN SIGN-IN, in its own
 * words (the owner, 2026-10-16): the `microsoft` connection kind, which
 * *Connect with Microsoft* stores, as against `o365`, an administrator's app
 * registration in an organisation's Microsoft 365.
 *
 * It was handed the administrator's sentences: Exchange Online PowerShell's
 * `Get-MailboxPermission` for who else had access to the mailbox, which an
 * Outlook.com account has no way to run, and a directory that needs an app
 * registration. Ownpace reads such an account with the person's own grant and
 * reads none of who they gave access to.
 *
 * TRUE OF A PERSONAL AND OF A WORK OR SCHOOL ACCOUNT ALIKE, on purpose. The
 * `microsoft` kind says how the account was connected, not which kind of
 * account it is: the consent goes through `common`, which takes both, asks for
 * no `openid` scope, and so nothing stored says which one signed in. So these
 * name no Exchange tool and no organisation, and no menu path either: Microsoft
 * moves Outlook's menus between its versions, and a path we cannot hold to is
 * a wrong errand of its own. They say what Ownpace did not read, and where the
 * person looks: Outlook's own settings.
 */
export function microsoftAccountMailboxAccessNotRead(): Bilingual {
  return notReadSaid({
    en:
      'who else could open this mailbox or send mail from it is not read by Ownpace for a ' +
      "Microsoft account connected with your own sign-in. Note it from Outlook's settings " +
      'before you switch over',
    nl:
      'wie dit postvak nog meer kon openen of eruit kon verzenden, leest Ownpace niet bij een ' +
      'Microsoft-account dat met uw eigen aanmelding is gekoppeld. Noteer het vanuit de ' +
      'instellingen van Outlook voordat u overstapt',
  });
}

/** Calendar sharing, for the account `microsoftAccountMailboxAccessNotRead` speaks for. */
export function microsoftAccountCalendarSharingNotRead(): Bilingual {
  return notReadSaid({
    en:
      'calendar sharing is not read by Ownpace for a Microsoft account connected with your ' +
      "own sign-in. Note who you shared each calendar with, from Outlook's settings, before " +
      'you switch over',
    nl:
      "delen van agenda's leest Ownpace niet bij een Microsoft-account dat met uw eigen " +
      'aanmelding is gekoppeld. Noteer vanuit de instellingen van Outlook met wie u elke ' +
      'agenda deelde, voordat u overstapt',
  });
}

/** OneDrive sharing, for the same account. */
export function microsoftAccountFileSharingNotRead(): Bilingual {
  return notReadSaid({
    en:
      'OneDrive sharing is not read by Ownpace for a Microsoft account connected with your own ' +
      'sign-in. Note who you shared files and folders with before you switch over',
    nl:
      'delen op OneDrive leest Ownpace niet bij een Microsoft-account dat met uw eigen ' +
      'aanmelding is gekoppeld. Noteer met wie u bestanden en mappen deelde voordat u overstapt',
  });
}

/**
 * WHY NONE OF A TEST MIGRATION'S SHARING WAS KEPT (workplan 0162, the first
 * thing T1 settles before any marker can be set). A test migration copies
 * only the items whose own name carries its marker, and nothing about any
 * other is stored or reported: its sharing keeps only the grants on such
 * things, by the name each was given (`PermissionGrant.ownName`,
 * `markedSharesOnly`). When the old system gave a grant without saying what it
 * is on, the grant can neither be kept nor set aside, so the rescan saves
 * nothing and the report is not made. The scans did read the account, so the
 * sentence says none of it was kept, not that none was read (the review of
 * #2011). The rescan answers this as `reason` and `reasonNl`, the report as
 * `message` and `messageNl`, and the page shows its reader's half.
 */
export const A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING: Bilingual = {
  en:
    "A test migration lists only the sharing on items whose name contains its marker, and " +
    'the old provider gave a share without saying what it is on. So none of it was kept, and ' +
    'nothing was saved.',
  nl:
    'Een testmigratie toont alleen het delen van items waarvan de naam de markering bevat, ' +
    'en de oude aanbieder gaf een deelrecht zonder te zeggen waar het op staat. Daarom is er ' +
    'niets van behouden, en is er niets bewaard.',
};

/**
 * WHY AN ORGANISATION-WIDE PERMISSION LIST IS NOT MADE IN A TEST ORGANISATION
 * (workplan 0162). `GET /api/permissions/report?mailbox=…` names no migration,
 * and reads every source the organisation connected, whole. Where a
 * migration of the organisation carries a test marker, its accounts are a
 * test's, and their sharing is read per migration, keeping only the grants
 * on marked items, so this list is refused rather than made from all of it.
 */
export const A_TEST_ORGANISATIONS_SHARING_IS_PER_MIGRATION: Bilingual = {
  en:
    'This organisation tests Ownpace, and a test reads sharing per migration, only on items ' +
    'whose name contains its marker. Ask for the list of a migration: ?mappingId= and its id.',
  nl:
    'Deze organisatie test Ownpace, en een test leest het delen per migratie, alleen van items ' +
    'waarvan de naam de markering bevat. Vraag de lijst van een migratie op: ?mappingId= en de id ervan.',
};
