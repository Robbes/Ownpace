// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DISK THAT SAYS IT IS FILLING, AND DUTIES THAT SAY THEY FAILED (workplan
 * 0142 T3).
 *
 * Live's daily duties (`box-duties.sh`, 0132 T7) keep promises with clocks on
 * them: the identity provider's provisioning token (seven days, replaced in its
 * last three; past its deadline only a person in the console can mint another),
 * the copy before an update (never kept past day 7, and its day-6 failure is
 * the warning to roll back), the sign-in accounts privacy §9 says go after 30
 * days. Until this change a failed run said so in the user journal and nowhere
 * else: *"Nobody is told when it fails (0142 is where that changes)"*. A
 * timer that stopped, or was never enabled, said nothing at all, because
 * systemd's `OnFailure=` fires when a run fails and never when no run happens.
 * And both stacks fill one disk beside the nightly gate, which nothing watched
 * after the bring-up's preflight.
 *
 * So, on live's machine:
 *
 *   - `deploy/compose/tell-owner.sh` sends one plain-text mail through the
 *     relay the status page's alerts use (0142 T1), with the same fallbacks;
 *   - `ownpace-box-duties.service` has `OnFailure=` a template unit that runs
 *     it, so a failed run is a mail naming the duties that failed;
 *   - `deploy/compose/box-checks.sh`, every ten minutes, watches the free space
 *     on Docker's filesystem and on live's persisted directory, and the age of
 *     the duties' last pass (the dead man's switch), and once a day sends a
 *     summary of numbers. Since 0142 T4 it also watches whether live's jobs are
 *     taken, and whether clients wait in its pooler; since 2026-12-23, whether
 *     an organisation that was closed is still there after its day.
 *
 * WHAT IS ASSERTED.
 *
 *   `box-checks.sh`, in a staged checkout of live with `df`, `docker`,
 *   `systemctl`, `date` and `tell-owner.sh` replaced by stubs on PATH and
 *   beside it, as `seed-managed.unit.test.ts` stubs `docker`: 14 GB free sends
 *   one message naming the mount point; a second run at 14 GB sends nothing;
 *   16 GB sends one recovery; the floor is live's `ALERT_DISK_FREE_GB`; two
 *   paths on one filesystem are one message; a `df` or a `docker` that cannot
 *   answer is never free space and always a failed exit, and two runs in a row
 *   of it are a message of its own (one, between two that read, is a daemon
 *   restarting and the journal's); a message that could not be sent is sent
 *   again by the next run. The duties' last pass more than 26 hours ago, or
 *   none in the first 26 hours of watching, is one message, and a fresh pass
 *   arms it again. The summary goes once a day at the first run from 07:00
 *   UTC, or with `--summary`, is tried again an hour after one that could not
 *   be sent, and holds numbers only: a pattern sweep over everything it sent
 *   and printed finds no e-mail address, no UUID, no IPv4 address and no
 *   secret from the `.env`. A `docker system df -v` it cannot read is "not
 *   read", never "none". Its count of the organisations the purge passes by
 *   asks the purge's own condition, word for word, never which they are, and
 *   an answer it cannot read is "not read", never 0 (0006 §AF, question 7).
 *   It refuses, before any check, a `.env` that is not live's.
 *
 *   `tell-owner.sh`, run for real with `curl` stubbed: the relay, the login
 *   and the addresses reach curl in a config on a file descriptor, never on its
 *   command line or in its environment; STARTTLS is required on 587 and
 *   implicit TLS used on 465 or with `SMTP_SECURE=true`; the envelope sender is
 *   the bare address; the message goes with CRLF line ends (`crlf`) and a
 *   Message-ID of its own; `ALERT_*` comes before `SMTP_*` and `NOTIFY_*`, as
 *   `managed.yml` gives them to the status page; a `"` or `\` in the password
 *   reaches curl escaped; a curl that fails is a failed exit; it refuses a
 *   `.env` that is not live's, a relay that is a placeholder, and a traced
 *   shell. `--unit` composes the message systemd's template unit sends, from
 *   the record `box-duties.sh` leaves.
 *
 *   End to end: `box-checks.sh` with the real `tell-owner.sh` sends a low disk
 *   and a summary, and the bodies hold no address and no secret.
 *
 *   The copy before an update (workplan 0132 T9; the owner, 2026-10-28): every
 *   run asks `copy-before-update.sh delete-if-proven`, a stub here that prints
 *   the one line it is told to, and reads that line and nothing else of what
 *   it printed. A copy deleted is one "Update proven" naming the tag, the
 *   times, the passes and the number of files, never their names, which go to
 *   the journal; the line is kept before the mail is tried, so a mail that
 *   could not be sent goes with a later run, and until it has gone nothing
 *   more is asked. A copy kept, or none, is no mail, and the summary says why.
 *   An answer it cannot judge (a code it does not know, two lines, a time that
 *   is not one, an exit that does not match) is a NOT DONE and a failed exit,
 *   and none of it is mailed or printed. A `copy-before-update.sh` that is not
 *   there is a NOT DONE too, and the disk and the duties are still checked.
 *
 *   The website's visits so far today (workplans 0183 and 0184; the owner,
 *   2026-12-21: *"I want live stats, not just with each deploy."*): every run
 *   asks `site-visits.sh --today`, a stub in this file, last, and writes its one line
 *   in the journal. A count that fails, is refused, runs past
 *   `BOX_CHECKS_VISITS_TIMEOUT` (stopped, with what it started) or is not in
 *   the checkout is one line too, and never a mail or a failed run.
 *
 *   The jobs and the pooler (workplan 0142 T4), every run. One SELECT asks
 *   live's database for the jobs pg-boss would fetch, by pg-boss's own
 *   conditions, held to the installed release's fetch: a queue with a job due
 *   for ten minutes, none of whose jobs started in them, while none runs, is
 *   one message, a second run sends nothing, and jobs that run again are one
 *   more; a job running keeps it quiet, a hold too, and an answer it cannot
 *   read is a NOT DONE, never a message. `SHOW POOLS`, asked inside the
 *   pgbouncer container with the password from its environment, never on a
 *   command line: clients waiting a second or more at two runs in a row are
 *   one message, one run alone or a wait under a second none, and the
 *   console's own pool is never counted. The summary counts the jobs, the jobs
 *   that failed by queue, and `app_event`'s warnings and errors by level and
 *   event, in the code's own words only.
 *
 *   An erasure that is overdue (privacy §9; workplans 0085 and 0142), every
 *   run. Until 2026-12-23 a purge that failed on an organisation, or that a
 *   pass it could not ask about held back, was a line in the worker's log and
 *   nowhere else, while the day that person was promised went by. Now a closed
 *   organisation still there two hours after its day, by the purge's own
 *   condition, is one message with its id, a second run sends nothing, another
 *   one is told again, and none left is one more. An answer it cannot read is a
 *   NOT DONE, never a message and never "0". Its id is in that message only:
 *   the summary counts, and so does the journal.
 *
 *   And the summary's other lines of that day: the organisations erased in the
 *   last 24 hours, because two steps by hand follow each; whether a hold on new
 *   passes is on, and since when, because one left on stops every migration and
 *   told nobody; how many organisations are held on their own (0143 T2d), for
 *   the same reason; and what the daily duty `images` removed, from the record it
 *   leaves. None is "none", and what cannot be read is "not read".
 *
 * The units themselves, and the record `box-duties.sh` writes, are asserted in
 * `a-duty-the-gate-used-to-do.unit.test.ts`, beside the duties' own; the rows
 * in `docs/incident-runbook.md` in `a-runbook-for-every-alert.unit.test.ts`.
 *
 * Addresses here are documentation shapes: `example.test`, `100.64.0.1`.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE_DIR = join(ROOT, 'deploy/compose');
const CHECKS_REL = 'deploy/compose/box-checks.sh';
const TELL_REL = 'deploy/compose/tell-owner.sh';

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(d);
  return d;
}
afterAll(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true });
}, 60_000);

function writeExec(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  chmodSync(path, 0o755);
}

const REAL_DATE = (spawnSync('sh', ['-c', 'command -v date'], { encoding: 'utf8' }).stdout ?? '').trim() || '/usr/bin/date';

/** 2026-10-21T08:00:00Z: after the summary's hour, so a plain run on a day without one sends it. */
const NOW = Date.UTC(2026, 9, 21, 8, 0, 0) / 1000;
const HOUR = 3600;
const iso = (epoch: number): string => new Date(epoch * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
const day = (epoch: number): string => iso(epoch).slice(0, 10);

/** This machine's mesh address, and a secret, in live's `.env`: neither may be sent or printed. */
const MESH = '100.64.0.1';
const SENTINEL = 'sentinel-7c41b2';
const RELAY_PASSWORD = `pa"ss\\${SENTINEL}`;

const LIVE_ENV = [
  'COMPOSE_PROJECT_NAME=ownpace-live',
  'STACK_KIND=production',
  'ZITADEL_PAT_EXPIRY=2026-10-25T13:17:00Z',
  `WEB_BIND=${MESH}`,
  `POSTGRES_PASSWORD=${SENTINEL}`,
  'SMTP_HOST=smtp.example.test',
  'SMTP_PORT=587',
  'SMTP_SECURE=',
  'SMTP_USER=relay-login@example.test',
  `SMTP_PASSWORD='${RELAY_PASSWORD}'`,
  `NOTIFY_FROM='"Ownpace" <alerts@example.test>'`,
  'NOTIFY_TO=owner@example.test, second@example.test',
  'ALERT_ENABLED=true',
  'ALERT_SMTP_HOST=',
  'ALERT_SMTP_PORT=',
  'ALERT_SMTP_USER=',
  'ALERT_SMTP_PASSWORD=',
  'ALERT_FROM=',
  'ALERT_TO=',
  '',
].join('\n');
/** The OTA stack's `.env`: no marker, no project. */
const OTA_ENV = LIVE_ENV.split('\n')
  .filter((l) => !/^(COMPOSE_PROJECT_NAME|STACK_KIND)=/.test(l))
  .join('\n');

/** What `docker system df -v` prints, in the shape Docker 29 prints it: one volume of nobody's stack among them. */
const SYSTEM_DF = `Images space usage:

REPOSITORY   TAG       IMAGE ID       CREATED       SIZE      SHARED SIZE   UNIQUE SIZE   CONTAINERS
postgres     18        0123456789ab   2 weeks ago   456MB     0B            456MB         2

Containers space usage:

CONTAINER ID   IMAGE         COMMAND                  LOCAL VOLUMES   SIZE      CREATED       STATUS       NAMES
0123456789ab   postgres:18   "docker-entrypoint.s…"   1               63B       2 weeks ago   Up 2 weeks   ownpace-live-postgres

Local Volumes space usage:

VOLUME NAME                          LINKS     SIZE
ownpace-live_postgres_data           1         1.5GB
ownpace-live_nextcloud_data      1         12.3GB
ownpace-managed_postgres_data        1         3.21GB
ownpace-managed_mailpit_data        1         800MB
not-ours_data                        1         99GB
ownpace-live_gatus_data              1         45.1kB
ownpace-managed_nextcloud_data     1         5.6GB
ownpace-live_zitadel_machinekey      1         0B

Build cache usage: 0B

CACHE ID   CACHE TYPE   SIZE      CREATED   LAST USED   USAGE     SHARED
`;
const TOP_FIVE = [
  'ownpace-live_nextcloud_data',
  'ownpace-managed_nextcloud_data',
  'ownpace-managed_postgres_data',
  'ownpace-live_postgres_data',
  'ownpace-managed_mailpit_data',
];

/** A copy taken before NEXT, a deploy of NEXT that took, two passes since and five files: the line delete-if-proven prints when it deleted them. */
const NEXT = 'v0.2.0-alpha.3';
const TAKEN = '2026-10-21T04:55:00Z';
const TOOK = '2026-10-21T05:10:00Z';
const DELETED = ['deleted', TAKEN, NEXT, TOOK, NEXT, '2', '5'].join('\t');
const DUMP = 'openmigrate-ownpace-live-20261021T045500Z.dump';
/** What it says on stderr as it deletes: the journal's, never a mail's. */
const SAID = `[copy-before-update] deleted the copy taken ${TAKEN} before ${NEXT}: ${DUMP}, roles-ownpace-live-20261021T045500Z.sql, copy-before-update.txt.`;
/** An id that must never be printed or mailed. */
const AN_ID = 'e0000000-0000-4000-8000-000000000001';

// ---------------------------------------------------------------------------
// The stand-ins
// ---------------------------------------------------------------------------

/** df -P -k <path>: the filesystem whose prefix in STUB_DF_MAP is the longest, `prefix|mount|kB free` or `prefix|mount|fail`. */
const DF_STUB = `#!/usr/bin/env bash
echo "df $*" >>"$STUB_LOG"
path="\${@: -1}"
best=''; mount=''; avail=''
while IFS='|' read -r prefix m a; do
  [ -n "$prefix" ] || continue
  case "$path" in
    "$prefix" | "$prefix"/*) if [ "\${#prefix}" -gt "\${#best}" ]; then best="$prefix"; mount="$m"; avail="$a"; fi ;;
  esac
done <"$STUB_DF_MAP"
[ -n "$best" ] || { echo "df: $path: No such file or directory" >&2; exit 1; }
[ "$avail" != fail ] || { echo "df: $path: Input/output error" >&2; exit 1; }
echo "Filesystem     1024-blocks      Used Available Capacity Mounted on"
echo "/dev/stub        999999999         1 $avail        1% $mount"
`;

/**
 * docker: info names the data root; ps finds a stack's service by its compose
 * labels when STUB_RUNNING names the project; exec answers psql by what the
 * SQL asks, and the pooler's SHOW POOLS with a header and two pools, the
 * console's last; system df -v prints SYSTEM_DF.
 */
const DOCKER_STUB = `#!/usr/bin/env bash
echo "docker $*" >>"$STUB_LOG"
case "$1" in
  info)
    [ -z "\${STUB_DOCKER_INFO_FAIL:-}" ] || { echo "Cannot connect to the Docker daemon. Is the docker daemon running?" >&2; exit 1; }
    echo "$STUB_DOCKER_ROOT" ;;
  ps)
    p=''; s=''
    for a in "$@"; do
      case "$a" in
        label=com.docker.compose.project=*) p="\${a#label=com.docker.compose.project=}" ;;
        label=com.docker.compose.service=*) s="\${a#label=com.docker.compose.service=}" ;;
      esac
    done
    case " \${STUB_RUNNING:-} " in *" $p "*) echo "id-\${p}-\${s}" ;; esac ;;
  exec)
    id="$3"; sql="$(cat)"
    printf '%s\\n-- %s\\n' "$sql" "$id" >>"$STUB_SQL_LOG"
    case ",\${STUB_EXEC_FAIL:-}," in *",$id,"*) echo "psql: error: connection to server on socket failed" >&2; exit 2 ;; esac
    case "$id" in
      *-postgres)
        if [[ "$sql" == *pg_database_size* ]]; then
          printf 'openmigrate 1288490188\\npostgres 7655727\\nzitadel 268435456\\n'
        elif [[ "$sql" == *"interval '2 hours'"* ]]; then
          [ -z "\${STUB_OVERDUE_FAIL:-}" ] || { echo 'psql: ERROR:  relation "tenant_closure" does not exist' >&2; exit 1; }
          echo "\${STUB_OVERDUE-yes|0|0|-}"
        elif [[ "$sql" == *erasure_record* ]]; then
          [ -z "\${STUB_ERASED_FAIL:-}" ] || { echo 'psql: ERROR:  relation "erasure_record" does not exist' >&2; exit 1; }
          echo "\${STUB_ERASED-yes|0}"
        elif [[ "$sql" == *organisation_hold* ]]; then
          [ -z "\${STUB_OWN_HOLDS_FAIL:-}" ] || { echo 'psql: ERROR:  relation "organisation_hold" does not exist' >&2; exit 1; }
          echo "\${STUB_OWN_HOLDS-yes|0|-|0}"
        elif [[ "$sql" == *platform_pause* && "$sql" != *pgboss* ]]; then
          [ -z "\${STUB_HOLD_FAIL:-}" ] || { echo 'psql: ERROR:  relation "platform_pause" does not exist' >&2; exit 1; }
          echo "\${STUB_HOLD-yes|0|-|0}"
        elif [[ "$sql" == *tenant_closure* ]]; then
          [ -z "\${STUB_PURGE_FAIL:-}" ] || { echo 'psql: ERROR:  relation "tenant_closure" does not exist' >&2; exit 1; }
          echo "\${STUB_PURGE-yes|0}"
        elif [[ "$sql" == *platform_pause* ]]; then
          [ -z "\${STUB_JOBS_FAIL:-}" ] || { echo 'psql: ERROR:  relation "pgboss.job" does not exist' >&2; exit 1; }
          echo "\${STUB_JOBS-0|0|0|0|0|-|0|-}"
        elif [[ "$sql" == *"state = 'failed'"* ]]; then
          echo "\${STUB_FAILED-0|-}"
        elif [[ "$sql" == *"level = 'error'"* ]]; then
          echo "\${STUB_EVENTS-yes|0|0|-}"
        else
          echo "\${STUB_COUNTS:-yes|1234|567890|12345|678|42}"
        fi ;;
      *-pgbouncer)
        [ -z "\${STUB_POOLS_FAIL:-}" ] || { echo 'psql: error: connection to the pooler failed: Connection refused' >&2; exit 2; }
        echo "\${STUB_POOL_HEADER:-database|user|cl_active|cl_waiting|cl_active_cancel_req|cl_waiting_cancel_req|sv_active|sv_active_cancel|sv_being_canceled|sv_idle|sv_used|sv_tested|sv_login|maxwait|maxwait_us|pool_mode|load_balance_hosts}"
        echo "app|app_user|4|\${STUB_POOL_WAITING:-0}|0|0|25|0|0|0|0|0|0|\${STUB_POOL_MAXWAIT:-0}|250000|transaction|"
        echo "pgbouncer|pgbouncer|1|7|0|0|0|0|0|0|0|0|0|99|0|statement|" ;;
    esac ;;
  system)
    [ -z "\${STUB_SYSTEM_DF_FAIL:-}" ] || { echo "Error response from daemon: a disk usage operation is already running" >&2; exit 1; }
    cat "$STUB_SYSTEM_DF" ;;
  *) echo "docker stub: not expected: $*" >&2; exit 99 ;;
esac
`;

const SYSTEMCTL_STUB = `#!/usr/bin/env bash
echo "systemctl $*" >>"$STUB_LOG"
case "$*" in
  *is-active*) echo "\${STUB_TIMER:-active}"; [ "\${STUB_TIMER:-active}" = active ] ;;
  *show*Result*) echo "\${STUB_RESULT:-exit-code}" ;;
  *) exit 1 ;;
esac
`;

/** date, at STUB_NOW, whenever it is not handed a date of its own. */
const DATE_STUB = `#!/usr/bin/env bash
for a in "$@"; do case "$a" in -d | -d* | --date | --date=*) exec ${REAL_DATE} "$@" ;; esac; done
[ -z "\${STUB_NOW:-}" ] || exec ${REAL_DATE} -d "@\${STUB_NOW}" "$@"
exec ${REAL_DATE} "$@"
`;

/**
 * tell-owner.sh, recording each message: `=== <name>`, `--- <detail>`, then the
 * body; and its call, in order with the others, with what STUB_PROVEN_FILE
 * held at that moment when it is set.
 */
const TELL_STUB = `#!/usr/bin/env bash
echo "tell-owner.sh $1" >>"$STUB_LOG"
[ -z "\${STUB_PROVEN_FILE:-}" ] || printf 'proven-at-send %s\\n' "$(cat "$STUB_PROVEN_FILE" 2>/dev/null)" >>"$STUB_LOG"
body="$(cat)"
printf '=== %s\\n--- %s\\n%s\\n' "$1" "\${2:-}" "$body" >>"$STUB_TOLD"
[ -z "\${STUB_TELL_FAIL:-}" ] || { echo "[tell-owner] not sent (the stub says no)" >&2; exit 1; }
`;

/**
 * copy-before-update.sh, for delete-if-proven: STUB_COPY_LINE on stdout (none
 * when it is not set at all), STUB_COPY_SAID on stderr, and STUB_COPY_RC as
 * its exit.
 */
const COPY_STUB = `#!/usr/bin/env bash
echo "copy-before-update.sh $*" >>"$STUB_LOG"
printf '%s\\n' "\${STUB_COPY_LINE-none}"
[ -z "\${STUB_COPY_SAID:-}" ] || printf '%s\\n' "$STUB_COPY_SAID" >&2
exit "\${STUB_COPY_RC:-0}"
`;

/**
 * site-visits.sh, for --today: its call, then after STUB_VISITS_SLEEP seconds
 * the one line it prints when it wrote today's count (exit 0), or the line of a
 * failure on stderr with STUB_VISITS_RC as its exit.
 */
const VISITS_STUB = `#!/usr/bin/env bash
echo "site-visits.sh $*" >>"$STUB_LOG"
[ -z "\${STUB_VISITS_SLEEP:-}" ] || sleep "$STUB_VISITS_SLEEP"
if [ "\${STUB_VISITS_RC:-0}" = 0 ]; then
  echo "[site-visits] today so far: the day totals of 2026-10-20 and 2026-10-21 written to ownpace-live's database; no report, totals.tsv or trends.html was touched."
else
  echo "[site-visits] FAIL: the day totals could not be written to ownpace-live's database (psql's words above)." >&2
fi
exit "\${STUB_VISITS_RC:-0}"
`;

/** curl: its arguments, its environment, the config on fd 3 and the message on stdin, each call apart. */
const CURL_STUB = `#!/usr/bin/env bash
printf '%s\\n' "$*" >>"$STUB_CURL_ARGS"
env >>"$STUB_CURL_ENV"
{ cat /dev/fd/3 2>/dev/null || echo "NO CONFIG ON FD 3"; echo "=== end"; } >>"$STUB_CURL_CONFIG"
{ cat; echo "=== end"; } >>"$STUB_CURL_MAIL"
[ -z "\${STUB_CURL_FAIL:-}" ] || { echo "curl: (67) Login denied" >&2; exit 67; }
`;

// ---------------------------------------------------------------------------
// A checkout of live
// ---------------------------------------------------------------------------

interface Stage {
  root: string;
  compose: string;
  persist: string;
  log: string;
  told: string;
  sqlLog: string;
  dfMap: string;
  curl: { args: string; env: string; config: string; mail: string };
  env: NodeJS.ProcessEnv;
}

interface StageOptions {
  dotEnv?: string;
  /** The real tell-owner.sh, with curl stubbed, instead of the stand-in. */
  realTell?: boolean;
  /** No site-visits.sh beside it, as in a checkout from before workplan 0183's count of today. */
  noVisits?: boolean;
}

function stage(opts: StageOptions = {}): Stage {
  for (const rel of [CHECKS_REL, TELL_REL]) {
    if (!existsSync(join(ROOT, rel))) throw new Error(`${rel} does not exist`);
  }
  const root = tempDir('box-checks-');
  const compose = join(root, 'ownpace-live', 'deploy', 'compose');
  mkdirSync(compose, { recursive: true });
  for (const f of ['box-checks.sh', 'env-read.sh', 'stack-kind.sh', 'managed.yml']) {
    copyFileSync(join(COMPOSE_DIR, f), join(compose, f));
  }
  chmodSync(join(compose, 'box-checks.sh'), 0o755);
  if (opts.realTell) {
    copyFileSync(join(COMPOSE_DIR, 'tell-owner.sh'), join(compose, 'tell-owner.sh'));
    chmodSync(join(compose, 'tell-owner.sh'), 0o755);
  } else {
    writeExec(join(compose, 'tell-owner.sh'), TELL_STUB);
  }
  writeExec(join(compose, 'copy-before-update.sh'), COPY_STUB);
  if (!opts.noVisits) writeExec(join(compose, 'site-visits.sh'), VISITS_STUB);
  writeFileSync(join(compose, '.env'), opts.dotEnv ?? LIVE_ENV);

  const bin = join(root, 'bin');
  writeExec(join(bin, 'df'), DF_STUB);
  writeExec(join(bin, 'docker'), DOCKER_STUB);
  writeExec(join(bin, 'systemctl'), SYSTEMCTL_STUB);
  writeExec(join(bin, 'date'), DATE_STUB);
  writeExec(join(bin, 'curl'), CURL_STUB);

  const persist = join(root, '.persistent', 'ownpace-live');
  mkdirSync(persist, { recursive: true });
  const log = join(root, 'calls.log');
  const told = join(root, 'told.log');
  const sqlLog = join(root, 'sql.log');
  const dfMap = join(root, 'df.map');
  const systemDf = join(root, 'system-df.txt');
  const curl = {
    args: join(root, 'curl.args'),
    env: join(root, 'curl.env'),
    config: join(root, 'curl.config'),
    mail: join(root, 'curl.mail'),
  };
  for (const f of [log, told, sqlLog, curl.args, curl.env, curl.config, curl.mail]) writeFileSync(f, '');
  writeFileSync(systemDf, SYSTEM_DF);
  const s: Stage = {
    root,
    compose,
    persist,
    log,
    told,
    sqlLog,
    dfMap,
    curl,
    env: {
      PATH: `${bin}:${process.env.PATH ?? '/usr/bin:/bin'}`,
      HOME: root,
      LANG: 'C',
      STUB_LOG: log,
      STUB_TOLD: told,
      STUB_SQL_LOG: sqlLog,
      STUB_DF_MAP: dfMap,
      STUB_DOCKER_ROOT: '/var/lib/docker',
      STUB_SYSTEM_DF: systemDf,
      STUB_RUNNING: 'ownpace-live ownpace-managed',
      STUB_NOW: String(NOW),
      STUB_CURL_ARGS: curl.args,
      STUB_CURL_ENV: curl.env,
      STUB_CURL_CONFIG: curl.config,
      STUB_CURL_MAIL: curl.mail,
    },
  };
  // Docker on a filesystem of its own, live's persisted directory on another,
  // both with room.
  free(s, { docker: 100, persist: 100 });
  // Today's summary already sent, so a plain run checks and says nothing more.
  writeState(s, 'summary', day(NOW));
  return s;
}

/** Free space, in GB, on Docker's filesystem and on live's persisted directory's; `fail` is a df that cannot say; `same` puts the second on the first. */
function free(s: Stage, f: { docker: number | 'fail'; persist: number | 'fail' | 'same' }): void {
  const kb = (gb: number | 'fail'): string => (gb === 'fail' ? 'fail' : String(gb * 1024 * 1024));
  const lines = [`/var/lib/docker|/var/lib/docker|${kb(f.docker)}`];
  if (f.persist === 'same') lines.push(`${s.root}|/var/lib/docker|${kb(f.docker)}`);
  else lines.push(`${s.root}|/home|${kb(f.persist)}`);
  writeFileSync(s.dfMap, `${lines.join('\n')}\n`);
}

function writeState(s: Stage, name: string, value: string): void {
  mkdirSync(join(s.persist, 'box-checks'), { recursive: true });
  writeFileSync(join(s.persist, 'box-checks', name), `${value}\n`);
}

/** A record as box-duties.sh writes it: `<epoch> <iso> <result> <names or ->`. */
function writeRecord(s: Stage, file: 'last-run' | 'last-pass', epoch: number, result: string, names = '-'): void {
  mkdirSync(join(s.persist, 'box-duties'), { recursive: true });
  writeFileSync(join(s.persist, 'box-duties', file), `${epoch} ${iso(epoch)} ${result} ${names}\n`);
}

/** The duties passed an hour ago, so the dead man's switch is quiet. */
function dutiesPassed(s: Stage, epoch = NOW - HOUR): void {
  writeRecord(s, 'last-run', epoch, 'passed');
  writeRecord(s, 'last-pass', epoch, 'passed');
}

function checks(s: Stage, args: string[] = [], extra: NodeJS.ProcessEnv = {}) {
  const r = spawnSync(join(s.compose, 'box-checks.sh'), args, {
    encoding: 'utf8',
    env: { ...s.env, ...extra },
    cwd: join(s.root, 'ownpace-live'),
    timeout: 60_000,
  });
  return { status: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

interface Told {
  name: string;
  detail: string;
  body: string;
}

/** Every message box-checks.sh handed tell-owner.sh, oldest first. */
function told(s: Stage): Told[] {
  return readFileSync(s.told, 'utf8')
    .split(/^=== /m)
    .filter(Boolean)
    .map((chunk) => {
      const [name = '', detailLine = '', ...body] = chunk.split('\n');
      return { name, detail: detailLine.replace(/^--- /, ''), body: body.join('\n') };
    });
}
const clearTold = (s: Stage): void => writeFileSync(s.told, '');
const calls = (s: Stage, what: string): string[] =>
  readFileSync(s.log, 'utf8')
    .split('\n')
    .filter((l) => l.startsWith(`${what} `));

/** What must never leave the machine in a message: an address of any kind, an id, a secret. */
function expectNothingIdentifying(text: string, where: string): void {
  expect(text, `${where} holds an e-mail address`).not.toMatch(/[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}/i);
  expect(text, `${where} holds a UUID`).not.toMatch(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i);
  expect(text, `${where} holds an IPv4 address`).not.toMatch(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/);
  expect(text, `${where} holds a secret from the .env`).not.toContain(SENTINEL);
}

// ===========================================================================
// box-checks.sh
// ===========================================================================

describe('box-checks.sh keeps to live', () => {
  it("refuses the OTA stack's .env before any check, and asks nothing", () => {
    const s = stage({ dotEnv: OTA_ENV });
    const r = checks(s);
    expect(r.status, r.out).toBe(2);
    expect(r.out).toMatch(/REFUSED/);
    expect(r.out).toContain('STACK_KIND');
    expect(calls(s, 'df')).toEqual([]);
    expect(calls(s, 'docker')).toEqual([]);
    expect(told(s)).toEqual([]);
  });

  it('refuses an argument it does not know, and a floor that is not a whole number, naming the key', () => {
    const s = stage();
    const bad = checks(s, ['--now']);
    expect(bad.status, bad.out).toBe(2);
    expect(bad.out).toMatch(/Usage: .*box-checks\.sh \[--summary\]/);
    for (const value of ['fifteen', '0', '15.5', '-3']) {
      const f = stage({ dotEnv: `${LIVE_ENV}ALERT_DISK_FREE_GB=${value}\n` });
      const r = checks(f);
      expect(r.status, `${value}: ${r.out}`).toBe(2);
      expect(r.out).toContain('ALERT_DISK_FREE_GB');
      expect(calls(f, 'df')).toEqual([]);
    }
  });
});

describe('the disk: one message when it goes below the floor, one when it recovers', () => {
  it('with room, the first run says nothing', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s);
    expect(r.status, r.out).toBe(0);
    expect(told(s)).toEqual([]);
    // Both filesystems were asked.
    expect(calls(s, 'df').map((l) => l.split(' ').at(-1))).toEqual(['/var/lib/docker', s.persist]);
  });

  it('14 GB free is one message naming the mount point; 14 again is none; 16 is one recovery', () => {
    const s = stage();
    dutiesPassed(s);
    free(s, { docker: 14, persist: 100 });
    const first = checks(s);
    expect(first.status, first.out).toBe(0);
    const low = told(s);
    expect(low.map((m) => m.name)).toEqual(['Disk below the floor']);
    expect(low[0]!.detail).toBe('/var/lib/docker has 14 GB free, under 15');
    expect(low[0]!.body).toContain('ALERT_DISK_FREE_GB');
    expect(low[0]!.body).toContain('docker system df');

    clearTold(s);
    const second = checks(s);
    expect(second.status, second.out).toBe(0);
    expect(told(s), 'the same state twice is said once').toEqual([]);

    free(s, { docker: 16, persist: 100 });
    const third = checks(s);
    expect(third.status, third.out).toBe(0);
    const back = told(s);
    expect(back.map((m) => m.name)).toEqual(['Disk recovered']);
    expect(back[0]!.detail).toBe('/var/lib/docker has 16 GB free, the floor is 15');

    clearTold(s);
    checks(s);
    expect(told(s)).toEqual([]);
  });

  it("the floor is live's ALERT_DISK_FREE_GB", () => {
    const s = stage({ dotEnv: `${LIVE_ENV}ALERT_DISK_FREE_GB=20\n` });
    dutiesPassed(s);
    free(s, { docker: 100, persist: 18 });
    const r = checks(s);
    expect(r.status, r.out).toBe(0);
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(['Disk below the floor: /home has 18 GB free, under 20']);
  });

  it('two paths on one filesystem are one message', () => {
    const s = stage();
    dutiesPassed(s);
    free(s, { docker: 9, persist: 'same' });
    const r = checks(s);
    expect(r.status, r.out).toBe(0);
    expect(told(s).map((m) => m.detail)).toEqual(['/var/lib/docker has 9 GB free, under 15']);
  });

  it('a df that cannot answer twice in a row is "Disk not read", once, a failed exit every run, and never free space (hard rule 9)', () => {
    const s = stage();
    dutiesPassed(s);
    free(s, { docker: 100, persist: 'fail' });
    const first = checks(s);
    expect(first.status, first.out).toBe(1);
    expect(first.out).toContain('Input/output error');
    expect(told(s), 'one run that cannot read is the journal\'s, not a mail').toEqual([]);

    const second = checks(s);
    expect(second.status, second.out).toBe(1);
    expect(told(s).map((m) => m.name)).toEqual(['Disk not read']);
    expect(told(s)[0]!.detail).toBe("live's persisted directory");

    clearTold(s);
    const third = checks(s);
    expect(third.status, third.out).toBe(1);
    expect(told(s)).toEqual([]);

    free(s, { docker: 100, persist: 100 });
    const fourth = checks(s);
    expect(fourth.status, fourth.out).toBe(0);
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(['Disk recovered: /home has 100 GB free, the floor is 15']);
  });

  it('one run that cannot read, between two that can, sends nothing unless the state changed (a Docker daemon restarting)', () => {
    // ok, not read once, ok: nothing.
    const s = stage();
    dutiesPassed(s);
    checks(s);
    expect(checks(s, [], { STUB_DOCKER_INFO_FAIL: '1' }).status).toBe(1);
    expect(checks(s).status).toBe(0);
    expect(told(s), 'a daemon restarting between two runs is not two mails').toEqual([]);

    // low, not read once, low: the one mail it already sent.
    free(s, { docker: 12, persist: 100 });
    checks(s);
    expect(told(s).map((m) => m.name)).toEqual(['Disk below the floor']);
    clearTold(s);
    checks(s, [], { STUB_DOCKER_INFO_FAIL: '1' });
    checks(s);
    expect(told(s)).toEqual([]);

    // low, not read once, ok: it recovered, and says so.
    checks(s, [], { STUB_DOCKER_INFO_FAIL: '1' });
    free(s, { docker: 100, persist: 100 });
    checks(s);
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(['Disk recovered: /var/lib/docker has 100 GB free, the floor is 15']);
  });

  it("a docker that cannot be asked leaves Docker's filesystem not read, and the persisted directory is still checked", () => {
    const s = stage();
    dutiesPassed(s);
    free(s, { docker: 100, persist: 12 });
    const r = checks(s, [], { STUB_DOCKER_INFO_FAIL: '1' });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain('Cannot connect to the Docker daemon');
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(['Disk below the floor: /home has 12 GB free, under 15']);
    clearTold(s);
    const again = checks(s, [], { STUB_DOCKER_INFO_FAIL: '1' });
    expect(again.status, again.out).toBe(1);
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(["Disk not read: Docker's data root"]);
  });

  it('a message that could not be sent is sent again by the next run, and the run fails', () => {
    const s = stage();
    dutiesPassed(s);
    free(s, { docker: 14, persist: 100 });
    const failed = checks(s, [], { STUB_TELL_FAIL: '1' });
    expect(failed.status, failed.out).toBe(1);
    expect(failed.out).toMatch(/could not be sent/);
    clearTold(s);
    const again = checks(s);
    expect(again.status, again.out).toBe(0);
    expect(told(s).map((m) => m.name)).toEqual(['Disk below the floor']);
  });

  it("what it remembers is this account's alone", () => {
    const s = stage();
    dutiesPassed(s);
    free(s, { docker: 14, persist: 100 });
    checks(s);
    const state = join(s.persist, 'box-checks', 'disk-docker');
    expect(readFileSync(state, 'utf8').trim()).toBe('low');
    expect(statSync(state).mode & 0o077).toBe(0);
  });
});

describe("the duties' last pass: the dead man's switch OnFailure= cannot be", () => {
  it('a pass 27 hours ago is one "Daily duties late"; again is none; a fresh pass arms it again', () => {
    const s = stage();
    dutiesPassed(s, NOW - 27 * HOUR);
    const first = checks(s);
    expect(first.status, first.out).toBe(0);
    const late = told(s);
    expect(late.map((m) => `${m.name}: ${m.detail}`)).toEqual(['Daily duties late: no pass in 27 hours']);
    expect(late[0]!.body).toContain(iso(NOW - 27 * HOUR));
    expect(late[0]!.body).toContain('systemctl --user list-timers ownpace-box-duties.timer');
    expect(late[0]!.body).toContain('ZITADEL_PAT_EXPIRY');
    expect(late[0]!.body).toContain('2026-10-25T13:17:00Z');

    clearTold(s);
    checks(s);
    expect(told(s)).toEqual([]);

    dutiesPassed(s, NOW - HOUR);
    checks(s);
    expect(told(s), 'on time again is said by the next summary, not by a mail of its own').toEqual([]);

    dutiesPassed(s, NOW - 30 * HOUR);
    checks(s);
    expect(told(s).map((m) => m.name)).toEqual(['Daily duties late']);
  });

  it('a pass 25 hours ago is on time', () => {
    const s = stage();
    dutiesPassed(s, NOW - 25 * HOUR);
    checks(s);
    expect(told(s)).toEqual([]);
  });

  it('no pass recorded is quiet for the first 26 hours of watching, then one message', () => {
    const s = stage();
    const first = checks(s);
    expect(first.status, first.out).toBe(0);
    expect(told(s)).toEqual([]);
    expect(readFileSync(join(s.persist, 'box-checks', 'since'), 'utf8').trim()).toBe(String(NOW));

    const later = NOW + 27 * HOUR;
    writeState(s, 'summary', day(later));
    const r = checks(s, [], { STUB_NOW: String(later) });
    expect(r.status, r.out).toBe(0);
    const late = told(s);
    expect(late.map((m) => `${m.name}: ${m.detail}`)).toEqual(['Daily duties late: no pass in 27 hours']);
    expect(late[0]!.body).toContain(`since box-checks.sh started watching, at ${iso(NOW)}`);
  });

  it('a timer that is not active is named in the message', () => {
    const s = stage();
    dutiesPassed(s, NOW - 40 * HOUR);
    checks(s, [], { STUB_TIMER: 'inactive' });
    expect(told(s)[0]!.body).toMatch(/timer[^\n]*: inactive/);
  });
});

describe('one summary a day, numbers only', () => {
  it('--summary sends it now: the disk, the duties, the databases of both stacks, the five largest volumes, live\'s rows and beat', () => {
    const s = stage();
    writeRecord(s, 'last-run', NOW - 2 * HOUR, 'failed', 'copies,strays');
    writeRecord(s, 'last-pass', NOW - 26 * HOUR + 60, 'passed');
    const r = checks(s, ['--summary']);
    expect(r.status, r.out).toBe(0);
    const sent = told(s);
    expect(sent.map((m) => m.name)).toEqual(['Daily summary']);
    const { detail, body } = sent[0]!;
    expect(detail).toBe(day(NOW));

    // Free space.
    expect(body).toContain('/var/lib/docker: 100 GB free');
    expect(body).toContain('/home: 100 GB free');
    expect(body).toMatch(/floor[^\n]*15 GB/);
    // The duties: the last run with what failed, the last pass, the timer, the token's date.
    expect(body).toContain(`Last run: ${iso(NOW - 2 * HOUR)}, failed: copies, strays`);
    expect(body).toContain(`Last pass: ${iso(NOW - 26 * HOUR + 60)}, 25 hours ago`);
    expect(body).toMatch(/timer[^\n]*: active/);
    expect(body).toContain('ZITADEL_PAT_EXPIRY): 2026-10-25T13:17:00Z, 4 days from now');
    // Each stack's databases, in MB, from both containers.
    for (const project of ['ownpace-live', 'ownpace-managed']) {
      const line = body.split('\n').find((l) => l.trim().startsWith(`${project}:`)) ?? '';
      expect(line, `no databases line for ${project}`).toContain('postgres: openmigrate 1229 MB, postgres 7 MB, zitadel 256 MB');
      // One Postgres a stack: Trigger.dev's database went with its plane (workplan 0167 T9).
      expect(line).not.toContain('trigger-db');
    }
    // The five largest volumes of the two stacks, largest first, and nobody else's.
    const volumes = body
      .split('\n')
      .map((l) => l.trim().split(/\s+/)[0] ?? '')
      .filter((name) => /_/.test(name) && !name.includes(':'));
    expect(volumes).toEqual(TOP_FIVE);
    expect(body).not.toContain('not-ours');
    // Live's rows, and the tick's beat.
    expect(body).toContain('run 1234, run_event 567890, item 12345, app_event 678');
    expect(body).toContain("The sync tick's beat: 42 seconds old");
    // The organisations the purge passes by: a count, here none.
    expect(body).toContain('Organisations the purge passes by: 0');
    expect(readFileSync(join(s.persist, 'box-checks', 'summary'), 'utf8').trim()).toBe(day(NOW));
    // It reads; every statement it sent is a SELECT, through each container's own socket.
    const sql = readFileSync(s.sqlLog, 'utf8');
    expect(sql).toMatch(/pg_database_size/);
    expect(sql).not.toMatch(/\b(UPDATE|INSERT|DELETE|TRUNCATE|DROP|ALTER|CREATE)\b/i);
    expect(calls(s, 'docker').filter((l) => l.startsWith('docker exec')).every((l) => l.includes('psql'))).toBe(true);
    expect(calls(s, 'docker').some((l) => /--filter label=com\.docker\.compose\.service=trigger-db/.test(l))).toBe(false);
  });

  it('goes once a day, at the first run from 07:00 UTC', () => {
    const s = stage();
    dutiesPassed(s);
    rmSync(join(s.persist, 'box-checks', 'summary'));
    const at = (h: number, m = 0, d = 0) => Date.UTC(2026, 9, 21 + d, h, m, 0) / 1000;
    const run = (epoch: number) => checks(s, [], { STUB_NOW: String(epoch) });
    dutiesPassed(s, at(6, 50) - HOUR);
    run(at(6, 50));
    expect(told(s), 'not before 07:00 UTC').toEqual([]);
    dutiesPassed(s, at(7, 0) - HOUR);
    run(at(7, 0));
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(['Daily summary: 2026-10-21']);
    clearTold(s);
    run(at(7, 10));
    run(at(23, 50));
    expect(told(s), 'once a day').toEqual([]);
    dutiesPassed(s, at(7, 0, 1) - HOUR);
    run(at(7, 0, 1));
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(['Daily summary: 2026-10-22']);
  });

  it('a summary that could not be sent is tried again an hour later, not every ten minutes', () => {
    const s = stage();
    dutiesPassed(s);
    rmSync(join(s.persist, 'box-checks', 'summary'));
    const failed = checks(s, [], { STUB_TELL_FAIL: '1' });
    expect(failed.status, failed.out).toBe(1);
    expect(failed.out).toMatch(/"Daily summary" could not be sent/);
    clearTold(s);

    // Ten and fifty minutes on: not tried, and not gathered again.
    for (const later of [NOW + 600, NOW + 3000]) {
      writeFileSync(s.log, '');
      writeFileSync(s.sqlLog, '');
      const r = checks(s, [], { STUB_NOW: String(later) });
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain(`tried again from ${iso(NOW + HOUR)}`);
      expect(told(s)).toEqual([]);
      expect(calls(s, 'docker').filter((l) => l.startsWith('docker system'))).toEqual([]);
      // Only the ten-minute checks ask: the overdue erasures, the jobs, and the pooler.
      expect(calls(s, 'docker').filter((l) => l.startsWith('docker exec')).map((l) => l.split(' ')[3])).toEqual([
        'id-ownpace-live-postgres',
        'id-ownpace-live-postgres',
        'id-ownpace-live-pgbouncer',
      ]);
      const asked = readFileSync(s.sqlLog, 'utf8');
      expect(asked).toContain("interval '2 hours'");
      expect(asked).toContain('platform_pause');
      for (const summarys of ['pg_database_size', "t.status = 'deleting'", 'erasure_record', 'min(started_at)', "state = 'failed'", "level = 'error'", 'FROM run_event']) {
        expect(asked, summarys).not.toContain(summarys);
      }
    }
    // --summary does not wait.
    expect(checks(s, ['--summary'], { STUB_NOW: String(NOW + 3000) }).status).toBe(0);
    expect(told(s).map((m) => m.name)).toEqual(['Daily summary']);

    // Without it, an hour after the failed one.
    const t = stage();
    dutiesPassed(t);
    rmSync(join(t.persist, 'box-checks', 'summary'));
    expect(checks(t, [], { STUB_TELL_FAIL: '1' }).status).toBe(1);
    clearTold(t);
    expect(checks(t, [], { STUB_NOW: String(NOW + HOUR) }).status).toBe(0);
    expect(told(t).map((m) => m.name)).toEqual(['Daily summary']);
  });

  it("the OTA stack not running here is said, and is not a failure", () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, ['--summary'], { STUB_RUNNING: 'ownpace-live' });
    expect(r.status, r.out).toBe(0);
    const line = told(s)[0]!.body.split('\n').find((l) => l.trim().startsWith('ownpace-managed:')) ?? '';
    expect(line).toContain('postgres: not running here');
  });

  it('a database that cannot be read says so in the summary, which still goes, and the run fails (hard rule 9)', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, ['--summary'], { STUB_EXEC_FAIL: 'id-ownpace-live-postgres' });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain('connection to server on socket failed');
    const body = told(s)[0]!.body;
    expect(body).toContain('postgres: not read');
    expect(body).toMatch(/Live's rows: not read/);
    expect(body).toMatch(/What could not be read/);
    expect(body).not.toContain('connection to server on socket failed');
  });

  it('a role that row security binds gives no counts, and says why, rather than counting nobody\'s rows', () => {
    const s = stage();
    dutiesPassed(s);
    checks(s, ['--summary'], { STUB_COUNTS: 'no|0|0|0|0|42' });
    const body = told(s)[0]!.body;
    expect(body).not.toContain('run 0,');
    expect(body).toMatch(/row security/);
  });

  it('counts the organisations the purge passes by, never names one, and says where a person decides (0006 §AF, question 7)', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, ['--summary'], { STUB_PURGE: 'yes|2' });
    expect(r.status, r.out).toBe(0);
    const body = told(s)[0]!.body;
    const line = body.split('\n').find((l) => l.trim().startsWith('Organisations the purge passes by:')) ?? '';
    expect(line).toContain('Organisations the purge passes by: 2: their status and closure disagree.');
    expect(line).toContain('operator runbook, "An organisation the purge passes by"');
    // It asked for a count, and nothing that names an organisation.
    const sql = readFileSync(s.sqlLog, 'utf8');
    const asked = sql.split('\n-- ').find((q) => q.includes("t.status = 'deleting'")) ?? '';
    expect(asked).toMatch(/count\(\*\)/);
    expect(asked).not.toMatch(/t\.id::|AS tenant_id|string_agg|array_agg|json_agg/);
  });

  it('a role that row security binds gives no count of them either, and says why', () => {
    const s = stage();
    dutiesPassed(s);
    checks(s, ['--summary'], { STUB_PURGE: 'no|0' });
    const body = told(s)[0]!.body;
    expect(body).toContain('Organisations the purge passes by: not given: the role psql used is bound by row security');
    expect(body).not.toContain('Organisations the purge passes by: 0');
  });

  it('a count it cannot ask or read is not read, never 0, costs no other line, and the run fails (hard rule 9)', () => {
    const cases: Array<[string, Record<string, string>]> = [
      ['a query refused', { STUB_PURGE_FAIL: '1' }],
      ['an answer it cannot read', { STUB_PURGE: 'yes|many' }],
      ['an empty answer', { STUB_PURGE: '' }],
    ];
    for (const [what, env] of cases) {
      const s = stage();
      dutiesPassed(s);
      const r = checks(s, ['--summary'], env);
      expect(r.status, `${what}: ${r.out}`).toBe(1);
      const body = told(s)[0]!.body;
      expect(body, what).toContain('Organisations the purge passes by: not read');
      expect(body, what).not.toContain('Organisations the purge passes by: 0');
      expect(body, what).toContain('run 1234, run_event 567890, item 12345, app_event 678');
      expect(body, what).toMatch(/What could not be read[\s\S]*the organisations the purge passes by/);
      expect(body, what).not.toContain('does not exist');
    }
  });

  it("its condition is the purge's own, findClosuresThatDisagree's, word for word", () => {
    // The lines from the FROM to the WHERE, trimmed: the two must name the same organisations.
    const span = (text: string, where: string): string[] => {
      const lines = text.split('\n').map((l) => l.trim());
      const from = lines.findIndex((l) => l === 'FROM tenant t');
      const to = lines.findIndex((l, i) => i > from && l.startsWith('WHERE '));
      expect(from, `${where}: no "FROM tenant t" line`).toBeGreaterThanOrEqual(0);
      expect(to, `${where}: no WHERE line after it`).toBeGreaterThan(from);
      return lines.slice(from, to + 1);
    };
    const ts = readFileSync(join(ROOT, 'packages/managed/src/offboarding.ts'), 'utf8');
    const tsSql = /export async function findClosuresThatDisagree[\s\S]*?sql`([\s\S]*?)`/.exec(ts)?.[1];
    expect(tsSql, 'findClosuresThatDisagree and its SQL in packages/managed/src/offboarding.ts').toBeTruthy();
    const sh = readFileSync(join(ROOT, 'deploy/compose/box-checks.sh'), 'utf8');
    const shSql = /^purge_passes_by\(\) \{[\s\S]*?<<'SQL'\n([\s\S]*?)\nSQL$/m.exec(sh)?.[1];
    expect(shSql, "purge_passes_by and its SQL in deploy/compose/box-checks.sh").toBeTruthy();
    const purge = span(tsSql!, 'offboarding.ts');
    expect(purge.join(' ')).toContain('tenant_closure');
    expect(span(shSql!, 'box-checks.sh')).toEqual(purge);
  });

  it('volumes that cannot be listed are not read, and the rest still goes', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, ['--summary'], { STUB_SYSTEM_DF_FAIL: '1' });
    expect(r.status, r.out).toBe(1);
    expect(told(s)[0]!.body).toMatch(/volumes[^\n]*\n\s*not read/i);
  });

  it("a `docker system df -v` this cannot read is not read, never \"none\" (hard rule 9); none of the stacks' is an answer", () => {
    const volumesTable = /Local Volumes space usage:[\s\S]*?(?=\nBuild cache usage:)/;
    const cases: Array<[string, string]> = [
      ['no volumes table', SYSTEM_DF.replace(volumesTable, '')],
      ['no header row', SYSTEM_DF.replace(/^VOLUME NAME.*\n/m, '')],
      ['a size in a unit it does not know', SYSTEM_DF.replace('12.3GB', '12.3QB')],
    ];
    for (const [what, text] of cases) {
      const s = stage();
      dutiesPassed(s);
      writeFileSync(s.env.STUB_SYSTEM_DF!, text);
      const r = checks(s, ['--summary']);
      expect(r.status, `${what}: ${r.out}`).toBe(1);
      expect(r.out, what).toMatch(/docker system df -v: /);
      const body = told(s)[0]!.body;
      expect(body, what).toMatch(/volumes[^\n]*\n\s*not read/i);
      expect(body, what).not.toContain('none of the two stacks');
      expect(body, what).toMatch(/What could not be read[\s\S]*the volumes/);
    }
    // A table that holds nobody's volume of the two stacks is an answer.
    const s = stage();
    dutiesPassed(s);
    writeFileSync(s.env.STUB_SYSTEM_DF!, SYSTEM_DF.replace(/^ownpace-.*\n/gm, ''));
    const r = checks(s, ['--summary']);
    expect(r.status, r.out).toBe(0);
    expect(told(s)[0]!.body).toMatch(/volumes[^\n]*\n\s*none of the two stacks/i);
  });

  it('sends and prints no address, no UUID and no secret: a sweep over everything', () => {
    const s = stage();
    writeRecord(s, 'last-run', NOW - 2 * HOUR, 'failed', 'token');
    writeRecord(s, 'last-pass', NOW - 30 * HOUR, 'passed');
    free(s, { docker: 3, persist: 'fail' });
    // Two runs, so the disk that cannot be read is told too; the summary is due
    // at the second. The first deletes the copy before an update.
    const first = checks(s, [], { STUB_COPY_LINE: DELETED, STUB_COPY_SAID: SAID });
    expect(first.status, first.out).toBe(1);
    rmSync(join(s.persist, 'box-checks', 'summary'));
    const second = checks(s);
    expect(second.status, second.out).toBe(1);
    expect(told(s).map((m) => m.name)).toEqual([
      'Disk below the floor',
      'Daily duties late',
      'Update proven',
      'Disk not read',
      'Daily summary',
    ]);
    expectNothingIdentifying(readFileSync(s.told, 'utf8'), 'what it sent');
    expectNothingIdentifying(first.out + second.out, 'what it printed');
  });
});

