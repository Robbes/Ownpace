// Copyright 2026 The Ownpace authors (Apache-2.0)
/** Thrown when a mapping config fails validation; the message carries the offending path. */
export class ConfigError extends Error {
  /** The same sentence in Dutch, where the refusal has one: a route answers it as `messageNl`. */
  readonly messageNl?: string;
  constructor(message: string, messageNl?: string) {
    super(message);
    this.name = 'ConfigError';
    if (messageNl !== undefined) this.messageNl = messageNl;
  }
}

// Import ThrottleConfig from throttling module for type reference
import type { ThrottleConfig } from './throttling.ts';
import type { SpecialUse } from './mail.ts';
import { DISCOVERY_DOMAINS, type DiscoveryDomain } from './discovery.ts';
import { ARCHIVE_PROVIDERS, isArchiveProvider, type ArchiveProvider } from './archive-providers.ts';
import { CALENDARS_FIELD, type CalendarsSetting } from './calendars-not-owned.ts';
import { RECENT_ONLY_FIELD, RECENT_WINDOW_DAYS, type RecentOnlySetting } from './recent-window.ts';
import {
  GOOGLE_EDITOR_KINDS,
  type GoogleEditorKind,
  type NativeFilePolicies,
} from './google-native-coverage.ts';
import {
  DROPBOX_NATIVE_KINDS,
  DROPBOX_PAPER_POLICIES,
  isDropboxPaperPolicy,
  type DropboxNativeFilePolicies,
} from './dropbox-native-policy.ts';
import { withoutEither } from './runs-at-the-ends.ts';
import { MICROSOFT_TENANT_FORMS, isMicrosoftTenant } from './microsoft-scopes.ts';

export type SourceAuth =
  | { readonly kind: 'xoauth2'; readonly tokenFromEnv: string }
  | { readonly kind: 'login'; readonly passwordFromEnv: string };

/**
 * Implicit TLS on connect, for the IMAP source and the IMAP/DAV target.
 *
 * **Defaults to `true`, and the port is not consulted.** Until 2026-08-09 there
 * was no such field and the decision was `port === 993` — a literal comparison,
 * in four places. Anyone whose IMAPS server listens anywhere else got a
 * CLEARTEXT socket opened against a TLS listener, which is wrong twice over: it
 * fails, and it fails in a way that reads like a network fault rather than a
 * configuration one. Found on a dev Stalwart published on 1993.
 *
 * The default is `true` rather than "guess from the port" because the two
 * mistakes are not symmetric. Defaulting to TLS and being wrong costs a
 * connection error on the first attempt, in front of whoever just wrote the
 * mapping. Defaulting to cleartext and being wrong puts a mailbox password on
 * the wire in the clear. Only one of those is recoverable by reading an error
 * message.
 *
 * So port 143 — cleartext, or STARTTLS negotiated after connect — is now an
 * explicit `"tls": false`, which is the right shape anyway: choosing not to
 * encrypt from the first byte should be something a mapping SAYS, not something
 * a port number implies.
 */
export type ImapTlsSetting = boolean;

/**
 * Verify the IMAP server's TLS certificate. Unset means TRUE.
 *
 * `false` exists for one situation: a dev or lab server with a self-signed
 * certificate. It is a per-mapping, written-down decision — until 2026-08-09
 * the source connector hardcoded verification OFF for everyone, a leftover
 * from a parity harness that had itself been deleted, which meant every
 * production connection would hand its password or OAuth token to whatever
 * answered the socket first. The asymmetry argument is the same as
 * {@link ImapTlsSetting}'s: verification failing wrongly costs a readable
 * error naming this field; verification skipped wrongly costs the mailbox
 * credentials.
 */
export type ImapTlsVerifySetting = boolean;

/** O365 source over IMAP+OAuth2 (slice 0001). */
export interface ImapOAuth2Source {
  readonly type: 'imap-oauth2';
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly auth: SourceAuth;
  /** See {@link ImapTlsSetting}. Unset means `true`. */
  readonly tls?: ImapTlsSetting;
  /** See {@link ImapTlsVerifySetting}. Unset means `true`. */
  readonly tlsVerify?: ImapTlsVerifySetting;
}

export type JmapAuth =
  | { readonly kind: 'basic'; readonly passwordFromEnv: string }
  | { readonly kind: 'bearer'; readonly tokenFromEnv: string };

/** JMAP target (primary family). */
export interface JmapTarget {
  readonly type: 'jmap';
  /**
   * The server ROOT — scheme, host, port. No path.
   *
   * Every JMAP client here builds its session URL as
   * `${baseUrl}/.well-known/jmap` (RFC 8620 §2.2), so a `baseUrl` carrying a
   * path produces `https://host/jmap/.well-known/jmap` and a 404 that reads
   * like the server is wrong rather than the config. `mapping.json.example`
   * shipped exactly that mistake until 2026-08-08.
   *
   *   correct    https://mail.example.net
   *   WRONG      https://mail.example.net/jmap
   */
  readonly baseUrl: string;
  readonly user: string;
  readonly auth: JmapAuth;
}

/** IMAP/DAV target (second family, slice 0002). */
export interface ImapDavTarget {
  readonly type: 'imap-dav';
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly auth: SourceAuth;
  /** See {@link ImapTlsSetting}. Unset means `true`. */
  readonly tls?: ImapTlsSetting;
  /** See {@link ImapTlsVerifySetting}. Unset means `true`. */
  readonly tlsVerify?: ImapTlsVerifySetting;
}

/** CalDAV source for calendar data */
export interface CalDAVSource {
  readonly type: 'caldav';
  readonly url: string;
  readonly user: string;
  readonly auth: SourceAuth;
}

/** CardDAV source for contact data */
export interface CardDAVSource {
  readonly type: 'carddav';
  readonly url: string;
  readonly user: string;
  readonly auth: SourceAuth;
}

/** WebDAV source for file data */
export interface WebDAVSource {
  readonly type: 'webdav';
  readonly url: string;
  readonly user: string;
  readonly auth: SourceAuth;
}

/**
 * What to do with a Google Doc, Sheet or Slide (workplan 0042 T3).
 *
 * Native editor files are not files: they have no bytes, and reaching them means
 * asking Drive to EXPORT a rendering in a format somebody chose. That is lossy —
 * the original is not recoverable from a `.docx` — and, critically, it may not be
 * byte-stable across calls. If it is not, `contentHash` sees a change on every
 * pass and the migration rewrites every document forever.
 *
 * **The owner chooses per migration (0042 T0 Q3), and the default is `refuse`.**
 * Of the two failure modes available here — "your Docs did not migrate, and here
 * is why" and "your Docs are silently re-copied nightly, and their formatting
 * changed" — only the first is one an owner can act on.
 *
 * **ALL THREE HAVE NOW BEEN MEASURED** against one real Doc (2026-09-16, the
 * owner's tenant — 0042 T3 carries the numbers):
 *
 *   `export-odf`     NOT byte-stable. Nine draws across three runs, four sizes
 *                    in a four-byte window. Reading the zip index says where:
 *                    `settings.xml` — the ODF part holding application and view
 *                    settings — really changes, and the other 24 members are
 *                    only restamped.
 *   `export-office`  NOT byte-stable. Five draws, 17644 bytes EVERY time and
 *                    five different hashes — but NOTHING INSIDE THE DOCUMENT
 *                    MOVED. All nine members are byte-identical every draw and
 *                    only the zip's own modification stamps changed, so this is
 *                    a container defect, not a document one.
 *   `export-pdf`     Identical bytes five times. The first policy to survive.
 *
 * **THE SHEET AND THE SLIDE WERE MEASURED LATER THE SAME DAY, and they do not
 * agree.** A Sheet under `export-office` fails container-only exactly as the Doc
 * does — 5659 bytes every draw, all ten members byte-identical. A **Slide does
 * not**: five members genuinely change content, and normalising the container
 * leaves two draws still differing. So the structural hash rescues a Doc and a
 * Sheet and does nothing for a deck.
 *
 * **WHICH IS WHY A POLICY IS NO LONGER ALL-OR-NOTHING (owner's decision,
 * 2026-09-16).** `export-office` is usable, and the connector refuses the one
 * combination measured unstable — a Slide — per item, inside the sync loop's
 * boundary, so it lands in the failures queue with its reason while the rest of
 * the folder migrates. `EXPORT_STABILITY` in
 * `google-drive-source.types.ts` is the table; the preflight counts what a
 * policy will refuse so the number is on the confirm screen before the run.
 *
 * `export-odf` is refused for a Doc by the same rule, one format earlier.
 *
 * **AND SINCE 2026-09-23, NEITHER IS (ADR-0046, amended).** A document is now
 * copied again when Drive says it was edited, never because its bytes differ
 * (#1083), and a renamed one is paired by its Drive id (ADR-0030, amended). So
 * an export that differs between draws is copied once, and again only after an
 * edit: no combination is refused for what it measured, and every format
 * carries every kind.
 *
 * **The asymmetry decided everything here while a measurement could refuse,**
 * and it is still how to read the record. A red verdict is conclusive:
 * the claim a policy needs is universal — every document, every pass — so one
 * counterexample settles it. Five identical draws are not the mirror image; they
 * are one document, of one type, on one tenant, on one day — so a green here
 * means "measured and not disproved", never proof.
 * **Unmeasured is recorded and NOT refused**: refusing on absence of a
 * measurement would turn off paths that work today on the strength of a run
 * nobody has done.
 *
 * **WHICH COMBINATIONS ARE MEASURED IS IN `EXPORT_STABILITY`, NOT HERE.** This
 * comment used to end by listing what was still blank, and that list was wrong
 * within the day, twice: first when `export-pdf` measured stable on a Sheet and
 * a Slide, then when a Drawing did under both document policies. The paragraphs
 * above are dated on purpose and describe the runs that produced this decision;
 * the live state of the table is the table's business, and this file states it
 * once by pointing at it.
 *
 * Defined here rather than beside the connector because it is a product
 * decision that now appears in a mapping file, not part of Google's wire format.
 * `@openmig/connectors` re-exports it as `NativeFilePolicy` so there is exactly
 * one definition of the three values.
 */
