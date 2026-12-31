// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A BODY THE API COULD NOT READ IS THE CALLER'S 4xx, NOT OUR 500.
 *
 * `express.json()` and `express.urlencoded()` refuse a body that is not JSON,
 * that is too large, or that is in a charset or an encoding they do not read.
 * They hand the refusal on as an error. Until 2026-10-04 that error reached
 * the API's last handler, which answers every error 500 "a fault on our side"
 * and logs the error object. For a body that would not parse, that object
 * carries the raw text as `body`, and its message can quote part of it. So on
 * `POST /api/access-requests` a stranger's address, their note and the spam
 * trap's value reached the log, though that route keeps the name and the note
 * out of it (§17). Found by #1490's review (workplan 0093).
 *
 * Now such a refusal is answered here, just before that handler: with the
 * status the parser gave it (400, 413 or 415), in the API's refusal shape
 * `{ error, message }`, and with nothing of the body in it. The log gets one
 * line: the parser's type, the method and the path, with a link in the path
 * written as the access log writes it, and no query (`access-log.ts`). Never
 * the body, and never the parser's message, which can quote it.
 *
 * A compressed body that does not decompress is refused too. body-parser
 * reads gzip, deflate and br, and when the bytes are not that format (or the
 * stream is cut short), zlib's own error comes back as a 400 with no `type`.
 * So the parsers are mounted through `readingTheBody`, which marks every
 * error they hand on: a 4xx from a parser is the caller's, whatever its
 * shape. Found by the review of this fix.
 *
 * A TEXT WITH A NUL BYTE (U+0000) in a body a parser read, in the query, or in
 * the path is the caller's 400 too, answered by `readingTheBody` before any
 * handler: Postgres stores no NUL in a `text` column and refused the statement,
 * which the API answered 500 (workplan 0178, A1). So is a body nested deeper than
 * `MAX_NESTING`, which the walk for a NUL does not go into (0006 §AD), and a
 * text with half a character in it, half an emoji left alone (0178,
 * 2026-12-29): JSON carries one as `\ud83d`, and Postgres refuses it in a
 * `jsonb` column.
 * What is not the caller's goes on to `serverFault`: any error that is not
 * the parser's, and the parser's own 5xx (a stream it could not read). The
 * report route answers its own parser's refusals itself, in words for its
 * form (`routes/problem-reports.ts`); it logs nothing of the body either.
 */

import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { hasHalfACharacter, log } from '@openmig/shared';
import { loggableUrl } from './access-log.ts';
import { writeRefusal } from './write-refusal.ts';

/**
 * THE LARGEST BODY THE API'S OWN PARSERS READ (EX-06, an outside, read-only
 * check): the JSON parser and the form parser `index.ts` mounts for every
 * route. Written out rather than left to body-parser's default, which is the
 * same 100 kB, so a parser added without a limit stands out, and so a change
 * of default upstream changes nothing here. Without a limit, one request could
 * hold as much of the server's memory as it sends.
 *
 * No route needs more, save one: "Report a problem" carries a screenshot and
 * parses with `PROBLEM_REPORT_BODY_LIMIT` (`problem-report.ts`), on its own
 * route, mounted before these. A route that needs more gets its own limit
 * there, with its reason; this one is not raised for it.
 */
export const API_BODY_LIMIT = '100kb';

/** A body the parser refused, and how the API answers it. */
export interface BodyRefusal {
  /** The parser's own status: 400, 413 or 415, or another 4xx it gave. */
  readonly status: number;
  /** The parser's name for the refusal, such as `entity.parse.failed`. */
  readonly type: string;
  readonly error: string;
  readonly message: string;
}

/**
 * How body-parser and raw-body name a refusal: words joined by dots. Only a
 * name of that shape is written to the log; a `type` of another shape is not
 * the parser's.
 */
const PARSER_WORD = /^[a-z]+$/i;

