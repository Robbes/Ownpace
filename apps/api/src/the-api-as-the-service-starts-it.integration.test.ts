// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE API AS THE SERVICE STARTS IT (workplans 0178 T6, 0130 and 0182 T2).
 *
 * Every other test of the API imports `app`, and `index.ts` starts nothing
 * where `NODE_ENV` is `test`. So no test held what the start puts together:
 * the settings it reads, both migration chains on an empty database, the one
 * request limit under `TRUST_PROXY`, the body parsers where they are mounted,
 * and how the process ends.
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

/** The API with the settings the service gives it, and nothing of this process's own. */
async function start(settings: Readonly<Record<string, string>> = {}): Promise<Api> {
  const port = await freePort();
  const own = new URL(ADMIN_URL!);
  own.pathname = `/${DB}`;
  const child = spawn(process.execPath, [INDEX], {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      API_PORT: String(port),
      DATABASE_URL: own.toString(),
      APP_DATABASE_URL: asAppUser(own.toString()),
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
  await asOwner((owner) => owner.query(`DROP DATABASE IF EXISTS ${DB}`));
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

describe('the end', () => {
  it('ends at SIGTERM, and gives its port back', async () => {
    api.child.kill('SIGTERM');
    const ended = await endOf(api, 10_000);
    // By the signal itself today: it has no handler of its own until a job was
    // enqueued (`job-runner.ts`), and that one closes the queue and signals
    // again. A start that closed its server first and ended with 0 is as good.
    // Not held here: in its image node is PID 1, which the kernel hands no
    // signal it has no handler for.
    expect(
      [{ code: null, signal: 'SIGTERM' }, { code: 0, signal: null }],
      `it ended as ${JSON.stringify(ended)}, having printed:\n${api.printed()}`,
    ).toContainEqual(ended);
    await expect(fetch(`${api.url}/health`)).rejects.toMatchObject({ cause: { code: 'ECONNREFUSED' } });
  }, 30_000);
});
