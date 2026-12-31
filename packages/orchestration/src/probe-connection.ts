// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Prove a connection before anything is created (workplan 0046).
 *
 * The docs keep ending with "one read-only command that proves the
 * credentials" — and a managed operator has no shell to run it in. This module
 * is that command as a function: build the connector EXACTLY the way a sync
 * pass would (the same builders, the same credential vocabulary), ask it the
 * cheapest read-only question it answers (`listFolders`), and report the
 * outcome in the same words a pass would fail with.
 *
 * WHAT A PASSED PROBE MEANS, precisely: the credentials as typed reach the
 * provider, authenticate, and can enumerate collections. It deliberately runs
 * on the SHAPES THE CREATE ROUTE WOULD STORE — config blob and credential
 * record — so "test passed, create, first pass fails" cannot be caused by the
 * probe testing something other than what was saved.
 *
 * READ-ONLY BY CONSTRUCTION: every connector consulted here is a SOURCE-class
 * connector (including for target probes — a CalDAV target is probed with the
 * CalDAV source's PROPFIND against the target URL), and `listFolders` writes
 * nothing anywhere.
 */

import {
  appleAuthRefusal,
  guideOf,
  isCredentialRefusal,
  isProviderAccountKind,
  loginWasRefused,
  mailLoginOf,
  microsoftFaceScope,
  REFUSED_LOGIN,
  whatHappened,
  type BilingualRefusal,
  type GuideHandle,
  type ProviderClientEnv,
  type WhatHappenedAnswer,
  type WizardTargetType,
} from '@openmig/shared';
import { withDeploymentApplication } from './deployment-application.ts';
import {
  MICROSOFT_ACCOUNT_KIND,
  MICROSOFT_FACE_UNIT,
  listMicrosoftFace,
  microsoftFaceSource,
  microsoftFacesInProbeOrder,
  readMicrosoftGrant,
} from './microsoft-account-test.ts';
import type { MicrosoftFaceSourceBuilder } from './microsoft-account-test.ts';
import type { ArchiveSource, SourceConfig, ProbeOutcome, ProbeUnit } from '@openmig/shared';
import { parseArchiveSource } from '@openmig/shared';
import { ArchiveUnreadable } from '@openmig/core/archive-reader';
import { isTemporaryFailure, plainFailureText, providerAnswerFromError, type PlainFailure } from '@openmig/shared';
import { tenantFetch } from '@openmig/shared/reachable-host';
import { watchTlsVersions } from '@openmig/shared/tls-versions-seen';
import { Allowance, MOST_A_TEST_READS } from '@openmig/shared/what-an-answer-may-take';
import { tlsOlderThanWeAcceptIn, type TlsVersionSeen } from '@openmig/shared';
import { ARCHIVE_CONNECTION_KIND, archiveReaderForLocation } from './archive-source-factory.ts';
import { CalDAVSource, CarddavSource, DropboxFileSource, WebdavFileSource } from '@openmig/connectors';
import { measureTargetScheduling } from './target-scheduling.ts';
import type { SchedulingVerdict } from './target-scheduling.ts';

// The verdict's own module holds the recorder too; re-exported here so the
// probe's consumers keep one import site for everything a test result carries.
export {
  CALENDAR_TARGET_SCHEDULING_ACTION,
  measureTargetScheduling,
  schedulingRecorder,
} from './target-scheduling.ts';
export type { SchedulingVerdict } from './target-scheduling.ts';
import { buildImapSourceFrom } from './mail-source-factory.ts';
import {
  buildCalendarSourceFromConnection,
  buildContactSourceFromConnection,
  buildFileSourceFromConnection,
  buildSourceConnectorFromCredentials,
} from './build-deps-from-mapping.ts';
import { GMAIL_CONNECTION_KIND, STORED_GMAIL_CREDENTIAL_NAMES, buildGmailSourceFrom } from './gmail-source-factory.ts';
import {
  DROPBOX_CONNECTION_KIND,
  STORED_DROPBOX_CREDENTIAL_NAMES,
  buildDropboxSourceFrom,
} from './dropbox-source-factory.ts';
import { BOX_CONNECTION_KIND } from './box-source-factory.ts';
import {
  GOOGLE_DRIVE_CONNECTION_KIND,
  STORED_GOOGLE_CREDENTIAL_NAMES,
  buildGoogleDriveSourceFrom,
} from './drive-source-factory.ts';
import {
  GOOGLE_ACCOUNT_CONNECTION_KIND,
  GOOGLE_CALENDAR_CONNECTION_KIND,
  GOOGLE_CONTACTS_CONNECTION_KIND,
  STORED_GOOGLE_DAV_CREDENTIAL_NAMES,
  buildGoogleCalendarDavSourceFrom,
  buildGoogleContactsDavSourceFrom,
} from './google-dav-source-factory.ts';
import { davEndpointFromCreds } from './dav-endpoint.ts';
import {
  GOOGLE_FACE_UNIT,
  googleFaceListable,
  googleFacesInProbeOrder,
  googleGrantCarries,
  readGoogleGrant,
  type GoogleGrantDomain,
  topOf,
} from './account-qualification.ts';

/**
 * WHAT A TEST'S CONNECTIONS USED (workplan 0185 T2; ADR-0037 decision 5):
 * each host its connections reached, by the name they were asked for, and the
 * TLS version they used, `null` for one without TLS. Every kind of server, a
 * customer's own included. `withProbeDeadline` sets it on every probe; a
 * caller that does more work for the same Test (the qualification) adds what
 * that work saw.
 */
type TlsSeen = { readonly tls?: readonly TlsVersionSeen[] };

/**
 * One probe's outcome. Never a throw for a provider-side failure: "your
 * password is wrong" is an ANSWER the person asked for, not an error, and it
 * arrives verbatim — the same sentence a sync pass would have failed with,
 * shown before anything was created instead of after (rule 9).
 */
export type ProbeResult = TlsSeen &
  (
  | {
      readonly ok: true;
      readonly detail: string;
      readonly outcome: ProbeOutcome;
      /**
       * DAV targets only (0105 T0): what this target will DO with the
       * calendar objects a migration writes — measured by one OPTIONS
       * request, never assumed. Absent on every other probe.
       */
      readonly scheduling?: SchedulingVerdict;
    }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly outcome: ProbeOutcome;
      /**
       * WHAT HAPPENED, IN PARTS, when the probe reached a host the tester typed
       * (workplan 0136 T3): a DAV, IMAP or JMAP server's status and its words
       * only when they came as an error document we know, or a socket failure
       * by its category. Here `reason` above is the full text and still holds
       * the remote's bytes. The managed API answers from these parts instead,
       * logs `reason` under a reference, and keeps the parts on its answer with
       * that reference, so a screen says them in its reader's language. Absent
       * for a provider's fixed hosts, whose words render verbatim (workplan
       * 0080), and for every refusal of ours.
       */
      readonly said?: WhatHappenedAnswer;
      /**
       * WHAT A PROVIDER'S OWN SERVICE ANSWERED, IN PARTS (2026-11-25): its
       * status and recognised error words, never its body. `reason` is its
       * English; a screen says it in its reader's language. Set for a
       * provider's published service (Google, Microsoft, Dropbox, Box,
       * Apple) when the failure carried an HTTP status.
       */
      readonly plain?: PlainFailure;
      /**
       * The section of a served guide that says the rest (workplan 0148 T7):
       * a refusal of ours carries it on its pair, and an error whose words are
       * the provider's with ours added may carry one (`guidedError`). Beside
       * the words, never in them: a screen draws the link in its reader's
       * language. Absent where no guide has more.
       */
      readonly guide?: GuideHandle;
      /**
       * THE SERVER REFUSED THE LOGIN ITSELF (workplan 0174 §5.4, D4): an
       * IMAP `NO` to LOGIN, an HTTP 401, Apple refusing an Apple Account
       * password. Set only when the refusal says so; a server that did not
       * answer, a certificate, a 404 or a timeout never carries it. A person's
       * grant link counts a try only for this, so a down server cannot lock
       * anybody out. A member's own Test says it plainly before the server's
       * words (`REFUSED_LOGIN`, 2026-12-23).
       */
      readonly refusedLogin?: true;
    }
  );

