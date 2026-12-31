// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DEPLOY THAT CHECKS ITSELF (workplan 0187).
 *
 * The owner, 2026-12-21: *"The deployment now costs a lot of steps, that I
 * copy paste. Can you perhaps merge most of the steps into one or a few
 * scripts, or remove steps that are no longer needed?"* Live's deploy of
 * alpha.37 ran from a sheet of about 37 blocks of bash, each
 * with its expected output written out by hand beside it. The owner pasted
 * every block from a phone-sized terminal and sent its output back, to be read
 * line by line against the prose. One paste of some 20 KB was cut off by the
 * terminal, and an old terminal session was found stuck in a paste cut off the
 * same way. Yet every value those blocks expected was one the machine could
 * have worked out itself: the tag and its message, the deploy log's last line,
 * the copy's note, the tag's own files, `.env`'s keys, the running
 * containers. `deploy/compose/deploy-check.sh` works them out, and says, one
 * short line per check, `ok` or `STOP` and why.
 *
 * What must never go wrong, a block each:
 *
 *   A healthy live passes. `before`, `after`, `afternoon` and `hold` each end
 *   `ALL OK (<n> checks)` and exit 0 on a stub of a live that is as it should
 *   be, and nothing else ends that way.
 *
 *   Each finding stops it, by its own check, and the run exits 1: a tag that
 *   is lightweight, or not origin's; the copy's note that does not agree with
 *   its directory or with deploys.log; the hold still on after the deploy; a
 *   migration the tag adds that is not applied, or applied while no hold was
 *   on; pg-boss's schema not at the tag's version; a page the site does
 *   not serve as it was built; the key the api and the worker hold not the
 *   one .env names; one of the service's own queues with a failed run (a
 *   tester's expired password is not the deploy's); a count of the visits that
 *   failed; a container that runs another commit; a setting behind the privacy
 *   policy that does not agree with it (`settings-check.sh`).
 *
 *   What it prints is a phone's: every line at most 90 characters, and the
 *   last one the verdict. Nothing it prints, with -v or without, holds a value
 *   from `.env`, a key's id, an address, the port the site answers on, or the
 *   name of the machine a journal line was written on.
 *
 *   It writes one line, once. `after` appends the line that cites what proved
 *   the tag to deploys.log (docs/release.md §5) the first time, and never a
 *   second. Every statement it sends the database is a SELECT, and it asks
 *   Docker nothing that changes anything.
 *
 *   It runs from a pipe. The deploy that brings the script runs the copy in
 *   the tag (`git show <tag>:deploy/compose/deploy-check.sh | bash -s -- …`)
 *   from the running release's checkout, which has none of its own.
 *
 *   Its SQL is the real schema's. Every statement a run sent the stub is run
 *   again on PGlite with both migration chains applied, and answers in the
 *   shape the script reads. The jobs it waits for are the ones deploy-live.sh
 *   waits for, asked in the same words.
 *
 * HOW IT RUNS. Each case gets its own copy of a real git repository and its
 * bare `origin`, with three annotated releases, as the Release workflow cuts
 * them: the copy's release, the running release and the next one, which adds
 * a managed migration, moves pg-boss's schema version and renames the
 * database's image. Each commit carries the script under test, the helpers it
 * sources, the real `managed.yml`, `www.yml`, `www-nginx.conf`, privacy
 * policy and daily timer, and the real `copy-before-update.sh`,
 * `check-env-agreement.sh` and `settings-check.sh`, which it runs. Four
 * stand-ins print a fixture and exit as told:
 * `deploy-live.sh` (its dry run), `operator.sh` (`secrets` and `jobs`),
 * `rotate-secret-key.sh` (`check`) and `setup-zitadel.sh`
 * (`--count-organisations`). `docker`, `psql`, `curl`, `systemctl`,
 * `journalctl` and `pnpm` are stubs on the PATH. The docker stub runs
 * `compose exec -T postgres sh -c …` itself, so the script's own psql command
 * line reaches the psql stub, which answers each statement by the marker in
 * its first line. The curl stub serves the checkout's `site/dist` on the
 * site's port, as nginx would.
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
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { PgliteEngine } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { JOB_CATALOG } from '../packages/scheduler/src/pg-boss/catalog.ts';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE_DIR = join(REPO_ROOT, 'deploy', 'compose');
const SCRIPT = 'deploy-check.sh';
const SCRIPT_PATH = 'deploy/compose/deploy-check.sh';

/** The real files every release commit carries, from this checkout. */
const REAL = [
  'deploy-check.sh',
  'env-read.sh',
  'stack-kind.sh',
  'release-tag.sh',
  'www-live.sh',
  'own-addresses.sh',
  'job-runner.sh',
  'copy-before-update.sh',
  'check-env-agreement.sh',
  'settings-check.sh',
  'managed.yml',
  'www.yml',
  'www-nginx.conf',
];
const DUTIES_TIMER = 'systemd/ownpace-box-duties.timer';
/** The published texts settings-check.sh reads, from this checkout. */
const POLICY = ['privacy.md', 'privacy.nl.md'];
/** deploy/runner's files every release commit carries, from this checkout. */
const RUNNER_FILES = ['job-started.sh', 'install-job-hook.sh'];
/** The runner's unit, as `systemctl list-units` names it, and its directory under the home. */
const RUNNER_UNIT = 'actions.runner.example-ownpace.box.service';
const RUNNER_DIR = 'actions-runner';

const LIVE = 'ownpace-live';
const CASE_MS = 60_000;
const PGLITE_CASE_MS = 180_000;

/**
 * The public origin in the fixture's `.env`, and the site's port and bind: never printed. The bind
 * is an example, the repository's documented placeholder for a mesh address (an address that was
 * not an example).
 */
const APP_HOST = 'app.example.test';
const WWW_PORT = '3917';
const WWW_BIND = '100.64.0.1';
/** Values that must never be printed, with or without -v. */
const SECRETS = {
  POSTGRES_PASSWORD: 'pg-sentinel-58d1c0',
  SECRET_ENCRYPTION_KEY: 'a1'.repeat(32),
  JOBS_DB_PASSWORD: 'jobs-sentinel-91e2',
  JWT_AUDIENCE: 'audience-sentinel-3c4d',
  JWT_SECRET: 'jwt-sentinel-7f7f7f',
};
/** The current key's id, as the api, the worker and `operator.sh secrets` say it: compared, never printed. */
const KEY_ID = '5e1f0c2d3b4a6978';
/** The machine's name in a journal line: never printed. */
const HOSTNAME = 'thebox';

const NODE_MAJOR = process.versions.node.split('.')[0]!;
const PNPM = '11.29.1';

interface Release {
  tag: string;
  version: string;
  pgboss: number;
  ledger: string[];
  managed: string[];
  postgres: string;
}
const COPY_RELEASE: Release = {
  tag: 'v0.2.0-alpha.0',
  version: '0.2.0-alpha.0',
  pgboss: 47,
  ledger: ['0001_the_start.sql'],
  managed: ['0001_the_service.sql'],
  postgres: 'localhost/postgres:18.7-alpine-aaaaaaaaaaaa',
};
const RUNNING: Release = {
  tag: 'v0.2.0-alpha.1',
  version: '0.2.0-alpha.1',
  pgboss: 48,
  ledger: ['0001_the_start.sql', '0002_a_second_step.sql'],
  managed: ['0001_the_service.sql', '0002_a_table_of_its_own.sql'],
  postgres: 'localhost/postgres:18.7-alpine-aaaaaaaaaaaa',
};
const NEXT: Release = {
  tag: 'v0.2.0-alpha.2',
  version: '0.2.0-alpha.2',
  pgboss: 49,
  ledger: ['0001_the_start.sql', '0002_a_second_step.sql'],
  managed: ['0001_the_service.sql', '0002_a_table_of_its_own.sql', '0003_the_numbers.sql'],
  postgres: 'localhost/postgres:18.7-alpine3.24-bbbbbbbbbbbb',
};
const RELEASES = [COPY_RELEASE, RUNNING, NEXT];
/** The tables each managed migration forces row security on. */
const FORCED: Record<string, string> = {
  '0001_the_service.sql': 'tenant',
  '0002_a_table_of_its_own.sql': 'a_table_of_its_own',
  '0003_the_numbers.sql': 'site_visit_day',
};
const RELEASE_RUN = 'https://github.com/example/ownpace/actions/runs/50901422870';
const PROVED_BY = 'CI run #7453, Security Scan run #7720 on main';
const WAIVER = 'Nights waived by the-owner, in their words: "waived"';

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(d);
  return d;
}
afterAll(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true });
}, 120_000);

// PostgreSQL 18, as live runs it: the replay below runs the script's SQL there
// (workplan 0181 D5 (c); held by scripts/the-old-engine-only-carries-over.unit.test.ts).
const requireFromLedger = createRequire(join(REPO_ROOT, 'packages', 'ledger', 'package.json'));
interface PgliteLike {
  query(sql: string, params: unknown[], opts: { rowMode: 'array' }): Promise<{ rows: unknown[][] }>;
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
}
type PgliteCtor = new (dir: string, opts: unknown) => PgliteLike;
const { PGlite } = requireFromLedger('pglite-postgres18') as { PGlite: PgliteCtor };
const { pgcrypto } = requireFromLedger('pglite-postgres18/contrib/pgcrypto') as { pgcrypto: unknown };
const POSTGRESQL_18 = { PGlite, pgcrypto } as unknown as PgliteEngine;

// ---------------------------------------------------------------------------
// The stubs
// ---------------------------------------------------------------------------

/**
 * docker: `compose … exec -T postgres sh -c <cmd>` (run here, with the
 * container's two variables), `compose … ps -q <service>`, `compose … logs`,
 * `container inspect --format <template> <id>`, `ps -a --filter …` for the
 * site's container, `ps -q --filter …` for a service's (settings-check.sh),
 * `top <id> -eo pid,uid` (refused without pid, as Docker
 * refuses it), `image inspect`, `info`, and
 * `exec -i <project>-db sh -c …` for copy-before-update.sh's own read. Every
 * call is logged; anything else fails.
 */
const DOCKER_STUB = `#!/usr/bin/env bash
printf 'docker %s\\n' "$*" >>"$STUB_LOG"
S="$STUB_DIR"
case "$1" in
  compose)
    shift
    while [ "$#" -gt 0 ]; do
      case "$1" in
        -f | --env-file | -p) shift 2 ;;
        *) break ;;
      esac
    done
    case "$1" in
      exec)
        [ "$2" = -T ] && [ "$3" = postgres ] && [ "$4" = sh ] && [ "$5" = -c ] || { echo "docker stub: exec $*" >&2; exit 98; }
        export POSTGRES_USER=openmigrate POSTGRES_DB=openmigrate
        exec sh -c "$6"
        ;;
      ps)
        [ "$2" = -q ] || { echo "docker stub: ps $*" >&2; exit 98; }
        [ ! -f "$S/ps/$3" ] || cat "$S/ps/$3"
        exit 0
        ;;
      logs)
        [ ! -f "$S/compose-logs" ] || cat "$S/compose-logs"
        exit 0
        ;;
    esac
    echo "docker stub: compose $*" >&2
    exit 98
    ;;
  container)
    [ "$2" = inspect ] && [ "$3" = --format ] || { echo "docker stub: container $*" >&2; exit 98; }
    case "$4" in
      *.Config.Env*) f="$S/env/$5" ;;
      *) f="$S/inspect/$5" ;;
    esac
    [ -f "$f" ] || { echo "Error: No such container: $5" >&2; exit 1; }
    # As Docker answers it. A field in the JSON's spelling (.HostConfig.NanoCpus)
    # is none of its own type's, so the template runs again over the JSON, where
    # a key that is not there is an error, and a container without a health check
    # has no Health. Live's deploy of alpha.44 stopped on it, 2026-12-24.
    case "$4" in
      *.State.Health*.HostConfig.NanoCpus* | *.HostConfig.NanoCpus*.State.Health*)
        if [ "$(cut -d '|' -f 3 "$f")" = none ]; then
          echo 'template parsing error: template: :1:47: executing "" at <.State.Health>: map has no entry for key "Health"' >&2
          exit 1
        fi
        ;;
    esac
    cat "$f"
    ;;
  ps)
    case "$*" in
      *"label=com.docker.compose.project=${LIVE}-www"*"label=com.docker.compose.service=www"*) [ ! -f "$S/site-id" ] || cat "$S/site-id" ;;
      "ps -q --filter label=com.docker.compose.project=${LIVE} --filter label=com.docker.compose.service="*) svc="\${*: -1}"; [ ! -f "$S/ps/\${svc##*=}" ] || cat "$S/ps/\${svc##*=}" ;;
      *) echo "docker stub: ps $*" >&2; exit 98 ;;
    esac
    ;;
  top)
    [ -f "$S/top/$2" ] || { echo "Error: No such container: $2" >&2; exit 1; }
    case ",$4," in
      *,pid,*) ;;
      *) echo "Error response from daemon: Couldn't find PID field in ps output" >&2; exit 1 ;;
    esac
    cat "$S/top/$2"
    ;;
  image)
    [ "$2" = inspect ] || { echo "docker stub: image $*" >&2; exit 98; }
    name="\${*: -1}"
    if grep -qxF "$name" "$S/images"; then echo "sha256:0123"; exit 0; fi
    echo "Error: No such image: $name" >&2
    exit 1
    ;;
  info)
    cat "$S/info"
    ;;
  exec)
    shift
    [ "$1" = -i ] && shift
    case "$1" in
      ${LIVE}-db) ;;
      *) echo "docker stub: exec into $1" >&2; exit 98 ;;
    esac
    shift
    export POSTGRES_USER=openmigrate POSTGRES_DB=openmigrate
    exec "$@"
    ;;
  *)
    echo "docker stub: unexpected call: $*" >&2
    exit 98
    ;;
esac
`;

/**
 * psql: each statement answered by the marker on its first line
 * (`-- deploy-check: <phase>`), from STUB_DIR/sql/<phase>, or, for
 * copy-before-update.sh's proof, from STUB_DIR/sql/proof. A file
 * STUB_DIR/sql/<phase>.fail makes that read fail.
 */
