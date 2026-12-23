// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Types for the daily image scan's list and report (workplan 0146 T8, the
 * scan half), and for the release gate it feeds (the owner's "Scan 2: a" of
 * 2026-12-02, workplan 0119), so its guards can run them with a stubbed
 * network and a fake `gh`.
 *
 * `.mjs` beside this for the reason `idp-pin-watch.d.mts` gives: it runs in a
 * CI step on a bare checkout and needs no type stripping.
 */

import type { Net, OpenIssue, Repo, Row } from './idp-pin-watch.mjs';

export declare const SCAN_FILES: string[];
export declare const SCRIPT_DIRS: string[];
export declare const STACKS: Record<string, string>;
export declare const OWNPACE_REGISTRY: string;
export declare const OWNPACE_IMAGES: string[];
export declare const ISSUE_PREFIX: string;
/** The one issue a run on main keeps open while a release from its commit would be refused (`refusalIssue`). */
export declare const REFUSAL_ISSUE_TITLE: string;
/** The only ref whose run keeps the issues: `refs/heads/main`. */
export declare const ISSUES_REF: string;
/** The seconds between the tries of a request that is asked again when it fails: one more try than it has entries. */
export declare const RETRY_PAUSES: number[];
/** The tags are asked for again only while the request has taken less than this many seconds in all. */
export declare const TAGS_SECONDS: number;
/** The seconds one run's issue calls may take in all: past them `patient` starts no try. */
export declare const ISSUE_SECONDS: number;
/** The longest one `gh` may run, in seconds, before it counts as a call that failed. */
export declare const GH_SECONDS: number;
export declare const BUILT_HERE: string;

/** Where an image runs (the owner, 2026-11-03): the report's order, production first. */
export type Tier = 'production-public' | 'production-internal' | 'shipped' | 'test-only';
export declare const TIERS: Tier[];
/** What each tier means, as the report's headline says it. */
export declare const TIER_MEANS: Record<Tier, string>;
/** Every listed image's tier, by the name the list gives it. */
export declare const IMAGE_TIERS: Record<string, Tier>;
/** The tier of the image the list names so; an error for a name with none. */
export declare function tierOf(name: string): Tier;

/** One image to scan: one matrix leg, one SARIF category, one artifact, one issue title. */
export interface ScanImage {
  name: string;
  /** Where it runs: the report's headline and order, and whether its SARIF goes to code scanning (not for test-only). */
  tier: Tier;
  ref: string;
  where: string;
  floating: boolean;
  /** Set when no registry serves the image: the directory its leg builds it from (`deploy/compose/goaccess`, `deploy/compose/postgres`). */
  context?: string;
  /** Its findings already judged, which its leg does not send to code scanning (`withJudged`); left out when it has none. */
  judged?: JudgedFinding[];
}

/** A finding already judged, by id and package. One marked `unfixed` is judged only while it has no fixed version. */
export interface JudgedFinding {
  id: string;
  package: string;
  unfixed?: true;
}

/** What one Trivy JSON report says. */
export interface ImageReport {
  os: string | null;
  eosl: boolean;
  critical: number;
  high: number;
  fixable: number;
  /** Each critical finding: its id, package, versions, and where it sits. */
  criticals: Array<{ id: string; pkg: string; installed: string; fixed: string; where: string }>;
  /** The critical and high findings with a fix, by package where it sits, worst first (2026-11-03). */
  withFix: PackageFindings[];
  /** The critical and high findings with none, by package where it sits, worst first. */
  withoutFix: PackageFindings[];
  /** Each critical and high finding with a fixed version, one per id, package, version and place: what a release reads (2026-12-02). */
  findings: GateFinding[];
}

/** One finding a release would refuse, before the accept list. */
export interface GateFinding {
  id: string;
  pkg: string;
  installed: string;
  /** The version that clears it, on the installed version's line. */
  fix: string;
  severity: 'CRITICAL' | 'HIGH';
  /** The operating system, the package's directory or file, or the result's target. */
  target: string;
}

/** One package where it sits, and its findings of one kind: with a fix, or without. */
export interface PackageFindings {
  /** The operating system for its packages, the package's directory or file, or the result's target (`usr/local/bin/goose`). */
  target: string;
  pkg: string;
  installed: string;
  /** The worst of its findings. */
  severity: 'CRITICAL' | 'HIGH';
  /** Each id once, the worst first. */
  ids: string[];
  /** Set where they have a fix: the version that clears them all. */
  fix?: string;
}

