// Copyright 2026 The Ownpace authors (Apache-2.0)
import apiClient from './api.ts';
import { z } from 'zod';
import type { PlainFailure, ProbeOutcome, SoverinRecord, TlsVersionSeen, WhatHappenedAnswer } from '@openmig/shared';
import { DOMAIN_STATES, FAILURE_CATEGORIES, FAILURE_SIDES, MAPPING_LIFECYCLES, isGuideHandle } from '@openmig/shared';
import type {
  DiscoveryRecord,
  FailureCategory,
  FailureSide,
  MappingLifecycle,
} from '@openmig/shared';
import { DISCOVERY_DOMAINS, SCOPE_FAMILIES, WINDOWED_DOMAINS } from '@openmig/shared';
import type { DiscoveryDomain, MigrationWindowView, ProbeUnit, QualificationKey } from '@openmig/shared';
import type { Locale } from '../i18n/strings.ts';

// Schema definitions
//
// These mirror what apps/api/src/routes/tenants actually sends, verified
// against the route code — they had drifted (a status enum without 'invited',
// the value every invite creates; a settings shape the server never sends) and
// the drift went unnoticed for as long as nothing called them. The Tenants
// screen is the caller now; a parse failure here is a contract break, not noise.
export const TenantSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  settings: z.record(z.string(), z.unknown()).nullish(),
  createdAt: z.string(),
});

/** What `PUT …/contact` answers: the number as stored, or null (workplan 0108 T8a). */
const TenantContactSchema = z.object({
  contact: z.object({ phone: z.string().nullable() }),
});

/** The tenant's email-summary preference (workplan 0030 T4). */
export const TenantNotificationPrefsSchema = z.object({
  digest: z.enum(['daily', 'weekly', 'off']),
  locale: z.enum(['en', 'nl']),
});
export type TenantNotificationPrefs = z.infer<typeof TenantNotificationPrefsSchema>;

export const TenantNotificationsSchema = z.object({
  id: z.string(),
  notifications: TenantNotificationPrefsSchema,
});

/** PUT /tenants/:id answers with a different shape than GET (no createdAt). */
export const TenantUpdateSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
});

// Two roles, and no other, since managed migration 0078 (the owner, 2026-12-25).
export const MemberRoleSchema = z.enum(['owner', 'admin']);
// `declined` since managed migration 0008 (an invitation answered No). It was
// missing here, so one declined invitation made the whole member list fail to
// read: "Could not read the member list" for everybody (0156 T3).
export const MemberStatusSchema = z.enum(['active', 'invited', 'declined', 'suspended', 'removed']);

export const MemberSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  userId: z.string(),
  email: z.string(),
  role: MemberRoleSchema,
  status: MemberStatusSchema,
  /** Where the row came from: this page's invitation, or a granted access request. */
  origin: z.enum(['invited', 'requested']).optional(),
  invitedAt: z.string().nullish(),
  joinedAt: z.string().nullish(),
  /**
   * What the member says of themselves to the people they send a person's
   * link to (workplan 0176 §7, T3): their name and their own number. Absent
   * from a server before alpha.21's step B, and read as none.
   */
  displayName: z.string().nullish(),
  phone: z.string().nullish(),
});

/** What `PUT /members/me` answers: the name and number stored now. */
const SenderOfMyselfSchema = z.object({ displayName: z.string().nullable(), phone: z.string().nullable() });

/**
 * What became of an invitation's mail (workplan 0156 T3), as the API says it:
 * sent, off (this deployment sends none), failed, or limited (the
 * organisation's mails for today are spent). The page says each in words.
 */
export const InvitationMailOutcomeSchema = z.enum(['sent', 'off', 'failed', 'limited']);
export type InvitationMailOutcome = z.infer<typeof InvitationMailOutcomeSchema>;

const InvitedMemberSchema = MemberSchema.extend({ notified: InvitationMailOutcomeSchema });
const ResentInvitationSchema = z.object({ id: z.string(), notified: InvitationMailOutcomeSchema });

/** PATCH /members/:id answers with the changed fields only, not the member. */
export const MemberRoleUpdateSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  role: MemberRoleSchema,
  updatedAt: z.string(),
});

// Mapping schemas — reconciled against the ROUTES' literal responses (0033 T1).
//
// The previous single MappingSchema described a payload no route ever sent: it
// required tenantId (the list sent tenant_id), the three config objects (the
// list and the create 201 send none), and a status enum
// (draft/completed/error) three-fifths of which the DB CHECK forbids
// (`mailbox_mapping_status_check`: active|paused|cutover|done). The parse
// threw on EVERY non-empty list — masked by the empty-table fallthrough T2
// fixes — and on every successful create. One schema per response shape now,
// each mirroring what its route actually returns; the fixtures in
// mapping-service.unit.test.ts are copies of the route mappers' output and are
// the drift alarm.

/** The four states the server can actually serve; the value comes from shared
 *  so this cannot drift from `mailbox_mapping_status_check` again. */
const MappingLifecycleSchema = z.enum(
  MAPPING_LIFECYCLES as [MappingLifecycle, ...MappingLifecycle[]],
);

/**
 * The sync domains, from the one list (workplan 0113 T5).
 *
 * Written out by hand until T2 landed: widening a validator ahead of the
 * ledger would have accepted a domain the database then refuses, which is a
 * pass that dies half-copied rather than a request that is refused. The
 * migration is in, and `scripts/a-fifth-domain-the-database-would-refuse.unit.test.ts`
 * fails the build if the shared list ever outruns the CHECKs again — so
 * deriving is now the safer of the two, not just the shorter.
 */
const DomainEnum = z.enum(DISCOVERY_DOMAINS);

/** GET /migrations list items. No configs — the list route doesn't serve
 *  them; sourceType/targetType are CONNECTION KINDS (imap, o365, jmap, ...,
 *  or 'unknown' when the connection row is missing), not the wizard's
 *  imap/oauth2/graph vocabulary, so they stay strings for display. */
export const MappingListItemSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  name: z.string(),
  sourceType: z.string(),
  targetType: z.string(),
  status: MappingLifecycleSchema,
  mode: z.string(),
  pattern: z.string().nullish(),
  domains: z.array(DomainEnum),
  lastSyncAt: z.string().nullish(),
  /**
   * A test migration's own marker (workplan 0162 T1), for the *Test* badge.
   * Absent for every other, and from a server older than it.
   */
  testMarker: z.string().optional().catch(undefined),
  /**
   * The day it stopped because nobody confirmed it for a year, `YYYY-MM-DD`
   * (terms §8; workplan 0189 T21), until somebody takes it up again. Absent
   * for every other, and from a server older than it.
   */
  stoppedUnconfirmed: z.string().optional().catch(undefined),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** GET /migrations/:id. Config fields are optional because the route spreads
 *  the connection's config JSON (empty object when the row is missing) and
 *  masks password as '***'; `domainStatus` is listed EXPLICITLY because
 *  z.object strips unknown keys — leaving it out would silently drop the
 *  live per-domain numbers the hub renders (see the discovery-schema comment
 *  below for the history of exactly that failure).
 *
 *  The rows are shared's `DomainStatusReport` — the SAME shape the
 *  appliance's /status serves (both editions call
 *  `buildDomainStatusReports`), so the LiveProgress strip renders either
 *  edition's payload without an adapter fork. */
