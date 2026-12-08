#!/usr/bin/env bash
# operator.sh — appoint and list the people who may answer the door, with the
# configuration the script cannot find on its own.
#
# `pnpm --filter @openmig/api operator:list` is the command docs/managed-bring-up.md
# §8c named, and on its own it fails:
#
#   Error: DATABASE_URL (the DB owner connection) is required.
#
# THE DOCUMENTED REMEDY WAS ALSO WRONG, which is why this exists rather than a
# corrected sentence. §8c said to read the value out of the env file:
#
#   DATABASE_URL="$(grep '^DATABASE_URL=' deploy/compose/.env | cut -d= -f2-)"
#
# `deploy/compose/.env` has no such line and never has: managed.yml COMPOSES
# DATABASE_URL for the api service out of POSTGRES_USER, POSTGRES_PASSWORD,
# DB_HOST, DB_PORT and POSTGRES_DB (managed.yml:742). So that grep returns the
# empty string on every stack there has ever been, the assignment succeeds, and
# the script refuses for a reason the operator has just apparently satisfied.
# Found 2026-08-31, by the owner running it on the machine.
#
# This is seed-managed.sh's problem exactly, and this is seed-managed.sh's
# answer: a wrapper that composes what the host cannot inherit. Read that file
# too — its header explains both of the things this gets right:
#
#   The PORT comes from compose, not from a guess. On the reference box an
#   unrelated service owns 5432 while this stack's Postgres is published on
#   55432, so `localhost:5432` is a different database that may well answer.
#
#   It connects DIRECT rather than through the pooler, which is not published
#   to the host anyway. This needs the OWNER connection: `app_user` is granted
#   SELECT on platform_operator and nothing else (migration 0005), which is the
#   whole point of appointing being an act performed at the machine.
#
# Usage — the sub-command and its arguments pass straight through:
#
#   ./deploy/compose/operator.sh list
#   ./deploy/compose/operator.sh add <subject> <email> [note]
#   ./deploy/compose/operator.sh remove <subject>
#   ./deploy/compose/operator.sh memberships <subject>
#   ./deploy/compose/operator.sh leave <subject> <tenant-id>
#   ./deploy/compose/operator.sh leave <subject> --all
#   ./deploy/compose/operator.sh check [kind]
#   ./deploy/compose/operator.sh clean <kind> [--confirm]
#   ./deploy/compose/operator.sh secrets
#   ./deploy/compose/operator.sh secrets rotate
#   ./deploy/compose/operator.sh testers [--list]
#   ./deploy/compose/operator.sh numbers
#   ./deploy/compose/operator.sh moneybird check
#   ./deploy/compose/operator.sh moneybird proof
#   ./deploy/compose/operator.sh moneybird nightly
#   ./deploy/compose/operator.sh measure-google-sync
#   ./deploy/compose/operator.sh jobs
#   ./deploy/compose/operator.sh jobs failures [<task>] [--limit <n>]
#   ./deploy/compose/operator.sh jobs show <run-id>
#   ./deploy/compose/operator.sh jobs cancel <run-id>
#   ./deploy/compose/operator.sh jobs run <task> '<json>' [--despite-hold]
#
# `<subject>` is the OIDC `sub`, never an email: sign in once, call
# `GET /api/me`, and read `userId` back. operator.ts's header says why.
#
# The last three are about MEMBERSHIP, not appointment, and they are here for
# the reason the first three are: `tenant_member` is behind the same row-level
# policies, and asking which organisations one subject is in is a question that
# spans all of them — so it can only be answered over the owner connection, at
# the machine. `leave` never touches `platform_operator`; that separation is
# the whole point, and operator.ts's header carries the rest.
#
# `check` is the same question asked of the whole deployment rather than of one
# person: which organisations have people in them and no owner, which operator
# rows match nobody, what is holding a credential where an address belongs. It
# writes nothing. `clean` resolves the findings that need no decision, and even
# then writes nothing without `--confirm` — see operator-housekeeping.ts, which
# carries a paragraph per check on why it is a question worth asking.
# `check role-below-admin` is a precondition, not a tidy-up: it exits non-zero
# while any membership that grants something is `member` or `viewer`, and is
# run on ownpace-live before the first invitation (workplan 0137 T7), from
# live's own checkout, since this script drives the stack its checkout's .env
# names: `cd ~/ownpace-live && ./deploy/compose/operator.sh check
# role-below-admin`. The full `check` exits 1 too while that check finds
# anything, and pnpm prints its own failure (ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL)
# after the report; the report is still the whole answer, and wrote nothing.
#
# `secrets` asks the one question `check` cannot: not "is this row shaped
# wrongly", which is SQL, but "can this credential still be DECRYPTED", which
# needs the key and therefore TypeScript. A credential encrypted under a key the
# deployment no longer holds looks perfect to every query — it fails only when
# AES-GCM checks the tag, inside somebody's sync pass. It prints no plaintext:
# a verdict, a name, and what to do. Since alpha.32 (workplan 0186 T4) it also
# counts each column's rows by format and by the id of the key that wrote them,
# read from the blobs without decrypting, and says how many only the previous
# key (SECRET_ENCRYPTION_KEY_PREVIOUS, sourced from .env below) reads: the
# proof that a rotation moved every row. Counts and key ids only, never a key.
#
# `secrets rotate` WRITES (workplan 0186 T3): every stored credential that is
# format 1, or format 2 under the previous key, is read and written again as
# format 2 under the current key, one row per transaction, under the row's
# lock (the one a Cirrux refresh takes, ADR-0052), and only if the row still
# holds what was read. A row already on the current key is left, so it is
# safe to run again and carries on after a stop (Ctrl-C stops after the row
# in hand). A row no held key reads is left exactly as it was and listed. It
# prints counts per column, and the ids and labels of what it could not read;
# it exits 1 while a readable row is left behind. It is a step of
# rotate-secret-key.sh's procedure (docs/operator-runbook.md, "Rotating the credentials key"),
# after `begin` and the bring-up. See secret-rotation.ts.
#
# `numbers` is the service's own totals for the operator's eyes (workplan
# 0184): access requests, organisations, members, migration runs and checks,
# each by state, in all and over the last 30 and 7 days, with the
# organisations and memberships an operator is in counted beside them. Counts
# only: it selects no name, address or id, so it prints none. It reads in one
# READ ONLY transaction and rolls it back, so it writes nothing. The numbers are
# private: they stay out of every issue, pull request, commit and repository.
# See operator-numbers.ts.
#
# `links` says how many live grant links an organisation may hold (its tier's
# migrations at the same time, workplan 0108 T8 (d)) and sets another number
# for a burst, through a day or until cleared: see operator-links.ts. Each
# change writes an audit row.
#
# `ceilings` gives one organisation room past its plan (workplan 0180 T4): how
# many migrations may run at the same time and how much data may be moved,
# through a day or until cleared, the higher of the plan's and the room's.
# Past Large, the last plan, that room is what the owner quotes. `--tier`
# clears it. See operator-ceilings.ts. Each change writes an audit row.
#
# `moneybird check` asks the books, not the database (workplan 0111): it reads
# the sales tax rates, the workflows and the financial accounts of the
# administration this checkout's `.env` names in MONEYBIRD_*, and says what
# each VAT treatment resolves to, which workflow invoices would go through,
# and which account a payment through Mollie is booked on (slice 5f). Three
# reads, no invoice, no e-mail.
# With only the token and the administration id set, it lists the ids to pick
# the rest from. See moneybird-check.ts. It queries no table; Postgres must be
# up only because this wrapper composes the owner connection before any verb.
# It exits 1 while its report names something to do.
#
# `moneybird proof` writes, once a month: it makes one invoice the way the
# hourly push does, under the reference `ownpace-proof-{YYYY-MM}`, to Ownpace's
# own proof contact, sent by hand, and says the number Moneybird gave it.
# Running it again that month answers that it exists and makes nothing. It
# refuses before asking Moneybird anything on a stack that runs
# NODE_ENV=production, as live does, or names none, and unless
# MONEYBIRD_DELIVERY is manual: the sandbox allows ten e-mails a month and a
# proof needs none. See moneybird-proof.ts.
#
# `moneybird nightly` is the managed nightly gate's (smoke-managed.sh): one
# sandbox invoice a night, `ownpace-nightly-{YYYY-MM-DD}`, made, paid by a
# registered payment and read back as paid, after counting the month's
# invoices (from 40 of the sandbox's 50 it makes none). Refused as the proof
# is; with Moneybird off it says it skipped and exits 0. When Moneybird says
# try later it asks once more, after 30 s, or after a 429's Retry-After when
# it is two minutes or less (a 429 that asks for longer fails at once rather
# than asking early), and never posts a payment twice. See
# moneybird-nightly.ts.
#
# `jobs` is the operator's view of the jobs on pg-boss (ADR-0054), the only
# runner since alpha.18. Per queue it counts the runs queued, active and failed;
# `failures` lists the newest failed runs with their errors' names and
# messages; `show` and `cancel` take a run's id; `run` queues a run by hand
# (`run-rollback`, or a schedule's run now, with '{}'), refused while the
# operator's hold is open unless --despite-hold. It connects as ownpace_jobs,
# with .env's JOBS_DB_PASSWORD in place of the owner's, on the same port, and
# prints ids, counts and times, never a payload. See operator-jobs.ts.
#
# `measure-google-sync` is the one verb that is not the API's (workplan 0164
# T1): the worker's CLI, apps/worker/src/cli/index.ts, on this same owner
# connection and with this .env loaded, since it reads one migration's Google
# calendars with the key and the Google client in it. It asks Google's
# calendars with PROPFIND and REPORT only, writes nothing, waits for you to
# press Enter between its two readings, and prints counts and status codes
# only, so it starts before the line below that names the port. Run by node,
# not pnpm, so the terminal stays its own. See measure-google-sync.ts.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"
COMPOSE=(docker compose -f "${SCRIPT_DIR}/managed.yml")

