#!/usr/bin/env bash
# settings-check.sh — the settings that published sentences rest on, held to
# those sentences: what live's api and worker containers were started with,
# against the privacy policy in this checkout, the text live publishes
# (workplan 0139).
#
# WHY. Each of these can be typed wrong in live's .env, and nothing says so:
# the service runs on, and a sentence testers read is no longer true.
#
#   OWNPACE_STAGE (api, worker)     the code knows one word, `alpha`, and reads
#                                   anything else as no Alpha (holdsAtCeiling,
#                                   packages/managed/src/data-ceiling.ts). While
#                                   §9 says "During the Alpha we make no
#                                   backups", it is `alpha`; once it no longer
#                                   does (docs/ending-the-alpha.md), empty.
#   BACKUP_RETENTION_DAYS (api)     the days a customer who closes is told a
#                                   copy can still hold their data; §9: "can
#                                   remain in it for at most 7 days".
#   LEDGER_RETENTION_DAYS (worker)  how long a pass's log lines are kept; §9:
#                                   "60 days".
#   ZAMMAD_URL (api)                with ZAMMAD_TOKEN set as well, a problem
#                                   report goes to a helpdesk; §4.5: "sends your
#                                   report as an email".
#   OWNPACE_WHO_WRITES (api, worker)
#                                   exactly `true` offers the list of who
#                                   writes to a mailbox, and anything else is
#                                   off (whoWritesAvailability,
#                                   packages/shared/src/correspondent-list.ts).
#                                   On, it rests on §4.7, "The list of who
#                                   writes to a mailbox", which says what such
#                                   a list reads and keeps.
#   OWNPACE_WHO_WRITES_ACCOUNTS (api, worker)
#                                   exactly `true` offers that list for a
#                                   mailbox added under Accounts too, in no
#                                   migration yet. §4.7 speaks of a mailbox you
#                                   migrate. Until the policy says the other
#                                   list as well, this one is not on (workplan
#                                   0188 §12; since 2026-12-27).
#
# THE NUMBERS ARE THE TEXT'S. They are read from site/legal/privacy.md and
# privacy.nl.md, as the page shows them (no HTML comment), and must be the same
# in both. A sentence this no longer finds is a failure, never agreement (hard
# rule 9); scripts/a-setting-behind-a-published-sentence.unit.test.ts runs this
# on the repository's own texts, so a pull request that rewords one fails there.
#
# FROM THE CONTAINERS, NOT FROM .env: a value corrected in .env and not brought
# up is not what testers get. An empty number is the code's own default.
#
# WHEN. Once a day, as the duty `settings` (box-duties.sh), and after every
# deploy, by deploy-check.sh after.
#
# WHAT IT PRINTS. The setting's name, its container, what the policy says and
# what is wrong. Never the value it has (deploy-check.sh shows these lines, and
# prints no value from .env), and no other variable leaves the pipe it is read
# through.
#
# Usage:  ./deploy/compose/settings-check.sh     (from live's checkout)
# Exit:   0 each one agrees; 1 one does not, or could not be read (each named);
#         2 refused before Docker was asked (not live's .env, the project, an
#         argument).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"

ENV_FILE="${SCRIPT_DIR}/.env"
LEGAL_DIR="${SCRIPT_DIR}/../../site/legal"
# What the code reads an empty setting as: DEFAULT_BACKUP_RETENTION_DAYS
# (packages/shared/src/erasure-timeline.ts) and DEFAULT_RUN_EVENT_RETENTION_DAYS
# (packages/ledger/src/retention.ts).
COPY_DAYS_WHEN_EMPTY=7
LOG_DAYS_WHEN_EMPTY=60

WRONG=0
ok() { echo "[settings-check] ok: $*"; }
wrong() {
  WRONG=$((WRONG + 1))
  echo "[settings-check] NOT AS PUBLISHED: $*" >&2
}
not_done() {
  WRONG=$((WRONG + 1))
  echo "[settings-check] NOT DONE: $*" >&2
}
refuse() {
  echo "[settings-check] REFUSED: $*" >&2
  exit 2
}

