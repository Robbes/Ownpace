// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A WRONG REQUEST IS NO FAULT OF THE APPLIANCE (workplan 0178, A1 and T7).
 *
 * The hosted edition is asked made-up requests on every pull request (the scan
 * of the running API), and a 500 there is a red build. The appliance has the
 * same doors, and nothing asked it. On 2027-01-02 it was asked for the first
 * time, and answered *this is a fault in the appliance, not something your
 * input caused* for `%` codes that are no text, for a NUL or half an emoji in a
 * body, for an id that is no id, and for a setup step sent without a body. A
 * reading of that mend found two more, an object without a text in the place of
 * one, and a word too long to be looked up by.
 *
 * So every door is asked here, on the real appliance over an in-process
 * database, with something on each list:
 *
 *  1. with an address that cannot be read, or that names nothing, beside what
 *     the door takes;
 *  2. where it reads a body: with none, with what is no JSON, with the wrong
 *     kind in each field and in all of them, and with a text that nothing here
 *     can store.
 *
 * Every answer is below 500, and a refusal says why in the one shape. The list
 * of doors is held to the source: a method and an address that are added to
 * `index.ts` as the others are written there, and are not on it, fail the
 * first case by name. A door in a file of its own has to be put on it by hand.
 */

import { createHash } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import {
  A_BODY_NESTED_TOO_DEEP,
  A_TEXT_WITH_A_NUL,
  A_TEXT_WITH_HALF_A_CHARACTER,
  MAX_NESTING,
  PATH_UNREADABLE,
  WHO_WRITES_SWITCH,
  log,
} from '@openmig/shared';
import { start, type SelfhostHandle } from './index.ts';
import { mappingSeed, uuidFromString } from './config-dir.ts';

// UUID family 0178a101-…, unused elsewhere in the repo.
const TENANT = '0178a101-e29b-41d4-a716-446655440001';
const MAPPING = '0178a101-e29b-41d4-a716-446655440002';
const GRANT = '0178a101-e29b-41d4-a716-446655440011';
const DECISION = '0178a101-e29b-41d4-a716-446655440021';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));
const key = (n: number): string => n.toString(16).padStart(64, '0');

