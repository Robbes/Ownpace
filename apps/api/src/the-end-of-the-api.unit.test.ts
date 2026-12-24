// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * HOW THE API ENDS (workplan 0006 §AJ; `the-end-of-the-api.ts`).
 *
 * A server of node's own, asked over real connections, with a stand-in for the
 * process: signals are emitted on it and its exit is written down. Each case
 * asks what a caller, a held connection or the exit code sees. The API as a
 * process of its own, on PostgreSQL, is in
 * `the-api-as-the-service-starts-it.integration.test.ts`.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter, once } from 'node:events';
import { createServer, Agent, get, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { connect, type AddressInfo, type Socket } from 'node:net';
import { log } from '@openmig/shared';
import { endWhenAsked, ENDS_WITHIN_MS, REQUESTS_END_WITHIN_MS, type EndOptions, type Held } from './the-end-of-the-api.ts';

/** What the code asks of a process: signals come in on it, and it exits. */
class StandInProcess extends EventEmitter {
  readonly exits: number[] = [];
  exit(code: number): void {
    this.exits.push(code);
    this.emit('exited');
  }
  async exited(): Promise<number> {
    if (this.exits.length === 0) await once(this, 'exited');
    return this.exits[0]!;
  }
}

const servers: Server[] = [];
const agents: Agent[] = [];

/** A server that answers `/now` at once and `/later` when told to, ending as the API does. */
async function api(held: readonly Held[] = [], options: EndOptions = {}) {
  const own = new StandInProcess();
  const waiting: ServerResponse[] = [];
  const server = createServer((request, response) => {
    if (request.url === '/now') response.end('now');
    else if (request.url === '/half') {
      response.write('half');
      waiting.push(response);
    } else waiting.push(response);
  });
  // Longer than any case waits, so that node closes no kept connection by itself.
  server.keepAliveTimeout = 60_000;
  servers.push(server);
  endWhenAsked(held, { process: own, ...options }).serves(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  return { own, server, port, waiting };
}

/** One request, on the connection its agent keeps. */
function ask(port: number, path: string, agent?: Agent): Promise<{ answer: IncomingMessage; body: string }> {
  return new Promise((resolve, reject) => {
    get({ host: '127.0.0.1', port, path, agent }, (answer) => {
      let body = '';
      answer.on('data', (part: Buffer) => (body += part.toString()));
      answer.once('end', () => resolve({ answer, body }));
      answer.once('error', reject);
    }).once('error', reject);
  });
}

const keeping = (): Agent => {
  const agent = new Agent({ keepAlive: true, maxSockets: 1 });
  agents.push(agent);
  return agent;
};

const quiet = () => {
  const said: string[] = [];
  vi.spyOn(log, 'info').mockImplementation((line) => void said.push(String(line)));
  vi.spyOn(log, 'warn').mockImplementation((line) => void said.push(String(line)));
  return said;
};

/** The line of a stop that begins, with how many requests ran. */
const ENDING = (running: number, signal = 'SIGTERM') => `[api] ${signal}: ending. No new requests; ${running} still running.`;

/** How a connection ended for the one who holds it. */
const closed = (socket: Socket): Promise<unknown> => once(socket, 'close');

afterEach(async () => {
  for (const agent of agents.splice(0)) agent.destroy();
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
  vi.restoreAllMocks();
});

describe('asked to stop', () => {
  it.each(['SIGTERM', 'SIGINT'] as const)('at %s: the port closes, what it holds is closed, and it exits 0 by itself', async (signal) => {
    const said = quiet();
    const order: string[] = [];
    const { own, server, port } = await api([
      ['the job queue', async () => void order.push('the job queue')],
      ['the database', async () => void order.push(`the database, the port ${portOf(server)}`)],
    ]);
    own.emit(signal);
    expect(await own.exited()).toBe(0);
    expect(order).toEqual(['the job queue', 'the database, the port closed']);
    await expect(ask(port, '/now')).rejects.toMatchObject({ code: 'ECONNREFUSED' });
    expect(said).toEqual([ENDING(0, signal), '[api] ended.']);
  });

  it('a request that runs gets its whole answer, which says that its connection closes; nothing it uses is closed before', async () => {
    const said = quiet();
    let databaseClosed = false;
    const { own, port, waiting } = await api([['the database', async () => void (databaseClosed = true)]]);
    const running = ask(port, '/later', keeping());
    await vi.waitFor(() => expect(waiting).toHaveLength(1));

    own.emit('SIGTERM');
    await expect(ask(port, '/now')).rejects.toMatchObject({ code: 'ECONNREFUSED' });
    expect([databaseClosed, own.exits]).toEqual([false, []]);

    waiting[0]!.end('the whole answer');
    const { answer, body } = await running;
    expect([answer.statusCode, answer.headers.connection, body]).toEqual([200, 'close', 'the whole answer']);
    expect(await own.exited()).toBe(0);
    expect(databaseClosed).toBe(true);
    expect(said).toEqual([ENDING(1), '[api] ended.']);
  });

  it('an answer that was half sent is finished, and its connection closes behind it', async () => {
    const said = quiet();
    const { own, port, waiting } = await api();
    const running = ask(port, '/half', keeping());
    await vi.waitFor(() => expect(waiting).toHaveLength(1));
    own.emit('SIGTERM');
    waiting[0]!.end(', and the rest');
    expect((await running).body).toBe('half, and the rest');
    expect(await own.exited()).toBe(0);
    // By itself, and not when the limit came.
    expect(said).toEqual([ENDING(1), '[api] ended.']);
  });

  it('a connection kept open for a next request is closed at once, and so is one on which nothing was ever asked', async () => {
    const said = quiet();
    const { own, port } = await api();
    const agent = keeping();
    await ask(port, '/now', agent);
    const kept = Object.values(agent.freeSockets).flat()[0]!;
    const silent = connect(port, '127.0.0.1');
    await once(silent, 'connect');

    const both = Promise.all([closed(kept), closed(silent.on('error', () => {}))]);
    own.emit('SIGTERM');
    await both;
    expect(await own.exited()).toBe(0);
    expect(said).toEqual([ENDING(0), '[api] ended.']);
  });

  it('a request that does not end is cut off after its limit, the log says how many were, and it still exits 0', async () => {
    const said = quiet();
    const { own, port, waiting } = await api([], { requestsEndWithinMs: 60, endsWithinMs: 60_000 });
    const running = ask(port, '/later', keeping());
    await vi.waitFor(() => expect(waiting).toHaveLength(1));
    own.emit('SIGTERM');
    await expect(running).rejects.toMatchObject({ code: 'ECONNRESET' });
    expect(await own.exited()).toBe(0);
    expect(said[1]).toBe('[api] 1 request(s) had not ended after 0.06 s, and were cut off.');
  });

  it('what fails to close is said by its name, the rest is closed all the same, and it exits 1', async () => {
    const said = quiet();
    let databaseClosed = false;
    const { own } = await api([
      ['the job queue', () => Promise.reject(new Error('no answer'))],
      ['the database', async () => void (databaseClosed = true)],
    ]);
    own.emit('SIGTERM');
    expect(await own.exited()).toBe(1);
    expect(databaseClosed).toBe(true);
    expect(said).toContain('[api] the job queue did not close:');
  });

  it('what never closes holds it no longer than its limit, and it exits 1', async () => {
    const said = quiet();
    const { own } = await api([['the database', () => new Promise(() => {})]], { endsWithinMs: 60 });
    own.emit('SIGTERM');
    expect(await own.exited()).toBe(1);
    expect(said).toContain('[api] not everything had closed after 0.06 s; ended all the same.');
  });

  it('a second signal ends it at once, as a shell says it', async () => {
    quiet();
    const { own } = await api([['the database', () => new Promise(() => {})]]);
    own.emit('SIGTERM');
    own.emit('SIGINT');
    expect(own.exits).toEqual([130]);
    own.emit('SIGTERM');
    expect(own.exits).toEqual([130, 143]);
  });

  it('while it still starts, it ends at once with 0, and leaves a migration that runs to the database', () => {
    const said = quiet();
    const own = new StandInProcess();
    let closedDatabase = false;
    endWhenAsked([['the database', async () => void (closedDatabase = true)]], { process: own });
    own.emit('SIGTERM');
    expect([own.exits, closedDatabase, said]).toEqual([[0], false, ['[api] SIGTERM while it was starting: ended.']]);
  });
});

describe('the limits', () => {
  it('both stay well inside the ten seconds Docker waits, and the requests end first', () => {
    expect(ENDS_WITHIN_MS).toBeLessThanOrEqual(8_000);
    expect(REQUESTS_END_WITHIN_MS).toBeLessThanOrEqual(ENDS_WITHIN_MS - 2_000);
  });
});

/** Whether a server still takes connections, as a word for a list. */
function portOf(server: Server): string {
  return server.listening ? 'open' : 'closed';
}
