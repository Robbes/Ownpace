#!/usr/bin/env bash
# deploy-check.sh — a deploy of ownpace-live that checks itself: before it,
# after it, and in the afternoon after it, one short line per check
# (workplan 0187).
#
# WHY. The owner, 2026-12-21: "The deployment now costs a lot of steps, that I
# copy paste. Can you perhaps merge most of the steps into one or a few
# scripts, or remove steps that are no longer needed?" Live's deploy of
# alpha.37 ran from a sheet of about 37 blocks of bash, each with the output it
# should print written out by hand beside it. The owner pasted every block from
# a phone-sized terminal and sent the output back, to be read against the
# sheet's prose; one paste of some 20 KB was cut off by the terminal on its
# way in. Yet every value those blocks expected was one the machine can work
# out itself: the tag and its message, the deploy log, the copy before an
# update and its note, the tag's own files, the keys .env sets, the
# containers that run. So this works them out, and says per check whether it
# is as it should be.
#
# THE PHASES, each run from live's checkout (~/ownpace-live), as yourself:
#
#   before <tag>     Right before the deploy, in the shell you deploy from
#                    (inside tmux), with the runner stopped and the hold on.
#                    Exit 0 means: deploy now. It reads where live stands
#                    (the checkout, deploys.log, the daily duties and their
#                    timers, the copy before an update and what the take would
#                    do with it), the tag (on origin, annotated, its version,
#                    its message naming the Release run), this shell (its Node
#                    and pnpm against the tag's, its umask, nothing set that
#                    the bring-up would follow), .env (the keys the deploy
#                    needs set, no rotation under way, its mode, both readers
#                    agreeing), the hold and the drain, the database (on the
#                    running release's migrations and pg-boss schema), the
#                    images the running release and the copy's release run,
#                    the site, the worker's size against the machine, the app
#                    through the front, the stored credentials and the keys
#                    the api and the worker hold, and, last, the deploy's own
#                    dry run (deploy-live.sh --dry-run <tag>). Run it early as
#                    well: the runner, hold and dry-run lines stop until the
#                    runner is off and the hold is on and drained, and the
#                    rest still say what they found.
#   after <tag>      Right after deploy-live.sh <tag> said it took, and at
#                    least ten minutes after it (the box checks count the
#                    site's visits every ten). The deploy (deploys.log's last
#                    line, the checkout), the copy and the day it goes at the
#                    latest, the api and the worker (the tag's commit, the jobs
#                    on pg-boss, healthy, the worker at its size), the
#                    settings the tag's privacy policy rests on
#                    (settings-check.sh), the database, the pooler and the
#                    sign-in service on the images the tag names, the site
#                    (its image, healthy, made in this hold, no process as
#                    root) and every file it
#                    serves (byte for byte what site/dist holds, every page
#                    stamped with the tag's version and commit, the strict
#                    policy www-nginx.conf states), the app through the front,
#                    the migrations (each chain ending at the tag's last file,
#                    every file the tag adds applied under a hold), pg-boss's
#                    schema, the tables the tag's migrations force row
#                    security on, the queues, the tick's beat, no schema
#                    refusal in the logs, one organisation at the sign-in
#                    service, the stored credentials and the keys, and the
#                    visits counted since the deploy. Then it cites the
#                    Release in deploys.log (below).
#   afternoon <tag>  After the first daily duties since the deploy (13:17 UTC
#                    by their timer). The deploy still the one that took, the
#                    hold lifted since, the duties passed since, their timers
#                    and the runner on again, the runner's own list this tag's
#                    and in use (install-job-hook.sh --check), the copy kept
#                    and why or deleted and by whom, the visits' files and
#                    today's day total, the queues.
#   hold             The hold and the drain, any time: on and drained, or on
#                    and not yet, or none open and when it was last lifted.
#                    Starting and lifting it stay yours, in the app.
#
# A COPY THE DEPLOY KEEPS (2026-12-25). While the update before this one is
# not proven, the take keeps the copy that is here and takes no other
# (copy-before-update.sh): it is the copy of what ran before. `before` says
# which one that is and how old it is, and, when the deploy is one-way, that
# this copy is its way back: a rollback from it loses what was done since that
# copy was taken, not since this deploy. Neither line stops the deploy. For a
# copy of right before this deploy instead, prove the update before it first
# (lift the hold and let a pass succeed), and delete that copy
# (copy-before-update.sh delete), which live's box checks also do an hour
# after the lift.
#
# A KEPT COPY'S LAST DAY. From 5 days less an hour after the copy was taken
# until 6 days less an hour, no update is deployed: the take refuses, and the
# daily run in that day fails on `copies` to say so (copy-before-update.sh).
# Nothing is broken then. `before` says it is that day, and names the one thing
# to do and from when: run the duties once when the copy is past its limit,
# which deletes it and passes. Another duty that failed is still a failure.
#
# WHAT STAYS YOURS (docs/managed-bring-up.md, "A deploy, step by step"): the
# CI runner off before and on after (sudo, so never in here); the hold on and
# off, in the app; the visits counted by hand right before the deploy
# (site-visits.sh, which writes); the deploy itself; what a browser shows; and
# the reads from outside the mesh.
#
# WHAT IT PRINTS. One line per check, at most 90 characters, made for a
# phone's terminal:
#
#   ok   <check>: <what it found>
#   STOP <check>: <why>
#
# and, last, `ALL OK (<n> checks)` or `STOP: <k> of <n> checks failed`. With
# -v, under each STOP, what that check read, indented and folded. It never
# prints a value from .env (a check names the key), a key or a key's id (ids
# are compared, never shown), an address or the site's port, a count of
# visitors or of stored credentials (live's numbers are private, workplan 0184
# decision 5), a package list, a journal line's machine, or the home
# directory. What a script it runs says goes through own-addresses.sh's filter
# before -v shows it.
#
# WHAT IT WRITES. One line, once: `after`, once the deploy of <tag> took,
# appends to deploys.log the line that cites what proved the tag, as
# docs/release.md §5 asks:
#
#   # <UTC time> <tag> <commit>: Release run <url>; Proved by: <what>[; <waiver>]
#
# from the tag's own message. A `#` line is no deploy's line: every reader of
# deploys.log skips it. A second run finds the line and adds none. Nothing
# else is written. Every statement it sends the database is a SELECT, over the
# postgres container's own socket, as the image's owner, the way
# deploy-live.sh's db_read asks. `before` runs the take's dry run and the
# deploy's dry run, which write nothing either, and fetches origin's tags, as
# the dry run does: that adds tags and moves nothing. `after` asks
# setup-zitadel.sh --count-organisations, read-only, as the daily duties do;
# it reads the provisioning token through a throwaway container.
#
# A CHECK THAT STOPS ITSELF IS A STOP. Each check runs on its own, in a
# subshell, and says ok or STOP; one that ends without saying either (a
# command it did not expect to fail) is a STOP that says so, never an ok
# (hard rule 9). A database, a Docker or a journal that cannot be read is a
# STOP for every check that needed it.
#
# THE DEPLOY THAT BRINGS THIS SCRIPT. `before` runs the running release's copy,
# as deploy-live.sh runs the running release's script; a release before this
# one has none. Run the tag's copy from git's objects instead, from live's
# checkout:
#
#   git fetch -q --tags origin && git show <tag>:deploy/compose/deploy-check.sh | bash -s -- before <tag>
#
# Read from a pipe it takes deploy/compose under the directory it is run from
# as its own, and sources the helpers there, the running release's.
#
# Usage:  ./deploy/compose/deploy-check.sh [-v] before <tag>
#         ./deploy/compose/deploy-check.sh [-v] after <tag>
#         ./deploy/compose/deploy-check.sh [-v] afternoon <tag>
#         ./deploy/compose/deploy-check.sh [-v] hold
# Exit:   0 every check ok; 1 a check said STOP; 2 usage, or not run from a
#         checkout it can read.
#
# Env overrides:
#   MANAGED_ENV_PERSIST_DIR     where deploys.log is (deploy-live.sh's)
#   DEPLOY_LIVE_QUIET_MINUTES   how old the hold must be (deploy-live.sh's,
#                               default 5)
set -euo pipefail
export LC_ALL=C

# Its own directory, or, read from a pipe (the deploy that brings it, above),
# deploy/compose under the directory it is run from.
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  FROM_A_PIPE=''
else
  SCRIPT_DIR="$(pwd)/deploy/compose"
  FROM_A_PIPE=1
fi
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." 2>/dev/null && pwd)" || REPO_ROOT=''
ENV_FILE="${SCRIPT_DIR}/.env"

MAX_LINE=90
QUIET_MINUTES="${DEPLOY_LIVE_QUIET_MINUTES:-5}"
# A `running` row older than this is a pass that died, not one in flight (the
# tick's STALE_RUN_AFTER_MS, as deploy-live.sh counts it).
STALE_RUN_AFTER_SECONDS=7200
# The daily duties are late after this long (box-checks.sh's dead man's switch).
DUTIES_LATE_SECONDS=$((26 * 3600))
# The tick's beat is late after this long (TICK_LATE_AFTER_MS, tick-beat.ts).
BEAT_LATE_SECONDS=300
# The chains a release adds migrations to (deploy-live.sh's).
MIGRATION_CHAINS=(ledger managed)
# The services whose images the tag names in managed.yml, and checks here.
IMAGE_SERVICES=(postgres pgbouncer zitadel)

usage() {
  {
    echo "usage: ./deploy/compose/deploy-check.sh [-v] before <tag>"
    echo "       ./deploy/compose/deploy-check.sh [-v] after <tag>"
    echo "       ./deploy/compose/deploy-check.sh [-v] afternoon <tag>"
    echo "       ./deploy/compose/deploy-check.sh [-v] hold"
    echo "(from live's checkout; --help says what each checks)"
  } >&2
  exit 2
}

# ------------------------------------------------------------- the helpers --

# From the checkout; read from a pipe, the running release's, which carry
# every function this uses.
for helper in env-read.sh stack-kind.sh release-tag.sh www-live.sh own-addresses.sh job-runner.sh copy-before-update.sh; do
  if [ ! -f "${SCRIPT_DIR}/${helper}" ]; then
    echo "deploy-check: no deploy/compose/${helper} here: run it from live's checkout" >&2
    exit 2
  fi
done
unset helper
# env_value, iso_to_epoch and compose_project, the one reader of a compose .env.
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# Live's marker, named once.
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"
# What a release tag is, deploy-live.sh's rule (release_tag_*).
# shellcheck source=deploy/compose/release-tag.sh
. "${SCRIPT_DIR}/release-tag.sh"
# The site's switch, read as deploy-live.sh reads it.
# shellcheck source=deploy/compose/www-live.sh
. "${SCRIPT_DIR}/www-live.sh"
# own_address_redact, for what -v shows of another script's words.
# shellcheck source=deploy/compose/own-addresses.sh
. "${SCRIPT_DIR}/own-addresses.sh"
# Which runner the jobs run on (job_runner_mode).
# shellcheck source=deploy/compose/job-runner.sh
. "${SCRIPT_DIR}/job-runner.sh"
# The copy's directory and its rule (sourced, it defines only those).
# shellcheck source=deploy/compose/copy-before-update.sh
. "${SCRIPT_DIR}/copy-before-update.sh"

COMPOSE_PROJECT=''
COMPOSE=()
STACK_WHY=''
# stack_ready — live's .env, and the project this checkout drives, from the one
# reader, before anything asks Compose (it follows a name exported in the
# shell over the checkout's .env, and the reader refuses one that disagrees).
# False, with why in STACK_WHY and the reader's own words in ERR_FILE.
stack_ready() {
  if [ ! -f "$ENV_FILE" ] || ! stack_is_live "$ENV_FILE"; then
    STACK_WHY="no .env with live's marker here: run this from live's checkout"
    return 1
  fi
  exec 3>&2 2>"$ERR_FILE"
  COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" || COMPOSE_PROJECT=''
  exec 2>&3 3>&-
  if [ -z "$COMPOSE_PROJECT" ]; then
    STACK_WHY="the project this checkout drives could not be read; -v says why"
    return 1
  fi
  COMPOSE=(docker compose -f "${SCRIPT_DIR}/managed.yml" --env-file "${ENV_FILE}")
}

# --------------------------------------------------------------- the lines --

CHECKS=0
FAILS=0
VERBOSE=''
ERR_FILE=''

# emit <line> — one line, never longer than MAX_LINE, and never the home
# directory, which names the account: a refusal another script words can
# name a path under it.
emit() {
  local l="$1"
  [ "${#HOME}" -le 1 ] || l="${l//"$HOME"/\~}"
  [ "${#l}" -le "$MAX_LINE" ] || l="${l:0:$((MAX_LINE - 3))}..."
  printf '%s\n' "$l"
}

