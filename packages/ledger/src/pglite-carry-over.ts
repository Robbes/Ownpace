// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The carry-over of an appliance's PGlite database from PostgreSQL 18 to 19
 * (workplan 0181 §3.2 steps 2 to 5), as T1 measured it (§4.1).
 *
 * It runs in a process of its own (`pglite-carry-over-child.ts`), which the
 * start begins and waits for (`pglite-ready.ts`): it loads two engines, about
 * 1 GB at a million items, and that memory goes back when the process ends.
 * This is the one module that imports the old engine, PGlite 0.5.17 under the
 * name `pglite-postgres18` (`scripts/the-old-engine-only-carries-over.unit.test.ts`
 * holds that), and the dump tool, whose PostgreSQL 19 `pg_dump` reads it.
 *
 * Nothing here touches the database directory itself: the old engine reads a
 * copy of it, and the new cluster is written in the work area. The swap is
 * the start's, after this process said the two agree.
 */

import { cpSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { performance } from 'node:perf_hooks';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { pgDump } from '@electric-sql/pglite-tools/pg_dump';
import { PGlite as PGlite18 } from 'pglite-postgres18';
import { pgcrypto as pgcrypto18 } from 'pglite-postgres18/contrib/pgcrypto';
import { errorWithoutValues } from '@openmig/shared';

import {
  CARRIED_FROM_POSTGRES_MAJOR,
  PGLITE_POSTGRES_MAJOR,
  bytesIn,
  fileSnapshot,
  firstChange,
  flushDirectory,
  flushTree,
  mb,
  writeFileDurably,
  type CarryOverSummary,
} from './pglite-directory.ts';

/** What the start hands the carry-over's process. */
export interface CarryOverInput {
  /** The 18 directory: copied, never opened. */
  readonly from: string;
  /** Where the copy goes, and the old engine opens it. */
  readonly readCopy: string;
  /** Where the 19 cluster is written. */
  readonly to: string;
  /** The file written once the two agree. */
  readonly verified: string;
  /** Rows per chunk: T1's 50,000, smaller in the tests so they cross chunks. */
  readonly chunkRows?: number;
}

/** The part of a PGlite instance this module uses, the same on both engines. */
export interface Engine {
  query<R = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
    options?: { rowMode?: 'array' | 'object'; blob?: Blob },
  ): Promise<{ rows: R[]; blob?: Blob }>;
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
  readonly waitReady: Promise<void>;
}

type Say = (line: string) => void;

const quoteLiteral = (value: string): string => `'${value.replace(/'/g, "''")}'`;

/** Every user table, in a stable order, with what the copy and the check need of it. */
interface TableShape {
  readonly name: string; // schema-qualified and quoted
  readonly columns: string; // quoted, comma-separated, generated columns left out
  readonly key: readonly { readonly column: string; readonly type: string }[]; // the primary key, in key order
}

async function tablesOf(db: Engine): Promise<TableShape[]> {
  const rows = (
    await db.query<{ name: string; columns: string | null; key: { column: string; type: string }[] | null }>(`
      SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS name,
             (SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum)
                FROM pg_attribute a
               WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = '') AS columns,
             (SELECT json_agg(json_build_object('column', quote_ident(a.attname),
                                                'type', format_type(a.atttypid, a.atttypmod)) ORDER BY k.ord)
                FROM pg_index i
                CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
                JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
               WHERE i.indrelid = c.oid AND i.indisprimary) AS key
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind = 'r'
         AND n.nspname NOT IN ('pg_catalog', 'information_schema')
         AND n.nspname NOT LIKE 'pg\\_%'
       ORDER BY 1`)
  ).rows;
  return rows.map((r) => ({ name: r.name, columns: r.columns ?? '', key: r.key ?? [] }));
}

const quoteIdent = (name: string): string => `"${name.replace(/"/g, '""')}"`;

/**
 * The settings PostgreSQL keeps as lists (`GUC_LIST_QUOTE`): stored as `"$user", public`, and set
 * again element by element, each quoted, as `pg_dumpall` writes them.
 */
