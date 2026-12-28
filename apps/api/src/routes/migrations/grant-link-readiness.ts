// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Whether a link could possibly succeed — decided BEFORE one is minted.
 *
 * Workplan 0108 T3, and it is the same principle as 0089 T6's raw-IP refusal:
 * **refused HERE, not at Google's screen.** A grant link is handed to a person
 * who has no account, no session, and no way to fix anything. Every condition
 * that would kill the flow in their browser is a condition the owner could have
 * fixed in thirty seconds, and only the owner can — so the refusal has to land
 * on the owner, at the moment they press the button, naming what to configure.
 *
 * The alternative is what the manual does today: a link goes out, somebody
 * clears an hour to do their part, and the page they open fails at a Google
 * screen with an error about a client id they have never heard of. That is a
 * support ticket, a lost afternoon and an apology, in exchange for skipping one
 * check.
 *
 * ## Why this file takes booleans and not values
 *
 * `hasClientSecret`, not `clientSecret`. The decision needs to know whether the
 * owner configured one; it never needs the value. Passing the value would put a
 * decrypted client secret inside a function whose whole output is a sentence
 * shown to a person and written to a log — one interpolation away from ADR-0037's
 * hardest rule. Taking a boolean makes that mistake unavailable rather than
 * merely unmade.
 *
 * ## One decision for issue and use (reopened 2026-09-23, 0108 T6–T8a)
 *
 * The owner: *"Grant links: Yes, fix both."* The link never inherited the
 * deployment's Google client (ADR-0041), and it did not know the Google
 * ACCOUNT kind the wizard now makes. Both are answered here once, by
 * `grantLinkAsk`, and read by the owner's route when a link is issued and by
 * the grant route when it is used. Two readings of whose client and which
 * scope would be two answers that can disagree, and the one that loses is a
 * stranger at a Google error page.
 *
 * It also decides that a link is never issued for a migration with no
 * destination: the page says where the data goes before the button (T8a),
 * and a page with nothing to say there is the consent-phishing page with one
 * line missing. Nor for one that names no source account (T8 (b)): the grant is
 * bound to that account, so with none named no sign-in could ever be accepted.
 */

import {
  GRANTED_TARGET_FACES,
  MICROSOFT_CONSENT_DOMAINS,
  microsoftScopesFor,
  providerAccountDomains,
  signsInToMailApart,
  type Bilingual,
  type DiscoveryDomain,
  type WizardTargetType,
} from '@openmig/shared';
import {
  grantProviderOfKind,
  isPasswordKind,
  type GrantProviderId,
  type PasswordKind,
} from '../grant-providers.ts';
import {
  GOOGLE_SOURCE_SCOPES,
  heldToReadingByGoogle,
  type GoogleConsentSourceType,
} from './google-consent.ts';
import { googleAccountConsent, isRefusal } from './google-account-consent.ts';
import { SIGNED_IN_ACCOUNT_SCOPES } from './signed-in-account.ts';
import { DROPBOX_CONSENT_SCOPES } from './dropbox-consent.ts';

/**
 * `connection.kind` → the consent vocabulary, for the four Google sources.
 *
 * The inverse of `sourceKindFor`, and the reason it is a table rather than a
 * `.replace('_', '-')`: the two vocabularies agree by coincidence today (one
 * underscores where the other hyphenates, because `connection.kind` predates
 * the wizard's words) and a derivation would silently accept a fifth kind that
 * happens to transliterate. Membership of this table, or being the account
 * kind below, is what "a grant link can be issued for it" means
 * (`isGrantableSourceKind`).
 */
export const GOOGLE_CONSENT_KIND_TO_SOURCE: Readonly<Record<string, GoogleConsentSourceType>> = {
  gmail: 'gmail',
  google_calendar: 'google-calendar',
  google_contacts: 'google-contacts',
  google_drive: 'google-drive',
};

/**
 * The Google ACCOUNT kind (workplan 0106 T3b), grantable since 2026-09-23
 * (0108 T7). Not in the table above, because it has no ONE consent source:
 * its link asks for the data types the migration copies, through the same
 * `googleAccountConsent` the owner's own account consent uses.
 */
export const GOOGLE_ACCOUNT_KIND = 'google';

/**
 * Whether a grant link can be issued for this `connection.kind` at all: a kind
 * one of the grant providers covers (`grant-providers.ts`, workplan 0171
 * §3.2). Google's four single-purpose kinds and its account, and since
 * alpha.20 the Microsoft account. Own entries only: `toString` is on every
 * object and is not a source.
 */
export function isGrantableSourceKind(kind: string | null | undefined): boolean {
  return grantProviderOfKind(kind) !== null;
}

/**
 * The one data type each single-purpose kind IS, in the discovery vocabulary
 * the account ask and the scheduler use. Keyed by the consent type, so a
 * fifth one does not compile until it says which type it reads.
 */
