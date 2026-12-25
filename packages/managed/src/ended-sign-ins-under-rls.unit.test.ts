// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SIGN-IN THAT WAS ENDED, IN A REAL DATABASE (managed migration 0077).
 *
 * The API verifies a token by itself, and nothing in that knows its person
 * signed out. This table is what knows. These hold, on PGlite with both
 * chains applied and as the request path's own role:
 *
 * - a sign-out is written and found again, by the token's signed part: the
 *   same token with its signature written another way is the same sign-in,
 *   and a token with other claims is another;
 * - twice is once, and the first time stands;
 * - what the request path may do, by the database itself: it asks and it
 *   writes; it changes no row; and it removes a row only once its token has
 *   ended by itself, so nothing the API can be made to do takes a sign-out
 *   back;
 * - each sign-out lets go of the rows that no longer matter, and of no other;
 * - a row holds a digest and two times, and nothing a person can be found by.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createHash } from 'node:crypto';
import { pgliteDriver, runMigrations, withSubject } from '@openmig/ledger';
import type { LedgerDriver, PgDatabase } from '@openmig/ledger';
import { runManagedMigrations } from './migrate-managed.ts';
import { endSignIn, signInDigest, signInWasEnded } from './ended-sign-ins.ts';

let driver: LedgerDriver;

async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    conn.release();
  }
}

/**
 * One statement as the request path's role, rolled back: how many rows it
 * gave back, or why it was refused. A write says which rows it touched with
 * `RETURNING`, so the count is the statement's own.
 */
async function asTheRequestPath(text: string, params: unknown[] = []): Promise<{ rows: number } | { refused: string }> {
  const conn = await driver.acquire();
  try {
    await conn.query('BEGIN');
    await conn.query('SET LOCAL ROLE app_user');
    try {
      return { rows: (await conn.query(text, params)).rows.length };
    } catch (e) {
      return { refused: (e as { code?: string }).code ?? String(e) };
    }
  } finally {
    await conn.query('ROLLBACK');
    conn.release();
  }
}

/** As the request path: `app_user`, in nobody's organisation. */
const asApi = <T,>(fn: (db: PgDatabase) => Promise<T>) => withSubject(driver, 'whoever-asks', fn);

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
/** Something shaped as a signed token: header, claims, signature. */
const token = (claims: object, signature = 'c2lnbmF0dXJl') => `${part({ alg: 'RS256', typ: 'JWT' })}.${part(claims)}.${signature}`;

const IN_AN_HOUR = () => new Date(Date.now() + 3_600_000);
const PATS = token({ sub: 'pat', email: 'pat@example.test', iat: 1 });
const SAMS = token({ sub: 'sam', email: 'sam@example.test', iat: 1 });

const kept = () =>
  q<{ token_sha256: string; ended_at: Date; token_ends_at: Date }>(
    'SELECT token_sha256, ended_at, token_ends_at FROM ended_sign_in ORDER BY token_sha256',
  );

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  await q('DELETE FROM ended_sign_in');
});

