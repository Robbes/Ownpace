// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Verification Engine
 * 
 * Verifies migration completeness and accuracy across all data types:
 * - Mail (JMAP/IMAP)
 * - Calendar (CalDAV)
 * - Contacts (CardDAV)
 * - Files (WebDAV)
 * 
 * Provides detailed reports for cutover decision-making.
 */

import type { AddressChangeWaitsFor, TenantId, MappingId } from '@openmig/shared';
import {
  A_TEST_IS_NOT_SWITCHED_OVER,
  faultOnOurSide,
  isAccessEndedRefusal,
  isTargetFolderMissing,
  log,
  newAppEvent,
  recordAppEvent,
  sameFingerprintVersion,
} from '@openmig/shared';
import { isOurDatabasesFault } from './our-database-fault.ts';
import { refuseOnceAccessEnded, type AccessEndedNow } from './while-the-organisation-is-open.ts';

// The report SHAPES moved to @openmig/shared under ADR-0026 so the UI and both
// editions compile against one declaration; the ENGINE below is core's own.
// Re-exported so every existing `from '@openmig/core'` import keeps working.
export type {
  ContentEvidence,
  DataTypeVerificationStatus,
  DataTypeVerification,
  VerificationDomain,
  VerificationResult,
} from '@openmig/shared';
export { VERIFICATION_DOMAINS } from '@openmig/shared';
import type {
  ContentEvidence,
  DataTypeVerification,
  VerificationDomain,
  VerificationResult,
} from '@openmig/shared';
import { VERIFICATION_DOMAINS } from '@openmig/shared';

/** Verification configuration */
export interface VerificationConfig {
  // Sampling
  checksumSamplePercentage: number; // Default: 5%
  minSampleSize: number; // Default: 10
  maxSampleSize: number; // Default: 1000
  
  // Thresholds
  requiredMatchPercentage: number; // Default: 0.99 (99%)
  maxDiscrepancyPercentage: number; // Default: 0.01 (1%)
  
  // Data type specific
  verifyMail: boolean; // Default: true
  verifyCalendar: boolean; // Default: true
  verifyContacts: boolean; // Default: true
  verifyFiles: boolean; // Default: true
  /**
   * Tasks (workplan 0113 T5). Joined the gate in the same commit as the tick
   * that copies them: a domain that copies and is never verified is the green
   * run that checked nothing, and this gate is the last thing standing
   * between that and a cutover.
   */
  verifyTasks: boolean; // Default: true
  /**
   * The data types their owner stopped (workplan 0128 T4, D6). Each is
   * reported SKIPPED, *stopped by you*: it no longer follows the source, so
   * checking it against the source would show it falling behind as missing.
   */
  stoppedByOwner?: readonly VerificationDomain[];
  /**
   * The migration's test marker (workplan 0162 T3), when it is a test; absent
   * for every other. A test is measured as any other migration is, and
   * `canProceedToCutover` is false: it is never switched over.
   */
  testMarker?: string;
}

/** Verification dependencies */
export interface VerificationDeps {
  tenantId: TenantId;
  mappingId: MappingId;
  config: VerificationConfig;
  
  // Data access
  getSourceCount(dataType: VerificationDomain): Promise<number>;
  /**
   * The SOURCE's own count of this data type, read from the source rather
   * than from the ledger: Gmail's All Mail, every message once, Spam and Trash
   * aside (the owner, 2026-11-24). Undefined for a data type it does not
   * cover. Absent for every source that has no such figure, and then nothing
   * changes.
   *
   * Why the ledger's count is not enough: it counts what a pass RECORDED, so a
   * message no pass ever listed is on neither side of the comparison, and the
   * gate passed over a loss (Gmail's label-less archived mail, before All
   * Mail was read). With this figure, what Gmail holds and no pass copied is
   * missing, and the data type FAILs. A figure it cannot read throws, and the
   * data type is NOT_VERIFIABLE with the reason, never measured without it,
   * except past the data type's switch (`pastTheSwitch`). Our own database
   * failing while it is read is no reason of the old account's: that is said
   * as a fault of ours (`FAULT_ON_OUR_SIDE`, workplan 0182 T9).
   *
   * Undefined, too, when no pass has completed: the figure counts only what
   * arrived before the last completed pass started (the owner, 2026-11-24),
   * so without one there is nothing to hold the copies to.
   */
  getSourceSideCount?(dataType: VerificationDomain): Promise<number | undefined>;
  /**
   * Is this data type past its switch? Asked only when the source's own count
   * could not be read. Past the switch the old account may be deleted, or its
   * access withdrawn, and that is expected rather than a fault: the data type
   * is then measured against our own record of what was copied, as it was
   * before the source's figure existed, and the report says so
   * (`SOURCE_COUNT_OWN_RECORD`; the owner, 2026-11-24). Before the switch, or
   * absent, an unreadable count is NOT_VERIFIABLE, as it was.
   */
  pastTheSwitch?(dataType: VerificationDomain): Promise<boolean>;
  /**
   * How many items of this data type the person chose to leave behind
   * (`left_behind`, §11.2). The ledger's count leaves them out, as they will
   * never be on the target; the source's own figure still holds them. Asked
   * only beside that figure, and added to the recorded side, so left-behind
   * mail never reads as never copied (the owner, 2026-11-24: "E yes").
   * Absent: none is added, as before.
   */
  getLeftBehindCount?(dataType: VerificationDomain): Promise<number>;
  /**
   * How many files were not copied because another file has their name in the new account (0058 T23). The ledger's count
   * leaves them out too: what stands there under that name is no copy to hold to the bytes. Told, and no fault of a copy.
   */
  getNamesTakenCount?(dataType: VerificationDomain): Promise<number>;
  getTargetCount(dataType: VerificationDomain): Promise<number>;
  
  // Sample retrieval for checksum verification. `theirs`: it was found there, and this is the fingerprint of what the
  // migration of another old account of theirs wrote.
  getSourceSamples(
    dataType: VerificationDomain,
    count: number
  ): Promise<Array<{ id: string; naturalKeyHash: string; content: Uint8Array | string; theirs?: string }>>;
  
  /**
   * Target-side samples to compare against the source samples.
   *
   * `naturalKeyHashes` names the EXACT items wanted — the ones the source side
   * sampled. Honour it when supplied.
   *
   * Taking "the first `count` target items" instead is not equivalent, because
   * the two populations differ: the target legitimately holds items the ledger
   * never recorded (pre-existing data on the destination account). Any of those
   * that sorted into the target's first `count` displaced a real sample, and the
   * displaced item then looked absent — which the caller scored as a content
   * mismatch and used to FAIL the cutover gate on a healthy migration. Observed:
   * calendar and contacts each had 3 pre-existing items and each reported
   * exactly 1 spurious mismatch, while mail and files, with no extras, reported
   * none.
   */
  getTargetSamples(
    dataType: VerificationDomain,
    count: number,
    naturalKeyHashes?: ReadonlyArray<string>
  ): Promise<Array<{ id: string; naturalKeyHash: string; content: Uint8Array | string }>>;
  
  // Discrepancy detection
  findMissingOnTarget(
    dataType: VerificationDomain
  ): Promise<Array<{ id: string; sourceRef: string }>>;
  
  findExtraOnTarget(
    dataType: VerificationDomain
  ): Promise<Array<{ id: string; targetRef: string }>>;

  /**
   * The address table's part of this data type (ADR-0055; workplan 0168 T5):
   * the table's digest now, how many copies carry a change under it, and the
   * keys of those written under an older table. Optional: absent, the report
   * says nothing about a table, exactly as before.
   */
  getAddressChanges?(
    dataType: VerificationDomain
  ): Promise<{
    readonly digest: string | null;
    readonly changed: number;
    readonly olderKeys: ReadonlyArray<string>;
    /** Of `olderKeys`, those with no version to guard a rewrite: nothing reaches them (0168). */
    readonly unguardedKeys?: ReadonlyArray<string>;
    /** Of `olderKeys`, those left because their source changed after the switch (ADR-0055 decision 6). */
    readonly leftKeys?: ReadonlyArray<string>;
    /** What the rest wait for: the next pass, past the data type's cutover the press (workplan 0168 D5), or its owner's *Keep copying*. */
    readonly waitsFor?: AddressChangeWaitsFor;
  }>;
  
  // Bytes tracking
  getTotalBytesSource(dataType: VerificationDomain): Promise<number>;
  /**
   * Optional: total bytes as measured ON THE TARGET. Supply this only if the
   * target can genuinely report sizes. Omit it — or return null — rather than
   * substituting the source figure; a fabricated match is worse than an
   * admitted gap.
   *
   * Returning null is how an implementation says "I could not measure every
   * item". A partial sum would read as a shortfall against the source total,
   * i.e. as data loss.
   */
  getTotalBytesTarget?(dataType: VerificationDomain): Promise<number | null>;

