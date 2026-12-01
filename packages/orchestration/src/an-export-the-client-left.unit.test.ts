// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN EXPORT THE CLIENT LEFT (an outside, read-only check of 2026-12-01,
 * RSK-01 F3).
 *
 * Both editions stream the confirmed list's full export, and both wrote it with
 * a one-line helper of their own: write the chunk, and when the socket is full,
 * wait for `drain`. A client that went away mid-download never drains. So the
 * wait never ended, the export never settled, and the handler's catch, the one
 * place that logs a download that died, never ran: the request simply stopped,
 * with nothing in the log.
 *
 * Now both call ONE helper, `writeWithBackpressure`, which waits for `drain`
 * OR `close` OR `error`, and refuses outright to write to a response already
 * destroyed. Pinned three ways: on a fake response whose `write()` answers
 * false and which then closes, which is the finding exactly; on a real HTTP
 * server whose client disconnects in the middle of an export; and on the two
 * handlers' source, so neither edition grows its own copy again.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ResponseClosed, writeWithBackpressure } from './write-with-backpressure.ts';

/** A response whose socket is full: `write()` says false until told otherwise. */
class FullResponse extends EventEmitter {
  destroyed = false;
  readonly written: string[] = [];
  accepts = false;
  write(chunk: string): boolean {
    this.written.push(chunk);
    return this.accepts;
  }
  /** What Node does when the client goes: the response is destroyed, then says `close`. */
  clientLeaves(): void {
    this.destroyed = true;
    this.emit('close');
  }
}

/** Resolves to how the promise settled, or to 'pending' if it has not within `ms`. */
async function settledWithin(promise: Promise<unknown>, ms: number): Promise<string> {
  const timer = new Promise<string>((r) => setTimeout(() => r('pending'), ms));
  const outcome = promise.then(
    () => 'resolved',
    (err: unknown) => `rejected: ${err instanceof Error ? err.name : String(err)}`,
  );
  return Promise.race([outcome, timer]);
}

describe('one write', () => {
  it('settles when the client leaves while it waits for drain — the finding', async () => {
    const res = new FullResponse();
    const write = writeWithBackpressure(res, 'a,b\r\n');
    res.clientLeaves();
    expect(await settledWithin(write, 1000)).toBe('rejected: ResponseClosed');
  });

  it('resolves on drain, and leaves no listener behind', async () => {
    const res = new FullResponse();
    for (let i = 0; i < 25; i++) {
      // Twenty-five waits in a row: one stranded `close` listener per wait
      // would pass ten and set Node's leak warning off.
      const write = writeWithBackpressure(res, `row ${i}\r\n`);
      res.emit('drain');
      await write;
    }
    expect(res.listenerCount('drain')).toBe(0);
    expect(res.listenerCount('close')).toBe(0);
    expect(res.listenerCount('error')).toBe(0);
  });

  it('rejects with the error when the response errors while it waits', async () => {
    const res = new FullResponse();
    const write = writeWithBackpressure(res, 'a,b\r\n');
    res.emit('error', new Error('EPIPE'));
    await expect(write).rejects.toThrow('EPIPE');
    expect(res.listenerCount('close')).toBe(0);
  });

  it('does not wait at all when the socket took the chunk', async () => {
    const res = new FullResponse();
    res.accepts = true;
    await writeWithBackpressure(res, 'a,b\r\n');
    expect(res.listenerCount('drain')).toBe(0);
  });

  it('writes nothing to a response already destroyed, and says so', async () => {
    const res = new FullResponse();
    res.destroyed = true;
    await expect(writeWithBackpressure(res, 'a,b\r\n')).rejects.toBeInstanceOf(ResponseClosed);
    expect(res.written).toEqual([]);
  });
});

describe('an export on a real server, whose client disconnects in the middle', () => {
  let server: Server | undefined;
  afterEach(async () => {
    await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
    server = undefined;
  });

  it('settles, so the handler’s catch runs and the download that died is logged', async () => {
    // Shaped like the handlers: an export that awaits every write, and a catch
    // that is the only place the failure is recorded.
    let settled: (outcome: string) => void = () => {};
    const exportSettled = new Promise<string>((r) => (settled = r));
    const chunk = 'x'.repeat(64 * 1024);
    server = createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8' });
      void (async () => {
        try {
          // Far more than any socket buffer holds: the writes have to wait.
          for (let i = 0; i < 4096; i++) await writeWithBackpressure(res, chunk);
          res.end();
          settled('finished');
        } catch (err) {
          settled(`caught ${err instanceof Error ? err.name : String(err)}`);
          res.destroy();
        }
      })();
    });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const { port } = server.address() as AddressInfo;

    // The client reads the first bytes, then goes away without reading on.
    await new Promise<void>((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port, path: '/confirmed-list/export' }, (res) => {
        res.once('data', () => {
          req.destroy();
          resolve();
        });
      });
      req.on('error', () => {});
      req.once('error', reject);
      req.end();
    });

    const outcome = await Promise.race([
      exportSettled,
      new Promise<string>((r) => setTimeout(() => r('still pending after 10 s'), 10_000)),
    ]);
    expect(outcome).toBe('caught ResponseClosed');
  });
});

describe('both editions write the export through this one helper', () => {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
  const editions = [
    ['the appliance', 'apps/selfhost/src/index.ts'],
    ['the managed API', 'apps/api/src/routes/migrations/operating-routes.ts'],
  ] as const;

  it.each(editions)('%s imports it and waits for no drain of its own', (_name, path) => {
    const source = readFileSync(join(ROOT, path), 'utf-8');
    expect(source).toContain("from '@openmig/orchestration/write-with-backpressure'");
    expect(source).toMatch(/streamConfirmedListCsv\([\s\S]{0,400}?writeWithBackpressure\(res, /);
    // A wait for `drain` alone is the defect itself, written again.
    expect(source).not.toMatch(/\.once\(\s*'drain'/);
  });
});
