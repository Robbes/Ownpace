// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * OUR OWN DATABASE FAILING, TAGGED WHERE IT HAPPENS (workplan 0182 T6).
 *
 * What our database says when it refuses a statement carries a SQLSTATE and a
 * severity, and Drizzle's error for a failed query says it is one, so a run
 * that stores a failure for a person can tell either as a fault of ours. A
 * connection that could not be made or that dropped carries neither:
 * `connect ECONNREFUSED …`, `getaddrinfo EAI_AGAIN …`, `read ECONNRESET`,
 * `Connection terminated unexpectedly` are a socket's words, the words a
 * target's socket says, and the API's failure rule then told the person to
 * check their own server's host and port.
 *
 * So the one place a connection to our database is taken and its scope is
 * opened and closed, `inTenantScope` in `packages/ledger/src/db.ts`, tags
 * what that throws ({@link fromOurDatabase}), and {@link isOurDatabaseFailing}
 * reads the tag beside the other two: told by what threw it, never by its
 * words. Two places ask it: a run that stores a failure for a person
 * (`isAFaultOfOurs` in `apps/worker/src/jobs/what-a-run-leaves.ts`), and the
 * check, a data type at a time (`runVerification` in
 * `packages/core/src/verification.ts`, workplan 0182 T9).
 *
 * As a side is tagged (`packages/core/src/failure-side.ts`): a non-enumerable
 * property under a well-known symbol on the thrown value itself. Its class,
 * message, stack and `code` stay, `instanceof` still works, JSON and anything
 * walking its enumerable keys do not see it, and the copies `errorWithoutValues`
 * and `loggableError` make keep it. Nothing reads it but
 * {@link isOurDatabaseFailing}.
 */

/** `Symbol.for`, so two copies of this module still read each other's tags. */
const OUR_DATABASE = Symbol.for('ownpace.ourDatabase');

/** How far along a `cause` chain the tag is looked for, as far as a side is. */
const CAUSE_DEPTH = 8;

const carries = (value: unknown): value is object =>
  value !== null && (typeof value === 'object' || typeof value === 'function');

/**
 * Tag a thrown value as our own database failing, and hand it back to be
 * rethrown. The same value, tagged; a primitive, or a value that cannot take
 * the tag (a frozen error), is wrapped once in an `Error` that keeps its text
 * and has it as its `cause`. Never throws itself.
 */
export function fromOurDatabase(thrown: unknown): unknown {
  if (carries(thrown)) {
    if (OUR_DATABASE in thrown) return thrown;
    try {
      Object.defineProperty(thrown, OUR_DATABASE, { value: true, enumerable: false, configurable: true });
      return thrown;
    } catch {
      // A value that cannot take a property: wrapped below, kept as the cause.
    }
  }
  const wrapped = new Error(thrown instanceof Error ? thrown.message : String(thrown));
  // Set as `new Error(text, { cause })` would; the web's compiler target has no ErrorOptions.
  Object.defineProperty(wrapped, 'cause', { value: thrown, enumerable: false, writable: true, configurable: true });
  Object.defineProperty(wrapped, OUR_DATABASE, { value: true, enumerable: false, configurable: true });
  return wrapped;
}

/** Whether a thrown value, on itself or along its `cause` chain, carries the tag {@link fromOurDatabase} sets. */
export function isFromOurDatabase(thrown: unknown): boolean {
  let current = thrown;
  for (let depth = 0; depth < CAUSE_DEPTH && carries(current); depth += 1) {
    if ((current as Record<PropertyKey, unknown>)[OUR_DATABASE] === true) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** A database's own error: a SQLSTATE and a severity, as node-postgres's `DatabaseError` and PGlite's carry them. */
function isADatabaseError(value: object): boolean {
  const { code, severity } = value as { code?: unknown; severity?: unknown };
  return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) && typeof severity === 'string';
}

/** Drizzle's error for a query of ours that failed (`DrizzleQueryError`): its message is the query and its parameters. */
function isAFailedQuery(value: object): boolean {
  return (
    value instanceof Error &&
    value.message.startsWith('Failed query: ') &&
    typeof (value as { query?: unknown }).query === 'string'
  );
}

/**
 * Whether a thrown value is our own database failing, told by what threw it
 * and never by its words (workplan 0182 T6, T9), on itself or along its
 * `cause` chain:
 *
 * - **tagged** by the tenant scope ({@link fromOurDatabase}): a connection it
 *   could not give, or a statement of its own our database did not take, whose
 *   words are a socket's and say nothing of whose it is;
 * - **a database's own error**: a SQLSTATE and a severity, as node-postgres's
 *   and PGlite's carry them. No source or target of ours answers in SQLSTATEs;
 * - **a query of ours that failed**: Drizzle's error for it, the query and its
 *   parameters in its message, whatever is under it.
 *
 * It says nothing of what is around the failure. A refusal may carry a
 * database's error under it, and is still a refusal: a caller that can be
 * handed one asks first whether the error states its side or its category, or
 * is a refusal written for the person, as `isAFaultOfOurs` does.
 */
export function isOurDatabaseFailing(thrown: unknown): boolean {
  let current = thrown;
  for (let depth = 0; depth < CAUSE_DEPTH && carries(current); depth += 1) {
    if ((current as Record<PropertyKey, unknown>)[OUR_DATABASE] === true) return true;
    if (isADatabaseError(current) || isAFailedQuery(current)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
