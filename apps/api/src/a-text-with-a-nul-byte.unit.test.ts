// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TEXT WITH A NUL BYTE WAS A SERVER ERROR (workplan 0178, the owner's answer
 * A1 of 2026-11-26: "fix now").
 *
 * Postgres stores no NUL (U+0000) in a `text` column: it refuses the whole
 * statement (`invalid byte sequence for encoding "UTF8": 0x00`), and the API
 * answered 500 for what was the caller's text. JSON may carry one (`\u0000`),
 * and so may a form or a query (`%00`). Found by Schemathesis against a
 * running API (0178 T7).
 *
 * Now one place answers it: `readingTheBody` (`unreadable-body.ts`), which
 * every body parser of the API is mounted through, the problem report's
 * included. After a parser has read a body, a string in it, or a key, that
 * holds a NUL is the caller's 400, in the API's `Error` shape, before any
 * handler; a query string with one is answered the same, and so is a path
 * (2026-12-31: a scan of a pull request found that a path was passed over, and
 * two doors asked the database about its text). So this holds,
 * through the real app with no database (a handler that ran would answer
 * 500 here, which is what these answered before):
 *
 *  1. A JSON body with a NUL in a string, at any depth, in an array, or in a
 *     key, is 400 `{ error, message }`, on a signed-in door and a public one.
 *  2. A form body, a query string and a path with one are 400 the same way.
 *  3. A body, a query and a path without one reach their handler as before.
 *  4. Nothing of the text is echoed in the answer.
 *  5. A JSON body nested past `MAX_NESTING` is the caller's 400 as a body this
 *     service cannot read, with a NUL at the bottom or without one (0006 §AD:
 *     an outside, read-only check of 2026-12-20, RSK-01). The walk stopped at
 *     depth 64 and said "no NUL" below it, and Express 5's JSON parser sets
 *     no depth of its own, so a NUL nested deeper reached its handler.
 *  6. A JSON body with half a character in a string or a key is the caller's
 *     400 as a body this service cannot read (2026-12-29). JSON carries half
 *     an emoji as `\\ud83d`; Postgres refuses it in a `jsonb` column, and a
 *     `text` column keeps a question mark for it. A whole emoji goes on.
 */

import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { A_TEXT_WITH_A_NUL, A_TEXT_WITH_HALF_A_CHARACTER, MAX_NESTING } from './unreadable-body.ts';

vi.mock('./middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./middleware/auth.ts')>();
  const signedIn = (req: Record<string, unknown>, _res: unknown, next: () => void) => {
    req.userId = 'user-1';
    req.userEmail = 'someone@example.invalid';
    req.tenantId = '0e260000-e29b-41d4-a716-446655440001';
    req.userRole = 'owner';
    next();
  };
  return { ...actual, authenticate: signedIn, authenticateSubject: signedIn };
});

vi.stubEnv('DATABASE_URL', '');
vi.stubEnv('APP_DATABASE_URL', '');

const { app } = await import('./index.ts');

const NUL = '\u0000';
const SECRET = 'words-that-stay-out-of-the-answer';
const refused = (res: { status: number; body: unknown; text: string }) => {
  expect(res.status).toBe(400);
  // A code where `error` said `Bad request`, the status's name (0182 T3).
  expect(res.body).toEqual({ error: 'nul_in_text', message: A_TEXT_WITH_A_NUL });
  expect(res.text).not.toContain(SECRET);
};

describe('a text with a NUL byte is the caller’s 400 (1, 2, 4)', () => {
  it('in a string of a JSON body, on a signed-in door (the operator’s pause, which answered 500)', async () => {
    refused(await request(app).post('/api/platform-pause').send({ reason: `${SECRET}${NUL}` }));
  });

  it('at any depth, in an array, and in a key', async () => {
    for (const body of [
      { a: { b: { c: `x${NUL}${SECRET}` } } },
      { list: ['fine', `bad${NUL}${SECRET}`] },
      { [`key${NUL}${SECRET}`]: 'value' },
      [`${NUL}${SECRET}`],
    ]) {
      refused(await request(app).put('/api/tenants/0e260000-e29b-41d4-a716-446655440001').send(body as object));
    }
  });

  it('on a public door', async () => {
    refused(await request(app).post('/api/access-requests').send({ email: 'someone@example.invalid', note: `${SECRET}${NUL}` }));
  });

  it('in a form body', async () => {
    refused(await request(app).post('/api/billing/webhooks/mollie').type('form').send(`id=${SECRET}%00`));
  });

  it('in a query string', async () => {
    refused(await request(app).get(`/api/migrations?filter=${SECRET}%00`));
  });

  it('in a path, where a route asks the database about its text', async () => {
    refused(await request(app).get(`/api/setup/source/${SECRET}%00`));
    refused(await request(app).post(`/api/support/people/0e260000-e29b-41d4-a716-446655440001/%00${SECRET}/opened`).send({}));
  });
});