export type GoogleNativeFilePolicy = 'refuse' | 'export-odf' | 'export-office' | 'export-pdf';

/**
 * Google Drive as a file source (workplan 0042).
 *
 * No `auth` block, and that is deliberate rather than an omission: the OAuth2
 * client id, client secret and refresh token are credentials, so they arrive the
 * way every other OAuth source's do — environment variables on the appliance, the
 * encrypted `SecretStore` under the managed edition — and never through a file
 * that lands in a support ticket.
 */
export interface GoogleDriveSource {
  readonly type: 'google-drive';
  /** Drive API base. Overridable for a proxy or a test; unset means Google's. */
  readonly baseUrl?: string;
  /**
   * The folder id the migration is rooted at. Unset means `root` — My Drive.
   *
   * A SHARED DRIVE is named here by its own id, which is how a store owned by no
   * single user becomes an ordinary mapping. What that does NOT do is enumerate
   * shared drives for you (`drives.list`), which stays 0042 T0 scoping work.
   */
  readonly rootFolderId?: string;
  /** See {@link GoogleNativeFilePolicy}. Unset means `refuse`. */
  readonly nativeFilePolicy?: GoogleNativeFilePolicy;
  /**
   * A format per kind, laid over `nativeFilePolicy` (workplan 0042 T9): a
   * kind named here is exported its own way, and a kind left out follows the
   * single setting. See {@link NativeFilePolicies}.
   */
  readonly nativeFilePolicies?: NativeFilePolicies;
  /**
   * The account whose Drive this is — required only under domain-wide
   * delegation (ADR-0033), where it is the impersonated SUBJECT. The
   * refresh-token flow carries the identity inside the token and ignores it.
   */
  readonly user?: string;
}

/**
 * Gmail as a MAIL source (workplan 0044).
 *
 * One field, because everything else is fixed by Google: the transport is IMAP
 * over XOAUTH2 at `imap.gmail.com:993` (so no host/port to mistype — the same
 * argument the O365 IMAP path records for its fixed endpoint), and the OAuth2
 * client id, secret and refresh token are credentials, so — exactly as
 * {@link GoogleDriveSource} explains — they arrive via environment variables on
 * the appliance or the encrypted `SecretStore` under the managed edition, never
 * through a file. The refresh token must be consented with the
 * `https://mail.google.com/` scope: it is the only scope Google's IMAP endpoint
 * accepts, and a Drive-consented token answers `invalid_scope` at mint time.
 */
export interface GmailSource {
  readonly type: 'gmail';
  /** The Gmail address the migration reads — XOAUTH2 authenticates a token FOR an address. */
  readonly user: string;
}

/**
 * Google Calendar as a calendar source (workplan 0045).
 *
 * One field, like {@link GmailSource} and for the same reasons: the endpoint
 * is fixed by Google (its CalDAV v2 principal for this address), the OAuth
 * client + refresh token are credentials and never appear in a file, and the
 * refresh token must be consented with the
 * `https://www.googleapis.com/auth/calendar` scope — Google's CalDAV endpoint
 * takes OAuth only.
 */
export interface GoogleCalendarSource {
  readonly type: 'google-calendar';
  /** The Google account whose calendars are read. */
  readonly user: string;
}

/**
 * Google Contacts as a contact source (workplan 0045).
 *
 * The CardDAV sibling of {@link GoogleCalendarSource}: fixed endpoint
 * (Google's CardDAV v1 principal), credentials via env/SecretStore, and a
 * refresh token consented with `https://www.googleapis.com/auth/carddav`.
 */
export interface GoogleContactsSource {
  readonly type: 'google-contacts';
  /** The Google account whose contacts are read. */
  readonly user: string;
}

/**
 * One Google ACCOUNT, several faces (workplan 0106 T3b).
 *
 * The same single field as the two above, and deliberately: a Google account
 * serves its faces from ONE address, and which faces this migration uses is
 * the mapping's ticked domains crossed with `PROVIDER_ACCOUNT_DOMAINS.google`
 * — never something stored here. A list of domains in the config would be a
 * second copy of the ticks, free to disagree with them.
 *
 * The per-domain builders resolve from the connection's KIND rather than from
 * this `type`, which is why one shape serves calendar and contact without a
 * branch. `type` is here because the config is echoed by the detail route and
 * parsed by the same reader an appliance's mapping file goes through — a
 * source config with no type reads as a row nobody can identify.
 */
export interface GoogleAccountSource {
  readonly type: 'google';
  /** The Google account whose calendars and contacts are read. */
  readonly user: string;
  /**
   * What becomes of its Google Docs — where this account carries files.
   *
   * The account's file face IS `GoogleDriveSource`'s connector
   * (`ACCOUNT_FACE_BUILDERS.google.file`), reading this key out of the stored
   * blob, so the answer has to be able to live here: until 2026-09-17 the
   * wizard could not even ask it, and every Doc in the owner's first real
   * migration was left behind under the `refuse` default.
   *
   * Carried by the reader rather than dropped, although the appliance builds
   * no file face from a `google` mapping file today (`build-deps.ts` branches
   * on `google-drive` for that). The day it does, this is the key it reads —
   * and a parser that quietly dropped it would hand that builder a
   * policy-free config and leave somebody's Docs behind for a reason nothing
   * on either side could show.
   */
  readonly nativeFilePolicy?: GoogleNativeFilePolicy;
  /** A format per kind, as on {@link GoogleDriveSource}, and carried for the same reason. */
  readonly nativeFilePolicies?: NativeFilePolicies;
}

/**
 * The `microsoft` ACCOUNT source (workplan 0114) — one Entra grant, four faces.
 *
 * `GoogleAccountSource`'s sibling, and the same shape for the same reason: the
 * per-domain builders resolve from the connection's KIND rather than from this
 * `type`, so one config serves mail, calendar, contacts and OneDrive without a
 * branch. `type` is here because the config is echoed by the detail route and
 * parsed by the same reader an appliance's mapping file goes through — a
 * source config with no type reads as a row nobody can identify.
 *
 * `tenantId` is OPTIONAL, which is where it differs from `graph`/`oauth2`.
 * Those ask a customer for their own Entra registration and cannot work
 * without knowing the directory. An account row that took the grant button has
 * no tenant of its own: the deployment's authority answers for it, which is
 * `common` unless an operator declared otherwise (ADR-0041, 0114 T1). A row
 * that DOES carry one keeps it — a customer using their own single-tenant
 * registration must not be sent to `common`.
 */
export interface MicrosoftAccountSource {
  readonly type: 'microsoft';
  /** The Microsoft 365 account whose mail, calendars, contacts and files are read. */
  readonly user: string;
  /** The directory to authenticate against, when this row carries its own. */
  readonly tenantId?: string;
}

/**
 * Microsoft OneDrive/SharePoint file source (workplan 0054) — the Graph drive
 * connector, wired at last. Same Entra registration and flow rules as the
 * other Graph sources; `mailbox` unset reads the signed-in user's drive
 * (/me, delegated), an address reads /users/{address}/drive under
 * application permissions (see docs/o365-application-access.md — reading
 * another user's OneDrive needs Files.Read.All, the scope workplan 0029
 * deliberately did NOT consent on the reference tenant; a customer grants it
 * to their own registration knowingly or reads /me per user).
 */
export interface GraphDriveFileSource {
  readonly type: 'graph-drive';
  readonly baseUrl?: string;
  readonly tenantId: string;
  /** Whose drive, when not the signed-in user's. See GraphCalendarSource.mailbox. */
  readonly mailbox?: string;
}

/**
 * Dropbox file source (workplan 0055). The credential trio lives beside the
 * config, per edition (env vars on the appliance, stored encrypted on
 * managed) — like every OAuth source here.
 */
export interface DropboxSource {
  readonly type: 'dropbox';
  /** Unset = the whole Dropbox; a path ('/Team') scopes the migration to it. */
  readonly rootPath?: string;
  /**
   * The format Paper docs arrive in (workplan 0150 T3), under the key Drive's
   * formats use, with a `paper` kind (D7). Unset refuses each one by name
   * (D1). See `DropboxNativeFilePolicies`.
   */
  readonly nativeFilePolicies?: DropboxNativeFilePolicies;
}

/**
 * Box file source (workplan 0056). Client id + secret live beside the config
 * per edition, like every OAuth source here — but there is NO refresh token:
 * Box rotates refresh tokens on every use, so the Client Credentials Grant
 * is used, and the SUBJECT (whose files) is named here on the config.
 */
export interface BoxSource {
  readonly type: 'box';
  /** The NUMERIC Box user id being migrated — one subject per mapping. */
  readonly userId: string;
  /** Unset = '0' (the account root, "All Files"); a folder id scopes to it. */
  readonly rootFolderId?: string;
}

/**
 * An EXPORT ARCHIVE as a source (workplan 0116 T1).
 *
 * The one source in this file whose credential is not a credential. Every
 * other member of `SourceConfig` names an account and something that proves
 * it; this one names **a file with a date on it**, because that is all a
 * gatekeeper hands the person. Google's Takeout and Apple's Data & Privacy
 * download are the two exports read today (`ARCHIVE_PROVIDERS`).
 *
 * There are consequences worth being explicit about, because a reader who
 * assumes the other members' shape will get them wrong:
 *
 *  - **It is a SNAPSHOT.** Every other source can be asked again and answers
 *    with today's state. An archive answers with the day it was prepared,
 *    forever. Nothing downstream may infer a deletion from an item's absence
 *    between two archives — 0116 §5's rule that an archive delta may only ADD.
 *  - **Nothing here is secret.** A path is not a password, so this config
 *    carries no encrypted half at all and the connection's credential record
 *    is empty. `secretFieldKeys('source', 'archive')` answering `[]` is the
 *    truth about this kind, not a gap in its descriptor.
 *  - **`provider` selects the reader.** It is not decoration and it is not
 *    derivable from the path: a folder full of `.zip` files says nothing about
 *    who made them, and opening an Apple export with Google's reader would
 *    report zero items rather than fail.
 */
