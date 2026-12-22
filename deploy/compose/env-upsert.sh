#!/usr/bin/env bash
# env-upsert.sh — set or replace keys in a compose `.env` file, in place,
# without duplicating them and without disturbing the comments around them.
#
# Every other script in this directory READS deploy/compose/.env; this is the
# one that WRITES it, and it exists because the three obvious one-liners are
# all wrong in a way that only shows up later:
#
#   echo "K=v" >> .env        duplicates the key. Compose takes the LAST one,
#                             `set -a; . .env` takes the last one too — but a
#                             human reading the file sees the first and
#                             debugs a value that is not in force.
#   sed -i "s|^K=.*|K=v|"     silently does nothing when the key is absent,
#                             which is exactly the first-bring-up case.
#   sed + echo fallback       loses the key's place in the file, so the value
#                             ends up under an unrelated comment header.
#
# So: an existing key is replaced WHERE IT ALREADY IS (every duplicate of it
# collapsed into that one line), and a new key is appended at the end. The file
# is rewritten atomically — a crash mid-write leaves the old file, not half of
# a new one, because half a `.env` is a stack that boots with the wrong
# credentials rather than one that refuses.
#
# Usage:
#   env-upsert.sh <env-file> KEY=VALUE [KEY=VALUE ...]
#   env-upsert.sh --if-absent <env-file> KEY=VALUE ...   # never overwrite
#   printf 'KEY=%s\n' "$v" | env-upsert.sh --stdin <env-file>
#   env-upsert.sh --from-env <env-file> KEY [KEY ...]    # values by name
#
# --if-absent is for generated defaults (the host's DEPLOY_IMAGE_PLATFORM, say):
# it fills a key that is missing or empty and leaves an operator's own value
# alone. Without it, the given value wins — which is what you want when the
# value was just minted by the thing that owns it.
#
# --stdin reads the pairs from standard input, one KEY=VALUE per line (blank
# lines skipped), after any given as arguments. For a SECRET: an argument is
# on this process's command line, which `ps` shows every account on the
# machine while it runs, and a line on stdin is not. stand-up-live.sh writes
# the database passwords it generates this way (workplan 0132 T1b). The pairs
# are held to the same rules as arguments.
#
# --from-env takes each KEY's value from the environment variable of the same
# name, so a password never has to be an argument (workplan 0132 T2,
# rotate-db-passwords.sh). An argument is on this process's command line, which
# `ps` shows every user on the machine; the environment is readable by its
# owner only. A KEY that is unset or empty there is refused, and so is a
# KEY=VALUE, which would put the value where this option exists to keep it out.
#
# Exit codes: 0 wrote (or had nothing to write), 1 refused. Refusals name the
# key and the reason; see VALUE RULES below.
set -euo pipefail

IF_ABSENT=0
FROM_STDIN=0
FROM_ENV=0
while :; do
  case "${1:-}" in
    --if-absent) IF_ABSENT=1; shift ;;
    --stdin) FROM_STDIN=1; shift ;;
    --from-env) FROM_ENV=1; shift ;;
    *) break ;;
  esac
done

ENV_FILE="${1:-}"
shift || true

if [ "$FROM_STDIN" -eq 1 ] && [ "$FROM_ENV" -eq 1 ]; then
  echo "[env-upsert] REFUSED: --stdin and --from-env do not go together: --stdin reads KEY=VALUE pairs, --from-env reads names." >&2
  exit 1
fi

# The pairs from stdin join the arguments in this shell's own list, which is
# not the process's command line: `set --` changes what "$@" holds, never what
# `ps` reads.
if [ "$FROM_STDIN" -eq 1 ]; then
  while IFS= read -r stdin_pair || [ -n "$stdin_pair" ]; do
    [ -n "$stdin_pair" ] && set -- "$@" "$stdin_pair"
  done
  unset stdin_pair
fi

if [ -z "$ENV_FILE" ] || [ "$#" -eq 0 ]; then
  echo "usage: env-upsert.sh [--if-absent] [--stdin] <env-file> KEY=VALUE [KEY=VALUE ...]" >&2
  echo "       env-upsert.sh [--if-absent] --from-env <env-file> KEY [KEY ...]" >&2
  exit 1
fi

