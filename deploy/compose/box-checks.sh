#!/usr/bin/env bash
# box-checks.sh — live's machine watched for its owner: the disk, the daily
# duties' last pass, and one summary a day, each sent by mail through
# tell-owner.sh (workplan 0142 T3).
#
# WHY. Both stacks, live and the OTA stack, fill one disk beside the nightly
# gate, and nothing looked at it after the bring-up's preflight. Live's daily
# duties (box-duties.sh) keep promises with clocks on them, the provisioning
# token's first among them, and systemd's OnFailure= tells the owner when a
# run fails but never when no run happens: a timer disabled or never enabled,
# unit copies removed, a machine that was off. This is the part that notices
# what did not happen.
#
# EVERY TEN MINUTES, from live's checkout, on a user timer
# (ownpace-box-checks.timer; the units are in deploy/compose/systemd/, the
# install steps in docs/managed-bring-up.md, "Live's daily duties"):
#
#   the disk     free space on the filesystem of Docker's data root (`docker
#                info`) and on that of live's persisted directory
#                (~/.persistent/<project>), against ALERT_DISK_FREE_GB in live's
#                .env (default 15, the figure the bring-up's preflight warns
#                at). One filesystem holding both is one check. A mail when a
#                filesystem goes below the floor ("Disk below the floor"), when
#                its free space cannot be read two runs in a row ("Disk not
#                read"; one run alone is a Docker daemon restarting, and the
#                journal's), and when it is back at or above the floor ("Disk
#                recovered"): one each time the state changes, never one every
#                ten minutes.
#   the duties   when all of box-duties.sh's duties last passed, from the
#                record it leaves (~/.persistent/<project>/box-duties/last-pass).
#                More than 26 hours ago, or none in the 26 hours since this
#                started watching, is one mail ("Daily duties late"): the dead
#                man's switch. A day's run at 13:17 UTC that failed has had its
#                own mail through OnFailure=; this is the one for the run that
#                never came.
#   the erasures whether an organisation that was closed is still there two
#                hours after the day its data had to go (privacy §9; workplans
#                0085, 0142). The purge runs every hour; when it fails on one, or
#                holds back because of a pass it could not be sure had ended, the
#                worker's log says so and nothing else did. Asked by the purge's
#                own condition; each organisation is told once, by its id, in a
#                mail ("Erasure overdue"), and one more says that none is left
#                ("Erasures up to date").
#   the jobs     whether live's job worker takes the jobs that are due
#                (workplan 0142 T4, on pg-boss since alpha.18). A queue with a
#                job due for ten minutes or more, none of whose jobs started in
#                those ten minutes, while no job runs, is one mail ("Jobs
#                waiting, none running"): the worker is stopped, or takes
#                nothing. A worker with room fetches a due job within seconds,
#                so a quiet night is no stall, and a worker busy at its limit
#                has jobs running. While a hold is on, a deploy's window, it
#                tells nothing. When jobs run again, one more ("Jobs running
#                again").
#   the pooler   clients that have waited a second or more in live's pooler
#                for a server connection (PgBouncer's SHOW POOLS), at two runs
#                in a row: one mail ("Connections waiting"; one run alone is a
#                burst, and the journal's). PgBouncer drops a client that waited
#                query_wait_timeout (120 s), and its request fails. Asked inside
#                the pgbouncer container the way its own healthcheck asks, with
#                the password from that container's environment, which never
#                reaches this shell. When none waits again, one more
#                ("Connections free again").
#
# THE COPY BEFORE AN UPDATE (workplan 0132 T9; the owner, 2026-10-28), every
# run too: it asks copy-before-update.sh delete-if-proven, which deletes the
# copy of live's databases taken before an update once that update is proven,
# by `delete`'s rule and the stricter conditions it adds there. The deletion
# is that script's; this one deletes nothing itself. A copy deleted is one
# mail ("Update proven"), with the files' names in the journal, and while that
# mail is not sent it asks for no other delete. A copy kept is no mail: the
# summary says why. An answer it cannot judge is a NOT DONE and a failed exit,
# never a mail.
#
# THE WEBSITE'S VISITS SO FAR TODAY (workplans 0183 and 0184; the owner,
# 2026-12-21: "I want live stats, not just with each deploy."), every run too:
# it runs `site-visits.sh --today`, which writes today's and yesterday's day
# totals of www.ownpace.eu into live's database for the support page, and
# nothing else: no image, no GoAccess, no report, no totals.tsv. Its refusals
# are its own (live only, WWW_LIVE, the privacy text), and it prints one line,
# the days and the project, never a count; that line goes to the journal. A
# count that fails, is refused, runs past BOX_CHECKS_VISITS_TIMEOUT seconds
# (120 without it) or is not in the checkout is one line in the journal too,
# and nothing more: never a mail and never a failed run, or a count that
# failed every ten minutes would mail every ten minutes. The next run counts
# again, and the daily duty `visits` fails loudly when the database cannot be
# written. It runs last, so a slow count holds back no check and no message.
#
# ONCE A DAY, at its first run from 07:00 UTC, or now with --summary: "Daily
# summary", numbers only. Free space; the duties' last run and last pass,
# their timer, the provisioning token's date (ZITADEL_PAT_EXPIRY), and what the
# duty `images` removed (the record image-prune.sh leaves); the
# size of every database in each stack's postgres (trigger-db's too until
# alpha.18, which removed Trigger.dev), live's and
# the OTA stack's (managed.yml's own name); the five largest volumes of the two
# stacks; on live, the rows of run, run_event, item and app_event, the age of
# the sync tick's beat (0142 T2), whether a hold on new passes is on and since
# when, how many organisations are held on their own and since when the oldest
# (0143 T2d), how many organisations' erasure is overdue, how many the purge passes by
# because their status and closure disagree (0006 §AF, question 7: a count,
# never which) and how many it erased in the last 24 hours, whose two steps by
# hand are then due, the jobs due and running and those that failed in the last 24
# hours, by queue, the warnings and errors of the last 24 hours, by event
# (app_event's names and counts, never a reference or an organisation), the
# pooler's clients waiting now and the longest wait a check saw since the last
# summary (0142 T4), and the copy before an update: none, kept and why, or
# deleted. It is also the channel's proof of life: a
# morning without it means this machine, this timer or the relay is broken.
# One that could not be sent is tried again an hour later, not at every run:
# each try asks both stacks' databases and Docker's volumes again.
#
# WHAT IT REMEMBERS, in ~/.persistent/<project>/box-checks, this account's
# alone (umask 077): each check's last state, when it started watching, the
# day of the last summary and when one last could not be sent, and the line of
# a deleted copy whose mail is not sent yet (copy-proven). A message that
# could not be sent leaves its state as it was, so the next run sends it again
# (the summary, an hour later).
#
# HOW IT READS THE DATABASES. `docker exec` into each stack's postgres
# container, found by their compose labels (the project and the
# service, never a container's name), psql over the container's own socket as
# the owner the image created, the way deploy-live.sh's db_read asks. It sends
# SELECTs only and composes no connection string; docs/rls-guide.md §2 lists
# it among those that hold the owner at the machine, because its counts span
# every organisation. Live's row counts, its counts of organisations and the
# hold are given only when that role passes row security (a superuser), or they
# would count none.
# copy-before-update.sh reads live's database the same way for the copy's
# proof.
#
# NOTHING SECRET, NO ADDRESS. It sends and prints numbers, mount points, the
# names of databases, volumes and duties, release tags, and dates; and in
# "Erasure overdue" the ids of the organisations, which name nobody and which
# the purge's own lines in the worker's log carry. Of the .env's values it
# reads ALERT_DISK_FREE_GB, a number, and ZITADEL_PAT_EXPIRY, a date, and
# prints that date. What a tool said when it failed goes to the journal, not
# into a mail.
#
# LIVE'S ONLY. It refuses a .env that does not carry live's marker exactly
# (stack_is_live), as box-duties.sh does: the OTA stack's maintenance is the
# nightly gate's.
#
# NOT ON OnFailure=. A check that failed every ten minutes would mail every ten
# minutes. Its own failures are in the journal (SyslogIdentifier
# ownpace-box-checks), and the summary's absence says it stopped.
#
# Usage:  ./deploy/compose/box-checks.sh [--summary]
# Exit:   0 everything checked, and every message due sent; 1 something could
#         not be checked, or a message could not be sent (each named; the next
#         run sends it again); 2 refused before any check (not live's .env, the
#         project, ALERT_DISK_FREE_GB, an argument, no tell-owner.sh).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"

ENV_FILE="${SCRIPT_DIR}/.env"
TELL="${SCRIPT_DIR}/tell-owner.sh"
COPY="${SCRIPT_DIR}/copy-before-update.sh"
VISITS="${SCRIPT_DIR}/site-visits.sh"
# How long today's count of the site's visits may take (the header).
VISITS_TIMEOUT="${BOX_CHECKS_VISITS_TIMEOUT:-120}"

