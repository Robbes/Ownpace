// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Does the Drizzle schema describe the database the migrations actually build?
 * (workplan 0085, after a bug that reached CI.)
 *
 * ## The bug this exists to have caught
 *
 * Migration 0025 added `billed_to_name` to `invoice`. The matching edit to
 * `schema-pg.ts` was applied with an anchored replace, and the anchor —
 * `tenantId … references(…)` followed by `periodStart` — matches **two**
 * tables. It landed on `usage_metric`, which is defined first.
 *
 * So the SQL had the column on `invoice` and the ORM believed it was on
 * `usage_metric`. Every unit test passed: PGlite runs the real migrations, so
 * the database was right, and nothing in the unit tier inserts into
 * `usage_metric` through Drizzle. It failed in the integration tier, on a table
 * nobody had touched, with `column "billed_to_name" of relation "usage_metric"
 * does not exist`.
 *
 * That is the worst shape of failure available here: **the two halves of one
 * change drift, and the tests that would notice are the ones nobody thought to
 * run.** The fix is not to be more careful — it is to make the two halves
 * compare themselves.
 *
 * ## What it checks, and what it does not
 *
 * Column NAMES, per table, both directions. Not types, not nullability, not
 * defaults: Drizzle's type names and Postgres's do not correspond one-to-one,
 * and a check that needs a translation table is a check that will be wrong in
 * a way nobody notices. Names are unambiguous, and names are what drift.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTableColumns, getTableName, is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { createPgliteDb } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import { runManagedMigrations } from '@openmig/managed';
import * as schemaPg from './schema-pg.ts';
// The billing tables were declared in schema-pg.ts until ADR-0036 moved them to
// @openmig/managed. There is still ONE database and ONE migration chain, so
// there is still one guard over it — the import is test-only (a devDependency,
// deliberately not a real one) and `covers every table the migrations create`
// below fails if it is ever dropped.
import * as schemaManaged from '@openmig/managed/schema-managed';
import type { LedgerDriver, LedgerConnection } from './driver.ts';

let driver: LedgerDriver;
let conn: LedgerConnection;

/**
 * Columns the migrations create and the ORM deliberately does not model.
 *
 * Named with reasons rather than silently tolerated, the same way 0081's
 * 500-guard allow-lists its two deliberate exceptions: an unexplained
 * exception becomes a place future drift can hide.
 *
 * Both of these are pre-existing and were found BY this test. Neither is
 * "fine" — each is a follow-up with a real decision attached — but declaring
 * them belongs in a change that can weigh the consequences, not in the fix
 * that added the guard.
 */
const UNDECLARED_ON_PURPOSE: Readonly<Record<string, string>> = {
  'item.item_type':
    'Documented in ledger.ts: because the ORM cannot see it, the unique constraint ' +
    '(tenant_id, mapping_id, item_type, natural_key_hash) has no nameable conflict target, ' +
    'which is why recordFailure does UPDATE-then-INSERT instead of ON CONFLICT DO UPDATE. ' +
    'Declaring it would let that be simplified — a real improvement, and a behaviour change ' +
    'to make deliberately rather than as a side effect.',
  'connection.encrypted_credentials':
    'Declaring it would make it appear in every `select()` on connection — and several call ' +
    'sites select the whole row. The failure mode of getting that wrong is credential ' +
    'disclosure in an API response, so it needs a pass over every consumer, not a one-line ' +
    'schema addition.',
};

