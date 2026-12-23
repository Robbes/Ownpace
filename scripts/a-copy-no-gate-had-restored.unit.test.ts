// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A COPY NO GATE HAD RESTORED (workplan 0134 T5, *A drill in the managed gate*;
 * 2026-12-23).
 *
 * Live's one way back from an update that goes wrong is the copy taken right
 * before it (`copy-before-update.sh`). The copy of the app's database was read
 * back by its list of entries, and no gate restored one: the managed gate
 * drilled the identity provider's database only, the migration chains were
 * proved from an empty database and from the releases before, and the runbook
 * said the procedure had not been drilled for the managed edition.
 *
 * `deploy/compose/restore-drill.sh`, the managed gate's step after the smoke,
 * dumps the app's database with the copy's own command, restores it into a
 * second database on the same server, runs both migration chains on that and
 * compares the rows of every table. What it must never get wrong:
 *
 *   The database in use. It is only read: one snapshot, `pg_dump` and counts.
 *   The second one has a fixed name of its own, a stack whose database is
 *   called that is refused, and `--create`, which takes the name from the dump
 *   and would replace the database in use, is never used.
 *
 *   A round trip that is none. A dump that failed or is empty, one that does
 *   not read back or does not restore, a chain that fails or finds something
 *   to do, a table missing, one too many or with another number of rows, and a
 *   database the smoke never used each fail it, and say which.
 *
 *   What stays behind. The second database is dropped and the dump removed on
 *   every way out, a failure and a signal included; one that cannot be dropped
 *   fails the drill.
 *
 *   What a public log shows. The number of tables, and by how much one
 *   differs; never how many rows the stack holds.
 *
 *   Live. It refuses there before any `docker` call.
 *
 * `docker` is a stub on the PATH that keeps the second database's state. The
 * script itself was run on 2026-12-23 against a real PostgreSQL 16 with both
 * chains applied, with rows written and deleted meanwhile, with a row, a table
 * and a migration's record taken away, and killed halfway.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const SCRIPT = 'deploy/compose/restore-drill.sh';
const SECOND = 'ownpace_restore_drill';

const tempDirs: string[] = [];
// Many large temp folders can outlast vitest's 10 s hook timeout on a loaded run.
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
}, 120_000);

/** Shell comments removed: a rule must not be satisfied by its own explanation. */
const code = (text: string): string =>
  text
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');

/** What goes wrong, if anything: one fault a run. */
type Fault =
  | ''
  | 'down'
  | 'dump-fails'
  | 'dump-empty'
  | 'unused'
  | 'list-fails'
  | 'no-entries'
  | 'create-fails'
  | 'restore-fails'
  | 'chain-fails'
  | 'chain-applies'
  | 'row-lost'
  | 'row-more'
  | 'table-lost'
  | 'table-more'
  | 'drop-fails'
  | 'slow-restore';

/**
 * The server and the API image, as far as the drill asks them. Two tables more
 * than the drill requires, and rows whose numbers must not reach the log.
 */
