#!/usr/bin/env bash
# setup-zitadel.sh — bring up the identity provider and provision what the app
# needs, without anybody opening its console (ADR-0042).
#
# WHAT IT DOES, and why each step is here rather than in a runbook:
#
#   1. Generates the secrets the provider needs, via ensure-env-secrets.sh.
#   2. Works out the issuer URL from the addresses already in .env, and writes
#      it back — because the issuer is baked into every token's `iss` claim and
#      the API verifies against it, so the two must be derived from one place
#      or they drift and every token fails with a message about signatures.
#   3. Starts the provider and WAITS FOR ITS OWN readiness signal, not a port.
#   4. Reads the machine token the provider wrote on first init.
#   5. Creates the project and the OIDC application over its API, and captures
#      the client id.
#   6. Writes JWT_ISSUER, JWT_AUDIENCE and the web app's client id into .env.
#
# It is IDEMPOTENT. Run it again and it finds the project and application it
# already made rather than making a second one, so it is safe to re-run after
# changing a redirect URI or losing track of what is configured.
#
# THE PROVISIONING TOKEN IS DELIBERATELY SHORT-LIVED. The provider writes it to
# a named volume on first init only, and the bring-up sets its expiry to 7 days
# out by default. It exists to do the six steps above and then to become
# useless — a long-lived machine credential with organisation-owner rights,
# sitting in a volume, is the kind of thing that is fine until the day it is
# not. Re-provisioning after it expires means re-initialising, which the
# REPROVISIONING section at the bottom of this file explains.
#
# WHAT IT DOES NOT DO. It does not create your customers. Accounts arrive
# through the invite path (workplan 0093): a request, an owner's decision, an
# invitation. This script sets up the place those accounts will live.
#
# Usage:
#   ./deploy/compose/setup-zitadel.sh              # provision, idempotently
#   ./deploy/compose/setup-zitadel.sh --print      # show what is configured
#   ./deploy/compose/setup-zitadel.sh --offer-one Google   # one Google button on the sign-in screen: the extras'
#                                                         # login-policy links go, every provider stays
#   ./deploy/compose/setup-zitadel.sh --token-only         # the provisioning token's clock, and nothing else
#   ./deploy/compose/setup-zitadel.sh --count-organisations # 0135 T3's count, read-only; non-zero unless one
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# One reader for this file, shared with every other script here: what
# check-env-agreement.sh accepts, env_value reads — quoted or bare, the same
# way Compose and `source` would. See deploy/compose/env-read.sh.
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# shellcheck source=deploy/compose/own-addresses.sh
. "${SCRIPT_DIR}/own-addresses.sh"
# Live's marker and live's organisation name, each spelled once (stack_is_live,
# LIVE_ORG_NAME): the organisation's name below is Ownpace on live.
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"

ENV_FILE="${SCRIPT_DIR}/.env"
COMPOSE=(docker compose -f "${SCRIPT_DIR}/managed.yml")
# The compose project this checkout drives. A volume name this script prints is
# built from it, so on a box with two stacks it names this stack's volume and
# not the other's (workplan 0132 T1). See compose_project in env-read.sh.
COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")"
UPSERT="${SCRIPT_DIR}/env-upsert.sh"

PROJECT_NAME="Ownpace"
APP_NAME="Ownpace Web"

say() { echo "[setup-zitadel] $*"; }
die() { echo "[setup-zitadel] FATAL: $*" >&2; exit 1; }

# The provider's last 40 lines, through the address filter, as the bring-up's
# explain_failure prints them: the gate's log is public. Captured, not piped,
# so a failed `logs` cannot abort under pipefail before the FATAL line after it.
zitadel_log_tail() {
  local tail
  tail="$("${COMPOSE[@]}" logs --tail 40 zitadel 2>&1 || true)"
  if [ -n "$tail" ]; then own_address_redact "$ENV_FILE" <<<"$tail" >&2; fi
  return 0
}

# ------------------------------------------------------------------ arguments --
#
# ONE FLAG, ONE DECISION. `--offer-one <name>` takes every provider of that
# name but the oldest one on the screen OFF the sign-in screen, by removing
# their login-policy links: the providers stay, and so does every person's
# link to them; a POST to the same path puts a button back. It is the console's
# "available" toggle and the pasted loop, done by this script with its own
# token and error handling, on the person's explicit word — which is what
# keeps hard rule 2 intact: run without it, this script only reports.
#
# On 2026-09-02 the owner's first two routes did not reach the instance: the
# organisation page's toggles were undone by the next bring-up (it resets an
# organisation's own login policy on purpose), and a pasted loop was never
# proved to have run. A flag the script owns can be proved, and re-run.
#
# TWO MODES FOR A TIMER, which do a part of the run and stop (workplan 0132
# T7). Live has no nightly gate to run this script, so `box-duties.sh` runs
# these daily from live's checkout:
#
#   --token-only           the provisioning token's clock and nothing else. It
#                          does not generate secrets, decide the network alias
#                          or start the provider, and it stops before the
#                          project: everything after the clock reconciles the
#                          provider's configuration, which 0135 hardens, and a
#                          timer must not do that behind the owner's back. It
#                          writes ZITADEL_PAT_EXPIRY, as the clock always does.
#   --count-organisations  0135 T3's count, read-only: it asks who the token
#                          belongs to and how many organisations there are, and
#                          writes nothing, not even the token's note. Non-zero
#                          unless the answer is one.
#
# Both need the provider running and ready, and wait for it as a full run does.
OFFER_ONE=""
ONLY=""
case "${1:-}" in
  ''|--print) ;;
  --offer-one)
    OFFER_ONE="${2:-}"
    [ -n "$OFFER_ONE" ] || die "--offer-one needs a provider name, e.g. --offer-one Google" ;;
  --token-only) ONLY=token ;;
  --count-organisations) ONLY=organisations ;;
  *) die "unknown argument '${1}' — this script takes --print, --offer-one <name>, --token-only, --count-organisations, or nothing" ;;
esac

# --------------------------------------------------------------- environment --

[ -f "$ENV_FILE" ] || die ".env not found — run ./deploy/compose/bootstrap-managed.sh --only env first"

# EMAIL AND PASSWORD ONLY ON LIVE (privacy §4.4, §7 and §8; the owner's
# ops-social-signin (a), workplan 0139 T0 fact 4, 0140 T10). The providers'
# section below adds Google, Microsoft, GitHub or Apple to the sign-in page
# whenever that provider's keys hold a value, and deletes none, since a person
# may be linked to one: a button it adds on live stays there for every tester
# until every key is empty and this has run again. stand-up-live.sh and
# deploy-live.sh refuse live's .env while any of those keys holds a value. This
# script run by hand, or by bootstrap-managed.sh run by hand, was not checked
# (0140, Status 2026-10-21, *Still open*). So it refuses the same keys itself,
# with the reader the other two use (live_sign_in_keys_set, stack-kind.sh),
# before it generates a secret or starts anything.
#
# A REFUSAL, NOT A SKIP. A run that left the providers out and carried on would
# exit 0 on a .env whose keys ask for a button, and the next deploy refuses that
# .env anyway. This stops where the other two stop, names each key and never
# its value, and gives the line that empties them.
#
# On a .env that may be live's (stack_may_be_live: a refusal errs towards live),
# and only in the runs that reach the providers: the default run and
# --offer-one. --print shows what is configured, and the two timer modes stop
# before the providers. --token-only is the provisioning token's clock, which
# box-duties.sh runs on live daily and which must keep running whatever else is
# wrong: past the token's deadline no successor can be minted (0132 T7). None of
# the three is refused.
case "${1:-}" in
  ''|--offer-one)
    if stack_may_be_live "$ENV_FILE"; then
      sign_in_named='' sign_in_empty=''
      while IFS= read -r sign_in_key; do
        [ -n "$sign_in_key" ] || continue
        sign_in_named+="
  - ${sign_in_key}: set."
        sign_in_empty+=" ${sign_in_key}="
      done <<<"$(live_sign_in_keys_set "$ENV_FILE")"
      [ -z "$sign_in_empty" ] || die "refused: ${ENV_FILE} has a ${STACK_KIND_KEY} line, live's marker (${STACK_KIND_KEY}=${STACK_KIND_LIVE}) or something that could be a slip of it, and a sign-in provider's key that holds a value. No value is printed:
${sign_in_named}

Live's sign-in page offers email and password only (privacy §4.4, §7 and §8;
ops-social-signin (a)). With a provider's keys set, this run adds its button
there, for every tester. This script has changed nothing: it generated no
secret, started nothing and asked the identity provider nothing. Leave every
one of them empty, as stand-up-live.sh and deploy-live.sh refuse them too, then
run this again:

    ${UPSERT} ${ENV_FILE}${sign_in_empty}

A provider added before stays configured at the identity provider; with every
one of these keys empty, this script's next run turns 'External IDP allowed'
off, which takes every provider's button off the sign-in page
(docs/managed-bring-up.md, §8b, *Emptying a pair removes less than it looks
like*). --token-only and --count-organisations add no provider and are not
refused."
    fi ;;
esac

if [ -z "$ONLY" ]; then
  say "generating any missing secrets"
  "${SCRIPT_DIR}/ensure-env-secrets.sh" >/dev/null
fi

read_env() { # read_env <key> [default]
  local v
  v="$(env_value "$ENV_FILE" "${1}")"
  [ -n "$v" ] && printf '%s' "$v" || printf '%s' "${2:-}"
}

# THE ISSUER IS DERIVED, NEVER TYPED TWICE.
#
# It is what the provider stamps into every token's `iss`, and what the API
# checks it against. Two hand-written copies of a URL is how a stack ends up
# rejecting every token with a message about signatures, when the real cause is
# a trailing slash or a port.
# The fallback is managed.yml's, not a second opinion — `ownpace-idp`, the
# provider's network alias. This said `localhost` while
# compose said the same thing, and that agreement was the bug: see the refusal
# below for why no containerised API can ever reach an issuer on loopback.
IDP_DOMAIN="$(read_env ZITADEL_EXTERNALDOMAIN ownpace-idp)"
# Falls back to the PUBLISHED port, matching managed.yml's own fallback, so the
# issuer this script writes and the port the stack serves cannot disagree. On a
# plain bring-up they are one address seen from two sides; they separate only
# when something fronts the provider, and then ZITADEL_EXTERNALPORT is set.
IDP_PORT="$(read_env ZITADEL_EXTERNALPORT "$(read_env ZITADEL_PORT 3126)")"
IDP_SECURE="$(read_env ZITADEL_EXTERNALSECURE false)"
if [ "$IDP_SECURE" = "true" ]; then SCHEME=https; else SCHEME=http; fi
# The port is omitted when it is the scheme's default, because the provider
# omits it too — and `iss` has to match BYTE FOR BYTE.
if { [ "$SCHEME" = "https" ] && [ "$IDP_PORT" = "443" ]; } ||
   { [ "$SCHEME" = "http" ] && [ "$IDP_PORT" = "80" ]; }; then
  ISSUER="${SCHEME}://${IDP_DOMAIN}"
else
  ISSUER="${SCHEME}://${IDP_DOMAIN}:${IDP_PORT}"
fi

WEB_URL="$(read_env WEB_URL http://localhost:3123)"


if [ "${1:-}" = "--print" ]; then
  echo "issuer:      $ISSUER"
  echo "web:         $WEB_URL"
  echo "JWT_ISSUER:  $(read_env JWT_ISSUER '(unset)')"
  echo "client id:   $(read_env VITE_OIDC_CLIENT_ID '(unset)')"
  exit 0
fi

# AN ISSUER ON LOOPBACK CANNOT WORK HERE, AND SAYING SO NOW SAVES A NIGHT.
#
# `localhost` names the API to the API. Every service in managed.yml runs in a
# container, so an issuer on loopback is one the thing that verifies tokens can
# never reach — and the failure is silent and four steps away. E2E (managed) #52
# and #59 are both exactly that: bring-up green in under four minutes, every
# service healthy, and then every authenticated request answering
#
#   HTTP 500 {"error":"auth_failed","reason":"... Reference a101bd7c ..."}
#
# because discovery threw ECONNREFUSED before a token was ever looked at. Not one
# of those refusals mentions an issuer, a token or a URL.
#
# Refused HERE, where the remedy is two lines, rather than found in a server log.
case "$IDP_DOMAIN" in
  localhost|localhost.localdomain|127.*|::1|'[::1]')
    die "ZITADEL_EXTERNALDOMAIN is '${IDP_DOMAIN}', and this stack cannot work with it.

Everything in managed.yml runs in a container, and inside the API's container
'localhost' is the API. So JWT_ISSUER would be ${ISSUER} — an address the host
can reach through the published port and the API can never reach at all. The
stack comes up healthy and every authenticated request answers HTTP 500.

It has to be a name that resolves to the provider from INSIDE the compose
network as well as from a browser. The default is 'ownpace-idp', which is this
provider's network alias:

    ${UPSERT} ${ENV_FILE} ZITADEL_EXTERNALDOMAIN=ownpace-idp
    echo '127.0.0.1  ownpace-idp' | sudo tee -a /etc/hosts   # only for a browser

On a self-hosted runner, edit the PERSISTED .env as well or instead — the
checkout's copy is restored from it at the top of every run and anything written
here is destroyed by the next \`actions/checkout\` clean:

    \${MANAGED_ENV_PERSIST_DIR:-~/.persistent/${COMPOSE_PROJECT}}/.env

A deployment with real DNS sets its real hostname instead and needs no hosts
entry, because DNS answers for both sides.

AND IF THIS PROVIDER WAS ALREADY INITIALISED under the old name, changing the
variable IS still enough — this script registers the new origin as a TRUSTED
domain on the way past, and the instance then answers for it. Measured: E2E
(managed) #61 reached \`issuer: http://ownpace-idp:3126 (declares its own name)\`
from inside the API container, on an instance initialised as \`localhost\` and
never re-initialised.

Only if this script cannot reach the instance AT ALL — no origin it knows still
resolves, so it cannot even ask — is there nothing left but to initialise it
again. That destroys the provider's accounts and NOTHING else, and this script
rebuilds the project, the application and the client id on the next run:

    docker compose -f ${SCRIPT_DIR}/managed.yml rm -sf zitadel
    docker compose -f ${SCRIPT_DIR}/managed.yml exec -T postgres sh -c 'psql -U \"\$POSTGRES_USER\" -d postgres -c \"DROP DATABASE IF EXISTS zitadel WITH (FORCE)\"'
    docker volume rm -f ${COMPOSE_PROJECT}_zitadel_machinekey
    ${SCRIPT_DIR}/bootstrap-managed.sh --only app" ;;
esac

# THIS SCRIPT RUNS ON THE HOST, AND THE ORIGIN IS NOT THE HOST'S TO RESOLVE.
#
# The provider answers only for the origin it was initialised with, and refuses
# every other one with 404 "Instance not found" — so every call below has to
# present ${IDP_DOMAIN}:${IDP_PORT}. But that name is a COMPOSE NETWORK ALIAS:
# it resolves inside the stack's network and, on a plain bring-up, nowhere else.
# The host has the published port and not the name; the API container has the
# name and not the port.
#
# `curl --resolve` is exactly this: connect to an address of our choosing while
# presenting the Host we were asked to. Only used when this machine genuinely
# cannot reach the origin on its own, so a deployment with real DNS — where the
# provider may not even be on this machine — is left alone.
CURL_ORIGIN=()
if ! curl -sS --max-time 3 -o /dev/null "${ISSUER}/debug/healthz" 2>/dev/null; then
  CURL_ORIGIN=(--resolve "${IDP_DOMAIN}:${IDP_PORT}:127.0.0.1")
fi

# HOW MANY TIMES A READ THAT NEVER GOT AN ANSWER IS RE-ASKED.
#
# E2E (managed) #174 died here twice in a row — both attempts — with
# `curl: (35) OpenSSL … tlsv1 alert internal error` against the fronted issuer.
# Run #175, same runner and same box half an hour later, brought the same stack
# up cleanly. Nothing in either diff touched TLS, the provider or the ingress:
# the front was briefly unable to complete a handshake, and a script that asks
# once turned that into a failed gate and an afternoon of diagnosis.
#
# Six attempts, 2s + 4s + 8s + 16s + 32s = 62 seconds of patience, about a
# minute. Long enough to ride out a front reloading a certificate or a
# container finishing its start; short enough that a provider which is really
# gone still fails well inside the gate's own timeout (the job's 60 minutes),
# with exactly the diagnosis it has always printed. A 502, 503 or 504 from the
# front spends the same budget (#263; rule 1 on `curl_read_retrying`).
#
# WHY SIX, NOT FOUR (2026-11-22). Four attempts were 14 seconds, and the front
# has outlasted them three times since, with the same `tlsv1 alert internal
# error`: #1725's E2E (managed) on 2026-10-28, #1907's on 2026-11-15, and E2E
# (managed) run 497 on 2026-11-22. Each time every container was up and none
# unhealthy, and the next attempt passed. The doubling is kept: the fifth and
# sixth asks wait 16 s and 32 s, and only a read that is already failing
# waits for them.
#
# The 62 seconds are the WAITS between asks, not the whole bound: each
# ask also takes as long as its answer does, and `api` sets no `--max-time`. A
# front answers 504 only once ITS OWN upstream timeout has run out, so six
# 504s take six of those plus the waits. The transport retry had the same open
# end before (curl's own connect timeout, on every ask). No cap is added here:
# one would be a new way to fail a read that is slow and right, and nothing
# measured says where it should sit.
#
# NOT applied to the CURL_ORIGIN probe further up, and that is deliberate: that
# one asks "can this machine reach the issuer directly?", where a fast NO is the
# right answer and the fallback is safe. Retrying it would add a minute to
# every run that needs `--resolve`, which is every managed gate run.
IDP_READ_ATTEMPTS="${IDP_READ_ATTEMPTS:-6}"

# THE CREDENTIAL'S LIFETIME, in one place. The seed below is read by the
# provider exactly once — at FIRST INIT — and the rotation section further down
# ("the credential's clock") owns the token from then on, minting a successor
# whenever fewer than ZITADEL_PAT_ROTATE_BELOW_DAYS days remain. Seed and
# successor use the same lifetime, so the first credential and every later one
# live by the same rule.
PAT_LIFETIME_DAYS="$(read_env ZITADEL_PAT_LIFETIME_DAYS 7)"
PAT_ROTATE_BELOW_DAYS="$(read_env ZITADEL_PAT_ROTATE_BELOW_DAYS 3)"
[[ "$PAT_LIFETIME_DAYS" =~ ^[1-9][0-9]*$ ]] ||
  die "ZITADEL_PAT_LIFETIME_DAYS must be a whole number of days, not '${PAT_LIFETIME_DAYS}'"
[[ "$PAT_ROTATE_BELOW_DAYS" =~ ^[1-9][0-9]*$ ]] ||
  die "ZITADEL_PAT_ROTATE_BELOW_DAYS must be a whole number of days, not '${PAT_ROTATE_BELOW_DAYS}'"
[ "$PAT_ROTATE_BELOW_DAYS" -lt "$PAT_LIFETIME_DAYS" ] ||
  die "ZITADEL_PAT_ROTATE_BELOW_DAYS (${PAT_ROTATE_BELOW_DAYS}) must be smaller than
ZITADEL_PAT_LIFETIME_DAYS (${PAT_LIFETIME_DAYS}), or every single run would rotate the token"

# future_iso and iso_to_epoch, the two date functions the clock below uses,
# are env-read.sh's (sourced above): the seed there reads and writes the same
# date the same way.

# The seed. A date still ahead is kept, because on an already-provisioned stack
# this value is maintained by the rotation section against the LIVE token, and
# overwriting it here would put a date in the file that no credential actually
# carries. An empty, past or unreadable one gets now + the lifetime above:
# seed_pat_expiry in env-read.sh, the one rule ensure-env-secrets.sh (run just
# above) and the bring-up apply too. It is written before the container starts
# because first init is the one moment the provider reads it, and a past date
# is a first start the provider refuses. The two timer modes skip it: they
# never start the provider.
if [ -z "$ONLY" ]; then
  seed_pat_expiry "$ENV_FILE" ||
    die "the provisioning token's first date could not be written into ${ENV_FILE} (above)"
fi

# ------------------------------------------------------------------- bring up --

# The alias this container answers to on the network is decided from the same
# three values the issuer above is built from, and it has to be written before
# the container joins the network. Called here as well as from
# bootstrap-managed.sh because this script is also run on its own.
#
# The timer modes leave the provider as they find it: `up -d` recreates a
# container whose settings in .env have changed, and on live that is the
# owner's deploy (0132 T6), not a timer's. They only wait for it below.
if [ -z "$ONLY" ]; then
  "${SCRIPT_DIR}/zitadel-network-alias.sh"

  say "starting the identity provider (issuer will be ${ISSUER})"
  "${COMPOSE[@]}" up -d zitadel
fi