# The messages, by the names docs/incident-runbook.md gives their rows
# (a-runbook-for-every-alert reads these lines).
MSG_DISK_LOW='Disk below the floor'
MSG_DISK_UNREAD='Disk not read'
MSG_DISK_OK='Disk recovered'
MSG_DUTIES_LATE='Daily duties late'
MSG_PURGE_OVERDUE='Erasure overdue'
MSG_PURGE_OK='Erasures up to date'
MSG_JOBS_STUCK='Jobs waiting, none running'
MSG_JOBS_OK='Jobs running again'
MSG_POOL_WAIT='Connections waiting'
MSG_POOL_OK='Connections free again'
MSG_SUMMARY='Daily summary'
MSG_UPDATE_PROVEN='Update proven'

# A day's run, and two hours for it to start late and run long.
LATE_AFTER_SECONDS=$((26 * 3600))
# The summary's hour, in UTC: after the appliance nightly's, before the day.
SUMMARY_HOUR=7
# A summary that could not be sent waits this long for its next try.
SUMMARY_RETRY_SECONDS=3600
# What a queue's or an event's count may look like in a line: the names are
# the code's own (pg-boss's queue names; app_event's check), the counts digits.
QUEUES_RE='^(-|[A-Za-z0-9_./-]+ [0-9]+(, [A-Za-z0-9_./-]+ [0-9]+)*)$'
EVENTS_RE='^(-|[a-z][a-z0-9_.-]{0,63} [0-9]+(, [a-z][a-z0-9_.-]{0,63} [0-9]+)*)$'
# Ids of organisations, as Postgres prints them, or none.
UUID_RE='[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}'
IDS_RE="^(${UUID_RE}( ${UUID_RE})*)?\$"

say() { echo "[box-checks] $*"; }
fail_line() { echo "[box-checks] $*" >&2; }
refuse() {
  fail_line "REFUSED: $*"
  fail_line "Nothing was checked."
  exit 2
}

# ---------------------------------------------------------------- before any check --

USAGE='Usage: ./deploy/compose/box-checks.sh [--summary]'
FORCE_SUMMARY=''
[ "$#" -le 1 ] || refuse "one argument at most. ${USAGE}"
case "${1-}" in
  '') ;;
  --summary) FORCE_SUMMARY=1 ;;
  *) refuse "'${1}' is not an argument this takes. ${USAGE}" ;;
esac

[ -f "$ENV_FILE" ] || refuse "no .env beside this script (${ENV_FILE}). These are live's checks, run from live's checkout."
stack_is_live "$ENV_FILE" ||
  refuse "${ENV_FILE} does not carry ${STACK_KIND_KEY} with live's value (workplan 0142 T3). These are live's checks; the OTA stack's are the nightly gate's. Its value, if any, is not printed."
# Prints its own reason when it refuses (env-read.sh).
COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" ||
  refuse "the project this checkout drives could not be settled (the reason is above)"
# The OTA stack's project, managed.yml's own name: the other stack on this disk.
OTA_PROJECT="$(sed -n 's/^name:[[:space:]]*\([^[:space:]#]*\).*/\1/p' "${SCRIPT_DIR}/managed.yml")"
STACKS=("$COMPOSE_PROJECT")
[ -z "$OTA_PROJECT" ] || [ "$OTA_PROJECT" = "$COMPOSE_PROJECT" ] || STACKS+=("$OTA_PROJECT")

FLOOR_GB="$(env_value "$ENV_FILE" ALERT_DISK_FREE_GB 15)"
[[ "$FLOOR_GB" =~ ^[1-9][0-9]{0,5}$ ]] ||
  refuse "ALERT_DISK_FREE_GB in live's .env is not a whole number of GB from 1 (without it, 15)."

[ -x "$TELL" ] || refuse "tell-owner.sh is not beside this script, or cannot be run: nothing could reach the owner."

# The persisted directory is live's own, never one the shell names.
unset MANAGED_ENV_PERSIST_DIR
PERSIST="${HOME}/.persistent/${COMPOSE_PROJECT}"
STATE="${PERSIST}/box-checks"
DUTIES_RECORD="${PERSIST}/box-duties"
umask 077
mkdir -p "$STATE" || refuse "what it remembers has nowhere to go: ${STATE} could not be made (above)."

NOW="$(date -u +%s)"
TODAY="$(date -u -d "@${NOW}" +%F)"
HOUR="$(date -u -d "@${NOW}" +%H)"

# What could not be checked or sent, in words fit for the summary: what a tool
# said goes to the journal only.
PROBLEMS=()

# A tool's stderr is kept apart from what is parsed: a warning on it must not
# become a path or a number.
ERR_FILE="${STATE}/.stderr"
trap 'rm -f "$ERR_FILE"' EXIT

# ------------------------------------------------------------------- helpers --

# capture <command…> — its stdout in OUT and its stderr in ERR_TEXT; its exit
# status. Stdin passes through.
capture() {
  local rc=0
  OUT="$("$@" 2>"$ERR_FILE")" || rc=$?
  ERR_TEXT="$(cat "$ERR_FILE" 2>/dev/null)" || ERR_TEXT=''
  return "$rc"
}

utc() { date -u -d "@$1" +%Y-%m-%dT%H:%M:%SZ; }

state_get() {
  local v=''
  [ ! -f "${STATE}/$1" ] || v="$(sed -n '1p' "${STATE}/$1")"
  printf '%s' "$v"
}
# state_set <name> <value> — written whole or not at all.
state_set() {
  if printf '%s\n' "$2" >"${STATE}/.$1.new" && mv -f "${STATE}/.$1.new" "${STATE}/$1"; then
    return 0
  fi
  PROBLEMS+=("what it remembers about $1 could not be written in ${STATE}")
  return 1
}

# tell <name> <detail> [<when it is sent again>] — one message, the body on
# stdin; true when it was sent.
tell() {
  if "$TELL" "$1" "$2"; then
    say "told the owner: $1: $2"
    return 0
  fi
  PROBLEMS+=("\"$1\" could not be sent (tell-owner.sh); ${3:-the next run sends it again}")
  return 1
}

# record <file> — sets REC_EPOCH, REC_STAMP, REC_RESULT and REC_NAMES from a
# record box-duties.sh left; false when there is none, or it is not one.
record() {
  local line
  REC_EPOCH='' REC_STAMP='' REC_RESULT='' REC_NAMES=''
  [ -f "$1" ] || return 1
  line="$(sed -n '1p' "$1")" || return 1
  read -r REC_EPOCH REC_STAMP REC_RESULT REC_NAMES <<<"$line"
  [[ "$REC_EPOCH" =~ ^[0-9]+$ ]] && [[ "$REC_STAMP" =~ ^[0-9T:Z-]+$ ]] &&
    [[ "$REC_RESULT" =~ ^(passed|failed|interrupted)$ ]] && [[ "$REC_NAMES" =~ ^([a-z,]+|-)$ ]]
}

timer_state() {
  local s=''
  # is-active exits non-zero for every state but active, and says which.
  s="$(systemctl --user is-active ownpace-box-duties.timer 2>/dev/null)" || true
  [[ "$s" =~ ^[a-z-]+$ ]] || s='could not be asked'
  printf '%s' "$s"
}

token_line() {
  local exp e
  exp="$(env_value "$ENV_FILE" ZITADEL_PAT_EXPIRY)"
  if [ -z "$exp" ]; then
    echo "The provisioning token (ZITADEL_PAT_EXPIRY): not in live's .env"
  elif ! [[ "$exp" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]] ||
       ! e="$(date -u -d "$exp" +%s 2>/dev/null)"; then
    echo "The provisioning token (ZITADEL_PAT_EXPIRY): not a date this reads"
  elif [ "$e" -le "$NOW" ]; then
    echo "The provisioning token (ZITADEL_PAT_EXPIRY): ${exp}, past: only a console session can mint the next one (setup-zitadel.sh's 401 message)"
  else
    echo "The provisioning token (ZITADEL_PAT_EXPIRY): ${exp}, $(((e - NOW) / 86400)) days from now"
  fi
}

# ------------------------------------------------------------------- the disk --

# disk_free <path> — sets FREE_GB and MOUNT for the filesystem that holds
# <path>; false, with df's own words on stderr, when df cannot say.
disk_free() {
  local line avail mount
  if ! capture df -P -k -- "$1"; then
    fail_line "df ${1}: ${ERR_TEXT:-${OUT}}"
    return 1
  fi
  line="$(sed -n '2p' <<<"$OUT")"
  # -P: one line, and the mount point is everything from the sixth field on.
  read -r _ _ _ avail _ mount <<<"$line"
  if ! [[ "$avail" =~ ^[0-9]+$ ]] || [ -z "$mount" ]; then
    fail_line "df ${1}: an answer this cannot read: ${line}"
    return 1
  fi
  FREE_GB=$((avail / 1024 / 1024))
  MOUNT="$mount"
}

