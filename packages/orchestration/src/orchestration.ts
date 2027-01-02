// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Multi-domain sync orchestration, shared by the worker CLI and the self-host
 * entrypoint (workplan 0010 T2 — "extract/share it, don't fork it"). Runs each
 * enabled domain (mail via runShadowPass; calendar/contact/file via the DAV
 * runners) with per-domain migration_status tracking. Domain failures are
 * recorded and do not block the other domains.
 *
 * Importing this module has no side effects (unlike index.ts, which is the CLI
 * entrypoint and calls main()).
 */

import type {
  MappingConfig,
  MigrationStatusStore,
  DiscoveryStore,
  DiscoveryDomain,
  TenantId,
  MappingId,
  Ledger,
} from '@openmig/shared';
import {
  runShadowPass,
  runCalendarSync,
  runContactSync,
  runFileSync,
  runTaskSync,
  discoverSource,
  discoverTarget,
  type CountableTarget,
  runVerification,
  createRealVerificationDeps,
  type VerificationResult,
  applyDeletion,
  applyRelocation,
  autoApplyRelocations,
  OLD_COPIES_IN_ONE_PASS_MS,
  removeOldCopiesAsOrdered,
  type ApplyDeletionOutcome,
  type OpenedForStartingOver,
  failureSideOf,
  categoryOfAnAccountsFailure,
  copyingThe,
  textToKeep,
} from '@openmig/core';
import { createLedgerVerificationReader, letInWhatWaitedForRoom, readPathPhases } from '@openmig/ledger';
import {
  naturalKeyHash,
  calendarNaturalKeyHash,
  taskNaturalKeyHash,
  contactNaturalKeyHash,
  fileNaturalKeyHash,
  budgetPauseToReason,
  HALT_IN_WORDS,
  oldCopiesUnderWay,
  type BudgetPause,
  type HaltPause,
  type PassStopReason,
  type UnreadCollection,
} from '@openmig/shared';
import type { TargetReindexer } from '@openmig/shared';
import { buildDeps, buildDomainDeps, withTheLedgersMarker, type LedgerOptions } from './build-deps.ts';
import { openedAsItsPass } from './starting-over.ts';
import { accountAddressesOf, addressChangesForPass } from './address-changes-for-pass.ts';
import {
  GATE_NAME,
  asReindexer,
  fanOutTargets,
  type VerificationDomain,
} from './target-fan-out.ts';
import { mailSourceSideCount, withTheSourceSideCount, type OpenedWithCount, type SourceSideCount } from './source-side-count.ts';
import { discoverDomains, type DomainDiscoveryTask, type DomainDiscoveryOutcome } from './discovery.ts';
import { log, metrics as registry, MAX_ITEM_ATTEMPTS, leftOutInTheLog, loggableWords, type PassMetrics } from '@openmig/shared';
import { domainFailedEvent, recordAppEvent } from '@openmig/shared';
import { scannedNothingSaid, type ScannedNothing } from '@openmig/shared';
import {
  DISCOVERY_DOMAINS,
  DOMAIN_CONFIG_KEY,
  mailFolderLeftOut,
  notOwnedInTheCount,
  saysHowLargeAFolderIs,
  type CalendarFolder,
  type MailFolder,
} from '@openmig/shared';
import { sourceStillDecides, type PassPhases, type PathPhaseOf, type SourceAuthority } from '@openmig/shared';
import type { CursorStore, PassWindow } from '@openmig/shared';
import { discoveryWindowFor, planWindow, runWithWindow, type WindowedResult } from './recent-window-pass.ts';

/**
 * Feed one completed pass into the Prometheus registry (§19 dashboards).
 *
 * Labels are tenant/mapping ids and the fixed domain name ONLY. §17 treats
 * addresses and folder names as personal data, and a metrics store has
 * different retention and access than the ledger — `assertOpaqueLabel` in
 * metrics.ts refuses anything that looks like either.
 */
function recordPassMetrics(
  tenantId: string,
  mappingId: string,
  domain: DiscoveryDomain,
  outcome: DomainSyncResult,
): void {
  const labels = { tenant: tenantId, mapping: mappingId, domain };
  registry.itemsMigrated.inc({ ...labels, outcome: 'created' }, outcome.created);
  registry.itemsMigrated.inc({ ...labels, outcome: 'adopted' }, outcome.adopted);
  registry.itemsMigrated.inc({ ...labels, outcome: 'skipped' }, outcome.skipped);
  // Its own outcome label rather than folded into 'created': a rewrite is the
  // only thing this tool does that overwrites anything, so it has to be
  // countable on its own in §19's dashboards.
  registry.itemsMigrated.inc({ ...labels, outcome: 'updated' }, outcome.updated ?? 0);
  registry.itemsFailed.inc(labels, outcome.failed);
  // Parked failures are a GAUGE, not a counter: the question is "how many are
  // waiting for me right now", and it goes down when someone acts. Counted
  // per domain only — never per item, since the natural key of a file is a
  // path and §17 keeps those out of a metrics store.
  registry.itemsNeedingDecision.set(labels, outcome.needsDecision ?? 0);

  const m: PassMetrics | undefined = outcome.metrics;
  if (!m) return;
  registry.passDuration.observe(labels, m.wallMs / 1000);
  registry.passOverlap.set(labels, Number(m.overlap.toFixed(3)));
  if (m.items > 0) {
    registry.itemDuration.observe({ ...labels, phase: 'source_fetch' }, m.sourceFetchMs / m.items / 1000);
    registry.itemDuration.observe({ ...labels, phase: 'target_write' }, m.targetWriteMs / m.items / 1000);
  }
}

/**
 * The address table's counts of a contact, calendar or task pass, as the
 * outcome carries them (workplan 0168 S5): only those the pass said.
 */
function addressCountsOf(result: {
  readonly addressChanged?: number;
  readonly addressChangesWaiting?: number;
  readonly addressChangesUnguarded?: number;
  readonly addressChangesLeft?: number;
  readonly goneFromTarget?: number;
}): Pick<
  DomainSyncResult,
  'addressChanged' | 'addressChangesWaiting' | 'addressChangesUnguarded' | 'addressChangesLeft' | 'goneFromTarget'
> {
  return {
    ...(result.addressChanged !== undefined ? { addressChanged: result.addressChanged } : {}),
    ...(result.addressChangesWaiting !== undefined ? { addressChangesWaiting: result.addressChangesWaiting } : {}),
    ...(result.addressChangesUnguarded !== undefined ? { addressChangesUnguarded: result.addressChangesUnguarded } : {}),
    ...(result.addressChangesLeft !== undefined ? { addressChangesLeft: result.addressChangesLeft } : {}),
    ...(result.goneFromTarget !== undefined ? { goneFromTarget: result.goneFromTarget } : {}),
  };
}

export interface DomainSyncResult {
  domain: DiscoveryDomain;
  /**
   * How many collections the SOURCE listed, when this row came from a pass
   * that ran.
   *
   * Optional because the placeholder rows below — a domain the mapping never
   * enabled — listed nothing and were never asked to. A row that DID run and
   * reports `collectionsListed: 5, scanned: 0` found the account's five
   * collections and got no item out of any of them, which the summary line
   * calls out rather than printing the same zeros an empty source produces.
   */
  collectionsListed?: number;
  /** What a pass that scanned no item found (`DomainSyncResult.scannedNothing`), for its line below. */
  scannedNothing?: ScannedNothing;
  scanned: number;
  created: number;
  skipped: number;
  /** Already on the target under our natural key; not written. */
  adopted: number;
  /**
   * Rewritten because the source version moved on after we copied them — the
   * shadow-sync update path (§11.1).
   *
   * REQUIRED, and a zero where there is nothing to update. It was optional,
   * absent for mail on the grounds that mail messages are immutable — true of
   * the data, and exactly the shape that teaches every reader to default an
   * absent count to zero. The run log did precisely that, for every domain:
   * it printed `created` and `skipped` and nothing else, so a pass that
   * carried an owner's calendar edit across read identically to one that
   * carried nothing. A required count cannot be left out by a new branch.
   */
  updated: number;
  /**
   * This domain was not enabled for the mapping — the zeros are a placeholder
   * so status pollers see every domain, NOT a clean pass. Consumers deciding
   * "did this pass fail" must exclude these rows: counting them in the
   * denominator made "every domain failed" unreachable for any mapping with a
   * disabled domain (i.e. all of them), which put `succeeded` on a run whose
   * only real domain failed outright and silenced the 0030 outage email.
   * Found 2026-08-09 by the appliance runs-route test on its first execution.
   */
  disabled?: boolean;
  /**
   * Changed on the source but left alone because the target copy is the
   * CUSTOMER'S (adopted), not ours. A real source/target divergence, and the
   * only place it is visible.
   */
  changedButAdopted?: number;
  /**
   * Changed on the source after cutover and left as the target has them (the
   * owner, 2026-10-05: "Stop overwriting"; `DomainSyncResult.changedAfterCutover`).
   */
  changedAfterCutover?: number;
  /**
   * THE ADDRESS TABLE'S COUNTS (ADR-0055; workplan 0168 S5), carried as
   * `changedAfterCutover` is, and said in the run log below. Copies written
   * this pass with an address changed.
   */
  addressChanged?: number;
  /** Copies past the cutover that wait for *Apply the new addresses here too* (D5), over the whole data type. */
  addressChangesWaiting?: number;
  /** Copies an address change should reach that have no version to guard the write: left as they are (S1). */
  addressChangesUnguarded?: number;
  /** Copies an address change should reach whose source changed after the switch: left, never waiting (ADR-0055 decision 6). */
  addressChangesLeft?: number;
  /** Rewrites that found no copy on the target: not re-created (arch §11.1; B2). */
  goneFromTarget?: number;
  failed: number;
  /** Failures that have run out of automatic retries and need an owner decision. */
  needsDecision?: number;
  /** Items the owner accepted leaving behind. */
  leftBehind?: number;
  /**
   * Items the source now shows in a different collection from the one they were
   * copied into. Never acted on — §11.1 gives the owner authority over where
   * things live. A count only: the folder paths stay on the status surface.
   */
  moved?: number;
  /**
   * Rewrites the target refused because our copy had been edited there. The
   * source change was NOT applied and the item is now treated as the owner's.
   */
  conflicted?: number;
  /**
   * Rewrites not sent because the copy still lists guests the target would
   * mail (workplan 0160). The source change was NOT applied; the item stays
   * ours and is asked about again next pass. Calendar and task only.
   */
  keptForGuests?: number;
  /**
   * Items the source has stopped showing for long enough to be worth saying out
   * loud. Nothing was removed from the target — §11.1, hard rule 2.
   */
  deletions?: number;
  error?: string;
  /** Where this pass's wall time went; absent for a domain that did not run. */
  metrics?: PassMetrics;
  /**
   * Set when this data type's pass was told to stop while it copied
   * (2026-09-29): the migration paused or finished, or this data type stopped
   * by its owner. Not an error, and not a finish: its counts are what it did
   * copy, and the next firing continues from its cursors.
   */
  haltedBecause?: PassStopReason;
}


