// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A PERSON TYPES to connect one provider (workplan 0063).
 *
 * Until now this knowledge lived only as hand-written JSX inside
 * `CreateMapping.tsx`: which fields a Box source needs, that Dropbox calls its
 * client id an "App key", which values are secret. That was fine while the
 * wizard was the only door — and it stopped being fine the moment a second
 * one was wanted (add a connection from the Connections page, rotate an
 * expired credential, reuse a connection instead of re-typing it). Three
 * features, each needing the same list, and copying it into each would put
 * Box's "App key" in four places that must agree.
 *
 * WHAT THIS DELIBERATELY DOES NOT DO is describe the STORED shapes. The
 * config JSONB and the encrypted credential record are built by
 * `sourceConnectionConfig` / `sourceCredentialRecord` in the create route, and
 * they stay the single authority for that — this file only says what to ask a
 * person for, and the caller feeds the answers through those same builders. A
 * descriptor that produced stored shapes itself would be a second source of
 * truth for the thing that actually has to match what the connectors read.
 *
 * LABELS ARE THE WIZARD'S OWN i18n KEYS, reused rather than restated, so a
 * field renamed for one door is renamed for all of them — and so this file
 * adds no new translations to drift. The wizard retired since (0153 D5); its
 * keys stay, and the one form both doors draw (`AccountForm.tsx`) reads them.
 */

import { ARCHIVE_PROVIDERS, ARCHIVE_PROVIDER_NAMES, type ArchiveProvider } from './archive-providers.ts';
import { signsInToMailApart, storesItsMailServer } from './provider-accounts.ts';

/**
 * One choice in a closed list (`CredentialField.options`).
 *
 * `label` is verbatim in every language. The two keys are ours, so they are
 * keys, and both exist for one case today (workplan 0148 T3, owner decision
 * D7): an export the form offers and no reader can open yet. The option stays,
 * and says so twice: a tag inside its name, and a line under the field while
 * it is chosen. A door that does not know the keys shows the bare label, which
 * is today's screen and nothing worse.
 */
export interface CredentialOption {
  readonly value: string;
  /** Verbatim in every language — a provider's own name for its product. */
  readonly label?: string;
  /** Ours, so a key (0148 T9): the archive's two places are our words. */
  readonly labelKey?: string;
  /** A tag shown as TEXT inside the option's name, after the label (0148 T3). */
  readonly tagKey?: string;
  /** A line shown under the field while this option is the one chosen (0148 T3). */
  readonly hintKey?: string;
  /**
   * Can only be answered where the pass runs on the person's own machine
   * (0148 D11). A managed door SHOWS it, disabled, with `applianceOnlyKey`
   * beside it — never hides it (D10: nothing is hidden on managed).
   */
  readonly applianceOnly?: boolean;
  /** The line beside an `applianceOnly` answer on managed. */
  readonly applianceOnlyKey?: string;
}

export interface CredentialField {
  /**
   * The name this value has in the create route's `sourceConfig` /
   * `targetConfig` body — which is what the shape builders read.
   */
  readonly key: string;
  /** i18n key for the label, in the PROVIDER's vocabulary, not ours. */
  readonly labelKey: string;
  /** Rendered masked, and never echoed back by any API. */
  readonly secret?: boolean;
  readonly required?: boolean;
  /**
   * The other half of a pair this value belongs to, by key (ADR-0041).
   *
   * A client id is neither secret nor, since the deployment may carry its own
   * client, required — so the rotation panel, which offers "required or
   * secret", dropped it and offered the secret alone. Rotation REPLACES the
   * stored credential, so a new secret typed there travelled without its id,
   * and the doors now refuse exactly that: half a pair. This flag says the id
   * is presented wherever its secret is, so a rotated pair is a pair.
   */
  readonly pairedWith?: string;
  /**
   * The other half of a SECOND LOGIN this value belongs to, by key (workplan
   * 0161 T1): a mailbox's own address and password, which an account kind
   * that signs in to its mail apart (`MAIL_LOGIN_APART_KINDS`) stores beside
   * its sync login.
   *
   * Not `pairedWith`, because the two pairs are optional for different
   * reasons. A client pair is optional because the DEPLOYMENT may carry the
   * client, so `credentialFieldRequired` demands it where none does. A mail
   * login is optional because an account used only for calendars, contacts
   * and tasks needs none, and no deployment ever stands in for it: given
   * whole or not at all, and refused by every door when half of it is sent
   * (`halfMailLogin`). What the two flags share is the rotation panel's rule:
   * each half is offered wherever the other is, so a replaced login is whole.
   */
  readonly loginPairedWith?: string;
  /**
   * WHOSE consent mints this value (2026-09-02: Connect with Dropbox). On a
   * refresh-token field, the provider whose consent screen fills it — and
   * so which deployment-owned application may stand in for the pair beside
   * it. A screen reads it to know which button to offer; a list of kinds
   * kept in the page would be a second copy of this table.
   */
  readonly consent?: 'google' | 'dropbox' | 'microsoft';
  /** A pasted key file rather than a one-line value. */
  readonly multiline?: boolean;
  /**
   * A value CHOSEN from a closed list rather than typed (workplan 0116 T1).
   *
   * The first field that needed it is the archive connection's `provider`, and
   * the reason it is a value rather than a connection kind per export is 0116
   * §2: a third export must be a new reader and nothing else. That decision is
   * what puts a closed vocabulary in a credential form for the first time.
   *
   * A door that does not understand this flag renders a text box, which is
   * wrong but not dangerous — the create route validates the value against the
   * same list either way, so a typo is refused rather than stored. That is why
   * the list is here as data and the refusal is not: two copies of a
   * vocabulary is the drift this file exists to prevent, and the SERVER is the
   * one that must never be the copy.
   *
   * `label` is verbatim in every language, like the provider names beside it:
   * "Google Takeout" is the heading on Google's own page, and translating it
   * would send somebody looking for a page that does not exist.
   */
  readonly options?: ReadonlyArray<CredentialOption>;
  /**
   * THE VALUE A DOOR STARTS FROM, per edition (workplan 0148 T9).
   *
   * Only a choice has one, and only a choice whose answer differs by edition:
   * the archive's `where`. On the appliance the export has always been on the
   * machine's own disk, and a default that moved would change what every
   * existing mapping means. On managed that disk is ours and cannot be read
   * (0136 T5), so the destination's files come first. A field with a default
   * is never empty, so a door renders it as a choice with one answer marked,
   * not as a list with a blank at the top.
   */
  readonly defaultValue?: { readonly managed: string; readonly selfhost: string };
  /**
   * LABEL, HINT AND EXAMPLE THAT FOLLOW ANOTHER FIELD'S ANSWER (0148 T9).
   *
   * The archive's `path` names a folder on a disk or a folder of the
   * destination's files, and the two are typed differently: `/srv/exports/…`
   * against `Exports/…`, from the top of the person's own files. Keyed by the
   * other field's value; a value with no entry keeps the field as declared.
   * Read through {@link followedField}, so both doors resolve it alike.
   */
  readonly follows?: {
    readonly key: string;
    readonly byValue: Readonly<
      Record<string, { readonly labelKey: string; readonly hintKey?: string; readonly placeholder?: string }>
    >;
  };
  /**
   * The example value shown in the empty box, VERBATIM (workplan 0075).
   *
   * Not translated, and that is the point: `…apps.googleusercontent.com` and
   * `contoso.onmicrosoft.com` are shapes the provider itself uses, and a
   * Dutch rendering of them would be a Dutch rendering of somebody else's
   * identifier. Where the example is really a sentence — "paste the whole key
   * file" — it is a `placeholderKey` instead, below.
   */
  readonly placeholder?: string;
  /** A sentence under the field. Ours, so it is a key. */
  readonly hintKey?: string;
  /**
   * What the browser should offer to autofill here. Never `new-password`
   * (workplan 0189 T11, F7): every password typed into this table's boxes
   * exists at the provider already, and a phone that reads *new password*
   * offers to make one up. The wizard marked its password boxes so in 2026
   * (workplan 0037 T3), to keep a browser from filling in the member's own
   * login. The app has had no password box of its own since the sign-in page
   * became the front door, so there is no login of this address to fill in.
   */
  readonly autoComplete?: 'username' | 'off';
  /**
   * Offers a show/hide toggle. Deliberately NOT every secret: a masked
   * password is worth being able to check after a paste, while a refresh
   * token or a pasted key file is too long to proofread by eye and putting an
   * eye icon beside it only widens the shoulder-surfing window.
   */
  readonly revealable?: boolean;
  /**
   * Survives a REUSED connection (workplan 0075). A connection answers "as
   * whom do we sign in"; it cannot answer "whose files, and from which
   * folder" — that is this mapping's question, and `source_config_override`
   * exists to hold the answer (0066 T4a). Everything without this flag
   * disappears when a stored connection supplies it.
   */
  readonly perMapping?: boolean;
  /**
   * The value is a NUMBER (workplan 0072). The create schema coerces and then
   * refuses a non-number, and the Connections form rendered every field as a
   * bare text box — so a port typed as anything else came back as
   * `port: Invalid input: expected number, received NaN`, a zod path and a zod
   * sentence, in English, naming a storage key. The wizard's own port input
   * has always been `type="number"`; this is how the other doors learn it
   * without restating which field it is.
   */
  readonly numeric?: boolean;
  readonly placeholderKey?: string;
  /**
   * ASKED ONLY WHILE ANOTHER FIELD HAS ONE ANSWER (workplan 0171 T2).
   *
   * The archive's part count is Apple's question: Apple splits an export into
   * parts and a missing one cannot be seen from the rest, so the reader counts
   * them against the person's answer. Takeout's reader counts nothing, so the
   * field is not asked of it. Read through {@link fieldsAsked}, so every door
   * leaves out the same fields, and posts none of them.
   */
  readonly askedWhen?: { readonly key: string; readonly value: string };
}

