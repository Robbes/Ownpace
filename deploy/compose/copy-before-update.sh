#!/usr/bin/env bash
# copy-before-update.sh — the one copy of live's databases made right before
# an update, and the rules that delete it (workplan 0139, "the copy before an
# update"; the owner's answers rec-copies (a) and rec-drill (a), 2026-09-28;
# 0132 T6 step 4 and T7).
#
# WHY. During the alpha live keeps no backups (0134 D1), with one exception the
# owner chose on 2026-09-28: "deletes only after proven successful upgrade, so
# we already have one backup copy of what actually works". One copy right
# before each update, deleted once the update is proven, and never kept past
# day 7. The privacy policy (§9) and the Alpha conditions (§6) promise exactly
# that: "until that update is shown to work, and never longer than 7 days".
# Until this script the dump was the owner's step, and nothing deleted one
# (0134 T0 step 4).
#
# WHERE. One directory, on the machine's persistent storage, never in the
# checkout:
#
#   ~/.persistent/<project>/copy-before-update/
#
# beside live's .env and deploys.log (0132 T1). It is readable by this account
# alone, and it holds one copy or nothing. It is NOT taken from the shell
# (MANAGED_ENV_PERSIST_DIR, MANAGED_BACKUP_DIR): the daily backstop looks here
# and nowhere else, so a copy put anywhere else would outlive the promise.
# Every file in it is part of the copy, a dump made there by hand included:
# on live, dump-idp.sh writes here and nowhere else (it sources this file for
# the directory's name; trigger-version.sh backup did too, until alpha.18). It is a DIRECTORY:
# find does not follow a symbolic link it is started on, so behind a link the
# backstop would see no copy and delete nothing. Every script that writes or
# deletes here refuses a link (mount a larger disk at the path instead).
#
# WHAT A COPY HOLDS, taken by `take`, each part read back before it counts:
#
#   the app's database      pg_dump --format=custom of POSTGRES_DB in the
#                           stack's Postgres, read back with that server's own
#                           pg_restore --list
#   the sign-in service's database and the server's roles
#                           dump-idp.sh --dir <this directory>, which reads its
#                           dump back and writes its own note, with the way back
#   (the task runner's database, Trigger.dev's, with --trigger, until
#                           alpha.18 removed Trigger.dev: --trigger is
#                           refused since, and a kept copy that holds such a
#                           dump keeps it, below)
#   copy-before-update.txt  the note, written last: the lines above its first
#                           blank line are read back (taken=, taken_epoch=,
#                           before=, from=); below them, the files, the rule and
#                           the way back
#
# HOW OLD. The copy is as old as its note says. Every other file here, a dump
# by hand or one this copy found when it was taken, is as old as itself, and
# goes by its own age: a copy taken beside an old dump is not old with it.
#
# THE COMMANDS, from live's checkout:
#
#   copy-before-update.sh take [--dry-run] <tag>
#       deploy-live.sh runs it right before its checkout, with the hold on and
#       nothing in flight. It refuses first while the daily duties' timer
#       (ownpace-box-duties.timer, the user unit the bring-up installs) is not
#       active: nothing would delete what it takes. Then it applies the
#       backstop's rule (expire, below): what is past it goes. With no copy
#       here, it takes one. With a copy whose update is not proven, it keeps
#       that one and takes no other: it is the copy of what ran before, and a
#       deploy that did not take may already have migrated the database. It
#       refuses a kept copy on its last day, the 24 hours before the backstop
#       may delete it: the update after it would have no copy from then on, so
#       prove the previous update and delete that copy, or roll back from it,
#       first, or wait until the time it names, when a take deletes it first.
#       A fix that cannot wait: docs/security-fix-fast-path.md, "The copy's
#       last day". The rollback's own deploy, of the release the copy holds
#       (its note's from=), goes ahead and keeps it. With a copy whose update
#       IS proven, it refuses: one copy per update, delete that one first.
#       Files here without a note (a dump by hand) become part of the new copy.
#       A part that fails leaves nothing of that run behind, and what was here
#       before it as it was. --dry-run says which of these it would do,
#       refuses what it would refuse, and writes nothing, not even the
#       directory.
#   copy-before-update.sh delete
#       The owner's step, once the update is proven; live's box checks run the
#       stricter delete-if-proven below every ten minutes. It refuses unless
#       all three hold, each read, never assumed:
#         the LAST line deploys.log (deploy-live.sh's) has at or after the
#           moment the copy was taken says `took`: a deploy that did not take
#           after one that did leaves nothing proven, and the copy is of what
#           ran before both;
#         no hold that began at or before that line is still on (a hold for
#           the next update, begun after it, is not that one);
#         a pass (an initial copy or an incremental one) that started after
#           that line succeeded.
#       The database is read over the Postgres container's own socket, as the
#       owner the image created, which row security never binds; it checks
#       that, and every statement it sends is a SELECT. A database it cannot
#       read proves nothing. So does a note without its time.
#   copy-before-update.sh delete-if-proven
#       box-checks.sh runs it every ten minutes (workplan 0132 T9; the owner,
#       2026-10-28): the delete nobody watches, so never looser than delete.
#       It applies delete's rule unchanged, and then also needs, each read:
#         no hold on at all, the next update's included;
#         live's checkout at the commit the took line names (deploys.log's
#           third column): a deploy since that stopped half-way logs nothing;
#         a pass the rule counts whose migration has a data type completed
#           (migration_status.completed_at) at or after that pass began: a run
#           that halts before its first data type, or pauses every one at its
#           deadline, still closes as succeeded;
#         the hold last lifted, or the took line if that is later, at least
#           an hour ago (COPY_AUTO_GRACE_SECONDS): starting the hold again in
#           that hour keeps the copy;
#         every entry in this directory named in the note (its Files list, an
#           ADDED line, the note itself): a dump made after the copy, or a
#           rollback's since file, keeps the whole copy for the owner or day 6;
#         COPY_DELETE_WHEN_PROVEN in live's .env empty or true: false leaves
#           the delete to the owner, and any other value deletes nothing, as
#           does a line in a form env_value does not read and Compose does.
#       It then deletes as delete does. It prints exactly one line on stdout,
#       the one box-checks.sh reads, and every sentence on stderr. Every
#       statement it sends is a SELECT.
#   copy-before-update.sh expire
#       box-duties.sh's daily backstop. It deletes the copy once its note is
#       older than 6 days less an hour, proven or not, and each other file here
#       once that file is: a run that starts late (the token duty before it
#       takes up to 20 minutes, the timer a minute) still deletes a copy before
#       its seventh day ends, so it is never kept past day 7. The run before the
#       one that deletes it keeps it and fails, saying to roll back from it
#       today if its update is not proven (docs/operator-runbook.md, "The copy
#       before an update"), or to delete it. It reads no database and makes no
#       dump.
#   copy-before-update.sh since
#       The rollback's first step, run with the stack's services stopped and
#       before the restore. It reads, from the database the copy is about to
#       replace, what a rollback would bring back that was erased, closed,
#       reopened, deleted or withdrawn after the copy: every organisation with
#       its status and its closure, every erasure record, the ids of every
#       connection, migration, person and membership, each grant, link and
#       recommendation withdrawn, and each password a person removed from a
#       destination they had connected. It writes them into this directory as
#       since-the-copy-<stamp>.sql, SQL that does it all again in the restored
#       database, in one transaction, and prints the sign-in accounts to remove
#       again. Every statement it sends is a SELECT; the file holds ids and
#       dates, no name, address or credential.
#       And it names each migration that started over after the copy, by its
#       id, with how many copies its owner confirmed: those can be gone from
#       the new account, and the copy's books say that they are there. The
#       file pauses it. What to do with it is in docs/operator-runbook.md, "A
#       migration that started over since the copy". One that was starting over
#       when the copy was taken, and that somebody stopped after it, is named as
#       well, and stopped again.
#
# LIVE ONLY. Each command refuses a .env without live's marker exactly
# (stack_is_live, stack-kind.sh), and a project the reader refuses: the OTA
# stack follows main through the nightly gate and holds no tester's data.
#
# NOTHING SECRET, NO ADDRESS. A copy holds testers' data and the provider's
# password hashes: umask 077, the directory 700. It prints no value from the
# .env, and nothing that runs it may use `set -x`.
#
# A COPY THAT HOLDS THE TASK RUNNER'S DATABASE (workplan 0167 T9). A copy
# taken with --trigger before alpha.18 holds a `triggerdb-*.sql.gz`, named in
# its note's ADDED line or Files list. It is part of that copy still: delete,
# delete-if-proven and expire count it, and delete it with the copy, as they
# did; take keeps it in a kept copy, as it keeps the rest. Nothing restores it
# any more: there is no trigger-db to restore it into, and no release from
# alpha.16 on runs its jobs on Trigger.dev. A rollback from such a copy
# restores the app's database and the sign-in service's, and leaves it
# (docs/operator-runbook.md, "The copy before an update").
#
# Usage:  ./deploy/compose/copy-before-update.sh take [--dry-run] <tag>
#         ./deploy/compose/copy-before-update.sh delete
#         ./deploy/compose/copy-before-update.sh delete-if-proven
#         ./deploy/compose/copy-before-update.sh expire
#         ./deploy/compose/copy-before-update.sh since
# Exit:   0 done, kept, or nothing to do; 1 refused, or a part of a take
#         failed (nothing of that run is left), or expire on the copy's last
#         day; 2 usage. delete-if-proven: 0 none, kept or deleted (one line on
#         stdout says which); 1 cannot tell (unread <code> on stdout) or
#         refused before reading (nothing on stdout); 2 usage.
#
# Sourced (dump-idp.sh), it defines only the directory's
# name, below, and returns before anything runs.

COPY_BEFORE_UPDATE_HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if ! declare -F env_value >/dev/null; then
  # shellcheck source=deploy/compose/env-read.sh
  . "${COPY_BEFORE_UPDATE_HERE}/env-read.sh"
fi