SEEN_MOUNTS=()
DISK_LINES=()
# check_disk <key> <what> <path> — one filesystem against the floor, and a
# message when its state changes. An empty path is one that was not found.
#
# Its state is ok, low or unread, or unread-once:<the state before>: a first
# run that could not read it. That one is the journal's and a failed exit, not
# a mail: a Docker daemon restarting (unattended upgrades, a boot) would
# otherwise send "Disk not read" and then "Disk recovered" ten minutes later.
# A second run in a row is the mail; a run that reads it compares with the
# state before.
check_disk() {
  local key="$1" what="$2" path="$3" was now m once=''
  was="$(state_get "disk-${key}")"
  case "$was" in
    unread-once:*) once=1; was="${was#unread-once:}" ;;
  esac
  FREE_GB=''
  MOUNT=''
  if [ -n "$path" ] && disk_free "$path"; then
    for m in "${SEEN_MOUNTS[@]}"; do
      if [ "$m" = "$MOUNT" ]; then
        DISK_LINES+=("${what}: on ${MOUNT}, above")
        return 0
      fi
    done
    SEEN_MOUNTS+=("$MOUNT")
    DISK_LINES+=("${MOUNT}: ${FREE_GB} GB free (${what})")
    if [ "$FREE_GB" -lt "$FLOOR_GB" ]; then now=low; else now=ok; fi
  else
    now=unread
    DISK_LINES+=("${what}: not read")
    PROBLEMS+=("the free space of ${what}")
  fi
  if [ "$now" = unread ] && [ "$was" != unread ] && [ -z "$once" ]; then
    say "${what}: not read; a second run in a row that cannot read it tells the owner"
    state_set "disk-${key}" "unread-once:${was}" || true
    return 0
  fi
  if [ "$now" = "$was" ]; then
    [ -z "$once" ] || state_set "disk-${key}" "$now" || true
    return 0
  fi
  case "$now" in
    low)
      tell "$MSG_DISK_LOW" "${MOUNT} has ${FREE_GB} GB free, under ${FLOOR_GB}" <<EOF || return 0
Free space on ${MOUNT}, where ${what} is: ${FREE_GB} GB. The floor is ${FLOOR_GB} GB (ALERT_DISK_FREE_GB in live's .env, 15 without it).

Both stacks and the nightly gate write to this disk. Look first, from ~/${COMPOSE_PROJECT}:
  docker system df
  df -h ${MOUNT}
What grows, and what is safe to remove, is workplan 0143's (section 1). This says it once; the next mail is the one that says it recovered.
EOF
      ;;
    unread)
      tell "$MSG_DISK_UNREAD" "$what" <<EOF || return 0
The free space of ${what} could not be read (df, or docker info for Docker's data root). The journal says what the tool answered:
  journalctl --user -u ownpace-box-checks -n 50 --no-pager
Until it can be read, nothing watches that disk.
EOF
      ;;
    ok)
      if [ -n "$was" ]; then
        tell "$MSG_DISK_OK" "${MOUNT} has ${FREE_GB} GB free, the floor is ${FLOOR_GB}" <<EOF || return 0
Free space on ${MOUNT}, where ${what} is: ${FREE_GB} GB, at or above the floor of ${FLOOR_GB} GB again.
EOF
      fi
      ;;
  esac
  state_set "disk-${key}" "$now" || true
}

# --------------------------------------------------------------- the duties --

DUTIES_LINES=()
check_duties() {
  local since ref age was now since_note=''
  since="$(state_get since)"
  if ! [[ "$since" =~ ^[0-9]+$ ]]; then
    since="$NOW"
    state_set since "$NOW" || true
  fi
  if record "${DUTIES_RECORD}/last-pass"; then
    ref="$REC_EPOCH"
    since_note="They last passed at ${REC_STAMP}."
  else
    ref="$since"
    since_note="No pass is recorded since box-checks.sh started watching, at $(utc "$since")."
  fi
  age=$((NOW - ref))
  [ "$age" -ge 0 ] || age=0
  was="$(state_get duties)"
  if [ "$age" -gt "$LATE_AFTER_SECONDS" ]; then now=late; else now=ok; fi
  [ "$now" != "$was" ] || return 0
  if [ "$now" = late ]; then
    tell "$MSG_DUTIES_LATE" "no pass in $((age / 3600)) hours" <<EOF || return 0
Live's daily duties have not all passed in $((age / 3600)) hours; they run once a day at 13:17 UTC. ${since_note}
A run that failed would have sent "Daily duties failed": this is the run that did not happen, or never finished.

Their timer (ownpace-box-duties.timer): $(timer_state)
$(token_line)

Look first, from ~/${COMPOSE_PROJECT}:
  systemctl --user list-timers ownpace-box-duties.timer --no-pager
  journalctl --user -u ownpace-box-duties -n 200 --no-pager
Until they run, keep the token alive by hand: ./deploy/compose/setup-zitadel.sh --token-only
EOF
  fi
  state_set duties "$now" || true
}

# ------------------------------------------------------------- the erasures --

# check_purge — the closed organisations that are still there two hours after
# the day their data had to go (the header). Sets OVERDUE_LINE for the summary.
#
# The condition is the purge's own (apps/worker/src/jobs/managed-purge-closed.ts)
# with two hours for its hourly run to come by, a deploy's window included:
# scripts/a-disk-that-says-it-is-filling.unit.test.ts holds the two to one. A
# rollback makes what it brought back due from that moment, so the purge has its
# turn first there too. The ids told are remembered: each is told once, another
# one is told whatever the count, and none left is one more. An answer it cannot
# read costs this check and its line, never a mail, and forgets nothing.
check_purge() {
  local su n hours ids was id shown news=''
  OVERDUE_LINE='Organisations whose erasure is overdue: not read'
  ask_live 'the overdue erasures' <<'SQL' || return 0
SELECT (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END
          FROM pg_roles WHERE rolname = current_user),
       count(*),
       coalesce(floor(extract(epoch FROM now() - min(c.purge_after)) / 3600)::bigint, 0),
       coalesce(string_agg(t.id::text, ' ' ORDER BY c.purge_after, t.id), '-')
  FROM tenant t
  JOIN tenant_closure c ON c.tenant_id = t.id
 WHERE t.status = 'closed' AND c.purge_after <= now() - interval '2 hours';
SQL
  IFS='|' read -r su n hours ids <<<"$OUT"
  if [ "$su" = no ]; then
    OVERDUE_LINE='Organisations whose erasure is overdue: not given: the role psql used is bound by row security, and would count none'
    return 0
  fi
  [ "$ids" != - ] || ids=''
  if ! [[ "$su" = yes && "$n" =~ ^[0-9]+$ && "$hours" =~ ^[0-9]+$ && "$ids" =~ $IDS_RE ]] || [ "$(wc -w <<<"$ids")" -ne "$n" ]; then
    fail_line "the overdue erasures: an answer this cannot read"
    PROBLEMS+=("the overdue erasures")
    return 0
  fi
  OVERDUE_LINE="Organisations whose erasure is overdue: ${n}"
  [ "$n" = 0 ] || OVERDUE_LINE+=", the oldest ${hours} hours past its day: live's worker log says why (incident runbook, \"${MSG_PURGE_OVERDUE}\")"
  was="$(state_get purge)"
  for id in $ids; do
    [[ " ${was} " == *" ${id} "* ]] || news=1
  done
  if [ -n "$news" ]; then
    shown="$(tr ' ' '\n' <<<"$ids" | sed -n '1,10s/^/  /p')"
    [ "$n" -le 10 ] || shown+=$'\n'"  and $((n - 10)) more"
    tell "$MSG_PURGE_OVERDUE" "${n} closed and not erased, the oldest ${hours} hours past its day" <<EOF || return 0
An organisation that is closed is erased on the day it was given: the privacy policy promises it (section 9), and the purge looks every hour, whatever the hold. ${n} closed organisation(s) are still here more than two hours past that day, the oldest by ${hours} hours. By id:

${shown}

The purge failed on it, held back because of a pass it could not be sure had ended, or did not run. Live's worker says which, by the id. Look first, from ~/${COMPOSE_PROJECT}:
  docker compose -f deploy/compose/managed.yml logs --since 3h worker 2>&1 | grep -F '[purge]'
  ./deploy/compose/operator.sh jobs failures managed-purge-closed
This says it once for each organisation; the last mail is the one that says none is overdue.
EOF
  elif [ "$n" = 0 ] && [ -n "$was" ]; then
    tell "$MSG_PURGE_OK" 'none overdue' <<EOF || return 0
No organisation that was closed is past the day its data had to go any more.

Two steps by hand follow an erasure: its Google addresses off Google's list of test users, and its members' sign-in accounts (docs/operator-runbook.md, "Access, and the part only they can do").
EOF
  fi
  [ "$ids" = "$was" ] || state_set purge "$ids" || true
}