/** A refusal we wrote, with the guide its pair carries. */
function refusedByUs(refusal: BilingualRefusal): Extract<ProbeResult, { ok: false }> {
  return {
    ok: false,
    reason: refusal.en,
    outcome: { code: 'credentialsRefused', refusal },
    ...(refusal.guide === undefined ? {} : { guide: refusal.guide }),
  };
}

/** The English `detail` for a successful listing — the fallback, not the UI. */
function connectedDetail(count: number, unit: ProbeUnit, floor = false): string {
  const noun =
    unit === 'addressBook' ? 'address book' : unit === 'collection' ? 'collection' : unit;
  return `Connected. ${floor ? 'At least ' : ''}${count} ${noun}${count === 1 ? '' : 's'} visible.`;
}

/** Anything with the one question every source answers. */
interface Listable {
  listFolders(): Promise<ReadonlyArray<unknown>>;
}

/** A listing that stops at a cap: past it the count is a floor, and says so. */
interface BoundedListable {
  listTopLevelFolders(): Promise<{ folders: ReadonlyArray<unknown>; truncated: boolean }>;
}

/**
 * HOW LONG A PROBE MAY TAKE before the answer is "it did not answer"
 * (2026-09-02). The web client gives up at 30 s; this leaves the door room
 * to write the row and answer. The work in flight ends with it (2026-12-23):
 * the connections it still has open to a typed host are closed, where they
 * went on being read behind the answer for as long as the server sent.
 */
export const PROBE_DEADLINE_MS = 20_000;

function timedOut(ms: number): ProbeResult {
  const seconds = Math.round(ms / 1000);
  return {
    ok: false,
    reason:
      `The test did not answer within ${seconds} seconds. The connection is kept; test it ` +
      'again later, or give it a narrower root folder.',
    outcome: { code: 'timedOut', seconds },
  };
}

/**
 * Run one probe under the deadline: the first of the two answers wins. Either
 * way it says the TLS version each of the probe's connections used, so far
 * (workplan 0185 T2).
 *
 * And within an allowance of its own (`what-an-answer-may-take.ts`), which
 * the deadline ends, and which in the managed API is also how much of a typed
 * host's answers it reads.
 */
export function withProbeDeadline(
  run: () => Promise<ProbeResult>,
  ms = PROBE_DEADLINE_MS,
): Promise<ProbeResult> {
  return new Promise<ProbeResult>((resolve) => {
    const allowance = new Allowance({ bytes: MOST_A_TEST_READS });
    const watched = watchTlsVersions(() => allowance.run(run));
    const timer = setTimeout(() => {
      resolve({ ...timedOut(ms), tls: watched.seen() });
      allowance.end();
    }, ms);
    watched.done.then(
      (result) => {
        clearTimeout(timer);
        resolve({ ...result, tls: watched.seen() });
        allowance.end();
      },
      (err: unknown) => {
        clearTimeout(timer);
        resolve({ ...providerRefused(err), tls: watched.seen() });
        allowance.end();
      },
    );
  });
}