# The note, named once.
COPY_NOTE=copy-before-update.txt
# Older than this many days, less COPY_MARGIN_SECONDS, the backstop deletes
# the copy, proven or not. The margin is for a daily run that starts late: the
# token duty before it takes up to BOX_DUTY_TIMEOUT (20 minutes), the timer a
# minute. With it, a copy is gone before its seventh day ends.
COPY_EXPIRE_DAYS=6
COPY_MARGIN_SECONDS=3600
COPY_EXPIRE_AFTER=$((COPY_EXPIRE_DAYS * 86400 - COPY_MARGIN_SECONDS))
# Older than this, the next daily run deletes the copy: its last day.
COPY_LAST_DAY_AFTER=$((COPY_EXPIRE_AFTER - 86400))
# How long after the hold was last lifted (or after the took line, if that is
# later) the box checks wait before they delete a proven copy (workplan 0132
# T9): time for a look at the new release, and to keep the copy by starting
# the hold again.
COPY_AUTO_GRACE_SECONDS=3600
# The timer that runs that backstop (deploy/compose/systemd/), a user unit.
COPY_BACKSTOP_TIMER=ownpace-box-duties.timer

# copy_before_update_dir — the one directory of the copy, for the project the
# caller set in COMPOSE_PROJECT (the reader's, env-read.sh).
copy_before_update_dir() {
  printf '%s' "${HOME}/.persistent/${COMPOSE_PROJECT}/copy-before-update"
}

# copy_before_update_link_refusal — the sentence every script that writes or
# deletes in the directory refuses a symbolic link there with.
copy_before_update_link_refusal() {
  printf '%s' "$(copy_before_update_dir) is a symbolic link. The copy's directory is a directory on this machine's persistent storage: the daily backstop does not follow a link, so what went through it would never be deleted, and the promise that a copy goes after day 6 would not hold. Replace the link with a directory (mount a larger disk at that path if you need the room). Nothing was written."
}

# Sourced: the definitions above are all a caller needs.
if [ "${BASH_SOURCE[0]}" != "$0" ]; then
  return 0
fi

set -euo pipefail

SCRIPT_DIR="$COPY_BEFORE_UPDATE_HERE"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"
# Live's marker, named once.
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"
# Which runner the jobs run on (workplan 0167 T7), from the one reader.
# shellcheck source=deploy/compose/job-runner.sh
. "${SCRIPT_DIR}/job-runner.sh"

say() { printf '[copy-before-update] %s\n' "$@"; }
fail() { printf '[copy-before-update] %s\n' "$@" >&2; }
refuse() {
  fail "refused: $1"
  shift
  [ "$#" -eq 0 ] || printf '  %s\n' "$@" >&2
  exit 1
}
usage() {
  [ "$#" -eq 0 ] || fail "$1"
  cat >&2 <<'EOF'
usage: ./deploy/compose/copy-before-update.sh take [--dry-run] <tag>
       ./deploy/compose/copy-before-update.sh delete
       ./deploy/compose/copy-before-update.sh delete-if-proven
       ./deploy/compose/copy-before-update.sh expire
       ./deploy/compose/copy-before-update.sh since
(from live's checkout; --help for more)
EOF
  exit 2
}

# ---------------------------------------------------------------- arguments --

CMD="${1:-}"
[ "$#" -eq 0 ] || shift
DRY_RUN=''
TRIGGER=''
TAG=''
case "$CMD" in
  take)
    while [ "$#" -gt 0 ]; do
      case "$1" in
        --dry-run) DRY_RUN=1 ;;
        # Refused below, in its own sentence, once live's checkout is known.
        --trigger) TRIGGER=1 ;;
        -*) usage "unknown option '$1'" ;;
        *)
          [ -z "$TAG" ] || usage "one tag only"
          TAG="$1"
          ;;
      esac
      shift
    done
    [ -n "$TAG" ] || usage "take needs the tag the update moves to"
    # It lands in file names, so it is a release tag's shape and nothing else.
    [[ "$TAG" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || usage "'${TAG}' is not a tag name"
    ;;
  delete | expire | since | delete-if-proven)
    [ "$#" -eq 0 ] || usage "${CMD} takes no arguments"
    ;;
  -h | --help)
    sed -n '2,/^# name, below, and returns before anything runs\.$/p' "${BASH_SOURCE[0]}"
    exit 0
    ;;
  *) usage ;;
esac

# ------------------------------------------------------------ live, and whose --

[ -f "$ENV_FILE" ] ||
  refuse "no .env beside this script (${ENV_FILE}). The copy before an update is live's, and runs from live's checkout."
stack_is_live "$ENV_FILE" ||
  refuse "${ENV_FILE} does not carry ${STACK_KIND_KEY} with live's value (stack-kind.sh). The copy before an update is live's: the OTA stack follows main through the nightly gate and holds no tester's data. Its value, if any, is not printed."
# Prints its own reason when it refuses (env-read.sh).
COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" ||
  refuse "the project this checkout drives could not be settled (the reason is above)."

# --trigger added triggerdb, Trigger.dev's database, for a deploy that started
# its plane at another version. alpha.18 removed Trigger.dev (workplan 0167
# T9), so there is no such database to copy: refused, before anything is read
# or written. alpha.17's deploy-live.sh passes it only when the tag's bring-up
# runs Trigger.dev, which no tag from alpha.16 on does.
if [ -n "$TRIGGER" ]; then
  refuse "--trigger, and Trigger.dev was removed in alpha.18 (workplan 0167 T9): there is no task runner's database to copy. Nothing was read or written." \
    "Run it without --trigger."
fi

COPY_DIR="$(copy_before_update_dir)"
[ ! -L "$COPY_DIR" ] || refuse "$(copy_before_update_link_refusal)"
# Where deploy-live.sh appends its log, read the same way.
DEPLOY_LOG="${MANAGED_ENV_PERSIST_DIR:-$HOME/.persistent/${COMPOSE_PROJECT}}/deploys.log"
DB_CONTAINER="${COMPOSE_PROJECT}-db"
DB_NAME="$(env_value "$ENV_FILE" POSTGRES_DB)"
DB_NAME="${DB_NAME:-openmigrate}"
case "$DB_NAME" in
  '' | *[!A-Za-z0-9_]*) refuse "POSTGRES_DB in ${ENV_FILE} is not a plain database name. Its value is not printed." ;;
esac
# The parts' own scripts must not be pointed anywhere else from the shell
# (trigger-version.sh took its directory and its container from these until
# alpha.18).
unset MANAGED_BACKUP_DIR MANAGED_ENV_PERSIST_DIR TRIGGER_DB_CONTAINER
# A copy holds testers' data and the provider's password hashes.
umask 077

# ------------------------------------------------------------------ reading --

# copy_files — the name of every entry in the directory, one per line, sorted,
# or nothing when there is no directory.
copy_files() {
  [ -d "$COPY_DIR" ] || return 0
  find "$COPY_DIR" -mindepth 1 -maxdepth 1 -printf '%f\n' | LC_ALL=C sort
}

# note_files — the name of every entry the note says is the copy's, one per
# line, sorted: its Files list and each ADDED line, as take wrote them (an
# ADDED line names a task runner's database, added before alpha.18), and the
# note itself. False when the note cannot be read.
note_files() {
  local listed
  listed="$(sed -n -E -e 's/^    ([A-Za-z0-9._-]+)   [0-9]+ bytes.*$/\1/p' \
    -e 's/^database, (triggerdb-[A-Za-z0-9._-]+)[.]$/\1/p' "${COPY_DIR}/${COPY_NOTE}")" || return 1
  LC_ALL=C sort -u <<<"${listed:+${listed}$'\n'}${COPY_NOTE}"
}

# note_value <key> — the key's value in the note's header, above its first
# blank line, or nothing.
note_value() {
  [ -f "${COPY_DIR}/${COPY_NOTE}" ] || return 0
  sed -n "/^\$/q;s/^${1}=//p" "${COPY_DIR}/${COPY_NOTE}"
}

# copy_epoch — the copy's age, as the second it began: the time its note
# says it was taken, or the note's own time, whichever is older. Nothing when
# there is no note.
copy_epoch() {
  local taken mtime
  [ -f "${COPY_DIR}/${COPY_NOTE}" ] || return 0
  mtime="$(stat -c '%Y' -- "${COPY_DIR}/${COPY_NOTE}")"
  taken="$(note_value taken_epoch)"
  if [[ "$taken" =~ ^[0-9]+$ ]] && [ "$taken" -lt "$mtime" ]; then
    printf '%s' "$taken"
  else
    printf '%s' "$mtime"
  fi
}

# copy_day <age in seconds> — which day of its life that is: 1 for its first
# 24 hours.
copy_day() {
  printf '%s' "$(($1 / 86400 + 1))"
}

# past_limit — the minute from which the copy is past its limit: a daily run
# deletes it then, and so does a take. Rounded up, so never early.
past_limit() {
  date -u -d "@$(($(copy_epoch) + COPY_EXPIRE_AFTER + 60))" '+%Y-%m-%d %H:%M UTC'
}

# proof_read <took> — one line, `superuser|holds still on|passes since`, read
# as the owner over the Postgres container's own socket. Reads only. The holds
# are those that began at or before <took>, the deploy's line in deploys.log;
# the passes are the tick's kinds (managed-sync-tick.ts) that started after it
# and succeeded.
proof_read() {
  docker exec -i "$DB_CONTAINER" sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1"' sh "$DB_NAME" <<SQL
SELECT (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END
          FROM pg_roles WHERE rolname = current_user) AS superuser,
       (SELECT count(*) FROM platform_pause
         WHERE ended_at IS NULL AND started_at <= '${1}'::timestamptz) AS holds_still_on,
       (SELECT count(*) FROM run
         WHERE kind IN ('initial_copy', 'incremental') AND status = 'succeeded'
           AND started_at > '${1}'::timestamptz) AS passes_since;
SQL
}