# Inside a check (a subshell): pass <what it found>, or fail <why>, each the
# last thing the check does. DETAIL is what -v shows under a STOP.
DETAIL=''
pass() {
  printf 'ok\t%s\n' "${1:-}"
  exit 0
}
fail() {
  printf 'stop\t%s\n' "${1:-}"
  [ -z "$DETAIL" ] || printf '%s\n' "$DETAIL" | sed 's/^/detail\t/'
  exit 0
}

# scrub — what -v shows, without this machine's addresses (own-addresses.sh),
# a key's id (16 hex characters, packages/core/src/secrets.ts), a port after
# localhost, or the home directory, which names the account (~ instead).
scrub() {
  own_address_redact "$ENV_FILE" |
    sed -E 's/\b[0-9a-f]{16}\b/<id>/g; s/(localhost|127\.0\.0\.1):[0-9]+/\1:<port>/g' |
    awk -v h="${HOME:-}" 'length(h) > 1 { while ((i = index($0, h)) > 0) $0 = substr($0, 1, i - 1) "~" substr($0, i + length(h)) } { print }'
}

# check <name> <function> — runs the check in a subshell, and prints its line.
check() {
  local name="$1" fn="$2" out rc=0 first verdict msg
  CHECKS=$((CHECKS + 1))
  : >"$ERR_FILE"
  out="$("$fn" 2>"$ERR_FILE")" || rc=$?
  # Its verdict is its line that starts ok or stop; anything else it printed
  # is shown with -v.
  first="$(grep -m 1 -E "^(ok|stop)"$'\t' <<<"$out")" || first=''
  verdict="${first%%$'\t'*}"
  msg="${first#*$'\t'}"
  case "$verdict" in
    ok)
      emit "ok   ${name}${msg:+: ${msg}}"
      return 0
      ;;
    stop) emit "STOP ${name}: ${msg}" ;;
    *) emit "STOP ${name}: the check itself stopped (exit ${rc}); -v says where" ;;
  esac
  FAILS=$((FAILS + 1))
  [ -n "$VERBOSE" ] || return 0
  {
    sed -n 's/^detail\t//p' <<<"$out"
    grep -vE "^(ok|stop|detail)"$'\t' <<<"$out" || true
    cat "$ERR_FILE"
  } | sed '/^$/d' | scrub | fold -s -w 84 | sed 's/^/     /'
}

finish() {
  if [ "$FAILS" -eq 0 ]; then
    emit "ALL OK (${CHECKS} checks)"
    exit 0
  fi
  emit "STOP: ${FAILS} of ${CHECKS} checks failed"
  exit 1
}

# ------------------------------------------------------------- small reads --

ISO_RE='^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$'
TAG_RE='^[A-Za-z0-9][A-Za-z0-9._-]*$'
SHA_RE='^[0-9a-f]{40}$'
FILE_RE='^[0-9]{4}_[a-z0-9_]+\.sql$'
TABLE_RE='^[a-z_][a-z0-9_]*$'

now_epoch() { date -u +%s; }
# hm <ISO time> — `HH:MM UTC`, or the date and that when it is not today.
hm() {
  local e
  e="$(iso_to_epoch "$1")" || { printf '%s' "$1"; return 0; }
  if [ "$(date -u -d "@${e}" +%F)" = "$(date -u +%F)" ]; then
    date -u -d "@${e}" '+%H:%M UTC'
  else
    date -u -d "@${e}" '+%F %H:%M UTC'
  fi
}

# at <commit> <path> — that file at that commit, from git's objects.
at() { git -C "$REPO_ROOT" show "${1}:${2}" 2>/dev/null; }

# last_migration <commit> <chain> — the last file of that chain at that commit.
last_migration() {
  git -C "$REPO_ROOT" ls-tree --name-only "${1}" "packages/${2}/migrations/" 2>/dev/null |
    awk -F/ '$NF ~ /^[0-9][0-9][0-9][0-9]_.*\.sql$/ { l = $NF } END { print l }'
}

# pgboss_at <commit> — the pg-boss schema version that commit's runner asks.
pgboss_at() {
  at "$1" packages/scheduler/src/pg-boss/job-runner.ts |
    sed -n 's/^const PG_BOSS_SCHEMA_VERSION = \([0-9][0-9]*\);.*$/\1/p' | awk 'NR == 1'
}

# service_images <commit> <file> — `<service><TAB><image>` for each service of
# deploy/compose/<file> at that commit that names an image.
service_images() {
  at "$1" "deploy/compose/$2" | awk '
    /^services:/ { s = 1; next }
    /^[^[:space:]#]/ { s = 0 }
    s && /^  [A-Za-z0-9_.-]+:[[:space:]]*$/ { svc = $1; sub(/:$/, "", svc); next }
    s && svc != "" && /^    image:[[:space:]]/ {
      v = $0; sub(/^    image:[[:space:]]*/, "", v); sub(/[[:space:]]+#.*$/, "", v); sub(/[[:space:]]+$/, "", v)
      print svc "\t" v
    }'
}
# image_of <commit> <file> <service>
image_of() { service_images "$1" "$2" | awk -F '\t' -v s="$3" '$1 == s { print $2 }'; }

# json_field <field> — a string field of the JSON on stdin, or nothing.
json_field() {
  node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      try {
        const v = JSON.parse(s)[process.argv[1]];
        if (typeof v === "string") process.stdout.write(v);
      } catch {}
    });' "$1"
}

# env_app <key> — a value of .env as Compose hands it to the containers: one
# pair of double quotes off (deploy-live.sh's env_as_the_app_reads).
env_app() {
  local v
  v="$(env_value "$ENV_FILE" "$1")"
  if [ "${#v}" -ge 2 ] && [ "${v:0:1}" = '"' ] && [ "${v: -1}" = '"' ]; then v="${v:1:${#v}-2}"; fi
  printf '%s' "$v"
}

# bytes_of <compose memory value> — in bytes, or fails (bootstrap-managed.sh's
# worker_memory_bytes).
bytes_of() {
  local v="${1:-}" n u
  [[ "$v" =~ ^([0-9]+)([bBkKmMgG]?)[bB]?$ ]] || return 1
  n="${BASH_REMATCH[1]}"
  u="${BASH_REMATCH[2],,}"
  case "$u" in
    '' | b) printf '%s' "$n" ;;
    k) printf '%s' "$((n * 1024))" ;;
    m) printf '%s' "$((n * 1024 * 1024))" ;;
    g) printf '%s' "$((n * 1024 * 1024 * 1024))" ;;
  esac
}

# worker_size — sets WORKER_CPUS_SAID and WORKER_MEMORY_SAID: what the bring-up
# hands the worker, .env's where it sets them and else the rule
# (bootstrap-managed.sh, worker_sized): 0.5 x (MAX_PASSES_IN_FLIGHT + 2) CPUs
# and (MAX_PASSES_IN_FLIGHT + 2) x 512 MB + 256 MB. Fails on a value that is
# not one.
WORKER_CPUS_SAID=''
WORKER_MEMORY_SAID=''
worker_size() {
  local cap
  cap="$(env_app MAX_PASSES_IN_FLIGHT)"
  cap="${cap:-3}"
  [[ "$cap" =~ ^[1-9][0-9]*$ ]] || return 1
  WORKER_CPUS_SAID="$(env_app WORKER_CPUS)"
  WORKER_MEMORY_SAID="$(env_app WORKER_MEMORY)"
  [ -n "$WORKER_CPUS_SAID" ] || WORKER_CPUS_SAID="$(awk -v c="$cap" 'BEGIN { printf "%g", 0.5 * (c + 2) }')"
  [ -n "$WORKER_MEMORY_SAID" ] || WORKER_MEMORY_SAID="$(((cap + 2) * 512 + 256))m"
  [[ "$WORKER_CPUS_SAID" =~ ^[0-9]+(\.[0-9]+)?$ ]] && bytes_of "$WORKER_MEMORY_SAID" >/dev/null
}

# ----------------------------------------------------------------- docker --

# Docker fills a template from its own type first, where a container without a
# health check has an empty Health. One field that type does not know sends the
# whole template to the raw JSON, where the missing Health is an error. So
# NanoCPUs, the type's name, never the JSON's NanoCpus: with that one, `after`
# could not read the sign-in service, which has no health check, on the first
# deploy it checked (2026-12-24).
INSPECT_FMT='{{.Config.Image}}|{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}|{{.State.StartedAt}}|{{.HostConfig.NanoCPUs}}|{{.HostConfig.Memory}}|{{.Config.User}}'

# service_id <service> — the id of its running container in this project.
service_id() { "${COMPOSE[@]}" ps -q "$1" 2>/dev/null | awk 'NR == 1'; }
# site_id — the id of live's copy of the site, the project <project>-www.
site_id() {
  docker ps -a --filter "label=com.docker.compose.project=${COMPOSE_PROJECT}-www" --filter "label=com.docker.compose.service=www" --format '{{.ID}}'
}
# inspect <id> — sets C_IMAGE C_STATUS C_HEALTH C_STARTED C_CPUS C_MEMORY C_USER.
inspect() {
  local line
  line="$(docker container inspect --format "$INSPECT_FMT" "$1")" || return 1
  IFS='|' read -r C_IMAGE C_STATUS C_HEALTH C_STARTED C_CPUS C_MEMORY C_USER <<<"$line"
}
# env_of <id> <key> — one variable the container started with; never another.
env_of() {
  local id="$1" key="$2" env line
  env="$(docker container inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$id")" || return 1
  while IFS= read -r line; do
    if [[ "$line" == "${key}="* ]]; then
      printf '%s' "${line#*=}"
      return 0
    fi
  done <<<"$env"
}
# started_epoch <docker time> — 2026-12-22T07:25:13.123456789Z, in seconds.
started_epoch() {
  local t="${1%%.*}"
  t="${t%Z}Z"
  iso_to_epoch "$t"
}

# --------------------------------------------------------------- database --

declare -A DB=()
DB_READ=''
DB_WHY=''

# db_read <phase> <sql> — one statement, `<key>|<value>` per row, into DB.
# The statement's first line names the phase, `-- deploy-check: <phase>`.
db_read() {
  local out line rc=0
  DB=()
  DB_READ=''
  DB_WHY=''
  # Its answer alone is read: what Compose or psql says beside it (a warning)
  # goes to ERR_FILE, and is the why when the read fails.
  : >"$ERR_FILE"
  out="$("${COMPOSE[@]}" exec -T postgres sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<<"-- deploy-check: ${1}
${2}" 2>"$ERR_FILE")" || rc=$?
  if [ "$rc" -ne 0 ]; then
    DB_WHY="psql (exit ${rc}): $(cat "$ERR_FILE")"
    return 0
  fi
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    if ! [[ "$line" =~ ^[a-z_]+(:[a-z]+:[0-9]{4}_[a-z0-9_]+\.sql)?\|.+$ ]]; then
      DB_WHY="an answer this does not read: ${line:0:60}"
      return 0
    fi
    DB["${line%%|*}"]="${line#*|}"
  done <<<"$out"
  DB_READ=1
}
# db_ok — false (and the why in DETAIL) when the database was not read, or as
# a role row security binds.
db_ok() {
  if [ -z "$DB_READ" ]; then
    DETAIL="$DB_WHY"
    return 1
  fi
  [ "${DB[superuser]:-}" = yes ]
}
db_fail() {
  if [ -z "$DB_READ" ]; then fail "the database could not be read; -v says why"; fi
  fail "psql's role is not a superuser: row security would hide what it counts"
}

# The hold, the drain and pg-boss's queue, deploy-live.sh's db_read in rows. The
# queue is asked in its words, a job that waits for its time left out, and they
# are written out here: read from a pipe, this has an older release's helpers.
SQL_HOLD="
SELECT 'superuser' AS k, (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END FROM pg_roles WHERE rolname = current_user) AS v
UNION ALL SELECT 'holds', (SELECT count(*)::text FROM platform_pause WHERE ended_at IS NULL)
UNION ALL SELECT 'hold_age', (SELECT coalesce(floor(extract(epoch FROM now() - max(started_at)))::bigint, -1)::text FROM platform_pause WHERE ended_at IS NULL)
UNION ALL SELECT 'in_flight', (SELECT count(*)::text FROM run WHERE status = 'running' AND started_at > now() - interval '${STALE_RUN_AFTER_SECONDS} seconds')
UNION ALL SELECT 'waiting', (SELECT CASE WHEN to_regclass('pgboss.job') IS NULL OR to_regclass('pgboss.schedule') IS NULL THEN '-'
    ELSE (xpath('/row/n/text()', query_to_xml('SELECT count(*) AS n FROM pgboss.job WHERE state IN (''created'', ''retry'', ''active'') AND NOT (state = ''created'' AND start_after > now()) AND name NOT IN (SELECT name FROM pgboss.schedule) AND left(name, 10) <> ''__pgboss__''', false, true, '')))[1]::text END)"
