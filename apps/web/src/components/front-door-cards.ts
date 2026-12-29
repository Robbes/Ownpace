// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The front door's cards — ONE list for both doors (workplan 0107, and the
 * owner's remark of 2026-09-01 that the connections page was "less clean and
 * nice than the migration page, while both show ways to register connections").
 *
 * 0107 T1 put the GROUPING in shared so the wizard and the connections
 * add-form could never group differently. It left the CARDS in the wizard and
 * gave the add-form "the same authority, rendered plainly" — an `<optgroup>`
 * select. That was the minimal step and it produced exactly the asymmetry the
 * owner saw: one door with icons, names, hints and a family heading, the other
 * a drop-down of the same ids.
 *
 * So the cards move here, where both doors can read them. Every id stays —
 * contract vocabulary, the wizard's `sourceType`/`targetType` and the create
 * schema's enums — and `connectableTypes()` in shared already offers exactly
 * these ids per side, which `front-door-cards.unit.test.ts` pins so a kind
 * added on one side cannot arrive without a card.
 */

import type { StringKey } from '../i18n/strings.ts';

export interface FrontDoorCard {
  readonly id: string;
  /** A literal name (a brand or a protocol) — or… */
  readonly name?: string;
  /**
   * …a translated one, for the two Microsoft 365 methods. Where a card has
   * both, the card shows this one: *Another mail provider* is the IMAP card,
   * and a person's own page still says IMAP (`sourceName`).
   */
  readonly nameKey?: StringKey;
  readonly hintKey: StringKey;
  /**
   * Where this card's customer guide says how to connect it (workplan 0148
   * T4): `<slug>#<section>`, the guide `docs/guides/<locale>/<slug>.md` and
   * the id of the card's own heading under its `connect` section.
   *
   * One guide per family of cards whose steps are the same, a section per
   * card, so the checklist and the wizard open the part somebody needs rather
   * than the top of a family's guide. `Setup.tsx` and the lint each kept a
   * `guideSlug` function mapping the Google and Microsoft families by hand,
   * and neither knew about a target; this is the one map they read now.
   * Required, so a card cannot arrive without saying where its guide is, and
   * `a-guide-for-every-card.unit.test.tsx` holds that the section exists in
   * every language the guide is written in.
   */
  readonly guide: `${string}#${string}`;
  /**
   * Offered on the CONNECTIONS page but not in the migration wizard
   * (workplan 0116 T1).
   *
   * The two doors are not the same question. "Add a connection" asks whether
   * this product can reach something; "create a migration" asks it to copy
   * out of it, and a kind can honestly answer the first and not yet the
   * second. The export archive was the first such kind: for one slice it
   * connected, tested and measured — items, bytes, folders, the date range
   * the export covers — while copying items out (0116 T5/T6) was not built
   * and the create route refused an archive source by name. Since T5/T6 it
   * migrates, and no card carries this flag.
   *
   * The flag stays, for the next kind that arrives in that state. A card that
   * walks six steps and ends in a refusal is worse than one that is not
   * there: it spends somebody's attention to tell them no. The Connections
   * page shows it, where every one of its answers is true.
   *
   * AND FOR A KIND RETIRED FOR NEW MIGRATIONS (0153 open question 5, item 3;
   * the owner, 2026-10-04: *"go with the recommendations"*). Google Calendar
   * and Google Contacts carry it: the Google account is the same way in, and
   * asks Google for only what was ticked, so a second card for each offered
   * nothing to choose between. Their accounts and migrations keep working,
   * and *Start a migration* offers a saved one where it carries exactly what
   * was ticked (`savedSources`).
   */
  readonly connectionOnly?: boolean;
}

/**
 * The source cards, grouped through the SHARED front-door placement (workplan
 * 0107 T1): "Your provider" first — the level people arrive thinking in — then
 * "Any server, by protocol", the honest fallback lane and the self-hoster's
 * first language. Only the two Microsoft 365 entries are RENAMED, because
 * "OAuth2" was an auth mechanism wearing a card and said neither "Microsoft"
 * nor "365" — under the family heading each card names its connection method.
 */
