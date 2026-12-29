// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Static scope manifest (SAD §11.2) — "what migrates, what doesn't, and why", shown on the
 * pre-sync confirm screen alongside the live discovery counts (workplan 0013). Explicit and
 * readable: no silent omissions. Versioned so the UI can note when the promise set changes.
 *
 * In plain words, in English and in Dutch (2026-10-14): every managed tester reads it on Start a
 * migration and on Review and start. A row says what moves, what does not, and what is only
 * listed for them to redo by hand; it names no internal pattern, section or mechanism, and a
 * protocol only where the tester chooses a destination by it (`a-manifest-in-plain-words`).
 */

/**
 * WHOSE PROVIDER A ROW IS ABOUT.
 *
 * Not a protocol and not a connector: the thing a customer would name if you
 * asked what they are leaving. `standards` is the honest label for a source
 * that is an endpoint rather than a product — a CalDAV URL, an Apple account
 * reached over IMAP and DAV — where there is no vendor whose extras could stay
 * behind.
 *
 * `imap` is the one endpoint that carries a single kind of data (workplan
 * 0013, 2026-10-16). An IMAP server holds mail and nothing else, and while it
 * shared `standards` with Apple a migration from the IMAP card was shown
 * Calendar, Contacts, Files and Apple's Reminders. A family of its own, rather
 * than a check on the card somewhere else, because a family is the one thing
 * every screen already narrows by: the rows true of mail name it, and no other
 * row has to change.
 *
 * A LIST AS WELL AS A TYPE, because a client has to validate `appliesTo` when
 * it parses the manifest off the wire, and a second copy of these words in a
 * schema is how the two would come to disagree (workplan 0153 T1 (a)).
 */
export const SCOPE_FAMILIES = [
  'google',
  'microsoft',
  'dropbox',
  'box',
  'archive',
  'standards',
  'imap',
] as const;
export type ScopeFamily = (typeof SCOPE_FAMILIES)[number];

/**
 * EVERY SOURCE TYPE'S FAMILY, held by the compiler rather than by memory.
 *
 * `Record<SourceConfig['type'], …>` means a connector added to the union
 * without a family here does not build. That is deliberate and it is the
 * cheapest half of this whole file's fix: the defect below was a new provider
 * inheriting an old provider's promises silently, and silence is exactly what
 * an exhaustive record removes.
 */
const SCOPE_FAMILY: Record<SourceConfig['type'], ScopeFamily> = {
  google: 'google',
  gmail: 'google',
  'google-calendar': 'google',
  'google-contacts': 'google',
  'google-drive': 'google',
  microsoft: 'microsoft',
  'graph-mail': 'microsoft',
  'graph-calendar': 'microsoft',
  'graph-contacts': 'microsoft',
  'graph-drive': 'microsoft',
  'graph-todo': 'microsoft',
  dropbox: 'dropbox',
  box: 'box',
  // An export archive is its own family and not the provider's, deliberately:
  // a Takeout reaches things the live Google APIs do not (Photos albums, per
  // workplan 0116), so answering "what migrates" with the live account's list
  // would be wrong in both directions.
  archive: 'archive',
  // Any IMAP server, an Apple account's mail among them: one mapping reads one
  // mailbox's mail and nothing else. An Apple account on the appliance is
  // three mappings, and the confirm page shows the union of their families, so
  // its `caldav` and `carddav` mappings still bring the calendar rows.
  'imap-oauth2': 'imap',
  caldav: 'standards',
  carddav: 'standards',
  webdav: 'standards',
  // `jmap` and `imap-dav` are TARGET types and are deliberately absent: the
  // compiler said so the first time this record was written, which is the
  // whole argument for keying it on the union.
};

/**
 * The family a source type belongs to, or `undefined` for a string that is not
 * a source type at all.
 *
 * Takes a plain string for the reason `carriesGoogleNativeFiles` does: callers
 * hold a source type typed as `string` — a request body's field, a mapping row
 * read back from the database — and demanding the union would only move the
 * cast to them.
 */
export function scopeFamilyOf(sourceType: string): ScopeFamily | undefined {
  return (SCOPE_FAMILY as Record<string, ScopeFamily | undefined>)[sourceType];
}

/**
 * THE SAME QUESTION, ASKED IN THE MANAGED EDITION'S VOCABULARY (workplan 0153
 * T1 (a)).
 *
 * `SCOPE_FAMILY` above is keyed by the mapping file's source TYPE, which is
 * what the appliance's confirm page holds. The managed migration route answers
 * with the CONNECTION KIND instead (`sourceType: sourceConn?.kind`), the
 * column's older vocabulary: `google_drive` with an underscore, `o365` for
 * both of the customer-registered Microsoft cards, and `imap` and `apple` for
 * rows whose mapping file would say `imap-oauth2`, `caldav` or `carddav`.
 * Looked up in the table above, every one of those answered `undefined`, and
 * `scopeManifestFor` given no family keeps only the rows true of every source
 * — which, once the web schema had stripped `appliesTo` off every row, was
 * every row. So a Google Drive migration was confirmed under SharePoint, Teams
 * and Planner.
 *
 * A second table rather than one lookup that tries both vocabularies: `gmail`,
 * `google`, `microsoft`, `dropbox`, `box` and `archive` are one word in both,
 * but `imap` exists only as a kind and `caldav` only as a type here, and a
 * lookup that guessed which it had been handed would one day answer for a
 * string in the wrong one. `a-source-kind-with-no-scope-family.unit.test.ts`
 * in `apps/api` walks every source type the create door accepts through
 * `sourceKindFor`, so a kind added there without a row here fails the build.
 */
const SCOPE_FAMILY_OF_SOURCE_KIND: Readonly<Record<string, ScopeFamily>> = {
  // Any IMAP server, by protocol: an endpoint, not a product, and one that
  // holds mail only.
  imap: 'imap',
  // `o365` is the customer's own Entra registration, which both the IMAP and
  // the Graph card store; `microsoft` is the account card (workplan 0114).
  o365: 'microsoft',
  microsoft: 'microsoft',
  gmail: 'google',
  google_drive: 'google',
  google_calendar: 'google',
  google_contacts: 'google',
  google: 'google',
  // Apple publishes no API for its own Mail, Calendar or Contacts: the row is
  // reached over IMAP and DAV with an app-specific password (workplan 0115),
  // and `source-face-builders.ts` builds it with the same `imap` and `dav`
  // builders as Soverin. Its configs are `imap-oauth2`, `caldav` and
  // `carddav`, which the table above calls `imap` and `standards`; one Apple
  // row is all three at once, and `standards` is the family whose rows name
  // all three.
  apple: 'standards',
  dropbox: 'dropbox',
  box: 'box',
  archive: 'archive',
  // The DAV protocols as sources (workplan 0169): the kind is the type, and
  // the family is the one the appliance's mapping files already say.
  caldav: 'standards',
  carddav: 'standards',
  webdav: 'standards',
};

/**
 * The family of a SOURCE connection kind, or `undefined` for a string that is
 * not one (a target kind, or the detail route's `'unknown'` when the
 * connection row is missing). Undefined narrows the manifest to the rows true
 * of every source, which under-tells rather than mis-tells.
 *
 * Own-property lookup, so `constructor` or `toString` is not a kind.
 */
export function scopeFamilyOfConnectionKind(kind: string): ScopeFamily | undefined {
  return Object.prototype.hasOwnProperty.call(SCOPE_FAMILY_OF_SOURCE_KIND, kind)
    ? SCOPE_FAMILY_OF_SOURCE_KIND[kind]
    : undefined;
}

