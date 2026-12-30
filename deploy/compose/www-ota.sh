#!/usr/bin/env bash
# www-ota.sh — the test stack's copy of the public site (www.ota.ownpace.eu),
# built from this checkout and brought up (workplan 0132 T1g).
#
#   ./deploy/compose/www-ota.sh
#
# THE APP THERE FOLLOWED MAIN, AND THE SITE BESIDE IT FOLLOWED A PERSON. The
# nightly managed gate builds and replaces the OTA stack's app on every run.
# Nothing did so for its site: a person rebuilt it, out of the operator's
# checkout, whenever they thought of it. On 2026-12-30 the owner opened it to
# look at a release before it went to live, and it still served an older one.
# So the gate runs this after its smoke, and the two are of one commit. A
# person may run it too, from the operator's checkout after a pull.
#
# THE SITE LIVES OUTSIDE EVERY CHECKOUT, in ~/.persistent/<project>/www, laid
# out as the checkout has it: site/dist, and deploy/compose with www.yml, its
# nginx configuration and the image's Dockerfile. The gate's checkout cannot
# serve it, because the next job on that runner cleans it away under the
# running nginx. The operator's checkout is a person's, and no job writes
# there. Compose finds its mounts beside its own file, so www.yml needs no
# setting for this, and live's copy, which deploy-live.sh serves out of live's
# checkout, is as it was.
#
# IT SAYS WHAT THE APP BESIDE IT SAYS. The app's address, the stage, the
# country and the Google scope class come from this stack's .env, each for the
# reason in www.yml's header. It is a test build: no --public, so noindex.
#
# WHAT IT REFUSES, and then the site that runs stays as it is:
#
#   live's .env          live's copy moves with deploy-live.sh and nothing else
#   a site that does not build
#   WWW_BIND empty while the running site answers on more than loopback. Its
#                        public name leads to that address, and Compose would
#                        take the site off it without a word.
#
# Then it asks the running site for this commit's stamp and for every page the
# build wrote. It prints no address and no value of the .env but the version.
#
# Exit: 0 the site is at this commit and every page answers; 1 not, and why.
# WWW_OTA_WAITS: how many seconds the site has to say this commit (30).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"
# shellcheck source=deploy/compose/own-addresses.sh
. "${SCRIPT_DIR}/own-addresses.sh"

say() { echo "[www-ota] $*"; }
stop() {
  echo "[www-ota] STOPPED: $*" >&2
  exit 1
}

# own_name <compose file> — the project its own `name:` line gives it.
own_name() { sed -n 's/^name:[[:space:]]*\([^[:space:]#]*\).*/\1/p' "$1"; }

# fill <from> <to> — the same contents, in the directory that is already there.
# A mount is an inode: a directory made anew would leave a running nginx with
# the old one (www.yml's header). Readable to all, for nginx's own user.
fill() {
  mkdir -p "$2"
  find "$2" -mindepth 1 -delete
  cp -R "$1/." "$2/"
  chmod -R a+rX "$2"
}

[ -f "$ENV_FILE" ] || stop "there is no .env beside this script, so nothing says which stack this is."
if stack_may_be_live "$ENV_FILE"; then
  stop "this checkout's .env is live's. Live's copy of the site moves with deploy-live.sh alone."
fi

# This stack's own site, by the name www.yml gives it where managed.yml's own
# name is the stack's. A stack with a name of its own has that name with -www
# after it, as live's copy does.
COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" || exit 1
SITE_PROJECT="${COMPOSE_PROJECT}-www"
[ "$COMPOSE_PROJECT" != "$(own_name "${SCRIPT_DIR}/managed.yml")" ] || SITE_PROJECT="$(own_name "${SCRIPT_DIR}/www.yml")"

APP_URL="$(env_value "$ENV_FILE" WEB_URL)"
[ -n "$APP_URL" ] || stop "WEB_URL is empty in this stack's .env, so the site would not know which app it sends people to."
PORT="$(env_value "$ENV_FILE" WWW_PORT 3125)"
COMMIT="$(git -C "$REPO_ROOT" rev-parse HEAD)"
VERSION="$(cd "$REPO_ROOT" && node -p 'require("./package.json").version')"
STAMP="v${VERSION} · ${COMMIT:0:7}"

