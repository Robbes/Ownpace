// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A HOLD THAT HOLDS EVERY DOOR (workplan 0132 T6 (b); 0131 §6 R7 step 4).
 *
 * The operator hold (managed migration 0023) is how a deploy drains: start
 * nothing new, wait until the tick's log says no pass is still in flight,
 * deploy, lift the hold. Only the sync tick read it. The eight places in this
 * API that enqueue a task on a person's request did not, so a tester who
 * pressed *Sync now* during a deploy started a pass after the operator had
 * watched the in-flight count reach 0, on tasks about to be replaced.
 *
 * Every enqueue now goes through one function, `enqueueUnlessHeld`, which
 * reads the open hold first and, while one is open, answers 409 with the
 * hold's sentence and enqueues nothing. This file holds that in three ways:
 *
 *  1. **The sweep.** Every source file under `apps/api/src` is read, and the
 *     only call that enqueues is the one inside that function: the pg-boss
 *     producer's (workplan 0167 T6; Trigger.dev's `tasks.trigger` until
 *     alpha.18 removed it, T9). A new door that enqueues itself fails here, by
 *     file, before anybody presses it during a deploy. Only that function and
 *     `job-runner.ts` may reach the producer or name the runner's module.
 *     The number of doors that call the function is counted too, so a ninth
 *     door gets a row in the table (`enqueueDoors`, in
 *     `__tests__/doors-that-start-work.ts`, which the closed organisation's
 *     guard presses too) rather than going untested.
 *  2. **The doors.** Each of the eight, pressed over a real (in-process)
 *     ledger with both migration chains, with a hold open: 409, the
 *     operator's sentence word for word, no enqueue, and for the four doors
 *     that write before they enqueue, nothing written. The same presses with
 *     no hold open each enqueue once, which is what makes the first half
 *     mean something: a door this harness could not reach would pass it.
 *     A hold with no sentence still says one, and a hold that could not be
 *     read fails the press rather than letting it through (hard rule 9).
 *  3. **The spec.** Each door's entry in `apps/api/docs/openapi.yaml`
 *     names `PlatformHeld`, so a client knows `platform_held` exists, and the
 *     body the held door actually sends is valid against that entry. Naming
 *     it was not enough: `/start` and `/sync` first documented the 409 as
 *     `oneOf: [Error, PlatformHeld]`, and a held body is an `Error` too
 *     (`Error` pins no value of `error`), so it matched both branches and
 *     `oneOf`, which wants exactly one, refused the answer the door gives.
 *  4. **The joins.** A press the route itself answers by joining work
 *     already under way enqueues nothing, and is answered as before while a
 *     hold is open: *Start* on an active migration, a running verification, a
 *     queued receipt, a running confirmation. Discovery's join is not the
 *     route's but the runner's (an idempotency key, applied inside the
 *     enqueue), so a discovery press is refused even when it would only have
 *     joined a count begun earlier.
 *
 * And an operator can hold ONE organisation while every other goes on
 * (workplan 0143 T2d, managed migration 0075). The same doors answer the same
 * way, under a code of their own, `organisation_held`: a screen that waits for
 * the platform's hold to be lifted would wait for the wrong one. Where both
 * are open the organisation's own is said, because it outlasts a deploy.
 */

// The IMAP source's password is sealed with a key of the test's own (workplan 0174).
process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { SecretStore } from '@openmig/core/secret-store';
import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest';
import { join, relative } from 'node:path';
import ts from 'typescript';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import {
  M,
  code,
  enqueueDoors,
  seedTheOldCopiesDoor, seedTheScanDoor,
  sourceFiles as shippedFiles,
  specChecker,
  type Door,
} from './__tests__/doors-that-start-work.ts';

const SRC = import.meta.dirname;
/** The one module allowed to enqueue, relative to `apps/api/src`. */
const THE_FUNCTION_FILE = 'enqueue-unless-held.ts';

// ─── 1. The sweep ────────────────────────────────────────────────────────────

/** Every shipped source file under apps/api/src (`__tests__/doors-that-start-work.ts`). */
const sourceFiles = (): string[] => shippedFiles(SRC);