/**
 * A NAMED PROVIDER BELOW TLS 1.3 (workplan 0185 T2): our sentence and its
 * Dutch, never the provider's words or a network fault, wherever under the
 * error it sits.
 */
function olderThanWeAccept(err: unknown): Extract<ProbeResult, { ok: false }> | undefined {
  const refusal = tlsOlderThanWeAcceptIn(err);
  if (refusal === undefined) return undefined;
  return {
    ok: false,
    reason: refusal.reason,
    outcome: {
      code: 'tlsOlderThanWeAccept',
      provider: refusal.provider,
      reason: refusal.reason,
      reasonNl: refusal.reasonNl,
    },
  };
}

/**
 * A refusal, labelled with WHOSE it is.
 *
 * Two very different things reach this catch. A provider's error —
 * `invalid_client` from Dropbox — is theirs, and the whole point of 0080 is
 * that it renders verbatim. A credential refusal thrown by one of our own
 * source factories is OURS, and mislabelling it as the provider's is why it
 * stayed English in a Dutch UI: the render-verbatim rule was being applied to
 * a sentence we wrote (workplan 0083).
 *
 * `reason` is the English either way, so nothing that only knows about
 * `reason` changes.
 */
/**
 * The provider whose own published service a kind reaches, by the name people
 * know it by, or undefined for an address somebody typed.
 */
function publishedProviderOf(kind: string | undefined): string | undefined {
  switch (kind) {
    case GOOGLE_ACCOUNT_CONNECTION_KIND:
    case GMAIL_CONNECTION_KIND:
    case GOOGLE_CALENDAR_CONNECTION_KIND:
    case GOOGLE_CONTACTS_CONNECTION_KIND:
    case GOOGLE_DRIVE_CONNECTION_KIND:
      return 'Google';
    case MICROSOFT_ACCOUNT_KIND:
    case 'o365':
      return 'Microsoft';
    case DROPBOX_CONNECTION_KIND:
      return 'Dropbox';
    case BOX_CONNECTION_KIND:
      return 'Box';
    case 'apple':
      return 'Apple';
    default:
      return undefined;
  }
}

/** A failure at a provider's own service, said from its parts (2026-11-25). */
function providerAnswered(plain: PlainFailure): ProbeResult {
  return {
    ok: false,
    reason: plainFailureText(plain).en,
    outcome: !isTemporaryFailure(plain)
      ? { code: 'providerRefused' }
      : plain.kind === 'answered'
        ? { code: 'providerTemporary', status: plain.status }
        // Nothing answered at all (the network): temporary, with no status.
        : { code: 'providerTemporary' },
    plain,
  };
}

function providerRefused(err: unknown, kind?: string, typedHost = false): ProbeResult {
  if (isCredentialRefusal(err)) return refusedByUs(err.refusal);
  const belowTheFloor = olderThanWeAccept(err);
  if (belowTheFloor !== undefined) return belowTheFloor;
  // A THIRD CASE, between the two above (workplan 0115 T5): the provider's
  // error IS theirs, and we still know what it means better than they said it.
  // Apple refuses an Apple Account password over IMAP and DAV by design, and
  // says `AUTHENTICATIONFAILED` — which, rendered verbatim, tells a person
  // their password is wrong when it is merely the wrong kind of password.
  // Answering with our own bilingual sentence puts it on the same path as
  // every refusal we author, so the Dutch and the appliance come free.
  const text = err instanceof Error ? err.message : String(err);
  const known = kind ? appleAuthRefusal(kind, text) : undefined;
  // Apple refusing the password it was given is a refused login (0174 D4).
  if (known) return { ...refusedByUs(known), refusedLogin: true };
  const guide = guideOf(err);
  // A provider's own service: its status and its error words, never its body
  // (2026-11-25, a Google 502 page printed whole on the Accounts page).
  const provider = typedHost ? undefined : publishedProviderOf(kind);
  const plain = provider === undefined ? undefined : providerAnswerFromError(err, provider);
  if (plain) {
    return {
      ...providerAnswered(plain),
      ...(loginWasRefused(err) ? { refusedLogin: true as const } : {}),
      ...(guide === undefined ? {} : { guide }),
    };
  }
  return {
    ok: false,
    reason: text,
    outcome: { code: 'providerRefused' },
    ...(loginWasRefused(err) ? { refusedLogin: true as const } : {}),
    ...(typedHost ? { said: whatHappened(err) } : {}),
    ...(guide === undefined ? {} : { guide }),
  };
}

async function probeListable(
  build: () => Listable,
  unit: ProbeUnit,
  /** The connection kind, so a refusal we can say better than the provider is
   *  recognised — see `providerRefused` (workplan 0115 T5). */
  kind?: string,
  /** The host is one the tester typed, so a refusal carries its parts (0136 T3). */
  typedHost = false,
): Promise<ProbeResult> {
  try {
    const folders = await build().listFolders();
    return {
      ok: true,
      detail: connectedDetail(folders.length, unit),
      outcome: { code: 'connected', count: folders.length, unit },
    };
  } catch (err) {
    return providerRefused(err, kind, typedHost);
  }
}