const SINGLE_PURPOSE_DOMAIN: Readonly<Record<GoogleConsentSourceType, DiscoveryDomain>> = {
  gmail: 'email',
  'google-calendar': 'calendar',
  'google-contacts': 'contact',
  'google-drive': 'file',
};

/** What the API knows about a mapping before it decides to issue. */
export interface GrantLinkReadiness {
  /** `connection.kind` of the mapping's SOURCE, or null when it has none. */
  readonly sourceKind: string | null;
  /**
   * The data types the migration copies: its included `scope_selection`
   * rows, the scheduler's own reading (`enabledDomains`). What an ACCOUNT
   * link asks for. A single-purpose kind is its one type and ignores this.
   */
  readonly includedDomains: ReadonlyArray<string>;
  /**
   * Whether the migration names the Google account it reads, as an address
   * (T8 (b)). The grant is bound to it: any other account that signs in is
   * refused, so a link for a migration that names none could never be used.
   */
  readonly hasNamedAccount: boolean;
  /** Whether the migration has a destination. The page names it (T8a). */
  readonly hasTarget: boolean;
  /** Whether the stored source credentials carry a non-empty client id. */
  readonly hasClientId: boolean;
  /** Whether they carry a non-empty client secret. */
  readonly hasClientSecret: boolean;
  /** Whether this deployment carries a whole Google client (ADR-0041). */
  readonly hasDeploymentClient: boolean;
  /**
   * Whether it carries a whole Microsoft application (workplan 0171 §3.3).
   * Read for a Microsoft source only; absent is no.
   */
  readonly hasDeploymentMicrosoftClient?: boolean;
  /**
   * Whether it carries a whole Dropbox app (workplan 0174 §6). Read for a
   * Dropbox source only; absent is no.
   */
  readonly hasDeploymentDropboxClient?: boolean;
  /**
   * `GOOGLE_ACCOUNT_SCOPE_CLASS` as configured: a setting, not a secret. A
   * string rather than the environment, so nothing else in the environment
   * can reach a sentence through it.
   */
  readonly scopeClass: string | undefined;
  /** Whether this deployment knows the browser-facing address (`WEB_URL`). */
  readonly hasWebUrl: boolean;
}

/** The refusals `grantLinkAsk` can give — every one but the deployment's address. */
export type GrantLinkAskRefusalCode =
  | 'no_source_connection'
  | 'source_not_grantable'
  | 'no_named_account'
  | 'no_target'
  | 'nothing_to_ask'
  | 'client_not_configured'
  | 'restricted_scope';

export interface GrantLinkRefusal {
  /** A stable machine code, for a UI that wants to route to the right screen. */
  readonly code: GrantLinkAskRefusalCode | 'web_url_unset';
  /**
   * One sentence for the owner, naming what to do about it. Never a value,
   * only a field, and never a setting of the deployment: where the remedy is
   * ours, it says so and asks them to contact us (the owner, 2026-10-14).
   */
  readonly reason: string;
  /**
   * The deployment's side of it, for the server log only: the setting by
   * name, which only whoever runs the deployment can change. Absent where the
   * owner's sentence already says everything.
   */
  readonly operatorDetail?: string;
}

/** What a link asks its provider for, and whose application asks. */
export interface GrantLinkAsk {
  /** Whose sign-in the link asks for (workplan 0171 §3.2). */
  readonly provider: GrantProviderId;
  /** Whose Google application the consent runs against — never its values. */
  readonly client: 'connection' | 'deployment';
  /**
   * The scope string Google will record, space-joined: the data types' scopes,
   * then the two that say who signed in (`SIGNED_IN_ACCOUNT_SCOPES`, T8 (b)).
   */
  readonly scope: string;
  /** The data types it covers, in the scope table's order. */
  readonly domains: ReadonlyArray<DiscoveryDomain>;
  /**
   * Whether every data scope this link ASKS for is one Google holds to reading
   * (workplan 0144 T3 (c); `GOOGLE_SCOPES_READ_ONLY_AT_GOOGLE`). The page says
   * "read-only" only then. Otherwise it says that Ownpace only reads and that
   * Google describes the permission more broadly, because Google's screen, one
   * click later, will.
   *
   * A claim about the ASK, not about the grant Google will record: the consent
   * asks with `include_granted_scopes` (`consentUrl`), so Google also hands
   * back every permission this account already gave the same application,
   * which may allow changes. Only the ending can see that, and it says so
   * (`recordedPermission`).
   */
  readonly readOnlyAtProvider: boolean;
}

export type GrantLinkDecision =
  | { readonly ok: true; readonly ask: GrantLinkAsk }
  | {
      readonly ok: false;
      readonly refusal: GrantLinkRefusal & { readonly code: GrantLinkAskRefusalCode };
    };