# ------------------------------------------------- the copy before an update --

# What copy-before-update.sh delete-if-proven may put in its one line: times
# in deploys.log's format, release tags, counts, and nothing else.
ISO_RE='^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$'
TAG_RE='^[A-Za-z0-9][A-Za-z0-9._-]*$'
COPY_LINE='The copy before an update: not read'

# deleted_fields <line> — sets D_TAKEN, D_BEFORE, D_TOOK, D_TAG, D_PASSES and
# D_FILES from the line delete-if-proven prints when it deleted the copy;
# false when it is not that line, field by field.
deleted_fields() {
  local kind
  IFS=$'\t' read -r kind D_TAKEN D_BEFORE D_TOOK D_TAG D_PASSES D_FILES <<<"$1"
  [ "$kind" = deleted ] && [ "$(wc -l <<<"$1")" -eq 1 ] &&
    [[ "$D_TAKEN" =~ $ISO_RE ]] && [[ "$D_TOOK" =~ $ISO_RE ]] &&
    [[ "$D_BEFORE" =~ $TAG_RE ]] && [[ "$D_TAG" =~ $TAG_RE ]] &&
    [[ "$D_PASSES" =~ ^[1-9][0-9]*$ ]] && [[ "$D_FILES" =~ ^[1-9][0-9]*$ ]]
}

# tell_proven <line> — "Update proven", from a deleted copy's line; true when
# it was sent.
tell_proven() {
  deleted_fields "$1" || return 1
  tell "$MSG_UPDATE_PROVEN" "$D_TAG" 'the next run sends it again, and asks for no other delete until it is sent' <<EOF
The update to ${D_TAG} is proven, by the rule of ./deploy/compose/copy-before-update.sh delete and the box checks' own: the deploy of ${D_TAG} took at ${D_TOOK} (deploys.log), the hold that covered it was lifted at least an hour ago and no hold is on now, the checkout is at the commit that took, and ${D_PASSES} pass(es) that started after it succeeded and have a data type of their migration completed.

So the copy of live's databases taken at ${D_TAKEN}, before ${D_BEFORE}, is deleted, as that command deletes it: ${D_FILES} file(s). Live holds no copy until the next deploy takes one; a bad update from here is fixed forward with a new tag.

Nothing to do. The files' names are in the journal:
  journalctl --user -u ownpace-box-checks -n 50 --no-pager
To keep the next copy until you delete it yourself: COPY_DELETE_WHEN_PROVEN=false in live's .env.
EOF
}

# copy_reason <code> — why delete-if-proven kept the copy, in the summary's
# words; false for a code it does not give.
copy_reason() {
  case "$1" in
    no-note) echo "files without a copy's note (a dump by hand), each deleted by its own age after day 6" ;;
    off) echo 'COPY_DELETE_WHEN_PROVEN is false: deleting it is yours (copy-before-update.sh delete)' ;;
    no-took) echo 'no deploy has taken since it was taken' ;;
    did-not-take) echo 'the last deploy since it was taken did not take' ;;
    hold-on) echo 'the hold that covered the deploy is still on: lift it after looking' ;;
    no-pass) echo 'no pass that started after the deploy has succeeded yet: ./deploy/compose/live-pass-check.sh starts one' ;;
    unfinished) echo 'passes since the deploy succeeded, but none has a data type of its migration completed yet' ;;
    held) echo 'a hold is on now: the box checks delete nothing while one is' ;;
    grace) echo 'proven, and deleted once an hour has passed since the hold was last lifted' ;;
    head-moved) echo 'the checkout is not at the commit the deploy took' ;;
    unlisted) echo 'a file beside it is not in its note: delete it yourself (copy-before-update.sh delete), or day 6 does' ;;
    *) return 1 ;;
  esac
}

# unread_code <code> — whether delete-if-proven gives it when it cannot tell.
unread_code() {
  case "$1" in
    note-time | log-unread | log-garbled | db | answer | not-superuser | git | switch | note-unread | delete-incomplete) return 0 ;;
  esac
  return 1
}

# check_copy — copy-before-update.sh delete-if-proven, its one line read and
# nothing else of what it printed: COPY_LINE for the summary, one mail for a
# copy deleted, and a NOT DONE for an answer it cannot judge. A deleted copy's
# line is kept (copy-proven) until its mail is sent, and no other delete is
# asked for while it is.
check_copy() {
  local pending rc=0 kind='' code='' taken='' before='' day='' reason l
  pending="$(state_get copy-proven)"
  if [ -n "$pending" ]; then
    if ! deleted_fields "$pending"; then
      PROBLEMS+=("the copy before an update: copy-proven in what it remembers is not a line it wrote; nothing more is deleted until that file is gone")
      return 0
    fi
    if ! tell_proven "$pending"; then
      COPY_LINE="The copy before an update: deleted (the update to ${D_TAG} is proven); the mail saying so is not sent yet"
      return 0
    fi
    state_set copy-proven '' || return 0
  fi
  if [ ! -x "$COPY" ]; then
    PROBLEMS+=("the copy before an update: copy-before-update.sh is not beside this script, or cannot be run")
    return 0
  fi
  capture "$COPY" delete-if-proven </dev/null || rc=$?
  if [ "$(wc -l <<<"$OUT")" -eq 1 ]; then
    IFS=$'\t' read -r kind code taken before day <<<"$OUT"
  fi
  if [ "$rc" -eq 0 ] && [ "$OUT" = none ]; then
    COPY_LINE='The copy before an update: none here'
  elif [ "$rc" -eq 0 ] && [ "$kind" = kept ] && reason="$(copy_reason "$code")" &&
    [[ "$taken" =~ $ISO_RE || "$taken" = - ]] && [[ "$before" =~ $TAG_RE || "$before" = - ]] &&
    [[ "$day" =~ ^[1-9][0-9]*$ || "$day" = - ]]; then
    COPY_LINE="The copy before an update: taken ${taken}, before ${before}, day ${day} of at most 7: kept, ${reason}"
  elif [ "$rc" -eq 0 ] && deleted_fields "$OUT"; then
    # The files it deleted, by name, for the journal.
    while IFS= read -r l; do [ -z "$l" ] || fail_line "$l"; done <<<"$ERR_TEXT"
    # Kept before the mail is tried: a deletion is told, by this run or the next.
    state_set copy-proven "$OUT" || true
    if tell_proven "$OUT"; then
      state_set copy-proven '' || true
      COPY_LINE="The copy before an update: deleted at $(utc "$NOW"): the update to ${D_TAG} is proven"
    else
      COPY_LINE="The copy before an update: deleted (the update to ${D_TAG} is proven); the mail saying so is not sent yet"
    fi
  elif [ "$rc" -eq 1 ] && [ "$kind" = unread ] && [ -z "$taken" ] && unread_code "$code"; then
    while IFS= read -r l; do [ -z "$l" ] || fail_line "$l"; done <<<"$ERR_TEXT"
    PROBLEMS+=("the copy before an update: whether its update is proven (${code})")
  else
    # Nothing of what it printed on stdout goes anywhere: it is not a line
    # this reads.
    fail_line "copy-before-update.sh delete-if-proven (exit ${rc}): ${ERR_TEXT:-it said nothing}"
    PROBLEMS+=("the copy before an update: copy-before-update.sh delete-if-proven answered nothing this reads (exit ${rc})")
  fi
}

# ------------------------------------------ the website's visits so far today --

# count_visits — site-visits.sh --today, its one line to the journal. Whatever
# it answers, this run's own result and its messages are untouched: a count
# that did not happen is said once in the journal, and the next run counts again.
count_visits() {
  local rc=0 line
  if ! [[ "$VISITS_TIMEOUT" =~ ^[1-9][0-9]*$ ]]; then
    say "visits: not counted: BOX_CHECKS_VISITS_TIMEOUT is not a whole number of seconds"
    return 0
  fi
  if [ ! -x "$VISITS" ]; then
    say "visits: not counted: site-visits.sh is not beside this script, or cannot be run"
    return 0
  fi
  capture timeout --kill-after=10 "$VISITS_TIMEOUT" "$VISITS" --today </dev/null || rc=$?
  if [ "$rc" -eq 0 ]; then
    line="${OUT##*$'\n'}"
    say "visits: ${line#\[site-visits\] }"
  elif [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ]; then
    say "visits: not counted: it ran past ${VISITS_TIMEOUT}s and was stopped; the next run counts again"
  else
    line="${ERR_TEXT##*$'\n'}"
    say "visits: not counted (exit ${rc}), the next run counts again: ${line#\[site-visits\] }"
  fi
}

