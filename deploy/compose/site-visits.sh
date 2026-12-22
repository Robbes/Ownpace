#!/usr/bin/env bash
# site-visits.sh — visits to www.ownpace.eu, counted from its server log, as
# totals that identify nobody (privacy §4.5, §5 and §9).
#
# THE OWNER, 2026-10-05, verbatim: "go with GoAccess on the logs and the
# sentence. id and status we skip for now, no netbird api tokens..." It answers
# the recommendation to count visits to live's copy of the public site with
# GoAccess, reading the access log its nginx already writes (www-nginx.conf,
# format ownpace_site): no script, cookie or banner on the page, nothing
# leaving the machine, nothing counted on app., id. or status.ownpace.eu, and
# no NetBird API token, so NetBird's own log is not read. Privacy §4.5 says:
# "From these logs we also count visits to this website (pages, the site you
# came from, the kind of browser), as totals only, which identify nobody."
# This script is what makes that true.
#
# GOACCESS IS NEVER GIVEN AN ADDRESS, NOR ANY TEXT A VISITOR OR A LINK CHOSE
# BUT WHAT *What it cannot stop*, BELOW, NAMES, AND KEEPS NO DATABASE.
# GoAccess's own ways to keep totals and hide addresses would have made the
# sentence false. Read in its source at the tag v1.12
# (github.com/allinurl/goaccess, ef3c4f3c): --persist writes, for every day, a
# fingerprint per visitor, an unsalted 64-bit hash of the full address and the
# browser string (util.c, visitor_fingerprint), and per panel which visitor
# asked for which page; and --anonymize-ip masks the address only when the
# HOSTS panel is drawn (gholder.c, add_host_to_holder), never where it is
# stored. And GoAccess copies text from a request into its report word for
# word (review, 2026-10-06, each one run through GoAccess 1.12): the value of
# nine utm_ parameters (utm.c), read before --no-query-string cuts the query
# (parser.c); the path of a request that found no page (NOT_FOUND, REQUESTS);
# whatever is joined to a browser's or a system's version (browsers.c
# parse_browser, opesys.c); and a Referer's host, which can be an address. An
# email address in a newsletter's utm_content, a mistyped personal link, a
# home server's address would each have stood in the report. So:
#
#   1. The log is read where Docker keeps it (`docker logs`, the container's
#      output: privacy §9's "until the part that wrote them is replaced"), the
#      whole of it on every run, and nginx's error lines (its stderr, which
#      name a client's address) are never read.
#   2. A filter keeps only the requests that came through the public name:
#      those with an X-Forwarded-For, which NetBird's proxy sets. The
#      healthcheck every 30 seconds and the deploy's own checks on loopback
#      have none, and are not visits. Nor is the status page's Website row
#      (gatus.yaml), which asks through the public name every 60 seconds once
#      STATUS_SITE_ENABLED is true, as Gatus/1.0 (Gatus's own User-Agent at
#      v5.38.0, config/endpoint/endpoint.go): it is left out by that name, and
#      counted apart. Of each request it hands on:
#        - the time, the status and the size, which nginx writes. The time is
#          the one nginx writes last before the request, in $time_local's
#          exact shape, never a bracketed text before it (a Basic user's: see
#          the filter); a line that does not end its first piece in that time
#          is not counted as a request;
#        - the method, the path and the protocol, and never the query string.
#          The path only of a request answered 2xx or 3xx, and only when it is
#          a plain path (letters, digits, . _ - /, no `..`, no `//`): with
#          try_files, that is a page or a file of the site. Every other request
#          is `/(not shown)`: nginx answers any path, and a 404's is whatever
#          was asked for;
#        - the site the Referer names, scheme and host and nothing after, or
#          `(an address)` when the host is one;
#        - the User-Agent, word by word (a word ends at a space, `;`, `(`, `)`
#          or `,`): every version after a `/` cut to its digits and dots, so
#          `Firefox/128.0-` and an email address is `Firefox/128.0`; and a
#          word that still holds a character no browser's own string holds
#          (an @, a %, a quote, a backslash) left out whole.
#      Not the first field, NetBird's address on the mesh; not the user field
#      ($remote_user, which nginx fills from any Basic Authorization header
#      though the site asks for none: GoAccess always gets `-`); not the
#      visitor's address, which becomes a number that exists only while the
#      run lasts (v1, v2: the same address, the same number, so GoAccess still
#      tells visitors apart).
#   3. The filter streams into GoAccess: no copy of the log is ever written,
#      so a run that is killed outright leaves none behind. GoAccess runs in a
#      container with no network, no port and nothing of ours mounted, on a
#      read-only disk, as 65534 with no capability, and writes its HTML report
#      on its output. The image declares a volume (/var/www/goaccess, for its
#      real-time server): Docker gives each run an empty one, which only root
#      may write to and which --rm removes; and it exposes 7890, which
#      publishes nothing without -p.
#   4. The report is kept, one per container of the site, under
#      ~/.persistent/<project>/site-visits/ (live's: ownpace-live), readable by
#      this account alone, never in the checkout and never on a port, until
#      the website is taken down for good (privacy §9; the take-down in
#      docs/managed-bring-up.md deletes it). Its name is the day and time the
#      container was made: a deploy recreates the container and its log, so
#      each report covers one release's time on the site, and the earlier
#      reports stay beside the new one. Together they are the totals since the
#      site went up. The report holds counts per page, per day, per hour, per
#      referring site, per browser and system, per status; and the number of
#      visitors, as GoAccess counts them (an address and a browser, per day),
#      with no address or number in it. No campaigns.
#
# What it cannot stop: a word a visitor writes into their own browser's
# User-Agent, letters and digits joined to a browser's or a system's name,
# reaches the browser or system panel as they wrote it. And the Referer is the
# visitor's to set too: a host of letters, digits, dots and hyphens (and its
# port) is handed on as it was sent, so a Referer of
# https://jan.devries.example.nl/ reaches the referring sites panel as
# `https://jan.devries.example.nl`.
#
# GOACCESS'S FLAGS, AND WHY EACH (GOACCESS_FLAGS below):
#
#   --log-format=COMBINED        the shape the filter writes; its date and time
#                                formats come with it
#   --no-ip-validation           a host is v1, v2, never an address
#   --ignore-panel=HOSTS         the panel of hosts is never built
#   --ignore-panel=GEO_LOCATION  a place, and ASN a network: neither is in the
#   --ignore-panel=ASN           sentence, and the image has no database for
#                                them anyway
#   --ignore-panel=REFERRERS     the whole address of the page a visitor came
#                                from (a mailbox's link, a search); "the site
#                                you came from" is REFERRING_SITES, the host
#   --ignore-panel=REMOTE_USER   the site has no user names
#   --ignore-panel=UTM_CAMPAIGNS campaigns, which the sentence does not name;
#                                the filter hands on no query string, so the
#                                panel would be empty, and stays so if a later
#                                edit hands one on
#   --anonymize-ip               change nothing while HOSTS is ignored and its
#   --anonymize-level=3          hosts are numbers; if a later edit draws the
#                                panel, it shows a /8 or a /32, not an address.
#                                They are not what keeps addresses out: 2. is
#   --no-query-string            pages without their parameters, the same
#   --ignore-crawlers            visits, not robots
#   --no-global-config           nothing from a configuration file in the image
#   --no-progress                no progress lines on stderr
#   - for the input              the log on its input
#
# and no -o: GoAccess 1.12 checks that the directory of an -o path is
# writable (util.c, is_writable_path), `-o html`'s `.` too, and refuses as
# 65534 on a read-only disk. Without -o, and with its output not a terminal,
# it writes the HTML report there (goaccess.c). Found by running the image's
# own binary this way on 2026-10-06. And never --persist, --restore, --db-path
# or --keep-last (no database at all), -a (a list of browsers per host),
# --real-time-html (a server), --enable-html-resolver (a lookup of hosts) or
# --geoip-database.
#
# THE IMAGE is built here, from goaccess/Dockerfile beside this script, as
# localhost/goaccess:1.12 (#1675, workplan 0152). Upstream's own image,
# allinurl/goaccess:1.12 and latest alike, is built on Alpine 3.20, past its
# end of life, and no upstream release has moved off it (2026-10-25). The
# Dockerfile is upstream's at the tag v1.12, on a supported Alpine by tag and
# digest (its FROM lines), with GoAccess's source fetched by the commit the
# tag names (ef3c4f3c), the source this header was read at; it says what else
# it changes, and why. The name is one no registry serves, and the run says
# --pull never, so the image GoAccess runs from is the one this checkout
# built, never one pulled under its name. The build runs on every run:
# Docker's cache makes it seconds when the Dockerfile has not changed, and a
# pin Dependabot moved is built on the first run after the deploy that
# brought it (and before that on its pull request, by
# .github/workflows/script-images.yml). Only such a build reaches a
# network (Docker Hub for Alpine, Alpine's mirrors, GitHub for the source).
# GoAccess 1.12 has no telemetry, update check or error report; what in it can
# reach a network is its lookup of hosts (gdns.c) and its WebSocket server
# (websocket.c, only with --real-time-html). It runs with --network none all
# the same (scripts/a-service-that-phones-home.unit.test.ts).
#
# WHEN IT RUNS. Once a day, as box-duties.sh's eighth duty, `visits`, and by
# hand whenever the owner wants a fresh report, and right before a deploy.
# With --today, today's count alone, every ten minutes from box-checks.sh
# (TODAY SO FAR, below).
# Daily because the log goes with its container at every deploy: what nobody
# counted before then is never counted, so a daily run loses at most the hours
# since the last one. Each run reads the container's whole log again, so
# running it twice changes nothing, unless the `local` log driver rotated the
# log between the two: then the report covers what the log still holds.
#
# AND TOTALS BY DAY AND BY WEEK, BESIDE THE REPORTS (2026-12-05, workplan
# 0183; the owner, after a sketch of the page: "Yes, build that."). A report
# covers one container's life, so every deploy starts a new one and nothing
# joins them. So each run also reads the container's log a second time,
# through the same filter, into a counter (COUNTER below) that writes totals
# and nothing else: per day of the log, the visits, the page views and the
# pages not found; per ISO week, the page views per page and the visits per
# site, browser and system. A page view is a GET answered 200 or 304 of a
# path ending in / or .html. A visit is one of the filter's numbers with one
# browser string, on one day, that opened a page; the site it came from is
# its first page's that day, by name, with none and the site's own name as
# "(no source)"; its browser and its system are one of a fixed list of
# names. Robots, by a fixed list of words in the browser string and by no
# browser string at all, count nowhere. No number and no browser string
# leaves the counter, and a name under 3 in a week is counted under
# "(other)": the week and not the day, since a page or a site seen once in a
# day says when that one visit was. The lines go into
# ~/.persistent/<project>/site-visits/totals.tsv, each with the name of the
# report its container has, and a run replaces them group by group (a
# period, a report, a kind): every group of a container it counted, unless
# the group's total went down, which only a log that lost its start can do,
# and nothing else. So a deploy's day adds up from two reports, running
# twice changes nothing, and a day the log no longer holds keeps its count.
# trends.html, beside it, is drawn from the whole file at every run (TRENDS
# below): the newest whole day is yesterday, by the run's own date in UTC;
# static, no script, nothing loaded from elsewhere, every name escaped. Only
# the two paths and the file's number of lines are printed.
#
# AND THE DAY TOTALS INTO LIVE'S DATABASE, FOR THE SUPPORT PAGE (2026-12-21,
# workplans 0183 and 0184; the owner: "Also do a small stats in the UI: i
# need it before golive to have some idea of number of visitors. Also record
# them for the www site (if you did not do so already)."). Once totals.tsv
# and trends.html are written, the run writes the day totals of the whole
# file into site_visit_day (managed migration 0073), where the operator's
# support page reads the last 28 days: per day, the visits, the page views
# and the pages not found, summed over the reports a deploy splits a day
# into (DAY_TOTALS below). Totals only: no week, no page, no site, no
# browser, no system, no hour. psql runs as the image's owner in this stack's
# postgres service, the way deploy-live.sh asks it, and its first statement
# stops it when that role would not pass row security, which the table
# FORCEs with no policy; the rows go in as one upsert in one transaction, and
# a day's numbers never go down, as a group's in totals.tsv never does. A
# database it cannot write, or an answer that is not the number of days it
# sent, fails the run and says so; totals.tsv and trends.html stay as
# written. It prints the number of days, never a count of visits.
#
# TODAY SO FAR: --today (2026-12-21; the owner: "I want live stats, not just
# with each deploy."). box-checks.sh, live's ten-minute timer, runs
# ./deploy/compose/site-visits.sh --today. It refuses what the whole run
# refuses, and reads what it reads, through the same filter into the same
# counter: each container's log, once. It builds no image, runs no GoAccess,
# and writes no report, no totals.tsv and no trends.html: only the day rows
# of today and of yesterday, each the sum of what the containers' logs hold
# and what totals.tsv keeps of the containers a deploy replaced, by the same
# merge, and today's as counted even when the log holds nothing of it yet. A
# count of a day that has not ended is a count so far, and the support page
# says so, with when it was counted. It prints one line, the days and the
# project, no count. box-checks.sh writes that line in its journal, and a
# count that fails is a line there and nothing more: no mail, no failed
# check, and the next run counts again.
#
# LIVE'S ONLY, AND ONLY ONCE THE POLICY SAYS SO. It refuses a .env without
# live's marker (stack_is_live), the OTA stack's among them: the OTA site is
# not counted. It refuses a project the reader refuses (compose_project), and
# a WWW_LIVE that is neither true nor false. While WWW_LIVE is not true, live
# serves no site, and it says so and reads nothing. And it refuses while the
# checkout's site/legal/privacy.md or privacy.nl.md, the texts the site
# publishes, lack §4.5's sentence or §5's purpose outside a comment: counting
# before then would be for a purpose the policy does not state, and live's
# duty runs from the tag it serves. It names keys and files, never a value from
# the .env, and prints counts, a container's short id and a path, never an
# address or a log line. Nothing that runs this may use `set -x`.
#
# Usage:  ./deploy/compose/site-visits.sh           (from live's checkout: the whole count)
#         ./deploy/compose/site-visits.sh --today   (today's and yesterday's day rows only)
# Exit:   0 counted, or nothing to count (WWW_LIVE not true, or no request
#         through the public name yet); 1 not counted, the reason named (no
#         container of the site, GoAccess's image not built, docker,
#         GoAccess or the counter failing, a totals file it cannot read), or
#         counted and the day totals not written to the database, said as
#         such; 2 refused before asking Docker anything (not live's .env, the
#         project, the switch, an argument, a privacy text that does not say
#         it).
# scripts/a-visit-count-that-kept-the-visitor.unit.test.ts runs it.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"
# shellcheck source=deploy/compose/own-addresses.sh
. "${SCRIPT_DIR}/own-addresses.sh"
# WWW_LIVE_KEY and www_live_switch: the switch, read as deploy-live.sh reads it.
# shellcheck source=deploy/compose/www-live.sh
. "${SCRIPT_DIR}/www-live.sh"