export interface Summary {
  lines: string[];
  annotations: string[];
  missing: Array<{ image: ScanImage; why: string }>;
  read: Array<{ image: ScanImage; report: ImageReport }>;
}

export declare function stackOf(file: string): string;
export declare function isFloating(image: { tag: string; digest: string }): boolean;
export declare function newestReleaseTag(lsRemote: string): string;
/** The list. `pause` (milliseconds) and `say` are for each try of the repository's tags that failed and is asked again; `now` gives milliseconds. */
export declare function imagesToScan(
  repo: Repo,
  net: Net,
  options?: { upstream?: string; pause?: (ms: number) => Promise<unknown>; say?: (line: string) => void; now?: () => number },
): Promise<ScanImage[]>;
export declare function readReport(text: string): ImageReport;
/** Two versions in dpkg's order, with Go's `v` and a pre-release's `-rc` read as such. */
export declare function compareVersions(a: string, b: string): number;
/** The version that clears every finding of one package at once, read per line where a fix is one per line. */
export declare function neededFix(installed: string, fixedVersions: string[]): string;
/** At most this many lines of each list per image in the inventory; the rest are counted. */
export declare const INVENTORY_LINES: number;
/** The inventory's lines: per image, the packages with a fix and those without. */
export declare function inventoryLines(read: Summary['read']): string[];
export declare function eoslIssue(image: ScanImage, report: ImageReport): Row;
export declare function summarize(images: ScanImage[], readFile: (name: string) => string | null): Summary;
/** The end-of-life issues, one line each; `listed` is the open issues, read here when left out. A call that fails is thrown. */
export declare function keepIssues(images: ScanImage[], summary: Summary, gh: (args: string[]) => string, listed?: OpenIssue[]): string[];
/**
 * `gh`, asked again after a pause when a call fails, while the calls have taken less than `ISSUE_SECONDS` in all; a
 * create is looked for before it is sent again. `pause` blocks, for milliseconds, and `now` gives milliseconds.
 */
export declare function patient(
  gh: (args: string[]) => string,
  options?: { pause?: (ms: number) => void; say?: (line: string) => void; now?: () => number },
): (args: string[]) => string;
export declare function imagesFromEnv(text: string | undefined): ScanImage[];

/** The release gate (the owner's "Scan 2: a", 2026-12-02): the accept list, the rule, and what the report job hands the preflight. */
export declare const ACCEPT_FILE: string;
export declare const ACCEPT_DAYS: number;
export declare const ACCEPT_BY: string;
export declare const ACCEPT_FIELDS: string[];
/** The fields of an entry of the file's other list, `unfixed`: a finding nobody can fix yet, read and out of reach. */
export declare const UNFIXED_FIELDS: string[];
export declare const GATED_TIERS: Tier[];
export declare const GATE_FILE: string;
export declare const GATE_ARTIFACT: string;
export declare const GATE_SCHEMA: number;

/** One finding the owner accepted: the image as the list names it, the id and the package; why, when, by whom, and its last day. */
export interface AcceptEntry {
  image: string;
  id: string;
  package: string;
  reason: string;
  /** The day it was decided, `YYYY-MM-DD`. */
  decided: string;
  by: string;
  /** The last day it holds, `YYYY-MM-DD` (UTC), at most ACCEPT_DAYS after `decided`. */
  expires: string;
}

/** One finding with no fixed version, read and found out of reach: why, when, and to when that reading stands. */
export interface UnfixedEntry {
  image: string;
  id: string;
  package: string;
  reason: string;
  /** The day it was read, `YYYY-MM-DD`. */
  read: string;
  /** The last day the reading stands, `YYYY-MM-DD` (UTC), at most ACCEPT_DAYS after `read`. */
  until: string;
}

/** What the report job writes as GATE_FILE: every image, and the findings of those that gate. */
export interface GateDocument {
  schema: number;
  commit: string;
  ref: string;
  run: string;
  at: string;
  images: Array<{ name: string; tier: Tier; ref: string; gates: boolean; report: boolean; findings: GateFinding[]; noFix: number }>;
}

/** The gate document judged against the accept list on one day. */
export interface GateJudgement {
  /** Nothing blocks, no gated image lacks its report, and no entry is past its last day. */
  clear: boolean;
  images: Array<{
    name: string;
    tier: Tier;
    ref: string;
    gates: boolean;
    report: boolean;
    blocking: GateFinding[];
    accepted: Array<{ finding: GateFinding; entry: AcceptEntry }>;
    noFix: number;
  }>;
  blocking: Array<{ image: string; finding: GateFinding }>;
  accepted: Array<{ image: string; finding: GateFinding; entry: AcceptEntry }>;
  /** The gated images whose report was not read. */
  missing: string[];
  /** Entries past their last day: each a refusal of its own. */
  expired: AcceptEntry[];
  /** Entries that match no finding of the scan: they can go. */
  unused: AcceptEntry[];
}