# -------------------------------------------------------------- the summary --

# container <project> <service> — sets CONTAINER to the id of that service's
# running container, found by its compose labels, or empty when none runs;
# false when docker could not be asked.
container() {
  CONTAINER=''
  if ! capture docker ps -q --filter "label=com.docker.compose.project=$1" --filter "label=com.docker.compose.service=$2"; then
    fail_line "the containers of ${1}'s ${2} could not be listed: ${ERR_TEXT}"
    return 1
  fi
  CONTAINER="${OUT%%$'\n'*}"
}

# psql_in <container> — the SQL on stdin, as the image's owner over the
# container's own socket. Reads only.
psql_in() {
  docker exec -i "$1" sh -c 'psql -X -q -At -F "|" -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
}

# ask_live <what> — the SQL on stdin, asked of live's database, its answer in
# OUT. False when it could not be asked: why is in the journal, and <what>
# among what could not be read.
ask_live() {
  if ! container "$COMPOSE_PROJECT" postgres </dev/null || [ -z "$CONTAINER" ]; then
    fail_line "${1}: no running postgres in ${COMPOSE_PROJECT} was found"
  elif ! capture psql_in "$CONTAINER"; then
    fail_line "${1}: ${ERR_TEXT}"
  else
    return 0
  fi
  PROBLEMS+=("$1")
  return 1
}

# db_sizes <project> — sets DB_LINE: each database in the stack's postgres, in MB.
db_sizes() {
  local p="$1" svc sizes parts=() joined=''
  for svc in postgres; do
    if ! container "$p" "$svc"; then
      parts+=("${svc}: not read")
      PROBLEMS+=("the databases of ${p}'s ${svc}")
      continue
    fi
    if [ -z "$CONTAINER" ]; then
      parts+=("${svc}: not running here")
      continue
    fi
    if ! capture psql_in "$CONTAINER" <<<"SELECT datname || ' ' || pg_database_size(datname) FROM pg_database WHERE NOT datistemplate ORDER BY datname;"; then
      fail_line "the database sizes in ${p}'s ${svc}: ${ERR_TEXT}"
      parts+=("${svc}: not read")
      PROBLEMS+=("the databases of ${p}'s ${svc}")
      continue
    fi
    sizes="$(awk 'NF == 2 && $2 ~ /^[0-9]+$/ { printf "%s%s %.0f MB", sep, $1, $2 / 1048576; sep = ", " }' <<<"$OUT")"
    parts+=("${svc}: ${sizes:-none}")
  done
  for svc in "${parts[@]}"; do joined+="${joined:+; }${svc}"; done
  DB_LINE="$joined"
}

# live_rows — sets ROWS_LINE and BEAT_LINE: live's rows, and the age of the
# sync tick's beat.
live_rows() {
  local su run ev item app beat
  ROWS_LINE="Live's rows: not read"
  BEAT_LINE="The sync tick's beat: not read"
  if ! container "$COMPOSE_PROJECT" postgres || [ -z "$CONTAINER" ]; then
    fail_line "live's rows: no running postgres in ${COMPOSE_PROJECT} was found"
    PROBLEMS+=("live's rows and the tick's beat")
    return 0
  fi
  if ! capture psql_in "$CONTAINER" <<'SQL'
SELECT (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END
          FROM pg_roles WHERE rolname = current_user),
       (SELECT count(*) FROM run),
       (SELECT count(*) FROM run_event),
       (SELECT count(*) FROM item),
       (SELECT count(*) FROM app_event),
       coalesce((SELECT floor(extract(epoch FROM now() - beat_at))::bigint
                   FROM sync_tick_beat WHERE task = 'managed-sync-tick'), -1);
SQL
  then
    fail_line "live's rows: ${ERR_TEXT}"
    PROBLEMS+=("live's rows and the tick's beat")
    return 0
  fi
  IFS='|' read -r su run ev item app beat <<<"$OUT"
  if [ "$su" != yes ]; then
    ROWS_LINE="Live's rows: not given: the role psql used is bound by row security, and would count no organisation's rows"
  elif [[ "$run" =~ ^[0-9]+$ ]] && [[ "$ev" =~ ^[0-9]+$ ]] && [[ "$item" =~ ^[0-9]+$ ]] && [[ "$app" =~ ^[0-9]+$ ]]; then
    ROWS_LINE="Live's rows: run ${run}, run_event ${ev}, item ${item}, app_event ${app}"
  else
    fail_line "live's rows: an answer this cannot read"
    PROBLEMS+=("live's rows")
  fi
  if [[ "$beat" =~ ^[0-9]+$ ]]; then
    BEAT_LINE="The sync tick's beat: ${beat} seconds old"
  elif [ "$beat" = -1 ]; then
    BEAT_LINE="The sync tick's beat: none recorded"
  else
    PROBLEMS+=("the tick's beat")
  fi
}

# purge_passes_by — sets PURGE_LINE: how many of live's organisations the
# hourly purge passes by because their status and closure disagree, the ones
# its warning names each hour (operator runbook, "An organisation the purge
# passes by"). The condition is findClosuresThatDisagree's in
# packages/managed/src/offboarding.ts, word for word:
# scripts/a-disk-that-says-it-is-filling.unit.test.ts holds the two to one. A
# count, never which: the warning in live's log names each, and a person
# decides which half is right. Its own query, so an answer it cannot read
# costs the summary this line and no other.
purge_passes_by() {
  local su n
  PURGE_LINE='Organisations the purge passes by: not read'
  if ! container "$COMPOSE_PROJECT" postgres || [ -z "$CONTAINER" ]; then
    fail_line "the organisations the purge passes by: no running postgres in ${COMPOSE_PROJECT} was found"
    PROBLEMS+=("the organisations the purge passes by")
    return 0
  fi
  if ! capture psql_in "$CONTAINER" <<'SQL'
SELECT (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END
          FROM pg_roles WHERE rolname = current_user),
       (SELECT count(*)
          FROM tenant t
          LEFT JOIN tenant_closure c ON c.tenant_id = t.id
         WHERE t.status = 'deleting' OR (t.status = 'closed') <> (c.tenant_id IS NOT NULL)
       );
SQL
  then
    fail_line "the organisations the purge passes by: ${ERR_TEXT}"
    PROBLEMS+=("the organisations the purge passes by")
    return 0
  fi
  IFS='|' read -r su n <<<"$OUT"
  if [ "$su" = no ]; then
    PURGE_LINE="Organisations the purge passes by: not given: the role psql used is bound by row security, and would count none"
  elif [ "$su" != yes ]; then
    fail_line "the organisations the purge passes by: an answer this cannot read"
    PROBLEMS+=("the organisations the purge passes by")
  elif [ "$n" = 0 ]; then
    PURGE_LINE='Organisations the purge passes by: 0'
  elif [[ "$n" =~ ^[1-9][0-9]*$ ]]; then
    PURGE_LINE="Organisations the purge passes by: ${n}: their status and closure disagree. The purge's hourly warning in live's log names each, and a person decides which half is right (operator runbook, \"An organisation the purge passes by\")"
  else
    fail_line "the organisations the purge passes by: an answer this cannot read"
    PROBLEMS+=("the organisations the purge passes by")
  fi
}

# erased_lately — sets ERASED_LINE: how many of live's organisations the purge
# erased in the last 24 hours, from the receipts it completes (erasure_record,
# which names nobody). Two steps by hand are due on that day, and nothing else
# says that it has come. Its own query, as above.
erased_lately() {
  local su n
  ERASED_LINE='Organisations erased in the last 24 hours: not read'
  ask_live 'the organisations erased' <<'SQL' || return 0
SELECT (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END
          FROM pg_roles WHERE rolname = current_user),
       (SELECT count(*) FROM erasure_record WHERE purged_at >= now() - interval '24 hours');
SQL
  IFS='|' read -r su n <<<"$OUT"
  if [ "$su" = no ]; then
    ERASED_LINE='Organisations erased in the last 24 hours: not given: the role psql used is bound by row security, and would count none'
  elif [ "$su" = yes ] && [ "$n" = 0 ]; then
    ERASED_LINE='Organisations erased in the last 24 hours: none'
  elif [ "$su" = yes ] && [[ "$n" =~ ^[1-9][0-9]*$ ]]; then
    ERASED_LINE="Organisations erased in the last 24 hours: ${n}. Two steps by hand are due for each: its Google addresses off Google's list of test users, and its members' sign-in accounts (operator runbook, \"Access, and the part only they can do\")"
  else
    fail_line "the organisations erased: an answer this cannot read"
    PROBLEMS+=("the organisations erased")
  fi
}