# auto_read <took> — one line, `superuser|holds on|passes finished|seconds
# since the lift`, read the same way, for delete-if-proven. Reads only. The
# holds are every one still on, whenever it began. The passes are those
# proof_read counts whose migration has a data type completed at or after the
# pass began (migration_status.completed_at, which markCompleted alone writes
# and nothing clears). The seconds are since the last hold was lifted, or
# since <took> when that is later.
auto_read() {
  docker exec -i "$DB_CONTAINER" sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1"' sh "$DB_NAME" <<SQL
SELECT (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END
          FROM pg_roles WHERE rolname = current_user) AS superuser,
       (SELECT count(*) FROM platform_pause WHERE ended_at IS NULL) AS holds_on,
       (SELECT count(*) FROM run r
         WHERE r.kind IN ('initial_copy', 'incremental') AND r.status = 'succeeded'
           AND r.started_at > '${1}'::timestamptz
           AND EXISTS (SELECT 1 FROM migration_status s
                        WHERE s.tenant_id = r.tenant_id AND s.mapping_id = r.mapping_id
                          AND s.completed_at >= r.started_at)) AS passes_finished,
       (SELECT floor(extract(epoch FROM now() - greatest(coalesce(max(ended_at), '${1}'::timestamptz),
                                                          '${1}'::timestamptz)))::bigint
          FROM platform_pause) AS seconds_since_lift;
SQL
}

ISO_RE='^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$'

# prove — whether the update the copy was taken for is proven. Sets WHY to what
# was found, and returns 0 when proven, 1 when not. It never exits: `take`
# keeps a copy it cannot prove, and `delete` refuses it. For delete-if-proven
# it also sets PROVE_KIND (proven; kept, not proven yet; unread, it could not
# tell) and PROVE_CODE, the took line's time, tag and commit once it has read
# them, and, proven, the passes it counted.
WHY=''
PROVE_KIND=''
PROVE_CODE=''
PROVE_TOOK=''
PROVE_TOOK_TAG=''
PROVE_TOOK_COMMIT=''
PROVE_PASSES=''
prove() {
  local taken line took took_tag outcome took_commit answer superuser holds passes
  PROVE_KIND='' PROVE_CODE='' PROVE_TOOK='' PROVE_TOOK_TAG='' PROVE_TOOK_COMMIT='' PROVE_PASSES=''
  taken="$(note_value taken)"
  if ! [[ "$taken" =~ $ISO_RE ]]; then
    WHY="the note (${COPY_NOTE}) does not say when the copy was taken, so no deploy can be shown to have taken after it"
    PROVE_KIND=unread PROVE_CODE=note-time
    return 1
  fi
  if [ ! -e "$DEPLOY_LOG" ]; then
    WHY="there is no ${DEPLOY_LOG}, so no deploy has taken since the copy was taken, ${taken}"
    PROVE_KIND=kept PROVE_CODE=no-took
    return 1
  fi
  # The LAST deploy since the copy, of either outcome: a did-not-take after a
  # took leaves nothing proven, whatever the hold and the passes say since,
  # because what runs now is the checkout that did not take. Its commit comes
  # last, so that a line without one reads as before.
  if ! line="$(awk -F '\t' -v since="$taken" '$1 >= since && ($4 == "took" || $4 == "did-not-take") { l = $1 "\t" $2 "\t" $4 "\t" $3 } END { if (l != "") print l }' "$DEPLOY_LOG")"; then
    WHY="${DEPLOY_LOG} could not be read (above)"
    PROVE_KIND=unread PROVE_CODE=log-unread
    return 1
  fi
  if [ -z "$line" ]; then
    WHY="no deploy has taken since the copy was taken, ${taken}: ${DEPLOY_LOG} has no took line at or after it"
    PROVE_KIND=kept PROVE_CODE=no-took
    return 1
  fi
  IFS=$'\t' read -r took took_tag outcome took_commit <<<"$line"
  PROVE_TOOK="$took" PROVE_TOOK_TAG="$took_tag" PROVE_TOOK_COMMIT="$took_commit"
  if ! [[ "$took" =~ $ISO_RE ]]; then
    WHY="the last line in ${DEPLOY_LOG} since the copy does not start with a time in deploy-live.sh's format"
    PROVE_KIND=unread PROVE_CODE=log-garbled
    return 1
  fi
  if [ "$outcome" != took ]; then
    WHY="the last deploy since the copy was taken, of ${took_tag} at ${took}, did not take (${DEPLOY_LOG}): what runs now is that checkout, and the copy is of what ran before it. It is proven only once a deploy since takes, its hold is lifted and a pass after it succeeds"
    PROVE_KIND=kept PROVE_CODE=did-not-take
    return 1
  fi
  if ! answer="$(proof_read "$took")"; then
    WHY="the database could not be read (above), and a database that cannot be read proves nothing"
    PROVE_KIND=unread PROVE_CODE=db
    return 1
  fi
  IFS='|' read -r superuser holds passes <<<"$answer"
  if ! [[ "$superuser" =~ ^(yes|no)$ && "$holds" =~ ^[0-9]+$ && "$passes" =~ ^[0-9]+$ ]] ||
    [ "$(wc -l <<<"$answer")" -ne 1 ]; then
    WHY="the database answered something that is not the counts asked for, and that proves nothing"
    PROVE_KIND=unread PROVE_CODE=answer
    return 1
  fi
  if [ "$superuser" != yes ]; then
    WHY="the role psql connects as is not a superuser, so row security would hide the holds and the passes, and a count of them would mean nothing"
    PROVE_KIND=unread PROVE_CODE=not-superuser
    return 1
  fi
  if [ "$holds" -gt 0 ]; then
    WHY="the deploy of ${took_tag} took at ${took}, and the hold that covered it is still on: lift it after looking (0132 T6 step 8)"
    PROVE_KIND=kept PROVE_CODE=hold-on
    return 1
  fi
  if [ "$passes" -eq 0 ]; then
    WHY="the deploy of ${took_tag} took at ${took} and its hold is lifted, but no pass that started after it has succeeded yet"
    PROVE_KIND=kept PROVE_CODE=no-pass
    return 1
  fi
  WHY="the deploy of ${took_tag} took at ${took} (deploys.log), the hold that covered it is lifted, and ${passes} pass(es) that started after it succeeded"
  PROVE_KIND=proven PROVE_PASSES="$passes"
  return 0
}

# ----------------------------------------------------------------- deleting --

# delete_all — every entry in the directory, the directory kept. Checked
# afterwards: a delete that left something is not a delete (hard rule 9).
delete_all() {
  local left
  find "$COPY_DIR" -mindepth 1 -delete
  left="$(copy_files)"
  if [ -n "$left" ]; then
    fail "these are still in ${COPY_DIR} after the delete:" "${left//$'\n'/, }"
    return 1
  fi
}

# expire_due <dry> — the backstop's rule, applied: the whole copy once its
# note is older than COPY_EXPIRE_AFTER, and else each entry that is, by its
# own time. A copy's own files are no older than its note, so only a file
# that is not the copy's own (a dump by hand, or one the copy found when it
# was taken) goes alone. With <dry> set it says what it would delete and
# deletes nothing. Sets EXPIRED to what went (or would go), and EXPIRED_COPY
# when that was the whole copy. Returns 1 when a delete left something.
EXPIRED=''
EXPIRED_COPY=''
expire_due() {
  local dry="$1" now epoch listing mtime name left=''
  EXPIRED=''
  EXPIRED_COPY=''
  [ -d "$COPY_DIR" ] || return 0
  now="$(date +%s)"
  epoch="$(copy_epoch)"
  if [ -n "$epoch" ] && [ $((now - epoch)) -gt "$COPY_EXPIRE_AFTER" ]; then
    EXPIRED="$(copy_files)"
    EXPIRED_COPY=1
    [ -n "$dry" ] || delete_all || return 1
    return 0
  fi
  listing="$(find "$COPY_DIR" -mindepth 1 -maxdepth 1 -printf '%T@ %f\n' | LC_ALL=C sort -k2)"
  while read -r mtime name; do
    [ -n "$name" ] || continue
    mtime="${mtime%%.*}"
    [ $((now - mtime)) -gt "$COPY_EXPIRE_AFTER" ] || continue
    EXPIRED="${EXPIRED:+${EXPIRED}$'\n'}${name}"
    [ -n "$dry" ] || rm -rf -- "${COPY_DIR:?}/${name}"
    if [ -z "$dry" ] && [ -e "${COPY_DIR}/${name}" ]; then left="${left:+${left}, }${name}"; fi
  done <<<"$listing"
  if [ -n "$left" ]; then
    fail "these are still in ${COPY_DIR} after the delete: ${left}"
    return 1
  fi
}

# the_timer_runs — whether the daily duties' timer is active for this account:
# without it nothing deletes a copy, and a copy taken would outlive the
# promise. Asked of the user manager, the account's own.
the_timer_runs() {
  systemctl --user is-active --quiet "$COPY_BACKSTOP_TIMER"
}

# ------------------------------------------------------------------- taking --

# The entries that were in the directory before this run. On a failure, every
# other entry is removed: a copy is whole or it is not there.
BEFORE=()
DONE=''
remove_this_runs() {
  local f k mine
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    mine=1
    for k in ${BEFORE[@]+"${BEFORE[@]}"}; do
      if [ "$k" = "$f" ]; then mine=''; break; fi
    done
    [ -z "$mine" ] || rm -rf -- "${COPY_DIR:?}/${f}"
  done <<<"$(copy_files)"
}
on_exit() {
  [ -z "$DONE" ] || return 0
  remove_this_runs
  fail "nothing of this run was kept, and no copy was taken by it."
}
part_failed() {
  fail "$1"
  exit 1
}