async function probeBounded(
  build: () => BoundedListable,
  unit: ProbeUnit,
  kind?: string,
  /** As `probeListable`'s: the host is one the tester typed. */
  typedHost = false,
): Promise<ProbeResult> {
  try {
    const { folders, truncated } = await build().listTopLevelFolders();
    return {
      ok: true,
      detail: connectedDetail(folders.length, unit, truncated),
      outcome: {
        code: 'connected',
        count: folders.length,
        unit,
        ...(truncated ? { floor: true } : {}),
      },
    };
  } catch (err) {
    return providerRefused(err, kind, typedHost);
  }
}

/**
 * The Microsoft account's headline: one face, the first the grant carries,
 * listed with the builder a pass uses (`microsoft-account-test.ts` has the
 * reasoning). A grant that cannot be read falls to the calendar, whose
 * builder then refuses in the stored vocabulary — a credential refusal, ours,
 * and never the `noProbe` gap this arm replaced.
 */
async function probeMicrosoftAccount(
  config: Record<string, unknown>,
  creds: Record<string, string>,
  deps: ProbeDeps,
): Promise<ProbeResult> {
  const faces = microsoftFacesInProbeOrder();
  const grant = await readMicrosoftGrant(
    creds,
    deps.microsoftTokenEndpoint === undefined ? {} : { tokenEndpoint: deps.microsoftTokenEndpoint },
  );
  if (!grant.ok) {
    // AN UNREADABLE GRANT IS THE ANSWER, not a reason to try a face anyway.
    // This used to fall back to the calendar with whatever the row held, and
    // the first live Test (2026-09-06) showed what that buys: a row with the
    // deployment's pair filled in and no token was built on the application
    // flow, and the person read MSAL's `missing_tenant_id_error` — a sentence
    // about a tenant, for a token that was never stored. The read already
    // knows what is wrong, in our words when the fault is ours (a stored
    // field missing) and in Microsoft's when it is theirs (the exchange
    // refused), so that is what the Test says.
    if (grant.belowTheFloor !== undefined) return olderThanWeAccept(grant.belowTheFloor)!;
    return grant.refusal
      ? refusedByUs(grant.refusal)
      : grant.plain
        ? providerAnswered(grant.plain)
        : { ok: false, reason: grant.reason, outcome: { code: 'providerRefused' } };
  }
  const carried = faces.find((face) => {
    const scope = microsoftFaceScope(face);
    return scope !== undefined && grant.granted.has(scope);
  });
  const face = carried ?? faces[0]!;
  const unit = MICROSOFT_FACE_UNIT[face];
  try {
    const source = (deps.microsoftFaceSource ?? microsoftFaceSource)(face, config, creds);
    const { count, floor } = await listMicrosoftFace(source);
    return {
      ok: true,
      detail: connectedDetail(count, unit, floor),
      outcome: { code: 'connected', count, unit, ...(floor ? { floor: true } : {}) },
    };
  } catch (err) {
    return providerRefused(err, MICROSOFT_ACCOUNT_KIND);
  }
}

/**
 * The Google account's headline: one face, the first the grant carries, in
 * `googleFacesInProbeOrder` (0126 T3). Microsoft's shape (`probeMicrosoftAccount`)
 * with one difference, kept on purpose: a grant that cannot be read — a
 * service-account key, a stored field missing, a refused exchange — falls to
 * the calendar face, as every Google Test did before. Its builder then refuses
 * in the stored vocabulary, which is the answer those cases already had.
 */
async function probeGoogleAccount(
  user: string,
  config: Record<string, unknown>,
  creds: Record<string, string>,
  deps: ProbeDeps,
): Promise<ProbeResult> {
  const faces = googleFacesInProbeOrder();
  const grant = await readGoogleGrant(creds, deps.googleTokenEndpoint);
  // Google below TLS 1.3 (workplan 0185 T2): said now, as the face would only say it again.
  if (!grant.ok && grant.belowTheFloor !== undefined) return olderThanWeAccept(grant.belowTheFloor)!;
  const face: GoogleGrantDomain = grant.ok
    ? (faces.find((f) => googleGrantCarries(f, grant.granted)) ?? 'calendar')
    : 'calendar';
  const build = deps.googleFaceSource ?? googleFaceListable;
  return probeListable(() => build(face, user, creds, config), GOOGLE_FACE_UNIT[face], GOOGLE_ACCOUNT_CONNECTION_KIND);
}

/**
 * Open an export archive far enough to count it, and NEVER answer "empty"
 * for an archive that could not be opened (workplan 0116 T1, §1).
 *
 * That distinction is the whole of this function. A truncated download, a part
 * the person never fetched, a `.tgz` where a `.zip` was expected — these are
 * the COMMON case for a multi-gigabyte export, not the exception, and every
 * one of them produces "we could not open this", which reaches the surfaces
 * as `unknown` with the reason. (A path that points at the `.zip` itself is
 * not one of them since 0116 D7's second slice: the reader opens it in place.) An `ok: true,
 * count: 0` would reach them as a measured **no**: *you have no photos*. To
 * somebody who waited a week for a 25 GB download that is the most alarming
 * sentence this product could say, and the one they can do least about.
 *
 * `providerRefused` is the shape used for the failure because it renders the
 * reason verbatim, which is right here: `ArchiveUnreadable.reason` is OUR
 * sentence about OUR file, so there is no provider text to prefer over it.
 */
