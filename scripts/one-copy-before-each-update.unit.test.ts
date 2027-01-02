// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE COPY BEFORE EACH UPDATE, AND IT GOES ONCE THE UPDATE IS PROVEN (workplan
 * 0139, *the copy before an update*; the owner's answers rec-copies (a) and
 * rec-drill (a), 2026-09-28; 0132 T6 step 4 and T7).
 *
 * During the alpha live keeps no backups (0134 D1), with one exception. The
 * owner, on 2026-09-28: *"deletes only after proven successful upgrade, so we
 * already have one backup copy of what actually works. What about the
 * drill?"*, and then chose one copy per update, deleted once the update is
 * proven, never kept past day 7, and the drill on the test stack only. The
 * privacy policy's §9 and the Alpha conditions' §6 (*"until that update is
 * shown to work, and never longer than 7 days"*) promise exactly that. Until
 * this, the dump was the owner's step and nothing deleted one (0134 T0 step 4),
 * and live's daily duties dumped the task runner's database every day.
 *
 * `deploy/compose/copy-before-update.sh` is the one script, and
 * `~/.persistent/<project>/copy-before-update/` the one directory. What must
 * never go wrong, a block each:
 *
 *   take. The app's database, the sign-in service's database and the roles,
 *   each read back, into that directory and nowhere else, readable by the owner alone, the note last. A
 *   part that fails leaves nothing of the run behind. A copy whose update is
 *   not proven is kept and no second one is taken: it is the copy of what ran
 *   before. A copy whose update is proven is refused: one copy per update. The
 *   directory is not taken from the shell, because the backstop looks there
 *   and nowhere else.
 *
 *   delete. Only once the update is proven: the last line deploys.log has
 *   since the copy was taken says a deploy took (a did-not-take after a took
 *   is no proof), the hold that covered that deploy is lifted, and a pass that
 *   started after it succeeded. Each read from a database with both migration
 *   chains applied (PGlite behind the `psql` stub), and each missing one
 *   refuses; a database it cannot read, or a role row security binds, is no
 *   proof. It sends no statement that writes.
 *
 *   delete-if-proven, the box checks' delete (workplan 0132 T9; the owner,
 *   2026-10-28). It runs every ten minutes with nobody watching, so it is
 *   never looser than delete: the same proof, then no hold on at all (the
 *   next update's included), live's checkout at the commit that took, a data
 *   type of a proving pass's migration completed since that pass began, an
 *   hour since the hold was last lifted, nothing in the directory the note
 *   does not name, and COPY_DELETE_WHEN_PROVEN not false. Each condition has
 *   a case that keeps the copy, read from the same kind of database, and each
 *   case fails when its condition is taken out. It prints one line on stdout,
 *   the one box-checks.sh reads, with no path and no id in it, and sends no
 *   statement that writes.
 *
 *   expire, the daily backstop. Nothing older than 6 days less an hour
 *   survives it, proven or not, so a copy is never kept past day 7 even when a
 *   daily run starts late. Each file goes by its own age, a dump by hand
 *   included, and the copy by its note's. The run before the one that deletes
 *   the copy keeps it and fails, saying to roll back from it or delete it.
 *   `take` applies the same rule first, refuses a kept copy on that last day,
 *   and refuses while the daily duties' timer is not active: nothing would
 *   delete what it takes. Both name the minute the copy is past its limit,
 *   never early, and docs/security-fix-fast-path.md has the ways through for a
 *   fix that cannot wait until then.
 *
 *   since, the rollback's first step. What was erased, closed, reopened,
 *   deleted or withdrawn after the copy, read from the database before it is
 *   replaced and written into the copy's directory as SQL that does it all
 *   again in the restored one: rehearsed here on two PGlite databases, the
 *   copy's and the one after it.
 *
 *   A link, a recommendation or a grant withdrawn after the copy, and a
 *   password removed, is not back after it (until 2026-12-24 the first two and
 *   the last were); what was withdrawn before the copy and given again before
 *   it stands. The file an earlier release wrote still goes through.
 *
 *   A migration that started over after the copy (workplan 0190) has lost its
 *   copies in the new account, and the copy's books say that they are there. It
 *   is named, by its id and how many its owner confirmed, and paused. The
 *   runbook has what to do with it, and its mail does not say that what was
 *   copied is still there where it is not.
 *
 *   One that was starting over when the copy was taken, and that its owner
 *   stopped after it, is stopped again. The order came back with the copy,
 *   confirmed, and once the hold was lifted the tick took more copies out of the
 *   new account, after a Stop, and nothing had named it (2027-01-02).
 *
 *   An erasure receipt completed before the copy stays as the purge wrote it
 *   (managed 0074 refuses any change of one, which stopped the whole file until
 *   2026-12-23), one completed after it is completed again, and the file
 *   applied twice leaves the same rows. Every trigger its writes can meet is
 *   named in a case, so that a new refusal in either chain fails here first.
 *
 *   The directory is a directory: a symbolic link there is refused by every
 *   script that writes or deletes in it, because `find` does not follow one.
 *
 *   dump-idp.sh on live writes into that directory and nowhere else, on a
 *   slip of live's marker too; on the OTA stack it is what it was.
 *
 *   The task runner's database, since alpha.18 (workplan 0167 T9). Until
 *   then `take --trigger` added Trigger.dev's database (`triggerdb-*.sql.gz`,
 *   by trigger-version.sh backup) when a tag moved its pin. alpha.18 removed
 *   Trigger.dev: `--trigger` is refused in its own sentence before anything is
 *   read or written, in a dry run too, and a kept copy taken before that holds
 *   such a dump keeps it as a part of the copy: take keeps it as it is,
 *   delete-if-proven and delete count it and remove it with the rest, and
 *   expire deletes it by its own age.
 *
 * `docker`, `pg_dump`, `pg_dumpall`, `pg_restore` and `psql` are stubs on the
 * PATH. The docker stub runs `docker exec <container> <command…>` itself, so
 * each script's own command line is what reaches the stubs. The way back was
 * rehearsed against a real Postgres, as the operator runbook says.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { PgliteEngine } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { startOverAsksOfAPass, type StartOverOf } from '@openmig/shared';
import { STRINGS } from '../apps/web/src/i18n/strings.ts';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE_DIR = join(REPO_ROOT, 'deploy', 'compose');
const SCRIPT = 'copy-before-update.sh';
const LIVE = 'ownpace-live';
const OTA = 'ownpace-managed';
const RUNNING = 'v0.2.0-alpha.1';
const TAG = 'v0.2.0-alpha.2';
const MASTERKEY = 'MasterkeyNeedsToHave32Characters';
const DAY = 86_400_000;
const HOUR = 3_600_000;

const CASE_MS = 60_000;
const PGLITE_CASE_MS = 180_000;

const LIVE_ENV = [
  `COMPOSE_PROJECT_NAME=${LIVE}`,
  'STACK_KIND=production',
  'POSTGRES_USER=openmigrate',
  'POSTGRES_DB=openmigrate',
  `ZITADEL_MASTERKEY=${MASTERKEY}`,
  '',
].join('\n');
/** The OTA stack's `.env`: no marker, no project (managed.yml's own name). */
const OTA_ENV = ['POSTGRES_USER=openmigrate', `ZITADEL_MASTERKEY=${MASTERKEY}`, ''].join('\n');
/** Live's `.env` with its marker slipped: spaces around `=`, which the reader cannot read (stack_may_be_live). */
const SLIP_ENV = LIVE_ENV.replace('STACK_KIND=production', 'STACK_KIND = production');

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(d);
  return d;
}
// Many large temp folders can outlast vitest's 10 s hook timeout on a loaded run.
afterAll(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true });
}, 120_000);

// PGlite for the `psql` stub, a separate node process. Resolved from the
// ledger package, where the dependency is declared.
// PostgreSQL 18, as live and the OTA stack run it: these rehearse SQL that runs there, so they
// stay on the old engine while the appliance's PGlite moves to 19 (workplan 0181 D5 (c);
// held by scripts/the-old-engine-only-carries-over.unit.test.ts).
const requireFromLedger = createRequire(join(REPO_ROOT, 'packages', 'ledger', 'package.json'));
const PGLITE_CJS = requireFromLedger.resolve('pglite-postgres18');
const PGCRYPTO_CJS = requireFromLedger.resolve('pglite-postgres18/contrib/pgcrypto');
interface PgliteLike {
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
}
type PgliteCtor = new (dir: string, opts: unknown) => PgliteLike;
const { PGlite } = requireFromLedger('pglite-postgres18') as { PGlite: PgliteCtor };
const { pgcrypto } = requireFromLedger('pglite-postgres18/contrib/pgcrypto') as { pgcrypto: unknown };
/** The same engine for the ledger's own driver, which migrates the rehearsal's database. */
const POSTGRESQL_18 = { PGlite, pgcrypto } as unknown as PgliteEngine;

// ---------------------------------------------------------------------------
// The stubs
// ---------------------------------------------------------------------------

/**
 * docker: `inspect` of the provider's image and of the task runner's database
 * container, and `exec [-i] <container> <command…>`, which it runs itself with
 * the Postgres container's two variables, so the scripts' own command lines
 * reach the stubs below. Any other container, or any other call, fails.
 */
const DOCKER_STUB = `#!/usr/bin/env bash
printf 'docker %s\\n' "$*" >>"$STUB_LOG"
if [ -n "\${STUB_DOCKER_FAIL:-}" ]; then echo 'Cannot connect to the Docker daemon' >&2; exit 1; fi
case "$1" in
  inspect)
    last="\${*: -1}"
    case "$last" in
      *-idp) printf '%s\\n' 'ghcr.io/zitadel/zitadel:v4.19.1' ;;
      *-trigger-db) printf '[]\\n' ;;
      *) exit 1 ;;
    esac
    ;;
  exec)
    shift
    [ "$1" = -i ] && shift
    container="$1"
    shift
    case "$container" in
      ${LIVE}-db | ${LIVE}-trigger-db | ${OTA}-db | ${OTA}-trigger-db) ;;
      *) echo "docker stub: no such container: $container" >&2; exit 1 ;;
    esac
    export POSTGRES_USER=openmigrate POSTGRES_DB=openmigrate
    exec "$@"
    ;;
  *) echo "docker stub: unexpected call: $*" >&2; exit 98 ;;
esac
`;

/** pg_dump: a custom-format dump of the database it names, or plain SQL; STUB_FAIL lists databases whose dump fails. */
const PG_DUMP_STUB = `#!/usr/bin/env bash
printf 'pg_dump %s\\n' "$*" >>"$STUB_LOG"
db='' fmt=''
while [ "$#" -gt 0 ]; do
  case "$1" in
    -d) db="$2"; shift 2 ;;
    --format=*) fmt="\${1#--format=}"; shift ;;
    *) shift ;;
  esac
done
case ",\${STUB_FAIL:-}," in *",$db,"*) echo "pg_dump: error: connection to database \\"$db\\" failed" >&2; exit 1 ;; esac
if [ "$fmt" = plain ]; then
  printf -- '--\\n-- PostgreSQL database dump\\n--\\n'
  for _ in $(seq 1 600); do echo '-- a line of the task runner database'; done
else
  printf 'PGDMP a dump of %s\\n' "$db"
fi
`;

const PG_DUMPALL_STUB = `#!/usr/bin/env bash
printf 'pg_dumpall %s\\n' "$*" >>"$STUB_LOG"
case ",\${STUB_FAIL:-}," in *",roles,"*) exit 1 ;; esac
printf 'CREATE ROLE zitadel;\\nALTER ROLE zitadel WITH LOGIN;\\n'
`;

/** pg_restore --list: reads the dump on stdin; STUB_FAIL=list-<db> refuses that one. */
const PG_RESTORE_STUB = `#!/usr/bin/env bash
printf 'pg_restore %s\\n' "$*" >>"$STUB_LOG"
[ "$1" = --list ] || { echo "pg_restore stub: only --list" >&2; exit 97; }
input="$(cat)"
case "$input" in PGDMP*) ;; *) echo 'pg_restore: error: input file does not appear to be a valid archive' >&2; exit 1 ;; esac
db="\${input#PGDMP a dump of }"
case ",\${STUB_FAIL:-}," in *",list-$db,"*) echo 'pg_restore: error: input file is too short' >&2; exit 1 ;; esac
printf ';\\n; Archive created at 2026-09-28 10:15:00 UTC\\n;     TOC Entries: 42\\n;\\n'
`;

/** psql: a fixture answer, a failure, or PGlite when STUB_PGLITE names a data directory. */
const PSQL_STUB = (node: string) => `#!${node}
const fs = require('fs');
const args = process.argv.slice(2);
const ci = args.indexOf('-c');
const sql = ci >= 0 ? args[ci + 1] : fs.readFileSync(0, 'utf8');
fs.appendFileSync(process.env.STUB_LOG, 'psql ' + args.join(' ') + '\\n');
fs.appendFileSync(process.env.STUB_SQL_LOG, sql + '\\n-- (end of one psql call)\\n');
if (process.env.STUB_PSQL_FAIL) {
  process.stderr.write('psql: error: connection to server on socket failed\\n');
  process.exit(2);
}
if (!process.env.STUB_PGLITE) {
  // STUB_PSQL_ANSWER2, when set, answers the second call on: delete-if-proven asks twice.
  const nth = fs.readFileSync(process.env.STUB_LOG, 'utf8').split('\\n').filter((l) => l.startsWith('psql ')).length;
  const second = nth >= 2 && process.env.STUB_PSQL_ANSWER2 !== undefined;
  process.stdout.write((second ? process.env.STUB_PSQL_ANSWER2 : process.env.STUB_PSQL_ANSWER) || '');
  process.exit(0);
}
(async () => {
  const { PGlite } = require(${JSON.stringify(PGLITE_CJS)});
  const { pgcrypto } = require(${JSON.stringify(PGCRYPTO_CJS)});
  const db = new PGlite(process.env.STUB_PGLITE, { extensions: { pgcrypto } });
  let code = 0;
  try {
    const r = await db.query(sql, [], { rowMode: 'array' });
    for (const row of r.rows) {
      process.stdout.write(row.map((v) => (v == null ? '' : String(v))).join('|') + '\\n');
    }
  } catch (e) {
    process.stderr.write('ERROR:  ' + (e && e.message ? e.message : String(e)) + '\\n');
    code = 3;
  } finally {
    await db.close();
  }
  process.exit(code);
})();
`;

/**
 * systemctl: `--user is-active --quiet <unit>` answers from STUB_TIMER (active
 * unless it says otherwise); any other call fails.
 */
const SYSTEMCTL_STUB = `#!/usr/bin/env bash
printf 'systemctl %s\\n' "$*" >>"$STUB_LOG"
case " $* " in
  *" is-active "*)
    [ "\${STUB_TIMER:-active}" = active ] && exit 0
    exit 3
    ;;
esac
echo "systemctl stub: unexpected call: $*" >&2
exit 98
`;

// ---------------------------------------------------------------------------
// A checkout of live, and its home
// ---------------------------------------------------------------------------

interface Stage {
  root: string;
  work: string;
  compose: string;
  home: string;
  /** The one directory: ~/.persistent/<project>/copy-before-update. */
  dir: string;
  deployLog: string;
  log: string;
  sqlLog: string;
  env: NodeJS.ProcessEnv;
}

const gitEnv = (home: string): NodeJS.ProcessEnv => ({
  PATH: `${dirname(process.execPath)}:${process.env.PATH ?? ''}`,
  HOME: home,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Fixture',
  GIT_AUTHOR_EMAIL: 'fixture@example.test',
  GIT_COMMITTER_NAME: 'Fixture',
  GIT_COMMITTER_EMAIL: 'fixture@example.test',
  LANG: 'C',
});

function git(home: string, cwd: string, ...args: string[]): void {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: gitEnv(home) });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
}

function writeExec(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  chmodSync(path, 0o755);
}

