// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO THE TESTERS ARE, AND WHAT THE SERVICE COUNTS, ON A REAL POSTGRES
 * (`operator.sh testers`, the owner, 2026-11-29; `operator.sh numbers` and the
 * numbers on the support page, workplans 0183 and 0184).
 *
 * All three answer across every organisation, so each is right only on a
 * connection that sees them all, and wrong without a word on any other. The
 * unit tests call what is under them, on the in-process database. Here the two
 * commands run as the wrapper runs them, `operator.ts` as a process with the
 * owner's address, and the page's door is asked of the API as `app_user`, on a
 * database of this file's own that holds one small service:
 *
 * - every tester's address once, and who is left out;
 * - the counts, which the command and the page must give alike;
 * - the website's days, written with the statement `site-visits.sh` writes
 *   them with, and read by an operator and by nobody else;
 * - neither command writes, and both are refused to `app_user`, which would see
 *   nobody and say so.
 *
 * UUID family: `0184a500-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format, promisify } from 'node:util';
import jwt from 'jsonwebtoken';
import { Pool, type QueryResult } from 'pg';
import supertest from 'supertest';
import { runMigrations, type PgDatabase } from '@openmig/ledger';
import { drizzle } from 'drizzle-orm/node-postgres';
import { endSignIn, runManagedMigrations, signInWasEnded } from '@openmig/managed';
import { asAppUser } from '../../../../packages/testing/src/managed-job.ts';
import { seedMigration } from '../../../../packages/testing/src/seeded-migration.ts';
import type { StateCount, SupportNumbers } from '../routes/support.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const P = '0184a500-e29b-41d4-a716-4466554400';
/** The organisation `seedMigration` makes, with one migration in it. */
const HOME = `${P}01`;
const MIGRATION = `${P}02`;
const OFFICE = `${P}11`;
const CLOSED = `${P}12`;
const OWN = `${P}13`;
const OPERATOR = 'operator-subject-0184a5';
const ANNA = 'anna-subject-0184a5';

const JWT_SECRET = 'test-secret-for-integration-tests';
const DB = `operator_counts_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const DB_URL = Object.assign(new URL(ADMIN_URL), { pathname: `/${DB}` }).toString();

/**
 * The API's connections, as `app_user`: this file's own pool, because the
 * database is dropped at the end and the API ends no pool it made.
 */
let app: Pool;
vi.mock('../middleware/auth.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../middleware/auth.ts')>()),
  getDbPool: () => app,
}));

/** Everything of this file happened so long before it was loaded. */
const LOADED = Date.now();
const daysAgo = (days: number): Date => new Date(LOADED - days * 86_400_000);
const dayOf = (date: Date): string => date.toISOString().slice(0, 10);

const execute = promisify(execFile);
const COMMAND = fileURLToPath(new URL('./operator.ts', import.meta.url));

/** One command, as the wrapper runs it: how it ended, and what it printed. */
async function operator(databaseUrl: string, ...args: string[]): Promise<{ code: unknown; said: string }> {
  try {
    const { stdout } = await execute(process.execPath, [COMMAND, ...args], {
      env: { PATH: process.env.PATH, DATABASE_URL: databaseUrl },
      timeout: 30_000,
    });
    return { code: 0, said: stdout };
  } catch (err) {
    const { code, stdout, stderr } = err as { code: unknown; stdout: string; stderr: string };
    return { code, said: `${stdout}${stderr}` };
  }
}

let owner: Pool;
let request: ReturnType<typeof supertest>;

const onTheServer = async (statement: string): Promise<void> => {
  const admin = new Pool({ connectionString: ADMIN_URL });
  try {
    await admin.query(statement);
  } finally {
    await admin.end();
  }
};

/** The numbers, asked of the API by somebody signed in. */
const numbersFor = (sub: string) =>
  request
    .get('/api/support/numbers')
    .set('Authorization', `Bearer ${jwt.sign({ sub, email: `${sub}@example.test`, email_verified: true }, JWT_SECRET)}`);

