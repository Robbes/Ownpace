// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE APPLIANCE'S ONE WRITER FOR A REFUSAL (workplan 0182 T4).
 *
 * The appliance said why in `message` in some refusals, in `reason` in others,
 * in a `hint` or nowhere, and `error` held a code in some and a sentence in
 * others (0182 §2.2). The owner decided that the appliance answers in the
 * managed API's shape, in alpha.28, with the API (D6 (a), 2026-12-01): one
 * web reads both editions.
 *
 * - **`error`** is always a code a program matches, never a sentence and never
 *   the status's own name.
 * - **`message`** is the sentence for the person who pressed, and
 *   **`messageNl`** its Dutch, where the appliance has it.
 * - **A door's own fields** stay beside them (`refused`, `retryAfterMs`,
 *   `digest`, `field`, `code` and the rest).
 *
 * The shape's rules and the body are `refusalBody` in `@openmig/shared`, which
 * the API's `writeRefusal` answers too, so the two editions cannot come to
 * answer two shapes; this writer puts the body on a Node response, as
 * `sendJson` (`index.ts`) puts an answer that is no refusal. That no refusal
 * is written anywhere else is held by
 * `every-refusal-goes-through-the-writer.unit.test.ts`.
 *
 * A 500 is no refusal: the appliance answers a fault on its side with a
 * reference, in the request handler's catch (`index.ts`; workplan 0168),
 * through this writer's 500 case, `writeFault`, in the shape the API's faults
 * answer since 0182 T3's last group (0182 T7): `error` a code and `message`
 * the sentence, where the catch said its sentence as `error`, and the apply
 * presses' `removed_not_recorded` said it as `reason`.
 *
 * A call that breaks the shape throws before anything is answered: a mistake
 * in our code, which the route's tests find, and which the request handler's
 * catch answers as a fault with a reference rather than a refusal in the
 * wrong shape.
 */

import { STATUS_CODES, type ServerResponse } from 'node:http';
import {
  faultBody,
  refusalBody,
  type Bilingual,
  type DoorFields,
  type Fault,
  type FaultSaid,
  type Refusal,
  type RefusalSaid,
  type RefusalWriter,
} from '@openmig/shared';

/** This writer, as a call that breaks the shape is told: a 500 is the catch's. */
const THIS_WRITER: RefusalWriter = {
  name: 'writeRefusal',
  faults: "the request handler's catch (index.ts)",
  statusName: (status) => STATUS_CODES[status],
};

/**
 * Answer a refusal: `status`, from 400 up and not 500, as JSON, with
 * `{ error, message, messageNl? }` and the door's own fields beside them. A
 * header set before it (`Retry-After`, `connection`) goes with it.
 */
export function writeRefusal<const S extends Refusal>(
  res: ServerResponse,
  status: number,
  said: RefusalSaid<S>,
  fields?: DoorFields,
): void {
  // Built first: a call that breaks the shape throws before the response is touched.
  const body = refusalBody(THIS_WRITER, status, said, fields);
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

/** The 500 case, as a call that breaks the shape is told. */
const THE_500_CASE = { name: 'writeFault', statusName: (status: number) => STATUS_CODES[status] };

/**
 * The writer's 500 case (0182 T7): answer a fault as JSON, `{ error, message }`
 * and nothing beside them, as the API's `writeFault` answers one, on the same
 * rules (`faultBody`, `@openmig/shared`). Every call is named, with its reason,
 * in `every-refusal-goes-through-the-writer.unit.test.ts`. Like
 * `writeRefusal`, a call that breaks the shape throws before anything is
 * answered.
 */
export function writeFault<const F extends Fault>(res: ServerResponse, said: FaultSaid<F>): void {
  // Built first: a call that breaks the shape throws before the response is touched.
  const body = faultBody(THE_500_CASE, said);
  res.writeHead(500, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

/**
 * A sentence that `error` held, said as `message` says one: with a full stop
 * where it ends in no mark (0182 §3: where `error` held the only sentence, it
 * becomes `message`, as a full sentence saying the same).
 */
export function fullStop(sentence: string): string {
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

/**
 * A sentence, then what to do instead: a `hint` folded into `message` (0182
 * §3), as the API says Finish's refusal (`sentenceThenHint`,
 * `apps/api/src/routes/migrations/operating-routes.ts`).
 */
export function sentenceThenHint(sentence: string, hint: string): string {
  return `${fullStop(sentence)} ${hint}`;
}

/**
 * What a move of the lifecycle was refused with (`@openmig/shared`), as this
 * edition says it: the sentence, its Dutch where it has one, and the hint.
 * The decision is the same on both editions, and its words are managed's. A
 * migration of only the last 90 days is broadened there by pressing *Copy
 * everything*, which the appliance does not have, so that refusal is said in
 * `recentOnly`, which names the mapping file (2026-12-23).
 */
export function transitionRefused(
  transition: { readonly refuse: string; readonly refuseNl?: string; readonly hint: string; readonly code: string },
  recentOnly: Bilingual,
): { readonly message: string; readonly messageNl?: string } {
  const said =
    transition.code === 'recent_only' ? recentOnly : { en: transition.refuse, nl: transition.refuseNl };
  return {
    message: sentenceThenHint(said.en, transition.hint),
    ...(said.nl !== undefined ? { messageNl: said.nl } : {}),
  };
}
