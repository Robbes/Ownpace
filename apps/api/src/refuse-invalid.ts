// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A validation's refusal, in the one shape (workplan 0182 §3).
 *
 * A route that checks what was sent against a schema refused with
 * `{ error: 'Validation error', details: <the issues> }`, a sentence in
 * `error` and the sentences a person reads on the issues. The web said such a
 * refusal by joining its issues' sentences (`serverMessage`, 0037 T4). Here
 * that same sentence becomes `message`, so a person reads what they read
 * before; `error` becomes a code; and the issues stay beside them as
 * `details`, for a program and for the page that marks a field.
 *
 * Every route group that moves to the writer (0182 T3) refuses a validation
 * through this, so the sentence is summed up in one way everywhere.
 */

import type { Response } from 'express';
import { writeRefusal, type DoorFields } from './write-refusal.ts';

/** What a schema's issue carries that a person reads: its sentence. */
export interface AnIssue {
  readonly message?: unknown;
}

/** Said when no issue carries a sentence of its own. */
export const NO_ISSUE_SAID = 'What was sent is not in the form this request takes.';

/**
 * The issues' own sentences, in order, joined by a space: what the web said
 * for a validation's refusal before it had a `message`. With no sentence on any
 * issue, `NO_ISSUE_SAID`.
 */
export function issuesSaid(issues: ReadonlyArray<AnIssue>): string {
  const sentences = issues
    .map((issue) => (issue !== null && typeof issue === 'object' ? issue.message : undefined))
    .filter((message): message is string => typeof message === 'string' && message.trim() !== '');
  return sentences.length > 0 ? sentences.join(' ') : NO_ISSUE_SAID;
}

/**
 * Refuse what was sent with a 400: `error`, a code (`invalid_body`, or one
 * that names what was checked); `message`, the issues summed up by
 * `issuesSaid`; and the issues as `details`, beside a door's own fields.
 */
export function refuseInvalid(
  res: Response,
  error: string,
  issues: ReadonlyArray<AnIssue>,
  fields?: DoorFields,
): void {
  writeRefusal(res, 400, { error, message: issuesSaid(issues) }, { ...fields, details: issues });
}