/**
 * The hostnames a source or target config talks to, for lane grouping.
 *
 * Unrecognised shapes return nothing, which is the safe answer: a domain whose
 * hosts we cannot name shares a lane with everything, so it runs sequentially
 * exactly as it always did.
 */
function endpointHost(endpoint: unknown): string | undefined {
  const e = endpoint as { url?: string; baseUrl?: string; host?: string };
  const raw = e?.url ?? e?.baseUrl;
  if (raw) {
    try {
      return new URL(raw).host;
    } catch {
      return undefined;
    }
  }
  return e?.host;
}

/**
 * Split domains into lanes that may safely run at the same time.
 *
 * Domains ran strictly one after another: email, then calendar, then contacts,
 * then files. Run #38 spent 939 seconds that way, and for most of it three of
 * the four servers involved were idle.
 *
 * They are not, however, independent of each other. Calendar, contacts and
 * files typically land on ONE server — a Nextcloud whose default SQLite is a
 * single-writer database that genuinely returns "database is locked" under
 * concurrent writes (that is why `requestWithRetry` exists). Running those
 * three at once is how you turn a slow migration into a failing one, which is
 * the lesson run #37 already charged us for once.
 *
 * So: two domains may overlap only if they touch NO host in common. Domains
 * sharing any host — source or target — collapse into one lane and stay
 * sequential within it; lanes run in parallel. On the usual mail-plus-DAV
 * shape that yields two lanes, and the total is the longer of the two rather
 * than the sum of everything.
 *
 * Order within a lane is preserved, so behaviour with a single lane is
 * byte-for-byte what it was.
 */
export function planDomainLanes(
  config: MappingConfig,
  domains: ReadonlyArray<DiscoveryDomain>,
): DiscoveryDomain[][] {
  const configFor = (domain: DiscoveryDomain): { source?: unknown; target?: unknown } | undefined =>
    config.domains?.[DOMAIN_CONFIG_KEY[domain]];

  // host -> index of the lane that already claimed it.
  const laneOfHost = new Map<string, number>();
  const lanes: DiscoveryDomain[][] = [];

  for (const domain of domains) {
    const domainConfig = configFor(domain);
    const hosts = [
      endpointHost(domainConfig?.source ?? config.source),
      endpointHost(domainConfig?.target ?? config.target),
    ].filter((h): h is string => h !== undefined);

    // A domain we cannot place by host joins the first lane, keeping the old
    // fully-sequential behaviour rather than guessing it is isolated. When it
    // is the first domain there is no lane yet, so open one.
    if (hosts.length === 0 && lanes.length === 0) {
      lanes.push([]);
    }
    const claimed =
      hosts.length === 0
        ? [0]
        : hosts.map((h) => laneOfHost.get(h)).filter((i): i is number => i !== undefined);
    const unique = [...new Set(claimed)].sort((a, b) => a - b);

    let lane: number;
    if (unique.length === 0) {
      lane = lanes.length;
      lanes.push([]);
    } else {
      // Shares hosts with more than one existing lane: merge them, because
      // running either alongside the other would put concurrent load on a
      // server that a lane boundary was supposed to protect.
      lane = unique[0]!;
      for (const other of unique.slice(1).reverse()) {
        lanes[lane]!.push(...lanes[other]!);
        lanes.splice(other, 1);
        for (const [host, idx] of laneOfHost) {
          if (idx === other) laneOfHost.set(host, lane);
          else if (idx > other) laneOfHost.set(host, idx - 1);
        }
      }
    }

    lanes[lane]!.push(domain);
    for (const host of hosts) laneOfHost.set(host, lane);
  }

  // Merging appends one lane's domains after another's, which can leave a
  // merged lane out of the caller's order. Any order within a lane is correct
  // — they are sequential either way — but a stable one keeps the "running N
  // lanes" log line readable and the tests deterministic.
  const rank = new Map(domains.map((d, i) => [d, i]));
  for (const lane of lanes) {
    lane.sort((a, b) => rank.get(a)! - rank.get(b)!);
  }

  return lanes.filter((l) => l.length > 0);
}

/**
 * Is this top-level source one the MAIL engine can open directly?
 *
 * The backward-compatibility rule ("no domains block → mail-only") predates
 * the domains block itself, when `imap-oauth2` was the only source there was.
 * `gmail` (workplan 0044) joins it because it is the same situation for a new
 * owner: a minimal mapping file naming a Gmail source and a mail target would
 * otherwise run NOTHING — every domain disabled, all passes skipped — which is
 * a silent no-op where the owner asked for a migration. (`graph-mail` is
 * deliberately not here: it shipped after the domains block and its docs have
 * always configured it under `domains.mail`, so widening it now would change
 * the behaviour of existing files rather than define a new one's.)
 */
export function isTopLevelMailSource(type: MappingConfig['source']['type']): boolean {
  return type === 'imap-oauth2' || type === 'gmail';
}

/**
 * Which domains a mapping config runs, and which it does not.
 *
 * Extracted from `runAllDomains` on 2026-09-04 so the answer can be asked
 * without a database, a container or a connector — because for a day nobody
 * could ask it at all, and the answer was wrong. Each domain reads the
 * `domains` key `DOMAIN_CONFIG_KEY` gives it, which is the same key the parser
 * fills, so this list and the config block cannot disagree about which domains
 * exist.
 *
 * Tasks get their own entry and their own lane, not a seat on the calendar's
 * (0113 T0, the owner: *"yes, correct that tasks move with task tick"*): a
 * mapping that ticked Calendar and not Tasks copies events and no to-dos, and
 * the reverse.
 */
export function domainsFromConfig(
  config: MappingConfig,
): Array<{ name: DiscoveryDomain; enabled: boolean }> {
  const domains = DISCOVERY_DOMAINS.map((name) => ({
    name,
    enabled: config.domains?.[DOMAIN_CONFIG_KEY[name]]?.enabled ?? false,
  }));

  // Backward compatibility: a config with no domains block but an IMAP source
  // runs mail only.
  const hasDomainConfig = config.domains && Object.values(config.domains).some((d) => d?.enabled);
  if (!hasDomainConfig && isTopLevelMailSource(config.source.type)) {
    domains.find((d) => d.name === 'email')!.enabled = true;
  }

  return domains;
}

/** A data type the mapping file switched off that still has copies on the target. */
export interface StoppedDomain {
  readonly domain: DiscoveryDomain;
  /** The number `itemsSynced` reports for it, so the line and the page agree. */
  readonly copies: number;
}

/**
 * WHAT EACH DATA TYPE THE MAPPING FILE SWITCHED OFF IS NOW (workplan 0125 T7).
 *
 * The owner, 2026-09-23: *"don't refuse but do the 3 steps"*. A switched-off
 * data type loses nothing: its copies and its ledger rows stay, and switching
 * it back on continues where it stopped. What was wrong is that it was silent.
 *
 * The appliance calls this at startup, so the status says `stopped` the moment
 * it is up rather than at the next pass, which is fifteen minutes away by
 * default and never comes for a paused migration. Each pass writes the same
 * state again through `runAllDomains`. A data type switched back on loses its
 * `stopped` here too, for the same reason in the other direction.
 *
 * Returns the stopped ones, with their counts, for the startup line.
 */
export async function recordSwitchedOff(
  config: MappingConfig,
  statusStore: MigrationStatusStore,
): Promise<StoppedDomain[]> {
  const tenantId = config.tenantId as TenantId;
  const mappingId = config.mappingId as MappingId;
  const stopped: StoppedDomain[] = [];
  for (const { name: domain, enabled } of domainsFromConfig(config)) {
    if (enabled) {
      await statusStore.markSwitchedOn(tenantId, mappingId, domain);
      continue;
    }
    const now = await statusStore.markSwitchedOff(tenantId, mappingId, domain);
    if (now.state === 'stopped') stopped.push({ domain, copies: now.copies });
  }
  return stopped;
}

/**
 * Run all enabled domains for one mapping config, with status tracking.
 *
 * `phaseOf` is each data type's phase (`readPathPhases`, ledger), read by the
 * caller immediately before the pass, and what it schedules by: which data
 * types it moves past, and in which words. `phasesNow` is the same reader,
 * handed in so it can be asked AGAIN (2026-10-05). Both are REQUIRED and come
 * before `ledger` on purpose: this is the appliance's half of 0117 D4, and a
 * pass that does not know which phase it is running in must not compile.
 * `ledger` is required too since workplan 0138 T1 part 2: a pass is handed its
 * ledger and opens none from `DATABASE_URL`.
 *
 * From `phasesNow`, read when each data type STARTS, `sourceStillDecides`
 * decides whether that data type carries deletion detectors at all — see
 * `runDomainSync`'s `sourceIsAuthorityOnExistence` (workplan 0128 T5) — and
 * the same question is handed to its pass to ask again before it concludes
 * anything (`stillTheAuthority`), and to the relocation auto-apply before it
 * removes anything. Read once per firing, as it was until 2026-10-05, a data
 * type that started hours after the owner pressed execute was handed the
 * answer from before it, and read the old system's bin after cutover.
 *
 * `runsNow` is whether one data type's passes run now. The appliance hands it
 * `pathRunsNow` of the same phases, so its pass moves on past a data type that
 * no longer runs while the others do (its own cutover past its grace period, or
 * ended), as the managed pass does (`passStepBefore`, worker). The standalone
 * worker hands the same since 2026-10-05, read on every firing; until then it
 * read its migration once, when it started, and ran every data type its
 * configuration enabled. Absent, every data type runs.
 *
 * `whyItStops` is the migration's answer asked AGAIN, per data type, once the
 * firing is under way (2026-09-29): null to go on, or why this data type must
 * stop. `runsNow` and `phaseOf` are read once, before the firing, and a firing
 * on a first copy can run for days; a Finish, a pause set by hand or a data
 * type its owner stopped then waited for all of it. So it is asked before each
 * data type, before anything is built for it — the appliance's
 * `passStepBefore`, which it never had — and handed to each data type's pass,
 * which asks it from inside at most once every `PASS_REREAD_EVERY_MS`. The
 * appliance hands `stopReasonOf(stepFrom(readPathPhases(…), domain))`, the
 * decision the managed pass makes, and so does the standalone worker since
 * 2026-10-05. Absent, nothing can tell the pass to stop: the tests that
 * script the loop's clock.
 */
