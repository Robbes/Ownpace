// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE API AS THE SERVICE STARTS IT (workplans 0178 T6, 0130, 0182 T2 and
 * 0006 §AJ).
 *
 * Every other test of the API imports `app`, and `index.ts` starts nothing
 * where `NODE_ENV` is `test`. So no test held what the start puts together:
 * the settings it reads, both migration chains on an empty database, the one
 * request limit under `TRUST_PROXY`, the body parsers where they are mounted,
 * what it does when PostgreSQL ends its connections, and how the process ends.
 *
 * Here `index.ts` runs as a process of its own, as the image runs it
 * (`node apps/api/src/index.ts` with `NODE_ENV=production`), on an empty
 * database on the suite's server: the owner's address for the migrations and
 * `app_user`'s for the requests. Four requests a minute stand for the
 * service's 1200, and `TRUST_PROXY=1` for the one proxy in front, which adds
 * the caller's address behind whatever the caller wrote itself. Callers are
 * addresses from the documentation ranges (RFC 5737), each with a budget of
 * its own, so no case spends another's.
 *
 * A process that does not start fails the test with what it printed.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import { Pool } from 'pg';
import { asAppUser } from '../../../packages/testing/src/managed-job.ts';
import { API_TOO_MANY_REQUESTS } from './api-rate-limit.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const INDEX = fileURLToPath(new URL('./index.ts', import.meta.url));

/** Four, so that a fifth request within the minute is one too many. */
const PER_MINUTE = 4;

/** What the API's own parsers read at most (`API_BODY_LIMIT`), in bytes, and spelled out: 100 kB. */
const LARGEST_BODY = 102_400;

const JWT_SECRET = randomBytes(32).toString('hex');

/** A request that hangs fails by itself, long before the test's own limit. */
const ANSWERS_WITHIN_MS = 10_000;

const DB = `api_as_started_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;

/** The database whose first start is cut short. */
const CUT_SHORT = `${DB}_cut`;

/** One process of the API, what it printed so far, and how it ended. */
interface Api {
  readonly child: ChildProcess;
  readonly url: string;
  printed(): string;
  readonly ended: Promise<{ code: number | null; signal: NodeJS.Signals | null }>;
}

const started: Api[] = [];
let api: Api;

/** A port nothing listens on, as the server gave it and took it back. */
async function freePort(): Promise<number> {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, 'close');
  return port;
}

/** The owner's address of a database on the suite's server. */
function ownersUrl(database: string): string {
  const own = new URL(ADMIN_URL!);
  own.pathname = `/${database}`;
  return own.toString();
}

/** The two addresses the service gives the API: the owner's, and `app_user`'s for the requests. */
const onDatabase = (database: string) => ({
  DATABASE_URL: ownersUrl(database),
  APP_DATABASE_URL: asAppUser(ownersUrl(database)),
});

/** The API with the settings the service gives it, and nothing of this process's own. */
async function start(settings: Readonly<Record<string, string>> = {}): Promise<Api> {
  const port = await freePort();
  const child = spawn(process.execPath, [INDEX], {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      API_PORT: String(port),
      ...onDatabase(DB),
      JWT_SECRET,
      SECRET_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
      API_MAX_REQUESTS_PER_MINUTE: String(PER_MINUTE),
      TRUST_PROXY: '1',
      ...settings,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d: Buffer) => (output += d.toString()));
  child.stderr.on('data', (d: Buffer) => (output += d.toString()));
  const made: Api = {
    child,
    url: `http://127.0.0.1:${port}`,
    printed: () => output,
    // 'close' and not 'exit': only then is everything it printed read.
    ended: once(child, 'close').then(([code, signal]) => ({ code, signal })),
  };
  started.push(made);
  return made;
}

/** How a process ended, within a time: one that goes on running fails with what it printed. */
async function endOf(one: Api, withinMs: number): Promise<{ code: number | null; signal: NodeJS.Signals | null }> {
  let late: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      one.ended,
      new Promise<never>((_resolve, reject) => {
        late = setTimeout(() => reject(new Error(`it still ran after ${withinMs} ms, having printed:\n${one.printed()}`)), withinMs);
      }),
    ]);
  } finally {
    clearTimeout(late);
  }
}