export const MappingDomainStatusSchema = z.object({
  domain: DomainEnum,
  state: z.enum(DOMAIN_STATES),
  itemsSynced: z.number(),
  itemsFailed: z.number(),
  bytesTransferred: z.number(),
  itemsRetrying: z.number(),
  itemsNeedingDecision: z.number(),
  /**
   * How many this domain left as they already were (0124 T2).
   *
   * Optional, and the optionality carries a meaning the strip depends on:
   * absent is "nobody counted", which an appliance older than this field
   * serves and which must not render as "none were left behind". `z.object`
   * strips what it does not name, so a field left out here is a field no
   * screen can ever read — see `MaskedConfigSchema`, where exactly that
   * happened to the export policy.
   */
  itemsAdopted: z.number().optional(),
  /**
   * What discovery found of this domain, and its bytes (0154 T2): the *about*
   * in *"18,234 of ~19,000"*. Optional by `itemsAdopted`'s rule: absent
   * is "discovery has no count", and the strip says the total is not known.
   */
  itemsFound: z.number().optional(),
  bytesFound: z.number().optional(),
  lastSyncedAt: z.string().optional(),
  lastError: z.string().optional(),
  /**
   * The failure's category (workplan 0110 T3). Parsed as the closed set the
   * UI has sentences for — an older or newer server sending something else
   * drops the field rather than reaching a screen with nothing to say, and
   * the verbatim `lastError` still renders either way.
   */
  lastErrorCategory: z.enum(FAILURE_CATEGORIES).optional().catch(undefined),
  /** Which side the pass named when it failed (0094 T5); same rule as above. */
  failedSide: z.enum(FAILURE_SIDES).optional().catch(undefined),
  /**
   * The reference the failure was recorded under (0129 T1): what the strip
   * shows and a report carries. Eight hex characters or dropped, by the same
   * rule as above.
   */
  lastErrorReference: z.string().regex(/^[0-9a-f]{8}$/).optional().catch(undefined),
  /**
   * The provider's text was kept from this page (ADR-0035 decision 5): the
   * person connected the account themselves. Named here because `z.object`
   * strips what it does not name, and without it the page could not say why
   * the text is missing.
   */
  lastErrorWithheld: z.literal(true).optional().catch(undefined),
  /** A folder was left out of the last pass, on either side; `lastError` names it. */
  leftOut: z.literal(true).optional().catch(undefined),
  /** PassMetrics — counts and durations only, never names or addresses. */
  lastPass: z.record(z.string(), z.number()).optional(),
  /**
   * When a pass last touched this domain (migration 0041's sibling change).
   * Optional so a payload from a server that predates it parses; the strip
   * simply shows no time, which is what it did before.
   */
  lastActiveAt: z.string().optional(),
  /**
   * Its owner stopped it (0128 T4, slice 3c): the strip then says *stopped
   * by you*, not *switched off*. Named here because `z.object` strips what it
   * does not name, and without it every stop would read as the mapping
   * file's.
   */
  stoppedByOwner: z.literal(true).optional().catch(undefined),
  /**
   * Why the domain stopped on purpose, when it did. Parsed as the closed
   * union the UI has sentences for — same rule as `lastErrorCategory`: an
   * older or newer server sending something else drops the field rather than
   * reaching a screen with nothing to say.
   */
  pausedReason: z
    .discriminatedUnion('kind', [
      z.object({
        kind: z.literal('daily-download-ceiling'),
        provider: z.string(),
        windowResetsAt: z.string().nullable(),
      }),
      z.object({
        kind: z.literal('operator-hold'),
        since: z.string(),
        message: z.string().optional(),
      }),
      // The data ceiling (0109 T6): new first copies wait for the yes.
      z.object({
        kind: z.literal('data-ceiling'),
        ceilingGb: z.number(),
        held: z.number(),
        moveUp: z.object({ name: z.string(), monthlyEur: z.number() }).nullable(),
        topUp: z.object({ bandGb: z.number(), priceEur: z.number() }).nullable(),
      }),
    ])
    .optional()
    .catch(undefined),
});

const MaskedConfigSchema = z.object({
  host: z.string().optional(),
  port: z.number().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
  useSsl: z.boolean().optional(),
  /**
   * WHAT HAPPENS TO THIS MIGRATION'S GOOGLE DOCS (workplan 0125 T3).
   *
   * Absent from this schema until the settings panel needed it, and absent is
   * not harmless: `z.object` STRIPS what it does not name. #1005 made the
   * detail route answer the mapping's own `source_config_override` merged over
   * its connection's config, precisely so a screen could show the policy in
   * force — and this parse threw that field away one line later, so the value
   * reached the browser and no component could ever have read it.
   *
   * The kind of defect that only shows up when somebody finally builds the
   * screen: the wire was right, the schema was silent, and "silent" and
   * "absent" look identical from the component's side (hard rule 9).
   */
  nativeFilePolicy: z.string().optional(),
  /**
   * A format per kind, laid over `nativeFilePolicy` (workplan 0042 T9). Kept
   * for the reason the line above is: `z.object` strips what it does not
   * name, and a panel reading the single format alone would show "Office" for
   * a migration whose decks go out as `.odp`.
   */
  nativeFilePolicies: z.record(z.string(), z.string()).optional(),
  /**
   * WHERE ITS FILES START (0153 open question 5, item 4): a folder's id on a
   * Google or Box source, a path on Dropbox, this migration's own merged over
   * its account's as a pass merges it. Absent, the whole account is read.
   * Named for the reason the two lines above are.
   */
  rootFolderId: z.string().optional(),
  rootPath: z.string().optional(),
});

/**
 * Each data type a migration has, or could gain, and why not where it cannot
 * (workplan 0125 T6). The route that adds one accepts exactly what this calls
 * addable, because both are `kindChoices` in shared.
 */
const KindChoiceSchema = z.discriminatedUnion('state', [
  z.object({ domain: DomainEnum, state: z.literal('on') }),
  z.object({ domain: DomainEnum, state: z.literal('addable') }),
  z.object({
    domain: DomainEnum,
    state: z.literal('refused'),
    reason: z.string(),
    // Which refusal it was, so the page says it in the reader's language.
    // Absent from an older API, and dropped when unknown: the English
    // `reason` then shows as served.
    code: z.enum(['after_cutover', 'measured_no']).optional().catch(undefined),
  }),
]);
export type KindChoiceView = z.infer<typeof KindChoiceSchema>;

/**
 * Each data type's stop, as the page offers it (workplan 0128 T4, slice 3c):
 * `PathStopChoice` in shared, made by the stop door's own rule, so a press
 * offered is a press the door accepts. A `held` the page has no words for
 * drops, rather than failing the whole payload.
 */
const StopChoiceSchema = z.object({
  domain: DomainEnum,
  stopped: z.boolean(),
  offer: z.enum(['stop', 'resume']).nullable(),
  held: z.enum(['not_running', 'last_one_copying']).optional().catch(undefined),
});
export type StopChoiceView = z.infer<typeof StopChoiceSchema>;

/**
 * Each data type's ending, as the Finish page offers it (workplan 0128 T5,
 * slice 7b): `PathEndingChoice` in shared, made by the ending door's own rule.
 * A press the page has no button for drops, rather than failing the payload.
 */
export const EndingChoiceSchema = z.object({
  domain: DomainEnum,
  phase: z.string(),
  stopped: z.boolean(),
  offers: z
    .array(z.string())
    .transform((offers) => offers.filter((o): o is 'end' | 'keep' => o === 'end' || o === 'keep')),
  // When its grace period ended while nobody chose (0128 D7, slice 7c).
  graceEndedAt: z.string().optional().catch(undefined),
});
export type EndingChoiceView = z.infer<typeof EndingChoiceSchema>;

const ConnectionRefSchema = z.object({
  id: z.string(),
  name: z.string().nullish(),
  kind: z.string(),
});

/** Shared's `MigrationWindowView`, as `GET /migrations/:id` serves it (0170 §5.2). */
const WindowedDomainEnum = z.enum(WINDOWED_DOMAINS);
export const WindowSchema = z.object({
  recentOnly: z.boolean(),
  since: z.string().nullable(),
  in: z.array(WindowedDomainEnum),
  copying: z.array(WindowedDomainEnum),
}) satisfies z.ZodType<MigrationWindowView>;

export const MappingSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  name: z.string(),
  sourceType: z.string(),
  targetType: z.string(),
  /** The account each side signs in with — the mapping's OWN, by id. Optional
   *  so a detail payload from an older API still parses. */
  sourceConnection: ConnectionRefSchema.nullish(),
  targetConnection: ConnectionRefSchema.nullish(),
  sourceConfig: MaskedConfigSchema,
  targetConfig: MaskedConfigSchema,
  syncConfig: z.object({
    domains: z.array(DomainEnum),
    schedule: z.string().optional(),
  }),
  /**
   * The pace it runs at (workplan 0157 T4, T5): the least minutes between two
   * passes, 1,440 on Free outside the alpha, and when that lets the next pass
   * run. Absent from an API that predates it, which held no pace.
   */
  pace: z
    .object({ leastMinutesBetweenPasses: z.number(), nextPassAt: z.string().nullable() })
    .optional()
    .catch(undefined),
  status: MappingLifecycleSchema,
  mode: z.string(),
  pattern: z.string().nullish(),
  domainStatus: z.array(MappingDomainStatusSchema),
  // Optional, and caught to undefined: a payload from an API that predates it
  // still parses, and the panel then offers nothing rather than guessing.
  kindChoices: z.array(KindChoiceSchema).optional().catch(undefined),
  // The same rule for the stops (0128 T4, slice 3c): absent from an API that
  // predates them, and then the page offers no stop at all.
  stopChoices: z.array(StopChoiceSchema).optional().catch(undefined),
  // And the endings (T5, slice 7b), which the Finish page offers.
  endingChoices: z.array(EndingChoiceSchema).optional().catch(undefined),
  lastSyncAt: z.string().optional(),
  // When the person who granted through a link took it back (0108 T8 (c)).
  // Optional for a payload from an API that predates it: absent reads as "not
  // withdrawn", which is what that API meant.
  grantWithdrawnAt: z.string().nullish(),
  /**
   * Where the copies land (0153 open question 5, item 4): the folder of the
   * destination they are put in, or null where they merge into its own.
   * Absent from a server older than this field, which says nothing either way.
   */
  targetFolderPrefix: z.string().nullish(),
  /**
   * A TEST MIGRATION'S MARKER (workplan 0162 T1; the operating contract's
   * `testMarker`): every page of it shows the banner, with the marker.
   * Absent for every migration that is not a test, and from a server older
   * than it: absent is "not a test", and never an empty marker.
   */
  testMarker: z.string().optional().catch(undefined),
  /** The day it stopped because nobody confirmed it for a year, as the list says it (0189 T21). */
  stoppedUnconfirmed: z.string().optional().catch(undefined),
  /**
   * THE LAST 90 DAYS FIRST (workplan 0170 §5.2): whether this migration copies
   * only the last 90 days, and which data types have their last 90 days in or
   * are still copying them. Absent from a server older than it, and caught to
   * undefined: the page then says nothing about the window, rather than guess.
   */
  window: WindowSchema.optional().catch(undefined),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** POST /migrations 201 body — no configs (secrets are stored encrypted and
 *  not echoed); sourceType/targetType here ARE the wizard's own vocabulary,
 *  echoed back from the request. Parsing the create response with the detail
 *  schema was what made every SUCCESSFUL create throw client-side, so the
 *  wizard's onSuccess never ran and a retry created a duplicate chain. */
