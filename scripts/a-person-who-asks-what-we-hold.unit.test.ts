// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PERSON WHO ASKS WHAT WE HOLD (privacy §10; workplan 0155 T4).
 *
 * The privacy policy promises a copy of what we hold about a person to anybody
 * who asks for their own. Until 2026-12-23 the operator runbook answered that
 * with one sentence, *"answer it by hand from those tables"*, and named four of
 * them, while some forty hold something about a person. Whoever answered would
 * have had to find them, on the owner's connection, where row security is not
 * in force and a query that forgets to name the person reads everybody.
 *
 * `docs/operator-runbook.md`, *What we hold about a person, on request*, now
 * writes the queries. A query in a document goes stale without a sound, so this
 * file takes them out of the runbook and runs them on real Postgres (PGlite)
 * with both migration chains, for three people of a fixture: a member who owns
 * an organisation, somebody whose accounts that member moves, and somebody who
 * only asked for access.
 *
 * WHAT IS ASSERTED.
 *
 *   Each file finds what it is for: every query gives rows for at least one of
 *   the three, and the number each of them has. Nobody with nothing here has a
 *   row anywhere.
 *
 *   Nobody else's. Another organisation holds the same tables, filled with a
 *   stranger's rows and with addresses that only look like theirs (one with
 *   letters before it, one with a longer domain): none of it is in any answer.
 *   Nor is a credential, a link's or a code's fingerprint, or a connection's
 *   configuration, and no answer has a column of that name.
 *
 *   No table is forgotten. Every table of both chains is read by a file, is
 *   named in the runbook's list of what only the count finds, or is on the list
 *   below of tables with nothing about a person, with the reason. A migration
 *   that adds a table fails here until it is one of the three.
 *
 *   The count names every table that holds them, a subject of somebody's mail
 *   among them, and gives no text.
 *
 *   What it cannot read is not "nothing" (hard rule 9): a question that failed
 *   is said as not read, and the file is not called empty; an address that is
 *   not one, and a role that row security holds, stop it.
 *
 *   The migration records' own queries (*An export on request*, 0155 T0), which
 *   had no guard, still run on this schema, and name one organisation only.
 *
 *   What they say of an item is what the app's own list says of it, over every
 *   status, answer, age and address change (2026-12-24: the two had come apart),
 *   and of an account that a person connected they name nothing (ADR-0035
 *   decision 5).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfirmationStore, createPgliteDb, runMigrations, withTenant, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import type { MappingId, TenantId } from '@openmig/shared';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUNBOOK_REL = 'docs/operator-runbook.md';
const ABOUT = '### What we hold about a person, on request';
const EXPORT = '### An export on request';