export const SOURCE_CARDS = [
  // Named as its tile in *Start a migration* is (workplan 0189 T12, F11): one
  // card, one name in both places. Its hint says IMAP, for who looks for that.
  {
    id: 'imap',
    name: 'IMAP',
    nameKey: 'start.from.otherMail',
    hintKey: 'account.proto.imap.hint',
    guide: 'imap#imap-source',
  },
  // THE DAV PROTOCOLS AS SOURCES (workplan 0169; the owner, 2026-11-24: *"add
  // only the generic cards as source"*), beside IMAP in the protocol lane.
  // Their hints are the source side's, what each reads from a server being
  // left, and their guides are the `dav` guide's source sections. There is NO
  // Nextcloud source card: a Nextcloud is reached through these three, and
  // Nextcloud stays a target card only.
  { id: 'caldav', name: 'CalDAV', hintKey: 'account.proto.caldavSource.hint', guide: 'dav#caldav-source' },
  { id: 'carddav', name: 'CardDAV', hintKey: 'account.proto.carddavSource.hint', guide: 'dav#carddav-source' },
  { id: 'webdav', name: 'WebDAV', hintKey: 'account.proto.webdavSource.hint', guide: 'dav#webdav-source' },
  // The ACCOUNT (workplan 0114), first among the Microsoft cards for the same
  // reason `google` leads its family: it is the usual choice, and it is the
  // only one of the three that a person without an IT department can finish.
  // The two app-registration methods stay beside it for the customer who
  // already has a registration — cohabitation, not replacement.
  {
    id: 'microsoft',
    name: 'Microsoft 365 account',
    hintKey: 'account.proto.microsoft.hint',
    guide: 'microsoft#microsoft',
  },
  { id: 'oauth2', nameKey: 'account.m365.viaImap', hintKey: 'account.proto.oauth2.hint', guide: 'microsoft#oauth2' },
  { id: 'graph', nameKey: 'account.m365.viaGraph', hintKey: 'account.proto.graph.hint', guide: 'microsoft#graph' },
  // The ACCOUNT (workplan 0106 T3b), first among the Google cards because
  // `FRONT_DOOR_FAMILIES` puts it first — "the usual choice first". Drive and
  // Gmail stay beside it and are the only way to mail and files on a
  // deployment that has not declared the restricted scope class.
  { id: 'google', name: 'Google account', hintKey: 'account.proto.google.hint', guide: 'google#google' },
  {
    id: 'google-drive',
    name: 'Google Drive',
    hintKey: 'account.proto.googleDrive.hint',
    guide: 'google#google-drive',
  },
  { id: 'gmail', name: 'Gmail', hintKey: 'account.proto.gmail.hint', guide: 'google#gmail' },
  // Retired for new migrations (0153 open question 5, item 3): the account
  // above carries both, so they are offered on Accounts only (`connectionOnly`).
  {
    id: 'google-calendar',
    name: 'Google Calendar',
    hintKey: 'account.proto.googleCalendar.hint',
    guide: 'google#google-calendar',
    connectionOnly: true,
  },
  {
    id: 'google-contacts',
    name: 'Google Contacts',
    hintKey: 'account.proto.googleContacts.hint',
    guide: 'google#google-contacts',
    connectionOnly: true,
  },
  { id: 'dropbox', name: 'Dropbox', hintKey: 'account.proto.dropbox.hint', guide: 'dropbox#dropbox' },
  { id: 'box', name: 'Box', hintKey: 'account.proto.box.hint', guide: 'box#box' },
  // The Apple ACCOUNT (workplan 0115). A card on its own, not a family: there
  // is no second Apple method to sit beside it, because Apple publishes no API
  // one could have been built on. Its hint has to do more work than the
  // others' — it is the only source card where the credential is not obvious
  // from the name, and the first question everyone asks is why there is no
  // button.
  { id: 'apple', name: 'Apple account (iCloud)', hintKey: 'account.proto.apple.hint', guide: 'apple#apple' },
  // The EXPORT ARCHIVE (workplan 0116 T1) — one card for both exports, because
  // which export it is (`ARCHIVE_PROVIDERS`) is a field ON the connection and
  // not a kind of its own. Named for what it is rather than for either
  // gatekeeper, so a third export joins it without renaming anything. It was
  // `connectionOnly` for one slice; since T5/T6 the wizard offers it too.
  { id: 'archive', name: 'Export archive', hintKey: 'account.proto.archive.hint', guide: 'archive#archive' },
] as const satisfies ReadonlyArray<FrontDoorCard>;