const DOCKER = `#!/usr/bin/env bash
printf '%s\\n' "$*" | tr '\\n' ' ' >> "$STATE/calls"; echo >> "$STATE/calls"
rows() {
  printf 'rows public.tenant 7421\\nrows public.mailbox_mapping 7422\\nrows public.item 7423\\nrows public.run 7424\\nrows pgboss.job 7425\\n'
}
[ "$FAULT" != down ] || { echo "Error response from daemon: no such container" >&2; exit 1; }
case "$*" in
  *"pg_dump"*|*"DRILL_OF"*)
    sql="$(cat)"; printf '%s\\n' "$sql" > "$STATE/session"
    if [ "$FAULT" = dump-fails ]; then echo "pg_dump: error: the disk is full" >&2; else
      [ "$FAULT" = dump-empty ] || printf 'PGDMP a dump of the app\\n'
      echo dumped >&2
    fi
    if [ "$FAULT" = unused ]; then rows | sed 's/item 7423/item 0/' >&2; else rows >&2; fi ;;
  *"pg_restore --list"*)
    cat > /dev/null
    [ "$FAULT" != list-fails ] || { echo "pg_restore: error: input file does not appear to be a valid archive" >&2; exit 1; }
    if [ "$FAULT" = no-entries ]; then echo ';     TOC Entries: 0'; else printf ';\\n;     TOC Entries: 1186\\n'; fi ;;
  *"DROP DATABASE"*)
    if [ "$FAULT" = drop-fails ] && [ -e "$STATE/second" ]; then echo "ERROR:  database is being accessed by other users" >&2; exit 1; fi
    rm -f "$STATE/second" ;;
  *"CREATE DATABASE"*)
    [ "$FAULT" != create-fails ] || { echo "ERROR:  could not create it" >&2; exit 1; }
    : > "$STATE/second" ;;
  *"pg_restore -U"*)
    cat > "$STATE/restored-from"
    [ "$FAULT" != restore-fails ] || { echo 'pg_restore: error: role "app_user" does not exist' >&2; exit 1; }
    [ "$FAULT" != slow-restore ] || { : > "$STATE/restoring"; sleep 30; } ;;
  *"--input-type=module"*)
    [ "$FAULT" != chain-fails ] || { echo 'Error: Migration 0074 failed: relation exists' >&2; exit 1; }
    if [ "$FAULT" = chain-applies ]; then echo 'applied: 0074_a_receipt_kept_as_written.sql'; else echo 'applied: nothing'; fi ;;
  *"psql"*"rows "*)
    case "$FAULT" in
      row-lost) rows | sed 's/item 7423/item 7420/' ;;
      row-more) rows | sed 's/run 7424/run 7426/' ;;
      table-lost) rows | grep -v pgboss ;;
      table-more) rows; echo 'rows public.left_over 1' ;;
      *) rows ;;
    esac ;;
  *) echo "the stub docker was asked something else: $*" >&2; exit 64 ;;
esac
`;

interface Staged {
  readonly dir: string;
  readonly state: string;
  readonly env: NodeJS.ProcessEnv;
}