# hold_on — sets HOLD_LINE: whether a hold on new passes is on
# (platform_pause), and since when. One left on after the work it was for stops
# every migration, and told nobody. Its own query, as above.
hold_on() {
  local su n since hours
  HOLD_LINE='The hold on new passes: not read'
  ask_live 'the hold on new passes' <<'SQL' || return 0
SELECT (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END
          FROM pg_roles WHERE rolname = current_user),
       count(*),
       coalesce(to_char(min(started_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '-'),
       coalesce(floor(extract(epoch FROM now() - min(started_at)) / 3600)::bigint, 0)
  FROM platform_pause
 WHERE ended_at IS NULL;
SQL
  IFS='|' read -r su n since hours <<<"$OUT"
  if [ "$su" = no ]; then
    HOLD_LINE='The hold on new passes: not given: the role psql used is bound by row security, and would see none'
  elif [ "$su" = yes ] && [ "$n" = 0 ] && [ "$since" = - ]; then
    HOLD_LINE='The hold on new passes: none'
  elif [ "$su" = yes ] && [[ "$n" =~ ^[1-9][0-9]*$ && "$since" =~ $ISO_RE && "$hours" =~ ^[0-9]+$ ]]; then
    HOLD_LINE="The hold on new passes: on since ${since}, ${hours} hours: no new pass starts until it is lifted in the app (Support, Hold new passes)"
  else
    fail_line "the hold on new passes: an answer this cannot read"
    PROBLEMS+=("the hold on new passes")
  fi
}

# own_holds — sets OWN_HOLDS_LINE: how many of live's organisations an operator
# holds on their own (organisation_hold, 0143 T2d), and since when the oldest.
# The same mistake on a smaller scale: one left on after the repair it was for
# keeps one tester's migrations still, and only that tester reads of it. A
# count, never which: the list on Support marks each. Its own query, as above.
own_holds() {
  local su n since hours
  OWN_HOLDS_LINE='Organisations held on their own: not read'
  ask_live 'the organisations held on their own' <<'SQL' || return 0
SELECT (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END
          FROM pg_roles WHERE rolname = current_user),
       count(*),
       coalesce(to_char(min(started_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '-'),
       coalesce(floor(extract(epoch FROM now() - min(started_at)) / 3600)::bigint, 0)
  FROM organisation_hold
 WHERE ended_at IS NULL;
SQL
  IFS='|' read -r su n since hours <<<"$OUT"
  if [ "$su" = no ]; then
    OWN_HOLDS_LINE='Organisations held on their own: not given: the role psql used is bound by row security, and would see none'
  elif [ "$su" = yes ] && [ "$n" = 0 ] && [ "$since" = - ]; then
    OWN_HOLDS_LINE='Organisations held on their own: none'
  elif [ "$su" = yes ] && [[ "$n" =~ ^[1-9][0-9]*$ && "$since" =~ $ISO_RE && "$hours" =~ ^[0-9]+$ ]]; then
    OWN_HOLDS_LINE="Organisations held on their own: ${n}, the oldest since ${since}, ${hours} hours: none of their migrations copies until it is lifted in the app (Support, the organisation marked Held, Lift the hold)"
  else
    fail_line "the organisations held on their own: an answer this cannot read"
    PROBLEMS+=("the organisations held on their own")
  fi
}

# images_removed — sets IMAGES_LINE, from the line the daily duty `images`
# leaves of its last run (image-prune.sh says its fields).
images_removed() {
  local line='' f="${PERSIST}/image-prune/last" size='[0-9]+(\.[0-9]+)?' stamp result nameless old cache before after
  IMAGES_LINE='Images and build cache: no run of the duty images is recorded yet'
  [ -e "$f" ] || return 0
  line="$(sed -n '1p' "$f")" || line=''
  read -r _ stamp result nameless old cache before after <<<"$line"
  if ! [[ "$line" =~ ^[0-9]+\ [^\ ]+\ (removed|failed|off)\ [0-9]+\ [0-9]+\ (-|${size}[kMGT]?B)\ (-|${size})\ (-|${size})$ && "$stamp" =~ $ISO_RE ]]; then
    IMAGES_LINE='Images and build cache: not read'
    fail_line "the duty images: its record is not one this reads (${f})"
    PROBLEMS+=("what the duty images removed")
    return 0
  fi
  case "$result" in
    off) IMAGES_LINE="Images and build cache: nothing is removed (IMAGE_PRUNE=false in live's .env)" ;;
    failed) IMAGES_LINE="Images and build cache: the run at ${stamp} failed; the duties' journal says why" ;;
    removed)
      if [ "$cache" = - ]; then cache='build cache removed (how much of it was not read)'; else cache="${cache} of build cache removed"; fi
      IMAGES_LINE="Images and build cache: at ${stamp}, ${nameless} image(s) without a name, ${old} old version(s) and ${cache}"
      if [ "$before" = - ] || [ "$after" = - ]; then
        IMAGES_LINE+='; the free space was not read'
      else
        IMAGES_LINE+="; ${before} GB free before, ${after} GB after"
      fi
      ;;
  esac
}

# largest_volumes — sets VOLUME_LINES: the five largest volumes of the two
# stacks, largest first, with the sizes `docker system df -v` gives them. The
# table is read as Docker prints it; a table it cannot find, or a size in a
# unit it does not know, is "not read", never "none" (AGENTS rule 9).
largest_volumes() {
  local rows sorted rc=0
  VOLUME_LINES='  not read'
  if ! capture docker system df -v; then
    fail_line "docker system df -v: ${ERR_TEXT}"
    PROBLEMS+=("the volumes")
    return 0
  fi
  # Exit 3: no volumes table, or no header row in it; 4: a size it cannot read.
  rows="$(awk -v a="${STACKS[0]}_" -v b="${STACKS[1]:-${STACKS[0]}}_" '
    /^Local Volumes space usage:/ { s = 1; next }
    s == 1 && /^VOLUME NAME/      { s = 2; next }
    s == 2 && NF == 0             { exit }
    s == 2 && (index($1, a) == 1 || index($1, b) == 1) {
      n = $NF; u = $NF
      sub(/[A-Za-z]+$/, "", n); sub(/^[0-9.]+/, "", u)
      m = (u == "B") ? 1 : (u == "kB") ? 1e3 : (u == "MB") ? 1e6 : (u == "GB") ? 1e9 : (u == "TB") ? 1e12 : (u == "PB") ? 1e15 : 0
      if (m == 0 || n !~ /^[0-9]+(\.[0-9]+)?$/) { bad = 1; exit }
      printf "%.0f %s %s\n", n * m, $1, $NF
    }
    END { if (bad) exit 4; if (s < 2) exit 3 }' <<<"$OUT")" || rc=$?
  if [ "$rc" -ne 0 ]; then
    case "$rc" in
      3) fail_line "docker system df -v: no \"Local Volumes space usage:\" table with a VOLUME NAME row in what it printed" ;;
      4) fail_line "docker system df -v: a volume's size this cannot read" ;;
      *) fail_line "docker system df -v: its table could not be read (awk exit ${rc})" ;;
    esac
    PROBLEMS+=("the volumes")
    return 0
  fi
  if [ -z "$rows" ]; then
    VOLUME_LINES='  none of the two stacks'
    return 0
  fi
  sorted="$(sort -rn -k1,1 <<<"$rows")"
  VOLUME_LINES="$(awk 'NR <= 5 { printf "  %s  %s\n", $2, $3 }' <<<"$sorted")"
}

# ------------------------------------------------- the jobs and the pooler --