describe('a text without one goes on as before (3)', () => {
  it('reaches the handler with its body and its query', async () => {
    const body = await request(app).post('/api/platform-pause').send({ reason: 'An ordinary reason' });
    expect(body.body?.message).not.toBe(A_TEXT_WITH_A_NUL);
    const query = await request(app).get('/api/migrations?filter=ordinary');
    expect(query.body?.message).not.toBe(A_TEXT_WITH_A_NUL);
    // `%2500` is the text `%00`, three ordinary characters.
    const path = await request(app).get('/api/setup/source/ordinary%2500');
    expect(path.body?.message).not.toBe(A_TEXT_WITH_A_NUL);
  });
});

/** `levels` arrays and objects, alternating, one inside the other, around `inner`. */
function nested(levels: number, inner: unknown): unknown {
  let value = inner;
  for (let level = 0; level < levels; level += 1) value = level % 2 === 0 ? [value] : { deeper: value };
  return value;
}

describe('a body nested past the walk is the caller’s 400 (5)', () => {
  const door = '/api/tenants/0e260000-e29b-41d4-a716-446655440001';
  const unreadable = (res: { status: number; body: unknown; text: string }) => {
    expect(res.status, res.text).toBe(400);
    expect(res.body).toEqual({
      error: 'body_unreadable',
      message: `The request body nests objects and arrays deeper than ${MAX_NESTING} levels, which this service does not read.`,
    });
    expect(res.text).not.toContain(SECRET);
  };

  it('70 levels deep, with a NUL at the bottom', async () => {
    // The body's own object is the first level, so 69 more around the text.
    unreadable(await request(app).put(door).send({ settings: nested(69, `x${NUL}${SECRET}`) }));
  });

  it('70 levels deep, with no NUL anywhere', async () => {
    unreadable(await request(app).put(door).send({ settings: nested(69, SECRET) }));
  });

  it('as an array at the top, 70 levels deep', async () => {
    unreadable(await request(app).put(door).send(nested(70, SECRET) as object));
  });

  it(`walks ${MAX_NESTING} levels to the bottom: a NUL there is the NUL's 400, and none goes on`, async () => {
    refused(await request(app).put(door).send({ settings: nested(MAX_NESTING - 1, `x${NUL}${SECRET}`) }));
    const fine = await request(app).put(door).send({ settings: nested(MAX_NESTING - 1, 'ordinary') });
    expect(fine.body?.error).not.toBe('body_unreadable');
    expect(fine.body?.error).not.toBe('nul_in_text');
  });

  it('holds a limit Express does not: JSON.parse reads fifty thousand levels', () => {
    expect(() => JSON.parse(`${'['.repeat(50_000)}${']'.repeat(50_000)}`)).not.toThrow();
    expect(MAX_NESTING).toBe(64);
  });
});

describe('a text with half a character is the caller’s 400 (6)', () => {
  const door = '/api/tenants/0e260000-e29b-41d4-a716-446655440001';
  // As a client writes it on the wire: `JSON.stringify` gives `\\ud83d` for a half.
  const half = '\u{1F44D}'.charAt(0);
  const unreadable = (res: { status: number; body: unknown; text: string }) => {
    expect(res.status, res.text).toBe(400);
    expect(res.body).toEqual({ error: 'body_unreadable', message: A_TEXT_WITH_HALF_A_CHARACTER });
    expect(res.text).not.toContain(SECRET);
  };

  it('in a string, at any depth, in an array, and in a key', async () => {
    for (const body of [
      { displayName: `${SECRET}${half}` },
      { a: { b: { c: `x${half}${SECRET}` } } },
      { list: ['fine', `bad${half}`] },
      { [`key${half}`]: SECRET },
    ]) {
      unreadable(await request(app).put(door).send(body as object));
    }
  });

  it('on a public door', async () => {
    unreadable(await request(app).post('/api/access-requests').send({ email: 'someone@example.invalid', note: `${SECRET}${half}` }));
  });

  it('and a whole emoji goes on to its handler', async () => {
    const res = await request(app).post('/api/platform-pause').send({ reason: 'Even geduld \u{1F44D}' });
    expect(res.body?.message).not.toBe(A_TEXT_WITH_HALF_A_CHARACTER);
    expect(res.body?.error).not.toBe('body_unreadable');
  });
});
