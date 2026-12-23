// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Types for the compose check, so its guard can import it.
 *
 * `.mjs` because ci.yml's `deploy-files` runs it on a bare checkout, with no
 * `node_modules`: `node scripts/compose-files.mjs` needs no type stripping.
 */

/** One set of files Compose is given together. */
export interface Stack {
  readonly files: ReadonlyArray<string>;
  /** Which `.env` it gets (`SETTINGS`); none is a machine with no `.env`. */
  readonly settings?: string;
  /** What its caller exports, each a path inside the copy. */
  readonly env?: Readonly<Record<string, string>>;
  readonly by: string;
}
export declare const STACKS: ReadonlyArray<Stack>;
/** A compose file whose one variable nothing sets, which Compose has to warn of, and the variable. */
export declare const CONTROL: { readonly variable: string; readonly file: string };
/** The YAML files under `deploy/` that are no compose file, each with what it is. */
export declare const NOT_COMPOSE: Readonly<Record<string, string>>;
/** How each stack's `.env` is made in the copy at `dir`. */
export declare const SETTINGS: Readonly<Record<string, (dir: string) => void>>;

/** What one `docker` command did, as `spawnSync` reports it. */
export interface Ran {
  readonly status: number | null;
  readonly stdout?: string;
  readonly stderr?: string;
  readonly error?: Error & { code?: string };
}
export type Docker = (args: string[], opts: { env: Record<string, string> }) => Ran;

export declare function deployFiles(root?: string): string[];
export declare function unsetVariables(stderr: string | undefined): string[];
export declare function verdict(ran: Ran): { problems: string[]; warnings: string[] };
export declare function configArgs(stack: Stack, dir: string): string[];
export declare function run(opts?: {
  root?: string;
  stacks?: ReadonlyArray<Stack>;
  docker?: Docker;
  settings?: Readonly<Record<string, (dir: string) => void>>;
}): { code: 0 | 1; lines: string[]; markdown: string };