SQL_CHAINS="
UNION ALL SELECT 'ledger', (SELECT coalesce(max(version), '-') FROM schema_migrations)
UNION ALL SELECT 'managed', (SELECT CASE WHEN to_regclass('public.managed_schema_migrations') IS NULL THEN '-'
    ELSE coalesce((xpath('/row/v/text()', query_to_xml('SELECT max(version) AS v FROM managed_schema_migrations', false, true, '')))[1]::text, '-') END)
UNION ALL SELECT 'pgboss', (SELECT CASE WHEN to_regclass('pgboss.version') IS NULL THEN '-'
    ELSE coalesce((xpath('/row/v/text()', query_to_xml('SELECT version AS v FROM pgboss.version', false, true, '')))[1]::text, '-') END)"
SQL_VISIT_DAY="
UNION ALL SELECT 'visit_day', (SELECT CASE WHEN to_regclass('public.site_visit_day') IS NULL THEN '-'
    ELSE coalesce((xpath('/row/d/text()', query_to_xml('SELECT max(day)::text AS d FROM public.site_visit_day', false, true, '')))[1]::text, '-') END)"

# ------------------------------------------------------- deploys.log, read --

DEPLOY_LOG=''
LAST_LINE=''
TOOK_LINE=''
PREV_TOOK_LINE=''
# load_log — the last deploy line, the last that took, and the took before it.
load_log() {
  local out
  LAST_LINE='' TOOK_LINE='' PREV_TOOK_LINE=''
  [ -f "$DEPLOY_LOG" ] || return 0
  out="$(awk -F '\t' '
    $4 == "took" { prev = took; took = $0 }
    $4 == "took" || $4 == "did-not-take" { last = $0 }
    END { print last; print took; print prev }' "$DEPLOY_LOG")" || return 0
  { IFS= read -r LAST_LINE; IFS= read -r TOOK_LINE; IFS= read -r PREV_TOOK_LINE; } <<<"$out" || true
}
# fields <line> — sets L_TIME L_TAG L_COMMIT L_OUTCOME L_VERDICT; false when
# the line is not deploy-live.sh's.
fields() {
  L_TIME='' L_TAG='' L_COMMIT='' L_OUTCOME='' L_VERDICT=''
  [ -n "$1" ] || return 1
  IFS=$'\t' read -r L_TIME L_TAG L_COMMIT L_OUTCOME L_VERDICT <<<"$1"
  [[ "$L_TIME" =~ $ISO_RE && "$L_TAG" =~ $TAG_RE && "$L_COMMIT" =~ $SHA_RE ]]
}

# ------------------------------------------------------------- the copy --

COPY_STATE=''
COPY_WHY=''
COPY_TAKEN=''
COPY_EPOCH=''
COPY_BEFORE=''
COPY_FROM_TAG=''
COPY_FROM_COMMIT=''
COPY_DAY=''
COPY_GONE_BY=''
COPY_HAND=0
# load_copy — the copy before an update, read: none, files by hand (hand),
# a copy whose note agrees with its directory and deploys.log (copy), or one
# that does not (mismatch, COPY_WHY says how) or cannot be read (unread).
load_copy() {
  local dir note files listed may_go extra missing epoch mtime said from line prior next duties hm_d gone
  COPY_STATE='' COPY_WHY='' COPY_TAKEN='' COPY_EPOCH='' COPY_BEFORE='' COPY_FROM_TAG='' COPY_FROM_COMMIT=''
  COPY_DAY='' COPY_GONE_BY='' COPY_HAND=0
  dir="$(copy_before_update_dir)"
  if [ -L "$dir" ]; then
    COPY_STATE=unread COPY_WHY="its directory is a symbolic link"
    return 0
  fi
  if [ ! -d "$dir" ] || [ -z "$(find "$dir" -mindepth 1 -maxdepth 1 -print 2>/dev/null)" ]; then
    COPY_STATE=none
    return 0
  fi
  files="$(find "$dir" -mindepth 1 -maxdepth 1 -printf '%f\n' | sort)" || {
    COPY_STATE=unread COPY_WHY="its directory could not be listed"
    return 0
  }
  note="${dir}/${COPY_NOTE}"
  if [ ! -f "$note" ]; then
    COPY_STATE=hand COPY_HAND="$(grep -c . <<<"$files")"
    return 0
  fi
  # The note's header, above its first blank line (copy-before-update.sh's note_value).
  COPY_TAKEN="$(sed -n '/^$/q;s/^taken=//p' "$note")"
  epoch="$(sed -n '/^$/q;s/^taken_epoch=//p' "$note")"
  COPY_BEFORE="$(sed -n '/^$/q;s/^before=//p' "$note")"
  from="$(sed -n '/^$/q;s/^from=//p' "$note")"
  if ! [[ "$COPY_TAKEN" =~ $ISO_RE && "$epoch" =~ ^[0-9]+$ && "$COPY_BEFORE" =~ $TAG_RE ]] ||
    ! said="$(iso_to_epoch "$COPY_TAKEN")"; then
    COPY_STATE=unread COPY_WHY="its note's taken=, taken_epoch= or before= is not readable"
    return 0
  fi
  if [ $((said - epoch)) -gt 2 ] || [ $((epoch - said)) -gt 2 ]; then
    COPY_STATE=mismatch COPY_WHY="its note's taken= and taken_epoch= are not one time"
    return 0
  fi
  if [[ "$from" =~ ^([A-Za-z0-9][A-Za-z0-9._-]*)\ \(([0-9a-f]{40})\)$ ]]; then
    COPY_FROM_TAG="${BASH_REMATCH[1]}" COPY_FROM_COMMIT="${BASH_REMATCH[2]}"
  elif [[ "$from" =~ $SHA_RE ]]; then
    COPY_FROM_COMMIT="$from"
  fi
  # Its age as copy-before-update.sh reckons it: the note's time or the
  # note's own mtime, whichever is older.
  mtime="$(stat -c '%Y' -- "$note")" || mtime="$epoch"
  COPY_EPOCH="$epoch"
  [ "$mtime" -ge "$epoch" ] || COPY_EPOCH="$mtime"
  COPY_DAY="$((($(now_epoch) - COPY_EPOCH) / 86400 + 1))"
  # Gone by: the first daily duties after it is older than 6 days less an
  # hour (COPY_EXPIRE_AFTER), at the time their timer names.
  gone=$((COPY_EPOCH + COPY_EXPIRE_AFTER))
  duties="$(sed -n 's/^OnCalendar=\*-\*-\* \([0-9][0-9]:[0-9][0-9]\):[0-9][0-9] UTC$/\1/p' "${SCRIPT_DIR}/systemd/ownpace-box-duties.timer" 2>/dev/null | awk 'NR == 1')" || duties=''
  if [[ "$duties" =~ ^[0-9]{2}:[0-9]{2}$ ]]; then
    hm_d="$(date -u -d "@${gone}" +%H:%M)"
    if [[ ! "$hm_d" < "$duties" ]]; then gone=$((gone + 86400)); fi
    COPY_GONE_BY="$(date -u -d "@${gone}" +%F) ${duties} UTC"
  fi
  # Every entry its note names (its Files list, an ADDED line, the note), and
  # nothing else (copy-before-update.sh's note_files). Two names may be gone
  # with nothing wrong: the note's own .partial, which a take before alpha.45
  # listed because it was writing the note there, and a dump made by hand
  # before the copy, which the daily duties delete by its own time, sooner than
  # the copy (expire_due).
  listed="$(sed -n -E -e 's/^    ([A-Za-z0-9._-]+)   [0-9]+ bytes.*$/\1/p' \
    -e 's/^database, (triggerdb-[A-Za-z0-9._-]+)[.]$/\1/p' "$note")"
  listed="$(printf '%s\n%s\n' "$listed" "$COPY_NOTE" | sed '/^$/d' | sort -u)"
  may_go="$(sed -n -E 's/^    ([A-Za-z0-9._-]+)   [0-9]+ bytes, found here, made by hand before this copy$/\1/p' "$note")"
  may_go="$(printf '%s\n%s\n' "$may_go" "${COPY_NOTE}.partial" | sed '/^$/d' | sort -u)"
  extra="$(comm -23 <(printf '%s\n' "$files") <(printf '%s\n' "$listed") | grep -c .)" || true
  missing="$(comm -13 <(printf '%s\n' "$files") <(printf '%s\n' "$listed") | comm -23 - <(printf '%s\n' "$may_go") | grep -c .)" || true
  if [ "$extra" -gt 0 ] || [ "$missing" -gt 0 ]; then
    COPY_STATE=mismatch COPY_WHY="its files are not its note's (${extra} extra, ${missing} missing)"
    return 0
  fi
  # deploys.log: the release that ran when it was taken is the note's from=,
  # and the next deploy logged after it is the one it was taken before, or none
  # for a copy a key rotation took (before= is from='s own tag).
  if [ -f "$DEPLOY_LOG" ]; then
    line="$(awk -F '\t' -v t="$COPY_TAKEN" '
      ($4 == "took" || $4 == "did-not-take") && $1 < t { prior = $3 "\t" $2 }
      ($4 == "took" || $4 == "did-not-take") && $1 >= t && next_tag == "" { next_tag = $2 }
      END { print prior; print next_tag }' "$DEPLOY_LOG")"
    # Line by line: $(…) dropped the empty last line when no deploy is logged
    # after the copy, so cutting at the newline would read prior as next.
    { IFS= read -r prior || true; IFS= read -r next || true; } <<<"$line"
    if [ -n "$prior" ] && [ "${prior%%$'\t'*}" != "$COPY_FROM_COMMIT" ]; then
      COPY_STATE=mismatch COPY_WHY="its note says from ${COPY_FROM_TAG:-${from:0:12}}; deploys.log says ${prior#*$'\t'} ran"
      return 0
    fi
    # None logged after it yet: the copy this deploy's own take made, by a run
    # that stopped before its line (a refused checkout, an interrupt).
    if [ "$next" != "$COPY_BEFORE" ] && [ "$COPY_BEFORE" != "$COPY_FROM_TAG" ] &&
      ! { [ -z "$next" ] && [ "$COPY_BEFORE" = "${TAG:-}" ]; }; then
      COPY_STATE=mismatch COPY_WHY="taken before ${COPY_BEFORE}; the next deploy logged is ${next:-none}"
      return 0
    fi
  fi
  COPY_STATE=copy
}

# copy_line — the copy, in a line: what it is before, its day, when it goes.
copy_line() {
  printf 'before %s, day %s of 7%s' "$COPY_BEFORE" "$COPY_DAY" "${COPY_GONE_BY:+, gone by ${COPY_GONE_BY%% *}}"
}
# copy_past_limit — the minute from which the copy is past its limit
# (COPY_EXPIRE_AFTER, copy-before-update.sh): a run of the daily duties deletes
# it then, and so does the next take. Rounded up, so never early.
copy_past_limit() {
  date -u -d "@$((COPY_EPOCH + COPY_EXPIRE_AFTER + 60))" '+%F %H:%M UTC'
}
# copy_age — how old the copy is: in minutes in its first hour, in hours in
# its first two days, in days after.
copy_age() {
  local s=$(($(now_epoch) - COPY_EPOCH))
  if [ "$s" -lt 3600 ]; then
    printf '%s min' $((s / 60))
  elif [ "$s" -lt 172800 ]; then
    printf '%s h' $((s / 3600))
  else
    printf '%s days' $((s / 86400))
  fi
}

# ------------------------------------------------------- the box checks' --

# journal_since <unit> <ISO time> — the unit's journal lines since then, as
# -o short-iso prints them; fails when it cannot be read.
journal_since() {
  local since
  since="$(date -u -d "@$(iso_to_epoch "$2")" '+%Y-%m-%d %H:%M:%S')" || return 1
  TZ=UTC journalctl --user -u "$1" --since "$since" -o short-iso --no-pager 2>&1
}
# message <journal line> — what was said, without the time, the machine and
# the process.
message() { sed -E 's/^[^ ]+ [^ ]+ [^ ]+: //' <<<"$1"; }

# --------------------------------------------------------------- the tag --

