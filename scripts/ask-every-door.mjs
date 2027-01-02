#!/usr/bin/env node
// Copyright 2027 The Ownpace authors (Apache-2.0)

/**
 * EVERY DOOR OF THE API ASKED WITH MADE-UP REQUESTS, ON A STACK WITHOUT A
 * CONTAINER RUNTIME, AND WHAT ANSWERED FROM 500 UP NAMED (workplan 0178 T7).
 *
 * WHY, BESIDE SCHEMATHESIS. `scripts/schemathesis-report.mjs` scans the running
 * API on every pull request, and a server error there is red. Its report says
 * how many operations answered so and names none, on purpose: what a public
 * repository's runs show is public (the maintainer's answer of 2026-11-26). So
 * a red scan says THAT, and somebody has to find WHERE. Twice in three days
 * that took a search written anew (2026-12-31, 2027-01-02). This is that
 * search. It wants a Postgres on the machine and no containers, and it names
 * what it finds here, in this terminal, and nowhere else.
 *
 * It does not take the scan's place. It knows less of JSON Schema, and it
 * proves nothing by finding nothing.
 *
 * WHAT IT DOES. A database of its own, made on the cluster of
 * `scripts/local-pg.sh` and dropped again; both migration chains and the demo
 * seed in it; the jobs role and the queues; and the API from this checkout,
 * signed in by a secret of the run's own, as the scan composes them. Then each
 * operation of the description, in its own order, is asked `--each` times:
 *   - a right body with one place of it made wrong, and now and then a right
 *     one, or one made up throughout;
 *   - with the ids that stand in the database, which the answers show. A made-up
 *     id finds nothing, and most of a door is behind the row it names.
 * What is made up comes from `--seed` alone, so a run can be had again.
 *
 * THIS MACHINE AND NO OTHER. It asks 127.0.0.1, and refuses any other address:
 * it is no way to try a service that somebody uses (`askable`).
 *
 *   eval "$(./scripts/local-pg.sh up)"
 *   node scripts/ask-every-door.mjs --each 100 --seed 7
 *   node scripts/ask-every-door.mjs --only '/sharing' --each 2000
 *   node scripts/ask-every-door.mjs --close        # with what ends an organisation
 *   node scripts/ask-every-door.mjs --doors        # and the doors it never got through
 *
 * A DOOR IT NEVER GOT THROUGH was tried for its refusals alone, and so it is by
 * the scan: both make a body from the description, and one that is described as
 * *some object* is turned down at the door. `--doors` names them, with what each
 * said most. What it says is often that the description lacks a field.
 *
 * It exits 1 when something answered from 500 up, other than what is right on
 * a stack with no way out (`OUT_OF_REACH`, the scan's own list). A real one is
 * for the maintainer first (SECURITY.md), not for a public issue.
 *
 * Its guard is `scripts/a-fault-that-the-scan-only-counts.unit.test.ts`.
 */

import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  API_DESCRIPTION,
  FIRST_PERSON_SQL,
  INSTALL_THE_QUEUES,
  JOBS_ROLE_SQL,
  LOOPBACK,
  MEMBERS,
  OUT_OF_REACH,
  SCAN_API_REQUESTS_PER_MINUTE,
  freshSecrets,
  signToken,
} from './schemathesis-report.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------------------
// What is made up
// ---------------------------------------------------------------------------

/** The same numbers for every run of one seed (xorshift). */
export function randomOf(seed) {
  let x = (Number(seed) * 2654435761) % 4294967296 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}

