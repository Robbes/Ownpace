// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The one writer for a refusal (workplan 0182 T1).
 *
 * A refusal said why in `message` in 330 answers and in `reason` in 180, and
 * `error` held a code in some and a sentence or a status's name in others
 * (0182 §2). The owner decided the shape on 2026-12-01, all as advised
 * (*"0182: all advised"*):
 *
 * - **`error`** is always a code: lowercase letters, digits and underscores,
 *   what a program matches, stable from release to release (D2). Never a
 *   sentence, and never the status's name, which the status already says.
 * - **`message`** is always there: one sentence for the person who pressed,
 *   ours, and never an error's own text (D1; #2288 made it the rule for a
 *   failed enqueue).
 * - **`messageNl`** is its Dutch, where the server has it (D3).
 * - **A door's own fields** stay beside them (`refused`, `nextPassAt`,
 *   `retryAfterMs`, a validation's `details` and the rest), and never under
 *   the refusal's own names or the old ones (`reason`, `reasonNl`, `hint`).
 *
 * Every refusal goes through this function. A fault goes through its 500
 * case, `writeFault`, in the same shape (0182 §3: every fault already went
 * through `serverFault`, "which becomes its 500 case"), and only
 * `server-fault.ts` calls that: `serverFault`, with a reference, and
 * `configurationFault`, whose sentence is the fix. That no refusal is written
 * anywhere else, and that nothing else takes the fault path, is held by
 * `every-refusal-goes-through-the-writer.unit.test.ts`.
 *
 * A call that breaks the shape throws, before anything is answered: it is a
 * mistake in our code, which the tests of the route that makes it find, and
 * the API's last error handler turns it into a fault with a reference rather
 * than a refusal in the wrong shape.
 */

import { STATUS_CODES } from 'node:http';
import type { Response } from 'express';
import type { Answerable } from './types/api.ts';

/** What a refusal says, in the shape every refusal answers (0182 §3). */
export interface Refusal {
  /** A code a program matches: lowercase letters, digits and underscores (D2). */
  readonly error: string;
  /** One sentence for the person who pressed, never an error's own text (D1). */
  readonly message: string;
  /** Its Dutch, where the server has it (D3). */
  readonly messageNl?: string;
  /** The old sentence fields are no fields of a refusal (D1, D3). */
  readonly reason?: never;
  readonly reasonNl?: never;
  readonly hint?: never;
}

/** A refusal's own fields: what `said` may hold, and nothing else. */
const A_REFUSALS_OWN = new Set(['error', 'message', 'messageNl']);

/** The names a door's own fields may not take: the refusal's own, and the old ones. */
const NOT_A_DOORS_FIELD = ['error', 'message', 'messageNl', 'reason', 'reasonNl', 'hint'] as const;

/** A door's own fields, beside the refusal. */
export type DoorFields = Readonly<Record<string, unknown>> & {
  readonly [K in (typeof NOT_A_DOORS_FIELD)[number]]?: never;
};

/**
 * A code, as far as its type can tell: lowercase, with no space, dash or dot
 * (D2). A code computed at run time is a `string`, and is checked when it runs.
 */
type CodeOf<C extends string> = string extends C
  ? C
  : C extends Lowercase<C>
    ? C extends `${string}${' ' | '-' | '.'}${string}`
      ? never
      : C
    : never;

/** No field but a refusal's own: a door's own go in `fields`. */
type OnlyARefusalsOwn<S> = { readonly [K in Exclude<keyof S, keyof Refusal>]: never };

/** A code: lowercase letters, digits and underscores, starting with a letter (D2). */
const CODE = /^[a-z][a-z0-9_]*$/;

/**
 * A status's name as a code would spell it: `Not Found`, `not_found`. The
 * answered status's own is no code, since the status already says it (D2);
 * another status's name is a code like any other (a 409 that answers
 * `not_found` when the link it would withdraw is gone).
 */
function asCode(name: string): string {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '')
    .join('_');
}

/**
 * The code and the sentence, checked as every answer of this file checks
 * them: a code that is a code and not the status's own name, and a sentence.
 */
