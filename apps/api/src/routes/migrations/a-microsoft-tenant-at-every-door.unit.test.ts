// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MICROSOFT TENANT ID IS REFUSED AT EVERY DOOR IT COMES IN BY, BEFORE IT IS
 * KEPT (alpha.27; the owner, 2026-12-01, on checking it against its form:
 * *"1 yes"*).
 *
 * The address a token is asked at already takes a tenant only in one of the
 * three forms Microsoft takes (`a-microsoft-tenant-in-one-path-segment`): a
 * GUID, a domain name, or `common`, `organizations` or `consumers`. That
 * refusal comes at the first sync, hours after the value was typed. So each
 * door that KEEPS a tenant refuses a malformed one itself, with the same
 * sentence (`MICROSOFT_TENANT_FORMS`), before anything is stored:
 *
 * - the create door, `POST /api/migrations`, with `PUT` and the Test of one
 *   side: `sourceConfig.tenantId` of a `graph`, `oauth2` or `microsoft`
 *   source;
 * - the connections door, `POST /api/connections` and a rotation, which check
 *   a kind's values against the create door's own `sourceConfig` object
 *   (`configShapeFor`);
 * - a consent's choice, `POST /api/migrations/microsoft/authorize`: the tenant
 *   a caller sends with their own pair, and the deployment's
 *   `MICROSOFT_OAUTH_TENANT` when the deployment's pair answers;
 * - an appliance's mapping file and the worker's `--config`:
 *   `source.tenantId` (`parseMappingConfig`).
 *
 * And where a tenant is only read, a directory read (the appliance's and the
 * managed edition's detectors, the permission report, the worker's
 * `check-access`) answers with the same sentence before it asks Microsoft
 * anything (`directoryAvailability`).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import request from 'supertest';

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: 'a-tenant', userId: 'a-user', userRole: 'owner' });
      next();
    },
  };
});

const { MICROSOFT_TENANT_FORMS, parseMappingConfig, resolveMicrosoftClient } = await import('@openmig/shared');
const { directoryAvailability } = await import('@openmig/connectors');
const { CreateMappingBase, CreateMappingSchema, UpdateMappingSchema } = await import('./index.ts');
const { default: microsoftOauthRoutes } = await import('./microsoft-oauth-routes.ts');

const HERE = dirname(fileURLToPath(import.meta.url));

/** Three that are none of the forms: a path, one label, and an IPv4 address. */
const MALFORMED = ['evil.example/oauth2/v2.0/token', 'contoso-tenant', '10.0.0.1'] as const;

const WATCHED = ['API_URL', 'WEB_URL', 'MICROSOFT_OAUTH_CLIENT_ID', 'MICROSOFT_OAUTH_CLIENT_SECRET', 'MICROSOFT_OAUTH_TENANT'] as const;
const before = Object.fromEntries(WATCHED.map((k) => [k, process.env[k]]));
beforeEach(() => {
  for (const k of WATCHED) delete process.env[k];
  process.env.API_URL = 'https://app.example.test';
  process.env.WEB_URL = 'https://app.example.test';
});
afterEach(() => {
  for (const k of WATCHED) {
    if (before[k] === undefined) delete process.env[k];
    else process.env[k] = before[k];
  }
});

/** A create body for a Microsoft source with its own registration, to a JMAP mailbox. */
function body(sourceType: 'graph' | 'oauth2' | 'microsoft', tenantId: string | undefined) {
  return {
    name: 'a migration',
    sourceType,
    targetType: 'jmap',
    sourceConfig: {
      username: 'mailbox@example.nl',
      clientId: 'app-id',
      clientSecret: 'shh',
      ...(sourceType === 'microsoft' ? { refreshToken: 'a-refresh-token' } : {}),
      ...(tenantId === undefined ? {} : { tenantId }),
    },
    targetConfig: { host: 'dst.example.nl', port: 443, username: 'a@example.nl', password: 'x' },
    syncConfig: { domains: ['email'] },
  };
}

const issuesOf = (schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: ReadonlyArray<{ path: PropertyKey[]; message: string }> } } }, input: unknown) => {
  const parsed = schema.safeParse(input);
  return parsed.success ? [] : parsed.error!.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
};

