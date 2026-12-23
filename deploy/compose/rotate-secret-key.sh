#!/usr/bin/env bash
# rotate-secret-key.sh — change the key the stored credentials are encrypted
# under, and retire the old one only once nothing needs it (workplan 0186 T5,
# §6, §7; ADR-0037 decision 4).
#
#   ./deploy/compose/rotate-secret-key.sh begin  [--dry-run] [--accept-unreadable=N]
#   ./deploy/compose/rotate-secret-key.sh check  [--dry-run]
#   ./deploy/compose/rotate-secret-key.sh retire [--dry-run] [--give-up-the-copy]
#
# Run from the stack's own checkout (live: ~/ownpace-live; the OTA stack: its
# own). The whole procedure, with the hold and the bring-up
# between these steps, is docs/operator-runbook.md, "Rotating the credentials
# key". In short:
#
#   1. copy .env off the machine; start the hold, wait for the drain
#   2. rotate-secret-key.sh begin       the old key becomes the previous one
#   3. copy .env off the machine again: it holds the only copy of the new key
#   4. the bring-up; rotate-secret-key.sh check
#   5. operator.sh secrets rotate; operator.sh secrets
#   6. lift the hold; a pass succeeds (live-pass-check.sh)
#   7. once no copy needs it: rotate-secret-key.sh retire; the bring-up;
#      rotate-secret-key.sh check; the old key out of the copy kept off the
#      machine
#
# TWO VARIABLES (0186 §4). SECRET_ENCRYPTION_KEY is the current key: every
# write uses it. SECRET_ENCRYPTION_KEY_PREVIOUS is one previous key, held
# during a rotation only, read with and never written with. The api and the
# worker read both once, at start, from their container's environment, and log
# `credentials keys: current <id>, previous <id|none>`: a key's id, never the
# key (packages/core/src/secrets.ts says how an id is derived; this script
# derives it the same way, with node).
#
# begin refuses, before anything changes:
#   xtrace (set -x, bash -x, SHELLOPTS, BASH_XTRACEFD): tracing prints values;
#   CI (CI or GITHUB_ACTIONS set): no E2E lane rotates a key (0186 §4), and a
#       run's log is public;
#   no .env, no current key, or a current key that is not 32 bytes;
#   a previous key already set: one rotation finishes before the next begins
#       (0186 decision 3). In an emergency, retire --give-up-the-copy first;
#   `operator.sh secrets` finding rows no key reads, unless
#       --accept-unreadable=N names exactly how many: those rows were lost
#       before the rotation and stay lost, and a number that has changed since
#       they were read is refused again;
#   the api or the worker holding other keys than .env names (check, below);
#   on live, a copy copy-before-update.sh take refuses, or a checkout that is
#       not at a release tag (the copy is named after the release it holds);
#   on live, a copy older than this begin. take keeps a deploy's copy until its
#       update is proven, takes no second one, and ends well. As the way back
#       it is the wrong one: it holds the databases from before that deploy.
# Then, on live, it takes the copy (copy-before-update.sh take <the running
# tag>): restored with the old key, it is the way back if the new key is lost
# (0186 §8). The OTA stack keeps no copy (copy-before-update.sh is live's
# only) and says so. It makes a new key on this machine (openssl rand -hex 32),
# writes the old value to SECRET_ENCRYPTION_KEY_PREVIOUS and the new one to
# SECRET_ENCRYPTION_KEY in one write (env-upsert.sh --stdin: neither value is
# ever an argument), reads .env back, and prints the two ids, never a key.
#
# check changes nothing. It asks Docker which two values the api's and the
# worker's running containers were started with (docker container inspect),
# and compares their ids with the ids of the keys .env holds. That lasts as
# long as the container does. The line above is logged once, and the log is
# capped (managed.yml, x-logging): it is gone from a container that has run for
# some days, which is when retire runs. Exit 0 when both hold what .env names;
# 1 when one does not (the bring-up has not run since .env changed, or a parser
# read .env otherwise:
# ./deploy/compose/check-env-agreement.sh --fix deploy/compose/.env, the
# bring-up, check); 2 when a container could not be asked.
#
# retire refuses, before anything changes:
#   xtrace and CI, as begin does; no previous key set (nothing to retire);
#   a row that still needs the previous key (0186 §6 condition 1): any row
#       only the previous key reads, or any format-2 row naming its id, from
#       `operator.sh secrets`'s secrets-proof line. --give-up-the-copy does not
#       skip this: run operator.sh secrets rotate first;
#   the api or the worker holding other keys than .env names (check);
#   a copy in copy-before-update's directory (condition 2): it was taken while
#       rows were under the previous key, and a copy restored without its key
#       restores every credential as unreadable. It goes once its update is
#       proven, or after day 6 (copy-before-update.sh). --give-up-the-copy is
#       the emergency path (0186 §6, §8): it skips this condition only, and
#       says what it gives up: that copy becomes unreadable for credentials
#       once the previous key is gone from everywhere, and a restore from it
#       means every credential in it is entered again.
# Then it empties SECRET_ENCRYPTION_KEY_PREVIOUS in .env (an empty value: no
# key is ever an argument). Condition 3, the api and the worker running
# without it and a pass succeeding since, is the bring-up's, check's and
# live-pass-check.sh's, after it; it says so.
#
# --dry-run, for each: every refusal above is still made, nothing is written,
# no copy is taken (copy-before-update.sh take --dry-run says what it would
# do), no key is made, and it says what it would have done.
#
# WHAT IS NEVER PRINTED. Neither key, at any step: only ids. No .env line, and
# nothing of a container's environment. A value travels in the environment of
# the one command that needs it (node, to derive an id; env-upsert.sh's
# standard input, to write it), never as an argument, which `ps` shows every
# account on the machine.
#
# Exit: 0 done (or, with --dry-run, would be); 1 refused, nothing changed;
#       2 usage, or (check) a container that could not be asked.
case "$-" in *x*) ROTATE_KEY_TRACED=1 ;; *) ROTATE_KEY_TRACED='' ;; esac; set +x
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"
CURRENT_VAR=SECRET_ENCRYPTION_KEY
PREVIOUS_VAR=SECRET_ENCRYPTION_KEY_PREVIOUS

