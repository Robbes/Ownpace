// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ANSWER THAT NEVER ENDED (workplan 0136, 2026-12-23).
 *
 * A Test reads the answer of a server somebody typed, and read all of it,
 * whatever its size: into the memory of the managed API, which every member
 * shares. And a Test that had run out of time answered its person and went on
 * reading behind that answer, for as long as the server went on sending.
 *
 * What this holds, against a server in this process that sends far more than
 * anybody may read:
 *
 * - in a process that holds answers to a size, a piece of work is refused at
 *   its allowance, all its answers together, counted after unpacking;
 * - so is a request outside any piece of work, with an allowance of its own;
 * - an answer refused for its size gives back what it took, so one folder with
 *   too many files leaves the account's other data to be measured;
 * - work that is ended closes what it still has open, and says it took too
 *   long. That holds in every process;
 * - elsewhere nothing is counted: the worker copies files of any size, and the
 *   appliance's owner tests their own servers.
 */

import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { whatHappened } from './remote-refusal.ts';
import { tenantFetch } from './reachable-host.ts';
import { Allowance, holdAnswersToASize, withinAllowance } from './what-an-answer-may-take.ts';

const KB = 1024;
const PIECE = Buffer.alloc(64 * KB, 'a');
/** Where the server does stop, so that a limit that went missing fails a case and not the machine. */
const FAR_TOO_MUCH = 128 * 1024 * KB;

let server: Server;
let at: string;
/** The answers still being sent, and what each has sent. */
const open = new Set<ServerResponse>();
let sent = 0;

/** Send for as long as the other side reads, until it is far too much. */
function forever(res: ServerResponse): void {
  const more = (): void => {
    while (!res.destroyed) {
      if (sent >= FAR_TOO_MUCH) return void res.end();
      sent += PIECE.length;
      if (!res.write(PIECE)) return void res.once('drain', more);
    }
  };
  more();
}