export const TARGET_CARDS = [
  { id: 'jmap', name: 'JMAP', hintKey: 'account.proto.jmap.hint', guide: 'jmap#jmap' },
  // The IMAP card is on both sides and its guide is one: the section says which.
  { id: 'imap', name: 'IMAP', hintKey: 'account.proto.imap.hint', guide: 'imap#imap-target' },
  // The three protocol cards share one guide, `dav`, a section each.
  { id: 'caldav', name: 'CalDAV', hintKey: 'account.proto.caldav.hint', guide: 'dav#caldav' },
  { id: 'carddav', name: 'CardDAV', hintKey: 'account.proto.carddav.hint', guide: 'dav#carddav' },
  { id: 'webdav', name: 'WebDAV', hintKey: 'account.proto.webdav.hint', guide: 'dav#webdav' },
  { id: 'soverin', name: 'Soverin', hintKey: 'account.proto.soverin.hint', guide: 'soverin#soverin' },
  // ONE CARD FOR A NEXTCLOUD, not three (owner's ask, 2026-09-07). The three
  // protocol cards above it stay: somebody with a DAV server that is not a
  // Nextcloud still needs them, and somebody with an atypical Nextcloud path
  // may still prefer them.
  { id: 'nextcloud', name: 'Nextcloud', hintKey: 'account.proto.nextcloud.hint', guide: 'nextcloud#nextcloud' },
  // Soverin's card for another provider (workplan 0160): one account, its
  // published servers pre-filled. Its hint says what it does not take, as
  // Nextcloud's does, because a person moving files will look for Drive.
  { id: 'cirrux', name: 'Cirrux', hintKey: 'account.proto.cirrux.hint', guide: 'cirrux#cirrux' },
  // The same card for Infomaniak (workplan 0161): one account, its servers
  // pre-filled, and two logins in its one form. Its hint says files are not
  // among its faces, for the person who will look for kDrive.
  { id: 'infomaniak', name: 'Infomaniak', hintKey: 'account.proto.infomaniak.hint', guide: 'infomaniak#infomaniak' },
] as const satisfies ReadonlyArray<FrontDoorCard>;

/**
 * What a family needs first (workplan 0189 T12, finding F11; the owner's yes
 * on 2026-12-29). The Accounts page draws these cards first, in this order,
 * and every other card under *More ways to connect*.
 *
 * FIVE SOURCES, in the order of the tiles of *Start a migration*: the account
 * a tile with a provider's name leads to, and *Another mail provider*. Google
 * is one card (the owner, 2026-12-29: *"I want the one Google card that covers
 * everything, so we dont confuse people"*). Gmail and Google Drive are under
 * the fold, and the Google card's line says so where the account does not
 * carry mail and files (`googleCardSays`). Box is the one such tile that is
 * left out: an administrator of the enterprise has to authorise its app first
 * (its guide's *What you need*).
 *
 * FIVE DESTINATIONS: the four providers with a card of their own, and IMAP,
 * which is how a mailbox at any other provider is reached.
 */
export const FIRST_CARDS = {
  source: ['google', 'microsoft', 'apple', 'dropbox', 'imap'],
  target: ['soverin', 'nextcloud', 'cirrux', 'infomaniak', 'imap'],
} as const satisfies Readonly<Record<'source' | 'target', ReadonlyArray<string>>>;