/** Run `fn` while reading this table, or this view, writes a row. */
async function whileReadingWrites<T>(name: string, fn: () => PromiseLike<T>): Promise<T> {
  await owner.query(`
    CREATE TABLE a_row_written (at timestamptz);
    CREATE FUNCTION writes_a_row() RETURNS boolean LANGUAGE sql SECURITY DEFINER
      AS 'INSERT INTO a_row_written VALUES (now()) RETURNING true';
    ALTER TABLE ${name} RENAME TO ${name}_kept;
    CREATE VIEW ${name} AS SELECT * FROM ${name}_kept WHERE writes_a_row();
    GRANT SELECT ON ${name} TO app_user`);
  try {
    return await fn();
  } finally {
    await owner.query(`
      DROP VIEW ${name};
      ALTER TABLE ${name}_kept RENAME TO ${name};
      DROP FUNCTION writes_a_row();
      DROP TABLE a_row_written`);
  }
}

/** Who is in an organisation, and since when. */
async function member(tenant: string, sub: string, email: string, status: string, origin: string, days: number): Promise<void> {
  await owner.query(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, origin, invited_at, joined_at, created_at)
     VALUES ($1, $2, $3, 'owner', $4, $5, $6, CASE WHEN $4 = 'active' THEN $6::timestamptz END, $6)`,
    [tenant, sub, email, status, origin, daysAgo(days)],
  );
}

beforeAll(async () => {
  await onTheServer(`CREATE DATABASE ${DB}`);
  await runMigrations({ connectionString: DB_URL, logger: () => {} });
  await runManagedMigrations({ connectionString: DB_URL, logger: () => {} });
  owner = new Pool({ connectionString: DB_URL });
  app = new Pool({ connectionString: asAppUser(DB_URL) });

  await seedMigration(owner, P, { source: { kind: 'imap' }, target: { kind: 'jmap' } });
  await owner.query(`UPDATE tenant SET name = 'Famke at home', created_at = $2 WHERE id = $1`, [HOME, daysAgo(3)]);
  await owner.query(
    `INSERT INTO tenant (id, name, status, created_at)
     VALUES ($1, 'Two at the office', 'active', $4), ($2, 'Gone', 'closed', $5), ($3, 'The operator’s own', 'active', $6)`,
    [OFFICE, CLOSED, OWN, daysAgo(10), daysAgo(40), daysAgo(2)],
  );
  await owner.query(`INSERT INTO platform_operator (user_id, email) VALUES ($1, 'operator@example.test')`, [OPERATOR]);

  await member(HOME, ANNA, 'Anna@Example.test ', 'active', 'requested', 3);
  await member(HOME, 'pending:bram', 'bram@example.test', 'invited', 'invited', 1);
  await member(HOME, 'cees', 'cees@example.test', 'removed', 'invited', 2);
  await member(HOME, 'pending:dina', 'dina@example.test', 'declined', 'invited', 2);
  await member(HOME, 'evert', 'evert@example.test', 'suspended', 'invited', 2);
  // The operator twice: with a tester, by another sign-in and known by the
  // address alone, and in an organisation of their own, by another address and
  // known by the sign-in alone.
  await member(HOME, 'operator-elsewhere', ' OPERATOR@example.test', 'active', 'invited', 3);
  await member(OWN, OPERATOR, 'operator-trying@example.test', 'active', 'requested', 2);
  await member(OFFICE, 'pending:fenna', 'fenna@example.test', 'invited', 'requested', 10);
  await member(OFFICE, ANNA, 'anna@example.test', 'active', 'invited', 9);
  await member(CLOSED, 'gerrit', 'gerrit@example.test', 'active', 'requested', 40);

  for (const [who, state, days] of [
    ['hanna', 'open', 1],
    ['anna', 'granted', 5],
    ['ivo', 'declined', 20],
    ['joke', 'declined', 45],
  ] as const) {
    await owner.query(
      `INSERT INTO access_request (email, name, state, tenant_id, decided_by, decided_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [`${who}@example.test`, who, state, state === 'granted' ? HOME : null, ...(state === 'open' ? [null, null] : [OPERATOR, daysAgo(days)]), daysAgo(days)],
    );
  }
  for (const [status, days] of [['succeeded', 2], ['succeeded', 35], ['failed', 8], ['queued', 0.5]] as const) {
    await owner.query(`INSERT INTO run (tenant_id, mapping_id, kind, status, created_at) VALUES ($1, $2, 'incremental', $3, $4)`, [
      HOME,
      MIGRATION,
      status,
      daysAgo(days),
    ]);
  }
  for (const [state, days] of [['done', 4], ['failed', 12], ['running', 0.1]] as const) {
    await owner.query(
      `INSERT INTO verification_run (tenant_id, mapping_id, state, started_at, finished_at)
       VALUES ($1, $2, $3, $4, CASE WHEN $3 <> 'running' THEN $4::timestamptz END)`,
      [HOME, MIGRATION, state, daysAgo(days)],
    );
  }

  vi.stubEnv('JWT_SECRET', JWT_SECRET);
  // The gate asks the list of ended sign-ins for every token it verifies
  // (workplan 0158, 2026-12-25), on a pool of its own that it makes from the
  // environment. This file's database is its own and named in no environment,
  // so the list is asked in it, by the product's own functions, on this file's
  // pool: the mock above reaches the routes' pool and not the gate's.
  const listIn = (): PgDatabase => drizzle(app) as unknown as PgDatabase;
  (await import('../middleware/auth.ts')).__setEndedSignInsForTests({
    wasEnded: (token) => signInWasEnded(listIn(), token),
    end: (token, tokenEndsAt) => endSignIn(listIn(), token, tokenEndsAt),
  });
  request = supertest((await import('../index.ts')).default);
}, 120_000);