  /**
   * Can this domain's target actually be read? Return false when there is no
   * reindexer for it, so the domain is reported NOT_VERIFIABLE instead of being
   * measured against a target nobody can see. Omit to assume every enabled
   * domain is readable.
   */
  canVerifyTarget?(dataType: VerificationDomain): boolean;

  /**
   * Can this domain's target be asked for the content it holds? True when its
   * reindexer offers `contentHashFor` (workplan 0149 T4, the owner's D2).
   *
   * It is what tells apart the two ways a content check can compare nothing. A
   * target with no way to hash, which is JMAP contacts by design, opens the
   * gate on counts, as it always has. A target that can hash and answered
   * nothing for any sampled item holds it: that is a fault, and it used to
   * read as a pass.
   *
   * REQUIRED, so that no construction site can leave it out and get an answer
   * nobody chose.
   */
  targetCanHash(dataType: VerificationDomain): boolean;

  /**
   * Has the migration's access ended: its organisation closed (workplan 0139
   * T7; terms briefing, precondition B), or its grant taken back (2026-12-23)?
   *
   * Asked before EACH read of a target: the count, the missing and the extra
   * items, the samples and the bytes each list a data type's target whole,
   * and the sample step then downloads each sample on its own (up to
   * `maxSampleSize`; the real deps, `createRealVerificationDeps`, ask before
   * each of those).
   * So a data type is five listings and its samples. The source's own count,
   * where it has one, reads the old account, and is asked before too. The
   * readers were built before the run began, so neither is seen by the
   * builders that refuse it while the run goes on. Once it has ended, the run
   * throws the builders' own refusal (`refuseOnceAccessEnded`) and records no
   * verdict: the listing in flight, every page of it, or the download in
   * flight finishes, and no other listing or download begins after it.
   *
   * Optional: the appliance's one organisation is always open, it has no
   * grants to take back, and it leaves this out.
   */
  accessEnded?: AccessEndedNow;
}

/**
 * The same deps, asking whether the access has ended before each listing of a
 * target, and before the source's own count (see
 * `VerificationDeps.accessEnded`). The samples are downloaded inside
 * `getTargetSamples`, one by one, where this cannot see them: that loop asks
 * before each download itself.
 *
 * The ledger's reads (its counts, samples and bytes) are not the account's and
 * are not asked about. Wrapped once, here, rather than asked at
 * each call site in `verifyDataType`: a sixth read added there is then a read
 * this already covers, rather than one somebody has to remember.
 */
function readingOnlyWhileTheAccessStands(deps: VerificationDeps): VerificationDeps {
  const ended = deps.accessEnded;
  if (!ended) return deps;
  const getTotalBytesTarget = deps.getTotalBytesTarget?.bind(deps);
  const getSourceSideCount = deps.getSourceSideCount?.bind(deps);
  return {
    ...deps,
    getTargetCount: async (dataType) => {
      await refuseOnceAccessEnded(ended);
      return deps.getTargetCount(dataType);
    },
    getTargetSamples: async (dataType, count, naturalKeyHashes) => {
      await refuseOnceAccessEnded(ended);
      return deps.getTargetSamples(dataType, count, naturalKeyHashes);
    },
    findMissingOnTarget: async (dataType) => {
      await refuseOnceAccessEnded(ended);
      return deps.findMissingOnTarget(dataType);
    },
    findExtraOnTarget: async (dataType) => {
      await refuseOnceAccessEnded(ended);
      return deps.findExtraOnTarget(dataType);
    },
    ...(getTotalBytesTarget
      ? {
          getTotalBytesTarget: async (dataType: VerificationDomain) => {
            await refuseOnceAccessEnded(ended);
            return getTotalBytesTarget(dataType);
          },
        }
      : {}),
    ...(getSourceSideCount
      ? {
          getSourceSideCount: async (dataType: VerificationDomain) => {
            await refuseOnceAccessEnded(ended);
            return getSourceSideCount(dataType);
          },
        }
      : {}),
  };
}

/** Which domains the config asks to verify. */
function isDataTypeEnabled(
  config: VerificationConfig,
  dataType: VerificationDomain,
): boolean {
  switch (dataType) {
    case 'mail':
      return config.verifyMail;
    case 'calendar':
      return config.verifyCalendar;
    case 'contacts':
      return config.verifyContacts;
    case 'files':
      return config.verifyFiles;
    case 'tasks':
      return config.verifyTasks;
  }
}

/**
 * The issue-id prefix of a data type whose target was asked and could not be
 * read (0156 T2). Distinct from `NOT_VERIFIABLE_`, which says no reader exists
 * at all, because the two need different advice.
 */
export const TARGET_UNREAD = 'TARGET_UNREAD';

/** The issue-id prefix of a data type whose target folder does not exist (0156 T2). */
export const TARGET_FOLDER_MISSING = 'TARGET_FOLDER_MISSING';

/**
 * The issue-id prefix of a data type our own database failed on while it was
 * measured (workplan 0182 T9). Distinct from `TARGET_UNREAD`, which says the
 * target did not answer, because the advice differs: neither account has
 * anything to put right, and the reference finds the error in our log.
 */
export const FAULT_ON_OUR_SIDE = 'FAULT_ON_OUR_SIDE';

/** A result for a domain that was not measured, with the reason attached. */
/**
 * What the source's own figure says about one data type (the owner,
 * 2026-11-24), read once per data type:
 *
 * - `held`: the source's own count, to measure against. Absent where there is
 *   none (every source but Gmail's, or no completed pass yet), and then the
 *   ledger's count is used, as it always was.
 * - `unreadable`: the figure could not be read before the switch. The data
 *   type is NOT_VERIFIABLE with this reason.
 * - `ownRecord`: it could not be read past the switch, where the old account
 *   may be gone. Measured against the ledger, and said (`ownRecordIssue`).
 * - `ourDatabase`: our own database failed while the figure was read (the
 *   window it covers is the ledger's), which is neither the old account's
 *   answer nor a reason to measure without it. Said as a fault of ours
 *   (`ourDatabaseFailed`, workplan 0182 T9).
 */
interface SourceSide {
  readonly held?: number;
  readonly unreadable?: string;
  readonly ownRecord?: string;
  readonly ourDatabase?: { readonly error: unknown };
}

async function readSourceSide(deps: VerificationDeps, dataType: VerificationDomain): Promise<SourceSide> {
  if (!deps.getSourceSideCount) return {};
  try {
    const held = await deps.getSourceSideCount(dataType);
    return held === undefined ? {} : { held };
  } catch (err) {
    // Access that has ended ends the run, as everywhere in this gate (0139 T7).
    if (isAccessEndedRefusal(err)) throw err;
    // Our own database, not the old account (workplan 0182 T9): asked first,
    // so it is never quoted as the account's answer, and the switch is not
    // asked of a database that just failed.
    if (isOurDatabasesFault(err)) return { ourDatabase: { error: err } };
    const reason = err instanceof Error ? err.message : String(err);
    // PAST THE SWITCH THE OLD ACCOUNT MAY BE GONE (the owner, 2026-11-24:
    // "ok"). Deleting it, or withdrawing our access, is what a person does
    // once they have moved, so the Check does not stop at it: it measures
    // against our own record of what was copied, as it did before Gmail's
    // figure existed, and says so on the screen.
    if (deps.pastTheSwitch && (await deps.pastTheSwitch(dataType))) return { ownRecord: reason };
    return { unreadable: reason };
  }
}

/**
 * The count is our own record, because the old account could not be asked.
 * A WARNING: it never holds anything by itself, and the verdict is the one the
 * ledger's count gives, as before the source's figure existed.
 */
function ownRecordIssue(
  dataType: VerificationDomain,
  reason: string,
): DataTypeVerification['issues'][number] {
  return {
    id: `SOURCE_COUNT_OWN_RECORD_${dataType}`,
    severity: 'WARNING',
    message:
      `The old account could not be asked how many ${dataType} item(s) it holds (${reason}), so ` +
      'this check counts against our own record of what was copied.',
  };
}

function notMeasured(
  dataType: VerificationDomain,
  status: 'SKIPPED' | 'NOT_VERIFIABLE',
  message: string,
  /** What the ledger says was copied, when that is known. */
  sourceCount = 0,
  /** The issue's id prefix; the status itself unless the reason needs its own advice. */
  issue: string = status,
): DataTypeVerification {
  return {
    dataType,
    status,
    sourceCount,
    targetCount: 0,
    matchedCount: 0,
    missingOnTarget: 0,
    extraOnTarget: 0,
    checksumSampleSize: 0,
    checksumMatches: 0,
    checksumMismatches: 0,
    checksumUnavailable: 0,
    totalBytesSource: 0,
    totalBytesTarget: null,
    issues: [
      {
        id: `${issue}_${dataType}`,
        severity: status === 'NOT_VERIFIABLE' ? 'ERROR' : 'WARNING',
        message,
      },
    ],
  };
}

