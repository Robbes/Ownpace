// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT *START A MIGRATION* DECIDES, AS RULES (workplan 0153 T4; drawn in
 * `docs/design/0152-0154/wf-start-a-migration.svg`).
 *
 * The flow asks a person four things before it creates anything: who it is
 * for, which accounts they are leaving, what moves, and where each thing goes.
 * This module turns the answers into what the server is asked for:
 *
 * - **what a provider can give on this deployment** (`offers`), so *What
 *   moves?* never offers a type the provider cannot give, and says which ones
 *   it cannot in a line of their own (T7 (e));
 * - **which card carries each type** (`carrierOf`), which is also whose
 *   verdict its *Experimental* tag reads (0131 D6): Google's mail through its
 *   `gmail` card is proven, and through the account it is not yet. A company
 *   may have Microsoft's mail read through its own app, with application
 *   permissions (`PlanChoices`, 0153 open question 5): the `graph` or `oauth2`
 *   card then carries the mail, and the account the rest;
 * - **a provider's export** (`exportOf`), under its own tile, since every
 *   export has a provider (0153 open question 5, item 2): Google's Takeout is
 *   a tick box, read from a folder of the destination's own files
 *   (`exportMigration`), and Apple's export, which no reader opens yet, is a
 *   line saying so;
 * - **which accounts to connect for what was ticked** (`connectionsFor`): one
 *   sign-in per provider for exactly the ticked types (T1 (c) by
 *   construction). Where this deployment has not declared Google's restricted
 *   scopes, Google's one consent covers calendar, contacts and tasks, and mail
 *   and files each take a consent of their own, through the `gmail` and
 *   `google-drive` cards (0106 T3b, ADR-0041);
 * - **which destinations can take a type** (`destinationsFor`);
 * - **the migrations that follow** (`migrationsFor`): one per pair of old and
 *   new account, holding the types that travel between them. Each is named
 *   *"{person} — {provider} to {destination}"* in the reader's language
 *   (`start.migrationName`), which is why the name is the screen's to write.
 *
 * Pure, so a test holds every rule, and the screens draw what this returns.
 * Nothing here reads the environment: what a deployment serves arrives from
 * `GET /api/provider-accounts`, as the wizard reads it.
 */
import { ARCHIVE_READABLE_TARGETS, DISCOVERY_DOMAINS, PROVIDER_ACCOUNT_DOMAINS, SOURCE_TYPE_DOMAINS, TARGET_TYPE_DOMAINS, hasArchiveReader, isPasswordKind, type ArchiveProvider, type DiscoveryDomain, type WizardTargetType, withoutTrailing } from '@openmig/shared';

/**
 * The accounts a person may be leaving, in the drawing's order (step 2).
 * Each is a card the wizard and the Accounts page already know: an account
 * where the provider has one, `imap` for *Another mail provider*, and since
 * workplan 0169 the three DAV protocols, for any server that speaks them (a
 * Nextcloud among them: there is no Nextcloud source card).
 */
export const START_PROVIDERS = ['google', 'microsoft', 'apple', 'dropbox', 'box', 'imap', 'caldav', 'carddav', 'webdav'] as const;
export type StartProvider = (typeof START_PROVIDERS)[number];

/** The data types in the order a person reads them, the way every screen lists them. */
export const TYPE_ORDER: ReadonlyArray<DiscoveryDomain> = DISCOVERY_DOMAINS;

/**
 * What this deployment says it serves, from `GET /api/provider-accounts`.
 * Absent where the read has not answered: the static tables then speak, which
 * is what an appliance always gets (ADR-0041).
 */
export interface ServedFacts {
  readonly google?: ReadonlyArray<DiscoveryDomain>;
  readonly microsoft?: ReadonlyArray<DiscoveryDomain>;
  /**
   * Whose Google client a consent runs on here (ADR-0041): the deployment's,
   * or each connection's. A grant link through a connection with no client
   * of its own needs the deployment's (`grantableByLink`).
   */
  readonly googleClient?: 'deployment' | 'connection';
  /**
   * The providers whose grant link this deployment serves with its own
   * application (workplan 0171 §3.2): each whose `client` the provider
   * accounts read answers `deployment` (`grantProvidersServed`). Absent means
   * it has not said, and only Google's `googleClient` then speaks, as before.
   */
  readonly grantProviders?: ReadonlyArray<GrantLinkProvider>;
}