/**
 * Every way a producer enqueues: `enqueue` and `enqueueAndWait` (Trigger.dev's
 * SDK's `tasks.trigger` and the rest, until alpha.18). Not `free.enqueue(`:
 * that is the enqueue `enqueueIfFree` hands back (`start-when-granted.ts`,
 * `copy-everything.ts`), the function's own, after it asked.
 */
const ENQUEUE_CALL = /(?<!\bfree)\.\s*(enqueue|enqueueAndWait)\s*\(/g;

/**
 * The operator's own producer, at the machine (`operator.sh jobs run`), which
 * no route loads; the producer test below holds what it may reach.
 */
const THE_OPERATORS_FILE = 'scripts/operator-jobs.ts';

/** The files that enqueue, and how many times each. */
function enqueueCalls(): Map<string, number> {
  const found = new Map<string, number>();
  for (const file of sourceFiles()) {
    const count = code(file).match(ENQUEUE_CALL)?.length ?? 0;
    if (count > 0) found.set(relative(SRC, file), count);
  }
  return found;
}

/**
 * The doors that call the function, by file. Eight on 2026-09-27: four in
 * each of the two migration routers. Since 0132 T9 *Sync now*'s door lives in
 * `routes/migrations/sync-now.ts` (`pressSyncNow`), which the route and the
 * machine's press for live's pass check both call: still eight. A door added
 * later is one more here and one more row in `enqueueDoors`
 * (`__tests__/doors-that-start-work.ts`).
 */
const DOORS_BY_FILE: Readonly<Record<string, number>> = {
  // The scan for the list of who writes to a mailbox (workplan 0188 T5).
  'routes/correspondents.ts': 1,
  // And the same scan for a list made from an account that is in no migration (0188 §12).
  'routes/correspondents/accounts.ts': 1,
  'routes/migrations/index.ts': 3,
  'routes/migrations/sync-now.ts': 1,
  // The fifth is the press for all old copies of files that moved (0058 T31): a pass carries out what it orders.
  'routes/migrations/operating-routes.ts': 5,
  // *Start over* (0190 T6): one call, in the one handler of its presses.
  'routes/migrations/start-over-routes.ts': 1,
};

/**
 * What a file takes from `job-runner.ts`: each imported name as the runner
 * exports it (whatever the file calls it), or `*` for the whole module, by a
 * namespace, a default or a dynamic import. Parsed, so an alias is seen.
 */
function takenFromTheRunner(file: string, text: string): string[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  const isRunner = (spec: ts.Node | undefined) =>
    spec !== undefined && ts.isStringLiteralLike(spec) && /(^|\/)job-runner(\.ts)?$/.test(spec.text);
  const taken: string[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && isRunner(node.moduleSpecifier)) {
      if (ts.isExportDeclaration(node)) {
        const named = node.exportClause;
        if (!named || !ts.isNamedExports(named)) taken.push('*');
        else for (const el of named.elements) taken.push((el.propertyName ?? el.name).text);
      } else {
        const clause = node.importClause;
        if (clause?.name) taken.push('*');
        const named = clause?.namedBindings;
        if (named && ts.isNamespaceImport(named)) taken.push('*');
        if (named && ts.isNamedImports(named)) for (const el of named.elements) taken.push((el.propertyName ?? el.name).text);
      }
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && isRunner(node.arguments[0])) {
      taken.push('*');
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return taken;
}

describe('the sweep: nothing in apps/api/src enqueues except through the one function', () => {
  it('the one enqueue call is inside enqueueUnlessHeld, and there is no other', () => {
    const found = enqueueCalls();
    const elsewhere = [...found].filter(([file]) => file !== THE_FUNCTION_FILE && file !== THE_OPERATORS_FILE);
    expect(
      elsewhere,
      'these files enqueue a job without asking the platform hold; route the\n' +
        'call through enqueueUnlessHeld (apps/api/src/enqueue-unless-held.ts), which answers 409\n' +
        'with the hold’s sentence while one is open (workplan 0132 T6 (b))',
    ).toEqual([]);
    expect(found.get(THE_FUNCTION_FILE)).toBe(1);
  });

  it('no file reaches Trigger.dev’s client, which alpha.18 removed (workplan 0167 T9)', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles()) {
      const rel = relative(SRC, file);
      const text = code(file);
      if (/from\s+['"]@trigger\.dev\//.test(text)) offenders.push(`${rel}: imports the SDK`);
      if (/\bgetTriggerClient\b/.test(text)) offenders.push(`${rel}: names getTriggerClient`);
    }
    expect(offenders).toEqual([]);
  });

  it('the pg-boss enqueue is the function’s too: the producer is reached from it and the cancel only', () => {
    // 0167 T6. On pg-boss the enqueue is the producer's, which the sweep's
    // SDK calls above do not match. The producer is made in `job-runner.ts`
    // and handed out by `pgBossProducer()`; only the one function (which
    // enqueues on it) and that file (whose cancel uses it) may import it, by
    // any local name, and only those two may name the runner's module at all.
    // Matched by what each file imports, parsed, not by the call's text, so
    // `import { pgBossProducer as aProducer }` is caught; and nothing may take
    // `job-runner.ts` whole (a namespace or a dynamic import), which would
    // reach the producer under a name no import lists.
    const RUNNER_FILE = 'job-runner.ts';
    const importers: string[] = [];
    const wholes: string[] = [];
    const namers: string[] = [];
    const makers: string[] = [];
    for (const file of sourceFiles()) {
      const rel = relative(SRC, file);
      const text = code(file);
      for (const taken of takenFromTheRunner(file, text)) {
        if (taken === 'pgBossProducer') importers.push(rel);
        if (taken === '*') wholes.push(rel);
      }
      if (/\bpgBossProducer\b/.test(text) && rel !== RUNNER_FILE && !importers.includes(rel)) importers.push(`${rel} (by name)`);
      if (text.includes('@openmig/scheduler/pg-boss')) namers.push(rel);
      if (/\bnew\s+PgBossProducer\b|\bPgBossJobRunner\b/.test(text)) makers.push(rel);
    }
    // THE OPERATOR'S OWN PRODUCER (workplan 0167 T7, #2044 beside #2045):
    // `operator.sh jobs` (scripts/operator-jobs.ts) makes a producer of its
    // own, at the machine, as the jobs role. It is no door: no route loads it,
    // only operator.ts (for `jobs`) and operator-close.ts (the close's cancel
    // on pg-boss) do, each by a dynamic import, and its `run` reads the hold
    // itself before it enqueues, refusing while it is open unless told
    // `--despite-hold`. Held to exactly that, then left out of the lists.
    const OPERATOR_FILE = 'scripts/operator-jobs.ts';
    const operatorJobs = code(join(SRC, OPERATOR_FILE));
    expect(operatorJobs.search(/readHold\s*\(\s*\)/)).toBeGreaterThan(-1);
    expect(operatorJobs.search(/readHold\s*\(\s*\)/)).toBeLessThan(operatorJobs.search(/\.enqueue\s*\(/));
    expect(operatorJobs).toMatch(/if \(hold && !command\.despiteHold\)/);
    expect(operatorJobs).toContain('readOpenPause(');
    const loaders = sourceFiles()
      .map((f) => [relative(SRC, f), code(f)] as const)
      .filter(([rel, text]) => rel !== OPERATOR_FILE && /operator-jobs(\.ts)?['"]/.test(text));
    expect(loaders.map(([rel]) => rel).sort()).toEqual(['scripts/operator-close.ts', 'scripts/operator.ts']);
    for (const [rel, text] of loaders) {
      expect(text, `${rel} loads operator-jobs.ts statically`).not.toMatch(/^\s*import\s[^;]*from\s+['"]\.\/operator-jobs(\.ts)?['"]/m);
      expect(text, rel).toMatch(/import\(\s*['"]\.\/operator-jobs\.ts['"]\s*\)/);
    }
    const notTheOperator = (list: string[]) => list.filter((rel) => rel !== OPERATOR_FILE);
    expect(notTheOperator(importers).sort()).toEqual([THE_FUNCTION_FILE]);
    expect(wholes).toEqual([]);
    expect(notTheOperator(namers).sort()).toEqual([THE_FUNCTION_FILE, RUNNER_FILE].sort());
    expect(notTheOperator(makers)).toEqual([RUNNER_FILE]);
    // In the function's file, the producer's enqueue comes after the hold, as the SDK's does.
    const text = code(join(SRC, THE_FUNCTION_FILE));
    expect(text.search(/producer\.enqueue\s*\(/)).toBeGreaterThan(text.indexOf('status(409)'));
    expect(text.match(/\.enqueue\s*\(/g)?.length).toBe(1);
  });

  it('the function’s file hands out no other enqueue: its exports are these, and nothing re-exported', () => {
    // The pg-boss half is not exported; a door that imported it would enqueue
    // round the hold. A new export here is a decision, made in this list.
    const exported = [...code(join(SRC, THE_FUNCTION_FILE)).matchAll(
      /^export\s+(?:async\s+)?(?:function|const|let|type|interface|class)\s+(\w+)/gm,
    )].map((m) => m[1]);
    expect(exported.sort()).toEqual(
      [
        'Enqueue',
        'EnqueueAsked',
        'HELD_DEFAULT',
        // What a door of a held organisation says when the operator typed nothing (0143 T2d): no enqueue.
        'ORGANISATION_HELD_DEFAULT',
        'QUEUE_UNREACHABLE',
        'durationSeconds',
        // What a door says of a failed enqueue, never the error (workplan 0006 §Y): no enqueue.
        'enqueueFailedSentence',
        'enqueueIfFree',
        'enqueueUnlessHeld',
        'isUnreachable',
        'pgBossOptionsFor',
        // The organisation's hold answered for a door that starts nothing (2026-12-24): no enqueue.
        'refusedAsHeld',
      ].sort(),
    );
    expect(code(join(SRC, THE_FUNCTION_FILE))).not.toMatch(/^export\s*(?:\*|\{|default)/m);
  });

  it('the function reads the hold before it hands back the enqueue', () => {
    const text = code(join(SRC, THE_FUNCTION_FILE));
    const enqueueAt = text.search(ENQUEUE_CALL);
    // The close, the organisation's own hold, the platform's: read in the order
    // they are said, which is what outlasts what (0143 T2d).
    const reads = ['readOrganisationClosure(', 'readOrganisationHold(', 'readOpenPause('].map((name) => text.indexOf(name));
    expect(Math.min(...reads)).toBeGreaterThan(-1);
    expect([...reads].sort((a, b) => a - b)).toEqual(reads);
    // Each refusal, through the writer (0182 T3), before the enqueue is reached.
    const refusals = ['refuseAsClosed(res', "error: 'organisation_held'", "error: 'platform_held'"].map((name) =>
      text.indexOf(name),
    );
    expect(Math.min(...refusals)).toBeGreaterThan(Math.max(...reads));
    expect([...refusals].sort((a, b) => a - b)).toEqual(refusals);
    expect(enqueueAt).toBeGreaterThan(Math.max(...refusals));
  });

  it('every door that enqueues calls the function, and each has a row below', () => {
    const calls: Record<string, number> = {};
    for (const file of sourceFiles()) {
      const rel = relative(SRC, file);
      if (rel === THE_FUNCTION_FILE) continue;
      const count = code(file).match(/\benqueueUnlessHeld\s*\(/g)?.length ?? 0;
      if (count > 0) calls[rel] = count;
    }
    expect(calls).toEqual(DOORS_BY_FILE);
    expect(DOORS.length).toBe(Object.values(DOORS_BY_FILE).reduce((a, b) => a + b, 0));
  });

  it('the two starts with nobody to answer ask the same two questions, each from its one file', () => {
    // A migration that starts by itself when its person's grant lands (ADR-0035's
    // amendment, start when granted), and the count after *Copy everything*
    // (2026-12-23): `enqueueIfFree` asks the close and the hold as
    // `enqueueUnlessHeld` does, with nobody to answer. Their cases, held
    // included, are `start-when-granted.unit.test.ts`'s and
    // `a-90-day-migration-at-the-doors.unit.test.ts`'s.
    const calls: Record<string, number> = {};
    for (const file of sourceFiles()) {
      const rel = relative(SRC, file);
      if (rel === THE_FUNCTION_FILE) continue;
      const count = code(file).match(/\benqueueIfFree\s*\(/g)?.length ?? 0;
      if (count > 0) calls[rel] = count;
    }
    expect(calls).toEqual({
      'routes/migrations/copy-everything.ts': 1,
      'routes/migrations/start-when-granted.ts': 1,
    });
  });
});

// ─── 2. The doors ────────────────────────────────────────────────────────────

// UUID family 0132b6d0-…, unused elsewhere in the repo.
const TENANT = '0132b6d0-e29b-41d4-a716-446655440001';
const CONN = '0132b6d0-e29b-41d4-a716-446655440011';
const BOX = '0132b6d0-e29b-41d4-a716-446655440021';
const ACTIVE = '0132b6d0-e29b-41d4-a716-446655440031';
const DRAFT = '0132b6d0-e29b-41d4-a716-446655440032';
const HASH = 'f'.repeat(64);

/** What the operator typed. Dutch, as the alpha's operator writes it (0132 D6, T6 step 2). */
const SENTENCE = 'We werken het platform bij. Rond 15:00 kopiëren we weer.';

let driver: LedgerDriver;

vi.mock('./middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'tester', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { enqueued } = vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return { enqueued: [] as string[] };
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('./__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (taskId: string) => {
    enqueued.push(taskId);
    return `run-${enqueued.length}`;
  }),
);

// The ledger's apply gates are not this file's subject; every one of them
// answers "permitted", so the two apply doors reach the point where they
// would write a receipt and enqueue. `apply-routes.integration.test.ts` holds
// the gates themselves.
vi.mock('@openmig/core', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const permitted = async (deps: { domain: string }) => ({ ok: true, domain: deps.domain });
  return { ...actual, evaluateApplyDeletion: permitted, evaluateApplyRelocation: permitted };
});

// Each hold is read through the real function; `failNextRead` stands in for a
// database that could not be asked for one of them.
const { failNextRead } = vi.hoisted(() => ({ failNextRead: { on: false as false | 'platform' | 'organisation' } }));
vi.mock('@openmig/managed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/managed')>();
  return {
    ...actual,
    readOpenPause: (db: Parameters<typeof actual.readOpenPause>[0]) => {
      if (failNextRead.on === 'platform') {
        failNextRead.on = false;
        return Promise.reject(new Error('relation "platform_pause" could not be read'));
      }
      return actual.readOpenPause(db);
    },
    readOrganisationHold: (...asked: Parameters<typeof actual.readOrganisationHold>) => {
      if (failNextRead.on === 'organisation') {
        failNextRead.on = false;
        return Promise.reject(new Error('relation "organisation_hold" could not be read'));
      }
      return actual.readOrganisationHold(...asked);
    },
  };
});

const { default: migrationRoutes } = await import('./routes/migrations/index.ts');
const { default: correspondentRoutes } = await import('./routes/correspondents.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);
app.use('/api/correspondents', correspondentRoutes);

async function count(sqlText: string, params: unknown[]): Promise<number> {
  const conn = await driver.acquire();
  try {
    const r = await conn.query(sqlText, params);
    return Number((r.rows[0] as { n: string | number }).n);
  } finally {
    await conn.release();
  }
}

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

/** The eight doors, over this file's rows (`__tests__/doors-that-start-work.ts`). */
const DOORS: readonly Door[] = enqueueDoors({ active: ACTIVE, draft: DRAFT, hash: HASH, tenant: TENANT, count, run: sql });

async function openHold(message: string | null): Promise<void> {
  await sql(`INSERT INTO platform_pause (message, started_by) VALUES ($1, 'operator-sub')`, [message]);
}

async function liftHold(): Promise<void> {
  await sql(`UPDATE platform_pause SET ended_at = now(), ended_by = 'operator-sub' WHERE ended_at IS NULL`);
}

/** Another organisation, held in a case below and never pressed. */
const NEIGHBOUR = '0132b6d0-e29b-41d4-a716-446655440002';
/** What the operator typed for this organisation alone (0143 T2d). */
const OWN_SENTENCE = 'We kijken uw agenda na. U hoeft niets te doen.';

async function openOwnHold(message: string | null, tenant = TENANT): Promise<void> {
  await sql(`INSERT INTO organisation_hold (tenant_id, message, started_by) VALUES ($1, $2, 'operator-sub')`, [
    tenant,
    message,
  ]);
}

async function liftOwnHold(): Promise<void> {
  await sql(`UPDATE organisation_hold SET ended_at = now(), ended_by = 'operator-sub' WHERE ended_at IS NULL`);
}

const press = (door: Door) => request(app).post(door.path).send(door.body ?? {});

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  // `platform_pause` is the managed chain's (0023); these doors are the
  // managed API's, and activation writes a managed table too.
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2), ($3,$4)', [TENANT, 'held', NEIGHBOUR, 'beside it']);
  await sql(
    // With its password, as the create door stores one: since workplan 0174 a
    // password source with none waits for a grant, and Start says so first.
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
     VALUES ($1,$2,'source','imap','i','{}'::jsonb,'connected',$3)`,
    [CONN, TENANT, JSON.stringify(SecretStore.encryptCredentials({ password: 'p' }).encrypted)],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','held@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  await sql(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status)
     VALUES ($1,$3,$4,'active'), ($2,$3,$4,'paused')`,
    [ACTIVE, DRAFT, TENANT, BOX],
  );
  // The ninth and tenth doors' rows (workplan 0188 T5 and §12): the scan for the list of who writes.
  await seedTheScanDoor(sql, { tenant: TENANT, active: ACTIVE });
  await seedTheOldCopiesDoor(sql, { tenant: TENANT, active: ACTIVE });
  // PGlite and both migration chains; see awaiting-grant.unit.test.ts for why
  // this is not vitest's default 10s.
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(() => {
  enqueued.length = 0;
});

describe('while a hold is open, every door answers 409 with the hold’s sentence and enqueues nothing', () => {
  beforeAll(() => openHold(SENTENCE));
  afterAll(() => liftHold());

  it.each(DOORS.map((d) => [d.name, d] as const))('%s', async (_name, door) => {
    const before = door.wrote ? await door.wrote() : 0;

    const res = await press(door);

    expect(res.status, JSON.stringify(res.body)).toBe(409);
    // Word for word: the operator wrote it for the people reading it, as
    // `message` alone (0182 T3), with when the hold began beside it.
    expect(res.body).toEqual({ error: 'platform_held', message: SENTENCE, since: expect.any(String) });
    expect(enqueued, 'a held door enqueued a task').toEqual([]);
    if (door.wrote) {
      expect(await door.wrote(), 'a held door wrote before it was refused').toBe(before);
    }
  });
});

describe('a hold with no sentence', () => {
  beforeAll(() => openHold(null));
  afterAll(() => liftHold());

  it('still refuses, with the door’s own default sentence, never an empty one', async () => {
    const res = await press(DOORS[0]!);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('platform_held');
    expect(res.body.message).toMatch(/paused copying/);
    expect(res.body.message).toMatch(/Nothing was started/);
    // The default is ours, so it is said in both languages; what an operator
    // typed is said as they typed it, and has no second one (above).
    expect(res.body.messageNl).toMatch(/het kopiëren gepauzeerd.*Er is niets gestart/);
    expect(res.body).not.toHaveProperty('reason');
    expect(enqueued).toEqual([]);
  });
});

describe('a hold that could not be read', () => {
  it.each(['platform', 'organisation'] as const)(
    'the %s’s is not taken for no hold: the door fails, and nothing is enqueued (hard rule 9)',
    async (which) => {
      failNextRead.on = which;
      const res = await press(DOORS[0]!);
      expect(res.status).toBe(500);
      expect(enqueued).toEqual([]);
    },
  );
});

describe('while an operator holds this organisation alone, every door answers 409 and enqueues nothing (0143 T2d)', () => {
  beforeAll(() => openOwnHold(OWN_SENTENCE));
  afterAll(() => liftOwnHold());

  it.each(DOORS.map((d) => [d.name, d] as const))('%s', async (_name, door) => {
    const before = door.wrote ? await door.wrote() : 0;

    const res = await press(door);

    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body).toEqual({ error: 'organisation_held', message: OWN_SENTENCE, since: expect.any(String) });
    expect(enqueued, 'a held door enqueued a task').toEqual([]);
    if (door.wrote) {
      expect(await door.wrote(), 'a held door wrote before it was refused').toBe(before);
    }
    // And the spec describes this answer too, at every one of the doors.
    const { raw, schema } = responseSchema(door, '409');
    expect(JSON.stringify(raw)).toContain('PlatformHeld');
    expect(satisfies(schema, res.body), `${door.spec}: ${JSON.stringify(res.body)}`).toBe(true);
  });
});

describe('which hold a door says, and to whom (0143 T2d)', () => {
  afterEach(async () => {
    await liftOwnHold();
    await liftHold();
  });

  it('with no sentence typed, the door’s own, in both languages, and not the platform’s', async () => {
    await openOwnHold(null);
    const res = await press(DOORS[0]!);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('organisation_held');
    expect(res.body.message).toMatch(/paused copying for your organisation.*Nothing was started/);
    expect(res.body.messageNl).toMatch(/het kopiëren voor uw organisatie gepauzeerd.*Er is niets gestart/);
    expect(res.body.message, 'nothing is updated while one organisation is held').not.toMatch(/update/);
  });

  it('with both open, the organisation’s own: it outlasts a deploy', async () => {
    await openHold(SENTENCE);
    await openOwnHold(OWN_SENTENCE);
    expect((await press(DOORS[0]!)).body).toMatchObject({ error: 'organisation_held', message: OWN_SENTENCE });
    await liftOwnHold();
    expect((await press(DOORS[0]!)).body).toMatchObject({ error: 'platform_held', message: SENTENCE });
  });

  it('closed as well, the close, at every door: lifting the hold would start nothing', async () => {
    const { enqueueIfFree } = await import('./enqueue-unless-held.ts');
    await openOwnHold(OWN_SENTENCE);
    await sql(`UPDATE tenant SET status = 'closed' WHERE id = $1`, [TENANT]);
    try {
      for (const door of DOORS) {
        expect((await press(door)).body, door.name).toMatchObject({ error: 'account_closed' });
      }
      expect(enqueued).toEqual([]);
      expect(await enqueueIfFree(TENANT, driver)).toEqual({ stopped: 'closed' });
    } finally {
      await sql(`UPDATE tenant SET status = 'active' WHERE id = $1`, [TENANT]);
    }
  });

  it('another organisation’s hold stops nothing here', async () => {
    await openOwnHold('Not yours', NEIGHBOUR);
    const res = await press(DOORS[0]!);
    expect(res.status, JSON.stringify(res.body)).toBe(202);
    expect(enqueued).toEqual(['run-delta-sync']);
  });

  it('a start with nobody to answer is held by either, and says so', async () => {
    const { enqueueIfFree } = await import('./enqueue-unless-held.ts');
    expect(await enqueueIfFree(TENANT, driver)).toHaveProperty('enqueue');
    await openOwnHold(OWN_SENTENCE);
    expect(await enqueueIfFree(TENANT, driver)).toEqual({ stopped: 'held' });
    await liftOwnHold();
    await openHold(SENTENCE);
    expect(await enqueueIfFree(TENANT, driver)).toEqual({ stopped: 'held' });
  });
});

// ─── 3. The spec ─────────────────────────────────────────────────────────────

const { satisfies, responseSchema } = specChecker(join(SRC, '..', 'docs', 'openapi.yaml'));

/** The body schema a door's 409 documents, through a shared response when it names one. */
const refusalSchema = (door: Door) => responseSchema(door, '409');

describe('the checker the spec cases use', () => {
  // Its own proof, so a checker that answers "valid" to everything cannot
  // pass the cases below.
  const held = { error: 'platform_held', message: SENTENCE, since: '2026-09-27T09:00:00Z' };
  it('keeps oneOf to exactly one branch, which the first spec at /start and /sync broke', () => {
    const both = { oneOf: [{ $ref: '#/components/schemas/Error' }, { $ref: '#/components/schemas/PlatformHeld' }] };
    expect(satisfies(both, held)).toBe(false);
    expect(satisfies({ anyOf: both.oneOf }, held)).toBe(true);
  });
  it('refuses a body PlatformHeld does not describe', () => {
    const platformHeld = { $ref: '#/components/schemas/PlatformHeld' };
    expect(satisfies(platformHeld, held)).toBe(true);
    expect(satisfies(platformHeld, { ...held, error: 'Conflict' })).toBe(false);
    const withoutSince: Record<string, unknown> = { ...held };
    delete withoutSince.since;
    expect(satisfies(platformHeld, withoutSince)).toBe(false);
  });
});

describe('the spec describes the answer every held door gives', () => {
  beforeAll(() => openHold(SENTENCE));
  afterAll(() => liftHold());

  it.each(DOORS.map((d) => [d.name, d] as const))('%s', async (_name, door) => {
    const { raw, schema } = refusalSchema(door);
    expect(JSON.stringify(raw)).toContain('PlatformHeld');

    const res = await press(door);
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(
      satisfies(schema, res.body),
      `${door.spec}: the held body ${JSON.stringify(res.body)} is not valid against the 409 the spec documents, ` +
        `${JSON.stringify(schema)}. A oneOf whose branches overlap refuses a body both describe; use anyOf, ` +
        'or a branch that pins `error`.',
    ).toBe(true);
  });
});

// ─── 4. The joins ────────────────────────────────────────────────────────────

describe('while a hold is open, a press the route joins to work under way is answered as before', () => {
  beforeAll(async () => {
    await openHold(SENTENCE);
    await sql(`INSERT INTO verification_run (tenant_id, mapping_id, state) VALUES ($1, $2, 'running')`, [TENANT, ACTIVE]);
    await sql(
      `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, action, state)
       VALUES ($1, $2, $3, 'deletion', 'queued'), ($1, $2, $3, 'relocation', 'queued')`,
      [TENANT, ACTIVE, HASH],
    );
    await sql(
      `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, started_at)
       VALUES ($1, $2, 'confirm', 'manual', 'running', now())`,
      [TENANT, ACTIVE],
    );
  });
  afterAll(async () => {
    await sql('DELETE FROM verification_run WHERE tenant_id = $1', [TENANT]);
    await sql('DELETE FROM apply_receipt WHERE tenant_id = $1', [TENANT]);
    await sql(`DELETE FROM run WHERE tenant_id = $1 AND kind = 'confirm'`, [TENANT]);
    await liftHold();
  });

  /** A door by its entry in the spec. */
  const door = (spec: string): Door => {
    const found = DOORS.find((d) => d.spec === `${M}${spec}`);
    if (!found) throw new Error(`no door at ${spec}`);
    return found;
  };

  it.each([
    ['Start on a migration already active', { ...door('/start'), path: `/api/migrations/${ACTIVE}/start` }, { activated: false }],
    ['a verification already running', door('/verify/start'), { started: false }],
    ['a deletion whose receipt is still queued', door('/deletions/{hash}/apply'), { queued: false }],
    ['a relocation whose receipt is still queued', door('/moves/{hash}/apply'), { queued: false }],
    ['a confirmation already running', door('/confirm'), { [ACTIVE]: { started: false } }],
  ] as const)('%s', async (_name, joiner, joined) => {
    const res = await press(joiner);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject(joined);
    expect(enqueued).toEqual([]);
  });

  it('a discovery count is refused, because its join is decided inside the enqueue', async () => {
    const res = await press(door('/discover'));
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(SENTENCE);
    expect(enqueued).toEqual([]);
  });
});

describe('with no hold open, the same presses each enqueue once', () => {
  // Each press from the same starting state, whatever the phases above left:
  // a receipt or a running verification would be JOINED rather than enqueued
  // again, and an active migration's Start enqueues nothing.
  beforeEach(async () => {
    await sql('DELETE FROM apply_receipt WHERE tenant_id = $1', [TENANT]);
    await sql('DELETE FROM verification_run WHERE tenant_id = $1', [TENANT]);
    await sql(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [DRAFT]);
  });

  it.each(DOORS.map((d) => [d.name, d] as const))('%s', async (_name, door) => {
    const res = await press(door);
    expect(res.status, JSON.stringify(res.body)).toBe(door.accepted);
    expect(enqueued).toEqual([door.task]);
  });
});
