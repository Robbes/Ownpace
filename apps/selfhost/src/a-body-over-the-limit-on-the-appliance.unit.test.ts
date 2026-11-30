// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A BODY OVER THE LIMIT, ON THE APPLIANCE (the class of EX-06, an outside,
 * read-only check).
 *
 * What this holds, on the real appliance over PGlite (`request-body.ts` holds
 * the reader itself):
 *  - a body of exactly 100 kB reaches the door, which answers it as before;
 *  - one byte more is 413 `body_too_large`, as the caller's, with the
 *    connection closed after it, whether its length is declared or it comes
 *    in chunks;
 *  - the doors that read any body they cannot use as an empty one, or as
 *    none, still refuse a body over the limit, rather than act on it;
 *  - it is logged as a refusal, not as a failure of the appliance.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start, type SelfhostHandle } from './index.ts';
import { APPLIANCE_BODY_LIMIT_BYTES } from './request-body.ts';

/** Registered, and removed after the file, as `decisions-routes.unit.test.ts` explains. */
const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

// UUID family 0006e771-…, unused elsewhere in the repo.
const TENANT = '0006e771-e29b-41d4-a716-446655440001';
const MAPPING = '0006e771-e29b-41d4-a716-446655440002';

const PRESET = '/decisions/presets/new_mailbox';
const LANE = `/mappings/${MAPPING}`;

let handle: SelfhostHandle;
let base: string;

beforeAll(async () => {
  const configDir = tempDir('ownpace-over-limit-cfg-');
  writeFileSync(
    join(configDir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: {
        type: 'imap-oauth2',
        host: '127.0.0.1',
        port: 1,
        user: 'nobody@invalid',
        auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
      },
      target: {
        type: 'jmap',
        baseUrl: 'http://127.0.0.1:1',
        user: 'nobody@invalid',
        auth: { kind: 'basic', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
      },
      domains: {},
    }),
  );
  handle = await start({
    persistence: 'pglite',
    pgliteDataDir: tempDir('ownpace-over-limit-db-'),
    configDir,
    port: 0,
    host: '127.0.0.1',
  });
  base = `http://127.0.0.1:${handle.port}`;
}, 120_000);

afterAll(async () => {
  await handle?.stop();
});

const LIMIT = APPLIANCE_BODY_LIMIT_BYTES;
/** A JSON object of exactly `bytes` bytes. */
const jsonOf = (bytes: number) => `{"pad":"${'a'.repeat(bytes - '{"pad":""}'.length)}"}`;

const send = (method: string, path: string, body: string) =>
  fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json' }, body });

/** A body sent in chunks, with no length declared: the reader counts what arrives. */
function sentInChunks(path: string, body: string): Promise<{ status: number; connection: string | undefined; text: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port: handle.port, method: 'PUT', path, headers: { 'content-type': 'application/json', 'transfer-encoding': 'chunked' } },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode!, connection: res.headers.connection, text: Buffer.concat(chunks).toString('utf8') }));
      },
    );
    req.on('error', reject);
    for (let at = 0; at < body.length; at += 16 * 1024) req.write(body.slice(at, at + 16 * 1024));
    req.end();
  });
}

const TOO_LARGE = { error: 'body_too_large', message: 'The request body is too large for this appliance.' };

describe('the limit on the appliance', () => {
  it('lets a body of exactly 100 kB reach the door, which answers it as before', async () => {
    const res = await send('PUT', LANE, jsonOf(LIMIT));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('invalid_request');
  });

  it('answers a body one byte over it 413, and closes the connection', async () => {
    const warned: unknown[][] = [];
    const warn = vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
      warned.push(args);
    });
    const failed = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await send('PUT', LANE, jsonOf(LIMIT + 1));
      expect(res.status).toBe(413);
      expect(res.headers.get('connection')).toBe('close');
      expect(await res.json()).toEqual(TOO_LARGE);
      expect(warned.some((args) => String(args[0]).includes(`refused a PUT to ${LANE}: its body is over ${LIMIT} bytes`))).toBe(true);
      expect(failed).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      failed.mockRestore();
    }
  });

  it('counts a body sent in chunks: exactly the limit reaches the door, one byte more is 413', async () => {
    const atLimit = await sentInChunks(LANE, jsonOf(LIMIT));
    expect(atLimit.status).toBe(400);
    const over = await sentInChunks(LANE, jsonOf(LIMIT + 1));
    expect(over.status).toBe(413);
    expect(over.connection).toBe('close');
    expect(JSON.parse(over.text)).toEqual(TOO_LARGE);
  });

  it.each([
    ['PUT', PRESET, 'reads no JSON as no body'],
    ['POST', `/mappings/${MAPPING}/sharing/apply-all`, 'reads any body it cannot use as an empty one'],
    ['POST', `/mappings/${MAPPING}/sharing/announce`, 'reads any body it cannot use as an empty one'],
    ['POST', '/decisions/0006e771-e29b-41d4-a716-446655440009/resolve', 'answers a body it cannot read 400'],
    ['POST', '/unreadable-answers', 'reads any body it cannot use as none'],
  ])('%s %s, a door that %s, refuses a body over the limit 413', async (method, path) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const res = await send(method, path, jsonOf(LIMIT + 1));
      expect(res.status).toBe(413);
      expect(await res.json()).toEqual(TOO_LARGE);
    } finally {
      warn.mockRestore();
    }
  });
});