beforeAll(async () => {
  server = createServer((req, res) => {
    open.add(res);
    res.on('close', () => open.delete(res));
    const [, what = '', size = '0'] = (req.url ?? '').split('/');
    if (what === 'forever') return forever(res);
    // Headers, and then nothing.
    if (what === 'stalled') return void res.write('<');
    if (what === 'moved') return void res.writeHead(302, { location: `/exactly/${size}` }).end();
    if (what === 'packed') {
      return void res.writeHead(200, { 'content-encoding': 'gzip' }).end(gzipSync(Buffer.alloc(Number(size) * KB)));
    }
    if (what === 'nothing') return void res.writeHead(204).end();
    res.writeHead(207, 'Multi-Status', { 'x-says': 'hello' }).end(Buffer.alloc(Number(size) * KB, 'b'));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

let stop: (() => void) | undefined;
/** As the managed API starts: every answer held to a size. */
const holding = (each = { bytes: 512 * KB, ms: 60_000 }): void => void (stop = holdAnswersToASize(each));
afterEach(() => {
  stop?.();
  stop = undefined;
  sent = 0;
});

const text = async (path: string): Promise<string> => (await tenantFetch(`${at}${path}`)).text();
const failureOf = (work: Promise<unknown>): Promise<Error & { code?: string }> =>
  work.then(
    () => expect.unreachable('it was read whole'),
    (err: unknown) => err as Error & { code?: string },
  );
/** Whatever was open is closed, as the server sees it. */
const allClosed = (): Promise<void> => expect.poll(() => open.size, { timeout: 2_000 }).toBe(0) as unknown as Promise<void>;

describe('in a process that holds answers to a size, as the managed API does', () => {
  it('a server that never stops is refused at the allowance, and the connection is closed', async () => {
    holding();
    const failure = await failureOf(withinAllowance({ bytes: 256 * KB }, () => text('/forever')));

    expect(failure.code).toBe('answer_too_large');
    expect(whatHappened(failure)).toEqual({ kind: 'tooLarge' });
    await allClosed();
    // What the sockets' own buffers took on the way, and nothing near all of it.
    expect(sent).toBeLessThan(FAR_TOO_MUCH / 4);
  });

  it('an answer packed small is counted by what it unpacks to', async () => {
    holding();
    // 16 MB of zeros, some 16 KB on the wire.
    const failure = await failureOf(withinAllowance({ bytes: 256 * KB }, () => text(`/packed/${16 * KB}`)));

    expect(failure.code).toBe('answer_too_large');
  });

  it('all the answers of one piece of work count together', async () => {
    holding();
    const read = await withinAllowance({ bytes: 256 * KB }, async () => {
      const first = await text('/exactly/200');
      return { first: first.length, second: (await failureOf(text('/exactly/100'))).code };
    });

    expect(read).toEqual({ first: 200 * KB, second: 'answer_too_large' });
  });

  it('two at once do not use each other’s allowance', async () => {
    holding();
    const each = (): Promise<string> => withinAllowance({ bytes: 256 * KB }, () => text('/exactly/200'));

    expect((await Promise.all([each(), each()])).map((read) => read.length)).toEqual([200 * KB, 200 * KB]);
  });

  it('an answer refused gives back what it took, so the next is still read', async () => {
    holding();
    const next = await withinAllowance({ bytes: 256 * KB }, async () => {
      await failureOf(text('/forever'));
      return text('/exactly/200');
    });

    expect(next).toHaveLength(200 * KB);
  });

  it('an answer nobody reads costs nothing', async () => {
    holding();
    const read = await withinAllowance({ bytes: 256 * KB }, async () => {
      for (let i = 0; i < 4; i++) await tenantFetch(`${at}/exactly/200`);
      return text('/exactly/200');
    });

    expect(read).toHaveLength(200 * KB);
  });

  it('a request outside any piece of work has an allowance of its own', async () => {
    holding({ bytes: 512 * KB, ms: 60_000 });

    expect(await text('/exactly/400')).toHaveLength(400 * KB);
    expect(await text('/exactly/400'), 'each its own').toHaveLength(400 * KB);
    expect((await failureOf(text('/forever'))).code).toBe('answer_too_large');
    await allClosed();
  });

  it('and an end of its own', async () => {
    holding({ bytes: 512 * KB, ms: 50 });
    const failure = await failureOf(text('/stalled'));

    expect(failure.code).toBe('ETIMEDOUT');
    await allClosed();
  });

  it('what is handed back is the answer: its status, headers, address and body', async () => {
    holding();
    const answer = await tenantFetch(`${at}/moved/3`);

    expect(answer).toMatchObject({ status: 207, statusText: 'Multi-Status', ok: true, redirected: true });
    expect(answer.url).toBe(`${at}/exactly/3`);
    expect(answer.headers.get('x-says')).toBe('hello');
    expect(await answer.text()).toBe('b'.repeat(3 * KB));
    expect((await tenantFetch(`${at}/nothing`)).body, 'an answer without a body').toBeNull();
  });

  it('an answer nobody reads can be let go, as a caller that only wants the status does', async () => {
    holding();
    await (await tenantFetch(`${at}/forever`)).body?.cancel();

    await allClosed();
  });
});

describe('work that is ended', () => {
  it.each([
    ['in a process that holds answers to a size', () => holding()],
    ['in any other', () => undefined],
  ])('closes what it still has open, and says it took too long: %s', async (_where, start) => {
    start();
    const allowance = new Allowance({ bytes: 1024 * KB });
    const reading = failureOf(allowance.run(() => text('/stalled')));
    await expect.poll(() => open.size).toBe(1);

    allowance.end();

    const failure = await reading;
    expect(failure.code).toBe('ETIMEDOUT');
    expect(whatHappened(failure), 'to a person: nothing usable answered').toEqual({ kind: 'unreachable' });
    await allClosed();
  });

  it('starts nothing more', async () => {
    const allowance = new Allowance({ bytes: 1024 * KB });
    allowance.end();

    expect((await failureOf(allowance.run(() => text('/exactly/1')))).code).toBe('ETIMEDOUT');
    expect(open.size).toBe(0);
  });

  it('keeps the caller’s own way to stop', async () => {
    const mine = new AbortController();
    const reading = failureOf(
      withinAllowance({ bytes: 1024 * KB }, async () =>
        (await tenantFetch(`${at}/stalled`, { signal: mine.signal })).text(),
      ),
    );
    await expect.poll(() => open.size).toBe(1);

    mine.abort(new Error('the caller stopped'));

    expect((await reading).message).toBe('the caller stopped');
    await allClosed();
  });
});

describe('in any other process, the worker and the appliance', () => {
  it('nothing is counted, within a piece of work or outside one', async () => {
    expect(await withinAllowance({ bytes: 16 * KB }, () => text('/exactly/2048'))).toHaveLength(2048 * KB);
    expect(await text('/exactly/2048')).toHaveLength(2048 * KB);
  });

  it.each([
    ['within a piece of work', (get: () => Promise<Response>) => withinAllowance({ bytes: 16 * KB }, get)],
    ['outside one', (get: () => Promise<Response>) => get()],
  ])('the answer is fetch’s own, with nothing put before it: %s', async (_where, ask) => {
    const answer = await ask(() => tenantFetch(`${at}/exactly/1`));

    // The one put before it carries its address as a property of its own.
    expect(Object.getOwnPropertyDescriptor(answer, 'url')).toBeUndefined();
  });
});