export interface ArchiveSource {
  readonly type: 'archive';
  /** WHICH export, and therefore which reader opens it. */
  readonly provider: ArchiveProvider;
  /**
   * WHERE the archive is: a directory the appliance can read, or a path
   * inside a file source this product already reads (a Drive, a Dropbox —
   * every place Takeout will deliver to). Resolving one of those to bytes is
   * the caller's job, per 0116 §3; the reader's job starts at the inside.
   */
  readonly path: string;
  /**
   * WHICH STORE that path is in (workplan 0116 T4, the relay).
   *
   * `disk` — the default, and what every archive mapping written before
   * 2026-09-20 means — is the machine running the pass. It is the appliance's
   * route and only the appliance's: a managed run container is given a network
   * and no shared volume, so a path on a disk there names nothing (measured
   * 2026-09-05).
   *
   * `target` is the same path taken as relative to THIS MIGRATION'S OWN FILE
   * TARGET, read over the wire by byte range. That is where the relay puts the
   * parts, and it is equally the route for a person who put the export in
   * their own cloud themselves — on either edition, because hard rule 5 says
   * the editions do not differ. It is a file target and not a Nextcloud: the
   * read path is PROPFIND, GET and `Range`, which is WebDAV, and nothing in it
   * may ask which product is behind the URL (owner, 2026-09-20: *"we do
   * however have to anticipate people might have other targets then nextcloud
   * for files or photo's"*).
   *
   * Unset means `disk` — a default chosen so that not one existing mapping
   * changes meaning, which is the only defensible default when the two answers
   * are "a path here" and "a path somewhere else entirely".
   */
  readonly where?: ArchiveWhere;
  /**
   * HOW MANY PARTS the person says the export came in (workplan 0171 §2.3).
   *
   * Apple splits a large export into parts and nothing in the files says how
   * many there were, so a part that never arrived is invisible to a reader
   * left alone. With this number it counts the `.zip` files it finds and
   * refuses when there are fewer, naming both numbers. Absent means not asked:
   * nothing is counted, as before.
   */
  readonly parts?: number;
}

/** The stores an archive can be in — see {@link ArchiveSource.where}. */
export const ARCHIVE_WHERE = ['disk', 'target'] as const;

/** Which store holds the archive: the machine's own disk, or the migration's file target. */
export type ArchiveWhere = (typeof ARCHIVE_WHERE)[number];

/** Microsoft Graph Calendar source */
export interface GraphCalendarSource {
  readonly type: 'graph-calendar';
  readonly baseUrl?: string;
  readonly tenantId: string;
  /**
   * WHOSE mailbox to read, when it is not the signed-in user's own.
   *
   * Unset (the default, and what every existing mapping does) means `/me`
   * under delegated permissions. An address makes this a `/users/{address}`
   * read, which needs APPLICATION permissions and admin consent on the source
   * tenant — see `docs/o365-application-access.md`. That is how a SHARED
   * mailbox becomes an ordinary mapping (SAD §14.1 Pattern S): a shared store
   * has no interactive user to sign in as.
   *
   * Validated by `graph-scope.ts` before any request is built; a value that is
   * not a usable user principal name is refused with the reason.
   */
  readonly mailbox?: string;
}

/**
 * Microsoft To Do source (workplan 0114 T9) — the Graph calendar source's
 * sibling over the task domain: same registration, same optional `mailbox`
 * under application permissions, read at `/todo/lists` under `Tasks.Read`.
 */
export interface GraphTodoSource {
  readonly type: 'graph-todo';
  readonly baseUrl?: string;
  readonly tenantId: string;
  /** WHOSE lists to read when not the signed-in user's own — see `GraphCalendarSource.mailbox`. */
  readonly mailbox?: string;
}

/** Microsoft Graph Contacts source */
export interface GraphContactsSource {
  readonly type: 'graph-contacts';
  readonly baseUrl?: string;
  readonly tenantId: string;
  /**
   * WHOSE mailbox to read, when it is not the signed-in user's own.
   *
   * Unset (the default, and what every existing mapping does) means `/me`
   * under delegated permissions. An address makes this a `/users/{address}`
   * read, which needs APPLICATION permissions and admin consent on the source
   * tenant — see `docs/o365-application-access.md`. That is how a SHARED
   * mailbox becomes an ordinary mapping (SAD §14.1 Pattern S): a shared store
   * has no interactive user to sign in as.
   *
   * Validated by `graph-scope.ts` before any request is built; a value that is
   * not a usable user principal name is refused with the reason.
   */
  readonly mailbox?: string;
}

/** Microsoft Graph mail source (workplan 0023 — ADR-0006's IMAP-disabled fallback). */
export interface GraphMailSource {
  readonly type: 'graph-mail';
  readonly baseUrl?: string;
  readonly tenantId: string;
  /**
   * WHOSE mailbox to read, when it is not the signed-in user's own.
   *
   * Unset (the default, and what every existing mapping does) means `/me`
   * under delegated permissions. An address makes this a `/users/{address}`
   * read, which needs APPLICATION permissions and admin consent on the source
   * tenant — see `docs/o365-application-access.md`. That is how a SHARED
   * mailbox becomes an ordinary mapping (SAD §14.1 Pattern S): a shared store
   * has no interactive user to sign in as.
   *
   * Validated by `graph-scope.ts` before any request is built; a value that is
   * not a usable user principal name is refused with the reason.
   */
  readonly mailbox?: string;
}

/** CalDAV target for calendar data */
export interface CalDAVTarget {
  readonly type: 'caldav';
  readonly url: string;
  readonly user: string;
  readonly auth: SourceAuth;
}

/** CardDAV target for contact data */
export interface CardDAVTarget {
  readonly type: 'carddav';
  readonly url: string;
  readonly user: string;
  readonly auth: SourceAuth;
}

/** WebDAV target for file data */
export interface WebDAVTarget {
  readonly type: 'webdav';
  readonly url: string;
  readonly user: string;
  readonly auth: SourceAuth;
}

/** Per-domain sync configuration for multi-domain sync */
export interface DomainConfig {
  /** Whether this domain is enabled */
  readonly enabled: boolean;
  /** Source connector for this domain */
  readonly source: SourceConfig;
  /** Target writer for this domain */
  readonly target: TargetConfig;
  /** Optional per-domain concurrency override */
  readonly concurrency?: number;
  /**
   * Optional throttle configuration.
   *
   * NOT per-domain in effect, despite where it sits (0026 T1 item 4): every
   * domain's block is merged into ONE shared limiter —
   * `createThrottleLimiterFromMapping` takes the most restrictive
   * `maxConcurrent`/`requestsPerSecond` across domains. Since workplan 0050
   * that limiter is enforced on the DAV/file SOURCE connectors as well as the
   * mail source (every request takes a slot, keyed by host); the DAV target
   * writers keep their own reactive protection (`dav-retry`). The
   * most-restrictive merge errs in the safe direction (rule 4: no domain's
   * cap is ever exceeded), but a lower cap on one domain slows all of them.
   * True per-domain limiters are future work; until then, configure this as
   * "the mapping's limiter", not a per-domain one.
   */
  readonly throttleConfig?: Partial<ThrottleConfig>;
}

/** Per-domain configuration block for multi-domain sync */
export interface DomainsConfig {
  mail?: DomainConfig;
  calendar?: DomainConfig;
  contacts?: DomainConfig;
  files?: DomainConfig;
  /**
   * Tasks — VTODO components in a CalDAV collection (workplan 0113).
   *
   * A separate key rather than a flag on `calendar`, for the same reason the
   * domain is a separate tick: a target can carry one and refuse the other
   * (Google's CalDAV carries no VTODO at all), and per-domain source/target
   * overrides are exactly what a person needs when the two live in different
   * places.
   */
  tasks?: DomainConfig;
}

/**
 * The `domains` key each sync domain is configured under — the ONE place the
 * two vocabularies meet.
 *
 * They differ (`email`/`mail`, `contact`/`contacts`, `file`/`files`,
 * `task`/`tasks`) for historical reasons, and every translation between them
 * used to be written out by hand. `parseDomainsConfig` was one of those hand
 * copies, and on 2026-09-03 it was the copy that did not learn about tasks:
 * `DomainsConfig` declared `tasks`, `runAllDomains` read
 * `config.domains?.tasks?.enabled`, and the parser in between never filled it.
 * An OPTIONAL key nobody assigns is perfectly legal TypeScript, so nothing
 * compiled red — a mapping saying `"tasks": { "enabled": true }` simply had
 * its tasks reported `skipped`, forever, with no error anywhere.
 *
 * Keyed by `DiscoveryDomain`, so a sixth domain is a compile error HERE and
 * every reader below gains it for free.
 */
export const DOMAIN_CONFIG_KEY: Readonly<Record<DiscoveryDomain, keyof DomainsConfig>> = {
  email: 'mail',
  calendar: 'calendar',
  contact: 'contacts',
  file: 'files',
  task: 'tasks',
};

/**
 * Every key a `domains` block may carry, in domain order — which is also the
 * order a person ticks them, so a refusal lists them the way the wizard does.
 */
export const DOMAIN_CONFIG_KEYS: ReadonlyArray<keyof DomainsConfig> = DISCOVERY_DOMAINS.map(
  (d) => DOMAIN_CONFIG_KEY[d],
);

export type SourceConfig = ImapOAuth2Source | CalDAVSource | CardDAVSource | WebDAVSource | GraphCalendarSource | GraphContactsSource | GraphTodoSource | GraphMailSource | GraphDriveFileSource | GoogleDriveSource | GmailSource | GoogleCalendarSource | GoogleContactsSource | GoogleAccountSource | MicrosoftAccountSource | DropboxSource | BoxSource | ArchiveSource;
export type TargetConfig = JmapTarget | ImapDavTarget | CalDAVTarget | CardDAVTarget | WebDAVTarget;