const PSQL_STUB = (node: string) => `#!${node}
const fs = require('fs');
const path = require('path');
const sql = fs.readFileSync(0, 'utf8');
fs.appendFileSync(process.env.STUB_LOG, 'psql ' + process.argv.slice(2).join(' ') + '\\n');
fs.appendFileSync(process.env.STUB_SQL_LOG, sql + '\\n-- (end of one psql call)\\n');
const dir = path.join(process.env.STUB_DIR, 'sql');
const m = /^-- deploy-check: ([a-z]+)/m.exec(sql);
const name = m ? m[1] : /holds_still_on/.test(sql) ? 'proof' : 'unknown';
if (fs.existsSync(path.join(dir, name + '.fail'))) {
  process.stderr.write('psql: error: connection to server on socket failed\\n');
  process.exit(2);
}
const f = path.join(dir, name);
if (!fs.existsSync(f)) {
  process.stderr.write('psql stub: no answer for ' + name + '\\n');
  process.exit(3);
}
process.stdout.write(fs.readFileSync(f, 'utf8'));
`;

/**
 * curl: the app's /api/version and /version.json at the origin in WEB_URL
 * (STUB_DIR/curl/app.json), and the site on 127.0.0.1 at its port, served
 * from the checkout's site/dist as nginx serves it, but for the paths
 * STUB_DIR/curl/tamper lists; with -D, the headers, the strict policy among
 * them (STUB_DIR/curl/csp).
 */
const CURL_STUB = `#!/usr/bin/env bash
printf 'curl %s\\n' "$*" >>"$STUB_LOG"
S="$STUB_DIR"
out='' fmt='' hdr='' url=''
while [ "$#" -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    -w) fmt="$2"; shift 2 ;;
    -D) hdr="$2"; shift 2 ;;
    --max-time) shift 2 ;;
    -*) shift ;;
    *) url="$1"; shift ;;
  esac
done
code=200 body=''
case "$url" in
  https://${APP_HOST}/api/version | https://${APP_HOST}/version.json)
    [ -f "$S/curl/app.json" ] || { echo "curl: (7) Failed to connect" >&2; exit 7; }
    body="$(cat "$S/curl/app.json")"
    ;;
  http://127.0.0.1:${WWW_PORT}/*)
    p="\${url#http://127.0.0.1:${WWW_PORT}/}"
    f="$SITE_DIST/$p"
    [ -n "$p" ] && [ "\${p: -1}" != / ] || f="$SITE_DIST/\${p}index.html"
    if [ -f "$f" ]; then
      body="$(cat "$f")"
      if [ -f "$S/curl/tamper" ] && grep -qxF "$p" "$S/curl/tamper"; then body="\${body} (not as built)"; fi
    else
      code=404 body='not found'
    fi
    ;;
  *) echo "curl: (6) Could not resolve host" >&2; exit 6 ;;
esac
if [ -n "$hdr" ]; then
  { printf 'HTTP/1.1 %s OK\\r\\n' "$code"; printf 'Content-Security-Policy: %s\\r\\n' "$(cat "$S/curl/csp")"; printf '\\r\\n'; } >"$hdr"
fi
if [ -n "$out" ]; then printf '%s\\n' "$body" >"$out"; else printf '%s\\n' "$body"; fi
[ -z "$fmt" ] || printf '%s' "$code"
`;

/** systemctl: --user is-active, and the runner's units, read-only answers. */
const SYSTEMCTL_STUB = `#!/usr/bin/env bash
printf 'systemctl %s\\n' "$*" >>"$STUB_LOG"
S="$STUB_DIR"
user='' quiet=''
args=()
for a in "$@"; do
  case "$a" in
    --user) user=1 ;;
    --quiet) quiet=1 ;;
    *) args+=("$a") ;;
  esac
done
case "\${args[0]}" in
  is-active)
    rc=0
    for u in "\${args[@]:1}"; do
      st=active
      [ ! -f "$S/systemctl/$u" ] || st="$(cat "$S/systemctl/$u")"
      [ -n "$quiet" ] || echo "$st"
      [ "$st" = active ] || rc=3
    done
    exit "$rc"
    ;;
  list-units)
    [ ! -f "$S/systemctl/runner" ] || cat "$S/systemctl/runner"
    exit 0
    ;;
  show)
    # show -p <property> --value <unit>: the runner's state from its line in
    # list-units, and when it last started from STUB_DIR/systemctl/started.
    [ "\${args[1]}" = -p ] && [ "\${args[3]}" = --value ] || { echo "systemctl stub: $*" >&2; exit 98; }
    line=''
    [ ! -f "$S/systemctl/runner" ] || line="$(grep -F "\${args[4]} " "$S/systemctl/runner" || true)"
    case "\${args[2]}" in
      ActiveState) if [ -n "$line" ]; then awk '{ print $3 }' <<<"$line"; else echo inactive; fi ;;
      ActiveEnterTimestamp) [ ! -f "$S/systemctl/started" ] || cat "$S/systemctl/started" ;;
      *) echo "systemctl stub: $*" >&2; exit 98 ;;
    esac
    exit 0
    ;;
esac
echo "systemctl stub: $*" >&2
exit 98
`;

/** journalctl: a unit's journal, STUB_DIR/journal/<unit>, as `-o short-iso` prints it. */
const JOURNALCTL_STUB = `#!/usr/bin/env bash
printf 'journalctl %s\\n' "$*" >>"$STUB_LOG"
unit=''
while [ "$#" -gt 0 ]; do
  case "$1" in
    -u) unit="$2"; shift 2 ;;
    *) shift ;;
  esac
done
f="$STUB_DIR/journal/\${unit%.service}"
if [ -s "$f" ]; then cat "$f"; else echo '-- No entries --'; fi
`;

const PNPM_STUB = `#!/usr/bin/env bash
printf 'pnpm %s\\n' "$*" >>"$STUB_LOG"
[ "$1" = -v ] && { echo "\${STUB_PNPM:-${PNPM}}"; exit 0; }
exit 98
`;

/** A stand-in that prints STUB_DIR/<name>.<verb>.out and exits with .rc, its arguments logged. */
const STAND_IN = (name: string) => `#!/usr/bin/env bash
printf '${name} %s\\n' "$*" >>"$STUB_LOG"
verb="\${1#--}"
[ "$verb" = "dry-run" ] && verb=dry
f="$STUB_DIR/${name}.\${verb}"
[ ! -f "$f.out" ] || cat "$f.out"
exit "$(cat "$f.rc" 2>/dev/null || echo 0)"
`;

// ---------------------------------------------------------------------------
// The repository: an origin with three releases, as the Release workflow tags
// ---------------------------------------------------------------------------

function writeExec(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  chmodSync(path, 0o755);
}

function git(cwd: string, ...args: string[]): string {
  const r = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_AUTHOR_NAME: 'r', GIT_AUTHOR_EMAIL: 'r@example.test', GIT_COMMITTER_NAME: 'r', GIT_COMMITTER_EMAIL: 'r@example.test' },
  });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

/** Each release's files, written into a work tree, then committed and tagged. */
function writeRelease(work: string, r: Release): void {
  const compose = join(work, 'deploy', 'compose');
  mkdirSync(join(compose, 'systemd'), { recursive: true });
  for (const f of REAL) copyFileSync(join(COMPOSE_DIR, f), join(compose, f));
  copyFileSync(join(COMPOSE_DIR, DUTIES_TIMER), join(compose, DUTIES_TIMER));
  mkdirSync(join(work, 'site', 'legal'), { recursive: true });
  for (const f of POLICY) copyFileSync(join(REPO_ROOT, 'site', 'legal', f), join(work, 'site', 'legal', f));
  // The database's image is the one thing the next release renames.
  const managed = readFileSync(join(COMPOSE_DIR, 'managed.yml'), 'utf8').replace(
    /^(\s*image:\s*)localhost\/postgres:\S+$/m,
    `$1${r.postgres}`,
  );
  writeFileSync(join(compose, 'managed.yml'), managed);
  for (const f of REAL.filter((x) => x.endsWith('.sh'))) chmodSync(join(compose, f), 0o755);
  // The runner's own list and its installer (0006 §AF, question 12), real.
  mkdirSync(join(work, 'deploy', 'runner'), { recursive: true });
  for (const f of RUNNER_FILES) {
    copyFileSync(join(REPO_ROOT, 'deploy', 'runner', f), join(work, 'deploy', 'runner', f));
    chmodSync(join(work, 'deploy', 'runner', f), 0o755);
  }
  for (const name of ['deploy-live', 'operator', 'rotate-secret-key', 'setup-zitadel']) {
    writeExec(join(compose, `${name}.sh`), STAND_IN(name));
  }
  // What release-tag.sh asks a release to carry, beside the ones above.
  for (const name of ['exposure-check.sh', 'box-duties.sh']) writeExec(join(compose, name), '#!/usr/bin/env bash\nexit 0\n');
  writeFileSync(
    join(work, 'package.json'),
    `${JSON.stringify({ name: 'fixture', version: r.version, packageManager: `pnpm@${PNPM}`, engines: { node: `>=${NODE_MAJOR}` } }, null, 2)}\n`,
  );
  for (const [chain, files] of [
    ['ledger', r.ledger],
    ['managed', r.managed],
  ] as const) {
    const dir = join(work, 'packages', chain, 'migrations');
    mkdirSync(dir, { recursive: true });
    for (const f of files) {
      const table = chain === 'managed' ? FORCED[f] : undefined;
      writeFileSync(
        join(dir, f),
        table
          ? `CREATE TABLE public.${table} (id integer);\nALTER TABLE ONLY public.${table} ENABLE ROW LEVEL SECURITY;\nALTER TABLE ONLY public.${table} FORCE ROW LEVEL SECURITY;\n`
          : 'SELECT 1;\n',
      );
    }
  }
  const runner = join(work, 'packages', 'scheduler', 'src', 'pg-boss');
  mkdirSync(runner, { recursive: true });
  writeFileSync(join(runner, 'job-runner.ts'), `// a fixture\nconst PG_BOSS_SCHEMA_VERSION = ${r.pgboss};\n`);
  writeFileSync(join(work, '.gitignore'), 'deploy/compose/.env\nsite/dist/\n');
}

interface Template {
  root: string;
  commits: Record<string, string>;
}
let template: Template;

beforeAll(() => {
  const root = tempDir('deploy-check-template-');
  const origin = join(root, 'origin.git');
  const work = join(root, 'work');
  git(root, 'init', '-q', '--bare', origin);
  git(root, 'init', '-q', work);
  const commits: Record<string, string> = {};
  for (const r of RELEASES) {
    writeRelease(work, r);
    git(work, 'add', '-A');
    git(work, 'commit', '-q', '-m', `release ${r.version}`);
    commits[r.tag] = git(work, 'rev-parse', 'HEAD');
    git(work, 'tag', '-a', r.tag, '-m', `Ownpace ${r.version}\n\nRelease run: ${RELEASE_RUN}\nProved by: ${PROVED_BY}\n${WAIVER}\n`);
  }
  git(work, 'remote', 'add', 'origin', origin);
  git(work, 'push', '-q', 'origin', 'HEAD:refs/heads/main', '--tags');
  git(root, 'clone', '-q', origin, join(root, LIVE));
  rmSync(work, { recursive: true, force: true });
  template = { root, commits };
}, CASE_MS);

const commitOf = (r: Release): string => template.commits[r.tag]!;
const shortOf = (r: Release): string => commitOf(r).slice(0, 7);

// ---------------------------------------------------------------------------
// A stage: live's checkout, its persisted directory, and the stubs' answers
// ---------------------------------------------------------------------------

type Phase = 'before' | 'after' | 'afternoon' | 'hold';

interface Stage {
  root: string;
  work: string;
  compose: string;
  persist: string;
  stub: string;
  log: string;
  sqlLog: string;
  env: NodeJS.ProcessEnv;
}

const iso = (msAgo: number): string => new Date(Date.now() - msAgo).toISOString().replace(/\.\d{3}Z$/, 'Z');
/** A moment as systemd prints a timestamp: `Fri 2026-12-25 18:41:00 UTC`. */
const systemdTime = (ms: number): string => {
  const d = new Date(ms);
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
  return `${day} ${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 19)} UTC`;
};
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const today = (): string => new Date().toISOString().slice(0, 10);

/** When things happened, relative to the run. */
const AT = {
  copyRelease: 9 * DAY,
  copyTaken: 2 * DAY,
  running: 2 * DAY - 3 * MIN,
  holdStarted: 40 * MIN,
  next: 20 * MIN,
  siteStarted: 25 * MIN,
};

const LIVE_ENV = [
  `COMPOSE_PROJECT_NAME=${LIVE}`,
  'STACK_KIND=production',
  'NODE_ENV=production',
  'POSTGRES_USER=openmigrate',
  'POSTGRES_DB=openmigrate',
  `POSTGRES_PASSWORD=${SECRETS.POSTGRES_PASSWORD}`,
  `SECRET_ENCRYPTION_KEY=${SECRETS.SECRET_ENCRYPTION_KEY}`,
  'SECRET_ENCRYPTION_KEY_PREVIOUS=',
  `JOBS_DB_PASSWORD=${SECRETS.JOBS_DB_PASSWORD}`,
  'JWT_ISSUER=https://id.example.test',
  `JWT_AUDIENCE=${SECRETS.JWT_AUDIENCE}`,
  `JWT_SECRET=${SECRETS.JWT_SECRET}`,
  `WEB_URL=https://${APP_HOST}`,
  'WWW_LIVE=true',
  `WWW_PORT=${WWW_PORT}`,
  `WWW_BIND=${WWW_BIND}`,
  'MAX_PASSES_IN_FLIGHT=6',
  'WORKER_CPUS=4',
  'WORKER_MEMORY=4352m',
  '',
].join('\n');

const CSP = /set \$csp_strict "(.*)";/.exec(readFileSync(join(COMPOSE_DIR, 'www-nginx.conf'), 'utf8'))![1]!;
const ZITADEL = /image:\s*(ghcr\.io\/zitadel\/zitadel:\S+)/.exec(readFileSync(join(COMPOSE_DIR, 'managed.yml'), 'utf8'))![1]!;
const PGBOUNCER = /image:\s*(localhost\/pgbouncer:\S+)/.exec(readFileSync(join(COMPOSE_DIR, 'managed.yml'), 'utf8'))![1]!;
const NGINX = /image:\s*(localhost\/nginx:\S+)/.exec(readFileSync(join(COMPOSE_DIR, 'www.yml'), 'utf8'))![1]!;

const deployLine = (msAgo: number, r: Release, outcome = 'took', verdict = 'one-way'): string =>
  [iso(msAgo), r.tag, commitOf(r), outcome, verdict].join('\t');