TAG=''
TAG_COMMIT=''
TAG_VERSION=''
TAG_WHY=''
TAG_DETAIL=''
# load_tag <fetch> — the tag, read as deploy-live.sh reads a release
# (release-tag.sh), after fetching origin's tags when <fetch> is set. Sets
# TAG_COMMIT and TAG_VERSION, or TAG_WHY.
load_tag() {
  local out rc=0
  TAG_COMMIT='' TAG_VERSION='' TAG_WHY='' TAG_DETAIL=''
  if [ -n "$1" ]; then
    # What git says when origin cannot be read goes under -v, not above the
    # check lines (ERR_FILE, emptied by the next check).
    if ! release_tag_on_origin "$REPO_ROOT" "$TAG" 2>"$ERR_FILE"; then
      TAG_DETAIL="${RELEASE_TAG_WHY[*]}
$(cat "$ERR_FILE")"
      case "${RELEASE_TAG_WHY[0]}" in
        *'ls-remote'*) TAG_WHY='git ls-remote --tags origin failed' ;;
        *'not on origin'*) TAG_WHY='not on origin, only here' ;;
        *'names a branch or a commit'*) TAG_WHY='not a tag: a branch or a commit' ;;
        *) TAG_WHY='no such tag here or on origin' ;;
      esac
      return 0
    fi
    out="$(git -C "$REPO_ROOT" fetch -q --tags origin 2>&1)" || rc=$?
    if [ "$rc" -ne 0 ]; then
      TAG_WHY="git fetch --tags failed: a tag here that is not origin's?"
      TAG_DETAIL="$out"
      return 0
    fi
    if ! release_tag_is_release "$REPO_ROOT" "$TAG" "$RELEASE_TAG_REMOTE_OBJECT" 2>"$ERR_FILE"; then
      TAG_DETAIL="${RELEASE_TAG_WHY[*]}
$(cat "$ERR_FILE")"
      case "${RELEASE_TAG_WHY[0]}" in
        *'lightweight'*) TAG_WHY='a lightweight tag, not annotated' ;;
        *"is not origin's"*) TAG_WHY="the tag here is not origin's" ;;
        *'does not start with v'*) TAG_WHY='its name does not start with v' ;;
        *'package.json'*) TAG_WHY="package.json at the tag says another version" ;;
        *) TAG_WHY='on origin, but not here after the fetch' ;;
      esac
      return 0
    fi
    TAG_COMMIT="$RELEASE_TAG_COMMIT"
    TAG_VERSION="$RELEASE_TAG_VERSION"
    return 0
  fi
  if ! TAG_COMMIT="$(git -C "$REPO_ROOT" rev-parse -q --verify "refs/tags/${TAG}^{commit}" 2>/dev/null)"; then
    TAG_COMMIT=''
    TAG_WHY="no tag ${TAG} in this checkout"
    return 0
  fi
  TAG_VERSION="$(release_tag_version_at "$REPO_ROOT" "$TAG_COMMIT")" || TAG_VERSION=''
}

# tag_line <prefix> — the tag's message line that starts with it, or nothing.
tag_line() {
  git -C "$REPO_ROOT" cat-file -p "refs/tags/${TAG}" 2>/dev/null | sed -n "s/^${1}//p" | awk 'NR == 1'
}

# =================================================================== checks ==

# ---- where live stands ----------------------------------------------------

check_checkout() {
  local dirty head want name
  dirty="$(git -C "$REPO_ROOT" status --porcelain --untracked-files=normal)" ||
    fail "git could not read the working tree"
  if [ -n "$dirty" ]; then
    DETAIL="$dirty"
    fail "$(grep -c . <<<"$dirty") changed or untracked file(s); -v names them"
  fi
  head="$(git -C "$REPO_ROOT" rev-parse HEAD)" || fail "git could not name HEAD"
  name="$(git -C "$REPO_ROOT" describe --tags --exact-match HEAD 2>/dev/null)" || name="${head:0:12}"
  case "$PHASE" in
    before)
      fields "$TOOK_LINE" || fail "deploys.log names no deploy that took"
      want="$L_COMMIT"
      [ "$head" = "$want" ] || fail "at ${name}, and the last deploy that took is ${L_TAG}"
      pass "clean, at ${L_TAG}, the last deploy that took"
      ;;
    *)
      [ -n "$TAG_COMMIT" ] || fail "$TAG_WHY"
      [ "$head" = "$TAG_COMMIT" ] || fail "at ${name}, not ${TAG}"
      if [ "$(www_live_switch "$ENV_FILE" 2>/dev/null)" = on ]; then
        site_config_readable || fail "others cannot read www-nginx.conf; the site's nginx is uid 101"
      fi
      pass "clean, at ${TAG}"
      ;;
  esac
}

site_config_readable() {
  local mode
  mode="$(stat -L -c %a "${SCRIPT_DIR}/www-nginx.conf" 2>/dev/null)" || return 1
  [ $((8#${mode} & 4)) -ne 0 ]
}

check_last_deploy() {
  fields "$LAST_LINE" || fail "deploys.log names no deploy"
  [ "$L_OUTCOME" = took ] || fail "${L_TAG} did not take at $(hm "$L_TIME"): run it again, or another"
  pass "${L_TAG} took at $(hm "$L_TIME")"
}

# after and afternoon: the deploy of the tag is the last one, and it took.
check_deploy() {
  local head
  [ -n "$TAG_COMMIT" ] || fail "$TAG_WHY"
  fields "$LAST_LINE" || fail "deploys.log names no deploy"
  [ "$L_TAG" = "$TAG" ] && [ "$L_COMMIT" = "$TAG_COMMIT" ] || fail "deploys.log's last deploy is ${L_TAG}, not ${TAG}"
  [ "$L_OUTCOME" = took ] || fail "${TAG} did not take at $(hm "$L_TIME"): see deploys.log"
  if [ "$PHASE" = afternoon ]; then
    local dirty
    dirty="$(git -C "$REPO_ROOT" status --porcelain --untracked-files=normal)" || fail "git could not read the working tree"
    [ -z "$dirty" ] || fail "the working tree is not clean"
    head="$(git -C "$REPO_ROOT" rev-parse HEAD)" || fail "git could not name HEAD"
    [ "$head" = "$TAG_COMMIT" ] || fail "the checkout is not at ${TAG}"
    pass "${TAG} took at $(hm "$L_TIME"), and the checkout is still there"
  fi
  pass "${TAG} took at $(hm "$L_TIME") (${L_VERDICT})"
}

check_tag() {
  local run proved
  [ -n "$TAG_COMMIT" ] || { DETAIL="$TAG_DETAIL"; fail "$TAG_WHY"; }
  release_tag_carries "$REPO_ROOT" "$TAG" "$TAG_COMMIT" || {
    DETAIL="${RELEASE_TAG_WHY[*]}"
    fail "it does not carry what live is deployed and kept by"
  }
  run="$(tag_line 'Release run: ')"
  proved="$(tag_line 'Proved by: ')"
  [[ "$run" =~ /actions/runs/[0-9]+[[:space:]]*$ ]] || fail "its message names no Release run: a tag pushed by hand?"
  [ -n "$proved" ] || fail "its message says nothing under Proved by:"
  pass "annotated, on origin, version ${TAG_VERSION}, its Release run named"
}

check_node() {
  local want have pm
  [ -n "$TAG_COMMIT" ] || fail "the tag was not read: ${TAG_WHY}"
  if ! release_tag_node "$REPO_ROOT" "$TAG" "$TAG_COMMIT"; then
    DETAIL="${RELEASE_TAG_WHY[*]}"
    case "${RELEASE_TAG_WHY[0]}" in
      *'no node'*) fail "no node on this shell's PATH" ;;
      *'node -v failed'*) fail "node -v failed (libatomic1?); -v says more" ;;
      *) fail "this shell's node is not what the tag asks for; -v says more" ;;
    esac
  fi
  have="$(node -v 2>/dev/null)" || have=''
  pm="$(at "$TAG_COMMIT" package.json | json_field packageManager)" || pm=''
  if [[ "$pm" =~ ^pnpm@([0-9][0-9A-Za-z.+-]*)$ ]]; then
    want="${BASH_REMATCH[1]}"
    pm="$(pnpm -v 2>/dev/null)" || fail "pnpm -v failed in this shell"
    [ "$pm" = "$want" ] || fail "pnpm ${pm} in this shell, the tag names ${want}"
    pass "${have} and pnpm ${pm}, as the tag asks"
  fi
  pass "${have}, as the tag asks"
}

check_shell() {
  local um others key
  # job-runner.sh reads this shell's before .env's, and an empty one as none.
  if [ -n "${OWNPACE_JOB_RUNNER:-}" ]; then
    fail "OWNPACE_JOB_RUNNER is set; the bring-up would follow it: unset it"
  fi
  for key in COMPOSE_ENV_FILES COMPOSE_FILE; do
    [ -z "${!key+set}" ] || fail "${key} is set; Compose would follow it: open a new shell"
  done
  um="$(umask)"
  others=$((8#${um} & 7))
  [ $((others & 5)) -eq 0 ] || fail "umask ${um}: others could not read the site the deploy builds"
  pass "umask ${um}, nothing set that the bring-up would follow"
}

# The CI runner shares this machine's Docker: off for the deploy, on after.
check_runner() {
  local units state
  units="$(systemctl list-units --all --no-legend --plain 'actions.runner.*' 2>/dev/null)" ||
    fail "systemctl could not list the runner's units"
  [ -n "$units" ] || pass "none on this machine"
  state="$(awk '{ print $3 }' <<<"$units" | sort -u | paste -sd ' ' -)"
  if [ "$PHASE" = afternoon ]; then
    [ "$state" = active ] || fail "${state}: start it again (step 9 of A deploy, step by step)"
    pass "on again"
  fi
  [[ " ${state} " != *' active '* ]] || fail "running: stop it first (step 2 of A deploy, step by step)"
  pass "stopped"
}

# The runner's own list (deploy/runner/job-started.sh; 0006 §AF, question 12):
# the runner runs its copy before every job, and a release can change the
# checkout's. Step 9 of A deploy, step by step installs it from the tag before
# the runner starts; install-job-hook.sh --check says whether the runner's
# copy is this checkout's, and whether the running service took it. What it
# prints is -v's, under a STOP: it names no directory but in a refusal.
check_runner_list() {
  local units out rc=0
  units="$(systemctl list-units --all --no-legend --plain 'actions.runner.*' 2>/dev/null)" ||
    fail "systemctl could not list the runner's units"
  [ -n "$units" ] || pass "no runner on this machine"
  [ -n "$REPO_ROOT" ] && [ -f "${REPO_ROOT}/deploy/runner/install-job-hook.sh" ] ||
    fail "this checkout has no deploy/runner/install-job-hook.sh"
  out="$(bash "${REPO_ROOT}/deploy/runner/install-job-hook.sh" --check 2>&1)" || rc=$?
  DETAIL="$out"
  case "$rc" in
    0) ;;
    1)
      case "$out" in
        *'NOT SET:'* | *'MISSING:'*) fail "not installed: deploy/runner/install-job-hook.sh, then restart it" ;;
        *'STALE:'*) fail "not this tag's: deploy/runner/install-job-hook.sh, then restart it" ;;
        *'NOT IN USE:'*) fail "not in use: the runner started before it; restart it when idle" ;;
        *'UNKNOWN:'*) fail "this tag's; whether the runner took it is not known: -v says why" ;;
        *) fail "not as it should be: -v says why" ;;
      esac
      ;;
    *) fail "the runner's directory could not be read: -v says why" ;;
  esac
  case "$out" in
    *'service started after it'*) pass "this tag's, and the runner started with it" ;;
    *'service is not running'*) fail "this tag's, but the runner is not running" ;;
    *) fail "this tag's; whether the runner took it is not known: -v says why" ;;
  esac
}