export const CreateMappingResponseSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  name: z.string(),
  // ALL seven wizard vocabularies. This enum sat at the original three long
  // after google-drive and gmail joined, which made every SUCCESSFUL Google
  // create throw client-side — the exact wizard-never-navigates,
  // retry-creates-a-duplicate failure documented above the create schema.
  // The wizard's unit walks mock the service and cannot catch it.
  sourceType: z.enum([
    'imap',
    'oauth2',
    'graph',
    // One Microsoft 365 ACCOUNT, four faces (workplan 0114).
    'microsoft',
    // One Apple ACCOUNT, four faces and no consent screen (workplan 0115).
    'apple',
    'google-drive',
    'gmail',
    'google-calendar',
    'google-contacts',
    // One Google ACCOUNT, several faces (workplan 0106 T3b).
    'google',
    'dropbox',
    'box',
    // An EXPORT ARCHIVE (workplan 0116 T1; a mapping source since T5/T6).
    'archive',
    // The DAV protocols as sources (workplan 0169).
    'caldav',
    'carddav',
    'webdav',
  ]),
  targetType: z.enum(['jmap', 'imap', 'caldav', 'carddav', 'webdav', 'soverin', 'nextcloud', 'cirrux', 'infomaniak']),
  status: MappingLifecycleSchema,
  mode: z.string(),
  pattern: z.string().optional(),
  syncConfig: z.object({
    domains: z.array(DomainEnum),
    schedule: z.string().optional(),
  }),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** What a migration's create posts — mirrors the server's CreateMappingSchema. */
export interface CreateMappingInput {
  name: string;
  /** The person it is made for (managed; 0174 §8.2): the same field as the account door's. */
  forPerson?: string;
  sourceType:
    | 'imap'
    | 'oauth2'
    | 'graph'
    | 'microsoft'
    // One Apple ACCOUNT, four faces and no consent screen (workplan 0115).
    | 'apple'
    | 'google-drive'
    | 'gmail'
    | 'google-calendar'
    | 'dropbox'
    | 'box'
    | 'google-contacts'
    | 'google'
    // An EXPORT ARCHIVE (workplan 0116 T5/T6): a mapping can be created from
    // one since placement and idempotency were built. Its credential is a
    // location, carried in `sourceConfig.provider` and `.path`.
    | 'archive'
    // The DAV protocols as sources (workplan 0169): host and port, or the
    // base URL in `sourceConfig.url`, and a login.
    | 'caldav'
    | 'carddav'
    | 'webdav';
  targetType: 'jmap' | 'imap' | 'caldav' | 'carddav' | 'webdav' | 'soverin' | 'nextcloud' | 'cirrux' | 'infomaniak';
  /** Reuse a stored connection instead of creating one (workplan 0064). When
   *  set, its credentials are used and none need re-sending. */
  sourceConnectionId?: string;
  targetConnectionId?: string;
  sourceConfig: {
    /** host/port for an 'imap' source; tenantId/clientId/clientSecret for
     *  'oauth2'/'graph' (the per-customer Entra app registration, 0037 T6);
     *  clientId/clientSecret/refreshToken (+ optional rootFolderId) for
     *  'google-drive' (workplan 0042), the same three minus rootFolderId for
     *  'gmail' (workplan 0044). The server's CreateMappingSchema
     *  refuses the wrong set by name. */
    host?: string;
    port?: number;
    /** A DAV source's base URL (workplan 0169), which wins over host and port. */
    url?: string;
    username: string;
    password?: string;
    useSsl?: boolean;
    tenantId?: string;
    clientId?: string;
    clientSecret?: string;
    refreshToken?: string;
    /**
     * The folder a migration's files start from, by id: a Google account,
     * a Google Drive or a Box source (*Only one folder*, 0153 open question 5,
     * item 4). Unset reads the whole account.
     */
    rootFolderId?: string;
    /** The same as a path, on a Dropbox source, such as `/Photos`. */
    rootPath?: string;
    /**
     * What to do with Google Docs, Sheets, Slides and Drawings (0042 T0 Q3):
     * `refuse`, `export-odf`, `export-office` or `export-pdf`.
     *
     * Typed as a plain string, matching the server's own schema, so the ONE
     * definition of the four values stays `GoogleNativeFilePolicy` in shared
     * and the server's parser is what refuses a fifth (hard rule 5). A union
     * repeated here is how a value comes to mean one thing to the form and
     * another to the parser.
     */
    nativeFilePolicy?: string;
    /**
     * A format per kind (workplan 0042 T9): `document`, `spreadsheet`,
     * `presentation` and `drawing`, each one of the four values above. The
     * server's parser refuses an unknown kind by name.
     */
    nativeFilePolicies?: Record<string, string>;
    /** Box only (workplan 0056): the numeric user id the CCG token reads for. */
    userId?: string;
    /** Archive only (workplan 0116): WHICH export — `google-takeout` or `apple-privacy`. */
    provider?: string;
    /** Archive only: WHERE the export is — the folder it was extracted to, or the `.zip` itself. Not a secret. */
    path?: string;
    /**
     * Archive only (0148 T9): WHICH STORE `path` is in — `target`, a folder of
     * the destination's own files, or `disk`. A plain string, as the server's
     * schema names the two and refuses a third by name.
     */
    where?: string;
  };
  targetConfig: {
    /** WHERE the target is, and which pair says so depends on the type
     *  (2026-09-07): every target but `nextcloud` is reached at host+port,
     *  and a Nextcloud at its base URL alone — its DAV root is always behind
     *  /remote.php/dav, so a host cannot express it. The server's
     *  CreateMappingSchema demands the right one by name. */
    host?: string;
    port?: number;
    username: string;
    password: string;
    useSsl?: boolean;
    /** DAV targets (0105 T1): full DAV base URL; wins over host+port when
     *  set, and on a `nextcloud` target it is the address rather than an
     *  escape hatch. */
    url?: string;
    /** soverin only (0106 T4b): the account's mail face — typed, never guessed. */
    mailHost?: string;
    mailPort?: number;
    /**
     * The mailbox's own login, for a kind whose mail signs in apart from its
     * DAV faces (workplan 0161 T1: infomaniak): its address and the password
     * made for it. Given whole or not at all; `mailPassword` is a secret, sent
     * only in this body and stored only in the encrypted credential.
     */
    mailUsername?: string;
    mailPassword?: string;
  };
  syncConfig: {
    domains: Array<DiscoveryDomain>;
    schedule?: string;
  };
  /** Absent/empty = merge into the account root (the default). */
  targetFolderPrefix?: string;
  /**
   * Only the last 90 days of mail, files and calendars, and every contact and
   * task (workplan 0170 §5.2). Sent only where the migration carries one of
   * those three: the server refuses it on a migration of contacts and tasks.
   */
  recentOnly?: boolean;
}

// The run shapes live in @openmig/shared (`RunReport`/`RunsResponse`) and the
// reader in operating-service (`fetchRuns`) -- 0026 T3 row 23. The zod schema
// that sat here validated a response no screen requested, at a path
// (`/migrations/.../runs` with no edition split) only the managed edition
// could serve.

export type Tenant = z.infer<typeof TenantSchema>;
export type Member = z.infer<typeof MemberSchema>;
export type Mapping = z.infer<typeof MappingSchema>;
export type MappingListItem = z.infer<typeof MappingListItemSchema>;

// Tenant API — only what the Tenants screen uses. `create` is gone because the
// server answers it with a deliberate 405 (tenant creation is a cross-tenant
// bootstrap operation, see the route's comment); `list` and `delete` had no
// screen and went with the rest of the dead surface (0026 T2).
export const tenantApi = {
  get: async (tenantId: string) => {
    const response = await apiClient.get(`/tenants/${tenantId}`);
    return TenantSchema.parse(response.data);
  },

  update: async (tenantId: string, data: { name?: string; settings?: Record<string, unknown> }) => {
    const response = await apiClient.put(`/tenants/${tenantId}`, data);
    return TenantUpdateSchema.parse(response.data);
  },

  /**
   * How often this organization is emailed a summary (workplan 0030 T4).
   *
   * The server answers with what it STORED, read back through the same reader
   * the digest task uses — so the screen shows the value that will actually be
   * acted on, never the one that was posted.
   */
  setNotifications: async (tenantId: string, prefs: TenantNotificationPrefs) => {
    const response = await apiClient.put(`/tenants/${tenantId}/notifications`, prefs);
    return TenantNotificationsSchema.parse(response.data).notifications;
  },

  /**
   * The organisation's phone number, shown on the grant page to the people it
   * asks (workplan 0108 T8a). Optional: null clears it. Answers what the server
   * STORED, read back through the same reader the grant page uses.
   */
  setContact: async (tenantId: string, phone: string | null) => {
    const response = await apiClient.put(`/tenants/${tenantId}/contact`, { phone });
    return TenantContactSchema.parse(response.data).contact.phone;
  },
};