# check_jobs — whether live's job worker takes the jobs that are due (workplan
# 0142 T4; the header). Sets JOBS_LINE for the summary.
#
# Due is what pg-boss fetches: created or retry, its start_after passed, not
# blocked, in a queue that is not paused. A queue is stuck when a job of it has
# been due for ten minutes or more and none of its jobs started in those ten
# minutes. The worker works every queue of the catalog and, with room, fetches
# a due job within seconds, so on a quiet night nothing waits that long. It is
# told only while no job runs: a worker busy with long runs at its limit
# (MAX_PASSES_IN_FLIGHT + 2) keeps others waiting, and that is not a stall. A
# job counts as running until its own time limit (expire_seconds) has passed;
# one still active after it was taken by a worker that stopped. A hold
# (platform_pause) is a deploy's window, when the worker may be stopped on
# purpose: nothing is told then, and what it remembers stays as it was. An
# answer it cannot read costs this check and its line, never a mail.
check_jobs() {
  local held due running late oldest top nstuck stuck was now
  JOBS_LINE='Jobs: not read'
  if ! container "$COMPOSE_PROJECT" postgres || [ -z "$CONTAINER" ]; then
    fail_line "the jobs: no running postgres in ${COMPOSE_PROJECT} was found"
    PROBLEMS+=("the jobs")
    return 0
  fi
  if ! capture psql_in "$CONTAINER" <<'SQL'
WITH due AS (
  SELECT j.name, j.start_after FROM pgboss.job AS j
   WHERE j.state IN ('created', 'retry') AND NOT j.blocked AND j.start_after <= now()
     AND NOT EXISTS (SELECT 1 FROM pgboss.queue AS q WHERE q.name = j.name AND q.paused_on IS NOT NULL)
), by_queue AS (
  SELECT d.name, count(*) AS n, min(d.start_after) AS oldest,
         NOT EXISTS (SELECT 1 FROM pgboss.job AS s
                      WHERE s.name = d.name AND s.started_on >= now() - interval '10 minutes') AS still
    FROM due AS d
   GROUP BY d.name
), stuck AS (
  SELECT name, n FROM by_queue WHERE still AND oldest <= now() - interval '10 minutes'
)
SELECT (SELECT count(*) FROM platform_pause WHERE ended_at IS NULL),
       (SELECT coalesce(sum(n), 0) FROM by_queue),
       (SELECT count(*) FROM pgboss.job
         WHERE state = 'active' AND started_on + expire_seconds * interval '1 second' > now()),
       (SELECT count(*) FROM pgboss.job
         WHERE state = 'active' AND started_on + expire_seconds * interval '1 second' <= now()),
       coalesce((SELECT floor(extract(epoch FROM now() - min(oldest)))::bigint FROM by_queue), 0),
       coalesce((SELECT string_agg(name || ' ' || n, ', ' ORDER BY n DESC, name)
                   FROM (SELECT name, n FROM by_queue ORDER BY n DESC, name LIMIT 3) AS t), '-'),
       (SELECT count(*) FROM stuck),
       coalesce((SELECT string_agg(name || ' ' || n, ', ' ORDER BY n DESC, name)
                   FROM (SELECT name, n FROM stuck ORDER BY n DESC, name LIMIT 5) AS t), '-');
SQL
  then
    fail_line "the jobs: ${ERR_TEXT}"
    PROBLEMS+=("the jobs")
    return 0
  fi
  IFS='|' read -r held due running late oldest top nstuck stuck <<<"$OUT"
  if ! [[ "$held" =~ ^[0-9]+$ && "$due" =~ ^[0-9]+$ && "$running" =~ ^[0-9]+$ && "$late" =~ ^[0-9]+$ &&
    "$oldest" =~ ^-?[0-9]+$ && "$nstuck" =~ ^[0-9]+$ && "$top" =~ $QUEUES_RE && "$stuck" =~ $QUEUES_RE ]]; then
    fail_line "the jobs: an answer this cannot read"
    PROBLEMS+=("the jobs")
    return 0
  fi
  [ "$oldest" -ge 0 ] || oldest=0
  JOBS_LINE="Jobs: ${due} due, ${running} running"
  [ "$late" = 0 ] || JOBS_LINE+=", ${late} still active past their time limit"
  [ "$due" = 0 ] || JOBS_LINE+="; the oldest due for $((oldest / 60)) minutes, the queues with most: ${top}"
  [ "$nstuck" = 0 ] || JOBS_LINE+="; none started in ten minutes in: ${stuck}"
  if [ "$held" != 0 ]; then
    JOBS_LINE+=" (a hold is on, so nothing is told)"
    return 0
  fi
  was="$(state_get jobs)"
  if [ "$nstuck" = 0 ]; then
    now=ok
  elif [ "$running" = 0 ]; then
    now=stuck
  else
    return 0
  fi
  [ "$now" != "$was" ] || return 0
  case "$now" in
    stuck)
      tell "$MSG_JOBS_STUCK" "${due} due, the oldest for $((oldest / 60)) minutes, none running" <<EOF || return 0
Live's job worker takes none of the jobs that are due: ${due} due, the oldest for $((oldest / 60)) minutes, and none running. No hold is on.

Queues with a job due for ten minutes or more, none of whose jobs started in that time: ${stuck}
Still active past their time limit, taken by a worker that may have stopped: ${late}

Look first, from ~/${COMPOSE_PROJECT}:
  ./deploy/compose/operator.sh jobs
  docker compose -f deploy/compose/managed.yml ps worker
  docker compose -f deploy/compose/managed.yml logs --since 30m worker
This says it once; the next mail is the one that says jobs run again.
EOF
      ;;
    ok)
      if [ "$was" = stuck ]; then
        tell "$MSG_JOBS_OK" "${due} due, ${running} running" <<EOF || return 0
Live's job worker takes the jobs that are due again: ${due} due, ${running} running, and no queue has a job due for ten minutes without one of its jobs starting.
EOF
      fi
      ;;
  esac
  state_set jobs "$now" || true
}

# pool_read — sets POOL_WAITING, the clients that have waited a second or more
# for a server connection, in every pool but the console's own, and
# POOL_MAXWAIT, the longest wait in whole seconds, from PgBouncer's SHOW
# POOLS. A pool's maxwait is how long its oldest waiting client has waited, so
# a pool under a second is a blip, not counted. Asked inside the pgbouncer
# container as its own healthcheck asks (managed.yml): as pgbouncer_auth, a
# stats user (pgbouncer.ini), with PGPASSWORD from that container's
# environment, so the password is never in this shell, an argument or the
# journal. Columns are found by their names in the header. False when it
# cannot be read.
pool_read() {
  local parsed rc=0
  POOL_WAITING='' POOL_MAXWAIT=''
  if ! container "$COMPOSE_PROJECT" pgbouncer || [ -z "$CONTAINER" ]; then
    fail_line "the pooler: no running pgbouncer in ${COMPOSE_PROJECT} was found"
    return 1
  fi
  # shellcheck disable=SC2016 # expanded by the container's shell, not this one
  if ! capture docker exec -i "$CONTAINER" sh -c 'PGPASSWORD="$PGBOUNCER_AUTH_PASSWORD" psql -X -q -A -F "|" -P footer=off -h 127.0.0.1 -p 6432 -U pgbouncer_auth -d pgbouncer' <<<'SHOW POOLS;'; then
    fail_line "the pooler: ${ERR_TEXT}"
    return 1
  fi
  # Exit 3: no header with the columns it needs; 4: a value that is not a count.
  parsed="$(awk -F'|' '
    NR == 1 {
      for (i = 1; i <= NF; i++) {
        if ($i == "database") d = i
        if ($i == "cl_waiting") w = i
        if ($i == "maxwait") m = i
        if ($i == "maxwait_us") u = i
      }
      if (!d || !w || !m) { bad = 3; exit }
      next
    }
    $0 == "" || $d == "pgbouncer" { next }
    {
      if ($w !~ /^[0-9]+$/ || $m !~ /^[0-9]+$/ || (u && $u !~ /^[0-9]+$/)) { bad = 4; exit }
      if ($m >= 1) waiting += $w
      if ($m > longest) longest = $m
    }
    END { if (bad) exit bad; if (NR == 0) exit 3; printf "%d %d\n", waiting, longest }' <<<"$OUT")" || rc=$?
  if [ "$rc" -ne 0 ]; then
    fail_line "the pooler: an answer this cannot read (awk exit ${rc})"
    return 1
  fi
  read -r POOL_WAITING POOL_MAXWAIT <<<"$parsed"
}