# ASKED FROM THE HOST, because the provider has no healthcheck to wait on.
#
# This waited for `"Health":"healthy"` until E2E (managed) #48, and that stopped
# being reachable the moment the healthcheck was removed — `zitadel ready` asks
# ExternalPort, which is by definition the address the OUTSIDE reaches Zitadel
# on, and nothing is bound to it inside the container. So this waited the full
# five minutes for a field that would never be set and died saying so.
#
# THE PUBLISHED PORT, not ${IDP_PORT}. That one carries ExternalPort for the
# ISSUER, and behind a front it is 443 — the address of the front, which may not
# be up, may not route here, and is not what `compose up` just published. The
# host can only reliably reach what compose published.
PUBLISHED_PORT="$(read_env ZITADEL_PORT 3126)"
READY_URL="http://localhost:${PUBLISHED_PORT}/debug/ready"
say "waiting for it to report ready at ${READY_URL} — its own readiness signal, not a port check"
ready=0
for _ in $(seq 1 60); do
  # The exited branch stays: a provider that died has its reason in its log, and
  # that is worth saying immediately rather than after five minutes of polling.
  state="$("${COMPOSE[@]}" ps --format json zitadel 2>/dev/null | tr -d '\n' || true)"
  case "$state" in
    *'"State":"exited"'*)
      zitadel_log_tail
      die "the identity provider exited during start-up — its last 40 log lines are above"
      ;;
  esac
  if [ "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "$READY_URL" 2>/dev/null || echo 000)" = "200" ]; then
    ready=1
    break
  fi
  sleep 5
done
[ "$ready" -eq 1 ] || {
  zitadel_log_tail
  die "it never answered 200 at ${READY_URL} within five minutes — last 40 log lines above.
    000 would mean nothing answered at all; anything else means it answered and said no."
}
say "ready"

# ---------------------------------------------------------------- credentials --

# READ THE VOLUME, NOT THE PROVIDER — AND THEN CHECK WHAT CAME BACK.
#
# `exec -T zitadel cat /machinekey/pat.txt` is what stood here. The Zitadel
# image has no `cat`: no shell, no coreutils, nothing. Docker reports that on
# STDOUT, not stderr, and exits 127:
#
#   OCI runtime exec failed: exec failed: unable to start container process:
#   exec: "cat": executable file not found in $PATH
#
# So `2>/dev/null` silenced the wrong stream, `|| true` swallowed the 127, and
# `[ -n "$PAT" ]` — "is it non-empty" — was satisfied by the error message.
# Zitadel was then handed that sentence as a Bearer token, and said so exactly:
#
#   illegal base64 data at input byte 3
#
# Byte 3 is the space after `OCI`. E2E (managed) #49, #50 and #51 all died of
# it, and two full clear-downs of a database and volume that were never at
# fault were spent chasing it.
#
# THIS WAS ALREADY KNOWN IN THIS REPOSITORY. `prepare_machinekey_volume` reads
# `/etc/passwd` out of this same image with `docker create` + `docker cp`
# precisely because nothing can be assumed to exist inside it, and says so in a
# comment. The lesson was written next to one caller and not applied to the
# other — the same shape as #519 and #521.
#
# busybox has `cat`, and the VOLUME is what actually holds the file. The
# `zitadel-machinekey` service already mounts it for exactly this reason, so
# its command is overridden rather than a second definition invented.
read_provisioning_token() {
  local out rc
  out="$("${COMPOSE[@]}" run --rm --quiet-pull -T zitadel-machinekey cat /machinekey/pat.txt)"
  rc=$?
  [ "$rc" -eq 0 ] || die "could not read /machinekey/pat.txt (exit ${rc}):
    ${out}

That is a failure to READ the file, not a missing token. The file lives on the
${COMPOSE_PROJECT}_zitadel_machinekey volume; this reads it
with busybox because the provider's own image has no shell."
  printf '%s' "$out"
}

PAT="$(read_provisioning_token | tr -d '\r\n')"

# A TOKEN IS NOT MERELY NON-EMPTY. Whatever produced these bytes, they are about
# to be sent to the provider as a credential, so they are checked for the shape
# of one first. An error message is non-empty; so is a progress line, a warning,
# and a YAML dump. Every one of those has a space in it, and no token does.
case "$PAT" in
  '')            die "no provisioning token at /machinekey/pat.txt.

This file is written on FIRST INIT only. If this instance was initialised
before, see REPROVISIONING at the bottom of this script." ;;
  *[[:space:]]*) die "what came back from /machinekey/pat.txt is not a token —
it contains whitespace, and a provisioning token does not:

    ${PAT}

Read that line: it is far more likely to be something's error message than a
credential. Nothing was sent to the provider." ;;
esac
[ "${#PAT}" -ge 20 ] || die "the provisioning token at /machinekey/pat.txt is
${#PAT} characters long, which is too short to be one:

    ${PAT}"

# THE ANSWER IS READ, NOT THROWN AWAY.
#
# This ran `curl -sS` with no `-f` and returned the body alone, so every caller
# was handed an error page and no way to know it was one. E2E (managed) #49 is
# what that costs:
#
#   [setup-zitadel] looking for an existing 'Ownpace' project
#   [setup-zitadel] creating it
#   [setup-zitadel] FATAL: could not create the project
#
# Three different failures reach that line — a token this instance will not
# accept, a machine user without the grant, a provider that answered something
# other than JSON — and it prints the same seven words for all of them. Worse,
# the SEARCH above it cannot fail at all: `.result[]?` turns an error body into
# no output, which is byte-identical to "no such project", so a refused search
# reports "there is no project" and the script confidently goes on to create
# one. An error swallowed into an empty result, which is the thing hard rule 9
# is about.
#
# The workaround for this already existed in ONE place — `read_allow_register`
# reads its setting back precisely because the call could not be trusted — and
# the note above it says why. Fixing the caller and not the callee is how the
# other nineteen instances of #519 survived. So it is fixed here, once.
# A READ THAT NEVER GOT AN ANSWER IS RE-ASKED. Sets CURL_OUT, CURL_RC and
# CURL_ATTEMPTS; the caller decides what a failure means.
#
# Every caller ends curl's output with the status (`-w '…%{http_code}'`), so the
# last line of CURL_OUT is it: `api` writes the body and then the status on a
# line of its own, and the successor-token probe writes the status alone.
#
# Three rules, and each is why this is not simply `curl --retry`:
#
#   1. ONLY NO ANSWER FROM THE PROVIDER — a curl EXIT CODE, or a 502, 503 or 504.
#      A 401, 403 or 404 is the provider ANSWERING, and every one of those has a
#      diagnosis written out in `api` below. Retrying them would delay a correct
#      message by a minute and change nothing about it.
#
#      A 502, 503 or 504 is NOT the provider answering. It is whatever stands in
#      front of it saying it could not get an answer — a gateway error, the same
#      thing a dropped handshake is one layer further in. E2E (managed) #263
#      died of it on both attempts, 2026-10-21: the NetBird front answered 502
#      with its own "Connection Error" page, once on `GET /auth/v1/users/me`
#      right after the provider started and once on
#      `GET /management/v1/projects/{id}/apps/{id}` after several reads had gone
#      through the same front. `api` took it for the
#      provider's answer and died. Runs through the same front that morning
#      were green. A 503 or 504 can also come from the provider itself, when ITS
#      upstream — the database — is not answering; that is still no answer to
#      the question asked, and re-asking a read is just as safe.
#
#      The retry line names the status and NEVER the body: the front's page is
#      a screen of HTML, and the last failure prints it anyway (rule 3).
#
#      TO STDERR. `api` runs inside `$( )` at every call site, so a line this
#      writes on stdout becomes part of the answer the caller hands to jq — a
#      read re-asked and then answered handed jq `[setup-zitadel] …` in front of
#      the JSON. That was true of the transport retry from the day #174 added
#      it: a blip it rode out would have killed the run one line later, on jq's
#      parse error, with no FATAL line to say why. Stderr keeps the answer
#      clean only where the caller leaves stderr alone, so a caller that also
#      wants die's words keeps them APART from the answer, never `2>&1`:
#      `sign_in_mail_read` is the one read that does, and says how.
#
#   2. ONLY READS. A `recv failure` can land after the server has already acted,
#      so a re-sent WRITE can apply twice. This script MINTS PERSONAL ACCESS
#      TOKENS: a duplicated mint leaves a second live credential that nothing
#      tracks and nothing revokes. A read cannot do that — and the call that
#      actually failed in #174 was a read.
#
#      WHICH IS A READ IS A QUESTION ABOUT MEANING, NOT ABOUT THE VERB. See
#      `is_read`: this rule was first written as `method = GET`, and Zitadel
#      spells its list endpoints `POST …/_search`, so two thirds of this
#      script's reads were left outside the retry that was written for them.
#
#   3. THE LAST FAILURE IS STILL FATAL, in the caller, with the message it
#      always had. This makes the script survive a blip; it must not make it
#      quieter about a provider that is really gone.
curl_read_retrying() { # curl_read_retrying <label> <curl args…>
  local label="$1"; shift
  local why code
  CURL_ATTEMPTS=1
  while : ; do
    # `A && B || C`, NOT `A; rc=$?`. `set -euo pipefail` is on (line 39), and a
    # bare assignment whose command substitution fails takes the whole shell
    # with it — the next line never runs. That is not a detail: it is why E2E
    # (managed) #174 ended with curl's own stderr and NO `[setup-zitadel]
    # FATAL:` line at all. The careful diagnosis below has been unreachable
    # since it was written, and a retry written the same way would never loop.
    CURL_OUT="$(curl "$@")" && CURL_RC=0 || CURL_RC=$?
    if [ "$CURL_RC" -ne 0 ]; then
      why="no answer at all (curl exited ${CURL_RC})"
    else
      code="${CURL_OUT##*$'\n'}"
      case "$code" in
        502|503|504) why="the front answered HTTP ${code} without reaching the provider" ;;
        *) return 0 ;;
      esac
    fi
    [ "$CURL_ATTEMPTS" -lt "$IDP_READ_ATTEMPTS" ] || return 0
    say "${label}: ${why} — attempt ${CURL_ATTEMPTS} of ${IDP_READ_ATTEMPTS}, retrying in $(( 2 ** CURL_ATTEMPTS ))s" >&2
    sleep "$(( 2 ** CURL_ATTEMPTS ))"
    CURL_ATTEMPTS=$(( CURL_ATTEMPTS + 1 ))
  done
}

# IS THIS CALL A READ — whatever verb it travels under?
#
# Zitadel's list endpoints are `POST …/_search`: the query goes in the body
# because the filters do not fit in a URL. They return a list and change
# nothing, so rule 2's reason to ask exactly once — a re-sent write can apply
# twice — does not reach them.
#
# Rule 2 was nevertheless implemented as `method = GET`, which is the verb and
# not the meaning, and this script makes SEVEN `_search` calls and barely any
# GETs. The cost, on 2026-09-15: a bring-up of the live managed stack died on
# `projects/{id}/apps/_search` with the same `curl: (35) … tlsv1 alert internal
# error` E2E #174 produced — asked once, no retry — seconds after the identical
# `projects/_search` had succeeded through the same front. The retry existed and
# did not cover the call that needed it.
#
# NARROW ON PURPOSE, and the narrowness is the point. Only a path ENDING in
# `_search`. Zitadel spells real WRITES with the same leading underscore and
# they must keep asking exactly once:
#
#   POST /admin/v1/email/{id}/_activate   turns an SMTP provider on
#   POST /admin/v1/smtp/{id}/_test        SENDS MAIL
#
# and the mint rule 2 names by name — `POST /management/v1/users/{id}/pats` —
# carries no underscore at all.
is_read() { # is_read <method> <path> — true when re-asking is safe
  [ "$1" = GET ] && return 0
  case "$1:$2" in
    POST:*/_search) return 0 ;;
  esac
  return 1
}

api() { # api <method> <path> [json-body] — dies on any non-2xx, prints the body
  local method="$1" path="$2" body="${3:-}"
  # DECLARED, THEN ASSIGNED. `local out="$(curl …)"` makes the exit status
  # `local`'s, which is always 0, and the failure disappears.
  local out status rc
  local args=(-sS "${CURL_ORIGIN[@]}" -X "$method" "${ISSUER}${path}"
    -H "Authorization: Bearer ${PAT}"
    -H "Content-Type: application/json"
    -w '\n%{http_code}')
  [ -n "$body" ] && args+=(-d "$body")

  # Reads are re-asked, writes are asked once — rule 2 on `curl_read_retrying`,
  # with `is_read` above deciding which this is by MEANING rather than by verb.
  local tries=1
  if is_read "$method" "$path"; then
    curl_read_retrying "${method} ${path}" "${args[@]}"
    out="$CURL_OUT"; rc="$CURL_RC"; tries="$CURL_ATTEMPTS"
  else
    # Same `&& ||` shape and for the same reason as the helper above: under
    # `set -e` a plain `out="$(curl …)"; rc=$?` exits before anything can
    # read `rc`.
    out="$(curl "${args[@]}")" && rc=0 || rc=$?
  fi
  [ "$rc" -eq 0 ] || die "could not reach ${ISSUER}${path} at all (curl exited ${rc}), asked ${tries} time(s).
Is the identity provider still up?  docker compose -f ${SCRIPT_DIR}/managed.yml ps zitadel"

  status="${out##*$'\n'}"
  out="${out%$'\n'*}"

  case "$status" in
    401)
      die "${method} ${path} answered HTTP 401 — the provisioning token was NOT accepted.
    ${out}

The token was READ successfully and has the shape of one, so this is the
provider DECLINING it rather than something malformed reaching it. Two causes
cover nearly every case:

  IT EXPIRED. The token carries its own deadline. This script's note of it —
  ZITADEL_PAT_EXPIRY in ${ENV_FILE}, last written when a run last synced it —
  says: $(read_env ZITADEL_PAT_EXPIRY unknown). A note that had passed is
  replaced with a fresh date by every bring-up and every full run of this
  script, whether or not a first start follows (a seed_pat_expiry line above
  names the date it replaced); a provider that was already running keeps the
  token's old date, so the note can look fresh while the token has expired.
  Every run of this script rotates the token when fewer than
  ${PAT_ROTATE_BELOW_DAYS} days remain, so an expired one means the gate has
  not run since before that window closed. The way back in without destroying
  anything: sign in at ${ISSUER}/ui/console as the first user, mint a new
  personal access token on the 'ownpace-setup' service user, and write it over
  /machinekey/pat.txt on the ${COMPOSE_PROJECT}_zitadel_machinekey volume.

  IT BELONGS TO AN INSTANCE THAT NO LONGER EXISTS. /machinekey/pat.txt is
  written on FIRST INIT only, so clearing the zitadel DATABASE while keeping
  the machinekey VOLUME leaves exactly this.

The provider's own log says which:

    docker compose -f ${SCRIPT_DIR}/managed.yml logs zitadel --no-color | tail -40

Read that before clearing anything. E2E (managed) #49-#51 were spent on an
earlier version of this message naming one cause for a code that has several,
and on two clear-downs of a database and a volume that were never at fault.
See REPROVISIONING at the bottom of this script." ;;
    403)
      die "${method} ${path} answered HTTP 403 — the token is valid, and the machine
user behind it is not allowed to do this.
    ${out}

That is a GRANT, not a credential: 'ownpace-setup' exists but lacks the
permission this call needs. Sign in at ${ISSUER}/ui/console as the first user
and give it the org role it is missing, or see REPROVISIONING at the bottom of
this script." ;;
    2*) : ;;
    404)
      case "$out" in
        *"Instance not found"*|*"unable to set instance using origin"*)
          die "${method} ${path} answered HTTP 404 — the provider does not recognise
the origin this script is presenting.
    ${out}

    presenting:  ${IDP_DOMAIN}:${IDP_PORT}

Zitadel resolves the instance by the ORIGIN of a request — host AND PORT — and
refuses any other. This script adds \${IDP_DOMAIN} as a TRUSTED domain, which is
enough to make an instance answer for an origin it was not initialised with; but
it can only do that once it can reach the instance, and reaching it is what has
just failed. Something the instance already knows has to answer first.

CHECK THE PORT BEFORE ASSUMING THE HOST IS WRONG. \${IDP_DOMAIN}:8080 and
\${IDP_DOMAIN}:3126 are different origins, and an evening went into concluding
that trusted domains cannot work when the real fault was a provider LISTENING on
one port and stamping another into its issuer.

If nothing reaches it, the instance has to be initialised again. That destroys
the provider's own database and nothing else — no Ownpace data — and this script
rebuilds the project, the application and the client id from scratch
afterwards:

    docker compose -f ${SCRIPT_DIR}/managed.yml rm -sf zitadel
    docker compose -f ${SCRIPT_DIR}/managed.yml exec -T postgres sh -c 'psql -U \"\$POSTGRES_USER\" -d postgres -c \"DROP DATABASE IF EXISTS zitadel WITH (FORCE)\"'
    docker volume rm -f ${COMPOSE_PROJECT}_zitadel_machinekey
    ${SCRIPT_DIR}/bootstrap-managed.sh --only app" ;;
        *) die "${method} ${path} answered HTTP 404:
    ${out}" ;;
      esac ;;
    *)  die "${method} ${path} answered HTTP ${status}:
    ${out}" ;;
  esac

  # A 200 carrying an HTML error page from something in front of the provider
  # parses as neither JSON nor an answer, and `jq` would report `null` for it
  # in exactly the shape a real "not found" has.
  if [ -n "$out" ] && ! printf '%s' "$out" | jq -e . >/dev/null 2>&1; then
    die "${method} ${path} answered HTTP ${status} with something that is not JSON:
    ${out}

Something other than the identity provider may be answering on ${ISSUER}."
  fi

  printf '%s' "$out"
}

# THE ONE PLACE THAT MEANS "TRY IT". `api` dies on a non-2xx, which is what
# every call here wants except the login-policy pair below, where exactly one of
# two verbs is EXPECTED to fail and the setting is read back to decide. Running
# it in a subshell keeps its `exit` from taking the script with it — `|| true`
# does NOT catch an `exit`, which is how a stricter `api` would otherwise have
# turned a deliberate best-effort call into a fatal one.
api_try() { ( api "$@" ) >/dev/null 2>&1 || true; }

need_jq() { command -v jq >/dev/null || die "jq is required — install it and re-run"; }
need_jq

# A NON-EMPTY FILE IS NOT A VALID TOKEN, and the check above only proved the
# file. One call whose entire job is to make the provider say whether it still
# accepts this token, so a dead one is named HERE — where the remedy is — and
# not four calls later as "could not create the project".
say "checking the identity provider still accepts this provisioning token"
me="$(api GET /auth/v1/users/me)"
SETUP_UID="$(jq -r '.user.id // empty' <<<"$me")"
[ -n "$SETUP_UID" ] || die "the provider accepted the token but named no user id in its answer:
    ${me}"

# ---------------------------------------------- how many organisations here --
#
# ONE, AND COUNTED ON EVERY RUN (workplan 0135 T3). The two settings further
# down keep a stranger from founding a second organisation from now on; this
# says whether anybody did before they were in place, or since, by some other
# door. An organisation somebody founded could hold an account whose address
# the provider calls verified, and a grant could have been bound to it (0135 §1).
#
# A full run counts after those settings, where it is called below, and it
# WARNS AND DOES NOT REFUSE: whoever runs this instance may create a second
# organisation on purpose, and a bring-up that stopped for it would stop the
# stack as well. And it gives the NUMBER ONLY, never a name, because the nightly
# gate's log is public. 0135 T3 says what to do when it is more than one.
#
# Defined here, above the clock, because --count-organisations stops here.
#
# `details.totalResult` is a 64-bit count, which proto3 JSON writes as a string,
# and leaves out when it is zero.
count_organisations() { jq -r '.details.totalResult // "0"' <<<"$(api POST /admin/v1/orgs/_search '{}')"; }
say_organisation_count() {   # <count>
  if [ "$1" = "1" ]; then
    say "organisations on this instance: 1, as it should be"
    return 0
  fi
  say "WARNING: THIS INSTANCE HOLDS $1 ORGANISATIONS, AND IT SHOULD HOLD ONE."
  say "  Somebody may have founded one of their own, and made an account there whose"
  say "  address this provider calls verified. Stop granting access until it is checked:"
  say "  workplan 0135, T3, says how to find who is in which organisation, and what"
  say "  to do about a membership bound through one."
}

# THE COUNT ALONE, for live's daily duties (0132 T7, 0135 T3). Read-only, and
# it stops before the clock, which may mint and delete. Here a count that is
# not one FAILS, where a full run warns: live holds testers' grants, and a
# daily duty that only warned would be read by nobody. An empty count is a
# search that was refused (its reason is printed above), not zero.
if [ "$ONLY" = organisations ]; then
  counted="$(count_organisations)"
  [ -n "$counted" ] || die "the organisation search gave no count to read — the provider's answer is above; nothing was counted"
  say_organisation_count "$counted"
  [ "$counted" = "1" ] || exit 1
  exit 0
fi

