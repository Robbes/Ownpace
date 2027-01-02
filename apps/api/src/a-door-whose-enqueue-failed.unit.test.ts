// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DOOR WHOSE ENQUEUE FAILED SAYS NOTHING OF THE ERROR (workplan 0006 §Y; an
 * outside, read-only check, 2026-12-01).
 *
 * Eight doors start work on a person's press (`__tests__/doors-that-start-work.ts`).
 * Three let a failed enqueue reach `serverFault`, which never answered with
 * the error. The other five caught it themselves, so that no row is left
 * waiting on a job nobody queued: a verification, a deletion and a relocation
 * followed through, a confirmation pass, and Start's first pass. Each of the
 * five put the error's own message in its answer (a 502's `message`, Start's
 * `firstRun.reason`), and the three that open a row before they enqueue
 * stored it there too (`verification_run.error`, `apply_receipt.reason`),
 * which the Check page, the receipt and the report route read back. What the
 * job queue's driver says names what it could not reach or read: a host, a
 * port, a role, a table.
 *
 * Every door is pressed here with an enqueue that throws such words. What it
 * answers, and what it stores, holds none of them: it holds a sentence with a
 * reference, and the log line holds the reference with the error. A queue
 * that could not be reached keeps its own sentence, `QUEUE_UNREACHABLE`,
 * which was written for the person and names no address.
 */

// The IMAP source's password is sealed with a key of the test's own (workplan 0174).
process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { SecretStore } from '@openmig/core/secret-store';
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { inspect } from 'node:util';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { log } from '@openmig/shared';
import { M, enqueueDoors, seedTheOldCopiesDoor, seedTheScanDoor, type Door } from './__tests__/doors-that-start-work.ts';
import { QUEUE_UNREACHABLE } from './enqueue-unless-held.ts';

const TENANT = 'a27e0000-e29b-41d4-a716-446655440001';
const CONN = 'a27e0000-e29b-41d4-a716-446655440011';
const BOX = 'a27e0000-e29b-41d4-a716-446655440021';
const ACTIVE = 'a27e0000-e29b-41d4-a716-446655440031';
/** A draft for each describe that presses Start: a Start activates it, failed enqueue or not. */
const DRAFT_EVERY_DOOR = 'a27e0000-e29b-41d4-a716-446655440032';
const DRAFT_START = 'a27e0000-e29b-41d4-a716-446655440033';
const DRAFT_UNREACHABLE = 'a27e0000-e29b-41d4-a716-446655440034';
const HASH = 'e'.repeat(64);

/**
 * What a job queue's driver says when it fails, made up: a table, a role and
 * an address of the queue's database. None of it is the person's to read.
 */
const QUEUE_SAID = 'relation "pgboss.job" does not exist (role jobs_writer at jobs-db.internal.invalid:6432)';
// The port as a whole number: a reference is random hex, which can hold `6432`.
const QUEUE_WORDS = /pgboss|jobs_writer|jobs-db\.internal\.invalid|\b6432\b/;

/** A connection the queue's database refused, as node-postgres throws it, at a documentation address. */
function refused(): Error {
  return Object.assign(new Error('connect ECONNREFUSED 203.0.113.7:6432'), { code: 'ECONNREFUSED' });
}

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

// The job queue, stood in for by one whose every enqueue throws what `thrown` holds.
const { thrown } = vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return { thrown: { error: new Error('set by each test') as unknown } };
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('./__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), () => {
    throw thrown.error;
  }),
);

// The ledger's apply gates are not this file's subject; every one of them
// answers "permitted", so the two apply doors reach their receipt and their
// enqueue (`apply-routes.integration.test.ts` holds the gates themselves).
vi.mock('@openmig/core', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const permitted = async (deps: { domain: string }) => ({ ok: true, domain: deps.domain });
  return { ...actual, evaluateApplyDeletion: permitted, evaluateApplyRelocation: permitted };
});

const { default: migrationRoutes } = await import('./routes/migrations/index.ts');
const { default: correspondentRoutes } = await import('./routes/correspondents.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);
app.use('/api/correspondents', correspondentRoutes);

async function rows(sqlText: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sqlText, params)).rows as Record<string, unknown>[];
  } finally {
    await conn.release();
  }
}

async function count(sqlText: string, params: unknown[]): Promise<number> {
  return Number((await rows(sqlText, params))[0]!.n);
}

/** The eight doors, over this file's rows, Start on the draft named. */
const doors = (draft: string): readonly Door[] =>
  enqueueDoors({ active: ACTIVE, draft, hash: HASH, tenant: TENANT, count, run: async (text, params) => void (await rows(text, params)) });