/** A checkout with the script, the readers it sources, and an \`.env\`. */
function staged(fault: Fault, dotenv = 'POSTGRES_USER=openmigrate\n', extra: NodeJS.ProcessEnv = {}): Staged {
  const dir = mkdtempSync(join(tmpdir(), 'restore-drill-test-'));
  tempDirs.push(dir);
  const compose = join(dir, 'deploy/compose');
  const state = join(dir, 'state');
  const bin = join(dir, 'bin');
  for (const d of [compose, state, bin, join(dir, 'tmp')]) mkdirSync(d, { recursive: true });
  for (const f of ['restore-drill.sh', 'env-read.sh', 'stack-kind.sh', 'managed.yml']) {
    copyFileSync(join(ROOT, 'deploy/compose', f), join(compose, f));
  }
  writeFileSync(join(compose, '.env'), dotenv);
  writeFileSync(join(state, 'calls'), '');
  writeFileSync(join(bin, 'docker'), DOCKER);
  chmodSync(join(bin, 'docker'), 0o755);
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${bin}:${process.env.PATH}`, STATE: state, FAULT: fault, TMPDIR: join(dir, 'tmp'), ...extra };
  if (!('COMPOSE_PROJECT_NAME' in extra)) delete env.COMPOSE_PROJECT_NAME;
  return { dir, state, env };
}

function drill(fault: Fault = '', dotenv?: string, extra?: NodeJS.ProcessEnv, args: readonly string[] = []) {
  const s = staged(fault, dotenv, extra);
  const r = spawnSync('bash', [join(s.dir, SCRIPT), ...args], { encoding: 'utf8', env: s.env, timeout: 60_000 });
  return {
    rc: r.status,
    out: `${r.stdout}${r.stderr}`,
    calls: readFileSync(join(s.state, 'calls'), 'utf8').split('\n').filter(Boolean),
    session: existsSync(join(s.state, 'session')) ? readFileSync(join(s.state, 'session'), 'utf8') : '',
    /** The second database is still there. */
    second: existsSync(join(s.state, 'second')),
    /** What is left in the directory for temporary files. */
    left: readdirSync(join(s.dir, 'tmp')),
  };
}

describe("the app's database, dumped and restored beside itself every night (0134 T5)", () => {
  it('proves the round trip, and leaves neither the second database nor the dump', () => {
    const { rc, out, second, left } = drill();
    expect(rc, out).toBe(0);
    expect(out).toMatch(/round trip proved in \d+s: 1186 entries dumped, read back and restored; 5 tables, each with as many rows as when it was dumped; both migration chains had nothing to do/);
    expect(out).toContain(`${SECOND} and the dump are removed`);
    expect(second).toBe(false);
    expect(left).toEqual([]);
  });

  it('dumps with the copy’s own command, and counts in the snapshot the dump is taken in', () => {
    // If the copy before an update changes how it dumps or reads back, this
    // drill proves another way back until it follows.
    const copy = /docker exec "\$DB_CONTAINER" sh -c '(pg_dump [^']*)' sh "\$DB_NAME"/.exec(code(read('deploy/compose/copy-before-update.sh')))?.[1];
    expect(copy, 'copy-before-update.sh no longer dumps in the shape this reads').toBeDefined();
    const { session, calls } = drill();
    const own = /^\\! (pg_dump .*) && echo dumped >&2$/m.exec(session)?.[1];
    expect(own).toBe(`${copy!.replace('"$1"', '"$DRILL_OF"')} --snapshot="$SNAPSHOT"`);
    expect(code(read('deploy/compose/copy-before-update.sh'))).toContain('docker exec -i "$DB_CONTAINER" pg_restore --list <');
    expect(calls.filter((c) => c.includes('pg_restore --list'))).toEqual(['exec -i ownpace-managed-db pg_restore --list ']);

    const order = ['BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;', 'pg_export_snapshot()', '\\! pg_dump', "SELECT 'rows '", 'COMMIT;'].map((s) => session.indexOf(s));
    expect(order.every((at) => at >= 0), session).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('only reads the database in use, and never restores by the name in the dump', () => {
    const { calls } = drill();
    // The one call that names it is the snapshot's session.
    const named = calls.filter((c) => /(^| )openmigrate( |$)/.test(c));
    expect(named).toHaveLength(1);
    expect(named[0]).toContain('DRILL_OF');
    for (const c of calls.filter((x) => /DROP DATABASE|CREATE DATABASE|pg_restore -U|--input-type/.test(x))) {
      expect(c.trimEnd().endsWith(` ${SECOND}`), c).toBe(true);
    }
    expect(code(read(SCRIPT))).not.toMatch(/--create|--clean/);
    // And it stops at the first error, with the owners and the grants.
    expect(calls.filter((c) => c.includes('pg_restore -U'))[0]).toContain('pg_restore -U "$POSTGRES_USER" -d "$1" --exit-on-error');
    expect(code(read(SCRIPT))).not.toMatch(/--no-owner|--no-acl/);
  });

  it('runs both chains from the API’s image as the API does, and shows no URL', () => {
    const { calls } = drill();
    const chains = calls.find((c) => c.includes('--input-type=module'))!;
    expect(chains).toContain('exec -w /app/apps/api ownpace-managed-api /nodejs/bin/node');
    expect(chains).toContain('[runMigrations, runManagedMigrations]');
    expect(chains).toContain('migrationConnectionString(process.env)');
    expect(calls.join('\n')).not.toMatch(/postgres(ql)?:\/\//);
  });

  it.each<[Fault, string]>([
    ['down', "'openmigrate' could not be read in ownpace-managed-db"],
    ['dump-fails', "pg_dump of 'openmigrate' failed (above), or wrote nothing."],
    ['dump-empty', "pg_dump of 'openmigrate' failed (above), or wrote nothing."],
    ['unused', 'has no row in public.item, so it is not the database the smoke has used'],
    ['list-fails', 'the dump does not read back (pg_restore --list failed). It is NOT a way back.'],
    ['no-entries', 'the dump reads back with no entries. It is NOT a way back.'],
    ['create-fails', `could not make ${SECOND} (above); nothing was restored.`],
    ['restore-fails', 'the dump would not restore (above). It is NOT a way back.'],
    ['chain-fails', 'the migration chains do not run on the restored database (above)'],
    ['chain-applies', 'the migration chains found something to do on the restored database (applied: 0074_a_receipt_kept_as_written.sql)'],
    ['row-lost', '  public.item: 3 row(s) fewer'],
    ['row-more', '  public.run: 2 row(s) more'],
    ['table-lost', '  pgboss.job: not in the restore'],
    ['table-more', '  public.left_over: only in the restore'],
  ])('fails on %s, says so, and leaves nothing behind', (fault, said) => {
    const { rc, out, second, left } = drill(fault);
    expect(rc, out).toBe(1);
    expect(out).toContain(said);
    expect(out).not.toContain('round trip proved');
    expect(second).toBe(false);
    expect(left).toEqual([]);
  });

  it('says what the server said, never the rows beside it', () => {
    expect(drill('dump-fails').out).toContain('pg_dump: error: the disk is full');
    expect(drill('restore-fails').out).toContain('role "app_user" does not exist');
    expect(drill('chain-fails').out).toContain('Migration 0074 failed');
    // How many rows the stack holds is nobody's business but its own.
    for (const fault of ['', 'dump-fails', 'unused', 'row-lost', 'row-more', 'table-lost', 'chain-applies'] as const) {
      expect(drill(fault).out, fault).not.toMatch(/74\d\d/);
    }
  });

  it('fails when the second database cannot be dropped, and says how to do it by hand', () => {
    const { rc, out, second } = drill('drop-fails');
    expect(second).toBe(true);
    expect(rc).toBe(1);
    expect(out).toContain('the round trip held, and the second database is still there.');
    expect(out).toContain(`docker exec ownpace-managed-db sh -c 'psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS ${SECOND} WITH (FORCE)"'`);
    expect(out).not.toContain('and the dump are removed');
  });

  it('drops it when the job is stopped halfway', async () => {
    const s = staged('slow-restore');
    const child = spawn('bash', [join(s.dir, SCRIPT)], { env: s.env, detached: true, stdio: 'ignore' });
    const ended = new Promise<void>((done) => child.on('close', () => done()));
    const until = Date.now() + 20_000;
    while (!existsSync(join(s.state, 'restoring')) && Date.now() < until) await new Promise((r) => setTimeout(r, 25));
    expect(existsSync(join(s.state, 'second')), 'it was not restoring yet').toBe(true);
    process.kill(-child.pid!, 'SIGTERM');
    await ended;
    expect(existsSync(join(s.state, 'second'))).toBe(false);
    expect(readdirSync(join(s.dir, 'tmp'))).toEqual([]);
  });

  it.each<[string, string, NodeJS.ProcessEnv, readonly string[], string]>([
    ['live', 'STACK_KIND=production\n', {}, [], 'refused: this drill runs on the test stack only'],
    ['a stack that may be live', 'STACK_KIND = "Productoin"\n', {}, [], 'refused: this drill runs on the test stack only'],
    ['a stack whose database has the second one’s name', `POSTGRES_DB=${SECOND}\n`, {}, [], `refused: this stack's own database is called ${SECOND}`],
    ['a name that is not plain', 'POSTGRES_DB=open"migrate\n', {}, [], 'is not a plain database name'],
    ['a shell that names another stack', '', { COMPOSE_PROJECT_NAME: 'ownpace-live' }, [], 'this checkout is the other stack'],
    ['an argument', '', {}, ['openmigrate'], 'no arguments; the test stack only'],
  ])('refuses %s before any docker call', (_what, dotenv, extra, args, said) => {
    const { rc, out, calls } = drill('', dotenv, extra, args);
    expect(rc).not.toBe(0);
    expect(out).toContain(said);
    expect(calls).toEqual([]);
  });

  it('dumps the database the .env names, where it names one', () => {
    const { rc, out, calls } = drill('', 'POSTGRES_DB=another_name\n');
    expect(rc, out).toBe(0);
    expect(calls.find((c) => c.includes('DRILL_OF'))!.trimEnd()).toMatch(/ another_name$/);
  });
});

describe('the managed gate runs it, once the smoke has used the database', () => {
  const steps = (
    parseYaml(read('.github/workflows/e2e-managed.yml')) as { jobs: Record<string, { steps: Array<{ name?: string; run?: string; if?: string }> }> }
  ).jobs['e2e-managed']!.steps;
  const at = (needle: string) => steps.findIndex((s) => (s.run ?? '').includes(needle));

  it('as a step of its own after the smoke, before the evidence is collected', () => {
    const drillAt = at('./deploy/compose/restore-drill.sh');
    expect(drillAt).toBeGreaterThan(-1);
    expect(drillAt).toBeGreaterThan(at('./deploy/compose/smoke-managed.sh'));
    expect(drillAt).toBeLessThan(at('./deploy/compose/redact-evidence.sh'));
    // Not after a smoke that failed: the run is red already, and says why.
    expect(steps[drillAt]!.if).toBeUndefined();
  });
});
