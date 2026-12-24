// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A POOL WHOSE LOST CONNECTIONS END NOTHING (workplan 0006 §AJ).
 *
 * `pg-pool` itself, over a stand-in for the client: it answers a query, and
 * loses its connection when told to, as `pg`'s client does when PostgreSQL
 * ends it. An `'error'` nobody listens to is thrown where it is emitted, which
 * in a process is an uncaught exception, and the first two cases hold that the
 * stand-in does just that to a pool nobody listens to. PostgreSQL itself ends the
 * connections in `the-api-as-the-service-starts-it.integration.test.ts`.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { Pool, type PoolClient, type PoolConfig } from 'pg';
import { log } from '@openmig/shared';
import { closePools, resilientPool } from './resilient-pool.ts';

const PASSWORD = 'not-a-real-password';

/** What `pg-pool` uses of a client, connected at once. */
class StandInClient extends EventEmitter {
  static made: StandInClient[] = [];
  _queryable = true;
  _ending = false;
  connectionParameters = { user: 'app_user', password: PASSWORD };
  constructor() {
    super();
    StandInClient.made.push(this);
  }
  connect(done: (err?: Error) => void): void {
    setImmediate(done);
  }
  query(_text: unknown, _values: unknown, done: (err: null, result: { rows: unknown[] }) => void): void {
    setImmediate(() => done(null, { rows: [] }));
  }
  end(done: () => void): void {
    this._ending = true;
    setImmediate(done);
  }
  /** What `pg`'s client does when the server ends its connection. */
  lose(message: string): void {
    this._queryable = false;
    this.emit('error', new Error(message));
  }
}

const standIn = (config: PoolConfig = {}): Pool =>
  new Pool({ ...config, Client: StandInClient } as unknown as PoolConfig);

/** The stand-in behind the client a pool handed out. */
const behind = (client: PoolClient): StandInClient => client as unknown as StandInClient;

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

afterEach(async () => {
  await closePools();
  StandInClient.made.length = 0;
  vi.restoreAllMocks();
});

describe('a pool nobody listens to', () => {
  it('throws for a connection nobody was using', async () => {
    const pool = standIn();
    await pool.query('SELECT 1');
    expect(() => StandInClient.made[0]!.lose('terminating connection')).toThrow('terminating connection');
  });

  it('throws for a connection in use', async () => {
    const client = await standIn().connect();
    expect(() => behind(client).lose('terminating connection')).toThrow('terminating connection');
  });
});

describe('a pool handed to `resilientPool`', () => {
  it('says one line for a connection nobody was using, and the next query opens another', async () => {
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    const pool = resilientPool(standIn(), 'the requests');
    await pool.query('SELECT 1');

    StandInClient.made[0]!.lose('terminating connection due to administrator command');
    expect(warned.mock.calls).toEqual([
      [
        '[pg] the requests: a connection nobody was using was lost ' +
          '(terminating connection due to administrator command); the next query opens another.',
      ],
    ]);

    await pool.query('SELECT 1');
    expect(StandInClient.made).toHaveLength(2);
    expect(warned).toHaveBeenCalledTimes(1);
  });

  it('says one line for a connection in use, whose holder gives it back as ever', async () => {
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    const pool = resilientPool(standIn(), 'the requests');
    const client = await pool.connect();

    behind(client).lose('Connection terminated unexpectedly');
    expect(warned.mock.calls).toEqual([
      ['[pg] the requests: a connection in use was lost (Connection terminated unexpectedly); what was asked on it has failed.'],
    ]);

    client.release();
    await settled();
    expect(pool.totalCount).toBe(0);
    await pool.query('SELECT 1');
    expect(StandInClient.made).toHaveLength(2);
  });

  it('says the words alone, and nothing of what the connection was made with', async () => {
    const printed = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'error'), vi.spyOn(console, 'log')];
    for (const spy of printed) spy.mockImplementation(() => {});
    const pool = resilientPool(standIn(), 'the requests');
    await pool.query('SELECT 1');
    StandInClient.made[0]!.lose('read ECONNRESET');
    const said = printed.flatMap((spy) => spy.mock.calls.map((call) => JSON.stringify(call))).join('\n');
    expect(said).toContain('read ECONNRESET');
    expect(said).not.toContain(PASSWORD);
    expect(said).not.toContain('app_user');
  });

  it('is handed out once at a time, however often it was used: no listener stays behind', async () => {
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    const pool = resilientPool(standIn({ max: 1 }), 'the requests');
    for (let i = 0; i < 12; i++) await pool.query('SELECT 1');
    expect(StandInClient.made).toHaveLength(1);
    StandInClient.made[0]!.lose('gone');
    expect(warned).toHaveBeenCalledTimes(1);
  });
});

describe('closing them all', () => {
  it('ends every pool that holds a connection, after what runs on it', async () => {
    const [one, other] = [resilientPool(standIn(), 'one'), resilientPool(standIn(), 'other')];
    await one.query('SELECT 1');
    const inUse = await other.connect();

    let closed = false;
    const closing = closePools().then(() => (closed = true));
    await settled();
    expect(one.ended).toBe(true);
    expect(closed).toBe(false);
    inUse.release();
    await closing;
    expect(other.ended).toBe(true);
  });

  it('knows no pool that holds none: not one that was never asked, nor one whose connections have gone', async () => {
    const never = resilientPool(standIn(), 'never asked');
    const gone = resilientPool(standIn({ idleTimeoutMillis: 1 }), 'gone');
    await gone.query('SELECT 1');
    await vi.waitFor(() => expect(gone.totalCount).toBe(0));
    await settled();
    await closePools();
    expect([never.ending, gone.ending]).toEqual([false, false]);
  });

  it('leaves one its owner closes to its owner', async () => {
    const pool = resilientPool(standIn(), 'one');
    const client = await pool.connect();
    const closing = pool.end();
    await closePools();
    client.release();
    await closing;
    expect(pool.ended).toBe(true);
  });
});
