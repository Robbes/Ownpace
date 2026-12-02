// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A VALIDATION'S REFUSAL, IN THE ONE SHAPE (workplan 0182 §3, T3).
 *
 * `refuseInvalid` answers a 400 with a code, the issues' own sentences summed
 * up as `message`, and the issues as `details`: the sentence is the one the
 * web said for such a refusal before (`serverMessage` joined the issues'
 * sentences), so a person reads what they read before.
 */

import { describe, it, expect } from 'vitest';
import express, { type Response } from 'express';
import request from 'supertest';
import { z } from 'zod';
import { issuesSaid, refuseInvalid, NO_ISSUE_SAID } from './refuse-invalid.ts';

/** An app with one route that refuses as it is told. */
function answering(refuse: (res: Response) => void) {
  const app = express();
  app.get('/', (_req, res) => refuse(res));
  return app;
}

describe('issuesSaid: the issues summed up', () => {
  it("joins the issues' own sentences, in order, by a space", () => {
    expect(issuesSaid([{ message: 'Give a name.' }, { message: 'The size is a number.' }])).toBe(
      'Give a name. The size is a number.',
    );
  });

  it('leaves out an issue with no sentence of its own', () => {
    expect(issuesSaid([{ message: '' }, { message: '   ' }, {}, { message: 42 }, { message: 'Give a name.' }])).toBe(
      'Give a name.',
    );
  });

  it('says NO_ISSUE_SAID when no issue carries a sentence', () => {
    expect(issuesSaid([])).toBe(NO_ISSUE_SAID);
    expect(issuesSaid([{}, { message: '' }])).toBe(NO_ISSUE_SAID);
  });

  it("sums up a schema's own issues as the web joined them", () => {
    const parsed = z
      .object({ name: z.string({ error: 'Give a name.' }), size: z.number({ error: 'The size is a number.' }) })
      .safeParse({ size: 'big' });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const joinedByTheWeb = parsed.error.issues.map((i) => i.message).join(' ');
    expect(issuesSaid(parsed.error.issues)).toBe(joinedByTheWeb);
    expect(joinedByTheWeb).toBe('Give a name. The size is a number.');
  });
});

describe('refuseInvalid: what it answers', () => {
  it('answers a 400 with the code, the sentence and the issues as details', async () => {
    const issues = [{ code: 'custom', path: ['name'], message: 'Give a name.' }];
    const res = await request(answering((r) => refuseInvalid(r, 'invalid_body', issues))).get('/');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_body', message: 'Give a name.', details: issues });
  });

  it("keeps a door's own fields beside them", async () => {
    const res = await request(
      answering((r) => refuseInvalid(r, 'invalid_schedule', [{ message: 'Pick a day.' }], { field: 'day' })),
    ).get('/');
    expect(res.body).toEqual({
      error: 'invalid_schedule',
      message: 'Pick a day.',
      field: 'day',
      details: [{ message: 'Pick a day.' }],
    });
  });

  it('refuses through the writer: a code that is no code throws, and nothing is answered', () => {
    let answered = false;
    const res = { status: () => ((answered = true), res), json: () => res } as unknown as Response;
    expect(() => refuseInvalid(res, 'Validation error', [{ message: 'Give a name.' }])).toThrow(/is no code/);
    expect(answered).toBe(false);
  });
});
