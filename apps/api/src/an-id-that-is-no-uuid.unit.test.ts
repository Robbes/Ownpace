// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ID THAT IS NO UUID WAS A SERVER ERROR (workplan 0178, the owner's answer
 * A1 of 2026-11-26: "fix now").
 *
 * Every row an API path names by id has a `uuid` key. A path id that was no
 * UUID (`/api/migrations/pace`, a typo, a link pasted whole) reached Postgres
 * as it was, Postgres refused it (`invalid input syntax for type uuid`), and
 * the API answered 500: a server error for a caller's mistake, and an alarm
 * for the operator about nothing. Found by Schemathesis against a running
 * API (0178 T7).
 *
 * Now one place answers it: `an-id-that-is-no-uuid.ts`. Each router passes
 * its path ids through `idsThatAreNoUuid(router)`, Express's own
 * `router.param`, which runs only when a route with that parameter matched,
 * and an id that is no UUID is answered as a row that is not there is: 404,
 * in the API's `Error` shape, before any handler runs and before the
 * database is asked. So this holds:
 *
 *  1. A FEW NAMED OPERATIONS, through the real app, with an id that is no
 *     UUID: each answers 404 with `{ error, message }`, and no handler runs
 *     (no database is configured here, so a handler that ran would answer
 *     500, which is what each of them answered before). Every router answers
 *     it in the one shape (workplan 0182 T3), under the code the same door
 *     answers a row it does not find with: one answer each, held exactly
 *     here. Billing's were the last to rely on the reader's own default.
 *     The one query id that reached the database the same way,
 *     `GET /api/permissions/report?mappingId=`, answers the same, as the
 *     description's 404 for a migration that is not there.
 *  2. A UUID STILL PASSES: the same operations with a well-formed id are not
 *     answered by the check.
 *  3. EVERY ROUTE THAT TAKES ONE PASSES THROUGH IT. The real app is walked,
 *     router by router: each route whose path has a parameter named in
 *     `UUID_PATH_PARAMS` belongs to a router that has the check for that
 *     name. A new route, or a new router, cannot forget it. And none relies
 *     on the reader's own default answer (`id_not_found`): each router says
 *     the code its own unknown-id refusal says (0182 T3).
 *  4. THE LIST IS THE DESCRIPTION'S. Every path parameter
 *     `apps/api/docs/openapi.yaml` declares `format: uuid` is in the list,
 *     and no parameter the code fills with something else (a link, a hash, a
 *     subject) is.
 */

import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { NO_SUCH_MIGRATION_HERE } from '@openmig/shared';
import express from 'express';
import {
  NOT_FOUND,
  UUID_PATH_PARAMS,
  checkedByItsRoutes,
  idsThatAreNoUuid,
  isTheCheck,
  isUuid,
  uuidParamCheck,
} from './an-id-that-is-no-uuid.ts';

vi.mock('./middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./middleware/auth.ts')>();
  const signedIn = (req: Record<string, unknown>, _res: unknown, next: () => void) => {
    req.userId = 'user-1';
    req.userEmail = 'someone@example.invalid';
    req.tenantId = '0e260000-e29b-41d4-a716-446655440001';
    req.role = 'owner';
    next();
  };
  return { ...actual, authenticate: signedIn };
});

vi.stubEnv('DATABASE_URL', '');
vi.stubEnv('APP_DATABASE_URL', '');

const { app } = await import('./index.ts');

const NO_UUID = 'not-a-uuid';
const A_UUID = '0e260000-e29b-41d4-a716-4466554400aa';

/**
 * Billing's doors that take an id, and the one answer each gives an id that is
 * no UUID: the code its door answers an invoice or a payment method it does
 * not find with (group 2's), in the id reader's own sentence. `GET
 * /api/billing/invoices/{id}` is one of the operations that answered 500
 * before (Schemathesis, 2026-11-26).
 */
