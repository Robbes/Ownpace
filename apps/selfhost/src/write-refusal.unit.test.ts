// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE APPLIANCE'S WRITER FOR A REFUSAL (workplan 0182 T4).
 *
 * The appliance answers a refusal in the shape the managed API answers (the
 * owner's D6 (a), 2026-12-01): `error`, a code a program matches; `message`,
 * one sentence for the person who pressed; `messageNl`, its Dutch, where the
 * server has it; and a door's own fields beside them. The rules are
 * `refusalBody`'s (`@openmig/shared`), the API's writer's too; this holds what
 * the appliance's writer puts on a Node response, and that a call breaking the
 * shape throws before anything is answered. That every refusal here goes
 * through it is held by `every-refusal-goes-through-the-writer.unit.test.ts`.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { createServer, type Server, type ServerResponse } from 'node:http';
import { fullStop, sentenceThenHint, transitionRefused, writeFault, writeRefusal } from './write-refusal.ts';
import {
  A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED,
  ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED,
  finishTransition,
  type DoorFields,
  type Fault,
  type Refusal,
} from '@openmig/shared';

let server: Server | undefined;

afterEach(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
});

/** What one request to a server that refuses as it is told answers. */
async function answered(
  refuse: (res: ServerResponse) => void,
): Promise<{ status: number; type: string | null; body: unknown; headers: Headers }> {
  server = createServer((_req, res) => refuse(res));
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  const res = await fetch(`http://127.0.0.1:${port}/`);
  return { status: res.status, type: res.headers.get('content-type'), body: await res.json(), headers: res.headers };
}

describe("the appliance's writeRefusal: what it answers", () => {
  it('answers the status, as JSON, with the code, the sentence and its Dutch', async () => {
    const got = await answered((res) =>
      writeRefusal(res, 404, { error: 'migration_not_found', message: 'There is no such migration here.', messageNl: 'Deze migratie bestaat hier niet.' }),
    );
    expect(got.status).toBe(404);
    expect(got.type).toBe('application/json');
    expect(got.body).toEqual({
      error: 'migration_not_found',
      message: 'There is no such migration here.',
      messageNl: 'Deze migratie bestaat hier niet.',
    });
  });

  it("leaves out a Dutch it was not given, and keeps a door's own fields beside the refusal", async () => {
    const got = await answered((res) =>
      writeRefusal(
        res,
        409,
        { error: 'end_refused', message: 'Resolve them first.' },
        { refused: 'unresolved_failures', count: 1, forceable: true },
      ),
    );
    expect(got.status).toBe(409);
    expect(got.body).toEqual({ error: 'end_refused', message: 'Resolve them first.', refused: 'unresolved_failures', count: 1, forceable: true });
  });

  it('keeps a header set before it, as the 429 sets when to ask again', async () => {
    const got = await answered((res) => {
      res.setHeader('Retry-After', '10');
      writeRefusal(res, 429, { error: 'mx_check_paced', message: 'Checked a moment ago; try again in a few seconds.' }, { retryAfterMs: 9_500 });
    });
    expect(got.status).toBe(429);
    expect(got.headers.get('retry-after')).toBe('10');
    expect(got.body).toEqual({ error: 'mx_check_paced', message: 'Checked a moment ago; try again in a few seconds.', retryAfterMs: 9_500 });
  });

  it('answers the statuses the appliance refuses with', async () => {
    for (const status of [400, 403, 404, 405, 409, 413, 421, 429]) {
      const got = await answered((res) => writeRefusal(res, status, { error: 'refused', message: 'No.' }));
      expect(got.status).toBe(status);
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = undefined;
    }
  });
});

