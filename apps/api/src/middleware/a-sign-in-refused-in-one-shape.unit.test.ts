// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE DOORS EVERY SIGNED-IN REQUEST PASSES, REFUSING IN THE ONE SHAPE
 * (workplan 0182 T3, group 5b).
 *
 * `authenticate`, `authenticateSubject`, `requireRole` and
 * `requireTenantMatch` refused with a status's name in `error`
 * (`{ error: 'Unauthorized', message: 'Token expired' }`), and the resolution
 * of several organisations with a sentence there (`Tenant required`). Each now
 * answers `error`, a code a program matches, and `message`, the sentence it
 * already said, through the one writer (`write-refusal.ts`); a door's own
 * field (`tenants`) stays beside them. A refused token says its code's own
 * sentence, *Invalid token* or *Token expired*, whichever verifier refused it:
 * never the verifier's text, which goes to the log (0182 §3). A server with
 * no verifier says so in the same shape, as a 500 whose sentence is the fix.
 *
 * Every answer is held whole (`toEqual`), so a `reason` or a status's name
 * left beside the code fails here.
 *
 * The membership refusal has a code now, `not_a_member`, the code the people
 * routes already answer for the same fact (`NOT_A_MEMBER`): the web signs a
 * dead membership out by that code, where it compared the sentence.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { NOT_A_MEMBER, log } from '@openmig/shared';
import { IN_MORE_THAN_ONE } from '../one-organisation.ts';

/** The invitations `pendingInvitations` reads, as the ledger would hand them back. */
const waiting = vi.hoisted(() => ({
  invitations: [] as Array<{ tenantId: string; name: string; role: string; invitedAt: string | null }>,
}));

// `pendingInvitations` asks the database under the subject's own scope; here
// that read hands back the invitations each case sets. Nothing else in this
// file reaches the ledger: the two membership lookups have their own seams.
vi.mock('@openmig/ledger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/ledger')>();
  return { ...actual, withSubject: async () => waiting.invitations };
});

const {
  authenticate,
  authenticateSubject,
  requireRole,
  requireTenantMatch,
  TENANT_HEADER,
  __setMembershipLookupForTests,
  __setMembershipsLookupForTests,
  __setEndedSignInsForTests,
} = await import('./auth.ts');
// No database in this file: the list of ended sign-ins every verified token is asked about is the one in memory.
__setEndedSignInsForTests((await import('../__tests__/ended-sign-ins-in-memory.ts')).endedSignInsInMemory());

const SECRET = 'a-test-secret-that-is-no-placeholder-0182';
const A = '01820500-e29b-41d4-a716-446655440001';
const B = '01820500-e29b-41d4-a716-446655440002';

/** A response that keeps what was answered. */
function answered() {
  const sent: { status?: number; body?: unknown } = {};
  const res = {
    locals: {},
    status(code: number) {
      sent.status = code;
      return res;
    },
    json(body: unknown) {
      sent.body = body;
      return res;
    },
  } as unknown as Response;
  return { res, sent };
}

function bearer(token?: string, headers: Record<string, string> = {}): Request {
  return { headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } } as unknown as Request;
}

const sign = (claims: Record<string, unknown>, options: jwt.SignOptions = {}) =>
  jwt.sign({ sub: 'user-1', email: 'u@example.com', ...claims }, SECRET, { algorithm: 'HS256', ...options });

async function through(
  door: (req: Request, res: Response, next: NextFunction) => unknown,
  req: Request,
): Promise<{ status?: number; body?: unknown; passed: boolean }> {
  const { res, sent } = answered();
  const next = vi.fn();
  await door(req, res, next);
  return { ...sent, passed: next.mock.calls.length > 0 };
}

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
  delete process.env.JWT_ISSUER;
  // `getAuthPool` makes its pool when first asked; no case here connects it.
  vi.stubEnv('APP_DATABASE_URL', 'postgres://nobody@db.stand-in.invalid/none');
  waiting.invitations = [];
  __setMembershipLookupForTests(async () => ({ role: 'admin' }));
  __setMembershipsLookupForTests(async () => []);
});

afterEach(() => {
  delete process.env.JWT_SECRET;
  vi.unstubAllEnvs();
  __setMembershipLookupForTests(null);
  __setMembershipsLookupForTests(null);
});

