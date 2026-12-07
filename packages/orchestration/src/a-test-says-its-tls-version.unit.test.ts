// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A Test says the TLS version it used, and a provider below TLS 1.3 is
 * refused in both languages (workplan 0185 T2; ADR-0037 decision 5).
 *
 * Every probe runs under `withProbeDeadline`, and so every door that tests a
 * connection answers `tls`: each host the probe's connections reached and the
 * version they used, for every kind of server, the customers' own included,
 * and for a probe that ran out of time, what it had reached by then. A probe
 * a named provider refused for its TLS version answers our sentence, with
 * its Dutch, rather than the provider's words or a network fault.
 */
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TlsOlderThanWeAccept } from '@openmig/shared';
import { aCertificateFor, trustForThisProcess } from '../../shared/src/__testing__/a-certificate-for-a-test.ts';
import { probeSourceConnection, probeTargetConnection, withProbeDeadline } from './probe-connection.ts';

const { cert, key } = aCertificateFor(['127.0.0.1']);
let untrust: () => void;
let server: Server;
let port: number;

beforeAll(async () => {
  untrust = trustForThisProcess(cert);
  // A JMAP server that speaks TLS 1.2 only: a customer's own, which keeps the default floor.
  server = createServer({ cert, key, maxVersion: 'TLSv1.2' }, (request, response) => {
    if (request.url?.startsWith('/slow')) return;
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ capabilities: { 'urn:ietf:params:jmap:core': {} }, accounts: {}, apiUrl: '/api' }));
  });
  port = await new Promise<number>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)),
  );
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
  untrust();
});

describe('a Test says its TLS version (workplan 0185 T2)', () => {
  it("answers the version a customer's own server used", async () => {
    const result = await probeTargetConnection('jmap', { baseUrl: `https://127.0.0.1:${port}` }, { username: 'u', password: 'p' });
    expect(result.tls).toEqual([{ host: '127.0.0.1', version: 'TLSv1.2' }]);
  });

  it('answers what it had reached when it ran out of time', async () => {
    const result = await withProbeDeadline(async () => {
      await (await fetch(`https://127.0.0.1:${port}/first`)).text();
      await fetch(`https://127.0.0.1:${port}/slow`);
      return { ok: true, detail: 'never', outcome: { code: 'connectedSession' } };
    }, 300);
    expect(result.ok).toBe(false);
    expect(result.outcome.code).toBe('timedOut');
    expect(result.tls).toEqual([{ host: '127.0.0.1', version: 'TLSv1.2' }]);
  });

  it('refuses a named provider below TLS 1.3 in our sentence, in English and Dutch, however deep it was wrapped', async () => {
    const refusal = new TlsOlderThanWeAccept('Google', 'oauth2.googleapis.com');
    for (const thrown of [refusal, new Error('The token endpoint could not be reached', { cause: refusal })]) {
      const result = await withProbeDeadline(() => Promise.reject(thrown));
      expect(result).toMatchObject({
        ok: false,
        reason: "Google's connection is older than we accept (below TLS 1.3), so nothing was sent.",
        outcome: {
          code: 'tlsOlderThanWeAccept',
          provider: 'Google',
          reason: "Google's connection is older than we accept (below TLS 1.3), so nothing was sent.",
          reasonNl:
            'De verbinding van Google is ouder dan wij accepteren (lager dan TLS 1.3), dus er is niets verzonden.',
        },
        tls: [],
      });
    }
  });

  describe("when a sign-in account's grant is read", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    /** Node's `fetch` refusing as the floor refuses: our refusal under `fetch failed`. */
    function refusedBelowTheFloor(provider: 'Microsoft' | 'Google', host: string): void {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new TypeError('fetch failed', { cause: new TlsOlderThanWeAccept(provider, host) });
        }),
      );
    }

    it('answers Microsoft below TLS 1.3 in both languages, not as a token exchange that failed', async () => {
      refusedBelowTheFloor('Microsoft', 'login.microsoftonline.com');
      const result = await probeSourceConnection(
        'microsoft',
        { user: 'someone@contoso.example' },
        { clientId: 'c', clientSecret: 's', refreshToken: 'r' },
        { microsoftTokenEndpoint: 'https://login.microsoftonline.com/organizations/oauth2/v2.0/token' },
      );
      expect(result.outcome).toMatchObject({ code: 'tlsOlderThanWeAccept', provider: 'Microsoft' });
    });

    it('answers Google below TLS 1.3 in both languages', async () => {
      refusedBelowTheFloor('Google', 'oauth2.googleapis.com');
      const result = await probeSourceConnection(
        'google',
        { user: 'someone@example.org' },
        { clientId: 'c', clientSecret: 's', refreshToken: 'r' },
        { googleTokenEndpoint: 'https://oauth2.googleapis.com/token' },
      );
      expect(result.outcome).toMatchObject({ code: 'tlsOlderThanWeAccept', provider: 'Google' });
    });
  });
});