// ===========================================================================
// An erasure that is overdue, and the summary's other lines of 2026-12-23
// ===========================================================================

/** Ids of organisations: what the purge's own lines in the worker's log carry. */
const [ONE, TWO, THREE] = [1, 2, 3].map((n) => `d0000000-0000-4000-8000-00000000000${n}`) as [string, string, string];
const lineOf = (body: string, start: string): string => body.split('\n').find((l) => l.trim().startsWith(start))?.trim() ?? '';

describe('an erasure that is overdue: one message for each organisation, one when none is left (privacy §9)', () => {
  const remembered = (s: Stage): string => {
    const f = join(s.persist, 'box-checks', 'purge');
    return existsSync(f) ? readFileSync(f, 'utf8').trim() : '(no file)';
  };
  const at = (n: number): Record<string, string> => ({ STUB_NOW: String(NOW + n * 600) });

  it('one closed organisation two hours past its day is one message with its id; again is none; another one is told; one gone is none; none left is one more', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, [], { STUB_OVERDUE: `yes|1|26|${ONE}` });
    expect(r.status, r.out).toBe(0);
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(['Erasure overdue: 1 closed and not erased, the oldest 26 hours past its day']);
    const { body } = told(s)[0]!;
    expect(body).toContain(`\n  ${ONE}\n`);
    expect(body).toContain("logs --since 3h worker 2>&1 | grep -F '[purge]'");
    expect(body).toContain('./deploy/compose/operator.sh jobs failures managed-purge-closed');
    // The id is in that message only: what it prints counts.
    expectNothingIdentifying(r.out, 'what it printed');

    clearTold(s);
    expect(checks(s, [], { ...at(1), STUB_OVERDUE: `yes|1|26|${ONE}` }).status).toBe(0);
    expect(told(s), 'said once, not every ten minutes').toEqual([]);

    expect(checks(s, [], { ...at(2), STUB_OVERDUE: `yes|2|27|${ONE} ${TWO}` }).status).toBe(0);
    expect(told(s).map((m) => m.detail)).toEqual(['2 closed and not erased, the oldest 27 hours past its day']);
    expect(told(s)[0]!.body).toContain(`\n  ${ONE}\n  ${TWO}\n`);
    clearTold(s);

    // One erased, one left: nothing new to say.
    expect(checks(s, [], { ...at(3), STUB_OVERDUE: `yes|1|3|${TWO}` }).status).toBe(0);
    expect(told(s)).toEqual([]);
    expect(remembered(s)).toBe(TWO);
    // As many as before, and another one: that is news.
    expect(checks(s, [], { ...at(4), STUB_OVERDUE: `yes|1|2|${THREE}` }).status).toBe(0);
    expect(told(s).map((m) => m.name)).toEqual(['Erasure overdue']);
    clearTold(s);

    expect(checks(s, [], at(5)).status).toBe(0);
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(['Erasures up to date: none overdue']);
    expectNothingIdentifying(told(s)[0]!.body, 'the message');
    clearTold(s);
    expect(checks(s, [], at(6)).status).toBe(0);
    expect(told(s)).toEqual([]);
  });

  it('with none, the first run says nothing and remembers nothing', () => {
    const s = stage();
    dutiesPassed(s);
    expect(checks(s).status).toBe(0);
    expect(told(s)).toEqual([]);
    expect(remembered(s)).toBe('(no file)');
  });

  it('many are counted, and ten of them named', () => {
    const s = stage();
    dutiesPassed(s);
    const ids = Array.from({ length: 12 }, (_, i) => `d0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`);
    expect(checks(s, [], { STUB_OVERDUE: `yes|12|5|${ids.join(' ')}` }).status).toBe(0);
    const { body } = told(s)[0]!;
    expect(ids.filter((i) => body.includes(i))).toEqual(ids.slice(0, 10));
    expect(body).toContain('and 2 more');
  });

  it('a message that could not be sent is sent again by the next run', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, [], { STUB_OVERDUE: `yes|1|26|${ONE}`, STUB_TELL_FAIL: '1' });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toMatch(/"Erasure overdue" could not be sent/);
    expect(remembered(s)).toBe('(no file)');
    clearTold(s);
    expect(checks(s, [], { ...at(1), STUB_OVERDUE: `yes|1|26|${ONE}` }).status).toBe(0);
    expect(told(s).map((m) => m.name)).toEqual(['Erasure overdue']);
  });

  it('an answer it cannot read is a NOT DONE, never a message, never "0", and forgets nothing (hard rule 9)', () => {
    for (const extra of [
      { STUB_OVERDUE_FAIL: '1' },
      { STUB_OVERDUE: '' },
      { STUB_OVERDUE: 'yes|one|0|-' },
      { STUB_OVERDUE: 'yes|1|26|Jan at jan@example.test' },
      { STUB_OVERDUE: `yes|2|26|${ONE}` },
      { STUB_OVERDUE: `yes|0|0|${ONE}` },
    ]) {
      const s = stage();
      dutiesPassed(s);
      writeState(s, 'purge', ONE);
      const r = checks(s, ['--summary'], extra);
      const what = JSON.stringify(extra);
      expect(r.status, what).toBe(1);
      expect(r.out, what).toContain('NOT DONE: the overdue erasures');
      expect(told(s).map((m) => m.name), what).toEqual(['Daily summary']);
      const { body } = told(s)[0]!;
      expect(lineOf(body, 'Organisations whose erasure is overdue'), what).toBe('Organisations whose erasure is overdue: not read');
      expect(body, what).not.toMatch(/does not exist|example\.test/);
      expect(remembered(s), what).toBe(ONE);
    }
  });

  it('a role that row security binds gives no count, and says why, and nothing is told', () => {
    const s = stage();
    dutiesPassed(s);
    writeState(s, 'purge', ONE);
    checks(s, ['--summary'], { STUB_OVERDUE: 'no|0|0|-' });
    expect(told(s).map((m) => m.name), 'none counted is not none overdue').toEqual(['Daily summary']);
    expect(lineOf(told(s)[0]!.body, 'Organisations whose erasure is overdue')).toMatch(/not given: [^\n]*row security/);
    expect(remembered(s)).toBe(ONE);
  });

  it('the summary counts them, names none, and says where to look', () => {
    const s = stage();
    dutiesPassed(s);
    checks(s, ['--summary'], { STUB_OVERDUE: `yes|2|27|${ONE} ${TWO}` });
    const summary = told(s).find((m) => m.name === 'Daily summary')!.body;
    const line = lineOf(summary, 'Organisations whose erasure is overdue');
    expect(line).toContain('Organisations whose erasure is overdue: 2, the oldest 27 hours past its day');
    expect(line).toContain('incident runbook, "Erasure overdue"');
    expectNothingIdentifying(summary, 'the summary');

    const none = stage();
    dutiesPassed(none);
    checks(none, ['--summary']);
    expect(lineOf(told(none)[0]!.body, 'Organisations whose erasure is overdue')).toBe('Organisations whose erasure is overdue: 0');
  });

  it("its condition is the purge's own, with two hours for the hourly run to come by", () => {
    const flat = (text: string): string => text.replace(/\s+/g, ' ').trim();
    const ts = readFileSync(join(ROOT, 'apps/worker/src/jobs/managed-purge-closed.ts'), 'utf8');
    const due = /pool\.query<DueRow>\(\s*`SELECT t\.id([\s\S]*?)`/.exec(ts)?.[1];
    expect(due, 'the purge no longer picks what is due with this query').toBeTruthy();
    expect(flat(due!)).toContain('c.purge_after <= $1');
    const sh = readFileSync(join(ROOT, 'deploy/compose/box-checks.sh'), 'utf8');
    const sql = /^check_purge\(\) \{[\s\S]*?<<'SQL'[^\n]*\n([\s\S]*?)\nSQL$/m.exec(sh)?.[1];
    expect(sql, 'check_purge and its SQL in deploy/compose/box-checks.sh').toBeTruthy();
    expect(flat(sql!.slice(sql!.indexOf('FROM tenant t')))).toBe(flat(due!).replace('$1', "now() - interval '2 hours'") + ';');
    // The purge runs every hour, so two hours past the day is not a purge that has yet to come.
    const catalog = readFileSync(join(ROOT, 'packages/scheduler/src/pg-boss/catalog.ts'), 'utf8');
    expect(catalog).toMatch(/name: 'managed-purge-closed', cron: '\d+ \* \* \* \*'/);
  });
});