/** Each door: its method, and its address with a right value in every place that takes one, in braces. */
const DOORS: ReadonlyArray<readonly ['GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', string]> = [
  ['GET', '/'],
  ['GET', '/healthz'],
  ['GET', '/version'],
  ['GET', '/metrics'],
  ['GET', '/scope-manifest'],
  ['GET', '/status'],
  ['GET', '/people'],
  ['POST', '/people'],
  ['POST', `/people/{${GRANT}}/migrations`],
  ['DELETE', `/people/{${GRANT}}`],
  ['POST', '/unreadable-answers'],
  ['GET', '/log'],
  ['GET', '/audit-export'],
  ['GET', '/attention'],
  ['GET', '/discovery'],
  ['GET', '/shared-addresses'],
  ['GET', '/shared-addresses/runbook'],
  ['GET', '/permissions/report'],
  ['GET', '/failures'],
  ['GET', '/moves'],
  ['GET', '/deletions'],
  ['GET', '/confirmed-list'],
  ['GET', '/confirmed-list/export'],
  ['GET', '/verify/report'],
  ['POST', '/verify/start'],
  ['POST', '/confirm'],
  ['GET', '/decisions'],
  ['GET', '/decisions/presets'],
  ['PUT', '/decisions/presets/{quota}'],
  ['POST', `/decisions/{${DECISION}}/resolve`],
  ['POST', `/decisions/{${DECISION}}/dismiss`],
  ['GET', '/setup/source/{dropbox}'],
  ['PUT', '/setup/source/{dropbox}/{create_app}'],
  ['GET', `/mappings/{${MAPPING}}/sharing`],
  ['POST', `/mappings/{${MAPPING}}/sharing/rescan`],
  ['POST', `/mappings/{${MAPPING}}/sharing/{${GRANT}}/decision`],
  ['POST', `/mappings/{${MAPPING}}/sharing/apply-all`],
  ['POST', `/mappings/{${MAPPING}}/sharing/apply-folder`],
  ['POST', `/mappings/{${MAPPING}}/sharing/announce`],
  ['GET', `/mappings/{${MAPPING}}/completion-report`],
  ['GET', `/mappings/{${MAPPING}}/runs`],
  ['GET', `/mappings/{${MAPPING}}/destination-space`],
  ['GET', `/mappings/{${MAPPING}}/finish/addresses`],
  ['POST', `/mappings/{${MAPPING}}/finish/mx-check`],
  ['GET', `/mappings/{${MAPPING}}/apply-deletions`],
  ['PATCH', `/mappings/{${MAPPING}}/apply-deletions`],
  ['POST', `/mappings/{${MAPPING}}/deletions`],
  ['POST', `/mappings/{${MAPPING}}/deletions/{${key(1)}}/keep`],
  ['POST', `/mappings/{${MAPPING}}/deletions/{${key(1)}}/apply`],
  ['POST', `/mappings/{${MAPPING}}/moves`],
  ['POST', `/mappings/{${MAPPING}}/moves/{${key(2)}}/keep`],
  ['POST', `/mappings/{${MAPPING}}/moves/{${key(2)}}/apply`],
  ['GET', `/mappings/{${MAPPING}}/moves/old-copies`],
  ['POST', `/mappings/{${MAPPING}}/moves/old-copies`],
  ['POST', `/mappings/{${MAPPING}}/moves/old-copies/stop`],
  ['GET', `/mappings/{${MAPPING}}/start-over`],
  ['POST', `/mappings/{${MAPPING}}/start-over`],
  ['POST', `/mappings/{${MAPPING}}/start-over/confirm`],
  ['POST', `/mappings/{${MAPPING}}/start-over/places`],
  ['POST', `/mappings/{${MAPPING}}/start-over/stop`],
  ['POST', `/mappings/{${MAPPING}}/failures`],
  ['POST', `/mappings/{${MAPPING}}/failures/{${key(3)}}/retry`],
  ['POST', `/mappings/{${MAPPING}}/domains/{email}/stop`],
  ['POST', `/mappings/{${MAPPING}}/domains/{email}/resume`],
  ['POST', `/mappings/{${MAPPING}}/domains/{email}/end`],
  ['POST', `/mappings/{${MAPPING}}/domains/{email}/keep`],
  ['POST', `/mappings/{${MAPPING}}/address-changes/apply`],
  ['PUT', `/mappings/{${MAPPING}}`],
  ['POST', `/mappings/{${MAPPING}}/start`],
  ['POST', `/mappings/{${MAPPING}}/run`],
  ['POST', `/mappings/{${MAPPING}}/finish`],
  // These two have files of their own.
  ['GET', '/address-changes'],
  ['POST', '/address-changes'],
  ['PUT', '/address-changes/{old@example.invalid}'],
  ['DELETE', '/address-changes/{old@example.invalid}'],
  ['GET', '/correspondents'],
  ['GET', `/correspondents/{${MAPPING}}`],
  ['DELETE', `/correspondents/{${MAPPING}}`],
  ['PUT', `/correspondents/{${MAPPING}}/consent`],
  ['POST', `/correspondents/{${MAPPING}}/scan`],
  ['GET', `/correspondents/{${MAPPING}}/senders/{${GRANT}}`],
  ['POST', `/correspondents/{${MAPPING}}/senders/{${GRANT}}/actions`],
];

const plain = (path: string): string => path.replace(/[{}]/g, '');
/** The door's address with another value in the place of each one it takes, one place at a time. */
const withAnother = (path: string, value: string): string[] => {
  const places = [...path.matchAll(/\{[^}]+\}/g)];
  return places.map((at) => plain(path.slice(0, at.index) + value + path.slice(at.index + at[0].length)));
};

/**
 * Every address in `index.ts`, as the source has it: an expression that a
 * request's address is held to, or the one address it is compared with. And
 * whether what stands between it and the next one reads a body.
 */
