// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Types for the Release preflight's checks, so its guard can run each on the
 * repository's own files and recorded runs.
 */

import type { Alert, Client, Line } from './release-github.mjs';
import type { Gate, Run, Waiver } from './release-nights.mjs';
import type { Decision } from './release-cut-tag.mjs';
import type { AcceptEntry, GateDocument } from './image-scan.mjs';

export type { Alert, Line } from './release-github.mjs';

export declare const MODES: string[];
/** How many legs a push's unit tests and its arm64 integration tests run in on GitHub's runner. */
export declare const UNIT_SHARDS: number;
export declare const INTEGRATION_SHARDS: number;
/** An entry is a job's name, or the ways a push can have run that suite: a name, or the names of all its legs. */
export declare const REQUIRED_CI_JOBS: ReadonlyArray<string | ReadonlyArray<string | ReadonlyArray<string>>>;
export declare const EXPECTED_CHECKS: { full: string[]; verify: string[] };
/** The resolve step's checks: a refusal of one ends a rehearsal at the preflight. */
export declare const RESOLVE_CHECKS: string[];
export declare const FOLD_WINDOW: { daysBefore: number; daysAfter: number };
/** How often a run of C that has not ended is read again, and for how long at most, in milliseconds. */
export declare const WAIT: { every: number; most: number };
/** A check's line; `running` names the run of C whose not having ended is its only reason to refuse. */
export type CheckLine = Line & { running?: { name: string; status: string } };

export declare function validateInputs(inputs: { version: string; commit: string; mode: string }): Line[];
export declare function dispatchedFromMain(options: { ref?: string; workflowRef?: string; repository?: string }): Line;
export declare function previousTag(tags: string[], version: string): string | null;
export declare function candidateOnMain(options: { commit: string; isAncestor: boolean; firstParent: boolean }): Line;
export declare function changelogFolded(changelog: string, version: string, today: string | Date): Line[];
export declare function openapiAgrees(openapi: string, version: string): Line;
export declare function ciGreen(
  run: Partial<Run> | null,
  jobs: Array<{ name: string; status?: string; conclusion: string | null }> | null,
  commit: string,
): CheckLine;
export declare function scanGreenOnMain(run: Partial<Run> | null, commit: string): CheckLine;
/** The image scan's report job in security-scan.yml, by the name it runs under. */
export declare const IMAGE_REPORT_JOB: string;
type RunLike = Partial<Run> & { id?: number; run_number?: number; event?: string; created_at?: string; run_started_at?: string; updated_at?: string };
type JobLike = { name: string; status?: string; conclusion: string | null };
/** What the image gate reads of the record: the newest image scan on main at C, its report job, C's Images run, and the gate document, or why there is none. */
export interface ImageScanRecord {
  run: RunLike | null;
  report: JobLike | null;
  images: RunLike | null;
  doc: GateDocument | null;
  docError: string | null;
}
/** The image gate (the owner's "Scan 2: a", 2026-12-02): nothing a release would refuse in an image scan of C. */
export declare function imageScanClear(options: ImageScanRecord & {
  commit: string;
  accepted: { entries: AcceptEntry[]; problems: string[] };
  /** The day of the preflight, `YYYY-MM-DD` (UTC). */
  today: string;
}): CheckLine[];
export declare function readImageScan(client: Client, commit: string): Promise<ImageScanRecord>;
/** One file out of a zip's bytes, by `unzip`. */
export declare function unzipOne(bytes: Uint8Array, name: string): string;
/** The Windows job of windows-payload.yml, by the name it runs under. */
export declare const WINDOWS_SMOKE_JOB: RegExp;
/** A dispatched windows-payload run on C whose smoke job passed. */
export declare function windowsSmokeGreen(
  run: Partial<Run> | null,
  jobs: Array<{ name: string; status?: string; conclusion: string | null }> | null,
  commit: string,
): CheckLine;
/**
 * One green run of an E2E gate on C, whatever is waived: a cancelled run is passed over, a red one
 * refuses until it is re-run and passes, and one that has not ended is waited for. `proof` names the
 * green run, for the tag's message.
 */
export declare function gateGreen(gate: Gate, runs: Partial<Run>[], commit: string): { lines: CheckLine[]; proof: string };
export declare function tagFree(decision: Decision): Line;
export declare function refUnambiguous(options: {
  version: string;
  commit: string;
  branch: { object?: { sha?: string } } | null;
  gate: { object?: { sha?: string } } | null;
}): Line[];
export declare function calleesDispatchable(workflows: Record<string, unknown>): Line[];
export declare function approvalNote(environment: unknown, readable?: boolean): Line;
export declare const ALERT_SEVERITIES: string[];
export declare const TOP_RULES: number;
export declare const REPOSITORY_SCAN_CATEGORY: string;
/** One tool's alerts in one analysis category, with its rules, critical first. */
export interface AlertGroup {
  tool: string;
  category: string;
  /** The image, for a `trivy-image-<name>` category of the weekly image scan; else null. */
  image: string | null;
  critical: number;
  high: number;
  rules: Array<{ id: string; severity: string; alerts: number }>;
}
export declare function readOpenAlerts(client: Pick<Client, 'get'>): Promise<Alert[]>;
export declare function alertGroups(alerts: Alert[]): AlertGroup[];
export declare function alertsNote(counts: { critical: number; high: number; groups?: number } | null, reason?: string): Line;
export declare function alertsNotes(alerts: Alert[] | null, reason?: string): Line[];
export declare function openAlertsNotes(client: Pick<Client, 'get'>): Promise<Line[]>;
export declare function candidateEnv(env: Record<string, string | undefined>): Record<string, string | undefined>;
export declare function notChecked(): Line[];
export declare function namesStep(candidate: string, version: string, env?: Record<string, string | undefined>): Line;
export declare function waiverSummary(waiver: Waiver, lines: Line[]): string;
export declare function verdict(options: {
  lines: Line[];
  mode: string;
  outcomes?: Record<string, string>;
  commit?: string;
  /** The owner's waiver of the nights, read from the input; null or absent when there is none. */
  waiver?: Waiver | null;
}): { refused: number; exitCode: 0 | 1; summary: string; lines: Line[]; extra: Line[] };
/**
 * The check step, with the environment the workflow gives it and C checked out in `candidate`. It
 * waits for a run of C that has not ended while nothing else refuses, `earlier` included: the lines
 * of the steps before it. `now`, `sleep` and `say` are the seams the guard uses.
 */
export declare function checkStep(
  client: Client,
  env: Record<string, string | undefined>,
  candidate: string,
  options?: { earlier?: Line[]; now?: () => number; sleep?: (ms: number) => Promise<unknown>; say?: (text: string) => void },
): Promise<{
  lines: Line[];
  proof: string;
  /** Whether the owner's waiver turned the nights' refusals into notes: the tag job uses it only then. */
  waived: boolean;
}>;
/** The resolve step, with the environment the workflow gives it. */
export declare function resolveStep(
  client: Client,
  env: Record<string, string | undefined>,
): Promise<{ lines: Line[]; out: { commit: string; previous: string; candidate: string } }>;