/**
 * WHERE AN ACCOUNT'S SERVER IS: the settings *Replace credentials* leaves as
 * they are (2026-12-26).
 *
 * A rotation replaces a sign-in, and whose account it is where that was
 * wrong. It does not move an account to another server: every migration on it
 * is rooted there, and a rotation that re-pointed them would do so without a
 * word (`connections.ts`, the rotation door, which keeps the stored settings).
 * Yet that door demanded these of every caller and then stored none of them,
 * and the panel showed them as boxes: somebody could type another server, see
 * the check pass against the old one, and believe the account had moved.
 *
 * One list for both sides, so they cannot disagree: the door neither asks for
 * these nor reads them, and the panel shows them as what the account has, not
 * as boxes. Another server is another account.
 */
export const SERVER_SETTING_KEYS: ReadonlyArray<string> = ['host', 'port', 'url'];

/** Whether a field says where the account's server is ({@link SERVER_SETTING_KEYS}). */
export function isServerSetting(key: string): boolean {
  return SERVER_SETTING_KEYS.includes(key);
}

/**
 * The fields a form asks, given the answers so far: every field, less those
 * whose {@link CredentialField.askedWhen} is not met. Order is kept.
 */
export function fieldsAsked(
  fields: ReadonlyArray<CredentialField>,
  values: Readonly<Record<string, string | undefined>>,
): ReadonlyArray<CredentialField> {
  return fields.filter((f) => f.askedWhen === undefined || values[f.askedWhen.key] === f.askedWhen.value);
}

/** One answer of a {@link CredentialField.options} choice. */
/**
 * The field as it reads given the other answers on the form: its label, hint
 * and example after {@link CredentialField.follows}. A field that follows
 * nothing comes back as it is.
 */
export function followedField(
  field: CredentialField,
  values: Readonly<Record<string, string | undefined>>,
): CredentialField {
  const answer = field.follows ? values[field.follows.key] : undefined;
  const override = answer === undefined ? undefined : field.follows?.byValue[answer];
  if (!override) return field;
  return {
    ...field,
    labelKey: override.labelKey,
    ...(override.hintKey ? { hintKey: override.hintKey } : {}),
    ...(override.placeholder ? { placeholder: override.placeholder } : {}),
  };
}

/**
 * The answer a choice starts from on this edition, or `undefined` for a field
 * with no default (every field but the archive's `where`).
 */
export function fieldDefault(field: CredentialField, selfHost: boolean): string | undefined {
  return field.defaultValue?.[selfHost ? 'selfhost' : 'managed'];
}

/**
 * Every default among `fields` on this edition, keyed by field — what a form
 * holds before anybody has answered, and what it posts if nobody does.
 */
export function choiceDefaults(
  fields: ReadonlyArray<CredentialField>,
  selfHost: boolean,
): Record<string, string> {
  return Object.fromEntries(
    fields.flatMap((field) => {
      const value = fieldDefault(field, selfHost);
      return value === undefined ? [] : [[field.key, value]];
    }),
  );
}

/** Fields for one wizard source type, in the order a person meets them. */
/**
 * WHICH PASSWORD A PLAIN PASSWORD BOX WANTS (workplan 0189 T4, F8). The cards
 * for another mail provider, the DAV servers, Soverin and Nextcloud asked for
 * *Password* and said nothing under it. Many of those providers refuse the
 * account's own password to an app and want one made for the app. A normal
 * password typed there came back as *"The server did not accept these sign-in
 * details"*, and the person typed the same one again. The sentence says it
 * before Test has to, and its fold says what an app password is
 * (`account.password.why`). A card whose provider has a rule of its own keeps
 * its own sentence: Apple, Cirrux, Infomaniak (`PASSWORD_HINT`).
 *
 * THE MEMBER'S FORM ONLY. A person's own password card says this in a line of
 * its own, in the words read for that page (`grant.password.appPassword`), so
 * `personFieldsFor` leaves this hint off it.
 */
export const APP_PASSWORD_HINT = 'account.password.hint';

const USER = {
  key: 'username',
  labelKey: 'account.sourceUsername',
  required: true,
  placeholderKey: 'account.address.placeholder',
  autoComplete: 'username',
} as const;

