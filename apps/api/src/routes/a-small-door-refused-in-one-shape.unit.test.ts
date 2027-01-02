// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE SMALLER DOORS, REFUSED IN THE ONE SHAPE (workplan 0182 T3, group 4).
 *
 * The decision queue, the people, the permission report, the setup checklist,
 * `/api/me`, the platform hold, the invitations, the access queue, the
 * address changes, the shared addresses and the attention list each refused a
 * request with no organisation or no subject on it as `{ error:
 * 'Unauthorized', message }`, a status's name where a code belongs. The
 * decision queue refused a query or a body that failed its schema as `{
 * error: 'Validation error', details }`, with no sentence; the hold a subject
 * who is no operator, and a lift with no hold open, as `Not found`; an
 * invitation that is not there as `Not Found`; and the access queue a state it
 * does not have as `Bad request`.
 *
 * Through the one writer each says a code and the sentence it always said:
 * `not_signed_in`; `invalid_query` and `invalid_body`, the issues' sentences as
 * `message` and the issues as `details`; `hold_not_found` for a lift with no
 * hold open; `invitation_not_found`; and `invalid_query` for the state. A hold
 * asked for by somebody who is no operator is a door that is not there to
 * them, so it answers as an address with nothing at it does: `route_not_found`,
 * *There is nothing at this address.*
 *
 * Sign-in is stood in for, so a 401 met here is each door's own: a request
 * sign-in let through with nothing on it. The hold's doors run over a real
 * (in-process) ledger, both chains applied, because the database is what
 * decides who may hold the platform.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import type { InvitationAnswer } from '../middleware/auth.ts';

// UUID family 0182d400-…, unused elsewhere in the repo.
const P = '0182d400-e29b-41d4-a716-4466554400';
const ORG = `${P}01`;
const DECISION = `${P}11`;
const ACCESS_REQUEST = `${P}21`;

const OPERATOR = 'operator-0182';
const SOMEBODY = 'somebody-0182';

let driver: LedgerDriver;
/** What sign-in put on the request: nothing, unless a case says otherwise. */
let caller: { tenantId?: string; userId?: string; userRole?: string } = {};
/** What answering an invitation finds, as `auth.ts` would. */
let answered: InvitationAnswer = 'notFound';

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  const signedIn = (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    Object.assign(req, caller);
    next();
  };
  return {
    ...actual,
    authenticate: signedIn,
    authenticateSubject: signedIn,
    requireRole: () => (_req: express.Request, _res: express.Response, next: express.NextFunction) => next(),
    getDbPool: () => driver,
    acceptInvitation: async () => answered,
    declineInvitation: async () => answered,
  };
});

const app = express();
app.use(express.json());
app.use('/api/decisions', (await import('./decisions.ts')).default);
app.use('/api/shared-addresses', (await import('./shared-addresses.ts')).default);
app.use('/api/attention', (await import('./attention.ts')).default);
app.use('/api/people', (await import('./people.ts')).default);
app.use('/api/address-changes', (await import('./address-changes.ts')).default);
app.use('/api/permissions', (await import('./permissions.ts')).default);
app.use('/api/setup', (await import('./setup.ts')).default);
app.use('/api/me', (await import('./me.ts')).default);
app.use('/api/platform-pause', (await import('./platform-pause.ts')).default);
app.use('/api/invitations', (await import('./invitations.ts')).default);
app.use('/api/access-requests', (await import('./access-requests.ts')).default);

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql(`INSERT INTO platform_operator (user_id, email) VALUES ($1, 'operator@example.invalid')`, [OPERATOR]);
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(() => {
  caller = {};
  answered = 'notFound';
});

const send = (method: 'get' | 'post' | 'put' | 'delete', path: string) => request(app)[method](path).send({});

const NO_ORGANISATION = 'Tenant ID not found in authentication context';
const NO_SUBJECT = 'No subject on this request';