/** The copy before the running release, as copy-before-update.sh take leaves it. */
function plantCopy(
  s: Stage,
  opts: { before?: string; from?: string; extra?: string; drop?: boolean; ago?: number; alsoListed?: string } = {},
): void {
  const dir = join(s.persist, 'copy-before-update');
  const ago = opts.ago ?? AT.copyTaken;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stamp = iso(ago).replace(/[-:]/g, '');
  const names = [`openmigrate-${LIVE}-${stamp}.dump`, `zitadel-${LIVE}-${stamp}.dump`, `roles-${LIVE}-${stamp}.sql`];
  for (const n of names) writeFileSync(join(dir, n), 'PGDMP a planted part\n', { mode: 0o600 });
  const epoch = Math.floor((Date.now() - ago) / 1000);
  const from = opts.from ?? `${COPY_RELEASE.tag} (${commitOf(COPY_RELEASE)})`;
  writeFileSync(
    join(dir, 'copy-before-update.txt'),
    `taken=${iso(ago)}\ntaken_epoch=${epoch}\nbefore=${opts.before ?? RUNNING.tag}\nfrom=${from}\n\nA planted copy.\n\n  Files:\n${names.map((n) => `    ${n}   21 bytes\n`).join('')}${opts.alsoListed ? `    ${opts.alsoListed}\n` : ''}`,
    { mode: 0o600 },
  );
  if (opts.extra) writeFileSync(join(dir, opts.extra), 'a dump made later\n');
  if (opts.drop) rmSync(join(dir, names[1]!));
  const when = (Date.now() - ago) / 1000;
  for (const n of [...names.filter((n) => existsSync(join(dir, n))), 'copy-before-update.txt']) utimesSync(join(dir, n), when, when);
}

/** The site as the deploy's build left it in the checkout: each page stamped with its release. */
function buildSite(s: Stage, r: Release): void {
  const dist = join(s.work, 'site', 'dist');
  rmSync(dist, { recursive: true, force: true });
  const stamp = `v${r.version} \u00b7 ${shortOf(r)}`;
  const page = (title: string) => `<!doctype html><title>${title}</title><footer><span class="build">${stamp}</span></footer>\n`;
  for (const [f, text] of [
    ['index.html', page('Home')],
    ['nl/index.html', page('Thuis')],
    ['privacy.html', page('Privacy')],
    ['nl/privacy.html', page('Privacy')],
    ['404.html', page('Not found')],
    ['sitemap.xml', '<urlset><url><loc>https://www.example.test/</loc></url></urlset>\n'],
    ['robots.txt', 'User-agent: *\nAllow: /\n'],
    ['brand/logo.svg', '<svg/>\n'],
  ] as const) {
    mkdirSync(dirname(join(dist, f)), { recursive: true });
    writeFileSync(join(dist, f), text);
  }
}

const answers = (o: Record<string, string | number>): string =>
  `${Object.entries(o)
    .map(([k, v]) => `${k}|${v}`)
    .join('\n')}\n`;

/** One line of the box checks' journal, as -o short-iso prints it, with the machine's name in it. */
const journalLine = (msAgo: number, text: string): string =>
  `${iso(msAgo).replace('Z', '+00:00')} ${HOSTNAME} ownpace-box-checks[4242]: [box-checks] ${text}`;
const COUNTED = (d: string) =>
  `visits: today so far: the day totals of ${d} and ${today()} written to ${LIVE}'s database; no report, totals.tsv or trends.html was touched.`;

const SECRETS_OUT = [
  `[operator] openmigrate via localhost:55432 (the port compose reports)`,
  'connection.secret_ref: 3 readable',
  `  format 2 under the current key ${KEY_ID}: 3`,
  '  format 1, which names no key: 0',
  'All 3 stored secret(s) decrypt with the keys this deployment holds: every one under the current key.',
  `secrets-proof: checked=3 unreadable=0 under-previous=0 previous-key-rows=0 format-one=0 current=${KEY_ID} previous=none`,
  '',
].join('\n');
const ROTATE_OUT = (api = KEY_ID) =>
  [
    `[rotate-secret-key] ${LIVE}: .env names current ${KEY_ID}, previous none`,
    `    api holds current ${api}, previous none`,
    `    worker holds current ${KEY_ID}, previous none`,
    api === KEY_ID
      ? '[rotate-secret-key] the api and the worker both hold what .env names.\n[rotate-secret-key] No rotation is under way: no previous key is held.'
      : '[rotate-secret-key] the api and the worker do not both hold what .env names (above).',
    '',
  ].join('\n');
const JOBS_OUT = (failed = 0) =>
  [
    `[operator] openmigrate via localhost:55432 (the port compose reports)`,
    'queue                      queued  active  failed  active keys',
    `managed-sync-tick               0       0  ${String(failed).padStart(6)}  -`,
    'managed-digest                  0       0       0  -',
    '',
    'Counts are as the worker last counted them, every 15 s while it runs; failed counts the runs pg-boss still keeps.',
    '',
  ].join('\n');
const DRY_RUN_OUT = (r: Release) =>
  [
    '[deploy-live] fetching tags from origin',
    `[deploy-live] ${r.tag} is an annotated release tag on origin, at ${commitOf(r)}, version ${r.version}`,
    `[deploy-live]   ${r.postgres}: here`,
    '[deploy-live] the hold is on and nothing is in flight',
    '[deploy-live] compared with what this stack has run:',
    `    ${RUNNING.tag}: the last deploy that took (deploys.log)`,
    `[deploy-live] one-way: after ${r.tag}, deploying a tag this stack ran before is no way back.`,
    `[deploy-live] dry run: a deploy of ${r.tag} now would be one-way.`,
    '',
  ].join('\n');

/** The containers, by the id `compose ps -q` gives each service. */
const IDS = { api: 'c0a1', worker: 'c0a2', postgres: 'c0a3', pgbouncer: 'c0a4', zitadel: 'c0a5', site: 'c0a6' };
const inspectLine = (o: { image: string; status?: string; health?: string; started?: number; cpus?: string; memory?: string; user?: string }) =>
  `${o.image}|${o.status ?? 'running'}|${o.health ?? 'healthy'}|${new Date(Date.now() - (o.started ?? 2 * DAY)).toISOString()}|${o.cpus ?? '0'}|${o.memory ?? '0'}|${o.user ?? ''}\n`;

/**
 * Live as it should be at <phase>: `before`, the running release with the
 * hold on and drained; `after`, the next release, deployed in that hold;
 * `afternoon`, the same once the hold was lifted and the daily duties ran;
 * `hold`, the hold on and drained.
 */