/** The providers a grant link is designed for (the API's `GRANT_PROVIDER_IDS`). */
export type GrantLinkProvider = 'google' | 'microsoft' | 'dropbox' | 'apple' | 'cirrux';

/**
 * Which providers' links this deployment serves: a provider whose sign-in runs
 * on the deployment's own application. Google's and Microsoft's from the
 * provider accounts read; Dropbox's (workplan 0174 §6) from the provider
 * clients read, since Dropbox has no account kind and its fact lives there
 * (`/api/provider-clients`). Apple joins with its task.
 */
export function grantProvidersServed(
  accounts: Partial<Record<string, { readonly client?: 'deployment' | 'connection' } | undefined>> | undefined,
  clients?: { readonly dropbox?: 'deployment' | 'connection' } | undefined,
): GrantLinkProvider[] {
  const served: GrantLinkProvider[] = [];
  if (accounts?.google?.client === 'deployment') served.push('google');
  if (accounts?.microsoft?.client === 'deployment') served.push('microsoft');
  if (clients?.dropbox === 'deployment') served.push('dropbox');
  return served;
}

/**
 * How a company's mail is read, where its administrator chose its own app
 * (0153 open question 5): through Microsoft Graph or through IMAP, both with
 * application permissions, which is also the only way to a shared mailbox.
 */
export type MicrosoftMailThrough = 'graph' | 'oauth2';

/** What the person chose on *What moves?* that changes which card carries a type. */
export interface PlanChoices {
  /** Microsoft's mail through the organisation's own app, rather than the account's sign-in. */
  readonly microsoftMail?: MicrosoftMailThrough;
}

const inOrder = (types: Iterable<DiscoveryDomain>): DiscoveryDomain[] => {
  const set = new Set(types);
  return TYPE_ORDER.filter((d) => set.has(d));
};

/**
 * The types a provider can give here, and nothing else.
 *
 * Google gives all five whichever way it is asked: its account where the
 * deployment declared the restricted scopes, or the account beside the
 * `gmail` and `google-drive` cards where it has not. How many sign-ins that
 * takes is `connectionsFor`'s business, not the person's choice of what moves.
 */
export function offers(provider: StartProvider, served: ServedFacts = {}): DiscoveryDomain[] {
  switch (provider) {
    case 'google':
      return [...TYPE_ORDER];
    case 'microsoft':
      return inOrder(served.microsoft ?? PROVIDER_ACCOUNT_DOMAINS.microsoft);
    case 'apple':
      // No file: Apple offers no way into iCloud Drive (0115).
      return inOrder(PROVIDER_ACCOUNT_DOMAINS.apple);
    case 'dropbox':
    case 'box':
      return ['file'];
    case 'imap':
      return ['email'];
    // A protocol gives what it carries (workplan 0169), from the one table.
    case 'caldav':
    case 'carddav':
    case 'webdav':
      return inOrder(SOURCE_TYPE_DOMAINS[provider] ?? []);
  }
}

/** The types a provider cannot give, for *What moves?*'s fold (T7 (e)). */
export function cannotGive(provider: StartProvider, served: ServedFacts = {}): DiscoveryDomain[] {
  const given = new Set(offers(provider, served));
  return TYPE_ORDER.filter((d) => !given.has(d));
}

/**
 * The card that carries a type from a provider: its account, except Google's
 * mail and files where this deployment has not declared the restricted
 * scopes, which the `gmail` and `google-drive` cards carry (0106 T3b), and
 * Microsoft's mail where a company chose its own app (`PlanChoices`).
 */
export function carrierOf(
  provider: StartProvider,
  type: DiscoveryDomain,
  served: ServedFacts = {},
  choices: PlanChoices = {},
): string {
  if (provider === 'microsoft' && type === 'email' && choices.microsoftMail) return choices.microsoftMail;
  if (provider !== 'google') return provider;
  if ((served.google ?? PROVIDER_ACCOUNT_DOMAINS.google).includes(type)) return 'google';
  return type === 'email' ? 'gmail' : 'google-drive';
}