# ------------------------------------------------------ the credential's clock --
#
# THE TOKEN THIS SCRIPT RUNS ON EXPIRES, AND UNTIL NOW NOTHING RENEWED IT. Its
# expiry is a FIRSTINSTANCE setting: the provider reads ZITADEL_PAT_EXPIRY from
# .env exactly once, at init, and the seed, --if-absent then, meant that value
# was the timestamp of whichever run FIRST executed this script, plus a
# lifetime — it never moved again. E2E (managed) #66 MEASURED the note and the
# truth already apart: the gate's .env said 2026-08-24 while the live token
# holds 2026-12-31 — the lucky direction, and an accident of plumbing (the gate
# restores .env from a copy persisted before this script runs, so its writes
# evaporate and no seed ever reached an init). On a host where
# deploy/compose/.env is the real, durable file, the same drift arms the
# opposite trap: a re-init reads a seed that has meanwhile slipped into the
# past, and the provider refuses that first start outright
# (Errors.AuthNKey.ExpireBeforeNow; the seed now replaces a past date, see
# seed_pat_expiry in env-read.sh). And past any deadline no rotation is
# possible at all, because minting a successor needs the very token that died.
#
# So the credential keeps its own clock. Every run asks the PROVIDER when the
# token dies — the .env note is a note, not the truth — and inside the rotation
# window mints a successor, PROVES the successor works, writes it to the
# volume, reads it back, and only then deletes the predecessors. In that order:
# a failure at any step leaves a working token somewhere rather than none
# anywhere. A crash mid-rotation leaves two live tokens, and the next run's
# delete-everything-but-the-successor takes the extra one back.
#
# The .env note then moves to the successor's real expiry with a PLAIN upsert —
# --if-absent here would keep the stale date forever, which is the exact bug
# this section exists to end. That also un-poisons REPROVISIONING: a re-init
# now reads a seed at most one lifetime old, never one from the first bring-up,
# and one that has passed meanwhile is replaced before the provider starts.
say "asking the provider when this provisioning token expires"
pats="$(api POST "/management/v1/users/${SETUP_UID}/pats/_search" '{}')"
NEAREST="$(jq -r '[.result[]?.expirationDate | select(. != null)] | min // empty' <<<"$pats")"
[ -n "$NEAREST" ] || die "the provider lists no personal access tokens for user ${SETUP_UID},
yet one of them just authenticated this very call. Refusing to guess; it answered:
    ${pats}"
NEAREST="${NEAREST%%.*}"
NEAREST="${NEAREST%Z}Z"

EXP_EPOCH="$(iso_to_epoch "$NEAREST")" ||
  die "could not parse the expiry the provider reported: '${NEAREST}'"
LEFT_SECONDS=$(( EXP_EPOCH - $(date -u +%s) ))

# THE POLICY OWNS BOTH ENDS. Too close to death is the obvious trigger; too
# far past the lifetime is the other half, because a token minted by hand, or
# by a first init under a longer lifetime than today's (until 2026-10-21 under
# the compose default, months out), would sail outside the policy until three
# days before it dies without this branch. Either way the successor lives
# exactly ZITADEL_PAT_LIFETIME_DAYS.
if [ "$LEFT_SECONDS" -lt $(( PAT_ROTATE_BELOW_DAYS * 86400 )) ] ||
   [ "$LEFT_SECONDS" -gt $(( PAT_LIFETIME_DAYS * 86400 )) ]; then
  if [ "$LEFT_SECONDS" -lt 0 ]; then
    say "the nearest token expiry is ${NEAREST} — already past. The token in use still works, so that one is a dead leftover; rotating and sweeping"
  elif [ "$LEFT_SECONDS" -gt $(( PAT_LIFETIME_DAYS * 86400 )) ]; then
    say "it expires ${NEAREST} — $(( LEFT_SECONDS / 86400 )) days out, LONGER than the ${PAT_LIFETIME_DAYS}-day policy (a first init under a longer lifetime, or hand-minted). Rotating it under the policy"
  else
    say "it expires ${NEAREST} — $(( LEFT_SECONDS / 3600 ))h from now, inside the ${PAT_ROTATE_BELOW_DAYS}-day window. Rotating it"
  fi

  NEW_EXPIRY="$(future_iso "$PAT_LIFETIME_DAYS")" ||
    die "could not compute a date ${PAT_LIFETIME_DAYS} days from now — neither GNU nor BSD \`date\` worked"
  minted="$(api POST "/management/v1/users/${SETUP_UID}/pats" \
    "$(jq -nc --arg d "$NEW_EXPIRY" '{expirationDate:$d}')")"
  # The answer holds a live credential: it is never printed, and every check on
  # it speaks in lengths, not bytes.
  NEW_TOKEN="$(jq -r '.token // empty' <<<"$minted")"
  NEW_TOKEN_ID="$(jq -r '.tokenId // empty' <<<"$minted")"
  [ -n "$NEW_TOKEN" ] && [ -n "$NEW_TOKEN_ID" ] ||
    die "the provider answered 2xx to the mint but returned no token or no token id — rotating nothing"
  case "$NEW_TOKEN" in *[[:space:]]*)
    die "the minted token contains whitespace, and no token does — rotating nothing" ;;
  esac
  [ "${#NEW_TOKEN}" -ge 20 ] ||
    die "the minted token is ${#NEW_TOKEN} characters long, too short to be one — rotating nothing"

  # PROVE THE SUCCESSOR before the predecessor is touched: the same question
  # the old token just answered.
  # Through the same retry as every other read, and it cannot use `api` because
  # it deliberately presents a DIFFERENT credential from $PAT. Its `-w` writes
  # the status and nothing else, which is the last line the retry reads, so a
  # 502 from the front is re-asked here exactly as it is in `api`.
  curl_read_retrying "GET /auth/v1/users/me (proving the new token)" \
    -sS "${CURL_ORIGIN[@]}" -o /dev/null -w '%{http_code}' \
    -H "Authorization: Bearer ${NEW_TOKEN}" "${ISSUER}/auth/v1/users/me"
  # REFUSED AND NEVER ANSWERED ARE DIFFERENT FAULTS. The old form collapsed both
  # into `|| echo 000` and then said "refused", which sends whoever reads it
  # looking at grants and expiry for what was a network that never carried the
  # question. Both still rotate nothing — the outcome was never in doubt; the
  # sentence was wrong. A 502, 503 or 504 that outlasted the retry is the second
  # kind too: the front never got the question to the provider (#263).
  [ "$CURL_RC" -eq 0 ] ||
    die "could not reach the provider to prove the freshly minted token (curl exited ${CURL_RC}, asked ${CURL_ATTEMPTS} time(s)) — keeping the old one, rotating nothing"
  new_code="$CURL_OUT"
  case "$new_code" in
    2*) : ;;
    502|503|504) die "could not reach the provider to prove the freshly minted token: the front answered HTTP ${new_code} without reaching it, asked ${CURL_ATTEMPTS} time(s) — keeping the old one, rotating nothing" ;;
    *) die "the freshly minted token was refused (HTTP ${new_code}) — keeping the old one, rotating nothing" ;;
  esac

  # LAND IT IN THE VOLUME atomically — pat.txt.next, then mv — and READ IT
  # BACK, because a write this script cannot verify is the machinekey story
  # all over again.
  printf '%s' "$NEW_TOKEN" |
    "${COMPOSE[@]}" run --rm --quiet-pull -T zitadel-machinekey \
      sh -c 'cat > /machinekey/pat.txt.next && mv /machinekey/pat.txt.next /machinekey/pat.txt' ||
    die "could not write the rotated token into the machinekey volume — the old token stays in force"
  back="$(read_provisioning_token | tr -d '\r\n')"
  [ "$back" = "$NEW_TOKEN" ] ||
    die "wrote the rotated token (${#NEW_TOKEN} characters) and read ${#back} back — the volume did not keep the write; the old token stays in force"

  # THE SUCCESSOR TAKES OVER: every later call in this run — the deletions
  # right here first — authenticates with it, which is also its second proof.
  PAT="$NEW_TOKEN"
  removed=0
  while IFS= read -r old_id; do
    [ -n "$old_id" ] || continue
    [ "$old_id" = "$NEW_TOKEN_ID" ] && continue
    api DELETE "/management/v1/users/${SETUP_UID}/pats/${old_id}" >/dev/null
    removed=$(( removed + 1 ))
  done <<<"$(jq -r '.result[]?.id // empty' <<<"$pats")"

  "$UPSERT" "$ENV_FILE" "ZITADEL_PAT_EXPIRY=${NEW_EXPIRY}" >/dev/null
  say "rotated — the new token expires ${NEW_EXPIRY}, ${removed} predecessor(s) deleted"
else
  say "good until ${NEAREST} ($(( LEFT_SECONDS / 86400 )) days) — within policy, no rotation needed"
  # The note tracks the LIVE token even when nothing rotates, so the file never
  # again carries a date no credential holds.
  "$UPSERT" "$ENV_FILE" "ZITADEL_PAT_EXPIRY=${NEAREST}" >/dev/null
fi

# --token-only ends with the clock (0132 T7): what follows reconciles the
# provider's configuration.
if [ "$ONLY" = token ]; then
  say "--token-only: the clock is all this run does; the provider's configuration was not read or changed"
  exit 0
fi

# ------------------------------------------------------------------- project --

say "looking for an existing '${PROJECT_NAME}' project"
projects="$(api POST /management/v1/projects/_search '{"queries":[]}')"
PROJECT_ID="$(jq -r --arg n "$PROJECT_NAME" '.result[]? | select(.name == $n) | .id' <<<"$projects" | awk 'NR==1')"

if [ -z "$PROJECT_ID" ] || [ "$PROJECT_ID" = "null" ]; then
  say "creating it"
  created="$(api POST /management/v1/projects "$(jq -nc --arg n "$PROJECT_NAME" '{name:$n, hasProjectCheck:true}')")"
  PROJECT_ID="$(jq -r '.id // empty' <<<"$created")"
  [ -n "$PROJECT_ID" ] || die "the provider accepted POST /management/v1/projects and the
answer carries no project id:
    ${created}"
else
  say "found it"
fi
say "project ${PROJECT_ID}"

# THE PROJECT ADMITS ITS OWN ORGANISATION ONLY (workplan 0135 T2).
#
# `hasProjectCheck`: before a user is authenticated, the provider checks that
# their organisation has been granted this project. The project belongs to the
# first organisation, and everybody who registers, or arrives through Google,
# Microsoft, GitHub or Apple, lands in that one, because the web app names no
# organisation when it asks (`apps/web/src/services/oidc.ts`). So people let in
# pass, and a user of any other organisation is refused unless that
# organisation holds a grant on the project, which nothing creates. Without it,
# an organisation somebody founded could make an account whose address the
# provider calls verified, and Ownpace binds a grant to exactly that (0135 §1).
#
# NOT `projectRoleCheck`: that needs roles at the issuer, which ADR-0042 rules
# out. The API does not read this setting either. `tenant_member` still decides
# what a signed-in person may act on; this decides who can get a token for the
# app at all.
#
# A NEW PROJECT IS CREATED WITH IT, above. An existing one is updated, and the
# update takes the project's settings from the body, the trap the login-policy
# block below documents, so the other three are copied from what the project
# answers. protojson leaves out a field that holds its default, so an absent one
# is written as that default. The read-back decides, never the answer to a write.
project_check_on() { jq -r '.project.hasProjectCheck // false' <<<"$(api GET "/management/v1/projects/${PROJECT_ID}")"; }
admit_own_organisation_only() {
  if [ "$(project_check_on)" = "true" ]; then
    say "it admits its own organisation only"
    return 0
  fi
  say "it admits users of every organisation: turning the project check on"
  local project
  project="$(api GET "/management/v1/projects/${PROJECT_ID}")"
  api PUT "/management/v1/projects/${PROJECT_ID}" "$(jq -c '.project | {
      name,
      projectRoleAssertion: (.projectRoleAssertion // false),
      projectRoleCheck: (.projectRoleCheck // false),
      privateLabelingSetting: (.privateLabelingSetting // "PRIVATE_LABELING_SETTING_UNSPECIFIED"),
      hasProjectCheck: true
    }' <<<"$project")" >/dev/null
  [ "$(project_check_on)" = "true" ] || die "could not make the '${PROJECT_NAME}' project admit its own organisation only.

It still reads hasProjectCheck: false, so a user of any organisation on this
instance can sign in to the app, one somebody founded included.

Read it with:

    curl -sS ${ISSUER}/management/v1/projects/${PROJECT_ID} \\
      -H \"Authorization: Bearer \$PAT\" | jq .project

The calls that set it by hand, and read it back, are in workplan 0135, §4
(docs/workplans/0135-the-sign-in-page-is-the-front-door.md)."
  say "it now admits its own organisation only"
}
admit_own_organisation_only

# --------------------------------------------------------------- application --

# PKCE AND NO CLIENT SECRET, because the client is a single-page app in a
# browser. A confidential client would mean shipping a secret to every visitor,
# which is not a secret. This is also why ADR-0042 can call the integration
# "plain OIDC": authorization-code + PKCE is the same flow at every provider.
REDIRECT_URIS="$(jq -nc --arg w "$WEB_URL" '[$w + "/auth/callback"]')"
LOGOUT_URIS="$(jq -nc --arg w "$WEB_URL" '[$w + "/login"]')"

# AND `idTokenUserinfoAssertion` IS WHAT PUTS AN EMAIL ADDRESS IN THE TOKEN.
#
# The API requires `sub` AND `email` and nothing else (ADR-0042): invitations are
# addressed to an email address, and somebody signing in for the first time has
# no row anywhere to look one up in. Zitadel puts user info claims in the ID
# token and NOT in the access token — measured on a live instance with the flag
# both off and on:
#
#   access token  iss sub aud exp iat nbf client_id jti          (both ways)
#   ID token      ... + email email_verified name given_name ...  (flag ON)
#
# Without it the sign-in completes and every subsequent request is refused for
# "Missing required claims in token payload". `apps/web/src/services/oidc.ts`
# sends the ID token for the same reason, and says so.

# DEV MODE IS NOT A PREFERENCE. IT IS WHAT AN http REDIRECT URI REQUIRES.
#
# Zitadel refuses a plaintext redirect_uri outright unless the application is in
# dev mode, and it refuses it at /oauth/v2/authorize — before any login screen,
# before the user has typed anything:
#
#   {"error":"invalid_request","error_description":"This client's redirect_uri
#    is http and is not allowed. If you have any questions, you may contact the
#    administrator of the application."}
#
# Provisioned with devMode:false against the default WEB_URL of
# http://localhost:3123, the sign-in button on the web app could not work, and
# NOTHING SAID SO: the project was created, the application was created, the
# client id was written to .env, and this script said "done". The whole of
# workplan 0099's sign-in was dead on arrival and every check passed.
#
# So it is DERIVED from the scheme of WEB_URL, for the same reason
# ZITADEL_EXTERNALPORT is derived from ZITADEL_PORT: two values that have to
# agree, written in two places, are two values that will one day disagree.
case "$WEB_URL" in
  https://*) DEV_MODE=false ;;
  http://*)  DEV_MODE=true  ;;
  *) die "WEB_URL must be an http:// or https:// URL — it is '${WEB_URL}'.
It is the address a browser comes back to after signing in, so the provider has
to be told the scheme; it refuses a plaintext one unless the application is in
dev mode, and this script cannot decide that without knowing which it is." ;;
esac

say "looking for an existing '${APP_NAME}' application"
apps="$(api POST "/management/v1/projects/${PROJECT_ID}/apps/_search" '{"queries":[]}')"
APP_ID="$(jq -r --arg n "$APP_NAME" '.result[]? | select(.name == $n) | .id' <<<"$apps" | awk 'NR==1')"

if [ -z "$APP_ID" ] || [ "$APP_ID" = "null" ]; then
  say "creating it (authorization-code + PKCE, no client secret)"
  CREATED="$(api POST "/management/v1/projects/${PROJECT_ID}/apps/oidc" "$(jq -nc \
    --arg n "$APP_NAME" \
    --argjson r "$REDIRECT_URIS" \
    --argjson l "$LOGOUT_URIS" \
    --argjson dm "$DEV_MODE" \
    '{name:$n,
      redirectUris:$r,
      postLogoutRedirectUris:$l,
      responseTypes:["OIDC_RESPONSE_TYPE_CODE"],
      grantTypes:["OIDC_GRANT_TYPE_AUTHORIZATION_CODE","OIDC_GRANT_TYPE_REFRESH_TOKEN"],
      appType:"OIDC_APP_TYPE_USER_AGENT",
      authMethodType:"OIDC_AUTH_METHOD_TYPE_NONE",
      accessTokenType:"OIDC_TOKEN_TYPE_JWT",
      idTokenUserinfoAssertion:true,
      loginVersion:{loginV1:{}},
      devMode:$dm}')")"
  CLIENT_ID="$(echo "$CREATED" | jq -r '.clientId')"
  APP_ID="$(echo "$CREATED" | jq -r '.appId')"
  [ -n "$CLIENT_ID" ] && [ "$CLIENT_ID" != "null" ] || die "could not create the application: $CREATED"
else
  say "found it — reading its configuration"
  app="$(api GET "/management/v1/projects/${PROJECT_ID}/apps/${APP_ID}")"
  CLIENT_ID="$(jq -r '.app.oidcConfig.clientId // empty' <<<"$app")"
  [ -n "$CLIENT_ID" ] && [ "$CLIENT_ID" != "null" ] || die "the application exists but has no client id"

  # RECONCILED, NOT MERELY READ — and this is the half that matters, because the
  # stack that already exists is the broken one. An application provisioned by
  # an earlier version of this script has devMode:false and cannot complete a
  # sign-in; a stack whose WEB_URL has since moved has redirect URIs pointing
  # somewhere else. Neither is fixed by a script that, finding an application,
  # reads one field off it and stops.
  #
  # Idempotent means "converges on the described state" (hard rule 1), not
  # "does nothing the second time". Only writes when something actually
  # differs, so a correct stack is untouched and the log stays quiet.
  CURRENT_DEV="$(jq -r '.app.oidcConfig.devMode // false' <<<"$app")"
  CURRENT_URIS="$(jq -c '.app.oidcConfig.redirectUris // []' <<<"$app")"
  CURRENT_USERINFO="$(jq -r '.app.oidcConfig.idTokenUserinfoAssertion // false' <<<"$app")"
  # WHICH LOGIN UI THIS APPLICATION SENDS PEOPLE TO, read the same way. Left
  # unset it follows the instance default, which on a fresh v4 instance is a
  # login v2 this stack does not run — a redirect to a 404 on every sign-in.
  # See "the login page people get" below for the whole story; the instance
  # setting there and this one are deliberately both written, because either
  # alone leaves the choice to something that can change underneath it.
  CURRENT_LOGIN="$(jq -r 'if .app.oidcConfig.loginVersion.loginV1 then "v1" else "unset-or-v2" end' <<<"$app")"
  if [ "$CURRENT_DEV" != "$DEV_MODE" ] ||
     [ "$CURRENT_URIS" != "$REDIRECT_URIS" ] ||
     [ "$CURRENT_LOGIN" != "v1" ] ||
     [ "$CURRENT_USERINFO" != "true" ]; then
    say "its dev mode, redirect URIs, login page or claims do not match this stack — putting that right"
    api PUT "/management/v1/projects/${PROJECT_ID}/apps/${APP_ID}/oidc_config" "$(jq -nc \
      --argjson r "$REDIRECT_URIS" \
      --argjson l "$LOGOUT_URIS" \
      --argjson dm "$DEV_MODE" \
      '{redirectUris:$r,
        postLogoutRedirectUris:$l,
        responseTypes:["OIDC_RESPONSE_TYPE_CODE"],
        grantTypes:["OIDC_GRANT_TYPE_AUTHORIZATION_CODE","OIDC_GRANT_TYPE_REFRESH_TOKEN"],
        appType:"OIDC_APP_TYPE_USER_AGENT",
        authMethodType:"OIDC_AUTH_METHOD_TYPE_NONE",
        accessTokenType:"OIDC_TOKEN_TYPE_JWT",
        idTokenUserinfoAssertion:true,
        loginVersion:{loginV1:{}},
        devMode:$dm}')" >/dev/null
  fi
fi
say "client ${CLIENT_ID}"