describe("the summary says what was erased, whether a hold is left on, and what the duty `images` removed", () => {
  const summary = (env: Record<string, string> = {}, before: (s: Stage) => void = () => {}) => {
    const s = stage();
    dutiesPassed(s);
    before(s);
    const r = checks(s, ['--summary'], env);
    return { ...r, body: told(s).find((m) => m.name === 'Daily summary')!.body, sql: readFileSync(s.sqlLog, 'utf8') };
  };

  it('the organisations erased in the last 24 hours: none is none, and more names the two steps by hand and where they are written', () => {
    const none = summary();
    expect(none.status, none.out).toBe(0);
    expect(lineOf(none.body, 'Organisations erased')).toBe('Organisations erased in the last 24 hours: none');
    const two = summary({ STUB_ERASED: 'yes|2' });
    const line = lineOf(two.body, 'Organisations erased');
    expect(line).toContain('Organisations erased in the last 24 hours: 2');
    expect(line).toMatch(/Google's list of test users/);
    expect(line).toMatch(/sign-in accounts/);
    // The section it names is one the runbook has.
    const section = /operator runbook, "([^"]+)"/.exec(line)?.[1] ?? '';
    expect(readFileSync(join(ROOT, 'docs/operator-runbook.md'), 'utf8')).toMatch(new RegExp(`^#{2,4} (?:\\d+\\. )?${section}$`, 'm'));
    // Receipts a purge completed, of the last day; a close alone completes none.
    expect(two.sql).toContain("FROM erasure_record WHERE purged_at >= now() - interval '24 hours'");
    expectNothingIdentifying(two.body, 'the summary');
  });

  it('the hold on new passes: none, or on, since when and for how long, and where it is lifted', () => {
    expect(lineOf(summary().body, 'The hold on new passes')).toBe('The hold on new passes: none');
    const on = summary({ STUB_HOLD: 'yes|1|2026-10-19T05:00:00Z|51' });
    expect(lineOf(on.body, 'The hold on new passes')).toBe(
      'The hold on new passes: on since 2026-10-19T05:00:00Z, 51 hours: no new pass starts until it is lifted in the app (Support, Hold new passes)',
    );
    expect(on.status, on.out).toBe(0);
  });

  it('the organisations held on their own (0143 T2d): none, or how many, since when the oldest, and where it is lifted; never which', () => {
    expect(lineOf(summary().body, 'Organisations held on their own')).toBe('Organisations held on their own: none');
    const two = summary({ STUB_OWN_HOLDS: 'yes|2|2026-10-19T05:00:00Z|51' });
    expect(two.status, two.out).toBe(0);
    expect(lineOf(two.body, 'Organisations held on their own')).toBe(
      'Organisations held on their own: 2, the oldest since 2026-10-19T05:00:00Z, 51 hours: none of their migrations copies until it is lifted in the app (Support, the organisation marked Held, Lift the hold)',
    );
    // The hold on everybody is another line, and one does not stand for the other.
    expect(lineOf(two.body, 'The hold on new passes')).toBe('The hold on new passes: none');
    const asked = two.sql.split(/^-- /m).filter((chunk) => chunk.includes('organisation_hold'));
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/FROM organisation_hold\s+WHERE ended_at IS NULL;/);
    expect(asked[0], 'the summary counts, and never says which').not.toContain('tenant_id');
    // What it tells the reader to look for is what Support shows.
    const words = readFileSync(join(ROOT, 'apps/web/src/i18n/operator-strings.ts'), 'utf8');
    expect(words).toContain("'support.ownHold.badge': 'Held'");
    expect(words).toContain("'support.ownHold.end': 'Lift the hold'");
  });

  it.each([
    ['the erasures done', 'ERASED', 'Organisations erased in the last 24 hours', 'the organisations erased', ['yes|many', '', 'maybe|1']],
    ['the hold', 'HOLD', 'The hold on new passes', 'the hold', ['yes|1|yesterday|5', '', 'yes|1|-|0', 'yes|0|2026-10-19T05:00:00Z|51']],
    [
      'the holds on one organisation',
      'OWN_HOLDS',
      'Organisations held on their own',
      'the organisations held on their own',
      ['yes|1|yesterday|5', '', 'yes|1|-|0', 'yes|0|2026-10-19T05:00:00Z|51'],
    ],
  ] as const)('%s: what cannot be read is not read, never none, costs no other line, and the run fails (hard rule 9)', (_what, stub, start, problem, answers) => {
    for (const env of [{ [`STUB_${stub}_FAIL`]: '1' }, ...answers.map((a) => ({ [`STUB_${stub}`]: a }))]) {
      const r = summary(env as Record<string, string>);
      const what = JSON.stringify(env);
      expect(r.status, `${what}: ${r.out}`).toBe(1);
      expect(lineOf(r.body, start), what).toBe(`${start}: not read`);
      expect(r.body, what).toMatch(new RegExp(`What could not be read[\\s\\S]*${problem}`));
      expect(r.body, what).toContain('run 1234, run_event 567890, item 12345, app_event 678');
      expect(r.body, what).not.toContain('does not exist');
    }
    const bound = summary({ [`STUB_${stub}`]: stub === 'ERASED' ? 'no|0' : 'no|0|-|0' });
    expect(lineOf(bound.body, start)).toMatch(/: not given: [^\n]*row security/);
  });

  const images = (line: string | null) => (s: Stage) => {
    if (line === null) return;
    mkdirSync(join(s.persist, 'image-prune'), { recursive: true });
    writeFileSync(join(s.persist, 'image-prune', 'last'), `${line}\n`);
  };
  it.each([
    ['a run that removed something', `${NOW - 100} 2026-10-20T13:18:02Z removed 2 1 3.4GB 41.2 47.0`, 'Images and build cache: at 2026-10-20T13:18:02Z, 2 image(s) without a name, 1 old version(s) and 3.4GB of build cache removed; 41.2 GB free before, 47.0 GB after'],
    ['one that had nothing to do', `${NOW - 100} 2026-10-20T13:18:02Z removed 0 0 0B 47.0 47.0`, 'Images and build cache: at 2026-10-20T13:18:02Z, 0 image(s) without a name, 0 old version(s) and 0B of build cache removed; 47.0 GB free before, 47.0 GB after'],
    ['one that could not read the size or the space', `${NOW - 100} 2026-10-20T13:18:02Z removed 2 0 - - -`, 'Images and build cache: at 2026-10-20T13:18:02Z, 2 image(s) without a name, 0 old version(s) and build cache removed (how much of it was not read); the free space was not read'],
    ['one that failed', `${NOW - 100} 2026-10-20T13:18:02Z failed 0 0 - - -`, "Images and build cache: the run at 2026-10-20T13:18:02Z failed; the duties' journal says why"],
    ['switched off', `${NOW - 100} 2026-10-20T13:18:02Z off 0 0 - - -`, "Images and build cache: nothing is removed (IMAGE_PRUNE=false in live's .env)"],
    ['no run yet', null, 'Images and build cache: no run of the duty images is recorded yet'],
  ] as Array<[string, string | null, string]>)('the images and build cache, from the record the duty leaves: %s', (_what, record, expected) => {
    const r = summary({}, images(record));
    expect(r.status, r.out).toBe(0);
    expect(lineOf(r.body, 'Images and build cache')).toBe(expected);
  });

  it('a record it did not leave is not read, and the run fails', () => {
    for (const line of ['', 'yesterday', `${NOW} 2026-10-20T13:18:02Z removed two 1 3.4GB 41.2 47.0`, `${NOW} 2026-10-20T13:18:02Z removed 2 1 $(id) 41.2 47.0`]) {
      const r = summary({}, images(line));
      expect(r.status, line).toBe(1);
      expect(lineOf(r.body, 'Images and build cache'), line).toBe('Images and build cache: not read');
      expect(r.body, line).not.toContain('$(id)');
    }
  });
});

