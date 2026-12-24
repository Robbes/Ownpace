// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TEST THAT SAYS ITS TLS VERSION (workplan 0185 T2; ADR-0037 decision 5:
 * the negotiated version surfaced in connection checks).
 *
 * Every door that tests a connection answers `tls`: each host its
 * connections reached and the version they used, the probe's and the
 * qualification's together, for every kind of server, a customer's own
 * included. Through the real doors, the real probe and the real qualifier,
 * against a Nextcloud on this machine that speaks TLS 1.2 only, which a
 * customer's server may: it keeps the default floor and is reported as it is.
 *
 * Mocked as `a-probe-that-does-not-read-aloud.unit.test.ts` mocks: the
 * organisation is open, the caller is signed in, and every database call
 * answers with the stored row.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { SecretStore } from '@openmig/core/secret-store';
import { aCertificateFor, trustForThisProcess } from '../../../../packages/shared/src/__testing__/a-certificate-for-a-test.ts';

process.env.SECRET_ENCRYPTION_KEY ??=
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const h = vi.hoisted(() => ({ row: {} as Record<string, unknown> }));

vi.mock('../closed-organisation.ts', () => ({
  refusedAsClosed: async () => false,
  closedOrganisation: async () => null,
}));

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  const { Pool } = await import('pg');
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: 'a-tenant', userId: 'a-user', userRole: 'owner' });
      next();
    },
    withTenantDb: vi.fn(async () => [h.row]),
    getDbPool: () => new Pool(),
  };
});

// A pool whose every query answers nothing: no door here reads through it for
// what this file holds.
vi.mock('pg', () => ({
  Pool: class {
    // Listened to for a connection it loses (`resilientPool`); this one loses none.
    on() {}
    async connect() {
      return { query: async () => ({ rows: [] }), release() {} };
    }
    async query() {
      return { rows: [] };
    }
    async end() {}
  },
}));

const { default: connectionRoutes } = await import('./connections.ts');
const { default: migrationRoutes } = await import('./migrations/index.ts');
const { resetProbeTestLimit } = await import('../probe-limit.ts');

const app = express();
app.use(express.json());
app.use('/api/connections', connectionRoutes);
app.use('/api/migrations', migrationRoutes);

const { cert, key } = aCertificateFor(['127.0.0.1']);
let untrust: () => void;
let server: Server;
let base = '';
const CREDS = { username: 'u', password: 'p' };

beforeAll(async () => {
  untrust = trustForThisProcess(cert);
  server = createServer({ cert, key, maxVersion: 'TLSv1.2' }, (_request, response) => {
    response.statusCode = 401;
    response.end();
  });
  const port = await new Promise<number>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)),
  );
  base = `https://127.0.0.1:${port}/remote.php/dav`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
  untrust();
});

beforeEach(() => {
  resetProbeTestLimit();
  h.row = {
    id: '6f0c0178-0000-4000-8000-00000000c185',
    tenantId: 'a-tenant',
    role: 'target',
    kind: 'nextcloud',
    displayName: 'their own Nextcloud',
    config: { url: base },
    secretRef: JSON.stringify(SecretStore.encryptCredentials(CREDS).encrypted),
  };
});

describe('a Test that says its TLS version (workplan 0185 T2)', () => {
  const SEEN = [{ host: '127.0.0.1', version: 'TLSv1.2' }];

  it('POST /api/migrations/test-connection answers it', async () => {
    const answer = await request(app)
      .post('/api/migrations/test-connection')
      .send({ side: 'target', targetType: 'nextcloud', targetConfig: { url: base, ...CREDS } });
    expect(answer.status).toBe(200);
    expect(answer.body.tls).toEqual(SEEN);
  });

  it('POST /api/connections answers it', async () => {
    const answer = await request(app)
      .post('/api/connections')
      .send({ role: 'target', type: 'nextcloud', displayName: 'theirs', values: { url: base, ...CREDS } });
    expect(answer.body.tls).toEqual(SEEN);
  });

  it('POST /api/connections/:id/test answers it', async () => {
    const answer = await request(app).post(`/api/connections/${String(h.row.id)}/test`).send({});
    expect(answer.status).toBe(200);
    expect(answer.body.tls).toEqual(SEEN);
  });

  it('PUT /api/connections/:id/credentials answers it', async () => {
    const answer = await request(app)
      .put(`/api/connections/${String(h.row.id)}/credentials`)
      .send({ values: { url: base, ...CREDS } });
    expect(answer.body.tls).toEqual(SEEN);
  });

  it('is in the description of every door that answers it', () => {
    type Doc = { paths: Record<string, Record<string, { responses: Record<string, { content?: Record<string, { schema?: { properties?: Record<string, unknown> } }> }> }>> };
    const doc = parse(readFileSync(new URL('../../docs/openapi.yaml', import.meta.url), 'utf8')) as Doc;
    const tlsOf = (path: string, method: string, status: string): unknown =>
      doc.paths[path]?.[method]?.responses[status]?.content?.['application/json']?.schema?.properties?.['tls'];
    const ref = { $ref: '#/components/schemas/TlsVersionsSeen' };
    expect(tlsOf('/api/migrations/test-connection', 'post', '200')).toEqual(ref);
    expect(tlsOf('/api/connections', 'post', '201')).toEqual(ref);
    expect(tlsOf('/api/connections/{id}/test', 'post', '200')).toEqual(ref);
    expect(tlsOf('/api/connections/{id}/credentials', 'put', '200')).toEqual(ref);
  });
});