export async function runAllDomains(
  config: MappingConfig,
  statusStore: MigrationStatusStore,
  phaseOf: PathPhaseOf,
  phasesNow: () => Promise<PassPhases>,
  ledger: LedgerOptions,
  runsNow: (domain: DiscoveryDomain) => boolean = () => true,
  whyItStops?: (domain: DiscoveryDomain) => Promise<PassStopReason | null>,
  // Whether the pass came by itself, so that a draft may rest (0092 T19).
  draftsRest = false,
): Promise<DomainSyncResult[]> {
  const results: DomainSyncResult[] = [];
  const domains = domainsFromConfig(config);

  const tenantId = config.tenantId as TenantId;
  const mappingId = config.mappingId as MappingId;

  // Each data type's own phase, from the database and never from the config,
  // spread onto that data type's deps below (0117 D4, 0128 T5): read when the
  // data type starts, and asked again by its pass before it concludes anything
  // (2026-10-05). Not the firing's reading, which can be hours old by then.
  const authority = async (domain: DiscoveryDomain): Promise<SourceAuthority> => ({
    sourceIsAuthorityOnExistence: sourceStillDecides(await phasesNow(), domain),
    stillTheAuthority: async () => sourceStillDecides(await phasesNow(), domain),
  });

  // The question the loop asks from inside a data type's pass, about that data
  // type (2026-09-29), spread onto its deps beside `authority`. Nothing at all
  // when nobody handed one in, so the loop reads no clock for it.
  const askedWhy = (domain: DiscoveryDomain) =>
    whyItStops ? { whyItStops: () => whyItStops(domain) } : {};

  // Every domain gets a status row and a decision, enabled or not, before any
  // work starts — so a caller polling status never sees a domain that simply
  // is not there yet. A switched-off one is `stopped` when it has copies and
  // `skipped` when it has none (0125 T7), never the one word for both.
  for (const { name: domain, enabled } of domains) {
    await statusStore.initDomainStatus(tenantId, mappingId, domain);
    if (!enabled) {
      await statusStore.markSwitchedOff(tenantId, mappingId, domain);
      results.push({ domain, scanned: 0, created: 0, updated: 0, skipped: 0, adopted: 0, failed: 0, disabled: true });
    }
  }

  // A data type that no longer runs while the others do is moved past, and
  // said, rather than stopping the whole pass (0128 T5). Its status row keeps
  // what its last pass wrote: nothing failed, and nothing was copied.
  const running: DiscoveryDomain[] = [];
  for (const { name: domain, enabled } of domains) {
    if (!enabled) continue;
    if (runsNow(domain)) {
      running.push(domain);
    } else if (phaseOf(domain).stopped === true) {
      // Its owner stopped it (0128 T4): said as such, not as an ending.
      log.info(
        `[Worker] skipped ${domain}: you stopped this data type — nothing failed, ` +
          'its copies stay, and resuming continues where it stopped',
      );
    } else {
      log.info(
        `[Worker] skipped ${domain}: this data type no longer runs passes ` +
          '(its own cutover is past its grace period, or it has ended) — nothing failed',
      );
    }
  }

  const lanes = planDomainLanes(config, running);
  if (lanes.length > 1) {
    log.info(
      `[Worker] running ${lanes.length} domain lanes in parallel: ` +
        lanes.map((l) => l.join('+')).join(' | '),
    );
  }

  const runLane = async (lane: ReadonlyArray<DiscoveryDomain>): Promise<void> => {
    for (const domain of lane) {
      await runOneDomain(domain);
    }
  };

  // THE ADDRESS TABLE (ADR-0055; workplan 0168 §4.3), read once at the start
  // of each contact, calendar and task pass, inside its `try`: a table the
  // ledger refuses is that data type's failure, never an empty table. The
  // press past a cutover (D5) is the migration's own, read with its phases,
  // and so is its start, before which an event that was over keeps its
  // addresses (the owner, 2026-11-23).
  const addressChangesOf = async (passLedger: Ledger) => {
    const phases = await phasesNow();
    const changes = await addressChangesForPass(
      passLedger,
      tenantId,
      accountAddressesOf(
        config.source as unknown as Record<string, unknown>,
        config.target as unknown as Record<string, unknown>,
      ),
      phases?.addressChangesApplied,
      phases?.createdAt,
    );
    return changes ? { addressChanges: changes } : {};
  };

  async function runOneDomain(domain: DiscoveryDomain): Promise<void> {
    // Collected per domain rather than read back off the end of the shared
    // array: with lanes in flight at once, `results[results.length - 1]` is no
    // longer this domain's result.
    let outcome: DomainSyncResult | undefined;

    /**
     * A PAUSED DOMAIN IS NOT A COMPLETED ONE — the appliance's half.
     *
     * The byte ceiling (workplan 0090 T4) has reached this function since
     * 2026-08-26 with nobody reading it: every branch below dropped
     * `budgetPause` on the floor and fell through to `markCompleted`, so an
     * appliance copying a Gmail mailbox stopped at 2 500 MB and reported the
     * mailbox finished. The managed dispatcher had the same hole and it was
     * closed there first; leaving this one open would be exactly the edition
     * split hard rule 5 forbids, in the edition where the owner has nobody to
     * phone about it.
     *
     * The pass deadline is NOT read here, and that is not an omission: it is
     * the runner's kill this appliance does not have, so no pass here has a
     * deadline to reach.
     *
     * The stop a pass was TOLD to make is (2026-09-29): every branch below
     * hands its pass the question (`askedWhy`) and carries its answer out, as
     * it carries the ceiling, and a data type that heard it is neither
     * completed nor paused.
     */
    let budgetPause: BudgetPause | undefined;
    let haltPause: HaltPause | undefined;
    /**
     * The collections the pass could not list and skipped (0055 T3 (e), the
     * owner's "2a"). Not a finished data type either, for the pause's reason:
     * they are asked for again on the next pass. So the domain keeps its
     * `in_progress`, and the status row names them instead.
     */
    let unread: ReadonlyArray<UnreadCollection>;
    /**
     * Phase A of this data type ran and did not reach the end, so phase B did
     * not run and its first copy is not complete (workplan 0170 §3.2 5).
     */
    let firstCopyOwed = false;
    /**
     * This data type's pass, with the window it owes (workplan 0170 §3): the
     * last 90 days first, then the rest, or a 90-day migration's window.
     */
    const withWindow = async <R extends WindowedResult>(
      cursors: CursorStore | undefined,
      run: (window: PassWindow | undefined) => Promise<R>,
    ): Promise<R> => {
      const plan = await planWindow({
        tenantId,
        mappingId,
        domain,
        cursors,
        ...(config.recentOnly ? { recentOnly: config.recentOnly } : {}),
        copiedOnce: async () =>
          (await statusStore.getStatus(tenantId, mappingId)).some((s) => s.domain === domain && !!s.completedAt),
      });
      const ran = await runWithWindow({ tenantId, mappingId, domain, cursors, plan, run });
      firstCopyOwed = ran.firstCopyOwed;
      return ran.result;
    };

    try {
      // ASKED FIRST, before anything is built for this data type (2026-09-29):
      // the appliance's between-types re-read. Its firing's reading above is
      // as old as the firing, and a data type after a long first copy of mail
      // may start hours later. Not started is not failed: its status row keeps
      // what its last pass wrote, as a data type moved past above keeps it.
      // Inside the `try`, so a question that could not be answered is this
      // data type's failure, recorded below, and not a lane that silently
      // stops running the data types after it (hard rule 9).
      const before = whyItStops ? await whyItStops(domain) : null;
      if (before) {
        log.info(`[Worker] ${domain}: not started — ${HALT_IN_WORDS[before]}; nothing failed`);
        return;
      }

      await statusStore.markInProgress(tenantId, mappingId, domain);

      // This data type's phase as it starts, and its question for later.
      const startsAs = await authority(domain);
      // And whether this is a test migration (workplan 0162): its marker, as
      // the same reader carries it, handed to the builders below, so every
      // source this data type builds is wrapped as the managed builders wrap
      // theirs. The database keeps the marker as it was written, so whenever
      // it is read, it is the same answer. Absent, the handle is as it was.
      const builtWith = withTheLedgersMarker(ledger, await phasesNow());

      // Each builder opens a Postgres pool; always release it after the pass
      // (finally) so a long-running scheduler never leaks a pool per domain.
      if (domain === 'email') {
        const deps = {
          ...(await buildDeps(config, builtWith)),
          ...startsAs,
          ...askedWhy(domain),
          ...(draftsRest ? { draftsRest } : {}),
        };
        try {
          const result = await withWindow(deps.cursors, (window) =>
            runShadowPass(window ? { ...deps, window } : deps),
          );
          if (result.draftsWaiting) {
            log.info(
              `[Worker] ${domain}: ${result.draftsWaiting} draft(s) somebody wrote to within the last day were left ` +
                'for a later pass, which copies each once it has rested a day. Sync now takes them along as they are.',
            );
          }
          // The day's ceiling, carried out of the branch (see budgetPause above).
          budgetPause = result.budgetPause;
          // And the stop it was told to make, the same way (see haltPause above).
          haltPause = result.haltPause;
          // And the collections it could not list (see `unread` above).
          unread = result.unreadCollections ?? [];
          // `updated` carried like every other branch below. Mail delegates to
          // the same `runDomainSync`, so it reports one; this was the only
          // branch that dropped it, and the appliance's run log printed what
          // this object held.
          outcome = { domain, collectionsListed: result.collectionsListed, ...(result.scannedNothing ? { scannedNothing: result.scannedNothing } : {}), scanned: result.scanned, created: result.created, updated: result.updated, skipped: result.skipped, adopted: result.adopted ?? 0, moved: result.moved ?? 0, failed: 0, ...(result.metrics ? { metrics: result.metrics } : {}) };
          // Said out loud, every pass. Quietly not copying someone's Deleted
          // Items is the same class of failure as quietly copying it, and this
          // is the only place the choice becomes visible during a run.
          if (result.excludedCollections?.length) {
            log.info(
              `[Worker] ${domain}: left behind ${result.excludedCollections.join(' and ')} ` +
                '— configured via excludeSpecialUse (default: trash, junk). Set it to [] to ' +
                'migrate those folders too.',
            );
          }
        } finally {
          await deps.close();
        }
      } else if (domain === 'calendar') {
        const built = {
          ...buildDomainDeps(config, 'calendar', builtWith),
          ...(config.calendars ? { calendars: config.calendars } : {}),
          ...startsAs,
          ...askedWhy(domain),
        };
        try {
          const deps = { ...built, ...(await addressChangesOf(built.ledger)) };
          const result = await withWindow(deps.cursors, (window) =>
            runCalendarSync(window ? { ...deps, window } : deps),
          );
          // Said every pass, as mail's Trash and Spam above: how many, and
          // never which, since a calendar is often called after a person.
          if (result.leftToTheirOwner) {
            log.info(
              `[Worker] ${domain}: ${result.leftToTheirOwner} calendar(s) somebody else shares with this ` +
                "account left to their owner's migration. Add a calendar's path to calendars.copyNotOwned " +
                'in the mapping file to copy it anyway.',
            );
          }
          // The day's ceiling, carried out of the branch (see budgetPause above).
          budgetPause = result.budgetPause;
          // And the stop it was told to make, the same way (see haltPause above).
          haltPause = result.haltPause;
          // And the collections it could not list (see `unread` above).
          unread = result.unreadCollections ?? [];
          outcome = {
            domain,
            collectionsListed: result.collectionsListed,
            ...(result.scannedNothing ? { scannedNothing: result.scannedNothing } : {}),
            scanned: result.scanned,
            created: result.created,
            skipped: result.skipped,
            adopted: result.adopted,
            updated: result.updated,
            changedButAdopted: result.changedButAdopted,
            changedAfterCutover: result.changedAfterCutover,
            failed: result.failed,
            needsDecision: result.needsDecision,
            leftBehind: result.leftBehind,
            moved: result.moved,
            conflicted: result.conflicted,
            keptForGuests: result.keptForGuests,
            deletions: result.deletions.length,
            ...addressCountsOf(result),
            // Where the pass's time went, and what lastPass says (0168 S5):
            // recorded by markCompleted below, which this outcome never
            // carried, so the appliance's data types had no lastPass at all.
            metrics: result.metrics,
          };
        } finally {
          await built.close();
        }
      } else if (domain === 'contact') {
        const built = { ...buildDomainDeps(config, 'contact', builtWith), ...startsAs, ...askedWhy(domain) };
        try {
          const deps = { ...built, ...(await addressChangesOf(built.ledger)) };
          const result = await runContactSync(deps);
          // The day's ceiling, carried out of the branch (see budgetPause above).
          budgetPause = result.budgetPause;
          // And the stop it was told to make, the same way (see haltPause above).
          haltPause = result.haltPause;
          // And the collections it could not list (see `unread` above).
          unread = result.unreadCollections ?? [];
          outcome = {
            domain,
            collectionsListed: result.collectionsListed,
            ...(result.scannedNothing ? { scannedNothing: result.scannedNothing } : {}),
            scanned: result.scanned,
            created: result.created,
            skipped: result.skipped,
            adopted: result.adopted,
            updated: result.updated,
            changedButAdopted: result.changedButAdopted,
            changedAfterCutover: result.changedAfterCutover,
            failed: result.failed,
            needsDecision: result.needsDecision,
            leftBehind: result.leftBehind,
            moved: result.moved,
            conflicted: result.conflicted,
            deletions: result.deletions.length,
            ...addressCountsOf(result),
            metrics: result.metrics,
          };
        } finally {
          await built.close();
        }
      } else if (domain === 'task') {
        // ITS OWN BRANCH, and the trailing `else` below is narrowed to `file`
        // so that the next domain added to DISCOVERY_DOMAINS cannot repeat
        // this (workplan 0113, the seventh fan-out).
        //
        // Until 2026-09-03 there was no branch here at all, and `task` fell
        // into the file `else`: a selected task domain built FILE deps, ran a
        // FILE pass, copied nothing because that pass is idempotent, and was
        // then marked COMPLETED. Not a skip — a wrong pass reporting success.
        // Found on the owner's machine by the managed smoke's task-lane
        // assertion (T7) against a source holding two VTODOs.
        //
        // T5 widened five LISTS and none of them helped, for the same reason
        // the fifth fan-out's own note gives about array literals: a bare
        // `else` is never a compile error either. It is the meaner of the two,
        // because an absent branch omits work while a catch-all does the wrong
        // work and says it went fine.
        const built = { ...buildDomainDeps(config, 'task', builtWith), ...startsAs, ...askedWhy(domain) };
        try {
          const deps = { ...built, ...(await addressChangesOf(built.ledger)) };
          const result = await runTaskSync(deps);
          // The day's ceiling, carried out of the branch (see budgetPause above).
          budgetPause = result.budgetPause;
          // And the stop it was told to make, the same way (see haltPause above).
          haltPause = result.haltPause;
          // And the collections it could not list (see `unread` above).
          unread = result.unreadCollections ?? [];
          outcome = {
            domain,
            collectionsListed: result.collectionsListed,
            ...(result.scannedNothing ? { scannedNothing: result.scannedNothing } : {}),
            scanned: result.scanned,
            created: result.created,
            skipped: result.skipped,
            adopted: result.adopted,
            updated: result.updated,
            changedButAdopted: result.changedButAdopted,
            changedAfterCutover: result.changedAfterCutover,
            failed: result.failed,
            needsDecision: result.needsDecision,
            leftBehind: result.leftBehind,
            conflicted: result.conflicted,
            keptForGuests: result.keptForGuests,
            deletions: result.deletions.length,
            ...addressCountsOf(result),
            metrics: result.metrics,
          };
        } finally {
          await built.close();
        }
      } else if (domain === 'file') {
        const deps = { ...buildDomainDeps(config, 'file', builtWith), ...startsAs, ...askedWhy(domain) };
        // Captured BEFORE the pass: ADR-0031's survived-a-pass gate compares
        // each relocation's recording date against this, so a move this very
        // pass records is never auto-applied by the same pass that made it.
        const passStartedAt = new Date().toISOString();
        try {
          const result = await withWindow(deps.cursors, (window) =>
            runFileSync({
              ...deps,
              ...(config.targetFolderPrefix !== undefined
                ? { targetFolderPrefix: config.targetFolderPrefix }
                : {}),
              ...(window ? { window } : {}),
            }),
          );
          // The day's ceiling, carried out of the branch (see budgetPause above).
          budgetPause = result.budgetPause;
          // And the stop it was told to make, the same way (see haltPause above).
          haltPause = result.haltPause;
          // And the collections it could not list (see `unread` above).
          unread = result.unreadCollections ?? [];
          outcome = {
            domain,
            collectionsListed: result.collectionsListed,
            ...(result.scannedNothing ? { scannedNothing: result.scannedNothing } : {}),
            scanned: result.scanned,
            created: result.created,
            skipped: result.skipped,
            adopted: result.adopted,
            updated: result.updated,
            changedButAdopted: result.changedButAdopted,
            changedAfterCutover: result.changedAfterCutover,
            failed: result.failed,
            needsDecision: result.needsDecision,
            leftBehind: result.leftBehind,
            moved: result.moved,
            conflicted: result.conflicted,
            deletions: result.deletions.length,
            // As the three branches above: the pass's metrics, for lastPass.
            metrics: result.metrics,
          };
          // Counts alone (workplan 0168): which files they are, the confirmed list and the report say (0058 T23).
          if (result.namesTaken) {
            log.info(
              `[Worker] file: ${result.namesTaken} file(s) not copied: another file has the name at the destination. ` +
                'It is left alone, and ours is copied once the name is free there.',
            );
          }
          // Auto-apply (ADR-0031, accepted 2026-08-16): only after a completed
          // pass, only when the mapping opted in, and only through the same
          // applyRelocation a human's button presses — the function narrates
          // itself in the log, which is the appliance's durable record.
          //
          // Never after a pass that was told to stop (2026-09-29): applying a
          // relocation removes the old copy on the target, the very kind of
          // write a pause or a stop forbids.
          //
          // And asked again here rather than read off the pass's answer alone
          // (review, 2026-09-29): the pass asks at its gates, at most once
          // every PASS_REREAD_EVERY_MS, and its last gate is before its last
          // item, so a stop set during the last large upload is one it never
          // hears. Only when there is an apply to withhold, so a mapping that
          // never opted in pays nothing for it, and only when somebody handed
          // the question in.
          //
          // And before that the old copies that somebody ordered with one press (0058 T31), by the same rule.
          const mine = deps.cursors === undefined ? undefined : { cursors: deps.cursors, tenantId, mappingId };
          const ordered = mine !== undefined && (await oldCopiesUnderWay(mine)) !== undefined;
          if (config.autoApplyRelocations === true || ordered) {
            const toldToStop = haltPause?.reason ?? (whyItStops ? await whyItStops('file') : null);
            if (toldToStop === null && ordered && mine !== undefined) {
              await removeOldCopiesAsOrdered(
                {
                  ...mine,
                  domain: 'file',
                  ledger: deps.ledger,
                  target: deps.target,
                  stillTheAuthority: deps.stillTheAuthority,
                  ...(whyItStops ? { whyItStops: () => whyItStops('file') } : {}),
                  ...(config.targetFolderPrefix !== undefined ? { targetFolderPrefix: config.targetFolderPrefix } : {}),
                  ...(deps.concurrency !== undefined ? { concurrency: deps.concurrency } : {}),
                },
                Date.now() + OLD_COPIES_IN_ONE_PASS_MS,
              );
            }
            if (toldToStop === null && config.autoApplyRelocations === true) {
              await autoApplyRelocations(
                {
                  tenantId,
                  mappingId,
                  domain: 'file',
                  ledger: deps.ledger,
                  target: deps.target,
                  autoApplyRelocations: true,
                  // The file data type's phase, asked fresh at the apply from
                  // the reader this firing was handed: after cutover the apply
                  // removes nothing, and says so itself (2026-10-05).
                  stillTheAuthority: deps.stillTheAuthority,
                  ...(config.targetFolderPrefix !== undefined
                    ? { targetFolderPrefix: config.targetFolderPrefix }
                    : {}),
                },
                passStartedAt,
              );
            }
            if (toldToStop !== null) {
              log.info(
                `[Worker] file: relocation auto-apply not run, because ${HALT_IN_WORDS[toldToStop]}: ` +
                  'removing an old copy on the target is work too. The moves stay open, and a later ' +
                  'pass applies them by the same rules once the migration runs again.',
              );
            }
          }
        } finally {
          await deps.close();
        }
      } else {
        // NOT a fallback — a refusal. Every branch above tests a domain by
        // name, so reaching here means DISCOVERY_DOMAINS grew and this chain
        // did not. Throwing is the whole point of the seventh fan-out's fix:
        // the previous version of this line was `else { …runFileSync }`, which
        // gave the new domain a wrong pass and a `markCompleted`. A throw
        // leaves the domain's status row in `in_progress` and surfaces in the
        // run log, which is what an unimplemented domain should look like.
        throw new Error(
          `no sync pass is implemented for the '${domain}' domain — it is in DISCOVERY_DOMAINS ` +
            'and enabled for this mapping, but runOneDomain has no branch for it. Add one ' +
            'beside the others rather than letting it fall through to another domain\'s pass.',
        );
      }

      if (haltPause) outcome = { ...outcome, haltedBecause: haltPause.reason };
      results.push(outcome);
      // ROOM AGAIN IN AN ACCOUNT THAT WAS FULL (2026-12-30; workplan 0110), as
      // the managed pass asks it: before the row forgets that the pass before
      // found no room.
      const letIn = await letInWhatWaitedForRoom(
        ledger.ledgerDb,
        tenantId,
        mappingId,
        domain,
        outcome.created + (outcome.updated ?? 0),
      );
      if (letIn > 0) {
        log.info(
          `[Worker] ${domain}: there is room in the new account again, so ${letIn} item(s) that did not fit ` +
            'there before are tried again on the next pass.',
        );
      }
      if (haltPause) {
        // Stopped because it was told to, not finished, and not paused in the
        // status row's sense either: that reason is a ceiling or a hold the
        // owner needs telling about, and this one is their own act or their
        // migration's. The row keeps `in_progress`, as a stopped pass's does.
        log.info(
          `[Worker] ${domain}: stopped while copying after ${haltPause.ranForMs}ms, because ` +
            `${HALT_IN_WORDS[haltPause.reason]}` +
            (haltPause.collectionsNotReached
              ? `, with ${haltPause.collectionsNotReached} collection(s) not reached`
              : '') +
            '. Nothing failed and nothing is owed a retry; the cursors stayed where they are ' +
            'and the next pass continues from them when it runs again.',
        );
      } else if (budgetPause) {
        // Stopped, not finished. See `budgetPause` above for why this branch
        // exists at all. The pass metrics are still recorded — they measure
        // the work this pass DID, which is real however it ended — but the
        // domain keeps its `in_progress` state and gains a reason.
        await statusStore.markPaused(tenantId, mappingId, domain, budgetPauseToReason(budgetPause));
        log.info(
          `[Worker] ${domain}: stopped at the day's download budget for ${budgetPause.provider} ` +
            `(${budgetPause.spentBytes} of ${budgetPause.ceilingBytes} bytes)` +
            (budgetPause.windowResetsAt
              ? `, which resets at ${budgetPause.windowResetsAt}`
              : '') +
            '. Nothing failed and nothing is owed a retry; the cursors stayed where they are ' +
            'and the next scheduled pass continues from them.',
        );
      } else if (firstCopyOwed) {
        // Phase A stopped short of the end without a pause or a stop this
        // branch was told of: the next firing runs it again, and the data
        // type's first copy is not complete until phase B is. Not for a
        // collection it left out, which phase B asks for again (2026-12-24).
        log.info(
          `[Worker] ${domain}: the last 90 days are not all in yet, so the older items wait ` +
            'for the next pass; nothing failed.',
        );
        // And what an earlier pass failed on is over: this one threw nothing.
        await statusStore.forgetTheLastFailure?.(tenantId, mappingId, domain);
      } else if (unread.length === 0) {
        await statusStore.markCompleted(tenantId, mappingId, domain, outcome.metrics);
      }
      // After the pause's own write, which clears the last error, so the note
      // stands; and on every pass that returned, so a note an earlier pass
      // wrote goes once the collection is read.
      await statusStore.noteUnreadCollections?.(tenantId, mappingId, domain, unread);
      if (unread.length > 0) {
        // Without the collections' names, like the engine's own lines: the
        // status row is where the owner reads those.
        const said = leftOutInTheLog(unread);
        log.warn(`[Worker] ${domain}: ${said.sentence} Refs: ${said.answers.map((a) => a.reference).join(', ')}.`);
      }
      recordPassMetrics(tenantId, mappingId, domain, outcome);
      // `adopted` is reported alongside the rest: a pass that created nothing
      // because the destination already held the data reads very differently
      // from one that created nothing because we had already migrated it.
      // "stopped" rather than "complete" for a pass that stopped, as the managed
      // runner says "paused": a line that calls a stopped data type complete is
      // the untruth the status row above was kept from telling.
      const stopped = haltPause !== undefined || budgetPause !== undefined;
      const foundNothing = scannedNothingSaid(outcome.scannedNothing);
      log.info(
        `[Worker] ${domain} sync ${stopped ? 'stopped' : 'complete'}: scanned=${outcome.scanned}, created=${outcome.created}, ` +
          `updated=${outcome.updated ?? 0}, adopted=${outcome.adopted}, skipped=${outcome.skipped}` +
          // A DOMAIN THAT LISTED COLLECTIONS AND SCANNED NOTHING SAYS SO, here
          // too. `scanned=0` alone reads the same for an empty source and for
          // five calendars none of whose items could be listed — which is the
          // silence a wedged calendar domain lived in for days (2026-09-11).
          // Not for a pass that stopped before its first item: it did not find
          // nothing, it did not look. And not as that for a pass that read
          // since its cursors and found nothing new. The pass says which it
          // was, and says neither when it stopped
          // (`a-pass-that-scanned-nothing.ts`, 2026-12-25).
          (foundNothing ? ` — ${foundNothing.words}` : ''),
      );
      // Only when there is something to say. These are items the source
      // changed and we deliberately did NOT change on the target, which is a
      // decision about the customer's own data (§11.2) — never a silence.
      // The decision queue (§11.2). Loud, because these are the items that will
      // NOT be at the target when the owner cuts over unless someone acts.
      if (outcome.needsDecision) {
        log.warn(
          `[Worker] ${domain}: ${outcome.needsDecision} item(s) have failed ` +
            `${MAX_ITEM_ATTEMPTS} times and are no longer being retried. Review them at ` +
            'GET /failures, then either retry (once the cause is fixed) or accept ' +
            'leaving them behind. Until then they count as missing on the target and ' +
            'the §20 verification gate will say so.',
        );
      }
      if (outcome.leftBehind) {
        log.info(
          `[Worker] ${domain}: ${outcome.leftBehind} item(s) skipped — previously accepted ` +
            'as left behind by the owner.',
        );
      }
      if (outcome.changedButAdopted) {
        log.warn(
          `[Worker] ${domain}: ${outcome.changedButAdopted} item(s) changed on the source but ` +
            'were left as the destination already had them (adopted, never written by us). ' +
            'Non-destructive by hard rule 2; the owner decides whether to replace them.',
        );
      }
      if (outcome.changedAfterCutover) {
        log.info(
          `[Worker] ${domain}: ${outcome.changedAfterCutover} item(s) changed on the source after ` +
            'cutover and were left as the destination has them: after cutover a change there no ' +
            'longer overwrites a copy here. New items are still copied.',
        );
      }
      // The address table's counts (ADR-0055; workplan 0168 S5), said as the
      // change after cutover is: counts only, never an address.
      if (outcome.addressChanged) {
        log.info(`[Worker] ${domain}: ${outcome.addressChanged} item(s) written with a new address (ADR-0055).`);
      }
      if (outcome.addressChangesWaiting) {
        log.info(
          `[Worker] ${domain}: ${outcome.addressChangesWaiting} item(s) wait for a change of the address ` +
            'table past the cutover, and were left as the destination has them. They change only when ' +
            'somebody presses Apply the new addresses here too on the migration.',
        );
      }
      if (outcome.addressChangesUnguarded) {
        log.warn(
          `[Worker] ${domain}: ${outcome.addressChangesUnguarded} item(s) were not changed for a new ` +
            'address: no version was recorded to guard the write, so an edit somebody made there could ' +
            'not be told apart from our copy. They keep the old address and are checked as copied.',
        );
      }
      if (outcome.addressChangesLeft) {
        log.info(
          `[Worker] ${domain}: ${outcome.addressChangesLeft} item(s) were changed at the source after the ` +
            'cutover and are not updated, the new address included: Apply the new addresses here too ' +
            'leaves them as they are (ADR-0055 decision 6).',
        );
      }
      if (outcome.goneFromTarget) {
        log.warn(
          `[Worker] ${domain}: ${outcome.goneFromTarget} item(s) were to be rewritten, but their copies ` +
            'are no longer on the target: somebody deleted them there. Not re-created (§11.1); they ' +
            'count as missing on the target.',
        );
      }
      if (outcome.deletions) {
        log.warn(
          `[Worker] ${domain}: ${outcome.deletions} item(s) have gone from the source but are ` +
            'still on the target — someone deleted them in the old account after they were ' +
            'copied. Nothing was removed here: §11.1 leaves lifecycle to the owner, and this ' +
            'tool never deletes on a target. Review them at GET /deletions and either accept ' +
            'the new account keeping its copy, or remove it there yourself.',
        );
      }
      if (outcome.conflicted) {
        log.warn(
          `[Worker] ${domain}: ${outcome.conflicted} item(s) changed on the source, but the ` +
            'copies on the target had been edited since we wrote them — someone is already ' +
            'working in the new account. Their versions were left untouched (hard rule 2) and ' +
            'those items will not be overwritten again. The source change was NOT applied.',
        );
      }
      if (outcome.keptForGuests) {
        log.warn(
          `[Worker] ${domain}: ${outcome.keptForGuests} item(s) changed on the source, but their ` +
            'copies on the target still list guests, and that target emails each guest a rewrite ' +
            'takes off. They were left as they are and nobody was emailed. The source change was ' +
            'NOT applied; the next pass asks again.',
        );
      }
      if (outcome.moved) {
        log.warn(
          `[Worker] ${domain}: ${outcome.moved} item(s) are now in a different source ` +
            'collection than the one they were copied into — someone reorganised the source ' +
            'after the migration started. Nothing was moved, copied or deleted on the target: ' +
            'the delete half of a move is forbidden outright (hard rule 2) and §11.1 leaves ' +
            'topology to the owner. For files the old copy is still there under its old path, ' +
            'so the target now holds both. Reorganise the target by hand, or leave it and cut ' +
            'over knowing the layout differs.',
        );
      }
    } catch (err) {
      const error = err as Error;
      // Recorded for the operator's log page (0129 T1): metadata only, and
      // this line carries the same reference, so the page finds the message.
      const failed = domainFailedEvent({
        tenantId,
        mappingId,
        domain,
        message: error.message,
        side: failureSideOf(err),
        // The category the throw site stated, which wins over the message
        // (workplan 0160), or our own database's fault, told by what threw it
        // (0182 T10), or an account's server that was away (0030 T2): the same
        // one `markFailed` stores below.
        stated: categoryOfAnAccountsFailure(err),
      });
      log.error(`[Worker] ${domain} sync failed [ref ${failed.reference}]: ${loggableWords(err)}`);
      // What the row keeps (0182 T10; the owner's "3 and 4: yes", 2026-12-02):
      // for a fault of ours, our sentence with the event's reference, whose
      // error the line above logged under it; a refusal's own words, as
      // before. The pass returns the same, which the appliance keeps in its
      // run's log, as the managed worker keeps it in its own.
      const kept = textToKeep(failed.category, error.message, { doing: copyingThe(domain), reference: failed.reference });
      // With the side the pass tagged at the closure that threw (0094 T5,
      // second slice), so the connections page can put the line on one
      // card; undefined when it could not tell, and the page says so. And
      // with the event's reference, so the failure line shows what the log
      // page and the log line carry (0129 T1, ledger 0061).
      await statusStore.markFailed(
        tenantId,
        mappingId,
        domain,
        kept,
        failureSideOf(err),
        failed.reference,
        categoryOfAnAccountsFailure(err),
      );
      await recordAppEvent(failed);
      results.push({ domain, scanned: 0, created: 0, updated: 0, skipped: 0, adopted: 0, failed: 1, error: kept });
      // Continue to the next domain — one domain's failure must not block others.
    }
  }

  // A lane that throws must not cancel the others: each lane already swallows
  // per-domain failures, so a rejection here would be a bug rather than a
  // migration outcome — but `allSettled` keeps one from hiding the rest.
  const settled = await Promise.allSettled(lanes.map(runLane));
  for (const s of settled) {
    if (s.status === 'rejected') {
      log.error('[Worker] domain lane failed unexpectedly:', s.reason);
    }
  }

  // Report in the fixed domain order, not in the order lanes happened to
  // finish. Callers rendered this list as-is, and a summary whose rows move
  // around between runs is a worse report even though the numbers are right.
  const order = domains.map((d) => d.name);
  results.sort((a, b) => order.indexOf(a.domain) - order.indexOf(b.domain));

  return results;
}

