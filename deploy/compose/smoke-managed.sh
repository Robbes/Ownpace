#!/usr/bin/env bash
# smoke-managed.sh — the live verify + apply smoke against a running managed
# stack (workplan 0020 T5). This is the scripted form of the hand-run smoke
# that closed 0018 T5, and it is the ACCEPTANCE TEST for every future stack
# change: 0018 proved a green CI says nothing about whether an enqueue
# actually becomes a runner on this machine.
#
# What it does, end to end:
#   VERIFY half — mint a seeded-member token (the membership gate refuses
#     arbitrary subs since 0020 T1), POST verify/start, poll the report to a
#     terminal state, print the verification_run row.
#   APPLY half — pick an eligible ledger item on the apply mapping, fabricate
#     deletion evidence + flip the mapping flag (both retracted afterwards —
#     the retraction is guarded: evidence is only removed if the deletion was
#     NEVER applied, because retracting under an applied receipt would falsify
#     the record), POST apply, poll the receipt to a terminal state.
#   Runner logs — captured live via `docker logs -f` the moment a runner-*
#     container appears, because AutoRemove destroys them at exit (the
#     0018 T5 lesson: silent runner deaths with zero evidence).
#   Stuck rows — a poll that times out lands the row by hand with an
#     explanatory error (never left `running`/`queued` pointing at nothing).
#   A browser's sign-in — the token handed to /api/session once, the cookie's
#     attributes, a read and a change with the cookie alone, another site's
#     change refused, and the sign-out (0158 T2).
#   Offboarding — close a tenant and reopen it, on the throwaway tenant the
#     invitation phase created and deletes. The closure ROW is what is checked,
#     not the response: it is what the purge job reads, and its window is
#     somebody's erasure date. And two mails about it: the operator's (0144 T8)
#     and its own owner's (0189 T22).
#   Reports — the four route families no gate had ever asked a running stack
#     for: readiness, shared addresses, the permission report, billing and its
#     invoices. Reads, so they change nothing; asserted on SHAPE, so a 200 that
#     dropped a key fails.
#   A full account — two accounts of its own at the demo Nextcloud, and the new
#     one's quota is taken to nothing after the first copy: five passes say so,
#     its owners get one mail of it, one letter is left behind, and with room
#     again the rest goes along (0110). About a minute.
#   Starting over — two accounts of its own at the demo Nextcloud. One press
#     removes the old copy of a file that moved (0058 T31), and then files and a
#     calendar start over: counted, confirmed, removed, and copied once more
#     (0190). A minute and a half, most of it a wait of the product's own.
#   The endings — End for one data type, Keep copying for another and Read
#     everything back, on two migrations of its own, and what the next tick
#     then runs (0179 T10), and the mail that each is finished once both are
#     (0189 T22). One to two minutes, most of them the tick's.
#   Balance — take back what this run added. A prepare that seeds six DAV
#     resources into the demo source, and a sync that copies them into the demo
#     target, used to leave both there for good; this gate runs nightly against
#     a long-lived stack it also measures. Source object, target copy and ledger
#     row are removed together, because any two of the three without the
#     third leaves a record that disagrees with reality. The tombstone stays:
#     net zero minus one erasure per run, by design (ADR-0024).
#
# Success = verify `done` AND apply terminal as `applied` or `refused`
# (`refused` is a legitimate answer — the gates said no and said why) AND at
# least one runner container having appeared. `failed`, a timeout, a missing
# eligible item, or no runner at all each exit non-zero — the last two used to
# print a remark and pass, which is how the apply half reached the gate's first
# green run (2026-08-18) never once having executed.
#
# THE JOBS RUN ON pg-boss (ADR-0054, workplan 0167 T7), the only runner since
# alpha.18 removed Trigger.dev (T9), and the runner's part of that is the
# worker's:
# no job ran is the failure no runner at all was, read from pgboss.job; every
# job since the start completed; no runner-* container started, and no
# container of Trigger.dev's plane is left on the stack; the worker is
# the API's image, as uid 65532, with no shell; and its log, from the start, is
# kept beside $OUT for the same redaction as the runner logs.
#
# Requirements: the managed stack up (managed.yml), the worker up, the demo seed applied (seed-managed.ts — it creates the
# tenant_member rows the minted tokens rely on), and `pnpm install` done in
# the repo (the JWT is minted with apps/api's own jsonwebtoken).
#
# Everything is overridable via env; defaults match the demo seed:
#   SMOKE_API (http://localhost:3001)   SMOKE_DB_CONTAINER (<project>-db)
#   SMOKE_API_CONTAINER (<project>-api), <project> being this checkout's stack
#   SMOKE_VERIFY_TENANT/SUB/MAPPING (demo tenant A, mail)
#   SMOKE_APPLY_TENANT/SUB/MAPPING  (demo tenant B, DAV)
#   SMOKE_POLLS (45) SMOKE_POLL_SLEEP (2) SMOKE_OUT (evidence file path)
#   SMOKE_PREPARE_APPLY (0)  1 = seed the demo DAV source with FRESH natural keys
#                            and enqueue a sync when the apply half has nothing
#                            to act on. For CI, which has nobody to prepare the
#                            box; OFF by hand, where manufacturing the fixture
#                            would hide the real state. Fresh rather than the
#                            fixed demo keys because this script tombstones one
#                            item per pass and a tombstone is never re-copied —
#                            see the prepare phase for what that cost (run #20).
#                            Outside the alpha it first picks Small for a demo
#                            organisation billed Free, so Sync now is not held
#                            to Free's one pass a day (0157; run #238).
#   SMOKE_PREPARE_POLLS (60) how long that preparation may wait, in POLL_SLEEPs.
#   SMOKE_JOB_SETTLE_POLLS (60) on pg-boss, how long the jobs this run asked for
#                            may take to settle before the verdict, in POLL_SLEEPs.
#   SMOKE_TICK_POLLS (75)    how long the scheduled tick may take to run what was
#                            kept again, after the endings, in POLL_SLEEPs.
#   SMOKE_OVER_POLLS (90)    how long a removal by starting over may take, in
#                            POLL_SLEEPs.
#   SMOKE_WORKER_CONTAINER (<project>-worker) SMOKE_WORKER_LOG (beside SMOKE_OUT,
#                            `-worker.log` for its extension) on pg-boss.
#   SMOKE_TARGET_DAV_USER/PASSWORD (tenant-b-target) the other end of the apply
#                            mapping, so the balance section can take the copies
#                            back out of it.
#   SMOKE_SOURCE_DAV_PASSWORD (the demo's) of tenant-b-source, where the endings
#                            put a task of their own to be copied.
#
# NOTE: runner debug logs print the full task environment (DATABASE_URL,
# SECRET_ENCRYPTION_KEY, the tr_prod_ key). The evidence file this script
# writes is therefore SECRET-BEARING — treat it like a credential file.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Never on live, asked before anything else (stack-kind.sh): this makes
# organisations, deletes an item and ends every hold that is on.
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"
demo_may_run smoke-managed "${SCRIPT_DIR}/.env" || exit 1
# One reader for this file, shared with every other script here: what
# check-env-agreement.sh accepts, env_value reads — quoted or bare, the same
# way Compose and `source` would. See deploy/compose/env-read.sh.
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# shellcheck source=deploy/compose/own-addresses.sh
. "${SCRIPT_DIR}/own-addresses.sh"
# Which runner works the jobs: the scripts' one reader (workplan 0167 T7).
# shellcheck source=deploy/compose/job-runner.sh
. "${SCRIPT_DIR}/job-runner.sh"

REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

# WHAT THE OPERATOR ACTUALLY SET, READ OUT OF THE FILE.
#
# This script sources no `.env` — by design; see the SMTP_HOST section, which
# greps it and says why. So `${SOME_PORT:-1234}` in here NEVER read the
# operator's setting: the variable is unset in this shell, so it was the
# default wearing a variable's clothes and quietly right only while nobody
# changed anything.
#
# That is not hypothetical. Every published port in managed.yml is a setting,
# and E2E (managed) #84 went red on a healthy stack the first time one of them
# was moved — the catcher had been published on a mesh address and the gate
# still asked localhost, then blamed the mail path. A gate that breaks when a
# documented setting is used is a bug in the gate, and it fails pointing at the
# wrong thing.
smoke_env_value() {   # <key> — the last assignment in .env, or empty
  env_value "${SCRIPT_DIR}/.env" "$1"
}

api_port="$(smoke_env_value API_PORT)"
API="${SMOKE_API:-http://localhost:${api_port:-3001}}"
# This checkout's own stack (workplan 0132 T1): its containers and volumes are
# named after its compose project, so the smoke reads that stack and no other.
COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" || exit 1
DB_CONTAINER="${SMOKE_DB_CONTAINER:-${COMPOSE_PROJECT}-db}"
API_CONTAINER="${SMOKE_API_CONTAINER:-${COMPOSE_PROJECT}-api}"

# NOTHING IS EXEC'D INTO THE API CONTAINER BUT NODE, BY ITS PATH (workplan 0146
# T13a, the readers first). Two image layouts have to answer alike. The Node
# image the API has run on has a shell, `printenv` and node at
# /usr/local/bin/node. The distroless image workplan 0146 T13 moves it to has
# no shell and no `printenv`, and node at /nodejs/bin/node, which is not on its
# PATH, so `docker exec <api> printenv` and `docker exec <api> node` both find
# nothing there. A stack not rebuilt since a pull, or rolled back to an older
# tag, runs whichever its image was built with. So:
#
# api_env <name> — a variable the API was started with, read from Docker
# rather than from inside: `docker container inspect`'s `.Config.Env` is the
# image's ENV with compose's `environment:` over it, one entry per name, which
# is exactly what the process got and what `printenv` printed, on either
# image. `container` inspect, because a bare `docker inspect` of a name that
# is no container falls through to the IMAGE compose built under the same name
# and answers with its ENV alone. Three answers, as `printenv` and `docker
# exec` gave them: 0 set (empty included), 1 not set, 2 the container could not
# be read (Docker's words on stderr).
api_env() {
  local env line
  env="$(docker container inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$API_CONTAINER")" || return 2
  while IFS= read -r line; do
    if [[ "$line" == "$1="* ]]; then
      printf '%s\n' "${line#*=}"
      return 0
    fi
  done <<<"$env"
  return 1
}

# api_node — the API image's node, by absolute path, and the version it gives:
# `<path> <version>` for the first of the two that runs in this container.
# The distroless image has no shell to ask `command -v`, so each is tried.
# Nothing, and exit 1, when neither runs: the preflights stop there.
api_node() {
  local p v
  for p in /nodejs/bin/node /usr/local/bin/node; do
    if v="$(docker exec "$API_CONTAINER" "$p" --version 2>/dev/null)" && [ -n "$v" ]; then
      printf '%s %s\n' "$p" "$v"
      return 0
    fi
  done
  return 1
}

# dockerfile_node [dockerfile] — `v<x.y.z>`, the Node version of the first
# `FROM node:<x.y.z>-…` line of the API's Dockerfile: the Node image it builds
# on, and so the worker's, whose FROM lines are the API's (until alpha.18, also
# the Node images.yml held the tasks' prebuilt base to, apps/worker/task-image,
# workplan 0119 §3 item 13). Exit 1 when it has none.
dockerfile_node() {
  local line
  while IFS= read -r line; do
    if [[ "$line" =~ ^FROM[[:space:]]+node:([0-9]+\.[0-9]+\.[0-9]+)- ]]; then
      printf 'v%s\n' "${BASH_REMATCH[1]}"
      return 0
    fi
  done <"${1:-${REPO_ROOT}/apps/api/Dockerfile}"
  return 1
}

POLLS="${SMOKE_POLLS:-45}"
POLL_SLEEP="${SMOKE_POLL_SLEEP:-2}"
# The prepare phase waits on a whole sync pass (runner start + DAV round trips),
# which is a longer thing than polling one already-running verify.
PREP_POLLS="${SMOKE_PREPARE_POLLS:-60}"
# The verify half's own pass (see "the target has to be CURRENT"). Longer again
# than prepare's, because this one waits on a pass over EVERYTHING the source
# holds rather than on the first eligible row to appear in the ledger. It is a
# gate budget and not a pass budget: PASS_SOFT_DEADLINE_MS is fifty minutes, so
# running out here means "report it and measure what landed", never "the pass
# is wrong".
SYNC_POLLS="${SMOKE_SYNC_POLLS:-90}"
# On pg-boss, how long the jobs this run asked for may take to settle once
# everything else is done, in POLL_SLEEPs ("the jobs on pg-boss").
JOB_SETTLE_POLLS="${SMOKE_JOB_SETTLE_POLLS:-60}"
OUT="${SMOKE_OUT:-/tmp/openmig-smoke-managed-$(date -u +%Y%m%dT%H%M%SZ).txt}"

# Demo-seed fixtures (apps/api/src/scripts/seed-managed.ts).
#
# The `seed:` prefix is load-bearing and must match that file exactly: it is how
# the support screen knows these subjects were written by the seed rather than
# minted by an identity provider, and so renders them without a console link
# (apps/web/src/services/idp-console.ts, LOCAL_SUBJECT_PREFIXES). A mismatch
# here does not fail loudly — the token is minted for a subject with no
# `tenant_member` row, and every authenticated assertion below comes back 403
# with nothing saying why.
VERIFY_TENANT="${SMOKE_VERIFY_TENANT:-a0000000-0000-4000-8000-000000000001}"
VERIFY_SUB="${SMOKE_VERIFY_SUB:-seed:demo-owner-a}"
VERIFY_MAPPING="${SMOKE_VERIFY_MAPPING:-a0000000-0000-4000-8000-0000000000d1}"
APPLY_TENANT="${SMOKE_APPLY_TENANT:-b0000000-0000-4000-8000-000000000002}"
APPLY_SUB="${SMOKE_APPLY_SUB:-seed:demo-owner-b}"
APPLY_MAPPING="${SMOKE_APPLY_MAPPING:-b0000000-0000-4000-8000-0000000000d1}"
# The address, which is a different fixture from the subject and always was.
APPLY_EMAIL="${SMOKE_APPLY_EMAIL:-owner-b@demo.openmigrate.test}"
# Tenant B's TARGET account — the other end of the mapping above, and the half
# the balance section takes back. Same source: seed-managed.ts.
TARGET_DAV_USER="${SMOKE_TARGET_DAV_USER:-tenant-b-target}"
TARGET_DAV_PASSWORD="${SMOKE_TARGET_DAV_PASSWORD:-tenant_b_target_pw}"

# Set by the prepare phase when it seeds, read by the balance section at the
# end. Empty means prepare did not run, and then there is nothing to take back —
# which is a state to report, not to paper over.
BALANCE_TAG=""
# Every runId an API 202 handed this run and the run followed: on pg-boss each
# is a job id, and "the jobs on pg-boss" holds each to a job that completed.
FOLLOWED_REFS=""

# THE STREAM IS FILTERED BEFORE IT IS KEPT, because both places it goes are
# public on the gate: the job log, and this file, which is uploaded as the
# run's evidence. On a failure this script prints this machine's own addresses
# without meaning to: "mailpit is not answering at" a URL on MAILPIT_BIND, and
# curl's own "Failed to connect to <host> port 8083" for every call to
# Nextcloud on NEXTCLOUD_BIND. Filtering here covers every such line, the ones
# not written yet included, and a run by hand as much as the gate's
# (own-addresses.sh; `a-public-log-that-named-the-machine-it-ran-on`). A value
# becomes the key that holds it, so the line still says which publish failed.
#
# A program sed would refuse would take the whole stream with it, so it is
# tried first, and the range alone stands in for it. So it does for an empty
# one, which sed accepts and which filters nothing.
REDACT_OWN_ADDRESSES="$(own_address_sed "${SCRIPT_DIR}/.env")"
if [ -z "$REDACT_OWN_ADDRESSES" ] || ! sed -E -e "$REDACT_OWN_ADDRESSES" </dev/null >/dev/null 2>&1; then
  echo "[smoke] WARNING: the .env's addresses make a filter sed refuses; filtering the mesh range only" >&2
  REDACT_OWN_ADDRESSES="$(own_address_sed /dev/null)"
fi
exec > >(sed -u -E -e "$REDACT_OWN_ADDRESSES" | tee "$OUT") 2>&1
# `sed -u` reads a byte at a time and falls behind a burst, and nothing waits
# for it: the verdict could print after the caller's next line, and $OUT read
# at once could lack its tail. Every EXIT trap below ends with this, after the
# runner-log watcher is gone, since a wait while it holds the pipe never ends.
SMOKE_FILTER_PID=$!
end_stream() { exec >&- 2>&-; wait "$SMOKE_FILTER_PID" 2>/dev/null || true; }
trap end_stream EXIT
echo "########## smoke-managed $(date -u +%FT%TZ) — evidence: $OUT ##########"

fail=0

# WHAT FAILED, NOT MERELY THAT SOMETHING DID.
#
# This script has ONE HUNDRED AND FORTY-SEVEN places that can set the flag and,
# until now, one
# verdict line that said `SMOKE FAIL` and nothing else. The owner ran it on the
# machine, got a FAIL with `verify: done  apply: applied`, and had to ask which
# assertion had fired — on a phone, against a 3,900-line script and a log of
# several hundred lines. The gate knew the answer and did not say it.
#
# So every site records WHERE it fired instead of only THAT it fired.
# `BASH_LINENO[0]` inside a function is the caller's line, so the call site
# costs nothing: a bare `fail_at` already yields "section, line 1592", which is
# the whole diagnosis for a script whose sections are named after what they
# prove. A sentence may be passed when the line number alone would not be
# enough, and most sites need none — they already `echo` their complaint on the
# line above, and this points at it.
#
# Deliberately a STRING and not an array: `set -u` is on, arrays make an empty
# one a special case at every read, and this is only ever appended to and
# printed once.
SECTION="startup"
FAIL_REASONS=""
fail_at() { # fail_at [reason] — set the flag AND record where it fired
  fail=1
  FAIL_REASONS="${FAIL_REASONS}  - ${SECTION} (line ${BASH_LINENO[0]}): ${1:-see this section in the log above}
"
}

# WHAT THIS STACK CANNOT PROVE, recorded the same way and printed beside the
# verdict (workplan 0136 T5). Some proofs are out of reach on managed for a
# while by design, and the plan asks that the run say so rather than skip in
# silence, WITHOUT failing. The first was the archive reader, from 0136 T5
# until 0148 T9 brought it back through the demo Nextcloud's files; no gap is
# recorded today, and this stays for the next one. An echo in the
# middle of the log says it to nobody: a green night ends on `SMOKE PASS`. So a
# gap goes in a list the verdict prints, and `fail` is not touched.
NOT_PROVEN=""
not_proven() { # not_proven <what> — a gap this stack cannot prove; said, not failed
  NOT_PROVEN="${NOT_PROVEN}  - ${SECTION}: $1
"
  echo "NOT PROVEN on this stack: $1"
}

# `note` names the section AND remembers it, so `fail_at` can say which half of
# the run was speaking without every call site repeating it.
note() { SECTION="$*"; printf '\n--- %s ---\n' "$*"; }

# WHICH RUNNER WORKS THIS STACK'S JOBS (ADR-0054; workplan 0167 T7 and T9).
#
# pg-boss, the only one: the jobs on pg-boss in the ledger's own Postgres,
# worked by the `worker` container, each run a child process of it. Read
# ONCE, here, before anything asks the stack, and the way the bring-up reads
# it (job-runner.sh): .env's OWNPACE_JOB_RUNNER, else managed.yml's default;
# `trigger`, Trigger.dev's, is refused since alpha.18 removed it, and any
# other value too, each in one sentence. Like every other setting here, never
# this shell's environment: Compose would read that too, so the preflights
# also ask the API container what it was started with, and stop when the two
# disagree. Trigger.dev's own sections (the object store and the plane's TLS
# front, the runner-log capture, the registry and the Docker proxy,
# ClickHouse, the runner logs, the tasks' image) went with it; their pg-boss
# counterparts stay: the worker's log, the worker's image, the jobs pg-boss
# completed, the jobs role, and no container of the plane left.
SMOKE_STARTED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
smoke_job_runner() { # smoke_job_runner — `pg-boss` on stdout; 1 and one sentence on stderr for anything else
  if ! job_runner_mode "$SCRIPT_DIR" "${SCRIPT_DIR}/.env"; then
    echo "$JOB_RUNNER_WHY" >&2
    return 1
  fi
  echo "$JOB_RUNNER"
}
JOB_RUNNER="$(smoke_job_runner)" || { echo "FATAL: which runner works this stack's jobs cannot be told, so neither can what to ask it"; exit 1; }
echo "this stack's jobs run on ${JOB_RUNNER} (OWNPACE_JOB_RUNNER, as the bring-up reads it); started ${SMOKE_STARTED_AT}"

# NO CONTAINER OF TRIGGER.DEV'S PLANE ON THIS STACK, at the start and at the
# end (workplan 0167 T9). alpha.18 removed the plane from managed.yml, and the
# bring-up's plane phase removes what a stack that ran it still had of its
# containers, by the project's and the service's labels; its volumes are not
# asked about here (remove-trigger-plane.sh's). One left, running or not, or a
# Docker that cannot be asked, fails.
PLANE_SERVICES=(trigger-supervisor trigger-api trigger-tls trigger-tls-init clickhouse trigger-registry
  trigger-docker-proxy minio minio-init trigger-redis trigger-db)
plane_gone() { # plane_gone <when>
  local svc said left=''
  for svc in "${PLANE_SERVICES[@]}"; do
    if ! said="$(docker ps -a --filter "label=com.docker.compose.project=${COMPOSE_PROJECT}" \
      --filter "label=com.docker.compose.service=${svc}" --format '{{.Names}} ({{.State}})' 2>&1)"; then
      echo "whether ${svc} has a container ${1} cannot be told: ${said}"
      fail_at "Docker could not be asked for the plane's containers ${1}"
      return 0
    fi
    [ -z "$said" ] || left="${left}${left:+, }${said//$'\n'/, }"
  done
  if [ -n "$left" ]; then
    echo "containers of Trigger.dev's plane on ${COMPOSE_PROJECT} ${1}: ${left}. alpha.18 removed the plane, and the bring-up's plane phase removes these"
    fail_at "a container of Trigger.dev's plane is left ${1}"
  else
    echo "no container of Trigger.dev's plane on ${COMPOSE_PROJECT} ${1} (its ${#PLANE_SERVICES[@]} services asked by label)"
  fi
}

# THE WORKER'S LOG, from the smoke's start (pg-boss only). The worker is one
# long-lived container, not a runner that AutoRemove takes, so its log is read
# once, at the end, by `docker logs --since` the moment this run started:
# whatever it ran for this smoke, the jobs the tick sent meanwhile among them.
# Into a file of its own beside $OUT, never into this stream: a job's error can
# name a host, so it is evidence for redact-evidence.sh, as the runner logs
# are (the gate's collector globs `smoke-managed-*.log`, and this name is
# `smoke-managed-<run>-worker.log` there). Read before the verdict, where a
# read that fails is a failure, and from every EXIT trap below, so a run that
# stops early still keeps it; once.
WORKER_CONTAINER="${SMOKE_WORKER_CONTAINER:-${COMPOSE_PROJECT}-worker}"
WORKER_LOG="${SMOKE_WORKER_LOG:-${OUT%.*}-worker.log}"
keep_worker_log() {
  [ -z "${WORKER_LOG_KEPT:-}" ] || return 0
  WORKER_LOG_KEPT=1
  if docker logs --since "$SMOKE_STARTED_AT" "$WORKER_CONTAINER" >"$WORKER_LOG" 2>&1; then
    echo "the worker's log since ${SMOKE_STARTED_AT}: $(grep -c '' <"$WORKER_LOG") line(s), kept in ${WORKER_LOG} for redact-evidence.sh, not printed here"
  else
    echo "the worker's log could not be read (docker logs exited non-zero; its words are the first line of ${WORKER_LOG})"
    return 1
  fi
}
# THE CONTAINERS THAT START, WATCHED FROM THE START. `docker
# events --since … --until …` replays only what the daemon still holds, its
# last 256 events, and this run's own `docker exec`s and the stack's
# healthchecks turn that over in minutes: read at the end, it could not see a
# runner started during the passes. So one stream is kept from here, into a
# file of this run's: each container start (ID and name) and each connect to a
# network (the network's name and the container's ID), which
# `no_runner_started` reads before the verdict. Its PID is WATCHER_PID, which
# every EXIT trap below ends.
# HOW MUCH MEMORY THIS STACK USES, READ AND NEVER JUDGED (in both runners).
# The owner asked how much the jobs really use. A background sampler asks
# `docker stats --no-stream` every SMOKE_MEM_EVERY seconds (15) from here to
# the end, for this stack's containers (named ${COMPOSE_PROJECT}-*) and the
# runner-* containers, and keeps, per sample, the time, the name and the USED
# part of MemUsage only. Never the limit after " / ": for a container with no
# cap that is the host's whole memory, which stays out of a public log.
# mem_strip_limit does that cut before anything is written. memory_readout,
# before the verdict, prints each container's highest value and when it was
# sampled, Trigger.dev's runs of this stack as one line, and the sum. Nothing
# here touches `fail`: a sampler that fails says so in one line, and that is all.
MEM_PID=""
MEM_FILE="$(mktemp /tmp/openmig-smoke-mem.XXXXXX)"
MEM_EVERY="${SMOKE_MEM_EVERY:-15}"
mem_strip_limit() { # mem_strip_limit <time> — `name<TAB>used / limit` lines in, `time<TAB>name<TAB>used` out
  awk -F'\t' -v t="$1" '{ used = $2; sub(/ *\/.*$/, "", used); if ($1 != "" && used != "") printf "%s\t%s\t%s\n", t, $1, used }'
}
(
  while kill -0 $$ 2>/dev/null; do
    now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    if stats="$(docker stats --no-stream --format '{{.Name}}{{"\t"}}{{.MemUsage}}' 2>&1)"; then
      grep -E "^(${COMPOSE_PROJECT}-|runner-)" <<<"$stats" | mem_strip_limit "$now" >>"$MEM_FILE"
    else
      [ -s "${MEM_FILE}.err" ] || printf '%s\n' "${stats%%$'\n'*}" >"${MEM_FILE}.err"
    fi
    sleep "$MEM_EVERY"
  done
) >/dev/null 2>&1 &
MEM_PID=$!
# memory_readout <samples> [runner names, one a line] — one line per container
# (its highest used and when), the runners named as "Trigger.dev runs", the sum.
memory_readout() {
  local samples="$1" runners="${2:-}"
  if [ -s "${samples}.err" ] || [ ! -s "$samples" ]; then
    echo "memory: the sampler read nothing ($(head -c 200 "${samples}.err" 2>/dev/null || true)); no readout, and the verdict is not touched"
    return 0
  fi
  awk -F'\t' -v runners="$runners" '
    function bytes(v,   n, u) {
      n = v; sub(/[A-Za-z]+$/, "", n); u = v; sub(/^[0-9.]+/, "", u)
      if (u == "KiB") return n * 1024; if (u == "MiB") return n * 1048576; if (u == "GiB") return n * 1073741824; if (u == "TiB") return n * 1099511627776
      if (u == "kB" || u == "KB") return n * 1000; if (u == "MB") return n * 1000000; if (u == "GB") return n * 1000000000
      return n + 0
    }
    function mib(b) { return sprintf("%.1f MiB", b / 1048576) }
    BEGIN { nr = split(runners, rs, "\n"); for (i = 1; i <= nr; i++) if (rs[i] != "") ours[rs[i]] = 1 }
    {
      name = $2; b = bytes($3)
      if (name ~ /^runner-/) { if (!(name in ours)) next; if (!(name in rmax) || b > rmax[name]) rmax[name] = b; next }
      if (!(name in max) || b > max[name]) { max[name] = b; at[name] = $1 }
    }
    END {
      total = 0; n = 0
      for (c in max) names[++n] = c
      for (i = 2; i <= n; i++) { k = names[i]; for (j = i - 1; j >= 1 && names[j] > k; j--) names[j + 1] = names[j]; names[j + 1] = k }
      for (i = 1; i <= n; i++) { printf "memory: %-40s highest %12s at %s\n", names[i], mib(max[names[i]]), at[names[i]]; total += max[names[i]] }
      rn = 0; rsum = 0; for (r in rmax) { rn++; rsum += rmax[r] }
      if (rn > 0) { printf "memory: %-40s highest %12s, the sum of %d run(s)\x27 highest\n", "Trigger.dev runs", mib(rsum), rn; total += rsum }
      printf "memory: the sum of the highest values: %s\n", mib(total)
    }' "$samples"
}
WATCHER_PID=""
EVENTS_FILE=""
EVENTS_FILE="$(mktemp /tmp/openmig-smoke-events.XXXXXX)"
docker events --since "$SMOKE_STARTED_AT" --filter type=container --filter type=network \
  --filter event=start --filter event=connect \
  --format '{{.Type}} {{.Action}} {{.Actor.ID}} {{.Actor.Attributes.name}} {{.Actor.Attributes.container}}' \
  >"$EVENTS_FILE" 2>"${EVENTS_FILE}.err" &
WATCHER_PID=$!
trap 'kill "$WATCHER_PID" 2>/dev/null || true; kill "$MEM_PID" 2>/dev/null || true; keep_worker_log; end_stream' EXIT

# WHO ELSE IS ON THIS STACK (E2E (managed) #195, 2026-09-23).
#
# This gate runs on the long-lived stack on the machine, and GitHub starts the
# nightly hours late, in the owner's working morning. On #195 the API container
# was recreated in the middle of the run by something outside it, most likely a
# deploy on the same box: the web container went in the same minute. The section
# that happened to be running, the progress link, answered 000 and the verdict
# blamed the progress link. The same API answered the cutover section ten
# minutes later as if nothing had happened.
#
# So the run notes when the API container started, before the first section,
# and the verdict asks again. Nothing in this script restarts it, so a different
# answer means something outside the run did, or it crashed. Every check after
# that moment may have run against a different build, which is a failure of the
# run, and the verdict says so in those words.
api_started_at() { docker inspect -f '{{.State.StartedAt}}' "$API_CONTAINER" 2>/dev/null || echo "unknown"; }
api_restart_check() { # api_restart_check <when it started, noted before the first section>
  local now
  now="$(api_started_at)"
  if [ "$now" != "$1" ]; then
    echo "!!! the API container restarted during this run: it started at $1, and now at $now."
    echo "!!! nothing in this script restarts it, so something outside the run did (a deploy"
    echo "!!! on this box, most often) or it crashed ('docker logs $API_CONTAINER' says which)."
    echo "!!! Checks after that moment may have run against a different build, so a failure"
    echo "!!! among them is about the restart."
    fail_at "the API container restarted under the run (started $1, then $now)"
  fi
}
API_STARTED_AT="$(api_started_at)"

# WHICH MODE THIS STACK IS IN, read before anything mints a token — the identity
# section far below asks the same question, but the first `mint` happens long
# before it and the answer changes what that token means.
#
# THREE ANSWERS, NOT TWO. `api_env` exits 1 when the variable is not set and 2
# when the container could not be read at all, and those are different facts:
# one says this stack has no identity provider configured, the other says
# nothing has been established either way. Collapsing them with `|| true` is how
# "could not ask" gets reported as "not provisioned" — the same shape as the
# curl-that-was-not-there below. (`printenv` through `docker exec` drew the same
# line at 1 and 125, and the distroless image has no `printenv`, 0146 T13a.)
STACK_ISSUER="$(api_env JWT_ISSUER 2>&1)"
STACK_ISSUER_RC=$?
if [ "$STACK_ISSUER_RC" -ge 2 ]; then
  echo "!!! cannot read JWT_ISSUER from '$API_CONTAINER' (exit ${STACK_ISSUER_RC}): ${STACK_ISSUER}"
  echo "!!! nothing below can speak for this stack's sign-in either way."
  STACK_ISSUER=""
  fail_at
elif [ "$STACK_ISSUER_RC" -ne 0 ]; then
  STACK_ISSUER=""
fi

q() { docker exec "$DB_CONTAINER" sh -lc "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Atc \"$1\""; }

# ON A PROVISIONED STACK THE API WILL NOT ACCEPT WHAT THIS MINTS, AND SAYS SO
# ONCE RATHER THAN FIFTEEN TIMES.
#
# `selectAuthMode` returns `managed` the moment JWT_ISSUER is set, and the
# symmetric JWT_SECRET then STOPS BEING USED — deliberately, so that a lingering
# secret (managed.yml used to ship a known default) cannot silently downgrade
# verification to it. Every token minted here is signed with that secret, so
# once the identity provider is provisioned every authenticated assertion below
# is refused, and none of the refusals is about the endpoint it names. E2E
# (managed) #52 is what that reads like: seven checks, seven failures, one cause
# and no mention of it anywhere.
#
# The honest fix is for this script to obtain a real token the way a browser
# does — create the person, POST /v2/sessions with a password check, finalise
# the auth request, exchange the code with PKCE — which is workplan 0099's "what
# is still owed" and is now a measured, working sequence rather than a plan (the
# whole flow was driven against the live provider on 2026-08-23; CreateCallback
# needs IAM_LOGIN_CLIENT on the calling machine user, and the ID token it
# returns carries the `email` claim the API requires).
#
# Until that lands, this states the cause ONCE, up front, and fails — rather
# than letting the reader work backwards from fifteen unrelated-looking 401s.
# It is not a skip: a gate that cannot prove something must say so and be red
# (hard rule 9), not quietly pass.
MINT_WARNED=0
warn_minted_tokens_are_not_verifiable() {
  [ "$MINT_WARNED" = "0" ] || return 0
  MINT_WARNED=1
  [ -n "${STACK_ISSUER:-}" ] || return 0
  # >&2, AND THAT IS NOT A STYLE CHOICE. `mint`'s STDOUT IS THE TOKEN — it is
  # read with `TOK="$(mint …)"`. Written to stdout, these lines are prepended to
  # every JWT the script mints, and the API then answers HTTP 400 with an empty
  # body to a header it cannot parse. That is what E2E (managed) #60 did:
  #
  #   verify: start-http-400   apply: start-http-400
  #   readiness (database): HTTP 400, .database -> '<unreadable>' —
  #
  # It is #523's bug exactly — output that is not the credential ending up in
  # the credential — committed an hour after the test that catches #523 was
  # written. The whole script's output is `tee`d, so stderr still reaches the
  # log and the reader loses nothing.
  {
    echo
    echo "!!! this stack verifies tokens against ${STACK_ISSUER}, and the tokens below"
    echo "!!! are signed with JWT_SECRET, which managed mode does not use. Every"
    echo "!!! authenticated check that follows will be refused, and NONE of those"
    echo "!!! refusals is about the endpoint it names."
    echo "!!! The remedy is workplan 0099's remaining task: get a real token from the"
    echo "!!! provider. Until then this is one true sentence instead of fifteen"
    echo "!!! misleading ones."
    echo
  } >&2
  fail_at
}

# AND WHATEVER COMES OUT OF HERE IS CHECKED FOR THE SHAPE OF A TOKEN BEFORE IT
# IS SENT AS ONE — the durable half of #523's lesson, applied one caller further
# than #523 applied it. A JWT is three dot-separated segments and contains no
# whitespace; a warning, a stack trace, a deprecation notice and an OCI error
# all do. This catches the class regardless of what produces the garbage next.
# ONE RULE, TWO PRESENTATIONS. `looks_like_a_jwt` is the rule and says nothing;
# the two callers below present it differently because they are in different
# positions to fail.
#
# A JWT is three dot-separated segments and contains no whitespace. A warning
# has whitespace; so does a stack trace, a deprecation notice and an OCI error.
# That is the durable half of #523's lesson and it catches the class whatever
# produces the garbage next.
looks_like_a_jwt() { # looks_like_a_jwt <value> — quiet; 0 if it has the shape
  case "$1" in
    ''|*[[:space:]]*) return 1 ;;
  esac
  case "$1" in
    *.*.*) return 0 ;;
    *) return 1 ;;
  esac
}

# At TOP LEVEL, where `fail=1` reaches the verdict.
assert_looks_like_a_jwt() { # assert_looks_like_a_jwt <what> <value>
  looks_like_a_jwt "$2" && return 0
  # >&2 because this is also read from places whose stdout is a value — the
  # same trap as #60, made impossible rather than remembered. The script's own
  # `tee` merges stderr into the evidence log, so nothing is lost by it.
  {
    if [ -z "$2" ]; then
      echo "$1 came back empty — nothing signed it"
    else
      echo "$1 is not a token: a JWT has three dot-separated segments and no whitespace."
      echo "  first 200 bytes: ${2:0:200}"
    fi
  } >&2
  fail_at
  return 1
}

mint() { # mint <sub> <tenantId>  — signed with the API container's real secret
  warn_minted_tokens_are_not_verifiable
  # DECLARED, THEN ASSIGNED — `local tok="$(…)"` makes the exit status `local`'s,
  # which is always 0 (#520). And CHECKED HERE, in the callee, rather than at
  # each of the four call sites: fixing the caller and not the callee is how
  # #519 survived in nineteen other places.
  local tok
  tok="$(
    cd "$REPO_ROOT/apps/api" &&
      JWT_SECRET="$JW" SUB="$1" T="$2" node -e "
const jwt=require('jsonwebtoken');
console.log(jwt.sign({sub:process.env.SUB,email:process.env.SUB+'@smoke.local',tenantId:process.env.T,role:'owner'},process.env.JWT_SECRET,{expiresIn:'1h'}));"
  )"
  assert_looks_like_a_jwt "the token minted for '$1'" "$tok" || return 1
  printf '%s' "$tok"
}

# THE CHOKE POINT EVERY AUTHENTICATED CALL GOES THROUGH, WHICH MAKES IT THE ONE
# PLACE A BAD TOKEN IS CAUGHT WHATEVER PRODUCED IT.
#
# `mint` and the invitee's token are both checked where they are made, and that
# is the right place — but it is also exactly what was true of #523's PAT and of
# #60's JWT, and each of them got through anyway, from a producer nobody had
# thought about yet. A per-producer check catches the producers that exist. This
# catches the next one.
#
# It complains at most once: fifteen calls carrying the same bad token is one
# fact, not fifteen, which is the whole argument of the section below.
# ---------------- a token this API will actually accept ----------------------
#
# WHY THIS EXISTS. `selectAuthMode` returns `managed` the moment JWT_ISSUER is
# set, and the symmetric JWT_SECRET then STOPS BEING USED — deliberately, so a
# lingering secret cannot silently downgrade verification. Tokens minted with
# that secret meet an RS256 key set, are refused `401 invalid_token`, and the
# provider's own library says exactly what it thinks of them in the API's log:
#
#   [auth] refused a token (invalid_token): Token verification failed:
#          Unsupported "alg" value for a JSON Web Key Set
#
# So the gate signs in for real, the way a browser does — authorization request,
# a session proved with a password, the auth request finalised against that
# session, and the code exchanged with PKCE. Every call below was driven against
# the live provider before it was written here (probes, 2026-08-23).
#
# THREE PEOPLE, ONE MEMBERSHIP EACH, AND THAT IS THE DESIGN. `resolveTenant`
# takes the tenant from a header, a claim, or THE SUBJECT'S SINGLE MEMBERSHIP —
# and a Zitadel token carries no tenant claim. One person in two tenants would
# be ambiguous and would need an X-Tenant-Id on every call site; one person per
# tenant needs none, and reads like what it is: three different people signing
# in to three different places.
IDP_USERS=()          # every human handed back to the PARENT shell, for the take-back
IDP_ROLE_ADDED=0      # whether IAM_LOGIN_CLIENT had to be granted
IDP_SIGNIN_APP=""     # the throwaway OIDC client this gate signs in with, for the take-back
IDP_SIGNIN_CLIENT=""  # its client id
IDP_SMOKE_APP_NAME="Ownpace Smoke $$"

# The provisioning token, read off the VOLUME rather than out of the provider —
# that image has no shell and no coreutils, which cost E2E (managed) #49-#51.
idp_pat() {
  docker run --rm -v ${COMPOSE_PROJECT}_zitadel_machinekey:/machinekey:ro \
    busybox:1.38 cat /machinekey/pat.txt 2>/dev/null | tr -d '\r\n'
}

# ---------------- a read of the issuer that got no answer ---------------------
#
# HOW MANY TIMES IT IS ASKED. THE SAME NAME AS setup-zitadel.sh's, ON PURPOSE:
# one setting covers both scripts, and the gate runs them one after the other
# against the same front. Six asks, 2s + 4s + 8s + 16s + 32s = 62 seconds of
# patience, about a minute (four asks and 14 seconds until 2026-11-22: why six
# is told at setup-zitadel.sh's line). The wait doubles with no ceiling, as
# setup-zitadel.sh's does: the knob is for a blip, not an outage.
#
# THOSE 62 SECONDS ARE THE WAITS ONLY. Each ask keeps its own time limit, the
# `-m 15` of the requests that had one. `idp_api` has none, as before, so a front
# that never completes a handshake costs curl's own connect timeout (300 s) on
# each of the six asks, where it cost it once before. A front that ANSWERS — a
# 502, a refused connection, a TLS alert — costs only the waits.
#
# WHY THIS EXISTS. E2E (managed) #263 and #264 stopped in setup-zitadel.sh on
# 2026-10-21: its token check went through the public issuer, and the NetBird
# reverse proxy in front of it answered HTTP 502 with its own "Connection
# Error" page before the provider was reached. #1662 teaches that script to
# ask a read again. THIS script asks the same issuer through the same front on
# a fronted stack — IDP_RESOLVE is empty there, so curl goes to the public
# name — and asked every question once, with no retry at all, not even for a
# dropped handshake. One blip of the front was a red nightly gate on a healthy
# stack, blamed on whichever section happened to be asking.
IDP_READ_ATTEMPTS="${IDP_READ_ATTEMPTS:-6}"

# read_retrying curl <args…> — sets CURL_OUT, CURL_RC and CURL_ATTEMPTS; the
# caller decides what a failure means. The curl is spelled out at the call site,
# so the line still reads as the request it is.
#
# Every caller ends curl's output with the status (`-w '…%{http_code}'`), so the
# last line of CURL_OUT is it.
#
# The same three rules as setup-zitadel.sh's `curl_read_retrying` (#1662):
#
#   1. ONLY NO ANSWER — a curl EXIT CODE, or a 502, 503 or 504. A 401, 403, 404
#      or 500 is the provider ANSWERING, and asking again changes nothing about
#      it. A 502, 503 or 504 is whatever stands in front of the provider saying
#      it got no answer (#263, #264): the same thing a dropped handshake is, one
#      layer further in.
#
#   2. ONLY READS. The caller decides, with `is_read` below. A write is never
#      handed to this function.
#
#   3. THE LAST FAILURE STILL FAILS, in the caller, with the message it always
#      had. This rides out a blip; it must not hide a front that stays down.
#
# THE RETRY LINE GOES TO STDERR. idp_api's reads and sign_in_as run inside
# `$( )` at every call site, so a line on stdout would become part of the
# answer jq is handed. That is the second fault #1662 found in
# setup-zitadel.sh, and the reason its retry line moved.
#
# AND IT NAMES THE METHOD AND THE PATH, READ OFF THE REQUEST, NEVER THE QUERY,
# THE HEADERS OR THE BODY. An authorization request's query carries the client
# and the PKCE challenge, the login page's its auth request, a header the
# provisioning token, and the front's body is a screen of HTML the last failure
# prints anyway. Read off the arguments rather than passed beside them, so no
# call site can hand it something to print.
#
# CURL'S OWN STDERR IS DISCARDED HERE, as the issuer curls in this script
# already discarded it (the discovery fetch folded it into a value it then
# emptied on any failure): a `2>/dev/null` at the call site would swallow the
# retry line with it. The retry line names curl's exit code instead.
read_retrying() {
  local a prev="" method=GET path="" why code
  for a in "$@"; do
    [ "$prev" = -X ] && method="$a"
    case "$a" in http://*|https://*) path="/${a#*://*/}"; path="${path%%\?*}" ;; esac
    prev="$a"
  done
  CURL_ATTEMPTS=1
  while : ; do
    CURL_OUT="$("$@" 2>/dev/null)" && CURL_RC=0 || CURL_RC=$?
    if [ "$CURL_RC" -ne 0 ]; then
      why="no answer at all (curl exited ${CURL_RC})"
    else
      code="${CURL_OUT##*$'\n'}"
      case "$code" in
        502|503|504) why="the front answered HTTP ${code} without reaching the provider" ;;
        *) return 0 ;;
      esac
    fi
    [ "$CURL_ATTEMPTS" -lt "$IDP_READ_ATTEMPTS" ] || return 0
    echo "${method} ${path}: ${why} — attempt ${CURL_ATTEMPTS} of ${IDP_READ_ATTEMPTS}, retrying in $(( 2 ** CURL_ATTEMPTS ))s" >&2
    sleep "$(( 2 ** CURL_ATTEMPTS ))"
    CURL_ATTEMPTS=$(( CURL_ATTEMPTS + 1 ))
  done
}

# IS THIS CALL A READ — whatever verb it travels under? setup-zitadel.sh's
# predicate (GET, or a POST on a path ENDING in `_search`, which is how Zitadel
# spells a list whose filters do not fit in a URL), plus HEAD, plus the one list
# Zitadel v2 spells as a bare POST.
#
# `POST /v2/users` IS ListUsers, MATCHED AS THE WHOLE PATH. Zitadel's own
# definition says so (proto/zitadel/user/v2/user_service.proto, v4.19.4): its
# CreateUser lives at `/v2/users/new` only "to avoid a conflict with the
# ListUsers endpoint, which already handles POST /v2/users". That listing is
# idp_sweep_leftovers, the FIRST question the managed section asks the issuer,
# behind `|| fail_at`: outside this rule, one 502 from the front there — what
# #263 and #264 got — was still a red gate. NEVER `/v2/users*`:
# `POST /v2/users/human` and `/v2/users/new` CREATE A PERSON, and are sent once.
#
# NARROW ON PURPOSE. A WRITE asked twice can apply twice, because a dropped
# connection or a 502 can come after the provider has already acted. This
# script CREATES PEOPLE, PROVES SESSIONS, FINALISES AUTH REQUESTS and SENDS
# MAIL (`/admin/v1/smtp/{id}/_test`, an underscore that is not `_search`), and
# none of those is ever sent twice. The token exchange is not even routed here:
# its authorization code is ONE-TIME. A provider refuses a code used twice, and
# RFC 6749 §4.1.2 says it SHOULD then revoke every token already issued on it.
is_read() { # is_read <method> <path> — true when re-asking is safe
  case "$1" in GET|HEAD) return 0 ;; esac
  case "$1:$2" in
    POST:*/_search) return 0 ;;
    POST:/v2/users) return 0 ;;
  esac
  return 1
}

# The origin is a compose network alias: the API container has the name, this
# host has the published port. `curl --resolve` presents the one while
# connecting to the other — the same thing setup-zitadel.sh does, and for the
# same reason.
IDP_RESOLVE=()
idp_api() { # idp_api <method> <path> [json] — body on stdout, "" and rc 1 on refusal
  local out status rc
  local args=(-sS "${IDP_RESOLVE[@]}" -X "$1" "${STACK_ISSUER%/}$2"
    -H "Authorization: Bearer ${IDP_PAT}" -H "Content-Type: application/json"
    -w '\n%{http_code}')
  [ -n "${3:-}" ] && args+=(-d "$3")
  # Reads are asked again on no answer, writes are sent once — `is_read` decides
  # which this is, by the verb AND the path, not by the verb alone (#263, #264).
  if is_read "$1" "$2"; then
    read_retrying curl "${args[@]}"
    out="$CURL_OUT"; rc="$CURL_RC"
  else
    out="$(curl "${args[@]}" 2>/dev/null)" && rc=0 || rc=$?
  fi
  [ "$rc" -eq 0 ] || { echo "could not reach the provider at $2" >&2; return 1; }
  status="${out##*$'\n'}"; out="${out%$'\n'*}"
  case "$status" in
    2*) printf '%s' "$out"; return 0 ;;
    *)  echo "the provider answered HTTP ${status} to ${1} ${2}: ${out:0:200}" >&2; return 1 ;;
  esac
}

# sign_in_as <email> <password> [again] — prints "<subject> <id token>", or nothing.
#
# WITH `again`, SOMEBODY WHO EXISTS SIGNS IN ONCE MORE: no person is created,
# and the subject printed is `-`. A second sign-in is a second token, and the
# section that signs out needs one of its own: a sign-out ends its token at the
# API (workplan 0158, 2026-12-25), and the first is the one every other section
# asks with.
#
# The ID token, not the access token: Zitadel puts user info claims in the ID
# token only, and the API requires `email` (ADR-0042). Its audience is
# [client id, PROJECT id] and JWT_AUDIENCE is that project id, so it validates
# exactly as an access token would. `apps/web/src/services/oidc.ts` sends the
# same one for the same reason.
sign_in_as() {
  local email="$1" password="$2"
  local uid verifier challenge loc ar sess sid stok cb code tok idt

  if [ "${3:-}" = again ]; then
    uid="-"
  else
    uid="$(idp_api POST /v2/users/human "$(jq -nc --arg e "$email" --arg p "$password" \
      '{username:$e, profile:{givenName:"Smoke",familyName:"Person"},
        email:{email:$e,isVerified:true}, password:{password:$p,changeRequired:false}}')" \
      | jq -r '.userId // empty')"
    [ -n "$uid" ] || { echo "could not create $email at the provider" >&2; return 1; }
  fi
  # NO append to IDP_USERS here. This function runs inside a command
  # substitution, and an array append made in that subshell dies with it —
  # the caller appends the subject it reads back, in the parent shell.

  verifier="$(openssl rand -hex 32)"
  challenge="$(printf '%s' "$verifier" | openssl dgst -binary -sha256 | openssl base64 | tr '+/' '-_' | tr -d '=\n')"
  # A READ, AND ASKED AGAIN ON NO ANSWER (#263, #264). Asking starts an
  # authorization request at the provider, so a second ask leaves the first
  # one unused, and an unused one expires on its own. The Location is read
  # from CURL_OUT, which holds the FINAL answer only: the request finalised
  # below is the one that answer started.
  read_retrying curl -sS "${IDP_RESOLVE[@]}" -m 15 -o /dev/null -D - -w '\n%{http_code}' \
    "${STACK_ISSUER%/}/oauth/v2/authorize?client_id=${IDP_SIGNIN_CLIENT}&redirect_uri=${IDP_REDIRECT}&response_type=code&scope=openid%20email%20profile&code_challenge=${challenge}&code_challenge_method=S256"
  loc="$(tr -d '\r' <<<"${CURL_OUT%$'\n'*}" | sed -n 's/^[Ll]ocation: //p' | awk 'NR==1')"
  ar="$(sed -n 's/.*[?&]authRequest=\([^&]*\).*/\1/p' <<<"$loc")"
  if [ -z "$ar" ]; then
    # THE TWO FAILURES LOOK THE SAME AND ARE NOT. A login v1 redirect carries
    # `authRequestID=` and a bare number; a login v2 one carries `authRequest=`
    # and a `V2_` id. The old message read "started no authorization request"
    # for both, which is false for the first — the provider started one this
    # gate cannot finalise. E2E (managed) #80 spent its whole run on that
    # sentence.
    case "$loc" in
      *authRequestID=*)
        echo "the provider sent $email to the login v1 UI (${loc})." >&2
        echo "  /v2/sessions + CreateCallback finalises V2_ authorization requests only — a v1 one does not exist to it." >&2
        echo "  the client this gate signs in with must carry loginVersion:{loginV2:{}}; ${IDP_SMOKE_APP_NAME} did not get it." >&2 ;;
      *)
        echo "the provider started no authorization request for $email (-> ${loc:-<no redirect>})" >&2 ;;
    esac
    return 1
  fi

  sess="$(idp_api POST /v2/sessions "$(jq -nc --arg u "$email" --arg p "$password" \
    '{checks:{user:{loginName:$u},password:{password:$p}}}')")" || return 1
  sid="$(jq -r '.sessionId // empty' <<<"$sess")"
  stok="$(jq -r '.sessionToken // empty' <<<"$sess")"
  [ -n "$sid" ] && [ -n "$stok" ] || { echo "no session for $email" >&2; return 1; }

  cb="$(idp_api POST "/v2/oidc/auth_requests/${ar}" "$(jq -nc --arg s "$sid" --arg t "$stok" \
    '{session:{sessionId:$s,sessionToken:$t}}')")" || return 1
  code="$(jq -r '.callbackUrl // empty' <<<"$cb" | sed -n 's/.*[?&]code=\([^&]*\).*/\1/p')"
  [ -n "$code" ] || { echo "the provider returned no authorization code for $email" >&2; return 1; }

  # SENT ONCE, WHATEVER ANSWERS — NOT through `read_retrying`. The code is
  # one-time: a 502 can come after the provider has spent it, and a provider
  # handed the same code twice refuses it and SHOULD revoke what it issued on
  # it (RFC 6749 §4.1.2). The user create, the session and the callback above
  # are writes too, and `idp_api` sends each of them once.
  tok="$(curl -sS "${IDP_RESOLVE[@]}" -m 15 -X POST "${STACK_ISSUER%/}/oauth/v2/token" \
    --data-urlencode grant_type=authorization_code --data-urlencode "code=${code}" \
    --data-urlencode "redirect_uri=${IDP_REDIRECT}" --data-urlencode "client_id=${IDP_SIGNIN_CLIENT}" \
    --data-urlencode "code_verifier=${verifier}" 2>/dev/null)"
  idt="$(jq -r '.id_token // empty' <<<"$tok")"
  [ -n "$idt" ] || { echo "no ID token for $email: ${tok:0:200}" >&2; return 1; }
  printf '%s %s' "$uid" "$idt"
}

# Everything this section added, taken back — the same rule the balance section
# below applies to DAV resources. A crash before this leaves a human with no
# membership and possibly a lingering IAM_LOGIN_CLIENT on the provisioning
# user; the sweep below reclaims the humans on the next run, and the role is
# warned about where it is granted — the gate does not remove what it did not
# add, because an operator may have put it there on purpose.
#
# A failed delete here is SAID, not swallowed. It cannot fail the run — this
# fires in the EXIT trap, after the verdict — but `|| true` was hiding the one
# fact the next reader needs: that the take-back this comment promises did not
# actually happen.
#
# AND IT NO LONGER STOPS AT THE PROVIDER, which is the third time that lesson
# has been paid for. Run #68 found eighteen abandoned people AT the provider
# and the database was never looked at; 2026-08-31 found thirty-one probe
# owners on one demo tenant and the sweep below was written for them — but the
# sweep runs at the START OF THE NEXT RUN, so between two runs this gate left
# `tenant_member` rows pointing at people the provider had already deleted
# seconds earlier.
#
# The owner found the third instance on 2026-09-01, from the support screen:
# clicking `smoke-verify-…@smoke.local` opened the identity provider's console
# on a user that no longer existed, and the console answered with its whole
# user list. A membership outliving its account by exactly one run's gap is
# residue with a UI.
#
# So this removes THIS run's own rows, here, in the same trap that removes this
# run's own people. The sweep stays: it is the backstop for a run hard-killed
# before its trap, which is the case it was written for.
idp_take_back() {
  local u
  for u in ${IDP_USERS+"${IDP_USERS[@]}"}; do
    idp_api DELETE "/v2/users/${u}" >/dev/null 2>&1 ||
      echo "[take-back] could not delete user ${u} — the next run's sweep will get them" >&2
  done
  # `%-$$@smoke.local` is exactly the complement of the sweep's own predicate:
  # it takes this run's rows, the sweep takes every other run's. Between them
  # no @smoke.local membership survives a run that reached either.
  q "DELETE FROM tenant_member WHERE email LIKE '%-$$@smoke.local'" >/dev/null 2>&1 ||
    echo "[take-back] could not remove this run's smoke memberships — the next run's sweep will get them" >&2
  if [ -n "${IDP_SIGNIN_APP:-}" ] && [ -n "${IDP_PROJECT:-}" ]; then
    idp_api DELETE "/management/v1/projects/${IDP_PROJECT}/apps/${IDP_SIGNIN_APP}" >/dev/null 2>&1 ||
      echo "[take-back] could not delete the gate's sign-in client ${IDP_SIGNIN_APP} — the next run's sweep will get it" >&2
  fi
  if [ "$IDP_ROLE_ADDED" = "1" ] && [ -n "${IDP_SETUP_USER:-}" ]; then
    idp_api PUT "/admin/v1/members/${IDP_SETUP_USER}" \
      "$(jq -nc --argjson r "${IDP_ROLES_BEFORE:-[]}" '{roles:$r}')" >/dev/null 2>&1 ||
      echo "[take-back] could not restore the provisioning user's roles — IAM_LOGIN_CLIENT may linger" >&2
  fi
}

# The people a dead run leaves behind. Every run deletes its own three humans
# in that EXIT trap — but a hard-killed run (runner loss, SIGKILL, power)
# never reaches its trap, and its people linger in the provider, invisible
# unless somebody opens the console. Runs on this runner are serialised, so at
# the START of a run anybody matching the gate's own naming is a leftover by
# definition, never a colleague's live session.
#
# Two fences before anything is deleted, because deleting PEOPLE on a loose
# match is the worst kind of thorough. The provider is asked only for
# addresses ending in @smoke.local; each hit must then match the exact shape
# sign_in_as creates. And a leftover this sweep can SEE but cannot DELETE
# fails the sweep: an orphan named and left standing is a finding, not a
# shrug.
idp_sweep_leftovers() {
  local listing
  # ListUsers: a READ, though it travels as a POST, and asked again on no answer
  # like the others — see is_read.
  listing="$(idp_api POST /v2/users \
    '{"queries":[{"emailQuery":{"emailAddress":"@smoke.local","method":"TEXT_QUERY_METHOD_ENDS_WITH"}}]}')" ||
    { echo "could not ask the provider for leftover smoke people" >&2; return 1; }
  # The shape is checked before the loop: a renamed field would otherwise read
  # as "no leftovers", which is the silent lie this sweep exists to end.
  jq -e '[.result[]?] | all(has("userId") and has("username"))' >/dev/null <<<"$listing" ||
    { echo "the user listing does not look like one (no userId/username) — refusing to guess: $(jq -c '.result[0] // empty' <<<"$listing")" >&2; return 1; }
  local swept=0 uid uname
  while IFS=$'\t' read -r uid uname; do
    [ -n "$uid" ] || continue
    [[ "$uname" =~ ^smoke-(verify|apply|invitee|operator)(-[0-9]{14})?-[0-9]+@smoke\.local$ ]] ||
      { echo "leaving ${uname} alone — @smoke.local, but not a name this gate creates" >&2; continue; }
    idp_api DELETE "/v2/users/${uid}" >/dev/null ||
      { echo "could not delete leftover ${uname} (${uid})" >&2; return 1; }
    echo "  took back ${uname} — a dead run left them behind"
    swept=$(( swept + 1 ))
  done <<<"$(jq -r '.result[]? | [.userId, .username] | @tsv' <<<"$listing")"
  if [ "$swept" -gt 0 ]; then
    echo "swept ${swept} leftover(s) from earlier runs"
  else
    echo "no leftover smoke people to sweep"
  fi
}

# The other residue a dead run leaves: the throwaway OIDC client it signs in
# with. Same discipline as the humans above and the same reason — a leftover
# client is a standing credential on a real deployment that nobody is rotating.
# Runs after IDP_PROJECT is known, which is why it is not folded into the sweep
# above.
idp_sweep_leftover_clients() {
  local listing id name swept=0
  listing="$(idp_api POST "/management/v1/projects/${IDP_PROJECT}/apps/_search" '{"queries":[]}')" ||
    { echo "could not ask the provider for leftover sign-in clients" >&2; return 1; }
  # The shape is checked before the loop, for the reason the people sweep checks
  # it: a renamed field would read as "nothing to sweep".
  jq -e '[.result[]?] | all(has("id") and has("name"))' >/dev/null <<<"$listing" ||
    { echo "the application listing does not look like one (no id/name) — refusing to guess: $(jq -c '.result[0] // empty' <<<"$listing")" >&2; return 1; }
  while IFS=$'\t' read -r id name; do
    [ -n "$id" ] || continue
    # ONLY the gate's own naming. "Ownpace Web" lives in this project too, and
    # a sweep that took it would delete the sign-in of the running stack.
    [[ "$name" =~ ^Ownpace\ Smoke\ [0-9]+$ ]] || continue
    idp_api DELETE "/management/v1/projects/${IDP_PROJECT}/apps/${id}" >/dev/null ||
      { echo "could not delete leftover client ${name} (${id})" >&2; return 1; }
    echo "  took back ${name} — a dead run left it behind"
    swept=$(( swept + 1 ))
  done <<<"$(jq -r '.result[]? | [.id, .name] | @tsv' <<<"$listing")"
  if [ "$swept" -gt 0 ]; then
    echo "swept ${swept} leftover sign-in client(s) from earlier runs"
  else
    echo "no leftover sign-in clients to sweep"
  fi
}

# http <method> <url> <token> [json] — prints "<code> <body>" on one line
#
# THE BODY ARGUMENT EXISTS BECAUSE A CALL THAT NEEDS ONE WAS SENDING NONE. The
# close endpoint requires `windowDays` (0, 7, 30 or 90 — days before erasure)
# and answered `400 bad_window` to the smoke's empty POST. That had been true
# since the check was written and was invisible: every earlier run failed
# authentication first, so the request never reached the validation behind it.
# A gate that cannot get past the door cannot tell you the room is on fire.
http() {
  local body code
  # AND IT REFUSES TO SEND ONE THAT IS NOT A TOKEN, in the VALUE rather than in
  # a variable. This runs inside `$( )` at every call site, so `fail=1` set here
  # would be set in a subshell and lost — the check would print and the run
  # would still pass, which is the masking hard rule 9 is about. Answering `000`
  # instead makes every caller's own assertion fail on a code that is not an
  # HTTP status, and those callers ARE at top level.
  if ! looks_like_a_jwt "$3"; then
    echo "refusing to send $1 $2: that is not a token (${3:0:60}…)" >&2
    printf '%s %s\n' "000" "refused before sending — the bearer is not a token"
    return 0
  fi
  local args=(-sS -X "$1" -H "Authorization: Bearer $3" -w '\n%{http_code}' "$2")
  [ -n "${4:-}" ] && args+=(-H "Content-Type: application/json" -d "$4")
  body="$(curl "${args[@]}")"
  code="${body##*$'\n'}"
  body="${body%$'\n'*}"
  printf '%s %s\n' "$code" "$body"
}

json_state() { # crude but dependency-free: first "state":"..." in the body
  grep -o '"state":"[a-z-]*"' <<<"$1" | awk 'NR==1' | cut -d'"' -f4
}

json_number() { # json_number <body> <key> — first "key":N in the body, or empty
  grep -o "\"$2\":[0-9]*" <<<"$1" | awk 'NR==1' | cut -d: -f2
}

# ---------- preflights ----------
note "preflights"
if ! curl -sf "$API/health" >/dev/null; then
  echo "FATAL: API not reachable at $API/health"
  exit 1
fi
# THE ORGANISATIONS ON THIS STACK BEFORE THIS RUN, read once, before any section
# makes one, for `pgboss_jobs` far below. The OTA stack is long-lived: besides
# the demo's two it holds other organisations, whose migrations the sync tick
# passes on `run-delta-sync`, the queue the smoke's own passes use. A pass of
# theirs is not work this run asked for. The ids stay in this shell: the log
# says how many, never which. Not read: every job is judged as this run's, as
# before, and the log says so.
OTHER_TENANTS_SQL=""
OTHER_TENANTS_READ=0
if tenants_now="$(q "SELECT id FROM tenant ORDER BY id" 2>/dev/null)" && grep -qxF "$VERIFY_TENANT" <<<"$tenants_now"; then
  OTHER_TENANTS_READ=1
  other_n=0
  while read -r t; do
    [ -n "$t" ] || continue
    [ "$t" = "$VERIFY_TENANT" ] || [ "$t" = "$APPLY_TENANT" ] && continue
    if [[ ! "$t" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]]; then
      OTHER_TENANTS_READ=0
      break
    fi
    OTHER_TENANTS_SQL="${OTHER_TENANTS_SQL}${OTHER_TENANTS_SQL:+,}'${t}'"
    other_n=$((other_n + 1))
  done <<<"$tenants_now"
fi
if [ "$OTHER_TENANTS_READ" = 1 ]; then
  echo "organisations on this stack before this run, besides the demo's two: ${other_n}. Their sync passes are said at the end, never waited for"
else
  OTHER_TENANTS_SQL=""
  echo "the organisations on this stack could not be read (or the demo's ${VERIFY_TENANT} is not among them), so every pg-boss job will be judged as this run's, as before"
fi
# WEB half (2026-08-10): the stack used to pass this smoke with a web
# container whose nginx had no /api proxy — every browser API call got
# index.html back. Assert both that the SPA serves AND that /api through the
# web origin reaches the API (JSON, not the SPA fallback's HTML).
web_port="$(smoke_env_value WEB_PORT)"
WEB="${SMOKE_WEB:-http://localhost:${web_port:-3123}}"
web_root="$(curl -sf "$WEB/" || true)"
if ! grep -qi '<html' <<<"$web_root"; then
  echo "FATAL: web app not serving at $WEB/"
  exit 1
fi
web_health="$(curl -sf "$WEB/api/health")" || {
  echo "FATAL: $WEB/api/health unreachable — the web container's /api proxy is not working"
  exit 1
}
case "$web_health" in
  *'"status"'*) ;;
  *)
    echo "FATAL: $WEB/api/health returned something other than the API's health JSON —"
    echo "       the /api proxy is falling through to the SPA fallback. Got: ${web_health:0:120}"
    exit 1
    ;;
esac

# AND THE BUNDLE'S OWN KNOWLEDGE, WHICH NOTHING HAD EVER ASKED FOR.
#
# The two checks above prove the SPA is served and its /api proxy works. Neither
# says anything about what the JavaScript was BUILT with, and that is the gap
# that shipped a login page with no sign-in button: VITE_OIDC_ISSUER was written
# into .env, reloaded before the build, and never declared as a build arg — so
# Vite read nothing, `oidcConfig()` returned null, and Login.tsx offered the
# paste box alone. Correct behaviour, given what it had been told.
#
# EVERY GATE PROVED SIGN-IN WORKS AND NONE OF THEM USED THE SCREEN. This one
# drives the provider's endpoints with curl; the browser suite mocks
# `oidcConfig` and pastes a token. So the question is asked of the artefact a
# browser actually downloads.
#
# Asserted only when the stack HAS an issuer: without one the paste box is the
# right screen, and demanding otherwise would fail a bring-up that has simply
# not run the identity setup yet.
if [ -n "${STACK_ISSUER:-}" ]; then
  # Vite emits `import.meta.env` as a static object, so a configured issuer is a
  # string literal somewhere in the entry chunk. Its ORIGIN is matched rather
  # than the whole URL — a trailing slash is not a disagreement.
  idp_origin="${STACK_ISSUER%/}"
  web_assets="$(grep -oE '/assets/[A-Za-z0-9._-]+\.js' <<<"$web_root" | sort -u)"
  if [ -z "$web_assets" ]; then
    echo "FATAL: no /assets/*.js in the page at $WEB/ — cannot tell what the bundle knows"
    exit 1
  fi
  bundle_knows=0
  for asset in $web_assets; do
    # Read into a variable and grep a HERE-STRING, never `curl | grep -q`:
    # `-q` exits at the first match and SIGPIPEs curl, so under `pipefail` the
    # pipeline reports the status of the producer this consumer just killed.
    # That is the defect `no-pipeline-its-own-consumer-can-kill` exists for, and
    # the first version of this block walked straight into it.
    asset_js="$(curl -sf "${WEB}${asset}" || true)"
    if grep -qF "$idp_origin" <<<"$asset_js"; then bundle_knows=1; break; fi
  done
  if [ "$bundle_knows" -eq 0 ]; then
    echo "FATAL: the web bundle does not carry the issuer ${idp_origin}."
    echo "       The API verifies against it, so this stack HAS one — but the bundle was"
    echo "       built without VITE_OIDC_ISSUER, which means oidcConfig() is null and the"
    echo "       login page shows the paste box with NO sign-in button. Check that"
    echo "       managed.yml passes VITE_OIDC_ISSUER as a build arg and that"
    echo "       apps/web/Dockerfile declares it, then rebuild: --only app"
    exit 1
  fi
  echo "the bundle was built knowing its issuer (${idp_origin})"
fi

if ! docker exec "$DB_CONTAINER" true 2>/dev/null; then
  echo "FATAL: cannot exec into DB container '$DB_CONTAINER'"
  exit 1
fi
if [ ! -d "$REPO_ROOT/apps/api/node_modules/jsonwebtoken" ]; then
  echo "FATAL: apps/api/node_modules/jsonwebtoken missing — run: pnpm install"
  exit 1
fi
JW="$(api_env JWT_SECRET)" || {
  echo "FATAL: cannot read JWT_SECRET from '$API_CONTAINER'"
  exit 1
}
# The node every probe below runs inside the API container (`api_node`, above).
API_NODE_FOUND="$(api_node)" || {
  echo "FATAL: neither /nodejs/bin/node nor /usr/local/bin/node runs in '$API_CONTAINER'"
  echo "       (docker exec '$API_CONTAINER' /nodejs/bin/node --version says why), so no probe"
  echo "       from inside the stack's network can run"
  exit 1
}
API_NODE="${API_NODE_FOUND%% *}"
API_NODE_VERSION="${API_NODE_FOUND#* }"
# THE API RUNS THE NODE ITS DOCKERFILE'S FROM NODE LINE NAMES (workplan 0146
# T13a). On the Node image the API runs that line's Node as it is; the
# distroless runtime workplan 0146 T13 moves it to has a Node of its own, whose
# `nonroot` tag names no version and which no scanner lists, pinned by a digest
# that moves apart from the node tag. Asked here, on the image this stack runs,
# a pin moved without the other stops the run with both versions named. Since
# 2026-11-30 the runtime is distroless `base-nossl`, with no Node of its own: it
# runs the FROM node line's binary, copied in (apps/api/Dockerfile, the
# node-runtime stage), so this holds by construction; it stays for an image
# built before then, and for a change that would undo it. The
# worker runs the Node of its own Dockerfile, whose FROM lines are the API's,
# and worker_fit holds the worker this stack runs to the Node found here: so
# the API and the jobs cannot drift apart with every check green. (Until
# alpha.18 the managed tasks ran the Node of the prebuilt base
# trigger.config.ts pinned, 0119 §3 item 13, and the section on the tasks'
# image held it to this same line.)
WANT_NODE="$(dockerfile_node)" || {
  echo "FATAL: $REPO_ROOT/apps/api/Dockerfile has no FROM node:<x.y.z>-… line, so which Node"
  echo "       the API should run cannot be told"
  exit 1
}
if [ "$API_NODE_VERSION" != "$WANT_NODE" ]; then
  echo "FATAL: the API container's ${API_NODE} is ${API_NODE_VERSION}, and apps/api/Dockerfile's"
  echo "       FROM node line, which the worker's Dockerfile names too, is ${WANT_NODE}. Either the"
  echo "       runtime's Node and that line were moved apart (a distroless digest and the"
  echo "       node tag: move the other to the same Node), or this stack's api image was"
  echo "       not built from this checkout"
  exit 1
fi
echo "preflights OK (API up, db reachable, jsonwebtoken present, secret read, ${API_NODE} ${API_NODE_VERSION} runs in the API container, the Dockerfile's Node)"

# THE MODE THE API WAS STARTED IN IS THE MODE READ ABOVE (workplan 0167 T7).
# The file says what the bring-up would do; the API's environment says what it
# did, and a shell that exported OWNPACE_JOB_RUNNER to Compose could part them.
# Unset or empty is `pg-boss`, as it is for the API itself; the API refuses
# `trigger` at its start since alpha.18, so it cannot be running with it.
api_runner="$(api_env OWNPACE_JOB_RUNNER)" && api_runner_rc=0 || api_runner_rc=$?
case "$api_runner_rc:${api_runner:-pg-boss}" in
  0:pg-boss|1:*) api_runner=pg-boss ;;
  2:*)
    echo "FATAL: cannot read OWNPACE_JOB_RUNNER from '$API_CONTAINER', so which runner it enqueues on cannot be told"
    exit 1 ;;
  *) ;;
esac
if [ "$api_runner" != "$JOB_RUNNER" ]; then
  echo "FATAL: the API container was started with OWNPACE_JOB_RUNNER=${api_runner}, and this stack's .env and managed.yml say ${JOB_RUNNER}:"
  echo "       the API enqueues on one runner and this smoke would judge the other. Bring the stack up again from its .env"
  exit 1
fi
echo "the API was started to enqueue on ${JOB_RUNNER}, the runner this stack's .env names"
plane_gone "at the start"

# WHAT A BROWSER MAY DO WITH THE APP, AS THE IMAGE SENDS IT (workplan 0158).
# `scripts/what-a-browser-may-do-with-the-app.unit.test.ts` reads the template
# and runs it on whatever nginx the test machine has. This is the one place the
# image's own nginx answers: each page carries one policy, the app's, naming
# the stack's issuer, and the four headers beside it; /api/ carries one policy,
# the API's, and not a second from nginx.
note "what a browser may do with the app (0158)"
app_headers_ok=1
for path in / /grant/not-a-link /version.json; do
  h="$(curl -sS -o /dev/null -D - --max-time 15 "${WEB}${path}" 2>/dev/null || true)"
  h="${h//$'\r'/}"
  policies="$(grep -ci '^content-security-policy:' <<<"$h" || true)"
  policy="$(grep -i '^content-security-policy:' <<<"$h" || true)"
  missing=""
  [ "$policies" = "1" ] || missing="${missing} one-policy(${policies})"
  grep -qiF "content-security-policy: default-src 'none'; script-src 'self'; style-src 'self';" <<<"$policy" \
    || missing="${missing} the-app's-policy"
  if [ -n "${STACK_ISSUER:-}" ]; then
    grep -qF "connect-src 'self' ${STACK_ISSUER%/}" <<<"$policy" || missing="${missing} the-issuer-in-connect-src"
  fi
  for line in 'strict-transport-security: max-age=31536000; includeSubDomains' \
    'x-content-type-options: nosniff' 'x-frame-options: DENY' 'referrer-policy: no-referrer'; do
    [ "$(grep -ci "^${line%%:*}:" <<<"$h" || true)" = "1" ] && grep -qixF "$line" <<<"$h" \
      || missing="${missing} ${line%%:*}"
  done
  if [ -n "$missing" ]; then
    echo "the app at ${WEB}${path} is served without:${missing}"
    echo "    $(grep -i '^HTTP/\|^content-security-policy\|^strict-transport\|^x-frame\|^x-content\|^referrer' <<<"$h" | paste -sd '|' -)"
    app_headers_ok=0
  fi
done
api_policies="$(curl -sS -o /dev/null -D - --max-time 15 "${WEB}/api/health" 2>/dev/null || true)"
api_policies="$(grep -ci '^content-security-policy:' <<<"${api_policies//$'\r'/}" || true)"
if [ "$api_policies" != "1" ]; then
  echo "${WEB}/api/health carries ${api_policies} policies; the API's alone is one, and nginx adds none to /api/"
  app_headers_ok=0
fi
if [ "$app_headers_ok" = "1" ]; then
  echo "the app's pages carry its policy and the four headers, and /api/ the API's policy alone"
else
  fail_at "the app's headers"
fi

# HOW THE APP'S FILES ARE SENT, BY THE IMAGE'S OWN NGINX (workplan 0145).
# `scripts/a-tab-left-open-across-a-deploy.unit.test.ts` holds the template to
# these rules; here the image answers, with the build it ships, asked as a
# browser asks (gzip accepted). The page's own script goes out compressed, and
# may be kept for a year: its name is its contents. A name that is gone, as
# every name is after a deploy, is a 404 that nobody keeps, never the page: a
# tab left open asks for one. The page and version.json are asked for again
# each time. And no answer of the API is compressed, because the size of one
# can give away what stands in it: the manifest is asked, which needs no
# sign-in and is long enough that nginx would compress it.
note "how the app's files are sent (0145)"
app_files_ok=1
# app_sends <path> <status> <header line, or !name of one that may not be there>…
# Sets APP_BYTES, how much came.
app_sends() {
  local path="$1" status="$2" h line missing=""
  shift 2
  h="$(curl -sS -o /dev/null -D - -w 'bytes %{size_download}' --max-time 15 -H 'Accept-Encoding: gzip' "${WEB}${path}" 2>/dev/null || true)"
  h="${h//$'\r'/}"
  APP_BYTES="${h##*bytes }"
  grep -qE "^HTTP/[0-9.]+ ${status}( |$)" <<<"$h" || missing=", HTTP ${status}"
  for line in "$@"; do
    case "$line" in
      '!'*) ! grep -qi "^${line#!}:" <<<"$h" || missing="${missing}, no ${line#!}" ;;
      *) grep -qixF "$line" <<<"$h" || missing="${missing}, ${line}" ;;
    esac
  done
  if [ -n "$missing" ]; then
    echo "${WEB}${path} was to be sent with:${missing#,}"
    echo "    $(grep -i '^HTTP/\|^content-encoding\|^content-type\|^cache-control\|^vary' <<<"$h" | paste -sd '|' -)"
    app_files_ok=0
  fi
}
app_script="$(grep -oE '/assets/[A-Za-z0-9._-]+\.js' <<<"$web_root" || true)"
app_script="${app_script%%$'\n'*}"
if [ -z "$app_script" ]; then
  echo "no /assets/*.js in the page at $WEB/"
  app_files_ok=0
else
  app_sends "$app_script" 200 'content-encoding: gzip' 'vary: Accept-Encoding' 'cache-control: public, max-age=31536000, immutable'
fi
app_sends /assets/a-part-of-the-build-before-00000000.js 404 '!cache-control'
app_sends / 200 'cache-control: no-cache'
app_sends /version.json 200 'cache-control: no-cache'
app_sends /api/scope-manifest 200 '!content-encoding'
if [[ ! "$APP_BYTES" =~ ^[0-9]+$ ]] || [ "$APP_BYTES" -lt 1024 ]; then
  echo "${WEB}/api/scope-manifest is ${APP_BYTES:-unread} byte(s): too short for nginx to compress, so it says nothing about what nginx does with an answer of the API"
  app_files_ok=0
fi
if [ "$app_files_ok" = "1" ]; then
  echo "the app's script goes out compressed and is kept, one that is gone is a 404, the page is asked for again, and no answer of the API is compressed"
else
  fail_at "how the app's files are sent"
fi

# ROOM FOR EVERY CONNECTION THIS STACK CAN OPEN (workplan 0138). managed.yml
# tells PostgreSQL how many it takes, and in the file
# `scripts/a-pooler-that-can-open-more-than-postgres-takes.unit.test.ts` holds
# the pools to that number. A server keeps the number it was started with, so
# the one that is running is asked: a database that was not made again since
# that line came still has PostgreSQL's own 100.
note "room for the connections this stack can open (0138)"
want_room="$(grep -oE '^ +- max_connections=[0-9]+$' "${SCRIPT_DIR}/managed.yml" || true)"
want_room="${want_room##*=}"
have_room="$(q "SHOW max_connections" 2>/dev/null || true)"
if [ -n "$want_room" ] && [ "$have_room" = "$want_room" ]; then
  echo "PostgreSQL takes ${have_room} connections, as managed.yml says"
else
  echo "PostgreSQL takes ${have_room:-<unread>} connections, and managed.yml says ${want_room:-<nothing>}: its container was not made again since that line changed"
  fail_at "PostgreSQL does not take as many connections as managed.yml says"
fi


trap 'kill "$WATCHER_PID" 2>/dev/null || true; kill "$MEM_PID" 2>/dev/null || true; keep_worker_log; end_stream' EXIT



# ---------- whoever this stack is willing to believe ----------
#
# In MANAGED mode the tokens below come from the provider, through a real
# sign-in. With no JWT_ISSUER — self-host, or a managed stack before
# setup-zitadel.sh has run — `selectAuthMode` uses JWT_SECRET and a minted token
# is exactly the right thing, so that is what it uses. Which of the two is not a
# preference: it is what the running API verifies against.
note "signing in"

VERIFY_SUBJECT="$VERIFY_SUB"
APPLY_SUBJECT="$APPLY_SUB"
# The clock is in it because this one is written to (*an owner invites somebody by
# mail*): the mail catcher keeps what earlier runs sent, and a process id comes back.
INV_EMAIL="smoke-invitee-$(date -u +%Y%m%d%H%M%S)-$$@smoke.local"
INV_SUB="smoke-invitee-$$"

if [ -z "$STACK_ISSUER" ]; then
  echo "no JWT_ISSUER — this API verifies with JWT_SECRET, so these are minted"
  VERIFY_TOKEN="$(mint "$VERIFY_SUB" "$VERIFY_TENANT")"
  APPLY_TOKEN="$(mint "$APPLY_SUB" "$APPLY_TENANT")"
  INV_TOKEN="$(
    cd "$REPO_ROOT/apps/api" &&
      JWT_SECRET="$JW" SUB="$INV_SUB" EM="$INV_EMAIL" node -e "
const jwt=require('jsonwebtoken');
console.log(jwt.sign({sub:process.env.SUB,email:process.env.EM,email_verified:true},process.env.JWT_SECRET,{expiresIn:'1h'}));"
  )"
  assert_looks_like_a_jwt "the invitee's token" "$INV_TOKEN" || true
else
  echo "issuer: $STACK_ISSUER — signing in for real"
  IDP_PAT="$(idp_pat)"
  # A PAT IS NOT A JWT — it is opaque, so `looks_like_a_jwt` is the wrong rule
  # for it. What #523 established still holds: no whitespace, and long enough
  # to be a credential rather than an error message.
  case "${IDP_PAT}" in ''|*[[:space:]]*) IDP_PAT="" ;; esac
  if [ "${#IDP_PAT}" -lt 20 ]; then
    echo "no usable provisioning token on the machinekey volume — cannot sign anybody in."
    echo "  read it by hand with:"
    echo "    docker run --rm -v ${COMPOSE_PROJECT}_zitadel_machinekey:/m:ro busybox:1.38 cat /m/pat.txt"
    fail_at
  fi

  # The host has the published port, not the network alias the origin names.
  IDP_PORT_ONLY="${STACK_ISSUER##*:}"
  IDP_HOST_ONLY="${STACK_ISSUER#*://}"; IDP_HOST_ONLY="${IDP_HOST_ONLY%%:*}"
  case "$STACK_ISSUER" in *:[0-9]*) IDP_RESOLVE=(--resolve "${IDP_HOST_ONLY}:${IDP_PORT_ONLY}:127.0.0.1") ;; esac

  # Before this run creates anybody: the people a dead run left behind. A
  # sweep that errors fails the RUN, not only itself — an orphan we can name
  # and cannot remove is a finding.
  idp_sweep_leftovers || fail_at

  # The application, asked for rather than assumed — its client id and the
  # redirect URI it will actually accept.
  IDP_PROJECT="$(api_env JWT_AUDIENCE 2>/dev/null || true)"
  IDP_APP="$(idp_api POST "/management/v1/projects/${IDP_PROJECT}/apps/_search" '{"queries":[]}' \
    | jq -r '.result[]? | select(.name=="Ownpace Web") | .id' | awk 'NR==1')"
  IDP_APP_CFG="$(idp_api GET "/management/v1/projects/${IDP_PROJECT}/apps/${IDP_APP}" || true)"
  IDP_CLIENT_ID="$(jq -r '.app.oidcConfig.clientId // empty' <<<"$IDP_APP_CFG")"
  IDP_REDIRECT="$(jq -r '.app.oidcConfig.redirectUris[0] // empty' <<<"$IDP_APP_CFG")"
  # Mirrored onto the gate's own client below: an http redirect URI is refused
  # without it, and whether this stack has one is WEB_URL's business, not a
  # thing to guess at twice.
  IDP_DEV_MODE="$(jq -r '.app.oidcConfig.devMode // false' <<<"$IDP_APP_CFG")"
  if [ -z "$IDP_CLIENT_ID" ] || [ -z "$IDP_REDIRECT" ]; then
    echo "the provider has no 'Ownpace Web' application to sign in to — setup-zitadel.sh has not finished here."
    fail_at
  fi

  # ONE GOOGLE BUTTON ON THE SIGN-IN SCREEN, HOWEVER OFTEN THE APP PHASE RAN
  # (#711). The workflow runs the provider step a second time before this
  # smoke and reads that it added nothing; this counts what the screen shows.
  # A search that could not see what it created added one per run, and the
  # sign-in screen grew a button each time — nine on the owner's box before
  # anybody counted. Only where the gate carries a sign-in pair: with none
  # there is no provider to count, and that is also a correct stack.
  #
  # ON THE SCREEN = ON THE POLICY PEOPLE RESOLVE, AND ACTIVE. Two console
  # switches take a provider off the sign-in screen and keep it: the
  # "available" toggle removes its login-policy link, and deactivation sets
  # IDP_STATE_INACTIVE. The owner used one of them on seven of the eight, and
  # a count of the template list still said 8 (E2E (managed) #131). So a
  # button is a provider of this name that is active (no state on the wire
  # counts as active, the safe direction) AND linked on the login policy the
  # organisation resolves — the one a person is actually sent to.
  #
  # THE RUNNER'S INSTANCE PERSISTS between runs, so more than one is not
  # something this run did: it is what bring-ups before #711 left, and the
  # script never deletes a provider, because a person may be linked to it. It
  # is still a sign-in screen with that many Google buttons, so it fails —
  # with the remedy, which is a person's, once. After that #711 holds it at one.
  if [ -n "$(grep -E '^IDP_GOOGLE_CLIENT_ID=.+' "${SCRIPT_DIR}/.env" 2>/dev/null | tail -1 || true)" ]; then
    policy_json="$(idp_api GET /management/v1/policies/login || true)"
    linked_json="$(jq -c '[.policy.idps[]?.idpId]' <<<"$policy_json" 2>/dev/null || echo '[]')"
    google_idps_json="$(idp_api POST /admin/v1/idps/templates/_search '{}' || true)"
    google_idps="$(jq -r --argjson linked "$linked_json" '[.result[]? | select(.name == "Google" and .state != "IDP_STATE_INACTIVE") | .id as $i | select(($linked | index($i)) != null)] | length' <<<"$google_idps_json" 2>/dev/null || echo unreadable)"
    google_idps_aside="$(jq -r --argjson linked "$linked_json" '[.result[]? | select(.name == "Google" and .state != "IDP_STATE_INACTIVE") | .id as $i | select(($linked | index($i)) == null)] | length' <<<"$google_idps_json" 2>/dev/null || echo 0)"
    google_idps_off="$(jq -r '[.result[]? | select(.name == "Google" and .state == "IDP_STATE_INACTIVE")] | length' <<<"$google_idps_json" 2>/dev/null || echo 0)"
    case "$google_idps" in
      1)
        echo "    one Google button on the sign-in screen, after the provider step ran twice"
        [ "${google_idps_aside:-0}" = "0" ] \
          || echo "    (${google_idps_aside} more named Google exist, taken off the screen — kept, not offered)"
        [ "${google_idps_off:-0}" = "0" ] \
          || echo "    (${google_idps_off} more named Google are deactivated — on the list, off the screen)" ;;
      0|''|unreadable)
        echo "expected ONE Google button on the sign-in screen, found '${google_idps}' — no active provider of that name is on the login policy, or a list could not be read"
        fail_at ;;
      *)
        echo "found ${google_idps} Google buttons on the sign-in screen — ${google_idps} active providers named Google are on the login policy."
        echo "  The provider step ran twice in this run and added nothing (the workflow step read it), so these"
        echo "  are older: every bring-up before #711 added one, and setup-zitadel.sh never deletes a provider,"
        echo "  because a person may be linked to it. Take the extras off the screen, once:"
        echo "    ./deploy/compose/setup-zitadel.sh --offer-one Google      (their links go; every provider stays)"
        echo "  or in the console:"
        echo "    ${STACK_ISSUER}/ui/console  ->  Default settings  ->  Login Behaviour and Security  ->  Identity Providers"
        echo "  the 'available' toggle keeps the provider and takes its button away; deactivating does too. In the"
        echo "  INSTANCE (default) settings, not the organisation's — the bring-up resets an organisation's own login"
        echo "  policy, and a clean-up made there is undone with it. After that, #711 holds it at one."
        fail_at ;;
    esac
  fi

  # ---- the login page a browser is actually sent to ----
  #
  # EVERYTHING ELSE IN THIS GATE SIGNS IN LIKE A MACHINE. `sign_in_as` takes the
  # authorization request straight to /v2/sessions and CreateCallback with a
  # provisioning token — the same mechanism Zitadel's own login UI uses — so it
  # is green whether or not a human could have got through.
  #
  # On 2026-08-25 a human could not. The instance required login v2, a separate
  # application this stack does not run, so every sign-in ended on the
  # gateway's JSON `code: 5, message: "Not Found"` instead of a login form —
  # and this gate was green for the whole of it, because no assertion had ever
  # loaded the page a person is sent to. setup-zitadel.sh now pins the login
  # version; this is what would have said so.
  #
  # THE COOKIE JAR IS NOT OPTIONAL. Zitadel binds an authorization request to
  # the user-agent cookie set on the authorize response and refuses to render a
  # login page for any other agent — `User Agent does not correspond
  # (EVENT-adk13)`. Two curls without a shared jar are two agents, so the
  # second would fail for a reason that has nothing to do with what is being
  # checked here. It is also the answer when a person hits that error: the
  # authorization request in the address bar belongs to a different browser
  # session than the one asking for it.
  login_verifier="$(openssl rand -hex 32)"
  login_challenge="$(printf '%s' "$login_verifier" | openssl dgst -binary -sha256 | openssl base64 | tr '+/' '-_' | tr -d '=\n')"
  login_jar="$(mktemp)"
  # THE WHOLE HEAD, KEPT. Two questions are answered from this one response —
  # where a browser is sent, and what cookie it is sent with — and asking twice
  # would be two authorization requests with two different answers.
  #
  # ASKED AGAIN ON NO ANSWER, AND THAT CANNOT CORRUPT THE JAR (#263, #264). This
  # ask writes the jar with `-c` and reads none, so each ask starts with no
  # cookies and curl rewrites the WHOLE jar from that ask's answer. The jar
  # therefore holds the cookie of the final answer, the one its Location's
  # authorization request is bound to — even when an earlier ask got as far as
  # the provider's cookie before the connection dropped.
  read_retrying curl -sS "${IDP_RESOLVE[@]}" -m 15 -o /dev/null -D - -c "$login_jar" -w '\n%{http_code}' \
    "${STACK_ISSUER%/}/oauth/v2/authorize?client_id=${IDP_CLIENT_ID}&redirect_uri=${IDP_REDIRECT}&response_type=code&scope=openid%20email&code_challenge=${login_challenge}&code_challenge_method=S256"
  login_head="$(tr -d '\r' <<<"${CURL_OUT%$'\n'*}")"
  login_loc="$(sed -n 's/^[Ll]ocation: //p' <<<"$login_head" | awk 'NR==1')"

  # ---- the Host header the thing in front of us forwarded ----
  #
  # READ OFF THE COOKIE, because that is the only place the raw Host shows up
  # from out here. Zitadel builds the user-agent cookie's domain from
  # `r.Host` — `domain := strings.Split(host, ":")[0]` in
  # `internal/api/http/cookie.go` — so a proxy that rewrites Host produces a
  # cookie scoped to whatever it rewrote it to.
  #
  # AND A BROWSER THEN REFUSES IT. A site may set cookies only for its own
  # domain or a parent, so a cookie scoped elsewhere is dropped, nothing is
  # stored, every request mints a fresh agent id, and the login page answers
  # `User Agent does not correspond (EVENT-adk13)` — for everyone, every time.
  #
  # NOTHING ELSE NOTICES. Instance resolution reads the FORWARDED name, so the
  # provider's own log says the right host while the cookie says an IP; token
  # verification, the session API and every machine path never touch a cookie.
  # The only thing that breaks is the one path no gate walked, which is how it
  # survived on the reference host until somebody tried to sign in by hand
  # (2026-08-25).
  #
  # SILENT WHEN THERE IS NO DOMAIN AT ALL. A `__Host-` prefixed cookie carries
  # none by definition, and that is the healthy shape — there is nothing for a
  # proxy to get wrong.
  login_cookie_domain="$(sed -n 's/^[Ss]et-[Cc]ookie:.*[Dd]omain=\([^;]*\).*/\1/p' <<<"$login_head" | awk 'NR==1')"
  login_cookie_domain="${login_cookie_domain# }"
  login_cookie_domain="${login_cookie_domain#.}"
  login_issuer_host="${STACK_ISSUER#*://}"
  login_issuer_host="${login_issuer_host%%[:/]*}"
  if [ -n "$login_cookie_domain" ] && [ "$login_cookie_domain" != "$login_issuer_host" ]; then
    echo "the provider scoped its sign-in cookie to '${login_cookie_domain}', not '${login_issuer_host}'."
    echo "  a browser on ${login_issuer_host} REFUSES a cookie scoped to another host, so none is stored,"
    echo "  every request gets a fresh user-agent id, and the login page answers"
    echo "  'User Agent does not correspond (EVENT-adk13)' to everybody, every time."
    echo "  That domain is the raw Host header the provider was given. Something in front of it is"
    echo "  rewriting Host; the ingress has to pass the original through (docs/managed-bring-up.md)."
    fail_at
  fi

  case "$login_loc" in
    '')
      echo "the provider sent a browser nowhere — no Location on the authorization request."
      fail_at ;;
    */ui/v2/login*)
      # The exact failure this section exists for, named rather than left to be
      # read off an HTTP code.
      echo "the provider sends people to login v2 (${login_loc}), and nothing in this stack serves that path."
      echo "  a human would get a JSON 'Not Found' page instead of a login form."
      echo "  setup-zitadel.sh pins {\"loginV2\":{\"required\":false}} — it has not run here, or it did not take."
      fail_at ;;
    *)
      login_url="$login_loc"
      case "$login_url" in http*) ;; *) login_url="${STACK_ISSUER%/}${login_loc}" ;; esac
      # ASKED AGAIN ON NO ANSWER, AND SAFE TO (#263, #264). Asking for the page
      # again is a reload of it: the auth request in the address is still open
      # and nothing one-time is spent. The jar is read and written (`-b`/`-c`),
      # and a 502 from the front never reached the provider, so at most it adds
      # a cookie of the front's own; the provider's stays. The jar is removed
      # at the end of this block and nothing else reads it.
      read_retrying curl -sS "${IDP_RESOLVE[@]}" -m 15 -b "$login_jar" -c "$login_jar" \
        -w '\n%{http_code}' "$login_url"
      login_page="$CURL_OUT"
      login_code="${login_page##*$'\n'}"
      login_page="${login_page%$'\n'*}"
      # WHAT THE PAGE SAYS, not the first 200 characters of its `<head>`.
      #
      # The first version of this check printed exactly that, and E2E (managed)
      # #81 is what it cost: the assertion failed, and the evidence it left was
      # a doctype, a lang attribute and two meta tags — the part of an HTML page
      # that never says anything. Working out WHICH page had been served meant
      # reading upstream templates.
      #
      # So the tags come off and the visible text goes in the message. `<body`
      # onwards, because everything before it is machinery.
      login_text="$(tr '\n' ' ' <<<"$login_page" | sed 's/.*<body[^>]*>//; s/<[^>]*>/ /g; s/  */ /g; s/^ *//')"
      login_title="$(sed -n 's/.*<title>\([^<]*\)<\/title>.*/\1/p' <<<"$login_page" | awk 'NR==1')"

      if [ "$login_code" != "200" ]; then
        echo "the login page answered HTTP ${login_code} at ${login_url}: ${login_page:0:200}"
        fail_at
      # THE GATEWAY'S NOT-FOUND BODY, which is the failure this whole section
      # exists for: a redirect to a login UI nothing serves renders as JSON in
      # the browser. Checked by shape rather than by status, because the
      # gateway answers it with a 200 in some configurations.
      elif ! grep -qi '<html' <<<"$login_page"; then
        echo "the login page at ${login_url} served no HTML at all — a human would see this raw:"
        echo "  ${login_page:0:300}"
        fail_at
      # ZITADEL'S OWN ERROR PAGE, which wears the login theme and carries no
      # form. Recognised by the error id it prints — `ID=QUERY-1kIjX`,
      # `(EVENT-adk13)` — because that is the only thing on it that a template
      # change cannot take away, and it is what a human would be staring at.
      elif grep -qE '(ID=[A-Z]+-|\([A-Z]+-[A-Za-z0-9]{4,}\))' <<<"$login_text"; then
        echo "the login page at ${login_url} is an error page, not a login form:"
        echo "  title: ${login_title:-<none>}"
        echo "  text:  ${login_text:0:400}"
        fail_at
      # A HERE-STRING, NOT A PIPE. `curl … | grep -q` kills the producer with
      # SIGPIPE and `pipefail` then takes the killed producer's status — the
      # repo-wide correction in #556.
      #
      # REPORTED AND NOT FATAL, unlike the two above. A form is what this SHOULD
      # find, but its absence is only evidence: an upstream template change
      # would look identical to a broken sign-in from out here, and the two
      # failures that are unambiguous are already fatal above. Saying it out
      # loud keeps it from becoming a silence.
      elif ! grep -qi '<form' <<<"$login_page"; then
        echo "the login page at ${login_url} answered with a page that carries no form."
        echo "  it is HTML and names no error, so this is not the login-version outage."
        echo "  title: ${login_title:-<none>}"
        echo "  text:  ${login_text:0:400}"
      else
        echo "the login page a browser is sent to renders a form"
      fi ;;
  esac
  rm -f "$login_jar"

  # ---- the grant mail's link: registration with the address filled in ----
  #
  # WORKPLAN 0095 T6 (the owner, 2026-10-29). The grant mail links the sign-in
  # page with the granted address after `#`, and its "Create your account"
  # sends the browser to the provider with three standard parameters on top of
  # the usual ones: `prompt=create`, `login_hint` and `ui_locales`. This asks
  # the provider exactly that, as a browser would, with an address nobody
  # owns, and reads the page it renders. Nothing is submitted, so nothing is
  # created; the provider logs the unknown hint at info, as it will for every
  # person the button is for.
  #
  # TWO RIGHT ANSWERS, SET BY THE LOGIN POLICY. Zitadel's login v1 fills in
  # the address only where registration offers no outside provider
  # (`renderRegisterOption`, register_option_handler.go at v4.20.0): live,
  # which refuses every IDP_* key. Where Google is on the policy (OTA, E2E
  # (managed)) it shows its "how do you want to register" page first, and the
  # field comes up empty after it. So the policy says which page is right, and
  # either page proves `prompt=create` still opens registration. A provider
  # upgrade that drops it lands on the sign-in form instead, and fails here.
  #
  # Its own jar and its own challenge: a second authorization request, bound
  # to its own user-agent cookie, exactly as the block above explains.
  reg_hint='smoke-register@example.test'
  reg_verifier="$(openssl rand -hex 32)"
  reg_challenge="$(printf '%s' "$reg_verifier" | openssl dgst -binary -sha256 | openssl base64 | tr '+/' '-_' | tr -d '=\n')"
  reg_jar="$(mktemp)"
  read_retrying curl -sS "${IDP_RESOLVE[@]}" -m 15 -o /dev/null -D - -c "$reg_jar" -w '\n%{http_code}' \
    "${STACK_ISSUER%/}/oauth/v2/authorize?client_id=${IDP_CLIENT_ID}&redirect_uri=${IDP_REDIRECT}&response_type=code&scope=openid%20email&code_challenge=${reg_challenge}&code_challenge_method=S256&prompt=create&login_hint=smoke-register%40example.test&ui_locales=en"
  reg_loc="$(tr -d '\r' <<<"${CURL_OUT%$'\n'*}" | sed -n 's/^[Ll]ocation: //p' | awk 'NR==1')"
  # The page is asked, and judged, only where there is one to ask: with no
  # Location there is nothing to load, and the gate carries on to its next
  # section with this failure on its list, as every other block here does.
  case "$reg_loc" in
    '')
      echo "the provider sent a registration request nowhere — no Location on the authorization request."
      fail_at ;;
    *)
      reg_url="$reg_loc"
      case "$reg_url" in http*) ;; *) reg_url="${STACK_ISSUER%/}${reg_loc}" ;; esac
      read_retrying curl -sS "${IDP_RESOLVE[@]}" -m 15 -b "$reg_jar" -c "$reg_jar" -w '\n%{http_code}' "$reg_url"
      reg_page="${CURL_OUT%$'\n'*}"
      reg_code="${CURL_OUT##*$'\n'}"
      # Outside providers on the policy people resolve, as the Google count
      # above reads it: allowed, and at least one linked. A policy that cannot
      # be read (idp_api answers nothing then) is said to be unreadable, not
      # taken for either answer.
      reg_policy="$(idp_api GET /management/v1/policies/login || true)"
      reg_outside="$(jq -r 'if (.policy.allowExternalIdp == true) and (([.policy.idps[]?] | length) > 0) then "yes" else "no" end' <<<"$reg_policy" 2>/dev/null || true)"
      reg_outside="${reg_outside:-unreadable}"
      if [ "$reg_code" != "200" ]; then
        echo "the registration page answered HTTP ${reg_code} at ${reg_url}: ${reg_page:0:200}"
        fail_at
      elif grep -qE "<input[^>]*id=\"email\"[^>]*value=\"${reg_hint}\"" <<<"$reg_page"; then
        if [ "$reg_outside" = "yes" ]; then
          echo "the grant link's registration page has the address filled in, although the policy offers outside providers"
        else
          echo "the grant link's registration page has the address filled in"
        fi
      elif grep -q 'name="usernamepassword"' <<<"$reg_page" && [ "$reg_outside" = "yes" ]; then
        echo "the grant link opens registration: the provider asks how to register first, as it does with outside providers on the policy (the address is filled in only without them)"
      elif grep -q 'name="usernamepassword"' <<<"$reg_page" && [ "$reg_outside" = "unreadable" ]; then
        echo "the grant link opens registration: the provider asks how to register first (the login policy could not be read, so whether outside providers are on it is unchecked)"
      elif grep -q 'name="usernamepassword"' <<<"$reg_page"; then
        echo "the grant link opens the provider's 'how do you want to register' page, but the policy offers no outside provider."
        echo "  Zitadel's login v1 skips that page, and fills in the address, only when it offers none;"
        echo "  a person granted access would meet an empty address field here."
        fail_at
      elif grep -q 'id="email"' <<<"$reg_page"; then
        echo "the grant link opens the registration form, but without the address in it."
        echo "  the provider no longer takes login_hint into its registration form: a person granted access"
        echo "  types their address again, which is what workplan 0095 T6 ended."
        fail_at
      else
        reg_text="$(tr '\n' ' ' <<<"$reg_page" | sed 's/.*<body[^>]*>//; s/<[^>]*>/ /g; s/  */ /g; s/^ *//')"
        echo "the grant link does not open registration: prompt=create led to a page with no registration form."
        echo "  text: ${reg_text:0:400}"
        fail_at
      fi ;;
  esac
  rm -f "$reg_jar"

  # ---------- the form that founds an organisation, which nobody is served ----------
  #
  # FROM THE OUTSIDE, as a stranger would ask (workplan 0135 T1). Upstream serves
  # `/ui/login/register/org` to anybody who can load the sign-in page, and an
  # organisation's founder can make an account whose address the provider calls
  # verified, which is what Ownpace binds a grant to. setup-zitadel.sh closes it
  # and reads the setting back; this asks the page itself, which answers 404 once
  # the restriction holds.
  #
  # A 502 from the front is not that 404, nor the page: it is asked again
  # (#263, #264). No answer at all reads `000`, as it always did.
  read_retrying curl -sS "${IDP_RESOLVE[@]}" -m 15 -o /dev/null -w '%{http_code}' \
    "${STACK_ISSUER%/}/ui/login/register/org"
  org_form_code="$CURL_OUT"
  if [ "$org_form_code" = "404" ]; then
    echo "the form that founds an organisation is not served (404)"
  else
    echo "the form that founds an organisation answered HTTP ${org_form_code:-nothing} at ${STACK_ISSUER%/}/ui/login/register/org"
    echo "  anybody who can load the sign-in page can found an organisation of their own there,"
    echo "  and make an account whose address the provider calls verified."
    echo "  setup-zitadel.sh sets disallowPublicOrgRegistration: it has not run here, or it did not take."
    fail_at
  fi

  # FINALISING AN AUTH REQUEST AGAINST A SESSION NEEDS `IAM_LOGIN_CLIENT`, which
  # is the role Zitadel's own login UI holds — so this is the provider's normal
  # mechanism, not a way round it. Without it CreateCallback answers
  # `No matching permissions found (AUTH-AWfge)`.
  #
  # It is added to the PROVISIONING user and taken off again, rather than given
  # to a machine user of the gate's own — one credential under
  # setup-zitadel.sh's rotation policy instead of a second standing account
  # with the right to impersonate. A crash can leave the role behind; the
  # grant below says so out loud when it finds it already present, and
  # removes nothing it did not add.
  IDP_SETUP_USER="$(idp_api GET /auth/v1/users/me | jq -r '.user.id // empty')"
  IDP_ROLES_BEFORE="$(idp_api POST /admin/v1/members/_search '{}' \
    | jq -c --arg u "$IDP_SETUP_USER" '[.result[]? | select(.userId==$u) | .roles[]?]')"
  if ! jq -e 'index("IAM_LOGIN_CLIENT")' >/dev/null <<<"${IDP_ROLES_BEFORE:-[]}"; then
    idp_api PUT "/admin/v1/members/${IDP_SETUP_USER}" \
      "$(jq -nc --argjson r "${IDP_ROLES_BEFORE:-[]}" '{roles:($r + ["IAM_LOGIN_CLIENT"] | unique)}')" >/dev/null \
      && IDP_ROLE_ADDED=1
  else
    # Already there before this run granted anything: a crashed run's leftover,
    # or an operator's own choice — indistinguishable from here. Said, not
    # swept: contrast the humans above, which are unambiguously ours.
    echo "IAM_LOGIN_CLIENT was already on the provisioning user before this run granted it" >&2
  fi
  # ONE TRAP, BOTH JOBS. There is already an EXIT trap above for the runner
  # watcher, and `trap … EXIT` REPLACES the handler rather than adding to it —
  # so a second one here silently leaks that process for the rest of the run.
  # Caught by looking, not by it going wrong, which is the cheaper way round.
  trap 'idp_take_back; kill "$WATCHER_PID" 2>/dev/null || true; kill "$MEM_PID" 2>/dev/null || true; keep_worker_log; end_stream' EXIT

  # ---- the client this gate signs in with ----
  #
  # NOT "Ownpace Web", AND THAT NEEDS SAYING because it looks like an oversight.
  #
  # `sign_in_as` finalises an authorization request with /v2/sessions and
  # CreateCallback — the only way a script completes a sign-in without driving a
  # login form. That API finalises `V2_`-prefixed authorization requests and no
  # others: `LinkSessionToAuthRequest` loads a write model keyed on `V2_<id>`,
  # and a login v1 request, whose id is a bare number, is
  # `Errors.AuthRequest.NotExisting` to it.
  #
  # WHICH KIND THE AUTHORIZE ENDPOINT MAKES IS THE CLIENT'S PROPERTY —
  # instance-wide `loginV2.required`, or failing that the application's own
  # `loginVersion`. "Ownpace Web" is now pinned to v1, because v1 is the login
  # UI this stack actually serves and a human sent to v2 gets a JSON 404
  # (#566). So one client cannot both carry the humans and be finalised by the
  # session API, and the gate stops trying to make it.
  #
  # E2E (managed) #80 is what this costs when it is left implicit: the moment
  # the instance flag was turned off, every sign-in here returned "the provider
  # started no authorization request" and the whole run failed on an unrelated
  # sentence. Nothing had said the gate depended on that flag.
  #
  # A THROWAWAY, not a second permanent application — the reason the smoke's
  # people are throwaways. A standing test client on a real deployment is a
  # credential nobody is rotating. Same project, so JWT_AUDIENCE still matches
  # and the API accepts its tokens exactly as it accepts the web app's.
  idp_sweep_leftover_clients || fail_at
  smoke_app="$(idp_api POST "/management/v1/projects/${IDP_PROJECT}/apps/oidc" "$(jq -nc \
    --arg n "$IDP_SMOKE_APP_NAME" --arg r "$IDP_REDIRECT" --argjson dm "$IDP_DEV_MODE" \
    '{name:$n,
      redirectUris:[$r],
      responseTypes:["OIDC_RESPONSE_TYPE_CODE"],
      grantTypes:["OIDC_GRANT_TYPE_AUTHORIZATION_CODE"],
      appType:"OIDC_APP_TYPE_USER_AGENT",
      authMethodType:"OIDC_AUTH_METHOD_TYPE_NONE",
      accessTokenType:"OIDC_TOKEN_TYPE_JWT",
      idTokenUserinfoAssertion:true,
      loginVersion:{loginV2:{}},
      devMode:$dm}')")" || true
  IDP_SIGNIN_APP="$(jq -r '.appId // empty' <<<"${smoke_app:-}" 2>/dev/null || true)"
  IDP_SIGNIN_CLIENT="$(jq -r '.clientId // empty' <<<"${smoke_app:-}" 2>/dev/null || true)"
  if [ -z "$IDP_SIGNIN_CLIENT" ]; then
    echo "could not create ${IDP_SMOKE_APP_NAME}, the client this gate signs in with: ${smoke_app:0:200}"
    fail_at
  else
    echo "signing in through ${IDP_SMOKE_APP_NAME} (login v2), not the humans' client (login v1)"
  fi

  # ---------- the policy the HUMANS' login is decided by ----------
  #
  # WHY THIS EXISTS, and it is the line above that makes it necessary. This gate
  # signs in through a client pinned to login v2, deliberately, because
  # `/v2/sessions` + CreateCallback finalises V2_ authorization requests only.
  # A person gets login v1 — `/ui/login/login?authRequestID=<a bare number>` —
  # and the two evaluate the login policy differently.
  #
  # On 2026-08-31 nobody could sign in to the OTA instance for six days. An
  # older `setup-zitadel.sh` had minted a custom ORGANISATION login policy from
  # a three-field body, leaving the five Duration fields at their proto3 default
  # of zero. A `passwordCheckLifetime` of 0 means a password check is valid for
  # no time at all: v1 verified the password, found the verification already
  # stale, and rendered the password step again — 200, the same page, no error.
  # A wrong password still said so, because that path returns first.
  #
  # THIS GATE WAS GREEN THROUGHOUT. Not by bad luck: it walks the door the bug
  # was not on. Driving the v1 UI here would be the complete answer and is not
  # what this block is; what it does is pin the POLICY that decides v1, which is
  # deterministic, costs one call, and fails on the exact state that locked
  # everybody out.
  #
  # `isDefault` matters as much as the number. A custom org policy shadows the
  # instance one wholesale — its lifetimes AND the IdP list `configure_idp`
  # writes — so a healthy instance policy proves nothing while something sits in
  # front of it. That is not hypothetical; it is what happened.
  login_policy="$(idp_api GET /management/v1/policies/login 2>/dev/null || true)"
  if [ -z "$login_policy" ]; then
    echo "the login policy people are decided by: could not read it from the provider"
    fail_at
  else
    policy_default="$(jq -r '.policy.isDefault // false' <<<"$login_policy" 2>/dev/null || echo false)"
    # protojson omits a Duration holding its default, so absent and zero are the
    # same answer here and `// "0s"` collapses them onto it.
    policy_life="$(jq -r '(.policy.passwordCheckLifetime // "0s")' <<<"$login_policy" 2>/dev/null || echo 0s)"
    policy_secs="$(jq -rn --arg d "$policy_life" '($d | sub("s$";"") | tonumber? // 0)' 2>/dev/null || echo 0)"
    if [ "$policy_default" != "true" ]; then
      echo "the login policy people are decided by: the organisation carries one of its OWN"
      echo "    It shadows the instance policy wholesale — the sign-in lifetimes, and the"
      echo "    providers configure_idp put buttons on. Reset it:"
      echo "      curl -sS -X DELETE ${STACK_ISSUER%/}/management/v1/policies/login -H \"Authorization: Bearer \$PAT\""
      echo "    then re-run ./deploy/compose/setup-zitadel.sh, which no longer creates one."
      fail_at
    elif [ "${policy_secs%%.*}" -le 0 ] 2>/dev/null; then
      echo "the login policy people are decided by: passwordCheckLifetime is ${policy_life}"
      echo "    A password check valid for no time is a check that is never valid: the right"
      echo "    password returns 200 to the same sign-in page, with no error, for everybody."
      echo "    This gate signs in through login v2 and would not notice. A person would."
      fail_at
    else
      echo "the login policy people are decided by: instance default, password check ${policy_life}"
    fi
  fi

  IDP_PW='Smoke-Person!42'
  OP_EMAIL="smoke-operator-$$@smoke.local"
  read -r VERIFY_SUBJECT VERIFY_TOKEN <<<"$(sign_in_as "smoke-verify-$$@smoke.local" "$IDP_PW")" || true
  read -r APPLY_SUBJECT APPLY_TOKEN   <<<"$(sign_in_as "smoke-apply-$$@smoke.local" "$IDP_PW")" || true
  # THE DEMO OWNER, SIGNED IN A SECOND TIME, for the section that signs out
  # (*signing in by the cookie*). A sign-out ends its token at the API, and the
  # token above is the one every other section asks with.
  read -r _ CK_TOKEN                  <<<"$(sign_in_as "smoke-apply-$$@smoke.local" "$IDP_PW" again)" || true
  read -r INV_SUB INV_TOKEN           <<<"$(sign_in_as "$INV_EMAIL" "$IDP_PW")" || true
  # THE FOURTH PERSON, and the only one who is nobody's member. Created here
  # rather than beside the assertion that uses them, a thousand lines below, so
  # they join the same capture loop and the same sweep as everyone else — the
  # take-back this gate promises is by construction, not by remembering.
  read -r OP_SUBJECT OP_TOKEN         <<<"$(sign_in_as "$OP_EMAIL" "$IDP_PW")" || true

  # THE ARRAY IS FILLED HERE, IN THE PARENT SHELL — never inside sign_in_as.
  # That function runs in a command substitution, and an append made there
  # dies with the subshell. That exact append is how the take-back iterated an
  # empty array for six straight runs while `|| true` kept it quiet — the
  # sweep's first live run (E2E managed #68) found all eighteen people, three
  # per run since sign-in was built. Same class as the fail=1 a subshell
  # swallowed in run #60. A person created but never handed back — sign_in_as
  # failing after its create — still leaks, and the sweep at the next run's
  # start is the backstop for exactly that window.
  for subject_id in "${VERIFY_SUBJECT:-}" "${APPLY_SUBJECT:-}" "${INV_SUB:-}" "${OP_SUBJECT:-}"; do
    [ -n "$subject_id" ] || continue
    IDP_USERS+=("$subject_id")
  done

  for t in "the verify half:$VERIFY_TOKEN" "the apply half:$APPLY_TOKEN" "the invitee:$INV_TOKEN"; do
    assert_looks_like_a_jwt "${t%%:*}'s token" "${t#*:}" || true
  done

  # A REAL SUBJECT NEEDS A REAL MEMBERSHIP. The token proves who signed in; the
  # `tenant_member` row is what says they belong here, and `authenticate` reads
  # the ROLE from that row and never from the token (0020 T1). One tenant each,
  # so `resolveTenant` has a single membership to resolve and no call site needs
  # a tenant header.
  if [ -n "${VERIFY_TOKEN:-}" ]; then
    q "INSERT INTO tenant_member (tenant_id, user_id, email, role, status, invited_at, joined_at)
       VALUES ('${VERIFY_TENANT}', '${VERIFY_SUBJECT}', 'smoke-verify-$$@smoke.local', 'owner', 'active', now(), now())
       ON CONFLICT DO NOTHING" >/dev/null
  fi
  if [ -n "${APPLY_TOKEN:-}" ]; then
    q "INSERT INTO tenant_member (tenant_id, user_id, email, role, status, invited_at, joined_at)
       VALUES ('${APPLY_TENANT}', '${APPLY_SUBJECT}', 'smoke-apply-$$@smoke.local', 'owner', 'active', now(), now())
       ON CONFLICT DO NOTHING" >/dev/null
  fi
  echo "signed in: verify=${VERIFY_SUBJECT:-<none>}  apply=${APPLY_SUBJECT:-<none>}  invitee=${INV_SUB:-<none>}"

  # ---------- and the memberships from every run before this one ----------
  #
  # THE TAKE-BACK STOPPED AT THE PROVIDER. `idp_take_back` deletes the people
  # and the throwaway client, and the invitee's membership is removed where it
  # is made — but the two rows above were never removed by anything. One owner
  # per demo tenant, per night, for ever.
  #
  # Found by the owner on 2026-08-31, reading the support screen this gate now
  # also exercises: "Demo Tenant A — Acme Families has 31 probe owner users...
  # a bit much!?" Thirty-one nights.
  #
  # Exactly the shape of run #68, where eighteen abandoned people were found at
  # the PROVIDER — that leak was fixed on the provider side and our own database
  # was never looked at. The lesson costs nothing the second time only if it is
  # applied on both sides.
  #
  # SWEPT BEFORE THIS RUN'S OWN ROWS ARE WRITTEN would be wrong — they are
  # written above, and this runs after. So it removes every `@smoke.local`
  # membership that is NOT this run's, keyed on the pid the emails carry. A
  # membership belonging to a person the provider no longer has is residue by
  # definition.
  swept="$(q "DELETE FROM tenant_member
              WHERE email LIKE '%@smoke.local'
                AND email NOT LIKE '%-$$@smoke.local'
              RETURNING 1" | grep -c 1 || true)"
  echo "swept ${swept:-0} membership(s) left behind by earlier runs"
fi

# ---------- signing in by the cookie, as a browser does (workplan 0158 T2; 0179 T9) ----------
#
# EVERY OTHER SECTION SIGNS IN BY HEADER, AND NO BROWSER DOES. Since
# v0.2.0-alpha.40 the web app hands its token to `POST /api/session` once, and
# from then on the browser sends a cookie no script can read. `http` above goes
# on sending `Authorization: Bearer`, which the API reads first, so a stack on
# which nobody could sign in with a browser passed this gate. This does what
# the browser does, with a sign-in of the demo owner that is this section's
# own (`CK_TOKEN`), because it ends with a sign-out:
#
#  1. hands the token over, and reads the cookie it is answered: `__Host-`,
#     HttpOnly, Secure, SameSite=Lax, on `/`, with no Domain;
#  2. asks who is signed in, with the cookie alone;
#  3. adds a person as another site's page would try to, once as a browser that
#     says where a request comes from (`Sec-Fetch-Site`) and once as one that
#     names only its `Origin`. Both are refused, and nobody is added;
#  4. adds the same person from the app's own page, which is let through;
#  5. signs out, as the browser does, and asks again: nobody is signed in;
#  6. shows the token again, as somebody who kept a copy of it would, on the
#     cookie and on a header: the sign-out ended it at the API, and both are
#     refused by its own code. The demo owner's other sign-in, which nobody
#     signed out of, goes on (workplan 0158, 2026-12-25).
#
# THROUGH THE WEB'S ADDRESS, since that is where a browser asks: the web
# container's nginx has to pass the cookie and those two headers on.
#
# NEITHER THE TOKEN NOR THE COOKIE IS PRINTED, nor on a command line of these
# requests: curl reads both on its standard input. A failure says codes and
# attribute names. The address the sign-out answers with is not said either,
# because it carries the token (`id_token_hint`).
#
# The person is this run's own, and is taken back by name, an earlier run's
# first.
note "signing in by the cookie, as a browser does (0158 T2)"

CK_PERSON="Smoke run: signed in by the cookie"
CK_OWN="Sec-Fetch-Site: same-origin"
# What the browser holds for the app, `name=value`, or nothing.
CK_HELD=""
CK_CODE=""
CK_BODY=""
CK_SET=""

# ck_ask <method> <path> <header that says where from> [json] [whose page asks]
# — one request through the web, with the cookie the browser holds. Sets
# CK_CODE, CK_BODY and CK_SET, the answer's Set-Cookie, and does with that what
# a browser does: it keeps the cookie, or, set with Max-Age=0, drops the one it
# holds by that name.
ck_ask() {
  local out
  CK_SET=""
  out="$(
    {
      [ -z "$CK_HELD" ] || printf 'header = "Cookie: %s"\n' "$CK_HELD"
      [ -z "${4:-}" ] || printf 'header = "Content-Type: application/json"\ndata = "%s"\n' "$(sed 's/[\\"]/\\&/g' <<<"$4")"
      [ -z "${5:-}" ] || printf 'header = "X-Ownpace-Signed-In-As: %s"\n' "$5"
    } | curl -sS -m 30 -X "$1" -H "$3" -D - -w '\n%{http_code}' -K - "$WEB$2"
  )" || true
  CK_CODE="${out##*$'\n'}"
  out="${out%$'\n'*}"
  out="${out//$'\r'/}"
  CK_BODY="${out##*$'\n'}"
  CK_SET="$(sed -n 's/^[Ss][Ee][Tt]-[Cc][Oo][Oo][Kk][Ii][Ee]: *//p' <<<"$out")"
  [ -n "$CK_SET" ] || return 0
  if ! grep -qiE '; *Max-Age=0 *(;|$)' <<<"$CK_SET"; then
    CK_HELD="${CK_SET%%;*}"
  elif [ "${CK_SET%%=*}" = "${CK_HELD%%=*}" ]; then
    CK_HELD=""
  fi
}

# ck_said — the last answer as "HTTP <code> <error code>", never its body.
ck_said() {
  local why
  why="$(jq -r '.error? | strings' <<<"$CK_BODY" 2>/dev/null || true)"
  printf 'HTTP %s%s' "$CK_CODE" "${why:+ $why}"
}

# ck_lacks — which of the attributes that keep it out of reach the last cookie
# came without; nothing when it has them all.
ck_lacks() {
  local want lacks=""
  [ "${CK_SET#__Host-}" != "$CK_SET" ] || lacks=" the-__Host-prefix"
  for want in HttpOnly Secure SameSite=Lax Path=/; do
    grep -qiE "; *${want} *(;|\$)" <<<"$CK_SET" || lacks="$lacks $want"
  done
  ! grep -qiE '; *Domain=' <<<"$CK_SET" || lacks="$lacks one-host-alone"
  printf '%s' "$lacks"
}

# ck_added — how many people of this section's name there are, asked of the
# database: a refusal that had added one all the same would not say so.
ck_added() { q "SELECT count(*) FROM person WHERE tenant_id = '${APPLY_TENANT}' AND display_name = '${CK_PERSON}'"; }

# ck_take_back — the people of this section's name, by header, so that a cookie
# that does not work leaves nobody behind.
ck_take_back() {
  local id code
  for id in $(q "SELECT id FROM person WHERE tenant_id = '${APPLY_TENANT}' AND display_name = '${CK_PERSON}'"); do
    read -r code _ <<<"$(http DELETE "$API/api/people/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back person $id answered $code"; return 1 ;; esac
  done
  return 0
}

if ! looks_like_a_jwt "${APPLY_TOKEN:-}" || ! looks_like_a_jwt "${CK_TOKEN:-}"; then
  echo "the sign-in above gave no token, or no second one of this section's own, so there is none to hand over"
  fail_at "signing in by the cookie was not tried: there was no token to hand over"
elif [ "$CK_TOKEN" = "$APPLY_TOKEN" ]; then
  # Signing out would end the token every later section asks with.
  echo "the second sign-in gave the first one's token again"
  fail_at "signing in by the cookie was not tried: this section has no sign-in of its own to sign out of"
elif ! ck_take_back; then
  fail_at "an earlier run's person, added with the cookie, could not be taken back"
else
  # 1. THE TOKEN, ONCE.
  ck_ask POST /api/session "$CK_OWN" "{\"token\":\"${CK_TOKEN}\"}"
  if [ "$CK_CODE" != "204" ] || [ -z "$CK_HELD" ]; then
    if [ -n "$CK_HELD" ]; then ck_kept="a cookie"; else ck_kept="no cookie"; fi
    echo "handing the token over answered $(ck_said), and the browser holds ${ck_kept}"
    fail_at "the token handed to /api/session did not become a cookie, so nobody signs in with a browser"
  fi
fi

if [ -n "$CK_HELD" ]; then
  ck_without="$(ck_lacks)"
  if [ -z "$ck_without" ]; then
    echo "the token was handed over once and answered with a cookie: __Host-, HttpOnly, Secure, SameSite=Lax, on /, for this host alone"
  else
    echo "the sign-in cookie came without:${ck_without}"
    fail_at "the sign-in cookie came without:${ck_without}"
  fi

  # 2. WHO IS SIGNED IN, with the cookie alone.
  ck_ask GET /api/me "$CK_OWN"
  ck_who="$(jq -r '.userId? | strings' <<<"$CK_BODY" 2>/dev/null || true)"
  if [ "$CK_CODE" = "200" ] && [ "$ck_who" = "$APPLY_SUBJECT" ]; then
    echo "the cookie alone signs the demo owner in"
  else
    [ "$CK_CODE" != "200" ] || ck_who=", for another person"
    echo "GET /api/me with the cookie alone answered $(ck_said)${ck_who}"
    fail_at "the sign-in cookie alone does not sign the demo owner in"
  fi

  # 3. ANOTHER SITE'S PAGE, WITH THE BROWSER'S COOKIE. A browser sends a Lax
  # cookie with no such request; this sends it all the same, because the
  # refusal is there for the day one does.
  for ck_from in "Sec-Fetch-Site: cross-site" "Origin: https://elsewhere.example"; do
    ck_ask POST /api/people "$ck_from" "{\"displayName\":\"${CK_PERSON}\"}"
    ck_now="$(ck_added)"
    if [ "$(ck_said)" = "HTTP 403 cross_site" ] && [ "$ck_now" = "0" ]; then
      echo "another site's change is refused by its ${ck_from%%:*} ($(ck_said)), and nothing was written"
    else
      echo "another site's change, by its ${ck_from%%:*}, answered $(ck_said), with ${ck_now:-?} added"
      fail_at "a change another site sent with the sign-in cookie was not refused, or was made all the same"
      ck_take_back || true
    fi
  done

  # 4. A PAGE SOMEBODY ELSE OPENED (0099). The cookie is every tab's, so a page
  # says whose it is, and one that was left open is refused once another person
  # has signed in. Through the web, because the header is one of ours: a proxy
  # that dropped it would have the API serve that page as whoever signed in last.
  ck_ask POST /api/people "$CK_OWN" "{\"displayName\":\"${CK_PERSON}\"}" somebody-else
  ck_now="$(ck_added)"
  if [ "$(ck_said)" = "HTTP 409 somebody_else_signed_in" ] && [ "$ck_now" = "0" ]; then
    echo "a change from a page somebody else opened is refused ($(ck_said)), and nothing was written"
  else
    echo "a change from a page somebody else opened answered $(ck_said), with ${ck_now:-?} added"
    fail_at "a change from a page somebody else opened was not refused, or was made all the same"
    ck_take_back || true
  fi

  # 5. THE APP'S OWN PAGE, opened by the person who is signed in.
  ck_ask POST /api/people "$CK_OWN" "{\"displayName\":\"${CK_PERSON}\"}" "$APPLY_SUBJECT"
  ck_now="$(ck_added)"
  if [ "$CK_CODE" = "201" ] && [ "$ck_now" = "1" ]; then
    echo "the same change from the app's own page is let through, and made"
  else
    echo "the same change from the app's own page answered $(ck_said), with ${ck_now:-?} added"
    fail_at "a change from the app's own page, signed in by the cookie, was not made"
  fi

  # 6. SIGNING OUT, a page the browser goes to. Its address is not followed:
  # it leads to the issuer, which has the token's own session to end.
  ck_was="$CK_HELD"
  ck_ask GET /api/session/end "$CK_OWN"
  ck_without="$(ck_lacks)"
  if [ "$CK_CODE" != "303" ] || [ -n "$CK_HELD" ]; then
    if [ -n "$CK_HELD" ]; then ck_kept="still holds its cookie"; else ck_kept="holds no cookie"; fi
    echo "signing out answered $(ck_said), and the browser ${ck_kept}"
    fail_at "signing out did not end the sign-in in the browser"
  elif [ -n "$ck_without" ]; then
    # A browser throws a `__Host-` cookie away that is not Secure, on / and for
    # one host, one that clears included, and goes on with the one it holds.
    echo "the cookie that signs out came without:${ck_without}"
    fail_at "the cookie that signs out came without:${ck_without}, and a browser can keep the one it holds"
  fi
  ck_ask GET /api/me "$CK_OWN"
  if [ "$(ck_said)" = "HTTP 401 not_signed_in" ]; then
    echo "signing out cleared the cookie, and the next read is nobody ($(ck_said))"
  elif [ -n "$CK_HELD" ] && [ "$(ck_said)" = "HTTP 401 signed_out" ]; then
    # The cookie the browser kept, which failed this section just above, holds
    # a token the sign-out ended at the API: nobody is signed in with it.
    echo "the read after it answered $(ck_said): the browser kept its cookie, and the token in it is ended"
  else
    echo "the read after it answered $(ck_said)"
    fail_at "a browser that signed out is still signed in"
  fi

  # 7. THE TOKEN ITSELF, SHOWN AGAIN. The browser dropped its cookie; somebody
  # who kept a copy of the token did not. The sign-out ended it at the API, so
  # it is refused on the cookie and on a header alike, by its own code.
  CK_HELD="$ck_was"
  ck_ask GET /api/me "$CK_OWN"
  CK_HELD=""
  read -r ck_code ck_rest <<<"$(http GET "$WEB/api/me" "$CK_TOKEN")"
  ck_why="$(jq -r '.error? | strings' <<<"$ck_rest" 2>/dev/null || true)"
  if [ "$(ck_said)" = "HTTP 401 signed_out" ] && [ "${ck_code} ${ck_why}" = "401 signed_out" ]; then
    echo "the token that was signed out is refused when it is shown again, on the cookie and on a header (HTTP 401 signed_out)"
  else
    echo "the signed-out token, shown again, answered $(ck_said) on the cookie and HTTP ${ck_code:-?} ${ck_why} on a header"
    fail_at "a token is still a sign-in after its person signed out"
  fi
  # AND NO OTHER SIGN-IN ENDED WITH IT: the demo owner's first token, which
  # nobody signed out of and every later section asks with.
  read -r ck_code _ <<<"$(http GET "$WEB/api/me" "$APPLY_TOKEN")"
  if [ "$ck_code" = "200" ]; then
    echo "and the same person's other sign-in, which nobody signed out of, goes on"
  else
    echo "the same person's other sign-in answered HTTP ${ck_code:-?} after the sign-out"
    fail_at "signing out ended a sign-in that nobody signed out of"
  fi
fi
CK_HELD=""

if ! ck_take_back || [ "$(ck_added)" != "0" ]; then
  fail_at "the person this run added with the cookie could not be taken back"
fi

# ---------- PREPARE: give BOTH halves something this run can account for ----------
#
# THIS USED TO SIT BELOW THE VERIFY HALF, and that placement is what E2E
# (managed) #166 and #167 were. The verify measured a target no pass in the job
# had written to, and the sync that would have filled it ran five seconds
# later, inside this block. #167 timed it: VERIFY (dav) failed at 06:50:53,
# the enqueue went out at 06:50:58, and an eligible item existed by 06:51:02 —
# four seconds. Nothing was broken; the gate simply asked before it told.
#
# Moving it up is not only about the wait. The dav source carries FIXED demo
# fixtures whose ledger rows are `tombstoned`, and `classifyKnownItem` refuses
# for ever to re-create a tombstoned natural key — deliberately, since it
# cannot tell a change of mind from an erasure request. On 2026-09-09 the demo
# stack held task|tombstoned|2: BOTH fixed task fixtures, spent by this gate's
# own picker back when FIXTURE_RE named only event, contact and file. Those two
# will never copy again, so a verify that has only the fixed set to look at
# reports the tasks domain as source=2 target=0 for ever, however long it
# waits, and no sync-before-verify would have changed it.
#
# What DOES change it is the thing this phase already does for the apply half:
# `--fresh` mints natural keys the ledger has never seen, which is the one kind
# no tombstone can already own. Run it first, and the verify measures items
# THIS run seeded and THIS run copied — the strongest evidence the gate can
# offer, and immune to whatever earlier runs spent.
#
# The tombstones stay. The balance section keeps them on purpose ("1
# tombstone(s) kept deliberately") and the apply half refuses to retract an
# applied deletion, because a receipt pointing at an item claiming no deletion
# was ever reported is a falsified record. A spent fixture is replaced, never
# un-spent.

# `target_ref` is `jsonb NOT NULL DEFAULT '{}'` (schema-pg.ts), so the
# `target_ref IS NOT NULL` this used to say was true of every row ever written
# — a predicate that read like "and it landed somewhere on the target" and
# filtered nothing. The ledger stores the handle as `{"id": "..."}`, so that is
# what has to be non-empty.
# ELIGIBILITY MIRRORS THE PRODUCT'S OWN GATE, which is `copied` OR `updated`
# — see `ownershipCheck` in packages/core/src/apply-deletion.ts, whose comment
# insists the same list be an equality rather than an approximation.
#
# It asked for `copied` alone until run #18, and that is how the gate came to
# print an eligible item inside its own diagnosis and then declare there was
# none: `file|updated|1|1` — one updated file, with a target_ref id, which the
# apply path would have accepted. `updated` means WE wrote over a copy we had
# written before; `copied` means we created it. Both are ours to remove. Only
# `adopted` is not, and the product refuses that one for a reason worth keeping
# separate: those bytes were the account owner's before we arrived.
#
# `smoke-managed-verdict.unit.test.ts` reads that function and fails if these
# two lists ever stop agreeing, in either direction.
# WHICH item, and why it must be a DISPOSABLE one.
#
# The apply half really deletes what it selects, and deliberately does NOT undo
# it: the cleanup below retracts the fabricated evidence only when the deletion
# was NOT applied, because retracting an applied one would leave a receipt
# pointing at an item claiming no deletion was ever reported -- a falsified
# record. The deleted key is then TOMBSTONED, and classifyKnownItem refuses
# forever to re-create a tombstoned natural key (it cannot tell a change of mind
# from an erasure request).
#
# So every run permanently consumed one item, and `ORDER BY natural_key_hash`
# meant that item was whichever FIXED demo fixture sorted first. Observed live
# 2026-08-20 across three runs of one stack: four tombstones, and the DAV verify
# degrading 66/66 -> 65/66 files and 3/3 -> 1/3 calendar until it FAILED. The
# gate was poisoning the fixtures its own other half measures, and no re-seed
# could repair it, because the keys were tombstoned.
#
# This is fixture exhaustion, the same class of failure as E2E (managed) #20 --
# and `seed-demo-dav-content.sh --fresh` was built by that fix precisely to mint
# keys NO TOMBSTONE CAN ALREADY OWN. So: prefer an item that came from a
# `--fresh` seed. Fixed fixtures are `openmig-demo-<type>-<n>.<ext>`; fresh ones
# carry a tag between the type and the index, so "digits immediately followed by
# the extension" identifies exactly the fixtures and nothing else.
#
# AND A RECORDED VERSION (workplan 0149 T3). A removal without one is refused
# (`version_unknown`, the owner's D1): there is no way to tell whether somebody
# changed the copy. Picking such a row would make the apply half prove a
# refusal instead of a removal, and a refused receipt passes this gate (the
# verdict below accepts `refused`). So eligibility asks for the version too.
ELIGIBLE="status IN ('copied','updated') AND coalesce(target_ref->>'id','') <> '' AND target_version IS NOT NULL"
#
# `task` JOINED THAT LIST ON 2026-09-09, and its absence was an oversight with a
# permanent cost. This regex was written on 2026-08-20; the task domain seeded
# its first fixture on 2026-09-03 (0113 T7), and nobody widened the alternation
# — so `openmig-demo-task-1.ics` and `-2.ics` were fixed demo fixtures that this
# picker considered disposable. The apply half tombstones what it picks, and
# `classifyKnownItem` never re-creates a tombstoned key, so the two seeded tasks
# were exactly two runs from being gone for good and unrecoverable by re-seeding
# — the run-#20 pathology, reopened by the one domain added after the fix.
# Latent until now because nothing had copied them before the picker ran; the
# sync above copies them every run, which is what turns a latent hole into a
# fixture spent per run. Fresh keys carry a tag where the digits are
# (`openmig-demo-task-smoke-...-1.ics`), so they stay disposable and the apply
# half still has something to spend.
FIXTURE_RE="openmig-demo-(event|contact|file|task)-[0-9]+[.][a-z]+$"
# Fresh event 1 is the SCHEDULING CANARY (0103 T2), and the byte-check further
# down reads its copy off the target AFTER this half has run — so the apply
# half must never spend it. It did, once: E2E managed #88 applied a real
# deletion to exactly that item (natural-key hash c52e5949…, the canary event)
# four seconds before the read, and the gate reported its own deletion as an
# unproven byte-check. Five other fresh items per seed stay disposable. The
# prepare wait loop polls pick_disposable itself, so wait and pick carry this
# exclusion by construction, not by agreement (the run-#18 lesson).
# Fresh event 3 is the ORGANISER canary (0141 T9 (b)), read off the target the
# same way and after the same half, so it is spared for the same reason.
CANARY_RE="openmig-demo-event-.+-[13][.]ics$"
# Fresh event 4 and contact a are the ADDRESS CANARY (workplan 0168 T8): read
# off the target after the sync, and again after the row is deleted and the
# next pass converges, so the apply half must never spend them either. Nor
# event 5, the past event (the owner, 2026-11-23), read off the target after
# the sync to be the source's bytes.
ADDRESS_RE="openmig-demo-(event-.+-[45][.]ics|contact-.+-a[.]vcf)$"
HREF_EXPR="coalesce(source_ref_href, source_ref->>'href', '')"

pick_disposable() {
  q "SELECT natural_key_hash FROM item WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND $ELIGIBLE AND $HREF_EXPR !~ '$FIXTURE_RE' AND $HREF_EXPR !~ '$CANARY_RE' AND $HREF_EXPR !~ '$ADDRESS_RE' ORDER BY first_seen_at DESC, natural_key_hash LIMIT 1"
}
pick_fixture() {
  q "SELECT natural_key_hash FROM item WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND $ELIGIBLE ORDER BY natural_key_hash LIMIT 1"
}

# A PAID TIER'S PACE FOR THE DEMO ORGANISATIONS (workplan 0157 T2, T4, T6).
#
# On Free a migration runs one pass a day outside the alpha, and *Sync now*
# inside that day answers 409 `free_pace` (0157 T2, T4). The demo organisations
# are billed Free by what they hold. So on a stack outside the alpha, every
# press below is refused once the day's first pass has run. E2E (managed) #238,
# on a stack outside the alpha, seeded a fresh set and pressed. It read
# `free_pace`, then found the task lane, the large file and the canary copied
# NOTHING, because no pass ran. The verify then measured a target this run
# never wrote.
#
# So prepare picks Small for each demo organisation through the Billing page's
# own door (`POST /api/billing/pick`, 0157 T6), at the price that door offers.
# That is what a person who wants *Sync now* at any hour does. A pick stands
# month after month until someone lowers it, so this picks once per stack.
# Every later run reads Small and moves on, so a re-run converges.
#
# The balance section does not take the pick back. Like the demo accounts, it is
# the stack's standing state, and `tier_pick` is append-only for the app
# (managed 0044). Nothing is charged: no invoice is built from it (0109).
#
# During the alpha (`holds` false) every tier already runs at a paid tier's
# pace, and the door refuses a pick. So nothing is asked.
at_a_paid_pace() { # at_a_paid_pace <token> <label>
  local tok="$1" label="$2" r code body holds billed small
  r="$(http GET "$API/api/billing/pick" "$tok")"
  code="${r%% *}"; body="${r#* }"
  holds="$(jq -r '.holds' <<<"$body" 2>/dev/null || true)"
  billed="$(jq -r '.billed.id // empty' <<<"$body" 2>/dev/null || true)"
  # Every answer but these two is a failure: a 200 that cannot be read must not
  # pass as the alpha, nor as a paid tier (hard rule 9).
  if [ "$code" = "200" ] && [ "$holds" = "false" ]; then
    echo "pace ($label): the alpha — every tier runs at a paid tier's pace, so nothing is picked"
    return 0
  fi
  if [ "$code" != "200" ] || [ "$holds" != "true" ] || [ -z "$billed" ]; then
    echo "pace ($label): GET /api/billing/pick -> HTTP $code — ${body:0:200}"
    fail_at "pace ($label): what this organisation is billed, and may pick, could not be read (HTTP $code)"
    return 0
  fi
  if [ "$billed" != "free" ]; then
    echo "pace ($label): billed ${billed} — a paid tier's pace already"
    return 0
  fi
  small="$(jq -r '[.raise[] | select(.id == "small")][0].monthlyEur // empty' <<<"$body" 2>/dev/null)"
  if [ -z "$small" ]; then
    echo "pace ($label): billed Free, and Small is not offered — ${body:0:300}"
    fail_at "pace ($label): billed Free, and the door offers no Small to pick"
    return 0
  fi
  r="$(http POST "$API/api/billing/pick" "$tok" "$(jq -nc --argjson p "$small" '{tierId: "small", priceEur: $p}')")"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" = "200" ] && [ "$(jq -r '.billed.id' <<<"$body" 2>/dev/null)" = "small" ]; then
    echo "pace ($label): picked Small at EUR ${small} a month, counting $(jq -r '.from' <<<"$body") — Sync now is not held to Free's day"
  else
    echo "pace ($label): POST /api/billing/pick -> HTTP $code — ${body:0:300}"
    fail_at "pace ($label): the pick of Small was not taken (HTTP $code), so Sync now stays at Free's one pass a day"
  fi
}

# THE DEMO NEXTCLOUD, AS THIS SCRIPT REACHES IT FROM OUTSIDE THE STACK. Read
# here, before the address changes this run declares, because that section is
# the first to read the target (0168 T8): it reads the target account's own
# address and its copies off it, and a `$NC` set only further down left both
# curling a bare path. The export archive (0148 T9) and the Nextcloud door
# further down use the same `$NC`.
nc_port="$(smoke_env_value NEXTCLOUD_PORT)"
# THE PUBLISH MOVED AND THE CALLER STAYED AT LOCALHOST is the failure this
# reads .env to avoid: an operator who binds the DAV backend to a private mesh
# address (NEXTCLOUD_BIND, for browsing it over the VPN) would otherwise leave
# every assertion below curling a loopback address nothing listens on any more,
# and the gate would report a target failure that is really a moved port.
nc_host="$(smoke_env_value NEXTCLOUD_BIND)"
NC="http://${nc_host:-localhost}:${nc_port:-8083}"

# ---------- the address changes this run declares (workplan 0168 T8; ADR-0055) ----------
#
# Each organisation's table of address changes is written through the product's
# own door, `POST /api/address-changes`, confirmed in the same press, as a person
# confirming their own new address on *Start a migration* would. Never by SQL:
# the gate proves the routes as much as the copies.
#
# THE TABLE OUTLIVES THE RUN unless the run takes its rows back, and the CI stack
# is never torn down. So every row this gate writes is deleted by this gate: the
# DAV row by the convergence check (deleting it is what that check is about),
# the mail row once its assertion has run, and a row an earlier, failed run
# left behind is deleted before this one writes its own. A row left behind would
# not break a later run, but it would make that run's table not the one it
# declared.
ADDRESS_ROWS_WRITTEN=""

address_change_confirm() { # address_change_confirm <token> <label> <old> <new>
  local r code body state
  r="$(http POST "$API/api/address-changes" "$1" \
    "$(jq -nc --arg o "$3" --arg n "$4" '{oldAddress: $o, newAddress: $n, confirm: true}')")"
  code="${r%% *}"; body="${r#* }"
  state="$(jq -r '.state // empty' <<<"$body" 2>/dev/null || true)"
  if { [ "$code" = "201" ] || [ "$code" = "200" ]; } && [ "$state" = "confirmed" ]; then
    echo "address change ($2): $3 becomes $4, confirmed (HTTP $code)"
    ADDRESS_ROWS_WRITTEN="${ADDRESS_ROWS_WRITTEN} $2"
    return 0
  fi
  echo "address change ($2): POST /api/address-changes -> HTTP $code — ${body:0:300}"
  fail_at "address change ($2): the row $3 -> $4 was not written and confirmed (HTTP $code), so nothing below is about it (0168 T8)"
  return 1
}

address_change_delete() { # address_change_delete <token> <label> <old>
  local r code body key
  key="$(jq -rn --arg k "$3" '$k | ascii_downcase | @uri')"
  r="$(http DELETE "$API/api/address-changes/${key}" "$1")"
  code="${r%% *}"; body="${r#* }"
  case "$code" in
    200) echo "address change ($2): the row for $3 deleted" ;;
    404) echo "address change ($2): no row for $3 (already gone)" ;;
    *) echo "address change ($2): DELETE -> HTTP $code — ${body:0:300}"
       fail_at "address change ($2): the row for $3 could not be deleted (HTTP $code) (0168 T8)" ;;
  esac
}

# The rows an earlier run of this gate left, by the old address only a run
# writes (`openmig-old-<tag>@example.invalid`), deleted through the same door.
address_changes_left_behind() { # address_changes_left_behind <token> <label>
  local r code body old
  r="$(http GET "$API/api/address-changes" "$1")"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" != "200" ]; then
    echo "address changes ($2): GET /api/address-changes -> HTTP $code — ${body:0:300}"
    fail_at "address changes ($2): the table could not be read (HTTP $code) (0168 T8)"
    return 0
  fi
  while IFS= read -r old; do
    [ -n "$old" ] && address_change_delete "$1" "$2" "$old"
  done < <(jq -r '.rows[] | select(.oldKey | test("^openmig-old-")) | .oldAddress' <<<"$body")
}

# A copy on the demo target, by the path its ledger row records, unfolded
# (RFC 5545 §3.1, RFC 6350 §3.2) so an address a server folded reads whole.
# How a card's version marks its preferred line (0168 D2): vCard 4.0 has the
# PREF parameter (RFC 6350 §5.3); 2.1 and 3.0 have none, and mark it with
# TYPE=pref (RFC 2426 §3.3.2), which is what the change writes there.
card_pref_mark() { # card_pref_mark <card>
  if grep -qiE '^VERSION:4[.]0$' <<<"$1"; then echo 'PREF=1'; else echo 'TYPE=pref'; fi
}
card_line_preferred() { # card_line_preferred <card> <EMAIL line>
  local params="${2%%:*}"
  if [ "$(card_pref_mark "$1")" = 'PREF=1' ]; then
    grep -qiE '(^|;)PREF=1(;|$)' <<<"$params"
  else
    grep -qiE '(^|;)TYPE=([^;]*,)?pref(,[^;]*)?(;|$)' <<<"$params"
  fi
}

# A copy's bytes as the target serves them, its lines unfolded (0168 T8).
# THE LEDGER KEEPS A DAV COPY'S ID RELATIVE TO THE WRITER'S DAV ROOT, with a
# leading slash (`targetIdRelativeTo` in the writers): `/addressbooks/users/
# <user>/<book>/<file>`, which is no server path on its own. So it is read
# under /remote.php/dav first, then as a path. An id that is a URL is read as
# its path, and a bare one is asked of each collection under the target
# account's home (<home> under remote.php/dav/).
target_copy_of() { # target_copy_of <href needle> <home under remote.php/dav/>
  local id home col
  id="$(q "SELECT coalesce(target_ref->>'id', '') FROM item WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND $HREF_EXPR LIKE '%$1' AND status IN ('copied','updated') LIMIT 1")"
  [ -n "$id" ] || return 1
  case "$id" in
    *://*) target_copy_at "$(sed -E 's|^[a-zA-Z]+://[^/]*||' <<<"$id")"; return ;;
    /remote.php/*) target_copy_at "$id"; return ;;
    /*) target_copy_at "/remote.php/dav${id}" || target_copy_at "/remote.php/dav/$2${id#/}" || target_copy_at "$id" && return 0
        echo "target_copy_of: the target serves no copy at the ledger's id ${id}, read under /remote.php/dav, under the home $2, or as a path" >&2
        return 1 ;;
  esac
  home="/remote.php/dav/$2"
  while IFS= read -r col; do
    [ -n "$col" ] && [ "${col%/}" != "${home%/}" ] || continue
    target_copy_at "${col%/}/${id}" && return 0
  done < <(curl -fsS -X PROPFIND -H 'Depth: 1' -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" "${NC}${home}" 2>/dev/null \
             | grep -oE '<([A-Za-z0-9]+:)?href>[^<]*</([A-Za-z0-9]+:)?href>' \
             | sed -E 's#</?([A-Za-z0-9]+:)?href>##g')
  echo "target_copy_of: no collection under ${home} serves the ledger's id ${id}" >&2
  return 1
}
target_copy_at() { # target_copy_at <absolute path>: its lines, unfolded; non-zero when it cannot be read
  local body
  body="$(curl -fsS -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" "${NC}$1" 2>/dev/null)" || return 1
  [ -n "$body" ] || return 1
  tr -d '\r' <<<"$body" \
    | awk 'NR > 1 && /^[ \t]/ { line = line substr($0, 2); next } NR > 1 { print line } { line = $0 } END { if (NR) print line }'
}

HASH="$(pick_disposable)"
# ---------- optional: make the precondition exist, rather than wait for it ----------
# OFF by default. Run by hand, this script is an ACCEPTANCE test: it reports what
# the stack is, and manufacturing its own fixture would be the same class of lie
# as the skip-that-passed. In CI there is nobody to prepare the box, so the gate
# sets SMOKE_PREPARE_APPLY=1 and the preparation happens here — visibly, as its
# own narrated phase, and still ending in the same honest check.
#
# Both halves are needed and neither is enough alone:
#   the demo DAV source may have no content, and the scheduler's own cadence for
#   a mapping with no schedule is DEFAULT_SYNC_SCHEDULE = */15, which is far
#   longer than a gate should sit waiting. So: seed the source, then enqueue the
#   sync directly.
#   (Since workplan 0157 T7 a mapping with no schedule runs the automatic
#   cadence instead, every hour at most: longer still.)
#
# THE SEEDING IS NOW A FALLBACK, not the only path. `setup-managed-demo.sh`
# seeds the DAV source at bring-up, beside the accounts it fills (0084) — so on
# a stack brought up since 2026-08-19 this call finds the same fixed resources
# already there and overwrites them, which is a no-op in every sense that
# matters. It stays because a stack older than that change, or one whose demo
# was reprovisioned by hand, still needs it, and because a prepare phase that
# assumes its precondition would be the same mistake in a different place.
#
# `--fresh`, AND WHY THE PLAIN CALL COULD NOT WORK HERE (run #20, 2026-08-19).
# The apply half below applies a REAL deletion, and `applyDeletion` writes
# `status='tombstoned'`. `classifyKnownItem` then refuses forever to re-create a
# tombstoned natural key — deliberately: it cannot tell a change of mind from an
# erasure request. The bring-up seed writes FIXED keys (`openmig-demo-event-1`
# and friends), so one green run spent one of exactly six items and re-seeding
# could never give it back. Run #19 spent the last one; run #20, on a commit
# whose PR was green and whose self-hosted e2e was green, failed with "no
# eligible item" against 73 rows that were all `tombstoned` or `adopted`. The
# gate was eating its own fixture, one run at a time, and nothing about it was
# self-correcting.
#
# So prepare asks for keys the ledger has NEVER seen. That is the one kind a
# tombstone cannot already own, and it is still an honest fixture: it goes into
# the SOURCE, and a real sync has to copy it before anything here is eligible.
if [ "${SMOKE_PREPARE_APPLY:-0}" = "1" ]; then
  note "prepare (SMOKE_PREPARE_APPLY=1) — the demo organisations at a paid tier's pace"
  at_a_paid_pace "$VERIFY_TOKEN" mail
  at_a_paid_pace "$APPLY_TOKEN" dav

  note "prepare (SMOKE_PREPARE_APPLY=1) — give the apply half something real to act on"

  # AND IT IS NO LONGER SKIPPED BECAUSE SOMETHING ELIGIBLE HAPPENED TO BE LYING
  # AROUND. This read `[ -z "$HASH" ] && [ PREPARE = 1 ]` until 2026-09-09,
  # which sounds thrifty and is not, because finding the apply half an item is
  # the least of what this phase does. It mints BALANCE_TAG, and four
  # assertions hang off that tag: the task lane landed, the large file landed,
  # the scheduling canary's bytes, and the balance section that hands back what
  # this run created. A leftover row from an earlier run therefore never saved
  # a seed — it silently disabled four checks and left the residue in place for
  # the next run to inherit. That is this file's oldest failure shape, and the
  # one it names twice above: green because the half that mattered never ran.
  #
  # It stayed invisible only because a leftover was rare. The CI stack is never
  # torn down ("Nobody prepares this box between runs", e2e-managed.yml), and
  # now that the verify half asks for a sync before it measures, a copied
  # leftover is the NORMAL state at this line rather than the exception. So:
  # when the gate says prepare, prepare — and start from nothing, so the item
  # the apply half spends is one THIS run created under a tag the balance
  # section can take back.
  HASH=""

  # THE TAG IS CHOSEN HERE rather than left to the seeder's default, because
  # what this run created is what the balance section has to take back, and it
  # cannot take back a name it never learned. `--fresh` on its own mints a
  # timestamp+pid inside a subprocess and prints it; parsing that back out of
  # the log would be a second source of truth for one string.
  BALANCE_TAG="smoke-$(date -u +%Y%m%dT%H%M%SZ)-$$"
  # THE TARGET ACCOUNT NAMED AS EVENT 3'S ORGANISER (0141 T9 (b)): the seeder
  # reads that account's own address from the server and refuses, before it
  # writes anything, when there is none to match or the source shares it.
  if SEED_DAV_ORGANISER_USER="$TARGET_DAV_USER" SEED_DAV_ORGANISER_PASSWORD="$TARGET_DAV_PASSWORD" \
     "$SCRIPT_DIR/seed-demo-dav-content.sh" --fresh "$BALANCE_TAG"; then
    echo "prepare: DAV source seeded with fresh, never-tombstoned natural keys (tag ${BALANCE_TAG})"
  else
    echo "prepare: SEEDING FAILED — the diagnosis below will say what the ledger holds."
  fi

  # THE ADDRESS CHANGES, DECLARED BEFORE THE COPY (workplan 0168 T8). The DAV
  # organisation's row changes the address canary's old address to the target
  # account's own, read from its server as the seeder read it for event 3; the
  # mail organisation's row names the From of its seeded message, so the mail
  # pass below runs with a confirmed row that names its sender.
  ADDR_OLD="openmig-old-${BALANCE_TAG}@example.invalid"
  ADDR_OWN=""
  if own_set_body="$(curl -fsS -X PROPFIND -H 'Depth: 0' \
      -H 'Content-Type: application/xml; charset=utf-8' \
      -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" \
      --data-binary '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-user-address-set/></d:prop></d:propfind>' \
      "${NC}/remote.php/dav/principals/users/${TARGET_DAV_USER}/")"; then
    ADDR_OWN="$(grep -o 'mailto:[^<"]*' <<<"$own_set_body" | sed 's/^mailto://' | tr '[:upper:]' '[:lower:]' | awk 'NR==1' || true)"
  fi
  address_changes_left_behind "$APPLY_TOKEN" dav
  if [ -z "$ADDR_OWN" ]; then
    echo "address change (dav): ${TARGET_DAV_USER} has no address of its own to change to"
    fail_at "the target account's own address could not be read, so the address canary has no new address (0168 T8)"
  else
    address_change_confirm "$APPLY_TOKEN" dav "$ADDR_OLD" "$ADDR_OWN" || ADDR_OWN=""
  fi
  ADDR_MAIL_OLD="source@dev.local"
  ADDR_MAIL_NEW="openmig-new@example.invalid"
  address_change_confirm "$VERIFY_TOKEN" mail "$ADDR_MAIL_OLD" "$ADDR_MAIL_NEW" || ADDR_MAIL_OLD=""

  TOK_P="$APPLY_TOKEN"
  # An explicit JSON body: the endpoint runs req.body through zod, and an absent
  # body is not the same thing as an empty object.
  sync_out="$(curl -sS -X POST -H 'Content-Type: application/json' -d '{"type":"delta"}' \
    -H "Authorization: Bearer $TOK_P" -w '\n%{http_code}' \
    "$API/api/migrations/$APPLY_MAPPING/sync")"
  echo "prepare: sync enqueue -> HTTP ${sync_out##*$'\n'}"
  echo "prepare: ${sync_out%$'\n'*}"

  # Poll for the row the apply half needs. A sync is a pg-boss run: the worker
  # has to fetch it and fork its process before anything is written, so
  # seconds, not instants.
  i=0
  while [ $i -lt "$PREP_POLLS" ]; do
    sleep "$POLL_SLEEP"
    i=$((i + 1))
    HASH="$(pick_disposable)"
    if [ -n "$HASH" ]; then
      echo "prepare: an eligible item appeared after $((i * POLL_SLEEP))s"
      break
    fi
  done
  [ -n "$HASH" ] || echo "prepare: still nothing after $((PREP_POLLS * POLL_SLEEP))s — see the diagnosis below."

  # ---------- THE TASK LANE LANDED (workplan 0113 T7) ----------
  #
  # WHY THIS IS AN ASSERTION AND NOT A LINE IN THE INVENTORY. The diagnosis
  # below already groups by `domain`, so a task row would SHOW there — and a
  # run with no task rows at all would show nothing there and stay green,
  # because the apply half takes whichever eligible item it finds and one
  # calendar row satisfies it. That is the shape that has fooled this gate
  # twice: green because the half that mattered never executed.
  #
  # So the task domain is checked BY NAME. What it proves is the whole of
  # 0113 end to end against a real Nextcloud, and none of it is provable by a
  # unit test:
  #   - the source listed a collection declaring VTODO and nothing else (T3a),
  #   - it yielded the VTODOs in it rather than skipping them (T3b),
  #   - the writer created the target collection and PUT them (T4),
  #   - the tick, the ledger domain and the natural key all agree (T5, T2).
  # A regression in any one of those lands here as a count of zero.
  #
  # Scoped to THIS run's tag, so a task row left by an earlier run cannot
  # answer for this one — the same rule the balance section works under.
  # Polled rather than read once, because the sync is a run in the worker and
  # the calendar row the apply half waited for can land before the task one.
  TASK_TAGGED="$HREF_EXPR LIKE '%${BALANCE_TAG}%'"
  TASK_SCOPE="tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING'"
  task_rows=0
  i=0
  while [ $i -lt "$PREP_POLLS" ]; do
    task_rows="$(q "SELECT count(*) FROM item WHERE $TASK_SCOPE AND $TASK_TAGGED AND domain='task' AND status IN ('copied','updated')")"
    [ "${task_rows:-0}" -gt 0 ] && break
    i=$((i + 1))
    sleep "$POLL_SLEEP"
  done
  if [ "${task_rows:-0}" -gt 0 ]; then
    echo "prepare: the task lane landed — ${task_rows} VTODO row(s) copied under tag ${BALANCE_TAG}"
  else
    # Loud, and it FAILS the run. A task list that does not migrate is the
    # defect 0113 exists to stop, and the owner found the last one in his own
    # account rather than here.
    echo "::error::the task domain copied NOTHING under tag ${BALANCE_TAG}."
    echo "The source was seeded with a VTODO-only collection and the mapping selects 'task',"
    echo "so zero copied rows means one of: the source skipped the collection (0113 T3a),"
    echo "it skipped the VTODOs inside it (T3b), the writer refused them (T4), or the tick"
    echo "never reached the domain at all (T5's fan-outs). What the ledger holds per domain"
    echo "is in the inventory below."
    q "SELECT domain, status, count(*) FROM item WHERE $TASK_SCOPE AND $TASK_TAGGED GROUP BY 1,2 ORDER BY 1,2" \
      | sed 's/^/  /'
    fail_at "the task domain copied NOTHING under tag ${BALANCE_TAG} (workplan 0113 T3a/T3b/T4/T5)"
  fi

  # ---------- THE FILE BIGGER THAN A CHUNK LANDED (workplan 0120 T6) ----------
  #
  # WHY A SEPARATE ASSERTION FROM THE FILE DOMAIN. The file lane already copies
  # two small text files every fresh set, so `domain='file'` rows exist whether
  # or not anything ever crossed the streaming threshold. Until 0120 T6 NO
  # fixture in this repository was larger than one chunk, which is precisely why
  # `WebdavFileSource.fetch` buffering entire files into memory went unnoticed:
  # every gate exercised the branch the defect was not in.
  #
  # WHAT THE HASH PROVES, and why a count would not. `WebDAVTargetWriter` takes
  # the ledger's `content_hash` from a digest folded AS THE BYTES PASS
  # (`streamingFileContentHash`) rather than from a buffer it holds — that is
  # the change T4 made, and it is the one that can go wrong silently. A stream
  # that truncates, repeats a chunk, reorders two, or hashes an empty body still
  # produces a `copied` row with a plausible-looking 64 hex characters. Only
  # comparing it against the SOURCE's own digest can tell those apart, and the
  # source's digest cannot be a literal here because the fixture is random
  # (deliberately: 32 MB of zeros hashes the same however the chunks arrive).
  # So the seeder is asked, which reads the file back over DAV and hashes it.
  #
  # Polled like the task lane, and for the same reason: 32 MB takes longer to
  # copy than a vCard, so the row the apply half waited for can land first.
  BIG_TAGGED="$HREF_EXPR LIKE '%openmig-demo-bigfile-${BALANCE_TAG}%'"
  big_row=""
  i=0
  while [ $i -lt "$PREP_POLLS" ]; do
    big_row="$(q "SELECT coalesce(content_hash,'') || '|' || coalesce(size_bytes::text,'0') FROM item WHERE $TASK_SCOPE AND $BIG_TAGGED AND domain='file' AND status IN ('copied','updated') LIMIT 1")"
    [ -n "${big_row%%|*}" ] && break
    i=$((i + 1))
    sleep "$POLL_SLEEP"
  done
  big_hash="${big_row%%|*}"
  big_size="${big_row##*|}"

  if [ -z "$big_hash" ]; then
    echo "::error::the large file copied NOTHING under tag ${BALANCE_TAG} (workplan 0120 T6)."
    echo "A file well above the 8 MB streaming threshold was seeded into the source, and no"
    echo "'copied' file row carries its name. Either the seed did not land"
    echo "(read the [seed-dav] big file line above), the file pass skipped it, or the streamed"
    echo "PUT failed. What the ledger holds for this tag, per domain and status:"
    q "SELECT domain, status, count(*) FROM item WHERE $TASK_SCOPE AND $TASK_TAGGED GROUP BY 1,2 ORDER BY 1,2" \
      | sed 's/^/  /'
    fail_at "the large file copied NOTHING under tag ${BALANCE_TAG} (workplan 0120 T6)"
  else
    # The size is read from the ledger rather than trusted from the seed: a row
    # recorded at a few kilobytes would mean the pass saw a truncated body and
    # the hash below would then agree with a truncated source. Both or neither.
    if [ "${big_size:-0}" -le 8388608 ]; then
      echo "::error::the large file's ledger row records ${big_size} bytes, which is at or below"
      echo "the 8 MB streaming threshold — so whatever copied, it was NOT streamed. See"
      echo "STREAM_FILES_LARGER_THAN_BYTES in packages/connectors/src/webdav-source.ts."
      fail_at "the large file's row is ${big_size} bytes, under the streaming threshold (0120 T6)"
    else
      src_hash="$("$SCRIPT_DIR/seed-demo-dav-content.sh" --big-sha256 "$BALANCE_TAG" 2>/dev/null || true)"
      if [ -z "$src_hash" ]; then
        # Not a pass. The comparison is the assertion; without the source digest
        # there is nothing to compare, and reporting the row's existence as a
        # success would be the shape this gate has been fooled by twice.
        echo "::error::could not read the source's own sha256 for the large file, so the"
        echo "ledger's content_hash (${big_hash}) could not be checked against anything."
        fail_at "the large file's source digest was unreadable, so nothing was verified (0120 T6)"
      elif [ "$src_hash" = "$big_hash" ]; then
        echo "prepare: the large file streamed — ${big_size} bytes, content_hash matches the source (${big_hash})"
      else
        echo "::error::THE LARGE FILE'S CONTENT HASH DOES NOT MATCH THE SOURCE (workplan 0120 T6)."
        echo "  source ledger  ${src_hash}"
        echo "  ledger row     ${big_hash}"
        echo "The digest is folded as the bytes stream to the target, so a mismatch means the"
        echo "streamed body was not the file: truncated, reordered, a chunk repeated, or hashed"
        echo "empty. This is a defect in the file path, not in the fixture."
        fail_at "the large file's content_hash does not match the source (0120 T6)"
      fi
    fi
  fi

  # ---------- THE ADDRESS THAT CHANGED, ON REAL BYTES (workplan 0168 T8; ADR-0055) ----------
  #
  # The seeder put an event and a card in the source that name
  # ${ADDR_OLD}, and prepare confirmed a row changing it to ${ADDR_OWN}, the
  # target account's own address, before the sync. What is asserted, on the
  # copies the target serves:
  #
  #   1. THE CARD: its first EMAIL is the new address with PREF=1, and the old
  #      one is still on the card (D2), so old mail still finds the person.
  #   2. THE EVENT: its ORGANIZER is the new address, and carries
  #      SCHEDULE-AGENT=CLIENT, as does the canary attendee, whose address is
  #      not in the table and is unchanged (D3). Its DESCRIPTION, which names
  #      the old address in prose, is unchanged (D4). Here the target account
  #      IS the organiser, so a line without SCHEDULE-AGENT=CLIENT is one its
  #      own server mails from: the catcher check further down hears it.
  #   3. BOTH LEDGER ROWS record the table they were written under
  #      (`item.address_digest`, never NULL here): the change is declared.
  #   4. THE ROW, DELETED, CONVERGES BACK: the next pass rewrites both copies to
  #      what the source says, the digest goes back to NULL, and still nothing
  #      reaches the catcher.
  #   5. THE PAST EVENT (the owner, 2026-11-23; ADR-0055), read before 4, while
  #      the row stands: event 5 names the same old address as its organiser
  #      and ended on 2025-01-07, before this stack's demo migration was made,
  #      so it was over at the migration's start and the row does not reach
  #      it. Its copy is the source's bytes, line for line (`--past-event`
  #      reads the source's), but for the SCHEDULE-AGENT=CLIENT every copied
  #      organiser and guest carries, and its ledger row carries no digest and
  #      waits for none.
  #
  # Polled, as the task lane is: the sync that copied the item the apply half
  # waited for may not have reached these two yet.
  if [ -n "${ADDR_OWN:-}" ]; then
    ADDR_EVENT="openmig-demo-event-${BALANCE_TAG}-4.ics"
    ADDR_CARD="openmig-demo-contact-${BALANCE_TAG}-a.vcf"
    addr_rows_like() { # addr_rows_like <digest predicate>
      q "SELECT count(*) FROM item WHERE $TASK_SCOPE AND ($HREF_EXPR LIKE '%${ADDR_EVENT}' OR $HREF_EXPR LIKE '%${ADDR_CARD}') AND status IN ('copied','updated') AND $1"
    }
    addr_rows=0
    i=0
    while [ $i -lt "$PREP_POLLS" ]; do
      addr_rows="$(addr_rows_like "address_digest IS NOT NULL")"
      [ "${addr_rows:-0}" -ge 2 ] && break
      i=$((i + 1))
      sleep "$POLL_SLEEP"
    done
    if [ "${addr_rows:-0}" -lt 2 ]; then
      echo "::error::the address canary's two copies are not both recorded under the address table."
      q "SELECT $HREF_EXPR, domain, status, coalesce(address_digest, '(no digest)') FROM item WHERE $TASK_SCOPE AND ($HREF_EXPR LIKE '%${ADDR_EVENT}' OR $HREF_EXPR LIKE '%${ADDR_CARD}')" \
        | sed 's/^/  /'
      fail_at "the address canary's copies carry no address digest under tag ${BALANCE_TAG}: the change was not applied, or not declared (0168 T4, T8)"
    else
      echo "prepare: the address canary's two copies are recorded under the address table"
    fi

    card_copy="$(target_copy_of "$ADDR_CARD" "addressbooks/users/${TARGET_DAV_USER}/" || true)"
    card_emails="$(grep -i '^EMAIL[;:]' <<<"$card_copy" || true)"
    card_first="$(awk 'NR==1' <<<"$card_emails")"
    if [ -z "$card_copy" ]; then
      fail_at "the address canary's card is not on the target, so the change to it is unproven (0168 T8)"
    elif grep -qiF "$ADDR_OWN" <<<"$card_first" && card_line_preferred "$card_copy" "$card_first" \
         && grep -qiF "$ADDR_OLD" <<<"$card_emails"; then
      echo "prepare: the card on the target has ${ADDR_OWN} first and preferred ($(card_pref_mark "$card_copy")), and keeps ${ADDR_OLD}"
    else
      echo "the address canary's card on the target does not carry the change as declared:"
      sed 's/^/    /' <<<"$card_emails"
      fail_at "the card's EMAIL lines are not the new address first, marked preferred as its version marks it ($(card_pref_mark "$card_copy")), with the old one kept (0168 D2, T8)"
    fi

    event_copy="$(target_copy_of "$ADDR_EVENT" "calendars/${TARGET_DAV_USER}/" || true)"
    event_org="$(grep -i '^ORGANIZER[;:]' <<<"$event_copy" || true)"
    event_att="$(grep -i '^ATTENDEE[;:]' <<<"$event_copy" || true)"
    event_desc="$(grep -i '^DESCRIPTION[;:]' <<<"$event_copy" || true)"
    if [ -z "$event_copy" ]; then
      fail_at "the address canary's event is not on the target, so the change to it is unproven (0168 T8)"
    elif grep -qiF "mailto:${ADDR_OWN}" <<<"$event_org" && grep -q 'SCHEDULE-AGENT=CLIENT' <<<"$event_org" \
         && grep -qF "openmig-attendee-${BALANCE_TAG}@example.invalid" <<<"$event_att" \
         && ! grep -qv 'SCHEDULE-AGENT=CLIENT' <<<"$event_att" \
         && grep -qF "openmig-old-${BALANCE_TAG}@example.invalid" <<<"$event_desc"; then
      echo "prepare: the event on the target is organised by ${ADDR_OWN} with SCHEDULE-AGENT=CLIENT,"
      echo "  its outside attendee unchanged and neutralised, and its description unchanged"
    else
      echo "the address canary's event on the target does not carry the change as declared:"
      grep -iE '^(ORGANIZER|ATTENDEE|DESCRIPTION)[;:]' <<<"$event_copy" | sed 's/^/    /'
      fail_at "the event's ORGANIZER is not the new address with SCHEDULE-AGENT=CLIENT, or its attendee or description changed (0168 D3, D4, T8)"
    fi

    # 5. The past event, read here, before 4 deletes the row: the same pass
    #    copied it while the row that names its organiser stood.
    ADDR_PAST="openmig-demo-event-${BALANCE_TAG}-5.ics"
    past_rows=0
    i=0
    while [ $i -lt "$PREP_POLLS" ]; do
      past_rows="$(q "SELECT count(*) FROM item WHERE $TASK_SCOPE AND $HREF_EXPR LIKE '%${ADDR_PAST}' AND status IN ('copied','updated')")"
      [ "${past_rows:-0}" -ge 1 ] && break
      i=$((i + 1))
      sleep "$POLL_SLEEP"
    done
    past_clean="$(q "SELECT count(*) FROM item WHERE $TASK_SCOPE AND $HREF_EXPR LIKE '%${ADDR_PAST}' AND status IN ('copied','updated') AND address_digest IS NULL AND address_digest_due IS NULL")"
    past_copy="$(target_copy_of "$ADDR_PAST" "calendars/${TARGET_DAV_USER}/" || true)"
    past_source="$("$SCRIPT_DIR/seed-demo-dav-content.sh" --past-event "$BALANCE_TAG" || true)"
    past_unmarked="$(sed 's/;SCHEDULE-AGENT=CLIENT//' <<<"$past_copy")"
    past_org="$(grep -i '^ORGANIZER[;:]' <<<"$past_copy" || true)"
    if [ -z "$past_copy" ] || [ -z "$past_source" ]; then
      [ -n "$past_copy" ] || echo "the past event's copy could not be read off the target (${past_rows:-0} ledger row(s) copied)"
      [ -n "$past_source" ] || echo "the past event could not be read off the source (seed-demo-dav-content.sh --past-event)"
      fail_at "the past event, event 5, is not on both accounts, so its staying as the source has it is unproven (ADR-0055)"
    elif [ "${past_clean:-0}" = "1" ] && [ "$past_unmarked" = "$past_source" ] \
         && grep -qiF "mailto:${ADDR_OLD}" <<<"$past_org" && grep -q 'SCHEDULE-AGENT=CLIENT' <<<"$past_org"; then
      echo "prepare: the past event on the target is the source's bytes but for SCHEDULE-AGENT=CLIENT,"
      echo "  organised by ${ADDR_OLD} as it was, and its ledger row carries no address digest"
    else
      echo "the past event on the target is not as the source has it, or its row carries a digest:"
      echo "    rows with no digest and none due: ${past_clean:-?} of ${past_rows:-?}"
      diff <(cat <<<"$past_source") <(cat <<<"$past_unmarked") | sed 's/^/    /' || true
      fail_at "an event that was over at the migration's start was changed, or recorded under an address digest (the owner, 2026-11-23; ADR-0055)"
    fi

    # 4. Deleted, and converged back on the next pass, through the same doors.
    address_change_delete "$APPLY_TOKEN" dav "$ADDR_OLD"
    back_out="$(curl -sS -X POST -H 'Content-Type: application/json' -d '{"type":"delta"}' \
      -H "Authorization: Bearer $APPLY_TOKEN" -w '\n%{http_code}' \
      "$API/api/migrations/$APPLY_MAPPING/sync")"
    echo "prepare: sync after the row was deleted -> HTTP ${back_out##*$'\n'}"
    addr_left=2
    i=0
    while [ $i -lt "$PREP_POLLS" ]; do
      addr_left="$(addr_rows_like "address_digest IS NOT NULL")"
      [ "${addr_left:-2}" = "0" ] && break
      i=$((i + 1))
      sleep "$POLL_SLEEP"
    done
    card_back="$(target_copy_of "$ADDR_CARD" "addressbooks/users/${TARGET_DAV_USER}/" || true)"
    event_back_org="$(target_copy_of "$ADDR_EVENT" "calendars/${TARGET_DAV_USER}/" | grep -i '^ORGANIZER[;:]' || true)"
    if [ "${addr_left:-2}" = "0" ] && [ -n "$card_back" ] && ! grep -qiF "$ADDR_OWN" <<<"$card_back" \
       && grep -qiF "mailto:${ADDR_OLD}" <<<"$event_back_org" && grep -q 'SCHEDULE-AGENT=CLIENT' <<<"$event_back_org"; then
      echo "prepare: with the row deleted, the next pass put both copies back as the source has them"
    else
      echo "the address canary did not converge back after its row was deleted:"
      echo "    rows still under a digest: ${addr_left:-?}"
      grep -i '^EMAIL[;:]' <<<"$card_back" | sed 's/^/    /'
      echo "    ${event_back_org:-(no ORGANIZER read)}"
      fail_at "a deleted address change did not converge back on the next pass (ADR-0055 decision 6, 0168 T8)"
    fi
    # The silence is asserted with the rest, below ("the mail nobody should
    # get"): the canary attendee is the one event 1 and event 3 carry, so that
    # count covers the seed, the changed copy and this convergence alike.
  fi
fi


# ---------- VERIFY half ----------
#
# TWO MAPPINGS, and until 2026-08-19 only one of them was ever verified.
#
# The demo seed splits the domains across two tenants because `connection` has
# exactly one source + one target row per tenant, so a single tenant cannot
# point at Stalwart AND Nextcloud at once: tenant A is mail, tenant B is
# calendar/contact/file. This half ran against tenant A alone, so every managed
# run has reported `calendar/contacts/files: SKIPPED — verification was
# disabled in the config` and nobody read it as a gap. **No run had ever
# verified a calendar, a contact or a file on the managed stack** — the three
# domains were exercised by the sync (that is where the apply half's eligible
# item comes from) and checked by nothing.
verify_mapping() { # verify_mapping <tenant> <sub> <mapping> <label> <required-domains...>
  local tenant="$1" sub="$2" mapping="$3" label="$4"
  shift 4
  # GLOBALS on purpose, not sloppiness: `smoke-managed-verdict.unit.test.ts`
  # extracts these two guards out of this file and RUNS them, which is the only
  # way a shell decision gets tested rather than restated. A `local` is a syntax
  # error outside a function, so declaring them here would make the real lines
  # unextractable and the tests would have to paraphrase — which is exactly the
  # drift that let the apply half's skip-that-passed survive review.
  REQUIRED_DOMAINS=("$@")
  VERIFY_LABEL="$label"

  note "VERIFY ($label) — mapping $mapping (tenant $tenant, sub $sub)"
  local tok vcode vbody i rcode state
  # Whoever this stack is willing to believe for this tenant — see "signing in".
  # `$sub` stays the label it always was; the token's real subject is whatever
  # signed in, and the membership row seeded up there is what makes it belong.
  case "$tenant" in
    "$VERIFY_TENANT") tok="$VERIFY_TOKEN" ;;
    "$APPLY_TENANT")  tok="$APPLY_TOKEN" ;;
    *) echo "no signed-in person for tenant $tenant"; fail_at; return 1 ;;
  esac
  read -r vcode vbody <<<"$(http POST "$API/api/migrations/$mapping/verify/start" "$tok")"
  echo "verify/start: HTTP $vcode"
  echo "$vbody"
  VERIFY_RESULT="not-started"
  rbody=""
  if [ "$vcode" = "202" ] || [ "$vcode" = "200" ]; then
    i=0
    while [ $i -lt "$POLLS" ]; do
      sleep "$POLL_SLEEP"
      i=$((i + 1))
      read -r rcode rbody <<<"$(http GET "$API/api/migrations/$mapping/verify/report" "$tok")"
      state="$(json_state "$rbody")"
      if [ "$state" = "done" ] || [ "$state" = "failed" ]; then
        echo "[poll $i] $rbody"
        VERIFY_RESULT="$state"
        break
      fi
    done
    if [ "$VERIFY_RESULT" = "not-started" ]; then
      VERIFY_RESULT="timeout"
      echo "TIMEOUT after $((POLLS * POLL_SLEEP))s — landing the stuck row by hand (never leave 'running' pointing at nothing):"
      q "UPDATE verification_run SET state='failed', finished_at=now(), error='smoke-managed: landed by hand after $((POLLS * POLL_SLEEP))s poll timeout' WHERE tenant_id='$tenant' AND mapping_id='$mapping' AND state='running'"
    fi
  else
    VERIFY_RESULT="start-http-$vcode"
  fi
  echo "latest verification_run row:"
  q "SELECT state, started_at, finished_at, left(coalesce(error,''),120) FROM verification_run WHERE tenant_id='$tenant' AND mapping_id='$mapping' ORDER BY started_at DESC LIMIT 1"
  [ "$VERIFY_RESULT" = "done" ] || fail_at "verify ($VERIFY_LABEL) never reached 'done' — VERIFY_RESULT=$VERIFY_RESULT"

  # A VERIFY THAT CHECKED NOTHING IS NOT A PASS.
  #
  # The same shape as the apply half's skip-that-passed, and it was still here
  # after that one was fixed: `state: done` says the run finished, not that it
  # compared anything. On a mailbox with no mail, verify reports
  # `sourceCount: 0, targetCount: 0, PASS` — perfectly true, and worth nothing.
VERIFIED_ITEMS="$(json_number "$rbody" totalItemsSource)"
if [ "$VERIFY_RESULT" = "done" ] && [ "${VERIFIED_ITEMS:-0}" = "0" ]; then
  echo ""
  echo "verify ($VERIFY_LABEL) reached 'done' but compared NOTHING: totalItemsSource=0."
  echo "FAILING rather than passing: an empty source verifies clean by definition, and a"
  echo "gate that accepts it is reporting the absence of data as the absence of problems."
  echo "The source for this mapping needs seeding: mail comes from"
  echo "test/e2e/seed-imap-source.mjs, DAV from deploy/compose/seed-demo-dav-content.sh."
  fail_at "verify ($VERIFY_LABEL) reached 'done' having compared nothing — totalItemsSource=0"
fi

  # AND A DOMAIN THAT WAS SKIPPED WAS NOT CHECKED, whatever the overall status
  # says. The report spells this out itself — every skipped domain carries an
  # issue with id `SKIPPED_<domain>` and the message "this domain was NOT
  # checked" — so the assertion is simply that the ids we require are absent.
  # Matching on that id rather than on the status field because the per-domain
  # blocks contain nested `issues` arrays, which no `[^}]*` grep survives.
  #
  # ABSENT IS NOT THE SAME AS UNSKIPPED, and reading it as such is how this
  # gate would have missed the very defect #750 fixed. Until #750 the report
  # had four domain keys and no `tasks` at all: a `SKIPPED_tasks` grep finds
  # nothing in that report, and "nothing found" was this loop's PASS. So a
  # domain absent from the report is now its own failure, louder than a skip —
  # a skip is a domain the engine declined to check, an absence is a domain
  # the engine does not know exists.
  #
  # The presence probe is `"<domain>":{` because that is the shape the report
  # actually has (`"report":{"<mappingId>":{"mail":{…},"calendar":{…},…}`).
  # Bare `"<domain>"` would match the word anywhere in a nested issue message
  # and hand back the same false pass in a new disguise.
for d in "${REQUIRED_DOMAINS[@]}"; do
  if ! grep -q "\"${d}\":{" <<<"$rbody"; then
    echo ""
    echo "verify ($VERIFY_LABEL) has NO '${d}' domain in its report at all."
    echo "Not skipped — absent. The engine walks VERIFICATION_DOMAINS"
    echo "(packages/shared/src/verification-report.ts) and builds a total record over it,"
    echo "so a missing key means this stack is running an engine that predates the domain."
    echo "That is the shape workplan 0113's fifth fan-out was: four keys, a ticked fifth"
    echo "domain, and canProceedToCutover computed over four fifths of the migration."
    fail_at "verify ($VERIFY_LABEL) report has no '${d}' domain key — the engine never knew about it"
  elif grep -q "SKIPPED_${d}" <<<"$rbody"; then
    echo ""
    echo "verify ($VERIFY_LABEL) SKIPPED the '${d}' domain, which this mapping exists to cover."
    echo "The report says it plainly: 'this domain was NOT checked'. A verify that skips"
    echo "the domain in question is the same lie as an apply half that never runs — the"
    echo "run is green and the thing it was for did not happen."
    echo "Check the mapping's configured domains (seed-managed.ts: DemoTenant.domains)."
    fail_at "verify ($VERIFY_LABEL) SKIPPED the '${d}' domain — see seed-managed.ts DemoTenant.domains"
  elif grep -q "NOT_VERIFIABLE_${d}" <<<"$rbody"; then
    # THE THIRD STATE, and the one E2E (managed) #168 was.
    #
    # A domain can be present, unskipped, and still never measured: verification
    # asks `canVerifyTarget`, and when no target reindexer was built for the
    # domain it emits NOT_VERIFIABLE — severity ERROR — with `sourceCount` from
    # the ledger and `targetCount: 0`. Which is to say it looks EXACTLY like a
    # domain nothing copied, and until this line the floor check below reported
    # it as one: #168 said "the target listing found nothing" about a task
    # domain whose two VTODOs were sitting on the target, because
    # `buildTargetReindexers` collected four domains and not this one.
    #
    # Checked BEFORE the floor, because it is the more precise statement of the
    # same evidence — and a refusal that names a symptom and not a state is half
    # a refusal (rule 9). The floor keeps its own case: a domain WITH a
    # reindexer whose target came back empty is a different fault with a
    # different remedy.
    echo ""
    echo "verify ($VERIFY_LABEL): the '${d}' domain is NOT_VERIFIABLE — the engine could not"
    echo "measure the target for it at all. That is not the same as a domain that copied"
    echo "nothing: the report carries sourceCount from the ledger and targetCount 0"
    echo "because nothing was ever asked to look, so the numbers below say nothing."
    echo "Usually there is no target reindexer for this domain — buildTargetReindexers"
    echo "(packages/orchestration/src/build-reindexers.ts) collects one per domain, and a"
    echo "domain missing from that list goes quiet exactly like this."
    echo "The report carries the engine's own reason; it is in the block above."
    fail_at "verify ($VERIFY_LABEL) reported '${d}' NOT_VERIFIABLE — nothing measured the target for it"
  else
    echo "verify ($VERIFY_LABEL): '${d}' was actually checked"
  fi
done

# AND A TARGET THE REINDEXER COULD NOT SEE IS NOT A VERIFIED TARGET.
#
# The third face of the same coin as the two guards above, and the one still
# missing on 2026-09-07. Between them they assert that the run finished, that
# the SOURCE had something in it, and that each domain was looked at. None of
# them looks at what came back from the TARGET.
#
# That gap has a name, and it is the failure mode the CardDAV filter work of
# 2026-09-07 could not rule out from a unit test: a target listing that the
# server ACCEPTS and that matches nothing. `addressbook-query` is the live
# example — RFC 6352 §10.5 defaults `test` to `anyof`, so a filter carrying no
# prop-filter is an OR over zero tests, and a server reading that literally
# answers with an empty multistatus. Not an error. Not a refusal. An empty
# address book, reported by a reindexer that is working perfectly.
#
# This gate would have called that a pass. `state: done`, source non-zero,
# every domain present and unskipped — and `missingOnTarget` growing, which is
# EXPECTED here because the apply half tombstones one item per run. The one
# number that would have said otherwise is the one nobody read.
#
# SO: where the SOURCE has items, the target listing must have found some.
# Deliberately a floor and not a match — the tombstones make an equality red
# for this script's own correct behaviour, which is exactly why `PASS` is not
# asserted twenty lines up. A domain whose source is empty is skipped here on
# purpose: nothing on the target is the right answer to nothing at the source.
#
# NOT A NEW RULE — the SELF-HOSTED gate has always had it. `counts match
# between the ledger and the target` in `selfhost-verification.e2e.test.ts`
# asserts `sourceCount > 0`, `targetCount === sourceCount` and
# `missingOnTarget === 0`, and it can assert the equality because that flow has
# no apply half consuming an item per run. The managed gate was the edition
# missing the check, not the edition being held to a new one; what differs here
# is the floor, and the tombstones are the whole reason for it (hard rule 5:
# both editions, and this is the half that had drifted).
for domain in "${REQUIRED_DOMAINS[@]}"; do
  d_src="$(jq -r --arg d "$domain" 'first(.. | objects | select(.dataType? == $d) | .sourceCount) // "absent"' <<<"$rbody" 2>/dev/null || echo absent)"
  d_tgt="$(jq -r --arg d "$domain" 'first(.. | objects | select(.dataType? == $d) | .targetCount) // "absent"' <<<"$rbody" 2>/dev/null || echo absent)"
  if [ "$d_src" = "absent" ] || [ "$d_tgt" = "absent" ]; then
    echo ""
    echo "verify ($VERIFY_LABEL): the '${domain}' block carries no sourceCount/targetCount pair."
    echo "Every DataTypeVerification has both (packages/shared/src/verification-report.ts),"
    echo "keyed by its own 'dataType' field — so a block without them is a report this"
    echo "assertion cannot read, and an unreadable report is not evidence of a good one."
    fail_at "verify ($VERIFY_LABEL) '${domain}' has no sourceCount/targetCount to check"
  elif [ "$d_src" -gt 0 ] && [ "$d_tgt" -eq 0 ]; then
    echo ""
    echo "verify ($VERIFY_LABEL): '${domain}' has ${d_src} items at the SOURCE and 0 at the TARGET."
    # THREE CAUSES, AND THE THIRD IS THE ONE NO WAIT CAN FIX — so it is ASKED
    # here rather than left to the reader. "It has not caught up yet" is already
    # ruled out above: a sync for this mapping was enqueued and waited for, and
    # on the managed gate `--fresh` seeded this domain before that. What is left
    # is a listing the server accepted that matched nothing, or a source whose
    # keys the ledger refuses to copy at all.
    #
    # The second one is why this branch exists at all in this shape. On
    # 2026-09-09 the demo stack answered task|tombstoned|2 — BOTH fixed task
    # fixtures — and the gate reported it as "the target listing found nothing",
    # which sends the reader to a DAV query that is working perfectly. A refusal
    # that names a symptom and not a state is half a refusal (rule 9), and it
    # cost a database query by hand to find out which half.
    #
    # THE LEDGER'S SPELLING IS NOT THE REPORT'S. VERIFICATION_DOMAINS says
    # `tasks`/`contacts`/`files`; the ledger row says `task`/`contact`/`file`.
    # Four vocabularies, flagged on #746 and still four (the owner's call), so
    # this is the fifth place they must be reconciled — done explicitly, because
    # a LIKE that guessed would answer 0 for every domain and turn the branch
    # below into a permanent "not tombstones" that nobody could see was wrong.
    # VERIFICATION_DOMAINS -> DISCOVERY_DOMAINS, every member spelled out.
    # `mail` is the one that catches people: the report says `mail` and the
    # ledger row says `email`, so an identity fallback answers 0 tombstones for
    # the mail lane for ever and nobody can see that it is wrong. The guard in
    # a-verify-that-measured-a-race.unit.test.ts reads both arrays and fails if
    # any member of either is missing from this case.
    case "$domain" in
      mail)     led=email ;;
      tasks)    led=task ;;
      contacts) led=contact ;;
      files)    led=file ;;
      calendar) led=calendar ;;
      *)        led="$domain" ;;
    esac
    tombs="$(q "SELECT count(*) FROM item WHERE tenant_id='$tenant' AND mapping_id='$mapping' AND domain='$led' AND status='tombstoned'")"
    if [ "${tombs:-0}" -ge "$d_src" ]; then
      echo "EVERY source item in this domain is TOMBSTONED in the ledger (${tombs} row(s))."
      echo "classifyKnownItem refuses for ever to re-create a tombstoned natural key — it"
      echo "cannot tell a change of mind from an erasure request — so these cannot copy,"
      echo "however long anything waits. The listing is not at fault and neither is the"
      echo "sync: this fixture set is SPENT."
      echo "The remedy is new keys, never an un-tombstone (the balance section keeps"
      echo "tombstones on purpose, and the apply half will not retract an applied"
      echo "deletion — a receipt pointing at an item claiming no deletion was ever"
      echo "reported is a falsified record):"
      echo "  ./deploy/compose/seed-demo-dav-content.sh --fresh <tag>"
      echo "mints natural keys the ledger has never seen, which is the one kind no"
      echo "tombstone can already own. That is what the prepare phase above does every"
      echo "run, so a green gate does not depend on the fixed set surviving."
      fail_at "verify ($VERIFY_LABEL) '${domain}': all ${d_src} source item(s) are tombstoned — the fixture set is spent, not the listing broken"
    else
      echo "${tombs} of them are tombstoned, so that is not the whole story. Either"
      echo "nothing was copied, or the target reindexer listed an empty collection. The"
      echo "second is the quiet one: a DAV query the server ACCEPTS and that matches"
      echo "nothing returns an empty multistatus, which every consumer here reads as"
      echo "'the collection is empty'."
      echo "Check the listing query for that domain before assuming the sync is at fault."
      fail_at "verify ($VERIFY_LABEL) '${domain}': sourceCount=${d_src} but targetCount=0 — the target listing found nothing"
    fi
  else
    echo "verify ($VERIFY_LABEL): '${domain}' target listing saw ${d_tgt} (source ${d_src})"
  fi
done
}

# ---------- the target has to be CURRENT before it can be verified ----------
#
# WHAT E2E (MANAGED) #166 ACTUALLY FAILED ON, and it was not the reindexer this
# gate had just learned to distrust. The DAV verify reported `calendar:
# sourceCount=81, targetCount=0` and failed — correctly, by the rule added on
# 2026-09-07 — but the thing it measured was a race this script had created
# four lines earlier. Bring-up seeds the demo DAV source; the smoke's verify
# half runs seconds after it (20:44:31 and 20:45:09 in that run). NOTHING in
# between asks for a sync, and a mapping with no schedule of its own runs on
# DEFAULT_SYNC_SCHEDULE = */15. So the verify compared a source that had just
# been filled against a target no pass in this job had ever written to. Every
# lane's pass showed `itemsProcessed: 0-1`; `files` passed only because its
# rows are `adopted`, which is target content that predates the run. The
# arithmetic was right and it was about nothing.
#
# The apply half has had the remedy since run #20 and states it in its own
# words: "the scheduler's own cadence for a mapping with no schedule is
# DEFAULT_SYNC_SCHEDULE = */15, which is far longer than a gate should sit
# waiting. So: seed the source, then enqueue the sync directly." The verify
# half never got the second half of that sentence, so the one number that
# would have exposed the gap — `targetCount` — only became readable on
# 2026-09-07, and the first thing it read was this.
#
# THIS IS NOT MANUFACTURING A FIXTURE, which is the line the prepare phase
# below is careful not to cross. Nothing is seeded here and this script writes
# nothing to either target: it asks the product, through the product's own
# endpoint, to do NOW the work it would do inside the quarter hour. What the
# verify then measures is the real target, listed by the real reindexer, and a
# pass that copies nothing still reports zero. The only thing removed is the
# wait — and a gate that reads the absence of a sync as the absence of a
# target is not reporting on the stack.
#
# BOTH MAPPINGS, not just the one that went red. The mail lane races
# identically (`seed-imap-source.mjs` runs a few workflow steps earlier); it
# passes today only because that stack is never torn down and its target still
# holds what some earlier run copied. "It happens to pass because the box is
# old" is the kind of accident this file exists to stop relying on.
#
# AND IT RUNS EVEN THOUGH PREPARE JUST SYNCED THE DAV MAPPING, which is one
# extra pass — four seconds, by #167's own timings, copying nothing new.
# Prepare is OFF by default, because run by hand this script is an acceptance
# test and not a fixture factory; without this phase the hand-run verify would
# race exactly as CI's did. A floor that holds in BOTH modes is worth the four
# seconds, and the alternative — a conditional enqueue that depends on whether
# prepare ran — is the kind of branch that goes wrong silently.
sync_and_wait() { # sync_and_wait <tenant> <mapping> <token> <label>
  local tenant="$1" mapping="$2" tok="$3" label="$4"
  local out code body ref i status processed

  # An explicit JSON body: the endpoint runs req.body through zod, and an
  # absent body is not the same thing as an empty object. The prepare phase
  # spells it out for the same reason.
  out="$(curl -sS -X POST -H 'Content-Type: application/json' -d '{"type":"delta"}' \
    -H "Authorization: Bearer $tok" -w '\n%{http_code}' \
    "$API/api/migrations/$mapping/sync")"
  code="${out##*$'\n'}"
  body="${out%$'\n'*}"
  echo "sync ($label): enqueue -> HTTP $code"
  echo "sync ($label): $body"
  case "$code" in
    200|202) ;;
    *)
      # NOT `fail_at`. The verify below is the gate and it is about to ask the
      # real question; this phase only removes a wait. Saying so here means a
      # refusal (a paused mapping answers 409) reads as itself rather than as
      # a reindexer that found nothing.
      echo "sync ($label): the enqueue was REFUSED — the verify below measures whatever the target already held."
      return 0 ;;
  esac

  # FOLLOWED BY THE ORCHESTRATOR'S OWN ID, not by a timestamp window.
  # `run-delta-sync` writes `ctx.run.id` onto the ledger row as
  # `orchestrator_ref` (apps/worker/src/jobs/run-delta-sync.ts), and that id is
  # what this response just handed back. Waiting on it waits for THE PASS THIS
  # PHASE ASKED FOR; a `created_at >= now()` window would also match a
  # scheduled tick that started in the same second and would then report a
  # stranger's pass as this one's.
  ref="$(jq -r '.runId // empty' <<<"$body" 2>/dev/null || true)"
  if [ -z "$ref" ]; then
    echo "sync ($label): HTTP $code carried no runId, so this pass cannot be followed — the verify below is unsynchronised."
    return 0
  fi
  FOLLOWED_REFS="${FOLLOWED_REFS}${FOLLOWED_REFS:+ }${ref}"

  # THE ROW DOES NOT EXIST YET, and that is the first state worth waiting
  # through. The API enqueues; `run-delta-sync` opens the ledger row only once
  # a runner is actually executing it. An empty answer therefore means "no
  # runner yet", which is a different fact from `running` and from a pass that
  # ended — and if it never changes, the worker never took it: its log, which
  # this smoke reads at the end, says why.
  i=0
  status=""
  while [ $i -lt "$SYNC_POLLS" ]; do
    status="$(q "SELECT status FROM run WHERE tenant_id='$tenant' AND orchestrator_ref='$ref'")"
    case "$status" in succeeded|failed|cancelled) break ;; esac
    i=$((i + 1))
    sleep "$POLL_SLEEP"
  done

  case "$status" in
    succeeded)
      processed="$(q "SELECT coalesce(stats->>'itemsProcessed','?') FROM run WHERE tenant_id='$tenant' AND orchestrator_ref='$ref'")"
      echo "sync ($label): the pass finished after $((i * POLL_SLEEP))s — itemsProcessed=${processed}"
      ;;
    failed|cancelled)
      echo "sync ($label): the pass ended '$status' after $((i * POLL_SLEEP))s."
      echo "sync ($label): the verify below still runs, and what it reports is what a $status pass left behind."
      q "SELECT status, started_at, finished_at, left(stats::text,200) FROM run WHERE tenant_id='$tenant' AND orchestrator_ref='$ref'"
      ;;
    "")
      echo "sync ($label): no ledger row for orchestrator run ${ref} after $((SYNC_POLLS * POLL_SLEEP))s."
      echo "sync ($label): the enqueue was accepted and never ran — see the jobs on pg-boss, before the verdict, and the worker's log in the evidence."
      ;;
    *)
      echo "sync ($label): still '$status' after $((SYNC_POLLS * POLL_SLEEP))s — the verify below may read a half-copied target."
      ;;
  esac
}

# THE CONDITIONS, ACCEPTED. On an alpha stack (`OWNPACE_STAGE=alpha`, which
# live sets and this stack runs with) every door that stores a credential
# answers 409 `conditions_not_accepted` until the person pressing it has
# accepted the current version of each text (workplan 0139 T3). The app's
# screen asks; this gate is not a browser, so it records the acceptance the
# way the screen does — `POST /api/me/acceptance` with the versions the API
# itself names as current. Both demo people do it, because both press doors:
# the apply half creates migrations, and the Nextcloud door and the export
# archive create connections.
#
# DERIVED, NOT HARD-CODED. The versions come off `GET /api/me`'s own
# `acceptance.documents`, so when a text goes final and its number moves, this
# follows the API and the gate does not rot. A stack that asks nobody answers
# `acceptance_not_asked` (409) — that is the healthy answer off-alpha, and
# said, not failed.
note "the conditions, accepted (0139 T3)"
accept_conditions() { # accept_conditions <label> <token> — accept what the API asks of this person
  local label="$1" tok="$2" r code body
  r="$(http GET "$API/api/me" "$tok")"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" != "200" ]; then
    echo "$label: GET /api/me answered HTTP $code — the acceptance step cannot read what to accept."
    fail_at
    return
  fi
  local versions
  versions="$(jq -c '.acceptance.documents // empty | map({(.document): .version}) | add // empty' <<<"$body" 2>/dev/null)"
  if [ -z "$versions" ] || [ "$versions" = "null" ]; then
    echo "$label: this stack asks nobody to accept the texts (no acceptance on /api/me) — nothing to record."
    return
  fi
  r="$(http POST "$API/api/me/acceptance" "$tok" "{\"versions\": $versions, \"language\": \"en\"}")"
  code="${r%% *}"; body="${r#* }"
  case "$code" in
    200)
      echo "$label: accepted $(jq -r '.acceptance.documents[] | .document + \" \" + .version' <<<"$body" 2>/dev/null | paste -sd, -) (written: $(jq -r '.written' <<<"$body" 2>/dev/null))" ;;
    409)
      case "$body" in
        *acceptance_not_asked*) echo "$label: the stack stopped asking mid-run (acceptance_not_asked) — nothing to record." ;;
        *version_not_current*)
          echo "$label: the versions /api/me named are no longer current — ${body:0:200}"
          fail_at ;;
        *) echo "$label: acceptance refused — HTTP 409 ${body:0:200}"
          fail_at ;;
      esac ;;
    *)
      echo "$label: POST /api/me/acceptance answered HTTP $code — ${body:0:200}"
      fail_at ;;
  esac
}
accept_conditions "verify owner" "$VERIFY_TOKEN"
accept_conditions "apply owner" "$APPLY_TOKEN"

note "the list of who writes to a mailbox, as this stack is set (0188)"
# THE LIST OF WHO WRITES TO A MAILBOX IS OFF UNLESS THE STACK SAYS SO (workplan
# 0188 §8.7; ADR-0056). It may run on managed only once the privacy
# texts say it, so what a stack does by default is the thing to ask of the
# stack that runs: the API as it was started, behind its own sign-in.
#
# The API was started with `OWNPACE_WHO_WRITES` or without it (`api_env`, read
# from Docker). Without it, or with anything but exactly `true`: the first door
# says the list is off and names no mailbox, the yes is refused `not_enabled`
# for the demo's own migration, and the demo organisation has no list. With
# `true`, an operator turned it on for this stack: the first door must agree,
# and nothing is pressed, because this gate never reads a mailbox for a list.
#
# The yes names the notice a yes is given to now (CORRESPONDENT_NOTICE in
# packages/shared/src/correspondent-list.ts), so that what refuses it is the
# switch and nothing else. scripts/a-list-the-gate-found-switched-on.unit.test.ts
# holds the value here to that constant.
who_writes_as_set() { # who_writes_as_set <label> <token> <tenant> <mapping>
  local label="$1" tok="$2" tenant="$3" mapping="$4" set r code body lists
  set="$(api_env OWNPACE_WHO_WRITES 2>/dev/null || true)"
  r="$(http GET "$API/api/correspondents" "$tok")"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" != "200" ]; then
    echo "$label: GET /api/correspondents answered HTTP $code, and should say whether the list is on: ${body:0:200}"
    fail_at "the list of who writes: its first door did not answer"
    return
  fi
  if [ "$set" = "true" ]; then
    if [ "$(jq -r '.enabled' <<<"$body" 2>/dev/null)" = "true" ]; then
      echo "$label: the list of who writes is ON here, as this stack's OWNPACE_WHO_WRITES sets it. Nothing is pressed."
    else
      echo "$label: this stack sets OWNPACE_WHO_WRITES=true and the API says the list is off: ${body:0:200}"
      fail_at "the list of who writes: set on, and the API says off"
    fi
    return
  fi
  if [ "$(jq -c '[.enabled, .mailboxes]' <<<"$body" 2>/dev/null)" != '[false,[]]' ]; then
    echo "$label: OWNPACE_WHO_WRITES is not set to true on this stack, and the API does not say the list is off: ${body:0:200}"
    fail_at "the list of who writes: on without the switch"
    return
  fi
  r="$(http PUT "$API/api/correspondents/$mapping/consent" "$tok" '{"notice":"2026-12-26b"}')"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" != "409" ] || [ "$(jq -r '.error' <<<"$body" 2>/dev/null)" != "not_enabled" ]; then
    echo "$label: a yes for the list was not refused as not_enabled while the list is off: HTTP $code ${body:0:200}"
    fail_at "the list of who writes: a yes taken while off"
    return
  fi
  lists="$(q "SELECT count(*) FROM correspondent_list WHERE tenant_id = '${tenant}'")"
  if [ "$lists" != "0" ]; then
    echo "$label: the list is off and the demo organisation has ${lists:-no answer for how many} list(s) of who writes."
    fail_at "the list of who writes: a list while off"
    return
  fi
  echo "$label: the list of who writes is off, its yes is refused (not_enabled), and nothing is kept."
}
who_writes_as_set "apply owner" "$APPLY_TOKEN" "$APPLY_TENANT" "$APPLY_MAPPING"

# A HOLD ON THE DEMO'S OWN ORGANISATION, left by a run that died between the two
# halves of "THE SAME HOLD, ON ONE ORGANISATION" below: open, it refuses every
# sync this run is about to press. Only the demo's, because only the demo's is
# ever held by this gate: another organisation's hold is a person's.
q "UPDATE organisation_hold SET ended_at = now(), ended_by = 'smoke backstop'
    WHERE tenant_id = '${VERIFY_TENANT}' AND ended_at IS NULL" >/dev/null 2>&1 || true

note "SYNC before VERIFY — measure the target after a pass, never before one"
sync_and_wait "$VERIFY_TENANT" "$VERIFY_MAPPING" "$VERIFY_TOKEN" mail
sync_and_wait "$APPLY_TENANT" "$APPLY_MAPPING" "$APPLY_TOKEN" dav

# Tenant A — mail, against the demo Stalwart.
verify_mapping "$VERIFY_TENANT" "$VERIFY_SUB" "$VERIFY_MAPPING" mail mail

# ---------- MAIL, UNCHANGED BY A CONFIRMED ADDRESS CHANGE (workplan 0168 T8; ADR-0055 decision 4) ----------
#
# Prepare confirmed a row in tenant A's table changing ${ADDR_MAIL_OLD}, the
# From of its seeded message <seed-1@dev.local>, and the mail pass above ran
# with it. Mail is never changed, in any byte. So the message's raw bytes are
# hashed on the source and on the target, through the demo Stalwart's own IMAP,
# and every copy the target holds must hash as the source's: one copy, the same
# SHA-256. A rewritten header differs; a second copy, made because a rewrite
# changed the generated Message-ID's key material, is counted. The row is then
# taken back. On a run where prepare did not run there is no row, and this
# stands down, saying so.
if [ -n "${ADDR_MAIL_OLD:-}" ]; then
  note "mail, unchanged by a confirmed address change (0168 T8)"
  mail_hash() { # mail_hash <user> <password>
    IMAP_HOST="${SMOKE_STALWART_IMAP_HOST:-127.0.0.1}" IMAP_PORT="${SMOKE_STALWART_IMAPS_PORT:-1994}" IMAP_TLS=true \
      IMAP_USER="$1" IMAP_PASSWORD="$2" MESSAGE_ID='<seed-1@dev.local>' \
      node "${REPO_ROOT}/test/e2e/message-sha256.mjs"
  }
  src_copies="$(mail_hash source@dev.local "${STALWART_SOURCE_PASSWORD:-source_password}")" || src_copies=""
  dst_copies="$(mail_hash target@dev.local target_password)" || dst_copies=""
  src_sha="$(jq -r 'if length == 1 then .[0].sha256 else empty end' <<<"${src_copies:-[]}" 2>/dev/null || true)"
  dst_n="$(jq -r 'length' <<<"${dst_copies:-[]}" 2>/dev/null || echo 0)"
  dst_sha="$(jq -r '[.[].sha256] | unique | if length == 1 then .[0] else empty end' <<<"${dst_copies:-[]}" 2>/dev/null || true)"
  if [ -z "$src_copies" ] || [ -z "$dst_copies" ] || [ -z "$src_sha" ]; then
    echo "could not hash <seed-1@dev.local> on both accounts (source: ${src_copies:-unread}, target: ${dst_copies:-unread})"
    fail_at "the seeded message's bytes could not be read on both sides, so mail's being unchanged is unproven (0168 T8)"
  elif [ "$dst_n" = "1" ] && [ "$dst_sha" = "$src_sha" ]; then
    echo "<seed-1@dev.local>: one copy on the target, sha256 ${dst_sha}, the source's bytes exactly,"
    echo "  after a pass with a confirmed change of its sender ${ADDR_MAIL_OLD}"
  else
    echo "::error::THE SEEDED MESSAGE ON THE TARGET IS NOT THE SOURCE'S BYTES (ADR-0055 decision 4)."
    echo "  source  ${src_copies}"
    echo "  target  ${dst_copies}"
    fail_at "mail was changed, or copied twice, under a confirmed address change (0168 T8)"
  fi
  address_change_delete "$VERIFY_TOKEN" mail "$ADDR_MAIL_OLD"
fi

# ---------- MAIL, THREE SCANS UNDER ONE MESSAGE-ID (workplan 0092 T17) ----------
#
# A scanner can give every scan the same Message-ID. Of three scans in one folder
# the first arrived, and nobody was told of the others. Here somebody gets three of
# them in tenant A's old inbox, each sent at another moment, and does with them what
# people do:
#
#  1. they come in, and were read. After a pass each is in the new inbox, once;
#  2. one is marked unread. That one alone is unread there;
#  3. another is thrown away. The page with what was deleted in the old account asks
#     about that one, by its own name, and about none of the two that are still there;
#  4. *Delete it here too*: the worker takes that one out of the new inbox, and the
#     other two stay. Nothing is asked any more, and a pass later it is still so.
#
# What the two accounts hold is read over IMAP, never by the app's own word. The
# Message-ID is this run's own. The emails go out of both accounts again and their
# rows out of the ledger, and an earlier run's too.
note "mail, three scans under one Message-ID (0092 T17)"
SC_RUN="scans-$(date -u +%Y%m%d-%H%M%S)-$$"
SC_ROWS="i.tenant_id = '${VERIFY_TENANT}' AND i.mapping_id = '${VERIFY_MAPPING}' AND i.domain = 'email' AND i.display_name LIKE 'Scan % (scans-%'"

# sc_hand <old|new> <what> [scans] — what a person does in that account, or sees
# there: one line (test/e2e/several-emails-under-one-id.mjs).
sc_hand() {
  local user=source@dev.local password="${STALWART_SOURCE_PASSWORD:-source_password}"
  [ "$1" = old ] || { user=target@dev.local; password=target_password; }
  shift
  IMAP_HOST="${SMOKE_STALWART_IMAP_HOST:-127.0.0.1}" IMAP_PORT="${SMOKE_STALWART_IMAPS_PORT:-1994}" IMAP_TLS=true \
    IMAP_USER="$user" IMAP_PASSWORD="$password" MESSAGE_ID="<${SC_RUN}@scans.example>" \
    node "${REPO_ROOT}/test/e2e/several-emails-under-one-id.mjs" "$@" || echo "no answer"
}

# sc_lines — the lines about this run's scans on the page with what was deleted in
# the old account, each as its number, how that is known, and the handle it is pressed by.
sc_lines() {
  local code body
  read -r code body <<<"$(http GET "$API/api/migrations/$VERIFY_MAPPING/deletions" "$VERIFY_TOKEN")"
  [ "$code" = "200" ] || { echo "? ? ?"; return 0; }
  jq -r --arg m "$VERIFY_MAPPING" --arg run "(${SC_RUN})" \
    '[.[$m].confirmed[] | select((.displayName // "") | endswith($run)) | "\(.displayName | split(" ")[1]) \(.evidence) \(.naturalKeyHash)"] | sort | .[]' \
    <<<"$body" 2>/dev/null || echo "? ? ?"
}
sc_asked() { sc_lines | awk '{ printf "%s%s %s", (NR > 1 ? ", " : ""), $1, $2 }'; }

# sc_removes <number> — what the owner's *Delete it here too* on that scan came to:
# what its receipt says in the end, and otherwise the code.
sc_removes() {
  local code body hash i=0 state=""
  hash="$(sc_lines | awk -v n="$1" '$1 == n { print $3 }')"
  [ -n "$hash" ] || { echo "nothing: the page asks about no such scan"; return 0; }
  read -r code body <<<"$(http POST "$API/api/migrations/$VERIFY_MAPPING/deletions/$hash/apply" "$VERIFY_TOKEN" '{}')"
  [ "$code" = "202" ] || { echo "$code"; return 0; }
  while [ "$i" -lt "$POLLS" ]; do
    sleep "$POLL_SLEEP"
    i=$((i + 1))
    read -r code body <<<"$(http GET "$API/api/migrations/$VERIFY_MAPPING/deletions/$hash/receipt" "$VERIFY_TOKEN")"
    state="$(jq -r '.state // empty' <<<"$body" 2>/dev/null)"
    case "$state" in
      applied | refused | failed)
        jq -r '"\(.state) \(.kind // .code // "-")"' <<<"$body"
        return 0
        ;;
    esac
  done
  echo "a removal that was not over after $((i * POLL_SLEEP))s (${state:-unread})"
}

# sc_take_back — every scan of every run out of both accounts, and their rows.
sc_take_back() {
  local out
  out="$(sc_hand old remove) $(sc_hand new remove)"
  case "$out" in *"no answer"*) echo "taking the scans out of the two accounts answered '${out}'"; return 1 ;; esac
  q "DELETE FROM apply_receipt r USING item i WHERE r.tenant_id = i.tenant_id AND r.mapping_id = i.mapping_id AND r.natural_key_hash = i.natural_key_hash AND ${SC_ROWS}" >/dev/null &&
    q "DELETE FROM item i WHERE ${SC_ROWS}" >/dev/null
}

if ! sc_take_back; then
  fail_at "an earlier run's scans could not be taken back"
fi

# 1 AND 2. EACH ARRIVES, AND THE ONE MARKED UNREAD IS THE ONE THAT IS UNREAD.
SC_CAME=""
did="$(sc_hand old put 1 2 3)"
sync_and_wait "$VERIFY_TENANT" "$VERIFY_MAPPING" "$VERIFY_TOKEN" "mail, three scans"
came="$(sc_hand new list)"
did="${did}; $(sc_hand old unread 2)"
sync_and_wait "$VERIFY_TENANT" "$VERIFY_MAPPING" "$VERIFY_TOKEN" "mail, one of them unread"
marked="$(sc_hand new list)"
if [ "$came" != "1 read, 2 read, 3 read; in the bin: none" ]; then
  echo "the old account: '${did}'. The new account then holds of the three scans: '${came}' (expected '1 read, 2 read, 3 read; in the bin: none')"
  fail_at "of three emails under one Message-ID not each arrived once"
elif [ "$marked" != "1 read, 2 unread, 3 read; in the bin: none" ]; then
  echo "the old account: '${did}'. With one marked unread the new account holds: '${marked}' (expected '1 read, 2 unread, 3 read; in the bin: none')"
  fail_at "a mark on one of three emails under one Message-ID did not come to that one alone"
else
  SC_CAME=1
  echo "three scans under one Message-ID: each is in the new inbox once, and the one that was marked unread is the one that is unread there"
fi

# 3. ONE IS THROWN AWAY. ITS OWNER IS ASKED ABOUT THAT ONE, WHILE THE OTHER TWO ARE THERE.
SC_ASKED=""
if [ -n "$SC_CAME" ]; then
  did="$(sc_hand old throw-away 3)"
  asked=""
  for i in 1 2 3 4; do
    sync_and_wait "$VERIFY_TENANT" "$VERIFY_MAPPING" "$VERIFY_TOKEN" "mail, one of the three thrown away (${i})"
    asked="$(sc_asked)"
    [ -z "$asked" ] || break
  done
  held="$(sc_hand new list)"
  if [ "$asked" != "3 trashed" ]; then
    echo "the old account: '${did}'. The owner is asked about '${asked}' after ${i} passes (expected '3 trashed')"
    fail_at "of three emails under one Message-ID the one that was thrown away was not the one that is asked about"
  elif [ "$held" != "$marked" ]; then
    echo "the new account holds '${held}' before anybody answered (expected '${marked}')"
    fail_at "an email was removed that nobody pressed"
  else
    SC_ASKED=1
    echo "one was thrown away: the owner is asked about that one, by its own name, and about none of the two that are still there"
  fi
fi

# 4. IT IS REMOVED HERE TOO, AND THE OTHER TWO STAY.
if [ -n "$SC_ASKED" ]; then
  answered="$(sc_removes 3)"
  sync_and_wait "$VERIFY_TENANT" "$VERIFY_MAPPING" "$VERIFY_TOKEN" "mail, after the answer"
  held="$(sc_hand new list)"
  asked="$(sc_asked)"
  if [ "$answered" != "applied binned" ]; then
    echo "deleting it here too came to '${answered}' (expected 'applied binned'). The worker's log says why, at '[apply]'"
    fail_at "the removal of one of three emails under one Message-ID was not carried out"
  elif [ "$held" != "1 read, 2 unread; in the bin: 3 read" ] || [ -n "$asked" ]; then
    echo "the new account then holds '${held}' (expected '1 read, 2 unread; in the bin: 3 read'), and the owner is still asked about '${asked}'"
    fail_at "a removal of one of three emails under one Message-ID did not take that one alone"
  else
    echo "it was deleted here too: that one is in the new account's bin, the other two are in its inbox, and nothing is asked any more"
  fi
fi

if sc_take_back; then
  echo "the scans are taken out of both accounts, and their rows too"
else
  fail_at "the section of the three scans could not take back what it added"
fi

# Tenant B — calendar, contacts, files and tasks, against the demo Nextcloud.
# The same mapping the apply half then acts on.
#
# DELIBERATELY NOT ASSERTED `PASS`, and the reason is this script itself. The
# apply half removes one real item from the target every run and the tombstone
# is permanent, so the target legitimately lacks items the source still lists —
# `missingOnTarget` is EXPECTED here and grows by one per run. Asserting PASS
# would make the gate red for its own correct behaviour. What is asserted is
# the part that was missing: that each domain was CHECKED at all, and that the
# comparison had something in it.
#
# `tasks` joins the required list here, and this is the SIXTH place workplan
# 0113's fan-out reached. #750 made the engine walk every domain and taught
# both self-hosted gates to read every one; this call still named three by
# hand, so the managed gate would have gone on never asking about the task
# domain with a report that finally had the answer in it.
#
# The spelling is the report's, not the tick's: VERIFICATION_DOMAINS says
# `tasks`, the mapping config says `tasks`, the discovery domain says `task`
# and the ledger row says `task`. Four vocabularies, still four (flagged on
# #746, the owner's call) — this line speaks the report's.
verify_mapping "$APPLY_TENANT" "$APPLY_SUB" "$APPLY_MAPPING" dav calendar contacts files tasks

# ---------- APPLY half ----------
note "APPLY — mapping $APPLY_MAPPING (tenant $APPLY_TENANT, sub $APPLY_SUB)"
APPLY_RESULT="skipped-no-item"

if [ -z "$HASH" ]; then
  # NOT a skip. Found in the gate's first green run (e2e-managed #6, 2026-08-18):
  # this branch printed "SKIPPED", left `fail` untouched, and the verdict below
  # said "apply: skipped-no-item" and "SMOKE PASS" three lines apart. The header
  # of this file has always said success is verify `done` AND apply terminal —
  # so the code contradicted its own contract, and the half this script exists
  # to cover had never once run under CI.
  #
  # The precondition is nobody's accident: seed-managed.ts creates tenants,
  # connections and mappings but NO items. Only a real sync produces one.
  echo "no eligible item (status 'copied' or 'updated' with a target_ref id) on this mapping."
  echo "(and a recorded version: a removal without one is refused as version_unknown, 0149 T3)"
  echo "FAILING rather than skipping: an apply half that never ran proves nothing"
  echo "about the path it exists to cover, and a pass here would make this script"
  echo "the very thing it was written to catch."
  echo ""

  # SAY WHICH of the three it is. This message used to be one paragraph for
  # every way of having nothing to act on, and the three have entirely
  # different fixes — so telling them apart meant going and querying the box by
  # hand, which across runs #7, #8 and #9 is exactly what it cost. A refusal
  # that names a symptom and not a state is only half a refusal (rule 9).
  echo "what IS on this mapping:"
  TOTAL="$(q "SELECT count(*) FROM item WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING'")"
  COPIED="$(q "SELECT count(*) FROM item WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND status IN ('copied','updated')")"
  # Ours, with a handle, and no version: the one way to have nothing eligible
  # that 0149 T3 added. Told apart below, because its fix is not the sync's.
  HANDLED="$(q "SELECT count(*) FROM item WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND status IN ('copied','updated') AND coalesce(target_ref->>'id','') <> ''")"
  q "SELECT domain, status, count(*), count(*) FILTER (WHERE coalesce(target_ref->>'id','') <> '') AS with_target_id, count(*) FILTER (WHERE target_version IS NOT NULL) AS with_version FROM item WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' GROUP BY 1,2 ORDER BY 1,2" \
    | sed 's/^/  /'
  echo "  (total ${TOTAL:-0}, eligible ${COPIED:-0} — status copied or updated)"
  # Told apart from a copy failure, because the fixes have nothing in common.
  # See the TOMBSTONE branch below.
  SPENT="$(q "SELECT count(*) FROM item WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND status='tombstoned'")"
  echo ""

  # THE FIXTURES ARE STILL THERE, and we refused them on purpose. Checked FIRST
  # because it is the only branch where eligible items exist and the gate
  # declined them: every branch below explains an ABSENCE, and reading this
  # state as one of those sends the reader hunting a sync bug again — which is
  # precisely how run #20 was misread.
  FIXTURE_HASH="$(pick_fixture)"
  if [ -n "$FIXTURE_HASH" ]; then
    echo "DIAGNOSIS: eligible items exist, but only the FIXED demo fixtures — and this"
    echo "gate now REFUSES to spend one. Applying a deletion tombstones its natural key,"
    echo "classifyKnownItem never re-creates it, and the verify half measures those same"
    echo "fixtures. Spending one to make this run green degrades every later run: three"
    echo "runs of one stack on 2026-08-20 took files 66/66 -> 65/66 and calendar 3/3 ->"
    echo "1/3 doing exactly that, until verify FAILED. Passing here at that price is the"
    echo "same trade this script exists to refuse."
    echo "  ./deploy/compose/seed-demo-dav-content.sh --fresh   # keys no tombstone owns"
    echo "  # then let a sync tick copy them, and re-run this smoke"
    echo "(CI needs no hand-holding: SMOKE_PREPARE_APPLY=1 seeds --fresh in prepare.)"
  elif [ "${TOTAL:-0}" = "0" ]; then
    echo "DIAGNOSIS: the mapping has no items at all — nothing has ever synced here."
    echo "The demo seed creates tenants, connections and mappings but NO items, and"
    echo "setup-nextcloud-users.sh provisions ACCOUNTS with no calendar, contact or"
    echo "file content in them. Content comes from seed-demo-dav-content.sh, which"
    echo "setup-managed-demo.sh now runs at bring-up — so seeing this on a freshly"
    echo "bootstrapped stack means THAT step did not run or did not take."
    echo "  ./deploy/compose/seed-demo-dav-content.sh --verify   # is the content there?"
    echo "  ./deploy/compose/seed-demo-dav-content.sh            # put it there"
    echo "  # then let the scheduler's sync tick copy it, and re-run this smoke"
  elif [ "${COPIED:-0}" = "0" ] && [ "${SPENT:-0}" != "0" ]; then
    # THE RUN #20 FAILURE, and the reason it is not the branch below.
    #
    # This half applies a real deletion, `applyDeletion` writes
    # `status='tombstoned'`, and `classifyKnownItem` refuses forever to
    # re-create a tombstoned natural key. The bring-up seed writes FIXED keys,
    # so every green run spent one of six items and re-seeding could not give it
    # back. Run #19 spent the last; run #20 found nothing eligible and reported
    # "a product fault" — which sent the next reader hunting a copy bug in a
    # sync that had never once failed.
    echo "DIAGNOSIS: this mapping's fixture is SPENT, not broken. ${SPENT} of ${TOTAL:-0} items"
    echo "are 'tombstoned' — removed by an apply, which is what THIS SCRIPT does to one"
    echo "item every time it passes. A tombstoned natural key is never re-copied"
    echo "(classifyKnownItem: it cannot tell a change of mind from an erasure request),"
    echo "so re-seeding the FIXED demo keys cannot restore eligibility. Seed keys the"
    echo "ledger has never seen instead — which is what the prepare phase above does,"
    echo "and seeing this line means that phase did not run or did not take:"
    echo "  ./deploy/compose/seed-demo-dav-content.sh --fresh   # new UIDs and paths"
    echo "  # then enqueue a sync on this mapping and re-run this smoke"
  elif [ "${COPIED:-0}" = "0" ]; then
    echo "DIAGNOSIS: items exist, none is 'copied' or 'updated', and none is a spent"
    echo "tombstone either — a sync ran and the copying did not succeed. This is a"
    echo "product fault, not a missing fixture; the breakdown above says which domain"
    echo "and status it stalled in."
    # Paste-safe, for the reason bootstrap-managed.sh's remedy documents: the
    # names resolve INSIDE the container or not at all. The SQL carries single
    # quotes around the tenant id, so it goes in through a heredoc rather than
    # `-c` — nesting it in the `sh -c '...'` would end that quoting early.
    echo "  docker exec -i $DB_CONTAINER sh -c 'psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -At' <<'SQL'"
    echo "  SELECT level,message,at FROM run_event"
    echo "   WHERE tenant_id='$APPLY_TENANT'"
    echo "   ORDER BY at DESC LIMIT 20;"
    echo "SQL"
  elif [ "${HANDLED:-0}" != "0" ]; then
    echo "DIAGNOSIS: ${HANDLED} items are ours to remove and carry a target_ref id, but"
    echo "none recorded a version from the target. A removal without one is refused as"
    echo "version_unknown (workplan 0149 T3): nothing could tell whether somebody changed"
    echo "the copy since. Either the target returned no ETag on PUT, or these rows were"
    echo "written before versions were recorded; with_version above says which domains."
  else
    echo "DIAGNOSIS: there ARE eligible items, but none carries a target_ref id."
    echo "Something wrote the ledger row without the handle the target returned,"
    echo "which leaves an item that cannot be acted on and cannot be traced back."
    echo "That is a bug in the sync's ledger write, not a missing precondition."
  fi
else
  echo "eligible item hash: $HASH"
  # No switch to turn on: deleting by hand needs none since alpha.21 (ADR-0024,
  # amended 2026-11-25; workplan 0173). The apply runs on the smoke's fresh mapping.
  echo "fabricate deletion evidence (retracted below unless applied):"
  q "UPDATE item SET deletion_reported_at=now() WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND natural_key_hash='$HASH' AND deletion_reported_at IS NULL"

  TOK_A="$APPLY_TOKEN"
  read -r acode abody <<<"$(http POST "$API/api/migrations/$APPLY_MAPPING/deletions/$HASH/apply" "$TOK_A")"
  echo "apply: HTTP $acode"
  echo "$abody"
  if [ "$acode" = "202" ] || [ "$acode" = "200" ]; then
    i=0
    APPLY_RESULT="timeout"
    while [ $i -lt "$POLLS" ]; do
      sleep "$POLL_SLEEP"
      i=$((i + 1))
      read -r rcode rbody <<<"$(http GET "$API/api/migrations/$APPLY_MAPPING/deletions/$HASH/receipt" "$TOK_A")"
      state="$(json_state "$rbody")"
      if [ "$state" = "applied" ] || [ "$state" = "refused" ] || [ "$state" = "failed" ]; then
        echo "[poll $i] $rbody"
        APPLY_RESULT="$state"
        break
      fi
    done
    if [ "$APPLY_RESULT" = "timeout" ]; then
      echo "TIMEOUT after $((POLLS * POLL_SLEEP))s — landing the stuck receipt by hand:"
      q "UPDATE apply_receipt SET state='failed', finished_at=now(), reason='smoke-managed: landed by hand after $((POLLS * POLL_SLEEP))s poll timeout' WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND natural_key_hash='$HASH' AND state='queued'"
    fi
  else
    # A synchronous refusal (403/404) is the evaluator answering — legitimate.
    APPLY_RESULT="start-http-$acode"
  fi

  note "apply cleanup — retract evidence ONLY if never applied"
  # If the deletion WAS applied, the evidence must stand — retracting it would
  # leave an applied receipt pointing at an item that claims no deletion was
  # ever reported (a falsified record).
  q "UPDATE item SET deletion_reported_at=NULL WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND natural_key_hash='$HASH' AND NOT EXISTS (SELECT 1 FROM apply_receipt r WHERE r.tenant_id='$APPLY_TENANT' AND r.mapping_id='$APPLY_MAPPING' AND r.natural_key_hash='$HASH' AND r.state='applied')"

  echo "receipts for this item:"
  q "SELECT left(natural_key_hash,12), state, coalesce(kind,''), coalesce(code,''), left(coalesce(reason,''),80) FROM apply_receipt WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND natural_key_hash='$HASH' ORDER BY requested_at DESC LIMIT 3"

fi
# Outside the `if` on purpose — see the comment in its empty branch. Every
# APPLY_RESULT is judged here, `skipped-no-item` among them.
case "$APPLY_RESULT" in applied | refused) : ;; *) fail_at "the apply half neither applied nor refused — APPLY_RESULT=$APPLY_RESULT" ;; esac

# ---------- on pg-boss: what stands in for the runners (workplan 0167 T7) ----------
#
# Defined here, run only on a stack whose jobs run on pg-boss: worker_fit in
# the tasks' image's place, the rest in "the jobs on pg-boss", just before the
# verdict, once everything this run causes has been caused.
# scripts/smoke-managed-verdict.unit.test.ts runs each of them against stubs:
# the first real stack they meet is the E2E (managed) run of the switch-on.

# THE WORKER IS THE API'S IMAGE, WORKED AS THE API'S USER, HEALTHY, AND HOLDS
# NO OWNER'S URL. Asked of the running container, so it speaks for whatever
# compose started (its `user:` included), and only by /nodejs/bin/node, the
# distroless path: apps/worker/Dockerfile's FROM lines are apps/api/Dockerfile's,
# so it has no shell to ask `command -v`. Five things, each said, each failed
# by name: its Node is the one the preflights found the API running; it runs
# as uid 65532, distroless's nonroot; no shell starts in it; its health answers
# 200 on 127.0.0.1:3002 inside it; and of every postgres URL it was started
# with, JOBS_DATABASE_URL's role is ownpace_jobs through the pooler and none is
# the database owner's (POSTGRES_USER). Of its environment only names and
# roles are printed: the values carry passwords.
worker_fit() {
  local said rc started="" shell env line name rest role owner jobs_url="" owners=""
  said="$(docker exec "$WORKER_CONTAINER" /nodejs/bin/node --version 2>&1)" && rc=0 || rc=$?
  if [ "$rc" != 0 ] || [[ ! "$said" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo "the worker's /nodejs/bin/node could not be asked (exit ${rc}): ${said}"
    fail_at "the worker's Node could not be asked"
  elif [ "$said" != "$API_NODE_VERSION" ]; then
    echo "the worker runs Node ${said}, and the API ${API_NODE_VERSION}, apps/api/Dockerfile's ${WANT_NODE}:"
    echo "       apps/worker/Dockerfile's FROM lines are to be apps/api/Dockerfile's, or this worker was not built from this checkout"
    fail_at "the worker's Node is not the API's"
  else
    echo "the worker: Node ${said}, the API's"
  fi
  said="$(docker exec "$WORKER_CONTAINER" /nodejs/bin/node -e 'process.stdout.write(String(process.getuid()))' 2>&1)" && rc=0 || rc=$?
  if [ "$rc" = 0 ] && [ "$said" = 65532 ]; then
    echo "the worker: runs as uid 65532"
  else
    echo "the worker: its uid is '${said}' (exit ${rc}), not 65532, distroless's nonroot, which the API runs as"
    fail_at "the worker does not run as uid 65532"
  fi
  for shell in sh /bin/sh bash /bin/bash /busybox/sh; do
    if said="$(docker exec "$WORKER_CONTAINER" "$shell" -c true 2>&1)"; then
      started="${started}${started:+; }${shell} started"
    elif [[ ! "$said" =~ (executable file not found|no such file or directory) ]]; then
      started="${started}${started:+; }${shell} did not start, for another reason than its absence: ${said}"
    fi
  done
  if [ -n "$started" ]; then
    echo "the worker: ${started}. The API's image has no shell, so this is not an image built on its FROM lines"
    fail_at "the worker's image has a shell"
  else
    echo "the worker: no shell (sh, /bin/sh, bash, /bin/bash, /busybox/sh)"
  fi
  said="$(docker exec "$WORKER_CONTAINER" /nodejs/bin/node -e \
    "fetch('http://127.0.0.1:3002/health').then(r=>{console.log('HTTP '+r.status);process.exit(r.status===200?0:1)}).catch(e=>{console.log((e.cause&&e.cause.code)||e.name);process.exit(1)})" 2>&1)" && rc=0 || rc=$?
  if [ "$rc" = 0 ]; then
    echo "the worker: its health answers ${said} inside its container, so its runner has started"
  else
    echo "the worker: its health inside its container answered '${said}' (exit ${rc}), not HTTP 200: 503 is a runner starting or stopping"
    fail_at "the worker's health is not 200"
  fi
  if ! env="$(docker container inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$WORKER_CONTAINER" 2>&1)"; then
    echo "the worker's environment could not be read: ${env}"
    fail_at "the worker's environment could not be read"
    return 0
  fi
  owner="$(smoke_env_value POSTGRES_USER)"
  # As Compose reads it: env_value keeps double quotes, and a quoted owner
  # would match no URL's role, so this check would pass on nothing.
  owner="${owner#\"}"
  owner="${owner%\"}"
  owner="${owner:-openmigrate}"
  while IFS= read -r line; do
    name="${line%%=*}"
    rest="${line#*=}"
    [[ "$rest" =~ ^postgres(ql)?://([^:@/]+)[:@] ]] || continue
    role="${BASH_REMATCH[2]}"
    [ "$role" = "$owner" ] && owners="${owners}${owners:+, }${name}"
    if [ "$name" = JOBS_DATABASE_URL ]; then
      if [ "$role" = ownpace_jobs ] && [[ "$rest" =~ @pgbouncer:6432/ ]]; then jobs_url=fit; else jobs_url="role ${role}, $([[ "$rest" =~ @pgbouncer:6432/ ]] && echo 'through the pooler' || echo 'not through pgbouncer:6432')"; fi
    fi
  done <<<"$env"
  if [ "$jobs_url" = fit ]; then
    echo "the worker: JOBS_DATABASE_URL is ownpace_jobs's, through pgbouncer:6432"
  else
    echo "the worker: JOBS_DATABASE_URL is ${jobs_url:-not set}; it is to be ownpace_jobs's, through pgbouncer:6432 (JOBS_DB_PASSWORD)"
    fail_at "the worker's JOBS_DATABASE_URL is not ownpace_jobs's through the pooler"
  fi
  if [ -n "$owners" ]; then
    echo "the worker was started with the database owner's role (${owner}) in: ${owners}. The worker never gets the owner's URL"
    fail_at "the worker holds the owner's URL"
  else
    echo "the worker: no URL it was started with is the owner's (${owner})"
  fi
}

# THE QUEUES, AS THE CATALOG NAMES THEM: the task ids, as Trigger.dev knew them until alpha.18
# (packages/scheduler/src/pg-boss/catalog.ts, JOB_CATALOG), one a line.
catalog_queues() { # catalog_queues [catalog.ts] — the names; 1 and nothing when none can be read
  local f="${1:-${REPO_ROOT}/packages/scheduler/src/pg-boss/catalog.ts}" names
  [ -f "$f" ] || return 1
  names="$(sed -n '/^export const JOB_CATALOG = \[/,/^\] as const/p' "$f" | grep -oE "name: '[a-z][a-z0-9-]*'" | cut -d"'" -f2 | sort -u)"
  [ -n "$names" ] || return 1
  printf '%s\n' "$names"
}

# EVERY JOB THIS RUN SAW, COMPLETED, AND AT LEAST ONE: pg-boss's "no runner at
# all" is "no job ran" (workplan 0167 T7). Read from `pgboss.job` through the
# connection that reads the ledger (`q`): pg-boss 12.43.0 has no archive table,
# and keeps a finished job in `pgboss.job` until its deletion time, a week by
# default, so every job created since this smoke's start is there. By queue
# and state:
#  - a failed or cancelled job is a failure, its queue and count named (its
#    error is in the worker's log, in the evidence: a job's error can name a
#    host, and this stream is the public job log);
#  - a job waiting to retry is an attempt that failed, and a failure;
#  - a job somebody asked for (a queue with no row in `pgboss.schedule`)
#    still created or active, and ANY job waiting to retry, is waited for, up
#    to SMOKE_JOB_SETTLE_POLLS polls, and then a failure: this run left work
#    running behind it, or an attempt failed. A retry that completes inside
#    the wait is said beside its queue ("after a retry"), every time alike;
#  - a schedule's job still created or active is the next tick, and said;
#  - pg-boss's own queues, `__pgboss__*`, are judged as schedules are: its
#    timekeeper (schedules on, as the worker runs it) files one job on
#    `__pgboss__send-it` beside each schedule occurrence it sends, born
#    completed since pg-boss 12.40. The catalog names none of them, and a
#    failed or retrying one fails like any other;
#  - any other queue the catalog does not name is a failure: something
#    enqueued onto a queue no worker works;
#  - no job asked for that completed is a failure, the pg-boss form of "no
#    runner at all": the smoke's own passes run as such jobs;
#  - every runId this smoke followed (the API's 202s) is a pg-boss job id, a
#    UUID, of a job that completed, not a Trigger.dev `run_…`.
# WHOSE JOB IT IS. The OTA stack is long-lived and holds other organisations,
# whose migrations the sync tick passes on `run-delta-sync`, the queue the
# smoke's own passes use, with `{ tenantId, mappingId, domains }`. Run
# 45833930566 failed on one: a pass of a migration this run never touched,
# begun 9s before this check, still active after the wait. The job runner
# keeps that payload under `data.payload` (`{ payload, idem?, tags? }`,
# packages/scheduler/src/pg-boss/job-runner.ts), so the SQL below reads
# `j.data->'payload'->>'tenantId'`. Run 45887128804 failed on the same kind of
# pass because this read `j.data->>'tenantId'`, which no job has, and so judged
# every job this run's. So:
#  - this run's job is one whose payload names no organisation (`tenantId`
#    absent or empty), or names the demo's two, or an organisation that was
#    not on the stack when the smoke began; every rule above is about these;
#  - a job of an organisation that was (OTHER_TENANTS_SQL, read in the
#    preflights) is another organisation's, the sync tick's: said by queue and
#    state, counts only, never its ids; never waited for, and never a failure
#    for being created or active;
#  - but a failed, cancelled or retrying job is a failure whoever's it is, and
#    its line says whose: a pass that fails on this stack is a fault. A
#    retrying one is waited for, as before;
#  - each of this run's jobs still created or active at the end is named, its
#    queue, tenant and mapping ids (the demo's or the smoke's own) and how long
#    it has run, so the next such failure names its mapping in the public log;
#  - when the organisations could not be read, every job is this run's, as
#    before this rule, the preflights say so, and no job's ids are printed.
# to_fail_on_purpose <what *Sync now* answered> — the job it names is meant to end
# failed: a section took a password back, or filled an account up, and lets that
# pass meet it. The check of every job, at the end, is told by the job's id.
to_fail_on_purpose() {
  local id
  id="$(jq -r '.runId // empty' <<<"$1" 2>/dev/null)"
  [ -z "$id" ] || BROKEN_ON_PURPOSE="${BROKEN_ON_PURPOSE:-}${BROKEN_ON_PURPOSE:+ }${id}"
}

pgboss_jobs() {
  local queues rows i=0 waiting name state n retried sched mine completed=0 refs ref got settled=0 mine_sql left q_tenant q_mapping q_state q_secs broken=""
  # THIS RUN'S, as SQL on `j`. No `$`, double quote or backquote in it: `q`
  # hands its SQL to a shell inside double quotes. Without the organisations,
  # every job: a column test, not the constant `true`, which Postgres refuses
  # in the ORDER BY below ("non-integer constant in ORDER BY").
  mine_sql="j.name IS NOT NULL"
  [ -n "${OTHER_TENANTS_SQL:-}" ] && mine_sql="coalesce(j.data->'payload'->>'tenantId', '') NOT IN (${OTHER_TENANTS_SQL})"
  # THE PASSES THIS RUN BROKE ON PURPOSE (`to_fail_on_purpose`): two sections take
  # a password back and one fills an account up, each lets passes meet it, and
  # such a pass ends its job as failed. Each is left out of the counts by its id
  # and by nothing else, so every other failed job still fails the run, and asked
  # for by itself after them: a pass that did not fail there is a fault too.
  for ref in ${BROKEN_ON_PURPOSE:-}; do
    [[ "$ref" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] && broken="${broken} AND j.id <> '${ref}'"
  done
  if ! queues="$(catalog_queues)"; then
    echo "no queue could be read from packages/scheduler/src/pg-boss/catalog.ts's JOB_CATALOG, so which jobs are this stack's cannot be told"
    fail_at "the catalog's queues could not be read"
    return 0
  fi
  while :; do
    if ! waiting="$(q "SELECT count(*) FROM pgboss.job j WHERE j.created_on >= timestamptz '${SMOKE_STARTED_AT}' AND (j.state = 'retry' OR (j.state IN ('created', 'active') AND NOT EXISTS (SELECT 1 FROM pgboss.schedule s WHERE s.name = j.name) AND left(j.name, 10) <> '__pgboss__' AND ${mine_sql}))" 2>&1)"; then
      echo "pg-boss's jobs could not be read: ${waiting}"
      fail_at "pgboss.job could not be read"
      return 0
    fi
    [ "$waiting" = 0 ] && { settled=1; break; }
    [ "$i" -ge "$JOB_SETTLE_POLLS" ] && break
    i=$((i + 1))
    sleep "$POLL_SLEEP"
  done
  [ "$i" -gt 0 ] && echo "waited $((i * POLL_SLEEP))s for the jobs this run asked for to settle"
  if ! rows="$(q "SELECT j.name || '|' || j.state || '|' || count(*) || '|' || count(*) FILTER (WHERE j.retry_count > 0) || '|' || (EXISTS (SELECT 1 FROM pgboss.schedule s WHERE s.name = j.name) OR left(j.name, 10) = '__pgboss__') || '|' || (${mine_sql}) FROM pgboss.job j WHERE j.created_on >= timestamptz '${SMOKE_STARTED_AT}'${broken} GROUP BY j.name, j.state, (${mine_sql}) ORDER BY j.name, j.state, (${mine_sql}) DESC" 2>&1)"; then
    echo "pg-boss's jobs could not be read: ${rows}"
    fail_at "pgboss.job could not be read"
    return 0
  fi
  echo "pg-boss's jobs since ${SMOKE_STARTED_AT}, by queue and state:"
  [ -n "$rows" ] || echo "  (none)"
  while IFS='|' read -r name state n retried sched mine; do
    [ -n "$name" ] || continue
    [[ "$name" == __pgboss__* ]] && sched=true
    echo "  ${name}: ${n} ${state}$([ "${retried:-0}" != 0 ] && echo ", ${retried} after a retry")$([ "$mine" = false ] && echo ", another organisation's: the sync tick's, not this run's")"
    if [[ "$name" != __pgboss__* ]] && ! grep -qxF "$name" <<<"$queues"; then
      fail_at "${n} job(s) on '${name}', a queue the catalog does not name, so no worker works it"
      continue
    fi
    if [ "$mine" = false ]; then
      case "$state" in
        failed|cancelled) fail_at "${n} job(s) on ${name} of another organisation on this stack (the sync tick's, not this run's) ended ${state}: their error is in the worker's log, in the evidence" ;;
        retry) fail_at "${n} job(s) on ${name} of another organisation on this stack (the sync tick's, not this run's) are waiting to retry, so an attempt failed: its error is in the worker's log, in the evidence" ;;
      esac
      continue
    fi
    case "$state:$sched" in
      completed:false) completed=$((completed + n)) ;;
      completed:true) ;;
      failed:*|cancelled:*) fail_at "${n} job(s) on ${name} ended ${state}: their error is in the worker's log, in the evidence" ;;
      retry:*) fail_at "${n} job(s) on ${name} are waiting to retry, so an attempt failed: its error is in the worker's log, in the evidence" ;;
      created:true|active:true) echo "  (${name} is a schedule: its ${state} job is the next tick, not this run's)" ;;
      *)
        if [ "$settled" = 1 ]; then
          fail_at "${n} job(s) on ${name} are ${state}, begun after the wait had found nothing in flight: this run left work behind it"
        else
          fail_at "${n} job(s) on ${name} are still ${state} after $((i * POLL_SLEEP))s: this run left work behind it"
        fi ;;
    esac
  done <<<"$rows"
  # THIS RUN'S JOBS STILL IN FLIGHT, each by name: the demo's or the smoke's
  # own ids, never another organisation's. Without the organisations read,
  # whose a job is cannot be told, so the count above is all that is said.
  if [ "${OTHER_TENANTS_READ:-0}" = 1 ]; then
    if ! left="$(q "SELECT j.name || '|' || coalesce(j.data->'payload'->>'tenantId', '') || '|' || coalesce(j.data->'payload'->>'mappingId', '') || '|' || j.state || '|' || extract(epoch FROM now() - coalesce(j.started_on, j.created_on))::int FROM pgboss.job j WHERE j.created_on >= timestamptz '${SMOKE_STARTED_AT}' AND j.state IN ('created', 'active') AND NOT EXISTS (SELECT 1 FROM pgboss.schedule s WHERE s.name = j.name) AND left(j.name, 10) <> '__pgboss__' AND ${mine_sql} ORDER BY j.created_on" 2>&1)"; then
      echo "this run's jobs still in flight could not be named: ${left}"
    else
      while IFS='|' read -r name q_tenant q_mapping q_state q_secs; do
        [ -n "$name" ] || continue
        [[ "$q_tenant" =~ ^[0-9a-f-]{36}$ ]] || q_tenant="(none)"
        [[ "$q_mapping" =~ ^[0-9a-f-]{36}$ ]] || q_mapping="(none)"
        echo "  still ${q_state}: ${name}, tenant ${q_tenant}, mapping ${q_mapping}, $([ "$q_state" = active ] && echo "running for" || echo "waiting for") ${q_secs}s"
      done <<<"$left"
    fi
  else
    echo "the organisations on this stack were not read in the preflights, so every job above is judged as this run's, and none is named by its ids"
  fi
  for ref in ${BROKEN_ON_PURPOSE:-}; do
    [[ "$ref" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] || continue
    got="$(q "SELECT j.name || ' ' || j.state FROM pgboss.job j WHERE j.id = '${ref}'" 2>&1)"
    if [ "$got" = "run-delta-sync failed" ]; then
      echo "  run-delta-sync: 1 failed, as this run made it: it met a password this run had taken back"
    else
      fail_at "the pass that met a password this run had taken back is '${got}' on pg-boss, not failed"
    fi
  done
  if [ "$completed" = 0 ]; then
    echo "NO job somebody asked for completed on pg-boss during this smoke."
    fail_at "no job ran: no job this run asked for completed on pg-boss"
  fi
  refs=""
  for ref in $FOLLOWED_REFS; do
    if [[ ! "$ref" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]]; then
      fail_at "the API answered runId '${ref}', which is no pg-boss job id (a UUID): it enqueued on another runner"
      continue
    fi
    got="$(q "SELECT j.name || ' ' || j.state FROM pgboss.job j WHERE j.id = '${ref}'" 2>&1)"
    case "$got" in
      *' completed') refs="${refs}${refs:+, }${got% completed}" ;;
      '') fail_at "runId ${ref}, which the API answered, is no job in pgboss.job" ;;
      *) fail_at "runId ${ref}, which the API answered, is '${got}', not completed" ;;
    esac
  done
  [ -n "$refs" ] && echo "every runId this run followed is a pg-boss job that completed: ${refs}"
  return 0
}

# NO RUNNER CONTAINER STARTED ON THIS STACK SINCE THE SMOKE'S START. Read
# from the events stream kept since the start (EVENTS_FILE, WATCHER_PID,
# started with the run), not from `docker ps`, because AutoRemove takes a
# runner the moment it ends, and not from `docker events --until`, which
# replays only the daemon's last 256 events: a container start named runner-*
# whose container joined this stack's network. Another stack on this machine
# may run on Trigger.dev and start runners of its own, on its own network. A
# stream that stopped, or never started, saw nothing after it stopped, and is
# a failure.
no_runner_started() {
  local starts joined runners="" id cname
  if [ -z "${EVENTS_FILE:-}" ] || [ ! -f "$EVENTS_FILE" ] || [ -z "${WATCHER_PID:-}" ] || ! kill -0 "$WATCHER_PID" 2>/dev/null; then
    echo "the stream of Docker's events kept since ${SMOKE_STARTED_AT} is not running ($(head -c 300 "${EVENTS_FILE:-/dev/null}.err" 2>/dev/null)), so whether a runner started cannot be told"
    fail_at "Docker's events were not watched for the whole run"
    return 0
  fi
  starts="$(awk '$1 == "container" && $2 == "start" { print $3, $4 }' "$EVENTS_FILE")"
  joined="$(awk -v net="${COMPOSE_PROJECT}_ownpace-network" '$1 == "network" && $2 == "connect" && $4 == net { print $5 }' "$EVENTS_FILE")"
  while read -r id cname; do
    [[ "$cname" == runner-* ]] || continue
    grep -qxF "$id" <<<"$joined" && runners="${runners}${runners:+, }${cname}"
  done <<<"$starts"
  if [ -n "$runners" ]; then
    echo "runner containers started on this stack since ${SMOKE_STARTED_AT}: ${runners}. Its jobs run on pg-boss, so Trigger.dev is not stopped"
    fail_at "a Trigger.dev runner started on a pg-boss stack"
  else
    echo "no runner-* container started on this stack's network since ${SMOKE_STARTED_AT} ($(grep -c '^container start ' "$EVENTS_FILE") container start(s) watched)"
  fi
}

# THE JOBS' ROLE IS FIT, AND OWNS pgboss AND WHAT pg-boss PUT IN IT. The
# bring-up asks its whole question (db-roles.sh, db_roles_jobs_fit); this is the
# stack's short form of it, the way ownpace_system is asked below: no
# superuser, may create no role or database, does not replicate, no BYPASSRLS,
# logs in, NOINHERIT, a member of no role and no role a member of it, owns
# `pgboss`, may create no schema and nothing in `public`, and every relation
# in `pgboss` is its own: pg-boss installed its tables as the worker's role,
# not as the owner.
jobs_role_fit() {
  local got want='false|false|false|false|false|true|false|0|0|true|false|false|0'
  got="$(q "SELECT r.rolsuper || '|' || r.rolcreaterole || '|' || r.rolcreatedb || '|' || r.rolreplication || '|' || r.rolbypassrls || '|' || r.rolcanlogin || '|' || r.rolinherit || '|' || (SELECT count(*) FROM pg_auth_members m WHERE m.member = r.oid) || '|' || (SELECT count(*) FROM pg_auth_members m WHERE m.roleid = r.oid) || '|' || coalesce((SELECT (n.nspowner = r.oid)::text FROM pg_namespace n WHERE n.nspname = 'pgboss'), 'no schema') || '|' || has_database_privilege(r.oid, current_database(), 'CREATE') || '|' || has_schema_privilege(r.oid, 'public', 'CREATE') || '|' || (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'pgboss' AND c.relowner <> r.oid) FROM pg_roles r WHERE r.rolname = 'ownpace_jobs'" 2>&1 | tail -n1)"
  if [ "$got" = "$want" ]; then
    echo "ownpace_jobs: no superuser, may create no role or database, does not replicate, no BYPASSRLS, logs in, NOINHERIT, a member of no role and no role a member of it, owns pgboss and every relation in it, may create no schema and nothing in public"
  else
    fail_at "ownpace_jobs is not the role the bring-up makes (deploy/compose/jobs-role.sql): '${got:-<no such role>}' (superuser|createrole|createdb|replication|bypassrls|login|inherit|roles it belongs to|roles that belong to it|owns pgboss|may create a schema|may create in public|relations in pgboss it does not own; expected ${want})"
  fi
}


note "the worker's image is the API's: its Node, uid 65532, no shell, healthy, and no owner's URL (0167)"
worker_fit
# ---------- the identity provider, and the three answers to an invitation ----------
#
# WHY THIS SECTION EXISTS. Zitadel was added to managed.yml in #496 and was not
# in the bring-up's service list, so for three weeks it was defined, required in
# .env, interpolated by every compose command — and never started. Nothing
# invoked setup-zitadel.sh either. The gate went green the whole time and said
# precisely nothing about whether anybody could sign in (workplan 0099).
#
# WHAT THIS DOES NOT DO, said plainly because a gate that overstates itself is
# worse than one that is narrow. It does NOT drive a browser sign-in. Getting a
# real token out of Zitadel means its session API and an OIDC authorization code
# exchange, and that is worth doing — see 0099's "what is still owed". What is
# here is the half that can be asserted honestly: the issuer is RUNNING and
# serving the exact document `oidc.ts` and `auth.ts` both read, and the
# product's own invitation logic is exercised end to end through real HTTP.
note "identity provider"

# Read out of the API CONTAINER, the way JWT_SECRET is above — not out of .env.
# The question is what the running service verifies tokens against, and a file
# on the host is at best a claim about that. Read ONCE, at the top of this
# script, because the first token is minted long before this section runs.
ISSUER="$STACK_ISSUER"
if [ -z "$ISSUER" ]; then
  # Not a warning. JWT_ISSUER is written by setup-zitadel.sh, which the bring-up
  # now runs — its absence means that step did not happen, and a stack whose
  # sign-in was never configured is exactly what this section exists to catch.
  echo "the API has no JWT_ISSUER — setup-zitadel.sh has not provisioned this stack."
  fail_at
else
  # FROM INSIDE THE API CONTAINER, and this is the whole point of the check.
  #
  # Curling from the host would prove the wrong thing. `ZITADEL_EXTERNALDOMAIN`
  # defaults to `localhost`, so `JWT_ISSUER` becomes http://localhost:3126 —
  # which the HOST can reach, because the port is published, and which the API
  # container cannot, because there `localhost` is the API itself. A host-side
  # check would go green against a stack whose API can verify no token at all.
  #
  # The question is only ever "can the thing that verifies tokens reach the keys",
  # so it is asked from there.
  # ASKED WITH THE CLIENT THE API ITSELF USES, because the API image has neither
  # curl nor wget. It is distroless (0146 T13): node and no shell, node at
  # /nodejs/bin/node and off PATH, which is why the image's own HEALTHCHECK is
  # `/nodejs/bin/node -e "fetch(...)"` (apps/api/Dockerfile), and why this runs
  # `$API_NODE`, the path the preflights found.
  #
  # This check used `curl`, with `2>/dev/null || true` around it. So on every run
  # ever made, `sh: 1: curl: not found` became the empty string, the empty string
  # became an empty `.issuer`, and the empty `.issuer` was reported as "the API
  # cannot reach the issuer at all" — a conclusion this check had not measured
  # and, with no curl in the image, could never have measured. It was right by
  # accident in run #52 and would have said the same thing had the issuer been
  # perfectly reachable.
  #
  # THREE OUTCOMES, KEPT APART. "The probe could not run", "the issuer could not
  # be reached" and "the issuer answered X" are three different facts about three
  # different things, and only the last one is about the issuer (hard rule 10).
  idp_get() { # idp_get <url> — body on stdout; 0 ok, 22 non-2xx, 7 unreachable, else the exec failed
    docker exec "$API_CONTAINER" "$API_NODE" -e '
      fetch(process.argv[1], { signal: AbortSignal.timeout(10000) })
        .then(async (r) => {
          process.stdout.write(await r.text());
          process.exit(r.ok ? 0 : 22);
        })
        .catch((e) => {
          process.stderr.write(`${e.name}: ${e.message}` + (e.cause ? ` / ${e.cause}` : ""));
          process.exit(7);
        });
    ' "$1" 2>&1
  }

  # WHICH ADDRESS THE API ACTUALLY VERIFIES AGAINST, asked before anything is
  # asserted about it.
  #
  # `middleware/auth.ts` resolves the key source as
  # `JWT_JWKS_URI || discoverJwksUri(JWT_ISSUER)` — the variable SHORT-CIRCUITS
  # discovery, so when it is set the API never fetches a discovery document at
  # all. That escape hatch exists for a real topology: on a stack where
  # something fronts the provider, `JWT_ISSUER` is a public https name and
  # `managed.yml` gives the provider a network alias of exactly that name, so
  # from inside the network it resolves to the CONTAINER and a fetch asks for
  # 443 where nothing listens.
  #
  # This check asked for the discovery document regardless, and E2E (managed)
  # #82 is the bill: `connect ECONNREFUSED 172.23.0.11:443`, reported as "the
  # API cannot reach the issuer" on a stack whose API verifies tokens perfectly
  # — and whose readiness endpoint says `ok`, because #567 taught THAT probe the
  # same lesson and this one was left behind.
  #
  # SO EACH HALF IS ASKED FROM THE SIDE THAT CAN ANSWER IT (the correction of
  # #517, again). The key source is proved from the API container, because that
  # is the thing that must reach it. The discovery document is proved from the
  # HOST, because the browser is what reads it — `oidc.ts` fetches it to find
  # the authorization and token endpoints — and the host takes the browser's
  # path. Neither assertion is dropped; both move to a caller in a position to
  # make them.
  API_JWKS="$(api_env JWT_JWKS_URI 2>/dev/null || true)"

  if [ -n "$API_JWKS" ]; then
    idp_get "$API_JWKS" >/dev/null
    JWKS_RC=$?
    if [ "$JWKS_RC" -ne 0 ]; then
      echo "JWT_JWKS_URI '$API_JWKS' is not fetchable from the API (exit ${JWKS_RC}) — no token could be verified."
      fail_at
    else
      echo "jwks:   $API_JWKS (fetchable by the API; JWT_JWKS_URI is set, so discovery is not the API's path)"
    fi

    # The browser's half. `IDP_RESOLVE` is empty unless the issuer names a port,
    # in which case it pins that name to loopback — the same array `sign_in_as`
    # uses, so this takes exactly the route the gate's own sign-ins take.
    #
    # Asked again on no answer (#263, #264), so it now asks curl for the status
    # it needs to tell a 502 from the document, and takes it off again. No
    # answer at all is an empty document, as it always was.
    read_retrying curl -sS "${IDP_RESOLVE[@]}" -m 15 -w '\n%{http_code}' "${ISSUER%/}/.well-known/openid-configuration"
    HOST_DISC=""
    [ "$CURL_RC" -ne 0 ] || HOST_DISC="${CURL_OUT%$'\n'*}"
    HOST_DECLARED="$(jq -r '.issuer // empty' <<<"$HOST_DISC" 2>/dev/null || true)"
    if [ -z "$HOST_DECLARED" ]; then
      echo "the issuer serves no discovery document at ${ISSUER} from outside the stack:"
      echo "  ${HOST_DISC:0:300}"
      echo "The web app reads its authorization and token endpoints there, so a browser"
      echo "could not begin a sign-in at all."
      fail_at
    elif [ "$HOST_DECLARED" != "${ISSUER%/}" ] && [ "$HOST_DECLARED" != "$ISSUER" ]; then
      echo "the issuer at $ISSUER declares '$HOST_DECLARED' — sign-in would refuse this."
      fail_at
    else
      echo "issuer: $ISSUER (declares its own name, as a browser sees it)"
    fi
  else

  DISCOVERY="$(idp_get "${ISSUER%/}/.well-known/openid-configuration")"
  DISC_RC=$?
  case "$DISC_RC" in
    0) ;;
    7)  echo "the API cannot reach the issuer at $ISSUER — the fetch never got an answer:"
        echo "  $DISCOVERY"
        echo "The usual cause is an issuer whose ORIGIN the API can never present."
        echo "ZITADEL_EXTERNALDOMAIN=localhost makes it http://localhost:3126, which the"
        echo "host reaches through the published port and the API container cannot: there,"
        echo "localhost is the API. It has to be an address BOTH a browser and the API"
        echo "resolve, AND the one the provider was initialised with — Zitadel answers 404"
        echo "'Instance not found' to any other origin, so an internal shortcut is not one."
        fail_at ;;
    22) echo "the issuer at $ISSUER answered, but not with a discovery document:"
        echo "  ${DISCOVERY:0:300}"
        fail_at ;;
    *)  echo "this check could not run: asking the API container failed (exit ${DISC_RC})."
        echo "  ${DISCOVERY:0:300}"
        echo "That is a fact about the probe, not about the issuer — nothing here has been"
        echo "measured either way."
        fail_at ;;
  esac

  DECLARED="$(jq -r '.issuer // empty' <<<"$DISCOVERY" 2>/dev/null || true)"
  JWKS="$(jq -r '.jwks_uri // empty' <<<"$DISCOVERY" 2>/dev/null || true)"

  # Byte for byte, and that is the point: OIDC Discovery §4.3 says a document
  # declaring a different issuer is not this issuer, and both `oidc.ts` and
  # `auth.ts` refuse on a mismatch. A trailing slash is the difference between
  # a working sign-in and a refusal nobody can explain.
  if [ "$DISC_RC" -eq 0 ] && [ "$DECLARED" != "${ISSUER%/}" ] && [ "$DECLARED" != "$ISSUER" ]; then
    echo "the issuer at $ISSUER declares '$DECLARED' (as seen BY THE API) — sign-in would refuse this."
    fail_at
  elif [ "$DISC_RC" -eq 0 ]; then
    echo "issuer: $ISSUER (declares its own name)"
  fi

  # The keys the API verifies every token against. Discovery naming a jwks_uri
  # nothing serves is a stack that authenticates nobody, and it looks healthy.
  if [ "$DISC_RC" -eq 0 ]; then
    if [ -z "$JWKS" ]; then
      echo "the discovery document names no jwks_uri — no token could be verified."
      fail_at
    else
      idp_get "$JWKS" >/dev/null
      JWKS_RC=$?
      if [ "$JWKS_RC" -ne 0 ]; then
        echo "jwks_uri '$JWKS' is not fetchable from the API (exit ${JWKS_RC}) — no token could be verified."
        fail_at
      else
        echo "jwks:   $JWKS (fetchable)"
      fi
    fi
  fi
  fi
fi

note "an invitation, answered three ways"
#
# Accept, decline and SKIP, against the real API over real HTTP. Skip is the one
# worth stating: it makes NO call at all, so what is asserted is that an
# unanswered invitation is still there afterwards and still offered. A test that
# "skipped" by doing something would be testing the wrong thing.
#
# The tokens are minted with the API's own JWT_SECRET, like every other check in
# this script — this section is about the product's invitation logic, not about
# Zitadel's token endpoint. `email_verified` is asserted because the claim is
# what the policies key on: without it there is nothing to answer.
# INV_EMAIL, INV_SUB and INV_TOKEN are all set by "signing in" above, from a
# real sign-in where this stack has an issuer and from a minted token where it
# does not. The invitations below are addressed to that same email, which is
# what `pendingInvitations` matches on.

# THREE ORGANISATIONS OF THIS RUN'S OWN, by their ids and their names. The ids
# were the same in every run until 2026-12-30. The mail catcher keeps what
# earlier runs sent, so the mail about an earlier night's close answered for
# this one's, in the check that looks for it (*an access request, and the mail it
# produces*, below). The clock to the second is the last twelve digits of an id:
# two runs never work on one stack at a time.
#
# A run that died here left its three. The next one took them over, by those
# ids. Now it removes them first, by their name and the part of the id that stays.
ORG_RUN="$(date -u +%y%m%d%H%M%S)"
org_id() { printf '0099%04d-e29b-41d4-a716-%s' "$1" "$ORG_RUN"; }
T1="$(org_id 1)"
T2="$(org_id 2)"
T3="$(org_id 3)"
T1_NAME="Smoke Org 1 ${ORG_RUN}"
LEFT_ORGS="SELECT id FROM tenant WHERE name LIKE 'Smoke Org %' AND id::text LIKE '0099000_-e29b-41d4-a716-%'"
q "DELETE FROM tenant_member WHERE tenant_id IN (${LEFT_ORGS})" >/dev/null
q "DELETE FROM tenant WHERE id IN (${LEFT_ORGS})" >/dev/null

# Three open invitations, written the way granting an access request writes one:
# addressed to an email, holding a `pending:` placeholder nobody owns yet.
for n in 1 2 3; do
  q "INSERT INTO tenant (id, name, status) VALUES ('$(org_id "$n")', 'Smoke Org ${n} ${ORG_RUN}', 'active')" >/dev/null
  q "INSERT INTO tenant_member (tenant_id, user_id, email, role, status, invited_at)
     VALUES ('$(org_id "$n")', 'pending:smoke-$$-${n}', '${INV_EMAIL}', 'owner', 'invited', now())" >/dev/null
done

ME="$(http GET "$API/api/me" "$INV_TOKEN")"
offered="$(printf '%s' "${ME#* }" | grep -o '"tenantId"' | wc -l | tr -d ' ')"
echo "offered: $offered invitation(s) before answering"
if [ "${ME%% *}" != "200" ] || [ "$offered" -lt 3 ]; then
  # Reporting, not claiming: /api/me used to BIND every invitation on sight,
  # which is the behaviour 0099 removed. Three written, three offered.
  echo "expected /api/me to OFFER three invitations, got: $ME"
  fail_at
fi

acc="$(http POST "$API/api/invitations/${T1}/accept" "$INV_TOKEN")"
dec="$(http POST "$API/api/invitations/${T2}/decline" "$INV_TOKEN")"
# T3 IS THE SKIP. Deliberately no request.

echo "accept:  $acc"
echo "decline: $dec"
[ "${acc%% *}" = "200" ] || { echo "accepting an invitation failed"; fail_at; }
[ "${dec%% *}" = "200" ] || { echo "declining an invitation failed"; fail_at; }

s1="$(q "SELECT status FROM tenant_member WHERE tenant_id='${T1}' AND email='${INV_EMAIL}'")"
u1="$(q "SELECT user_id FROM tenant_member WHERE tenant_id='${T1}' AND email='${INV_EMAIL}'")"
s2="$(q "SELECT status FROM tenant_member WHERE tenant_id='${T2}' AND email='${INV_EMAIL}'")"
u2="$(q "SELECT user_id FROM tenant_member WHERE tenant_id='${T2}' AND email='${INV_EMAIL}'")"
s3="$(q "SELECT status FROM tenant_member WHERE tenant_id='${T3}' AND email='${INV_EMAIL}'")"
echo "accepted -> ${s1} (${u1})   declined -> ${s2} (${u2})   skipped -> ${s3}"

[ "$s1" = "active" ] || { echo "accepting did not make the membership active"; fail_at; }
[ "$u1" = "$INV_SUB" ] || { echo "accepting did not bind the subject"; fail_at; }
[ "$s2" = "declined" ] || { echo "declining did not record the refusal"; fail_at; }
# The property migration 0008's WITH CHECK exists to guarantee: a refusal names
# nobody. If this ever reads a real subject, the database stopped enforcing it.
case "$u2" in
  pending:*) ;;
  *) echo "declining BOUND the decliner ($u2) — it must leave the pending id"; fail_at ;;
esac
[ "$s3" = "invited" ] || { echo "the skipped invitation did not stay open (got '$s3')"; fail_at; }

# And it is still OFFERED, which is what makes skipping a deferral rather than a
# quiet loss. One left: the accepted one is a membership now, the declined one
# is answered.
ME_AFTER="$(http GET "$API/api/me" "$INV_TOKEN")"
left="$(printf '%s' "${ME_AFTER#* }" | grep -o '"invitations":\[[^]]*\]' | grep -o '"tenantId"' | wc -l | tr -d ' ')"
echo "still offered after answering: $left"
[ "$left" = "1" ] || { echo "expected exactly the skipped invitation to remain, got $left"; fail_at; }

note "closing a tenant, and changing your mind"
#
# OFFBOARDING, which nothing in either gate had ever exercised — and it is the
# path with the most weight behind it: a closure starts an erasure clock, and
# `purge_after` is the date somebody's data stops existing. `close` and `reopen`
# were shipped with integration tests and nothing that ran them against a live
# stack, RLS, and a real tenant row.
#
# It runs on T1 — the tenant the invitation above ACCEPTED, so the subject is an
# active owner there, which is what `requireRole('owner')` wants — and it is
# reopened immediately. The tenant is deleted a few lines below either way, so
# this borrows a fixture that was already being taken back rather than inventing
# one that needs its own cleanup.
# SEVEN DAYS, not zero. `windowDays: 0` erases at the next purge and cannot be
# undone — so the one value that would make the reopen below meaningless is the
# one this must never send. Seven also gives the `purge_after > closed_at`
# assertion an actual window to check.
cls="$(http POST "$API/api/tenants/${T1}/close" "$INV_TOKEN" '{"windowDays":7}')"
echo "close:  $cls"
[ "${cls%% *}" = "200" ] || { echo "closing a tenant failed"; fail_at; }

# The ROW, not the response. A 200 describing a closure that was never recorded
# is the shape of failure this whole script exists to catch, and the closure row
# is what the purge job actually reads.
closed="$(q "SELECT count(*) FROM tenant_closure WHERE tenant_id='${T1}'")"
due="$(q "SELECT purge_after > closed_at FROM tenant_closure WHERE tenant_id='${T1}'")"
echo "closure rows: ${closed:-0}   purge_after is after closed_at: ${due:-<none>}"
[ "${closed:-0}" = "1" ] || { echo "the close wrote no closure row — nothing would ever purge"; fail_at; }
# A window that ends before it starts would purge immediately, which is the one
# way this path can quietly become destructive.
[ "${due:-f}" = "t" ] || { echo "purge_after is not after closed_at — that window is not a window"; fail_at; }

# WHAT EVERY MEMBER READS (workplan 0144 T8). The app says at the top of each
# page that the organisation was closed, and its owner reads the close's answer
# again after a reload, both from this one read. The days are the close's own,
# so the two have to be the same day.
closure="$(http GET "$API/api/tenants/${T1}/closure" "$INV_TOKEN")"
promised="$(jq -r '.purgeAfter // empty' <<<"${cls#* }" 2>/dev/null || true)"
read_back="$(jq -r 'select(.closed == true) | .purgeAfter // empty' <<<"${closure#* }" 2>/dev/null || true)"
echo "closure read back: ${closure%% *}   erased from: ${read_back:-<none>}"
[ "${closure%% *}" = "200" ] && [ -n "$read_back" ] && [ "$read_back" = "$promised" ] ||
  { echo "the closure read back is not the close's own (promised: ${promised:-<none>})"; fail_at; }

# A SECOND CLOSE IS REFUSED (0006 §X, RSK-01 F11). Its window stands until a
# reopen undoes it; before alpha.27 a second close wrote a second erasure
# request beside the first, and the purge completed both. Counted before and
# after, so a request an earlier run left standing is not blamed on this one.
standing_sql="SELECT count(*) FROM erasure_record WHERE tenant_ref = encode(sha256(convert_to('${T1}', 'UTF8')), 'hex') AND purged_at IS NULL AND withdrawn_at IS NULL AND window_days <> -1"
standing_before="$(q "$standing_sql")"
again="$(http POST "$API/api/tenants/${T1}/close" "$INV_TOKEN" '{"windowDays":30}')"
echo "close again: $again"
[ "${again%% *}" = "409" ] || { echo "a second close of a closed tenant was not refused"; fail_at; }
standing_after="$(q "$standing_sql")"
echo "erasure requests standing before and after it: ${standing_before:-?} ${standing_after:-?}"
[ -n "$standing_before" ] && [ "$standing_before" = "$standing_after" ] ||
  { echo "the refused close wrote an erasure request"; fail_at; }

reo="$(http POST "$API/api/tenants/${T1}/reopen" "$INV_TOKEN")"
echo "reopen: $reo"
[ "${reo%% *}" = "200" ] || { echo "reopening a closed tenant failed"; fail_at; }
still="$(q "SELECT count(*) FROM tenant_closure WHERE tenant_id='${T1}'")"
echo "closure rows after reopen: ${still:-?}"
# The point of reopen is that the clock STOPS. A reopen that leaves the row
# behind is a tenant that gets erased on schedule despite having been reopened.
[ "${still:-1}" = "0" ] || { echo "reopen left the closure row — the erasure clock is still running"; fail_at; }

closure="$(http GET "$API/api/tenants/${T1}/closure" "$INV_TOKEN")"
[ "$(jq -r '.closed' <<<"${closure#* }" 2>/dev/null || true)" = "false" ] ||
  { echo "after the reopen the app still reads it as closed: ${closure}"; fail_at; }

# Clean up after itself. This gate runs nightly against a long-lived stack, and
# a smoke that leaves rows behind grows the thing it is measuring.
for t in "$T1" "$T2" "$T3"; do
  q "DELETE FROM tenant_member WHERE tenant_id='${t}' AND email='${INV_EMAIL}'" >/dev/null
  q "DELETE FROM tenant WHERE id='${t}'" >/dev/null
done

# ---------- the knock, and the mail nobody was getting ----------
#
# WHY THIS SECTION EXISTS. `POST /api/access-requests` inserted a row, wrote one
# log line and told nobody: there was no `access_requested` event at all, and
# SMTP was unconfigured on top of that. Somebody filled in the form on the live
# site and heard nothing, which was correct behaviour and useless behaviour at
# once (workplan 0099). No gate had ever asserted that this product can send a
# single email — the rendering is unit-tested exhaustively, and the wire was
# never exercised.
#
# WHAT MAKES IT ASSERTABLE. `mailpit` catches everything this stack sends and
# delivers nothing outward, so the gate can read what was sent without any run
# ever reaching a real inbox. The API shapes below are read from Mailpit's own
# source rather than guessed: `GET /api/v1/search?query=…` answers with
# `messages_count` and a `messages` array whose items carry Go field names —
# `Subject`, `To`, `Snippet` — because `MessageSummary` declares no JSON tags.
#
# The address is unique per run so this asserts on THIS request's mail, not on
# something a previous run left behind, and nothing is deleted: a smoke that
# empties the catcher would wipe whatever an operator was looking at. What
# makes it unique is SMOKE_MAIL_RUN below, and the note there is about why the
# obvious way to build it is not enough.
note "an access request, and the mail it produces"

# THE BIND IS A SETTING, SO THE ADDRESS IS DERIVED RATHER THAN ASSUMED.
#
# #574 made the publish interface configurable: `MAILPIT_BIND` lets an operator
# reach the catcher over a private mesh without a tunnel every time, and the
# shipped default stays loopback for everybody who does not ask. This line
# hard-coded `localhost` anyway — so the day somebody took the documented
# option, both mail assertions below started answering "mailpit is not
# answering", and E2E (managed) #84 went red on a stack whose mail was fine.
#
# A DOCUMENTED SETTING THAT BREAKS THE GATE IS A BUG IN THE GATE. The failure
# also pointed the wrong way: "the mail path is unproven" reads as the API not
# sending, which is the one thing it was not.
#
# READ OUT OF .env, not out of the environment. This script sources no `.env`
# (see the SMTP_HOST line further down, which says so and does it this way), so
# `${MAILPIT_PORT:-3127}` was never the setting — it was the default wearing a
# variable's clothes, and would have missed a moved PORT exactly as it missed
# the moved BIND.
mailpit_bind="$(smoke_env_value MAILPIT_BIND)"
mailpit_port="$(smoke_env_value MAILPIT_PORT)"
# 0.0.0.0 is every interface, and every interface includes loopback — so it is
# still reachable here. A mesh address is not: that publish replaces loopback
# rather than adding to it, which is the case that went red.
case "$mailpit_bind" in
  '' | 127.0.0.1 | 0.0.0.0 | '[::]') mailpit_host=localhost ;;
  *) mailpit_host="$mailpit_bind" ;;
esac
MAILPIT="${SMOKE_MAILPIT:-http://${mailpit_host}:${mailpit_port:-3127}}"
# AND A PID COMES BACK, WHICH IS WHY THIS IS NOT JUST `$$`. The paragraph above
# promises these addresses name THIS run's mail. `$$` alone does not keep that
# promise: the managed gate deliberately runs against a long-lived stack and
# never does `down -v` (e2e-managed.yml says why), so Mailpit still holds what
# earlier runs sent, and a repeated pid makes a previous run's message answer
# for this one. That is a FALSE PASS in the one assertion written to catch
# "nobody was told" — the gate would be greenest exactly when the mail path had
# broken. A timestamp beside the pid is what BALANCE_TAG already does, for this
# same reason.
SMOKE_MAIL_RUN="$(date -u +%Y%m%d%H%M%S)-$$"
knock="smoke-knock-${SMOKE_MAIL_RUN}@example.invalid"

# mail_came <what to search for> <its subject, a pattern> [<who it went to>] — 0
# once the catcher holds such a mail, looked for during 20 seconds: some go after
# the answer to the press that made them, and a mail server is a network hop.
# What is searched for has to be this run's own, for the reason above. A guard
# reads every search this script makes for that
# (scripts/the-mail-the-issuer-could-not-send.unit.test.ts).
mail_came() {
  local i=0 found=""
  while [ "$i" -lt 20 ]; do
    found="$(curl -fsS --get "${MAILPIT}/api/v1/search" --data-urlencode "query=$1" \
      | jq -r --arg subject "$2" --arg to "${3:-}" '[.messages[]?
          | select(.Subject | test($subject))
          | select($to == "" or ([.To[]?.Address] | index($to) != null))] | length' 2>/dev/null)"
    [ "${found:-0}" != "0" ] && return 0
    sleep 1
    i=$((i + 1))
  done
  return 1
}

if ! curl -fsS -o /dev/null "${MAILPIT}/api/v1/messages"; then
  # Not skipped quietly. The catcher is in managed.yml and in the bring-up's
  # service list; if it is not answering, the mail path is unproven and this
  # gate must say so rather than pass by omission.
  echo "mailpit is not answering at ${MAILPIT} — the mail path is unproven"; fail_at
else
  knock_code="$(curl -fsS -o /tmp/knock.$$ -w '%{http_code}' -X POST "${API}/api/access-requests" \
    -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg e "$knock" '{email:$e, locale:"en", tier:"Small", organisation:"Smoke BV"}')" \
    || echo 000)"
  [ "$knock_code" = "201" ] ||
    { echo "the front door refused a request: HTTP ${knock_code} $(head -c 200 /tmp/knock.$$ 2>/dev/null)"; fail_at; }
  rm -f "/tmp/knock.$$"

  # The send happens inside the request, so one look would usually do — but a
  # mail server is a network hop and a gate that flakes gets ignored. Bounded,
  # and it reports the wait it actually did rather than a number in a comment.
  caught=0
  for _ in $(seq 1 20); do
    caught="$(curl -fsS --get "${MAILPIT}/api/v1/search" --data-urlencode "query=${knock}" \
      | jq -r '.messages_count // 0')"
    [ "${caught:-0}" != "0" ] && break
    sleep 1
  done

  if [ "${caught:-0}" = "0" ]; then
    # The exact failure this section was written for: a request recorded, and
    # nobody told. Names where to look, because "no mail" is the symptom of at
    # least three different causes.
    echo "nobody was told about ${knock}: no mail reached mailpit within 20s."
    echo "  Check SMTP_HOST/NOTIFY_FROM/NOTIFY_TO in .env, and the api container's log"
    echo "  for '[access-request] nobody was told' — the request itself is recorded."
    fail_at
  else
    # Not merely "a mail exists". The operator's mail must be the one that
    # arrived, and it must carry the address they have to reply to.
    hit="$(curl -fsS --get "${MAILPIT}/api/v1/search" --data-urlencode "query=${knock}" \
      | jq -r '.messages[0] // empty')"
    subject="$(jq -r '.Subject // empty' <<<"$hit")"
    case "$subject" in
      *"asked for access"*|*"vraagt toegang"*) : ;;
      *) echo "mail arrived but is not the knock: subject '${subject}'"; fail_at ;;
    esac
    # Addressed to NOTIFY_TO, never to the person who asked. Mailing the
    # applicant their own request would leak the operator's channel.
    to_applicant="$(jq -r --arg k "$knock" '[.To[]?.Address] | index($k) // empty' <<<"$hit")"
    [ -z "$to_applicant" ] ||
      { echo "the knock mail was addressed to the applicant (${knock}), not to NOTIFY_TO"; fail_at; }
    echo "    the operator was told: '${subject}'"
  fi

  # AND OF THE CLOSE ABOVE (workplan 0144 T8). Two steps of an erasure are the
  # operator's by hand, and an owner who closes their own organisation tells
  # nobody else. T1 is this run's own, so its id finds this run's mail.
  if mail_came "${T1}" "closed by its owner"; then
    echo "    the operator was told of the close"
  else
    echo "the operator was not told that organisation ${T1} was closed: no such mail within 20s."
    echo "  The api container's log says why, at '[close] organisation ${T1}'."
    fail_at
  fi

  # AND ITS OWN PEOPLE WERE TOLD (workplan 0189 T22): its active owners and
  # admins, in its language, with its name in the subject. Here that is one
  # person, the one who pressed.
  if mail_came "\"${T1_NAME}\"" "is (closed|gesloten)$" "${INV_EMAIL}"; then
    echo "    and so was the organisation's own owner"
  else
    echo "the owner of '${T1_NAME}' was not told that it was closed: no such mail to them within 20s."
    echo "  The api container's log says why, at '[close] organisation ${T1}'."
    fail_at
  fi
fi

# ---------- an owner invites somebody by mail, and they join (workplan 0156 T3) ----------
#
# The three answers to an invitation are walked further up, on rows this script
# writes itself. Nothing had pressed the button that makes one on a running
# stack, and what it starts is somebody else's first sight of this product: a
# mail they never asked for, in the name of somebody they know.
#
#  1. the demo owner invites this run's own person as an admin, as the Team page
#     does, and is answered that the mail went;
#  2. THE MAIL IS THEIRS: to that address and no other, in the inviter's name,
#     with the address to sign in with. Its link ends in that same address, for
#     the page to fill in, and no link in it holds anything that signs in.
#     Inviting them twice is refused, and so is *Send again* right after it;
#  3. they sign in, are offered that organisation with who invited them, and
#     join it: the Team page has them as an admin;
#  4. the owner takes them out: the app offers them nothing any more, and that
#     organisation's pages are shut to them.
note "an owner invites somebody by mail, and they join (0156 T3)"
IV_MEMBERS="$API/api/tenants/${APPLY_TENANT}/members"
IV_ID=""
IV_JOINED=""

# iv_on_the_team — "<role> <status>" of their row on the Team page, as the owner
# reads it; nothing where they are not on it.
iv_on_the_team() {
  local code body
  read -r code body <<<"$(http GET "$IV_MEMBERS" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "? $code"; return 0; }
  jq -r --arg e "$INV_EMAIL" '.members[]? | select(.email == $e) | "\(.role) \(.status)"' <<<"$body" 2>/dev/null
}

# iv_offered — "<name of who invited> <role>" of that organisation's open
# invitation, as the person invited reads it; nothing where none is offered.
iv_offered() {
  local body
  read -r _ body <<<"$(http GET "$API/api/me" "$INV_TOKEN")"
  jq -r --arg t "$APPLY_TENANT" '.invitations[]? | select(.tenantId == $t) | "\(.invitedBy.email // "nobody") \(.role)"' <<<"$body" 2>/dev/null
}

q "DELETE FROM tenant_member WHERE tenant_id = '${APPLY_TENANT}' AND email = '${INV_EMAIL}'" >/dev/null
read -r _ body <<<"$(http GET "$API/api/me" "$APPLY_TOKEN")"
IV_FROM="$(jq -r '.email // empty' <<<"$body" 2>/dev/null)"

# 1. THE BUTTON.
IV_BODY="$(jq -nc --arg e "$INV_EMAIL" '{email:$e, role:"admin"}')"
read -r code body <<<"$(http POST "$IV_MEMBERS" "$APPLY_TOKEN" "$IV_BODY")"
IV_ID="$(jq -r '.id // empty' <<<"$body" 2>/dev/null)"
if [ "$code" != "201" ] || [ -z "$IV_ID" ] || [ "$(jq -r '.notified // empty' <<<"$body")" != "sent" ]; then
  echo "inviting answered $code: $(jq -c '{id, status, notified, error}' <<<"$body" 2>/dev/null || echo "${body:0:200}")"
  fail_at "an owner could not invite somebody by mail"
fi

# 2. THE MAIL, AND WHAT IS REFUSED BESIDE IT.
if [ -n "$IV_ID" ]; then
  mail=""
  if mail_came "\"${INV_EMAIL}\"" "invites you|nodigt u uit" "$INV_EMAIL"; then
    id="$(curl -fsS --get "${MAILPIT}/api/v1/search" --data-urlencode "query=\"${INV_EMAIL}\"" |
      jq -r '[.messages[]? | select(.Subject | test("invites you|nodigt u uit"))] | if length == 1 then .[0].ID else empty end')"
    [ -z "$id" ] || mail="$(curl -fsS "${MAILPIT}/api/v1/message/${id}")"
  fi
  if [ -z "$mail" ]; then
    fail_at "who was invited did not get one mail about it within 20s"
  elif ! jq -e --arg from "$IV_FROM" --arg to "$INV_EMAIL" \
    '("#register=" + ($to | @uri)) as $own
     | ($from != "") and (.Subject | contains($from)) and (.Text | contains($to))
     and ([.Text | scan("https?://[^\\s<>]+")] | any(endswith($own))
          and all(split($own) | join("") | test("[?#&=][^\\s]{20,}") | not))' >/dev/null 2>&1 <<<"$mail"; then
    echo "its subject: $(jq -r '.Subject // empty' <<<"$mail" | tr -d '\r\n' | cut -c1-120)"
    fail_at "the invitation's mail does not say who invited, or with which address to sign in, or a link in it holds more than that address"
  else
    echo "the mail reached who was invited, in the inviter's name, and signs nobody in"
  fi
  read -r twice _ <<<"$(http POST "$IV_MEMBERS" "$APPLY_TOKEN" "$IV_BODY")"
  read -r soon _ <<<"$(http POST "$IV_MEMBERS/$IV_ID/resend" "$APPLY_TOKEN" '{}')"
  if [ "$twice $soon" = "409 429" ]; then
    echo "inviting them twice is refused, and so is sending it again right away"
  else
    echo "a second invitation answered ${twice}, and Send again right after the first mail ${soon} (expected 409 and 429)"
    fail_at "somebody could be invited twice, or mailed twice in a row"
  fi

  # 3. THEY JOIN.
  offered="$(iv_offered)"
  read -r code body <<<"$(http POST "$API/api/invitations/${APPLY_TENANT}/accept" "$INV_TOKEN")"
  team="$(iv_on_the_team)"
  if [ "$offered" = "$IV_FROM admin" ] && [ "$code" = "200" ] && [ "$team" = "admin active" ]; then
    IV_JOINED=1
    echo "they were offered it with who invited them, joined it, and the Team page has them as an admin"
  else
    echo "offered by the inviter as an admin: $([ "$offered" = "$IV_FROM admin" ] && echo yes || echo no); joining answered ${code}; on the Team page: '${team:-nobody}' (expected 'admin active')"
    fail_at "who was invited by mail could not join"
  fi
fi

# 4. AND THE OWNER TAKES THEM OUT.
if [ -n "$IV_JOINED" ]; then
  read -r code _ <<<"$(http DELETE "$IV_MEMBERS/$IV_ID" "$APPLY_TOKEN")"
  read -r shut _ <<<"$(http GET "$IV_MEMBERS" "$INV_TOKEN")"
  team="$(iv_on_the_team)"
  offered="$(iv_offered)"
  if [[ "$code" == 2* ]] && [ "$shut" = "403" ] && [ -z "$team$offered" ]; then
    echo "the owner took them out: that organisation is shut to them, and offered no more"
  else
    echo "taking them out answered ${code}, their next question ${shut} (expected 403); on the Team page: '${team:-nobody}'; offered: '${offered:+yes}'"
    fail_at "somebody who was taken out of an organisation could still get in"
  fi
fi
q "DELETE FROM tenant_member WHERE tenant_id = '${APPLY_TENANT}' AND email = '${INV_EMAIL}'" >/dev/null

# ---------- the mail the ISSUER could not send ----------
#
# THERE ARE TWO SENDERS ON THIS STACK AND ONLY ONE WAS EVER WIRED.
#
# The section above proves the API can send. Zitadel's mail is its own and never
# touches the API: the verification link on a new account, an email-change
# confirmation, a password reset, the invitation to set a first password. Until
# setup-zitadel.sh configured an email provider, this instance had none at all,
# so every one of those was composed and dropped.
#
# THAT FAILURE IS INVISIBLE FROM BOTH ENDS, which is why it needs a gate rather
# than a look. The account is created, the screen says to check your mail, and
# Mailpit stays empty — indistinguishable from a product whose mail is broken.
# Nothing in a log says the provider had nowhere to send.
#
# TESTED BY ID, NOT BY SETTINGS. `/email/smtp/_test` takes a full config in the
# request and would pass against settings this instance does not use — a green
# that proves the relay is reachable and says nothing about whether Zitadel will
# ever send through it. `/email/smtp/{id}/_test` uses the STORED config, which
# is the thing under test. An inactive provider is the same silence as no
# provider, so its state is asserted too.
#
# AND EMPTY STILL MEANS OFF, HERE TOO. `.env` decides whether this stack has a
# relay at all, and a deployment that has not chosen one is not broken — so this
# asks the file rather than demanding a provider unconditionally. Read from the
# file and not from the environment because this script sources no `.env`: the
# caller exports what it exports, and on the nightly that is not this key.
# Without it, a stack whose operator never configured mail would fail a gate for
# a channel they never asked for, which is a gate inventing a requirement.
smtp_configured="$(env_value "${SCRIPT_DIR}/.env" SMTP_HOST)"

if [ -z "$smtp_configured" ]; then
  note "the identity provider's own mail: no SMTP_HOST in .env, so nothing to assert"
elif [ -n "${STACK_ISSUER:-}" ] && [ -n "${IDP_PAT:-}" ]; then
  note "the identity provider's own mail"
  idp_mail="smoke-idp-${SMOKE_MAIL_RUN}@example.invalid"
  providers="$(idp_api POST /admin/v1/email/_search '{}' || true)"
  smtp_id="$(jq -r 'first(.result[]? | select(.smtp) | .id) // empty' <<<"${providers:-{\}}")"
  smtp_state="$(jq -r 'first(.result[]? | select(.smtp) | .state) // empty' <<<"${providers:-{\}}")"

  if [ -z "$smtp_id" ]; then
    echo "the identity provider has NO email provider configured."
    echo "  Every verification and email-change mail it composes is dropped, and the"
    echo "  screen still says to check your mail. Run --only app to configure it,"
    echo "  or set SMTP_HOST/NOTIFY_FROM in .env first if they are empty."
    fail_at
  elif [ "$smtp_state" != "EMAIL_PROVIDER_ACTIVE" ]; then
    echo "the identity provider's email provider ${smtp_id} is '${smtp_state}',"
    echo "  not EMAIL_PROVIDER_ACTIVE. An inactive provider drops mail exactly as"
    echo "  silently as no provider at all."
    fail_at
  elif ! curl -fsS -o /dev/null "${MAILPIT}/api/v1/messages"; then
    echo "cannot reach Mailpit at ${MAILPIT} — the provider's mail cannot be read."
    fail_at
  else
    # A real send through the stored config, then read from the catcher. Not
    # "the API returned 200": Zitadel answers the test call before delivery
    # completes, so the proof is the message arriving.
    # The DEPRECATED path, deliberately: v4.17.1 declares the modern
    # `/email/smtp/{id}/_test` and does not implement it (HTTP 501, gRPC
    # UNIMPLEMENTED). Only `TestSMTPConfigById` and `TestSMTPConfig` have
    # implementations, both on `/smtp`. It still tests the STORED config, which
    # is the property that matters.
    idp_api POST "/admin/v1/smtp/${smtp_id}/_test" \
      "$(jq -nc --arg r "$idp_mail" '{receiverAddress:$r}')" >/dev/null || true
    landed=""
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      landed="$(curl -fsS --get "${MAILPIT}/api/v1/search" \
        --data-urlencode "query=${idp_mail}" | jq -r '.messages_count // 0')"
      [ "${landed:-0}" -gt 0 ] && break
      sleep 1
    done
    if [ "${landed:-0}" -gt 0 ]; then
      echo "    the issuer's mail reached Mailpit (${idp_mail})"
    else
      echo "the identity provider accepted the test send and NOTHING reached Mailpit"
      echo "  at ${MAILPIT}. Its email provider is configured and active, so the"
      echo "  relay address it holds is wrong or unreachable from its container."
      fail_at
    fi
  fi
fi

# ---------- the reports nothing had ever opened ----------
#
# COVERAGE, plainly. Grep either gate before this and `shared-addresses`,
# `permissions`, `billing` and `invoices` return nothing at all: four route
# families the product ships, sells and renders screens for, and no gate had
# ever asked the running stack for one of them. They are reads, so they cost a
# few HTTP round trips and change nothing — which is exactly why there was no
# excuse for their absence.
#
# WHAT IS ASSERTED, and what deliberately is not. Each must answer 200 AND
# return the shape its route documents. What is NOT asserted is the CONTENT:
# the demo tenants have no shared addresses and no invoices, so `0 addresses` is
# the true answer and pretending otherwise would mean seeding fixtures for the
# sake of a bigger number. `null`, a missing key or a 500 all fail; an honest
# empty list passes.
note "reports nothing had ever opened"

TOK_R="$APPLY_TOKEN"

report_json() { # report_json <label> <path> <jq filter> [value it must equal]
  local r code body value
  r="$(http GET "$API$2" "$TOK_R")"
  code="${r%% *}"; body="${r#* }"
  value="$(printf '%s' "$body" | jq -r "$3" 2>/dev/null || true)"
  if [ "$code" != "200" ] || [ -z "$value" ] || [ "$value" = "null" ]; then
    echo "$1: HTTP $code, $3 -> '${value:-<unreadable>}' — ${body:0:200}"
    fail_at
  elif [ -n "${4:-}" ] && [ "$value" != "$4" ]; then
    # The fourth argument is for answers where only ONE is acceptable. Without
    # it a report passes on any answer it manages to produce, which is right for
    # a count (0 addresses is a true answer) and wrong for a health verdict.
    echo "$1: HTTP 200 but $3 -> '$value', expected '$4'"
    fail_at
  else
    echo "$1: HTTP 200, $3 -> $value"
  fi
}

report_markdown() { # report_markdown <label> <path> <heading it must carry>
  local r code body
  r="$(http GET "$API$2" "$TOK_R")"
  code="${r%% *}"; body="${r#* }"
  # A heading rather than a length: an error page is also several hundred bytes,
  # and `serverFault` renders JSON that would sail past a size check.
  case "$code:$body" in
    "200:"*"$3"*) echo "$1: HTTP 200, carries '$3'" ;;
    *) echo "$1: HTTP $code, no '$3' — ${body:0:200}"; fail_at ;;
  esac
}

# The readiness endpoint, which exists to be asked and which nothing asked. Its
# `signIn` half is deliberately NOT pinned to `up`: the issuer is unreachable
# from inside the API container until ZITADEL_EXTERNALDOMAIN names an address
# both a browser and that container resolve, the identity section above says so
# in as many words, and duplicating that verdict here would just report the same
# outage twice. The database half has no such excuse.
report_json "readiness (database)" "/api/ready" '.database' up
report_json "readiness (verdict)" "/api/ready" '.status'
# THE PEOPLE BEING MOVED (ADR-0050, amended 2026-09-28; workplan 0153 T2).
#
# What the Migrations page lists, read under the tenant's own policies on a real
# Postgres and a real `app_user`, which no unit test is. The demo tenant has
# named nobody, so how many there are is not the assertion: that both lists are
# lists is. `type` and not `length`, because `null | length` is 0 in jq, and a
# missing key would pass as an empty list.
report_json "people (the people)" "/api/people" '.people | type' array
report_json "people (the migrations with nobody)" "/api/people" '.unassigned | type' array
# WHAT THIS DEPLOYMENT SAYS ITS OWN GOOGLE APPLICATION CARRIES (ADR-0041).
#
# The wizard reads this route rather than a compiled-in constant, because
# `GOOGLE_ACCOUNT_SCOPE_CLASS` is set on a running stack and the browser bundle
# was built before anybody set it. So a stack that serves the app and not this
# is a wizard falling back to two ticks for a reason nobody can see — the
# quietest possible failure, and exactly the family this gate exists for.
#
# The ANSWER is not pinned, only that there is one: a stack declaring
# `restricted` and one that has not are both correct, and pinning either would
# make the gate an opinion about somebody's .env. What is pinned is that Google
# is answered for at all.
report_json "provider accounts (google)" "/api/provider-accounts" '.google.domains | length'
# THE LIMITS A PERSON READS BEFORE *START* (2026-12-23; workplan 0144 T2).
#
# Two of the three hold in the worker, and the api can say them only because
# compose hands it the same settings, so a unit test cannot know that a running
# stack answers. The VALUES are not pinned, for the reason above: only that all
# three are numbers. A setting that is no number answers 500 here.
report_json "limits before Start" "/api/limits" '[.largestFileBytes, .unfinishedMigrations, .copiedAtOnce] | map(numbers) | length' 3
# EVERY ADDRESS THIS DEPLOYMENT NEEDS REGISTERED ELSEWHERE (2026-09-01).
#
# The owner met `redirect_uri_mismatch` with the correct string nowhere on
# screen, because API_URL disagreed with what he had registered. This list is
# the surface that answers it, and it is built from the running stack's own
# settings — so a stack that serves the app and not this is an operator with no
# way to check, which is where that evening started.
#
# The VALUES are not pinned, only that there are entries: they are this
# deployment's addresses, and pinning them would make the gate an opinion about
# somebody's .env.
report_json "redirect URIs" "/api/redirect-uris" '.entries | length'

# THE DEPLOYMENT'S OWN GOOGLE CLIENT, AS FACT AND AS REFUSAL (ADR-0041, owner
# decision 2026-09-01; #703–#712). The gate's .env carries a client pair that
# is never followed to Google: the consent route only BUILDS a URL, and nothing
# here opens it. What is asked of the real stack — through PgBouncer, with a
# real issuer token — is the part the unit suites cannot ask:
#
#   the wizard's fact      provider-accounts answers `deployment`
#   the consent's client   a request with no pair gets a URL for THIS id, and
#                          the secret is nowhere in the answer
#   half a pair, twice     a lone clientId is refused at the consent and at the
#                          connection door — before anything is probed or
#                          stored, so the gate stays net-zero
#
# A stack that carries no client is also correct (an appliance never does), and
# then the fact reads `connection` and the consent refuses `no_google_client`,
# which is asserted in its own right rather than skipped.
gate_client_id="$(env_value "${SCRIPT_DIR}/.env" GOOGLE_OAUTH_CLIENT_ID)"
gate_client_secret="$(env_value "${SCRIPT_DIR}/.env" GOOGLE_OAUTH_CLIENT_SECRET)"
if [ -n "$gate_client_id" ] && [ -n "$gate_client_secret" ]; then
  report_json "provider accounts (google client)" "/api/provider-accounts" '.google.client' deployment

  r="$(http POST "$API/api/migrations/google/authorize" "$TOK_R" '{"sourceType":"gmail","account":"gate@example.invalid"}')"
  code="${r%% *}"; body="${r#* }"
  consent_url="$(jq -r '.url // empty' <<<"$body" 2>/dev/null || true)"
  case "$code:$consent_url" in
    "200:"*"client_id=${gate_client_id}"*)
      echo "consent without a pair: HTTP 200, the URL carries the deployment's client id" ;;
    *)
      echo "consent without a pair: HTTP $code, url '${consent_url:0:120}' — ${body:0:200}"
      fail_at ;;
  esac
  case "$body" in
    *"$gate_client_secret"*) echo "the consent answer CARRIES THE CLIENT SECRET"; fail_at ;;
  esac

  r="$(http POST "$API/api/migrations/google/authorize" "$TOK_R" \
    "$(jq -nc --arg c "$gate_client_id" '{sourceType:"gmail", clientId:$c}')")"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" = "400" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "half_client_pair" ]; then
    echo "consent with half a pair: HTTP 400 half_client_pair"
  else
    echo "consent with half a pair: HTTP $code — ${body:0:200} (expected 400 half_client_pair)"
    fail_at
  fi

  r="$(http POST "$API/api/connections" "$TOK_R" \
    "$(jq -nc --arg c "$gate_client_id" \
      '{role:"source", type:"gmail", displayName:"gate: half a pair", values:{username:"gate@example.invalid", clientId:$c}}')")"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" = "400" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "half_client_pair" ]; then
    echo "connection door with half a pair: HTTP 400 half_client_pair, nothing probed or stored"
  else
    echo "connection door with half a pair: HTTP $code — ${body:0:200} (expected 400 half_client_pair)"
    fail_at
  fi
else
  report_json "provider accounts (google client)" "/api/provider-accounts" '.google.client' connection
  r="$(http POST "$API/api/migrations/google/authorize" "$TOK_R" '{"sourceType":"gmail"}')"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" = "400" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "no_google_client" ]; then
    echo "consent without a pair, on a stack without a client: HTTP 400 no_google_client"
  else
    echo "consent without a pair: HTTP $code — ${body:0:200} (expected 400 no_google_client)"
    fail_at
  fi
fi
# THE CALLBACK PAGE, UNDER ITS OWN HEADERS (2026-09-02). The consent popup
# ends on a page the API serves, and the API's defaults — helmet's — deny that
# page its inline script (`script-src 'self'`) and take its opener away
# (`Cross-Origin-Opener-Policy: same-origin`). The owner's walk landed on
# "Handing the result back to the wizard… you can close this window" with
# nothing arriving: the sentence was static, the script never ran, the opener
# was gone. The route now answers with headers derived from the page, proved at
# unit level with helmet mounted; THIS asks the deployed stack, through the web
# origin the browser actually uses, so a proxy that put the defaults back would
# show up here and not on somebody's phone. A bogus state is enough: the
# headers ride every ending, and a bogus state stores nothing and opens nothing.
cb_headers="$(curl -sS -o /dev/null -D - --max-time 15 \
  "${WEB}/api/migrations/google/callback?state=not-a-state" 2>/dev/null || true)"
if grep -q '^HTTP/[0-9.]* 400' <<<"$cb_headers" \
  && grep -qi '^cross-origin-opener-policy: *unsafe-none' <<<"$cb_headers" \
  && grep -qi '^content-security-policy:.*script-src' <<<"$cb_headers" \
  && ! grep -qi "^content-security-policy:.*script-src 'self'" <<<"$cb_headers"; then
  echo "consent callback page: HTTP 400 for a bogus state, served under its own headers (opener kept, script by hash)"
else
  echo "consent callback page: the defaults reached the browser — the popup cannot hand the token back"
  echo "    $(grep -i '^HTTP/\|^cross-origin-opener-policy\|^content-security-policy' <<<"$cb_headers" | tr -d '\r' | paste -sd '|' -)"
  fail_at
fi
# THE DEPLOYMENT'S OWN DROPBOX APP (2026-09-02: Connect with Dropbox), the
# Google block's three questions asked of Dropbox's door: the facts say
# `deployment`; a consent without a pair answers a URL for THIS App key, with
# token_access_type=offline and no secret in it; half a pair is refused. The
# gate's pair is a sentinel that never reaches Dropbox — the URL is built,
# never opened.
gate_dbx_id="$(env_value "${SCRIPT_DIR}/.env" DROPBOX_OAUTH_CLIENT_ID)"
gate_dbx_secret="$(env_value "${SCRIPT_DIR}/.env" DROPBOX_OAUTH_CLIENT_SECRET)"
if [ -n "$gate_dbx_id" ] && [ -n "$gate_dbx_secret" ]; then
  report_json "provider clients (dropbox)" "/api/provider-clients" '.dropbox' deployment

  r="$(http POST "$API/api/migrations/dropbox/authorize" "$TOK_R" '{"account":"gate@example.invalid"}')"
  code="${r%% *}"; body="${r#* }"
  dbx_url="$(jq -r '.url // empty' <<<"$body" 2>/dev/null || true)"
  case "$code:$dbx_url" in
    "200:"*"client_id=${gate_dbx_id}"*"token_access_type=offline"*|"200:"*"token_access_type=offline"*"client_id=${gate_dbx_id}"*)
      echo "dropbox consent without a pair: HTTP 200, the URL carries the deployment's App key and offline access" ;;
    *)
      echo "dropbox consent without a pair: HTTP $code, url '${dbx_url:0:120}' — ${body:0:200}"
      fail_at ;;
  esac
  case "$body" in
    *"$gate_dbx_secret"*) echo "the dropbox consent answer CARRIES THE APP SECRET"; fail_at ;;
  esac

  r="$(http POST "$API/api/migrations/dropbox/authorize" "$TOK_R" \
    "$(jq -nc --arg c "$gate_dbx_id" '{clientId:$c}')")"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" = "400" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "half_client_pair" ]; then
    echo "dropbox consent with half a pair: HTTP 400 half_client_pair"
  else
    echo "dropbox consent with half a pair: HTTP $code — ${body:0:200} (expected 400 half_client_pair)"
    fail_at
  fi

  # The folder browse reads the same resolver (the wizard's browse behind
  # rootPath, alive behind the fold since the web half): half a pair is
  # refused before any call to Dropbox — the token below never leaves.
  r="$(http POST "$API/api/migrations/dropbox/shared-folders" "$TOK_R" \
    "$(jq -nc --arg c "$gate_dbx_id" '{clientId:$c, refreshToken:"never-sent-to-dropbox"}')")"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" = "400" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "half_client_pair" ]; then
    echo "dropbox folder browse with half a pair: HTTP 400 half_client_pair, before any call to Dropbox"
  else
    echo "dropbox folder browse with half a pair: HTTP $code — ${body:0:200} (expected 400 half_client_pair)"
    fail_at
  fi
else
  report_json "provider clients (dropbox)" "/api/provider-clients" '.dropbox' connection
fi
# THE DEPLOYMENT'S OWN MICROSOFT APP REGISTRATION (workplan 0114 T8), the
# Google block's three questions asked of Microsoft's door: the facts say
# `deployment`; a consent without a pair answers a URL at Entra's endpoint for
# THIS client id, asking offline_access and exactly the faces named — a face
# nobody ticked is not a scope somebody has to explain to a consent screen —
# with no secret in it; half a pair is refused. The gate's pair is a sentinel
# that never reaches Microsoft: the URL is built, never opened. A stack that
# carries no pair reports `connection` and refuses `no_microsoft_client`,
# asserted in its own right rather than skipped.
gate_ms_id="$(env_value "${SCRIPT_DIR}/.env" MICROSOFT_OAUTH_CLIENT_ID)"
gate_ms_secret="$(env_value "${SCRIPT_DIR}/.env" MICROSOFT_OAUTH_CLIENT_SECRET)"
if [ -n "$gate_ms_id" ] && [ -n "$gate_ms_secret" ]; then
  report_json "provider clients (microsoft)" "/api/provider-clients" '.microsoft' deployment

  r="$(http POST "$API/api/migrations/microsoft/authorize" "$TOK_R" '{"domains":["email","file"],"account":"gate@example.invalid"}')"
  code="${r%% *}"; body="${r#* }"
  ms_url="$(jq -r '.url // empty' <<<"$body" 2>/dev/null || true)"
  case "$code:$ms_url" in
    "200:https://login.microsoftonline.com/"*"client_id=${gate_ms_id}"*)
      echo "microsoft consent without a pair: HTTP 200, the URL is Entra's and carries the deployment's client id" ;;
    *)
      echo "microsoft consent without a pair: HTTP $code, url '${ms_url:0:120}' — ${body:0:200}"
      fail_at ;;
  esac
  # The scope is the faces named plus offline_access (the refresh token's own
  # scope), and nothing else: the two faces asked for, present; the three not
  # asked for, absent.
  for want in offline_access Mail.Read Files.Read; do
    case "$ms_url" in
      *"$want"*) ;;
      *) echo "microsoft consent without a pair: the URL does not ask ${want} — '${ms_url:0:160}'"; fail_at ;;
    esac
  done
  case "$ms_url" in
    *Calendars.Read*|*Contacts.Read*|*Tasks.Read*)
      echo "microsoft consent without a pair: the URL asks a face nobody named — '${ms_url:0:160}'"; fail_at ;;
    *) echo "microsoft consent without a pair: the scope is the two faces named and offline_access, nothing more" ;;
  esac
  # It asks Microsoft to ask which account, and names none beside that (0108 T8
  # (e), 0171 T3; 2026-12-24): the page gave an address above, and Microsoft
  # does not take the two together. Without the question it may sign in
  # whichever account this browser is signed in to, and that one is copied.
  case "$ms_url" in
    *"login_hint="*|*"gate%40example.invalid"*|*"gate@example.invalid"*)
      echo "microsoft consent without a pair: the URL names the account beside the question which one it is"; fail_at ;;
    *"&prompt=select_account"|*"&prompt=select_account&"*)
      echo "microsoft consent without a pair: the URL asks which account, and names none" ;;
    *) echo "microsoft consent without a pair: the URL does not ask which account"; fail_at ;;
  esac
  case "$body" in
    *"$gate_ms_secret"*) echo "the microsoft consent answer CARRIES THE CLIENT SECRET"; fail_at ;;
  esac

  r="$(http POST "$API/api/migrations/microsoft/authorize" "$TOK_R" \
    "$(jq -nc --arg c "$gate_ms_id" '{clientId:$c, domains:["email"]}')")"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" = "400" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "half_client_pair" ]; then
    echo "microsoft consent with half a pair: HTTP 400 half_client_pair"
  else
    echo "microsoft consent with half a pair: HTTP $code — ${body:0:200} (expected 400 half_client_pair)"
    fail_at
  fi
else
  report_json "provider clients (microsoft)" "/api/provider-clients" '.microsoft' connection
  r="$(http POST "$API/api/migrations/microsoft/authorize" "$TOK_R" '{"domains":["email"]}')"
  code="${r%% *}"; body="${r#* }"
  if [ "$code" = "400" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "no_microsoft_client" ]; then
    echo "microsoft consent without a pair, on a stack without a client: HTTP 400 no_microsoft_client"
  else
    echo "microsoft consent without a pair: HTTP $code — ${body:0:200} (expected 400 no_microsoft_client)"
    fail_at
  fi
fi
# The Microsoft callback page, under its own headers — the same page and the
# same `callbackPageHeaders` as Google's (above), asked of the deployed stack
# through the web origin for the same reason: a proxy that put helmet's
# defaults back would take the popup's opener and script away, and this is
# where that shows up rather than on somebody's phone. A bogus state stores
# nothing, exchanges nothing, and opens nothing.
ms_cb_headers="$(curl -sS -o /dev/null -D - --max-time 15 \
  "${WEB}/api/migrations/microsoft/callback?state=not-a-state" 2>/dev/null || true)"
if grep -q '^HTTP/[0-9.]* 400' <<<"$ms_cb_headers" \
  && grep -qi '^cross-origin-opener-policy: *unsafe-none' <<<"$ms_cb_headers" \
  && grep -qi '^content-security-policy:.*script-src' <<<"$ms_cb_headers" \
  && ! grep -qi "^content-security-policy:.*script-src 'self'" <<<"$ms_cb_headers"; then
  echo "microsoft consent callback page: HTTP 400 for a bogus state, served under its own headers (opener kept, script by hash)"
else
  echo "microsoft consent callback page: the defaults reached the browser — the popup cannot hand the token back"
  echo "    $(grep -i '^HTTP/\|^cross-origin-opener-policy\|^content-security-policy' <<<"$ms_cb_headers" | tr -d '\r' | paste -sd '|' -)"
  fail_at
fi
# THE APPLE ACCOUNT KIND, ASSERTED WITHOUT EVER REACHING APPLE (workplan 0115 T9).
#
# Every other provider block above uses a sentinel credential that is built into
# a URL and never followed. Apple has no consent screen and therefore no URL to
# build, so that trick is unavailable — and the obvious alternative, creating a
# sentinel Apple connection, is exactly what must NOT happen here:
# `POST /api/connections` PROBES BEFORE IT STORES, so a sentinel row would fire
# a bogus app-specific password at `caldav.icloud.com` and `imap.mail.me.com` on
# every nightly run. The source config schema carries no `mailHost`, so the mail
# face cannot be pointed at an unroutable host either.
#
# "Never reaches Apple" has to mean PROVABLY, not "the runner happens to have no
# egress". So this block asserts only the two doors that REFUSE BEFORE THE PROBE
# — both refusals are computed from tables, return before any network call, and
# store nothing. Net-zero by construction rather than by hope.
#
# What that buys, and it is the part unit tests cannot: these tables reached the
# DEPLOYED image. `credentialFieldsFor` and the wizard type enum are compiled
# into the API container, and a kind that got dropped from either during a build
# would answer differently here while every unit test stayed green.
r="$(http POST "$API/api/connections" "$TOK_R" \
  '{"role":"target", "type":"apple", "displayName":"gate: apple is not a target", "values":{"username":"gate@example.invalid","password":"never-sent-to-apple"}}')"
code="${r%% *}"; body="${r#* }"
if [ "$code" = "400" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "unknown_type" ]; then
  echo "apple as a TARGET: HTTP 400 unknown_type — Apple is not a place you migrate to, and the deployed image agrees"
else
  echo "apple as a TARGET: HTTP $code — ${body:0:200} (expected 400 unknown_type)"
  fail_at
fi

# And the source door demands the app-specific password BY NAME. This is the
# credential descriptor (0115 T2) proving it survived into the image: if
# `appleAccountFields` were dropped, `credentialFieldsFor` would answer with an
# empty list and this would come back `unknown_type` instead — a different
# refusal, which is why the assertion pins WHICH one.
r="$(http POST "$API/api/connections" "$TOK_R" \
  '{"role":"source", "type":"apple", "displayName":"gate: apple with no password", "values":{"username":"gate@example.invalid"}}')"
code="${r%% *}"; body="${r#* }"
if [ "$code" = "400" ] \
  && [ "$(jq -r '.error // empty' <<<"$body")" = "missing_fields" ] \
  && [ "$(jq -r '[.fields[]? | select(. == "password")] | length' <<<"$body")" = "1" ]; then
  echo "apple source with no app-specific password: HTTP 400 missing_fields naming 'password', before anything is probed or stored"
else
  echo "apple source with no password: HTTP $code — ${body:0:200} (expected 400 missing_fields with 'password' in .fields)"
  fail_at
fi

# ---------- the export archive: refused on the server, read from the destination ----------
#
# WHAT THIS SECTION PROVED UNTIL WORKPLAN 0136 T5, AND WHAT IT PROVES NOW.
#
# It wrote a small Takeout inside the API container and added it as an archive
# connection, and the API measured it: three items, one of them an edit. That
# was the one live proof that the archive reader, the qualifier and the
# credential descriptor reached the DEPLOYED image (0116 T10). It worked
# because the API opened a path on its OWN disk — which is exactly what 0136
# T5 stops: a tester could type any path and learn what the API container
# holds. On managed a path on the server is now refused at every door, before
# anything opens it, and the first half below proves that refusal.
#
# The second half is the proof back (0148 T9): the same fixture Takeout,
# written into tenant B's files on the demo Nextcloud, read by a migration
# with `where: "target"`, the export's place on managed (0148 D11).
note "the export archive"

# A PATH ON THE SERVER IS REFUSED, and nothing is stored. `/tmp` exists in
# every container, so if the door let it through the API would answer with
# what it found there. The row count is taken before and after, because a
# refusal that still wrote the row would be a refusal in name only.
archive_rows_before="$(q "SELECT count(*) FROM connection WHERE display_name = 'gate: a path on the server'")"
r="$(http POST "$API/api/connections" "$TOK_R" \
  '{"role":"source", "type":"archive", "displayName":"gate: a path on the server", "values":{"provider":"google-takeout","path":"/tmp"}}')"
code="${r%% *}"; body="${r#* }"
archive_error="$(jq -r '.error // empty' <<<"$body")"
# The sentence is `message`, in the one shape every refusal answers (workplan 0182 T3).
archive_message="$(jq -r '.message // empty' <<<"$body")"
archive_rows_after="$(q "SELECT count(*) FROM connection WHERE display_name = 'gate: a path on the server'")"
# Two questions, each with its own reason, so the verdict says which one broke.
# What the gate sees is the answer and the row count; that nothing opened the
# path is the unit guard's to prove (a-path-on-the-server-a-managed-pass-cannot-read).
if [ "$code" = "400" ] && [ "$archive_error" = "archive_on_server" ] \
  && [[ "$archive_message" == *"cannot read a file on the server"* ]]; then
  echo "archive at a path on the server: HTTP 400 archive_on_server, 'cannot read a file on the server'"
else
  echo "archive at a path on the server: HTTP $code, error '${archive_error:-<none>}' — ${body:0:250} (expected 400 archive_on_server, 'cannot read a file on the server')"
  fail_at "a path on the server was not refused: HTTP $code, error '${archive_error:-<none>}'"
fi
if [ -z "$archive_rows_before" ] || [ -z "$archive_rows_after" ]; then
  fail_at "the connection row count could not be read, so a stored refusal would not show"
elif [ "$archive_rows_after" != "$archive_rows_before" ]; then
  fail_at "the archive was answered but a row was written: $archive_rows_before -> $archive_rows_after"
else
  echo "archive at a path on the server: no row stored ($archive_rows_before -> $archive_rows_after)"
fi

# THE DEMO NEXTCLOUD is `$NC`, read before the address changes this run
# declares (0168 T8), the first section to read the target; the export
# archive below and the Nextcloud door further down use the same one.

# AND THE PROOF BACK: AN EXPORT READ FROM THE DESTINATION'S OWN FILES
# (0148 T9, D11).
#
# The measured Takeout returns, where a managed customer's export lives: in a
# folder of the files their migration writes to, read by byte range over
# WebDAV (`where: "target"`, 0116 T4). The same four files as the step 0136 T5
# retired, written into tenant B's files on the demo Nextcloud — the account
# tenant B's own mapping already migrates files into — and read by a
# migration created the way the wizard creates one: a new archive connection
# with `where: "target"`, and tenant B's stored Nextcloud connection reused as
# the destination. Its preflight must count what the old step measured.
#
# WHAT THAT PROVES that no unit test can: the archive kind, the create door's
# `where` and its target check, the worker's discovery reaching the reader
# through the destination's store, and that store answering over real HTTP,
# all on the DEPLOYED images.
#
# NET ZERO. The folder, the migration and its source connection are taken back
# below and the taking-back is checked; the reused destination connection is
# tenant B's own and is left exactly as it was.
ARCHIVE_TAG="smoke-archive-$(date -u +%Y%m%dT%H%M%SZ)-$$"
ARCHIVE_DIR="$ARCHIVE_TAG"
# Tagged, so a row an aborted run left behind says which run it was. The
# rows are never FOUND by this name: see the source connection below.
ARCHIVE_NAME="gate: an export in the destination ${ARCHIVE_TAG}"
ARCHIVE_FILES="${NC}/remote.php/dav/files/${TARGET_DAV_USER}/${ARCHIVE_DIR}"
# Encoded once, as a DAV href is: two of these folder names have spaces.
ARCHIVE_PHOTOS="Takeout/Google%20Photos/Photos%20from%202024"

archive_dav() { # archive_dav <method> <path under ARCHIVE_DIR> [body] — prints the HTTP status
  local args=(-sS -o /dev/null -w '%{http_code}' -X "$1"
    -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}")
  [ "$#" -ge 3 ] && args+=(--data-binary "$3")
  curl "${args[@]}" "${ARCHIVE_FILES}${2:+/$2}"
}

# The smallest Takeout that is still a Takeout, as before: one year folder,
# two photos with DIFFERENT bytes (identical bytes would collapse to one item,
# correctly, and hide what is being counted), an edited version of one, and a
# sidecar so the date range is real. 14 + 14 + 16 bytes of media, 46 of JSON.
archive_written=1
for dir in "" "Takeout" "Takeout/Google%20Photos" "$ARCHIVE_PHOTOS"; do
  code="$(archive_dav MKCOL "$dir")"
  case "$code" in
    201) ;;
    *) archive_written=0; echo "MKCOL ${ARCHIVE_DIR}/${dir}: HTTP $code (expected 201)" ;;
  esac
done
for pair in "IMG_0001.jpg|gate-photo-one" "IMG_0002.jpg|gate-photo-two" \
  "IMG_0001-edited.jpg|gate-edit-of-one" \
  'IMG_0001.jpg.supplemental-metadata.json|{"photoTakenTime":{"timestamp":"1700000000"}}'; do
  code="$(archive_dav PUT "${ARCHIVE_PHOTOS}/${pair%%|*}" "${pair#*|}")"
  case "$code" in
    201|204) ;;
    *) archive_written=0; echo "PUT ${pair%%|*}: HTTP $code (expected 201)" ;;
  esac
done

archive_mapping_id=""
archive_source_id=""
if [ "$archive_written" = "1" ]; then
  echo "fixture Takeout written into ${TARGET_DAV_USER}'s files at ${ARCHIVE_DIR}/"

  # TENANT B'S OWN DESTINATION, by its mapping, so the export is read from the
  # very files that mapping writes to. Its kind is posted as the target type,
  # as the wizard posts the kind of the connection it reuses.
  archive_target="$(q "SELECT c.id || ' ' || c.kind FROM mailbox_mapping m JOIN mailbox mb ON mb.id = m.target_mailbox_id JOIN connection c ON c.id = mb.connection_id WHERE m.id = '$APPLY_MAPPING'")"
  archive_target_id="${archive_target%% *}"
  archive_target_kind="${archive_target#* }"
  [ -n "$archive_target_id" ] \
    || fail_at "tenant B's mapping $APPLY_MAPPING has no destination connection to read the export through"
  r="$(http POST "$API/api/migrations" "$TOK_R" \
    "$(jq -nc --arg name "$ARCHIVE_NAME" --arg path "$ARCHIVE_DIR" \
      --arg tid "$archive_target_id" --arg tkind "$archive_target_kind" \
      '{name:$name, sourceType:"archive",
        sourceConfig:{username:"", provider:"google-takeout", path:$path, where:"target"},
        targetType:$tkind, targetConnectionId:$tid,
        targetConfig:{username:"", password:"", useSsl:true},
        syncConfig:{domains:["file"], schedule:"0 2 * * *"}}')")"
  code="${r%% *}"; body="${r#* }"
  archive_mapping_id="$(jq -r '.id // empty' <<<"$body")"
  archive_mapping_status="$(jq -r '.status // empty' <<<"$body")"
  # Paused is what makes creating this safe: a draft is never picked up by a
  # tick, so nothing is ever copied into tenant B's files from it.
  if [ "$code" = "201" ] && [ -n "$archive_mapping_id" ] && [ "$archive_mapping_status" = "paused" ]; then
    echo "migration from an export in the destination ('$archive_target_kind' target): created and paused"
    # THIS RUN'S SOURCE CONNECTION, through THIS RUN'S MIGRATION, the way the
    # destination is found above. The create answer does not carry its id,
    # and a display name is shared by every run that left its row behind: a
    # lookup by it reads, or deletes, whichever row Postgres returns first
    # (the lesson of a-person-opened-in-the-wrong-organisation). Read now,
    # because the migration is deleted before its source connection.
    archive_source_id="$(q "SELECT c.id FROM mailbox_mapping m JOIN mailbox mb ON mb.id = m.source_mailbox_id JOIN connection c ON c.id = mb.connection_id WHERE m.id = '$archive_mapping_id'")"
    [ -n "$archive_source_id" ] \
      || fail_at "the migration from an export in the destination has no source connection row"
  else
    fail_at "a migration from an export in the destination was not created: HTTP $code, status '${archive_mapping_status:-<none>}' — ${body:0:250}"
  fi
else
  fail_at "the fixture Takeout could not be written into the demo Nextcloud, so the archive was not read"
fi

if [ -n "$archive_mapping_id" ]; then
  # STORED WITH ITS PLACE. Read from the database, not the API's echo: a door
  # that dropped `where` stored a path on the server, which is what this
  # section's first half refuses.
  archive_where="$(q "SELECT coalesce(config->>'where', '<none>') FROM connection WHERE id = '$archive_source_id'")"
  if [ "$archive_where" = "target" ]; then
    echo "archive connection stored with where 'target'"
  else
    fail_at "the archive connection was stored with where '${archive_where:-<no row>}', not 'target'"
  fi

  # A path is not a password: this kind stores NO credential, and the row's
  # secret is the shape that proves it. Read from the database rather than from
  # the API's echo, because the echo is what a route chose to say and this is
  # what was written.
  archive_secret="$(q "SELECT coalesce(secret_ref, '<null>') FROM connection WHERE id = '$archive_source_id'")"
  case "$archive_secret" in
    *'"username"'*|*'"password"'*)
      fail_at "the archive connection stored a credential-shaped secret: ${archive_secret:0:120} (a path is not a password)" ;;
    *) echo "archive connection stored no credential fields, which is this kind's truth" ;;
  esac

  # THE PREFLIGHT, as the confirm screen asks for it: enqueue the count, then
  # read what it stored. Only the migration's own domain, files.
  r="$(http POST "$API/api/migrations/${archive_mapping_id}/discover" "$TOK_R" '{}')"
  code="${r%% *}"
  if [ "$code" != "202" ]; then
    fail_at "the archive's preflight was not started: HTTP $code — ${r#* }"
  else
    archive_file=""
    i=0
    while [ $i -lt "$SYNC_POLLS" ]; do
      sleep "$POLL_SLEEP"
      i=$((i + 1))
      r="$(http GET "$API/api/migrations/${archive_mapping_id}/discovery" "$TOK_R")"
      archive_file="$(jq -c '.domains[]? | select(.domain == "file")' <<<"${r#* }" 2>/dev/null || true)"
      [ -n "$archive_file" ] && break
    done
    # THREE ITEMS FROM FOUR FILES, and the bytes say which three. The sidecar
    # is metadata, not an item; the edit is an item of its own, beside its
    # original. 14 + 14 + 16 = 44 is the two photos and the edit, and nothing
    # else adds to 44: the sidecar in place of the edit would be 74, the edit
    # left out 28. The year folder's own row carries the count, because the
    # domain's total also holds the manifest the import writes at the top.
    archive_error="$(jq -r '.lastError // empty' <<<"$archive_file" 2>/dev/null || true)"
    archive_year="$(jq -c '.perCollection[]? | select(.name == "Photos from 2024")' <<<"$archive_file" 2>/dev/null || true)"
    archive_items="$(jq -r '.items // empty' <<<"$archive_year" 2>/dev/null || true)"
    archive_bytes="$(jq -r '.bytes // empty' <<<"$archive_year" 2>/dev/null || true)"
    if [ -z "$archive_file" ]; then
      fail_at "the archive's preflight stored no file count after $((SYNC_POLLS * POLL_SLEEP))s"
    elif [ -n "$archive_error" ]; then
      fail_at "the archive's preflight failed: ${archive_error:0:250}"
    elif [ "$archive_items" = "3" ] && [ "$archive_bytes" = "44" ]; then
      echo "archive counted on the real stack, from the destination's files: 3 items, 1 of them an edited version, from 4 files"
    else
      fail_at "the archive's preflight counted items '${archive_items:-<none>}', bytes '${archive_bytes:-<none>}' in 'Photos from 2024' — ${archive_file:0:300} (expected 3 and 44: two photos and one edited version)"
    fi
  fi
fi

# ...AND TAKEN BACK: the migration (its preflight rows go with it), its new
# source connection, and the folder. Tenant B's destination connection was
# only reused, and stays.
archive_left=0
if [ -n "$archive_mapping_id" ]; then
  r="$(http DELETE "$API/api/migrations/${archive_mapping_id}" "$TOK_R")"
  case "${r%% *}" in 200|204) ;; *) archive_left=$((archive_left + 1)); echo "DELETE migration: HTTP ${r%% *}" ;; esac
fi
if [ -n "$archive_source_id" ]; then
  r="$(http DELETE "$API/api/connections/${archive_source_id}" "$TOK_R")"
  case "${r%% *}" in 200|204) ;; *) archive_left=$((archive_left + 1)); echo "DELETE source connection: HTTP ${r%% *}" ;; esac
fi
code="$(archive_dav DELETE "")"
case "$code" in 204|404) ;; *) archive_left=$((archive_left + 1)); echo "DELETE ${ARCHIVE_DIR}/: HTTP $code" ;; esac
code="$(archive_dav PROPFIND "")"
[ "$code" = "404" ] || { archive_left=$((archive_left + 1)); echo "${ARCHIVE_DIR}/ is still there: PROPFIND answered HTTP $code"; }
if [ "$archive_left" = "0" ]; then
  echo "and taken back: the migration, its source connection and the fixture folder"
else
  fail_at "the archive step left $archive_left thing(s) behind — they will accumulate in tenant B's files and rows"
fi

report_json "shared addresses" "/api/shared-addresses" '.addresses | length'
report_markdown "shared-address runbook" "/api/shared-addresses/runbook" "## Before you start"
# A mailbox is required and the demo owner's is the one address this tenant is
# certain to have. The report renders whether or not a scan can read anything —
# it says which categories it could NOT inventory, which is the point of it.
#
# THE OWNER'S ADDRESS, not their subject with a domain glued on. This used to
# read `${APPLY_SUB}@demo.openmigrate.test`, which built `demo-owner-b@…` while
# the seed's owner email has always been `owner-b@…` — a mailbox this tenant is
# NOT certain to have, in the line whose comment says it is. It passed because
# the report renders for any address, so the mismatch cost nothing and proved
# nothing. It would have started costing the moment the subject gained its
# `seed:` prefix and the query carried a colon.
report_markdown "permissions report" \
  "/api/permissions/report?mailbox=${APPLY_EMAIL}" \
  "# Who can see what, and what happens to it"
report_json "billing usage" "/api/billing/usage" '.period'
report_json "invoices" "/api/billing/invoices" '.invoices | length'

# WHAT IS WAITING, across every queue (owner report, 2026-09-14). The screen
# called "Attention" rendered the drift queue alone, so an owner whose digest
# said "34 items that could not be copied" opened the tab it pointed at and
# found it empty. This is the read that was missing, asked of a live stack
# under row security with an ordinary member's token.
#
# `all=true`, so the answer covers every migration rather than only the ones
# that happen to want something on this run — a gate that asserted on a
# filtered list would pass on an empty one for the wrong reason.
report_json "attention, every migration" "/api/attention?all=true" '.mappings | length'
# Every row fully shaped, not `[{}]`. `length == (…matching… | length)` is
# also true of an empty list, which is deliberate: the demo seed's mappings
# are real but this must not turn red on a tenant that has none.
#
# Deliberately NOT asserting on `.name`: the seed inserts its mappings without
# one (`seed-managed.ts`), so a row with a null name is correct here. The
# fallback that covers it is pinned in the unit tests instead.
report_json "attention rows are complete" "/api/attention?all=true" \
  '.mappings | (length == ([.[] | select(has("mappingId") and has("failuresWaiting") and has("deletionsWaiting") and has("movesWaiting") and has("readyForCutover"))] | length))' \
  "true"
# A pending drift decision belongs to the ORGANISATION and is counted ONCE, so
# the two places it can be reported are mutually exclusive: it rides on the
# first migration that reports, and only when none does is there a `tenant`
# block. Both at once would show one decision as two.
#
# Asserted as an invariant rather than against a seeded count, so it holds on
# whatever this stack's tenant happens to look like — with live mappings or
# without.
report_json "attention reports the organisation OR a migration, never both" \
  "/api/attention?all=true" \
  '((.mappings | length) == 0) or (has("tenant") | not)' \
  "true"

# The operator's support surface (workplan 0110 T4), asked with an ORDINARY
# token — and this is the one report whose expected answer is nothing.
#
# These views bypass row security on purpose: an operator has no tenant, so a
# view honouring the tenant policy would be useless to them. That means there
# is NO SECOND NET. Everything rests on one `EXISTS` against `platform_operator`
# inside each view, and the property that matters is the failure direction: a
# signed-in person who is not an operator must see zero organisations, on a real
# stack, with the views owned by the real migrating role.
#
# `support-views.unit.test.ts` proves that against PGlite, and pins the
# precondition it rests on — that the view's owner is a superuser. A gate cannot
# assume the deployment matches the fixture. Here the deployment IS the subject.
#
# Pinned to `0` rather than "any answer": a count that grew would be every
# customer's metadata served to somebody with an account, which is the whole
# thing this surface exists to not do. `$TOK_R` is a demo tenant's token and
# nothing in the seed makes it an operator, so 0 is the true answer — and if the
# seed ever grants one, this line goes red rather than quiet.
report_json "support surface refuses a non-operator" \
  "/api/support/tenants" '.tenants | length' 0

# ---------- and it ANSWERS an operator, which nothing here had ever checked ----------
#
# The line above proves the door is CLOSED. Until 2026-08-31 that was the whole
# of this gate's opinion about the operator: nothing appointed one, nothing
# signed one in, and `platform_operator` appeared in this file only inside a
# comment. A surface that is only ever tested for refusing is a surface nobody
# has confirmed opens — and the operator is the one person who can grant an
# access request, so "the queue answers nobody" is a deployment that cannot
# take a customer.
#
# It cost the report of 2026-08-31: an operator who had just appointed himself
# found six of eight nav entries signed him out, because every tenant-scoped
# route answers him `403 No active membership for this tenant` and the web app
# read that as a dead session. Unit and browser tests cover that now; this is
# the half that runs against a real stack, with a real subject, through the
# real views.
#
# APPOINTED HERE AND TAKEN BACK BELOW, in the same block. `platform_operator` is
# written over the OWNER connection on purpose — `app_user` has SELECT and
# nothing else (migration 0005) — so `q` is the only way in, and the row must
# not outlive the run: a standing operator in a long-lived demo stack is a
# standing reader of every tenant's metadata.
if [ -n "${STACK_ISSUER:-}" ]; then
  # A STALE ONE FIRST, for the window where a run died between the insert and
  # the delete. Same backstop as idp_sweep_leftovers, same reason.
  q "DELETE FROM platform_operator WHERE email LIKE 'smoke-operator-%@smoke.local'" >/dev/null 2>&1 || true

  # Signed in a thousand lines above, with the other three, so the take-back
  # covers them the same way. What happens here is the appointment, which is
  # ours rather than the provider's, and must not outlive the run.
  if [ -z "${OP_TOKEN:-}" ] || [ -z "${OP_SUBJECT:-}" ]; then
    echo "the operator surface answers an operator: could not sign one in"
    fail_at
  else
    q "INSERT INTO platform_operator (user_id, email, note)
       VALUES ('${OP_SUBJECT}', '${OP_EMAIL}', 'managed gate, removed at the end of this run')
       ON CONFLICT (user_id) DO NOTHING" >/dev/null

    # NO TENANT, AND THAT IS THE POINT. An operator belongs to no organisation
    # by design (0093 T6/T7), so `/api/me` must answer for them WITHOUT one —
    # it runs on `authenticateSubject` for exactly this. A gate that only ever
    # asked as a member could not tell that apart from a broken route.
    r="$(http GET "$API/api/me" "$OP_TOKEN")"; code="${r%% *}"; body="${r#* }"
    op_flag="$(jq -r '.operator // false' <<<"$body" 2>/dev/null || echo false)"
    op_tenants="$(jq -r '.tenants | length' <<<"$body" 2>/dev/null || echo -1)"
    if [ "$code" = "200" ] && [ "$op_flag" = "true" ] && [ "$op_tenants" = "0" ]; then
      echo "an operator holds a session with no organisation: HTTP 200, operator=true, tenants=0"
    else
      echo "an operator holds a session with no organisation: HTTP ${code}, operator=${op_flag}, tenants=${op_tenants} — ${body:0:200}"
      fail_at
    fi

    # AND THE QUEUE THEY CAME FOR OPENS. Pinned to "more than none" rather than
    # to a count: the demo seed's tenant total is not this line's business, and
    # a number here would go red on a seed change rather than on a defect.
    r="$(http GET "$API/api/support/tenants" "$OP_TOKEN")"; code="${r%% *}"; body="${r#* }"
    op_seen="$(jq -r '.tenants | length' <<<"$body" 2>/dev/null || echo -1)"
    if [ "$code" = "200" ] && [ "${op_seen:-0}" -gt 0 ] 2>/dev/null; then
      echo "support surface answers an operator: HTTP 200, .tenants | length -> ${op_seen}"
    else
      echo "support surface answers an operator: HTTP ${code}, .tenants | length -> ${op_seen} — ${body:0:200}"
      echo "    The non-operator line above proves this door refuses. This one proves it OPENS,"
      echo "    and without it a deployment whose operator can see nothing reports green."
      fail_at
    fi


    # ---------- THE QUEUE THEY CAME FOR, AND THE BUTTON THEY PRESS ----------
    #
    # Everything above proves an operator can hold a session and SEE things.
    # Nothing proved they can do the one thing the role exists for: read the
    # access queue and grant somebody an organisation. `platform_operator` is
    # written for that decision and for nothing else, and until now this gate
    # would have gone green on a deployment where granting was broken in every
    # way that does not also break `/api/me`.
    #
    # It is not a small blind spot. Granting is the only path by which this
    # product acquires a customer: three writes in one transaction — a tenant,
    # an owner invitation, and the request marked granted — and a stack that
    # cannot do it cannot be sold to anybody. Covered by unit tests against
    # PGlite and by an integration test against Testcontainers; never once
    # against the real stack, through PgBouncer, with a real issuer's subject.
    #
    # WHAT THIS ADDS TO THE DEMO STACK, AND TAKES BACK. A tenant, a
    # `tenant_member` invitation and an `access_request` row. All three are
    # removed at the end of the block, requests BEFORE tenants: `access_request`
    # points at the tenant with ON DELETE RESTRICT (migration 0007) and carries
    # CHECK ((state = 'granted') = (tenant_id IS NOT NULL)), so a tenant delete
    # that tried to null it would violate the check and the delete would fail
    # naming a constraint on another table. The order is not a style choice.
    GRANT_EMAIL="smoke-grant-${SMOKE_MAIL_RUN}@smoke.local"
    GRANT_ORG="Smoke Grant ${SMOKE_MAIL_RUN}"

    # A STALE SET FIRST, for the window where a run died mid-block. Same
    # backstop and same order as the take-back below.
    q "DELETE FROM access_request WHERE email LIKE 'smoke-grant-%@smoke.local'" >/dev/null 2>&1 || true
    q "DELETE FROM tenant WHERE name LIKE 'Smoke Grant %' OR name LIKE 'smoke-grant-%@smoke.local'" >/dev/null 2>&1 || true

    # Knock, unauthenticated, exactly as the public form does.
    gk="$(curl -sS -o /dev/null -w '%{http_code}' -X POST "${API}/api/access-requests" \
      -H 'Content-Type: application/json' \
      -d "$(jq -nc --arg e "$GRANT_EMAIL" '{email:$e, locale:"en", organisation:"Smoke Grant BV"}')" \
      || echo 000)"
    [ "$gk" = "201" ] || { echo "the front door refused the gate's own knock: HTTP ${gk}"; fail_at; }

    # AND AGAIN, WHICH MUST NOT BECOME A SECOND ROW. Migration 0020 forbids two
    # OPEN requests per address with a partial unique index; the route answers
    # the duplicate identically so a stranger cannot learn an address is known.
    # Both halves matter and they pull opposite ways — the answer must be the
    # same, the row count must not be. Proved against PGlite and Testcontainers;
    # this is the first time a real Postgres behind PgBouncer has been asked.
    gk2="$(curl -sS -o /dev/null -w '%{http_code}' -X POST "${API}/api/access-requests" \
      -H 'Content-Type: application/json' \
      -d "$(jq -nc --arg e "$GRANT_EMAIL" '{email:$e, locale:"en"}')" || echo 000)"
    open_rows="$(q "SELECT count(*) FROM access_request WHERE email = '${GRANT_EMAIL}' AND state = 'open'" 2>/dev/null || echo '?')"
    if [ "$gk2" = "$gk" ] && [ "$open_rows" = "1" ]; then
      echo "a second knock is answered the same (HTTP ${gk2}) and is not a second row (open=${open_rows})"
    else
      echo "the duplicate knock: HTTP ${gk2} (first was ${gk}), open rows for the address = ${open_rows}, expected 1"
      echo "    An operator reads the queue, and somebody who asked once and pressed twice is in it"
      echo "    twice: one can be granted, and the other only refused or declined."
      fail_at
    fi

    # THE QUEUE OPENS FOR THE OPERATOR. Read through the route rather than the
    # database: the row being there proves the knock, and this proves the
    # decision surface — `operator_may_read` on a connection with no tenant.
    r="$(http GET "$API/api/access-requests" "$OP_TOKEN")"; code="${r%% *}"; body="${r#* }"
    req_id="$(jq -r --arg e "$GRANT_EMAIL" '.requests[]? | select(.email == $e and .state == "open") | .id' <<<"$body" 2>/dev/null | awk 'NR==1')"
    if [ "$code" = "200" ] && [ -n "$req_id" ]; then
      echo "the access queue answers an operator, and carries the knock: ${req_id}"
    else
      echo "the access queue: HTTP ${code}, no open request for ${GRANT_EMAIL} — ${body:0:200}"
      echo "    This is the queue platform_operator exists for. A stack that cannot serve it"
      echo "    cannot take a customer, however healthy everything else reports."
      fail_at
    fi

    # AND THE BUTTON WORKS. One press, three writes, one transaction.
    if [ -n "$req_id" ]; then
      r="$(http POST "$API/api/access-requests/${req_id}/grant" "$OP_TOKEN" \
        "$(jq -nc --arg n "$GRANT_ORG" '{organisationName:$n}')")"
      code="${r%% *}"; body="${r#* }"
      new_tenant="$(jq -r '.tenantId // empty' <<<"$body" 2>/dev/null || true)"
      if [ "$code" = "201" ] && [ -n "$new_tenant" ]; then
        echo "granting created an organisation: ${new_tenant}"
      else
        echo "granting: HTTP ${code} — ${body:0:240}"; fail_at
      fi

      # WHAT IT ACTUALLY WROTE, asked of the database rather than of the reply.
      # A route that answered 201 and wrote nothing would pass every line above.
      # The owner is an INVITATION, not a member: the person has no subject
      # until they sign in, so `user_id` is a `pending:` placeholder and
      # `claimInvitations` replaces it on first arrival. Asserting `active`
      # here would demand a person who has not been asked yet.
      if [ -n "$new_tenant" ]; then
        made="$(q "SELECT
            (SELECT count(*) FROM tenant WHERE id = '${new_tenant}' AND name = '${GRANT_ORG}')
          ||'/'|| (SELECT count(*) FROM tenant_member WHERE tenant_id = '${new_tenant}'
                     AND role = 'owner' AND status = 'invited' AND user_id LIKE 'pending:%')
          ||'/'|| (SELECT count(*) FROM access_request WHERE id = '${req_id}'
                     AND state = 'granted' AND tenant_id = '${new_tenant}')" 2>/dev/null || echo '?')"
        if [ "$made" = "1/1/1" ]; then
          echo "the three writes landed together: organisation/owner-invitation/settled-request = ${made}"
        else
          echo "the three writes: organisation/owner-invitation/settled-request = ${made}, expected 1/1/1"
          echo "    They are one fact. A tenant nobody asked for, or a request pointing at an"
          echo "    organisation that does not exist, are both worse than a failure."
          fail_at
        fi
      fi

      # ---------- AND THE SECOND ORGANISATION IT REFUSES ----------
      #
      # An account has one organisation (2026-12-23). Somebody in two is asked
      # on every screen which one they mean, by a header the app does not send,
      # so granting an address that has one makes an organisation its person
      # cannot open and closes the first to them as well. Until that day the
      # route refused only an OWNER, and named a field that went ahead anyway.
      #
      # So the route refuses, names the organisation they have, and writes
      # nothing. The integration tests prove that against PostgreSQL; this asks
      # the API as it is deployed, on its own database role and behind
      # PgBouncer, because the refusal reads through `support_tenant_members`: a
      # view whose whole protection is one EXISTS against `platform_operator`,
      # on a transaction scoped to a tenant that does not exist yet.
      #
      # The first knock is granted by now, so migration 0020's index allows
      # another: it forbids two OPEN at once, never a second ask after a
      # decision. Those are different things and 0002 was right about the second.
      gk3="$(curl -sS -o /dev/null -w '%{http_code}' -X POST "${API}/api/access-requests" \
        -H 'Content-Type: application/json' \
        -d "$(jq -nc --arg e "$GRANT_EMAIL" '{email:$e, locale:"en"}')" || echo 000)"
      [ "$gk3" = "201" ] ||
        { echo "asking again after a decision was refused: HTTP ${gk3} — 0020 forbids two OPEN, not a second ask"; fail_at; }

      r="$(http GET "$API/api/access-requests" "$OP_TOKEN")"; body="${r#* }"
      again_id="$(jq -r --arg e "$GRANT_EMAIL" '.requests[]? | select(.email == $e and .state == "open") | .id' <<<"$body" 2>/dev/null | awk 'NR==1')"

      if [ -z "$again_id" ]; then
        echo "the second ask never reached the queue — nothing to refuse"; fail_at
      else
        before="$(q "SELECT count(*) FROM tenant WHERE name LIKE 'Smoke Grant %'" 2>/dev/null || echo '?')"

        # IT REFUSES, AND IT NAMES THEM. A bare "already in one" sends an
        # operator off to go and look; the names are what they weigh. Asked
        # twice: plainly, and with the field that used to go ahead anyway, which
        # is no field any more and changes nothing.
        for also in '{}' '{"alsoCreateSecondOrganisation":true}'; do
          r="$(http POST "$API/api/access-requests/${again_id}/grant" "$OP_TOKEN" \
            "$(jq -nc --arg n "$GRANT_ORG 2" --argjson also "$also" '{organisationName:$n} + $also')")"
          code="${r%% *}"; body="${r#* }"
          refusal="$(jq -r '.error // empty' <<<"$body" 2>/dev/null || true)"
          named="$(jq -r --arg o "$GRANT_ORG" '[.organisations[]?] | index($o) // empty' <<<"$body" 2>/dev/null || true)"
          if [ "$code" = "409" ] && [ "$refusal" = "already_in_an_organisation" ] && [ -n "$named" ]; then
            echo "granting a second time is refused, and names the one they have: HTTP 409, ${refusal}"
          else
            echo "a second grant (${also}): HTTP ${code}, error='${refusal}', names the first org: '${named}' — ${body:0:240}"
            echo "    Without the refusal, one address has two organisations and its person can open"
            echo "    neither of them."
            fail_at
          fi
        done

        # AND IT WROTE NOTHING WHILE REFUSING. The check runs before the insert
        # precisely so nothing half-happens; a refusal that had already made the
        # tenant would be worse than no refusal at all. Two counts that could not
        # be read are equal as well, so a '?' is no pass.
        during="$(q "SELECT count(*) FROM tenant WHERE name LIKE 'Smoke Grant %'" 2>/dev/null || echo '?')"
        if [ "$during" = "$before" ] && [ "$before" != "?" ]; then
          echo "the refusal provisioned nothing: organisations before/after = ${before}/${during}"
        else
          echo "the refusal PROVISIONED something: organisations before/after = ${before}/${during}"; fail_at
        fi

        # THE SECOND ORGANISATION, BY THIS GATE'S OWN HAND. No door writes one
        # any more, and somebody may have two from before that day: the search
        # below is how an operator sees it, so it has to find both. Named after
        # the first, so the take-back below removes it too.
        second_tenant="$(q "SELECT gen_random_uuid()" 2>/dev/null || true)"
        q "INSERT INTO tenant (id, name, status) VALUES ('${second_tenant}', '${GRANT_ORG} 2', 'active')" >/dev/null 2>&1 || true
        q "INSERT INTO tenant_member (tenant_id, user_id, email, role, status, invited_at)
           VALUES ('${second_tenant}', 'pending:smoke-$$-second', '${GRANT_EMAIL}', 'owner', 'invited', now())" >/dev/null 2>&1 || true
      fi

      # ---------- FINDING A PERSON, AND THE LOG THAT SAYS YOU DID ----------
      #
      # `GET /api/support/people` crosses every organisation at once — the one
      # read on this surface that is not scoped to a tenant the operator
      # already chose. It exists because an operator with an email address and
      # nothing else could not answer "who is this?", and it is the widest
      # question this product can be asked.
      #
      # So the accountability half is not decoration. Every read writes a
      # `support_read` row against the operator's SUBJECT, inside the same
      # transaction as the read itself, so a read that happened cannot fail to
      # be logged and a log entry cannot describe a read that did not. Nothing
      # anywhere checked that the row appears. A regression there is invisible
      # by construction: the screen still works, the operator still sees the
      # person, and the only thing missing is the record that they looked.
      #
      # ASKED ABOUT THE PERSON THIS RUN JUST CREATED, not about the demo seed.
      # The granted organisation above has exactly one member, whose address
      # this block chose, so the expected count is 1 rather than whatever the
      # seed happens to hold — a number that would go red on a seed change
      # rather than on a defect. It also means the search is answered by a row
      # that did not exist sixty seconds ago, which is the part a fixture
      # cannot prove.
      if [ -n "${new_tenant:-}" ]; then
        # THE FLOOR FIRST. One character matches most of a customer list, and
        # "every person we have" is not an answer to a blank box.
        r="$(http GET "$API/api/support/people?q=a" "$OP_TOKEN")"; code="${r%% *}"
        if [ "$code" = "400" ]; then
          echo "a one-character search is refused: HTTP 400"
        else
          echo "a one-character search: HTTP ${code}, expected 400 — it would match most of a customer list"
          fail_at
        fi

        r="$(http GET "$API/api/support/people?q=${GRANT_EMAIL}" "$OP_TOKEN")"
        code="${r%% *}"; body="${r#* }"
        found="$(jq -r --arg e "$GRANT_EMAIL" '[.people[]? | select(.email == $e)] | length' <<<"$body" 2>/dev/null || echo -1)"
        # EVERY ORGANISATION THIS RUN CREATED, not a count.
        #
        # The block above deliberately makes a SECOND one for this same address,
        # so the person is invited to two by now, and a search that returned
        # only one would be failing at the only job this route has. Asking for
        # both is therefore stronger than asking for a number, and it does not go
        # red when the block above changes how many it makes. MEASURED THE HARD
        # WAY: this asserted `1`, and E2E (managed) #104 answered `matches=2` —
        # the product being right.
        in_first="$(jq -r --arg e "$GRANT_EMAIL" --arg t "$new_tenant" \
          '[.people[]? | select(.email == $e and .tenant_id == $t)] | length' <<<"$body" 2>/dev/null || echo 0)"
        in_second="$(jq -r --arg e "$GRANT_EMAIL" --arg t "${second_tenant:-}" \
          '[.people[]? | select(.email == $e and .tenant_id == $t)] | length' <<<"$body" 2>/dev/null || echo 0)"
        if [ "$code" = "200" ] && [ "$in_first" = "1" ] && [ "$in_second" = "1" ]; then
          echo "the search crosses organisations: the person is found in both this run created (${found} rows)"
        else
          echo "the people search: HTTP ${code}, matches=${found}, in first=${in_first}, in second=${in_second}"
          echo "    A search scoped to one organisation cannot answer 'who is this?', which is the"
          echo "    only question this route exists for."
          fail_at
        fi

        # THE LOG SAYS WHAT WAS ASKED AND WHAT CAME BACK. `view_name` alone
        # answers neither: an operator who searched for one address and one who
        # listed everybody would leave the same row, and the point of keeping
        # the query text is that those are different reads.
        # result_count AGAINST WHAT CAME BACK, not against a constant. The
        # column exists to record what the operator actually saw, so comparing
        # it to the answer is the assertion — and it catches a route that logs
        # a fixed number, which a hardcoded expectation here could not.
        logged="$(q "SELECT count(*) FROM support_read
                      WHERE operator_user_id = '${OP_SUBJECT}' AND view_name = 'people'
                        AND query = '${GRANT_EMAIL}' AND result_count = ${found}" 2>/dev/null || echo '?')"
        if [ "$logged" = "1" ]; then
          echo "the search was written to support_read with its query and its count"
        else
          echo "support_read rows for this search: ${logged}, expected 1"
          echo "    A read that is not logged is the failure this table exists to prevent, and it"
          echo "    is invisible from the screen: the operator still sees the person either way."
          fail_at
        fi

        # AND OPENING ONE IS ITS OWN READ. A different view_name, scoped to the
        # tenant, because "searched for an address" and "opened that account"
        # are different things to anybody reading the log afterwards.
        # THE PERSON IN *THIS* ORGANISATION, not whichever row came back first.
        #
        # This block deliberately made TWO organisations for one address, each
        # invitation with a `pending:` placeholder of its own, so the two rows
        # carry the SAME email and DIFFERENT user_ids. The
        # search orders by `m.email`, which cannot break that tie, and Postgres
        # is free to return either first — so selecting on the address alone was
        # a coin flip that then POSTed the second organisation's user against
        # the first organisation's id. E2E (managed) #184 called tails: HTTP 404,
        # `support_read` person rows = 0.
        #
        # The line above already asks the right question for `in_first`; this
        # asks it again rather than trusting an order nothing pins.
        found_user="$(jq -r --arg e "$GRANT_EMAIL" --arg t "$new_tenant" \
          '[.people[]? | select(.email == $e and .tenant_id == $t)] | .[0].user_id // empty' \
          <<<"$body" 2>/dev/null || true)"
        if [ -n "$found_user" ]; then
          r="$(http POST "$API/api/support/people/${new_tenant}/${found_user}/opened" "$OP_TOKEN" '{}')"
          code="${r%% *}"
          opened="$(q "SELECT count(*) FROM support_read
                        WHERE operator_user_id = '${OP_SUBJECT}' AND view_name = 'person'
                          AND tenant_id = '${new_tenant}'" 2>/dev/null || echo '?')"
          if [ "$code" = "204" ] && [ "$opened" = "1" ]; then
            echo "opening the person is recorded separately: HTTP 204, support_read view_name=person"
          else
            echo "opening the person: HTTP ${code}, support_read person rows = ${opened}, expected 204 and 1"
            fail_at
          fi
        else
          echo "the search answered without a user_id, so there was nobody to open"; fail_at
        fi

        # NOTHING SWEEPS support_read, DELIBERATELY. It is the record of what
        # this run's operator looked at, and a gate that erased its own audit
        # trail would be demonstrating the failure the table exists to catch.
        # The rows outlive the tenant on purpose: `tenant_id` carries no
        # foreign key (migration 0009), so the take-back below cannot be
        # blocked by them and the log keeps describing a read that happened.
        :
      fi
    fi

    # ---------- AND SOMEBODY WHO ASKED WITH AN ADDRESS ALONE ----------
    #
    # Every grant above typed a name for the organisation. Most people who ask
    # give an address and nothing else, and then the operator's card sends no
    # name at all: the organisation is called after what they wrote, until its
    # owner names it.
    #
    # ON 2026-12-26 THAT WAS CLOSED ON LIVE FOR A NIGHT. The card of the release
    # before put the asker's address in the name box itself and sent it back as
    # if somebody had typed it, and the name rule of the day before refuses an
    # address: the operator could let nobody in who had asked that way. The
    # route's tests typed names, and so did this gate.
    #
    # So the door is asked three ways, as it is deployed:
    #   1. ANOTHER ADDRESS TYPED AS THE NAME is refused, and writes nothing. It
    #      comes first and on the request the next step grants, so the refusal
    #      is seen to leave that request open.
    #   2. NO NAME, as the card sends it now: granted, and called after the
    #      address.
    #   3. THE ASKER'S OWN ADDRESS SENT BACK, as a card of the release before
    #      still open in a browser sends it: granted the same way.
    #
    # All three names begin with the prefix the take-back below sweeps, the one
    # that must never exist included.
    BARE_EMAIL="smoke-grant-bare-${SMOKE_MAIL_RUN}@smoke.local"
    BACK_EMAIL="smoke-grant-back-${SMOKE_MAIL_RUN}@smoke.local"
    OTHER_EMAIL="smoke-grant-other-${SMOKE_MAIL_RUN}@smoke.local"
    for knock in "$BARE_EMAIL" "$BACK_EMAIL"; do
      curl -sS -o /dev/null -X POST "${API}/api/access-requests" -H 'Content-Type: application/json' \
        -d "$(jq -nc --arg e "$knock" '{email:$e, locale:"en"}')" || true
    done
    bare_id="$(q "SELECT id FROM access_request WHERE email = '${BARE_EMAIL}' AND state = 'open'" 2>/dev/null | awk 'NR==1')"
    back_id="$(q "SELECT id FROM access_request WHERE email = '${BACK_EMAIL}' AND state = 'open'" 2>/dev/null | awk 'NR==1')"
    if [ -z "$bare_id" ] || [ -z "$back_id" ]; then
      echo "two knocks with an address alone are not both in the queue: '${bare_id}' and '${back_id}'"; fail_at
    else
      r="$(http POST "$API/api/access-requests/${bare_id}/grant" "$OP_TOKEN" \
        "$(jq -nc --arg n "$OTHER_EMAIL" '{organisationName:$n}')")"
      code="${r%% *}"; body="${r#* }"
      refusal="$(jq -r '.error // empty' <<<"$body" 2>/dev/null || true)"
      still="$(q "SELECT (SELECT count(*) FROM access_request WHERE id = '${bare_id}' AND state = 'open')
               ||'/'|| (SELECT count(*) FROM tenant WHERE name = '${OTHER_EMAIL}')" 2>/dev/null || echo '?')"
      if [ "$code" = "400" ] && [ "$refusal" = "organisation_name_refused" ] && [ "$still" = "1/0" ]; then
        echo "another address typed as the organisation's name is refused, and the request stays open: HTTP 400, ${refusal}"
      else
        echo "another address typed as the name: HTTP ${code}, error='${refusal}', request open/organisation made = ${still}"
        echo "    Expected 400, organisation_name_refused and 1/0. An invitation carries the"
        echo "    organisation's name to any address its owner types, so an address is no name."
        fail_at
      fi

      let_in_unnamed() { # let_in_unnamed <what was sent> <request id> <the asker's address> <the body>
        local sent="$1" id="$2" email="$3" made called
        r="$(http POST "$API/api/access-requests/${id}/grant" "$OP_TOKEN" "$4")"
        code="${r%% *}"; body="${r#* }"
        made="$(jq -r '.tenantId // empty' <<<"$body" 2>/dev/null || true)"
        called="$(q "SELECT name FROM tenant WHERE id::text = '${made}'" 2>/dev/null | awk 'NR==1')"
        if [ "$code" = "201" ] && [ -n "$made" ] && [ "$called" = "$email" ]; then
          echo "somebody who asked with an address alone is let in (${sent}), and their organisation is called after the address"
        else
          echo "letting in somebody who asked with an address alone (${sent}): HTTP ${code}, organisation called '${called}' — ${body:0:240}"
          echo "    Expected 201 and an organisation called '${email}'. This is the card nobody"
          echo "    typed in, and the grant an operator presses most."
          fail_at
        fi
      }
      let_in_unnamed 'no name' "$bare_id" "$BARE_EMAIL" '{}'
      let_in_unnamed 'their own address sent back' "$back_id" "$BACK_EMAIL" \
        "$(jq -nc --arg n "$BACK_EMAIL" '{organisationName:$n}')"
    fi

    # TAKE IT BACK. Requests first, then tenants — see the header above. The
    # second pattern is for the organisations called after an address.
    q "DELETE FROM access_request WHERE email LIKE 'smoke-grant-%@smoke.local'" >/dev/null 2>&1 || true
    q "DELETE FROM tenant WHERE name LIKE 'Smoke Grant %' OR name LIKE 'smoke-grant-%@smoke.local'" >/dev/null 2>&1 || true
    g_left="$(q "SELECT (SELECT count(*) FROM access_request WHERE email LIKE 'smoke-grant-%@smoke.local')
              ||'/'|| (SELECT count(*) FROM tenant WHERE name LIKE 'Smoke Grant %' OR name LIKE 'smoke-grant-%@smoke.local')" 2>/dev/null || echo '?')"
    if [ "$g_left" = "0/0" ]; then
      echo "the gate's organisation was taken back: requests/tenants left = ${g_left}"
    else
      echo "the gate's organisation was NOT taken back: requests/tenants left = ${g_left}"
      echo "    A tenant per nightly run accumulates in the stack this same script measures."
      fail_at
    fi


    # ---------- THE OTHER DECISION, AND THE MAIL THAT DOES OR DOES NOT GO ----------
    #
    # Granting is covered above. Declining was not, and it is the decision an
    # operator makes far more often: the front door is public and rate-limited
    # but still public, so junk reaches this queue and most of what arrives
    # there is answered `no`.
    #
    # It carries the only outward-facing act on this surface. A grant's mail is
    # a courtesy to somebody who asked; a DECLINE's mail goes to an address a
    # stranger typed, and mailing a forged one means mailing an uninvolved
    # person. That is why `notify` exists, why it is EXPLICIT rather than
    # defaulted, and why `skipped` and `off` are different words: one is a
    # choice a human made, the other is a deployment that cannot send and hands
    # them a manual step. A gate that collapsed those would tell an operator to
    # go and email somebody they deliberately ignored.
    #
    # Both halves are asked here, and the quiet one is asked as a NEGATIVE:
    # not "the API said skipped" but "no mail reached the catcher". The API's
    # own word for what it did is exactly what a broken send would also say.
    DECLINE_LOUD="smoke-decline-loud-${SMOKE_MAIL_RUN}@smoke.local"
    DECLINE_QUIET="smoke-decline-quiet-${SMOKE_MAIL_RUN}@smoke.local"

    q "DELETE FROM access_request WHERE email LIKE 'smoke-decline-%@smoke.local'" >/dev/null 2>&1 || true

    decline_one() { # decline_one <email> <notify true|false> -> prints "<code> <notified> <state>"
      local email="$1" notify="$2" id code body notified state
      curl -sS -o /dev/null -X POST "${API}/api/access-requests" -H 'Content-Type: application/json' \
        -d "$(jq -nc --arg e "$email" '{email:$e, locale:"en"}')" || true
      id="$(q "SELECT id FROM access_request WHERE email = '${email}' AND state = 'open'" 2>/dev/null | awk 'NR==1')"
      [ -n "$id" ] || { printf '%s %s %s\n' "no-request" "-" "-"; return 0; }
      body="$(http POST "$API/api/access-requests/${id}/decline" "$OP_TOKEN" \
        "$(jq -nc --argjson n "$notify" '{note:"smoke: not a real applicant", notify:$n}')")"
      code="${body%% *}"; body="${body#* }"
      notified="$(jq -r '.notified // empty' <<<"$body" 2>/dev/null || true)"
      state="$(q "SELECT state FROM access_request WHERE id = '${id}'" 2>/dev/null || echo '?')"
      printf '%s %s %s\n' "$code" "${notified:--}" "$state"
    }

    # HOW THE MAIL IS COUNTED, which E2E (managed) #105 had to teach this block.
    # A Mailpit search on an address matches every message that MENTIONS it, and
    # the knock above sends the operator a mail naming the applicant — so
    # `messages_count` for a quiet decline came back 1 with nothing whatsoever
    # having been sent to that person. Counting by RECIPIENT is the only count
    # that answers the question this block is asking.
    mail_to_count() { # mail_to_count <address> -> caught messages ADDRESSED to it
      curl -fsS --get "${MAILPIT}/api/v1/search" --data-urlencode "query=$1" \
        | jq -r --arg a "$1" '[.messages[]? | select([.To[]?.Address] | index($a))] | length' \
        2>/dev/null || echo '?'
    }

    # THE QUIET ONE GOES FIRST, and that ordering IS part of the assertion.
    # "No mail arrived" is worth nothing unless a mail could have arrived in the
    # same window: asked on its own it passes just as happily on a dead SMTP
    # pipe. Declining quietly first and reading the answer only once the loud
    # one's mail has landed makes that arrival the positive control for this
    # negative — the same shape as the canary check further down.
    read -r qd_code qd_notified qd_state <<<"$(decline_one "$DECLINE_QUIET" false)"
    if [ "$qd_code" = "200" ] && [ "$qd_notified" = "skipped" ] && [ "$qd_state" = "declined" ]; then
      echo "a quiet decline is recorded: HTTP 200, notified=skipped, state=declined"
    else
      echo "declining quietly: HTTP ${qd_code}, notified=${qd_notified}, state=${qd_state} (expected 200/skipped/declined)"
      fail_at
    fi

    read -r d_code d_notified d_state <<<"$(decline_one "$DECLINE_LOUD" true)"
    if [ "$d_code" = "200" ] && [ "$d_notified" = "sent" ] && [ "$d_state" = "declined" ]; then
      echo "a decline is recorded and the applicant is told: HTTP 200, notified=sent, state=declined"
    else
      echo "declining loudly: HTTP ${d_code}, notified=${d_notified}, state=${d_state} (expected 200/sent/declined)"
      echo "    'off' or 'failed' here means this deployment could not send and the operator is"
      echo "    now the only person who can tell them — which is a different problem from a refusal."
      fail_at
    fi

    # AND IT REACHED THE APPLICANT, not the operator's own channel. The knock
    # mail goes to NOTIFY_TO and must never go to the person; this one is the
    # exact opposite, and the two are easy to wire the wrong way round.
    d_to=0
    for _ in $(seq 1 20); do
      d_to="$(mail_to_count "$DECLINE_LOUD")"
      [ "${d_to:-0}" != "0" ] && break
      sleep 1
    done
    if [ "${d_to:-0}" != "0" ] && [ "${d_to}" != "?" ]; then
      echo "the refusal was addressed to the applicant, as a refusal must be (${d_to} mail)"
    else
      echo "nobody told ${DECLINE_LOUD} they were declined: ${d_to} addressed to them within 20s"
      echo "    A message that merely MENTIONS them is the operator's copy of the knock, not"
      echo "    their refusal — which is why this counts recipients."
      fail_at
    fi

    # AND NOW the negative, standing on that arrival.
    qd_seen="$(mail_to_count "$DECLINE_QUIET")"
    if [ "${qd_seen:-1}" = "0" ]; then
      echo "and the quiet one was left alone: 0 addressed to them, in the window that delivered the other"
    else
      echo "a quiet decline still mailed ${DECLINE_QUIET}: ${qd_seen} message(s) addressed to them"
      echo "    Unticking the box is a decision about a person who may not exist. A mail sent"
      echo "    anyway reaches whoever really owns that address."
      fail_at
    fi

    q "DELETE FROM access_request WHERE email LIKE 'smoke-decline-%@smoke.local'" >/dev/null 2>&1 || true
    d_left="$(q "SELECT count(*) FROM access_request WHERE email LIKE 'smoke-decline-%@smoke.local'" 2>/dev/null || echo '?')"
    [ "$d_left" = "0" ] ||
      { echo "the gate's declined requests were NOT taken back: ${d_left} left"; fail_at; }

    # ---------- THE SAME BUTTONS, PRESSED BY SOMEBODY WHO IS NOT AN OPERATOR ----------
    #
    # Every block above is a positive: an operator presses, the product answers.
    # The property all of them rest on is the negative, and it is the one that
    # has never been pressed on a real stack.
    #
    # The support views bypass row security ON PURPOSE — an operator has no
    # tenant, so a view honouring the tenant policy would be useless to them —
    # which means there is NO SECOND NET. One
    # `EXISTS (SELECT 1 FROM platform_operator WHERE user_id = app.current_user)`
    # inside each view is the entire boundary. A deployment where that predicate
    # was dropped, mis-owned, or shadowed by a re-created view serves every
    # customer's metadata to anybody who can sign in, and every check above it
    # would stay green while it did.
    #
    # `$TOK_R` is the right instrument for it, and deliberately not a stranger:
    # it belongs to a real signed-in person who IS A MEMBER of `$APPLY_TENANT`.
    # A support route that quietly fell back to tenant scope would answer 200
    # here — and a test that only ever asked about organisations the caller has
    # nothing to do with would never find out.
    BOUNDARY_EMAIL="smoke-boundary-${SMOKE_MAIL_RUN}@smoke.local"
    q "DELETE FROM access_request WHERE email LIKE 'smoke-boundary-%@smoke.local'" >/dev/null 2>&1 || true

    # THE INSTRUMENT IS WHAT THIS CLAIMS IT IS, asked of the database rather
    # than assumed. Every line below reads as a pass if `$TOK_R` were an
    # operator with no membership: 404 everywhere, zero rows, nothing written.
    # The two counts are what make the refusals mean refusal.
    b_isop="$(q "SELECT count(*) FROM platform_operator WHERE user_id = '${APPLY_SUBJECT}'" 2>/dev/null || echo '?')"
    b_member="$(q "SELECT count(*) FROM tenant_member
                    WHERE tenant_id = '${APPLY_TENANT}' AND user_id = '${APPLY_SUBJECT}'" 2>/dev/null || echo '?')"
    if [ "$b_isop" = "0" ] && [ "$b_member" = "1" ]; then
      echo "the boundary is asked by a member who is not an operator: operator=0, membership=1"
    else
      echo "the non-operator instrument is wrong: platform_operator=${b_isop}, tenant_member=${b_member} (expected 0/1)"
      echo "    Everything below would pass for the wrong reason, so nothing below is asked."
      fail_at
    fi

    if [ "$b_isop" = "0" ] && [ "$b_member" = "1" ]; then
      b_ghost="$(q "SELECT gen_random_uuid()" 2>/dev/null || echo '')"
      b_ghost_real="$(q "SELECT count(*) FROM tenant WHERE id = '${b_ghost}'" 2>/dev/null || echo '?')"
      [ "$b_ghost_real" = "0" ] ||
        { echo "the invented organisation id is not invented: ${b_ghost} matches ${b_ghost_real} row(s)"; fail_at; }

      # THE CONTROL FIRST. A 404 proves nothing if the route answers 404 to
      # everybody — a mis-typed path, a dropped view, a stack that never wired
      # this surface at all would all read as a boundary holding.
      b_op="$(http GET "$API/api/support/tenants/${APPLY_TENANT}" "$OP_TOKEN")"
      b_op_code="${b_op%% *}"
      if [ "$b_op_code" = "200" ]; then
        echo "the organisation is readable through the operator's window: HTTP 200"
      else
        echo "the operator cannot read ${APPLY_TENANT} either: HTTP ${b_op_code} — the refusals below prove nothing"
        fail_at
      fi

      # AND NOW THE SAME ID, THE SAME ROUTE, THE OTHER TOKEN.
      b_real="$(http GET "$API/api/support/tenants/${APPLY_TENANT}" "$TOK_R")"
      b_real_code="${b_real%% *}"; b_real_body="${b_real#* }"
      b_fake="$(http GET "$API/api/support/tenants/${b_ghost}" "$TOK_R")"
      b_fake_code="${b_fake%% *}"; b_fake_body="${b_fake#* }"
      if [ "$b_real_code" = "404" ]; then
        echo "a member of that organisation still cannot read it through the operator's window: HTTP 404"
      else
        echo "THE SUPPORT SURFACE ANSWERED A NON-OPERATOR: HTTP ${b_real_code} for ${APPLY_TENANT}"
        echo "    ${b_real_body:0:200}"
        echo "    This is every customer's metadata, served to anybody with an account."
        fail_at
      fi

      # AND IT DOES NOT SAY WHICH KIND OF NOTHING. The route's own comment
      # promises a non-operator cannot tell whether an id exists; that promise
      # is only kept if the two answers are indistinguishable, which is a
      # comparison and not a status code.
      if [ "$b_real_code" = "$b_fake_code" ] && [ "$b_real_body" = "$b_fake_body" ]; then
        echo "a real organisation and an invented one are answered identically: ${b_fake_code}, same body"
      else
        echo "the refusal leaks which ids exist: real -> ${b_real_code} ${b_real_body:0:80}"
        echo "                                   invented -> ${b_fake_code} ${b_fake_body:0:80}"
        fail_at
      fi

      # THE AUDIT LOG IS NOT WRITABLE BY THE PERSON IT IS ABOUT. `/opened` is
      # the one operator route whose whole purpose is to write a row, and it is
      # asked here about a membership that genuinely exists — so a route that
      # recorded first and checked afterwards would leave a row claiming a
      # non-operator read somebody's account.
      b_reads_before="$(q "SELECT count(*) FROM support_read WHERE operator_user_id = '${APPLY_SUBJECT}'" 2>/dev/null || echo '?')"
      b_open="$(http POST "$API/api/support/people/${APPLY_TENANT}/${APPLY_SUBJECT}/opened" "$TOK_R" '{}')"
      b_open_code="${b_open%% *}"
      b_reads_after="$(q "SELECT count(*) FROM support_read WHERE operator_user_id = '${APPLY_SUBJECT}'" 2>/dev/null || echo '?')"
      if [ "$b_open_code" = "404" ] && [ "$b_reads_after" = "$b_reads_before" ]; then
        echo "a non-operator cannot open a person, nor write that they did: HTTP 404, support_read unchanged (${b_reads_after})"
      else
        echo "opening a person as a non-operator: HTTP ${b_open_code}, support_read ${b_reads_before} -> ${b_reads_after}"
        echo "    A row here says somebody read an account. Written by the wrong hand it is worse"
        echo "    than no row at all, because the log is what a later question gets answered from."
        fail_at
      fi

      # THE QUEUE, AND THE DECISION. Both asked against a request that really is
      # open at this moment, because "no rows" and "no such row" are the same
      # answer to somebody who cannot see any.
      #
      # One more knock on a public, rate-limited door. The cap is 60 an hour and
      # — with `TRUST_PROXY` unset — service-wide rather than per caller, so it
      # is worth keeping in mind: this gate's knocks are still in single figures
      # and the API container is recreated at every bring-up, which resets the
      # window anyway. If a later block pushes the total near the cap, the
      # failure will appear as a 429 on somebody else's line, not on this one.
      curl -sS -o /dev/null -X POST "${API}/api/access-requests" -H 'Content-Type: application/json' \
        -d "$(jq -nc --arg e "$BOUNDARY_EMAIL" '{email:$e, locale:"en"}')" || true
      b_id="$(q "SELECT id FROM access_request WHERE email = '${BOUNDARY_EMAIL}' AND state = 'open'" 2>/dev/null | awk 'NR==1')"
      queue_len() { # queue_len <token> -> how many requests that token is shown
        local r
        r="$(http GET "$API/api/access-requests" "$1")"
        # A 500 answered as "0 requests" would read as the boundary holding.
        [ "${r%% *}" = "200" ] || { echo "?"; return 0; }
        jq -r '.requests | length' <<<"${r#* }" 2>/dev/null || echo '?'
      }
      b_op_sees="$(queue_len "$OP_TOKEN")"
      b_sees="$(queue_len "$TOK_R")"
      case "$b_op_sees" in ''|*[!0-9]*) b_op_sees=-1 ;; esac
      if [ -n "$b_id" ] && [ "$b_op_sees" -ge 1 ] && [ "$b_sees" = "0" ]; then
        echo "the queue is invisible to a non-operator while it is not empty: operator sees ${b_op_sees}, they see 0"
      else
        echo "the access queue as a non-operator: id='${b_id:-<none>}', operator sees ${b_op_sees}, they see ${b_sees}"
        echo "    Expected a knock to exist, the operator to see it, and them to see none."
        fail_at
      fi

      if [ -n "$b_id" ]; then
        b_dec="$(http POST "$API/api/access-requests/${b_id}/decline" "$TOK_R" \
          '{"note":"smoke: a decision that is not theirs to make","notify":false}')"
        b_dec_code="${b_dec%% *}"
        b_after="$(q "SELECT state FROM access_request WHERE id = '${b_id}'" 2>/dev/null || echo '?')"
        if [ "$b_dec_code" = "404" ] && [ "$b_after" = "open" ]; then
          echo "and they cannot answer it: HTTP 404, the request is still open"
        else
          echo "DECIDING SOMEBODY ELSE'S REQUEST: HTTP ${b_dec_code}, state is now '${b_after}' (expected 404/open)"
          echo "    A refusal that went through silently is the one failure the reply cannot show:"
          echo "    the applicant is told no by somebody who was never given that button."
          fail_at
        fi
      fi
    fi

    q "DELETE FROM access_request WHERE email LIKE 'smoke-boundary-%@smoke.local'" >/dev/null 2>&1 || true
    b_left="$(q "SELECT count(*) FROM access_request WHERE email LIKE 'smoke-boundary-%@smoke.local'" 2>/dev/null || echo '?')"
    [ "$b_left" = "0" ] ||
      { echo "the boundary block's request was NOT taken back: ${b_left} left"; fail_at; }

    # ---------- THE DECISION THAT WAS ALREADY MADE ----------
    #
    # Two operators looking at the same queue, or one who clicked twice on a
    # slow connection. Both routes check `state != 'open'` INSIDE the
    # transaction that would otherwise write — the only place that check means
    # anything — and both answer 409. What a gate has to prove is not the
    # status code but what did NOT happen behind it.
    #
    # Granting twice would make a second organisation with one person owning
    # both, who can then open neither (an account has one, 2026-12-23); the
    # route's own 409 names it — "either create a second organisation or lose
    # the first".
    # Declining twice mails somebody a refusal they have already read. Granting
    # something that was declined turns a no into an organisation.
    #
    # And a decision is a RECORD, not only a state. `decided_by`, `decided_at`
    # and `decision_note` say who said it and why, and a second press that
    # quietly re-stamped them would write the first operator out of the queue's
    # own history while the state stayed exactly right — the kind of defect
    # that surfaces months later, in an argument about who decided what.
    #
    # `mail_to_count` comes from the decline block above: the same question,
    # asked for the same reason. Named here rather than assumed, because a
    # missing function in bash is an empty answer, and an empty answer is what
    # this block would read as "no second mail was sent".
    if ! declare -F mail_to_count >/dev/null 2>&1; then
      echo "mail_to_count is gone — this block cannot tell a second mail from none"; fail_at
    fi

    DECIDED_NO="smoke-decided-no-${SMOKE_MAIL_RUN}@smoke.local"
    DECIDED_YES="smoke-decided-yes-${SMOKE_MAIL_RUN}@smoke.local"
    DECIDED_ORG="Smoke Decided ${SMOKE_MAIL_RUN}"
    q "DELETE FROM access_request WHERE email LIKE 'smoke-decided-%@smoke.local'" >/dev/null 2>&1 || true
    q "DELETE FROM tenant WHERE name LIKE 'Smoke Decided %'" >/dev/null 2>&1 || true

    knock_open() { # knock_open <email> -> the id of the open request, or empty
      curl -sS -o /dev/null -X POST "${API}/api/access-requests" -H 'Content-Type: application/json' \
        -d "$(jq -nc --arg e "$1" '{email:$e, locale:"en"}')" || true
      # `awk 'NR==1'` rather than `head -1`: head stops reading and psql takes the
      # SIGPIPE. At most one row can come back anyway — migration 0020 forbids two
      # OPEN requests per address — so this is about the pipe, not the count.
      q "SELECT id FROM access_request WHERE email = '$1' AND state = 'open'" 2>/dev/null | awk 'NR==1'
    }

    # ---- SAID NO, THEN ASKED AGAIN ----
    dn_id="$(knock_open "$DECIDED_NO")"
    if [ -z "$dn_id" ]; then
      echo "the gate could not file a request to decide twice: no open row for ${DECIDED_NO}"; fail_at
    else
      dn_first="$(http POST "$API/api/access-requests/${dn_id}/decline" "$OP_TOKEN" \
        '{"note":"smoke: the first decision, and the one that stands","notify":true}')"
      [ "${dn_first%% *}" = "200" ] ||
        { echo "the first decline was refused: HTTP ${dn_first%% *}"; fail_at; }

      # THE FIRST MAIL IS THE CONTROL for the second one's absence, exactly as
      # in the decline block: "no further mail" on a dead pipe is not a finding.
      dn_mail=0
      for _ in $(seq 1 20); do
        dn_mail="$(mail_to_count "$DECIDED_NO")"
        [ "${dn_mail:-0}" != "0" ] && break
        sleep 1
      done
      [ "${dn_mail:-0}" = "1" ] ||
        { echo "the first refusal did not reach ${DECIDED_NO}: ${dn_mail} addressed to them"; fail_at; }

      # WHO DECIDED IT, before anybody presses anything a second time.
      dn_was="$(q "SELECT decided_by ||'|'|| coalesce(decision_note,'') ||'|'|| decided_at
                     FROM access_request WHERE id = '${dn_id}'" 2>/dev/null || echo '?')"

      dn_again="$(http POST "$API/api/access-requests/${dn_id}/decline" "$OP_TOKEN" \
        '{"note":"smoke: a second note that must not land","notify":true}')"
      dn_now="$(q "SELECT decided_by ||'|'|| coalesce(decision_note,'') ||'|'|| decided_at
                     FROM access_request WHERE id = '${dn_id}'" 2>/dev/null || echo '??')"
      dn_state="$(q "SELECT state FROM access_request WHERE id = '${dn_id}'" 2>/dev/null || echo '?')"
      dn_mail2="$(mail_to_count "$DECIDED_NO")"
      if [ "${dn_again%% *}" = "409" ] && [ "$dn_state" = "declined" ] &&
         [ "$dn_now" = "$dn_was" ] && [ "$dn_mail2" = "$dn_mail" ]; then
        echo "a refusal is answered once: HTTP 409, the first decision and its note stand, still ${dn_mail2} mail"
      else
        echo "deciding a declined request again: HTTP ${dn_again%% *}, state=${dn_state}, mail ${dn_mail} -> ${dn_mail2}"
        echo "    record before: ${dn_was}"
        echo "    record after:  ${dn_now}"
        echo "    A second press that re-stamps decided_by writes the first operator out of the"
        echo "    queue's history, and a second mail tells somebody twice that they were refused."
        fail_at
      fi

      # AND THE OTHER BUTTON, on the same decided row. This is the one whose
      # wrong answer creates an organisation out of a refusal.
      dn_tenants_before="$(q "SELECT count(*) FROM tenant WHERE name LIKE 'Smoke Decided %'" 2>/dev/null || echo '?')"
      dn_grant="$(http POST "$API/api/access-requests/${dn_id}/grant" "$OP_TOKEN" \
        "$(jq -nc --arg n "$DECIDED_ORG" '{organisationName:$n}')")"
      dn_tenants_after="$(q "SELECT count(*) FROM tenant WHERE name LIKE 'Smoke Decided %'" 2>/dev/null || echo '?')"
      if [ "${dn_grant%% *}" = "409" ] && [ "$dn_tenants_after" = "$dn_tenants_before" ]; then
        echo "and a no cannot be turned into an organisation: HTTP 409, organisations ${dn_tenants_after}"
      else
        echo "granting a DECLINED request: HTTP ${dn_grant%% *}, organisations ${dn_tenants_before} -> ${dn_tenants_after}"
        fail_at
      fi
    fi

    # ---- SAID YES, THEN ASKED AGAIN ----
    dy_id="$(knock_open "$DECIDED_YES")"
    if [ -z "$dy_id" ]; then
      echo "the gate could not file a request to grant and then re-decide: no open row for ${DECIDED_YES}"; fail_at
    else
      dy_grant="$(http POST "$API/api/access-requests/${dy_id}/grant" "$OP_TOKEN" \
        "$(jq -nc --arg n "$DECIDED_ORG" '{organisationName:$n}')")"
      dy_tenant="$(jq -r '.tenantId // empty' <<<"${dy_grant#* }" 2>/dev/null || true)"
      [ "${dy_grant%% *}" = "201" ] && [ -n "$dy_tenant" ] ||
        { echo "the gate's second grant failed: HTTP ${dy_grant%% *} — ${dy_grant#* }"; fail_at; }

      dy_mail=0
      for _ in $(seq 1 20); do
        dy_mail="$(mail_to_count "$DECIDED_YES")"
        [ "${dy_mail:-0}" != "0" ] && break
        sleep 1
      done

      dy_again="$(http POST "$API/api/access-requests/${dy_id}/decline" "$OP_TOKEN" \
        '{"note":"smoke: taking back an organisation by declining it","notify":true}')"
      dy_state="$(q "SELECT state FROM access_request WHERE id = '${dy_id}'" 2>/dev/null || echo '?')"
      dy_still="$(q "SELECT (SELECT count(*) FROM tenant WHERE id = '${dy_tenant:-00000000-0000-4000-8000-000000000000}')
                    ||'/'|| (SELECT count(*) FROM tenant_member
                               WHERE tenant_id = '${dy_tenant:-00000000-0000-4000-8000-000000000000}'
                                 AND role = 'owner' AND status = 'invited')" 2>/dev/null || echo '?')"
      dy_mail2="$(mail_to_count "$DECIDED_YES")"
      if [ "${dy_again%% *}" = "409" ] && [ "$dy_state" = "granted" ] &&
         [ "$dy_still" = "1/1" ] && [ "$dy_mail2" = "$dy_mail" ]; then
        echo "a grant is not undone by pressing the other button: HTTP 409, organisation/invitation = ${dy_still}"
      else
        echo "declining a GRANTED request: HTTP ${dy_again%% *}, state=${dy_state}, organisation/invitation=${dy_still}, mail ${dy_mail} -> ${dy_mail2}"
        echo "    A decline that landed here would leave an organisation nobody is the owner of,"
        echo "    or tell somebody their access was refused after they had already been let in."
        fail_at
      fi
    fi

    # TAKE IT BACK. Requests first, then tenants — ON DELETE RESTRICT again.
    q "DELETE FROM access_request WHERE email LIKE 'smoke-decided-%@smoke.local'" >/dev/null 2>&1 || true
    q "DELETE FROM tenant WHERE name LIKE 'Smoke Decided %'" >/dev/null 2>&1 || true
    dd_left="$(q "SELECT (SELECT count(*) FROM access_request WHERE email LIKE 'smoke-decided-%@smoke.local')
              ||'/'|| (SELECT count(*) FROM tenant WHERE name LIKE 'Smoke Decided %')" 2>/dev/null || echo '?')"
    [ "$dd_left" = "0/0" ] ||
      { echo "the twice-decided requests were NOT taken back: requests/tenants left = ${dd_left}"; fail_at; }

    # ---------- HOW FAR AN OPERATOR CAN WALK, AND WHAT THE LOG SAYS AT EACH STEP ----------
    #
    # Three levels, and deliberately no fourth. The list names organisations,
    # one organisation names its connections, migrations, invoices, members and
    # usage, one migration names its domains — and it stops there, because a
    # screen that lists ITEMS is a screen that shows subject lines. The
    # metadata boundary is the product's promise, and it is the kind of promise
    # that erodes one convenient field at a time.
    #
    # Each level writes a `support_read` row, and the ROW IS THE POINT. This
    # surface bypasses tenant row security, so the log is the only record of
    # what a person with that power actually looked at. Two details in it are
    # easy to get wrong and invisible from the screen either way:
    #
    #   - the list and the retained-invoices screen record a NULL tenant, on
    #     purpose: there is no organisation to name. A route that attributed
    #     them to some tenant would put a read in that customer's history that
    #     never happened.
    #   - a 404 writes NOTHING. Logging one would put organisations in the
    #     record that the operator never saw — and an id they guessed wrong is
    #     not a read of anybody's data.
    #
    # Counted as DELTAS rather than totals: the boundary block above already
    # reads one organisation as its control, so a total of 1 was never the
    # right expectation and pinning one would break the moment another block
    # looks at anything.
    #
    # NOTHING SWEEPS THESE ROWS, for the reason the people block gives: a gate
    # that erased its own audit trail would be demonstrating the failure the
    # table exists to catch.
    reads_of() { # reads_of <view_name> [tenant predicate] -> how many this operator has
      q "SELECT count(*) FROM support_read
          WHERE operator_user_id = '${OP_SUBJECT}' AND view_name = '$1'
            AND ${2:-true}" 2>/dev/null || echo '?'
    }
    delta_ok() { # delta_ok <before> <after> -> did exactly one row appear
      case "$1" in ''|*[!0-9]*) return 1 ;; esac
      case "$2" in ''|*[!0-9]*) return 1 ;; esac
      [ "$(( $2 - $1 ))" = "1" ]
    }

    # ---- LEVEL 1: every organisation, attributed to none of them ----
    l1_before="$(reads_of tenants 'tenant_id IS NULL')"
    l1="$(http GET "$API/api/support/tenants" "$OP_TOKEN")"
    l1_count="$(jq -r '.tenants | length' <<<"${l1#* }" 2>/dev/null || echo '?')"
    l1_after="$(reads_of tenants 'tenant_id IS NULL')"
    # `-ge` on a non-number is a bash error, not a failed comparison, and the
    # `&&` chain would then fall through to the right branch for the wrong
    # reason with noise on stderr. Sanitised to a number that cannot pass.
    case "$l1_count" in ''|*[!0-9]*) l1_count=-1 ;; esac
    if [ "${l1%% *}" = "200" ] && [ "$l1_count" -ge 1 ] &&
       delta_ok "$l1_before" "$l1_after"; then
      echo "level 1 — the list of organisations: HTTP 200, ${l1_count} of them, logged against no tenant"
    else
      echo "level 1: HTTP ${l1%% *}, organisations=${l1_count}, null-tenant reads ${l1_before} -> ${l1_after}"
      echo "    A list read attributed to one organisation is a read in that customer's history"
      echo "    that never happened; one not logged at all is the record this table exists to be."
      fail_at
    fi

    # ---- LEVEL 2: one organisation, and every section of it ----
    l2_before="$(reads_of tenant "tenant_id = '${APPLY_TENANT}'")"
    l2="$(http GET "$API/api/support/tenants/${APPLY_TENANT}" "$OP_TOKEN")"
    l2_body="${l2#* }"
    # `has` rather than a length: an empty connections list is a true answer for
    # an organisation with none, and a MISSING key is a screen with a hole in it.
    l2_shape="$(jq -r '[.tenant, .connections, .migrations, .invoices, .members, .usage]
                       | map(. != null) | all' <<<"$l2_body" 2>/dev/null || echo false)"
    l2_id="$(jq -r '.tenant.tenant_id // empty' <<<"$l2_body" 2>/dev/null || true)"
    l2_after="$(reads_of tenant "tenant_id = '${APPLY_TENANT}'")"
    if [ "${l2%% *}" = "200" ] && [ "$l2_shape" = "true" ] && [ "$l2_id" = "$APPLY_TENANT" ] &&
       delta_ok "$l2_before" "$l2_after"; then
      echo "level 2 — one organisation, all six sections, logged against that organisation"
    else
      echo "level 2: HTTP ${l2%% *}, every section present=${l2_shape}, tenant='${l2_id}',"
      echo "         reads for this tenant ${l2_before} -> ${l2_after}"
      fail_at
    fi

    # ---- AND A 404 WRITES NOTHING ----
    l2_ghost="$(q "SELECT gen_random_uuid()" 2>/dev/null || echo '')"
    l2_miss_before="$(reads_of tenant 'true')"
    l2_miss="$(http GET "$API/api/support/tenants/${l2_ghost}" "$OP_TOKEN")"
    l2_miss_after="$(reads_of tenant 'true')"
    if [ "${l2_miss%% *}" = "404" ] && [ "$l2_miss_after" = "$l2_miss_before" ]; then
      echo "an organisation that does not exist is not written into anybody's history: HTTP 404, no row"
    else
      echo "reading a missing organisation: HTTP ${l2_miss%% *}, tenant reads ${l2_miss_before} -> ${l2_miss_after}"
      echo "    A logged 404 puts organisations in the record the operator never saw."
      fail_at
    fi

    # ---- LEVEL 3: one migration, attributed to ITS OWN organisation ----
    l3_before="$(reads_of migration "tenant_id = '${APPLY_TENANT}'")"
    l3="$(http GET "$API/api/support/migrations/${APPLY_MAPPING}" "$OP_TOKEN")"
    l3_body="${l3#* }"
    l3_id="$(jq -r '.migration.mapping_id // empty' <<<"$l3_body" 2>/dev/null || true)"
    l3_domains="$(jq -r '.domains | length' <<<"$l3_body" 2>/dev/null || echo '?')"
    l3_after="$(reads_of migration "tenant_id = '${APPLY_TENANT}'")"
    case "$l3_domains" in ''|*[!0-9]*) l3_domains=-1 ;; esac
    if [ "${l3%% *}" = "200" ] && [ "$l3_id" = "$APPLY_MAPPING" ] &&
       [ "$l3_domains" -ge 1 ] && delta_ok "$l3_before" "$l3_after"; then
      echo "level 3 — one migration and its ${l3_domains} domain(s), logged against the migration's own organisation"
    else
      echo "level 3: HTTP ${l3%% *}, mapping='${l3_id}', domains=${l3_domains},"
      echo "         reads for this tenant ${l3_before} -> ${l3_after}"
      echo "    The tenant is read back from the view rather than taken from the request —"
      echo "    there is no path for an operator to name who a read gets attributed to."
      fail_at
    fi

    # ---- AND THERE IS NO LEVEL FOUR ----
    #
    # MEASURED THE HARD WAY. This first looked for a real `natural_key` — the
    # href or UID — reasoning that the only convincing version of "it does not
    # show items" is that a string identifying one is absent from the answer.
    # E2E (managed) #109 answered `key=''`, and the product was right: the
    # ledger writes `naturalKey: ''` and keeps only the hash. There is no
    # plaintext item identifier stored to leak, which is a better fact than the
    # one the check was reaching for.
    #
    # So the boundary is asked two ways, and neither can go vacuous:
    #
    #   THE SHAPE — exactly two keys at the top, and no item-level name
    #   anywhere in the body holding anything but a number. This is the one
    #   that cannot be satisfied by accident: a level four would have to
    #   introduce a key to hold it, and what it holds is a list, an object or
    #   a string. A number holds no subject, href or hash: E2E (managed) #216
    #   failed on `items`, the count `last_pass_metrics` has carried since a
    #   completed pass writes it (#1335), and a count is what §17 allows there.
    #   The names found are printed, so a failure says which.
    #
    #   A NEEDLE THAT EXISTS — this tenant's own `natural_key_hash`, which IS
    #   what identifies an item in this schema. Absent from the answer, or the
    #   run fails; and an empty needle fails rather than matching everything.
    #
    # `l4_named` and `l4_found` are one program with a different last step
    # (scripts/a-count-the-gate-took-for-a-fourth-level.unit.test.ts holds them
    # to it, and runs both on #216's answer and on a fourth level's).
    l4_top="$(jq -r 'keys | join(",")' <<<"$l3_body" 2>/dev/null || echo '?')"
    l4_named="$(jq -r '[paths as $p | select(($p[-1] | type) == "string")
                         | select((getpath($p) | type) != "number") | $p[-1]] | unique
                       | map(select(. == "items" or . == "item" or . == "natural_key"
                                    or . == "natural_key_hash" or . == "source_ref"
                                    or . == "target_ref" or . == "href" or . == "subject"
                                    or . == "summary" or . == "collection"))
                       | length' <<<"$l3_body" 2>/dev/null || echo '?')"
    l4_found="$(jq -r '[paths as $p | select(($p[-1] | type) == "string")
                         | select((getpath($p) | type) != "number") | $p[-1]] | unique
                       | map(select(. == "items" or . == "item" or . == "natural_key"
                                    or . == "natural_key_hash" or . == "source_ref"
                                    or . == "target_ref" or . == "href" or . == "subject"
                                    or . == "summary" or . == "collection"))
                       | join(",")' <<<"$l3_body" 2>/dev/null || echo '?')"
    if [ "$l4_top" = "domains,migration" ] && [ "$l4_named" = "0" ]; then
      echo "and no fourth level: the migration screen carries ${l4_top}, and no item-level field"
    else
      echo "the migration screen's shape: top-level keys='${l4_top}', item-level names=${l4_named} (${l4_found:-none})"
      echo "    Level 3 is the last one on purpose. A screen that lists items is a screen that"
      echo "    shows subject lines, and a fourth level has to introduce a key to hold them."
      fail_at
    fi

    #
    # `$ELIGIBLE` rather than a filter of this block's own: every item query in
    # this script uses the one definition, and `smoke-managed-verdict` refuses
    # any that does not — eligibility open-coded twice is eligibility that
    # drifts. It also happens to be what this needle wants, since it guarantees
    # a real target handle rather than a row that was never copied.
    l4_key="$(q "SELECT natural_key_hash FROM item
                  WHERE tenant_id = '${APPLY_TENANT}' AND mapping_id = '${APPLY_MAPPING}'
                    AND $ELIGIBLE ORDER BY natural_key_hash LIMIT 1" 2>/dev/null || echo '')"
    if [ ${#l4_key} -lt 8 ]; then
      echo "no item was available to prove the metadata boundary with (key='${l4_key}')"
      echo "    Not a pass: the check below would compare against an empty string and match"
      echo "    everything, so it is refused rather than reported."
      fail_at
    else
      case "$l3_body" in
        *"$l4_key"*)
          echo "THE MIGRATION SCREEN NAMED AN ITEM: it carries ${l4_key}"
          fail_at
          ;;
        *)
          echo "and it names none of this organisation's items: the key that identifies one is absent"
          ;;
      esac
    fi

    # ---- THE ONE SCREEN THAT IS NOT ABOUT A CUSTOMER ----
    #
    # Logged EVEN WHEN EMPTY, which is the whole assertion: an operator on a
    # platform that has erased nobody and a non-operator who may see nothing
    # produce the same empty list, and only the row tells them apart.
    ri_before="$(reads_of retained_invoices 'tenant_id IS NULL')"
    ri="$(http GET "$API/api/support/retained-invoices" "$OP_TOKEN")"
    ri_is_list="$(jq -r '.invoices | type' <<<"${ri#* }" 2>/dev/null || echo '?')"
    ri_after="$(reads_of retained_invoices 'tenant_id IS NULL')"
    if [ "${ri%% *}" = "200" ] && [ "$ri_is_list" = "array" ] && delta_ok "$ri_before" "$ri_after"; then
      echo "the invoices an erasure kept: HTTP 200, and the read is logged whether or not there are any"
    else
      echo "retained invoices: HTTP ${ri%% *}, .invoices is a ${ri_is_list}, null-tenant reads ${ri_before} -> ${ri_after}"
      fail_at
    fi

    # ---- AND EVERY TIME IN THOSE FOUR IS AS THE DESCRIPTION SAYS ----
    #
    # The API's description calls each a date-time: `2026-12-24T03:28:00.123Z`.
    # PostgreSQL writes its own form, with a space before the hour, and until
    # 2026-12-24 these answers sent that one on (0143 T2d). They are looked for
    # by what they are and not by a field's name, so a field that joins one of
    # these answers is looked at too. The first three always have a time, when
    # each organisation, account and migration came; the invoices may be none.
    # `next` is left out: a cursor keeps the exact moment it stopped at.
    op_times() { # op_times <answer> -> "<times as described> <times as PostgreSQL writes them>"
      jq -r '[del(.next) | .. | strings] | [map(select(test("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:"))), map(select(test("^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:")))]
             | map(length) | join(" ")' <<<"$1" 2>/dev/null || echo '0 ?'
    }
    op_l1="$(op_times "${l1#* }")"
    op_l2="$(op_times "$l2_body")"
    op_l3="$(op_times "$l3_body")"
    op_ri="$(op_times "${ri#* }")"
    if [[ "$op_l1" =~ ^[1-9][0-9]*\ 0$ ]] && [[ "$op_l2" =~ ^[1-9][0-9]*\ 0$ ]] &&
       [[ "$op_l3" =~ ^[1-9][0-9]*\ 0$ ]] && [[ "$op_ri" =~ ^[0-9]+\ 0$ ]]; then
      echo "and every time in those four answers is as the API's description says"
    else
      echo "times in the operator's answers, as described / as PostgreSQL writes them:"
      echo "    the organisations ${op_l1}, one organisation ${op_l2}, one migration ${op_l3}, the kept invoices ${op_ri}"
      fail_at "a time on an operator's page is not in the form the API's description promises"
    fi

    # ---------- THE DRAIN, AND THE SENTENCE IT PUTS ON A CUSTOMER'S SCREEN ----------
    #
    # A hold stops the sync tick starting new passes while the platform is
    # updated (managed migration 0023). Two halves, and only one of them is
    # visible from an operator's side:
    #
    #   - only an operator may declare one. The route runs on
    #     `authenticateSubject`, which asks for a token and nothing more, so
    #     what refuses a customer is the `WHERE EXISTS (platform_operator …)`
    #     inside the write and the policy behind it. Both are the database's,
    #     and neither can be checked from a unit test against a mock.
    #   - every signed-in customer may READ the open one. That is the whole
    #     point: it is the sentence explaining why their migration stopped,
    #     and a hold nobody can read is a drain that looks like a breakage.
    #
    # Held for three HTTP calls and lifted in the same block. The tick fires
    # once a minute, so the worst this costs is one skipped firing, and every
    # sync this gate cares about is triggered explicitly rather than waited for.
    #
    # A STALE ONE FIRST, for the window where a run died between the two:
    # same backstop as the operator row above, and for the same reason — an
    # open hold outliving a run would stop syncs on a demo stack for ever.
    q "UPDATE platform_pause SET ended_at = now(), ended_by = 'smoke backstop'
        WHERE ended_at IS NULL" >/dev/null 2>&1 || true

    ph="$(http GET "$API/api/platform-pause" "$VERIFY_TOKEN")"
    ph_held="$(jq -r '.held' <<<"${ph#* }" 2>/dev/null || echo '?')"
    if [ "${ph%% *}" = "200" ] && [ "$ph_held" = "false" ]; then
      echo "no hold is open, and a customer is told so as a shape rather than a 404"
    else
      echo "platform hold (customer, before): HTTP ${ph%% *}, .held -> ${ph_held}"
      fail_at
    fi

    # A CUSTOMER CANNOT DECLARE ONE, and is told nothing — 404, because to the
    # database there is nothing there to refuse.
    ph="$(http POST "$API/api/platform-pause" "$VERIFY_TOKEN" '{"message":"mine now"}')"
    ph_open="$(q "SELECT count(*) FROM platform_pause WHERE ended_at IS NULL" 2>/dev/null || echo '?')"
    if [ "${ph%% *}" = "404" ] && [ "$ph_open" = "0" ]; then
      echo "a customer cannot hold the platform: HTTP 404, and no row was written"
    else
      echo "a customer holding the platform: HTTP ${ph%% *}, open holds -> ${ph_open} — THE DRAIN IS ANYBODY'S"
      fail_at
    fi

    ph="$(http POST "$API/api/platform-pause" "$OP_TOKEN" '{"message":"Gate hold, lifted in a moment."}')"
    ph_held="$(jq -r '.held' <<<"${ph#* }" 2>/dev/null || echo '?')"
    if [ "${ph%% *}" = "201" ] && [ "$ph_held" = "true" ]; then
      echo "an operator holds the platform: HTTP 201"
    else
      echo "an operator holding the platform: HTTP ${ph%% *}, .held -> ${ph_held} — ${ph#* }"
      fail_at
    fi

    # AND THE CUSTOMER READS THE OPERATOR'S OWN WORDS. Verbatim: a paraphrase
    # would be a different claim, and the default sentence exists precisely so
    # that this one does not have to be invented.
    ph="$(http GET "$API/api/platform-pause" "$VERIFY_TOKEN")"
    ph_held="$(jq -r '.held' <<<"${ph#* }" 2>/dev/null || echo '?')"
    ph_msg="$(jq -r '.message // ""' <<<"${ph#* }" 2>/dev/null || echo '')"
    if [ "${ph%% *}" = "200" ] && [ "$ph_held" = "true" ] &&
       [ "$ph_msg" = "Gate hold, lifted in a moment." ]; then
      echo "a customer reads the hold and the operator's own sentence"
    else
      echo "platform hold (customer, during): HTTP ${ph%% *}, .held -> ${ph_held}, .message -> ${ph_msg}"
      fail_at
    fi

    ph="$(http DELETE "$API/api/platform-pause" "$OP_TOKEN")"
    ph_after="$(http GET "$API/api/platform-pause" "$VERIFY_TOKEN")"
    ph_held="$(jq -r '.held' <<<"${ph_after#* }" 2>/dev/null || echo '?')"
    ph_kept="$(q "SELECT count(*) FROM platform_pause WHERE ended_by = '${OP_SUBJECT}'" 2>/dev/null || echo '?')"
    if [ "${ph%% *}" = "200" ] && [ "$ph_held" = "false" ] && [ "$ph_kept" = "1" ]; then
      echo "the hold was lifted, and the row that says who and when was kept"
    else
      echo "lifting the hold: HTTP ${ph%% *}, .held after -> ${ph_held}, closed rows by this operator -> ${ph_kept}"
      fail_at
    fi

    # ---------- THE SAME HOLD, ON ONE ORGANISATION ----------
    #
    # An operator holds one organisation while every other goes on (workplan
    # 0143 T2d, managed migration 0075). The tests prove the rule against a
    # database of their own; what only this stack can say is that the deployed
    # roles, views and policies agree with it, for four people at once: the
    # operator who presses, the member who reads it and whose own press is
    # refused, a member who may not press it, and the other organisation, for
    # which nothing changed.
    #
    # The demo's mail organisation, with a sentence, for the length of a few
    # calls, and lifted in the same block. If this run dies in between, the
    # next one lifts it before its first sync.
    OH_SAID='Gate hold on one organisation, lifted in a moment.'
    oh_open() { q "SELECT count(*) FROM organisation_hold WHERE tenant_id = '${VERIFY_TENANT}' AND ended_at IS NULL" 2>/dev/null || echo '?'; }
    oh_audit() { q "SELECT count(*) FROM audit_log WHERE tenant_id = '${VERIFY_TENANT}' AND actor = '${OP_SUBJECT}' AND action = '$1'" 2>/dev/null || echo '?'; }

    # A MEMBER CANNOT PRESS IT, on their own organisation, where a route that
    # fell back to membership would let them. 404, as for an id nobody has.
    oh="$(http POST "$API/api/support/tenants/${VERIFY_TENANT}/hold" "$VERIFY_TOKEN" '{"message":"mine now"}')"
    oh_n="$(oh_open)"
    if [ "${oh%% *}" = "404" ] && [ "$oh_n" = "0" ]; then
      echo "an owner cannot hold their own organisation: HTTP 404, and no row was written"
    else
      echo "an owner holding their own organisation: HTTP ${oh%% *}, open holds on it -> ${oh_n} — THE OPERATOR'S BUTTON IS ANYBODY'S"
      fail_at
    fi

    oh="$(http POST "$API/api/support/tenants/${VERIFY_TENANT}/hold" "$OP_TOKEN" "$(jq -nc --arg m "$OH_SAID" '{message:$m}')")"
    oh_held="$(jq -r '.held' <<<"${oh#* }" 2>/dev/null || echo '?')"
    if [ "${oh%% *}" = "201" ] && [ "$oh_held" = "true" ]; then
      echo "an operator holds one organisation: HTTP 201"
    else
      echo "an operator holding one organisation: HTTP ${oh%% *}, .held -> ${oh_held} — ${oh#* }"
      fail_at
    fi

    # ITS MEMBER READS THE OPERATOR'S OWN WORDS, AND THE OTHER ORGANISATION'S
    # READS NO HOLD. The second half is what makes it one organisation's.
    oh="$(http GET "$API/api/tenants/${VERIFY_TENANT}/hold" "$VERIFY_TOKEN")"
    oh_held="$(jq -r '.held' <<<"${oh#* }" 2>/dev/null || echo '?')"
    oh_msg="$(jq -r '.message // ""' <<<"${oh#* }" 2>/dev/null || echo '')"
    # Since when, in the form the API's description promises: they read a date.
    oh_since="$(jq -r '.since // ""' <<<"${oh#* }" 2>/dev/null || echo '')"
    oh_other="$(http GET "$API/api/tenants/${APPLY_TENANT}/hold" "$APPLY_TOKEN")"
    oh_other_held="$(jq -r '.held' <<<"${oh_other#* }" 2>/dev/null || echo '?')"
    if [ "${oh%% *}" = "200" ] && [ "$oh_held" = "true" ] && [ "$oh_msg" = "$OH_SAID" ] &&
       [[ "$oh_since" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}: ]] &&
       [ "${oh_other%% *}" = "200" ] && [ "$oh_other_held" = "false" ]; then
      echo "its member reads the hold and the operator's own sentence, and the other organisation is not held"
    else
      echo "the hold on one organisation: its member got HTTP ${oh%% *}, .held -> ${oh_held}, .message -> ${oh_msg}, .since -> ${oh_since};"
      echo "                              the other's got HTTP ${oh_other%% *}, .held -> ${oh_other_held}"
      fail_at
    fi

    # AND THEIR OWN *Sync now* IS REFUSED WITH IT, by the one function every
    # start goes through. The control is this run's own first sync, which this
    # same person pressed on this same migration and which was taken.
    oh="$(http POST "$API/api/migrations/${VERIFY_MAPPING}/sync" "$VERIFY_TOKEN" '{"type":"delta"}')"
    oh_code="$(jq -r '.error // ""' <<<"${oh#* }" 2>/dev/null || echo '?')"
    oh_msg="$(jq -r '.message // ""' <<<"${oh#* }" 2>/dev/null || echo '')"
    if [ "${oh%% *}" = "409" ] && [ "$oh_code" = "organisation_held" ] && [ "$oh_msg" = "$OH_SAID" ]; then
      echo "Sync now in the held organisation: HTTP 409 organisation_held, with that sentence, and nothing was queued"
    else
      echo "Sync now in the held organisation: HTTP ${oh%% *}, .error -> ${oh_code}, .message -> ${oh_msg}"
      fail_at
    fi

    # LIFTED, KEPT AND RECORDED. The row says who and when, and the
    # organisation's own audit log has both presses.
    oh="$(http DELETE "$API/api/support/tenants/${VERIFY_TENANT}/hold" "$OP_TOKEN")"
    oh_after="$(http GET "$API/api/tenants/${VERIFY_TENANT}/hold" "$VERIFY_TOKEN")"
    oh_held="$(jq -r '.held' <<<"${oh_after#* }" 2>/dev/null || echo '?')"
    oh_kept="$(q "SELECT count(*) FROM organisation_hold WHERE tenant_id = '${VERIFY_TENANT}' AND started_by = '${OP_SUBJECT}' AND ended_by = '${OP_SUBJECT}'" 2>/dev/null || echo '?')"
    oh_a1="$(oh_audit tenant.held)"
    oh_a2="$(oh_audit tenant.hold_lifted)"
    if [ "${oh%% *}" = "200" ] && [ "$oh_held" = "false" ] && [ "$oh_kept" = "1" ] && [ "$oh_a1" = "1" ] && [ "$oh_a2" = "1" ]; then
      echo "the organisation's hold was lifted, its row was kept, and its audit log has both presses"
    else
      echo "lifting the organisation's hold: HTTP ${oh%% *}, .held after -> ${oh_held}, closed rows by this operator -> ${oh_kept},"
      echo "                                 audit rows: tenant.held ${oh_a1}, tenant.hold_lifted ${oh_a2}"
      fail_at
    fi

    q "DELETE FROM platform_operator WHERE user_id = '${OP_SUBJECT}'" >/dev/null
    left="$(q "SELECT count(*) FROM platform_operator WHERE user_id = '${OP_SUBJECT}'" 2>/dev/null || echo '?')"
    if [ "$left" = "0" ]; then
      echo "the gate's operator was taken back: 0 rows left"
    else
      echo "the gate's operator was NOT taken back (count=${left}) — a standing reader of every tenant"
      fail_at
    fi

    # ---------- AND WHEN THE APPOINTMENT ENDS, SO DOES THE SESSION ----------
    #
    # The row above has just been deleted. The TOKEN has not: it is the same
    # unexpired JWT that read every organisation on this stack a few seconds
    # ago, and nothing about it changed.
    #
    # That is the whole question. Being an operator is a row in a table, not a
    # claim in a token — a deliberate choice (0093 T6), and the reason for it is
    # exactly this moment: an appointment can be ended, and the person who ended
    # it needs that to be true NOW, not when a token expires an hour later or a
    # cache happens to turn over. Anything that read the flag once and kept it —
    # a memoised `isPlatformOperator`, a per-connection GUC set at sign-in, a
    # view materialised anywhere — would serve every customer's metadata to
    # somebody whose access was revoked, and would do it silently.
    #
    # Only a real stack can answer this. A unit test with a fresh fixture per
    # case cannot even ask it: there is no "before" for the caching to survive.
    if [ "$left" = "0" ]; then
      rv_reads_before="$(q "SELECT count(*) FROM support_read WHERE operator_user_id = '${OP_SUBJECT}'" 2>/dev/null || echo '?')"

      # THE CONTROL, and it has to come first. Four refusals in a row prove
      # nothing if the token simply stopped working — an expired or rejected
      # bearer produces the same shape of silence. `/api/me` answers 200 for
      # anybody signed in, so a 200 here says the session is alive, and
      # `operator=false` on the same reply says the ONE thing that changed is
      # the thing that was deleted.
      rv_me="$(http GET "$API/api/me" "$OP_TOKEN")"
      rv_flag="$(jq -r '.operator // false' <<<"${rv_me#* }" 2>/dev/null || echo '?')"
      if [ "${rv_me%% *}" = "200" ] && [ "$rv_flag" = "false" ]; then
        echo "the session outlives the appointment, and knows it: HTTP 200, operator=false"
      else
        echo "after the take-back /api/me answered HTTP ${rv_me%% *}, operator=${rv_flag} (expected 200/false)"
        echo "    A token that stopped working would make every refusal below meaningless, and a"
        echo "    flag still reading true is the cached-permission defect this block is here for."
        fail_at
      fi

      rv_list="$(http GET "$API/api/support/tenants" "$OP_TOKEN")"
      rv_seen="$(jq -r '.tenants | length' <<<"${rv_list#* }" 2>/dev/null || echo '?')"
      rv_one="$(http GET "$API/api/support/tenants/${APPLY_TENANT}" "$OP_TOKEN")"
      rv_queue="$(http GET "$API/api/access-requests" "$OP_TOKEN")"
      rv_q_seen="$(jq -r '.requests | length' <<<"${rv_queue#* }" 2>/dev/null || echo '?')"
      rv_reads_after="$(q "SELECT count(*) FROM support_read WHERE operator_user_id = '${OP_SUBJECT}'" 2>/dev/null || echo '??')"

      # The SAME organisation the three-levels block read with this token, and
      # the same 404 a stranger gets: invisible and absent are one answer here.
      if [ "$rv_seen" = "0" ] && [ "${rv_one%% *}" = "404" ] && [ "$rv_q_seen" = "0" ] &&
         [ "$rv_reads_after" = "$rv_reads_before" ]; then
        echo "and it can no longer read anything: organisations 0, that organisation 404, queue 0, nothing logged"
      else
        echo "after the take-back: organisations=${rv_seen}, that organisation HTTP ${rv_one%% *},"
        echo "                    queue=${rv_q_seen}, support_read ${rv_reads_before} -> ${rv_reads_after}"
        echo "    Each of these answered for this exact token minutes ago. Revocation that waits"
        echo "    for a token to expire is not revocation, and a row written now would record a"
        echo "    read by somebody who is no longer an operator."
        fail_at
      fi
    else
      echo "the appointment was not taken back, so what a revoked session can still do was not asked"
      fail_at
    fi
  fi
fi

# ---------- balance ----------
#
# WHY THIS EXISTS. This gate runs nightly against a LONG-LIVED stack, and every
# green run used to leave more behind than it found: `--fresh` seeds six DAV
# resources into the demo SOURCE, a real sync copies them into the demo TARGET,
# and nothing ever took either set away. Six objects a night, in the two accounts
# this same script measures — a measurement changing the thing it measures, and
# the same shape as run #20's fixture exhaustion running the other way.
#
# So the run takes back what it added, and it does so in the only unit that stays
# truthful: source object, target copy and ledger row TOGETHER. Removing the
# ledger row alone would destroy the record of objects that still exist.
# Removing the objects alone would leave the ledger describing things that are
# gone — and `pick_disposable` would hand a later run an item whose target
# vanished, which is a failure with no visible cause.
#
# ONE ROW SURVIVES ON PURPOSE. The tombstone the apply half wrote says a natural
# key was erased and `classifyKnownItem` must never re-create it (ADR-0024, hard
# rule 2). Deleting it to make a number come out at zero would be exactly the
# trade this script exists to refuse. So: net zero MINUS one tombstone per run,
# and the counts below say which is which rather than asserting a round number.
# ---------- the Nextcloud door, asked on the real thing (2026-09-07) ----------
#
# WHY THIS EXISTS. The `nextcloud` target kind shipped asking for a host, a
# port, and a DAV base URL labelled optional — and the optional one is the only
# field that can ever be right, because a Nextcloud serves DAV from behind
# `/remote.php/dav` rather than from the root of the site. The owner found it
# by trying to add one ("why do i have a host and a dav base url?").
#
# The fix inverted the door AND LOOSENED A SCHEMA: `targetConfig.host` and
# `.port` left the zod object, and the demand for them moved into the
# superRefine where the target type is visible. Every assertion that it did not
# loosen too far lived in unit tests. A unit test cannot tell you that the real
# API, talking to a real Nextcloud, accepts the shape the door now asks for —
# and that is precisely the pair that disagreed.
#
# Four questions, in the order somebody meets them:
#
#   1. The shape the door asks for REACHES the server. A base URL, an account,
#      a password, no host — through the product's own target probe.
#   2. The shape it no longer asks for is REFUSED BY NAME, and the refusal
#      names the URL rather than the two fields the door stopped showing.
#   3. A MAPPING onto that target is accepted with no host and no port. This is
#      the loosened schema, on the real route.
#   4. A mapping with NO address at all is refused, and the sentence says what
#      a base URL looks like.
#
# NET ZERO, like everything else here. (1), (2) and (4) store nothing at all —
# a probe, and two refusals. (3) must create to prove anything, so it deletes
# what it created and says whether that worked.
#
# The URL is the one the API and the tasks use, by the demo's compose name,
# not `$NC`, the address this script reaches the demo at from the host. The rule
# for a host a tenant gives us (workplan 0136 T1) refuses that address, which is
# loopback or a mesh address inside the refused ranges. It admits `nextcloud`
# because this stack's OWNPACE_REACHABLE_HOSTS lists it (T2; the bring-up's
# demo phase writes it), and Nextcloud trusts the name, which is on
# NEXTCLOUD_TRUSTED_DOMAINS' default. Host-side calls keep `$NC`.
note "the Nextcloud door"
nc_dav_url="http://nextcloud/remote.php/dav"

# 1. THE SHAPE THE DOOR ASKS FOR, through the product's own probe — the same
#    one Test presses. `test-connection` stores nothing, so this asks whether
#    a URL-only Nextcloud target is REACHABLE without leaving a row behind.
r="$(http POST "$API/api/migrations/test-connection" "$TOK_R" \
  "$(jq -nc --arg u "$nc_dav_url" --arg n "$TARGET_DAV_USER" --arg p "$TARGET_DAV_PASSWORD" \
    '{side:"target", targetType:"nextcloud",
      targetConfig:{url:$u, username:$n, password:$p}}')")"
code="${r%% *}"; body="${r#* }"
if [ "$code" = "200" ] && [ "$(jq -r '.ok // false' <<<"$body")" = "true" ]; then
  echo "nextcloud target by base URL alone: reached the real server, no host or port asked for"
else
  echo "nextcloud target by base URL: HTTP $code — ${body:0:250} (expected 200 and ok:true)"
  fail_at
fi

# 2. AND THE SHAPE IT NO LONGER ASKS FOR. A host and a port are what the door
#    used to demand; the descriptor now demands the URL, and `configShapeFor`
#    follows the descriptor. The refusal must name `url` — and must NOT name
#    the two fields this door stopped showing, or it sends somebody looking
#    for boxes that are not there.
r="$(http POST "$API/api/connections" "$TOK_R" \
  "$(jq -nc --arg n "$TARGET_DAV_USER" --arg p "$TARGET_DAV_PASSWORD" \
    '{role:"target", type:"nextcloud", displayName:"gate: nextcloud without its URL",
      values:{host:"nextcloud.example.invalid", port:"443", username:$n, password:$p}}')")"
code="${r%% *}"; body="${r#* }"
nc_missing="$(jq -rc '.fields // empty' <<<"$body")"
if [ "$code" = "400" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "missing_fields" ] \
  && [ "$nc_missing" = '["url"]' ]; then
  echo "nextcloud without its URL: HTTP 400 missing_fields ['url'], and nothing about a host"
else
  echo "nextcloud without its URL: HTTP $code, fields ${nc_missing:-<none>} — ${body:0:250} (expected 400 missing_fields [\"url\"])"
  fail_at
fi

# 3. THE LOOSENED SCHEMA, ON THE REAL ROUTE. `targetConfig` demanded a host and
#    a port for every target there was, so this exact body — the one the wizard
#    now builds for a Nextcloud — was refused for a field nobody had been asked
#    for. The source side is a sentinel Dropbox credential: nothing here
#    follows it to Dropbox, because a create does not probe.
nc_mapping_body="$(jq -nc --arg u "$nc_dav_url" --arg n "$TARGET_DAV_USER" --arg p "$TARGET_DAV_PASSWORD" \
  '{name:"gate: nextcloud target", sourceType:"dropbox",
    sourceConfig:{username:"gate@example.invalid", clientId:"gate-app-key",
                  clientSecret:"gate-app-secret", refreshToken:"gate-refresh-token"},
    targetType:"nextcloud", targetConfig:{url:$u, username:$n, password:$p},
    syncConfig:{domains:["file"]}}')"
r="$(http POST "$API/api/migrations" "$TOK_R" "$nc_mapping_body")"
code="${r%% *}"; body="${r#* }"
nc_mapping_id="$(jq -r '.id // empty' <<<"$body")"
nc_mapping_status="$(jq -r '.status // empty' <<<"$body")"
# The status is asserted rather than assumed, because it is what makes CREATING
# something here safe: a paused mapping is a draft, and no tick will pick these
# sentinel Dropbox credentials up and try to sign in with them.
if [ "$code" = "201" ] && [ -n "$nc_mapping_id" ] && [ "$nc_mapping_status" = "paused" ]; then
  echo "nextcloud mapping with no host and no port: created and paused, which the old schema refused"
else
  echo "nextcloud mapping with a URL: HTTP $code, status '${nc_mapping_status:-<none>}' — ${body:0:300} (expected 201, paused, with an id)"
  fail_at
fi

# ...AND VERIFIED FIRST, which is what makes the delete below mean anything.
#
# THE GAP THIS CLOSES (found 2026-09-08, after migration 0042 shipped). This
# gate has always deleted a mapping here, and it always passed — because the
# mapping it deletes is the paused draft created six lines up, which has never
# done anything. Every foreign key to `mailbox_mapping` is satisfied vacuously
# by a mapping with no history, so the delete proves nothing about the ones
# that are not.
#
# Meanwhile 0042's own header says what the customer saw: "a migration that has
# ever been VERIFIED could not be deleted at all" — HTTP 500, with no way past
# it from the screen, for five weeks. This gate ran nightly throughout and
# could not have noticed, because it verifies the DEMO mapping and deletes a
# different one. The two halves never met.
#
# So: one verification run against this sentinel mapping, then the same delete.
# The scan itself is expected to get nowhere (the source credentials are
# sentinel strings that are never followed to Dropbox) and that is fine — the
# row is the point, not the result. `verify/start` inserts it before it
# attempts anything, and the FK does not care how the run ended.
r="$(http POST "$API/api/migrations/${nc_mapping_id}/verify/start" "$TOK_R")"
nc_verify_code="${r%% *}"
# Asserted from the DATABASE, not from the response code, and that is
# deliberate: what the delete below needs is a ROW, and a 202 that wrote none
# would leave this gate passing for the old reason again.
nc_verify_rows="$(q "SELECT count(*) FROM verification_run WHERE mapping_id = '${nc_mapping_id}'")"
if [ "${nc_verify_rows:-0}" -ge 1 ]; then
  echo "nextcloud mapping verified once (HTTP $nc_verify_code): it now has the dependant row that used to make Delete answer 500"
else
  echo "no verification_run row for the nextcloud mapping (HTTP $nc_verify_code) — the delete below would prove nothing"
  fail_at
fi

# ...AND TAKEN BACK, all three rows of it. `DELETE /api/migrations/:id` removes
# the mapping row and nothing else, but a create makes a source connection and a
# target connection beside it, named after the mapping. Leaving those would add
# two rows a night to the very table this gate measures — the net-zero rule the
# take-back section above exists for. The mailboxes under them go with the
# connections (`mailbox.connection_id` cascades), so these three deletes are the
# whole footprint.
if [ -n "$nc_mapping_id" ]; then
  r="$(http DELETE "$API/api/migrations/${nc_mapping_id}" "$TOK_R")"
  nc_left="${r%% *}"
  case "$nc_left" in 200|204) nc_left=0 ;; *) nc_left=1 ;; esac
  for nc_side in source target; do
    nc_conn_id="$(q "SELECT id FROM connection WHERE display_name = 'gate: nextcloud target (${nc_side})' LIMIT 1")"
    [ -z "$nc_conn_id" ] && continue
    r="$(http DELETE "$API/api/connections/${nc_conn_id}" "$TOK_R")"
    case "${r%% *}" in 200|204) ;; *) nc_left=$((nc_left + 1)) ;; esac
  done
  # The dependant went with it (migration 0042 made both of these cascade). A
  # verification run of a mapping that no longer exists is unreachable rather
  # than preserved: every read of that table is keyed by `mapping_id`.
  nc_verify_left="$(q "SELECT count(*) FROM verification_run WHERE mapping_id = '${nc_mapping_id}'")"
  if [ "${nc_verify_left:-0}" != "0" ]; then
    echo "the verification run outlived its mapping (${nc_verify_left} row(s)) — nothing can reach it now"
    fail_at
  fi
  if [ "$nc_left" = "0" ]; then
    echo "and taken back: a VERIFIED mapping, both of its connections, and the verification run with it"
  else
    echo "the gate's nextcloud rows did not all delete ($nc_left left) — they will accumulate"
    fail_at
  fi
fi

# 4. AND WITH NO ADDRESS AT ALL. The refusal has to say what a base URL looks
#    like, because "targetConfig.url is missing" to somebody who has only ever
#    typed a host is not an instruction. It must not ask for a host either.
r="$(http POST "$API/api/migrations" "$TOK_R" \
  "$(jq -nc --arg n "$TARGET_DAV_USER" --arg p "$TARGET_DAV_PASSWORD" \
    '{name:"gate: nextcloud with no address", sourceType:"dropbox",
      sourceConfig:{username:"gate@example.invalid", clientId:"gate-app-key",
                    clientSecret:"gate-app-secret", refreshToken:"gate-refresh-token"},
      targetType:"nextcloud", targetConfig:{username:$n, password:$p},
      syncConfig:{domains:["file"]}}')")"
code="${r%% *}"; body="${r#* }"
# The FIELDS it complains about, not just the sentence: asserting "no host is
# mentioned" against a body whose paths are JSON arrays would pass whatever the
# schema did, which is a check that cannot fail and therefore is not one.
nc_paths="$(jq -rc '[.details[]?.path | join(".")] | unique' <<<"$body" 2>/dev/null || echo '[]')"
if [ "$code" = "400" ] && grep -q '/remote.php/dav' <<<"$body" \
  && [ "$nc_paths" = '["targetConfig.url"]' ]; then
  echo "nextcloud mapping with no address: refused on the URL alone, and the sentence shows one"
else
  echo "nextcloud mapping with no address: HTTP $code, fields ${nc_paths} — ${body:0:300} (expected 400, only targetConfig.url, naming /remote.php/dav)"
  fail_at
fi

# ---------- the mail nobody should get (0103 T2 / ADR-0043) ----------
#
# Fresh event 1 carried an ORGANIZER and an ATTENDEE, tag-addressed, and the
# demo target's SMTP points at the catcher — so the fan-out path is ARMED and
# silence is falsifiable, not true by inability. Two assertions here, one
# after the take-back further down:
#
#   1. THE BYTES. The copy on the target carries SCHEDULE-AGENT=CLIENT on both
#      properties: the writer's neutralising observed on a real server's copy
#      of a real synced event, not on a unit fake.
#   2. THE SILENCE. Nothing addressed to the canary reached the catcher during
#      seed or sync. (And nothing after removal — the CANCEL side — checked
#      after balance below.)
#
# WHAT THIS DOES AND DOES NOT PROVE. Two events carry the canary attendee.
# Event 1's organiser is a third party, as most of a migrated mailbox's
# meetings are, and no server schedules for those, so its silence alone held
# whether or not the writer neutralised. Event 3's organiser is the target
# account's own address (0141 T9 (b), the organiser canary): there the
# target's server IS the organiser's, so without SCHEDULE-AGENT=CLIENT it
# would invite the attendee on the sync's PUT, and the catcher would hear it.
# The take-back is another matter: its DELETE carries Schedule-Reply: F, and
# that header alone keeps Nextcloud from sending a CANCEL (Sabre's
# beforeUnbind returns before it builds one; 0103 T5), so the catcher's
# silence after it proves the header, not the copy's neutralising. Event 3
# re-proves the PUT half only. The bytes are read for both, and for event
# 3 the server is also asked whether the copy's organiser is an address it
# matches, or its silence is by inability. It is the demo Nextcloud, ours,
# armed; a target we do not run is 0141 T7's and T9 (a)'s sitting. And on a
# run where prepare seeded nothing there is no canary, so the checks say so
# and stand down — the writer-side rules in CI cover every run regardless.
# MEASURED, NOT TRUSTED (0103 T3). One OPTIONS request asks the target
# whether it runs RFC 6638 auto-scheduling at all — the compliance class is
# required to be advertised in the DAV header. No object written, no mail
# risked, nothing but the API: the same question the product can ask any
# customer target. "unknown" is reported as unmeasured, never as safe.
sched_dav_header="$(curl -fsS -o /dev/null -D - -X OPTIONS \
  -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" \
  "${NC}/remote.php/dav/calendars/${TARGET_DAV_USER}/personal/" 2>/dev/null \
  | tr -d '\r' | grep -i '^dav:' || true)"
if [ -z "$sched_dav_header" ]; then
  echo "target scheduling: UNKNOWN — OPTIONS answered no DAV header (unmeasured, not safe)"
elif grep -qiE '(^|[,\ ])calendar-auto-schedule([,\ ]|$)' <<<"$sched_dav_header"; then
  echo "target scheduling: auto-schedule ADVERTISED — the neutralising below is load-bearing here"
else
  echo "target scheduling: not advertised — RFC 6638 fan-out cannot happen on this target"
fi

if [ -n "$BALANCE_TAG" ]; then
  note "the mail nobody should get"

  # THE PIPE, PROVED FIRST (0104 T2 first stage; the owner's question,
  # 2026-08-26: "was Nextcloud at all able to mail?"). Until this control, no
  # run had ever shown a mail LEAVING the target and ARRIVING at the catcher —
  # so every silence assertion below was one SMTP typo away from
  # silence-by-inability, the exact disease 0103 exists to end, one layer
  # deeper. The control: the target account writes its own tag-named file and
  # shares it BY MAIL — the same OCS channel a cutover-moment announcement
  # will ride (0104 T0) — and that mail must actually arrive. Tag-addressed
  # both ways, cleaned up after, independent of what the sync copied or the
  # apply half consumed.
  mailproof_file="openmig-mailproof-${BALANCE_TAG}.txt"
  mailproof_addr="openmig-mailproof-${BALANCE_TAG}@example.invalid"
  put_code="$(curl -sS -o /dev/null -w '%{http_code}' -X PUT \
    -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" \
    --data-binary "the mail-pipe proof for tag ${BALANCE_TAG}" \
    "${NC}/remote.php/dav/files/${TARGET_DAV_USER}/${mailproof_file}")"
  share_id=""
  share_code="(not attempted)"
  if [ "$put_code" = "201" ] || [ "$put_code" = "204" ]; then
    share_out="$(curl -sS -X POST -H 'OCS-APIRequest: true' -H 'Accept: application/json' \
      -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" \
      --data-urlencode "path=/${mailproof_file}" \
      --data-urlencode "shareType=4" \
      --data-urlencode "shareWith=${mailproof_addr}" \
      -w $'\n%{http_code}' \
      "${NC}/ocs/v2.php/apps/files_sharing/api/v1/shares")"
    share_code="${share_out##*$'\n'}"
    share_id="$(jq -r '.ocs.data.id // empty' <<<"${share_out%$'\n'*}" 2>/dev/null || true)"
  fi
  if [ -z "$share_id" ]; then
    echo "the mail-pipe control could not create its share (file PUT ${put_code}, OCS ${share_code})"
    echo "— sharebymail off, or OCS refused. Remedy: occ app:enable sharebymail. Until a"
    echo "mail can LEAVE the target, the silence assertions below are unfalsifiable."
    fail_at
  else
    pipe_mail=0
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      pipe_mail="$(curl -fsS --get "${MAILPIT}/api/v1/search" \
        --data-urlencode "query=${mailproof_addr}" | jq -r '.messages_count // 0')"
      [ "${pipe_mail:-0}" -ge 1 ] && break
      sleep 3
    done
    if [ "${pipe_mail:-0}" -ge 1 ]; then
      echo "the pipe is live: the target's own mailer delivered a share mail to the catcher"
    else
      echo "Nextcloud accepted the share (id ${share_id}) but its mail NEVER reached the"
      echo "catcher — the SMTP pipe is broken (SMTP_* env, or mailpit unreachable from the"
      echo "target), and every silence below would be silence-by-inability. Fix the pipe,"
      echo "then trust the quiet."
      fail_at
    fi
    share_del="$(curl -sS -o /dev/null -w '%{http_code}' -X DELETE -H 'OCS-APIRequest: true' \
      -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" \
      "${NC}/ocs/v2.php/apps/files_sharing/api/v1/shares/${share_id}")"
    case "$share_del" in 200|404) ;; *) echo "mailproof share ${share_id} not cleaned up (HTTP ${share_del})"; fail_at ;; esac
  fi
  file_del="$(curl -sS -o /dev/null -w '%{http_code}' -X DELETE \
    -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" \
    "${NC}/remote.php/dav/files/${TARGET_DAV_USER}/${mailproof_file}")"
  case "$file_del" in 204|200|404) ;; *) echo "mailproof file not cleaned up (HTTP ${file_del})"; fail_at ;; esac

  sched_href="remote.php/dav/calendars/${TARGET_DAV_USER}/personal/openmig-demo-event-${BALANCE_TAG}-1.ics"
  # Through the PUBLISHED port, as any real DAV client would — the product
  # itself only ever has the API, and the gate should walk through the same
  # door (owner's point, 2026-08-25). nc_port read above, from .env.
  sched_copy="$(curl -fsS -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" \
    "${NC}/${sched_href}" 2>/dev/null || true)"
  if [ -z "$sched_copy" ]; then
    echo "could not read the canary copy at ${sched_href} — the byte half of this"
    echo "gate is unproven. Either the sync never copied it, or the writer re-homed"
    echo "the collection; the apply half cannot have consumed it (pick_disposable"
    echo "excludes the canary — the E2E #88 lesson)."
    fail_at
  else
    if grep -q "SCHEDULE-AGENT=CLIENT" <<<"$sched_copy" \
       && grep -q "openmig-attendee-${BALANCE_TAG}@example.invalid" <<<"$sched_copy"; then
      echo "target copy carries SCHEDULE-AGENT=CLIENT and the attendee — the writer neutralised on real bytes"
    else
      echo "the canary copy on the target is MISSING the neutralising or the attendee:"
      grep -E "ATTENDEE|ORGANIZER" <<<"$sched_copy" | awk 'NR<=4 {print "    " $0}'
      echo "  every ATTENDEE and ORGANIZER the writer PUTs must carry SCHEDULE-AGENT=CLIENT"
      echo "  (0103 T1, ADR-0043) — an RFC 6638 target without it MAILS these people."
      fail_at
    fi
  fi

  # THE ORGANISER CANARY'S COPY (0141 T9 (b)). Read like event 1's and held to
  # more: the organiser line must carry SCHEDULE-AGENT=CLIENT as well as every
  # attendee line, and the organiser must be an address the target's server
  # matches for this account. That is asked of the server now, in the property
  # Sabre's scheduling reads (calendar-user-address-set): the seeder checked it
  # before it wrote, and a copy whose organiser the account no longer matches
  # would make the silence below one by inability, so it reads as unproven.
  # Unfolded first (RFC 5545 §3.1): a server may fold a long line anywhere,
  # the address included.
  own_href="remote.php/dav/calendars/${TARGET_DAV_USER}/personal/openmig-demo-event-${BALANCE_TAG}-3.ics"
  own_copy="$(curl -fsS -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" \
    "${NC}/${own_href}" 2>/dev/null || true)"
  own_copy="$(tr -d '\r' <<<"$own_copy" \
    | awk 'NR > 1 && /^[ \t]/ { line = line substr($0, 2); next } NR > 1 { print line } { line = $0 } END { if (NR) print line }')"
  if [ -z "$own_copy" ]; then
    echo "could not read the organiser canary's copy at ${own_href}. Either prepare"
    echo "seeded no event 3 (its [seed-dav] lines above say why), or the sync never"
    echo "copied it; the apply half cannot have consumed it (CANARY_RE spares it)."
    fail_at "the organiser canary's copy is not on the target, so its silence is unproven (0141 T9 (b))"
  else
    own_org="$(grep -i '^ORGANIZER[;:]' <<<"$own_copy" || true)"
    own_att="$(grep -i '^ATTENDEE[;:]' <<<"$own_copy" || true)"
    own_addr="$(sed -n 's/^.*[Mm][Aa][Ii][Ll][Tt][Oo]://p' <<<"$own_org" | tr '[:upper:]' '[:lower:]')"
    if [ -z "$own_org" ] || [ -z "$own_att" ] \
       || grep -qv 'SCHEDULE-AGENT=CLIENT' <<<"${own_org}"$'\n'"${own_att}" \
       || ! grep -qF "openmig-attendee-${BALANCE_TAG}@example.invalid" <<<"$own_att"; then
      echo "the organiser canary's copy on the target is MISSING its organiser, the attendee,"
      echo "or the neutralising on one of them:"
      grep -iE '^(ATTENDEE|ORGANIZER)[;:]' <<<"$own_copy" | awk 'NR<=4 {print "    " $0}'
      echo "  Here the target account IS the organiser, so a line without SCHEDULE-AGENT=CLIENT"
      echo "  is one its own server mails from (0103 T1, ADR-0043)."
      fail_at "the organiser canary's copy is not neutralised (0141 T9 (b))"
    elif ! own_set_body="$(curl -fsS -X PROPFIND -H 'Depth: 0' \
        -H 'Content-Type: application/xml; charset=utf-8' \
        -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" \
        --data-binary '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-user-address-set/></d:prop></d:propfind>' \
        "${NC}/remote.php/dav/principals/users/${TARGET_DAV_USER}/")"; then
      echo "could not read ${TARGET_DAV_USER}'s calendar-user-address-set, so whether the"
      echo "server matches the organiser canary's organiser is unknown (unmeasured, not safe)."
      fail_at "the target's own addresses could not be read (0141 T9 (b))"
    else
      own_set="$(grep -o 'mailto:[^<"]*' <<<"$own_set_body" | sed 's/^mailto://' | tr '[:upper:]' '[:lower:]' || true)"
      if [ -n "$own_addr" ] && grep -qxF "$own_addr" <<<"$own_set"; then
        echo "the organiser canary's copy is organised by ${own_addr}, ${TARGET_DAV_USER}'s own"
        echo "  address as its server matches it, and carries SCHEDULE-AGENT=CLIENT on its organiser"
        echo "  and attendee: the case a server schedules for, neutralised on real bytes"
      else
        echo "the organiser canary's organiser (${own_addr:-none}) is not an address the target's"
        echo "server matches for ${TARGET_DAV_USER} (${own_set//$'\n'/, }). The server then"
        echo "schedules nothing for it, and its silence below is by inability. The demo bring-up"
        echo "gives the account its address (setup-managed-demo.sh)."
        fail_at "the organiser canary's organiser is not the target's own address (0141 T9 (b))"
      fi
    fi
  fi
  sched_mail="$(curl -fsS --get "${MAILPIT}/api/v1/search" \
    --data-urlencode "query=openmig-attendee-${BALANCE_TAG}" | jq -r '.messages_count // 0')"
  if [ "${sched_mail:-0}" -gt 0 ]; then
    echo "THE MIGRATION SENT MAIL: ${sched_mail} message(s) mention the canary attendee."
    echo "  Importing a calendar must never invite its attendees (ADR-0043)."
    fail_at
  else
    echo "nothing addressed to the canary reached the catcher during seed or sync,"
    echo "  for the third party's meeting (event 1) or the target's own (event 3)"
    if [ -n "${ADDR_OWN:-}" ]; then
      echo "  or the address canary (event 4), changed to ${ADDR_OWN} and converged back (0168 T8)"
    fi
  fi

  # ---------- the moment, pressed (0104 T2, final stage) ----------
  # The gate now presses the REAL thing: the rescan discovers the source
  # share the seed created, one press applies every open clean row through
  # the target's own share API, and the target's mail — the announcement —
  # must arrive carrying the note only the press writes. The seed's own
  # share-by-mail sent one mail at seed time (the seed's act, tag-addressed,
  # caught like everything else); the press's mail is told apart by that
  # note. The mapping is put into 'done' for exactly the press and restored
  # straight after — the same fabricate-and-retract shape the apply half
  # uses — because a share applied before cutover is the wrong announcement
  # from the right channel, and the gate must not normalise it. The applied
  # share_grant row STAYS in the ledger, one per run, deliberately: it is
  # the record of a mail that really went to a real address.
  #
  # A REFUSED PRESS IS PRINTED WHOLE, one line per row (E2E (managed) #277,
  # 2026-10-25). Each reason ends with the target's status and a Reference,
  # and the status is what says why. The first six lines of the JSON stopped
  # short of it, so a 429 read like any other refusal. With nothing refused it
  # prints the press's own sentence (`message`, workplan 0182 T3) or the count,
  # never the body: an applied row carries the source's share verbatim, token
  # and address included, and this log is public.
  # A press now stops at the target's 429 and lists the rows from there in
  # `waitingForLimit`, apart from the refused, with one sentence in `limit`
  # (workplan 0104, Status of 2026-10-25); those are printed after the refused.
  refused_rows() { # refused_rows <press body> — one line per refused row, else its reason
    [ -n "$1" ] || { echo "    (the press answered with no body)"; return; }
    jq -r 'if (.refused | type) == "array" and (.refused | length) > 0
      then .refused[] | "    \(.on)  \(.code)  \(.reason)"
      else "    \(.message // .error // "no row refused, \(.applied | length) applied")" end' <<<"$1" 2>/dev/null \
      || printf '    %s\n' "${1:0:300}"
    jq -r 'select((.waitingForLimit | type) == "array" and (.waitingForLimit | length) > 0)
      | "    \(.waitingForLimit | length) row(s) not tried, waiting for the limit on new shares:",
        (.waitingForLimit[] | "    \(.on)  waiting"),
        "    \(.limit.reason // "(the press named no limit)")"' <<<"$1" 2>/dev/null || :
    if grep -q 'status 429' <<<"$1"; then
      echo "  A reason says 429: Nextcloud lets one account create 20 new shares in 10 minutes,"
      echo "  failed attempts included, and another run's press inside that window spends the same 20."
    fi
  }
  # WHAT WAS THERE WHEN THE FOLDER PRESS FELL SHORT (E2E (managed) run
  # 44731893238, attempt 1, 2026-11-20 12:00-12:07 UTC). The press applied the
  # folder, and the target refused the file inside it: `target_refused`, status
  # 404. Attempt 2 of the same run passed, as did every other recent run.
  # Attempt 1's log differed before the press: prepare saw an eligible item
  # after 2s and one VTODO row (green runs: 6s and two), and the sync before the
  # verify took 26s with itemsProcessed=4 (green: 12s and 0). Yet at the
  # balance the ledger held what a green run's holds, the file included. Passes
  # of one mapping do not overlap (`run-delta-sync`'s queue has
  # concurrencyLimit 1, and every pass is enqueued with the mapping as its
  # concurrencyKey), and the WebDAV writer makes a missing parent collection
  # before its PUT. So either the file was not on the target yet when the press
  # asked, or it was and the share API answered 404 all the same. Nothing in the
  # log said which, and the evidence file cannot be downloaded where a failure
  # is read; the job log can.
  #
  # So, before the branch fails, it prints:
  #   - the file's ledger row(s) for this run's tag: status, when first seen,
  #     last synced and updated, and the path it was written to;
  #   - the passes on the APPLY mapping that were not over before the seed (the
  #     tag's own time), oldest first: those that started since it, and any
  #     that started in the hour before it and ran over it;
  #   - the folder's share rows: state, and when the press decided one (a row
  #     the target refused stays open, and the press records nothing on it);
  #   - whether the target holds the folder and the file now: a PROPFIND Depth 0
  #     on each, as the target's own account, through the same door as every
  #     other read of the target here, with the status alone printed.
  # Read together: a file the target holds now, with a ledger row older than
  # the folder's decision, points at the share API; a 404 now, or a row newer
  # than the decision, points at the copy. It reads and prints, nothing else:
  # no retry, no wait, and the branch fails exactly as before. Nothing printed
  # is secret: not the source's share (its `raw` carries a token), not an
  # address, not a URL, and the target path loses any scheme and host.
  utc_sql() { # utc_sql <timestamp column> — SQL for its time of day in UTC, to the millisecond, or '-'
    printf "rpad(coalesce(to_char(%s AT TIME ZONE 'UTC', 'HH24:MI:SS.MS'), '-'), 12)" "$1"
  }
  evidence_rows() { # evidence_rows <query> <what no row means> — each row indented, or why there is none
    local rows
    if ! rows="$(q "$1")"; then
      echo "    (the database did not answer, so this is unknown)"
    elif [ -z "$rows" ]; then
      echo "    ($2)"
    else
      printf '%s\n' "$rows" | sed 's/^/    /'
    fi
  }
  folder_press_evidence() { # folder_press_evidence <folder> <the file inside it> — what the ledger and the target hold
    local name="${2##*/}" seeded="" p code
    echo "  what was there, read just after the press (times are UTC):"
    echo "  the file's ledger row(s): status, first seen, last synced, updated, the path it was written to"
    evidence_rows "SELECT concat_ws('  ', format('%-14s', status), $(utc_sql first_seen_at), $(utc_sql last_synced_at), $(utc_sql updated_at), coalesce(nullif(regexp_replace(coalesce(target_ref->>'id', ''), '^[a-zA-Z]+://[^/]*', ''), ''), '(no target path)'), nullif(last_error_category, '')) FROM item WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND domain='file' AND ($HREF_EXPR LIKE '%${name}%' OR natural_key LIKE '%${name}%') ORDER BY first_seen_at" \
      "none: the ledger holds no row for ${name}"
    if [[ "$BALANCE_TAG" =~ ^smoke-([0-9]{4})([0-9]{2})([0-9]{2})T([0-9]{2})([0-9]{2})([0-9]{2})Z- ]]; then
      seeded="${BASH_REMATCH[1]}-${BASH_REMATCH[2]}-${BASH_REMATCH[3]} ${BASH_REMATCH[4]}:${BASH_REMATCH[5]}:${BASH_REMATCH[6]}+00"
    fi
    if [ -z "$seeded" ]; then
      echo "  the passes on this mapping: unknown, the tag ${BALANCE_TAG} carries no time to start from"
    else
      echo "  the passes on this mapping that started since the seed at ${seeded:11:8}, or ran over it, oldest first:"
      echo "  ref, kind, status, started, finished, itemsProcessed"
      evidence_rows "SELECT concat_ws('  ', format('%-29s', coalesce(orchestrator_ref, '(no ref)')), format('%-12s', kind), format('%-9s', status), $(utc_sql started_at), $(utc_sql finished_at), coalesce(stats->>'itemsProcessed', '?')) FROM run WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND coalesce(finished_at, now()) >= timestamptz '${seeded}' AND coalesce(started_at, created_at) >= timestamptz '${seeded}' - interval '1 hour' ORDER BY coalesce(started_at, created_at), created_at" \
        "none: no pass of this mapping ran since the seed"
    fi
    echo "  the share rows of ${1}: item, state, when the press decided it, what it is on"
    evidence_rows "SELECT concat_ws('  ', format('%-6s', CASE is_container WHEN true THEN 'folder' WHEN false THEN 'file' ELSE '?' END), format('%-11s', state), $(utc_sql decided_at), on_label) FROM share_grant WHERE tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING' AND (item_key='${1}' OR parent_key='${1}') ORDER BY is_container DESC NULLS LAST, on_label" \
      "none: no share row is on ${1} or inside it"
    echo "  on the target now, PROPFIND Depth 0 as ${TARGET_DAV_USER} (207 there, 404 not there, 000 no answer):"
    for p in "$1" "$2"; do
      code="$(curl -s -o /dev/null -w '%{http_code}' -X PROPFIND -H 'Depth: 0' \
        -u "${TARGET_DAV_USER}:${TARGET_DAV_PASSWORD}" \
        "${NC}/remote.php/dav/files/${TARGET_DAV_USER}/${p}" 2>/dev/null)"
      echo "    ${code:-000}  ${p}"
    done
  }
  # WHAT THE LIST SAYS WAITS FOR THE SWITCH (workplan 0052 T10). The page offers no
  # press for a kind of share that the list names in `beforeCutover`, and asks
  # nothing else. So the list has to say beforehand what the door then does: that
  # the files wait before their switch, and that nothing does once the presses
  # below may pass. Naming them still would leave the page without its press.
  # Only the kinds are printed: a row carries the source's share verbatim, token
  # and address included, and this log is public.
  list_waits() { # list_waits — the kinds that wait, comma separated, `none`, or why it is not known
    local code body
    read -r code body <<<"$(http GET "$API/api/migrations/$APPLY_MAPPING/sharing" "$APPLY_TOKEN")"
    if [ "$code" != "200" ]; then
      echo "not known, HTTP ${code}"
      return
    fi
    jq -r 'if (.beforeCutover | type) != "array" then "not said" elif .beforeCutover == [] then "none" else (.beforeCutover | join(",")) end' \
      <<<"$body" 2>/dev/null || echo "not readable"
  }
  note "the moment, pressed"
  rescan_out="$(curl -sS -X POST -H "Authorization: Bearer $APPLY_TOKEN" -w $'\n%{http_code}' \
    "$API/api/migrations/$APPLY_MAPPING/sharing/rescan")"
  echo "rescan: HTTP ${rescan_out##*$'\n'}"
  press_open="$(jq -r '.open // 0' <<<"${rescan_out%$'\n'*}" 2>/dev/null || echo 0)"
  if [ "${press_open:-0}" -lt 1 ]; then
    echo "the rescan found no open sharing rows — the seeded source share was not"
    echo "discovered (scanNextcloudShares, or the seed's ocs() share: one of the two)."
    fail_at
  else
    prior_status="$(q "SELECT status FROM mailbox_mapping WHERE id='$APPLY_MAPPING'")"
    if [ "$prior_status" = "active" ]; then
      waits="$(list_waits)"
      echo "before the switch the list says that these wait: ${waits}"
      [[ ",${waits}," == *,drive_item,* ]] \
        || fail_at "the sharing list does not say that the files wait for their switch, so the page offers a press that the door refuses (0052 T10)"
    else
      echo "the mapping was ${prior_status:-unknown}, so what its list says before a switch is not asked"
    fi
    q "UPDATE mailbox_mapping SET status='done' WHERE id='$APPLY_MAPPING'" >/dev/null
    waits="$(list_waits)"
    echo "and after it: ${waits}"
    [ "$waits" = "none" ] \
      || fail_at "the sharing list still says that something waits, so the page offers no press for it after the switch (0052 T10)"

    # ---------- one press over one folder, confirm-first (2026-09-19) ----------
    # The seed shares a folder AND a file inside it, to one address, at one
    # level — the shape `groupShareGrants` folds into a single row. This runs
    # BEFORE apply-all, because apply-all settles every open clean row and
    # would leave the folder press nothing to press.
    #
    # WHAT IS ACTUALLY PROVED HERE, in order:
    #   1. the scan said WHERE things sit. Without placement nothing folds and
    #      the press answers 404 — which for months it would have, because
    #      `scanNextcloudShares` threw `path` and `item_type` away.
    #   2. the GATE holds on the real stack: a press with no confirmed address
    #      is refused, names the grantee, and sends NOTHING. That last clause
    #      is the one worth the round trip — a gate that refuses after the
    #      invitations have left is not a gate.
    #   3. the press then works, and the TARGET's own mail carries its note.
    folder_parent="openmig-shared-${BALANCE_TAG}"
    folder_addr="openmig-folder-${BALANCE_TAG}@example.invalid"
    folder_note="Folder moved for run ${BALANCE_TAG}."
    placed="$(q "SELECT count(*) FROM share_grant WHERE mapping_id='$APPLY_MAPPING' AND parent_key='${folder_parent}'")"
    if [ "${placed:-0}" -lt 1 ]; then
      echo "the rescan recorded no row sitting inside ${folder_parent} — the source scan"
      echo "did not say where its shares sit, so nothing folds and a folder press has no"
      echo "folder to press (scanNextcloudShares: path + item_type)."
      fail_at
    else
      echo "the scan placed ${placed} row(s) inside ${folder_parent} — the fold has a folder"
      # THE GATE, FIRST. An empty `confirmed` must be refused by NAME.
      ungated="$(curl -sS -X POST -H "Authorization: Bearer $APPLY_TOKEN" -H 'Content-Type: application/json' \
        -d "{\"parentKey\":\"${folder_parent}\",\"confirmed\":{},\"note\":\"${folder_note}\"}" \
        -w $'\n%{http_code}' \
        "$API/api/migrations/$APPLY_MAPPING/sharing/apply-folder")"
      ungated_code="${ungated##*$'\n'}"
      ungated_body="${ungated%$'\n'*}"
      ungated_error="$(jq -r '.error // empty' <<<"$ungated_body" 2>/dev/null || true)"
      if [ "$ungated_code" != "409" ] || [ "$ungated_error" != "unconfirmed_grantees" ]; then
        echo "an UNCONFIRMED folder press was not refused: HTTP ${ungated_code} ${ungated_error:-(no error)}"
        echo "  ADR-0032 §6 at folder scale — every address the press would reach is"
        echo "  confirmed by a person first, or nothing is sent."
        fail_at
      elif ! grep -q "$folder_addr" <<<"$ungated_body"; then
        echo "the refusal did not NAME the grantee it is waiting on:"
        jq -r '.message // .' <<<"$ungated_body" 2>/dev/null | awk 'NR<=4 {print "    " $0}'
        echo "  \"some address is unconfirmed\" is not something anybody can act on."
        fail_at
      else
        # AND IT SENT NOTHING. Checked before the real press, so the note can
        # only have come from the refusal — which must never have reached the
        # target at all.
        leaked="$(curl -fsS --get "${MAILPIT}/api/v1/search" \
          --data-urlencode "query=\"${folder_note}\"" | jq -r '.messages_count // 0')"
        if [ "${leaked:-0}" -gt 0 ]; then
          echo "the REFUSED press still sent ${leaked} message(s) — it invited people and"
          echo "then said no. The gate must refuse before the first invitation leaves."
          fail_at
        else
          echo "unconfirmed press refused, ${folder_addr} named, nothing sent"
        fi
      fi
      # NOW WITH THE CONFIRMATION. The address repeats what the source
      # recorded, which §6 permits: it asks for a person's judgement on the
      # address, not for the address to be different.
      fpress_out="$(curl -sS -X POST -H "Authorization: Bearer $APPLY_TOKEN" -H 'Content-Type: application/json' \
        -d "{\"parentKey\":\"${folder_parent}\",\"confirmed\":{\"${folder_addr}\":\"${folder_addr}\"},\"note\":\"${folder_note}\"}" \
        -w $'\n%{http_code}' \
        "$API/api/migrations/$APPLY_MAPPING/sharing/apply-folder")"
      echo "folder press: HTTP ${fpress_out##*$'\n'}"
      fpress_applied="$(jq -r '.applied | length' <<<"${fpress_out%$'\n'*}" 2>/dev/null || echo 0)"
      if [ "${fpress_applied:-0}" -lt 2 ]; then
        echo "the folder press applied ${fpress_applied:-0} row(s), expected the folder AND"
        echo "the file inside it — the two the seed shared at the same level:"
        refused_rows "${fpress_out%$'\n'*}"
        folder_press_evidence "$folder_parent" "${folder_parent}/openmig-demo-folder-file-${BALANCE_TAG}.txt"
        fail_at
      else
        echo "folder press applied ${fpress_applied} grant(s) in one action"
        fpress_mail=0
        for _ in 1 2 3 4 5 6 7 8 9 10; do
          fpress_mail="$(curl -fsS --get "${MAILPIT}/api/v1/search" \
            --data-urlencode "query=\"${folder_note}\"" | jq -r '.messages_count // 0')"
          [ "${fpress_mail:-0}" -ge 1 ] && break
          sleep 3
        done
        if [ "${fpress_mail:-0}" -ge 1 ]; then
          echo "the folder's announcement arrived: the target's own mail carries its note"
        else
          echo "the folder press applied but its mail never reached the catcher."
          fail_at
        fi
      fi
    fi

    press_out="$(curl -sS -X POST -H "Authorization: Bearer $APPLY_TOKEN" -H 'Content-Type: application/json' \
      -d "{\"note\":\"Everything moved for run ${BALANCE_TAG}.\"}" -w $'\n%{http_code}' \
      "$API/api/migrations/$APPLY_MAPPING/sharing/apply-all")"
    q "UPDATE mailbox_mapping SET status='${prior_status}' WHERE id='$APPLY_MAPPING'" >/dev/null
    echo "press: HTTP ${press_out##*$'\n'}"
    press_applied="$(jq -r '.applied | length' <<<"${press_out%$'\n'*}" 2>/dev/null || echo 0)"
    if [ "${press_applied:-0}" -lt 1 ]; then
      echo "the press applied nothing:"
      refused_rows "${press_out%$'\n'*}"
      own_row="openmig-demo-file-${BALANCE_TAG}-1.txt"
      if ! jq -e '.refused | type == "array"' <<<"${press_out%$'\n'*}" >/dev/null 2>&1; then
        echo "  The answer (HTTP ${press_out##*$'\n'}) lists no refused rows, so it cannot say"
        echo "  whether this run's own row, ${own_row}, was tried."
      elif jq -e --arg on "$own_row" 'any(.refused[]?; .on == $on)' <<<"${press_out%$'\n'*}" >/dev/null 2>&1; then
        echo "  This run's own row, ${own_row}, is among the refused."
      elif jq -e --arg on "$own_row" 'any(.waitingForLimit[]?; .on == $on)' <<<"${press_out%$'\n'*}" >/dev/null 2>&1; then
        echo "  This run's own row, ${own_row}, was not tried: the press stopped at the"
        echo "  target's limit on new shares before it."
      else
        echo "  This run's own row, ${own_row}, is not among the refused, and none was applied:"
        echo "  the press did not try it."
      fi
      fail_at
    else
      echo "press applied ${press_applied} grant(s) — the target announces them itself"
      press_mail=0
      for _ in 1 2 3 4 5 6 7 8 9 10; do
        press_mail="$(curl -fsS --get "${MAILPIT}/api/v1/search" \
          --data-urlencode "query=\"Everything moved for run ${BALANCE_TAG}\"" | jq -r '.messages_count // 0')"
        [ "${press_mail:-0}" -ge 1 ] && break
        sleep 3
      done
      if [ "${press_mail:-0}" -ge 1 ]; then
        echo "the announcement arrived: the target's own mail carries the press's note"
      else
        echo "the press applied but its mail never reached the catcher — the announcement"
        echo "path is broken between the target's share-by-mail and delivery."
        fail_at
      fi
    fi
  fi
fi

note "balance — take back what this run added"

if [ -z "$BALANCE_TAG" ]; then
  # Not a failure and not a silence. Prepare only seeds when nothing eligible
  # exists, so on a run that found an item already there this is the honest
  # state — and saying so is what stops "balanced" from meaning "did nothing".
  echo "prepare did not seed this run, so this run added no DAV resources — nothing to take back."
else
  echo "tag: $BALANCE_TAG"
  TAGGED="$HREF_EXPR LIKE '%${BALANCE_TAG}%'"
  SCOPE="tenant_id='$APPLY_TENANT' AND mapping_id='$APPLY_MAPPING'"
  echo "ledger rows carrying this tag before removal:"
  q "SELECT status, count(*) FROM item WHERE $SCOPE AND $TAGGED GROUP BY 1 ORDER BY 1" | sed 's/^/  /'

  # THE TARGET FIRST, and through the same script that wrote the names into the
  # source. The natural key IS the name — `openmig-demo-event-<tag>-1` is the
  # VEVENT UID, and the writers record `targetId: written.path`, an href built
  # from that UID — so the copies land under the same names in the target's own
  # collections. `--remove` deletes them and then PROPFINDs to prove nothing
  # tagged is left, which is the part that makes this an assertion rather than
  # an assumption: if the copies live somewhere else, this says so and fails.
  objects_gone=1
  if DAV_USER="$TARGET_DAV_USER" DAV_PASSWORD="$TARGET_DAV_PASSWORD" \
     "$SCRIPT_DIR/seed-demo-dav-content.sh" --remove "$BALANCE_TAG"; then
    echo "target: the copies this run's sync made are gone"
  else
    echo "target: REMOVAL FAILED — this run's copies are still in ${TARGET_DAV_USER}."
    echo "If the message above is about a missing personal calendar or address book,"
    echo "the target writer re-homed the collection under a different slug"
    echo "(caldav-target-writer.ts ensureCalendar) and this removal is looking in the"
    echo "wrong place — not a sync bug."
    objects_gone=0
    fail_at
  fi

  # Then the source, with the script's own defaults (tenant B's source account).
  # Attempted even when the target removal failed: they are two accounts, and
  # skipping the second because the first went wrong would leave more behind and
  # tell us less.
  if "$SCRIPT_DIR/seed-demo-dav-content.sh" --remove "$BALANCE_TAG"; then
    echo "source: the set this run seeded is gone"
  else
    echo "source: REMOVAL FAILED — this run's seeded set is still in the demo source."
    objects_gone=0
    fail_at
  fi

  # The ledger LAST, AND ONLY IF THE OBJECTS REALLY WENT. A row deleted while
  # its object is still there is the one move this section must never make: it
  # destroys the record of something that exists, and the next sync would then
  # meet the resource as brand new. Ordering alone does not give that — it has
  # to be a condition, which is what this is.
  if [ "$objects_gone" = "1" ]; then
    # Everything except the tombstone, which is the record of an erasure and
    # outlives its fixture on purpose.
    echo "ledger: $(q "DELETE FROM item WHERE $SCOPE AND $TAGGED AND status <> 'tombstoned'")"
    left="$(q "SELECT count(*) FROM item WHERE $SCOPE AND $TAGGED AND status <> 'tombstoned'")"
    kept="$(q "SELECT count(*) FROM item WHERE $SCOPE AND $TAGGED AND status = 'tombstoned'")"
    echo "ledger: ${left:-?} row(s) carrying this tag remain, ${kept:-0} tombstone(s) kept deliberately"
    # Asserted, not trusted. A DELETE that removed nothing prints "DELETE 0" and
    # reads exactly like one that worked.
    [ "${left:-1}" = "0" ] || {
      echo "the ledger still carries ${left} non-tombstone row(s) for this run's tag"
      fail_at
    }
  else
    echo "ledger: rows LEFT IN PLACE on purpose — the objects they describe are still"
    echo "there, and this run has no business deleting the record of things that exist."
    echo "Take them back by hand once the removal above is fixed:"
    echo "  ./deploy/compose/seed-demo-dav-content.sh --remove ${BALANCE_TAG}"
  fi

  # THE SHARE ROWS THE GATE MADE, SETTLED (E2E (managed) #277, 2026-10-25).
  # Nextcloud lets one account create 20 shares in 10 minutes, failed attempts
  # included, and every share this gate makes on the target (the mail-pipe
  # control and both presses) is made as the one target account. A press asks
  # for a user share first and by mail only after a 404, so each outsider row
  # costs two of the twenty. A row a press refused stayed OPEN for good, and
  # apply-all presses the whole mapping, not this run's tag, so every later
  # press paid for it again. #277's attempt 2 pressed eight minutes after
  # attempt 1; the two presses had spent the twenty, eight of them on three
  # rows #238 left open, and the run's own row came back 429 (the demo
  # Nextcloud's access log shows it; workplan 0104).
  #
  # So every still-open row a run of this gate seeded, whatever its tag, is
  # skipped through the product's own decision route, which writes the audit
  # trail and creates no share. A smoke tag on the item AND on the grantee, and
  # state open, or the row is not touched: the demo's fixed fixture shares
  # nothing, and no other row carries a smoke tag. Here, after the press, so it
  # never takes a row the press was there to apply; a decision and not a
  # delete, so it does not wait on objects_gone. Applied rows stay, as the
  # press section says. Another run's rows are safe to take only because two
  # runs never share the stack at once: the workflow's concurrency group
  # queues them (e2e-managed.yml). A seeded run by hand during a gate run would
  # lose its open rows here.
  GATE_SHARE_ON_RE="^openmig-(demo-file|shared)-smoke-[0-9]{8}T[0-9]{6}Z-[0-9]+"
  GATE_SHARE_TO_RE="^openmig-(grantee|folder)-smoke-[0-9]{8}T[0-9]{6}Z-[0-9]+@example[.]invalid$"
  GATE_SHARES="$SCOPE AND state = 'open' AND on_label ~ '$GATE_SHARE_ON_RE' AND grantee ~ '$GATE_SHARE_TO_RE'"
  # This run's own rows first, when both presses said they applied: an open one
  # then means the press and the ledger disagree, and the skip below would
  # erase the only trace of it.
  if [ "${fpress_applied:-0}" -ge 2 ] && [ "${press_applied:-0}" -ge 1 ]; then
    own_open="$(q "SELECT on_label FROM share_grant WHERE $GATE_SHARES AND on_label LIKE '%${BALANCE_TAG}%' ORDER BY on_label" | sed 's/^/    /')"
    if [ -n "$own_open" ]; then
      echo "both presses reported success, yet this run's own share row(s) are still open:"
      echo "$own_open"
      # What each press answered, refused and waiting rows both: a press that
      # applied an older open row and then met the target's limit before this
      # run's own lists it in `waitingForLimit`, and that is the explanation.
      echo "  the folder press answered:"
      refused_rows "${fpress_out%$'\n'*}"
      echo "  the one-go press answered:"
      refused_rows "${press_out%$'\n'*}"
      fail_at "a press reported success and left this run's own share row(s) open"
    fi
  fi
  gate_rows="$(q "SELECT id, on_label FROM share_grant WHERE $GATE_SHARES ORDER BY on_label")"
  echo "share rows: $(grep -c . <<<"$gate_rows") still open from this gate's runs, each to be skipped"
  gate_settled=0
  while IFS='|' read -r grant_id grant_on; do
    [ -n "$grant_id" ] || continue
    skip_out="$(curl -sS -X POST -H "Authorization: Bearer $APPLY_TOKEN" -H 'Content-Type: application/json' \
      -d "{\"action\":\"skip\",\"reason\":\"Seeded by a run of the managed smoke gate and skipped by run ${BALANCE_TAG}, so no later press tries it again.\"}" \
      -w $'\n%{http_code}' \
      "$API/api/migrations/$APPLY_MAPPING/sharing/${grant_id}/decision")"
    if [ "${skip_out##*$'\n'}" = "200" ]; then
      gate_settled=$((gate_settled + 1))
      echo "  skipped  ${grant_on}  (${grant_id})"
    else
      echo "  REFUSED  ${grant_on}  (${grant_id}): HTTP ${skip_out##*$'\n'} $(jq -r '.message // .error // empty' <<<"${skip_out%$'\n'*}" 2>/dev/null)"
      fail_at "the decision route refused to skip share row ${grant_id}"
    fi
  done <<<"$gate_rows"
  gate_left="$(q "SELECT count(*) FROM share_grant WHERE $GATE_SHARES")"
  echo "share rows: ${gate_settled} skipped, ${gate_left:-?} open row(s) this gate made remain"
  # Asserted, as the ledger above is: one row left open costs every later press.
  [ "${gate_left:-1}" = "0" ] || {
    echo "the ledger still holds ${gate_left:-?} open share row(s) this gate made, and every"
    echo "later press tries each again, two of the target's 20 shares per 10 minutes apiece"
    fail_at
  }
fi

# ---------- the page somebody with no account opens (0122) ----------
#
# ADR-0035's second lifetime, asked the way its reader asks it: **no
# Authorization header at all**. That is why the open cannot go through
# `http()`, which refuses to send anything that is not a JWT — the whole
# property here is that a bearer link in the PATH is the entire credential, and
# RLS, the link-scoped context and the purpose check are what stand behind it.
# None of those is observable without a live stack.
#
# A PERSON'S LINK, since 0153 T5 (b) (#1408; ADR-0035, amended 2026-09-29).
# Links are a person's, one progress link to all of their migrations, and the
# migration's own route now refuses with `links_are_per_person`. That refusal
# is what turned E2E (managed) #232 red on this section and nowhere else. So the
# run adds a person of its own, puts the APPLY mapping with them, issues and
# opens THEIR progress link, revokes it, and deletes the person, which only
# unassigns the migration and takes their links with them: the run leaves no
# person and no link behind.
#
# The credential link's FLOW is deliberately not exercised (see NOT_ASKED in
# scripts/gate-coverage.unit.test.ts): it needs a real Google client written
# from a script and it ends at Google's own consent screen. A progress link has
# neither obstacle — it runs no consent, so it can be issued for a person whose
# one migration reads the APPLY mapping's ordinary DAV source.
note "the progress link"

# The run's own person, by a name nobody else uses: the one name the take-back
# below may delete, should an earlier run have stopped before its own clean-up.
LINK_PERSON_NAME="Smoke run: progress link"
LINK_PERSON=""
read -r pcode pbody <<<"$(http POST "$API/api/people" "$APPLY_TOKEN" "{\"displayName\":\"$LINK_PERSON_NAME\"}")"
if [ "$pcode" != "201" ]; then
  echo "adding a person to issue the link for answered $pcode: $pbody"
  fail_at "the owner could not add a person"
else
  LINK_PERSON="$(jq -r '.id // empty' <<<"$pbody")"
  echo "added a person for this run: $LINK_PERSON"
fi

LINKED=0
if [ -n "$LINK_PERSON" ]; then
  read -r acode abody <<<"$(http POST "$API/api/people/$LINK_PERSON/migrations" "$APPLY_TOKEN" \
    "{\"mappingId\":\"$APPLY_MAPPING\"}")"
  # A MIGRATION IS ONE PERSON'S AT MOST, and the refusal names whose. An earlier
  # run that stopped between here and its clean-up left its person holding the
  # APPLY mapping. Only a person by this section's own name is taken back:
  # anybody else's is a fixture this run has no business changing, and is said.
  if [ "$acode" = "409" ]; then
    holder="$(jq -r '.personId // empty' <<<"$abody")"
    read -r lcode lbody <<<"$(http GET "$API/api/people" "$APPLY_TOKEN")"
    hname="$(jq -r --arg id "$holder" '.people[]? | select(.id == $id) | .displayName // empty' <<<"$lbody" 2>/dev/null)"
    if [ -n "$holder" ] && [ "$hname" = "$LINK_PERSON_NAME" ]; then
      read -r dcode _ <<<"$(http DELETE "$API/api/people/$holder" "$APPLY_TOKEN")"
      echo "an earlier run's person still held the migration: deleting it answered $dcode"
      read -r acode abody <<<"$(http POST "$API/api/people/$LINK_PERSON/migrations" "$APPLY_TOKEN" \
        "{\"mappingId\":\"$APPLY_MAPPING\"}")"
    else
      echo "the APPLY mapping is already with somebody else (${holder:-unnamed}${hname:+, \"$hname\"}),"
      echo "  not a person this run made. Left as it is; take it back by hand or seed another mapping."
    fi
  fi
  case "$acode" in
    201) LINKED=1; echo "the APPLY mapping is with the person" ;;
    # Idempotent by design: adding it again changes nothing and says so.
    200) LINKED=1; echo "the APPLY mapping was already with the person" ;;
    *)
      echo "putting the APPLY mapping with the person answered $acode: $abody"
      fail_at "the migration could not be put with a person"
      ;;
  esac
fi

if [ "$LINKED" = "1" ]; then
  read -r vlcode vlbody <<<"$(http POST "$API/api/people/$LINK_PERSON/links" "$APPLY_TOKEN" \
    '{"purpose":"view","expiryDays":30}')"
  if [ "$vlcode" != "201" ]; then
    echo "issuing the person's progress link answered $vlcode: $vlbody"
    fail_at "the owner could not issue a progress link"
  else
    VIEW_URL="$(jq -r '.url // empty' <<<"$vlbody")"
    VIEW_ID="$(jq -r '.id // empty' <<<"$vlbody")"
    VIEW_TOKEN="${VIEW_URL##*/}"
    # The path carries the PURPOSE, so a token cannot be pasted into the other
    # page's address and inherit its lifetime.
    case "$VIEW_URL" in
      */view/*) echo "issued: a /view/ link for the person, expiring in 30 days" ;;
      *) echo "the issued URL is not a /view/ address: $VIEW_URL"; fail_at "wrong path for a progress link" ;;
    esac

    # THE OPEN, with no session. `-w` for the code, because a 401 body and a 200
    # body are both JSON and this has to tell them apart.
    vpage="$(curl -sS -w '\n%{http_code}' "$API/api/view/$VIEW_TOKEN")"
    vcode="${vpage##*$'\n'}"
    vpage="${vpage%$'\n'*}"
    if [ "$vcode" != "200" ]; then
      echo "opening the progress link answered $vcode: $vpage"
      fail_at "a live progress link did not open"
    else
      # A person's page: every migration of theirs, with counts and states,
      # the accounts a link could take back, and the organisation that asks.
      for want in '"kind":"person"' '"organisation"' '"expiresAt"' '"migrations"' '"state"' '"started"' '"domains"' '"accounts"'; do
        grep -q "$want" <<<"$vpage" || {
          echo "the progress page answered without $want: $vpage"
          fail_at "the progress payload is missing $want"
        }
      done
      # Theirs, and only theirs: the one migration this run put with them.
      jq -e '.migrations | length == 1' >/dev/null <<<"$vpage" || {
        echo "the person's page did not carry exactly their one migration: $vpage"
        fail_at "the progress page does not show the person's migrations"
      }
      # AND NOT CONTENT. `lastError` is the provider's own prose and can quote a
      # file name; the mapping id, the tenant id and the person's id are
      # addresses onto surfaces this holder must not reach. Asserted against the
      # real payload of a migration that has actually run, which is the only
      # place they could leak.
      for banned in '"lastError"' "$APPLY_MAPPING" "$APPLY_TENANT" "$LINK_PERSON"; do
        if grep -q "$banned" <<<"$vpage"; then
          echo "the progress page carried something it must not: $banned"
          fail_at "the progress payload leaked $banned"
        fi
      done
      echo "opened with no session, and carried the person's counts and states only"
    fi

    # THE TWO LIFETIMES STAY APART. A token is refused at the other purpose's
    # address — this is the check that stops a single-use link inheriting a
    # ninety-day window, or a progress link opening the grant page.
    #
    # The progress token at the GRANT address, always: the refusal is the
    # purpose check, and asking it starts no consent flow.
    xcode="$(curl -sS -o /dev/null -w '%{http_code}' "$API/api/grant/$VIEW_TOKEN")"
    if [ "$xcode" = "401" ]; then
      echo "the progress link is refused at the grant address"
    else
      echo "the progress link opened the grant page: HTTP $xcode"
      fail_at "the two link purposes are not being kept apart"
    fi
    # And a grant token at the progress address, when one can be issued.
    read -r glcode glbody <<<"$(http POST "$API/api/people/$LINK_PERSON/links" "$APPLY_TOKEN" '{"purpose":"grant"}')"
    if [ "$glcode" = "201" ]; then
      GRANT_URL="$(jq -r '.url // empty' <<<"$glbody")"
      GRANT_ID="$(jq -r '.id // empty' <<<"$glbody")"
      gcode="$(curl -sS -o /dev/null -w '%{http_code}' "$API/api/view/${GRANT_URL##*/}")"
      if [ "$gcode" = "401" ]; then
        echo "a grant link is refused at the progress address"
      else
        echo "a grant link opened the progress page: HTTP $gcode"
        fail_at "the two link purposes are not being kept apart"
      fi
      http DELETE "$API/api/people/$LINK_PERSON/links/$GRANT_ID" "$APPLY_TOKEN" >/dev/null
    elif [ "$glcode" = "409" ] && grep -q '"nothing_to_grant"' <<<"$glbody"; then
      # Not a failure of THIS section: the person's one migration reads a DAV
      # source, not a Google account, so nothing can be granted through a link,
      # and `nothing_to_grant` is the correct answer. Said out loud rather than
      # skipped, so the cross-check above is not mistaken for both directions.
      echo "no grant link to cross-check with (nothing_to_grant) — expected for a person"
      echo "  whose one migration reads a DAV source"
    else
      echo "issuing a grant link for the person answered $glcode: $glbody"
      echo "  (not this section's failure; the cross-check above stands on its own)"
    fi

    # THE KILL SWITCH, re-checked at the OPEN rather than trusted from the issue.
    # That is the whole reason a longer window is acceptable.
    read -r rvcode rvbody <<<"$(http DELETE "$API/api/people/$LINK_PERSON/links/$VIEW_ID" "$APPLY_TOKEN")"
    if [ "$rvcode" != "200" ] || ! grep -q '"revoked":true' <<<"$rvbody"; then
      echo "revoking the progress link answered $rvcode: $rvbody"
      fail_at "a progress link could not be revoked"
    else
      rcode="$(curl -sS -o /dev/null -w '%{http_code}' "$API/api/view/$VIEW_TOKEN")"
      if [ "$rcode" = "401" ]; then
        echo "and it stops opening the moment it is revoked"
      else
        echo "a REVOKED progress link still opened: HTTP $rcode"
        fail_at "revocation did not reach the page"
      fi
    fi
  fi
fi

# THE CLEAN-UP, whatever happened above: deleting the person unassigns the
# APPLY mapping (it is not deleted) and takes their links with them. Asserted,
# so a person left behind is a failure here rather than the next run's 409.
if [ -n "$LINK_PERSON" ]; then
  read -r dpcode dpbody <<<"$(http DELETE "$API/api/people/$LINK_PERSON" "$APPLY_TOKEN")"
  if [ "$dpcode" = "200" ] && jq -e --arg m "$APPLY_MAPPING" \
    '.deleted == true and ((.unassigned // []) | all(. == $m))' >/dev/null <<<"$dpbody"; then
    echo "the person is deleted, and the APPLY mapping belongs to nobody again"
  else
    echo "deleting the run's person answered $dpcode: $dpbody"
    fail_at "the run's person could not be deleted"
  fi
fi

# ---------- a person's own passwords, typed on their grant link (workplan 0174 T8) ----------
#
# The owner, 2026-11-25: *"I want all sources/targets that supports granting to
# be able to use the others-grant-page."* A person types their own password on
# the page their grant link opens; it is tested against their own server before
# it is stored, and it never passes through the one who set the migration up.
# This asks the running stack for it, end to end, on the demo Stalwart and the
# demo Nextcloud (workplan 0174 §11, E2E (managed)):
#
#  1. the owner adds a person, an `imap` SOURCE on the demo Stalwart and a
#     `nextcloud` DESTINATION on the demo Nextcloud, both saved FOR the person
#     (`forPerson`) and so without a password;
#  2. their grant link's page shows two password cards, the source's before
#     the destination's, each naming its own server;
#  3. five wrong passwords for the source are refused by Stalwart, one try
#     each; the sixth, the right password, is answered `card_locked` and never
#     tried: the try row says five, and Stalwart's own log five failed logins;
#  4. a new link starts at zero, the right passwords connect both, the link is
#     spent and nothing of theirs waits any more;
#  5. the owner counts the person's mailbox, as *Review and start* does, and
#     reads numbers alone: none of its folders is named (ADR-0035 decision 5);
#  6. none of the passwords typed, right or wrong, is in the API's or the
#     worker's log since this section began, in an `audit_log` row it wrote, or
#     in the try table. Only counts are printed, never a password.
#
# TWO MIGRATIONS, NOT ONE. An `imap` source carries mail and a `nextcloud`
# destination does not (TARGET_TYPE_DOMAINS), so no one migration can join
# them. The person's mailbox goes to a JMAP account on the demo Stalwart, and
# the demo Nextcloud's source calendar goes to their Nextcloud account; the
# owner's half of each is made with the demo's own placeholders, as the
# Nextcloud door above makes its rows. Both migrations stay drafts: nothing of
# this person's was ever started, so a grant starts nothing (start-when-granted)
# and no pass writes into a demo account. The count in step 5 only reads.
#
# THE DEMO STALWART'S CERTIFICATE IS SELF-SIGNED. The create door takes no
# `tlsVerify`, so the person's IMAP row is opted out in writing afterwards,
# exactly as the demo seed opts its own Stalwart rows out (seed-managed.ts);
# without it the test would answer `unreachable`, which is not the password.
#
# EVERYTHING IT ADDS IT TAKES BACK, by the names below: the migrations, the four
# connections and the person (whose links and tries go with them). An earlier
# run's leftovers by the same names are taken back first.
note "a person's own passwords on their grant link (0174 T8)"

PW_NAME="Smoke run: own passwords"
PW_STALWART_CONTAINER="${SMOKE_STALWART_CONTAINER:-ownpace-stalwart}"
PW_SOURCE_USER="source@dev.local"
PW_SOURCE_PASSWORD="${STALWART_SOURCE_PASSWORD:-source_password}"
PW_JMAP_USER="target@dev.local"
PW_JMAP_PASSWORD="${SMOKE_STALWART_TARGET_PASSWORD:-target_password}"
PW_NC_URL="http://nextcloud/remote.php/dav"
# The wrong password: a sentinel this run made, found nowhere unless it leaked.
PW_WRONG="smoke-not-the-password-$(date -u +%Y%m%d%H%M%S)-$$"
PW_SINCE="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
PW_PERSON=""
PW_SOURCE=""
PW_TARGET=""
PW_MAIL_MAPPING=""
PW_CAL_MAPPING=""
PW_CONNECTED=""

# pw_put <token> <ref> <password> — "<code> <body>". The password reaches jq
# through its environment and curl through stdin, so it is never on a command
# line another process could read.
pw_put() {
  local out
  out="$(PW_TYPED="$3" jq -nc --arg r "$2" '{ref:$r, values:{password:$ENV.PW_TYPED}, locale:"en"}' |
    curl -sS -X PUT -H 'Content-Type: application/json' --data-binary @- -w '\n%{http_code}' \
      "$API/api/grant/$1/password")"
  printf '%s %s\n' "${out##*$'\n'}" "${out%$'\n'*}"
}

# pw_open <token> — "<code> <body>" of the grant page's GET, with no session.
pw_open() {
  local out
  out="$(curl -sS -w '\n%{http_code}' "$API/api/grant/$1")"
  printf '%s %s\n' "${out##*$'\n'}" "${out%$'\n'*}"
}

# pw_take_back — the run's rows by their names, whatever happened above.
pw_take_back() {
  local id code
  for id in $(q "SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE 'gate: own password%'"); do
    read -r code _ <<<"$(http DELETE "$API/api/migrations/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back migration $id answered $code"; return 1 ;; esac
  done
  for id in $(q "SELECT id FROM connection WHERE tenant_id = '${APPLY_TENANT}' AND display_name LIKE 'gate: own password%'"); do
    read -r code _ <<<"$(http DELETE "$API/api/connections/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back connection $id answered $code"; return 1 ;; esac
  done
  for id in $(q "SELECT id FROM person WHERE tenant_id = '${APPLY_TENANT}' AND display_name = '${PW_NAME}'"); do
    read -r code _ <<<"$(http DELETE "$API/api/people/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back person $id answered $code"; return 1 ;; esac
  done
  return 0
}

if ! pw_take_back; then
  fail_at "an earlier run's own-password rows could not be taken back"
fi

# 1. THE PERSON, AND THEIR TWO ACCOUNTS, SAVED FOR THEM WITHOUT A PASSWORD.
read -r code body <<<"$(http POST "$API/api/people" "$APPLY_TOKEN" "{\"displayName\":\"$PW_NAME\"}")"
if [ "$code" = "201" ]; then
  PW_PERSON="$(jq -r '.id // empty' <<<"$body")"
else
  echo "adding the person answered $code: ${body:0:250}"
  fail_at "the owner could not add a person for the password link"
fi

pw_save_for() { # pw_save_for <role> <type> <name> <values json> — the id, or empty
  local code body
  read -r code body <<<"$(http POST "$API/api/connections" "$APPLY_TOKEN" \
    "$(jq -nc --arg role "$1" --arg type "$2" --arg name "$3" --argjson values "$4" --arg p "$PW_PERSON" \
      '{role:$role, type:$type, displayName:$name, values:$values, forPerson:$p}')")"
  if [ "$code" = "201" ] && [ "$(jq -r '.forPerson // false' <<<"$body")" = "true" ]; then
    jq -r '.id // empty' <<<"$body"
  else
    echo "saving the $1 $2 account for the person answered $code: ${body:0:250}" >&2
  fi
}

if [ -n "$PW_PERSON" ]; then
  PW_SOURCE="$(pw_save_for source imap "gate: own password (imap source)" \
    "$(jq -nc --arg u "$PW_SOURCE_USER" '{host:"stalwart", port:"993", username:$u}')")"
  PW_TARGET="$(pw_save_for target nextcloud "gate: own password (nextcloud destination)" \
    "$(jq -nc --arg u "$TARGET_DAV_USER" --arg url "$PW_NC_URL" '{url:$url, username:$u}')")"
  [ -n "$PW_SOURCE" ] || fail_at "the imap source could not be saved for the person"
  [ -n "$PW_TARGET" ] || fail_at "the nextcloud destination could not be saved for the person"
fi
if [ -n "$PW_SOURCE" ]; then
  # The demo Stalwart's self-signed certificate, opted out in writing (above).
  # Built, not a JSON literal: `q` hands its SQL to a shell inside double
  # quotes, and that shell took a literal's quotes off (`{tlsVerify:false}`,
  # the first E2E (managed) run of this section, 2026-11-25).
  q "UPDATE connection SET config = config || jsonb_build_object('tlsVerify', false) WHERE id = '${PW_SOURCE}' AND tenant_id = '${APPLY_TENANT}'" >/dev/null
  [ "$(q "SELECT config->>'tlsVerify' FROM connection WHERE id = '${PW_SOURCE}'")" = "false" ] ||
    fail_at "the person's imap row could not be opted out of verifying the demo's certificate"
  # Saved without a password: nothing of theirs is held yet.
  [ "$(q "SELECT status FROM connection WHERE id = '${PW_SOURCE}'")" = "error" ] ||
    fail_at "an account saved for a person was not stored as waiting"
fi

pw_migration() { # pw_migration <body json> — the id of a paused draft, or empty
  local code body
  read -r code body <<<"$(http POST "$API/api/migrations" "$APPLY_TOKEN" "$1")"
  if [ "$code" = "201" ] && [ "$(jq -r '.status // empty' <<<"$body")" = "paused" ]; then
    jq -r '.id // empty' <<<"$body"
  else
    echo "making a migration for the person answered $code: ${body:0:300}" >&2
  fi
}

if [ -n "$PW_SOURCE" ] && [ -n "$PW_TARGET" ]; then
  PW_MAIL_MAPPING="$(pw_migration "$(jq -nc --arg s "$PW_SOURCE" --arg u "$PW_SOURCE_USER" --arg p "$PW_PERSON" \
    --arg tu "$PW_JMAP_USER" --arg tp "$PW_JMAP_PASSWORD" \
    '{name:"gate: own password (mail)", sourceType:"imap", sourceConnectionId:$s,
      sourceConfig:{host:"stalwart", port:993, username:$u},
      targetType:"jmap", targetConfig:{host:"stalwart", port:8080, useSsl:false, username:$tu, password:$tp},
      syncConfig:{domains:["email"]}, forPerson:$p}')")"
  # The destination is reused, and still `targetConfig.password` is a string
  # the create door demands: empty, as the web sends it for a reused account
  # (StartMigration), and as the archive's migration above does.
  PW_CAL_MAPPING="$(pw_migration "$(jq -nc --arg t "$PW_TARGET" --arg url "$PW_NC_URL" --arg p "$PW_PERSON" \
    --arg tu "$TARGET_DAV_USER" \
    '{name:"gate: own password (calendar)", sourceType:"caldav",
      sourceConfig:{url:$url, username:"tenant-b-source", password:"tenant_b_source_pw"},
      targetType:"nextcloud", targetConnectionId:$t, targetConfig:{url:$url, username:$tu, password:""},
      syncConfig:{domains:["calendar"]}, forPerson:$p}')")"
  [ -n "$PW_MAIL_MAPPING" ] || fail_at "the person's mail migration could not be made"
  [ -n "$PW_CAL_MAPPING" ] || fail_at "the person's calendar migration could not be made"
fi

# What waits for the person, from the owner's side, before any password.
pw_waiting() { # pw_waiting — how many of their migrations wait, or "?" when it could not be read
  local code body
  read -r code body <<<"$(http GET "$API/api/people/$PW_PERSON/awaiting-grant" "$APPLY_TOKEN")"
  if [ "$code" = "200" ]; then jq -r '.migrations | length' <<<"$body"; else echo "?"; fi
}

PW_LINK_ID=""
PW_TOKEN=""
if [ -n "$PW_MAIL_MAPPING" ] && [ -n "$PW_CAL_MAPPING" ]; then
  waiting="$(pw_waiting)"
  if [ "$waiting" = "2" ]; then
    echo "both of the person's migrations wait for them before any password"
  else
    echo "the owner's page says ${waiting} of the person's migrations wait (expected 2)"
    fail_at "the owner's page did not show the person's migrations waiting"
  fi
  read -r code body <<<"$(http POST "$API/api/people/$PW_PERSON/links" "$APPLY_TOKEN" '{"purpose":"grant"}')"
  if [ "$code" = "201" ]; then
    PW_LINK_ID="$(jq -r '.id // empty' <<<"$body")"
    PW_URL="$(jq -r '.url // empty' <<<"$body")"
    PW_TOKEN="${PW_URL##*/}"
  else
    echo "issuing the person's grant link answered $code: ${body:0:250}"
    fail_at "a grant link could not be issued for a person with password accounts"
  fi
fi

# 2. THE PAGE: two password cards, sources first, each naming its own server.
PW_SOURCE_REF=""
PW_TARGET_REF=""
if [ -n "$PW_TOKEN" ]; then
  read -r code page <<<"$(pw_open "$PW_TOKEN")"
  if [ "$code" != "200" ]; then
    echo "opening the grant link answered $code: ${page:0:250}"
    fail_at "a live grant link did not open"
  else
    PW_SOURCE_REF="$(jq -r '[.accounts[] | select(.way == "password" and .role == "source" and .provider == "imap")][0].ref // empty' <<<"$page")"
    PW_TARGET_REF="$(jq -r '[.accounts[] | select(.way == "password" and .role == "target" and .provider == "nextcloud")][0].ref // empty' <<<"$page")"
    if jq -e '([.accounts[] | select(.way == "password")] | length == 2)
        and ([.accounts[] | .role] | index("source") < index("target"))
        and ([.accounts[] | select(.role == "source")][0].server.hosts | index("stalwart") != null)
        and ([.accounts[] | select(.role == "target")][0].server.hosts | index("nextcloud") != null)
        and ([.accounts[] | select(.way == "password")] | all(.tries.left == 5 and .granted == false))' \
        >/dev/null <<<"$page" && [ -n "$PW_SOURCE_REF" ] && [ -n "$PW_TARGET_REF" ]; then
      echo "the page shows two password cards, the source's on stalwart before the destination's on nextcloud, five tries each"
    else
      echo "the grant page's cards: $(jq -c '[.accounts[]? | {role, way, provider, server, tries, granted}]' <<<"$page" 2>/dev/null)"
      fail_at "the grant page did not show the two password cards, each with its server"
    fi
  fi
fi

# 3. FIVE WRONG, AND A SIXTH THAT IS NEVER TRIED.
PW_STALWART_FROM=""
if [ -n "$PW_SOURCE_REF" ]; then
  PW_STALWART_FROM="$(date -u +%Y-%m-%dT%H:%M:%S.%NZ)"
  for left in 4 3 2 1 0; do
    read -r code body <<<"$(pw_put "$PW_TOKEN" "$PW_SOURCE_REF" "$PW_WRONG")"
    if [ "$code" = "422" ] && jq -e --argjson l "$left" \
        '.error == "refused_login" and .tries.left == $l and .tries.locked == ($l == 0)' >/dev/null <<<"$body"; then
      echo "a wrong password refused by stalwart: ${left} tries left"
    else
      echo "a wrong password answered $code: ${body:0:250} (expected 422 refused_login, ${left} left)"
      fail_at "a wrong password was not refused as a refused login"
    fi
  done
  read -r code body <<<"$(pw_put "$PW_TOKEN" "$PW_SOURCE_REF" "$PW_SOURCE_PASSWORD")"
  if [ "$code" = "423" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "card_locked" ]; then
    echo "the sixth, the right password, answered card_locked"
  else
    echo "the sixth try answered $code: ${body:0:250} (expected 423 card_locked)"
    fail_at "the sixth try on a locked card was not refused as locked"
  fi
  tries="$(q "SELECT refused || ' ' || (locked_at IS NOT NULL) FROM person_link_try WHERE link_id = '${PW_LINK_ID}' AND account_ref = '${PW_SOURCE_REF}'")"
  if [ "$tries" = "5 true" ]; then
    echo "the try row: five refused, locked"
  else
    echo "the try row says '${tries:-<none>}' (expected '5 true')"
    fail_at "the tries were not counted as five and locked"
  fi
  # Stalwart's own count: one failed login per wrong password, none for the sixth.
  if stalwart_log="$(docker logs --since "$PW_STALWART_FROM" "$PW_STALWART_CONTAINER" 2>&1)"; then
    failed="$(grep -c 'auth\.failed' <<<"$stalwart_log" || true)"
    if [ "${failed:-0}" = "5" ]; then
      echo "stalwart's own log: five failed logins, not six"
    elif [ "${failed:-0}" = "0" ]; then
      not_proven "stalwart's log (${PW_STALWART_CONTAINER}) named no failed login (auth.failed) since the first wrong password; the try row's five, and the 423 that tried nothing, stand alone"
    else
      echo "stalwart's own log counts ${failed} failed logins since the first wrong password (expected 5)"
      fail_at "stalwart saw a different number of logins than the five tries"
    fi
  else
    not_proven "stalwart's log could not be read from ${PW_STALWART_CONTAINER} (SMOKE_STALWART_CONTAINER names it)"
  fi
fi

# 4. A NEW LINK, THE RIGHT PASSWORDS, BOTH CONNECTED, THE LINK SPENT.
if [ -n "$PW_SOURCE_REF" ] && [ -n "$PW_TARGET_REF" ]; then
  read -r code body <<<"$(http POST "$API/api/people/$PW_PERSON/links" "$APPLY_TOKEN" '{"purpose":"grant"}')"
  PW_LINK2_ID="$(jq -r '.id // empty' <<<"$body")"
  PW_URL2="$(jq -r '.url // empty' <<<"$body")"
  PW_TOKEN2="${PW_URL2##*/}"
  if [ "$code" != "201" ] || [ -z "$PW_TOKEN2" ]; then
    echo "issuing a new grant link answered $code: ${body:0:250}"
    fail_at "a new link could not be issued after the lock"
  else
    read -r code page <<<"$(pw_open "$PW_TOKEN2")"
    jq -e '[.accounts[] | select(.way == "password")] | all(.tries.left == 5)' >/dev/null <<<"$page" ||
      fail_at "a new link did not start at five tries"
    read -r scode sbody <<<"$(pw_put "$PW_TOKEN2" "$PW_SOURCE_REF" "$PW_SOURCE_PASSWORD")"
    read -r tcode tbody <<<"$(pw_put "$PW_TOKEN2" "$PW_TARGET_REF" "$TARGET_DAV_PASSWORD")"
    if [ "$scode" = "200" ] && [ "$(jq -r '.connected' <<<"$sbody")" = "true" ] &&
       [ "$tcode" = "200" ] && [ "$(jq -r '.connected' <<<"$tbody")" = "true" ] &&
       [ "$(jq -r '.linkSpent' <<<"$tbody")" = "true" ]; then
      PW_CONNECTED=1
      echo "the right passwords connected both, and the link is spent"
    else
      echo "the right passwords answered ${scode}: ${sbody:0:200} and ${tcode}: ${tbody:0:200}"
      fail_at "the right passwords did not connect both accounts and spend the link"
    fi
    read -r code _ <<<"$(pw_open "$PW_TOKEN2")"
    [ "$code" = "401" ] || { echo "the spent link opened: HTTP $code"; fail_at "a spent grant link still opened"; }
    [ "$(q "SELECT count(*) FROM person_granted_connection WHERE connection_id = '${PW_TARGET}' AND person_id = '${PW_PERSON}'")" = "1" ] ||
      fail_at "the destination is not recorded as the person's"
    waiting="$(pw_waiting)"
    if [ "$waiting" = "0" ]; then
      echo "and nothing of theirs waits any more"
    else
      echo "the owner's page still says ${waiting} migration(s) wait"
      fail_at "the migrations still wait after both passwords were stored"
    fi
  fi
fi

# 5. THE OWNER COUNTS THAT MAILBOX, AND READS HOW MUCH IS IN IT, NEVER WHAT IT IS
# CALLED (ADR-0035 decision 5; 2026-12-24). The person connected it, so what is
# left of a folder's row in the owner's answer is how much stays behind and why,
# under an empty name. The ledger has every folder by its name, and is asked for
# them: an answer without names says nothing about a count that met none. They
# are looked for as JSON writes them, and never printed. The other half stands
# above, where the export archive's folder IS named: an account of the owner's.
if [ -n "$PW_CONNECTED" ]; then
  read -r code body <<<"$(http POST "$API/api/migrations/$PW_MAIL_MAPPING/discover" "$APPLY_TOKEN" '{}')"
  if [ "$code" != "202" ]; then
    echo "counting the person's mailbox answered $code: ${body:0:250}"
    fail_at "the owner's count of a mailbox the person connected did not start"
  else
    mail=""
    i=0
    while [ "$i" -lt "$SYNC_POLLS" ]; do
      read -r code body <<<"$(http GET "$API/api/migrations/$PW_MAIL_MAPPING/discovery" "$APPLY_TOKEN")"
      mail="$(jq -c '.domains[]? | select(.domain == "email")' <<<"$body" 2>/dev/null || true)"
      [ -n "$mail" ] && break
      sleep "$POLL_SLEEP"
      i=$((i + 1))
    done
    folders="$(q "SELECT c->>'name' FROM migration_discovery d CROSS JOIN LATERAL jsonb_array_elements(d.per_collection) c WHERE d.mapping_id = '${PW_MAIL_MAPPING}' AND d.domain = 'email'")"
    # The migration's own page counts beside it, so it is read for them too.
    read -r pcode page <<<"$(http GET "$API/api/migrations/$PW_MAIL_MAPPING" "$APPLY_TOKEN")"
    met=0
    named=0
    while IFS= read -r folder; do
      [ -n "$folder" ] || continue
      met=$((met + 1))
      [[ "$body $page" == *"$(jq -n --arg f "$folder" '$f')"* ]] && named=$((named + 1))
    done <<<"$folders"
    if [ -z "$mail" ]; then
      echo "the count of the person's mailbox stored nothing in $((i * POLL_SLEEP))s: HTTP $code"
      fail_at "the owner's count of a mailbox the person connected did not finish"
    elif jq -e '.lastError or .lastErrorWithheld' >/dev/null <<<"$mail"; then
      echo "the count of the person's mailbox failed; its row in migration_discovery has the sentence, which the owner's answer keeps back"
      fail_at "the owner's count of a mailbox the person connected failed"
    elif [ "$pcode" = "200" ] && [ "$met" -ge 1 ] && [ "$named" = "0" ] &&
      jq -e '.items >= 1 and ([.perCollection[]? | .name == "" and (.excluded | type) == "string"] | all)' >/dev/null <<<"$mail"; then
      echo "the owner counts the person's mailbox: $(jq -r .items <<<"$mail") message(s) in ${met} folder(s), and none of the folders is named"
    else
      echo "the owner's count of the person's mailbox: $(jq -r '.items // "no"' <<<"$mail") message(s), ${named} of its ${met} folder(s) named to the owner, the migration's page HTTP ${pcode}"
      echo "  its rows, without their names: $(jq -c '[.perCollection[]? | {items, excluded, named: (.name != "")}]' <<<"$mail" 2>/dev/null)"
      fail_at "the owner's count of a mailbox the person connected named its folders, or counted nothing"
    fi
  fi
fi

# 6. THE PASSWORDS, IN NO LOG, AUDIT ROW OR TRY ROW. Counts only: a password is
# never printed, and never put in a query, where the database's own log could
# keep it. Each is looked for as typed and in base64.
pw_count() { # pw_count <haystack> — how many of the typed passwords it holds, in any form
  local n=0 p form
  for p in "$PW_WRONG" "$PW_SOURCE_PASSWORD" "$TARGET_DAV_PASSWORD"; do
    for form in "$p" "$(printf '%s' "$p" | base64 -w0)"; do
      [[ "$1" == *"$form"* ]] && n=$((n + 1))
    done
  done
  echo "$n"
}
# A READ THAT FAILED IS NOT ONE THAT FOUND NOTHING (the first run, 2026-11-25:
# an empty worker log and no audit row, in a section that stopped early, were
# called unreadable). A container or a query that does not answer fails; a log
# or a table that holds nothing since the section began holds no password.
if [ -n "$PW_PERSON" ]; then
  for where in api worker audit tries; do
    unread=""
    case "$where" in
      api) hay="$(docker logs --since "$PW_SINCE" "$API_CONTAINER" 2>&1)" || unread=1 ;;
      worker) hay="$(docker logs --since "$PW_SINCE" "$WORKER_CONTAINER" 2>&1)" || unread=1 ;;
      audit) hay="$(q "SELECT to_jsonb(a)::text FROM audit_log a WHERE tenant_id = '${APPLY_TENANT}' AND at >= '${PW_SINCE}'")" || unread=1 ;;
      tries) hay="$(q "SELECT to_jsonb(t)::text FROM person_link_try t WHERE tenant_id = '${APPLY_TENANT}' AND link_id IN (SELECT id FROM person_link WHERE person_id = '${PW_PERSON}')")" || unread=1 ;;
    esac
    if [ -n "$unread" ]; then
      echo "the ${where} could not be read for the passwords"
      fail_at "the ${where} could not be read for the passwords"
      continue
    fi
    if [ -z "$hay" ]; then
      echo "the ${where} holds nothing since this section began, so no password either"
      continue
    fi
    found="$(pw_count "$hay")"
    if [ "$found" = "0" ]; then
      echo "no password typed on the link is in the ${where} ($(grep -c '' <<<"$hay") line(s) read)"
    else
      echo "a password typed on the link is in the ${where}: ${found} form(s) found (not printed)"
      fail_at "a password typed on a grant link leaked into the ${where}"
    fi
  done
fi

# THE TAKE-BACK, whatever happened above.
if pw_take_back; then
  echo "the person, their two migrations and the four accounts are taken back"
else
  fail_at "the own-password section could not take back what it added"
fi

# ---------- a recommendation's code, at its own door (workplan 0177; 0179 T2) ----------
#
# alpha.21's newest door (0177 D6): a code lets its person in at once, in one
# transaction — the request granted by nobody, an organisation, its owner's
# invitation, and the code spent — or none of it. Held until now by unit tests
# on PGlite (`gift-under-rls.unit.test.ts`) and by the fixture UI smoke; never
# over HTTP against a real stack, through PgBouncer, behind the real rate limit
# (workplan 0179, G1). So, on the demo stack:
#
#  1. the demo organisation B's owner, as the gate signed them in
#     (`APPLY_SUBJECT`), makes one recommendation (`POST /api/gifts`), and is
#     answered its code once;
#  2. the door checks it (`POST /api/gifts/check`) and refuses a code nobody made,
#     with the one refusal every bad code gets (410);
#  3. the door lets an address in with it (`POST /api/gifts/redeem`, 201), and the
#     database holds the three writes together: the request granted, an
#     organisation with an owner's invitation, and the gift spent on that request;
#  4. the same code, checked or used again, is refused (410), and no second
#     request is made.
#
# The code is never printed and never on a command line: it reaches curl as a
# body on stdin. What it adds it takes back, by SQL as the operator's grant above
# does and in the same order — the gift, the request (it points at the tenant
# ON DELETE RESTRICT), the tenant — and an earlier run's leftovers first: an
# unused gift left behind would hold the demo owner at their limit of one, and a
# request left granted would count against the Alpha's ceiling of 50.
note "a recommendation's code at its own door (0177; 0179 T2)"
GIFT_EMAIL_LIKE='smoke-gift-%@smoke.local'
GIFT_EMAIL="smoke-gift-$(date -u +%Y%m%d%H%M%S)-$$@smoke.local"
GIFT_CODE=""
GIFT_TENANT=""

# gift_door <check|redeem> — "<code> <body>", the request body on stdin.
gift_door() {
  local out
  out="$(curl -sS -X POST -H 'Content-Type: application/json' --data-binary @- -w '\n%{http_code}' \
    "$API/api/gifts/$1")"
  printf '%s %s\n' "${out##*$'\n'}" "${out%$'\n'*}"
}

# gift_take_back — what this gate's runs made, by what the gate owns.
#
# THE GIVER IS THE SIGNED-IN SUBJECT, NOT THE SEED'S. On the real stack the
# owner is signed in through the identity provider, a fresh subject each run
# (`sign_in_as`, above), so `APPLY_SUBJECT` is the gift's giver and
# `APPLY_SUB` (`seed:demo-owner-b`) only on the mint path. E2E (managed)
# 45976766670 asked by `APPLY_SUB`, found no gift, and left its spent one.
#
# So a gift of demo organisation B is this gate's, and taken back, when:
#  - it points at a request this gate made (`smoke-gift-…@smoke.local`), or
#  - its giver is this run's subject, or
#  - it points at no request, and its giver is a member of no organisation at
#    all: an earlier run's, whose request is gone (ON DELETE SET NULL) and whose
#    subject the identity provider's take-back removed with its memberships.
# Nothing else makes a gift in demo organisation B: the gifts door is the only
# writer (`gift-store.ts`), demo B's members are the seed's owner (a member
# still) and this gate's signed-in subjects (removed at each run's end), and a
# gift of anybody who is still a member of any organisation is never touched.
GIFT_OURS="tenant_id = '${APPLY_TENANT}' AND (
    redeemed_request_id IN (SELECT id FROM access_request WHERE email LIKE '${GIFT_EMAIL_LIKE}')
    OR giver_user_id = '${APPLY_SUBJECT}'
    OR (redeemed_request_id IS NULL AND NOT EXISTS (SELECT 1 FROM tenant_member m WHERE m.user_id = gift.giver_user_id)))"
gift_take_back() {
  local tenants t left
  tenants="$(q "SELECT tenant_id FROM access_request WHERE email LIKE '${GIFT_EMAIL_LIKE}' AND tenant_id IS NOT NULL")" || return 1
  # The gifts BEFORE their requests: deleting a request nulls the gift's
  # pointer, and the first clause above could no longer find it.
  q "DELETE FROM gift WHERE ${GIFT_OURS}" >/dev/null || return 1
  q "DELETE FROM access_request WHERE email LIKE '${GIFT_EMAIL_LIKE}'" >/dev/null || return 1
  for t in $tenants; do
    q "DELETE FROM tenant WHERE id = '${t}'" >/dev/null || return 1
  done
  left="$(q "SELECT (SELECT count(*) FROM gift WHERE ${GIFT_OURS})
    + (SELECT count(*) FROM access_request WHERE email LIKE '${GIFT_EMAIL_LIKE}')")" || return 1
  [ "$left" = "0" ] || { echo "after the take-back, ${left} gift or request row(s) of this gate remain"; return 1; }
  return 0
}

if ! gift_take_back; then
  fail_at "an earlier run's recommendation rows could not be taken back"
fi

# 1. THE OWNER MAKES ONE, AND IS ANSWERED ITS CODE ONCE.
read -r code body <<<"$(http POST "$API/api/gifts" "$APPLY_TOKEN" '{"locale":"en"}')"
if [ "$code" = "201" ] && [ -n "$(jq -r '.code // empty' <<<"$body")" ]; then
  GIFT_CODE="$(jq -r '.code' <<<"$body")"
  echo "the demo owner made a recommendation, and was answered its code once"
else
  echo "making a recommendation answered $code: $(jq -c 'del(.code)' <<<"$body" 2>/dev/null || echo "${body:0:200}")"
  fail_at "the demo owner could not make a recommendation"
fi

if [ -n "$GIFT_CODE" ]; then
  # 2. THE DOOR CHECKS IT, AND REFUSES ONE NOBODY MADE.
  read -r code body <<<"$(GIFT_TYPED="$GIFT_CODE" jq -nc '{code:$ENV.GIFT_TYPED}' | gift_door check)"
  if [ "$code" = "200" ] && [ "$(jq -r '.ok' <<<"$body")" = "true" ]; then
    echo "the door's check says the code can be used"
  else
    echo "the check answered $code: ${body:0:200}"
    fail_at "the door's check did not accept a code just made"
  fi
  read -r code body <<<"$(jq -nc '{code:"ZZZZ-ZZZZ-ZZZZ-ZZZZ"}' | gift_door check)"
  if [ "$code" = "410" ] && [ "$(jq -r '.error' <<<"$body")" = "gift_refused" ]; then
    echo "a code nobody made is refused with the one refusal (410)"
  else
    echo "a code nobody made answered $code: ${body:0:200}"
    fail_at "the door did not refuse a code nobody made"
  fi

  # 3. THE DOOR LETS AN ADDRESS IN WITH IT, AND THE THREE WRITES LAND TOGETHER.
  read -r code body <<<"$(GIFT_TYPED="$GIFT_CODE" jq -nc --arg e "$GIFT_EMAIL" \
    '{code:$ENV.GIFT_TYPED, email:$e, name:"Smoke gift", google:false, locale:"en"}' | gift_door redeem)"
  if [ "$code" = "201" ] && [ "$(jq -r '.letIn' <<<"$body")" = "true" ]; then
    echo "the door let the address in (201)"
  else
    echo "using the code answered $code: ${body:0:200}"
    fail_at "the door did not let the code's person in"
  fi
  request="$(q "SELECT id || ' ' || state || ' ' || coalesce(tenant_id::text, '-') FROM access_request WHERE email = '${GIFT_EMAIL}'")"
  read -r req_id req_state GIFT_TENANT <<<"${request:-- - -}"
  if [ "$req_state" = "granted" ] && [ "$GIFT_TENANT" != "-" ]; then
    made="$(q "SELECT (SELECT count(*) FROM tenant WHERE id = '${GIFT_TENANT}')
      ||'/'|| (SELECT count(*) FROM tenant_member WHERE tenant_id = '${GIFT_TENANT}'
                 AND role = 'owner' AND status = 'invited' AND email = '${GIFT_EMAIL}')
      ||'/'|| (SELECT count(*) FROM gift WHERE tenant_id = '${APPLY_TENANT}' AND giver_user_id = '${APPLY_SUBJECT}'
                 AND redeemed_at IS NOT NULL AND redeemed_request_id = '${req_id}')")"
    if [ "$made" = "1/1/1" ]; then
      echo "the three writes landed together: organisation/owner-invitation/spent-gift = ${made}"
    else
      echo "organisation/owner-invitation/spent-gift = ${made:-?}, expected 1/1/1"
      fail_at "a code let its person in without the organisation, the invitation and the spent gift together"
    fi
  else
    echo "the address's request: '${request:-<none>}' (expected granted, with an organisation)"
    fail_at "a code's person was not let in as a granted request"
  fi

  # 4. THE SAME CODE AGAIN: REFUSED, AND NO SECOND REQUEST.
  read -r code body <<<"$(GIFT_TYPED="$GIFT_CODE" jq -nc --arg e "$GIFT_EMAIL" \
    '{code:$ENV.GIFT_TYPED, email:$e, google:false, locale:"en"}' | gift_door redeem)"
  read -r ccode _ <<<"$(GIFT_TYPED="$GIFT_CODE" jq -nc '{code:$ENV.GIFT_TYPED}' | gift_door check)"
  requests="$(q "SELECT count(*) FROM access_request WHERE email = '${GIFT_EMAIL}'")"
  if [ "$code" = "410" ] && [ "$ccode" = "410" ] && [ "$requests" = "1" ]; then
    echo "the spent code is refused at the check and at the door, and no second request was made"
  else
    echo "the spent code: used again ${code}, checked ${ccode}, requests for the address ${requests:-?} (expected 410, 410, 1)"
    fail_at "a spent code was not refused, or made a second request"
  fi
fi

if gift_take_back; then
  echo "the recommendation, its request and its organisation are taken back"
else
  fail_at "the recommendation section could not take back what it added"
fi

# ---------- a person's one link, from their first grant to a password that stopped working (workplans 0179 T3, T4; 0176 T4) ----------
#
# The section above proves a person's password is tried and stored. Its two
# migrations stay drafts, on purpose, so it never shows what the person's grant
# is FOR: their migration starting by itself and copying (ADR-0035's amendment,
# `start-when-granted.ts`), nor the stop they can take on their own page
# (0174 §4.3, *Stop copying* for a destination). Workplan 0179 G2, G3 and G4.
#
# ON ONE LINK, FROM FIRST TO LAST (0176 T4). Since alpha.54 the app makes one
# kind of link: it asks, and afterwards it is the person's page. The gate still
# made the two kinds before it, one that asks and is spent and one that shows,
# and nothing had walked the new one on a running stack until 2026-12-30. The
# section above still types passwords on a link of the old kind, and *a person,
# their migration and the link that shows it* still opens the other: the ones
# people were sent before work until they expire.
#
#  1. a person, a `nextcloud` destination saved for them without a password, and
#     two migrations of theirs from the demo CalDAV source: the FIRST into the
#     demo Nextcloud with the owner's own credentials, the SECOND into the
#     person's destination;
#  2. the owner starts the first, so the person's move was started; Start on the
#     second answers 409 `awaiting_grant`, saying it starts by itself;
#  3. the owner makes the person's one link, with *je* chosen for them. The
#     person types their destination's password on it: an app password this run
#     made at the demo Nextcloud, as somebody makes one on that server's own
#     settings page. The link is not spent, and hands out no second one;
#  4. the second migration starts by itself, and its first pass completes;
#  5. THE SAME LINK IS NOW THEIR PAGE. It asks nothing, and says so in Dutch,
#     informal. They stop copying to their destination on it: the migration is
#     held, and the owner's Start says why; a second stop is refused in the *je*
#     twin of its sentence; and the link does not ask for what they stopped;
#  6. the owner presses *Ask again* on that link, and it asks: with the password
#     the migration goes on at once. The hold is gone and a pass completes,
#     which the tick would not have started for an hour (0153 T5 (b));
#  7. THE PASSWORD STOPS WORKING BY ITSELF, with nobody's stop. This run takes the
#     app password back at the demo Nextcloud, and puts an event of its own in
#     the source, so that the next pass has something to write. The pass says
#     that the sign-in ended, on the destination's side, and THE SAME LINK ASKS
#     AGAIN with nobody pressing anything (0176 §8.4). They type a password that
#     works, a pass is asked for at once, and the event is copied. The link then
#     asks nothing any more.
#
# WHAT A PASS HERE COPIES, AND WHY IT IS TAKEN BACK BY THE LEDGER. Both
# migrations read the same demo calendar the apply mapping already copied into
# the same account, so most of what they meet is adopted (the CalDAV writer
# finds the UID there and writes nothing). Anything they did write is in their
# own ledger as `copied` or `updated`, with its target id, and the take-back
# removes exactly those copies from the target before it deletes the migrations,
# whatever happened above: what a run adds, the run takes back. A copy it cannot
# place or remove keeps the migrations, so the record of it is not lost. The
# event goes from the source by its name, an earlier run's with it, and an app
# password still in use goes from the account.
note "a person's one link, from their first grant to a password that stopped working (0179 T3, T4; 0176 T4)"
GC_NAME="Smoke run: a grant that copies"
GC_PREFIX="gate: grant that copies"
GC_NC_URL="http://nextcloud/remote.php/dav"
GC_PERSON=""
GC_TARGET=""
GC_STARTER=""
GC_MAPPING=""
GC_CODE=""
GC_LINK=""
GC_URL=""
GC_TOKEN=""
GC_REF=""
GC_APP_PASSWORD=""
GC_SOURCE_CALENDAR="/remote.php/dav/calendars/tenant-b-source/personal/"
# In lower case, as this product keeps the UID of an event it looks up by.
GC_EVENT="openmig-gate-journey-$(date -u +%Y%m%d-%H%M%S)-$$"
GC_OURS="tenant_id = '${APPLY_TENANT}' AND mapping_id IN (SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%')"

# gc_put <password> — "<code> <body>": a password for the destination, as the
# person types it on their link: through jq's environment and curl's stdin,
# never an argument.
gc_put() {
  local out
  out="$(GC_TYPED="$1" jq -nc --arg r "$GC_REF" '{ref:$r, values:{password:$ENV.GC_TYPED}, locale:"en"}' |
    curl -sS -X PUT -H 'Content-Type: application/json' --data-binary @- -w '\n%{http_code}' \
      "$API/api/grant/$GC_TOKEN/password")"
  printf '%s %s\n' "${out##*$'\n'}" "${out%$'\n'*}"
}

# gc_open <path under /api/> — "<code> <body>" of a GET with no session.
gc_open() {
  local out
  out="$(curl -sS -w '\n%{http_code}' "$API/api/$1")"
  printf '%s %s\n' "${out##*$'\n'}" "${out%$'\n'*}"
}

# gc_card <a jq test> — 0 when the link's page that asks has a card for their
# destination that passes the test. The card's ref is then in GC_REF, and the
# answer's code in GC_CODE whatever came.
gc_card() {
  local body card
  GC_REF=""
  read -r GC_CODE body <<<"$(gc_open "grant/$GC_TOKEN")"
  card="$(jq -c '[.accounts[]? | select(.way == "password" and .role == "target" and .provider == "nextcloud")][0] // empty' <<<"$body" 2>/dev/null)"
  [ -n "$card" ] && jq -e "$1" >/dev/null 2>&1 <<<"$card" || return 1
  GC_REF="$(jq -r '.ref // empty' <<<"$card")"
}

# gc_asks — for how many accounts the person's page says that their link asks,
# or "?" when it could not be read.
gc_asks() {
  local code body
  read -r code body <<<"$(gc_open "view/$GC_TOKEN")"
  [ "$code" = "200" ] || { echo "?"; return 0; }
  jq -r '.asks.accounts // 0' <<<"$body" 2>/dev/null || echo "?"
}

# gc_app_password — a new app password of the demo destination's account, made
# as that server's own settings page makes one, or nothing. The account's
# password reaches curl on its standard input, and the new one is never printed.
gc_app_password() {
  printf 'user = "%s:%s"\n' "$TARGET_DAV_USER" "$TARGET_DAV_PASSWORD" |
    curl -sS -m 30 -K - -A 'openmig-gate' -H 'OCS-APIRequest: true' -H 'Accept: application/json' \
      "${NC}/ocs/v2.php/core/getapppassword" | jq -r '.ocs.data.apppassword // empty' 2>/dev/null
}

# gc_take_app_password_back — the code that answered. Nextcloud deletes the app
# password a request signs in with. Nothing is left to take back afterwards.
gc_take_app_password_back() {
  local code
  code="$(printf 'user = "%s:%s"\n' "$TARGET_DAV_USER" "$GC_APP_PASSWORD" |
    curl -sS -m 30 -K - -o /dev/null -w '%{http_code}' -X DELETE -H 'OCS-APIRequest: true' "${NC}/ocs/v2.php/core/apppassword")"
  echo "$code"
}

# gc_source <method> <path> [curl's own arguments] — what the demo source
# answered, its body and then the code on a line of its own.
gc_source() {
  local method="$1" path="$2"
  shift 2
  printf 'user = "%s:%s"\n' "tenant-b-source" "tenant_b_source_pw" |
    curl -sS -m 30 -K - -X "$method" "$@" -w '\n%{http_code}' "${NC}${path}"
}

# gc_put_event <what it says it is for> — an event of this run's own in the demo
# source, under GC_EVENT, and what the source answered, as gc_source says it.
gc_put_event() {
  gc_source PUT "${GC_SOURCE_CALENDAR}${GC_EVENT}.ics" -H 'Content-Type: text/calendar; charset=utf-8' \
    --data-binary "BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Ownpace//managed smoke//EN
BEGIN:VEVENT
UID:${GC_EVENT}
DTSTAMP:20260101T000000Z
DTSTART:20260601T100000Z
DTEND:20260601T103000Z
SUMMARY:Ownpace gate event ${GC_EVENT}
DESCRIPTION:$1
END:VEVENT
END:VCALENDAR"
}

# gc_goes_on — "<whether the second migration is free of the hold> <how many
# passes of it completed>", from its own row and its own runs.
gc_goes_on() {
  q "SELECT (m.grant_withdrawn_at IS NULL) || ' ' || (SELECT count(*) FROM run r WHERE r.mapping_id = m.id AND r.kind IN ('initial_copy', 'incremental') AND r.status = 'succeeded') FROM mailbox_mapping m WHERE m.id = '${GC_MAPPING}'"
}

# gc_stop <ref> — "<code> <body>" of the person's *Stop copying*.
gc_stop() {
  local out
  out="$(jq -nc --arg r "$1" '{destination:$r}' |
    curl -sS -X POST -H 'Content-Type: application/json' --data-binary @- -w '\n%{http_code}' \
      "$API/api/view/$GC_TOKEN/withdraw")"
  printf '%s %s\n' "${out##*$'\n'}" "${out%$'\n'*}"
}

# gc_settled — 0 once no pass of this section's migrations is running, and
# none is queued either. A pass the sync tick queued before the pause starts
# after it and ends as the paused pass it is; started after the take-back, it
# found its migration gone and failed on every attempt, at its run row's
# mapping (E2E (managed) #659 and #661, the review of 2026-12-06). So the
# take-back waits for the section's jobs on pg-boss, by the mapping id each
# carries in its payload, as it waits for a running pass.
gc_settled() {
  local i=0 running queued
  while [ "$i" -lt "$POLLS" ]; do
    running="$(q "SELECT count(*) FROM migration_status WHERE ${GC_OURS} AND state = 'in_progress'")" || return 1
    queued="$(q "SELECT count(*) FROM pgboss.job j WHERE j.state IN ('created', 'retry', 'active') AND j.data->'payload'->>'mappingId' IN (SELECT id::text FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%')")" || return 1
    [ "$running" = "0" ] && [ "$queued" = "0" ] && return 0
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  return 1
}

# gc_remove_copy <the ledger's target id> — the copy gone from the demo target.
# The account's password reaches curl as a config on stdin, never an argument.
gc_remove_copy() {
  local id="$1" path code col
  case "$id" in
    *://*) path="$(sed -E 's|^[a-zA-Z]+://[^/]*||' <<<"$id")" ;;
    /remote.php/*) path="$id" ;;
    /*) path="/remote.php/dav${id}" ;;
    *)
      # A bare name: in whichever of the account's calendars holds it.
      while IFS= read -r col; do
        [ -n "$col" ] || continue
        code="$(printf 'user = "%s:%s"\n' "$TARGET_DAV_USER" "$TARGET_DAV_PASSWORD" |
          curl -sS -K - -o /dev/null -w '%{http_code}' -X DELETE "${NC}${col%/}/${id}")"
        case "$code" in 200|204) return 0 ;; esac
      done < <(printf 'user = "%s:%s"\n' "$TARGET_DAV_USER" "$TARGET_DAV_PASSWORD" |
        curl -sS -K - -X PROPFIND -H 'Depth: 1' "${NC}/remote.php/dav/calendars/${TARGET_DAV_USER}/" 2>/dev/null |
        grep -oE '<([A-Za-z0-9]+:)?href>[^<]*</([A-Za-z0-9]+:)?href>' | sed -E 's#</?([A-Za-z0-9]+:)?href>##g')
      echo "no calendar of ${TARGET_DAV_USER} holds the copy ${id}"
      return 1 ;;
  esac
  code="$(printf 'user = "%s:%s"\n' "$TARGET_DAV_USER" "$TARGET_DAV_PASSWORD" |
    curl -sS -K - -o /dev/null -w '%{http_code}' -X DELETE "${NC}${path}")"
  case "$code" in
    200|204|404) return 0 ;;
    *) echo "removing the copy at ${path} answered ${code}"; return 1 ;;
  esac
}

# gc_take_back — this section's rows by their names, and the copies its passes
# made, whatever happened above. Paused first, and no pass running, so nothing
# writes behind the removal.
gc_take_back() {
  local id code out
  for id in $(q "SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%' AND status <> 'paused'"); do
    read -r code _ <<<"$(http PUT "$API/api/migrations/$id" "$APPLY_TOKEN" '{"status":"paused"}')"
    case "$code" in 200) ;; *) echo "pausing migration $id answered $code"; return 1 ;; esac
  done
  gc_settled || { echo "a pass of this section's migrations is still running or queued"; return 1; }
  for id in $(q "SELECT coalesce(target_ref->>'id', '') FROM item WHERE ${GC_OURS} AND status IN ('copied','updated')"); do
    gc_remove_copy "$id" || return 1
  done
  for id in $(q "SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%'"); do
    read -r code _ <<<"$(http DELETE "$API/api/migrations/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back migration $id answered $code"; return 1 ;; esac
  done
  for id in $(q "SELECT id FROM connection WHERE tenant_id = '${APPLY_TENANT}' AND display_name LIKE '${GC_PREFIX}%'"); do
    read -r code _ <<<"$(http DELETE "$API/api/connections/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back connection $id answered $code"; return 1 ;; esac
  done
  for id in $(q "SELECT id FROM person WHERE tenant_id = '${APPLY_TENANT}' AND display_name = '${GC_NAME}'"); do
    read -r code _ <<<"$(http DELETE "$API/api/people/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back person $id answered $code"; return 1 ;; esac
  done
  out="$(gc_source PROPFIND "$GC_SOURCE_CALENDAR" -H 'Depth: 1')"
  [ "${out##*$'\n'}" = "207" ] || { echo "listing the demo source's calendar answered ${out##*$'\n'}"; return 1; }
  while IFS= read -r id; do
    code="$(gc_source DELETE "${GC_SOURCE_CALENDAR}${id}" -o /dev/null)"
    case "${code##*$'\n'}" in 200|204|404) ;; *) echo "removing ${id} from the demo source answered ${code##*$'\n'}"; return 1 ;; esac
  done < <(grep -oE 'openmig-gate-journey-[A-Za-z0-9-]+[.]ics' <<<"$out" | sort -u)
  if [ -n "$GC_APP_PASSWORD" ]; then
    code="$(gc_take_app_password_back)"
    [ "$code" = "200" ] || { echo "taking the run's app password back answered $code"; return 1; }
    GC_APP_PASSWORD=""
  fi
  return 0
}

if ! gc_take_back; then
  fail_at "an earlier run's grant-that-copies rows could not be taken back"
fi

# 1. THE PERSON, THEIR DESTINATION WITHOUT A PASSWORD, AND TWO MIGRATIONS.
read -r code body <<<"$(http POST "$API/api/people" "$APPLY_TOKEN" "{\"displayName\":\"$GC_NAME\"}")"
if [ "$code" = "201" ]; then
  GC_PERSON="$(jq -r '.id // empty' <<<"$body")"
else
  echo "adding the person answered $code: ${body:0:250}"
  fail_at "the owner could not add a person whose grant starts a migration"
fi
if [ -n "$GC_PERSON" ]; then
  read -r code body <<<"$(http POST "$API/api/connections" "$APPLY_TOKEN" \
    "$(jq -nc --arg name "$GC_PREFIX (destination)" --arg u "$TARGET_DAV_USER" --arg url "$GC_NC_URL" --arg p "$GC_PERSON" \
      '{role:"target", type:"nextcloud", displayName:$name, values:{url:$url, username:$u}, forPerson:$p}')")"
  if [ "$code" = "201" ] && [ "$(jq -r '.forPerson // false' <<<"$body")" = "true" ]; then
    GC_TARGET="$(jq -r '.id // empty' <<<"$body")"
  else
    echo "saving the destination for the person answered $code: ${body:0:250}"
    fail_at "the nextcloud destination could not be saved for the person"
  fi
fi
gc_migration() { # gc_migration <body json> — the id of a paused draft, or empty
  local code body
  read -r code body <<<"$(http POST "$API/api/migrations" "$APPLY_TOKEN" "$1")"
  if [ "$code" = "201" ] && [ "$(jq -r '.status // empty' <<<"$body")" = "paused" ]; then
    jq -r '.id // empty' <<<"$body"
  else
    echo "making a migration for the person answered $code: ${body:0:300}" >&2
  fi
}
if [ -n "$GC_TARGET" ]; then
  GC_STARTER="$(gc_migration "$(jq -nc --arg url "$GC_NC_URL" --arg p "$GC_PERSON" \
    --arg tu "$TARGET_DAV_USER" --arg tp "$TARGET_DAV_PASSWORD" --arg n "$GC_PREFIX (first)" \
    '{name:$n, sourceType:"caldav",
      sourceConfig:{url:$url, username:"tenant-b-source", password:"tenant_b_source_pw"},
      targetType:"nextcloud", targetConfig:{url:$url, username:$tu, password:$tp},
      syncConfig:{domains:["calendar"]}, forPerson:$p}')")"
  GC_MAPPING="$(gc_migration "$(jq -nc --arg url "$GC_NC_URL" --arg p "$GC_PERSON" --arg t "$GC_TARGET" \
    --arg tu "$TARGET_DAV_USER" --arg n "$GC_PREFIX (second)" \
    '{name:$n, sourceType:"caldav",
      sourceConfig:{url:$url, username:"tenant-b-source", password:"tenant_b_source_pw"},
      targetType:"nextcloud", targetConnectionId:$t, targetConfig:{url:$url, username:$tu, password:""},
      syncConfig:{domains:["calendar"]}, forPerson:$p}')")"
  [ -n "$GC_STARTER" ] || fail_at "the person's first migration could not be made"
  [ -n "$GC_MAPPING" ] || fail_at "the person's second migration could not be made"
fi

# 2. THE OWNER STARTS THE FIRST; START ON THE SECOND SAYS IT WAITS, AND STARTS BY ITSELF.
GC_STARTED=""
if [ -n "$GC_STARTER" ] && [ -n "$GC_MAPPING" ]; then
  read -r code body <<<"$(http POST "$API/api/migrations/$GC_STARTER/start" "$APPLY_TOKEN" '{}')"
  if [ "$code" = "200" ]; then
    GC_STARTED=1
    echo "the owner started the person's first migration, so their move was started"
  else
    echo "starting the first migration answered $code: ${body:0:300}"
    fail_at "the owner could not start the person's first migration"
  fi
  read -r code body <<<"$(http POST "$API/api/migrations/$GC_MAPPING/start" "$APPLY_TOKEN" '{}')"
  if [ "$code" = "409" ] && jq -e '.error == "awaiting_grant" and .startsWhenGranted == true' >/dev/null <<<"$body"; then
    echo "Start on the second answers that it waits for the person, and starts by itself once they connect"
  else
    echo "Start on the second answered $code: ${body:0:300} (expected 409 awaiting_grant, startsWhenGranted)"
    fail_at "Start on a migration waiting for its person did not say it starts by itself"
  fi
fi

# 3. THE ONE LINK, AND THE PERSON TYPES THEIR DESTINATION'S PASSWORD ON IT.
GC_GRANTED=""
if [ -n "$GC_STARTED" ]; then
  GC_APP_PASSWORD="$(gc_app_password)"
  [ -n "$GC_APP_PASSWORD" ] || fail_at "the demo Nextcloud made no app password for its account"
  read -r GC_CODE body <<<"$(http POST "$API/api/people/$GC_PERSON/links" "$APPLY_TOKEN" '{"purpose":"one","voice":"nl-je"}')"
  GC_LINK="$(jq -r '.id // empty' <<<"$body" 2>/dev/null)"
  GC_URL="$(jq -r '.url // empty' <<<"$body" 2>/dev/null)"
  GC_TOKEN="${GC_URL##*/}"
  if [ "$GC_CODE" != "201" ] || [[ "$GC_URL" != */link/?* ]] ||
    ! jq -e '.voice == "nl-je" and (.asksUntil | type) == "string" and .asksUntil < .expiresAt' >/dev/null <<<"$body"; then
    echo "making the person's one link answered $GC_CODE: $(jq -c 'del(.url)' <<<"$body" 2>/dev/null)"
    fail_at "a person's one link could not be made, with how long it asks and the voice chosen for them"
  elif ! gc_card '.granted == false' || [ "$(gc_asks)" != "1" ]; then
    echo "the person's one link: HTTP $GC_CODE, and their page says that it asks for $(gc_asks) account(s) (expected 1, with a password card for the destination)"
    fail_at "the person's link did not ask for their destination's password"
  elif [ -n "$GC_APP_PASSWORD" ]; then
    read -r code body <<<"$(gc_put "$GC_APP_PASSWORD")"
    if [ "$code" = "200" ] && jq -e --arg own "$GC_URL" '.connected == true and .linkSpent == false and .progressUrl == $own' >/dev/null <<<"$body"; then
      GC_GRANTED=1
      echo "the person typed their destination's password: connected, and the link they were sent stays theirs"
    else
      echo "the destination's password answered $code: connected $(jq -r '.connected // "?"' <<<"$body" 2>/dev/null), spent $(jq -r '.linkSpent' <<<"$body" 2>/dev/null)"
      fail_at "the person's destination did not connect, or their link did not stay theirs"
    fi
  fi
fi

# 4. THE SECOND MIGRATION STARTS BY ITSELF, AND ITS FIRST PASS COMPLETES.
if [ -n "$GC_GRANTED" ]; then
  i=0
  state=""
  while [ "$i" -lt "$POLLS" ]; do
    state="$(q "SELECT m.status || ' ' || coalesce((SELECT s.state FROM migration_status s WHERE s.mapping_id = m.id AND s.domain = 'calendar'), 'none') FROM mailbox_mapping m WHERE m.id = '${GC_MAPPING}'")"
    case "$state" in "active completed" | *" failed") break ;; esac
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  if [ "$state" = "active completed" ]; then
    echo "the second migration started by itself on the person's grant, and its first pass completed"
    echo "  what the pass met on the target: $(q "SELECT string_agg(status || '=' || n, ', ') FROM (SELECT status, count(*) AS n FROM item WHERE ${GC_OURS} AND mapping_id = '${GC_MAPPING}' GROUP BY 1 ORDER BY 1) t")"
  else
    echo "the second migration, after the grant: '${state:-<unread>}' (expected 'active completed')"
    fail_at "a person's grant did not start their waiting migration, or its first pass did not complete"
  fi
fi

# 5. THE SAME LINK IS THEIR PAGE, IN JE; STOP COPYING; HELD; A SECOND STOP
# REFUSED IN JE; AND THE LINK DOES NOT ASK FOR WHAT THEY STOPPED.
GC_STOPPED=""
if [ -n "$GC_GRANTED" ]; then
  read -r code page <<<"$(gc_open "view/$GC_TOKEN")"
  if [ "$code" != "200" ] || [ "$(jq -r '.asks.accounts // 0' <<<"$page" 2>/dev/null)" != "0" ]; then
    echo "their link, once they connected: HTTP $code, and it asks for $(jq -r '.asks.accounts // 0' <<<"$page" 2>/dev/null) account(s) (expected their page, asking nothing)"
    fail_at "the link did not become the person's page once they had connected"
  else
    ref="$(jq -r '[.destinations[]? | select(.provider == "nextcloud")][0].ref // empty' <<<"$page" 2>/dev/null)"
    if [ "$code" = "200" ] && jq -e '.language == "nl" and .register == "informal"' >/dev/null <<<"$page"; then
      echo "the same link is now their page, asks nothing, and speaks Dutch, with je, as chosen for them"
    else
      echo "their page: HTTP $code, language $(jq -r '.language // "?"' <<<"$page" 2>/dev/null), register $(jq -r '.register // "?"' <<<"$page" 2>/dev/null)"
      fail_at "the person's page did not speak in the voice chosen for them"
    fi
    if [ -z "$ref" ]; then
      fail_at "the person's page did not list the destination they connected"
    else
      read -r code body <<<"$(gc_stop "$ref")"
      held="$(q "SELECT (grant_withdrawn_at IS NOT NULL) || ' ' || (SELECT count(*) FROM person_granted_connection WHERE connection_id = '${GC_TARGET}') FROM mailbox_mapping WHERE id = '${GC_MAPPING}'")"
      if [ "$code" = "200" ] && [ "$(jq -r '.provider // empty' <<<"$body")" = "nextcloud" ] && [ "$held" = "true 0" ]; then
        GC_STOPPED=1
        echo "they stopped copying to their destination: its password is gone, and the migration is held"
      else
        echo "stop copying answered $code: ${body:0:200}; held/granted rows: '${held:-?}' (expected 'true 0')"
        fail_at "the person's stop did not take their destination back and hold the migration"
      fi
      read -r code body <<<"$(http POST "$API/api/migrations/$GC_MAPPING/start" "$APPLY_TOKEN" '{}')"
      if [ "$code" = "409" ] && [ "$(jq -r '.error // empty' <<<"$body")" = "grant_withdrawn" ]; then
        echo "the owner's Start now answers that the person withdrew"
      else
        echo "Start after the stop answered $code: ${body:0:200} (expected 409 grant_withdrawn)"
        fail_at "the owner's Start did not say the person had stopped it"
      fi
      read -r code body <<<"$(gc_stop "$ref")"
      # Its Dutch is `messageNl`, the one shape of a refusal (workplan 0182 T3).
      nl="$(jq -r '.messageNl // empty' <<<"$body" 2>/dev/null)"
      if [ "$code" = "409" ] && [[ "$nl" == "Je toestemming"* ]]; then
        echo "a second stop is refused, in the je twin of its sentence"
      else
        echo "a second stop answered $code, its Dutch: '${nl:0:80}' (expected 409, *Je toestemming …*)"
        fail_at "a refusal on the person's page was not said in their voice"
      fi
      if gc_card '.granted == false and .stopped == true' && [ "$(gc_asks)" = "0" ]; then
        echo "and the link does not ask for what they stopped"
      else
        echo "their link after their stop: HTTP $GC_CODE, and it asks for $(gc_asks) account(s) (expected 0, with the destination said to be stopped)"
        fail_at "a person's link asked by itself for what they had stopped"
      fi
    fi
  fi
fi

# 6. *ASK AGAIN* ON THE SAME LINK, THE PASSWORD, AND THE MIGRATION GOES ON AT
# ONCE. Its last pass ended moments ago, and the tick starts one of these an
# hour after the last: a pass that completes inside this wait is the one the
# grant asked for. The first pass's run is over before the runs are counted, or
# its own end would count as the second's.
GC_WENT_ON=""
if [ -n "$GC_STOPPED" ]; then
  read -r code body <<<"$(http POST "$API/api/people/$GC_PERSON/links/$GC_LINK/ask-again" "$APPLY_TOKEN" '{}')"
  before=""
  if gc_settled; then before="$(gc_goes_on)"; fi
  if [ "$code" != "200" ] || ! gc_card '.granted == false and (.stopped // false) == false'; then
    echo "Ask again answered $code: ${body:0:200}; then their link: HTTP $GC_CODE, no password card for the destination"
    fail_at "a person who stopped copying was not asked for their password again"
  elif [[ ! "$before" =~ ^false\ [1-9][0-9]*$ ]]; then
    echo "the held migration, before its person connects again: '${before:-<a pass that did not end, or unread>}' (expected 'false', and the passes it completed)"
    fail_at "the migration a person's stop held was not still held, with its passes over"
  else
    read -r code body <<<"$(gc_put "$GC_APP_PASSWORD")"
    # What the owner asked for again leaves the link with the password. A typed
    # one stayed on it until 2026-12-30, and was asked for thirty days.
    asked="$(gc_asks)"
    i=0
    now="$before"
    while [ "$code" = "200" ] && [ "$i" -lt "$POLLS" ]; do
      now="$(gc_goes_on)"
      [[ "$now" == "true "* ]] && [ "${now#true }" != "${before#false }" ] && break
      sleep "$POLL_SLEEP"
      i=$((i + 1))
    done
    if [[ "$now" == "true "* ]] && [ "${now#true }" != "${before#false }" ]; then
      GC_WENT_ON=1
      echo "asked again on the same link, they connected: the migration is held no longer, and a pass was asked for at once and completed"
      if [ "$asked" != "0" ]; then
        echo "and their link, right after that password: it asks for ${asked:-<unread>} account(s) (expected 0)"
        fail_at "a person's link asked again for the password they had just given"
      fi
    else
      echo "after the password on the link that asked again (HTTP $code: ${body:0:200}), held no longer / passes completed: '${now:-<unread>}' after $((i * POLL_SLEEP))s (before: '${before}')"
      fail_at "a person who connected again did not get their migration going at once"
    fi
  fi
fi

# 7. THE PASSWORD STOPS WORKING BY ITSELF, AND THE SAME LINK ASKS AGAIN BY ITSELF.
# A pass speaks to the destination only when it has something to write, so the
# source gets an event first. The password is taken back before *Sync now*.
if [ -n "$GC_WENT_ON" ] && gc_settled; then
  out="$(gc_put_event "Put here by smoke-managed.sh to be copied once its person connected again, and removed by the same run.")"
  taken="$(gc_take_app_password_back)"
  [ "$taken" != "200" ] || GC_APP_PASSWORD=""
  read -r code body <<<"$(http POST "$API/api/migrations/$GC_MAPPING/sync" "$APPLY_TOKEN" '{"type":"delta"}')"
  [ "$taken" != "200" ] || to_fail_on_purpose "$body"
  i=0
  state=""
  while [ "$taken" = "200" ] && [ "$code" = "202" ] && [ "$i" -lt "$POLLS" ]; do
    state="$(q "SELECT s.state || ' ' || coalesce(s.last_error_category, '-') || ' ' || coalesce(s.failed_side, '-') FROM migration_status s WHERE s.mapping_id = '${GC_MAPPING}' AND s.domain = 'calendar'")"
    [[ "$state" == "failed "* ]] && break
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  if [ "$state" != "failed auth_expired target" ]; then
    echo "the event in the source answered ${out##*$'\n'}, taking the app password back ${taken}, Sync now ${code}; the pass then says '${state:-<unread>}' after $((i * POLL_SLEEP))s (expected 'failed auth_expired target')"
    fail_at "a pass that a destination no longer lets in did not say that the sign-in there had ended"
  elif ! gc_card '.granted == true and .again == true and .ended == true' || [ "$(gc_asks)" != "1" ]; then
    echo "their link, once the password had stopped working: HTTP $GC_CODE, and it asks for $(gc_asks) account(s) (expected 1, the destination, as one that ended)"
    fail_at "a person's link did not ask again by itself for an account whose password stopped working"
  else
    echo "the destination's password stopped working: the pass says the sign-in ended there, and the same link asks again by itself"
    read -r code body <<<"$(gc_put "$TARGET_DAV_PASSWORD")"
    # Asked at once, while the pass with it has yet to run: until 2026-12-30 the
    # link went on asking for the password it had just been given until that pass
    # had ended.
    asked="$(gc_asks)"
    i=0
    copied=""
    while [ "$code" = "200" ] && [ "$i" -lt "$POLLS" ]; do
      copied="$(q "SELECT count(*) FROM item WHERE ${GC_OURS} AND mapping_id = '${GC_MAPPING}' AND status = 'copied' AND ${HREF_EXPR} LIKE '%${GC_EVENT}.ics'")"
      [ "$copied" = "1" ] && break
      sleep "$POLL_SLEEP"
      i=$((i + 1))
    done
    if [ "$asked" != "0" ] || [ "$(gc_asks)" != "0" ]; then
      echo "after a password that works (HTTP $code: ${body:0:200}): the link asked for ${asked:-<unread>} account(s) at once, and for $(gc_asks) after $((i * POLL_SLEEP))s (expected 0 and 0)"
      fail_at "a person's link asked again for the password they had just given"
    elif [ "$copied" = "1" ]; then
      echo "they typed one that works: the link asked nothing any more from that moment, and what was waiting is copied"
    else
      echo "after a password that works (HTTP $code: ${body:0:200}): copies of the event '${copied:-<unread>}' after $((i * POLL_SLEEP))s (expected 1)"
      fail_at "what waited for a person's new password was not copied once they gave it"
    fi
  fi
elif [ -n "$GC_WENT_ON" ]; then
  fail_at "the passes of the person's migrations did not end, so their password was not taken back"
fi

# THE TAKE-BACK, whatever happened above: the copies first, then the rows.
if gc_take_back; then
  echo "the copies the passes made, the two migrations, the destination and the person are taken back"
else
  fail_at "the grant-that-copies section could not take back what it added"
fi

# ---------- an account its owner reconnects, and what was failing on it carries on (workplan 0094 T5) ----------
#
# A connection that stops is what an owner meets most. Google ends a sign-in
# after about seven days while its application is in testing, and a password is
# changed at its provider. *Accounts* then says which migration failed on that
# account and why, and *Reconnect* or *Replace credentials* is the remedy: the
# page promises that the migration then carries on from where it stopped (since
# 2026-11-15). The promise had tests with the server replaced. Nothing had
# pressed it on a running stack, and nothing had read that list there.
#
#  1. the owner saves an account at the demo Nextcloud, with an app password this
#     run makes there, and a migration of the demo calendar into it; its first
#     pass completes;
#  2. THE PASSWORD STOPS WORKING. The run takes it back at the Nextcloud and puts
#     an event of its own in the source, so that the next pass has something to
#     write. The pass says that the sign-in ended, on the destination's side, and
#     *Accounts* says it of that account, for that migration, and of no other;
#  3. THE OWNER REPORTS IT (workplan 0130), as anybody is asked to when something
#     goes wrong: *Report a problem* under the failure, with a picture of the
#     screen as large as the form takes. It goes by mail, and no gate had ever
#     sent one. The mail that reaches support holds their words, every line of
#     facts the form showed them first, their own address to answer to, and the
#     picture as it was;
#  4. THE OWNER REPLACES IT with one that works, tried against that server. The
#     answer names the migration as carrying on, *Accounts* says no more that a
#     sign-in ended, and the event is copied. (Whether the line goes at that
#     moment or once the pass with it is over is held by the route's own test:
#     the answer comes after the account is measured, and the pass may be done.)
#
# It borrows the helpers of the section above, under a name of its own: what is
# taken back, first and after, is what stands under GC_PREFIX.
note "an account its owner reconnects, and what was failing on it carries on (0094 T5)"
GC_NAME="Smoke run: an account reconnected"
GC_PREFIX="gate: account reconnected"
GC_APP_PASSWORD=""
GC_EVENT="openmig-gate-journey-$(date -u +%Y%m%d-%H%M%S)-$$-owner"
GC_OURS="tenant_id = '${APPLY_TENANT}' AND mapping_id IN (SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%')"
RC_ACCOUNT=""
RC_MAPPING=""
RC_WORDS="Smoke report ${SMOKE_MAIL_RUN}"
# As large as the form takes: MAX_SCREENSHOT_BYTES, apps/api/src/problem-report.ts.
RC_PICTURE_BYTES="${RC_PICTURE_BYTES:-5242880}"

# rc_values <password> — what the owner types for this account, as JSON. The
# password reaches jq in its environment, never as an argument.
rc_values() {
  RC_TYPED="$1" jq -nc --arg u "$TARGET_DAV_USER" --arg url "$GC_NC_URL" '{url:$url, username:$u, password:$ENV.RC_TYPED}'
}

# rc_send <method> <path under /api/> — "<code> <body>", as the owner, of the body
# on its standard input: a password on it is on no command line either.
rc_send() {
  local out
  out="$(curl -sS -X "$1" -H "Authorization: Bearer $APPLY_TOKEN" -H 'Content-Type: application/json' --data-binary @- -w '\n%{http_code}' \
    "$API/api/$2")"
  printf '%s %s\n' "${out##*$'\n'}" "${out%$'\n'*}"
}

# rc_accounts_say — "<n> <m>": how many times *Accounts* says of this section's
# account that the sign-in ended for its migration, and how many times it says so
# of any account at all. "?" when the list could not be read.
rc_accounts_say() {
  local code body
  read -r code body <<<"$(http GET "$API/api/connections" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "?"; return 0; }
  jq -r --arg id "$RC_ACCOUNT" --arg m "$RC_MAPPING" \
    '[.connections[] | {id, n: ([.standingFailures[]? | select(.mappingId == $m and .category == "auth_expired")] | length)}]
     | "\(map(select(.id == $id) | .n) | add // 0) \(map(.n) | add // 0)"' <<<"$body" 2>/dev/null || echo "?"
}

# rc_report <folder> — *Report a problem*, pressed on this migration's page under
# its failure, and the mail it became. 0 when that mail holds all it should;
# otherwise it says what is missing. It goes through the web app's own server,
# which is what a browser talks to: that one refused a picture over 1 MB until
# 2026-09-28 (scripts/a-screenshot-the-front-door-lets-through.unit.test.ts).
rc_report() {
  local dir="$1" page="/mappings/${RC_MAPPING}" who ref code body out id part line wrong=0
  # Who is signed in, as the app says it. On the real stack that is a person this
  # run made, and never the demo owner whose address APPLY_EMAIL is.
  read -r code body <<<"$(http GET "$API/api/me" "$APPLY_TOKEN")"
  who="$(jq -r '.email // empty' <<<"$body" 2>/dev/null)"
  [ -n "$who" ] || { echo "the app does not say who is signed in: it answered ${code}"; return 1; }
  ref="$(q "SELECT last_error_reference FROM migration_status WHERE mapping_id = '${RC_MAPPING}' AND domain = 'calendar'")"

  # The facts, as the form shows them before anything is sent.
  read -r code body <<<"$(http GET "$WEB/api/problem-reports/preview?page=${page}&reference=${ref}&category=auth_expired" "$APPLY_TOKEN")"
  jq -r '.lines[]?' <<<"$body" >"$dir/facts" 2>/dev/null
  if ! grep -qxF "Reference match: the current failure of calendar on migration ${RC_MAPPING}" "$dir/facts"; then
    echo "the form's facts were answered $code, and do not name the failure on its page: ${body:0:300}"
    return 1
  fi

  # A picture is known by its first eight bytes. The rest of this one is noise.
  { printf '\211PNG\r\n\032\n' && head -c "$((RC_PICTURE_BYTES - 8))" /dev/urandom; } >"$dir/picture"
  base64 <"$dir/picture" | tr -d '\n' >"$dir/picture.b64"
  out="$(jq -nc --arg d "$RC_WORDS" --arg p "$page" --arg r "$ref" --rawfile s "$dir/picture.b64" \
    '{description:$d, page:$p, reference:$r, category:"auth_expired", screenshot:{data:$s}}' |
    curl -sS -X POST -H "Authorization: Bearer $APPLY_TOKEN" -H 'Content-Type: application/json' --data-binary @- -w '\n%{http_code}' \
      "$WEB/api/problem-reports")"
  if [ "${out##*$'\n'}" != "201" ]; then
    echo "the report was answered ${out##*$'\n'}: ${out:0:300}"
    return 1
  fi
  if ! mail_came "\"${RC_WORDS}\"" "${RC_WORDS}"; then
    echo "the report was taken, and no such mail came within 20s: the api container's log says why, at 'a problem report'"
    return 1
  fi

  id="$(curl -fsS --get "${MAILPIT}/api/v1/search" --data-urlencode "query=\"${RC_WORDS}\"" | jq -r '.messages[0].ID // empty')"
  if [ -z "$id" ] || ! curl -fsS "${MAILPIT}/api/v1/message/${id}" >"$dir/mail"; then
    echo "that mail came, and could not be read"
    return 1
  fi
  jq -r '.Text // empty' "$dir/mail" | tr -d '\r' >"$dir/text"
  while IFS= read -r line; do
    grep -qxF -- "$line" "$dir/text" || { echo "the mail leaves out a line the form showed: ${line}"; wrong=1; }
  done <"$dir/facts"
  jq -e --arg who "$who" '[.ReplyTo[]?.Address] == [$who]' >/dev/null "$dir/mail" ||
    { echo "an answer to that mail would not go to who reported it"; wrong=1; }
  jq -e --arg who "$who" '[.To[]?.Address] | length > 0 and index($who) == null' >/dev/null "$dir/mail" ||
    { echo "that mail went to who reported it, or to nobody"; wrong=1; }
  part="$(jq -r '[.Attachments[]? | select(.ContentType == "image/png")] | if length == 1 then .[0].PartID else empty end' "$dir/mail")"
  if [ -z "$part" ] || ! curl -fsS -o "$dir/arrived" "${MAILPIT}/api/v1/message/${id}/part/${part}" || ! cmp -s "$dir/picture" "$dir/arrived"; then
    echo "the picture of ${RC_PICTURE_BYTES} bytes did not arrive as it was"
    wrong=1
  fi
  # This one mail goes again, for its size. By its id, which is not empty here:
  # the catcher deletes everything it holds when it is handed none.
  jq -nc --arg id "$id" '{IDs:[$id]}' |
    curl -fsS -o /dev/null -X DELETE -H 'Content-Type: application/json' --data-binary @- "${MAILPIT}/api/v1/messages" ||
    { echo "that mail could not be taken back"; wrong=1; }
  return "$wrong"
}

if ! gc_take_back; then
  fail_at "an earlier run's reconnected account could not be taken back"
fi

# 1. THE OWNER'S ACCOUNT, AND A MIGRATION INTO IT.
GC_APP_PASSWORD="$(gc_app_password)"
if [ -z "$GC_APP_PASSWORD" ]; then
  fail_at "the demo Nextcloud made no app password for the owner's account"
else
  read -r code body <<<"$(rc_values "$GC_APP_PASSWORD" |
    jq -c --arg name "$GC_PREFIX (destination)" '{role:"target", type:"nextcloud", displayName:$name, values:.}' |
    rc_send POST connections)"
  RC_ACCOUNT="$(jq -r '.id // empty' <<<"$body" 2>/dev/null)"
  if [ "$code" != "201" ] || [ -z "$RC_ACCOUNT" ]; then
    echo "saving the owner's account answered $code: ${body:0:250}"
    fail_at "the owner's account at the demo Nextcloud could not be saved"
    RC_ACCOUNT=""
  fi
fi
if [ -n "$RC_ACCOUNT" ]; then
  RC_MAPPING="$(gc_migration "$(jq -nc --arg url "$GC_NC_URL" --arg t "$RC_ACCOUNT" --arg tu "$TARGET_DAV_USER" --arg n "$GC_PREFIX (migration)" \
    '{name:$n, sourceType:"caldav",
      sourceConfig:{url:$url, username:"tenant-b-source", password:"tenant_b_source_pw"},
      targetType:"nextcloud", targetConnectionId:$t, targetConfig:{url:$url, username:$tu, password:""},
      syncConfig:{domains:["calendar"]}}')")"
  [ -n "$RC_MAPPING" ] || fail_at "the migration into the owner's account could not be made"
fi
RC_COPIED=""
if [ -n "$RC_MAPPING" ]; then
  read -r code body <<<"$(http POST "$API/api/migrations/$RC_MAPPING/start" "$APPLY_TOKEN" '{}')"
  i=0
  state=""
  while [ "$code" = "200" ] && [ "$i" -lt "$POLLS" ]; do
    state="$(q "SELECT m.status || ' ' || coalesce((SELECT s.state FROM migration_status s WHERE s.mapping_id = m.id AND s.domain = 'calendar'), 'none') FROM mailbox_mapping m WHERE m.id = '${RC_MAPPING}'")"
    case "$state" in "active completed" | *" failed") break ;; esac
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  if [ "$state" = "active completed" ]; then
    RC_COPIED=1
    echo "the owner's account is saved, and the first pass of a migration into it completed"
  else
    echo "starting the migration answered $code: ${body:0:200}; then '${state:-<unread>}' (expected 'active completed')"
    fail_at "the first pass into the owner's account did not complete"
  fi
fi

# 2. THE PASSWORD STOPS WORKING, AND ACCOUNTS SAYS SO.
RC_ENDED=""
if [ -n "$RC_COPIED" ] && gc_settled; then
  out="$(gc_put_event "Put here by smoke-managed.sh to be copied once its owner reconnected the account, and removed by the same run.")"
  taken="$(gc_take_app_password_back)"
  [ "$taken" != "200" ] || GC_APP_PASSWORD=""
  read -r code body <<<"$(http POST "$API/api/migrations/$RC_MAPPING/sync" "$APPLY_TOKEN" '{"type":"delta"}')"
  [ "$taken" != "200" ] || to_fail_on_purpose "$body"
  i=0
  state=""
  while [ "$taken" = "200" ] && [ "$code" = "202" ] && [ "$i" -lt "$POLLS" ]; do
    state="$(q "SELECT s.state || ' ' || coalesce(s.last_error_category, '-') || ' ' || coalesce(s.failed_side, '-') FROM migration_status s WHERE s.mapping_id = '${RC_MAPPING}' AND s.domain = 'calendar'")"
    [[ "$state" == "failed "* ]] && break
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  said="$(rc_accounts_say)"
  if [ "$state" != "failed auth_expired target" ]; then
    echo "the event in the source answered ${out##*$'\n'}, taking the app password back ${taken}, Sync now ${code}; the pass then says '${state:-<unread>}' after $((i * POLL_SLEEP))s (expected 'failed auth_expired target')"
    fail_at "a pass that the owner's account no longer lets in did not say that the sign-in there had ended"
  elif [ "$said" != "1 1" ]; then
    echo "Accounts says of that account, and of all accounts, that the sign-in ended for this migration: '${said}' time(s) (expected '1 1')"
    fail_at "Accounts did not say which account's sign-in had ended"
  else
    RC_ENDED=1
    echo "the account's password stopped working: the pass says the sign-in ended there, and Accounts says it of that account and of no other"
  fi
elif [ -n "$RC_COPIED" ]; then
  fail_at "the passes into the owner's account did not end, so its password was not taken back"
fi

# 3. THE OWNER REPORTS IT, WITH A PICTURE.
if [ -n "$RC_ENDED" ]; then
  RC_DIR="$(mktemp -d)"
  if rc_report "$RC_DIR"; then
    echo "the owner reported it from that page with a picture of ${RC_PICTURE_BYTES} bytes: support has their words, every fact the form showed, an address to answer to, and the picture as it was"
  else
    fail_at "a problem that somebody reported did not reach support as they sent it"
  fi
  rm -f "$RC_DIR"/{facts,picture,picture.b64,mail,text,arrived}
  rmdir "$RC_DIR"
fi

# 4. THE OWNER REPLACES IT, AND THE MIGRATION CARRIES ON.
if [ -n "$RC_ENDED" ]; then
  read -r code body <<<"$(rc_values "$TARGET_DAV_PASSWORD" | jq -c '{values:.}' | rc_send PUT "connections/$RC_ACCOUNT/credentials")"
  said="$(rc_accounts_say)"
  if [ "$code" != "200" ] || ! jq -e --arg m "$RC_MAPPING" '.rotated == true and ([.resumed[]? | select(.mappingId == $m)] | length) == 1' >/dev/null 2>&1 <<<"$body"; then
    echo "replacing the account's password answered $code: $(jq -c '{ok, rotated, resumed, notResumed, error}' <<<"$body" 2>/dev/null || echo "${body:0:200}")"
    fail_at "an account that was reconnected did not carry its migration on"
  else
    i=0
    copied=""
    while [ "$i" -lt "$POLLS" ]; do
      copied="$(q "SELECT count(*) FROM item WHERE ${GC_OURS} AND mapping_id = '${RC_MAPPING}' AND status = 'copied' AND ${HREF_EXPR} LIKE '%${GC_EVENT}.ics'")"
      [ "$copied" = "1" ] && break
      sleep "$POLL_SLEEP"
      i=$((i + 1))
    done
    if [ "$said" != "0 0" ]; then
      echo "after the new password, Accounts says '${said}' time(s) that the sign-in ended for this migration (expected '0 0')"
      fail_at "Accounts went on saying that a sign-in had ended after the account was reconnected"
    elif [ "$copied" = "1" ]; then
      echo "the owner replaced it: Accounts says no more that a sign-in ended, the migration carried on, and what was waiting is copied"
    else
      echo "after the new password: copies of the event '${copied:-<unread>}' after $((i * POLL_SLEEP))s (expected 1)"
      fail_at "what waited for the owner's new password was not copied once the account was reconnected"
    fi
  fi
fi

# THE TAKE-BACK, whatever happened above.
if gc_take_back; then
  echo "the copies the passes made, the migration, the account and the event are taken back"
else
  fail_at "the section of the reconnected account could not take back what it added"
fi

# ---------- a new account that fills up after the first copy, and has room again (workplan 0110) ----------
#
# The new account is on a smaller plan than the old one was. The copying goes
# well for weeks, and one day nothing fits there any more. Until 2026-12-30 each
# new item then failed by itself, the pass read as finished, and no mail said why.
# Nothing had filled an account up on a running stack.
#
#  1. two accounts of this run's own at the demo Nextcloud, an old one with a
#     letter in it and a new one, and a migration of the one into the other. Its
#     first pass copies the letter;
#  2. THE ACCOUNT FILLS UP. Its quota is set to nothing, and two letters come in at
#     the old one. Five passes meet it, and each says that the new account has no
#     room left. *Accounts* says it of that account and of no other, and the
#     owners got one mail of it, not three. By then both letters have had their
#     five tries and wait for somebody to decide, and a fourth, which came in with
#     the last pass, is still being tried: the migration's page lists the three so;
#  3. THE OWNER WANTS TO FINISH, and has to decide first: *Finish* is refused while
#     something waits. They leave one of the two behind, on that page;
#  4. SOMEBODY MAKES ROOM THERE, and decides nothing here. The next pass copies the
#     letter that was still being tried, and the pass after it the one that waited,
#     both as they were. The one left behind stays behind, nothing waits any more,
#     and *Accounts* says nothing of it;
#  5. THE CHECK LEAVES IT OUT, as the page said when it was left behind: it passes
#     over the three that arrived. Then the owner finishes the migration, by the
#     button that ends a whole one, which this gate had never pressed. It holds no
#     place any more. Its owners get a mail, which says that the report names what
#     was not copied and says why; the report names the letter that was left
#     behind, with the reason. What comes in at the old account after that is not
#     copied.
#
# It borrows the helpers of the two sections above, under a name of its own.
# Accounts of its own, so that no other migration reads or writes them. All that
# is in them goes with them when this run removes them, and an earlier run's too.
note "a new account that fills up after the first copy, and has room again (0110)"
GC_PREFIX="gate: full account"
GC_OURS="tenant_id = '${APPLY_TENANT}' AND mapping_id IN (SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%')"
FU_TAG="openmig-gate-full-"
FU_RUN="${FU_TAG}$(date -u +%Y%m%d-%H%M%S)-$$"
FU_OLD="${FU_RUN}-old"
FU_NEW="${FU_RUN}-new"
FU_NEXTCLOUD="${NEXTCLOUD_CONTAINER:-${COMPOSE_PROJECT}-nextcloud}"
FU_PASSWORD="$(head -c 24 /dev/urandom | base64 | tr -d '/+=\n')-Aa1"
FU_MAPPING=""
FU_ACCOUNT=""
FU_STATE=""

# fu_occ <arguments> — that Nextcloud's own administration, in its container. The
# password of a new account reaches it in the environment, never as an argument.
fu_occ() {
  OC_PASS="$FU_PASSWORD" docker exec -e OC_PASS -u www-data "$FU_NEXTCLOUD" php /var/www/html/occ "$@"
}

# fu_letter <n> — what that letter says.
fu_letter() { printf 'Letter %s of %s' "$1" "$FU_RUN"; }

# fu_dav <account> <method> <path in it> [curl's own arguments] — what that
# account answered, its body and then the code on a line of its own.
fu_dav() {
  local account="$1" method="$2" path="$3"
  shift 3
  printf 'user = "%s:%s"\n' "$account" "$FU_PASSWORD" |
    curl -sS -m 30 -K - -X "$method" "$@" -w '\n%{http_code}' "${NC}/remote.php/dav/files/${account}/${path}"
}

# fu_put <n> — that letter, put in the old account: the code that answered.
fu_put() {
  local out
  out="$(fu_dav "$FU_OLD" PUT "letters/letter-$1.txt" -H 'Content-Type: text/plain' --data-binary "$(fu_letter "$1")")"
  echo "${out##*$'\n'}"
}

# fu_has <n> — "there" when the new account holds that letter as it was,
# "missing" when it holds none, and otherwise what it answered.
fu_has() {
  local out
  out="$(fu_dav "$FU_NEW" GET "letter-$1.txt")"
  case "$out" in
    "$(fu_letter "$1")"$'\n'200) echo "there" ;;
    *$'\n'404) echo "missing" ;;
    *) echo "something else (${out##*$'\n'})" ;;
  esac
}

# fu_pass [full] — one pass over it, from *Sync now* to its end. What the data
# type's row says afterwards is in FU_STATE. Never in a subshell: with `full` the
# job check is told that this one is to fail.
fu_pass() {
  local code body ref i=0 ended=""
  read -r code body <<<"$(http POST "$API/api/migrations/$FU_MAPPING/sync" "$APPLY_TOKEN" '{"type":"delta"}')"
  ref="$(jq -r '.runId // empty' <<<"$body" 2>/dev/null)"
  if [ "$code" != "202" ] || [ -z "$ref" ]; then
    FU_STATE="no pass: Sync now answered ${code}: ${body:0:200}"
    return 0
  fi
  [ "${1:-}" != "full" ] || to_fail_on_purpose "$body"
  while [ -z "$ended" ] && [ "$i" -lt "$POLLS" ]; do
    sleep "$POLL_SLEEP"
    i=$((i + 1))
    ended="$(q "SELECT status FROM run WHERE mapping_id = '${FU_MAPPING}' AND orchestrator_ref = '${ref}' AND finished_at IS NOT NULL")"
  done
  if [ -z "$ended" ]; then
    FU_STATE="a pass that was not over after $((i * POLL_SLEEP))s"
    return 0
  fi
  FU_STATE="$(q "SELECT s.state || ' ' || coalesce(s.last_error_category, '-') || ' ' || coalesce(s.failed_side, '-') FROM migration_status s WHERE s.mapping_id = '${FU_MAPPING}' AND s.domain = 'file'")"
}

# fu_accounts_say — "<n> <m>": how many times *Accounts* says of this account that
# it is full for this migration, and how many times it says so of any account.
fu_accounts_say() {
  local code body
  read -r code body <<<"$(http GET "$API/api/connections" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "?"; return 0; }
  jq -r --arg id "$FU_ACCOUNT" --arg m "$FU_MAPPING" \
    '[.connections[] | {id, n: ([.standingFailures[]? | select(.mappingId == $m and .category == "target_full")] | length)}]
     | "\(map(select(.id == $id) | .n) | add // 0) \(map(.n) | add // 0)"' <<<"$body" 2>/dev/null || echo "?"
}

# fu_mails — how many mails the catcher holds that say this migration keeps
# failing. A mail names the migration, and its name is this run's own.
fu_mails() {
  curl -fsS --get "${MAILPIT}/api/v1/search" --data-urlencode "query=\"${FU_RUN}\"" |
    jq -r '[.messages[]? | select(.Subject | test("(keeps failing|blijft mislukken)$"))] | length' 2>/dev/null || echo "?"
}

# fu_page — what the migration's page lists as not copied for want of room: the
# letters that wait for somebody to decide, a bar, and those still being tried.
fu_page() {
  local code body
  read -r code body <<<"$(http GET "$API/api/migrations/$FU_MAPPING/failures" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "?"; return 0; }
  jq -r --arg m "$FU_MAPPING" '.[$m] | [.needsDecision, .retrying]
    | map([.[] | select(.category == "target_full") | .displayName] | sort | join(" ")) | join("|")' <<<"$body" 2>/dev/null || echo "?"
}

# fu_leave_behind <n> — the code that answered *Migrate without it* on that letter,
# pressed by the handle the page has for it.
fu_leave_behind() {
  local code body hash
  read -r code body <<<"$(http GET "$API/api/migrations/$FU_MAPPING/failures" "$APPLY_TOKEN")"
  hash="$(jq -r --arg m "$FU_MAPPING" --arg name "letter-$1.txt" \
    '.[$m].needsDecision[] | select(.displayName == $name) | .naturalKeyHash' <<<"$body" 2>/dev/null)"
  [ -n "$hash" ] || { echo "nothing: the page, answered ${code}, has no such letter to decide about"; return 0; }
  read -r code _ <<<"$(http POST "$API/api/migrations/$FU_MAPPING/failures/$hash/accept" "$APPLY_TOKEN" '{}')"
  echo "$code"
}

# fu_check [what it counted, as jq] — how the check of this migration ends: whether
# it passed, and how many files it counted in the old account, or what the caller
# asks for instead; or what it said if it did not end.
fu_check() {
  local code body i=0 state=""
  read -r code body <<<"$(http POST "$API/api/migrations/$FU_MAPPING/verify/start" "$APPLY_TOKEN" '{}')"
  case "$code" in 200 | 202) ;; *) echo "no check: it answered ${code}"; return 0 ;; esac
  while [ "$state" != "done" ] && [ "$state" != "failed" ] && [ "$i" -lt "$POLLS" ]; do
    sleep "$POLL_SLEEP"
    i=$((i + 1))
    read -r code body <<<"$(http GET "$API/api/migrations/$FU_MAPPING/verify/report" "$APPLY_TOKEN")"
    state="$(jq -r '.state // empty' <<<"$body" 2>/dev/null)"
  done
  [ "$state" = "done" ] || { echo "a check that ended as '${state:-unread}' after $((i * POLL_SLEEP))s"; return 0; }
  jq -r --arg m "$FU_MAPPING" '.report[$m] | (if .canProceedToCutover then "passed" else "did not pass" end) + " " + ('"${1:-.files.sourceCount | tostring}"')' <<<"$body" 2>/dev/null || echo "?"
}

# fu_finish — what *Finish* answered: its code, and what it did or why it did not.
fu_finish() {
  local code body
  read -r code body <<<"$(http POST "$API/api/migrations/$FU_MAPPING/finish" "$APPLY_TOKEN" '{}')"
  echo "${code} $(jq -r 'if .alreadyDone then "already" else (.action // .code // "?") end' <<<"$body" 2>/dev/null || echo "?")"
}

# fu_report — what the migration's report says of it: its state, its verdict, and
# each reason something was not copied for, with how many, and the items it names.
fu_report() {
  local code body
  read -r code body <<<"$(http GET "$API/api/migrations/$FU_MAPPING/completion-report" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "?"; return 0; }
  jq -r '.report | "\(.lifecycle) \(.verdict)" +
    ([.notCopied[]? | " \(.category) \(.count) \([.items[].name] | join(" "))"] | join(""))' <<<"$body" 2>/dev/null || echo "?"
}

# fu_finished_mail — what the mail that says it is finished says of what was not
# copied: how many items, or "no mail" when none came within 20s.
fu_finished_mail() {
  local id
  mail_came "\"${FU_RUN}\"" "is (finished|afgerond)$" || { echo "no mail"; return 0; }
  id="$(curl -fsS --get "${MAILPIT}/api/v1/search" --data-urlencode "query=\"${FU_RUN}\"" |
    jq -r '[.messages[]? | select(.Subject | test("is (finished|afgerond)$"))][0].ID // empty' 2>/dev/null)"
  curl -fsS "${MAILPIT}/api/v1/message/${id}" |
    jq -r '(.Text // "") | capture("(?<n>[0-9]+) items? (was|were|is|zijn) (not copied|niet gekopieerd)[.]").n // "none"' 2>/dev/null || echo "none"
}

# fu_take_back — this section's rows by their names, and then its accounts at the
# demo Nextcloud, with all that is in them. A migration that was finished is not
# paused first: nothing brings it back from there, and it copies nothing.
fu_take_back() {
  local id code out
  for id in $(q "SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%' AND status <> 'paused' AND status <> 'done'"); do
    read -r code _ <<<"$(http PUT "$API/api/migrations/$id" "$APPLY_TOKEN" '{"status":"paused"}')"
    case "$code" in 200) ;; *) echo "pausing migration $id answered $code"; return 1 ;; esac
  done
  gc_settled || { echo "a pass of this section's migration is still running or queued"; return 1; }
  for id in $(q "SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%'"); do
    read -r code _ <<<"$(http DELETE "$API/api/migrations/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back migration $id answered $code"; return 1 ;; esac
  done
  for id in $(q "SELECT id FROM connection WHERE tenant_id = '${APPLY_TENANT}' AND display_name LIKE '${GC_PREFIX}%'"); do
    read -r code _ <<<"$(http DELETE "$API/api/connections/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back connection $id answered $code"; return 1 ;; esac
  done
  if ! out="$(fu_occ user:list --output=json 2>/dev/null)" || ! jq -e 'type == "object"' >/dev/null 2>&1 <<<"$out"; then
    echo "the demo Nextcloud did not list its accounts"
    return 1
  fi
  while IFS= read -r id; do
    [ -n "$id" ] || continue
    fu_occ user:delete "$id" >/dev/null 2>&1 || { echo "removing the account $id at the demo Nextcloud failed"; return 1; }
  done < <(jq -r --arg tag "$FU_TAG" 'keys[] | select(startswith($tag))' <<<"$out")
  return 0
}

if ! fu_take_back; then
  fail_at "an earlier run's full account could not be taken back"
fi

# 1. TWO ACCOUNTS OF THIS RUN'S OWN, AND THE MIGRATION FROM ONE TO THE OTHER.
FU_COPIED=""
if ! fu_occ user:add --password-from-env "$FU_OLD" >/dev/null 2>&1 || ! fu_occ user:add --password-from-env "$FU_NEW" >/dev/null 2>&1; then
  fail_at "the demo Nextcloud made no accounts of this run's own"
else
  put="$(fu_dav "$FU_OLD" MKCOL letters)"
  put="${put##*$'\n'} $(fu_put 1)"
  if [ "$put" != "201 201" ]; then
    echo "making a folder in the old account, and putting a letter in it, answered '${put}' (expected '201 201')"
    fail_at "this run's own old account did not take a letter"
  else
    read -r code body <<<"$(FU_TYPED="$FU_PASSWORD" jq -nc --arg u "$FU_NEW" --arg url "$GC_NC_URL" --arg name "$GC_PREFIX (destination)" \
      '{role:"target", type:"nextcloud", displayName:$name, values:{url:$url, username:$u, password:$ENV.FU_TYPED}}' |
      rc_send POST connections)"
    FU_ACCOUNT="$(jq -r '.id // empty' <<<"$body" 2>/dev/null)"
    if [ "$code" != "201" ] || [ -z "$FU_ACCOUNT" ]; then
      echo "saving the new account answered $code: ${body:0:250}"
      fail_at "this run's own new account could not be saved"
      FU_ACCOUNT=""
    fi
  fi
fi
if [ -n "$FU_ACCOUNT" ]; then
  read -r code body <<<"$(FU_TYPED="$FU_PASSWORD" jq -nc --arg from "${GC_NC_URL}/files/${FU_OLD}/letters/" --arg url "$GC_NC_URL" \
    --arg o "$FU_OLD" --arg t "$FU_ACCOUNT" --arg u "$FU_NEW" --arg n "$GC_PREFIX $FU_RUN" \
    '{name:$n, sourceType:"webdav", sourceConfig:{url:$from, username:$o, password:$ENV.FU_TYPED},
      targetType:"nextcloud", targetConnectionId:$t, targetConfig:{url:$url, username:$u, password:""},
      syncConfig:{domains:["file"]}}' | rc_send POST migrations)"
  FU_MAPPING="$(jq -r 'select(.status == "paused") | .id // empty' <<<"$body" 2>/dev/null)"
  if [ "$code" != "201" ] || [ -z "$FU_MAPPING" ]; then
    echo "making the migration answered $code: ${body:0:300}"
    fail_at "the migration into the new account could not be made"
    FU_MAPPING=""
  fi
fi
if [ -n "$FU_MAPPING" ]; then
  read -r code body <<<"$(http POST "$API/api/migrations/$FU_MAPPING/start" "$APPLY_TOKEN" '{}')"
  i=0
  state=""
  while [ "$code" = "200" ] && [ "$i" -lt "$POLLS" ]; do
    state="$(q "SELECT m.status || ' ' || coalesce((SELECT s.state FROM migration_status s WHERE s.mapping_id = m.id AND s.domain = 'file'), 'none') FROM mailbox_mapping m WHERE m.id = '${FU_MAPPING}'")"
    case "$state" in "active completed" | *" failed") break ;; esac
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  if [ "$state" = "active completed" ] && [ "$(fu_has 1)" = "there" ]; then
    FU_COPIED=1
    echo "two accounts of this run's own, and the new one has the old one's first letter"
  else
    echo "starting the migration answered $code: ${body:0:200}; then '${state:-<unread>}' (expected 'active completed', and the letter in the new account)"
    fail_at "the first pass into this run's own new account did not complete"
  fi
fi

# 2. IT FILLS UP, AND THE OWNERS ARE TOLD ONCE.
FU_TOLD=""
if [ -n "$FU_COPIED" ] && gc_settled; then
  if ! fu_occ user:setting "$FU_NEW" files quota "0 B" >/dev/null 2>&1; then
    fail_at "the demo Nextcloud did not set the quota of this run's own new account"
  else
    put="$(fu_put 2) $(fu_put 3)"
    met=""
    for i in 1 2 3 4 5; do
      [ "$i" != 5 ] || put="${put} $(fu_put 4)"
      fu_pass full
      met="${met}${met:+, }${FU_STATE}"
      [ "$FU_STATE" = "failed target_full target" ] || break
    done
    said="$(fu_accounts_say)"
    listed="$(fu_page)"
    if [ "$put" != "201 201 201" ] || [ "$met" != "failed target_full target, failed target_full target, failed target_full target, failed target_full target, failed target_full target" ]; then
      echo "putting three letters in the old account answered '${put}'; the passes then say '${met}' (expected 'failed target_full target', five times)"
      fail_at "a pass into an account with no room left did not say so"
    elif [ "$said" != "1 1" ]; then
      echo "Accounts says of the new account, and of all accounts, that it is full for this migration: '${said}' time(s) (expected '1 1')"
      fail_at "Accounts did not say which account was full"
    elif ! mail_came "\"${FU_RUN}\"" "(keeps failing|blijft mislukken)$"; then
      echo "five passes met a full account, and no mail about it came within 20s: the worker's log says why, at '[needs-you]'"
      fail_at "nobody was told that the new account was full"
    elif [ "$(fu_mails)" != "1" ]; then
      echo "mails about it: $(fu_mails) (expected 1)"
      fail_at "a full account was told more than once"
    elif [ "$listed" != "letter-2.txt letter-3.txt|letter-4.txt" ]; then
      echo "the migration's page lists as waiting for somebody, and as still being tried: '${listed}' (expected 'letter-2.txt letter-3.txt|letter-4.txt')"
      fail_at "the migration's page did not list what found no room in the new account"
    else
      FU_TOLD=1
      echo "the new account filled up: each pass says so, Accounts says it of that account and of no other, its owners got one mail of it, and the page lists what waits"
    fi
  fi
elif [ -n "$FU_COPIED" ]; then
  fail_at "the passes into this run's own new account did not end, so it was not filled up"
fi

# 3. FINISH IS REFUSED WHILE THEY WAIT, AND THE OWNER LEAVES ONE BEHIND, ON THAT PAGE.
FU_LEFT=""
if [ -n "$FU_TOLD" ]; then
  refused="$(fu_finish)"
  code="$(fu_leave_behind 3)"
  listed="$(fu_page)"
  if [ "$refused" != "409 unresolved_failures" ]; then
    echo "Finish, while two letters wait for somebody to decide, answered '${refused}' (expected '409 unresolved_failures')"
    fail_at "a migration could be finished over what waits for a decision"
  elif [ "$code" = "200" ] && [ "$listed" = "letter-2.txt|letter-4.txt" ]; then
    FU_LEFT=1
    echo "Finish is refused while two letters wait; the owner left one of the two behind, and the page lists the other alone as waiting"
  else
    echo "leaving a letter behind answered ${code}; the page then lists '${listed}' (expected 200, 'letter-2.txt|letter-4.txt')"
    fail_at "an item could not be left behind on the migration's page"
  fi
fi

# 4. ROOM AGAIN, AND ALL BUT THAT ONE GOES ALONG.
FU_ROOM=""
if [ -n "$FU_LEFT" ]; then
  if ! fu_occ user:setting "$FU_NEW" files quota none >/dev/null 2>&1; then
    fail_at "the demo Nextcloud did not take the quota of this run's own new account away"
  else
    fu_pass
    first="${FU_STATE}, the fourth $(fu_has 4)"
    fu_pass
    second="${FU_STATE}, the second $(fu_has 2), the third $(fu_has 3)"
    said="$(fu_accounts_say)"
    listed="$(fu_page)"
    if [ "$first" != "completed - -, the fourth there" ] || [ "$second" != "completed - -, the second there, the third missing" ]; then
      echo "with room again: '${first}', and then '${second}' (expected 'completed - -, the fourth there', and then 'completed - -, the second there, the third missing')"
      fail_at "what waited for room in the new account did not go along once there was some"
    elif [ "$said" != "0 0" ] || [ "$listed" != "|" ]; then
      echo "with everything copied, Accounts says '${said}' and the page lists '${listed}' (expected '0 0' and '|')"
      fail_at "a new account with room again still reads as full"
    else
      FU_ROOM=1
      echo "with room again the next pass copied what was still being tried, the one after it what had waited, with nobody pressing anything, and the one left behind stayed behind"
    fi
  fi
fi

# 5. CHECKED WITHOUT THE ONE LEFT BEHIND, FINISHED BY ITS BUTTON, MAILED, AND REPORTED.
if [ -n "$FU_ROOM" ]; then
  checked="$(fu_check)"
  pressed="$(fu_finish), and again $(fu_finish)"
  held="$(q "SELECT count(*) FROM path_lifecycle WHERE mapping_id = '${FU_MAPPING}' AND ended_at IS NULL")"
  mailed="$(fu_finished_mail)"
  said="$(fu_report)"
  put="$(fu_put 5)"
  fu_pass
  after="${FU_STATE}, the fifth $(fu_has 5)"
  if [ "$checked" != "passed 3" ]; then
    echo "the check of it: '${checked}' (expected 'passed 3', the three that arrived)"
    fail_at "the check of a migration did not leave out what was left behind"
  elif [ "$pressed" != "200 finish, and again 200 already" ] || [ "$held" != "0" ]; then
    echo "Finish answered '${pressed}', and the places it still holds are '${held}' (expected '200 finish, and again 200 already', and 0)"
    fail_at "a migration with nothing left to decide could not be finished"
  elif [ "$mailed" != "1" ]; then
    echo "the mail that says it is finished says of what was not copied: '${mailed}' (expected 1). The api container's log says why no mail went, at '[finish] ${FU_MAPPING}'"
    fail_at "its owners were not told that the migration is finished, or not that one item was not copied"
  elif [ "$said" != "done complete_with_items_not_copied target_full 1 letter-3.txt" ]; then
    echo "its report says '${said}' (expected 'done complete_with_items_not_copied target_full 1 letter-3.txt')"
    fail_at "the report of a finished migration did not name what was not copied, and why"
  elif [ "$put" != "201" ] || [ "$after" != "completed - -, the fifth missing" ]; then
    echo "a letter put in the old account after the finish answered '${put}'; then '${after}' (expected 201, and 'completed - -, the fifth missing')"
    fail_at "a finished migration went on copying"
  else
    echo "checked without the one left behind, and finished by its button: it holds no place, its owners were told that one item was not copied, the report names it with the reason, and what came in afterwards was not copied"
  fi
fi

# THE TAKE-BACK, whatever happened above.
if fu_take_back; then
  echo "both accounts with all that was in them, and the migration, are taken back"
else
  fail_at "the section of the full account could not take back what it added"
fi

# ---------- what is moved and what is deleted in the old account after it was copied (workplan 0179 T11; ADR-0024, ADR-0030) ----------
#
# People go on tidying an old account while Ownpace copies it. A file they move
# there is copied to its new place, and its first copy stays where it was. A file
# they delete there stays in the new account. Ownpace removes neither by itself:
# *Moved in the old account* and *Deleted in the old account* ask the owner about
# each. The appliance's run answers them. On the managed service a removal is a
# job of the worker's, and the one for a moved file had never run on a stack. The
# one for a deleted file ran on evidence this gate had written itself (above).
#
#  1. two accounts of this run's own at the demo Nextcloud, each with a mail
#     address for its name, and a migration of one folder of the old one into a
#     folder of the new one that is named after an account, as the app names one.
#     Its first pass copies all five letters, which stand two folders deep;
#  2. THE OLD ACCOUNT IS TIDIED: two letters go to another folder, and two into the
#     bin. The next pass copies the two to their new place and removes nothing.
#     One page asks about the two that moved, and says where to; the other about
#     the two that were deleted, both found in the bin;
#  3. THE OWNER ANSWERS EACH. Of one that moved the old copy goes, and the other
#     stays where it is. One that was deleted goes here too, and of the other the
#     copy is kept. The worker removes the two into the new account's own bin;
#  4. THE NEXT PASS BRINGS NOTHING BACK, and asks nothing again. The check finds
#     all that is there now: what the owner kept is no mistake.
#
# It borrows the helpers of the section above, under a name of its own, and
# leaves nothing behind, as that one does.
note "what is moved and what is deleted in the old account after it was copied (0179 T11)"
GC_PREFIX="gate: tidied account"
GC_OURS="tenant_id = '${APPLY_TENANT}' AND mapping_id IN (SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%')"
FU_TAG="openmig-gate-tidied-"
FU_RUN="${FU_TAG}$(date -u +%Y%m%d-%H%M%S)-$$"
FU_OLD="${FU_RUN}-old@example.test"
FU_NEW="${FU_RUN}-new@example.test"
FU_PASSWORD="$(head -c 24 /dev/urandom | base64 | tr -d '/+=\n')-Aa1"
FU_MAPPING=""
FU_ACCOUNT=""
FU_STATE=""
TD_INTO="Van anna@gmail.com"
# Every place a letter of this section can stand in, under either folder.
TD_PLACES="post/2026/letter-1.txt post/2026/letter-2.txt archief/letter-2.txt post/2026/letter-3.txt archief/letter-3.txt post/2026/letter-4.txt post/2026/letter-5.txt"

# td_old <method> <path under letters/> [curl's own arguments] — the code that the
# old account answered.
td_old() {
  local method="$1" path="$2" out
  shift 2
  out="$(fu_dav "$FU_OLD" "$method" "letters/${path}" "$@")"
  echo "${out##*$'\n'}"
}

# td_holds — the places in the new account's folder that hold their letter as it
# was put in the old one, and each that holds something else.
td_holds() {
  local place n out held=""
  for place in $TD_PLACES; do
    n="${place##*letter-}"
    out="$(fu_dav "$FU_NEW" GET "${TD_INTO// /%20}/${place}")"
    case "$out" in
      "$(fu_letter "${n%.txt}")"$'\n'200) held="${held}${held:+ }${place}" ;;
      *$'\n'404) ;;
      *) held="${held}${held:+ }${place}(${out##*$'\n'})" ;;
    esac
  done
  echo "$held"
}

# td_asked — what the two pages ask the owner about: each letter that moved, with
# where to, then a bar, and each that was deleted, with how that is known.
td_asked() {
  local code moved deleted
  read -r code moved <<<"$(http GET "$API/api/migrations/$FU_MAPPING/moves" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "?"; return 0; }
  read -r code deleted <<<"$(http GET "$API/api/migrations/$FU_MAPPING/deletions" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "?"; return 0; }
  moved="$(jq -r --arg m "$FU_MAPPING" '[.[$m].open[] | "\(.displayName) to \(.to)"] | sort | join(", ")' <<<"$moved" 2>/dev/null || echo "?")"
  deleted="$(jq -r --arg m "$FU_MAPPING" '[.[$m].confirmed[] | "\(.displayName) \(.evidence)"] | sort | join(", ")' <<<"$deleted" 2>/dev/null || echo "?")"
  echo "${moved}|${deleted}"
}

# td_answer <moves|deletions> <n> <apply|keep> — what the owner's answer about that
# letter came to: for a removal what its receipt says in the end, and otherwise the code.
td_answer() {
  local page="$1" code body hash i=0 state=""
  read -r code body <<<"$(http GET "$API/api/migrations/$FU_MAPPING/$page" "$APPLY_TOKEN")"
  hash="$(jq -r --arg m "$FU_MAPPING" --arg name "letter-$2.txt" \
    '.[$m] | (.open // .confirmed)[] | select(.displayName == $name) | .naturalKeyHash' <<<"$body" 2>/dev/null)"
  [ -n "$hash" ] || { echo "nothing: the page, answered ${code}, asks about no such letter"; return 0; }
  read -r code body <<<"$(http POST "$API/api/migrations/$FU_MAPPING/$page/$hash/$3" "$APPLY_TOKEN" '{}')"
  if [ "$3" = "keep" ] || [ "$code" != "202" ]; then
    echo "$code"
    return 0
  fi
  while [ "$i" -lt "$POLLS" ]; do
    sleep "$POLL_SLEEP"
    i=$((i + 1))
    read -r code body <<<"$(http GET "$API/api/migrations/$FU_MAPPING/$page/$hash/receipt" "$APPLY_TOKEN")"
    state="$(jq -r '.state // empty' <<<"$body" 2>/dev/null)"
    case "$state" in
      applied | refused | failed)
        jq -r '"\(.state) \(.kind // .code // "-")"' <<<"$body"
        return 0
        ;;
    esac
  done
  echo "a removal that was not over after $((i * POLL_SLEEP))s (${state:-unread})"
}

if ! fu_take_back; then
  fail_at "an earlier run's tidied account could not be taken back"
fi

# 1. TWO ACCOUNTS OF THIS RUN'S OWN, AND THE MIGRATION OF ONE FOLDER INTO ANOTHER.
TD_COPIED=""
if ! fu_occ user:add --password-from-env "$FU_OLD" >/dev/null 2>&1 || ! fu_occ user:add --password-from-env "$FU_NEW" >/dev/null 2>&1; then
  fail_at "the demo Nextcloud made no accounts of this run's own, with a mail address for a name"
else
  put="$(td_old MKCOL "") $(td_old MKCOL post) $(td_old MKCOL post/2026) $(td_old MKCOL archief)"
  for i in 1 2 3 4 5; do
    put="${put} $(td_old PUT "post/2026/letter-$i.txt" -H 'Content-Type: text/plain' --data-binary "$(fu_letter "$i")")"
  done
  if [ "$put" != "201 201 201 201 201 201 201 201 201" ]; then
    echo "making four folders in the old account, and putting five letters in one, answered '${put}' (expected 201, nine times)"
    fail_at "this run's own old account did not take its letters"
  else
    read -r code body <<<"$(FU_TYPED="$FU_PASSWORD" jq -nc --arg u "$FU_NEW" --arg url "$GC_NC_URL" --arg name "$GC_PREFIX (destination)" \
      '{role:"target", type:"nextcloud", displayName:$name, values:{url:$url, username:$u, password:$ENV.FU_TYPED}}' |
      rc_send POST connections)"
    FU_ACCOUNT="$(jq -r '.id // empty' <<<"$body" 2>/dev/null)"
    if [ "$code" != "201" ] || [ -z "$FU_ACCOUNT" ]; then
      echo "saving the new account answered $code: ${body:0:250}"
      fail_at "this run's own new account, with a mail address for a name, could not be saved"
      FU_ACCOUNT=""
    fi
  fi
fi
if [ -n "$FU_ACCOUNT" ]; then
  # The old account's address as somebody types it: the folder in it, and its @ as it is.
  read -r code body <<<"$(FU_TYPED="$FU_PASSWORD" jq -nc --arg from "${GC_NC_URL}/files/${FU_OLD}/letters/" --arg url "$GC_NC_URL" \
    --arg o "$FU_OLD" --arg t "$FU_ACCOUNT" --arg u "$FU_NEW" --arg n "$GC_PREFIX $FU_RUN" --arg into "$TD_INTO" \
    '{name:$n, sourceType:"webdav", sourceConfig:{url:$from, username:$o, password:$ENV.FU_TYPED},
      targetType:"nextcloud", targetConnectionId:$t, targetConfig:{url:$url, username:$u, password:""},
      targetFolderPrefix:$into, syncConfig:{domains:["file"]}}' | rc_send POST migrations)"
  FU_MAPPING="$(jq -r 'select(.status == "paused") | .id // empty' <<<"$body" 2>/dev/null)"
  if [ "$code" != "201" ] || [ -z "$FU_MAPPING" ]; then
    echo "making the migration answered $code: ${body:0:300}"
    fail_at "the migration into a folder of the new account could not be made"
    FU_MAPPING=""
  fi
fi
if [ -n "$FU_MAPPING" ]; then
  read -r code body <<<"$(http POST "$API/api/migrations/$FU_MAPPING/start" "$APPLY_TOKEN" '{}')"
  i=0
  state=""
  while [ "$code" = "200" ] && [ "$i" -lt "$POLLS" ]; do
    state="$(q "SELECT m.status || ' ' || coalesce((SELECT s.state FROM migration_status s WHERE s.mapping_id = m.id AND s.domain = 'file'), 'none') FROM mailbox_mapping m WHERE m.id = '${FU_MAPPING}'")"
    case "$state" in "active completed" | *" failed") break ;; esac
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  held="$(td_holds)"
  if [ "$state" = "active completed" ] && [ "$held" = "post/2026/letter-1.txt post/2026/letter-2.txt post/2026/letter-3.txt post/2026/letter-4.txt post/2026/letter-5.txt" ]; then
    TD_COPIED=1
    echo "two accounts with a mail address for a name, and five letters from two folders deep in the one are in a folder of the other"
  else
    echo "starting the migration answered $code: ${body:0:200}; then '${state:-<unread>}', and the new account's folder holds '${held}' (expected 'active completed', and the five letters in post/2026)"
    fail_at "the first pass did not copy a folder's letters from two folders deep"
  fi
fi

# 2. THE OLD ACCOUNT IS TIDIED, AND THE OWNER IS ASKED ABOUT EACH.
TD_ASKED=""
if [ -n "$TD_COPIED" ] && gc_settled; then
  tidied=""
  for i in 2 3; do
    tidied="${tidied}$(td_old MOVE "post/2026/letter-$i.txt" -H 'Overwrite: F' \
      -H "Destination: ${NC}/remote.php/dav/files/${FU_OLD}/letters/archief/letter-$i.txt") "
  done
  tidied="${tidied}$(td_old DELETE post/2026/letter-4.txt) $(td_old DELETE post/2026/letter-5.txt)"
  fu_pass
  asked="$(td_asked)"
  held="$(td_holds)"
  if [ "$tidied" != "201 201 204 204" ] || [ "$FU_STATE" != "completed - -" ]; then
    echo "moving two letters and deleting two in the old account answered '${tidied}'; the pass then says '${FU_STATE}' (expected '201 201 204 204', and 'completed - -')"
    fail_at "a pass over an old account that was tidied did not complete"
  elif [ "$held" != "$TD_PLACES" ]; then
    echo "the new account's folder then holds '${held}' (expected '${TD_PLACES}')"
    fail_at "a letter that moved in the old account was not copied to its new place, or a copy was removed with nobody asked"
  elif [ "$asked" != "letter-2.txt to archief, letter-3.txt to archief|letter-4.txt trashed, letter-5.txt trashed" ]; then
    echo "the owner is asked about '${asked}' (expected 'letter-2.txt to archief, letter-3.txt to archief|letter-4.txt trashed, letter-5.txt trashed')"
    fail_at "the owner was not asked about what was moved and what was deleted in the old account"
  else
    TD_ASKED=1
    echo "two letters moved in the old account and two were deleted there: the next pass copied the two to their new place and removed nothing, and the owner is asked about all four"
  fi
elif [ -n "$TD_COPIED" ]; then
  fail_at "the first pass of this run's own migration did not end, so its old account was not tidied"
fi

# 3. THE OWNER ANSWERS EACH, AND THE WORKER REMOVES THE TWO.
TD_NOW="post/2026/letter-1.txt archief/letter-2.txt post/2026/letter-3.txt archief/letter-3.txt post/2026/letter-5.txt"
TD_ANSWERED=""
if [ -n "$TD_ASKED" ]; then
  answered="$(td_answer moves 2 apply), $(td_answer moves 3 keep), $(td_answer deletions 4 apply), $(td_answer deletions 5 keep)"
  held="$(td_holds)"
  if [ "$answered" != "applied binned, 200, applied binned, 200" ]; then
    echo "removing an old copy, leaving one, deleting one here too and keeping one came to '${answered}' (expected 'applied binned, 200, applied binned, 200'). The worker's log says why, at '[apply]'"
    fail_at "what the owner answered about a moved or a deleted letter was not carried out"
  elif [ "$held" != "$TD_NOW" ]; then
    echo "the new account's folder then holds '${held}' (expected '${TD_NOW}')"
    fail_at "the owner's answers did not leave in the new account what they were asked to"
  else
    TD_ANSWERED=1
    echo "of the four the owner had two removed and kept two: the worker put those two in the new account's bin, and left the others"
  fi
fi

# 4. THE NEXT PASS BRINGS NOTHING BACK, AND THE CHECK FINDS WHAT IS THERE.
if [ -n "$TD_ANSWERED" ]; then
  fu_pass
  asked="$(td_asked)"
  held="$(td_holds)"
  checked="$(fu_check)"
  if [ "$FU_STATE" != "completed - -" ] || [ "$held" != "$TD_NOW" ] || [ "$asked" != "|" ]; then
    echo "the pass after that says '${FU_STATE}', the new account's folder holds '${held}', and the owner is asked about '${asked}' (expected 'completed - -', '${TD_NOW}', and '|')"
    fail_at "a pass undid the owner's answer about a moved or a deleted letter, or asked again"
  elif [ "$checked" != "passed 5" ]; then
    echo "the check of it: '${checked}' (expected 'passed 5')"
    fail_at "the check did not find in the new account what the owner's answers left there"
  else
    echo "the pass after that brought nothing back and asked nothing again, and the check finds all five that are there"
  fi
fi

# THE TAKE-BACK, whatever happened above.
if fu_take_back; then
  echo "both accounts with all that was in them, and the migration, are taken back"
else
  fail_at "the section of the tidied account could not take back what it added"
fi

# ---------- a data type that is added later, and one that stops for a while (workplans 0125 T6, 0128 T4; 0179 T11) ----------
#
# Somebody starts with their calendar alone, and adds their tasks a week later. And
# somebody stops one data type of a migration that runs, and lets it go on later.
# Each is one press on the migration's page, and decides what the next pass copies.
# Nothing had pressed either on a running stack.
#
#  1. two accounts of this run's own at the demo Nextcloud, each with a mail
#     address for its name, without the example event that it puts in a new one. The
#     old one holds an event, and a task in a list whose name holds a space, an & and
#     an accent. A migration of the calendar alone copies the event and leaves the
#     task;
#  2. THE TASKS ARE ADDED, and the next pass copies the task;
#  3. THE TASKS STOP. An event and a task come in at the old account, and the pass
#     after that copies the event alone. What was copied stays, and the page says
#     whose stop it was. The calendar is the last one that still copies, and cannot
#     be stopped too: that is what ending a migration is for;
#  4. THE TASKS GO ON, and the next pass copies what came in meanwhile;
#  5. the check finds all four, and the migration may switch over.
#
# It borrows the helpers of the two sections above, under a name of its own, and
# leaves nothing behind, as they do.
note "a data type that is added later, and one that stops for a while (0125 T6, 0128 T4)"
GC_PREFIX="gate: added and stopped"
GC_OURS="tenant_id = '${APPLY_TENANT}' AND mapping_id IN (SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%')"
FU_TAG="openmig-gate-stopped-"
FU_RUN="${FU_TAG}$(date -u +%Y%m%d-%H%M%S)-$$"
FU_OLD="${FU_RUN}-old@example.test"
FU_NEW="${FU_RUN}-new@example.test"
FU_PASSWORD="$(head -c 24 /dev/urandom | base64 | tr -d '/+=\n')-Aa1"
FU_MAPPING=""
FU_ACCOUNT=""
FU_STATE=""
SR_LIST="klussen%20%26%20%C3%A9%C3%A9n"

# sr_dav <account> <method> <path under /remote.php/dav> [curl's own arguments] —
# what that account answered, its body and then the code on a line of its own.
sr_dav() {
  local account="$1" method="$2" path="$3"
  shift 3
  printf 'user = "%s:%s"\n' "$account" "$FU_PASSWORD" |
    curl -sS -m 30 -K - -X "$method" "$@" -w '\n%{http_code}' "${NC}/remote.php/dav${path}"
}

# sr_emptied <account> — what answered when that account's own calendar was listed,
# and each object in it removed: Nextcloud puts an example event in a new one.
sr_emptied() {
  local out href codes
  out="$(sr_dav "$1" PROPFIND "/calendars/$1/personal/" -H 'Depth: 1')"
  codes="${out##*$'\n'}"
  while IFS= read -r href; do
    [ -n "$href" ] || continue
    href="$(sr_dav "$1" DELETE "${href#*/remote.php/dav}")"
    codes="${codes} ${href##*$'\n'}"
  done < <(grep -oE '<([a-zA-Z]+:)?href>[^<]+[.]ics<' <<<"$out" | sed -E 's/^[^>]*>//; s/<$//')
  echo "$codes"
}

# sr_put <event|task> <n> — that one, put in the old account: the code that answered.
sr_put() {
  local out component=VEVENT where=personal when="DTSTART:20270105T090000Z
DTEND:20270105T100000Z"
  [ "$1" = "event" ] || { component=VTODO; where="$SR_LIST"; when="DUE:20270105T170000Z"; }
  out="$(sr_dav "$FU_OLD" PUT "/calendars/${FU_OLD}/${where}/$1-$2.ics" -H 'Content-Type: text/calendar; charset=utf-8' \
    --data-binary "BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Ownpace//managed smoke//EN
BEGIN:${component}
UID:${FU_RUN}-$1-$2
DTSTAMP:20260101T000000Z
${when}
SUMMARY:$1 $2 of ${FU_RUN}
END:${component}
END:VCALENDAR")"
  echo "${out##*$'\n'}"
}

# sr_holds — each event and task that the ledger says is copied, where the new
# account serves it at the place the ledger names; else that place, and the code.
sr_holds() {
  local ids id out held=""
  ids="$(q "SELECT target_ref->>'id' FROM item WHERE mapping_id = '${FU_MAPPING}' AND status IN ('copied', 'updated')")" || { echo "?"; return 0; }
  for id in $ids; do
    out="$(sr_dav "$FU_NEW" GET "$id")"
    case "$out" in
      *"UID:${FU_RUN}-"*$'\n'200) held="${held}$(grep -oE 'UID:.*-(event|task)-[0-9]+' <<<"$out" | grep -oE '(event|task)-[0-9]+$')"$'\n' ;;
      *) held="${held}${id##*/}(${out##*$'\n'})"$'\n' ;;
    esac
  done
  sort <<<"$held" | xargs
}

# sr_pass — one pass over it, and FU_STATE: how each data type's row reads after
# it, and which of them the page says that their owner stopped.
sr_pass() {
  local code body
  fu_pass
  case "$FU_STATE" in "no pass"* | "a pass that"*) return 0 ;; esac
  read -r code body <<<"$(http GET "$API/api/migrations/$FU_MAPPING" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { FU_STATE="the page answered ${code}"; return 0; }
  FU_STATE="$(jq -r '[.domainStatus[]? | select(.domain == "calendar" or .domain == "task")
    | "\(.domain) \(if .stoppedByOwner == true then "stopped by its owner" else .state end)"] | sort | join(", ")' <<<"$body" 2>/dev/null)" ||
    FU_STATE="the page could not be read"
}

# sr_press <path after the migration's own> [json] — what a press answered: its
# code, and what it changed or why it did not.
sr_press() {
  local code body json="${2:-}"
  [ -n "$json" ] || json='{}'
  read -r code body <<<"$(http POST "$API/api/migrations/$FU_MAPPING/$1" "$APPLY_TOKEN" "$json")"
  echo "${code} $(jq -r 'if .refused then .refused elif .error then .error elif .added then "\(.added): \(.domains | join(" "))" else "\(.domain) stopped=\(.stopped) changed=\(.changed)" end' <<<"$body" 2>/dev/null || echo "?")"
}

if ! fu_take_back; then
  fail_at "an earlier run's migration with a data type that stopped could not be taken back"
fi

# 1. THE CALENDAR ALONE.
SR_ON=""
if ! fu_occ user:add --password-from-env "$FU_OLD" >/dev/null 2>&1 || ! fu_occ user:add --password-from-env "$FU_NEW" >/dev/null 2>&1; then
  fail_at "the demo Nextcloud made no accounts of this run's own for a calendar and tasks"
else
  # An account's first request makes its calendar.
  put=""
  for i in "$FU_OLD" "$FU_NEW"; do
    out="$(sr_dav "$i" PROPFIND "/principals/users/${i}/" -H 'Depth: 0')"
    put="${put}${out##*$'\n'} "
  done
  emptied="$(sr_emptied "$FU_OLD"), $(sr_emptied "$FU_NEW")"
  out="$(sr_dav "$FU_OLD" MKCALENDAR "/calendars/${FU_OLD}/${SR_LIST}/" -H 'Content-Type: application/xml' \
    --data-binary '<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>Klussen &amp; één</d:displayname><c:supported-calendar-component-set><c:comp name="VTODO"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>')"
  put="${put}${out##*$'\n'} $(sr_put event 1) $(sr_put task 1)"
  if ! [[ "$emptied" =~ ^207(\ 204)*,\ 207(\ 204)*$ ]]; then
    echo "emptying the two calendars that Nextcloud made answered '${emptied}' (expected '207' for each listing, and '204' for each object in it)"
    fail_at "the example event of Nextcloud's own could not be taken out of this run's accounts"
  elif [ "$put" != "207 207 201 201 201" ]; then
    echo "the two accounts, a list for tasks, an event and a task answered '${put}' (expected '207 207 201 201 201')"
    fail_at "this run's own old account did not take its event and its task"
  else
    read -r code body <<<"$(FU_TYPED="$FU_PASSWORD" jq -nc --arg url "$GC_NC_URL" --arg o "$FU_OLD" --arg u "$FU_NEW" --arg n "$GC_PREFIX $FU_RUN" \
      '{name:$n, sourceType:"caldav", sourceConfig:{url:$url, username:$o, password:$ENV.FU_TYPED},
        targetType:"nextcloud", targetConfig:{url:$url, username:$u, password:$ENV.FU_TYPED}, syncConfig:{domains:["calendar"]}}' | rc_send POST migrations)"
    FU_MAPPING="$(jq -r 'select(.status == "paused") | .id // empty' <<<"$body" 2>/dev/null)"
    if [ "$code" != "201" ] || [ -z "$FU_MAPPING" ]; then
      echo "making the migration answered $code: ${body:0:300}"
      fail_at "the migration of a calendar alone could not be made"
      FU_MAPPING=""
    fi
  fi
fi
if [ -n "$FU_MAPPING" ]; then
  read -r code body <<<"$(http POST "$API/api/migrations/$FU_MAPPING/start" "$APPLY_TOKEN" '{}')"
  i=0
  state=""
  while [ "$code" = "200" ] && [ "$i" -lt "$POLLS" ]; do
    state="$(q "SELECT coalesce((SELECT s.state FROM migration_status s WHERE s.mapping_id = '${FU_MAPPING}' AND s.domain = 'calendar'), 'none')")"
    case "$state" in completed | failed) break ;; esac
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  held="$(sr_holds)"
  if [ "$state" = "completed" ] && [ "$held" = "event-1" ]; then
    SR_ON=1
    echo "a migration of the calendar alone copied the event, and left the task where it is"
  else
    echo "starting the migration answered $code: ${body:0:200}; then '${state:-<unread>}', and the new account holds '${held}' (expected 'completed', and 'event-1')"
    fail_at "the first pass of a calendar alone did not copy the event, or copied more"
  fi
fi

# 2. THE TASKS ARE ADDED.
SR_ADDED=""
if [ -n "$SR_ON" ] && gc_settled; then
  pressed="$(sr_press domains '{"domain":"task"}')"
  sr_pass
  held="$(sr_holds)"
  if [ "$pressed" != "200 task: calendar task" ] || [ "$FU_STATE" != "calendar completed, task completed" ] || [ "$held" != "event-1 task-1" ]; then
    echo "adding the tasks answered '${pressed}'; the pass then says '${FU_STATE}', and the new account holds '${held}' (expected '200 task: calendar task', 'calendar completed, task completed', and 'event-1 task-1')"
    fail_at "a data type added to a running migration was not copied by its next pass"
  else
    SR_ADDED=1
    echo "the tasks were added, and the next pass copied the task beside the event"
  fi
elif [ -n "$SR_ON" ]; then
  fail_at "the first pass of a calendar alone did not end, so nothing was added to it"
fi

# 3. THE TASKS STOP, AND THE CALENDAR GOES ON.
SR_STOPPED=""
if [ -n "$SR_ADDED" ]; then
  pressed="$(sr_press domains/task/stop) / $(sr_press domains/calendar/stop)"
  put="$(sr_put event 2) $(sr_put task 2)"
  sr_pass
  held="$(sr_holds)"
  if [ "$pressed" != "200 task stopped=true changed=true / 409 last_one_copying" ]; then
    echo "stopping the tasks, and then the calendar, answered '${pressed}' (expected '200 task stopped=true changed=true / 409 last_one_copying')"
    fail_at "stopping one data type did not go, or the last one that copies could be stopped"
  elif [ "$put" != "201 201" ] || [ "$FU_STATE" != "calendar completed, task stopped by its owner" ] || [ "$held" != "event-1 event-2 task-1" ]; then
    echo "a new event and a new task answered '${put}'; the pass then says '${FU_STATE}', and the new account holds '${held}' (expected '201 201', 'calendar completed, task stopped by its owner', and 'event-1 event-2 task-1')"
    fail_at "a data type that its owner stopped was copied, or took the other one along"
  else
    SR_STOPPED=1
    echo "the tasks stopped: the next pass copied the new event and not the new task, and the calendar, the last one that copies, could not be stopped"
  fi
fi

# 4. THE TASKS GO ON, AND THE CHECK FINDS ALL OF IT.
if [ -n "$SR_STOPPED" ]; then
  pressed="$(sr_press domains/task/resume)"
  sr_pass
  held="$(sr_holds)"
  if [ "$pressed" != "200 task stopped=false changed=true" ] || [ "$FU_STATE" != "calendar completed, task completed" ] || [ "$held" != "event-1 event-2 task-1 task-2" ]; then
    echo "letting the tasks go on answered '${pressed}'; the pass then says '${FU_STATE}', and the new account holds '${held}' (expected '200 task stopped=false changed=true', 'calendar completed, task completed', and 'event-1 event-2 task-1 task-2')"
    fail_at "a data type that went on did not copy what came in while it stood still"
  else
    echo "the tasks went on, and the next pass copied what came in meanwhile"
    checked="$(fu_check '"calendar \(.calendar.sourceCount), tasks \(.tasks.sourceCount)"')"
    if [ "$checked" = "passed calendar 2, tasks 2" ]; then
      echo "the check finds both events and both tasks"
    else
      echo "the check of it: '${checked}' (expected 'passed calendar 2, tasks 2')"
      fail_at "the check did not find the events and the tasks of accounts named after a mail address"
    fi
  fi
fi

# THE TAKE-BACK, whatever happened above.
if fu_take_back; then
  echo "both accounts with all that was in them, and the migration, are taken back"
else
  fail_at "the section of the data type that stopped could not take back what it added"
fi

# ---------- old copies that go with one press, and a migration that starts over (workplans 0058 T31 and T32, 0190) ----------
#
# Two presses take our copies out of a new account, and nothing else: *Remove all
# old copies* and *Start over*. Each keeps an order, and the worker carries it out
# in the place where a pass runs. Nothing had pressed either on a running stack. Only
# there the press has to reach the queue, and the role of the tick has to be allowed
# to read what was ordered.
#
#  1. two accounts of this run's own at the demo Nextcloud. Three files in two folders
#     and an event in a calendar go from the old one to the new one. In the new one
#     their owner then changes a copy, and puts a file of their own beside it;
#  2. A FOLDER GETS ANOTHER NAME in the old account. The next pass copies its file
#     once more, under that name. One press removes the old copy, and the page says
#     how many went;
#  3. THEY START OVER. It is counted first, and nothing goes by that. The count says how
#     many go, and that the changed file stays, and why. Until all is over *Sync now* is
#     refused;
#  4. THEY CONFIRM THAT NUMBER, and the copies go, with the folders and the calendar that
#     we made. What is theirs stays as it was, and so does the whole old account;
#  5. they start again, and all that went is there once more, and once.
#
# TWO MIGRATIONS, for a WebDAV account has files alone, and a CalDAV account
# calendars and tasks. Both go into the one new account, where only one at a time may take
# copies out. So the files start over, and then the calendar.
#
# THE RUN WRITES ONE THING IN THE DATABASE: the number of the file that moved. *Remove
# all old copies* is for a file that the old account knows by a number of its own, as
# Google Drive, OneDrive, Dropbox and Box do. We know a WebDAV file by its address, and that
# is another one after the move. So the press is refused first, as it should be. Then
# the old copy's row gets the address at which the file is now, as if it were its number.
#
# Most of its time is the product's own: after the first copy of a kind went, the old
# account is asked again half a minute later whether it still has it.
#
# It borrows the helpers of the sections above, under a name of its own, and leaves
# nothing behind, as they do.
note "old copies that go with one press, and a migration that starts over (0058 T31, 0190)"
GC_PREFIX="gate: started over"
GC_OURS="tenant_id = '${APPLY_TENANT}' AND mapping_id IN (SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%')"
FU_TAG="openmig-gate-over-"
FU_RUN="${FU_TAG}$(date -u +%Y%m%d-%H%M%S)-$$"
FU_OLD="${FU_RUN}-old@example.test"
FU_NEW="${FU_RUN}-new@example.test"
FU_PASSWORD="$(head -c 24 /dev/urandom | base64 | tr -d '/+=\n')-Aa1"
FU_MAPPING=""
FU_ACCOUNT=""
FU_STATE=""
SO_FILES=""
SO_DATES=""
SO_SAYS=""
# How long a removal may take: the half minute above, and a minute more for the tick,
# which starts the next run where one ended before its end.
SO_POLLS="${SMOKE_OVER_POLLS:-90}"

# so_file <old|new> <method> <path> [what it says] — that request about a file or a
# folder: the code that answered. The old account has them all in one folder.
so_file() {
  local account="$FU_NEW" path="$3" out args=()
  [ "$1" = new ] || { account="$FU_OLD"; path="spullen/$3"; }
  [ "$#" -lt 4 ] || args=(-H 'Content-Type: text/plain' --data-binary "$4 of ${FU_RUN}")
  out="$(fu_dav "$account" "$2" "$path" ${args[@]+"${args[@]}"})"
  echo "${out##*$'\n'}"
}

# so_hrefs — each address in a listing on standard input, one a line. Not that of a
# calendar that was thrown away: Nextcloud keeps it at its address for a while.
so_hrefs() {
  tr -d '\n' | sed -E 's#</([a-zA-Z]+:)?response>#\n#g' | grep -v 'deleted-calendar' |
    grep -oE '<([a-zA-Z]+:)?href>[^<]+' | sed -E 's/^[^>]*>//' || true
}

# so_holds <old|new> — everything of this section in that account: each folder, each
# file with what it says, then each calendar and each event. What does not say what
# this run wrote is shown with its code, and a listing that failed too.
so_holds() {
  local account="$FU_NEW" under="" folder href name out held=""
  [ "$1" = new ] || { account="$FU_OLD"; under="spullen/"; }
  for folder in kantoor reis werk; do
    out="$(fu_dav "$account" PROPFIND "${under}${folder}/" -H 'Depth: 1')"
    case "${out##*$'\n'}" in
      207) held="${held} ${folder}/" ;;
      404) continue ;;
      *) held="${held} ${folder}/(${out##*$'\n'})"; continue ;;
    esac
    while IFS= read -r href; do
      name="${href##*/}"
      # A folder's own address ends in a slash.
      [ -n "$name" ] || continue
      out="$(fu_dav "$account" GET "${under}${folder}/${name}")"
      case "$out" in
        *" of ${FU_RUN}"$'\n'200) held="${held} ${name}=${out%" of ${FU_RUN}"$'\n'200}" ;;
        *) held="${held} ${name}(${out##*$'\n'})" ;;
      esac
    done < <(so_hrefs <<<"$out" | sort)
  done
  out="$(sr_dav "$account" PROPFIND "/calendars/${account}/" -H 'Depth: 1' -H 'Content-Type: application/xml' \
    --data-binary '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>')"
  [ "${out##*$'\n'}" = "207" ] || held="${held} calendars(${out##*$'\n'})"
  while IFS= read -r folder; do
    held="${held} agenda/"
    while IFS= read -r href; do
      out="$(sr_dav "$account" GET "${href#*/remote.php/dav}")"
      case "$out" in
        *"UID:${FU_RUN}-trip"*$'\n'200) held="${held} trip" ;;
        *) held="${held} ${href##*/}(${out##*$'\n'})" ;;
      esac
    done < <(sr_dav "$account" PROPFIND "${folder#*/remote.php/dav}" -H 'Depth: 1' | so_hrefs | grep '[.]ics$')
  done < <(so_hrefs <<<"$out" | grep -E '/reizen[^/]*/$')
  echo "${held# }"
}

# so_press <migration> <path after its own> [json] — what a press answered: its code,
# and the step that it is at then or why it was refused.
so_press() {
  local code body json="${3:-}"
  [ -n "$json" ] || json='{}'
  read -r code body <<<"$(http POST "$API/api/migrations/$1/$2" "$APPLY_TOKEN" "$json")"
  echo "${code} $(jq -r '.error // .startOver.state // .oldCopies.state // "?"' <<<"$body" 2>/dev/null || echo "?")"
}

# so_says <migration> — how far starting over is, as its page tells it: the step, why it
# ended where that was too early, and of what was counted, or went by now, how many go,
# how many were gone already, and each reason why something stays, with what it is.
so_says() {
  local code body
  read -r code body <<<"$(http GET "$API/api/migrations/$1/start-over" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "unread (HTTP ${code})"; return 0; }
  jq -r '.isADraft as $draft | .startOver // {state: "no order"} | (.removed // .counted) as $n
    | .state + (if .because then " (\(.because))" else "" end)
      + (if $n then ": \($n.goes) go" else "" end)
      + ([$n.kinds[]? | select(.alreadyGone > 0) | ", \(.alreadyGone) gone already"] | join(""))
      + ([$n.kinds[]?.stays[] | ", \(.count) \(.why) \(.names // [] | join("; "))"] | join(""))
      + (if .removed then ", \(.removed.places) emptied" else "" end)
      + (if $draft then ", a draft" else "" end)' <<<"$body" 2>/dev/null || echo "unread"
}

# so_until <migration> <counted|ended> <polls> — SO_SAYS, once it is that far or over.
so_until() {
  local i=0
  while [ "$i" -lt "$3" ]; do
    SO_SAYS="$(so_says "$1")"
    case "$SO_SAYS" in "$2"* | ended*) return 0 ;; esac
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  SO_SAYS="not ${2} after $((i * POLL_SLEEP))s: ${SO_SAYS}"
}

# so_confirm <migration> — the press on the number that its page shows, by the time of
# that count, and then how it ended, in SO_SAYS.
so_confirm() {
  local body pressed
  body="$(http GET "$API/api/migrations/$1/start-over" "$APPLY_TOKEN")"
  pressed="$(so_press "$1" start-over/confirm "$(jq -c '.startOver.counted | {countedAt: .at, goes}' <<<"${body#* }" 2>/dev/null)")"
  if [ "$pressed" = "202 removing" ]; then so_until "$1" ended "$SO_POLLS"; else SO_SAYS="the press answered ${pressed}"; fi
}

# so_copied — both migrations started, and how their first passes ended: "copied", or
# what the two presses answered and how many of the two completed and failed.
so_copied() {
  local pressed state="" i=0
  pressed="$(http POST "$API/api/migrations/$SO_FILES/start" "$APPLY_TOKEN" '{}')"
  pressed="${pressed%% *} $(http POST "$API/api/migrations/$SO_DATES/start" "$APPLY_TOKEN" '{}')"
  pressed="${pressed:0:7}"
  while [ "$pressed" = "200 200" ] && [ "$i" -lt "$POLLS" ]; do
    state="$(q "SELECT count(*) FILTER (WHERE state = 'completed') || ' completed, ' || count(*) FILTER (WHERE state = 'failed') || ' failed' FROM migration_status WHERE ${GC_OURS}")"
    case "$state" in "2 completed, 0 failed") echo "copied"; return 0 ;; *" 0 failed") ;; *failed) break ;; esac
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  echo "the presses answered ${pressed}, and after $((i * POLL_SLEEP))s: ${state:-nothing read}"
}

# so_moved — what the page asks about files that moved: each with where to, and " (one
# file)" where its number says that the two copies are of one; then a bar, and how far
# the press for all of them is, with how many went and how many stay.
so_moved() {
  local code body
  read -r code body <<<"$(http GET "$API/api/migrations/$SO_FILES/moves" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "unread (HTTP ${code})"; return 0; }
  jq -r --arg m "$SO_FILES" '.[$m] | ([.open[] | "\(.displayName) to \(.to)\(if .sameFile then " (one file)" else "" end)"] | sort | join(", "))
    + "|" + (.oldCopies // {} | if .state then "\(.state) \(.removed) \([.stayed[].count] | add // 0)" else "" end)' <<<"$body" 2>/dev/null || echo "unread"
}

# so_old_copies — *Remove all old copies*, as the page presses it for one file: by how
# many there are, and when the newest of them was told as moved.
so_old_copies() {
  local body
  body="$(http GET "$API/api/migrations/$SO_FILES/moves" "$APPLY_TOKEN")"
  so_press "$SO_FILES" moves/old-copies "$(jq -c --arg m "$SO_FILES" '{count: 1, upTo: ([.[$m].open[].recordedAt] | max)}' <<<"${body#* }" 2>/dev/null)"
}

# so_take_back — what stands of an order is stopped first, for until then a migration
# cannot be deleted and the tick goes on with it. Then as the sections above.
so_take_back() {
  local id pressed
  for id in $(q "SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${GC_PREFIX}%'"); do
    pressed="$(so_press "$id" start-over/stop)"
    case "$pressed" in 200*) ;; *) echo "stopping what was ordered of migration $id answered ${pressed}"; return 1 ;; esac
  done
  fu_take_back
}

if ! so_take_back; then
  fail_at "an earlier run's migration that started over could not be taken back"
fi

# 1. FILES AND A CALENDAR, AND WHAT THEIR OWNER THEN DOES IN THE NEW ACCOUNT.
SO_OLD="reis/ berg.txt=mountain strand.txt=beach werk/ plan.txt=plan agenda/ trip"
SO_THEIRS="reis/ berg.txt=mountain, higher eigen.txt=their own"
SO_COPIED=""
if ! fu_occ user:add --password-from-env "$FU_OLD" >/dev/null 2>&1 || ! fu_occ user:add --password-from-env "$FU_NEW" >/dev/null 2>&1; then
  fail_at "the demo Nextcloud made no accounts of this run's own for a migration that starts over"
else
  # An account's first request makes its calendar, with an example event in it.
  put=""
  for i in "$FU_OLD" "$FU_NEW"; do
    out="$(sr_dav "$i" PROPFIND "/principals/users/${i}/" -H 'Depth: 0')"
    put="${put}${out##*$'\n'} "
  done
  emptied="$(sr_emptied "$FU_OLD"), $(sr_emptied "$FU_NEW")"
  for i in "" reis werk; do put="${put}$(so_file old MKCOL "$i") "; done
  put="${put}$(so_file old PUT reis/berg.txt mountain) $(so_file old PUT reis/strand.txt beach) $(so_file old PUT werk/plan.txt plan) "
  out="$(sr_dav "$FU_OLD" MKCALENDAR "/calendars/${FU_OLD}/reizen/" -H 'Content-Type: application/xml' \
    --data-binary '<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>Reizen</d:displayname><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>')"
  put="${put}${out##*$'\n'} "
  out="$(sr_dav "$FU_OLD" PUT "/calendars/${FU_OLD}/reizen/trip.ics" -H 'Content-Type: text/calendar; charset=utf-8' \
    --data-binary "BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Ownpace//managed smoke//EN
BEGIN:VEVENT
UID:${FU_RUN}-trip
DTSTAMP:20260101T000000Z
DTSTART:20270105T090000Z
DTEND:20270105T100000Z
SUMMARY:A trip of ${FU_RUN}
END:VEVENT
END:VCALENDAR")"
  put="${put}${out##*$'\n'}"
  if ! [[ "$emptied" =~ ^207(\ 204)*,\ 207(\ 204)*$ ]] || [ "$put" != "207 207 201 201 201 201 201 201 201 201" ]; then
    echo "emptying the two calendars that Nextcloud made answered '${emptied}'; the two accounts, three folders, three files, a calendar and an event answered '${put}' (expected '207' for each listing and '204' for each object in it, and 207 twice and 201 eight times)"
    fail_at "this run's own old account did not take its files and its event"
  else
    read -r code body <<<"$(FU_TYPED="$FU_PASSWORD" jq -nc --arg u "$FU_NEW" --arg url "$GC_NC_URL" --arg name "$GC_PREFIX (destination)" \
      '{role:"target", type:"nextcloud", displayName:$name, values:{url:$url, username:$u, password:$ENV.FU_TYPED}}' |
      rc_send POST connections)"
    FU_ACCOUNT="$(jq -r '.id // empty' <<<"$body" 2>/dev/null)"
    if [ "$code" != "201" ] || [ -z "$FU_ACCOUNT" ]; then
      echo "saving the new account answered $code: ${body:0:250}"
      fail_at "this run's own new account could not be saved, so nothing started over"
      FU_ACCOUNT=""
    fi
  fi
fi
# so_migration <source type> <its url> <data type> — the id of that migration into the
# new account; else nothing, and a sentence on stderr.
so_migration() {
  local code body id
  read -r code body <<<"$(FU_TYPED="$FU_PASSWORD" jq -nc --arg type "$1" --arg from "$2" --arg kind "$3" --arg url "$GC_NC_URL" \
    --arg o "$FU_OLD" --arg t "$FU_ACCOUNT" --arg u "$FU_NEW" --arg n "$GC_PREFIX $3 $FU_RUN" \
    '{name:$n, sourceType:$type, sourceConfig:{url:$from, username:$o, password:$ENV.FU_TYPED},
      targetType:"nextcloud", targetConnectionId:$t, targetConfig:{url:$url, username:$u, password:""},
      syncConfig:{domains:[$kind]}}' | rc_send POST migrations)"
  id="$(jq -r 'select(.status == "paused") | .id // empty' <<<"$body" 2>/dev/null)"
  if [ "$code" = "201" ] && [ -n "$id" ]; then echo "$id"; else echo "making the migration of the $3 answered $code: ${body:0:300}" >&2; fi
}
if [ -n "$FU_ACCOUNT" ]; then
  SO_FILES="$(so_migration webdav "${GC_NC_URL}/files/${FU_OLD}/spullen/" file)"
  SO_DATES="$(so_migration caldav "$GC_NC_URL" calendar)"
  if [ -z "$SO_FILES" ] || [ -z "$SO_DATES" ]; then
    fail_at "the migrations of the files and of the calendar could not be made"
  else
    state="$(so_copied)"
    held="$(so_holds new)"
    if [ "$state" != "copied" ] || [ "$held" != "$SO_OLD" ]; then
      echo "starting both migrations: ${state}, and the new account holds '${held}' (expected '${SO_OLD}')"
      fail_at "the first passes did not copy the files and the event"
    elif ! gc_settled; then
      fail_at "the first passes did not end, so nothing started over"
    else
      put="$(so_file new PUT reis/berg.txt 'mountain, higher') $(so_file new PUT reis/eigen.txt 'their own')"
      if [ "$put" = "204 201" ]; then
        SO_COPIED=1
        echo "three files in two folders and an event went to the new account. There their owner changed one file, and put one of their own beside it"
      else
        echo "changing a file in the new account, and putting another there, answered '${put}' (expected '204 201')"
        fail_at "this run's own new account did not take what its owner wrote"
      fi
    fi
  fi
fi

# 2. A FOLDER GETS ANOTHER NAME, AND ONE PRESS REMOVES THE OLD COPY.
SO_BOTH="kantoor/ plan.txt=plan ${SO_THEIRS} strand.txt=beach werk/ plan.txt=plan agenda/ trip"
SO_MOVED="kantoor/ plan.txt=plan ${SO_THEIRS} strand.txt=beach werk/ agenda/ trip"
SO_TIDY=""
if [ -n "$SO_COPIED" ]; then
  out="$(fu_dav "$FU_OLD" MOVE spullen/werk -H 'Overwrite: F' -H "Destination: ${NC}/remote.php/dav/files/${FU_OLD}/spullen/kantoor")"
  FU_MAPPING="$SO_FILES"
  fu_pass
  asked="$(so_moved)"
  held="$(so_holds new)"
  if [ "${out##*$'\n'}" != "201" ] || [ "$FU_STATE" != "completed - -" ] || [ "$asked" != "plan.txt to kantoor|" ] || [ "$held" != "$SO_BOTH" ]; then
    echo "giving the folder another name answered '${out##*$'\n'}'; the pass then says '${FU_STATE}', the page asks about '${asked}', and the new account holds '${held}' (expected '201', 'completed - -', 'plan.txt to kantoor|', and '${SO_BOTH}')"
    fail_at "a pass did not copy a folder under its new name, or did not tell of the file that moved"
  elif ! gc_settled; then
    fail_at "the pass over the folder with another name did not end, so no old copy was removed"
  else
    # Without a number of the file's own it is in doubt, and the press says so.
    refused="$(so_old_copies)"
    wrote="$(q "UPDATE item SET source_ref_href = (SELECT n.source_ref_href FROM item n WHERE n.mapping_id = item.mapping_id AND n.domain = 'file' AND n.natural_key_hash = item.moved_to_natural_key_hash) WHERE mapping_id = '${SO_FILES}' AND domain = 'file' AND moved_to_natural_key_hash IS NOT NULL")"
    asked="$(so_moved)"
    pressed="$(so_old_copies)"
    i=0
    state=""
    while [ "$pressed" = "202 going" ] && [ "$i" -lt "$POLLS" ]; do
      sleep "$POLL_SLEEP"
      i=$((i + 1))
      state="$(so_moved)"
      case "$state" in *"|going"*) ;; *) break ;; esac
    done
    held="$(so_holds new)"
    if [ "$refused" != "409 list_changed" ] || [ "$wrote" != "UPDATE 1" ] || [ "$asked" != "plan.txt to kantoor (one file)|" ] || [ "$pressed" != "202 going" ]; then
      echo "the press for all old copies answered '${refused}' without a number; writing it down came to '${wrote}', the page then asks about '${asked}', and the press answered '${pressed}' (expected '409 list_changed', 'UPDATE 1', 'plan.txt to kantoor (one file)|', and '202 going')"
      fail_at "the press for all old copies was not for the files that have a number, and those alone"
    elif [ "$state" != "|done 1 0" ] || [ "$held" != "$SO_MOVED" ]; then
      echo "after $((i * POLL_SLEEP))s the page says '${state}', and the new account holds '${held}' (expected '|done 1 0', and '${SO_MOVED}'). The worker's log says why, at '[old-copies]'"
      fail_at "one press did not remove the old copy of the file that moved, or removed more"
    elif ! gc_settled; then
      fail_at "the pass that removed the old copy did not end, so nothing started over"
    else
      SO_TIDY=1
      echo "a folder got another name in the old account, and the next pass copied its file under that name. One press was refused while its number was not known, and then removed the one old copy, and the page says that 1 went and none stayed"
    fi
  fi
fi

# 3. THEY START OVER: COUNTED FIRST, AND NOTHING GOES BY THAT.
SO_COUNTED=""
if [ -n "$SO_TIDY" ]; then
  pressed="$(so_press "$SO_FILES" start-over '{"kinds":["file"]}'), $(so_press "$SO_DATES" start-over '{"kinds":["calendar"]}')"
  refused="$(so_press "$SO_FILES" sync), $(so_press "$SO_DATES" sync)"
  so_until "$SO_FILES" counted "$POLLS"
  files="$SO_SAYS"
  so_until "$SO_DATES" counted "$POLLS"
  refused="${refused}, $(so_press "$SO_FILES" sync), $(so_press "$SO_DATES" sync)"
  # As the tick asks it every minute: in its own role, of its own view.
  read_by_tick="$(q "SET ROLE ownpace_system; SELECT count(*) FROM order_to_start_over WHERE mapping_id IN ('${SO_FILES}', '${SO_DATES}')" 2>&1)"
  held="$(so_holds new)"
  if [ "$pressed" != "202 counting, 202 counting" ] || [ "$files" != "counted: 2 go, 1 changed_there reis / berg.txt" ] || [ "$SO_SAYS" != "counted: 1 go" ]; then
    echo "starting over answered '${pressed}'; of the files the page says '${files}', and of the calendar '${SO_SAYS}' (expected '202 counting' twice, 'counted: 2 go, 1 changed_there reis / berg.txt', and 'counted: 1 go')"
    fail_at "a migration that starts over was not counted as it is"
  elif [ "$refused" != "409 starting_over, 409 starting_over, 409 starting_over, 409 starting_over" ]; then
    echo "Sync now answered '${refused}' while it was counted and while it waited (expected '409 starting_over', four times)"
    fail_at "a pass could be asked for of a migration that starts over"
  elif [ "${read_by_tick##*$'\n'}" != "4" ]; then
    echo "the role of the tick reads of the two orders '${read_by_tick}' (expected 4 entries: what was ordered and what was counted, of each)"
    fail_at "the role of the tick cannot read what was ordered, so nothing goes on by itself"
  elif [ "$held" != "$SO_MOVED" ]; then
    echo "the new account then holds '${held}' (expected '${SO_MOVED}')"
    fail_at "the count alone changed something in the new account"
  else
    SO_COUNTED=1
    echo "both migrations start over: 3 copies go, and the one that was changed stays, with its reason and its name. Sync now is refused, the role of the tick reads both orders, and nothing went yet"
  fi
fi

# 4. THEY CONFIRM THAT NUMBER, AND THE COPIES GO.
SO_KEPT="kantoor/ plan.txt=plan reis/ berg.txt=mountain strand.txt=beach agenda/ trip"
SO_OVER=""
if [ -n "$SO_COUNTED" ]; then
  so_confirm "$SO_FILES"
  files="$SO_SAYS"
  so_confirm "$SO_DATES"
  held="$(so_holds new)"
  kept="$(so_holds old)"
  if [ "$files" != "ended: 2 go, 1 changed_there reis / berg.txt, 2 emptied, a draft" ] || [ "$SO_SAYS" != "ended: 1 go, 1 emptied, a draft" ]; then
    echo "of the files the page says '${files}', and of the calendar '${SO_SAYS}' (expected 'ended: 2 go, 1 changed_there reis / berg.txt, 2 emptied, a draft', and 'ended: 1 go, 1 emptied, a draft'). The worker's log says why, at '[start-over]'"
    fail_at "what went is not what was counted, or the migration is not at its beginning again"
  elif [ "$held" != "$SO_THEIRS" ]; then
    echo "the new account then holds '${held}' (expected '${SO_THEIRS}')"
    fail_at "starting over left a copy of ours in the new account, or took something of its owner's"
  elif [ "$kept" != "$SO_KEPT" ]; then
    echo "the old account then holds '${kept}' (expected '${SO_KEPT}')"
    fail_at "starting over changed something in the old account"
  else
    SO_OVER=1
    echo "they confirmed it: the 3 copies went, with the two folders and the calendar that were empty then. The file that they changed and the one of their own are as they were, the old account has everything, and both migrations are at their beginning"
  fi
fi

# 5. THEY START AGAIN, AND ALL OF IT COMES ONCE MORE.
SO_AGAIN="kantoor/ plan.txt=plan ${SO_THEIRS} strand.txt=beach agenda/ trip"
if [ -n "$SO_OVER" ]; then
  state="$(so_copied)"
  held="$(so_holds new)"
  if [ "$state" != "copied" ] || [ "$held" != "$SO_AGAIN" ]; then
    echo "starting both migrations again: ${state}, and the new account holds '${held}' (expected '${SO_AGAIN}')"
    fail_at "what went by starting over did not come back once after a new start"
  else
    echo "started again, and what went is there once more, and once, beside what is theirs"
  fi
fi

# THE TAKE-BACK, whatever happened above.
if so_take_back; then
  echo "both accounts with all that was in them, and both migrations, are taken back"
else
  fail_at "the section of the migration that started over could not take back what it added"
fi

# ---------- one data type ended, one kept, and everything read back (workplan 0179 T10) ----------
#
# NOBODY HAD PRESSED THESE THREE ON A REAL STACK. *End* and *Keep copying* for
# one data type (workplan 0128) and *Read everything back* (0117 T2) were tried
# on the appliance, or in tests only. The first two change what the scheduled
# passes do, and the third reads the destination item by item, so neither shows
# without a worker, a tick and a server that holds the copies.
#
# TWO MIGRATIONS OF ITS OWN, from the demo CalDAV source into the demo
# Nextcloud, so nothing the sections above count is touched:
#
#   (keeps)  carries tasks alone;
#   (ends)   carries the calendar and tasks.
#
#  1. The run puts one task of its own in the source, and (keeps) copies it. A
#     copy that was there before is the account's own and reads `yours`; only
#     one this migration wrote can read `verified`;
#  2. (ends) starts, and everything (keeps) holds is read back: the pass says it
#     is done, the run's own task is verified, and nothing is missing;
#  3. The run's own task changes in the source and *Sync now* is pressed, so its
#     copy is written again. *What is confirmed* says so: that copy was not
#     checked, whatever the read-back said of the one before it, until
#     everything is read back once more (0117 T2, 2026-12-24);
#  4. *End* for the calendar of (ends), *Keep copying* for the tasks of
#     (keeps), and what the API then says of each;
#  5. THE NEXT TICK: the kept tasks run again, and the calendar that ended does
#     not. The tasks beside it do, which says the tick came to that migration
#     and passed the calendar by;
#  6. The run's own task had changed in the source once more by then. What is
#     kept is past its switch, and from there on a change on the old side
#     overwrites nothing (ADR-0048; the owner, 2026-10-05: "Stop overwriting"):
#     that tick's pass met the change, and the copy is as it was, still
#     verified;
#  7. Taking the two back ends what each still copies. The *End* of a last data
#     type finishes a migration, so each is finished, and its organisation's
#     owners are mailed about it (0189 T22).
#
# THE TICK IS NOT WAITED FOR AN HOUR. A migration with no schedule of its own
# looks every hour, counted from its last run. So the runs of these two are
# dated two days back, and the tick, which comes every minute, finds both due.
#
# WHAT IT ADDS IT TAKES BACK, whatever happened above, and an earlier run's
# leftovers first: what still runs is ended (one kept goes on for good, and no
# pause takes it back from there), no pass is left running or queued, then the
# copies go from the destination by the ledger's own ids, then the migrations
# and their accounts, then the run's task from the source.
note "one data type ended, one kept, and everything read back (0179 T10)"
EK_PREFIX="gate: end and keep"
EK_NC_URL="http://nextcloud/remote.php/dav"
EK_SOURCE_USER="tenant-b-source"
EK_SOURCE_PASSWORD="${SMOKE_SOURCE_DAV_PASSWORD:-tenant_b_source_pw}"
# The demo source's task list (seed-demo-dav-content.sh), and this run's task in it.
EK_LIST="/calendars/${EK_SOURCE_USER}/openmig-tasks/"
# In lower case, as this product keeps the UID of a task: an item is looked up by
# it below, and E2E (managed) #735 did not find one that had a T and a Z in it.
EK_TASK="openmig-gate-ending-$(date -u +%Y%m%d-%H%M%S)-$$"
# The tick comes every minute, and a pass that waits for another's place takes
# the next one: two minutes and a half.
EK_TICK_POLLS="${SMOKE_TICK_POLLS:-75}"
EK_KEEPS=""
EK_ENDS=""
EK_MAPPINGS="SELECT id FROM mailbox_mapping WHERE tenant_id = '${APPLY_TENANT}' AND name LIKE '${EK_PREFIX}%'"
EK_OURS="tenant_id = '${APPLY_TENANT}' AND mapping_id IN (${EK_MAPPINGS})"

# ek_dav <source|target> <method> <path under /remote.php/dav> [curl's own
# arguments] — what the demo account answered, its body and then the code on a
# line of its own. The password reaches curl on its standard input.
ek_dav() {
  local user="$TARGET_DAV_USER" password="$TARGET_DAV_PASSWORD" method="$2" path="$3"
  [ "$1" = target ] || { user="$EK_SOURCE_USER"; password="$EK_SOURCE_PASSWORD"; }
  shift 3
  printf 'user = "%s:%s"\n' "$user" "$password" |
    curl -sS -m 30 -K - -X "$method" "$@" -w '\n%{http_code}' "${NC}/remote.php/dav${path}"
}

# ek_remove <source|target> <path> — gone from that account, or a sentence. One
# that is gone already is what a take-back after a run that died finds.
ek_remove() {
  local out
  out="$(ek_dav "$1" DELETE "$2")"
  case "${out##*$'\n'}" in
    200|204|404) return 0 ;;
    *) echo "removing ${2} from the demo $1 answered ${out##*$'\n'}"; return 1 ;;
  esac
}

# ek_list <SQL> — what it answers, one a line. A list that cannot be read is not
# an empty one: whoever asked stops there.
ek_list() {
  q "$1" || { echo "the database did not answer: ${1%% WHERE *}" >&2; return 1; }
}

# ek_settled — 0 once no job of this section's migrations is running or queued.
# A pass taken away from under its migration fails (E2E (managed) #659), so the
# take-back waits for each, by the migration's id in its payload.
ek_settled() {
  local i=0 jobs=""
  while [ "$i" -lt "$POLLS" ]; do
    jobs="$(ek_list "SELECT count(*) FROM pgboss.job j WHERE j.state IN ('created', 'retry', 'active') AND j.data->'payload'->>'mappingId' IN (SELECT m.id::text FROM (${EK_MAPPINGS}) m)")" || return 1
    [ "$jobs" = "0" ] && return 0
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  echo "waited $((i * POLL_SLEEP))s for the jobs of this section's migrations to end: ${jobs:-?} still running or queued"
  return 1
}

# ek_synced <migration id> <data type> — when a pass over it last finished, as
# the API says it: a time, `none`, `failed`, or `unread`.
ek_synced() {
  local code body
  read -r code body <<<"$(http GET "$API/api/migrations/$1" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "unread"; return 0; }
  jq -r --arg d "$2" '[.domainStatus[]? | select(.domain == $d)][0]
    | if .state == "failed" then "failed" else (.lastSyncedAt // "none") end' <<<"$body" 2>/dev/null || echo "unread"
}

# ek_wait_pass <polls> <migration id> <data type> <the last one's time, or none>
# <what for> — 0 once a later pass over it finished; else a sentence that says
# what was waited for, how long, and what was last read.
ek_wait_pass() {
  local i=0 saw=""
  # Any time at all would read as a later one than a time nobody read.
  [ "$4" != "unread" ] || { echo "$5: the last one's time could not be read"; return 1; }
  while [ "$i" -lt "$1" ]; do
    saw="$(ek_synced "$2" "$3")"
    case "$saw" in
      "$4" | none | unread) ;;
      failed) echo "$5: that pass failed"; return 1 ;;
      *) return 0 ;;
    esac
    sleep "$POLL_SLEEP"
    i=$((i + 1))
  done
  echo "waited $((i * POLL_SLEEP))s for $5: the last one's time still reads '${saw}'"
  return 1
}

# ek_phase <migration id> <data type> — "<its status> <that data type's phase>",
# as the API says them.
ek_phase() {
  local code body
  read -r code body <<<"$(http GET "$API/api/migrations/$1" "$APPLY_TOKEN")"
  [ "$code" = "200" ] || { echo "unread (HTTP $code)"; return 0; }
  jq -r --arg d "$2" '"\(.status) \([.endingChoices[]? | select(.domain == $d) | .phase][0] // "none")"' <<<"$body" 2>/dev/null || echo "unread"
}

# ek_put_task <summary> — this run's own task in the demo source's list, new or
# with another summary, and the code that answered. It has the properties the
# demo's have (seed-demo-dav-content.sh), and no attendee.
ek_put_task() {
  local out
  out="$(ek_dav source PUT "${EK_LIST}${EK_TASK}.ics" -H 'Content-Type: text/calendar; charset=utf-8' \
    --data-binary "BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Ownpace//managed smoke//EN
BEGIN:VTODO
UID:${EK_TASK}
DTSTAMP:20260101T000000Z
DUE:20260101T170000Z
SUMMARY:$1
DESCRIPTION:Put here by smoke-managed.sh to be copied and read back, and removed by the same run.
STATUS:NEEDS-ACTION
PERCENT-COMPLETE:0
END:VTODO
END:VCALENDAR")"
  echo "${out##*$'\n'}"
}

# ek_confirmed — "<this run's own task> <how many are verified>", as the export
# of *What is confirmed* of (keeps) has them now. It names every item, where the
# list on the screen leaves a verified one out, so a task that it does not name
# is said to be that and is never taken for a verified one. No name in it has a
# comma: they are the demo's own (seed-demo-dav-content.sh) and this run's.
ek_confirmed() {
  local out
  out="$(http GET "$API/api/migrations/$EK_KEEPS/confirmed-list/export" "$APPLY_TOKEN")"
  [ "${out%% *}" = "200" ] || { echo "unread (HTTP ${out%% *})"; return 0; }
  awk -F, -v task="$EK_TASK" '
    $3 == task { state = $5 }
    $5 == "verified" { verified++ }
    END { print (state == "" ? "not named" : state), verified + 0 }' <<<"$out"
}

# ek_answer — what a press answered, read from standard input: "<changed> <to>",
# or why it was refused.
ek_answer() { jq -r '.refused // .error // "\(.changed) \(.to)"' 2>/dev/null || echo "unread"; }

# ek_started <name> <data types, as JSON> — the id of a migration of this
# section that was made and started; else nothing, and a sentence on stderr.
ek_started() {
  local code body id
  read -r code body <<<"$(http POST "$API/api/migrations" "$APPLY_TOKEN" "$(jq -nc --arg n "${EK_PREFIX} ($1)" --argjson d "$2" \
    --arg url "$EK_NC_URL" --arg su "$EK_SOURCE_USER" --arg sp "$EK_SOURCE_PASSWORD" --arg tu "$TARGET_DAV_USER" --arg tp "$TARGET_DAV_PASSWORD" \
    '{name:$n, sourceType:"caldav", sourceConfig:{url:$url, username:$su, password:$sp},
      targetType:"nextcloud", targetConfig:{url:$url, username:$tu, password:$tp}, syncConfig:{domains:$d}}')")"
  id="$(jq -r '.id // empty' <<<"$body" 2>/dev/null)"
  if [ "$code" != "201" ] || [ -z "$id" ]; then
    echo "making the migration ($1) answered $code: ${body:0:300}" >&2
    return 1
  fi
  read -r code body <<<"$(http POST "$API/api/migrations/$id/start" "$APPLY_TOKEN" '{}')"
  if [ "$code" != "200" ]; then
    echo "starting the migration ($1) answered $code: ${body:0:300}" >&2
    return 1
  fi
  echo "$id"
}

# ek_take_back — this section's rows by their names, and everything they wrote.
ek_take_back() {
  local ids id domains domain code out
  ids="$(ek_list "${EK_MAPPINGS} AND status <> 'paused' AND status <> 'done'")" || return 1
  for id in $ids; do
    domains="$(ek_list "SELECT domain FROM scope_selection WHERE mapping_id = '${id}' AND included")" || return 1
    for domain in $domains; do
      read -r code _ <<<"$(http POST "$API/api/migrations/$id/domains/$domain/end?force=true" "$APPLY_TOKEN" '{}')"
      [ "$code" = "200" ] || { echo "ending the ${domain} of migration $id answered $code"; return 1; }
    done
  done
  ek_settled || return 1
  ids="$(ek_list "SELECT target_ref->>'id' FROM item WHERE ${EK_OURS} AND status IN ('copied', 'updated')")" || return 1
  for id in $ids; do
    ek_remove target "$id" || return 1
  done
  ids="$(ek_list "$EK_MAPPINGS")" || return 1
  for id in $ids; do
    read -r code _ <<<"$(http DELETE "$API/api/migrations/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back migration $id answered $code"; return 1 ;; esac
  done
  ids="$(ek_list "SELECT id FROM connection WHERE tenant_id = '${APPLY_TENANT}' AND display_name LIKE '${EK_PREFIX}%'")" || return 1
  for id in $ids; do
    read -r code _ <<<"$(http DELETE "$API/api/connections/$id" "$APPLY_TOKEN")"
    case "$code" in 200|204) ;; *) echo "taking back connection $id answered $code"; return 1 ;; esac
  done
  out="$(ek_dav source PROPFIND "$EK_LIST" -H 'Depth: 1')"
  [ "${out##*$'\n'}" = "207" ] || { echo "listing the demo source's tasks answered ${out##*$'\n'}"; return 1; }
  for id in $(grep -oE 'openmig-gate-ending-[A-Za-z0-9-]+[.]ics' <<<"$out" | sort -u); do
    ek_remove source "${EK_LIST}${id}" || return 1
  done
  return 0
}

if ! ek_take_back; then
  fail_at "what an earlier run of this section left could not be taken back"
fi

# 1. A TASK OF THIS RUN'S OWN, AND THE MIGRATION THAT COPIES IT.
EK_COPIED=""
code="$(ek_put_task "Ownpace gate task ${EK_TASK}")"
case "$code" in
  201|204)
    EK_KEEPS="$(ek_started keeps '["task"]')" || fail_at "the migration that keeps its tasks could not be made and started" ;;
  *)
    echo "putting this run's task in the demo source's list answered ${code}"
    fail_at "this run's own task could not be put in the demo source" ;;
esac
if [ -n "$EK_KEEPS" ]; then
  if ek_wait_pass "$POLLS" "$EK_KEEPS" task none "the first pass over the tasks of (keeps)"; then
    # Its copy, where the ledger says it is, and served there: the take-back
    # removes it by this same path.
    ek_copy="$(q "SELECT target_ref->>'id' FROM item WHERE ${EK_OURS} AND mapping_id = '${EK_KEEPS}' AND status = 'copied' AND ${HREF_EXPR} LIKE '%${EK_TASK}.ics'")"
    out="$(ek_dav target GET "${ek_copy:-/nowhere}")"
    if [ -n "$ek_copy" ] && [ "${out##*$'\n'}" = "200" ]; then
      EK_COPIED=1
      echo "(keeps) made its first pass, and the run's own task is on the destination"
    else
      echo "the run's own task: the ledger names '${ek_copy:-no copy}', and the destination answered ${out##*$'\n'} for it"
      fail_at "the run's own task was not copied, so there is nothing to read back"
    fi
  else
    fail_at "the first pass over the tasks of (keeps) did not finish"
  fi
fi

# 2. THE OTHER MIGRATION, AND EVERYTHING READ BACK while its first pass runs:
# what that pass meets on the destination is there already.
EK_READ=""
if [ -n "$EK_COPIED" ]; then
  EK_ENDS="$(ek_started ends '["calendar", "task"]')" || fail_at "the migration that ends its calendar could not be made and started"
  read -r code body <<<"$(http POST "$API/api/migrations/$EK_KEEPS/confirm" "$APPLY_TOKEN" '{}')"
  if [ "$code" != "202" ] || ! jq -e --arg id "$EK_KEEPS" '.[$id].started == true' >/dev/null 2>&1 <<<"$body"; then
    echo "Read everything back answered $code: ${body:0:300}"
    fail_at "Read everything back did not start"
  else
    i=0
    state=""
    while [ "$i" -lt "$POLLS" ]; do
      read -r code body <<<"$(http GET "$API/api/migrations/$EK_KEEPS/confirmed-list" "$APPLY_TOKEN")"
      state="$(jq -r --arg id "$EK_KEEPS" '.[$id].lastPass.state // empty' <<<"$body" 2>/dev/null)"
      case "$state" in done | failed | stopped) break ;; esac
      sleep "$POLL_SLEEP"
      i=$((i + 1))
    done
    counts="$(jq -r --arg id "$EK_KEEPS" '.[$id] | "\(.verified) of \(.total) verified, \(.byState.yours) there before, \(.byState.missing) missing"' <<<"$body" 2>/dev/null)"
    if [ "$state" != "done" ]; then
      echo "waited $((i * POLL_SLEEP))s for the read-back of (keeps) to say it is done: HTTP $code, it says '${state:-nothing}'"
      fail_at "Read everything back did not finish"
    # Every item is one it verified or one that was there before: none missing,
    # none it could not read, none that differs.
    elif jq -e --arg id "$EK_KEEPS" '.[$id] | .verified >= 1 and .byState.missing == 0 and .verified + .byState.yours == .total' >/dev/null 2>&1 <<<"$body"; then
      EK_READ="$(jq -r --arg id "$EK_KEEPS" '.[$id].verified' <<<"$body")"
      echo "read everything back: done, ${counts}"
    else
      echo "read everything back: done, ${counts:-unread}; by state: $(jq -c --arg id "$EK_KEEPS" '.[$id].byState' <<<"$body" 2>/dev/null)"
      fail_at "the read-back did not find every copy as it was written"
    fi
  fi
fi

# 3. WHAT WAS COPIED AGAIN IS NOT CONFIRMED ANY MORE. Before *Keep copying*,
# after which a change in the source is not written over a copy any more (6).
# First nothing is on its way: a pass that had listed the tasks before the
# change would else be taken for the one that *Sync now* asked for.
EK_TAKES=""
if [ -n "$EK_READ" ]; then
  if ! ek_settled; then
    fail_at "the run's own task was not changed: a pass or a read-back before it did not finish"
  else
    code="$(ek_put_task "Ownpace gate task changed after it was read back")"
    case "$code" in
      201|204) EK_TAKES=1 ;;
      *)
        echo "changing this run's task in the demo source's list answered ${code}"
        fail_at "this run's own task could not be changed in the demo source" ;;
    esac
  fi
fi
if [ -n "$EK_TAKES" ]; then
  kept_was="$(ek_synced "$EK_KEEPS" task)"
  read -r code body <<<"$(http POST "$API/api/migrations/$EK_KEEPS/sync" "$APPLY_TOKEN" '{"type":"delta"}')"
  if [ "$code" != "202" ]; then
    echo "Sync now for (keeps) answered $code: ${body:0:300}"
    fail_at "Sync now did not start a pass over the changed task"
  elif ! ek_wait_pass "$POLLS" "$EK_KEEPS" task "$kept_was" "the pass that Sync now asked for" || ! ek_settled; then
    fail_at "the pass over the changed task did not finish"
  else
    out="$(ek_dav target GET "$ek_copy")"
    says="$(ek_confirmed)"
    if [[ "$out" != *"changed after it was read back"* ]]; then
      echo "the destination answered ${out##*$'\n'} for the run's own task, without the change made in the source"
      fail_at "a change in the source did not reach the copy in the pass that Sync now asked for"
    elif [ "$says" != "unchecked $((EK_READ - 1))" ]; then
      echo "What is confirmed, after the run's own task was copied again: '${says}' (expected 'unchecked $((EK_READ - 1))')"
      fail_at "an answer about an earlier copy still counts for the copy there is now"
    else
      echo "the run's own task was copied again, so it reads Not checked: verified were ${EK_READ}, and now $((EK_READ - 1))"
      read -r code body <<<"$(http POST "$API/api/migrations/$EK_KEEPS/confirm" "$APPLY_TOKEN" '{}')"
      i=0
      while [ "$code" = "202" ] && [ "$i" -lt "$POLLS" ]; do
        says="$(ek_confirmed)"
        [ "$says" = "verified ${EK_READ}" ] && break
        sleep "$POLL_SLEEP"
        i=$((i + 1))
      done
      if [ "$says" = "verified ${EK_READ}" ]; then
        echo "and once everything is read back again it is verified, and verified are ${EK_READ}"
      else
        echo "Read everything back, asked again, answered $code; after $((i * POLL_SLEEP))s it says '${says}' of the run's own task (expected 'verified ${EK_READ}')"
        fail_at "reading everything back again did not check the copy that was made since"
      fi
    fi
  fi
fi

# 4. ONE ENDED, ONE KEPT, each as the API then says it. First no pass is on its
# way, so that the times read below are those of the last one before the tick.
EK_PRESSED=""
if [ -n "$EK_ENDS" ]; then
  if ek_wait_pass "$POLLS" "$EK_ENDS" calendar none "the first pass over the calendar of (ends)" &&
    ek_wait_pass "$POLLS" "$EK_ENDS" task none "the first pass over the tasks of (ends)" && ek_settled; then
    read -r code body <<<"$(http POST "$API/api/migrations/$EK_ENDS/domains/calendar/end" "$APPLY_TOKEN" '{}')"
    ended="$code $(ek_answer <<<"$body")"
    read -r code body <<<"$(http POST "$API/api/migrations/$EK_KEEPS/domains/task/keep" "$APPLY_TOKEN" '{}')"
    kept="$code $(ek_answer <<<"$body")"
    ends_say="$(ek_phase "$EK_ENDS" calendar), $(ek_phase "$EK_ENDS" task)"
    keeps_say="$(ek_phase "$EK_KEEPS" task)"
    if [ "$ended" = "200 true done" ] && [ "$ends_say" = "active done, active active" ]; then
      EK_PRESSED=1
      echo "End for the calendar: it ended, and the migration goes on with its tasks"
    else
      echo "End for the calendar answered '${ended}'; the migration then says '${ends_say}' (expected '200 true done', then 'active done, active active')"
      fail_at "End did not end the one data type it was pressed for"
    fi
    if [ "$kept" = "200 true continuous" ] && [ "$keeps_say" = "continuous continuous" ]; then
      echo "Keep copying for the tasks: they are in the lane that goes on"
    else
      EK_PRESSED=""
      echo "Keep copying for the tasks answered '${kept}'; the migration then says '${keeps_say}' (expected '200 true continuous', then 'continuous continuous')"
      fail_at "Keep copying did not keep the data type it was pressed for"
    fi
  else
    fail_at "End and Keep copying were not pressed: a pass or a read-back before them did not finish"
  fi
fi

# 5. THE NEXT TICK, once both are due. The run's own task changes in the source
# first, for step 6: once more, where the source took the change of step 3.
EK_LEFT=""
if [ -n "$EK_PRESSED" ]; then
  changed=""
  if [ -n "$EK_TAKES" ]; then
    says_was="$(ek_confirmed)"
    code="$(ek_put_task "Ownpace gate task changed after it was kept")"
    case "$code" in
      201|204) changed=1 ;;
      *)
        echo "changing this run's task in the demo source's list, after Keep copying, answered ${code}"
        fail_at "this run's own task could not be changed in the demo source after Keep copying" ;;
    esac
  fi
  calendar_was="$(ek_synced "$EK_ENDS" calendar)"
  beside_was="$(ek_synced "$EK_ENDS" task)"
  kept_was="$(ek_synced "$EK_KEEPS" task)"
  aged="$(ek_list "WITH aged AS (UPDATE run SET started_at = started_at - interval '2 days' WHERE ${EK_OURS} RETURNING 1) SELECT count(*) FROM aged")" || aged=0
  if [ "$aged" = "0" ]; then
    fail_at "the two migrations' last runs could not be dated back, so no tick would find them due"
  elif ek_wait_pass "$EK_TICK_POLLS" "$EK_KEEPS" task "$kept_was" "the tick to run the kept tasks again" &&
    ek_wait_pass "$EK_TICK_POLLS" "$EK_ENDS" task "$beside_was" "the tick to run the tasks beside the ended calendar"; then
    echo "their last runs (${aged}) dated two days back, the tick ran the kept tasks again, and the tasks beside the ended calendar"
    # The whole pass first: the calendar's turn in it could come after the tasks'.
    if ek_settled; then EK_LEFT="$changed"; else fail_at "a pass the tick started did not end"; fi
    calendar_is="$(ek_synced "$EK_ENDS" calendar)"
    ends_say="$(ek_phase "$EK_ENDS" calendar)"
    if [ "$calendar_is" = "$calendar_was" ] && [ "$ends_say" = "active done" ]; then
      echo "and the calendar that ended did not run: its last pass is still the one before End"
    else
      echo "the calendar that ended: its last pass was '${calendar_was}' and is '${calendar_is}', and the API says '${ends_say}'"
      fail_at "what was ended is not as End left it after the next tick"
    fi
  else
    echo "  a tick holds a pass back while other passes take its places: the worker's log, in the evidence, says what each tick did"
    fail_at "what was kept did not run again on the next tick"
  fi
fi

# 6. A CHANGE ON THE OLD SIDE OVERWRITES NOTHING THAT IS KEPT (ADR-0048; the
# owner, 2026-10-05: "Stop overwriting"). The pass says in the run's history
# that it met the change: one that never saw it leaves the copy alone too.
if [ -n "$EK_LEFT" ]; then
  out="$(ek_dav target GET "$ek_copy")"
  says="$(ek_confirmed)"
  met="$(ek_list "SELECT count(*) FROM run_event WHERE detail->>'changedAfterCutover' = '1' AND run_id IN (SELECT id FROM run WHERE ${EK_OURS} AND mapping_id = '${EK_KEEPS}')")" || met="unread"
  if [ "${out##*$'\n'}" != "200" ]; then
    echo "the destination answered ${out##*$'\n'} for the copy of the run's own task, after the tick"
    fail_at "the copy of what is kept could not be read after the tick"
  elif [[ "$out" == *"changed after it was kept"* ]]; then
    echo "the copy of the run's own task has the change made in the source after Keep copying"
    fail_at "a change on the old side was written over the copy of what is kept"
  elif ! [ "$met" -ge 1 ] 2>/dev/null; then
    echo "the run's own task changed in the source after Keep copying, and the passes over (keeps) that say they met it: ${met:-unread} (expected 1)"
    fail_at "the tick's pass over what is kept did not meet the change made in the source"
  elif [ "$says" != "$says_was" ]; then
    echo "What is confirmed of the run's own task was '${says_was}' and is '${says}', and nothing wrote its copy"
    fail_at "what is confirmed of a copy changed without the copy"
  else
    echo "the run's own task changed in the source after Keep copying: the tick's pass met it and overwrote nothing, and it reads '${says}' as before"
  fi
fi

if ek_take_back; then
  echo "the copies, the two migrations, their accounts and the run's task are taken back"
  # 7. EACH OF THE TWO IS FINISHED, AND MAILED. The mail ends with the address
  # of the migration's own page, which has its id.
  for finished in $EK_KEEPS $EK_ENDS; do
    if mail_came "${finished}" "is (finished|afgerond)$"; then
      echo "its organisation was told that migration ${finished} is finished"
    else
      echo "nobody was told that migration ${finished} is finished: no such mail within 20s."
      echo "  The api container's log says why, at '[finish] ${finished}'."
      fail_at "the end of a migration's last data type mailed nobody"
    fi
  done
else
  fail_at "the end-and-keep section could not take back what it added"
fi

# ---------- the status page answers ----------
#
# gatus has NO container healthcheck, and cannot have one: its image is
# `FROM scratch` — no wget, no curl, no shell, and no CLI subcommand. The one
# that used to be there marked a healthy container `unhealthy` forever and was
# the only red thing in E2E (managed) #77.
#
# So the question is asked from here, where curl exists and the port is
# published. This asserts only that gatus is SERVING — not that its lamps are
# green, which depends on STATUS_WEB_URL being an address its container can
# reach and is the operator's call, not this gate's.
# THE CANCEL SIDE (0103 T2). The take-back just DELETEd the organiser copy on
# an armed target — under RFC 6638 exactly the write that fans out CANCEL.
#
# DRAIN THE QUEUE, THEN TRUST THE QUIET (the owner's question, 2026-08-26:
# "how do you know Nextcloud doesn't queue mails to send out later?"). For
# iMIP we know structurally: SCHEDULE-AGENT=CLIENT means the server never
# COMPOSES a message, so there is nothing to queue. But Nextcloud does have
# genuinely queued mail channels — activity digests, calendar reminders —
# they ride background jobs, and this demo runs no cron. A queued mail would
# not send "later"; it would sit until something ran the jobs, invisible to
# a gate that already said PASS. So the gate runs the jobs ITSELF and only
# then believes the silence: "no queue fired yet" becomes "the queue was
# drained and still nothing".
#
# THE JOBS THAT CAN MAIL, BY NAME (workplan 0150; the owner, 2026-10-04). A
# bare cron.php is not a drain. Nextcloud 34 stops asking for jobs once 14
# minutes have passed (`14 * 60` in core/Service/CronService.php, the same at
# v35.0.2, where the five names below are the same jobs too), and this
# demo's queue, which only the gate runs and the owner's migrations keep
# filling, outlasted that in E2E (managed) #232 and #233 alike: 841 s each,
# stopped, not emptied. Named, cron.php runs only these, in seconds, and
# reaches each one: calendar reminders (they mail every attendee of the
# event, which is the canary's way in), activity mail and its digest,
# notification mail, and share reminders. A timed job whose interval has not
# passed since its last run is skipped, named or not (JobList::getNext). And
# every name must be a job this Nextcloud has: a name an upgrade changed
# drains nothing and still exits 0, so a missing one fails here instead. The
# rest of the queue still runs, after the check and not waited for (below).
NC_MAIL_JOBS=(
  'OCA\DAV\BackgroundJob\EventReminderJob'
  'OCA\Activity\BackgroundJob\EmailNotification'
  'OCA\Activity\BackgroundJob\DigestMail'
  'OCA\Notifications\BackgroundJob\SendNotificationMails'
  'OCA\Files_Sharing\SharesReminderJob'
)
if [ -n "$BALANCE_TAG" ]; then
  nc_container="${NEXTCLOUD_CONTAINER:-${COMPOSE_PROJECT}-nextcloud}"
  for job in "${NC_MAIL_JOBS[@]}"; do
    # Read whole, then matched: a `| grep -q` that stops reading early can
    # SIGPIPE the writer, and under pipefail a found job would read as missing.
    listed="$(docker exec -u www-data "$nc_container" php /var/www/html/occ background-job:list \
      --class="$job" --output=json 2>/dev/null || true)"
    case "$listed" in
      *'"class":'*) ;;
      *)
        echo "this Nextcloud has no job ${job}: an upgrade renamed it, or its app is"
        echo "  off. The drain below cannot reach a job it does not name, so the list of"
        echo "  jobs that can mail (NC_MAIL_JOBS, above) needs reading again."
        fail_at "the drain names a job this Nextcloud does not have: ${job}"
        ;;
    esac
  done
  drain_started=$SECONDS
  if ! drain_out="$(docker exec -u www-data "$nc_container" \
      php -f /var/www/html/cron.php -- --verbose "${NC_MAIL_JOBS[@]}" 2>&1)"; then
    echo "the queue drain itself failed — the silence below is UN-drained, and a queued"
    echo "mail could still be sitting behind it (docker exec … php -f cron.php -- --verbose"
    echo "and the jobs that can mail). Its last lines:"
    printf '%s\n' "$drain_out" | tail -5 | sed 's/^/    /'
    fail_at
  else
    drain_ran="$(grep -c '^Starting job ' <<<"$drain_out" || true)"
    echo "drained the jobs that can mail in $((SECONDS - drain_started))s: ${drain_ran} of ${#NC_MAIL_JOBS[@]} ran"
    echo "  (one whose interval has not passed since its last run waits for it)"
  fi
  sched_mail_after="$(curl -fsS --get "${MAILPIT}/api/v1/search" \
    --data-urlencode "query=openmig-attendee-${BALANCE_TAG}" | jq -r '.messages_count // 0')"
  if [ "${sched_mail_after:-0}" -gt 0 ]; then
    echo "THE TAKE-BACK SENT MAIL: ${sched_mail_after} message(s) mention the canary"
    echo "  attendee after removal — deleting a migrated copy must not CANCEL its"
    echo "  attendees (ADR-0043; Schedule-Reply and the neutralised copy are the guards)."
    fail_at
  else
    echo "and nothing after the take-back either — no CANCEL fan-out"
  fi
  # THE REST OF THE QUEUE, NOT WAITED FOR (the owner, 2026-10-04). The full
  # cron.php was also this demo's only housekeeping: trash and version expiry,
  # sync-token pruning and the rest, as it has no cron of its own. It still
  # runs once per gate run, for up to Nextcloud's 14 minutes, but detached: the
  # check above no longer rests on it, so the gate does not wait for it.
  if docker exec -d -u www-data "$nc_container" php -f /var/www/html/cron.php >/dev/null 2>&1; then
    echo "the rest of the demo Nextcloud's jobs run on in the background (cron.php, up to 14 minutes, not waited for)"
  else
    echo "could not start the rest of the demo Nextcloud's jobs in the background (docker exec -d … php -f"
    echo "  cron.php). This demo has no other cron, so its trash, versions and sync tokens wait."
    fail_at
  fi
fi

note "the status page"

status_port="$(smoke_env_value STATUS_PORT)"
STATUS="${SMOKE_STATUS:-http://localhost:${status_port:-3124}}"
if curl -fsS -o /dev/null -m 10 "${STATUS}/health"; then
  echo "status page: answering at ${STATUS}/health"
else
  # Not skipped quietly, for the same reason as mailpit above: gatus is in
  # managed.yml and in the bring-up's service list, so silence here means a
  # service the stack starts is not serving.
  echo "the status page is not answering at ${STATUS}/health"
  echo "  It has no container healthcheck by design (scratch image), so this"
  echo "  probe is the only thing that speaks for it."
  fail_at
fi

# THE LAMP, NOT JUST THE PAGE. `/health` says gatus is serving and nothing about
# whether its lamps tell the truth — and the reference deployment showed a red
# `Identity provider` for a provider that was signing people in (2026-09-06).
# The row probes the provider by its external domain on the container's own
# port; on a fronted stack that name is deliberately NOT aliased on the app
# network (zitadel-network-alias.sh), so from inside gatus it resolved outward
# to the ingress, and nothing answered on that port. managed.yml now carries the
# name on a probe-only network the two containers share. This reads the row the
# way a visitor does — off gatus's own API, the same list the operator's screen
# reads — and requires its newest result to be a pass, so a lamp that lies
# fails the gate instead of teaching the reader to ignore a colour.
#
# gatus probes every row once at start-up, so `unprobed` is a race with a fresh
# container and not a verdict; it is retried for a while before it is one.
idp_lamp=""
for _ in $(seq 1 9); do
  idp_lamp="$(curl -fsS -m 10 "${STATUS}/api/v1/endpoints/statuses" 2>/dev/null \
    | jq -r '[.[] | select(.group == "Ownpace" and .name == "Identity provider")][0]
             | if . == null then "absent — no such row"
               elif ((.results // []) | length) == 0 then "unprobed"
               elif .results[-1].success then "up"
               else "down: "
                 + ((.results[-1].conditionResults // []) | map(.condition + " is " + (.success | tostring)) | join(", "))
                 + " " + ((.results[-1].errors // []) | join("; "))
               end' 2>/dev/null)"
  [ -n "$idp_lamp" ] || idp_lamp="unreadable — gatus's API did not answer or did not parse"
  [ "$idp_lamp" = "unprobed" ] || break
  sleep 10
done
case "$idp_lamp" in
  up)
    echo "status page: the Identity provider lamp is green"
    ;;
  *)
    echo "THE IDENTITY PROVIDER LAMP IS NOT GREEN: ${idp_lamp}"
    echo "  gatus probes \${STATUS_IDP_URL}/debug/ready from inside its own container."
    echo "  The provider answered the bring-up's readiness wait, so a red here is the"
    echo "  probe's address, not the provider — the name has to resolve to the"
    echo "  container from inside gatus (managed.yml, the status-probe network)."
    fail_at
    ;;
esac

# ---------- the cutover door, and the job behind it (0009 T9-T12) ----------
#
# Nothing in either gate had ever pressed the cutover. The appliance has no
# door for it by design (ADR-0026 — the Finish page is a checklist, not a
# button — and the CLI wants a Postgres URL the appliance does not have), so
# the managed stack is the one place the whole chain runs for real: the door
# (POST /api/migrations/{id}/cutover) asks the ledger before it enqueues
# (#1026), the cutover job prepares — a final delta pass, then the §20
# gate — and lands READY_FOR_CUTOVER, and a second press on a ready cutover
# converges instead of failing it (#1024). The two ledger tables carry the
# tenant policies since migration 0055 (#1027); that is asserted here on a
# real app_user, not on PGlite. (The job itself connects as app_user since
# workplan 0138 T1, so the job landing READY is a read and a write through
# the policies too; the SET ROLE below asks the tables directly, whatever the
# job connects as.)
#
# ON THE MAIL MAPPING, deliberately. The VERIFY half above says why: the demo
# mail mapping verifies WARN at score 1 and may proceed to cutover; the DAV
# mapping verifies FAIL on this long-lived stack (191 source items against 75
# on the night this was written), and a preparation there lands FAILED by the
# job's own rule. This proves the chain on a mapping that can pass it; the DAV
# drift is the VERIFY half's to say, not this section's to hide behind.
#
# THE REFUSALS ARE FIXTURES. CUTOVER_IN_PROGRESS and COMPLETED are entered by
# the operator's `execute --yes` and `complete --yes` — a DNS switch and a
# grace period no gate can walk — so those two states are SET in the ledger by
# hand, and only the door's READING of them is asserted: 409, the stable code,
# no run. The transitions into them belong to the CLI's own integration tests.
#
# NET ZERO. One ledger per mapping (uk_cutover_state_mapping) on a stack that
# lives from night to night: a row left behind tonight is tomorrow's "ledger
# already exists". So the ledger is taken back at the end, and a leftover from
# an aborted run is cleared at the start rather than read as a fact.
note "the cutover door — the ledger it asks, the job that converges, the rows app_user cannot see"

CUTOVER_URL="$API/api/migrations/$VERIFY_MAPPING/cutover"
CUTOVER_WHERE="tenant_id='$VERIFY_TENANT' AND mapping_id='$VERIFY_MAPPING'"
ledger_state() { q "SELECT state FROM cutover_state WHERE $CUTOVER_WHERE"; }
ledger_events() { # ledger_events <to_state> — entries into that state, on the trail
  q "SELECT count(*) FROM cutover_event WHERE $CUTOVER_WHERE AND to_state='$1'"
}
# ledger_ready_snapshot — "<state>|<entries into READY_FOR_CUTOVER>", read in ONE
# statement, so from one snapshot. The job writes a transition's trail entry and
# its state in one transaction (tenantCutoverStore), and two separate reads can
# straddle that commit: E2E (managed) #200 read the state just before it
# (PREPARING) and the entries just after it (2), and failed a ledger that had
# converged 0.3 seconds earlier. One statement sees the transition whole or not
# at all.
ledger_ready_snapshot() {
  q "SELECT coalesce((SELECT state FROM cutover_state WHERE $CUTOVER_WHERE),''), (SELECT count(*) FROM cutover_event WHERE $CUTOVER_WHERE AND to_state='READY_FOR_CUTOVER')"
}
ledger_trail() { # the trail, oldest first — printed whenever the ledger did not do what was expected
  q "SELECT to_char(timestamp,'HH24:MI:SS')||' '||coalesce(from_state,'-')||' -> '||to_state||' by '||triggered_by||': '||coalesce(reason,'')||' '||metadata::text FROM cutover_event WHERE $CUTOVER_WHERE ORDER BY timestamp"
}
ledger_take_back() {
  q "DELETE FROM cutover_event WHERE $CUTOVER_WHERE" >/dev/null
  q "DELETE FROM cutover_state WHERE $CUTOVER_WHERE" >/dev/null
}
# cutover_press <label> — one press on the door; sets CUT_CODE and CUT_BODY
cutover_press() {
  read -r CUT_CODE CUT_BODY <<<"$(http POST "$CUTOVER_URL" "$VERIFY_TOKEN" '{}')"
  echo "cutover press ($1): HTTP $CUT_CODE"
  echo "$CUT_BODY"
}

leftover="$(ledger_state)"
if [ -n "$leftover" ]; then
  echo "a cutover ledger already exists for the demo mail mapping (state '$leftover') — a leftover of an aborted run, taken back before anything is read from it"
  ledger_take_back
fi

# 1. No ledger: the door says so, enqueues the preparation, and the job lands READY.
cutover_press "no ledger yet"
CUTOVER_READY=0
if [ "$CUT_CODE" != "202" ]; then
  fail_at "the first press on a mapping with no ledger must be a 202, got $CUT_CODE"
else
  prep="$(jq -r '"\(.enqueued) \(.preparation.from) \(.preparation.resetsToPreparing) \(.preparation.revokesApproval)"' <<<"$CUT_BODY" 2>/dev/null || echo unparsable)"
  [ "$prep" = "cutover-preparation null false false" ] \
    || fail_at "the 202 must say what it enqueued and that no ledger existed: got '$prep'"
  [ -n "$(jq -r '.runId // empty' <<<"$CUT_BODY" 2>/dev/null)" ] \
    || fail_at "the 202 carried no runId — the door enqueued nothing it can name"
  cut_ref="$(jq -r '.runId // empty' <<<"$CUT_BODY" 2>/dev/null)"
  [ -z "$cut_ref" ] || FOLLOWED_REFS="${FOLLOWED_REFS}${FOLLOWED_REFS:+ }${cut_ref}"
  i=0; st=""
  while [ $i -lt "$SYNC_POLLS" ]; do
    st="$(ledger_state)"
    case "$st" in READY_FOR_CUTOVER|FAILED) break ;; esac
    i=$((i + 1)); sleep "$POLL_SLEEP"
  done
  echo "cutover (no ledger yet): the ledger reads '${st:-<no row>}' after $((i * POLL_SLEEP))s"
  case "$st" in
    READY_FOR_CUTOVER)
      CUTOVER_READY=1
      # The trail after a first preparation: one entry into PREPARING (the
      # initialisation) and one into READY_FOR_CUTOVER, verified by the job.
      verified="$(q "SELECT count(*) FROM cutover_event WHERE $CUTOVER_WHERE AND to_state='READY_FOR_CUTOVER' AND metadata->>'verifiedBy'='trigger-job'")"
      [ "$(ledger_events PREPARING)" = "1" ] && [ "$verified" = "1" ] \
        || { ledger_trail; fail_at "a first preparation must leave exactly one entry into PREPARING and one READY_FOR_CUTOVER verified by the job"; }
      ;;
    FAILED)
      ledger_trail
      fail_at "the preparation FAILED on the demo mail mapping — the job's reason is in the trail above (the VERIFY half found this mapping fit to cut over)"
      ;;
    *)
      ledger_trail
      fail_at "the preparation never landed: the ledger reads '${st:-<no row>}' after $((SYNC_POLLS * POLL_SLEEP))s — the run-cutover task did not run, or ran and wrote nothing"
      ;;
  esac
fi

# 2. A second press on a ready cutover: an honest 202 that says the ledger
#    goes back to PREPARING first, and a job that converges on READY again
#    (attempt 2, recorded on the trail) instead of failing a ready cutover.
if [ "$CUTOVER_READY" = "1" ]; then
  cutover_press "second press, on READY_FOR_CUTOVER"
  if [ "$CUT_CODE" != "202" ]; then
    fail_at "a second press on a ready cutover must be a 202 (#1024, #1026), got $CUT_CODE"
  else
    prep="$(jq -r '"\(.preparation.from) \(.preparation.resetsToPreparing) \(.preparation.revokesApproval)"' <<<"$CUT_BODY" 2>/dev/null || echo unparsable)"
    [ "$prep" = "READY_FOR_CUTOVER true false" ] \
      || fail_at "the second 202 must say the ledger was READY_FOR_CUTOVER and resets to PREPARING first: got '$prep'"
    i=0; st=""; ready_entries=""
    while [ $i -lt "$SYNC_POLLS" ]; do
      IFS='|' read -r st ready_entries <<<"$(ledger_ready_snapshot)"
      [ "$ready_entries" = "2" ] && break
      [ "$st" = "FAILED" ] && break
      i=$((i + 1)); sleep "$POLL_SLEEP"
    done
    echo "cutover (second press): the ledger reads '${st:-<no row>}' with $ready_entries entr(y|ies) into READY_FOR_CUTOVER after $((i * POLL_SLEEP))s"
    reset="$(q "SELECT count(*) FROM cutover_event WHERE $CUTOVER_WHERE AND from_state='READY_FOR_CUTOVER' AND to_state='PREPARING' AND metadata->>'retriedBy'='trigger-job' AND metadata->>'attempt'='2'")"
    again="$(q "SELECT count(*) FROM cutover_event WHERE $CUTOVER_WHERE AND to_state='READY_FOR_CUTOVER' AND metadata->>'attempt'='2'")"
    if [ "$st" = "READY_FOR_CUTOVER" ] && [ "$ready_entries" = "2" ] && [ "$reset" = "1" ] && [ "$again" = "1" ]; then
      echo "cutover (second press): converged — READY_FOR_CUTOVER -> PREPARING (attempt 2, by the job) -> READY_FOR_CUTOVER, the first attempt kept on the trail"
    else
      ledger_trail
      fail_at "a second press must converge on READY_FOR_CUTOVER as attempt 2: state '$st', READY entries $ready_entries, reset-by-job entries $reset, ready-as-attempt-2 entries $again"
    fi
  fi
fi

# 3. The two tables the policies missed (migration 0055): as app_user, with no
#    tenant context, the ledger is EMPTY; with the tenant's context it is the
#    tenant's; the owner sees it regardless. Asked of the real Postgres, in
#    one transaction each, the way withTenant() sets the context.
if [ "$CUTOVER_READY" = "1" ]; then
  owner_sees="$(q "SELECT count(*) FROM cutover_state WHERE mapping_id='$VERIFY_MAPPING'")"
  blind_state="$(q "SET ROLE app_user; SELECT count(*) FROM cutover_state" | tail -n1)"
  blind_events="$(q "SET ROLE app_user; SELECT count(*) FROM cutover_event" | tail -n1)"
  scoped_state="$(q "SET ROLE app_user; SELECT set_config('app.current_tenant','$VERIFY_TENANT',true); SELECT count(*) FROM cutover_state WHERE mapping_id='$VERIFY_MAPPING'" | tail -n1)"
  echo "cutover ledger as seen by: owner=$owner_sees  app_user(no context)=$blind_state state/$blind_events events  app_user(tenant context)=$scoped_state"
  [ "$owner_sees" = "1" ] || fail_at "the owner must see the one ledger row it just watched being written, saw $owner_sees"
  [ "$blind_state" = "0" ] && [ "$blind_events" = "0" ] \
    || fail_at "app_user with no tenant context must see NOTHING in cutover_state/cutover_event (0055: ENABLE + FORCE, fail-closed) — saw $blind_state/$blind_events"
  [ "$scoped_state" = "1" ] \
    || fail_at "app_user under the tenant's context must see the tenant's ledger row, saw $scoped_state"
fi

# 4. The refusals, on fixture states (see the header): 409, the stable code,
#    the state named, no run — and a ledger the press left exactly as it was.
if [ "$CUTOVER_READY" = "1" ]; then
  for fixture in "CUTOVER_IN_PROGRESS under_way" "COMPLETED closed"; do
    fx_state="${fixture% *}"; fx_code="${fixture#* }"
    q "UPDATE cutover_state SET state='$fx_state' WHERE $CUTOVER_WHERE" >/dev/null
    before="$(q "SELECT count(*) FROM cutover_event WHERE $CUTOVER_WHERE")"
    cutover_press "fixture $fx_state"
    if [ "$CUT_CODE" != "409" ]; then
      fail_at "a press on $fx_state must be refused 409 (#1026), got $CUT_CODE"
    else
      got="$(jq -r '"\(.error) \(.code) \(.state) \(.runId // "no-run")"' <<<"$CUT_BODY" 2>/dev/null || echo unparsable)"
      [ "$got" = "cutover_refused $fx_code $fx_state no-run" ] \
        || fail_at "the 409 must carry cutover_refused, code $fx_code, state $fx_state and no runId: got '$got'"
    fi
    # The door refused before enqueueing; had it enqueued anyway, the job would
    # refuse the same state and write nothing (#1024) — so the ledger is the
    # observable here, and a short wait gives a wrongly-enqueued run time to show.
    sleep 5
    after="$(q "SELECT count(*) FROM cutover_event WHERE $CUTOVER_WHERE")"
    st="$(ledger_state)"
    [ "$after" = "$before" ] && [ "$st" = "$fx_state" ] \
      || fail_at "a refused press must leave the ledger alone: events $before -> $after, state '$st' (fixture was $fx_state)"
  done
fi

# 5. Taken back, and proved gone (see NET ZERO in the header).
ledger_take_back
left_state="$(q "SELECT count(*) FROM cutover_state WHERE $CUTOVER_WHERE")"
left_events="$(q "SELECT count(*) FROM cutover_event WHERE $CUTOVER_WHERE")"
if [ "$left_state" = "0" ] && [ "$left_events" = "0" ]; then
  echo "cutover: ledger taken back — the demo mail mapping has no cutover again"
else
  fail_at "the cutover ledger was not taken back: $left_state state row(s) and $left_events event(s) remain on the demo mail mapping"
fi

# ---------- the jobs across organisations, as the system role (0138 T3 step 2) ----------
#
# The sync tick, retention and the purge of closed organisations connect as
# `ownpace_system` since workplan 0138 T3 step 2, and so do the split jobs'
# list and every task's audit key: SYSTEM_DATABASE_URL, which the worker
# service carries in place of the owner's DATABASE_URL (managed.yml;
# set-task-env.sh uploaded it until alpha.18). The bring-up asked Postgres,
# before the worker started with the URL, that the role is no
# superuser, may create no role, belongs to no role and has no role belonging
# to it, and refused otherwise, and cleared every setting on the role when it
# set the password; this asks again at the end of the run, when every job
# this run put on its queue has had its turn (a setting a run left on the
# role, `default_transaction_read_only = on` say, shows here as a count), and
# asks whether the one job that runs every minute is still running:
# the tick writes its beat at the end of every run it completes, as the system
# role now, and a role missing a grant the tick needs stops the beat
# (a-system-role-that-is-not-the-owner proves the grants on a throwaway
# database; this is the stack). Five minutes is the readiness route's own
# threshold (GET /api/ready/scheduler, TICK_LATE_AFTER_MS).
note "the jobs across organisations, as the system role (0138 T3 step 2)"
system_role="$(q "SELECT r.rolsuper || '|' || r.rolcreaterole || '|' || r.rolcreatedb || '|' || r.rolreplication || '|' || r.rolbypassrls || '|' || r.rolcanlogin || '|' || (SELECT count(*) FROM pg_auth_members m WHERE m.member = r.oid) || '|' || (SELECT count(*) FROM pg_auth_members m WHERE m.roleid = r.oid) || '|' || (SELECT count(*) FROM pg_db_role_setting s WHERE s.setrole = r.oid AND s.setdatabase IN (0, (SELECT d.oid FROM pg_database d WHERE d.datname = current_database()))) FROM pg_roles r WHERE r.rolname = 'ownpace_system'" 2>&1 | tail -n1)"
if [ "$system_role" = "false|false|false|false|true|true|0|0|0" ]; then
  echo "ownpace_system: no superuser, may create no role or database, does not replicate, BYPASSRLS, logs in, a member of no role and no role a member of it, no setting left on it"
else
  fail_at "ownpace_system is not the role managed migration 0033 made it: '${system_role:-<no such role>}' (superuser|createrole|createdb|replication|bypassrls|login|roles it belongs to|roles that belong to it|settings on it; expected false|false|false|false|true|true|0|0|0)"
fi
tick_beat="$(q "SELECT CASE WHEN now() - beat_at < interval '5 minutes' THEN 'fresh' ELSE 'stale since ' || beat_at::text END FROM sync_tick_beat WHERE task = 'managed-sync-tick'" 2>&1 | tail -n1)"
if [ "$tick_beat" = "fresh" ]; then
  echo "the sync tick beat within the last five minutes, on the system role"
else
  fail_at "the sync tick has not completed a run in five minutes (${tick_beat:-no beat at all}): it connects as ownpace_system since 0138 T3 step 2, so read the worker's log for a refusal naming a table or SYSTEM_DATABASE_URL"
fi
# AND THE TICK THAT BEAT RAN ON pg-boss (workplan 0167 T7). The tick beats
# as `managed-sync-tick`, and as its runner too: `managed-sync-tick-pg-boss`
# is the beat only a tick worked by pg-boss writes, so a fresh one says the
# minute's schedule fires and the worker works it.
if :; then
  runner_beat="$(q "SELECT CASE WHEN now() - beat_at < interval '5 minutes' THEN 'fresh' ELSE 'stale since ' || beat_at::text END FROM sync_tick_beat WHERE task = 'managed-sync-tick-pg-boss'" 2>&1 | tail -n1)"
  if [ "$runner_beat" = "fresh" ]; then
    echo "the sync tick beat within the last five minutes on pg-boss (managed-sync-tick-pg-boss)"
  else
    fail_at "the sync tick has not completed a run on pg-boss in five minutes (${runner_beat:-no beat at all}): is managed-sync-tick scheduled in pgboss.schedule, and does the worker work it? Its log is in the evidence"
  fi
fi

# ---------- the books: one sandbox invoice a night (0111, decision 12) ----------
#
# The owner's widening of decision 12: "can we do some kind of smoke test in
# the nightly, like adding an invoice, paying it, but not sending out the
# invoice". `operator.sh moneybird nightly` makes the night's invoice in the
# Moneybird administration this stack's .env names, as the hourly push makes
# them, sends it by hand, registers a payment for it and reads it back as
# paid, after counting the month's invoices (from 40 of the sandbox's 50 the
# night makes none, and says so). It refuses live and e-mail delivery itself
# (moneybird-nightly.ts, with its tests). With no MONEYBIRD_* key in .env
# there are no books to prove: said beside the verdict, not failed, until the
# owner gives this stack the sandbox's keys. When Moneybird says try later
# (no answer, an unexpected status such as a 404 or a 5xx, or a 429), the
# night asks once more, after 30 s, or after the 429's Retry-After when it is
# two minutes or less; a 429 that asks for longer fails the night at once
# rather than asking early. Asked again, it finds the invoice by its
# reference, sends nothing twice and never posts a payment twice: E2E
# (managed) #260 went red on the sandbox's 404 to reading back the invoice it
# had just numbered, and the next run found it. Twice is red, with both
# answers among its lines.
note "the books: one sandbox invoice a night (0111, decision 12)"
books_out="$("${SCRIPT_DIR}/operator.sh" moneybird nightly 2>&1)"
books_rc=$?
printf '%s\n' "$books_out" | grep -v '^\[operator\]'
if [ "$books_rc" != "0" ]; then
  fail_at "operator.sh moneybird nightly exited $books_rc: the night's sandbox invoice was not made, paid and read back (its lines are above)"
elif grep -q '^Skipped: Moneybird is off' <<<"$books_out"; then
  not_proven "the books: Moneybird is off on this stack, so no sandbox invoice was made, paid and read back"
elif ! grep -q '^Read back as paid\.$\|^Skipped: this month already has' <<<"$books_out"; then
  fail_at "operator.sh moneybird nightly exited 0 without saying the invoice read back as paid or why it skipped"
fi

# ---------- the jobs on pg-boss (workplan 0167 T7) ----------
#
# Last before the verdict, so every job this run caused has been caused: what
# the runner logs and the tasks' image proved on Trigger.dev until alpha.18.
# No job ran is a failure here as no runner at all was there, and
# a pass the smoke followed by its runId is a pg-boss job id that completed.
note "the jobs on pg-boss: every one completed, no runner started, no container of the plane left, the jobs' role fit (0167)"
pgboss_jobs
no_runner_started
plane_gone "at the end"
jobs_role_fit
keep_worker_log || fail_at "the worker's log could not be read, so the evidence holds no account of the jobs"

# ---------- what this stack's memory came to, said and not judged ----------
note "memory, as sampled from the start: each container's highest, and the sum (says nothing to the verdict)"
memory_readout "$MEM_FILE" ""

# ---------- verdict ----------
note "verdict"
api_restart_check "$API_STARTED_AT"
echo "verify: $VERIFY_RESULT   apply: $APPLY_RESULT"
# The gaps first, so a pass names them next to SMOKE PASS and a fail still
# ends on what failed.
if [ -n "$NOT_PROVEN" ]; then
  echo "not proven on this stack (does not fail the run):"
  printf '%s' "$NOT_PROVEN"
fi
if [ "$fail" = "0" ]; then
  echo "SMOKE PASS — evidence in $OUT"
else
  echo "SMOKE FAIL — evidence in $OUT"
  # THE LIST IS THE POINT. Printed after the FAIL line and before the exit, so
  # the last thing on the terminal is what to go and look at rather than an
  # invitation to search a log. Every entry names the section, the line in this
  # file, and the sentence the site chose to add.
  echo ""
  echo "what failed:"
  printf '%s' "$FAIL_REASONS"
  echo ""
  echo "Each line above points at deploy/compose/smoke-managed.sh, and the log"
  echo "of that section in $OUT carries the detail."
fi
exit "$fail"