afterAll(async () => {
  (await import('../middleware/auth.ts')).__setEndedSignInsForTests(null);
  vi.unstubAllEnvs();
  await Promise.all([owner?.end(), app?.end()]);
  await onTheServer(`DROP DATABASE IF EXISTS ${DB}`);
});

describe('operator.sh testers', () => {
  /** The owner's connection, on which PostgreSQL refuses every write. */
  const readOnly = (): string => {
    const url = new URL(DB_URL);
    url.searchParams.set('options', '-c default_transaction_read_only=on');
    return url.toString();
  };

  it('gives each tester’s address once, says who it left out, and writes nothing', async () => {
    const [line, list] = await Promise.all([operator(readOnly(), 'testers'), operator(readOnly(), 'testers', '--list')]);
    const counted = [
      'The testers: 2 addresses, in 2 organisations.',
      '  1 signed in, 1 let in who has not signed in yet.',
      "Left out: 2 operators' addresses (you send the mail); 1 person a tester invited who has not joined yet.",
      '',
    ];
    const bcc = ['Paste this line into Bcc, never into To or Cc:', '', 'Anna@Example.test, fenna@example.test', ''];
    expect(line.said.split('\n')).toEqual([...counted, ...bcc]);
    expect(list.said.split('\n')).toEqual([
      ...counted,
      `  Anna@Example.test  Famke at home  owner  signed in ${dayOf(daysAgo(3))}`,
      `  anna@example.test  Two at the office  owner  signed in ${dayOf(daysAgo(9))}`,
      `  fenna@example.test  Two at the office  owner  let in ${dayOf(daysAgo(10))}, not signed in yet`,
      '',
      ...bcc,
    ]);
    expect([line.code, list.code]).toEqual([0, 0]);
  }, 60_000);
});

