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
 * Every refusal goes through this function, as every fault goes through
 * `serverFault` (`server-fault.ts`), which stays the one way to answer a 500:
 * a fault on our side, with a reference. That no refusal is written anywhere
 * else is held by `every-refusal-goes-through-the-writer.unit.test.ts`, whose
 * list of today's refusals written in place only shrinks, as the route groups
 * move here (0182 T3).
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
import { refusalBody, type DoorFields, type Refusal, type RefusalSaid, type RefusalWriter } from '@openmig/shared';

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
 * that says a job could not be queued, a 503); a 500 is a fault, said with a
 * reference by `serverFault`.
 */
export function writeRefusal<const S extends Refusal>(
  res: Response,
  status: number,
  said: RefusalSaid<S>,
  fields?: DoorFields,
): void {
  // Built first: a call that breaks the shape throws before the response is touched.
  const body = refusalBody(THIS_WRITER, status, said, fields);
  res.status(status).json(body);
}