/**
 * A data type whose target folder does not exist (workplan 0156 T2): a
 * definite answer, not a failure to read. Nothing is in a folder that is not
 * there, so every item the ledger recorded as copied is missing on the target
 * and the type FAILs, which holds the cutover. The issue names the folder and
 * the one thing that brings the copies back: a pass will not, because the
 * record says each was copied and the writer trusts the record.
 */
function targetFolderMissing(
  dataType: VerificationDomain,
  recorded: number,
  folder: string,
): DataTypeVerification {
  return {
    ...notMeasured(dataType, 'NOT_VERIFIABLE', '', recorded),
    status: 'FAIL',
    missingOnTarget: recorded,
    issues: [
      {
        id: `${TARGET_FOLDER_MISSING}_${dataType}`,
        severity: 'ERROR',
        message:
          `The folder ${folder} does not exist in the new account any more, so none of the ` +
          `${recorded} ${dataType} item(s) copied into it are there. It was deleted or ` +
          'renamed after the copy.',
      },
    ],
  };
}

/**
 * OUR OWN DATABASE, NOT THE TARGET OR THE OLD ACCOUNT (workplan 0182 T9, the
 * owner's D5 (a); found in the review of T6).
 *
 * A data type's measurement reads our ledger as much as the target: what was
 * recorded, what was left behind, the samples, the hashes each listing is
 * matched against, the sizes, the address table, the window the old account's
 * own count covers, and the organisation's own row, asked before each read of
 * a target. Its failure was quoted as the target's answer, or the old
 * account's: a statement of ours past its timeout put `Failed query: select
 * …`, the query and its parameters, on a report a person reads, and told them
 * the new system did not answer. A scan spends most of its time in those
 * reads. Told as the worker's catch-alls tell it, by what threw it and never
 * by its words (`isOurDatabasesFault`, `our-database-fault.ts`).
 *
 * A data type our own database failed on: its own data type only, as a
 * target that could not be read is (0156 T2), and NOT_VERIFIABLE, which holds
 * the cutover. Said in the sentence every fault on our side is said in
 * (`faultOnOurSide`), with a new reference: the error goes
 * to the log under it, and the operator's log page records the fault under it
 * (0129 T1), so one reference finds both, as the worker's catch-alls do (T6).
 * The report keeps none of the error's words. The reference is also kept in
 * `references`, for the advice, which is read where the issue is not.
 *
 * The event is filed `fault_on_our_side` (workplan 0182 T10), as every filer
 * files our own database's fault: by its words, our database refusing our
 * role read as an expired sign-in (`auth_expired`).
 */
async function ourDatabaseFailed(
  deps: Pick<VerificationDeps, 'tenantId' | 'mappingId'>,
  dataType: VerificationDomain,
  err: unknown,
  recorded: number,
  references: Map<VerificationDomain, string>,
): Promise<DataTypeVerification> {
  const event = newAppEvent({
    level: 'error',
    event: `verification.${dataType}.failed`,
    tenantId: deps.tenantId,
    mappingId: deps.mappingId,
    category: 'fault_on_our_side',
  });
  log.error(
    `[verify] ${deps.mappingId}: ${dataType} could not be checked, our own database failed ` +
      `[ref ${event.reference}]:`,
    err,
  );
  await recordAppEvent(event);
  references.set(dataType, event.reference);
  return notMeasured(
    dataType,
    'NOT_VERIFIABLE',
    faultOnOurSide(`checking the ${dataType}`, event.reference),
    recorded,
    FAULT_ON_OUR_SIDE,
  );
}

/**
 * Run verification for all data types
 */