# ------------------------------------------------- the origin, made durable --
#
# THE ORIGIN THIS STACK USES IS REGISTERED AS A TRUSTED DOMAIN, so that it keeps
# resolving on an instance that was initialised under a different one.
#
# Zitadel decides which instance a request is for from its ORIGIN — host AND
# port — and refuses any other with 404 "Instance not found". A FRESH instance
# registers ${IDP_DOMAIN} at first init and needs nothing here. An instance
# initialised under an older ZITADEL_EXTERNALDOMAIN does not know the new one,
# and there is no AddInstanceDomain a provisioning token can reach: the Admin
# API has no such endpoint (404) and the System API refuses a PAT (401). A
# TRUSTED domain is the one thing that token can add, and it is enough.
#
# THE PORT IS WHY THIS LOOKED IMPOSSIBLE FOR AN EVENING. A trusted domain was
# added by hand while the provider still LISTENED on 8080 and published 3126, so
# every in-network probe went to ${IDP_DOMAIN}:8080 — an origin that could not
# match ${IDP_DOMAIN}:3126 whatever was trusted. The conclusion drawn was that
# trusted domains do not affect origin resolution and the instance had to be
# re-initialised. Both halves were wrong, and the same run that made the ports
# agree proved it: E2E (managed) #61, `issuer: http://ownpace-idp:3126 (declares
# its own name)` from inside the API container, on the instance that had been
# initialised as `localhost` and never re-initialised.
#
# So the stack repairs itself instead of asking somebody to destroy a database
# (hard rule 2). It is idempotent: read first, write only when it is missing.
say "checking ${IDP_DOMAIN} is an origin this instance answers for"
trusted="$(api POST /admin/v1/trusted_domains/_search '{}')"
if jq -e --arg d "$IDP_DOMAIN" '[.result[]?.domain] | index($d)' >/dev/null <<<"$trusted"; then
  say "it already is"
else
  say "adding it"
  api POST /admin/v1/trusted_domains "$(jq -nc --arg d "$IDP_DOMAIN" '{domain:$d}')" >/dev/null
fi

# ------------------------------------------------ mail this instance sends --
#
# ZITADEL SENDS ITS OWN MAIL, AND UNTIL NOW IT HAD NOWHERE TO SEND IT.
#
# Two things on this stack send mail and only one was ever wired. `managed.yml`
# hands the API SMTP_HOST and friends (#551), so an access-request digest
# reaches Mailpit. Zitadel's mail is its own and never touches the API: the
# verification link on a new account, an email-change confirmation, a password
# reset, the invitation to set a first password. This instance had no email
# provider configured at all, so every one of those was composed and dropped.
#
# IT FAILS INVISIBLY, which is the whole cost. The account is created, the screen
# says to check your mail, and Mailpit stays empty. Nothing anywhere says the
# provider had no way to send — so it reads as a broken feature rather than an
# unconfigured one, and the first place anybody looks is the half that works.
#
# ONE SETTING FOR BOTH SENDERS. SMTP_HOST/SMTP_PORT are the ones the API already
# reads, used here rather than given a ZITADEL_ prefix of their own — the reason
# STATUS_URL is derived rather than configured beside APP_URL: two settings that
# name one relay drift, and the day they disagree half the stack's mail vanishes
# and the other half does not.
#
# EMPTY MEANS OFF, exactly as it does for the API. A deployment that has not
# chosen a relay is not misconfigured, and refusing a bring-up over a channel
# the operator may not want yet would be this script inventing a requirement.
SMTP_RELAY="$(read_env SMTP_HOST '')"
SMTP_RELAY_PORT="$(read_env SMTP_PORT 1025)"
SMTP_SENDER="$(read_env NOTIFY_FROM '')"
# SPLIT THE FROM LINE, BECAUSE ZITADEL HAS TWO FIELDS WHERE THE API HAS ONE.
#
# `senderAddress` is a bare address. Handing it `"Ownpace [no-reply]" <no-reply@
# ownpace.eu>` — the form live carries so the API's mail shows a name — makes
# Zitadel stamp that whole string into the envelope, and the relay refuses it.
# `senderName` goes into the From header VERBATIM AND UNQUOTED, so a name holding
# brackets arrives as `Ownpace [no-reply] <addr>`, which Proton reads as a header
# whose address does not match the envelope (5.7.26) and rejects outright.
#
# So: the address is taken from the angle brackets, and the name is carried over
# only when it is plain enough to survive unquoted. A name the relay would choke
# on is replaced by the stack's own name, which is what every Zitadel mail said
# before this split existed.
#
# split_from_line <from-line> — sets SMTP_SENDER_ADDR and SMTP_SENDER_NAME.
split_from_line() {
  SMTP_SENDER_ADDR="$1"
  SMTP_SENDER_NAME="Ownpace"
  case "$1" in
    *"<"*">"*)
      SMTP_SENDER_ADDR="${1##*<}"
      SMTP_SENDER_ADDR="${SMTP_SENDER_ADDR%%>*}"
      local display="${1%%<*}"
      display="${display% }"
      display="${display#\"}"
      display="${display%\"}"
      local plain="${display//[A-Za-z0-9 ._-]/}"
      if [ -n "$display" ] && [ -z "$plain" ]; then
        SMTP_SENDER_NAME="$display"
      fi
      ;;
  esac
}
split_from_line "$SMTP_SENDER"
# TLS FOR EVERY RELAY BUT THE CATCHER (workplan 0133 T2, item 2). This read
# SMTP_SECURE, which the example leaves empty for 587, the usual relay port.
# Zitadel v4.17.3 with TLS off makes a plain connection and never tries
# STARTTLS, so it sent the relay's login in the clear, or failed where the
# API's mail went through. With TLS on it tries implicit TLS and falls back to
# STARTTLS, which covers 465 and 587 alike. Only the catcher speaks plain SMTP,
# on 1025, and a login is never sent without TLS.
if [ "$SMTP_RELAY" = "mailpit" ]; then
  SMTP_TLS=false
else
  SMTP_TLS=true
fi
# The relay's credentials, the same pair managed.yml hands the API. Empty for
# an open relay such as the catcher, which is what the provider was given
# before they were read at all.
SMTP_AUTH_USER="$(read_env SMTP_USER '')"
SMTP_AUTH_PASSWORD="$(read_env SMTP_PASSWORD '')"

if [ -z "$SMTP_RELAY" ]; then
  say "no SMTP_HOST in ${ENV_FILE} — this instance is left with no way to send mail"
  say "  sign-up and email-change verification will be composed and DROPPED until it is set"
  say "  for the OTA/dev stack that is: SMTP_HOST=mailpit, SMTP_PORT=1025"
elif [ -z "$SMTP_SENDER" ]; then
  # Zitadel requires a sender address, and guessing one is how a stack ends up
  # sending as `noreply@localhost`. Named rather than invented.
  say "SMTP_HOST is set but NOTIFY_FROM is not — leaving this instance's mail alone"
  say "  set NOTIFY_FROM to the address this stack should send as, then re-run --only app"
else
  SMTP_ADDR="${SMTP_RELAY}:${SMTP_RELAY_PORT}"
  say "checking this instance can send mail through ${SMTP_ADDR}"

  # THE POLICY THAT SILENTLY REFUSES THE CONFIG. Zitadel can require a sender
  # address whose domain matches the instance's own, which exists to stop one
  # org spoofing another on a SHARED instance. This instance is single-org and
  # operator-owned, and its domain is `ownpace-idp` — a compose alias no address
  # can be `@`. So the policy protects nothing here and blocks every sender
  # worth configuring. Read first, and relaxed only when it would actually bite.
  DOMAIN_POLICY="$(api GET /admin/v1/policies/domain)"
  if [ "$(jq -r '.policy.smtpSenderAddressMatchesInstanceDomain // false' <<<"$DOMAIN_POLICY")" = "true" ]; then
    say "relaxing the sender-must-match-instance-domain policy (single-org instance)"
    # A FULL update: the other two flags are re-sent as they were read, because
    # PUT replaces the policy and omitting them would reset them to false.
    api PUT /admin/v1/policies/domain "$(jq -c '{
      userLoginMustBeDomain: (.policy.userLoginMustBeDomain // false),
      validateOrgDomains: (.policy.validateOrgDomains // false),
      smtpSenderAddressMatchesInstanceDomain: false
    }' <<<"$DOMAIN_POLICY")" >/dev/null
  fi

  # ONE PROVIDER, UPDATED IN PLACE (workplan 0133 T2, item 3). Found by its
  # description, which is this stack's name, and not by its relay address.
  # Matched on the address, a changed SMTP_HOST added a second provider and a
  # changed login, sender or TLS reached none: the one found was reported as
  # "already configured" and left as it was. On ownpace-live that is how a
  # rotated relay login would never reach the identity provider.
  #
  # Several can carry the name, left by an SMTP_HOST changed before this: the
  # active one is updated, and the others are named for removal in the console.
  PROVIDERS="$(api POST /admin/v1/email/_search '{}')"
  MINE="$(jq -c --arg d "$COMPOSE_PROJECT" \
    '[.result[]? | select(.description == $d and .smtp != null)]' <<<"$PROVIDERS")"
  SMTP_ID="$(jq -r '(map(select(.state == "EMAIL_PROVIDER_ACTIVE")) + .)[0].id // empty' <<<"$MINE")"

  if [ -n "$SMTP_ID" ]; then
    say "updating it (${SMTP_ID}) to what ${ENV_FILE} says"
    # PUT /admin/v1/email/smtp/{id}: declared in v4.17.3's admin.proto AND
    # implemented, as `UpdateEmailProviderSMTP` in internal/api/grpc/admin/
    # email.go, whose name matches the proto's (the test verb's does not; see
    # below). An update that changes nothing is accepted and records nothing.
    #
    # THE PASSWORD ONLY WHEN ONE IS SET. It cannot be read back to compare, so
    # it is sent on every run that has one, and recorded as a change each time.
    # Sent without one, the update keeps the stored password
    # (`smtpPlainAuthChanges` at that tag), so an empty SMTP_PASSWORD never
    # wipes it.
    #
    # NOT FATAL, by the rule the test send below follows: a refused update is
    # reported, and the bring-up goes on with the provider as it was.
    if ! update_out="$( ( api PUT "/admin/v1/email/smtp/${SMTP_ID}" "$(jq -nc \
        --arg from "$SMTP_SENDER_ADDR" --arg name "$SMTP_SENDER_NAME" --arg host "$SMTP_ADDR" --argjson tls "$SMTP_TLS" \
        --arg user "$SMTP_AUTH_USER" --arg pw "$SMTP_AUTH_PASSWORD" --arg stack "$COMPOSE_PROJECT" '{
          senderAddress: $from,
          senderName: $name,
          host: $host,
          tls: $tls,
          user: $user,
          description: $stack
        } + (if $pw == "" then {} else {password: $pw} end)')" >/dev/null ) 2>&1 )"; then
      say "  the provider REFUSED the update, so it still holds what it held before:"
      say "  ${update_out}"
    fi
    while IFS= read -r other; do
      if [ -n "$other" ]; then
        say "  another provider carries this stack's name, left by an earlier SMTP_HOST:"
        say "    ${other} — remove it in the console"
      fi
    done <<<"$(jq -r --arg id "$SMTP_ID" '.[] | select(.id != $id) | "\(.id) at \(.smtp.host)"' <<<"$MINE")"
  else
    say "adding it"
    # `/email/smtp`, not `/smtp`: the latter is marked deprecated in this
    # version's admin.proto in favour of the email-provider endpoints.
    # The description names the stack: the provider's console says which
    # stack's relay this is, and the next run finds it by that name above.
    CREATED="$(api POST /admin/v1/email/smtp "$(jq -nc \
      --arg from "$SMTP_SENDER_ADDR" --arg name "$SMTP_SENDER_NAME" --arg host "$SMTP_ADDR" --argjson tls "$SMTP_TLS" \
      --arg user "$SMTP_AUTH_USER" --arg pw "$SMTP_AUTH_PASSWORD" --arg stack "$COMPOSE_PROJECT" '{
        senderAddress: $from,
        senderName: $name,
        host: $host,
        tls: $tls,
        user: $user,
        password: $pw,
        description: $stack
      }')")"
    SMTP_ID="$(jq -r '.id // empty' <<<"$CREATED")"
    [ -n "$SMTP_ID" ] || die "the provider accepted POST /admin/v1/email/smtp and the
answer carried no id. Body:

    ${CREATED}"
  fi

  # ACTIVATED, AND READ BACK. Adding a provider does not make it the one in use,
  # and an inactive provider drops mail exactly as silently as no provider at
  # all — the failure this whole section exists to end. The state is read from
  # the API rather than inferred from the call not erroring, for the reason
  # `read_allow_register` exists twenty lines below.
  STATE="$(jq -r --arg id "$SMTP_ID" \
    'first(.result[]? | select(.id == $id) | .state) // empty' <<<"$PROVIDERS")"
  if [ "$STATE" != "EMAIL_PROVIDER_ACTIVE" ]; then
    api POST "/admin/v1/email/${SMTP_ID}/_activate" '{}' >/dev/null || true
  fi
  FINAL="$(jq -r --arg id "$SMTP_ID" \
    'first(.result[]? | select(.id == $id) | .state) // empty' \
    <<<"$(api POST /admin/v1/email/_search '{}')")"
  [ "$FINAL" = "EMAIL_PROVIDER_ACTIVE" ] || die "the email provider ${SMTP_ID} is '${FINAL}',
not EMAIL_PROVIDER_ACTIVE. An inactive provider drops verification mail as
silently as no provider at all, which is the failure this configures away."
  say "mail from this instance goes to ${SMTP_ADDR} (sender ${SMTP_SENDER})"

  # PROVED HERE, BECAUSE THE GATE THAT PROVED IT CANNOT RUN HERE.
  #
  # smoke-managed.sh asserts this too, and on a REAL deployment it never runs:
  # `phase_smoke` returns early without --with-demo, because the smoke drives
  # the demo tenants. So the check that existed to prove the issuer can send
  # was live on the nightly and dead on every stack anybody actually uses —
  # the gatus shape again, a check that reads as coverage where it cannot
  # execute. Reported from the reference box on 2026-08-25.
  #
  # ONLY AGAINST THE CATCHER, and both conditions are required. A test send is
  # a REAL email: against a production relay this would mail somebody on every
  # `--only app`, which is not a thing a setup script may do uninvited. So it
  # runs when the relay is the catcher this stack ships AND that catcher
  # answers on the host — the second test being what stops a real relay that
  # happens to be called `mailpit` from being trusted as one.
  MAILPIT_API="http://localhost:$(read_env MAILPIT_PORT 3127)"
  if [ "$SMTP_RELAY" = "mailpit" ] && curl -fsS -o /dev/null -m 5 "${MAILPIT_API}/api/v1/messages" 2>/dev/null; then
    say "sending one test message, and reading the catcher for it"
    probe="setup-zitadel-$$@example.invalid"
    # `/smtp/{id}/_test`, WHICH THE PROTO MARKS DEPRECATED, AND THAT IS CORRECT.
    #
    # v4.17.1 declares `TestEmailProviderSMTPById` at `/email/smtp/{id}/_test`
    # and says to prefer it. The server has no implementation for it: the
    # reference box answered HTTP 501, `{"code":12, "message":"method
    # TestEmailProviderSMTPById not implemented"}` — gRPC UNIMPLEMENTED.
    # `internal/api/grpc/admin/smtp.go` at that tag implements exactly two test
    # verbs, `TestSMTPConfigById` and `TestSMTPConfig`, both on the deprecated
    # paths.
    #
    # DEPRECATED IS NOT ABSENT, AND DECLARED IS NOT IMPLEMENTED. The proto is an
    # interface; only the Go says what exists. Choosing the modern endpoint on
    # the proto's advice is what produced the 501 — after a 404 from getting the
    # path wrong the other way, on the same three lines.
    #
    # The CONFIG verbs above stay on `/email/smtp`, which IS implemented. It is
    # only the test verb that has no modern implementation yet.
    #
    # AND IT IS NOT FATAL, which matters more than the path. `api` dies on any
    # non-2xx, so that 404 exited the script MID-PHASE — before the app phase
    # had built api and web, which is what `phase_app` exists to do. A check on
    # the mail channel took down the whole bring-up: the shape of a healthcheck
    # that kills the service it is watching. Delivery is REPORTED here and
    # asserted in smoke-managed.sh, which is the place where failing is the job.
    if ! probe_out="$( ( api POST "/admin/v1/smtp/${SMTP_ID}/_test" \
          "$(jq -nc --arg r "$probe" '{receiverAddress:$r}')" ) 2>&1 )"; then
      say "  the provider REFUSED the test send, so delivery is unproven:"
      say "  ${probe_out}"
    else
      # Zitadel answers the test before delivery completes, so the proof is the
      # message arriving rather than the call returning 200.
      landed=0
      for _ in 1 2 3 4 5 6 7 8 9 10; do
        landed="$(curl -fsS --get "${MAILPIT_API}/api/v1/search" \
          --data-urlencode "query=${probe}" 2>/dev/null | jq -r '.messages_count // 0' || echo 0)"
        [ "${landed:-0}" -gt 0 ] && break
        sleep 1
      done
      if [ "${landed:-0}" -gt 0 ]; then
        say "  it arrived — this instance can send"
      else
        say "  the provider ACCEPTED the test send and nothing reached the catcher at"
        say "  ${MAILPIT_API}. The provider is configured and ACTIVE, so what is wrong is"
        say "  the relay address it holds (${SMTP_ADDR}) or the route to it from the"
        say "  identity provider's container. Every verification mail would be dropped."
      fi
    fi
  else
    # Said rather than skipped silently: "configured" and "proved to work" are
    # different claims, and this is only the first.
    say "  configured, not proved — a test send would mail a real address"
  fi
fi

# ---------------------------------------------- the login page people get --
#
# THIS INSTANCE IS POINTED AT THE LOGIN UI THIS STACK ACTUALLY RUNS.
#
# Zitadel v4 ships two login UIs. V1 is built into the server and served at
# ${ISSUER}/ui/login. V2 is a SEPARATE application — `ghcr.io/zitadel/zitadel-login`,
# a Next.js app that has to be deployed and routed at /ui/v2/login — which
# `managed.yml` does not run and this project has not adopted. A fresh v4
# instance nonetheless comes up with `loginV2.required = true` at instance
# scope, so the server sends every human sign-in to a path where nothing is
# listening.
#
# WHAT A PERSON SEES IS NOT A LOGIN PAGE. "Sign in" reaches
# ${ISSUER}/ui/v2/login/login?authRequest=V2_… and the browser renders the
# gRPC-gateway's not-found body — a JSON viewer showing `code: 5`,
# `message: "Not Found"`. Nothing on that screen names the login UI, the
# feature, or this stack, so the first guess is a routing fault at the reverse
# proxy. It cost an evening on the machine (2026-08-25) before the feature flag
# was found.
#
# AND NO GATE WOULD HAVE CAUGHT IT. smoke-managed.sh signs in the way a machine
# does — /oauth/v2/authorize, then /v2/sessions and CreateCallback with a
# provisioning token — and never loads the login UI at all. The only thing this
# breaks is the path every human takes and no test took. The smoke now fetches
# the page a browser is sent to, for that reason.
#
# BOTH LEVELS ARE WRITTEN, and that is not belt-and-braces. The application's
# own `loginVersion` is set above, so the humans' client does not depend on this
# instance setting staying where it was put; this instance setting is written
# here, so a client that expresses no preference — the console, anything added
# later by hand — lands on the UI this stack serves rather than on a 404.
#
# THE GATE SIGNS IN THROUGH A CLIENT OF ITS OWN, pinned the other way. It
# finalises authorization requests with /v2/sessions and CreateCallback, which
# works on V2_-prefixed requests only, so it cannot use a client pinned to v1.
# `smoke-managed.sh` creates that client, uses it, and deletes it — the reason
# is written out where it happens.
#
# TO SERVE V2 INSTEAD: deploy the login container, route it under ${ISSUER},
# and set {"loginV2":{"required":true,"baseUri":"…"}} here. Until something
# answers on that path, requiring it is a promise this deployment cannot keep.
say "checking which login page this instance sends people to"
login_v2_required() { jq -r '.loginV2.required // false' <<<"$(api GET /v2/features/instance)"; }

if [ "$(login_v2_required)" = "true" ]; then
  say "it sends them to login v2, which this stack does not run — pointing it back at the built-in one"
  api PUT /v2/features/instance '{"loginV2":{"required":false}}' >/dev/null
  # READ BACK, because the answer to this PUT is a `details` block saying a
  # sequence advanced — it names no feature and does not say which way one
  # moved. Believing a write that did not take costs a stack where every
  # sign-in ends on a 404, so the SETTING decides and not the response.
  [ "$(login_v2_required)" = "false" ] || die "could not point this instance at the built-in login page.

It still requires login v2, and this stack runs no login v2 — so every sign-in
will end on a JSON 'Not Found' page instead of a login form.

Set it by hand with the provisioning token:
  curl -X PUT ${ISSUER}/v2/features/instance -H 'Content-Type: application/json' \\
    -H \"Authorization: Bearer \$PAT\" -d '{\"loginV2\":{\"required\":false}}'"
  say "it now sends them to the built-in login page"
else
  say "the built-in login page — which is the one this stack serves"
fi

# ------------------------------------------- signing in with a provider --
#
# FEDERATION IS CONFIGURATION, NOT CODE (ADR-0042, workplan 0102 T2).
#
# A "Login with Google" button in `apps/web/src` is the ONE implementation CI
# rejects: `no-issuer-lock-in.unit.test.ts` scans the app and the packages for
# provider names, because the moment one appears there the issuer stops being
# replaceable. The permitted shape is the one the ADR already bought — the
# upstream goes into Zitadel, Zitadel still mints the token, `iss` is still
# ours, `sub` is still a Zitadel subject, and `tenant_member` never learns
# anybody used Google. Which makes adding one a matter of credentials in .env
# and this block, and nothing else in the product.
#
# THE LINKING DECISION CAME FIRST, and that ordering is the point (0102 T2,
# owner decision 2026-08-25). ADR-0042's amended invariant is that
# `tenant_member.user_id` IS the token's `sub`: a flow that preserves `sub` is
# safe, and one that mints a NEW `sub` orphans a membership. Somebody who signed
# up by email in March and presses "Login with Google" in April is a different
# subject unless something links the two — they would find themselves locked out
# of an organisation they are still a member of, with no way to see why.
#
# So every provider here carries `autoLinking: EMAIL`: when the upstream's
# VERIFIED email matches exactly one existing account with that verified email,
# Zitadel links the two. Zitadel's API documentation calls this a prompt; the
# login this stack runs (login v1, v4.19.2) links directly, without a page
# asking first. ADR-0042 decided a prompt (2026-08-25) and records that it is
# not held. When several accounts match, nothing is linked.
#
# `isAutoUpdate` IS OFF, and that is not laziness. Workplan 0102 T3 makes
# `tenant_member.email` follow the verified claim on every sign-in. Turning auto
# update on would chain the two: the upstream asserts a different address,
# Zitadel rewrites the account, `/api/me` rewrites the membership label, and an
# organisation's members table follows Google. The membership itself is safe —
# it is keyed on `sub` — but the address colleagues see would not be ours to
# explain. Somebody can change their address deliberately; an upstream should
# not change it for them.
say "checking which sign-in providers this instance offers"

IDP_OPTIONS="$(jq -nc '{
  isLinkingAllowed: true,
  isCreationAllowed: true,
  isAutoCreation: true,
  isAutoUpdate: false,
  autoLinking: "AUTO_LINKING_OPTION_EMAIL"
}')"