check_env() {
  local mode key line keys
  local -a missing=() comments=()
  mode="$(stat -L -c %a "$ENV_FILE")" || fail "its mode could not be read"
  [ $((8#${mode} & 077)) -eq 0 ] || fail "mode ${mode}: the group or others can read it"
  for key in SECRET_ENCRYPTION_KEY JOBS_DB_PASSWORD JWT_ISSUER JWT_AUDIENCE JWT_SECRET; do
    [ -n "$(env_value "$ENV_FILE" "$key")" ] || missing+=("$key")
  done
  [ "${#missing[@]}" -eq 0 ] || fail "not set: ${missing[*]}"
  [ -z "$(env_value "$ENV_FILE" SECRET_ENCRYPTION_KEY_PREVIOUS)" ] ||
    fail "SECRET_ENCRYPTION_KEY_PREVIOUS holds a key: a rotation is under way"
  # A key the tag's worker reads, set to a comment (bootstrap-managed.sh's
  # worker_env_fit refuses it, after the checkout).
  if [ -n "$TAG_COMMIT" ]; then
    keys="$(at "$TAG_COMMIT" deploy/compose/managed.yml | awk '
      /^services:/ { s = 1; next }
      /^[^[:space:]#]/ { s = 0 }
      s && /^  [A-Za-z0-9_.-]+:[[:space:]]*$/ { w = ($0 == "  worker:") ; next }
      s && w { while (match($0, /\$\{[A-Za-z_][A-Za-z0-9_]*/)) { print substr($0, RSTART + 2, RLENGTH - 2); $0 = substr($0, RSTART + RLENGTH) } }' | sort -u)"
    while IFS= read -r key; do
      [ -n "$key" ] || continue
      line="$(grep -E "^(export[[:space:]]+)?${key}=" "$ENV_FILE" | awk 'END { print }')" || line=''
      [[ ! "$line" =~ ^[^=]*=[[:space:]]+# ]] || comments+=("$key")
    done <<<"$keys"
    [ "${#comments[@]}" -eq 0 ] || fail "a comment as the value of ${comments[*]}"
  fi
  pass "the keys the deploy needs set, no rotation under way, mode ${mode}"
}

check_env_readers() {
  local out rc=0
  out="$("${SCRIPT_DIR}/check-env-agreement.sh" "$ENV_FILE" 2>&1)" || rc=$?
  DETAIL="$out"
  case "$rc" in
    0) pass "Compose and the scripts read every value alike" ;;
    1) fail "$(grep -cE '^  [A-Za-z_][A-Za-z0-9_]* \(line' <<<"$out" || true) value(s) read otherwise by the two; -v" ;;
    *) fail "the readers' check said exit ${rc}; -v says why" ;;
  esac
}

check_timers() {
  local out rc=0 a b
  out="$(systemctl --user is-active ownpace-box-duties.timer ownpace-box-checks.timer 2>&1)" || rc=$?
  { IFS= read -r a; IFS= read -r b; } <<<"$out" || true
  [ "$a" = active ] || fail "the daily duties' timer is ${a:-not read}"
  [ "$b" = active ] || fail "the box checks' timer is ${b:-not read}"
  pass "the daily duties' and the box checks' are active"
}

# duties_record — sets R_EPOCH R_STAMP R_RESULT R_NAMES from box-duties.sh's last-run.
duties_record() {
  local f="${HOME}/.persistent/${COMPOSE_PROJECT}/box-duties/last-run" line
  R_EPOCH='' R_STAMP='' R_RESULT='' R_NAMES=''
  [ -f "$f" ] || return 1
  line="$(sed -n '1p' "$f")" || return 1
  read -r R_EPOCH R_STAMP R_RESULT R_NAMES <<<"$line"
  [[ "$R_EPOCH" =~ ^[0-9]+$ && "$R_STAMP" =~ $ISO_RE && "$R_RESULT" =~ ^(passed|failed|interrupted)$ ]]
}

# duties_and_the_copy — for a last run that failed on `copies` alone: what the
# copy says of it, and the one thing to do. It returns when the copy does not
# explain the failure, which then stays a failure.
duties_and_the_copy() {
  local why='' first='Run the daily duties once, and then this again:'
  case "$COPY_STATE" in
    none) why="failed: copies, and no copy is here now: run them once more; -v" ;;
    copy)
      if [ "$COPY_EPOCH" -gt "$R_EPOCH" ]; then
        why="failed: copies, for the copy before this one: run them once more; -v"
      elif [ $(($(now_epoch) - COPY_EPOCH)) -gt "$COPY_EXPIRE_AFTER" ]; then
        why="the copy is past its limit: run them once now, they delete it; -v"
      elif [ $((R_EPOCH - COPY_EPOCH)) -gt "$COPY_LAST_DAY_AFTER" ]; then
        why="only the copy's last day; run them once from $(copy_past_limit); -v"
        first="On a kept copy's last day the daily duties fail, to say so; nothing else failed. From $(copy_past_limit) the copy is past its limit, and a run of them deletes it and passes. Wait for their timer's${COPY_GONE_BY:+, ${COPY_GONE_BY}}, or run them once yourself from that time, and then this again:"
      fi
      ;;
  esac
  [ -n "$why" ] || return 0
  DETAIL="${first}
systemctl --user start ownpace-box-duties.service"
  fail "$why"
}

check_duties() {
  local age
  duties_record || fail "no record of a run in ~/.persistent/<project>/box-duties"
  [ "${R_RESULT} ${R_NAMES}" != 'failed copies' ] || duties_and_the_copy
  [ "$R_RESULT" != failed ] || fail "the last run, $(hm "$R_STAMP"), failed: ${R_NAMES//,/, }"
  [ "$R_RESULT" = passed ] || fail "the last run, $(hm "$R_STAMP"), was interrupted"
  if [ "$PHASE" = afternoon ]; then
    fields "$TOOK_LINE" || fail "deploys.log names no deploy that took"
    [[ ! "$R_STAMP" < "$L_TIME" ]] || fail "not run since the deploy yet; the timer says when"
    pass "passed at $(hm "$R_STAMP"), after the deploy"
  fi
  age=$(($(now_epoch) - R_EPOCH))
  [ "$age" -le "$DUTIES_LATE_SECONDS" ] || fail "the last run is $((age / 3600)) h old: late"
  pass "the last run passed, $(hm "$R_STAMP")"
}

# ---- the copy ---------------------------------------------------------------

check_copy() {
  local lines
  case "$COPY_STATE" in
    unread) fail "$COPY_WHY" ;;
    mismatch) fail "$COPY_WHY" ;;
    hand)
      [ "$PHASE" = before ] || fail "${COPY_HAND} file(s) there without a note"
      pass "none; ${COPY_HAND} file(s) by hand there join the next one"
      ;;
    none)
      case "$PHASE" in
        before) pass "none here; the deploy takes one" ;;
        *)
          # Gone after a deploy that took: only by the box checks, once the
          # update was proven, or by the daily duties after day 6, each said
          # in their journal.
          fields "$TOOK_LINE" || fail "none here, and deploys.log names no deploy that took"
          lines="$(journal_since ownpace-box-checks "$L_TIME")" || fail "none here, and the journal could not be read"
          if grep -qE 'told the owner: Update proven|deleted the copy taken' <<<"$lines"; then
            pass "deleted, the update proven (the box checks)"
          fi
          lines="$(journal_since ownpace-box-duties "$L_TIME")" || fail "none here, and the journal could not be read"
          if grep -qF 'deleted the copy in' <<<"$lines"; then pass "deleted after day 6 (the daily duties)"; fi
          fail "gone, and neither the box checks nor the duties say so"
          ;;
      esac
      ;;
    copy)
      if [ "$PHASE" = afternoon ]; then
        pass "kept, day ${COPY_DAY} of 7: $(copy_reason)"
      fi
      pass "$(copy_line)"
      ;;
    *) fail "not read" ;;
  esac
}

# copy_reason — why the copy is still here, the afternoon after the deploy.
copy_reason() {
  local off
  off="$(env_value "$ENV_FILE" COPY_DELETE_WHEN_PROVEN)"
  if [ "$off" = false ]; then printf 'deleting it is yours (COPY_DELETE_WHEN_PROVEN)'; return 0; fi
  if [ "${DB[holds]:-0}" != 0 ]; then printf 'a hold is on'; return 0; fi
  if [ "${DB[passes_since]:-0}" = 0 ]; then printf 'no pass since the deploy yet'; return 0; fi
  printf 'proven; the box checks delete it an hour after the lift'
}

# The take, asked once and as a dry run (phase_before): what it said, and how
# it ended. `copy take` reads all of it, and `dry run` whether the take keeps
# the copy that is here.
TAKE_OUT=''
TAKE_RC=0
ask_take() {
  TAKE_RC=0
  TAKE_OUT="$("${SCRIPT_DIR}/copy-before-update.sh" take --dry-run "$TAG" 2>&1)" || TAKE_RC=$?
}
# take_keeps — the take would keep the copy that is here and take no other:
# the update it was taken before is not proven yet.
take_keeps() { grep -qF 'so it is kept, and no second copy is taken' <<<"$TAKE_OUT"; }

check_copy_take() {
  local out="$TAKE_OUT" rc="$TAKE_RC" reason
  DETAIL="$out"
  if [ "$rc" -ne 0 ]; then
    reason="$(sed -n 's/^\[copy-before-update\] refused: //p' <<<"$out" | awk 'NR == 1')"
    case "$reason" in
      *'timer'*'is not active'*) fail "refused: the daily duties' timer is not active" ;;
      *'belongs to an update that is proven'*) fail "refused: the copy's update is proven; delete it first" ;;
      *'the next daily run deletes it'*)
        # -v shows the take's own words: the ways through, one sooner than that.
        [ -n "$COPY_EPOCH" ] || fail "refused: the copy's last day; -v says what to do"
        fail "refused: the copy's last day; a new one from $(copy_past_limit); -v"
        ;;
      *'symbolic link'*) fail "refused: the copy's directory is a symbolic link" ;;
      '') fail "exit ${rc}; -v says why" ;;
      *) fail "refused; -v says why" ;;
    esac
  fi
  if grep -qF 'the rollback' <<<"$out"; then pass "keeps the copy for the rollback's deploy"; fi
  if take_keeps; then
    # Which one, and how old: a rollback from it loses what was done since
    # that copy was taken, not since this deploy.
    [ -n "$COPY_EPOCH" ] || pass "keeps the copy, its update not proven yet"
    pass "keeps the copy of $(hm "$COPY_TAKEN") ($(copy_age) old): its update not proven"
  fi
  if grep -qF 'a take would take the copy before' <<<"$out"; then
    if grep -qF 'a take would delete first' <<<"$out"; then pass "deletes one past day 6, then takes one"; fi
    pass "takes one, right before the checkout"
  fi
  fail "said nothing this reads; -v shows it"
}

# ---- the hold -----------------------------------------------------------------

check_hold() {
  local age
  db_ok || db_fail
  case "$PHASE" in
    afternoon)
      [ "${DB[holds]}" = 0 ] || fail "still on since $(hm "${DB[hold_since]}"): lift it in the app"
      [ "${DB[lifted_since_took]}" = yes ] || fail "not lifted since the deploy"
      pass "lifted since the deploy"
      ;;
  esac
  if [ "${DB[holds]}" = 0 ]; then
    [ "$PHASE" = hold ] || fail "none open: start it in the app"
    if [ "${DB[last_lift]:--}" = - ]; then pass "none open"; fi
    pass "none open; last lifted $(hm "${DB[last_lift]}")"
  fi
  age="${DB[hold_age]}"
  [[ "$age" =~ ^[0-9]+$ && "${DB[in_flight]}" =~ ^[0-9]+$ ]] || fail "the database answered something that is not a count"
  if [ "$PHASE" = before ] && [ "${DB[hold_since_took]}" = before ]; then
    fail "on since before the last deploy took: never lifted?"
  fi
  [ "${DB[in_flight]}" = 0 ] || fail "on for $((age / 60)) min, ${DB[in_flight]} pass(es) still in flight: wait"
  if [ "${DB[waiting]}" != - ] && [ "${DB[waiting]}" != 0 ]; then
    fail "on for $((age / 60)) min, ${DB[waiting]} pg-boss job(s) waiting: wait"
  fi
  [ "$age" -ge $((QUIET_MINUTES * 60)) ] || fail "on for $((age / 60)) min; the deploy waits until ${QUIET_MINUTES}"
  pass "on for $((age / 60)) min, nothing in flight"
}

# ---- the database --------------------------------------------------------------

check_migrations() {
  local commit chain want have k state
  db_ok || db_fail
  if [ "$PHASE" = before ]; then commit="$HEAD_COMMIT" name="$HEAD_NAME"; else commit="$TAG_COMMIT" name="$TAG"; fi
  [ -n "$commit" ] || fail "the release was not read"
  # Each file the tag adds, applied while a hold was on (after only). Any hold
  # since the release before it, not this one alone: a deploy that did not take
  # may have applied them, and the run that took started under a later hold.
  for k in "${!DB[@]}"; do
    [[ "$k" == new:* ]] || continue
    state="${DB[$k]}"
    case "$state" in
      in-hold) ;;
      not-applied) fail "${k##*:} not applied" ;;
      no-hold) fail "${k##*:} applied while no hold was on" ;;
      *) fail "${k##*:}: the database answered '${state:0:20}'" ;;
    esac
  done
  for chain in "${MIGRATION_CHAINS[@]}"; do
    want="$(last_migration "$commit" "$chain")"
    have="${DB[$chain]:--}"
    [ -n "$want" ] || fail "${name} has no ${chain} migration to compare with"
    [ "$have" = "$want" ] || fail "${chain} ends at ${have}, ${name} at ${want}"
  done
  if [ "$PHASE" = before ]; then pass "both chains end at ${name}'s last file"; fi
  pass "both chains at the tag's last file; $(new_count) new, applied under a hold"
}
new_count() {
  local k n=0
  for k in "${!DB[@]}"; do [[ "$k" != new:* ]] || n=$((n + 1)); done
  printf '%s' "$n"
}

