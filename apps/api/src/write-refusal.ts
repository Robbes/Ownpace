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
 * The shape's rules, and the body they build, are `refusalBody` in
 * `@openmig/shared` (`refusal-shape.ts`), which the appliance's own writer
 * answers too (0182 T4): one place for the rules, so the two editions cannot
 * come to answer two shapes. This writer puts that body on an Express
 * response.
 *
 * A call that breaks the shape throws, before anything is answered: it is a
 * mistake in our code, which the tests of the route that makes it find, and
 * the API's last error handler turns it into a fault with a reference rather
 * than a refusal in the wrong shape.
 */

import { STATUS_CODES } from 'node:http';
import type { Response } from 'express';
import {
  checkCodeAndSentence,
  refusalBody,
  type CodeOf,
  type DoorFields,
  type Refusal,
  type RefusalSaid,
  type RefusalWriter,
} from '@openmig/shared';
import type { Answerable } from './types/api.ts';

export type { DoorFields, Refusal } from '@openmig/shared';

/** This writer, as a call that breaks the shape is told: a 500 is `serverFault`'s. */
const THIS_WRITER: RefusalWriter = {
  name: 'writeRefusal',
  faults: 'serverFault',
  statusName: (status) => STATUS_CODES[status],
};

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
  said: RefusalSaid<S>,
  fields?: DoorFields,
): void {
  // Built first: a call that breaks the shape throws before the response is touched.
  const body = refusalBody(THIS_WRITER, status, said, fields);
  res.status(status).json(body);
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

/** The 500 case, as a call that breaks the shape is told. */
const FAULT_WRITER = { name: 'writeFault', statusName: (status: number) => STATUS_CODES[status] };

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
  checkCodeAndSentence(FAULT_WRITER, 500, said);
  for (const key of Object.keys(said)) {
    if (!A_FAULTS_OWN.has(key)) {
      throw new TypeError(`writeFault: ${said.error} says ${key}, which no fault says; a fault says its code and its sentence`);
    }
  }
  res.status(500).json({ error: said.error, message: said.message });
}
