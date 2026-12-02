// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ONE WRITER FOR A REFUSAL (workplan 0182 T1).
 *
 * A refusal says why in one shape: `error`, a code a program matches;
 * `message`, one sentence for the person who pressed; `messageNl`, its Dutch,
 * where the server has it; and a door's own fields beside them (0182 §3, the
 * owner's D1 to D3, 2026-12-01: *"0182: all advised"*). What it answers is held
 * here; that every refusal goes through it is held by
 * `every-refusal-goes-through-the-writer.unit.test.ts`.
 */

import { describe, it, expect } from 'vitest';
import express, { type Response } from 'express';
import request from 'supertest';
import { messagePair, type Bilingual } from '@openmig/shared';
import { writeRefusal, type Refusal } from './write-refusal.ts';

/** An app with one route that refuses as it is told. */
function answering(refuse: (res: Response) => void) {
  const app = express();
  app.get('/', (_req, res) => refuse(res));
  return app;
}

const SAID: Bilingual = {
  en: 'This organisation is closed, so nothing can be started in it.',
  nl: 'Deze organisatie is gesloten, dus er kan niets in worden gestart.',
};

describe('writeRefusal: what it answers', () => {
  it('answers the status, the code and the sentence, and its Dutch', async () => {
    const res = await request(answering((r) => writeRefusal(r, 409, { error: 'account_closed', ...messagePair(SAID) }))).get('/');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'account_closed', message: SAID.en, messageNl: SAID.nl });
  });

  it('leaves out a Dutch it was not given', async () => {
    const res = await request(
      answering((r) => writeRefusal(r, 404, { error: 'migration_not_found', message: 'No such migration.' })),
    ).get('/');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'migration_not_found', message: 'No such migration.' });
    expect(Object.keys(res.body)).not.toContain('messageNl');
  });

  it("keeps a door's own fields beside the refusal", async () => {
    const res = await request(
      answering((r) =>
        writeRefusal(r, 409, { error: 'in_use', message: 'In use by two migrations.' }, { refused: ['a', 'b'], retryAfterMs: 0 }),
      ),
    ).get('/');
    expect(res.body).toEqual({ error: 'in_use', message: 'In use by two migrations.', refused: ['a', 'b'], retryAfterMs: 0 });
  });

  it('answers a 4xx and a 5xx of ours, a 502 or a 503', async () => {
    for (const status of [400, 401, 403, 404, 409, 410, 413, 422, 429, 451, 502, 503, 504]) {
      const res = await request(answering((r) => writeRefusal(r, status, { error: 'refused', message: 'No.' }))).get('/');
      expect(res.status).toBe(status);
    }
  });
});