/** A door by its entry in the spec. */
const door = (spec: string, draft = DRAFT_START): Door => {
  const found = doors(draft).find((d) => d.spec === `${M}${spec}`);
  if (!found) throw new Error(`no door at ${spec}`);
  return found;
};

const press = (d: Door) => request(app).post(d.path).send(d.body ?? {});

/** What each door answers when its enqueue failed: `serverFault`'s 500, or the door's own answer. */
const FAILED_STATUS: Readonly<Record<string, number>> = {
  [`${M}/sync`]: 500,
  [`${M}/cutover`]: 500,
  [`${M}/discover`]: 500,
  [`${M}/start`]: 200,
  [`${M}/verify/start`]: 502,
  [`${M}/deletions/{hash}/apply`]: 502,
  [`${M}/moves/{hash}/apply`]: 502,
  [`${M}/confirm`]: 502,
  // All old copies of files that moved (workplan 0058 T31): what was ordered is withdrawn first.
  [`${M}/moves/old-copies`]: 500,
  // Starting over (workplan 0190 T6): what was ordered is withdrawn, and the migration runs as it did.
  [`${M}/start-over`]: 500,
  // The scan for the list of who writes (workplan 0188 T5): the row is ended as a fault of ours first.
  '/api/correspondents/{mappingId}/scan': 500,
  // And the same scan for a list made from an account (0188 §12): the same row, ended the same way.
  '/api/correspondents/accounts/{accountId}/scan': 500,
};

/** The five doors that catch a failed enqueue themselves, and where each says it. */
const OWN_ANSWER: ReadonlyArray<readonly [string, (body: Record<string, unknown>) => unknown]> = [
  ['/start', (b) => (b.firstRun as { reason?: unknown } | undefined)?.reason],
  ['/verify/start', (b) => b.message],
  ['/deletions/{hash}/apply', (b) => b.message],
  ['/moves/{hash}/apply', (b) => b.message],
  ['/confirm', (b) => b.message],
];

/** A sentence's reference, the one a person quotes to us. */
const referenceIn = (text: string): string | undefined => /\bReference ([0-9a-f]{8})\b/.exec(text)?.[1];