/** Best-effort per-item byte size from a listing item (mail/file carry `.size`). */
function itemBytes(item: unknown): number | undefined {
  const o = item as { size?: number; item?: { size?: number } };
  return typeof o.size === 'number' ? o.size : o.item?.size;
}

/**
 * Config-driven pre-sync discovery (workplan 0013 T7, self-host path). Counts each enabled domain's
 * source (read-only, body-free) and persists via {@link DiscoveryStore}. Mirrors runAllDomains'
 * config-driven deps building; reuses the shared `discoverDomains` orchestration. Trigger.dev-free.
 */
export async function discoverAllDomains(
  config: MappingConfig,
  store: DiscoveryStore,
  tenantId: TenantId,
  mappingId: MappingId,
  ledger: LedgerOptions,
): Promise<DomainDiscoveryOutcome[]> {
  const hasDomainConfig = config.domains && Object.values(config.domains).some((d) => d?.enabled);
  const runMailOnly = !hasDomainConfig && isTopLevelMailSource(config.source.type);

  // Whether this is a test migration (workplan 0162): its marker, from the
  // reader every gate asks (`readPathPhases`), read once and only when a data
  // type is counted, so a count lists the marked set as a pass does.
  let marked: Promise<LedgerOptions> | undefined;
  const builtWith = (): Promise<LedgerOptions> =>
    (marked ??= readPathPhases(ledger.ledgerDb, tenantId, mappingId).then((phases) =>
      withTheLedgersMarker(ledger, phases),
    ));

  type Opened = { source: unknown; target: unknown; close: () => Promise<void> };
  const enabled: Array<{ domain: DiscoveryDomain; open: () => Promise<Opened> }> = [];
  if (config.domains?.mail?.enabled || runMailOnly) {
    enabled.push({ domain: 'email', open: async () => { const d = await buildDeps(config, await builtWith()); return { source: d.source, target: d.target, close: d.close }; } });
  }
  if (config.domains?.calendar?.enabled) {
    enabled.push({ domain: 'calendar', open: async () => { const d = buildDomainDeps(config, 'calendar', await builtWith()); return { source: d.source, target: d.target, close: d.close }; } });
  }
  if (config.domains?.contacts?.enabled) {
    enabled.push({ domain: 'contact', open: async () => { const d = buildDomainDeps(config, 'contact', await builtWith()); return { source: d.source, target: d.target, close: d.close }; } });
  }
  if (config.domains?.files?.enabled) {
    enabled.push({ domain: 'file', open: async () => { const d = buildDomainDeps(config, 'file', await builtWith()); return { source: d.source, target: d.target, close: d.close }; } });
  }
  if (config.domains?.tasks?.enabled) {
    enabled.push({ domain: 'task', open: async () => { const d = buildDomainDeps(config, 'task', await builtWith()); return { source: d.source, target: d.target, close: d.close }; } });
  }

  const tasks: DomainDiscoveryTask[] = enabled.map(({ domain, open }) => ({
    domain,
    run: async () => {
      const opened = await open();
      try {
        // Only retain source keys when there is a target that can actually be
        // enumerated — the set costs one hash per source item, and paying that
        // for a target we cannot read would buy nothing.
        // The SAME predicate the fan-out uses (`asReindexer`), not a fourth
        // copy of it: "can this target enumerate itself" is one question, and
        // this file answered it twice until 2026-09-11.
        const reindexer = asReindexer<CountableTarget>(opened.target);
        const sourceKeys = reindexer ? new Set<string>() : undefined;

        // A 90-day migration counts its window (workplan 0170 §3.2).
        const window = discoveryWindowFor(domain, config.recentOnly);
        const source = opened.source;
        const discovery = await discoverSource(
          source as Parameters<typeof discoverSource>[0],
          {
            itemBytes,
            ...(window ? { window } : {}),
            // Mail in Trash and Spam is counted apart, as the pass leaves it
            // behind: by the mapping file's own answer where it has one.
            ...(domain === 'email'
              ? { isExcluded: (folder: unknown) => mailFolderLeftOut(folder as MailFolder, config.excludeSpecialUse) }
              : {}),
            // Microsoft's listing of mail gives no size, so its folders are
            // asked for theirs (0171 T14). Not where only the last 90 days are
            // copied: that is less than a folder holds.
            ...(domain === 'email' && !window && saysHowLargeAFolderIs(source)
              ? { folderBytes: (folder: unknown) => source.bytesIn(folder as MailFolder) }
              : {}),
            // And a calendar somebody else shares, as the pass leaves it (0171 T6).
            ...(domain === 'calendar'
              ? { notOwned: (folder: unknown) => notOwnedInTheCount(folder as CalendarFolder, config.calendars) }
              : {}),
            ...(sourceKeys
              ? {
                  onNaturalKey: (item: unknown) => {
                    const hash = sourceKeyHash(domain, item);
                    if (hash) sourceKeys.add(hash);
                    return hash;
                  },
                }
              : {}),
          },
        );

        if (!reindexer || !sourceKeys) return discovery;

        // Best-effort: a destination we cannot enumerate leaves these counts
        // ABSENT rather than zero. Zero would read as "the destination is
        // empty", which is a claim, and the wrong one (hard rule 9).
        try {
          const { targetExisting, targetColliding } = await discoverTarget(
            reindexer,
            sourceKeys,
            (key) => targetKeyHash(domain, key),
          );
          return { ...discovery, targetExisting, targetColliding };
        } catch (err) {
          log.warn(
            `[discovery] could not enumerate the ${domain} destination: ` +
              loggableWords(err),
          );
          return discovery;
        }
      } finally {
        await opened.close();
      }
    },
  }));

  return discoverDomains(tasks, store, tenantId, mappingId);
}

