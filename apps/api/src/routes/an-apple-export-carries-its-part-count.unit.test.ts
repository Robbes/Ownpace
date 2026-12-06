// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN APPLE EXPORT CARRIES ITS PART COUNT TO THE READER (workplan 0171 T2).
 *
 * T1's reader refuses a folder holding fewer `.zip` parts than the person
 * said Apple gave them (§2.3), and the shared parser reads `parts` off a
 * stored archive. Between the two stood the doors: neither the create
 * schema nor the connections door knew the word, so a count typed in the
 * form was dropped and the reader never counted. This file holds the way
 * through, door by door:
 *
 * - the create schema accepts a whole number from 1 and refuses anything
 *   else by name, rather than dropping it (dropped, a missing part passes);
 * - an archive connection stores it, in the engine's own shape;
 * - a mapping that names the next export's folder carries that export's
 *   count with it, and only with the path, as `where` travels;
 * - the connections door turns the form's text into the number, as it does
 *   a port, and refuses one that is not.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import {
  CreateMappingSchema,
  sourceConnectionConfig,
  sourceConfigOverride,
} from './migrations/index.ts';

process.env.SECRET_ENCRYPTION_KEY ??=
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

vi.mock('../closed-organisation.ts', () => ({
  refusedAsClosed: async () => false,
  closedOrganisation: async () => null,
}));

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: 'a-tenant', userId: 'a-user', userRole: 'owner' });
      next();
    },
    withTenantDb: async () => [
      {
        id: '6f0c0178-0000-4000-8000-00000000c171',
        tenantId: 'a-tenant',
        role: 'source',
        kind: 'archive',
        displayName: 'x',
        config: { type: 'archive', provider: 'apple-privacy', path: 'Exports/apple', where: 'target' },
        secretRef: '{}',
      },
    ],
    getDbPool: () => ({}),
  };
});

const probed = vi.hoisted(() => ({ configs: [] as Record<string, unknown>[] }));
vi.mock('@openmig/orchestration/probe-connection', () => ({
  probeSourceConnection: async (_kind: string, config: Record<string, unknown>) => {
    probed.configs.push(config);
    return { ok: false, reason: 'probe stubbed' };
  },
  probeTargetConnection: async () => ({ ok: false, reason: 'probe stubbed' }),
}));

const { default: connectionRoutes } = await import('./connections.ts');
const app = express();
app.use(express.json());
app.use('/api/connections', connectionRoutes);

const APPLE = {
  username: '',
  useSsl: true,
  provider: 'apple-privacy',
  path: 'Exports/apple-20261206',
  where: 'target',
} as const;

const MAPPING = {
  name: 'iCloud Drive out of Apple',
  sourceType: 'archive',
  targetType: 'webdav',
  sourceConfig: { ...APPLE },
  targetConfig: {
    host: 'cloud.example.invalid',
    port: 443,
    username: 'someone@example.invalid',
    password: 'x',
    useSsl: true,
  },
  syncConfig: { domains: ['file'] },
} as const;

function issuesFor(body: unknown): { path: string; message: string }[] {
  const r = CreateMappingSchema.safeParse(body);
  return r.success ? [] : r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

beforeEach(() => {
  probed.configs.length = 0;
});

describe('the create schema', () => {
  it('accepts a whole number of parts from 1', () => {
    for (const parts of [1, 3, 25]) {
      expect(issuesFor({ ...MAPPING, sourceConfig: { ...APPLE, parts } }), String(parts)).toEqual([]);
    }
  });

  it('refuses a count that is not one, by name', () => {
    for (const parts of [0, -1, 1.5, 'three']) {
      expect(
        issuesFor({ ...MAPPING, sourceConfig: { ...APPLE, parts } }).map((i) => i.path),
        JSON.stringify(parts),
      ).toContain('sourceConfig.parts');
    }
  });
});

describe('what is stored and carried', () => {
  it('stores the count on the archive connection, in the engine shape', () => {
    expect(
      sourceConnectionConfig({ sourceType: 'archive', sourceConfig: { ...APPLE, parts: 3 } as never }),
    ).toEqual({ type: 'archive', provider: 'apple-privacy', path: 'Exports/apple-20261206', where: 'target', parts: 3 });
  });

  it('stores none where none was given, as before', () => {
    expect(
      sourceConnectionConfig({ sourceType: 'archive', sourceConfig: { ...APPLE } as never }),
    ).not.toHaveProperty('parts');
  });

  it("carries the next export's count with its folder, and never without one", () => {
    expect(
      sourceConfigOverride({ sourceType: 'archive', sourceConfig: { ...APPLE, parts: 4 } as never }),
    ).toEqual({ path: 'Exports/apple-20261206', where: 'target', parts: 4 });
    // A count alone would count the ROW's folder against another export's parts.
    expect(
      sourceConfigOverride({ sourceType: 'archive', sourceConfig: { ...APPLE, path: '', parts: 4 } as never }),
    ).toEqual({});
  });
});

describe('the connections door', () => {
  const body = (parts: string) => ({
    role: 'source',
    type: 'archive',
    displayName: 'Apple export',
    values: { provider: 'apple-privacy', path: 'Exports/apple-20261206', where: 'target', parts },
  });

  it('turns the typed count into the number the reader counts against', async () => {
    const res = await request(app).post('/api/connections').send(body('3'));
    expect(res.body.error, JSON.stringify(res.body)).not.toBe('invalid_values');
    expect(probed.configs.at(-1)).toMatchObject({ provider: 'apple-privacy', parts: 3 });
  });

  it('refuses a count that is not a whole number, naming the field', async () => {
    const res = await request(app).post('/api/connections').send(body('two'));
    expect(res.status).toBe(400);
    expect(res.body.fields).toEqual(['parts']);
    expect(probed.configs).toEqual([]);
  });

  it('passes a typed count through the rotation door’s shape check, which keeps the stored config', async () => {
    // A rotation replaces a secret, never where a migration reads (the door's
    // own rule), so the count is checked as a number and not stored there.
    const res = await request(app)
      .put('/api/connections/6f0c0178-0000-4000-8000-00000000c171/credentials')
      .send({ values: { provider: 'apple-privacy', path: 'Exports/apple-20261206', where: 'target', parts: '2' } });
    expect(res.body.error, JSON.stringify(res.body)).not.toBe('invalid_values');
    expect(probed.configs.at(-1)).not.toHaveProperty('parts');
  });
});