describe('the create door', () => {
  it.each(['graph', 'oauth2', 'microsoft'] as const)('refuses a %s source whose tenant is none of the three forms', (type) => {
    for (const tenant of MALFORMED) {
      expect(issuesOf(CreateMappingSchema, body(type, tenant)), `${type} with ${JSON.stringify(tenant)}`).toContainEqual({
        path: 'sourceConfig.tenantId',
        message: MICROSOFT_TENANT_FORMS,
      });
    }
  });

  it.each(['graph', 'oauth2', 'microsoft'] as const)('takes a %s source in each of the three forms', (type) => {
    for (const tenant of ['72f988bf-86f1-41af-91ab-2d7cd011db47', 'contoso.onmicrosoft.com', 'organizations']) {
      expect(issuesOf(CreateMappingSchema, body(type, tenant)), `${type} with ${tenant}`).toEqual([]);
    }
  });

  it('takes a Microsoft account with no tenant, or an empty one: the deployment answers for it', () => {
    expect(issuesOf(CreateMappingSchema, body('microsoft', undefined))).toEqual([]);
    expect(issuesOf(CreateMappingSchema, body('microsoft', ''))).toEqual([]);
    expect(issuesOf(CreateMappingSchema, body('microsoft', '  '))).toEqual([]);
  });

  it('reads a tenant pasted with a space around it as the tenant, as the consent and a pass do, and stores it trimmed', () => {
    const parsed = CreateMappingSchema.safeParse(body('graph', ' contoso.onmicrosoft.com '));
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.sourceConfig.tenantId).toBe('contoso.onmicrosoft.com');
  });

  it('still demands a tenant of a graph source, when only spaces were sent', () => {
    expect(issuesOf(CreateMappingSchema, body('graph', '  ')).map((i) => i.path)).toContain('sourceConfig.tenantId');
  });

  it('refuses it on a change too, and on the Test of a side', () => {
    expect(issuesOf(UpdateMappingSchema, { sourceConfig: { tenantId: 'contoso-tenant' } })).toContainEqual({
      path: 'sourceConfig.tenantId',
      message: MICROSOFT_TENANT_FORMS,
    });
    expect(issuesOf(CreateMappingBase.shape.sourceConfig.optional(), { username: 'x', tenantId: 'a/b' })).toContainEqual({
      path: 'tenantId',
      message: MICROSOFT_TENANT_FORMS,
    });
  });
});

describe('the connections door', () => {
  it('checks a kind’s values against the create door’s own source object, so it refuses the same tenant', () => {
    const route = readFileSync(join(HERE, '..', 'connections.ts'), 'utf8');
    expect(route).toMatch(/CreateMappingBase\.shape\.sourceConfig\b/);
    const shape = CreateMappingBase.shape.sourceConfig.extend({});
    for (const tenant of MALFORMED) {
      expect(issuesOf(shape, { username: 'mailbox@example.nl', tenantId: tenant })).toEqual([
        { path: 'tenantId', message: MICROSOFT_TENANT_FORMS },
      ]);
    }
    expect(issuesOf(shape, { username: 'mailbox@example.nl', tenantId: 'contoso.onmicrosoft.com' })).toEqual([]);
  });
});

describe('a consent’s choice', () => {
  it('refuses the tenant a caller sends with their own pair', () => {
    expect(resolveMicrosoftClient({ clientId: 'app-id', clientSecret: 'shh', tenantId: 'contoso-tenant' }, {})).toEqual({
      ok: false,
      error: 'invalid_microsoft_tenant',
      reason: MICROSOFT_TENANT_FORMS,
    });
  });

  it('does not read a tenant sent without a pair: the deployment’s registration answers with its own', () => {
    expect(
      resolveMicrosoftClient({ tenantId: 'contoso-tenant' }, { MICROSOFT_OAUTH_CLIENT_ID: 'app-id', MICROSOFT_OAUTH_CLIENT_SECRET: 'shh' }),
    ).toMatchObject({ ok: true, tenant: 'common' });
  });

  it('refuses the deployment’s own tenant, naming the setting', () => {
    const refused = resolveMicrosoftClient(
      {},
      { MICROSOFT_OAUTH_CLIENT_ID: 'app-id', MICROSOFT_OAUTH_CLIENT_SECRET: 'shh', MICROSOFT_OAUTH_TENANT: 'evil.example/x' },
    );
    expect(refused).toMatchObject({ ok: false, error: 'invalid_microsoft_tenant' });
    expect(refused.ok === false && refused.reason).toContain(MICROSOFT_TENANT_FORMS);
    expect(refused.ok === false && refused.reason).toContain('MICROSOFT_OAUTH_TENANT');
  });

  it('takes a caller’s own tenant in its form, and the deployment’s `common` when none is set', () => {
    expect(resolveMicrosoftClient({ clientId: 'app-id', clientSecret: 'shh', tenantId: 'contoso.onmicrosoft.com' }, {})).toMatchObject({
      ok: true,
      tenant: 'contoso.onmicrosoft.com',
    });
    expect(resolveMicrosoftClient({}, { MICROSOFT_OAUTH_CLIENT_ID: 'app-id', MICROSOFT_OAUTH_CLIENT_SECRET: 'shh' })).toMatchObject({
      ok: true,
      tenant: 'common',
    });
  });

  it('answers the start of a consent with a 400 that carries the sentence, and builds no address', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/migrations', microsoftOauthRoutes);
    const res = await request(app)
      .post('/api/migrations/microsoft/authorize')
      .send({ clientId: 'app-id', clientSecret: 'shh', tenantId: 'evil.example/oauth2/v2.0/token', domains: ['email'] });
    expect(res.status).toBe(400);
    // In the one shape (0182 T3): the sentence is `message`.
    expect(res.body).toEqual({ error: 'invalid_microsoft_tenant', message: MICROSOFT_TENANT_FORMS });
  });
});