/** A provider's export: which one, and whether this build reads it. */
export interface ProviderExport {
  readonly archive: ArchiveProvider;
  /** `hasArchiveReader`: a tick box where it reads it, a line saying so where it does not. */
  readonly readable: boolean;
}

/**
 * THE EXPORT UNDER A PROVIDER'S TILE (0153 open question 5, item 2; the owner,
 * 2026-10-04: *"go with the recommendations"*). Every export has a provider,
 * so it sits with that provider's data types rather than on a line of its own.
 *
 * Google's Takeout is the one way to a whole photo library: since March 2025
 * Google's photos API reads only what an app uploaded itself. Apple's export
 * carries iCloud Drive and photos, and no reader opens it yet (0148 D7, T3),
 * so it is not `readable`. A provider with no export has none.
 */
export function exportOf(provider: StartProvider): ProviderExport | undefined {
  const archive: Partial<Record<StartProvider, ArchiveProvider>> = {
    google: 'google-takeout',
    apple: 'apple-privacy',
  };
  const found = archive[provider];
  return found === undefined ? undefined : { archive: found, readable: hasArchiveReader(found) };
}

/**
 * WHERE A TAKEOUT IS PUT: a folder of this name at the top of the
 * destination's files (0148 D11). The flow names it before the export exists,
 * so it cannot name a part, since Google stamps each download; the reader
 * opens the parts the folder holds.
 */
export const TAKEOUT_FOLDER = 'Takeout';

/**
 * A FOLDER FOR EACH EXPORT (workplan 0189, small finding s). Every export was
 * put in *Takeout*, Apple's too. A person who leaves Google and Apple ticks
 * both, and the reader refuses two different exports in one folder. So each
 * has its own, named for whose export it is. Apple gives its export no folder
 * name of its own, so this one says what it is, in a word that is the same
 * in English and in Dutch.
 */
const EXPORT_FOLDERS: Readonly<Record<ArchiveProvider, string>> = {
  'google-takeout': TAKEOUT_FOLDER,
  'apple-privacy': 'Apple-export',
};

/** The folder an export is put in and read from, at the top of the destination's files. */
export function exportFolderOf(archive: ArchiveProvider): string {
  return EXPORT_FOLDERS[archive];
}

/**
 * The destinations an export can be read from (0148 D11): files the reader can
 * ask for by byte range. Nextcloud and WebDAV today; a JMAP destination's
 * files cannot be, and the create door refuses it in those words.
 */
export function exportDestinations(): ReadonlyArray<WizardTargetType> {
  return ARCHIVE_READABLE_TARGETS;
}

/** The card an export's migration is made with: the archive, as the create door knows it. */
export const EXPORT_CARD = 'archive';

/**
 * AN EXPORT'S MIGRATION (0153 open question 5, item 2): from the folder the
 * export is put in, to the files of the same destination. It has no account
 * to sign in to, so its source is made with it (`sourceConnectionId` holds a
 * key of the flow's own, never sent), and it carries files, which is what
 * photos are in an export (owner decision D5, 2026-09-04).
 */
export function exportMigration(
  provider: StartProvider,
  to: { readonly card: WizardTargetType; readonly connectionId: string; readonly username?: string },
): PlannedMigration {
  return {
    provider,
    sourceCard: EXPORT_CARD,
    sourceConnectionId: `export:${provider}`,
    sourceUsername: '',
    targetCard: to.card,
    targetConnectionId: to.connectionId,
    ...(to.username ? { targetUsername: to.username } : {}),
    types: ['file'],
  };
}

