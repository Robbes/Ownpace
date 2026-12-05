// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The serving role's password, cleared at every start (workplan 0006 §Z, E1:
 * an outside, read-only check of 2026-12-05 quoted the baseline's
 * `CREATE ROLE`, and the owner, the same day: *"Yes, I am happy with that"*).
 *
 * `0001_baseline.sql` creates `app_user` with `LOGIN PASSWORD 'app_password'`
 * when no role of that name exists: a password this repository publishes. On
 * live the bring-up sets the role from `.env` before anything migrates, so the
 * baseline finds it and leaves it alone (workplan 0006 §Y, D1). An appliance
 * has no such step. It migrates itself, so on its own database server the
 * baseline makes the role, with that password, and a restore makes it again
 * the same way (docs/selfhost-quickstart.md, *Backup*).
 *
 * The appliance never signs in as `app_user`. It connects as the database's
 * owner (the container path) or as `postgres` (PGlite) and drops to `app_user`
 * with `SET LOCAL ROLE` inside each transaction (`withTenant()`), which asks
 * for no password. So the password does nothing on an appliance but wait for
 * somebody who reaches its database server: a port published by hand, signed
 * in with a password every reader of this repository knows, would be
 * `app_user`, and `app_user` reads any organisation by setting
 * `app.current_tenant` itself.
 *
 * `PASSWORD NULL`: PostgreSQL then refuses every password for the role and
 * keeps everything else about it, its grants, its policies and `SET ROLE` to
 * it. Cleared at every start, after the migrations and before anything is
 * served, so a role the baseline or a restore has just made never serves with
 * the password. On PGlite too, which has no listener: one rule for both
 * editions is one rule to read.
 *
 * As the role that migrates, which made `app_user` (0001) and so may change it.
 * Where it may not, on a server whose `app_user` somebody else made, the start
 * goes on and says so, with the statement to run: the appliance served with
 * the password before this existed, and one that would not start over a
 * password it never uses would help nobody.
 */

import type { LedgerDriver } from '@openmig/ledger';

/** The statement, in one place, so the warning quotes what was tried. */
export const CLEAR_SERVING_ROLE_PASSWORD = 'ALTER ROLE app_user PASSWORD NULL';

/**
 * Clear `app_user`'s password on the appliance's own database. True when it
 * was cleared (or already was: the statement is idempotent), false when the
 * server refused, which `warn` has then said with the statement to run.
 */
export async function clearServingRolePassword(
  driver: Pick<LedgerDriver, 'acquire'>,
  warn: (line: string) => void,
): Promise<boolean> {
  const conn = await driver.acquire();
  try {
    await conn.query(CLEAR_SERVING_ROLE_PASSWORD);
    return true;
  } catch (err) {
    warn(
      `[selfhost] app_user's password could not be cleared (${err instanceof Error ? err.message : String(err)}), ` +
        'so the password the first migration gives it still signs in on this database server. ' +
        `Run, as the database's owner or a superuser: ${CLEAR_SERVING_ROLE_PASSWORD};`,
    );
    return false;
  } finally {
    conn.release();
  }
}