/**
 * The one refusal BOTH purposes share, as a value rather than as two copies.
 *
 * A link is nothing but a URL, so neither kind can be minted by a deployment
 * that cannot say where its own web app lives. Stated once because it is a
 * remedy sentence, and two copies of a remedy are two places for it to go stale
 * — the same reason ADR-0024 keeps server prose in one place per refusal.
 */
const WEB_URL_UNSET: GrantLinkRefusal = {
  code: 'web_url_unset',
  reason: 'Links cannot be made just now. This is on our side, not yours: please contact us.',
  operatorDetail:
    'This deployment has no WEB_URL set, so it cannot say which address the link should ' +
    'point at. A link built without it would send somebody to a machine that is not ' +
    'yours. Set WEB_URL and restart the API.',
};

/**
 * What a grant link for this mapping would ask, and through whose Google
 * application — or why it cannot be issued. In the order the owner can act on
 * them: the migration's own gaps first, then its client.
 *
 * **Whose client** (T6, the rule ADR-0041 states for every other Google door):
 * the connection's own WHOLE pair wins; with none stored, the deployment's; half
 * a pair is refused, never completed with the deployment's other half. The
 * run path resolves the same way (`withDeploymentGoogleClient`), so the
 * refresh token a link brings back belongs to the application that will use it.
 *
 * **Mail and files through the deployment's client only where the restricted
 * class is declared.** Its consent screen says Ownpace, and Google verifies it
 * before it may ask for Gmail or Drive (0108, *Reopened 2026-09-23*). Asked of
 * `providerAccountDomains`, the one reading of that setting, so this cannot
 * disagree with what an account consent may ask for.
 *
 * **What is asked** (T7): a single-purpose kind is its one data type. The
 * account kind asks for the data types the migration copies, through
 * `googleAccountConsent` — the owner's own account consent, so the same
 * migration cannot be asked for differently by its owner and by its link.
 */