export async function runVerification(
  given: VerificationDeps
): Promise<VerificationResult> {
  // Every read of an account below asks first whether its access has ended,
  // when the caller supplied the question (0139 T7).
  const deps = readingOnlyWhileTheAccessStands(given);
  const { tenantId, mappingId, config } = deps;

  /**
   * Verify one domain, or say honestly why it was not verified.
   *
   * The `config.verifyMail` / `verifyCalendar` / `verifyContacts` / `verifyFiles`
   * flags used to be accepted and then ignored — every domain was measured
   * regardless, and the config parameter was destructured as `_config` to keep
   * the linter quiet about it. Combined with a single target reindexer being
   * applied to all four domains, that meant a mail-only cutover measured the
   * ledger's calendar rows against the MAIL target's listing and reported every
   * one of them missing.
   */
  const verifyDomain = async (
    dataType: VerificationDomain,
  ): Promise<DataTypeVerification> => {
    if (!isDataTypeEnabled(config, dataType)) {
      return notMeasured(
        dataType,
        'SKIPPED',
        `${dataType} verification was disabled in the config — this domain was NOT checked.`,
      );
    }
    // D6 (0128 T4): a data type its owner stopped is skipped, and says why.
    if (config.stoppedByOwner?.includes(dataType)) {
      return notMeasured(
        dataType,
        'SKIPPED',
        `${dataType} was stopped by you: it no longer follows the source, so it is NOT checked against it.`,
      );
    }
    // NOTHING RECORDED IS NOT A PASS, and it is decided here — before the
    // target is consulted — because it is a fact about the LEDGER, not about
    // whether the target happens to be readable.
    //
    // This check used to live inside the `canVerifyTarget` branch below, so a
    // domain with nothing recorded answered SKIPPED when the target could NOT
    // be read, and fell through to `verifyDataType` when it could. Down that
    // second road every comparison is vacuous — 0 source, 0 missing, so
    // `matchPercentage` takes its `sourceCount > 0 ? … : 1` fallback, no sample
    // is drawn so `checksumMatchPercentage` takes its own, and
    // `determineVerificationStatus` returns PASS on two ratios that measured
    // nothing. The domain then counts as measured, #754's all-SKIPPED rule
    // never fires, and the report reads PASS / score 1 / canProceedToCutover.
    //
    // Which is workplan 0113's seventh fan-out exactly: `runTaskSync` was never
    // dispatched, the ledger got no task rows, and verification said the task
    // domain was fine. The managed smoke caught it only through its own
    // "compared NOTHING: totalItemsSource=0" assertion — the engine shipped the
    // hole and the self-hosted gate never asked.
    //
    // SKIPPED, not FAIL, and the distinction is the whole design: one empty
    // domain beside a mail migration that copied 10,000 messages is a user with
    // no tasks, not a defect. It is `calculateOverallStatus` that decides what a
    // collection of SKIPPEDs means, and since #754 it FAILs when every domain is
    // one — nothing measured anywhere. Deciding per-domain here and overall
    // there keeps each answer where its evidence is.
    //
    // TRADE-OFF, stated rather than discovered: a domain with nothing recorded
    // but items sitting on the target used to reach `verifyDataType` and report
    // WARN with an `EXTRA_*` issue. It now reports SKIPPED and that issue is not
    // raised. Deliberate — extras are the destination's own pre-existing data,
    // documented in `determineVerificationStatus` as unable to indicate that
    // anything failed to copy, and a WARN implied this domain had been verified
    // when nothing about the migration was. Not measuring it also saves a
    // target round trip on a domain there is nothing to say about.
    const recorded = await deps.getSourceCount(dataType);
    // Nothing recorded is a SKIP only when the source has nothing either: a
    // Gmail whose every message no pass copied is the loss this gate exists to
    // catch. So the source's own figure is read first here; otherwise only
    // once the target is known to be readable, below. Read once either way.
    let side: SourceSide | undefined;
    if (recorded === 0) {
      side = await readSourceSide(deps, dataType);
      if (side.ourDatabase) return ourDatabaseFailed(deps, dataType, side.ourDatabase.error, recorded, ourFaults);
      if (side.unreadable !== undefined) {
        return notMeasured(
          dataType,
          'NOT_VERIFIABLE',
          `No ${dataType} item was copied, and the old account's own count could not be read: ` +
            `${side.unreadable}. Cutover is blocked.`,
        );
      }
      if (!(side.held !== undefined && side.held > 0)) {
        // Of each file that there is, another one has the name (0058 T23). There is no copy to look at, and that is what to say.
        const namesTaken = await howManyNamesAreTaken(deps, dataType);
        if (namesTaken > 0) {
          const nothingCopied = notMeasured(dataType, 'SKIPPED', `No ${dataType} item was copied.`);
          return { ...nothingCopied, status: 'WARN', namesTaken, issues: [nameTakenIssue(dataType, namesTaken)] };
        }
        const skipped = notMeasured(
          dataType,
          'SKIPPED',
          `No ${dataType} items were recorded for this mapping, so there is nothing to verify.`,
        );
        return side.ownRecord === undefined
          ? skipped
          : { ...skipped, issues: [...skipped.issues, ownRecordIssue(dataType, side.ownRecord)] };
      }
    }

    if (deps.canVerifyTarget && !deps.canVerifyTarget(dataType)) {
      // Items WERE recorded and the target cannot be read, so their
      // completeness is unknown and cutover must block.
      return notMeasured(
        dataType,
        'NOT_VERIFIABLE',
        `${recorded} ${dataType} item(s) were copied, but the target cannot be read for this ` +
          `domain (no reindexer). Cutover is blocked: their completeness is unknown.`,
        recorded,
      );
    }
    // The source's own figure, read here when it was not above: a target that
    // cannot be read decides first, and reading All Mail costs a listing.
    side ??= await readSourceSide(deps, dataType);
    if (side.ourDatabase) return ourDatabaseFailed(deps, dataType, side.ourDatabase.error, recorded, ourFaults);
    if (side.unreadable !== undefined) {
      return notMeasured(
        dataType,
        'NOT_VERIFIABLE',
        `${recorded} ${dataType} item(s) were copied, but the old account's own count could not be ` +
          `read: ${side.unreadable}. Cutover is blocked: what was never copied cannot be counted.`,
        recorded,
      );
    }
    let measured: Awaited<ReturnType<typeof verifyDataType>>;
    try {
      measured = await verifyDataType({ ...deps, dataType, side });
    } catch (err) {
      // ONE DATA TYPE'S TARGET, NOT THE WHOLE RUN (workplan 0156 T2). The
      // types are measured one after another, and nothing caught between
      // them: the owner deleted the files target folder, its listing threw,
      // and mail, calendars and contacts got no verdict either. A target that
      // cannot be read decides about its own data type only.
      //
      // Access that has ended still ends the run (0139 T7): the account is
      // read by nobody, and a report finished afterwards would be one.
      if (isAccessEndedRefusal(err)) throw err;
      if (isTargetFolderMissing(err)) return targetFolderMissing(dataType, recorded, err.folder);
      // Our own database, which most of these reads are, is not the target
      // (workplan 0182 T9): our sentence, with a reference to its error.
      if (isOurDatabasesFault(err)) return ourDatabaseFailed(deps, dataType, err, recorded, ourFaults);
      // Anything else: NOT_VERIFIABLE with the error quoted, which holds the
      // cutover. Not an empty listing and not a pass (hard rule 9).
      return notMeasured(
        dataType,
        'NOT_VERIFIABLE',
        `${recorded} ${dataType} item(s) were copied, but the target could not be read for ` +
          `this domain: ${err instanceof Error ? err.message : String(err)}. Cutover is ` +
          'blocked: their completeness is unknown.',
        recorded,
        TARGET_UNREAD,
      );
    }
    if (measured.contentHeld) contentHeld.add(dataType);
    return measured.verification;
  };

  // The domains held because nothing was compared on a target that can hash
  // (workplan 0149 T4). The report says so in each domain's status and
  // issues; the score and the recommendations below need the fact itself, and
  // it stays out of the report's shape, which both editions and the screens
  // compile against.
  const contentHeld = new Set<VerificationDomain>();

  // The data types our own database failed on, each with the reference its
  // issue and its log line carry (workplan 0182 T9). The advice names it: it
  // is printed by the operator's `verify` and kept as a failed cutover's
  // reason, where the issue is not beside it.
  const ourFaults = new Map<VerificationDomain, string>();

  // WALKED, never written out again. Four hand-written calls stood here and
  // `verifyTasks` was already arriving as `true` from `run-cutover.ts`, so the
  // task domain was configured, enabled, and never asked about — see
  // VERIFICATION_DOMAINS' comment in @openmig/shared for the five places that
  // went on counting four.
  //
  // Sequential, as the four calls were: the reindexers below talk to the same
  // target servers, and a parallel fan-out would lean harder on them for
  // nothing this gate can use.
  const byDomain = {} as Record<VerificationDomain, DataTypeVerification>;
  for (const domain of VERIFICATION_DOMAINS) {
    byDomain[domain] = await verifyDomain(domain);
  }

  // Calculate overall status. Every domain in the report is in here, which is
  // what makes the score, the recommendations and canProceedToCutover answer
  // for the whole of what was migrated rather than for four fifths of it.
  const allVerifications = VERIFICATION_DOMAINS.map((domain) => byDomain[domain]);
  const overallStatus = calculateOverallStatus(allVerifications);
  const score = calculateVerificationScore(allVerifications, contentHeld);
  // A test migration (workplan 0162 §2 (e), T3): measured as any other, and
  // never switched over, whatever the verdict.
  const testMarker = config.testMarker;

  // Generate recommendations
  const recommendations = generateRecommendations(
    allVerifications,
    overallStatus,
    contentHeld,
    ourFaults,
    testMarker,
  );
  
  // Calculate totals
  const totalItemsSource = allVerifications.reduce((sum, v) => sum + v.sourceCount, 0);
  const totalItemsTarget = allVerifications.reduce((sum, v) => sum + v.targetCount, 0);
  const totalDiscrepancies = allVerifications.reduce(
    (sum, v) => sum + v.missingOnTarget + v.extraOnTarget,
    0
  );
  // Sum the SOURCE bytes: this is what we actually read and copied. Summing
  // totalBytesTarget would have meant summing nulls (or, before this was made
  // honest, re-reporting the source figure under a target-sounding name).
  const totalBytesTransferred = allVerifications.reduce(
    (sum, v) => sum + v.totalBytesSource,
    0
  );
  
  const contentEvidence = summariseContentEvidence(allVerifications);

  return {
    tenantId,
    mappingId,
    timestamp: new Date().toISOString(),
    overallStatus,
    contentEvidence,
    score,
    ...byDomain,
    totalItemsSource,
    totalItemsTarget,
    totalDiscrepancies,
    totalBytesTransferred,
    canProceedToCutover:
      testMarker === undefined && (overallStatus === 'PASS' || (overallStatus === 'WARN' && score >= 0.95)),
    recommendations,
    ...(testMarker !== undefined ? { testMarker } : {}),
  };
}

/**
 * ANOTHER FILE HAS ITS NAME THERE (0058 T23; the owner, 2027-01-01). Left alone, and so was ours. It asks for no answer and
 * holds nothing up, but it is not in the new account, and this is read right before the switch.
 */
const howManyNamesAreTaken = async (deps: VerificationDeps, dataType: VerificationDomain): Promise<number> =>
  dataType === 'files' && deps.getNamesTakenCount ? deps.getNamesTakenCount(dataType) : 0;

const nameTakenIssue = (dataType: VerificationDomain, namesTaken: number): DataTypeVerification['issues'][number] => ({
  id: `NAME_TAKEN_${dataType}`,
  severity: 'WARNING',
  message:
    `${namesTaken} ${dataType} item(s) were not copied, because the new account has another file with the same ` +
    'name, or another version of it, which was left alone. The list of what the new provider can confirm names them.',
});

/**
 * Verify a single data type.
 *
 * `contentHeld` is answered beside the result, not in it: see the set of the
 * same name in `runVerification`.
 */