// ===========================================================================
// The jobs and the pooler (workplan 0142 T4)
// ===========================================================================

/** What check_jobs' one SELECT answers: hold|due|running|past their limit|oldest due, s|most due|stuck queues|which. */
const JOBS = {
  none: '0|0|0|0|0|-|0|-',
  stuck: '0|7|0|0|1500|run-verification 5, run-discovery 2|1|run-verification 5',
  busy: '0|9|3|0|1500|run-delta-sync 9|1|run-delta-sync 9',
  held: '1|7|0|0|1500|run-verification 7|1|run-verification 7',
};

const PG_BOSS_PLANS = join(
  dirname(createRequire(join(ROOT, 'packages', 'scheduler', 'package.json')).resolve('pg-boss/package.json')),
  'dist',
  'plans.js',
);

describe('the jobs: one message when jobs are due and none runs, one when they run again (workplan 0142 T4)', () => {
  it('a queue with a job due for ten minutes and none started, while none runs, is one message; a second run sends nothing; jobs that run again are one more', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, [], { STUB_JOBS: JOBS.stuck });
    expect(r.status, r.out).toBe(0);
    const sent = told(s);
    expect(sent.map((m) => `${m.name}: ${m.detail}`)).toEqual([
      'Jobs waiting, none running: 7 due, the oldest for 25 minutes, none running',
    ]);
    const body = sent[0]!.body;
    expect(body).toContain('none of whose jobs started in that time: run-verification 5');
    expect(body).toContain('./deploy/compose/operator.sh jobs');
    expect(body).toContain('docker compose -f deploy/compose/managed.yml logs --since 30m worker');
    expect(body).toContain('No hold is on.');
    expectNothingIdentifying(body, 'the message');

    clearTold(s);
    expect(checks(s, [], { STUB_JOBS: JOBS.stuck, STUB_NOW: String(NOW + 600) }).status).toBe(0);
    expect(told(s), 'said once, not every ten minutes').toEqual([]);

    expect(checks(s, [], { STUB_NOW: String(NOW + 1200) }).status).toBe(0);
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(['Jobs running again: 0 due, 0 running']);
    clearTold(s);
    expect(checks(s, [], { STUB_NOW: String(NOW + 1800) }).status).toBe(0);
    expect(told(s)).toEqual([]);
    expect(readFileSync(join(s.persist, 'box-checks', 'jobs'), 'utf8').trim()).toBe('ok');
  });

  it('a worker busy at its limit is not a stall: with a job running nothing is told, and a stall it told stays told', () => {
    const s = stage();
    dutiesPassed(s);
    expect(checks(s, [], { STUB_JOBS: JOBS.busy }).status).toBe(0);
    expect(told(s)).toEqual([]);
    expect(existsSync(join(s.persist, 'box-checks', 'jobs')), 'busy is neither stuck nor ok').toBe(false);

    writeState(s, 'jobs', 'stuck');
    expect(checks(s, [], { STUB_JOBS: JOBS.busy }).status).toBe(0);
    expect(told(s), 'a queue still stuck is not "running again"').toEqual([]);
    expect(readFileSync(join(s.persist, 'box-checks', 'jobs'), 'utf8').trim()).toBe('stuck');
  });

  it('while a hold is on, a deploy’s window, nothing is told, what it remembers stays, and the summary says why', () => {
    const s = stage();
    dutiesPassed(s);
    writeState(s, 'jobs', 'ok');
    expect(checks(s, [], { STUB_JOBS: JOBS.held }).status).toBe(0);
    expect(told(s)).toEqual([]);
    expect(readFileSync(join(s.persist, 'box-checks', 'jobs'), 'utf8').trim()).toBe('ok');

    writeState(s, 'jobs', 'stuck');
    expect(checks(s, ['--summary'], { STUB_JOBS: JOBS.held }).status).toBe(0);
    expect(told(s).map((m) => m.name), 'no "running again" under a hold').toEqual(['Daily summary']);
    expect(told(s)[0]!.body).toContain(
      'Jobs: 7 due, 0 running; the oldest due for 25 minutes, the queues with most: run-verification 7; ' +
        'none started in ten minutes in: run-verification 7 (a hold is on, so nothing is told)',
    );
    expect(readFileSync(join(s.persist, 'box-checks', 'jobs'), 'utf8').trim()).toBe('stuck');
  });

  it('jobs it cannot read are a NOT DONE and a failed exit, never a message, and never "none due"', () => {
    for (const extra of [
      { STUB_JOBS_FAIL: '1' },
      { STUB_JOBS: '0|7|0|0|1500|run-verification 5; DROP|1|run-verification 5' },
      { STUB_JOBS: '0|seven|0|0|1500|-|0|-' },
      { STUB_JOBS: '' },
    ]) {
      const s = stage();
      dutiesPassed(s);
      const r = checks(s, [], extra);
      expect(r.status, JSON.stringify(extra)).toBe(1);
      expect(r.out).toContain('NOT DONE: the jobs');
      expect(told(s)).toEqual([]);
      expect(existsSync(join(s.persist, 'box-checks', 'jobs'))).toBe(false);
    }
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, ['--summary'], { STUB_JOBS_FAIL: '1' });
    expect(r.status, r.out).toBe(1);
    const body = told(s)[0]!.body;
    expect(body).toContain('Jobs: not read');
    expect(body).toMatch(/What could not be read[\s\S]*the jobs/);
  });

  it('asks as pg-boss fetches: created or retry, its start passed, not blocked, its queue not paused; stuck is ten minutes without a start; running is within its own time limit', () => {
    const s = stage();
    dutiesPassed(s);
    checks(s);
    const sql = readFileSync(s.sqlLog, 'utf8');
    const jobs = sql.split(/^-- /m).find((chunk) => chunk.includes('platform_pause')) ?? '';
    for (const part of [
      "j.state IN ('created', 'retry')",
      'NOT j.blocked',
      'j.start_after <= now()',
      'q.paused_on IS NOT NULL',
      "s.started_on >= now() - interval '10 minutes'",
      "oldest <= now() - interval '10 minutes'",
      "state = 'active' AND started_on + expire_seconds * interval '1 second' > now()",
      'platform_pause WHERE ended_at IS NULL',
    ]) {
      expect(jobs, part).toContain(part);
    }
    // pg-boss's own fetch: if a release changes what a waiting job is, this
    // fails, and the box checks' question is changed with it.
    const plans = readFileSync(PG_BOSS_PLANS, 'utf8');
    const fetch = plans.slice(plans.indexOf('const baseConditionsFor = (a) => ['), plans.indexOf("].filter(Boolean).join('\\n          AND ');", plans.indexOf('const baseConditionsFor = (a) => [')));
    expect(fetch, 'pg-boss fetches no baseConditionsFor any more').toContain('${a}.name');
    expect(fetch).toContain("${a}.state < '${JOB_STATES.active}'");
    expect(fetch).toContain('NOT ${a}.blocked');
    expect(fetch).toContain('pauseGate');
    expect(fetch).toContain('${a}.start_after <= ${schema}.job_now()');
    expect(fetch.split('\n').filter((l) => l.trim().startsWith('`') || l.trim().startsWith('!') || l.trim().startsWith('has') || l.trim() === 'pauseGate,'), 'pg-boss added a condition to its fetch').toHaveLength(7);
    expect(plans).toContain("pq.paused_on IS NOT NULL");
    expect(plans).toContain("CLOCK_FUNCTION_BODY = 'SELECT pg_catalog.now();'");
  });
});

