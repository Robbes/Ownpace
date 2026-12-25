// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * READINESS, ASKED A THOUSAND TIMES A SECOND (workplan 0178 T6; the sweep of
 * 2026-12-23, 0006 §AH).
 *
 * `/api/ready` and `/api/ready/scheduler` are public, and the request limit
 * passes them, so that a status page is never told to come back later. Each
 * answer ran its own checks, so whoever asked often had this API ask the
 * database and the identity provider just as often, with no credential.
 *
 * Two things are held here. The rule itself, on a clock the test moves
 * (`keptForAMoment`): one check at a time, and one a second, counted from when
 * the answer came. And the two addresses as the API mounts them, asked by
 * fifty at the same moment, counting what reached the pool and the identity
 * provider.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import supertest from 'supertest';
import type { Server } from 'node:http';
import type { Pool } from 'pg';
import readyRoutes, { __setPoolForTests, keptForAMoment, READY_ANSWER_KEPT_MS } from './ready.ts';

/** A check the test answers by hand, which counts how often it was started. */
function aCheck() {
  let started = 0;
  const open: Array<{ resolve: (value: string) => void; reject: (error: Error) => void }> = [];
  return {
    check: () => {
      started += 1;
      return new Promise<string>((resolve, reject) => open.push({ resolve, reject }));
    },
    started: () => started,
    answers: (value: string) => open.shift()!.resolve(value),
    throws: () => open.shift()!.reject(new Error('the check itself broke')),
  };
}

describe('one check for everybody who asks in the same second', () => {
  it('runs one check for a hundred who ask while it runs, and gives each its answer', async () => {
    const c = aCheck();
    const kept = keptForAMoment(c.check, () => 0);
    const asked = Array.from({ length: 100 }, () => kept.read());
    expect(c.started()).toBe(1);
    c.answers('ok');
    expect(new Set(await Promise.all(asked))).toEqual(new Set(['ok']));
    expect(c.started()).toBe(1);
  });

  it('starts no second check beside one that is still running, however long it takes', async () => {
    const c = aCheck();
    let clock = 0;
    const kept = keptForAMoment(c.check, () => clock);
    const first = kept.read();
    // An identity provider that does not answer keeps a check open for seconds.
    clock = 10 * READY_ANSWER_KEPT_MS;
    const later = kept.read();
    expect(c.started()).toBe(1);
    expect(later).toBe(first);
    c.answers('degraded');
    expect([await first, await later]).toEqual(['degraded', 'degraded']);
  });

  it('gives an answer for a second after it CAME, and asks again after that', async () => {
    const c = aCheck();
    let clock = 0;
    const kept = keptForAMoment(c.check, () => clock);
    const first = kept.read();
    // The check took five seconds. Its answer is a second old a second after that, not at once.
    clock = 5_000;
    c.answers('ok');
    await first;
    clock = 5_000 + READY_ANSWER_KEPT_MS - 1;
    const again = kept.read();
    expect(c.started()).toBe(1);
    expect(await again).toBe('ok');
    clock = 5_000 + READY_ANSWER_KEPT_MS;
    const second = kept.read();
    expect(c.started()).toBe(2);
    c.answers('down');
    expect(await second).toBe('down');
  });

  it('asks again when the clock was set back, where an answer from "later" would be kept until it caught up', async () => {
    const c = aCheck();
    let clock = 60 * 60 * 1000;
    const kept = keptForAMoment(c.check, () => clock);
    const first = kept.read();
    c.answers('ok');
    await first;
    // The machine's clock is corrected by an hour.
    clock = 0;
    const second = kept.read();
    expect(c.started()).toBe(2);
    c.answers('down');
    expect(await second).toBe('down');
  });

  it('keeps no answer of a check that threw: whoever asked hears of it, and the next one asks again', async () => {
    const c = aCheck();
    const kept = keptForAMoment(c.check, () => 0);
    const first = kept.read();
    c.throws();
    await expect(first).rejects.toThrow('the check itself broke');
    const second = kept.read();
    expect(c.started()).toBe(2);
    c.answers('ok');
    expect(await second).toBe('ok');
  });

  it('asks again once it is told to forget', async () => {
    const c = aCheck();
    const kept = keptForAMoment(c.check, () => 0);
    const first = kept.read();
    c.answers('ok');
    await first;
    kept.forget();
    const second = kept.read();
    expect(c.started()).toBe(2);
    c.answers('down');
    expect(await second).toBe('down');
  });

  it('keeps an answer for a second, which is far under what the status page waits between two questions', () => {
    expect(READY_ANSWER_KEPT_MS).toBe(1_000);
  });
});