/**
 * THE SAME QUESTION, ASKED IN *START A MIGRATION*'S VOCABULARY (workplan 0013,
 * 2026-10-16).
 *
 * *Start a migration* holds the CARD each migration is made with — the
 * wizard's source type (`WizardSourceType`): `apple` and `imap` for a mail
 * provider, `graph` and `oauth2` for Microsoft mail through a company's own
 * app, `google-drive` with a hyphen. It asked `scopeFamilyOf`, which knows the
 * mapping file's types, so an Apple, IMAP or company-app migration had no
 * family. That went unnoticed while Email, Calendar and Contacts were shown to
 * every family; once those rows say whose they are, a family-less Apple
 * migration would be told nothing about its mail.
 *
 * A third table for the third vocabulary, for the reason the second exists:
 * one lookup that tried each in turn would one day answer for a word in the
 * wrong one. `Record<WizardSourceType, …>` makes a card added to the union
 * without a family here fail to build.
 */
const SCOPE_FAMILY_OF_SOURCE_CARD: Readonly<Record<WizardSourceType, ScopeFamily>> = {
  google: 'google',
  gmail: 'google',
  'google-calendar': 'google',
  'google-contacts': 'google',
  'google-drive': 'google',
  microsoft: 'microsoft',
  // Microsoft mail through a company's own app, by Graph or by IMAP: the same
  // Microsoft account, read another way (`PlanChoices.microsoftMail`).
  graph: 'microsoft',
  oauth2: 'microsoft',
  dropbox: 'dropbox',
  box: 'box',
  archive: 'archive',
  // An endpoint rather than a product, as the kind table says of both; the
  // IMAP card reads mail only, and Apple's account reads its calendars,
  // contacts and Reminders as well.
  imap: 'imap',
  apple: 'standards',
  // The DAV protocol cards (workplan 0169), as their mapping-file types are.
  caldav: 'standards',
  carddav: 'standards',
  webdav: 'standards',
};

/**
 * The family of a SOURCE CARD, or `undefined` for a string that is not one.
 * Own-property lookup, as `scopeFamilyOfConnectionKind`'s.
 */
export function scopeFamilyOfSourceCard(card: string): ScopeFamily | undefined {
  return Object.prototype.hasOwnProperty.call(SCOPE_FAMILY_OF_SOURCE_CARD, card)
    ? SCOPE_FAMILY_OF_SOURCE_CARD[card as WizardSourceType]
    : undefined;
}

import type { SourceConfig } from './config.ts';
import type { DiscoveryDomain } from './discovery.ts';
import type { GuideHandle } from './guide-handle.ts';
import type { WizardSourceType } from './target-domains.ts';

/** The words of one row a reader sees: its label, its line and its fold. */
export interface ScopeManifestWords {
  readonly item: string;
  readonly detail: string;
  readonly more?: string;
}

export interface ScopeManifestEntry {
  /** Short label (e.g. "Email", "Teams chat"). */
  readonly item: string;
  /**
   * ONE LINE. The essential of what this row promises, and nothing else.
   *
   * It always said "one-line note" and four rows had grown to five and six
   * lines each, which is what the owner read on 2026-09-17: *"the explaining
   * tekst about 'Migrates' in green, 'Partial' in orange and 'Does not
   * migrate' in grey contain alot of tekst. Please compres/rewrite to contain
   * the Essentials."* Three columns of paragraphs on the screen where somebody
   * decides whether to start is a wall nobody finishes, and the rows that ran
   * longest were the ones carrying the caveats most worth reading.
   */
  readonly detail: string;
  /**
   * The rest of it, folded on screen (workplan 0118 T1's rule, applied to
   * server prose).
   *
   * NOT a place to put things nobody needs: what moved here is every word of
   * the old long details — the JMAP contacts verification narrowing, why a
   * Message-ID is generated, what Microsoft does not let us read about who
   * else could use a mailbox.
   * Those are disclosures, and compressing a disclosure out of existence is
   * the failure §11.2 exists to prevent. So the screen shows the line and
   * offers the rest, and
   * `a-promise-compressed-out-of-existence.unit.test.ts` holds each phrase
   * that must survive whatever the wording becomes.
   */
  readonly more?: string;
  /**
   * The section of a served guide that says the rest (workplan 0148 T7). A
   * screen draws the link under the row's column, after its rows and each
   * guide once, in its reader's language; the row's words name no file.
   */
  readonly guide?: GuideHandle;
  /**
   * WHICH SOURCE FAMILIES THIS ROW IS TRUE OF. Absent means every one of them.
   *
   * This field exists because the manifest was a single list and the screen
   * fetched it with no argument, so a Google migration's review page promised
   * SharePoint version history and named Teams, Planner, Power Automate,
   * InfoPath and OneNote among the things it would not bring — while saying
   * nothing whatever about Docs, Drive or Gmail. Live 2026-09-22, on the
   * owner's own Google run.
   *
   * The cost is not the noise. This file's header states §11.2 — "no silent
   * omissions" — and for half the product's sources the omissions were total:
   * the native-format conversion that a Drive migration turns on is the
   * largest fidelity decision it makes, and it appeared nowhere on the screen
   * where that decision is confirmed.
   *
   * `permissions.ts` had already won this argument once, for the permissions
   * report: `googleMailboxDelegationNotRead` exists because "a Google tenant
   * handed an Exchange Online PowerShell instruction is being sent on a wrong
   * errand". The confirm screen simply never got the same treatment.
   *
   * A row with no `appliesTo` must therefore be true of EVERY source, which is
   * what `a-manifest-that-named-the-wrong-provider` holds: name a vendor's
   * product in a row and that row has to say whose.
   */
  readonly appliesTo?: ReadonlyArray<ScopeFamily>;
  /**
   * WHICH DATA TYPES THIS ROW IS ABOUT. Absent means it is true whatever was
   * ticked: what is listed for the person to redo (Permissions), and the
   * products that stay behind (Google Keep, Teams).
   *
   * The second axis `appliesTo` could not give (the UX sweep, 2026-10-17). A
   * Google migration of a calendar and its contacts was confirmed under Email,
   * Files, Google Tasks, *Mail with no Message-ID* and *Google-native files*:
   * the family was right, and the data was not what was ticked. A screen that
   * knows the data types passes them to `scopeManifestFor`, and a row about
   * none of them is not shown.
   */
  readonly domains?: ReadonlyArray<DiscoveryDomain>;
  /**
   * THE SAME ROW IN DUTCH, beside its English (workplan 0013, 2026-10-14).
   *
   * Every managed tester reads this panel twice, on *Start a migration* and
   * on *Review and start*, and it was the one block of those screens that
   * stayed English under `nl`. It is our own prose, not a finding, so it is
   * not the render-verbatim class: it is shared operator prose needed in both
   * languages (`docs/i18n-prose-boundary.md`, class 4), and its Dutch lives
   * here, in the same row, updated together with the English or not at all.
   * The screen shows the half in its reader's language, and the English row
   * where a row has no Dutch.
   *
   * `item` stays the row's key in English (the site's leaving pages name a
   * row by it); `nl.item` is only what a Dutch reader sees.
   */
  readonly nl?: ScopeManifestWords;
}

/**
 * A row's words in the reader's language: the Dutch half under `nl` when the
 * row has one, and otherwise the English as served.
 */
export function scopeManifestWords(entry: ScopeManifestEntry, locale: 'en' | 'nl'): ScopeManifestWords {
  if (locale === 'nl' && entry.nl !== undefined) return entry.nl;
  return {
    item: entry.item,
    detail: entry.detail,
    ...(entry.more !== undefined ? { more: entry.more } : {}),
  };
}

export interface ScopeManifest {
  /** Bump when the promise set changes. */
  readonly version: string;
  /** Fully migrated. */
  readonly migrates: ReadonlyArray<ScopeManifestEntry>;
  /** Migrated with known limitations. */
  readonly partial: ReadonlyArray<ScopeManifestEntry>;
  /** Explicitly NOT migrated (named, per §11.2 "no silent omissions"). */
  readonly doesNotMigrate: ReadonlyArray<ScopeManifestEntry>;
}