describe('an appliance’s mapping file, and the worker’s --config', () => {
  const mapping = (source: Record<string, unknown>) => ({
    tenantId: 'tenant-1',
    mappingId: 'inbox-mail',
    source,
    target: {
      type: 'jmap',
      baseUrl: 'http://stalwart:8080',
      user: 'target@dev.local',
      auth: { kind: 'basic', passwordFromEnv: 'TARGET_PASSWORD' },
    },
    schedule: { cron: '*/15 * * * *' },
  });

  it.each(['graph-mail', 'graph-calendar', 'graph-contacts', 'graph-todo', 'graph-drive'])(
    'refuses a %s source whose tenant is none of the three forms, naming the field',
    (type) => {
      for (const tenant of MALFORMED) {
        expect(() => parseMappingConfig(mapping({ type, tenantId: tenant }))).toThrow(`source.tenantId: ${MICROSOFT_TENANT_FORMS}`);
      }
      expect(() => parseMappingConfig(mapping({ type, tenantId: 'contoso.onmicrosoft.com' }))).not.toThrow();
    },
  );

  it('refuses a Microsoft account’s own tenant the same way, and keeps taking one without', () => {
    expect(() => parseMappingConfig(mapping({ type: 'microsoft', user: 'a@example.nl', tenantId: 'contoso-tenant' }))).toThrow(
      `source.tenantId: ${MICROSOFT_TENANT_FORMS}`,
    );
    expect(() => parseMappingConfig(mapping({ type: 'microsoft', user: 'a@example.nl' }))).not.toThrow();
    expect(() => parseMappingConfig(mapping({ type: 'microsoft', user: 'a@example.nl', tenantId: '  ' }))).not.toThrow();
  });

  it('reads a padded tenant as the tenant on every source type, and still demands one of a Graph source', () => {
    const graph = parseMappingConfig(mapping({ type: 'graph-mail', tenantId: ' contoso.onmicrosoft.com ' }));
    expect((graph.source as { tenantId: string }).tenantId).toBe('contoso.onmicrosoft.com');
    const account = parseMappingConfig(mapping({ type: 'microsoft', user: 'a@example.nl', tenantId: ' contoso.onmicrosoft.com ' }));
    expect((account.source as { tenantId?: string }).tenantId).toBe('contoso.onmicrosoft.com');
    expect(() => parseMappingConfig(mapping({ type: 'graph-mail', tenantId: '  ' }))).toThrow('source.tenantId: expected a non-empty string');
  });
});

describe('where a kept tenant is only read', () => {
  it('a directory read answers with the sentence before it asks Microsoft anything', () => {
    const env = { OAUTH2_CLIENT_ID: 'app-id', OAUTH2_CLIENT_SECRET: 'shh' };
    for (const tenant of MALFORMED) {
      expect(directoryAvailability(env, tenant)).toEqual({ ok: false, reason: MICROSOFT_TENANT_FORMS });
    }
    expect(directoryAvailability(env, 'contoso.onmicrosoft.com')).toMatchObject({ ok: true });
  });
});