export function grantLinkAsk(r: Omit<GrantLinkReadiness, 'hasWebUrl'>): GrantLinkDecision {
  // Each sentence is the owner's (the owner, 2026-10-14): written for a
  // tester, with the deployment's side, where there is one, kept for the log.
  const refuse = (code: GrantLinkAskRefusalCode, reason: string, operatorDetail?: string): GrantLinkDecision => ({
    ok: false,
    refusal: { code, reason, ...(operatorDetail === undefined ? {} : { operatorDetail }) },
  });
  if (!r.sourceKind) {
    return refuse(
      'no_source_connection',
      'This migration has no account to copy from yet, so there is nothing for anyone to ' +
        'give access to. Add that account first.',
    );
  }
  const provider = grantProviderOfKind(r.sourceKind);
  if (provider === null) {
    // The kind stays in the log: `imap` is our word for the row, not the
    // owner's. Renamed from `source_not_google` when Microsoft joined (0171).
    return refuse(
      'source_not_grantable',
      'A link asks somebody to sign in with Google, Microsoft or Dropbox, and this migration ' +
        'copies from none of them. Only a Google account, Gmail, Google Calendar, Google ' +
        'Contacts, Google Drive, a Microsoft 365 account and Dropbox can be connected through a ' +
        'link; any other account is still connected by hand, on the Accounts page.',
      `source kind '${r.sourceKind}'`,
    );
  }
  const name = provider.id === 'microsoft' ? 'Microsoft' : provider.id === 'dropbox' ? 'Dropbox' : 'Google';
  if (!r.hasNamedAccount) {
    // The owner's decision of 2026-09-23 (T8 (b)): *"bind to the account the
    // page already named (so filled in by the requester/facilitator)"*. With
    // nothing named there is nothing to bind to, and every sign-in would be
    // refused at the end of the consent rather than here.
    return refuse(
      'no_named_account',
      `A grant is only accepted from the ${name} account this migration reads, and it ` +
        'names none, so nobody could use the link. Create the migration again with that ' +
        "account's address.",
    );
  }
  if (!r.hasTarget) {
    return refuse(
      'no_target',
      'This migration has no destination yet. The person you send the link to is shown ' +
        'where their data will go before they agree, so set the destination first.',
    );
  }
  if (provider.id === 'microsoft') return microsoftLinkAsk(r, refuse);
  if (provider.id === 'dropbox') return dropboxLinkAsk(r, refuse);

  const scopeEnv = { GOOGLE_ACCOUNT_SCOPE_CLASS: r.scopeClass };
  let scope: string;
  let domains: ReadonlyArray<DiscoveryDomain>;
  const single = Object.hasOwn(GOOGLE_CONSENT_KIND_TO_SOURCE, r.sourceKind)
    ? GOOGLE_CONSENT_KIND_TO_SOURCE[r.sourceKind]
    : undefined;
  if (single) {
    scope = GOOGLE_SOURCE_SCOPES[single];
    domains = [SINGLE_PURPOSE_DOMAIN[single]];
  } else {
    const consent = googleAccountConsent(r.includedDomains, scopeEnv);
    if (isRefusal(consent)) {
      // `no_domains_ticked` is the one refusal that means "nothing to ask";
      // every other is the account kind declining a face on this deployment,
      // said in that function's own words (its caller's rule: verbatim).
      return consent.error === 'no_domains_ticked'
        ? refuse(
            'nothing_to_ask',
            'This migration copies no data types at the moment, so a link would have ' +
              'nothing to ask for. Include at least one, then make the link.',
          )
        : refuse(
            'restricted_scope',
            "A link for a Google account cannot ask for mail or files through Ownpace's own " +
              'Google app yet. Connect Gmail or Google Drive as an account of its own, with ' +
              'your own Google app, or contact us.',
            consent.reason,
          );
    }
    scope = consent.scope;
    domains = consent.domains;
  }

  if (r.hasClientId !== r.hasClientSecret) {
    // Names the FIELD, never a value, and says where it is set. An owner who
    // reads "clientSecret is missing" and cannot find the box has been told
    // nothing.
    const missing = r.hasClientId ? 'has no Client secret saved' : 'has no Client ID saved';
    return refuse(
      'client_not_configured',
      `This account uses your own Google app, and it ${missing}. Add it to the account on ` +
        'the Accounts page, then make the link. Otherwise the person you send it to lands ' +
        'on a Google error page about an app they have never heard of.',
    );
  }
  const client = r.hasClientId ? 'connection' : r.hasDeploymentClient ? 'deployment' : null;
  if (client === null) {
    return refuse(
      'client_not_configured',
      "A link needs a Google app to sign in through. Ownpace's own is not set up yet, which " +
        'is on our side, and this account has no Client ID and Client secret of your own ' +
        'saved. Add your own Google app to the account on the Accounts page, or contact us.',
      'The consent needs a Google application, and there is none: this source has neither ' +
        'a client id nor a client secret stored, and this deployment has no Google client ' +
        'of its own. Add the pair on the source connection, or set GOOGLE_OAUTH_CLIENT_ID ' +
        'and GOOGLE_OAUTH_CLIENT_SECRET on the deployment.',
    );
  }
  if (client === 'deployment') {
    const served = providerAccountDomains(GOOGLE_ACCOUNT_KIND, scopeEnv);
    if (domains.some((d) => !served.includes(d))) {
      return refuse(
        'restricted_scope',
        "A link cannot ask for mail or files through Ownpace's own Google app yet. Add your " +
          'own Google app to the account on the Accounts page, or contact us.',
        'Mail and files need scopes Google classes as restricted, and this deployment’s ' +
          'own Google application has not declared them (GOOGLE_ACCOUNT_SCOPE_CLASS). Add ' +
          'your own Google client on the source connection, or ask whoever runs this ' +
          'deployment to declare the class once their application carries those scopes.',
      );
    }
  }
  // Read-only at Google, from the data scopes this link asks for: they are
  // what Google describes on its screen. Decided on the data scope alone,
  // because who signed in is not data and every link asks it (0144 T3 (c)).
  const readOnlyAtProvider = heldToReadingByGoogle(scope);
  // Who signed in, asked beside the data: the ending compares it with the
  // account the page named, and refuses anything else (T8 (b)).
  return {
    ok: true,
    ask: {
      provider: 'google',
      client,
      scope: [scope, ...SIGNED_IN_ACCOUNT_SCOPES].join(' '),
      domains,
      readOnlyAtProvider,
    },
  };
}

/**
 * A Microsoft account's link (workplan 0171 §3.3), past the checks every
 * provider shares. It asks for the data types the migration copies that have
 * a Graph scope, through the connection's own whole pair or else the
 * deployment's application, with the identity scopes every Microsoft consent
 * carries since alpha.20 (`microsoftScopesFor`, D7). Every Graph scope asked
 * is a `.Read` one, so it is read-only at Microsoft by Microsoft's own words.
 */