describe('the pooler: one message when clients wait at two runs in a row, one when none waits (workplan 0142 T4)', () => {
  it('one run with clients waiting is the journal’s; two in a row are one message; a third sends nothing; none waiting is one more', () => {
    const s = stage();
    dutiesPassed(s);
    const waiting = { STUB_POOL_WAITING: '3', STUB_POOL_MAXWAIT: '4' };
    const first = checks(s, [], waiting);
    expect(first.status, first.out).toBe(0);
    expect(first.out).toContain('a second run in a row with clients waiting tells the owner');
    expect(told(s)).toEqual([]);

    expect(checks(s, [], { ...waiting, STUB_NOW: String(NOW + 600) }).status).toBe(0);
    const sent = told(s);
    expect(sent.map((m) => `${m.name}: ${m.detail}`)).toEqual([
      'Connections waiting: 3 clients waiting, the longest for 4 seconds',
    ]);
    expect(sent[0]!.body).toContain('query_wait_timeout');
    expect(sent[0]!.body).toContain('docker compose -f deploy/compose/managed.yml logs --since 30m pgbouncer');
    expectNothingIdentifying(sent[0]!.body, 'the message');

    clearTold(s);
    expect(checks(s, [], { ...waiting, STUB_NOW: String(NOW + 1200) }).status).toBe(0);
    expect(told(s)).toEqual([]);
    expect(checks(s, [], { STUB_NOW: String(NOW + 1800) }).status).toBe(0);
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual(['Connections free again: none waiting']);
  });

  it('one run with clients waiting between two without is never a message', () => {
    const s = stage();
    dutiesPassed(s);
    checks(s, [], { STUB_POOL_WAITING: '2', STUB_POOL_MAXWAIT: '9' });
    checks(s, [], { STUB_NOW: String(NOW + 600) });
    checks(s, [], { STUB_NOW: String(NOW + 1200) });
    expect(told(s)).toEqual([]);
    expect(readFileSync(join(s.persist, 'box-checks', 'pool'), 'utf8').trim()).toBe('ok');
  });

  it('a wait under a second is a blip, and the console’s own pool is never counted', () => {
    const s = stage();
    dutiesPassed(s);
    const blip = { STUB_POOL_WAITING: '5', STUB_POOL_MAXWAIT: '0' };
    checks(s, [], blip);
    checks(s, [], { ...blip, STUB_NOW: String(NOW + 600) });
    expect(told(s)).toEqual([]);
    checks(s, ['--summary'], { ...blip, STUB_NOW: String(NOW + 1200) });
    const body = told(s)[0]!.body;
    // The console's row waits 7 clients for 99 seconds in the stub: neither is read.
    expect(body).toContain(
      'The pooler: 0 clients waiting a second or more now; the longest wait a check saw since the last summary: 0 seconds',
    );
  });

  it('is asked inside the pgbouncer container, as its healthcheck asks, with the password from that container’s environment and never on a command line', () => {
    const s = stage();
    dutiesPassed(s);
    checks(s);
    const execs = calls(s, 'docker').filter((l) => l.startsWith('docker exec -i id-ownpace-live-pgbouncer '));
    expect(execs).toEqual([
      'docker exec -i id-ownpace-live-pgbouncer sh -c PGPASSWORD="$PGBOUNCER_AUTH_PASSWORD" psql -X -q -A -F "|" -P footer=off -h 127.0.0.1 -p 6432 -U pgbouncer_auth -d pgbouncer',
    ]);
    expect(readFileSync(s.log, 'utf8')).not.toContain(SENTINEL);
    const said = readFileSync(s.sqlLog, 'utf8').split(/^-- .*$/m).map((c) => c.trim()).filter(Boolean);
    expect(said.filter((c) => c.includes('SHOW'))).toEqual(['SHOW POOLS;']);
    // The healthcheck asks the same, as the same user.
    expect(readFileSync(join(COMPOSE_DIR, 'managed.yml'), 'utf8')).toContain(
      'PGPASSWORD=$${PGBOUNCER_AUTH_PASSWORD} psql -h 127.0.0.1 -p 6432 -U pgbouncer_auth -d pgbouncer',
    );
    expect(readFileSync(join(COMPOSE_DIR, 'pgbouncer', 'pgbouncer.ini'), 'utf8')).toMatch(/^stats_users = pgbouncer_auth$/m);
  });

  it('a pooler it cannot read is a NOT DONE and a failed exit, never a message', () => {
    for (const extra of [
      { STUB_POOLS_FAIL: '1' },
      { STUB_POOL_HEADER: 'database|user|cl_active' },
      { STUB_POOL_WAITING: 'many' },
      { STUB_RUNNING: 'ownpace-managed' },
    ]) {
      const s = stage();
      dutiesPassed(s);
      const r = checks(s, [], extra);
      expect(r.status, JSON.stringify(extra)).toBe(1);
      expect(r.out).toContain('NOT DONE: the pooler');
      expect(told(s)).toEqual([]);
      expect(existsSync(join(s.persist, 'box-checks', 'pool'))).toBe(false);
    }
  });
});