const LIST_SETTINGS = new Set([
  'search_path',
  'temp_tablespaces',
  'session_preload_libraries',
  'shared_preload_libraries',
  'local_preload_libraries',
  'unix_socket_directories',
]);

/** A list setting's stored value, split as PostgreSQL splits it: at commas, double quotes kept together and taken off. */
function listElements(value: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < value.length) {
    while (value[i] === ' ') i += 1;
    let element = '';
    if (value[i] === '"') {
      i += 1;
      for (; i < value.length; i += 1) {
        if (value[i] === '"') {
          if (value[i + 1] === '"') {
            element += '"';
            i += 1;
          } else break;
        } else element += value[i];
      }
      i += 1;
      while (i < value.length && value[i] !== ',') i += 1;
    } else {
      while (i < value.length && value[i] !== ',') element += value[i++];
      element = element.trim();
    }
    out.push(element);
    i += 1;
  }
  return out;
}

/** One stored role setting (`name=value`) as the clause that sets it again. */
function settingClause(entry: string): string {
  const at = entry.indexOf('=');
  const name = entry.slice(0, at);
  const value = entry.slice(at + 1);
  const elements = LIST_SETTINGS.has(name) ? listElements(value) : [value];
  // An empty list is set as one empty element, as PostgreSQL itself reads `SET x TO ''`.
  const to = elements.length > 0 ? elements.map(quoteLiteral).join(', ') : quoteLiteral('');
  return `SET ${quoteIdent(name)} TO ${to}`;
}

/**
 * Roles beyond PostgreSQL's own and the superuser PGlite runs as: `pg_dump` leaves them out. With
 * every attribute the check compares, their settings, and every membership, the ones of the user
 * the carry-over runs as included.
 */
async function copyRoles(from: Engine, to: Engine): Promise<string[]> {
  const roles = (
    await from.query<{
      rolname: string;
      rolcanlogin: boolean;
      rolinherit: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
      rolbypassrls: boolean;
      rolreplication: boolean;
      rolconnlimit: number;
      rolvaliduntil: string | null;
      rolpassword: string | null;
      rolconfig: string[] | null;
    }>(`SELECT a.rolname, a.rolcanlogin, a.rolinherit, a.rolcreatedb, a.rolcreaterole, a.rolbypassrls,
               a.rolreplication, a.rolconnlimit, a.rolvaliduntil::text AS rolvaliduntil, a.rolpassword,
               r.rolconfig
          FROM pg_authid a JOIN pg_roles r ON r.oid = a.oid
         WHERE a.rolname !~ '^pg_' AND a.rolname <> current_user ORDER BY 1`)
  ).rows;
  for (const r of roles) {
    const exists = (await to.query(`SELECT 1 FROM pg_roles WHERE rolname = $1`, [r.rolname])).rows.length > 0;
    const attributes = [
      r.rolcanlogin ? 'LOGIN' : 'NOLOGIN',
      r.rolinherit ? 'INHERIT' : 'NOINHERIT',
      r.rolcreatedb ? 'CREATEDB' : 'NOCREATEDB',
      r.rolcreaterole ? 'CREATEROLE' : 'NOCREATEROLE',
      r.rolbypassrls ? 'BYPASSRLS' : 'NOBYPASSRLS',
      r.rolreplication ? 'REPLICATION' : 'NOREPLICATION',
      `CONNECTION LIMIT ${Number(r.rolconnlimit)}`,
      ...(r.rolvaliduntil === null ? [] : [`VALID UNTIL ${quoteLiteral(r.rolvaliduntil)}`]),
      // The stored hash, as it is: PGlite takes no connection, so it is never used, and the
      // check compares it.
      r.rolpassword === null ? 'PASSWORD NULL' : `PASSWORD ${quoteLiteral(r.rolpassword)}`,
    ].join(' ');
    await to.exec(`${exists ? 'ALTER' : 'CREATE'} ROLE ${quoteIdent(r.rolname)} ${attributes}`);
    for (const entry of r.rolconfig ?? []) await to.exec(`ALTER ROLE ${quoteIdent(r.rolname)} ${settingClause(entry)}`);
  }
  const memberships = (
    await from.query<{ role: string; member: string; admin: boolean; inherit: boolean; set: boolean }>(`
      SELECT r.rolname AS role, m.rolname AS member, a.admin_option AS admin,
             a.inherit_option AS inherit, a.set_option AS set
        FROM pg_auth_members a
        JOIN pg_roles r ON r.oid = a.roleid
        JOIN pg_roles m ON m.oid = a.member
       WHERE r.rolname !~ '^pg_' AND m.rolname !~ '^pg_'
       ORDER BY 1, 2`)
  ).rows;
  for (const g of memberships) {
    await to.exec(
      `GRANT ${quoteIdent(g.role)} TO ${quoteIdent(g.member)} ` +
        `WITH ADMIN ${g.admin ? 'TRUE' : 'FALSE'}, INHERIT ${g.inherit ? 'TRUE' : 'FALSE'}, SET ${g.set ? 'TRUE' : 'FALSE'}`,
    );
  }
  return roles.map((r) => r.rolname);
}

