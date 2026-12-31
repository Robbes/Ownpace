#!/usr/bin/env bash
# stack-kind.sh — the one place live's marker is named (workplan 0132 T1g,
# 0143 T9).
#
# TWO STACKS SHARE THE REFERENCE MACHINE. The OTA stack is the demo and the
# nightly gate's target, rebuilt from `main` every night. `ownpace-live` holds
# testers' data and moves only by hand, from a tag (0132 D7). Several scripts
# have to tell them apart before they write anything:
#
#   rehearse-capacity.sh        refuses live: rehearsal organisations never
#                               reach the stack testers use (0143 T9, built)
#   the managed gate            refuses a persisted .env that is live's,
#                               before it copies it (0132 T1g, built:
#                               refuse-live-env.sh)
#   compose_project             refuses live's exact marker on the OTA stack's
#                               project (0132 T1b; env-read.sh reads the two
#                               values below as data, it cannot source this)
#   bootstrap-managed.sh        refuses --with-demo on live (0132 T5,
#                               built: stack_may_be_live)
#   setup-managed-demo.sh, seed-managed.sh, seed-demo-dav-content.sh and
#   deploy/selfhost/setup-stalwart.sh
#                               the demo's own scripts, run by hand: each
#                               refuses live in those same words, before it
#                               calls or changes anything (0139: demo_may_run)
#   deploy-live.sh              refuses a .env WITHOUT the marker (0132 T6,
#                               built: stack_is_live)
#   stand-up-live.sh            refuses a .env WITHOUT the marker, before
#                               live's first bring-up (0132 T1b: stack_is_live)
#   rotate-db-passwords.sh      --sync and --rotate refuse live; --check runs
#                               on any stack, it changes nothing (0132 T2,
#                               built: stack_may_be_live)
#   copy-before-update.sh       refuses a .env WITHOUT the marker: the copy
#                               before an update is live's (0139:
#                               stack_is_live)
#   ensure-env-secrets.sh       writes BACKUP_RETENTION_DAYS=0 on a blank
#                               alpha line off live only, where no copy is
#                               kept; on live it says so and writes nothing
#                               (0134 T1: stack_may_be_live)
#   dump-idp.sh and             on live write only into that copy's
#   trigger-version.sh          directory (trigger-version.sh until alpha.18), and it refused its
#                               drill there (0139: stack_may_be_live)
#   smoke-managed.sh            the nightly gate's own check, in those words
#                               too: it makes organisations and deletes an item
#                               (0139: demo_may_run)
#   restore-drill.sh            refuses live: its dump and its second database
#                               would be copies outside that directory (0134
#                               T5: stack_may_be_live)
#   www-ota.sh                  refuses live: live's copy of the site moves
#                               with deploy-live.sh alone (0132 T1g:
#                               stack_may_be_live)
#   setup-zitadel.sh            refuses, on live, a run that would add a
#                               sign-in provider while any of its keys holds
#                               a value; --print and the two timer modes are
#                               not refused (0140 T10: stack_may_be_live,
#                               live_sign_in_keys_set)
#   reset-demo-mail.sh          refuses live before Docker is asked
#                               anything: it resets the OTA demo's mail lane
#                               once, by hand (0119: stack_may_be_live)
#
# Each of them reads the marker's name from here, so it is spelled once. Live's
# .env carries the line
#
#   STACK_KIND=production
#
# and the OTA stack's does not carry the key at all. The value says what the
# stack holds: people's data. It is read from the .env FILE, with the same
# reader Compose's own values go through (env-read.sh). Surrounding whitespace,
# double quotes and case make no difference, so `"Production "` is live too.
#
# TWO QUESTIONS, TWO ANSWERS. A refusal and a permission need different ones.
#
#   stack_is_live       exactly live's marker. For a check that must FIND it
#                       before going on: deploy-live.sh (0132 T6).
#   stack_may_be_live   live's marker, or anything that could be a slip of it:
#                       any value that is not a kind listed below as not live,
#                       and a line naming the key that the reader cannot read
#                       (indented, or with spaces around `=`). For a REFUSAL,
#                       which errs towards live: the rehearsal, the gate,
#                       --with-demo, and rotate-db-passwords.sh's --sync and
#                       --rotate.
#
# Usage:  . "${SCRIPT_DIR}/stack-kind.sh"
#         if stack_may_be_live "$ENV_FILE"; then …refuse…; fi