const SECRET = {
  key: 'clientSecret',
  labelKey: 'account.sourceClientSecret',
  required: true,
  secret: true,
  placeholder: '••••••••',
  autoComplete: 'off',
  revealable: true,
} as const;

const REFRESH = {
  key: 'refreshToken',
  labelKey: 'account.refreshToken',
  secret: true,
  placeholder: '1//…',
  hintKey: 'account.refreshToken.hint',
  autoComplete: 'off',
} as const;

const SERVICE_ACCOUNT_KEY = {
  key: 'serviceAccountKey',
  labelKey: 'account.serviceAccountKey',
  secret: true,
  multiline: true,
  placeholderKey: 'account.serviceAccountKey.placeholder',
  hintKey: 'account.serviceAccountKey.width',
  autoComplete: 'off',
} as const;

/**
 * The four Google source types share one OAuth client and differ only in the
 * scope the token was consented with — the same reason they share a setup
 * profile in `provider-setup.ts`. Drive alone adds a root folder.
 */
function googleFields(): ReadonlyArray<CredentialField> {
  return [
    USER,
    {
      key: 'clientId',
      labelKey: 'account.clientId',
      placeholder: '…apps.googleusercontent.com',
      pairedWith: 'clientSecret',
    },
    { ...SECRET, required: false, pairedWith: 'clientId' },
    { ...REFRESH, consent: 'google' },
    SERVICE_ACCOUNT_KEY,
  ];
}

/**
 * The `microsoft` ACCOUNT type (workplan 0114) — one Entra grant, four faces.
 *
 * `googleFields()`'s sibling, and deliberately NOT `o365Fields()` below. Those
 * two ask a customer for their own app registration and require every part of
 * it; this one is the grant-button shape, where the deployment may carry the
 * application and the person carries only the consent (ADR-0041).
 *
 * Three differences from Google's, each with a reason:
 *
 *  - **The refresh token was `required` until alpha.20.** There is no
 *    service-account equivalent here, so without the token there is no
 *    credential at all; since a grant link can bring it (workplan 0171 §3.3),
 *    an account saved for somebody else is saved without one, and Start waits
 *    for it (`awaitingGrantRefusal`).
 *  - **No `serviceAccountKey`.** Graph's application flow is a client secret
 *    with `.default`, which `graph`/`oauth2` already offer. Putting a field
 *    here that this row's builders never read would be offering something that
 *    cannot work — the same rule that keeps the app-password field on `gmail`
 *    alone.
 *  - **`tenantId` is present and OPTIONAL**, which is the whole asymmetry with
 *    `o365Fields()`. A row that took the grant button has no directory of its
 *    own and the deployment's authority answers for it (`common` unless an
 *    operator declared otherwise). A customer using their own single-tenant
 *    registration types theirs here and it wins — sending them to `common`
 *    fails at Entra with a message about the application not being found,
 *    which reads like a typo and is not one (0114 T1).
 */
function microsoftAccountFields(): ReadonlyArray<CredentialField> {
  return [
    USER,
    {
      key: 'clientId',
      labelKey: 'account.clientId',
      placeholder: '00000000-0000-0000-0000-000000000000',
      pairedWith: 'clientSecret',
    },
    { ...SECRET, required: false, pairedWith: 'clientId' },
    // Not `required` since alpha.20 (workplan 0171 §3.3): an account saved for
    // somebody else is connected by their own grant link, which stores the
    // token on the migration. Start is held until a token is there
    // (`awaitingGrantRefusal`), as it is for Google's.
    { ...REFRESH, consent: 'microsoft', placeholder: '0.AXoA…' },
    {
      key: 'tenantId',
      labelKey: 'account.tenantId',
      placeholder: 'somename.onmicrosoft.com',
      hintKey: 'account.microsoft.tenantId.hint',
    },
  ];
}

/**
 * The `apple` ACCOUNT type (workplan 0115) — one app-specific password, four
 * faces, and NO BUTTON.
 *
 * The shortest descriptor of any provider account, and the shape is the
 * finding rather than an omission. `googleFields()` and
 * `microsoftAccountFields()` both carry a client pair and a refresh token
 * because a consent screen fills them. **Apple publishes no OAuth scope for
 * Mail, Calendar, Contacts, Reminders or iCloud Drive to anybody outside
 * Apple**, so there is no client to carry, no token to receive and nothing for
 * a `consent:` to name. Sign in with Apple grants a name and an email address,
 * which is an identity and not a mailbox — this product offers it as a way to
 * SIGN IN and it reaches no data at all.
 *
 * So: an address and a password, like `imap` — and one field's hint doing real
 * work. Apple requires two-factor authentication on every Apple Account, and a
 * two-factor account's own password is refused by IMAP, CalDAV and CardDAV BY
 * DESIGN. Somebody who types their Apple Account password gets a rejection
 * from Apple that says only that the password is wrong, which it is not: it is
 * the right password of a kind that cannot be used here. The hint is the
 * difference between a five-minute setup and a support ticket, which is why it
 * names the page rather than describing it.
 */
function appleAccountFields(): ReadonlyArray<CredentialField> {
  return [
    // Apple's own domain in the example, and the word before it in the
    // reader's language like every other address box (workplan 0189 T11).
    { ...USER, placeholderKey: 'account.appleAddress.placeholder' },
    {
      key: 'password',
      labelKey: 'account.appleAppPassword',
      required: true,
      secret: true,
      placeholder: 'abcd-efgh-ijkl-mnop',
      hintKey: 'account.appleAppPassword.hint',
      autoComplete: 'off',
      revealable: true,
    },
  ];
}

/**
 * The `archive` type (workplan 0116 T1) — TWO fields, and neither is a secret.
 *
 * Every other entry in this file asks for something that proves who you are.
 * This one asks WHICH export and WHERE it is, because a gatekeeper's answer to
 * a data-portability request is a file rather than an account. The consequence
 * worth stating out loud is that `secretFieldKeys('source', 'archive')`
 * answers `[]` — that is this kind's truth, not a descriptor somebody forgot
 * to mark up, and the rotation panel offering nothing to rotate is correct.
 *
 * `provider` is `perMapping: false` (the default) because it is a property of
 * the archive itself: one connection, one export, one reader. `path` is
 * per-mapping for the reason `rootFolderId` is — a second migration from the
 * same person's exports points at the NEXT archive, and 0116 §5's delta is
 * precisely the case of two archives from one provider two months apart.
 *
 * The hint carries the address the person has to visit before any of this
 * exists, per provider, because the hard part of an archive import is the
 * twenty minutes on somebody else's site and not the form.
 *
 * AND WHERE THE EXPORT IS KEPT (workplan 0148 T9, D11): `where`, a choice of
 * two, before the path it gives a meaning to. `target` is a folder of the
 * files the migration writes to, read over WebDAV by byte range (0116 T4);
 * `disk` is the machine running the pass, which is the appliance and only the
 * appliance. Per-mapping like the path, because the next export in a series
 * can be kept somewhere else. The disk answer is `applianceOnly`: a managed
 * door shows it disabled, with its line, and defaults to the destination; an
 * appliance defaults to the disk, which is what every existing mapping means.
 */