if [ "$#" -eq 0 ]; then
  echo "FATAL: no sub-command. Try one of:" >&2
  echo "  ./deploy/compose/operator.sh list" >&2
  echo "  ./deploy/compose/operator.sh add <subject> <email> [note]" >&2
  echo "  ./deploy/compose/operator.sh remove <subject>" >&2
  echo "  ./deploy/compose/operator.sh memberships <subject>" >&2
  echo "  ./deploy/compose/operator.sh leave <subject> <tenant-id>" >&2
  echo "  ./deploy/compose/operator.sh leave <subject> --all" >&2
  echo "  ./deploy/compose/operator.sh check [kind]" >&2
  echo "  ./deploy/compose/operator.sh clean <kind> [--confirm]" >&2
  echo "  ./deploy/compose/operator.sh secrets" >&2
  echo "  ./deploy/compose/operator.sh secrets rotate" >&2
  echo "  ./deploy/compose/operator.sh testers [--list]" >&2
  echo "  ./deploy/compose/operator.sh numbers" >&2
  echo "  ./deploy/compose/operator.sh links <tenant-id> [<n> [--until YYYY-MM-DD] [note] | --tier]" >&2
  echo "  ./deploy/compose/operator.sh ceilings <tenant-id> [<migrations> <data> [--until YYYY-MM-DD] [note] | --tier]" >&2
  echo "  ./deploy/compose/operator.sh close <tenant-id> <window-days> --by <your-subject> --reference <the tester's request>" >&2
  echo "  ./deploy/compose/operator.sh moneybird check" >&2
  echo "  ./deploy/compose/operator.sh moneybird proof" >&2
  echo "  ./deploy/compose/operator.sh moneybird nightly" >&2
  echo "  ./deploy/compose/operator.sh measure-google-sync" >&2
  echo "  ./deploy/compose/operator.sh jobs [failures [<task>] [--limit <n>] | show <run-id> | cancel <run-id> | run <task> '<json>' [--despite-hold]]" >&2
  exit 1