/**
 * Whether `type` is a parser's name: two or more letter-only words joined by
 * dots. The words are split at the dots and each is matched alone, so the time taken is
 * in proportion to the text; it accepts exactly what `^[a-z]+(?:\.[a-z]+)+$`
 * (case-insensitive) did (JS-04).
 */
export function isParserType(type: string): boolean {
  const words = type.split('.');
  return words.length >= 2 && words.every((word) => PARSER_WORD.test(word));
}

/** Every error a body parser mounted through `readingTheBody` handed on. */
const handedOnByAParser = new WeakSet<object>();

/**
 * `parser`, with every error it hands on marked as the parser's. Mount each
 * body parser through this: `app.use(readingTheBody(express.json({ limit })))`.
 */
export function readingTheBody(parser: RequestHandler): RequestHandler {
  return (req, res, next) => {
    void parser(req, res, (err?: unknown) => {
      if (typeof err === 'object' && err !== null) handedOnByAParser.add(err);
      if (err) {
        next(err);
        return;
      }
      // A TEXT WITH A NUL BYTE (workplan 0178, A1). Postgres stores no NUL in
      // a `text` column and refuses the whole statement, which the API
      // answered 500. So a body this parser read, or the query, that holds
      // one in a string or a key is the caller's 400, before any handler,
      // and nothing of the text is echoed. A raw body (a Buffer) is not
      // walked: there a zero byte is ordinary. The path is read as it came
      // (`%00`): no route has decoded its parameters yet (2026-12-31).
      const found = req.path.includes('%00') ? 'nul' : (unstorableText(req.body) ?? unstorableText(req.query));
      if (found === 'nul') {
        // A code where `error` said `Bad request`, the status's name (0182 T3).
        writeRefusal(res, 400, { error: 'nul_in_text', message: A_TEXT_WITH_A_NUL });
        return;
      }
      // Nested past what the walk goes into (0006 §AD): a NUL below it would
      // go on unseen, so the body is refused as one this service cannot read.
      if (found === 'too_deep') {
        writeRefusal(res, 400, { error: 'body_unreadable', message: A_BODY_NESTED_TOO_DEEP });
        return;
      }
      if (found === 'half_a_character') {
        writeRefusal(res, 400, { error: 'body_unreadable', message: A_TEXT_WITH_HALF_A_CHARACTER });
        return;
      }
      next();
    });
  };
}

/**
 * How many levels of objects and arrays a body may nest, the body's own object
 * or array being the first: how deep `unstorableText` walks (0006 §AD: an
 * outside, read-only check of 2026-12-20, RSK-01).
 *
 * No parser stops a deeper body first. Express 5's JSON parser is `JSON.parse`,
 * which sets no depth, and 100 kB of `[` is fifty thousand levels. The walk
 * once stopped here and said "no NUL", so a NUL nested deeper went on to its
 * handler and could end in the 500 this module answers for; a walk with no
 * bound would end in a RangeError instead. So a body nested deeper is the
 * caller's 400. The form parser (`extended: false`) and Express 5's query
 * parser give flat values: only a JSON body nests.
 */
export const MAX_NESTING = 64;

/** Why nothing here can store a text, or a body: what `unstorableText` found. */
export type Unstorable = 'nul' | 'half_a_character' | 'too_deep';

/** One text: a NUL in it, half a character in it, or neither. */
function unstorable(text: string): Unstorable | undefined {
  if (text.includes('\u0000')) return 'nul';
  return hasHalfACharacter(text) ? 'half_a_character' : undefined;
}

/**
 * What a parsed body or query holds that nothing here can store: a NUL
 * (U+0000) in a string or a key (`nul`), half a character in one
 * (`half_a_character`), or objects and arrays nested past `MAX_NESTING`
 * (`too_deep`), whichever the walk meets first; or none of them.
 */