/**
 * The line an export's option says while it is chosen (workplan 0171 §2.5).
 * Apple's: with Advanced Data Protection on, its export leaves photos and
 * Drive out, so it is said before anybody asks Apple for a week's wait.
 */
const ARCHIVE_OPTION_LINES: Readonly<Partial<Record<ArchiveProvider, string>>> = {
  'apple-privacy': 'account.archiveProvider.apple.adp',
};

function archiveFields(): ReadonlyArray<CredentialField> {
  return [
    {
      key: 'provider',
      labelKey: 'account.archiveProvider',
      required: true,
      // Derived from the shared vocabulary rather than written out: this list
      // and `ARCHIVE_PROVIDERS` disagreeing would mean a form offering an
      // export the create door refuses, or hiding one it accepts.
      //
      // Every export has a reader since alpha.20 (workplan 0171 T1), so the
      // *To be tested* tag and its cannot-read line are gone (0171 T2; they
      // were 0148 D7's). Apple's option says, while chosen, what its export
      // leaves out: with Advanced Data Protection on, photos and Drive (§2.4).
      options: ARCHIVE_PROVIDERS.map((value) => ({
        value,
        label: ARCHIVE_PROVIDER_NAMES[value],
        ...(ARCHIVE_OPTION_LINES[value] === undefined ? {} : { hintKey: ARCHIVE_OPTION_LINES[value] }),
      })),
      hintKey: 'account.archiveProvider.hint',
    },
    {
      key: 'where',
      labelKey: 'account.archiveWhere',
      options: [
        { value: 'target', labelKey: 'account.archiveWhere.target' },
        {
          value: 'disk',
          labelKey: 'account.archiveWhere.disk',
          applianceOnly: true,
          applianceOnlyKey: 'account.archiveWhere.disk.onlyAppliance',
        },
      ],
      defaultValue: { managed: 'target', selfhost: 'disk' },
      perMapping: true,
    },
    {
      key: 'path',
      labelKey: 'account.archivePath',
      required: true,
      placeholder: '/srv/exports/takeout-20260904',
      hintKey: 'account.archivePath.hint',
      perMapping: true,
      follows: {
        key: 'where',
        byValue: {
          target: {
            labelKey: 'account.archivePath.target',
            hintKey: 'account.archivePath.target.hint',
            placeholder: 'Exports/takeout-20260904',
          },
        },
      },
    },
    // HOW MANY PARTS APPLE GAVE (workplan 0171 §2.3, T2). A part that was
    // never downloaded cannot be seen from the others, so the reader counts
    // the `.zip` files against this answer and refuses fewer, naming both
    // numbers. Asked of Apple's export only; Takeout's reader counts nothing.
    // Per-mapping with the path: the next export is its own download. Not
    // required, because an extracted export has no parts to count.
    {
      key: 'parts',
      labelKey: 'account.archiveProvider.apple.parts',
      hintKey: 'account.archiveProvider.apple.parts.hint',
      numeric: true,
      perMapping: true,
      askedWhen: { key: 'provider', value: 'apple-privacy' },
    },
  ];
}

/**
 * The DAV targets' escape hatch (0105 T1): a full base URL, for a provider
 * whose DAV root is NOT at the host root and whose `/.well-known` does not
 * lead there. host+port alone can only say `https://host:port/`; a customer
 * target like `https://mail.example.com/dav/` was inexpressible through this
 * door until the field existed. Optional — when present it wins over
 * host+port (`davUrl`'s existing precedence), when absent nothing changes.
 * DAV types only: an IMAP target has no URL, and a JMAP target's baseUrl is
 * derived (the clients append `/.well-known/jmap` themselves).
 *
 * Declared before `SOURCE_FIELDS` because the DAV SOURCES carry it too
 * (workplan 0169), and that table is built as the module loads.
 */
const TARGET_DAV_URL: CredentialField = {
  key: 'url',
  labelKey: 'account.targetDavUrl',
  placeholder: 'https://cloud.example.com/remote.php/dav',
  hintKey: 'account.targetDavUrl.hint',
};

/**
 * oauth2 and graph authenticate with the customer's OWN Entra app
 * registration (0037 T6, ADR-0006's row-14 model), so what they ask for is a
 * registration and a mailbox — never a server address.
 */
function o365Fields(): ReadonlyArray<CredentialField> {
  return [
    USER,
    {
      key: 'tenantId',
      labelKey: 'account.tenantId',
      required: true,
      placeholder: 'somename.onmicrosoft.com',
      hintKey: 'account.tenantId.hint',
    },
    {
      key: 'clientId',
      labelKey: 'account.clientId',
      required: true,
      placeholder: '00000000-0000-0000-0000-000000000000',
    },
    SECRET,
  ];
}