/**
 * The Files disclosure, shared by the per-provider rows above: it is about the
 * destination's check, which is the same sentence whichever provider the
 * bytes came from. Split the detail, not the disclosure.
 */
const FILES_MORE = {
  en:
    'Whichever new provider you choose, the check afterwards compares the number of ' +
    'files, their total size and their contents.',
  nl:
    'Welke nieuwe aanbieder u ook kiest, de verificatie achteraf vergelijkt het aantal ' +
    'bestanden, hun totale grootte en hun inhoud.',
} as const;

/**
 * What a JMAP destination cannot do for a contact, shared by both Contacts
 * rows: it is about the destination, whichever provider the contact left.
 */
const CONTACTS_AT_JMAP = {
  en:
    'One difference to know before you switch over: a new provider that uses JMAP cannot hand a ' +
    'contact back exactly as it was written, so there the check afterwards does not compare ' +
    'their contents. It checks how many there are and that each one is there instead, and ' +
    'the report says so for every run.',
  nl:
    'Eén verschil om te weten voordat u overstapt: een nieuwe aanbieder die JMAP gebruikt, kan een contact niet ' +
    'teruggeven precies zoals het werd geschreven, dus daar vergelijkt de verificatie achteraf ' +
    'hun inhoud niet. Ze kijkt dan hoeveel het er zijn en of elk ervan er staat, en het ' +
    'rapport zegt dat elke keer.',
} as const;

/**
 * The line both Permissions rows open with, in each language. Shared rather
 * than typed twice, because a reader who sees both providers' rows on the
 * appliance should read one promise, not two that drifted.
 */
const PERMISSIONS_LINE = {
  en: 'Listed for you; nothing is shared again by itself.',
  nl: 'Op een lijst gezet; er wordt niets vanzelf opnieuw gedeeld.',
} as const;
/** And the first sentence of both their folds. */
const PERMISSIONS_FIRST = {
  en: 'Every line of the permission list is a step for a person to take.',
  nl: 'Elke regel van de rechtenlijst is een stap die iemand zelf zet.',
} as const;

