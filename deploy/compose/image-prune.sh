#!/usr/bin/env bash
# image-prune.sh — what Docker keeps on live's machine and nothing needs any
# more, removed once a day: images without a name, old versions of the images
# deploy/ names, and build cache (workplan 0143 T7).
#
# WHY. Every deploy builds the api, web and worker images again and builds or
# pulls what else its tag names, and the nightly gate and CI do the same on the
# same Docker. Until 2026-12-23 nothing removed what they replaced, so it grew,
# on the disk both stacks' databases are on, until a person looked.
#
# WHAT IT REMOVES, each only while no container has it, running or stopped:
#
#   an image without a name   what a build of api, web or worker leaves of the
#                             one before it, at the second daily run that finds
#                             it unused.
#   an old version            of an image that deploy/ names (its compose files'
#                             `image:` lines and its scripts' `…IMAGE="…"`),
#                             once every run for 14 days found it unused.
#   build cache               what no build has used for 14 days: `docker
#                             builder prune`, whose until= counts from the last
#                             use. A build after that takes longer, no more.
#
# UNUSED SINCE WHEN. Docker keeps no date of an image's last use. The date it
# has is the build's, which for a pulled image is upstream's, weeks before the
# pull. So this writes down when it first found each image unused, and counts
# from there; an image that a container has again starts over. The first run
# removes no image.
#
# THE WAY BACK STAYS, whatever its age. A rollback deploys the release before
# (docs/operator-runbook.md, "The copy before an update"). Its database, pooler
# and site run on images built on this machine under names of their own, and a
# build of an old one can fail: Alpine's mirror keeps only the newest build of a
# package (docs/managed-bring-up.md, "When the build cannot take the packages").
# So no image is removed that one of these names: the release the checkout is
# at, the last three that deploys.log names, and the one the copy before an
# update holds (its note's from=). The api, web and worker of a rollback are
# built again from its tag, as every deploy builds them. A release that cannot
# be read is a failed run with no image removed (hard rule 9).
#
# SOMEBODY ELSE'S STAYS. The machine's Docker may hold images that are not
# Ownpace's. A named one that deploy/ does not name is counted and left alone.
#
# NEVER A CONTAINER, NEVER A VOLUME, and no `--force` on an image: each goes by
# its own name with `docker image rm`, which Docker refuses for an image that a
# container has. One a container took since this looked is kept that way.
#
# THE SWITCH is IMAGE_PRUNE in live's .env. true, or empty: on, from the tag
# that carries this. false: nothing is removed, and the daily summary says so.
# Anything else is refused.
#
# WHAT IT LEAVES, in ~/.persistent/<project>/image-prune, this account's alone:
# `unused` (an image's id and since when, a line each) and `last`, the line
# box-checks.sh's daily summary is written from:
#   <epoch> <UTC time> removed|failed|off <without a name> <old versions>
#   <build cache, as Docker says it> <GB free before> <GB free after>
# with - for what was not read.
#
# LIVE'S ONLY, as the daily duties are (box-duties.sh, `images`). It prints
# names of images deploy/ names, counts and sizes; no value of the .env.
#
# Usage:  ./deploy/compose/image-prune.sh            # say what a run would remove
#         ./deploy/compose/image-prune.sh --remove   # remove it
# Exit:   0 done, or nothing to do, or switched off; 1 something could not be
#         read or removed (named); 2 refused before Docker was asked (not
#         live's .env, the project, IMAGE_PRUNE, an argument).
set -euo pipefail
# df's numbers and awk's, whatever the shell's language.
export LC_ALL=C

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"
# The copy's directory and its note's name (sourced, it defines only those).
# shellcheck source=deploy/compose/copy-before-update.sh
. "${SCRIPT_DIR}/copy-before-update.sh"

ENV_FILE="${SCRIPT_DIR}/.env"
# A day less an hour, and 14 of them: a daily run can start a little early.
NAMELESS_AFTER=$((86400 - 3600))
NAMED_DAYS=14
NAMED_AFTER=$((NAMED_DAYS * 86400 - 3600))
RELEASES_KEPT=3

say() { echo "[image-prune] $*"; }
fail_line() { echo "[image-prune] $*" >&2; }
refuse() {
  fail_line "REFUSED: $*"
  exit 2
}

REMOVE=''
case "$#:${1-}" in
  0:) ;;
  1:--remove) REMOVE=1 ;;
  *) refuse "this takes no argument but --remove. Usage: ./deploy/compose/image-prune.sh [--remove]" ;;