const SOURCE_FIELDS: Readonly<Record<string, ReadonlyArray<CredentialField>>> = {
  // The export archive (workplan 0116 T1). First in the map only because the
  // map is alphabetical; first in this product's history as a source whose
  // credential is a path.
  archive: archiveFields(),
  box: [
    USER,
    // The CCG subject — WHOSE files the token reads. One subject per mapping
    // (ADR-0033), so it outlives a reused connection. Beside the username
    // rather than below the client pair (2026-09-07): both fields answer WHO,
    // and a person who has just typed one is holding the other.
    {
      key: 'userId',
      labelKey: 'account.boxUserId',
      required: true,
      placeholderKey: 'account.boxUserId.placeholder',
      perMapping: true,
    },
    { key: 'clientId', labelKey: 'account.clientId', required: true },
    SECRET,
    {
      key: 'rootFolderId',
      labelKey: 'account.boxRootFolderId',
      placeholderKey: 'account.boxRootFolderId.placeholder',
      perMapping: true,
    },
  ],
  dropbox: [
    USER,
    // Dropbox's App Console calls it an App key, so the field does too. Paired
    // with its secret and no longer required on its own (2026-09-02: Connect
    // with Dropbox): the deployment may carry the app, as it may Google's
    // client, and a screen folds the pair away where it does.
    { key: 'clientId', labelKey: 'account.dropboxAppKey', pairedWith: 'clientSecret' },
    { ...SECRET, required: false, pairedWith: 'clientId' },
    // Not `required` on the descriptor since alpha.21 (workplan 0174 §6), as
    // Google's and Microsoft's are not: an account saved for somebody else is
    // granted by link, so the create door must take it with the address alone.
    // Every form still demands it (`credentialFieldRequired`: a consent token
    // is never optional on a screen), and a migration without one does not
    // start (`awaitingGrantRefusal`).
    { ...REFRESH, consent: 'dropbox' },
    {
      key: 'rootPath',
      labelKey: 'account.dropboxRootPath',
      placeholderKey: 'account.dropboxRootPath.placeholder',
      perMapping: true,
    },
  ],
  'google-drive': [
    ...googleFields(),
    {
      key: 'rootFolderId',
      labelKey: 'account.rootFolderId',
      placeholderKey: 'account.rootFolderId.placeholder',
      perMapping: true,
    },
  ],
  /**
   * Gmail alone gains the app-password field (workplan 0089 T7).
   *
   * NOT on the other three, and that is a fact rather than a preference: an app
   * password is an IMAP credential, and Calendar, Contacts and Drive are not
   * reached over IMAP. Offering it there would be offering something that
   * cannot work.
   *
   * **Last in the list, and optional**, so the OAuth fields are what a reader
   * meets first — the ordering carries "never the default" the same way the
   * factory's branch ordering does. Everything a person needs in order to
   * decide against it travels in the hint: Google's own recommendation, the
   * 2-step-verification prerequisite, that it is personal accounts only, and
   * where it is withdrawn.
   */
  gmail: [
    ...googleFields(),
    {
      key: 'appPassword',
      labelKey: 'account.gmailAppPassword',
      hintKey: 'account.gmailAppPassword.hint',
      secret: true,
      autoComplete: 'off',
      placeholder: 'xxxx xxxx xxxx xxxx',
    },
  ],
  'google-calendar': googleFields(),
  'google-contacts': googleFields(),
  // The ACCOUNT kind (workplan 0106 T3b) — the SAME three fields, because it
  // is the same credential: one OAuth client and one refresh token, consented
  // for however many faces were ticked. What differs is the consent's scope
  // set, which is the authorize route's business and not a field anybody
  // types.
  google: googleFields(),
  // The Microsoft ACCOUNT kind (workplan 0114), cohabiting with `graph` and
  // `oauth2` exactly as `google` cohabits with its four single-purpose types:
  // a customer who registered their own Entra application keeps using it, and
  // a person who just wants their mail presses a button.
  microsoft: microsoftAccountFields(),
  // The Apple ACCOUNT kind (workplan 0115). No cohabiting kinds to explain:
  // there has never been an `icloud` or an `apple-*` type, because there is no
  // Apple API to have built one on. This row IS Apple, and it reaches four
  // faces over three protocols with one password.
  apple: appleAccountFields(),
  graph: o365Fields(),
  oauth2: o365Fields(),
  // THE DAV PROTOCOLS AS SOURCES (workplan 0169; the owner, 2026-11-24:
  // *"add only the generic cards as source"*). Any server that speaks the
  // words, beside IMAP in the protocol lane: host and port, the base URL as
  // the escape hatch for a server whose DAV root is behind a path (`davUrl`'s
  // precedence, the same field the DAV targets carry), and one login. No
  // Nextcloud source card: a Nextcloud is reached through these three.
  caldav: davSourceFields(),
  carddav: davSourceFields(),
  webdav: davSourceFields(),
  imap: [
    { key: 'host', labelKey: 'account.host', required: true, placeholder: 'imap.example.com' },
    { key: 'port', labelKey: 'account.port', required: true, numeric: true, placeholder: '993' },
    USER,
    {
      key: 'password',
      labelKey: 'account.sourcePassword',
      required: true,
      secret: true,
      placeholder: '••••••••',
      hintKey: APP_PASSWORD_HINT,
      autoComplete: 'off',
      revealable: true,
    },
  ],
};

/**
 * A DAV source's door (workplan 0169): where, then who. The same shape as a
 * DAV target's door (`withDavUrl` over `TARGET_FIELDS`), with the source's
 * own labels for the login, so the two sides read alike.
 */
function davSourceFields(): ReadonlyArray<CredentialField> {
  return [
    { key: 'host', labelKey: 'account.host', required: true, placeholder: 'dav.example.com' },
    { key: 'port', labelKey: 'account.port', required: true, numeric: true, placeholder: '443' },
    TARGET_DAV_URL,
    USER,
    {
      key: 'password',
      labelKey: 'account.sourcePassword',
      required: true,
      secret: true,
      placeholder: '••••••••',
      hintKey: APP_PASSWORD_HINT,
      autoComplete: 'off',
      revealable: true,
    },
  ];
}

/**
 * The EXAMPLE a target's host box shows, per protocol (2026-09-07).
 *
 * One shared list gave every target `jmap.example.com` and `443`, so six of
 * the seven doors showed an example that was wrong for them — an IMAP target
 * suggested a JMAP host on port 443 while the IMAP SOURCE door, two clicks
 * away, correctly said 993. A placeholder is the only worked example most
 * people read; one that names the wrong protocol teaches the wrong thing.
 */
const TARGET_HOST_EXAMPLE: Readonly<Record<string, { host: string; port: string }>> = {
  jmap: { host: 'jmap.example.com', port: '443' },
  imap: { host: 'imap.example.com', port: '993' },
  caldav: { host: 'dav.example.com', port: '443' },
  carddav: { host: 'dav.example.com', port: '443' },
  webdav: { host: 'dav.example.com', port: '443' },
  soverin: { host: 'caldav.soverin.net', port: '443' },
  // The server https://cirrux.co/help/setup names for Calendar, Contacts and
  // Reminders alike. The page gives no port; a DAV server named alone is
  // HTTPS on 443, which `USUAL_PORT` states for every DAV protocol.
  cirrux: { host: 'api.cirrux.co', port: '443' },
  // "Pour l'adresse du serveur, utilisez uniquement sync.infomaniak.com"
  // (https://www.infomaniak.com/fr/support/faq/1544, read 2026-11-19), for
  // contacts and calendars alike. No port is given; Thunderbird's page names
  // the account address `https://sync.infomaniak.com`, which is 443.
  infomaniak: { host: 'sync.infomaniak.com', port: '443' },
};

/** Every target speaks host/port/user/password; only the protocol differs. */
const TARGET_FIELDS: ReadonlyArray<CredentialField> = [
  { key: 'host', labelKey: 'account.host', required: true, placeholder: 'jmap.example.com' },
  { key: 'port', labelKey: 'account.port', required: true, numeric: true, placeholder: '443' },
  {
    key: 'username',
    labelKey: 'account.targetUsername',
    required: true,
    placeholderKey: 'account.address.placeholder',
    autoComplete: 'username',
  },
  {
    key: 'password',
    labelKey: 'account.targetPassword',
    required: true,
    secret: true,
    placeholder: '••••••••',
    hintKey: APP_PASSWORD_HINT,
    autoComplete: 'off',
    revealable: true,
  },
];

const TARGET_TYPES = ['jmap', 'imap', 'caldav', 'carddav', 'webdav', 'soverin', 'nextcloud', 'cirrux', 'infomaniak'] as const;


// `soverin` is DAV-shaped at the door (0106 T4a): one account, the DAV base
// URL as its escape hatch, exactly like the protocol trio. `cirrux` is the
// same door (0160 T1): Cirrux publishes a DAV host and no path, so the base
// URL box stays empty until somebody's account shows it is needed.
// `infomaniak` too (0161 T1): `sync.infomaniak.com` sends `/.well-known/caldav`
// and `/.well-known/carddav` back to its own root (302, read 2026-11-19), so
// the DAV clients find the calendars from there (RFC 6764). The box stays for
// the fuller URL Infomaniak's configuration assistant shows (its Thunderbird
// page, https://www.infomaniak.com/fr/support/faq/2046).
const DAV_TARGET_TYPES = ['caldav', 'carddav', 'webdav', 'soverin', 'cirrux', 'infomaniak'] as const;