# compose_project (env-read.sh) reads these two with env_value, as data: keep
# each a plain KEY=value line.
STACK_KIND_KEY=STACK_KIND
STACK_KIND_LIVE=production
# LIVE'S ORGANISATION AT THE IDENTITY PROVIDER is named Ownpace (workplan 0135
# open question 8; the owner, 2026-10-17: "The sign-in organisation name on
# live: "Ownpace": yes"). stand-up-live.sh writes it into live's .env as
# ZITADEL_ORG_NAME before the provider's first start, which managed.yml hands
# the provider as ZITADEL_FIRSTINSTANCE_ORG_NAME; setup-zitadel.sh renames an
# organisation that already stands, on live, when that key is empty.
LIVE_ORG_NAME=Ownpace
# LIVE'S SIGN-IN PAGE OFFERS EMAIL AND PASSWORD ONLY (privacy §4.4, §7 and §8;
# the owner's ops-social-signin (a), workplan 0139 T0 fact 4, 0140 T10).
# setup-zitadel.sh adds Google, Microsoft, GitHub or Apple as a way to sign in
# whenever that provider's keys below hold a value, and never deletes one:
# emptying every pair only hides the buttons, on its next run
# (docs/managed-bring-up.md, §8b). So stand-up-live.sh and deploy-live.sh
# refuse live's .env while any of them does (live_sign_in_keys_set), before a
# button reaches a tester, and setup-zitadel.sh refuses it itself, run by hand
# or by bootstrap-managed.sh, in every run that reaches the providers. They
# are every IDP_* key managed.env.example declares but
# IDP_UPSTREAM_CALLBACK_URL, the identity provider's own return address, which
# setup-zitadel.sh writes; the three scripts' guards read the list from the
# example, so a provider added there fails them until it is added here.
LIVE_REFUSED_SIGN_IN_KEYS=(
  IDP_GOOGLE_CLIENT_ID IDP_GOOGLE_CLIENT_SECRET
  IDP_MICROSOFT_CLIENT_ID IDP_MICROSOFT_CLIENT_SECRET IDP_MICROSOFT_TENANT
  IDP_GITHUB_CLIENT_ID IDP_GITHUB_CLIENT_SECRET
  IDP_APPLE_CLIENT_ID IDP_APPLE_TEAM_ID IDP_APPLE_KEY_ID IDP_APPLE_PRIVATE_KEY
)
# The kinds known NOT to be live. None yet: the OTA stack's .env does not carry
# the key. A kind given to the OTA stack later goes here, or every refusal
# takes it for live's.
STACK_KINDS_NOT_LIVE=()

# env_value and stack_kind_clean, from the one reader of a compose .env.
# shellcheck source=deploy/compose/env-read.sh
. "$(dirname "${BASH_SOURCE[0]}")/env-read.sh"

# stack_kind_clean <value>, from env-read.sh as well: a value of the marker as
# it is compared, without surrounding whitespace or double quotes, in lower
# case. Also for a value that did not come from a file, such as one exported
# into a shell. It lives there because compose_project compares the marker too
# (0132 T1b): a live .env with no COMPOSE_PROJECT_NAME is refused rather than
# brought up on the OTA stack's project. That function reads the two values
# above out of this file as data; it cannot source it, since this file
# sources env-read.sh.

# stack_kind <env-file> — the marker's value in that file, cleaned, or nothing
# when the file does not carry the key (or carries it empty).
stack_kind() {
  stack_kind_clean "$(env_value "${1:-}" "$STACK_KIND_KEY")"
}

# stack_is_live <env-file> — true when that file carries exactly live's marker.
stack_is_live() {
  [ "$(stack_kind "${1:-}")" = "$STACK_KIND_LIVE" ]
}

# live_sign_in_keys_set <env-file> — each key of LIVE_REFUSED_SIGN_IN_KEYS that
# holds a value in that file, one per line: its name, never its value. Read as
# setup-zitadel.sh reads them (env_value), so double quotes count as a value,
# empty ones too, and KEY= or KEY='' does not.
live_sign_in_keys_set() {
  local key
  for key in "${LIVE_REFUSED_SIGN_IN_KEYS[@]}"; do
    [ -z "$(env_value "${1:-}" "$key")" ] || printf '%s\n' "$key"
  done
}