const SOURCE = readFileSync(join(import.meta.dirname, 'index.ts'), 'utf8');
const FOUND = [
  ...SOURCE.matchAll(/\/(\^(?:\\\/|\[[^\]\n]*\]|[^/\n])+\$)\/\.(?:exec|test)\(req\.url|req\.url(?:\?\.split\('\?'\)\[0\])? === '(\/[^']*)'/g),
];
const ROUTES = FOUND.map((m, at) => {
  const [, expression, address] = m;
  const fits = expression === undefined ? (path: string) => path === address : (path: string) => new RegExp(expression).test(path);
  // The method stands right before the address. Where it does not, it is asked after it, and the address alone is held to the list.
  const method = [...SOURCE.slice(Math.max(0, m.index - 130), m.index).matchAll(/req\.method === '([A-Z]+)'/g)].at(-1)?.[1];
  return { method, address: expression ?? address!, fits, reads: SOURCE.slice(m.index, FOUND[at + 1]?.index).includes('await readJson') };
});

/** Thousands of refusals, each with its own line, are not for this run's output. */
function quiet(): void {
  for (const level of ['info', 'warn', 'error'] as const) vi.spyOn(log, level).mockImplementation(() => {});
}
beforeEach(quiet);

const dirs: string[] = [];
const tempDir = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(dir);
  return dir;
};

let handle: SelfhostHandle;
let base = '';

beforeAll(async () => {
  quiet();
  // The list of who writes to you, which is off until its owner puts it on.
  vi.stubEnv(WHO_WRITES_SWITCH, 'true');
  vi.stubEnv('OPENMIG_TEST_NOPE', 'not-a-password');
  const cfg = tempDir('ownpace-wrong-cfg-');
  const dataDir = tempDir('ownpace-wrong-db-');
  const nowhere = { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' };
  const files = (user: string) => ({ type: 'webdav', url: `http://127.0.0.1:1/remote.php/dav/files/${user}/`, user, auth: nowhere });
  writeFileSync(
    join(cfg, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: { type: 'imap-oauth2', host: '127.0.0.1', port: 1, user: 'nobody@invalid', auth: nowhere },
      target: { type: 'jmap', baseUrl: 'http://127.0.0.1:1', user: 'nobody@invalid', auth: { ...nowhere, kind: 'basic' } },
      domains: { files: { enabled: true, source: files('old'), target: files('new') } },
    }),
  );
  const boot = () => start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: '127.0.0.1' });
  await (await boot()).stop();

  const driver = pgliteDriver({ dataDir });
  const conn = await driver.acquire();
  try {
    await conn.query(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status,
                         deletion_reported_at, moved_to_collection, moved_recorded_at, last_error, last_error_category)
       SELECT $1, $2, 'file', 'Foto', key, key, CASE WHEN n = 3 THEN 'failed' ELSE 'copied' END,
              CASE WHEN n = 1 THEN now() END, CASE WHEN n = 2 THEN 'Archief' END, CASE WHEN n = 2 THEN now() END,
              CASE WHEN n = 3 THEN 'MKCOL answered 404' END, CASE WHEN n = 3 THEN 'target_refused' END
       FROM unnest($3::text[], $4::int[]) AS row(key, n)`,
      [TENANT, ROW, [1, 2, 3].map(key), [1, 2, 3]],
    );
    await conn.query(
      `INSERT INTO share_grant (id, tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, raw, verdict, verdict_target)
       VALUES ($1, $2, $3, 'wrong', 'drive_item', 'Foto/een.jpg', 'anna@example.invalid', 'read', '{}', 'clean', 'a Nextcloud share')`,
      [GRANT, TENANT, ROW],
    );
    await conn.query(
      `INSERT INTO decision (id, tenant_id, mapping_id, category, summary) VALUES ($1, $2, $3, 'quota', 'Wat nu?')`,
      [DECISION, TENANT, ROW],
    );
  } finally {
    conn.release();
    await driver.end();
  }
  handle = await boot();
  base = `http://127.0.0.1:${handle.port}`;
}, 120_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await handle?.stop();
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

interface Answer {
  readonly asked: string;
  readonly status: number;
  readonly said: unknown;
}