take_new() {
  local taken epoch stamp app listing entries from commit f k line
  taken="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  epoch="$(date -u +%s)"
  mkdir -p "$COPY_DIR"
  chmod 700 "$COPY_DIR"
  mapfile -t BEFORE < <(copy_files)
  trap on_exit EXIT

  # The app's database, read back by the server's own pg_restore.
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  app="${COPY_DIR}/${DB_NAME}-${COMPOSE_PROJECT}-${stamp}.dump"
  [ ! -e "$app" ] || part_failed "$(basename "$app") exists already."
  say "the app's database: dumping '${DB_NAME}' from ${DB_CONTAINER}"
  docker exec "$DB_CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$1" --format=custom' sh "$DB_NAME" >"${app}.partial" ||
    part_failed "pg_dump of the app's database failed in ${DB_CONTAINER} (above); nothing of this run was kept."
  [ -s "${app}.partial" ] || part_failed "the app's database dumped to nothing; nothing of this run was kept."
  listing="$(docker exec -i "$DB_CONTAINER" pg_restore --list <"${app}.partial")" ||
    part_failed "the app's dump does not read back (pg_restore --list failed); nothing of this run was kept."
  entries="$(sed -n '/^;[[:space:]]*TOC Entries:/{s/^;[[:space:]]*TOC Entries:[[:space:]]*\([0-9]*\).*/\1/p;q;}' <<<"$listing")"
  if [ -z "$entries" ] || [ "$entries" -eq 0 ]; then
    part_failed "the app's dump reads back with no entries; nothing of this run was kept."
  fi
  mv -- "${app}.partial" "$app"
  say "  $(basename "$app"): ${entries} entries read back"

  # The sign-in service's database and the server's roles: dump-idp.sh, which
  # reads its dump back and writes its own note with the way back.
  say "the sign-in service's database and the roles: dump-idp.sh --dir <this directory>"
  "${SCRIPT_DIR}/dump-idp.sh" --dir "$COPY_DIR" ||
    part_failed "dump-idp.sh failed (above): the sign-in service's database is not in the copy, and nothing of this run was kept."

  # The note, last: a directory with a note holds a whole copy.
  commit="$(git -C "$REPO_ROOT" rev-parse -q --verify HEAD 2>/dev/null)" || commit=''
  from="$(git -C "$REPO_ROOT" describe --tags --exact-match HEAD 2>/dev/null)" || from=''
  from="${from:-${commit:-unknown}}${commit:+ (${commit})}"
  {
    printf 'taken=%s\ntaken_epoch=%s\nbefore=%s\nfrom=%s\n\n' "$taken" "$epoch" "$TAG" "$from"
    cat <<EOF
THE COPY BEFORE AN UPDATE of the stack '${COMPOSE_PROJECT}', taken ${taken} by
deploy/compose/copy-before-update.sh, right before ${TAG}, with ${from} running.
It exists only to undo that update if it fails (workplan 0139, rec-copies (a)).

  Files:
EOF
    while IFS= read -r f; do
      [ -n "$f" ] || continue
      # Nor the file this is being written into: it is there already, and is
      # the note itself a moment later.
      if [ "$f" = "$COPY_NOTE" ] || [ "$f" = "${COPY_NOTE}.partial" ]; then continue; fi
      line="$(wc -c <"${COPY_DIR}/${f}" | tr -d ' ') bytes"
      for k in ${BEFORE[@]+"${BEFORE[@]}"}; do
        if [ "$k" = "$f" ]; then line="${line}, found here, made by hand before this copy"; break; fi
      done
      printf '    %s   %s\n' "$f" "$line"
    done <<<"$(copy_files)"
    cat <<EOF

THE RULE. It is deleted once the update is proven: the last deploy logged in
deploys.log since it was taken took, the hold that covered that deploy is
lifted, and a pass that started after it succeeded. Then, from live's
checkout:

    ./deploy/compose/copy-before-update.sh delete

Live's box checks (box-checks.sh, every ten minutes) delete it by themselves
once that holds and, stricter: no hold is on, live's checkout is at the commit
that took, a data type of a proving pass's migration completed, the hold was
last lifted at least an hour ago, and nothing in this directory is outside
this note (copy-before-update.sh delete-if-proven).
COPY_DELETE_WHEN_PROVEN=false in live's .env leaves it to you.

It is never kept past day 7: the daily duties (box-duties.sh, copies) delete
it once it is older than ${COPY_EXPIRE_DAYS} days less an hour, proven or not. If the
update is not proven by day 6, roll back from it that day, starting with
./deploy/compose/copy-before-update.sh since: docs/operator-runbook.md, "The
copy before an update". The sign-in service's part has its own note beside
it (the .txt dump-idp.sh wrote), with that part's way back.
EOF
  } >"${COPY_DIR}/${COPY_NOTE}.partial"
  mv -- "${COPY_DIR}/${COPY_NOTE}.partial" "${COPY_DIR}/${COPY_NOTE}"
  DONE=1
  trap - EXIT
  say "the copy before ${TAG} is taken, in ${COPY_DIR}:"
  while IFS= read -r f; do
    [ -z "$f" ] || say "  ${f}"
  done <<<"$(copy_files)"
  say "It goes once the update is proven (./deploy/compose/copy-before-update.sh delete), and after day ${COPY_EXPIRE_DAYS} whatever happens."
}

# ------------------------------------------------------------------ commands --

cmd_take() {
  local files taken before from n parts age f k mine
  # Nothing may be taken that nothing deletes.
  if ! the_timer_runs; then
    refuse "the daily duties' timer, ${COPY_BACKSTOP_TIMER}, is not active for this account (systemctl --user is-active ${COPY_BACKSTOP_TIMER}). It runs the backstop that deletes a copy after day 6; without it a copy taken now would outlive the promise that it is never kept past day 7." \
      "Install and enable it (docs/managed-bring-up.md, \"Live's daily duties\"), as the account that owns live's checkout, from a session of its own, then run this again. Nothing was written."
  fi

  # The backstop's rule first: what it would delete today goes, or, in a dry
  # run, would go.
  expire_due "$DRY_RUN" || refuse "what the backstop's rule deletes could not be deleted in full (above)."
  if [ -n "$EXPIRED" ]; then
    if [ -n "$DRY_RUN" ]; then
      say "dry run: older than ${COPY_EXPIRE_DAYS} days less an hour, as the daily backstop would, a take would delete first: ${EXPIRED//$'\n'/, }."
    else
      say "older than ${COPY_EXPIRE_DAYS} days less an hour, deleted first, as the daily backstop would, whether or not an update was proven: ${EXPIRED//$'\n'/, }."
    fi
  fi

  files="$(copy_files)"
  if [ -f "${COPY_DIR}/${COPY_NOTE}" ] && [ -z "$EXPIRED_COPY" ]; then
    taken="$(note_value taken)"
    before="$(note_value before)"
    if prove; then
      refuse "the copy in ${COPY_DIR}, taken ${taken:-at a time its note does not say} before ${before:-a tag its note does not name}, belongs to an update that is proven: ${WHY}." \
        "One copy per update: delete it first (./deploy/compose/copy-before-update.sh delete), then run this again."
    fi
    age=$(($(date +%s) - $(copy_epoch)))
    from="$(note_value from)"
    # The rollback deploys the release the copy holds, its note's from=: the
    # databases are the copy's again, so that is no new update, and refusing
    # it would leave them under the code of the update rolled back from.
    if [ "$age" -gt "$COPY_LAST_DAY_AFTER" ] && [ "$TAG" = "${from%% (*}" ]; then
      say "the copy in ${COPY_DIR} is on day $(copy_day "$age"), its last, and ${TAG} is the release it holds (from=): the rollback's deploy. The copy is kept for it."
    elif [ "$age" -gt "$COPY_LAST_DAY_AFTER" ]; then
      refuse "the copy in ${COPY_DIR}, taken ${taken:-at a time its note does not say} before ${before:-a tag its note does not name}, is on day $(copy_day "$age"), its last: from $(past_limit) the next daily run deletes it, proven or not. Its update is not proven: ${WHY}." \
        "Kept for this update too, it would be gone before this update could be proven, and this update would have no copy from then on." \
        "First prove the previous update and delete its copy (./deploy/compose/copy-before-update.sh delete), or roll back from it (docs/operator-runbook.md, \"The copy before an update\"), whose deploy of ${from:-the release it holds} this lets through. Then run this again." \
        "Or run this again from $(past_limit): it deletes that copy first then, and takes a new one." \
        "A fix that cannot wait until then: docs/security-fix-fast-path.md, \"The copy's last day\"."
    fi
    say "a copy is here already, taken ${taken:-at a time its note does not say} before ${before:-a tag its note does not name}, on day $(copy_day "$age") of at most 7, and its update is not proven: ${WHY}."
    say "It is the copy of what ran before, so it is kept, and no second copy is taken. It goes once the update is proven (./deploy/compose/copy-before-update.sh delete), and after day ${COPY_EXPIRE_DAYS} whatever happens."
    if [ -n "$DRY_RUN" ]; then
      say "dry run: nothing was written."
    fi
    return 0
  fi

  if [ -n "$DRY_RUN" ]; then
    # What a take would find: what is here, less what the rule deletes first.
    n=0
    if [ -n "$EXPIRED_COPY" ]; then
      files=''
    elif [ -n "$EXPIRED" ]; then
      files="$(LC_ALL=C comm -23 <(printf '%s\n' "$files") <(printf '%s\n' "$EXPIRED" | LC_ALL=C sort))"
    fi
    [ -z "$files" ] || n="$(wc -l <<<"$files")"
    parts="the app's database, the sign-in service's database and the roles"
    say "dry run: a take would take the copy before ${TAG} into ${COPY_DIR}: ${parts}."
    [ "$n" -eq 0 ] || say "dry run: ${n} file(s) already there without a note, a dump by hand, would become part of it."
    say "dry run: nothing was written."
    return 0
  fi
  take_new
}

cmd_delete() {
  local files taken before
  files="$(copy_files)"
  if [ -z "$files" ]; then
    say "no copy in ${COPY_DIR}: nothing to delete."
    return 0
  fi
  if [ ! -f "${COPY_DIR}/${COPY_NOTE}" ]; then
    refuse "${COPY_DIR} holds files without a copy's note, so no update is theirs to prove: ${files//$'\n'/, }." \
      "They are a dump made by hand (on live dump-idp.sh writes here). The next copy takes them in, and the daily duties delete them after day ${COPY_EXPIRE_DAYS}; remove them by hand if you want them gone sooner."
  fi
  taken="$(note_value taken)"
  before="$(note_value before)"
  if ! prove; then
    refuse "the copy taken ${taken:-at a time its note does not say} before ${before:-a tag its note does not name} stays: its update is not proven: ${WHY}." \
      "It goes once it is, or after day ${COPY_EXPIRE_DAYS} (the daily duties). Not proven by day 6: roll back from it (docs/operator-runbook.md, \"The copy before an update\")."
  fi
  say "proven: ${WHY}."
  delete_all || refuse "the copy could not be deleted in full (above)."
  say "deleted the copy taken ${taken} before ${before}: ${files//$'\n'/, }."
}

