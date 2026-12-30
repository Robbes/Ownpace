// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What can this account CARRY? Measured per domain, remembered on the
 * connection (workplan 0106 T0 — the probe-qualified record).
 *
 * The owner's brief: one account entered once, credentials reused across the
 * object types it supports, with the connection HOLDING the qualification.
 * This module is the measuring half for Basic-auth account families, where
 * discovery is free and read-only: ask every protocol face the stored config
 * can express, and record what answered.
 *
 * THE THREE-STATE RULE, which is this module's whole spine:
 *
 *   - `yes` requires an ANSWER: a listing that succeeded (0 collections is
 *     still an answer — the protocol works).
 *   - `no` ALSO requires an answer: a JMAP session that enumerated its
 *     capabilities and left one out, or this product's own matrix saying a
 *     domain is not carried over a protocol (a fact about US, stated as
 *     such). A refusal is NOT a no.
 *   - everything else is `unknown`, with the words that say why: a 401 may
 *     be a per-protocol app-password scope (Soverin's documented choice), a
 *     discovery that failed may be a path problem, and a question the config
 *     cannot even ask (mail on a DAV-only connection) was never measured at
 *     all. Unknown is unmeasured, and unmeasured is never safe to render as
 *     either yes or no (the run-#6 rule, 0105's wording).
 *
 * READ-ONLY BY CONSTRUCTION: every probe here is a `listFolders`-class
 * question or a session-document GET. Qualification never writes to
 * anybody's account.
 */

import { CalDAVSource, CarddavSource, DropboxFileSource, WebdavFileSource } from '@openmig/connectors';
import type { CirruxDriveApi } from '@openmig/connectors';
import {
  isProviderAccountKind,
  parseGoogleDriveSource,
  providerAccountDomains,
  providerAccountServes,
  providerDisplayName,
  storesItsMailServer,
  mailLoginOf,
  missingMailLogin,
  signsInToMailApart,
  withDeploymentDropboxClient,
  withDeploymentGoogleClient,
  cirruxDeploymentClient,
  hasCirruxDriveGrant,
  type CirruxClientEnv,
  type ProviderAccountEnv,
} from '@openmig/shared';
import {
  QUALIFICATION_KEYS,
  publishedEndpoint,
  type QualificationKey,
  type QualificationReason,
} from '@openmig/shared';
import {
  isCredentialRefusal,
  isTemporaryFailure,
  loginWasRefused,
  plainFailureText,
  providerAnswerFromError,
  providerAnswerFromResponse,
  whatHappened,
  withoutABody,
} from '@openmig/shared';
import type {
  Bilingual,
  DiscoveryDomain,
  PlainFailure,
  ProbeUnit,
  SoverinRecord,
  WhatHappened,
  WhatHappenedAnswer,
} from '@openmig/shared';
import { askPrincipal, decideSoverinKind } from './soverin-kind.ts';
import { buildImapSourceFrom } from './mail-source-factory.ts';
import { davEndpointFromCreds, davUrlIsTyped, fileEndpointFromCreds } from './dav-endpoint.ts';
import { measureTargetScheduling } from './target-scheduling.ts';
import type { SchedulingVerdict } from './target-scheduling.ts';
// THE FIVE FACES OF A GOOGLE GRANT, built exactly as a pass builds them
// (2026-09-02; Tasks, the fifth, 2026-09-23): the same factories
// `build-deps-from-mapping.ts` reaches for, under the same stored names, so
// the reach cannot pass a shape a pass would refuse — `probe-connection.ts`'s
// reason, applied to the qualification.
import { buildGmailSourceFrom, STORED_GMAIL_CREDENTIAL_NAMES } from './gmail-source-factory.ts';
import {
  buildGoogleCalendarDavSourceFrom,
  buildGoogleContactsDavSourceFrom,
  STORED_GOOGLE_DAV_CREDENTIAL_NAMES,
} from './google-dav-source-factory.ts';
import { buildGoogleDriveSourceFrom, STORED_GOOGLE_CREDENTIAL_NAMES } from './drive-source-factory.ts';
// Directly, not through `buildTaskSourceFromConnection`: that module imports
// this one (through `deployment-application.ts`), so the seam would be a cycle.
import {
  buildGoogleTasksSourceFrom,
  GOOGLE_TASKS_SCOPE,
  STORED_GOOGLE_TASKS_CREDENTIAL_NAMES,
} from './google-tasks-source-factory.ts';
import { buildDropboxSourceFrom, STORED_DROPBOX_CREDENTIAL_NAMES } from './dropbox-source-factory.ts';
import { parseArchiveSource, tlsOlderThanWeAcceptIn, type TlsOlderThanWeAccept } from '@openmig/shared';
import { tenantFetch } from '@openmig/shared/reachable-host';
import { archiveReaderForLocation } from './archive-source-factory.ts';
import type { GoogleCredentialsAsFound } from './drive-source-factory.ts';
import { flooredFetch } from '@openmig/shared/tls-floor';

export type DomainAnswer = 'yes' | 'no' | 'unknown';

export interface QualifiedDomain {
  readonly answer: DomainAnswer;
  /** The English sentence that justifies the answer — a count, a refusal's
   *  own words, or WHY this stayed unmeasured. The UI words yes/no/unknown
   *  itself; this is the evidence line. */
  readonly detail: string;
  /**
   * The same sentence in Dutch (2026-12-24), on every face whose sentence a
   * screen can say: a measured `no`, and an `unknown` whose reason earns one
   * (`reasonEarnsASentence`). A server's, a provider's or a reader's own words
   * inside it stay as they came. Until then a Dutch page said the English one:
   * *Not measured: the server did not accept this user name and password*.
   * Absent on a `yes`, whose sentence no screen says; on a face nobody could
   * ask about (`notAskable`), which none says either; on a record stored
   * before; and on what the managed API answers from its parts (`said`).
   */
  readonly detailNl?: string;
  /**
   * What the face COUNTED when it answered (2026-09-02): the number and the
   * unit, as data, so a screen can say "5 calendars" in its own language
   * beside the tick rather than only in a hover nobody's phone has. Present
   * only on a `yes` that came from a listing — absent on a no, an unknown,
   * and on a grant read without a reach.
   */
  readonly count?: number;
  readonly unit?: ProbeUnit;
  /**
   * `count` is a LOWER BOUND — the listing stopped at its cap (2026-09-07).
   *
   * The probe outcome has carried this since Dropbox's page cap was met, and
   * it rendered in the headline: *Connected. At least 23 folders visible.*
   * The headline no longer carries a count, so without this the same bounded
   * number would render on the Found line exactly like a complete one. The
   * `detail` sentence says "At least" too, but a screen only shows `detail`
   * for a face that did NOT answer — so on a `yes`, this flag is the only
   * way the cap reaches a reader.
   */
  readonly floor?: boolean;
  /**
   * WHY this face is not a tick (2026-09-07), for the screens — never for the
   * gate, which still reads `answer` alone. Absent on a `yes`, and absent on
   * a record written before the field existed, which `reasonEarnsASentence`
   * reads as "say it anyway" so an upgrade swallows nothing.
   */
  readonly reason?: QualificationReason;
  /**
   * How MUCH the face holds, measured when it answered (2026-09-02, the
   * owner's "GB in Drive, number of contacts, GB of mail"): a sizing answer
   * beside the capability one, never instead of it. Absent when the face
   * has no cheap measure, when it was not reached, or when measuring failed
   * (then `detail` says so).
   */
  readonly volume?: MeasuredVolume;
  /**
   * WHAT HAPPENED, IN PARTS, on a face that was refused at an address the
   * tester typed (workplan 0136 T3): the server's status and its words only
   * when they came as an error document we know, or a socket failure by its
   * category. Here `detail` holds the full text, the remote's bytes included.
   * The managed API rewrites `detail` from these parts, adds the reference the
   * full text is logged under, and keeps them on the record it stores and
   * returns, so a screen says them in its reader's language. Absent on every
   * other face.
   */
  readonly said?: WhatHappenedAnswer;
  /**
   * Beside `said`: what the server refused was the sign-in (`loginWasRefused`),
   * so this is said plainly before the server's words (`REFUSED_LOGIN`,
   * 2026-12-23). On the data type and not only on the Test's own answer: a
   * mailbox can have a login of its own beside a calendar that connected.
   */
  readonly refusedLogin?: true;
  /**
   * WHAT A PROVIDER'S OWN SERVICE ANSWERED, IN PARTS (2026-11-25): Google's,
   * Microsoft's, Dropbox's or Cirrux's status and its recognised words, never
   * its body, or that the account holds no sign-in yet. `detail` is its
   * English (`plainFailureText`); a screen says it in its reader's language.
   */
  readonly plain?: PlainFailure;
}

/** A face's sentence in both languages, as the two fields it is kept in. */
export const inBoth = ({ en, nl }: Bilingual): { readonly detail: string; readonly detailNl: string } => ({
  detail: en,
  detailNl: nl,
});

/**
 * A face that was asked and did not answer, said plainly (2026-11-25): from
 * what the provider answered when it answered with a status, or that nothing
 * answered at all (5xx, 429 and the network are `temporary`), else from the
 * failure's own message with no body in it.
 */
export function unansweredFace(err: unknown, provider: string): QualifiedDomain {
  const plain = providerAnswerFromError(err, provider);
  if (plain) {
    return {
      answer: 'unknown',
      reason: isTemporaryFailure(plain) ? 'temporary' : 'refused',
      ...inBoth(plainFailureText(plain)),
      plain,
    };
  }
  // A refusal of ours has its own Dutch; anything else stands as it came.
  const words = withoutABody(err instanceof Error ? err.message : String(err));
  const wordsNl = isCredentialRefusal(err) ? withoutABody(err.refusal.nl) : words;
  return {
    answer: 'unknown',
    reason: 'refused',
    ...inBoth({ en: `Could not be read: ${words}`, nl: `Lezen is niet gelukt: ${wordsNl}` }),
  };
}

/** A face's volume, as data — a screen words and formats it. */
export interface MeasuredVolume {
  /** Items: messages, cards, files. */
  readonly items?: number;
  /** Bytes, where the face can say: mail's sizes, Drive's usage. */
  readonly bytes?: number;
  /** True when `bytes` was extrapolated from a sample rather than summed. */
  readonly estimated?: boolean;
  /** Drive: native editor files (Docs, Sheets, Slides) weigh nothing in `bytes`
   *  and are exported on migration, so the target ends up larger. */
  readonly nativeFilesExcluded?: boolean;
  /**
   * Items the listing FOUND and could not read (2026-09-07). Not the same as
   * `failed`, which is the measure not happening at all: this measure
   * happened, and this many items were not in it.
   *
   * Without it "Contacts 0 cards" is two different facts wearing one face —
   * an empty address book, and an address book whose every card failed to
   * map. The owner hit exactly that on a live account. The connectors count
   * these as `unreadable` (see `ports.ts`); this carries the number to the
   * screen the owner reads.
   */
  readonly unreadable?: number;
  /**
   * Why the face could NOT be measured, when the face answered and the
   * measure did not (2026-09-02). Data rather than a clause in `detail`, so
   * a screen can show it beside the line on a phone — the owner's second
   * measured Test showed Drive and nothing for mail or contacts, and the
   * reason sat in a hover nobody's phone has.
   */
  readonly failed?: string;
  /**
   * `items` BROKEN DOWN, for a source where the total legitimately exceeds
   * what the provider tells the person they have (workplan 0116 T7).
   *
   * An export archive is the case this exists for. Google Photos ships an
   * edited photo as a second file and a motion photo as an MP4 beside the
   * JPEG, and 0116 §4's decision is that each is a distinct item — because
   * Photos shows the EDITED version by default, so folding them into one
   * record would discard the version the person means by "my photo".
   *
   * The arithmetic consequence is unavoidable and must be EXPLAINED rather
   * than left to be discovered: a three-thousand-photo library measures as
   * four thousand items. Without this breakdown the Measured line shows a
   * number the person can prove is wrong, and the support ticket writes
   * itself.
   *
   * Absent on every face that has no such distinction, which is all of them
   * except the archive today. A screen shows the total alone when it is
   * absent, which is the correct rendering rather than a fallback.
   */
  readonly byKind?: Readonly<Record<string, number>>;
  /**
   * A SNAPSHOT WITH A DATE: the span an export covers (workplan 0116 T7).
   *
   * The one thing about an archive that no other source needs to say. Every
   * other connection here answers with today; an archive answers with the day
   * it was prepared, forever, and somebody looking at a count of 12,431 items
   * deserves to know which twelve years those are and that nothing after the
   * export date is in them.
   */
  readonly earliest?: string;
  readonly latest?: string;
}

export interface AccountQualification {
  readonly domains: {
    readonly mail: QualifiedDomain;
    readonly calendar: QualifiedDomain;
    readonly contact: QualifiedDomain;
    readonly file: QualifiedDomain;
    /**
     * Tasks (workplan 0113 T5). A face of its own rather than a property of
     * the calendar one, because it is a separate answer: a DAV account can
     * hold calendars and no task list, or a task list and no calendar, and
     * the calendar face's count was never evidence about either.
     */
     readonly task: QualifiedDomain;
  };
  /** Folded in when the calendar face answered yes (0105 T0's verdict). */
  readonly scheduling?: SchedulingVerdict;
  /**
   * Measured with the sign-in a person gave on one of their migrations, not
   * with the row's own (workplan 0174 §8.2, 2026-11-25): a Google, Microsoft
   * or Dropbox account saved for a person holds no token on its row. The
   * Accounts page keeps such a row's record only when this is set, since one
   * stored before was read with no token and says nothing about the account.
   */
  readonly throughPersonsSignIn?: true;
  /**
   * Which kind of Soverin mailbox answered (workplan 0175 §5.4): `personal`,
   * or `unknown` with the words of what failed. Only on a `soverin` Test;
   * `suite` waits for the maintainer's live test (T0).
   */
  readonly soverin?: SoverinRecord;
}

/** The kinds this measuring half covers — the Basic-auth account families.
 *  OAuth families are grant-qualified instead (0106 T1). */
export const QUALIFIABLE_KINDS = [
  'caldav',
  'carddav',
  'webdav',
  'nextcloud',
  'soverin',
  // Apple rides the DAV family branch below rather than getting a qualifier of
  // its own (workplan 0115 T6). It is Soverin's shape — protocols and a
  // password, discovered rather than granted — and a `qualifyApple` beside
  // `qualifyGoogleGrant` would be a third copy of the same measuring code,
  // which is how a face ends up measured one way in one place and another way
  // somewhere else. What Apple needs from that branch is two things it did not
  // do: PER-FACE endpoints, and its own sentence for the file face.
  'apple',
  // Soverin's shape, a third time (workplan 0160): one app password, IMAP
  // for mail from the host the account stores and DAV for the rest, from the
  // one host Cirrux publishes. Its file face gets a sentence of its own, as
  // Apple's does, because the person HAS a Cirrux Drive.
  'cirrux',
  // A fourth time (workplan 0161), with the one difference measured where it
  // lives: the mail face signs in with the mailbox's own login
  // (`mailLoginOf`), the DAV faces with the account's sync login. Its file
  // face, kDrive, gets a sentence of its own for Cirrux's reason.
  'infomaniak',
  'imap',
  'jmap',
] as const;

export function isQualifiableKind(kind: string): boolean {
  return (QUALIFIABLE_KINDS as ReadonlyArray<string>).includes(kind);
}

interface Listable {
  listFolders(): Promise<ReadonlyArray<unknown>>;
}

/** Injectable seams so the unit tests measure decisions, not sockets. */
export interface QualifyDeps {
  /** Build the IMAP face's listable; the default opens a real connection. */
  readonly imapListable?: (config: Record<string, unknown>, creds: Record<string, string>) => Listable;
  /**
   * Cirrux Drive, reached through the account's own stored sign-in (workplan
   * 0160 T5). Built by the caller that holds the ROW, because measuring the
   * face refreshes the sign-in and the successor is written back to the row
   * under its lock (ADR-0052): the API's Test passes one, a door with no
   * stored row has nothing to pass.
   */
  readonly cirruxDrive?: () => CirruxDriveReach;
  /** The deployment's Cirrux client, read from the environment unless a test says otherwise. */
  readonly env?: CirruxClientEnv;
}

/** What measuring Cirrux Drive asks of its API: who signed in, the pool, the top of the Drive. */
export type CirruxDriveReach = Pick<CirruxDriveApi, 'profile' | 'storage' | 'listFolder'>;

const NOT_ASKABLE_MAIL =
  'This connection carries no mail server address, so mail was not measured — ' +
  'mail is qualified on an imap or jmap connection.';
const NOT_ASKABLE_DAV =
  'This connection carries no DAV address, so this face was not measured — ' +
  'calendars, task lists, contacts and files are qualified on a DAV connection.';

/** The English noun for a unit, in the right number — the fallback wording;
 *  a screen words the unit itself from `count` and `unit`. */
function counted(count: number, unit: ProbeUnit): string {
  const noun = unit === 'addressBook' ? 'address book' : unit === 'taskList' ? 'task list' : unit;
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/**
 * An account of files, asked for the folders at its top alone. A pass walks the
 * tree below them a request per folder (`WebdavFileSource.listFolders`), and a
 * Test has a person waiting.
 */
export const topOf = (source: { listTopLevelFolders(): Promise<{ readonly folders: ReadonlyArray<unknown> }> }): Listable => ({
  listFolders: async () => (await source.listTopLevelFolders()).folders,
});

async function askListable(
  build: () => Listable,
  unit: ProbeUnit,
  /** The address is one the tester typed, so a refusal carries its parts (0136 T3). */
  typedHost = false,
): Promise<QualifiedDomain> {
  try {
    const folders = await build().listFolders();
    return {
      answer: 'yes',
      detail: `${counted(folders.length, unit)} visible.`,
      count: folders.length,
      unit,
    };
  } catch (err) {
    // A refusal is NOT a no: a 401 here may be an app-password scoped to
    // another protocol, and calling that "cannot carry calendars" would send
    // somebody hunting the wrong problem.
    const words = err instanceof Error ? err.message : String(err);
    return {
      answer: 'unknown',
      reason: 'refused',
      ...inBoth({
        en: `Not measured: the probe was refused: ${words}`,
        nl: `Niet gemeten: de controle werd geweigerd: ${words}`,
      }),
      ...(typedHost ? { said: whatHappened(err) } : {}),
      ...(typedHost && loginWasRefused(err) ? { refusedLogin: true as const } : {}),
    };
  }
}

/**
 * Does this account kind serve that face AT ALL?
 *
 * `providerAccountServes` is the product's own statement of what a NAMED
 * provider carries from one account row (0106 T3b) — the same answer the
 * domain ticks and the target matrix read, deployment declaration and all. A
 * protocol kind (caldav, carddav, webdav, nextcloud, imap) names no provider
 * and claims nothing about the server behind it, so it is never constrained
 * here: `true`, and the probe answers.
 */
function accountServes(kind: string, face: DiscoveryDomain): boolean {
  if (!isProviderAccountKind(kind)) return true;
  return providerAccountServes(kind, face);
}

/**
 * The answer for a face a named account has not got, in the shape
 * `qualifyDropbox` already gives the three faces a Dropbox has not got.
 *
 * A MEASURED `no` rather than an `unknown`, and that distinction is the whole
 * three-state rule (0106 T3a): `unknown` means nobody could look and never
 * constrains a tick; `no` means the answer is known. Here it IS known — the
 * product states what a Soverin account carries — so `no` is the honest state,
 * and it agrees with the domain step that refuses the same tick.
 */
function notAFaceOf(kind: string, face: DiscoveryDomain, word: string): QualifiedDomain {
  const carried = providerAccountDomains(kind);
  const list = (names: ReadonlyArray<string>, and: string, none: string): string =>
    names.length > 1 ? `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}` : (names[0] ?? none);
  return {
    answer: 'no',
    reason: 'structural',
    ...inBoth({
      en:
        `A ${providerDisplayName(kind)} account carries ${list(carried, 'and', 'other faces')}; ` +
        `${word} is not a face of this connection.`,
      nl:
        `Een account bij ${providerDisplayName(kind, 'nl')} heeft ` +
        `${list(carried.map((d) => FACE_NL[d]), 'en', 'andere gegevens')}, en geen ${FACE_NL[face]}.`,
    }),
  };
}

/** The data types as a Dutch sentence of this module says them. */
export const FACE_NL: Readonly<Record<DiscoveryDomain, string>> = {
  email: 'e-mail',
  calendar: "agenda's",
  contact: 'contacten',
  file: 'bestanden',
  task: 'taken',
};

/**
 * The same measured `no`, for the faces where the product knows WHY and the
 * why is worth a customer's time.
 *
 * `notAFaceOf` says a face is not one this account carries, which is true and
 * enough for most of them: a Soverin account has no file store because Soverin
 * sells no file store, and there is nothing further to explain.
 *
 * Apple's file face is the one where that sentence, while true, is unhelpful
 * and slightly misleading. The person HAS an iCloud Drive, very likely a large
 * one — macOS offers to sync a Mac's whole Desktop and Documents into it — so
 * "not a face of this connection" reads as if we had simply not bothered.
 * What is actually true is narrower and worth saying: Apple publishes no API
 * for it to anyone, CloudKit reaches an application's own container rather
 * than the person's files, and the only route to those bytes is the person's
 * own Data & Privacy export (workplan 0116, undecided).
 *
 * Returns `undefined` where the generic sentence is the right one, so this
 * stays a list of exceptions rather than a second vocabulary.
 */
function reasonedNo(kind: string, face: DiscoveryDomain): QualifiedDomain | undefined {
  // kDrive is real, and has WebDAV, at an address of its own per drive
  // (`https://<kDrive ID>.connect.kdrive.infomaniak.com`) that Infomaniak does
  // not offer on kSuite Free, kSuite Standard, my kSuite or my kSuite+
  // (https://www.infomaniak.com/fr/support/faq/2409, updated 12/11/2026, read
  // 2026-11-19). This account does not carry it yet (workplan 0161 T3), so the
  // file face is a measured no that says so, not "not a face of this
  // connection".
  if (kind === 'infomaniak' && face === 'file') {
    return {
      answer: 'no',
      reason: 'structural',
      ...inBoth({
        en:
          'kDrive is reached over WebDAV at an address of its own for each drive, which Infomaniak ' +
          'does not offer on kSuite Free, kSuite Standard, my kSuite or my kSuite+. This account does ' +
          'not write to kDrive yet, so files cannot go to it from here. Mail, calendars, contacts and ' +
          'tasks can.',
        nl:
          'kDrive heeft voor elke drive een eigen WebDAV-adres, en Infomaniak biedt dat niet bij ' +
          'kSuite Free, kSuite Standard, my kSuite en my kSuite+. Dit account schrijft nog niet naar ' +
          "kDrive, dus bestanden kunnen er van hieruit niet heen. E-mail, agenda's, contacten en taken " +
          'kunnen dat wel.',
      }),
    };
  }
  if (kind === 'apple' && face === 'file') {
    return {
      answer: 'no',
      reason: 'structural',
      ...inBoth({
        en:
          'Apple publishes no API for iCloud Drive — to anyone, not just to us — so these files ' +
          'cannot be read from the account the way mail, calendars, contacts and reminders can. ' +
          'The only route to them is your own Data & Privacy export at privacy.apple.com.',
        nl:
          'Apple biedt voor iCloud Drive niemand een API, dus ook ons niet. Daarom kunnen deze ' +
          "bestanden niet uit het account worden gelezen; e-mail, agenda's, contacten en herinneringen " +
          'kunnen dat wel. De enige weg is uw eigen export op privacy.apple.com.',
      }),
    };
  }
  return undefined;
}

/**
 * A PERSONAL SOVERIN MAILBOX'S FILE FACE (workplan 0175 §6): a reasoned no,
 * never a probe. Probing `caldav.soverin.net` as WebDAV is how *"Files ✓ 5
 * folders"* once reached a screen. Said only once the Test found a personal
 * mailbox; a mailbox whose kind is not known keeps `notAFaceOf`'s sentence,
 * because nothing says a Suite licence is what it lacks.
 */
const PERSONAL_SOVERIN_FILES: QualifiedDomain = {
  answer: 'no',
  reason: 'structural',
  ...inBoth({
    en: 'A personal Soverin mailbox has no file storage; a Soverin Suite licence adds it.',
    nl: 'Een persoonlijke Soverin-mailbox heeft geen bestandsopslag; een Soverin Suite-licentie voegt die toe.',
  }),
};

/**
 * WHY A STORED MAIL FACE WAS NOT MEASURED, naming each field the row lacks.
 *
 * `incomplete`, not `notAskable`: a Soverin, Cirrux or Infomaniak account HAS
 * a mailbox, and this row is a field or two short of reaching it. The
 * sentence names them, so it is one of the two a screen says aloud. A row
 * with its mail server and no mail login, which only a kind that signs in to
 * mail apart can be (workplan 0161 T1), names the login. The sentence for a
 * row with no mail server and nothing else missing is the one Soverin's and
 * Cirrux's guides quote, word for word.
 */
function mailNotMeasured(
  storesMailHost: boolean,
  missingLogin: ReadonlyArray<string>,
): QualifiedDomain {
  const login = missingLogin.join('/');
  if (!storesMailHost && missingLogin.length === 0) {
    return {
      answer: 'unknown',
      reason: 'incomplete',
      ...inBoth({
        en:
          'This account stores no mail server address, so mail was not measured — add the ' +
          'mail host (mailHost) to the connection to measure this face.',
        nl:
          'Bij dit account staat geen adres van een mailserver, dus is de e-mail niet gemeten. Vul de ' +
          'mailserver (mailHost) in bij het account om dat wel te doen.',
      }),
    };
  }
  if (!storesMailHost) {
    return {
      answer: 'unknown',
      reason: 'incomplete',
      ...inBoth({
        en:
          'This account stores no mail server address and no mail login, so mail was not measured — ' +
          `add the mail host (mailHost) and the mailbox's own login (${login}) to the connection to ` +
          'measure this face.',
        nl:
          'Bij dit account staan geen adres van een mailserver en geen inloggegevens voor e-mail, dus is ' +
          'de e-mail niet gemeten. Vul de mailserver (mailHost) en de eigen inloggegevens van de mailbox ' +
          `(${login}) in bij het account om dat wel te doen.`,
      }),
    };
  }
  return {
    answer: 'unknown',
    reason: 'incomplete',
    ...inBoth({
      en:
        `This account stores no mail login, so mail was not measured: ${login} ` +
        `${missingLogin.length > 1 ? 'are' : 'is'} missing. Add the mailbox address and the password ` +
        'made for that address to the connection to measure this face; an app password is refused ' +
        'for mail.',
      nl:
        `Bij dit account staan geen inloggegevens voor e-mail, dus is de e-mail niet gemeten: ${login} ` +
        `${missingLogin.length > 1 ? 'ontbreken' : 'ontbreekt'}. Vul bij het account het adres van de ` +
        'mailbox in en het wachtwoord dat voor dat adres is gemaakt; een app-wachtwoord wordt voor ' +
        'e-mail geweigerd.',
    }),
  };
}

/**
 * Qualify one account connection. `kind` is the connection.kind as stored;
 * config/creds are the SAME shapes the probe and the passes read, so the
 * qualification cannot describe a different account than the one that would
 * migrate.
 */
export async function qualifyAccount(
  kind: string,
  config: Record<string, unknown>,
  creds: Record<string, string>,
  deps: QualifyDeps = {},
): Promise<AccountQualification | undefined> {
  if (!isQualifiableKind(kind)) return undefined;

  if (kind === 'imap') {
    // An `imap` row has one login, and `mailLoginOf` answers it as stored.
    const login = mailLoginOf(kind, creds);
    const mail = await askListable(
      () =>
        deps.imapListable
          ? deps.imapListable(config, creds)
          : buildImapSourceFrom(
              {
                host: String(config.host ?? ''),
                port: Number(config.port ?? 993),
                tls: config.useSsl !== false,
                // The row's own opt-out for a self-signed certificate, as the
                // probe beside this measure and the pass read it: a server the
                // Test has just connected to is measured (2026-12-24).
                ...(typeof config.tlsVerify === 'boolean' ? { tlsVerify: config.tlsVerify } : {}),
                user: String(config.user ?? login.username),
              },
              { authType: 'LOGIN', password: login.password },
            ),
      'folder',
      true,
    );
    const notAskable: QualifiedDomain = {
      answer: 'unknown',
      reason: 'notAskable',
      detail: NOT_ASKABLE_DAV,
    };
    return {
      domains: { mail, calendar: notAskable, contact: notAskable, file: notAskable, task: notAskable },
    };
  }

  if (kind === 'jmap') {
    return qualifyJmap(config, creds);
  }

  // The DAV family (caldav/carddav/webdav/nextcloud/soverin): the faces asked
  // through the SAME resolution the writers use, so Soverin's per-protocol
  // app-password scoping (if any) shows up here as exactly the
  // unknown-with-a-401 it is.
  //
  // TWO RESOLUTIONS, NOT ONE, AND THE COMMENT ABOVE USED TO BE HALF FALSE
  // (owner, 2026-09-03: "It tells: Files has 5 folder. But, i dont recall
  // soverin already having Files (like nextcloud) enabled"). Calendar and
  // contacts live at the DAV base; FILES do not, and the run path has never
  // thought they did — `buildDepsFromMapping` resolves the file domain through
  // `fileEndpointFromCreds`, which appends Nextcloud's own `files/{username}/`
  // convention and honours the `fileBaseUrl` escape hatch. The qualification
  // handed `WebdavFileSource` the bare base instead, so it PROPFINDed the DAV
  // ROOT and counted what a DAV root holds — the account's principal, calendar
  // and address-book collections — as file folders. Five of them, on an
  // account with no file store at all. Same shape as the `[Gmail]` container
  // counted as a mail folder: a service collection read as content.
  // ONE ENDPOINT PER FACE, NOT ONE FOR ALL OF THEM (workplan 0115 T6).
  //
  // Every DAV provider before Apple put calendars and address books under one
  // root, so a single resolution served both and nothing said otherwise. Apple
  // does not: `caldav.icloud.com` carries calendars and reminders,
  // `contacts.icloud.com` carries contacts. Measured through one endpoint, the
  // contact face asks the CALENDAR service for address books, is refused, and
  // — correctly, under the three-state rule — records `unknown`. The card then
  // shows Contacts `?` on an account that carries them perfectly well, and per
  // 0106 T3a an unknown never constrains, so the wizard offers the tick anyway
  // and the migration finds out later.
  //
  // The #597 family again, and the same shape as everything workplan 0113 hit:
  // a two-way assumption meeting a third provider. Nothing changes for the
  // kinds that do share a root — `davUrl` returns the stored `url` when the
  // config has one, so per-face resolution gives them the same answer three
  // times — and the only rows that differ are the ones whose faces genuinely
  // live apart.
  const endpointFor = (face: DiscoveryDomain) =>
    davEndpointFromCreds('target', config, creds, kind, face);
  const calendarEndpoint = endpointFor('calendar');
  const contactEndpoint = endpointFor('contact');
  // Reminders are VTODO in the CALENDAR account, so the task face rides the
  // calendar endpoint by name rather than by luck — `publishedDavUrl` maps
  // `task` onto `calendar` for exactly this reason (0115 T4).
  const taskEndpoint = endpointFor('task');
  // LAZY, because a kind with no file face must not need a file ADDRESS to be
  // qualified at all. Resolved eagerly, this threw for `apple` — which has no
  // file face by design, and therefore no published file root — and took the
  // whole qualification down with it, so an Apple connection got no record and
  // every one of its four real faces read `?`. The face that is not asked must
  // cost nothing to not ask; `davFace` already takes a thunk for exactly this.
  const fileEndpoint = () => fileEndpointFromCreds('target', config, creds, kind);
  // The soverin ACCOUNT kind may also NAME its mail server (0106 T4b:
  // `mailHost`, typed by the person, never guessed) — when it does, the
  // mail face is measured with the same credential the DAV faces use; when
  // it does not, the unmeasured sentence carries the remedy.
  // THE MAIL HOST, TYPED OR PUBLISHED (0106 T4b, widened by 0115 T6).
  //
  // Soverin's is typed, because its mail server is a fact about one customer's
  // account and this product never guesses one. Apple's is not a customer
  // choice at all — every iCloud account is at `imap.mail.me.com` — so asking
  // somebody to type it would be asking them to prove they know something we
  // already know.
  //
  // DELIBERATELY NOT `accountMailEndpoint`, which is the rule the PASSES use,
  // and the difference is the point. That rule ends `?? stored.host`, which is
  // right for a mapping config (a top-level `host` on an imap mapping IS the
  // mail server) and wrong here: a `soverin` CONNECTION stores
  // `host: caldav.soverin.net`, so borrowing that fallback would point an IMAP
  // probe at a calendar server, collect its refusal, and render `unknown` with
  // a connection error — replacing a sentence that tells the person exactly
  // what to add. That is #133's mistake in a new place: reading whatever an
  // endpoint happens to expose instead of measuring the face at its own
  // address. A qualification that cannot ask must say so, not ask the wrong
  // server. It also must not throw: the pass rule refuses when it finds no
  // host, because it is about to connect; here "nobody could ask" is a legal
  // answer and the whole reason the third state exists.
  const publishedMail = publishedEndpoint(kind, 'email');
  const typedMailHost = typeof config.mailHost === 'string' ? config.mailHost.trim() : '';
  const mailHost = accountServes(kind, 'email')
    ? typedMailHost || publishedMail?.host || ''
    : '';
  const mailPort = Number(config.mailPort ?? publishedMail?.port ?? 993);
  // WHO SIGNS IN TO MAIL (workplan 0161 T1): the kind's mail login, which for
  // a kind that signs in to mail apart is its mailbox's own, never the sync
  // login the DAV faces below use. Such a kind with no mail login stored is
  // not measured at all, rather than measured with the sync login, which its
  // mail server refuses: a refusal would read as a wrong password, and the
  // truth is a login nobody typed.
  const mailLogin = mailLoginOf(kind, creds);
  const missingLogin = missingMailLogin(kind, creds);
  const mailUser = signsInToMailApart(kind) ? mailLogin.username : String(config.user ?? mailLogin.username);
  // A FACE THIS ACCOUNT KIND HAS NOT GOT IS NOT MEASURED, IT IS ANSWERED.
  // `providerAccountDomains` is the product's own statement of what a NAMED
  // provider carries from one account row — soverin: email, calendar,
  // contact. Asking outside that list cannot produce a true answer, only a
  // reading of whatever the endpoint happens to expose, which is the second
  // half of how "Files ✓ 5 folders" reached a screen. So the face says so
  // instead, in the shape `qualifyDropbox` already uses for the three faces a
  // Dropbox has not got: a MEASURED no — honest, because the product knows,
  // and constraining correctly, because the domain step refuses that tick too.
  // A protocol kind (caldav, carddav, webdav, nextcloud) is not a named
  // account, claims nothing about the server behind it, and is measured
  // exactly as before.
  // WHOSE ADDRESS (0136 T3): the row's own, typed by somebody, or a
  // provider's published root. Only a typed one's refusal carries its parts.
  const typedDav = davUrlIsTyped(config);
  const davFace = (
    face: DiscoveryDomain,
    word: string,
    build: () => Listable,
    unit: ProbeUnit,
  ): Promise<QualifiedDomain> =>
    accountServes(kind, face)
      ? askListable(build, unit, typedDav)
      : Promise.resolve(reasonedNo(kind, face) ?? notAFaceOf(kind, face, word));
  // WHICH KIND OF SOVERIN MAILBOX (workplan 0175 §5.2): B, the principal at
  // the DAV root the faces below are measured at, asked beside them. The
  // collections it holds are the calendar and contact faces' own counts, so
  // the kind is decided on the same answers the card shows.
  const principalAsked =
    kind === 'soverin'
      ? askPrincipal(calendarEndpoint.url, calendarEndpoint.username, calendarEndpoint.password)
      : undefined;
  const [calendar, task, contact, measuredFile, mailMeasured] = await Promise.all([
    davFace(
      'calendar',
      'a calendar',
      () =>
        new CalDAVSource({
          url: calendarEndpoint.url,
          username: calendarEndpoint.username,
          password: calendarEndpoint.password,
        }),
      'calendar',
    ),
    // THE SAME ENDPOINT, A DIFFERENT COMPONENT (workplan 0113 T5). A task list
    // is a calendar collection that declares VTODO in its
    // `supported-calendar-component-set` — there is no second protocol and no
    // second address to resolve, which is why this rides `endpoint` rather
    // than getting a `taskEndpointFromCreds` of its own. What separates the
    // two faces is the component the source asks for: with `VTODO` the same
    // class lists only the collections that carry tasks, so this count is the
    // person's to-do lists and the calendar count above is their calendars,
    // and a MIXED collection is honestly counted in both.
    davFace(
      'task',
      'a task list',
      () =>
        new CalDAVSource({
          url: taskEndpoint.url,
          username: taskEndpoint.username,
          password: taskEndpoint.password,
          component: 'VTODO',
        }),
      'taskList',
    ),
    davFace(
      'contact',
      'an address book',
      () =>
        new CarddavSource({
          url: contactEndpoint.url,
          username: contactEndpoint.username,
          password: contactEndpoint.password,
        }),
      'addressBook',
    ),
    // A Cirrux account's files are its Drive, behind a person's sign-in
    // stored beside the app password (workplan 0160 T5), not a DAV face.
    kind === 'cirrux'
      ? qualifyCirruxDrive(creds, deps)
      : davFace(
          'file',
          'a file store',
          () =>
            (() => {
              const e = fileEndpoint();
              return topOf(new WebdavFileSource({ url: e.url, username: e.username, password: e.password }));
            })(),
          'folder',
        ),
    mailHost && missingLogin.length === 0
      ? askListable(
          () =>
            deps.imapListable
              ? deps.imapListable({ host: mailHost, port: mailPort }, { username: mailUser, password: mailLogin.password })
              : buildImapSourceFrom(
                  {
                    host: mailHost,
                    port: mailPort,
                    tls: config.useSsl !== false,
                    user: mailUser,
                  },
                  { authType: 'LOGIN', password: mailLogin.password },
                ),
          'folder',
          typedMailHost !== '',
        )
      : Promise.resolve(undefined),
  ]);
  const soverin = principalAsked
    ? soverinKindFrom(calendarEndpoint.url, await principalAsked, calendar, contact)
    : undefined;
  const file = soverin?.kind === 'personal' && measuredFile.answer === 'no' ? PERSONAL_SOVERIN_FILES : measuredFile;
  // The scheduling verdict rides the calendar face it belongs to (0105 T0) —
  // measured only when that face answered, because a verdict about a
  // calendar nobody reached would be a sentence about nothing.
  const scheduling =
    calendar.answer === 'yes'
      ? await measureTargetScheduling(
          calendarEndpoint.url,
          calendarEndpoint.username,
          calendarEndpoint.password,
          undefined,
          kind,
        )
      : undefined;
  const mail: QualifiedDomain =
    mailMeasured ??
    (storesItsMailServer(kind)
      ? mailNotMeasured(mailHost !== '', missingLogin)
      : { answer: 'unknown', reason: 'notAskable', detail: NOT_ASKABLE_MAIL });
  return {
    domains: {
      mail,
      calendar,
      contact,
      file,
      task,
    },
    ...(scheduling ? { scheduling } : {}),
    ...(soverin ? { soverin } : {}),
  };
}

/**
 * §5.2's rule on the Test's own answers: B's principal, and the calendars and
 * address books the calendar and contact faces counted. A face that did not
 * answer gives its words as the listing's.
 */
function soverinKindFrom(
  davRoot: string,
  b: Awaited<ReturnType<typeof askPrincipal>>,
  calendar: QualifiedDomain,
  contact: QualifiedDomain,
): SoverinRecord {
  const measuredAt = new Date().toISOString();
  const unanswered = [calendar, contact].find((face) => face.answer !== 'yes');
  return unanswered
    ? decideSoverinKind({
        davRoot,
        b,
        listing: unanswered.detail,
        ...(unanswered.detailNl !== undefined ? { listingNl: unanswered.detailNl } : {}),
        measuredAt,
      })
    : decideSoverinKind({ davRoot, b, collections: (calendar.count ?? 0) + (contact.count ?? 0), measuredAt });
}

/**
 * CIRRUX DRIVE, THE FACE A SIGN-IN ADDS (workplan 0160 T5; ADR-0052).
 *
 * Three answers, by what is true of the deployment and the account, in that
 * order:
 *
 * - **No Cirrux client on this deployment**: a measured `no`, `structural`,
 *   saying so. Cirrux registers each client by hand; until it has, nothing
 *   can sign a person in, and no screen offers the button.
 * - **No Drive grant on the account**: a measured `no`, `notGranted`. The
 *   face exists and the account has not been given it; the Accounts page's
 *   *Connect Cirrux Drive* is what gives it.
 * - **A grant stored**: MEASURED, through the account's own sign-in: who
 *   signed in and in which workspace, what is at the top of the Drive, and
 *   the storage pool. That refreshes the sign-in, and the successor is
 *   written back to the row under its lock, which is why the caller holding
 *   the row builds the reach. A refusal is not a no: `unknown`, with
 *   Cirrux's words.
 */
export async function qualifyCirruxDrive(
  creds: Record<string, string>,
  deps: QualifyDeps = {},
): Promise<QualifiedDomain> {
  if (!cirruxDeploymentClient(deps.env ?? process.env)) {
    return {
      answer: 'no',
      reason: 'structural',
      ...inBoth({
        en:
          'This service has no Cirrux client on this deployment yet, so nobody can sign in to Cirrux ' +
          'Drive from it, and files cannot be written there. Cirrux registers each client by hand. ' +
          'Mail, calendars, contacts and tasks can go to this account.',
        nl:
          'Deze dienst staat hier nog niet als app bij Cirrux geregistreerd, dus niemand kan zich van ' +
          'hieruit aanmelden bij Cirrux Drive en er kunnen geen bestanden heen. Cirrux registreert elke ' +
          "app met de hand. E-mail, agenda's, contacten en taken kunnen wel naar dit account.",
      }),
    };
  }
  if (!hasCirruxDriveGrant(creds)) {
    return {
      answer: 'no',
      reason: 'notGranted',
      ...inBoth({
        en:
          'Cirrux Drive is not connected on this account. Press Connect Cirrux Drive on the Accounts ' +
          'page and sign in to Cirrux, and files can go to its Drive.',
        nl:
          'Cirrux Drive is niet verbonden met dit account. Druk op de pagina Accounts op Cirrux Drive ' +
          'verbinden en meld u aan bij Cirrux. Daarna kunnen er bestanden naartoe.',
      }),
    };
  }
  if (!deps.cirruxDrive) {
    return {
      answer: 'unknown',
      reason: 'notAskable',
      detail: 'Cirrux Drive is connected on this account; it was not measured here.',
    };
  }
  try {
    const drive = deps.cirruxDrive();
    const [profile, top] = await Promise.all([drive.profile(), drive.listFolder(null)]);
    const who = profile.user?.username ? ` as ${profile.user.username}` : '';
    const where = profile.workspace?.name ? `, in the workspace ${profile.workspace.name}` : '';
    const count = top.folders.length + top.files.length;
    let face: QualifiedDomain = {
      answer: 'yes',
      detail: `Cirrux Drive connected${who}${where}: ${count} item${count === 1 ? '' : 's'} at the top level.`,
      count: top.folders.length,
      unit: 'folder',
    };
    try {
      const pool = await drive.storage();
      face = { ...face, ...(typeof pool.used_bytes === 'number' ? { volume: { bytes: pool.used_bytes } } : {}) };
    } catch (err) {
      // Never a body, which the Test prints as it is (workplan 0006 §AD).
      face = { ...face, volume: { failed: `storage: ${withoutABody(err instanceof Error ? err.message : String(err))}` } };
    }
    return face;
  } catch (err) {
    const words = err instanceof Error ? err.message : String(err);
    return {
      answer: 'unknown',
      reason: 'refused',
      ...inBoth({
        en: `Not measured: Cirrux Drive refused: ${words}`,
        nl: `Niet gemeten: Cirrux Drive weigerde: ${words}`,
      }),
    };
  }
}

/**
 * JMAP is the one face where an honest NO exists without this product's
 * matrix: RFC 8620's session document ENUMERATES capabilities, so an
 * answered session with `urn:ietf:params:jmap:mail` absent is a measured
 * absence, not a guess.
 */
async function qualifyJmap(
  config: Record<string, unknown>,
  creds: Record<string, string>,
): Promise<AccountQualification> {
  const baseUrl = String(config.baseUrl ?? '');
  const sessionUrl = `${baseUrl}/.well-known/jmap`;
  // The base URL is one the tester typed, so a failure that is the server's
  // carries its parts (0136 T3). A status alone is ours to say, and says it.
  const unknownAll = (why: Bilingual, said?: WhatHappened): AccountQualification => {
    const face: QualifiedDomain = { answer: 'unknown', reason: 'refused', ...inBoth(why), ...(said ? { said } : {}) };
    return { domains: { mail: face, calendar: face, contact: face, file: face, task: face } };
  };
  let capabilities: Record<string, unknown>;
  try {
    const response = await tenantFetch(sessionUrl, {
      headers: {
        Authorization: `Basic ${Buffer.from(`${creds.username}:${creds.password}`).toString('base64')}`,
        Accept: 'application/json',
      },
    });
    // In a tester's words (the owner, 2026-10-16): it said *"Unmeasured — the
    // session document answered 401."*, a JMAP term for what is, at 401, their
    // own user name and password turned down.
    if (!response.ok) {
      return unknownAll(
        response.status === 401
          ? {
              en: 'Not measured: the server did not accept this user name and password (it answered 401).',
              nl: 'Niet gemeten: de server accepteerde deze gebruikersnaam en dit wachtwoord niet (antwoord: 401).',
            }
          : {
              en:
                `Not measured: the server answered ${response.status} when Ownpace asked what it ` +
                'offers. Check the server address.',
              nl:
                `Niet gemeten: de server antwoordde ${response.status} op de vraag wat hij aanbiedt. ` +
                'Controleer het serveradres.',
            },
      );
    }
    const session = (await response.json()) as { capabilities?: Record<string, unknown> };
    capabilities = session.capabilities ?? {};
  } catch (err) {
    // The error's own words after ours: the appliance's owner reads them, and
    // on managed `probeAnswers` says this from its parts and logs the rest.
    const words = err instanceof Error ? err.message : String(err);
    return unknownAll(
      {
        en: `Not measured: the server's answer could not be read: ${words}`,
        nl: `Niet gemeten: het antwoord van de server kon niet worden gelezen: ${words}`,
      },
      whatHappened(err),
    );
  }
  const has = (urn: string): boolean => urn in capabilities;
  // In a tester's words (the owner, 2026-10-14): what the server said, not
  // the capability's URN, which stays the test of it.
  const fromCapability = (urn: string, noun: string, nounNl: string): QualifiedDomain =>
    has(urn)
      ? { answer: 'yes', detail: `The server says it offers ${noun}.` }
      : {
          answer: 'no',
          reason: 'structural',
          ...inBoth({
            en: `The server answered, and says it does not offer ${noun}.`,
            nl: `De server antwoordde, en zegt dat hij geen ${nounNl} aanbiedt.`,
          }),
        };
  return {
    domains: {
      mail: fromCapability('urn:ietf:params:jmap:mail', 'mail', FACE_NL.email),
      contact: fromCapability('urn:ietf:params:jmap:contacts', 'contacts', FACE_NL.contact),
      // A fact about US, stated as ours: calendars are deliberately not
      // carried over JMAP by this product (workplan 0031 T1, parked) — a
      // caldav connection is the calendar door.
      calendar: {
        answer: 'no',
        reason: 'structural',
        ...inBoth({
          en:
            'Ownpace does not copy calendars over this kind of connection. For calendars, connect ' +
            'the same server again as a calendar account (CalDAV).',
          nl:
            "Via dit soort verbinding kopieert Ownpace geen agenda's. Verbind dezelfde server daarvoor " +
            'nog een keer, als agenda-account (CalDAV).',
        }),
      },
      // Tasks follow calendars, and for the same reason rather than a new one:
      // this product's task face is CalDAV `VTODO` (workplan 0113), so there
      // is nothing to ask a JMAP session for. Stated as ours, like the line
      // above — a fact about what we carry, not a claim about this server.
      task: {
        answer: 'no',
        reason: 'structural',
        ...inBoth({
          en:
            'Ownpace does not copy tasks over this kind of connection: tasks go with calendars. ' +
            'Connect the same server again as a calendar account (CalDAV).',
          nl:
            "Via dit soort verbinding kopieert Ownpace geen taken: taken gaan mee met agenda's. Verbind " +
            'dezelfde server daarvoor nog een keer, als agenda-account (CalDAV).',
        }),
      },
      // No standard capability marks file storage; the product's JMAP file
      // writer exists, but whether THIS server carries it is unmeasured.
      file: {
        answer: 'unknown',
        reason: 'notAskable',
        detail: 'Not measured: this kind of server does not say whether it stores files.',
      },
    },
  };
}

/** Bytes for an English report line: the nearest unit, one decimal past KB. */
export function bytesText(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let n = bytes;
  let u = 0;
  while (n >= 1024 && u < units.length - 1) {
    n /= 1024;
    u += 1;
  }
  return `${n.toFixed(u === 0 ? 0 : 1)} ${units[u]}`;
}

/** The English sentence for a measured volume — the report's, not the screen's. */
export function volumeSentence(
  domain: QualificationKey,
  volume: MeasuredVolume,
): string {
  if (volume.failed) return `not measured — ${volume.failed}`;
  const parts: string[] = [];
  if (volume.items !== undefined) {
    const noun =
      domain === 'mail' ? 'message' : domain === 'contact' ? 'card' : domain === 'task' ? 'task' : 'item';
    parts.push(`${volume.items} ${noun}${volume.items === 1 ? '' : 's'}`);
  }
  if (volume.bytes !== undefined) {
    parts.push(`${volume.estimated ? '≈ ' : ''}${bytesText(volume.bytes)}`);
  }
  if (volume.nativeFilesExcluded) parts.push('Docs, Sheets and Slides not counted');
  return parts.join(', ');
}

/**
 * The qualification as §14.2 report lines: mark + evidence per domain, the
 * scheduling sentence riding along. English-only, like the report it lands
 * in; shared here so both editions render the identical lines.
 */
export function qualificationReportLines(qualification: AccountQualification): readonly string[] {
  const mark = (answer: DomainAnswer): string =>
    answer === 'yes' ? '✓' : answer === 'no' ? '✗' : '?';
  // Labelled and ORDERED from the one list (0113 T5), so the report reads the
  // faces in the same sequence as the qualification line on screen — a total
  // record, so a sixth domain is a compile error here rather than a face
  // missing from a report nobody re-reads.
  const label: Readonly<Record<QualificationKey, string>> = {
    mail: 'Email',
    calendar: 'Calendar',
    contact: 'Contacts',
    file: 'Files',
    task: 'Tasks',
  };
  const lines = QUALIFICATION_KEYS.map((domain) => {
    const d = qualification.domains[domain];
    const measured = d.volume ? ` Measured: ${volumeSentence(domain, d.volume)}.` : '';
    return `${label[domain]} ${mark(d.answer)}: ${d.detail}${measured}`;
  });
  if (qualification.scheduling) lines.push(qualification.scheduling.sentence);
  return lines;
}

// ======================= The grant-qualified half (T1a) =======================

/** Google's token endpoint — a parameter so tests exchange against a stub. */
export const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';

export const GOOGLE_GRANT_KINDS = [
  'gmail',
  'google_calendar',
  'google_contacts',
  'google_drive',
  // The ACCOUNT kind (workplan 0106 T3b). It qualifies exactly like the four
  // above and by the same mechanism — the stored refresh token is exchanged
  // and the token response's `scope` field enumerates the grant — which is
  // what makes an account row honest about carrying several faces: each face
  // is a MEASURED yes or a measured no, never an inference from the kind.
  //
  // It matters most here. A single-purpose row's grant is one scope and the
  // answer is nearly rhetorical; an account row's grant is the place where
  // "you ticked two and Google gave one" becomes visible at all.
  'google',
] as const;

export function isGoogleGrantKind(kind: string): boolean {
  return (GOOGLE_GRANT_KINDS as ReadonlyArray<string>).includes(kind);
}

/** The five faces an account can carry here. */
export type GoogleGrantDomain = 'mail' | 'calendar' | 'contact' | 'file' | 'task';

/**
 * The product's own scope needs, domain by domain — one table read in BOTH
 * directions (workplan 0106 T1a reads a grant; T1b asks for one).
 *
 * The two fields are not decoration, they are the least-privilege invariant
 * made structural. The owner's ask was *"grant access to what they want and
 * not more/all"*, and the failure mode is not a wrong scope — it is a
 * BROADER one arriving quietly, because a broader scope makes every feature
 * work and nothing goes red.
 *
 *  - `asked` is the ONLY scope a consent request may name for this domain.
 *    It is the scope the factory actually mints tokens with (GMAIL_SCOPE,
 *    GOOGLE_CALDAV_SCOPE, GOOGLE_CARDDAV_SCOPE, DRIVE_READONLY_SCOPE,
 *    GOOGLE_TASKS_SCOPE — the last read from its factory, so the two cannot
 *    drift).
 *  - `alsoAccepted` is broader scopes that SATISFY the domain when a person
 *    already granted them elsewhere. Read-only, never asked for.
 *
 * Kept apart rather than as one ordered list where the ask is element zero:
 * an ordered list makes the invariant positional, so a reorder — or an
 * innocent-looking "add the broader scope, it covers more" — silently widens
 * every consent screen the product shows. Here, widening the ask means
 * editing a field named `asked`, in a diff somebody reads.
 *
 * Over-RECEIVING is a different thing and is fine: if Google enumerates the
 * broader Drive scope because the person granted it long ago, the domain is
 * satisfied and reported. Over-ASKING is what least privilege forbids.
 */
const GOOGLE_DOMAIN_SCOPES: Record<
  GoogleGrantDomain,
  { readonly asked: string; readonly alsoAccepted: ReadonlyArray<string> }
> = {
  mail: { asked: 'https://mail.google.com/', alsoAccepted: [] },
  calendar: { asked: 'https://www.googleapis.com/auth/calendar', alsoAccepted: [] },
  contact: { asked: 'https://www.googleapis.com/auth/carddav', alsoAccepted: [] },
  file: {
    asked: 'https://www.googleapis.com/auth/drive.readonly',
    alsoAccepted: ['https://www.googleapis.com/auth/drive'],
  },
  // Workplan 0126 T2. Read-only is all a migration needs; the read-write
  // scope satisfies it when a person already granted that elsewhere.
  task: {
    asked: GOOGLE_TASKS_SCOPE,
    alsoAccepted: ['https://www.googleapis.com/auth/tasks'],
  },
};

/**
 * The one scope each domain may ASK for, exposed so the invariant can be
 * asserted against the table rather than only against this module's output —
 * a widened ask is then red at the table, before a consent screen is built
 * from it. Read-only: the ask is decided in `GOOGLE_DOMAIN_SCOPES` above.
 */
export const GOOGLE_SCOPES_ASKED_BY_DOMAIN: Readonly<Record<GoogleGrantDomain, string>> =
  Object.freeze({
    mail: GOOGLE_DOMAIN_SCOPES.mail.asked,
    calendar: GOOGLE_DOMAIN_SCOPES.calendar.asked,
    contact: GOOGLE_DOMAIN_SCOPES.contact.asked,
    file: GOOGLE_DOMAIN_SCOPES.file.asked,
    task: GOOGLE_DOMAIN_SCOPES.task.asked,
  });

/**
 * The scopes Google itself holds to READING (workplan 0144 T3), written out
 * rather than derived from the table above: whether a scope can write is
 * Google's fact about the scope, not this product's choice about a domain, so
 * it keeps an opinion of its own.
 *
 * Read through `heldToReadingByGoogle` in the API, twice: by the grant page's
 * decision (`grantLinkAsk`), which says "read-only" only when every data scope
 * a link ASKS is on this list, and by the link's ending
 * (`recordedPermission`), which says it only when every data scope Google
 * RECORDED is, since `include_granted_scopes` can hand back more. Mail's
 * `https://mail.google.com/`, `auth/calendar` and `auth/carddav` are not: Google
 * describes each as allowing changes and deletion, and there Ownpace's
 * guarantee is the software's, not the permission's.
 *
 * `calendar.readonly` joins when the calendar asks for it (the owner test
 * runbook's question zero), together with `GOOGLE_READ_ONLY_AT_GOOGLE` in
 * shared, which the wizard reads; `domains-to-scopes.unit.test.ts` fails while
 * the two disagree.
 */
export const GOOGLE_SCOPES_READ_ONLY_AT_GOOGLE: ReadonlyArray<string> = Object.freeze([
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/tasks.readonly',
]);

/** Every scope that satisfies a domain: the one we ask for, then the broader
 *  ones we accept if they happen to be there. Ask-first, so the message that
 *  names `[0]` names the scope a person can actually go and grant. */
function scopesSatisfying(domain: GoogleGrantDomain): ReadonlyArray<string> {
  const { asked, alsoAccepted } = GOOGLE_DOMAIN_SCOPES[domain];
  return [asked, ...alsoAccepted];
}

/**
 * Whether a granted set satisfies ONE asked scope: the scope itself, or a
 * broader one the table accepts for the same domain. For a consent's answer,
 * where the question arrives as the scope string that was asked for; read off
 * the one table, so a sixth broader scope is a line there and not a second
 * list somewhere else.
 */
export function grantSatisfiesAskedScope(asked: string, granted: ReadonlyArray<string>): boolean {
  const entry = Object.values(GOOGLE_DOMAIN_SCOPES).find((e) => e.asked === asked);
  const satisfying = entry ? [entry.asked, ...entry.alsoAccepted] : [asked];
  return satisfying.some((scope) => granted.includes(scope));
}

/**
 * The scopes a consent screen may ask for, given exactly the domains ticked
 * (workplan 0106 T1b). The stepout URL is built from this and nothing else.
 *
 * Deduplicated and in a stable order so the same tick set always produces the
 * same consent screen — a scope string that varies run to run is one a person
 * cannot recognise as the same request they approved yesterday.
 *
 * An empty tick set returns an empty array rather than a default. There is no
 * sensible scope for "no domains", and a fallback here would be a way to ask
 * for something nobody ticked — which is the one thing this function exists
 * to prevent. Callers refuse; they do not substitute.
 */
export function domainsToScopes(
  domains: Iterable<GoogleGrantDomain>,
): ReadonlyArray<string> {
  const order: ReadonlyArray<GoogleGrantDomain> = ['mail', 'calendar', 'contact', 'file', 'task'];
  const ticked = new Set(domains);
  return order.filter((d) => ticked.has(d)).map((d) => GOOGLE_DOMAIN_SCOPES[d].asked);
}

/*
 * `GOOGLE_NO_TASKS` stood here until 2026-09-23: a structural no for the task
 * face, because Google's CalDAV carries no VTODO and the Tasks API was not
 * driven (0113 T6). Workplan 0126 T2 drives it, so the task face is measured
 * like the other four, and in `allUnknown` it is unmeasured like them.
 */

const DWD_UNMEASURED: Bilingual = {
  en:
    "Not measured: a service-account key's scopes live in the Workspace admin " +
    'console domain-wide delegation grant, which no token response enumerates.',
  nl:
    'Niet gemeten: wat een serviceaccount-sleutel mag lezen, staat bij de domeinbrede delegatie in ' +
    'de Admin-console van Workspace, en Google noemt het niet in zijn antwoord.',
};

function allUnknown(why: Bilingual, plain?: PlainFailure): AccountQualification {
  const domain: QualifiedDomain = {
    answer: 'unknown',
    reason: isTemporaryFailure(plain) ? 'temporary' : 'refused',
    ...inBoth(why),
    ...(plain ? { plain } : {}),
  };
  return {
    domains: { mail: domain, calendar: domain, contact: domain, file: domain, task: domain },
  };
}

/**
 * Read what a stored Google grant ACTUALLY CARRIES (0106 T1a) — no new flow
 * needed: exchanging the refresh token yields a token response whose `scope`
 * field enumerates the grant, so the qualification is read, never assumed
 * from the wizard kind the credential happened to be typed under.
 *
 * An answered exchange is the OAuth twin of JMAP's session document: a scope
 * absent from an enumeration that arrived is a MEASURED no — and the remedy
 * rides the sentence, because in the grant-qualified world asking is
 * granting: adding the domain means re-consenting with its scope (the
 * stepout's job, 0089 + T1b). A refused exchange enumerates nothing: every
 * domain stays unknown, carrying Google's own words — the same words the
 * headline probe fails with, so the two never disagree.
 */
/**
 * The seam through which a carried face is REACHED (2026-09-02).
 *
 * The owner's first Google account connection tested "5 calendars visible"
 * and said nothing about the three other faces it had just been granted —
 * the grant half read the scopes and stopped there, so a face whose API was
 * switched off in the client's project passed Test and would have failed at
 * the first migration. Now each face the grant carries is asked the one
 * question every source answers, with the builder a pass would use.
 *
 * `user` is the account address every builder starts from (the Gmail user,
 * the DAV principal, the Drive subject); `config` is the row's own blob, so
 * a Drive row's chosen root is honoured and an account row lands on My Drive
 * as a pass would. `listable` is the test seam: the default builds the real
 * sources.
 */
export interface GoogleReach {
  readonly user: string;
  readonly config?: Record<string, unknown>;
  readonly listable?: (
    domain: GoogleGrantDomain,
    user: string,
    creds: GoogleCredentialsAsFound,
    config: Record<string, unknown>,
  ) => Listable;
}

export interface QualifyGoogleGrantOptions {
  /** Google's token endpoint — a parameter so tests exchange against a stub. */
  readonly tokenEndpoint?: string;
  /** Absent: the grant is read and not reached (an older caller's contract). */
  readonly reach?: GoogleReach;
}

/**
 * The measures a face may offer beyond listing, asked for by shape rather
 * than by class: the reach holds whatever the builder returned, and the test
 * seam returns plain objects. A source without the method is simply not
 * measured — the yes stands on the listing, and no volume is claimed.
 */
interface MailMeasurable {
  measureMailbox(): Promise<{ messages: number; bytes: number; estimated: boolean }>;
}
interface UsageMeasurable {
  storageUsage(): Promise<{ bytes: number; nativeFilesExcluded?: boolean }>;
}
interface CardListable {
  listSince(folder: unknown): Promise<{
    items: ReadonlyArray<unknown>;
    /** Cards the listing found and could not read. See `ports.ts`. */
    unreadable?: number;
  }>;
}
const offers = <T>(source: unknown, method: keyof T & string): source is T =>
  typeof source === 'object' && source !== null && typeof (source as Record<string, unknown>)[method] === 'function';

/**
 * How much the face holds, in the cheapest honest way each face allows.
 * Bounded by construction: mail samples sizes (see `measureMailbox`), Drive
 * is one `about` request, contacts are one listing per address book —
 * the same listing a pass makes, metadata only. Calendar offers no cheap
 * measure and claims none.
 */
async function measureGoogleFace(
  domain: GoogleGrantDomain,
  source: unknown,
  listed: ReadonlyArray<unknown>,
): Promise<MeasuredVolume | undefined> {
  switch (domain) {
    case 'mail': {
      if (!offers<MailMeasurable>(source, 'measureMailbox')) return undefined;
      const m = await source.measureMailbox();
      return { items: m.messages, bytes: m.bytes, estimated: m.estimated };
    }
    case 'contact': {
      if (!offers<CardListable>(source, 'listSince')) return undefined;
      let items = 0;
      // COUNTED BESIDE THE CARDS THAT READ. A listing that drops a card it
      // cannot map would otherwise make an unreadable address book and an
      // empty one the same number.
      let unreadable = 0;
      for (const folder of listed) {
        const listing = await source.listSince(folder);
        items += listing.items.length;
        unreadable += listing.unreadable ?? 0;
      }
      return { items, ...(unreadable > 0 ? { unreadable } : {}) };
    }
    case 'file': {
      if (!offers<UsageMeasurable>(source, 'storageUsage')) return undefined;
      const usage = await source.storageUsage();
      return { bytes: usage.bytes, ...(usage.nativeFilesExcluded ? { nativeFilesExcluded: true } : {}) };
    }
    case 'task': {
      // One listing per task list, the same one a pass makes: the tasks a
      // pass would carry, completed ones included (0126 D1). A deleted task
      // is a removal, not an item, and is not counted.
      if (!offers<CardListable>(source, 'listSince')) return undefined;
      let items = 0;
      for (const folder of listed) items += (await source.listSince(folder)).items.length;
      return { items };
    }
    case 'calendar':
      return undefined;
  }
}

/** What each face counts, in the unit a screen words. */
export const GOOGLE_FACE_UNIT: Readonly<Record<GoogleGrantDomain, ProbeUnit>> = {
  mail: 'folder',
  calendar: 'calendar',
  contact: 'addressBook',
  file: 'folder',
  task: 'taskList',
};

/** Build one face's source the way a pass builds it — the probe's seam too. */
export function googleFaceListable(
  domain: GoogleGrantDomain,
  user: string,
  creds: GoogleCredentialsAsFound,
  config: Record<string, unknown>,
): Listable {
  switch (domain) {
    case 'mail':
      return buildGmailSourceFrom(user, creds, STORED_GMAIL_CREDENTIAL_NAMES);
    case 'calendar':
      return buildGoogleCalendarDavSourceFrom(user, creds, STORED_GOOGLE_DAV_CREDENTIAL_NAMES);
    case 'contact':
      return buildGoogleContactsDavSourceFrom(user, creds, STORED_GOOGLE_DAV_CREDENTIAL_NAMES);
    case 'file':
      return buildGoogleDriveSourceFrom(
        parseGoogleDriveSource(config),
        creds,
        STORED_GOOGLE_CREDENTIAL_NAMES,
      );
    case 'task':
      // No rate budget: a Test is a one-shot probe over a connection that
      // may belong to no mapping yet, as for the Microsoft qualification.
      return buildGoogleTasksSourceFrom(user, creds, undefined, STORED_GOOGLE_TASKS_CREDENTIAL_NAMES);
  }
}

/**
 * THE DROPBOX ACCOUNT, qualified (2026-09-02, after the owner's first Dropbox
 * test read "Connected. 23 folders visible" and nothing beside it).
 *
 * One face, files, and two answers for it: reachable and listing — the top
 * level, as the probe asks it — and how much the Dropbox holds, from
 * `users/get_space_usage`, the same sizing Drive's `about` gives. The other
 * three faces are a measured NO: a Dropbox carries files and nothing else,
 * which is an answer rather than an absence of measurement, so the wizard's
 * domain step may constrain on it (0106 T3a) and the card shows no `?`.
 */
export const DROPBOX_QUALIFIED_KIND = 'dropbox';

export function isDropboxKind(kind: string): boolean {
  return kind === DROPBOX_QUALIFIED_KIND;
}

export async function qualifyDropbox(
  kind: string,
  config: Record<string, unknown>,
  rawCreds: Record<string, string>,
): Promise<AccountQualification | undefined> {
  if (!isDropboxKind(kind)) return undefined;
  // The deployment's own app, where it carries one (ADR-0041): the same fill
  // the probe and the pass apply, so a row that stores no pair measures too.
  const creds = withDeploymentDropboxClient(true, rawCreds);
  const notAFace = (face: string, faceNl: string): QualifiedDomain => ({
    answer: 'no',
    reason: 'structural',
    ...inBoth({
      en: `A Dropbox carries files only; ${face} is not a face of this connection.`,
      nl: `Een Dropbox heeft alleen bestanden, en geen ${faceNl}.`,
    }),
  });
  let file: QualifiedDomain;
  try {
    const source = buildDropboxSourceFrom(
      { rootPath: (config as { rootPath?: string }).rootPath },
      {
        appKey: creds[STORED_DROPBOX_CREDENTIAL_NAMES.appKey],
        appSecret: creds[STORED_DROPBOX_CREDENTIAL_NAMES.appSecret],
        refreshToken: creds[STORED_DROPBOX_CREDENTIAL_NAMES.refreshToken],
      },
      STORED_DROPBOX_CREDENTIAL_NAMES,
    );
    if (!(source instanceof DropboxFileSource)) {
      throw new Error('the Dropbox builder did not answer a Dropbox source');
    }
    const { folders, truncated } = await source.listTopLevelFolders();
    file = {
      answer: 'yes',
      detail: `${truncated ? 'At least ' : ''}${counted(folders.length, 'folder')} at the top level.`,
      count: folders.length,
      unit: 'folder',
      // The same "At least" the detail carries, as data — because a screen
      // shows `detail` only for a face that did not answer, and this one did.
      ...(truncated ? { floor: true } : {}),
    };
    try {
      const usage = await source.spaceUsage();
      file = { ...file, volume: { bytes: usage.bytes } };
    } catch (err) {
      // The face answered; the measure did not. Data, so a screen can say
      // so beside the line (the second-measured-Test lesson of 2026-09-02),
      // and never Dropbox's body, which the Test prints as it is (workplan
      // 0006 §AD).
      file = {
        ...file,
        volume: { failed: `space usage: ${withoutABody(err instanceof Error ? err.message : String(err))}` },
      };
    }
  } catch (err) {
    // A refusal is NOT a no (the same rule as every other face), said from
    // Dropbox's status and words, never its body (2026-11-25).
    file = unansweredFace(err, 'Dropbox');
  }
  return {
    domains: {
      mail: notAFace('mail', FACE_NL.email),
      calendar: notAFace('a calendar', FACE_NL.calendar),
      contact: notAFace('an address book', FACE_NL.contact),
      task: notAFace('a task list', FACE_NL.task),
      file,
    },
  };
}

/**
 * QUALIFY AN EXPORT ARCHIVE (workplan 0116 T7 — the measure before the move).
 *
 * The point of the whole first slice: **a person sees what their export holds
 * before anybody commits to importing it.** Items, bytes, folders, the span
 * the export covers, and the count broken down — and all of it read from the
 * SAME `summary()` the import would iterate, so the measure can never promise
 * a number the import then contradicts.
 *
 * ## An archive that could not be opened is `unknown`, never `no`
 *
 * The three-state rule (0106 T3a), and here it is not a formality. A truncated
 * download, a part never fetched, a path pointing at the `.zip` instead of the
 * folder — these are the ordinary failures of a 25 GB export, and every one of
 * them must reach the card as *we could not open this, and here is why*. A
 * measured `no` would tell somebody who has waited a week for their photo
 * library that they have none of it, and an `unknown` never constrains a tick
 * while a `no` does.
 *
 * ## Four faces that are `no` with a reason, and it is OUR reason
 *
 * Mail, calendars, contacts and tasks are absent from an archive import by
 * DECISION, not by absence: both exports contain them (`.mbox`, `.ics`,
 * `.vcf`), and this product does not read them because those domains have live
 * routes and a snapshot would compete with the live one — two doors writing
 * one mailbox, and one of them stuck on the day the export was prepared. The
 * sentence says that, rather than implying the export is missing something.
 */
export const ARCHIVE_QUALIFIED_KIND = 'archive';

export function isArchiveKind(kind: string): boolean {
  return kind === ARCHIVE_QUALIFIED_KIND;
}

export async function qualifyArchive(
  kind: string,
  config: Record<string, unknown>,
): Promise<AccountQualification | undefined> {
  if (!isArchiveKind(kind)) return undefined;

  // Ours, not the provider's: an archive HAS this data and we choose not to
  // read it from here, which is a different sentence from "your export does
  // not contain it" and the person is entitled to the true one.
  const liveInstead = (face: string, faceNl: string): QualifiedDomain => ({
    answer: 'no',
    reason: 'structural',
    ...inBoth({
      en:
        `An export archive is imported for files and photos only, so ${face} is not carried from ` +
        'it. The export does contain them — they are copied from the account itself instead, ' +
        'live, rather than from a snapshot taken on the day the export was prepared.',
      nl:
        `Uit een exportarchief komen alleen bestanden en foto's, en geen ${faceNl}. De export bevat die ` +
        'wel, maar ze worden uit het account zelf gekopieerd: zoals ze nu zijn, en niet zoals op de dag ' +
        'van de export.',
    }),
  });

  let file: QualifiedDomain;
  try {
    const source = parseArchiveSource(config);
    // Through the location, not the provider alone (0116 T4): an archive that
    // says it is inside the migration's own file target has no target here —
    // a connection is qualified before any migration names one — and the
    // refusal that comes back lands in the catch below as UNKNOWN with its
    // reason, which is what the owner asked for on 2026-09-20: the Test says
    // what it can and the counts come at the preflight.
    const reader = archiveReaderForLocation(source);
    if (!reader) {
      throw new Error(
        `no reader exists for a '${source.provider}' archive yet — a gap in this product, ` +
          'not a problem with your export',
      );
    }
    // The location whole (0171 T2): with the provider and path alone, the
    // part count the person gave never reached the reader, which counts
    // Apple's parts against it.
    const handle = await reader.open(source);
    try {
      const summary = await reader.summary(handle);
      file = {
        answer: 'yes',
        detail: archiveDetail(summary),
        count: summary.items,
        // `collection` rather than `folder`: the count on the line is ITEMS,
        // and `folder` is what the probe counts. Two numbers on one card
        // wearing the same unit is how somebody reads the wrong one.
        unit: 'collection',
        volume: {
          items: summary.items,
          bytes: summary.bytes,
          byKind: summary.byKind,
          ...(summary.earliest ? { earliest: summary.earliest } : {}),
          ...(summary.latest ? { latest: summary.latest } : {}),
        },
      };
    } finally {
      await handle.close().catch(() => {});
    }
  } catch (err) {
    // UNKNOWN, with the reason. Never a measured no — see the header.
    const words = err instanceof Error ? err.message : String(err);
    file = {
      answer: 'unknown',
      reason: 'refused',
      ...inBoth({
        en: `Not measured: the archive could not be opened: ${words}`,
        nl: `Niet gemeten: het archief kon niet worden geopend: ${words}`,
      }),
    };
  }

  return {
    domains: {
      mail: liveInstead('mail', FACE_NL.email),
      calendar: liveInstead('calendars', FACE_NL.calendar),
      contact: liveInstead('contacts', FACE_NL.contact),
      // Each provider's own word: Apple's are Reminders, Google's are tasks.
      // True for Google since workplan 0126 T2, which is what makes "migrated
      // from the account itself instead, live" true of them too.
      task:
        config.provider === 'apple-privacy'
          ? liveInstead('reminders', 'herinneringen')
          : liveInstead('tasks', FACE_NL.task),
      file,
    },
  };
}

/**
 * The evidence line for an archive that opened.
 *
 * Says the total, then IMMEDIATELY says why it is larger than the number the
 * person has in their head, because that is the first thing they will notice
 * (0116 §4). Then the span, because an archive is a snapshot with a date and
 * nothing else in this product is.
 */
function archiveDetail(summary: {
  items: number;
  bytes: number;
  folders: number;
  byKind: Readonly<Record<string, number>>;
  earliest?: string;
  latest?: string;
}): string {
  const parts = [
    `${summary.items.toLocaleString('en')} items in ${counted(summary.folders, 'folder')}.`,
  ];
  const derived = (summary.byKind.edited ?? 0) + (summary.byKind.motion ?? 0);
  if (derived > 0) {
    parts.push(
      `That is MORE than your library shows: ${(summary.byKind.original ?? 0).toLocaleString('en')} ` +
        `originals plus ${(summary.byKind.edited ?? 0).toLocaleString('en')} edited versions and ` +
        `${(summary.byKind.motion ?? 0).toLocaleString('en')} motion clips, each carried as its ` +
        'own file so the version you actually look at is not the one that gets lost.',
    );
  }
  if (summary.earliest && summary.latest) {
    parts.push(
      `A snapshot, covering ${summary.earliest.slice(0, 10)} to ${summary.latest.slice(0, 10)} — ` +
        'nothing added since the export was prepared is in it.',
    );
  } else {
    parts.push('A snapshot of the day it was prepared — nothing added since then is in it.');
  }
  return parts.join(' ');
}

/** What a stored Google grant carries, or why it could not be read. */
export type GoogleGrantRead =
  | { readonly ok: true; readonly granted: ReadonlySet<string> }
  | {
      readonly ok: false;
      readonly reason: string;
      /** The same in Dutch, for the faces of a Test (2026-12-24). */
      readonly reasonNl: string;
      readonly plain?: PlainFailure;
      /** Google answered below TLS 1.3 (workplan 0185 T2): our refusal, in both languages. */
      readonly belowTheFloor?: TlsOlderThanWeAccept;
    };

/**
 * READ THE GRANT, and nothing else: one refresh-token exchange, whose `scope`
 * field enumerates what the grant carries (0106 T1a). Shared by the
 * qualification and by the connection probe (0126 T3), so the two can never
 * read one grant two ways.
 *
 * `creds` must already carry the deployment's client where it has one: the
 * qualification fills them itself, and the probe's arrive filled by
 * `credentialsForProbe`. Under domain-wide delegation there is no grant to
 * read, only an admin-console authorisation no token response enumerates.
 */
export async function readGoogleGrant(
  creds: Readonly<Record<string, string | undefined>>,
  tokenEndpoint: string = GOOGLE_TOKEN_ENDPOINT,
): Promise<GoogleGrantRead> {
  const notRead = (why: Bilingual, plain?: PlainFailure): GoogleGrantRead => ({
    ok: false,
    reason: why.en,
    reasonNl: why.nl,
    ...(plain ? { plain } : {}),
  });
  if (creds.serviceAccountKey) return notRead(DWD_UNMEASURED);
  const clientId = creds.clientId;
  const refreshToken = creds.refreshToken;
  if (!clientId || !refreshToken) {
    // Plain words (2026-11-25): this read *"the stored credentials carry no
    // clientId/refreshToken pair"*, storage keys, on a card a person reads.
    const plain: PlainFailure = { kind: 'noSignIn', provider: 'Google' };
    return notRead(plainFailureText(plain), plain);
  }
  try {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: clientId,
      refresh_token: refreshToken,
      ...(creds.clientSecret ? { client_secret: creds.clientSecret } : {}),
    });
    const response = await flooredFetch(tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!response.ok) {
      // The status and Google's own error words, never the body (2026-11-25):
      // a 5xx here is Google's temporary error page, printed whole before.
      const plain = providerAnswerFromResponse('Google', response.status, await response.text());
      return notRead(plainFailureText(plain), plain);
    }
    let token: { scope?: string };
    try {
      token = (await response.json()) as { scope?: string };
    } catch {
      // Not the parser's message: it quotes the start of the body.
      return notRead({
        en: 'Not measured: Google answered something that is not a token.',
        nl: 'Niet gemeten: Google gaf een antwoord dat geen token is.',
      });
    }
    return { ok: true, granted: new Set((token.scope ?? '').split(' ').filter(Boolean)) };
  } catch (err) {
    const belowTheFloor = tlsOlderThanWeAcceptIn(err);
    if (belowTheFloor !== undefined) {
      return { ok: false, reason: belowTheFloor.reason, reasonNl: belowTheFloor.reasonNl, belowTheFloor };
    }
    // Nothing answered (the network) is temporary, said plainly (2026-11-25).
    const plain = providerAnswerFromError(err, 'Google');
    if (plain) return notRead(plainFailureText(plain), plain);
    const words = withoutABody(err instanceof Error ? err.message : String(err));
    return notRead({
      en: `Not measured: the token exchange failed: ${words}`,
      nl: `Niet gemeten: het ophalen van een token mislukte: ${words}`,
    });
  }
}

/** Whether a read grant carries one face: its own scope, or a broader one the table accepts. */
export function googleGrantCarries(domain: GoogleGrantDomain, granted: ReadonlySet<string>): boolean {
  return scopesSatisfying(domain).some((scope) => granted.has(scope));
}

/** The grant vocabulary for a discovery domain: only `email` is spelled differently. */
function grantDomainOf(domain: DiscoveryDomain): GoogleGrantDomain {
  return domain === 'email' ? 'mail' : domain;
}

/**
 * The faces a Google account's headline probe tries, in order: calendar first,
 * because the scheduling verdict belongs to it, then the rest of what this
 * deployment lets the account serve. Read from `providerAccountDomains`, so a
 * face that joins the table joins the probe without an edit here.
 */
export function googleFacesInProbeOrder(
  env: ProviderAccountEnv = process.env,
): ReadonlyArray<GoogleGrantDomain> {
  const claimed = providerAccountDomains('google', env).map(grantDomainOf);
  return [...claimed.filter((f) => f === 'calendar'), ...claimed.filter((f) => f !== 'calendar')];
}

export async function qualifyGoogleGrant(
  kind: string,
  rawCreds: Record<string, string>,
  options: QualifyGoogleGrantOptions = {},
): Promise<AccountQualification | undefined> {
  if (!isGoogleGrantKind(kind)) return undefined;
  // THE DEPLOYMENT'S OWN CLIENT, where it configured one (ADR-0041, owner
  // decision 2026-09-01). Without this the measurement is the one that goes
  // quiet: a connection whose client lives in the deployment rather than in
  // its own credentials would answer "Unmeasured — the stored credentials
  // carry no clientId/refreshToken pair", which reads as a broken grant and is
  // a missing exchange. Already kind-gated by the guard above.
  const creds = withDeploymentGoogleClient(true, rawCreds);
  const read = await readGoogleGrant(creds, options.tokenEndpoint ?? GOOGLE_TOKEN_ENDPOINT);
  if (!read.ok) return allUnknown({ en: read.reason, nl: read.reasonNl }, read.plain);
  const granted = read.granted;

  const reach = options.reach;
  const domainFromGrant = async (domain: GoogleGrantDomain): Promise<QualifiedDomain> => {
    const carried = scopesSatisfying(domain).find((scope) => granted.has(scope));
    if (!carried) {
      return {
        answer: 'no',
        reason: 'notGranted',
        ...inBoth({
          en:
            `The grant does not carry ${GOOGLE_DOMAIN_SCOPES[domain].asked} — asking is ` +
            'granting: re-consent with that scope to add this domain.',
          nl:
            `De toestemming omvat ${GOOGLE_DOMAIN_SCOPES[domain].asked} niet. Geef opnieuw toestemming, ` +
            'met dit gegevenstype erbij, om het toe te voegen.',
        }),
      };
    }
    if (!reach) return { answer: 'yes', detail: `The grant carries ${carried}.` };
    // REACHED, not inferred: the scope says Google MAY answer this face; the
    // listing says it DID. A face the grant does not carry is never asked —
    // asking would be a request Google refuses by design, and the no above
    // already names the remedy.
    try {
      const source = (reach.listable ?? googleFaceListable)(
        domain,
        reach.user,
        creds,
        reach.config ?? {},
      );
      const listed = await source.listFolders();
      const unit = GOOGLE_FACE_UNIT[domain];
      const answered: QualifiedDomain = {
        answer: 'yes',
        detail: `The grant carries ${carried}; ${counted(listed.length, unit)} visible.`,
        count: listed.length,
        unit,
      };
      // MEASURED, once the face has answered — and a measure that fails does
      // not take the yes away: the listing is the capability evidence, the
      // volume is a second fact. It fails aloud, in the evidence sentence,
      // rather than as a missing number nobody explains (rule 9) — and never
      // with Google's body, which the Test prints as it is, as the listing
      // failure below never does (workplan 0006 §AD).
      try {
        const volume = await measureGoogleFace(domain, source, listed);
        return volume ? { ...answered, volume } : answered;
      } catch (err) {
        return {
          ...answered,
          volume: { failed: withoutABody(err instanceof Error ? err.message : String(err)) },
        };
      }
    } catch (err) {
      // The three-state rule: a refusal is NOT a no. The scope is carried, so
      // "cannot carry" would be false; and it is not a yes either, since
      // nothing answered. Unknown, with Google's status and its own words —
      // when the switch behind the data type is off, naming the API — and
      // never its body: a 502 printed Google's whole error page here, and
      // was called a refusal (2026-11-25). A 5xx or 429 is `temporary`.
      return unansweredFace(err, 'Google');
    }
  };
  const [mail, calendar, contact, file, task] = await Promise.all([
    domainFromGrant('mail'),
    domainFromGrant('calendar'),
    domainFromGrant('contact'),
    domainFromGrant('file'),
    domainFromGrant('task'),
  ]);
  return { domains: { mail, calendar, contact, file, task } };
}
