#!/bin/bash
set -euo pipefail

# Stand up a real, working Stalwart v1.2.2 for local dev / e2e (workplan 0010 T5 and
# friends — the self-host restart-resume idempotency gate needs a real IMAP+JMAP source
# and target). This is the ONE canonical way to do that in this repo; do not re-invent a
# second path (see docs/stalwart-integration-fix.md, "DO NOT deviate").
#
# Two-phase startup is REQUIRED by Stalwart itself, not a convenience choice — provisioning
# (recovery mode) and serving (normal mode) cannot share one process: recovery mode exposes
# only the management API (mail listeners suspended), and normal mode auto-starts listeners
# for whatever accounts already exist in the datastore. This script does both phases against
# one named Docker volume, then leaves a normal-mode container running.
#
# Idempotent: safe to re-run against an already-provisioned volume — account provisioning
# uses upsert semantics, so re-running phase 1 just re-applies the same accounts.
#
# A VOLUME A v0.16 STALWART MADE IS REFUSED. v1.0 has a new database layout, and upstream
# upgrades none in place (its CHANGELOG at 1.0.0: data is moved with its migration tool).
# v1.2.2, as v1.1.1 and v1.2.0, stops at start with "The data store was created by a Stalwart version prior to
# 1.0 ... and cannot be opened by this version" (crates/common/src/manager/schema.rs), so
# phase 1 below reports "never came up" with that line in the logs it prints. The volume
# holds fixtures only: remove it (`docker volume rm "$VOLUME"`) and run this again. Not so the
# OTA demo's: that stack's database still counts what was copied into it, so its volume goes
# with the demo mail migration's rows, once, by deploy/compose/reset-demo-mail.sh
# (docs/stalwart-integration-fix.md, "Moving the pin").
#
# Uses ONLY the official image (no custom build — docs/stalwart-integration-fix.md's own
# "Verified Image" finding: a custom image provided no benefit over the official one): v1.2.2's
# Alpine build since 2026-11-30 (v1.2.0's from 2026-11-23), by its tag and the digest of its
# index (ADR-0022's updates of those dates, on the owner's word). It has v1.1.1's entrypoint,
# user (uid and gid 2000), paths and healthcheck, on Alpine 3.24 instead of Debian 13: no krb5,
# and zlib 1.3.2-r1, where v1.1.1's Debian build lacked Debian's fixes for both. v1.2.2 keeps
# v1.1.1's database schema (version 7) and migrates nothing, so a volume v1.1.1 or v1.2.0 wrote
# opens as it was, and its BusyBox has the `sh`, `echo` and `chmod` the config step below runs.
#
# Requires: docker, curl, and stalwart-cli on PATH (or STALWART_CLI_PATH set). Install the
# release CI runs (docs/stalwart-integration-fix.md, "Provisioning"), by its own installer:
#   curl --proto '=https' --tlsv1.2 -LsSf \
#     https://github.com/stalwartlabs/cli/releases/download/v1.0.14/stalwart-cli-installer.sh | sh
#
# Also joins `ownpace_dev-network` (the fixed-name network deploy/compose/dev.yml declares
# for postgres/nextcloud) under the network alias "stalwart", creating it first if it doesn't
# exist yet. This is what makes the confirmed Docker-outside-of-Docker fix work (see
# docs/stalwart-integration-fix.md, "Running from inside a sandboxed agent container"): a
# sandboxed agent joins that same network and reaches this container at `stalwart:8080` /
# `stalwart:993` directly, without published host ports or `host.docker.internal` at all.
#
# Env overrides (all optional):
#   STALWART_CONTAINER          container name (default ownpace-dev-stalwart)
#   STALWART_VOLUME             data volume name (default ownpace-dev-stalwart-data)
#   STALWART_CONFIG_VOLUME      config volume name (default ownpace-dev-stalwart-config)
#   STALWART_NETWORK            shared network to join (default ownpace_dev-network)
#   STALWART_JMAP_PORT          host port for JMAP/management (default 18080)
#   STALWART_IMAPS_PORT         host port for IMAPS (default 1993)
#   STALWART_BIND               host address both ports are published on (default
#                                127.0.0.1). Loopback, because the accounts below and
#                                their passwords are in this repository (workplan 0132
#                                T3). Containers on $NETWORK reach it by name and need
#                                no published port; set a mesh address here only to
#                                reach it from another machine on that mesh. Never
#                                0.0.0.0 on a machine with a public name.
#   STALWART_RECOVERY_PASSWORD  recovery-mode admin password (default provision_password)
#   STALWART_SOURCE_PASSWORD    source@dev.local's password (default source_password)
#   STALWART_TARGET_PASSWORD    target@dev.local's password (default target_password)
#                                The defaults are a developer's. E2E (self-hosted) and the
#                                OTA stack's nightly give their run's own (workplan 0163,
#                                2026-11-23). On a Stalwart whose data volume is kept, the
#                                upsert below sets the account's password to the one given,
#                                so the one before it stops working.
#   STALWART_CLI_URL            URL stalwart-cli itself connects to for provisioning
#                                (default: the published JMAP port, on the address it is
#                                published on, 127.0.0.1 unless STALWART_BIND says
#                                otherwise). Override to http://stalwart:8080 if the caller is a
#                                Docker-outside-of-Docker sandbox that has joined $NETWORK —
#                                see docs/stalwart-integration-fix.md's DooD section. Only
#                                affects stalwart-cli; the readiness check below always goes
#                                through `docker exec`, so it needs no such override.
#
# WHAT THIS STALWART FETCHES FROM OUTSIDE, LEFT ON, AS THE OWNER PREFERRED ON 2026-09-29
# (workplan 0139). The owner's ops-telemetry answer was "Switch it off everywhere"; asked
# about these three, the owner wrote "Do we need it. And where? Perhaps not in live but yes
# in OTA?", which is where this Stalwart already runs (below). v1.2.2 inserts three
# defaults into its database (crates/common/src/manager/defaults.rs, Application and
# SpamSettings in crates/registry/src/schema/structs_impl.rs), read at v1.1.1 on 2026-11-20,
# at v1.2.0 on 2026-11-23 and at v1.2.2 on 2026-11-30, the same (v1.2.2's SpamSettings adds
# QR-code scanning, which fetches no remote image unless told to):
#   - its WebUI, from github.com/stalwartlabs/webui/releases/download/v2, on first start and
#     again once its cached copy expires, 90 days on (the Application default; v0.16.27 set
#     30). It is inserted and fetched in recovery mode (phase 1) too. `v2` is a tag upstream
#     moves within its 2.x releases: on 2026-11-20 it named the commit of v2.1.0, on
#     2026-11-23 v2.1.1's, and on 2026-11-30 v2.1.2's;
#   - its spam-filter rules, from github.com/stalwartlabs/spam-filter/releases/latest;
#   - an ASN and country database, refreshed daily, from github.com/sapics/ip-location-db.
#     The cdn.jsdelivr.net addresses a database made before v0.16.18 kept are gone with
#     the line: v1 opens no database an earlier line made (above).
# The last two are inserted on the first normal-mode start (phase 2).
# They are downloads, not reports about anybody, but each asks a third party's host
# (GitHub). They are objects in the datastore, never config.json
# (docs/stalwart-integration-fix.md), and switching them off means new objects in the
# provisioning plan, which nothing here could run and prove. Nothing in this repository
# uses the three: accounts are provisioned with stalwart-cli below, and no SMTP port is
# published, so it takes no mail from outside. The Stalwart itself is needed: it is the
# demo's mail source and target, which the nightly gate migrates between.
#
# WHERE IT RUNS. The OTA stack every night (the demo), the self-host end-to-end run, and a
# developer's machine (deploy/compose/dev.yml). It holds fixtures only. The scripts that
# bring up and deploy live do not start it: bootstrap-managed.sh runs
# setup-managed-demo.sh, which runs this, only in its demo phase and only with --with-demo;
# deploy-live.sh and stand-up-live.sh refuse --with-demo, and bootstrap-managed.sh refuses
# it on live's .env. Run by hand, the demo's scripts, this one among them, refuse it in the
# same words (demo_may_run, deploy/compose/stack-kind.sh; since 2026-12-23). So the
# downloads stay on where it runs, as they are.
# `scripts/a-service-that-phones-home.unit.test.ts` pins the version they were read at, and
# docs/managed-bring-up.md, "Nothing phones home", names them.