# LIVE'S SUPPORT ADDRESS (workplan 0144 T6 (a); the owner, 2026-11-29:
# "support yes"). VITE_SUPPORT_EMAIL is the address live's pages show a tester
# before and after sign-in (SupportLine.tsx), and the one the sign-in mails
# name (setup-zitadel.sh). Empty, the pages show nobody to write to, while the
# mails fall back to the service's public address; and what is not one
# address stops setup-zitadel.sh. So stand-up-live.sh and deploy-live.sh
# refuse live's .env with either, before anything is written, and
# setup-zitadel.sh holds the mails to the same shape. One address: a local
# part and a domain with a dot, and nothing a mail would carry to every tester
# as something else (a space, a second @, a comma, a quote, or a {{ a template
# would read as a variable).
SUPPORT_ADDRESS_SHAPE='^[^[:space:]@{}<>",;]+@[^[:space:]@{}<>",;]+\.[A-Za-z]{2,}$'

# live_support_address <env-file> — how its VITE_SUPPORT_EMAIL serves a tester,
# one word, never the value:
#   empty    nothing, once one pair of double quotes is off, as Compose hands
#            the web its build argument, and the rest trimmed, as the web
#            reads it (supportAddressFrom): the pages show nobody to write to
#   not-one  not SUPPORT_ADDRESS_SHAPE, trimmed, as setup-zitadel.sh reads it
#            (env_value: double quotes are part of it)
#   ok       one address
live_support_address() {
  local raw web
  raw="$(env_value "${1:-}" VITE_SUPPORT_EMAIL)"
  web="$raw"
  if [ "${#web}" -ge 2 ] && [ "${web:0:1}" = '"' ] && [ "${web: -1}" = '"' ]; then
    web="${web:1:${#web}-2}"
  fi
  web="${web#"${web%%[![:space:]]*}"}"
  web="${web%"${web##*[![:space:]]}"}"
  if [ -z "$web" ]; then
    printf 'empty'
    return 0
  fi
  raw="${raw#"${raw%%[![:space:]]*}"}"
  raw="${raw%"${raw##*[![:space:]]}"}"
  if [[ "$raw" =~ $SUPPORT_ADDRESS_SHAPE ]]; then
    printf 'ok'
  else
    printf 'not-one'
  fi
}

# stack_kind_may_be_live <cleaned value> — true for any value but nothing and
# the kinds known not to be live.
stack_kind_may_be_live() {
  local kind="${1:-}" known
  [ -n "$kind" ] || return 1
  for known in ${STACK_KINDS_NOT_LIVE[@]+"${STACK_KINDS_NOT_LIVE[@]}"}; do
    [ "$kind" = "$known" ] && return 1
  done
  return 0
}

# stack_may_be_live <env-file> — true when that file carries live's marker or
# something that could be a slip of it (the header says which).
stack_may_be_live() {
  local file="${1:-}"
  stack_kind_may_be_live "$(stack_kind "$file")" && return 0
  # The key on a line env_value does not read. Only its presence is asked
  # here, never its value: that stays env_value's.
  [ -f "$file" ] || return 1
  awk -v k="$STACK_KIND_KEY" '
    $0 ~ ("^[[:space:]]*(export[[:space:]]+)?" k "[[:space:]]*=") && $0 !~ ("^(export[[:space:]]+)?" k "=") { found = 1 }
    END { exit found ? 0 : 1 }' "$file"
}

# demo_may_run <script> <env-file> — what each script of the demo asks before
# anything else: false, with why on stderr, when that .env is, or could be,
# live's. The demo has accounts whose passwords are in this repository, and
# live holds testers' data (workplan 0132 T5). True without a .env: a
# developer's checkout, and the self-host end-to-end run's, have none. The
# words are bootstrap-managed.sh's, which refuses --with-demo for the same
# reason.
demo_may_run() {
  stack_may_be_live "$2" || return 0
  {
    echo "[$1] refused: $2 has a ${STACK_KIND_KEY} line: live's marker (${STACK_KIND_KEY}=${STACK_KIND_LIVE}), or something that could be a slip of it. Its value is not printed."
    echo "[$1] ownpace-live never has the demo: it creates accounts and organisations with fixed, published credentials (workplan 0132 T5)."
    echo "[$1] Nothing has run. Run this from the OTA stack's checkout, or a developer's. If this is not live's .env, look at that line:"
    echo "[$1] only a .env without the key, or with a kind stack-kind.sh lists as not live, takes the demo."
  } >&2
  return 1
}
