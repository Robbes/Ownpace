// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TENANT SCOPE THAT FAILED ON OUR SIDE SAYS SO (workplan 0182 T6).
 *
 * When our own database cannot be reached, or drops the connection, the
 * error is a socket's: `connect ECONNREFUSED …`, `getaddrinfo EAI_AGAIN …`,
 * `read ECONNRESET`, `Connection terminated unexpectedly`. They carry no
 * SQLSTATE, and their words are the words a target's socket says, so a run
 * that stores a failure for a person could not tell them from a target that
 * did not answer, and the person was told to check their own server.
 *
 * `withTenant`'s scope takes the connection and sends its own statements
 * (BEGIN, the role, the tenant, COMMIT), so what those throw is our own
 * database failing, whatever its words: it is tagged as such where it is
 * thrown (`fromOurDatabase`), and a run reads the tag
 * (`isAFaultOfOurs` in the worker). The caller's own work is not tagged: it
 * may be a target's refusal. Nothing else about the error changes.
 */

import { describe, it, expect } from 'vitest';
import { isFromOurDatabase } from '@openmig/shared';
import { withTenant } from './db.ts';
import type { LedgerConnection, LedgerDriver } from './driver.ts';
import type { PgDatabase } from './db-types.ts';

const TENANT = '0182a601-e29b-41d4-a716-446655440001';

/** The socket's words for a database that could not be reached or let go, as node-postgres throws them. */
const SOCKET_FAILURES: Array<readonly [string, () => Error]> = [
  ['refused', () => Object.assign(new Error('connect ECONNREFUSED 192.0.2.10:6432'), { code: 'ECONNREFUSED' })],
  ['not found', () => Object.assign(new Error('getaddrinfo EAI_AGAIN jobs-db.internal.invalid'), { code: 'EAI_AGAIN' })],
  ['reset', () => Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })],
  ['dropped', () => new Error('Connection terminated unexpectedly')],
];

/** A driver whose connection takes the statements given, and fails where told. */
function standIn(fail: { acquire?: unknown; statement?: string; with?: unknown }): {
  driver: LedgerDriver;
  sent: string[];
} {
  const sent: string[] = [];
  const conn: LedgerConnection = {
    query: async (text: string) => {
      sent.push(text);
      if (fail.statement !== undefined && text.startsWith(fail.statement)) throw fail.with;
      return { rows: [] } as never;
    },
    exec: async () => {},
    get db(): PgDatabase {
      return {} as PgDatabase;
    },
    release: () => {},
  };
  return {
    sent,
    driver: {
      role: 'app_user',
      acquire: async () => {
        if (fail.acquire !== undefined) throw fail.acquire;
        return conn;
      },
      end: async () => {},
    },
  };
}

/** What a scope threw. */
async function thrownBy(run: Promise<unknown>): Promise<unknown> {
  try {
    await run;
  } catch (error) {
    return error;
  }
  throw new Error('the scope did not fail');
}

describe('a connection to our database that could not be taken', () => {
  it.each(SOCKET_FAILURES)('%s: is thrown as it was, tagged as our database’s', async (_what, make) => {
    const failure = make();
    const { driver } = standIn({ acquire: failure });
    const thrown = await thrownBy(withTenant(driver, TENANT, async () => 'never'));
    expect(thrown).toBe(failure);
    expect(isFromOurDatabase(thrown)).toBe(true);
  });

  it('wraps a thrown primitive once, keeping its text', async () => {
    const { driver } = standIn({ acquire: 'the pool is closed' });
    const thrown = await thrownBy(withTenant(driver, TENANT, async () => 'never'));
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toBe('the pool is closed');
    expect((thrown as Error).cause).toBe('the pool is closed');
    expect(isFromOurDatabase(thrown)).toBe(true);
  });
});

describe("the scope's own statements", () => {
  it.each(['BEGIN', 'SET LOCAL ROLE', 'SELECT set_config', 'COMMIT'])('%s failing: tagged as our database’s', async (statement) => {
    const failure = new Error('Connection terminated unexpectedly');
    const { driver, sent } = standIn({ statement, with: failure });
    const thrown = await thrownBy(withTenant(driver, TENANT, async () => 'done'));
    expect(sent.some((s) => s.startsWith(statement))).toBe(true);
    expect(thrown).toBe(failure);
    expect(isFromOurDatabase(thrown)).toBe(true);
  });

  it("leaves the caller's own error untagged: it may be a target's refusal", async () => {
    const refusal = new Error('DELETE https://dav.example.test/x failed with status 403: Forbidden');
    const { driver, sent } = standIn({});
    const thrown = await thrownBy(
      withTenant(driver, TENANT, async () => {
        throw refusal;
      }),
    );
    expect(thrown).toBe(refusal);
    expect(isFromOurDatabase(thrown)).toBe(false);
    // Rolled back, as before.
    expect(sent.at(-1)).toBe('ROLLBACK');
  });

  it('changes nothing else about the error: its words, class, keys and JSON stay', async () => {
    const failure = Object.assign(new Error('connect ECONNREFUSED 192.0.2.10:6432'), { code: 'ECONNREFUSED' });
    const before = { message: failure.message, keys: Object.keys(failure), json: JSON.stringify(failure) };
    const { driver } = standIn({ acquire: failure });
    await thrownBy(withTenant(driver, TENANT, async () => 'never'));
    expect(failure.message).toBe(before.message);
    expect(Object.keys(failure)).toEqual(before.keys);
    expect(JSON.stringify(failure)).toBe(before.json);
    expect(failure).toBeInstanceOf(Error);
  });
});
