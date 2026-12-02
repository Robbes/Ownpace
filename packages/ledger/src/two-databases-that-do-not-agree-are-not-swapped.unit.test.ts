// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO DATABASES THAT DO NOT AGREE ARE NOT SWAPPED (workplan 0181 §3.2 step 5).
 *
 * The carry-over checks, before the swap, that the PostgreSQL 19 database it
 * wrote holds what the 18 one held: every row, by count and by a checksum of
 * every row in key order, and everything beside the rows, rights compared by
 * what they allow. Here the two engines hold the same small schema, and each
 * case makes the 19 side differ in one way the check must see.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { PGlite as PGlite18 } from 'pglite-postgres18';

import { checkTheTwoAgree, type Engine } from './pglite-carry-over.ts';

const SCHEMA = `
  CREATE ROLE app_user NOLOGIN;
  CREATE TABLE thing (id uuid PRIMARY KEY, n int NOT NULL CHECK (n >= 0 AND (n < 100 OR n = -1)), note text);
  GRANT SELECT, INSERT ON thing TO app_user;
  ALTER TABLE thing ENABLE ROW LEVEL SECURITY;
  CREATE POLICY thing_mine ON thing FOR SELECT TO app_user USING (n > 0);
  INSERT INTO thing VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 1, 'one'), ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 2, 'it''s two');
`;

const open: Engine[] = [];
afterEach(async () => {
  for (const db of open.splice(0)) await db.close();
});

async function both(differ = ''): Promise<{ old: Engine; neu: Engine }> {
  const old = new PGlite18() as unknown as Engine;
  const neu = new PGlite() as unknown as Engine;
  open.push(old, neu);
  await old.exec(SCHEMA);
  await neu.exec(SCHEMA);
  if (differ) await neu.exec(differ);
  return { old, neu };
}

describe('the check before the swap', () => {
  it('passes two databases that hold the same', async () => {
    const { old, neu } = await both();
    await expect(checkTheTwoAgree(old, neu)).resolves.toEqual([]);
  });

  it('refuses a row whose value changed, though the count is the same', async () => {
    const { old, neu } = await both(`UPDATE thing SET note = 'two' WHERE n = 2`);
    await expect(checkTheTwoAgree(old, neu)).rejects.toThrow(/do not agree, so nothing was swapped: public\.thing: the same 2 rows, but not the same values/);
  });

  it('refuses a row missing', async () => {
    const { old, neu } = await both(`DELETE FROM thing WHERE n = 1`);
    await expect(checkTheTwoAgree(old, neu)).rejects.toThrow(/public\.thing: 2 rows became 1/);
  });

  it('refuses a right the 19 side gives and the 18 side does not', async () => {
    const { old, neu } = await both(`GRANT UPDATE ON thing TO app_user`);
    await expect(checkTheTwoAgree(old, neu)).rejects.toThrow(/table rights differ/);
  });

  it('refuses a policy that reads differently', async () => {
    const { old, neu } = await both(`DROP POLICY thing_mine ON thing; CREATE POLICY thing_mine ON thing FOR SELECT TO app_user USING (n > 1)`);
    await expect(checkTheTwoAgree(old, neu)).rejects.toThrow(/policies differ/);
  });

  it('refuses a CHECK that allows something else, written with the same words in other brackets', async () => {
    // n >= 0 AND (n < 100 OR n = -1) forbids -1; (n >= 0 AND n < 100) OR n = -1 allows it. Read
    // without its brackets, the one looks like the other: the check parses it again instead.
    const { old, neu } = await both(
      `ALTER TABLE thing DROP CONSTRAINT thing_n_check; ALTER TABLE thing ADD CONSTRAINT thing_n_check CHECK (n >= 0 AND n < 100 OR n = -1)`,
    );
    await expect(checkTheTwoAgree(old, neu)).rejects.toThrow(/constraint thing_n_check on thing differs/);
  });

  it('refuses a sequence that stands elsewhere, called or not', async () => {
    // pg_sequences says NULL for a sequence not called: set back to 42 and not called reads the
    // same there as a new one, and the next value would be 1 instead of 42.
    const { old, neu } = await both('CREATE SEQUENCE s');
    await old.exec("CREATE SEQUENCE s; SELECT setval('s', 42, false)");
    await expect(checkTheTwoAgree(old, neu)).rejects.toThrow(/sequence public\.s stands elsewhere/);
    await neu.exec("SELECT setval('s', 42, true)");
    await expect(checkTheTwoAgree(old, neu)).rejects.toThrow(/sequence public\.s stands elsewhere/);
    await neu.exec("SELECT setval('s', 42, false)");
    await expect(checkTheTwoAgree(old, neu)).resolves.toEqual([]);
  });

  it('refuses a column whose default, type or length changed', async () => {
    for (const differ of [
      "ALTER TABLE thing ALTER COLUMN note SET DEFAULT 'x'",
      'ALTER TABLE thing ALTER COLUMN note TYPE varchar(40)',
      'ALTER TABLE thing ALTER COLUMN note SET NOT NULL',
    ]) {
      const { old, neu } = await both(differ);
      await expect(checkTheTwoAgree(old, neu), differ).rejects.toThrow(/columns differ/);
    }
  });

  it('refuses a role whose limits, expiry or settings differ', async () => {
    for (const differ of [
      'ALTER ROLE app_user CONNECTION LIMIT 3',
      "ALTER ROLE app_user VALID UNTIL '2030-01-01 00:00:00+00'",
      "ALTER ROLE app_user SET search_path TO app, public",
      'ALTER ROLE app_user REPLICATION',
    ]) {
      const { old, neu } = await both(differ);
      await expect(checkTheTwoAgree(old, neu), differ).rejects.toThrow(/roles differ/);
    }
  });

  it('refuses a membership whose options differ', async () => {
    const { old, neu } = await both('CREATE ROLE member NOLOGIN; GRANT app_user TO member WITH INHERIT FALSE');
    await old.exec('CREATE ROLE member NOLOGIN; GRANT app_user TO member');
    await expect(checkTheTwoAgree(old, neu)).rejects.toThrow(/memberships differ/);
  });

  it('refuses a role that is missing', async () => {
    const { old, neu } = await both(`CREATE ROLE someone_else NOLOGIN`);
    await expect(checkTheTwoAgree(old, neu)).rejects.toThrow(/roles differ/);
  });
});