/** Texts that nobody types: what a column, a path, a parser or the language itself trips over. */
export const ODD = [
  '', ' ', '\u0000', 'a\u0000b', '\ud800', 'x\udfff', '\u{1f600}', '0', '-1', 'null', 'true', '\u00ff\u0100', '\ufffe', "' OR 1=1 --",
  '%00', '../..', 'a'.repeat(5000), '9999999999999999999999', '\n\r\t', '{}', '[]', 'e\u0301', '\u202e', '1e999', 'NaN',
  '__proto__', 'constructor', 'toString',
];
/** Numbers at the edges of what a column, a date or a double holds. */
export const NUMBERS = [
  0, -0, 1, -1, 0.5, 1e-7, 255, 65536, 2147483647, 2147483648, -2147483649, 4294967296, 2 ** 53 - 1, 2 ** 53,
  2 ** 63, 1e21, 1e308, -1e308,
];
const DATES = [
  '2027-01-01T00:00:00Z', '0000-01-01T00:00:00Z', '0001-01-01T00:00:00Z', '9999-12-31T23:59:59Z', '+275760-09-13T00:00:00.000Z',
  '-000001-01-01T00:00:00Z', '2027-02-30T00:00:00Z', '2027-01-01', '2016-12-31T23:59:60Z', '294277-01-01T00:00:00Z',
];
const MAILS = ['a@b.example', 'x\u0000@b.example', '"a b"@c.example', `a@${'b'.repeat(300)}.example`, 'é@ü.example', 'a@b.example, c@d.example'];
const ADDRESSES = ['https://example.org/', 'http://127.0.0.1:1/', 'https://', 'javascript:x', 'https://a\u0000b/', 'http://[::1]:1/', 'https://127.0.0.1:99999/'];
/** What stands in the place of anything: the wrong kind of JSON, an object without a text of its own among it. */
const WRONG_KINDS = [null, [], {}, 0, '', true, [null], { a: 1 }, { toString: 1 }];

/** A schema, through its references. */
export function resolved(schema, description) {
  let at = schema;
  for (let n = 0; at?.$ref && n < 20; n += 1) {
    at = at.$ref.slice(2).split('/').reduce((o, k) => o?.[k.replace(/~1/g, '/').replace(/~0/g, '~')], description);
  }
  return at ?? {};
}

/** What answers have shown, by the field it stood under: the ids, the names and the keys there are. */
export class Shown {
  #by = new Map();
  learn(value, key = '') {
    if (Array.isArray(value)) return void value.slice(0, 20).forEach((v) => this.learn(v, key));
    if (value && typeof value === 'object') return void Object.entries(value).forEach(([k, v]) => this.learn(v, k));
    if (typeof value !== 'string' || value === '' || value.length >= 300) return;
    const known = this.#by.get(key) ?? [];
    if (!known.includes(value) && known.length < 400) known.push(value);
    this.#by.set(key, known);
  }
  of(key) {
    return this.#by.get(key) ?? [];
  }
}

