#!/usr/bin/env bash
# deploy-day.sh — live's deploy from the hold to the last check, in one command
# (workplan 0187 T8).
#
# WHY. The owner, 2026-12-21: "The deployment now costs a lot of steps, that I
# copy paste. Can you perhaps merge most of the steps into one or a few
# scripts, or remove steps that are no longer needed?" deploy-check.sh took the
# reading out of a deploy. Four pastes were left between the hold and the
# runner, with two waits that a person sat out: `before`, asked again until the
# hold was five minutes old, and `after`, ten minutes after the deploy. At
# alpha.55's deploy (2026-12-30) the owner asked for the next step ten times.
#
# WHAT IT DOES. It runs those four, each a script of its own that says what it
# does, and it waits where a person waited:
#
#   1. deploy-check.sh before <tag>, the tag's own copy. While the hold is all
#      that stops it (none is on yet, it is too young, or a pass still runs),
#      it asks again a minute later, thirty times. Anything else that stops
#      it ends this too.
#   2. site-visits.sh, because the deploy replaces the site's container and the
#      log its visits are counted from.
#   3. deploy-live.sh <tag>.
#   4. deploy-check.sh after <tag>, ten minutes after that, because one of its
#      checks waits for a count that is made every ten minutes. When it stops,
#      it is asked once more five minutes later.
#
# IT GOES ON ONLY WHEN THE STEP BEFORE SAID THAT ALL IS WELL. When it ends
# early, its last lines say what stopped it, whether anything was moved, and
# what live runs now.
#
# A DEPLOY WITH NO WAY BACK IS ASKED FOR BY NAME. `before` says whether a deploy
# would be one-way: afterwards an older release is no way back, and the copy
# the deploy takes is. In a row of commands somebody reads that line before the
# next one. Here nobody has to be looking, so a one-way deploy wants --one-way
# on the command line, and without it nothing is moved.
#
# WHAT STAYS YOURS (docs/managed-bring-up.md, "A deploy, step by step"): the CI
# runner off before and on after, which takes sudo; the hold on and off, in the
# app; a look in the app; and the check from outside. It says them at the end.
#
# INSIDE tmux, and it refuses anywhere else: it runs for half an hour, and a
# phone that loses its connection would end it halfway a deploy.
#
# THE DEPLOY THAT BRINGS THIS SCRIPT. A checkout at a release before it has no
# copy. Run the tag's own, from live's checkout:
#
#   git fetch -q --tags origin && bash <(git show <tag>:deploy/compose/deploy-day.sh) <tag>
#
# Usage:  ./deploy/compose/deploy-day.sh [--one-way] <tag>
# Exit:   0 live runs <tag>, and `after` said ALL OK;
#         1 stopped before the deploy: nothing was moved;
#         2 usage, or not run where it can;
#         3 the deploy did not take, and deploy-live.sh's own lines say why;
#         4 live runs <tag>, and `after` stopped on something.
set -euo pipefail

# One minute between two tries of `before`, for this many.
HOLD_TRIES=30
# After the deploy, and once more when `after` stopped.
AFTER_WAITS=(600 300)

say() { printf '\n=== %s\n' "$*"; }

usage() {
  echo "usage: ./deploy/compose/deploy-day.sh [--one-way] <tag>" >&2
  echo "(from live's checkout, inside tmux; its first lines say what it does)" >&2
  exit 2
}

# before_said <tag> — the tag's own check, from git's objects: the running
# release's may know less. Its lines on standard output; its exit is the check's.
before_said() {
  git show "$1:deploy/compose/deploy-check.sh" | bash -s -- before "$1" 2>&1
}

# only_the_hold <what the check said> — 0 when the hold is all that stops it.
# The dry run refuses while the hold is not ready, so it stops with it.
only_the_hold() {
  local stops
  stops="$(sed -n 's/^STOP \([^:]*\): .*/\1/p' <<<"$1")"
  grep -qx 'hold' <<<"$stops" && ! grep -qvx -e 'hold' -e 'dry run' <<<"$stops"
}