async function probeArchive(config: Record<string, unknown>): Promise<ProbeResult> {
  let source: ArchiveSource;
  try {
    // Through the shared parser, so an archive the appliance's mapping file
    // would refuse is not one a probe reports as fine (hard rule 5). A stored
    // row cannot normally fail this — the create door parsed it too — but a
    // hand-edited config can, and it must fail HERE rather than inside a
    // reader that would blame the archive.
    source = parseArchiveSource(config);
  } catch (err) {
    return providerRefused(err);
  }
  if (source.where === 'target') {
    // INSIDE THE MIGRATION'S OWN FILE TARGET (0116 T4, the relay), which a
    // connection test does not have: a connection is tested before any
    // migration names where it writes. Answered here rather than by trying
    // and failing, because trying would look on this machine's disk and come
    // back "not found" — a sentence about the person's export, for a
    // condition that is entirely ours and entirely temporary.
    //
    // `ok: false` is UNKNOWN, not a refusal, on the `timedOut` precedent: the
    // connection is kept and nothing about it is wrong. The owner's answer of
    // 2026-09-20 is what it says — the counts come at the preflight.
    return {
      ok: false,
      reason:
        'This export is in the file target of the migration that will read it, so there is ' +
        'nothing to test from here yet. Its contents are counted at the preflight, once a ' +
        'migration names where it writes.',
      outcome: { code: 'countedAtPreflight' },
    };
  }
  const reader = archiveReaderForLocation(source);
  if (!reader) {
    return {
      ok: false,
      reason:
        `No reader exists for a '${source.provider}' archive. This is a wiring gap, not a ` +
        'problem with your export.',
      outcome: { code: 'noProbe', kind: `archive:${source.provider}` },
    };
  }
  let handle;
  try {
    // The location whole (0171 T2), so the part count reaches the reader.
    handle = await reader.open(source);
  } catch (err) {
    // Fewer parts than the person counted: ours, with both numbers, so a
    // screen says it in its reader's language (0171 T2). The English stays
    // the reason.
    if (err instanceof ArchiveUnreadable && err.fewerParts !== undefined) {
      return { ok: false, reason: err.reason, outcome: { code: 'fewerParts', ...err.fewerParts } };
    }
    return providerRefused(err);
  }
  try {
    const summary = await reader.summary(handle);
    return {
      ok: true,
      detail: connectedDetail(summary.folders, 'folder'),
      outcome: { code: 'connected', count: summary.folders, unit: 'folder' },
    };
  } catch (err) {
    return providerRefused(err);
  } finally {
    // A reader may hold file descriptors. Released even when `summary` threw,
    // because a probe that leaks one per press is a probe that stops working
    // on a long-lived appliance rather than on the run that caused it.
    await handle.close().catch(() => {});
  }
}

/**
 * Probe a SOURCE as the create route would store it: `kind` is the
 * connection.kind the mapping would get, `config` the JSONB blob, `creds` the
 * record that would be encrypted. The same builders a sync pass uses do the
 * interpreting, so the probe cannot pass on a shape the pass would refuse.
 */
/** Injectable seams so the unit tests measure decisions, not sockets. */
export interface ProbeDeps {
  /** Build a Microsoft face's source some other way — a stub, in a test. The
   *  default is the same seam a pass builds through. */
  readonly microsoftFaceSource?: MicrosoftFaceSourceBuilder;
  /** Where the Microsoft grant is read — a parameter so tests exchange against a stub. */
  readonly microsoftTokenEndpoint?: string;
  /** Build a Google face's source some other way — a stub, in a test. */
  readonly googleFaceSource?: (
    face: GoogleGrantDomain,
    user: string,
    creds: Record<string, string>,
    config: Record<string, unknown>,
  ) => Listable;
  /** Where the Google grant is read — a parameter so tests exchange against a stub. */
  readonly googleTokenEndpoint?: string;
}

/**
 * THE DEPLOYMENT'S OWN APPLICATION, where it has one and this row is that
 * provider's (ADR-0041, owner decision 2026-09-01 — option B).
 *
 * Here rather than at the four call sites in `apps/api`, for the reason this
 * whole file exists: **the probe must build exactly what a pass builds.** A
 * fallback applied on the run path and not on the probe means Test refuses a
 * connection the migration would have accepted — "test failed, create worked",
 * which is the same lie as its more famous twin and reads as a broken product
 * rather than as a missing field.
 *
 * It went wrong the other way round once, which is worse. This used to nest
 * the three fillers by hand and the BUILD path nested two of them, so a
 * `microsoft` row that took the grant button passed its Test with real counts
 * and refused every face of the migration for a `clientId` it was never given.
 * Both paths ask `withDeploymentApplication` now — one table over
 * `GRANT_PROVIDERS`, so the two cannot drift apart a provider at a time.
 *
 * Exported so the guard can compare this answer with the build path's.
 */
export function credentialsForProbe(
  kind: string,
  rawCreds: Record<string, string>,
  env: ProviderClientEnv = process.env,
): Record<string, string> {
  return withDeploymentApplication(kind, rawCreds, env);
}

export function probeSourceConnection(
  kind: string,
  config: Record<string, unknown>,
  rawCreds: Record<string, string>,
  deps: ProbeDeps = {},
): Promise<ProbeResult> {
  return withProbeDeadline(() => probeSourceNow(kind, config, rawCreds, deps));
}

