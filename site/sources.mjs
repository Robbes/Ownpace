// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * LEAVING…: one page per provider a person leaves (workplan 0152 T5).
 *
 * A COPY, because `site/` imports no workspace package (`build.mjs`'s header).
 * What each row may say is the app's to decide, and
 * `scripts/leaving-pages-say-what-the-app-says.unit.test.ts` holds this file to
 * it:
 *
 * - **a row that moves** names the source card that carries it, and that card
 *   carries the data type (`SOURCE_TYPE_DOMAINS`, the account faces in
 *   `PROVIDER_ACCOUNT_DOMAINS`, or the protocol's own words);
 * - **a row is tagged experimental** exactly when the app tags that card's
 *   face (`sourceFaceIsExperimental`, 0131 T2);
 * - **a row that does not move** has no card on its page that carries it;
 * - **a step** is a button exactly when the card's credential has a consent,
 *   and a password or an app of your own exactly when it has none, so a step
 *   the wizard does not have is never written;
 * - **what stays behind** is the scope manifest's own *Does not migrate* list
 *   for that provider, row for row;
 * - **each limit** links a guide section that exists;
 * - **photos from an export** go only where the app reads an export from
 *   (`ARCHIVE_READABLE_TARGETS`), and **each page's tile** is the app's own
 *   letter for its first card (`TILE_LETTERS` in `ProviderTile.tsx`).
 *
 * The words are `copy.mjs`'s, in both languages; this file holds only what is
 * true. A data type is the app's `DiscoveryDomain`, plus `photos` where a
 * provider keeps photos as a product of its own, which arrive as files.
 */

/** The data types a page can list, in the order it lists them. */
export const LEAVING_TYPES = ['email', 'calendar', 'contact', 'file', 'task', 'photos'];

/** The app's data type a row's type arrives as. */
export const DOMAIN_OF = { email: 'email', calendar: 'calendar', contact: 'contact', file: 'file', task: 'task', photos: 'file' };

/**
 * The target types an export is read from, so the only places photos from a
 * Takeout can go: the app's `ARCHIVE_READABLE_TARGETS` (a JMAP server's files
 * cannot be read by byte range, and the create door refuses it).
 */
export const EXPORT_TARGETS = ['nextcloud', 'webdav'];

/**
 * Gmail's IMAP download ceiling in GB per day, which Leaving Google's limit
 * names — the number workplan 0090 is named after, verified from Google's own
 * bandwidth-limits page (0090 T1, 2026-08-26): 2 500 MB of IMAP download per
 * account per day, equal across app passwords and XOAUTH2. Decimal megabytes,
 * the smaller reading: 2.5 thousand million bytes. Said here as the app says
 * it and as every size is counted, 1,024 MB to a GB (the owner, 2026-12-29),
 * which makes it 2.3 GB. It lived in the estimate's `calculator.mjs` until the
 * estimate went (2026-12-06); `scripts/leaving-pages-say-what-the-app-says`
 * holds it to the ceiling the app reads (`packages/shared`'s rate budget).
 */
export const GMAIL_IMAP_GB_PER_DAY = 2.3;

/**
 * The six pages. Each has:
 * - `cards`: the source cards the page speaks for (`connectableTypes('source')` ids);
 * - `rows`: one per data type the provider keeps, with a verdict:
 *   `moves`, `limit` (moves, with the limit named by `limit`), or `no` (with
 *   the limit that says why); `by` is the card that carries a moving row, and
 *   `experimental` is the app's tag on that card's face (`SOURCE_PROOFS`);
 * - `staysBehind`: the scope manifest's *Does not migrate* rows for the page's
 *   family, by their item, or null; `except` names a row the page moves
 *   another way (Google Photos, through Takeout);
 * - `limits`: the limits the page explains, each with the guide section it links;
 * - `steps`: what the person does, per card: `button` (a consent), `password`
 *   (one they create at the provider), `app` (an app of their own, registered
 *   by an administrator) or `export` (an export they ask the provider for),
 *   in the words `copy.mjs` keeps under the card's id, or under `words` where
 *   a step says more than its card (`GOOGLE_ONE_CONSENT` below);
 * - `typical`: the data types of the typical case its cost is worked out for;
 * - `from`: the request form's answer to where a person is leaving (`?from=`);
 * - `tile`: the initial on its tile (0152 D4), the app's for its first card.
 */
export const LEAVING = [
  {
    id: 'google',
    tile: 'G',
    cards: ['google', 'gmail', 'google-drive', 'archive'],
    rows: [
      { type: 'email', verdict: 'moves', by: 'gmail', experimental: false },
      { type: 'calendar', verdict: 'moves', by: 'google', experimental: false },
      { type: 'contact', verdict: 'moves', by: 'google', experimental: false },
      { type: 'file', verdict: 'limit', by: 'google-drive', limit: 'googleNative', experimental: false },
      { type: 'task', verdict: 'moves', by: 'google', experimental: true },
      { type: 'photos', verdict: 'limit', by: 'archive', limit: 'takeout', experimental: true },
    ],
    staysBehind: {
      family: 'google',
      items: [
        'Trash and Spam',
        'Mailbox settings',
        'Calendar colours and notifications',
        'Earlier versions and comments',
        'Google Keep',
        'Google Sites, Forms',
        'Single files shared with you in Drive',
        'Two files with the same name in one folder',
      ],
      except: ['Google Photos'],
    },
    limits: [
      { id: 'gmailDaily', guide: 'google#gmail' },
      { id: 'googleNative', guide: 'google#google-docs' },
      { id: 'takeout', guide: 'google#photos' },
    ],
    steps: [
      { card: 'google', kind: 'button' },
      { card: 'gmail', kind: 'button' },
      { card: 'google-drive', kind: 'button' },
      { card: 'archive', kind: 'export' },
    ],
    typical: ['email', 'calendar', 'contact', 'file'],
    from: 'google',
  },
  {
    id: 'microsoft',
    tile: 'M',
    cards: ['microsoft', 'graph', 'oauth2'],
    rows: [
      { type: 'email', verdict: 'moves', by: 'microsoft', experimental: true },
      { type: 'calendar', verdict: 'moves', by: 'microsoft', experimental: true },
      { type: 'contact', verdict: 'moves', by: 'microsoft', experimental: true },
      { type: 'file', verdict: 'moves', by: 'microsoft', experimental: true },
      { type: 'task', verdict: 'moves', by: 'microsoft', experimental: true },
    ],
    staysBehind: {
      family: 'microsoft',
      items: [
        'Trash and Spam',
        'Mailbox settings',
        'Calendar colours and notifications',
        'Earlier versions and comments',
        'SharePoint and Teams files',
        'SharePoint extras',
        'Online archive',
        'Teams chat & calls',
        'Planner',
        'Power Automate',
        'InfoPath',
        'OneNote',
        'Retention holds',
        'Other O365 apps',
      ],
      except: [],
    },
    limits: [{ id: 'otherMailboxes', guide: 'microsoft#application' }],
    steps: [
      { card: 'microsoft', kind: 'button' },
      { card: 'graph', kind: 'app' },
    ],
    typical: ['email', 'calendar', 'contact', 'file'],
    from: 'microsoft',
  },
  {
    id: 'apple',
    tile: 'A',
    cards: ['apple', 'archive'],
    rows: [
      { type: 'email', verdict: 'moves', by: 'apple', experimental: true },
      { type: 'calendar', verdict: 'moves', by: 'apple', experimental: true },
      { type: 'contact', verdict: 'moves', by: 'apple', experimental: true },
      { type: 'task', verdict: 'limit', by: 'apple', limit: 'reminders', experimental: true },
      // Through Apple's own export since alpha.20 (workplan 0171 T1, T2):
      // Experimental, as the archive card is, and read from the destination's
      // files only (`EXPORT_TARGETS`), as Google's photos are.
      { type: 'file', verdict: 'limit', by: 'archive', limit: 'icloudDrive', experimental: true },
      { type: 'photos', verdict: 'limit', by: 'archive', limit: 'appleExport', experimental: true },
    ],
    staysBehind: {
      family: 'standards',
      items: ['Trash and Spam', 'Mailbox settings', 'Calendar colours and notifications'],
      except: [],
    },
    limits: [
      { id: 'reminders', guide: 'apple#reminders' },
      { id: 'icloudDrive', guide: 'apple#files' },
      { id: 'appleExport', guide: 'apple#export' },
    ],
    steps: [
      { card: 'apple', kind: 'password' },
      { card: 'archive', kind: 'export', words: 'appleArchive' },
    ],
    typical: ['email', 'calendar', 'contact'],
    from: 'apple',
  },
  {
    id: 'dropbox',
    tile: 'D',
    cards: ['dropbox'],
    rows: [{ type: 'file', verdict: 'limit', by: 'dropbox', limit: 'paper', experimental: false }],
    staysBehind: {
      family: 'dropbox',
      items: ['Earlier versions and comments', 'Team folders in a business Dropbox'],
      except: [],
    },
    limits: [{ id: 'paper', guide: 'dropbox#what-moves' }],
    steps: [{ card: 'dropbox', kind: 'button' }],
    typical: ['file'],
    from: 'dropbox',
  },
  {
    id: 'box',
    tile: 'B',
    cards: ['box'],
    rows: [{ type: 'file', verdict: 'moves', by: 'box', experimental: true }],
    staysBehind: { family: 'box', items: ['Earlier versions and comments'], except: [] },
    limits: [{ id: 'boxTrash', guide: 'box#trash' }],
    steps: [{ card: 'box', kind: 'app' }],
    typical: ['file'],
    from: 'box',
  },
  {
    id: 'mail',
    tile: '@',
    // Mail by the IMAP card, calendars and contacts by the CalDAV and CardDAV
    // cards, which read from a server you leave since alpha.19 (workplan
    // 0169). The page named the IMAP card alone, and said the other two do
    // not move (2026-12-23).
    cards: ['imap', 'caldav', 'carddav'],
    rows: [
      { type: 'email', verdict: 'moves', by: 'imap', experimental: false },
      { type: 'calendar', verdict: 'limit', by: 'caldav', limit: 'ownAddresses', experimental: true },
      { type: 'contact', verdict: 'limit', by: 'carddav', limit: 'ownAddresses', experimental: true },
    ],
    staysBehind: { family: 'imap', items: ['Trash and Spam', 'Mailbox settings'], except: [] },
    limits: [{ id: 'ownAddresses', guide: 'dav#caldav-source' }],
    steps: [
      { card: 'imap', kind: 'password' },
      { card: 'caldav', kind: 'password' },
      { card: 'carddav', kind: 'password' },
    ],
    typical: ['email'],
    from: 'other',
  },
];

/**
 * LEAVING GOOGLE WHERE THE STACK ASKS ONCE (the owner, 2026-10-18).
 *
 * A deployment whose own Google application carries the restricted scopes says
 * so in `GOOGLE_ACCOUNT_SCOPE_CLASS=restricted` (ADR-0041), and the app then
 * reads mail and files through the Google account too: `carrierOf` in
 * `apps/web/src/services/start-plan.ts` hands them to the `google` card, so
 * *Start a migration* asks for one sign-in where the default asks for three.
 * On that build the Google page says the same. Its mail row is the account's,
 * tagged as the app tags the account's mail face (not yet proven through the
 * account, `SOURCE_PROOFS`), its files row is the account's, and the person
 * does two things: the one button, and the export for photos.
 *
 * Only the rows and the steps differ; the cards, the limits and the typical
 * case are the default page's. `site/build.mjs` picks this from the stack's
 * own setting, and the guard holds both pages to the app.
 */
export const GOOGLE_ONE_CONSENT = {
  rows: [
    { type: 'email', verdict: 'moves', by: 'google', experimental: true },
    { type: 'calendar', verdict: 'moves', by: 'google', experimental: false },
    { type: 'contact', verdict: 'moves', by: 'google', experimental: false },
    { type: 'file', verdict: 'limit', by: 'google', limit: 'googleNative', experimental: false },
    { type: 'task', verdict: 'moves', by: 'google', experimental: true },
    { type: 'photos', verdict: 'limit', by: 'archive', limit: 'takeout', experimental: true },
  ],
  steps: [
    { card: 'google', kind: 'button', words: 'googleAll' },
    { card: 'archive', kind: 'export' },
  ],
};

/**
 * The six pages as a build says them: `LEAVING` itself, or, where the stack
 * declared Google's restricted scopes, with the Google page's rows and steps
 * replaced by `GOOGLE_ONE_CONSENT`'s.
 */
export function leavingPages({ googleRestricted = false } = {}) {
  if (!googleRestricted) return LEAVING;
  return LEAVING.map((page) => (page.id === 'google' ? { ...page, ...GOOGLE_ONE_CONSENT } : page));
}