esac
[ -f "$ENV_FILE" ] || refuse "no .env beside this script (${ENV_FILE}). Run it from live's checkout."
stack_is_live "$ENV_FILE" ||
  refuse "${ENV_FILE} does not carry ${STACK_KIND_KEY} with live's value. Its value, if any, is not printed."
# Prints its own reason when it refuses (env-read.sh).
COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" ||
  refuse "the project this checkout drives could not be settled (the reason is above)"
# As Compose reads the line, or not at all: `  IMAGE_PRUNE=false`, indented,
# would read as a line that is not there, and remove what it says to leave.
unread="$(unread_keys "$ENV_FILE")" && ! grep -q ':IMAGE_PRUNE$' <<<"$unread" ||
  refuse "IMAGE_PRUNE is set in live's .env in a form this does not read (indented, a space before '=', or ':' for '='); its value is not printed. Write it KEY=value at the start of its line. Nothing was removed."
SWITCH="$(env_value "$ENV_FILE" IMAGE_PRUNE true)"
case "$SWITCH" in
  true | false) ;;
  *) refuse "IMAGE_PRUNE in live's .env is neither true nor false; its value is not printed. Nothing was removed." ;;
esac

# Live's own directory, never one the shell names.
unset MANAGED_ENV_PERSIST_DIR
STATE="${HOME}/.persistent/${COMPOSE_PROJECT}/image-prune"
umask 077
NOW="$(date -u +%s)"
ERR="$(mktemp)"
trap 'rm -f "$ERR"' EXIT

NAMELESS_GONE=0
NAMED_GONE=()
CACHE='-'
FREE_BEFORE='-'
FREE_AFTER='-'
FAILED=()

# keep_line <file> <text> — written whole or not at all.
keep_line() {
  mkdir -p "$STATE" && printf '%s\n' "$2" >"${STATE}/.$1.new" && mv -f "${STATE}/.$1.new" "${STATE}/$1"
}
# record <removed|failed|off> — the line the daily summary reads.
record() {
  keep_line last "${NOW} $(date -u -d "@${NOW}" +%Y-%m-%dT%H:%M:%SZ) $1 ${NAMELESS_GONE} ${#NAMED_GONE[@]} ${CACHE} ${FREE_BEFORE} ${FREE_AFTER}" || {
    fail_line "this run could not be recorded in ${STATE} (above)"
    return 1
  }
}
# stop <why> — before any image is removed.
stop() {
  fail_line "NOT DONE: $*; no image was removed"
  [ ! -s "$ERR" ] || sed 's/^/  /' "$ERR" >&2
  [ -z "$REMOVE" ] || record failed || true
  exit 1
}

if [ "$SWITCH" = false ]; then
  say "${COMPOSE_PROJECT}: off (IMAGE_PRUNE=false in live's .env): nothing was looked at or removed"
  [ -z "$REMOVE" ] || record off
  exit 0
fi

# ------------------------------------------------------- what a way back needs --

# names_at <commit> — each image deploy/ names at that commit, one a line, a
# ${VAR:-default} as its default. False when it names none, or one that this
# cannot read out in full.
names_at() {
  local lines
  lines="$(git -C "$REPO_ROOT" grep -hE '^[[:space:]]*image:[[:space:]]|^([A-Z][A-Z0-9_]*_)?IMAGE="[a-z]' "$1" -- 'deploy/*.yml' 'deploy/*.sh' 2>"$ERR")" || return 1
  lines="$(sed -E \
    -e 's/\$\{[A-Za-z_][A-Za-z0-9_]*:?-([^}]*)\}/\1/g' \
    -e "s/^[^:=]*[:=][[:space:]]*[\"']?([^[:space:]\"']+).*\$/\\1/" <<<"$lines" | sort -u)"
  [[ "$lines" != *'$'* ]] || return 1
  printf '%s\n' "$lines"
}
# repo_of <name> — an image's name without its tag and its digest.
repo_of() {
  local n="${1%%@*}"
  if [[ "${n##*/}" == *:* ]]; then n="${n%:*}"; fi
  printf '%s' "$n"
}

# as_docker_holds <name> — the names Docker lists for an image named so in a
# compose file: by its tag, and by its digest where the name has one.
as_docker_holds() {
  local n="${1%%@*}" repo
  repo="$(repo_of "$1")"
  if [[ "$1" == *@* ]]; then printf '%s\n' "${repo}@${1##*@}"; fi
  [ "$n" != "$repo" ] || n="${n}:latest"
  printf '%s\n' "$n"
}