/**
 * Every source built here passes `undefined` for the throttle limiter, and
 * that is a decision rather than an omission (2026-09-07).
 *
 * A probe runs against a connection somebody is still typing — it may belong
 * to no mapping at all, so there is no tenant budget row to charge it to. It
 * is also bounded by `withProbeDeadline` and asks one cheap question, where a
 * pass asks thousands. The passes and the preflight both go through
 * `tenantThrottleLimiter`; this is the one place that legitimately does not,
 * which is why the builders take the argument in a required position.
 */
async function probeSourceNow(
  kind: string,
  config: Record<string, unknown>,
  rawCreds: Record<string, string>,
  deps: ProbeDeps,
): Promise<ProbeResult> {
  const creds = credentialsForProbe(kind, rawCreds);
  const user = String(config.user ?? '');
  switch (kind) {
    case GMAIL_CONNECTION_KIND:
      return probeListable(
        () => buildGmailSourceFrom(user, creds, STORED_GMAIL_CREDENTIAL_NAMES),
        'folder',
        kind,
      );
    case GOOGLE_DRIVE_CONNECTION_KIND:
      return probeListable(() => buildFileSourceFromConnection({ config, creds, kind }, undefined), 'folder', kind);
    case DROPBOX_CONNECTION_KIND:
      // The same builder a pass uses (workplan 0055), a CHEAPER question
      // (2026-09-02): `listFolders` is one recursive listing of the whole
      // tree, which the owner's whole-Dropbox Test could not finish inside
      // the browser's 30 s. The top level, capped, proves "reachable and
      // listing" in one round trip; past the cap the count is a floor.
      return probeBounded(() => {
        const source = buildFileSourceFromConnection({ config, creds, kind }, undefined);
        if (!(source instanceof DropboxFileSource)) {
          throw new Error('the file-source builder did not answer a Dropbox source for the dropbox kind');
        }
        return source;
      }, 'folder', kind);
    case BOX_CONNECTION_KIND:
      // Box (workplan 0056): same route again — the builder holds the CCG
      // branching, so test-connection proves exactly what a pass builds.
      return probeListable(() => buildFileSourceFromConnection({ config, creds, kind }, undefined), 'folder', kind);
    // The ACCOUNT kind answers with the first face its grant CARRIES, calendar
    // first (workplan 0126 T3). It used to be the calendar face always — the
    // same choice T4a made for `soverin`, and the face the scheduling verdict
    // belongs to — which was harmless while every Google grant carried the
    // calendar. A grant for Tasks alone does not, and failed its Test for a
    // face nobody asked for. The other faces are not guessed from the one
    // listed here: the qualification measures each, and the badges report all.
    case GOOGLE_ACCOUNT_CONNECTION_KIND:
      return probeGoogleAccount(user, config, creds, deps);
    case GOOGLE_CALENDAR_CONNECTION_KIND:
      return probeListable(
        () => buildGoogleCalendarDavSourceFrom(user, creds, STORED_GOOGLE_DAV_CREDENTIAL_NAMES),
        'calendar',
        kind,
      );
    case GOOGLE_CONTACTS_CONNECTION_KIND:
      return probeListable(
        () => buildGoogleContactsDavSourceFrom(user, creds, STORED_GOOGLE_DAV_CREDENTIAL_NAMES),
        'addressBook',
        kind,
      );
    // THE APPLE ACCOUNT ANSWERS WITH ITS CALENDAR FACE (workplan 0115 T5),
    // the choice T4a made for `soverin` and 0106 T3b for `google`, for the
    // same reason: a headline probe has to pick one face, and the calendar is
    // the one the scheduling verdict belongs to. The other three are not
    // guessed from it — the qualification measures each at its own host (T6)
    // and the badges report all of them.
    //
    // Without this branch the kind fell to `default`, and Test on a card the
    // front door offers answered "No probe exists for a 'apple' source
    // connection" — an honest sentence about a gap, which is not the same as
    // a product that works.
    case 'apple': {
      const endpoint = davEndpointFromCreds('source', config, creds, kind, 'calendar');
      return probeListable(
        () =>
          new CalDAVSource({
            url: endpoint.url,
            username: endpoint.username,
            password: endpoint.password,
          }),
        'calendar',
        kind,
      );
    }
    // THE EXPORT ARCHIVE (workplan 0116 T1). The only probe here that reaches
    // no network at all: an archive is a file the person already downloaded,
    // so "can we open it" is a question about a path and a reader.
    //
    // The counted unit is `folder` because that is what an archive's shape
    // amounts to before anything is read — Takeout's albums and year folders,
    // Apple's per-service directories. The FULL measure (items, bytes, the
    // date span the export covers) is 0116 T7, on the qualification, where
    // every other kind's measured volumes live.
    case ARCHIVE_CONNECTION_KIND:
      return probeArchive(config);
    // THE MICROSOFT ACCOUNT (workplan 0114 T10) answers with the FIRST FACE
    // ITS GRANT CARRIES, in calendar-first order — the account-kind rule
    // (one face, the calendar's) applied to a consent that asks for exactly
    // the faces a person ticked. Read from Microsoft, never assumed: a
    // calendar-first probe against a mail-and-files grant would refuse for a
    // connection the migration runs fine. The other faces are not guessed
    // from this one; the qualification measures each and the badges report
    // all of them. Without this arm the kind fell to `default` and Test on a
    // card the front door offers read "No check exists for a microsoft
    // connection yet" (the owner, 2026-09-06, on a grant that worked).
    case MICROSOFT_ACCOUNT_KIND:
      return probeMicrosoftAccount(config, creds, deps);
    // THE DAV PROTOCOLS AS SOURCES (workplan 0169). Through the builders a
    // pass uses, each kind its own face: a CalDAV source lists its calendars,
    // a CardDAV source its address books, a WebDAV source its folders. Every
    // address here is one the tester typed, so a refusal carries its parts
    // (0136 T3), and every request goes through `tenantFetch`, which refuses a
    // host inside our own network on managed (0136 T1).
    case 'caldav':
      return probeListable(() => buildCalendarSourceFromConnection({ config, creds, kind }, undefined), 'calendar', kind, true);
    case 'carddav':
      return probeListable(() => buildContactSourceFromConnection({ config, creds, kind }, undefined), 'addressBook', kind, true);
    case 'webdav':
      // The top of the account, as Dropbox's: since 2026-12-30 `listFolders`
      // walks the whole tree a request per folder, and a person is waiting here.
      return probeBounded(() => {
        const source = buildFileSourceFromConnection({ config, creds, kind }, undefined);
        if (!(source instanceof WebdavFileSource)) {
          throw new Error('the file-source builder did not answer a WebDAV source for the webdav kind');
        }
        return source;
      }, 'folder', kind, true);
    case 'imap':
    case 'o365':
      // The managed mail builder handles both: a password, a static token, or
      // the per-customer app registration (which selects XOAUTH2 minting, with
      // Graph behind it for an O365 tenant).
      //
      // WHOSE ADDRESS (0136 T3): the row's `host`, where it has one. An `imap`
      // row always does, and an `o365` row on IMAP may, since the door takes
      // the field; a Graph row has none and reaches Microsoft's fixed host.
      return probeListable(
        () => buildSourceConnectorFromCredentials(config as unknown as SourceConfig, creds),
        'folder',
        kind,
        typeof config.host === 'string' && config.host !== '',
      );
    default:
      return {
        ok: false,
        reason: `No probe exists for a '${kind}' source connection. This is a wiring gap, not a credential problem.`,
        outcome: { code: 'noProbe', kind },
      };
  }
}