# GoAccess 1.12, built from goaccess/Dockerfile under a name no registry
# serves (the header, THE IMAGE). image-scan.mjs builds the same directory for
# the daily scan: a localhost/<name> image of a script is built from <name>/
# beside it.
GOACCESS_IMAGE="localhost/goaccess:1.12"
GOACCESS_CONTEXT="${SCRIPT_DIR}/goaccess"

# The header says why each one.
GOACCESS_FLAGS=(
  --log-format=COMBINED
  --no-ip-validation
  --ignore-panel=HOSTS
  --ignore-panel=GEO_LOCATION
  --ignore-panel=ASN
  --ignore-panel=REFERRERS
  --ignore-panel=REMOTE_USER
  --ignore-panel=UTM_CAMPAIGNS
  --anonymize-ip
  --anonymize-level=3
  --no-query-string
  --ignore-crawlers
  --no-global-config
  --no-progress
)

ENV_FILE="${SCRIPT_DIR}/.env"
# The texts the site publishes, from this checkout (site/build.mjs).
LEGAL_DIR="${SCRIPT_DIR}/../../site/legal"

say() { printf '[site-visits] %s\n' "$*"; }
fail() {
  printf '[site-visits] FAIL: %s\n' "$@" >&2
  exit 1
}
refuse() {
  printf '[site-visits] REFUSED: %s\n' "$@" >&2
  exit 2
}

# published_text <markdown file> — what a reader of the page sees of it: the
# file on one line, its HTML comments taken out and its white space squeezed.
# A comment can quote the sentence (privacy 1.2's does) without the page
# saying it.
published_text() {
  awk '
    { s = s " " $0 }
    END {
      out = ""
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

# privacy_says <file> <words>... — true when the page shows every one.
privacy_says() {
  local file="$1" text words
  shift
  [ -f "$file" ] || return 1
  text="$(published_text "$file")" || return 1
  for words in "$@"; do
    [[ "$text" == *"$words"* ]] || return 1
  done
}

# ---------------------------------------------------------- before docker --

# The whole count, or with --today the day rows of today and yesterday alone
# (the header, TODAY SO FAR).
TODAY_ONLY=''
case "$#:${1-}" in
  0:) ;;
  1:--today) TODAY_ONLY=1 ;;
  *) refuse "this script takes no argument but --today. Usage: ./deploy/compose/site-visits.sh [--today], from live's checkout." ;;
esac
[ -f "$ENV_FILE" ] ||
  refuse "no .env beside this script (${ENV_FILE}). The visits counted are www.ownpace.eu's, live's copy of the site, from live's checkout."
stack_is_live "$ENV_FILE" ||
  refuse "${ENV_FILE} does not carry ${STACK_KIND_KEY} with live's value. Only live's copy of the site, www.ownpace.eu, is counted; the OTA site is not. Its value, if any, is not printed."
# Prints its own reason when it refuses (env-read.sh).
COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" ||
  refuse "the project this checkout drives could not be settled (the reason is above)."
switch="$(www_live_switch "$ENV_FILE")" ||
  refuse "${WWW_LIVE_KEY} in ${ENV_FILE} is neither true nor false. Its value is not printed." \
    "Set ${WWW_LIVE_KEY}=true once live serves www.ownpace.eu (docs/managed-bring-up.md, www.ownpace.eu: live's copy), or false."
if [ "$switch" != on ]; then
  say "${WWW_LIVE_KEY} is not true in live's .env: this checkout serves no site, so there is nothing to count. Nothing was read."
  exit 0
fi

# The owner's words (2026-10-05), as privacy 1.2 publishes them: §4.5's
# sentence and §5's purpose for the server logs, in both languages.
privacy_says "${LEGAL_DIR}/privacy.md" \
  'From these logs we also count visits to this website' \
  'counting visits in totals' ||
  refuse "site/legal/privacy.md in this checkout does not say that visits are counted (§4.5: \"From these logs we also count visits to this website ...\", and §5's purpose \"and counting visits in totals\"), or says it only in a comment. Nothing is counted before the site publishes it: deploy a tag that carries privacy 1.2 (workplan 0139)."
privacy_says "${LEGAL_DIR}/privacy.nl.md" \
  'Uit deze logs tellen we ook bezoeken aan deze website' \
  'bezoeken in totalen tellen' ||
  refuse "site/legal/privacy.nl.md in this checkout does not say that visits are counted (§4.5: \"Uit deze logs tellen we ook bezoeken aan deze website ...\", and §5's purpose \"en bezoeken in totalen tellen\"), or says it only in a comment. Nothing is counted before the site publishes it: deploy a tag that carries privacy 1.2 (workplan 0139)."