/** A section of the old engine's schema, as PostgreSQL 19's `pg_dump` writes it, run on the new one. */
async function moveSection(from: Engine, to: Engine, section: 'pre-data' | 'post-data'): Promise<number> {
  const file = await pgDump({ pg: from as unknown as PGlite, args: [`--section=${section}`] });
  const sql = await file.text();
  await to.exec(sql);
  // The dump's preamble empties search_path and turns row security off for its session.
  await to.exec('RESET ALL');
  return sql.length;
}

/**
 * Each table's rows, in bounded chunks in key order, through PGlite's
 * `/dev/blob`: `COPY … TO` on the old engine, `COPY … FROM` on the new one.
 * A table with no primary key goes whole; the appliance's chain has none.
 */
async function moveRows(from: Engine, to: Engine, tables: readonly TableShape[], chunkRows: number, say: Say): Promise<number> {
  let moved = 0;
  for (const t of tables) {
    if (!t.columns) continue;
    let rowsHere = 0;
    if (t.key.length === 0) {
      const r = await from.query(`COPY ${t.name} (${t.columns}) TO '/dev/blob'`);
      if (r.blob && r.blob.size > 0) await to.query(`COPY ${t.name} (${t.columns}) FROM '/dev/blob'`, [], { blob: r.blob });
      rowsHere = (await from.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t.name}`)).rows[0]!.n;
    } else {
      const keyList = t.key.map((k) => k.column).join(', ');
      let after: string[] | null = null;
      for (;;) {
        const past: string =
          after === null
            ? ''
            : `WHERE (${keyList}) > (${after.map((v, i) => `${quoteLiteral(v)}::${t.key[i]!.type}`).join(', ')})`;
        // The chunk's last key and its size first, so the copy takes exactly the rows counted.
        const last = (
          await from.query<Record<string, string | number>>(
            `SELECT ${t.key.map((k, i) => `s.${k.column}::text AS k${i}`).join(', ')}, (count(*) OVER ())::int AS n
               FROM (SELECT ${keyList} FROM ${t.name} ${past} ORDER BY ${keyList} LIMIT ${chunkRows}) s
              ORDER BY ${t.key.map((k) => `s.${k.column}`).join(' DESC, ')} DESC
              LIMIT 1`,
          )
        ).rows[0];
        if (!last) break;
        const upTo = t.key.map((_, i) => String(last[`k${i}`]));
        const through = `(${keyList}) <= (${upTo.map((v, i) => `${quoteLiteral(v)}::${t.key[i]!.type}`).join(', ')})`;
        const r = await from.query(
          `COPY (SELECT ${t.columns} FROM ${t.name} ${past ? `${past} AND ${through}` : `WHERE ${through}`} ORDER BY ${keyList}) TO '/dev/blob'`,
        );
        if (r.blob && r.blob.size > 0) await to.query(`COPY ${t.name} (${t.columns}) FROM '/dev/blob'`, [], { blob: r.blob });
        const n = Number(last.n);
        rowsHere += n;
        after = upTo;
        if (n < chunkRows) break;
      }
    }
    if (rowsHere >= 100_000) say(`  ${t.name}: ${rowsHere} rows`);
    moved += rowsHere;
  }
  return moved;
}

/** Every sequence outside PostgreSQL's own schemas, schema-qualified and quoted, in a stable order. */
async function sequencesOf(db: Engine): Promise<string[]> {
  return (
    await db.query<{ name: string }>(`
      SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS name
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind = 'S' AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'
       ORDER BY 1`)
  ).rows.map((r) => r.name);
}

/**
 * Where a sequence stands: its last value and whether it was called. `pg_sequences` says NULL for
 * one not called, so a `setval(…, false)` there reads as a new one: the sequence itself is asked.
 */
async function sequenceState(db: Engine, name: string): Promise<{ last: string; called: boolean }> {
  const r = (await db.query<{ last: string; called: boolean }>(`SELECT last_value::text AS last, is_called AS called FROM ${name}`)).rows[0]!;
  return { last: r.last, called: r.called };
}

/** Each sequence where the old engine has it: `pg_dump` sets them in its data section, which this does not run. */
async function moveSequences(from: Engine, to: Engine): Promise<number> {
  const seqs = await sequencesOf(from);
  for (const name of seqs) {
    const s = await sequenceState(from, name);
    await to.query(`SELECT setval($1::regclass, $2::bigint, $3::boolean)`, [name, s.last, s.called]);
  }
  return seqs.length;
}

/** The queries the check asks both engines, and compares as rows. */
const BESIDE: Record<string, string> = {
  roles: `SELECT a.rolname, a.rolcanlogin, a.rolinherit, a.rolsuper, a.rolcreatedb, a.rolcreaterole, a.rolbypassrls,
                 a.rolreplication, a.rolconnlimit, a.rolvaliduntil::text, a.rolpassword, r.rolconfig::text
            FROM pg_authid a JOIN pg_roles r ON r.oid = a.oid WHERE a.rolname !~ '^pg_' ORDER BY 1`,
  memberships: `SELECT r.rolname, m.rolname, a.admin_option, a.inherit_option, a.set_option FROM pg_auth_members a
                  JOIN pg_roles r ON r.oid = a.roleid JOIN pg_roles m ON m.oid = a.member
                 WHERE r.rolname !~ '^pg_' AND m.rolname !~ '^pg_' ORDER BY 1, 2`,
  extensions: `SELECT extname FROM pg_extension ORDER BY 1`,
  // Where each one stands is asked of the sequence itself, below.
  sequences: `SELECT schemaname, sequencename, data_type::text, start_value::text, increment_by::text,
                     min_value::text, max_value::text, cache_size::text, cycle FROM pg_sequences ORDER BY 1, 2`,
  // Every column of every table and view, in order: its type with its length or precision, NOT
  // NULL, identity, generated, and its default. Dropped columns leave gaps the dump closes, so
  // their numbers are not compared, only their order.
  columns: `SELECT a.attrelid::regclass::text, a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull,
                   a.attidentity, a.attgenerated, pg_get_expr(d.adbin, d.adrelid), a.attcollation::regcollation::text
              FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
              LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
             WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f') AND a.attnum > 0 AND NOT a.attisdropped
               AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'
             ORDER BY 1, a.attnum`,
  policies: `SELECT schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check
               FROM pg_policies ORDER BY 1, 2, 3`,
  indexes: `SELECT schemaname, tablename, indexname, indexdef FROM pg_indexes
             WHERE schemaname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1, 2, 3`,
  triggers: `SELECT tgrelid::regclass::text, tgname, pg_get_triggerdef(oid) FROM pg_trigger
              WHERE NOT tgisinternal ORDER BY 1, 2`,
  'row security': `SELECT c.oid::regclass::text, c.relrowsecurity, c.relforcerowsecurity
                     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE c.relkind = 'r' AND n.nspname NOT IN ('pg_catalog', 'information_schema')
                      AND n.nspname NOT LIKE 'pg\\_%' ORDER BY 1`,
  // Rights by what they allow, not as printed: a table whose one grant is its owner's default
  // comes back with no grant written (0181 §4.1), which allows the same.
  'table rights': `SELECT c.oid::regclass::text, a.grantor::regrole::text,
                          CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END,
                          a.privilege_type, a.is_grantable
                     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                     CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,
                       acldefault(CASE WHEN c.relkind = 'S' THEN 's'::"char" ELSE 'r'::"char" END, c.relowner))) a
                    WHERE c.relkind IN ('r', 'v', 'm', 'S', 'p', 'f')
                      AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'
                    ORDER BY 1, 2, 3, 4`,
  'column rights': `SELECT a.attrelid::regclass::text, a.attname, x.grantor::regrole::text,
                           CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END,
                           x.privilege_type, x.is_grantable
                      FROM pg_attribute a CROSS JOIN LATERAL aclexplode(a.attacl) x
                     WHERE a.attacl IS NOT NULL AND a.attrelid::regclass::text NOT LIKE 'pg\\_%'
                     ORDER BY 1, 2, 3, 4, 5`,
  'schema rights': `SELECT n.nspname, a.grantor::regrole::text,
                           CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END,
                           a.privilege_type, a.is_grantable
                      FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
                     WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'
                     ORDER BY 1, 2, 3, 4`,
  functions: `SELECT p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))
                FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'
                 AND p.prokind IN ('f', 'p') ORDER BY 1`,
  'function rights': `SELECT p.oid::regprocedure::text, a.grantor::regrole::text,
                             CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END,
                             a.privilege_type, a.is_grantable
                        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                        CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                       WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'
                       ORDER BY 1, 2, 3, 4`,
  'default rights': `SELECT d.defaclrole::regrole::text, coalesce(d.defaclnamespace::regnamespace::text, ''),
                            d.defaclobjtype, a.grantor::regrole::text,
                            CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END,
                            a.privilege_type, a.is_grantable
                       FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a
                      ORDER BY 1, 2, 3, 4, 5, 6`,
};

/** Constraints as printed; a CHECK printed differently is parsed again below. */
const CONSTRAINTS = `SELECT c.conrelid::regclass::text AS tbl, c.conname AS name, c.contype AS kind, pg_get_constraintdef(c.oid) AS def
                       FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
                      WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'
                      ORDER BY 1, 2`;

/**
 * Whether the new engine reads a CHECK the old one printed as the very
 * constraint it holds: parsed afresh on an empty copy of the table and
 * printed by the same engine, a difference of form goes, and one of meaning
 * stays (0181 §3.2 step 5: compared by what they allow, not as printed).
 */
async function sameCheck(to: Engine, table: string, oldDef: string, newDef: string): Promise<boolean> {
  await to.exec('BEGIN');
  try {
    await to.exec(`CREATE TEMP TABLE pglite_carry_over_check (LIKE ${table})`);
    await to.exec(`ALTER TABLE pglite_carry_over_check ADD CONSTRAINT pglite_carry_over_check_c ${oldDef}`);
    const again = (
      await to.query<{ def: string }>(
        `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
          WHERE conrelid = 'pglite_carry_over_check'::regclass AND conname = 'pglite_carry_over_check_c'`,
      )
    ).rows[0]?.def;
    return again === newDef;
  } catch {
    return false;
  } finally {
    await to.exec('ROLLBACK');
  }
}

/**
 * The check before the swap (§3.2 step 5). Every table's rows, by count and a
 * checksum of every row in key order; then everything beside the rows. Returns
 * the differences of form it read as the same thing; throws on any other.
 * Exported for its own test: two databases made to differ are refused.
 */
export async function checkTheTwoAgree(from: Engine, to: Engine): Promise<string[]> {
  return check(from, to, await tablesOf(from));
}

async function check(from: Engine, to: Engine, tables: readonly TableShape[]): Promise<string[]> {
  const differ: string[] = [];
  const sameButPrinted: string[] = [];

  const newTables = (await tablesOf(to)).map((t) => t.name);
  const oldTables = tables.map((t) => t.name);
  if (JSON.stringify(newTables) !== JSON.stringify(oldTables)) {
    differ.push(`tables: ${oldTables.length} in PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR}, ${newTables.length} in ${PGLITE_POSTGRES_MAJOR}`);
  }
  for (const t of tables) {
    const order = t.key.length > 0 ? t.key.map((k) => `x.${k.column}`).join(', ') : 'x::text';
    const q = `SELECT count(*)::int AS n, md5(coalesce(string_agg(md5(x::text), '' ORDER BY ${order}), '')) AS h FROM ${t.name} x`;
    const a = (await from.query<{ n: number; h: string }>(q)).rows[0]!;
    const b = (await to.query<{ n: number; h: string }>(q)).rows[0]!;
    if (a.n !== b.n) differ.push(`${t.name}: ${a.n} rows became ${b.n}`);
    else if (a.h !== b.h) differ.push(`${t.name}: the same ${a.n} rows, but not the same values`);
  }

  for (const [what, q] of Object.entries(BESIDE)) {
    const a = JSON.stringify((await from.query(q, [], { rowMode: 'array' })).rows);
    const b = JSON.stringify((await to.query(q, [], { rowMode: 'array' })).rows);
    if (a !== b) differ.push(`${what} differ`);
  }

  const newSequences = new Set(await sequencesOf(to));
  for (const name of await sequencesOf(from)) {
    if (!newSequences.has(name)) continue; // said above, with the sequences
    const a = await sequenceState(from, name);
    const b = await sequenceState(to, name);
    if (a.last !== b.last || a.called !== b.called) differ.push(`sequence ${name} stands elsewhere`);
  }

  const oldCons = (await from.query<{ tbl: string; name: string; kind: string; def: string }>(CONSTRAINTS)).rows;
  const newCons = new Map(
    (await to.query<{ tbl: string; name: string; kind: string; def: string }>(CONSTRAINTS)).rows.map((c) => [`${c.tbl} ${c.name}`, c]),
  );
  if (newCons.size !== oldCons.length) differ.push(`constraints: ${oldCons.length} became ${newCons.size}`);
  for (const c of oldCons) {
    const n = newCons.get(`${c.tbl} ${c.name}`);
    if (!n || n.kind !== c.kind) {
      differ.push(`constraint ${c.name} on ${c.tbl} is missing`);
    } else if (n.def !== c.def) {
      if (c.kind === 'c' && (await sameCheck(to, c.tbl, c.def, n.def))) sameButPrinted.push(`${c.tbl} ${c.name}`);
      else differ.push(`constraint ${c.name} on ${c.tbl} differs`);
    }
  }

  const hasLedger = async (db: Engine) =>
    (await db.query<{ t: string | null }>(`SELECT to_regclass('public.schema_migrations')::text AS t`)).rows[0]!.t !== null;
  if ((await hasLedger(from)) !== (await hasLedger(to))) differ.push('the migration ledger');

  if (differ.length > 0) {
    throw new Error(
      `the two databases do not agree, so nothing was swapped: ${differ.slice(0, 8).join('; ')}` +
        (differ.length > 8 ? `; and ${differ.length - 8} more` : ''),
    );
  }
  return sameButPrinted;
}

async function openEngine(kind: 'old' | 'new', dir: string): Promise<{ db: Engine; version: string }> {
  const db = (
    kind === 'old'
      ? new PGlite18(dir, { extensions: { pgcrypto: pgcrypto18 } })
      : new PGlite(dir, { extensions: { pgcrypto } })
  ) as unknown as Engine;
  await db.waitReady;
  const version = (await db.query<{ v: string }>("SELECT current_setting('server_version') AS v")).rows[0]?.v ?? '';
  const want = kind === 'old' ? CARRIED_FROM_POSTGRES_MAJOR : PGLITE_POSTGRES_MAJOR;
  if (version.split('.')[0] !== want) {
    await db.close();
    throw new Error(`the ${kind} engine is PostgreSQL ${version}, where ${want} was expected`);
  }
  return { db, version };
}

/**
 * Carry the 18 directory at `from` over to a 19 cluster at `to`, check that
 * the two agree, and write `verified`. Throws, having written nothing at
 * `from`, when anything fails.
 */
export async function carryOver(input: CarryOverInput, say: Say = () => {}): Promise<CarryOverSummary> {
  const chunkRows = input.chunkRows ?? 50_000;
  // It bounds each chunk in the SQL (LIMIT): a whole number, checked before anything runs.
  if (typeof chunkRows !== 'number' || !Number.isSafeInteger(chunkRows) || chunkRows < 1) {
    throw new Error(`the chunk size must be a whole number, at least 1; it was ${JSON.stringify(input.chunkRows)}`);
  }
  const t0 = performance.now();
  const bytesBefore = bytesIn(input.from);

  rmSync(input.readCopy, { recursive: true, force: true });
  rmSync(input.to, { recursive: true, force: true });
  say(`copying the PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} directory (${mb(bytesBefore)}) to read it; the original stays as it is`);
  // Nothing may write it meanwhile: the appliance holds its lock, but a release before this one
  // took no lock, and a copy taken while it wrote is not a database.
  const before = fileSnapshot(input.from);
  cpSync(input.from, input.readCopy, { recursive: true });
  const changed = firstChange(before, fileSnapshot(input.from));
  if (changed !== null) {
    throw new Error(
      `the PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} directory changed while it was copied (${changed}): another ` +
        'process writes to it. Stop it, and start the appliance again',
    );
  }

  const old = await openEngine('old', input.readCopy);
  let neu: { db: Engine; version: string } | undefined;
  try {
    neu = await openEngine('new', input.to);
    say(`PostgreSQL ${old.version} read, PostgreSQL ${neu.version} written`);

    await copyRoles(old.db, neu.db);
    await moveSection(old.db, neu.db, 'pre-data');
    const tables = await tablesOf(old.db);
    const rows = await moveRows(old.db, neu.db, tables, chunkRows, say);
    say(`${rows} rows in ${tables.length} tables carried`);
    await moveSection(old.db, neu.db, 'post-data');
    const sequences = await moveSequences(old.db, neu.db);
    const carrySeconds = (performance.now() - t0) / 1000;

    say('checking that the two agree: every row, and everything beside the rows');
    const t1 = performance.now();
    const sameButPrinted = await check(old.db, neu.db, tables);
    // Asked apart: PostgreSQL plans a subquery on a table that is not there, whichever branch runs.
    const ledger = (await neu.db.query<{ t: string | null }>(`SELECT to_regclass('public.schema_migrations')::text AS t`)).rows[0]!.t;
    const migrations =
      ledger === null ? 0 : (await neu.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM schema_migrations`)).rows[0]!.n;
    const checkSeconds = (performance.now() - t1) / 1000;

    const toVersion = neu.version;
    // Closed before the mark is written: a cleanly closed cluster is the one the swap moves.
    await neu.db.close();
    neu = undefined;
    await old.db.close();
    const summary: CarryOverSummary = {
      fromVersion: old.version,
      toVersion,
      tables: tables.length,
      rows,
      sequences,
      migrations,
      carrySeconds: Math.round(carrySeconds * 10) / 10,
      checkSeconds: Math.round(checkSeconds * 10) / 10,
      bytesBefore,
      bytesAfter: bytesIn(input.to),
      sameButPrinted,
    };
    return finish(input, summary);
  } catch (err) {
    if (neu) await neu.db.close().catch(() => {});
    await old.db.close().catch(() => {});
    throw err;
  }
}

/**
 * Why the carry-over failed, as its process answers it to the start, which logs it and puts it in
 * its refusal: the error's message without the values a database error quotes (workplan 0168),
 * and its SQLSTATE, which says what kind of failure it was without them.
 */
export function whyItFailed(err: unknown): string {
  const told = errorWithoutValues(err);
  const message = told instanceof Error ? told.message : String(told);
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) && !message.includes(code)
    ? `${message} (SQLSTATE ${code})`
    : message;
}

/**
 * The mark that the work area holds a checked cluster. PGlite never flushes, so the cluster goes
 * to the disk first, then the mark, written in one rename, then the directories that name them:
 * a mark the start reads is never ahead of the cluster it vouches for.
 */
function finish(input: CarryOverInput, summary: CarryOverSummary): CarryOverSummary {
  flushTree(input.to);
  writeFileDurably(input.verified, `${JSON.stringify(summary, null, 2)}\n`);
  flushDirectory(dirname(dirname(input.verified)));
  rmSync(input.readCopy, { recursive: true, force: true });
  return summary;
}