# wait_for_before <tag> — asks until it says ALL OK, and prints it whole then.
# While it waits it prints the hold's own line whenever that changes.
wait_for_before() {
  local tag="$1" said='' line='' last='' try
  for ((try = 1; try <= HOLD_TRIES; try++)); do
    if said="$(before_said "$tag")"; then
      printf '%s\n' "$said"
      BEFORE_SAID="$said"
      return 0
    fi
    if ! only_the_hold "$said"; then
      printf '%s\n' "$said"
      return 1
    fi
    line="$(sed -n 's/^STOP hold: //p' <<<"$said")"
    if [ "$line" != "$last" ]; then
      printf '%s  waiting for the hold: %s\n' "$(date +%H:%M)" "$line"
      last="$line"
    fi
    sleep 60
  done
  printf '%s\n' "$said"
  echo "The hold was not ready in ${HOLD_TRIES} tries, a minute apart."
  return 1
}

nothing_moved() {
  say "STOPPED before the deploy: $1"
  echo "Nothing was moved. Live runs what it ran. Run this again once that is settled."
  exit 1
}

main() {
  local one_way='' tag='' wait rc after_ok=''
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --one-way) one_way=1 ;;
      -h | --help) usage ;;
      -*) usage ;;
      *) [ -z "$tag" ] || usage; tag="$1" ;;
    esac
    shift
  done
  [[ "$tag" =~ ^v[0-9][A-Za-z0-9._-]*$ ]] || usage

  # Its own directory, or, handed over by bash itself (above), the one under
  # the directory it is run from.
  local here
  if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
    here="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  else
    here="$(pwd)"
  fi
  if [ ! -f "$here/deploy/compose/deploy-live.sh" ]; then
    echo "deploy-day: no deploy/compose/deploy-live.sh here: run it from live's checkout" >&2
    exit 2
  fi
  cd "$here"
  if [ -z "${TMUX:-}" ]; then
    echo "deploy-day: run it inside tmux, or a lost connection ends it halfway a deploy:" >&2
    echo "  tmux new -s deploy -c \"\$PWD\" || tmux attach -t deploy" >&2
    exit 2
  fi

  git fetch -q --tags origin || nothing_moved "origin's tags could not be fetched"
  git show "${tag}:deploy/compose/deploy-check.sh" >/dev/null 2>&1 || nothing_moved "there is no ${tag} here with a deploy-check.sh"

  say "1 of 4  the check before ${tag}"
  BEFORE_SAID=''
  wait_for_before "$tag" || nothing_moved "the check before said STOP, above"
  if grep -q '^ok   dry run: .*one-way' <<<"$BEFORE_SAID" && [ -z "$one_way" ]; then
    nothing_moved "this deploy is one-way: afterwards the copy it takes is the only way back. Add --one-way to go on"
  fi

  say "2 of 4  the visits so far, before the site's container goes"
  ./deploy/compose/site-visits.sh || nothing_moved "the visits could not be counted"

  say "3 of 4  the deploy"
  rc=0
  ./deploy/compose/deploy-live.sh "$tag" || rc=$?
  if [ "$rc" -ne 0 ]; then
    say "STOPPED: the deploy did not take (exit ${rc}). Its own last lines, above, say why."
    echo "The hold is still on and the runner is still off. Leave both, and read those lines first."
    exit 3
  fi

  for wait in "${AFTER_WAITS[@]}"; do
    say "4 of 4  the check after, in $((wait / 60)) minutes. A good moment to look in the app."
    sleep "$wait"
    if ./deploy/compose/deploy-check.sh after "$tag"; then
      after_ok=1
      break
    fi
  done
  if [ -z "$after_ok" ]; then
    say "STOPPED: live runs ${tag}, and the check after said STOP, above."
    echo "The hold is still on. Ask that one check again with:"
    echo "  ./deploy/compose/deploy-check.sh -v after ${tag}"
    exit 4
  fi

  say "DONE: live runs ${tag}, and the check after said ALL OK."
  cat <<EOF
Left for you, in this order:
  1. Look in the app: signed in, and your migrations open.
  2. The CI runner on, with this tag's list (docs/managed-bring-up.md, step 9).
  3. The check from outside, green (step 10).
  4. The hold off, in the app, and then:
       ./deploy/compose/deploy-check.sh hold
  5. After the first daily duties (13:17 UTC):
       ./deploy/compose/deploy-check.sh afternoon ${tag}
EOF
}

# The whole file is read before its first command runs: deploy-live.sh moves the
# checkout to the tag, and this file with it.
main "$@"
exit $?