# MICROSOFT CREATES NO ACCOUNT BY ITSELF (the owner, 2026-10-03; ADR-0042
# decision 3). Its addresses arrive unverified on purpose (see its block
# below), so `autoLinking: EMAIL` never matches one, and with automatic creation
# somebody who already had a password and pressed "Microsoft" was given a new
# account with a new `sub` and none of their memberships — or an error, where
# the user names clashed — never the account they have. Without it, Zitadel
# shows its own page instead: link this sign-in to the account you have, or
# create one. Google keeps automatic creation, because its verified addresses do
# match. A Microsoft provider that already exists keeps its options (this script
# does not update one; see configure_idp): change it in the console.
IDP_OPTIONS_MICROSOFT="$(jq -c '.isAutoCreation = false' <<<"$IDP_OPTIONS")"

IDP_COUNT=0

# configure_idp <display name> <api path> <payload>
#
# Idempotent in the sense hard rule 1 means: it converges on the described
# state and says nothing when a stack is already correct. Read first, write only
# what is missing.
configure_idp() {
  local name="$1" path="$2" payload="$3" existing on_screen linked candidates id count aside off
  # THE LIST THE PROVIDER IS ACTUALLY ON. Google, Microsoft, GitHub and Apple
  # are TEMPLATE providers, created at /admin/v1/idps/{google,azure,...} and
  # listed by /admin/v1/idps/templates/_search. The deprecated
  # /admin/v1/idps/_search lists only the generic OIDC/JWT kind, and answered an
  # empty list for every provider this function had just created — so every
  # re-run of the app phase "added" one more, and the sign-in screen gained a
  # button per bring-up (nine Google buttons on the owner's box, 2026-09-02).
  # Oldest first: that is the one the earliest sign-ins were linked to, and the
  # one that stays on the screen if somebody removes the rest.
  #
  # ON THE SCREEN MEANS ON THE LOGIN POLICY, AND ACTIVE (the same day, two
  # hours later). Two switches take a provider off the sign-in screen without
  # deleting it, and the owner used one of them on seven of the eight: the
  # console's "available" toggle, which removes the provider's login-policy
  # link, and deactivation, which sets IDP_STATE_INACTIVE. A count of the
  # template list still said "8 buttons" after either. So "exists", "duplicates"
  # and the one this manages are read among providers of this name that are
  # active (no state on the wire counts as active, the safe direction), and a
  # button is one of those that is ALSO on the login policy.
  #
  # AND THE ONE ALREADY ON THE SCREEN COMES FIRST. The link step below puts the
  # managed provider on the login policy if it is not there — right for a fresh
  # provider, and exactly wrong if "the managed one" were the oldest while the
  # owner had just taken the oldest off the screen: every bring-up would put
  # the button back. Linked first, then oldest, and a person's choice holds.
  existing="$(api POST /admin/v1/idps/templates/_search '{}')"
  on_screen="$(api POST /admin/v1/policies/login/idps/_search '{}')"
  linked="$(jq -c '[.result[]?.idpId]' <<<"$on_screen")"
  candidates="$(jq -c --arg n "$name" --argjson linked "$linked" \
    '[.result[]? | select(.name == $n and .state != "IDP_STATE_INACTIVE")
      | .id as $i | {id: $i, linked: (($linked | index($i)) != null), created: (.details.creationDate // "")}]
     | sort_by((if .linked then 0 else 1 end), .created)' \
    <<<"$existing")"
  count="$(jq -r '[.[] | select(.linked)] | length' <<<"$candidates")"
  aside="$(jq -r '[.[] | select(.linked | not)] | length' <<<"$candidates")"
  off="$(jq -r --arg n "$name" \
    '[.result[]? | select(.name == $n and .state == "IDP_STATE_INACTIVE")] | length' \
    <<<"$existing")"
  id="$(jq -r '.[0].id // empty' <<<"$candidates")"

  if [ -z "$id" ] && [ "${off:-0}" -gt 0 ]; then
    # EVERY ONE OF THIS NAME IS SWITCHED OFF. A person did that, in the console,
    # and this script does not undo a person's switch (hard rule 2) — nor add
    # a second provider beside it, which is the defect above. It says so and
    # names both ways out; the login policy below then follows what is actually
    # offered, which is nothing.
    say "  ${name}: ${off} provider(s) of this name exist and every one is deactivated — the sign-in screen shows no ${name} button"
    say "      activate one in the console under Settings -> Identity Providers, or unset"
    say "      the IDP_*_CLIENT_ID for ${name} in ${ENV_FILE} if that is intended (this script"
    say "      adds no second provider beside a switched-off one)"
    return 0
  fi

  if [ -z "$id" ] || [ "$id" = "null" ]; then
    local created
    created="$(api POST "$path" "$payload")"
    id="$(jq -r '.id // empty' <<<"$created")"
    [ -n "$id" ] || die "could not add the ${name} sign-in provider:
    ${created}

Check the client id and secret in ${ENV_FILE}, and the redirect URI registered
with ${name}. Apple posts its answer, everyone else redirects, so they are not
the same URI:

    Google, Microsoft, GitHub   ${ISSUER}/ui/login/login/externalidp/callback
    Apple                       ${ISSUER}/ui/login/login/externalidp/callback/form"
    say "  ${name}: added"
  else
    # "ALREADY CONFIGURED" WOULD BE A CLAIM THIS HAS NOT CHECKED. All that was
    # established is a provider of this NAME — nothing here compared the client
    # id, the secret, or any option against what `.env` now says.
    #
    # THE SMTP BLOCK ABOVE IS THE PATTERN THIS ONE MISSED. It matches on
    # `.smtp.host` — the relay address out of `.env` — so changing SMTP_HOST and
    # re-running genuinely moves the mail, and its comment says so. This matches
    # on "Google", which is a constant, so no change to any credential can ever
    # make it look different.
    #
    # IT IS NOT SIMPLY FIXABLE THE SAME WAY, which is why this says something
    # instead of doing something. Matching on the client id would converge when
    # THAT changes and would then create a SECOND provider rather than update
    # the first, leaving two buttons and one of them broken. A secret cannot be
    # read back to compare at all. Converging properly needs
    # `PUT /admin/v1/idps/{google,azure,github,apple}/{id}`, whose behaviour on
    # an omitted secret this has not established — and guessing at that on a
    # live provider is how you take sign-in down.
    #
    # So it says what it knows. The case that makes the difference matter: fix
    # a mistyped secret in `.env`, re-run, and this leaves the old one in place
    # — every button still fails, and the log said "configured". Naming it here
    # is what turns that into a five-second answer rather than a search.
    if [ "$count" -gt 1 ]; then
      # DUPLICATES ARE REPORTED, NEVER REMOVED (hard rule 2): a provider may
      # hold the links of people who signed in through it. The oldest on the
      # screen stays; the person decides about the rest, in the console, with
      # the list in front of them — the "available" toggle takes one off the
      # screen and keeps it, which is the gentlest of the three switches.
      local others
      others="$(jq -r '[.[] | select(.linked)] | .[1:] | .[].id' <<<"$candidates" | tr '\n' ' ')"
      if [ "$OFFER_ONE" = "$name" ]; then
        # ON THE PERSON'S WORD, AND ONLY THEN. The LINK goes, the provider
        # stays, every person's link to it stays; a POST to the same path puts
        # the button back. The oldest on the screen is kept — the one the
        # earliest sign-ins were linked to. `api` dies on a refusal, so a
        # link that did not go is a run that stops and says so.
        local oid
        for oid in $others; do
          api DELETE "/admin/v1/policies/login/idps/${oid}" >/dev/null
          say "  ${name}: ${oid} taken off the sign-in screen — its link removed, the provider and its people kept"
        done
        say "  ${name}: one button on the sign-in screen (${id}); $(( count - 1 )) taken off it on --offer-one"
        count=1
      else
        say "  ${name}: ${count} providers of this name exist on the sign-in screen — it shows ${count} ${name} buttons"
        say "      keeping the oldest of them (${id}); take the others off the screen with"
        say "        ${SCRIPT_DIR}/setup-zitadel.sh --offer-one ${name}"
        say "      (their LINKS go, every provider stays, a POST puts one back), or in the console"
        say "      under Default settings -> Login Behaviour and Security -> Identity Providers"
        say "      (the INSTANCE page — an organisation's own login policy is reset by this script),"
        say "      or from this shell:"
        say "        PAT=\"\$(docker run --rm -v ${COMPOSE_PROJECT}_zitadel_machinekey:/m:ro busybox:1.38 cat /m/pat.txt)\""
        say "        for id in ${others}; do"
        say "          curl -sS -X DELETE ${ISSUER}/admin/v1/policies/login/idps/\$id -H \"Authorization: Bearer \$PAT\""
        say "        done"
        say "      (this script never deletes a provider)"
      fi
    fi
    [ "${aside:-0}" -eq 0 ] \
      || say "  ${name}: ${aside} more of this name exist, taken off the sign-in screen — left as they are"
    [ "${off:-0}" -eq 0 ] \
      || say "  ${name}: ${off} more of this name are deactivated — on the list, off the sign-in screen"
    say "  ${name}: a provider of this name exists — left as it is"
    say "      credentials in ${ENV_FILE} are NOT re-sent; to change them,"
    say "      remove it in the console under Settings -> Identity Providers"
    say "      and run this again"
  fi

  # A PROVIDER THAT IS NOT ON THE LOGIN POLICY IS A PROVIDER NOBODY CAN SEE.
  # Creating the IdP configures it; adding it to the login policy is what puts
  # the button on the sign-in screen. Two steps, and skipping the second leaves
  # a stack that looks configured from the API and offers nothing to a person.
  if jq -e --arg i "$id" '[.result[]?.idpId] | index($i)' >/dev/null <<<"$on_screen"; then
    :
  else
    api POST /admin/v1/policies/login/idps "$(jq -nc --arg i "$id" '{idpId:$i}')" >/dev/null
    say "  ${name}: now offered on the sign-in screen"
  fi
  IDP_COUNT=$(( IDP_COUNT + 1 ))
}

# skip_idp <display name> <id var> <secret var> [look-alike var]
#
# SAID, NOT SILENT (2026-09-06). A provider without its pair is not offered,
# which is right — and this script used to say nothing about it. So the owner
# set MICROSOFT_OAUTH_CLIENT_ID (the migration consent's registration, read by
# the API and the worker, never by this script), re-ran the bring-up, and
# looked for a button no line here had told him was skipped. Two variables with
# the same company's name on them, one of which makes a button: when the one
# that does not is the one that is set, the sentence names it.
#
# Half a pair is SAID too, and still not offered. Not `die`, the way Apple's
# four values are: an operator whose .env carries a stale lone id must still
# be able to bring the stack up, and the line tells them which half is empty.
skip_idp() {
  local name="$1" id_var="$2" secret_var="$3" lookalike="${4:-}" id secret
  id="$(read_env "$id_var")"
  secret="$(read_env "$secret_var")"
  if [ -n "$id" ] && [ -z "$secret" ]; then
    say "  ${name}: NOT offered — ${id_var} is set but ${secret_var} is empty in ${ENV_FILE}; a sign-in provider is both halves or neither"
    return 0
  fi
  if [ -z "$id" ] && [ -n "$secret" ]; then
    say "  ${name}: NOT offered — ${secret_var} is set but ${id_var} is empty in ${ENV_FILE}; a sign-in provider is both halves or neither"
    return 0
  fi
  if [ -n "$lookalike" ] && [ -n "$(read_env "$lookalike")" ]; then
    say "  ${name}: not offered on the sign-in screen — ${id_var} and ${secret_var} are empty in ${ENV_FILE}"
    say "    ${lookalike} is set, and it is a different registration: the one the migration consent runs"
    say "    against, read by the API and the worker. Only the ${id_var} pair makes a sign-in button."
    return 0
  fi
  say "  ${name}: not offered on the sign-in screen (${id_var} and ${secret_var} are empty in ${ENV_FILE})"
}

IDP_GOOGLE_CLIENT_ID="$(read_env IDP_GOOGLE_CLIENT_ID)"
IDP_GOOGLE_CLIENT_SECRET="$(read_env IDP_GOOGLE_CLIENT_SECRET)"
if [ -n "$IDP_GOOGLE_CLIENT_ID" ] && [ -n "$IDP_GOOGLE_CLIENT_SECRET" ]; then
  configure_idp "Google" /admin/v1/idps/google "$(jq -nc \
    --arg c "$IDP_GOOGLE_CLIENT_ID" --arg s "$IDP_GOOGLE_CLIENT_SECRET" --argjson o "$IDP_OPTIONS" \
    '{name:"Google", clientId:$c, clientSecret:$s, scopes:["openid","profile","email"], providerOptions:$o}')"
else
  skip_idp "Google" IDP_GOOGLE_CLIENT_ID IDP_GOOGLE_CLIENT_SECRET GOOGLE_OAUTH_CLIENT_ID
fi

IDP_MICROSOFT_CLIENT_ID="$(read_env IDP_MICROSOFT_CLIENT_ID)"
IDP_MICROSOFT_CLIENT_SECRET="$(read_env IDP_MICROSOFT_CLIENT_SECRET)"
if [ -n "$IDP_MICROSOFT_CLIENT_ID" ] && [ -n "$IDP_MICROSOFT_CLIENT_SECRET" ]; then
  # WHICH MICROSOFT ACCOUNTS. `common` is every kind; a tenant id restricts it to
  # one organisation, which is what a deployment serving one customer wants.
  IDP_MICROSOFT_TENANT="$(read_env IDP_MICROSOFT_TENANT)"
  case "$IDP_MICROSOFT_TENANT" in
    ''|common)     tenant='{"tenantType":"AZURE_AD_TENANT_TYPE_COMMON"}' ;;
    organisations|organizations) tenant='{"tenantType":"AZURE_AD_TENANT_TYPE_ORGANISATIONS"}' ;;
    consumers)     tenant='{"tenantType":"AZURE_AD_TENANT_TYPE_CONSUMERS"}' ;;
    *)             tenant="$(jq -nc --arg t "$IDP_MICROSOFT_TENANT" '{tenantId:$t}')" ;;
  esac
  # `emailVerified: false`, DELIBERATELY, AND IT COSTS A CLICK.
  #
  # Zitadel's own note on this field: "Azure AD doesn't send if the email has
  # been verified. Enable this if the user email should always be added verified
  # in Zitadel (no verification emails will be sent)."
  #
  # Enabling it would mean this stack treats every address Entra asserts as
  # verified WITHOUT anybody verifying it — and `email_verified` is what binds
  # an invitation (migration 0006) and what moves a membership label (0102 T3).
  # An address asserted but never proved would be enough to answer an invitation
  # addressed to somebody else. So it stays off: Zitadel sends its own
  # verification mail, the person clicks it once, and every claim downstream
  # means what it says.
  configure_idp "Microsoft" /admin/v1/idps/azure "$(jq -nc \
    --arg c "$IDP_MICROSOFT_CLIENT_ID" --arg s "$IDP_MICROSOFT_CLIENT_SECRET" \
    --argjson t "$tenant" --argjson o "$IDP_OPTIONS_MICROSOFT" \
    '{name:"Microsoft", clientId:$c, clientSecret:$s, tenant:$t, emailVerified:false,
      scopes:["openid","profile","email","User.Read"], providerOptions:$o}')"
else
  skip_idp "Microsoft" IDP_MICROSOFT_CLIENT_ID IDP_MICROSOFT_CLIENT_SECRET MICROSOFT_OAUTH_CLIENT_ID
fi

IDP_GITHUB_CLIENT_ID="$(read_env IDP_GITHUB_CLIENT_ID)"
IDP_GITHUB_CLIENT_SECRET="$(read_env IDP_GITHUB_CLIENT_SECRET)"
if [ -n "$IDP_GITHUB_CLIENT_ID" ] && [ -n "$IDP_GITHUB_CLIENT_SECRET" ]; then
  # `user:email` rather than the whole profile: an address is the only thing
  # this product needs from GitHub, and asking for more would be asking for what
  # we cannot say we use.
  configure_idp "GitHub" /admin/v1/idps/github "$(jq -nc \
    --arg c "$IDP_GITHUB_CLIENT_ID" --arg s "$IDP_GITHUB_CLIENT_SECRET" --argjson o "$IDP_OPTIONS" \
    '{name:"GitHub", clientId:$c, clientSecret:$s, scopes:["user:email"], providerOptions:$o}')"
else
  skip_idp "GitHub" IDP_GITHUB_CLIENT_ID IDP_GITHUB_CLIENT_SECRET
fi

IDP_APPLE_CLIENT_ID="$(read_env IDP_APPLE_CLIENT_ID)"
IDP_APPLE_TEAM_ID="$(read_env IDP_APPLE_TEAM_ID)"
IDP_APPLE_KEY_ID="$(read_env IDP_APPLE_KEY_ID)"
IDP_APPLE_PRIVATE_KEY="$(read_env IDP_APPLE_PRIVATE_KEY)"
if [ -n "$IDP_APPLE_CLIENT_ID" ] && [ -n "$IDP_APPLE_PRIVATE_KEY" ]; then
  # FOUR VALUES, NOT TWO, and a key file rather than a secret. Apple signs with
  # an ES256 key (.p8) identified by a team and a key id; `privateKey` is a
  # protobuf `bytes` field, so .env carries it BASE64-ENCODED — see
  # managed.env.example for the one-liner that produces it.
  [ -n "$IDP_APPLE_TEAM_ID" ] && [ -n "$IDP_APPLE_KEY_ID" ] || die \
    "IDP_APPLE_CLIENT_ID is set but IDP_APPLE_TEAM_ID or IDP_APPLE_KEY_ID is not.
Apple needs all four: the Services ID, the team id, the key id and the .p8 key.
See ${ENV_FILE} for what each one is and where Apple shows it."
  configure_idp "Apple" /admin/v1/idps/apple "$(jq -nc \
    --arg c "$IDP_APPLE_CLIENT_ID" --arg t "$IDP_APPLE_TEAM_ID" \
    --arg k "$IDP_APPLE_KEY_ID" --arg p "$IDP_APPLE_PRIVATE_KEY" --argjson o "$IDP_OPTIONS" \
    '{name:"Apple", clientId:$c, teamId:$t, keyId:$k, privateKey:$p,
      scopes:["name","email"], providerOptions:$o}')"
else
  skip_idp "Apple" IDP_APPLE_CLIENT_ID IDP_APPLE_PRIVATE_KEY
fi

if [ "$IDP_COUNT" -eq 0 ]; then
  say "  none configured — sign-in is this instance's own accounts only"
fi

