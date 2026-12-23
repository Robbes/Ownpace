// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Types for the release an upgrade starts from, so its guard can import it
 * (`scripts/the-release-an-upgrade-starts-from.unit.test.ts`).
 */

export interface Skipped {
  readonly version: string;
  readonly why: 'no tag published' | 'its tag is this build' | `its image was published unsigned: ${string}`;
}

export interface PreviousRelease {
  readonly version: string;
  readonly tag: string;
  readonly commit: string;
  readonly image: string;
  readonly skipped: readonly Skipped[];
}

/** The versions a changelog has released, newest first. */
export declare function releasesIn(changelog: string): string[];

/** Each tag's commit, from `git ls-remote --tags` output, peeled where annotated. */
export declare function tagCommitsFrom(lsRemote: string): Map<string, string>;

/** The image a release was published as (ADR-0040). */
export declare function registryFor(version: string): string;

/** The releases whose appliance image was published without a signature, each with the reason. */
export declare const PUBLISHED_UNSIGNED: Readonly<Record<string, string>>;

/** The newest release whose tag is published, is not `head` and has a signed image; throws when none is left. */
export declare function previousRelease(input: {
  readonly versions: readonly string[];
  readonly tags: ReadonlyMap<string, string>;
  readonly head: string;
  readonly unsigned?: Readonly<Record<string, string>>;
}): PreviousRelease;

/** The last release whose appliance wrote PostgreSQL 18 (workplan 0181). */
export declare const LAST_RELEASE_ON_POSTGRESQL_18: string;

/** `scripts/release-line.json`, as far as the carry-over leg reads it. */
export interface ReleaseLine {
  readonly releases: readonly string[];
  readonly oldestSupported: { readonly ledger: string };
}

/** The release the carry-over leg starts from (0181 T9); throws once D4 has ended the carry-over. */
export declare function carryOverRelease(input: {
  readonly tags: ReadonlyMap<string, string>;
  readonly head: string;
  readonly line: ReleaseLine;
}): PreviousRelease;