// Member API
export const memberApi = {
  list: async (tenantId: string) => {
    const response = await apiClient.get(`/tenants/${tenantId}/members`);
    return z.array(MemberSchema).parse(response.data.members);
  },

  invite: async (tenantId: string, data: { email: string; role: Member['role'] }) => {
    const response = await apiClient.post(`/tenants/${tenantId}/members`, data);
    return InvitedMemberSchema.parse(response.data);
  },

  /** Mail an open invitation again (0156 T3); answers what became of the mail. */
  resend: async (tenantId: string, memberId: string) => {
    const response = await apiClient.post(`/tenants/${tenantId}/members/${memberId}/resend`);
    return ResentInvitationSchema.parse(response.data).notified;
  },

  updateRole: async (tenantId: string, memberId: string, role: Member['role']) => {
    const response = await apiClient.patch(`/tenants/${tenantId}/members/${memberId}`, { role });
    return MemberRoleUpdateSchema.parse(response.data);
  },

  remove: async (tenantId: string, memberId: string) => {
    await apiClient.delete(`/tenants/${tenantId}/members/${memberId}`);
  },

  /**
   * Your own name and number, for the people you send a person's link to
   * (workplan 0176 T3): yours only. A value left out is left; an empty one
   * clears it. Answers what is stored now.
   */
  setMine: async (tenantId: string, body: { displayName?: string | null; phone?: string | null }) => {
    const response = await apiClient.put(`/tenants/${tenantId}/members/me`, body);
    return SenderOfMyselfSchema.parse(response.data);
  },
};

// Mapping API
// --- 0013 discovery / confirm ---
/**
 * Runtime validation for the discovery payload.
 *
 * The zod schemas stay — this is a trust boundary and checking what arrived is
 * worth doing — but the TYPE is `@openmig/shared`'s and is no longer inferred
 * from the schema. Inferring it made this file a second, independent
 * declaration of a contract the server already owns, and it drifted: the shared
 * type gained `targetExisting`/`targetColliding` (the "already on the
 * destination" counts) and `excluded`, this copy did not, and because
 * `z.object` STRIPS unknown keys, the fields the server sent were being dropped
 * here at runtime as well as missing from the type. The stripped ones included
 * the adoption count — the number that changes what the customer ends up with,
 * and the one thing they have to see before pressing start.
 *
 * Keeping the type from shared means a field added there is available to the UI
 * immediately; the schema below still has to list it to survive parsing, and
 * that is the check this comment exists to make someone remember.
 */
export const DiscoveryCollectionSchema = z.object({
  name: z.string(),
  items: z.number(),
  bytes: z.number().optional(),
  generatedIdItems: z.number().optional(),
  /** Items in this collection the source could not list; NOT migrated. */
  unlistedItems: z.number().optional(),
  /** The source's own count of a collection that holds everything again (Gmail's All Mail). */
  sourceTotal: z.number().optional(),
  /** Why this collection will NOT be migrated, when it will not be. */
  excluded: z.string().optional(),
  /** A calendar somebody else shares with the account, and whether it is copied (0171 T6). */
  notOwned: z
    .object({
      path: z.string().optional(),
      owner: z.string().optional(),
      copied: z.boolean(),
      calendars: z.number().optional(),
    })
    .optional(),
});
export const DiscoveryRecordSchema = z.object({
  domain: DomainEnum,
  collections: z.number(),
  items: z.number(),
  bytes: z.number().optional(),
  /** Messages migrated under a generated Message-ID: a subset of `items`. */
  generatedIdItems: z.number().optional(),
  /** Items the source holds but could not list, so cannot migrate; NOT part of `items`. */
  unlistedItems: z.number().optional(),
  /** Mail in the folders left behind, Trash and Spam; NOT part of `items`. */
  excludedItems: z.number().optional(),
  /** What the source itself says it holds (Gmail's All Mail), beside what will be copied. */
  sourceTotal: z.number().optional(),
  /** What the destination already holds, and how much of it we will adopt. */
  targetExisting: z.number().optional(),
  targetColliding: z.number().optional(),
  /**
   * Native editor files this migration's export policy will not carry, by kind.
   *
   * MISSING UNTIL NOW, which is the failure the comment above this schema
   * exists to warn about — *"the schema below still has to list it to survive
   * parsing"*. It did not list it, so zod stripped the field on the way in and
   * the managed confirm screen rendered nothing about refusals whatever the
   * connector counted. The appliance reads its own route and was unaffected,
   * which is why this stayed invisible: the same component, the same data, and
   * one of the two callers quietly handed an empty object.
   */
  refusedNative: z.record(z.string(), z.number()).optional(),
  perCollection: z.array(DiscoveryCollectionSchema).optional(),
  discoveredAt: z.string(),
  lastError: z.string().optional(),
  /** The count stopped, and its text is kept from this page (ADR-0035 decision 5). */
  lastErrorWithheld: z.literal(true).optional().catch(undefined),
});
export const DiscoveryResponseSchema = z.object({
  mappingId: z.string(),
  discovered: z.boolean(),
  domains: z.array(DiscoveryRecordSchema),
});
export type { DiscoveryRecord };
export type DiscoveryResponse = z.infer<typeof DiscoveryResponseSchema>;

/** GET /scope-manifest: shared's `SCOPE_MANIFEST`, served as it is.
 *
 *  `more` and `appliesTo` are listed EXPLICITLY because z.object strips
 *  unknown keys (workplan 0153 T1 (a)). This schema named `item` and `detail`
 *  alone, so every row reached the confirm screen without the families it is
 *  true of, `scopeManifestFor` could no longer tell a SharePoint row from a
 *  Drive one, and a Google Drive migration was confirmed under Teams and
 *  Planner. Every folded `more` was dropped too, so the fold never opened.
 *  `a-manifest-stripped-on-its-way-to-the-screen.unit.test.tsx` parses the
 *  real manifest through this schema and fails on any key it loses. */
export const ScopeManifestEntrySchema = z.object({
  item: z.string(),
  detail: z.string(),
  more: z.string().optional(),
  appliesTo: z.array(z.enum(SCOPE_FAMILIES)).optional(),
  /** The data types the row is about (the UX sweep, 2026-10-17): named for
   *  the reason `appliesTo` is, or a row about mail is shown under a
   *  calendar. */
  domains: z.array(z.enum(DISCOVERY_DOMAINS)).optional(),
  /** The row's guide section, linked under its column (0148 T7). One this
   *  build does not know is dropped rather than failing the whole
   *  manifest. */
  guide: z
    .string()
    .transform((value) => (isGuideHandle(value) ? value : undefined))
    .optional(),
  /** The row in Dutch, beside its English (2026-10-14): the panel shows it
   *  under `nl`. Named here for the reason `more` is: z.object would strip it. */
  nl: z
    .object({ item: z.string(), detail: z.string(), more: z.string().optional() })
    .optional(),
});
export const ScopeManifestSchema = z.object({
  version: z.string(),
  migrates: z.array(ScopeManifestEntrySchema),
  partial: z.array(ScopeManifestEntrySchema),
  doesNotMigrate: z.array(ScopeManifestEntrySchema),
});
export type ScopeManifest = z.infer<typeof ScopeManifestSchema>;

export const scopeManifestApi = {
  get: async (): Promise<ScopeManifest> => {
    const response = await apiClient.get('/scope-manifest');
    return ScopeManifestSchema.parse(response.data);
  },
};

/**
 * What one account of each provider kind may serve ON THIS DEPLOYMENT
 * (ADR-0041, owner decision 2026-09-01).
 *
 * ASKED RATHER THAN COMPILED IN. `PROVIDER_ACCOUNT_DOMAINS` is a constant this
 * bundle could import — and did, until the answer stopped being a property of
 * the product. `GOOGLE_ACCOUNT_SCOPE_CLASS` is read by the API at run time and
 * this bundle was built before anybody set it, so a compiled-in answer meant a
 * wizard offering two ticks on a deployment whose consent route would happily
 * ask for four. The alternative — a `VITE_` mirror — is the same fact in two
 * separately settable places, which is how a client comes to offer what the
 * server refuses.
 *
 * The domains are the discovery vocabulary (`email`, not `mail`), and unknown
 * ones are dropped rather than trusted: a value this build has never heard of
 * cannot be rendered as a tick and must not become one.
 *
 * Since 2026-09-01 the same answer carries a second run-time fact for the
 * same reason: whether the deployment holds its own Google OAuth client, so
 * the wizard can stop demanding a pair the server no longer requires.
 */