describe('the two public addresses, as the API mounts them', () => {
  const realFetch = globalThis.fetch;
  let server: Server | undefined;

  /** A pool that counts what it is asked, and a moment's wait in it, so that fifty requests overlap. */
  function countingPool(row: Record<string, unknown>) {
    let queries = 0;
    const pool = {
      query: async () => {
        queries += 1;
        await new Promise((done) => setTimeout(done, 25));
        return { rows: [row], rowCount: 1 };
      },
    } as unknown as Pool;
    return { pool, queries: () => queries };
  }

  function listening() {
    server = express().use('/api/ready', readyRoutes).listen(0);
    return supertest(server);
  }

  const fifty = (ask: () => PromiseLike<{ status: number; body: unknown }>) =>
    Promise.all(Array.from({ length: 50 }, () => ask()));

  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.unstubAllEnvs();
    vi.useRealTimers();
    __setPoolForTests(null);
    server?.close();
    server = undefined;
  });

  it('fifty at the same moment are one query and one request to the identity provider', async () => {
    const counted = countingPool({});
    let fetches = 0;
    vi.stubEnv('JWT_ISSUER', 'https://id.example.test');
    vi.stubEnv('JWT_JWKS_URI', '');
    globalThis.fetch = (async () => {
      fetches += 1;
      return new Response('{}', { status: 200 });
    }) as typeof fetch;
    __setPoolForTests(counted.pool);
    const request = listening();

    const answers = await fifty(() => request.get('/api/ready'));

    expect(new Set(answers.map((a) => `${a.status} ${JSON.stringify(a.body)}`))).toEqual(
      new Set([`200 ${JSON.stringify({ status: 'ok', database: 'up', signIn: 'up' })}`]),
    );
    expect({ queries: counted.queries(), fetches }).toEqual({ queries: 1, fetches: 1 });
  });

  it('the scheduler’s address too: fifty at the same moment are one query', async () => {
    const counted = countingPool({ fresh: true });
    vi.stubEnv('OWNPACE_JOB_RUNNER', 'pg-boss');
    vi.stubEnv('JOBS_DATABASE_URL', 'postgres://jobs.example.test/jobs');
    __setPoolForTests(counted.pool);
    const request = listening();

    const answers = await fifty(() => request.get('/api/ready/scheduler'));

    expect(new Set(answers.map((a) => `${a.status} ${JSON.stringify(a.body)}`))).toEqual(
      new Set([`200 ${JSON.stringify({ scheduler: 'up' })}`]),
    );
    expect(counted.queries()).toBe(1);
  });

  it('asks a pool that a test put in the other’s place at once, at both addresses', async () => {
    vi.stubEnv('JWT_ISSUER', '');
    vi.stubEnv('OWNPACE_JOB_RUNNER', 'pg-boss');
    vi.stubEnv('JOBS_DATABASE_URL', 'postgres://jobs.example.test/jobs');
    const before = countingPool({ fresh: true });
    __setPoolForTests(before.pool);
    const request = listening();
    await request.get('/api/ready');
    await request.get('/api/ready/scheduler');
    expect(before.queries()).toBe(2);

    const after = countingPool({ fresh: false });
    __setPoolForTests(after.pool);
    expect((await request.get('/api/ready')).body).toMatchObject({ database: 'up' });
    expect((await request.get('/api/ready/scheduler')).body).toEqual({ scheduler: 'down' });
    expect({ before: before.queries(), after: after.queries() }).toEqual({ before: 2, after: 2 });
  });

  it('asks again a second later, and tells of a database that went away in between', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-25T00:00:00Z'));
    vi.stubEnv('JWT_ISSUER', '');
    const counted = countingPool({});
    __setPoolForTests(counted.pool);
    const request = listening();

    expect((await request.get('/api/ready')).body).toEqual({ status: 'ok', database: 'up', signIn: 'off' });
    expect((await request.get('/api/ready')).status).toBe(200);
    expect(counted.queries()).toBe(1);

    // The database goes away. For the rest of that second the answer is the one that came.
    let gone = 0;
    (counted.pool as unknown as { query: () => Promise<never> }).query = async () => {
      gone += 1;
      throw new Error('connection refused');
    };
    vi.setSystemTime(new Date('2026-12-25T00:00:00.999Z'));
    expect((await request.get('/api/ready')).status).toBe(200);
    expect(gone).toBe(0);

    vi.setSystemTime(new Date('2026-12-25T00:00:01.100Z'));
    const after = await request.get('/api/ready');
    expect({ status: after.status, body: after.body }).toEqual({
      status: 503,
      body: { status: 'down', database: 'down', signIn: 'off' },
    });
    expect(gone).toBe(1);
  });
});