function microsoftLinkAsk(
  r: Omit<GrantLinkReadiness, 'hasWebUrl'>,
  refuse: (code: GrantLinkAskRefusalCode, reason: string, operatorDetail?: string) => GrantLinkDecision,
): GrantLinkDecision {
  const domains = MICROSOFT_CONSENT_DOMAINS.filter((d) => r.includedDomains.includes(d));
  if (domains.length === 0) {
    return refuse(
      'nothing_to_ask',
      'This migration copies no data types at the moment, so a link would have ' +
        'nothing to ask for. Include at least one, then make the link.',
    );
  }
  if (r.hasClientId !== r.hasClientSecret) {
    const missing = r.hasClientId ? 'has no Client secret saved' : 'has no Client ID saved';
    return refuse(
      'client_not_configured',
      `This account uses your own Microsoft app, and it ${missing}. Add it to the account on ` +
        'the Accounts page, then make the link. Otherwise the person you send it to lands ' +
        'on a Microsoft error page about an app they have never heard of.',
    );
  }
  const client = r.hasClientId ? 'connection' : r.hasDeploymentMicrosoftClient === true ? 'deployment' : null;
  if (client === null) {
    return refuse(
      'client_not_configured',
      "A link needs a Microsoft app to sign in through. Ownpace's own is not set up yet, " +
        'which is on our side, and this account has no Client ID and Client secret of your ' +
        'own saved. Add your own Microsoft app to the account on the Accounts page, or contact us.',
      'The consent needs an Entra application, and there is none: this source has neither a ' +
        'client id nor a client secret stored, and this deployment has no Microsoft client of ' +
        'its own. Add the pair on the source connection, or set MICROSOFT_OAUTH_CLIENT_ID and ' +
        'MICROSOFT_OAUTH_CLIENT_SECRET on the deployment.',
    );
  }
  return {
    ok: true,
    ask: {
      provider: 'microsoft',
      client,
      scope: microsoftScopesFor(domains).join(' '),
      domains,
      readOnlyAtProvider: true,
    },
  };
}

/**
 * A Dropbox link (workplan 0174 §6), past the checks every provider shares.
 * Dropbox carries files and nothing else, so it asks for files when the
 * migration copies them, through the connection's own whole pair or else the
 * deployment's app (half a pair refused, as Google's and Microsoft's). What it
 * asks is the owner's own Connect with Dropbox scopes: the two that read and
 * `account_info.read`, which the ending's `get_current_account` needs. Every
 * one of them reads, and the exchange refuses a grant that carries more, so
 * it is read-only at Dropbox in Dropbox's own words.
 */
function dropboxLinkAsk(
  r: Omit<GrantLinkReadiness, 'hasWebUrl'>,
  refuse: (code: GrantLinkAskRefusalCode, reason: string, operatorDetail?: string) => GrantLinkDecision,
): GrantLinkDecision {
  if (!r.includedDomains.includes('file')) {
    return refuse(
      'nothing_to_ask',
      'This migration copies no data types at the moment, so a link would have ' +
        'nothing to ask for. Include at least one, then make the link.',
    );
  }
  if (r.hasClientId !== r.hasClientSecret) {
    const missing = r.hasClientId ? 'has no App secret saved' : 'has no App key saved';
    return refuse(
      'client_not_configured',
      `This account uses your own Dropbox app, and it ${missing}. Add it to the account on ` +
        'the Accounts page, then make the link. Otherwise the person you send it to lands ' +
        'on a Dropbox error page about an app they have never heard of.',
    );
  }
  const client = r.hasClientId ? 'connection' : r.hasDeploymentDropboxClient === true ? 'deployment' : null;
  if (client === null) {
    return refuse(
      'client_not_configured',
      "A link needs a Dropbox app to sign in through. Ownpace's own is not set up yet, " +
        'which is on our side, and this account has no App key and App secret of your own ' +
        'saved. Add your own Dropbox app to the account on the Accounts page, or contact us.',
      'The consent needs a Dropbox app, and there is none: this source has neither an App ' +
        'key nor an App secret stored, and this deployment has no Dropbox app of its own. ' +
        'Add the pair on the source connection, or set DROPBOX_OAUTH_CLIENT_ID and ' +
        'DROPBOX_OAUTH_CLIENT_SECRET on the deployment.',
    );
  }
  return {
    ok: true,
    ask: {
      provider: 'dropbox',
      client,
      scope: DROPBOX_CONSENT_SCOPES.join(' '),
      domains: ['file'],
      readOnlyAtProvider: true,
    },
  };
}

/**
 * Every way a grant link is dead on arrival, in the order the owner can act
 * on them. Returns null when the link would work.
 *
 * `web_url_unset` is last because it is the deployment's problem rather than
 * this mapping's, and an owner who fixes it once never sees it again — but it
 * is checked at all because a link is nothing BUT a URL. Issuing one against a
 * deployment that cannot say where its own web app lives would hand somebody
 * `http://localhost:3123/grant/…`, which is 0095 T3's lesson word for word: it
 * goes out looking exactly like a successful one.
 */
export function grantLinkRefusal(r: GrantLinkReadiness): GrantLinkRefusal | null {
  const decided = grantLinkAsk(r);
  if (!decided.ok) return decided.refusal;
  if (!r.hasWebUrl) return WEB_URL_UNSET;
  return null;
}

