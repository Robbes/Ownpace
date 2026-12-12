// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVERY COLUMN THAT HOLDS A CREDENTIAL IS ONE `operator.sh secrets` COUNTS
 * (workplan 0186 T4, §5).
 *
 * `SECRET_SITES` was arrived at on 2026-09-08 by asking `information_schema`
 * for every column named like `%secret%` or `%credential%`, and then nothing
 * tied it to the schema again. A rotation's proof is that every row of every
 * site is format 2 under the current key; a fifth column nobody added to the
 * list would be skipped by the proof and by the job, and its rows stranded the
 * day the old key goes, silently.
 *
 * So this reads both migration chains, as the appliance and the managed
 * edition apply them, for every column whose name says secret or credential,
 * and holds the answer equal to `SECRET_SITES` plus the columns named on
 * purpose as not decryptable. The integration test beside
 * `secret-readability.ts` asks the migrated database the same question; this
 * one runs everywhere, without one.
 *
 * Its first run found `person_link.secret_hash` (managed migration 0034), a
 * hash like `mapping_link.secret_hash`, in neither list.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOT_A_DECRYPTABLE_SECRET, SECRET_SITES } from './secret-readability.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const CHAINS = ['packages/ledger/migrations', 'packages/managed/migrations'];

/**
 * `table.column` for every column a migration defines whose name says secret
 * or credential. Comments and string literals are taken out first, so a
 * sentence about a credential is not a column; the table is the nearest
 * `CREATE TABLE` or `ALTER TABLE` before the definition.
 */
export function columnsNamedLikeASecret(sql: string): string[] {
  const code = sql
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/'(?:[^']|'')*'/g, "''");
  const found: string[] = [];
  const column = /\b([a-z_]*(?:secret|credential)[a-z0-9_]*)\s+(?:text|jsonb|json|bytea|varchar|character varying)\b/gi;
  const table = /\b(?:CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?|ALTER\s+TABLE(?:\s+IF\s+EXISTS)?(?:\s+ONLY)?)\s+(?:public\.)?"?([a-z_][a-z0-9_]*)/gi;
  for (const m of code.matchAll(column)) {
    const before = [...code.slice(0, m.index).matchAll(table)];
    const owner = before.at(-1)?.[1] ?? '(no table)';
    found.push(`${owner.toLowerCase()}.${m[1]!.toLowerCase()}`);
  }
  return found;
}

describe('every column named like a secret is a site, or named as not one', () => {
  const inTheSchema = new Set<string>();
  for (const chain of CHAINS) {
    for (const file of readdirSync(join(root, chain)).filter((f) => f.endsWith('.sql')).sort()) {
      for (const at of columnsNamedLikeASecret(readFileSync(join(root, chain, file), 'utf8'))) inTheSchema.add(at);
    }
  }

  it('finds the four sites in the migrations at all, so the reading below can be believed', () => {
    for (const site of SECRET_SITES) expect([...inTheSchema]).toContain(site.at);
  });

  it('holds SECRET_SITES and NOT_A_DECRYPTABLE_SECRET equal to the schema', () => {
    const listed = [...SECRET_SITES.map((s) => s.at), ...NOT_A_DECRYPTABLE_SECRET].sort();
    expect(
      [...inTheSchema].sort(),
      'A migration added or removed a column named like a secret or a credential.\n' +
        'If it holds ciphertext, add it to SECRET_SITES in secret-readability.ts, so\n' +
        '`operator.sh secrets` counts it and a rotation moves it (workplan 0186 §5);\n' +
        'if it holds a hash or anything without a key, add it to NOT_A_DECRYPTABLE_SECRET.',
    ).toEqual(listed);
  });

  it('reads past comments and strings, and names the table a column was added to', () => {
    expect(
      columnsNamedLikeASecret(
        [
          "-- the credential text below is prose",
          "COMMENT ON COLUMN x.y IS 'a credential text';",
          'CREATE TABLE public.a (id uuid, token_secret text);',
          'ALTER TABLE b ADD COLUMN IF NOT EXISTS stored_credentials jsonb;',
        ].join('\n'),
      ),
    ).toEqual(['a.token_secret', 'b.stored_credentials']);
  });
});
