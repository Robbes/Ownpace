// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN EXPORT NO NAME CAN DISTURB (2026-12-24; workplan 0155 T0).
 *
 * *An export on request* in `docs/operator-runbook.md` writes one file per
 * migration, in a loop over their ids. It read those ids out of the file it had
 * just written, `migrations.csv`, the first column of each line. A migration's
 * name is whatever its owner typed, though, and one with a line break in it
 * takes two lines there. The second was read as an id, and so was every word on
 * it: the export had files named after words, with nothing in them, beside the
 * real ones, and went to the person who asked for what we hold.
 *
 * A comma in a name never did this, since the id comes before the name. The
 * loop asks the database for the ids alone now.
 *
 * WHAT THIS RUNS. The runbook's own two blocks, typed at a bash as they stand,
 * for an organisation on a real PostgreSQL with both migration chains, whose
 * migrations have the names that could disturb it. `docker compose exec … psql`
 * is stood in for by a small Node program that runs what it is handed on this
 * database and writes what PostgreSQL's own COPY sends, so the files are the
 * ones the operator would send: the integration runners are not promised a
 * `psql`.
 *
 * Handed its database (`an-integration-test-is-handed-its-database`).
 *
 * UUID family: 0155f800-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PG_ENTRY = pathToFileURL(createRequire(import.meta.url).resolve('pg')).href;
const HEADING = '### An export on request';

/** The section's bash blocks: the organisation and where the file goes, then the files. */
function blocks(): string[] {
  const text = readFileSync(join(ROOT, 'docs/operator-runbook.md'), 'utf8');
  const from = text.indexOf(`\n${HEADING}\n`);
  expect(from, `the runbook has no "${HEADING}"`).toBeGreaterThan(0);
  const section = text.slice(from, text.indexOf('\n### ', from + 4));
  return [...section.matchAll(/^```bash\n([\s\S]*?)^```$/gm)].map((m) => m[1]!);
}

const P = '0155f800-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const OTHER = `${P}02`;
/** Each migration's name, and how many items it has. */
const MIGRATIONS: ReadonlyArray<readonly [id: string, name: string, items: number]> = [
  [`${P}31`, 'Mail', 1],
  [`${P}32`, 'Mail, calendar, and the rest', 2],
  // A second line that is words, and a third that is another migration's id.
  [`${P}33`, `Old mail\nof the shop, 2019\n${P}31`, 3],
  [`${P}34`, '"quoted"\r\n\tand indented', 0],
];

let pool: pg.Pool;
let home: string;

