// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A BODY A CLIENT CANNOT SEND IS A REFUSAL, NOT A SILENCE (2026-12-25).
 *
 * The connectors' small HTTP clients send text: XML to a CalDAV or CardDAV
 * server, JSON to Google's and Microsoft's APIs. Each was written as a copy
 * of one before it, and each held the line `body: typeof body === 'string' ?
 * body : undefined`, which turns any other body into a request that goes out
 * EMPTY: a PUT that blanks what it was meant to write, answered 204, with
 * nothing anywhere saying why.
 *
 * The two DAV sources were given a refusal for it. Eight other copies kept
 * the line, the two DAV writers among them, whose own type allowed a
 * `Buffer`. An outside, read-only check that counts copied code named the
 * copies, and reading them one beside the other showed it (workplan 0006
 * §AK).
 *
 * Nothing hands any of these clients bytes today. The day something does, it
 * is told so, and nothing is sent. The rule stands here once, and every
 * client that sends text asks it:
 * `scripts/a-body-a-client-cannot-send.unit.test.ts` reads the sources for a
 * client that does not. The WebDAV clients carry files, as bytes and as
 * streams, and are not this.
 */

/** What a request is, as far as this rule reads it. */
export interface RequestWithABody {
  readonly method: string;
  readonly url: string;
  readonly body?: unknown;
}

/**
 * The body of `request` as a client that sends text sends it: the text, or
 * none. Anything else is refused, in a sentence that names `client` (as a
 * sentence starts: "The CalDAV target"), the method and the host. The path
 * stays out: it can hold somebody's address.
 */
export function textBodyOf(request: RequestWithABody, client: string): string | undefined {
  const { body } = request;
  if (body === undefined || typeof body === 'string') return body;
  const handed =
    body instanceof ReadableStream
      ? 'a stream'
      : ArrayBuffer.isView(body) || body instanceof ArrayBuffer
        ? 'bytes'
        : 'a body that is not text';
  throw new Error(
    `${client} sends text, and was handed ${handed} for ${request.method} to ${hostOf(request.url)}. ` +
      'It refuses rather than send the request without its body: a write without it empties what it was meant to change, and reports success.',
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'an address that does not parse';
  }
}
