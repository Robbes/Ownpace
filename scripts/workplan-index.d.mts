// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Types for what a guard imports from `workplan-index.mjs`. `.mjs` because
 * the docs-hygiene job runs it on a bare checkout: `node
 * scripts/workplan-index.mjs --check` needs no type stripping.
 */

/** Whether `line` is a table's separator row: `| --- | :-: |`, space allowed around it. */
export declare function isSeparator(line: string | undefined): boolean;
