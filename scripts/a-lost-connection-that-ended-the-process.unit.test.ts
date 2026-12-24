// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVERY POOL SAYS A LOST CONNECTION, AND NONE ENDS ITS PROCESS OVER ONE
 * (2026-12-24; workplan 0006 §AJ).
 *
 * `pg` tells of a connection that PostgreSQL ended by an `'error'` event, and
 * Node ends a process over an `'error'` that nobody listens to. The API's
 * pools had no listener, nor had the ledger's or the worker's: a database
 * restarted beside a running API ended it, with every request it was
 * answering. Three pools, each written after somebody had thought of it, had
 * one of their own, for the half where the connection was idle.
 *
 * So a pool the service or the appliance makes is handed, where it is made, to
 * `resilientPool` (`packages/ledger/src/resilient-pool.ts`), which listens for
 * both halves: `resilientPool(new Pool({…}), 'whose')`. The parser reads the
 * sources, so a pool named in a comment is none. A `pg` client of its own has
 * the same `'error'`, and there is none: one is refused too, until it listens.
 *
 * One pool listens for itself (`FOR_ITSELF`): the job queue's own, in a package
 * that does not know the ledger's. Its two listeners are held by its own tests.
 *
 * WHAT IT DOES NOT SEE. A pool that a library makes for itself (pg-boss, whose
 * errors the same file hears). And the tools in `scripts/`, which are run by
 * hand and end after a question or two.
 */

import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { isTestSource, readSource, trackedSources, type Spot } from './sast-guard-source.ts';

const REPO = fileURLToPath(new URL('..', import.meta.url));

/** A pool that listens for itself, with the two places that do, for a connection nobody uses and for one in use. */
const FOR_ITSELF: Record<string, readonly string[]> = {
  'packages/scheduler/src/pg-boss/job-runner.ts': ["this.pool.on('error'", "client.on('error', onError);"],
};

/** What makes a pool or a client of `pg`: by the name it is imported under. */
const MADE = new Set(['Pool', 'Client']);

interface Made extends Spot {
  /** Handed at once to `resilientPool`, with a name of its own for the log. */
  readonly listened: boolean;
}

/** The pools and clients of `pg` a source makes, whether it imports `pg` by name, as a whole or when it is asked. */
function poolsMade(file: string, text: string): Made[] {
  // Not every `Pool` is pg's: undici has one too.
  if (!/(?:from|import\()\s*'pg'/.test(text)) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const made: Made[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isNewExpression(node)) {
      const named = ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : node.expression.getText(source);
      if (MADE.has(named)) {
        const call = node.parent;
        const listened =
          ts.isCallExpression(call) &&
          call.expression.getText(source) === 'resilientPool' &&
          call.arguments[0] === node &&
          call.arguments[1] !== undefined;
        const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        made.push({ line, text: node.getText(source).replace(/\s+/g, ' ').slice(0, 80), listened });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return made;
}

const SOURCES = trackedSources(REPO, ['apps', 'packages'], /\/src\/.*\.(ts|tsx|mjs)$/).filter((file) => !isTestSource(file));

describe('every pool a process of ours makes', () => {
  const found = SOURCES.flatMap((file) => poolsMade(file, readSource(REPO, file)).map((made) => ({ file, ...made })));

  it('is handed to `resilientPool` where it is made', () => {
    expect(
      found.filter((made) => !made.listened && !FOR_ITSELF[made.file]).map((made) => `${made.file}:${made.line}: ${made.text}`),
    ).toEqual([]);
  });

  it.each(Object.entries(FOR_ITSELF))('or listens for itself, and makes one pool: %s', (file, places) => {
    expect(found.filter((made) => made.file === file)).toHaveLength(1);
    for (const place of places) expect(readSource(REPO, file)).toContain(place);
  });

  it('is found in the places known to make one, so a source this cannot read does not pass for one with none', () => {
    const files = new Set(found.map((made) => made.file));
    for (const file of [
      'apps/api/src/index.ts',
      'apps/api/src/middleware/auth.ts',
      'apps/api/src/scripts/operator.ts',
      'apps/worker/src/cli/index.ts',
      'apps/worker/src/jobs/managed-purge-closed.ts',
      'apps/worker/src/jobs/managed-retention.ts',
      'apps/worker/src/jobs/managed-sync-tick.ts',
      'apps/worker/src/jobs/task-pools.ts',
      'packages/ledger/src/db.ts',
      'packages/ledger/src/migrate.ts',
    ]) {
      expect(files, file).toContain(file);
    }
  });
});

describe('what is read as a pool nobody listens to', () => {
  const PG = "import { Pool } from 'pg';\n";
  const unheard = (text: string): number => poolsMade('a.ts', text).filter((made) => !made.listened).length;

  it.each([
    ['one of its own', `${PG}const pool = new Pool({ connectionString });`],
    ['one with a listener for the idle half alone', `${PG}const pool = new Pool({});\npool.on('error', () => {});`],
    ['one the helper was given no name for', `${PG}const pool = resilientPool(new Pool({}));`],
    ['one handed to something else', `${PG}const driver = pgDriver(new Pool({}));`],
    ['one from the whole package', "import pg from 'pg';\nconst pool = new pg.Pool({});"],
    ['one whose package is loaded when it is asked for', "const { Pool } = await import('pg');\nconst pool = new Pool({});"],
    ['a client', "import { Client } from 'pg';\nconst client = new Client({});"],
  ])('%s', (_what, text) => {
    expect(unheard(text)).toBe(1);
  });

  it.each([
    ['one handed over', `${PG}const pool = resilientPool(new Pool({}), 'the requests');`],
    ['one handed over across lines', `${PG}const pool = resilientPool(\n  new Pool({ max: 1 }),\n  "the audit export's key",\n);`],
    ['one a comment names', `${PG}// never new Pool({})\n/* new Pool({}) */`],
    ["another package's", "import { Pool } from 'undici';\nconst pool = new Pool('https://example.test');"],
  ])('and not: %s', (_what, text) => {
    expect(unheard(text)).toBe(0);
  });
});