export interface ScheduleConfig {
  readonly cron: string;
}

export interface MappingConfig {
  readonly tenantId: string;
  readonly mappingId: string;
  /**
   * What to call this migration in the emails Ownpace sends. Optional.
   *
   * `mappingId` is a SEED — it is hashed into the `mailbox_mapping` row id
   * (`uuidFromString`) and matched against `mailbox_mapping.name` to claim a
   * pre-2026-09-05 row, so changing it re-keys the mapping and orphans its
   * ledger. The shipped example makes it a UUID, and every appliance that
   * copied it got "Migration: 11111111-1111-4111-8111-111111111111" in its
   * mail with no way out that did not cost them their history.
   *
   * This is that way out: a label, read only when an email is rendered, that
   * touches neither the seed nor the row. Absent means the mail keeps naming
   * the mapping by its `mappingId`, exactly as before.
   */
  readonly name?: string;
  readonly source: SourceConfig;
  readonly target: TargetConfig;
  readonly schedule?: ScheduleConfig;
  /** Max messages processed in parallel per folder (bounds throughput and peak memory). */
  readonly concurrency?: number;
  /** Optional per-domain configuration for multi-domain sync */
  readonly domains?: DomainsConfig;
  /**
   * What to do when the DESTINATION already holds an item under our natural key.
   *
   *  - `skip` (default) — adopt it: record it as migrated and leave the
   *    destination's copy exactly as it is. Non-destructive, and what the
   *    product has always done.
   *  - `fail` — stop this domain's pass and surface it, for an operator who
   *    would rather look before anything is recorded as migrated.
   *
   * There is deliberately no `overwrite`. `TargetWriter` is specified "NEVER
   * deletes or overwrites (non-destructive)" — hard rule 2 — so source-wins
   * would break a documented invariant of every writer, and that needs an ADR
   * and an owner decision, not a config flag.
   *
   * Discovery reports the collision count before the run either way, so `skip`
   * is an informed default rather than a silent one.
   */
  readonly onCollision?: 'skip' | 'fail';
  /**
   * Which §14.1 shared-address pattern this mapping is (workplan 0027 T3).
   *
   * Almost always omitted: an ordinary personal mailbox is neither pattern.
   *
   *  - `shared_s` — a SHARED MAILBOX. The full folder tree is copied
   *    idempotently, which is the existing mail path unchanged; what makes it
   *    Pattern S is that `source.mailbox` names the shared address, so the
   *    source reads `/users/{address}` rather than `/me`. Setting it is a
   *    declaration checked against the source, not a switch that changes how
   *    the copy runs.
   *  - `distribution_d` — REFUSED here. A distribution list usually has no
   *    message store, so a mapping for one would copy nothing and report a
   *    successful, empty migration. What migrates is the definition and the
   *    member list, by hand (0027 T2's runbook).
   */
  readonly pattern?: 'shared_s';
  /**
   * Mail folders to leave behind, by their RFC 6154 special-use role.
   *
   * Defaults to `['trash', 'junk']`, and that default is the fix for something
   * nobody had decided: nothing filtered on special-use at all, so a migration
   * copied the owner's Deleted Items and Junk into their new mailbox alongside
   * everything else. Almost nobody wants that — they threw those away — and it
   * had never been asked.
   *
   * Set it to `[]` to migrate everything, which is a legitimate answer for
   * anyone who treats Deleted Items as an archive. Discovery reports what would
   * be skipped and how many items are in it either way, so the default is
   * informed rather than silent.
   *
   * There is a second reason to leave the trash behind, and it is the more
   * interesting one. An item sitting in Deleted Items is EXPLICIT evidence that
   * the owner deleted it — far better evidence than the absence-counting the
   * deletions queue has to fall back on. Once the trash is out of scope as
   * content, it becomes available as a signal.
   *
   * Mail only for now. Calendar and contacts have no trash in the collection
   * listing, and a Nextcloud file trashbin lives at its own endpoint we do not
   * read.
   */
  readonly excludeSpecialUse?: ReadonlyArray<SpecialUse>;
  /**
   * NO LONGER READ, since alpha.21 (ADR-0024's amendment of 2026-11-25,
   * workplan 0173). It was gate 1 of deleting by hand: off unless a mapping
   * set it `true`. The owner removed that switch, so deleting by hand needs
   * nothing turned on, in both editions, and there is no way to turn it off.
   *
   * Still PARSED, strictly as a boolean, so a file that has it keeps loading
   * (the root of a mapping file ignores unknown keys, so a removed key would
   * be ignored without a word, `false` included). Nothing reads it but
   * `ignoredDeleteSwitchWarning`, which the appliance logs once at start for
   * a mapping whose file says `false`. It can be removed from the file.
   */
  readonly allowApplyDeletions?: boolean;
  /**
   * Apply open RELOCATIONS unattended, at the end of each file pass
   * (ADR-0031, accepted 2026-08-16).
   *
   * Defaults to `false`: its own switch, and the one switch left on the
   * destructive path (ADR-0031; until alpha.21 it also needed
   * `allowApplyDeletions`, which is no longer read). It is the same
   * capability as deleting by hand (removing our copy from the target), run
   * without a human pressing the button, which is why four EXTRA gates stand
   * in front of it: the pairing must be unique,
   * the relocation must have survived a pass, the mass breaker decides for
   * the whole pass, and at most `AUTO_APPLY_RELOCATIONS_CAP` items go per
   * pass. Deletions are never auto-applied.
   */
  readonly autoApplyRelocations?: boolean;
  /**
   * Put everything this mapping writes under one folder on the TARGET.
   *
   * THE CHOICE THIS ENCODES (owner decision 2026-08-16): when several sources
   * migrate into one target account, some owners want them MERGED — one inbox,
   * one file tree, the new platform as the single place — and some want a
   * subfolder per source (`Gmail/…`, `O365/…`). Merging is the default,
   * because working in the new platform as one thing is this product's
   * philosophy; the prefix is the opt-in for the other camp.
   *
   * Applies to the domains whose targets are PATH-SHAPED: mail folders and
   * file directories. Calendars and contacts merge regardless — their items
   * are UID-keyed and their collections are not trees, so a prefix would
   * rename collections rather than organise them.
   *
   * The ledger keeps recording SOURCE collections (move detection depends on
   * that), and the destructive path learns the prefix separately so an IMAP
   * removal opens the mailbox the copy actually lives in. Root-relative, no
   * leading or trailing slash, no `.`/`..` segments; absent or empty = merge.
   *
   * Set it when the mapping is created. Changing it later strands nothing —
   * every existing copy stays tracked at its recorded target id — but NEW
   * items land under the new prefix, so the target ends up with both layouts.
   */
  readonly targetFolderPrefix?: string;
  /**
   * Copy only the last 90 days of mail, files and calendars, and all contacts
   * and tasks (workplan 0170 §5.1). For a person trying a destination with
   * their fresh data; absent for a migration of everything, which needs no
   * setting at all, since the last 90 days first is how every first copy runs.
   *
   * Broadened by removing it, never added to a migration that had none
   * (`config-revision.ts`). Managed reads it from the mapping's
   * `source_config_override`; the appliance from its mapping file, and writes
   * the `anchor` itself when it first records the mapping.
   */
  readonly recentOnly?: RecentOnlySetting;
  /**
   * What this migration does with a calendar somebody else shares with the
   * account (workplan 0171 T6): left to its owner's migration, except the ones
   * chosen here. Absent copies them all, which is what every migration from
   * before 2026-12-24 does and goes on doing.
   *
   * Managed writes it when a migration is made and reads it from the mapping's
   * `source_config_override`; the appliance reads it from its mapping file.
   */
  readonly calendars?: CalendarsSetting;
}

/**
 * Validate a mapping's `recentOnly` (workplan 0170 §5.1, §5.4), or refuse with
 * the reason. One parser for the appliance's mapping file and managed's
 * stored override.
 *
 * `days` is 90, the only window this product offers: a file that names another
 * number is told so, rather than given a window nobody chose. `anchor`, when
 * present, is an ISO 8601 instant.
 */
export function parseRecentOnly(value: unknown): RecentOnlySetting | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ConfigError(`recentOnly: must be an object such as { "days": ${RECENT_WINDOW_DAYS} }`);
  }
  const record = value as Record<string, unknown>;
  const stranger = Object.keys(record).find((key) => key !== 'days' && key !== 'anchor');
  if (stranger !== undefined) {
    throw new ConfigError(`recentOnly.${stranger}: no such setting (expected days, anchor)`);
  }
  if (record.days !== RECENT_WINDOW_DAYS) {
    throw new ConfigError(
      `recentOnly.days: must be ${RECENT_WINDOW_DAYS}, the last ${RECENT_WINDOW_DAYS} days ` +
        'are the one window a migration offers',
    );
  }
  if (record.anchor === undefined) return { days: RECENT_WINDOW_DAYS };
  if (typeof record.anchor !== 'string' || !Number.isFinite(Date.parse(record.anchor))) {
    throw new ConfigError('recentOnly.anchor: must be an ISO 8601 date and time, such as 2026-11-24T10:00:00Z');
  }
  return { days: RECENT_WINDOW_DAYS, anchor: new Date(record.anchor).toISOString() };
}

/**
 * Whether a migration's row says it copies only the last 90 days: its
 * `source_config_override`, where both editions keep the setting. A value the
 * parser refuses throws, as a pass over it does (hard rule 9).
 */
export function copiesOnlyRecent(override: unknown): boolean {
  return parseRecentOnly((override as Record<string, unknown> | null | undefined)?.[RECENT_ONLY_FIELD]) !== undefined;
}