/**
 * Probe a TARGET with read-only questions only. DAV targets are asked via the
 * SOURCE connectors' PROPFIND (same URL resolution as the real target
 * builders, via `davEndpointFromCreds`); an IMAP target via a LIST; a JMAP
 * target by fetching its session document — the same `.well-known/jmap` every
 * JMAP client here starts with.
 */
export function probeTargetConnection(
  targetType: WizardTargetType,
  config: Record<string, unknown>,
  creds: Record<string, string>,
): Promise<ProbeResult> {
  return withProbeDeadline(() => probeTargetNow(targetType, config, creds));
}

async function probeTargetNow(
  targetType: WizardTargetType,
  config: Record<string, unknown>,
  creds: Record<string, string>,
): Promise<ProbeResult> {
  try {
    if (targetType === 'jmap') {
      const baseUrl = String(config.baseUrl ?? '');
      const sessionUrl = `${baseUrl}/.well-known/jmap`;
      const res = await tenantFetch(sessionUrl, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${creds.username}:${creds.password}`).toString('base64')}`,
          Accept: 'application/json',
        },
      });
      if (!res.ok) {
        return {
          ok: false,
          reason:
            res.status === 401
              ? `${REFUSED_LOGIN.en} The JMAP session document at ${sessionUrl} answered 401.`
              : `The JMAP session document at ${sessionUrl} answered ${res.status}. Check the target host and port.`,
          outcome: { code: 'targetStatus', url: sessionUrl, status: res.status },
          // The session document refused the Basic credentials (0174 D4).
          ...(res.status === 401 ? { refusedLogin: true as const } : {}),
        };
      }
      return {
        ok: true,
        detail: 'Connected. The JMAP session document answered.',
        outcome: { code: 'connectedSession' },
      };
    }
    if (targetType === 'imap') {
      // The MAIL face, signed in with the kind's mail login (workplan 0161
      // T1): an `imap` row's one login, as stored. A kind that signs in to
      // mail apart never reaches this branch: its headline face is its
      // calendar (below), and its mail face is the qualification's to measure.
      const login = mailLoginOf(targetType, creds);
      const source = buildImapSourceFrom(
        {
          host: String(config.host ?? ''),
          port: Number(config.port ?? 993),
          tls: config.useSsl !== false,
          // The row's own opt-out for a self-signed certificate, as the pass's
          // writer reads it (`buildImapDavTargetFrom`): the test of a row must
          // verify what the pass verifies, no more (0174 T8). Absent, the
          // connector's own `?? true` stands.
          ...(typeof config.tlsVerify === 'boolean' ? { tlsVerify: config.tlsVerify } : {}),
          user: String(config.user ?? login.username),
        },
        { authType: 'LOGIN', password: login.password },
      );
      const folders = await source.listFolders();
      return {
        ok: true,
        detail: connectedDetail(folders.length, 'folder'),
        outcome: { code: 'connected', count: folders.length, unit: 'folder' },
      };
    }
    // The DAV-shaped targets: same URL resolution as the real target builders.
    const endpoint = davEndpointFromCreds('target', config, creds);
    const listable: Listable =
      // A `soverin` account's headline face is its calendar (0106 T4a): the
      // most informative single answer, and the one the scheduling verdict
      // belongs to. The qualification beside it carries the other faces.
      // Every named account target is asked the same way (`cirrux` since
      // 0160, `infomaniak` since 0161), so the rule is the account table
      // rather than a list of names here. `nextcloud` is not an account kind,
      // and keeps its file face. The DAV endpoint signs in with the record's
      // `username`/`password`, which for infomaniak is the sync login and
      // never the mailbox's.
      targetType === 'caldav' || isProviderAccountKind(targetType)
        ? new CalDAVSource({ url: endpoint.url, username: endpoint.username, password: endpoint.password })
        : targetType === 'carddav'
          ? new CarddavSource({ url: endpoint.url, username: endpoint.username, password: endpoint.password })
          : topOf(new WebdavFileSource({ url: endpoint.url, username: endpoint.username, password: endpoint.password }));
    const folders = await listable.listFolders();
    // What this target will DO with calendar writes (0105 T0, the 0103 T3
    // remainder): measured here, at the moment a person is looking at the
    // test result, on the exact endpoint a pass would write to. carddav is
    // skipped — an address-book target has no scheduling to measure.
    const scheduling =
      targetType === 'carddav'
        ? undefined
        : await measureTargetScheduling(endpoint.url, endpoint.username, endpoint.password, undefined, targetType);
    return {
      ok: true,
      // Appended to the fallback text so every consumer that shows `detail`
      // shows the verdict; the structured field is beside it for UIs that
      // render their own words.
      detail:
        connectedDetail(folders.length, 'collection') +
        (scheduling ? ` ${scheduling.sentence}` : ''),
      outcome: { code: 'connected', count: folders.length, unit: 'collection' },
      ...(scheduling ? { scheduling } : {}),
    };
  } catch (err) {
    // Every target's address is one the tester typed: a JMAP base URL, an
    // IMAP host, a DAV URL (0136 T3).
    return providerRefused(err, undefined, true);
  }
}

