// Copyright 2026 The Ownpace authors (Apache-2.0)

import { Pool } from 'pg';

/**
 * `app_user`'s password on the PostgreSQL server every integration test
 * shares, given back after an appliance cleared it.
 *
 * Roles are the server's, not a database's. The API's integration tests sign
 * in as `app_user` with the password the baseline sets, and an appliance
 * started on this server clears that password before it serves
 * (`serving-role-password.ts`), on the server, whichever database it was given.
 * So a file that starts the appliance here calls this in its `afterAll`. The
 * files run one at a time (`--no-file-parallelism`), so no other file signs in
 * while it is cleared.
 */
export const BASELINE_APP_USER_PASSWORD = 'app_password';

export async function giveAppUserItsPasswordBack(adminUrl: string): Promise<void> {
  const admin = new Pool({ connectionString: adminUrl });
  try {
    await admin.query(`ALTER ROLE app_user PASSWORD '${BASELINE_APP_USER_PASSWORD}'`);
  } finally {
    await admin.end();
  }
}