/** A section of the runbook, from its heading to the next one of its level. */
function section(heading: string): string {
  const text = readFileSync(join(ROOT, RUNBOOK_REL), 'utf8');
  const from = text.indexOf(`\n${heading}\n`);
  if (from < 0) return '';
  const to = text.indexOf('\n### ', from + 4);
  return text.slice(from, to < 0 ? undefined : to);
}
const about = section(ABOUT);
/** `about <file> <<'SQL' … SQL`: each file's question. */
const FILES = new Map([...about.matchAll(/^about ([a-z-]+) <<'SQL'\n([\s\S]*?)^SQL$/gm)].map((m) => [m[1]!, m[2]!]));
/** `look <<'SQL' … SQL`: the question whose answer stays on the screen. */
const COUNT = /^look <<'SQL'\n([\s\S]*?)^SQL$/m.exec(about)?.[1] ?? '';
/** What is asked before every question: who they are, in the database's own ids. */
const THEM = /^THEM=\$\(cat <<'SQL'\n([\s\S]*?)^SQL$/m.exec(about)?.[1] ?? '';

/** Tables with nothing about a person in them, and why. */
const NOTHING_ABOUT_A_PERSON: Readonly<Record<string, string>> = {
  app_event: 'a category, a reference and ids; no text and no person (privacy §9)',
  backup_target: "an appliance's; managed writes none",
  byte_budget: 'how much was read from a provider today, per organisation',
  bytes_moved: 'how much was moved, per organisation',
  credit_draw: 'what a month took from the credit, per organisation',
  credit_notice: 'when the mail about the credit went out, per organisation',
  deployment_key: "the deployment's own keys",
  ended_sign_in: "a digest of a signed-out token's signed part and two times; made so that it names nobody",
  erasure_record: 'a hash of an organisation, dates and counts; made so that it names nobody',
  migration_cadence_said: 'which mail about the pace was sent, per migration',
  migration_visit: 'when a migration was looked at, and by nobody it names',
  occupancy_peak: 'how many paths ran at once, per organisation and month',
  path_lifecycle: "a data type's state, per migration",
  policy_preset: 'a rule an organisation set',
  rate_budget: 'how fast a provider may be asked, per organisation',
  run: 'a pass: when, how it ended, and counts',
  site_visit_day: 'day totals of the website',
  sync_tick_beat: 'when the scheduler last ran',
  tenant_pricing: 'the prices agreed with an organisation',
  usage_metric: 'usage figures, per organisation and period',
};

// ---------------------------------------------------------------------------
// psql, as far as the runbook uses it: `:'name'` and `\gset`
// ---------------------------------------------------------------------------

let driver: LedgerDriver;
type Conn = Awaited<ReturnType<LedgerDriver['acquire']>>;
type Row = Record<string, unknown>;

/** A script's statements, a `$$ … $$` block whole; `keep` is psql's `\gset`. */
function statements(script: string): Array<{ sql: string; keep: boolean }> {
  const out: Array<{ sql: string; keep: boolean }> = [];
  let buf = '';
  let quoted = false;
  for (const line of script.split('\n')) {
    if (buf === '' && /^\s*(--.*)?$/.test(line)) continue;
    buf += `${line}\n`;
    if ((line.match(/\$\$/g) ?? []).length % 2 === 1) quoted = !quoted;
    const keep = /\\gset\s*$/.test(line);
    if (quoted || !(keep || /;\s*$/.test(line))) continue;
    out.push({ sql: buf.replace(/(\\gset|;)\s*$/, ''), keep });
    buf = '';
  }
  if (buf.trim() !== '') out.push({ sql: buf, keep: false });
  return out;
}

async function psql(conn: Conn, script: string, vars: Record<string, string>): Promise<Row[]> {
  let rows: Row[] = [];
  for (const { sql, keep } of statements(script)) {
    const filled = sql.replace(/:'(\w+)'/g, (_, name: string) => {
      if (vars[name] === undefined) throw new Error(`the runbook uses :'${name}' and nothing set it`);
      return `'${vars[name].replaceAll("'", "''")}'`;
    });
    rows = (await conn.query<Row>(filled)).rows;
    if (keep) for (const [k, v] of Object.entries(rows[0] ?? {})) vars[k] = String(v);
  }
  return rows;
}
async function onOneSession<T>(work: (conn: Conn) => Promise<T>): Promise<T> {
  const conn = await driver.acquire();
  try {
    return await work(conn);
  } finally {
    // The runbook's session is read-only; the next one here is a new one.
    await conn.query('RESET ALL');
    conn.release();
  }
}

/** Every file's rows and the count, for one person. */
async function askFor(address: string, subject = ''): Promise<{ files: Map<string, Row[]>; count: Map<string, number> }> {
  return onOneSession(async (conn) => {
    const vars: Record<string, string> = { address, subject };
    await psql(conn, THEM, vars);
    const files = new Map<string, Row[]>();
    for (const [name, sql] of FILES) files.set(name, await psql(conn, sql, vars));
    const count = new Map((await psql(conn, COUNT, vars)).map((r) => [String(r.held_in), Number(r.rows)]));
    return { files, count };
  });
}

// ---------------------------------------------------------------------------
// The fixture
// ---------------------------------------------------------------------------

// UUID family 0155f400-…, unused elsewhere in the repo.
const id = (n: number): string => `0155f400-e29b-41d4-a716-${String(446655440000 + n)}`;
const HOME = id(1);
const OTHER = id(2);
const JAN = { address: 'jan@example.org', subject: 'sub-jan-118' };
const MIA = { address: 'mia@example.org' };
const ANA = { address: 'ana@example.org' };
/** In every text of somebody else's, and in every value that must never leave. */
const STRANGER = 'a-stranger';
const SECRET = 'a-secret-value';

async function insert(table: string, row: Row): Promise<void> {
  const conn = await driver.acquire();
  try {
    const keys = Object.keys(row);
    const values = keys.map((k) => {
      const v = row[k];
      return v !== null && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v) ? JSON.stringify(v) : v;
    });
    await conn.query(`INSERT INTO public.${table} (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, values);
  } finally {
    conn.release();
  }
}

/**
 * One organisation with a row in every table a file reads: an owner, somebody
 * they move accounts for, and what both leave behind. `n` starts its ids.
 */
async function organisation(o: {
  tenant: string;
  n: number;
  name: string;
  owner: { address: string; subject: string };
  moved: { address: string; name: string };
  /** Who a file was shared with, is on a list, and is named in a mail's subject. */
  named: string;
}): Promise<void> {
  const { tenant: tenant_id, n } = o;
  const by = o.owner.subject;
  const soon = new Date(Date.now() + 86_400_000);
  const now = new Date();
  await insert('tenant', { id: tenant_id, name: o.name, status: 'active' });
  await insert('tenant_member', { id: id(n + 1), tenant_id, user_id: by, email: o.owner.address, role: 'owner', status: 'active', display_name: o.name, origin: 'requested' });
  await insert('access_request', { id: id(n + 2), email: ` ${o.owner.address.toUpperCase()} `, name: o.name, note: `${o.name} asks`, state: 'granted', tenant_id, decided_at: now, decided_by: 'sub-operator', decision_note: o.name });
  await insert('legal_acceptance', { tenant_id, subject: by, document: 'privacy', version: '1.0', language: 'nl' });
  await insert('gift_allowance', { user_id: by, gifts: 3, set_by: 'sub-operator', note: o.name });
  await insert('gift', { id: id(n + 3), tenant_id, giver_user_id: by, code_hash: `${SECRET}-${n}-1`, expires_at: soon });
  await insert('gift', { id: id(n + 4), tenant_id, giver_user_id: by, code_hash: `${SECRET}-${n}-2`, expires_at: soon, revoked_at: now, revoked_by: by });

  // An account of each of them, moved in one migration that is the second's.
  for (const [i, address] of [o.owner.address, o.moved.address].entries()) {
    await insert('connection', { id: id(n + 10 + i), tenant_id, role: i ? 'target' : 'source', kind: 'imap', display_name: i ? 'New mail' : address, config: { user: address, host: SECRET }, secret_ref: SECRET, encrypted_credentials: { v: SECRET } });
    await insert('mailbox', { id: id(n + 20 + i), tenant_id, connection_id: id(n + 10 + i), external_id: address, primary_address: address, display_name: o.name });
  }
  const mapping_id = id(n + 30);
  await insert('mailbox_mapping', { id: mapping_id, tenant_id, source_mailbox_id: id(n + 20), target_mailbox_id: id(n + 21), status: 'active', mode: 'mirror', pattern: 'shared_s', name: `${o.name}'s mail`, address_changes_applied_by: by, address_changes_applied_at: now, address_changes_applied_digest: 'd'.repeat(64) });
  const person_id = id(n + 40);
  await insert('person', { id: person_id, tenant_id, display_name: o.moved.name, email: o.moved.address, voice: 'nl-je' });
  await insert('person_migration', { mapping_id, person_id, tenant_id });
  await insert('person_link', { id: id(n + 41), tenant_id, person_id, purpose: 'grant', secret_hash: SECRET, created_by: by, expires_at: soon });
  await insert('person_link_try', { link_id: id(n + 41), tenant_id, account_ref: SECRET, refused: 2 });
  await insert('mapping_link', { id: id(n + 42), tenant_id, mapping_id, purpose: 'view', secret_hash: SECRET, created_by: by, expires_at: soon });
  await insert('person_granted_connection', { connection_id: id(n + 11), tenant_id, person_id, link_id: id(n + 41) });
  await insert('address_change', { tenant_id, old_key: `old-${o.moved.address}`, old_address: `old-${o.moved.address}`, new_address: `new-${o.moved.address}`, state: 'confirmed', set_by: by, confirmed_by: by, confirmed_at: now });
  await insert('address_change_person', { tenant_id, old_key: `old-${o.moved.address}`, person_id });

  // What the migration keeps that can name anybody.
  await insert('share_grant', { tenant_id, mapping_id, grant_hash: SECRET, subject: 'file', on_label: `${o.named} may see this`, grantee: o.named, role: 'reader', raw: SECRET, verdict: 'clean', verdict_target: 'x', state: 'skipped', decided_by: by, decided_at: now });
  await insert('group_def', { tenant_id, source_connection_id: id(n + 10), address: `everybody-${n}@example.org`, display_name: o.name, members: JSON.stringify([o.named, `${STRANGER}@example.org`]) });
  await insert('item', { tenant_id, mapping_id, domain: 'email', collection: 'INBOX', natural_key: `<${n}@example.org>`, natural_key_hash: `h${n}`, display_name: `Lunch with ${o.named}?` });
  await insert('decision', { tenant_id, mapping_id, category: 'other', summary: o.name, status: 'resolved', resolved_at: now, resolved_by: by });
  await insert('setup_step', { tenant_id, side: 'source', provider: 'google', step_key: 'consent', state: 'done', decided_by: by, decided_at: now });
  await insert('cutover_event', { tenant_id, mapping_id, to_state: 'PREPARING', triggered_by: by, timestamp: now });

  // The Billing page's.
  await insert('billing_party', { tenant_id, kind: 'business', name: o.name, address_line1: o.name, postal_code: '1000 AA', city: 'Utrecht', country_code: 'NL', vat_number: 'NL000000000B00', invoice_email: o.owner.address });
  await insert('vat_consultation', { tenant_id, country_code: 'NL', vat_number: '000000000B00', valid: true, trader_name: o.name });
  await insert('contract_withdrawal', { tenant_id, withdrawn_by: by, name: o.name, confirm_to: o.owner.address, contract_since: new Date(now.getTime() - 86_400_000), tier_id: 'small', began_on_request: true, language: 'nl' });
  await insert('invoice', { tenant_id, period_start: '2026-11-01', period_end: '2026-11-30', billed_to_name: o.name });
  await insert('payment_method', { tenant_id, mollie_id: `${SECRET}-${n}`, type: 'ideal', brand: o.name });
  await insert('data_allowance', { tenant_id, kind: 'tier', tier_id: 'small', band_gb: 1, price_eur: 1, consented_by: by });
  await insert('tier_pick', { tenant_id, tier_id: 'small', price_eur: 1, picked_by: by });
  await insert('tenant_closure', { tenant_id, closed_at: now, purge_after: soon, closed_by: by });

  // The two logs. The owner took out a member, and a grant came in through the link.
  await insert('audit_log', { tenant_id, actor: by, action: 'member.removed', entity: 'tenant_member', entity_id: id(n + 90), detail: { userId: `${STRANGER}-7`, email: `${STRANGER}@example.org` } });
  await insert('audit_log', { tenant_id, actor: 'grant-link', action: 'link.granted', entity: 'connection', entity_id: id(n + 11), detail: { personLinkId: id(n + 41), account: o.moved.address, connectionId: id(n + 11) } });
  await insert('support_read', { operator_user_id: 'sub-operator', tenant_id, view_name: 'tenant' });
}

beforeAll(async () => {
  driver = (await createPgliteDb({})).driver;
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await organisation({ tenant: HOME, n: 100, name: 'Jan', owner: JAN, moved: { address: MIA.address, name: 'Mia' }, named: 'x-jan@example.org' });
  // The other organisation: a stranger's, whose addresses end or begin as theirs do.
  await organisation({
    tenant: OTHER,
    n: 300,
    name: STRANGER,
    owner: { address: `x-${JAN.address}`, subject: `${STRANGER}-1` },
    moved: { address: `${MIA.address}.uk`, name: STRANGER },
    named: MIA.address,
  });
  // Somebody who only asked, through Jan's recommendation.
  await insert('access_request', { id: id(500), email: ANA.address, name: 'Ana', note: 'Two mailboxes, please.', state: 'open' });
  await insert('gift', { tenant_id: HOME, giver_user_id: JAN.subject, code_hash: `${SECRET}-500`, expires_at: new Date(Date.now() + 86_400_000), redeemed_at: new Date(), redeemed_request_id: id(500) });
  // An operator's searches: one that finds Jan, one for somebody else.
  for (const query of ['jan@exam', `${STRANGER}@`]) await insert('support_read', { operator_user_id: 'sub-operator', view_name: 'people', query, result_count: 1 });
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

/** How many rows each file has for each of the three; a file not named has none. */
const HOLDS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  jan: {
    'access-requests': 1,
    memberships: 1,
    'accepted-texts': 1,
    recommendations: 3,
    'recommendation-allowance': 1,
    connections: 1,
    accounts: 1,
    'invoice-details': 1,
    'vat-checks': 1,
    'contract-withdrawal': 1,
    invoices: 1,
    'payment-methods': 1,
    'what-you-did': 13,
    'audit-log': 1,
    'support-log': 2,
  },
  mia: {
    'moved-person': 1,
    'moved-accounts': 1,
    'your-links': 2,
    'access-you-gave': 1,
    'address-changes': 1,
    connections: 1,
    accounts: 1,
    'shared-with-you': 1,
    'distribution-lists': 1,
    'audit-log': 1,
  },
  ana: { 'access-requests': 1, recommendations: 1 },
};

describe('what we hold about a person: the queries of the runbook, run on the schema of today', () => {
  it('the section is there, with who they are, the files and the count', () => {
    expect(about, `${RUNBOOK_REL} has no "${ABOUT}"`).not.toBe('');
    expect(THEM).not.toBe('');
    expect(COUNT).not.toBe('');
    expect(FILES.size).toBeGreaterThan(15);
  });

  it.each([
    ['a member who owns an organisation', 'jan', JAN.address, ''],
    ['the same, by the id the sign-in service has', 'jan', JAN.address, JAN.subject],
    ['somebody whose accounts are moved', 'mia', ` ${MIA.address.toUpperCase()}`, ''],
    ['somebody who only asked for access', 'ana', ANA.address, ''],
  ])("%s: each file has their rows, and nobody else's", async (_who, key, address, subject) => {
    const { files } = await askFor(address, subject);
    const found = Object.fromEntries([...files].filter(([, rows]) => rows.length > 0).map(([name, rows]) => [name, rows.length]));
    expect(found).toEqual(HOLDS[key]);
    const text = JSON.stringify([...files]);
    expect(text, "a stranger's row or name is in an answer").not.toContain(STRANGER);
    expect(text, 'a credential or a fingerprint is in an answer').not.toContain(SECRET);
    const columns = [...files.values()].flatMap((rows) => rows.flatMap((r) => Object.keys(r)));
    expect(columns.filter((c) => /secret|hash|credential|config|_ref$|(^|_)raw$/.test(c))).toEqual([]);
  });

  it('every file has rows for one of them: none is empty because its query no longer finds anybody', () => {
    const filled = new Set(Object.values(HOLDS).flatMap((h) => Object.keys(h)));
    expect([...FILES.keys()].filter((f) => !filled.has(f))).toEqual([]);
  });

  it('somebody with nothing here has no row in any file, and none in the count', async () => {
    const { files, count } = await askFor('nobody@example.org');
    expect([...files].filter(([, rows]) => rows.length > 0)).toEqual([]);
    expect([...count]).toEqual([]);
  });

  it('the audit log says who did it and where it names them, and not whom else a line names', async () => {
    const jan = (await askFor(JAN.address)).files.get('audit-log')!;
    expect(jan).toMatchObject([{ action: 'member.removed', done_by: 'you', names_you_as: null }]);
    const mia = (await askFor(MIA.address)).files.get('audit-log')!;
    expect(mia).toMatchObject([{ action: 'link.granted', done_by: 'somebody else' }]);
    expect(String(mia[0]!.names_you_as)).toBe(`account: ${MIA.address}; personLinkId: ${id(141)}`);
  });

  it('the count names every table with a row that names them, by address or id, and gives no text', async () => {
    const { files, count } = await askFor(MIA.address);
    // Her own rows, and the texts of a stranger's migration that name her.
    expect([...count.keys()]).toEqual(expect.arrayContaining(['person', 'person_link', 'connection', 'mailbox', 'item', 'share_grant', 'group_def', 'audit_log', 'address_change_person']));
    expect(count.get('item')).toBe(1);
    // Every table a file found her in is in it, so a table in no file stands out.
    expect(files.get('moved-person')).toHaveLength(1);
    // x-jan's rows are not Jan's.
    expect((await askFor(JAN.address)).count.has('item')).toBe(false);
  });

  it('a former member is found by the id the sign-in service has, once no membership names their address', async () => {
    await insert('tenant_member', { tenant_id: HOME, user_id: 'sub-bo-9', email: 'old-bo@example.org', role: 'admin', status: 'removed' });
    await insert('legal_acceptance', { tenant_id: HOME, subject: 'sub-bo-9', document: 'terms', version: '1.0', language: 'en' });
    expect((await askFor('bo@example.org')).files.get('accepted-texts')).toEqual([]);
    const { files } = await askFor('bo@example.org', 'sub-bo-9');
    expect(files.get('accepted-texts')).toHaveLength(1);
    expect(files.get('memberships')).toHaveLength(1);
  });
});

describe('no table is forgotten', () => {
  const read = new Set([...FILES.values()].flatMap((sql) => [...sql.matchAll(/\bpublic\.([a-z_]+)/g)].map((m) => m[1]!)));
  /** The runbook's list of what only the count finds: the first cell of each row under its heading. */
  const counted = new Set(
    [...about.matchAll(/^\| ((?:`[a-z_]+`(?:, )?)+) \|/gm)].flatMap((m) => [...m[1]!.matchAll(/`([a-z_]+)`/g)].map((t) => t[1]!)),
  );

  it('every table of both chains is read by a file, on the runbook\'s list, or on the list of those with nothing about a person', async () => {
    const tables = await onOneSession(async (conn) =>
      (await conn.query<{ t: string }>(`SELECT c.relname AS t FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' ORDER BY 1`)).rows
        .map((r) => r.t)
        // The two runners' own bookkeeping.
        .filter((t) => !t.endsWith('schema_migrations')),
    );
    expect(tables.length).toBeGreaterThan(60);
    expect(
      tables.filter((t) => !read.has(t) && !counted.has(t) && !(t in NOTHING_ABOUT_A_PERSON)),
      `a table nobody has looked at for an access request. Does a row of it say something about a person?\n` +
        `  - their own: a query in ${RUNBOOK_REL}, "${ABOUT.slice(4)}", and its rows in this file's fixture\n` +
        `  - a text that can name anybody, or an operator: the list under the count, there\n` +
        `  - neither: NOTHING_ABOUT_A_PERSON here, with why`,
    ).toEqual([]);
    const gone = [...read, ...counted, ...Object.keys(NOTHING_ABOUT_A_PERSON)].filter((t) => !tables.includes(t));
    expect(gone, 'named, and no longer a table').toEqual([]);
    expect(Object.keys(NOTHING_ABOUT_A_PERSON).filter((t) => read.has(t) || counted.has(t)), 'on two lists').toEqual([]);
  });
});

describe('what cannot be read is not "nothing" (hard rule 9)', () => {
  it.each(['', '   ', 'jan', 'jan@', '%'])('an address that is not one (%j) stops every question', async (address) => {
    await expect(askFor(address)).rejects.toThrow(/not an address/);
  });

  it('a role that row security holds stops every question', async () => {
    await onOneSession(async (conn) => {
      await conn.query('CREATE ROLE a_role_like_the_apps');
      await conn.query('SET ROLE a_role_like_the_apps');
      try {
        await expect(psql(conn, THEM, { address: JAN.address, subject: '' })).rejects.toThrow(/row security/);
      } finally {
        await conn.query('RESET ROLE');
      }
    });
  });

  /** The runbook's first `bash` block, typed at a terminal, then one question. */
  function typed(answer: string, exit = 0) {
    const setup = /^```bash\n([\s\S]*?)^```$/m.exec(about)?.[1] ?? '';
    const home = mkdtempSync(join(tmpdir(), 'about-a-person-'));
    try {
      mkdirSync(join(home, 'ownpace-live'));
      mkdirSync(join(home, 'bin'));
      writeFileSync(join(home, 'answer'), answer);
      // docker: keeps what psql was asked, and answers as the test says.
      writeFileSync(join(home, 'bin', 'docker'), `#!/usr/bin/env bash\ncat >>"$HOME/asked"\necho "$*" >>"$HOME/args"\ncat "$HOME/answer"\nexit ${exit}\n`);
      chmodSync(join(home, 'bin', 'docker'), 0o755);
      const script = `${setup}\nabout memberships <<'SQL'\nSELECT 1 AS x\nSQL\necho "exit $?"\nls -A "$D"\n`;
      const r = spawnSync('bash', ['-c', script], {
        encoding: 'utf8',
        input: `${JAN.address}\n${JAN.subject}\n`,
        env: { PATH: `${join(home, 'bin')}:${process.env.PATH ?? '/usr/bin:/bin'}`, HOME: home },
        timeout: 30_000,
      });
      const exports = join(home, '.persistent', 'ownpace-live', 'exports');
      const dir = existsSync(exports) ? readdirSync(exports)[0] : undefined;
      const file = dir ? join(exports, dir, 'memberships.csv') : '';
      return {
        out: `${r.stdout}${r.stderr}`,
        dir,
        file: file && existsSync(file) ? readFileSync(file, 'utf8') : null,
        asked: existsSync(join(home, 'asked')) ? readFileSync(join(home, 'asked'), 'utf8') : '',
        args: existsSync(join(home, 'args')) ? readFileSync(join(home, 'args'), 'utf8') : '',
      };
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }

  it('every block of the section is bash, as it stands', () => {
    const blocks = [...about.matchAll(/^```bash\n([\s\S]*?)^```$/gm)].map((m) => m[1]!);
    expect(blocks).toHaveLength(4);
    for (const block of blocks) {
      const r = spawnSync('bash', ['-n'], { encoding: 'utf8', input: block });
      expect(`${r.stderr}`, block.slice(0, 200)).toBe('');
      expect(r.status).toBe(0);
    }
  });

  it('a file with rows is written, and a cell a spreadsheet would run is not run', () => {
    const r = typed('organisation,note\n"Jan","=1+1, ""-2"""\n"-3","@x"\n"a\n+b","plain"\n');
    expect(r.out).toMatch(/memberships: written/);
    expect(r.file).toBe('\uFEFForganisation,note\n"Jan","\'=1+1, ""-2"""\n"\'-3","\'@x"\n"a\n+b","plain"\n');
    // Who they are is asked before the question, and the directory names nobody.
    expect(r.asked.indexOf('AS subjects')).toBeGreaterThan(0);
    expect(r.asked.indexOf('SELECT 1 AS x')).toBeGreaterThan(r.asked.indexOf('AS subjects'));
    expect(r.args).toContain(JAN.address);
    expect(r.dir).toMatch(/^person-\d{4}-\d\d-\d\dT\d{6}Z$/);
  });

  it('a file with only its header is taken away and said as nothing', () => {
    const r = typed('organisation,note\n');
    expect(r.out).toMatch(/memberships: nothing/);
    expect(r.file).toBeNull();
  });

  it('a question that failed is said as not read, never as nothing', () => {
    for (const partly of ['', 'organisation,note\n']) {
      const r = typed(partly, 3);
      expect(r.out).toMatch(/memberships: NOT READ/);
      expect(r.out).toMatch(/exit 1/);
      expect(r.out).not.toMatch(/: nothing|: written/);
      expect(r.file, 'a file that was not read is not one to send').toBeNull();
    }
  });
});

describe('an export on request: the migration records, from the same schema (0155 T0)', () => {
  const text = section(EXPORT);
  const PRE = /^PRE=\$\(cat <<'SQL'\n([\s\S]*?)^SQL$/m.exec(text)?.[1] ?? '';
  // `IDS=$(ask …` is one too: the ids the loop goes by.
  const questions = [...text.matchAll(/^ *(?:[A-Z]+=\$\()?(?:ask|csv)[^\n]*<<'SQL'\n([\s\S]*?)^SQL$/gm)].map((m) => m[1]!);
  /** A question as this file can run it: `COPY ( … ) TO STDOUT …` without its wrapper. */
  const bare = (sql: string): string => /^COPY \(([\s\S]*)\) TO STDOUT(?: WITH \(FORMAT csv, HEADER\))?;\s*$/.exec(sql)?.[1] ?? sql;

  it('each of its queries runs, finds the organisation, and names no other', async () => {
    expect(PRE).not.toBe('');
    expect(questions.length).toBeGreaterThanOrEqual(7);
    const theIds = questions.filter((sql) => sql.startsWith('COPY (SELECT m.id FROM'));
    expect(theIds).toHaveLength(1);
    await onOneSession(async (conn) => {
      for (const sql of questions) {
        const vars = { tenant: HOME, mapping: id(130), address: JAN.address };
        await psql(conn, PRE, vars);
        const rows = await psql(conn, bare(sql), vars);
        expect(rows.length, sql.slice(0, 200)).toBeGreaterThan(0);
        expect(JSON.stringify(rows), sql.slice(0, 200)).not.toContain(STRANGER);
        expect(JSON.stringify(rows), sql.slice(0, 200)).not.toContain(SECRET);
        // An id says nothing of whose it is, so these are held to the one migration.
        if (theIds.includes(sql)) expect(rows).toEqual([{ id: id(130) }]);
      }
    });
  });

  // -------------------------------------------------------------------------
  // The state of an item, and whose account it is
  // -------------------------------------------------------------------------

  const RECORDS = id(700);
  /** The organisation's own account; one its person connected; one whose person took it back. */
  const OWN = id(730);
  const GRANTED = id(731);
  const TAKEN_BACK = id(732);
  const NAMED = 'a-name-in-their-account';
  const NO_CHANGE = '2cbba60cb6d49adc1df7c709282f76838ca4cdb6e5062805e6f49e90acd08582';
  const itemsOf = questions.find((q) => q.includes('FROM public.item i') && q.includes('AS outcome')) ?? '';
  const summary = questions.find((q) => q.includes('AS data_type_provider_said')) ?? '';

  async function asked(sql: string, mapping: string): Promise<Row[]> {
    return onOneSession(async (conn) => {
      const vars = { tenant: RECORDS, mapping, address: '' };
      await psql(conn, PRE, vars);
      return psql(conn, bare(sql), vars);
    });
  }

  beforeAll(async () => {
    await insert('tenant', { id: RECORDS, name: 'Records', status: 'active' });
    for (const [i, kind] of ['imap', 'nextcloud'].entries()) {
      await insert('connection', { id: id(710 + i), tenant_id: RECORDS, role: i ? 'target' : 'source', kind, display_name: kind });
      await insert('mailbox', { id: id(720 + i), tenant_id: RECORDS, connection_id: id(710 + i), external_id: kind, primary_address: `${kind}@example.org` });
    }
    const whose = [
      [OWN, {}],
      [GRANTED, { source_secret_ref: SECRET }],
      [TAKEN_BACK, { grant_withdrawn_at: new Date() }],
    ] as const;
    // Every status, with every answer, about this copy and about the one before,
    // and every way a change of an address can wait for it.
    const read = Date.UTC(2026, 11, 20, 9);
    const DUE = 'a'.repeat(64);
    const addresses = [
      {},
      { address_digest_due: DUE, target_version: '"1"' },
      { address_digest: DUE, address_digest_due: DUE, target_version: '"1"' },
      { address_digest: DUE, address_digest_due: NO_CHANGE, target_version: '"1"' },
      { address_digest_due: NO_CHANGE, target_version: '"1"' },
      { address_digest_due: DUE },
      { address_digest_due: DUE, target_version: '' },
      { address_digest_due: DUE, target_version: 'W/"1"' },
      { address_digest_due: DUE, target_version: '"1"', address_left_at: new Date(read) },
    ];
    let n = 0;
    for (const [mapping_id, columns] of whose) {
      await insert('mailbox_mapping', { id: mapping_id, tenant_id: RECORDS, source_mailbox_id: id(720), target_mailbox_id: id(721), status: 'active', mode: 'mirror', pattern: 'shared_s', name: 'Records', target_folder_prefix: mapping_id, ...columns });
      await insert('migration_status', { tenant_id: RECORDS, mapping_id, domain: 'calendar', state: 'failed', last_error: `no such folder: ${NAMED}`, last_error_category: 'source_refused' });
      for (const status of ['pending', 'copied', 'updated', 'skipped', 'failed', 'deleted_source', 'adopted', 'left_behind', 'tombstoned', 'superseded']) {
        for (const answer of [null, 'match', 'differs', 'uncomparable', 'absent', 'unreachable']) {
          for (const [written, address] of [...addresses.map((a) => [null, a] as const), ...[-1, 0, 1].map((ms) => [ms, {}] as const)]) {
            n += 1;
            await insert('item', {
              tenant_id: RECORDS,
              mapping_id,
              domain: 'calendar',
              collection: `/${NAMED}/`,
              natural_key: `${n}-${NAMED}`,
              natural_key_hash: `h${n}`,
              display_name: NAMED,
              status,
              // One that was left behind, or whose copy its owner did away with there, and whose name another file has since (0058 T28, T30).
              superseded_by_natural_key_hash: ['left_behind', 'tombstoned'].includes(status) && n % 4 === 0 ? 'another' : null,
              deletion_applied_at: status === 'tombstoned' && n % 4 !== 0 ? new Date(read) : null,
              size_bytes: 10,
              repaired: NAMED,
              last_error: status === 'failed' ? `could not write ${NAMED}` : null,
              last_error_category: status === 'failed' ? 'target_refused' : null,
              confirmed_answer: answer,
              confirmed_at: answer === null ? null : new Date(read),
              last_synced_at: written === null ? null : new Date(read + written),
              ...address,
            });
          }
        }
      }
    }
  }, 120_000);

  /** The app's own list of a migration: what `GET …/confirmed-list` reads. */
  const appsList = (mapping: string) =>
    withTenant(driver, RECORDS as TenantId, (db) =>
      new ConfirmationStore(db).rowsFor({ tenantId: RECORDS as TenantId, mappingId: mapping as MappingId, addressWaitsFor: () => 'pass' }),
    );

  it('says of every item what the app’s own list says of it, and when it was checked', async () => {
    const theirs = new Map((await appsList(OWN)).map((r) => [r.naturalKey, [r.state, r.confirmedAt?.toISOString().replace('.000Z', 'Z') ?? null]]));
    const all = await asked(itemsOf, OWN);
    // The list leaves out a try that is over, and one that gave its name away. We hold them, so the export has them, and says nothing of that list.
    const notOnIt = all.filter((r) => r.state === null);
    expect(new Set(notOnIt.map((r) => r.outcome))).toEqual(new Set(['replaced by a later version', 'left behind on your decision', 'yours since: you changed or removed our copy there']));
    const ours = new Map(all.filter((r) => r.state !== null).map((r) => [String(r.item), [r.state, r.checked_at]]));
    expect(all).toHaveLength(10 * 6 * 12); // vacuity: every case is there
    expect(notOnIt).toHaveLength(6 * 12 + 2 * ((6 * 12) / 4));
    expect([...theirs.values()].filter(([state]) => state === 'verified').length).toBeGreaterThan(10);
    expect(ours).toEqual(theirs);
  });

  it.each([
    ['a person connected', GRANTED],
    ['a person connected, and took back', TAKEN_BACK],
  ])('names nothing of an account that %s, and counts what the app’s list counts', async (_whose, mapping) => {
    const rows = await asked(itemsOf, mapping);
    const says = JSON.stringify(rows);
    expect(says).not.toContain(NAMED);
    // One row per outcome, reason and state, and no time that points at one item.
    expect(rows.length).toBeLessThan(60);
    for (const column of ['collection', 'item', 'name', 'provider_said', 'first_seen_at', 'last_copied_at', 'repaired', 'checked_at']) {
      expect([...new Set(rows.map((r) => r[column]))], column).toEqual([null]);
    }
    const counted: Record<string, number> = {};
    for (const r of rows) if (r.state !== null) counted[String(r.state)] = (counted[String(r.state)] ?? 0) + Number(r.items);
    const listed: Record<string, number> = {};
    for (const r of await appsList(mapping)) listed[r.state] = (listed[r.state] ?? 0) + 1;
    expect(counted).toEqual(listed);
    expect(rows.reduce((sum, r) => sum + Number(r.size_bytes), 0)).toBe(10 * 10 * 6 * 12);
    // Why an item was not copied is a category, which the owner's pages show as well.
    expect(rows.find((r) => r.outcome === 'not copied: failed')?.reason).toBe('the new account would not accept it');
  });

  it('names the items of the organisation’s own account, one row each, and what its provider said', async () => {
    const rows = await asked(itemsOf, OWN);
    expect(rows).toHaveLength(10 * 6 * 12);
    expect(new Set(rows.map((r) => Number(r.items)))).toEqual(new Set([1]));
    expect(rows.find((r) => r.outcome === 'not copied: failed')).toMatchObject({ collection: `/${NAMED}/`, name: NAMED, provider_said: `could not write ${NAMED}` });
  });

  it('leaves out of the summary what a provider said about an account that a person connected', async () => {
    const said = new Map((await asked(summary, '')).map((r) => [String(r.migration_id), r]));
    expect(said.get(OWN)?.data_type_provider_said).toBe(`no such folder: ${NAMED}`);
    for (const mapping of [GRANTED, TAKEN_BACK]) {
      expect(said.get(mapping)?.data_type_provider_said, mapping).toBeNull();
      expect(said.get(mapping)?.data_type_reason).toBe('the old account would not hand it over');
    }
  });
});