export const ProviderAccountFactsSchema = z.record(
  z.string(),
  z.object({
    domains: z.array(DomainEnum),
    // Where a Google connection's OAuth client comes from (ADR-0041): the
    // deployment's own, or each connection's. `google` only, and read the
    // same way as the domains — a value this build has never heard of fails
    // the parse, and the wizard falls back to demanding the pair, which is
    // the direction that cannot under-ask.
    client: z.enum(['deployment', 'connection']).optional(),
  }),
);
export type ProviderAccountFacts = z.infer<typeof ProviderAccountFactsSchema>;

export const providerAccountsApi = {
  get: async (): Promise<ProviderAccountFacts> => {
    const response = await apiClient.get('/provider-accounts');
    return ProviderAccountFactsSchema.parse(response.data);
  },
};

/**
 * Which OAuth applications this deployment carries, one fact per provider
 * (2026-09-02: Connect with Dropbox). Asked, not compiled in, for the reason
 * the provider accounts are: the pair is set at run time.
 */
const CLIENT_SOURCE = z.enum(['deployment', 'connection']);
export const ProviderClientFactsSchema = z.object({
  google: CLIENT_SOURCE,
  dropbox: CLIENT_SOURCE,
  // Microsoft (workplan 0114). A provider missing from THIS schema is the
  // same silent failure as one missing from the server's list: `parse` would
  // strip the key, the lookup would read `undefined`, and the client pair
  // would never fold. `scripts/a-consent-nobody-can-answer.unit.test.ts`
  // pairs all three files against one list.
  microsoft: CLIENT_SOURCE,
});
export type ProviderClientFacts = z.infer<typeof ProviderClientFactsSchema>;

export const providerClientsApi = {
  get: async (): Promise<ProviderClientFacts> => {
    const response = await apiClient.get('/provider-clients');
    return ProviderClientFactsSchema.parse(response.data);
  },
};

/**
 * Every address this deployment needs registered in somebody else's console
 * (2026-09-01).
 *
 * ASKED, NOT COMPILED IN, for the same reason as the provider accounts above:
 * every string is derived from a runtime value (`API_URL`, `WEB_URL`,
 * `JWT_ISSUER`), and a bundle built before those were set would show a
 * plausible wrong address — which is worse than none, because somebody would
 * register it.
 */
export const RedirectUriEntrySchema = z.object({
  id: z.string(),
  group: z.enum(['migration', 'signIn', 'socialSignIn']),
  provider: z.string(),
  uri: z.string().nullable(),
  why: z.string(),
  unconfigured: z.boolean().optional(),
});
export type RedirectUriEntry = z.infer<typeof RedirectUriEntrySchema>;

export const redirectUriApi = {
  get: async (): Promise<RedirectUriEntry[]> => {
    const response = await apiClient.get('/redirect-uris');
    return z.object({ entries: z.array(RedirectUriEntrySchema) }).parse(response.data).entries;
  },
};

/** One probe's outcome (workplan 0046) — the refusal arrives verbatim. */
export interface TestConnectionResult {
  ok: boolean;
  detail?: string;
  reason?: string;
  /**
   * Whose words `detail`/`reason` are (workplan 0080). Our codes carry their
   * data and get rendered in the reader's language; `providerRefused` means
   * the accompanying sentence is the provider's and renders verbatim. Optional
   * so an older response, or one from a route that has not been taught yet,
   * still shows what it always showed.
   */
  outcome?: ProbeOutcome;
  /**
   * What happened at an address the tester typed, in parts, with the
   * reference the full text is logged under (0136 T3). The managed API keeps
   * them beside its English `reason`, so a screen says them in its reader's
   * language (`saidText`). Absent on every other answer.
   */
  said?: WhatHappenedAnswer;
  /**
   * What a provider's own service answered, in parts (2026-11-25): its
   * status and recognised words, never its body. Said in the reader's
   * language (`plainFailureText`). Absent on every other answer.
   */
  plain?: PlainFailure;
  /**
   * What the server refused was the sign-in itself. Said plainly before its
   * own words (`REFUSED_LOGIN`, 2026-12-23). Absent on every other answer.
   */
  refusedLogin?: true;
  /**
   * On a refusal, the section of a served guide that says the rest (workplan
   * 0148 T7), such as `box#connect`: beside the words, never in them.
   * `GuideLink` draws it in the reader's language.
   */
  guide?: string;
  /**
   * The door answered before the qualification finished (2026-09-02): the
   * measuring goes on into the row, and the next refresh shows it. A screen
   * says "still measuring" rather than showing nothing.
   */
  qualificationPending?: boolean;
  /**
   * Whose sign-in the account holds (2026-12-23), where that is news: `named`
   * says which account it is saved as when the sign-in is another one's, and
   * is absent on an account without an address of its own. `signInText` says it.
   */
  signIn?: { signedInAs: string; named?: string };
  /**
   * What the Test's connections used (workplan 0185 T2): each host, by the
   * name it was asked for, and its TLS version, `null` without TLS. Absent
   * from an API before it. `tlsText` says it.
   */
  tls?: readonly TlsVersionSeen[];
  /**
   * DAV targets only (0105 T0): what this target will DO with the calendar
   * objects a migration writes, measured by one OPTIONS at test time.
   * `capability` is the code a localised screen renders in its own words;
   * `sentence` the server's English for a capability this build has no
   * words for yet.
   */
  scheduling?: { capability: 'auto-schedule' | 'none' | 'unknown'; sentence: string };
  /**
   * The account's per-domain qualification (0106 T0): what the last test
   * MEASURED this account can carry. Three states — yes and no both required
   * an answer; unknown is unmeasured, which a screen must never render as
   * either. `detail` is the English evidence line per domain.
   */
  qualification?: {
    // PARTIAL: a record written before a domain existed simply has no key for
    // it, and the browser reads those rows until the connection is tested
    // again (workplan 0113 T5). Absent is unmeasured — the rule
    // `qualifiedAnswerFor` states in shared, applied here.
    domains: Partial<
      Record<
      QualificationKey,
      {
        answer: 'yes' | 'no' | 'unknown';
        detail: string;
        /** The same in Dutch, where a screen can say it. Absent on an older record. */
        detailNl?: string;
        /** What the face counted when it answered (2026-09-02) — data, so the
         *  line can say "5 calendars" in the reader's language. Absent on an
         *  older record, a no, an unknown. */
        count?: number;
        unit?: ProbeUnit;
        /** How MUCH the face holds, measured when it answered (2026-09-02). */
        volume?: {
          items?: number;
          bytes?: number;
          /** `bytes` extrapolated from a sample — shown as ≈. */
          estimated?: boolean;
          /** Drive: Docs, Sheets and Slides weigh nothing here. */
          nativeFilesExcluded?: boolean;
          /** Items the listing found and could not read (2026-09-07). */
          unreadable?: number;
          /** Why the face answered but could not be measured. */
          failed?: string;
        };
        /** Refused at an address the tester typed: the parts and the reference (0136 T3). */
        said?: WhatHappenedAnswer;
        /** Beside `said`: it was the sign-in the server refused (2026-12-23). */
        refusedLogin?: true;
        /** What a provider's own service answered, in parts (2026-11-25). */
        plain?: PlainFailure;
      }
    >
    >;
    scheduling?: { capability: 'auto-schedule' | 'none' | 'unknown'; sentence: string };
    /** Which kind of Soverin mailbox answered (workplan 0175 §5.4); only on a Soverin Test. */
    soverin?: SoverinRecord;
  };
}

/**
 * The language the page that starts a consent is in (workplan 0145 T6). The
 * server records it on the pending consent, so the ending the provider sends
 * the person back to is in it too; it never travels through the redirect.
 * Absent, the ending is English.
 */
type ConsentLanguage = { locale?: Locale };

/**
 * Whose sign-in a member's own consent is for (2026-12-23): the address in the
 * form, and at *Reconnect* the saved account, whose own address the server
 * then reads. The account that signs in is compared with it.
 */
type ConsentAccount = { account: string; connectionId?: string };