/**
 * The same question for a PROGRESS link, and the answer is much shorter
 * (workplan 0122 T2).
 *
 * Every check of `grantLinkRefusal` but the last exists because a grant link
 * has to be able to run a **Google consent** and say where it leads: a source
 * connection, a Google kind, a destination to name, something to ask for, and
 * a client to ask with. A progress link runs no consent. It renders counts and
 * states, and a Microsoft mapping, an Apple mapping, an IMAP mapping and an
 * archive import all have those — including a mapping that has never run, whose
 * honest answer is "nothing has happened yet" and is exactly what somebody
 * waiting wants to be told.
 *
 * So this is the first surface in the product that can hand a link to somebody
 * being migrated off a NON-Google source. Worth saying plainly: the credential
 * for those still reaches the owner by hand (0114 and 0115 are where that
 * changes). The insight does not have to wait for it.
 *
 * What survives is `web_url_unset`, because a link is nothing but a URL. 0095
 * T3's lesson word for word: one built without a base address goes out looking
 * exactly like a working one.
 */
export function viewLinkRefusal(r: { readonly hasWebUrl: boolean }): GrantLinkRefusal | null {
  if (!r.hasWebUrl) return WEB_URL_UNSET;
  return null;
}

/**
 * The same question from the other side: may this migration RUN yet?
 * (Workplan 0108 T4's named open edge.)
 *
 * A mapping whose migrator has not granted anything has a source it cannot
 * open. Starting it would enqueue a pass that fails at the first request, with
 * an authentication error in a run report — blamed on the provider, days after
 * the owner forgot they were waiting on somebody.
 *
 * ## Why this is DERIVED and not a new `status` value
 *
 * The plan left the question open: *"if it turns out to need a status value of
 * its own, that is a finding for the build."* It does not, and the finding is
 * that adding one would be the more expensive wrong answer.
 * `mailbox_mapping.status` has five values and they are load-bearing in six
 * places — a database CHECK, `MAPPING_LIFECYCLES` in the shared contract that
 * both editions serve, `STATE_TABLE.lifecycle` in the web app, the audit
 * module's `MappingStatus`, `isAfterCutover` (where the deletion detector may
 * not go), and ADR-0014's billing states, where a new value needs a rule about
 * whether it holds a capacity slot. Adding the fifth (`continuous`, workplan
 * 0117 T1) cost exactly that, which is the price this paragraph predicted. And
 * a stored state can go stale: it would have to be set when a link is issued
 * and cleared when a grant lands, so any path that stored a credential without
 * clearing it would leave a mapping permanently unable to start.
 *
 * Waiting-for-a-grant is not a state somebody puts a mapping into. It is the
 * observation *"the credentials this source needs are not here yet"*, and that
 * is true or false from the rows themselves, at the moment it is asked.
 *
 * A service-account key is a legitimate alternative to a granted refresh token
 * (both appear in the Google credential fields), so it satisfies this too:
 * what is refused is having NO way in, never a particular way in.
 */
export function awaitingGrantRefusal(r: {
  readonly sourceKind: string | null;
  readonly hasRefreshToken: boolean;
  readonly hasServiceAccountKey: boolean;
  /**
   * The keys the source's merged credentials carry a value under (names,
   * never values; workplan 0174 §4.2). Absent: not read, and a password
   * source is not judged, as before 0174.
   */
  readonly sourceCredentialKeys?: ReadonlyArray<string>;
  /** The destination, judged per role since 0174 §4.2. Absent: not judged. */
  readonly target?: TargetGrantReadiness;
}): Bilingual | null {
  return sourceAwaitingRefusal(r) ?? (r.target ? targetAwaitingRefusal(r.target) : null);
}

/** The source's half of `awaitingGrantRefusal`. In both languages: Start shows the reader's own. */
function sourceAwaitingRefusal(r: Parameters<typeof awaitingGrantRefusal>[0]): Bilingual | null {
  const provider = grantProviderOfKind(r.sourceKind);
  if (provider === null) {
    if (r.sourceCredentialKeys === undefined || !isPasswordKind('source', r.sourceKind)) return null;
    if (SOURCE_PASSWORD_KEYS.some((k) => r.sourceCredentialKeys!.includes(k))) return null;
    return {
      en:
        'This migration cannot start yet: nobody has given the password of the account it copies ' +
        'from. Create a grant link and send it to the person being migrated — they type it ' +
        'themselves, and it never reaches you. (If the account is yours, add the password to it on ' +
        'the Accounts page.)',
      nl:
        'Deze migratie kan nog niet starten: niemand heeft het wachtwoord gegeven van het account ' +
        'waaruit wordt gekopieerd. Maak een toegangslink en stuur die naar de persoon van wie het ' +
        'account is: die typt het wachtwoord zelf, en u krijgt het niet te zien. (Is het account ' +
        'van u, vul het wachtwoord dan in op de pagina Accounts.)',
    };
  }
  if (r.hasRefreshToken || r.hasServiceAccountKey) return null;
  if (provider.id === 'dropbox') {
    return {
      en:
        'This migration cannot start yet: nobody has connected its Dropbox. Create a grant ' +
        'link and send it to the person being migrated — they sign in themselves, and their ' +
        'password never reaches you or us.',
      nl: `Deze migratie kan nog niet starten: de Dropbox is nog niet verbonden. ${SEND_THEM_A_LINK_NL}`,
    };
  }
  if (provider.id === 'microsoft') {
    return {
      en:
        'This migration cannot start yet: nobody has connected its Microsoft account. Create a ' +
        'grant link and send it to the person being migrated — they sign in themselves, and ' +
        'their password never reaches you or us.',
      nl: `Deze migratie kan nog niet starten: het Microsoft-account is nog niet verbonden. ${SEND_THEM_A_LINK_NL}`,
    };
  }
  return {
    en:
      'This migration cannot start yet: nobody has connected its Google account. Create a ' +
      'grant link and send it to the person being migrated — they sign in themselves, and ' +
      'their password never reaches you or us. (You can also paste a refresh token on the ' +
      'source connection if the account is one you administer.)',
    nl:
      `Deze migratie kan nog niet starten: het Google-account is nog niet verbonden. ${SEND_THEM_A_LINK_NL} ` +
      '(Beheert u dit account zelf, dan kunt u op de pagina Accounts ook een refresh-token bij het ' +
      'account plakken.)',
  };
}