# Never on live, asked before anything else: the .env of this checkout's managed stack, if
# it has one. A developer's checkout, and the self-host end-to-end run's, have none.
COMPOSE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../compose" && pwd)"
# shellcheck source=deploy/compose/stack-kind.sh
. "${COMPOSE_DIR}/stack-kind.sh"
demo_may_run setup-stalwart "${COMPOSE_DIR}/.env" || exit 1

IMAGE="stalwartlabs/stalwart:v1.2.2-alpine@sha256:d3ce3f1b3952efe54d9dd9494075d5e8069dcdb6d5ab20eefe98ba0323186d71"
CONTAINER="${STALWART_CONTAINER:-ownpace-dev-stalwart}"
VOLUME="${STALWART_VOLUME:-ownpace-dev-stalwart-data}"
CONFIG_VOLUME="${STALWART_CONFIG_VOLUME:-ownpace-dev-stalwart-config}"
NETWORK="${STALWART_NETWORK:-ownpace_dev-network}"
JMAP_PORT="${STALWART_JMAP_PORT:-18080}"
IMAPS_PORT="${STALWART_IMAPS_PORT:-1993}"
RECOVERY_PASSWORD="${STALWART_RECOVERY_PASSWORD:-provision_password}"
SOURCE_PASSWORD="${STALWART_SOURCE_PASSWORD:-source_password}"
TARGET_PASSWORD="${STALWART_TARGET_PASSWORD:-target_password}"
# Into a JSON string below: a password with a quote, a backslash or a control
# character would need escaping, so it is refused rather than mangled.
for given in "$SOURCE_PASSWORD" "$TARGET_PASSWORD"; do
  if [[ "$given" == *[\\\"[:cntrl:]]* ]]; then
    echo "[setup-stalwart] STALWART_SOURCE_PASSWORD and STALWART_TARGET_PASSWORD take no quote, backslash or control character." >&2
    exit 1
  fi
done
# Which address the two ports are published on, and so the address this host
# asks them on: a publish that moved and a caller that stayed at localhost is a
# "never came up" that blames Stalwart for a moved port. Every interface
# includes loopback, so that one is asked on 127.0.0.1.
BIND="${STALWART_BIND:-127.0.0.1}"
case "$BIND" in
  0.0.0.0) HOST_ADDR=127.0.0.1 ;;
  *) HOST_ADDR="$BIND" ;;
esac
CLI_URL="${STALWART_CLI_URL:-http://${HOST_ADDR}:${JMAP_PORT}}"

STALWART_CLI="${STALWART_CLI_PATH:-stalwart-cli}"
command -v "$STALWART_CLI" >/dev/null 2>&1 || {
  echo "[setup-stalwart] $STALWART_CLI not found. Install it (see this script's header) or set STALWART_CLI_PATH." >&2
  exit 1
}

PLAN_FILE="$(mktemp)"
trap 'rm -f "$PLAN_FILE"' EXIT

docker volume inspect "$VOLUME" >/dev/null 2>&1 || docker volume create "$VOLUME" >/dev/null
docker volume inspect "$CONFIG_VOLUME" >/dev/null 2>&1 || docker volume create "$CONFIG_VOLUME" >/dev/null
docker network inspect "$NETWORK" >/dev/null 2>&1 || docker network create "$NETWORK" >/dev/null

# The ENTIRE config.json, both phases, nothing else (docs/stalwart-integration-fix.md).
# Accounts/domains/listeners NEVER go in this file — they're provisioned via stalwart-cli
# below, into the datastore, not declared statically.
#
# Delivered via a named volume, seeded by a throwaway --rm container that writes the file
# directly with shell redirection (foreground, not detached — a detached container's stdin
# is never attached, so piping into `docker run -d` silently lands an empty config, see
# docs/stalwart-integration-fix.md's "Note on bind-mount vs copy for config delivery").
# NOT a bind mount: a host path bind-mounted from inside a Docker-outside-of-Docker sandbox
# (an agent that only reaches Docker via a mounted docker.sock) resolves against the HOST's
# filesystem, not the sandbox's — the path doesn't exist there, so Docker silently creates an
# empty DIRECTORY at the mount point instead of mounting the file, and Stalwart fails with
# "Is a directory (os error 21)". A named volume has no such host-path ambiguity and works
# identically on a bare runner and inside a sandbox, so it replaces the bind mount everywhere
# rather than being a DinD-only special case.
docker run --rm --entrypoint /bin/sh --user root \
  -v "$CONFIG_VOLUME:/etc/stalwart" \
  "$IMAGE" \
  -c 'echo "{\"@type\":\"RocksDb\",\"path\":\"/opt/stalwart/data\"}" > /etc/stalwart/config.json && chmod 644 /etc/stalwart/config.json' >/dev/null

# Checks readiness via `docker exec` into the target container itself, curling its own
# localhost — NOT `curl http://127.0.0.1:${JMAP_PORT}` from this script's own caller. That
# used to be the check, and it produced a false "never came up" here: in a
# Docker-outside-of-Docker sandbox (this script's caller only reaches Docker via a mounted
# docker.sock), `127.0.0.1` in the CALLER's shell is a different network namespace from
# where the published port actually lands — the container was genuinely listening and
# responding (confirmed via `docker exec $CONTAINER curl ...` returning a real HTTP status)
# the whole time. `docker exec` always runs inside the target container's own namespace, so
# this check is correct in both a bare-host and a sandboxed context — see
# docs/stalwart-integration-fix.md's "Open, NOT YET RESOLVED" section for the investigation
# that found this (now resolved).
wait_for_jmap() {
  local label="$1"
  for i in $(seq 1 60); do
    docker exec "$CONTAINER" curl -sf -o /dev/null "http://127.0.0.1:8080/.well-known/jmap" 2>/dev/null && return 0
    if [ "$i" -eq 60 ]; then
      echo "[setup-stalwart] $label never came up after 60s" >&2
      docker logs "$CONTAINER" 2>&1 | tail -100 >&2
      return 1
    fi
    sleep 1
  done
}

# wait_for_jmap only proves the container's OWN loopback is serving — it says nothing about
# whether the *published* port (what stalwart-cli, a host binary, actually connects to via
# $CLI_URL) is wired up yet. Those are two different paths (internal bind vs. Docker's
# port-publish/NAT), and the latter can lag the former by a moment even on a bare host with no
# DooD involved: confirmed live on the box (2026-07-25) — wait_for_jmap passed, the very
# next line's stalwart-cli call failed with "error sending request for url
# (.../api/schema)", yet a manual curl against the same published port succeeded moments later.
# Poll the actual CLI_URL here so stalwart-cli never races that gap. 90s, not 30s: on a busy
# shared host (confirmed live, the box, 2026-07-25 -- this fired right after tearing down 7
# containers and starting postgres+nextcloud in the same breath), the published-port wiring can
# lag well past 30s even though the container itself is healthy throughout.
wait_for_cli_url() {
  for i in $(seq 1 90); do
    curl -sf -o /dev/null "${CLI_URL}/.well-known/jmap" 2>/dev/null && return 0
    if [ "$i" -eq 90 ]; then
      echo "[setup-stalwart] stalwart-cli's target ($CLI_URL) never became reachable after 90s" >&2
      return 1
    fi
    sleep 1
  done
}

echo "[setup-stalwart] Phase 1: recovery mode (provisioning)..."
docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
# --user root: named Docker volumes are created root-owned, but the Stalwart image runs as a
# non-root user, so without this it can't write to /opt/stalwart/data ("Permission denied ...
# /opt/stalwart/data/LOG"). This mirrors packages/testing/src/testcontainers-setup.ts, which
# runs its Stalwart containers with .withUser('root') for exactly the same reason.
docker run -d \
  --name "$CONTAINER" \
  --user root \
  --network "$NETWORK" \
  --network-alias stalwart \
  -v "$VOLUME:/opt/stalwart/data" \
  -v "$CONFIG_VOLUME:/etc/stalwart:ro" \
  -e STALWART_HOSTNAME=0.0.0.0 \
  -e STALWART_RECOVERY_MODE=1 \
  -e STALWART_RECOVERY_ADMIN="admin:${RECOVERY_PASSWORD}" \
  -p "${BIND}:${JMAP_PORT}:8080" \
  "$IMAGE" --config /etc/stalwart/config.json >/dev/null

wait_for_jmap "Recovery listener"
wait_for_cli_url

echo "[setup-stalwart] Provisioning accounts..."
cat > "$PLAN_FILE" <<PLAN
{"@type":"upsert","object":"Domain","matchOn":["name"],"value":{"dom-a":{"name":"dev.local"}}}
{"@type":"upsert","object":"Account","matchOn":["name"],"value":{"source":{"@type":"User","name":"source","domainId":"#dom-a","credentials":{"0":{"@type":"Password","secret":"${SOURCE_PASSWORD}"}},"roles":{"@type":"User"},"permissions":{"@type":"Inherit"},"encryptionAtRest":{"@type":"Disabled"}}}}
{"@type":"upsert","object":"Account","matchOn":["name"],"value":{"target":{"@type":"User","name":"target","domainId":"#dom-a","credentials":{"0":{"@type":"Password","secret":"${TARGET_PASSWORD}"}},"roles":{"@type":"User"},"permissions":{"@type":"Inherit"},"encryptionAtRest":{"@type":"Disabled"}}}}
{"@type":"upsert","object":"Account","matchOn":["name"],"value":{"shared":{"@type":"User","name":"shared","domainId":"#dom-a","credentials":{"0":{"@type":"Password","secret":"shared_password"}},"roles":{"@type":"User"},"permissions":{"@type":"Inherit"},"encryptionAtRest":{"@type":"Disabled"}}}}
{"@type":"upsert","object":"Account","matchOn":["name"],"value":{"target-shared":{"@type":"User","name":"target-shared","domainId":"#dom-a","credentials":{"0":{"@type":"Password","secret":"target-shared_password"}},"roles":{"@type":"User"},"permissions":{"@type":"Inherit"},"encryptionAtRest":{"@type":"Disabled"}}}}
PLAN

# Unlike wait_for_jmap above, this genuinely can't go through `docker exec` — stalwart-cli
# isn't installed in the target image, it's a host binary. If the caller can't reach
# 127.0.0.1:$JMAP_PORT (e.g. a Docker-outside-of-Docker sandbox), set STALWART_CLI_URL to
# http://stalwart:8080 after joining the caller to $NETWORK — see this script's header.
"$STALWART_CLI" --url "$CLI_URL" --user admin --password "${RECOVERY_PASSWORD}" apply --file "$PLAN_FILE"

echo "[setup-stalwart] Stopping recovery container..."
docker stop "$CONTAINER" >/dev/null
docker rm "$CONTAINER" >/dev/null
# The RocksDB lock can outlive `docker stop` returning — give it a moment before phase 2
# (docs/stalwart-integration-fix.md, "RocksDB Lock Collision Prevention").
sleep 2

echo "[setup-stalwart] Phase 2: normal mode (serving)..."
docker run -d \
  --name "$CONTAINER" \
  --restart unless-stopped \
  --user root \
  --network "$NETWORK" \
  --network-alias stalwart \
  -v "$VOLUME:/opt/stalwart/data" \
  -v "$CONFIG_VOLUME:/etc/stalwart:ro" \
  -e STALWART_HOSTNAME=0.0.0.0 \
  -p "${BIND}:${JMAP_PORT}:8080" \
  -p "${BIND}:${IMAPS_PORT}:993" \
  "$IMAGE" --config /etc/stalwart/config.json >/dev/null

wait_for_jmap "Normal-mode server"

echo "[setup-stalwart] Ready."
echo "[setup-stalwart]   JMAP:  http://${HOST_ADDR}:${JMAP_PORT}/.well-known/jmap  (or http://stalwart:8080 from ${NETWORK})"
echo "[setup-stalwart]   IMAPS: ${HOST_ADDR}:${IMAPS_PORT} (TLS, self-signed cert; or stalwart:993 from ${NETWORK})"
echo "[setup-stalwart]   Accounts: source@dev.local and target@dev.local (STALWART_SOURCE_PASSWORD, STALWART_TARGET_PASSWORD,"
echo "[setup-stalwart]             else source_password and target_password),"
echo "[setup-stalwart]             shared@dev.local/shared_password, target-shared@dev.local/target-shared_password"