/**
 * Validate a mapping's `calendars` (workplan 0171 T6), or refuse with the
 * reason. One parser for the appliance's mapping file and managed's stored
 * override and requests.
 *
 * An empty object is refused rather than read as either answer: a person who
 * wrote `"calendars": {}` meant one of the two, and the wrong one is found out
 * when a calendar is missing.
 */
export function parseCalendars(value: unknown): CalendarsSetting | undefined {
  if (value === undefined) return undefined;
  const shape = '{ "copyNotOwned": [] }';
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ConfigError(`calendars: must be an object such as ${shape}`);
  }
  const record = value as Record<string, unknown>;
  const stranger = Object.keys(record).find((key) => key !== 'copyNotOwned');
  if (stranger !== undefined) {
    throw new ConfigError(`calendars.${stranger}: no such setting (expected copyNotOwned)`);
  }
  const { copyNotOwned } = record;
  if (copyNotOwned === 'all') return { copyNotOwned };
  if (!Array.isArray(copyNotOwned) || copyNotOwned.some((path) => typeof path !== 'string' || path.trim() === '')) {
    throw new ConfigError(
      'calendars.copyNotOwned: must be the paths of the calendars to copy, or "all". An empty list, ' +
        `${shape}, leaves every calendar somebody else shares to its owner's migration`,
    );
  }
  return { copyNotOwned: [...new Set(copyNotOwned as string[])] };
}

/**
 * A migration's `calendars` setting off its row: its `source_config_override`,
 * as `copiesOnlyRecent` reads the 90-day one. A value the parser refuses
 * throws, so a pass over it fails rather than copying what was left out.
 */
export function calendarsOf(override: unknown): CalendarsSetting | undefined {
  return parseCalendars((override as Record<string, unknown> | null | undefined)?.[CALENDARS_FIELD]);
}

/**
 * A source's stored override without the settings that are the MIGRATION'S OWN:
 * what is left is about the source, and is what a connector, a connection's
 * test and a page's `sourceConfig` are given.
 *
 * One list, because it was written out where each of them reads the override,
 * and a second setting added to one of those places is a setting the others
 * hand to a connector.
 */
export function withoutTheMigrationsOwn(override: unknown): Record<string, unknown> {
  const { [RECENT_ONLY_FIELD]: _recentOnly, [CALENDARS_FIELD]: _calendars, ...own } =
    (override as Record<string, unknown> | null | undefined) ?? {};
  return own;
}

/**
 * Validate a mapping's `targetFolderPrefix`, or refuse with the reason.
 *
 * ONE definition for both editions (hard rule 5): the appliance's mapping file
 * and the managed create API refuse the same shapes in the same words. The
 * rules exist because every rejected shape is a real bug somewhere downstream:
 * a leading slash makes a WebDAV path absolute and escapes the account root, a
 * `..` climbs out of it, an empty segment writes `a//b`, and a backslash is a
 * different separator on exactly the servers where that matters.
 */
export function parseTargetFolderPrefix(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new ConfigError('targetFolderPrefix: must be a string when present');
  }
  const trimmed = withoutEither(value, '/');
  if (trimmed === '') return undefined; // '' and '/' both mean "merge"
  if (trimmed.includes('\\')) {
    throw new ConfigError(
      "targetFolderPrefix: use '/' as the separator — a backslash is a literal character " +
        'on the servers this writes to, not a path boundary.',
    );
  }
  for (const segment of trimmed.split('/')) {
    if (segment === '' || segment === '.' || segment === '..') {
      throw new ConfigError(
        `targetFolderPrefix: "${value}" contains an empty, '.' or '..' segment. The prefix is ` +
          'a folder path under the target account root, and those segments would escape or ' +
          'mangle it.',
      );
    }
  }
  return trimmed;
}

/**
 * Compose a target collection path under the mapping's prefix.
 *
 * The one composition, used by the sync engines (creating folders) and the
 * destructive path (naming the mailbox a removal must open). Two definitions
 * that "should" agree is how an IMAP removal ends up opening `INBOX` while the
 * copy lives in `Gmail/INBOX`.
 */
export function applyTargetFolderPrefix(prefix: string | undefined, path: string): string {
  if (!prefix) return path;
  return path ? `${prefix}/${path}` : prefix;
}

/**
 * What `excludeSpecialUse` means when the config does not say.
 *
 * Trash and Junk. Inbox, Sent, Drafts and Archive are all things the owner
 * chose to keep; these two are the ones they chose to discard, and copying them
 * into a fresh mailbox is a surprise rather than a service.
 */
export const DEFAULT_EXCLUDE_SPECIAL_USE: ReadonlyArray<SpecialUse> = ['trash', 'junk'];

/**
 * The role a mail folder is left out for, or undefined when it is copied: its
 * own, or that of the Trash or Spam folder it lies in. The one rule, which the
 * pass keeps folders by (`runShadowPass`) and the count before *Start* asks of
 * each folder (`DiscoverOptions.isExcluded`): the count promised the mail in
 * Trash and Spam, which no pass copies, and both took a folder deleted in
 * Outlook, which lies in Deleted Items with its mail, for one to copy
 * (2026-12-23).
 */
export function mailFolderLeftOut(
  folder: { readonly specialUse?: SpecialUse; readonly insideOf?: 'trash' | 'junk' },
  excluded: ReadonlyArray<SpecialUse> = DEFAULT_EXCLUDE_SPECIAL_USE,
): SpecialUse | undefined {
  return [folder.specialUse, folder.insideOf].find((role) => role !== undefined && excluded.includes(role));
}

/** Every value `excludeSpecialUse` accepts. */
const SPECIAL_USE_VALUES: ReadonlyArray<SpecialUse> = [
  'inbox',
  'sent',
  'drafts',
  'archive',
  'junk',
  'trash',
  'normal',
];

/**
 * Validate `excludeSpecialUse`, rejecting roles that do not exist.
 *
 * Loudly, because a typo here silently migrates the thing the owner asked to
 * leave behind — the failure mode is "we copied your deleted mail after you
 * told us not to", which is exactly the kind of quiet wrong answer a config
 * parser exists to prevent.
 */
export function parseExcludeSpecialUse(v: unknown): ReadonlyArray<SpecialUse> | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) {
    throw new ConfigError('excludeSpecialUse must be an array of special-use role names');
  }
  const out: SpecialUse[] = [];
  for (const entry of v) {
    if (typeof entry !== 'string' || !SPECIAL_USE_VALUES.includes(entry as SpecialUse)) {
      throw new ConfigError(
        `excludeSpecialUse: '${String(entry)}' is not a special-use role. ` +
          `Expected one of: ${SPECIAL_USE_VALUES.join(', ')}.`,
      );
    }
    out.push(entry as SpecialUse);
  }
  return out;
}

/**
 * Why a distribution list cannot be a mailbox mapping (workplan 0027 T3).
 *
 * Exported and shared because THREE doors have to refuse it in the same
 * words: an appliance config file (`parsePattern`, below), a mapping built in
 * code (`assertMappingPattern` in `@openmig/core`), and the managed create /
 * update API. Three hand-written variants of one refusal is three chances for
 * one of them to drift into being wrong, or to quietly stop refusing at all.
 *
 * It lives in `shared` rather than `core` because the config parser is here
 * and `shared` is the base package — nothing above it can lend it a string.
 */
export const DISTRIBUTION_D_NOT_A_MAPPING =
  "'distribution_d' cannot be a mapping. A distribution list has no message store to copy — " +
  'what migrates is the group definition and its member list, which is a manual step (see the ' +
  'shared-addresses runbook). A mapping for one would connect, find nothing, and report a ' +
  'successful, empty migration.';

/**
 * Validate `pattern`, refusing the one that cannot work (workplan 0027 T3).
 *
 * `distribution_d` is a legal value of the LEDGER column and an illegal value
 * here, and the asymmetry is deliberate: `group_def` records that an address
 * IS a distribution list, while a `mailbox_mapping` for one would connect,
 * find no store, and report a clean empty migration. The refusal names the
 * runbook so the reader learns what to do instead of only what not to.
 */
function parsePattern(v: unknown): 'shared_s' | undefined {
  if (v === undefined) return undefined;
  if (v === 'shared_s') return v;
  if (v === 'distribution_d') throw new ConfigError(`pattern: ${DISTRIBUTION_D_NOT_A_MAPPING}`);
  throw new ConfigError("pattern: expected 'shared_s' (a shared mailbox) or nothing");
}

/** Validate `onCollision`, rejecting anything we do not actually implement. */
function parseOnCollision(v: unknown): 'skip' | 'fail' | undefined {
  if (v === undefined) return undefined;
  if (v === 'skip' || v === 'fail') return v;
  // Named explicitly, because it is the value an operator is most likely to
  // reach for and its absence is a deliberate architectural position, not an
  // oversight.
  if (v === 'overwrite') {
    throw new ConfigError(
      "onCollision: 'overwrite' is not supported — target writers are non-destructive by " +
        "specification (hard rule 2). Use 'skip' to keep the destination's copy, or 'fail' to " +
        'stop and look.',
    );
  }
  throw new ConfigError("onCollision: expected 'skip' or 'fail'");
}

function asRecord(v: unknown, path: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    throw new ConfigError(`${path}: expected an object`);
  }
  return v as Record<string, unknown>;
}

function reqString(obj: Record<string, unknown>, key: string, path: string): string {
  const v = obj[key];
  if (typeof v !== 'string' || v.length === 0) {
    throw new ConfigError(`${path}: expected a non-empty string`);
  }
  return v;
}

/**
 * A Graph source's Microsoft tenant: required, and in one of the three forms
 * Microsoft takes (alpha.27), so a mapping file with a malformed one is
 * refused where it is read, naming the field, rather than at the first sync.
 */
function reqMicrosoftTenant(obj: Record<string, unknown>, path: string): string {
  // Trimmed first, as the `microsoft` source's tenant is and as a pass reads
  // a stored one, so a value pasted with a space around it is the same value.
  const tenant = reqString(obj, 'tenantId', path).trim();
  if (tenant === '') throw new ConfigError(`${path}: expected a non-empty string`);
  if (!isMicrosoftTenant(tenant)) throw new ConfigError(`${path}: ${MICROSOFT_TENANT_FORMS}`);
  return tenant;
}

