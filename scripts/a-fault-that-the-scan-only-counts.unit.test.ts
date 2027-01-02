// Copyright 2027 The Ownpace authors (Apache-2.0)

/**
 * A FAULT THAT THE SCAN ONLY COUNTS, NAMED ON A STACK OF ONE'S OWN (workplan
 * 0178 T7).
 *
 * The scan of the running API says how many operations answered with a server
 * error, and not which, for its summary is public. Finding the one behind a
 * red scan took a search written anew twice in three days, and
 * `scripts/ask-every-door.mjs` is that search. Its guard holds:
 *
 *  1. it names a door that falls over on a wrong kind of value, with the
 *     request that did it, and the same seed asks the same;
 *  2. it names the doors it never got through, with what they said most;
 *  3. it asks this machine and nothing else, whatever address it is given;
 *  4. it asks every operation of the description, in its order, and a right
 *     body has what the description requires;
 *  5. an answer that is right on a stack with no way out is no fault, by the
 *     scan's own list;
 *  6. the command line it cannot read is refused, and never guessed at.
 *
 * The stack it composes needs a Postgres, which a unit test has not.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import {
  ODD,
  Shown,
  askEveryDoor,
  askable,
  isFault,
  maker,
  operationsOf,
  optionsOf,
  randomOf,
  resolved,
  underItsReference,
} from './ask-every-door.mjs';
import { API_DESCRIPTION, LOOPBACK } from './schemathesis-report.mjs';

const API = parse(readFileSync(resolve(import.meta.dirname, '..', API_DESCRIPTION), 'utf8')) as {
  paths: Record<string, Record<string, unknown>>;
};

/** Three doors: one that reads a name without asking whether it is one, one that answers everybody, and one that nobody gets through. */
const SMALL = {
  openapi: '3.1.0',
  paths: {
    '/things/{id}/name': {
      put: {
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          content: { 'application/json': { schema: { type: 'object', required: ['name', 'kind'], properties: { name: { type: 'string' }, kind: { enum: ['big', 'small'] } } } } },
        },
      },
    },
    '/things': { get: { parameters: [{ name: 'size', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 9 } }] } },
    '/closed': { post: {} },
  },
};
const THING = '0178a703-e29b-41d4-a716-446655440001';

