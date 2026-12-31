// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Gmail as a MAIL source (workplan 0044) — the second Google provider, built
 * from parts that already exist and one part that is genuinely Gmail's own.
 *
 * WHAT IS REUSED, deliberately: the transport is plain IMAP over XOAUTH2
 * (`imap.gmail.com:993`), so the whole imapflow source — listing, fetching,
 * cursors, the trash scan that feeds deletion evidence — runs unchanged. The
 * token is minted by the SAME `GoogleTokenProvider` the Drive source uses,
 * with a different scope: `https://mail.google.com/`, which is the one scope
 * Google accepts for IMAP XOAUTH2 (the granular gmail.readonly scopes are for
 * the REST API and are refused at the IMAP door). The provider is handed to
 * the source as its `tokenProvider`, so every connection mints fresh and an
 * auth error mid-pass refreshes — no static token to expire.
 *
 * WHAT IS GMAIL'S OWN: labels. Gmail's IMAP surface presents each label as a
 * folder AND presents three views that contain other folders' messages again —
 * All Mail (`\All`), Starred (`\Flagged`) and Important (`\Important`).
 * Starred and Important are dropped. All Mail is read LAST, as Archive
 * (`gmailFoldersInPassOrder`, the owner's decision of 2026-11-24): a message
 * archived without a label lives only there, and dropping it lost every such
 * message without a word. Read last, and keyed by Message-ID, it yields only
 * what no other folder carried; the sync loop never reads its other sightings
 * as moves (`MailFolder.catchAll`), nor a message under two labels as moved
 * (`severalPlacesAtOnce`).
 * Trash and Spam are left to the existing `excludeSpecialUse` machinery, which
 * excludes them from the COPY while the mail engine scans the trash for
 * deletion evidence — exactly as it does for every other IMAP source.
 */

import { CREDENTIAL_STORE_NL, CredentialRefusalError, missingAccountAddress, shownFields, wasJustWrittenTo } from '@openmig/shared';
import type { ListOptions, MailFolder, MailItem, RawMessage, SourceConnector, SyncCursor, TokenProvider } from '@openmig/shared';
import { readsHeaderLines } from '@openmig/shared';
import type { HeaderLineReadOptions, HeaderLineReader, HeaderLineReading, MessageRead } from '@openmig/shared';
import { GoogleTokenProvider, type ImapByteMeter } from '@openmig/connectors';
import { buildImapSourceFrom } from './mail-source-factory.ts';
import type { GoogleCredentialNaming, GoogleCredentialsAsFound } from './drive-source-factory.ts';
import { GOOGLE_STORED_LABELS } from './drive-source-factory.ts';
import {
  ENV_GOOGLE_DWD_KEY_NAME,
  STORED_GOOGLE_DWD_KEY_NAME,
  dwdTokenProviderIfConfigured,
} from './google-dwd.ts';

/**
 * The one scope Google's IMAP endpoint accepts for XOAUTH2.
 *
 * Full mail access as far as the SCOPE is concerned — but this product never
 * writes through it: the source connector has no write path, and the target of
 * a migration is never Gmail. Stated because "readonly" is the Drive scope's
 * property, not this one's, and pretending otherwise would be a lie an audit
 * finds in a minute.
 */
export const GMAIL_SCOPE = 'https://mail.google.com/';

/** Appliance: the operator sets these in the environment. */
export const ENV_GMAIL_CREDENTIAL_NAMES: GoogleCredentialNaming = {
  clientId: 'GOOGLE_CLIENT_ID',
  clientSecret: 'GOOGLE_CLIENT_SECRET',
  // Its own variable, not GOOGLE_REFRESH_TOKEN: a refresh token carries the
  // scopes it was CONSENTED with, and a Drive-consented token answers
  // `invalid_scope` at mint time. Two names make "which consent is this"
  // visible in the config instead of discovered in an error.
  refreshToken: 'GOOGLE_MAIL_REFRESH_TOKEN',
  serviceAccountKey: ENV_GOOGLE_DWD_KEY_NAME,
  appPassword: 'GOOGLE_MAIL_APP_PASSWORD',
  where: "the appliance's environment",
  whereNl: CREDENTIAL_STORE_NL.appliance,
};

/** Managed: the operator stores them on the connection, encrypted. */
export const STORED_GMAIL_CREDENTIAL_NAMES: GoogleCredentialNaming = {
  clientId: 'clientId',
  clientSecret: 'clientSecret',
  refreshToken: 'refreshToken',
  serviceAccountKey: STORED_GOOGLE_DWD_KEY_NAME,
  appPassword: 'appPassword',
  where: "this account's saved details, on the Accounts page",
  whereNl: CREDENTIAL_STORE_NL.managed,
  labels: GOOGLE_STORED_LABELS,
};

/** The managed `connection.kind` for a Gmail source (migration 0012). */
export const GMAIL_CONNECTION_KIND = 'gmail';

/**
 * Gmail's view-folders, which contain other folders' messages AGAIN.
 *
 * `\All` is every message; `\Flagged` (Starred) and `\Important` are Google's
 * own selections of them. None is a place a message lives — they are ways of
 * looking at messages that live somewhere else — and copying a view duplicates
 * its entire contents on the target.
 *
 * Recognised by the RAW LIST attribute (`MailFolder.listAttributes`), the only
 * signal that survives contact with reality: by NAME the folders are localised
 * ("[Gmail]/Alle berichten"), and by ROLE they are invisible — `specialUse`
 * maps the six RFC 6154 roles the product acts on and folds `\All`, `\Flagged`
 * and `\Important` into 'normal', exactly like a real folder. Lower-cased for
 * comparison because IMAP attributes are case-insensitive and
 * `mapImapSpecialUse` already compares them that way.
 */
const GMAIL_VIEW_ATTRIBUTES = new Set(['\\all', '\\flagged', '\\important']);

/** All Mail's attribute, lower-cased as `GMAIL_VIEW_ATTRIBUTES` holds it. */
const ALL_MAIL_ATTRIBUTE = '\\all';

/**
 * Where All Mail's own messages land on the destination: a folder called
 * Archive, with the RFC 6154 archive role. A JMAP target gives it the account's
 * one archive mailbox (`role: "archive"`, matched before a name, as Sent is);
 * an IMAP target writes it to the folder called Archive, made if absent.
 */
export const GMAIL_ARCHIVE_PATH = 'Archive';

const hasAttribute = (f: MailFolder, wanted: (a: string) => boolean): boolean =>
  (f.listAttributes ?? []).some((a) => wanted(a.toLowerCase()));

/** Is this Gmail's All Mail? By its `\All` attribute, never by its name. */
export function isGmailAllMail(folder: MailFolder): boolean {
  return hasAttribute(folder, (a) => a === ALL_MAIL_ATTRIBUTE);
}

/** The folders that are real: everything except Gmail's view-folders. */
export function gmailVisibleFolders(
  folders: ReadonlyArray<MailFolder>,
): ReadonlyArray<MailFolder> {
  return folders.filter((f) => !hasAttribute(f, (a) => GMAIL_VIEW_ATTRIBUTES.has(a)));
}

/**
 * The folders a Gmail pass reads, in the order it reads them (the owner,
 * 2026-11-24): every real folder first (INBOX, the labels, Sent, Drafts), and
 * All Mail LAST, presented as Archive.
 *
 * WHY ALL MAIL AT ALL. Over IMAP a message archived with no label lives only
 * in All Mail. Gmail's own Archive button makes exactly such messages, and so
 * does mail under a label hidden from IMAP. With All Mail dropped they were
 * never copied, and nothing said so.
 *
 * WHY LAST. Mail is keyed by Message-ID and copied once, into the folder where
 * a pass first sees it. Read after everything else, All Mail yields only what
 * no other folder carried. The sync loop leaves the rest exactly as it is
 * (`MailFolder.catchAll`): never a second copy, never a move.
 *
 * WHY "ARCHIVE". It is where a person expects their archived mail, and the
 * RFC 6154 role says the same to a server. The path is the presented one, so
 * the ledger's collection, its cursor key and the destination folder are one
 * name; the view maps it back to All Mail's own path on every read. A real
 * label at exactly that path is folded into it: every message under such a
 * label is in All Mail too, and lands in the same destination folder, and two
 * folders under one path would share one cursor.
 *
 * `\Flagged` and `\Important` stay dropped: what they hold is in a real folder
 * or in All Mail already. With no All Mail listed (a person can hide it from
 * IMAP in Gmail's settings), the real folders are all there is.
 */
export function gmailFoldersInPassOrder(
  folders: ReadonlyArray<MailFolder>,
): { readonly folders: ReadonlyArray<MailFolder>; readonly allMail?: MailFolder } {
  // The first one Google lists; it lists one. A second would be read under
  // the same presented path, so it is not read at all.
  const allMail = folders.find(isGmailAllMail);
  const real = gmailVisibleFolders(folders);
  if (!allMail) return { folders: real };
  const archive: MailFolder = {
    path: GMAIL_ARCHIVE_PATH,
    name: GMAIL_ARCHIVE_PATH,
    specialUse: 'archive',
    ...(allMail.listAttributes ? { listAttributes: allMail.listAttributes } : {}),
    catchAll: true,
  };
  return { folders: [...real.filter((f) => f.path !== GMAIL_ARCHIVE_PATH), archive], allMail };
}

/**
 * How many of these messages arrived before `before`, one per Message-ID
 * (`GmailFolderView.countEveryMessage`). A message with no Message-ID is
 * counted once, kept apart from the others by its own `sourceRef`. A message
 * whose arrival time does not parse is counted too: leaving out what cannot be
 * read would hide a loss rather than report it.
 *
 * With `since`, a 90-day migration's window (workplan 0170), only what arrived
 * on or after it counts too, as a windowed pass copies only that
 * (`mailInWindow`); a message with no arrival time is in, as it is there.
 *
 * And no draft that somebody wrote to in the day before `before`: a pass that
 * came by itself left it where it is (0092 T19), so it is not missing.
 */
export function countArrivedBefore(items: ReadonlyArray<MailItem>, before: Date, since?: Date): number {
  const cutOff = before.getTime();
  const from = since?.getTime();
  const seen = new Set<string>();
  for (const item of items) {
    const at = Date.parse(item.receivedAt);
    if (Number.isFinite(at) && at >= cutOff) continue;
    if (from !== undefined && Number.isFinite(at) && at < from) continue;
    if (item.keywords.includes('$draft') && wasJustWrittenTo(item, cutOff)) continue;
    seen.add(item.messageId ? `id:${item.messageId}` : `ref:${item.sourceRef}`);
  }
  return seen.size;
}

/**
 * A SourceConnector that reads Gmail as Gmail is: the real folders, then All
 * Mail as Archive (`gmailFoldersInPassOrder`), and delegates the rest.
 *
 * Explicit delegation of the interface's three methods rather than a spread —
 * a spread of a class instance loses its prototype methods and produces an
 * object that typechecks and cannot list a folder.
 *
 * Exported for unit tests: the delegation and the filter are the behaviour
 * worth pinning, and they need no IMAP server to prove.
 */
export class GmailFolderView implements SourceConnector, HeaderLineReader {
  /** A message under two labels is in two places, not moved (`SourceConnector.severalPlacesAtOnce`). */
  readonly severalPlacesAtOnce = true as const;
  private readonly inner: SourceConnector;
  /** All Mail as Google listed it, from the last listing: what Archive reads. */
  private allMail: MailFolder | undefined;
  private listed = false;
  constructor(inner: SourceConnector) {
    this.inner = inner;
  }

  async listFolders(): Promise<ReadonlyArray<MailFolder>> {
    const { folders, allMail } = gmailFoldersInPassOrder(await this.inner.listFolders());
    this.allMail = allMail;
    this.listed = true;
    return folders;
  }

  /** All Mail's own folder, listing first if this view has not listed yet. */
  private async allMailFolder(): Promise<MailFolder | undefined> {
    if (!this.listed) await this.listFolders();
    return this.allMail;
  }

  /** Forwards the window too, so Gmail is asked `SEARCH SINCE` like any IMAP server (workplan 0170 §4.1). */
  async listSince(
    folder: MailFolder,
    cursor?: SyncCursor,
    options?: ListOptions,
  ): ReturnType<SourceConnector['listSince']> {
    if (!folder.catchAll) return this.inner.listSince(folder, cursor, options);
    const allMail = await this.allMailFolder();
    if (!allMail) {
      // Never an empty listing (hard rule 9): Archive was presented by a
      // listing that had All Mail, and this one has not.
      throw new Error(
        "Gmail's All Mail is no longer listed over IMAP, so the mail archived without a label " +
          'cannot be read. Show All Mail in IMAP in Gmail\'s settings (Labels).',
      );
    }
    return this.inner.listSince(allMail, cursor, options);
  }

  fetch(item: MailItem): Promise<RawMessage> {
    return this.inner.fetch(item);
  }

  /**
   * How many messages Gmail holds, by its own count: All Mail, every message
   * once, Spam and Trash aside. Read by the Check (the owner, 2026-11-24).
   *
   * WITHOUT FALSE ALARMS (the owner, 2026-11-24: "ok"). A message no pass
   * copied FAILs the Check, so the count holds only what a pass could have
   * copied:
   *
   * - only what arrived before `before`, the last completed pass's start, by
   *   INTERNALDATE (`MailItem.receivedAt`). Mail that arrived since has had
   *   no pass to copy it.
   * - one per Message-ID, as the ledger keys mail. Two messages sharing one
   *   are one copy, and counting both failed the Check for good.
   * - a message with no Message-ID counts once: its key is made from its
   *   bytes, which a count does not read.
   *
   * Read from All Mail's listing, the same one a pass makes (envelopes and
   * INTERNALDATE, no bodies), so the count and the copy see one mailbox.
   *
   * A 90-day migration (workplan 0170) gives `since`, its window's start: only
   * what arrived on or after it counts, as only that is copied, and Gmail is
   * asked `SEARCH SINCE` as a windowed pass asks it. Without it, everything.
   *
   * Refuses rather than guesses when All Mail is not listed: then Gmail has
   * no figure of its own to give, and a count summed over labels would count
   * a message once per label.
   */
  async countEveryMessage(options: { readonly before: Date; readonly since?: Date }): Promise<number> {
    const allMail = await this.allMailFolder();
    if (!allMail) {
      throw new Error(
        "Gmail's All Mail is not listed over IMAP, so Gmail's own count of your messages cannot " +
          "be read. Show All Mail in IMAP in Gmail's settings (Labels).",
      );
    }
    const { since } = options;
    const { items } = since
      ? await this.inner.listSince(allMail, undefined, { since })
      : await this.inner.listSince(allMail);
    return countArrivedBefore(items, options.before, since);
  }

  /**
   * Header lines alone, through the VIEW (workplan 0188 T2): Archive is read
   * from All Mail's own folder, as `listSince` reads it. A wrapper that did
   * not hand this on would open a folder named Archive that Gmail does not
   * have, or make the list of who writes silently absent for every Gmail
   * mailbox (`a-wrapper-that-forgot-the-header-lines.unit.test.ts`).
   */
  async readHeaderLines(folder: MailFolder, options: HeaderLineReadOptions): Promise<HeaderLineReading> {
    const inner = this.headerLines();
    if (!folder.catchAll) return inner.readHeaderLines(folder, options);
    const allMail = await this.allMailFolder();
    if (!allMail) {
      // Never an empty reading (hard rule 9), as for the listing above.
      throw new Error(
        "Gmail's All Mail is no longer listed over IMAP, so the mail archived without a label " +
          'cannot be read. Show All Mail in IMAP in Gmail\'s settings (Labels).',
      );
    }
    return inner.readHeaderLines(allMail, options);
  }

  /** A reference names the real folder it was read from, so it goes to the inner source as it is. */
  readHeaderLinesOf(ref: string, names: ReadonlyArray<string>): Promise<MessageRead | null> {
    return this.headerLines().readHeaderLinesOf(ref, names);
  }

  private headerLines(): HeaderLineReader {
    if (!readsHeaderLines(this.inner)) {
      throw new Error('This mail source cannot read header lines alone.');
    }
    return this.inner;
  }

  /**
   * How much mail, through the VIEW (2026-09-02): the owner's first
   * measured Test showed Drive and nothing for mail, because this wrapper
   * delegated the interface's three methods and the measure lived on the
   * inner source, a method the qualification asks for by shape and found
   * absent. Delegated now.
   *
   * Over All Mail alone where Google lists it (2026-11-24): it holds every
   * message once, label-less archived mail included, so it is the whole
   * mailbox and nothing twice. Without it, over the real folders, as before.
   * `folders` is the number of folders a pass reads.
   */
  async measureMailbox(
    options: { readonly sampleSize?: number } = {},
  ): Promise<{ folders: number; messages: number; bytes: number; estimated: boolean }> {
    const inner = this.inner as SourceConnector & {
      measureMailbox?: (o: {
        sampleSize?: number;
        folders?: ReadonlyArray<MailFolder>;
      }) => Promise<{ folders: number; messages: number; bytes: number; estimated: boolean }>;
    };
    if (typeof inner.measureMailbox !== 'function') {
      throw new Error('This mail source cannot measure its mailbox.');
    }
    const shown = await this.listFolders();
    const allMail = this.allMail;
    if (!allMail) return inner.measureMailbox({ ...options, folders: shown });
    const measured = await inner.measureMailbox({ ...options, folders: [allMail] });
    return { ...measured, folders: shown.length };
  }
}

/** Test seam: how the token provider is made. Production uses the default. */
export type GmailTokenProviderFactory = (
  creds: { clientId: string; clientSecret: string; refreshToken: string },
  scope: string,
) => TokenProvider;

/**
 * Build the Gmail source, refusing at BUILD TIME when a credential is missing.
 *
 * The same shape as `buildGoogleDriveSourceFrom`, for the same reason: a
 * source constructed without usable credentials fails on its first listing,
 * inside a pass, as a folder-level error that reads like Gmail is down.
 * Refusing here names the missing values and where they go, in whichever
 * vocabulary — environment variable or stored credential — the operator can
 * actually act on.
 */
export function buildGmailSourceFrom(
  user: string,
  creds: GoogleCredentialsAsFound,
  naming: GoogleCredentialNaming = ENV_GMAIL_CREDENTIAL_NAMES,
  makeTokenProvider: GmailTokenProviderFactory = (c, scope) =>
    new GoogleTokenProvider(c, { scope }),
  byteMeter?: ImapByteMeter,
): SourceConnector {
  // A service-account key selects domain-wide delegation (ADR-0033); the
  // subject is the mailbox this mapping migrates — the same address XOAUTH2
  // authenticates as, so the two identities cannot diverge.
  const dwd = dwdTokenProviderIfConfigured(creds, user, GMAIL_SCOPE, 'Gmail source');

  /**
   * Is the OAuth trio complete? Asked separately from `missing` below because
   * the app-password path is reached only when it is NOT — see there.
   */
  const hasOauthTrio = Boolean(creds.clientId && creds.clientSecret && creds.refreshToken);
  const appPassword = creds.appPassword?.trim();

  const keys =
    !dwd && !appPassword
      ? (['clientId', 'clientSecret', 'refreshToken'] as const).filter((k) => !creds[k])
      : [];
  const missing: string[] = keys.map((k) => naming[k]);
  const shown = shownFields(keys, missing, naming.labels);
  const appPw = (lang: 'en' | 'nl'): string | undefined =>
    naming.appPassword === undefined ? undefined : (naming.labels?.[lang].appPassword ?? naming.appPassword);
  if (missing.length > 0) {
    throw new CredentialRefusalError({
      code: 'credentials_missing',
      fields: missing,
      // Lead phrased "is missing X in Y" rather than "X is not set", which is
      // how this factory has always said it — kept, because the English is
      // pinned by tests and because rewording five correct sentences to fit
      // one template is a worse trade than authoring five Dutch ones.
      // The alternative is NAMED but not recommended (workplan 0089 T7). An
      // operator who has nothing configured is entitled to know the shorter
      // road exists — and entitled to know, in the same breath, that Google
      // discourages it, that it needs 2-step verification (the prerequisite
      // that would otherwise surface as an unexplained authentication failure
      // hours later), and that it is for personal accounts only. Saying the
      // first without the rest would be a recommendation dressed as a fact.
      // Written for the person who reads it (the owner, 2026-10-14); the
      // app password's four facts stay said, in plainer words.
      en:
        `Gmail source is missing ${shown.en.join(', ')} in ${naming.where}. All three are ` +
        "needed: your own app's client ID and secret, and a sign-in that gave permission " +
        `for Gmail (${GMAIL_SCOPE}). A sign-in given for Google Drive does not cover mail. ` +
        'The guide shows where to find each one.' +
        (naming.appPassword
          ? ` A personal Google account can store an app password instead (${appPw('en')}). ` +
            'Google itself recommends against them, the account needs 2-step ' +
            'verification before you can create one, and they are not available on a ' +
            'Workspace account. An app password also opens the whole mailbox, as your ' +
            'password does, and works outside your own app.'
          : ''),
      nl:
        `Gmail-bron: ${shown.nl.join(', ')} ontbreekt in ${naming.whereNl ?? naming.where}. ` +
        'Alle drie zijn nodig: de Client-ID en het clientsecret van uw eigen oauth-app, en ' +
        `een aanmelding met toestemming voor Gmail (${GMAIL_SCOPE}). Een aanmelding voor ` +
        'Google Drive geldt niet voor e-mail. In de handleiding staat waar u elk gegeven vindt.' +
        (naming.appPassword
          ? ` Een persoonlijk Google-account kan in plaats daarvan een app-wachtwoord ` +
            `opslaan (${appPw('nl')}). Google raadt dat zelf af, het account heeft ` +
            'verificatie in twee stappen nodig voordat u er een kunt maken, en op een ' +
            'Workspace-account bestaat het niet. Een app-wachtwoord opent bovendien de hele ' +
            'mailbox, net als uw wachtwoord, en werkt buiten uw eigen oauth-app om.'
          : ''),
      // The guide's own-app steps, linked beside the words (0148 T7).
      guide: 'google#own-app',
    });
  }
  if (!user) {
    throw missingAccountAddress(
      'Gmail source',
      'XOAUTH2 authenticates a token FOR an address, and Google refuses the handshake ' +
        'without one.',
      'XOAUTH2 verifieert een token VOOR een adres, en Google weigert de handshake zonder ' +
        'adres.',
    );
  }

  // Gmail's IMAP endpoint is fixed; asking the operator to type it would only
  // invite typos (the same argument the O365 path records). Shared by both
  // auth shapes, so neither can drift onto a different host — and the download
  // meter rides with it either way.
  const endpoint = { host: 'imap.gmail.com', port: 993, tls: true, user };

  /**
   * The app password is the LAST resort, structurally (workplan 0089 T7).
   *
   * Reached only when domain-wide delegation is not configured AND the OAuth
   * trio is incomplete. So an account that has both keeps using OAuth, and
   * "never the default" is a property of the code rather than a promise made
   * in a user interface — the only place a promise like that survives a
   * redesign.
   *
   * What an operator is choosing, stated where the choice is made:
   *
   *  - it is **not narrower, it is wider**. XOAUTH2 carries one scope
   *    (`GMAIL_SCOPE`); an app password is a mailbox credential and grants
   *    whatever IMAP grants. The advantage it has is elsewhere — see below.
   *  - it is **revoked without us**: one row in the account's own app-password
   *    list, no Ownpace involvement, no OAuth client to delete. For somebody
   *    lending their personal mailbox to a migration, that is a real thing to
   *    prefer, and it is the honest reason this path exists.
   *  - the **byte ceiling is identical** — 2 500 MB/day, verified equal across
   *    app passwords and XOAUTH2 (workplan 0090 T1). The meter is passed here
   *    exactly as it is on the OAuth path, because the endpoint is the same and
   *    so is the lockout that follows exceeding it.
   */
  if (!dwd && !hasOauthTrio && appPassword) {
    return new GmailFolderView(
      buildImapSourceFrom(endpoint, { authType: 'LOGIN', password: appPassword }, undefined, byteMeter),
    );
  }

  const tokenProvider =
    dwd ??
    makeTokenProvider(
      {
        clientId: creds.clientId!,
        clientSecret: creds.clientSecret!,
        refreshToken: creds.refreshToken!,
      },
      GMAIL_SCOPE,
    );

  return new GmailFolderView(
    buildImapSourceFrom(
      endpoint,
      { authType: 'XOAUTH2', tokenProvider },
      undefined,
      // The Gmail download meter (workplan 0090 T3) — this endpoint is the
      // one the verified 2 500 MB/day ceiling belongs to.
      byteMeter,
    ),
  );
}