[ "$#" -eq 0 ] || refuse "this takes no arguments. Usage: ./deploy/compose/settings-check.sh"
[ -f "$ENV_FILE" ] || refuse "no .env beside this script (${ENV_FILE}). Run it from live's checkout."
stack_is_live "$ENV_FILE" ||
  refuse "${ENV_FILE} does not carry ${STACK_KIND_KEY} with live's value. The published texts are about live. Its value, if any, is not printed."
# Prints its own reason when it refuses (env-read.sh).
COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" ||
  refuse "the project this checkout drives could not be settled (the reason is above)"

# ---------------------------------------------------------- what is published --

# published_text <markdown file> — what a reader of the page sees of it: on one
# line, its HTML comments taken out, its white space squeezed (site-visits.sh
# reads the same texts the same way). Nothing for a file that is not there.
published_text() {
  [ -f "$1" ] || return 0
  awk '
    { s = s " " $0 }
    END {
      while ((i = index(s, "<!--")) > 0) {
        out = out substr(s, 1, i - 1)
        s = substr(s, i + 4)
        j = index(s, "-->")
        if (j == 0) { s = ""; break }
        s = substr(s, j + 3)
      }
      out = out s
      gsub(/[ \t\r]+/, " ", out)
      print out
    }' "$1"
}
EN="$(published_text "${LEGAL_DIR}/privacy.md")"
NL="$(published_text "${LEGAL_DIR}/privacy.nl.md")"

# says <text> <words> — true when the page shows them.
says() { grep -qF -- "$2" <<<"$1"; }
# number_in <text> <sentence> — the number the text has where the sentence has
# %N, or nothing. Awk, since bash takes seconds over a text this long.
number_in() {
  awk -v s="$2" '
    BEGIN { i = index(s, "%N"); before = substr(s, 1, i - 1); after = substr(s, i + 2) }
    {
      while ((i = index($0, before)) > 0) {
        $0 = substr($0, i + length(before))
        if (match($0, /^[1-9][0-9]*/) && index(substr($0, RLENGTH + 1), after) == 1) { print substr($0, 1, RLENGTH); exit }
      }
    }' <<<"$1"
}
# published_days <English> <Dutch> — sets DAYS to the number both texts give in
# that sentence; empty when one does not say it, or the two differ.
DAYS=''
published_days() {
  DAYS="$(number_in "$EN" "$1")"
  [ "$DAYS" = "$(number_in "$NL" "$2")" ] || DAYS=''
}
TEXTS='site/legal/privacy.md and privacy.nl.md in this checkout'

# --------------------------------------------------------- what the containers run --

# setting <container id> <key> — sets VALUE, without the white space around it,
# as the code trims it, and RAW, as the container has it: a switch is on for
# one word exactly, and the code that reads it trims nothing. One line of the
# container's environment; the others go no further than this pipe. False when
# Docker could not say.
VALUE=''
RAW=''
setting() {
  VALUE="$(docker container inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$1" | sed -n "s/^$2=//p")" || return 1
  RAW="$VALUE"
  VALUE="${VALUE#"${VALUE%%[![:space:]]*}"}"
  VALUE="${VALUE%"${VALUE##*[![:space:]]}"}"
}

# check_days <key> <container> <when empty> <what> — VALUE against DAYS.
check_days() {
  local n="${VALUE:-$3}"
  if [ -z "$DAYS" ]; then
    wrong "$1 ($2): ${TEXTS} no longer say, in the same words and the same number, $4. Read the text, then this check."
  elif ! [[ "$n" =~ ^(0|[1-9][0-9]{0,8})$ ]]; then
    wrong "$1 ($2): not a whole number of days, and the privacy policy says ${DAYS} ($4)"
  elif [ "$n" != "$DAYS" ]; then
    wrong "$1 ($2): another number of days than the ${DAYS} the privacy policy says ($4)"
  else
    ok "$1 ($2): the ${DAYS} days the privacy policy says"
  fi
}