/** Every table the ORM declares, by its real Postgres name. */
function declaredTables(): Array<{ name: string; columns: string[] }> {
  const out: Array<{ name: string; columns: string[] }> = [];
  for (const module of [schemaPg, schemaManaged]) {
    for (const value of Object.values(module)) {
      if (!is(value, PgTable)) continue;
      const columns = Object.values(getTableColumns(value)).map((c) => c.name);
      out.push({ name: getTableName(value), columns: columns.sort() });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

beforeAll(async () => {
  const made = await createPgliteDb({});
  driver = made.driver;
  await runMigrations({ driver, logger: () => {} });
  // Both chains, because there is one database (ADR-0036). Running only the
  // shared one would leave the managed tables declared by `schemaBilling` and
  // created by nothing, and the "declares no column the migrated database does
  // not have" direction would report five phantom tables — a guard failing on
  // its own incompleteness rather than on drift.
  await runManagedMigrations({ driver, logger: () => {} });
  conn = await driver.acquire();
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

/**
 * Tables the request path is deliberately NOT given the usual four on.
 *
 * The rule above — every table `app_user` can reach has SELECT, INSERT and
 * UPDATE — is right for a tenant table, which is what every other table is. A
 * table whose whole design is that the request path may write it and never read
 * it needs an exception, and an exception has to say why or it reads as an
 * oversight the next person tidies away.
 *
 * `erasure_record`'s narrowing (no DELETE) has its own case further down and
 * predates this list; it is left there rather than moved, because that test
 * says something this one cannot — that the narrowing is a REVOKE, since the
 * baseline's `ALTER DEFAULT PRIVILEGES` grants all four on every new table and
 * a narrower GRANT would change nothing.
 */
const NARROWER_ON_PURPOSE: Record<string, { privileges: string[]; why: string }> = {
  erasure_record: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'The evidence of an erasure (workplan 0085). The request path writes a receipt at the ' +
      "close and records a reopen's withdrawal, `withdrawn_at`, the one column granted back to " +
      'it, and reads its own; DELETE was revoked by managed 0001 and table-wide UPDATE by managed ' +
      '0074 (0006 §AF, question 6). Its own case below pins both.',
  },
  audit_log: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'What happened, and who did it: written by inserts, never changed. The request path ' +
      'reads its organisation\'s rows and adds to them; the purge of a closed organisation ' +
      'deletes them as the system role (managed 0033), and retention does not prune it. UPDATE ' +
      'and DELETE are revoked (ledger 0077; 0006 §AF, question 11), so a session cannot change ' +
      'or remove what the log says it did.',
  },
  correspondent_action: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'What a person said they did about a sender on the list of who writes (ledger 0078; ' +
      'workplan 0188 §6.3): written once and never changed, a mark taken off being a row of ' +
      'its own. The rows go with their sender, by the cascade, or with a closed organisation, ' +
      'by the system role, so the request path adds and reads and no more. UPDATE and DELETE ' +
      'are revoked where the table is made.',
  },
  deployment_key: {
    privileges: [],
    why:
      "The key the audit export's pseudonyms are made with (migration 0062, workplan 0129 T4). " +
      'Nothing on the request path has any business with it: the export reads it as the owner, ' +
      'and a session that could read it could undo every pseudonym the export ever wrote. No ' +
      'privilege at all, revoked from the default the baseline grants.',
  },
  app_event: {
    privileges: ['INSERT'],
    why:
      'The application writes its own errors and warnings from any context, often with no ' +
      'tenant (migration 0059, workplan 0129 T1), and no customer reads them: they are the ' +
      "operator's, read through a view that runs as its owner (0129 T2). INSERT only, so a " +
      'tenant session can write an event and cannot read one, not even its own. The table has ' +
      'no row security for the same reasons, and its migration says so where it is created.',
  },
  access_request: {
    privileges: ['INSERT', 'SELECT', 'UPDATE'],
    why:
      'A public, unauthenticated route writes it (workplan 0093) and nothing tenant-scoped may ' +
      'read it — a request PRECEDES a tenant, so there is no tenant_isolation policy to write. ' +
      'It was INSERT only until migration 0005 gave OPERATORS a way to answer the door: a GRANT ' +
      'is per-role, and the operator reads through the same app_user as everybody else, so the ' +
      'blanket REVOKE could not survive. What replaced it is a policy keyed on app.current_user ' +
      '(operator_may_read / operator_may_decide) — which is why the exception is still narrow: ' +
      'NO DELETE, for anybody. A request is decided, never erased, so a refusal cannot be made ' +
      'to disappear afterwards. See packages/managed/migrations/0002 and 0005, ' +
      'access-request-under-rls.unit.test.ts and operator-under-rls.unit.test.ts.',
  },
  invoice: {
    privileges: ['DELETE', 'INSERT', 'SELECT'],
    why:
      'An issued invoice is immutable (ADR-0044; managed migration 0014, workplan 0111 §"The ' +
      'refusal, designed"): table-level UPDATE is REVOKED and replaced by a COLUMN-LEVEL grant ' +
      'on the lifecycle-and-draft-amounts surface (status, amounts, payment fields, metadata, ' +
      'timestamps) — invisible to role_table_grants, because column grants live in ' +
      'column_privileges, which is exactly why the check above went red the day the narrowing ' +
      'landed. The exact column list is pinned in BOTH directions by ' +
      'invoice-refusal-under-rls.unit.test.ts, and a BEFORE UPDATE trigger enforces the status ' +
      'machine and freezes document columns past draft, for every role. DELETE stays for now: ' +
      "whether the request path should lose it outright is T10's question, decided where the " +
      'erasure purge (the one legitimate deleter, on the owner path) lands.',
  },
  vat_consultation: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'The VIES consultation log (workplan 0111 T2, managed migration 0013) is EVIDENCE: the ' +
      'consultation number is what makes a VAT check a defence, and evidence that can be edited ' +
      'or deleted afterwards proves nothing. So the request path appends and reads — re-checking ' +
      'a number is legitimate and simply adds a row — while UPDATE and DELETE are REVOKED (the ' +
      'baseline default-grants them, so a narrower GRANT alone would change nothing). The one ' +
      'deleter is the erasure purge, through the owner connection (PURGED_TABLES).',
  },
  legal_acceptance: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'Which version of the Alpha conditions, the privacy policy and the terms a person ' +
      'accepted, and when (workplan 0139 T3, managed migration 0032). A record of consent that ' +
      'could be rewritten afterwards proves nothing, so the request path appends and reads, and ' +
      'UPDATE and DELETE are REVOKED from the default the baseline grants; the policies allow ' +
      'nothing else either. A new version is a new row. The one deleter is the erasure purge, ' +
      'through the owner connection (PURGED_TABLES).',
  },
  data_allowance: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'Each yes to a step up at the data ceiling (workplan 0109 T6, managed migration 0037): a ' +
      'decision the customer made, with the price they were shown, which the invoice will ' +
      'charge. A yes that could be edited afterwards agrees to nothing, so the request path ' +
      'appends and reads, and UPDATE and DELETE are REVOKED from the default the baseline ' +
      'grants. A top-up is a new row that raises the ceiling; nothing is rewound. The one ' +
      'deleter is the erasure purge, through the system role (PURGED_TABLES).',
  },
  tier_pick: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'Each tier a person picked (workplan 0157 T6, managed migration 0044): the least a month ' +
      'bills, chosen by the customer, with the price they were shown. A pick that could be ' +
      'edited afterwards agrees to nothing, so the request path appends and reads, and UPDATE ' +
      'and DELETE are REVOKED from the default the baseline grants. A lower pick is a new row ' +
      'that counts from the next month; nothing is rewound. The one deleter is the erasure ' +
      'purge, through the system role (PURGED_TABLES).',
  },
  contract_withdrawal: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'Each withdrawal from a paid contract (workplan 0111 T7, managed migration 0049; terms §7): ' +
      'the name the consumer gave, where the confirmation went, and the contract, from whose moment ' +
      'every yes and pick before it counts for nothing. A withdrawal that could be edited afterwards ' +
      'records nothing, so the request path appends and reads, and UPDATE and DELETE are REVOKED ' +
      'from the default the baseline grants. The one deleter is the erasure purge, through the ' +
      'system role (PURGED_TABLES).',
  },
  money_given_back: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'An operator\'s mark that a credit note\'s money was paid back by hand (workplan 0111, managed ' +
      'migration 0055): who and when. A mark that could be changed or taken back records nothing, ' +
      'so the request path appends and reads, and UPDATE and DELETE are REVOKED from the default ' +
      'the baseline grants. It goes with its credit note, by the cascade, when an erasure purges it.',
  },
  credit_draw: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'What each month took from the credit of a year paid ahead (workplan 0111 T11, managed ' +
      'migration 0056): credit taken is money spent, and a draw that could be edited afterwards ' +
      'would change what a customer paid, so the month task appends and reads, and UPDATE and ' +
      'DELETE are REVOKED from the default the baseline grants. The one deleter is the erasure ' +
      'purge, through the system role (PURGED_TABLES).',
  },
  credit_notice: {
    privileges: ['INSERT', 'SELECT'],
    why:
      'The email that the credit of a year paid ahead is running out, once said (workplan 0111 T11, ' +
      'managed migration 0057): a notice said is not unsaid, so the month task claims it with an ' +
      'insert and reads it, and UPDATE and DELETE are REVOKED from the default the baseline grants. ' +
      'The one deleter is the erasure purge, through the system role (PURGED_TABLES).',
  },
  organisation_hold: {
    privileges: ['INSERT', 'SELECT'],
    why:
      "An operator's hold on one organisation (workplan 0143 T2d, managed migration 0075): since " +
      'when, by whom, and what its members were told. It begins and it ends, and says nothing else ' +
      'afterwards, so the two columns that end it, `ended_at` and `ended_by`, are the only ones the ' +
      'request path may update, and those grants are column-level, which role_table_grants does not ' +
      'show. UPDATE of the table and DELETE are REVOKED from the default the baseline grants. Who may ' +
      'begin or end one is the policies\' (organisation-hold-under-rls.unit.test.ts). The one deleter ' +
      'is the erasure purge, through the system role (PURGED_TABLES).',
  },
  platform_operator: {
    privileges: ['SELECT'],
    why:
      'The list of people who may grant access (workplan 0093 T6, migration 0005). SELECT only, ' +
      'and the policy narrows even that to your own row: the check answers "am I an operator", ' +
      'never "who is" — a list of who can provision accounts is a list of who to phish. Rows ' +
      'are written by the OWNER connection alone (pnpm --filter @openmig/api operator:add), ' +
      'because an operator who could appoint another one would take the decision away from the ' +
      'person whose deployment it is. See operator-under-rls.unit.test.ts.',
  },
  ended_sign_in: {
    privileges: ['DELETE', 'INSERT', 'SELECT'],
    why:
      'Sign-ins ended by signing out (workplan 0158, managed migration 0077): the SHA-256 of the ' +
      "token's signed part, and when the token would have ended by itself. The request path asks it " +
      'for every token it verifies and writes it at a sign-out. It may not change a row, so UPDATE ' +
      'is REVOKED from the default the baseline grants, and the DELETE it keeps is held by the ' +
      'policy to rows whose token has ended, which say nothing the verification does not ' +
      '(ended-sign-ins-under-rls.unit.test.ts). No organisation owns a row and none holds personal ' +
      'data, so the erasure purge has nothing to remove here.',
  },
  sync_tick_beat: {
    privileges: ['SELECT'],
    why:
      'When each scheduled task last completed a run (workplan 0142 T2, managed migration 0030). ' +
      'The tick writes its beat over the owner connection, and the readiness route reads it as ' +
      'the request path. SELECT only, so no request can forge a beat that says the tick ran. No ' +
      'row security and no personal data, and its migration says so where it is created.',
  },
};

