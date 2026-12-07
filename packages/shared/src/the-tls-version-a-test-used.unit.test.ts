// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The TLS version a Test used (workplan 0185 T2; ADR-0037 decision 5).
 *
 * A Test shows the TLS version each of its connections used, for every kind
 * of server. `tlsVersionsSeenDuring` runs the Test's work and answers what its
 * requests went over: every request through Node's own `fetch` and through
 * undici's dispatchers (the floor's, the reachable-host rule's), read from
 * the socket each request was written to, so a connection kept alive from an
 * earlier Test is reported too; and what a client that opens its own socket
 * (IMAP) notes with `noteTlsVersion`.
 */
import { createServer as createHttpServer } from 'node:http';
import { createServer, type Server } from 'node:https';
import type { AddressInfo, LookupFunction } from 'node:net';
import { connect } from 'node:tls';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aCertificateFor, trustForThisProcess } from './__testing__/a-certificate-for-a-test.ts';
import { flooredFetchThrough, tlsFloorDispatcher } from './tls-floor.ts';
import { noteTlsVersion, tlsVersionsSeenDuring } from './tls-versions-seen.ts';

const { cert, key } = aCertificateFor(['graph.microsoft.com', '127.0.0.1']);
const toThisMachine: LookupFunction = (_host, options, callback) => {
  if ((options as { all?: boolean }).all) {
    (callback as (e: null, a: Array<{ address: string; family: number }>) => void)(null, [
      { address: '127.0.0.1', family: 4 },
    ]);
  } else {
    callback(null, '127.0.0.1', 4);
  }
};

function listen<S extends Server | ReturnType<typeof createHttpServer>>(server: S): Promise<number> {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));
}

let untrust: () => void;
const only12 = createServer({ cert, key, maxVersion: 'TLSv1.2' }, (_q, r) => r.end('ok'));
const current = createServer({ cert, key }, (_q, r) => r.end('ok'));
const plain = createHttpServer((_q, r) => r.end('ok'));
let ports: { only12: number; current: number; plain: number };

beforeAll(async () => {
  untrust = trustForThisProcess(cert);
  ports = { only12: await listen(only12), current: await listen(current), plain: await listen(plain) };
});

afterAll(() => {
  for (const server of [only12, current, plain]) server.close();
  untrust();
});

describe('the TLS version a Test used (workplan 0185 T2)', () => {
  const floored = flooredFetchThrough(() => tlsFloorDispatcher({ lookup: toThisMachine }));

  it("reports each host a Test reached and the version, through Node's own fetch and through the floor", async () => {
    const { result, tls } = await tlsVersionsSeenDuring(async () => {
      await (await fetch(`https://127.0.0.1:${ports.only12}/`)).text();
      await (await floored(`https://graph.microsoft.com:${ports.current}/`)).text();
      return 'done';
    });
    expect(result).toBe('done');
    expect(tls).toEqual([
      { host: '127.0.0.1', version: 'TLSv1.2' },
      { host: 'graph.microsoft.com', version: 'TLSv1.3' },
    ]);
  });

  it('reports a connection kept alive from an earlier Test, and each host once', async () => {
    await (await fetch(`https://127.0.0.1:${ports.current}/`)).text();
    const { tls } = await tlsVersionsSeenDuring(async () => {
      await (await fetch(`https://127.0.0.1:${ports.current}/`)).text();
      await (await fetch(`https://127.0.0.1:${ports.current}/again`)).text();
    });
    expect(tls).toEqual([{ host: '127.0.0.1', version: 'TLSv1.3' }]);
  });

  it('reports a connection without TLS as none', async () => {
    const { tls } = await tlsVersionsSeenDuring(async () => {
      await (await fetch(`http://127.0.0.1:${ports.plain}/`)).text();
    });
    expect(tls).toEqual([{ host: '127.0.0.1', version: null }]);
  });

  it('keeps two Tests at once apart, and records nothing outside one', async () => {
    await (await fetch(`https://127.0.0.1:${ports.only12}/outside`)).text();
    const [a, b] = await Promise.all([
      tlsVersionsSeenDuring(async () => {
        await (await fetch(`https://127.0.0.1:${ports.only12}/a`)).text();
      }),
      tlsVersionsSeenDuring(async () => {
        await (await floored(`https://graph.microsoft.com:${ports.current}/b`)).text();
      }),
    ]);
    expect(a.tls).toEqual([{ host: '127.0.0.1', version: 'TLSv1.2' }]);
    expect(b.tls).toEqual([{ host: 'graph.microsoft.com', version: 'TLSv1.3' }]);
  });

  it('takes what a client that opens its own socket notes', async () => {
    const { tls } = await tlsVersionsSeenDuring(async () => {
      const socket = await new Promise<ReturnType<typeof connect>>((resolve, reject) => {
        const s = connect({ host: '127.0.0.1', port: ports.only12, servername: 'graph.microsoft.com' }, () => resolve(s));
        s.once('error', reject);
      });
      noteTlsVersion('imap.example.org', socket);
      socket.end();
      noteTlsVersion('mail.example.org', { getProtocol: undefined });
    });
    expect(tls).toEqual([
      { host: 'imap.example.org', version: 'TLSv1.2' },
      { host: 'mail.example.org', version: null },
    ]);
  });
});
