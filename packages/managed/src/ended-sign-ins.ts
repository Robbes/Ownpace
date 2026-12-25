// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SIGN-IN THAT WAS ENDED (workplan 0158, managed migration 0077).
 *
 * The API verifies the issuer's token by itself: signature, issuer, audience,
 * time. None of that knows the person signed out, so a token went on being a
 * sign-in until its own time ran out, for anybody who held a copy. This is the
 * list the verification asks as well: written at sign-out, read on every
 * request that carries a token.
 *
 * ## What names a sign-in
 *
 * The SHA-256 of the token's SIGNED PART, its header and claims exactly as the
 * issuer signed them (`signInDigest`), and never of the whole token. A
 * signature can be written in more than one way that verifies: the last
 * character of its encoding carries bits nobody reads, and an ECDSA signature
 * has a twin. A list of whole tokens would refuse only the spelling it was
 * shown, and the same sign-in written another way would pass. The signed part
 * has one spelling, or the signature does not hold.
 *
 * ## What is kept, and for how long
 *
 * The digest and when the token ends by itself: nobody can be found in this
 * table. A row whose token has ended says nothing the verification does not
 * say already, and each sign-out removes those, which is the only removal the
 * database allows the request path.
 */

import { createHash } from 'node:crypto';
import { eq, lt, sql } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger';
import { endedSignIn } from './schema-managed.ts';

/**
 * A token that names no end is kept on the list for as long as a date can
 * say: it never ends by itself, so its row is never one to remove.
 */
const NEVER = new Date('9999-12-31T23:59:59.000Z');

/**
 * What names the sign-in a token is: the SHA-256 of everything before its last
 * dot, in hexadecimal. For a signed token that is its header and its claims as
 * signed. For anything else it is a digest of something no verification
 * accepts, which is as good as none.
 */
export function signInDigest(token: string): string {
  const signatureAt = token.lastIndexOf('.');
  return createHash('sha256')
    .update(signatureAt > 0 ? token.slice(0, signatureAt) : token, 'utf8')
    .digest('hex');
}

/** Whether the sign-in this token is was ended. */
export async function signInWasEnded(db: PgDatabase, token: string): Promise<boolean> {
  const rows = await db
    .select({ at: endedSignIn.endedAt })
    .from(endedSignIn)
    .where(eq(endedSignIn.tokenSha256, signInDigest(token)))
    .limit(1);
  return rows.length > 0;
}

/**
 * Write that the sign-in this token is has ended, and let go of the rows whose
 * tokens have ended by themselves. Twice is once: the first time stands.
 *
 * `tokenEndsAt` is the token's own end (its `exp`), or null for a token that
 * names none.
 */
export async function endSignIn(db: PgDatabase, token: string, tokenEndsAt: Date | null): Promise<void> {
  await db
    .insert(endedSignIn)
    .values({ tokenSha256: signInDigest(token), tokenEndsAt: tokenEndsAt ?? NEVER })
    .onConflictDoNothing();
  // The database lets the request path remove exactly these, and no others.
  await db.delete(endedSignIn).where(lt(endedSignIn.tokenEndsAt, sql`now()`));
}