const BILLING: ReadonlyArray<readonly ['get' | 'post' | 'patch', (id: string) => string, object]> = [
  ['get', (id) => `/api/billing/invoices/${id}`, { error: 'invoice_not_found', message: NOT_FOUND }],
  ['get', (id) => `/api/billing/invoices/${id}/pdf`, { error: 'invoice_not_found', message: NOT_FOUND }],
  ['post', (id) => `/api/billing/invoices/${id}/pay`, { error: 'invoice_not_found', message: NOT_FOUND }],
  ['patch', (id) => `/api/billing/payment-methods/${id}/default`, { error: 'payment_method_not_found', message: NOT_FOUND }],
];

/** A migration that is not there, as every router of `/api/migrations` answers it (0182 T3). */
const NO_SUCH_MIGRATION = {
  error: 'migration_not_found',
  message: NO_SUCH_MIGRATION_HERE.en,
  messageNl: NO_SUCH_MIGRATION_HERE.nl,
};

/**
 * The migrations' doors, one or more of each of its routers (`index.ts`,
 * `operating-routes.ts`, `link-routes.ts`, `finish-checks-routes.ts`,
 * `destination-space-route.ts`), and the one answer each gives an id that is
 * no UUID: the code the same door answers a row it does not find with.
 */
const MIGRATIONS: ReadonlyArray<readonly ['get' | 'post' | 'delete', (id: string) => string, object]> = [
  ['get', (id) => `/api/migrations/${id}`, NO_SUCH_MIGRATION],
  ['get', (id) => `/api/migrations/${id}/runs`, NO_SUCH_MIGRATION],
  ['delete', (id) => `/api/migrations/${id}`, NO_SUCH_MIGRATION],
  ['get', (id) => `/api/migrations/${id}/deletions`, NO_SUCH_MIGRATION],
  ['post', (id) => `/api/migrations/${id}/finish`, NO_SUCH_MIGRATION],
  ['post', (id) => `/api/migrations/${A_UUID}/sharing/${id}/decision`, { error: 'share_not_found', message: NOT_FOUND }],
  ['get', (id) => `/api/migrations/${id}/links`, NO_SUCH_MIGRATION],
  ['delete', (id) => `/api/migrations/${A_UUID}/links/${id}`, { error: 'link_not_found', message: NOT_FOUND }],
  ['get', (id) => `/api/migrations/${id}/finish/addresses`, NO_SUCH_MIGRATION],
  ['get', (id) => `/api/migrations/${id}/destination-space`, NO_SUCH_MIGRATION],
];

/**
 * The organisation's own doors and its members', the decision queue, the
 * access queue and the invitations (workplan 0182 T3, group 4), and the one
 * answer each gives an id that is no UUID: the code the same door answers a
 * row it does not find with, in the id reader's own sentence. A decision the
 * queue does not hold is the 409 `not_pending`, which says it may have been
 * answered already; one whose id names nothing is `decision_not_found`.
 */
const OWN_CODES: ReadonlyArray<readonly ['get' | 'post' | 'put' | 'patch' | 'delete', (id: string) => string, object]> = [
  ['get', (id) => `/api/tenants/${id}`, { error: 'organisation_not_found', message: NOT_FOUND }],
  ['put', (id) => `/api/tenants/${id}/contact`, { error: 'organisation_not_found', message: NOT_FOUND }],
  ['get', (id) => `/api/tenants/${id}/members`, { error: 'organisation_not_found', message: NOT_FOUND }],
  ['get', (id) => `/api/tenants/${A_UUID}/members/${id}`, { error: 'member_not_found', message: NOT_FOUND }],
  ['patch', (id) => `/api/tenants/${A_UUID}/members/${id}`, { error: 'member_not_found', message: NOT_FOUND }],
  ['delete', (id) => `/api/tenants/${A_UUID}/members/${id}`, { error: 'member_not_found', message: NOT_FOUND }],
  ['post', (id) => `/api/decisions/${id}/dismiss`, { error: 'decision_not_found', message: NOT_FOUND }],
  ['post', (id) => `/api/decisions/${id}/resolve`, { error: 'decision_not_found', message: NOT_FOUND }],
  ['post', (id) => `/api/access-requests/${id}/grant`, { error: 'access_request_not_found', message: NOT_FOUND }],
  ['post', (id) => `/api/access-requests/${id}/decline`, { error: 'access_request_not_found', message: NOT_FOUND }],
  ['post', (id) => `/api/invitations/${id}/accept`, { error: 'invitation_not_found', message: NOT_FOUND }],
  ['post', (id) => `/api/invitations/${id}/decline`, { error: 'invitation_not_found', message: NOT_FOUND }],
];