check_stage() {
  local alpha='' stage="${VALUE,,}"
  if says "$EN" 'During the Alpha we make no backups' && says "$NL" 'Tijdens de Alpha maken we geen back-ups'; then alpha=1; fi
  if [ -z "$EN" ] || [ -z "$NL" ]; then
    wrong "OWNPACE_STAGE ($1): ${TEXTS} could not be read"
  elif [ "$stage" != alpha ] && [ -n "$stage" ]; then
    wrong "OWNPACE_STAGE ($1): not a word the code knows, so it runs without the Alpha's rules. It is alpha, or empty once the Alpha has ended."
  elif [ -n "$alpha" ] && [ -z "$stage" ]; then
    wrong "OWNPACE_STAGE ($1): empty, so it runs without the Alpha's rules, and the privacy policy still says \"During the Alpha we make no backups\" (docs/ending-the-alpha.md)"
  elif [ -z "$alpha" ] && [ -n "$stage" ]; then
    wrong "OWNPACE_STAGE ($1): the Alpha's rules are on, and ${TEXTS} no longer both say \"During the Alpha we make no backups\" (docs/ending-the-alpha.md)"
  elif [ -n "$alpha" ]; then
    ok "OWNPACE_STAGE ($1): the Alpha's rules are on, as the privacy policy says"
  else
    ok "OWNPACE_STAGE ($1): the Alpha's rules are off, as the privacy policy says"
  fi
}

check_helpdesk() {
  local url="$1" token="$2"
  if ! says "$EN" 'sends your report as an email to' || ! says "$NL" 'uw melding als e-mail naar'; then
    wrong "ZAMMAD_URL (api): ${TEXTS} no longer say, in words this reads, that a problem report goes by email. Read the text, then this check."
  elif [ -n "$url" ] && [ -n "$token" ]; then
    wrong "ZAMMAD_URL (api): set, with ZAMMAD_TOKEN, so problem reports go to a helpdesk, and the privacy policy (§4.5) says they go by email"
  elif [ -n "$url" ]; then
    ok "ZAMMAD_URL (api): set without ZAMMAD_TOKEN, so no report goes there, as the privacy policy says"
  else
    ok "ZAMMAD_URL (api): empty, as the privacy policy says"
  fi
}

# check_who_writes <container> — RAW against §4.7. Only exactly `true` is on.
check_who_writes() {
  local section=''
  if says "$EN" '### 4.7 The list of who writes to a mailbox Only if you say yes, for each mailbox.' &&
    says "$NL" '### 4.7 De lijst van wie er naar een mailbox schrijft Alleen als u ja zegt, per mailbox.'; then
    section=1
  fi
  if [ -z "$RAW" ]; then
    ok "OWNPACE_WHO_WRITES ($1): empty, so no list of who writes is offered"
  elif [ "$RAW" != true ]; then
    wrong "OWNPACE_WHO_WRITES ($1): not a word the code knows, so the list of who writes is off. It is true, exactly, or empty."
  elif [ -z "$section" ]; then
    wrong "OWNPACE_WHO_WRITES ($1): on, and ${TEXTS} no longer both open §4.7 in the words this reads, the section that says what the list reads and keeps. Read the text, then this check."
  else
    ok "OWNPACE_WHO_WRITES ($1): on, and the privacy policy says what the list reads and keeps (§4.7)"
  fi
}

# check_who_writes_accounts <container> — RAW against a sentence the policy
# does not have yet: a list for a mailbox that is in no migration.
check_who_writes_accounts() {
  local said=''
  if says "$EN" 'a mailbox you added under Accounts' && says "$NL" 'een mailbox die u bij Accounts hebt toegevoegd'; then said=1; fi
  if [ -z "$RAW" ]; then
    ok "OWNPACE_WHO_WRITES_ACCOUNTS ($1): empty, so no list is offered for a mailbox that is in no migration"
  elif [ "$RAW" != true ]; then
    wrong "OWNPACE_WHO_WRITES_ACCOUNTS ($1): not a word the code knows, so it is off. It is true, exactly, or empty."
  elif [ -z "$said" ]; then
    wrong "OWNPACE_WHO_WRITES_ACCOUNTS ($1): on, and the privacy policy (§4.7) speaks of a mailbox you migrate: ${TEXTS} do not both say a list for a mailbox you added under Accounts. Empty it until they do (workplan 0188 §12)."
  else
    ok "OWNPACE_WHO_WRITES_ACCOUNTS ($1): on, and the privacy policy says a list for a mailbox added under Accounts too"
  fi
}