say() { printf '[rotate-secret-key] %s\n' "$@"; }
item() { printf '    %s\n' "$@"; }
refuse() {
  printf '[rotate-secret-key] refused: %s\n' "$1" >&2
  shift
  [ "$#" -eq 0 ] || printf '  %s\n' "$@" >&2
  printf '[rotate-secret-key] Nothing was changed.\n' >&2
  exit 1
}
usage() {
  [ "$#" -eq 0 ] || printf '[rotate-secret-key] %s\n' "$1" >&2
  cat >&2 <<'EOF'
usage: ./deploy/compose/rotate-secret-key.sh begin  [--dry-run] [--accept-unreadable=N]
       ./deploy/compose/rotate-secret-key.sh check  [--dry-run]
       ./deploy/compose/rotate-secret-key.sh retire [--dry-run] [--give-up-the-copy]
(from the stack's own checkout; --help for more)
EOF
  exit 2
}

if [ -n "$ROTATE_KEY_TRACED" ] || [ -n "${BASH_XTRACEFD+set}" ]; then
  refuse "this was started with xtrace (set -x, bash -x, SHELLOPTS or BASH_XTRACEFD). Tracing prints every value a command is given, and this handles the credentials key." \
    "Run it again without tracing."
fi

# ---------------------------------------------------------------- arguments --

CMD="${1:-}"
[ "$#" -eq 0 ] || shift
case "$CMD" in
  begin | check | retire) ;;
  -h | --help)
    sed -n '2,/^case "\$-"/p' "${BASH_SOURCE[0]}" | sed '$d'
    exit 0
    ;;
  '') usage "no command: begin, check or retire" ;;
  *) usage "unknown command '${CMD}'" ;;
esac
DRY_RUN=''
GIVE_UP_THE_COPY=''
ACCEPT_UNREADABLE=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --give-up-the-copy)
      [ "$CMD" = retire ] || usage "--give-up-the-copy is retire's only"
      GIVE_UP_THE_COPY=1
      ;;
    --accept-unreadable=*)
      [ "$CMD" = begin ] || usage "--accept-unreadable is begin's only"
      ACCEPT_UNREADABLE="${arg#--accept-unreadable=}"
      [[ "$ACCEPT_UNREADABLE" =~ ^[0-9]+$ ]] || usage "--accept-unreadable takes a number of rows"
      ;;
    *) usage "unknown option '${arg}'" ;;
  esac