describe('authenticate and authenticateSubject: no token, or one that is not ours', () => {
  it.each([
    ['authenticate', authenticate],
    ['authenticateSubject', authenticateSubject],
  ] as const)('%s: no bearer token is 401 not_signed_in', async (_name, door) => {
    for (const req of [bearer(), { headers: { authorization: `Basic ${sign({})}` } } as unknown as Request]) {
      const got = await through(door, req);
      expect(got.passed).toBe(false);
      expect(got.status).toBe(401);
      expect(got.body).toEqual({
        error: 'not_signed_in',
        message: 'You are not signed in. Please sign in again. If you see this again, allow cookies for this site.',
        messageNl: 'U bent niet aangemeld. Meld u opnieuw aan. Ziet u dit weer, sta dan cookies toe voor deze site.',
      });
    }
  });

  it.each([
    ['authenticate', authenticate],
    ['authenticateSubject', authenticateSubject],
  ] as const)('%s: an expired token is 401 token_expired', async (_name, door) => {
    const got = await through(door, bearer(sign({ tenantId: A }, { expiresIn: '-1s' })));
    expect(got.status).toBe(401);
    expect(got.body).toEqual({ error: 'token_expired', message: 'Token expired', messageNl: 'Het token is verlopen' });
  });

  it.each([
    ['authenticate', authenticate],
    ['authenticateSubject', authenticateSubject],
  ] as const)('%s: a token signed with another key is 401 invalid_token', async (_name, door) => {
    const forged = jwt.sign({ sub: 'user-1', email: 'u@example.com', tenantId: A }, 'another-key', { algorithm: 'HS256' });
    const got = await through(door, bearer(forged));
    expect(got.status).toBe(401);
    expect(got.body).toEqual({ error: 'invalid_token', message: 'Invalid token', messageNl: 'Het token is ongeldig' });
  });

  it("a token without a claim it must carry is 401 invalid_token in the code's own sentence, and the log says which check", async () => {
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    try {
      const withoutEmail = jwt.sign({ sub: 'user-1', tenantId: A }, SECRET, { algorithm: 'HS256' });
      const got = await through(authenticate, bearer(withoutEmail));
      expect(got.status).toBe(401);
      expect(got.body).toEqual({ error: 'invalid_token', message: 'Invalid token', messageNl: 'Het token is ongeldig' });
      expect(warned).toHaveBeenCalledWith('[auth] refused a token (invalid_token): Missing required claims in token payload');
    } finally {
      warned.mockRestore();
    }
  });

  it('a server with no verifier, outside development and test, is a 500 auth_not_configured that names the settings', async () => {
    delete process.env.JWT_SECRET;
    vi.stubEnv('NODE_ENV', 'production');
    const got = await through(authenticate, bearer(sign({ tenantId: A })));
    expect(got.status).toBe(500);
    expect(got.body).toEqual({
      error: 'auth_not_configured',
      message:
        'Neither JWT_ISSUER nor JWT_SECRET is set, so a token would be read without being verified, ' +
        'which only NODE_ENV=development or NODE_ENV=test allows.',
    });
  });
});