async function verifyDataType(
  deps: VerificationDeps & { dataType: VerificationDomain; side: SourceSide }
): Promise<{ readonly verification: DataTypeVerification; readonly contentHeld: boolean }> {
  const { dataType, config, side } = deps;
  
  // Get counts
  const recorded = await deps.getSourceCount(dataType);
  // The source's own figure where it has one (Gmail's All Mail): the count
  // this data type is measured against, so what it holds and no pass copied
  // is missing (the owner, 2026-11-24). Otherwise the ledger's, as before,
  // and past the switch with the old account out of reach, the ledger's with
  // the report saying so (`side.ownRecord`).
  //
  // LEFT BEHIND IS ACCOUNTED FOR (the owner, 2026-11-24: "E yes"). What the
  // person chose to leave behind (§11.2) is outside `recorded` and inside the
  // source's figure, so it goes on the recorded side: it is neither never
  // copied nor expected on the target. Read only beside a source figure.
  const leftBehind =
    side.held !== undefined && deps.getLeftBehindCount ? await deps.getLeftBehindCount(dataType) : 0;
  // What the source holds that belongs on the target: its own figure less
  // what was left behind, never below zero.
  const heldAtSource = side.held === undefined ? undefined : Math.max(0, side.held - leftBehind);
  const sourceCount = heldAtSource ?? recorded;
  const targetCount = await deps.getTargetCount(dataType);
  
  // Find discrepancies
  const missingOnTarget = await deps.findMissingOnTarget(dataType);
  const extraOnTarget = await deps.findExtraOnTarget(dataType);
  /**
   * What the source holds beyond everything a pass recorded: never copied.
   * A lower bound, and deliberately so. A message deleted at the source after
   * its copy is still recorded, so it can hide one such loss; it can never
   * invent one. Zero without a source figure.
   */
  const neverCopied = side.held === undefined ? 0 : Math.max(0, side.held - (recorded + leftBehind));
  const missingCount = missingOnTarget.length + neverCopied;
  
  // Calculate matched count: items that exist on both source and target
  // matchedCount = source items - items missing on target. Against the
  // source's own figure: the recorded copies that are there, never more than
  // the source holds.
  const matchedCount =
    heldAtSource === undefined
      ? sourceCount - missingOnTarget.length
      : Math.max(0, Math.min(heldAtSource, recorded - missingOnTarget.length));
  
  // Sample-based checksum verification: drawn from what was recorded, which
  // is what the ledger can sample.
  const sampleSize = calculateSampleSize(recorded, config);
  const sourceSamples = await deps.getSourceSamples(dataType, sampleSize);
  // Ask the target for THESE items, not for its own first `sampleSize`. See
  // getTargetSamples: the populations differ whenever the target holds anything
  // the ledger did not record, and taking each side's first N independently
  // pairs them up wrongly.
  const targetSamples = await deps.getTargetSamples(
    dataType,
    sampleSize,
    sourceSamples.map((s) => s.naturalKeyHash),
  );
  
  // Create a map of target samples by naturalKeyHash for efficient lookup
  const targetSamplesByHash = new Map<string, { id: string; content: Uint8Array | string }>();
  for (const sample of targetSamples) {
    targetSamplesByHash.set(sample.naturalKeyHash, { id: sample.id, content: sample.content });
  }
  
  let checksumMatches = 0;
  let checksumMismatches = 0;
  // Samples whose content could not be compared at all because the target does
  // not expose a content hash. NOT a mismatch — see below.
  let checksumUnavailable = 0;
  // Samples the target answered with a hash, of whichever version: none, from
  // a target that can hash, holds the gate (0149 T4, below).
  let hashedByTarget = 0;
  // A MAIL THAT CAME ALONG FROM ANOTHER OLD ACCOUNT OF THEIRS (0092 T41,
  // 2027-01-01). It reached both accounts, and each of the two has other lines
  // of the servers it passed. The second migration finds the first one's copy
  // there, leaves it, and held it to its own bytes here, so nobody could switch
  // the second account over. It is held to the bytes of the migration that
  // wrote it now, and where it has those it is whole, and that is said.
  //
  // THAT COPY ALONE. What was there without another migration having written it
  // is held to the bytes as before: a migration that was made anew finds its
  // own earlier copies, and this is where a spoiled one shows. And MAIL ALONE:
  // an event, a contact or a task that differs there is another version of it,
  // and never rewritten, so this is where its owner hears of it.
  let cameAlong = 0;
  // THE ADDRESS TABLE (ADR-0055; workplan 0168 T5, S3). A copy a change of
  // the table waits for is NEVER a match: its hash agreeing with the ledger
  // proves only that it is what we wrote then. Such a sample is never asked
  // of the target, counted as unavailable, and said below.
  const address = deps.getAddressChanges ? await deps.getAddressChanges(dataType) : undefined;
  const older = new Set(address?.olderKeys ?? []);
  //
  // NOTHING COMES FOR TWO OF THEM (the owner, 2026-11-23; ADR-0055 decisions
  // 5 and 6): a copy with no version to guard the write (S1), and one whose
  // source changed after the switch, which the press never rewrites. Each
  // keeps the old address for good, so each is CHECKED AS A PLAIN COPY: it
  // must still equal the bytes as copied, which is what the ledger holds. It
  // is counted and said apart, and never holds the cutover on its own: a
  // sample of only those held it for good, with no remedy in the product.
  const unguarded = new Set(address?.unguardedKeys ?? []);
  const left = new Set(address?.leftKeys ?? []);
  // Those a pass or the press will still change: never a match meanwhile.
  let olderSampled = 0;
  let unguardedSampled = 0;
  let leftSampled = 0;

  // Compare samples by matching naturalKeyHash
  for (const sourceSample of sourceSamples) {
    if (older.has(sourceSample.naturalKeyHash)) {
      if (unguarded.has(sourceSample.naturalKeyHash)) {
        unguardedSampled++;
      } else if (left.has(sourceSample.naturalKeyHash)) {
        leftSampled++;
      } else {
        olderSampled++;
        checksumUnavailable++;
        continue;
      }
    }
    const targetSample = targetSamplesByHash.get(sourceSample.naturalKeyHash);

    if (targetSample) {
      // `TargetEntry.contentHash` is optional ("if cheaply available from the
      // listing") and BOTH real mail reindexers omit it — JMAP can't get it from
      // a headers-only fetch, and the IMAP one doesn't compute it. Treating an
      // absent hash as a mismatch made checksum sampling report 100% failure on
      // a perfectly healthy migration, which would FAIL the cutover gate. An
      // unmeasurable sample is skipped and surfaced, never silently passed and
      // never counted against the target (workplan 0009 T1: report SKIPPED
      // rather than inventing a verdict).
      if (isComparableContent(targetSample.content)) {
        hashedByTarget++;
        if (!sameHashAlgorithm(sourceSample.content, targetSample.content)) {
          // The two sides were produced by different algorithm versions — a row
          // recorded before a fingerprint change, compared against a freshly
          // computed one. That comparison says nothing about the data, so it
          // must not be scored as corruption. Upgrading mid-migration would
          // otherwise turn every pre-upgrade item into a reported mismatch.
          checksumUnavailable++;
        } else if (!isComparableContent(sourceSample.content)) {
          // Nor has the row a fingerprint of its item in every case (`ITS_FINGERPRINT`).
          checksumUnavailable++;
        } else if (compareContent(sourceSample.content, targetSample.content)) {
          checksumMatches++;
        } else if (dataType === 'mail' && sourceSample.theirs !== undefined && compareContent(sourceSample.theirs, targetSample.content)) {
          cameAlong++;
          checksumUnavailable++;
        } else {
          checksumMismatches++;
        }
      } else {
        checksumUnavailable++;
      }
    } else {
      // No target counterpart, so there is nothing to compare — unavailable,
      // not a mismatch.
      //
      // A mismatch is a claim about CONTENT: we read both sides and they
      // differed. Absence is a different finding, and it is already measured
      // properly by `findMissingOnTarget` over the full sets, which FAILs the
      // gate on its own. Scoring it here as well both double-counted it and
      // mislabelled it, and — because the two sample slices used to be drawn
      // from different populations — it fired on items that were not missing at
      // all. That produced an ERROR-severity "content mismatch" and a blocked
      // cutover on a migration with `missingOnTarget: 0`.
      checksumUnavailable++;
    }
  }
  
  // Get bytes
  const totalBytesSource = await deps.getTotalBytesSource(dataType);
  // null when the target cannot report sizes — see DataTypeVerification.
  const totalBytesTarget = deps.getTotalBytesTarget
    ? await deps.getTotalBytesTarget(dataType)
    : null;
  
  // Determine status
  const matchPercentage = sourceCount > 0 ? (matchedCount / sourceCount) : 1;
  // Unavailable samples are excluded from the denominator: a target that cannot
  // report content hashes yields no checksum evidence either way, so the ratio
  // is computed over what was actually comparable. With nothing comparable this
  // is 1 (no contrary evidence) — the counts/missing checks still gate, and
  // `checksumUnavailable` records that this leg was not exercised. That is for
  // a target with no way to hash; one that can hash is held below instead.
  const checksumComparable = checksumMatches + checksumMismatches;
  const checksumMatchPercentage = checksumComparable > 0 ? checksumMatches / checksumComparable : 1;

  // NOTHING COMPARED, FROM A TARGET THAT COULD HAVE ANSWERED: THE GATE HOLDS
  // (workplan 0149 T4, the owner's D2 of 2026-09-24, read as 0009's option 1).
  //
  // Until then the ratio above took its fallback of 1 for this domain too, and
  // `determineVerificationStatus` reads ratios and counts, never `issues`, so
  // a run in which not one sample came back hashed read PASS, and PASS opens
  // the gate. Two different things end there, and only one is a fault:
  //
  // - a target with no way to hash, which is JMAP contacts by design. The
  //   counts are real evidence over every recorded item, and holding the gate
  //   would be a product that can never cut over. Unchanged.
  // - a target that can hash, where every sample came back empty: the JMAP
  //   mail writer answers nothing while its session is not resolved, and
  //   nothing again when a blob download fails. That read as "we checked and
  //   it was fine" when nothing was checked. Held.
  //
  // A sample drawn and hashed by the target, even of another fingerprint
  // version, is an answer, so this is about the target answering at all. No
  // sample drawn at all is held too (`CHECKSUM_NOT_SAMPLED_*`, below): nothing
  // was compared there either.
  //
  // AND A SAMPLE EVERY ITEM OF WHICH WAITS FOR AN ADDRESS CHANGE IS NO SAMPLE
  // (workplan 0168, the review's S2). Those were set aside unasked, so nothing
  // was compared, and the gate holds as it does for no sample drawn (0149 T4;
  // ADR-0055 decision 5). It read PASS here, with no match, between a change
  // to a row and the pass after it, for a data type whose sampled copies all
  // carried the change: a person's own calendar, say. Said on its own below,
  // since the remedy is the next pass or the press, not the connection.
  const contentHeld = deps.targetCanHash(dataType) && sourceCount > 0 && hashedByTarget === 0;
  const allWaitForAnAddress = sourceSamples.length > 0 && olderSampled === sourceSamples.length;

  // NEVER COPIED IS A FAIL, whatever the tolerance (the owner, 2026-11-24):
  // the tolerance is for copies the target lost or a pass has yet to retry;
  // a message the source holds and no pass recorded is the silent loss this
  // figure exists to catch. The remedy is a pass, then the check again.
  const status = contentHeld || neverCopied > 0
    ? 'FAIL'
    : determineVerificationStatus(
        matchPercentage,
        checksumMatchPercentage,
        missingCount,
        extraOnTarget.length,
        config,
        sourceCount
      );
  
  // Generate issues
  const issues: DataTypeVerification['issues'] = [];
  
  if (sourceCount > 0 && sourceSamples.length === 0) {
    // NO sample was drawn at all, from a domain that holds items. Nothing was
    // compared, so nothing contradicts parity, and `checksumMatchPercentage`
    // falls back to 1 for want of contrary evidence — a checksum leg that never
    // ran, scoring as a checksum leg that found nothing wrong.
    //
    // The neighbouring case (samples drawn, none comparable) has warned since
    // 0009 T1. This one is its mirror and was silent, which is the asymmetry
    // worth closing: an operator reading the §20 report has no way to tell "no
    // content evidence" from "content evidence, all good".
    //
    // Not reachable through `createRealVerificationDeps` today — `countItems`
    // and `getSamples` read the same rows through the same filter, so a
    // non-zero count yields a non-zero sample. It guards hand-built deps and
    // any future sample source that is not the ledger, and it costs one
    // comparison.
    //
    // From a target that can hash it holds the gate, as nothing compared does
    // (0149 T4); from one that cannot, it warns, as it did.
    issues.push({
      id: `CHECKSUM_NOT_SAMPLED_${dataType}`,
      severity: contentHeld ? 'ERROR' : 'WARNING',
      message:
        `No ${dataType} item could be sampled for content verification, though ${sourceCount} ` +
        `item(s) are recorded. The checksum half of the gate did not run at all — this is an ` +
        `ABSENCE of content evidence, not evidence of a match. ` +
        (contentHeld
          ? 'The new provider can be asked for content, so the cutover is held. Verify again.'
          : 'Count parity still applies.'),
    });
  } else if (contentHeld && allWaitForAnAddress) {
    // Every sample waits for an address change (S2): nothing was asked of the
    // target, so nothing was compared. Held, with the remedy that applies.
    // Only copies a pass or the press will still change are set aside: one
    // that keeps the old address for good was compared as a plain copy above
    // (the owner, 2026-11-23), so this always has a remedy.
    issues.push({
      id: `ADDRESS_NOT_COMPARED_${dataType}`,
      severity: 'ERROR',
      message:
        `Every one of the ${sourceSamples.length} sampled ${dataType} item(s) waits for an address ` +
        `change to reach it, so no content was compared. The cutover is held. ` +
        'Check again after ' +
        (address?.waitsFor === 'ended' || address?.waitsFor === 'choice'
          ? 'choosing Keep copying on the Finish page, pressing Apply the new addresses here too, on the migration\'s page, and the pass after it.'
          : address?.waitsFor === 'press'
            ? 'pressing Apply the new addresses here too, on the migration\'s page, and the pass after it.'
            : 'the next pass.'),
    });
  } else if (contentHeld) {
    // Samples were drawn, and the target, which can hash, answered not one of
    // them with a hash (0149 T4). This takes the place of the warning below,
    // whose words are about a target that has no way to hash and whose
    // counts still decide.
    issues.push({
      id: `CHECKSUM_NOT_COMPARED_${dataType}`,
      severity: 'ERROR',
      message:
        `The new provider can be asked for ${dataType} content, and it answered nothing for any ` +
        `of the ${sourceSamples.length} sampled item(s), so no content was compared. The ` +
        `cutover is held. Check the connection to the new account and verify again.`,
    });
  }

  const withoutHash = checksumUnavailable - cameAlong;
  if (withoutHash > 0 && !contentHeld) {
    // Surface, never silently pass (hard rule 9): the operator must know the
    // checksum half of the gate did not actually run for these items.
    issues.push({
      id: `CHECKSUM_UNAVAILABLE_${dataType}`,
      severity: 'WARNING',
      message:
        `${withoutHash} of ${sourceSamples.length} sampled ${dataType} item(s) could not be ` +
        `content-verified: the target does not expose a content hash. Count parity still applies.`,
    });
  }

  if (cameAlong > 0) {
    issues.push({
      id: `CAME_ALONG_${dataType}`,
      severity: 'WARNING',
      message:
        `${cameAlong} of ${sourceSamples.length} sampled ${dataType} item(s) had come along from another old account ` +
        'into this new one, and are there as that migration wrote them. They are not the same as here to the last ' +
        'byte: a mail that came to two addresses has other server lines in each.',
    });
  }

  const namesTaken = await howManyNamesAreTaken(deps, dataType);
  if (namesTaken > 0) issues.push(nameTakenIssue(dataType, namesTaken));

  if (neverCopied > 0) {
    issues.push({
      id: `NEVER_COPIED_${dataType}`,
      severity: 'ERROR',
      message:
        `The old account itself counts ${side.held} ${dataType} item(s) that arrived before the last ` +
        `completed pass started, and ${recorded} were copied` +
        (leftBehind > 0 ? ` and ${leftBehind} left behind by your choice` : '') +
        `: ${neverCopied} were never copied. ` +
        'Run a pass, then check again.',
    });
  }

  if (side.ownRecord !== undefined) issues.push(ownRecordIssue(dataType, side.ownRecord));

  if (missingOnTarget.length > 0) {
    issues.push({
      id: `MISSING_${dataType}`,
      severity: missingOnTarget.length > sourceCount * config.maxDiscrepancyPercentage ? 'ERROR' : 'WARNING',
      message: `${missingOnTarget.length} ${dataType} item(s) missing on target`,
    });
  }
  
  if (extraOnTarget.length > 0) {
    issues.push({
      id: `EXTRA_${dataType}`,
      severity: 'WARNING',
      message: `${extraOnTarget.length} ${dataType} item(s) exist on target but not source`,
    });
  }
  
  const unguardedCount = address ? Math.min(address.unguardedKeys?.length ?? 0, address.olderKeys.length) : 0;
  const leftCount = address
    ? Math.min(address.leftKeys?.length ?? 0, address.olderKeys.length - unguardedCount)
    : 0;
  const waitingCount = address ? address.olderKeys.length - unguardedCount - leftCount : 0;
  if (address && waitingCount > 0) {
    // Said in a person's words: what they wait for, and no decision's number
    // (the screens' review S11). Past the data type's cutover a change waits
    // for a person's press, never for "the next pass" (D5; S4). Only those a
    // pass or the press reaches: the rest are said below (0168). Of a data type
    // that has ended neither does, nor of one whose grace period is over with
    // nobody choosing, until its owner keeps it migrating.
    const waitingSampled = olderSampled;
    issues.push({
      id: `ADDRESS_OLDER_TABLE_${dataType}`,
      severity: 'WARNING',
      message:
        (address.waitsFor === 'ended'
          ? `${waitingCount} ${dataType} item(s) keep the old address: this data type has ended, so no pass makes the change. ` +
            'To make it, choose Keep copying on the Finish page first, then press Apply the new addresses here too, on the migration\'s page. '
          : address.waitsFor === 'choice'
            ? `${waitingCount} ${dataType} item(s) keep the old address: this data type is copied again only once somebody chooses ` +
              'Keep copying on the Finish page, so until then no pass makes the change. To make it, choose that first, then press ' +
              'Apply the new addresses here too, on the migration\'s page. '
            : `${waitingCount} ${dataType} item(s) wait for an address change to reach them, ` +
              (address.waitsFor === 'press'
                ? 'which past the switch happens only when somebody presses Apply the new addresses here too, on the migration\'s page. '
                : 'which the next pass writes. ')) +
        'None of them is counted as a match' +
        (waitingSampled > 0 ? `; ${waitingSampled} sampled item(s) were set aside for it.` : '.'),
    });
  }
  if (unguardedCount > 0) {
    // NO VERSION TO GUARD THE WRITE (workplan 0168 S1, and its finding on the
    // way). No pass and no press changes them: a rewrite needs `If-Match`
    // with a strong version, or the person's own edit could be overwritten.
    // They keep the old address, are checked as plain copies, and never hold
    // the cutover on their own (the owner, 2026-11-23: "i think i take on
    // what you adviced"; ADR-0055 decision 5).
    issues.push({
      id: `ADDRESS_UNGUARDED_${dataType}`,
      severity: 'WARNING',
      message:
        `${unguardedCount} ${dataType} item(s) keep the old address, because the new provider offers no ` +
        'safe way to update them: it gave no version to guard the write. They are checked as copied' +
        (unguardedSampled > 0 ? `; ${unguardedSampled} sampled item(s) were compared that way.` : '.'),
    });
  }
  if (leftCount > 0) {
    // CHANGED AT THE SOURCE AFTER THE SWITCH (the owner, 2026-11-23: "2) b.";
    // ADR-0055 decision 6). Past the cutover a change at the source
    // overwrites no copy (ADR-0048, "Stop overwriting"), so the press, whose
    // rewrite would carry that change too, never rewrites these. Left as
    // they are, checked as plain copies, and never waiting.
    issues.push({
      id: `ADDRESS_LEFT_${dataType}`,
      severity: 'WARNING',
      message:
        `${leftCount} ${dataType} item(s) were changed in the old account after the switch and are not ` +
        'updated, the new address included. They are checked as copied' +
        (leftSampled > 0 ? `; ${leftSampled} sampled item(s) were compared that way.` : '.'),
    });
  }

  if (checksumMismatches > 0) {
    issues.push({
      id: `CHECKSUM_${dataType}`,
      severity: 'ERROR',
      message: `${checksumMismatches} ${dataType} item(s) have content mismatches`,
    });
  }
  
  const verification: DataTypeVerification = {
    dataType,
    status,
    sourceCount,
    targetCount,
    matchedCount,
    // Never copied is missing from the target too, and counted with it.
    missingOnTarget: missingCount,
    ...(neverCopied > 0 ? { neverCopied } : {}),
    extraOnTarget: extraOnTarget.length,
    // What was actually compared, NOT what was asked for. The clamp in
    // `calculateSampleSize` makes these agree for the ledger-backed deps, where
    // `countItems` and `getSamples` read the same rows through the same filter.
    // This is the belt to that brace: it holds the invariant
    // `matches + mismatches + unavailable === checksumSampleSize` true by
    // construction, whatever a `getSourceSamples` implementation hands back. A
    // coverage number that can exceed what was examined is a number that can
    // only ever overstate.
    checksumSampleSize: sourceSamples.length,
    checksumMatches,
    checksumMismatches,
    checksumUnavailable,
    ...(cameAlong > 0 ? { cameAlong } : {}),
    ...(namesTaken > 0 ? { namesTaken } : {}),
    ...(address
      ? {
          addressChanges: {
            digest: address.digest,
            changed: address.changed,
            older: address.olderKeys.length,
            ...(unguardedCount > 0 ? { unguarded: unguardedCount } : {}),
            ...(leftCount > 0 ? { left: leftCount } : {}),
            ...(address.waitsFor !== undefined && waitingCount > 0
              ? { waitsFor: address.waitsFor === 'unguarded' || address.waitsFor === 'left' ? ('pass' as const) : address.waitsFor }
              : {}),
          },
        }
      : {}),
    totalBytesSource,
    totalBytesTarget,
    issues,
  };
  return { verification, contentHeld };
}

