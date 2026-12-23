// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * HOW MANY PASSES OF ONE ORGANISATION RUN AT ONCE (workplan 0143 T1), from
 * `MAX_PASSES_PER_ORGANISATION`. The sync tick holds passes to it
 * (`apps/worker/src/jobs/managed-sync-tick.ts`, which says how the caps work),
 * and the API says it on *Review and start* (`GET /api/limits`), so both read
 * it here.
 */

/** Blank is 2 (0143, open question 1). */
export const DEFAULT_MAX_PASSES_PER_ORGANISATION = 2;

/**
 * One cap from its variable: unset or empty is the default. Anything but a
 * whole number of at least 1 stops the tick, naming it, as
 * `MAX_MIGRATIONS_PER_ORGANISATION` stops the api: an operator who wrote `six`
 * believes the machine is held to six, and a cap quietly read as another
 * number is found out by the machine.
 */
export function passCapFromEnv(name: string, raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(
      `${name} must be a whole number, at least 1 — got ${JSON.stringify(raw)}. ` +
        `Leave it unset for the default of ${fallback}.`,
    );
  }
  return n;
}