/**
 * Whether the person a migration is for can connect this card themselves, by
 * a grant link (0108), so the one who starts it never holds their password.
 *
 * Google's cards, since alpha.20 the Microsoft account (workplan 0171), and
 * since alpha.21 Dropbox (0174 §6) have links, and only through the
 * deployment's own application, since an account saved for somebody else
 * holds none. Through it,
 * mail and files are asked for only where the deployment declared Google's
 * restricted scopes (`GOOGLE_ACCOUNT_SCOPE_CLASS=restricted`); the link's own
 * readiness check refuses them otherwise, so they are not offered.
 *
 * EVERY PASSWORD SOURCE (workplan 0174 §8.1): IMAP, Apple's app-specific
 * password and the three DAV protocols. The person types their own password
 * on the link's page, so no deployment fact is needed: there is no
 * application to serve. The list is the seam's (`PASSWORD_SOURCE_KINDS`),
 * read from `@openmig/shared`, and for these kinds the card is the kind.
 */
export function grantableByLink(card: string, served: ServedFacts = {}): boolean {
  if (isPasswordKind('source', card)) return true;
  const providers = served.grantProviders ?? (served.googleClient === 'deployment' ? ['google'] : []);
  const account = served.google ?? PROVIDER_ACCOUNT_DOMAINS.google;
  switch (card) {
    case 'google':
    case 'google-calendar':
    case 'google-contacts':
      return providers.includes('google');
    case 'gmail':
      return providers.includes('google') && account.includes('email');
    case 'google-drive':
      return providers.includes('google') && account.includes('file');
    // The Microsoft ACCOUNT (workplan 0171 §3.3): every face it reads goes
    // through the one sign-in. A company's own app (`graph`, `oauth2`) reads
    // with application permissions, which nobody grants by signing in.
    case 'microsoft':
      return providers.includes('microsoft');
    // Dropbox (workplan 0174 §6): files, its only face, through the one sign-in.
    case 'dropbox':
      return providers.includes('dropbox');
    default:
      return false;
  }
}

/**
 * Whether a DESTINATION card can be the person's own, connected by them on the
 * link's page (workplan 0174 §8.1): every destination whose credential is a
 * password (`PASSWORD_TARGET_KINDS`), Cirrux among them, whose Drive the same
 * page asks for once its app password is in (§4.4). Asked only when the one
 * starting chose *They do, with a link*: the destination step then asks whose
 * account it is.
 */
export function destinationByLink(card: string): boolean {
  return isPasswordKind('target', card);
}

/** One account to connect: the card it is added with, and the types it is asked for. */
export interface ConnectionNeed {
  readonly provider: StartProvider;
  /** The card's id, as `credentialFieldsFor` and the create route know it. */
  readonly card: string;
  readonly types: ReadonlyArray<DiscoveryDomain>;
}

/**
 * The sign-ins a provider's ticked types need, in the order they are asked:
 * one per card that carries them (`carrierOf`), so one per provider except
 * Google's mail and files where the restricted scopes are not declared, and
 * Microsoft's mail through a company's own app. The provider's own account
 * comes first, and a card of its own after it. A provider with nothing ticked
 * needs nothing.
 */
export function connectionsFor(
  provider: StartProvider,
  ticked: ReadonlyArray<DiscoveryDomain>,
  served: ServedFacts = {},
  choices: PlanChoices = {},
): ConnectionNeed[] {
  const needs = new Map<string, DiscoveryDomain[]>([[provider, []]]);
  for (const type of inOrder(ticked.filter((d) => offers(provider, served).includes(d)))) {
    const card = carrierOf(provider, type, served, choices);
    needs.set(card, [...(needs.get(card) ?? []), type]);
  }
  return [...needs].filter(([, types]) => types.length > 0).map(([card, types]) => ({ provider, card, types }));
}

/** The destination cards that can take a type, in the cards' own order. */
export function destinationsFor(type: DiscoveryDomain): WizardTargetType[] {
  return (Object.keys(TARGET_TYPE_DOMAINS) as WizardTargetType[]).filter((t) =>
    TARGET_TYPE_DOMAINS[t].includes(type),
  );
}

/** One type's journey: the account it leaves and the account it goes to. */
export interface Route {
  readonly type: DiscoveryDomain;
  readonly provider: StartProvider;
  readonly sourceCard: string;
  readonly sourceConnectionId: string;
  /** Whose data this is at the source: the address a shared connection cannot know. */
  readonly sourceUsername: string;
  readonly targetCard: WizardTargetType;
  readonly targetConnectionId: string;
  readonly targetUsername?: string;
}