fi

[ -f "$ENV_FILE" ] || {
  echo "FATAL: $ENV_FILE not found — run ./deploy/compose/bootstrap-managed.sh --only env" >&2
  exit 1
}
# This checkout's own stack (workplan 0132 T1). Compose finds Postgres's port
# below, and it follows a COMPOSE_PROJECT_NAME exported in the shell over this
# checkout's .env, so the reader refuses a shell that names the other stack.
# Asked before the .env is sourced, which would hide the mismatch when the file
# names a project.
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
compose_project "${SCRIPT_DIR}" >/dev/null || exit 1
set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is not set in .env — the owner connection needs it}"

hostport="$("${COMPOSE[@]}" port postgres 5432 2>/dev/null | tail -1)"
if [ -z "$hostport" ]; then
  echo "FATAL: could not determine the published host port for postgres." >&2
  echo "       Is it up?  docker compose -f deploy/compose/managed.yml up -d --wait postgres" >&2
  exit 1
fi
# compose answers 0.0.0.0:55432, and 0.0.0.0 is not an address to connect TO.
PGPORT_HOST="${hostport##*:}"

# The worker's verb (see the header): before the line below, so its output is
# counts and status codes and nothing else.
if [ "$1" = "measure-google-sync" ]; then
  DATABASE_URL="postgresql://${POSTGRES_USER:-openmigrate}:${POSTGRES_PASSWORD}@localhost:${PGPORT_HOST}/${POSTGRES_DB:-openmigrate}" \
    exec node "$REPO_ROOT/apps/worker/src/cli/index.ts" "$@"
fi

# Which runner the jobs run on, as the containers are told it (job-runner.sh,
# the one reader; workplan 0167 T7), handed to every verb: `jobs` reads it,
# and `close` cancels a pass on that runner. An empty or absent
# OWNPACE_JOB_RUNNER in .env is managed.yml's default, `pg-boss`, for the api
# and the worker, and operator.ts, like every reader in code, takes an empty
# value for `pg-boss` too; `trigger` is refused here, in one sentence, since
# alpha.18 removed Trigger.dev. The answer is handed on, not the .env's line.
# shellcheck source=deploy/compose/job-runner.sh
. "${SCRIPT_DIR}/job-runner.sh"
if ! job_runner_mode "$SCRIPT_DIR" "$ENV_FILE"; then
  echo "FATAL: ${JOB_RUNNER_WHY}" >&2
  exit 1
fi
export OWNPACE_JOB_RUNNER="$JOB_RUNNER"

echo "[operator] ${POSTGRES_DB:-openmigrate} via localhost:${PGPORT_HOST} (the port compose reports)"

DATABASE_URL="postgresql://${POSTGRES_USER:-openmigrate}:${POSTGRES_PASSWORD}@localhost:${PGPORT_HOST}/${POSTGRES_DB:-openmigrate}" \
  pnpm --dir "$REPO_ROOT" --filter @openmig/api "operator:$1" "${@:2}"