export function unstorableText(value: unknown, depth = 0): Unstorable | undefined {
  if (typeof value === 'string') return unstorable(value);
  if (value === null || typeof value !== 'object' || Buffer.isBuffer(value) || ArrayBuffer.isView(value)) return undefined;
  if (depth >= MAX_NESTING) return 'too_deep';
  const entries: Iterable<readonly [string | undefined, unknown]> = Array.isArray(value)
    ? value.map((v) => [undefined, v] as const)
    : Object.entries(value);
  for (const [key, v] of entries) {
    const found = (key === undefined ? undefined : unstorable(key)) ?? unstorableText(v, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Whether a body parser mounted through `readingTheBody` handed on `err`. */
export function handedOnByABodyParser(err: unknown): boolean {
  return typeof err === 'object' && err !== null && handedOnByAParser.has(err);
}

/**
 * The refusal, when `err` is the parser refusing what the caller sent: a
 * 4xx status, and a `type` the parser names or a parser that handed it on.
 * Anything else is not the caller's.
 */
export function bodyRefusal(err: unknown): BodyRefusal | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const { type, status, statusCode } = err as { type?: unknown; status?: unknown; statusCode?: unknown };
  const code = typeof status === 'number' ? status : statusCode;
  const named = typeof type === 'string' && isParserType(type);
  if (!named && !handedOnByABodyParser(err)) return undefined;
  if (typeof code !== 'number' || !Number.isInteger(code) || code < 400 || code > 499) return undefined;
  if (!named) {
    // The stream's own error, which raw-body hands on as it is and
    // body-parser wraps as a 400: for a compressed body, zlib's. The log
    // gets a fixed name, never that error's message or code.
    return {
      status: code,
      type: 'content.decode.failed',
      error: 'body_unreadable',
      message: 'The request body could not be read.',
    };
  }
  if (code === 413) {
    return { status: code, type, error: 'body_too_large', message: 'The request body is too large for this service.' };
  }
  if (code === 415) {
    return {
      status: code,
      type,
      error: 'body_encoding_unsupported',
      message: 'The request body is in a charset or a content encoding this service does not read.',
    };
  }
  // The JSON parser's refusal is the `SyntaxError` that `JSON.parse` threw.
  if (type === 'entity.parse.failed' && err instanceof SyntaxError) {
    return { status: code, type, error: 'body_not_json', message: 'The request body could not be read as JSON.' };
  }
  return { status: code, type, error: 'body_unreadable', message: 'The request body could not be read.' };
}

/**
 * Express error middleware: answers a refused body as the caller's, and
 * passes every other error on. Mounted just before the API's last handler.
 */
export function unreadableBody(err: unknown, req: Request, res: Response, next: NextFunction): void {
  const refusal = bodyRefusal(err);
  if (!refusal) {
    next(err);
    return;
  }
  // The path only: `req.path` has no query, and `loggableUrl` writes a link
  // in it as `:link`, as the access log does.
  const path = loggableUrl(`${req.baseUrl ?? ''}${req.path ?? ''}` || undefined);
  log.info(`[api] ${req.method} ${path}: a body the parser could not read (${refusal.type}), answered ${refusal.status}`);
  writeRefusal(res, refusal.status, { error: refusal.error, message: refusal.message });
}

/** Said for a text with a NUL byte, which nothing here can store (`readingTheBody`). */
export const A_TEXT_WITH_A_NUL = 'A text in this request holds a NUL character, which cannot be stored.';

/** Said for a text with half a character in it, under `body_unreadable` (`readingTheBody`). */
export const A_TEXT_WITH_HALF_A_CHARACTER =
  'A text in this request holds half of a character, such as half of an emoji, which cannot be stored.';

/** Said for a body nested past `MAX_NESTING`, under `body_unreadable` (`readingTheBody`). */
export const A_BODY_NESTED_TOO_DEEP =
  `The request body nests objects and arrays deeper than ${MAX_NESTING} levels, which this service does not read.`;
