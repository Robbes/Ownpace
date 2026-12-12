#!/usr/bin/env bash
# Copyright 2026 The Ownpace authors (Apache-2.0)
#
# A RELEASED APPLIANCE, BY DIGEST, AND ONLY ONCE ITS SIGNATURE HOLDS
# (workplan 0179 T5; since 0181 T9 for both legs of the upgrade gate in
# .github/workflows/e2e.yml).
#
# Takes the one line of JSON scripts/previous-release.mjs prints (either of
# its two releases: the one before this build, or with --last-on-postgresql-18
# the last release on PostgreSQL 18), and a name prefix. The tag is read once,
# for its index digest; from then on everything names the digest. Both
# `cosign verify` calls scripts/release-verify.mjs makes of a release: the
# exact identity of the tag's images.yml run, then the regexp the docs give
# operators (ADR-0040, either of the repository's names). Then it writes
# <PREFIX>_IMAGE (the digest reference) and <PREFIX>_VERSION to $GITHUB_ENV.
#
#   Usage:  scripts/release-image-by-digest.sh "$release" UPGRADE_FROM
#
# Needs: jq, curl, cosign, and GITHUB_ENV (the workflow's).

set -euo pipefail

release="${1:?the release, as scripts/previous-release.mjs prints it}"
prefix="${2:?the prefix of the two names it writes}"
[[ $prefix =~ ^[A-Z][A-Z0-9_]*$ ]] || { echo "::error::${prefix} is not a name for an environment variable"; exit 1; }
: "${GITHUB_ENV:?this writes to the environment file of the workflow}"

version="$(jq -r .version <<<"$release")"
image="$(jq -r .image <<<"$release")"
repo="${image%:*}"
path="${repo#ghcr.io/}"
echo "${prefix}: ${version} ($(jq -r '.tag + " at " + .commit' <<<"$release"))"
skipped="$(jq -r '[.skipped[] | .version + ": " + .why] | join("; ")' <<<"$release")"
[ -z "$skipped" ] || echo "passed over: ${skipped}"
# GHCR's anonymous pull token, for the one read of the tag's digest.
token="$(curl -fsS "https://ghcr.io/token?scope=repository:${path}:pull" | jq -r .token)"
echo "::add-mask::${token}"
headers="$(curl -fsSI -H "Authorization: Bearer ${token}" \
  -H 'Accept: application/vnd.oci.image.index.v1+json' \
  -H 'Accept: application/vnd.docker.distribution.manifest.list.v2+json' \
  "https://ghcr.io/v2/${path}/manifests/${version}")"
digest=""
while IFS= read -r line; do
  line="${line%$'\r'}"
  if [[ ${line,,} =~ ^docker-content-digest:\ (sha256:[0-9a-f]{64})$ ]]; then
    digest="${BASH_REMATCH[1]}"
  fi
done <<<"$headers"
[ -n "$digest" ] || { echo "::error::${image} answered no index digest, so there is nothing to verify or pull"; exit 1; }
ref="${repo}@${digest}"
if [ "$repo" = "ghcr.io/robbes/ownpace-selfhost" ]; then
  cosign verify "$ref" \
    --certificate-identity "https://github.com/Robbes/Ownpace/.github/workflows/images.yml@refs/tags/v${version}" \
    --certificate-oidc-issuer https://token.actions.githubusercontent.com >/dev/null
fi
cosign verify "$ref" \
  --certificate-identity-regexp '^https://github\.com/Robbes/(open-migrate|ownpace|Ownpace)/' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com >/dev/null
echo "${ref}: signed by the repository's images.yml for ${version}"
{
  echo "${prefix}_IMAGE=${ref}"
  echo "${prefix}_VERSION=${version}"
} >> "$GITHUB_ENV"