describe('authenticate: which organisation, and whether this subject is in it', () => {
  it('a subject who is no member of the organisation the token names is 403 not_a_member', async () => {
    __setMembershipLookupForTests(async () => null);
    const got = await through(authenticate, bearer(sign({ tenantId: A })));
    expect(got.passed).toBe(false);
    expect(got.status).toBe(403);
    expect(got.body).toEqual({ error: NOT_A_MEMBER, message: 'No active membership for this tenant' });
    expect(NOT_A_MEMBER).toBe('not_a_member');
  });

  it('a subject who belongs to no organisation, with no invitation waiting, is the same 403 not_a_member', async () => {
    const got = await through(authenticate, bearer(sign({})));
    expect(got.status).toBe(403);
    expect(got.body).toEqual({ error: 'not_a_member', message: 'No active membership for this tenant' });
  });

  it('one with an invitation not answered yet is 403 invitation_unanswered, which names it', async () => {
    waiting.invitations = [{ tenantId: A, name: 'Acme', role: 'admin', invitedAt: null }];
    const got = await through(authenticate, bearer(sign({ email_verified: true })));
    expect(got.status).toBe(403);
    expect(got.body).toEqual({
      error: 'invitation_unanswered',
      message: 'You have an invitation to Acme that has not been answered yet. Accept it and this will work.',
      messageNl: 'U bent uitgenodigd voor Acme en hebt daar nog niet op geantwoord. Doet u mee, dan werkt dit.',
    });
  });

  it('one with several is the same code, counting them', async () => {
    waiting.invitations = [
      { tenantId: A, name: 'Acme', role: 'admin', invitedAt: null },
      { tenantId: B, name: 'Bolt', role: 'member', invitedAt: null },
    ];
    const got = await through(authenticate, bearer(sign({ email_verified: true })));
    expect(got.status).toBe(403);
    expect(got.body).toEqual({
      error: 'invitation_unanswered',
      message: 'You have 2 unanswered invitations. Accept one and this will work.',
      messageNl: 'U hebt 2 uitnodigingen waarop u nog niet hebt geantwoord. Kies bij één daarvan Meedoen, dan werkt dit.',
    });
  });

  it('a subject in several organisations who names none is 400 tenant_required, with the choices beside it', async () => {
    __setMembershipsLookupForTests(async () => [
      { tenantId: A, role: 'owner' },
      { tenantId: B, role: 'member' },
    ]);
    const got = await through(authenticate, bearer(sign({})));
    expect(got.status).toBe(400);
    expect(got.body).toEqual({
      error: 'tenant_required',
      // For the person, in both languages, and no header (2026-12-23).
      message: IN_MORE_THAN_ONE.en,
      messageNl: IN_MORE_THAN_ONE.nl,
      tenants: [
        { tenantId: A, role: 'owner' },
        { tenantId: B, role: 'member' },
      ],
    });
  });

  it('a subject in several organisations who names one goes through', async () => {
    __setMembershipsLookupForTests(async () => [
      { tenantId: A, role: 'owner' },
      { tenantId: B, role: 'member' },
    ]);
    const got = await through(authenticate, bearer(sign({}), { [TENANT_HEADER]: B }));
    expect(got.passed).toBe(true);
    expect(got.status).toBeUndefined();
  });
});

describe('requireRole and requireTenantMatch', () => {
  const asked = (fields: Record<string, unknown>, params: Record<string, string> = {}) =>
    ({ headers: {}, params, ...fields }) as unknown as Request;

  it('requireRole: a request nobody signed in is 401 not_signed_in', async () => {
    const got = await through(requireRole('owner'), asked({}));
    expect(got.status).toBe(401);
    expect(got.body).toEqual({ error: 'not_signed_in', message: 'Authentication required' });
  });

  it('requireRole: a role the door does not take is 403 not_permitted', async () => {
    const got = await through(requireRole('owner', 'admin'), asked({ userId: 'user-1', userRole: 'member' }));
    expect(got.status).toBe(403);
    expect(got.body).toEqual({ error: 'not_permitted', message: 'Insufficient permissions' });
  });

  it('requireRole: a role it takes goes through', async () => {
    const got = await through(requireRole('owner', 'admin'), asked({ userId: 'user-1', userRole: 'admin' }));
    expect(got.passed).toBe(true);
  });

  it('requireTenantMatch: a request with no organisation on it is 401 not_signed_in', async () => {
    const got = await through(requireTenantMatch(), asked({}, { tenantId: A }));
    expect(got.status).toBe(401);
    expect(got.body).toEqual({ error: 'not_signed_in', message: 'Authentication required' });
  });

  it('requireTenantMatch: a path that names no organisation is 400 tenant_id_required', async () => {
    const got = await through(requireTenantMatch(), asked({ tenantId: A }));
    expect(got.status).toBe(400);
    expect(got.body).toEqual({ error: 'tenant_id_required', message: 'Missing tenantId parameter' });
  });

  it("requireTenantMatch: a path that names another organisation than the request's is 403 another_organisation", async () => {
    const got = await through(requireTenantMatch(), asked({ tenantId: A }, { tenantId: B }));
    expect(got.status).toBe(403);
    expect(got.body).toEqual({ error: 'another_organisation', message: 'Access denied to this tenant' });
  });

  it("requireTenantMatch: the request's own organisation, in either case, goes through", async () => {
    const got = await through(requireTenantMatch(), asked({ tenantId: A }, { tenantId: A.toUpperCase() }));
    expect(got.passed).toBe(true);
  });
});
