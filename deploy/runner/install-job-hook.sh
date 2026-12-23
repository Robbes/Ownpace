#!/usr/bin/env bash
# install-job-hook.sh — give the self-hosted runner its own list of jobs
# (deploy/runner/job-started.sh; 0006 §AF, question 12).
#
#   ./deploy/runner/install-job-hook.sh [<runner directory>]           install, or update
#   ./deploy/runner/install-job-hook.sh --check [<runner directory>]   installed, and the same as this checkout's?
#   ./deploy/runner/install-job-hook.sh --remove [<runner directory>]  take it out again
#
# Run it as the account the runner runs as, from a checkout of this
# repository. Without a directory it looks under $HOME, three levels deep, for
# a directory holding a runner's registration (`.runner`), and refuses unless
# it finds exactly one.
#
# It copies the hook into the runner directory as `ownpace-job-started.sh`,
# readable and runnable by that account alone, and sets
# ACTIONS_RUNNER_HOOK_JOB_STARTED to it in the runner's `.env`, which the
# runner reads when it starts. So nothing changes until the runner's next
# start: restart it when no job runs. Where the runner was installed as a
# service, its `.service` file names the unit, and the restart is printed.
#
# --check exits 0 only when the `.env` names the hook, the hook is there and
# runnable, it is byte for byte this checkout's, and, where the runner runs as
# a service (its `.service` file names the unit), the service started after
# the hook was put in place, so the running runner uses it. A service that is
# not running takes the hook when it starts, and is no problem here. Run it
# after pulling a new list; live's deploy runs it in `deploy-check.sh
# afternoon`. --remove takes the line out of `.env` and deletes the hook; the
# runner takes every job again from its next start.
#
# What it prints stays on this machine's terminal: the runner directory is
# named in it. Do not paste it anywhere public.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_HOOK="${HERE}/job-started.sh"
HOOK_NAME='ownpace-job-started.sh'
VARIABLE='ACTIONS_RUNNER_HOOK_JOB_STARTED'

say() { printf 'install-job-hook: %s\n' "$*"; }
die() { printf 'install-job-hook: refused: %s\n' "$*" >&2; exit 2; }

mode=install
case "${1:-}" in
  --check) mode=check; shift ;;
  --remove) mode=remove; shift ;;
  -h | --help) sed -n '2,26p' "${BASH_SOURCE[0]}"; exit 0 ;;
  -*) die "unknown option ${1}. Use --check, --remove, or none." ;;
esac
[ "$#" -le 1 ] || die "one runner directory at most."

if [ "$#" -eq 1 ]; then
  dir="$1"
else
  mapfile -t found < <(find "$HOME" -maxdepth 3 -name .runner -type f -printf '%h\n' 2>/dev/null | sort -u)
  [ "${#found[@]}" -eq 1 ] || die "found ${#found[@]} runner directories under \$HOME (a .runner file, three levels deep). Name the one to use."
  dir="${found[0]}"
fi
[ -d "$dir" ] || die "${dir} is not a directory."
dir="$(cd "$dir" && pwd)"
[ -f "${dir}/.runner" ] || die "${dir} holds no runner registration (.runner)."
[ -f "$SOURCE_HOOK" ] || die "the hook is not beside this script (${SOURCE_HOOK})."

hook="${dir}/${HOOK_NAME}"
envfile="${dir}/.env"
line="${VARIABLE}=${hook}"

restart_hint() {
  if [ -f "${dir}/.service" ]; then
    say "It takes effect at the runner's next start. Restart it when no job runs:"
    say "  sudo systemctl restart \"\$(cat '${dir}/.service')\""
  else
    say "It takes effect at the runner's next start: restart the runner the way it is started on this machine, when no job runs."
  fi
}

# The .env without our line, written back whole (mode 600) with what is given.
write_env() {
  local tmp="${envfile}.ownpace-tmp"
  {
    if [ -f "$envfile" ]; then grep -v "^${VARIABLE}=" "$envfile" || true; fi
    if [ -n "${1:-}" ]; then printf '%s\n' "$1"; fi
  } >"$tmp"
  chmod 600 "$tmp"
  mv -f "$tmp" "$envfile"
}

case "$mode" in
  install)
    rm -f "$hook"
    install -m 0500 "$SOURCE_HOOK" "$hook"
    write_env "$line"
    say "the hook is in the runner directory, and its .env names it (${VARIABLE})."
    restart_hint
    ;;
  check)
    problems=0
    if ! [ -f "$envfile" ] || ! grep -qx "$line" "$envfile"; then
      say "NOT SET: the runner's .env does not name ${HOOK_NAME} as ${VARIABLE}."
      problems=1
    fi
    if ! [ -x "$hook" ]; then
      say "MISSING: ${HOOK_NAME} is not in the runner directory, or cannot run."
      problems=1
    elif ! cmp -s "$hook" "$SOURCE_HOOK"; then
      say "STALE: ${HOOK_NAME} differs from this checkout's deploy/runner/job-started.sh. Run this script without --check to update it."
      problems=1
    fi
    # In use: the runner reads its .env when it starts, so one started before
    # the hook was put in place runs every job without it until it starts
    # again. The hook's own time is when it was put in place: the install
    # writes it anew each time.
    in_use=''
    if [ "$problems" -eq 0 ] && [ -f "${dir}/.service" ]; then
      unit="$(head -n 1 "${dir}/.service")"
      state="$(systemctl show -p ActiveState --value "$unit" 2>/dev/null)" || state=''
      if [ "$state" != active ]; then
        say "the runner's service is not running (${state:-its state could not be read}): it takes the hook when it starts."
      else
        started="$(systemctl show -p ActiveEnterTimestamp --value "$unit" 2>/dev/null)" || started=''
        # date reads an empty string as today's midnight: only a time is a time.
        started_at=''
        if [ -n "$started" ] && [ "$started" != n/a ]; then
          started_at="$(date -d "$started" +%s 2>/dev/null)" || started_at=''
        fi
        put_at="$(stat -c %Y "$hook" 2>/dev/null)" || put_at=''
        if ! [[ "$started_at" =~ ^[0-9]+$ ]] || ! [[ "$put_at" =~ ^[0-9]+$ ]]; then
          say "UNKNOWN: when the runner's service started, or when the hook was put in place, could not be read."
          problems=1
        elif [ "$started_at" -lt "$put_at" ]; then
          say "NOT IN USE: the runner's service started before the hook was put in place, and runs without it. Restart it when no job runs."
          problems=1
        else
          in_use=1
        fi
      fi
    fi
    if [ "$problems" -eq 0 ]; then
      if [ -n "$in_use" ]; then
        say "OK: the runner's .env names the hook, it is this checkout's, and the runner's service started after it was put in place."
      else
        say "OK: the runner's .env names the hook, and it is this checkout's. (A runner started before it was set does not use it yet.)"
      fi
    fi
    exit "$problems"
    ;;
  remove)
    write_env ''
    rm -f "$hook"
    say "removed: the runner's .env no longer names a job-started hook, and ${HOOK_NAME} is gone."
    restart_hint
    ;;
esac
