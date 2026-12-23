// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT THE ANSWER OF A TYPED HOST MAY TAKE: HOW MUCH, AND HOW LONG
 * (workplan 0136, 2026-12-23).
 *
 * A Test connects to a server somebody typed, and so does every other request
 * the managed API makes at a member's own host. How much that server answers,
 * and how long it takes over it, is the server's choice, and the API read the
 * answer whole, whatever its size. A Test that had run out of time answered
 * its person and went on reading behind that answer.
 *
 * So the work gets an ALLOWANCE: a number of bytes, all its answers together,
 * and an end. `tenantFetch` counts every answer it hands back as the caller
 * reads it, so after a compressed one is unpacked, and closes the connection
 * when the bytes are used up (`AnswerTooLarge`) or when the work is ended
 * (`TookTooLong`). A client that opens its own socket (imapflow) asks for the
 * allowance itself (`imap-within-an-allowance.ts`, `@openmig/connectors`).
 *
 * THE END HOLDS IN BOTH EDITIONS, THE SIZE ON MANAGED ALONE. `withProbeDeadline`
 * ends each Test at its deadline wherever it runs. The bytes are counted only
 * in a process that says so at its start (`holdAnswersToASize`), and that is
 * the managed API. The appliance's owner tests their own servers from their
 * own machine, and the worker copies files of any size, as they stream by, in
 * a process of its own with its own memory limit. In the managed API every
 * other request at a typed host has an allowance too, one for each answer, so
 * a door written later is held to it without asking.
 *
 * Each piece of work is its own `AsyncLocalStorage` store, as a Test's TLS
 * versions are (`tls-versions-seen.ts`), so two Tests at once never use each
 * other's allowance.
 *
 * NOT IN THE PACKAGE'S INDEX, which the browser loads: Node code imports it as
 * `@openmig/shared/what-an-answer-may-take`.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { ANSWER_TOO_LARGE } from './remote-refusal.ts';

const MB = 1024 * 1024;

/**
 * What one Test reads at most, all its answers together.
 *
 * The largest answer a Test asks for is one folder's listing (`Depth: 1`), at
 * some 500 to 700 bytes a file on Nextcloud, so this is a folder with more
 * than 20,000 files directly in it.
 */
export const MOST_A_TEST_READS = 16 * MB;

/** How much, and how long. */
export interface AllowanceSize {
  /** Counted only in a process that holds answers to a size (`holdAnswersToASize`). */
  readonly bytes: number;
  /** Ends the work this long after it began. Left out, whoever gave it ends it. */
  readonly ms?: number;
}

/**
 * What one answer may take outside a Test, in a process that holds answers to
 * a size: a permission report's folder, a share, a page of a provider's list.
 */
export const ONE_ANSWER: AllowanceSize = { bytes: 32 * MB, ms: 2 * 60 * 1000 };

/** The server sent more than the work may read. A screen's sentence is said from the code (`whatHappened`). */
export class AnswerTooLarge extends Error {
  readonly code = ANSWER_TOO_LARGE;

  constructor(bytes: number) {
    super(`The server sent more than is read here (${Math.round(bytes / MB)} MB), so the connection was closed.`);
    this.name = 'AnswerTooLarge';
  }
}

/** The work was ended before the server was done. A timeout, and coded as one. */
export class TookTooLong extends Error {
  readonly code = 'ETIMEDOUT';

  constructor() {
    super('The server had not finished its answer in time, so the connection was closed.');
    this.name = 'TookTooLong';
  }
}

/** What each answer outside a Test may take in this process, once it holds them to a size. */
let oneAnswer: AllowanceSize | undefined;

/**
 * Hold this process's answers to a size. The managed API calls it at start-up;
 * nothing else does. Returns the way to stop, which the guard uses.
 */
export function holdAnswersToASize(each: AllowanceSize = ONE_ANSWER): () => void {
  oneAnswer = each;
  return () => {
    oneAnswer = undefined;
  };
}