/**
 * Calculate sample size for checksum verification
 */
function calculateSampleSize(totalCount: number, config: VerificationConfig): number {
  if (totalCount === 0) return 0;

  const calculated = Math.floor(totalCount * (config.checksumSamplePercentage / 100));
  const wanted = Math.max(
    config.minSampleSize,
    Math.min(calculated, config.maxSampleSize)
  );
  // **Never ask for more items than exist.** `minSampleSize` is a floor on the
  // percentage, not a promise that many items are there to sample: with the
  // default floor of 10 and a domain holding 8, this returned 10, the ledger
  // returned the 8 it had, and the report published 10 as the sample size. The
  // self-host e2e printed the result on 2026-08-06 —
  //
  //     mail checksums: 8 match, 0 mismatch, 0 unavailable of 10 sampled
  //
  // — where 8 + 0 + 0 does not reach 10, so the report overstated how much of
  // the §20 gate's content leg had actually run. Nothing was mis-verified; the
  // coverage figure was simply larger than the coverage.
  return Math.min(wanted, totalCount);
}

/**
 * Compare two content pieces
 */
/**
 * Can this target-side sample content participate in a checksum comparison?
 *
 * `TargetEntry.contentHash` is optional, and the reindexers that omit it yield
 * an empty string here. Comparing a real source hash against '' is not a
 * mismatch — it is an absence of evidence, and must not be scored as failure.
 */