/** What to do about a source somebody signs in to, in the Dutch of the three sentences above. */
const SEND_THEM_A_LINK_NL =
  'Maak een toegangslink en stuur die naar de persoon van wie het account is: die meldt zich zelf ' +
  'aan, en het wachtwoord komt nooit bij u of bij ons.';

/** The destination's half of `awaitingGrantRefusal`. */
function targetAwaitingRefusal(t: TargetGrantReadiness): Bilingual | null {
  const missing = targetMissing(t);
  if (missing === null) return null;
  if (missing.password) {
    return {
      en:
        'This migration cannot start yet: its new account has no password. Create a grant link ' +
        'and send it to the person whose account it is — they type it themselves, and it never ' +
        'reaches you. (If the account is yours, add the password to it on the Accounts page.)',
      nl:
        'Deze migratie kan nog niet starten: het nieuwe account heeft nog geen wachtwoord. Maak een ' +
        'toegangslink en stuur die naar de persoon van wie het account is: die typt het wachtwoord ' +
        'zelf, en u krijgt het niet te zien. (Is het account van u, vul het wachtwoord dan in op ' +
        'de pagina Accounts.)',
    };
  }
  if (missing.grants.length > 0) {
    const names = missing.grants.map((g) => g.grant);
    return {
      en:
        `This migration cannot start yet: ${names.join(' and ')} is not connected to its new account. Connect ` +
        'it on the Accounts page, or send a grant link to the person whose account it is.',
      nl:
        `Deze migratie kan nog niet starten: ${names.join(' en ')} is nog niet verbonden met het nieuwe account. ` +
        'Verbind het op de pagina Accounts, of stuur een toegangslink naar de persoon van wie het account is.',
    };
  }
  return null;
}

// ========================= Readiness per role (workplan 0174 §4.2, T1) =========================

/**
 * The keys that give a password SOURCE a way in: its password, or an app
 * password where the kind calls it that. One is enough.
 */
const SOURCE_PASSWORD_KEYS: ReadonlyArray<string> = ['password', 'appPassword'];

/** What the readiness check knows about a migration's destination. Names of keys, never values. */
export interface TargetGrantReadiness {
  /** `connection.kind` of the destination, or null when it has none. */
  readonly targetKind: string | null;
  /** The data types the migration copies, as `GrantLinkReadiness.includedDomains`. */
  readonly includedDomains: ReadonlyArray<string>;
  /** The keys the destination's stored credentials carry a non-empty value under. */
  readonly targetCredentialKeys: ReadonlyArray<string>;
}

/**
 * The secret keys a destination needs for the faces a migration writes: its
 * password, and for a kind whose mail signs in apart (Infomaniak) the
 * mailbox's own password when mail is copied, the sync password only when
 * something else is.
 */
export function targetPasswordKeysNeeded(kind: string, domains: ReadonlyArray<string>): ReadonlyArray<string> {
  if (!signsInToMailApart(kind)) return ['password'];
  const keys: string[] = [];
  const others = domains.filter((d) => d !== 'email');
  if (others.length > 0 || domains.length === 0) keys.push('password');
  if (domains.includes('email')) keys.push('mailPassword');
  return keys;
}