/** Whether an image's findings can refuse a release: a gated tier, and not the newest release's own image. */
export declare function gatesRelease(image: { name: string; tier: Tier | string }): boolean;
export declare function utcDay(now?: Date): string;
/** The accept list's text: the entries that hold up, the findings with no fix that were read, what is wrong with the file or its decisions (`problems`, each a refusal at the preflight), and with the other list alone (`unfixedProblems`, which a release never reads). */
export declare function readAccepted(
  text: string | null | undefined,
  options?: { today?: string },
): { entries: AcceptEntry[]; unfixed: UnfixedEntry[]; problems: string[]; unfixedProblems: string[] };
/** The listed images, each with its findings already judged that hold on `today`: what its leg does not send to code scanning. */
export declare function withJudged(images: ScanImage[], lists: { entries: AcceptEntry[]; unfixed: UnfixedEntry[] }, today: string): ScanImage[];
/** The `unfixed` entries that say nothing any more, each with why: no such finding without a fix in this scan, or past their last day. */
export declare function staleUnfixed(unfixed: UnfixedEntry[], summary: Pick<Summary, 'read'>, today: string): Array<{ entry: UnfixedEntry; why: string }>;
/** The summary's section on the findings with no fix that were read; empty for a list with none. */
export declare function unfixedLines(unfixed: UnfixedEntry[], summary: Pick<Summary, 'read'>, today: string): string[];
export declare function gateDocument(
  images: ScanImage[],
  summary: Pick<Summary, 'read'>,
  meta?: { commit?: string; ref?: string; run?: string | number; at?: string },
): GateDocument;
export declare function readGateDocument(text: string | null | undefined): GateDocument;
export declare function judgeGate(doc: GateDocument, entries: AcceptEntry[], today: string): GateJudgement;
export declare function gateVerdict(judgement: Pick<GateJudgement, 'clear' | 'blocking' | 'missing' | 'expired' | 'accepted'>): { head: string; said: string };
export declare function gateLines(judgement: GateJudgement, problems?: string[], options?: { title?: string }): string[];
export declare function withGate(lines: string[], gate: string[]): string[];
/** The release gate as an issue row: 'behind' while a release from `commit` would be refused, 'current' when nothing would, 'error' when only a report is missing. */
export declare function refusalIssue(judgement: GateJudgement, problems?: string[], where?: { commit?: string; run?: string }): Row;
/**
 * The release gate's issue (`REFUSAL_ISSUE_TITLE`, named `release gate`), then the end-of-life issues, each kept on
 * its own from one read of the open issues: its outcome, or why it was not kept. Nothing is thrown.
 */
export declare function keepReportIssues(
  images: ScanImage[],
  summary: Summary,
  judged: GateJudgement,
  problems: string[],
  gh: (args: string[]) => string,
  where?: { commit?: string; run?: string },
): Array<{ name: string; outcome: string } | { name: string; error: string }>;
/** The commands, and the exit code: `gh`, the network, the pauses between tries and the clock are the guard's to stub. */
export declare function main(
  argv: string[],
  env: Record<string, string | undefined>,
  io?: { gh?: (args: string[]) => string; net?: Net; pause?: (ms: number) => void; wait?: (ms: number) => Promise<unknown>; now?: () => number },
): Promise<number>;
export declare function imageFromEnv(text: string | undefined): ScanImage;

/** One image a pull request changes: the image as the list names it, why, and for one built here the Dockerfile its leg builds. */
export interface ChangedImage extends ScanImage {
  /** For an image built here: the Dockerfile its leg builds, from `context`. */
  dockerfile?: string;
  /** What changed: its pin moved, it is new to the stacks, its build context changed, or its Dockerfile did. */
  why: string;
}
/** The images the stacks run that are not Ownpace's own, named and tiered: the list's first half. */
export declare function stackImages(repo: Repo): ScanImage[];
/** A reader of the repository at a git revision, shaped as `repoReader`. */
export declare function gitReader(root: string, rev: string): Repo;
/** The images a pull request changes, from its head, its base and the files it changes. */
export declare function changedImages(head: Repo, base: Repo, changedFiles: string[]): ChangedImage[];