done

if [ "$CMD" != check ] && { [ -n "${CI:-}" ] || [ -n "${GITHUB_ACTIONS:-}" ]; }; then
  refuse "this is CI (CI or GITHUB_ACTIONS is set). No E2E lane rotates a key (workplan 0186 §4): the managed E2E lane keeps its stack's own key, and a run's log is public." \
    "A rotation is the operator's, at the machine: docs/operator-runbook.md, Rotating the credentials key."
fi

# env_value and compose_project, the one reader of a compose .env.
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# Live's marker, named once.
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"
# The copy's directory, by its one name (sourced, it defines only that).
# shellcheck source=deploy/compose/copy-before-update.sh
. "${SCRIPT_DIR}/copy-before-update.sh"

[ -f "$ENV_FILE" ] || refuse "${ENV_FILE} does not exist. This changes the key of the stack that .env describes."
for arg in COMPOSE_ENV_FILES COMPOSE_FILE; do
  if [ -n "${!arg+set}" ]; then
    refuse "this shell has ${arg} set. Compose would follow it to another stack's files instead of this checkout's." \
      "Open a new shell (or: unset ${arg}) and run this again."
  fi
done
COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" || refuse "the checkout's project could not be read (above)."
COMPOSE=(docker compose -f "${SCRIPT_DIR}/managed.yml" --env-file "${ENV_FILE}")

# ----------------------------------------------------------------- key ids --

# key_id <variable> — the id of the key held in this shell's variable of that
# name, derived as secrets.ts derives it (keyIdOf): the first 8 bytes of
# HMAC-SHA-256 of `ownpace credentials key id` under the key, in hex. The
# value travels in node's environment, never its arguments. Prints `invalid`
# for a value that is not 32 bytes as 64 hex or 44 base64 characters, and
# nothing for an empty one.
key_id() {
  local value="${!1}"
  [ -n "$value" ] || return 0
  ROTATE_KEY_VALUE="$value" node -e '
    const v = process.env.ROTATE_KEY_VALUE || "";
    let k = null;
    if (v.length === 64) k = Buffer.from(v, "hex");
    else if (v.length === 44) k = Buffer.from(v, "base64");
    if (!k || k.length !== 32) { process.stdout.write("invalid"); process.exit(0); }
    const id = require("crypto").createHmac("sha256", k).update("ownpace credentials key id").digest().subarray(0, 8).toString("hex");
    process.stdout.write(id);
  '
}

# The two keys .env holds, read as the bring-up reads them, and their ids.
read_keys() {
  CURRENT_VALUE="$(env_value "$ENV_FILE" "$CURRENT_VAR")"
  PREVIOUS_VALUE="$(env_value "$ENV_FILE" "$PREVIOUS_VAR")"
  CURRENT_ID="$(key_id CURRENT_VALUE)"
  PREVIOUS_ID="$(key_id PREVIOUS_VALUE)"
  [ -n "$CURRENT_ID" ] || refuse "${ENV_FILE} holds no ${CURRENT_VAR}: there is no current key." \
    "A stack's first key is made by ensure-env-secrets.sh (the bring-up's env phase), not by this."
  [ "$CURRENT_ID" != invalid ] || refuse "${CURRENT_VAR} in ${ENV_FILE} is not 32 bytes as 64 hex or 44 base64 characters. Its value is not printed."
  if [ -n "$PREVIOUS_VALUE" ] && [ "$PREVIOUS_ID" = invalid ]; then
    refuse "${PREVIOUS_VAR} in ${ENV_FILE} is not 32 bytes as 64 hex or 44 base64 characters. Its value is not printed."
  fi
  if [ -n "$PREVIOUS_ID" ] && [ "$PREVIOUS_ID" = "$CURRENT_ID" ]; then
    refuse "${CURRENT_VAR} and ${PREVIOUS_VAR} in ${ENV_FILE} hold the same key (id ${CURRENT_ID}). The api and the worker refuse to start on that." \
      "Empty ${PREVIOUS_VAR} if no rotation is under way."
  fi
}

expected_line() {
  printf 'current %s, previous %s' "$CURRENT_ID" "${PREVIOUS_ID:-none}"
}