beforeAll(async () => {
  pool = new pg.Pool({ connectionString: PG, max: 2 });
  await pool.query('DELETE FROM tenant WHERE id = ANY($1)', [[TENANT, OTHER]]);
  for (const [tenant, box, id, name, items] of [
    ...MIGRATIONS.map(([id, name, items], i) => [TENANT, `${P}2${i}`, id, name, items] as const),
    [OTHER, `${P}2a`, `${P}3a`, 'Somebody else’s', 1] as const,
  ]) {
    await pool.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'An export', 'active') ON CONFLICT (id) DO NOTHING`, [tenant]);
    const connection = box.replace(/.{2}$/, (n) => `1${n[1]}`);
    await pool.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config) VALUES ($1, $2, 'source', 'imap', 'Old mail', '{}')`,
      [connection, tenant],
    );
    await pool.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [box, tenant, connection]);
    await pool.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, name, status) VALUES ($1, $2, $3, $4, 'active')`,
      [id, tenant, box, name],
    );
    for (let n = 0; n < items; n += 1) {
      await pool.query(
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
         VALUES ($1, $2, 'email', 'INBOX', $3, $3, 'copied')`,
        [tenant, id, `${id.slice(-2)}-${n}`],
      );
    }
  }

  home = mkdtempSync(join(tmpdir(), 'an-export-'));
  mkdirSync(join(home, 'ownpace-live'));
  mkdirSync(join(home, 'bin'));
  // psql as far as the runbook uses it: `:'name'`, `\gset`, and COPY to its output.
  writeFileSync(
    join(home, 'psql.mjs'),
    [
      `import pg from ${JSON.stringify(PG_ENTRY)};`,
      "import { readFileSync } from 'node:fs';",
      'const [tenant, mapping, address] = process.argv.slice(-3);',
      'const vars = { tenant, mapping, address };',
      'const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });',
      'await client.connect();',
      "client.connection.on('copyData', (m) => process.stdout.write(m.chunk));",
      "let sql = '';",
      'let inABlock = false;',
      'try {',
      "  for (const line of readFileSync(0, 'utf8').split('\\n')) {",
      String.raw`    sql += line.replace(/\\gset\s*$/, ';') + '\n';`,
      "    if (line.split('$$').length % 2 === 0) inABlock = !inABlock;",
      String.raw`    if (inABlock || !/(;|\\gset)\s*$/.test(line)) continue;`,
      String.raw`    const filled = sql.replace(/:'(\w+)'/g, (_, name) => "'" + vars[name].replaceAll("'", "''") + "'");`,
      "    sql = '';",
      '    const { rows, command } = await client.query(filled);',
      String.raw`    if (command === 'SELECT' && !/\\gset/.test(line)) for (const r of rows) console.log(Object.values(r).join(' | '));`,
      '  }',
      '} catch (e) {',
      "  console.error('ERROR:  ' + e.message);",
      '  process.exitCode = 3;',
      '} finally {',
      '  await client.end();',
      '}',
      '',
    ].join('\n'),
  );
  writeFileSync(join(home, 'bin', 'docker'), `#!/usr/bin/env bash\nexec node "$HOME/psql.mjs" "$@"\n`);
  chmodSync(join(home, 'bin', 'docker'), 0o755);
}, 120_000);

afterAll(async () => {
  await pool.query('DELETE FROM tenant WHERE id = ANY($1)', [[TENANT, OTHER]]);
  await pool.end();
  rmSync(home, { recursive: true, force: true });
}, 60_000);

describe('the export by hand, typed as the runbook has it', () => {
  it('writes one file for each migration, whatever its name holds, and none for a word of a name', () => {
    const [organisation, files] = blocks();
    const run = spawnSync('bash', ['-c', `${organisation}\n${files}`], {
      encoding: 'utf8',
      input: `${TENANT}\n\n`,
      env: { PATH: `${join(home, 'bin')}:${process.env.PATH ?? '/usr/bin:/bin'}`, HOME: home, TEST_DATABASE_URL: PG },
      timeout: 60_000,
    });
    expect(run.stderr).not.toContain('ERROR');

    const exports = join(home, '.persistent', 'ownpace-live', 'exports');
    const [made, ...more] = readdirSync(exports);
    expect(more).toEqual([]);
    expect(readdirSync(join(exports, made!)).sort()).toEqual(
      [...MIGRATIONS.map(([id]) => `items-${id}.csv`), 'migrations.csv', 'summary.csv', 'support-log.csv'].sort(),
    );

    const read = (name: string): string => readFileSync(join(exports, made!, name), 'utf8');
    for (const [id, name, items] of MIGRATIONS) {
      const lines = read(`items-${id}.csv`).trimEnd().split('\n');
      expect(lines.slice(1), `the items of ${JSON.stringify(name)}`).toHaveLength(items);
      for (const line of lines.slice(1)) expect(line).toMatch(new RegExp(`^email,INBOX,${id.slice(-2)}-\\d,`));
    }
    // The name itself is in the file as it is, its line break in quotes.
    expect(read('migrations.csv')).toContain(`"Old mail\nof the shop, 2019\n${P}31"`);
    expect(read('migrations.csv')).not.toContain('Somebody else');
  }, 90_000);
});
