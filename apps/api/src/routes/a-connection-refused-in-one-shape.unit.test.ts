// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE CONNECTIONS' DOORS REFUSE IN THE ONE SHAPE (workplan 0182 T3).
 *
 * Every refusal of `/api/connections` answers `{ error, message }`, with
 * `messageNl` where the server has the Dutch and a door's own fields beside
 * them: `error` a code, `message` the sentence it said before as `reason`, or
 * as `message` beside the status's name. Through the real router, with the
 * database stood in for, this holds the refusals no other test of a door
 * holds whole:
 *
 * - a request with no organisation on it, at each of the six doors: the code
 *   is `not_signed_in`, as the migrations' routes say it, no longer the
 *   status's name;
 * - a body the add door or a rotation cannot read, and a kind this product
 *   does not connect to;
 * - a value of the wrong shape, with the field at fault beside the sentence;
 * - a connection this organisation does not have, at the Test, a rotation and
 *   a delete: `connection_not_found`, the code an id that is no UUID is
 *   answered with too (`an-id-that-is-no-uuid.unit.test.ts`);
 * - a delete refused while a migration uses the connection: `in_use`, its
 *   sentence, and the migrations it names and counts beside it, which the
 *   Accounts page words in the reader's own language.
 *
 * The others are held where their doors are: half a client pair
 * (`connections-half-pair`), half a mail login
 * (`a-mail-login-kept-across-a-rotation`), an archive on the server
 * (`a-path-on-the-server-a-managed-pass-cannot-read`), an account saved for a
 * person (`an-account-saved-for-a-person`), one the person connected
 * themselves, in English and Dutch (`a-drive-a-person-connects-on-their-link`),
 * a tenant kept across a rotation (`a-rotation-that-kept-its-directory`), and
 * the folders' (`a-folder-a-saved-account-can-start-from`).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

/** What the stand-in for the database answers, and the organisation on the request. */
const h = vi.hoisted(() => ({ answer: undefined as unknown, tenantId: 'a-tenant' as string | undefined }));

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: h.tenantId, userId: 'a-member', userRole: 'owner' });
      next();
    },
    // Each door below reads once before it refuses, and this is what it reads.
    withTenantDb: vi.fn(async () => h.answer),
    getDbPool: () => ({}),
  };
});

const { default: connectionRoutes } = await import('./connections.ts');

const app = express();
app.use(express.json());
app.use('/api/connections', connectionRoutes);

const ID = '6f0c0178-0000-4000-8000-00000000c001';

beforeEach(() => {
  h.answer = undefined;
  h.tenantId = 'a-tenant';
});

describe('a request with no organisation on it', () => {
  const doors: ReadonlyArray<readonly [string, () => request.Test]> = [
    ['GET /api/connections', () => request(app).get('/api/connections')],
    ['POST /api/connections', () => request(app).post('/api/connections').send({})],
    ['POST /api/connections/:id/test', () => request(app).post(`/api/connections/${ID}/test`).send({})],
    ['GET /api/connections/:id/folders', () => request(app).get(`/api/connections/${ID}/folders`)],
    ['PUT /api/connections/:id/credentials', () => request(app).put(`/api/connections/${ID}/credentials`).send({ values: {} })],
    ['DELETE /api/connections/:id', () => request(app).delete(`/api/connections/${ID}`)],
  ];

  it.each(doors)('%s: 401 not_signed_in, its sentence as message', async (_door, send) => {
    h.tenantId = undefined;
    const res = await send();
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'not_signed_in', message: 'Tenant ID not found' });
  });
});

describe('a body a door cannot read', () => {
  it('the add door: 400 invalid_body, saying what to send', async () => {
    const res = await request(app).post('/api/connections').send({ role: 'source' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_body', message: 'Send { role, type, displayName, values }.' });
  });

  it('a rotation: 400 invalid_body, saying what to send', async () => {
    const res = await request(app).put(`/api/connections/${ID}/credentials`).send({});
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_body', message: 'Send { values }.' });
  });

  it('a kind this product does not connect to: 400 unknown_type, naming it', async () => {
    const res = await request(app)
      .post('/api/connections')
      .send({ role: 'target', type: 'apple', displayName: 'iCloud', values: {} });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'unknown_type', message: "'apple' is not a target this product connects to." });
  });

  it('a value of the wrong shape: 400 invalid_values, its sentence, and the field at fault beside it', async () => {
    const res = await request(app)
      .post('/api/connections')
      .send({
        role: 'target',
        type: 'imap',
        displayName: 'Mail',
        values: { host: 'imap.example.invalid', port: 'not-a-port', username: 'someone', password: 'dummy-password' },
      });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_values', message: expect.stringMatching(/^port: /), fields: ['port'] });
    expect(JSON.stringify(res.body)).not.toContain('dummy-password');
  });
});

describe('a connection this organisation does not have', () => {
  const NO_SUCH_CONNECTION = { error: 'connection_not_found', message: 'No such connection.' };

  it('a Test: 404 connection_not_found', async () => {
    h.answer = [];
    const res = await request(app).post(`/api/connections/${ID}/test`).send({});
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NO_SUCH_CONNECTION);
  });

  it('a rotation: 404 connection_not_found', async () => {
    h.answer = [];
    const res = await request(app).put(`/api/connections/${ID}/credentials`).send({ values: {} });
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NO_SUCH_CONNECTION);
  });

  it('a delete: 404 connection_not_found', async () => {
    h.answer = { status: 404 };
    const res = await request(app).delete(`/api/connections/${ID}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NO_SUCH_CONNECTION);
  });
});

describe('a delete refused while a migration uses the connection', () => {
  it('409 in_use: its sentence, and the migrations it names and counts beside it', async () => {
    h.answer = { status: 409, used: 3, names: ['Acme mail', 'Acme files'] };
    const res = await request(app).delete(`/api/connections/${ID}`);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'in_use',
      message:
        'This connection is still used by “Acme mail”, “Acme files”. Deleting it would also delete ' +
        'everything those migrations have recorded, so remove those migrations under Migrations first.',
      migrations: ['Acme mail', 'Acme files'],
      used: 3,
    });
  });

  it('409 in_use for a migration with no name: counted, and named by none', async () => {
    h.answer = { status: 409, used: 1, names: [] };
    const res = await request(app).delete(`/api/connections/${ID}`);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'in_use',
      message:
        'This connection is still used by 1 mailbox. Deleting it would also delete everything those ' +
        'migrations have recorded, so remove those migrations under Migrations first.',
      migrations: [],
      used: 1,
    });
  });
});
