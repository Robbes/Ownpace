// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The permission report in the reader's language, at the door (workplan 0144).
 *
 * `GET /api/permissions/report` takes `lang`. Only `nl` and `en` are
 * languages; nothing, or anything else, is English, the language the report
 * was first written in and the one every other caller (the smoke script, an
 * operator's curl) still reads. Anything else is English rather than a 400:
 * a report a reader cannot choose the words of is still the report, and
 * refusing it would hold back the one document that warns about cutover.
 *
 * Through the real route, the real inventory pass and the real renderer, with
 * an organisation that has no stored connection: every section is then a
 * stated blind spot, which is enough to read the document's language.
 *
 * And the one request it refuses whatever the language: one that names no
 * mailbox, neither by address nor by migration. A 400, which the spec
 * documents with the body the route sends (0162 T1's re-review: it was
 * missing from `openapi.yaml`).
 */

import { describe, it, expect, vi } from 'vitest';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { specChecker } from '../__tests__/doors-that-start-work.ts';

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
      // A member of their own per request, so no case spends another's tests.
      Object.assign(req, { tenantId: 'a-tenant', userId: `member-${Math.random()}`, userRole: 'owner' });
      next();
    },
    withTenantDb: vi.fn(async () => []),
    getDbPool: () => new Pool(),
  };
});

// No stored connection of any kind: every lookup answers nothing.
vi.mock('pg', () => ({
  Pool: class {
    // Listened to for a connection it loses (`resilientPool`); this one loses none.
    on() {}
    async connect() {
      return { query: async () => ({ rows: [] }), release() {} };
    }
    async end() {}
  },
}));

const { default: permissionRoutes } = await import('./permissions.ts');

const app = express();
app.use('/api/permissions', permissionRoutes);

const report = (query: string) => request(app).get(`/api/permissions/report?mailbox=pat@example.test${query}`);

describe('GET /api/permissions/report?lang=', () => {
  it('is English when no language is asked for', async () => {
    const res = await report('');
    expect(res.status).toBe(200);
    expect(res.text).toContain('# Who can see what, and what happens to it');
    expect(res.text).toContain('### Who else had access to the mailbox');
  });

  it('is English when English is asked for', async () => {
    const res = await report('&lang=en');
    expect(res.status).toBe(200);
    expect(res.text).toContain('# Who can see what, and what happens to it');
  });

  it('is Dutch when Dutch is asked for', async () => {
    const res = await report('&lang=nl');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/markdown');
    expect(res.text).toContain('# Wie kan wat zien, en wat gebeurt ermee');
    expect(res.text).toContain('## Lees dit eerst: wat NIET is gelezen');
    expect(res.text).toContain('### Wie verder toegang had tot het postvak');
    expect(res.text).not.toContain('Who can see what');
    // Each blind spot of a source with no reader of its own has its Dutch
    // (#1605), so nothing English is left, and no note says there is.
    expect(res.text).toContain('Wie hier toegang heeft, is niet gelezen');
    expect(res.text).not.toContain('Who has access here was not read');
    expect(res.text).not.toContain('staat nog in het Engels');
    // The address asked about is a value, and stays as it was typed.
    expect(res.text).toContain('pat@example.test');
  });

  it.each(['fr', 'NL', 'nl-NL', ''])('is English for lang=%s, never a refusal', async (lang) => {
    const res = await report(`&lang=${lang}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('# Who can see what, and what happens to it');
  });
});

describe('GET /api/permissions/report that names no mailbox', () => {
  const CHECKER = specChecker(join(import.meta.dirname, '..', '..', 'docs', 'openapi.yaml'));
  const REPORT = {
    name: 'the permission report',
    method: 'get',
    path: '/api/permissions/report',
    spec: '/api/permissions/report',
    accepted: 200,
  } as const;

  it.each(['', '?mailbox=', '?mailbox=%20%20', '?mappingId=', '?mailbox=&mappingId=%20&lang=nl'])(
    '%s: 400, with the body the spec documents',
    async (query) => {
      const res = await request(app).get(`/api/permissions/report${query}`);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        // The appliance's code for the same refusal (workplan 0182 T3).
        error: 'missing_mailbox',
        message:
          'a mailbox is required: GET /api/permissions/report?mailbox=someone@example.com ' +
          '(or ?mappingId=… to resolve it from a migration)',
      });
      const { schema } = CHECKER.responseSchema(REPORT, '400');
      expect(CHECKER.satisfies(schema, res.body)).toBe(true);
    },
  );
});