export const SCOPE_MANIFEST: ScopeManifest = {
  // NOT bumped on 2026-09-17, deliberately. The re-cut below moved words
  // between `detail` and `more` and changed no promise, and this version is
  // what tells a reader the promise SET changed. Moving it for a rewrite would
  // make the one signal that matters cheap.
  //
  // Bumped on 2026-09-23 because the set DID change: Google Tasks moved from
  // "does not migrate" to "migrates" (workplan 0126 T2).
  //
  // Bumped on 2026-09-25: shared mailboxes moved from "migrates" to "partial"
  // until one is copied (workplan 0141 T10 (a)).
  //
  // Bumped on 2026-10-14 (workplan 0013, Status): the rows were reworded in
  // plain words and got their Dutch, which alone would not move it, but three
  // rows now say what the code does where they used to say more. Mail with no
  // Message-ID is migrated only where the connection can give it one (a
  // Microsoft Graph connection cannot, and `DiscoveryCounts` already says so);
  // Microsoft calendar and file sharing are read only through an
  // administrator's own app given that permission; and Google Photos names the
  // Takeout route the wizard offers, where it said only that the Drive API
  // cannot reach them.
  //
  // Bumped on 2026-10-16 (workplan 0013, Status) because the set changed for
  // whole families of sources. Email, Calendar, Contacts and Mail with no
  // Message-ID carried no `appliesTo`, so they were shown to every source, and
  // a Dropbox, Box or Takeout-export migration was told its mail would move
  // while the code reads files and nothing else from all three
  // (`SOURCE_TYPE_DOMAINS`). Each now names the families that carry it. And
  // two Tasks rows joined Google's: Microsoft To Do and Apple Reminders, which
  // the code has read since 0114 T9 and 0115 and the screen never mentioned.
  //
  // The same day, a second change to the set and no second date: an IMAP
  // server's migration lost the Calendar, Contacts, Files and Tasks rows it
  // was shown as a `standards` source, now that `imap` is a family of its own.
  // The version is the day the set last changed, and that is still today.
  //
  // Bumped on 2026-10-17 (the UX sweep): each row about one kind of data says
  // which (`domains`), so a migration is shown only the rows about what it
  // carries; and *Google-native files* says they are converted OR left in
  // Google, since leaving them is the default on *What moves?*.
  //
  // Bumped on 2026-10-18 at the owner's word, not for a change to the set:
  // *Mail with no Message-ID* is *Mail without a message identifier*, in
  // plain words on its label and its line, with the header's name kept once
  // in the fold. The promise is the same, and still says *where the
  // connection allows it*. The owner chose the old words on 2026-10-14 under
  // that version, and asked for a new one with the new words (UX sweep,
  // answers of 2026-10-18).
  //
  // Bumped on 2026-11-24 at the owner's word (*"two promises: YES, change the
  // wording"*), because the set changed for Microsoft. Files said *OneDrive and
  // SharePoint libraries*, and `graph-drive-source` reads `{scope}/drive/root/delta`,
  // the signed-in person's own OneDrive, and takes no site or drive id (0026
  // row 3: no code for sites). So Files says OneDrive, and *SharePoint and Teams
  // files* is named under *does not migrate*, with the way round it. And the
  // online archive, which neither mail source reads and which Microsoft's
  // default policy fills with mail older than two years, is named beside it.
  //
  // Bumped on 2026-12-23, because four rows said more than the code does.
  // *Trash and Spam* is named under *does not migrate*: no pass ever copied
  // those folders (`DEFAULT_EXCLUDE_SPECIAL_USE`), and Email said *every
  // folder*. Email's *tags* went: seven marks travel (`MailKeyword`) and no
  // tag or category does. Contacts said *every field*: a Microsoft contact is
  // written from the fields the source reads, and has a row of its own that
  // names them. And *Shared calendars* is named under *partial*: each person's
  // migration makes a copy of its own (workplan 0171 T6 plans more).
  //
  // Bumped on 2026-12-24, at the owner's word (*"yes to all"*, 0171 D1): a
  // calendar somebody else shares is now left to its owner's migration, unless
  // the person asks for a copy. A migration made before that copies it still.
  //
  // Bumped on 2026-12-29 (workplan 0189 T18, small finding c), because six
  // things the site's page *Known limitations* says stay behind were not in
  // this list, which is the one a person reads at the moment they start: a
  // mailbox's settings, a calendar's colours and notifications, a file's
  // comments and stars beside its versions, and for every provider that has
  // them, single files shared in Google Drive, two files of one name there,
  // and a business Dropbox's team folders. No code changed: each was already
  // true, and said on the site alone. In the site's own sentences.
  version: '2026-12-29',
  migrates: [
    // MAIL, CALENDARS AND CONTACTS, for the families that carry them (2026-10-16).
    // Read from the code, not from memory: Google (its account, and `gmail`),
    // Microsoft (its account, and mail through a company's own app),
    // `standards` (an Apple account, and on an appliance a CalDAV or CardDAV
    // source) and, for mail alone, `imap` (any IMAP server). Never Dropbox or
    // Box, whose sources read files only, and never an export archive, which by
    // owner decision D5 is read for files and photos and nothing else
    // (`SOURCE_TYPE_DOMAINS`). With no `appliesTo` these were shown to those
    // three as well.
    {
      // The marks are `MailKeyword`'s seven, as each source gives them
      // (`mapImapFlagsToKeywords`; Microsoft's own mail source gives read,
      // flagged and draft). A label is a folder over IMAP, and a message
      // under several is copied once.
      item: 'Email',
      detail: 'Every folder but Trash and Spam, with dates and what you read or flagged.',
      more:
        'Sent, Drafts and Archive are folders like any other. The marks for answered, forwarded ' +
        'and spam come along where your old account gives them to us; your mail program’s own ' +
        'tags and colour categories do not. Where your old account works with labels, each label ' +
        'arrives as a folder, and a message with several labels arrives once, in one of them.',
      appliesTo: ['google', 'microsoft', 'standards', 'imap'],
      domains: ['email'],
      nl: {
        item: 'E-mail',
        detail: 'Elke map behalve prullenbak en spam, met datums en wat u las of markeerde.',
        more:
          'Verzonden, Concepten en Archief zijn mappen zoals elke andere. De markeringen voor ' +
          'beantwoord, doorgestuurd en spam komen mee als uw oude account ze aan ons doorgeeft; ' +
          'de eigen tags en kleurcategorieën van uw mailprogramma komen niet mee. Werkt uw oude ' +
          'account met labels, dan komt elk label aan als map, en een bericht met meerdere labels ' +
          'één keer, in een van die mappen.',
      },
    },
    {
      item: 'Calendar',
      detail: 'Events, repeating ones included, with their attendees.',
      appliesTo: ['google', 'microsoft', 'standards'],
      domains: ['calendar'],
      nl: { item: 'Agenda', detail: 'Afspraken, ook terugkerende, met hun deelnemers.' },
    },
    {
      // A card as the server gives it, written on unchanged.
      item: 'Contacts',
      detail: 'Address books and contacts.',
      appliesTo: ['google', 'standards'],
      domains: ['contact'],
      more:
        'Each contact comes across as your old account gives it to us, including fields the ' +
        `new provider has no place of its own for. ${CONTACTS_AT_JMAP.en}`,
      nl: {
        item: 'Contacten',
        detail: 'Adresboeken en contacten.',
        more:
          'Elk contact komt mee zoals uw oude account het aan ons doorgeeft, ook met velden ' +
          `waarvoor de nieuwe aanbieder zelf geen vak heeft. ${CONTACTS_AT_JMAP.nl}`,
      },
    },
    {
      // Microsoft gives fields, not a card: `mapContactToVCardFields` makes
      // one, from these and no others.
      item: 'Contacts',
      detail: 'Address books and contacts.',
      appliesTo: ['microsoft'],
      domains: ['contact'],
      more:
        'Of each contact we copy the name, phone numbers, email and postal addresses, company, ' +
        'department, job title, birthday, notes, categories and photo. Other fields, such as a ' +
        `nickname, a web page or the names of a partner and children, do not come across. ${CONTACTS_AT_JMAP.en}`,
      nl: {
        item: 'Contacten',
        detail: 'Adresboeken en contacten.',
        more:
          'Van elk contact kopiëren we de naam, telefoonnummers, e-mail- en postadressen, bedrijf, ' +
          'afdeling, functie, verjaardag, notities, categorieën en foto. Andere velden, zoals een ' +
          `bijnaam, een webpagina of de namen van een partner en kinderen, komen niet mee. ${CONTACTS_AT_JMAP.nl}`,
      },
    },
    {
      item: 'Files',
      // OneDrive alone (2026-11-24): a SharePoint site's or a Teams channel's
      // library is never read, and is named under *does not migrate*.
      detail: 'OneDrive: your own files and folders.',
      more: FILES_MORE.en,
      appliesTo: ['microsoft'],
      domains: ['file'],
      nl: {
        item: 'Bestanden',
        detail: 'OneDrive: uw eigen bestanden en mappen.',
        more: FILES_MORE.nl,
      },
    },
    {
      item: 'Files',
      detail: 'Google Drive: files and folders.',
      more: FILES_MORE.en,
      appliesTo: ['google'],
      domains: ['file'],
      nl: { item: 'Bestanden', detail: 'Google Drive: bestanden en mappen.', more: FILES_MORE.nl },
    },
    {
      item: 'Tasks',
      detail: 'Google Tasks: every list and task, completed and assigned ones included.',
      more:
        "Read from Google Tasks itself, because Google's calendar connection carries no tasks. " +
        "Subtasks keep their parent; links, and where an assigned task came from, become lines " +
        "in the task's description; a task deleted in Google goes to Deletions for you to " +
        'decide, and is never removed for you. Two things Google does not give out cannot come ' +
        'across: a time of day on a due date, and a repeat.',
      appliesTo: ['google'],
      domains: ['task'],
      nl: {
        item: 'Taken',
        detail: 'Google Tasks: elke lijst en taak, ook afgevinkte en toegewezen taken.',
        more:
          'Gelezen uit Google Tasks zelf, omdat de agendakoppeling van Google geen taken bevat. ' +
          'Subtaken houden hun bovenliggende taak; links, en waar een toegewezen taak vandaan ' +
          'kwam, worden regels in de beschrijving van de taak; een taak die in Google is ' +
          'verwijderd, komt bij Verwijderingen zodat u beslist, en wordt nooit voor u verwijderd. ' +
          'Twee dingen die Google niet doorgeeft, kunnen niet mee: een tijdstip op een ' +
          'vervaldatum, en een herhaling.',
      },
    },
    // MICROSOFT TO DO (2026-10-16). Read since 0114 T9 by `graph-todo-source`,
    // and never on this screen. The fold is what that connector does: notes,
    // due date, importance, reminder and repeat each become their iCalendar
    // property; a task's steps (Graph's checklist) become lines in its
    // description; Outlook's two extra statuses map to not started (five onto
    // three, the original kept beside it); and attachments are not fetched at
    // all (`hasAttachments` is read, the files are not).
    {
      item: 'Tasks',
      detail: 'Microsoft To Do: every list and task, completed ones included.',
      more:
        'Each task keeps its notes, due date, importance, reminder and repeat, and its steps ' +
        'become lines in its description. Two statuses only Outlook sets, waiting on someone ' +
        'else and deferred, arrive as not started. Files attached to a task do not come across.',
      appliesTo: ['microsoft'],
      domains: ['task'],
      guide: 'microsoft#what-moves',
      nl: {
        item: 'Taken',
        detail: 'Microsoft To Do: elke lijst en taak, ook afgevinkte taken.',
        more:
          'Elke taak houdt haar notities, vervaldatum, prioriteit, herinnering en herhaling, en ' +
          'haar stappen worden regels in haar beschrijving. Twee statussen die alleen Outlook ' +
          'zet, wacht op iemand anders en uitgesteld, komen aan als niet begonnen. Bestanden die ' +
          'aan een taak hangen, komen niet mee.',
      },
    },
    {
      item: 'Files',
      detail: 'Files and folders.',
      more: FILES_MORE.en,
      appliesTo: ['dropbox', 'box', 'archive', 'standards'],
      domains: ['file'],
      nl: { item: 'Bestanden', detail: 'Bestanden en mappen.', more: FILES_MORE.nl },
    },
  ],
  partial: [
    {
      // Whose a calendar is, is read since 2026-12-24 (workplan 0171 T6, and
      // `calendars-not-owned.ts`): what somebody else shares is left to them,
      // and said. *What is not on that list is copied* is for the calendar a
      // provider says nothing about, and for a migration made before that day.
      // Who the account's own calendars are shared with is a list to work after
      // the switch (T7, the same day), and Nextcloud is the one new provider
      // the app can share a calendar at.
      item: 'Shared calendars',
      detail: "Left to their owner's migration, unless you choose to copy one anyway.",
      more:
        'A calendar somebody else shares with you does not come along by itself. If its owner ' +
        'migrates too, it goes along with their own migration, and they can share it again at the ' +
        'new provider. Before you start, the app lists the calendars it leaves to their owner, and ' +
        'you can choose to copy one anyway: as your own, separate copy, which nobody else sees and ' +
        "which its owner's later changes do not reach. A calendar that is not on that list is " +
        'copied. Who you share your own calendars with does not come along by itself: the Sharing ' +
        'checklist in the app lists it where Ownpace could read it. After the switch the app can ' +
        'share a calendar again when you press for it, if the new provider runs Nextcloud. ' +
        'Everywhere else you share it again yourself.',
      appliesTo: ['google', 'microsoft', 'standards'],
      domains: ['calendar'],
      nl: {
        item: "Gedeelde agenda's",
        detail: 'Overgelaten aan de migratie van de eigenaar, tenzij u er een toch kopieert.',
        more:
          'Een agenda die iemand anders met u deelt, komt niet vanzelf mee. Migreert de eigenaar ' +
          'ook, dan gaat de agenda mee met diens eigen migratie, en kan de eigenaar die bij de ' +
          "nieuwe aanbieder opnieuw delen. Voordat u begint, toont de app welke agenda's aan hun " +
          'eigenaar worden overgelaten, en kunt u er een toch laten kopiëren: als uw eigen, losse ' +
          'kopie, die niemand anders ziet en waar latere wijzigingen van de eigenaar niet in ' +
          'komen. Een agenda die niet in die lijst staat, wordt gekopieerd. Met wie u uw eigen ' +
          "agenda's deelt, gaat niet vanzelf mee: de Deel-checklist in de app noemt het, als " +
          'Ownpace het kon lezen. Na de overstap kan de app een agenda opnieuw voor u delen als u ' +
          'daarop drukt, bij een nieuwe aanbieder die Nextcloud gebruikt. Overal elders deelt u de ' +
          'agenda zelf opnieuw.',
      },
    },
    {
      // Apple's Reminders (2026-10-16): Partial, not Migrates. Since iOS 13 and
      // macOS Catalina an upgraded Reminders list leaves iCloud's CalDAV for a
      // store only Apple's own apps read (DAVx5's and BusyMac's notes), so for
      // nearly every iPhone the calendar account holds no reminders at all.
      // What it still holds, a list never upgraded and other accounts' task
      // lists, is copied as written; the destination must keep task lists.
      item: 'Tasks',
      detail: 'Task lists in a calendar account; upgraded Apple Reminders cannot be read.',
      more:
        'Since iOS 13 and macOS Catalina, Apple keeps upgraded Reminders where only its own ' +
        'apps can read them, so no other app, Ownpace included, can reach them. Reminders ' +
        'that were never upgraded, and task lists in other calendar accounts, are copied as ' +
        'they were written. Your new provider must keep task lists, as Nextcloud and Soverin ' +
        'do: one that keeps only calendars refuses each task, and lists it under Failures.',
      appliesTo: ['standards'],
      domains: ['task'],
      guide: 'apple#reminders',
      nl: {
        item: 'Taken',
        detail: 'Takenlijsten in een agenda-account; bijgewerkte Apple-herinneringen zijn onleesbaar.',
        more:
          'Sinds iOS 13 en macOS Catalina bewaart Apple bijgewerkte Herinneringen zo dat alleen ' +
          'de eigen apps van Apple ze kunnen lezen; geen andere app, ook Ownpace niet, kan erbij. ' +
          'Herinneringen die nooit zijn bijgewerkt, en takenlijsten in andere agenda-accounts, ' +
          'worden gekopieerd zoals ze werden geschreven. Uw nieuwe aanbieder moet takenlijsten ' +
          'bewaren, zoals Nextcloud en Soverin doen: een aanbieder die alleen agenda’s bewaart, ' +
          'weigert elke taak, en zet die onder Mislukkingen.',
      },
    },
    // Distribution lists moved down from `migrates` on 2026-08-04 (workplan
    // 0027 T4). Under *Migrates* they promised a recreation no code performs,
    // which is the promise 0026's truth pass exists to stop us making. Shared
    // mailboxes went with them and came back the same day, when 0027 T3
    // landed. (0027 calls the two §14.1's Pattern D and Pattern S; those are
    // the architecture's names, and a tester reads neither.)
    //
    // Shared mailboxes moved down again on 2026-09-25 (workplan 0141 T10 (a),
    // the owner's choice): the code is built, and nobody has copied a real
    // shared mailbox with it (0027 T0 waits on the consent run). The Microsoft
    // 365 account card, the one most people pick, cannot read one at all.
    // Which column it sits in is `SOURCE_PROOFS.sharedMailbox`'s to say, in
    // front-door.ts: under *Migrates* once that verdict is proven, and the
    // verdict is proven only by a Live proofs row in the feature matrix
    // (`a-shared-mailbox-promise-with-its-proof.unit.test.ts`).
    {
      item: 'Shared mailboxes',
      detail: 'Needs your own app registration; not yet copied from a real shared mailbox.',
      appliesTo: ['microsoft'],
      domains: ['email'],
      more:
        'It is copied like any other mailbox: every folder, Sent, Drafts and Archive included, ' +
        'each message once, with the same checks afterwards. An administrator has to grant ' +
        'your own app registration application permissions in Microsoft 365. The Microsoft 365 ' +
        "account button reads only the signed-in person's own mailbox, so it cannot copy a " +
        'shared one.',
      // The administrator's steps for that registration (0148 T7).
      guide: 'microsoft#application',
      nl: {
        item: 'Gedeelde mailboxen',
        detail: 'Vraagt om uw eigen appregistratie; nog nooit uit een echte gedeelde mailbox gekopieerd.',
        more:
          'Hij wordt gekopieerd zoals elke andere mailbox: elke map, ook Verzonden, Concepten en ' +
          'Archief, elk bericht één keer, met dezelfde verificatie achteraf. Een beheerder moet ' +
          'uw eigen appregistratie toepassingsmachtigingen in Microsoft 365 geven. De knop Microsoft ' +
          '365 account leest alleen de eigen mailbox van wie zich aanmeldt, dus daarmee kan geen ' +
          'gedeelde mailbox worden gekopieerd.',
      },
    },
    {
      item: 'Distribution lists',
      detail: 'We list them and their members for you; you recreate them yourself.',
      appliesTo: ['microsoft'],
      domains: ['email'],
      more:
        'Not done for you. Each list and its members are read and shown, and you get ' +
        "step-by-step instructions with each list's address and exactly who must receive its " +
        'mail, including which lists cannot be recreated from them because their members could ' +
        'not be read. None of the new providers offers us a way to create a mail group.',
      nl: {
        item: 'Distributielijsten',
        detail: 'We zetten ze met hun leden voor u op een rij; u maakt ze zelf opnieuw aan.',
        more:
          'Dit gebeurt niet voor u. Elke lijst en haar leden worden gelezen en getoond, en u krijgt ' +
          'stap voor stap het adres van elke lijst en precies wie haar mail moet ontvangen, ook ' +
          'welke lijsten u er niet mee opnieuw kunt maken omdat hun leden niet te lezen waren. ' +
          'Geen van de nieuwe aanbieders biedt ons een manier om een mailgroep aan te maken.',
      },
    },
    {
      // In plain words since 2026-10-18 (the owner): it was *Mail with no
      // Message-ID*, and the header keeps its name once, in the fold.
      item: 'Mail without a message identifier',
      detail: 'Copied with an identifier of our own on the copy, where the connection allows it.',
      // Email's families: a source that carries no mail has none without one.
      appliesTo: ['google', 'microsoft', 'standards', 'imap'],
      domains: ['email'],
      more:
        'We need one to copy each message exactly once; its technical name is Message-ID. The ' +
        'original in your old account is never modified. The count before you start says how many ' +
        'messages get one, and how many this connection cannot give one, which are not copied.',
      nl: {
        item: 'Mail zonder berichtkenmerk',
        detail: 'Gekopieerd met een eigen kenmerk op de kopie, waar de verbinding dat toelaat.',
        more:
          'We hebben er een nodig om elk bericht precies één keer te kopiëren; de technische naam ' +
          'is Message-ID. Het origineel in uw oude account wordt nooit gewijzigd. De telling voordat u ' +
          'start, zegt hoeveel berichten er een krijgen, en hoeveel deze verbinding er geen kan ' +
          'geven; die worden niet gekopieerd.',
      },
    },
    // Corrected 2026-08-04 (workplan 0029 T1–T3). The old wording — "only the
    // clean, reversible subset is auto-applied" — described a write step that
    // is DEFERRED by owner decision and has no code, and it read as a promise
    // that permissions largely take care of themselves. They do not.
    //
    // Corrected again 2026-10-14: the fold said the report "covers" calendar
    // and file sharing. It reads them only through an administrator's own app
    // given that permission (`directoryAvailability`, `driveSharingAvailability`
    // in connectors); a Microsoft 365 account's delegated grant reads neither,
    // and managed declines the file permission on purpose.
    {
      // The Google twin is below. `permissions.ts` already splits this exact
      // sentence per provider — `googleMailboxDelegationNotRead` exists
      // because an Exchange Online instruction sends a Google tenant on a
      // wrong errand — and this screen is where that split was missing.
      item: 'Permissions',
      detail: PERMISSIONS_LINE.en,
      appliesTo: ['microsoft'],
      more:
        `${PERMISSIONS_FIRST.en} Calendar sharing, and file and folder sharing ("anyone with ` +
        'the link" included), are read only where an administrator\'s own app registration was ' +
        'given that permission; where they were not read, the list says so. Who else could open ' +
        'or send from a mailbox (Full Access, Send As) cannot be read by Ownpace at all: the ' +
        'list says so for every migration, and you note it yourself, for example with Exchange ' +
        'Online PowerShell, before you switch over.',
      nl: {
        item: 'Rechten',
        detail: PERMISSIONS_LINE.nl,
        more:
          `${PERMISSIONS_FIRST.nl} Delen van agenda's, en van bestanden en mappen (ook "iedereen ` +
          'met de link"), wordt alleen gelezen waar de eigen appregistratie van een beheerder die ' +
          'machtiging kreeg; wat niet gelezen is, staat zo op de lijst. Wie verder een postvak ' +
          'kon openen of eruit kon verzenden (Volledige toegang, Verzenden als), kan Ownpace ' +
          'helemaal niet lezen: de lijst zegt dat bij elke migratie, en u noteert het zelf, ' +
          'bijvoorbeeld met Exchange Online PowerShell, voordat u overstapt.',
      },
    },
    // Proton calendar/contacts (ICS/vCard snapshots) removed 2026-08-02: zero
    // Proton code exists and the whole Proton destination is deferred with
    // ADR-0025's discipline (0026 T3 row 9). "SharePoint extras" moved to
    // doesNotMigrate the same day (row 3 retracted): "best-effort" with zero
    // code was a promise, not a hedge. The manifest promises only what is
    // built — rows return when the code does.
    // ---- Google -----------------------------------------------------------
    {
      // THE DECISION THE SCREEN DID NOT MENTION. A Drive migration asks, at
      // setup, what should happen to Docs, Sheets, Slides and Drawings
      // (`GOOGLE_NATIVE_FILE_SOURCE_TYPES`, the export chooser) — and this
      // panel, the one you confirm on, said nothing about it at all.
      item: 'Google-native files',
      // Converted OR left behind, as chosen (the UX sweep, 2026-10-17): the
      // line said only "converted", while leaving them in Google is the
      // default on *What moves?*. The fold below always said both. Docs,
      // Sheets, Slides and Drawings are named in the fold, which keeps the
      // line to one (`a-promise-compressed-out-of-existence`).
      detail: 'Converted to the format you chose, or left in Google and reported by name.',
      appliesTo: ['google'],
      domains: ['file'],
      more:
        'Google keeps Docs, Sheets, Slides and Drawings as online documents, not as files, so ' +
        'there is no original file to copy. Each arrives in the format you chose when you set up the migration (OpenDocument, ' +
        'Microsoft Office or PDF; a drawing as an image) as a conversion Google makes, not the ' +
        'thing itself, or stays behind and is reported by name if you chose that. Two ' +
        'conversions of an unchanged document are not always identical either: a presentation ' +
        'saved as .pptx comes out different each time, where the same presentation as ' +
        'OpenDocument does not. Everything else in Drive, anything you uploaded, is copied ' +
        'exactly, like any other file.',
      nl: {
        item: 'Google-documenten',
        detail: 'Omgezet naar het formaat dat u koos, of ze blijven staan in Google, elk met naam gemeld.',
        more:
          'Google bewaart Documenten, Spreadsheets, Presentaties en Tekeningen als online ' +
          'documenten, niet als bestanden, dus er is geen origineel bestand om te kopiëren. Elk komt aan in het formaat dat u koos bij het instellen van de ' +
          'migratie (OpenDocument, Microsoft Office of PDF; een tekening als afbeelding), als ' +
          'omzetting die Google maakt en niet als het document zelf, of blijft achter en wordt ' +
          'bij naam gemeld als u dat koos. Twee omzettingen van een ongewijzigd document zijn ook ' +
          'niet altijd gelijk: een presentatie als .pptx komt elke keer anders uit, dezelfde ' +
          'presentatie als OpenDocument niet. Al het andere in Drive, alles wat u zelf uploadde, ' +
          'wordt exact gekopieerd, zoals elk ander bestand.',
      },
    },
    {
      item: 'Permissions',
      detail: PERMISSIONS_LINE.en,
      appliesTo: ['google'],
      more:
        `${PERMISSIONS_FIRST.en} Who you share each calendar with is read when the migration ` +
        'copies calendars; where Google would not say, the list says so. Who else could read or ' +
        'send from this Gmail address (delegation and send-as) is not read: find that in Gmail ' +
        'under Settings → See all settings → Accounts and Import, and for a Workspace account ' +
        "in the Admin console under the user's Gmail settings. Note it by hand before you " +
        'switch over, because it stops working the moment the mailbox moves.',
      nl: {
        item: 'Rechten',
        detail: PERMISSIONS_LINE.nl,
        more:
          `${PERMISSIONS_FIRST.nl} Met wie u elke agenda deelt, wordt gelezen als de migratie ` +
          "agenda's kopieert; wilde Google het niet zeggen, dan staat dat in de lijst. Wie verder " +
          'dit Gmail-adres kon lezen of eruit kon verzenden (gemachtigden en verzenden als), wordt ' +
          'niet gelezen: u vindt dat in Gmail onder Instellingen → Alle instellingen bekijken → Accounts en ' +
          'import, en voor een Workspace-account in de Admin-console bij de Gmail-instellingen ' +
          'van de gebruiker. Noteer het met de hand voordat u overstapt, want het werkt niet meer ' +
          'zodra u bent overgestapt.',
      },
    },
  ],
  // An `item` here is also a key: the site's leaving pages name these rows,
  // row for row, by their English `item` (`site/sources.mjs`, held by
  // `scripts/leaving-pages-say-what-the-app-says.unit.test.ts`). Reword the
  // Dutch `item` freely; renaming an English one is a change on the site too.
  doesNotMigrate: [
    {
      // First, because every migration of mail meets it (2026-12-23): left
      // behind since the copy was built, counted with the rest before *Start*,
      // and never said. The rule is the provider's own mark on the folder
      // (`mailFolderLeftOut`), not its name.
      item: 'Trash and Spam',
      detail: 'Not copied; move a message to another folder and it comes along.',
      more:
        'We go by the folders your old provider itself marks as trash and spam, whatever they are ' +
        'called there, Deleted Items or Junk for example. A folder inside one of them, such as one ' +
        'you deleted, stays behind too. Every other folder is copied. The count before you start ' +
        'says how much stays behind, and in which folders.',
      appliesTo: ['google', 'microsoft', 'standards', 'imap'],
      domains: ['email'],
      nl: {
        item: 'Prullenbak en spam',
        detail: 'Worden niet gekopieerd; een bericht in een andere map komt wel mee.',
        more:
          'We gaan af op de mappen die uw oude aanbieder zelf als prullenbak en spam aanmerkt, hoe ' +
          'ze daar ook heten, bijvoorbeeld Verwijderde items of Ongewenste e-mail. Een map daarin, ' +
          'zoals een map die u hebt verwijderd, blijft ook achter. Elke andere map wordt gekopieerd. ' +
          'De telling voordat u start, zegt hoeveel er achterblijft, en in welke mappen.',
      },
    },
    // ---- What the site's page names, for every provider that has it -------
    // (workplan 0189 T18, small finding c; the site's `mail-settings`,
    // `calendar-settings` and `file-history`, in its own sentences).
    {
      // No source reads a rule, a signature or an automatic reply, and no
      // target is written one. Tags and colour categories are said in Email's
      // fold, where the marks that do travel are.
      item: 'Mailbox settings',
      detail: 'Filter rules, signatures and out-of-office replies do not come along.',
      more:
        'Neither does who else may open your mailbox. You set these up again at your new provider.',
      appliesTo: ['google', 'microsoft', 'standards', 'imap'],
      domains: ['email'],
      nl: {
        item: 'Instellingen van uw mailbox',
        detail: 'Filterregels, handtekeningen en afwezigheidsberichten gaan niet mee.',
        more:
          'Wie er verder bij uw mailbox mag, gaat ook niet mee. U stelt dat bij uw nieuwe aanbieder ' +
          'opnieuw in.',
      },
    },
    {
      item: 'Calendar colours and notifications',
      detail: 'The colours and the default notifications do not come along.',
      appliesTo: ['google', 'microsoft', 'standards'],
      domains: ['calendar'],
      nl: {
        item: 'Kleuren en meldingen van uw agenda',
        detail: 'De kleuren en de standaardmeldingen gaan niet mee.',
      },
    },
    {
      // Was *Revision history*, for Google Drive alone and of versions only.
      // Every source that reads a drive reads each file as it is now, and none
      // reads a comment or a star. Not an export archive, which holds neither,
      // and not a file server, whose page on the site says nothing of files.
      item: 'Earlier versions and comments',
      detail: 'A file arrives as it is now. Its earlier versions, comments and stars stay behind.',
      appliesTo: ['google', 'microsoft', 'dropbox', 'box'],
      domains: ['file'],
      nl: {
        item: 'Eerdere versies en opmerkingen',
        // *niet*, where the site says *blijven achter*: the line is a column wide.
        detail: 'Een bestand komt aan zoals het nu is. Eerdere versies, opmerkingen en sterren niet.',
      },
    },
    {
      // NOT YET, and said so (2026-11-24, the owner). The drive source reads
      // the signed-in person's own OneDrive and nothing else: no site, no
      // other drive, and not *Shared with me* (0026 row 3). An organisation
      // told its team files would migrate found them missing after the
      // switch-over. The fold says what to do meanwhile.
      item: 'SharePoint and Teams files',
      appliesTo: ['microsoft'],
      domains: ['file'],
      detail: 'Not copied yet; put them in your OneDrive yourself first.',
      more:
        'Only the OneDrive of the account that signs in is read. The libraries of a ' +
        'SharePoint site, and the files of a Teams channel, which are kept in such a library, ' +
        'are not read yet, and neither are files others shared with you. Until they are, ' +
        'copy the files you need into your own OneDrive before you start, for example with ' +
        'Copy to in SharePoint, and they come across with the rest.',
      guide: 'microsoft#not-yet',
      nl: {
        item: 'Bestanden in SharePoint en Teams',
        detail: 'Worden nog niet gekopieerd; zet ze eerst zelf in uw OneDrive.',
        more:
          'Alleen de OneDrive van het account dat zich aanmeldt, wordt gelezen. De ' +
          'bibliotheken van een SharePoint-site, en de bestanden van een Teams-kanaal, die in ' +
          'zo’n bibliotheek staan, worden nog niet gelezen, en bestanden die anderen met u ' +
          'deelden ook niet. Tot dat wel gebeurt: kopieer de bestanden die u nodig hebt naar uw ' +
          'eigen OneDrive voordat u start, bijvoorbeeld met Kopiëren naar in SharePoint, dan ' +
          'komen ze mee met de rest.',
      },
    },
    {
      item: 'SharePoint extras',
      appliesTo: ['microsoft'],
      // About the files: its fold points at Files, and at the row above.
      domains: ['file'],
      detail: 'Version history, permissions, metadata, lists and pages stay behind.',
      more:
        "Your OneDrive's files and folders themselves are copied: see Files, under Copied. " +
        "A SharePoint site's files are not yet: see SharePoint and Teams files.",
      nl: {
        item: 'Extra’s van SharePoint',
        detail: 'Versiegeschiedenis, rechten, metagegevens, lijsten en pagina’s blijven achter.',
        more:
          'De bestanden en mappen in uw OneDrive zelf worden wel gekopieerd: zie Bestanden, ' +
          'onder Wordt gekopieerd. Die van een SharePoint-site nog niet: zie Bestanden in SharePoint en Teams.',
      },
    },
    {
      // NOT YET, and said so (2026-11-24, the owner). The IMAP and Graph mail
      // sources read the primary mailbox only; SAD §10.2 promised the archive
      // as an additional mailbox and nothing reads it. The mailbox's own
      // Archive folder is a folder of the primary mailbox and does migrate.
      item: 'Online archive',
      appliesTo: ['microsoft'],
      domains: ['email'],
      detail: 'Not copied yet; move its folders into the mailbox first.',
      more:
        'Exchange can keep older mail in a separate online archive, and under Microsoft’s ' +
        'default policy mail older than two years moves there by itself. Only the mailbox ' +
        'itself is read, so mail in the online archive is not copied and not counted. The ' +
        'Archive folder in your mailbox is something else, and does come across. Before you ' +
        'start, move the online archive’s folders into the mailbox in Outlook, if it has room, ' +
        'and ask an administrator to pause the policy that moves mail to the archive, or it ' +
        'moves back.',
      guide: 'microsoft#not-yet',
      nl: {
        item: 'Onlinearchief',
        detail: 'Wordt nog niet gekopieerd; zet de mappen eerst terug in het postvak.',
        more:
          'Exchange kan oudere mail in een apart onlinearchief bewaren, en volgens het ' +
          'standaardbeleid van Microsoft gaat mail van meer dan twee jaar oud daar vanzelf ' +
          'naartoe. Alleen het postvak zelf wordt gelezen, dus mail in het onlinearchief wordt ' +
          'niet gekopieerd en niet geteld. De map Archief in uw postvak is iets anders, en gaat ' +
          'wel mee. Zet voordat u start de mappen van het onlinearchief in Outlook terug in het ' +
          'postvak, als daar ruimte is, en vraag een beheerder het beleid dat mail naar het ' +
          'archief zet even stop te zetten, anders gaat de mail terug.',
      },
    },
    {
      appliesTo: ['microsoft'],
      item: 'Teams chat & calls',
      detail: 'Not copied.',
      nl: { item: 'Teams-chats en -gesprekken', detail: 'Wordt niet gekopieerd.' },
    },
    {
      appliesTo: ['microsoft'],
      item: 'Planner',
      detail: 'Not copied.',
      nl: { item: 'Planner', detail: 'Wordt niet gekopieerd.' },
    },
    {
      appliesTo: ['microsoft'],
      item: 'Power Automate',
      detail: 'Not copied.',
      nl: { item: 'Power Automate', detail: 'Wordt niet gekopieerd.' },
    },
    {
      appliesTo: ['microsoft'],
      item: 'InfoPath',
      detail: 'Not copied.',
      nl: { item: 'InfoPath', detail: 'Wordt niet gekopieerd.' },
    },
    {
      appliesTo: ['microsoft'],
      item: 'OneNote',
      detail: 'Not copied unless set up separately.',
      nl: { item: 'OneNote', detail: 'Wordt niet gekopieerd, tenzij apart ingesteld.' },
    },
    {
      appliesTo: ['microsoft'],
      item: 'Retention holds',
      detail: 'Not copied.',
      nl: { item: 'Bewaarblokkeringen', detail: 'Worden niet gekopieerd.' },
    },
    {
      appliesTo: ['microsoft'],
      item: 'Other O365 apps',
      detail: 'Not copied: there is no European equivalent to copy them to.',
      nl: {
        item: 'Andere Office 365-apps',
        detail: 'Worden niet gekopieerd: er is geen Europees alternatief voor.',
      },
    },
    // ---- Google -----------------------------------------------------------
    // NAMED, not implied. §11.2's rule is that an omission is STATED, and for
    // a Google source every one of them used to be silent — the only list on
    // the screen was somebody else's.
    {
      item: 'Google Keep',
      detail: 'Not copied.',
      appliesTo: ['google'],
      nl: { item: 'Google Keep', detail: 'Wordt niet gekopieerd.' },
    },
    {
      // Not through the account: since 31 March 2025 Google lets no app read
      // a whole photo library. It said "not reachable through the Drive API
      // this tool uses", which was true and beside the point, and it said
      // nothing of the route the product does offer: a Takeout export, read
      // by the archive source (`SOURCE_TYPE_DOMAINS.archive`), which *Start a
      // migration* offers as *Photos: from a Takeout export* under Google.
      item: 'Google Photos',
      detail: 'Not with a Google sign-in; they can come from a Google Takeout export instead.',
      more:
        'Google no longer lets another app read a whole photo library. The complete route ' +
        'Google leaves open is a Takeout export you ask Google for: on Start a migration it is ' +
        'Photos: from a Takeout export, under Google, and on a self-hosted appliance the Export ' +
        'archive card on Accounts. The guide says how to ask for one.',
      appliesTo: ['google'],
      guide: 'google#photos',
      nl: {
        item: "Google Foto's",
        detail: 'Niet via aanmelden bij Google; ze kunnen wel mee via een Google Takeout-export.',
        more:
          'Google laat een andere app geen hele fotobibliotheek meer lezen. De volledige weg die ' +
          "Google openlaat, is een Takeout-export die u bij Google aanvraagt: bij Migratie " +
          "starten is dat Foto's: uit een Takeout-export, onder Google, en op een eigen appliance " +
          'de kaart Exportarchief bij Accounts. De handleiding zegt hoe u er een aanvraagt.',
      },
    },
    {
      item: 'Google Sites, Forms',
      detail: 'Not copied.',
      appliesTo: ['google'],
      nl: { item: 'Google Sites en Formulieren', detail: 'Worden niet gekopieerd.' },
    },
    {
      // The site's `drive-loose-files` (workplan 0189 T18, c). The drive
      // source lists the person's own Drive, and a file somebody else shares
      // singly is not in it. A shared folder is a migration of its own, and
      // the fold names the two labels of *What moves?* that make one.
      item: 'Single files shared with you in Drive',
      detail: 'Ownpace does not see those. Put a copy in your own Drive, and it comes along.',
      more:
        'A shared folder or a shared drive can be migrated on its own: at Which files, choose ' +
        'Only one folder.',
      appliesTo: ['google'],
      domains: ['file'],
      // No `guide`: the column offers each guide once, under its rows, and
      // Google's has the one for photos. The line says what to do.
      nl: {
        item: 'Losse bestanden die iemand in Drive met u deelt',
        detail: 'Die ziet Ownpace niet. Zet een kopie in uw eigen Drive, dan gaat die mee.',
        more:
          'Een gedeelde map of een gedeelde drive kan wel, als een migratie op zich: kies bij ' +
          'Welke bestanden voor Alleen één map.',
      },
    },
    {
      // The site's `same-name` (workplan 0189 T18, c).
      // Without the site's *Google Drive allows that*: the line is a column
      // wide, and this row is shown to a migration from Google Drive only.
      item: 'Two files with the same name in one folder',
      detail: 'They cannot both come along. Rename one of them in your old account.',
      appliesTo: ['google'],
      domains: ['file'],
      nl: {
        item: 'Twee bestanden met dezelfde naam in één map',
        detail: 'Ze kunnen niet allebei mee. Geef er in uw oude account een van een andere naam.',
      },
    },
    // ---- Dropbox ----------------------------------------------------------
    {
      // The site's `dropbox-team-folders` (workplan 0189 T18, c).
      // What to do is the line, and why is the fold: together the site's sentence.
      item: 'Team folders in a business Dropbox',
      detail: 'Not read. First put a copy of what you need in your own folder.',
      more: 'Ownpace was not built to read those, and it has not been tried.',
      appliesTo: ['dropbox'],
      domains: ['file'],
      nl: {
        item: 'Teammappen in een zakelijke Dropbox',
        detail: 'Worden niet gelezen. Zet eerst een kopie van wat u nodig hebt in uw eigen map.',
        more: 'Ownpace is niet gemaakt om die te lezen, en het is niet geprobeerd.',
      },
    },
  ],
};

