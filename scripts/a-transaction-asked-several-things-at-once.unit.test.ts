// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TRANSACTION ASKED SEVERAL THINGS AT ONCE (2026-12-24).
 *
 * A transaction runs on one connection, and one connection answers one question
 * at a time. Six places of the API asked it several with `Promise.all`: the
 * list of migrations, where each of them is, a migration's own page, its runs,
 * its discovery, and a person's progress. Nothing was quicker for it, since
 * `pg` held the later questions in a queue of its own. And it says now, once
 * per process, that it will not: *"Calling client.query() when the client is
 * already executing a query is deprecated and will be removed in pg@9.0"*.
 * With that release each of those pages would have failed.
 *
 * They ask one after another now, and this keeps it so.
 *
 * WHAT IT READS. Every source file that ships, parsed, so a comment is no spot.
 * A spot is a call that starts several things together (`STARTS_SEVERAL`) where
 * one connection is in hand: inside a function that takes one, or in a class
 * that keeps one. A connection is a parameter or a property of one of the types
 * of `A_CONNECTION`, or a parameter with no type written that has one of the
 * names of `ITS_NAMES`, as the callbacks of `withTenantDb` have it.
 *
 * WHAT TO DO WITH A NEW ONE. Ask one after another, or ask once: one statement
 * that joins, or one with several counts in it. Where what runs together is not
 * the connection's (a provider, a file, a pool, which has connections to
 * spare), put it on `NOT_THE_CONNECTION` with what it is.
 *
 * WHAT IT DOES NOT SEE. Two promises started and awaited later without one of
 * those calls; a connection that arrives inside another object; and a caller
 * in another file that starts two functions together which each take one.
 * `a-page-that-asks-one-thing-at-a-time.integration.test.ts` runs the six
 * places on a real PostgreSQL and listens for what `pg` says.
 */

import { describe, it, expect } from 'vitest';
import ts from 'typescript';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTestSource, readSource, trackedSources, type Spot } from './sast-guard-source.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The calls that start several things together. */
const STARTS_SEVERAL = /^(Promise\.(all|allSettled|any|race)|mapWithConcurrency)$/;
/** The types of one connection: a transaction's handle, or the client under it. */
const A_CONNECTION = /\b(PgDatabase|PgTransaction|LedgerConnection|PoolClient|ClientBase)\b/;
/** What such a parameter is called where no type is written. */
const ITS_NAMES: ReadonlySet<string> = new Set(['db', 'tx', 'trx', 'txDb', 'conn', 'client', 'q']);

/**
 * Where several things run together beside a connection and none of them asks
 * it anything, by file, with what they are. Keep it short: each is a place
 * where a query added to the list would be the fault this file is about.
 */
const NOT_THE_CONNECTION: Readonly<Record<string, { readonly spots: number; readonly what: string }>> = {};

/** Whether `node`, a parameter or a property, holds one connection. */
function isAConnection(node: ts.ParameterDeclaration | ts.PropertyDeclaration, sf: ts.SourceFile): boolean {
  if (node.type) return A_CONNECTION.test(node.type.getText(sf));
  return ts.isParameter(node) && ts.isIdentifier(node.name) && ITS_NAMES.has(node.name.text);
}

/** Whether one connection is in hand at `node`: a function around it takes one, or its class keeps one. */
function hasAConnection(node: ts.Node, sf: ts.SourceFile): boolean {
  for (let at: ts.Node | undefined = node.parent; at; at = at.parent) {
    if (ts.isFunctionLike(at) && at.parameters.some((p) => isAConnection(p, sf))) return true;
    if (
      ts.isClassLike(at) &&
      at.members.some(
        (m) =>
          (ts.isPropertyDeclaration(m) && isAConnection(m, sf)) ||
          (ts.isConstructorDeclaration(m) && m.parameters.some((p) => isAConnection(p, sf))),
      )
    ) {
      return true;
    }
  }
  return false;
}