describe('what names a sign-in', () => {
  it('is the SHA-256 of the signed part: everything before the last dot', () => {
    const signed = PATS.slice(0, PATS.lastIndexOf('.'));
    expect(signInDigest(PATS)).toBe(createHash('sha256').update(signed).digest('hex'));
    expect(signInDigest(PATS)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is the same however the signature is written, and another for other claims', () => {
    expect(signInDigest(token({ sub: 'pat', email: 'pat@example.test', iat: 1 }, 'c2lnbmF0dXJm'))).toBe(signInDigest(PATS));
    expect(signInDigest(token({ sub: 'pat', email: 'pat@example.test', iat: 2 }))).not.toBe(signInDigest(PATS));
    expect(signInDigest(SAMS)).not.toBe(signInDigest(PATS));
  });

  it('is a digest of the whole of something that is no signed token', () => {
    expect(signInDigest('no-dots-at-all')).toBe(createHash('sha256').update('no-dots-at-all').digest('hex'));
    expect(signInDigest('.starts-with-a-dot')).toBe(createHash('sha256').update('.starts-with-a-dot').digest('hex'));
  });
});

describe('a sign-out is written, and found again', () => {
  it('finds none before, and the one that was ended after', async () => {
    expect(await asApi((db) => signInWasEnded(db, PATS))).toBe(false);
    const ends = IN_AN_HOUR();
    await asApi((db) => endSignIn(db, PATS, ends));

    expect(await asApi((db) => signInWasEnded(db, PATS))).toBe(true);
    expect(await asApi((db) => signInWasEnded(db, SAMS))).toBe(false);
    const rows = await kept();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.token_sha256).toBe(signInDigest(PATS));
    expect(new Date(rows[0]!.token_ends_at).getTime()).toBe(ends.getTime());
  });

  it('finds the same sign-in when its signature is written another way', async () => {
    await asApi((db) => endSignIn(db, PATS, IN_AN_HOUR()));
    const anotherWay = token({ sub: 'pat', email: 'pat@example.test', iat: 1 }, 'c2lnbmF0dXJm');
    expect(anotherWay).not.toBe(PATS);
    expect(await asApi((db) => signInWasEnded(db, anotherWay))).toBe(true);
  });

  it('twice is once, and the first time stands', async () => {
    const first = IN_AN_HOUR();
    await asApi((db) => endSignIn(db, PATS, first));
    const [before] = await kept();
    await asApi((db) => endSignIn(db, PATS, new Date(first.getTime() + 60_000)));
    const rows = await kept();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(before);
  });

  it('keeps a token that names no end for as long as a date can say', async () => {
    await asApi((db) => endSignIn(db, PATS, null));
    const [row] = await kept();
    expect(new Date(row!.token_ends_at).toISOString()).toBe('9999-12-31T23:59:59.000Z');
    // And the next sign-out does not let go of it.
    await asApi((db) => endSignIn(db, SAMS, IN_AN_HOUR()));
    expect(await asApi((db) => signInWasEnded(db, PATS))).toBe(true);
  });

  it('holds a digest and two times, and nothing a person can be found by', async () => {
    await asApi((db) => endSignIn(db, PATS, IN_AN_HOUR()));
    const columns = await q<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'ended_sign_in' ORDER BY column_name`,
    );
    expect(columns.map((c) => c.column_name)).toEqual(['ended_at', 'token_ends_at', 'token_sha256']);
    const [row] = await kept();
    expect(JSON.stringify(row)).not.toContain('pat');
  });
});

describe('each sign-out lets go of what no longer matters, and of nothing else', () => {
  it('removes the rows whose tokens have ended by themselves', async () => {
    const long = 'a'.repeat(64);
    const gone = 'b'.repeat(64);
    await q(`INSERT INTO ended_sign_in (token_sha256, token_ends_at) VALUES ($1, now() + interval '1 hour'), ($2, now() - interval '1 second')`, [
      long,
      gone,
    ]);
    await asApi((db) => endSignIn(db, PATS, IN_AN_HOUR()));
    expect((await kept()).map((r) => r.token_sha256).sort()).toEqual([long, signInDigest(PATS)].sort());
  });
});

describe('what the request path may do, by the database itself', () => {
  const STILL = 'c'.repeat(64);
  const OVER = 'd'.repeat(64);
  beforeEach(async () => {
    await q(`INSERT INTO ended_sign_in (token_sha256, token_ends_at) VALUES ($1, now() + interval '1 hour'), ($2, now() - interval '1 hour')`, [
      STILL,
      OVER,
    ]);
  });

  it('asks about any row, and writes one', async () => {
    expect(await asTheRequestPath('SELECT 1 FROM ended_sign_in')).toEqual({ rows: 2 });
    expect(
      await asTheRequestPath(
        `INSERT INTO ended_sign_in (token_sha256, token_ends_at) VALUES ($1, now() + interval '1 hour') RETURNING 1`,
        ['e'.repeat(64)],
      ),
    ).toEqual({ rows: 1 });
  });

  it('changes no row: a sign-out cannot be moved into the past and then removed', async () => {
    expect(await asTheRequestPath(`UPDATE ended_sign_in SET token_ends_at = now() - interval '1 day' WHERE token_sha256 = $1`, [STILL])).toEqual({
      refused: '42501',
    });
    expect(await asTheRequestPath(`UPDATE ended_sign_in SET token_sha256 = $2 WHERE token_sha256 = $1`, [STILL, 'f'.repeat(64)])).toEqual({
      refused: '42501',
    });
  });

  it('removes a row whose token has ended, and cannot remove one that still matters', async () => {
    expect(await asTheRequestPath('DELETE FROM ended_sign_in WHERE token_sha256 = $1 RETURNING 1', [OVER])).toEqual({ rows: 1 });
    expect(await asTheRequestPath('DELETE FROM ended_sign_in WHERE token_sha256 = $1 RETURNING 1', [STILL])).toEqual({ rows: 0 });
    // Asked for everything, it lets go of the one that is over and of no other.
    expect(await asTheRequestPath('DELETE FROM ended_sign_in RETURNING 1')).toEqual({ rows: 1 });
  });

  it('cannot empty the table', async () => {
    expect(await asTheRequestPath('TRUNCATE ended_sign_in')).toEqual({ refused: '42501' });
  });

  it('writes only what is a SHA-256 in hexadecimal', async () => {
    for (const not of ['ABCDEF' + 'a'.repeat(58), 'a'.repeat(63), 'a'.repeat(65), 'the token itself']) {
      expect(
        await asTheRequestPath(`INSERT INTO ended_sign_in (token_sha256, token_ends_at) VALUES ($1, now())`, [not]),
        not,
      ).toEqual({ refused: '23514' });
    }
  });
});