/** A maker of requests, from one source of random numbers. */
export function maker(description, random, shown = new Shown()) {
  const chance = (p) => random() < p;
  const int = (n) => Math.floor(random() * n);
  const pick = (of) => of[int(of.length)];
  const hex = (n) => Array.from({ length: n }, () => int(16).toString(16)).join('');
  const uuid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-8${hex(3)}-${hex(12)}`;
  const text = (n) =>
    Array.from({ length: 1 + int(n) }, () => String.fromCodePoint(chance(0.7) ? 32 + int(95) : int(chance(0.5) ? 0x300 : 0xd7ff))).join('');
  /** Long, and it cannot be pressed together: what an index or a bounded column refuses. */
  const long = () => Array.from({ length: 2800 + int(3000) }, () => String.fromCodePoint(33 + int(90))).join('');

  const textFor = (schema, key, right) => {
    if (!right && chance(0.25)) return chance(0.1) ? long() : pick(ODD);
    const known = shown.of(key);
    if (known.length > 0 && chance(0.4)) return pick(known);
    if (schema.format === 'uuid' || /Id$/.test(key)) return shown.of('id').length > 0 && chance(0.4) ? pick(shown.of('id')) : uuid();
    if (/^date/.test(schema.format ?? '') || /(At|From|Until|date)$/i.test(key)) return right ? DATES[0] : pick(DATES);
    if (schema.format === 'email' || /mail/i.test(key)) return right ? MAILS[0] : pick(MAILS);
    if (schema.format === 'uri' || /url/i.test(key)) return right ? ADDRESSES[0] : pick(ADDRESSES);
    const ofHex = /^\^\[0-9a-f\]\{(\d+)\}\$$/.exec(schema.pattern ?? '');
    return ofHex ? hex(Number(ofHex[1])) : text(Math.min(schema.maxLength ?? 12, 40));
  };

  /** A value made up from a schema: as it asks for, or with something wrong here and there. */
  const valueOf = (of, { key = '', right = false, depth = 0 } = {}) => {
    const schema = resolved(of, description);
    const inside = (s, k = key) => valueOf(s, { key: k, right, depth: depth + 1 });
    if (depth > 7) return null;
    if (schema.allOf) return Object.assign({}, ...schema.allOf.map((s) => inside(s)).filter((v) => v && typeof v === 'object'));
    if (schema.oneOf ?? schema.anyOf) return inside(pick(schema.oneOf ?? schema.anyOf));
    if (!right && chance(0.07)) return pick([...WRONG_KINDS, pick(ODD), pick(NUMBERS)]);
    if (schema.const !== undefined) return schema.const;
    if (schema.enum) return right || chance(0.95) ? pick(schema.enum) : pick(ODD);
    const examples = [schema.examples ?? [], schema.example ?? []].flat();
    if (examples.length > 0 && chance(0.35)) return pick(examples);
    const kinds = [schema.type ?? (schema.properties ? 'object' : schema.items ? 'array' : 'string')].flat();
    switch (pick(kinds)) {
      case 'null':
        return null;
      case 'boolean':
        return chance(0.5);
      case 'integer':
      case 'number': {
        const [least, most] = [schema.minimum ?? 0, schema.maximum ?? 50];
        return !right && chance(0.5) ? pick([...NUMBERS, least - 1, most + 1]) : least + int(Math.min(most - least, 1e6) + 1);
      }
      case 'array':
        return Array.from({ length: !right && chance(0.1) ? 60 : Math.max(schema.minItems ?? 0, 1 + int(3)) }, () => inside(schema.items ?? {}));
      case 'object': {
        const entries = Object.entries(schema.properties ?? {})
          .filter(([k]) => (schema.required?.includes(k) ? right || chance(0.96) : chance(0.6)))
          .map(([k, s]) => [k, inside(s, k)]);
        if (typeof schema.additionalProperties === 'object') entries.push([right ? text(8) : pick(ODD), inside(schema.additionalProperties)]);
        return Object.fromEntries(entries);
      }
      default:
        return textFor(schema, key, right);
    }
  };

  /** The places of a value: each key and each index in it, however deep. */
  const placesOf = (value, at = []) =>
    value && typeof value === 'object' ? Object.keys(value).flatMap((k) => [[...at, k], ...placesOf(value[k], [...at, k])]) : [];
  /** One place of it made wrong, or taken out. */
  const spoiled = (value) => {
    const places = placesOf(value);
    if (places.length === 0) return value;
    const at = pick(places);
    const last = at[at.length - 1];
    const into = at.slice(0, -1).reduce((o, k) => o[k], value);
    if (!Array.isArray(into) && chance(0.1)) delete into[last];
    else into[last] = chance(0.07) ? long() : chance(0.6) ? pick(ODD) : pick([...NUMBERS, ...WRONG_KINDS, ...DATES]);
    return value;
  };

  const encoded = (value) => {
    try {
      return encodeURIComponent(typeof value === 'string' ? value : JSON.stringify(value));
    } catch {
      return '%ED%A0%80'; // Half a character, as a path would carry it.
    }
  };

  /** One request of an operation. `idFor` gives the id of a row that stands there, by the name of the place. */
  const requestOf = (operation, idFor = () => undefined) => {
    const how = random();
    const right = how < 0.55;
    const headers = {};
    const query = [];
    let path = operation.path;
    for (const place of operation.parameters) {
      const made = valueOf(place.schema ?? {}, { key: place.name, right });
      if (place.in === 'path') {
        const there = chance(0.1) ? pick(['__proto__', 'constructor', long()]) : chance(0.88) ? idFor(place.name, operation.path) : undefined;
        const value = there ?? made;
        path = path.replace(`{${place.name}}`, ['', '.', '..'].includes(value) ? '%20' : encoded(value));
      } else if (place.in === 'query' && (place.required || chance(0.6))) {
        query.push(`${encoded(place.name)}=${encoded(made)}`);
        if (!right && chance(0.1)) query.push(pick([query[0], `${encoded(place.name)}%5B%5D=1`, 'a=%zz', '__proto__=1']));
      } else if (place.in === 'header' && (place.required || chance(0.5))) {
        const value = String(typeof made === 'string' ? made : JSON.stringify(made)).replace(/[^\x21-\x7e]/g, '');
        if (value !== '') headers[place.name] = value;
      }
    }
    const content = resolved(operation.requestBody, description).content;
    let body;
    if (content && (right || !chance(0.05))) {
      const [type, { schema }] = pick(Object.entries(content));
      headers['content-type'] = type;
      const made = valueOf(schema ?? {}, { right });
      body = !right && chance(0.04) ? pick(['{', '', 'null', '"x"', '[']) : JSON.stringify(right && how > 0.1 ? spoiled(made) : made);
    }
    return { method: operation.method, url: `${path}${query.length > 0 ? `?${query.join('&')}` : ''}`, headers, body };
  };

  return { requestOf, valueOf, spoiled };
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

/** Every operation of a description, in its own order, which decides what the later ones find. */
export function operationsOf(description) {
  return Object.entries(description.paths).flatMap(([path, item]) =>
    METHODS.filter((m) => item[m]).map((m) => ({
      method: m.toUpperCase(),
      path,
      parameters: [...(item.parameters ?? []), ...(item[m].parameters ?? [])].map((p) => resolved(p, description)),
      requestBody: item[m].requestBody,
    })),
  );
}

// ---------------------------------------------------------------------------
// What is asked, and what is said of it
// ---------------------------------------------------------------------------

/** The only address this asks: this machine's own. Anything else is refused before a request leaves. */
export function askable(base) {
  const { protocol, hostname, username } = new URL(base);
  if (protocol !== 'http:' || hostname !== LOOPBACK || username !== '') {
    throw new Error(`this asks ${LOOPBACK} and nothing else, and not ${base}`);
  }
  return base.replace(/\/$/, '');
}

/** Whether an answer is a fault of ours: from 500 up, and not one that is right where nothing outside can be reached. */
export function isFault(operation, status) {
  return status >= 500 && !OUT_OF_REACH.some((one) => one.operation === `${operation.method} ${operation.path}` && one.status === String(status));
}

/** What ends an organisation, a migration or an account, so that what comes after it finds nothing. */
const ENDS = new Set([
  'DELETE /api/tenants/{tenantId}',
  'POST /api/tenants/{tenantId}/close',
  'DELETE /api/migrations/{mappingId}',
  'DELETE /api/connections/{id}',
]);

/**
 * Ask each operation `each` times, one after the other as the scan does, and
 * gather what answered with a fault, by operation and status: how often, and
 * the first request that got it.
 */
export async function askEveryDoor({ base, description, token, seed = 1, each = 100, only = '', close = false, idsOf = async () => ({}) }) {
  const at = askable(base);
  const shown = new Shown();
  const { requestOf } = maker(description, randomOf(seed), shown);
  const faults = new Map();
  const answers = new Map();
  /** What each operation said when it turned a request down, or that one got through. */
  const doors = new Map(operationsOf(description).map(({ method, path }) => [`${method} ${path}`, { through: false, refusals: new Map() }]));
  let there = {};
  const tries = randomOf(Number(seed) + 1);
  const idFor = (name, path) => {
    const rows = there[name === 'id' && path.startsWith('/api/connections') ? 'connectionId' : name];
    return rows?.length ? rows[Math.floor(tries() * rows.length)] : undefined;
  };
  const ask = async (operation) => {
    const { method, url, headers, body } = requestOf(operation, idFor);
    let res;
    try {
      res = await fetch(at + url, {
        method,
        redirect: 'manual',
        signal: globalThis.AbortSignal.timeout(30_000),
        headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(method === 'GET' ? {} : { body }),
      });
    } catch (err) {
      // A header that cannot be sent is not the API's. No answer at all is.
      if (err instanceof TypeError && !err.cause) return;
      res = { status: 599, text: async () => `no answer (${err.cause?.code ?? err.name})` };
    }
    const text = await res.text();
    answers.set(res.status, (answers.get(res.status) ?? 0) + 1);
    let said;
    try {
      said = JSON.parse(text);
      shown.learn(said);
    } catch {
      // A page or a table has no ids to learn.
    }
    const door = doors.get(`${operation.method} ${operation.path}`);
    if (res.status < 400) door.through = true;
    else {
      const refusal = `${res.status} ${said?.error ?? ''}: ${String(said?.message ?? '').slice(0, 160)}`;
      door.refusals.set(refusal, (door.refusals.get(refusal) ?? 0) + 1);
    }
    if (!isFault(operation, res.status)) return;
    const key = `${operation.method} ${operation.path} ${res.status}`;
    const first = faults.get(key) ?? { operation: `${operation.method} ${operation.path}`, status: res.status, times: 0, url, body: body ?? null, answer: text };
    faults.set(key, { ...first, times: first.times + 1 });
  };
  const operations = operationsOf(description);
  there = await idsOf();
  // Once over what can be read, to learn what there is.
  for (const operation of operations) if (operation.method === 'GET') await ask(operation);
  for (const operation of operations) {
    const name = `${operation.method} ${operation.path}`;
    if (!name.includes(only) || (!close && ENDS.has(name))) continue;
    there = await idsOf();
    for (let n = 0; n < each; n += 1) await ask(operation);
  }
  const closed = [...doors].filter(([, { through, refusals }]) => !through && refusals.size > 0);
  return {
    faults: [...faults.values()],
    answers,
    operations: operations.length,
    neverThrough: closed.map(([operation, { refusals }]) => ({ operation, mostly: [...refusals].sort((a, b) => b[1] - a[1])[0][0] })),
  };
}

// ---------------------------------------------------------------------------
// The stack: a database of its own, the seed, the queues and the API
// ---------------------------------------------------------------------------

/** The ids of what stands in the first organisation, by the name a path gives them. */
const IDS = {
  tenantId: 'select id from tenant where id = $1',
  mappingId: 'select id from mailbox_mapping where tenant_id = $1',
  connectionId: 'select id from connection where tenant_id = $1',
  personId: 'select id from person where tenant_id = $1',
  memberId: 'select id from tenant_member where tenant_id = $1',
  userId: 'select user_id as id from tenant_member where tenant_id = $1',
  grantId: 'select id from share_grant where tenant_id = $1',
  decisionId: 'select id from decision where tenant_id = $1',
  invoiceId: 'select id from invoice where tenant_id = $1',
  hash: 'select natural_key_hash as id from item where tenant_id = $1',
};
const FIRST_ORGANISATION = 'a0000000-0000-4000-8000-000000000001';

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer().once('error', reject);
    server.listen(0, LOOPBACK, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/** Compose the stack, hand it to `use`, and take it away again, whatever became of it. */
async function withStack(cluster, use) {
  const api = join(REPO_ROOT, 'apps/api');
  const { Client, Pool } = createRequire(join(api, 'package.json'))('pg');
  const name = `every_door_${process.pid}`;
  const secrets = freshSecrets();
  const to = (user) => Object.assign(new URL(cluster), { username: user, password: secrets.dbPassword, pathname: `/${name}` }).href;
  const once = async (url, statements) => {
    const client = new Client({ connectionString: url });
    await client.connect();
    try {
      for (const statement of statements) await client.query(statement);
    } finally {
      await client.end();
    }
  };
  const owner = new URL(cluster).username;
  const env = {
    ...process.env,
    DATABASE_URL: to(owner),
    APP_DATABASE_URL: to('app_user'),
    JOBS_DATABASE_URL: to('ownpace_jobs'),
    JWT_SECRET: secrets.jwtSecret,
    SECRET_ENCRYPTION_KEY: secrets.encryptionKey,
    NODE_ENV: 'development',
    API_MAX_REQUESTS_PER_MINUTE: String(SCAN_API_REQUESTS_PER_MINUTE),
    // What is off until an operator puts it on answers *not enabled*, and nothing behind it is tried.
    OWNPACE_WHO_WRITES: 'true',
    OWNPACE_WHO_WRITES_ACCOUNTS: 'true',
  };
  const node = (args, what) => {
    const ran = spawnSync(process.execPath, args, { cwd: api, env, encoding: 'utf8' });
    if (ran.status !== 0) throw new Error(`${what} did not finish:\n${ran.stderr.slice(-800)}`);
  };
  let served;
  let pool;
  await once(cluster, [`CREATE DATABASE ${name}`]);
  try {
    node(['src/scripts/seed-managed.ts'], 'the seed');
    await once(to(owner), [readFileSync(join(REPO_ROOT, JOBS_ROLE_SQL), 'utf8'), FIRST_PERSON_SQL]);
    node(['--input-type=module', '-e', INSTALL_THE_QUEUES], 'installing the queues');
    const port = await freePort();
    const base = `http://${LOOPBACK}:${port}`;
    served = spawn(process.execPath, ['src/index.ts'], { cwd: api, env: { ...env, API_PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    for (const from of [served.stdout, served.stderr]) from.on('data', (c) => (said = (said + c).slice(-4_000_000)));
    for (let n = 0; ; n += 1) {
      if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) break;
      if (n > 120 || served.exitCode !== null) throw new Error(`the API did not come up:\n${said.slice(-800)}`);
      await sleep(500);
    }
    pool = new Pool({ connectionString: to(owner), max: 1 });
    const idsOf = async () => {
      const there = {};
      for (const [place, query] of Object.entries(IDS)) there[place] = (await pool.query(query, [FIRST_ORGANISATION])).rows.map((r) => String(r.id));
      return there;
    };
    return await use({ base, idsOf, token: signToken(REPO_ROOT, secrets.jwtSecret, MEMBERS[0]), log: () => said });
  } finally {
    await pool?.end();
    served?.kill();
    await once(cluster, [`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`]);
  }
}

/** The lines of the API's own log under the reference that an answer gives, which say what threw. */
export function underItsReference(answer, log) {
  const reference = /Reference ([0-9a-f]{8})/.exec(answer)?.[1];
  const lines = log.split('\n');
  const at = reference === undefined ? -1 : lines.findIndex((line) => line.includes(reference));
  return at < 0 ? [] : lines.slice(at, at + 3);
}

/** What was asked for on the command line, or why it cannot be read. */
export function optionsOf(args) {
  const options = { seed: 1, each: 100, only: '', close: false, doors: false };
  for (let n = 0; n < args.length; n += 1) {
    const name = args[n].replace(/^--/, '');
    if ((name === 'close' || name === 'doors') && args[n].startsWith('--')) options[name] = true;
    else if (name === 'only' && args[n + 1] !== undefined) options.only = args[(n += 1)];
    else if ((name === 'seed' || name === 'each') && /^[1-9]\d*$/.test(args[n + 1] ?? '')) options[name] = Number(args[(n += 1)]);
    else throw new Error(`cannot read ${args.slice(n).join(' ')}: --seed <n> --each <n> --only <part of an operation> --close --doors`);
  }
  return options;
}

async function main() {
  const options = optionsOf(process.argv.slice(2));
  const cluster = process.env.TEST_DATABASE_URL;
  if (!cluster) throw new Error('no TEST_DATABASE_URL: eval "$(./scripts/local-pg.sh up)" makes a cluster and names it');
  askable(Object.assign(new URL(cluster.replace(/^postgres(ql)?:/, 'http:')), { username: '', password: '' }).href);
  const { parse } = createRequire(join(REPO_ROOT, 'package.json'))('yaml');
  const description = parse(readFileSync(join(REPO_ROOT, API_DESCRIPTION), 'utf8'));
  return withStack(cluster, async ({ log, ...stack }) => {
    const { faults, answers, operations, neverThrough } = await askEveryDoor({ ...stack, ...options, description });
    const count = [...answers].sort(([a], [b]) => a - b).map(([status, n]) => `${status}: ${n}`);
    console.log(`${[...answers.values()].reduce((a, b) => a + b, 0)} answers, ${operations} operations, seed ${options.seed}; ${count.join(', ')}`);
    if (options.doors) for (const { operation, mostly } of neverThrough) console.log(`never through ${operation}: mostly ${mostly}`);
    for (const { operation, status, times, url, body, answer } of faults) {
      console.log(`\n${operation} answered ${status}, ${times} times. The first:\n  ${url.slice(0, 400)}\n  ${String(body).slice(0, 800)}\n  ${answer.slice(0, 300)}`);
      for (const line of underItsReference(answer, log())) console.log(`  | ${line.slice(0, 300)}`);
    }
    console.log(faults.length === 0 ? '\nNothing answered from 500 up.' : '\nA real one is for the maintainer first (SECURITY.md), and not for a public issue.');
    return faults.length === 0 ? 0 : 1;
  });
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  main().then(
    (code) => process.exit(code),
    (err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(2);
    },
  );
}
