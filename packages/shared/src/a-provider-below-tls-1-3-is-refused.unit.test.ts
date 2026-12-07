// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A provider below TLS 1.3 is refused (workplan 0185 T2, ADR-0037 decision 5).
 *
 * Two servers on this machine with one certificate: one that speaks TLS 1.2
 * only, and one with Node's defaults (TLS 1.3). Each answers with the version
 * its side of the connection used. A provider's name reaches them through a
 * lookup the test hands the floor's dispatcher, and through the reachable-host
 * rule's own resolver for `tenantFetch`; the certificate is trusted for this
 * process only (`__testing__/a-certificate-for-a-test.ts`).
 *
 * What holds: a named provider's host refuses the 1.2 server, in our
 * sentence, and takes the 1.3 one; any other host still takes TLS 1.2, through
 * the same dispatcher, through Node's own `fetch`, and through `tenantFetch`
 * with the rule on or off.
 */
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import type { LookupFunction } from 'node:net';
import type { TLSSocket } from 'node:tls';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aCertificateFor, trustForThisProcess } from './__testing__/a-certificate-for-a-test.ts';
import { refuseInternalAddresses, tenantFetch } from './reachable-host.ts';
import { flooredFetch, flooredFetchThrough, tlsFloorDispatcher } from './tls-floor.ts';
import { TlsOlderThanWeAccept } from './tls-floor-hosts.ts';

const { cert, key } = aCertificateFor(['graph.microsoft.com', 'api.dropboxapi.com', 'dav.example.org', '127.0.0.1']);

/** Every name to this machine, as the test's lookup. */
const toThisMachine: LookupFunction = (_host, options, callback) => {
  if ((options as { all?: boolean }).all) {
    (callback as (e: null, a: Array<{ address: string; family: number }>) => void)(null, [
      { address: '127.0.0.1', family: 4 },
    ]);
  } else {
    callback(null, '127.0.0.1', 4);
  }
};

function serve(maxVersion?: 'TLSv1.2'): Promise<{ server: Server; port: number }> {
  const server = createServer({ cert, key, ...(maxVersion ? { maxVersion } : {}) }, (request, response) => {
    response.end((request.socket as TLSSocket).getProtocol() ?? 'none');
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve({ server, port: (server.address() as AddressInfo).port })),
  );
}

let untrust: () => void;
let only12: { server: Server; port: number };
let current: { server: Server; port: number };

beforeAll(async () => {
  untrust = trustForThisProcess(cert);
  only12 = await serve('TLSv1.2');
  current = await serve();
});

afterAll(() => {
  only12.server.close();
  current.server.close();
  untrust();
});

describe('a provider below TLS 1.3 is refused (workplan 0185 T2)', () => {
  const floored = flooredFetchThrough(() => tlsFloorDispatcher({ lookup: toThisMachine }));

  it("refuses a named provider's host that offers only TLS 1.2, in our sentence", async () => {
    const refused = await floored(`https://graph.microsoft.com:${only12.port}/`).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(refused).toBeInstanceOf(TlsOlderThanWeAccept);
    expect((refused as TlsOlderThanWeAccept).provider).toBe('Microsoft');
    expect((refused as TlsOlderThanWeAccept).host).toBe('graph.microsoft.com');
    expect((refused as Error).message).toBe(
      "Microsoft's connection is older than we accept (below TLS 1.3), so nothing was sent.",
    );
  });

  it("takes a named provider's host that speaks TLS 1.3", async () => {
    const response = await floored(`https://api.dropboxapi.com:${current.port}/`);
    expect(await response.text()).toBe('TLSv1.3');
  });

  it('still takes TLS 1.2 from any other host, through the same dispatcher', async () => {
    const response = await fetch(`https://dav.example.org:${only12.port}/`, {
      dispatcher: tlsFloorDispatcher({ lookup: toThisMachine }),
    } as RequestInit);
    expect(await response.text()).toBe('TLSv1.2');
  });

  it("leaves any other host to Node's own fetch, at its default floor", async () => {
    const response = await flooredFetch(`https://127.0.0.1:${only12.port}/`);
    expect(await response.text()).toBe('TLSv1.2');
  });

  describe('tenantFetch', () => {
    it('with the rule off, takes TLS 1.2 from a host a tenant typed', async () => {
      const response = await tenantFetch(`https://127.0.0.1:${only12.port}/`);
      expect(await response.text()).toBe('TLSv1.2');
    });

    it("with the rule on, holds a named provider's host to TLS 1.3 and leaves a tenant's at 1.2", async () => {
      const off = refuseInternalAddresses({
        allow: ['graph.microsoft.com', 'dav.example.org'],
        resolve: async () => [{ address: '127.0.0.1', family: 4 }],
      });
      try {
        const refused = await tenantFetch(`https://graph.microsoft.com:${only12.port}/`).then(
          () => undefined,
          (error: unknown) => error,
        );
        expect(refused).toBeInstanceOf(TlsOlderThanWeAccept);
        const taken = await tenantFetch(`https://graph.microsoft.com:${current.port}/`);
        expect(await taken.text()).toBe('TLSv1.3');
        const tenants = await tenantFetch(`https://dav.example.org:${only12.port}/`);
        expect(await tenants.text()).toBe('TLSv1.2');
      } finally {
        off();
      }
    });
  });
});