declare -A KEEP=() OURS=()
keep_release() {
  local names n held
  git -C "$REPO_ROOT" cat-file -e "$1^{commit}" 2>"$ERR" && names="$(names_at "$1")" ||
    stop "the images ${2} names could not be read from this clone"
  while IFS= read -r n; do
    OURS["$(repo_of "$n")"]=1
    while IFS= read -r held; do KEEP["$held"]=1; done <<<"$(as_docker_holds "$n")"
  done <<<"$names"
}

DEPLOY_LOG="${HOME}/.persistent/${COMPOSE_PROJECT}/deploys.log"
keep_release HEAD "the release this checkout is at"
if [ -f "$DEPLOY_LOG" ]; then
  deployed="$(awk -F '\t' -v most="$RELEASES_KEPT" '
    $4 == "took" || $4 == "did-not-take" { c[++n] = $3 }
    END { for (i = n; i > 0 && k < most; i--) if (!(c[i] in seen)) { seen[c[i]] = 1; k++; print c[i] } }' "$DEPLOY_LOG" 2>"$ERR")" ||
    stop "deploys.log could not be read"
  for commit in $deployed; do keep_release "$commit" "a release deploys.log names (${commit:0:12})"; done
fi
NOTE="$(copy_before_update_dir)/${COPY_NOTE}"
if [ -e "$NOTE" ]; then
  from="$(sed -n '/^$/q;s/^from=//p' "$NOTE" 2>"$ERR")" || stop "the note of the copy before an update could not be read"
  [[ "$from" =~ \(([0-9a-f]{40})\)$ ]] || stop "the note of the copy before an update does not say which release it holds (from=)"
  keep_release "${BASH_REMATCH[1]}" "the release the copy before an update holds"
fi

# ------------------------------------------------------ what a container has --