check_pgboss() {
  local commit want
  db_ok || db_fail
  if [ "$PHASE" = before ]; then commit="$HEAD_COMMIT" name="$HEAD_NAME"; else commit="$TAG_COMMIT" name="the tag"; fi
  want="$(pgboss_at "$commit")"
  [ -n "$want" ] || fail "no PG_BOSS_SCHEMA_VERSION at ${name}"
  [ "${DB[pgboss]:--}" = "$want" ] || fail "${DB[pgboss]:-none}, and ${name}'s runner asks ${want}"
  pass "schema ${want}, as ${name}'s runner asks"
}

check_row_security() {
  db_ok || db_fail
  [ "${#FORCED_TABLES[@]}" -gt 0 ] || fail "the tag's migrations force row security on no table"
  [ "${DB[unforced]:-}" = - ] || fail "not forced: ${DB[unforced]:-not read}"
  pass "forced on all ${#FORCED_TABLES[@]} tables the migrations force it on"
}

check_tick() {
  db_ok || db_fail
  [[ "${DB[beat]:-}" =~ ^-?[0-9]+$ ]] || fail "the beat was not read"
  [ "${DB[beat]}" -ge 0 ] || fail "no beat at all"
  [ "${DB[beat]}" -le "$BEAT_LATE_SECONDS" ] || fail "the last beat is $((${DB[beat]} / 60)) min old"
  pass "a beat ${DB[beat]} s ago"
}

# ---- the images, the containers --------------------------------------------------

check_images() {
  local commit file svc img out missing=() n=0
  local -a commits=("$HEAD_COMMIT")
  if [ "$COPY_STATE" = copy ] && [ -n "$COPY_FROM_COMMIT" ]; then
    git -C "$REPO_ROOT" cat-file -e "${COPY_FROM_COMMIT}^{commit}" 2>/dev/null ||
      fail "the copy's release, ${COPY_FROM_TAG:-${COPY_FROM_COMMIT:0:12}}, is not in this clone"
    commits+=("$COPY_FROM_COMMIT")
  fi
  local -A seen=()
  for commit in "${commits[@]}"; do
    for svc in "${IMAGE_SERVICES[@]}" www; do
      if [ "$svc" = www ]; then
        [ "$SITE" = on ] || continue
        file=www.yml
      else
        file=managed.yml
      fi
      img="$(image_of "$commit" "$file" "$svc")"
      [ -n "$img" ] || continue
      [ -z "${seen[$img]:-}" ] || continue
      seen[$img]=1
      n=$((n + 1))
      if ! out="$(docker image inspect --format '{{.Id}}' "$img" 2>&1)"; then
        [[ "$out" == *'No such image'* ]] || { DETAIL="$out"; fail "docker could not be asked; -v says why"; }
        missing+=("$img")
      fi
    done
  done
  if [ "${#missing[@]}" -gt 0 ]; then
    DETAIL="$(printf '%s\n' "${missing[@]}")"
    fail "not here: ${missing[0]}$([ "${#missing[@]}" -eq 1 ] || printf ' and %s more' "$((${#missing[@]} - 1))")"
  fi
  pass "the ${n} that live and the copy's release run are here"
}

# after: the database, the pooler and the sign-in service on the tag's images.
check_running_images() {
  local svc id want
  for svc in "${IMAGE_SERVICES[@]}"; do
    want="$(image_of "$TAG_COMMIT" managed.yml "$svc")"
    [ -n "$want" ] || fail "the tag's managed.yml names no image for ${svc}"
    id="$(service_id "$svc")"
    [ -n "$id" ] || fail "${svc} has no running container"
    inspect "$id" || fail "${svc}'s container could not be inspected"
    [ "$C_IMAGE" = "$want" ] || fail "${svc} runs ${C_IMAGE}, not the tag's"
    [ "$C_STATUS" = running ] || fail "${svc} is ${C_STATUS}"
    [ "$C_HEALTH" = healthy ] || [ "$C_HEALTH" = none ] || fail "${svc} is ${C_HEALTH}"
  done
  pass "database, pooler and sign-in service on the tag's images"
}

check_site() {
  local id want started_e hold_e uid u
  [ "$SITE" = on ] || pass "off (WWW_LIVE): nothing to check"
  if [ "$PHASE" = before ]; then commit="$HEAD_COMMIT" name="$HEAD_NAME"; else commit="$TAG_COMMIT" name="the tag"; fi
  want="$(image_of "$commit" www.yml www)"
  [ -n "$want" ] || fail "${name}'s www.yml names no image"
  id="$(site_id)" || fail "docker could not be asked for the site's container"
  [ -n "$id" ] || fail "no container of the site's project"
  [ "$(grep -c . <<<"$id")" -eq 1 ] || fail "more than one container of the site's project"
  inspect "$id" || fail "its container could not be inspected"
  [ "$C_IMAGE" = "$want" ] || fail "runs ${C_IMAGE}, not ${name}'s"
  [ "$C_STATUS $C_HEALTH" = 'running healthy' ] || fail "${C_STATUS} ${C_HEALTH}"
  site_config_readable || fail "others cannot read www-nginx.conf; its nginx is uid 101"
  if [ "$PHASE" = before ]; then pass "runs ${name}'s image, healthy; its config readable"; fi
  # Made again in this deploy's hold, and never root.
  hold_e="$(iso_to_epoch "${DB[hold_start]:-}" 2>/dev/null)" || fail "the hold that covered the deploy was not read"
  started_e="$(started_epoch "$C_STARTED")" || fail "its start time is not readable"
  [ "$started_e" -ge "$hold_e" ] || fail "started before the hold began: not made again"
  uid="${C_USER%%:*}"
  # Docker reads ps's output by its PID column, to keep the container's own
  # processes, and refuses a listing without one.
  u="$(docker top "$id" -eo pid,uid 2>/dev/null | awk 'NR > 1 { print $2 }' | sort -u | paste -sd ' ' -)" ||
    fail "its processes could not be listed"
  [ -n "$u" ] || fail "no process in it"
  [[ " ${u} " != *' 0 '* ]] || fail "a process in it runs as root"
  if [[ "$uid" =~ ^[0-9]+$ ]]; then [ "$u" = "$uid" ] || fail "a process runs as uid ${u%% *}, not ${uid}"; fi
  pass "the tag's image, healthy, made in this hold, never root"
}

# The site serves what the deploy built: every file of site/dist, byte for
# byte, on loopback at WWW_PORT; every page stamped with the tag's version and
# commit; the strict policy www-nginx.conf states, with the home page.
check_site_pages() {
  local port dist f u tmp hdr strict got stamp n=0
  local -a wrong=() unstamped=()
  [ "$SITE" = on ] || pass "off (WWW_LIVE): nothing to check"
  port="$(env_value "$ENV_FILE" WWW_PORT)"
  [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] || fail "WWW_PORT is not one port number"
  dist="${REPO_ROOT}/site/dist"
  [ -d "$dist" ] || fail "no site/dist in the checkout"
  tmp="$(mktemp)" || fail "mktemp failed"
  hdr="$(mktemp)" || fail "mktemp failed"
  stamp="v${TAG_VERSION} "$'\xc2\xb7'" ${TAG_COMMIT:0:7}"
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    n=$((n + 1))
    u="$f"
    [ "${u##*/}" != index.html ] || u="${u%index.html}"
    if ! got="$(curl -sS --max-time 20 -o "$tmp" -w '%{http_code}' "http://127.0.0.1:${port}/${u}" 2>/dev/null)" ||
      [ "$got" != 200 ] || ! cmp -s "$tmp" "${dist}/${f}"; then
      wrong+=("$f")
    fi
    if [[ "$f" == *.html ]] && ! grep -qF "$stamp" "${dist}/${f}"; then unstamped+=("$f"); fi
  done < <(cd "$dist" && find . -type f -printf '%P\n' | sort)
  strict="$(sed -n 's/^[[:space:]]*set \$csp_strict "\(.*\)";$/\1/p' "${SCRIPT_DIR}/www-nginx.conf" | awk 'NR == 1')"
  if [ -n "$strict" ]; then
    curl -sS --max-time 20 -o /dev/null -D "$hdr" "http://127.0.0.1:${port}/" >/dev/null 2>&1 || true
    got="$(tr -d '\r' <"$hdr" | sed -n 's/^[Cc]ontent-[Ss]ecurity-[Pp]olicy: //p' | awk 'NR == 1')"
  fi
  rm -f "$tmp" "$hdr"
  [ "$n" -gt 0 ] || fail "site/dist holds nothing"
  if [ "${#wrong[@]}" -gt 0 ]; then
    DETAIL="$(printf '%s\n' "${wrong[@]}")"
    fail "${#wrong[@]} not served as built: ${wrong[0]}"
  fi
  if [ "${#unstamped[@]}" -gt 0 ]; then
    DETAIL="$(printf '%s\n' "${unstamped[@]}")"
    fail "${#unstamped[@]} page(s) without v${TAG_VERSION} and its commit: ${unstamped[0]}"
  fi
  [ -z "$strict" ] || [ "$got" = "$strict" ] || fail "the home page is not sent the strict policy"
  pass "all ${n} files served as built, at v${TAG_VERSION} (${TAG_COMMIT:0:7})"
}

check_containers() {
  local svc id commit runner want_runner
  job_runner_mode "$SCRIPT_DIR" "$ENV_FILE" || fail "which runner the jobs run on could not be read"
  want_runner="$JOB_RUNNER"
  for svc in api worker; do
    id="$(service_id "$svc")"
    [ -n "$id" ] || fail "${svc} has no running container"
    commit="$(env_of "$id" OPENMIG_COMMIT)" || fail "${svc}'s container could not be inspected"
    [ "$commit" = "$TAG_COMMIT" ] || fail "${svc} runs ${commit:0:7}, not the tag's ${TAG_COMMIT:0:7}"
    runner="$(env_of "$id" OWNPACE_JOB_RUNNER)" || runner=''
    [ "$runner" = "$want_runner" ] || fail "${svc}'s jobs run on ${runner:-nothing}, not ${want_runner}"
    inspect "$id" || fail "${svc}'s container could not be inspected"
    [ "$C_STATUS $C_HEALTH" = 'running healthy' ] || fail "${svc} is ${C_STATUS} ${C_HEALTH}"
  done
  pass "both run ${TAG_COMMIT:0:7}, healthy, the jobs on ${want_runner}"
}

check_worker_size() {
  local cpus mem host_cpus host_mem id want_nano
  worker_size || fail "MAX_PASSES_IN_FLIGHT, WORKER_CPUS or WORKER_MEMORY is not one"
  mem="$(bytes_of "$WORKER_MEMORY_SAID")"
  if [ "$PHASE" = before ]; then
    IFS='|' read -r host_cpus host_mem <<<"$(docker info --format '{{.NCPU}}|{{.MemTotal}}' 2>/dev/null)" ||
      fail "docker could not be asked for the machine"
    [[ "$host_cpus" =~ ^[0-9]+$ && "$host_mem" =~ ^[0-9]+$ ]] || fail "docker could not be asked for the machine"
    awk -v c="$WORKER_CPUS_SAID" -v h="$host_cpus" 'BEGIN { exit (c + 0 <= h + 0) ? 0 : 1 }' ||
      fail "its CPUs, more than this machine has"
    [ "$mem" -le "$host_mem" ] || fail "its memory, more than this machine has"
    pass "its CPUs and memory fit this machine"
  fi
  id="$(service_id worker)"
  [ -n "$id" ] || fail "the worker has no running container"
  inspect "$id" || fail "the worker's container could not be inspected"
  want_nano="$(awk -v c="$WORKER_CPUS_SAID" 'BEGIN { printf "%.0f", c * 1000000000 }')"
  [ "$C_CPUS" = "$want_nano" ] || fail "its CPUs are not what the rule or .env says"
  [ "$C_MEMORY" = "$mem" ] || fail "its memory is not what the rule or .env says"
  pass "its CPUs and memory as the rule or .env says"
}

# after: what the api and the worker run with, against the privacy policy in
# this checkout, which is the tag's (settings-check.sh, a daily duty too).
check_settings() {
  local out rc=0 which
  out="$("${SCRIPT_DIR}/settings-check.sh" 2>&1 </dev/null)" || rc=$?
  [ "$rc" -ne 0 ] || pass "the containers' agree with the privacy policy"
  DETAIL="$(grep -v '^\[settings-check\] ok: ' <<<"$out" || true)"
  which="$(sed -n 's/^\[settings-check\] NOT AS PUBLISHED: \([^:]*\): .*$/\1/p' <<<"$out" | awk '{ printf "%s%s", (NR > 1 ? ", " : ""), $0 }')"
  [ -z "$which" ] || fail "not as published: ${which}"
  fail "not read; -v says why"
}

# The app through the front, at the origin in WEB_URL, never printed.
check_app() {
  local origin path tmp code rc body commit version want_commit want_version
  if [ "$PHASE" = before ]; then
    want_commit="$HEAD_COMMIT" want_version="$(release_tag_version_at "$REPO_ROOT" "$HEAD_COMMIT")" || want_version=''
  else
    want_commit="$TAG_COMMIT" want_version="$TAG_VERSION"
  fi
  origin="$(env_value "$ENV_FILE" WEB_URL)"
  origin="${origin%/}"
  [[ "$origin" == https://* ]] || fail "WEB_URL is not an https:// origin"
  tmp="$(mktemp)" || fail "mktemp failed"
  for path in /api/version /version.json; do
    [ "$PHASE" != before ] || [ "$path" = /api/version ] || continue
    rc=0
    code="$(curl -sS --max-time 20 -o "$tmp" -w '%{http_code}' "${origin}${path}" 2>/dev/null)" || rc=$?
    body="$(cat "$tmp")"
    [ "$rc" -eq 0 ] || { rm -f "$tmp"; fail "${path} not reached (curl exit ${rc}: 35 or 60 is TLS)"; }
    [ "$code" = 200 ] || { rm -f "$tmp"; fail "${path} answered HTTP ${code:-nothing}"; }
    commit="$(json_field commit <<<"$body")"
    version="$(json_field version <<<"$body")"
    [ "$commit" = "$want_commit" ] || { rm -f "$tmp"; fail "${path} names ${commit:0:7}, not ${want_commit:0:7}"; }
    [ "$version" = "$want_version" ] || { rm -f "$tmp"; fail "${path} names version ${version:-none}, not ${want_version}"; }
  done
  rm -f "$tmp"
  if [ "$PHASE" = before ]; then pass "/api/version names ${HEAD_NAME}, through the front"; fi
  pass "/api/version and /version.json name the tag, through the front"
}

# ---- the credentials and the keys -----------------------------------------------

SECRETS_OUT=''
SECRETS_RC=''
ROTATE_OUT=''
ROTATE_RC=''
load_secrets() {
  SECRETS_RC=0
  SECRETS_OUT="$("${SCRIPT_DIR}/operator.sh" secrets 2>&1 </dev/null)" || SECRETS_RC=$?
  ROTATE_RC=0
  ROTATE_OUT="$("${SCRIPT_DIR}/rotate-secret-key.sh" check 2>&1 </dev/null)" || ROTATE_RC=$?
}
# proof <field> — a field of operator.sh secrets's secrets-proof line.
proof() {
  awk '/^secrets-proof: / { l = $0 } END { print l }' <<<"$SECRETS_OUT" | sed -n "s/.* ${1}=\([^ ]*\).*/\1/p"
}

# counts_hidden — how many credentials live stores is live's own (workplan
# 0184 decision 5): -v shows what operator.sh secrets said, its counts not.
counts_hidden() {
  sed -E 's/=[0-9]+/=<n>/g; s/[0-9]+ of [0-9]+/<n> of <n>/g; s/(^|[^0-9a-z])[0-9]+ (stored|secret|credential)/\1<n> \2/g'
}

check_credentials() {
  local checked unreadable under rows previous
  DETAIL="$(grep -E '^secrets-proof: |CANNOT be read' <<<"$SECRETS_OUT" | counts_hidden || true)"
  checked="$(proof checked)"
  [[ "$checked" =~ ^[0-9]+$ ]] || {
    DETAIL="$(grep -vE '^\[operator\]' <<<"$SECRETS_OUT" | awk 'NR <= 6' | counts_hidden)"
    fail "operator.sh secrets printed no secrets-proof line (exit ${SECRETS_RC})"
  }
  unreadable="$(proof unreadable)" under="$(proof under-previous)" rows="$(proof previous-key-rows)" previous="$(proof previous)"
  [ "$unreadable" = 0 ] || fail "a stored credential no key reads: operator.sh secrets says which"
  [ "$under" = 0 ] && [ "$rows" = 0 ] && [ "$previous" = none ] || fail "rows still under the previous key: a rotation under way"
  [ "$SECRETS_RC" = 0 ] || fail "operator.sh secrets exit ${SECRETS_RC}"
  pass "every stored one reads, under the current key"
}

check_keys() {
  local named current
  DETAIL="$ROTATE_OUT"
  named="$(sed -n 's/^\[rotate-secret-key\] .*: \.env names current \([0-9a-f]*\), previous \([0-9a-f]*\|none\)$/\1 \2/p' <<<"$ROTATE_OUT" | awk 'NR == 1')"
  [ -n "$named" ] || fail "rotate-secret-key.sh check named no key .env holds (exit ${ROTATE_RC})"
  [ "$ROTATE_RC" = 0 ] || fail "the api and the worker do not both hold what .env names"
  [ "${named#* }" = none ] || fail "a previous key is held: a rotation is under way"
  current="$(proof current)"
  [ "$current" = "${named%% *}" ] || fail "the stored credentials' current key is not the one .env names"
  pass "the api and the worker hold the one key .env names"
}

# ---- the jobs ---------------------------------------------------------------------

# The table's failed column is pg-boss's own counter, which counts every failed
# run it keeps, for its retention (7 days): a run that failed before the deploy
# would read as this deploy's for a week. So the database names the runs that
# failed since the hold that covered the deploy began (failed_new), and the
# table says only whether every queue is made, and what is kept from before.
#
# A MIGRATION'S OWN RUN IS NOT THE DEPLOY'S (2026-12-23). The queues somebody
# asks for are named `run-…`, and one expired password fails a pass: its page
# says so to its owner, and a fault of ours is in Support's records besides.
# Counted with the service's own (`managed-…`), one tester's password would
# stop this on any afternoon. So they are said, and stop only the afternoon
# after which none of them succeeded: that is no tester's password.
check_jobs() {
  local out rc=0 table queues=0 missing=0 kept=0 new q ours='' theirs=0
  out="$("${SCRIPT_DIR}/operator.sh" jobs 2>&1 </dev/null)" || rc=$?
  table="$(awk '/^queue +queued +active +failed +active keys$/ { t = 1 } t && /^$/ { exit } t { print }' <<<"$out")"
  DETAIL="$table"
  [ -n "$table" ] || { DETAIL="$(grep -vE '^\[operator\]' <<<"$out" | awk 'NR <= 6')"; fail "operator.sh jobs printed no table (exit ${rc})"; }
  queues="$(awk 'NR > 1' <<<"$table" | grep -c .)" || true
  missing="$(grep -c ' not made yet$' <<<"$table")" || true
  kept="$(awk 'NR > 1 && NF >= 4 && $4 ~ /^[0-9]+$/ { n += $4 } END { print n + 0 }' <<<"$table")"
  [ "$missing" -eq 0 ] || fail "${missing} queue(s) not made yet"
  [ "$rc" -eq 0 ] || fail "operator.sh jobs exit ${rc}"
  new="${DB[failed_new]:-}"
  case "$new" in
    none) ;;
    '?') fail "the hold that covered the deploy was not read" ;;
    '' | -) fail "pg-boss's failed runs could not be read" ;;
    *)
      for q in $new; do
        [[ "$q" =~ ^([a-z][a-z0-9-]*):([0-9]+)$ ]] || fail "the database answered something that is not a queue's count"
        if [[ "$q" == run-* ]]; then theirs=$((theirs + BASH_REMATCH[2])); else ours+="${ours:+ }${q}"; fi
      done
      [ -z "$ours" ] || fail "failed since the hold: ${ours}"
      if [ "$PHASE" = afternoon ] && [ "${DB[passes_since]:-0}" = 0 ]; then
        fail "${theirs} run(s) of migrations failed since the hold, no pass succeeded"
      fi
      pass "${queues} queues, none of the service's own failed; ${theirs} run(s) of migrations did"
      ;;
  esac
  if [ "$kept" -gt 0 ]; then pass "${queues} queues, none failed since the hold (older kept: ${kept})"; fi
  pass "${queues} queues, none with a failed run"
}