# auto_kept <code> — delete-if-proven's line for a copy it keeps, and why:
# kept<TAB><code><TAB><taken><TAB><before><TAB><day>, each from the note, and
# - where the note does not say it in its own shape.
auto_kept() {
  local taken before day='-' epoch
  taken="$(note_value taken)"
  before="$(note_value before)"
  [[ "$taken" =~ $ISO_RE ]] || taken='-'
  [[ "$before" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || before='-'
  epoch="$(copy_epoch)"
  [ -z "$epoch" ] || day="$(copy_day "$(($(date +%s) - epoch))")"
  printf 'kept\t%s\t%s\t%s\t%s\n' "$1" "$taken" "$before" "$day"
}

# auto_unread <code> — delete-if-proven's line when it cannot tell, and exit 1.
auto_unread() {
  printf 'unread\t%s\n' "$1"
  exit 1
}

# delete-if-proven: the box checks' delete (workplan 0132 T9). delete's rule,
# by the same prove(), and then the conditions an unattended run adds, each
# read, never assumed. Every sentence goes to stderr; the one line on stdout
# is what box-checks.sh reads.
cmd_delete_if_proven() {
  local files taken before unread switch at_head answer superuser holds passes since listed extra
  files="$(copy_files)"
  if [ -z "$files" ]; then
    fail "no copy in ${COPY_DIR}: nothing to delete."
    printf 'none\n'
    return 0
  fi
  if [ ! -f "${COPY_DIR}/${COPY_NOTE}" ]; then
    fail "files without a copy's note (a dump by hand): each goes after day ${COPY_EXPIRE_DAYS} by its own age (expire)."
    printf 'kept\tno-note\t-\t-\t-\n'
    return 0
  fi
  # The switch as Compose and `set -a; . .env` read it, or not at all
  # (unread_keys, env-read.sh): an indented `  COPY_DELETE_WHEN_PROVEN=false`
  # after the example's `=true` reads as true here, and `KEY = false` as empty,
  # and either would delete the copy the owner switched the delete off for.
  if ! unread="$(unread_keys "$ENV_FILE")" || grep -q ':COPY_DELETE_WHEN_PROVEN$' <<<"$unread"; then
    fail "COPY_DELETE_WHEN_PROVEN is set in live's .env in a form this does not read (indented, a space before '=', or ':' for '='); its value is not printed. Write it KEY=value at the start of its line. Nothing is deleted until it is."
    auto_unread switch
  fi
  switch="$(env_value "$ENV_FILE" COPY_DELETE_WHEN_PROVEN)"
  case "$switch" in
    '' | true) ;;
    false)
      fail "COPY_DELETE_WHEN_PROVEN is false in live's .env: deleting the copy stays yours (./deploy/compose/copy-before-update.sh delete)."
      auto_kept off
      return 0
      ;;
    *)
      fail "COPY_DELETE_WHEN_PROVEN in live's .env is neither true nor false; its value is not printed. Nothing is deleted until it is one of the two."
      auto_unread switch
      ;;
  esac

  # delete's own rule, unchanged.
  taken="$(note_value taken)"
  before="$(note_value before)"
  if ! prove; then
    fail "${WHY}."
    if [ "$PROVE_KIND" = kept ]; then
      auto_kept "$PROVE_CODE"
      return 0
    fi
    auto_unread "$PROVE_CODE"
  fi
  # The line names the tags it deleted for, and box-checks.sh reads only a
  # tag's shape: a deletion it cannot read would go untold.
  if ! [[ "$PROVE_TOOK_TAG" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]]; then
    fail "the took line in ${DEPLOY_LOG} does not name a tag in deploy-live.sh's shape."
    auto_unread log-garbled
  fi
  if ! [[ "$before" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]]; then
    fail "the note (${COPY_NOTE}) does not name the tag the copy was taken before in take's shape."
    auto_unread note-unread
  fi

  # The checkout runs what took: a deploy since that stopped half-way logs no
  # line (deploy-live.sh writes its line last), and leaves HEAD elsewhere.
  if ! at_head="$(git -C "$REPO_ROOT" rev-parse -q --verify HEAD 2>/dev/null)"; then
    fail "git could not name the checkout's HEAD."
    auto_unread git
  fi
  if [ "$at_head" != "$PROVE_TOOK_COMMIT" ]; then
    fail "the checkout is not at the commit the deploy of ${PROVE_TOOK_TAG} took: a deploy since may have stopped half-way, and that one logs no line. Kept."
    auto_kept head-moved
    return 0
  fi

  # No hold at all, a pass that did something, and the owner's hour.
  if ! answer="$(auto_read "$PROVE_TOOK")"; then
    fail "the database could not be read (above), and a database that cannot be read proves nothing."
    auto_unread db
  fi
  if ! [[ "$answer" =~ ^(yes|no)[|][0-9]+[|][0-9]+[|]-?[0-9]+$ ]] || [ "$(wc -l <<<"$answer")" -ne 1 ]; then
    fail "the database answered something that is not the counts asked for, and that proves nothing."
    auto_unread answer
  fi
  IFS='|' read -r superuser holds passes since <<<"$answer"
  if [ "$superuser" != yes ]; then
    fail "the role psql connects as is not a superuser, so row security would hide the holds and the passes, and a count of them would mean nothing."
    auto_unread not-superuser
  fi
  if [ "$holds" -gt 0 ]; then
    fail "a hold is on now: the box checks delete nothing while one is."
    auto_kept held
    return 0
  fi
  if [ "$passes" -eq 0 ]; then
    fail "passes since the deploy succeeded, but none has a data type of its migration completed since it began."
    auto_kept unfinished
    return 0
  fi
  if [ "$since" -lt "$COPY_AUTO_GRACE_SECONDS" ]; then
    fail "proven, and kept until an hour after the hold was last lifted: starting the hold again keeps it."
    auto_kept grace
    return 0
  fi

  # Nothing here but the copy: delete_all removes every entry, and a dump
  # made after the copy, or a rollback's since file, is not the copy's to lose.
  if ! listed="$(note_files)"; then
    fail "the note (${COPY_NOTE}) could not be read for the files it names."
    auto_unread note-unread
  fi
  files="$(copy_files)"
  extra="$(LC_ALL=C comm -23 <(printf '%s\n' "$files") <(printf '%s\n' "$listed"))"
  if [ -n "$extra" ]; then
    fail "beside the copy, not in its note: ${extra//$'\n'/, }. Delete it yourself (./deploy/compose/copy-before-update.sh delete), or day ${COPY_EXPIRE_DAYS} does."
    auto_kept unlisted
    return 0
  fi

  fail "proven: ${WHY}; no hold is on, the checkout is at the commit that took, ${passes} of those passes have a data type of their migration completed since they began, and the hold was last lifted (or the deploy took, if later) $((since / 60)) minutes ago."
  delete_all || auto_unread delete-incomplete
  fail "deleted the copy taken ${taken} before ${before}: ${files//$'\n'/, }."
  printf 'deleted\t%s\t%s\t%s\t%s\t%s\t%s\n' "$taken" "$before" "$PROVE_TOOK" "$PROVE_TOOK_TAG" "$passes" "$(wc -l <<<"$files")"
}

cmd_expire() {
  local files age day
  files="$(copy_files)"
  if [ -z "$files" ]; then
    say "no copy in ${COPY_DIR}: nothing to do."
    return 0
  fi
  if ! expire_due ''; then
    fail "what is older than ${COPY_EXPIRE_DAYS} days less an hour could not be deleted in full (above)."
    return 1
  fi
  if [ -n "$EXPIRED_COPY" ]; then
    say "deleted the copy in ${COPY_DIR}: older than ${COPY_EXPIRE_DAYS} days less an hour, it goes whether or not its update was proven, so it is never kept past day 7. Deleted: ${EXPIRED//$'\n'/, }."
    return 0
  fi
  [ -z "$EXPIRED" ] ||
    say "deleted from ${COPY_DIR}, each older than ${COPY_EXPIRE_DAYS} days less an hour by its own time: ${EXPIRED//$'\n'/, }."
  if [ ! -f "${COPY_DIR}/${COPY_NOTE}" ]; then
    files="$(copy_files)"
    if [ -n "$files" ]; then
      say "kept, each until it is older than ${COPY_EXPIRE_DAYS} days less an hour: ${files//$'\n'/, } (no copy's note: a dump by hand)."
    else
      say "nothing else in ${COPY_DIR}."
    fi
    return 0
  fi
  age=$(($(date +%s) - $(copy_epoch)))
  day="$(copy_day "$age")"
  if [ "$age" -gt "$COPY_LAST_DAY_AFTER" ]; then
    fail "day ${day}: the copy in ${COPY_DIR} is kept today, and the next daily run deletes it."
    fail "If its update is not proven, roll back from it today (docs/operator-runbook.md, \"The copy before an update\"). If it is, delete it now: ./deploy/compose/copy-before-update.sh delete"
    fail "No update can be deployed while it is here. From $(past_limit) a run of the daily duties deletes it."
    return 1
  fi
  say "the copy in ${COPY_DIR} is on day ${day} of at most 7: kept. It goes once its update is proven, and after day ${COPY_EXPIRE_DAYS} whatever happens."
}

# -------------------------------------------------------------------- since --

# since_read <sql> — one value, read as the owner over the Postgres
# container's own socket. Every statement it is given is a SELECT.
since_read() {
  docker exec -i "$DB_CONTAINER" sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1"' sh "$DB_NAME" <<<"$1"
}

# since_part <what> <sql> — one part of the file's data: nothing, or the rows
# of one VALUES list, each `  (...)`. Refuses what is neither: a list read in
# part would do again only part of what changed.
since_part() {
  local out
  out="$(since_read "$2")" ||
    refuse "the database could not be read for ${1} (above). Nothing was written."
  if [ -n "$out" ] && [ "${out:0:3}" != '  (' ]; then
    refuse "the database answered something that is not ${1}. Nothing was written."
  fi
  printf '%s' "$out"
}

# since_has <table> — yes, or no from a database older than that table.
since_has() {
  since_read "SELECT CASE WHEN to_regclass('public.${1}') IS NULL THEN 'no' ELSE 'yes' END;"
}

# since_ts <column> — that timestamptz as text that reads back exactly on any
# server, whatever its DateStyle: ISO 8601 in UTC, to the microsecond.
since_ts() {
  printf "to_char(%s AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')" "$1"
}