let logged: string[] = [];

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  // These doors are the managed API's: activation and the hold read write and
  // read the managed chain's tables.
  await runManagedMigrations({ driver, logger: () => {} });
  await rows('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'queue']);
  await rows(
    // With its password, as the create door stores one: since workplan 0174 a
    // password source with none waits for a grant, and Start says so first.
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
     VALUES ($1,$2,'source','imap','i','{}'::jsonb,'connected',$3)`,
    [CONN, TENANT, JSON.stringify(SecretStore.encryptCredentials({ password: 'p' }).encrypted)],
  );
  await rows(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','queue@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  await rows(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status)
     VALUES ($1,$5,$6,'active'), ($2,$5,$6,'paused'), ($3,$5,$6,'paused'), ($4,$5,$6,'paused')`,
    [ACTIVE, DRAFT_EVERY_DOOR, DRAFT_START, DRAFT_UNREACHABLE, TENANT, BOX],
  );
  // The ninth and tenth doors' rows (workplan 0188 T5 and §12): the scan for the list of who writes.
  await seedTheScanDoor(async (text, params) => void (await rows(text, params)), { tenant: TENANT, active: ACTIVE });
  await seedTheOldCopiesDoor(async (text, params) => void (await rows(text, params)), { tenant: TENANT, active: ACTIVE });
  // PGlite and both migration chains; see awaiting-grant.unit.test.ts for why
  // this is not vitest's default 10s.
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  // Each press from the same starting state: a queued receipt or a running
  // verification would be joined rather than enqueued again, and Start on an
  // active migration enqueues nothing (a failed enqueue leaves it active).
  await rows('DELETE FROM apply_receipt WHERE tenant_id = $1', [TENANT]);
  await rows('DELETE FROM verification_run WHERE tenant_id = $1', [TENANT]);
  await rows(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = ANY($1::uuid[])`, [
    [DRAFT_EVERY_DOOR, DRAFT_START, DRAFT_UNREACHABLE],
  ]);
  logged = [];
  vi.spyOn(log, 'error').mockImplementation((...args: unknown[]) => {
    logged.push(args.map((a) => (typeof a === 'string' ? a : inspect(a))).join(' '));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('an enqueue that failed with the queue’s own words: every door answers without them', () => {
  it.each(doors(DRAFT_EVERY_DOOR).map((d) => [d.name, d] as const))('%s', async (_name, d) => {
    thrown.error = new Error(QUEUE_SAID);

    const res = await press(d);

    expect(res.status, JSON.stringify(res.body)).toBe(FAILED_STATUS[d.spec]);
    const said = JSON.stringify(res.body);
    expect(said, 'the queue’s own words reached the person who pressed').not.toMatch(QUEUE_WORDS);
    // A sentence the person can quote, and the log line that holds what happened under it.
    const reference = referenceIn(said);
    expect(reference, `nothing to quote to us in ${said}`).toBeDefined();
    const line = logged.find((l) => l.includes(`[ref ${reference}]`));
    expect(line, 'no log line carries the reference the person was given').toBeDefined();
    expect(line, 'the log line lost what the queue said').toMatch(QUEUE_WORDS);
  });
});

describe('what the five doors store is the sentence they answered, never the error', () => {
  beforeEach(() => {
    thrown.error = new Error(QUEUE_SAID);
  });

  it('a scan that could not be queued: its row and the report say what the press answered', async () => {
    const res = await press(door('/verify/start'));

    expect(res.status).toBe(502);
    // In the one shape (0182 T3): a code a program matches, the sentence as `message`.
    expect(res.body.error).toBe('scan_not_started');
    const sentence = res.body.message as string;
    expect(referenceIn(sentence)).toBeDefined();
    expect(sentence).not.toMatch(QUEUE_WORDS);
    // Never left `running` behind a job nobody queued, and failed with the same words.
    expect(await rows('SELECT state, error FROM verification_run WHERE mapping_id = $1', [ACTIVE])).toEqual([
      { state: 'failed', error: sentence },
    ]);
    const report = await request(app).get(`/api/migrations/${ACTIVE}/verify/report`);
    expect(report.status).toBe(200);
    expect(report.body).toMatchObject({ state: 'failed', error: sentence });
  });

  it.each([
    ['a deletion', '/deletions/{hash}/apply', 'deletions', 'deletion'],
    ['a relocation', '/moves/{hash}/apply', 'moves', 'relocation'],
  ] as const)('%s that could not be queued: its receipt says what the press answered', async (_n, spec, path, action) => {
    const res = await press(door(spec));

    expect(res.status).toBe(502);
    expect(res.body.error).toBe('removal_not_queued');
    const sentence = res.body.message as string;
    expect(referenceIn(sentence)).toBeDefined();
    expect(sentence).not.toMatch(QUEUE_WORDS);
    expect(
      await rows('SELECT state, reason FROM apply_receipt WHERE mapping_id = $1 AND action = $2', [ACTIVE, action]),
    ).toEqual([{ state: 'failed', reason: sentence }]);
    const receipt = await request(app).get(`/api/migrations/${ACTIVE}/${path}/${HASH}/receipt`);
    expect(receipt.status).toBe(200);
    expect(receipt.body).toMatchObject({ state: 'failed', error: sentence });
  });

  it('a first pass that could not be queued: Start still activates, and says so in the sentence', async () => {
    const res = await press(door('/start', DRAFT_START));

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({ id: DRAFT_START, status: 'active', activated: true });
    expect(res.body.firstRun.queued).toBe(false);
    expect(referenceIn(res.body.firstRun.reason)).toBeDefined();
    expect(res.body.firstRun.reason).not.toMatch(QUEUE_WORDS);
  });

  it('the same sentence a fault on our side is said in everywhere else', async () => {
    const res = await press(door('/confirm'));

    expect(res.status).toBe(502);
    expect(res.body.error).toBe('confirmation_not_started');
    expect(res.body.message).toMatch(
      /^Something went wrong [a-z ]+ — this is a fault on our side, not something your input caused\. Reference [0-9a-f]{8}: mention it when you contact us\.$/,
    );
  });
});

describe('a queue that could not be reached: the five say its own sentence, and no address', () => {
  beforeEach(() => {
    thrown.error = refused();
  });

  it.each(OWN_ANSWER.map(([spec, where]) => [spec, where] as const))('%s', async (spec, where) => {
    const res = await press(door(spec, DRAFT_UNREACHABLE));

    expect(res.status, JSON.stringify(res.body)).toBe(FAILED_STATUS[`${M}${spec}`]);
    expect(where(res.body as Record<string, unknown>)).toBe(QUEUE_UNREACHABLE);
    expect(JSON.stringify(res.body)).not.toMatch(/ECONNREFUSED|203\.0\.113\.7|\b6432\b/);
  });
});