check_refusals() {
  local since out rc=0 n
  since="${DB[hold_start]:-}"
  [[ "$since" =~ $ISO_RE ]] || fail "the hold that covered the deploy was not read"
  out="$("${COMPOSE[@]}" logs --no-log-prefix --since "$since" worker api 2>&1)" || rc=$?
  [ "$rc" -eq 0 ] || fail "the worker's and the api's logs could not be read"
  n="$(grep -c 'pg-boss schema version' <<<"$out")" || true
  [ "$n" -eq 0 ] || { DETAIL="$(grep 'pg-boss schema version' <<<"$out" | awk 'NR <= 5')"; fail "${n} in the worker's and the api's logs since the hold began"; }
  pass "none in the worker's and the api's logs since the hold began"
}

check_signin() {
  local out rc=0
  out="$("${SCRIPT_DIR}/setup-zitadel.sh" --count-organisations 2>&1 </dev/null)" || rc=$?
  DETAIL="$(grep -F 'organisations on this instance' <<<"$out" || awk 'END { print }' <<<"$out")"
  [ "$rc" -eq 0 ] || fail "the count did not say one organisation (exit ${rc}); -v"
  pass "one organisation, as it should be"
}

# ---- the visits ---------------------------------------------------------------------

check_visits() {
  local lines last visits
  [ "$SITE" = on ] || pass "the site is off (WWW_LIVE): nothing to count"
  db_ok || db_fail
  if [ "$PHASE" = afternoon ]; then
    for f in totals.tsv trends.html; do
      [ -s "${HOME}/.persistent/${COMPOSE_PROJECT}/site-visits/${f}" ] || fail "no ${f} beside the reports"
    done
  else
    fields "$TOOK_LINE" || fail "deploys.log names no deploy that took"
    lines="$(journal_since ownpace-box-checks "$L_TIME")" || fail "the box checks' journal could not be read"
    visits="$(grep -F '[box-checks] visits: ' <<<"$lines" || true)"
    [ -n "$visits" ] || fail "none since the deploy yet; run this again in 10 min"
    last="$(message "$(awk 'END { print }' <<<"$visits")")"
    DETAIL="${last#\[box-checks\] }"
    if [[ "$last" == *'visits: not counted'* ]]; then
      [[ "$last" =~ \(exit\ ([0-9]+)\) ]] && fail "the box checks' last count failed (exit ${BASH_REMATCH[1]}); -v"
      fail "the box checks' last count did not run; -v says why"
    fi
  fi
  [ "${DB[visit_day]:--}" = "$(date -u +%F)" ] || fail "no day total for today yet: the box checks write one every 10 min"
  if [ "$PHASE" = afternoon ]; then pass "totals.tsv and trends.html here, today's day total in"; fi
  pass "counted since the deploy, today's day total in the database"
}

# ---- the one write -------------------------------------------------------------------

# 6d of the sheet that preceded this: the Release run, what proved the tag and
# the owner's waiver, cited in deploys.log once (docs/release.md §5).
check_cite() {
  local run proved waiver line
  [ -n "$TAG_COMMIT" ] || fail "not cited: ${TAG_WHY}"
  fields "$LAST_LINE" && [ "$L_TAG" = "$TAG" ] && [ "$L_OUTCOME" = took ] ||
    fail "not cited: the deploy of ${TAG} is not the last one that took"
  if grep -qF "# " "$DEPLOY_LOG" && awk -v k=" ${TAG} ${TAG_COMMIT}: Release run " 'index($0, "# ") == 1 && index($0, k) { f = 1 } END { exit f ? 0 : 1 }' "$DEPLOY_LOG"; then
    pass "the Release run cited already"
  fi
  run="$(tag_line 'Release run: ')"
  proved="$(tag_line 'Proved by: ')"
  waiver="$(git -C "$REPO_ROOT" cat-file -p "refs/tags/${TAG}" 2>/dev/null | sed -n '/^Nights waived by /p' | awk 'NR == 1')"
  [ -n "$run" ] && [ -n "$proved" ] || fail "not cited: the tag's message names no Release run"
  line="# $(date -u +%Y-%m-%dT%H:%M:%SZ) ${TAG} ${TAG_COMMIT}: Release run ${run}; Proved by: ${proved}${waiver:+; ${waiver}}"
  line="${line//$'\t'/ }"
  { printf '%s\n' "$line" >>"$DEPLOY_LOG"; } 2>/dev/null || fail "could not append to deploys.log"
  pass "the Release run cited (one line added)"
}

# =================================================================== phases ==

HEAD_COMMIT=''
HEAD_NAME=''
SITE=''
FORCED_TABLES=()

