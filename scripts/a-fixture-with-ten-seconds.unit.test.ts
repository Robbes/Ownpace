// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A hook that builds a database gets two minutes to do it, not vitest's ten
 * seconds.
 *
 * ## The failure this prevents
 *
 * A `beforeAll` that starts a PGlite cluster and runs the full migration chain
 * costs most of a second per migration. Vitest gives a hook **10s by default**,
 * and that budget is spent per-file in a run where dozens of other files are
 * competing for the same machine. So the fixture passes alone and times out in
 * `--project unit`, which is the worst way to find out: a hook timeout reports
 * as SKIPPED tests, not as a failure with a cause. Nothing is red, nothing
 * names a defect, and the file's assertions simply did not run.
 *
 * That is #652, and by 2026-09-13 it had been met and fixed one file at a time
 * at least five separate times — `support-routes`, `support-views`, `grant`,
 * `migrate-upgrade`, `force-rls-managed` — each carrying its own note saying so,
 * each written after the same night of confusion. Five fixtures still had no
 * allowance at all.
 *
 * ## Why a test rather than a sixth note
 *
 * The per-file notes are the fix applied five times; this is the fix applied to
 * the CLASS. A fixture added tomorrow gets the same 10s default and the same
 * silent skip, and no amount of prose in a neighbouring file prevents it.
 *
 * ## Why the AST, and not a pattern
 *
 * Because a pattern got this wrong while the sweep was being written. The
 * allowance is written two ways — `}, 120_000);` on one line, and `},` then a
 * comment then `60_000,` then `);` across four — and a grep for the first
 * spelling reports the second as MISSING. Worse, a "find the first `});`"
 * repair then lands on the NEXT hook and puts a migration timeout on an
 * `afterAll`. `runs-without-a-transpiler.unit.test.ts` states the same rule
 * from its own scar: the thing being checked is syntax, so ask a parser.
 *
 * Until 2026-12-18 that was all this asserted: that a second argument EXISTS.
 * The number was left as a judgement per fixture, and 30s, 60s, 120s and 180s
 * were all in the tree, each with a reason written beside it.
 *
 * ## The number, since 2026-12-19: at least 120 seconds
 *
 * The judgement was wrong at its low end. On 2026-12-08 the push run of
 * `main` (48046089306) failed in its one unit-test leg, on a GitHub-hosted
 * runner: the hook of `a-grant-link-for-a-microsoft-account` ran out of its
 * 30 seconds, and no test failed. The unit-test job's own note on its worker
 * cap, `VITEST_MAX_WORKERS`, records the same on the self-hosted runner from
 * 2026-09-24. #2371 gave that file and two beside it 120 seconds. On
 * 2026-12-18, of the 269 hooks that migrate, 242 had 120 seconds, those
 * three among them, twelve had 180, and fifteen had less: four had 30 and
 * eleven had 60.
 *
 * It follows the machine and not the fixture. Either of two such files runs
 * from start to end in under ten seconds when nothing holds it. With the
 * suite's own processes stopped for part of every 100 ms, as a runner whose
 * processor is taken away stops them, on a machine doing other work
 * (2026-12-18): `support-paging`'s hook ran out of its 30 seconds in 4 runs
 * of 4 when stopped for 90 ms, and `a-voice-per-person`'s out of its 60 in 4
 * of 4 when stopped for 97, after passing its one run at 96. With 120
 * seconds, 3 runs of 3 of each passed under the same stops, vitest spending
 * 40 to 50 seconds and about 80 in the file's hooks and tests. A machine
 * stopped for longer still runs out of 120 as well: it is four times what
 * was seen to run out, not a proof.
 *
 * So every hook that migrates now has at least 120 seconds, written as a
 * number this guard can read: a literal, or a `const` of the same file that
 * is one. More is the author's call, and twelve take 180. A hook's limit
 * measures nothing about the product. It says when to give up on a fixture,
 * and a fixture given less than a slow machine needs fails a run in which
 * every assertion would have held.
 */

import { describe, it, expect } from 'vitest';
import ts from 'typescript';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The trees that hold unit fixtures. */
const TREES = ['apps', 'packages', 'scripts'];

/** The hooks vitest gives a 10s default to. */
const HOOKS = new Set(['beforeAll', 'beforeEach']);

/** Calls that build a database and are therefore what costs the time. */
const MIGRATORS = new Set(['runMigrations', 'runManagedMigrations']);