function stage(phase: Phase): Stage {
  const root = tempDir('deploy-check-');
  cpSync(join(template.root, 'origin.git'), join(root, 'origin.git'), { recursive: true });
  cpSync(join(template.root, LIVE), join(root, LIVE), { recursive: true });
  const work = join(root, LIVE);
  git(work, 'remote', 'set-url', 'origin', join(root, 'origin.git'));
  const deployed = phase === 'before' || phase === 'hold' ? RUNNING : NEXT;
  git(work, '-c', 'advice.detachedHead=false', 'checkout', '-q', '--detach', `refs/tags/${deployed.tag}`);
  const compose = join(work, 'deploy', 'compose');
  writeFileSync(join(compose, '.env'), LIVE_ENV, { mode: 0o600 });
  buildSite({ work } as Stage, deployed);

  const home = join(root, 'home');
  const persist = join(home, '.persistent', LIVE);
  mkdirSync(join(persist, 'box-duties'), { recursive: true });
  mkdirSync(join(persist, 'site-visits'), { recursive: true });
  const stub = join(root, 'stub');
  for (const d of ['sql', 'ps', 'inspect', 'env', 'top', 'curl', 'systemctl', 'journal']) mkdirSync(join(stub, d), { recursive: true });
  const bin = join(root, 'bin');
  writeExec(join(bin, 'docker'), DOCKER_STUB);
  writeExec(join(bin, 'psql'), PSQL_STUB(process.execPath));
  writeExec(join(bin, 'curl'), CURL_STUB);
  writeExec(join(bin, 'systemctl'), SYSTEMCTL_STUB);
  writeExec(join(bin, 'journalctl'), JOURNALCTL_STUB);
  writeExec(join(bin, 'pnpm'), PNPM_STUB);
  const log = join(root, 'calls.log');
  const sqlLog = join(root, 'sql.log');
  writeFileSync(log, '');
  writeFileSync(sqlLog, '');
  const s: Stage = {
    root,
    work,
    compose,
    persist,
    stub,
    log,
    sqlLog,
    env: {
      PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`,
      HOME: home,
      LANG: 'C',
      STUB_DIR: stub,
      STUB_LOG: log,
      STUB_SQL_LOG: sqlLog,
      SITE_DIST: join(work, 'site', 'dist'),
    },
  };

  // deploys.log, the copy, the duties' record, the visits' files.
  const lines = [deployLine(AT.copyRelease, COPY_RELEASE, 'took', 'reversible'), deployLine(AT.running, RUNNING)];
  if (deployed === NEXT) lines.push(deployLine(AT.next, NEXT));
  writeFileSync(join(persist, 'deploys.log'), `${lines.join('\n')}\n`);
  plantCopy(s);
  const dutiesAgo = phase === 'afternoon' ? 5 * MIN : 20 * HOUR;
  const dutiesAt = Math.floor((Date.now() - dutiesAgo) / 1000);
  writeFileSync(join(persist, 'box-duties', 'last-run'), `${dutiesAt} ${iso(dutiesAgo)} passed -\n`);
  writeFileSync(join(persist, 'site-visits', 'totals.tsv'), 'day\t2026-12-21\tr\tvisits\t1\n');
  writeFileSync(join(persist, 'site-visits', 'trends.html'), '<!doctype html>\n');

  // Docker: the images here, the machine, the containers.
  const images = new Set<string>([ZITADEL, PGBOUNCER, NGINX, ...RELEASES.map((r) => r.postgres)]);
  writeFileSync(join(stub, 'images'), `${[...images].join('\n')}\n`);
  writeFileSync(join(stub, 'info'), '8|16777216000\n');
  for (const [svc, id] of Object.entries(IDS)) {
    if (svc !== 'site') writeFileSync(join(stub, 'ps', svc), `${id}\n`);
  }
  writeFileSync(join(stub, 'site-id'), `${IDS.site}\n`);
  const env = (r: Release) =>
    `PATH=/nodejs/bin\nOPENMIG_COMMIT=${commitOf(r)}\nOWNPACE_JOB_RUNNER=pg-boss\nOWNPACE_STAGE=alpha\nSECRET_ENCRYPTION_KEY=${SECRETS.SECRET_ENCRYPTION_KEY}\nJWT_SECRET=${SECRETS.JWT_SECRET}\n`;
  writeFileSync(join(stub, 'env', IDS.api), env(deployed));
  writeFileSync(join(stub, 'env', IDS.worker), env(deployed));
  const fresh = deployed === NEXT ? AT.siteStarted : 2 * DAY;
  writeFileSync(join(stub, 'inspect', IDS.api), inspectLine({ image: 'fixture-api', started: fresh }));
  writeFileSync(join(stub, 'inspect', IDS.worker), inspectLine({ image: 'fixture-worker', started: fresh, cpus: '4000000000', memory: '4563402752' }));
  writeFileSync(join(stub, 'inspect', IDS.postgres), inspectLine({ image: deployed.postgres, started: fresh }));
  writeFileSync(join(stub, 'inspect', IDS.pgbouncer), inspectLine({ image: PGBOUNCER, started: fresh }));
  writeFileSync(join(stub, 'inspect', IDS.zitadel), inspectLine({ image: ZITADEL, health: 'none' }));
  writeFileSync(join(stub, 'inspect', IDS.site), inspectLine({ image: NGINX, started: fresh, user: '101:101' }));
  writeFileSync(join(stub, 'top', IDS.site), 'PID UID\n4101 101\n4102 101\n4103 101\n');

  // The app through the front, the site's policy.
  writeFileSync(join(stub, 'curl', 'app.json'), JSON.stringify({ commit: commitOf(deployed), version: deployed.version }));
  writeFileSync(join(stub, 'curl', 'csp'), CSP);

  // The runner's units: stopped for the deploy, running again by the afternoon.
  const runnerState = phase === 'afternoon' ? 'active running' : 'inactive dead';
  writeFileSync(join(stub, 'systemctl', 'runner'), `${RUNNER_UNIT} loaded ${runnerState} GitHub Actions Runner\n`);
  // Its own list, installed from the deployed checkout two hours ago, while it
  // was stopped, and the runner started again an hour ago (step 9).
  const runnerDir = join(home, RUNNER_DIR);
  mkdirSync(runnerDir, { recursive: true });
  writeFileSync(join(runnerDir, '.runner'), '{}\n');
  writeFileSync(join(runnerDir, '.service'), `${RUNNER_UNIT}\n`);
  const runnerHook = join(runnerDir, 'ownpace-job-started.sh');
  copyFileSync(join(work, 'deploy', 'runner', 'job-started.sh'), runnerHook);
  chmodSync(runnerHook, 0o500);
  writeFileSync(join(runnerDir, '.env'), `LANG=C.UTF-8\nACTIONS_RUNNER_HOOK_JOB_STARTED=${runnerHook}\n`, { mode: 0o600 });
  const hookPut = new Date(Date.now() - 2 * HOUR);
  utimesSync(runnerHook, hookPut, hookPut);
  writeFileSync(join(stub, 'systemctl', 'started'), `${systemdTime(Date.now() - HOUR)}\n`);

  // The stand-ins.
  writeFileSync(join(stub, 'operator.secrets.out'), SECRETS_OUT);
  writeFileSync(join(stub, 'operator.jobs.out'), JOBS_OUT());
  writeFileSync(join(stub, 'rotate-secret-key.check.out'), ROTATE_OUT());
  writeFileSync(join(stub, 'setup-zitadel.count-organisations.out'), '[setup-zitadel] organisations on this instance: 1, as it should be\n');
  writeFileSync(join(stub, 'deploy-live.dry.out'), DRY_RUN_OUT(NEXT));

  // The journal: the box checks counted the visits since the deploy.
  writeFileSync(join(stub, 'journal', 'ownpace-box-checks'), `${journalLine(10 * MIN, COUNTED('2026-12-21'))}\n${journalLine(1 * MIN, COUNTED('2026-12-21'))}\n`);

  // The database.
  writeFileSync(join(stub, 'sql', 'proof'), 'yes|0|0\n');
  writeFileSync(
    join(stub, 'sql', 'before'),
    answers({
      superuser: 'yes',
      holds: 1,
      hold_age: 12 * 60,
      hold_since_took: 'after',
      in_flight: 0,
      waiting: 0,
      ledger: RUNNING.ledger.at(-1)!,
      managed: RUNNING.managed.at(-1)!,
      pgboss: RUNNING.pgboss,
    }),
  );
  writeFileSync(
    join(stub, 'sql', 'hold'),
    answers({ superuser: 'yes', holds: 1, hold_age: 12 * 60, in_flight: 0, waiting: 0, last_lift: iso(2 * DAY - 10 * MIN) }),
  );
  writeFileSync(
    join(stub, 'sql', 'after'),
    answers({
      superuser: 'yes',
      ledger: NEXT.ledger.at(-1)!,
      managed: NEXT.managed.at(-1)!,
      pgboss: NEXT.pgboss,
      hold_start: iso(AT.holdStarted),
      'new:managed:0003_the_numbers.sql': 'in-hold',
      unforced: '-',
      beat: 40,
      visit_day: today(),
      failed_new: 'none',
    }),
  );
  writeFileSync(
    join(stub, 'sql', 'afternoon'),
    answers({ superuser: 'yes', holds: 0, hold_since: '-', lifted_since_took: 'yes', passes_since: 0, visit_day: today(), failed_new: 'none' }),
  );
  return s;
}

// ---------------------------------------------------------------------------
// A run, and what every run must hold
// ---------------------------------------------------------------------------

interface Run {
  status: number;
  out: string;
  lines: string[];
  verdicts: Map<string, 'ok' | 'STOP'>;
  last: string;
}

const STATUS_LINE = /^(ok {3}|STOP )([^:]+?)(?:: (.*))?$/;
const WRITES = /\b(UPDATE|INSERT|DELETE|DROP|TRUNCATE|ALTER|CREATE|GRANT|REVOKE|COPY)\b/i;
/** Docker verbs that change something. */
const DOCKER_WRITES = /^docker (?:compose .*\b(?:up|down|build|run|rm|stop|start|restart|kill|pull|create|cp)\b|(?:rm|stop|start|restart|kill|run|build|pull|push|create|cp|commit|tag|rmi)\b|image (?:rm|prune|build|tag)|system prune)/;

function run(s: Stage, args: string[], extra: NodeJS.ProcessEnv = {}, input?: string): Run {
  const r = input === undefined
    ? spawnSync(join(s.compose, SCRIPT), args, { encoding: 'utf8', env: { ...s.env, ...extra }, cwd: s.work, timeout: 120_000 })
    : spawnSync('bash', ['-s', '--', ...args], { encoding: 'utf8', env: { ...s.env, ...extra }, cwd: s.work, timeout: 120_000, input });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  const lines = (r.stdout ?? '').split('\n').filter((l) => l !== '');
  const verdicts = new Map<string, 'ok' | 'STOP'>();
  for (const l of lines) {
    const m = STATUS_LINE.exec(l);
    if (m && !l.startsWith('STOP: ')) verdicts.set(m[2]!, m[1]!.trim() as 'ok' | 'STOP');
  }

  // A phone's lines.
  for (const l of out.split('\n')) expect(l.length, `a line over 90 characters: ${l}`).toBeLessThanOrEqual(90);
  // Nothing from .env, no key id, no address, no port, no machine.
  for (const [k, v] of Object.entries(SECRETS)) expect(out, `it printed ${k}'s value`).not.toContain(v);
  for (const v of [APP_HOST, KEY_ID, HOSTNAME]) expect(out, `it printed ${v}`).not.toContain(v);
  // A number is looked for outside the commit ids: the fixture's are new in each run, and one of 0-9
  // and a-f holds four given digits now and then, as in CI on 2026-12-31. No number here has seven.
  const words = out.replace(/\b[0-9a-f]{7,40}\b/g, '(a commit)');
  for (const v of [WWW_BIND, WWW_PORT, '55432', '4352m']) expect(words, `it printed ${v}`).not.toContain(v);
  expect(out, 'it printed the home directory, which names the account').not.toContain(s.env.HOME!);
  expect(out, 'it printed an IPv4 address').not.toMatch(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/);
  // Every statement a SELECT; nothing asked of Docker that changes anything.
  for (const sql of readFileSync(s.sqlLog, 'utf8').split('\n-- (end of one psql call)\n')) {
    const body = sql.replace(/^--.*$/gm, '').trim();
    if (body === '') continue;
    expect(body, 'a statement that is not a SELECT').toMatch(/^(SELECT|WITH)\b/);
    expect(body.replace(/'[^']*'/g, "''"), 'a statement that writes').not.toMatch(WRITES);
  }
  for (const call of readFileSync(s.log, 'utf8').split('\n').filter((l) => l.startsWith('docker '))) {
    expect(call, 'a docker call that changes something').not.toMatch(DOCKER_WRITES);
  }
  return { status: r.status ?? -1, out, lines, verdicts, last: lines.at(-1) ?? '' };
}

const stopsOf = (r: Run): string[] => [...r.verdicts].filter(([, v]) => v === 'STOP').map(([k]) => k);
const lineOf = (r: Run, check: string): string => r.lines.find((l) => STATUS_LINE.exec(l)?.[2] === check) ?? '';
const deploysLog = (s: Stage): string => readFileSync(join(s.persist, 'deploys.log'), 'utf8');

/** A run that stops on exactly these checks, and says so last. */
function expectStops(r: Run, ...checks: string[]): void {
  expect(stopsOf(r).sort(), r.out).toEqual([...checks].sort());
  expect(r.status, r.out).toBe(1);
  expect(r.last).toBe(`STOP: ${checks.length} of ${r.verdicts.size} checks failed`);
}

// ===========================================================================
// A healthy live passes
// ===========================================================================

describe('a live that is as it should be passes every phase, and says so last', () => {
  it(
    'before: the checkout, the tag, the shell, .env, the timers, the copy, the hold, the database, the images, the site, the app, the credentials and the dry run',
    () => {
      const s = stage('before');
      const r = run(s, ['before', NEXT.tag]);
      expect(stopsOf(r), r.out).toEqual([]);
      expect([...r.verdicts.keys()]).toEqual([
        'checkout',
        'last deploy',
        'tag',
        'node and pnpm',
        'this shell',
        'runner',
        '.env',
        '.env readers',
        'timers',
        'daily duties',
        'copy',
        'copy take',
        'hold',
        'migrations',
        'pg-boss',
        'images',
        'site',
        'worker size',
        'app',
        'credentials',
        'keys',
        'dry run',
      ]);
      expect(r.status).toBe(0);
      expect(r.last).toBe(`ALL OK (${r.verdicts.size} checks)`);
      expect(lineOf(r, 'copy take')).toMatch(/keeps/);
      expect(lineOf(r, 'dry run')).toMatch(/one-way/);
      // The take was asked, as a dry run, and the deploy's own dry run too.
      const calls = readFileSync(s.log, 'utf8');
      expect(calls).toContain(`deploy-live --dry-run ${NEXT.tag}`);
      // Nothing written: deploys.log as it was.
      expect(deploysLog(s).split('\n').filter((l) => l.startsWith('#'))).toEqual([]);
    },
    CASE_MS,
  );

  it(
    'after: the deploy, the copy, the containers, the site and its pages, the database, the jobs, the sign-in service, the credentials and the visits; then it cites the Release',
    () => {
      const s = stage('after');
      const r = run(s, ['after', NEXT.tag]);
      expect(stopsOf(r), r.out).toEqual([]);
      expect([...r.verdicts.keys()]).toEqual([
        'deploy',
        'checkout',
        'copy',
        'api and worker',
        'worker size',
        'settings',
        'images',
        'site',
        'site pages',
        'app',
        'migrations',
        'pg-boss',
        'row security',
        'jobs',
        'tick',
        'schema refusals',
        'sign-in service',
        'credentials',
        'keys',
        'visits',
        'deploys.log',
      ]);
      expect(r.status).toBe(0);
      expect(r.last).toBe(`ALL OK (${r.verdicts.size} checks)`);
      expect(lineOf(r, 'copy')).toMatch(/gone by \d{4}-\d\d-\d\d/);
      const cited = deploysLog(s).split('\n').filter((l) => l.startsWith('# '));
      expect(cited).toHaveLength(1);
      const at = /^# \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ /.exec(cited[0]!)?.[0];
      expect(at, cited[0]).toBeDefined();
      expect(cited[0]!.slice(at!.length).startsWith(`${NEXT.tag} ${commitOf(NEXT)}: Release run `), cited[0]).toBe(true);
      expect(cited[0]).toContain(`Release run ${RELEASE_RUN}; Proved by: ${PROVED_BY}; ${WAIVER}`);
      expect(cited[0]).not.toContain('\t');
    },
    CASE_MS,
  );

  it(
    "afternoon: the deploy still the one that took, the hold lifted, the daily duties since, the runner back with this tag's list, the copy and why, the visits, the jobs",
    () => {
      const s = stage('afternoon');
      const r = run(s, ['afternoon', NEXT.tag]);
      expect(stopsOf(r), r.out).toEqual([]);
      expect([...r.verdicts.keys()]).toEqual(['deploy', 'hold', 'daily duties', 'timers', 'runner', "runner's list", 'copy', 'visits', 'jobs']);
      expect(lineOf(r, "runner's list")).toBe("ok   runner's list: this tag's, and the runner started with it");
      expect(r.status).toBe(0);
      expect(r.last).toBe(`ALL OK (${r.verdicts.size} checks)`);
      expect(lineOf(r, 'copy')).toMatch(/kept, day \d of 7: no pass since the deploy yet/);
    },
    CASE_MS,
  );

  it(
    'hold: on and drained',
    () => {
      const s = stage('hold');
      const r = run(s, ['hold']);
      expect([...r.verdicts]).toEqual([['hold', 'ok']]);
      expect(r.last).toBe('ALL OK (1 checks)');
      expect(r.status).toBe(0);
    },
    CASE_MS,
  );

  it(
    'before runs from a pipe, the copy in the tag, from a checkout that has none of its own',
    () => {
      const s = stage('before');
      const script = git(s.work, 'show', `${NEXT.tag}:${SCRIPT_PATH}`);
      const r = run(s, ['before', NEXT.tag], {}, `${script}\n`);
      expect(stopsOf(r), r.out).toEqual([]);
      expect(r.last).toBe(`ALL OK (${r.verdicts.size} checks)`);
    },
    CASE_MS,
  );

  it(
    'usage: no phase, an unknown one, a phase without its tag, or a name that is not a tag is exit 2, and nothing is asked',
    () => {
      const s = stage('hold');
      for (const args of [[], ['now'], ['before'], ['after', 'not a tag'], ['hold', 'v1']]) {
        const r = run(s, args);
        expect(r.status, `${args.join(' ')}: ${r.out}`).toBe(2);
        expect(r.out).toMatch(/usage: /);
      }
      expect(readFileSync(s.log, 'utf8')).toBe('');
    },
    CASE_MS,
  );
});

// ===========================================================================
// Each finding stops it, by its own check
// ===========================================================================

describe('before: what stops a deploy before anything moves', () => {
  it(
    'a lightweight tag on origin',
    () => {
      const s = stage('before');
      const origin = join(s.root, 'origin.git');
      git(origin, 'tag', '-f', NEXT.tag, commitOf(NEXT));
      git(s.work, 'tag', '-d', NEXT.tag);
      git(s.work, 'fetch', '-q', '--tags', 'origin');
      const r = run(s, ['before', NEXT.tag]);
      expect(lineOf(r, 'tag')).toMatch(/^STOP tag: .*lightweight/);
      expect(stopsOf(r)).toContain('tag');
      expect(r.status).toBe(1);
    },
    CASE_MS,
  );

  it(
    "an origin it cannot read: git's own words go under -v, never above the lines (the review of 2026-12-22)",
    () => {
      const s = stage('before');
      git(s.work, 'remote', 'set-url', 'origin', join(s.root, 'no-such-origin.git'));
      const r = run(s, ['before', NEXT.tag]);
      expect(lineOf(r, 'tag')).toMatch(/^STOP tag: /);
      expect(r.out).not.toMatch(/fatal:|does not appear/);
      const v = run(s, ['-v', 'before', NEXT.tag]);
      expect(v.out).toMatch(/^ {5}.*(fatal|does not appear)/m);
    },
    CASE_MS,
  );

  it(
    "a tag here that is not origin's: moved to another commit",
    () => {
      const s = stage('before');
      git(s.work, 'tag', '-f', '-a', NEXT.tag, '-m', 'moved', commitOf(RUNNING));
      const r = run(s, ['before', NEXT.tag]);
      expect(lineOf(r, 'tag')).toMatch(/^STOP tag: /);
      expect(r.status).toBe(1);
    },
    CASE_MS,
  );

  it(
    "the copy's note names an update deploys.log never logged after it",
    () => {
      const s = stage('before');
      rmSync(join(s.persist, 'copy-before-update'), { recursive: true });
      plantCopy(s, { before: 'v0.2.0-alpha.9' });
      const r = run(s, ['before', NEXT.tag]);
      expect(lineOf(r, 'copy')).toMatch(/^STOP copy: .*v0\.2\.0-alpha\.9/);
      expect(r.status).toBe(1);
    },
    CASE_MS,
  );

  it(
    "a copy this deploy's own take made, by a run that stopped before its line: none logged after it yet (the review of 2026-12-22)",
    () => {
      const s = stage('before');
      rmSync(join(s.persist, 'copy-before-update'), { recursive: true });
      plantCopy(s, { before: NEXT.tag, from: `${RUNNING.tag} (${commitOf(RUNNING)})`, ago: 10 * MIN });
      const r = run(s, ['before', NEXT.tag]);
      expect(lineOf(r, 'copy'), r.out).toMatch(/^ok {3}copy: before v0\.2\.0-alpha\.2, day 1 of 7/);
      // Taken before another release, with none logged after it: that one stops it.
      const t = stage('before');
      rmSync(join(t.persist, 'copy-before-update'), { recursive: true });
      plantCopy(t, { before: 'v0.2.0-alpha.9', from: `${RUNNING.tag} (${commitOf(RUNNING)})`, ago: 10 * MIN });
      expect(lineOf(run(t, ['before', NEXT.tag]), 'copy')).toBe('STOP copy: taken before v0.2.0-alpha.9; the next deploy logged is none');
    },
    CASE_MS,
  );

  it(
    "the copy's note names another release that ran than deploys.log does",
    () => {
      const s = stage('before');
      rmSync(join(s.persist, 'copy-before-update'), { recursive: true });
      plantCopy(s, { from: `${RUNNING.tag} (${commitOf(RUNNING)})` });
      const r = run(s, ['before', NEXT.tag]);
      expect(lineOf(r, 'copy')).toMatch(/^STOP copy: /);
      expect(r.status).toBe(1);
    },
    CASE_MS,
  );

  it(
    "the copy's directory holds a file its note does not name, or misses one it does",
    () => {
      for (const opts of [{ extra: 'a-dump-made-later.sql' }, { drop: true }]) {
        const s = stage('before');
        rmSync(join(s.persist, 'copy-before-update'), { recursive: true });
        plantCopy(s, opts);
        const r = run(s, ['before', NEXT.tag]);
        expect(lineOf(r, 'copy'), r.out).toMatch(/^STOP copy: .*not its note's/);
        expect(r.status).toBe(1);
      }
    },
    CASE_MS,
  );

  // Live's deploy of alpha.44 (2026-12-24) stopped on this line, with every part
  // of the copy there.
  it.each([
    ['the file a take before alpha.45 was writing the note into', 'copy-before-update.txt.partial   331 bytes'],
    [
      'a dump made by hand before the copy, gone by its own time',
      'by-hand-ownpace-live.dump   21 bytes, found here, made by hand before this copy',
    ],
  ])(
    'its note also names %s: nothing is missing',
    (_label, alsoListed) => {
      const s = stage('before');
      const plant = (opts: { drop?: boolean }) => {
        rmSync(join(s.persist, 'copy-before-update'), { recursive: true });
        plantCopy(s, { alsoListed, ...opts });
      };
      plant({});
      expect(lineOf(run(s, ['before', NEXT.tag]), 'copy')).toMatch(/^ok {3}copy: before /);
      // And a part that is gone is still said beside it.
      plant({ drop: true });
      expect(lineOf(run(s, ['before', NEXT.tag]), 'copy')).toMatch(/^STOP copy: .*\(0 extra, 1 missing\)/);
    },
    CASE_MS,
  );

  // A kept copy's last day (2026-12-23). From 5 days less an hour after it was
  // taken until 6 days less an hour, the take refuses every new update, and the
  // daily run in that day fails on `copies` to say so. Nothing is broken, and
  // one thing ends it: a run of the duties once the copy is past its limit.
  // `before` said only that the duties had failed, and to roll back.
  const LIMIT = 6 * DAY - HOUR;
  /** A stage whose copy was taken `ago`, and whose last daily run, `ran` ago, ended as it says. */
  const onItsLastDay = (ago: number, ran: number, result: string): Stage => {
    const s = stage('before');
    rmSync(join(s.persist, 'copy-before-update'), { recursive: true });
    if (ago > 0) plantCopy(s, { ago });
    dutiesRan(s, ran, result);
    return s;
  };
  const dutiesRan = (s: Stage, ran: number, result: string): void =>
    writeFileSync(join(s.persist, 'box-duties', 'last-run'), `${Math.floor((Date.now() - ran) / 1000)} ${iso(ran)} ${result}\n`);
  /** The time a line names after `from`, as epoch milliseconds. */
  const namedTime = (line: string): number => {
    const m = /from (\d{4}-\d\d-\d\d) (\d\d:\d\d) UTC/.exec(line);
    expect(m, `no time in: ${line}`).not.toBeNull();
    return Date.parse(`${m![1]}T${m![2]}:00Z`);
  };
  const RUN_THEM = 'systemctl --user start ownpace-box-duties.service';

  it(
    "a kept copy's last day: named for what it is, with the one thing to do and from when, never early and under two minutes late",
    () => {
      const s = onItsLastDay(5 * DAY + 12 * HOUR, 2 * HOUR, 'failed copies');
      const past = Math.floor((Date.now() - (5 * DAY + 12 * HOUR)) / 1000) * 1000 + LIMIT;
      const r = run(s, ['-v', 'before', NEXT.tag]);
      expectStops(r, 'daily duties', 'copy take');
      expect(lineOf(r, 'daily duties')).toMatch(/^STOP daily duties: only the copy's last day; run them once from .* UTC; -v$/);
      expect(lineOf(r, 'copy take')).toMatch(/^STOP copy take: refused: the copy's last day; a new one from .* UTC; -v$/);
      for (const check of ['daily duties', 'copy take']) {
        const named = namedTime(lineOf(r, check));
        expect(named, `${check}: it names a time the copy is not past its limit yet`).toBeGreaterThan(past);
        expect(named - past, `${check}: it names a time long after the limit`).toBeLessThan(2 * MIN);
      }
      // The command, on a line of its own to copy; and the way for a fix that cannot wait.
      expect(r.lines).toContain(`     ${RUN_THEM}`);
      expect(r.out).toContain('docs/security-fix-fast-path.md');
      // -v shows the take's own words, its directory under ~ and never the home directory itself.
      expect(r.out).toMatch(/~\/\.persistent\/ownpace-live\/copy-before-update/);
    },
    CASE_MS,
  );

  it(
    'past its limit: run them once now; and once they ran, the copy is gone and everything passes',
    () => {
      const s = onItsLastDay(LIMIT + 2 * MIN, 20 * HOUR, 'failed copies');
      const r = run(s, ['-v', 'before', NEXT.tag]);
      expectStops(r, 'daily duties');
      expect(lineOf(r, 'daily duties')).toBe('STOP daily duties: the copy is past its limit: run them once now, they delete it; -v');
      expect(r.lines).toContain(`     ${RUN_THEM}`);
      expect(lineOf(r, 'copy take')).toBe('ok   copy take: deletes one past day 6, then takes one');
      // What the duties run for the copy, the real one, and the record of a run that passed.
      const expire = spawnSync(join(s.compose, 'copy-before-update.sh'), ['expire'], { encoding: 'utf8', env: s.env, cwd: s.work });
      expect(expire.status, `${expire.stdout}${expire.stderr}`).toBe(0);
      dutiesRan(s, 0, 'passed -');
      const again = run(s, ['before', NEXT.tag]);
      expect(stopsOf(again), again.out).toEqual([]);
      expect(lineOf(again, 'copy')).toBe('ok   copy: none here; the deploy takes one');
      expect(again.last).toBe(`ALL OK (${again.verdicts.size} checks)`);
    },
    CASE_MS,
  );

  it(
    'the copy ended by hand on its last day, or a new one taken since: run them once more',
    () => {
      const gone = run(onItsLastDay(0, 2 * HOUR, 'failed copies'), ['-v', 'before', NEXT.tag]);
      expectStops(gone, 'daily duties');
      expect(lineOf(gone, 'daily duties')).toBe('STOP daily duties: failed: copies, and no copy is here now: run them once more; -v');
      expect(gone.lines).toContain(`     ${RUN_THEM}`);
      const s = onItsLastDay(0, 2 * HOUR, 'failed copies');
      plantCopy(s, { before: NEXT.tag, from: `${RUNNING.tag} (${commitOf(RUNNING)})`, ago: 10 * MIN });
      const newer = run(s, ['before', NEXT.tag]);
      expectStops(newer, 'daily duties');
      expect(lineOf(newer, 'daily duties')).toBe('STOP daily duties: failed: copies, for the copy before this one: run them once more; -v');
    },
    CASE_MS,
  );

  it(
    "anything else that failed is still said as a failure: another duty beside the copy's last day, or `copies` on a copy that is not on it",
    () => {
      const both = run(onItsLastDay(5 * DAY + 12 * HOUR, 2 * HOUR, 'failed copies,visits'), ['before', NEXT.tag]);
      expect(lineOf(both, 'daily duties')).toMatch(/^STOP daily duties: the last run, .* UTC, failed: copies, visits$/);
      const early = run(onItsLastDay(2 * DAY, 2 * HOUR, 'failed copies'), ['before', NEXT.tag]);
      expect(lineOf(early, 'daily duties')).toMatch(/^STOP daily duties: the last run, .* UTC, failed: copies$/);
    },
    CASE_MS,
  );

  it(
    'no hold yet: the hold and the dry run stop, and every other check still says what it found',
    () => {
      const s = stage('before');
      writeFileSync(
        join(s.stub, 'sql', 'before'),
        readFileSync(join(s.stub, 'sql', 'before'), 'utf8').replace('holds|1', 'holds|0').replace(/hold_age\|\d+/, 'hold_age|-1'),
      );
      // The images the tag builds here are named before the hold is asked.
      writeFileSync(
        join(s.stub, 'deploy-live.dry.out'),
        [
          `[deploy-live]   ${NEXT.postgres}: not here; the deploy would build it from deploy/compose/postgres/Dockerfile at ${NEXT.tag}, before anything moves`,
          '[deploy-live] refused: no hold is open. Start it first, on the support screen under Hold new passes, with a sentence in Dutch, then wait for the drain.',
          '',
        ].join('\n'),
      );
      writeFileSync(join(s.stub, 'deploy-live.dry.rc'), '1');
      const r = run(s, ['before', NEXT.tag]);
      expectStops(r, 'hold', 'dry run');
      expect(lineOf(r, 'hold')).toMatch(/none open/);
      expect(lineOf(r, 'dry run')).toBe('STOP dry run: refused: no hold is open; 1 image(s) to build');
    },
    CASE_MS,
  );

  it(
    'the drain not done: a pass still in flight, or a hold under five minutes old',
    () => {
      for (const [from, to, said] of [
        ['in_flight|0', 'in_flight|2', /2 pass\(es\) still in flight/],
        [`hold_age|${12 * 60}`, 'hold_age|90', /on for 1 min/],
      ] as const) {
        const s = stage('before');
        writeFileSync(join(s.stub, 'sql', 'before'), readFileSync(join(s.stub, 'sql', 'before'), 'utf8').replace(from, to));
        const r = run(s, ['before', NEXT.tag]);
        expect(lineOf(r, 'hold'), r.out).toMatch(said);
        expect(stopsOf(r)).toContain('hold');
      }
    },
    CASE_MS,
  );

  it(
    "the runner still on, a shell that names the runner, or one whose umask hides what it writes",
    () => {
      const s = stage('before');
      writeFileSync(join(s.stub, 'systemctl', 'runner'), 'actions.runner.example-ownpace.box.service loaded active running GitHub Actions Runner\n');
      const r = run(s, ['before', NEXT.tag], { OWNPACE_JOB_RUNNER: 'pg-boss' });
      expect(lineOf(r, 'runner')).toMatch(/^STOP runner: /);
      expect(lineOf(r, 'this shell')).toMatch(/OWNPACE_JOB_RUNNER/);
      const u = spawnSync('bash', ['-c', `umask 0027; exec "$0" before ${NEXT.tag}`, join(s.compose, SCRIPT)], {
        encoding: 'utf8',
        env: s.env,
        cwd: s.work,
      });
      expect(u.stdout).toMatch(/^STOP this shell: umask 0027/m);
    },
    CASE_MS,
  );

  it(
    "the database not on the running release's migrations, or pg-boss's schema not its version",
    () => {
      const s = stage('before');
      writeFileSync(
        join(s.stub, 'sql', 'before'),
        readFileSync(join(s.stub, 'sql', 'before'), 'utf8')
          .replace(`managed|${RUNNING.managed.at(-1)}`, `managed|${RUNNING.managed[0]}`)
          .replace(`pgboss|${RUNNING.pgboss}`, 'pgboss|47'),
      );
      const r = run(s, ['before', NEXT.tag]);
      expect(lineOf(r, 'migrations')).toMatch(/^STOP migrations: /);
      expect(lineOf(r, 'pg-boss')).toMatch(/^STOP pg-boss: 47.*48/);
    },
    CASE_MS,
  );

  it(
    'an image the way back needs is gone, and the worker would not fit the machine',
    () => {
      const s = stage('before');
      writeFileSync(join(s.stub, 'images'), `${ZITADEL}\n${PGBOUNCER}\n${NGINX}\n${RUNNING.postgres}\n`.replace(`${RUNNING.postgres}\n`, ''));
      writeFileSync(join(s.stub, 'info'), '2|16777216000\n');
      const r = run(s, ['before', NEXT.tag]);
      expect(lineOf(r, 'images')).toMatch(/^STOP images: .*not here/);
      expect(lineOf(r, 'worker size')).toMatch(/^STOP worker size: /);
    },
    CASE_MS,
  );

  it(
    '.env: a key the deploy needs not set, a rotation under way, or others can read it',
    () => {
      for (const [edit, said] of [
        [(e: string) => e.replace(/^JOBS_DB_PASSWORD=.*$/m, 'JOBS_DB_PASSWORD='), /JOBS_DB_PASSWORD/],
        [(e: string) => e.replace('SECRET_ENCRYPTION_KEY_PREVIOUS=', `SECRET_ENCRYPTION_KEY_PREVIOUS=${'b2'.repeat(32)}`), /rotation/],
      ] as const) {
        const s = stage('before');
        writeFileSync(join(s.compose, '.env'), edit(LIVE_ENV), { mode: 0o600 });
        const r = run(s, ['before', NEXT.tag]);
        expect(lineOf(r, '.env'), r.out).toMatch(said);
        expect(r.out).not.toContain('b2'.repeat(32));
      }
      const s = stage('before');
      chmodSync(join(s.compose, '.env'), 0o644);
      expect(lineOf(run(s, ['before', NEXT.tag]), '.env')).toMatch(/^STOP \.env: mode 644/);
    },
    CASE_MS,
  );

  it(
    'the app through the front answers another commit than the running release',
    () => {
      const s = stage('before');
      writeFileSync(join(s.stub, 'curl', 'app.json'), JSON.stringify({ commit: commitOf(COPY_RELEASE), version: RUNNING.version }));
      const r = run(s, ['before', NEXT.tag]);
      expect(lineOf(r, 'app')).toMatch(/^STOP app: /);
    },
    CASE_MS,
  );

  it(
    'a row no key reads, and a process that holds another key than .env names',
    () => {
      const s = stage('before');
      writeFileSync(join(s.stub, 'operator.secrets.out'), SECRETS_OUT.replace('unreadable=0', 'unreadable=1'));
      writeFileSync(join(s.stub, 'operator.secrets.rc'), '1');
      writeFileSync(join(s.stub, 'rotate-secret-key.check.out'), ROTATE_OUT('0123456789abcdef'));
      writeFileSync(join(s.stub, 'rotate-secret-key.check.rc'), '1');
      const r = run(s, ['-v', 'before', NEXT.tag]);
      expect(lineOf(r, 'credentials')).toBe('STOP credentials: a stored credential no key reads: operator.sh secrets says which');
      expect(lineOf(r, 'keys')).toMatch(/^STOP keys: /);
      expect(r.out).not.toContain('0123456789abcdef');
      // How many live stores is live's own (workplan 0184 decision 5), with -v too.
      expect(r.out).toContain('unreadable=<n>');
      expect(r.out).not.toMatch(/(checked|unreadable)=\d/);
    },
    CASE_MS,
  );
});

describe('before: a copy the deploy would keep is named with its time and its age, and stops nothing (2026-12-25)', () => {
  // Live's deploy of alpha.46 kept the copy taken before alpha.45, whose update
  // was not proven yet, and took none of its own. `before` had said `keeps the
  // copy, its update not proven yet`, and of the deploy `one-way` or
  // `reversible`: not when that copy was taken, and not that a one-way deploy's
  // way back would be that older copy. A rollback from it loses what was done
  // since the copy, not since the deploy.
  const NOTE = (s: Stage): string => join(s.persist, 'copy-before-update', 'copy-before-update.txt');
  /** The time the copy's note names, as the script says a time on `day`: with its date when that is another day. */
  const takenSaid = (s: Stage, day: string): string => {
    const taken = /^taken=(\S+)$/m.exec(readFileSync(NOTE(s), 'utf8'))![1]!;
    const hm = `${taken.slice(11, 16)} UTC`;
    return taken.slice(0, 10) === day ? hm : `${taken.slice(0, 10)} ${hm}`;
  };
  /**
   * A stage whose one copy was taken `ago`. Older than the running release's
   * deploy, it is the copy taken before that one; younger, the copy this
   * deploy's own take made in a run that stopped before its line. Each agrees
   * with deploys.log, and neither update is proven.
   */
  const withCopy = (ago: number): Stage => {
    const s = stage('before');
    rmSync(join(s.persist, 'copy-before-update'), { recursive: true });
    if (ago > AT.running) plantCopy(s, { ago });
    else plantCopy(s, { before: NEXT.tag, from: `${RUNNING.tag} (${commitOf(RUNNING)})`, ago });
    return s;
  };
  /** `before`, and the two days the run may have been on: one, unless midnight passed in it. */
  const before = (s: Stage): { r: Run; days: string[] } => {
    const first = today();
    const r = run(s, ['before', NEXT.tag]);
    return { r, days: [...new Set([first, today()])] };
  };
  const dryRun = (s: Stage, lines: string[]): void => writeFileSync(join(s.stub, 'deploy-live.dry.out'), [...lines, ''].join('\n'));
  const VERDICT = (v: string) => `[deploy-live] dry run: a deploy of ${NEXT.tag} now would be ${v}.`;
  const BUILDS = `[deploy-live]   ${NEXT.postgres}: not here; the deploy would build it from deploy/compose/postgres/Dockerfile at ${NEXT.tag}, before anything moves`;

  it(
    'which copy, and how old: in minutes in its first hour, in hours in its first two days, in days after; and all of it passes',
    () => {
      for (const [ago, old] of [
        [10 * MIN, '10 min'],
        [59 * MIN, '59 min'],
        [60 * MIN, '1 h'],
        [19 * HOUR, '19 h'],
        [47 * HOUR + 59 * MIN, '47 h'],
        [48 * HOUR, '2 days'],
        [4 * DAY, '4 days'],
      ] as const) {
        const s = withCopy(ago);
        const { r, days } = before(s);
        expect(stopsOf(r), `${old}: ${r.out}`).toEqual([]);
        expect(r.status, old).toBe(0);
        expect(
          days.map((d) => `ok   copy take: keeps the copy of ${takenSaid(s, d)} (${old} old): its update not proven`),
          `${old}: ${r.out}`,
        ).toContain(lineOf(r, 'copy take'));
        // The deploy is one-way: that copy, not one of right before it, is its way back.
        expect(lineOf(r, 'dry run'), old).toBe(`ok   dry run: passes; one-way, and its way back is the copy it keeps (${old} old)`);
      }
    },
    7 * CASE_MS,
  );

  it(
    'a copy of another day is named with its date, and one of today with its time alone',
    () => {
      // Two days old is never today. Ten minutes old is today, but for the first ten minutes of a day.
      const old = withCopy(AT.copyTaken);
      const said = /^taken=(\d{4}-\d\d-\d\d)T(\d\d:\d\d):\d\dZ$/m.exec(readFileSync(NOTE(old), 'utf8'))!;
      expect(lineOf(before(old).r, 'copy take')).toBe(
        `ok   copy take: keeps the copy of ${said[1]} ${said[2]} UTC (2 days old): its update not proven`,
      );
      const young = withCopy(10 * MIN);
      const { r, days } = before(young);
      const at = /^taken=(\d{4}-\d\d-\d\d)T(\d\d:\d\d):\d\dZ$/m.exec(readFileSync(NOTE(young), 'utf8'))!;
      if (days.length === 1 && days[0] === at[1]) {
        expect(lineOf(r, 'copy take')).toBe(`ok   copy take: keeps the copy of ${at[2]} UTC (10 min old): its update not proven`);
      } else {
        expect(lineOf(r, 'copy take')).toMatch(/^ok {3}copy take: keeps the copy of (\d{4}-\d\d-\d\d )?\d\d:\d\d UTC \(10 min old\): its update not proven$/);
      }
    },
    2 * CASE_MS,
  );

  it(
    'a reversible deploy keeps the same copy, and its dry-run line names no way back: the release before it is one',
    () => {
      const s = withCopy(19 * HOUR);
      dryRun(s, [VERDICT('reversible')]);
      const { r } = before(s);
      expect(stopsOf(r), r.out).toEqual([]);
      expect(lineOf(r, 'copy take')).toMatch(/^ok {3}copy take: keeps the copy of .* UTC \(19 h old\): its update not proven$/);
      expect(lineOf(r, 'dry run')).toBe('ok   dry run: passes; a deploy now would be reversible');
    },
    CASE_MS,
  );

  it(
    'with no copy here the deploy takes one of its own, and a one-way deploy is said as before',
    () => {
      const s = stage('before');
      rmSync(join(s.persist, 'copy-before-update'), { recursive: true });
      const { r } = before(s);
      expect(stopsOf(r), r.out).toEqual([]);
      expect(lineOf(r, 'copy')).toBe('ok   copy: none here; the deploy takes one');
      expect(lineOf(r, 'copy take')).toBe('ok   copy take: takes one, right before the checkout');
      expect(lineOf(r, 'dry run')).toBe('ok   dry run: passes; a deploy now would be one-way');
    },
    CASE_MS,
  );

  it(
    'images to build first: said as before, and with the way back when the deploy is one-way and keeps a copy',
    () => {
      const kept = withCopy(19 * HOUR);
      dryRun(kept, [BUILDS, VERDICT('one-way')]);
      expect(lineOf(before(kept).r, 'dry run')).toBe('ok   dry run: passes, one-way; it would build 1 image(s) first; way back: the kept copy');
      const reversible = withCopy(19 * HOUR);
      dryRun(reversible, [BUILDS, VERDICT('reversible')]);
      expect(lineOf(before(reversible).r, 'dry run')).toBe('ok   dry run: passes, reversible; it would build 1 image(s) first');
      const none = stage('before');
      rmSync(join(none.persist, 'copy-before-update'), { recursive: true });
      dryRun(none, [BUILDS, VERDICT('one-way')]);
      expect(lineOf(before(none).r, 'dry run')).toBe('ok   dry run: passes, one-way; it would build 1 image(s) first');
    },
    3 * CASE_MS,
  );

  it(
    'a copy past its limit is deleted first and a new one taken: no older copy is the way back',
    () => {
      const s = withCopy(6 * DAY - HOUR + 2 * MIN);
      const { r } = before(s);
      expect(lineOf(r, 'copy take')).toBe('ok   copy take: deletes one past day 6, then takes one');
      expect(lineOf(r, 'dry run')).toBe('ok   dry run: passes; a deploy now would be one-way');
    },
    CASE_MS,
  );

  it(
    'a copy whose note cannot be read stops on the copy, and the take is said without a time it does not have',
    () => {
      const s = withCopy(19 * HOUR);
      writeFileSync(NOTE(s), readFileSync(NOTE(s), 'utf8').replace(/^taken_epoch=\d+$/m, 'taken_epoch=soon'));
      const { r } = before(s);
      expect(lineOf(r, 'copy')).toMatch(/^STOP copy: its note's taken=, taken_epoch= or before= is not readable$/);
      expect(lineOf(r, 'copy take')).toBe('ok   copy take: keeps the copy, its update not proven yet');
      expect(lineOf(r, 'dry run')).toBe('ok   dry run: passes; a deploy now would be one-way');
    },
    CASE_MS,
  );

  it(
    'the take is asked once, as a dry run, and nothing is written for it',
    () => {
      const s = withCopy(19 * HOUR);
      const dir = join(s.persist, 'copy-before-update');
      const was = readdirSync(dir).sort();
      const note = readFileSync(NOTE(s), 'utf8');
      before(s);
      expect(readdirSync(dir).sort()).toEqual(was);
      expect(readFileSync(NOTE(s), 'utf8')).toBe(note);
      // The script holds the take's dry run in one place, which both lines read.
      const script = readFileSync(join(COMPOSE_DIR, SCRIPT), 'utf8');
      expect(script.match(/copy-before-update\.sh" take --dry-run/g)).toHaveLength(1);
    },
    CASE_MS,
  );
});

describe('after: what the deploy left that is not what the tag says', () => {
  it(
    'a migration the tag adds that is not applied, or applied while no hold was on',
    () => {
      for (const [state, said] of [
        ['not-applied', /0003_the_numbers\.sql not applied/],
        ['no-hold', /0003_the_numbers\.sql applied while no hold was on/],
      ] as const) {
        const s = stage('after');
        writeFileSync(
          join(s.stub, 'sql', 'after'),
          readFileSync(join(s.stub, 'sql', 'after'), 'utf8')
            .replace('new:managed:0003_the_numbers.sql|in-hold', `new:managed:0003_the_numbers.sql|${state}`)
            .replace(`managed|${NEXT.managed.at(-1)}`, state === 'not-applied' ? `managed|${NEXT.managed[1]}` : `managed|${NEXT.managed.at(-1)}`),
        );
        const r = run(s, ['after', NEXT.tag]);
        expect(lineOf(r, 'migrations'), r.out).toMatch(said);
        expect(r.status).toBe(1);
      }
    },
    CASE_MS,
  );

  it(
    "pg-boss's schema not at the tag's version, and a table the tag forces row security on that is not",
    () => {
      const s = stage('after');
      writeFileSync(
        join(s.stub, 'sql', 'after'),
        readFileSync(join(s.stub, 'sql', 'after'), 'utf8').replace(`pgboss|${NEXT.pgboss}`, 'pgboss|48').replace('unforced|-', 'unforced|site_visit_day'),
      );
      const r = run(s, ['after', NEXT.tag]);
      expect(lineOf(r, 'pg-boss')).toMatch(/^STOP pg-boss: 48.*49/);
      expect(lineOf(r, 'row security')).toMatch(/site_visit_day/);
      expect(r.status).toBe(1);
    },
    CASE_MS,
  );

  it(
    'a page the site does not serve as it was built',
    () => {
      const s = stage('after');
      writeFileSync(join(s.stub, 'curl', 'tamper'), 'nl/privacy.html\n');
      const r = run(s, ['after', NEXT.tag]);
      expect(lineOf(r, 'site pages')).toMatch(/^STOP site pages: .*nl\/privacy\.html/);
      expect(r.status).toBe(1);
    },
    CASE_MS,
  );

  it(
    "a page built without the tag's version and commit",
    () => {
      const s = stage('after');
      const f = join(s.work, 'site', 'dist', 'privacy.html');
      writeFileSync(f, readFileSync(f, 'utf8').replace(shortOf(NEXT), shortOf(RUNNING)));
      const r = run(s, ['after', NEXT.tag]);
      expect(lineOf(r, 'site pages')).toMatch(/^STOP site pages: .*privacy\.html/);
    },
    CASE_MS,
  );

  it(
    'the api still runs the commit before',
    () => {
      const s = stage('after');
      writeFileSync(
        join(s.stub, 'env', IDS.api),
        readFileSync(join(s.stub, 'env', IDS.api), 'utf8').replace(commitOf(NEXT), commitOf(RUNNING)),
      );
      const r = run(s, ['after', NEXT.tag]);
      expect(lineOf(r, 'api and worker')).toMatch(/^STOP api and worker: /);
      expect(r.status).toBe(1);
    },
    CASE_MS,
  );

  it(
    'a setting behind the privacy policy that the api or the worker does not run with, and one that could not be read',
    () => {
      const s = stage('after');
      const edit = (id: string, change: (env: string) => string) =>
        writeFileSync(join(s.stub, 'env', id), change(readFileSync(join(s.stub, 'env', id), 'utf8')));
      // A number of days that nothing else this prints can read as. It was 30
      // until 2026-12-25, when the copy's line said *gone by 2026-12-30* and
      // this case failed on every run for a day; it had failed for a minute
      // of every hour before, whenever a clock time in the output read :30.
      // What is asked is that the VALUE is not printed, so the value is one no
      // date, clock time or count is.
      const DAYS_SET_BY_HAND = '4321';
      edit(IDS.api, (e) => `${e}BACKUP_RETENTION_DAYS=${DAYS_SET_BY_HAND}\n`);
      edit(IDS.worker, (e) => e.replace('OWNPACE_STAGE=alpha', 'OWNPACE_STAGE=alhpa'));
      const r = run(s, ['-v', 'after', NEXT.tag]);
      expect(lineOf(r, 'settings')).toBe('STOP settings: not as published: OWNPACE_STAGE (worker), BACKUP_RETENTION_DAYS (api)');
      expectStops(r, 'settings');
      // -v says why, in settings-check.sh's own words and without the values.
      expect(r.out.replace(/\n {5}/g, '')).toContain('not a word the code knows');
      expect(r.out).not.toMatch(new RegExp(`alhpa|\\b${DAYS_SET_BY_HAND}\\b`));
      // And the output does carry dates and clock times, which is why the
      // value above may not be a number one of them can be. The deploy took
      // twenty minutes ago. In the first twenty minutes of a day that was
      // yesterday, and its time has its date before it: until 2026-12-26 this
      // asked for the time alone, and failed in those minutes of every day.
      expect(r.out).toMatch(/gone by \d{4}-\d\d-\d\d/);
      expect(r.out).toMatch(/took at (\d{4}-\d\d-\d\d )?\d\d:\d\d UTC/);

      const t = stage('after');
      rmSync(join(t.stub, 'ps', 'worker'));
      expect(lineOf(run(t, ['after', NEXT.tag]), 'settings')).toMatch(/^STOP settings: not read/);
    },
    CASE_MS,
  );

  it(
    'the database still on the image before, and the site made before the hold',
    () => {
      const s = stage('after');
      writeFileSync(join(s.stub, 'inspect', IDS.postgres), inspectLine({ image: RUNNING.postgres }));
      writeFileSync(join(s.stub, 'inspect', IDS.site), inspectLine({ image: NGINX, started: 2 * DAY, user: '101:101' }));
      const r = run(s, ['after', NEXT.tag]);
      expect(lineOf(r, 'images')).toMatch(/^STOP images: postgres/);
      expect(lineOf(r, 'site')).toMatch(/^STOP site: .*before the hold/);
    },
    CASE_MS,
  );

  it(
    'the key the api holds is not the one .env names',
    () => {
      const s = stage('after');
      writeFileSync(join(s.stub, 'rotate-secret-key.check.out'), ROTATE_OUT('0123456789abcdef'));
      writeFileSync(join(s.stub, 'rotate-secret-key.check.rc'), '1');
      const r = run(s, ['-v', 'after', NEXT.tag]);
      expect(lineOf(r, 'keys')).toMatch(/^STOP keys: /);
      expect(r.out).not.toContain('0123456789abcdef');
      expect(r.status).toBe(1);
    },
    CASE_MS,
  );

  it(
    'a queue with a run failed since the hold, and a queue not made yet',
    () => {
      const s = stage('after');
      writeFileSync(join(s.stub, 'operator.jobs.out'), JOBS_OUT(2));
      writeFileSync(join(s.stub, 'sql', 'after'), readFileSync(join(s.stub, 'sql', 'after'), 'utf8').replace('failed_new|none', 'failed_new|managed-sync-tick:2'));
      const r = run(s, ['after', NEXT.tag]);
      expect(lineOf(r, 'jobs')).toMatch(/^STOP jobs: failed since the hold: managed-sync-tick:2$/);
      const t = stage('after');
      writeFileSync(join(t.stub, 'operator.jobs.out'), JOBS_OUT().replace(/^managed-digest .*$/m, 'managed-digest             not made yet'));
      expect(lineOf(run(t, ['after', NEXT.tag]), 'jobs')).toMatch(/not made yet/);
    },
    CASE_MS,
  );

  it(
    "a migration's own failed run is said and stops nothing, one of the service's own beside it does, and so does an afternoon on which no pass succeeded",
    () => {
      const failedNew = (s: Stage, phase: string, value: string, passes = 0): void => {
        const file = join(s.stub, 'sql', phase);
        writeFileSync(file, readFileSync(file, 'utf8').replace('failed_new|none', `failed_new|${value}`).replace('passes_since|0', `passes_since|${passes}`));
      };
      const said = (phase: 'after' | 'afternoon', value: string, passes?: number): { line: string | undefined; stops: string[] } => {
        const s = stage(phase);
        failedNew(s, phase, value, passes);
        const r = run(s, [phase, NEXT.tag]);
        return { line: lineOf(r, 'jobs'), stops: stopsOf(r) };
      };
      const goesOn = "ok   jobs: 2 queues, none of the service's own failed; 3 run(s) of migrations did";
      expect(said('after', 'run-confirmation:1 run-delta-sync:2')).toEqual({ line: goesOn, stops: [] });
      expect(said('afternoon', 'run-confirmation:1 run-delta-sync:2', 5)).toEqual({ line: goesOn, stops: [] });
      expect(said('afternoon', 'run-delta-sync:2', 0)).toEqual({
        line: 'STOP jobs: 2 run(s) of migrations failed since the hold, no pass succeeded',
        stops: ['jobs'],
      });
      for (const phase of ['after', 'afternoon'] as const) {
        expect(said(phase, 'managed-digest:1 run-delta-sync:2', 5), phase).toEqual({
          line: 'STOP jobs: failed since the hold: managed-digest:1',
          stops: ['jobs'],
        });
      }
      // The names are the catalog's: a queue somebody asks for, and a schedule of the service's own.
      for (const job of JOB_CATALOG) expect(job.name.startsWith('run-'), job.name).toBe(job.kind === 'on-demand');
    },
    CASE_MS,
  );

  it(
    "runs that failed before the hold are pg-boss's to keep for a week, not this deploy's: after and afternoon go on (the review of 2026-12-22)",
    () => {
      for (const phase of ['after', 'afternoon'] as const) {
        const s = stage(phase);
        writeFileSync(join(s.stub, 'operator.jobs.out'), JOBS_OUT(2));
        const r = run(s, [phase, NEXT.tag]);
        expect(lineOf(r, 'jobs'), r.out).toBe('ok   jobs: 2 queues, none failed since the hold (older kept: 2)');
        const t = stage(phase);
        writeFileSync(join(t.stub, 'sql', phase), readFileSync(join(t.stub, 'sql', phase), 'utf8').replace('failed_new|none', 'failed_new|?'));
        expect(lineOf(run(t, [phase, NEXT.tag]), 'jobs')).toMatch(/^STOP jobs: the hold that covered the deploy was not read$/);
      }
    },
    CASE_MS,
  );

  it(
    'the visits: the last count failed, none since the deploy, or no row for today',
    () => {
      const s = stage('after');
      writeFileSync(
        join(s.stub, 'journal', 'ownpace-box-checks'),
        `${journalLine(MIN, "visits: not counted (exit 1), the next run counts again: FAIL: the day totals could not be written to the database")}\n`,
      );
      const r = run(s, ['-v', 'after', NEXT.tag]);
      expect(lineOf(r, 'visits')).toMatch(/^STOP visits: .*exit 1/);
      // -v folds a long line: read it unfolded.
      expect(r.out.replace(/\n {5}/g, '')).toContain('the day totals could not be written');

      const t = stage('after');
      writeFileSync(join(t.stub, 'journal', 'ownpace-box-checks'), '');
      expect(lineOf(run(t, ['after', NEXT.tag]), 'visits')).toMatch(/none since the deploy/);

      const u = stage('after');
      writeFileSync(join(u.stub, 'sql', 'after'), readFileSync(join(u.stub, 'sql', 'after'), 'utf8').replace(`visit_day|${today()}`, 'visit_day|2026-12-01'));
      expect(lineOf(run(u, ['after', NEXT.tag]), 'visits')).toMatch(/today/);
    },
    CASE_MS,
  );

  it(
    "a deploy that did not take: nothing is cited, and it says why",
    () => {
      const s = stage('after');
      writeFileSync(join(s.persist, 'deploys.log'), deploysLog(s).replace(/\ttook\tone-way\n$/, '\tdid-not-take\tone-way\n'));
      const r = run(s, ['after', NEXT.tag]);
      expect(lineOf(r, 'deploy')).toMatch(/^STOP deploy: .*did not take/);
      expect(lineOf(r, 'deploys.log')).toMatch(/^STOP deploys\.log: /);
      expect(deploysLog(s)).not.toMatch(/^# /m);
    },
    CASE_MS,
  );
});

describe('it writes one line, once', () => {
  it(
    'after cites the Release in deploys.log the first time and never again, however often it runs',
    () => {
      const s = stage('after');
      const before = deploysLog(s);
      const first = run(s, ['after', NEXT.tag]);
      expect(lineOf(first, 'deploys.log')).toMatch(/one line added/);
      const second = run(s, ['after', NEXT.tag]);
      expect(lineOf(second, 'deploys.log')).toMatch(/cited already/);
      run(s, ['-v', 'after', NEXT.tag]);
      const after = deploysLog(s);
      expect(after.startsWith(before)).toBe(true);
      expect(after.slice(before.length).split('\n').filter(Boolean)).toHaveLength(1);
      // The readers of deploys.log skip it: it is no deploy's line.
      for (const l of after.split('\n').filter((x) => x.startsWith('#'))) expect(l.split('\t')).toHaveLength(1);
    },
    CASE_MS,
  );

  it(
    'before, afternoon and hold write nothing: deploys.log, the copy and the checkout as they were',
    () => {
      for (const [phase, args] of [
        ['before', ['before', NEXT.tag]],
        ['afternoon', ['afternoon', NEXT.tag]],
        ['hold', ['hold']],
      ] as const) {
        const s = stage(phase);
        const log = deploysLog(s);
        const note = readFileSync(join(s.persist, 'copy-before-update', 'copy-before-update.txt'), 'utf8');
        run(s, [...args]);
        expect(deploysLog(s)).toBe(log);
        expect(readFileSync(join(s.persist, 'copy-before-update', 'copy-before-update.txt'), 'utf8')).toBe(note);
        expect(git(s.work, 'status', '--porcelain')).toBe('');
      }
    },
    CASE_MS,
  );
});

describe('afternoon: after the first daily duties since the deploy', () => {
  it(
    'the hold still on after the deploy stops it',
    () => {
      const s = stage('afternoon');
      writeFileSync(
        join(s.stub, 'sql', 'afternoon'),
        answers({ superuser: 'yes', holds: 1, hold_since: iso(AT.holdStarted), lifted_since_took: 'no', passes_since: 0, visit_day: today(), failed_new: 'none' }),
      );
      const r = run(s, ['afternoon', NEXT.tag]);
      expect(lineOf(r, 'hold')).toMatch(/^STOP hold: still on/);
      expect(r.status).toBe(1);
    },
    CASE_MS,
  );

  it(
    'the daily duties not run since the deploy, or failed',
    () => {
      const s = stage('afternoon');
      const at = Math.floor((Date.now() - HOUR) / 1000);
      writeFileSync(join(s.persist, 'box-duties', 'last-run'), `${at} ${iso(HOUR)} failed visits\n`);
      expect(lineOf(run(s, ['afternoon', NEXT.tag]), 'daily duties')).toMatch(/^STOP daily duties: .*failed: visits/);
      // The duties passed two hours ago; the deploy took half an hour ago.
      const t = stage('afternoon');
      const old = Math.floor((Date.now() - 2 * HOUR) / 1000);
      writeFileSync(join(t.persist, 'box-duties', 'last-run'), `${old} ${iso(2 * HOUR)} passed -\n`);
      const relogged = deploysLog(t)
        .split('\n')
        .map((l) => (l.split('\t')[1] === NEXT.tag ? [iso(30 * MIN), ...l.split('\t').slice(1)].join('\t') : l))
        .join('\n');
      writeFileSync(join(t.persist, 'deploys.log'), relogged);
      expect(lineOf(run(t, ['afternoon', NEXT.tag]), 'daily duties')).toMatch(/not run since the deploy/);
    },
    CASE_MS,
  );

  it(
    'the copy gone with the box checks saying the update is proven is ok; gone without a word stops it',
    () => {
      const s = stage('afternoon');
      rmSync(join(s.persist, 'copy-before-update'), { recursive: true });
      writeFileSync(
        join(s.stub, 'journal', 'ownpace-box-checks'),
        `${journalLine(30 * MIN, `told the owner: Update proven: ${NEXT.tag}`)}\n${journalLine(MIN, COUNTED('2026-12-21'))}\n`,
      );
      expect(lineOf(run(s, ['afternoon', NEXT.tag]), 'copy')).toMatch(/^ok {3}copy: deleted, the update proven/);
      const t = stage('afternoon');
      rmSync(join(t.persist, 'copy-before-update'), { recursive: true });
      expect(lineOf(run(t, ['afternoon', NEXT.tag]), 'copy')).toMatch(/^STOP copy: gone/);
    },
    CASE_MS,
  );

  it(
    'the runner not started again, and the visits files gone',
    () => {
      const s = stage('afternoon');
      writeFileSync(join(s.stub, 'systemctl', 'runner'), `${RUNNER_UNIT} loaded inactive dead GitHub Actions Runner\n`);
      rmSync(join(s.persist, 'site-visits', 'trends.html'));
      const r = run(s, ['afternoon', NEXT.tag]);
      expectStops(r, 'runner', "runner's list", 'visits');
      expect(lineOf(r, "runner's list")).toBe("STOP runner's list: this tag's, but the runner is not running");
    },
    CASE_MS,
  );

  it(
    "the runner's own list not installed, older than the tag's, or not taken by the runner that runs: each says what to do, and names no directory",
    () => {
      const cases: Array<[string, (s: Stage) => void, RegExp]> = [
        [
          'not installed',
          (s) => writeFileSync(join(s.env.HOME!, RUNNER_DIR, '.env'), 'LANG=C.UTF-8\n'),
          /^STOP runner's list: not installed: deploy\/runner\/install-job-hook\.sh, then restart it$/,
        ],
        [
          "not the tag's",
          (s) => {
            const hook = join(s.env.HOME!, RUNNER_DIR, 'ownpace-job-started.sh');
            rmSync(hook);
            writeFileSync(hook, '#!/usr/bin/env bash\nexit 0\n', { mode: 0o500 });
            const put = new Date(Date.now() - 2 * HOUR);
            utimesSync(hook, put, put);
          },
          /^STOP runner's list: not this tag's: deploy\/runner\/install-job-hook\.sh, then restart it$/,
        ],
        [
          'installed after the runner started',
          (s) => writeFileSync(join(s.stub, 'systemctl', 'started'), `${systemdTime(Date.now() - 3 * HOUR)}\n`),
          /^STOP runner's list: not in use: the runner started before it; restart it when idle$/,
        ],
        [
          'a start systemd does not give',
          (s) => writeFileSync(join(s.stub, 'systemctl', 'started'), '\n'),
          /^STOP runner's list: this tag's; whether the runner took it is not known: -v says why$/,
        ],
      ];
      for (const [what, change, line] of cases) {
        const s = stage('afternoon');
        change(s);
        const r = run(s, ['-v', 'afternoon', NEXT.tag]);
        expect(stopsOf(r), `${what}: ${r.out}`).toEqual(["runner's list"]);
        expect(lineOf(r, "runner's list"), what).toMatch(line);
        expect(r.out, what).not.toContain(s.env.HOME!);
        expect(r.out, what).not.toContain(RUNNER_DIR);
      }
    },
    CASE_MS,
  );

  it(
    'no runner on this machine: nothing to check, and no directory looked for',
    () => {
      const s = stage('afternoon');
      writeFileSync(join(s.stub, 'systemctl', 'runner'), '');
      rmSync(join(s.env.HOME!, RUNNER_DIR), { recursive: true });
      const r = run(s, ['afternoon', NEXT.tag]);
      expect(lineOf(r, 'runner')).toBe('ok   runner: none on this machine');
      expect(lineOf(r, "runner's list")).toBe("ok   runner's list: no runner on this machine");
      expect(stopsOf(r), r.out).toEqual([]);
    },
    CASE_MS,
  );
});

describe('hold: read, never moved', () => {
  it(
    'not drained yet stops it; none open is ok, with when it was last lifted',
    () => {
      const s = stage('hold');
      writeFileSync(join(s.stub, 'sql', 'hold'), readFileSync(join(s.stub, 'sql', 'hold'), 'utf8').replace('in_flight|0', 'in_flight|1'));
      expect(lineOf(run(s, ['hold']), 'hold')).toMatch(/^STOP hold: .*1 pass\(es\) still in flight/);
      const t = stage('hold');
      writeFileSync(join(t.stub, 'sql', 'hold'), answers({ superuser: 'yes', holds: 0, hold_age: -1, in_flight: 0, waiting: 0, last_lift: iso(3 * MIN) }));
      const r = run(t, ['hold']);
      expect(lineOf(r, 'hold')).toMatch(/^ok {3}hold: none open; last lifted/);
      expect(r.status).toBe(0);
    },
    CASE_MS,
  );

  it(
    'a database it cannot read stops it, and is never taken for a hold that is off',
    () => {
      const s = stage('hold');
      writeFileSync(join(s.stub, 'sql', 'hold.fail'), '');
      const r = run(s, ['-v', 'hold']);
      expect(lineOf(r, 'hold')).toMatch(/^STOP hold: the database could not be read/);
      expect(r.status).toBe(1);
    },
    CASE_MS,
  );
});

describe('-v says what a STOP read, and still nothing secret', () => {
  it(
    "under each STOP, what that check read, indented; under each ok, nothing",
    () => {
      const s = stage('after');
      writeFileSync(join(s.stub, 'operator.jobs.out'), JOBS_OUT(3));
      writeFileSync(join(s.stub, 'sql', 'after'), readFileSync(join(s.stub, 'sql', 'after'), 'utf8').replace('failed_new|none', 'failed_new|managed-sync-tick:3'));
      const r = run(s, ['-v', 'after', NEXT.tag]);
      const at = r.lines.findIndex((l) => l.startsWith('STOP jobs: '));
      expect(at).toBeGreaterThanOrEqual(0);
      expect(r.lines[at + 1]).toMatch(/^ {5}\S/);
      expect(r.lines.slice(at + 1).join('\n')).toContain('managed-sync-tick');
      expect(r.out).not.toContain('localhost:');
      // An ok line is followed by a status line or the verdict, never a detail.
      r.lines.forEach((l, i) => {
        if (l.startsWith('ok   ')) expect(r.lines[i + 1]).toMatch(/^(ok {3}|STOP |STOP: |ALL OK)/);
      });
    },
    CASE_MS,
  );
});

// ===========================================================================
// Its SQL is the real schema's
// ===========================================================================

describe("every statement it sends runs on the real schema, and answers in the shape it reads", () => {
  let dataDir: string;
  beforeAll(async () => {
    dataDir = join(tempDir('deploy-check-db-'), 'pg');
    const driver = pgliteDriver({ dataDir, engine: POSTGRESQL_18 });
    await runMigrations({ driver, logger: () => {} });
    await runManagedMigrations({ driver, logger: () => {} });
    await driver.end();
  }, PGLITE_CASE_MS);

  it(
    'before, after, afternoon and hold, replayed on PGlite with both migration chains applied',
    async () => {
      const sent: string[] = [];
      for (const [phase, args] of [
        ['before', ['before', NEXT.tag]],
        ['after', ['after', NEXT.tag]],
        ['afternoon', ['afternoon', NEXT.tag]],
        ['hold', ['hold']],
      ] as const) {
        const s = stage(phase);
        run(s, [...args]);
        sent.push(...readFileSync(s.sqlLog, 'utf8').split('\n-- (end of one psql call)\n').filter((q) => /^-- deploy-check: /m.test(q)));
      }
      expect(sent.map((q) => /^-- deploy-check: (\w+)/m.exec(q)![1]).sort()).toEqual(['after', 'afternoon', 'before', 'hold']);
      const db = new PGlite(dataDir, { extensions: { pgcrypto } });
      try {
        for (const q of sent) {
          const r = await db.query(q, [], { rowMode: 'array' });
          expect(r.rows.length, q).toBeGreaterThan(1);
          for (const row of r.rows) {
            expect(row, q).toHaveLength(2);
            expect(String(row[0]), q).toMatch(/^[a-z_]+(:[a-z]+:[0-9]{4}_[a-z0-9_]+\.sql)?$/);
            expect(row[1] === null ? 'null' : 'a value', `${String(row[0])} answered NULL`).toBe('a value');
          }
        }
      } finally {
        await db.close();
      }
    },
    PGLITE_CASE_MS,
  );

  it(
    "the jobs it waits for are deploy-live.sh's, in the same words, and a read-back's next part is none of them (2026-12-23)",
    async () => {
      // Two copies of one question: read from a pipe, this script has the
      // running release's helpers, so it cannot take the words from one of them.
      const asks = (name: string): string => {
        const text = readFileSync(join(REPO_ROOT, 'deploy/compose', name), 'utf8');
        const all = [...text.matchAll(/'SELECT count\(\*\) AS n FROM pgboss\.job (WHERE (?:''|[^'])*)'/g)];
        expect(all, name).toHaveLength(1);
        return all[0]![1]!;
      };
      expect(asks('deploy-check.sh')).toBe(asks('deploy-live.sh'));

      const s = stage('hold');
      run(s, ['hold']);
      const sql = readFileSync(s.sqlLog, 'utf8')
        .split('\n-- (end of one psql call)\n')
        .find((q) => /^-- deploy-check: hold$/m.test(q));
      expect(sql, 'hold sent no statement').toBeDefined();
      const db = new PGlite(dataDir, { extensions: { pgcrypto } });
      const waiting = async (): Promise<string> =>
        String((await db.query(sql!, [], { rowMode: 'array' })).rows.find((row) => row[0] === 'waiting')![1]);
      try {
        await db.exec('BEGIN');
        expect(await waiting()).toBe('-');
        await db.exec(`CREATE SCHEMA pgboss;
          CREATE TABLE pgboss.schedule (name text NOT NULL);
          CREATE TABLE pgboss.job (name text NOT NULL, state text NOT NULL, start_after timestamptz NOT NULL DEFAULT now());
          INSERT INTO pgboss.schedule VALUES ('managed-sync-tick');
          INSERT INTO pgboss.job (name, state) VALUES ('managed-sync-tick', 'created'), ('run-delta-sync', 'completed');
          INSERT INTO pgboss.job VALUES ('run-confirmation', 'created', now() + interval '5 minutes');`);
        expect(await waiting(), 'a job that waits for its time was waited for').toBe('0');
        await db.exec("INSERT INTO pgboss.job (name, state) VALUES ('run-confirmation', 'created'), ('run-verification', 'active');");
        expect(await waiting()).toBe('2');
      } finally {
        await db.exec('ROLLBACK');
        await db.close();
      }
    },
    PGLITE_CASE_MS,
  );

  it(
    'a file the tag adds counts as applied under a hold when any hold was on then, the one of a deploy that did not take included (2026-12-23)',
    async () => {
      const s = stage('after');
      run(s, ['after', NEXT.tag]);
      const sql = readFileSync(s.sqlLog, 'utf8')
        .split('\n-- (end of one psql call)\n')
        .find((q) => /^-- deploy-check: after$/m.test(q));
      expect(sql, 'after sent no statement').toBeDefined();
      const db = new PGlite(dataDir, { extensions: { pgcrypto } });
      const file = async (): Promise<string> =>
        String((await db.query(sql!, [], { rowMode: 'array' })).rows.find((row) => row[0] === 'new:managed:0003_the_numbers.sql')![1]);
      const at = (msAgo: number) => `'${iso(msAgo)}'::timestamptz`;
      const applied = (msAgo: number) =>
        db.exec(`DELETE FROM managed_schema_migrations WHERE version = '0003_the_numbers.sql';
          INSERT INTO managed_schema_migrations (version, applied_at) VALUES ('0003_the_numbers.sql', ${at(msAgo)});`);
      try {
        await db.exec('BEGIN');
        expect(await file()).toBe('not-applied');
        // The first run's hold, lifted after it did not take; then the hold of the run that took.
        await db.exec(`INSERT INTO platform_pause (started_at, ended_at, started_by) VALUES
          (${at(AT.holdStarted + 3 * HOUR)}, ${at(AT.holdStarted + 2 * HOUR)}, 'a test'), (${at(AT.holdStarted)}, NULL, 'a test');`);
        await applied(AT.holdStarted - MIN);
        expect(await file()).toBe('in-hold');
        await applied(AT.holdStarted + 2.5 * HOUR);
        expect(await file(), 'applied by the run that did not take, under its own hold').toBe('in-hold');
        await applied(AT.holdStarted + HOUR);
        expect(await file(), 'applied between the two holds').toBe('no-hold');
      } finally {
        await db.exec('ROLLBACK');
        await db.close();
      }
    },
    PGLITE_CASE_MS,
  );

  it(
    "the runs failed since the hold that covered the deploy, and not those pg-boss keeps from before it (the review of 2026-12-22)",
    async () => {
      const s = stage('after');
      run(s, ['after', NEXT.tag]);
      const sql = readFileSync(s.sqlLog, 'utf8')
        .split('\n-- (end of one psql call)\n')
        .find((q) => /^-- deploy-check: after$/m.test(q));
      expect(sql, 'after sent no statement').toBeDefined();
      const db = new PGlite(dataDir, { extensions: { pgcrypto } });
      const failedNew = async (): Promise<string> =>
        String((await db.query(sql!, [], { rowMode: 'array' })).rows.find((row) => row[0] === 'failed_new')![1]);
      try {
        await db.exec('BEGIN');
        // Before pg-boss's schema exists, and with it but no hold before the deploy.
        expect(await failedNew()).toBe('-');
        await db.exec('CREATE SCHEMA pgboss; CREATE TABLE pgboss.job (name text NOT NULL, state text NOT NULL, completed_on timestamptz);');
        expect(await failedNew()).toBe('?');
        const at = (msAgo: number) => `'${iso(msAgo)}'::timestamptz`;
        await db.exec(`INSERT INTO platform_pause (started_at, ended_at, started_by) VALUES (${at(3 * DAY)}, ${at(3 * DAY - HOUR)}, 'a test'), (${at(AT.holdStarted)}, NULL, 'a test');`);
        expect(await failedNew()).toBe('none');
        await db.exec(
          `INSERT INTO pgboss.job (name, state, completed_on) VALUES ('managed-sync-tick', 'failed', ${at(2 * HOUR)}), ('managed-digest', 'failed', ${at(2 * DAY)}), ('managed-sync-tick', 'completed', ${at(5 * MIN)});`,
        );
        expect(await failedNew(), 'a run that failed before the hold counted as this deploy\'s').toBe('none');
        await db.exec(
          `INSERT INTO pgboss.job (name, state, completed_on) VALUES ('managed-sync-tick', 'failed', ${at(10 * MIN)}), ('managed-sync-tick', 'failed', ${at(AT.holdStarted)}), ('managed-digest', 'failed', ${at(MIN)});`,
        );
        expect(await failedNew()).toBe('managed-digest:1 managed-sync-tick:2');
      } finally {
        await db.exec('ROLLBACK');
        await db.close();
      }
    },
    PGLITE_CASE_MS,
  );

  it(
    "a release carrying the repository's own migrations: every table they force row security on is forced on a database both chains migrated, and each chain ends where they do",
    async () => {
      const s = stage('after');
      const tag = 'v0.2.0-alpha.3';
      for (const chain of ['ledger', 'managed']) {
        const dir = join(s.work, 'packages', chain, 'migrations');
        rmSync(dir, { recursive: true, force: true });
        cpSync(join(REPO_ROOT, 'packages', chain, 'migrations'), dir, { recursive: true });
      }
      const pkg = JSON.parse(readFileSync(join(s.work, 'package.json'), 'utf8')) as Record<string, unknown>;
      writeFileSync(join(s.work, 'package.json'), `${JSON.stringify({ ...pkg, version: '0.2.0-alpha.3' }, null, 2)}\n`);
      git(s.work, 'add', '-A');
      git(s.work, 'commit', '-q', '-m', "the repository's own migrations");
      git(s.work, 'tag', '-a', tag, '-m', `Ownpace 0.2.0-alpha.3\n\nRelease run: ${RELEASE_RUN}\nProved by: ${PROVED_BY}\n`);
      const commit = git(s.work, 'rev-parse', 'HEAD');
      writeFileSync(join(s.persist, 'deploys.log'), `${deploysLog(s)}${[iso(5 * MIN), tag, commit, 'took', 'one-way'].join('\t')}\n`);
      run(s, ['after', tag]);
      const sql = readFileSync(s.sqlLog, 'utf8')
        .split('\n-- (end of one psql call)\n')
        .find((q) => /^-- deploy-check: after$/m.test(q));
      expect(sql, 'after sent no statement').toBeDefined();

      // What the script read from the tag's files is every table any migration forces.
      const forcedHere = new Set<string>();
      const last: Record<string, string> = {};
      for (const chain of ['ledger', 'managed']) {
        const dir = join(REPO_ROOT, 'packages', chain, 'migrations');
        const files = readdirSync(dir).filter((f) => /^[0-9]{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
        last[chain] = files.at(-1)!;
        for (const f of files) {
          for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/^\s*ALTER TABLE ONLY public\.([a-z_][a-z0-9_]*) FORCE ROW LEVEL SECURITY;/gm)) {
            forcedHere.add(m[1]!);
          }
        }
      }
      const asked = /ARRAY\[([^\]]*)\]/.exec(sql!)![1]!.split(',').map((t) => t.trim().replace(/^'|'$/g, ''));
      expect(new Set(asked)).toEqual(forcedHere);
      expect(forcedHere.size).toBeGreaterThan(50);

      const db = new PGlite(dataDir, { extensions: { pgcrypto } });
      try {
        const r = await db.query(sql!, [], { rowMode: 'array' });
        const answers = new Map(r.rows.map((row) => [String(row[0]), String(row[1])]));
        expect(answers.get('unforced'), 'a table the migrations force that the migrated database does not').toBe('-');
        expect(answers.get('ledger')).toBe(last.ledger);
        expect(answers.get('managed')).toBe(last.managed);
        expect(answers.get('superuser')).toBe('yes');
      } finally {
        await db.close();
      }
    },
    PGLITE_CASE_MS,
  );
});