/** The spots of one source text. */
function severalAtOnce(file: string, text: string): Spot[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const spots: Spot[] = [];
  const walk = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && STARTS_SEVERAL.test(node.expression.getText(sf)) && hasAConnection(node, sf)) {
      spots.push({
        line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1,
        text: node.getText(sf).replace(/\s+/g, ' ').slice(0, 80),
      });
    }
    ts.forEachChild(node, walk);
  };
  walk(sf);
  return spots;
}

const SHIPPED = trackedSources(ROOT, ['apps', 'packages'], /\.ts$/).filter((f) => /\/src\//.test(f) && !isTestSource(f));
const FOUND = new Map(
  SHIPPED.map((file) => [file, severalAtOnce(file, readSource(ROOT, file))] as const).filter(([, spots]) => spots.length > 0),
);

describe('one transaction is asked one thing at a time', () => {
  it('reads the sources that ship, the six places of 2026-12-24 among them', () => {
    expect(SHIPPED.length).toBeGreaterThan(500);
    expect(SHIPPED).toEqual(
      expect.arrayContaining(['apps/api/src/routes/migrations/index.ts', 'apps/api/src/routes/person-progress.ts']),
    );
  });

  it('nothing starts several things together where one connection is in hand', () => {
    const spots = [...FOUND]
      .filter(([file]) => NOT_THE_CONNECTION[file] === undefined)
      .flatMap(([file, found]) => found.map((s) => `${file}:${s.line}  ${s.text}`));
    expect(
      spots,
      `these start several things together while one transaction's connection is in hand:\n  ${spots.join('\n  ')}\n` +
        'pg refuses a second question on a connection that is still answering the first, from its next major ' +
        'version on. Ask one after another, or once; or, where none of them asks the connection, put the file ' +
        'on NOT_THE_CONNECTION here with what they are.',
    ).toEqual([]);
  });

  it('each place it lets through is still there, as many as were looked at', () => {
    const now = Object.fromEntries(Object.keys(NOT_THE_CONNECTION).map((file) => [file, FOUND.get(file)?.length ?? 0]));
    expect(now).toEqual(Object.fromEntries(Object.entries(NOT_THE_CONNECTION).map(([file, { spots }]) => [file, spots])));
  });
});

describe('what counts as one', () => {
  const spotsIn = (source: string): number => severalAtOnce('x.ts', source).length;

  it.each([
    ['a callback of withTenantDb', 'await withTenantDb(t, pool, async (db) => { await Promise.all([a(db), b(db)]); });'],
    ['a function that takes the handle', 'async function f(ledger: PgDatabase) { await Promise.allSettled([a(ledger), b(ledger)]); }'],
    ['a closure inside one', 'async function f(db: PgDatabase) { const g = async () => Promise.all(ids.map((id) => read(db, id))); await g(); }'],
    ['a client of a pool', 'async function f(holder: PoolClient) { await Promise.race([holder.query(x), late]); }'],
    ['a class that is made with one', 'class S { constructor(private readonly conn: LedgerConnection) {} async f() { await Promise.all([this.a(), this.b()]); } }'],
    ['a class that keeps one', 'class S { readonly #at: PgDatabase; async f() { await Promise.all([this.a(), this.b()]); } }'],
    ['the helper that runs a list four at a time', 'await withTenantDb(t, pool, async (tx) => { await mapWithConcurrency(ids, 4, (id) => read(tx, id)); });'],
  ])('%s', (_what, source) => {
    expect(spotsIn(source)).toBe(1);
  });

  it.each([
    ['nothing in hand', 'async function f(pool: Pool) { await Promise.all([a(pool), b(pool)]); }'],
    ['one after another', 'await withTenantDb(t, pool, async (db) => { await a(db); await b(db); });'],
    ['a comment', 'async function f(db: PgDatabase) { /* Promise.all([a(db), b(db)]) */ await a(db); }'],
    ['a name that is something else, by its type', 'async function f(client: ImapFlow) { await Promise.all([a(client), b(client)]); }'],
    ['beside the callback, not in it', 'await Promise.all([withTenantDb(t, pool, async (db) => a(db)), withTenantDb(t, pool, async (db) => b(db))]);'],
  ])('and not: %s', (_what, source) => {
    expect(spotsIn(source)).toBe(0);
  });
});