/** A connection that is not there, as `/api/connections` answers it (0182 T3). */
const NO_SUCH_CONNECTION = { error: 'connection_not_found', message: 'No such connection.' };

/**
 * The connections' four doors that take an id, and the one answer each gives
 * an id that is no UUID: the one each gives a connection it does not find.
 * `GET /api/connections/{id}/folders` is one of the operations that answered
 * 500 before (Schemathesis, 2026-11-26).
 */
const CONNECTIONS: ReadonlyArray<readonly ['get' | 'post' | 'put' | 'delete', (id: string) => string, object]> = [
  ['get', (id) => `/api/connections/${id}/folders`, NO_SUCH_CONNECTION],
  ['post', (id) => `/api/connections/${id}/test`, NO_SUCH_CONNECTION],
  ['put', (id) => `/api/connections/${id}/credentials`, NO_SUCH_CONNECTION],
  ['delete', (id) => `/api/connections/${id}`, NO_SUCH_CONNECTION],
];

describe('an id that is no UUID is a row that is not there (1, 2)', () => {
  for (const [method, path, answer] of BILLING) {
    it(`${method.toUpperCase()} ${path(':id')} answers 404 in the one shape, under the code its door answers (0182 T3)`, async () => {
      const res = await request(app)[method](path(NO_UUID)).send({});
      expect(res.status).toBe(404);
      expect(res.body).toEqual(answer);
    });

    it(`${method.toUpperCase()} ${path(':id')} lets a UUID through to its handler`, async () => {
      const res = await request(app)[method](path(A_UUID)).send({});
      expect(res.status).not.toBe(404);
    });
  }

  for (const [method, path, answer] of MIGRATIONS) {
    it(`${method.toUpperCase()} ${path(':id')} answers 404 in the one shape, under the code its door answers (0182 T3)`, async () => {
      const res = await request(app)[method](path(NO_UUID)).send({});
      expect(res.status).toBe(404);
      expect(res.body).toEqual(answer);
    });

    it(`${method.toUpperCase()} ${path(':id')} lets a UUID through to its handler`, async () => {
      const res = await request(app)[method](path(A_UUID)).send({});
      expect(res.status).not.toBe(404);
    });
  }

  for (const [method, path, answer] of OWN_CODES) {
    it(`${method.toUpperCase()} ${path(':id')} answers 404 in the one shape, under the code its door answers (0182 T3)`, async () => {
      const res = await request(app)[method](path(NO_UUID)).send({});
      expect(res.status).toBe(404);
      expect(res.body).toEqual(answer);
    });

    it(`${method.toUpperCase()} ${path(':id')} lets a UUID through to its handler`, async () => {
      const res = await request(app)[method](path(A_UUID)).send({});
      expect(res.status).not.toBe(404);
    });
  }

  for (const [method, path, answer] of CONNECTIONS) {
    it(`${method.toUpperCase()} ${path(':id')} answers 404 in the one shape, as its door answers a connection it does not find (0182 T3)`, async () => {
      const res = await request(app)[method](path(NO_UUID)).send({});
      expect(res.status).toBe(404);
      expect(res.body).toEqual(answer);
    });

    it(`${method.toUpperCase()} ${path(':id')} lets a UUID through to its handler`, async () => {
      const res = await request(app)[method](path(A_UUID)).send({});
      expect(res.status).not.toBe(404);
    });
  }

  it('answers a query id that is no UUID as the description answers a migration that is not there: GET /api/permissions/report?mappingId=', async () => {
    const res = await request(app).get(`/api/permissions/report?mappingId=${NO_UUID}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'migration_not_found', message: NOT_FOUND });
  });

  it("answers with its own default, `id_not_found`, only for a router that names no answer of its own", async () => {
    const stand = express();
    stand.use('/things', idsThatAreNoUuid(express.Router()).get('/:id', (_req, res) => void res.json({ found: true })));
    const res = await request(stand).get(`/things/${NO_UUID}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'id_not_found', message: NOT_FOUND });
    expect((await request(stand).get(`/things/${A_UUID}`)).body).toEqual({ found: true });
  });

  it('reads a UUID as Postgres writes one, in either case, and nothing else', () => {
    expect(isUuid(A_UUID)).toBe(true);
    expect(isUuid(A_UUID.toUpperCase())).toBe(true);
    for (const v of ['', NO_UUID, A_UUID.replaceAll('-', ''), `{${A_UUID}}`, `${A_UUID} `, `${A_UUID}0`, 'null,null']) expect(isUuid(v)).toBe(false);
  });
});