# ------------------------------------------------------- letting people in --
#
# SELF-REGISTRATION, ON (owner decision 2026-08-22, workplan 0095 T0).
#
# Granting an access request creates the organisation and an INVITATION — a
# `tenant_member` row addressed to an email with no subject on it yet. Nothing
# creates the person's account here, and nothing may: ADR-0042's third operative
# rule keeps the integration inside plain OIDC, and calling this provider's
# user-management API is exactly the coupling that would make switching provider
# a project again. So the invited person has to be able to make their own
# account, or a granted request dead-ends at a sign-in page they cannot pass.
#
# THIS IS NOT AN OPEN DOOR. An account here grants nothing on its own: every
# policy in Ownpace keys on `app.current_tenant` or `app.current_user`, and a
# subject with no `tenant_member` row sees no organisation, no migration and no
# queue — `GET /api/me` answers "none" without refusing, and the web app says so
# in a sentence. Registering gets somebody a password and an explanation.
#
# That holds while every account here is in this one organisation. Two settings
# make it so, and both are read back: the project admits its own organisation
# only (0135 T2, above), and nobody can found another (0135 T1, below).
#
# What binds them to the organisation is the email address, and ONLY when this
# provider says it verified it (`email_verified`, migration 0006). Which is why
# the two settings below travel together: self-registration without verified
# email would mean whoever types an address inherits what was granted to it.
say "allowing people to register, with a verified email"

# THE ORGANISATION MUST NOT CARRY A LOGIN POLICY OF ITS OWN.
#
# This wrote the ORG's login policy, with both verbs, because exactly one of
# them is right for an org that may or may not already have one:
#
#     PUT  /management/v1/policies/login   {allowRegister, allowUsernamePassword, allowExternalIdp}
#     POST /management/v1/policies/login   (the same three)
#
# The POST is `AddCustomLoginPolicy`. It MINTS a custom org policy out of the
# body it is handed, and a login policy has sixteen more fields than these
# three. Every one of them arrived at its proto3 default, which for the five
# `Duration` fields is ZERO. Read off the OTA instance, custom org policy
# beside the instance default it shadowed:
#
#     password_check_lifetime          0    vs   864000000000000 ns (10 days)
#     external_login_check_lifetime    0    vs    43200000000000
#     second_factor_check_lifetime     0    vs    64800000000000
#     multi_factor_check_lifetime      0    vs    43200000000000
#     mfa_init_skip_lifetime           0    vs  2592000000000000
#
# A password check valid for zero seconds is a password check that is never
# valid. Zitadel checks the password, records the moment it did, and then asks
# whether that moment plus the lifetime is still in the future — which for a
# lifetime of zero it never is, not even in the same millisecond. So the step
# it computes next is the password step again:
#
#     POST /ui/login/password  ->  200, the same login page, no error at all
#
# Nobody could sign in to that instance. Every user, both browsers, correct
# passwords — while a WRONG password still said so, because that path returns
# before the lifetime is ever consulted. Six days of looking at a stack that
# was healthy from every angle it could be asked from: the API answered, the
# projections were current, and the policy read back `allowRegister: true`
# exactly as this script had asked for it.
#
# THE PUT IS NO SAFER THAN THE POST. `UpdateCustomLoginPolicy` replaces the
# policy from the body too, so the second run re-zeroed what the first minted,
# and there was no run that could have healed it. This is the same lesson the
# domain policy 400 lines above already carries in a comment — "PUT replaces
# the policy and omitting them would reset them to false" — written next to one
# caller and not applied to the other, which is the shape of #519 and #521.
#
# AND THE SHADOW POLICY BROKE THE PROVIDER BUTTONS TOO, silently, in the other
# direction. `configure_idp` adds an IdP to the INSTANCE policy
# (`/admin/v1/policies/login/idps`), which is where it belongs. A custom ORG
# policy shadows the instance one wholesale, its IdP list included — so with
# one in place, `allowExternalIdp: true` was being set on a policy carrying no
# providers, and the button this script logs as "now offered on the sign-in
# screen" could never appear on it.
#
# So the org gets no policy of its own, and these three settings go where the
# IdPs already go. This instance serves ONE organisation — the domain-policy
# block above says so, and nothing creates a second: granting an access request
# creates an Ownpace tenant, never an org at the provider (ADR-0042's third
# operative rule forbids us the user-management API that would), and the form
# that would let a stranger found one is closed below (0135 T1) — so the
# instance policy is the only one anybody resolves.

# It follows what is actually configured, rather than being a knob of its own.
# On for a deployment with providers, off for one without — and a deployment
# that removes its last provider gets it turned back off on the next run, which
# is what "converges on the described state" means (hard rule 1).
WANT_EXTERNAL=false
[ "${IDP_COUNT:-0}" -gt 0 ] && WANT_EXTERNAL=true