/** Hash a SOURCE listing item's natural key the way the ledger will store it. */
function sourceKeyHash(domain: DiscoveryDomain, item: unknown): string | undefined {
  switch (domain) {
    case 'email': {
      // Absent for mail with no Message-ID. Those get a key derived from their
      // own bytes at sync time, and discovery never reads bodies — so they
      // cannot be matched against the destination here, and are left out rather
      // than guessed at.
      const id = (item as { messageId?: string }).messageId;
      return id ? naturalKeyHash(id) : undefined;
    }
    case 'calendar': {
      const uid = extractIcalUid((item as { icalendar?: string }).icalendar);
      return uid ? calendarNaturalKeyHash(uid) : undefined;
    }
    case 'contact': {
      const uid = extractVcardUid((item as { vcard?: string }).vcard);
      return uid ? contactNaturalKeyHash(uid) : undefined;
    }
    case 'file': {
      const path = (item as { item?: { path?: string } }).item?.path;
      return path ? fileNaturalKeyHash(path) : undefined;
    }
    case 'task': {
      // The same iCalendar shape as a calendar object, in its OWN key space:
      // a VTODO and a VEVENT may share a UID across two collections, and one
      // space would make the second look already-migrated (see
      // `taskNaturalKeyHash`).
      const uid = extractIcalUid((item as { icalendar?: string }).icalendar);
      return uid ? taskNaturalKeyHash(uid) : undefined;
    }
  }
}