export const mappingApi = {
  /**
   * Start the authorization-code round-trip against the customer's own
   * Google client (workplan 0089 T1). The answer is Google's consent URL to
   * open in a popup — plus the exact redirect URI the customer must have
   * registered, so a mismatch is shown before Google shows it. Nothing is
   * stored; the refresh token comes back to the wizard window and lands in
   * the same field a pasted one does.
   */
  googleAuthorize: async (
    p:
      | ({
          sourceType: 'gmail' | 'google-calendar' | 'google-contacts' | 'google-drive';
          // Both or neither (ADR-0041): absent, the server uses the
          // deployment's own client. Never an empty string — the route's
          // schema refuses one, and rightly.
          clientId?: string;
          clientSecret?: string;
        } & ConsentAccount &
          ConsentLanguage)
      // The ACCOUNT ask (workplan 0106 T3b): the ticked faces rather than one
      // source type. A union rather than an optional field, so a caller cannot
      // send both and leave the server to pick — the server's schema is a
      // `oneOf` for the same reason.
      | ({
          domains: ReadonlyArray<DiscoveryDomain>;
          clientId?: string;
          clientSecret?: string;
        } & ConsentAccount &
          ConsentLanguage),
  ): Promise<{
    url: string;
    redirectUri: string;
    scope: string;
    /** Echoed for the account ask only, in the same order as `scope`. */
    domains?: ReadonlyArray<string>;
  }> => {
    const response = await apiClient.post('/migrations/google/authorize', p);
    return response.data as { url: string; redirectUri: string; scope: string };
  },

  /**
   * Dropbox's turn at the same round trip (2026-09-02: Connect with Dropbox).
   * One ask, and no scopes sent from here: the server puts the read scopes on
   * the URL and refuses a grant that carries more (workplan 0140 T7 (b)), and
   * `token_access_type=offline` is pinned server-side so a refresh token comes
   * back. `readSharing` says that the person ticked the fourth, who folders and
   * files are shared with (workplan 0055 T6). Left out, it is not asked for. The pair is both or neither (ADR-0041): absent,
   * the server uses the deployment's own Dropbox app. `redirectUri` is the
   * exact string that must be registered under the app's OAuth 2 Redirect
   * URIs before the first consent can work.
   */
  dropboxAuthorize: async (
    p: { clientId?: string; clientSecret?: string; readSharing?: boolean } & ConsentAccount & ConsentLanguage,
  ): Promise<{ url: string; redirectUri: string }> => {
    const response = await apiClient.post('/migrations/dropbox/authorize', p);
    return response.data as { url: string; redirectUri: string };
  },

  /**
   * CONNECT CIRRUX DRIVE on a stored Cirrux account (workplan 0160 T5;
   * ADR-0052). Not the round trip above: no token comes back to this page.
   * The server stores the Drive sign-in on the account named here, and the
   * window it ends in tells this page only that it did
   * (`ownpace-cirrux-drive`), so the page reads the account again. The client
   * is the deployment's, so nothing else is sent.
   */
  cirruxDriveAuthorize: async (
    p: { connectionId: string } & ConsentLanguage,
  ): Promise<{ url: string; redirectUri: string }> => {
    const response = await apiClient.post('/migrations/cirrux/authorize', p);
    return response.data as { url: string; redirectUri: string };
  },

  /**
   * DISCONNECT CIRRUX DRIVE (workplan 0160): the server removes the Drive
   * sign-in from the account named here, and nothing else, and says whether
   * one was stored and what happened at Cirrux (nothing: Cirrux offers no way
   * to withdraw one).
   */
  cirruxDriveDisconnect: async (p: { connectionId: string }): Promise<CirruxDriveDisconnected> => {
    const response = await apiClient.post('/migrations/cirrux/disconnect', p);
    return response.data as CirruxDriveDisconnected;
  },

  /**
   * Microsoft's turn at the same round trip (workplan 0114).
   *
   * Shaped like the GOOGLE ACCOUNT ask rather than Dropbox's, because it is
   * one: `domains` says which faces to consent for, and the server builds the
   * scope list from them so the consent screen and the ticks cannot disagree.
   * An empty set is refused server-side rather than defaulted.
   *
   * `tenantId` travels beside a caller's OWN pair, never alone: a single-tenant
   * registration sent against the deployment's authority fails at Entra with a
   * message about the application not being found, which reads like a typo and
   * is not one (0114 T1).
   */
  microsoftAuthorize: async (
    p: {
      domains: ReadonlyArray<string>;
      clientId?: string;
      clientSecret?: string;
      tenantId?: string;
    } & ConsentAccount &
      ConsentLanguage,
  ): Promise<{ url: string; redirectUri: string }> => {
    const response = await apiClient.post('/migrations/microsoft/authorize', p);
    return response.data as { url: string; redirectUri: string };
  },

  /**
   * The shared drives a Google credential can see (workplan 0049) — the
   * wizard's "browse" behind rootFolderId. Read-only; nothing stored.
   */
  listSharedDrives: async (creds: {
    // Both or neither (ADR-0041): absent, the server uses the deployment's
    // own client — the same rule as `googleAuthorize`.
    clientId?: string;
    clientSecret?: string;
    refreshToken: string;
  }): Promise<
    { ok: true; drives: Array<{ id: string; name: string }> } | { ok: false; reason: string }
  > => {
    const response = await apiClient.post('/migrations/google-drive/shared-drives', creds);
    return response.data as
      | { ok: true; drives: Array<{ id: string; name: string }> }
      | { ok: false; reason: string };
  },

  /**
   * The folders other accounts shared with the credential (workplan 0051) —
   * the browse's second half; a shared folder migrates by rooting a mapping
   * at its id. Read-only; nothing stored.
   */
  listSharedFolders: async (creds: {
    // Both or neither (ADR-0041): absent, the server uses the deployment's
    // own client — the same rule as `googleAuthorize`.
    clientId?: string;
    clientSecret?: string;
    refreshToken: string;
  }): Promise<
    | { ok: true; folders: Array<{ id: string; name: string; owner?: string }> }
    | { ok: false; reason: string }
  > => {
    const response = await apiClient.post('/migrations/google-drive/shared-folders', creds);
    return response.data as
      | { ok: true; folders: Array<{ id: string; name: string; owner?: string }> }
      | { ok: false; reason: string };
  },

  /**
   * The shared folders a Dropbox credential can see (workplan 0055 follow-up)
   * — the browse behind rootPath. Only a MOUNTED folder carries the path that
   * goes in the field; an unmounted one is shown so the owner knows it
   * exists. Read-only; nothing stored.
   */
  listDropboxSharedFolders: async (creds: {
    // Both or neither (ADR-0041): absent, the server uses the deployment's
    // own Dropbox app — the same rule as `dropboxAuthorize`.
    clientId?: string;
    clientSecret?: string;
    refreshToken: string;
  }): Promise<
    | { ok: true; folders: Array<{ id: string; name: string; path?: string }> }
    | { ok: false; reason: string }
  > => {
    const response = await apiClient.post('/migrations/dropbox/shared-folders', creds);
    return response.data as
      | { ok: true; folders: Array<{ id: string; name: string; path?: string }> }
      | { ok: false; reason: string };
  },

  /**
   * Prove one side's credentials before create (workplan 0046). Read-only on
   * the server; a provider refusal comes back as `{ok:false, reason}` with
   * the provider's words — the same sentence the first pass would have
   * failed with, shown before anything exists.
   */
  testConnection: async (
    payload:
      | { side: 'source'; sourceType: CreateMappingInput['sourceType']; sourceConfig: CreateMappingInput['sourceConfig'] }
      | { side: 'target'; targetType: CreateMappingInput['targetType']; targetConfig: CreateMappingInput['targetConfig'] },
  ): Promise<TestConnectionResult> => {
    const response = await apiClient.post('/migrations/test-connection', payload);
    return response.data as TestConnectionResult;
  },

  list: async () => {
    const response = await apiClient.get('/migrations');
    return z.array(MappingListItemSchema).parse(response.data.mappings);
  },

  /** Enqueue read-only discovery for a mapping (0013). */
  discover: async (mappingId: string, domains?: Array<DiscoveryRecord['domain']>) => {
    const response = await apiClient.post(
      `/migrations/${mappingId}/discover`,
      domains ? { domains } : {},
    );
    return response.data;
  },

  /** Poll the stored per-domain discovery counts (0013). */
  getDiscovery: async (mappingId: string): Promise<DiscoveryResponse> => {
    const response = await apiClient.get(`/migrations/${mappingId}/discovery`);
    return DiscoveryResponseSchema.parse(response.data);
  },

  /** The green light: activate a paused (draft) mapping (0013). */
  start: async (mappingId: string) => {
    const response = await apiClient.post(`/migrations/${mappingId}/start`, {});
    return response.data;
  },

  create: async (data: CreateMappingInput) => {
    const response = await apiClient.post('/migrations', data);
    return CreateMappingResponseSchema.parse(response.data);
  },

  get: async (mappingId: string) => {
    const response = await apiClient.get(`/migrations/${mappingId}`);
    return MappingSchema.parse(response.data);
  },

  // `update` is gone (0033 T1): nothing called it, and its parse could never
  // succeed — PUT answers `{id, ...body, updatedAt}`, which has none of the
  // fields the detail schema requires. The 0026 T2 dead-surface precedent
  // applies; when a screen needs to PUT a status, add it back with a schema
  // that mirrors the real response.

  /**
   * Pause a running migration: `status: 'paused'`, the lifecycle word the
   * sync tick skips and the confirm screen resumes from (POST /start). The
   * schema mirrors what PUT actually answers — `{ id, ...body, updatedAt }` —
   * which is why this is not the retired `update` (see the note above).
   */
  /**
   * CHANGE THE EXPORT POLICY ON A MIGRATION THAT IS ALREADY RUNNING
   * (workplan 0125 T3).
   *
   * The call behind the remedy twenty-one of the owner's refused files carry:
   * *"set an export policy on the mapping"*. Until #1004 this route parsed a
   * `sourceConfig` and dropped it, so the sentence named an action the product
   * did not have.
   *
   * Sends ONLY the format, one per kind (workplan 0042 T9), all four named so
   * the single format a migration may also carry decides nothing about them.
   * `UpdateMappingSchema` is a partial, and the route
   * refuses every field `mayRevise` refuses — all of them at once, with the
   * reason each — so a body carrying a `sourceConfig` this panel did not mean
   * to change is a body that gets refused for the wrong reason. The narrowest
   * request that says what was meant.
   *
   * The response schema mirrors what PUT actually answers — `{id, ...body,
   * updatedAt}` — which is why this is not the retired `update` (see the note
   * below). `sourceConfig` comes back because it was sent, not because the
   * route read it from anywhere.
   */
  setNativeFilePolicies: async (
    mappingId: string,
    nativeFilePolicies: Readonly<Record<string, string>>,
  ) => {
    const response = await apiClient.put(`/migrations/${mappingId}`, {
      sourceConfig: { nativeFilePolicies },
    });
    return z
      .object({
        id: z.string(),
        sourceConfig: z.object({ nativeFilePolicies: z.record(z.string(), z.string()) }),
        updatedAt: z.string(),
      })
      .parse(response.data);
  },

  /**
   * CHANGE HOW OFTEN A MIGRATION SYNCS, after it was created (the owner,
   * 2026-09-28).
   *
   * Sends the schedule and nothing else, for the reason the export policy's
   * call does: the route refuses every field `mayRevise` refuses, so a body
   * carrying more than was meant is refused for the wrong reason. The
   * schedule comes back because it was sent; the tick reads it from the row
   * on its next firing.
   */
  setSchedule: async (mappingId: string, schedule: string | null) => {
    // null: Automatic, no schedule of its own (workplan 0157 T7).
    const response = await apiClient.put(`/migrations/${mappingId}`, {
      syncConfig: { schedule },
    });
    return z
      .object({
        id: z.string(),
        syncConfig: z.object({ schedule: z.string().nullable() }),
        updatedAt: z.string(),
      })
      .parse(response.data);
  },

  /**
   * THE PACE THE ORGANISATION'S MIGRATIONS RUN AT (workplan 0157 T5): the
   * least minutes between two passes, 1,440 on Free outside the alpha, and
   * each migration's next pass by it where that is still to come.
   */
  pace: async () => {
    const response = await apiClient.get('/migrations/pace');
    return z
      .object({
        leastMinutesBetweenPasses: z.number(),
        nextPassAt: z.record(z.string(), z.string()),
      })
      .parse(response.data);
  },

  /**
   * A VISIT (workplan 0157 T7): the migration's page was opened, so one with
   * no schedule of its own looks every hour again, for 14 days. The server
   * moves it at most once an hour, so the page sends it each time it opens.
   * The answer names the slower step the visit ended, once said by the
   * morning mail, or null: anything else reads as null, and the page says
   * nothing.
   */
  recordVisit: async (mappingId: string): Promise<{ broughtBackFrom: 'six-hourly' | 'daily' | null }> => {
    const response = await apiClient.post(`/migrations/${mappingId}/visit`);
    const from = (response.data as { broughtBackFrom?: unknown } | undefined)?.broughtBackFrom;
    return { broughtBackFrom: from === 'six-hourly' || from === 'daily' ? from : null };
  },

  /**
   * *Keep* (terms §8; workplan 0189 T21): the one-click answer to the question
   * whether to keep a migration in which nothing is left to do, or finish it.
   * `askedAgainFrom` is the day it is asked again, or null where the server
   * knows none: something is left to do in it, so only a year without a choice
   * asks. `kept` is false where it was answered before this press.
   */
  keep: async (mappingId: string): Promise<{ kept: boolean; askedAgainFrom: string | null }> => {
    const response = await apiClient.post(`/migrations/${mappingId}/kept`);
    const { kept, askedAgainFrom: from } = (response.data ?? {}) as { kept?: unknown; askedAgainFrom?: unknown };
    return { kept: kept === true, askedAgainFrom: typeof from === 'string' ? from : null };
  },

  /**
   * RENAME A MIGRATION (0153 open question 5, item 4: *Rename* on the
   * migration page, the owner's choice of 2026-10-04).
   *
   * Sends the name and nothing else, for the reason the schedule's call does.
   * The route stores it trimmed and refuses one of spaces, so what comes back
   * is what was sent, and the page reads the stored name on its next read.
   */
  rename: async (mappingId: string, name: string) => {
    const response = await apiClient.put(`/migrations/${mappingId}`, { name });
    return z.object({ id: z.string(), name: z.string(), updatedAt: z.string() }).parse(response.data);
  },

  /**
   * ADD ONE DATA TYPE TO A MIGRATION THAT ALREADY EXISTS (workplan 0125 T6).
   *
   * Accepted exactly when the detail's `kindChoices` calls it addable; any
   * other answer is a 409 `kind_refused` whose `message` says why, and the
   * caller shows that sentence rather than its own guess.
   */
  addDomain: async (mappingId: string, domain: string) => {
    const response = await apiClient.post(`/migrations/${mappingId}/domains`, { domain });
    return z
      .object({ id: z.string(), added: DomainEnum, domains: z.array(DomainEnum) })
      .parse(response.data);
  },

  /**
   * COPY EVERYTHING (workplan 0170 §5.3): a migration of only the last 90
   * days is broadened to everything. One way only: nothing turns a migration
   * of everything back into one of 90 days. Sends the one field, for the
   * reason the schedule's call does; the next pass copies the older items,
   * and what is already there stays.
   */
  copyEverything: async (mappingId: string) => {
    const response = await apiClient.put(`/migrations/${mappingId}`, { recentOnly: false });
    return z.object({ id: z.string(), updatedAt: z.string() }).parse(response.data);
  },

  /**
   * WHICH OF SOMEBODY ELSE'S CALENDARS ARE COPIED ANYWAY (workplan 0171 T6).
   *
   * The whole choice, every time: the chosen calendars by their path, or
   * `'all'` for an account whose calendars this page is not told the names of.
   * Nothing else goes with it, for the reason the schedule's call gives, and
   * the count a page shows follows the choice when it is read again.
   */
  setCalendarsCopiedAnyway: async (mappingId: string, copyNotOwned: 'all' | ReadonlyArray<string>) => {
    const response = await apiClient.put(`/migrations/${mappingId}`, { calendars: { copyNotOwned } });
    return z.object({ id: z.string() }).parse(response.data);
  },

  pause: async (mappingId: string) => {
    const response = await apiClient.put(`/migrations/${mappingId}`, { status: 'paused' });
    return z
      .object({ id: z.string(), status: z.string(), updatedAt: z.string() })
      .parse(response.data);
  },

  delete: async (mappingId: string) => {
    await apiClient.delete(`/migrations/${mappingId}`);
  },

  triggerSync: async (mappingId: string, type: 'full' | 'delta', forceFullScan = false) => {
    const response = await apiClient.post(`/migrations/${mappingId}/sync`, {
      type,
      forceFullScan,
    });
    return response.data;
  },

  /**
   * Enqueue cutover PREPARATION: final delta sync + the verification gate. On a
   * PASS the mapping becomes READY_FOR_CUTOVER and waits for operator approval —
   * this does not execute the cutover, so there is no grace-period option.
   */
  triggerCutover: async (mappingId: string, options: {
    skipFinalSync?: boolean;
    skipVerification?: boolean;
  }) => {
    const response = await apiClient.post(`/migrations/${mappingId}/cutover`, options);
    return response.data;
  },

};

