// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ADDRESS UNDER /api WITH NOTHING AT IT (workplan 0182 T3, its last group).
 *
 * An `/api` path that no route answered fell through every router to
 * Express's own last answer: a 404 with an HTML page, *Cannot GET /api/…*. A
 * program that reads this API's answers as JSON got a page instead. Mounted
 * once in `index.ts`, after every `/api` router, this answers every method on
 * such a path through the writer: 404 `route_not_found`, *There is nothing at
 * this address.*, the code and the sentence the doors already say for an
 * address with nothing behind it (billing's webhook check in production, a
 * hold asked for by somebody who is no operator, a grant link's unknown
 * provider).
 *
 * Only `/api`. The health, version, readiness and metrics paths outside it,
 * and any other path, are answered as before; the web's own paths are the web
 * container's. `an-address-with-nothing-at-it.unit.test.ts` holds both.
 */

import type { Request, Response } from 'express';
import { writeRefusal } from './write-refusal.ts';

/** What an address with nothing at it says. */
export const NOTHING_AT_THIS_ADDRESS = { error: 'route_not_found', message: 'There is nothing at this address.' } as const;

/** For `app.use('/api', nothingAtThisAddress)`, after every `/api` router. */
export function nothingAtThisAddress(_req: Request, res: Response): void {
  writeRefusal(res, 404, NOTHING_AT_THIS_ADDRESS);
}