/** Hash a TARGET entry's raw natural key into the same space. */
function targetKeyHash(domain: DiscoveryDomain, rawKey: string): string {
  switch (domain) {
    case 'email':
      return naturalKeyHash(rawKey);
    case 'calendar':
      return calendarNaturalKeyHash(rawKey);
    case 'contact':
      return contactNaturalKeyHash(rawKey);
    case 'file':
      return fileNaturalKeyHash(rawKey);
    case 'task':
      return taskNaturalKeyHash(rawKey);
  }
}

/** First `UID:` value in an iCalendar object, unfolded. */
function extractIcalUid(icalendar?: string): string | undefined {
  return firstUid(icalendar);
}

/** First `UID:` value in a vCard, unfolded. */
function extractVcardUid(vcard?: string): string | undefined {
  return firstUid(vcard);
}

function firstUid(text?: string): string | undefined {
  if (!text) return undefined;
  // Unfold first (RFC 5545 §3.1 / RFC 6350 §3.2): a long UID may be split
  // across lines, and reading only the first physical line would truncate it
  // into a key that matches nothing.
  const unfolded = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
  const match = /^UID:(.*)$/im.exec(unfolded);
  const value = match?.[1]?.trim();
  return value && value.length > 0 ? value : undefined;
}

/**
 * Run the §20 verification gate for one mapping, against its real targets.
 *
 * Shared by the self-host appliance's verify runner (the `POST /verify/start`
 * + `GET /verify/report` pair — workplan 0010 T2's "extract/share it, don't
 * fork it", moved onto the pair by 0017 T2/0019 T6), the managed
 * `run-verification` task, and the cutover job's final gate.
 *
 * Reindexers are per-domain, each reading its OWN target. Handing one target to
 * every domain is how calendar/contact/file rows once came to be compared
 * against a listing of mailboxes, making every item look missing. A domain
 * whose target cannot enumerate itself is left out of the map, and
 * `runVerification` reports it honestly rather than inventing numbers.
 */