# --from-env: each name becomes NAME=<its value in this environment>, here,
# inside this process, so the rules below judge the value as they would any
# other. Nothing is printed but the name.
if [ "$FROM_ENV" -eq 1 ]; then
  declare -a FROM_PAIRS=()
  for name in "$@"; do
    if ! [[ "$name" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
      echo "[env-upsert] REFUSED ${name%%=*}: --from-env takes names only, and reads each value from the environment." >&2
      echo "[env-upsert] Nothing was written to ${ENV_FILE}." >&2
      exit 1
    fi
    if [ -z "${!name:-}" ]; then
      echo "[env-upsert] REFUSED ${name}: --from-env found it unset or empty in the environment." >&2
      echo "[env-upsert] Nothing was written to ${ENV_FILE}." >&2
      exit 1
    fi
    FROM_PAIRS+=("${name}=${!name}")
  done
  set -- "${FROM_PAIRS[@]}"
fi

# A SYMLINKED .env IS FOLLOWED, NOT REPLACED.
#
# The write below is write-temp-then-rename, and `mv -f tmp link` REPLACES THE
# LINK with a regular file. Silently: the next reader sees a perfectly good
# `.env`, and only the file it used to point at knows it has been orphaned.
#
# That matters because the machine runs the OTA stack from TWO checkouts — the
# operator's, and the gate's, which `actions/checkout` wipes of ignored files
# before every run and which therefore restores `.env` from
# `~/.persistent/<project>/`. The intended arrangement is one canonical
# file with the operator's checkout SYMLINKED to it, and a single upsert that
# quietly de-links it puts the two copies back out of step with nothing said.
#
# They did drift, on 2026-08-24, and the afternoon it cost is written up in
# workplan 0099: the `zitadel` role's password matched one copy, the bring-up
# presented the other, and the answer was a 300-second timeout followed by a
# crash loop that named a password nobody had changed.
#
# Resolving first also keeps the rename atomic. `mktemp "${ENV_FILE}.XXXXXX"`
# puts the temp file beside whatever ENV_FILE names — beside the LINK, on the
# link's filesystem, which need not be the target's. Renaming across
# filesystems is not atomic and `mv` falls back to copy-then-unlink.
if [ -L "$ENV_FILE" ]; then
  # `readlink -f` tolerates a missing FINAL component and nothing else, which
  # happens to be exactly the distinction worth making. A target file that does
  # not exist yet is a fresh machine — the operator linked to where the
  # persisted `.env` is going to live, and `touch` below creates it there. A
  # missing DIRECTORY on the way makes it fail, and refusing here is what stops
  # the run dying later inside `mktemp` with a bare "No such file or directory"
  # naming a path nobody typed.
  RESOLVED="$(readlink -f "$ENV_FILE" || true)"
  [ -n "$RESOLVED" ] || {
    echo "[env-upsert] REFUSED: ${ENV_FILE} is a symlink that cannot be resolved —" >&2
    echo "[env-upsert] a directory on the way to $(readlink "$ENV_FILE") does not exist." >&2
    echo "[env-upsert] Create it, or re-point the link. Nothing was written." >&2
    exit 1
  }
  ENV_FILE="$RESOLVED"
fi

touch "$ENV_FILE"

# VALUE RULES. Every consumer of this file sources it with `set -a; . .env`
# (the bring-up, the e2e workflow; deploy-tasks.sh and set-task-env.sh until alpha.18), so the file is not just
# read as data — it is EXECUTED by a shell. A value containing a quote, a
# backtick, a `$` or whitespace either changes meaning on the way in or runs as
# a command, and compose's own parser would disagree with the shell about which
# happened.
#
# This used to REFUSE all of those, on the reasoning that no value this repo
# writes needs them and that a quoting convention two parsers must agree on was
# not worth inventing. `check-env-agreement.sh` then went and specified exactly
# such a convention, because operators do have values that need them — a
# trusted-domains list is a sentence with spaces in it, and an OAuth secret is
# whatever the provider minted. Refusing here while the checker prescribes
# single quotes over there left the two scripts giving opposite instructions
# about the same line.
#
# So: a BARE-SAFE value is written bare, exactly as before — every value this
# repo generates is hex or a hostname, and those lines do not change. Anything
# else is written SINGLE-QUOTED, the one form neither Compose's dotenv nor
# bash's `source` expands, and the one `env-read.sh` and the checker both
# understand.
#
# Two things are still refused, because quoting cannot settle them:
#
#   - a value containing a SINGLE QUOTE. There is no representation both
#     parsers read identically, so the value itself has to change.
#   - a NEWLINE. One key, two lines, and the second is a command to the shell.
#
# Note this is deliberately less strict than `check-env-agreement.sh --fix`,
# which will not quote a `$` value: it sees only text, and cannot know whether
# `$HOME` was meant to expand. Here the caller passed the value it wants
# stored, so the intent is not in doubt — the bytes are the value.
reject() {
  echo "[env-upsert] REFUSED ${1}: ${2}" >&2
  echo "[env-upsert] Nothing was written to ${ENV_FILE}." >&2
  exit 1
}

declare -a NAMES=()
declare -a VALUES=()
# Each pair is named by its place in the list when it is refused, never by its
# text: an argument with no `=` may be a value typed without its name, the
# secret itself, and so may the text before a first `=` that is not a name.
# That reached the terminal, or a CI log, before (0006 §AG, an outside,
# read-only check of 2026-12-22). A valid name is printed, as below.
position=0
for pair in "$@"; do
  position=$((position + 1))
  case "$pair" in
    *=*) : ;;
    *) reject "pair ${position}" "not a KEY=VALUE pair (not printed: it may be a value)" ;;
  esac
  name="${pair%%=*}"
  value="${pair#*=}"
  [[ "$name" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] ||
    reject "pair ${position}" "the text before its first '=' is not a valid environment variable name (not printed: it may be part of a value)"
  [[ "$value" == *$'\n'* ]] &&
    reject "$name" "value contains a newline — one key over two lines, and the second line is a command to the shell"
  case "$value" in
    *\'*)
      reject "$name" "value contains a single quote — there is no form both compose's dotenv and bash's \`source\` read identically, so the value itself has to change"
      ;;
  esac
  # Bare when it can be, single-quoted when it cannot. Same set of characters
  # check-env-agreement.sh calls unambiguous, so what this writes is what that
  # accepts — the two are one rule stated twice, which is why they are tested
  # against each other.
  if [[ "$value" =~ ^[A-Za-z0-9_@%+=:,./-]*$ ]]; then
    written="$value"
  else
    written="'${value}'"
  fi
  NAMES+=("$name")
  VALUES+=("$written")
done

# --if-absent: drop the pairs whose key already carries a non-empty value.
# `^K=.` rather than `^K=`: a bare `K=` left behind by copying
# managed.env.example is an absent value, not a set one.
declare -a PENDING_NAMES=()
declare -a PENDING_VALUES=()
for i in "${!NAMES[@]}"; do
  if [ "$IF_ABSENT" -eq 1 ] && grep -qE "^${NAMES[$i]}=." "$ENV_FILE"; then
    continue
  fi
  PENDING_NAMES+=("${NAMES[$i]}")
  PENDING_VALUES+=("${VALUES[$i]}")
done

if [ "${#PENDING_NAMES[@]}" -eq 0 ]; then
  exit 0
fi

# The rewrite. awk rather than sed: sed would need one pass per key and could
# not both replace-in-place and append-if-missing in the same pass, which is
# how the "lost its place in the file" bug gets in.
#
# Keys and values reach awk through the ENVIRON array, never through the
# program text or -v, so a value containing an awk metacharacter is data.
TMP="$(mktemp "${ENV_FILE}.upsert.XXXXXX")"
trap 'rm -f "$TMP"' EXIT

UPSERT_COUNT="${#PENDING_NAMES[@]}" \
UPSERT_NAMES="$(printf '%s\n' "${PENDING_NAMES[@]}")" \
UPSERT_VALUES="$(printf '%s\n' "${PENDING_VALUES[@]}")" \
  awk '
  BEGIN {
    n = ENVIRON["UPSERT_COUNT"] + 0
    split(ENVIRON["UPSERT_NAMES"], names, "\n")
    split(ENVIRON["UPSERT_VALUES"], values, "\n")
    for (i = 1; i <= n; i++) { want[names[i]] = values[i]; seen[names[i]] = 0 }
  }
  {
    line = $0
    key = ""
    if (match(line, /^[A-Za-z_][A-Za-z0-9_]*=/)) {
      key = substr(line, 1, RLENGTH - 1)
    }
    if (key != "" && (key in want)) {
      if (seen[key] == 0) {
        # First occurrence keeps its place; later duplicates disappear, so the
        # value a reader sees and the value in force are the same line.
        print key "=" want[key]
        seen[key] = 1
      }
      next
    }
    print line
  }
  END {
    for (i = 1; i <= n; i++) {
      k = names[i]
      if (seen[k] == 0) print k "=" want[k]
    }
  }
' "$ENV_FILE" >"$TMP"

# Same directory, so this is a rename within one filesystem: atomic.
chmod --reference="$ENV_FILE" "$TMP" 2>/dev/null || chmod 600 "$TMP"
mv -f "$TMP" "$ENV_FILE"
trap - EXIT

for name in "${PENDING_NAMES[@]}"; do
  echo "[env-upsert] set ${name}"
done