/**
 * WHERE, THEN WHO — the base URL belongs with host and port (2026-09-07).
 *
 * It was appended last, under the password, and that position is half the
 * reason the owner asked "why do i have a host and a dav base url?": the
 * field that ANSWERS host and port stood three boxes below them, reading as
 * an afterthought to the credential rather than as the address it is. Beside
 * them, the pair explains itself — type the URL and host and port stop
 * mattering, which is exactly what `davUrl`'s precedence does.
 */
function withDavUrl(fields: ReadonlyArray<CredentialField>): ReadonlyArray<CredentialField> {
  const afterPort = fields.findIndex((f) => f.key === 'port') + 1;
  return [...fields.slice(0, afterPort), TARGET_DAV_URL, ...fields.slice(afterPort)];
}

/**
 * THE NEXTCLOUD DOOR ASKS FOR THE ADDRESS A PERSON HAS (2026-09-07, the owner
 * on his own stack: "why do i have a host and a dav base url?").
 *
 * Every other DAV door takes host+port and builds `https://host:port/`, with
 * the base URL as an escape hatch for a provider whose root sits behind a
 * path. For a Nextcloud that is exactly inverted: the root is ALWAYS behind
 * `/remote.php/dav`, so host+port can never be right and the escape hatch is
 * the only field that can be. Shipped the other way round, the card meant to
 * replace three connections asked for three fields, two of them ignored, and
 * marked the one that works "(optional)".
 *
 * So this door asks for the URL, required, and does not ask for host or port
 * at all. The add route demands what the descriptor demands — "the demand
 * FOLLOWS THE DESCRIPTOR", `configShapeFor` — so nothing else has to know.
 */
const NEXTCLOUD_TARGET_FIELDS: ReadonlyArray<CredentialField> = [
  // Its own hint: `TARGET_DAV_URL`'s says "only when the DAV root is not at
  // the host root", and this door has no host to compare a root against.
  { ...TARGET_DAV_URL, required: true, hintKey: 'account.nextcloudDavUrl.hint' },
  ...TARGET_FIELDS.filter((f) => f.key !== 'host' && f.key !== 'port'),
];

/**
 * The account kind's MAIL face (0106 T4b): the IMAP host the person's provider
 * names, typed here rather than guessed anywhere — a provider directory may
 * one day PRE-FILL it (T5, parked), but the record stays what was typed and
 * what Test measured. Optional, because an account used only for calendars
 * and contacts needs no mail server; the create door demands it the moment
 * the email domain is ticked, by name.
 *
 * Every kind in `MAIL_SERVER_ACCOUNT_KINDS` asks for it (0160 T1 added
 * `cirrux`, 0161 T1 `infomaniak`). The label keys keep the name of the kind
 * that first needed them, because the words are not Soverin's: "Mail server",
 * "Mail port".
 */
const MAIL_SERVER_FIELDS: ReadonlyArray<CredentialField> = [
  {
    key: 'mailHost',
    labelKey: 'account.soverinMailHost',
    placeholder: 'imap.example.com',
    hintKey: 'account.soverinMailHost.hint',
  },
  { key: 'mailPort', labelKey: 'account.soverinMailPort', numeric: true, placeholder: '993' },
];

/**
 * A sentence under a door's Password box, for the providers that refuse the
 * account's own password (0160 T1).
 *
 * Cirrux says so on its setup page: *"Your main account password cannot be
 * used for IMAP, SMTP, or CalDAV connections"*, and an app password is made
 * per mailbox, on its Passwords tab (https://cirrux.co/help/setup, read
 * 2026-11-19). A person who types the password they sign in with gets a
 * refusal for every face, so the box says which password it wants before
 * Test has to.
 */
const PASSWORD_HINT: Readonly<Record<string, string>> = {
  cirrux: 'account.cirruxAppPassword.hint',
  // Infomaniak's sync password is an app password when two-step validation is
  // on, and the account's own password when it is off
  // (https://www.infomaniak.com/fr/support/faq/1544, read 2026-11-19): the
  // box says which, before Test has to.
  infomaniak: 'account.infomaniakSyncPassword.hint',
};

/**
 * A Username box that does not take an email address (0161 T1): its example
 * and the sentence under it.
 *
 * Every other target signs in with an address, and the box's example says
 * `someone@example.com`. Infomaniak's calendars and contacts sign in with a
 * short sync username, "par exemple AB12345", which its configuration
 * assistant at config.infomaniak.com shows
 * (https://www.infomaniak.com/fr/support/faq/1544, read 2026-11-19). An
 * address typed there is a username nobody has tested, so the box shows the
 * shape Infomaniak shows, and says where to find it.
 */
const USERNAME_HINT: Readonly<Record<string, { readonly hintKey: string; readonly placeholder: string }>> = {
  infomaniak: { hintKey: 'account.infomaniakSyncUsername.hint', placeholder: 'AB12345' },
};

/** TARGET_FIELDS with the host/port example this protocol actually uses. */
function targetFieldsWithExample(type: string): ReadonlyArray<CredentialField> {
  const example = TARGET_HOST_EXAMPLE[type];
  const passwordHint = PASSWORD_HINT[type];
  const usernameHint = USERNAME_HINT[type];
  if (!example && !passwordHint && !usernameHint) return TARGET_FIELDS;
  return TARGET_FIELDS.map((f) =>
    f.key === 'host' && example
      ? { ...f, placeholder: example.host }
      : f.key === 'port' && example
        ? { ...f, placeholder: example.port }
        : f.key === 'password' && passwordHint
          ? { ...f, hintKey: passwordHint }
          : f.key === 'username' && usernameHint
            ? { ...f, placeholder: usernameHint.placeholder, hintKey: usernameHint.hintKey }
            : f,
  );
}

/**
 * THE MAILBOX'S OWN LOGIN (workplan 0161 T1), for the kinds whose mail signs
 * in apart (`MAIL_LOGIN_APART_KINDS`): the full address, and the password made
 * for it. Both optional, as the mail server is: the create door demands them
 * by name the moment email is ticked, and every door refuses half of one.
 * `mailPassword` is a secret like any password, so no door hands it back and
 * no form prefills it. Each half names the other (`loginPairedWith`), so the
 * rotation panel offers them together.
 *
 * The labels say what they are in any provider's words; the line under each
 * box is the provider's, through `MAIL_LOGIN_HINT`.
 */
const MAIL_LOGIN_FIELDS: ReadonlyArray<CredentialField> = [
  {
    key: 'mailUsername',
    labelKey: 'account.mailUsername',
    placeholderKey: 'account.address.placeholder',
    autoComplete: 'off',
    loginPairedWith: 'mailPassword',
  },
  {
    key: 'mailPassword',
    labelKey: 'account.mailPassword',
    secret: true,
    placeholder: '••••••••',
    autoComplete: 'off',
    revealable: true,
    loginPairedWith: 'mailUsername',
  },
];

