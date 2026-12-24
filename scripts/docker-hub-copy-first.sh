#!/usr/bin/env bash
# Copyright 2026 The Ownpace authors (Apache-2.0)
#
# ASK GOOGLE'S COPY OF DOCKER HUB FIRST, on a machine GitHub lends us
# (workplan 0163 T14, 2026-12-24).
#
# Every image CI's tests start comes from Docker Hub, and now and then it
# refuses the machine a job got. Google keeps a public copy (mirror.gcr.io), and
# Docker can be told to ask that first: an image the copy has not got, or a copy
# that does not answer, is then asked of Docker Hub, as before. The images are
# named by their digest, so what comes from the copy is that image or refused.
#
# ONLY ON GITHUB'S OWN MACHINES. It writes Docker's settings and restarts it.
# The Docker of the self-hosted runner's machine also runs the live service, so
# anywhere but on a runner GitHub hosts this changes nothing and fails.
#
# A copy that cannot be set stops no test: Docker gets the settings it had, and
# the job goes on with Docker Hub alone, with a warning.
#
#   ./scripts/docker-hub-copy-first.sh
set -euo pipefail

COPY='https://mirror.gcr.io'

if [ "${GITHUB_ACTIONS:-}" != true ] || [ "${RUNNER_ENVIRONMENT:-}" != github-hosted ]; then
  echo "::error::docker-hub-copy-first.sh restarts Docker, so it runs on a runner GitHub hosts and nowhere else. Nothing was changed."
  exit 1
fi

# A test names a folder of its own here.
folder="${DOCKER_SETTINGS_DIR:-/etc/docker}"
settings="$folder/daemon.json"

# GitHub's image has settings of its own, and they stay.
had='{}'
if sudo test -s "$settings"; then had="$(sudo cat "$settings")"; fi

# Give Docker these settings, and wait up to a minute until it answers with them.
restart_with() {
  sudo mkdir -p "$folder" || return 1
  printf '%s\n' "$1" | sudo tee "$settings" > /dev/null || return 1
  sudo systemctl restart docker || return 1
  for _ in $(seq 1 60); do
    if docker info > /dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

if wanted="$(jq --arg copy "$COPY" '."registry-mirrors" = [$copy]' <<< "$had")" &&
  restart_with "$wanted" &&
  asks="$(docker info --format '{{json .RegistryConfig.Mirrors}}')" &&
  [[ "$asks" == *"$COPY"* ]]; then
  echo "Docker asks $COPY for an image first, and Docker Hub for what that has not got."
  exit 0
fi

echo "::warning::Docker could not be told to ask $COPY first. It gets the settings it had, and every image comes from Docker Hub."
if ! restart_with "$had"; then
  echo "::error::Docker does not answer since its restart, so no test can start a container. This is not a test failure: no test ran."
  exit 1
fi