/** What a destination lacks for this migration, or null when it has a way in for every face it writes. */
function targetMissing(t: TargetGrantReadiness): {
  readonly password: boolean;
  readonly grants: ReadonlyArray<{ readonly grant: string; readonly credentialKey: string }>;
} | null {
  if (!t.targetKind) return null;
  const has = (k: string) => t.targetCredentialKeys.includes(k);
  const password = !targetPasswordKeysNeeded(t.targetKind, t.includedDomains).every(has);
  const granted = Object.hasOwn(GRANTED_TARGET_FACES, t.targetKind)
    ? GRANTED_TARGET_FACES[t.targetKind as WizardTargetType]
    : undefined;
  const grants =
    granted && granted.faces.some((f) => t.includedDomains.includes(f)) && !has(granted.credentialKey)
      ? [{ grant: granted.grant, credentialKey: granted.credentialKey }]
      : [];
  return password || grants.length > 0 ? { password, grants } : null;
}

/** One thing a link asks of a destination (0174 §4.2). */
export type TargetAsk =
  | { readonly way: 'password'; readonly kind: PasswordKind }
  | { readonly way: 'sign-in'; readonly provider: GrantProviderId };

export type TargetGrantRefusalCode = 'no_target' | 'target_not_grantable';

export type TargetGrantDecision =
  /** `asks` is empty when the destination already has a way in: nothing to ask of it. */
  | { readonly ok: true; readonly asks: ReadonlyArray<TargetAsk> }
  | { readonly ok: false; readonly refusal: { readonly code: TargetGrantRefusalCode; readonly reason: string } };

/**
 * What a link would ask of this migration's destination (0174 §4.2), or why
 * it cannot:
 *  - no destination: `no_target`, as today;
 *  - a way in for every face it writes: nothing to ask;
 *  - a password kind with no password: the person's password;
 *  - a face only a grant opens (Cirrux Drive, when files are copied), with
 *    no grant: that provider's sign-in, beside the password when that is
 *    missing too, once the provider has a target entry (T5);
 *  - anything missing a link cannot ask for: `target_not_grantable`, with the
 *    owner's sentence.
 */
export function targetGrantAsk(t: TargetGrantReadiness): TargetGrantDecision {
  if (!t.targetKind) {
    return {
      ok: false,
      refusal: {
        code: 'no_target',
        reason:
          'This migration has no destination yet. The person you send the link to is shown ' +
          'where their data will go before they agree, so set the destination first.',
      },
    };
  }
  const missing = targetMissing(t);
  if (missing === null) return { ok: true, asks: [] };
  const notGrantable: TargetGrantDecision = {
    ok: false,
    refusal: {
      code: 'target_not_grantable',
      reason: 'This destination is not one a link can connect. Connect it yourself on the Accounts page.',
    },
  };
  const asks: TargetAsk[] = [];
  if (missing.password) {
    if (!isPasswordKind('target', t.targetKind)) return notGrantable;
    asks.push({ way: 'password', kind: t.targetKind });
  }
  if (missing.grants.length > 0) {
    const provider = grantProviderOfKind(t.targetKind, 'target');
    if (provider === null) return notGrantable;
    asks.push({ way: 'sign-in', provider: provider.id });
  }
  return { ok: true, asks };
}

/** What a link asks of a migration's source: a sign-in (as `grantLinkAsk` decides), or a password. */
export type SourceGrantDecision =
  | { readonly ok: true; readonly way: 'sign-in'; readonly ask: GrantLinkAsk }
  | { readonly ok: true; readonly way: 'password'; readonly kind: PasswordKind }
  | {
      readonly ok: false;
      readonly refusal: GrantLinkRefusal & { readonly code: GrantLinkAskRefusalCode };
    };

/**
 * The source's decision for a PERSON's link (0174 §4.2): a sign-in kind goes
 * through `grantLinkAsk`, unchanged; a password source kind is asked for its
 * password when the migration has a destination and names the account it
 * reads. A migration's own link stays sign-in only (§13), so `grantLinkAsk`
 * itself does not learn the password kinds.
 */
export function sourceGrantAsk(
  r: Omit<GrantLinkReadiness, 'hasWebUrl'> & {
    /** Password kinds: whether the source names its account (a username), which the card shows. */
    readonly namesItsAccount: boolean;
  },
): SourceGrantDecision {
  if (r.sourceKind && grantProviderOfKind(r.sourceKind) === null && isPasswordKind('source', r.sourceKind)) {
    const refuse = (code: GrantLinkAskRefusalCode, reason: string): SourceGrantDecision => ({
      ok: false,
      refusal: { code, reason },
    });
    if (!r.namesItsAccount) {
      return refuse(
        'no_named_account',
        'This migration names no user name for the account it copies from, so the person could ' +
          'not tell which password to type. Add it to the account on the Accounts page.',
      );
    }
    if (!r.hasTarget) {
      return refuse(
        'no_target',
        'This migration has no destination yet. The person you send the link to is shown ' +
          'where their data will go before they agree, so set the destination first.',
      );
    }
    return { ok: true, way: 'password', kind: r.sourceKind };
  }
  const decided = grantLinkAsk(r);
  return decided.ok ? { ok: true, way: 'sign-in', ask: decided.ask } : decided;
}