describe('writeRefusal: what it will not write', () => {
  /** What a call throws, before it answers anything. */
  const thrown = (refuse: () => void): string => {
    try {
      refuse();
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
    return '(nothing thrown)';
  };
  /**
   * A response that says so when it is reached: a call that throws anything
   * else threw before it answered, which is what these cases hold.
   */
  const ANSWERED = 'ANSWERED: the writer reached the response';
  const res = {
    status: () => {
      throw new Error(ANSWERED);
    },
  } as unknown as Response;

  it('a code that is a sentence or a status name (D2)', () => {
    for (const code of ['Not found', 'Unauthorized', 'Validation error', 'too-many', 'TooMany', '', '1st', 'a b']) {
      expect(thrown(() => writeRefusal(res, 400, { error: code, message: 'x' }))).toMatch(/code/);
    }
  });

  it("the answered status's own name as its code, and only that one (D2)", () => {
    const named: ReadonlyArray<readonly [number, string]> = [
      [400, 'bad_request'],
      [401, 'unauthorized'],
      [403, 'forbidden'],
      [404, 'not_found'],
      [409, 'conflict'],
      [429, 'too_many_requests'],
      [502, 'bad_gateway'],
    ];
    for (const [status, code] of named) {
      expect(thrown(() => writeRefusal(res, status, { error: code, message: 'x' }))).toMatch(
        new RegExp(`error ${code} is ${status}'s own name`),
      );
    }
    // Another status's name is a code like any other: a grant link's 409
    // answers `not_found` when the link it would withdraw is gone
    // (`routes/view.ts`, `withdraw-grant.ts`).
    expect(thrown(() => writeRefusal(res, 409, { error: 'not_found', message: 'x' }))).toBe(ANSWERED);
    expect(thrown(() => writeRefusal(res, 404, { error: 'conflict', message: 'x' }))).toBe(ANSWERED);
  });

  it('no sentence for the person (D1), or a Dutch that is none', () => {
    expect(thrown(() => writeRefusal(res, 400, { error: 'invalid', message: '' }))).toMatch(/message/);
    expect(thrown(() => writeRefusal(res, 400, { error: 'invalid', message: 'x', messageNl: '' }))).toMatch(/empty messageNl/);
    const nothing = { error: 'invalid', message: 'x', messageNl: null } as unknown as Refusal;
    expect(thrown(() => writeRefusal(res, 400, nothing))).toMatch(/messageNl that is no string/);
  });

  it("a field beside the refusal's own, handed in with them rather than as the door's", () => {
    const withDetails = { error: 'invalid', message: 'x', details: [] } as unknown as Refusal;
    expect(thrown(() => writeRefusal(res, 400, withDetails))).toMatch(/says details/);
  });

  it('a status that is no refusal, and a 500, which is a fault with a reference (`serverFault`)', () => {
    for (const status of [200, 204, 301, 399, 600, 404.5]) {
      expect(thrown(() => writeRefusal(res, status, { error: 'x', message: 'x' }))).toBe(
        `writeRefusal: status ${status} is no refusal's; a refusal answers from 400 to 599`,
      );
    }
    expect(thrown(() => writeRefusal(res, 500, { error: 'x', message: 'x' }))).toBe(
      'writeRefusal: a 500 is a fault on our side, said with a reference by serverFault',
    );
    // And a refusal in the shape reaches the response.
    expect(thrown(() => writeRefusal(res, 409, { error: 'x', message: 'x' }))).toBe(ANSWERED);
  });

  it("a door's field named as one of the refusal's own, or as the old ones", () => {
    for (const key of ['error', 'message', 'messageNl', 'reason', 'reasonNl', 'hint']) {
      const fields = { [key]: 'x' } as Record<string, unknown>;
      expect(thrown(() => writeRefusal(res, 409, { error: 'x', message: 'x' }, fields as never))).toMatch(key);
    }
  });

  it('the types say the same before anything runs', () => {
    const r: Refusal = { error: 'x', message: 'x' };
    // @ts-expect-error — the old sentence field is no field of a refusal (D1).
    const old: Refusal = { error: 'x', message: 'x', reason: 'x' };
    // @ts-expect-error — nor beside it, as a door's own field.
    const fields = () => writeRefusal(res, 409, r, { reasonNl: 'x' });
    const withDetails = { error: 'invalid', message: 'x', details: [] };
    // @ts-expect-error — a door's own field handed in with the refusal's, not in `fields`.
    const stray = () => writeRefusal(res, 400, withDetails);
    // @ts-expect-error — a sentence written as the code (D2).
    const sentence = () => writeRefusal(res, 404, { error: 'Not found', message: 'x' });
    // @ts-expect-error — a code with a dash (D2).
    const dashed = () => writeRefusal(res, 429, { error: 'too-many', message: 'x' });
    // A code computed at run time is checked when it runs.
    const computed = (code: string) => () => writeRefusal(res, 409, { error: code, message: 'x' });
    expect([old, fields, stray, sentence, dashed, computed].length).toBe(6);
  });
});

describe('messagePair', () => {
  it('is the English and its Dutch, as `reasonPair` is for `reason`', () => {
    expect(messagePair(SAID)).toEqual({ message: SAID.en, messageNl: SAID.nl });
  });
  it("is the Dutch with je to a person whose pages say je (0176 T7)", () => {
    const formal: Bilingual = { en: 'Ask the sender.', nl: 'Vraag het de afzender van uw link.', nlJe: 'Vraag het de afzender van je link.' };
    expect(messagePair(formal, 'informal')).toEqual({ message: formal.en, messageNl: formal.nlJe });
    expect(messagePair(formal, 'formal')).toEqual({ message: formal.en, messageNl: formal.nl });
  });
});
