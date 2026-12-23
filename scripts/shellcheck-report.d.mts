// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Types for the ShellCheck report, so its guard can import it.
 *
 * `.mjs` because ci.yml's `deploy-files` runs it on a bare checkout, with no
 * `node_modules`: `node scripts/shellcheck-report.mjs` needs no type stripping.
 */

/** The list of what is known, by its path. */
export declare const KNOWN: string;
/** ShellCheck's levels, worst first. */
export declare const LEVELS: ReadonlyArray<string>;
export declare const WORKFLOWS: string;

/** How many findings of each rule each file has: `{file: {rule: count}}`. */
export type Counts = Record<string, Record<string, number>>;

export interface Known {
  readonly about: string;
  /** The ShellCheck the counts were made with. */
  readonly shellcheck: string;
  /** The rules not held to the list, each with why. */
  readonly leftOut: Readonly<Record<string, string>>;
  /** Why each rule's findings stand. */
  readonly rules: Readonly<Record<string, string>>;
  readonly files: Readonly<Counts>;
}

export interface Finding {
  readonly file: string;
  readonly line: number;
  readonly code: string;
  readonly level: string;
  readonly message: string;
}

/** What one ShellCheck did, as `spawn` reports it. */
export interface Ran {
  readonly status?: number | null;
  readonly stdout?: string;
  readonly stderr?: string;
  readonly error?: Error & { code?: string };
}

export declare function shellScripts(root?: string): string[];
export declare function runBlocks(text: string): Array<{ line: number; script: string; shell: string | null }>;
export declare function filledIn(script: string): string;
export declare function findingsOf(ran: Ran): { findings?: undefined; error: string } | { findings: Array<Omit<Finding, 'file'>>; error?: undefined };
export declare function counted(findings: ReadonlyArray<Finding>, leftOut?: Readonly<Record<string, string>>): Counts;

export interface Difference {
  readonly file: string;
  readonly code: string;
  readonly found: number;
  readonly known: number;
}
export declare function compare(found: Readonly<Counts>, known: Pick<Known, 'leftOut' | 'rules' | 'files'>): { more: Difference[]; fewer: Difference[]; unexplained: string[]; idle: string[] };
export declare function listLine(file: string, rules: Readonly<Record<string, number>>): string;
export declare function listText(known: Known): string;
export declare function report(opts: {
  version: string;
  findings: ReadonlyArray<Finding>;
  unread?: ReadonlyArray<{ readonly file: string; readonly error: string }>;
  known: Known;
  scripts?: number;
  blocks?: number;
}): { code: 0 | 1; lines: string[]; markdown: string };
export declare function checkArgs(path: string, shell?: string | null): string[];
export declare function check(opts?: {
  root?: string;
  shellcheck?: (args: string[], cwd: string) => Promise<Ran>;
  width?: number;
}): Promise<{ findings: Finding[]; unread: Array<{ file: string; error: string }>; scripts: number; blocks: number }>;