async function ask(method: string, path: string, body?: string): Promise<Answer> {
  const res = await fetch(base + path, {
    method,
    redirect: 'manual',
    ...(body === undefined ? {} : { body, headers: { 'Content-Type': 'application/json' } }),
  });
  const text = await res.text();
  let said: unknown = text;
  try {
    said = JSON.parse(text);
  } catch {
    // A page, a table or a runbook is no JSON, and needs none.
  }
  return { asked: `${method} ${path}${body === undefined ? '' : ` ${body.slice(0, 120)}`}`, status: res.status, said };
}

/** What is wrong with an answer, or nothing: a fault of ours, or a refusal that does not say why in the one shape. */
function wrongWith({ asked, status, said }: Answer): string | undefined {
  const { error, message } = (typeof said === 'object' && said !== null ? said : {}) as { error?: unknown; message?: unknown };
  if (status >= 500) return `${asked} → ${status} ${String(error)}`;
  if (status >= 400 && (typeof error !== 'string' || typeof message !== 'string')) return `${asked} → ${status} without its words`;
  return undefined;
}

/** What nobody's page sends in the place of a text, a list, a tick or a number. */
const ODD: readonly unknown[] = [[null], { a: 1 }, { toString: 1 }, 7, false, null, '', ' x '];
/** A word that no list holds, longer than what Postgres can look up by, and that cannot be pressed together. */
const LONG = Array.from({ length: 40 }, (_, n) => createHash('sha512').update(String(n)).digest('base64url')).join('');
/** A right body for some door each, so that a wrong address is not passed over for the body it came with. */
const RIGHT = [undefined, '{"action":"auto"}', '{"action":"skip"}', '{"state":"done"}', '{"resolution":{}}', '{"action":"retry","domain":"file"}', '{"newAddress":"x@example.org"}'] as const;
const ACTIONS = [undefined, 'apply', 'done', 'skip', 'keep', 'retry', 'accept', 'auto', 'unsubscribe'] as const;
/** Each field that a door here reads from a body. */
const FIELDS = [
  'reason', 'grantee', 'note', 'confirmed', 'parentKey', 'confirmResend', 'locale', 'naturalKeyHashes', 'domain',
  'category', 'errorContains', 'digest', 'state', 'resolution', 'autoApplyRelocations', 'reference', 'notice',
  'pattern', 'status', 'oldAddress', 'newAddress', 'confirm', 'count', 'upTo', 'kinds', 'countedAt', 'goes', 'which',
] as const;

/** A body with `odd` in each of its fields, or in those that are named. */
const bodyOf = (action: string | undefined, odd: unknown, fields: readonly string[] = FIELDS): string =>
  JSON.stringify({ ...Object.fromEntries(fields.map((f) => [f, odd])), ...(action === undefined ? {} : { action }) });

const WRITES = DOORS.filter(([method]) => method !== 'GET' && method !== 'DELETE');
/**
 * The doors that read what is sent: by the source, and the three in files of their own. The two *Stop*s share their address with presses
 * that read a body, and read none themselves: to stop a removal nothing that is sent along may be wrong.
 */
const READS = WRITES.filter(
  ([, path]) =>
    !/\/(?:old-copies|start-over)\/stop$/.test(path) &&
    (ROUTES.some((route) => route.reads && route.fits(plain(path))) || /^\/address-changes|^\/correspondents\/.*(?:consent|actions)$/.test(path)),
);