function reqInt(obj: Record<string, unknown>, key: string, path: string): number {
  const v = obj[key];
  if (typeof v !== 'number' || !Number.isInteger(v)) {
    throw new ConfigError(`${path}: expected an integer`);
  }
  return v;
}

function parseSourceAuth(obj: Record<string, unknown>): SourceAuth {
  const kind = reqString(obj, 'kind', 'source.auth.kind');
  if (kind === 'xoauth2') return { kind: 'xoauth2', tokenFromEnv: reqString(obj, 'tokenFromEnv', 'source.auth.tokenFromEnv') };
  if (kind === 'login') return { kind: 'login', passwordFromEnv: reqString(obj, 'passwordFromEnv', 'source.auth.passwordFromEnv') };
  throw new ConfigError(`source.auth.kind: unsupported "${kind}" (expected "xoauth2" or "login")`);
}

function parseSource(obj: Record<string, unknown>): SourceConfig {
  const type = reqString(obj, 'type', 'source.type');
  if (type === 'imap-oauth2') {
    return {
      type: 'imap-oauth2',
      host: reqString(obj, 'host', 'source.host'),
      port: reqInt(obj, 'port', 'source.port'),
      user: reqString(obj, 'user', 'source.user'),
      auth: parseSourceAuth(asRecord(obj.auth, 'source.auth')),
      // Omitted rather than defaulted here: the default belongs at the one
      // place that builds the client, so there is a single answer to "what
      // happens when tls is unset" instead of one per parser. See ImapTlsSetting.
      ...(obj.tls === undefined ? {} : { tls: reqBoolean(obj, 'tls', 'source.tls') }),
      ...(obj.tlsVerify === undefined
        ? {}
        : { tlsVerify: reqBoolean(obj, 'tlsVerify', 'source.tlsVerify') }),
    };
  }
  if (type === 'caldav') {
    return {
      type: 'caldav',
      url: reqString(obj, 'url', 'source.url'),
      user: reqString(obj, 'user', 'source.user'),
      auth: parseSourceAuth(asRecord(obj.auth, 'source.auth')),
    };
  }
  if (type === 'carddav') {
    return {
      type: 'carddav',
      url: reqString(obj, 'url', 'source.url'),
      user: reqString(obj, 'user', 'source.user'),
      auth: parseSourceAuth(asRecord(obj.auth, 'source.auth')),
    };
  }
  if (type === 'webdav') {
    return {
      type: 'webdav',
      url: reqString(obj, 'url', 'source.url'),
      user: reqString(obj, 'user', 'source.user'),
      auth: parseSourceAuth(asRecord(obj.auth, 'source.auth')),
    };
  }
  if (type === 'graph-calendar') {
    return {
      type: 'graph-calendar',
      baseUrl: obj['baseUrl'] as string | undefined,
      tenantId: reqMicrosoftTenant(obj, 'source.tenantId'),
      // Optional: unset means the signed-in user (/me). See the type's comment.
      ...(obj['mailbox'] === undefined ? {} : { mailbox: String(obj['mailbox']) }),
    };
  }
  if (type === 'graph-contacts') {
    return {
      type: 'graph-contacts',
      baseUrl: obj['baseUrl'] as string | undefined,
      tenantId: reqMicrosoftTenant(obj, 'source.tenantId'),
      // Optional: unset means the signed-in user (/me). See the type's comment.
      ...(obj['mailbox'] === undefined ? {} : { mailbox: String(obj['mailbox']) }),
    };
  }
  if (type === 'graph-todo') {
    return {
      type: 'graph-todo',
      baseUrl: obj['baseUrl'] as string | undefined,
      tenantId: reqMicrosoftTenant(obj, 'source.tenantId'),
      // Optional: unset means the signed-in user (/me). See the type's comment.
      ...(obj['mailbox'] === undefined ? {} : { mailbox: String(obj['mailbox']) }),
    };
  }
  if (type === 'dropbox') {
    return parseDropboxSource(obj);
  }
  if (type === 'archive') {
    return parseArchiveSource(obj);
  }
  if (type === 'box') {
    return {
      type: 'box',
      // Required: the Client Credentials Grant reads nobody without a subject.
      userId: reqString(obj, 'userId', 'source.userId'),
      ...(obj['rootFolderId'] === undefined
        ? {}
        : { rootFolderId: reqString(obj, 'rootFolderId', 'source.rootFolderId') }),
    };
  }
  if (type === 'graph-drive') {
    return {
      type: 'graph-drive',
      baseUrl: obj['baseUrl'] as string | undefined,
      tenantId: reqMicrosoftTenant(obj, 'source.tenantId'),
      // Optional: unset means the signed-in user (/me). See the type's comment.
      ...(obj['mailbox'] === undefined ? {} : { mailbox: String(obj['mailbox']) }),
    };
  }
  if (type === 'graph-mail') {
    return {
      type: 'graph-mail',
      baseUrl: obj['baseUrl'] as string | undefined,
      tenantId: reqMicrosoftTenant(obj, 'source.tenantId'),
      // Optional: unset means the signed-in user (/me). See the type's comment.
      ...(obj['mailbox'] === undefined ? {} : { mailbox: String(obj['mailbox']) }),
    };
  }
  if (type === 'google-drive') {
    return parseGoogleDriveSource(obj);
  }
  if (type === 'gmail') {
    return {
      type: 'gmail',
      user: reqString(obj, 'user', 'source.user'),
    };
  }
  if (type === 'google-calendar') {
    return {
      type: 'google-calendar',
      user: reqString(obj, 'user', 'source.user'),
    };
  }
  if (type === 'google-contacts') {
    return {
      type: 'google-contacts',
      user: reqString(obj, 'user', 'source.user'),
    };
  }
  if (type === 'google') {
    return {
      type: 'google',
      user: reqString(obj, 'user', 'source.user'),
      // Read through the SAME validator the `google-drive` row's policy goes
      // through, so one spelling of a policy cannot be refused on one kind and
      // accepted on the other.
      ...(obj['nativeFilePolicy'] === undefined
        ? {}
        : { nativeFilePolicy: parseNativeFilePolicy(obj['nativeFilePolicy']) }),
      ...(obj['nativeFilePolicies'] === undefined
        ? {}
        : { nativeFilePolicies: parseNativeFilePolicies(obj['nativeFilePolicies']) }),
    };
  }
  if (type === 'microsoft') {
    // `tenantId` optional and only set when present — the deployment's
    // authority answers for a row that took the grant button, and an empty
    // string here would build `login.microsoftonline.com//oauth2/v2.0/…`
    // (0114 T1's first refusal).
    const tenantId = (obj.tenantId === undefined ? '' : String(obj.tenantId)).trim();
    if (tenantId !== '' && !isMicrosoftTenant(tenantId)) {
      throw new ConfigError(`source.tenantId: ${MICROSOFT_TENANT_FORMS}`);
    }
    return {
      type: 'microsoft',
      user: reqString(obj, 'user', 'source.user'),
      ...(tenantId === '' ? {} : { tenantId }),
    };
  }
  throw new ConfigError(`source.type: unsupported "${type}" (expected "imap-oauth2", "caldav", "carddav", "webdav", "graph-calendar", "graph-contacts", "graph-todo", "graph-mail", "google-drive", "gmail", "google-calendar", "google-contacts", "google", or "microsoft")`);
}

/**
 * Validate a Google Drive source's settings — from a mapping FILE or from a
 * managed connection's stored `config` blob.
 *
 * Exported, and called by both editions, because hard rule 5 says they do not
 * differ in behaviour: a `nativeFilePolicy` the appliance refuses must not be a
 * `nativeFilePolicy` the managed edition silently accepts and then ignores. The
 * managed `config` column is untyped JSON, so without this it would be read with
 * casts and no validation at all.
 *
 * `type` is not required in the input — a stored connection carries its provider
 * in its own `kind` column, not in the blob — and is always set on the way out.
 */
export function parseGoogleDriveSource(obj: Record<string, unknown>): GoogleDriveSource {
  return {
    type: 'google-drive',
    ...(obj['baseUrl'] === undefined
      ? {}
      : { baseUrl: reqString(obj, 'baseUrl', 'source.baseUrl') }),
    // Unset means `root` (My Drive). Present-but-empty is refused rather than
    // silently treated as unset: an empty string here would migrate the whole
    // of My Drive when the operator meant one shared drive.
    ...(obj['rootFolderId'] === undefined
      ? {}
      : { rootFolderId: reqString(obj, 'rootFolderId', 'source.rootFolderId') }),
    ...(obj['user'] === undefined ? {} : { user: reqString(obj, 'user', 'source.user') }),
    ...(obj['nativeFilePolicy'] === undefined
      ? {}
      : { nativeFilePolicy: parseNativeFilePolicy(obj['nativeFilePolicy']) }),
    ...(obj['nativeFilePolicies'] === undefined
      ? {}
      : { nativeFilePolicies: parseNativeFilePolicies(obj['nativeFilePolicies']) }),
  };
}

/**
 * Validate a Dropbox source's settings — from a mapping FILE or from a managed
 * connection's stored `config` blob (workplan 0150 T3 (c)).
 *
 * Exported, and called by both editions, for the reason
 * `parseGoogleDriveSource` is: a format for Paper docs the appliance refuses
 * must not be one the managed edition stores and then ignores (hard rule 5).
 * `type` is not required in the input, and is always set on the way out.
 */