# --------------------------------------------------------------- the check --

# started_with <service> — the two variables its running container was started
# with, into HELD_CURRENT and HELD_PREVIOUS, read from Docker (.Config.Env, as
# deploy-live.sh's api_env reads it), and no other variable. False when no
# container runs, or Docker could not be asked. Neither value is printed.
HELD_CURRENT=''
HELD_PREVIOUS=''
started_with() {
  local id env line
  HELD_CURRENT='' HELD_PREVIOUS=''
  id="$("${COMPOSE[@]}" ps -q "$1" 2>/dev/null)" || return 1
  [ -n "$id" ] || return 1
  env="$(docker container inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$id" 2>/dev/null)" || return 1
  while IFS= read -r line; do
    case "$line" in
      "${CURRENT_VAR}="*) HELD_CURRENT="${line#*=}" ;;
      "${PREVIOUS_VAR}="*) HELD_PREVIOUS="${line#*=}" ;;
    esac
  done <<<"$env"
}

# held_line — what HELD_CURRENT and HELD_PREVIOUS are, in expected_line's form.
held_line() {
  local current previous
  current="$(key_id HELD_CURRENT)"
  previous="$(key_id HELD_PREVIOUS)"
  if [ "$current" = invalid ]; then
    printf 'a %s that is not 32 bytes' "$CURRENT_VAR"
  elif [ "$previous" = invalid ]; then
    printf 'a %s that is not 32 bytes' "$PREVIOUS_VAR"
  elif [ -z "${current}${previous}" ]; then
    printf 'no key'
  else
    printf 'current %s, previous %s' "${current:-none}" "${previous:-none}"
  fi
}

# processes_hold — the keys the api's and the worker's containers were started
# with against .env's ids. Returns 0 when both agree, 1 when one holds other
# keys, 2 when a container could not be asked; says which.
processes_hold() {
  local svc found rc=0 want
  want="$(expected_line)"
  for svc in api worker; do
    if ! started_with "$svc"; then
      printf '  %s: no running container Docker could be asked about (is it up?)\n' "$svc" >&2
      [ "$rc" -eq 1 ] || rc=2
      continue
    fi
    found="$(held_line)"
    if [ "$found" != "$want" ]; then
      printf '  %s holds %s; .env names %s\n' "$svc" "$found" "$want" >&2
      rc=1
    else
      item "${svc} holds ${found}"
    fi
  done
  HELD_CURRENT='' HELD_PREVIOUS=''
  return "$rc"
}

require_processes_hold() {
  local rc=0
  processes_hold || rc=$?
  [ "$rc" -eq 0 ] && return 0
  refuse "the api and the worker do not both hold the keys .env names (above)." \
    "Bring the stack up from this checkout (./deploy/compose/bootstrap-managed.sh --only app recreates both from .env), then run ./deploy/compose/rotate-secret-key.sh check." \
    "If one still differs, a parser read .env otherwise: ./deploy/compose/check-env-agreement.sh --fix deploy/compose/.env, the bring-up, check."
}

# --------------------------------------------------------------- the proof --

# read_proof — runs operator.sh secrets, shows its report, and reads its
# secrets-proof line into PROOF_<FIELD>. Refuses when it cannot.
read_proof() {
  local out line field
  say "operator.sh secrets:"
  if ! out="$("${SCRIPT_DIR}/operator.sh" secrets 2>&1)"; then
    printf '%s\n' "$out" | sed 's/^/    /' >&2
    refuse "./deploy/compose/operator.sh secrets did not complete (above), so which rows need which key cannot be said."
  fi
  printf '%s\n' "$out" | sed 's/^/    /'
  line="$(awk '/^secrets-proof: / { l = $0 } END { print l }' <<<"$out")"
  [ -n "$line" ] || refuse "./deploy/compose/operator.sh secrets printed no secrets-proof line. Is this checkout's operator.ts from before alpha.32?"
  for field in checked unreadable under-previous previous-key-rows current previous; do
    local value
    value="$(sed -n "s/.* ${field}=\([^ ]*\).*/\1/p" <<<"$line")"
    [ -n "$value" ] || refuse "the secrets-proof line carries no ${field}."
    case "$field" in
      checked) PROOF_CHECKED="$value" ;;
      unreadable) PROOF_UNREADABLE="$value" ;;
      under-previous) PROOF_UNDER_PREVIOUS="$value" ;;
      previous-key-rows) PROOF_PREVIOUS_ROWS="$value" ;;
      current) PROOF_CURRENT="$value" ;;
      previous) PROOF_PREVIOUS="$value" ;;
    esac
  done
  say "operator.sh secrets read ${PROOF_CHECKED} stored credential(s): ${PROOF_UNREADABLE} unreadable, ${PROOF_UNDER_PREVIOUS} only under the previous key, ${PROOF_PREVIOUS_ROWS} in format 2 naming it."
  if [ "$PROOF_CURRENT" != "$CURRENT_ID" ] || [ "$PROOF_PREVIOUS" != "${PREVIOUS_ID:-none}" ]; then
    refuse "operator.sh secrets read current ${PROOF_CURRENT}, previous ${PROOF_PREVIOUS}; .env names $(expected_line). They read the same .env, so something between them differs: ./deploy/compose/check-env-agreement.sh deploy/compose/.env."
  fi
}