export async function verifyMapping(
  config: MappingConfig,
  ledger: LedgerOptions,
  /** The data types its owner stopped (0128 T4): skipped, *stopped by you* (D6). */
  stopped: ReadonlySet<DiscoveryDomain> = new Set(),
): Promise<VerificationResult> {
  // Handed its ledger, like every pass: no fallback to DATABASE_URL any more
  // (workplan 0138 T1 part 2). Checked as well as typed, for the reason
  // `openLedger` gives.
  if (!ledger?.ledgerDb) {
    throw new Error(
      'verifyMapping is handed its ledger (`ledgerDb`) and opens none of its own: this caller ' +
        'passed none. This is a wiring bug, not a configuration one (workplan 0138 T1).',
    );
  }

  const tenantId = config.tenantId as TenantId;
  const mappingId = config.mappingId as MappingId;

  // ONE FAN-OUT, SHARED WITH THE MANAGED EDITION (owner decision 2026-09-11,
  // option (b)). The loop that used to live here — open, keep only what can
  // enumerate, release the rest, release them all at the end — was a second
  // copy of `buildTargetReindexers`', and neither copy knew about the other.
  // That is the shape `build-reindexers.ts` records the price of: the task
  // domain was added to one of these lists and not the other, and E2E #168
  // reported `tasks 0/4` about a target the tasks were sitting on.
  //
  // What is left here is the appliance's own half: which domains this mapping
  // runs, and how to open one from the CONFIG FILE rather than from connection
  // rows.
  //
  // The mail gate is `verifyMapping`'s own and is NOT `enabledSyncDomains`'.
  // This one falls back to the top-level source type whenever `domains.mail`
  // is absent; that one only does so when there is no domains block at all.
  // They have differed since before this extraction and unifying them would
  // change which mappings verify mail, so it is preserved verbatim and called
  // out rather than quietly folded in.
  const wanted: DiscoveryDomain[] = [];
  if (config.domains?.mail?.enabled ?? isTopLevelMailSource(config.source.type)) wanted.push('email');
  if (config.domains?.calendar?.enabled) wanted.push('calendar');
  if (config.domains?.contacts?.enabled) wanted.push('contact');
  if (config.domains?.files?.enabled) wanted.push('file');
  if (config.domains?.tasks?.enabled) wanted.push('task');

  // Gmail's own count rides with the mail deps the opener builds anyway
  // (the owner, 2026-11-24; `source-side-count.ts`).
  const counted = withTheSourceSideCount(applianceOpener(config, ledger));
  const fanned = await fanOutTargets<TargetReindexer>({
    wanted,
    open: counted.open,
    keep: (target) => asReindexer<TargetReindexer>(target),
    label: `[verify] ${config.mappingId}:`,
  });
  const reindexers: Partial<Record<VerificationDomain, TargetReindexer>> = {};
  for (const domain of fanned.domains) reindexers[GATE_NAME[domain]] = fanned.byDomain[domain];
  const closers: Array<() => Promise<void>> = [() => fanned.close()];

  // On the caller's handle, which its close() below leaves open.
  const verificationReader = createLedgerVerificationReader({ db: ledger.ledgerDb, othersInto: ledger.othersInto });

  try {
    return await runVerification(
      createRealVerificationDeps({
        tenantId,
        mappingId,
        config: {
          checksumSamplePercentage: 5,
          minSampleSize: 10,
          maxSampleSize: 1000,
          requiredMatchPercentage: 0.99,
          maxDiscrepancyPercentage: 0.01,
          // Only what this mapping actually syncs. A domain switched off here
          // reports SKIPPED; one that is on but unreadable reports
          // NOT_VERIFIABLE and blocks — neither is silently passed.
          verifyMail: config.domains?.mail?.enabled ?? isTopLevelMailSource(config.source.type),
          verifyCalendar: config.domains?.calendar?.enabled ?? false,
          verifyContacts: config.domains?.contacts?.enabled ?? false,
          verifyFiles: config.domains?.files?.enabled ?? false,
          // A DOMAIN THAT COPIES AND IS NEVER VERIFIED IS THE GREEN RUN THAT
          // CHECKED NOTHING (hard rule 9). Tasks joined the gate with the
          // tick, in the same commit, rather than becoming the one domain a
          // cutover passes without reading (0113 T5).
          verifyTasks: config.domains?.tasks?.enabled ?? false,
          stoppedByOwner: [...stopped].map((domain) => GATE_NAME[domain]),
        },
        verificationReader,
        targetReindexers: reindexers,
        sourceSideCounts: counted.counts(fanned.domains),
      }),
    );
  } finally {
    // Release everything, and never throw from here: a failed pool release must
    // not replace the verification result (or the real error) the caller came
    // for. Reported, not swallowed.
    const settled = await Promise.allSettled([
      verificationReader.close(),
      ...closers.map((c) => c()),
    ]);
    for (const outcome of settled) {
      if (outcome.status === 'rejected') {
        log.warn('[verify] failed to release a connection:', outcome.reason);
      }
    }
  }
}

/**
 * Which domains this mapping actually runs.
 *
 * The same rule `runAllDomains`/`verifyMapping` already use, factored out
 * because `applyMappingDeletion` below needs it too and a THIRD copy of the
 * backward-compatibility fallback ("no domains block, but the top-level source
 * is IMAP → mail-only") is exactly how the two existing copies could drift
 * apart unnoticed.
 */
function enabledSyncDomains(config: MappingConfig): DiscoveryDomain[] {
  const hasDomainConfig = config.domains && Object.values(config.domains).some((d) => d?.enabled);
  const mailEnabled =
    config.domains?.mail?.enabled ?? (!hasDomainConfig && isTopLevelMailSource(config.source.type));

  const domains: DiscoveryDomain[] = [];
  if (mailEnabled) domains.push('email');
  if (config.domains?.calendar?.enabled) domains.push('calendar');
  if (config.domains?.contacts?.enabled) domains.push('contact');
  if (config.domains?.files?.enabled) domains.push('file');
  if (config.domains?.tasks?.enabled) domains.push('task');
  return domains;
}

/**
 * THE APPLIANCE'S OPENER: one domain's target, built from the config file.
 *
 * The mirror of `managedOpener` (`build-reindexers.ts`), and the only thing
 * that differs between the editions now that the fan-out is shared. Both hand
 * `fanOutTargets` the same shape; one reads connection rows through a pg
 * `Pool`, this one reads the `MappingConfig` the appliance was started with and
 * the ledger handle it was given — which is why it works on PGlite, where
 * there is no pool to open (`ledger-injection.unit.test.ts` exists because it
 * once did not).
 */