function isComparableContent(content: Uint8Array | string): boolean {
  return typeof content === 'string' ? content.length > 0 : content.byteLength > 0;
}

/**
 * Were these two hashes produced by the same algorithm?
 *
 * Canonical DAV fingerprints carry a version tag (`cal1:`, `card1:`, and
 * `zip1:` for a container hashed by its parts); mail and file hashes are bare
 * sha256 hex and have none. Comparing across versions — a ledger row written
 * by an older build against a value computed now — is meaningless, and
 * reporting it as a mismatch would manufacture corruption out of an upgrade.
 * Bare-vs-bare and tagged-vs-same-tag are comparable; anything else is not.
 *
 * ONE RULE, and this is the wrapper rather than the rule. The comparison is
 * `sameFingerprintVersion` in `dav-canonical.ts`, which `confirmation-pass.ts`
 * calls too; ADR-0046 rule (d) is what both are holding. What this adds is the
 * BYTES case: §20 samples arrive as `Uint8Array | string`, and two buffers are
 * raw content rather than fingerprints, so the scheme question does not apply
 * to them.
 */
function sameHashAlgorithm(a: Uint8Array | string, b: Uint8Array | string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return true;
  return sameFingerprintVersion(a, b);
}

function compareContent(
  a: Uint8Array | string,
  b: Uint8Array | string
): boolean {
  if (typeof a === 'string' && typeof b === 'string') {
    return a === b;
  }
  
  if (a instanceof Uint8Array && b instanceof Uint8Array) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }
  
  return false;
}

/**
 * Determine verification status based on metrics
 */
function determineVerificationStatus(
  matchPercentage: number,
  checksumMatchPercentage: number,
  missingCount: number,
  extraCount: number,
  config: VerificationConfig,
  sourceCount: number
): 'PASS' | 'WARN' | 'FAIL' {
  const totalDiscrepancies = missingCount + extraCount;
  // Only MISSING items count toward the failure threshold.
  //
  // This used to be `missingCount + extraCount`, which contradicted the
  // severities this same function's caller assigns: `MISSING_*` escalates to
  // ERROR past the threshold, `EXTRA_*` is unconditionally WARNING — and yet a
  // WARNING-severity finding was driving a FAIL status.
  //
  // The semantics differ, and only one of them is about the migration. A
  // missing item is data that did not arrive: that is what the gate exists to
  // catch. An extra item is data the DESTINATION already had, and it cannot
  // indicate that anything failed to copy. Counting it as failure made §20
  // unusable against any account that is not empty — including a stock
  // Nextcloud user, which ships a default calendar and address book with sample
  // content, and any customer migrating into a mailbox they already use.
  //
  // Extras still force WARN below, so they are never silently passed.
  const discrepancyPercentage = sourceCount > 0 ? missingCount / sourceCount : 0;

  // FAIL if any critical thresholds are not met
  if (
    matchPercentage < config.requiredMatchPercentage ||
    checksumMatchPercentage < config.requiredMatchPercentage ||
    discrepancyPercentage > config.maxDiscrepancyPercentage
  ) {
    return 'FAIL';
  }

  // WARN if there are any discrepancies (even within tolerance)
  if (totalDiscrepancies > 0) {
    return 'WARN';
  }
  
  // PASS only when no discrepancies and all thresholds met
  return 'PASS';
}