/** The least a hook that migrates is given, in milliseconds (the header's last section). */
const LEAST_MS = 120_000;

/**
 * The seven suites whose hook had 30 seconds when one of them ran out of it:
 * the three #2371 raised, the first of them the one that failed, and the four
 * raised with the floor. Named, so a walk that stops reading one fails here
 * instead of passing over less.
 */
const HAD_THIRTY_SECONDS = [
  'apps/api/src/routes/a-grant-link-for-a-microsoft-account.unit.test.ts',
  'apps/api/src/routes/a-grant-link-for-a-dropbox-account.unit.test.ts',
  'apps/api/src/routes/a-link-that-can-be-reported.unit.test.ts',
  'apps/api/src/routes/grant.unit.test.ts',
  'apps/api/src/routes/support-routes.unit.test.ts',
  'apps/api/src/routes/support-paging.unit.test.ts',
  'apps/api/src/a-report-that-reaches-support-by-mail.unit.test.ts',
];

interface MigratingHook {
  readonly line: number;
  readonly hasTimeout: boolean;
  /** The second argument as the file writes it. */
  readonly written: string | undefined;
  /** And in milliseconds, where it is a number this guard can read. */
  readonly ms: number | undefined;
}

function everyUnitTest(): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.unit.test.ts')) out.push(p);
    }
  };
  for (const t of TREES) walk(join(ROOT, t));
  return out;
}

/** Does this node's subtree call one of the migrators? */
function migratesWithin(node: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && MIGRATORS.has(n.expression.text)) {
      found = true;
      return;
    }
    ts.forEachChild(n, visit);
  };
  ts.forEachChild(node, visit);
  return found;
}

/**
 * A timeout in milliseconds, where the file states it as a number: a numeric
 * literal, or the name of a top-level `const` of the same file whose value is
 * one (`PGLITE_CASE_MS`). Anything else is not read, and is refused below:
 * a floor cannot be held on a number that is worked out somewhere else.
 */
function milliseconds(arg: ts.Expression, sf: ts.SourceFile): number | undefined {
  // The parser has already taken the separators out: `30_000` reads "30000".
  if (ts.isNumericLiteral(arg)) return Number(arg.text);
  if (!ts.isIdentifier(arg)) return undefined;
  for (const statement of sf.statements) {
    if (!ts.isVariableStatement(statement) || !(statement.declarationList.flags & ts.NodeFlags.Const)) continue;
    for (const declared of statement.declarationList.declarations) {
      if (ts.isIdentifier(declared.name) && declared.name.text === arg.text && declared.initializer && ts.isNumericLiteral(declared.initializer)) {
        return Number(declared.initializer.text);
      }
    }
  }
  return undefined;
}

/** Every migrating hook in one file's text: whether it was given a timeout, and which. */
function hooksIn(file: string, text: string): MigratingHook[] {
  // Cheap pre-filter: parsing every unit test would cost seconds for nothing.
  if (![...MIGRATORS].some((m) => text.includes(m))) return [];

  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const hooks: MigratingHook[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && HOOKS.has(n.expression.text)) {
      const body = n.arguments[0];
      if (body && migratesWithin(body)) {
        const timeout = n.arguments[1];
        hooks.push({
          line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1,
          hasTimeout: timeout !== undefined,
          written: timeout?.getText(sf),
          ms: timeout === undefined ? undefined : milliseconds(timeout, sf),
        });
      }
    }
    ts.forEachChild(n, visit);
  };
  ts.forEachChild(sf, visit);
  return hooks;
}

/** Every migrating hook in one file. */
function migratingHooks(file: string): MigratingHook[] {
  return hooksIn(file, readFileSync(file, 'utf8'));
}

/** What is wrong with a hook's timeout, if anything: none, one this guard cannot read, or one under the floor. */
function short(hook: MigratingHook): string | undefined {
  if (!hook.hasTimeout) return 'no timeout, so 10 seconds';
  if (hook.ms === undefined) return `${hook.written} is not a number this guard can read`;
  if (hook.ms < LEAST_MS) return `${hook.written}, under ${LEAST_MS}`;
  return undefined;
}