describe('the Drizzle schema and the migrations describe the same database', () => {
  it('finds tables to compare, so the checks below are not vacuous', () => {
    // A introspection helper that returns nothing would make every assertion
    // below pass perfectly.
    expect(declaredTables().length).toBeGreaterThan(20);
  });

  it('covers every table the migrations create, in both schema modules', () => {
    // The vacuity check above counts tables, so it stays green if a whole
    // module drops out of the walk: `schema-pg` alone still declares far more
    // than 20. When the billing tables moved to @openmig/managed (ADR-0036)
    // this guard silently stopped covering three of them — the direction that
    // finds undeclared columns skips any table the ORM does not model, so the
    // loss looked exactly like success.
    //
    // Named, so that dropping the schemaBilling import fails here with the
    // reason rather than nowhere.
    const names = new Set(declaredTables().map((t) => t.name));
    for (const table of [
      'invoice',
      'payment_method',
      'usage_metric',
      'tenant_member',
      'erasure_record',
      'tenant_pricing',
      'tenant_closure',
      'person',
      'person_migration',
      'legal_acceptance',
    ]) {
      expect(names.has(table), `${table} is created by the migrations but no ` +
        'schema module in this guard declares it, so nothing checks it for drift').toBe(true);
    }
  });

  it('declares no column the migrated database does not have', async () => {
    const { rows } = await conn.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`,
    );
    const actual = new Map<string, Set<string>>();
    for (const r of rows) {
      const set = actual.get(r.table_name) ?? new Set<string>();
      set.add(r.column_name);
      actual.set(r.table_name, set);
    }

    // Named, not counted: "3 columns differ" tells the next person nothing
    // about which table they are looking for.
    const phantom: string[] = [];
    for (const table of declaredTables()) {
      const real = actual.get(table.name);
      if (!real) {
        phantom.push(`${table.name}: the ORM declares this table and no migration creates it`);
        continue;
      }
      for (const column of table.columns) {
        if (!real.has(column)) phantom.push(`${table.name}.${column}`);
      }
    }
    expect(phantom).toEqual([]);
  });

  it('has a declaration for every column the migrations create', async () => {
    // The other direction. A column added by a migration and never declared is
    // invisible to every typed query — which is how `rate_budget` shipped in
    // 0024 with no schema entry at all, unnoticed until something tried to read
    // the balance it had just spent (0083 T7).
    const { rows } = await conn.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`,
    );
    const declared = new Map(declaredTables().map((t) => [t.name, new Set(t.columns)]));

    const undeclared: string[] = [];
    for (const r of rows) {
      // Only tables the ORM claims to model. `schema_migrations` is the
      // migrator's own bookkeeping and has no business in the schema file.
      const columns = declared.get(r.table_name);
      if (!columns) continue;
      const key = `${r.table_name}.${r.column_name}`;
      if (!columns.has(r.column_name) && !(key in UNDECLARED_ON_PURPOSE)) undeclared.push(key);
    }
    expect(undeclared).toEqual([]);
  });

  it('still has every deliberately-undeclared column, so the list stays honest', async () => {
    // If one of these is later declared, the allow-list entry has to go too —
    // otherwise it silently starts covering nothing, and the next person reads
    // an exception that no longer exists as a rule that still applies.
    const { rows } = await conn.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`,
    );
    const real = new Set(rows.map((r) => `${r.table_name}.${r.column_name}`));
    const declared = new Map(declaredTables().map((t) => [t.name, new Set(t.columns)]));

    for (const key of Object.keys(UNDECLARED_ON_PURPOSE)) {
      expect(real.has(key), `${key}: allow-listed but no longer in the database`).toBe(true);
      const [table, column] = key.split('.');
      expect(
        declared.get(table!)?.has(column!),
        `${key}: now declared — remove it from UNDECLARED_ON_PURPOSE`,
      ).toBe(false);
    }
  });

  it('grants the request path access to every table it has to reach', async () => {
    // The API connects as `app_user` so RLS is always in force (0011 T1). A
    // table created without a grant is INVISIBLE to it, and the symptom is a
    // 500 from whichever route writes it.
    //
    // The unit tier could not catch that on its own: PGlite runs as the owner,
    // so nothing local exercises a grant. This asks the catalogue instead,
    // which needs no privileges to read — and it is how a missing grant on
    // `erasure_record` would have been caught before CI rather than after.
    const { rows } = await conn.query<{ table_name: string; privilege_type: string }>(
      `SELECT table_name, privilege_type FROM information_schema.role_table_grants
        WHERE grantee = 'app_user' AND table_schema = 'public'`,
    );
    const granted = new Map<string, Set<string>>();
    for (const r of rows) {
      const set = granted.get(r.table_name) ?? new Set<string>();
      set.add(r.privilege_type);
      granted.set(r.table_name, set);
    }

    const missing: string[] = [];
    for (const table of declaredTables()) {
      if (table.name in NARROWER_ON_PURPOSE) continue;
      const privileges = granted.get(table.name);
      if (!privileges) {
        missing.push(`${table.name}: app_user has no grant at all`);
        continue;
      }
      for (const needed of ['SELECT', 'INSERT', 'UPDATE']) {
        if (!privileges.has(needed)) missing.push(`${table.name}: missing ${needed}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('has an exception for every table it skips, and pins what that table really has', async () => {
    // An allow-list that nothing checks becomes a list of things nobody looks
    // at. Every entry above is asserted EXACTLY here, so narrowing a grant
    // further — or widening one back — fails with the sentence that explains
    // why it was narrow.
    for (const [table, expected] of Object.entries(NARROWER_ON_PURPOSE)) {
      const { rows } = await conn.query<{ privilege_type: string }>(
        `SELECT privilege_type FROM information_schema.role_table_grants
          WHERE grantee = 'app_user' AND table_schema = 'public' AND table_name = $1`,
        [table],
      );
      expect([...new Set(rows.map((r) => r.privilege_type))].sort(), `${table}'s grants`).toEqual(
        [...expected.privileges].sort(),
      );
    }
  });

  it('does not let the request path delete an erasure record', async () => {
    const { rows } = await conn.query<{ privilege_type: string }>(
      `SELECT privilege_type FROM information_schema.role_table_grants
        WHERE grantee = 'app_user' AND table_schema = 'public' AND table_name = 'erasure_record'`,
    );
    // The baseline's ALTER DEFAULT PRIVILEGES grants all four on every new
    // table, so this is REVOKED rather than merely ungranted — which is the
    // whole reason the migration says so out loud. A first attempt asserted
    // this by writing a narrower GRANT, which changed nothing: a grant cannot
    // take away what default privileges already gave.
    const privileges = new Set(rows.map((r) => r.privilege_type));
    // And no UPDATE of the table either since managed 0074 (0006 §AF,
    // question 6): the one column a reopen writes, granted by itself.
    expect([...privileges].sort()).toEqual(['INSERT', 'SELECT']);
    expect(privileges.has('DELETE')).toBe(false);
    const columns = await conn.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.column_privileges
        WHERE grantee = 'app_user' AND table_schema = 'public' AND table_name = 'erasure_record'
          AND privilege_type = 'UPDATE'`,
    );
    expect(columns.rows.map((r) => r.column_name)).toEqual(['withdrawn_at']);
  });

  it('puts billed_to_name on invoice and NOT on usage_metric', async () => {
    // The specific bug, pinned by name. The checks above would catch it, but a
    // regression should fail with the sentence that explains it rather than as
    // one line in a list.
    const invoice = declaredTables().find((t) => t.name === 'invoice');
    const usage = declaredTables().find((t) => t.name === 'usage_metric');
    expect(invoice?.columns).toContain('billed_to_name');
    expect(usage?.columns).not.toContain('billed_to_name');
  });
});