/** One step of a provider setup checklist, with what the owner has said (0061). */
export interface SetupStepStatusDto {
  step: {
    key: string;
    titleKey: string;
    detailKey: string;
    yieldsKey?: string;
    needsAnotherPerson?: boolean;
  };
  state: 'open' | 'done' | 'skipped';
  decidedBy?: string;
  decidedAt?: string;
}

export interface SetupChecklist {
  side: 'source' | 'target';
  provider: string;
  steps: SetupStepStatusDto[];
  progress: {
    total: number;
    done: number;
    skipped: number;
    open: number;
    /** Open steps needing an administrator — why a setup is stuck. */
    blockedOnOthers: number;
    complete: boolean;
  };
}

export const setupApi = {
  /**
   * The platform-side prerequisites for one provider, and how far they have
   * got. Per tenant, so a colleague sees the same progress — the point of
   * persisting it at all.
   */
  get: async (side: 'source' | 'target', provider: string): Promise<SetupChecklist> => {
    const response = await apiClient.get(`/setup/${side}/${encodeURIComponent(provider)}`);
    return response.data as SetupChecklist;
  },
  /** Tick, un-tick or skip one step. Answers the refreshed checklist. */
  setStep: async (
    side: 'source' | 'target',
    provider: string,
    stepKey: string,
    state: 'open' | 'done' | 'skipped',
  ): Promise<SetupChecklist> => {
    const response = await apiClient.put(
      `/setup/${side}/${encodeURIComponent(provider)}/${encodeURIComponent(stepKey)}`,
      { state },
    );
    return response.data as SetupChecklist;
  },
};

/**
 * One standing failure of a migration that signs in with a connection
 * (workplan 0094 T5): the category, never the prose — `lastError` lives on
 * the migration's own page.
 */