describe('the summary counts the jobs, those that failed, the warnings and errors, and the pooler’s longest wait (workplan 0142 T4)', () => {
  it('names only the code’s own words, with counts, and sets the longest wait back once it is sent', () => {
    const s = stage();
    dutiesPassed(s);
    writeState(s, 'pool-longest', '17');
    const r = checks(s, ['--summary'], {
      STUB_JOBS: '0|2|1|0|30|run-delta-sync 2|0|-',
      STUB_FAILED: '4|run-verification 3, managed-digest 1',
      STUB_EVENTS: 'yes|2|11|graph.throttled 6, caldav.retry 5, sync.error 2',
      STUB_POOL_MAXWAIT: '3',
    });
    expect(r.status, r.out).toBe(0);
    const body = told(s)[0]!.body;
    expect(body).toContain('Jobs: 2 due, 1 running; the oldest due for 0 minutes, the queues with most: run-delta-sync 2');
    expect(body).toContain(
      'Jobs failed in the last 24 hours: 4 (the queues with most: run-verification 3, managed-digest 1; ' +
        './deploy/compose/operator.sh jobs failures <queue> says why)',
    );
    expect(body).toContain(
      'Warnings and errors in the last 24 hours: 2 errors, 11 warnings (the events with most: graph.throttled 6, caldav.retry 5, sync.error 2)',
    );
    expect(body).toContain(
      'The pooler: 0 clients waiting a second or more now; the longest wait a check saw since the last summary: 17 seconds',
    );
    expect(readFileSync(join(s.persist, 'box-checks', 'pool-longest'), 'utf8').trim()).toBe('0');
    expectNothingIdentifying(body, 'the summary');
    // The failures are pg-boss's final state, of the last day; the events app_event's, of the last day.
    const sql = readFileSync(s.sqlLog, 'utf8');
    expect(sql).toContain("WHERE state = 'failed' AND completed_on >= now() - interval '24 hours'");
    expect(sql).toMatch(/FROM app_event\s+WHERE at >= now\(\) - interval '24 hours'/);
  });

  it('a day without failures or events says 0, and a longer wait seen now is kept', () => {
    const s = stage();
    dutiesPassed(s);
    writeState(s, 'pool-longest', '2');
    checks(s, ['--summary'], { STUB_POOL_MAXWAIT: '5' });
    const body = told(s)[0]!.body;
    expect(body).toContain('Jobs: 0 due, 0 running\n');
    expect(body).toContain('Jobs failed in the last 24 hours: 0\n');
    expect(body).toContain('Warnings and errors in the last 24 hours: 0 errors, 0 warnings\n');
    expect(body).toContain('the longest wait a check saw since the last summary: 5 seconds');
  });

  it('a role that row security binds gives no events, and says why; a word that is not the code’s own is "not read", never sent', () => {
    let s = stage();
    dutiesPassed(s);
    checks(s, ['--summary'], { STUB_EVENTS: 'no|0|0|-' });
    expect(told(s)[0]!.body).toMatch(/Warnings and errors in the last 24 hours: not given: [^\n]*row security/);

    for (const extra of [
      { STUB_EVENTS: 'yes|1|0|Graph Error 1' },
      { STUB_EVENTS: 'yes|1|0|tenant 5f0c@example.test 1' },
      { STUB_FAILED: '1|run verification 1' },
    ]) {
      s = stage();
      dutiesPassed(s);
      const r = checks(s, ['--summary'], extra);
      expect(r.status, JSON.stringify(extra)).toBe(1);
      const body = told(s)[0]!.body;
      expect(body).toMatch(/: not read/);
      expect(body).not.toContain('Graph Error');
      expect(body).not.toContain('example.test');
      expect(body).not.toContain('run verification');
    }
  });
});