let server: Server;
let base = '';
/** Every request that came, as the server saw it. */
let came: string[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    let sent = '';
    req.on('data', (c: Buffer) => (sent += c.toString()));
    req.on('end', () => {
      came.push(`${req.method} ${req.url} ${sent}`);
      const say = (status: number, body: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      if (req.url!.startsWith('/things?') || req.url === '/things') return say(200, { things: [{ id: THING }] });
      if (req.url === '/closed') return say(409, { error: 'closed', message: 'This one is closed.' });
      if (!req.url!.includes(THING)) return say(404, { error: 'not_here', message: 'Nothing here.' });
      try {
        // THE FAULT: the name is taken for a text, and nobody asked whether it is one.
        return say(200, { name: (JSON.parse(sent) as { name?: string }).name!.trim() });
      } catch (err) {
        return say(err instanceof SyntaxError ? 400 : 500, { error: 'x', message: 'It failed. Reference 0a1b2c3d: look it up.' });
      }
    });
  });
  await new Promise<void>((listens) => server.listen(0, LOOPBACK, listens));
  base = `http://${LOOPBACK}:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((closed) => void server.close(() => closed())));

const search = async (seed: number) => {
  came = [];
  const found = await askEveryDoor({ base, description: SMALL, seed, each: 120, idsOf: async () => ({ id: [THING] }) });
  return { ...found, came };
};

describe('the search of every door', () => {
  it('names the door that falls over, with the request that did it, and asks the same again for the same seed', async () => {
    const first = await search(5);
    expect(first.faults).toMatchObject([{ operation: 'PUT /things/{id}/name', status: 500 }]);
    const [fault] = first.faults;
    expect(fault!.times).toBeGreaterThan(0);
    // What it says is what was sent: a name that is no text, or none.
    expect(typeof (JSON.parse(fault!.body ?? 'null') as { name?: unknown } | null)?.name).not.toBe('string');
    expect(first.came.some((one) => one === `PUT ${fault!.url} ${fault!.body}`)).toBe(true);
    expect((await search(5)).came).toEqual(first.came);
    expect((await search(6)).came).not.toEqual(first.came);
  });

  it('names a door that it never got through, and what that one said', async () => {
    const { neverThrough } = await search(5);
    expect(neverThrough).toEqual([{ operation: 'POST /closed', mostly: '409 closed: This one is closed.' }]);
  });

  it('asks this machine and nothing else', async () => {
    expect(askable('http://127.0.0.1:3971/')).toBe('http://127.0.0.1:3971');
    for (const other of ['https://example.org', 'http://example.org', 'https://127.0.0.1', 'http://localhost:3971', 'http://127.0.0.1.example.org', 'http://somebody@127.0.0.1', 'http://10.0.0.1', 'http://[::1]:80']) {
      expect(() => askable(other), other).toThrow(/this asks 127\.0\.0\.1 and nothing else/);
      came = [];
      await expect(askEveryDoor({ base: other, description: SMALL }), other).rejects.toThrow(/nothing else/);
    }
  });

  it('asks every operation of the description, in its own order', () => {
    const methods = ['get', 'post', 'put', 'patch', 'delete'];
    const described = Object.entries(API.paths).flatMap(([path, item]) => methods.filter((m) => item[m]).map((m) => `${m.toUpperCase()} ${path}`));
    expect(operationsOf(API).map(({ method, path }) => `${method} ${path}`)).toEqual(described);
    expect(described.length).toBeGreaterThan(200);
  });

  it('makes a right body that has what the description requires, for every door that takes one', () => {
    const { valueOf } = maker(API, randomOf(3));
    let asked = 0;
    for (const { method, path, requestBody } of operationsOf(API)) {
      const content = resolved(requestBody, API).content as Record<string, { schema: unknown }> | undefined;
      if (!content) continue;
      const schema = resolved(Object.values(content)[0]!.schema, API) as { required?: string[]; properties?: Record<string, { enum?: unknown[] }> };
      if (!schema.properties) continue;
      asked += 1;
      for (let n = 0; n < 5; n += 1) {
        const made = valueOf(schema, { right: true }) as Record<string, unknown>;
        for (const field of schema.required ?? []) expect(made, `${method} ${path}`).toHaveProperty(field);
        for (const [field, { enum: words }] of Object.entries(schema.properties)) {
          if (words && made[field] !== undefined) expect(words, `${method} ${path} ${field}`).toContain(made[field]);
        }
      }
    }
    expect(asked).toBeGreaterThan(50);
  });

  it('spoils one place of a value, and only one', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const right = { a: 'x', b: ['y', 'z'], c: { d: 'w' } };
      const made = maker(SMALL, randomOf(seed)).spoiled(structuredClone(right)) as typeof right;
      const same = [made.a === 'x', made.b?.[0] === 'y', made.b?.[1] === 'z', made.c?.d === 'w'].filter(Boolean).length;
      // A list or an object that is spoiled as a whole takes what is in it along.
      expect(same).toBeGreaterThanOrEqual(2);
      expect(same).toBeLessThan(4);
    }
    expect(ODD).toEqual(expect.arrayContaining(['\u0000', '\ud800', '__proto__', 'constructor']));
  });

  it('learns the ids that answers show, by the field that each stood under', () => {
    const shown = new Shown();
    shown.learn({ things: [{ id: THING, name: 'one' }, { id: THING }], next: null });
    expect([shown.of('id'), shown.of('name'), shown.of('next')]).toEqual([[THING], ['one'], []]);
  });

  it('takes an answer from 500 up for a fault, but for what the scan knows to be right', () => {
    const vat = { method: 'POST', path: '/api/billing/party/check-vat' };
    const other = { method: 'GET', path: '/api/me' };
    expect([isFault(other, 500), isFault(other, 503), isFault(other, 499), isFault(vat, 503), isFault(vat, 500)]).toEqual([true, true, false, false, true]);
  });

  it('finds the lines of the log under the reference of an answer', () => {
    const log = 'one\n[api] it failed [ref 0a1b2c3d]: TypeError: no\n    at here.ts:1\n    at there.ts:2\n    at last.ts:3\ntwo';
    expect(underItsReference('{"message":"It failed. Reference 0a1b2c3d: look it up."}', log)).toEqual(['[api] it failed [ref 0a1b2c3d]: TypeError: no', '    at here.ts:1', '    at there.ts:2']);
    expect([underItsReference('no reference', log), underItsReference('Reference 99999999', log)]).toEqual([[], []]);
  });

  it('reads its command line, or says what it cannot read', () => {
    expect(optionsOf([])).toEqual({ seed: 1, each: 100, only: '', close: false, doors: false });
    expect(optionsOf(['--seed', '7', '--each', '20', '--only', '/sharing', '--close', '--doors'])).toEqual({ seed: 7, each: 20, only: '/sharing', close: true, doors: true });
    for (const wrong of [['--seed'], ['--seed', 'x'], ['--each', '0'], ['--only'], ['--all'], ['close'], ['https://example.org']]) {
      expect(() => optionsOf(wrong), wrong.join(' ')).toThrow(/cannot read/);
    }
  });
});
