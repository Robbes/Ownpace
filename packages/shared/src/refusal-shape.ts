// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ONE SHAPE OF A REFUSAL, AND ITS RULES, IN ONE PLACE (workplan 0182 §3,
 * T1 and T4).
 *
 * The owner decided the shape on 2026-12-01, all as advised (*"0182: all
 * advised"*):
 *
 * - **`error`** is always a code: lowercase letters, digits and underscores,
 *   what a program matches, stable from release to release (D2). Never a
 *   sentence, and never the status's name, which the status already says.
 * - **`message`** is always there: one sentence for the person who pressed,
 *   ours, and never an error's own text (D1).
 * - **`messageNl`** is its Dutch, where the server has it (D3).
 * - **A door's own fields** stay beside them (`refused`, `nextPassAt`,
 *   `retryAfterMs`, a validation's `details` and the rest), and never under
 *   the refusal's own names or the old ones (`reason`, `reasonNl`, `hint`).
 *
 * Both editions answer it, and the same web reads both (D6): the managed API
 * through `writeRefusal` (`apps/api/src/write-refusal.ts`), on an Express
 * response, and the appliance through a writer of its own
 * (`apps/selfhost/src/write-refusal.ts`), on a Node one. What either answers is
 * checked and built here, so the two cannot come to answer two shapes; each
 * writer only puts the body on its response.
 *
 * A call that breaks the shape throws before anything is answered: it is a
 * mistake in our code, which the tests of the route that makes it find, and
 * each edition's last catch turns it into a fault with a reference rather than
 * a refusal in the wrong shape.
 */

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
export type CodeOf<C extends string> = string extends C
  ? C
  : C extends Lowercase<C>
    ? C extends `${string}${' ' | '-' | '.'}${string}`
      ? never
      : C
    : never;

/** No field but a refusal's own: a door's own go in `fields`. */
type OnlyARefusalsOwn<S> = { readonly [K in Exclude<keyof S, keyof Refusal>]: never };

/**
 * A refusal as a writer takes it: `Refusal`'s own fields and no other, its code
 * a code as far as its type can tell. Each writer declares
 * `<const S extends Refusal>(…, said: RefusalSaid<S>, …)`.
 */
export type RefusalSaid<S extends Refusal> = S & OnlyARefusalsOwn<S> & { readonly error: CodeOf<S['error']> };

/** The body a refusal answers: its own fields, then the door's. */
export interface RefusalBody {
  readonly error: string;
  readonly message: string;
  readonly messageNl?: string;
  readonly [field: string]: unknown;
}

/** Who writes a refusal, as a call that breaks the shape is told. */
export interface RefusalWriter {
  /** The writer's own name, which starts what such a call throws: `writeRefusal`. */
  readonly name: string;
  /** What says a 500 instead: a fault on our side, with a reference (`serverFault` on the API). */
  readonly faults: string;
  /**
   * The status's own name as HTTP says it (`STATUS_CODES` of `node:http`),
   * which no code may be. Asked of the writer, so this module, which the web
   * loads too, takes nothing from Node.
   */
  readonly statusName: (status: number) => string | undefined;
}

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
 * The code and the sentence, checked as every refusal and every fault checks
 * them: a code that is a code and not the answered status's own name, and a
 * sentence. Throws, naming `by.name`. `refusalBody` calls it, and so does the
 * API's 500 case, `writeFault`, which says a fault in the same shape.
 */
export function checkCodeAndSentence(
  by: Pick<RefusalWriter, 'name' | 'statusName'>,
  status: number,
  said: { readonly error: unknown; readonly message: unknown },
): void {
  if (typeof said.error !== 'string' || !CODE.test(said.error)) {
    throw new TypeError(
      `${by.name}: error ${JSON.stringify(said.error)} is no code; a code is lowercase letters, digits and underscores`,
    );
  }
  const name = by.statusName(status);
  if (name !== undefined && said.error === asCode(name)) {
    throw new TypeError(
      `${by.name}: error ${said.error} is ${status}'s own name, which the status already says; the code says what was refused`,
    );
  }
  if (typeof said.message !== 'string' || said.message.trim() === '') {
    throw new TypeError(`${by.name}: ${said.error} has no message, the sentence for the person who pressed`);
  }
}

/**
 * The body a refusal answers with `status`: `{ error, message, messageNl? }`
 * and the door's own fields beside them, after checking the call against the
 * shape. Throws, naming `by.name`, a call that breaks it.
 *
 * `status` is a refusal's, from 400 up, or a 5xx of ours with a sentence of
 * ours (a 502 that says a job could not be queued, a 503); a 500 is a fault,
 * said with a reference by `by.faults`.
 */
export function refusalBody(by: RefusalWriter, status: number, said: Refusal, fields?: DoorFields): RefusalBody {
  if (!Number.isInteger(status) || status < 400 || status > 599) {
    throw new RangeError(`${by.name}: status ${status} is no refusal's; a refusal answers from 400 to 599`);
  }
  if (status === 500) {
    throw new RangeError(`${by.name}: a 500 is a fault on our side, said with a reference by ${by.faults}`);
  }
  checkCodeAndSentence(by, status, said);
  if (said.messageNl !== undefined) {
    if (typeof said.messageNl !== 'string') {
      throw new TypeError(`${by.name}: ${said.error} has a messageNl that is no string; leave it out where there is no Dutch`);
    }
    if (said.messageNl.trim() === '') {
      throw new TypeError(`${by.name}: ${said.error} has an empty messageNl; leave it out where there is no Dutch`);
    }
  }
  for (const key of Object.keys(said)) {
    if (!A_REFUSALS_OWN.has(key)) {
      throw new TypeError(
        `${by.name}: ${said.error} says ${key}, which no refusal says; a door's own field goes in fields, and the sentence is message`,
      );
    }
  }
  for (const key of NOT_A_DOORS_FIELD) {
    if (fields && key in fields) {
      throw new TypeError(`${by.name}: ${said.error} has a field of its own named ${key}, which is the refusal's`);
    }
  }
  return {
    error: said.error,
    message: said.message,
    ...(said.messageNl === undefined ? {} : { messageNl: said.messageNl }),
    ...fields,
  };
}

/**
 * What a fault says: a code and its sentence, and nothing else (0182 §3). No
 * Dutch: the web says a fault in the reader's language from its reference
 * (`answer.fault`), and a configuration fault speaks to the operator. None of
 * the old fields either: the appliance's faults said their sentence as `error`
 * or as `reason` until 0182 T7.
 */
export interface Fault {
  /** A code a program matches, as a refusal's: `list_failed`, `unhandled`, `removed_not_recorded`. */
  readonly error: string;
  /** The sentence: a fault on our side with its reference, or the setting that fixes it. */
  readonly message: string;
  readonly messageNl?: never;
  readonly reason?: never;
  readonly reasonNl?: never;
  readonly hint?: never;
}

/**
 * A fault as a writer's 500 case takes it: `Fault`'s own fields and no other,
 * its code a code as far as its type can tell. Each edition's `writeFault`
 * declares `<const F extends Fault>(…, said: FaultSaid<F>)`.
 */
export type FaultSaid<F extends Fault> = F & { readonly [K in Exclude<keyof F, keyof Fault>]: never } & {
  readonly error: CodeOf<F['error']>;
};

/** A fault's own fields: what `said` may hold, and nothing else. */
const A_FAULTS_OWN = new Set(['error', 'message']);

/**
 * The body a fault answers with a 500: `{ error, message }`, after checking
 * it as every refusal is checked (`checkCodeAndSentence`), and that it says
 * nothing else. Throws, naming `by.name`, a call that breaks the shape. Both
 * editions' 500 cases answer it: the API's `writeFault`, which only
 * `server-fault.ts` calls, and the appliance's (0182 T7), so the two cannot
 * come to answer a fault in two shapes.
 */
export function faultBody(
  by: Pick<RefusalWriter, 'name' | 'statusName'>,
  said: Fault,
): { readonly error: string; readonly message: string } {
  checkCodeAndSentence(by, 500, said);
  for (const key of Object.keys(said)) {
    if (!A_FAULTS_OWN.has(key)) {
      throw new TypeError(`${by.name}: ${said.error} says ${key}, which no fault says; a fault says its code and its sentence`);
    }
  }
  return { error: said.error, message: said.message };
}