# WOULD ITS PUBLIC NAME STILL LEAD ANYWHERE? Asked before anything is built.
if [ -z "$(env_value "$ENV_FILE" WWW_BIND)" ]; then
  ids="$(docker ps -a --filter "label=com.docker.compose.project=${SITE_PROJECT}" --filter "label=com.docker.compose.service=www" --format '{{.ID}}')" ||
    stop "Docker could not be asked which site runs, so nothing was changed."
  for id in $ids; do
    on="$(docker inspect --format '{{range .HostConfig.PortBindings}}{{range .}}{{if .HostIp}}{{.HostIp}}{{else}}everywhere{{end}} {{end}}{{end}}' "$id")" ||
      stop "Docker could not say where the running site answers, so nothing was changed."
    for address in $on; do
      case "$address" in
        127.*) ;;
        *) stop "the running site answers on more than this machine itself, and WWW_BIND is empty in this stack's .env. Brought up now, its public name would stop answering. Set WWW_BIND to the value WEB_BIND has, and run this again. Nothing was changed." ;;
      esac
    done
  done
fi

say "building the site at ${STAMP}"
if ! said="$(cd "$REPO_ROOT" && OWNPACE_APP_URL="$APP_URL" GIT_SHA="$COMMIT" \
  OWNPACE_STAGE="$(env_value "$ENV_FILE" OWNPACE_STAGE)" \
  OWNPACE_COUNTRY="$(env_value "$ENV_FILE" OWNPACE_COUNTRY)" \
  GOOGLE_ACCOUNT_SCOPE_CLASS="$(env_value "$ENV_FILE" GOOGLE_ACCOUNT_SCOPE_CLASS)" \
  node site/build.mjs 2>&1)"; then
  printf '%s\n' "$said" | own_address_redact "$ENV_FILE" >&2
  stop "the site does not build at ${STAMP} (above). The one that runs is as it was."
fi

SITE_DIR="${MANAGED_ENV_PERSIST_DIR:-$HOME/.persistent/${COMPOSE_PROJECT}}/www"
fill "${REPO_ROOT}/site/dist" "${SITE_DIR}/site/dist"
fill "${SCRIPT_DIR}/nginx" "${SITE_DIR}/deploy/compose/nginx"
cp "${SCRIPT_DIR}/www.yml" "${SCRIPT_DIR}/www-nginx.conf" "${SITE_DIR}/deploy/compose/"
chmod a+r "${SITE_DIR}/deploy/compose/www-nginx.conf"

# --force-recreate: the mounts are resolved again, whatever the container that
# runs was started from.
SITE=(docker compose -p "$SITE_PROJECT" -f "${SITE_DIR}/deploy/compose/www.yml" --env-file "$ENV_FILE")
"${SITE[@]}" up -d --force-recreate 2>&1 | own_address_redact "$ENV_FILE" ||
  stop "the site did not come up (above)."

waited=0
until [[ "$(curl -sS --max-time 5 "http://127.0.0.1:${PORT}/" 2>/dev/null)" == *"$STAMP"* ]]; do
  waited=$((waited + 1))
  [ "$waited" -lt "${WWW_OTA_WAITS:-30}" ] || stop "the site does not say ${STAMP} on its home page, ${waited} seconds after it was brought up."
  sleep 1
done

pages=0
missing=()
while IFS= read -r page; do
  code="$(curl -sS --max-time 5 -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/${page}" 2>/dev/null)" || code=none
  [ "$code" = 200 ] || missing+=("${page} (${code})")
  pages=$((pages + 1))
done < <(cd "${REPO_ROOT}/site/dist" && find . -name '*.html' ! -name 404.html | sed 's#^\./##' | sort)
[ "$pages" -gt 0 ] || stop "the build wrote no page at all."
[ "${#missing[@]}" -eq 0 ] || stop "${#missing[@]} of ${pages} pages do not answer: ${missing[*]}"

say "the site beside this stack's app is at ${STAMP}, and all ${pages} pages answer."