export function applianceOpener(
  config: MappingConfig,
  ledger: LedgerOptions,
): (domain: DiscoveryDomain) => Promise<OpenedWithCount> {
  return async (domain) => {
    const deps = await openSyncDomainDeps(config, domain, ledger);
    return {
      target: deps.target,
      close: () => deps.close(),
      ...(deps.sourceSideCount ? { sourceSideCount: deps.sourceSideCount } : {}),
    };
  };
}

/** One domain's `{ target, ledger, close }`, mail included, via a single call shape. */
async function openSyncDomainDeps(
  config: MappingConfig,
  domain: DiscoveryDomain,
  ledgerOptions: LedgerOptions,
): Promise<{
  target: unknown;
  ledger: Ledger;
  close: () => Promise<void>;
  /** Mail only: the source's own count, where it has one (Gmail's All Mail). */
  sourceSideCount?: SourceSideCount;
}> {
  // Whether this is a test migration (workplan 0162), from the reader every
  // gate asks: these callers open a target and never list the source, but
  // the source each builder makes here is the marked one all the same, so
  // there is no path on which a mapping with a marker builds it bare.
  const builtWith = withTheLedgersMarker(
    ledgerOptions,
    await readPathPhases(ledgerOptions.ledgerDb, config.tenantId, config.mappingId),
  );
  // Branched explicitly rather than passing `domain` straight through: each
  // overload of `buildDomainDeps` accepts exactly one literal, and the union
  // this function narrows down to is not itself one of those literals as far
  // as the overload resolution is concerned.
  switch (domain) {
    case 'email': {
      const d = await buildDeps(config, builtWith);
      // A 90-day migration counts only its window (workplan 0170).
      const count = mailSourceSideCount(d, config.recentOnly);
      return { target: d.target, ledger: d.ledger, close: d.close, ...(count ? { sourceSideCount: count } : {}) };
    }
    case 'calendar': {
      const d = buildDomainDeps(config, 'calendar', builtWith);
      return { target: d.target, ledger: d.ledger, close: d.close };
    }
    case 'contact': {
      const d = buildDomainDeps(config, 'contact', builtWith);
      return { target: d.target, ledger: d.ledger, close: d.close };
    }
    case 'task': {
      // The CalDAV writer, exactly as calendar uses it: on the wire a task is
      // a calendar object, and the writer follows the component it is given
      // (0113 T4).
      const d = buildDomainDeps(config, 'task', builtWith);
      return { target: d.target, ledger: d.ledger, close: d.close };
    }
    case 'file': {
      const d = buildDomainDeps(config, 'file', builtWith);
      return { target: d.target, ledger: d.ledger, close: d.close };
    }
  }
}

/**
 * One kind, opened for an order to start over (workplan 0190 T5): by the builder that its pass has (`runAllDomains`), with what that pass puts
 * beside it, the marker of a test migration and the setting of the shared calendars among them. Without a window: what is older than the
 * last 90 days is still in the old account.
 *
 * Whether the source still decides is asked for every data type of a pass, and so it is here, though a reading concludes nothing from it.
 */
export async function openForStartingOver(config: MappingConfig, domain: DiscoveryDomain, ledgerOptions: LedgerOptions): Promise<OpenedForStartingOver> {
  const phasesNow = () => readPathPhases(ledgerOptions.ledgerDb, config.tenantId, config.mappingId);
  const phases = await phasesNow();
  const builtWith = withTheLedgersMarker(ledgerOptions, phases);
  const authority: SourceAuthority = {
    sourceIsAuthorityOnExistence: sourceStillDecides(phases, domain),
    stillTheAuthority: async () => sourceStillDecides(await phasesNow(), domain),
  };
  // By name, one for each, as every dispatcher here: a kind that is added does not compile until it has its line.
  switch (domain) {
    case 'email':
      return openedAsItsPass('email', { ...(await buildDeps(config, builtWith)), ...authority });
    case 'calendar':
      return openedAsItsPass('calendar', { ...buildDomainDeps(config, 'calendar', builtWith), ...(config.calendars ? { calendars: config.calendars } : {}), ...authority });
    case 'contact':
      return openedAsItsPass('contact', { ...buildDomainDeps(config, 'contact', builtWith), ...authority });
    case 'task':
      return openedAsItsPass('task', { ...buildDomainDeps(config, 'task', builtWith), ...authority });
    case 'file':
      return openedAsItsPass('file', {
        ...buildDomainDeps(config, 'file', builtWith),
        ...(config.targetFolderPrefix !== undefined ? { targetFolderPrefix: config.targetFolderPrefix } : {}),
        ...authority,
      });
  }
}

/**
 * The deletions this process carried out on the target and could not write down
 * (2026-12-24), by migration, data type, item and copy. Managed keeps that on the
 * press's receipt. The appliance answers a press at once and has no receipt, so
 * the next press finds it here: a mail that is not in its folder any more was
 * then removed by the press before, and is only written down.
 *
 * A restart forgets it. A press on such a mail is then answered as for any that
 * is not where it was put: this press removed nothing.
 */
const removedAndNotWrittenDown = new Set<string>();

/**
 * Apply one owner decision to remove an item's copy from its domain's target.
 *
 * The one entry point the appliance/API needs for the destructive path — see
 * `applyDeletion` in `@openmig/core` for the seven gates a removal has to pass.
 * This function's own job is narrower: find which of the mapping's ENABLED
 * domains actually holds a row under `naturalKeyHash`, open that domain's real
 * target writer, and hand both to core's `applyDeletion`.
 *
 * Domains are tried one at a time, each with an interior `ledger.find` before
 * anything destructive is attempted, so a hash that belongs to (say) a
 * calendar event never produces a misleading "the mail target cannot remove
 * items" refusal — the mail domain is simply skipped because it has no row
 * under that key.
 *
 * AND THE DATA TYPE'S PHASE, asked at the press (2026-10-05). `phasesNow` is
 * the appliance's reader of this migration's phases (`readPathPhases`), read
 * fresh each time core asks whether the old system still decides what exists
 * for the data type that holds the item; after cutover core refuses
 * (`after_cutover`). The owner, asked whether such a press should be refused:
 * *"Refuse after cutover (Recommended)"*. REQUIRED: a route that cannot ask
 * must not compile.
 */
export async function applyMappingDeletion(
  config: MappingConfig,
  naturalKeyHash: string,
  ledger: LedgerOptions,
  phasesNow: () => Promise<PassPhases>,
): Promise<ApplyDeletionOutcome> {
  const tenantId = config.tenantId as TenantId;
  const mappingId = config.mappingId as MappingId;
  const domains = enabledSyncDomains(config);

  if (domains.length === 0) {
    return {
      ok: false,
      code: 'not_found',
      reason: 'This mapping has no enabled domains, so there is nothing to look up.',
    };
  }

  for (const domain of domains) {
    const deps = await openSyncDomainDeps(config, domain, ledger);
    try {
      const row = await deps.ledger.find(tenantId, mappingId, domain, naturalKeyHash);
      // Not this domain's item — move on without touching anything or
      // reporting a reason that would only make sense for the wrong domain.
      if (!row) continue;

      const which = [mappingId, domain, naturalKeyHash, row.targetId].join(' ');
      const outcome = await applyDeletion(
        {
          tenantId,
          mappingId,
          domain,
          ledger: deps.ledger,
          target: deps.target,
          stillTheAuthority: async () => sourceStillDecides(await phasesNow(), domain),
          removalWasSent: removedAndNotWrittenDown.has(which),
          ...(config.targetFolderPrefix !== undefined
            ? { targetFolderPrefix: config.targetFolderPrefix }
            : {}),
        },
        naturalKeyHash,
      );
      if (outcome.ok) removedAndNotWrittenDown.delete(which);
      else if (outcome.code === 'removed_record_pending') removedAndNotWrittenDown.add(which);
      return outcome;
    } finally {
      await deps.close();
    }
  }

  return {
    ok: false,
    code: 'not_found',
    reason: 'No migrated item under that natural key in any of this mapping\'s enabled domains.',
  };
}

/**
 * Apply one owner decision to remove the OLD copy of a relocated item (ADR-0030).
 *
 * The sibling of `applyMappingDeletion`, doing the same narrow job — find which
 * enabled domain holds the row, open that domain's real target writer, hand both
 * to core — for the other destructive operation. The gates, and the argument for
 * why this one is admissible at all, live in `applyRelocation`.
 *
 * Written as a second function rather than a parameter on the first because the
 * two are chosen by DIFFERENT owner actions in the UI and API, and a boolean
 * threaded through the appliance's route to pick between two destructive
 * behaviours is one typo away from performing the other one.
 *
 * `phasesNow`, as for `applyMappingDeletion`: after cutover core refuses.
 */
export async function applyMappingRelocation(
  config: MappingConfig,
  naturalKeyHash: string,
  ledger: LedgerOptions,
  phasesNow: () => Promise<PassPhases>,
): Promise<ApplyDeletionOutcome> {
  const tenantId = config.tenantId as TenantId;
  const mappingId = config.mappingId as MappingId;
  const domains = enabledSyncDomains(config);

  if (domains.length === 0) {
    return {
      ok: false,
      code: 'not_found',
      reason: 'This mapping has no enabled domains, so there is nothing to look up.',
    };
  }

  for (const domain of domains) {
    const deps = await openSyncDomainDeps(config, domain, ledger);
    try {
      const row = await deps.ledger.find(tenantId, mappingId, domain, naturalKeyHash);
      if (!row) continue;

      return await applyRelocation(
        {
          tenantId,
          mappingId,
          domain,
          ledger: deps.ledger,
          target: deps.target,
          stillTheAuthority: async () => sourceStillDecides(await phasesNow(), domain),
          ...(config.targetFolderPrefix !== undefined
            ? { targetFolderPrefix: config.targetFolderPrefix }
            : {}),
        },
        naturalKeyHash,
      );
    } finally {
      await deps.close();
    }
  }

  return {
    ok: false,
    code: 'not_found',
    reason: 'No migrated item under that natural key in any of this mapping\'s enabled domains.',
  };
}