/** One request, from the address the proxy in front passed on (`X-Forwarded-For`). */
function ask(path: string, from: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${api.url}${path}`, {
    ...init,
    headers: { 'x-forwarded-for': from, ...init.headers },
    signal: AbortSignal.timeout(ANSWERS_WITHIN_MS),
  });
}

/** Wait for the API to answer ready; a process that ended first fails with what it printed. */
async function ready(of: Api, withinMs: number): Promise<Response> {
  const deadline = Date.now() + withinMs;
  for (;;) {
    if (of.child.exitCode !== null || of.child.signalCode !== null) {
      await of.ended;
      throw new Error(`the API ended before it answered (${of.child.exitCode ?? of.child.signalCode}):\n${of.printed()}`);
    }
    // Until it listens, its port refuses; any other failure is the test's.
    const answer = await fetch(`${of.url}/api/ready`, { signal: AbortSignal.timeout(ANSWERS_WITHIN_MS) }).catch(
      (err: unknown) => {
        if ((err as { cause?: { code?: unknown } }).cause?.code === 'ECONNREFUSED') return undefined;
        throw err;
      },
    );
    if (answer?.status === 200) return answer;
    if (Date.now() > deadline) throw new Error(`the API did not answer ready within ${withinMs} ms:\n${of.printed()}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/** Run `fn` on the suite's own database, as its owner. */
async function asOwner(fn: (pool: Pool) => Promise<unknown>): Promise<void> {
  const pool = new Pool({ connectionString: ADMIN_URL });
  try {
    await fn(pool);
  } finally {
    await pool.end();
  }
}

let firstAnswer: Response;

beforeAll(async () => {
  await asOwner((owner) => owner.query(`CREATE DATABASE ${DB}`));
  api = await start();
  firstAnswer = await ready(api, 60_000);
}, 90_000);

afterAll(async () => {
  for (const one of started) {
    if (one.child.exitCode === null && one.child.signalCode === null) one.child.kill('SIGKILL');
    await one.ended;
  }
  // The processes that had connections to it have ended, and PostgreSQL waits up
  // to five seconds for a connection to go by itself, so nothing is cut here.
  await asOwner(async (owner) => {
    for (const database of [DB, CUT_SHORT]) await owner.query(`DROP DATABASE IF EXISTS ${database}`);
  });
}, 60_000);

describe('the start', () => {
  it('brings an empty database up by itself, answers ready, and says the limit it keeps', async () => {
    expect(await firstAnswer.json()).toEqual({ status: 'ok', database: 'up', signIn: 'off' });
    expect(api.printed()).toContain(
      `[api] at most ${PER_MINUTE} requests a minute to /api from one address, ` +
        `the caller's address read through TRUST_PROXY=1`,
    );
  });

  it('takes the first sign-in on it: both chains are in place, with the rights app_user works under', async () => {
    const token = jwt.sign({ sub: 'first-to-sign-in', email: 'first@example.test' }, JWT_SECRET);
    const me = await ask('/api/me', '192.0.2.20', { headers: { authorization: `Bearer ${token}` } });
    const body: unknown = await me.json();
    expect(me.status, JSON.stringify(body)).toBe(200);
    expect(body).toMatchObject({ userId: 'first-to-sign-in', tenants: [], invitations: [], operator: false });
    // Taking up an organisation asked for is tried first, and one that fails is
    // only logged: the answer would be the same 200.
    expect(api.printed()).not.toContain('[me] could not');
  });

  it('is refused for a limit that is no positive whole number, with the setting named', async () => {
    const refused = await start({ API_MAX_REQUESTS_PER_MINUTE: '0' });
    expect(await endOf(refused, 20_000), refused.printed()).toEqual({ code: 1, signal: null });
    expect(refused.printed()).toContain('API_MAX_REQUESTS_PER_MINUTE must be a positive whole number; got "0"');
  }, 40_000);

  it('ends when another process has its port, says so, and never says that it runs', async () => {
    const { port } = new URL(api.url);
    const second = await start({ API_PORT: port });
    expect(await endOf(second, 20_000), second.printed()).toEqual({ code: 1, signal: null });
    expect(second.printed()).toContain(`[api] port ${port} could not be opened, so nothing is served:`);
    expect(second.printed()).not.toContain('API server running');
  }, 40_000);
});

describe('one request limit for the whole API, per caller', () => {
  it('the fifth request in a minute is 429, with when to come back and why in both languages; another caller goes on', async () => {
    const [caller, other] = ['192.0.2.10', '198.51.100.20'];
    // Four different paths: the limit is the API's, not one door's.
    const within = ['/api/health', '/api/version', '/api/auth/mode', '/api/no-route-here'];
    expect(within).toHaveLength(PER_MINUTE);
    const answers = [];
    for (const path of within) answers.push((await ask(path, caller)).status);
    expect(answers).toEqual([200, 200, 200, 404]);

    const refused = await ask('/api/health', caller);
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({
      error: 'rate_limited',
      message: API_TOO_MANY_REQUESTS.en,
      messageNl: API_TOO_MANY_REQUESTS.nl,
    });
    const wait = refused.headers.get('retry-after');
    expect(wait).toMatch(/^\d+$/);
    expect(Number(wait)).toBeGreaterThanOrEqual(1);
    expect(Number(wait)).toBeLessThanOrEqual(60);

    expect((await ask('/api/health', other)).status).toBe(200);
    // Still refused: the other caller's request is no budget of this one's.
    expect((await ask('/api/health', caller)).status).toBe(429);
  });

  it('a caller cannot write itself another address: the proxy’s own is read', async () => {
    const caller = '192.0.2.30';
    const answers = [];
    for (let i = 0; i <= PER_MINUTE; i++) {
      // What the front passes on when the caller sent an address of its own.
      answers.push((await ask('/api/health', `203.0.113.${i + 1}, ${caller}`)).status);
    }
    expect(answers).toEqual([200, 200, 200, 200, 429]);
  });

  it('whether the service is ready is never limited, nor is a path outside /api', async () => {
    const caller = '192.0.2.40';
    for (let i = 0; i < PER_MINUTE; i++) await ask('/api/health', caller);
    expect((await ask('/api/health', caller)).status).toBe(429);

    const answers = [];
    for (let i = 0; i < 2 * PER_MINUTE; i++) {
      answers.push((await ask('/api/ready', caller)).status, (await ask('/health', caller)).status);
    }
    expect([...new Set(answers)]).toEqual([200]);
  });
});

describe('the most a body may carry', () => {
  /** A path no route answers: a body the parser passed reaches the 404, so the parser alone is asked. */
  const post = (body: string, contentType: string, from: string) =>
    ask('/api/no-route-here', from, { method: 'POST', body, headers: { 'content-type': contentType } });

  it.each([
    ['JSON', 'application/json', '{"pad":"', '"}', '192.0.2.50'],
    ['a form', 'application/x-www-form-urlencoded', 'pad=', '', '192.0.2.60'],
  ])('%s of 100 kB is read, and one byte more is 413', async (_what, contentType, open, close, from) => {
    const bodyOf = (bytes: number) => `${open}${'a'.repeat(bytes - open.length - close.length)}${close}`;

    const read = await post(bodyOf(LARGEST_BODY), contentType, from);
    expect(read.status).toBe(404);
    expect(await read.json()).toMatchObject({ error: 'route_not_found' });

    const refused = await post(bodyOf(LARGEST_BODY + 1), contentType, from);
    expect(refused.status).toBe(413);
    expect(await refused.json()).toEqual({
      error: 'body_too_large',
      message: 'The request body is too large for this service.',
    });
  });
});

/** Who is asked about here: the API's own connections to its database, and no other's. */
const ITS_CONNECTIONS = `FROM pg_stat_activity WHERE datname = '${DB}' AND usename = 'app_user'`;

/** How many of the API's connections are as `where` says, asked until it is at least one. */
async function connectionsThat(pool: Pool, where: string): Promise<number> {
  const deadline = Date.now() + ANSWERS_WITHIN_MS;
  for (;;) {
    const { rows } = await pool.query<{ n: number }>(`SELECT count(*)::int AS n ${ITS_CONNECTIONS} AND ${where}`);
    if (rows[0]!.n > 0) return rows[0]!.n;
    if (Date.now() > deadline) throw new Error(`no connection of the API's was ever ${where}:\n${api.printed()}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** A request that waits on the database for as long as `inTheMeantime` runs: its own organisations, behind a lock. */
async function whileARequestRuns<T>(
  from: string,
  inTheMeantime: (owner: Pool, answer: Promise<Response>) => Promise<T>,
): Promise<{ answer: PromiseSettledResult<Response>; meantime: T }> {
  const owner = new Pool({ connectionString: ownersUrl(DB) });
  const lock = await owner.connect();
  try {
    await lock.query('BEGIN');
    await lock.query('LOCK TABLE tenant_member IN ACCESS EXCLUSIVE MODE');
    const token = jwt.sign({ sub: 'one-who-waits', email: 'waits@example.test' }, JWT_SECRET);
    const answer = ask('/api/me', from, { headers: { authorization: `Bearer ${token}` } });
    // Kept from here on, so that a refusal while the rest runs is nobody's unhandled one.
    const kept = Promise.allSettled([answer]);
    await connectionsThat(owner, "wait_event_type = 'Lock'");
    const meantime = await inTheMeantime(owner, answer);
    await lock.query('ROLLBACK');
    return { answer: (await kept)[0], meantime };
  } finally {
    lock.release();
    await owner.end();
  }
}

describe('when PostgreSQL ends its connections', () => {
  it('one nobody was using: it says so in one line each, and goes on answering', async () => {
    let ended = 0;
    await asOwner(async (owner) => {
      await connectionsThat(owner, "state = 'idle'");
      const { rows } = await owner.query<{ ended: boolean }>(
        `SELECT pg_terminate_backend(pid) AS ended ${ITS_CONNECTIONS} AND state = 'idle'`,
      );
      ended = rows.filter((row) => row.ended).length;
    });
    expect(ended).toBeGreaterThan(0);

    const lines = () => api.printed().match(/^\[pg\] .*: a connection nobody was using was lost \(terminating connection.*$/gm) ?? [];
    await expect.poll(() => lines().length, { timeout: ANSWERS_WITHIN_MS }).toBe(ended);
    expect([api.child.exitCode, api.child.signalCode], api.printed()).toEqual([null, null]);
    expect(await (await ready(api, ANSWERS_WITHIN_MS)).json()).toMatchObject({ status: 'ok', database: 'up' });
  }, 40_000);

  it('one in the middle of a request: that request is refused, and the next is answered', async () => {
    const { answer, meantime } = await whileARequestRuns('192.0.2.70', async (owner) => {
      const { rows } = await owner.query<{ ended: boolean }>(
        `SELECT pg_terminate_backend(pid) AS ended ${ITS_CONNECTIONS} AND wait_event_type = 'Lock'`,
      );
      return rows.map((row) => row.ended);
    });
    expect(meantime).toEqual([true]);
    expect(answer, api.printed()).toMatchObject({ status: 'fulfilled', value: { status: 500 } });
    expect(api.printed()).toMatch(/^\[pg\] .*: a connection in use was lost \(/m);
    expect(await (await ready(api, ANSWERS_WITHIN_MS)).json()).toMatchObject({ status: 'ok', database: 'up' });
  }, 40_000);
});

describe('the end', () => {
  it('at SIGTERM it takes no new request, answers the one that runs, and exits 0 by itself', async () => {
    const { answer } = await whileARequestRuns('192.0.2.80', async () => {
      api.child.kill('SIGTERM');
      await expect
        .poll(() => fetch(`${api.url}/health`).then(() => 'answered', (err: { cause?: { code?: string } }) => err.cause?.code), {
          timeout: 4_000,
        })
        .toBe('ECONNREFUSED');
      expect([api.child.exitCode, api.child.signalCode], api.printed()).toEqual([null, null]);
    });
    expect(answer, api.printed()).toMatchObject({ status: 'fulfilled', value: { status: 200 } });
    // A handler of its own, and an exit of its own. In its image it is process
    // 1, which a signal without a handler does nothing to, and nor does the
    // same signal sent again by the process itself: ending by the signal, as
    // it did here until 2026-12-24, was no ending there.
    expect(await endOf(api, 10_000), api.printed()).toEqual({ code: 0, signal: null });
    expect(api.printed()).toContain('[api] SIGTERM: ending. No new requests; 1 still running.');
    expect(api.printed()).toContain('[api] ended.');
  }, 40_000);

  it('at SIGTERM while it brings a database up, it ends at once, and the next start goes on where it was', async () => {
    await asOwner((owner) => owner.query(`CREATE DATABASE ${CUT_SHORT}`));
    const early = await start(onDatabase(CUT_SHORT));
    const begun = (of: Api) => of.printed().match(/^\[migrate\] applying .*$/gm) ?? [];
    await expect.poll(() => begun(early).length, { timeout: 20_000, interval: 10 }).toBeGreaterThan(3);
    early.child.kill('SIGTERM');
    expect(await endOf(early, 4_000), early.printed()).toEqual({ code: 0, signal: null });
    expect(early.printed()).toContain('[api] SIGTERM while it was starting: ended.');
    expect(early.printed()).not.toContain('API server running');

    const next = await start(onDatabase(CUT_SHORT));
    expect((await ready(next, 60_000)).status).toBe(200);
    // What the first one finished is there and is not done again; the last it began may have been cut.
    expect(begun(next).length).toBeGreaterThan(0);
    expect(begun(next).filter((line) => begun(early).slice(0, -1).includes(line))).toEqual([]);
  }, 90_000);
});