describe('the numbers, by the command and on the support page', () => {
  /** What the small service comes to: each state in all, in the last 30 days and in the last 7. */
  const COUNTS = {
    accessRequests: { declined: [2, 1, 0], granted: [1, 1, 1], open: [1, 1, 1] },
    organisations: { active: [3, 3, 2], closed: [1, 0, 0] },
    members: { active: [5, 4, 3], declined: [1, 1, 1], invited: [2, 2, 1], removed: [1, 1, 1], suspended: [1, 1, 1] },
    runs: { failed: [1, 1, 0], queued: [1, 1, 1], succeeded: [2, 1, 1] },
    checks: { done: [1, 1, 1], failed: [1, 1, 0], running: [1, 1, 1] },
  };
  /** Famke at home, where the operator is by address, and the operator's own. */
  const WITH_AN_OPERATOR = 2;

  const HEADINGS: Readonly<Record<string, keyof typeof COUNTS>> = {
    'Access requests, by when they were sent': 'accessRequests',
    'Organisations, by when they were made': 'organisations',
    'Members, by when they joined (or were let in or invited)': 'members',
    'Migration runs, by when they were queued': 'runs',
    'Checks of a migration, by when they started': 'checks',
  };

  it('are the same small service’s, state by state, and name nobody', async () => {
    const [command, page] = await Promise.all([operator(DB_URL, 'numbers'), numbersFor(OPERATOR)]);

    expect(command.code, command.said).toBe(0);
    const printed: Record<string, Record<string, number[]>> = {};
    let under = '';
    for (const line of command.said.split('\n')) {
      if (HEADINGS[line] !== undefined) {
        under = HEADINGS[line];
        printed[under] = {};
      }
      const counted = /^ {2}(\w+) +(\d+) +(\d+) +(\d+)$/.exec(line);
      if (counted && counted[1] !== 'together') printed[under]![counted[1]!] = counted.slice(2).map(Number);
    }
    expect(printed).toEqual(COUNTS);
    expect(command.said).toContain(`  of these, ${WITH_AN_OPERATOR} with an operator in them`);
    expect(command.said).toContain(`  of the active and let-in ones, ${WITH_AN_OPERATOR} an operator's own`);
    expect(command.said).not.toMatch(/@|Famke|office|0184a5/);

    expect(page.status, JSON.stringify(page.body)).toBe(200);
    const { app: served } = page.body as SupportNumbers;
    const states = (counts: readonly StateCount[]) => Object.fromEntries(counts.map((c) => [c.state, [c.all, c.last30, c.last7]]));
    expect({
      accessRequests: states(served.accessRequests),
      organisations: states(served.organisations),
      members: states(served.members),
      runs: states(served.runs),
      checks: states(served.checks),
    }).toEqual(COUNTS);
    expect([served.organisationsWithAnOperator, served.operatorMemberships]).toEqual([WITH_AN_OPERATOR, WITH_AN_OPERATOR]);
    expect(JSON.stringify(page.body)).not.toMatch(/@|Famke|office|0184a5/);
  }, 60_000);

  it('are each read in a transaction that PostgreSQL lets write nothing', async () => {
    const REFUSED = 'cannot execute INSERT in a read-only transaction';
    const command = await whileReadingWrites('verification_run', () => operator(DB_URL, 'numbers'));
    expect(command.said).toContain(REFUSED);
    expect(command.code).toBe(1);

    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const page = await whileReadingWrites('support_numbers', () => numbersFor(OPERATOR));
      expect([page.status, page.body.error]).toEqual([500, 'support_numbers_failed']);
      expect(logged.mock.calls.map((line) => format(...line)).join('\n')).toContain(REFUSED);
    } finally {
      logged.mockRestore();
    }
  }, 60_000);
});

describe('what app_user, whom row security keeps from seeing anybody, is told', () => {
  it('by each command: that it is the wrong connection, and no answer', async () => {
    const [testers, numbers] = await Promise.all([operator(asAppUser(DB_URL), 'testers'), operator(asAppUser(DB_URL), 'numbers')]);
    for (const [told, nothing] of [[testers, 'NOTHING WAS READ.'], [numbers, 'NOTHING WAS COUNTED.']] as const) {
      expect(told.said).toContain('connected as app_user, which row level security applies to');
      expect(told.said).toContain(nothing);
      expect(told.said).not.toMatch(/^(No testers yet|The testers|Organisations)/m);
      expect(told.code).toBe(1);
    }
  }, 60_000);
});