load_head() {
  HEAD_COMMIT="$(git -C "$REPO_ROOT" rev-parse HEAD 2>/dev/null)" || HEAD_COMMIT=''
  HEAD_NAME="$(git -C "$REPO_ROOT" describe --tags --exact-match HEAD 2>/dev/null)" || HEAD_NAME="${HEAD_COMMIT:0:12}"
}

# sql_time <ISO time> — that time as a SQL literal, or NULL.
sql_time() {
  if [[ "${1:-}" =~ $ISO_RE ]]; then printf "'%s'::timestamptz" "$1"; else printf 'NULL::timestamptz'; fi
}

# sql_failed_new <hold> — the row naming each queue with a run that failed
# since <hold> (a timestamptz expression: the start of the hold that covered
# the deploy), and how many, as `<queue>:<n> …`; `none` for none, `?` when
# <hold> is NULL, `-` before pg-boss's schema exists. query_to_xml, because the
# table is named only once to_regclass found it.
sql_failed_new() {
  local hold="${1//\'/\'\'}"
  printf "
UNION ALL SELECT 'failed_new', (SELECT CASE WHEN to_regclass('pgboss.job') IS NULL THEN '-' WHEN %s IS NULL THEN '?'
    ELSE coalesce((xpath('/row/v/text()', query_to_xml('SELECT string_agg(name || '':'' || n, '' '' ORDER BY name) AS v FROM (SELECT name, count(*) AS n FROM pgboss.job WHERE state = ''failed'' AND completed_on >= %s GROUP BY name) AS f', false, true, '')))[1]::text, 'none') END)" "$1" "$hold"
}

phase_before() {
  load_head
  load_log
  load_tag fetch
  load_copy
  ask_take
  fields "$TOOK_LINE" || L_TIME=''
  db_read before "SELECT * FROM (${SQL_HOLD}
UNION ALL SELECT 'hold_since_took', (SELECT CASE WHEN count(*) = 0 THEN '-' WHEN min(started_at) <= $(sql_time "$L_TIME") THEN 'before' ELSE 'after' END FROM platform_pause WHERE ended_at IS NULL)${SQL_CHAINS}) AS answer;"
  check checkout check_checkout
  check 'last deploy' check_last_deploy
  check tag check_tag
  check 'node and pnpm' check_node
  check 'this shell' check_shell
  check runner check_runner
  check .env check_env
  check '.env readers' check_env_readers
  check timers check_timers
  check 'daily duties' check_duties
  check copy check_copy
  check 'copy take' check_copy_take
  check hold check_hold
  check migrations check_migrations
  check pg-boss check_pgboss
  check images check_images
  check site check_site
  check 'worker size' check_worker_size
  check app check_app
  load_secrets
  check credentials check_credentials
  check keys check_keys
  check 'dry run' check_dry_run
}

check_dry_run() {
  local out rc=0 verdict reason build
  out="$("${SCRIPT_DIR}/deploy-live.sh" --dry-run "$TAG" 2>&1 </dev/null)" || rc=$?
  DETAIL="$(awk '{ l[NR % 30] = $0 } END { for (i = NR - 29; i <= NR; i++) if (i > 0) print l[i % 30] }' <<<"$out")"
  # The images the deploy builds before anything moves, named before the hold
  # is asked: a run before the hold says them too.
  build="$(grep -c 'the deploy would build it' <<<"$out")" || true
  if [ "$rc" -ne 0 ]; then
    reason="$(sed -n 's/^\[deploy-live\] refused: //p' <<<"$out" | awk 'NR == 1')"
    reason="${reason%%. *}"
    [ -z "$reason" ] || fail "refused: ${reason%.}$([ "$build" -eq 0 ] || printf '; %s image(s) to build' "$build")"
    fail "exit ${rc}; -v shows its last lines"
  fi
  verdict="$(sed -n "s/^\[deploy-live\] dry run: a deploy of .* now would be \(one-way\|reversible\)\.$/\1/p" <<<"$out" | awk 'NR == 1')"
  [ -n "$verdict" ] || fail "it said neither one-way nor reversible; -v"
  # A one-way deploy over an update that is not proven yet takes no copy: the
  # one the take keeps is its way back, and that one is older than this deploy.
  if [ "$verdict" = one-way ] && [ -n "$COPY_EPOCH" ] && take_keeps; then
    [ "$build" -eq 0 ] || pass "passes, one-way; it would build ${build} image(s) first; way back: the kept copy"
    pass "passes; one-way, and its way back is the copy it keeps ($(copy_age) old)"
  fi
  [ "$build" -eq 0 ] || pass "passes, ${verdict}; it would build ${build} image(s) first"
  pass "passes; a deploy now would be ${verdict}"
}

phase_after() {
  local chain f table list='' t files forced
  load_head
  load_log
  load_tag ''
  load_copy
  # What the tag adds over the release that ran before it, by chain.
  local -a new_rows=()
  if fields "$PREV_TOOK_LINE" && git -C "$REPO_ROOT" cat-file -e "${L_COMMIT}^{commit}" 2>/dev/null && [ -n "$TAG_COMMIT" ]; then
    for chain in "${MIGRATION_CHAINS[@]}"; do
      while IFS=$'\t' read -r _ f; do
        f="${f##*/}"
        [[ "$f" =~ $FILE_RE ]] || continue
        new_rows+=("('${chain}', '${f}')")
      done < <(git -C "$REPO_ROOT" diff --name-status --no-renames --diff-filter=A "$L_COMMIT" "$TAG_COMMIT" -- "packages/${chain}/migrations" 2>/dev/null)
    done
  fi
  # The tables the tag's migrations force row security on, and drop none of.
  FORCED_TABLES=()
  if [ -n "$TAG_COMMIT" ]; then
    files="$(for chain in "${MIGRATION_CHAINS[@]}"; do git -C "$REPO_ROOT" ls-tree --name-only "$TAG_COMMIT" "packages/${chain}/migrations/"; done)" || files=''
    forced="$(while IFS= read -r f; do if [[ "$f" == *.sql ]]; then at "$TAG_COMMIT" "$f"; fi; done <<<"$files" |
      sed -n -E 's/^[[:space:]]*ALTER TABLE (ONLY )?(public\.)?([a-z_][a-z0-9_]*) FORCE ROW LEVEL SECURITY;.*$/\3/p' | sort -u)" || forced=''
    while IFS= read -r t; do
      [[ "$t" =~ $TABLE_RE ]] || continue
      FORCED_TABLES+=("$t")
      list+="${list:+, }'${t}'"
    done <<<"$forced"
  fi
  fields "$LAST_LINE" || L_TIME=''
  local took
  took="$(sql_time "$L_TIME")"
  local hold="(SELECT max(started_at) FROM platform_pause WHERE started_at <= ${took})"
  local sql="SELECT * FROM (SELECT 'superuser' AS k, (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END FROM pg_roles WHERE rolname = current_user) AS v${SQL_CHAINS}
UNION ALL SELECT 'hold_start', (SELECT coalesce(to_char(${hold} AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'), '-'))
UNION ALL SELECT 'beat', (SELECT coalesce((SELECT floor(extract(epoch FROM now() - beat_at))::bigint FROM sync_tick_beat WHERE task = 'managed-sync-tick'), -1)::text)${SQL_VISIT_DAY}$(sql_failed_new "$hold")"
  if [ -n "$list" ]; then
    sql+="
UNION ALL SELECT 'unforced', (SELECT coalesce(string_agg(t, ' ' ORDER BY t), '-') FROM unnest(ARRAY[${list}]::text[]) AS t
    WHERE NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                       WHERE n.nspname = 'public' AND c.relname = t AND c.relrowsecurity AND c.relforcerowsecurity))"
  fi
  if [ "${#new_rows[@]}" -gt 0 ]; then
    local values
    values="$(IFS=,; printf '%s' "${new_rows[*]}")"
    sql+="
UNION ALL SELECT 'new:' || f.chain || ':' || f.file, coalesce((
    SELECT CASE WHEN EXISTS (SELECT 1 FROM platform_pause p WHERE p.started_at <= m.applied_at AND (p.ended_at IS NULL OR p.ended_at >= m.applied_at))
                THEN 'in-hold' ELSE 'no-hold' END
      FROM (SELECT 'ledger' AS chain, version, applied_at FROM schema_migrations
            UNION ALL SELECT 'managed', version, applied_at FROM managed_schema_migrations) AS m
     WHERE m.chain = f.chain AND m.version = f.file), 'not-applied')
  FROM (VALUES ${values}) AS f (chain, file)"
  fi
  db_read after "${sql}) AS answer;"
  check deploy check_deploy
  check checkout check_checkout
  check copy check_copy
  check 'api and worker' check_containers
  check 'worker size' check_worker_size
  check settings check_settings
  check images check_running_images
  check site check_site
  check 'site pages' check_site_pages
  check app check_app
  check migrations check_migrations
  check pg-boss check_pgboss
  check 'row security' check_row_security
  check jobs check_jobs
  check tick check_tick
  check 'schema refusals' check_refusals
  check 'sign-in service' check_signin
  load_secrets
  check credentials check_credentials
  check keys check_keys
  check visits check_visits
  check deploys.log check_cite
}

phase_afternoon() {
  load_head
  load_log
  load_tag ''
  load_copy
  fields "$TOOK_LINE" || L_TIME=''
  local took hold
  took="$(sql_time "$L_TIME")"
  hold="(SELECT max(started_at) FROM platform_pause WHERE started_at <= ${took})"
  db_read afternoon "SELECT * FROM (SELECT 'superuser' AS k, (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END FROM pg_roles WHERE rolname = current_user) AS v
UNION ALL SELECT 'holds', (SELECT count(*)::text FROM platform_pause WHERE ended_at IS NULL)
UNION ALL SELECT 'hold_since', (SELECT coalesce(to_char(min(started_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'), '-') FROM platform_pause WHERE ended_at IS NULL)
UNION ALL SELECT 'lifted_since_took', (SELECT CASE WHEN max(ended_at) >= ${took} THEN 'yes' ELSE 'no' END FROM platform_pause)
UNION ALL SELECT 'passes_since', (SELECT count(*)::text FROM run WHERE kind IN ('initial_copy', 'incremental') AND status = 'succeeded' AND started_at > ${took})${SQL_VISIT_DAY}$(sql_failed_new "$hold")) AS answer;"
  check deploy check_deploy
  check hold check_hold
  check 'daily duties' check_duties
  check timers check_timers
  check runner check_runner
  check "runner's list" check_runner_list
  check copy check_copy
  check visits check_visits
  check jobs check_jobs
}

phase_hold() {
  db_read hold "SELECT * FROM (${SQL_HOLD}
UNION ALL SELECT 'last_lift', (SELECT coalesce(to_char(max(ended_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'), '-') FROM platform_pause)) AS answer;"
  check hold check_hold
}

# ===================================================================== main ==

main() {
  local arg
  local -a rest=()
  for arg in "$@"; do
    case "$arg" in
      -v) VERBOSE=1 ;;
      -h | --help)
        if [ -z "$FROM_A_PIPE" ]; then sed -n '2,/^set -euo pipefail$/p' "${BASH_SOURCE[0]}" | sed '$d'; else usage; fi
        exit 0
        ;;
      -*) usage ;;
      *) rest+=("$arg") ;;
    esac
  done
  PHASE="${rest[0]:-}"
  case "$PHASE" in
    before | after | afternoon)
      [ "${#rest[@]}" -eq 2 ] || usage
      TAG="${rest[1]}"
      git check-ref-format "refs/tags/${TAG}" 2>/dev/null && [[ "$TAG" =~ $TAG_RE ]] || usage
      ;;
    hold) [ "${#rest[@]}" -eq 1 ] || usage ;;
    *) usage ;;
  esac

  ERR_FILE="$(mktemp)"
  trap 'rm -f "$ERR_FILE"' EXIT

  # Live's, and its project, or nothing else is asked.
  if ! stack_ready; then
    CHECKS=1 FAILS=1
    emit "STOP live: ${STACK_WHY}"
    [ -z "$VERBOSE" ] || scrub <"$ERR_FILE" | fold -s -w 84 | sed 's/^/     /'
    finish
  fi
  # Plain progress, as deploy-live.sh asks (docker/compose#13639).
  export COMPOSE_PROGRESS=plain
  DEPLOY_LOG="${MANAGED_ENV_PERSIST_DIR:-$HOME/.persistent/${COMPOSE_PROJECT}}/deploys.log"
  SITE="$(www_live_switch "$ENV_FILE" 2>/dev/null)" || SITE=unread

  case "$PHASE" in
    before) phase_before ;;
    after) phase_after ;;
    afternoon) phase_afternoon ;;
    hold) phase_hold ;;
  esac
  finish
}

# One line, with stdin closed for every command it runs: read from a pipe,
# the rest of this file is bash's stdin, and nothing may read it.
main "$@" </dev/null; exit $?