export function parseDropboxSource(obj: Record<string, unknown>): DropboxSource {
  // Drive's one format for every kind, written on a Dropbox source by analogy,
  // would be read as nothing, and every Paper doc refused for a reason the
  // file does not show. Said where it was typed, with the key that works.
  if (obj['nativeFilePolicy'] !== undefined) {
    throw new ConfigError(
      'source.nativeFilePolicy: a Dropbox source has no single format for every kind. Its ' +
        'Paper docs take theirs from source.nativeFilePolicies, such as { "paper": "markdown" }.',
    );
  }
  return {
    type: 'dropbox',
    ...(obj['rootPath'] === undefined
      ? {}
      : { rootPath: reqString(obj, 'rootPath', 'source.rootPath') }),
    ...(obj['nativeFilePolicies'] === undefined
      ? {}
      : { nativeFilePolicies: parseDropboxNativeFilePolicies(obj['nativeFilePolicies']) }),
  };
}

/**
 * A Dropbox migration's format per kind (workplan 0150 T3 (a)), refusing BY
 * NAME a kind that is not Dropbox's and a format Dropbox does not export
 * Paper docs in, as `parseNativeFilePolicies` does for Drive's. A Google kind
 * here is refused too: it would be read as nothing, and the Paper docs would
 * stay refused for a reason no screen shows.
 */
function parseDropboxNativeFilePolicies(value: unknown): DropboxNativeFilePolicies {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ConfigError(
      'source.nativeFilePolicies: expected an object naming a format for Paper docs, such as ' +
        `{ "paper": "markdown" }, got ${JSON.stringify(value)}`,
    );
  }
  const policies: { paper?: DropboxNativeFilePolicies['paper'] } = {};
  for (const [kind, policy] of Object.entries(value)) {
    if (!(DROPBOX_NATIVE_KINDS as ReadonlyArray<string>).includes(kind)) {
      throw new ConfigError(
        `source.nativeFilePolicies: unknown kind ${JSON.stringify(kind)} for a Dropbox source ` +
          `(expected ${DROPBOX_NATIVE_KINDS.map((k) => `"${k}"`).join(', ')}).`,
      );
    }
    if (!isDropboxPaperPolicy(policy)) {
      throw new ConfigError(
        `source.nativeFilePolicies.paper: unsupported ${JSON.stringify(policy)} (expected ` +
          `${DROPBOX_PAPER_POLICIES.map((p) => `"${p}"`).join(', ')}). "refuse" is the default and ` +
          'reports each Paper doc as not migrated, with a reason; "markdown" and "html" ask Dropbox ' +
          'to export it, and it arrives under its name with the suffix appended (Notes.paper.md).',
      );
    }
    policies.paper = policy;
  }
  return policies;
}

/**
 * Validate an EXPORT ARCHIVE source (workplan 0116 T1), for both editions.
 *
 * Exported for the same reason `parseGoogleDriveSource` is: the managed create
 * route stores this blob through this function rather than casting into the
 * untyped `config` column, so an archive the appliance's mapping file would
 * refuse is not one the API quietly writes (hard rule 5).
 *
 * BOTH fields are required and the provider is checked against the list rather
 * than cast. That check is the one that matters here, because the reader
 * downstream cannot make it: opening an Apple export with Google's reader
 * finds no photo tree, and the best it can then say is that this archive holds
 * no Google Photos — a true sentence, arriving a week and 25 GB too late, and
 * about the wrong product entirely. The door knows which reader was asked for;
 * it is the only place the mismatch is cheap to catch.
 *
 * `type` is not required in the input — a stored connection carries its kind in
 * its own column, not in the blob — and is always set on the way out.
 */
export function parseArchiveSource(obj: Record<string, unknown>): ArchiveSource {
  const provider = reqString(obj, 'provider', 'source.provider');
  if (!isArchiveProvider(provider)) {
    throw new ConfigError(
      `source.provider: expected one of ${ARCHIVE_PROVIDERS.join(', ')} — the export this ` +
        `archive came from, which is what selects the reader that can open it — got ${provider}`,
    );
  }
  return {
    type: 'archive',
    provider,
    path: reqString(obj, 'path', 'source.path'),
    ...(obj['where'] === undefined ? {} : { where: parseArchiveWhere(obj['where']) }),
    ...(obj['parts'] === undefined ? {} : { parts: parseArchiveParts(obj['parts']) }),
  };
}

/**
 * Validate the part count the person gave (workplan 0171 §2.3): a whole
 * number from 1. Refused by name rather than dropped, because dropped it
 * would mean "not counted" — and a missing part would then pass in silence.
 */
function parseArchiveParts(value: unknown): number {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1) return value;
  throw new ConfigError(
    `source.parts: expected a whole number from 1 — how many parts the export came in — got ${JSON.stringify(value)}`,
  );
}

/**
 * Validate WHICH STORE an archive is in, refusing anything else BY NAME.
 *
 * The same shape as `parseNativeFilePolicy` below and for the same reason,
 * sharpened by what the two values mean here: a typo silently falling back to
 * `disk` on the managed edition would send the pass looking for a path on a
 * container that has no shared volume at all, and the reader would report the
 * archive as unreadable — a sentence about the person's export, for a
 * misspelling in ours.
 */
function parseArchiveWhere(value: unknown): ArchiveWhere {
  if (value === 'disk' || value === 'target') return value;
  throw new ConfigError(
    `source.where: unsupported ${JSON.stringify(value)} (expected ${ARCHIVE_WHERE.map((w) => `"${w}"`).join(' or ')}). ` +
      '"disk" is the default and means a path on the machine running the pass, which is the ' +
      'appliance only — a managed run container is given a network and no shared volume. ' +
      '"target" means the path is inside this migration\'s own file target, read over the wire ' +
      'by byte range, which is where the relay puts the parts of a download.',
  );
}

/**
 * Validate the Google native-file policy, refusing anything else BY NAME.
 *
 * A typo here is not a typo: an unrecognised value silently falling back to a
 * default would mean an operator who wrote `"export_office"` gets `refuse` and
 * is told their Docs are un-migratable, with the config in front of them saying
 * otherwise. See {@link GoogleNativeFilePolicy} for why the default is `refuse`
 * and what choosing an export still leaves unproven.
 */
function parseNativeFilePolicy(
  value: unknown,
  field = 'source.nativeFilePolicy',
): GoogleNativeFilePolicy {
  if (
    value === 'refuse' ||
    value === 'export-odf' ||
    value === 'export-office' ||
    value === 'export-pdf'
  ) {
    return value;
  }
  throw new ConfigError(
    `${field}: unsupported ${JSON.stringify(value)} (expected "refuse", ` +
      '"export-odf", "export-office", or "export-pdf"). "refuse" is the default and reports ' +
      'each Google Doc, Sheet, Slide and Drawing as un-migratable with a reason; the export ' +
      'policies ask Drive to render one — ODF (.odt/.ods/.odp), Office (.docx/.xlsx/.pptx) or ' +
      'PDF — which is lossy, and each carries all four kinds. Set one here for all four, or ' +
      'one per kind with "nativeFilePolicies" (workplan 0042 T9).',
  );
}

/**
 * Validate a format per kind (workplan 0042 T9), refusing BY NAME anything it
 * does not know: a kind that is not one of the four, and a format that is not
 * one of the four.
 *
 * An unknown kind is refused rather than ignored for the reason a misspelt
 * format is: `"slides": "export-odf"` read as nothing would leave every deck
 * under the single setting, and the person who wrote it would find out from the
 * Failures screen. Each format goes through `parseNativeFilePolicy`, so a
 * spelling one kind accepts is the spelling every kind accepts.
 */
function parseNativeFilePolicies(value: unknown): NativeFilePolicies {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ConfigError(
      `source.nativeFilePolicies: expected an object naming a format per kind, such as ` +
        `{ "presentation": "export-odf" }, got ${JSON.stringify(value)}`,
    );
  }
  const policies: Partial<Record<GoogleEditorKind, GoogleNativeFilePolicy>> = {};
  for (const [kind, policy] of Object.entries(value)) {
    const known = GOOGLE_EDITOR_KINDS.find((k) => k === kind);
    if (known === undefined) {
      throw new ConfigError(
        `source.nativeFilePolicies: unknown kind ${JSON.stringify(kind)} (expected ` +
          `${GOOGLE_EDITOR_KINDS.map((k) => `"${k}"`).join(', ')}). A kind left out follows ` +
          'source.nativeFilePolicy.',
      );
    }
    policies[known] = parseNativeFilePolicy(policy, `source.nativeFilePolicies.${known}`);
  }
  return policies;
}

function parseJmapAuth(obj: Record<string, unknown>): JmapAuth {
  const kind = reqString(obj, 'kind', 'target.auth.kind');
  if (kind === 'basic') return { kind: 'basic', passwordFromEnv: reqString(obj, 'passwordFromEnv', 'target.auth.passwordFromEnv') };
  if (kind === 'bearer') return { kind: 'bearer', tokenFromEnv: reqString(obj, 'tokenFromEnv', 'target.auth.tokenFromEnv') };
  throw new ConfigError(`target.auth.kind: unsupported "${kind}" (expected "basic" or "bearer")`);
}

function parseTarget(obj: Record<string, unknown>): TargetConfig {
  const type = reqString(obj, 'type', 'target.type');
  if (type === 'jmap') {
    return {
      type: 'jmap',
      baseUrl: reqString(obj, 'baseUrl', 'target.baseUrl'),
      user: reqString(obj, 'user', 'target.user'),
      auth: parseJmapAuth(asRecord(obj.auth, 'target.auth')),
    };
  }
  if (type === 'imap-dav') {
    return {
      type: 'imap-dav',
      host: reqString(obj, 'host', 'target.host'),
      port: reqInt(obj, 'port', 'target.port'),
      user: reqString(obj, 'user', 'target.user'),
      auth: parseSourceAuth(asRecord(obj.auth, 'target.auth')),
      ...(obj.tls === undefined ? {} : { tls: reqBoolean(obj, 'tls', 'target.tls') }),
      ...(obj.tlsVerify === undefined
        ? {}
        : { tlsVerify: reqBoolean(obj, 'tlsVerify', 'target.tlsVerify') }),
    };
  }
  if (type === 'caldav') {
    return {
      type: 'caldav',
      url: reqString(obj, 'url', 'target.url'),
      user: reqString(obj, 'user', 'target.user'),
      auth: parseSourceAuth(asRecord(obj.auth, 'target.auth')),
    };
  }
  if (type === 'carddav') {
    return {
      type: 'carddav',
      url: reqString(obj, 'url', 'target.url'),
      user: reqString(obj, 'user', 'target.user'),
      auth: parseSourceAuth(asRecord(obj.auth, 'target.auth')),
    };
  }
  if (type === 'webdav') {
    return {
      type: 'webdav',
      url: reqString(obj, 'url', 'target.url'),
      user: reqString(obj, 'user', 'target.user'),
      auth: parseSourceAuth(asRecord(obj.auth, 'target.auth')),
    };
  }
  throw new ConfigError(`target.type: unsupported "${type}" (expected "jmap", "imap-dav", "caldav", "carddav", or "webdav")`);
}