# ---------------------------------------------------------------- the copy --

# copy_says <key> — that line of the kept copy's note, above its first blank
# line (copy-before-update.sh's note_value), or nothing.
copy_says() {
  sed -n "/^\$/q;s/^${1}=//p" "$(copy_before_update_dir)/${COPY_NOTE}"
}

# require_own_copy <began> — refuses unless the copy in copy-before-update's
# directory is the one this begin took, by the time its note says. A dry run
# took none: it refuses the copy a take would keep, and passes one past its
# limit, which a take deletes before it takes its own.
require_own_copy() {
  local began="$1" dir epoch taken before from
  dir="$(copy_before_update_dir)"
  if [ ! -f "${dir}/${COPY_NOTE}" ]; then
    [ -z "$DRY_RUN" ] || return 0
    refuse "copy-before-update.sh take ended well, and there is no copy's note in ${dir}. Without a copy there is no way back if the new key is lost."
  fi
  epoch="$(copy_says taken_epoch)"
  if [[ "$epoch" =~ ^[0-9]+$ ]]; then
    [ "$epoch" -lt "$began" ] || return 0
    if [ -n "$DRY_RUN" ] && [ $((began - epoch)) -gt "$COPY_EXPIRE_AFTER" ]; then return 0; fi
  fi
  taken="$(copy_says taken)"
  before="$(copy_says before)"
  from="$(copy_says from)"
  if [ -n "$before" ] && [ "$before" = "${from%% (*}" ]; then
    refuse "copy-before-update.sh kept a copy older than this begin (taken ${taken:-at a time its note does not say}) and took none: an earlier begin took it, or a second deploy of ${before}. Restored because the new key was lost, it would also undo everything done since." \
      "Ask ./deploy/compose/copy-before-update.sh delete first: a deploy's copy goes once that deploy is proven." \
      "If it answers \"no deploy has taken since the copy was taken\", an earlier begin took it, for a rotation that did not go through or is over, and nothing will prove it: remove it with rm -r ${dir}, or wait until after day 6." \
      "Then run this again: begin takes its own."
  fi
  refuse "copy-before-update.sh kept a copy older than this begin (taken ${taken:-at a time its note does not say}, before ${before:-a tag its note does not name}) and took none. It holds the databases from before that update: restored because the new key was lost, it would also undo that update and everything done since." \
    "It goes once that update is proven (by itself, or with ./deploy/compose/copy-before-update.sh delete), and after day 6 whatever happens." \
    "Run this again once it is gone: begin takes its own."
}

# ---------------------------------------------------------------- commands --

read_keys
say "${COMPOSE_PROJECT}: .env names $(expected_line)"