/** A migration to create: one pair of accounts and the types between them. */
export interface PlannedMigration {
  readonly provider: StartProvider;
  readonly sourceCard: string;
  readonly sourceConnectionId: string;
  readonly sourceUsername: string;
  readonly targetCard: WizardTargetType;
  readonly targetConnectionId: string;
  readonly targetUsername?: string;
  readonly types: ReadonlyArray<DiscoveryDomain>;
}

/**
 * One migration per pair of old and new account, holding every type that
 * travels between them (0153 T4, *Underneath*). Mail and calendar leaving one
 * Google account for one Soverin account are one migration; files leaving
 * the same account for a Nextcloud are another. They are listed in the order
 * a person reads data types, by the first each carries, so the check screen
 * shows mail before files whichever provider was ticked first.
 */
export function migrationsFor(routes: ReadonlyArray<Route>): PlannedMigration[] {
  const pairs = new Map<string, PlannedMigration & { types: DiscoveryDomain[] }>();
  for (const r of routes) {
    const key = `${r.sourceConnectionId}→${r.targetConnectionId}`;
    const found = pairs.get(key);
    if (found) {
      if (!found.types.includes(r.type)) found.types.push(r.type);
      continue;
    }
    pairs.set(key, {
      provider: r.provider,
      sourceCard: r.sourceCard,
      sourceConnectionId: r.sourceConnectionId,
      sourceUsername: r.sourceUsername,
      targetCard: r.targetCard,
      targetConnectionId: r.targetConnectionId,
      ...(r.targetUsername ? { targetUsername: r.targetUsername } : {}),
      types: [r.type],
    });
  }
  const first = (m: { types: ReadonlyArray<DiscoveryDomain> }) => TYPE_ORDER.indexOf(m.types[0]!);
  return [...pairs.values()].map((m) => ({ ...m, types: inOrder(m.types) })).sort((a, b) => first(a) - first(b));
}

/**
 * WHETHER ANOTHER MIGRATION SENDS THE SAME KIND OF DATA TO THE SAME PLACE
 * (0153 open question 5, item 4). Two accounts' mail in one mailbox, or two
 * accounts' files in one Nextcloud, would merge into the same folders; so
 * *Where does it go?* opens *Put it in a folder of its own* for each, filled
 * in with the account it comes from. Mail and calendars from one Google
 * account to one Soverin share a destination and nothing else, and merge
 * nothing.
 */
export function sharesItsDestination(m: PlannedMigration, planned: ReadonlyArray<PlannedMigration>): boolean {
  return planned.some(
    (other) =>
      other !== m &&
      other.targetConnectionId === m.targetConnectionId &&
      other.types.some((type) => m.types.includes(type)),
  );
}

/**
 * A FOLDER NAMED AFTER A LOGIN, AS THE CREATE DOOR TAKES ONE (2026-12-26).
 *
 * The folder a migration gets of its own is filled in with the account it
 * comes from. A login can hold a backslash (`KANTOOR\anna`, as a mail server
 * of one's own often asks), and the door refuses a backslash in a folder, an
 * empty part, `.` and `..` (`parseTargetFolderPrefix`): so the page filled in
 * a folder its own door refused, in English, two screens later.
 *
 * Each part of the login that the door would read as a boundary or refuse is
 * joined with a dash. Joined and not dropped: `A\anna` and `B\anna` are two
 * accounts, and the folder is there to keep two apart. Empty where nothing is
 * left, so the caller falls back to the provider's own word.
 */
export function folderNamedAfter(login: string): string {
  return login
    .split(/[\\/]/)
    .map((part) => part.trim())
    .filter((part) => part !== '' && part !== '.' && part !== '..')
    .join('-');
}

/**
 * WHERE A MIGRATION'S FILES START (0153 open question 5, item 4; the owner,
 * 2026-10-04: *"go with the recommendations"*). Under *Files* on *What
 * moves?*, *All of …* or *Only one folder*; the folder itself is asked once
 * the account is connected, since only then can the account's folders be
 * listed. It answers *what* moves, not *which account*, so it is the
 * migration's, and a saved account takes one as readily as a new one.
 *
 * A folder by its id on Google (an account or a Drive row) and Box, and by
 * its path on Dropbox, the keys a migration's source reads (`rootFolderId`,
 * `rootPath`). Microsoft's files have no folder to start from yet.
 */
