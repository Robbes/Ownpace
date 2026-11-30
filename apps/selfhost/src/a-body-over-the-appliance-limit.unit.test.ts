// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A BODY OVER THE APPLIANCE'S LIMIT (the class of EX-06, an outside,
 * read-only check).
 *
 * `readJson` held whatever a request sent. It now reads at most
 * `APPLIANCE_BODY_LIMIT_BYTES`, 100 kB, as the API's parsers. What this holds,
 * on a request stream of its own:
 *  - a body of exactly the limit is read; one byte more is `BodyTooLarge`;
 *  - past the limit the reader stops collecting: it refuses before the body
 *    ends, takes no more of it, and lets the rest drain;
 *  - a declared length over the limit is refused before a byte is read;
 *  - an empty body is still `undefined`, and one that is not JSON still the
 *    parse's `SyntaxError`, the caller's 400; `readJsonOrNone` still reads it
 *    as no body, and passes the limit's refusal on;
 *  - `unlessTooLarge` lets a door keep its fallback for an unreadable body and
 *    still refuse one over the limit.
 * `a-body-over-the-limit-on-the-appliance.unit.test.ts` holds the answer, 413,
 * on the real appliance.
 */

import { describe, it, expect } from 'vitest';
import { PassThrough } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import { APPLIANCE_BODY_LIMIT_BYTES, BodyTooLarge, readJson, readJsonOrNone, unlessTooLarge } from './request-body.ts';

const LIMIT = APPLIANCE_BODY_LIMIT_BYTES;

/** A request stream: `headers`, and what a test writes into it. */
function aRequest(headers: Record<string, string> = {}): PassThrough & IncomingMessage {
  return Object.assign(new PassThrough(), { headers }) as unknown as PassThrough & IncomingMessage;
}

/** A JSON object of exactly `bytes` bytes. */
const jsonOf = (bytes: number) => `{"pad":"${'a'.repeat(bytes - '{"pad":""}'.length)}"}`;

describe('the limit', () => {
  it('is 100 kB, as the API takes', () => {
    expect(LIMIT).toBe(102_400);
  });

  it('reads a body of exactly the limit', async () => {
    const req = aRequest();
    const read = readJson(req);
    req.end(jsonOf(LIMIT));
    expect(((await read) as { pad: string }).pad).toHaveLength(LIMIT - 10);
  });

  it('refuses a body one byte over it', async () => {
    const req = aRequest();
    const read = readJson(req);
    req.end(jsonOf(LIMIT + 1));
    await expect(read).rejects.toBeInstanceOf(BodyTooLarge);
    await expect(read).rejects.toMatchObject({ status: 413, limit: LIMIT });
  });

  it('stops collecting past it: refused before the body ends, and no more of it taken', async () => {
    const req = aRequest();
    const read = readJson(req);
    req.write(Buffer.alloc(LIMIT, 0x61));
    req.write(Buffer.alloc(1, 0x61));
    // The body has not ended: the refusal does not wait for it.
    await expect(read).rejects.toBeInstanceOf(BodyTooLarge);
    expect(req.listenerCount('data')).toBe(0);
    expect(req.listenerCount('end')).toBe(0);
    // The rest drains, read by nobody: a megabyte more ends the stream.
    for (let i = 0; i < 16; i += 1) req.write(Buffer.alloc(64 * 1024, 0x61));
    const ended = new Promise<void>((resolve) => req.once('end', () => resolve()));
    req.end();
    await ended;
    expect(req.readableFlowing).toBe(true);
  });

  it('refuses a declared length over it before a byte is read', async () => {
    const req = aRequest({ 'content-length': String(LIMIT + 1) });
    let taken = 0;
    const read = readJson(req);
    await expect(read).rejects.toBeInstanceOf(BodyTooLarge);
    req.on('data', (c: Buffer) => {
      taken += c.length;
    });
    req.end('{}');
    await new Promise<void>((resolve) => req.once('end', () => resolve()));
    expect(taken).toBe(2);
    expect(req.listenerCount('data')).toBe(1);
  });

  it('reads a declared length of exactly it', async () => {
    const req = aRequest({ 'content-length': String(LIMIT) });
    const read = readJson(req);
    req.end(jsonOf(LIMIT));
    await expect(read).resolves.toBeTypeOf('object');
  });
});

describe('below the limit, as before', () => {
  it('reads an empty body as undefined', async () => {
    const req = aRequest();
    const read = readJson(req);
    req.end();
    await expect(read).resolves.toBeUndefined();
  });

  it('rejects a body that is not JSON with the parse’s SyntaxError', async () => {
    const req = aRequest();
    const read = readJson(req);
    req.end('{not json');
    await expect(read).rejects.toBeInstanceOf(SyntaxError);
  });

  it('rejects with the stream’s own error when the request fails', async () => {
    const req = aRequest();
    const read = readJson(req);
    req.destroy(new Error('aborted'));
    await expect(read).rejects.toThrow('aborted');
  });

  it('readJsonOrNone: no JSON is no body, and a body over the limit is still refused', async () => {
    const notJson = aRequest();
    const none = readJsonOrNone(notJson);
    notJson.end('{not json');
    await expect(none).resolves.toBeUndefined();

    const large = aRequest();
    const refused = readJsonOrNone(large);
    large.end(jsonOf(LIMIT + 1));
    await expect(refused).rejects.toBeInstanceOf(BodyTooLarge);
  });
});

describe('unlessTooLarge', () => {
  it('keeps a door’s fallback for a body it cannot read, and refuses one over the limit', () => {
    const fallback = unlessTooLarge({});
    expect(fallback(new SyntaxError('x'))).toEqual({});
    expect(fallback(new Error('aborted'))).toEqual({});
    expect(() => fallback(new BodyTooLarge(LIMIT))).toThrow(BodyTooLarge);
  });
});