/**
 * HOW MUCH OF THE CONTENT LEG HAD EVIDENCE — the second axis of the verdict.
 *
 * `none` when not one sampled item across the report could be compared —
 * INCLUDING when nothing was sampled at all. Both mean the same thing to the
 * person reading it: the verdict rests on counts and sizes, and the content
 * leg has no evidence behind it either way.
 *
 * SUMMED OVER EVERY DOMAIN, deliberately, and not filtered the way
 * `calculateVerificationScore` below filters. That one AVERAGES, so a
 * not-measured domain's zeros would score a perfect 1.0 and pull the mean up;
 * it has to exclude them. This one adds counters up, and a domain that was
 * never measured contributes 0 to all three — `notMeasured` is the only thing
 * in this file that produces SKIPPED or NOT_VERIFIABLE, and it sets
 * `checksumSampleSize`, `checksumMatches`, `checksumMismatches` and
 * `checksumUnavailable` to zero together. A zero is already neutral in both
 * questions asked below, so the filter this function first carried could not
 * change a single answer: it read as a guarantee that nothing was holding up.
 * The guarantee it looked like — a mail-only migration is not dragged toward
 * `none` by the four domains the operator turned off — is real, and it rests
 * on those zeros. `says 'checked' when every sampled item really was compared`
 * runs with exactly those four SKIPPED domains in the report and pins it.
 */
function summariseContentEvidence(
  verifications: DataTypeVerification[]
): ContentEvidence {
  const compared = verifications.reduce((n, v) => n + v.checksumMatches + v.checksumMismatches, 0);
  const unavailable = verifications.reduce((n, v) => n + v.checksumUnavailable, 0);
  if (compared === 0) return 'none';
  return unavailable === 0 ? 'checked' : 'partial';
}

/**
 * Calculate overall verification status
 */
function calculateOverallStatus(
  verifications: DataTypeVerification[]
): 'PASS' | 'WARN' | 'FAIL' {
  // NOT_VERIFIABLE is a failure: the domain was asked for and could not be
  // checked, so the migration's completeness is unknown.
  //
  // SKIPPED is neutral. The operator turned that domain off deliberately — a
  // mail-only migration should not report WARN forever because it did not check
  // calendars. It is still never silent: the domain carries status SKIPPED, an
  // issue, and a line in `recommendations`.
  const hasFail = verifications.some(v => v.status === 'FAIL' || v.status === 'NOT_VERIFIABLE');
  const hasWarn = verifications.some(v => v.status === 'WARN');

  if (hasFail) return 'FAIL';
  if (hasWarn) return 'WARN';

  // BUT "every domain was skipped" IS NOT A PASS, and this is where the
  // neutrality above stops (found 2026-09-03 by the catch-all sweep that
  // followed workplan 0113's seventh fan-out).
  //
  // SKIPPED is neutral ONE AT A TIME. All of them at once is not a migration
  // that passed — it is a migration nobody looked at, and until now it read:
  //
  //     overallStatus: 'PASS'   score: 1   canProceedToCutover: true
  //
  // and `cutover-commands.ts` printed "Data verification passed".
  //
  // REACHABLE by two roads, both real. `verifyDomain` answers SKIPPED when a
  // domain is disabled in the config, and when the target cannot be read for
  // it AND the ledger recorded nothing (the `canVerifyTarget` branch above).
  // So a mapping with no domains selected, or one whose targets have no
  // reindexer and which has copied nothing, passed its own cutover gate with a
  // perfect score. That is the §20 gate reporting the absence of data as the
  // absence of problems, which is the exact shape hard rule 9 exists to forbid
  // and the same one the managed smoke's own "a verify that checked NOTHING is
  // not a pass" refuses.
  //
  // FAIL rather than WARN, by this function's own rule two comments up:
  // NOT_VERIFIABLE fails because the migration's completeness is unknown, and
  // nothing-measured is that same state reached by a different road.
  if (verifications.length > 0 && verifications.every((v) => v.status === 'SKIPPED')) {
    return 'FAIL';
  }

  return 'PASS';
}

/**
 * Calculate overall verification score
 */
function calculateVerificationScore(
  verifications: DataTypeVerification[],
  /** Domains held because nothing was compared on a target that can hash. */
  contentHeld: ReadonlySet<VerificationDomain>,
): number {
  // Only domains that were actually measured contribute. A SKIPPED or
  // NOT_VERIFIABLE domain has all-zero counts, which would otherwise score a
  // perfect 1.0 and pull the average UP — three unread domains would drown out
  // one genuinely bad one.
  const measured = verifications.filter(
    (v) => v.status !== 'SKIPPED' && v.status !== 'NOT_VERIFIABLE',
  );
  // ZERO, not one. A perfect score for a report that measured nothing is the
  // same lie `calculateOverallStatus` refuses above, and it is the half that
  // feeds `canProceedToCutover`'s `score >= 0.95` arm — so a WARN with no
  // measured domain would have walked through on a 1.0 it never earned.
  if (measured.length === 0) return 0;

  const totalScore = measured.reduce((sum, v) => {
    const matchRatio = v.sourceCount > 0 ? v.matchedCount / v.sourceCount : 1;
    // Nothing compared scores 1, no contrary evidence, for a target with no
    // way to hash, and 0 for one that could have answered and did not (0149
    // T4): the gate holds for that domain, and its score says the same.
    const checksumRatio =
      (v.checksumMatches + v.checksumMismatches) > 0
        ? v.checksumMatches / (v.checksumMatches + v.checksumMismatches)
        : contentHeld.has(v.dataType)
          ? 0
          : 1;
    return sum + (matchRatio * 0.7 + checksumRatio * 0.3);
  }, 0);
  
  return totalScore / measured.length;
}

/**
 * Generate recommendations based on verification results
 */
function generateRecommendations(
  verifications: DataTypeVerification[],
  overallStatus: 'PASS' | 'WARN' | 'FAIL',
  /** Domains held because nothing was compared on a target that can hash. */
  contentHeld: ReadonlySet<VerificationDomain>,
  /** Domains our own database failed on, each with its fault's reference (workplan 0182 T9). */
  ourFaults: ReadonlyMap<VerificationDomain, string>,
  /** The marker of a test migration, which is never switched over (workplan 0162 T3). */
  testMarker?: string,
): string[] {
  const recommendations: string[] = [];

  // First, because nothing below can open this cutover, and so that a test
  // whose every check passed is not told it is ready for one.
  if (testMarker !== undefined) recommendations.push(A_TEST_IS_NOT_SWITCHED_OVER.en);

  if (overallStatus === 'FAIL') {
    recommendations.push('Fix all errors before proceeding to cutover');
    recommendations.push('Review verification report for specific issues');
  }
  
  if (overallStatus === 'WARN') {
    recommendations.push('Review warnings and decide if cutover should proceed');
    recommendations.push('Consider additional verification for flagged items');
  }
  
  verifications.forEach(v => {
    const said = (prefix: string) => v.issues.some((i) => i.id === `${prefix}_${v.dataType}`);
    const ours = ourFaults.get(v.dataType);
    if (v.status === 'NOT_VERIFIABLE') {
      recommendations.push(
        // Our own database (workplan 0182 T9): nothing to put right at either
        // account, and the reference finds the error in our log.
        ours !== undefined
          ? `Cannot verify ${v.dataType}: something went wrong on our side, not at either account ` +
              `(reference ${ours}). Verify again.`
          : said(TARGET_UNREAD)
            ? `Cannot verify ${v.dataType}: the new provider did not answer for it (the issue ` +
                'quotes its answer). Put that right and verify again.'
            : `Cannot verify ${v.dataType}: no way to read the target for this domain. ` +
                `Either supply a reindexer for it or turn ${v.dataType} verification off explicitly.`,
      );
    }

    if (said(TARGET_FOLDER_MISSING)) {
      // Not "Re-sync": a pass skips every item the ledger records as copied,
      // so it would copy none of these back (0156 T2).
      recommendations.push(
        `Restore the ${v.dataType} folder in the new account (on Nextcloud: Deleted files), then ` +
          'verify again. A sync will not copy these back by itself: the record says they were ' +
          'copied.',
      );
      return;
    }

    if (v.status === 'SKIPPED') {
      recommendations.push(`${v.dataType} was not verified: ${v.issues[0]?.message ?? 'skipped'}`);
    }

    if (contentHeld.has(v.dataType)) {
      // Not the sentence below: its target has a way to hash, so counts alone
      // do not decide (0149 T4).
      recommendations.push(
        `No ${v.dataType} content was compared, though the new provider can be asked for it, so ` +
          `the cutover is held. Check the connection to the new account and verify again.`,
      );
    } else if (v.checksumUnavailable > 0) {
      recommendations.push(
        `${v.checksumUnavailable} sampled ${v.dataType} item(s) could not be content-verified ` +
          `(the target exposes no content hash); only count parity was checked for them.`,
      );
    }

    if (v.missingOnTarget > 0) {
      recommendations.push(
        `Re-sync ${v.missingOnTarget} missing ${v.dataType} item(s)`
      );
    }
    
    if (v.checksumMismatches > 0) {
      recommendations.push(
        `Investigate ${v.checksumMismatches} content mismatches in ${v.dataType}`
      );
    }
  });
  
  if (recommendations.length === 0) {
    recommendations.push('All verifications passed. Ready for cutover.');
  }
  
  return recommendations;
}