SITE_PROJECT="${COMPOSE_PROJECT}-www"
VISITS_DIR="${HOME}/.persistent/${COMPOSE_PROJECT}/site-visits"
# As printed: the home directory as ~, a path to paste, not a user name.
SHOWN_DIR="~/.persistent/${COMPOSE_PROJECT}/site-visits"
# This checkout's own stack, for psql in its postgres service (the day totals).
COMPOSE=(docker compose -f "${SCRIPT_DIR}/managed.yml" --env-file "${ENV_FILE}")

# The reports are this account's alone, and so is the run's directory.
umask 077
mkdir -p "$VISITS_DIR" || fail "${SHOWN_DIR} could not be made."
chmod 700 "$VISITS_DIR" || fail "${SHOWN_DIR} could not be made this account's alone."

# A run's directory that a killed run left behind: a run lasts minutes (the
# daily duty stops one at 20), so one older than an hour is nobody's. It holds
# counts and a report of totals at most, never a line of the log.
find "$VISITS_DIR" -maxdepth 1 -type d -name '.work.*' -mmin +60 -exec rm -rf {} + ||
  fail "an old run's directory in ${SHOWN_DIR} could not be removed."

WORK="$(mktemp -d "${VISITS_DIR}/.work.XXXXXX")" || fail "no working directory could be made in ${SHOWN_DIR}."
trap 'rm -rf "$WORK"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# ------------------------------------------------------------- the filter --
#
# One access line of ownpace_site (www-nginx.conf), split on `"`: nginx writes
# a `"` inside a field as \x22, so a quoted field holds none, and a line has
# nine pieces:
#
#   1 `<addr> - <user> [<time>] `   2 request   3 ` <status> <bytes> `
#   4 referer   5 ` `   6 user agent   7 ` `   8 X-Forwarded-For   9 ``
#
# <user> is $remote_user: nginx fills it from any Basic Authorization header,
# though the site asks for none, and escapes only quotes, backslashes and bytes
# below 32 or above 126, so a visitor can put spaces and brackets in it, a text
# or a time of their own (#1675). So the time is nginx's $time_local where nginx
# writes it, at the END of piece 1, in its exact shape (dd/Mon/yyyy:hh:mm:ss
# +zzzz, bracket expressions only, for mawk), and never the first bracketed
# group, which a user can supply. The user itself is never handed on.
# A line of any other shape (the image's start-up lines, a piece 1 that does
# not end in that time) is not an access line.
# What it hands on is the combined format, a number for a host and no user:
#
#   v1 - - [<time>] "<method> <path> <protocol>" <status> <bytes> "<site>" "<user agent>"
#
# In POSIX awk, for the machine's own (mawk on Ubuntu).
FILTER='
function request(line, status,    n, rq, path) {
  n = split(line, rq, " ")
  if (n != 3 || rq[1] !~ /^(GET|HEAD|POST|PUT|DELETE|OPTIONS|PATCH)$/ || rq[3] !~ /^HTTP\/[0-9](\.[0-9])?$/)
    return "/(not shown)"
  path = rq[2]
  sub(/[?#].*$/, "", path)
  if (status !~ /^[23]/ || path !~ /^\/[A-Za-z0-9._\/-]*$/ || path ~ /\/\// || path ~ /(^|\/)\.\.?(\/|$)/)
    path = "/(not shown)"
  return rq[1] " " path " " rq[3]
}
function site(referer,    s, at, scheme, host, bare) {
  if (!match(referer, /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\/?#]+/)) return "-"
  s = substr(referer, 1, RLENGTH)
  at = index(s, "://")
  scheme = substr(s, 1, at + 2)
  host = substr(s, at + 3)
  sub(/^.*@/, "", host)
  bare = host
  sub(/:[0-9]*$/, "", bare)
  if (host ~ /^\[/ || bare ~ /^[0-9.]+$/ || bare ~ /[0-9]+[.-][0-9]+[.-][0-9]+[.-][0-9]+/) return scheme "(an address)"
  if (host !~ /^[A-Za-z0-9.-]+(:[0-9]+)?$/) return "-"
  return scheme host
}
function word_kept(w,    at, v) {
  at = index(w, "/")
  if (at > 0) {
    v = substr(w, at + 1)
    match(v, /^[0-9.]*/)
    w = substr(w, 1, at) substr(v, 1, RLENGTH)
  }
  if (w ~ /[^A-Za-z0-9._:+\/-]/) return ""
  return w
}
function agent(ua,    i, n, c, out, w) {
  out = ""
  w = ""
  n = length(ua)
  for (i = 1; i <= n + 1; i++) {
    c = (i <= n) ? substr(ua, i, 1) : ""
    if (c == "" || c ~ /[ ;(),]/) {
      out = out word_kept(w) c
      w = ""
    } else
      w = w c
  }
  gsub(/  +/, " ", out)
  sub(/^ /, "", out)
  sub(/ $/, "", out)
  return (out == "") ? "-" : out
}
BEGIN { FS = "\""; counted = 0; direct = 0; probe = 0; other = 0; n = 0 }
{
  if (NF != 9 || $5 != " " || $7 != " " || $9 != "" ||
      $3 !~ /^ [0-9][0-9][0-9] [0-9]+ $/ ||
      $1 !~ /^[^ ]+ - .* \[[0-9][0-9]\/[A-Z][a-z][a-z]\/[0-9][0-9][0-9][0-9]:[0-9][0-9]:[0-9][0-9]:[0-9][0-9] [+-][0-9][0-9][0-9][0-9]\] $/) { other++; next }
  xff = $8
  if (xff == "" || xff == "-") { direct++; next }
  if ($6 ~ /^Gatus\//) { probe++; next }
  if (!(xff in seen)) seen[xff] = ++n
  # The same time, anchored at the end: the bracketed group nginx wrote last,
  # without the space after it.
  match($1, /\[[0-9][0-9]\/[A-Z][a-z][a-z]\/[0-9][0-9][0-9][0-9]:[0-9][0-9]:[0-9][0-9]:[0-9][0-9] [+-][0-9][0-9][0-9][0-9]\] $/)
  when = substr($1, RSTART, RLENGTH - 1)
  split($3, sb, " ")
  printf "v%d - - %s \"%s\" %s %s \"%s\" \"%s\"\n", seen[xff], when, request($2, sb[1]), sb[1], sb[2], site($4), agent($6)
  counted++
}
END { printf "%d %d %d %d %d\n", counted, direct, probe, other, n > counts }
'

# ------------------------------------------- the totals by day and by week --
#
# The header says what they hold. Four programs, in POSIX awk for the
# machine's own (mawk), run with LC_ALL=C: dates in integers, the counter,
# the merge into the file kept, and the page drawn from it.
IFS= read -r -d '' DATES <<'AWK' || true
# Days counted from 1970-01-01 (day 0, a Thursday), and back (H. Hinnant's
# days_from_civil and civil_from_days), in integers only: POSIX awk has no
# date functions, and mawk none of gawk's.
function dfc(y, m, d,    era, yoe, doy, doe) {
  if (m <= 2) y--
  era = int((y >= 0 ? y : y - 399) / 400)
  yoe = y - era * 400
  doy = int((153 * (m > 2 ? m - 3 : m + 9) + 2) / 5) + d - 1
  doe = yoe * 365 + int(yoe / 4) - int(yoe / 100) + doy
  return era * 146097 + doe - 719468
}
function ymd(z,    era, doe, yoe, y, doy, mp, d, m) {
  z += 719468
  era = int((z >= 0 ? z : z - 146096) / 146097)
  doe = z - era * 146097
  yoe = int((doe - int(doe / 1460) + int(doe / 36524) - int(doe / 146096)) / 365)
  y = yoe + era * 400
  doy = doe - (365 * yoe + int(yoe / 4) - int(yoe / 100))
  mp = int((5 * doy + 2) / 153)
  d = doy - int((153 * mp + 2) / 5) + 1
  m = mp < 10 ? mp + 3 : mp - 9
  if (m <= 2) y++
  return sprintf("%04d-%02d-%02d", y, m, d)
}
function dnum(s) { return dfc(substr(s, 1, 4) + 0, substr(s, 6, 2) + 0, substr(s, 9, 2) + 0) }
# 0 is Monday.
function wday(z) { return ((z % 7) + 10) % 7 }
# The ISO week of a day: the year of its week's Thursday, and that Thursday's week.
function isoweek(z,    th, y) {
  th = z - wday(z) + 3
  y = substr(ymd(th), 1, 4) + 0
  return sprintf("%04d-W%02d", y, int((th - dfc(y, 1, 1)) / 7) + 1)
}
AWK

IFS= read -r -d '' COUNTER <<'AWK' || true
# THE COUNTER: the filter's own lines in, totals out. A line in is
#   v<n> - - [<dd/Mon/yyyy:hh:mm:ss +zzzz>] "<request>" <status> <bytes> "<site>" "<browser>"
# with no " inside a piece (the filter writes none), so it splits on " into
# seven pieces. What comes out names no visitor's number and no browser
# string: per day of the log, the visits, page views and pages not found;
# per ISO week, the page views per page and the visits per site, browser
# and system, a name under 3 in a week counted under (other).
function robot(u) {
  if (u == "" || u == "-") return 1
  u = tolower(u)
  return u ~ /bot|crawl|spider|slurp|preview|curl|wget|python|go-http|okhttp|java\/|headless|lighthouse|monitor|uptime|scrapy|axios|node-fetch|httpclient|libwww|facebookexternalhit|scanner|zgrab|masscan|nmap/
}
function source(s,    h) {
  if (s == "" || s == "-") return "(no source)"
  h = s
  sub(/^[A-Za-z][A-Za-z0-9+.-]*:\/\//, "", h)
  if (h == "(an address)") return h
  sub(/:[0-9]*$/, "", h)
  h = tolower(h)
  if (h == "www.ownpace.eu" || h == "ownpace.eu") return "(no source)"
  if (h !~ /^[a-z0-9][a-z0-9.-]*$/) return "(other)"
  return h
}
function browser(u) {
  if (u ~ /Edg(e|A|iOS)?\//) return "Edge"
  if (u ~ /OPR\/|Opera/) return "Opera"
  if (u ~ /SamsungBrowser\//) return "Samsung Internet"
  if (u ~ /Firefox\/|FxiOS\//) return "Firefox"
  if (u ~ /Chrome\/|CriOS\/|Chromium\//) return "Chrome"
  if (u ~ /Safari\//) return "Safari"
  return "(other)"
}
function os_of(u) {
  if (u ~ /Android/) return "Android"
  if (u ~ /iPhone|iPad|iPod/) return "iOS"
  if (u ~ /Windows/) return "Windows"
  if (u ~ /CrOS/) return "ChromeOS"
  if (u ~ /Macintosh|Mac OS X/) return "macOS"
  if (u ~ /Linux|X11/) return "Linux"
  return "(other)"
}
function out(period, kind, name, n) { printf "%s\t%s\t%s\t%s\t%d\n", period, report, kind, name, n }
function fold(a, kind,    k, two, oth) {
  for (k in a) {
    split(k, two, SUBSEP)
    if (a[k] < 3 || two[2] == "(other)") oth[two[1]] += a[k]
    else out(two[1], kind, two[2], a[k])
  }
  for (k in oth) out(k, kind, "(other)", oth[k])
}
BEGIN { FS = "\""; MON = "JanFebMarAprMayJunJulAugSepOctNovDec" }
{
  if (NF != 7) next
  if ($1 !~ /^v[0-9]+ - - \[[0-9][0-9]\/[A-Z][a-z][a-z]\/[0-9][0-9][0-9][0-9]:[0-9][0-9]:[0-9][0-9]:[0-9][0-9] [+-][0-9][0-9][0-9][0-9]\] $/) next
  at = index($1, "[")
  mi = index(MON, substr($1, at + 4, 3))
  if (mi == 0 || (mi - 1) % 3 != 0) next
  day = sprintf("%s-%02d-%s", substr($1, at + 8, 4), (mi + 2) / 3, substr($1, at + 1, 2))
  who = substr($1, 1, index($1, " ") - 1)
  split($3, sb, " ")
  ua = $6
  if (robot(ua)) next
  if (sb[1] == "404") notfound[day]++
  if (split($2, rq, " ") != 3 || rq[1] != "GET" || (sb[1] != "200" && sb[1] != "304")) next
  if (rq[2] !~ /^\/([A-Za-z0-9._-]+\/)*([A-Za-z0-9._-]+\.html)?$/) next
  views[day]++
  if (!(day in week)) week[day] = isoweek(dnum(day))
  w = week[day]
  pages[w SUBSEP rq[2]]++
  k = who SUBSEP ua SUBSEP day
  if (k in seen) next
  seen[k] = 1
  visits[day]++
  sites[w SUBSEP source($4)]++
  browsers[w SUBSEP browser(ua)]++
  systems[w SUBSEP os_of(ua)]++
}
END {
  for (d in visits) out(d, "visits", "-", visits[d])
  for (d in views) out(d, "views", "-", views[d])
  for (d in notfound) out(d, "notfound", "-", notfound[d])
  fold(pages, "page")
  fold(sites, "source")
  fold(browsers, "browser")
  fold(systems, "system")
}
AWK

IFS= read -r -d '' MERGE <<'AWK' || true
# THE MERGE: this run's lines (the first file) and the totals kept so
# far, by group: a period, a report and a kind. A group this run counted
# replaces the kept one, unless its total went down, which only a log that
# lost its start can do: then the kept one stays. Every other group stays as
# it was, word for word. A kept line of another shape stops it: nothing is
# written over a file it cannot read.
BEGIN { FS = "\t" }
/^#/ { next }
NF != 5 || $5 !~ /^[0-9]+$/ || $1 !~ /^[0-9][0-9][0-9][0-9]-([0-9][0-9]-[0-9][0-9]|W[0-9][0-9])$/ { bad++; next }
{
  g = $1 FS $2 FS $3
  if (FILENAME == ARGV[1]) { nt[g] += $5; nl[g] = nl[g] $0 "\n" }
  else { kt[g] += $5; kl[g] = kl[g] $0 "\n" }
}
END {
  if (bad) exit 3
  for (g in kl) if (!(g in nl) || nt[g] < kt[g]) printf "%s", kl[g]
  for (g in nl) if (!(g in kl) || nt[g] >= kt[g]) printf "%s", nl[g]
}
AWK

IFS= read -r -d '' TRENDS <<'AWK' || true
# THE PAGE: the totals file in, the body of trends.html out. `today` is the
# run's own date (UTC); the newest day shown is the day before, the newest
# whole one. Every name is escaped; nothing is loaded from elsewhere.
function esc(s) {
  gsub(/&/, "\\&amp;", s); gsub(/</, "\\&lt;", s); gsub(/>/, "\\&gt;", s)
  gsub(/"/, "\\&quot;", s); gsub(/'/, "\\&#39;", s)
  return s
}
function fmt(n,    s, o) {
  s = sprintf("%d", n); o = ""
  while (length(s) > 3) { o = "," substr(s, length(s) - 2) o; s = substr(s, 1, length(s) - 3) }
  return s o
}
function short(z,    t) { t = ymd(z); return (substr(t, 9, 2) + 0) " " MN[substr(t, 6, 2) + 0] }
function long(z) { return short(z) " " substr(ymd(z), 1, 4) }
function dlabel(z) { return WD[wday(z) + 1] " " short(z) }
function span(a, b) {
  if (a == b) return short(a)
  if (substr(ymd(a), 1, 7) == substr(ymd(b), 1, 7)) return (substr(ymd(a), 9, 2) + 0) "–" short(b)
  return short(a) " – " short(b)
}
function sum(A, a, b,    z, s) { s = 0; for (z = a; z <= b; z++) if (z in A) s += A[z]; return s }
function wv(kind, nm, m,    k) { k = isoweek(m) SUBSEP kind SUBSEP nm; return (k in W) ? W[k] : 0 }
function wsum(kind, nm, m0, m1,    m, s) { s = 0; for (m = m0; m <= m1; m += 7) s += wv(kind, nm, m); return s }
# The change on a period before, or a dash where there is no period before to compare.
function delta(a, b, upgood,    p) {
  if (b <= 0) return a > 0 && upgood != "" ? "<span class=\"d\">new</span>" : "<span class=\"d\">–</span>"
  p = (a - b) / b * 100
  if (p > -0.5 && p < 0.5) return "<span class=\"d\">±0%</span>"
  if (p > 0) return sprintf("<span class=\"d%s\">▲ %.0f%%</span>", upgood == "up" ? " up" : "", p)
  return sprintf("<span class=\"d\">▼ %.0f%%</span>", -p)
}
function weekline(vals, from,    i, hi, x, y, pts) {
  if (from > 7) return "<span></span>"
  hi = 0
  for (i = from; i <= 8; i++) if (vals[i] > hi) hi = vals[i]
  if (hi == 0) hi = 1
  pts = ""
  for (i = from; i <= 8; i++) {
    x = 2 + (i - 1) * 78 / 7; y = 21 - vals[i] / hi * 18
    pts = pts sprintf("%.1f,%.1f ", x, y)
  }
  return sprintf("<svg class=\"wk\" width=\"84\" height=\"24\" viewBox=\"0 0 84 24\" aria-hidden=\"true\"><polyline points=\"%s\"/><circle cx=\"%.1f\" cy=\"%.1f\" r=\"3.5\"/></svg>", pts, x, y)
}
# A ranked list for a kind (page or source): the names of the last 4 whole
# weeks, the 9 largest, and the rest with (other) in one row.
function ranked(kind, otherlabel,    k, two, n, i, j, t, c, list, cv, vals, cur, prev, row, oc, op) {
  n = 0
  for (k in NAMES) {
    split(k, two, SUBSEP)
    if (two[1] != kind || two[2] == "(other)") continue
    c = wsum(kind, two[2], L - 21, L)
    if (c <= 0) continue
    list[++n] = two[2]; cv[n] = c
  }
  for (i = 2; i <= n; i++) {
    t = list[i]; c = cv[i]; j = i - 1
    while (j >= 1 && (cv[j] < c || (cv[j] == c && list[j] > t))) { list[j + 1] = list[j]; cv[j + 1] = cv[j]; j-- }
    list[j + 1] = t; cv[j + 1] = c
  }
  row = ""
  for (i = 1; i <= n && i <= 9; i++) {
    for (j = 1; j <= 8; j++) vals[j] = wv(kind, list[i], L - 7 * (8 - j))
    cur = cv[i]; prev = wsum(kind, list[i], L - 49, L - 28)
    row = row "<li><span class=\"nm\">" esc(list[i]) "</span><span class=\"n\">" fmt(cur) "</span>" weekline(vals, FROM) (PREVOK ? delta(cur, prev, "up") : "<span class=\"d\">–</span>") "</li>\n"
  }
  oc = 0; op = 0
  for (j = 1; j <= 8; j++) {
    vals[j] = wv(kind, "(other)", L - 7 * (8 - j))
    for (i = 10; i <= n; i++) vals[j] += wv(kind, list[i], L - 7 * (8 - j))
  }
  oc = wsum(kind, "(other)", L - 21, L); op = wsum(kind, "(other)", L - 49, L - 28)
  for (i = 10; i <= n; i++) { oc += cv[i]; op += wsum(kind, list[i], L - 49, L - 28) }
  if (oc > 0 || op > 0)
    row = row "<li><span class=\"nm\">" otherlabel "</span><span class=\"n\">" fmt(oc) "</span>" weekline(vals, FROM) (PREVOK ? delta(oc, op, "up") : "<span class=\"d\">–</span>") "</li>\n"
  return row
}
# One whole split into parts, each name with its own colour every day.
function bar(title, n, names, vals, slots,    i, tot, s, blocks, legend, label) {
  tot = 0
  for (i = 1; i <= n; i++) tot += vals[i]
  if (tot == 0) return ""
  blocks = ""; legend = ""; label = ""
  for (i = 1; i <= n; i++) {
    if (vals[i] <= 0) continue
    s = vals[i] / tot * 100
    label = label (label == "" ? "" : ", ") esc(names[i]) sprintf(" %.0f%%", s)
    blocks = blocks sprintf("<span class=\"blk %s\" style=\"flex:%.2f\" title=\"%s: %.0f%%\">%s</span>", slots[i], s, esc(names[i]), s, s >= 9 ? sprintf("%.0f%%", s) : "")
    legend = legend "<li><i class=\"sw " slots[i] "\"></i>" esc(names[i]) (s >= 9 ? "" : sprintf(" %.0f%%", s)) "</li>"
  }
  return "<div class=\"seg\"><h3>" title "</h3><div class=\"bar\" role=\"img\" aria-label=\"" title ": " label "\">" blocks "</div><ul class=\"lg\">" legend "</ul></div>\n"
}
function fixed(title, kind, order, colours, m0, m1,    n, i, names, slots, vals) {
  n = split(order, names, "|"); split(colours, slots, "|")
  for (i = 1; i <= n; i++) vals[i] = wsum(kind, names[i], m0, m1)
  return bar(title, n, names, vals, slots)
}
function share(kind, a, b, m0, m1,    x, y) {
  x = wsum(kind, a, m0, m1); y = 0
  return x
}
BEGIN {
  FS = "\t"
  split("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec", MN, " ")
  split("Mon Tue Wed Thu Fri Sat Sun", WD, " ")
  first = -1
}
/^#/ { next }
NF == 5 {
  c = $5 + 0
  if ($1 ~ /^[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]$/) {
    z = dnum($1)
    if ($3 == "visits") V[z] += c
    else if ($3 == "views") P[z] += c
    else if ($3 == "notfound") NFD[z] += c
    if (first < 0 || z < first) first = z
  } else {
    W[$1 SUBSEP $3 SUBSEP $4] += c
    NAMES[$3 SUBSEP $4] = 1
    if ($3 == "page") PAGE[$4] = 1
  }
  REL[dnum(substr($2, 1, 10))] = 1
}
END {
  Y = dnum(today) - 1
  print "<h1>www.ownpace.eu · visits over time</h1>"
  if (first < 0 || first > Y) {
    print "<p class=\"sub\">Totals only, counted from the site's server log at each daily count. Nothing to show yet: the first whole day counted ends tonight, and is shown from tomorrow.</p>"
    exit
  }
  printf "<p class=\"sub\">Totals only, counted from the site's server log at each daily count. The newest whole day is %s; today is added tomorrow. Counted this way since %s; the report of each release, beside this page, holds the days before.</p>\n", esc(dlabel(Y)), esc(long(first))

  # The tiles: the last 7 whole days, and the 7 before.
  a1 = Y - 6; a0 = Y - 13
  v7 = sum(V, a1, Y); v7p = sum(V, a0, a1 - 1); p7 = sum(P, a1, Y); p7p = sum(P, a0, a1 - 1)
  full7 = first <= a1; prev7 = first <= a0
  print "<section class=\"tiles\">"
  if (full7)
    printf "<div class=\"tile hero\"><div class=\"lb\">Visits a day, last 7 days</div><div class=\"v\">%s</div><div>%s %s</div></div>\n", fmt(v7 / 7 + 0.5), prev7 ? delta(v7, v7p, "up") : "", prev7 ? sprintf("<span class=\"d\">on the 7 days before (%s a day)</span>", fmt(v7p / 7 + 0.5)) : "<span class=\"d\">No 7 days before to compare yet.</span>"
  else
    printf "<div class=\"tile hero\"><div class=\"lb\">Visits a day, last 7 days</div><div class=\"v\">–</div><div><span class=\"d\">Not enough days yet: the first 7 whole days end on %s.</span></div></div>\n", esc(dlabel(first + 6))
  printf "<div class=\"tile\"><div class=\"lb\">Page views, last 7 days</div><div class=\"v\">%s</div>%s</div>\n", fmt(p7), full7 && prev7 ? delta(p7, p7p, "up") : "<span class=\"d\">–</span>"
  printf "<div class=\"tile\"><div class=\"lb\">Pages per visit, last 7 days</div><div class=\"v\">%s</div><span class=\"d\">%s</span></div>\n", (v7 > 0) ? sprintf("%.1f", p7 / v7) : "–", (prev7 && v7p > 0) ? sprintf("was %.1f", p7p / v7p) : "–"
  printf "<div class=\"tile\"><div class=\"lb\">Since %s</div><div class=\"v\">%s <small>visits</small></div><span class=\"d\">%s page views</span></div>\n", esc(short(first)), fmt(sum(V, first, Y)), fmt(sum(P, first, Y))
  print "</section>"

  # The days: the last 56, or fewer while there are fewer.
  s = first > Y - 55 ? first : Y - 55; N = Y - s + 1
  m = 0
  for (z = s; z <= Y; z++) if ((z in V) && V[z] > m) m = V[z]
  step = 1
  while (m / step > 5) { if (m / (step * 2) <= 5) { step *= 2; break } if (m / (step * 5) <= 5) { step *= 5; break } step *= 10 }
  ymax = step * int((m + step - 1) / step); if (ymax < step) ymax = step
  print "<section class=\"card\"><h2>Visits per day</h2><p class=\"note\">The line runs on through every release: the days around a deploy add up the report before and the report after.</p>"
  printf "<div class=\"chart\" role=\"img\" aria-label=\"Visits per day from %s to %s, %s in all. The numbers are in the table below.\">", esc(short(s)), esc(short(Y)), fmt(sum(V, s, Y))
  for (t = 0; t <= ymax; t += step) printf "<div class=\"g%s\" style=\"bottom:%.2f%%\"><span>%s</span></div>", t == 0 ? " base" : "", t / ymax * 100, fmt(t)
  printf "<div class=\"cols\">"
  for (z = s; z <= Y; z++) printf "<div class=\"col\" title=\"%s: %s visits, %s page views\"><span style=\"height:%.2f%%\"></span></div>", esc(dlabel(z)), fmt((z in V) ? V[z] : 0), fmt((z in P) ? P[z] : 0), ((z in V) ? V[z] : 0) / ymax * 100
  printf "</div>"
  pts = ""; np = 0
  for (z = s; z <= Y; z++) if (z - 6 >= first) { np++; pts = pts sprintf("%.1f,%.2f ", (z - s + 0.5) * 10, 100 - sum(V, z - 6, z) / 7 / ymax * 100) }
  if (np >= 2) printf "<svg class=\"avg\" viewBox=\"0 0 %d 100\" preserveAspectRatio=\"none\" aria-hidden=\"true\"><polyline class=\"halo\" vector-effect=\"non-scaling-stroke\" points=\"%s\"/><polyline class=\"line\" vector-effect=\"non-scaling-stroke\" points=\"%s\"/></svg>", N * 10, pts, pts
  for (z in REL) if (z + 0 >= s && z + 0 <= Y) printf "<div class=\"rel\" style=\"left:%.3f%%\" title=\"%s: a new release went live\"></div>", (z - s + 0.5) / N * 100, esc(dlabel(z + 0))
  print "</div>"
  printf "<div class=\"xl\">"
  k = 0
  for (z = s; z <= Y; z++) if (wday(z) == 0) printf "<span class=\"%s\" style=\"left:%.3f%%\">%s</span>", (k++ % 2) ? "alt" : "", (z - s + 0.5) / N * 100, esc(short(z))
  print "</div>"
  print "<ul class=\"legend\"><li><i class=\"k-col\"></i>Each day</li><li><i class=\"k-avg\"></i>Average of the last 7 days</li><li><i class=\"k-rel\"></i>A new release went live</li></ul>"
  print "<details><summary>The numbers, day by day</summary><div class=\"scroll\"><table><thead><tr><th scope=\"col\">Day</th><th scope=\"col\">Visits</th><th scope=\"col\">Page views</th><th scope=\"col\">Not found</th></tr></thead><tbody>"
  for (z = Y; z >= s; z--) printf "<tr><th scope=\"row\">%s</th><td>%s</td><td>%s</td><td>%s</td></tr>\n", esc(dlabel(z)), fmt((z in V) ? V[z] : 0), fmt((z in P) ? P[z] : 0), fmt((z in NFD) ? NFD[z] : 0)
  print "</tbody></table></div></details></section>"

  # The weeks, Monday to Sunday: the last 8, this one so far.
  mY = Y - wday(Y)
  print "<section class=\"card\"><h2>Week by week</h2><p class=\"note\">Monday to Sunday. Change: visits, on the week before, where both weeks are whole.</p><table><thead><tr><th scope=\"col\">Week</th><th scope=\"col\">Visits</th><th scope=\"col\">Views</th><th scope=\"col\">Per visit</th><th scope=\"col\">Change</th></tr></thead><tbody>"
  for (k = 7; k >= 0; k--) {
    mo = mY - 7 * k
    if (mo + 6 < first) continue
    a = mo < first ? first : mo; b = mo + 6 > Y ? Y : mo + 6
    vw = sum(V, a, b); pw = sum(P, a, b)
    whole = a == mo && b == mo + 6
    lab = esc(span(a, b)) (b < mo + 6 ? " <em>so far</em>" : (a > mo ? " <em>part</em>" : ""))
    ch = whole && mo - 7 >= first ? delta(vw, sum(V, mo - 7, mo - 1), "up") : "<span class=\"d\">–</span>"
    printf "<tr><th scope=\"row\">%s</th><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>\n", lab, fmt(vw), fmt(pw), (vw > 0) ? sprintf("%.1f", pw / vw) : "–", ch
  }
  print "</tbody></table></section>"

  # The last 4 whole weeks, and the 4 before.
  L = wday(Y) == 6 ? mY : mY - 7
  PREVOK = L - 49 >= first
  FROM = 1
  while (FROM <= 8 && L - 7 * (8 - FROM) + 6 < first) FROM++
  if (L + 6 < first) {
    printf "<section class=\"card\"><h2>Pages, sources and browsers</h2><p class=\"note\">Not enough weeks yet: the first whole week counted ends on %s.</p></section>\n", esc(dlabel(L + 13))
  } else {
    print "<section class=\"card\"><h2>Pages people read</h2><p class=\"note\">Page views in the last 4 whole weeks, the trend over 8 weeks, and the change on the 4 weeks before.</p><div class=\"rkhead\"><span>Page</span><span>Views</span><span>8 weeks</span><span>Change</span></div><ul class=\"rk\">"
    printf "%s", ranked("page", "(other pages)")
    print "</ul></section>"
    print "<section class=\"card\"><h2>Where visits came from</h2><p class=\"note\">The site a visitor clicked through from, by its name only. “No source”: typed, a bookmark, an e-mail, an app, or a link on this site itself.</p><div class=\"rkhead\"><span>From</span><span>Visits</span><span>8 weeks</span><span>Change</span></div><ul class=\"rk\">"
    printf "%s", ranked("source", "(other sites)")
    print "</ul></section>"
    # Phones and tablets, and Dutch pages, now and in the 4 weeks before.
    ph = wsum("system", "Android", L - 21, L) + wsum("system", "iOS", L - 21, L); st = 0
    split("Android|iOS|Windows|macOS|Linux|ChromeOS|(other)", sn, "|")
    for (i = 1; i <= 7; i++) st += wsum("system", sn[i], L - 21, L)
    php = wsum("system", "Android", L - 49, L - 28) + wsum("system", "iOS", L - 49, L - 28); stp = 0
    for (i = 1; i <= 7; i++) stp += wsum("system", sn[i], L - 49, L - 28)
    nl = 0; en = 0; nlp = 0; enp = 0
    for (p in PAGE) {
      if (p == "(other)") continue
      if (substr(p, 1, 4) == "/nl/") { nl += wsum("page", p, L - 21, L); nlp += wsum("page", p, L - 49, L - 28) }
      else { en += wsum("page", p, L - 21, L); enp += wsum("page", p, L - 49, L - 28) }
    }
    print "<section class=\"card\"><h2>Phone or computer, and which language</h2>"
    printf "<p class=\"note\">Last 4 whole weeks. Phones and tablets: %s of visits%s. Dutch pages: %s of page views%s; pages counted under “other” are left out of the language.</p>\n", (st > 0) ? sprintf("%.0f%%", ph / st * 100) : "–", (PREVOK && stp > 0) ? sprintf(" (was %.0f%%)", php / stp * 100) : "", (nl + en > 0) ? sprintf("%.0f%%", nl / (nl + en) * 100) : "–", (PREVOK && nlp + enp > 0) ? sprintf(" (was %.0f%%)", nlp / (nlp + enp) * 100) : ""
    printf "%s", fixed("System", "system", "Android|iOS|Windows|macOS|Linux|ChromeOS|(other)", "s1|s2|s3|s4|s5|so|so", L - 21, L)
    printf "%s", fixed("Browser", "browser", "Chrome|Safari|Firefox|Edge|Samsung Internet|Opera|(other)", "s1|s2|s3|s4|s5|so|so", L - 21, L)
    ln[1] = "Dutch pages"; ln[2] = "English pages"; lv[1] = nl; lv[2] = en; ls[1] = "s1"; ls[2] = "s2"
    printf "%s", bar("Language of the page", 2, ln, lv, ls)
    print "</section>"
    printf "<section class=\"card\"><h2>Pages not found</h2><p><strong>%s</strong> in the last 4 whole weeks%s. A rise means a link somewhere points to a page that is not there. Which address was asked is never shown: it can be text a visitor typed.</p></section>\n", fmt(sum(NFD, L - 21, L + 6)), PREVOK ? sprintf(" <span class=\"d\">(%s the 4 weeks before)</span>", fmt(sum(NFD, L - 49, L - 22))) : ""
  }

  print "<section class=\"card\"><h2>What this page never holds</h2><ul class=\"never\">"
  print "<li>No address and no number per visitor: those exist only while the daily count runs.</li>"
  print "<li>No visit as a whole: pages, sources, browsers and systems are each counted on their own, never together.</li>"
  print "<li>No hours, and no campaign tags: the part of a link after its question mark is never read.</li>"
  print "<li>A page, a site, a browser or a system with fewer than 3 in a week is counted under “other”.</li>"
  print "</ul></section>"
  print "<footer><p><strong>How it is counted.</strong> A visit is one browser on one day that opened at least one page; more pages that day count once. A person who comes back on three days makes three visits: nobody is followed from one day to the next, so there is no count of different people per week or month.</p>"
  print "<p>Page views are pages opened: an address ending in / or .html, answered 200 or 304. Images and styles are left out, and so are robots (a fixed list of names in the browser string, and requests that give none), the status page's check and the server's own checks.</p>"
  print "<p>Days are the server log's own days (UTC). A day split by a release adds up the report before and the report after. A day or a week whose count went down, because the log lost its start, keeps the count it had.</p></footer>"
}
AWK

# The page's head: its colours for light and dark, and nothing from elsewhere.
IFS= read -r -d '' TRENDS_HEAD <<'HTML' || true
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Visits over time</title>
<style>
:root {
  color-scheme: light;
  --plane:#f9f9f9; --surface:#ffffff; --ink:#191919; --ink-2:#666666; --grid:#e7e7e7; --axis:#c2c2c2;
  --ring:rgba(11,11,11,.10); --accent:#257de0; --col:#84b9f3; --up:#006c10;
  --s1:#257de0; --s2:#f47230; --s3:#00b894; --s4:#f2a600; --s5:#ee7fac; --so:#c2c2c2;
  --on-s:#ffffff; --on-s4:#0b0b0b; --on-so:#191919; --lift:brightness(.9);
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
    --plane:#0b0b0b; --surface:#191919; --ink:#efefef; --ink-2:#9c9c9c; --grid:#303030; --axis:#474747;
    --ring:rgba(255,255,255,.10); --accent:#338ced; --col:#1757ac; --up:#53c556;
    --s1:#338ced; --s2:#e76624; --s3:#00a888; --s4:#d28e05; --s5:#e24d8b; --so:#474747;
    --on-s:#ffffff; --on-s4:#ffffff; --on-so:#efefef; --lift:brightness(1.3);
  }
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --plane:#0b0b0b; --surface:#191919; --ink:#efefef; --ink-2:#9c9c9c; --grid:#303030; --axis:#474747;
  --ring:rgba(255,255,255,.10); --accent:#338ced; --col:#1757ac; --up:#53c556;
  --s1:#338ced; --s2:#e76624; --s3:#00a888; --s4:#d28e05; --s5:#e24d8b; --so:#474747;
  --on-s:#ffffff; --on-s4:#ffffff; --on-so:#efefef; --lift:brightness(1.3);
}
* { box-sizing:border-box; }
body { margin:0; background:var(--plane); color:var(--ink); font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif; }
main { max-width:760px; margin:0 auto; padding:16px; }
h1 { font-size:22px; line-height:1.25; margin:0 0 4px; }
h2 { font-size:16px; margin:0 0 2px; }
h3 { font-size:14px; margin:0 0 6px; }
.sub, .note { color:var(--ink-2); font-size:13px; margin:0 0 12px; }
.card { background:var(--surface); border-radius:12px; box-shadow:0 0 0 1px var(--ring); padding:16px; margin:12px 0; }
.card p { margin:4px 0 0; }
.tiles { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin:12px 0; }
.tile { background:var(--surface); border-radius:12px; box-shadow:0 0 0 1px var(--ring); padding:12px 14px; }
.tile.hero { grid-column:1 / -1; }
.tile .lb { color:var(--ink-2); font-size:13px; }
.tile .v { font-size:26px; font-weight:600; line-height:1.2; margin:2px 0; }
.tile.hero .v { font-size:48px; }
.tile .v small { font-size:15px; font-weight:400; color:var(--ink-2); }
.d { color:var(--ink-2); font-size:13px; }
.d.up { color:var(--up); }
.chart { position:relative; height:210px; margin:18px 4px 0 40px; }
.g { position:absolute; left:0; right:0; height:0; border-top:1px solid var(--grid); }
.g.base { border-top-color:var(--axis); }
.g span { position:absolute; left:-40px; width:34px; text-align:right; top:-8px; font-size:11px; color:var(--ink-2); font-variant-numeric:tabular-nums; }
.cols { position:absolute; inset:0; display:flex; align-items:flex-end; }
.col { flex:1 1 0; height:100%; display:flex; align-items:flex-end; justify-content:center; }
.col span { display:block; width:min(calc(100% - 2px), 70%, 24px); background:var(--col); border-radius:3px 3px 0 0; }
.col:hover span { filter:var(--lift); }
.avg { position:absolute; inset:0; width:100%; height:100%; overflow:visible; pointer-events:none; }
.avg .halo { fill:none; stroke:var(--surface); stroke-width:5; stroke-linejoin:round; stroke-linecap:round; }
.avg .line { fill:none; stroke:var(--accent); stroke-width:2; stroke-linejoin:round; stroke-linecap:round; }
.rel { position:absolute; top:-10px; bottom:0; width:12px; margin-left:-6px; }
.rel::before { content:""; position:absolute; left:5.5px; top:10px; bottom:0; border-left:1px solid var(--ink-2); opacity:.45; }
.rel::after { content:"▾"; position:absolute; left:0; width:12px; top:-4px; text-align:center; font-size:11px; color:var(--ink-2); }
.xl { position:relative; height:18px; margin:4px 4px 0 40px; font-size:11px; color:var(--ink-2); }
.xl span { position:absolute; transform:translateX(-50%); white-space:nowrap; }
.legend { display:flex; flex-wrap:wrap; gap:6px 16px; margin:10px 0 0; padding:0; list-style:none; font-size:13px; color:var(--ink-2); }
.legend i { display:inline-block; vertical-align:middle; margin-right:6px; }
.k-col { width:10px; height:12px; background:var(--col); border-radius:2px 2px 0 0; }
.k-avg { width:16px; height:2px; background:var(--accent); border-radius:1px; }
.k-rel { width:0; height:12px; border-left:1px solid var(--ink-2); }
details { margin-top:10px; font-size:13px; }
summary { cursor:pointer; color:var(--ink-2); }
.scroll { max-height:260px; overflow:auto; margin-top:6px; }
table { width:100%; border-collapse:collapse; font-size:13px; }
th, td { padding:6px 4px; border-bottom:1px solid var(--grid); text-align:right; font-variant-numeric:tabular-nums; }
th:first-child { text-align:left; font-weight:400; }
thead th { color:var(--ink-2); font-weight:400; }
em { color:var(--ink-2); font-style:normal; }
ul.rk { list-style:none; margin:8px 0 0; padding:0; }
ul.rk li, .rkhead { display:grid; grid-template-columns:1fr 52px 84px 58px; align-items:center; gap:8px; }
ul.rk li { padding:6px 0; border-bottom:1px solid var(--grid); }
ul.rk .nm { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:12.5px; overflow-wrap:anywhere; }
ul.rk .n, ul.rk .d { text-align:right; }
.rkhead { font-size:12px; color:var(--ink-2); margin-top:8px; }
.rkhead span:not(:first-child) { text-align:right; }
.wk polyline { fill:none; stroke:var(--ink-2); stroke-width:1.5; stroke-linejoin:round; stroke-linecap:round; }
.wk circle { fill:var(--accent); stroke:var(--surface); stroke-width:1.5; }
.seg { margin:14px 0 0; }
.seg .bar { display:flex; gap:2px; height:28px; }
.blk { display:flex; align-items:center; padding-left:6px; border-radius:4px; font-size:12px; font-weight:600; color:var(--on-s); min-width:0; overflow:hidden; white-space:nowrap; }
.s1 { background:var(--s1); } .s2 { background:var(--s2); } .s3 { background:var(--s3); }
.s4 { background:var(--s4); } .s5 { background:var(--s5); } .so { background:var(--so); }
.blk.s4 { color:var(--on-s4); } .blk.so { color:var(--on-so); }
ul.lg { display:flex; flex-wrap:wrap; gap:4px 14px; list-style:none; margin:6px 0 0; padding:0; font-size:13px; color:var(--ink-2); }
ul.lg i { display:inline-block; width:10px; height:10px; border-radius:2px; margin-right:5px; vertical-align:-1px; }
ul.never { margin:6px 0 0; padding-left:18px; }
footer { color:var(--ink-2); font-size:13px; padding:4px 2px 24px; }
footer p { margin:6px 0; }
@media (max-width:520px) {
  .tiles { grid-template-columns:1fr 1fr; }
  .tiles .tile:last-child { grid-column:1 / -1; }
  .tile.hero .v { font-size:44px; }
  .xl span.alt { display:none; }
  ul.rk li, .rkhead { grid-template-columns:1fr 42px 64px 52px; gap:6px; }
  .wk { width:64px; }
  ul.rk .nm { font-size:12px; }
}
</style>
</head>
<body>
<main>
HTML

TOTALS_HEADER=(
  '# The visits to www.ownpace.eu, as totals only (deploy/compose/site-visits.sh, workplan 0183):'
  '# per day of the log, the visits, page views and pages not found; per ISO week, the page views'
  '# per page and the visits per site, browser and system. Tab-separated: period, report, kind,'
  '# name, count. Each run writes it again.'
)

# ------------------------------------------- the day totals, into live's database --
#
# The header says what is written and why (AND THE DAY TOTALS INTO LIVE'S
# DATABASE). DAY_TOTALS: lines of totals.tsv's shape in, one line a day out,
# the day and its visits, page views and pages not found summed over the
# reports; with -v from=<day>, that day and the days after it only.
IFS= read -r -d '' DAY_TOTALS <<'AWK' || true
BEGIN { FS = "\t" }
/^#/ { next }
$1 ~ /^[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]$/ && $5 ~ /^[0-9]+$/ && (from == "" || $1 >= from) {
  d[$1] = 1
  if ($3 == "visits") v[$1] += $5
  else if ($3 == "views") p[$1] += $5
  else if ($3 == "notfound") n[$1] += $5
}
END { for (k in d) printf "%s\t%d\t%d\t%d\n", k, v[k], p[k], n[k] }
AWK

# The upsert, in one transaction, as the image's owner. Its first statement
# stops the call when that role would not pass row security: the table FORCEs
# it with no policy, so any other owner would write nothing. A day's numbers
# never go down, as a group's in totals.tsv never does; when it was counted
# is this run's.
IFS= read -r -d '' DAY_ROWS_HEAD <<'SQL' || true
BEGIN;
DO $$
BEGIN
  IF NOT coalesce((SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user), false) THEN
    RAISE EXCEPTION 'site-visits: the role % does not pass row security on site_visit_day, and could write no day', current_user;
  END IF;
END
$$;
WITH written AS (
  INSERT INTO public.site_visit_day AS kept (day, visits, page_views, not_found, counted_at)
  VALUES
SQL
IFS= read -r -d '' DAY_ROWS_TAIL <<'SQL' || true
  ON CONFLICT (day) DO UPDATE
     SET visits = GREATEST(kept.visits, EXCLUDED.visits),
         page_views = GREATEST(kept.page_views, EXCLUDED.page_views),
         not_found = GREATEST(kept.not_found, EXCLUDED.not_found),
         counted_at = EXCLUDED.counted_at
  RETURNING 1
)
SELECT count(*) FROM written;
COMMIT;
SQL

# write_days <day lines> <what stays as it was> — the lines DAY_TOTALS makes
# into site_visit_day, and DAYS_WRITTEN how many. Fails the run, saying what
# is kept, when the database cannot be written or answers anything but the
# number of days it was sent. A day and three counts, from the counter's own
# integers, are all the SQL is given.
write_days() {
  local lines="$1" kept="$2" days values sql answer
  days="$(grep -c . <<<"$lines" || true)"
  values="$(LC_ALL=C awk -v q="'" 'BEGIN { FS = "\t" } { printf "%s    (%s%s%s, %d, %d, %d, now())", (NR > 1 ? ",\n" : ""), q, $1, q, $2, $3, $4 } END { print "" }' <<<"$lines")"
  sql="${DAY_ROWS_HEAD}${values}"$'\n'"${DAY_ROWS_TAIL%$'\n'}"
  if ! answer="$("${COMPOSE[@]}" exec -T postgres sh -c 'exec psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
    <<<"$sql" 2>"${WORK}/db.said")"; then
    own_address_redact "$ENV_FILE" <"${WORK}/db.said" >&2 ||
      say "  what psql and docker said could not be filtered, and is not shown."
    fail "the day totals could not be written to ${COMPOSE_PROJECT}'s database (psql's and docker's words above), so the support page does not show this count. ${kept} Run it again once the database answers."
  fi
  [[ "$answer" =~ ^[0-9]+$ ]] && [ "$answer" -eq "$days" ] ||
    fail "the database in ${COMPOSE_PROJECT} answered something that is not the ${days} day(s) it was sent, so what it holds is not known. ${kept}"
  DAYS_WRITTEN="$days"
}

# ------------------------------------------------------- each container ---

ids="$(docker ps -a --filter "label=com.docker.compose.project=${SITE_PROJECT}" --filter "label=com.docker.compose.service=www" --format '{{.ID}}')" ||
  fail "docker could not be asked which containers ${SITE_PROJECT} has (above)."
[ -n "$ids" ] ||
  fail "${WWW_LIVE_KEY} is true, and ${SITE_PROJECT} has no container, so there is no log to count. deploy-live.sh brings it up with each deploy of live; the daily duty site says what it finds."

# ------------------------------------------------------ GoAccess's image ---
#
# Built from this checkout before any log is read (the header, THE IMAGE).
# Docker's words name nothing of the log, which no build reads; they are shown
# only when the build fails, its last lines, without this machine's own
# addresses. --progress=plain, not --quiet: BuildKit's quiet mode drops each
# step's own output, so a failed `apk add` or compile would show only "did not
# complete successfully"; plain ends with the failed step's last lines.
# Not for today's count, which runs no GoAccess.
if [ -z "$TODAY_ONLY" ]; then
  built="$(docker build --progress=plain --tag "$GOACCESS_IMAGE" "$GOACCESS_CONTEXT" 2>&1)" || {
    own_address_redact "$ENV_FILE" <<<"$(tail -n 40 <<<"$built")" >&2 ||
      say "  docker's words could not be filtered, and are not shown."
    fail "GoAccess's image could not be built from deploy/compose/goaccess/Dockerfile (docker's last words above), so nothing was read. Its first build, and one after its pin moved, needs Docker Hub, Alpine's mirrors and github.com. ${SHOWN_DIR} is as it was."
  }
  say "GoAccess's image: ${GOACCESS_IMAGE}, built from deploy/compose/goaccess/Dockerfile."
fi

for id in $ids; do
  short="${id:0:12}"
  created="$(docker inspect --format '{{.Created}}' "$id")" ||
    fail "docker could not be asked when ${short} of ${SITE_PROJECT} was made (above)."
  # 2026-10-07T03:12:45.123456789Z: Docker gives it in UTC.
  [[ "$created" =~ ^([0-9]{4}-[0-9]{2}-[0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2}) ]] ||
    fail "docker gave ${short} of ${SITE_PROJECT} a creation time this does not read."
  made="${BASH_REMATCH[1]}"
  hhmmss="${BASH_REMATCH[2]}${BASH_REMATCH[3]}${BASH_REMATCH[4]}"
  since="${made} ${BASH_REMATCH[2]}:${BASH_REMATCH[3]} UTC"
  name="${made}-${hhmmss}-${short}.html"

  # Today's count: the log once, through the same filter, into the same
  # counter, under the same report's name, and nothing else.
  if [ -n "$TODAY_ONLY" ]; then
    if ! docker logs "$id" 2>/dev/null | awk -v counts=/dev/null "$FILTER" |
      LC_ALL=C awk -v report="${name%.html}" "${DATES}${COUNTER}" >>"${WORK}/new"; then
      fail "the reading of ${short}'s log for today's count failed. Nothing was written."
    fi
    continue
  fi

  counts="${WORK}/counts"
  statuses="${WORK}/statuses"
  tmp="${WORK}/report.html"
  rm -f "$counts" "$statuses" "$tmp"
  # The log streams from Docker through the filter into GoAccess: no copy of
  # it is written anywhere. stdout only: the container's stderr is nginx's
  # error log, which names a client's address on most lines, and is neither
  # read nor printed. What the filter and docker run say on stderr is held in
  # this variable, never in a file, and GoAccess's words are shown below only
  # where they quote nothing.
  set +e
  words="$(
    {
      docker logs "$id" 2>/dev/null | awk -v counts="$counts" "$FILTER" |
        docker run --rm -i --pull never --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
          --user 65534:65534 "$GOACCESS_IMAGE" "${GOACCESS_FLAGS[@]}" \
          "--html-report-title=www.ownpace.eu: visits from the server log since ${since}" \
          - >"$tmp"
      printf '%s %s %s\n' "${PIPESTATUS[@]}" >"$statuses"
    } 2>&1
  )"
  set -e
  read -r st_logs st_filter st_run <"$statuses" ||
    fail "the run on ${short}'s log left no status to read."
  if [ "$st_logs" -ne 0 ]; then
    fail "docker logs ${short} failed (exit ${st_logs}). Its words are not printed: Docker gives them back on the stream that carries nginx's error log, whose lines name visitors' addresses. ${SITE_PROJECT}'s state: ./deploy/compose/www-live.sh check"
  fi
  [ "$st_filter" -eq 0 ] && [ -s "$counts" ] ||
    fail "the filter could not read ${short}'s log (exit ${st_filter})."
  read -r counted direct probe other visitors <"$counts" ||
    fail "the filter's counts for ${short} could not be read."
  say "${SITE_PROJECT}, ${short}, made ${since}: ${counted} request(s) came through the public name, from ${visitors} address(es); ${direct} did not (the healthcheck, the deploy's own checks), ${probe} were the status page's probe, and ${other} line(s) were not requests. Only the first are counted."

  if [ "$st_run" -eq 125 ]; then
    # Docker's own: the container never started, so GoAccess read nothing,
    # and nothing of the log is in what docker says.
    own_address_redact "$ENV_FILE" <<<"$words" >&2 ||
      say "  docker's words could not be filtered, and are not shown."
    fail "docker could not run GoAccess (exit 125, docker's words above): ${GOACCESS_IMAGE}, built from deploy/compose/goaccess/Dockerfile and never pulled. ${SHOWN_DIR}/${name}, if there is one, is as it was."
  fi
  if [ "$st_run" -ne 0 ]; then
    # GoAccess quotes a piece of a line it could not read ('Token '...''). The
    # lines it is given hold no address and no text a visitor chose, but they
    # are rows of requests, and are not shown: only its lines with no quote.
    unquoted="$(grep -v "[\"']" <<<"$words" || true)"
    quoting="$(grep -c "[\"']" <<<"$words" || true)"
    own_address_redact "$ENV_FILE" <<<"$unquoted" >&2 ||
      say "  GoAccess's words could not be filtered, and are not shown."
    fail "GoAccess failed on ${short}'s log (exit ${st_run}, its words above). ${quoting} of GoAccess's lines quote the log, and are not shown. ${SHOWN_DIR}/${name}, if there is one, is as it was."
  fi

  if [ "$counted" -eq 0 ]; then
    rm -f "$tmp"
    say "  nothing to count yet: no report for ${short}."
    continue
  fi
  # Rule 9: a report that is not one is not a count.
  head_of_report="$(head -c 512 "$tmp")"
  [[ "$head_of_report" == *'<html'* ]] ||
    fail "GoAccess exited 0 and wrote not an HTML report for ${short}. ${SHOWN_DIR}/${name}, if there is one, is as it was."
  # The totals by day and by week (the header, AND TOTALS BY DAY AND BY
  # WEEK): the log again, through the same filter, into the counter, whose
  # lines name no visitor and no browser string. They wait in the run's
  # directory for the merge below.
  if ! docker logs "$id" 2>/dev/null | awk -v counts=/dev/null "$FILTER" |
    LC_ALL=C awk -v report="${name%.html}" "${DATES}${COUNTER}" >>"${WORK}/new"; then
    fail "the second reading of ${short}'s log, for the totals by day and by week, failed. ${SHOWN_DIR}/${name}, if there is one, is as it was, and so are totals.tsv and trends.html."
  fi
  mv -f "$tmp" "${VISITS_DIR}/${name}" || fail "the report could not be put in ${SHOWN_DIR}."
  say "  the report: ${SHOWN_DIR}/${name}"
done

# ------------------------------------------------------------ today so far --
#
# This run's lines merged with what totals.tsv keeps (MERGE), as the whole
# run merges them, and only today's and yesterday's days written: no file.
if [ -n "$TODAY_ONLY" ]; then
  : >>"${WORK}/new"
  kept="${VISITS_DIR}/totals.tsv"
  [ -f "$kept" ] || kept=/dev/null
  if ! LC_ALL=C awk "$MERGE" "${WORK}/new" "$kept" >"${WORK}/merged"; then
    fail "${SHOWN_DIR}/totals.tsv holds a line this run cannot read, so today's count was not written. Its lines are period, report, kind, name and count, separated by tabs."
  fi
  today="$(date -u +%Y-%m-%d)"
  [[ "$today" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] ||
    fail "today's date could not be read (date -u), so today's count was not written."
  yesterday="$(LC_ALL=C awk -v today="$today" "${DATES}"'BEGIN { print ymd(dnum(today) - 1) }')"
  day_lines="$(LC_ALL=C awk -v from="$yesterday" "$DAY_TOTALS" "${WORK}/merged" | LC_ALL=C sort)" ||
    fail "the day totals of today and yesterday could not be summed. Nothing was written."
  # Today is counted even when the log holds nothing of it yet: none so far.
  [[ $'\n'"${day_lines}" == *$'\n'"${today}"$'\t'* ]] || day_lines="${day_lines:+${day_lines}$'\n'}${today}"$'\t0\t0\t0'
  write_days "$day_lines" "No report, totals.tsv or trends.html was touched."
  shown="$(cut -f1 <<<"$day_lines" | paste -sd ' ' -)"
  say "today so far: the day totals of ${shown// / and } written to ${COMPOSE_PROJECT}'s database; no report, totals.tsv or trends.html was touched."
  exit 0
fi

say "every report in ${SHOWN_DIR}, one per container of the site; the newest is the current one."

# ------------------------------------------------- the totals and the page --
#
# This run's lines merged into the file kept (MERGE), then the page drawn
# from the whole of it (TRENDS). Both are written beside the reports in one
# move each, and only once both are whole. A run that counted nothing, with
# no file kept yet, writes neither.
#
# A container with nothing to count yet adds no line, so the file of this
# run's lines is made here, empty, and the merge reads it either way: live's
# first count after a deploy, on 2026-12-22, found the new container had served
# nobody through the public name yet, and the merge then failed on a file that
# was never made, blaming totals.tsv, and wrote no day.
: >>"${WORK}/new"
TOTALS="${VISITS_DIR}/totals.tsv"
if [ -s "${WORK}/new" ] || [ -f "$TOTALS" ]; then
  kept="$TOTALS"
  [ -f "$kept" ] || kept=/dev/null
  if ! LC_ALL=C awk "$MERGE" "${WORK}/new" "$kept" | LC_ALL=C sort >"${WORK}/merged"; then
    fail "${SHOWN_DIR}/totals.tsv holds a line this run cannot read, so it was not written over: it and trends.html are as they were. Its lines are period, report, kind, name and count, separated by tabs."
  fi
  { printf '%s\n' "${TOTALS_HEADER[@]}"; cat "${WORK}/merged"; } >"${WORK}/totals.tsv"
  today="$(date -u +%Y-%m-%d)"
  [[ "$today" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] ||
    fail "today's date could not be read (date -u), so trends.html was not drawn; totals.tsv and trends.html are as they were."
  if ! LC_ALL=C awk -v today="$today" "${DATES}${TRENDS}" "${WORK}/merged" >"${WORK}/body"; then
    fail "trends.html could not be drawn from the totals; totals.tsv and trends.html are as they were."
  fi
  { printf '%s\n' "$TRENDS_HEAD"; cat "${WORK}/body"; printf '</main>\n</body>\n</html>\n'; } >"${WORK}/trends.html"
  mv -f "${WORK}/totals.tsv" "$TOTALS" || fail "totals.tsv could not be put in ${SHOWN_DIR}."
  mv -f "${WORK}/trends.html" "${VISITS_DIR}/trends.html" || fail "trends.html could not be put in ${SHOWN_DIR}."
  lines="$(grep -vc '^#' "$TOTALS" || true)"
  say "the totals by day and by week: ${SHOWN_DIR}/totals.tsv (${lines} line(s)); the page drawn from them: ${SHOWN_DIR}/trends.html"

  # The day totals into live's database, once both files are written (the
  # header, AND THE DAY TOTALS INTO LIVE'S DATABASE).
  day_lines="$(LC_ALL=C awk "$DAY_TOTALS" "$TOTALS" | LC_ALL=C sort)" ||
    fail "the day totals of ${SHOWN_DIR}/totals.tsv could not be summed, so none was written to ${COMPOSE_PROJECT}'s database. totals.tsv and trends.html are written and kept."
  if [ -n "$day_lines" ]; then
    write_days "$day_lines" "totals.tsv and trends.html are written and kept: ${SHOWN_DIR}/totals.tsv and ${SHOWN_DIR}/trends.html."
    say "the day totals: ${DAYS_WRITTEN} day(s) written to ${COMPOSE_PROJECT}'s database, where the support page shows the last 28."
  fi
fi