describe('the copy before an update: copy-before-update.sh deletes it once proven, and the owner is told once (workplan 0132 T9)', () => {
  const copyCalls = (s: Stage): string[] => calls(s, 'copy-before-update.sh');
  /** What it remembers of a deleted copy whose mail is not sent yet. */
  const pending = (s: Stage): string => {
    const f = join(s.persist, 'box-checks', 'copy-proven');
    return existsSync(f) ? readFileSync(f, 'utf8').replace(/\n$/, '') : '';
  };
  const summaryOf = (s: Stage): string => told(s).find((m) => m.name === 'Daily summary')?.body ?? '';

  it('every run asks copy-before-update.sh delete-if-proven, exactly that, and none sends nothing', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s);
    expect(r.status, r.out).toBe(0);
    expect(copyCalls(s)).toEqual(['copy-before-update.sh delete-if-proven']);
    expect(told(s)).toEqual([]);
    expect(r.out).toContain('the copy before an update');
  });

  it("none: the summary says there is none, under live's own lines", () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, ['--summary']);
    expect(r.status, r.out).toBe(0);
    // Live's rows, the beat, the hold, the organisations held on their own, the
    // erasures that are overdue, passed by and done, the jobs, those that
    // failed, the warnings and errors, and the pooler come first (0142 T4 added
    // four, 2026-12-23 three, 0143 T2d one).
    expect(summaryOf(s)).toMatch(/^On ownpace-live\n( {2}.*\n){11} {2}The copy before an update: none here$/m);
  });

  it('a copy deleted is one "Update proven": the tag, the times, the passes, the number of files, and their names in the journal only', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, ['--summary'], {
      STUB_COPY_LINE: DELETED,
      STUB_COPY_SAID: SAID,
      STUB_PROVEN_FILE: join(s.persist, 'box-checks', 'copy-proven'),
    });
    expect(r.status, r.out).toBe(0);
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual([`Update proven: ${NEXT}`, `Daily summary: ${day(NOW)}`]);
    // Kept before the mail is tried: a run killed while the mail hangs leaves
    // the deletion for the next run to tell.
    const log = readFileSync(s.log, 'utf8').split('\n');
    expect(log[log.indexOf('tell-owner.sh Update proven') + 1], 'the deletion was not kept before the mail was tried').toBe(
      `proven-at-send ${DELETED}`,
    );
    const body = told(s)[0]!.body;
    for (const words of [
      `The update to ${NEXT} is proven`,
      `took at ${TOOK} (deploys.log)`,
      `taken at ${TAKEN}, before ${NEXT}`,
      '2 pass(es)',
      '5 file(s)',
      './deploy/compose/copy-before-update.sh delete',
      'journalctl --user -u ownpace-box-checks -n 50 --no-pager',
      "COPY_DELETE_WHEN_PROVEN=false in live's .env",
    ]) {
      expect(body, `the mail does not say ${words}`).toContain(words);
    }
    expect(body, 'a file name went into the mail').not.toContain(DUMP);
    expect(r.out, 'the journal does not name the files deleted').toContain(DUMP);
    expect(summaryOf(s)).toContain(`The copy before an update: deleted at ${iso(NOW)}: the update to ${NEXT} is proven`);
    expect(pending(s)).toBe('');

    clearTold(s);
    const again = checks(s);
    expect(again.status, again.out).toBe(0);
    expect(told(s), 'a copy deleted is told once').toEqual([]);
  });

  it('a mail that could not be sent: the line is kept, nothing more is asked until it is sent, and it is sent once, first', () => {
    const s = stage();
    dutiesPassed(s);
    const failed = checks(s, [], { STUB_COPY_LINE: DELETED, STUB_COPY_SAID: SAID, STUB_TELL_FAIL: '1' });
    expect(failed.status, failed.out).toBe(1);
    expect(failed.out).toMatch(/NOT DONE: "Update proven" could not be sent/);
    expect(pending(s), 'the deletion is remembered for a later run to tell').toBe(DELETED);

    // The relay still down: the mail is tried again, and no delete is asked for.
    writeFileSync(s.log, '');
    const still = checks(s, [], { STUB_COPY_LINE: DELETED, STUB_TELL_FAIL: '1' });
    expect(still.status, still.out).toBe(1);
    expect(copyCalls(s), 'another delete was asked for while a deletion was untold').toEqual([]);
    expect(pending(s)).toBe(DELETED);

    // The relay back: the mail first, then the question.
    writeFileSync(s.log, '');
    clearTold(s);
    const sent = checks(s);
    expect(sent.status, sent.out).toBe(0);
    expect(told(s).map((m) => `${m.name}: ${m.detail}`)).toEqual([`Update proven: ${NEXT}`]);
    const order = readFileSync(s.log, 'utf8')
      .split('\n')
      .filter((l) => /^(tell-owner|copy-before-update)\.sh /.test(l));
    expect(order).toEqual(['tell-owner.sh Update proven', 'copy-before-update.sh delete-if-proven']);
    expect(pending(s)).toBe('');

    clearTold(s);
    expect(checks(s).status).toBe(0);
    expect(told(s)).toEqual([]);
  });

  it('a copy kept is no mail, and the summary says why, on which day', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, ['--summary'], { STUB_COPY_LINE: ['kept', 'held', TAKEN, NEXT, '3'].join('\t') });
    expect(r.status, r.out).toBe(0);
    expect(told(s).map((m) => m.name)).toEqual(['Daily summary']);
    expect(summaryOf(s)).toContain(
      `The copy before an update: taken ${TAKEN}, before ${NEXT}, day 3 of at most 7: kept, a hold is on now: the box checks delete nothing while one is`,
    );
  });

  it.each(['no-note', 'off', 'no-took', 'did-not-take', 'hold-on', 'no-pass', 'unfinished', 'held', 'grace', 'head-moved', 'unlisted'])(
    'kept (%s): a reason of its own in the summary, and no mail',
    (code) => {
      const s = stage();
      dutiesPassed(s);
      const line = code === 'no-note' ? 'kept\tno-note\t-\t-\t-' : ['kept', code, TAKEN, NEXT, '2'].join('\t');
      const r = checks(s, ['--summary'], { STUB_COPY_LINE: line });
      expect(r.status, r.out).toBe(0);
      expect(told(s).map((m) => m.name)).toEqual(['Daily summary']);
      expect(summaryOf(s)).toMatch(/The copy before an update: taken \S+, before \S+, day \S+ of at most 7: kept, \S/);
    },
  );

  it('it cannot tell (unread, exit 1): a NOT DONE naming the code, no mail, and the summary says what could not be read', () => {
    const s = stage();
    dutiesPassed(s);
    const said = '[copy-before-update] the database could not be read (above), and a database that cannot be read proves nothing.';
    const r = checks(s, ['--summary'], { STUB_COPY_LINE: 'unread\tdb', STUB_COPY_RC: '1', STUB_COPY_SAID: said });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain('NOT DONE: the copy before an update: whether its update is proven (db)');
    expect(r.out, 'what it said is not in the journal').toContain(said);
    expect(told(s).map((m) => m.name)).toEqual(['Daily summary']);
    expect(summaryOf(s)).toContain('The copy before an update: not read');
    expect(summaryOf(s)).toMatch(/What could not be read[\s\S]*the copy before an update: whether its update is proven \(db\)/);
    expect(summaryOf(s), 'what a tool said went into a mail').not.toContain(said);
  });

  it.each([
    ['two lines, a path and an id', `deleted\t${TAKEN}\n/home/someone/.persistent/ownpace-live/copy-before-update\n${AN_ID}`, '0'],
    ['a deleted line whose time is not one', DELETED.replace(TOOK, 'yesterday'), '0'],
    ['a deleted line that deleted no file', DELETED.replace(/\t5$/, '\t0'), '0'],
    ['a deleted line with a field too many', `${DELETED}\textra`, '0'],
    ['a kept line with a code it does not give', ['kept', 'because', TAKEN, NEXT, '3'].join('\t'), '0'],
    ['a kept line with a path for its tag', ['kept', 'held', TAKEN, '/home/someone', '3'].join('\t'), '0'],
    ['unread, but exit 0', 'unread\tdb', '0'],
    ['unread with a code it does not give', 'unread\teverything', '1'],
    ['none, but exit 1', 'none', '1'],
    ['a deleted line, but exit 1', DELETED, '1'],
    ['nothing at all, exit 2', '', '2'],
  ])('%s: a NOT DONE, no mail, nothing remembered, and none of it printed', (_label, line, rc) => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, ['--summary'], { STUB_COPY_LINE: line, STUB_COPY_RC: rc });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain(
      `NOT DONE: the copy before an update: copy-before-update.sh delete-if-proven answered nothing this reads (exit ${rc})`,
    );
    expect(told(s).map((m) => m.name)).toEqual(['Daily summary']);
    expect(summaryOf(s)).toContain('The copy before an update: not read');
    expect(pending(s)).toBe('');
    // Its times, tags, paths and ids (a count is too short to tell apart):
    // nothing of the line goes anywhere.
    for (const part of line.split(/[\t\n]/).filter((p) => p.length > 3 && /[0-9/]/.test(p))) {
      expect(r.out, `what it printed on stdout was printed: ${part}`).not.toContain(part);
      expect(readFileSync(s.told, 'utf8'), `what it printed on stdout was mailed: ${part}`).not.toContain(part);
    }
  });

  it('copy-before-update.sh not there: a NOT DONE, and the disk and the duties are still checked', () => {
    const s = stage();
    dutiesPassed(s, NOW - 27 * HOUR);
    free(s, { docker: 14, persist: 100 });
    rmSync(join(s.compose, 'copy-before-update.sh'));
    const r = checks(s);
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain('NOT DONE: the copy before an update: copy-before-update.sh is not beside this script, or cannot be run');
    expect(told(s).map((m) => m.name)).toEqual(['Disk below the floor', 'Daily duties late']);
  });

  it('a copy-proven it did not write: a NOT DONE, and no delete is asked for until it is gone', () => {
    const s = stage();
    dutiesPassed(s);
    writeState(s, 'copy-proven', `deleted\t${TAKEN}\tnot a line it wrote`);
    const r = checks(s, [], { STUB_COPY_LINE: DELETED });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toMatch(/NOT DONE: the copy before an update: copy-proven/);
    expect(copyCalls(s)).toEqual([]);
    expect(told(s)).toEqual([]);
  });
});

// ===========================================================================
// tell-owner.sh
// ===========================================================================

function tell(s: Stage, args: string[], body = '', extra: NodeJS.ProcessEnv = {}) {
  const r = spawnSync(join(s.compose, 'tell-owner.sh'), args, {
    encoding: 'utf8',
    input: body,
    env: { ...s.env, ...extra },
    cwd: join(s.root, 'ownpace-live'),
    timeout: 30_000,
  });
  return { status: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

/** Each call's config, as curl read it from fd 3. */
const configs = (s: Stage): string[] =>
  readFileSync(s.curl.config, 'utf8')
    .split(/^=== end\n?/m)
    .filter(Boolean);
const mails = (s: Stage): string[] =>
  readFileSync(s.curl.mail, 'utf8')
    .split(/^=== end\n?/m)
    .filter(Boolean);

/** A config's lines as `key value`, the value unquoted the way curl reads it: quoted with escapes, or one bare word. */
function configLines(cfg: string): string[] {
  return cfg
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const m = /^([a-z-]+)(?:\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^\s"]+)))?$/.exec(l);
      if (!m) return `UNREADABLE ${l}`;
      if (m[2] !== undefined) return `${m[1]} ${m[2].replace(/\\(.)/g, '$1')}`;
      return m[3] !== undefined ? `${m[1]} ${m[3]}` : m[1]!;
    });
}

describe('the website’s visits so far today, every run (workplans 0183 and 0184; the owner, 2026-12-21: "I want live stats, not just with each deploy.")', () => {
  const visitsCalls = (s: Stage): string[] => calls(s, 'site-visits.sh');
  const visitsLines = (out: string): string[] => out.split('\n').filter((l) => l.startsWith('[box-checks] visits: '));

  it('every run asks site-visits.sh --today, exactly that, and says its one line in the journal', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s);
    expect(r.status, r.out).toBe(0);
    expect(visitsCalls(s)).toEqual(['site-visits.sh --today']);
    expect(visitsLines(r.out)).toEqual([
      "[box-checks] visits: today so far: the day totals of 2026-10-20 and 2026-10-21 written to ownpace-live's database; no report, totals.tsv or trends.html was touched.",
    ]);
    expect(told(s)).toEqual([]);
  });

  it.each([
    ['fails', '1'],
    ['is refused', '2'],
  ])('a count that %s is one line, and never the run’s failure nor a mail: the next run counts again', (_l, rc) => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, [], { STUB_VISITS_RC: rc });
    expect(r.status, r.out).toBe(0);
    expect(visitsLines(r.out)).toEqual([
      `[box-checks] visits: not counted (exit ${rc}), the next run counts again: FAIL: the day totals could not be written to ownpace-live's database (psql's words above).`,
    ]);
    expect(r.out).not.toMatch(/NOT DONE/);
    expect(told(s)).toEqual([]);
  });

  it('a count that runs past its time is stopped, one line, and the run goes on', () => {
    const s = stage();
    dutiesPassed(s);
    const started = Date.now();
    const r = checks(s, [], { STUB_VISITS_SLEEP: '30', BOX_CHECKS_VISITS_TIMEOUT: '1' });
    expect(Date.now() - started, 'it waited for the count').toBeLessThan(25_000);
    expect(r.status, r.out).toBe(0);
    expect(visitsLines(r.out)).toEqual(['[box-checks] visits: not counted: it ran past 1s and was stopped; the next run counts again']);
    expect(told(s)).toEqual([]);
  });

  it('a site-visits.sh that is not there is one line, and the rest is checked as ever', () => {
    const s = stage({ noVisits: true });
    dutiesPassed(s);
    const r = checks(s);
    expect(r.status, r.out).toBe(0);
    expect(visitsLines(r.out)).toEqual(['[box-checks] visits: not counted: site-visits.sh is not beside this script, or cannot be run']);
    expect(calls(s, 'df')).toHaveLength(2);
    expect(calls(s, 'copy-before-update.sh')).toEqual(['copy-before-update.sh delete-if-proven']);
  });

  it('a time limit that is not a whole number of seconds is one line, and nothing is counted', () => {
    const s = stage();
    dutiesPassed(s);
    const r = checks(s, [], { BOX_CHECKS_VISITS_TIMEOUT: '2m' });
    expect(r.status, r.out).toBe(0);
    expect(visitsCalls(s)).toEqual([]);
    expect(visitsLines(r.out)).toEqual(['[box-checks] visits: not counted: BOX_CHECKS_VISITS_TIMEOUT is not a whole number of seconds']);
  });

  it('counts last, so a slow count holds back no check and no message', () => {
    const s = stage();
    dutiesPassed(s);
    expect(checks(s).status).toBe(0);
    const order = readFileSync(s.log, 'utf8')
      .split('\n')
      .map((l) => l.split(' ')[0])
      .filter((w) => w === 'df' || w === 'copy-before-update.sh' || w === 'site-visits.sh');
    expect(order).toEqual(['df', 'df', 'copy-before-update.sh', 'site-visits.sh']);
  });
});

