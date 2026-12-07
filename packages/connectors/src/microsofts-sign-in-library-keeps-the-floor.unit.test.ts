// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Microsoft's sign-in library keeps the TLS floor (workplan 0185 T2).
 *
 * msal-node 7 talks to Microsoft through Node's own `fetch` and offers no
 * agent options any more; what it offers is `system.networkClient`. Ours
 * sends through `flooredFetch`, so its sign-in is held to TLS 1.3 as every
 * other request to Microsoft is. Proved against a server on this machine that
 * speaks TLS 1.2 only, and one with Node's defaults.
 */
import { createServer, type Server } from 'node:https';
import type { AddressInfo, LookupFunction } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TlsOlderThanWeAccept } from '@openmig/shared';
import { flooredFetchThrough, tlsFloorDispatcher } from '@openmig/shared/tls-floor';
import { aCertificateFor, trustForThisProcess } from '../../shared/src/__testing__/a-certificate-for-a-test.ts';
import { FLOORED_MSAL_NETWORK_CLIENT, msalNetworkClient } from './msal-network-client.ts';

const captured: Array<Record<string, unknown>> = [];
vi.mock('@azure/msal-node', () => {
  class ConfidentialClientApplication {
    constructor(config: Record<string, unknown>) {
      captured.push(config);
    }
    acquireTokenByClientCredential(): Promise<unknown> {
      return Promise.resolve({ accessToken: 'a', expiresOn: new Date(Date.now() + 3_600_000), scopes: [], tokenType: 'Bearer' });
    }
  }
  class PublicClientApplication {
    constructor(config: Record<string, unknown>) {
      captured.push(config);
    }
    acquireTokenByUsernamePassword(): Promise<unknown> {
      return Promise.resolve({ accessToken: 'a', expiresOn: new Date(Date.now() + 3_600_000), scopes: [], tokenType: 'Bearer' });
    }
  }
  return { ConfidentialClientApplication, PublicClientApplication };
});

const { cert, key } = aCertificateFor(['login.microsoftonline.com']);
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
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ method: request.method, answered: true }));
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

describe("Microsoft's sign-in library keeps the TLS floor (workplan 0185 T2)", () => {
  const client = msalNetworkClient(flooredFetchThrough(() => tlsFloorDispatcher({ lookup: toThisMachine })));

  it('refuses a sign-in host that offers only TLS 1.2, in our sentence', async () => {
    const refused = await client
      .sendPostRequestAsync(`https://login.microsoftonline.com:${only12.port}/common/oauth2/v2.0/token`, { body: 'a=b' })
      .then(
        () => undefined,
        (error: unknown) => error,
      );
    expect(refused).toBeInstanceOf(TlsOlderThanWeAccept);
  });

  it('answers as msal expects, headers, JSON body and status, over TLS 1.3', async () => {
    const answer = await client.sendGetRequestAsync<{ method: string }>(
      `https://login.microsoftonline.com:${current.port}/common/discovery/instance`,
      { headers: { accept: 'application/json' } },
    );
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({ method: 'GET', answered: true });
    expect(answer.headers['content-type']).toBe('application/json');
    const posted = await client.sendPostRequestAsync<{ method: string }>(
      `https://login.microsoftonline.com:${current.port}/common/oauth2/v2.0/token`,
      { body: 'a=b', headers: { 'content-type': 'application/x-www-form-urlencoded' } },
    );
    expect(posted.body.method).toBe('POST');
  });

  it("is the client the token provider hands both of msal's applications", async () => {
    const { MsalTokenProvider } = await import('./token-provider.ts');
    captured.length = 0;
    const tokenEndpoint = 'https://login.microsoftonline.com/t/oauth2/v2.0/token';
    const scope = 'https://graph.microsoft.com/.default';
    await new MsalTokenProvider({ tokenEndpoint, clientId: 'c', clientSecret: 's', tenantId: 'common', scope }).getToken();
    await new MsalTokenProvider({ tokenEndpoint, clientId: 'c', tenantId: 'common', username: 'u', password: 'p', scope }).getToken();
    expect(captured).toHaveLength(2);
    for (const config of captured) {
      expect((config['system'] as { networkClient?: unknown } | undefined)?.networkClient).toBe(FLOORED_MSAL_NETWORK_CLIENT);
    }
  });
});