/** One piece of work's allowance. */
export class Allowance {
  /** Whether bytes are counted: only where this process holds answers to a size. */
  readonly counts: boolean = oneAnswer !== undefined;
  readonly #ending = new AbortController();
  readonly #bytes: number;
  #left: number;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(size: AllowanceSize) {
    this.#bytes = size.bytes;
    this.#left = size.bytes;
    if (size.ms !== undefined) {
      this.#timer = setTimeout(() => this.end(), size.ms);
      this.#timer.unref();
    }
  }

  /** Aborted when the work is ended: whatever it still has open is closed. */
  get signal(): AbortSignal {
    return this.#ending.signal;
  }

  /** Count these bytes, or refuse them when they are more than is left. */
  take(bytes: number): void {
    if (!this.counts) return;
    if (bytes > this.#left) throw new AnswerTooLarge(this.#bytes);
    this.#left -= bytes;
  }

  /**
   * What an answer had taken, given back: it was refused, so nobody holds it.
   * One folder with too many files then leaves the account's other kinds of
   * data to be measured.
   */
  giveBack(bytes: number): void {
    this.#left += bytes;
  }

  /** End the work: whatever it still has open is closed. A second end changes nothing. */
  end(reason: Error = new TookTooLong()): void {
    this.done();
    this.#ending.abort(reason);
  }

  /** The work is over by itself, with nothing left open. */
  done(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  /** Do this work within the allowance. */
  run<T>(work: () => T): T {
    return given.run(this, work);
  }
}

const given = new AsyncLocalStorage<Allowance>();

/** The allowance the work under way was given, or none. */
export function allowanceUnderWay(): Allowance | undefined {
  return given.getStore();
}

/** Do this work within an allowance of its own, and close whatever it left open when it is over. */
export async function withinAllowance<T>(size: AllowanceSize, work: () => Promise<T>): Promise<T> {
  const allowance = new Allowance(size);
  try {
    return await allowance.run(work);
  } finally {
    allowance.end();
  }
}

/**
 * Send a request, and hand back its answer held to what it may take: the
 * allowance of the work under way, or, in a process that holds answers to a
 * size, one of its own. With neither, the answer as it came.
 */
export async function answeredWithin(
  signal: AbortSignal | undefined,
  send: (signal: AbortSignal | undefined) => Promise<Response>,
): Promise<Response> {
  const underWay = allowanceUnderWay();
  const own = underWay === undefined && oneAnswer !== undefined ? new Allowance(oneAnswer) : undefined;
  const allowance = underWay ?? own;
  if (allowance === undefined) return send(signal);
  try {
    const answer = await send(
      signal === undefined ? allowance.signal : AbortSignal.any([signal, allowance.signal]),
    );
    return allowance.counts ? counted(answer, allowance, () => own?.done()) : answer;
  } catch (error) {
    own?.done();
    throw error;
  }
}

/**
 * The same answer, its body counted as it is read. A piece past the allowance
 * is refused before the reader sees it, and the connection is closed.
 *
 * A new `Response`, since a body can be replaced in no other way; `url` and
 * `redirected` are carried across, because a constructed one has neither.
 * `whenRead` is called when the body has been read, or let go.
 */
function counted(answer: Response, allowance: Allowance, whenRead: () => void): Response {
  if (answer.body === null) {
    whenRead();
    return answer;
  }
  const reader = answer.body.getReader();
  let taken = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            whenRead();
            return;
          }
          allowance.take(value.byteLength);
          taken += value.byteLength;
          controller.enqueue(value);
        } catch (error) {
          allowance.giveBack(taken);
          whenRead();
          // Closes the connection. What closing it answers is of no use: the
          // reader is told why it ended by the line below.
          reader.cancel(error).catch(() => undefined);
          throw error;
        }
      },
      cancel(reason) {
        whenRead();
        return reader.cancel(reason);
      },
    },
    // Read on demand: by default a piece is taken before anybody asks for it,
    // and counted against work that may never read it.
    { highWaterMark: 0 },
  );
  const held = new Response(body, {
    status: answer.status,
    statusText: answer.statusText,
    headers: answer.headers,
  });
  Object.defineProperties(held, { url: { value: answer.url }, redirected: { value: answer.redirected } });
  return held;
}