case "$CMD" in
  check)
    rc=0
    processes_hold || rc=$?
    case "$rc" in
      0)
        say "the api and the worker both hold what .env names."
        if [ -n "$PREVIOUS_ID" ]; then
          say "A rotation is under way. Next: ./deploy/compose/operator.sh secrets rotate, then ./deploy/compose/operator.sh secrets."
        else
          say "No rotation is under way: no previous key is held."
        fi
        ;;
      1)
        printf '[rotate-secret-key] the api and the worker do not both hold what .env names (above). A credential one writes the other may not read.\n' >&2
        printf '  Bring the stack up from this checkout, then check again; if one still differs, ./deploy/compose/check-env-agreement.sh --fix deploy/compose/.env first.\n' >&2
        ;;
      *)
        printf '[rotate-secret-key] a container could not be asked (above), so nothing is established.\n' >&2
        ;;
    esac
    [ -z "$DRY_RUN" ] || say "dry run: check writes nothing either way."
    exit "$rc"
    ;;

  begin)
    began="$(date -u +%s)"
    if [ -n "$PREVIOUS_ID" ]; then
      refuse "a previous key is already held (id ${PREVIOUS_ID}): a rotation is under way, and one finishes before the next begins (workplan 0186 decision 3)." \
        "Finish it: ./deploy/compose/operator.sh secrets rotate, then ./deploy/compose/rotate-secret-key.sh retire." \
        "In an emergency (a key suspected exposed), retire early with ./deploy/compose/rotate-secret-key.sh retire --give-up-the-copy, then begin."
    fi
    require_processes_hold
    read_proof
    if [ "$PROOF_UNREADABLE" != "$ACCEPT_UNREADABLE" ]; then
      refuse "operator.sh secrets found ${PROOF_UNREADABLE} row(s) no key reads, and --accept-unreadable=${ACCEPT_UNREADABLE} was given." \
        "Each is listed above with its remedy. They were lost before this rotation, and a rotation cannot bring them back." \
        "Once you have read the list, run this again with --accept-unreadable=${PROOF_UNREADABLE}."
    fi

    # The copy: the way back if the new key is lost (0186 §8). Live only.
    if stack_is_live "$ENV_FILE"; then
      tag="$(git -C "$REPO_ROOT" describe --tags --exact-match HEAD 2>/dev/null)" ||
        refuse "live's checkout is not at a release tag, and the copy is named after the release it holds. Live runs a tag: check out the one that is running."
      take=("${SCRIPT_DIR}/copy-before-update.sh" take)
      [ -z "$DRY_RUN" ] || take+=(--dry-run)
      take+=("$tag")
      say "the copy before the rotation (copy-before-update.sh take ${tag}):"
      "${take[@]}" || refuse "copy-before-update.sh take refused or failed (above). Without a copy there is no way back if the new key is lost."
      require_own_copy "$began"
    else
      say "this stack is not live: copy-before-update.sh keeps live's copies only, so no copy is taken."
    fi

    if [ -n "$DRY_RUN" ]; then
      say "dry run: no key was made and .env was not written. begin would make a new key, write it to ${CURRENT_VAR}, and move the current one (id ${CURRENT_ID}) to ${PREVIOUS_VAR}."
      exit 0
    fi

    NEW_VALUE="$(openssl rand -hex 32)"
    [[ "$NEW_VALUE" =~ ^[0-9a-f]{64}$ ]] || refuse "openssl rand -hex 32 did not answer 64 hex characters."
    NEW_ID="$(key_id NEW_VALUE)"
    [ "$NEW_ID" != "$CURRENT_ID" ] || refuse "the new key has the same id as the current one. Run this again."
    printf '%s=%s\n%s=%s\n' "$CURRENT_VAR" "$NEW_VALUE" "$PREVIOUS_VAR" "$CURRENT_VALUE" |
      "${SCRIPT_DIR}/env-upsert.sh" --stdin "$ENV_FILE" >/dev/null ||
      refuse "env-upsert.sh did not write ${ENV_FILE} (above): it writes all of it or none, so .env is as it was."
    unset NEW_VALUE
    old_id="$CURRENT_ID"
    read_keys
    if [ "$CURRENT_ID" != "$NEW_ID" ] || [ "$PREVIOUS_ID" != "$old_id" ]; then
      printf '[rotate-secret-key] .env was written, and reads back as %s, not current %s, previous %s.\n' "$(expected_line)" "$NEW_ID" "$old_id" >&2
      printf '  Look at it before anything else (its values are not printed): ./deploy/compose/check-env-agreement.sh deploy/compose/.env.\n' >&2
      exit 1
    fi
    say "begun: .env now names current ${CURRENT_ID} (new, made on this machine), previous ${PREVIOUS_ID}."
    say "Next, in this order (docs/operator-runbook.md, Rotating the credentials key):"
    item "1. copy .env off the machine now: it holds the only copy of the new key"
    item "2. the bring-up, from this checkout (./deploy/compose/bootstrap-managed.sh --only app): the api and the worker are recreated with both keys"
    item "3. ./deploy/compose/rotate-secret-key.sh check"
    item "4. ./deploy/compose/operator.sh secrets rotate, then ./deploy/compose/operator.sh secrets"
    item "5. lift the hold; a pass succeeds (./deploy/compose/live-pass-check.sh on live)"
    item "6. once no copy needs the old key: ./deploy/compose/rotate-secret-key.sh retire"
    ;;

  retire)
    [ -n "$PREVIOUS_ID" ] || refuse "no previous key is held: there is nothing to retire." \
      "./deploy/compose/rotate-secret-key.sh check says what the api and the worker hold."
    require_processes_hold
    read_proof
    if [ "$PROOF_UNDER_PREVIOUS" != 0 ] || [ "$PROOF_PREVIOUS_ROWS" != 0 ]; then
      refuse "rows still need the previous key (id ${PREVIOUS_ID}): ${PROOF_UNDER_PREVIOUS} read only under it, ${PROOF_PREVIOUS_ROWS} in format 2 naming it (workplan 0186 §6, condition 1)." \
        "Move them first: ./deploy/compose/operator.sh secrets rotate, then run this again." \
        "--give-up-the-copy does not skip this: a row only the previous key reads is lost the moment it goes."
    fi

    copies="$(copy_before_update_dir)"
    kept=''
    if [ -e "$copies" ] && [ -n "$(find "$copies" -mindepth 1 -maxdepth 1 -print -quit 2>/dev/null)" ]; then
      kept="$(sed -n 's/^taken=//p' "${copies}/${COPY_NOTE}" 2>/dev/null | sed -n 1p)"
      kept="${kept:-a time its note does not say}"
    fi
    if [ -n "$kept" ] && [ -z "$GIVE_UP_THE_COPY" ]; then
      refuse "a copy of the databases is still kept (taken ${kept}, in ${copies}). It holds rows under the previous key, and a copy restored without its key restores every credential as unreadable (workplan 0186 §6, condition 2)." \
        "It goes once its update is proven (copy-before-update.sh delete), or after day 6 (the daily duties). Run this again then." \
        "In an emergency (a key suspected exposed): --give-up-the-copy, which gives that copy up for credentials."
    fi
    if [ -n "$kept" ]; then
      say "GIVING UP THE COPY taken ${kept} (--give-up-the-copy, workplan 0186 §6, §8):"
      item "once the previous key (id ${PREVIOUS_ID}) is gone from .env and from the copy kept off the machine,"
      item "a restore from that copy means every credential in it is entered again. The rest of it restores as before."
    elif [ -n "$GIVE_UP_THE_COPY" ]; then
      say "--give-up-the-copy: no copy is kept here, so it gives up nothing."
    fi

    if [ -n "$DRY_RUN" ]; then
      say "dry run: .env was not written. retire would empty ${PREVIOUS_VAR} (id ${PREVIOUS_ID})."
      exit 0
    fi
    "${SCRIPT_DIR}/env-upsert.sh" "$ENV_FILE" "${PREVIOUS_VAR}=" >/dev/null ||
      refuse "env-upsert.sh did not write ${ENV_FILE} (above)."
    retired="$PREVIOUS_ID"
    read_keys
    [ -z "$PREVIOUS_ID" ] || {
      printf '[rotate-secret-key] .env was written, and still names a previous key (%s). Look at it: ./deploy/compose/check-env-agreement.sh deploy/compose/.env.\n' "$PREVIOUS_ID" >&2
      exit 1
    }
    say "retired: .env names current ${CURRENT_ID}, previous none. The old key (id ${retired}) is gone from .env."
    say "Next (workplan 0186 §6, condition 3):"
    item "1. the bring-up, from this checkout (./deploy/compose/bootstrap-managed.sh --only app): the api and the worker are recreated without it"
    item "2. ./deploy/compose/rotate-secret-key.sh check: both say previous none"
    item "3. a pass succeeds (./deploy/compose/live-pass-check.sh on live)"
    item "4. then remove the old key (id ${retired}) from the copy of .env kept off the machine"
    ;;
esac