# By the image's id, and by the name the container was started from.
declare -A USED=()
containers="$(docker ps --all --quiet --no-trunc 2>"$ERR")" || stop "docker could not list the containers"
for c in $containers; do
  if ! line="$(docker container inspect --format '{{.Image}}|{{.Config.Image}}' "$c" 2>"$ERR")"; then
    # One that ended since the list, a test's or a job's.
    grep -qi 'no such container' "$ERR" && continue
    stop "docker could not say which image a container has"
  fi
  USED["${line%%|*}"]=1
  while IFS= read -r name; do USED["$name"]=1; done <<<"$(as_docker_holds "${line#*|}")"
done

# -------------------------------------------------------------- the images --

declare -A SINCE=()
if [ -f "${STATE}/unused" ]; then
  while read -r id since; do
    [[ "$id" =~ ^sha256:[0-9a-f]{64}$ && "$since" =~ ^[0-9]+$ ]] || continue
    SINCE["$id"]="$since"
  done <"${STATE}/unused"
fi

images="$(docker image ls --all --quiet --no-trunc 2>"$ERR")" || stop "docker could not list the images"
images="$(sort -u <<<"$images")"
declare -A STILL=() REFS=()
NAMELESS_DUE=()
NAMED_DUE=()
WAITING=0 WAY_BACK=0 THEIRS=0
for id in $images; do
  if ! line="$(docker image inspect --format '{{range .RepoTags}}{{.}} {{end}}|{{range .RepoDigests}}{{.}} {{end}}' "$id" 2>"$ERR")"; then
    grep -qi 'no such image' "$ERR" && continue
    stop "docker could not say what an image is"
  fi
  tags="${line%%|*}" digests="${line#*|}"
  # Used, a way back's, or somebody else's: by any one of its names.
  [ -z "${USED[$id]:-}" ] || continue
  kept='' theirs=''
  for name in $tags $digests; do
    [ -z "${USED[$name]:-}" ] || continue 2
    [ -z "${KEEP[$name]:-}" ] || kept=1
    [ -n "${OURS[$(repo_of "$name")]:-}" ] || theirs=1
  done
  if [ -n "$kept" ]; then
    WAY_BACK=$((WAY_BACK + 1))
    continue
  elif [ -n "$theirs" ]; then
    THEIRS=$((THEIRS + 1))
    continue
  fi
  since="${SINCE[$id]:-$NOW}"
  STILL["$id"]="$since"
  # What it is removed by: its names, or its digests where it has none, or its id.
  REFS["$id"]="${tags:-${digests:-$id}}"
  if [ -z "$tags$digests" ]; then
    if [ $((NOW - since)) -ge "$NAMELESS_AFTER" ]; then NAMELESS_DUE+=("$id"); else WAITING=$((WAITING + 1)); fi
  elif [ $((NOW - since)) -ge "$NAMED_AFTER" ]; then
    NAMED_DUE+=("$id")
  else
    WAITING=$((WAITING + 1))
  fi
done
KEPT_SAID="kept: ${WAY_BACK} a way back needs, ${WAITING} not unused for long enough yet, ${THEIRS} that deploy/ does not name"

if [ -z "$REMOVE" ]; then
  say "${COMPOSE_PROJECT}: a run would remove ${#NAMELESS_DUE[@]} image(s) without a name, ${#NAMED_DUE[@]} old version(s), and the build cache no build has used for ${NAMED_DAYS} days"
  for id in ${NAMED_DUE[@]+"${NAMED_DUE[@]}"}; do say "  ${REFS[$id]% }"; done
  say "${KEPT_SAID}"
  say "nothing was removed: --remove removes them, as the daily duty does"
  exit 0
fi

# ------------------------------------------------------------- the removal --

# disk_free — the GB free on the filesystem of Docker's data root, or -.
disk_free() {
  local root kb
  root="$(docker info --format '{{.DockerRootDir}}' 2>/dev/null)" && [ -n "$root" ] &&
    kb="$(df -P -k -- "$root" 2>/dev/null | awk 'NR == 2 { print $4 }')" && [[ "$kb" =~ ^[0-9]+$ ]] || {
    printf -- '-'
    return 0
  }
  awk -v kb="$kb" 'BEGIN { printf "%.1f", kb / 1048576 }'
}
# take_away <id> — every name of it; false when any of it stays.
take_away() {
  local ref
  for ref in ${REFS[$1]}; do
    docker image rm "$ref" >/dev/null 2>"$ERR" && continue
    grep -qi 'no such image' "$ERR" && continue
    # A container took it since the look, or another image is built on it.
    if ! grep -qiE 'conflict|dependent child' "$ERR"; then
      FAILED+=("${ref} could not be removed")
      sed 's/^/  /' "$ERR" >&2
    fi
    return 1
  done
}

FREE_BEFORE="$(disk_free)"
for id in ${NAMELESS_DUE[@]+"${NAMELESS_DUE[@]}"}; do
  if take_away "$id"; then NAMELESS_GONE=$((NAMELESS_GONE + 1)); fi
  unset "STILL[$id]"
done
for id in ${NAMED_DUE[@]+"${NAMED_DUE[@]}"}; do
  if take_away "$id"; then NAMED_GONE+=("${REFS[$id]% }"); fi
  unset "STILL[$id]"
done
if cache="$(docker builder prune --force --filter "until=$((NAMED_DAYS * 24))h" 2>"$ERR")"; then
  # Its last line, in either of the two ways Docker says it.
  if [[ "${cache##*$'\n'}" =~ ^Total([[:space:]]reclaimed[[:space:]]space)?:[[:space:]]*([0-9]+(\.[0-9]+)?[kMGT]?B)$ ]]; then CACHE="${BASH_REMATCH[2]}"; fi
else
  FAILED+=("the build cache could not be pruned")
  sed 's/^/  /' "$ERR" >&2
fi
FREE_AFTER="$(disk_free)"

unused=''
for id in ${STILL[@]+"${!STILL[@]}"}; do unused+="${id} ${STILL[$id]}"$'\n'; done
keep_line unused "${unused%$'\n'}" || FAILED+=("what is unused since when could not be written in ${STATE}")

for name in ${NAMED_GONE[@]+"${NAMED_GONE[@]}"}; do say "  removed ${name}"; done
room="not read"
if [ "$FREE_BEFORE" != - ] && [ "$FREE_AFTER" != - ]; then room="${FREE_BEFORE} GB before, ${FREE_AFTER} GB after"; fi
said_cache="${CACHE} of build cache"
[ "$CACHE" != - ] || said_cache="the build cache (Docker gave no size)"
say "${KEPT_SAID}"
say "${COMPOSE_PROJECT}: ${NAMELESS_GONE} image(s) without a name, ${#NAMED_GONE[@]} old version(s) and ${said_cache} removed; free space on Docker's disk ${room}"
if [ "${#FAILED[@]}" -gt 0 ]; then
  for f in "${FAILED[@]}"; do fail_line "NOT DONE: ${f}"; done
  record failed || true
  exit 1
fi
record removed