/**
 * The line under each mail login box, per kind. Infomaniak's says where the
 * mail password is made, on the address's Devices tab
 * (https://www.infomaniak.com/fr/support/faq/1321), and that an app password
 * is refused for mail (https://www.infomaniak.com/fr/support/faq/2855).
 */
const MAIL_LOGIN_HINT: Readonly<Record<string, Readonly<Partial<Record<string, string>>>>> = {
  infomaniak: {
    mailUsername: 'account.infomaniakMailUsername.hint',
    mailPassword: 'account.infomaniakMailPassword.hint',
  },
};

/** The mailbox's login boxes, with the lines this kind's provider gives them. */
function mailLoginFieldsFor(type: string): ReadonlyArray<CredentialField> {
  const hints = MAIL_LOGIN_HINT[type] ?? {};
  return MAIL_LOGIN_FIELDS.map((f) => (hints[f.key] ? { ...f, hintKey: hints[f.key] } : f));
}

/**
 * What to ask for, or `[]` when the type is not one this product connects to.
 * An empty list is a refusal to guess, not a form with no fields — callers
 * check it and say so.
 */
export function credentialFieldsFor(
  role: 'source' | 'target',
  type: string,
): ReadonlyArray<CredentialField> {
  if (role === 'target') {
    if (type === 'nextcloud') return NEXTCLOUD_TARGET_FIELDS;
    if (storesItsMailServer(type)) {
      return [
        ...withDavUrl(targetFieldsWithExample(type)),
        ...MAIL_SERVER_FIELDS,
        ...(signsInToMailApart(type) ? mailLoginFieldsFor(type) : []),
      ];
    }
    if ((DAV_TARGET_TYPES as ReadonlyArray<string>).includes(type)) {
      return withDavUrl(targetFieldsWithExample(type));
    }
    return (TARGET_TYPES as ReadonlyArray<string>).includes(type)
      ? targetFieldsWithExample(type)
      : [];
  }
  // Only the table's own: the type is what somebody sent, and `constructor` or
  // `__proto__` there found what every object has, which is no list of fields.
  return Object.prototype.hasOwnProperty.call(SOURCE_FIELDS, type) ? SOURCE_FIELDS[type]! : [];
}

/** The wizard types each side offers — what an "add a connection" form can list. */
export function connectableTypes(role: 'source' | 'target'): ReadonlyArray<string> {
  return role === 'target' ? [...TARGET_TYPES] : Object.keys(SOURCE_FIELDS).sort();
}

/** The boxes that hold an address somebody signs in with. */
const ADDRESS_KEYS: ReadonlyArray<string> = ['username', 'mailUsername'];
/** The boxes that hold a server's name or address. */
const SERVER_KEYS: ReadonlyArray<string> = ['host', 'mailHost', 'url'];

/**
 * THE KEYBOARD A PHONE OFFERS FOR A BOX (workplan 0189 T11, F7).
 *
 * A plain text box starts with a capital and corrects words, which breaks an
 * address and a server's name. So a box for an address asks for the e-mail
 * keyboard, a box for a server for the one for web addresses, and a number for
 * the digits. A secret asks for none: it is typed in a password box, which a
 * phone neither capitalises nor corrects. Every other box keeps the plain
 * keyboard, and the form that draws it turns capitals and correcting off, since
 * no box of this table holds prose.
 *
 * Read by key, so a person's own card, which is sent only a box's key and
 * whether it is a secret, asks for the same keyboard as the member's form.
 */
export function keyboardOf(
  field: Pick<CredentialField, 'key'> & Partial<Pick<CredentialField, 'numeric' | 'secret'>>,
): 'numeric' | 'email' | 'url' | undefined {
  if (field.numeric === true) return 'numeric';
  if (field.secret === true) return undefined;
  if (ADDRESS_KEYS.includes(field.key)) return 'email';
  if (SERVER_KEYS.includes(field.key)) return 'url';
  return undefined;
}

/** Just the secret ones — what must never be rendered in the clear or echoed back. */
export function secretFieldKeys(role: 'source' | 'target', type: string): ReadonlyArray<string> {
  return credentialFieldsFor(role, type)
    .filter((f) => f.secret)
    .map((f) => f.key);
}

/**
 * `connection.kind` → the wizard type the rest of this file is keyed by
 * (workplan 0065).
 *
 * The two vocabularies differ by an underscore for historical reasons —
 * `connection.kind` predates the wizard, so Drive is `google_drive` there and
 * `google-drive` here — and the gap is silent when you get it wrong: looking a
 * setup profile up by KIND answers `[]`, which renders as "this provider needs
 * nothing set up in advance". That is what the Connections page did for every
 * Google connection until this existed.
 *
 * The server's `sourceKindFor` is the forward direction; this is its inverse,
 * and a test pins them as a round trip.
 */
export function wizardTypeForConnectionKind(kind: string): string {
  switch (kind) {
    case 'google_drive':
      return 'google-drive';
    case 'google_calendar':
      return 'google-calendar';
    case 'google_contacts':
      return 'google-contacts';
    case 'o365':
      // Both `oauth2` and `graph` store as o365 and share a field list, so
      // either answer is correct for the fields. Not for the checklist: their
      // setup profiles differ since workplan 0148 T5 (a) (Exchange Online's
      // permission against Microsoft Graph's), and the kind cannot say which
      // card made the row. So Connections does not open a checklist through
      // this answer for an o365 row; it links both cards' (its
      // `CARDS_OF_ONE_KIND`).
      return 'graph';
    default:
      return kind;
  }
}

/**
 * What to CALL a provider on screen (workplan 0074).
 *
 * The setup checklist rendered the wizard type itself — `oauth2` — as its
 * heading and in its provider chooser, and the owner asked the right question:
 * *how should a user guess that is for Entra ID?* They should not have to. A
 * type is a key the code agrees on; a name is what the person came in knowing.
 *
 * It lives beside the field descriptor rather than in the web dictionary for
 * the reason the descriptor lives here at all: these are the vocabulary of the
 * PROVIDER, not our copy, so they are identical in every language and must not
 * drift between the doors that show them. `providerDisplayNamesCoverEveryType`
 * pins that a type without a name fails loudly rather than rendering a key.
 *
 * The Microsoft pair is deliberately named for the product an admin buys, with
 * the protocol kept in parentheses: `oauth2` and `graph` differ by transport,
 * and nobody arrives thinking "I need the OAuth2 one".
 */