/**
 * The manifest as it should be shown to somebody migrating FROM these
 * families: every row true of at least one of them, in the order above.
 *
 * A union rather than one family, because the appliance's confirm page shows
 * one manifest over several migrations. Every row it then shows is true of a
 * migration on that box, and no row names a provider that is not there.
 *
 * An EMPTY list \u2014 no mappings yet, or a source type this build does not know
 * \u2014 yields the rows true of every source and nothing provider-specific. That
 * is the safe direction: a reader is told less than their migration will do,
 * never more. It is also why `scopeFamilyOf` returns `undefined` rather than
 * guessing a family: an unknown source inheriting a known one's promises is
 * the defect this whole file just fixed.
 *
 * `domains`, where the caller knows what the migrations carry, narrows it
 * once more: a row about data types (`ScopeManifestEntry.domains`) none of
 * which is carried goes, and a row about none in particular stays. Left out,
 * nothing is narrowed by data type: the appliance's page and the site keep
 * every row of the family.
 */
export function scopeManifestFor(
  manifest: ScopeManifest,
  families: ReadonlyArray<ScopeFamily>,
  domains?: ReadonlyArray<DiscoveryDomain>,
): ScopeManifest {
  const wanted = new Set(families);
  const ticked = domains === undefined ? undefined : new Set(domains);
  const keep = (e: ScopeManifestEntry): boolean =>
    (e.appliesTo === undefined || e.appliesTo.some((f) => wanted.has(f))) &&
    (ticked === undefined || e.domains === undefined || e.domains.some((d) => ticked.has(d)));
  // The MANIFEST IT IS GIVEN, never the constant above: the route's comment
  // says the server owns this content, and a client that filtered its own
  // bundled copy would quietly show an older promise set than the one the
  // appliance is actually operating under.
  return {
    version: manifest.version,
    migrates: manifest.migrates.filter(keep),
    partial: manifest.partial.filter(keep),
    doesNotMigrate: manifest.doesNotMigrate.filter(keep),
  };
}