export interface StandingFailure {
  mappingId: string;
  mappingName: string | null;
  category: FailureCategory;
  /** The domains this category stands on. */
  domains: DiscoveryDomain[];
  /** When the newest of those rows last changed — ISO. */
  asOf: string;
  /**
   * Which side the pass named (0094 T5, second slice): set when this entry is
   * on this connection because the failure happened here; null when the pass
   * could not tell and the entry is on both cards. Absent on a server that
   * predates it, which reads the same as null.
   */
  side?: FailureSide | null;
}

/** A stored source or target connection (workplan 0062). Never carries secrets. */
export interface ConnectionSummary {
  id: string;
  role: 'source' | 'target';
  kind: string;
  displayName: string;
  status: 'connected' | 'error' | 'revoked';
  /**
   * Managed only (workplan 0174 §8.2): a password account saved for a person,
   * waiting for them to type its password on their grant link's page. Not an
   * error, and nothing to Test until they have.
   */
  waitingFor?: { personId: string; name: string };
  /**
   * Managed only (workplan 0174 §4.3, D6): a destination the person connected
   * themselves through their link. The rotation door refuses a new password
   * on it, so the page offers none and says why.
   */
  connectedBy?: { personId: string; name: string };
  /**
   * Managed only (0174 §8.2, 2026-11-25): a Google, Microsoft or Dropbox
   * account saved for a person, whose sign-in is on their migrations and not
   * on this row. `waitingFor` or `connectedBy` says which; the row's own
   * status says nothing until a Test measured through their sign-in.
   */
  signInOnMigrations?: true;
  createdAt: string;
  /** How many mailboxes depend on it — whether re-testing this matters. */
  /**
   * How many MIGRATIONS use this connection — not how many mailbox rows it
   * has. It counted the latter until 2026-09-12, under the old name
   * `usedByMailboxes`, which is how a connection no mapping referenced came
   * to say "1 migration(s) use this".
   */
  usedByMigrations: number;
  /**
   * The NON-SECRET values this connection already holds, keyed the way the
   * form keys them (workplan 0078). Built server-side from `connection.config`
   * alone and filtered through the credential descriptor — a secret can never
   * appear here, so a rotation can be prefilled without the encrypted record
   * ever being opened.
   */
  knownValues?: Record<string, string>;
  /**
   * What this account is saved as (2026-12-24, workplan 0108 T8 (e)): the
   * address or login its *Reconnect* panel compares with and can put right, as
   * `username` (Box's as `userId`), and the `tenantId` where its settings hold
   * one. Never a secret. Absent on a row a person fills, or filled, through
   * their link, and on a server that predates it.
   */
  savedAs?: Record<string, string>;
  /**
   * What the LAST test measured this account can carry (0106 T2) — the
   * stored record, so the list shows badges without anybody pressing Test.
   * Null/absent = never qualified (an older row, or a kind qualification
   * does not cover): absence of measurement, never "no".
   */
  qualification?: TestConnectionResult['qualification'] | null;
  /** When the row (and so the qualification) last changed. */
  updatedAt?: string;
  /**
   * What is standing against this connection (workplan 0094 T5): the
   * categorised failure of every migration that signs in with it, one entry
   * per migration and category, latest first. Both sides of a migration
   * carry it — the category does not say which side failed. Absent on a
   * server that predates it; empty when nothing stands.
   */
  standingFailures?: StandingFailure[];
}

/**
 * What happened to the credential at the PROVIDER when we let go of our copy
 * (workplan 0085 T4a's vocabulary, now on the everyday delete too). Only
 * `revoked` means the grant is dead; `failed` means the person must withdraw
 * it themselves; `unsupported` means the provider offers no revocation we can
 * call and `reason` says so; `no_credential` means nothing was stored.
 */
export interface RevocationOutcome {
  kind: string;
  status: 'revoked' | 'failed' | 'unsupported' | 'no_credential';
  reason?: string;
}

/**
 * The answer to a rotation: the probe's, whether the credentials were
 * replaced, and, once they were, what happened to the migrations that were
 * failing on this connection (2026-11-15). The server pressed *Sync now* for
 * each one standing against it for a cause a person had to fix: `resumed`
 * lists those whose pass started, `notResumed` those a gate refused (an
 * operator hold, Free's pace, a paused migration, a withdrawn grant), with the
 * refusal's code as `error` and its English sentence as `reason`, or
 * `press_failed` with a reference. Both absent on a rotation that stored
 * nothing, on an older server, and where the server could not read which
 * migrations were failing; empty when none was.
 */
export interface RotationResult extends TestConnectionResult {
  rotated: boolean;
  resumed?: Array<{ mappingId: string; runId: string }>;
  notResumed?: Array<{ mappingId: string; error: string; reason: string }>;
}

/** The answer to a delete that went through. */
export interface ConnectionDeleted {
  deleted: true;
  id: string;
  displayName?: string;
  revocation: RevocationOutcome;
}

/**
 * The answer to Disconnect Cirrux Drive (workplan 0160): `removed` is false
 * when the account stored no sign-in, which is no failure; `revocation` is
 * what happened at Cirrux, never `revoked`.
 */
export interface CirruxDriveDisconnected {
  connectionId: string;
  removed: boolean;
  revocation: RevocationOutcome;
}

export const connectionsApi = {
  /**
   * Add a connection without creating a mapping. Which fields to send comes
   * from the shared descriptor (`credentialFieldsFor`), so the form and the
   * server cannot disagree about what a provider needs.
   */
  add: async (payload: {
    role: 'source' | 'target';
    type: string;
    displayName: string;
    values: Record<string, string>;
  }): Promise<TestConnectionResult & { id: string }> => {
    const response = await apiClient.post('/connections', payload);
    return response.data as TestConnectionResult & { id: string };
  },
  /**
   * Save a password account FOR A PERSON, by its server and account alone
   * (workplan 0174 §8.2): they type its password on their grant link's page.
   * Nothing is probed, so the answer is only the row's id.
   */
  addForPerson: async (payload: {
    role: 'source' | 'target';
    type: string;
    displayName: string;
    values: Record<string, string>;
    forPerson: string;
  }): Promise<{ id: string }> => {
    const response = await apiClient.post('/connections', payload);
    return { id: (response.data as { id: string }).id };
  },
  /**
   * Replace a connection's credentials in place. Probed first; `rotated:false`
   * means the probe failed and the OLD credentials were kept. Once stored, the
   * migrations failing on it carry on at once (`RotationResult`).
   */
  rotate: async (
    id: string,
    values: Record<string, string>,
  ): Promise<RotationResult> => {
    const response = await apiClient.put(
      `/connections/${encodeURIComponent(id)}/credentials`,
      { values },
    );
    return response.data as RotationResult;
  },
  /**
   * Delete a connection. The server REFUSES while anything uses it, because
   * mailbox rows cascade and would take the migration ledger with them; the
   * refusal names which migrations, so it is actionable.
   *
   * Since 2026-09-20 a delete that goes through also revokes the grant at the
   * provider where one can be revoked, and answers with what happened — the
   * page says it, because a deleted copy of a live grant is not a revoked
   * grant. `null` is an older server that still answers 204 and says nothing.
   */
  remove: async (id: string): Promise<ConnectionDeleted | null> => {
    const response = await apiClient.delete(`/connections/${encodeURIComponent(id)}`);
    const data = response.data as ConnectionDeleted | undefined | '';
    return response.status === 200 && data && typeof data === 'object' && 'revocation' in data ? data : null;
  },
  list: async (): Promise<ConnectionSummary[]> => {
    const response = await apiClient.get('/connections');
    return (response.data as { connections: ConnectionSummary[] }).connections;
  },
  /**
   * Probe a stored connection now, through the same builders a pass uses. A
   * provider refusal comes back as `{ok:false, reason}` in its own words.
   */
  test: async (id: string): Promise<TestConnectionResult> => {
    const response = await apiClient.post(`/connections/${encodeURIComponent(id)}/test`);
    return response.data as TestConnectionResult;
  },
  /**
   * The folders a saved account's migration may start from (0153 open
   * question 5, item 4): Google's shared drives and the folders shared with
   * the account, or Dropbox's shared folders, from the stored sign-in. Read
   * only. A provider's refusal comes back as `{ok:false, reason}` in its own
   * words; where one of Google's two lists is refused, `refused` says why
   * beside the other.
   */
  folders: async (id: string): Promise<FolderListing> => {
    const response = await apiClient.get(`/connections/${encodeURIComponent(id)}/folders`);
    return FolderListingSchema.parse(response.data);
  },
};

/** One folder the browse lists: a value to start from, unless it cannot be chosen. */
const ListedFolderSchema = z.object({
  value: z.string().optional(),
  name: z.string(),
  kind: z.enum(['shared-drive', 'shared-folder']),
  owner: z.string().optional(),
});
export type ListedFolder = z.infer<typeof ListedFolderSchema>;

const FolderListingSchema = z.union([
  z.object({
    ok: z.literal(true),
    key: z.enum(['rootFolderId', 'rootPath']),
    folders: z.array(ListedFolderSchema),
    refused: z.string().optional(),
  }),
  z.object({ ok: z.literal(false), reason: z.string() }),
]);
export type FolderListing = z.infer<typeof FolderListingSchema>;