describe('the website’s days', () => {
  const SITE_VISITS = readFileSync(new URL('../../../../deploy/compose/site-visits.sh', import.meta.url), 'utf8');
  const partOf = (name: string): string => SITE_VISITS.split(`${name} <<'SQL' || true\n`)[1]!.split('\nSQL\n')[0]!;

  /** Days written as the script writes them, in one call; how many it says it wrote. */
  async function write(pool: Pool, days: ReadonlyArray<readonly [day: string, visits: number, views: number, notFound: number]>) {
    const values = days.map(([day, ...counts]) => `    ('${day}', ${counts.join(', ')}, now())`).join(',\n');
    const client = await pool.connect();
    try {
      const answers = (await client.query([partOf('DAY_ROWS_HEAD'), values, partOf('DAY_ROWS_TAIL')].join('\n'))) as unknown as QueryResult[];
      return Number(answers.find((a) => a.command === 'SELECT')!.rows[0].count);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  }

  it('are served to an operator, four weeks of them and no count ever lowered, and are not there for anybody else', async () => {
    const now = Date.now();
    const [today, yesterday, first, before] = [0, 1, 27, 28].map((days) => dayOf(new Date(now - days * 86_400_000))) as [
      string,
      string,
      string,
      string,
    ];
    expect(await write(owner, [[before, 7, 7, 7], [first, 3, 4, 0], [yesterday, 5, 9, 1], [today, 1, 1, 0]])).toBe(4);
    // Counted again, over a log that has lost its start.
    expect(await write(owner, [[first, 3, 2, 1], [yesterday, 4, 10, 0], [today, 2, 3, 0]])).toBe(3);

    const { status, body } = await numbersFor(OPERATOR);
    expect(status, JSON.stringify(body)).toBe(200);
    const { site } = body as SupportNumbers;
    expect([site.from, site.to]).toEqual([first, today]);
    expect(site.days).toEqual([
      { day: first, visits: 3, pageViews: 4, notFound: 1, soFar: false },
      { day: yesterday, visits: 5, pageViews: 10, notFound: 1, soFar: false },
      { day: today, visits: 2, pageViews: 3, notFound: 0, soFar: true },
    ]);

    // The owner of an organisation, who is signed in as well as any operator is.
    const refused = await numbersFor(ANNA);
    expect(refused.status).toBe(404);
    expect(refused.body).toMatchObject({ error: 'route_not_found' });
    expect((await request.get('/api/support/numbers')).status).toBe(401);
    // Counts of nobody: no look at anybody is recorded.
    expect((await owner.query('SELECT count(*)::int AS n FROM support_read')).rows).toEqual([{ n: 0 }]);
  });

  it('are behind the view alone: app_user reads neither the table nor, for no operator, the view, and writes no day', async () => {
    const asked = async (statement: string, who: string): Promise<unknown> => {
      const client = await app.connect();
      try {
        await client.query('BEGIN');
        await client.query(`SELECT set_config('app.current_user', $1, true)`, [who]);
        return (await client.query(statement)).rowCount;
      } catch (err) {
        return (err as { code?: unknown }).code;
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
    };
    expect(await asked('SELECT 1 FROM site_visit_day', OPERATOR)).toBe('42501');
    expect(await asked('SELECT 1 FROM support_site_visits', OPERATOR)).toBe(4);
    expect(await asked('SELECT 1 FROM support_site_visits', ANNA)).toBe(0);
    expect(await asked('SELECT 1 FROM support_numbers', ANNA)).toBe(0);
    expect(await asked('UPDATE support_site_visits SET visits = 0', OPERATOR)).toBe('42501');
    await expect(write(app, [[dayOf(daysAgo(2)), 1, 1, 1]])).rejects.toThrow('does not pass row security on site_visit_day');
  });
});