function stage(dotEnv: string = LIVE_ENV): Stage {
  const root = tempDir('copy-before-update-');
  const work = join(root, 'ownpace-live');
  const compose = join(work, 'deploy', 'compose');
  const home = join(root, 'home');
  mkdirSync(compose, { recursive: true });
  mkdirSync(home);
  for (const f of [SCRIPT, 'env-read.sh', 'stack-kind.sh', 'dump-idp.sh', 'managed.yml', 'job-runner.sh']) {
    // A script that is not there yet is simply not there: the cases fail on it.
    if (!existsSync(join(COMPOSE_DIR, f))) continue;
    copyFileSync(join(COMPOSE_DIR, f), join(compose, f));
    chmodSync(join(compose, f), 0o755);
  }
  writeFileSync(join(work, '.gitignore'), '.env\n');
  git(home, root, 'init', '-q', '-b', 'main', work);
  git(home, work, 'add', '-A');
  git(home, work, 'commit', '-q', '-m', 'the running release');
  git(home, work, 'tag', '-a', RUNNING, '-m', `Ownpace ${RUNNING}`);
  writeFileSync(join(compose, '.env'), dotEnv);

  const bin = join(root, 'bin');
  writeExec(join(bin, 'docker'), DOCKER_STUB);
  writeExec(join(bin, 'pg_dump'), PG_DUMP_STUB);
  writeExec(join(bin, 'pg_dumpall'), PG_DUMPALL_STUB);
  writeExec(join(bin, 'pg_restore'), PG_RESTORE_STUB);
  writeExec(join(bin, 'psql'), PSQL_STUB(process.execPath));
  writeExec(join(bin, 'systemctl'), SYSTEMCTL_STUB);
  const log = join(root, 'calls.log');
  const sqlLog = join(root, 'sql.log');
  writeFileSync(log, '');
  writeFileSync(sqlLog, '');
  const project = /COMPOSE_PROJECT_NAME=(\S+)/.exec(dotEnv)?.[1] ?? OTA;
  const persist = join(home, '.persistent', project);
  return {
    root,
    work,
    compose,
    home,
    dir: join(persist, 'copy-before-update'),
    deployLog: join(persist, 'deploys.log'),
    log,
    sqlLog,
    env: {
      ...gitEnv(home),
      PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH ?? ''}`,
      STUB_LOG: log,
      STUB_SQL_LOG: sqlLog,
    },
  };
}

function runIn(s: Stage, script: string, args: string[], extra: NodeJS.ProcessEnv = {}) {
  const r = spawnSync(join(s.compose, script), args, {
    encoding: 'utf8',
    env: { ...s.env, ...extra },
    cwd: s.work,
    timeout: 60_000,
  });
  return { status: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}
const run = (s: Stage, args: string[], extra: NodeJS.ProcessEnv = {}) => runIn(s, SCRIPT, args, extra);

const calls = (s: Stage): string[] => readFileSync(s.log, 'utf8').split('\n').filter(Boolean);
const dumps = (s: Stage): string[] => calls(s).filter((c) => /^(pg_dump|pg_dumpall) /.test(c));
const sqlSent = (s: Stage): string => readFileSync(s.sqlLog, 'utf8');
const filesIn = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).sort() : []);
const mode = (path: string): string => (statSync(path).mode & 0o777).toString(8);
const NOTE = 'copy-before-update.txt';
const note = (s: Stage): string => readFileSync(join(s.dir, NOTE), 'utf8');

/** An ISO time `ago` milliseconds before now, to the second, as deploys.log writes it. */
const iso = (ago: number): string => new Date(Date.now() - ago).toISOString().replace(/\.\d{3}Z$/, 'Z');

/** A commit no checkout here is at. */
const ELSEWHERE = 'c0ffee0000000000000000000000000000000000';

/** A line of deploys.log, as deploy-live.sh appends it. Returns the line's time. */
function logDeploy(s: Stage, ago: number, outcome: 'took' | 'did-not-take', tag = TAG, commit = ELSEWHERE): string {
  mkdirSync(dirname(s.deployLog), { recursive: true });
  const at = iso(ago);
  const line = [at, tag, commit, outcome, 'one-way'].join('\t');
  writeFileSync(s.deployLog, `${existsSync(s.deployLog) ? readFileSync(s.deployLog, 'utf8') : ''}${line}\n`);
  return at;
}

/** The commit the checkout's HEAD is at: the one a deploy that took logs. */
function headOf(s: Stage): string {
  const r = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: s.work, encoding: 'utf8', env: gitEnv(s.home) });
  if (r.status !== 0) throw new Error(`git rev-parse HEAD: ${r.stderr}`);
  return r.stdout.trim();
}

/**
 * A copy as `take` leaves it, planted: the note's header in the script's
 * format (`taken=`, `taken_epoch=`, `before=` above the first blank line), its
 * Files list as take writes it (without it, `listed: false`), and the dumps,
 * every file's time the copy's.
 */
function plantCopy(s: Stage, ago: number, opts: { withNote?: boolean; listed?: boolean } = {}): string[] {
  mkdirSync(s.dir, { recursive: true, mode: 0o700 });
  const stamp = iso(ago).replace(/[-:]/g, '');
  const names = [`openmigrate-${LIVE}-${stamp}.dump`, `zitadel-${LIVE}-${stamp}.dump`, `roles-${LIVE}-${stamp}.sql`];
  for (const n of names) writeFileSync(join(s.dir, n), 'PGDMP a planted part\n', { mode: 0o600 });
  if (opts.withNote !== false) {
    const epoch = Math.floor((Date.now() - ago) / 1000);
    const files = opts.listed === false ? '' : `\n  Files:\n${names.map((n) => `    ${n}   21 bytes\n`).join('')}`;
    writeFileSync(
      join(s.dir, NOTE),
      `taken=${iso(ago)}\ntaken_epoch=${epoch}\nbefore=${TAG}\nfrom=${RUNNING}\n\nA planted copy.\n${files}`,
      { mode: 0o600 },
    );
    names.push(NOTE);
  }
  const when = (Date.now() - ago) / 1000;
  for (const n of names) utimesSync(join(s.dir, n), when, when);
  return names.sort();
}

// ===========================================================================
// take
// ===========================================================================

describe('take: one copy, right before an update, in one directory', () => {
  it(
    "the app's database, the sign-in service's database and the roles, each read back, into ~/.persistent/<project>/copy-before-update, the note last",
    () => {
      const s = stage();
      const r = run(s, ['take', TAG]);
      expect(r.status, r.out).toBe(0);
      const files = filesIn(s.dir);
      expect(files.filter((f) => /^openmigrate-ownpace-live-\d{8}T\d{6}Z\.dump$/.test(f)), files.join('\n')).toHaveLength(1);
      expect(files.filter((f) => /^zitadel-ownpace-live-\d{8}T\d{6}Z\.dump$/.test(f))).toHaveLength(1);
      expect(files.filter((f) => /^roles-ownpace-live-\d{8}T\d{6}Z\.sql$/.test(f))).toHaveLength(1);
      expect(files).toContain(NOTE);
      expect(files.filter((f) => f.startsWith('triggerdb-')), 'the task runner was dumped without --trigger').toEqual([]);
      expect(files.filter((f) => f.endsWith('.partial'))).toEqual([]);
      // Each read back by the server's own pg_restore.
      expect(calls(s).filter((c) => c === 'pg_restore --list')).toHaveLength(2);
      expect(dumps(s)).toEqual([
        'pg_dump -U openmigrate -d openmigrate --format=custom',
        'pg_dump -U openmigrate -d zitadel --format=custom',
        'pg_dumpall -U openmigrate --roles-only',
      ]);
      // The note: when, before which tag, from which release, and each file.
      const n = note(s);
      expect(n).toMatch(/^taken=\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/m);
      expect(n).toMatch(/^taken_epoch=\d+$/m);
      expect(n).toMatch(new RegExp(`^before=${TAG.replace(/\./g, '\\.')}$`, 'm'));
      expect(n).toMatch(new RegExp(`^from=${RUNNING.replace(/\./g, '\\.')}\\b`, 'm'));
      // Exactly the files that are there: it listed the file it was itself being
      // written into, and the check of a deploy read that as a part gone missing
      // (found at live's deploy of alpha.44, 2026-12-24).
      const listed = [...n.matchAll(/^ {4}([A-Za-z0-9._-]+) {3}\d+ bytes/gm)].map((m) => m[1]);
      expect(listed.sort()).toEqual(files.filter((x) => x !== NOTE).sort());
      expect(n).toMatch(/copy-before-update\.sh delete/);
      expect(n).toMatch(/day 6/);
      expect(n).not.toContain(MASTERKEY);
    },
    CASE_MS,
  );

  it('the directory and every file in it are the owner\'s alone, and nothing is written anywhere else', () => {
    const s = stage();
    const r = run(s, ['take', TAG]);
    expect(r.status, r.out).toBe(0);
    expect(mode(s.dir)).toBe('700');
    for (const f of filesIn(s.dir)) expect(mode(join(s.dir, f)), f).toBe('600');
    // Nothing beside the one directory: no ~/ownpace-dumps, no trigger-backups.
    expect(filesIn(s.home).filter((f) => f !== '.persistent')).toEqual([]);
    expect(filesIn(join(s.home, '.persistent', LIVE))).toEqual(['copy-before-update']);
    expect(r.out).not.toContain(MASTERKEY);
  });

  it('takes no task runner\'s database: Trigger.dev and its database were removed in alpha.18 (0167 T9)', () => {
    const s = stage();
    const r = run(s, ['take', TAG]);
    expect(r.status, r.out).toBe(0);
    expect(filesIn(s.dir).filter((f) => f.startsWith('triggerdb-'))).toEqual([]);
    expect(dumps(s).filter((d) => /triggerdb|-U trigger\b/.test(d))).toEqual([]);
    expect(calls(s).join('\n')).not.toMatch(/trigger-db/);
    expect(r.out).not.toMatch(/task runner/);
  });

  it.each([
    ["the app's database does not dump", { STUB_FAIL: 'openmigrate' }, [], 'pg_dump -U openmigrate -d openmigrate --format=custom'],
    ["the app's dump does not read back", { STUB_FAIL: 'list-openmigrate' }, [], 'pg_restore --list'],
    ["the sign-in service's database does not dump", { STUB_FAIL: 'zitadel' }, [], 'pg_dump -U openmigrate -d zitadel --format=custom'],
    ['the roles do not dump', { STUB_FAIL: 'roles' }, [], 'pg_dumpall -U openmigrate --roles-only'],
  ] as const)('%s: it fails, and leaves nothing of its run behind, no note above all', (_label, stub, flags, tried) => {
    const s = stage();
    const r = run(s, ['take', ...flags, TAG], stub);
    expect(r.status, r.out).toBe(1);
    expect(calls(s), 'the part that fails was never tried').toContain(tried);
    expect(r.out).toMatch(/\[copy-before-update\].*(nothing|no copy)/);
    expect(filesIn(s.dir), 'a part of a copy that did not complete was left').toEqual([]);
  });

  it('a copy whose update is not proven is kept, and no second copy is taken: it is the copy of what ran before', () => {
    const s = stage();
    const planted = plantCopy(s, 2 * HOUR);
    // A deploy that did not take since: its bring-up may have migrated the database.
    logDeploy(s, 1 * HOUR, 'did-not-take');
    const r = run(s, ['take', TAG]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(/kept/i);
    expect(dumps(s), 'a second copy was taken over the first').toEqual([]);
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it.each([
    ['the hold that covered the deploy is still on', 'yes|1|0\n', {}],
    ['no pass has completed since', 'yes|0|0\n', {}],
    ['the database cannot be read', '', { STUB_PSQL_FAIL: '1' }],
  ] as const)('a deploy took since, and %s: not proven, so kept', (_label, answer, extra) => {
    const s = stage();
    const planted = plantCopy(s, 3 * HOUR);
    logDeploy(s, 2 * HOUR, 'took');
    const r = run(s, ['take', TAG], { STUB_PSQL_ANSWER: answer, ...extra });
    expect(r.status, r.out).toBe(0);
    expect(dumps(s)).toEqual([]);
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it("a kept copy that holds the task runner's database, taken before alpha.18, is kept as it is: nothing added, nothing taken away", () => {
    const s = stage();
    const planted = plantCopy(s, 2 * HOUR);
    const trig = 'triggerdb-20261120T101500Z-before-v0.2.0-alpha.1.sql.gz';
    writeFileSync(join(s.dir, trig), 'a dump of the task runner\'s database\n', { mode: 0o600 });
    writeFileSync(
      join(s.dir, NOTE),
      `${note(s)}\nADDED 2026-11-20T10:15:00Z, before ${RUNNING}, which moves the Trigger.dev pin: the task runner's\ndatabase, ${trig}.\n`,
    );
    const before = Object.fromEntries([...planted, trig].map((f) => [f, readFileSync(join(s.dir, f), 'utf8')]));
    const r = run(s, ['take', TAG]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(/is kept, and no second copy is taken/);
    expect(filesIn(s.dir)).toEqual([...planted, trig].sort());
    for (const [f, text] of Object.entries(before)) expect(readFileSync(join(s.dir, f), 'utf8'), f).toBe(text);
    expect(dumps(s)).toEqual([]);
  });

  it('a copy whose update is proven is refused: one copy per update, delete it first', () => {
    const s = stage();
    const planted = plantCopy(s, 3 * HOUR);
    logDeploy(s, 2 * HOUR, 'took');
    const r = run(s, ['take', TAG], { STUB_PSQL_ANSWER: 'yes|0|1\n' });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain('copy-before-update.sh delete');
    expect(dumps(s)).toEqual([]);
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it('a dump by hand, and a fresh take that fails: the dump by hand is still there', () => {
    const s = stage();
    mkdirSync(s.dir, { recursive: true, mode: 0o700 });
    const hand = 'zitadel-ownpace-live-20260928T080000Z.dump';
    writeFileSync(join(s.dir, hand), 'PGDMP by hand\n', { mode: 0o600 });
    const r = run(s, ['take', TAG], { STUB_FAIL: 'zitadel' });
    expect(r.status, r.out).toBe(1);
    expect(filesIn(s.dir)).toEqual([hand]);
  });

  it("a kept copy the next daily run deletes is refused: the update after it would have no copy from then on", () => {
    for (const age of [5 * DAY + HOUR, 6 * DAY - 2 * HOUR]) {
      const s = stage();
      const planted = plantCopy(s, age);
      for (const args of [['take', TAG], ['take', '--dry-run', TAG]]) {
        const r = run(s, args);
        expect(r.status, `${args.join(' ')} with a copy ${age / DAY} days old:\n${r.out}`).toBe(1);
        expect(r.out).toMatch(/next daily run deletes it/);
        expect(r.out).toMatch(/roll back/);
        expect(r.out).toContain('copy-before-update.sh delete');
        // Until when, and where a fix that cannot wait until then goes.
        expect(r.out).toMatch(/run this again from \d{4}-\d\d-\d\d \d\d:\d\d UTC/);
        expectPastItsLimit(r.out, takenOf(s));
        expect(r.out).toContain('docs/security-fix-fast-path.md');
      }
      expect(dumps(s)).toEqual([]);
      expect(filesIn(s.dir)).toEqual(planted);
    }
  });

  it("on the copy's last day, the rollback's deploy of the release it holds (its note's from=) keeps it and goes ahead", () => {
    // The runbook's rollback deploys that release by day 6; refusing it there
    // would leave the restored databases under the new release's code.
    const s = stage();
    const planted = plantCopy(s, 5 * DAY + HOUR);
    const r = run(s, ['take', RUNNING]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(/kept/);
    expect(dumps(s)).toEqual([]);
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it('a kept copy past the backstop\'s limit goes first, as the backstop would delete it, and a new one is taken', () => {
    const s = stage();
    const planted = plantCopy(s, 6 * DAY);
    const dry = run(s, ['take', '--dry-run', TAG]);
    expect(dry.status, dry.out).toBe(0);
    expect(dry.out).toMatch(/would delete/);
    expect(filesIn(s.dir), 'the dry run deleted something').toEqual(planted);
    const r = run(s, ['take', TAG]);
    expect(r.status, r.out).toBe(0);
    expect(filesIn(s.dir).filter((f) => planted.includes(f)), 'the old copy survived').toEqual([NOTE]);
    expect(note(s)).not.toContain('A planted copy.');
    expect(dumps(s).length).toBeGreaterThan(0);
  });

  it("refuses, taking nothing, while the daily duties' timer is not active: nothing would delete the copy", () => {
    const s = stage();
    for (const args of [['take', TAG], ['take', '--dry-run', TAG]]) {
      const r = run(s, args, { STUB_TIMER: 'inactive' });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain('ownpace-box-duties.timer');
    }
    expect(dumps(s)).toEqual([]);
    expect(existsSync(s.dir)).toBe(false);
    // The user manager's own answer, for the unit the bring-up installs.
    const ok = stage();
    expect(run(ok, ['take', TAG]).status).toBe(0);
    expect(calls(ok)).toContain('systemctl --user is-active --quiet ownpace-box-duties.timer');
  });

  it('files there without a note, a dump by hand, become part of the copy the note names', () => {
    const s = stage();
    mkdirSync(s.dir, { recursive: true, mode: 0o700 });
    writeFileSync(join(s.dir, 'zitadel-ownpace-live-20260927T080000Z.dump'), 'PGDMP by hand\n', { mode: 0o600 });
    const r = run(s, ['take', TAG]);
    expect(r.status, r.out).toBe(0);
    expect(note(s)).toContain('zitadel-ownpace-live-20260927T080000Z.dump');
    expect(dumps(s).length).toBeGreaterThan(0);
  });

  it('--dry-run says what it would do, and writes nothing, not even the directory', () => {
    const s = stage();
    const r = run(s, ['take', '--dry-run', TAG]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(/would take/i);
    expect(r.out).not.toMatch(/task runner/);
    expect(existsSync(s.dir)).toBe(false);
    expect(dumps(s)).toEqual([]);

    const proven = stage();
    plantCopy(proven, 3 * HOUR);
    logDeploy(proven, 2 * HOUR, 'took');
    const refused = run(proven, ['take', '--dry-run', TAG], { STUB_PSQL_ANSWER: 'yes|0|1\n' });
    expect(refused.status, refused.out).toBe(1);
    expect(refused.out).toContain('copy-before-update.sh delete');
  });

  it("refuses the OTA stack's .env, and a shell that names the other stack, before any docker call", () => {
    const ota = stage(OTA_ENV);
    const r = run(ota, ['take', TAG]);
    expect(r.status, r.out).not.toBe(0);
    expect(r.out).toContain('STACK_KIND');
    expect(calls(ota)).toEqual([]);
    expect(existsSync(join(ota.home, '.persistent'))).toBe(false);

    const s = stage();
    const other = run(s, ['take', TAG], { COMPOSE_PROJECT_NAME: OTA });
    expect(other.status, other.out).not.toBe(0);
    expect(calls(s)).toEqual([]);
  });

  it('refuses a call it does not know, and a take without a tag', () => {
    const s = stage();
    for (const args of [[], ['take'], ['prune'], ['take', '--force', TAG]]) {
      const r = run(s, args);
      expect(r.status, `${args.join(' ')}:\n${r.out}`).toBe(2);
    }
    expect(calls(s)).toEqual([]);
  });

  it('the directory is not taken from the shell: the backstop looks there and nowhere else', () => {
    const s = stage();
    const elsewhere = join(s.root, 'elsewhere');
    const r = run(s, ['take', TAG], {
      MANAGED_ENV_PERSIST_DIR: elsewhere,
      MANAGED_BACKUP_DIR: join(elsewhere, 'trigger-backups'),
      TRIGGER_DB_CONTAINER: 'another-stacks-database',
    });
    expect(r.status, r.out).toBe(0);
    expect(existsSync(elsewhere)).toBe(false);
    expect(filesIn(s.dir)).toContain(NOTE);
    expect(calls(s).join('\n')).not.toContain('another-stacks-database');
  });
});

// ===========================================================================
// delete
// ===========================================================================

describe('delete: only once the update is proven', () => {
  it('no deploy took since the copy was taken: refused, and the database is not even asked', () => {
    const s = stage();
    const planted = plantCopy(s, 3 * HOUR);
    logDeploy(s, 5 * HOUR, 'took', RUNNING); // before the copy: another update's
    logDeploy(s, 2 * HOUR, 'did-not-take');
    const r = run(s, ['delete'], { STUB_PSQL_ANSWER: 'yes|0|1\n' });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toMatch(/deploys\.log/);
    expect(filesIn(s.dir)).toEqual(planted);
    expect(calls(s).filter((c) => c.startsWith('psql '))).toEqual([]);
  });

  it('a deploy took, and a later one did not: not proven, refused, and the copy intact, whatever the hold and the passes say', () => {
    // The hold lifted after a did-not-take (the exposure check, say), and
    // passes then succeed on the checkout that did not take: the took line
    // before it proves nothing about what runs now.
    for (const args of [['delete'], ['take', TAG]]) {
      const s = stage();
      const planted = plantCopy(s, 3 * HOUR);
      logDeploy(s, 2 * HOUR, 'took');
      logDeploy(s, 1 * HOUR, 'did-not-take', 'v0.2.0-alpha.3');
      const r = run(s, args, { STUB_PSQL_ANSWER: 'yes|0|1\n' });
      expect(r.status, `${args[0]}:\n${r.out}`).toBe(args[0] === 'delete' ? 1 : 0);
      expect(r.out).toMatch(/did not take/);
      expect(filesIn(s.dir)).toEqual(planted);
      expect(dumps(s)).toEqual([]);
    }
  });

  it("two deploys took since the copy: the proof is the later one's, its hold and the passes after it", () => {
    const s = stage();
    const planted = plantCopy(s, 3 * HOUR);
    const first = logDeploy(s, 2 * HOUR, 'took');
    const later = logDeploy(s, 1 * HOUR, 'took', 'v0.2.0-alpha.3');
    // The later update's hold is still on.
    const r = run(s, ['delete'], { STUB_PSQL_ANSWER: 'yes|1|0\n' });
    expect(r.status, r.out).toBe(1);
    expect(filesIn(s.dir)).toEqual(planted);
    expect(sqlSent(s)).toContain(later);
    expect(sqlSent(s)).not.toContain(first);
    expect(r.out).toContain('v0.2.0-alpha.3');
  });

  it.each([
    ['a database that cannot be read', { STUB_PSQL_FAIL: '1' }, /could not be read/],
    ['a role row security binds', { STUB_PSQL_ANSWER: 'no|0|1\n' }, /superuser/],
    ['an answer that is not counts', { STUB_PSQL_ANSWER: 'ERROR: relation "run" does not exist\n' }, /not.*count/],
  ] as const)('%s is no proof: refused', (_label, extra, why) => {
    const s = stage();
    const planted = plantCopy(s, 3 * HOUR);
    logDeploy(s, 2 * HOUR, 'took');
    const r = run(s, ['delete'], extra);
    expect(r.status, r.out).toBe(1);
    expect(r.out).toMatch(why);
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it('no copy: nothing to delete, and it says so', () => {
    const s = stage();
    const r = run(s, ['delete']);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(/no copy/i);
  });

  it('files without a note are no copy of an update, and are not deleted as one: refused, naming them', () => {
    const s = stage();
    const planted = plantCopy(s, 3 * HOUR, { withNote: false });
    logDeploy(s, 2 * HOUR, 'took');
    const r = run(s, ['delete'], { STUB_PSQL_ANSWER: 'yes|0|1\n' });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain(planted[0]!);
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it("refuses the OTA stack's .env before any docker call", () => {
    const s = stage(OTA_ENV);
    const r = run(s, ['delete']);
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain('STACK_KIND');
    expect(calls(s)).toEqual([]);
  });
});

describe('delete, the proof read from a database with both chains applied', () => {
  let dataDir = '';
  const TENANT = 'd0000000-0000-4000-8000-000000000002';
  const withDb = async (fn: (db: PgliteLike) => Promise<void>) => {
    const db = new PGlite(dataDir, { extensions: { pgcrypto } });
    try {
      await fn(db);
    } finally {
      await db.close();
    }
  };
  const setState = (sql: string) =>
    withDb(async (db) => {
      await db.exec(`DELETE FROM run; DELETE FROM platform_pause; ${sql}`);
    });
  // The copy three hours ago, the deploy that took two hours ago, under a
  // hold that began before the copy.
  const HOLD_ON = `INSERT INTO platform_pause (started_at, message, started_by)
    VALUES (now() - interval '3 hours 10 minutes', 'We werken het platform bij.', 'owner-subject');`;
  const HOLD_LIFTED = `INSERT INTO platform_pause (started_at, ended_at, message, started_by, ended_by)
    VALUES (now() - interval '3 hours 10 minutes', now() - interval '90 minutes', 'We werkten het platform bij.',
            'owner-subject', 'owner-subject');`;
  const pass = (kind: string, status: string, startedAgo: string) =>
    `INSERT INTO run (tenant_id, kind, status, started_at, finished_at)
       VALUES ('${TENANT}', '${kind}', '${status}', now() - interval '${startedAgo}', now() - interval '1 minute');`;

  beforeAll(async () => {
    dataDir = join(tempDir('copy-before-update-db-'), 'pg');
    const driver = pgliteDriver({ dataDir, engine: POSTGRESQL_18 });
    await runMigrations({ driver, logger: () => {} });
    await runManagedMigrations({ driver, logger: () => {} });
    await driver.end();
    await withDb(async (db) => {
      await db.exec(`INSERT INTO tenant (id, name) VALUES ('${TENANT}', 'A tester');`);
    });
  }, PGLITE_CASE_MS);

  const attempt = async (state: string) => {
    await setState(state);
    const s = stage();
    const planted = plantCopy(s, 3 * HOUR);
    logDeploy(s, 2 * HOUR, 'took');
    const r = run(s, ['delete'], { STUB_PGLITE: dataDir });
    return { s, r, planted };
  };

  it.each([
    ['the hold that covered the deploy is still on', `${HOLD_ON}${pass('incremental', 'succeeded', '30 minutes')}`, /hold/],
    ['the hold is lifted, and no pass since', HOLD_LIFTED, /pass/],
    ['the hold is lifted, and the pass that succeeded began before the deploy took', `${HOLD_LIFTED}${pass('incremental', 'succeeded', '150 minutes')}`, /pass/],
    ['the hold is lifted, and the pass since failed', `${HOLD_LIFTED}${pass('incremental', 'failed', '30 minutes')}`, /pass/],
    ['the hold is lifted, and only a discovery succeeded since', `${HOLD_LIFTED}${pass('discovery', 'succeeded', '30 minutes')}`, /pass/],
  ])(
    'not proven, refused: %s',
    async (_label, state, why) => {
      const { s, r, planted } = await attempt(state);
      expect(r.status, r.out).toBe(1);
      expect(r.out).toMatch(why);
      expect(filesIn(s.dir)).toEqual(planted);
      expect(sqlSent(s)).not.toMatch(/\b(UPDATE|INSERT|DELETE|DROP|TRUNCATE)\b/i);
    },
    PGLITE_CASE_MS,
  );

  it.each([
    ['the hold lifted, and a pass that began after the deploy succeeded', `${HOLD_LIFTED}${pass('incremental', 'succeeded', '30 minutes')}`],
    [
      'the same, with the next update\'s hold already on',
      `${HOLD_LIFTED}${pass('initial_copy', 'succeeded', '60 minutes')}
       INSERT INTO platform_pause (started_at, message, started_by)
         VALUES (now() - interval '10 minutes', 'We werken het platform weer bij.', 'owner-subject');`,
    ],
  ])(
    'proven, deleted: %s',
    async (_label, state) => {
      const { s, r } = await attempt(state);
      expect(r.status, r.out).toBe(0);
      expect(filesIn(s.dir), 'a file of the copy survived its delete').toEqual([]);
      expect(sqlSent(s)).not.toMatch(/\b(UPDATE|INSERT|DELETE|DROP|TRUNCATE)\b/i);
    },
    PGLITE_CASE_MS,
  );

  it(
    'end to end: what take wrote, delete removes, all of it, once proven',
    async () => {
      await setState(`${HOLD_LIFTED}${pass('incremental', 'succeeded', '30 minutes')}`);
      const s = stage();
      const took = run(s, ['take', TAG]);
      expect(took.status, took.out).toBe(0);
      expect(filesIn(s.dir).length).toBeGreaterThan(3);
      // The deploy took after the copy: a second later, as deploys.log would say.
      mkdirSync(dirname(s.deployLog), { recursive: true });
      const later = new Date(Date.now() + 2000).toISOString().replace(/\.\d{3}Z$/, 'Z');
      writeFileSync(s.deployLog, `${later}\t${TAG}\tc0ffee\ttook\tone-way\n`);
      // …and the pass after it: move it past that line.
      await withDb(async (db) => {
        await db.exec(`UPDATE run SET started_at = '${later}'::timestamptz + interval '1 minute';
                       UPDATE platform_pause SET started_at = '${later}'::timestamptz - interval '1 hour',
                                                 ended_at = '${later}'::timestamptz + interval '30 seconds';`);
      });
      const r = run(s, ['delete'], { STUB_PGLITE: dataDir });
      expect(r.status, r.out).toBe(0);
      expect(filesIn(s.dir)).toEqual([]);
    },
    PGLITE_CASE_MS,
  );
});

// ===========================================================================
// delete-if-proven: the box checks' delete
// ===========================================================================

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const WRITES = /\b(UPDATE|INSERT|DELETE|DROP|TRUNCATE)\b/i;

/** The line box-checks.sh reads: exactly one, with no path and no id in it. */
function oneLine(stdout: string): string {
  expect(stdout, 'delete-if-proven did not print exactly one line on stdout').toMatch(/^[^\n]+\n$/);
  expect(stdout, 'its line holds a path').not.toContain('/');
  expect(stdout, 'its line holds an id').not.toMatch(UUID);
  return stdout.slice(0, -1);
}

/** The copy's time, as its note says it. */
const takenOf = (s: Stage): string => /^taken=(.*)$/m.exec(note(s))?.[1] ?? '';

/**
 * Every time these words name after `from` is the minute the copy taken then is
 * past its limit, 6 days less an hour: never before it, when a run would keep
 * the copy still, and at most a minute after.
 */
function expectPastItsLimit(out: string, taken: string): void {
  const limit = Date.parse(taken) + 6 * DAY - HOUR;
  const named = [...out.matchAll(/from (\d{4}-\d\d-\d\d) (\d\d:\d\d) UTC/gi)].map((m) => Date.parse(`${m[1]}T${m[2]}:00Z`));
  expect(named, `it names no time:\n${out}`).not.toEqual([]);
  for (const at of named) {
    expect(at, 'it names a time the copy is not past its limit yet').toBeGreaterThan(limit);
    expect(at - limit, 'it names a time long after the limit').toBeLessThanOrEqual(60_000);
  }
}

/** The note's time moved back, as if the take had run `ago` milliseconds ago. */
function asTakenAgo(s: Stage, ago: number): void {
  writeFileSync(
    join(s.dir, NOTE),
    note(s)
      .replace(/^taken=.*$/m, `taken=${iso(ago)}`)
      .replace(/^taken_epoch=.*$/m, `taken_epoch=${Math.floor((Date.now() - ago) / 1000)}`),
  );
}

describe('delete-if-proven: one line on stdout, and what it cannot tell, each read before anything is deleted', () => {
  // Every condition holds by the stubs' answers (delete's counts, then its
  // own: no hold, one finished pass, the hold lifted 90 minutes ago), so each
  // case breaks one, and only that one keeps the copy.
  const PROVEN = { STUB_PSQL_ANSWER: 'yes|0|1\n', STUB_PSQL_ANSWER2: 'yes|0|1|5400\n' };
  const provable = (dotEnv = LIVE_ENV) => {
    const s = stage(dotEnv);
    const planted = plantCopy(s, 3 * HOUR);
    const took = logDeploy(s, 2 * HOUR, 'took', TAG, headOf(s));
    return { s, planted, took };
  };
  const psqlCalls = (s: Stage): string[] => calls(s).filter((c) => c.startsWith('psql '));

  it.each([[''], ['true'], ["'true'"]])(
    'COPY_DELETE_WHEN_PROVEN=%s, and every answer proves it: deleted, the line naming the copy, the deploy, the passes and the files',
    (value) => {
      const { s, planted, took } = provable(`${LIVE_ENV}COPY_DELETE_WHEN_PROVEN=${value}\n`);
      const taken = takenOf(s);
      const r = run(s, ['delete-if-proven'], PROVEN);
      expect(r.status, r.out).toBe(0);
      expect(oneLine(r.stdout)).toBe(['deleted', taken, TAG, took, TAG, '1', String(planted.length)].join('\t'));
      expect(filesIn(s.dir)).toEqual([]);
      // Every sentence on stderr, the files by name among them.
      for (const f of planted) expect(r.stderr).toContain(f);
      expect(psqlCalls(s)).toHaveLength(2);
    },
  );

  it('no directory: none, and nothing asked', () => {
    const s = stage();
    const r = run(s, ['delete-if-proven'], PROVEN);
    expect(r.status, r.out).toBe(0);
    expect(oneLine(r.stdout)).toBe('none');
    expect(calls(s)).toEqual([]);
  });

  it('dumps without a note: kept, each going by its own age, and the database not asked', () => {
    const s = stage();
    const planted = plantCopy(s, 3 * HOUR, { withNote: false });
    logDeploy(s, 2 * HOUR, 'took', TAG, headOf(s));
    const r = run(s, ['delete-if-proven'], PROVEN);
    expect(r.status, r.out).toBe(0);
    expect(oneLine(r.stdout)).toBe('kept\tno-note\t-\t-\t-');
    expect(filesIn(s.dir)).toEqual(planted);
    expect(psqlCalls(s)).toEqual([]);
  });

  it("COPY_DELETE_WHEN_PROVEN=false in live's .env: kept for the owner's own delete, and the database not even asked", () => {
    const { s, planted } = provable(`${LIVE_ENV}COPY_DELETE_WHEN_PROVEN=false\n`);
    const taken = takenOf(s);
    const r = run(s, ['delete-if-proven'], PROVEN);
    expect(r.status, r.out).toBe(0);
    expect(oneLine(r.stdout)).toBe(`kept\toff\t${taken}\t${TAG}\t1`);
    expect(r.stderr).toContain('./deploy/compose/copy-before-update.sh delete');
    expect(filesIn(s.dir)).toEqual(planted);
    expect(psqlCalls(s)).toEqual([]);
  });

  it.each([['maybe'], ['"true"'], ['TRUE']])(
    'COPY_DELETE_WHEN_PROVEN=%s is neither true nor false: it cannot tell, deletes nothing, and does not print the value',
    (value) => {
      const { s, planted } = provable(`${LIVE_ENV}COPY_DELETE_WHEN_PROVEN=${value}\n`);
      const r = run(s, ['delete-if-proven'], PROVEN);
      expect(r.status, r.out).toBe(1);
      expect(oneLine(r.stdout)).toBe('unread\tswitch');
      expect(r.stderr).toContain('COPY_DELETE_WHEN_PROVEN');
      expect(r.out).not.toContain(value);
      expect(filesIn(s.dir)).toEqual(planted);
    },
  );

  // env_value reads a key at the start of its line; Compose reads these too,
  // and bash the indented one. As env_value reads them, the first is the
  // example's true and the others are empty, and each would delete the copy
  // the owner switched the delete off for.
  it.each([
    ["indented, after the example's true", 'COPY_DELETE_WHEN_PROVEN=true\n  COPY_DELETE_WHEN_PROVEN=false\n'],
    ["with a space before '='", 'COPY_DELETE_WHEN_PROVEN = false\n'],
    ["with ':' for '='", 'COPY_DELETE_WHEN_PROVEN: false\n'],
  ])('COPY_DELETE_WHEN_PROVEN %s: it cannot tell, deletes nothing, and does not print the value', (_label, lines) => {
    const { s, planted } = provable(`${LIVE_ENV}${lines}`);
    const r = run(s, ['delete-if-proven'], PROVEN);
    expect(r.status, r.out).toBe(1);
    expect(oneLine(r.stdout)).toBe('unread\tswitch');
    expect(r.stderr).toContain("COPY_DELETE_WHEN_PROVEN is set in live's .env in a form this does not read");
    expect(r.out).not.toContain('false');
    expect(filesIn(s.dir)).toEqual(planted);
    expect(psqlCalls(s)).toEqual([]);
  });

  it.each([
    ['the database cannot be read', { STUB_PSQL_FAIL: '1' }, 'db'],
    ["a role row security binds, to delete's question", { STUB_PSQL_ANSWER: 'no|0|1\n' }, 'not-superuser'],
    ['a role row security binds, to its own', { ...PROVEN, STUB_PSQL_ANSWER2: 'no|0|1|5400\n' }, 'not-superuser'],
    ['an answer that is not its counts', { ...PROVEN, STUB_PSQL_ANSWER2: 'garbage\n' }, 'answer'],
    ["delete's three counts where its four are asked", { ...PROVEN, STUB_PSQL_ANSWER2: 'yes|0|1\n' }, 'answer'],
    ['two lines of counts', { ...PROVEN, STUB_PSQL_ANSWER2: 'yes|0|1|5400\nyes|0|1|5400\n' }, 'answer'],
  ] as const)('%s: it cannot tell, exit 1, and the copy intact', (_label, extra, code) => {
    const { s, planted } = provable();
    const r = run(s, ['delete-if-proven'], extra);
    expect(r.status, r.out).toBe(1);
    expect(oneLine(r.stdout)).toBe(`unread\t${code}`);
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it('a note that does not say when the copy was taken: it cannot tell', () => {
    const { s, planted } = provable();
    writeFileSync(join(s.dir, NOTE), note(s).replace(/^taken=.*\n/m, ''));
    const r = run(s, ['delete-if-proven'], PROVEN);
    expect(r.status, r.out).toBe(1);
    expect(oneLine(r.stdout)).toBe('unread\tnote-time');
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it("a tag its line could not carry, the note's or deploys.log's: it cannot tell, and a deletion box-checks.sh could not read never happens", () => {
    const a = provable();
    writeFileSync(join(a.s.dir, NOTE), note(a.s).replace(/^before=.*$/m, 'before=v0.2.0 alpha.2'));
    const byNote = run(a.s, ['delete-if-proven'], PROVEN);
    expect(byNote.status, byNote.out).toBe(1);
    expect(oneLine(byNote.stdout)).toBe('unread\tnote-unread');
    expect(filesIn(a.s.dir)).toEqual(a.planted);

    const b = stage();
    const planted = plantCopy(b, 3 * HOUR);
    logDeploy(b, 2 * HOUR, 'took', 'v0.2.0 alpha.2', headOf(b));
    const byLog = run(b, ['delete-if-proven'], PROVEN);
    expect(byLog.status, byLog.out).toBe(1);
    expect(oneLine(byLog.stdout)).toBe('unread\tlog-garbled');
    expect(filesIn(b.dir)).toEqual(planted);
  });

  it("git that cannot name the checkout's HEAD: it cannot tell", () => {
    const { s, planted } = provable();
    rmSync(join(s.work, '.git'), { recursive: true, force: true });
    const r = run(s, ['delete-if-proven'], { ...PROVEN, GIT_CEILING_DIRECTORIES: s.root });
    expect(r.status, r.out).toBe(1);
    expect(oneLine(r.stdout)).toBe('unread\tgit');
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it('an argument it does not take: usage, exit 2, and nothing asked', () => {
    const { s, planted } = provable();
    const r = run(s, ['delete-if-proven', 'now'], PROVEN);
    expect(r.status, r.out).toBe(2);
    expect(r.stdout).toBe('');
    expect(calls(s)).toEqual([]);
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it("refuses the OTA stack's .env before any docker call, with nothing on stdout", () => {
    const s = stage(OTA_ENV);
    const r = run(s, ['delete-if-proven'], PROVEN);
    expect(r.status, r.out).toBe(1);
    expect(r.stdout).toBe('');
    expect(r.out).toContain('STACK_KIND');
    expect(calls(s)).toEqual([]);
  });
});

describe("delete-if-proven: the box checks' delete, never looser than delete, read from a database with both chains applied", () => {
  let dataDir = '';
  const TENANT = 'd0000000-0000-4000-8000-000000000003';
  const CONNECTION = 'd0000000-0000-4000-8000-000000000013';
  const MAILBOX = 'd0000000-0000-4000-8000-000000000023';
  const MAPPING = 'd0000000-0000-4000-8000-000000000033';
  const withDb = async (fn: (db: PgliteLike) => Promise<void>) => {
    const db = new PGlite(dataDir, { extensions: { pgcrypto } });
    try {
      await fn(db);
    } finally {
      await db.close();
    }
  };
  const setState = (sql: string) =>
    withDb(async (db) => {
      await db.exec(`DELETE FROM run; DELETE FROM platform_pause; DELETE FROM migration_status; ${sql}`);
    });
  // The copy three hours ago, the deploy that took two hours ago, under a
  // hold that began before the copy.
  const HOLD_ON = `INSERT INTO platform_pause (started_at, message, started_by)
    VALUES (now() - interval '3 hours 10 minutes', 'We werken het platform bij.', 'owner-subject');`;
  const lifted = (ago: string) => `INSERT INTO platform_pause (started_at, ended_at, message, started_by, ended_by)
    VALUES (now() - interval '3 hours 10 minutes', now() - interval '${ago}', 'We werkten het platform bij.',
            'owner-subject', 'owner-subject');`;
  const HOLD_LIFTED = lifted('90 minutes');
  const HOLD_LIFTED_RECENT = lifted('30 minutes');
  const NEXT_HOLD = `INSERT INTO platform_pause (started_at, message, started_by)
    VALUES (now() - interval '10 minutes', 'We werken het platform weer bij.', 'owner-subject');`;
  /** A pass of the migration (or of none), started `startedAgo`. */
  const pass = (startedAgo: string, mapping: string | null = MAPPING, status = 'succeeded', kind = 'incremental') =>
    `INSERT INTO run (tenant_id, mapping_id, kind, status, started_at, finished_at)
       VALUES ('${TENANT}', ${mapping === null ? 'NULL' : `'${mapping}'`}, '${kind}', '${status}',
               now() - interval '${startedAgo}', now() - interval '1 minute');`;
  /** The migration's mail, completed `ago`: what markCompleted writes. */
  const completed = (ago: string) =>
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, started_at, completed_at)
       VALUES ('${TENANT}', '${MAPPING}', 'email', 'completed', now() - interval '${ago}', now() - interval '${ago}');`;
  // Every condition holds: the hold lifted 90 minutes ago, a pass of the
  // migration started an hour ago, and its mail completed half an hour ago.
  const PROVEN = `${HOLD_LIFTED}${pass('60 minutes')}${completed('30 minutes')}`;

  beforeAll(async () => {
    dataDir = join(tempDir('delete-if-proven-db-'), 'pg');
    const driver = pgliteDriver({ dataDir, engine: POSTGRESQL_18 });
    await runMigrations({ driver, logger: () => {} });
    await runManagedMigrations({ driver, logger: () => {} });
    await driver.end();
    await withDb(async (db) => {
      await db.exec(`
        INSERT INTO tenant (id, name) VALUES ('${TENANT}', 'A tester');
        INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
          VALUES ('${CONNECTION}', '${TENANT}', 'source', 'imap', 'a source', '{}'::jsonb, 'connected', 'v1:a-credential');
        INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
          VALUES ('${MAILBOX}', '${TENANT}', '${CONNECTION}', 'user', 'someone@example.org');
        INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, source_secret_ref)
          VALUES ('${MAPPING}', '${TENANT}', '${MAILBOX}', 'active', NULL);`);
    });
  }, PGLITE_CASE_MS);

  /**
   * The state, a copy three hours old, and a deploy that took two hours ago at
   * the checkout's HEAD (or as `log` writes deploys.log); then delete-if-proven.
   */
  const attempt = async (state: string, log?: (s: Stage) => void) => {
    await setState(state);
    const s = stage();
    const planted = plantCopy(s, 3 * HOUR);
    const taken = takenOf(s);
    const took = log ? '' : logDeploy(s, 2 * HOUR, 'took', TAG, headOf(s));
    if (log) log(s);
    const r = run(s, ['delete-if-proven'], { STUB_PGLITE: dataDir });
    expect(sqlSent(s)).not.toMatch(WRITES);
    return { s, r, planted, taken, took };
  };
  const expectKept = ({ s, r, planted, taken }: Awaited<ReturnType<typeof attempt>>, code: string) => {
    expect(r.status, r.out).toBe(0);
    expect(oneLine(r.stdout)).toBe(`kept\t${code}\t${taken}\t${TAG}\t1`);
    expect(filesIn(s.dir), 'a copy it keeps lost a file').toEqual(planted);
  };

  it(
    'every condition holds: deleted, all of it, and the line says what was proven',
    async () => {
      const { s, r, planted, taken, took } = await attempt(PROVEN);
      expect(r.status, r.out).toBe(0);
      expect(oneLine(r.stdout)).toBe(['deleted', taken, TAG, took, TAG, '1', String(planted.length)].join('\t'));
      expect(filesIn(s.dir)).toEqual([]);
    },
    PGLITE_CASE_MS,
  );

  it(
    "the same, with the next update's hold already on: kept (held), where delete deletes",
    async () => {
      const a = await attempt(`${PROVEN}${NEXT_HOLD}`);
      expectKept(a, 'held');
      // delete's own rule counts only the hold that covered the deploy.
      const looser = run(a.s, ['delete'], { STUB_PGLITE: dataDir });
      expect(looser.status, looser.out).toBe(0);
      expect(filesIn(a.s.dir)).toEqual([]);
    },
    PGLITE_CASE_MS,
  );

  it(
    'the hold that covered the deploy still on: kept (hold-on), as delete keeps it',
    async () => expectKept(await attempt(`${HOLD_ON}${pass('60 minutes')}${completed('30 minutes')}`), 'hold-on'),
    PGLITE_CASE_MS,
  );

  it(
    'the hold lifted, and no pass since: kept (no-pass), as delete keeps it',
    async () => expectKept(await attempt(HOLD_LIFTED), 'no-pass'),
    PGLITE_CASE_MS,
  );

  it.each([
    ['a pass of no migration succeeded, beside a migration completed', `${HOLD_LIFTED}${pass('60 minutes', null)}${completed('30 minutes')}`],
    ['the pass succeeded, and its migration last completed before it began', `${HOLD_LIFTED}${pass('60 minutes')}${completed('70 minutes')}`],
    // delete's own count passes on the pass of no migration; the migration
    // completed only in a run the rule does not count.
    [
      "the migration's own pass failed after its mail completed",
      `${HOLD_LIFTED}${pass('60 minutes', null)}${pass('50 minutes', MAPPING, 'failed')}${completed('30 minutes')}`,
    ],
    [
      "the migration's own pass began before the deploy took",
      `${HOLD_LIFTED}${pass('60 minutes', null)}${pass('150 minutes')}${completed('30 minutes')}`,
    ],
    [
      'the migration completed in a run that is not a pass (verify)',
      `${HOLD_LIFTED}${pass('60 minutes', null)}${pass('50 minutes', MAPPING, 'succeeded', 'verify')}${completed('30 minutes')}`,
    ],
  ])(
    'a pass that did nothing proves nothing: kept (unfinished), %s',
    async (_label, state) => expectKept(await attempt(state), 'unfinished'),
    PGLITE_CASE_MS,
  );

  it(
    'proven, and the hold lifted only 30 minutes ago: kept (grace), the owner\'s hour',
    async () => expectKept(await attempt(`${HOLD_LIFTED_RECENT}${pass('20 minutes')}${completed('10 minutes')}`), 'grace'),
    PGLITE_CASE_MS,
  );

  it(
    'proven, the hold lifted 90 minutes ago and the deploy took only 30 minutes ago: kept (grace), the hour counted from the later',
    async () =>
      expectKept(
        await attempt(`${HOLD_LIFTED}${pass('20 minutes')}${completed('10 minutes')}`, (s) =>
          logDeploy(s, HOUR / 2, 'took', TAG, headOf(s)),
        ),
        'grace',
      ),
    PGLITE_CASE_MS,
  );

  it(
    'the checkout is not at the commit the deploy took: kept (head-moved)',
    async () => expectKept(await attempt(PROVEN, (s) => logDeploy(s, 2 * HOUR, 'took', TAG, ELSEWHERE)), 'head-moved'),
    PGLITE_CASE_MS,
  );

  it(
    'a deploy since that did not take: kept (did-not-take); no deploy that took: kept (no-took)',
    async () => {
      expectKept(
        await attempt(PROVEN, (s) => {
          logDeploy(s, 2 * HOUR, 'took', TAG, headOf(s));
          logDeploy(s, 1 * HOUR, 'did-not-take', 'v0.2.0-alpha.3', headOf(s));
        }),
        'did-not-take',
      );
      expectKept(await attempt(PROVEN, () => {}), 'no-took');
    },
    PGLITE_CASE_MS,
  );

  it.each([['by-hand-after.sql'], ['since-the-copy-20261027T101500Z.sql']])(
    'a file beside the copy its note does not name (%s): the whole copy kept (unlisted), for the owner or day 6',
    async (stray) => {
      const a = await attempt(PROVEN, (s) => {
        writeFileSync(join(s.dir, stray), '-- not the copy\'s\n', { mode: 0o600 });
        logDeploy(s, 2 * HOUR, 'took', TAG, headOf(s));
      });
      expect(a.r.status, a.r.out).toBe(0);
      expect(oneLine(a.r.stdout)).toBe(`kept\tunlisted\t${a.taken}\t${TAG}\t1`);
      expect(filesIn(a.s.dir)).toEqual([...a.planted, stray].sort());
      expect(a.r.stderr).toContain(stray);
    },
    PGLITE_CASE_MS,
  );

  it(
    'a note that lists none of its files: kept (unlisted)',
    async () => {
      await setState(PROVEN);
      const s = stage();
      const planted = plantCopy(s, 3 * HOUR, { listed: false });
      logDeploy(s, 2 * HOUR, 'took', TAG, headOf(s));
      const r = run(s, ['delete-if-proven'], { STUB_PGLITE: dataDir });
      expect(r.status, r.out).toBe(0);
      expect(oneLine(r.stdout)).toMatch(/^kept\tunlisted\t/);
      expect(filesIn(s.dir)).toEqual(planted);
    },
    PGLITE_CASE_MS,
  );

  it(
    'end to end: what take wrote, delete-if-proven recognises whole and deletes, once every condition holds',
    async () => {
      await setState(PROVEN);
      const s = stage();
      const took = run(s, ['take', TAG]);
      expect(took.status, took.out).toBe(0);
      const written = filesIn(s.dir);
      expect(written).toContain(NOTE);
      // As if the take had run three hours ago, before a deploy that took two hours ago.
      asTakenAgo(s, 3 * HOUR);
      logDeploy(s, 2 * HOUR, 'took', TAG, headOf(s));
      const r = run(s, ['delete-if-proven'], { STUB_PGLITE: dataDir });
      expect(r.status, r.out).toBe(0);
      expect(oneLine(r.stdout)).toMatch(new RegExp(`^deleted\\t[^\\t]+\\t${TAG.replace(/\./g, '\\.')}\\t.*\\t${written.length}$`));
      expect(filesIn(s.dir)).toEqual([]);
    },
    PGLITE_CASE_MS,
  );

  it(
    "end to end: a kept copy that gained the task runner's database before alpha.18 (an ADDED line) is recognised whole too",
    async () => {
      await setState(PROVEN);
      const s = stage();
      const first = run(s, ['take', TAG]);
      expect(first.status, first.out).toBe(0);
      asTakenAgo(s, 3 * HOUR);
      // As alpha.17's take --trigger added it to a kept copy: the dump, and an
      // ADDED line in the note. alpha.18 adds none, and still counts this one.
      const trig = `triggerdb-${iso(3 * HOUR).replace(/[-:]/g, '')}-before-${TAG}.sql.gz`;
      writeFileSync(join(s.dir, trig), 'a dump of the task runner\'s database\n', { mode: 0o600 });
      writeFileSync(
        join(s.dir, NOTE),
        `${note(s)}\nADDED ${iso(3 * HOUR)}, before ${TAG}, which moves the Trigger.dev pin: the task runner's\ndatabase, ${trig}.\n`,
      );
      expect(note(s)).toMatch(/^ADDED /m);
      const written = filesIn(s.dir);
      expect(written.filter((f) => f.startsWith('triggerdb-'))).toHaveLength(1);
      logDeploy(s, 2 * HOUR, 'took', TAG, headOf(s));
      const r = run(s, ['delete-if-proven'], { STUB_PGLITE: dataDir });
      expect(r.status, r.out).toBe(0);
      expect(oneLine(r.stdout)).toMatch(new RegExp(`\\t${written.length}$`));
      expect(filesIn(s.dir)).toEqual([]);
    },
    PGLITE_CASE_MS,
  );
});

// ===========================================================================
// expire: the daily backstop
// ===========================================================================

describe('expire, the daily backstop: nothing older than 6 days survives it, nor an hour short of it', () => {
  // The limit is 6 days less an hour: a run that starts late (the token duty
  // before it takes up to 20 minutes, the timer a minute) still deletes a copy
  // before its seventh day ends. The run before the one that deletes it fails.
  const AGES: Array<[string, number, 'kept' | 'last day' | 'deleted']> = [
    ['an hour', HOUR, 'kept'],
    ['a day', DAY, 'kept'],
    ['two hours short of 5 days', 5 * DAY - 2 * HOUR, 'kept'],
    ['half an hour short of 5 days', 5 * DAY - 30 * 60_000, 'last day'],
    ['just over 5 days, day 6', 5 * DAY + 10 * 60_000, 'last day'],
    ['two hours short of 6 days', 6 * DAY - 2 * HOUR, 'last day'],
    ['half an hour short of 6 days', 6 * DAY - 30 * 60_000, 'deleted'],
    ['just over 6 days', 6 * DAY + 10 * 60_000, 'deleted'],
    ['six and a half days', 6.5 * DAY, 'deleted'],
    ['a month', 30 * DAY, 'deleted'],
  ];

  it.each(AGES)('a copy %s old: %s', (_label, age, outcome) => {
    const s = stage();
    const planted = plantCopy(s, age);
    const r = run(s, ['expire']);
    const left = filesIn(s.dir);
    for (const f of left) {
      expect(Date.now() - statSync(join(s.dir, f)).mtimeMs, `${f} is older than 6 days less an hour and survived`).toBeLessThanOrEqual(6 * DAY - HOUR);
    }
    if (outcome === 'deleted') {
      expect(r.status, r.out).toBe(0);
      expect(left).toEqual([]);
      expect(r.out).toMatch(/deleted/i);
    } else if (outcome === 'last day') {
      expect(r.status, r.out).toBe(1);
      expect(left).toEqual(planted);
      expect(r.out).toMatch(/next daily run deletes it/);
      expect(r.out).toMatch(/roll back/);
      expect(r.out).toContain('copy-before-update.sh delete');
      expectPastItsLimit(r.out, takenOf(s));
    } else {
      expect(r.status, r.out).toBe(0);
      expect(left).toEqual(planted);
    }
    expect(calls(s), 'the backstop needs no database and makes no dump').toEqual([]);
  });

  it("the copy is as old as its note says, whatever its files' times", () => {
    const s = stage();
    plantCopy(s, 7 * DAY);
    const now = Date.now() / 1000;
    for (const f of filesIn(s.dir)) utimesSync(join(s.dir, f), now, now);
    const r = run(s, ['expire']);
    expect(r.status, r.out).toBe(0);
    expect(filesIn(s.dir)).toEqual([]);
  });

  it('a dump by hand older than the limit goes by its own age, alone: the copy it sits in stays', () => {
    const s = stage();
    const planted = plantCopy(s, HOUR);
    const stray = join(s.dir, 'zitadel-ownpace-live-20260901T080000Z.dump');
    writeFileSync(stray, 'PGDMP by hand\n', { mode: 0o600 });
    const old = (Date.now() - 8 * DAY) / 1000;
    utimesSync(stray, old, old);
    const r = run(s, ['expire']);
    expect(r.status, r.out).toBe(0);
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it('a fresh copy taken beside a dump by hand five and a half days old is as old as its note: kept, and the dump goes alone', () => {
    const s = stage();
    mkdirSync(s.dir, { recursive: true, mode: 0o700 });
    const hand = join(s.dir, 'zitadel-ownpace-live-20260923T080000Z.dump');
    writeFileSync(hand, 'PGDMP by hand\n', { mode: 0o600 });
    const oldish = (Date.now() - 5.5 * DAY) / 1000;
    utimesSync(hand, oldish, oldish);
    const took = run(s, ['take', TAG]);
    expect(took.status, took.out).toBe(0);
    const taken = filesIn(s.dir);
    const first = run(s, ['expire']);
    expect(first.status, `the new copy is on its first day:\n${first.out}`).toBe(0);
    expect(filesIn(s.dir)).toEqual(taken);
    // A day on, the dump by hand is past the limit, and the copy is not.
    const older = (Date.now() - 6.5 * DAY) / 1000;
    utimesSync(hand, older, older);
    const second = run(s, ['expire']);
    expect(second.status, second.out).toBe(0);
    expect(filesIn(s.dir)).toEqual(taken.filter((f) => f !== basename(hand)));
  });

  it('files without a note go by their own age too, each alone', () => {
    const s = stage();
    plantCopy(s, 6 * DAY + HOUR, { withNote: false });
    const young = join(s.dir, 'roles-ownpace-live-20260928T080000Z.sql');
    writeFileSync(young, 'CREATE ROLE zitadel;\n', { mode: 0o600 });
    const day = (Date.now() - DAY) / 1000;
    utimesSync(young, day, day);
    const r = run(s, ['expire']);
    expect(r.status, r.out).toBe(0);
    expect(filesIn(s.dir)).toEqual([basename(young)]);
  });

  it('no copy, or no directory at all: nothing to do, exit 0', () => {
    const s = stage();
    expect(run(s, ['expire']).status).toBe(0);
    mkdirSync(s.dir, { recursive: true });
    expect(run(s, ['expire']).status).toBe(0);
  });

  it("refuses the OTA stack's .env", () => {
    const s = stage(OTA_ENV);
    const r = run(s, ['expire']);
    expect(r.status, r.out).not.toBe(0);
    expect(r.out).toContain('STACK_KIND');
  });
});

// ===========================================================================
// The one directory is a directory
// ===========================================================================

describe('the directory is a directory: a symbolic link there is refused by every script that writes or deletes in it', () => {
  // find does not follow a link it is started on: the backstop would find
  // nothing there, and what went through the link would never be deleted.
  function linked(): { s: Stage; elsewhere: string } {
    const s = stage();
    const elsewhere = join(s.root, 'a-bigger-disk');
    mkdirSync(elsewhere, { recursive: true, mode: 0o700 });
    mkdirSync(dirname(s.dir), { recursive: true });
    symlinkSync(elsewhere, s.dir);
    return { s, elsewhere };
  }

  it.each([[['take', TAG]], [['take', '--dry-run', TAG]], [['delete']], [['delete-if-proven']], [['expire']], [['since']]])(
    'copy-before-update.sh %j: refused, naming the link, and nothing written through it',
    (args) => {
      const { s, elsewhere } = linked();
      const r = run(s, args, { STUB_PSQL_ANSWER: 'yes|0|1\n' });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toMatch(/symbolic link/);
      expect(readdirSync(elsewhere)).toEqual([]);
      expect(dumps(s)).toEqual([]);
    },
  );

  it('expire does not pass over a copy behind a link as no copy: it fails, and the journal says why', () => {
    const { s, elsewhere } = linked();
    writeFileSync(join(elsewhere, 'openmigrate-ownpace-live-20260901T080000Z.dump'), 'PGDMP\n', { mode: 0o600 });
    const old = (Date.now() - 8 * DAY) / 1000;
    utimesSync(join(elsewhere, 'openmigrate-ownpace-live-20260901T080000Z.dump'), old, old);
    const r = run(s, ['expire']);
    expect(r.status, r.out).toBe(1);
    expect(r.out).not.toMatch(/nothing to do/);
  });

  it.each([['dump-idp.sh', []]] as const)('%s on live: refused before any docker call', (script, args) => {
    const { s, elsewhere } = linked();
    const r = runIn(s, script, [...args]);
    expect(r.status, r.out).not.toBe(0);
    expect(r.out).toMatch(/symbolic link/);
    expect(calls(s)).toEqual([]);
    expect(readdirSync(elsewhere)).toEqual([]);
  });
});

// ===========================================================================
// dump-idp.sh on live (trigger-version.sh too, until alpha.18 removed it)
// ===========================================================================

describe('dump-idp.sh on live writes into the copy\'s directory, and nowhere else', () => {
  it('without --dir: into ~/.persistent/<project>/copy-before-update, and no ~/ownpace-dumps', () => {
    const s = stage();
    const r = runIn(s, 'dump-idp.sh', []);
    expect(r.status, r.out).toBe(0);
    expect(filesIn(s.dir).filter((f) => f.startsWith('zitadel-ownpace-live-'))).toHaveLength(2);
    expect(filesIn(s.dir).filter((f) => f.startsWith('roles-ownpace-live-'))).toHaveLength(1);
    expect(existsSync(join(s.home, 'ownpace-dumps'))).toBe(false);
    expect(mode(s.dir)).toBe('700');
  });

  it.each([
    ['another directory', (s: Stage) => join(s.root, 'elsewhere')],
    ['a relative one', () => 'elsewhere'],
    ['one that walks out of it', (s: Stage) => `${s.dir}/../elsewhere`],
    ['the directory dump-idp.sh uses on the OTA stack', (s: Stage) => join(s.home, 'ownpace-dumps', LIVE)],
  ])('--dir naming %s: refused before any docker call, and nothing written anywhere', (_label, where) => {
    const s = stage();
    const target = where(s);
    const r = runIn(s, 'dump-idp.sh', ['--dir', target]);
    expect(r.status, r.out).not.toBe(0);
    expect(calls(s)).toEqual([]);
    expect(existsSync(join(s.root, 'elsewhere'))).toBe(false);
    expect(existsSync(join(dirname(s.dir), 'elsewhere'))).toBe(false);
    expect(existsSync(join(s.work, 'elsewhere'))).toBe(false);
    expect(existsSync(join(s.home, 'ownpace-dumps'))).toBe(false);
    expect(filesIn(s.dir)).toEqual([]);
    expect(r.out).toContain('copy-before-update');
  });

  it('--dir naming the directory itself, spelled another way, is that directory', () => {
    const s = stage();
    const r = runIn(s, 'dump-idp.sh', ['--dir', `${s.dir}/./`]);
    expect(r.status, r.out).toBe(0);
    expect(filesIn(s.dir).length).toBe(3);
  });

  it("on a .env whose marker is a slip of live's (STACK_KIND = production): the copy's directory too, and no ~/ownpace-dumps", () => {
    const s = stage(SLIP_ENV);
    const r = runIn(s, 'dump-idp.sh', []);
    expect(r.status, r.out).toBe(0);
    expect(filesIn(s.dir).filter((f) => f.startsWith('zitadel-ownpace-live-'))).toHaveLength(2);
    expect(existsSync(join(s.home, 'ownpace-dumps'))).toBe(false);
    const elsewhere = runIn(s, 'dump-idp.sh', ['--dir', join(s.root, 'elsewhere')]);
    expect(elsewhere.status, elsewhere.out).not.toBe(0);
    expect(existsSync(join(s.root, 'elsewhere'))).toBe(false);
  });

  it('on the OTA stack it is what it was: ~/ownpace-dumps/<project>', () => {
    const s = stage(OTA_ENV);
    const r = runIn(s, 'dump-idp.sh', []);
    expect(r.status, r.out).toBe(0);
    expect(filesIn(join(s.home, 'ownpace-dumps', OTA))).toHaveLength(3);
    expect(existsSync(join(s.home, '.persistent'))).toBe(false);
  });
});


// ===========================================================================
// since: what changed after the copy, done again after the rollback
// ===========================================================================

describe('since: what was erased, closed, reopened, deleted or withdrawn after the copy, written down before the rollback and done again after it', () => {
  // Two databases with both chains applied: the one the copy holds, which a
  // rollback restores, and the one after it, which `since` reads. The file it
  // writes is applied to a fresh copy of the first, the way the runbook applies
  // it with psql: one run of the whole file.
  const ID = (n: number) => `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const T = {
    kept: ID(1), closed: ID(2), reopened: ID(3), erased: ID(4), trimmed: ID(5), newer: ID(6), due: ID(7), gone: ID(8), links: ID(9), startsOver: ID(10),
  };
  const C = { gone: ID(11), kept: ID(12), erased: ID(13) };
  const BOX = { kept: ID(21), erased: ID(22) };
  const M = { gone: ID(31), withdrawn: ID(32), kept: ID(33), erased: ID(34) };
  const P = { gone: ID(41), kept: ID(42) };
  // The receipts, by when each was opened and completed: `gone` both before the copy, `due` opened
  // before it and completed after, `erased` both after it, `closed` opened after it and standing.
  const E = { reopened: ID(51), closed: ID(52), erased: ID(53), erasedEarlier: ID(54), gone: ID(55), due: ID(56) };
  // What somebody sent out and may take back: a migration's link, a person's, a recommendation.
  const L = { withdrawn: ID(61), standing: ID(62), before: ID(63) };
  const PL = { withdrawn: ID(64), progress: ID(65), standing: ID(66) };
  const G = { withdrawn: ID(67), standing: ID(68) };
  const WHO = { bob: ID(43), anna: ID(44), cleo: ID(45) };
  /**
   * The destinations a person connected with their own password on their link, by what became of
   * the password after the copy. Each has a migration into it in the copy, but `alone`.
   */
  const D = {
    /** Removed. */
    removed: ID(71),
    /** Nothing. */
    standing: ID(72),
    /** Removed, and given again by the same person. */
    again: ID(73),
    /** A newer one given, none removed. */
    replaced: ID(74),
    /** Removed, with no migration into it to say so. */
    alone: ID(75),
    /** Nothing, and its person was deleted. */
    left: ID(76),
    /** Removed, and then its person was deleted. */
    leftRemoved: ID(77),
    /** Removed, and connected by another person since. */
    another: ID(78),
    /** The same, and the migration that says it was removed is deleted. */
    passedOn: ID(80),
  };
  /** Access to an old account, taken back and given again: after the copy, and before it. */
  const AGAIN = { since: ID(35), before: ID(36) };
  /** Migrations of which the copies were taken out of the new account on their owner's word (workplan 0190), by when that was. */
  const S = {
    /** After the copy, and once more after it was copied again. */
    twice: ID(37),
    /** After it, and it was paused before that. */
    paused: ID(38),
    /** After it, of copies that somebody had thrown away there already. */
    wereGone: ID(39),
    /** After it, and it was deleted since. */
    deleted: ID(40),
    /** It was counted after it, and nobody confirmed that. */
    asked: ID(46),
    /** Before the copy. */
    before: ID(47),
    /** After it, and it was made after it too. */
    newer: ID(48),
    /** It was confirmed before the copy, and stopped after it. */
    stopped: ID(49),
  };
  /** The order as the doors keep it (`START_OVER_ORDERED_KEY`), and that somebody stopped it. */
  const AN_ORDER = { at: '2027-01-02T08:00:00.000Z', kinds: ['email'], confirmed: { at: '2027-01-02T08:10:00.000Z', countedAt: '2027-01-02T08:05:00.000Z', goes: 50 } };
  type Destination = keyof typeof D;
  const DESTINATIONS = Object.keys(D) as Destination[];
  const boxOf = (d: Destination) => D[d].replace(/00(\d\d)$/, '02$1');
  const migrationInto = (d: Destination) => D[d].replace(/00(\d\d)$/, '03$1');
  const connectedBy = (d: Destination) => (d === 'left' || d === 'leftRemoved' ? WHO.anna : WHO.bob);
  /** Which of them hold no password after the way back, and whose migrations wait for a new link. */
  const TAKEN_BACK: readonly Destination[] = ['removed', 'again', 'alone', 'leftRemoved', 'another', 'passedOn'];
  /** And which have no migration into them when the file has run. */
  const NO_MIGRATION: readonly Destination[] = ['alone', 'passedOn'];
  const ref = (tenant: string) => `encode(sha256(convert_to('${tenant}', 'UTF8')), 'hex')`;
  let copyDb = '';
  let afterDb = '';

  const withDbAt = async <R,>(dir: string, fn: (db: PgliteLike & { query: (q: string) => Promise<{ rows: unknown[] }> }) => Promise<R>): Promise<R> => {
    const db = new PGlite(dir, { extensions: { pgcrypto } }) as PgliteLike & { query: (q: string) => Promise<{ rows: unknown[] }> };
    try {
      return await fn(db);
    } finally {
      await db.close();
    }
  };
  const rows = async (dir: string, q: string): Promise<Array<Record<string, unknown>>> =>
    withDbAt(dir, async (db) => (await db.query(q)).rows as Array<Record<string, unknown>>);

  // What the copy holds.
  const AT_THE_COPY = `
    INSERT INTO tenant (id, name) VALUES
      ('${T.kept}', 'Kept'), ('${T.closed}', 'Closed since'), ('${T.reopened}', 'Reopened since'),
      ('${T.erased}', 'Erased since'), ('${T.trimmed}', 'Trimmed since');
    UPDATE tenant SET status = 'closed' WHERE id = '${T.reopened}';
    INSERT INTO tenant_closure (tenant_id, closed_at, purge_after, closed_by)
      VALUES ('${T.reopened}', now() - interval '1 day', now() + interval '29 days', 'owner-subject');
    INSERT INTO erasure_record (id, tenant_ref, requested_at, window_days, backup_retention_days, backups_expire_at)
      VALUES ('${E.reopened}', ${ref(T.reopened)}, now() - interval '1 day', 30, 7, now() + interval '36 days');
    -- Closed before the copy, its last day two hours after it: the purge had not come by yet.
    INSERT INTO tenant (id, name, status) VALUES ('${T.due}', 'Due since', 'closed');
    INSERT INTO tenant_closure (tenant_id, closed_at, purge_after, closed_by)
      VALUES ('${T.due}', now() - interval '7 days 1 hour', now() - interval '1 hour', 'owner-subject');
    INSERT INTO erasure_record (id, tenant_ref, requested_at, window_days, backup_retention_days, backups_expire_at)
      VALUES ('${E.due}', ${ref(T.due)}, now() - interval '7 days 1 hour', 7, 7, now() + interval '7 days');
    -- Erased before the copy: a completed receipt, which managed 0074 keeps as the purge wrote it.
    INSERT INTO erasure_record (id, tenant_ref, requested_at, window_days, backup_retention_days, backups_expire_at,
                                purged_at, purged_counts, revocations, invoice_numbers)
      VALUES ('${E.gone}', ${ref(T.gone)}, now() - interval '9 days', 7, 7, now() + interval '5 days',
              now() - interval '2 days', '{"tenant": 1, "connection": 2}'::jsonb,
              '[{"kind": "imap", "outcome": "not_applicable"}]'::jsonb, ARRAY['2026-0003']::text[]);
    INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES
      ('${T.trimmed}', '100001', 'anna@example.test', 'owner', 'active'),
      ('${T.trimmed}', '100002', 'bob@example.test', 'admin', 'active'),
      ('${T.erased}', '100003', 'carol@example.test', 'owner', 'active'),
      ('${T.kept}', '100004', 'dave@example.test', 'owner', 'active');
    INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref) VALUES
      ('${C.gone}', '${T.trimmed}', 'source', 'imap', 'deleted since', '{}'::jsonb, 'connected', 'v1:a-credential-deleted-since'),
      ('${C.kept}', '${T.trimmed}', 'source', 'imap', 'kept', '{}'::jsonb, 'connected', 'v1:a-credential-kept'),
      ('${C.erased}', '${T.erased}', 'source', 'imap', 'erased with its organisation', '{}'::jsonb, 'connected', 'v1:erased');
    INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES
      ('${BOX.kept}', '${T.trimmed}', '${C.kept}', 'user', 'someone@example.org'),
      ('${BOX.erased}', '${T.erased}', '${C.erased}', 'user', 'someone-else@example.org');
    INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, source_secret_ref, test_marker) VALUES
      ('${M.gone}', '${T.trimmed}', '${BOX.kept}', 'active', NULL, NULL),
      ('${M.withdrawn}', '${T.trimmed}', '${BOX.kept}', 'active', 'v1:a-token-granted-through-a-link', '[Ownpace-test]'),
      ('${M.kept}', '${T.trimmed}', '${BOX.kept}', 'active', NULL, NULL),
      ('${M.erased}', '${T.erased}', '${BOX.erased}', 'active', NULL, NULL);
    -- What that sign-in recorded, and when (ledger 0080): the copy holds both beside the token, so
    -- taking the token back again meets the trigger that empties them with it.
    UPDATE mailbox_mapping SET source_grant_permission = 'read-only', source_granted_at = now() - interval '2 days'
     WHERE id = '${M.withdrawn}';
    INSERT INTO person (id, tenant_id, display_name) VALUES
      ('${P.gone}', '${T.trimmed}', 'Anna'), ('${P.kept}', '${T.trimmed}', 'Bob');
    INSERT INTO share_grant (tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, raw, verdict, verdict_target) VALUES
      ('${T.trimmed}', '${M.gone}', 'gone-1', 'someone@example.org', 'Photos', 'erin@example.test', 'writer', '{}', 'clean', 'jmap'),
      ('${T.trimmed}', '${M.gone}', 'gone-2', 'someone@example.org', 'Recipes', 'frank@example.test', 'reader', '{}', 'manual', 'jmap'),
      ('${T.trimmed}', '${M.withdrawn}', 'withdrawn-1', 'someone@example.org', 'Taxes', 'erin@example.test', 'reader', '{}', 'clean', 'jmap'),
      ('${T.trimmed}', '${M.kept}', 'kept-1', 'someone@example.org', 'Holidays', 'frank@example.test', 'writer', '{}', 'clean', 'jmap');
    INSERT INTO tenant (id, name) VALUES ('${T.links}', 'Withdraws since');
    INSERT INTO person (id, tenant_id, display_name) VALUES
      ('${WHO.bob}', '${T.links}', 'Bob'), ('${WHO.anna}', '${T.links}', 'Anna'), ('${WHO.cleo}', '${T.links}', 'Cleo');
    INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref) VALUES
      ('${ID(79)}', '${T.links}', 'source', 'imap', 'the old mailbox', '{}'::jsonb, 'connected', 'v1:the-old-mailbox');
    INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES
      ('${ID(279)}', '${T.links}', '${ID(79)}', 'user', 'old@example.org');
    ${DESTINATIONS.map(
      (d) => `
    INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref) VALUES
      ('${D[d]}', '${T.links}', 'target', 'soverin', '${d}', '{}'::jsonb, 'connected', 'v1:the-password-of-${d}');
    INSERT INTO person_granted_connection (connection_id, tenant_id, person_id, granted_at) VALUES
      ('${D[d]}', '${T.links}', '${connectedBy(d)}', now() - interval '2 days');
    INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES
      ('${boxOf(d)}', '${T.links}', '${D[d]}', 'user', '${d}@example.org');
    INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, source_secret_ref)
      SELECT '${migrationInto(d)}', '${T.links}', '${ID(279)}', '${boxOf(d)}', 'active', 'v1:a-token-that-stands'
       WHERE '${d}' <> 'alone';`,
    ).join('')}
    INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, source_secret_ref) VALUES
      ('${AGAIN.since}', '${T.links}', '${ID(279)}', 'active', 'v1:the-access-taken-back-since'),
      ('${AGAIN.before}', '${T.links}', '${ID(279)}', 'active', 'v1:the-access-given-again-before-the-copy');
    -- Taken back once before the copy too, and given again: that one is not to be taken back a second time.
    INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at) VALUES
      ('${T.links}', 'progress-link', 'mapping.grant_withdrawn', 'mapping',
       '{"mappingId": "${migrationInto('standing')}", "role": "target", "provider": "soverin", "drive": false}', now() - interval '3 days'),
      ('${T.links}', 'progress-link', 'mapping.grant_withdrawn', 'mapping',
       '{"mappingId": "${AGAIN.before}", "personLinkId": "${PL.progress}", "atGoogle": "not_confirmed"}', now() - interval '3 days');
    INSERT INTO mapping_link (id, tenant_id, mapping_id, purpose, secret_hash, created_by, expires_at, revoked_at) VALUES
      ('${L.withdrawn}', '${T.links}', '${migrationInto('standing')}', 'grant', 'h1', '100005', now() + interval '20 days', NULL),
      ('${L.standing}', '${T.links}', '${migrationInto('standing')}', 'grant', 'h2', '100005', now() + interval '20 days', NULL),
      ('${L.before}', '${T.links}', '${migrationInto('standing')}', 'grant', 'h3', '100005', now() + interval '20 days', now() - interval '1 day');
    INSERT INTO person_link (id, tenant_id, person_id, purpose, secret_hash, created_by, expires_at) VALUES
      ('${PL.withdrawn}', '${T.links}', '${WHO.bob}', 'grant', 'h4', '100005', now() + interval '20 days'),
      ('${PL.progress}', '${T.links}', '${WHO.bob}', 'view', 'h5', '100005', now() + interval '90 days'),
      ('${PL.standing}', '${T.links}', '${WHO.bob}', 'grant', 'h6', '100005', now() + interval '20 days');
    INSERT INTO gift (id, tenant_id, giver_user_id, code_hash, expires_at) VALUES
      ('${G.withdrawn}', '${T.links}', '100005', 'h7', now() + interval '700 days'),
      ('${G.standing}', '${T.links}', '100005', 'h8', now() + interval '700 days');
    INSERT INTO tenant (id, name) VALUES ('${T.startsOver}', 'Starts over');
    INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES
      ('${ID(14)}', '${T.startsOver}', 'source', 'imap', 'the mail of Fenna', '{}'::jsonb, 'connected');
    INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES
      ('${ID(23)}', '${T.startsOver}', '${ID(14)}', 'user', 'fenna@example.org');
    INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name, created_at)
      SELECT id::uuid, '${T.startsOver}', '${ID(23)}', CASE WHEN id IN ('${S.paused}', '${S.stopped}') THEN 'paused' ELSE 'active' END, 'Mail van Fenna', now() - interval '9 days'
        FROM unnest(ARRAY['${Object.values(S).filter((id) => id !== S.newer).join("', '")}']) AS id;
    ${startedOver(S.before, 50, 4 * 60)}
    ${startedOver(S.stopped, 50, 4 * 60)}
    INSERT INTO cursor (tenant_id, mapping_id, folder_path, cursor_value) VALUES
      ('${T.startsOver}', '${S.stopped}', E'\\x01start-over-ordered', '${JSON.stringify(AN_ORDER)}'),
      ('${T.startsOver}', '${S.stopped}', 'INBOX', 'where its listing ended, and no JSON');`;

  /** What the press for it writes, and the confirmation, so many minutes ago (`a-migration-that-starts-over.ts`, ledger). */
  function startedOver(mappingId: string, copies: number | null, minutesAgo: number): string {
    const row = (action: string, more: string) =>
      `('${T.startsOver}', '100006', '${action}', 'mapping', '{"mappingId": "${mappingId}", "kinds": ["email"]${more}}', now() - interval '${minutesAgo} minutes')`;
    return `INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at) VALUES ${row('start_over.ordered', '')}${
      copies === null ? '' : `, ${row('start_over.confirmed', `, "count": ${copies}`)}`
    };`;
  }

  /** What taking a password back on the progress page writes (`withdrawPersonDestination` in apps/api). */
  const takenBack = (d: Destination, minutesAgo: number) => `
    UPDATE connection SET secret_ref = 'v1:what-is-left-is-the-owners', status = 'error', updated_at = now() WHERE id = '${D[d]}';
    DELETE FROM person_granted_connection WHERE connection_id = '${D[d]}';
    UPDATE mailbox_mapping SET grant_withdrawn_at = now() - interval '${minutesAgo} minutes' WHERE id = '${migrationInto(d)}';
    INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at)
      SELECT tenant_id, 'progress-link', 'mapping.grant_withdrawn', 'mapping',
             jsonb_build_object('mappingId', id, 'personLinkId', '${PL.progress}', 'role', 'target', 'provider', 'soverin', 'drive', false),
             now() - interval '${minutesAgo} minutes'
        FROM mailbox_mapping WHERE id = '${migrationInto(d)}';`;
  /** And what giving one on a new link writes (`storePersonPassword`). */
  const given = (d: Destination, by: string, minutesAgo: number) => `
    UPDATE connection SET secret_ref = 'v1:a-newer-password', status = 'connected', updated_at = now() WHERE id = '${D[d]}';
    INSERT INTO person_granted_connection (connection_id, tenant_id, person_id, granted_at)
      VALUES ('${D[d]}', '${T.links}', '${by}', now() - interval '${minutesAgo} minutes')
      ON CONFLICT (connection_id) DO UPDATE SET granted_at = EXCLUDED.granted_at;
    UPDATE mailbox_mapping SET grant_withdrawn_at = NULL WHERE id = '${migrationInto(d)}';`;

  // What happened after it.
  const AFTER_THE_COPY = `
    UPDATE tenant SET status = 'closed' WHERE id = '${T.closed}';
    INSERT INTO tenant_closure (tenant_id, closed_at, purge_after, closed_by)
      VALUES ('${T.closed}', now() - interval '2 hours', now() + interval '7 days' - interval '2 hours', 'owner-subject');
    INSERT INTO erasure_record (id, tenant_ref, requested_at, window_days, backup_retention_days, backups_expire_at)
      VALUES ('${E.closed}', ${ref(T.closed)}, now() - interval '2 hours', 7, 7, now() + interval '14 days');
    DELETE FROM tenant_closure WHERE tenant_id = '${T.reopened}';
    UPDATE tenant SET status = 'active' WHERE id = '${T.reopened}';
    -- The reopen withdraws the request and says when, its window kept (managed 0070).
    UPDATE erasure_record SET withdrawn_at = now() - interval '1 hour' WHERE id = '${E.reopened}';
    -- An earlier request of the organisation erased since, which a reopen withdrew.
    INSERT INTO erasure_record (id, tenant_ref, requested_at, window_days, backup_retention_days, backups_expire_at, withdrawn_at)
      VALUES ('${E.erasedEarlier}', ${ref(T.erased)}, now() - interval '3 hours', 30, 7, now() + interval '37 days',
              now() - interval '150 minutes');
    INSERT INTO erasure_record (id, tenant_ref, requested_at, window_days, backup_retention_days, backups_expire_at,
                                purged_at, purged_counts, revocations, invoice_numbers)
      VALUES ('${E.erased}', ${ref(T.erased)}, now() - interval '90 minutes', 0, 7, now() + interval '7 days',
              now() - interval '80 minutes', '{"tenant": 1}'::jsonb, '[{"kind": "imap", "outcome": "not_applicable"}]'::jsonb,
              ARRAY['2026-0007']::text[]);
    DELETE FROM mailbox_mapping WHERE tenant_id = '${T.erased}';
    DELETE FROM mailbox WHERE tenant_id = '${T.erased}';
    DELETE FROM connection WHERE tenant_id = '${T.erased}';
    DELETE FROM tenant_member WHERE tenant_id = '${T.erased}';
    DELETE FROM tenant WHERE id = '${T.erased}';
    -- And the organisation closed before the copy: the purge's own UPDATE completes the receipt the copy holds open.
    DELETE FROM tenant WHERE id = '${T.due}';
    UPDATE erasure_record
       SET purged_at = now() - interval '40 minutes', purged_counts = '{"tenant": 1}'::jsonb, revocations = '[]'::jsonb,
           invoice_numbers = ARRAY['2026-0005']::text[]
     WHERE id = '${E.due}' AND purged_at IS NULL;
    DELETE FROM mailbox_mapping WHERE id = '${M.gone}';
    DELETE FROM share_grant WHERE mapping_id = '${M.gone}';
    DELETE FROM connection WHERE id = '${C.gone}';
    UPDATE mailbox_mapping SET source_secret_ref = NULL, grant_withdrawn_at = now() - interval '30 minutes'
     WHERE id = '${M.withdrawn}';
    DELETE FROM person WHERE id = '${P.gone}';
    DELETE FROM tenant_member WHERE tenant_id = '${T.trimmed}' AND user_id = '100002';
    INSERT INTO tenant (id, name) VALUES ('${T.newer}', 'New since');
    UPDATE mapping_link SET revoked_at = now() - interval '55 minutes' WHERE id = '${L.withdrawn}';
    UPDATE person_link SET revoked_at = now() - interval '50 minutes' WHERE id IN ('${PL.withdrawn}', '${PL.progress}');
    UPDATE gift SET revoked_at = now() - interval '45 minutes', revoked_by = '100005' WHERE id = '${G.withdrawn}';
    ${takenBack('removed', 40)}
    ${takenBack('again', 35)}
    ${given('again', WHO.bob, 30)}
    ${given('replaced', WHO.bob, 25)}
    ${takenBack('alone', 20)}
    ${takenBack('leftRemoved', 15)}
    ${takenBack('another', 12)}
    ${given('another', WHO.cleo, 10)}
    ${takenBack('passedOn', 9)}
    DELETE FROM mailbox_mapping WHERE id = '${migrationInto('passedOn')}';
    ${given('passedOn', WHO.cleo, 8)}
    DELETE FROM person WHERE id = '${WHO.anna}';
    -- Access to an old account taken back (\`withdrawPersonGrant\` in apps/api), and given again.
    INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at) VALUES
      ('${T.links}', 'progress-link', 'mapping.grant_withdrawn', 'mapping',
       '{"mappingId": "${AGAIN.since}", "personLinkId": "${PL.progress}", "atGoogle": "not_confirmed"}', now() - interval '7 minutes');
    UPDATE mailbox_mapping SET source_secret_ref = 'v1:the-access-given-again' WHERE id = '${AGAIN.since}';
    INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at) VALUES
      ('${T.startsOver}', '100006', 'start_over.stopped', 'mapping', '{"mappingId": "${S.stopped}", "kinds": ["email"], "count": 20}', now() - interval '90 minutes');
    ${startedOver(S.twice, 1204, 100)}
    ${startedOver(S.twice, 300, 20)}
    ${startedOver(S.paused, 7, 60)}
    ${startedOver(S.wereGone, 0, 55)}
    ${startedOver(S.deleted, 12, 50)}
    DELETE FROM mailbox_mapping WHERE id = '${S.deleted}';
    ${startedOver(S.asked, null, 45)}
    INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ('${S.newer}', '${T.startsOver}', '${ID(23)}', 'active');
    ${startedOver(S.newer, 9, 5)}
    UPDATE mailbox_mapping SET status = 'paused' WHERE id IN ('${S.twice}', '${S.wereGone}', '${S.asked}', '${S.newer}');`;

  beforeAll(async () => {
    copyDb = join(tempDir('since-the-copy-'), 'pg');
    const driver = pgliteDriver({ dataDir: copyDb, engine: POSTGRESQL_18 });
    await runMigrations({ driver, logger: () => {} });
    await runManagedMigrations({ driver, logger: () => {} });
    await driver.end();
    await withDbAt(copyDb, (db) => db.exec(AT_THE_COPY));
    afterDb = join(tempDir('since-after-'), 'pg');
    cpSync(copyDb, afterDb, { recursive: true });
    await withDbAt(afterDb, (db) => db.exec(AFTER_THE_COPY));
  }, PGLITE_CASE_MS);

  /** A copy planted, `since` run against the database after it, and the file it wrote. */
  const since = () => {
    const s = stage();
    plantCopy(s, 3 * HOUR);
    const r = run(s, ['since'], { STUB_PGLITE: afterDb });
    const written = filesIn(s.dir).filter((f) => /^since-the-copy-\d{8}T\d{6}Z\.sql$/.test(f));
    return { s, r, written, sql: written.length === 1 ? readFileSync(join(s.dir, written[0]!), 'utf8') : '' };
  };
  /** A fresh copy of the database the copy holds: what a rollback restores. */
  const restored = () => {
    const dir = join(tempDir('since-restored-'), 'pg');
    cpSync(copyDb, dir, { recursive: true });
    return dir;
  };
  /** Every row of every table the file writes, or reads to decide. */
  const everyTable = async (dir: string): Promise<Record<string, unknown>> => {
    const all: Record<string, unknown> = {};
    for (const table of [
      'tenant', 'tenant_closure', 'erasure_record', 'connection', 'mailbox_mapping', 'share_grant', 'person', 'tenant_member',
      'mapping_link', 'person_link', 'gift', 'person_granted_connection', 'audit_log',
    ]) {
      all[table] = await rows(dir, `SELECT * FROM ${table} AS t ORDER BY t::text`);
    }
    return all;
  };

  it(
    'writes one file into the copy, readable by the owner alone, sending only SELECTs and changing nothing',
    async () => {
      const before = await rows(afterDb, 'SELECT (SELECT count(*) FROM tenant) AS t, (SELECT count(*) FROM connection) AS c');
      const { s, r, written, sql } = since();
      expect(r.status, r.out).toBe(0);
      expect(written, filesIn(s.dir).join('\n')).toHaveLength(1);
      expect(mode(join(s.dir, written[0]!))).toBe('600');
      expect(r.out).toContain(written[0]!);
      for (const statement of sqlSent(s).split('-- (end of one psql call)').map((x) => x.trim()).filter(Boolean)) {
        expect(statement, 'since sent something that is not a SELECT').toMatch(/^SELECT\b/i);
        expect(statement).not.toMatch(/\b(UPDATE|INSERT|DELETE|DROP|TRUNCATE|ALTER|CREATE)\b/i);
      }
      expect(await rows(afterDb, 'SELECT (SELECT count(*) FROM tenant) AS t, (SELECT count(*) FROM connection) AS c')).toEqual(before);
      // Ids and dates, never a credential, a name or an address.
      for (const secret of ['v1:', 'anna@example.test', 'Trimmed since', 'Withdraws since', 'Anna', 'Cleo', 'erin@example.test', 'Holidays', 'soverin', 'Starts over', 'Fenna', 'fenna@']) {
        expect(sql).not.toContain(secret);
        expect(r.out).not.toContain(secret);
      }
    },
    PGLITE_CASE_MS,
  );

  it(
    'applied to the restored database, it erases, closes, reopens and deletes again what was erased, closed, reopened and deleted after the copy',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      const dir = restored();
      const printed = await withDbAt(dir, async (db) => {
        const results = (await db.exec(sql)) as Array<{ rows: Array<Record<string, unknown>> }>;
        return results.flatMap((x) => x.rows.map((row) => Object.values(row).join('|')));
      });
      const after = async (q: string) => rows(afterDb, q);
      const now = async (q: string) => rows(dir, q);

      // Closed after the copy: closed, with the dates it was given.
      expect(await now(`SELECT status FROM tenant WHERE id = '${T.closed}'`)).toEqual([{ status: 'closed' }]);
      const closure = `SELECT closed_at, purge_after, closed_by FROM tenant_closure WHERE tenant_id = '${T.closed}'`;
      expect(await now(closure)).toEqual(await after(closure));
      // Reopened after it: open, and nothing scheduled.
      expect(await now(`SELECT status FROM tenant WHERE id = '${T.reopened}'`)).toEqual([{ status: 'active' }]);
      expect(await now(`SELECT tenant_id FROM tenant_closure WHERE tenant_id = '${T.reopened}'`)).toEqual([]);
      // Erased after it: back in the restored database, so closed and due now,
      // which the hourly purge's own query picks up.
      expect(await now(`SELECT status FROM tenant WHERE id = '${T.erased}'`)).toEqual([{ status: 'closed' }]);
      expect(
        await now(`SELECT t.id FROM tenant t JOIN tenant_closure c ON c.tenant_id = t.id
                    WHERE t.status = 'closed' AND c.purge_after <= now() ORDER BY t.id`),
      ).toEqual([{ id: T.erased }, { id: T.due }]);
      // Its closure keeps the time of the request that stood, not of the one a
      // reopen withdrew before it.
      expect(
        (await now(`SELECT closed_at FROM tenant_closure WHERE tenant_id = '${T.erased}'`))[0]?.closed_at,
        'the closure took the time of a withdrawn request',
      ).toEqual((await after(`SELECT requested_at FROM erasure_record WHERE id = '${E.erased}'`))[0]?.requested_at);
      // The erasure records exactly as they are now: nothing deletes one. The
      // request withdrawn after the copy is withdrawn again, at its time.
      const records = 'SELECT * FROM erasure_record ORDER BY id';
      expect(await now(records)).toEqual(await after(records));
      // Every column of the record is one the file carries: the Moneybird
      // numbers of the copies an erasure deleted (managed 0054) were not.
      const columns = (await now(
        `SELECT column_name FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'erasure_record' ORDER BY column_name`,
      )).map((c) => String(c.column_name));
      const carried = new Set(
        [...sql.matchAll(/INSERT INTO erasure_record \(([^)]*)\)/g)].flatMap((m) => m[1]!.split(',').map((c) => c.trim())),
      );
      expect(columns.filter((c) => !carried.has(c)), 'a column of the erasure record the rollback does not carry').toEqual([]);
      expect(await now(`SELECT invoice_numbers FROM erasure_record WHERE id = '${E.erased}'`)).toEqual([
        { invoice_numbers: ['2026-0007'] },
      ]);
      const reopenedRequest = `SELECT window_days, withdrawn_at FROM erasure_record WHERE id = '${E.reopened}'`;
      expect((await now(reopenedRequest))[0]?.withdrawn_at, 'a request withdrawn after the copy came back standing').toBeTruthy();
      expect(await now(reopenedRequest)).toEqual(await after(reopenedRequest));
      // Deleted after it, deleted again: the connection and its credential, the
      // migration, the person, the membership; a withdrawn grant's token gone.
      expect(await now(`SELECT id FROM connection WHERE tenant_id = '${T.trimmed}' ORDER BY id`)).toEqual([{ id: C.kept }]);
      expect(await now(`SELECT id FROM mailbox_mapping WHERE tenant_id = '${T.trimmed}' ORDER BY id`)).toEqual([
        { id: M.withdrawn },
        { id: M.kept },
      ]);
      const grant = `SELECT source_secret_ref, grant_withdrawn_at, source_grant_permission, source_granted_at FROM mailbox_mapping WHERE id = '${M.withdrawn}'`;
      expect(await now(grant)).toEqual(await after(grant));
      // What the sign-in recorded went with its token, here as in live (ledger
      // 0080's trigger): the copy held both, and the file names neither.
      expect((await now(grant))[0]).toMatchObject({
        source_secret_ref: null,
        source_grant_permission: null,
        source_granted_at: null,
      });
      // The migration deleted again takes its sharing list with it, as its
      // delete did (privacy §9, privacy-sharing-list (b)); the migrations kept
      // keep theirs.
      const lists = `SELECT mapping_id, grant_hash FROM share_grant WHERE tenant_id = '${T.trimmed}' ORDER BY grant_hash`;
      expect(await now(lists), 'the sharing lists after the rollback are not those of the migrations still here').toEqual([
        { mapping_id: M.kept, grant_hash: 'kept-1' },
        { mapping_id: M.withdrawn, grant_hash: 'withdrawn-1' },
      ]);
      expect(await now(lists)).toEqual(await after(lists));
      expect(await now(`SELECT id FROM person WHERE tenant_id = '${T.trimmed}'`)).toEqual([{ id: P.kept }]);
      expect(await now(`SELECT user_id FROM tenant_member WHERE tenant_id = '${T.trimmed}'`)).toEqual([{ user_id: '100001' }]);
      // Untouched: what did not change, and what the restore took back (new since).
      expect(await now(`SELECT status FROM tenant WHERE id = '${T.kept}'`)).toEqual([{ status: 'active' }]);
      expect(await now(`SELECT id FROM tenant WHERE id = '${T.newer}'`)).toEqual([]);
      // The sign-in accounts to remove again once the purge has run: the
      // erased organisation's member, and the member removed after the copy.
      const commands = printed.filter((l) => l.includes('idp-strays.sh'));
      expect(commands.sort()).toEqual([
        './deploy/compose/idp-strays.sh --subject 100002 --remove',
        './deploy/compose/idp-strays.sh --subject 100003 --remove',
      ]);
    },
    PGLITE_CASE_MS,
  );

  // Withdrawn after the copy, and back with it until 2026-12-24: a link worked again until it
  // expired, a recommendation let somebody in again, and a password was stored and used again.
  it(
    'a link and a recommendation withdrawn after the copy are withdrawn again, and one that stands still works',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      const dir = restored();
      const withdrawn = `
        SELECT 'a migration''s link' AS what, id, revoked_at, NULL AS by FROM mapping_link
        UNION ALL SELECT 'a person''s link', id, revoked_at, NULL FROM person_link
        UNION ALL SELECT 'a recommendation', id, revoked_at, revoked_by FROM gift ORDER BY 2`;
      const standing = (all: Array<Record<string, unknown>>) => all.filter((x) => x.revoked_at === null).map((x) => x.id);
      expect(standing(await rows(dir, withdrawn)), 'the fixture no longer holds the withdrawals this is about').toEqual([
        L.withdrawn, L.standing, PL.withdrawn, PL.progress, PL.standing, G.withdrawn, G.standing,
      ]);
      await withDbAt(dir, (db) => db.exec(sql));
      expect(standing(await rows(dir, withdrawn)), 'withdrawn after the copy, and works again after the way back').toEqual([
        L.standing, PL.standing, G.standing,
      ]);
      // Each at its own time, and a recommendation with who took it back.
      expect(await rows(dir, withdrawn)).toEqual(await rows(afterDb, withdrawn));
    },
    PGLITE_CASE_MS,
  );

  it(
    'a password removed on a link after the copy is gone again, whatever came after it, and the migrations into that account wait for a new link',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      const dir = restored();
      const accounts = async (): Promise<Record<string, unknown>> =>
        Object.fromEntries(
          (await rows(dir, `SELECT display_name, secret_ref, status FROM connection WHERE tenant_id = '${T.links}' AND role = 'target'`)).map((c) => [
            String(c.display_name),
            [c.secret_ref, c.status],
          ]),
        );
      const asTheCopyHoldsThem = Object.fromEntries(DESTINATIONS.map((d) => [d, [`v1:the-password-of-${d}`, 'connected']]));
      expect(await accounts(), 'the fixture no longer holds the passwords this is about').toEqual(asTheCopyHoldsThem);

      await withDbAt(dir, (db) => db.exec(sql));
      expect(await accounts()).toEqual({
        ...asTheCopyHoldsThem,
        ...Object.fromEntries(TAKEN_BACK.map((d) => [d, [null, 'error']])),
      });
      // Whose the others are is as the copy holds it. Anna's went with her, as when she was deleted.
      expect(await rows(dir, 'SELECT connection_id, person_id FROM person_granted_connection ORDER BY connection_id')).toEqual([
        { connection_id: D.standing, person_id: WHO.bob },
        { connection_id: D.replaced, person_id: WHO.bob },
      ]);

      // Nothing is written to an account whose password was removed, since the moment it was, and
      // the pages say it is the destination's (`readWhatStopped` in apps/api reads the audit row).
      const held = `
        SELECT m.id, m.grant_withdrawn_at, m.source_secret_ref,
               (SELECT a.detail ->> 'role' FROM audit_log a
                 WHERE a.action = 'mapping.grant_withdrawn' AND a.detail ->> 'mappingId' = m.id::text AND a.at >= m.grant_withdrawn_at
                 ORDER BY a.at DESC LIMIT 1) AS what
          FROM mailbox_mapping m WHERE m.tenant_id = '${T.links}' AND m.target_mailbox_id IS NOT NULL ORDER BY m.id`;
      const removedAt = new Map(
        (
          await rows(
            afterDb,
            `SELECT detail ->> 'mappingId' AS id, max(at) AS at FROM audit_log WHERE action = 'mapping.grant_withdrawn' GROUP BY 1`,
          )
        ).map((x) => [x.id, x.at]),
      );
      expect(await rows(dir, held)).toEqual(
        DESTINATIONS.filter((d) => !NO_MIGRATION.includes(d)).map((d) => ({
          id: migrationInto(d),
          grant_withdrawn_at: TAKEN_BACK.includes(d) ? removedAt.get(migrationInto(d)) : null,
          source_secret_ref: 'v1:a-token-that-stands',
          what: TAKEN_BACK.includes(d) ? 'target' : null,
        })),
      );
    },
    PGLITE_CASE_MS,
  );

  // The access that was given again is lost with the rollback, and the copy holds the one that was
  // taken back. That one may still work: a password does, and so does a sign-in whose provider was
  // not reached to end it.
  it(
    'access to an old account withdrawn after the copy is gone again when it was given again since, and one given again before the copy stands',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      const dir = restored();
      const access = `SELECT id, source_secret_ref, grant_withdrawn_at IS NOT NULL AS held FROM mailbox_mapping WHERE id IN ('${AGAIN.since}', '${AGAIN.before}') ORDER BY id`;
      expect(await rows(dir, access), 'the fixture no longer holds the access this is about').toEqual([
        { id: AGAIN.since, source_secret_ref: 'v1:the-access-taken-back-since', held: false },
        { id: AGAIN.before, source_secret_ref: 'v1:the-access-given-again-before-the-copy', held: false },
      ]);
      await withDbAt(dir, (db) => db.exec(sql));
      expect(await rows(dir, access)).toEqual([
        { id: AGAIN.since, source_secret_ref: null, held: true },
        { id: AGAIN.before, source_secret_ref: 'v1:the-access-given-again-before-the-copy', held: false },
      ]);
      const [held] = await rows(dir, `SELECT grant_withdrawn_at AS at FROM mailbox_mapping WHERE id = '${AGAIN.since}'`);
      const [withdrawn] = await rows(
        afterDb,
        `SELECT max(at) AS at FROM audit_log WHERE action = 'mapping.grant_withdrawn' AND detail ->> 'mappingId' = '${AGAIN.since}'`,
      );
      expect(held, 'held from the moment it was withdrawn').toEqual(withdrawn);
    },
    PGLITE_CASE_MS,
  );

  // Its copies are gone from the new account, and the copy's books say that they are there. No pass puts them back, and the page calls them copied
  // (workplan 0190 T10; `the-books-of-before-a-start-over-put-back.unit.test.ts`, core).
  it(
    'names each migration that started over after the copy, with the copies that its books have, before the restore and after it, and pauses it',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      const told = r.out.split('\n').filter((line) => /copies confirmed/.test(line)).map((line) => line.replace(/^\[copy-before-update\]\s+/, ''));
      expect(told).toEqual([`${S.twice}, 1204 copies confirmed`, `${S.paused}, 7 copies confirmed`, `${S.wereGone}, 0 copies confirmed`]);
      expect(r.out).toContain('3 migration(s) started over after the copy.');
      expect(r.out).toContain('"A migration that started over since the copy"');

      const dir = restored();
      const states = async () =>
        Object.fromEntries((await rows(dir, `SELECT id, status FROM mailbox_mapping WHERE tenant_id = '${T.startsOver}'`)).map((m) => [m.id, m.status]));
      const asTheCopyHasThem = {
        [S.twice]: 'active', [S.paused]: 'paused', [S.wereGone]: 'active', [S.deleted]: 'active', [S.asked]: 'active', [S.before]: 'active', [S.stopped]: 'paused',
      };
      expect(await states(), 'the fixture no longer holds the migrations this is about').toEqual(asTheCopyHasThem);
      const printed = await withDbAt(dir, async (db) => {
        const results = (await db.exec(sql)) as Array<{ rows: Array<Record<string, unknown>> }>;
        return results.flatMap((x) => x.rows.map((row) => Object.values(row).join('|')));
      });
      const { [S.deleted]: _deletedAgain, ...stillThere } = asTheCopyHasThem;
      expect(await states()).toEqual({ ...stillThere, [S.twice]: 'paused', [S.wereGone]: 'paused' });
      expect(printed.filter((line) => /^since: migration \S+ started over/.test(line))).toEqual(
        [[S.twice, 1204], [S.paused, 7], [S.wereGone, 0]].map(([id, n]) => `since: migration ${id} started over after the copy, and its owner confirmed ${n} copies. It is paused.`),
      );
      // Who looks in the log reads what paused it, and its page since when.
      expect(await rows(dir, `SELECT actor, detail FROM audit_log WHERE action = 'mapping.status' ORDER BY detail->>'mappingId'`)).toEqual(
        [S.twice, S.wereGone].map((mappingId) => ({
          actor: 'the rollback from the copy before an update',
          detail: { mappingId, from: 'active', to: 'paused', via: 'start_over' },
        })),
      );
    },
    PGLITE_CASE_MS,
  );

  it(
    'stops again what was stopped after the copy, for in the copy it goes on by itself, and names it',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain('1 migration(s) were starting over when the copy was taken');
      expect(r.out).toContain(`${S.stopped}, stopped after the copy`);
      const dir = restored();
      const order = async () => JSON.parse(String((await rows(dir, `SELECT cursor_value FROM cursor WHERE mapping_id = '${S.stopped}' AND folder_path = E'\\x01start-over-ordered'`))[0]!.cursor_value)) as Record<string, unknown>;
      /** What it asks of the next run, as that one asks it. The sync tick goes by the same. */
      const asks = async () => {
        const kept = new Map((await rows(dir, `SELECT folder_path, cursor_value FROM cursor WHERE mapping_id = '${S.stopped}'`)).map((row) => [String(row.folder_path), { value: String(row.cursor_value) }]));
        const cursors = { get: async (_tenant: unknown, _mapping: unknown, key: string) => kept.get(key) } as unknown as StartOverOf['cursors'];
        return startOverAsksOfAPass({ cursors, tenantId: T.startsOver as StartOverOf['tenantId'], mappingId: S.stopped as StartOverOf['mappingId'] });
      };
      expect([await order(), await asks()], 'the fixture no longer holds an order that goes on').toEqual([AN_ORDER, 'removal']);
      for (const time of ['the first time', 'and once more']) {
        const printed = await withDbAt(dir, async (db) => ((await db.exec(sql)) as Array<{ rows: Array<Record<string, unknown>> }>).flatMap((x) => x.rows.map((row) => Object.values(row).join('|'))));
        expect(printed.filter((line) => line.includes(S.stopped)), time).toEqual([`since: migration ${S.stopped} was starting over when the copy was taken, and was stopped after it. It is stopped again, and stays paused.`]);
        expect(await asks(), time).toBeUndefined();
      }
      const [{ at }] = (await rows(afterDb, `SELECT at FROM audit_log WHERE action = 'start_over.stopped'`)) as [{ at: Date }];
      expect(await order()).toEqual({ ...AN_ORDER, stoppedAt: at.toISOString() });
      expect(await rows(dir, `SELECT cursor_value FROM cursor WHERE mapping_id = '${S.stopped}' AND folder_path = 'INBOX'`)).toEqual([{ cursor_value: 'where its listing ended, and no JSON' }]);
    },
    PGLITE_CASE_MS,
  );

  it(
    'and says nothing of it where none did',
    async () => {
      const s = stage();
      plantCopy(s, 3 * HOUR);
      const r = run(s, ['since'], { STUB_PGLITE: copyDb });
      expect(r.status, r.out).toBe(0);
      expect(r.out).not.toContain('started over');
      const dir = restored();
      await withDbAt(dir, (db) => db.exec(readFileSync(join(s.dir, filesIn(s.dir).find((f) => f.startsWith('since-the-copy-'))!), 'utf8')));
      expect(await rows(dir, `SELECT count(*)::int AS n FROM audit_log WHERE action = 'mapping.status'`)).toEqual([{ n: 0 }]);
    },
    PGLITE_CASE_MS,
  );

  it(
    'each receipt as it is now, whenever it was opened and completed, and the file applied twice leaves the same rows',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      const dir = restored();
      const receipts = 'SELECT id, requested_at, withdrawn_at, purged_at, purged_counts, invoice_numbers FROM erasure_record ORDER BY id';
      // The copy's: `gone` completed before it, `due` still open, `closed` and `erased` not asked for yet.
      expect(
        (await rows(dir, receipts)).map((x) => [x.id, x.purged_at !== null]),
        'the fixture no longer holds the receipts this is about',
      ).toEqual([
        [E.reopened, false],
        [E.gone, true],
        [E.due, false],
      ]);
      await withDbAt(dir, (db) => db.exec(sql));
      const once = await everyTable(dir);
      expect(await rows(dir, receipts)).toEqual(await rows(afterDb, receipts));
      expect((await rows(dir, receipts)).map((x) => [x.id, x.purged_at !== null])).toEqual([
        [E.reopened, false],
        [E.closed, false],
        [E.erased, true],
        [E.erasedEarlier, false],
        [E.gone, true],
        [E.due, true],
      ]);
      // Now `erased` and `due` are completed receipts here too, as `gone` was.
      await withDbAt(dir, (db) => db.exec(sql));
      expect(await everyTable(dir), 'the second time changed something').toEqual(once);
    },
    PGLITE_CASE_MS,
  );

  // Nothing but psql reads the file, so what has to go on taking one that an earlier release wrote
  // is the database. This is alpha.42's, as its script wrote it of the rows above, before it knew
  // of links and passwords.
  it(
    'a file that an earlier release wrote still goes through a restored database, and twice leaves the same rows',
    async () => {
      const older = readFileSync(join(REPO_ROOT, 'scripts', 'fixtures', 'since-the-copy', 'written-by-alpha-42.sql'), 'utf8');
      const dir = restored();
      await withDbAt(dir, (db) => db.exec(older));
      expect(await rows(dir, `SELECT id, status FROM tenant WHERE id IN ('${T.closed}', '${T.reopened}', '${T.erased}') ORDER BY id`)).toEqual([
        { id: T.closed, status: 'closed' },
        { id: T.reopened, status: 'active' },
        { id: T.erased, status: 'closed' },
      ]);
      expect(
        await rows(
          dir,
          `SELECT source_secret_ref, source_grant_permission, source_granted_at FROM mailbox_mapping WHERE id = '${M.withdrawn}'`,
        ),
      ).toEqual([{ source_secret_ref: null, source_grant_permission: null, source_granted_at: null }]);
      const once = await everyTable(dir);
      await withDbAt(dir, (db) => db.exec(older));
      expect(await everyTable(dir), 'the second time changed something').toEqual(once);
    },
    PGLITE_CASE_MS,
  );

  // A migration that makes the database refuse a write is not written with
  // the rollback in mind: managed 0074 stopped this file, and nothing said so
  // until a copy held a completed receipt. So every trigger that this file's
  // writes can meet is named here, those of the tables its deletes cascade to
  // included. A new one fails this: give the fixture above a row that meets
  // it, see the file still go through, and then add its name.
  it(
    'every trigger its writes can meet is one the rows here met: a new one fails this until they do',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      const names = [...sql.matchAll(/^\s*(?:INSERT INTO|UPDATE|DELETE FROM)\s+([a-z_]+)/gm)].map((m) => m[1]!);
      const written = [...new Set(names)].filter((n) => !n.startsWith('since_')).sort();
      expect(written).toEqual([
        'audit_log',
        'connection',
        'cursor',
        'erasure_record',
        'gift',
        'mailbox_mapping',
        'mapping_link',
        'person',
        'person_granted_connection',
        'person_link',
        'share_grant',
        'tenant',
        'tenant_closure',
        'tenant_member',
      ]);
      const list = written.map((n) => `'${n}'`).join(', ');
      const triggers = await rows(
        copyDb,
        `WITH RECURSIVE met AS (
           SELECT c.oid, c.relname <> 'tenant' AS deleted FROM pg_class c
            WHERE c.relnamespace = 'public'::regnamespace AND c.relname IN (${list})
           UNION
           SELECT f.conrelid, f.confdeltype = 'c' FROM pg_constraint f JOIN met ON met.oid = f.confrelid
            WHERE f.contype = 'f' AND met.deleted AND f.confdeltype IN ('c', 'n', 'd')
         )
         SELECT DISTINCT t.tgrelid::regclass::text || '.' || t.tgname AS name
           FROM pg_trigger t JOIN met ON met.oid = t.tgrelid
          WHERE NOT t.tgisinternal ORDER BY 1`,
      );
      expect(triggers.map((t) => t.name)).toEqual([
        'erasure_record.erasure_record_kept_as_written',
        // Met by the grant withdrawn since the copy, which holds what its sign-in recorded.
        'mailbox_mapping.trg_mailbox_mapping_grant_facts_follow_the_token',
        'mailbox_mapping.trg_mailbox_mapping_test_marker_written_once',
      ]);
    },
    PGLITE_CASE_MS,
  );

  // A copy taken before managed 0070 has no `withdrawn_at`. The rollback from
  // alpha.26's deploy restores one (0006 §X, RSK-01 F11's second edge left
  // open): there, a withdrawal made after the copy is marked as a reopen
  // marked it before 0070, with a window of -1, which 0070's purge reads as
  // withdrawn once the release that holds it is deployed again.
  const before0070 = (dir: string, withdrawals = '') =>
    withDbAt(dir, (db) => db.exec(`${withdrawals} ALTER TABLE erasure_record DROP COLUMN withdrawn_at;`));

  it(
    'applied to a database restored from before managed 0070, it marks a request withdrawn after the copy with the window of -1 a reopen wrote then',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      const dir = restored();
      await before0070(dir);
      await withDbAt(dir, (db) => db.exec(sql));
      const now = async (q: string) => rows(dir, q);

      const withdrawn = `SELECT id, window_days FROM erasure_record WHERE id IN ('${E.reopened}', '${E.erasedEarlier}') ORDER BY id`;
      expect(await now(withdrawn), 'a withdrawn request came back standing').toEqual([
        { id: E.reopened, window_days: -1 },
        { id: E.erasedEarlier, window_days: -1 },
      ]);
      // The others as they are now, but for the column this database lacks.
      const others = `SELECT id, tenant_ref, requested_at, window_days, backup_retention_days, backups_expire_at, purged_at,
                             retained_invoice_ids, invoice_numbers, revocations, purged_counts, created_at
                        FROM erasure_record WHERE id NOT IN ('${E.reopened}', '${E.erasedEarlier}') ORDER BY id`;
      expect(await now(others)).toEqual(await rows(afterDb, others));
    },
    PGLITE_CASE_MS,
  );

  it(
    'read from a database before managed 0070, it writes what that one holds, a withdrawal as its window of -1, and the restore keeps it',
    async () => {
      const afterOld = join(tempDir('since-after-before-0070-'), 'pg');
      cpSync(afterDb, afterOld, { recursive: true });
      await before0070(afterOld, 'UPDATE erasure_record SET window_days = -1 WHERE withdrawn_at IS NOT NULL;');
      const s = stage();
      plantCopy(s, 3 * HOUR);
      const r = run(s, ['since'], { STUB_PGLITE: afterOld });
      expect(r.status, r.out).toBe(0);
      const written = filesIn(s.dir).filter((f) => /^since-the-copy-\d{8}T\d{6}Z\.sql$/.test(f));
      expect(written).toHaveLength(1);
      const dir = restored();
      await before0070(dir);
      await withDbAt(dir, (db) => db.exec(readFileSync(join(s.dir, written[0]!), 'utf8')));
      const records = 'SELECT * FROM erasure_record ORDER BY id';
      expect(await rows(dir, records)).toEqual(await rows(afterOld, records));
      expect(await rows(dir, `SELECT window_days FROM erasure_record WHERE id = '${E.reopened}'`)).toEqual([
        { window_days: -1 },
      ]);
    },
    PGLITE_CASE_MS,
  );

  // The table of who connected which destination is managed 0064's, and the recommendations' 0065's:
  // a copy, or a database an update never reached, may be from before either.
  const before0064 = (dir: string) => withDbAt(dir, (db) => db.exec('DROP TABLE gift CASCADE; DROP TABLE person_granted_connection CASCADE;'));

  it(
    'read from, or applied to, a database from before managed 0064, it withdraws the links again and leaves the rest as it is',
    async () => {
      const afterOld = join(tempDir('since-after-before-0064-'), 'pg');
      cpSync(afterDb, afterOld, { recursive: true });
      await before0064(afterOld);
      const s = stage();
      plantCopy(s, 3 * HOUR);
      const r = run(s, ['since'], { STUB_PGLITE: afterOld });
      expect(r.status, r.out).toBe(0);
      const written = filesIn(s.dir).filter((f) => /^since-the-copy-\d{8}T\d{6}Z\.sql$/.test(f));
      expect(written).toHaveLength(1);
      const fromTheOld = readFileSync(join(s.dir, written[0]!), 'utf8');
      const standing = `SELECT id FROM person_link WHERE revoked_at IS NULL UNION ALL SELECT id FROM mapping_link WHERE revoked_at IS NULL ORDER BY 1`;
      const passwords = `SELECT count(*)::int AS n FROM connection WHERE tenant_id = '${T.links}' AND secret_ref LIKE 'v1:the-password-of-%'`;

      // It did not ask who connected which, so it takes no password back.
      const newer = restored();
      await withDbAt(newer, (db) => db.exec(fromTheOld));
      expect(await rows(newer, standing)).toEqual([{ id: L.standing }, { id: PL.standing }]);
      expect(await rows(newer, passwords)).toEqual([{ n: DESTINATIONS.length }]);

      // And today's, applied to a copy that has neither table.
      const { sql } = since();
      const older = restored();
      await before0064(older);
      await withDbAt(older, (db) => db.exec(sql));
      expect(await rows(older, standing)).toEqual([{ id: L.standing }, { id: PL.standing }]);
      expect(await rows(older, passwords)).toEqual([{ n: DESTINATIONS.length }]);
    },
    PGLITE_CASE_MS,
  );

  it(
    'applied to a database older than managed 0054, it says so, and changes nothing',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      const dir = restored();
      await withDbAt(dir, (db) => db.exec('ALTER TABLE erasure_record DROP COLUMN invoice_numbers CASCADE;'));
      const before = await rows(dir, 'SELECT * FROM erasure_record ORDER BY id');
      await expect(withDbAt(dir, (db) => db.exec(sql))).rejects.toThrow(/older than managed migration 0054/);
      expect(await rows(dir, 'SELECT * FROM erasure_record ORDER BY id')).toEqual(before);
      expect(await rows(dir, `SELECT status FROM tenant WHERE id = '${T.closed}'`)).toEqual([{ status: 'active' }]);
    },
    PGLITE_CASE_MS,
  );

  it(
    'applied to a database none of whose organisations it lists, it stops, and changes nothing',
    async () => {
      const { r, sql } = since();
      expect(r.status, r.out).toBe(0);
      const other = join(tempDir('since-other-'), 'pg');
      const driver = pgliteDriver({ dataDir: other, engine: POSTGRESQL_18 });
      await runMigrations({ driver, logger: () => {} });
      await runManagedMigrations({ driver, logger: () => {} });
      await driver.end();
      await withDbAt(other, (db) => db.exec(`INSERT INTO tenant (id, name) VALUES ('${ID(99)}', 'Another stack''s')`));
      await expect(withDbAt(other, (db) => db.exec(sql))).rejects.toThrow(/not the database the copy was taken from/);
      expect(await rows(other, `SELECT status FROM tenant`)).toEqual([{ status: 'active' }]);
      expect(await rows(other, `SELECT count(*)::int AS n FROM tenant_closure`)).toEqual([{ n: 0 }]);
    },
    PGLITE_CASE_MS,
  );

  it('refuses without a copy, on a database it cannot read, and as a role row security binds; writes nothing', () => {
    const none = stage();
    const r0 = run(none, ['since'], { STUB_PSQL_ANSWER: 'yes\n' });
    expect(r0.status, r0.out).toBe(1);
    expect(r0.out).toMatch(/no copy/i);
    // The row-security case answers every question with a row of the shape a
    // part expects, so that only the superuser check can refuse it.
    const aRow = `  ('${ID(1)}'::uuid, 'active', NULL::timestamptz, NULL::timestamptz, NULL)\n`;
    for (const [extra, why] of [
      [{ STUB_PSQL_FAIL: '1' }, /could not be read/],
      [{ STUB_PSQL_ANSWER: aRow }, /superuser/],
    ] as const) {
      const s = stage();
      const planted = plantCopy(s, HOUR);
      const r = run(s, ['since'], extra);
      expect(r.status, r.out).toBe(1);
      expect(r.out).toMatch(why);
      expect(filesIn(s.dir)).toEqual(planted);
    }
    const ota = stage(OTA_ENV);
    const r1 = run(ota, ['since']);
    expect(r1.status, r1.out).toBe(1);
    expect(calls(ota)).toEqual([]);
  });
});

