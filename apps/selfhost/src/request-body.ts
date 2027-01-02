// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE APPLIANCE'S OWN BODY READER, WITH A LIMIT (the class of EX-06, an
 * outside, read-only check of the API's parsers).
 *
 * The appliance is not Express: its routes read a JSON body through
 * `readJson`, which held whatever a request sent. It now reads at most
 * `APPLIANCE_BODY_LIMIT_BYTES`, the 100 kB the API's parsers take
 * (`API_BODY_LIMIT`, `apps/api/src/unreadable-body.ts`). Every route here
 * takes a small object: a state, a note of at most 1,000 characters, a
 * decision, an address pair, a digest, a report of an unreadable answer. The
 * same routes on the managed edition sit behind the API's 100 kB parser. So
 * no route here gets a larger limit; one that needs it gets its own, with
 * its reason beside it.
 *
 * Past the limit the reader stops collecting: it holds no byte more, lets the
 * rest of the body drain unread, and rejects with `BodyTooLarge`, which the
 * server's catch answers 413 and closes the connection after. A body whose
 * declared length is already over the limit is refused before a byte of it
 * is read. Below the limit an empty body is `undefined`, and a body that is not
 * JSON rejects with `BodyNotJson`, a `SyntaxError`: the caller's 400.
 *
 * A TEXT THAT NOTHING HERE CAN STORE (workplan 0178, A1): a NUL, half an emoji,
 * or a body nested so deep that it is not walked. Postgres refuses it, and the
 * press ended as a fault of the appliance. It rejects with `BodyUnstorable`, the
 * caller's 400 in the hosted edition's words (`unstorable-text.ts`). No door
 * reads such a body as no body: what was typed would be left out, and the press
 * done without it.
 */

import type { IncomingMessage } from 'node:http';
import { unstorableText, type Unstorable } from '@openmig/shared';

/** The largest body a route here reads: 100 kB, as the API's `API_BODY_LIMIT`. */
export const APPLIANCE_BODY_LIMIT_BYTES = 100 * 1024;

/** A body over the limit. The server answers it 413, as the caller's. */
export class BodyTooLarge extends Error {
  readonly status = 413;
  readonly limit: number;
  constructor(limit: number) {
    super(`the request body is larger than ${limit} bytes`);
    this.limit = limit;
    this.name = 'BodyTooLarge';
  }
}

/** A body with a text in it that nothing here can store. The server answers it 400, as the caller's. */
export class BodyUnstorable extends Error {
  readonly found: Unstorable;
  constructor(found: Unstorable) {
    super(`the request body holds a text that cannot be stored (${found})`);
    this.found = found;
    this.name = 'BodyUnstorable';
  }
}

/** A body that is not JSON. The server answers it 400, where a door has no answer of its own. */
export class BodyNotJson extends SyntaxError {
  constructor() {
    super('the request body is not JSON');
    this.name = 'BodyNotJson';
  }
}

/**
 * Read a JSON request body. The first appliance route to carry one is the
 * decision queue's resolve (0028 T1) — the owner's answer is the payload.
 * An empty body resolves to undefined; malformed JSON rejects, and the
 * caller answers its own 400, in a sentence of ours rather than the parser's
 * (workplan 0182 §3). A body over `limit` rejects with `BodyTooLarge`, and no
 * more of it is held; one with a text that cannot be stored, with
 * `BodyUnstorable`.
 */
export function readJson(req: IncomingMessage, limit: number = APPLIANCE_BODY_LIMIT_BYTES): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let held = 0;
    const onData = (c: Buffer) => {
      held += c.length;
      if (held > limit) {
        chunks.length = 0;
        tooLarge();
        return;
      }
      chunks.push(c);
    };
    const onEnd = () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve(undefined);
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        // Not the parser's own error: its message quotes the body.
        return reject(new BodyNotJson());
      }
      const found = unstorableText(body);
      if (found !== undefined) return reject(new BodyUnstorable(found));
      resolve(body);
    };
    const tooLarge = () => {
      req.off('data', onData);
      req.off('end', onEnd);
      // Flowing with no reader of its data: the rest is read and dropped,
      // never held, while the 413 goes out on a connection that then closes.
      req.resume();
      reject(new BodyTooLarge(limit));
    };
    req.on('error', reject);
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > limit) {
      tooLarge();
      return;
    }
    req.on('data', onData);
    req.on('end', onEnd);
  });
}

/**
 * `readJson`, with a body that is not JSON read as no body, for the two routes
 * whose own 400 says what to send when there is none. Only `BodyNotJson`:
 * anything else, such as a request the client cut short or a body over the
 * limit, goes on to the handler's catch (rule 9).
 */
export async function readJsonOrNone(req: IncomingMessage): Promise<unknown> {
  try {
    return await readJson(req);
  } catch (err) {
    if (err instanceof BodyNotJson) return undefined;
    throw err;
  }
}

/**
 * For a door that reads any body it cannot use as `fallback`: a body over the
 * limit, or with a text that cannot be stored, is still refused, never read as
 * the fallback and acted on. `readJson(req).catch(unlessRefused({}))`.
 */
export function unlessRefused<T>(fallback: T): (err: unknown) => T {
  return (err) => {
    if (err instanceof BodyTooLarge || err instanceof BodyUnstorable) throw err;
    return fallback;
  };
}