describe('tell-owner.sh sends one mail through the alert relay, and puts nothing on a command line', () => {
  it('STARTTLS required on 587, the bare sender, each recipient and the login, all on fd 3', () => {
    const s = stage({ realTell: true });
    const r = tell(s, ['Disk below the floor', '/ has 14 GB free, under 15'], 'Free space on /: 14 GB.\n');
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain('sent');
    const cfgs = configs(s);
    expect(cfgs).toHaveLength(1);
    const lines = configLines(cfgs[0]!);
    expect(lines).toContain('url smtp://smtp.example.test:587');
    expect(lines).toContain('ssl-reqd');
    expect(lines).toContain('mail-from alerts@example.test');
    expect(lines.filter((l) => l.startsWith('mail-rcpt '))).toEqual([
      'mail-rcpt owner@example.test',
      'mail-rcpt second@example.test',
    ]);
    expect(lines).toContain(`user relay-login@example.test:${RELAY_PASSWORD}`);
    expect(lines).toContain('upload-file -');
    // Without it curl sends the message with bare LF line ends, which a relay
    // hardened against SMTP smuggling refuses or rewrites (Postfix's
    // smtpd_forbid_bare_newline, for one).
    expect(lines, 'no crlf: the message would go with bare LF line ends').toContain('crlf');
    expect(lines.some((l) => l.startsWith('UNREADABLE'))).toBe(false);
    // Never on its command line, never in its environment, never printed.
    const argv = readFileSync(s.curl.args, 'utf8');
    expect(argv.trim()).toBe('--config /dev/fd/3');
    expect(readFileSync(s.curl.env, 'utf8')).not.toContain(SENTINEL);
    expect(r.out).not.toContain(SENTINEL);
    expect(r.out).not.toMatch(/example\.test/);
  });

  it('the message: From, To, the subject with the stack, the body as given, and the runbook row; no address in the body', () => {
    const s = stage({ realTell: true });
    tell(s, ['Disk below the floor', '/ has 14 GB free, under 15'], 'Free space on /: 14 GB.\nThe floor is 15 GB.\n');
    const mail = mails(s)[0]!;
    const [head = '', ...rest] = mail.split('\n\n');
    const body = rest.join('\n\n');
    expect(head).toContain('From: "Ownpace" <alerts@example.test>');
    expect(head).toContain('To: owner@example.test, second@example.test');
    expect(head).toContain('Subject: [ownpace-live] Disk below the floor: / has 14 GB free, under 15');
    expect(head).toMatch(/^Date: \w{3}, \d{2} \w{3} \d{4} \d{2}:\d{2}:\d{2} \+0000$/m);
    expect(head).toContain('Content-Type: text/plain; charset=utf-8');
    expect(head).toContain('Auto-Submitted: auto-generated');
    // A Message-ID of its own, on the sender's domain: some receivers refuse a
    // mail without one, and a relay that adds one is not proved here.
    expect(head).toMatch(/^Message-ID: <\d+\.\d+\.\d+@example\.test>$/m);
    expect(body).toContain('Free space on /: 14 GB.\nThe floor is 15 GB.');
    expect(body).toContain('docs/incident-runbook.md, the row "Disk below the floor"');
    expectNothingIdentifying(body, 'the body');
    // Each mail its own.
    tell(s, ['Disk recovered', '/ has 16 GB free, the floor is 15'], 'x\n');
    const ids = mails(s).map((m) => /^Message-ID: (.*)$/m.exec(m)?.[1]);
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it('implicit TLS on 465, and with SMTP_SECURE=true on SMTP_PORT, as the product mails', () => {
    for (const env of ['SMTP_PORT=465\n', 'SMTP_PORT=2465\nSMTP_SECURE=true\n']) {
      const s = stage({ realTell: true, dotEnv: `${LIVE_ENV}${env}` });
      const r = tell(s, ['Test mail', 'by hand'], 'x\n');
      expect(r.status, r.out).toBe(0);
      const lines = configLines(configs(s)[0]!);
      expect(lines.find((l) => l.startsWith('url '))).toMatch(/^url smtps:\/\/smtp\.example\.test:(465|2465)$/);
      expect(lines).not.toContain('ssl-reqd');
    }
    // SMTP_SECURE is the product's relay's: with a port of the alerts' own it does not apply.
    const s = stage({ realTell: true, dotEnv: `${LIVE_ENV}SMTP_SECURE=true\nALERT_SMTP_PORT=587\n` });
    tell(s, ['Test mail'], 'x\n');
    const lines = configLines(configs(s)[0]!);
    expect(lines).toContain('url smtp://smtp.example.test:587');
    expect(lines).toContain('ssl-reqd');
  });

  it("ALERT_* before SMTP_* and NOTIFY_*, as managed.yml hands them to the status page", () => {
    const own = [
      'ALERT_SMTP_HOST=alerts-relay.example.test',
      'ALERT_SMTP_PORT=2587',
      'ALERT_SMTP_USER=alerts-login',
      'ALERT_SMTP_PASSWORD=alerts-secret',
      'ALERT_FROM=status@example.test',
      'ALERT_TO=pager@example.test',
      '',
    ].join('\n');
    const s = stage({ realTell: true, dotEnv: `${LIVE_ENV}${own}` });
    const r = tell(s, ['Test mail'], 'x\n');
    expect(r.status, r.out).toBe(0);
    const lines = configLines(configs(s)[0]!);
    expect(lines).toContain('url smtp://alerts-relay.example.test:2587');
    expect(lines).toContain('mail-from status@example.test');
    expect(lines.filter((l) => l.startsWith('mail-rcpt '))).toEqual(['mail-rcpt pager@example.test']);
    expect(lines).toContain('user alerts-login:alerts-secret');
    expect(readFileSync(s.curl.config, 'utf8')).not.toContain(SENTINEL);
  });

  it('no login is no user line', () => {
    const s = stage({ realTell: true, dotEnv: `${LIVE_ENV}SMTP_USER=\nSMTP_PASSWORD=\n` });
    expect(tell(s, ['Test mail'], 'x\n').status).toBe(0);
    expect(configLines(configs(s)[0]!).some((l) => l.startsWith('user '))).toBe(false);
  });

  it('a curl that fails is a failed exit, with what curl said', () => {
    const s = stage({ realTell: true });
    const r = tell(s, ['Test mail'], 'x\n', { STUB_CURL_FAIL: '1' });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toMatch(/NOT SENT/);
    expect(r.out).toContain('Login denied');
    expect(r.out).toContain('67');
  });

  it("refuses, sending nothing: the OTA stack's .env, a relay that is a placeholder, a traced shell, a name of two lines", () => {
    const cases: Array<[string, StageOptions, string[], NodeJS.ProcessEnv, RegExp]> = [
      ['the OTA .env', { realTell: true, dotEnv: OTA_ENV }, ['Test mail'], {}, /STACK_KIND/],
      [
        'no relay',
        { realTell: true, dotEnv: `${LIVE_ENV}SMTP_HOST=\n` },
        ['Test mail'],
        {},
        /ALERT_SMTP_HOST/,
      ],
      [
        "managed.yml's placeholder",
        { realTell: true, dotEnv: `${LIVE_ENV}ALERT_TO=owner@alert-to-is-not-set.invalid\n` },
        ['Test mail'],
        {},
        /ALERT_TO/,
      ],
      ['xtrace', { realTell: true }, ['Test mail'], { SHELLOPTS: 'xtrace' }, /xtrace/],
      ['two lines', { realTell: true }, ['Test mail\nBcc: x'], {}, /one line/],
      ['no name', { realTell: true }, [], {}, /Usage/],
    ];
    for (const [what, opts, args, extra, says] of cases) {
      const s = stage(opts);
      const r = tell(s, args, 'x\n', extra);
      expect(r.status, `${what}: ${r.out}`).toBe(2);
      expect(r.out, what).toMatch(says);
      expect(readFileSync(s.curl.args, 'utf8'), `${what}: curl was called`).toBe('');
      expect(r.out, what).not.toContain(SENTINEL);
    }
  });
});

describe('tell-owner.sh --unit: what systemd sends when a unit fails', () => {
  it("live's duties failed: their names from the record, the unit's result and the token's date", () => {
    const s = stage({ realTell: true });
    writeRecord(s, 'last-run', NOW - 60, 'failed', 'token,strays');
    const r = tell(s, ['--unit', 'ownpace-box-duties.service'], '', { STUB_RESULT: 'exit-code' });
    expect(r.status, r.out).toBe(0);
    const mail = mails(s)[0]!;
    expect(mail).toContain('Subject: [ownpace-live] Daily duties failed: token, strays');
    expect(mail).toContain(`Failed: token, strays, at ${iso(NOW - 60)}.`);
    expect(mail).toContain('result: exit-code');
    expect(mail).toContain('2026-10-25T13:17:00Z');
    expect(mail).toContain('journalctl --user -u ownpace-box-duties -n 200 --no-pager');
    expectNothingIdentifying(mail.split('\n\n').slice(1).join('\n\n'), 'the body');
  });

  it('a run that left no record of its own (refused, stopped, timed out) is said so, never yesterday\'s record', () => {
    const s = stage({ realTell: true });
    writeRecord(s, 'last-run', NOW - 26 * HOUR, 'passed');
    const r = tell(s, ['--unit', 'ownpace-box-duties.service'], '', { STUB_RESULT: 'timeout' });
    expect(r.status, r.out).toBe(0);
    const mail = mails(s)[0]!;
    expect(mail).toContain('Subject: [ownpace-live] Daily duties failed: result timeout');
    expect(mail).toMatch(/left no record of its own/);
    expect(mail).not.toContain(iso(NOW - 26 * HOUR));
  });

  it('test is the test mail, and another unit is "A unit failed"', () => {
    const s = stage({ realTell: true });
    expect(tell(s, ['--unit', 'test']).status).toBe(0);
    expect(tell(s, ['--unit', 'something-else.service']).status).toBe(0);
    const [test = '', other = ''] = mails(s);
    expect(test).toContain('Subject: [ownpace-live] Test mail: sent by hand');
    expect(other).toContain('Subject: [ownpace-live] A unit failed: something-else.service');
  });

  it('refuses a unit name that is not one', () => {
    const s = stage({ realTell: true });
    const r = tell(s, ['--unit', 'a b; rm -rf ~']);
    expect(r.status, r.out).toBe(2);
    expect(readFileSync(s.curl.args, 'utf8')).toBe('');
  });
});

// ===========================================================================
// End to end
// ===========================================================================

describe('end to end: box-checks.sh with the real tell-owner.sh', () => {
  it('a low disk and a summary reach curl, and their bodies hold no address and no secret', () => {
    const s = stage({ realTell: true });
    dutiesPassed(s);
    free(s, { docker: 14, persist: 100 });
    rmSync(join(s.persist, 'box-checks', 'summary'));
    const r = checks(s);
    expect(r.status, r.out).toBe(0);
    const sent = mails(s);
    expect(sent.map((m) => /^Subject: (.*)$/m.exec(m)?.[1])).toEqual([
      '[ownpace-live] Disk below the floor: /var/lib/docker has 14 GB free, under 15',
      `[ownpace-live] Daily summary: ${day(NOW)}`,
    ]);
    for (const m of sent) expectNothingIdentifying(m.split('\n\n').slice(1).join('\n\n'), 'a body');
    expect(readFileSync(s.curl.args, 'utf8').trim().split('\n')).toEqual(['--config /dev/fd/3', '--config /dev/fd/3']);
    expectNothingIdentifying(r.out, 'what it printed');
  });

  it('a copy deleted reaches curl as "Update proven", with the runbook\'s row, and its body holds no address and no secret', () => {
    const s = stage({ realTell: true });
    dutiesPassed(s);
    const r = checks(s, [], { STUB_COPY_LINE: DELETED, STUB_COPY_SAID: SAID });
    expect(r.status, r.out).toBe(0);
    const sent = mails(s);
    expect(sent.map((m) => /^Subject: (.*)$/m.exec(m)?.[1])).toEqual([`[ownpace-live] Update proven: ${NEXT}`]);
    const body = sent[0]!.split('\n\n').slice(1).join('\n\n');
    expect(body).toContain('docs/incident-runbook.md, the row "Update proven"');
    expect(body).not.toContain(DUMP);
    expectNothingIdentifying(body, 'the body');
    expectNothingIdentifying(r.out, 'what it printed');
  });
});