describe('a hook that migrates is given time to migrate', () => {
  const files = everyUnitTest();

  it('finds the fixtures to check', () => {
    // Guards the guard: a scan over nothing passes silently, and this whole
    // test is a scan.
    expect(files.length).toBeGreaterThan(200);
    const migrating = files.flatMap((f) => migratingHooks(f));
    expect(migrating.length).toBeGreaterThan(30);
  });

  it('gives every one of them an explicit timeout', () => {
    const bare: string[] = [];
    for (const file of files) {
      for (const hook of migratingHooks(file)) {
        if (!hook.hasTimeout) bare.push(`${relative(ROOT, file)}:${hook.line}`);
      }
    }

    expect(
      bare,
      'These hooks start a database and run the migration chain on vitest\'s 10s default. ' +
        'Under a full `--project unit` run that budget is spent competing with dozens of ' +
        'other files, and the fixture times out — reporting its tests as SKIPPED rather ' +
        'than failing with a cause (#652). Give the hook a second argument: 120_000, as ' +
        'almost every such hook in this tree has, or more with a note saying why.',
    ).toEqual([]);
  });

  it('reads the seven whose hook had thirty seconds when one of them ran out', () => {
    for (const path of HAD_THIRTY_SECONDS) {
      const hooks = migratingHooks(join(ROOT, path));
      expect(hooks.length, `${path}: no hook that migrates was found`).toBeGreaterThan(0);
      for (const hook of hooks) expect(hook.ms, `${path}:${hook.line}`).toBeGreaterThanOrEqual(LEAST_MS);
    }
  });

  it('gives every one of them at least 120 seconds, in a number it can read', () => {
    const tight: string[] = [];
    for (const file of files) {
      for (const hook of migratingHooks(file)) {
        const wrong = short(hook);
        if (hook.hasTimeout && wrong !== undefined) tight.push(`${relative(ROOT, file)}:${hook.line}: ${wrong}`);
      }
    }

    expect(
      tight,
      'These hooks start a database and run the migration chain in less than 120 seconds. ' +
        'On 2026-12-08 one with 30 seconds ran out of them on a slow runner, with no test ' +
        'failing, and main was red (#2371). Write 120_000, or more with a note saying why; ' +
        'as a number, or a const of the same file that is one, so that this guard can read it.',
    ).toEqual([]);
  });

  it('reads the number each way it is written, and refuses what it cannot read', () => {
    const hook = (source: string): MigratingHook[] => hooksIn('x.unit.test.ts', source);
    const migrate = 'await runMigrations({ driver });\n  await runManagedMigrations({ driver });';

    // On one line, and the other spelling: a comment between the body and the number.
    expect(hook(`beforeAll(async () => {\n  ${migrate}\n}, 30_000);\n`).map(short)).toEqual(['30_000, under 120000']);
    expect(hook(`beforeAll(\n  async () => {\n  ${migrate}\n},\n  // a note\n  60_000,\n);\n`).map(short)).toEqual(['60_000, under 120000']);
    expect(hook(`beforeAll(async () => {\n  ${migrate}\n}, 120_000);\n`).map(short)).toEqual([undefined]);
    expect(hook(`beforeEach(async () => {\n  ${migrate}\n}, 180000);\n`).map(short)).toEqual([undefined]);

    // A const of the same file, read; and one that is under the floor.
    expect(hook(`const CASE_MS = 180_000;\nbeforeAll(async () => {\n  ${migrate}\n}, CASE_MS);\n`).map(short)).toEqual([undefined]);
    expect(hook(`const CASE_MS = 45_000;\nbeforeAll(async () => {\n  ${migrate}\n}, CASE_MS);\n`).map(short)).toEqual(['CASE_MS, under 120000']);

    // Worked out, imported, or reassignable: not read, so not passed.
    expect(hook(`beforeAll(async () => {\n  ${migrate}\n}, 2 * 60_000);\n`).map(short)).toEqual(['2 * 60_000 is not a number this guard can read']);
    expect(hook(`import { CASE_MS } from './limits.ts';\nbeforeAll(async () => {\n  ${migrate}\n}, CASE_MS);\n`).map(short)).toEqual([
      'CASE_MS is not a number this guard can read',
    ]);
    expect(hook(`let CASE_MS = 180_000;\nbeforeAll(async () => {\n  ${migrate}\n}, CASE_MS);\n`).map(short)).toEqual([
      'CASE_MS is not a number this guard can read',
    ]);

    // None at all is the first case's business; a hook that migrates nothing is nobody's.
    expect(hook(`beforeAll(async () => {\n  ${migrate}\n});\n`).map(short)).toEqual(['no timeout, so 10 seconds']);
    expect(hook(`// runMigrations is named here only\nbeforeAll(async () => {\n  await seed();\n}, 5_000);\n`)).toEqual([]);
  });
});