# check_pool — clients waiting in live's pooler at two runs in a row (the
# header). Sets POOL_LINE for the summary, and keeps the longest wait a check
# saw since the last summary (pool-longest; a summary sent sets it to 0).
check_pool() {
  local was now seen
  POOL_LINE='The pooler: not read'
  if ! pool_read; then
    PROBLEMS+=("the pooler")
    return 0
  fi
  seen="$(state_get pool-longest)"
  [[ "$seen" =~ ^[0-9]+$ ]] || seen=0
  if [ "$POOL_MAXWAIT" -gt "$seen" ]; then
    seen="$POOL_MAXWAIT"
    state_set pool-longest "$seen" || true
  fi
  POOL_LINE="The pooler: ${POOL_WAITING} clients waiting a second or more now; the longest wait a check saw since the last summary: ${seen} seconds"
  was="$(state_get pool)"
  if [ "$POOL_WAITING" = 0 ]; then
    now=ok
  elif [ "$was" = waiting ]; then
    return 0
  elif [ "$was" = waiting-once ]; then
    now=waiting
  else
    say "the pooler: ${POOL_WAITING} clients waiting; a second run in a row with clients waiting tells the owner"
    state_set pool waiting-once || true
    return 0
  fi
  [ "$now" != "$was" ] || return 0
  if [ "$now" = waiting ]; then
    tell "$MSG_POOL_WAIT" "${POOL_WAITING} clients waiting, the longest for ${POOL_MAXWAIT} seconds" <<EOF || return 0
Clients wait in live's pooler for a database connection, at two checks in a row, ten minutes apart: ${POOL_WAITING} waiting a second or more now, the longest for ${POOL_MAXWAIT} seconds. Every server connection of their pool is in use. PgBouncer drops a client that still waits after 120 seconds (query_wait_timeout), and its request fails.

Look first, from ~/${COMPOSE_PROJECT}:
  ./deploy/compose/operator.sh jobs
  docker compose -f deploy/compose/managed.yml logs --since 30m pgbouncer
A pool's size is pgbouncer.ini's (default_pool_size); the worker runs at most MAX_PASSES_IN_FLIGHT + 2 runs at once (live's .env). This says it once; the next mail is the one that says none waits.
EOF
  elif [ "$was" = waiting ]; then
    tell "$MSG_POOL_OK" "none waiting" <<EOF || return 0
No client waits in live's pooler for a database connection any more.
EOF
  fi
  state_set pool "$now" || true
}

# jobs_failed — sets FAILED_LINE: the jobs that failed in the last 24 hours,
# after their retries, and the five queues with most. pg-boss keeps a failed
# job for days (its retention), so a day's count is whole. Its own query, so
# an answer it cannot read costs the summary this line and no other.
jobs_failed() {
  local n queues
  FAILED_LINE='Jobs failed in the last 24 hours: not read'
  if ! container "$COMPOSE_PROJECT" postgres || [ -z "$CONTAINER" ]; then
    PROBLEMS+=("the jobs that failed")
    return 0
  fi
  if ! capture psql_in "$CONTAINER" <<'SQL'
SELECT coalesce(sum(n), 0),
       coalesce(string_agg(name || ' ' || n, ', ' ORDER BY n DESC, name) FILTER (WHERE rk <= 5), '-')
  FROM (SELECT name, count(*) AS n, row_number() OVER (ORDER BY count(*) DESC, name) AS rk
          FROM pgboss.job
         WHERE state = 'failed' AND completed_on >= now() - interval '24 hours'
         GROUP BY name) AS f;
SQL
  then
    fail_line "the jobs that failed: ${ERR_TEXT}"
    PROBLEMS+=("the jobs that failed")
    return 0
  fi
  IFS='|' read -r n queues <<<"$OUT"
  if ! [[ "$n" =~ ^[0-9]+$ && "$queues" =~ $QUEUES_RE ]]; then
    fail_line "the jobs that failed: an answer this cannot read"
    PROBLEMS+=("the jobs that failed")
    return 0
  fi
  FAILED_LINE="Jobs failed in the last 24 hours: ${n}"
  [ "$n" = 0 ] || FAILED_LINE+=" (the queues with most: ${queues}; ./deploy/compose/operator.sh jobs failures <queue> says why)"
}

# live_events — sets EVENTS_LINE: live's warnings and errors of the last 24
# hours (app_event), how many of each level, and the five events with most. An
# event's name is the code's own word (the table's check); never a reference,
# an organisation or a mapping. Given only when the role passes row security,
# as live's rows are.
live_events() {
  local su errors warnings events
  EVENTS_LINE='Warnings and errors in the last 24 hours: not read'
  if ! container "$COMPOSE_PROJECT" postgres || [ -z "$CONTAINER" ]; then
    PROBLEMS+=("the warnings and errors")
    return 0
  fi
  if ! capture psql_in "$CONTAINER" <<'SQL'
SELECT (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END
          FROM pg_roles WHERE rolname = current_user),
       count(*) FILTER (WHERE level = 'error'),
       count(*) FILTER (WHERE level = 'warn'),
       coalesce((SELECT string_agg(event || ' ' || n, ', ' ORDER BY n DESC, event)
                   FROM (SELECT event, count(*) AS n FROM app_event
                          WHERE at >= now() - interval '24 hours'
                          GROUP BY event ORDER BY n DESC, event LIMIT 5) AS q), '-')
  FROM app_event
 WHERE at >= now() - interval '24 hours';
SQL
  then
    fail_line "the warnings and errors: ${ERR_TEXT}"
    PROBLEMS+=("the warnings and errors")
    return 0
  fi
  IFS='|' read -r su errors warnings events <<<"$OUT"
  if [ "$su" = no ]; then
    EVENTS_LINE='Warnings and errors in the last 24 hours: not given: the role psql used is bound by row security, and would count none'
  elif [ "$su" = yes ] && [[ "$errors" =~ ^[0-9]+$ && "$warnings" =~ ^[0-9]+$ && "$events" =~ $EVENTS_RE ]]; then
    EVENTS_LINE="Warnings and errors in the last 24 hours: ${errors} errors, ${warnings} warnings"
    [ "$events" = - ] || EVENTS_LINE+=" (the events with most: ${events})"
  else
    fail_line "the warnings and errors: an answer this cannot read"
    PROBLEMS+=("the warnings and errors")
  fi
}

summary_due() {
  local tried
  [ -z "$FORCE_SUMMARY" ] || return 0
  [ "$((10#$HOUR))" -ge "$SUMMARY_HOUR" ] || return 1
  [ "$(state_get summary)" != "$TODAY" ] || return 1
  tried="$(state_get summary-failed)"
  if [[ "$tried" =~ ^[0-9]+$ ]] && [ "$((NOW - tried))" -ge 0 ] && [ "$((NOW - tried))" -lt "$SUMMARY_RETRY_SECONDS" ]; then
    say "the summary could not be sent at $(utc "$tried"); it is tried again from $(utc "$((tried + SUMMARY_RETRY_SECONDS))")"
    return 1
  fi
}

send_summary() {
  local body p last_run last_pass databases='' i
  if record "${DUTIES_RECORD}/last-run"; then
    last_run="${REC_STAMP}, ${REC_RESULT}"
    [ "$REC_NAMES" = - ] || last_run+=": ${REC_NAMES//,/, }"
  else
    last_run='none recorded'
  fi
  if record "${DUTIES_RECORD}/last-pass"; then
    last_pass="${REC_STAMP}, $(((NOW - REC_EPOCH) / 3600)) hours ago"
  else
    last_pass='none recorded'
  fi
  for p in "${STACKS[@]}"; do
    db_sizes "$p"
    databases+="  ${p}: ${DB_LINE}"$'\n'
  done
  images_removed
  largest_volumes
  live_rows
  hold_on
  own_holds
  purge_passes_by
  erased_lately
  jobs_failed
  live_events
  body="Live's machine, ${COMPOSE_PROJECT}, at $(utc "$NOW"). Numbers only.

Free space (the floor is ${FLOOR_GB} GB, ALERT_DISK_FREE_GB)
$(printf '  %s\n' "${DISK_LINES[@]}")

The daily duties
  Last run: ${last_run}
  Last pass: ${last_pass}
  Their timer (ownpace-box-duties.timer): $(timer_state)
  $(token_line)
  ${IMAGES_LINE}

Databases, per stack
${databases%$'\n'}

The five largest volumes of the two stacks
${VOLUME_LINES}

On ${COMPOSE_PROJECT}
  ${ROWS_LINE}
  ${BEAT_LINE}
  ${HOLD_LINE}
  ${OWN_HOLDS_LINE}
  ${OVERDUE_LINE}
  ${PURGE_LINE}
  ${ERASED_LINE}
  ${JOBS_LINE}
  ${FAILED_LINE}
  ${EVENTS_LINE}
  ${POOL_LINE}
  ${COPY_LINE}"
  if [ "${#PROBLEMS[@]}" -gt 0 ]; then
    body+="

What could not be read"
    for ((i = 0; i < ${#PROBLEMS[@]}; i++)); do body+=$'\n'"  ${PROBLEMS[$i]}"; done
    body+=$'\n'"The journal has what each tool answered: journalctl --user -u ownpace-box-checks -n 100 --no-pager"
  fi
  if tell "$MSG_SUMMARY" "$TODAY" "a run tries again from $(utc "$((NOW + SUMMARY_RETRY_SECONDS))")" <<<"$body"; then
    state_set summary "$TODAY" || true
    state_set pool-longest 0 || true
  else
    state_set summary-failed "$NOW" || true
  fi
}

# ------------------------------------------------------------------- the run --

DOCKER_ROOT=''
if capture docker info --format '{{.DockerRootDir}}' && [[ "$OUT" =~ ^/[^$'\n']*$ ]]; then
  DOCKER_ROOT="$OUT"
else
  fail_line "docker info: ${ERR_TEXT:-it named no data root}"
fi
check_disk docker "Docker's data root" "$DOCKER_ROOT"
check_disk persistent "live's persisted directory" "$PERSIST"
check_duties
check_copy
check_purge
check_jobs
check_pool
if summary_due; then send_summary; fi
count_visits

if [ "${#PROBLEMS[@]}" -gt 0 ]; then
  for p in "${PROBLEMS[@]}"; do fail_line "NOT DONE: ${p}"; done
  exit 1
fi
say "checked: ${#SEEN_MOUNTS[@]} filesystem(s) against ${FLOOR_GB} GB, the duties' last pass, the copy before an update, the erasures, the jobs, the pooler"