describe("the appliance's writeRefusal: what it will not write, before anything is answered", () => {
  /** A response that says so when it is reached. */
  const ANSWERED = 'ANSWERED: the writer reached the response';
  const reached = () => {
    throw new Error(ANSWERED);
  };
  const res = { writeHead: reached, setHeader: reached, end: reached, write: reached } as unknown as ServerResponse;
  const thrown = (refuse: () => void): string => {
    try {
      refuse();
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
    return '(nothing thrown)';
  };

  it('a code that is a sentence or a status name, as the appliance answered them before (D2)', () => {
    for (const code of ['unknown mapping', 'not found', 'Bad request', 'Conflict', `mapping is 'paused', which does not run passes`]) {
      expect(thrown(() => writeRefusal(res, 404, { error: code, message: 'x' }))).toMatch(/^writeRefusal: error .* is no code/);
    }
    for (const [status, code] of [
      [404, 'not_found'],
      [405, 'method_not_allowed'],
      [409, 'conflict'],
      [421, 'misdirected_request'],
    ] as const) {
      expect(thrown(() => writeRefusal(res, status, { error: code, message: 'x' }))).toMatch(new RegExp(`error ${code} is ${status}'s own name`));
    }
  });

  it('no sentence, a Dutch that is none, the old fields, and a 500, which is a fault said by the catch', () => {
    expect(thrown(() => writeRefusal(res, 400, { error: 'invalid_body', message: '' }))).toMatch(/has no message/);
    expect(thrown(() => writeRefusal(res, 400, { error: 'invalid_body', message: 'x', messageNl: '' }))).toMatch(/empty messageNl/);
    const old = { error: 'config_owned', reason: 'Edit the file.' } as unknown as Refusal;
    expect(thrown(() => writeRefusal(res, 405, old))).toMatch(/has no message/);
    const both = { error: 'invalid_domain', message: 'x', reason: 'x' } as unknown as Refusal;
    expect(thrown(() => writeRefusal(res, 400, both))).toMatch(/says reason, which no refusal says/);
    for (const key of ['reason', 'reasonNl', 'hint']) {
      const fields = { [key]: 'x' } as unknown as DoorFields;
      expect(thrown(() => writeRefusal(res, 409, { error: 'lifecycle_refused', message: 'x' }, fields))).toMatch(key);
    }
    expect(thrown(() => writeRefusal(res, 500, { error: 'removed_not_recorded', message: 'x' }))).toBe(
      "writeRefusal: a 500 is a fault on our side, said with a reference by the request handler's catch (index.ts)",
    );
    expect(thrown(() => writeRefusal(res, 302, { error: 'moved', message: 'x' }))).toBe(
      "writeRefusal: status 302 is no refusal's; a refusal answers from 400 to 599",
    );
    // And a refusal in the shape reaches the response.
    expect(thrown(() => writeRefusal(res, 409, { error: 'lifecycle_refused', message: 'x' }))).toBe(ANSWERED);
  });

  it('the types say the same before anything runs', () => {
    // @ts-expect-error — the old sentence field is no field of a refusal (D1).
    const old = () => writeRefusal(res, 405, { error: 'config_owned', message: 'x', reason: 'x' });
    // @ts-expect-error — a sentence written as the code (D2).
    const sentence = () => writeRefusal(res, 404, { error: 'unknown mapping', message: 'x' });
    // @ts-expect-error — a hint beside it, as a door's own field.
    const hint = () => writeRefusal(res, 409, { error: 'finish_refused', message: 'x' }, { hint: 'x' });
    expect([old, sentence, hint].length).toBe(3);
  });
});

describe('a sentence that was the code, and a hint folded into it (0182 §3)', () => {
  it('ends a sentence that ends in nothing with a full stop, and leaves one that ends in a mark', () => {
    expect(fullStop("Cannot start a mapping in 'cutover' state")).toBe("Cannot start a mapping in 'cutover' state.");
    expect(fullStop('Nothing was changed.')).toBe('Nothing was changed.');
    expect(fullStop('Really?')).toBe('Really?');
    expect(fullStop('Stop!')).toBe('Stop!');
  });

  it('says the sentence, then what to do instead, as the API says Finish (operating-routes.ts)', () => {
    expect(
      sentenceThenHint(
        '1 item(s) could not be migrated and are awaiting a decision',
        'Resolve them first — retry each item, or accept it to leave it behind.',
      ),
    ).toBe('1 item(s) could not be migrated and are awaiting a decision. Resolve them first — retry each item, or accept it to leave it behind.');
    expect(sentenceThenHint('Starting is its own door, not a status update.', 'Use Start. Nothing was changed.')).toBe(
      'Starting is its own door, not a status update. Use Start. Nothing was changed.',
    );
  });
});

/**
 * THE APPLIANCE'S FAULTS, IN THE ONE SHAPE (workplan 0182 T7). A fault on the
 * appliance's side answered `{ error: <the sentence with its reference> }`, and
 * the two apply presses' `removed_not_recorded` `{ error, reason }`. They
 * answer as the API's faults do since 0182 T3's last group: `error` a code,
 * `message` the sentence, and nothing beside them, through `writeFault`, on
 * the rules both editions' faults are built by (`faultBody`, `@openmig/shared`).
 */
// 2026-12-23: Finish and the lane told an owner to press *Copy everything*, a
// button this edition does not have, and Finish in English only.
describe('a move of the lifecycle refused, in the words of this edition', () => {
  it('names the mapping file where managed names the button, in both languages', () => {
    const refused = finishTransition('cutover', 0, false, undefined, true);
    if (!('refuse' in refused)) throw new Error('Finish took a migration of only the last 90 days');
    expect(refused.refuse).toBe(A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED.en);
    expect(transitionRefused(refused, ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED)).toEqual({
      message: `${ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED.en} Nothing was changed.`,
      messageNl: ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED.nl,
    });
  });

  it('says every other in the decision’s own words, with its Dutch only where it has one', () => {
    const paused = { refuse: 'It is paused.', hint: 'Start it first.', code: 'paused' };
    expect(transitionRefused(paused, ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED)).toEqual({
      message: 'It is paused. Start it first.',
    });
    expect(
      transitionRefused({ ...paused, refuseNl: 'Hij staat stil.' }, ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED),
    ).toEqual({ message: 'It is paused. Start it first.', messageNl: 'Hij staat stil.' });
  });
});

describe("the appliance's writeFault: a 500 in the one shape", () => {
  it('answers 500, as JSON, with the code and the sentence, and nothing beside them', async () => {
    const said = 'Something went wrong answering this request. Reference 0a1b2c3d: its log has the detail under it.';
    const got = await answered((res) => writeFault(res, { error: 'unhandled', message: said }));
    expect(got.status).toBe(500);
    expect(got.type).toBe('application/json');
    expect(got.body).toEqual({ error: 'unhandled', message: said });
  });

  it('will not write a sentence as the code, the old fields, or no sentence, before anything is answered', () => {
    const ANSWERED = 'ANSWERED: the writer reached the response';
    const reached = () => {
      throw new Error(ANSWERED);
    };
    const res = { writeHead: reached, setHeader: reached, end: reached, write: reached } as unknown as ServerResponse;
    const thrown = (fault: () => void): string => {
      try {
        fault();
      } catch (err) {
        return err instanceof Error ? err.message : String(err);
      }
      return '(nothing thrown)';
    };
    // A sentence as the code, computed at run time as the catch's was: the types let it by, the writer does not.
    const sentence: string = 'Something went wrong. Reference 0a1b2c3d.';
    expect(thrown(() => writeFault(res, { error: sentence, message: 'x' }))).toMatch(/^writeFault: error .* is no code/);
    const old = { error: 'removed_not_recorded', reason: 'The copy WAS removed.' } as unknown as Fault;
    expect(thrown(() => writeFault(res, old))).toMatch(/has no message/);
    const both = { error: 'removed_not_recorded', message: 'x', reason: 'x' } as unknown as Fault;
    expect(thrown(() => writeFault(res, both))).toMatch(/says reason, which no fault says/);
    expect(thrown(() => writeFault(res, { error: 'removed_not_recorded', message: 'The copy WAS removed.' }))).toBe(ANSWERED);
  });
});