# A BOOLEAN `false` IS AN ANSWER, AND `//` SWALLOWS IT.
#
# jq's `//` fires on `false` exactly as it fires on `null`, so
# `.policy.allowExternalIdp // empty` can NEVER report a genuine `false` — it
# reports "absent" instead, and the two become indistinguishable. For a flag
# whose whole job is to be true or false that is not a nuance, it is a reader
# that cannot read half its domain.
#
# It cost E2E (managed) #85, which failed the entire bring-up with
#
#     FATAL: could not set whether a sign-in provider may be offered.
#     0 provider(s) are configured, so 'External IDP allowed' should be
#     false — and it is not.
#
# on an instance where it HAD just been set to false, correctly. The refusal
# was true about what it read and wrong about the world, and it took the
# bring-up down with it — so nothing else could run either.
#
# AND ABSENT MEANS FALSE HERE, WHICH IS THE HALF THE FIRST FIX GOT WRONG.
#
# The first attempt at this mapped a missing value to "" and still refused a
# correctly-configured instance, because of what Zitadel actually puts on the
# wire. Asked on the live box, with `allowExternalIdp` genuinely off:
#
#     { "allowRegister": true, "allowUsernamePassword": true,
#       "allowExternalIdp": null }
#
# The two true flags are there and the false one is NOT. That is proto3 JSON:
# a field holding its default — `false` for a bool — is omitted from the
# response unless the server asks for defaults to be emitted. So `null` is not
# "unknown" here, it is how `false` arrives, every time, and a reader that
# treats it as unknown can no more report a false than `// empty` could.
#
# THE SAME OMISSION IS WHY A ZERO LIFETIME IS INVISIBLE. A `Duration` holding
# its default is omitted too, so the policy that locked everyone out answered
# with no `passwordCheckLifetime` field at all rather than with a nought. Every
# reader below therefore treats absent and zero as the one answer they are.
#
# So within a policy that exists, absent is false — and `// false` is exactly
# right for that, collapsing null and false onto the one answer they share.
# The empty string is kept for the case it genuinely means: no policy at all.
policy_flag() {   # <key> — reads the policy JSON on stdin
  jq -r --arg k "$1" '
    if (has("policy") | not) then ""
    else ((.policy[$k] // false) | tostring) end' 2>/dev/null || true
}

# ASK WHAT A PERSON SIGNING IN RESOLVES, NEVER WHAT WAS WRITTEN.
#
# `/management/v1/policies/login` answers with the org's own policy if it has
# one and the instance default if it has not — which is the question that
# matters, and the one this block stopped asking. The instance policy being
# right proves nothing at all while something shadows it: that is not a
# hypothetical, it is what happened.
#
# Two readers, deliberately. The PROBE runs before anything has been written
# and must survive an organisation that has no login policy of its own; the
# DECIDERS run after the writes, where a call that cannot be made is the answer.
probe_policy() { ( api GET /management/v1/policies/login ) 2>/dev/null || true; }
read_allow_register() { policy_flag allowRegister <<<"$(api GET /management/v1/policies/login)"; }
# AND WHETHER A PROVIDER BUTTON IS ALLOWED TO APPEAR AT ALL. Configuring an IdP
# and adding it to the login policy still shows nobody anything while this is
# false — a third way to have a stack that looks configured and offers nothing.
read_allow_external() { policy_flag allowExternalIdp <<<"$(api GET /management/v1/policies/login)"; }
# `isDefault` is how the answer says WHICH policy it is: true when the org
# inherits the instance's, false when it carries one of its own.
read_inherits() { policy_flag isDefault <<<"$(api GET /management/v1/policies/login)"; }
# NOT `policy_flag`, for this one: its `// false` is right for a bool and
# nonsense for a duration — "answers false for passwordCheckLifetime" is not
# a sentence a refusal should print. Absent still collapses onto the same
# answer as zero; it just says so in a word somebody can read.
read_password_life() { jq -r '.policy.passwordCheckLifetime // "unset"' <<<"$(api GET /management/v1/policies/login)" 2>/dev/null || true; }

# A DURATION IS RIGHT ONLY IF IT IS POSITIVE. protojson writes one as a string
# of seconds — "864000s" — and omits it when it is zero, so `// "0s"` is what
# collapses the two ways of being nought, and `tonumber?` refuses to guess at
# a shape it does not recognise (which then reads as zero, and writes).
positive_password_life() {   # reads a login-policy JSON on stdin
  jq -e '((.policy.passwordCheckLifetime // "0s") | sub("s$";"") | (tonumber? // 0)) > 0' \
    >/dev/null 2>&1
}

# WHAT "ALREADY RIGHT" MEANS, IN FULL. Four facts, not two: the pair this block
# is named for, plus the pair the shadow policy got wrong without saying so —
# that nothing shadows the instance policy, and that a password check lasts
# longer than no time at all. And a fifth since 2026-10-17: no second factor is
# forced, neither `forceMfa` nor `forceMfaLocalOnly` (workplan 0135 T4c; the
# owner: "Two-factor sign-in: yes. Offer, but not requireding."). Until then
# this block copied both from the instance, so a factor forced in the console
# survived every run; now a forced one is "not the described policy yet", and
# the write below puts both back to false. A probe that checked only the first two would
# look at the locked-out instance, find `allowRegister: true`, print "already
# allowed" and leave every person on the sign-in page. Converging on the
# described state (hard rule 1) means the description has to include the part
# that broke.
policy_is_right() {   # reads a login-policy JSON on stdin
  local json; json="$(cat)"
  jq -e --argjson x "$WANT_EXTERNAL" '
    .policy as $p
    | ($p != null)
      and ($p.isDefault // false)
      and ($p.allowRegister // false)
      and ($p.allowUsernamePassword // false)
      and (($p.allowExternalIdp // false) == $x)
      and (($p.forceMfa // false) | not)
      and (($p.forceMfaLocalOnly // false) | not)
  ' >/dev/null 2>&1 <<<"$json" && positive_password_life <<<"$json"
}

PROBED="$(probe_policy)"
if policy_is_right <<<"$PROBED"; then
  say "already allowed"
else
  # SAY WHAT THE PROBE SAW, before anything is reset or written. Two writes
  # follow, and a reader of the log deserves the reason for them — E2E
  # (managed) #130 died a few lines further down with nothing here to say why.
  say "the policy people resolve is not the described one yet:"
  say "  $(jq -r --argjson x "$WANT_EXTERNAL" '
      .policy as $p
      | if $p == null then "no login policy could be read"
        else "isDefault=\($p.isDefault // false) allowRegister=\($p.allowRegister // false) allowUsernamePassword=\($p.allowUsernamePassword // false) allowExternalIdp=\($p.allowExternalIdp // false) (want \($x)) forceMfa=\($p.forceMfa // false) forceMfaLocalOnly=\($p.forceMfaLocalOnly // false) (want false) passwordCheckLifetime=\($p.passwordCheckLifetime // "unset")"
        end' <<<"$PROBED" 2>/dev/null || echo "(unreadable: ${PROBED:-nothing at all})")"
  # RESET FIRST. On an instance an older version of this script has run
  # against, the custom org policy is the thing that has to go — the settings
  # below land on the instance policy, which nobody resolves while a shadow
  # sits in front of it.
  #
  # `api_try`, because an org with no policy of its own has nothing to reset
  # and the provider says so with a 4xx. A reset that did not take is not this
  # call's to report either: the read-back below asks the only question that
  # decides, which is what the org resolves NOW.
  api_try DELETE /management/v1/policies/login

  # ECHO WHAT IS THERE, OVERRIDE ONLY THE THREE, AND FORCE NO SECOND FACTOR. `UpdateLoginPolicy` replaces
  # the policy from the body, so every field omitted here is a field reset to
  # its zero — which is the whole bug this block exists to have fixed. The
  # lifetimes especially are Zitadel's own defaults and are NOT restated in
  # this repository: they are read off the instance and handed straight back,
  # so there is no second copy of them here to drift from the first.
  INSTANCE="$(api GET /admin/v1/policies/login)"
  POLICY="$(jq -c --argjson x "$WANT_EXTERNAL" '.policy | {
      allowRegister: true,
      allowUsernamePassword: true,
      allowExternalIdp: $x,
      forceMfa: false,
      forceMfaLocalOnly: false,
      passwordlessType: (.passwordlessType // "PASSWORDLESS_TYPE_NOT_ALLOWED"),
      hidePasswordReset: (.hidePasswordReset // false),
      ignoreUnknownUsernames: (.ignoreUnknownUsernames // false),
      allowDomainDiscovery: (.allowDomainDiscovery // false),
      disableLoginWithEmail: (.disableLoginWithEmail // false),
      disableLoginWithPhone: (.disableLoginWithPhone // false),
      defaultRedirectUri: (.defaultRedirectUri // ""),
      passwordCheckLifetime: .passwordCheckLifetime,
      externalLoginCheckLifetime: .externalLoginCheckLifetime,
      mfaInitSkipLifetime: .mfaInitSkipLifetime,
      secondFactorCheckLifetime: .secondFactorCheckLifetime,
      multiFactorCheckLifetime: .multiFactorCheckLifetime
    }' <<<"$INSTANCE")"

  # AND REFUSE TO SEND A ZERO. Echoing the instance back is only safe while the
  # instance is sane; if one of its lifetimes is already nought or missing,
  # writing it back is how this bug reproduces itself one level up, on the
  # policy EVERY organisation inherits. There is no right number to substitute
  # — Zitadel's defaults are Zitadel's — so this says what it found and stops
  # rather than inventing one.
  ZEROED="$(jq -r '[to_entries[] | select(.key | endswith("Lifetime"))
                    | select(((.value // "0s") | sub("s$";"") | (tonumber? // 0)) <= 0)
                    | .key] | join(", ")' <<<"$POLICY")"
  [ -z "$ZEROED" ] || die "the instance login policy has no time on it: ${ZEROED}

A check that is valid for zero seconds is a check that is never valid, and
sign-in becomes a page that reloads itself with no error on it. Nothing was
written — sending these back would put the same nought on the policy every
organisation inherits.

Read what is there with:

    curl -sS -X GET ${ISSUER}/admin/v1/policies/login \\
      -H \"Authorization: Bearer \$PAT\" | jq .policy

Zitadel's own defaults are 864000s for the password check; set them in the
console at ${ISSUER}/ui/console under Settings -> Login Behaviour, or re-run
this against an instance whose defaults have not been overwritten."

  # WRITE ONLY WHAT WOULD CHANGE. Everything in the body but the three flags
  # and the two that force a second factor is the instance's own answer handed
  # back, so the write changes something exactly when one of those five differs — and Zitadel REFUSES a write that
  # changes nothing: `PUT /admin/v1/policies/login` answers HTTP 400 "Default
  # Login Policy has not been changed". That is how E2E (managed) #130 died on
  # 2026-09-02: the organisation's own policy was the only thing wrong, the
  # reset above had already removed it, and the instance policy was right all
  # along — so the bring-up failed on a write it had no reason to send.
  SAME="$(jq -r --argjson x "$WANT_EXTERNAL" '.policy | ((.allowRegister // false) and (.allowUsernamePassword // false) and ((.allowExternalIdp // false) == $x) and ((.forceMfa // false) | not) and ((.forceMfaLocalOnly // false) | not))' <<<"$INSTANCE")"
  if [ "$SAME" = "true" ]; then
    say "the instance policy already reads that way — nothing to write; what people resolve is read back below"
  # AND IF THE PROVIDER STILL CALLS IT UNCHANGED, THAT IS AN ANSWER, NOT A
  # FAILURE: nothing was lost, and the read-backs below are what decide.
  # Anything else it refuses is printed and fatal, exactly as before.
  elif ! written="$( (api PUT /admin/v1/policies/login "$POLICY") 2>&1 )"; then
    case "$written" in
      *"has not been changed"*) say "the provider answered that the policy already reads that way — nothing was changed" ;;
      *) printf '%s\n' "$written" >&2; exit 1 ;;
    esac
  fi

  # READ BACK, AND SEPARATELY. Four settings that fail in four different ways,
  # and a person reading the log deserves to know WHICH one did not take.
  [ "$(read_allow_register)" = "true" ] \
    || die "could not allow people to register.

Granting an access request creates an invitation, not an account — ADR-0042
forbids us from creating one at the provider — so without this a granted person
reaches a sign-in page they cannot get past.

Set it by hand: the console at ${ISSUER}/ui/console, under
Settings -> Login Behaviour, tick 'Register allowed'."

  # READ ONCE, AND REPORT WHAT CAME BACK. The version of this that shipped in
  # #576 said "and it is not", which asserted a value it never showed — and
  # then sent the reader to a console switch without saying which way to move
  # it. On the 0-provider path the wanted value is OFF, so "set it by hand" was
  # an invitation to turn ON exactly the thing being refused. A remedy that can
  # be followed backwards is worse than none.
  GOT_EXTERNAL="$(read_allow_external)"
  [ "$GOT_EXTERNAL" = "$WANT_EXTERNAL" ] \
    || die "could not set whether a sign-in provider may be offered.

${IDP_COUNT:-0} provider(s) are configured, so 'External IDP allowed' should be
${WANT_EXTERNAL}. Asked just now, this instance answered: ${GOT_EXTERNAL:-(nothing at all)}

CHECK THE VALUE BEFORE CHANGING ANYTHING. If it already reads ${WANT_EXTERNAL},
the setting is right and this refusal is the bug — nothing in the console needs
touching. Read it directly with:

    curl -sS -X GET ${ISSUER}/management/v1/policies/login \\
      -H \"Authorization: Bearer \$PAT\" | jq .policy.allowExternalIdp

If it genuinely disagrees, the console at ${ISSUER}/ui/console under
Settings -> Login Behaviour holds it — and the value to leave it on is
${WANT_EXTERNAL}, which with ${IDP_COUNT:-0} provider(s) configured means the
box stays $([ "$WANT_EXTERNAL" = "true" ] && echo TICKED || echo UNTICKED)."

  # THE TWO THE SHADOW POLICY GOT WRONG WITHOUT SAYING SO. Both refusals below
  # describe a stack where every other check above has just passed and nobody
  # can sign in, so they say that outright rather than naming a setting.
  GOT_INHERITS="$(read_inherits)"
  [ "$GOT_INHERITS" = "true" ] \
    || die "the organisation still carries a login policy of its own.

It shadows the instance policy wholesale — the sign-in lifetimes, and the list
of providers this script just put buttons on. Both settings above read back
correctly and they were read off the shadow, so this is a stack that will look
configured and let nobody in.

Remove it, so the organisation inherits the instance policy:

    curl -sS -X DELETE ${ISSUER}/management/v1/policies/login \\
      -H \"Authorization: Bearer \$PAT\"

or in the console at ${ISSUER}/ui/console, under Organisation -> Login
Behaviour, 'Reset to default'. Then run this again."

  GOT_LIFE="$(read_password_life)"
  positive_password_life <<<"$(api GET /management/v1/policies/login)" \
    || die "a password check on this instance is valid for no time at all.

The policy people actually resolve answers ${GOT_LIFE:-(nothing at all)} for
passwordCheckLifetime, and a check valid for zero seconds is a check that is
never valid: the right password returns 200 to the same sign-in page, with no
error on it, for everybody.

Read the whole policy — the other four lifetimes fail the same way — with:

    curl -sS -X GET ${ISSUER}/management/v1/policies/login \\
      -H \"Authorization: Bearer \$PAT\" | jq .policy

The console at ${ISSUER}/ui/console under Settings -> Login Behaviour holds
them; Zitadel's own default for this one is 864000s (10 days)."

  say "allowed (providers offered: ${WANT_EXTERNAL}, password check: ${GOT_LIFE})"
fi

# ACCESS TOKENS AS JWT, above, is what makes the API's JWKS path work at all.
# The default is an opaque token, which the API cannot verify locally — it would
# have to call the provider's introspection endpoint on every request, which is
# both slower and exactly the provider-specific coupling ADR-0042 forbids.

# ------------------------------------------ who may found an organisation --
#
# NOBODY BUT WHOEVER RUNS THIS INSTANCE (workplan 0135 T1).
#
# Upstream serves `/ui/login/register/org` to anybody who can load the sign-in
# page: a form that founds an organisation of one's own. Its founder owns it,
# and an organisation's owner can make an account whose address the provider
# calls verified, with no mail sent at all. Ownpace binds a grant and an
# invitation to a verified address, so that account could take the place of
# somebody let in before they first sign in (0135 §1). The self-registration
# below stays on: it registers people in THIS organisation, and they prove their
# address by mail.
#
# The instance restriction `disallowPublicOrgRegistration` turns the form off:
# it answers 404, and a post to it 409. `managed.yml` sets it for a FRESH
# instance, which reads it once, at its first start; this sets it on one that
# already exists, and reads it back on both. The body carries this one field,
# and "undefined values don't change the current restriction", so the allowed
# languages are left as they are. protojson leaves out a `false`, so absent is
# false here, as `policy_flag` below explains for the login policy.
org_registration_closed() { jq -r '.disallowPublicOrgRegistration // false' <<<"$(api GET /admin/v1/restrictions)"; }
close_public_org_registration() {
  if [ "$(org_registration_closed)" = "true" ]; then
    say "nobody can found an organisation here but whoever runs it"
    return 0
  fi
  say "anybody who can load the sign-in page can found an organisation here: closing that"
  api PUT /admin/v1/restrictions '{"disallowPublicOrgRegistration":true}' >/dev/null
  [ "$(org_registration_closed)" = "true" ] || die "could not close public organisation registration.

The instance restriction disallowPublicOrgRegistration still reads false, so
${ISSUER}/ui/login/register/org lets anybody found an organisation of their
own, and make an account there whose address this provider calls verified.

Set it by hand with the provisioning token, and read it back:

    curl -sS -X PUT ${ISSUER}/admin/v1/restrictions -H 'Content-Type: application/json' \\
      -H \"Authorization: Bearer \$PAT\" -d '{\"disallowPublicOrgRegistration\":true}'
    curl -sS ${ISSUER}/admin/v1/restrictions -H \"Authorization: Bearer \$PAT\" \\
      | jq '.disallowPublicOrgRegistration // false'"
  say "closed: the form that founds one now answers 404"
}
close_public_org_registration

# ------------------------------------------------- the page's languages --
#
# DUTCH AND ENGLISH, AND ONLY THOSE (workplan 0135 T6, the owner's D4: the
# testers are Dutch). Upstream allows every language it has and defaults to
# English, so a visitor could be shown a sign-in page in a language nobody here
# reads. The allowed list is the instance restriction beside T1's; the default
# is the instance's own, from ZITADEL_DEFAULT_LANGUAGE in .env: nl on live, where
# the testers are, and whatever the OTA stack's .env says there. Empty keeps
# the instance's default as it is.
#
# THE DEFAULT FIRST, THEN THE LIST, and each only when it differs, because
# Zitadel refuses both the wrong way round, read in its source at v4.17.3
# (`internal/command`): a default the allowed list leaves out, and a list that
# leaves out the default. And it refuses a default set to the value it already
# has, as NotChanged, so that is never sent. The read-backs decide.
page_default_language() { jq -r '.language // empty' <<<"$(api GET /admin/v1/languages/default)"; }
page_allowed_languages() { jq -c '(.allowedLanguages // []) | sort' <<<"$(api GET /admin/v1/restrictions)"; }
set_page_languages() {
  local want_default="$1" current
  case "$want_default" in
    ''|nl|en) ;;
    *) die "ZITADEL_DEFAULT_LANGUAGE is '${want_default}', and the sign-in page offers Dutch and English
only (workplan 0135 T6). Set it to nl or en in ${ENV_FILE}, or leave it empty to keep
the instance's own default." ;;
  esac
  current="$(page_default_language)"
  if [ -n "$want_default" ] && [ "$current" != "$want_default" ]; then
    say "the sign-in page's default language: ${current:-unset}, becoming ${want_default}"
    api PUT "/admin/v1/languages/default/${want_default}" >/dev/null
  elif [ -z "$want_default" ] && [ "$current" != "nl" ] && [ "$current" != "en" ]; then
    die "the sign-in page's default language is '${current:-unset}', which Dutch and English
leave out, so the allowed list cannot be written. Set ZITADEL_DEFAULT_LANGUAGE to nl or en
in ${ENV_FILE}, and run this again."
  fi
  if [ "$(page_allowed_languages)" != '["en","nl"]' ]; then
    say "the sign-in page offers every language upstream has: allowing Dutch and English only"
    api PUT /admin/v1/restrictions '{"allowedLanguages":{"list":["nl","en"]}}' >/dev/null
  fi
  [ "$(page_allowed_languages)" = '["en","nl"]' ] || die "could not limit the sign-in page to Dutch and English.

The instance restriction allowedLanguages reads $(page_allowed_languages), not [\"en\",\"nl\"].
Read it with:

    curl -sS ${ISSUER}/admin/v1/restrictions -H \"Authorization: Bearer \$PAT\" | jq .allowedLanguages"
  PAGE_DEFAULT_LANGUAGE="$(page_default_language)"
  if [ -n "$want_default" ] && [ "$PAGE_DEFAULT_LANGUAGE" != "$want_default" ]; then
    die "could not make ${want_default} the sign-in page's default language: it reads '${PAGE_DEFAULT_LANGUAGE:-unset}'.
Read it with:

    curl -sS ${ISSUER}/admin/v1/languages/default -H \"Authorization: Bearer \$PAT\""
  fi
  say "the sign-in page speaks Dutch and English, ${PAGE_DEFAULT_LANGUAGE} by default"
}
set_page_languages "$(read_env ZITADEL_DEFAULT_LANGUAGE '')"

# ------------------------------------- the notice on the registration page --
#
# THE PRIVACY POLICY AND THE TERMS, BEFORE A PASSWORD IS TYPED (workplan 0135
# T5, for 0139 T4). A tester's account is made on this provider's registration
# page: a name, an address and a password, kept by a service we run (privacy
# §4.4). Upstream's instance privacy policy ships with no terms link and no
# privacy link (`DefaultInstance.PrivacyPolicy` in `cmd/defaults.yaml` at
# v4.19.2), so that page collected all three with no notice. With either link
# set, its footer shows the links and the registration form asks to accept
# them. That acceptance is the notice, not 0139 T3's record, which the app
# keeps with the version and the time.
#
# ONE ADDRESS, THE WEB BUILD'S. The links are made from VITE_LEGAL_SITE_URL in
# .env, the key the web app's links (apps/web/src/services/legal-links.ts) and
# the api's mails (LEGAL_SITE_URL) are made from, by the same rule: empty is
# the production site, a trailing slash is dropped, and anything but an http(s)
# origin stops the run before anything is written. There is no value that
# leaves the page without them: asked how the links behave before the texts
# are published, the owner chose "Always shown" (2026-10-03), because testers
# arrive only after publication. On the OTA stack they point at its test site.
#
# IN DUTCH, BECAUSE ZITADEL KEEPS ONE LINK PER INSTANCE. Login v1 can fill a
# `{{.Lang}}` in the link with the page's language (`setLinksOnBaseData` in
# upstream's `renderer.go`), but the site's two languages share no pattern it
# could fill: English at the root, Dutch under nl/, and the Dutch terms named
# voorwaarden.html. The testers are Dutch (0135 D4; live's page defaults to
# nl), so the links are the Dutch pages, which carry a switch to the English
# ones. The file names are the site build's (`files` in site/copy.mjs, the
# web's LEGAL_FILES.nl), never this script's own:
# scripts/a-notice-before-a-password.unit.test.ts holds them to LEGAL_FILES,
# and a-policy-link-that-answers holds LEGAL_FILES to what the build writes.
#
# THE WHOLE POLICY IS WRITTEN, THE REST COPIED BACK. The update replaces all
# seven fields (`UpdatePrivacyPolicyToDomain` at v4.19.2: a field left out is
# a field emptied), so the five it does not set go back as they were read. It
# is written only when a link differs, because Zitadel refuses an update that
# changes nothing (Errors.Instance.PrivacyPolicy.NotChanged). Then it is read
# back twice: the instance's policy, and what the project's organisation
# shows, because an organisation's own policy stands in front of the
# instance's on its pages. A fresh instance has both links from its first
# start (managed.yml's ZITADEL_DEFAULTINSTANCE_PRIVACYPOLICY_*), for a run that
# stops before this step.
legal_site_from() {   # <VITE_LEGAL_SITE_URL's value> — the site's origin, as the web build makes it
  local v="$1" scheme host port
  v="${v#"${v%%[![:space:]]*}"}"
  v="${v%"${v##*[![:space:]]}"}"
  if [ -z "$v" ]; then
    printf '%s' 'https://www.ownpace.eu'
    return 0
  fi
  if ! [[ "$v" =~ ^([A-Za-z][A-Za-z0-9+.-]*)://([A-Za-z0-9.-]+)(:([0-9]+))?/?$ ]]; then
    die "VITE_LEGAL_SITE_URL is '${v}', which is not a site's origin alone, so the sign-in page
cannot link the legal texts from it, and the web build refuses it too. Set it to the
origin alone in ${ENV_FILE}, such as https://www.ownpace.eu, or leave it empty for that one."
  fi
  scheme="$(tr '[:upper:]' '[:lower:]' <<<"${BASH_REMATCH[1]}")"
  host="$(tr '[:upper:]' '[:lower:]' <<<"${BASH_REMATCH[2]}")"
  port="${BASH_REMATCH[4]}"
  case "$scheme" in
    https|http) ;;
    *) die "VITE_LEGAL_SITE_URL is '${v}', which is not an http(s) address, so the sign-in page
cannot link the legal texts from it, and the web build refuses it too. Set it to the
origin alone in ${ENV_FILE}, such as https://www.ownpace.eu, or leave it empty for that one." ;;
  esac
  if [ "${scheme}:${port}" = "https:443" ] || [ "${scheme}:${port}" = "http:80" ]; then port=""; fi
  printf '%s://%s%s' "$scheme" "$host" "${port:+:${port}}"
}
sign_in_page_link() {   # <privacy|terms> <site origin> — the Dutch page, by the site build's file name
  case "$1" in
    privacy) printf '%s/nl/privacy.html' "$2" ;;
    terms) printf '%s/nl/voorwaarden.html' "$2" ;;
    *) die "sign_in_page_link: no page '${1}'" ;;
  esac
}
sign_in_notice_read() {   # <instance|organisation> — the two links that policy shows
  local path=/admin/v1/policies/privacy
  [ "$1" = organisation ] && path=/management/v1/policies/privacy
  jq -c '{tosLink: (.policy.tosLink // ""), privacyLink: (.policy.privacyLink // "")}' <<<"$(api GET "$path")"
}
set_sign_in_notice() {   # <site origin>
  local site="$1" privacy terms want current shown
  privacy="$(sign_in_page_link privacy "$site")"
  terms="$(sign_in_page_link terms "$site")"
  want="$(jq -nc --arg t "$terms" --arg p "$privacy" '{tosLink: $t, privacyLink: $p}')"
  current="$(api GET /admin/v1/policies/privacy)"
  if [ "$(jq -c '{tosLink: (.policy.tosLink // ""), privacyLink: (.policy.privacyLink // "")}' <<<"$current")" != "$want" ]; then
    say "the sign-in page links $(jq -r '.policy.privacyLink // "no privacy policy"' <<<"$current"): linking ours, in Dutch"
    api PUT /admin/v1/policies/privacy "$(jq -c --argjson w "$want" '(.policy // {}) | $w + {
        helpLink: (.helpLink // ""), supportEmail: (.supportEmail // ""), docsLink: (.docsLink // ""),
        customLink: (.customLink // ""), customLinkText: (.customLinkText // "")}' <<<"$current")" >/dev/null
  fi
  shown="$(sign_in_notice_read instance)"
  [ "$shown" = "$want" ] || die "could not link the privacy policy and the terms on the sign-in page.

The instance's privacy policy reads ${shown}, not ${want}, so its registration page
collects a name, an address and a password with no notice. Read it with:

    curl -sS ${ISSUER}/admin/v1/policies/privacy -H \"Authorization: Bearer \$PAT\" | jq .policy"
  shown="$(sign_in_notice_read organisation)"
  [ "$shown" = "$want" ] || die "the project's organisation has its own privacy policy, which shows ${shown}.

An organisation's own policy stands in front of the instance's on its sign-in and
registration pages, so they do not show ${privacy} and ${terms}.
Read it, and put it back to the instance's, with the provisioning token:

    curl -sS ${ISSUER}/management/v1/policies/privacy -H \"Authorization: Bearer \$PAT\" | jq .policy
    curl -sS -X DELETE ${ISSUER}/management/v1/policies/privacy -H \"Authorization: Bearer \$PAT\""
  say "the sign-in and registration pages link ${privacy} and ${terms}"
}
SIGN_IN_SITE="$(legal_site_from "$(read_env VITE_LEGAL_SITE_URL '')")"
set_sign_in_notice "$SIGN_IN_SITE"

# ------------------------------------- a second factor, offered and not forced --
#
# OFFERED TO EVERYBODY, FORCED ON NOBODY (workplan 0135 T4c). The owner,
# 2026-10-17: "Two-factor sign-in: yes. Offer, but not requireding." So the
# login policy people resolve forces no second factor, neither `forceMfa` nor
# `forceMfaLocalOnly`, and allows two: an authenticator app (TOTP) and a
# security key (U2F), each a person may add from the console's own account page
# (or skip, for the instance's `mfaInitSkipLifetime`, 30 days by upstream's
# default, when the sign-in page offers one). A fresh v4.19.4 instance has
# exactly that (`cmd/defaults.yaml`: ForceMFA false, ForceMFALocalOnly not a
# key and so its zero; `instance.go` adds TOTP and U2F), and managed.yml writes
# ForceMFA false out for it. The login block above writes both flags false on
# an existing instance where it writes at all, and counts a forced one as a
# reason to write.
#
# READ BACK ON EVERY RUN, also where nothing was written, so that a factor
# forced in the console, or a second factor taken off the list, is said and
# put right or refused, rather than kept unseen. Forcing is a decision the
# owner made, so a forced one this cannot clear is a refusal; a missing factor
# is added (`POST /admin/v1/policies/login/second_factors`, admin.proto at
# v4.19.4) and read back (`…/second_factors/_search`). Other factors the
# instance allows are left as they are and named: a list is not this script's
# to shorten. The organisation inherits the instance's login policy (read
# back above as isDefault), so the instance's list is the one people get.
#
# Enrolling one is each person's own step, and for the first human and every
# operator the owner's (0135 T4a): docs/managed-bring-up.md, "A second factor
# offered, and a lock after ten wrong passwords".
SECOND_FACTORS_OFFERED=(SECOND_FACTOR_TYPE_OTP SECOND_FACTOR_TYPE_U2F)
second_factors_allowed() { jq -c '(.result // []) | sort' <<<"$(api POST /admin/v1/policies/login/second_factors/_search '{}')"; }
mfa_forced() { jq -r '.policy as $p | "forceMfa=\($p.forceMfa // false) forceMfaLocalOnly=\($p.forceMfaLocalOnly // false)"' <<<"$(api GET /management/v1/policies/login)"; }
offer_second_factor() {
  local forced allowed type
  forced="$(mfa_forced)"
  [ "$forced" = "forceMfa=false forceMfaLocalOnly=false" ] || die "the login policy people resolve forces a second factor: ${forced}.

The owner chose to offer one and to force it on nobody (workplan 0135 T4c,
2026-10-17). Both should read false. Read the policy with:

    curl -sS ${ISSUER}/management/v1/policies/login -H \"Authorization: Bearer \$PAT\" \\
      | jq '.policy | {forceMfa, forceMfaLocalOnly, isDefault}'

The console at ${ISSUER}/ui/console, under Settings -> Login Behaviour, holds
both ('Force MFA'); untick them, or run this again once the cause is clear."
  allowed="$(second_factors_allowed)"
  for type in "${SECOND_FACTORS_OFFERED[@]}"; do
    if ! jq -e --arg t "$type" 'any(.[]; . == $t)' >/dev/null <<<"$allowed"; then
      say "the sign-in page does not offer ${type} as a second factor: adding it"
      api POST /admin/v1/policies/login/second_factors "$(jq -nc --arg t "$type" '{type: $t}')" >/dev/null
    fi
  done
  allowed="$(second_factors_allowed)"
  for type in "${SECOND_FACTORS_OFFERED[@]}"; do
    jq -e --arg t "$type" 'any(.[]; . == $t)' >/dev/null <<<"$allowed" || die "could not offer ${type} as a second factor.

The instance's login policy allows ${allowed}. Read it with:

    curl -sS -X POST ${ISSUER}/admin/v1/policies/login/second_factors/_search \\
      -H 'Content-Type: application/json' -H \"Authorization: Bearer \$PAT\" -d '{}'"
  done
  say "a second factor is offered, not forced (forceMfa false, forceMfaLocalOnly false): allowed ${allowed}"
}
offer_second_factor

# --------------------------------- a lock after ten wrong passwords or codes --
#
# TEN WRONG PASSWORDS IN A ROW LOCK AN ACCOUNT (workplan 0135 T4b). Upstream's
# lockout policy locks nobody (`DefaultInstance.LockoutPolicy` in
# `cmd/defaults.yaml` at v4.19.4: MaxPasswordAttempts 0), so the public sign-in
# page let anybody guess a password for as long as they liked. The owner,
# 2026-10-17: "The lockout limit: I proposed 10 wrong passwords." The count
# starts again after a correct password or a reset. A locked account stays
# locked "until unlocked by an administrator" (admin.proto), which during the
# alpha is the owner: docs/operator-runbook.md, "A sign-in account locked by
# wrong passwords". The cost is the plan's: anybody who knows a tester's login
# name can lock that tester out by guessing. A person who signs in only through
# Google, Microsoft or another provider has no password here to lock.
#
# TEN WRONG CODES IN A ROW DO THE SAME. Upstream's limit for codes is a nought
# as well (MaxOTPAttempts), so whoever had somebody's password could try codes
# from an authenticator app without end. Zitadel counts each kind of code by
# itself, and starts again after a correct one (policy.proto). A code used a
# second time is refused and not counted (checkTOTP in user_human_otp.go).
#
# TWO NUMBERS, HERE. Not .env settings: no other policy this script writes is
# one, and the numbers are the owner's decision, not a deployment's. managed.yml
# gives a fresh instance the same (ZITADEL_DEFAULTINSTANCE_LOCKOUTPOLICY_
# MAXPASSWORDATTEMPTS and _MAXOTPATTEMPTS), and a-second-factor-for-the-keys
# holds them equal.
#
# THE WHOLE POLICY IS WRITTEN. The update (`PUT
# /admin/v1/policies/password/lockout`, the path admin.proto declares at
# v4.19.4; the read is `GET /admin/v1/policies/lockout`) replaces both of its
# fields, and a field left out is a nought. It is written only when one of the
# two differs, because Zitadel refuses an update that changes nothing. The read
# writes the numbers as strings (uint64 in protojson) and leaves a nought out,
# so absent is 0. Then it is read back twice, as the privacy policy is: the
# instance's, and what the project's organisation resolves, whose own lockout
# policy would stand in front of the instance's.
SIGN_IN_LOCKOUT_PASSWORDS=10
SIGN_IN_LOCKOUT_CODES=10
lockout_limits() {   # <instance|organisation> — "10 10": wrong passwords and wrong codes before a lock; 0 is never
  local path=/admin/v1/policies/lockout
  [ "$1" = organisation ] && path=/management/v1/policies/lockout
  jq -r '"\(.policy.maxPasswordAttempts // "0") \(.policy.maxOtpAttempts // "0")"' <<<"$(api GET "$path")"
}
set_sign_in_lockout() {   # <wrong passwords before a lock> <wrong codes before a lock>
  local passwords="$1" codes="$2" want="$1 $2" have
  have="$(lockout_limits instance)"
  if [ "$have" != "$want" ]; then
    say "an account is locked after ${have% *} wrong passwords or ${have#* } wrong codes (0 is never): locking it after ${passwords} or ${codes}"
    api PUT /admin/v1/policies/password/lockout "$(jq -nc --argjson p "$passwords" --argjson c "$codes" \
        '{maxPasswordAttempts: $p, maxOtpAttempts: $c}')" >/dev/null
  fi
  have="$(lockout_limits instance)"
  [ "$have" = "$want" ] || die "could not lock an account after ${passwords} wrong passwords or ${codes} wrong codes.

The instance's lockout policy reads ${have% *} and ${have#* } (0 is never), so the
sign-in page lets anybody guess a password, or a code, for longer. Read it with:

    curl -sS ${ISSUER}/admin/v1/policies/lockout -H \"Authorization: Bearer \$PAT\" | jq .policy"
  have="$(lockout_limits organisation)"
  [ "$have" = "$want" ] || die "the project's organisation has its own lockout policy, which locks after ${have% *} wrong passwords or ${have#* } wrong codes (0 is never).

An organisation's own policy stands in front of the instance's for its people.
Read it, and put it back to the instance's, with the provisioning token:

    curl -sS ${ISSUER}/management/v1/policies/lockout -H \"Authorization: Bearer \$PAT\" | jq .policy
    curl -sS -X DELETE ${ISSUER}/management/v1/policies/lockout -H \"Authorization: Bearer \$PAT\""
  say "an account is locked after ${passwords} wrong passwords or ${codes} wrong codes in a row, until an operator unlocks it"
}
set_sign_in_lockout "$SIGN_IN_LOCKOUT_PASSWORDS" "$SIGN_IN_LOCKOUT_CODES"

# ---------------------------------------------------- the organisation's name --
#
# OWNPACE ON LIVE (workplan 0135 T6 and open question 8; the owner,
# 2026-10-17: "The sign-in organisation name on live: "Ownpace": yes").
# Upstream names the first organisation ZITADEL, and the console and the
# sign-in page show it. A fresh instance takes the name from
# ZITADEL_FIRSTINSTANCE_ORG_NAME, which managed.yml fills from ZITADEL_ORG_NAME
# (ZITADEL when that is empty); stand-up-live.sh writes Ownpace there on live
# before the provider's first start. This renames one that already stands.
#
# WHICH NAME. ZITADEL_ORG_NAME in .env, on any stack. Empty on live is Ownpace
# (LIVE_ORG_NAME, stack-kind.sh). Empty anywhere else keeps the name as it is:
# the OTA stack's is not part of the owner's answer, which open question 8
# still asks.
#
# WHAT A RENAME CHANGES, read in `ChangeOrg` and `changeDefaultDomain`
# (`internal/command` at v4.19.4). The organisation keeps its id, so nothing
# that names it by id moves: the project's check (0135 T2), the token's
# organisation, idp-strays.sh. Its generated domain follows the name — the
# domain is made from the name and the domain this script calls by, the issuer's
# host — so `zitadel.<host>` becomes `ownpace.<host>`, primary as before, and the
# old one is removed. A login name made from a user name carries that domain:
# the first human's changes from owner@zitadel.<host> to owner@ownpace.<host>,
# which the summary below prints, read from the instance after this. A person
# who signs in with their email address, as every tester does, is unaffected.
#
# Written only when it differs, because Zitadel refuses a rename to the name it
# already has (Errors.Org.NotChanged), then read back.
wanted_organisation_name() {
  local name
  name="$(read_env ZITADEL_ORG_NAME '')"
  if [ -z "$name" ] && stack_is_live "$ENV_FILE"; then name="$LIVE_ORG_NAME"; fi
  printf '%s' "$name"
}
organisation_name() { jq -r '.org.name // empty' <<<"$(api GET /management/v1/orgs/me)"; }
name_the_organisation() {   # <name, empty: keep the one it has>
  local want="$1" have
  have="$(organisation_name)"
  [ -n "$have" ] || die "the provider named no organisation for the provisioning token (GET /management/v1/orgs/me)"
  if [ -z "$want" ]; then
    say "the organisation is named ${have}; ZITADEL_ORG_NAME is empty here, so it is kept"
    ORG_NAME_SAID="${have} (kept: ZITADEL_ORG_NAME is empty)"
    return 0
  fi
  if [ "$have" != "$want" ]; then
    say "the organisation is named ${have}: renaming it ${want}"
    api PUT /management/v1/orgs/me "$(jq -nc --arg n "$want" '{name: $n}')" >/dev/null
  fi
  have="$(organisation_name)"
  [ "$have" = "$want" ] || die "could not name the organisation ${want}: it reads '${have}'.

Read it with:

    curl -sS ${ISSUER}/management/v1/orgs/me -H \"Authorization: Bearer \$PAT\" | jq '.org | {name, primaryDomain}'"
  say "the organisation is named ${want}"
  ORG_NAME_SAID="$want"
}
name_the_organisation "$(wanted_organisation_name)"

# ------------------------------------------------- the mails a tester gets --
#
# IN OWNPACE'S WORDS, IN DUTCH AND ENGLISH (workplan 0135 T6, its mails).
# Upstream's say "Initialize User", "Verify email" and "Reset password", name no
# service and give nobody to write to, so a tester who did not expect one cannot
# tell it from phishing. Ours name Ownpace, say what the account is for, and
# name the address to write to. The texts are kept in sign-in-mails.json beside
# this script, not only in the console, and written here on every run, for
# each language and mail, with `PUT /admin/v1/text/message/{type}/{language}`
# (admin.proto at v4.19.4). The language a mail goes out in is the person's own,
# which the registration page takes from the page's language above.
#
# THREE MAILS, WHERE 0135 §3 NAMED TWO. A tester who registers on the login v1
# page with a password gets the init mail, not the verify-email one: the page
# calls `AddUserHuman` with allowInitMail, and `shouldAddInitCode` is true for
# an address not yet verified (`internal/command` at v4.19.4; the proto says it
# is sent "when a user is created and has either no password or a non-verified
# email address"). So the init mail is the verification a tester gets first;
# verifyemail follows a changed address, passwordreset a forgotten password.
#
# AND TWO MORE (2026-10-16). password_change: Zitadel tells a person their
# password was changed after every new one, a reset included, because the
# instance's notification policy has passwordChange on (`cmd/defaults.yaml` at
# v4.19.4), and nothing here turns it off. Its button opens the provider's own
# sign-in. passwordless_registration: a tester signed in to the provider's
# console, on the same public origin, can mail themselves a link to add a
# passkey on another device (`POST /auth/v1/users/me/passwordless/_send_link`),
# because the login policy allows passkeys (upstream's default, echoed above).
# The console is also where an address is changed, which sends verifyemail.
# Neither has a code: admin.proto lists every variable but Code for both.
#
# THE FIVE MAILS LEFT IN UPSTREAM'S WORDS, because a tester never gets one.
# admin.proto at v4.19.4 has ten mail texts; each of these is named with why:
# verifyphone: SMS is not configured, so no SMS text is sent.
# verifysmsotp: SMS is not configured, and an SMS code is not a second factor
#   the login policy offers.
# verifyemailotp: an email code is not a second factor the login policy offers
#   (upstream's default is TOTP and U2F, and this script leaves it), so neither
#   the sign-in page nor the console lets a tester choose it.
# domainclaimed: sent only when an organisation verifies a domain, which this
#   stack never does.
# invite_user: sent only for an invite code made through the provider's API,
#   and Ownpace's invitations are its own mails.
#
# ZITADEL'S VARIABLES, AS ZITADEL SPELLS THEM. Each text but password_change's
# and passwordless_registration's carries {{.Code}}, and the link is the mail's
# button: upstream's template points the button at the URL, which is not a
# variable the text has. {support} is ours, filled here.
#
# THE ADDRESS IS THE DEPLOYMENT'S: VITE_SUPPORT_EMAIL, the one the web's pages
# before sign-in show. The web shows nothing when it is empty; a mail cannot
# leave a tester with nobody to write to, so empty is the service's public
# support address, the site's own SUPPORT_EMAIL (site/prices.mjs), which
# scripts/a-sign-in-page-in-our-own-words.unit.test.ts holds this to. Anything
# that is not one address (SUPPORT_ADDRESS_SHAPE, stack-kind.sh) stops the run
# before anything is written: a mail would carry it to every tester, and a {{
# in it would be read as a variable. On live, stand-up-live.sh and
# deploy-live.sh refuse it empty or not one address before then
# (live_support_address): the web shows nobody to write to when it is empty.
#
# WRITTEN WHOLE, WHEN IT DIFFERS, AND READ BACK. A field left out of the write
# is a field removed (`setDefaultMessageText` at v4.19.4), so all seven go every
# time; an unchanged write records nothing, and it is not sent. The read is a
# projection Zitadel does not bring up to date before it answers, so it is
# asked again for a few seconds before a write is called one that did not take.
#
# NEVER FATAL, by the rule the SMTP update above follows. A mail in upstream's
# words is no reason to leave a stack without its app: a refused or untaken
# write is said, the run goes on, and the summary names the mails it left.
SIGN_IN_MAILS="${SCRIPT_DIR}/sign-in-mails.json"
SIGN_IN_MAIL_TYPES=(init verifyemail passwordreset password_change passwordless_registration)
sign_in_mail_support() {   # <VITE_SUPPORT_EMAIL's value> — the address the mails name
  local v="$1" shape="$SUPPORT_ADDRESS_SHAPE"   # one address (stack-kind.sh)
  v="${v#"${v%%[![:space:]]*}"}"
  v="${v%"${v##*[![:space:]]}"}"
  if [ -z "$v" ]; then
    printf '%s' 'support@ownpace.eu'
    return 0
  fi
  [[ "$v" =~ $shape ]] || die "VITE_SUPPORT_EMAIL is '${v}', which is not one address, so the sign-up and
password mails cannot name it as the address to write to. Set it to one address in
${ENV_FILE}, such as support@ownpace.eu, or leave it empty for that one."
  printf '%s' "$v"
}
sign_in_mail_wanted() {   # <language> <type> <support address> — the seven fields to write, from the file
  jq -ce --arg l "$1" --arg t "$2" --arg s "$3" '
    (.[$l][$t] // {}) as $m
    | reduce ("title", "preHeader", "subject", "greeting", "text", "buttonText", "footerText") as $k
        ({}; . + {($k): (($m[$k] // "") | gsub("\\{support\\}"; $s))})
    | select(all(.[]; length > 0) and ($t == "password_change" or $t == "passwordless_registration"
          or (.text | contains("{{.Code}}"))))' "$SIGN_IN_MAILS"
}
sign_in_mail_read() {   # <language> <type> — the seven fields the instance holds, or why it cannot say
  # `api`'s STDERR APART FROM ITS ANSWER, never `2>&1`. This read wants die's
  # words when it fails, and merged, it also took the line a read that rode out
  # a 502 or a dropped connection writes there (rule 1 on `curl_read_retrying`):
  # that line stood in front of the JSON, jq refused it, and a mail that WAS
  # read was said to be one that could not be. What came before the FATAL goes
  # to the log, as it does at every other call site; the FATAL is the reason.
  local out err
  err="$(mktemp)"
  out="$( ( api GET "/admin/v1/text/message/${2}/${1}" ) 2>"$err" )" || {
    sed '/^\[setup-zitadel\] FATAL: /,$d' "$err" >&2
    sed -n '/^\[setup-zitadel\] FATAL: /,$p' "$err"
    rm -f "$err"; return 1
  }
  cat "$err" >&2; rm -f "$err"
  jq -ce '(.customText // {}) as $c
    | reduce ("title", "preHeader", "subject", "greeting", "text", "buttonText", "footerText") as $k
        ({}; . + {($k): ($c[$k] // "")})' <<<"$out" 2>/dev/null || { printf '%s' "$out"; return 1; }
}
set_sign_in_mails() {   # <support address> — sets SIGN_IN_MAILS_SAID for the summary
  local support="$1" lang type want shown out _ left=""
  for lang in nl en; do
    for type in "${SIGN_IN_MAIL_TYPES[@]}"; do
      sign_in_mail_wanted "$lang" "$type" "$support" >/dev/null || die "${SIGN_IN_MAILS} has no whole ${type} mail in ${lang}:
each needs title, preHeader, subject, greeting, text, buttonText and footerText, none
empty, and, but for password_change and passwordless_registration, a text with
{{.Code}} in it. Nothing has been written."
    done
  done
  for lang in nl en; do
    for type in "${SIGN_IN_MAIL_TYPES[@]}"; do
      want="$(sign_in_mail_wanted "$lang" "$type" "$support")"
      if ! shown="$(sign_in_mail_read "$lang" "$type")"; then
        say "  could not read the ${type} mail in ${lang}, so it is left as it is:"
        say "  ${shown}"
        left+=" ${type}/${lang}"
        continue
      fi
      [ "$shown" = "$want" ] && continue
      say "the ${type} mail in ${lang} is not in Ownpace's words: writing it"
      if ! out="$( ( api PUT "/admin/v1/text/message/${type}/${lang}" "$want" >/dev/null ) 2>&1 )"; then
        say "  the provider REFUSED it, so that mail keeps the words it had:"
        say "  ${out}"
        left+=" ${type}/${lang}"
        continue
      fi
      for _ in 1 2 3 4 5; do
        shown="$(sign_in_mail_read "$lang" "$type")" || true
        [ "$shown" = "$want" ] && break
        sleep 1
      done
      if [ "$shown" != "$want" ]; then
        say "  the provider accepted it and still reads other words. Read it with:"
        say "    curl -sS ${ISSUER}/admin/v1/text/message/${type}/${lang} -H \"Authorization: Bearer \$PAT\" | jq .customText"
        left+=" ${type}/${lang}"
      fi
    done
  done
  if [ -z "$left" ]; then
    SIGN_IN_MAILS_SAID="nl, en; they name ${support}"
    say "the sign-up, address, password and passkey mails speak Dutch and English, in Ownpace's words, and name ${support}"
  else
    SIGN_IN_MAILS_SAID="NOT all set:${left} keep upstream's words (see above)"
    say "these mails keep upstream's words:${left}. The bring-up goes on; run this again once the provider takes them"
  fi
}
# An assignment, so that the refusal above stops the run: a command
# substitution inside an argument is not one set -e looks at.
SIGN_IN_MAIL_SUPPORT="$(sign_in_mail_support "$(read_env VITE_SUPPORT_EMAIL '')")"
set_sign_in_mails "$SIGN_IN_MAIL_SUPPORT"

# ---------------------------------------------- how many organisations here --
#
# ONE, AND COUNTED ON EVERY RUN (workplan 0135 T3), after the two settings
# above. It warns and does not refuse, and gives the number only; the two
# functions, and why, are above the credential's clock, where
# --count-organisations stops.
ORG_COUNT="$(count_organisations)"
say_organisation_count "$ORG_COUNT"

# ------------------------------------------------------------------- writing --

say "writing the configuration into .env"
# THE CONSOLE PATH IS COMPOSED HERE AND NOWHERE ELSE.
#
# The support screen links an operator through to a person's account at the
# provider, because the account-level work — a password nobody can reset, a
# second factor lost with a phone — is the provider's and never Ownpace's
# (ADR-0042). The obvious way to build that link is `${issuer}` plus the path,
# in the screen. It would work, and it is exactly the decay ADR-0042's third
# rule exists to stop: an admin console is not an OIDC concept and no two
# providers spell it the same way.
#
#     Zitadel    /ui/console/users/<sub>
#     Keycloak   /admin/master/console/#/<realm>/users/<sub>/settings
#     Authentik  /if/admin/#/identity/users/<sub>
#
# `no-issuer-lock-in.unit.test.ts` now refuses all three shapes in shipped
# source. THIS file is where they belong — a deployment has to name what it
# deploys, and that guard does not scan the compose file, this script, or the
# docs, for exactly that reason. Switching provider stays what the owner made
# the condition of accepting one: variables and a rebuild.
#
# `{sub}` is substituted by the web app. The route is Zitadel's own
# `users/:id` (console routing, v4), the same one `users/me` sits beside.
#
# IDP_UPSTREAM_CALLBACK_URL is the same address this script prints under
# "register at each upstream" — where Google, Microsoft and GitHub return the
# browser during a social sign-in. Written here so the app's Redirect URIs
# page can SHOW it without composing a Zitadel path in shipped source (the
# lock-in guard refuses that, correctly). Apple wants the `/form` variant;
# the printed list carries both.
"$UPSERT" "$ENV_FILE" \
  "JWT_ISSUER=${ISSUER}" \
  "JWT_AUDIENCE=${PROJECT_ID}" \
  "VITE_OIDC_ISSUER=${ISSUER}" \
  "VITE_OIDC_CLIENT_ID=${CLIENT_ID}" \
  "VITE_IDP_CONSOLE_USER_URL=${ISSUER}/ui/console/users/{sub}" \
  "IDP_UPSTREAM_CALLBACK_URL=${ISSUER}/ui/login/login/externalidp/callback"

# THE LOGIN NAME IS USER@ORGANISATION-DOMAIN, not user@instance. Zitadel
# generates the first organisation's primary domain from its NAME (the default
# organisation "ZITADEL" becomes zitadel.<external domain>), and that is what a
# person types on the sign-in screen. This printed owner@${IDP_DOMAIN} until
# 2026-09-02, and the owner's first attempt answered "is not known". Read the
# real one from the instance; fall back to the old form only if it cannot be
# read, and say so rather than print a guess as a fact.
# The setup service user lives in that first organisation, so /orgs/me with
# its token IS the owner's organisation. Read first, then parse — a `$(api |
# jq)` pipeline would abort on pipefail alone, and this is a summary line, not
# a gate: a failure here prints the fallback, it does not fail the run.
org_me="$(api GET /management/v1/orgs/me 2>/dev/null || true)"
ORG_DOMAIN="$(jq -r '.org.primaryDomain // empty' <<<"$org_me" 2>/dev/null || true)"
if [ -z "$ORG_DOMAIN" ]; then
  ORG_DOMAIN="${IDP_DOMAIN}   (could not read the organisation's domain — check Organisation -> Domains in the console)"
fi

cat <<EOF

[setup-zitadel] done.

  issuer     ${ISSUER}
  audience   ${PROJECT_ID}
  client     ${CLIENT_ID}
  console    ${ISSUER}/ui/console
  organisations ${ORG_COUNT} (one is right: workplan 0135 T3)
  languages  nl, en; ${PAGE_DEFAULT_LANGUAGE} by default (ZITADEL_DEFAULT_LANGUAGE)
  notice     $(sign_in_page_link privacy "$SIGN_IN_SITE")
             $(sign_in_page_link terms "$SIGN_IN_SITE")
             (the Dutch pages, on the site VITE_LEGAL_SITE_URL names)
  mails      ${SIGN_IN_MAILS_SAID}
             (sign-up, address, password reset and changed, passkey link, from sign-in-mails.json)
  sign-in    a second factor offered, not forced: an authenticator app (TOTP) or a security key (U2F)
             locked after ${SIGN_IN_LOCKOUT_PASSWORDS} wrong passwords or ${SIGN_IN_LOCKOUT_CODES} wrong codes, until an operator unlocks it
  organisation ${ORG_NAME_SAID}
  first user $(read_env ZITADEL_ADMIN_USERNAME owner)@${ORG_DOMAIN}
             (the login name carries the ORGANISATION's domain, not the issuer's)
             password is ZITADEL_ADMIN_PASSWORD in .env, and must be changed
             on first sign-in

The API picks the issuer up on restart, and prefers it over JWT_SECRET from
that moment on:

  docker compose -f deploy/compose/managed.yml up -d --force-recreate api

The web app bakes VITE_OIDC_* in at BUILD time, so it needs rebuilding, by
name: up --build would rebuild the databases' image too, which can restart them:

  docker compose -f deploy/compose/managed.yml build web
  docker compose -f deploy/compose/managed.yml up -d web

EOF

# ------------------------------------------------------------ REPROVISIONING --
#
# The provisioning token is written on FIRST INIT, and every later run of this
# script rotates it before it expires ("the credential's clock" above) — a
# stack the gate visits at least every few days renews itself. If this script
# says it cannot find one, or the 401 above named an expiry the gate slept
# through, the instance is initialised and the token is gone or stale. Two
# honest ways forward:
#
#   Keep the instance. Sign in at ${ISSUER}/ui/console as the first user, and
#   read the client id from the Ownpace project's application. Then:
#     ./deploy/compose/env-upsert.sh deploy/compose/.env \
#        JWT_ISSUER=... JWT_AUDIENCE=... VITE_OIDC_CLIENT_ID=...
#
#   Start over, which DESTROYS every account it holds. THE DATABASE AND THE
#   VOLUME GO TOGETHER, and doing half of it is what produces the refusal you
#   are probably reading: the token is written at FIRST INIT only, so a cleared
#   database with a kept volume leaves a token for an instance that is gone,
#   and a kept database with a cleared volume leaves no token at all.
#
#     docker compose -f deploy/compose/managed.yml rm -sf zitadel
#     docker compose -f deploy/compose/managed.yml exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS zitadel WITH (FORCE)"'
#     docker volume rm <project>_zitadel_machinekey
#     ./deploy/compose/bootstrap-managed.sh --only app
#
#   <project> is the compose project of the checkout this runs in:
#   COMPOSE_PROJECT_NAME in deploy/compose/.env, or managed.yml's `name:` when
#   that is unset (workplan 0132 T1). The refusals above print this recipe with
#   it filled in.
#
#   THE LAST LINE IS NOT `setup-zitadel.sh`, AND THAT IS THE WHOLE POINT OF IT.
#   A volume Docker has just recreated is owned by root, and this provider's
#   image declares a USER — `ghcr.io/zitadel/zitadel` runs as uid 1000. First
#   init therefore cannot write its own token:
#
#     migration failed  name=03_default_instance
#       err.parent="open /machinekey/pat.txt: permission denied"
#
#   `bootstrap-managed.sh`'s phase_app calls prepare_machinekey_volume, which
#   reads the image's own Config.User, resolves a name to a uid through the
#   image's passwd, and chowns the volume before anything starts. Nothing else
#   in this repository does that, so a recipe ending at setup-zitadel.sh cannot
#   succeed on the volume it just told you to delete.
#
#   WORSE, IT FAILS TWICE AND ONLY THE SECOND ONE IS VISIBLE. Init registers the
#   instance domain, hits the permission error, and exits saying `setup failed,
#   skipping cleanup` — leaving the domain behind. `restart: unless-stopped`
#   then brings the container back, and every attempt after the first reports
#
#     Errors.Instance.Domain.AlreadyExists
#     Key (instance_id, unique_type, unique_field)=(, instance_domain, …)
#
#   which is its own leftover, not a cause. The first attempt is at the HEAD of
#   `docker compose logs zitadel`, not the tail. Found 2026-09-01, by running
#   this very block.
#
#   The `zitadel` ROLE can stay — setup reuses it with the unchanged
#   ZITADEL_DB_PASSWORD. Only reasonable before there are real customers in it.