interface Layer {
  readonly route?: { readonly path: string | string[] };
  readonly handle?: Router;
}
interface Router {
  readonly stack?: Layer[];
  readonly params?: Record<string, unknown[]>;
}

/** Every route of the real app, with the router it belongs to. */
function routes(): Array<{ path: string; router: Router }> {
  const out: Array<{ path: string; router: Router }> = [];
  const walk = (router: Router) => {
    for (const layer of router.stack ?? []) {
      if (layer.route) for (const p of [layer.route.path].flat()) out.push({ path: p, router });
      else if (layer.handle?.stack) walk(layer.handle);
    }
  };
  walk((app as unknown as { router: Router }).router);
  return out;
}

describe('every route that takes an id passes through the check (3, 4)', () => {
  it('walks the real app and finds its routes', () => {
    expect(routes().length).toBeGreaterThan(150);
  });

  it('gives each route with a parameter in UUID_PATH_PARAMS a router that checks it, or whose routes check it themselves and say why', () => {
    const missing: string[] = [];
    let checked = 0;
    let ownChecks = 0;
    for (const { path, router } of routes()) {
      for (const name of [...path.matchAll(/:([A-Za-z]+)/g)].map((m) => m[1]!)) {
        if (!(UUID_PATH_PARAMS as readonly string[]).includes(name)) continue;
        if ((router.params?.[name] ?? []).some(isTheCheck)) checked += 1;
        else if (checkedByItsRoutes(router, name)) ownChecks += 1;
        else missing.push(`${path} (:${name})`);
      }
    }
    expect(missing, 'these routes take an id that reaches the database unchecked: call idsThatAreNoUuid(router) on their router').toEqual([]);
    expect(checked).toBeGreaterThan(50);
    expect(ownChecks).toBeGreaterThan(0);
  });

  it("has no route rely on the reader's own default: each router says its own unknown-id code (0182 T3)", () => {
    // A malformed id is answered as the door answers an id it does not find,
    // under the same code, so a program reads one code for "not there". The
    // default's `id_not_found` is no door's; a router that leans on it names
    // a code its own refusal never says. Pass `answers` to idsThatAreNoUuid.
    const onTheDefault = routes().flatMap(({ path, router }) =>
      [...path.matchAll(/:([A-Za-z]+)/g)]
        .map((m) => m[1]!)
        .filter((name) => (UUID_PATH_PARAMS as readonly string[]).includes(name))
        .filter((name) => (router.params?.[name] ?? []).includes(uuidParamCheck))
        .map((name) => `${path} (:${name})`),
    );
    expect(onTheDefault).toEqual([]);
  });

  it('lists every path parameter the description declares a UUID, and none it fills with something else', () => {
    const doc = parse(readFileSync(join(import.meta.dirname, '../docs/openapi.yaml'), 'utf8')) as {
      paths: Record<string, Record<string, { parameters?: Array<{ in?: string; name?: string; schema?: { format?: string } }> }>>;
    };
    const declared = new Set<string>();
    for (const item of Object.values(doc.paths)) {
      for (const op of Object.values(item)) {
        for (const p of op?.parameters ?? []) if (p.in === 'path' && p.schema?.format === 'uuid' && p.name) declared.add(p.name);
      }
    }
    expect([...declared].filter((n) => !(UUID_PATH_PARAMS as readonly string[]).includes(n))).toEqual([]);
    for (const other of ['link', 'hash', 'ref', 'userId', 'oldKey', 'domain', 'side', 'provider', 'action', 'category', 'stepKey']) {
      expect(UUID_PATH_PARAMS).not.toContain(other);
    }
  });
});