/**
 * The shared drives a Google credential can see (workplan 0049) — the
 * onboarding question "which id goes in rootFolderId?" answered by the API
 * instead of a walk through the admin console. Built by the same factory a
 * pass uses, in the stored-credential vocabulary the wizard collects; a
 * refusal (missing credential, bad consent) arrives verbatim, exactly like a
 * probe's.
 */
export async function listGoogleSharedDrives(
  creds: Record<string, string>,
): Promise<
  | { readonly ok: true; readonly drives: ReadonlyArray<{ id: string; name: string }> }
  | { readonly ok: false; readonly reason: string }
> {
  try {
    const source = buildGoogleDriveSourceFrom({}, creds, STORED_GOOGLE_CREDENTIAL_NAMES) as {
      listSharedDrives?: () => Promise<ReadonlyArray<{ id: string; name: string }>>;
    };
    if (typeof source.listSharedDrives !== 'function') {
      return {
        ok: false,
        reason: 'This Drive source cannot enumerate shared drives. This is a wiring gap, not a credential problem.',
      };
    }
    return { ok: true, drives: await source.listSharedDrives() };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * The shared folders a Dropbox credential can see (the 0049/0051 browse,
 * Dropbox's turn) — same factory a pass uses, refusals verbatim. A mounted
 * folder's `path` is what goes in `rootPath`; an unmounted one is shown so
 * the owner knows it exists (mountable only from Dropbox itself).
 */
export async function listDropboxSharedFolders(
  creds: Record<string, string>,
): Promise<
  | {
      readonly ok: true;
      readonly folders: ReadonlyArray<{ id: string; name: string; path?: string }>;
    }
  | { readonly ok: false; readonly reason: string }
> {
  try {
    const source = buildDropboxSourceFrom(
      {},
      {
        appKey: creds[STORED_DROPBOX_CREDENTIAL_NAMES.appKey],
        appSecret: creds[STORED_DROPBOX_CREDENTIAL_NAMES.appSecret],
        refreshToken: creds[STORED_DROPBOX_CREDENTIAL_NAMES.refreshToken],
      },
      STORED_DROPBOX_CREDENTIAL_NAMES,
    ) as { listSharedFolders?: () => Promise<ReadonlyArray<{ id: string; name: string; path?: string }>> };
    if (typeof source.listSharedFolders !== 'function') {
      return {
        ok: false,
        reason: 'This Dropbox source cannot enumerate shared folders. This is a wiring gap, not a credential problem.',
      };
    }
    return { ok: true, folders: await source.listSharedFolders() };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * The folders other accounts shared with this credential (workplan 0051) —
 * the second half of the same browse: a shared FOLDER migrates by rooting a
 * mapping at its id, and this answers "which id?" for folders exactly as
 * `listGoogleSharedDrives` does for shared drives. Same factory, same
 * stored-credential vocabulary, refusals verbatim.
 */
export async function listGoogleSharedFolders(
  creds: Record<string, string>,
): Promise<
  | {
      readonly ok: true;
      readonly folders: ReadonlyArray<{ id: string; name: string; owner?: string }>;
    }
  | { readonly ok: false; readonly reason: string }
> {
  try {
    const source = buildGoogleDriveSourceFrom({}, creds, STORED_GOOGLE_CREDENTIAL_NAMES) as {
      listSharedWithMeFolders?: () => Promise<
        ReadonlyArray<{ id: string; name: string; owner?: string }>
      >;
    };
    if (typeof source.listSharedWithMeFolders !== 'function') {
      return {
        ok: false,
        reason:
          'This Drive source cannot enumerate shared folders. This is a wiring gap, not a credential problem.',
      };
    }
    return { ok: true, folders: await source.listSharedWithMeFolders() };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