/** A door's own cards in those two parts. A card that `FIRST_CARDS` does not name is under the fold, never gone. */
export function cardsInTwoParts<C extends FrontDoorCard>(
  cards: ReadonlyArray<C>,
  role: 'source' | 'target',
): { readonly first: ReadonlyArray<C>; readonly more: ReadonlyArray<C> } {
  const ids: ReadonlyArray<string> = FIRST_CARDS[role];
  return {
    first: ids.flatMap((id) => cards.filter((c) => c.id === id)),
    more: cards.filter((c) => !ids.includes(c.id)),
  };
}

/**
 * The Google card's line, for what the account carries on this deployment
 * (`GET /api/provider-accounts`). Mail and files take Google's restricted
 * scopes, which a deployment declares or does not (ADR-0041). Until it has
 * answered, and where it does not say, the line promises the three that every
 * deployment has, and no mail and no files.
 */
export function googleCardSays(served: ReadonlyArray<string> | undefined): StringKey {
  return served?.includes('email') && served.includes('file')
    ? 'account.proto.google.everything.hint'
    : 'account.proto.google.hint';
}

export type SourceCard = (typeof SOURCE_CARDS)[number];

/**
 * A source card a new migration may be made from — every card that is not
 * `connectionOnly` (workplan 0116 T1). *Start a migration* reaches each of them
 * (`every-card-through-start-a-migration.unit.test.tsx`), as the wizard did
 * until it retired (0153 D5).
 *
 * A type rather than a runtime check alone: while the archive was
 * connection-only, the wizard's source type (the create route's enum) did not
 * include it, and the compiler, not a filter somebody could quietly drop, kept
 * the wizard out of a kind in that state.
 */
export type MigratableSourceCard = Exclude<SourceCard, { connectionOnly: true }>;
export type TargetCard = (typeof TARGET_CARDS)[number];

/**
 * The cards for a side — what an "add a connection" form offers.
 *
 * `as const` on the lists above is not decoration: it keeps every `id` a
 * LITERAL, so the wizard's `sourceType` union — the create schema's enum,
 * read back from a picked card — stays a closed set the compiler checks,
 * rather than widening to `string` the moment the cards moved out of that
 * file.
 */
export function frontDoorCards(role: 'source' | 'target'): ReadonlyArray<FrontDoorCard> {
  return role === 'target' ? TARGET_CARDS : SOURCE_CARDS;
}

/**
 * Where a card's guide section is, as an address in the app:
 * `/docs/<slug>#<section>` (workplan 0148 T4). Undefined for an id that is no
 * card on that side, such as a checklist opened by hand for a provider the
 * door does not offer there.
 *
 * No check that the guide ships: `a-guide-for-every-card.unit.test.tsx` holds
 * that every card's guide is served, so a link built here always opens one.
 */
export function cardGuideHref(role: 'source' | 'target', id: string): string | undefined {
  const card = frontDoorCards(role).find((c) => c.id === id);
  if (!card) return undefined;
  const [slug, section] = card.guide.split('#');
  return `/docs/${slug}#${section}`;
}

/**
 * The cards a new migration may be made from — everything a mapping can be
 * created from (workplan 0116 T1), which *Start a migration* reaches.
 *
 * A function rather than a second list, so everything keeps reading one
 * table: the Accounts page shows `frontDoorCards`, the reachability test walks
 * this, and the difference between them is a flag somebody wrote down with a
 * reason beside it rather than a card that exists in one file and not the
 * other.
 */
export function migratableSourceCards(): ReadonlyArray<MigratableSourceCard> {
  // `'connectionOnly' in c` rather than `c.connectionOnly`, and the awkwardness
  // is the `as const` earning its keep: each card narrows to its own literal
  // type, so the flag is not a property of the others — and reading it through
  // `in` is what keeps every `id` a LITERAL here. Widening to `FrontDoorCard`
  // would compile and would quietly turn the wizard's `sourceType` back into
  // `string`, which is exactly what that `as const` exists to prevent.
  return SOURCE_CARDS.filter(
    (c): c is MigratableSourceCard => !('connectionOnly' in c && c.connectionOnly),
  );
}
