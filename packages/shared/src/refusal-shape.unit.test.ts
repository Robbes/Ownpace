// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ONE SHAPE OF A REFUSAL, CHECKED AND BUILT IN ONE PLACE (workplan 0182
 * §3, T4).
 *
 * The managed API and the appliance each have a writer for a refusal
 * (`apps/api/src/write-refusal.ts`, `apps/selfhost/src/write-refusal.ts`), and
 * both answer the body `refusalBody` builds, by the rules it checks: a code
 * that is a code and not the answered status's own name, a sentence that is
 * not empty, no 500, and none of the old fields. What each writer answers on
 * the wire is held by its own test; what they share is held here.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { STATUS_CODES } from 'node:http';
import {
  faultBody,
  refusalBody,
  type DoorFields,
  type Fault,
  type FaultSaid,
  type Refusal,
  type RefusalSaid,
  type RefusalWriter,
} from './refusal-shape.ts';

/** A writer as both editions name theirs, with the status names HTTP gives them. */
const BY: RefusalWriter = {
  name: 'writeRefusal',
  faults: 'serverFault',
  statusName: (status) => STATUS_CODES[status],
};

/** What a call throws, or `(nothing thrown)`. */
const thrown = (build: () => unknown): string => {
  try {
    build();
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
  return '(nothing thrown)';
};

describe('refusalBody: the body a refusal answers', () => {
  it('is the code, the sentence and its Dutch, in that order', () => {
    const body = refusalBody(BY, 409, { error: 'account_closed', message: 'Closed.', messageNl: 'Gesloten.' });
    expect(body).toEqual({ error: 'account_closed', message: 'Closed.', messageNl: 'Gesloten.' });
    expect(Object.keys(body)).toEqual(['error', 'message', 'messageNl']);
  });

  it('leaves out a Dutch it was not given', () => {
    const body = refusalBody(BY, 404, { error: 'migration_not_found', message: 'Unknown mapping.' });
    expect(body).toEqual({ error: 'migration_not_found', message: 'Unknown mapping.' });
    expect(Object.keys(body)).not.toContain('messageNl');
  });

  it("keeps a door's own fields after the refusal's, unchanged", () => {
    const body = refusalBody(
      BY,
      409,
      { error: 'end_refused', message: 'Resolve them first.' },
      { refused: 'unresolved_failures', count: 2, forceable: true },
    );
    expect(body).toEqual({ error: 'end_refused', message: 'Resolve them first.', refused: 'unresolved_failures', count: 2, forceable: true });
    expect(Object.keys(body)).toEqual(['error', 'message', 'refused', 'count', 'forceable']);
  });

  it('builds a 4xx and a 5xx of ours, a 502 or a 503', () => {
    for (const status of [400, 401, 403, 404, 405, 409, 410, 413, 421, 422, 429, 451, 502, 503, 504]) {
      expect(refusalBody(BY, status, { error: 'refused', message: 'No.' })).toEqual({ error: 'refused', message: 'No.' });
    }
  });
});

describe('refusalBody: what it will not build, said by the writer it builds for', () => {
  it('a code that is a sentence, a status name as HTTP spells it, or anything but lowercase letters, digits and underscores (D2)', () => {
    for (const code of ['Not found', 'Unauthorized', 'unknown mapping', 'too-many', 'TooMany', '', '1st', 'a b', '_x']) {
      expect(thrown(() => refusalBody(BY, 400, { error: code, message: 'x' }))).toBe(
        `writeRefusal: error ${JSON.stringify(code)} is no code; a code is lowercase letters, digits and underscores`,
      );
    }
  });

  it("the answered status's own name as its code, and only that one (D2)", () => {
    const named: ReadonlyArray<readonly [number, string]> = [
      [400, 'bad_request'],
      [401, 'unauthorized'],
      [403, 'forbidden'],
      [404, 'not_found'],
      [405, 'method_not_allowed'],
      [409, 'conflict'],
      [413, 'payload_too_large'],
      [421, 'misdirected_request'],
      [429, 'too_many_requests'],
      [502, 'bad_gateway'],
    ];
    for (const [status, code] of named) {
      expect(thrown(() => refusalBody(BY, status, { error: code, message: 'x' }))).toBe(
        `writeRefusal: error ${code} is ${status}'s own name, which the status already says; the code says what was refused`,
      );
    }
    // Another status's name is a code like any other.
    expect(thrown(() => refusalBody(BY, 409, { error: 'not_found', message: 'x' }))).toBe('(nothing thrown)');
  });

  it('no sentence for the person (D1), or a Dutch that is none', () => {
    expect(thrown(() => refusalBody(BY, 400, { error: 'invalid', message: '' }))).toBe(
      'writeRefusal: invalid has no message, the sentence for the person who pressed',
    );
    expect(thrown(() => refusalBody(BY, 400, { error: 'invalid', message: '  ' }))).toMatch(/has no message/);
    expect(thrown(() => refusalBody(BY, 400, { error: 'invalid', message: 'x', messageNl: ' ' }))).toBe(
      'writeRefusal: invalid has an empty messageNl; leave it out where there is no Dutch',
    );
    const nothing = { error: 'invalid', message: 'x', messageNl: null } as unknown as Refusal;
    expect(thrown(() => refusalBody(BY, 400, nothing))).toBe(
      'writeRefusal: invalid has a messageNl that is no string; leave it out where there is no Dutch',
    );
  });

  it("a field beside the refusal's own, handed in with them rather than as the door's", () => {
    for (const key of ['details', 'reason', 'hint', 'code']) {
      const said = { error: 'invalid', message: 'x', [key]: 'y' } as unknown as Refusal;
      expect(thrown(() => refusalBody(BY, 400, said))).toBe(
        `writeRefusal: invalid says ${key}, which no refusal says; a door's own field goes in fields, and the sentence is message`,
      );
    }
  });

  it('a status that is no refusal, and a 500, which the writer names who says instead', () => {
    for (const status of [200, 204, 301, 399, 600, 404.5, Number.NaN]) {
      expect(thrown(() => refusalBody(BY, status, { error: 'x', message: 'x' }))).toBe(
        `writeRefusal: status ${status} is no refusal's; a refusal answers from 400 to 599`,
      );
    }
    expect(thrown(() => refusalBody(BY, 500, { error: 'x', message: 'x' }))).toBe(
      'writeRefusal: a 500 is a fault on our side, said with a reference by serverFault',
    );
    const appliance: RefusalWriter = { ...BY, faults: "the request handler's catch (index.ts)" };
    expect(thrown(() => refusalBody(appliance, 500, { error: 'x', message: 'x' }))).toBe(
      "writeRefusal: a 500 is a fault on our side, said with a reference by the request handler's catch (index.ts)",
    );
  });

  it("a door's field named as one of the refusal's own, or as the old ones", () => {
    for (const key of ['error', 'message', 'messageNl', 'reason', 'reasonNl', 'hint']) {
      const fields = { [key]: 'x' } as unknown as DoorFields;
      expect(thrown(() => refusalBody(BY, 409, { error: 'x', message: 'x' }, fields))).toBe(
        `writeRefusal: x has a field of its own named ${key}, which is the refusal's`,
      );
    }
  });

  it("starts what it throws with the writer's own name", () => {
    const other: RefusalWriter = { ...BY, name: 'answerRefusal' };
    expect(thrown(() => refusalBody(other, 400, { error: 'Bad request', message: 'x' }))).toMatch(/^answerRefusal: /);
  });

  it('takes nothing from Node, since the web loads this package too: the writer hands it the status names', () => {
    const source = readFileSync(new URL('./refusal-shape.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/from ['"]node:/);
    expect(source).not.toMatch(/\bimport\b[^;]*['"](http|https|util|crypto)['"]/);
  });

  it('asks the writer for a status name, and takes a status HTTP names none for as having none', () => {
    const asked: number[] = [];
    const counting: RefusalWriter = {
      ...BY,
      statusName: (status) => {
        asked.push(status);
        return undefined;
      },
    };
    expect(refusalBody(counting, 499, { error: 'client_closed', message: 'Gone.' })).toEqual({ error: 'client_closed', message: 'Gone.' });
    expect(asked).toEqual([499]);
  });
});

describe('RefusalSaid: the types say the same before anything runs', () => {
  /** A writer's signature, as both editions declare theirs. */
  const takes = <const S extends Refusal>(said: RefusalSaid<S>, fields?: DoorFields): RefusalSaid<S> => {
    void fields;
    return said;
  };

  it('takes a refusal in the shape, and refuses the old fields, a stray field and a code written as a sentence', () => {
    const r: Refusal = { error: 'x', message: 'x' };
    expect(takes(r)).toBe(r);
    expect(takes({ error: 'address_unstated', message: 'x', messageNl: 'y' })).toEqual({ error: 'address_unstated', message: 'x', messageNl: 'y' });
    // @ts-expect-error — the old sentence field is no field of a refusal (D1).
    const old: Refusal = { error: 'x', message: 'x', reason: 'x' };
    // @ts-expect-error — nor beside it, as a door's own field.
    const asField = () => takes(r, { hint: 'x' });
    const withDetails = { error: 'invalid', message: 'x', details: [] };
    // @ts-expect-error — a door's own field handed in with the refusal's, not in `fields`.
    const stray = () => takes(withDetails);
    // @ts-expect-error — a sentence written as the code (D2).
    const sentence = () => takes({ error: 'unknown mapping', message: 'x' });
    // @ts-expect-error — a code with a dash (D2).
    const dashed = () => takes({ error: 'too-many', message: 'x' });
    // A code computed at run time is checked when it runs.
    const computed = (code: string) => () => takes({ error: code, message: 'x' });
    expect([old, asField, stray, sentence, dashed, computed].length).toBe(6);
  });
});

/**
 * A FAULT, IN THE SAME SHAPE (workplan 0182 §3 and T7). A fault on our side
 * answers a 500 with `error`, a code, and `message`, the sentence with its
 * reference, and nothing beside them: no Dutch, which the web says from the
 * reference, and none of the old fields. The API's `writeFault` and the
 * appliance's answer the body `faultBody` builds, so the two editions cannot
 * come to answer a fault in two shapes: the appliance's said its sentence as
 * `error` until 0182 T7, and its `removed_not_recorded` said it as `reason`.
 */
describe('faultBody: the body a fault answers', () => {
  const FAULTS = { name: 'writeFault', statusName: (status: number) => STATUS_CODES[status] };

  it('is the code and the sentence, and nothing else', () => {
    expect(faultBody(FAULTS, { error: 'unhandled', message: 'Something went wrong. Reference 0a1b2c3d.' })).toEqual({
      error: 'unhandled',
      message: 'Something went wrong. Reference 0a1b2c3d.',
    });
    expect(Object.keys(faultBody(FAULTS, { error: 'removed_not_recorded', message: 'The copy WAS removed.' }))).toEqual([
      'error',
      'message',
    ]);
  });

  it('will not build a code that is no code, 500 by its own name, or no sentence (D1, D2)', () => {
    const sentence =
      'Something went wrong answering this request — this is a fault in the appliance, not something your input caused.';
    expect(thrown(() => faultBody(FAULTS, { error: sentence, message: sentence }))).toMatch(/^writeFault: error .* is no code/);
    expect(thrown(() => faultBody(FAULTS, { error: 'internal_server_error', message: 'x' }))).toMatch(
      /error internal_server_error is 500's own name/,
    );
    expect(thrown(() => faultBody(FAULTS, { error: 'unhandled', message: ' ' }))).toMatch(/no message/);
  });

  it('will not build a fault with the old fields, or Dutch, beside its own', () => {
    for (const key of ['reason', 'reasonNl', 'hint', 'messageNl', 'details']) {
      const said = { error: 'removed_not_recorded', message: 'x', [key]: 'x' } as unknown as Fault;
      expect(thrown(() => faultBody(FAULTS, said))).toBe(
        `writeFault: removed_not_recorded says ${key}, which no fault says; a fault says its code and its sentence`,
      );
    }
    // As the appliance's `removed_not_recorded` answered until 0182 T7: no `message` at all.
    const old = { error: 'removed_not_recorded', reason: 'The copy WAS removed.' } as unknown as Fault;
    expect(thrown(() => faultBody(FAULTS, old))).toMatch(/has no message/);
  });

  it('the types say the same before anything runs', () => {
    const takes = <const F extends Fault>(said: FaultSaid<F>): FaultSaid<F> => said;
    expect(takes({ error: 'unhandled', message: 'x' })).toEqual({ error: 'unhandled', message: 'x' });
    // @ts-expect-error — the old sentence field is no field of a fault.
    const old: Fault = { error: 'x', message: 'x', reason: 'x' };
    // @ts-expect-error — nor Dutch: a fault is said in the reader's language by the web, from its reference.
    const dutch: Fault = { error: 'x', message: 'x', messageNl: 'x' };
    // @ts-expect-error — a sentence written as the code (D2).
    const sentence = () => takes({ error: 'Something went wrong', message: 'x' });
    expect([old, dutch, sentence].length).toBe(3);
  });
});