const PROVIDER_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  imap: 'IMAP',
  // The method in the brackets, not the mechanism (0107 T1): "(OAuth2)" said
  // how it authenticates, not how it connects — the distinction a person
  // picking between the two actually needs.
  oauth2: 'Microsoft 365 (IMAP)',
  microsoft: 'Microsoft 365 account',
  apple: 'Apple account (iCloud)',
  graph: 'Microsoft 365 (Graph API)',
  'google-drive': 'Google Drive',
  gmail: 'Gmail',
  'google-calendar': 'Google Calendar',
  'google-contacts': 'Google Contacts',
  // Just the company: this door is the ACCOUNT, and naming it for one of its
  // products is what the three above already do.
  google: 'Google account',
  dropbox: 'Dropbox',
  box: 'Box',
  // Named for what it IS rather than for either gatekeeper, because one card
  // covers both and a third export joins it without renaming anything. Which
  // export a particular connection holds is on the connection
  // (`archiveProviderName`), where it can be right about one of them.
  archive: 'Export archive',
  jmap: 'JMAP',
  caldav: 'CalDAV',
  carddav: 'CardDAV',
  webdav: 'WebDAV',
  soverin: 'Soverin',
  // The PRODUCT, not the protocols. A person with a Nextcloud does not think
  // "I have a CalDAV, a CardDAV and a WebDAV" — they think they have a
  // Nextcloud, and describing it three times is the friction this card
  // removes (owner's ask, 2026-09-07).
  nextcloud: 'Nextcloud',
  cirrux: 'Cirrux',
  infomaniak: 'Infomaniak',
};

/**
 * THE NAMES DUTCH WRITES ITS OWN WAY (the owner, 2026-10-05: *"Write provider
 * names the Dutch way in the Dutch app"*). A compound with a name takes a
 * hyphen in Dutch, as the app's Dutch sentences already write it
 * (*Google-account*, *Microsoft 365-account*, *Apple-account*), and Google
 * names two of its products in Dutch itself (*Google Agenda*, *Google
 * Contacten*). Every other name is a brand or a protocol, and the same in
 * both languages.
 */
const PROVIDER_DISPLAY_NAMES_NL: Readonly<Record<string, string>> = {
  microsoft: 'Microsoft 365-account',
  apple: 'Apple-account (iCloud)',
  'google-calendar': 'Google Agenda',
  'google-contacts': 'Google Contacten',
  google: 'Google-account',
  archive: 'Exportarchief',
};

/** The languages a provider's name is written in. */
export type ProviderNameLocale = 'en' | 'nl';

/**
 * The provider's name, in the reader's language, or the type itself when
 * nothing names it — shown as itself rather than blanked, on the same
 * principle as an unlabelled field key: a gap you can see is a bug report, a
 * gap you cannot is a mystery.
 *
 * English unless asked: a server's line and a log say the English name. A
 * screen passes its reader's language, and `a-provider-named-in-the-readers-language`
 * fails for a screen of the web app that does not.
 */
export function providerDisplayName(type: string, locale: ProviderNameLocale = 'en'): string {
  if (locale === 'nl' && Object.prototype.hasOwnProperty.call(PROVIDER_DISPLAY_NAMES_NL, type)) {
    return PROVIDER_DISPLAY_NAMES_NL[type]!;
  }
  return Object.prototype.hasOwnProperty.call(PROVIDER_DISPLAY_NAMES, type) ? PROVIDER_DISPLAY_NAMES[type]! : type;
}

/** The types Dutch names its own way, for the test that holds them to the English table. */
export function providerTypesWithDutchNames(): ReadonlyArray<string> {
  return Object.keys(PROVIDER_DISPLAY_NAMES_NL);
}

/** Every type this product connects to, for the coverage lock. */
export function typesNeedingDisplayNames(): ReadonlyArray<string> {
  return [...new Set([...connectableTypes('source'), ...connectableTypes('target')])];
}

/** Whether every connectable type has a real name. Used by the lock test. */
export function providerDisplayNamesCoverEveryType(): ReadonlyArray<string> {
  return typesNeedingDisplayNames().filter((t) => !(t in PROVIDER_DISPLAY_NAMES));
}

/**
 * WHAT THIS DEPLOYMENT ACTUALLY DEMANDS, which is not what the descriptor
 * alone can say (2026-09-07, the owner: "the appliance might require those
 * fields").
 *
 * A client id and secret are `required: false` because the deployment MAY
 * carry its own (ADR-0041) — true on the managed edition with
 * `GOOGLE_OAUTH_CLIENT_ID` and friends set. On an appliance with none, the
 * same two fields are the only way forward, and rendering them without the
 * asterisk tells the operator they are optional at the one moment they are
 * mandatory.
 *
 * The wizard had already learned this and fixed it for the Google sources
 * alone — its `sourceFieldRequiredNow` says "a marker cannot disagree with
 * the gate it claims to explain". The rule never travelled: the Connections
 * add-form asked the descriptor directly, and neither door applied it to
 * Microsoft or Dropbox, whose pairs are optional for exactly the same reason.
 * One rule, one place, every door and every provider.
 *
 * `sideStepped` is ADR-0033's either-flow: a pasted service-account key makes
 * the whole Google trio unnecessary, so nothing in it is required.
 */
export function credentialFieldRequired(
  field: CredentialField,
  where: {
    /** Whether this deployment carries its own client for the provider. */
    readonly deploymentClient: boolean;
    /** One half of the pair typed — a pair being typed must be completed. */
    readonly halfPairTyped?: boolean;
    /** A Google service-account key was pasted; the OAuth trio is moot. */
    readonly sideStepped?: boolean;
    /**
     * Saved FOR A PERSON, who types the secret themselves on their grant
     * link's page (workplan 0174 §8.2, D2). A secret field is then never
     * required: the one saving it never holds it. Every other field keeps
     * its own answer, because the person cannot type the server or the
     * account. Never set otherwise: the create door sets it only with its
     * `forPerson`, for a password kind (`isPasswordKind`).
     */
    readonly forPerson?: boolean;
  },
): boolean {
  if (where.forPerson === true && field.secret === true) return false;
  // A PAIR SAYS SO ITSELF, from both halves (2026-09-07). This read
  // `field.key === 'clientSecret'` because only the id declared the pair —
  // and that name-based catch was wrong for the two doors whose client pair
  // is ALWAYS the customer's own: Box and the O365 app registration have no
  // deployment application to fall back on, and both declare their secret
  // `required: true` for exactly that reason. A caller asking this with
  // `deploymentClient: true` (a deployment carrying SOME client) would have
  // been told a Box secret was optional. Now the descriptor answers: only a
  // half that names its partner folds.
  const pairOrToken = field.pairedWith !== undefined || field.consent !== undefined;
  if (!pairOrToken) return field.required === true;
  if (where.sideStepped) return false;
  // A CONSENT-MINTED TOKEN IS NEVER THE DEPLOYMENT'S TO CARRY: a client is
  // an application, and this is whose data it may read. So the fold that
  // hides the pair never hides the need for a token — the button fills it.
  // Google's descriptor leaves it `required: false` only because the
  // either-flow exists at all (`microsoftAccountFields`'s first difference
  // says so); WHETHER THAT FLOW WAS TAKEN is `sideStepped`, answered above.
  if (field.consent !== undefined) return true;
  return !where.deploymentClient || where.halfPairTyped === true;
}