/** Validate a parsed config object into a typed MappingConfig (throws ConfigError on the first issue). */
/**
 * The one line the appliance logs at start for a mapping whose file still says
 * `"allowApplyDeletions": false` (workplan 0173 T1), or `undefined`.
 *
 * Since alpha.21 that key turns nothing off: deleting by hand needs no switch
 * and has none (ADR-0024, 2026-11-25). An owner who wrote `false` to be safe
 * would otherwise lose that safety without a word, so the appliance says so,
 * once per mapping, at start. `true` and absent say nothing: they mean what
 * the appliance does anyway.
 *
 * The only reader of the key left in the product;
 * `deleting-by-hand-needs-no-switch.unit.test.ts` keeps it so.
 */
export function ignoredDeleteSwitchWarning(config: MappingConfig): string | undefined {
  if (config.allowApplyDeletions !== false) return undefined;
  const name = config.name ?? config.mappingId;
  return (
    `[selfhost] mapping ${name}: "allowApplyDeletions": false no longer turns deleting by hand off. ` +
    'Since alpha.21 deleting by hand needs no switch and has none: every delete is still a press on ' +
    'the Deletions page, confirmed, behind every other gate. The key is ignored and can be removed ' +
    'from the file.'
  );
}

export function parseMappingConfig(input: unknown): MappingConfig {
  const root = asRecord(input, '(root)');
  const tenantId = reqString(root, 'tenantId', 'tenantId');
  const mappingId = reqString(root, 'mappingId', 'mappingId');
  // `reqString` when present: a `name` set to "" or to a number is a mistake
  // somebody made on purpose and wants told about, not a field to ignore.
  const name = root.name === undefined ? undefined : reqString(root, 'name', 'name');
  const source = parseSource(asRecord(root.source, 'source'));
  const target = parseTarget(asRecord(root.target, 'target'));
  const schedule =
    root.schedule === undefined
      ? undefined
      : { cron: reqString(asRecord(root.schedule, 'schedule'), 'cron', 'schedule.cron') };
  const concurrency = root.concurrency === undefined ? undefined : reqInt(root, 'concurrency', 'concurrency');
  const onCollision = parseOnCollision(root.onCollision);
  const pattern = parsePattern(root.pattern);
  const excludeSpecialUse = parseExcludeSpecialUse(root.excludeSpecialUse);
  const domains = root.domains === undefined ? undefined : parseDomainsConfig(asRecord(root.domains, 'domains'));
  const targetFolderPrefix = parseTargetFolderPrefix(root.targetFolderPrefix);
  const allowApplyDeletions =
    root.allowApplyDeletions === undefined
      ? undefined
      : reqBoolean(root, 'allowApplyDeletions', 'allowApplyDeletions');
  const autoApplyRelocations =
    root.autoApplyRelocations === undefined
      ? undefined
      : reqBoolean(root, 'autoApplyRelocations', 'autoApplyRelocations');
  const recentOnly = parseRecentOnly(root.recentOnly);
  const calendars = parseCalendars(root.calendars);

  return {
    tenantId,
    mappingId,
    ...(name !== undefined ? { name } : {}),
    source,
    target,
    ...(schedule ? { schedule } : {}),
    ...(concurrency !== undefined ? { concurrency } : {}),
    ...(onCollision !== undefined ? { onCollision } : {}),
    ...(pattern !== undefined ? { pattern } : {}),
    ...(excludeSpecialUse !== undefined ? { excludeSpecialUse } : {}),
    ...(domains !== undefined ? { domains } : {}),
    ...(allowApplyDeletions !== undefined ? { allowApplyDeletions } : {}),
    ...(autoApplyRelocations !== undefined ? { autoApplyRelocations } : {}),
    ...(targetFolderPrefix !== undefined ? { targetFolderPrefix } : {}),
    ...(recentOnly !== undefined ? { recentOnly } : {}),
    ...(calendars !== undefined ? { calendars } : {}),
  };
}

/**
 * Parse and validate the domains configuration block.
 *
 * Driven by `DOMAIN_CONFIG_KEYS` rather than one hand-written `if` per domain.
 * The hand-written version had four, `DomainsConfig` had five, and the missing
 * one was `tasks` — so from the day the task domain shipped (0113) until
 * 2026-09-04 every file-configured migration that ticked Tasks reported them
 * `skipped` and copied nothing. Nothing threw and nothing compiled red: an
 * optional key the parser never assigns is legal TypeScript, and
 * `runAllDomains` reads a missing key as "not enabled".
 */
function parseDomainsConfig(obj: Record<string, unknown>): DomainsConfig {
  const domains: DomainsConfig = {};

  // A key under `domains` that names no domain is REFUSED, not ignored —
  // deliberately unlike the root of the config, which ignores unknown keys so
  // a mapping can carry its own annotations. Nothing under `domains` is an
  // annotation: every key there is a body of data somebody expects to be
  // migrated, and the failure mode of ignoring one is silence in exactly the
  // shape that hid the missing `tasks` branch. `"task"` for `"tasks"` now says
  // so at start-up instead of at the end of a migration with nothing in it.
  const known = new Set<string>(DOMAIN_CONFIG_KEYS);
  const stranger = Object.keys(obj).find((key) => !known.has(key));
  if (stranger !== undefined) {
    throw new ConfigError(
      `domains.${stranger}: no such domain (expected one of ${DOMAIN_CONFIG_KEYS.join(', ')})`,
    );
  }

  for (const key of DOMAIN_CONFIG_KEYS) {
    if (obj[key] === undefined) continue;
    const block = asRecord(obj[key], `domains.${key}`);
    domains[key] = {
      enabled: reqBoolean(block, 'enabled', `domains.${key}.enabled`),
      source: parseSource(asRecord(block.source, `domains.${key}.source`)),
      target: parseTarget(asRecord(block.target, `domains.${key}.target`)),
      ...(block.concurrency !== undefined
        ? { concurrency: reqInt(block, 'concurrency', `domains.${key}.concurrency`) }
        : {}),
      ...(block.throttleConfig !== undefined
        ? {
            throttleConfig: parseThrottleConfig(
              asRecord(block.throttleConfig, `domains.${key}.throttleConfig`),
              `domains.${key}.throttleConfig`,
            ),
          }
        : {}),
    };
  }

  return domains;
}

/**
 * An integer of at least 1: a count of requests at once, or per second.
 *
 * Below 1 the in-process limiter never lets a request through: it waits while
 * its active requests are at `maxConcurrent` or more, and fills its bucket at
 * `requestsPerSecond`, so at 0 or below the first wait never ends; and 0 itself
 * was dropped silently by the merge for the default (an outside, read-only
 * check of 2026-12-01, RSK-01 F9). Refused when the file is read instead.
 */
function reqAtLeastOne(obj: Record<string, unknown>, key: string, path: string): number {
  const v = reqInt(obj, key, path);
  if (v < 1) {
    throw new ConfigError(`${path}: expected an integer of at least 1, got ${v}: below 1, no request is ever let through`);
  }
  return v;
}

/** Parse and validate throttle configuration; `path` is where the block sits, for the messages. */
export function parseThrottleConfig(
  obj: Record<string, unknown>,
  path = 'throttleConfig',
): Partial<ThrottleConfig> {
  const config: Partial<ThrottleConfig> = {};

  if (obj.maxConcurrent !== undefined) {
    config.maxConcurrent = reqAtLeastOne(obj, 'maxConcurrent', `${path}.maxConcurrent`);
  }
  if (obj.requestsPerSecond !== undefined) {
    config.requestsPerSecond = reqAtLeastOne(obj, 'requestsPerSecond', `${path}.requestsPerSecond`);
  }
  if (obj.maxRetries !== undefined) {
    config.maxRetries = reqInt(obj, 'maxRetries', `${path}.maxRetries`);
  }
  if (obj.baseBackoffMs !== undefined) {
    config.baseBackoffMs = reqInt(obj, 'baseBackoffMs', `${path}.baseBackoffMs`);
  }
  if (obj.maxBackoffMs !== undefined) {
    config.maxBackoffMs = reqInt(obj, 'maxBackoffMs', `${path}.maxBackoffMs`);
  }
  if (obj.jitterMs !== undefined) {
    config.jitterMs = reqInt(obj, 'jitterMs', `${path}.jitterMs`);
  }
  if (obj.downloadBytesPerDay !== undefined) {
    config.downloadBytesPerDay = reqInt(obj, 'downloadBytesPerDay', `${path}.downloadBytesPerDay`);
  }

  return config;
}

function reqBoolean(obj: Record<string, unknown>, key: string, path: string): boolean {
  const v = obj[key];
  if (typeof v !== 'boolean') {
    throw new ConfigError(`${path}: expected a boolean`);
  }
  return v;
}

/** Parse + validate a mapping config from JSON text. Unknown extra keys (e.g. "_note") are ignored. */
export function parseMappingConfigJson(text: string): MappingConfig {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new ConfigError(`invalid JSON: ${(e as Error).message}`);
  }
  return parseMappingConfig(data);
}
