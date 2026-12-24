// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ROWS OF ONE MIGRATION, for an integration test: an organisation, an
 * account and a mailbox at each side, and the mapping between the two.
 *
 * The ids are `prefix` with two digits behind it, and `prefix` is the first
 * thirty-four characters of a uuid that no other file uses:
 *
 *  - `01` the organisation, `02` the mapping;
 *  - `03` and `04` the accounts, `05` and `06` their mailboxes, source first.
 *
 * What an earlier run left under the same organisation goes first: every table
 * these rows are in hangs from `tenant` and goes with it.
 */

/** A `pg` pool, or the one under a drizzle handle (`db.$pool`). */
export interface Queries {
  query(text: string, values?: unknown[]): Promise<unknown>;
}

/** One side of the migration, as its `connection` row says it. */
export interface SeededAccount {
  readonly kind: string;
  readonly config?: Readonly<Record<string, unknown>>;
  /** The sign-in as the row keeps it: encrypted, by the caller. None for a test that opens the account itself. */
  readonly secretRef?: string;
}

export async function seedMigration(
  db: Queries,
  prefix: string,
  accounts: { readonly source: SeededAccount; readonly target: SeededAccount },
): Promise<void> {
  const tenant = `${prefix}01`;
  await db.query('DELETE FROM tenant WHERE id = $1', [tenant]);
  await db.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'Seeded for a test', 'active')`, [tenant]);
  for (const [role, connection, mailbox] of [['source', '03', '05'], ['target', '04', '06']] as const) {
    const { kind, config = {}, secretRef = null } = accounts[role];
    await db.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, secret_ref, status)
       VALUES ($1, $2, $3, $4, $3, $5, $6, 'connected')`,
      [`${prefix}${connection}`, tenant, role, kind, JSON.stringify(config), secretRef],
    );
    await db.query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, display_name, status)
       VALUES ($1, $2, $3, 'user', $4, 'active')`,
      [`${prefix}${mailbox}`, tenant, `${prefix}${connection}`, role],
    );
  }
  await db.query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status)
     VALUES ($1, $2, $3, $4, 'mirror', 'active')`,
    [`${prefix}02`, tenant, `${prefix}05`, `${prefix}06`],
  );
}