cmd_since() {
  local taken before answer has_person people='' request_withdrawn='NULL' has_withdrawn_at tenants erasures kept withdrawn stamp when out
  local has_gift gifts='' revoked has_granted granted='' removed='' started_over stopped_over id copies
  [ -f "${COPY_DIR}/${COPY_NOTE}" ] ||
    refuse "no copy's note in ${COPY_DIR}: there is no copy to roll back to, and so nothing to write down since. Nothing was written."
  taken="$(note_value taken)"
  before="$(note_value before)"
  [[ "$taken" =~ $ISO_RE ]] ||
    refuse "the note (${COPY_NOTE}) does not say when the copy was taken. Nothing was written."

  answer="$(since_read "SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END FROM pg_roles WHERE rolname = current_user;")" ||
    refuse "the database could not be read (above). Nothing was written."
  [ "$answer" = yes ] ||
    refuse "the role psql connects as is not a superuser, so row security would hide organisations, and a list without them would have them erased again after the rollback. Nothing was written."
  has_person="$(since_has person)" ||
    refuse "the database could not be read (above). Nothing was written."
  [ "$has_person" != yes ] ||
    people=", (SELECT string_agg(format('  (%L, %L)', 'person', id), E',\n' ORDER BY id) FROM person)"
  # When a request was withdrawn (managed 0070, 0006 §X, RSK-01 F11). A
  # database before it marked a withdrawal with a window of -1 alone, which the
  # window carries.
  has_withdrawn_at="$(since_read "SELECT CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'erasure_record' AND column_name = 'withdrawn_at') THEN 'yes' ELSE 'no' END;")" ||
    refuse "the database could not be read (above). Nothing was written."
  [ "$has_withdrawn_at" != yes ] || request_withdrawn="$(since_ts withdrawn_at)"

  tenants="$(since_part 'the organisations' "SELECT string_agg(format('  (%L::uuid, %L, %L::timestamptz, %L::timestamptz, %L)', t.id, t.status, $(since_ts c.closed_at), $(since_ts c.purge_after), c.closed_by), E',\n' ORDER BY t.id) FROM tenant t LEFT JOIN tenant_closure c ON c.tenant_id = t.id;")"
  erasures="$(since_part 'the erasure records' "SELECT string_agg(format('  (%L::uuid, %L, %L::timestamptz, %L::integer, %L::timestamptz, %L::integer, %L::timestamptz, %L::timestamptz, %L::uuid[], %L::text[], %L::jsonb, %L::jsonb, %L::timestamptz)', id, tenant_ref, $(since_ts requested_at), window_days, ${request_withdrawn}, backup_retention_days, $(since_ts backups_expire_at), $(since_ts purged_at), retained_invoice_ids, invoice_numbers, revocations, purged_counts, $(since_ts created_at)), E',\n' ORDER BY created_at, id) FROM erasure_record;")"
  kept="$(since_part 'what is kept' "SELECT concat_ws(E',\n', (SELECT string_agg(format('  (%L, %L)', 'connection', id), E',\n' ORDER BY id) FROM connection), (SELECT string_agg(format('  (%L, %L)', 'mailbox_mapping', id), E',\n' ORDER BY id) FROM mailbox_mapping), (SELECT string_agg(format('  (%L, %L)', 'tenant_member', tenant_id::text || ' ' || user_id), E',\n' ORDER BY tenant_id, user_id) FROM tenant_member)${people});")"
  # A grant withdrawn, and one withdrawn after the copy and given again: the
  # copy holds the one that was withdrawn. The audit log says that of it, where
  # a removed destination's row has the role 'target'.
  withdrawn="$(since_part 'the grants withdrawn' "SELECT string_agg(format('  (%L::uuid, %L::timestamptz)', id, $(since_ts at)), E',\n' ORDER BY id) FROM (SELECT id, grant_withdrawn_at AS at FROM mailbox_mapping WHERE source_secret_ref IS NULL AND grant_withdrawn_at IS NOT NULL UNION ALL SELECT m.id, max(a.at) FROM audit_log a JOIN mailbox_mapping m ON m.tenant_id = a.tenant_id AND m.id::text = a.detail->>'mappingId' WHERE m.source_secret_ref IS NOT NULL AND a.action = 'mapping.grant_withdrawn' AND a.detail->>'role' IS DISTINCT FROM 'target' AND a.at >= '${taken}'::timestamptz GROUP BY m.id) w;")"
  # What somebody sent out and took back (2026-12-24): a migration's link, a
  # person's, and a recommendation (managed 0065) with who took it back.
  has_gift="$(since_has gift)" ||
    refuse "the database could not be read (above). Nothing was written."
  [ "$has_gift" != yes ] ||
    gifts=", (SELECT string_agg(format('  (%L, %L::uuid, %L::timestamptz, %L)', 'gift', id, $(since_ts revoked_at), revoked_by), E',\n' ORDER BY id) FROM gift WHERE revoked_at IS NOT NULL)"
  revoked="$(since_part 'the links withdrawn' "SELECT concat_ws(E',\n', (SELECT string_agg(format('  (%L, %L::uuid, %L::timestamptz, NULL)', 'mapping_link', id, $(since_ts revoked_at)), E',\n' ORDER BY id) FROM mapping_link WHERE revoked_at IS NOT NULL), (SELECT string_agg(format('  (%L, %L::uuid, %L::timestamptz, NULL)', 'person_link', id, $(since_ts revoked_at)), E',\n' ORDER BY id) FROM person_link WHERE revoked_at IS NOT NULL)${gifts});")"
  # Whose password a destination holds (managed 0064), and when one was last
  # removed, from the row its removal leaves in the audit log. That one by
  # migration, so an account with no migration into it has none.
  has_granted="$(since_has person_granted_connection)" ||
    refuse "the database could not be read (above). Nothing was written."
  if [ "$has_granted" = yes ]; then
    granted="$(since_part 'the destinations people connected' "SELECT string_agg(format('  (%L::uuid, %L::uuid)', connection_id, person_id), E',\n' ORDER BY connection_id) FROM person_granted_connection;")"
    removed="$(since_part 'the passwords removed' "SELECT string_agg(format('  (%L::uuid, %L::timestamptz)', connection_id, $(since_ts at)), E',\n' ORDER BY connection_id) FROM (SELECT x.connection_id, max(a.at) AS at FROM audit_log a JOIN mailbox_mapping m ON m.tenant_id = a.tenant_id AND m.id::text = a.detail->>'mappingId' JOIN mailbox x ON x.id = m.target_mailbox_id WHERE a.action = 'mapping.grant_withdrawn' AND a.detail->>'role' = 'target' GROUP BY x.connection_id) r;")"
  fi
  # A migration that started over (workplan 0190): its owner had its copies
  # taken out of the new account, and the copy's books say that they are there.
  # No pass puts them back. With how many copies were confirmed the first time
  # since the copy, for those are the ones its books have. One that was made
  # after the copy is not in it.
  started_over="$(since_part 'the migrations that started over' "SELECT string_agg(format('  (%L::uuid, %L::bigint)', id, copies), E',\n' ORDER BY id) FROM (SELECT DISTINCT ON (m.id) m.id, coalesce((a.detail->>'count')::bigint, 0) AS copies FROM audit_log a JOIN mailbox_mapping m ON m.tenant_id = a.tenant_id AND m.id::text = a.detail->>'mappingId' WHERE a.action = 'start_over.confirmed' AND a.at >= '${taken}'::timestamptz AND m.created_at < '${taken}'::timestamptz ORDER BY m.id, a.at) o;")"
  # And one that was starting over when the copy was taken, and that somebody
  # stopped after it. In the copy's books the order stands, and can have been
  # confirmed: then the tick would go on taking copies out of the new account,
  # which its owner had called off.
  stopped_over="$(since_part 'the start overs that were stopped' "SELECT string_agg(format('  (%L::uuid, %L::timestamptz)', id, $(since_ts at)), E',\n' ORDER BY id) FROM (SELECT m.id, max(a.at) FILTER (WHERE a.action = 'start_over.ordered') AS ordered, max(a.at) FILTER (WHERE a.action = 'start_over.stopped') AS at FROM audit_log a JOIN mailbox_mapping m ON m.tenant_id = a.tenant_id AND m.id::text = a.detail->>'mappingId' WHERE a.action IN ('start_over.ordered', 'start_over.stopped') GROUP BY m.id) o WHERE ordered < '${taken}'::timestamptz AND at >= '${taken}'::timestamptz;")"

  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  when="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  out="${COPY_DIR}/since-the-copy-${stamp}.sql"
  [ ! -e "$out" ] || refuse "$(basename "$out") exists already. Nothing was written."
  {
    cat <<HEAD
-- THE ROLLBACK FROM THE COPY BEFORE AN UPDATE: what changed after the copy,
-- done again in the restored app database. Written ${when} by
-- deploy/compose/copy-before-update.sh since, from '${DB_NAME}' in ${DB_CONTAINER},
-- for the copy taken ${taken} before ${before:-a tag its note does not name}
-- (docs/operator-runbook.md, "The copy before an update").
--
-- Apply it once, AFTER the app's database is restored from the copy and BEFORE
-- the stack comes back, as the owner, from live's checkout:
--
--   docker exec -i ${DB_CONTAINER} sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U "\$POSTGRES_USER" -d ${DB_NAME}' < $(basename "$out")
--
-- One transaction: an error stops it, and nothing it did stays. It refuses a
-- database none of whose organisations it lists. It prints what it did, and,
-- last, the sign-in accounts to remove again once the hourly purge has erased
-- the organisations in 1.
--
-- What it does again: organisations erased since are closed and due at once,
-- for the hourly purge (managed-purge-closed); every other organisation's
-- status and closure are as they were when this was written; the erasure
-- records are all of them, a request withdrawn since withdrawn again;
-- connections, migrations (with their sharing lists), people and memberships
-- deleted since are deleted again; a grant withdrawn since loses its token
-- again, a link or a recommendation withdrawn since is withdrawn again, and a
-- password removed since from a destination a person had connected is removed
-- again. A migration that started over since is paused again, and a start over
-- that was stopped since is stopped again. Everything else testers did after
-- the copy is lost with the rollback.
--
-- It holds ids and dates: no name, address or credential. It is part of the
-- copy, and goes with it.

BEGIN;

CREATE TEMP TABLE since_tenant (id uuid PRIMARY KEY, status text NOT NULL, closed_at timestamptz, purge_after timestamptz, closed_by text) ON COMMIT DROP;
CREATE TEMP TABLE since_erasure (id uuid PRIMARY KEY, tenant_ref text NOT NULL, requested_at timestamptz NOT NULL, window_days integer NOT NULL, withdrawn_at timestamptz, backup_retention_days integer, backups_expire_at timestamptz, purged_at timestamptz, retained_invoice_ids uuid[] NOT NULL, invoice_numbers text[] NOT NULL, revocations jsonb NOT NULL, purged_counts jsonb NOT NULL, created_at timestamptz NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE since_kept (kind text NOT NULL, key text NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE since_withdrawn (id uuid PRIMARY KEY, at timestamptz NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE since_revoked (kind text NOT NULL, id uuid PRIMARY KEY, at timestamptz NOT NULL, by text) ON COMMIT DROP;
CREATE TEMP TABLE since_granted (connection_id uuid PRIMARY KEY, person_id uuid NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE since_removed (connection_id uuid PRIMARY KEY, at timestamptz NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE since_started_over (id uuid PRIMARY KEY, copies bigint NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE since_stopped_over (id uuid PRIMARY KEY, at timestamptz NOT NULL) ON COMMIT DROP;
HEAD
    [ -z "$tenants" ] || printf '\n-- Every organisation when this was written.\nINSERT INTO since_tenant (id, status, closed_at, purge_after, closed_by) VALUES\n%s;\n' "$tenants"
    [ -z "$erasures" ] || printf '\n-- Every erasure record when this was written.\nINSERT INTO since_erasure (id, tenant_ref, requested_at, window_days, withdrawn_at, backup_retention_days, backups_expire_at, purged_at, retained_invoice_ids, invoice_numbers, revocations, purged_counts, created_at) VALUES\n%s;\n' "$erasures"
    [ -z "$kept" ] || printf '\n-- Every connection, migration and membership%s when this was written.\nINSERT INTO since_kept (kind, key) VALUES\n%s;\n' "${people:+, and every person}" "$kept"
    [ -z "$withdrawn" ] || printf '\n-- Every migration whose granted token was withdrawn, and when.\nINSERT INTO since_withdrawn (id, at) VALUES\n%s;\n' "$withdrawn"
    [ -z "$revoked" ] || printf '\n-- Every link and recommendation withdrawn, and when.\nINSERT INTO since_revoked (kind, id, at, by) VALUES\n%s;\n' "$revoked"
    [ -z "$granted" ] || printf '\n-- Every destination a person connected with their own password, and who.\nINSERT INTO since_granted (connection_id, person_id) VALUES\n%s;\n' "$granted"
    [ -z "$removed" ] || printf '\n-- When a password was last removed from one.\nINSERT INTO since_removed (connection_id, at) VALUES\n%s;\n' "$removed"
    [ -z "$started_over" ] || printf '\n-- Every migration that started over, and how many copies its owner confirmed.\nINSERT INTO since_started_over (id, copies) VALUES\n%s;\n' "$started_over"
    [ -z "$stopped_over" ] || printf '\n-- Every migration that was starting over in the copy, and when that was stopped since.\nINSERT INTO since_stopped_over (id, at) VALUES\n%s;\n' "$stopped_over"
    cat <<'CHECK'

-- The database this is applied to must be the one the copy was taken from.
DO $check$
BEGIN
  IF EXISTS (SELECT 1 FROM since_tenant) AND EXISTS (SELECT 1 FROM tenant)
     AND NOT EXISTS (SELECT 1 FROM tenant t JOIN since_tenant s ON s.id = t.id) THEN
    RAISE EXCEPTION 'none of the organisations this file lists is in this database, so it is not the database the copy was taken from. Nothing was changed.';
  END IF;
END
$check$;

-- 1. Organisations erased since the copy, back with the restore: closed, and
--    due at once, so that the hourly purge erases them again. The closure
--    keeps the time the erasure was asked for, where its record says it: the
--    request that stood, never one a reopen withdrew before it.
CREATE TEMP TABLE since_erased ON COMMIT DROP AS
  SELECT t.id FROM tenant t WHERE NOT EXISTS (SELECT 1 FROM since_tenant s WHERE s.id = t.id);
-- The sign-in accounts to remove again, read before the memberships go.
CREATE TEMP TABLE since_subjects ON COMMIT DROP AS
  SELECT DISTINCT m.user_id FROM tenant_member m
   WHERE m.tenant_id IN (SELECT id FROM since_erased)
      OR (m.tenant_id IN (SELECT id FROM since_tenant)
          AND NOT EXISTS (SELECT 1 FROM since_kept k
                           WHERE k.kind = 'tenant_member' AND k.key = m.tenant_id::text || ' ' || m.user_id));
UPDATE tenant SET status = 'closed' WHERE id IN (SELECT id FROM since_erased);
INSERT INTO tenant_closure (tenant_id, closed_at, purge_after, closed_by)
  SELECT e.id,
         coalesce((SELECT min(r.requested_at) FROM since_erasure r
                    WHERE r.tenant_ref = encode(sha256(convert_to(e.id::text, 'UTF8')), 'hex')
                      AND r.withdrawn_at IS NULL AND r.window_days <> -1), now()),
         now(), 'the rollback from the copy before an update'
    FROM since_erased e
  ON CONFLICT (tenant_id) DO UPDATE SET purge_after = least(tenant_closure.purge_after, EXCLUDED.purge_after);

-- 2. Every other organisation: its status and its closure as they were when
--    this was written. Closed since: closed, with the dates it was given.
--    Reopened since: open, and nothing scheduled.
UPDATE tenant t SET status = s.status FROM since_tenant s WHERE s.id = t.id AND t.status IS DISTINCT FROM s.status;
DELETE FROM tenant_closure c USING since_tenant s WHERE s.id = c.tenant_id AND s.closed_at IS NULL;
INSERT INTO tenant_closure (tenant_id, closed_at, purge_after, closed_by)
  SELECT s.id, s.closed_at, s.purge_after, s.closed_by FROM since_tenant s JOIN tenant t ON t.id = s.id
   WHERE s.closed_at IS NOT NULL
  ON CONFLICT (tenant_id) DO UPDATE
     SET closed_at = EXCLUDED.closed_at, purge_after = EXCLUDED.purge_after, closed_by = EXCLUDED.closed_by;

-- 3. The erasure records, all of them: nothing deletes one, so the copy's are
--    a part of these, and each says what it said when this was written, the
--    numbers of the invoice copies its purge deleted with it. A request
--    withdrawn by a reopen is withdrawn again: at its time, where the
--    restored database has `withdrawn_at` (managed 0070); in one restored
--    from before it, by the mark a reopen wrote then, a window of -1, which
--    0070's purge reads as withdrawn once that release is deployed again
--    (0006 §X, RSK-01 F11). A receipt the restored database holds completed is
--    left as it is: nothing writes one after its purge, so it says the same
--    here, and since managed 0074 the database refuses any UPDATE of it, which
--    stopped this whole file. One completed after the copy is still open in
--    the restored database, and is completed here.
DO $erasure$
BEGIN
  -- Every copy kept on live is from after managed 0054: say so, rather than
  -- stop at a column the INSERT below names.
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'erasure_record' AND column_name = 'invoice_numbers') THEN
    RAISE EXCEPTION 'the restored database is older than managed migration 0054, and no copy this script keeps is that old: it is not the copy. Nothing was changed.';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'erasure_record' AND column_name = 'withdrawn_at') THEN
    INSERT INTO erasure_record (id, tenant_ref, requested_at, window_days, withdrawn_at, backup_retention_days,
                                backups_expire_at, purged_at, retained_invoice_ids, invoice_numbers, revocations,
                                purged_counts, created_at)
      SELECT id, tenant_ref, requested_at, window_days, withdrawn_at, backup_retention_days, backups_expire_at,
             purged_at, retained_invoice_ids, invoice_numbers, revocations, purged_counts, created_at
        FROM since_erasure
      ON CONFLICT (id) DO UPDATE
         SET tenant_ref = EXCLUDED.tenant_ref, requested_at = EXCLUDED.requested_at, window_days = EXCLUDED.window_days,
             withdrawn_at = EXCLUDED.withdrawn_at, backup_retention_days = EXCLUDED.backup_retention_days,
             backups_expire_at = EXCLUDED.backups_expire_at, purged_at = EXCLUDED.purged_at,
             retained_invoice_ids = EXCLUDED.retained_invoice_ids, invoice_numbers = EXCLUDED.invoice_numbers,
             revocations = EXCLUDED.revocations, purged_counts = EXCLUDED.purged_counts, created_at = EXCLUDED.created_at
       WHERE erasure_record.purged_at IS NULL;
  ELSE
    INSERT INTO erasure_record (id, tenant_ref, requested_at, window_days, backup_retention_days, backups_expire_at,
                                purged_at, retained_invoice_ids, invoice_numbers, revocations, purged_counts, created_at)
      SELECT id, tenant_ref, requested_at, CASE WHEN withdrawn_at IS NULL THEN window_days ELSE -1 END,
             backup_retention_days, backups_expire_at, purged_at, retained_invoice_ids, invoice_numbers, revocations,
             purged_counts, created_at
        FROM since_erasure
      ON CONFLICT (id) DO UPDATE
         SET tenant_ref = EXCLUDED.tenant_ref, requested_at = EXCLUDED.requested_at, window_days = EXCLUDED.window_days,
             backup_retention_days = EXCLUDED.backup_retention_days, backups_expire_at = EXCLUDED.backups_expire_at,
             purged_at = EXCLUDED.purged_at, retained_invoice_ids = EXCLUDED.retained_invoice_ids,
             invoice_numbers = EXCLUDED.invoice_numbers, revocations = EXCLUDED.revocations,
             purged_counts = EXCLUDED.purged_counts, created_at = EXCLUDED.created_at
       WHERE erasure_record.purged_at IS NULL;
  END IF;
END
$erasure$;

-- The destinations whose password a person removed since the copy, read before
-- the people go: a person deleted takes the row that says whose it was along.
-- Removed is what the audit log says of the account after the password the
-- restored database holds was given, whatever was given since: the copy holds
-- the one that was removed. And, with no migration into it to say so, an
-- account that is nobody's any more while its person is still here.
CREATE TEMP TABLE since_taken_back (connection_id uuid PRIMARY KEY, at timestamptz NOT NULL) ON COMMIT DROP;
CHECK
    # Only when it was asked who connected which: a database this did not ask
    # is left as the restore made it.
    if [ "$has_granted" = yes ]; then
      cat <<'TAKEN'
DO $taken$
BEGIN
  IF to_regclass('public.person_granted_connection') IS NOT NULL THEN
    INSERT INTO since_taken_back (connection_id, at)
      SELECT g.connection_id, coalesce(r.at, now())
        FROM person_granted_connection g
        JOIN since_tenant s ON s.id = g.tenant_id
        LEFT JOIN since_removed r ON r.connection_id = g.connection_id AND r.at >= g.granted_at
       WHERE r.at IS NOT NULL
          OR (EXISTS (SELECT 1 FROM since_kept k WHERE k.kind = 'person' AND k.key = g.person_id::text)
              AND NOT EXISTS (SELECT 1 FROM since_granted k
                               WHERE k.connection_id = g.connection_id AND k.person_id = g.person_id));
  END IF;
END
$taken$;
TAKEN
    fi
    cat <<'DELETED'

-- 4. Deleted since the copy, in the organisations still here, deleted again:
--    migrations, each with its sharing list as its delete took it (share_grant
--    has no foreign key to cascade on), then connections (and the access each
--    held), then people, then memberships. The erased organisations go whole
--    with the purge.
WITH gone AS (
  DELETE FROM mailbox_mapping m USING since_tenant s
   WHERE s.id = m.tenant_id
     AND NOT EXISTS (SELECT 1 FROM since_kept k WHERE k.kind = 'mailbox_mapping' AND k.key = m.id::text)
  RETURNING m.id, m.tenant_id
)
DELETE FROM share_grant g USING gone WHERE g.mapping_id = gone.id AND g.tenant_id = gone.tenant_id;
DELETE FROM connection c USING since_tenant s
 WHERE s.id = c.tenant_id
   AND NOT EXISTS (SELECT 1 FROM since_kept k WHERE k.kind = 'connection' AND k.key = c.id::text);
DELETED
    # Only when the people were listed: a table this did not list is left as
    # the restore made it, never emptied.
    if [ -n "$people" ]; then
      cat <<'PEOPLE'
DO $people$
BEGIN
  IF to_regclass('public.person') IS NOT NULL THEN
    DELETE FROM person p USING since_tenant s
     WHERE s.id = p.tenant_id
       AND NOT EXISTS (SELECT 1 FROM since_kept k WHERE k.kind = 'person' AND k.key = p.id::text);
  END IF;
END
$people$;
PEOPLE
    fi
    cat <<'TAIL'
DELETE FROM tenant_member m USING since_tenant s
 WHERE s.id = m.tenant_id
   AND NOT EXISTS (SELECT 1 FROM since_kept k
                    WHERE k.kind = 'tenant_member' AND k.key = m.tenant_id::text || ' ' || m.user_id);

-- 5. A grant withdrawn since the copy, given again after it or not: its token
--    gone again, and the withdrawal as it was.
UPDATE mailbox_mapping m SET source_secret_ref = NULL, grant_withdrawn_at = w.at
  FROM since_withdrawn w
 WHERE w.id = m.id AND (m.source_secret_ref IS NOT NULL OR m.grant_withdrawn_at IS DISTINCT FROM w.at);

-- 6. A link or a recommendation withdrawn since: withdrawn again, at its time,
--    so that it opens nothing.
UPDATE mapping_link l SET revoked_at = r.at FROM since_revoked r
 WHERE r.kind = 'mapping_link' AND r.id = l.id AND l.revoked_at IS NULL;
UPDATE person_link l SET revoked_at = r.at FROM since_revoked r
 WHERE r.kind = 'person_link' AND r.id = l.id AND l.revoked_at IS NULL;
DO $gift$
BEGIN
  IF to_regclass('public.gift') IS NOT NULL THEN
    UPDATE gift g SET revoked_at = r.at, revoked_by = r.by FROM since_revoked r
     WHERE r.kind = 'gift' AND r.id = g.id AND g.revoked_at IS NULL;
  END IF;
END
$gift$;

-- 7. A password removed since from a destination a person had connected on
--    their link: removed again, as the removal did it (withdrawPersonDestination
--    in apps/api). The stored sign-in goes whole. What of it was the owner's is
--    in the account's settings, but for the workspace of a Cirrux Drive, which
--    the next sign-in records again. Every migration into the account is held
--    from the moment of the removal, with a line in the audit log that says it
--    was the destination, which the person's page reads; and the account is
--    nobody's, so a new link asks for its password.
UPDATE connection c SET secret_ref = NULL, status = 'error', updated_at = now()
  FROM since_taken_back b WHERE b.connection_id = c.id;
UPDATE mailbox_mapping m SET grant_withdrawn_at = b.at
  FROM since_taken_back b JOIN mailbox x ON x.connection_id = b.connection_id
 WHERE x.id = m.target_mailbox_id AND m.grant_withdrawn_at IS NULL;
INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at)
  SELECT m.tenant_id, 'the rollback from the copy before an update', 'mapping.grant_withdrawn', 'mapping',
         jsonb_build_object('mappingId', m.id, 'role', 'target', 'provider', c.kind), b.at
    FROM since_taken_back b
    JOIN connection c ON c.id = b.connection_id
    JOIN mailbox x ON x.connection_id = b.connection_id
    JOIN mailbox_mapping m ON m.target_mailbox_id = x.id;
DO $granted$
BEGIN
  IF to_regclass('public.person_granted_connection') IS NOT NULL THEN
    DELETE FROM person_granted_connection g USING since_taken_back b WHERE b.connection_id = g.connection_id;
  END IF;
END
$granted$;

-- 8. A migration that started over since: its copies can be gone from the new
--    account, and the books restored here say that they are there. No pass puts
--    them back. So it is paused, as the press for it left it, and nothing of it
--    runs on those books. docs/operator-runbook.md has what to do with it, in
--    "A migration that started over since the copy".
WITH paused AS (
  UPDATE mailbox_mapping m SET status = 'paused', updated_at = now()
    FROM since_started_over s WHERE s.id = m.id AND m.status = 'active'
  RETURNING m.id, m.tenant_id
)
INSERT INTO audit_log (tenant_id, actor, action, entity, detail)
  SELECT tenant_id, 'the rollback from the copy before an update', 'mapping.status', 'mapping',
         jsonb_build_object('mappingId', id, 'from', 'active', 'to', 'paused', 'via', 'start_over')
    FROM paused;

-- 9. One that was starting over when the copy was taken, and that somebody
--    stopped after it: it is stopped again. In the books restored here the order
--    stands, and can have been confirmed, so the next tick would go on taking
--    copies out of the new account. What had gone by the Stop is gone, and these
--    books can say that it is there, as in 8. (The value is read as JSON in the
--    one row that is an order: another cursor is no JSON.)
UPDATE cursor c
   SET cursor_value = (c.cursor_value::jsonb || jsonb_build_object('stoppedAt', to_char(s.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))::text, updated_at = now()
  FROM since_stopped_over s
 WHERE c.mapping_id = s.id
   AND CASE WHEN c.folder_path = E'\x01start-over-ordered' AND c.cursor_value LIKE '{%' THEN NOT (c.cursor_value::jsonb ? 'stoppedAt') ELSE false END;

-- What it did, and the sign-in accounts to remove again once the hourly purge
-- has erased the organisations in 1 (idp-strays.sh refuses one that still
-- belongs somewhere).
SELECT format('since: %s organisation(s) erased after the copy are closed and due; the hourly purge erases them again.', count(*)) FROM since_erased;
SELECT format('since: migration %s started over after the copy, and its owner confirmed %s copies. It is paused.', s.id, s.copies)
  FROM since_started_over s JOIN mailbox_mapping m ON m.id = s.id ORDER BY s.id;
SELECT format('since: migration %s was starting over when the copy was taken, and was stopped after it. It is stopped again, and stays paused.', s.id)
  FROM since_stopped_over s JOIN mailbox_mapping m ON m.id = s.id ORDER BY s.id;
SELECT './deploy/compose/idp-strays.sh --subject ' || user_id || ' --remove' FROM since_subjects ORDER BY 1;

COMMIT;
TAIL
  } >"${out}.partial" || {
    rm -f -- "${out}.partial"
    refuse "$(basename "$out") could not be written. Nothing was written."
  }
  mv -- "${out}.partial" "$out"
  say "written: ${out}"
  say "It holds what was erased, closed, reopened, deleted or withdrawn after the copy taken ${taken}. Apply it to the app's database once that is restored from the copy, before the stack comes back:"
  say "  docker exec -i ${DB_CONTAINER} sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U \"\$POSTGRES_USER\" -d ${DB_NAME}' < ${out}"
  say "(docs/operator-runbook.md, \"The copy before an update\"). It goes with the copy."
  [ -n "${started_over}${stopped_over}" ] || return 0
  if [ -n "$started_over" ]; then
    say "$(wc -l <<<"$started_over") migration(s) started over after the copy. Their copies can be gone from the new account, while the copy's books say that they are there, and no pass puts them back. That file pauses each:"
    while IFS="'" read -r _ id _ copies _; do say "  ${id}, ${copies} copies confirmed"; done <<<"$started_over"
  fi
  if [ -n "$stopped_over" ]; then
    say "$(wc -l <<<"$stopped_over") migration(s) were starting over when the copy was taken, and somebody stopped that after it. In the copy's books it goes on by itself. That file stops each again:"
    while IFS="'" read -r _ id _; do say "  ${id}, stopped after the copy"; done <<<"$stopped_over"
  fi
  say "What to do with each: docs/operator-runbook.md, \"A migration that started over since the copy\"."
}

case "$CMD" in
  take) cmd_take ;;
  delete) cmd_delete ;;
  delete-if-proven) cmd_delete_if_proven ;;
  expire) cmd_expire ;;
  since) cmd_since ;;
esac