function checkedCodeAndSentence(writer: string, status: number, said: { readonly error: unknown; readonly message: unknown }): void {
  if (typeof said.error !== 'string' || !CODE.test(said.error)) {
    throw new TypeError(
      `${writer}: error ${JSON.stringify(said.error)} is no code; a code is lowercase letters, digits and underscores`,
    );
  }
  const name = STATUS_CODES[status];
  if (name !== undefined && said.error === asCode(name)) {
    throw new TypeError(
      `${writer}: error ${said.error} is ${status}'s own name, which the status already says; the code says what was refused`,
    );
  }
  if (typeof said.message !== 'string' || said.message.trim() === '') {
    throw new TypeError(`${writer}: ${said.error} has no message, the sentence for the person who pressed`);
  }
}

/**
 * Answer a refusal: `status`, from 400 up and not 500, with `{ error,
 * message, messageNl? }` and the door's own fields beside them.
 *
 * `status` is a refusal's or a 5xx of ours with a sentence of ours (a 502
 * that says a job could not be queued, a 503); a 500 is a fault, said by
 * `server-fault.ts` through `writeFault`.
 *
 * `res` is a route's `Response`, or what a press answers into when nobody
 * pressed it over HTTP (`Answerable`: the live pass check's recorder, a
 * stored rotation's): the writer calls only `status(…).json(…)`.
 */
export function writeRefusal<const S extends Refusal>(
  res: Answerable,
  status: number,
  said: S & OnlyARefusalsOwn<S> & { readonly error: CodeOf<S['error']> },
  fields?: DoorFields,
): void {
  if (!Number.isInteger(status) || status < 400 || status > 599) {
    throw new RangeError(`writeRefusal: status ${status} is no refusal's; a refusal answers from 400 to 599`);
  }
  if (status === 500) {
    throw new RangeError('writeRefusal: a 500 is a fault on our side, said with a reference by serverFault');
  }
  checkedCodeAndSentence('writeRefusal', status, said);
  if (said.messageNl !== undefined) {
    if (typeof said.messageNl !== 'string') {
      throw new TypeError(`writeRefusal: ${said.error} has a messageNl that is no string; leave it out where there is no Dutch`);
    }
    if (said.messageNl.trim() === '') {
      throw new TypeError(`writeRefusal: ${said.error} has an empty messageNl; leave it out where there is no Dutch`);
    }
  }
  for (const key of Object.keys(said)) {
    if (!A_REFUSALS_OWN.has(key)) {
      throw new TypeError(
        `writeRefusal: ${said.error} says ${key}, which no refusal says; a door's own field goes in fields, and the sentence is message`,
      );
    }
  }
  for (const key of NOT_A_DOORS_FIELD) {
    if (fields && key in fields) {
      throw new TypeError(`writeRefusal: ${said.error} has a field of its own named ${key}, which is the refusal's`);
    }
  }
  res.status(status).json({
    error: said.error,
    message: said.message,
    ...(said.messageNl === undefined ? {} : { messageNl: said.messageNl }),
    ...fields,
  });
}

/**
 * What a fault says: a code and its sentence, and nothing else. No Dutch: the
 * web says a fault in the reader's language from its reference (`serverMessage`,
 * `answer.fault`), and a configuration fault speaks to the operator.
 */
export interface Fault {
  /** A code a program matches, as a refusal's: `list_failed`, `auth_not_configured`. */
  readonly error: string;
  /** The sentence: a fault on our side with its reference, or the setting that fixes it. */
  readonly message: string;
  readonly messageNl?: never;
  readonly reason?: never;
  readonly reasonNl?: never;
  readonly hint?: never;
}

/** A fault's own fields: what `said` may hold, and nothing else. */
const A_FAULTS_OWN = new Set(['error', 'message']);

/**
 * The writer's 500 case: answer a fault in the shape every refusal answers,
 * `{ error, message }` (0182 §3). Only `server-fault.ts` calls this
 * (`every-refusal-goes-through-the-writer.unit.test.ts` holds that), so a
 * route answers a fault with `serverFault`, never with a 500 of its own.
 * Like `writeRefusal`, a call that breaks the shape throws before anything is
 * answered.
 */
export function writeFault<const F extends Fault>(
  res: Response,
  said: F & { readonly [K in Exclude<keyof F, keyof Fault>]: never } & { readonly error: CodeOf<F['error']> },
): void {
  checkedCodeAndSentence('writeFault', 500, said);
  for (const key of Object.keys(said)) {
    if (!A_FAULTS_OWN.has(key)) {
      throw new TypeError(`writeFault: ${said.error} says ${key}, which no fault says; a fault says its code and its sentence`);
    }
  }
  res.status(500).json({ error: said.error, message: said.message });
}