describe('a wrong request, at every door of the appliance', () => {
  it('asks every door there is', () => {
    // Read from the source, so the reading itself is held to have found them.
    expect(ROUTES.length).toBeGreaterThan(50);
    expect(ROUTES.filter((route) => route.method !== undefined).length).toBeGreaterThan(45);
    expect(
      ROUTES.filter((route) => !DOORS.some(([method, path]) => (route.method ?? method) === method && route.fits(plain(path)))).map(
        (route) => `${route.method ?? ''} ${route.address}`,
      ),
    ).toEqual([]);
    expect(READS.length).toBeGreaterThan(15);
  });

  it('an address that cannot be read is refused in the hosted edition’s words, whichever door it was for', async () => {
    const wrong: string[] = [];
    for (const [method, path] of DOORS) {
      for (const [value, error, message] of [
        ['%ED', PATH_UNREADABLE.error, PATH_UNREADABLE.message],
        ['%zz', PATH_UNREADABLE.error, PATH_UNREADABLE.message],
        ['a%00b', 'nul_in_text', A_TEXT_WITH_A_NUL],
      ] as const) {
        for (const address of withAnother(path, value)) {
          const { asked, status, said } = await ask(method, address);
          const refusal = said as { error?: unknown; message?: unknown };
          if (status !== 400 || refusal.error !== error || refusal.message !== message) wrong.push(`${asked} → ${status}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  }, 60_000);

  it('an address that names nothing is no fault', async () => {
    const wrong: Array<string | undefined> = [];
    for (const [method, path] of DOORS) {
      const bodies = READS.some(([m, p]) => m === method && p === path) ? RIGHT : [undefined];
      for (const value of ['0', '%20', '..%2F..', "'", LONG, '%F0%9F%98%80', '__proto__', 'constructor', GRANT]) {
        for (const address of withAnother(path, value)) for (const body of bodies) wrong.push(wrongWith(await ask(method, address, body)));
      }
    }
    expect(wrong.filter(Boolean)).toEqual([]);
  }, 60_000);

  it('a query that is none of ours is no fault, and a NUL in one is refused', async () => {
    const wrong: Array<string | undefined> = [];
    for (const [method, path] of DOORS.filter(([m]) => m === 'GET')) {
      for (const name of ['since', 'before', 'beforeId', 'after', 'limit', 'level', 'event', 'reference', 'mappingId', 'mailbox', 'lang', 'all', 'search']) {
        for (const value of ['', '0', '-1', '100%', '%zz', '9'.repeat(30), '0000-01-01T00:00:00Z', "'", '[]']) {
          wrong.push(wrongWith(await ask(method, `${plain(path)}?${name}=${value}`)));
        }
      }
      const nul = await ask(method, `${plain(path)}?search=a%00b`);
      if (nul.status !== 400) wrong.push(`${nul.asked} → ${nul.status}`);
    }
    expect(wrong.filter(Boolean)).toEqual([]);
  }, 60_000);

  it('no body, no JSON, and the wrong kind in every field are no fault', async () => {
    const wrong: Array<string | undefined> = [];
    for (const [method, path] of WRITES) {
      for (const body of [undefined, '{', 'null', '[]', '7', '"x"', '{}']) {
        wrong.push(wrongWith(await ask(method, plain(path), body)));
      }
    }
    for (const [method, path] of READS) {
      for (const action of ACTIONS) {
        for (const odd of ODD) wrong.push(wrongWith(await ask(method, plain(path), bodyOf(action, odd))));
      }
      // Field by field as well: a door that asks one before another never comes to the second above.
      for (const field of ['action', ...FIELDS]) {
        for (const odd of ODD) for (const action of ['apply', 'retry']) wrong.push(wrongWith(await ask(method, plain(path), bodyOf(field === 'action' ? undefined : action, odd, [field]))));
      }
    }
    expect(wrong.filter(Boolean)).toEqual([]);
  }, 120_000);

  it('a text that nothing here can store is refused in the hosted edition’s words, and never left out', async () => {
    const wrong: string[] = [];
    for (const [method, path] of READS) {
      for (const [value, error, message] of [
        ['a\u0000b', 'nul_in_text', A_TEXT_WITH_A_NUL],
        ['a\ud83d', 'body_unreadable', A_TEXT_WITH_HALF_A_CHARACTER],
        [Array.from({ length: MAX_NESTING }).reduce<unknown>((inner) => [inner], 'x'), 'body_unreadable', A_BODY_NESTED_TOO_DEEP],
      ] as const) {
        const { asked, status, said } = await ask(method, plain(path), bodyOf('apply', value));
        const refusal = said as { error?: unknown; message?: unknown };
        if (status !== 400 || refusal.error !== error || refusal.message !== message) wrong.push(`${asked} → ${status} ${String(refusal.error)}`);
      }
    }
    expect(wrong).toEqual([]);
  }, 60_000);

  it('and the appliance still answers after all of them', async () => {
    expect((await ask('GET', '/healthz')).status).toBe(200);
    expect((await ask('GET', '/status')).status).toBe(200);
  });
});