export type FolderKey = 'rootFolderId' | 'rootPath';

const FOLDER_KEY_OF_CARD: Readonly<Record<string, FolderKey>> = {
  google: 'rootFolderId',
  'google-drive': 'rootFolderId',
  box: 'rootFolderId',
  dropbox: 'rootPath',
};

/** The key a card's migration keeps its folder under; undefined where it reads the whole account. */
export function folderKeyOf(card: string): FolderKey | undefined {
  return FOLDER_KEY_OF_CARD[card];
}

/** Whether *Only one folder* is offered under a provider's *Files*: where the card carrying them has one. */
export function offersOneFolder(
  provider: StartProvider,
  served: ServedFacts = {},
  choices: PlanChoices = {},
): boolean {
  return offers(provider, served).includes('file') && folderKeyOf(carrierOf(provider, 'file', served, choices)) !== undefined;
}

/**
 * Whether a connected account's folders can be listed (`GET
 * /api/connections/:id/folders`): Google's shared drives and shared folders,
 * Dropbox's shared folders. Box's folder is typed, as in the wizard.
 */
export function foldersListable(card: string): boolean {
  return card === 'google' || card === 'google-drive' || card === 'dropbox';
}

/**
 * The folder as a migration stores it, from what was typed or pasted. A
 * folder's address is what a person has to hand: Google Drive's
 * (`…/folders/<id>`, or `…?id=<id>`) and Box's (`…/folder/<number>`) give its
 * id, and Dropbox's (`…/home/<path>`) its path. A Dropbox path starts at `/`
 * and has no `/` at its end. Anything else is kept as typed, trimmed, for the
 * server's parser to read: an id is not a shape this can check. Empty means
 * no folder was named.
 */
export function folderValue(card: string, typed: string): string {
  const text = typed.trim();
  if (text === '') return '';
  if (folderKeyOf(card) === 'rootPath') {
    const fromLink = /^https?:\/\/(?:www\.)?dropbox\.com\/home(\/[^?#]*)?/i.exec(text);
    let path = fromLink ? safeDecode(fromLink[1] ?? '/') : text;
    if (!path.startsWith('/')) path = `/${path}`;
    // `/` alone is the whole Dropbox, which is not one folder.
    return withoutTrailing(path, '/');
  }
  if (!/^https?:\/\//i.test(text)) return text;
  const id =
    card === 'box'
      ? /\/folder\/(\d+)/.exec(text)
      : (/\/folders\/([A-Za-z0-9_-]+)/.exec(text) ?? /[?&]id=([A-Za-z0-9_-]+)/.exec(text));
  return id ? id[1]! : text;
}

/** A path from an address, as it was meant: `%20` is a space, and a broken escape stays as typed. */
const safeDecode = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/**
 * A Nextcloud's DAV root, from the address a person opens it at (T7 (c)):
 * `cloud.example.eu` is `https://cloud.example.eu/remote.php/dav`. A scheme
 * typed stays as typed, a path it is installed under stays (`/nextcloud`),
 * and what a browser's address bar adds after it (`/apps/files`,
 * `/index.php/…`, the DAV root itself) goes. Checked by the same probe as
 * anything typed, so a server whose root is elsewhere fails with its field
 * named, never silently.
 */
export function nextcloudDavUrl(address: string): string {
  let url = address.trim();
  if (url === '') return '';
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  url = withoutTrailing(
    withoutTrailing(url.replace(/[?#].*$/, ''), '/')
      .replace(/\/remote\.php\/dav(\/.*)?$/i, '')
      .replace(/\/(index\.php|apps)(\/.*)?$/i, ''),
    '/',
  );
  return `${url}/remote.php/dav`;
}

/** The address a DAV root was derived from, for a box drawn again: the inverse of `nextcloudDavUrl`. */
export function nextcloudAddress(davUrl: string): string {
  return davUrl
    .trim()
    .replace(/\/remote\.php\/dav\/?$/i, '')
    .replace(/^https:\/\//i, '');
}