# container <service> — sets ID to its running container's id; says why not.
ID=''
container() {
  ID="$(docker ps -q --filter "label=com.docker.compose.project=${COMPOSE_PROJECT}" --filter "label=com.docker.compose.service=$1")" || {
    not_done "docker could not be asked for ${COMPOSE_PROJECT}'s $1 (above): its settings were not read"
    return 1
  }
  ID="${ID%%$'\n'*}"
  [ -n "$ID" ] || {
    not_done "no running $1 in ${COMPOSE_PROJECT}: its settings were not read"
    return 1
  }
}
unread() { not_done "$1 ($2): docker could not say what the container was started with (above)"; }

API=''
WORKER=''
if container api; then API="$ID"; fi
if container worker; then WORKER="$ID"; fi
if [ -n "$API" ]; then if setting "$API" OWNPACE_STAGE; then check_stage api; else unread OWNPACE_STAGE api; fi; fi
if [ -n "$WORKER" ]; then if setting "$WORKER" OWNPACE_STAGE; then check_stage worker; else unread OWNPACE_STAGE worker; fi; fi
if [ -n "$API" ]; then
  published_days 'can remain in it for at most %N days' 'kunnen nog hoogstens %N dagen in die kopie staan'
  if setting "$API" BACKUP_RETENTION_DAYS; then
    check_days BACKUP_RETENTION_DAYS api "$COPY_DAYS_WHEN_EMPTY" 'how long erased data can remain in a copy, §9'
  else
    unread BACKUP_RETENTION_DAYS api
  fi
fi
if [ -n "$WORKER" ]; then
  published_days "| A pass's log lines | %N days. |" '| De logregels van een ronde | %N dagen. |'
  if setting "$WORKER" LEDGER_RETENTION_DAYS; then
    check_days LEDGER_RETENTION_DAYS worker "$LOG_DAYS_WHEN_EMPTY" "how long a pass's log lines are kept, §9"
  else
    unread LEDGER_RETENTION_DAYS worker
  fi
fi
if [ -n "$API" ]; then
  if setting "$API" ZAMMAD_URL && url="$VALUE" && setting "$API" ZAMMAD_TOKEN; then check_helpdesk "$url" "$VALUE"; else unread ZAMMAD_URL api; fi
fi
# Both read both switches (managed.yml hands each to the api and the worker).
if [ -n "$API" ]; then if setting "$API" OWNPACE_WHO_WRITES; then check_who_writes api; else unread OWNPACE_WHO_WRITES api; fi; fi
if [ -n "$WORKER" ]; then if setting "$WORKER" OWNPACE_WHO_WRITES; then check_who_writes worker; else unread OWNPACE_WHO_WRITES worker; fi; fi
if [ -n "$API" ]; then
  if setting "$API" OWNPACE_WHO_WRITES_ACCOUNTS; then check_who_writes_accounts api; else unread OWNPACE_WHO_WRITES_ACCOUNTS api; fi
fi
if [ -n "$WORKER" ]; then
  if setting "$WORKER" OWNPACE_WHO_WRITES_ACCOUNTS; then check_who_writes_accounts worker; else unread OWNPACE_WHO_WRITES_ACCOUNTS worker; fi
fi

if [ "$WRONG" -gt 0 ]; then
  echo "[settings-check] ${WRONG} of the settings behind the privacy policy need a look (above). Correct live's .env, then bring the stack up, which recreates the container: ./deploy/compose/bootstrap-managed.sh --only app" >&2
  exit 1
fi