describe("each door's own 401, for a request sign-in let through with nothing on it", () => {
  it.each([
    ['get', '/api/decisions', NO_ORGANISATION],
    ['post', `/api/decisions/${DECISION}/resolve`, NO_ORGANISATION],
    ['post', `/api/decisions/${DECISION}/dismiss`, NO_ORGANISATION],
    ['get', '/api/decisions/presets', NO_ORGANISATION],
    ['put', '/api/decisions/presets/new_mailbox', NO_ORGANISATION],
    ['get', '/api/shared-addresses', NO_ORGANISATION],
    ['get', '/api/shared-addresses/runbook', NO_ORGANISATION],
    ['get', '/api/attention', NO_ORGANISATION],
    ['get', '/api/people', NO_ORGANISATION],
    ['get', '/api/address-changes', NO_ORGANISATION],
    ['put', '/api/address-changes/pat%40example.org', NO_ORGANISATION],
    ['post', '/api/address-changes', 'Authentication required'],
    ['delete', '/api/address-changes/pat%40example.org', 'Authentication required'],
    ['get', '/api/permissions/report?mailbox=pat@example.test', 'Tenant ID not found'],
    ['get', '/api/setup/source/dropbox', 'Tenant ID not found'],
    ['put', '/api/setup/source/dropbox/consent', 'Tenant ID not found'],
    ['get', '/api/me', NO_SUBJECT],
    ['post', '/api/me/acceptance', 'No organisation or subject on this request'],
    ['get', '/api/platform-pause', NO_SUBJECT],
    ['get', '/api/platform-pause/history', NO_SUBJECT],
    ['post', '/api/platform-pause', NO_SUBJECT],
    ['delete', '/api/platform-pause', NO_SUBJECT],
    ['post', `/api/invitations/${ORG}/accept`, NO_SUBJECT],
    ['post', `/api/invitations/${ORG}/decline`, NO_SUBJECT],
    ['get', '/api/access-requests', NO_SUBJECT],
    ['post', `/api/access-requests/${ACCESS_REQUEST}/grant`, NO_SUBJECT],
    ['post', `/api/access-requests/${ACCESS_REQUEST}/decline`, NO_SUBJECT],
  ] as const)('%s %s: 401 not_signed_in', async (method, path, message) => {
    const res = await send(method, path);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'not_signed_in', message });
  });
});

describe('the decision queue: a query or a body its schema refuses', () => {
  const owner = () => {
    caller = { tenantId: ORG, userId: 'owner', userRole: 'owner' };
  };

  it('a status the queue does not have: 400 invalid_query, its issues summed up', async () => {
    owner();
    const res = await request(app).get('/api/decisions?status=sometimes');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('invalid_query');
    expect(res.body.details[0].path).toEqual(['status']);
    expect(res.body.message).toBe((res.body.details as Array<{ message: string }>).map((d) => d.message).join(' '));
  });

  it('an answer with no resolution: 400 invalid_body', async () => {
    owner();
    const res = await request(app).post(`/api/decisions/${DECISION}/resolve`).send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('invalid_body');
    expect(res.body.details[0].path).toEqual(['resolution']);
    expect(typeof res.body.message).toBe('string');
  });

  it('a standing answer that is neither auto nor ask: 400 invalid_body', async () => {
    owner();
    const res = await request(app).put('/api/decisions/presets/new_mailbox').send({ action: 'never' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('invalid_body');
    expect(res.body.details[0].path).toEqual(['action']);
  });

  // One was kept under any word, and answered nothing. A very long one could not be kept, and was a fault of ours (0178 T7).
  it.each(['somebody', 'constructor', 'x'.repeat(5_000)])('a standing answer for a kind of question that there is not: 400 unknown_category', async (word) => {
    owner();
    const res = await request(app).put(`/api/decisions/presets/${word}`).send({ action: 'auto' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'unknown_category', message: expect.stringContaining('One of new_mailbox, deleted_mailbox') });
  });
});

describe('the platform hold: the database decides who may hold it', () => {
  it('a hold asked for by somebody who is no operator: 404, a door that is not there, and nothing written', async () => {
    caller = { userId: SOMEBODY };
    const res = await request(app).post('/api/platform-pause').send({ message: 'mine now' });
    expect(res.status).toBe(404);
    // The operator's door hides from everybody else: answered as an address
    // with nothing at it, in the code and the sentence the API's catch-all says.
    expect(res.body).toEqual({ error: 'route_not_found', message: 'There is nothing at this address.' });
    expect(await sql('SELECT 1 FROM platform_pause')).toEqual([]);
  });

  it('a message that is not text: 400 invalid_body, before anything is written', async () => {
    caller = { userId: OPERATOR };
    const res = await request(app).post('/api/platform-pause').send({ message: 42 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_body', message: 'message must be a string when it is given' });
    expect(await sql('SELECT 1 FROM platform_pause')).toEqual([]);
  });

  it('a lift with no hold open: 404 hold_not_found', async () => {
    caller = { userId: OPERATOR };
    const res = await request(app).delete('/api/platform-pause');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'hold_not_found', message: 'No hold is open' });
  });
});

describe('an invitation, and the access queue', () => {
  it('an invitation that is not there, or not theirs: 404 invitation_not_found', async () => {
    caller = { userId: SOMEBODY };
    for (const answer of ['accept', 'decline']) {
      const res = await request(app).post(`/api/invitations/${ORG}/${answer}`).send({});
      expect(res.status, answer).toBe(404);
      expect(res.body, answer).toEqual({
        error: 'invitation_not_found',
        message: 'No open invitation for you at that organisation.',
        messageNl: 'Er staat voor u geen uitnodiging open bij die organisatie.',
      });
    }
  });

  it('a state the queue does not have: 400 invalid_query, naming it', async () => {
    caller = { userId: OPERATOR };
    const res = await request(app).get('/api/access-requests?state=pending');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'invalid_query',
      message: 'state must be one of open, granted, declined — not "pending".',
    });
  });
});