// ===========================================================================
// The way back, written down
// ===========================================================================

describe('the way back is written down where the operator looks', () => {
  // The workplan says it too, but a workplan is not on a path CI runs the
  // tests for (a-doc-a-test-reads-that-ci-skipped), so it is not read here.
  it("the runbook's Backup & restore says what the copy is, how it goes, and how to roll back from it by day 6", () => {
    const runbook = readFileSync(join(REPO_ROOT, 'docs', 'operator-runbook.md'), 'utf8');
    const start = runbook.indexOf('### The copy before an update');
    expect(start, 'docs/operator-runbook.md has no section "The copy before an update"').toBeGreaterThan(-1);
    const section = runbook.slice(start, runbook.indexOf('\n## ', start));
    for (const words of [
      '~/.persistent/ownpace-live/copy-before-update',
      './deploy/compose/copy-before-update.sh delete',
      'day 6',
      './deploy/compose/copy-before-update.sh since',
      '--clean --if-exists --create',
      'since-the-copy-<stamp>.sql',
      './deploy/compose/deploy-live.sh',
      'idp-strays.sh',
    ]) {
      expect(section, `the section does not say ${words}`).toContain(words);
    }
    // Nothing restores the task runner's database since alpha.18 (0167 T9).
    expect(section, 'the section still restores the task runner\'s database').not.toContain('trigger-version.sh restore');
    // The erasures after the copy are done again BEFORE the stack comes back:
    // since is written before the restore, and applied before the deploy.
    const at = (w: string) => section.indexOf(w);
    expect(at('copy-before-update.sh since')).toBeLessThan(at('--clean --if-exists --create'));
    expect(at('since-the-copy-<stamp>.sql')).toBeLessThan(at('./deploy/compose/deploy-live.sh'));
  });

  // A rollback undoes what testers did after the copy, and nothing told them
  // (2026-12-23). The list of whom to tell is read before the restore, which
  // takes who came in since out of the database.
  it('its last step tells the testers what was undone, with the mail in both languages, and the list is written down before the restore', () => {
    const runbook = readFileSync(join(REPO_ROOT, 'docs', 'operator-runbook.md'), 'utf8');
    const start = runbook.indexOf('### The copy before an update');
    const section = runbook.slice(start, runbook.indexOf('\n## ', start));
    const at = (w: string): number => {
      const i = section.indexOf(w);
      expect(i, `the section does not say ${w}`).toBeGreaterThan(-1);
      return i;
    };
    expect(at('./deploy/compose/operator.sh testers')).toBeLessThan(at('--clean --if-exists --create'));
    expect(at('**Lift the hold')).toBeLessThan(at('**Tell the testers what was undone**'));
    // The copy does not know a hold put on one organisation after it (2026-12-24): read where the app
    // still runs, and put back before everybody's hold comes off.
    expect(at('Write down each organisation marked *Held* on Support')).toBeLessThan(at('**Stop everything that connects'));
    expect(at('**Put the holds on single organisations**')).toBeLessThan(at('**Lift the hold'));
    expect(at('(#the-mail-after-a-rollback)')).toBeLessThan(at('#### The mail after a rollback'));

    const mails = section.slice(at('#### The mail after a rollback'));
    const [dutch, english] = mails.split('**In English:**');
    expect(dutch, 'Dutch first').toContain('**Onderwerp:**');
    expect(english).toContain('**Subject:**');
    // From when to when, and that nothing was removed at either provider.
    for (const words of ['[eerste tijd]', '[tweede tijd]', 'Bij uw oude en uw nieuwe aanbieder is daarbij niets verwijderd']) {
      expect(dutch!.replace(/\n> /g, ' ')).toContain(words);
    }
    for (const words of ['[first time]', '[second time]', 'Nothing was removed by this at your old provider or at your new one']) {
      expect(english!.replace(/\n> /g, ' ')).toContain(words);
    }
    // What is not undone, because step 6 does it again (2026-12-24: until then the mail asked them
    // to withdraw their links again).
    for (const words of ['Wat u hebt verwijderd, blijft verwijderd', 'wat is ingetrokken, blijft ingetrokken']) {
      expect(dutch!.replace(/\n> /g, ' ')).toContain(words);
    }
    for (const words of ['What you deleted stays deleted', 'what was withdrawn stays withdrawn']) {
      expect(english!.replace(/\n> /g, ' ')).toContain(words);
    }
    // The same things to look at in both, and formal Dutch.
    const looks = (mail: string) => mail.split('\n').filter((l) => l.startsWith('> - ')).length;
    expect(looks(dutch!)).toBeGreaterThan(3);
    expect(looks(english!)).toBe(looks(dutch!));
    expect(dutch).not.toMatch(/\b(je|jij|jou|jouw)\b/i);
  });

  // The one thing that a rollback leaves worse than it was (workplan 0190 T10, 2027-01-02): its books say that everything is copied, and the
  // new account is empty. The mail told its owner that what had been copied is still there.
  it('and of a migration that started over since the copy: what the command names, what to do with it, and no mail that says its copies are there', () => {
    const runbook = readFileSync(join(REPO_ROOT, 'docs', 'operator-runbook.md'), 'utf8');
    const section = runbook.slice(runbook.indexOf('### The copy before an update'), runbook.indexOf('\n## ', runbook.indexOf('### The copy before an update')));
    const heading = 'A migration that started over since the copy';
    // Its help, the file that it writes and what it prints all send whoever reads them there.
    const command = readFileSync(join(COMPOSE_DIR, SCRIPT), 'utf8').replace(/\n(#|--)\s+/g, ' ');
    expect(command.split(heading)).toHaveLength(4);
    // And it is said before anything is restored.
    const link = `(#${heading.toLowerCase().replace(/ /g, '-')})`;
    const at = (w: string): number => {
      expect(section, `the section does not say ${w}`).toContain(w);
      return section.indexOf(w);
    };
    expect(at('**It names each migration that started over after the copy**')).toBeGreaterThan(at('4. **Write down what changed since the copy**'));
    expect(section.indexOf(link, at('4. **Write down what changed since the copy**'))).toBeLessThan(at('5. **The app\'s database**'));
    const what = section.slice(at(`#### ${heading}`), at('#### The mail after a rollback')).replace(/\s+/g, ' ');
    // A release that has the button, and one that has not: there it waits, or is made anew.
    for (const words of ['presses it once more', 'Leave the migration paused', 'does not switch over', 'They delete the migration and make it again', 'empty its bin first', 'counts for their plan once more']) {
      expect(what, `what to do with it does not say: ${words}`).toContain(words);
    }

    const [dutch, english] = section.slice(at('#### The mail after a rollback')).split('**In English:**').map((mail) => mail.replace(/\n>/g, ' ').replace(/ +/g, ' '));
    for (const [mail, stillThere, except, button, point, paused, goOn] of [
      [dutch!, /Wat al was gemigreerd, staat er nog/, ', behalve wat u zelf met *Begin opnieuw* hebt laten weghalen.', STRINGS.nl['startOver.open'], '- **Een migratie die u opnieuw hebt laten beginnen**:', 'gepauzeerd. Laat dat zo, stap nog niet over en houd uw oude account.', 'Uw migraties gaan vanzelf verder, behalve een migratie die u opnieuw hebt laten beginnen.'],
      [english!, /What had already been copied is still there/, ', except what you had taken out yourself with *Start over*.', STRINGS.en['startOver.open'], '- **A migration that you had start over**:', 'paused that migration. Leave it like that, do not switch over yet, and keep your old account.', 'Your migrations carry on by themselves, except a migration that you had start over.'],
    ] as const) {
      const said = stillThere.exec(mail);
      expect(mail.slice(said!.index + said![0].length), 'what was copied is there, whatever somebody had taken out').toMatch(new RegExp(`^${except.replace(/[*.]/g, '\\$&')}`));
      // By the name that the button has on the page.
      expect(except).toContain(`*${button}*`);
      for (const words of [point, paused, goOn]) expect(mail).toContain(words);
    }
  });

  it('an appliance has backups instead, and its quickstart says the same of one from before a start over', () => {
    const quickstart = readFileSync(join(REPO_ROOT, 'docs', 'selfhost-quickstart.md'), 'utf8');
    const backup = quickstart.slice(quickstart.indexOf('\n## Backup'), quickstart.indexOf('\n## Upgrades'));
    const said = backup.slice(backup.indexOf('**Did a migration start over since that backup?**')).replace(/\s+/g, ' ');
    expect(backup.indexOf('Restore the same way with the app stopped'), 'said after both ways to restore').toBeLessThan(backup.indexOf('**Did a migration start over since that backup?**'));
    expect(said).toContain(`Press *${STRINGS.en['startOver.open']}* there once more.`);
    expect(said).toMatch(/0\.2\.0-alpha\.62 and older have no such button\. .*do not switch over to the new account, and keep the old one/);
    // And where going back to an older release is told.
    expect(quickstart.slice(quickstart.indexOf('**No downgrades.**'), quickstart.indexOf('**Channels.**')).replace(/\s+/g, ' ')).toContain('Did a migration start over since that backup?');
  });

  it('what it says of the seventh day: never past it, never "never reaches" it', () => {
    // A copy over 6 days old waiting for the next run is ON its seventh day.
    for (const rel of [
      'deploy/compose/copy-before-update.sh',
      'deploy/compose/box-duties.sh',
      'docs/operator-runbook.md',
      'docs/managed-bring-up.md',
    ]) {
      const text = readFileSync(join(REPO_ROOT, rel), 'utf8').replace(/\s+/g, ' ');
      expect(text, rel).not.toMatch(/never reach(es)? (day 7|its seventh day|N = 7 days)/);
    }
  });

  // Its last day keeps every update waiting, a security fix too, and the page
  // for a fix that cannot wait did not say so (2026-12-23).
  it("the fast path for a security fix has the copy's last day: how long it is, and the ways through, none of which keeps the copy longer", () => {
    const doc = readFileSync(join(REPO_ROOT, 'docs', 'security-fix-fast-path.md'), 'utf8');
    const start = doc.indexOf("\n## The copy's last day\n");
    expect(start, 'the section the refusals name is not there').toBeGreaterThan(-1);
    const section = doc.slice(start, doc.indexOf('\n## ', start + 1)).replace(/\s+/g, ' ');
    for (const words of [
      'up to 24 hours',
      './deploy/compose/deploy-check.sh before <tag>',
      './deploy/compose/live-pass-check.sh',
      './deploy/compose/copy-before-update.sh delete',
      'systemctl --user start ownpace-box-duties.service',
      'rm -r ~/.persistent/ownpace-live/copy-before-update',
      'What that gives up',
      'never kept longer',
    ]) {
      expect(section, `the section does not say ${words}`).toContain(words);
    }
    // What it costs is said before the command that costs it.
    expect(section.indexOf('What that gives up')).toBeLessThan(section.indexOf('rm -r '));
    // The deploy itself, step 6 of the path, points here.
    expect(doc.slice(0, start)).toContain("(#the-copys-last-day)");
  });

  it("the bring-up's deploy section and its daily duties name the script", () => {
    const doc = readFileSync(join(REPO_ROOT, 'docs', 'managed-bring-up.md'), 'utf8');
    expect(doc).toContain('copy-before-update.sh expire');
    expect(doc).toContain('./deploy/compose/copy-before-update.sh delete');
  });
});

describe('--trigger since alpha.18 (workplan 0167 T9)', () => {
  const REMOVED =
    /\[copy-before-update\] refused: --trigger, and Trigger\.dev was removed in alpha\.18 \(workplan 0167 T9\): there is no task runner's database to copy\. Nothing was read or written\./;

  it('refused in its own sentence, before anything is read or written', () => {
    const s = stage();
    const r = run(s, ['take', '--trigger', TAG]);
    expect(r.status).toBe(1);
    expect(r.out).toMatch(REMOVED);
    expect(r.out).toContain('Run it without --trigger.');
    expect(existsSync(s.dir)).toBe(false);
    expect(calls(s)).toEqual([]);
  });

  it('refused in a dry run too, and whatever the .env says of the runner', () => {
    for (const env of [LIVE_ENV, `${LIVE_ENV}OWNPACE_JOB_RUNNER=pg-boss\n`, `${LIVE_ENV}OWNPACE_JOB_RUNNER=trigger\n`]) {
      const s = stage(env);
      const r = run(s, ['take', '--dry-run', '--trigger', TAG]);
      expect(r.status, r.out).toBe(1);
      expect(r.out).toMatch(REMOVED);
      expect(calls(s)).toEqual([]);
    }
  });

  it('refused with a copy kept too: nothing is added to it', () => {
    const s = stage();
    const planted = plantCopy(s, 2 * HOUR);
    const r = run(s, ['take', '--trigger', TAG]);
    expect(r.status).toBe(1);
    expect(r.out).toMatch(REMOVED);
    expect(filesIn(s.dir)).toEqual(planted);
  });

  it('without --trigger, the copy is taken as before, with no triggerdb', () => {
    const s = stage();
    const r = run(s, ['take', TAG]);
    expect(r.status, r.out).toBe(0);
    expect(filesIn(s.dir).filter((f) => f.startsWith('triggerdb-'))).toEqual([]);
    expect(filesIn(s.dir)).toContain(NOTE);
  });

  it('the usage names no --trigger', () => {
    const r = run(stage(), ['take']);
    expect(r.status).toBe(2);
    expect(r.out).toContain('copy-before-update.sh take [--dry-run] <tag>');
    expect(r.out).not.toContain('--trigger');
  });
});
