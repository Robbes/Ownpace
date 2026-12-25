#!/usr/bin/env bash
# deploy-live.sh — deploy a release tag to ownpace-live, and nothing else
# (workplan 0132 T6 (a), with 0146 T5 (a)).
#
# LIVE MOVES ONLY BY HAND, AND ONLY TO A RELEASE. The OTA stack follows `main`
# every night through the gate; ownpace-live, the stack testers use, runs the
# tag the owner names (0132 T1g, 0146 T5). Its checkout is always a release tag,
# detached, so the build stamp a tester sees, a problem report's build line, the
# deploy log and the GitHub release all name the same thing. `git pull` is never
# run there.
#
# WHAT IT DOES: 0132 T6's steps 3 to 7, and step 9. Run from live's
# checkout, with the hold already open (step 2):
#
#   3. checks that the drain is done: no pass in flight
#   4. takes the copy before the update (below): copy-before-update.sh take
#   5. git fetch --tags origin, git checkout --detach <tag>
#   6. pnpm install --frozen-lockfile, then
#      bootstrap-managed.sh --from data, never with --with-demo. The bring-up
#      builds the API and web images with GIT_SHA from `git rev-parse HEAD`,
#      which is now the tag's commit; it uploads the task environment and
#      deploys the tasks, after asking Postgres that the system role the jobs
#      across organisations connect as is no superuser, may create no role and
#      shares no membership either way (workplan 0138 T3 step 2), and refusing
#      if it is, may or does; the owner's names leave the task environment
#      only after that deploy has gone through. Without the demo it skips its
#      smoke, and step 7 stands in for it.
#   7. asks the app at the origin in WEB_URL: /api/version names the tag's
#      commit AND its version (0146 T5), and so does /version.json, the web
#      app's own build (0145: /api/version is the API's, handed on by the web
#      image, and says nothing of the page it serves; a tag cut before 0145
#      has no /version.json, and cannot pass), the app's page / carries the
#      policy, HSTS, the three beside them and its Cache-Control as the tag's
#      apps/web/nginx.conf.template states them (0158 T4: on live through the
#      front that ends TLS, as a tester's browser gets them; first run by the
#      script of alpha.7, so by a deploy from it), /api/ready answers 200,
#      /api/auth/mode answers `managed`, the api container's NODE_ENV is
#      production (0132 T4, asked as stand-up-live.sh asks it); and runs exposure-check.sh
#      (0132 T3 (b), on main since #1271), the tag's own copy, which must
#      pass. It reads EXPOSURE_ALLOW and EXPOSURE_NOT_OURS from live's .env,
#      which the owner sets; a tag cut before #1271 has no such script, and
#      cannot pass, and one cut before EXPOSURE_NOT_OURS ignores it. Before
#      that check, when live's .env switches the site on, the site step
#      (below), so the exposure check covers the site too
#   9. appends one line to deploys.log (below)
#
# THE SITE, www.ownpace.eu (workplan 0139 T10, with 0132 T6). Switched on by
#
#   WWW_LIVE=true
#
# in live's .env, beside a WWW_PORT of its own (not the OTA site's, 3125
# unless its .env says otherwise) and WWW_BIND (the address the front connects
# to, the value WEB_BIND has). Off (false, or no line at all), nothing about
# the site runs, and a deploy is what it was. On, it refuses before the
# checkout (below), and after the bring-up and the app's checks:
#
#   OWNPACE_APP_URL=https://app.ownpace.eu OWNPACE_STAGE=<live's> \
#     GOOGLE_ACCOUNT_SCOPE_CLASS=<live's> OWNPACE_COUNTRY=<live's> \
#     GIT_SHA=<commit> node site/build.mjs --public
#   docker compose -p <project>-www -f deploy/compose/www.yml --env-file <live's .env> up -d --force-recreate
#
# in the checkout, now at the tag. The image www.yml's www names (a build of
# nginx with Alpine's fixes since alpha.28, deploy/compose/nginx) is on this
# machine by then: where it was missing, it was built before the checkout
# (THE IMAGES BUILT ON THIS MACHINE, below). Were it gone all the same, that
# `up` builds it first and only then recreates the container, so a build that
# fails leaves the running site as it was. Then it waits until the container is
# healthy, and asks it on loopback at WWW_PORT: `/` answers 200 without
# `noindex`, has at least one request-access link and every one leads to
# https://app.ownpace.eu, and robots.txt allows. So www.ownpace.eu serves the
# texts of the release that runs, the ones a tester accepts (0139 T3), with
# its version in the footer. The site's project is live's with `-www` after
# it, the one name the docs give for it. This script builds it from live's
# project, and every `docker compose` command a person types for the site
# carries it: a bare `docker compose -f deploy/compose/www.yml` in live's
# checkout puts the site in live's own project, where one --remove-orphans
# removes live or the site (www-live.sh's header). A site that does not build,
# come up healthy or answer as a public site is a deploy that DID NOT TAKE
# (exit 3, the hold stays), like any other check: an app on a new release
# beside texts of the old one is not a deploy that took. OWNPACE_STATUS_URL is
# not passed on: the site derives status.ownpace.eu from the app. OWNPACE_STAGE
# is live's own, from its .env (empty when it names none), never the shell's:
# with `alpha` the site carries the tester guide (workplan 0144 T1).
# GOOGLE_ACCOUNT_SCOPE_CLASS is live's own the same way: with `restricted`,
# Leaving Google says one Google sign-in, as the app on live then asks for one
# (the owner, 2026-10-18). And OWNPACE_COUNTRY: the home page names the
# country live's .env sets, as live's web build does on a person's link page,
# and none when it sets none (workplan 0176 D16 (a)).
#
# Like every step, the site step is the one in the script that started, which
# is the checkout's copy from before it moved. A deploy started from a
# checkout without the step does not serve the site; running this again with
# the same tag, the hold still on, does. The OTA site (www.ota.ownpace.eu,
# ownpace-www, from the OTA stack's checkout) is never touched.
#
# THE IMAGES BUILT ON THIS MACHINE (workplan 0132 T6, with 0119). Three images
# are built here and pulled from nowhere, each under a name that ends in the
# hash of its Dockerfile's instructions: the database's and the pooler's
# (managed.yml: localhost/postgres, localhost/pgbouncer) and the site's nginx
# (www.yml: localhost/nginx). A release that changes one of those Dockerfiles
# is a name this machine does not have, and Compose builds such an image at
# the first `up` that needs it, which was late. The database's was built at
# the bring-up's first step and the pooler's after it, both after the
# checkout and inside the hold, the pooler's once a database the release
# replaces had been replaced. The site's was built in the site step, after
# the bring-up, whose API had applied the release's migrations. Those
# Dockerfiles take Alpine packages at exact versions, and Alpine's mirror
# keeps only a package's newest build, so a build that passed on the day a
# release was cut can fail days later. Each such failure was a deploy that
# did not take, and the site's came after the migrations, where a one-way
# release has no way back but forward. Live's deploys of alpha.28 and
# alpha.30 built the images by hand, by name, before the hold (workplan
# 0132's Status, R1b).
#
# So, among the refusals, once the tag is read and before the database is
# asked: for each `image: localhost/…` line in the TAG's managed.yml, and in
# its www.yml when the site is on, it asks Docker for the name
# (docker image ls --quiet <name>), says `here` or `not here`, and builds
# what is not here:
#
#   docker build --progress=plain --tag <name> -
#
# with the tag's own Dockerfile on standard input, read from git's objects
# (git show <commit>:deploy/compose/<directory>/Dockerfile, the directory the
# line `build: ./<directory>` beside the image names). None of the three has a
# COPY, an ADD or a mount, which their guards hold, so the Dockerfile is the
# whole build, the one Compose would make from the directory after the
# checkout, and the checkout is not touched. The bring-up's `up`, and the
# site's, then find the name and build nothing. A build that fails refuses the
# deploy, naming the image, with Docker's last words (without this machine's
# own addresses) and nothing moved. An image built before it in the same run
# stays, and the next run finds it. So does one built in a run that is then
# refused for the hold (none open, a pass still in flight, a hold under five
# minutes old), since the database is asked after: a run before the hold
# opens builds what is missing, outside the hold, and is refused for the hold.
#
# It builds only what it reads as one Dockerfile's whole build: a name written
# out in full, a service in no profile, `build: ./<directory>`, and a
# Dockerfile without COPY, ADD or a mount. Any other `image: localhost/…` the
# machine does not have is left as before, to the `up` that starts its
# service after the checkout, and said, never refused: this script deploys
# tags cut after it, whose files it has not seen. It never builds a name the
# machine has: the two stacks share one Docker, and a rebuild of a name both
# run makes the other stack's next `up` restart its database outside any hold
# (deploy/compose/postgres/Dockerfile, NOTHING BUILDS IT AGAIN WHILE THE
# MACHINE HAS IT).
#
# Like every step, this is the one in the script that started, the checkout's
# copy from before it moved. The deploy that moves live onto the first
# release that carries it is run by the release before, which builds these
# images where it always did. The first deploy that builds them before
# anything moves is the one after it.
#
# THE COPY BEFORE THE UPDATE (workplan 0139, the owner's answer rec-copies
# (a), 2026-09-28; 0132 T6 step 4). Right before the checkout, after every
# refusal, with the hold on and nothing in flight, it runs
#
#   copy-before-update.sh take <tag>
#
# the checkout's own copy, which dumps the app's database, the sign-in
# service's database and the roles, each read back, into
# ~/.persistent/<project>/copy-before-update. (Until alpha.18 it passed
# --trigger too, for the task runner's database, when the tag moved the
# Trigger.dev pin; alpha.18 removed Trigger.dev, workplan 0167 T9.)
# A copy whose update is not proven yet is kept instead, and no second one is
# taken: after a deploy that did not take it is still the copy of what ran
# before. A take that fails or refuses (a copy of a proven update still there:
# delete it first) refuses the deploy, before anything moves. The copy goes
# once the update is proven, by live's box checks (copy-before-update.sh
# delete-if-proven, an hour after the hold was last lifted at the earliest),
# or by the owner's `copy-before-update.sh delete`, and after day 6 whatever
# happens, by the daily duties' backstop.
#
# THE UNITS ARE COPIED, NOT LINKED (docs/managed-bring-up.md, "Live's daily
# duties"): a tag that changes a unit under deploy/compose/systemd/, or adds
# one (0142 T3's box checks and the mail on a failed run), leaves the copy in
# ~/.config/systemd/user as it was. After a deploy that took, it compares each
# unit the tag carries with the installed copy (cmp -s) and names every one
# that differs or is not installed, with the cp and daemon-reload to run. It
# copies nothing and tells systemd nothing: which units run is the owner's.
# Like every step, this is the one in the script that started, from before the
# checkout moved, so the first deploy that says it is the one after the deploy
# of a tag that carries it.
#
# WHAT IT DOES NOT DO. It does not open the hold (step 2): that is the
# owner's, before it. It does not LIFT the hold (step
# 8): the owner lifts it after looking at what this printed, and watches the
# tick's next summary and one of their own migrations complete a pass on the
# new tasks (./deploy/compose/live-pass-check.sh starts one and says how it
# ended); the box checks then delete the copy. It checks the drain; it does
# not wait for it.
#
# IT REFUSES, BEFORE THE CHECKOUT OR THE STACK CHANGES, each with its own
# message and a non-zero exit. (To read a tag origin has and this clone does
# not, it runs the fetch of step 5 first; that adds tags and moves nothing.)
#
#   --with-demo anywhere in its arguments: live never has the demo, which
#       creates organisations with fixed, published credentials (0132 T5)
#   a .env without live's marker (stack_is_live, stack-kind.sh): this deploys
#       ownpace-live and nothing else; the OTA stack is the gate's
#   a .env whose WEB_URL, API_URL or CORS_ORIGIN is not set or empty, not
#       https://, or names localhost or a loopback address, or whose API_URL
#       or CORS_ORIGIN is not the origin in WEB_URL with nothing after it
#       (live_address, below). Live is reached from outside at the app's
#       origin alone, over https, and the api builds every consent's redirect
#       from API_URL: Google refused live's first connect while it named a
#       local address (workplan 0140, Status, 2026-11-20). Named with the
#       settings below, at once, each by key, with the env-upsert.sh line
#       that sets them
#   a .env whose NODE_ENV is not production (workplan 0132 T4: managed.yml
#       takes no default), or whose ALERT_ENABLED is not exactly true (0142
#       T0: testers are on live, so nobody deploys it without alerts; the
#       owner, 2026-10-04), or that sets any sign-in provider's key
#       (LIVE_REFUSED_SIGN_IN_KEYS, stack-kind.sh: live's sign-in page offers
#       email and password only, privacy §4.4, §7 and §8; the owner,
#       ops-social-signin (a)), or whose OWNPACE_REACHABLE_HOSTS names a host
#       (live's list stays empty, workplan 0136 T2, as stand-up-live.sh
#       refuses it), or that sets MOLLIE_API_KEY while its OWNPACE_STAGE is
#       the Alpha's (nothing is charged during the Alpha, and live keeps the
#       key empty until it ends: workplan 0131 §3 T3 and T5). Those three are
#       read as Compose hands them to the app (env_as_the_app_reads, below):
#       KEY="" is empty, OWNPACE_STAGE="Alpha" is the Alpha. Or whose
#       VITE_SUPPORT_EMAIL is empty as the web reads it, so its pages show a
#       tester nobody to write to, or not one address as setup-zitadel.sh
#       reads it, which stops the bring-up (live_support_address,
#       stack-kind.sh; workplan 0144 T6 (a), the owner, 2026-11-29: "support
#       yes"). All named at
#       once, by key, before the fetch and
#       before any docker call. "true" in double quotes is refused: env_value
#       keeps the quotes. With them, any line that sets a key in a form the
#       script does not read and the bring-up does (indented, a space before
#       '=', or ':' for '='), by line and key, as stand-up-live.sh refuses it:
#       an indented NODE_ENV=development after a correct line would pass the
#       check and run.
#   COMPOSE_ENV_FILES or COMPOSE_FILE in the shell: the bring-up's Compose would
#       follow them to another stack's files
#   a working tree that is not clean, untracked files included: live runs what
#       the tag holds, and a checkout would carry a change across or stop on it
#   a ref that is not a tag; a tag that is not on origin; a tag here that is
#       not origin's; a lightweight tag; a tag whose name does not start with
#       `v`; a tag whose commit's root package.json version is not the tag
#       without its `v` (it names both). Each says 0146's sentence, "live runs
#       releases: name a release tag".
#   a node on this shell's PATH below what the tag's package.json asks for
#       (engines.node, read from the tag after the fetch, without node: ">=N"
#       or ">=N.N.N"; a tag without it is not checked, and one in any other
#       form is refused as unread), no node on the PATH at all, or one whose
#       `node -v` fails or says no version (release_tag_node, release-tag.sh;
#       stand-up-live.sh refuses it in the same words). pnpm install and the
#       site build run on that node (the task deploy went with Trigger.dev in
#       alpha.18, workplan 0167 T9), and pnpm only warns below
#       `engines` and installs: nothing else would stop it. It names the
#       node's path and version and what the tag asks for. Like every step,
#       this is the script that started: a deploy run by a copy from before
#       this check (alpha.3's, deploying alpha.4) does not make it, and the
#       owner's own reading in the deploy shell (command -v node, node -v) is
#       the check then (docs/managed-bring-up.md, The Node in the shell you
#       deploy from).
#   a tag without any of deploy-live.sh, exposure-check.sh, box-duties.sh,
#       stack-kind.sh and copy-before-update.sh (release-tag.sh's list, in
#       stand-up-live.sh's words): live would be left without what deploys,
#       checks and keeps it, the daily duties and the copy's backstop among
#       them, and the next deploy without a copy (workplan 0139).
#   a database it cannot read, which is never taken for "nothing in flight"
#       (hard rule 9); a role row security would bind, which would count no
#       pass at all; no open hold; a pass still in flight; and a hold younger
#       than DEPLOY_LIVE_QUIET_MINUTES. The tick enqueues a pass without writing
#       a row, so a pass queued just before the hold began is in no count until
#       it starts (rehearse-capacity.sh met the same thing).
#   a deploy log it cannot append to (below): every deploy past the checkout is
#       logged, and the next deploy reads the log to say one-way or reversible.
#   a WWW_LIVE that is neither true nor false (it names the key); and with
#       WWW_LIVE=true: no WWW_PORT or WWW_BIND, or a WWW_PORT that is not one
#       port from 1 to 65535; a container of live's project with the compose
#       service www (PR #1275's option 4); a tag whose www.yml gives the
#       site's container a fixed name (before 0139 T10 (b)), or that has no
#       www.yml or site/build.mjs; a tag whose site still has
#       unfilled placeholders, named by their count; and a tag whose
#       `--public` build refuses for any other reason, with its last words.
#       For those two it test-builds the tag's own site from git's objects
#       (git archive of site/ and package.json) in a directory of its own,
#       which it removes: `--public --check` for the count, then the full
#       `--public` build, the one the deploy runs after the checkout, whose
#       exit code is the verdict: `--check` is not that build, and a refusal
#       only the build makes would otherwise pass the dry run and fail the
#       deploy after the checkout.
#   an image the tag builds on this machine, which the machine does not have
#       and which cannot be built here (THE IMAGES BUILT ON THIS MACHINE,
#       above): a build that fails, by the image's name, with Docker's last
#       words; a Docker that cannot be asked for the image, which is never
#       taken for a machine without it; a tag without the Dockerfile its
#       `build:` names; and a build after which the machine still has no
#       image of that name. A dry run builds nothing, so of the four it makes
#       the two that need no build: Docker that cannot be asked, and the
#       missing Dockerfile.
#
# THE RUNNER (workplan 0167 T7 and T9). The jobs run on the worker (pg-boss),
# the only runner since alpha.18 removed Trigger.dev. OWNPACE_JOB_RUNNER is
# read by job-runner.sh for this checkout (what runs now) and for the tag
# (what its bring-up will run), each said with where it came from; `trigger`
# in live's .env is refused before anything moves, in one sentence, and so is
# a tag from before alpha.16, whose managed.yml has no switch and whose
# bring-up would start Trigger.dev's plane. The drain also counts pg-boss's
# jobs created, retrying or active outside the schedule queues and its own
# `__pgboss__*` queues, but for one that waits for its time (db_read); a move
# of pg-boss's version or schema version is one-way; a tag that takes the
# plane's lines out of managed.yml, or puts alpha.16's and alpha.17's stopped
# plane back (the way back to alpha.17), is not one-way by itself.
#
# ONE-WAY OR REVERSIBLE (0146 T5). Before the checkout moves, and again at the
# end, it says whether the deploy can be undone by deploying a tag this stack
# has run again. It compares the new tag with each of:
#
#   the running tag, the one the last deploy that TOOK put there (deploys.log);
#   every deploy that did NOT take since then (deploys.log): its bring-up may
#       have run, and its API applied its migrations when it started;
#   the checkout's HEAD, when it is none of those (with an empty log, live's
#       first deploy by this script, it is the only one).
#
# It is ONE-WAY when, between any of them and the new tag, a file in either
# migration chain was added, changed or removed, or the identity-provider
# image pin in managed.yml moved, or, between two releases that both carry
# Trigger.dev's plane (alpha.16 and alpha.17, where it is stopped), its pin or
# ClickHouse's: the API refuses an older build against a migrated schema
# (migrate.ts), both planes migrate their own schemas one way (0119, 0135),
# and ClickHouse writes parts
# its older release cannot read (26.3 and later over 26.2, 26.8 since the
# owner's decision of 2026-11-02; once 26.7 or later has rotated a system log
# table, a server older than 26.3 does not start on the volume at all: 0119 §3
# item 9). Any move of that image line is called one-way, whichever release
# it names, and the line is printed as it is. When the
# And it is ONE-WAY when the format stored credentials are written in
# (packages/core/src/secrets.ts's VERSION) moved, either way: alpha.32 writes
# format 2, which no earlier release reads (workplan 0186 §8, T5). When the
# ClickHouse pin moves it also says that the copy below holds no ClickHouse
# volume, which is copied by hand first (docs/managed-bring-up.md, "Moving
# ClickHouse"). Otherwise it is REVERSIBLE. A commit this clone does not have
# cannot be compared, and is called one-way, and so is
# what ran before the log's first line when no deploy has taken yet and that
# first deploy was one-way over it: the log does not name it. The error errs
# towards no way back.
#
# THE LOG. One line per deploy that got as far as the checkout, tab-separated:
#
#   <UTC date>  <tag>  <commit>  took|did-not-take  one-way|reversible
#
# in ${MANAGED_ENV_PERSIST_DIR:-~/.persistent/<project>}/deploys.log, the
# directory each stack keeps its .env and dumps in (0132 T1). A refusal is not
# a deploy and is not logged. It checks that the log can be appended to before
# the checkout moves. Should the line still fail to be written at the end, it
# says so and prints the line to add by hand, after what it says about the
# deploy; the exit stays the deploy's.
#
# A DEPLOY THAT DID NOT TAKE. When the dependencies, the bring-up or any check
# fails, it says the deploy did not take, which check failed, that the hold
# stays on, logs `did-not-take`, and exits 3. Fix the cause and run it again
# with the same tag (the checkout is already there), or name another; the next
# deploy is compared with this tag too.
#
# HOW IT REACHES THE DATABASE. `docker compose exec postgres`, psql over the
# container's own socket, as the owner the postgres image created, the way
# rehearse-capacity.sh does. It reads; every statement it sends is a SELECT.
# That role is a superuser, which row security never binds; it checks that, or
# it would count the passes of no organisation. It composes no connection
# string, so docs/rls-guide.md §2's list of scripts that do has no row for it.
#
# --dry-run: EVERY REFUSAL AND THE VERDICT, THEN STOP. It runs everything the
# deploy runs before the checkout moves, except that it builds no image
# (below): each refusal above but a failed build's, the fetch of step
# 5 (it adds tags and moves nothing), one-way or reversible, said by the
# same function over the same deploys.log and HEAD, comparing through git's
# objects, and the copy's own question, `copy-before-update.sh take --dry-run`,
# which refuses what the take would refuse and writes nothing. Then it says
# that it stopped, and exits 0. It checks nothing out,
# runs no pnpm install, no bring-up and none of step 7's checks, builds
# nothing in the checkout (with WWW_LIVE=true the site's test build is among
# the refusals, in a directory of its own), and writes no line to
# deploys.log. It builds no image either: for each image the tag builds on
# this machine and the machine does not have, it says that the deploy would
# build it, and says at the end that it cannot say whether that build
# passes. The deploy refuses when it does not, with nothing moved.
# Whether the log can be appended to it asks of what is there,
# the file or the nearest directory that exists, and makes neither. Run it
# with the hold on and the drain done: when it says one-way, the copy the
# deploy takes, or the one it keeps while the update before this one is not
# proven, is the only way back that is not forward. A refusal exits 1, as in
# the deploy.
#
# WHAT IT PRINTS. Never a value from the .env: a refusal names the key. The
# checks name the path they asked and the key the origin came from, never the
# origin, which on a stack whose names are not public yet may be the machine's
# own address. Nothing that runs this may use `set -x`.
#
# Usage:  ./deploy/compose/deploy-live.sh [--dry-run] <tag>   from live's checkout
#
# Exit: 0 the deploy took (the hold is still on), or, with --dry-run, nothing
#       was refused and the verdict is printed (nothing moved); 1 refused (the
#       checkout and the stack as they were; an image built before the refusal
#       stays on the machine); 2 usage; 3 the deploy did not
#       take (the checkout is at the tag, the hold is still on).
#
# Env overrides:
#   MANAGED_ENV_PERSIST_DIR       where deploys.log goes (default
#                                 ~/.persistent/<project>)
#   DEPLOY_LIVE_QUIET_MINUTES     how old the hold must be (default 5)
#   DEPLOY_LIVE_CHECK_TRIES       tries per HTTP check (default 5)
#   DEPLOY_LIVE_CHECK_INTERVAL    seconds between them (default 3)
#   DEPLOY_LIVE_SITE_WAIT         seconds the site has to be healthy after its
#                                 up (default 120; www.yml asks every 30)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"
# env_value, the one reader of a compose .env, and compose_project. stack-kind.sh
# sources it too; it is named here because this script calls both itself.
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# Live's marker, named once.
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"
# own_address_redact, for what Compose says about the site's publishes.
# shellcheck source=deploy/compose/own-addresses.sh
. "${SCRIPT_DIR}/own-addresses.sh"
# Live's copy of the site: its project, its switch, and what asks Docker.
# shellcheck source=deploy/compose/www-live.sh
. "${SCRIPT_DIR}/www-live.sh"
# What a release tag must carry, the list stand-up-live.sh asks too
# (release_tag_carries). This script's own rule for what a release is stays
# below, word for word the library's (one-rule-for-a-release-tag).
# shellcheck source=deploy/compose/release-tag.sh
. "${SCRIPT_DIR}/release-tag.sh"
# Which runner the jobs run on (workplan 0167 T7): the one reader, for this
# checkout (STACK_RUNNER, what runs now) and for the tag (TAG_RUNNER, what the
# tag's own bring-up will run them on after the checkout).
# shellcheck source=deploy/compose/job-runner.sh
. "${SCRIPT_DIR}/job-runner.sh"
STACK_RUNNER=''
STACK_RUNNER_FROM=''
TAG_RUNNER=''
TAG_RUNNER_FROM=''
# The .env named to Compose, so that it reads the file checked below.
COMPOSE=(docker compose -f "${SCRIPT_DIR}/managed.yml" --env-file "${ENV_FILE}")
# Plain progress for every compose call here and in the bring-up it starts:
# compose v5.0.x's terminal progress can deadlock at the end of a command
# (docker/compose#13639), as it did on live's deploy of alpha.2 (2026-10-28).
export COMPOSE_PROGRESS=plain
# Live's copy of the site: its project, and Compose under it, never live's
# (0139 T10). Set by main from the project, with the reader's answer.
WWW_LIVE_PROJECT=''
WWW_COMPOSE=()
# The alpha's setting as live's .env says it, empty when it says none, handed
# to every site build (workplan 0144 T1): with OWNPACE_STAGE=alpha the site has
# the tester guide. Read from the .env and never the shell's, as the app's own
# OWNPACE_STAGE is. Set by main when the site is on.
SITE_STAGE=''
# Google's scope class as live's .env declares it, empty when it declares
# none, handed to every site build the same way: with `restricted` the app on
# live asks for one Google sign-in, and Leaving Google says one (the owner,
# 2026-10-18). Read from the .env and never the shell's, as the API's own is.
SITE_SCOPE_CLASS=''
# The country live runs in as live's .env says it, empty when it says none,
# handed to every site build the same way (workplan 0176 D16 (a)): the home
# page names it, as the web build live's .env hands it names it on a person's
# link page. Read from the .env and never the shell's, as the web build's is.
SITE_COUNTRY=''
# The images the tag builds on this machine that the machine did not have
# when images_ready asked: what the deploy built before its checkout, and what
# a dry run says the deploy would build.
IMAGES_MISSING=()

# The two chains a release can add a migration to (ADR-0036, ADR-0045).
MIGRATION_CHAINS=(packages/ledger/migrations packages/managed/migrations)
# The tick's STALE_RUN_AFTER_MS (2 × PASS_HARD_LIMIT_MS), in seconds. A
# `running` row older than this is a pass that died, not one in flight.
STALE_RUN_AFTER_SECONDS=7200
QUIET_MINUTES="${DEPLOY_LIVE_QUIET_MINUTES:-5}"
CHECK_TRIES="${DEPLOY_LIVE_CHECK_TRIES:-5}"
CHECK_INTERVAL="${DEPLOY_LIVE_CHECK_INTERVAL:-3}"
SITE_WAIT="${DEPLOY_LIVE_SITE_WAIT:-120}"

RELEASE_SENTENCE='live runs releases: name a release tag'
# The compose project this checkout drives, set by main from the one reader.
COMPOSE_PROJECT=''

say() { printf '[deploy-live] %s\n' "$@"; }
refuse() {
  printf '[deploy-live] refused: %s\n' "$1" >&2
  shift
  [ "$#" -eq 0 ] || printf '  %s\n' "$@" >&2
  printf '[deploy-live] The checkout and the stack are as they were.\n' >&2
  exit 1
}
usage() {
  echo "usage: ./deploy/compose/deploy-live.sh [--dry-run] <tag>      (from live's checkout; --help for more)" >&2
  exit 2
}

# env_as_the_app_reads <key> — a value of live's .env as Compose hands it to
# the containers and bash sources it: env_value's (env-read.sh), without one
# pair of surrounding double quotes, which env_value keeps and neither of the
# other two does. So KEY="" and KEY='' are empty here, as they are to the app,
# and KEY="alpha" is alpha. The reading db-roles.sh's db_roles_env and
# shipped-passwords.sh's shipped_password_bare make of the lines they judge.
# What the keys it is asked for do is what the api and the tasks do with them,
# so they are judged as the app gets them; the sign-in keys in main are judged
# as setup-zitadel.sh reads them instead, double quotes and all.
env_as_the_app_reads() {
  local value
  value="$(env_value "$ENV_FILE" "$1")"
  if [ "${#value}" -ge 2 ] && [ "${value:0:1}" = '"' ] && [ "${value: -1}" = '"' ]; then
    value="${value:1:${#value}-2}"
  fi
  printf '%s' "$value"
}

# live_address <value> — how <value> reads as one of live's three addresses
# from outside (main says which, and why), one line:
#
#   empty        nothing, which managed.yml replaces with its default, a
#                localhost address
#   loopback     a host that is the asker's own machine, whatever the scheme:
#                localhost or a name under .localhost (RFC 6761), any
#                127.x.x.x, [::1], or the unspecified 0.0.0.0 or [::], which
#                reaches the machine it is asked on too. Before the scheme, so
#                managed.env.example's values are named for what they are
#   not-https    no https:// in front, or nothing where the host goes
#   origin <o>   https://<host>[:<port>], and nothing after it but slashes,
#                which the api takes off API_URL before it adds a path
#   path <o>     the same, with a path, a query or a fragment after it
#
# <o> is the origin as a browser compares it: the host in lower case without
# a trailing dot, a user part before '@' left out, and no port when it is
# 443. The scheme is compared as written, https and nothing else: the docs,
# the example and env-upsert.sh write it so, and setup-zitadel.sh, which the
# bring-up runs, stops on a WEB_URL that does not start with http:// or
# https:// in lower case.
live_address() {
  local value="$1" scheme rest authority host port=''
  if [ -z "$value" ]; then
    echo empty
    return 0
  fi
  case "$value" in
    *://*)
      scheme="${value%%://*}"
      rest="${value#*://}"
      ;;
    *)
      echo not-https
      return 0
      ;;
  esac
  authority="${rest%%[/?#]*}"
  rest="${rest#"$authority"}"
  authority="${authority##*@}"
  case "$authority" in
    \[*\]:*) host="${authority%%]*}]" port="${authority##*]:}" ;;
    \[*) host="$authority" ;;
    *:*) host="${authority%%:*}" port="${authority#*:}" ;;
    *) host="$authority" ;;
  esac
  host="${host,,}"
  host="${host%.}"
  if [ "$host" = localhost ] || [[ "$host" == *.localhost ]] || [[ "$host" =~ ^127\.[0-9]+\.[0-9]+\.[0-9]+$ ]] ||
    [ "$host" = '[::1]' ] || [ "$host" = 0.0.0.0 ] || [ "$host" = '[::]' ]; then
    echo loopback
    return 0
  fi
  if [ "$scheme" != https ] || [ -z "$host" ]; then
    echo not-https
    return 0
  fi
  [ -z "$port" ] || [ "$port" = 443 ] || host="${host}:${port}"
  if [ -z "${rest//\//}" ]; then
    echo "origin https://${host}"
  else
    echo "path https://${host}"
  fi
}

# The whole run is one function, read by bash before any of it runs: the
# checkout below replaces this very file with the tag's copy.
main() {
  local arg tag='' dry_run=''
  # --with-demo first, wherever it stands, before anything is read.
  for arg in "$@"; do
    if [ "$arg" = --with-demo ]; then
      refuse "--with-demo. ownpace-live never has the demo: it creates organisations with fixed, published credentials (workplan 0132 T5)." \
        "This script runs bootstrap-managed.sh --from data, never with --with-demo. Name the tag alone."
    fi
  done
  for arg in "$@"; do
    case "$arg" in
      -h | --help)
        sed -n '2,/^set -euo pipefail$/p' "${BASH_SOURCE[0]}" | sed '$d'
        exit 0
        ;;
      --dry-run) dry_run=1 ;;
      -*) echo "[deploy-live] unknown option '${arg}'" >&2; usage ;;
      *)
        [ -z "$tag" ] || usage
        tag="$arg"
        ;;
    esac
  done
  [ -n "$tag" ] || usage

  # ---- The stack: live's, and ready to be asked ------------------------------
  [ -f "$ENV_FILE" ] || refuse "${ENV_FILE} not found. This runs from live's checkout, whose deploy/compose/.env is live's."
  if ! stack_is_live "$ENV_FILE"; then
    refuse "${ENV_FILE} does not carry ${STACK_KIND_KEY}=${STACK_KIND_LIVE}, live's marker (stack-kind.sh). Its value, if any, is not printed." \
      "This script deploys ownpace-live and nothing else. The OTA stack follows main through the nightly gate, and is never deployed by hand from a tag." \
      "If this is live's checkout, its .env must carry that line exactly, beside COMPOSE_PROJECT_NAME=ownpace-live (workplan 0132 T1b)."
  fi
  # Live's mode and its alerts (the owner, 2026-10-04): NODE_ENV production
  # (workplan 0132 T4: managed.yml takes no default) and ALERT_ENABLED true
  # (0142 T0: testers are on live, so nobody deploys it without alerts). Read
  # before the fetch, the checkout or any docker call, in a dry run too, and
  # both named at once. Exactly: env_value keeps double quotes, so
  # ALERT_ENABLED="true" is refused, as stand-up-live.sh refuses it.
  #
  # First, a line env_value does not read and the bring-up does (unread_keys,
  # env-read.sh): an indented `  NODE_ENV=development` after a correct line
  # passes env_value's reading, and bootstrap-managed.sh's `set -a; . .env`
  # and Compose both put it in force. Any key, as stand-up-live.sh refuses it:
  # the checks below read only the start of a line. By line and key, never the
  # value.
  local -a unready=()
  local unread_line unread_key
  while IFS=: read -r unread_line unread_key; do
    [ -n "$unread_line" ] || continue
    unready+=("${unread_key}: set on line ${unread_line} in a form this script does not read (indented, a space before '=', or ':' for '='), and Compose and the bring-up read it all the same. Write it KEY=value at the start of its line.")
  done <<<"$(unread_keys "$ENV_FILE")"
  # Live's three addresses from outside (workplan 0132 T1b step 4, which
  # names 0091 T1's list; 0140's Status, 2026-11-20). Live's .env was made from
  # managed.env.example, whose three name localhost, and nothing refused one
  # that stayed: API_URL did, the api built every consent's redirect from it
  # (Google's, Microsoft's, Dropbox's and Cirrux Drive's; GET
  # /api/redirect-uris lists them), and Google refused live's first connect
  # with redirect_uri_mismatch. The api's own refusal of a localhost API_URL
  # waits for MOLLIE_API_KEY (config-guards.ts), which live keeps empty
  # during the Alpha. So, by key, never the value:
  #
  #   each not set or empty (managed.yml then hands the app its default, a
  #   localhost address), not https://, or localhost or a loopback address
  #   (live_address): live is reached from outside over https alone, at the
  #   front that ends TLS, and a loopback address is the asker's own machine;
  #
  #   API_URL and CORS_ORIGIN another origin than WEB_URL's, or with a path
  #   after it. That is certainly wrong on live, not a preference: the api's
  #   port is never published beyond loopback (API_BIND stays empty, T1b step
  #   3, which stand-up-live.sh refuses otherwise), so from outside the api is
  #   reached at the app's origin alone, under /api, which the web image's
  #   nginx passes on (0158 D10: the web image refuses a VITE_API_URL that is
  #   not a path there). API_URL is what the api puts /api/… after, so another
  #   origin sends a tester's consent to a host that is not live's api (the
  #   OTA stack's app, say, whose Google client live shares: 0140, 2026-10-05),
  #   and a path makes every redirect miss it, and differ from the one GET
  #   /api/redirect-uris lists, which keeps the origin alone; CORS_ORIGIN is
  #   the one origin the api accepts from a browser, and an origin is nothing
  #   but scheme, host and port. The three say the same on live (0132's and
  #   0140's Status, 2026-11-20). Compared as origins (live_address): case,
  #   :443 and trailing slashes make no difference.
  #
  # WEB_URL is read as this script's checks and the bring-up's setup-zitadel.sh
  # read it (env_value: double quotes are part of it, and setup-zitadel.sh
  # stops on them); API_URL and CORS_ORIGIN, which only the api reads, as
  # Compose hands them to it (env_as_the_app_reads). Neither the value nor
  # live's name is printed: the line that sets them says app.example.eu.
  local address_key address_said web_origin='' address_fix=''
  for address_key in WEB_URL API_URL CORS_ORIGIN; do
    if [ "$address_key" = WEB_URL ]; then
      address_said="$(live_address "$(env_value "$ENV_FILE" WEB_URL)")"
    else
      address_said="$(live_address "$(env_as_the_app_reads "$address_key")")"
    fi
    case "$address_said" in
      empty) unready+=("${address_key}: not set, or empty, so managed.yml hands the app its default, a localhost address.") ;;
      loopback) unready+=("${address_key}: localhost or a loopback address (managed.env.example's value is one). From outside, that is the machine of whoever is sent there, never live.") ;;
      not-https) unready+=("${address_key}: not an https:// address with a host. Live is reached from outside over https alone.") ;;
      *)
        if [ "$address_key" = WEB_URL ]; then
          web_origin="${address_said#* }"
          continue
        fi
        # A WEB_URL that is wrong itself is named above, and nothing is
        # compared with it.
        if [ -z "$web_origin" ] || [ "$address_said" = "origin ${web_origin}" ]; then continue; fi
        unready+=("${address_key}: not the origin WEB_URL names, with nothing after it. From outside, live's api is reached at the app's origin alone, under /api (workplan 0158 D10).")
        ;;
    esac
    address_fix+=" ${address_key}=https://app.example.eu"
  done
  [ -z "$address_fix" ] ||
    unready+=("Set each to live's own address, the app's origin, the same for the three: WEB_URL is where the checks after the bring-up ask the app, CORS_ORIGIN the one origin the api accepts from a browser, and API_URL what the api builds every consent's redirect from (docs/managed-bring-up.md, §8e, step 4; workplan 0140, Status, 2026-11-20). With live's name for app.example.eu:" \
      "  ./deploy/compose/env-upsert.sh deploy/compose/.env${address_fix}")
  [ "$(env_value "$ENV_FILE" NODE_ENV)" = production ] ||
    unready+=("NODE_ENV: not production. Live runs production, and managed.yml takes no default (workplan 0132 T4):" \
      "  ./deploy/compose/env-upsert.sh deploy/compose/.env NODE_ENV=production")
  [ "$(env_value "$ENV_FILE" ALERT_ENABLED)" = true ] ||
    unready+=("ALERT_ENABLED: not true. Testers are on live, so nobody deploys it without alerts (workplan 0142 T0):" \
      "  ./deploy/compose/env-upsert.sh deploy/compose/.env ALERT_ENABLED=true" \
      "  then send the test alert 0142 T0 asks for, once.")
  # Email and password only at live's sign-in page (privacy §4.4, §7 and §8;
  # the owner's ops-social-signin (a)): every sign-in provider's key empty
  # (LIVE_REFUSED_SIGN_IN_KEYS, stack-kind.sh), as stand-up-live.sh refuses it.
  # The bring-up's setup-zitadel.sh adds a provider whose keys are set. It
  # deletes none, since a person may be linked to one: with every pair empty,
  # its run in this deploy turns 'External IDP allowed' off, which hides the
  # buttons. Each key by name, then one line that empties them all.
  local sign_in_key sign_in_empty=''
  while IFS= read -r sign_in_key; do
    [ -n "$sign_in_key" ] || continue
    sign_in_empty+=" ${sign_in_key}="
    unready+=("${sign_in_key}: set. It is a sign-in provider's key, and live's sign-in page offers email and password only (privacy §4.4, §7 and §8; ops-social-signin (a)): with the provider's keys set, the bring-up's setup-zitadel.sh puts its button there.")
  done <<<"$(live_sign_in_keys_set "$ENV_FILE")"
  [ -z "$sign_in_empty" ] ||
    unready+=("Leave every sign-in provider's key empty:" \
      "  ./deploy/compose/env-upsert.sh deploy/compose/.env${sign_in_empty}" \
      "  A provider added before stays configured at the identity provider; with every key empty, the deploy's setup-zitadel.sh turns 'External IDP allowed' off, which takes its button off the sign-in page (docs/managed-bring-up.md, §8b).")
  # Live's list of hosts inside our own networks stays empty (workplan 0136
  # T2): a name on it is let through the rule for a host a tester types, for
  # every organisation on the deployment, and it is there for the demo, which
  # live never has (0132 T1b). stand-up-live.sh refuses it at the first
  # bring-up; this refuses it at every deploy after, whatever the stage, since
  # that rule is not the Alpha's. Read as the app reads the list
  # (reachableHostsFrom, packages/shared/src/reachable-host.ts): a name is
  # whatever is left between the commas and the whitespace, so
  # OWNPACE_REACHABLE_HOSTS= and ="" name none.
  if [[ "$(env_as_the_app_reads OWNPACE_REACHABLE_HOSTS)" =~ [^[:space:],] ]]; then
    unready+=("OWNPACE_REACHABLE_HOSTS: names a host. Live's list stays empty (workplan 0136 T2): every name on it is let through the rule for a host inside our own networks, for every organisation on live, and it is there for the demo's hosts, which live never has (workplan 0132 T1b). Empty it:" \
      "  ./deploy/compose/env-upsert.sh deploy/compose/.env OWNPACE_REACHABLE_HOSTS=" \
      "  With it empty, the deploy's bring-up starts the api and the worker with the list empty.")
  fi
  # A person to write to (workplan 0144 T6 (a); the owner, 2026-11-29:
  # "support yes"). VITE_SUPPORT_EMAIL is the address live's pages show a
  # tester before and after sign-in, and the one the sign-in mails name
  # (live_support_address, stack-kind.sh). Empty as the web reads it, the
  # pages show nobody to write to, and nothing refused that at a deploy; not
  # one address as setup-zitadel.sh reads it, double quotes and all, the
  # bring-up stopped on it, after the hold and the copy. By key, never the
  # value.
  case "$(live_support_address "$ENV_FILE")" in
    empty)
      unready+=("VITE_SUPPORT_EMAIL: not set, or empty, so live's pages show a tester nobody to write to, before and after sign-in (workplan 0144 T6 (a)). Set it to the address testers write to, the support mailbox:" \
        "  ./deploy/compose/env-upsert.sh deploy/compose/.env VITE_SUPPORT_EMAIL=support@ownpace.eu" \
        "  The web image is built with it in this deploy's bring-up, and the sign-in mails name it from then on.")
      ;;
    not-one)
      unready+=("VITE_SUPPORT_EMAIL: not one address as the bring-up's setup-zitadel.sh reads it (double quotes are part of it), so the bring-up would stop on it, after the hold and the copy (workplan 0144 T6 (a)). Write it as one address, without quotes:" \
        "  ./deploy/compose/env-upsert.sh deploy/compose/.env VITE_SUPPORT_EMAIL=support@ownpace.eu")
      ;;
  esac
  # No payment key during the Alpha (workplan 0131 §3 T3, and T5's step 6 for
  # the owner): nothing is charged while it runs, and live keeps
  # MOLLIE_API_KEY empty until it ends, when Mollie's live key goes in with
  # the switch (docs/ending-the-alpha.md, The switch, step 4). The stage as
  # the app reads it (alphaFrom, holdsAtCeiling): alpha, trimmed, in any case.
  # The key as the api reads it: set when anything is left.
  local stage
  stage="$(env_as_the_app_reads OWNPACE_STAGE)"
  stage="${stage#"${stage%%[![:space:]]*}"}"
  stage="${stage%"${stage##*[![:space:]]}"}"
  if [ "${stage,,}" = alpha ] && [ -n "$(env_as_the_app_reads MOLLIE_API_KEY)" ]; then
    unready+=("MOLLIE_API_KEY: set, and live's stage is the Alpha (OWNPACE_STAGE=alpha). Nothing is charged during the Alpha, and live keeps Mollie's key empty until it ends (workplan 0131 §3 T3 and T5): it is the key the api takes payments with and the tasks refund with (docs/managed-bring-up.md, 8i). Empty it:" \
      "  ./deploy/compose/env-upsert.sh deploy/compose/.env MOLLIE_API_KEY=" \
      "  Mollie's live key goes in with the switch that ends the Alpha, in the same change that empties OWNPACE_STAGE (docs/ending-the-alpha.md, The switch, step 4).")
  fi
  if [ "${#unready[@]}" -gt 0 ]; then
    refuse "live's .env is not ready for a deploy. Each line names a key, never its value:" "${unready[@]}"
  fi
  # The origin the checks after the bring-up ask (T6 step 7): WEB_URL, which
  # the refusal above holds to https:// and a host that is not this machine.
  local app_origin
  app_origin="$(env_value "$ENV_FILE" WEB_URL)"
  app_origin="${app_origin%/}"
  for arg in COMPOSE_ENV_FILES COMPOSE_FILE; do
    if [ -n "${!arg+set}" ]; then
      refuse "this shell has ${arg} set. The bring-up's Compose would follow it to another stack's files instead of this checkout's." \
        "Open a new shell (or: unset ${arg}) and run this again."
    fi
  done
  # The project this checkout chooses, from the one reader (env-read.sh, 0132
  # T1). It refuses a shell whose COMPOSE_PROJECT_NAME the checkout does not
  # choose, and live's marker on the OTA stack's project.
  local deploy_log
  COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" || refuse "the checkout's project could not be read (above)."
  deploy_log="${MANAGED_ENV_PERSIST_DIR:-$HOME/.persistent/${COMPOSE_PROJECT}}/deploys.log"
  WWW_LIVE_PROJECT="${COMPOSE_PROJECT}-www"
  WWW_COMPOSE=(docker compose -p "${WWW_LIVE_PROJECT}" -f "${SCRIPT_DIR}/www.yml" --env-file "${ENV_FILE}")
  # The site (0139 T10): on or off, from live's .env. Off, nothing below
  # about the site runs.
  local site www_port='' key
  site="$(www_live_switch "$ENV_FILE")" ||
    refuse "${WWW_LIVE_KEY} in ${ENV_FILE} is neither true nor false. Its value is not printed." \
      "Set ${WWW_LIVE_KEY}=true to build and serve www.ownpace.eu from this checkout with each deploy (workplan 0139 T10), or ${WWW_LIVE_KEY}=false."
  if [ "$site" = on ]; then
    for key in WWW_PORT WWW_BIND; do
      [ -n "$(env_value "$ENV_FILE" "$key")" ] ||
        refuse "${key} is not set in ${ENV_FILE}, and ${WWW_LIVE_KEY} is true. Live's copy of the site is published on WWW_PORT, on loopback and on WWW_BIND, the address the front connects to." \
          "Set both (./deploy/compose/env-upsert.sh ${ENV_FILE} WWW_PORT=<a port of its own> WWW_BIND=<the address WEB_BIND has>), or set ${WWW_LIVE_KEY}=false."
    done
    www_port="$(env_value "$ENV_FILE" WWW_PORT)"
    if ! [[ "$www_port" =~ ^[1-9][0-9]{0,4}$ ]] || [ "$www_port" -gt 65535 ]; then
      refuse "WWW_PORT in ${ENV_FILE} is not one port number (1 to 65535). Its value is not printed."
    fi
    SITE_STAGE="$(env_value "$ENV_FILE" OWNPACE_STAGE)"
    SITE_SCOPE_CLASS="$(env_value "$ENV_FILE" GOOGLE_ACCOUNT_SCOPE_CLASS)"
    SITE_COUNTRY="$(env_value "$ENV_FILE" OWNPACE_COUNTRY)"
  fi

  # ---- The runner: which one runs the jobs here (workplan 0167 T7) ------------
  job_runner_mode "$SCRIPT_DIR" "$ENV_FILE" || refuse "$JOB_RUNNER_WHY"
  STACK_RUNNER="$JOB_RUNNER"
  STACK_RUNNER_FROM="$JOB_RUNNER_FROM"

  # ---- The checkout: clean -----------------------------------------------------
  local dirty
  dirty="$(git -C "$REPO_ROOT" status --porcelain --untracked-files=normal)" ||
    refuse "git could not read the working tree of ${REPO_ROOT}."
  if [ -n "$dirty" ]; then
    refuse "the working tree is not clean. Live runs what the tag holds, and a checkout would carry these across or stop on them:" \
      "$dirty" \
      "Look at each (git status, git diff)."
  fi

  # ---- The tag: a release ---------------------------------------------------------
  git check-ref-format "refs/tags/${tag}" 2>/dev/null ||
    refuse "'${tag}' is not a tag name. ${RELEASE_SENTENCE}."
  local remote_tags remote_object
  remote_tags="$(git -C "$REPO_ROOT" ls-remote --tags origin)" ||
    refuse "git ls-remote --tags origin failed, so the tag cannot be checked against origin."
  remote_object="$(awk -v ref="refs/tags/${tag}" '$2 == ref { print $1 }' <<<"$remote_tags")"
  if [ -z "$remote_object" ]; then
    if git -C "$REPO_ROOT" rev-parse -q --verify "refs/tags/${tag}" >/dev/null; then
      refuse "the tag '${tag}' is not on origin. ${RELEASE_SENTENCE}." \
        "A release is cut on origin (docs/release.md, §2). A tag that exists only in this clone is nobody's release."
    fi
    if git -C "$REPO_ROOT" rev-parse -q --verify "${tag}^{commit}" >/dev/null; then
      refuse "'${tag}' is not a tag: it names a branch or a commit. ${RELEASE_SENTENCE}."
    fi
    refuse "there is no tag '${tag}' here or on origin. ${RELEASE_SENTENCE}."
  fi
  # T6 step 5, first half: it only adds tags, and refuses to move one this
  # clone already has.
  say "fetching tags from origin"
  git -C "$REPO_ROOT" fetch -q --tags origin ||
    refuse "git fetch --tags origin failed (above). A tag here that differs from origin's is one reason."
  local local_object
  local_object="$(git -C "$REPO_ROOT" rev-parse -q --verify "refs/tags/${tag}")" ||
    refuse "the tag '${tag}' is on origin but not here after the fetch."
  if [ "$local_object" != "$remote_object" ]; then
    refuse "the tag '${tag}' here is not origin's: here ${local_object}, on origin ${remote_object}. ${RELEASE_SENTENCE}." \
      "Delete the one here (git tag -d ${tag}) and run this again, which fetches origin's."
  fi
  if [ "$(git -C "$REPO_ROOT" cat-file -t "refs/tags/${tag}")" != tag ]; then
    refuse "'${tag}' is a lightweight tag. A release tag is annotated (git tag -a, docs/release.md §2). ${RELEASE_SENTENCE}."
  fi
  case "$tag" in
    v*) ;;
    *) refuse "the tag '${tag}' does not start with v. ${RELEASE_SENTENCE}." ;;
  esac
  local commit version
  commit="$(git -C "$REPO_ROOT" rev-parse "refs/tags/${tag}^{commit}")"
  # The node this shell runs the tag's install and site build on, since the
  # task deploy went with Trigger.dev in alpha.18 (workplan 0167 T9)
  # (release_tag_node, release-tag.sh, which stand-up-live.sh asks in the same
  # words): at least what the TAG's package.json asks for, read after the
  # fetch from the tag and not the checkout. pnpm only warns below `engines`,
  # and this script goes straight on from the install to the rebuild, so this
  # is the check. Before the version is read below, which needs node itself.
  release_tag_node "$REPO_ROOT" "$tag" "$commit" || refuse "${RELEASE_TAG_WHY[@]}"
  local node_said="$RELEASE_TAG_NODE"
  version="$(git -C "$REPO_ROOT" show "${commit}:package.json" 2>/dev/null | json_string version)" || version=''
  if [ "$version" != "${tag#v}" ]; then
    refuse "the root package.json at ${tag} says version '${version:-none}', and the tag says '${tag#v}'. ${RELEASE_SENTENCE}." \
      "A release's tag is its package.json version with a v in front (docs/release.md §1)."
  fi
  # What live is deployed, checked and kept by after this: a tag without one
  # of them would leave live without its daily duties or the copy's backstop
  # (release-tag.sh's list; stand-up-live.sh refuses the same tag in the same
  # words).
  release_tag_carries "$REPO_ROOT" "$tag" "$commit" || refuse "${RELEASE_TAG_WHY[@]}"
  say "${tag} is an annotated release tag on origin, at ${commit}, version ${version}"
  say "$node_said"
  # The runner the tag's own bring-up will run the jobs on: a tag whose
  # managed.yml has no switch runs the one it knows (job-runner.sh).
  job_runner_mode_at "$REPO_ROOT" "$commit" "$ENV_FILE" || refuse "${tag}: ${JOB_RUNNER_WHY}"
  TAG_RUNNER="$JOB_RUNNER"
  TAG_RUNNER_FROM="$JOB_RUNNER_FROM"
  say "the jobs run on ${STACK_RUNNER} here now (from ${STACK_RUNNER_FROM}); ${tag}'s bring-up will run them on ${TAG_RUNNER} (from ${TAG_RUNNER_FROM})"

  # ---- The site at this tag: its own project, a port, no blank in its texts --------
  if [ "$site" = on ]; then
    site_ready "$tag" "$commit"
  fi

  # ---- The images this tag builds on this machine: here before anything moves ------
  # The database's and the pooler's (managed.yml), and the site's nginx
  # (www.yml) only when live serves the site: off, nothing about the site runs.
  # Before the database is asked for the hold: a build takes minutes, and a
  # run before the hold opens then makes it outside the hold.
  local -a image_files=(managed.yml)
  [ "$site" != on ] || image_files+=(www.yml)
  images_ready "$tag" "$commit" "$dry_run" "${image_files[@]}"

  # ---- The database: a hold, and the drain done (T6 steps 2 and 3) ---------------
  local reported
  reported="$(compose_reports_project)" || refuse "docker compose could not read ${SCRIPT_DIR}/managed.yml with its .env (above)."
  if [ "$reported" != "$COMPOSE_PROJECT" ]; then
    refuse "docker compose reports the project '${reported:-none}', and this checkout chooses '${COMPOSE_PROJECT}'." \
      "Something in this shell points Compose at another stack. Open a new shell and run this again."
  fi
  local answer superuser open age in_flight queued
  answer="$(db_read)" ||
    refuse "could not read the hold and the passes in flight from ${COMPOSE_PROJECT}'s database (above). Is its postgres up?" \
      "A database that cannot be read is not one with nothing in flight."
  IFS='|' read -r superuser open age in_flight queued <<<"$answer"
  if ! [[ "$superuser" =~ ^(yes|no)$ && "$open" =~ ^[0-9]+$ && "$age" =~ ^-?[0-9]+$ && "$in_flight" =~ ^[0-9]+$ && "$queued" =~ ^(-|[0-9]+)$ ]] ||
    [ "$(wc -l <<<"$answer")" -ne 1 ]; then
    refuse "could not read the hold and the passes in flight: the database answered something that is not a count." \
      "A database that cannot be read is not one with nothing in flight."
  fi
  if [ "$superuser" != yes ]; then
    refuse "the role the postgres container's psql connects as is not a superuser, so row security would show it the passes of no organisation, and a count of 0 would mean nothing."
  fi
  if [ "$open" -eq 0 ]; then
    refuse "no hold is open. Start it first, on the support screen under Hold new passes, with a sentence in Dutch (workplan 0132 T6 step 2), then wait for the drain." \
      "A deploy without one replaces the task containers under passes the tick keeps starting."
  fi
  if [ "$in_flight" -gt 0 ]; then
    refuse "${in_flight} pass(es) still in flight. Wait until the tick's log says 0 (workplan 0132 T6 step 3), then run this again." \
      "It logs every minute: [sync-tick] holding: … N pass(es) still in flight; the drain is done when that reaches 0."
  fi
  # pg-boss's own queue (workplan 0167 T7): a job due, retrying or active
  # outside the schedule queues is work this worker has or is about to take, and
  # would be cut off in. One that waits for its time is the next worker's
  # (db_read). `-` when the schema holds no pg-boss yet.
  if [ "$queued" != - ] && [ "$queued" -gt 0 ]; then
    refuse "${queued} pg-boss job(s) still created, retrying or active outside the schedule queues. Wait until none is (the runner that holds them runs them; with the hold on, the tick queues no pass), then run this again." \
      "They are counted in the schema pgboss: SELECT name, state, count(*) FROM pgboss.job WHERE state IN ('created','retry','active') AND NOT (state = 'created' AND start_after > now()) GROUP BY 1, 2;"
  fi
  if [ "$age" -lt $((QUIET_MINUTES * 60)) ]; then
    refuse "the hold began $((age / 60)) minute(s) ago. A pass the tick queued just before it is in no count until it starts." \
      "Run this again once the hold is ${QUIET_MINUTES} minutes old."
  fi
  say "the hold is on and nothing is in flight"
  if [ "$queued" = - ]; then
    say "  (the schema pgboss holds no pg-boss queue yet)"
  else
    say "  in the ledger, and in pg-boss's queues outside the schedule queues"
  fi

  # ---- The log: one that can be appended to (T6 step 9) ----------------------------
  # Past the checkout every way out is logged, and the next deploy reads the log
  # to say one-way or reversible. Asked now, while nothing has moved.
  if ! log_appendable "$deploy_log" "$dry_run"; then
    refuse "${deploy_log} cannot be appended to. Every deploy that gets as far as the checkout is logged there (workplan 0132 T6 step 9), and the next deploy reads it to say one-way or reversible." \
      "Make its directory writable (or set MANAGED_ENV_PERSIST_DIR to one that is) and run this again."
  fi

  # ---- One-way or reversible (0146 T5) ---------------------------------------------
  local bases_read reversibility
  local -a bases=()
  bases_read="$(comparison_bases "$deploy_log")" ||
    refuse "could not read what this stack has run from ${deploy_log} and this checkout (above), so one-way or reversible cannot be said."
  mapfile -t bases <<<"$bases_read"
  reversibility="$(compare_releases "$commit" "$tag" "${bases[@]}")"
  local verdict="${reversibility%%$'\n'*}"
  printf '%s\n' "${reversibility#*$'\n'}"

  # ---- The copy before the update (workplan 0139; T6 step 4) -----------------------
  # The checkout's own copy-before-update.sh, which says what it did. In a dry
  # run it answers the same question and writes nothing.
  local -a copy_args=(take)
  [ -z "$dry_run" ] || copy_args+=(--dry-run)
  copy_args+=("$tag")
  say "the copy before the update: copy-before-update.sh ${copy_args[*]}"
  "${SCRIPT_DIR}/copy-before-update.sh" "${copy_args[@]}" ||
    refuse "the copy before the update was not taken (copy-before-update.sh, above). Live keeps one copy of what ran before each update, until the update is proven (workplan 0139), and does not move without it." \
      "Do what it says, then run this again."

  # ---- --dry-run stops here, before anything moves ---------------------------------
  if [ -n "$dry_run" ]; then
    echo
    say "dry run: a deploy of ${tag} now would be ${verdict}."
    if [ "$verdict" = one-way ]; then
      say "dry run: after it, the way back is forward, or the copy the deploy takes right before its checkout, or keeps while the update before this one is not proven (above), until that copy's day 6 (copy-before-update.sh; the operator runbook's The copy before an update). Run this again without --dry-run to deploy it."
    else
      say "dry run: run this again without --dry-run to deploy it."
    fi
    say "dry run: stopped before the checkout. Nothing was checked out, installed or deployed, nothing was built in the checkout, none of the checks after the bring-up was run, and deploys.log was not written. The checkout and the stack are as they were; the hold is as you left it."
    if [ "$site" = on ]; then
      say "dry run: the site at ${tag} was test-built from git's objects in a directory of its own, now removed; site/dist and ${WWW_LIVE_PROJECT} are as they were."
    fi
    if [ "${#IMAGES_MISSING[@]}" -gt 0 ]; then
      say "dry run: no image was built. This machine does not have ${#IMAGES_MISSING[@]} of the images ${tag} builds here (above). The deploy builds each before anything moves, and refuses, with nothing moved, when a build fails; whether one would fail, this dry run cannot say."
    fi
    exit 0
  fi

  # ---- The deploy (T6 steps 5 and 6) -----------------------------------------------
  # From here on the checkout has moved, and every way out is logged.
  # The release this deploy started from: the app's headers are read with its
  # reader when the tag has none of its own (app_headers_check).
  local started_at
  started_at="$(git -C "$REPO_ROOT" rev-parse HEAD)"
  say "checking out ${tag}"
  git -C "$REPO_ROOT" -c advice.detachedHead=false checkout -q --detach "refs/tags/${tag}" ||
    refuse "git checkout --detach ${tag} failed (above)."
  if [ "$(git -C "$REPO_ROOT" rev-parse HEAD)" != "$commit" ]; then
    did_not_take "$deploy_log" "$tag" "$commit" "$verdict" "the checkout is not at ${commit} after git checkout --detach ${tag}."
  fi

  say "installing the tag's dependencies"
  if ! (cd "$REPO_ROOT" && pnpm install --frozen-lockfile); then
    did_not_take "$deploy_log" "$tag" "$commit" "$verdict" "pnpm install --frozen-lockfile failed (above). The tag's own scripts run from this checkout's node_modules."
  fi

  # The tag's own bring-up. GIT_SHA is `git rev-parse HEAD` inside it, which is
  # the tag's commit now (checked above).
  say "bootstrap-managed.sh --from data (never --with-demo)"
  local rc=0
  "${SCRIPT_DIR}/bootstrap-managed.sh" --from data || rc=$?
  if [ "$rc" -eq 2 ]; then
    did_not_take "$deploy_log" "$tag" "$commit" "$verdict" "bootstrap-managed.sh stopped for you (exit 2): do what it asks above, then run deploy-live.sh ${tag} again, not the resume line it printed."
  elif [ "$rc" -ne 0 ]; then
    did_not_take "$deploy_log" "$tag" "$commit" "$verdict" "bootstrap-managed.sh failed (exit ${rc}, above)."
  fi

  # ---- The checks (T6 step 7) -----------------------------------------------------
  local failures=()
  local body code got_commit got_version mode
  say "asking the app at the origin in WEB_URL"
  if http_get "$app_origin" /api/version body code; then
    got_commit="$(json_string commit <<<"$body")"
    got_version="$(json_string version <<<"$body")"
    if [ "$got_commit" != "$commit" ]; then
      failures+=("/api/version names commit '${got_commit:-none}', not the tag's ${commit}.")
    fi
    if [ "$got_version" != "$version" ]; then
      failures+=("/api/version names version '${got_version:-none}', not the tag's '${version}' (0146 T5).")
    fi
    if [ "$got_commit" = "$commit" ] && [ "$got_version" = "$version" ]; then
      say "  /api/version: ${commit}, ${version}"
    fi
  else
    failures+=("/api/version: ${code}.")
  fi
  # The web app's own build (workplan 0145). /api/version above is the API's,
  # handed on by the web image's nginx, and a web image that did not move
  # beside it would pass: testers would get the old page talking to the new
  # API, which is how a page meets an answer it cannot read. The build writes
  # its own beside the page, and it must be the tag's too.
  if http_get "$app_origin" /version.json body code; then
    got_commit="$(json_string commit <<<"$body")"
    got_version="$(json_string version <<<"$body")"
    if [ "$got_commit" != "$commit" ]; then
      failures+=("/version.json names commit '${got_commit:-none}', not the tag's ${commit}: the web app is not the release's.")
    fi
    if [ "$got_version" != "$version" ]; then
      failures+=("/version.json names version '${got_version:-none}', not the tag's '${version}': the web app is not the release's.")
    fi
    if [ "$got_commit" = "$commit" ] && [ "$got_version" = "$version" ]; then
      say "  /version.json: ${commit}, ${version}"
    fi
  else
    failures+=("/version.json: ${code}.")
  fi
  # The page itself, with the headers a tester's browser gets (workplan 0158
  # T4): read at the same origin, so on live through the front that ends TLS,
  # and held to what the tag's template states.
  app_headers_check "$app_origin" "$started_at"
  if http_get "$app_origin" /api/ready body code; then
    say "  /api/ready: 200"
  else
    failures+=("/api/ready: ${code}.")
  fi
  if http_get "$app_origin" /api/auth/mode body code; then
    mode="$(json_string mode <<<"$body")"
    if [ "$mode" = managed ]; then
      say "  /api/auth/mode: managed"
    else
      failures+=("/api/auth/mode answers '${mode:-nothing}', not 'managed'.")
    fi
  else
    failures+=("/api/auth/mode: ${code}.")
  fi
  # 0132 T4: the api container's own NODE_ENV, asked as stand-up-live.sh asks
  # it. The .env said production before the checkout, in lines this script
  # reads. A NODE_ENV exported in this shell is not a cause: every phase of
  # the bring-up sources the .env with `set -a`, which overrides it. What is
  # left: a NODE_ENV line in a form the check does not read, or a container
  # the bring-up did not recreate.
  # Read from Docker (api_env, workplan 0146 T13a), never exec'd in: the
  # distroless API image of T13 has no shell and no printenv.
  local node_env env_rc=0
  node_env="$(api_env NODE_ENV)" || env_rc=$?
  if [ "$env_rc" -eq 0 ] && [ "$node_env" = production ]; then
    say "  NODE_ENV in the api container: production"
  elif [ "$env_rc" -le 1 ]; then
    failures+=("NODE_ENV in the api container is not production (workplan 0132 T4). Its value is not printed. The .env said production before the checkout. Look for a NODE_ENV line in a form the check does not read (indented, a space before '=', or ':' for '='), with: grep -n NODE_ENV deploy/compose/.env. Or this bring-up did not recreate the api container: docker compose -f deploy/compose/managed.yml ps api says how long it has been up.")
  else
    failures+=("NODE_ENV: the api container could not be asked (docker compose ps -q api, then docker container inspect; why is above).")
  fi
  # The site (0139 T10): the tag's, built here and brought up under its own
  # project, before the exposure check, which then covers it too.
  if [ "$site" = on ]; then
    site_up "$commit" "$www_port"
  fi
  # 0132 T3 (b): every container on the machine, read from Docker. The tag's
  # own copy, beside this script after the checkout.
  if [ -x "${SCRIPT_DIR}/exposure-check.sh" ]; then
    say "exposure-check.sh"
    if ! "${SCRIPT_DIR}/exposure-check.sh" --env-file "$ENV_FILE"; then
      failures+=("the exposure check did not pass (above).")
    fi
  else
    failures+=("${SCRIPT_DIR}/exposure-check.sh is not in this tag, so the exposure check (0132 T3) could not run.")
  fi

  if [ "${#failures[@]}" -gt 0 ]; then
    did_not_take "$deploy_log" "$tag" "$commit" "$verdict" "${failures[@]}"
  fi

  # ---- Took (T6 step 9; step 8 is the owner's) -------------------------------------
  # Said first, logged after: a log that cannot be written changes neither.
  echo
  say "the deploy took: ${tag} (${commit}) runs, and answered every check."
  printf '%s\n' "${reversibility#*$'\n'}"
  say "The hold is still on. Lift it yourself, after looking (workplan 0132 T6 step 8): lifting it is your last look, since the first pass that succeeds after it proves the update. ./deploy/compose/live-pass-check.sh starts one on your own migration (LIVE_PASS_CHECK_MIGRATION in live's .env) and says within 15 minutes how it ended; or watch the tick's next summary."
  say "Then the update is proven: an hour after you lift the hold, the box checks delete the copy taken before it, as ./deploy/compose/copy-before-update.sh delete does (delete-if-proven, stricter), and mail Update proven; starting the hold again keeps it. Or delete it now yourself: ./deploy/compose/copy-before-update.sh delete. Not proven by day 6: roll back from the copy (docs/operator-runbook.md, The copy before an update). The daily duties delete it after day 6 whatever happens."
  log_deploy "$deploy_log" "$tag" "$commit" took "$verdict"
  units_note
  # The next deploy refuses a tree that is not clean, so say it now.
  if ! dirty="$(git -C "$REPO_ROOT" status --porcelain --untracked-files=normal)"; then
    say "NOTE: git could not read the working tree after the deploy (above); the next deploy asks again."
  elif [ -n "$dirty" ]; then
    say "NOTE: the deploy left the working tree changed, and the next deploy refuses that:" "$dirty" \
      "Look at it (git diff)."
  fi
}

# units_note — after a deploy that took: the user units the tag carries that
# are not installed as the tag has them (0142 T3). Says so; changes nothing.
units_note() {
  local dir="${XDG_CONFIG_HOME:-${HOME}/.config}/systemd/user" f stale=() shown
  for f in "${SCRIPT_DIR}"/systemd/*.service "${SCRIPT_DIR}"/systemd/*.timer; do
    [ -f "$f" ] || continue
    cmp -s "$f" "${dir}/$(basename "$f")" || stale+=("deploy/compose/systemd/$(basename "$f")")
  done
  [ "${#stale[@]}" -gt 0 ] || return 0
  shown="${dir/#"${HOME}"/\~}"
  say "NOTE: ${#stale[@]} unit(s) in ${shown} are not the tag's, changed or not installed. They are copied, not linked; copy them, from ~/${COMPOSE_PROJECT}:" \
    "  cp ${stale[*]} ${shown}/" \
    "  systemctl --user daemon-reload" \
    "  A timer new to this machine also needs systemctl --user enable --now <its name> once (docs/managed-bring-up.md, Live's daily duties)."
}

# json_string <field> — the string value of that field of the JSON object on
# stdin, or nothing. node is there: the bring-up needs it, and main asks
# release_tag_node about it before the first call.
json_string() {
  node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      try {
        const v = JSON.parse(s)[process.argv[1]];
        if (typeof v === "string") process.stdout.write(v);
      } catch {}
    });' "$1"
}

# api_env <name> — a variable the api container was started with, read from
# Docker rather than from inside the container (workplan 0146 T13a, the readers
# first). The distroless API image of T13 has no shell and no `printenv`; a tag
# before T13 brings up a Node image, which has both, and this answers the same
# for either, so this script asks alike whichever tag it deploys. It ships in
# the release T13 ships in (alpha.3; the owner's decision of 2026-10-26), so a
# deploy to that release from alpha.2 or earlier runs the older copy of this
# script, which asks with `printenv`, says the deploy did not take though the
# stack has moved, and is run a second time from the checkout now at the tag
# (docs/managed-bring-up.md, *The deploy from alpha.2 to alpha.3 runs twice*).
# A deploy started from a checkout with this function runs once. `docker container
# inspect`'s `.Config.Env` is the image's ENV with compose's `environment:` over
# it, one entry per name: what the process started with. Exit 0 set, 1 not set,
# 2 no running api container, or none Docker could read. Why it could not is on
# stderr, in Docker's words: they name containers and variables, never a value.
api_env() {
  local id env line
  id="$("${COMPOSE[@]}" ps -q api)" || return 2
  [ -n "$id" ] || { echo "docker compose ps -q api: no api container in this project" >&2; return 2; }
  env="$(docker container inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$id")" || return 2
  while IFS= read -r line; do
    if [[ "$line" == "$1="* ]]; then
      printf '%s\n' "${line#*=}"
      return 0
    fi
  done <<<"$env"
  return 1
}

# The project Compose itself reports from here. Answering another one means
# something above was missed. The rendered config holds secrets, so only its
# name line leaves this function; on a failure Compose prints its error alone.
compose_reports_project() {
  local cfg
  if ! cfg="$("${COMPOSE[@]}" config 2>&1)"; then
    printf '%s\n' "$cfg" >&2
    return 1
  fi
  sed -n 's/^name:[[:space:]]*//p' <<<"$cfg"
}

# One line, `superuser|open holds|age of the open hold in seconds|passes in
# flight|pg-boss jobs waiting`, read as the owner over the postgres container's
# own socket. Reads only. The in-flight count is the tick's own
# (managed-sync-tick.ts): `running` rows younger than STALE_RUN_AFTER_MS. The
# last is pg-boss's (workplan 0167 T7): its jobs created, retrying or active
# outside the schedule queues (the tick's minute is no work waiting) and
# pg-boss's own `__pgboss__*` queues (its timekeeper files a send-it job every
# minute, hold or not), or `-`
# while the schema pgboss holds no pg-boss yet. Asked through query_to_xml in
# the CASE's other arm, so that a schema without pg-boss's table is never
# parsed for it.
#
# A JOB THAT WAITS FOR ITS TIME IS NOT COUNTED (2026-12-23): `created`, and its
# start_after still to come. No process holds it, so replacing the worker cuts
# nothing off. Its row stays in the queue through the update and a move of
# pg-boss's schema, as the schedules' own do, and the next worker takes it when
# its time comes. Under a hold a read-back has one all along: its next part puts
# itself back every five minutes (run-confirmation.ts), so a count that took it
# never reached 0, and no deploy could start until the read-back was cancelled.
# deploy-check.sh asks the queue the same, word for word.
db_read() {
  "${COMPOSE[@]}" exec -T postgres sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<SQL
SELECT (SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'yes' ELSE 'no' END
          FROM pg_roles WHERE rolname = current_user) AS superuser,
       (SELECT count(*) FROM platform_pause WHERE ended_at IS NULL) AS open_holds,
       (SELECT coalesce(floor(extract(epoch FROM now() - max(started_at)))::bigint, -1)
          FROM platform_pause WHERE ended_at IS NULL) AS hold_age_seconds,
       (SELECT count(*) FROM run
         WHERE status = 'running'
           AND started_at > now() - interval '${STALE_RUN_AFTER_SECONDS} seconds') AS in_flight,
       (SELECT CASE WHEN to_regclass('pgboss.job') IS NULL OR to_regclass('pgboss.schedule') IS NULL THEN '-'
               ELSE (xpath('/row/n/text()', query_to_xml(
                 'SELECT count(*) AS n FROM pgboss.job WHERE state IN (''created'', ''retry'', ''active'') AND NOT (state = ''created'' AND start_after > now()) AND name NOT IN (SELECT name FROM pgboss.schedule) AND left(name, 10) <> ''__pgboss__''',
                 false, true, '')))[1]::text END) AS pgboss_waiting;
SQL
}

# comparison_bases <deploy-log> — what the new tag is compared with, one per
# line, `<commit>\t<name>\t<what it is>`, each commit once: the last deploy
# that took; every deploy that did not take since (its bring-up may have run);
# and the checkout's HEAD. With no deploy that took, what ran before the log's
# first line is not named anywhere: when that first deploy was reversible over
# it, its chains and pins were the same, so its own line stands in; otherwise
# it is a `-` line, which cannot be compared.
comparison_bases() {
  local log="$1" head head_name
  head="$(git -C "$REPO_ROOT" rev-parse HEAD)" || return 1
  head_name="$(git -C "$REPO_ROOT" describe --tags --exact-match HEAD 2>/dev/null || printf '%s' "$head")"
  [ -f "$log" ] || log=/dev/null
  awk -F '\t' -v head="$head" -v head_name="$head_name" '
    function out(k, nm, wh) {
      if (k in seen) return
      seen[k] = 1
      printf "%s\t%s\t%s\n", k, nm, wh
    }
    BEGIN { n = 0 }
    $4 == "took" { took_c = $3; took_t = $2; n = 0; next }
    $4 == "did-not-take" {
      if (n_all++ == 0) { first_t = $2; first_v = $5 }
      c[n] = $3; t[n] = $2; n++
    }
    END {
      if (took_c != "") out(took_c, took_t, "the last deploy that took (deploys.log)")
      else if (n > 0 && first_v != "reversible")
        out("-", "what ran before " first_t, "deploys.log records no deploy that took, and " first_t ", its first, was one-way over it")
      for (i = 0; i < n; i++)
        out(c[i], t[i], "a deploy that did not take (deploys.log), whose bring-up may have migrated the database")
      out(head, head_name, (took_c == "" && n == 0) ? "this checkout'"'"'s HEAD (deploys.log records no deploy yet)" : "this checkout'"'"'s HEAD")
    }' "$log"
}

# trigger_pin <commit> — the Trigger.dev version managed.yml at that commit
# pins, its `${TRIGGER_IMAGE_TAG:-v…}` defaults read as versions, sorted, or
# nothing. The version, not the image lines: from workplan 0146 T16 on (alpha.3,
# #1722), the two services run a build here (`localhost/trigger.dev:${TRIGGER_IMAGE_TAG:-v…}-<hash>`)
# whose hash moves when its Dockerfile does, and what migrates triggerdb is the
# version, never that build. So a change to the build alone, or ghcr's image
# replaced by the build at the same version, moves no pin; both forms read the
# same.
trigger_pin() {
  local text found
  text="$(git -C "$REPO_ROOT" show "$1:deploy/compose/managed.yml" 2>/dev/null)" || return 0
  found="$(grep -oE '\$\{TRIGGER_IMAGE_TAG:-v[0-9.]+\}' <<<"$text")" || return 0
  sed 's/.*:-//; s/}$//' <<<"$found" | sort -u
}

# pgboss_carried <commit> — true when packages/scheduler/package.json at that
# commit depends on pg-boss: the release carries it, so its pins must be read.
pgboss_carried() {
  local pkg
  pkg="$(git -C "$REPO_ROOT" show "$1:packages/scheduler/package.json" 2>/dev/null)" || return 1
  grep -qE '"pg-boss"[[:space:]]*:' <<<"$pkg"
}

# pgboss_pins <commit> — `version <v>` lines for each pg-boss the lockfile at
# that commit resolves, and `schema <n>` for the schema version the runner
# there refuses any other than (PG_BOSS_SCHEMA_VERSION), sorted, or nothing.
pgboss_pins() {
  local lock runner found
  lock="$(git -C "$REPO_ROOT" show "$1:pnpm-lock.yaml" 2>/dev/null)" || lock=''
  runner="$(git -C "$REPO_ROOT" show "$1:packages/scheduler/src/pg-boss/job-runner.ts" 2>/dev/null)" || runner=''
  {
    if found="$(grep -oE '^  pg-boss@[0-9][^:(]*:$' <<<"$lock")"; then
      sed 's/^  pg-boss@/version /; s/:$//' <<<"$found"
    fi
    if found="$(grep -oE '^const PG_BOSS_SCHEMA_VERSION = [0-9]+;' <<<"$runner")"; then
      sed 's/.* = /schema /; s/;$//' <<<"$found"
    fi
  } | sort -u
}

# image_pins <commit> <pattern> — the image lines of managed.yml at that commit
# that match, sorted, or nothing.
image_pins() {
  git -C "$REPO_ROOT" show "$1:deploy/compose/managed.yml" 2>/dev/null |
    sed -n "s/^[[:space:]]*image:[[:space:]]*\(.*${2}.*\)$/\1/p" | sort -u
}

# credential_format <commit> — the format that commit's secrets.ts writes
# stored credentials in (its `const VERSION = N;`), or nothing.
credential_format() {
  git -C "$REPO_ROOT" show "$1:packages/core/src/secrets.ts" 2>/dev/null |
    sed -n 's/^const VERSION = \([0-9][0-9]*\);.*$/\1/p' | sed -n 1p
}

# differences <base> <new> — what <new> does over <base> that makes it
# one-way, one line each, or nothing.
differences() {
  local base="$1" new="$2" changed kind file line old_pins new_pins nl=$'\n'
  if [ "$base" = - ]; then
    echo "cannot be compared with it: deploys.log does not name it"
    return 0
  fi
  if ! git -C "$REPO_ROOT" cat-file -e "${base}^{commit}" 2>/dev/null; then
    echo "cannot be compared with it: ${base} is not in this clone"
    return 0
  fi
  if ! changed="$(git -C "$REPO_ROOT" diff --name-status --no-renames "$base" "$new" -- "${MIGRATION_CHAINS[@]}")"; then
    echo "cannot be compared with it on the migration chains: git diff failed"
  fi
  while IFS=$'\t' read -r kind file; do
    [ -n "$file" ] || continue
    case "$kind" in
      A) echo "adds ${file}" ;;
      D) echo "removes ${file}" ;;
      *) echo "changes ${file}" ;;
    esac
  done <<<"$changed"
  # THE PLANE TAKEN OUT, OR PUT BACK STOPPED (workplan 0167 T7 and T9). A tag
  # whose managed.yml has neither the Trigger.dev nor the ClickHouse line,
  # over one that had them (alpha.18 over alpha.17), removes the plane; one
  # that has them over one that had none (alpha.17 over alpha.18, the way
  # back) puts it back in profile `trigger`, stopped, and its bring-up starts
  # none of it. The jobs run on pg-boss either way, so neither is a one-way
  # move by itself. A `note:` line, which compare_releases says and does not
  # count. Where neither has them, there is nothing to compare; where both
  # have them, their pins are compared as before.
  local plane_old plane_new
  plane_old="$(trigger_pin "$base")$(image_pins "$base" 'clickhouse\/clickhouse-server')"
  plane_new="$(trigger_pin "$new")$(image_pins "$new" 'clickhouse\/clickhouse-server')"
  local -a pinned=('Trigger.dev' 'identity provider:zitadel\/zitadel' 'ClickHouse:clickhouse\/clickhouse-server')
  if [ -z "$plane_old" ] && [ -z "$plane_new" ]; then
    pinned=('identity provider:zitadel\/zitadel')
  elif [ -n "$plane_old" ] && [ -z "$plane_new" ]; then
    echo "note: removes the Trigger.dev plane from managed.yml; the bring-up removes its stopped containers, and its volumes stay until remove-trigger-plane.sh removes them"
    pinned=('identity provider:zitadel\/zitadel')
  elif [ -z "$plane_old" ] && [ -n "$plane_new" ]; then
    echo "note: puts Trigger.dev's plane back in managed.yml, in profile trigger and stopped; its bring-up runs the jobs on pg-boss and starts none of it"
    pinned=('identity provider:zitadel\/zitadel')
  fi
  # PG-BOSS'S OWN SCHEMA (workplan 0167 T7): pg-boss migrates it forward when
  # its version moves, and a runner refuses any schema version but its own,
  # so a move of either, between two commits that both carry pg-boss, is one
  # way. A tag without pg-boss ignores the schema, and is no move of it.
  # A pin that cannot be read where both releases carry pg-boss cannot be
  # compared, which the rule calls one-way, as it does a missing image line.
  if pgboss_carried "$base" && pgboss_carried "$new"; then
    old_pins="$(pgboss_pins "$base")"
    new_pins="$(pgboss_pins "$new")"
    local o n what
    for what in version schema; do
      o="$(sed -n "s/^${what} //p" <<<"$old_pins")"; n="$(sed -n "s/^${what} //p" <<<"$new_pins")"
      if [ -z "$o" ] || [ -z "$n" ]; then
        if [ "$what" = version ]; then
          echo "cannot be compared with it on pg-boss's version: pnpm-lock.yaml at one of the two resolves no pg-boss"
        else
          echo "cannot be compared with it on pg-boss's schema version: packages/scheduler/src/pg-boss/job-runner.ts at one of the two has no PG_BOSS_SCHEMA_VERSION line"
        fi
      elif [ "$o" != "$n" ]; then
        if [ "$what" = version ]; then
          echo "moves pg-boss in pnpm-lock.yaml: ${o//$nl/, } -> ${n//$nl/, }; it migrates its schema pgboss forward, and an older release's runner refuses what it left"
        else
          echo "moves pg-boss's schema version (PG_BOSS_SCHEMA_VERSION): ${o} -> ${n}"
        fi
      fi
    done
  fi
  # THE FORMAT STORED CREDENTIALS ARE WRITTEN IN (workplan 0186 §8, T5).
  # secrets.ts's VERSION is the format every write makes; a release reads
  # only the formats up to its own. alpha.32 writes format 2, which no
  # earlier release reads: from its first write of a credential, going back
  # leaves that credential unreadable unless the copy is restored. So a move
  # of VERSION, either way, is one-way. A release with no such line on one
  # side stores no credential this rule knows about, and is not compared.
  local fmt_old fmt_new
  fmt_old="$(credential_format "$base")"
  fmt_new="$(credential_format "$new")"
  if [ -n "$fmt_old" ] && [ -n "$fmt_new" ] && [ "$fmt_old" != "$fmt_new" ]; then
    if [ "$fmt_new" -gt "$fmt_old" ]; then
      echo "writes stored credentials in format ${fmt_new}, which that release does not read (workplan 0186 §8): from its first write of a credential, the way back is the copy, restored"
    else
      echo "reads stored credentials only up to format ${fmt_new}, and that release writes format ${fmt_old}: every credential it wrote is unreadable to this one unless the copy taken before it was deployed is restored (workplan 0186 §8)"
    fi
  fi
  for line in "${pinned[@]}"; do
    if [ "$line" = Trigger.dev ]; then
      old_pins="$(trigger_pin "$base")"
      new_pins="$(trigger_pin "$new")"
    else
      old_pins="$(image_pins "$base" "${line#*:}")"
      new_pins="$(image_pins "$new" "${line#*:}")"
    fi
    if [ -z "$old_pins" ] || [ -z "$new_pins" ]; then
      echo "cannot be compared with it on the ${line%%:*} pin: managed.yml at one of the two has no image line naming it"
    elif [ "$old_pins" != "$new_pins" ]; then
      echo "moves the ${line%%:*} pin in managed.yml: ${old_pins//$nl/, } -> ${new_pins//$nl/, }"
    fi
  done
}

# compare_releases <new> <tag> <base>… — each base a comparison_bases line.
# First line `one-way` or `reversible`, then what to tell the owner.
compare_releases() {
  local new="$1" tag="$2"
  shift 2
  local entry base name what found line back='' head
  local -a listed=() over=() notes=()
  for entry in "$@"; do
    IFS=$'\t' read -r base name what <<<"$entry"
    [ -n "$base" ] || continue
    # The way back, when there is one: the first, the running release.
    [ "${#listed[@]}" -gt 0 ] || [ "$name" = "$tag" ] || back="$name"
    listed+=("${name}: ${what}")
    found="$(differences "$base" "$new")"
    head=''
    while IFS= read -r line; do
      [ -n "$line" ] || continue
      case "$line" in
        'note: '*) notes+=("over ${name}, ${tag} ${line#note: }") ;;
        *)
          [ -n "$head" ] || { head=1; over+=("over ${name}, ${tag}"); }
          over+=("  ${line}")
          ;;
      esac
    done <<<"$found"
  done
  if [ "${#listed[@]}" -eq 0 ]; then
    listed+=("nothing: neither deploys.log nor this checkout names a release")
    over+=("cannot be compared with what runs: nothing names it")
  fi
  if [ "${#over[@]}" -gt 0 ]; then echo one-way; else echo reversible; fi
  say "compared with what this stack has run:"
  printf '    %s\n' "${listed[@]}"
  if [ "${#notes[@]}" -gt 0 ]; then
    say "not one-way by itself (workplan 0167 T7):"
    printf '    %s\n' "${notes[@]}"
  fi
  if [ "${#over[@]}" -gt 0 ]; then
    say "one-way: after ${tag}, deploying a tag this stack ran before is no way back."
    printf '    %s\n' "${over[@]}"
    say "  The API refuses an older build against a migrated schema, the Trigger.dev and identity-provider planes migrate their own schemas one way (workplan 0146 T5), and ClickHouse writes parts its older release cannot read (0119 §3 item 9)."
    say "  The way back, if this tag misbehaves, is forward: a fix, a new tag, this script. The copy this script takes right before its checkout, or the one it keeps while the update before this one is not proven (copy-before-update.sh says which, below), is the only other, until that copy's day 6."
    if grep -q '^  moves the ClickHouse pin ' <<<"$(printf '%s\n' "${over[@]}")"; then
      say "  That copy holds no ClickHouse volume, and this tag moves the ClickHouse pin: copy the volume by hand before this deploy, as the docs/managed-bring-up.md of a release that still carried ClickHouse (alpha.17 or before; Moving ClickHouse, on live) says, or the way back starts the older ClickHouse on parts it cannot read."
    fi
  else
    say "reversible: over each of those, ${tag} adds, changes or removes no migration file in either chain, and moves none of the Trigger.dev, identity-provider and ClickHouse pins in managed.yml, nor pg-boss's version or schema version."
    say "  If it misbehaves, ${back:-the release that ran before it} can be deployed again with this script."
  fi
}

# http_get <origin> <path> <body-var> <code-var> [<where>] — true on a 200.
# Tries CHECK_TRIES times, a CHECK_INTERVAL apart, while the answer is not a
# 200. Never prints the origin or curl's own words, which name the host; a
# failure says <where> it asked (default: at the origin in WEB_URL).
http_get() {
  local origin="$1" path="$2" where="${5:-at the origin in WEB_URL}" tmp http rc try=1
  local -n _body="$3" _code="$4"
  tmp="$(mktemp)"
  while :; do
    rc=0
    http="$(curl -sS --max-time 20 -o "$tmp" -w '%{http_code}' "${origin}${path}" 2>/dev/null)" || rc=$?
    if [ "$rc" -eq 0 ] && [ "$http" = 200 ]; then
      _body="$(cat "$tmp")"
      _code=200
      rm -f "$tmp"
      return 0
    fi
    if [ "$rc" -ne 0 ]; then
      _code="not reached ${where} (curl exit ${rc}: 6 is no such name, 7 no connection, 28 a timeout, 35 or 60 TLS)"
    else
      _code="answered HTTP ${http:-nothing}, not 200"
    fi
    [ "$try" -lt "$CHECK_TRIES" ] || break
    try=$((try + 1))
    sleep "$CHECK_INTERVAL"
  done
  _body=''
  rm -f "$tmp"
  return 1
}

# app_headers_check <origin> <started-at> — the headers the app's page, `/`,
# arrives with at <origin>, held to what the tag's apps/web/nginx.conf.template
# states for it (workplan 0158 T4): the policy, HSTS, the three beside them and
# the page's Cache-Control, each once, with the template's value. The template
# is read as the web image's nginx renders it, with the issuer the image was
# built with:
# VITE_OIDC_ISSUER in live's .env, which the bring-up's sign-in setup writes.
# On live the origin is the public name, so the answer comes through the front
# that ends TLS, as a browser's does. The reader is the tag's
# scripts/app-headers.mjs; a tag cut before it (the way back to alpha.6) is
# read with the copy of the release this deploy started from, out of git's
# objects, so a rollback is checked and not refused for its age. Each failure
# goes into main's `failures` (bash's dynamic scope). Never prints the origin
# or a value that arrived.
app_headers_check() {
  local origin="$1" started_at="$2" issuer reader tmp='' hdr http rc out line try=1 where='at the origin in WEB_URL'
  issuer="$(env_value "$ENV_FILE" VITE_OIDC_ISSUER)"
  reader="${REPO_ROOT}/scripts/app-headers.mjs"
  if [ ! -f "$reader" ]; then
    if ! tmp="$(mktemp -d)" ||
      ! git -C "$REPO_ROOT" archive --format=tar "$started_at" scripts/app-headers.mjs scripts/nginx-config.mjs | tar -x -C "$tmp"; then
      [ -z "$tmp" ] || rm -rf "$tmp"
      failures+=("the app's page: this tag has no scripts/app-headers.mjs, and the copy of ${started_at}, where this deploy started, could not be read (above), so its headers were not checked (workplan 0158 T4).")
      return
    fi
    reader="${tmp}/scripts/app-headers.mjs"
  fi
  hdr="$(mktemp)"
  while :; do
    rc=0
    http="$(curl -sS --max-time 20 -o /dev/null -D "$hdr" -w '%{http_code}' "${origin}/" 2>/dev/null)" || rc=$?
    [ "$rc" -ne 0 ] || [ "$http" != 200 ] || break
    [ "$try" -lt "$CHECK_TRIES" ] || break
    try=$((try + 1))
    sleep "$CHECK_INTERVAL"
  done
  if [ "$rc" -ne 0 ]; then
    failures+=("the app's page: not reached ${where} (curl exit ${rc}: 6 is no such name, 7 no connection, 28 a timeout, 35 or 60 TLS), so its headers were not checked (workplan 0158 T4).")
  elif [ "$http" != 200 ]; then
    failures+=("the app's page: answered HTTP ${http:-nothing}, not 200, ${where}, so its headers were not checked (workplan 0158 T4).")
  else
    rc=0
    out="$(node "$reader" "${REPO_ROOT}/apps/web/nginx.conf.template" "$issuer" "$hdr")" || rc=$?
    if [ "$rc" -eq 0 ]; then
      say "  the app's page: ${out}"
    elif [ "$rc" -eq 1 ]; then
      while IFS= read -r line; do
        [ -z "$line" ] || failures+=("the app's page ${where}: ${line} (workplan 0158 T4).")
      done <<<"$out"
    else
      failures+=("the app's page: its headers could not be held to the tag's template (node exited ${rc}): ${out//$'\n'/ }")
    fi
  fi
  rm -f "$hdr"
  [ -z "$tmp" ] || rm -rf "$tmp"
}

# log_appendable <log> <dry-run> — whether a line could be appended to the log.
# The deploy makes the directory and the file when they are missing (an empty
# append), so that the line at the end meets what was checked. A dry run makes
# nothing: it asks of the file, when there is one, or else of the nearest
# directory that exists, in which the deploy would make the rest.
log_appendable() {
  local log="$1" dir
  if [ -z "$2" ]; then
    { mkdir -p "$(dirname "$log")" && : >>"$log"; } 2>/dev/null
    return
  fi
  if [ -e "$log" ]; then
    [ -f "$log" ] && [ -w "$log" ]
    return
  fi
  dir="$(dirname "$log")"
  while [ ! -e "$dir" ]; do dir="$(dirname "$dir")"; done
  [ -d "$dir" ] && [ -w "$dir" ] && [ -x "$dir" ]
}

# log_deploy <log> <tag> <commit> <outcome> <one-way|reversible> — appends the
# line and says where; when it cannot, says so and prints the line to add by
# hand. It never fails: the exit is the deploy's, not the log's.
log_deploy() {
  local line
  line="$(date -u +%Y-%m-%dT%H:%M:%SZ)"$'\t'"$2"$'\t'"$3"$'\t'"$4"$'\t'"$5"
  if { mkdir -p "$(dirname "$1")" && printf '%s\n' "$line" >>"$1"; } 2>/dev/null; then
    say "Logged as $4 in $1."
  else
    say "could not append to $1, so this deploy is not logged. Add this line to it by hand:" "${line}"
  fi
}

# did_not_take <log> <tag> <commit> <one-way|reversible> <why>… — says so, then
# logs it, and exits 3.
did_not_take() {
  local log="$1" tag="$2" commit="$3" verdict="$4"
  shift 4
  {
    echo
    printf '[deploy-live] the deploy did not take: %s is checked out, and\n' "$tag"
    printf '    %s\n' "$@"
    printf '[deploy-live] The hold stays on. Nothing was lifted. Fix the cause and run this again with %s, or name another tag; the next deploy is compared with %s too.\n' "$tag" "$tag"
    printf '[deploy-live] The copy before this update is kept (copy-before-update.sh): it is of what ran before, and the next deploy keeps it too, until its last day, when only the rollback, a deploy of the release it holds, may go. Not proven by day 6: roll back from it (docs/operator-runbook.md, The copy before an update, which starts with copy-before-update.sh since).\n'
    log_deploy "$log" "$tag" "$commit" did-not-take "$verdict"
  } >&2
  exit 3
}

# ---- The site, www.ownpace.eu (workplan 0139 T10) --------------------------------

# site_ready <tag> <commit> — refuses, before anything moves, what would put
# live's copy of the site in live's own project, stop it coming up beside the
# OTA site, or publish a tag's texts with blanks in them, or any site at the
# tag that a --public build refuses (site_test_build).
site_ready() {
  local tag="$1" commit="$2" names yml line count
  names="$(www_in_project)" ||
    refuse "docker could not be asked which containers of ${COMPOSE_PROJECT} have the compose service www (above)."
  if [ -n "$names" ]; then
    refuse "a container of ${COMPOSE_PROJECT} has the compose service www: ${names//$'\n'/, }. The site is in live's own project, where one --remove-orphans removes live or the site (www-live.sh's header)." \
      "It got there by a docker compose -f deploy/compose/www.yml without -p ${WWW_LIVE_PROJECT}, in this checkout. Remove it by that name (docker rm -f <name>), never with a compose command in live's project, and run this again: live's copy is ${WWW_LIVE_PROJECT}, which this script brings up."
  fi
  yml="$(git -C "$REPO_ROOT" show "${commit}:deploy/compose/www.yml" 2>/dev/null)" ||
    refuse "the tag '${tag}' has no deploy/compose/www.yml, so live's copy of the site cannot be served from it." \
      "Set ${WWW_LIVE_KEY}=false to deploy the app alone."
  while IFS= read -r line; do
    if [[ "$line" =~ ^[[:space:]]*container_name: ]] && [[ "$line" != *'${COMPOSE_PROJECT_NAME}'* ]]; then
      refuse "deploy/compose/www.yml at ${tag} gives the site's container a fixed name (container_name), the OTA site's, so live's copy (${WWW_LIVE_PROJECT}) cannot start beside it." \
        "Cut a tag from a main whose www.yml names the container after its project (workplan 0139 T10 (b)), or set ${WWW_LIVE_KEY}=false to deploy the app alone."
    fi
  done <<<"$yml"
  git -C "$REPO_ROOT" cat-file -e "${commit}:site/build.mjs" 2>/dev/null ||
    refuse "the tag '${tag}' has no site/build.mjs, so live's copy of the site cannot be built from it." \
      "Set ${WWW_LIVE_KEY}=false to deploy the app alone."
  say "test-building the site at ${tag} (--public --check, then --public), from git's objects"
  local rc=0
  count="$(site_test_build "$commit")" || rc=$?
  case "$rc" in
    0) ;;
    3)
      refuse "the site at ${tag} has no unfilled placeholder, and its --public build refused it all the same (its last words above): www.ownpace.eu serves the tag's texts, the ones a tester accepts, and this deploy would build them the same way after the checkout." \
        "Fix what it names on main, cut a new tag and deploy that, or set ${WWW_LIVE_KEY}=false to deploy the app alone."
      ;;
    *)
      refuse "the site at ${tag} did not build with --public --check (its last words above)." \
        "Fix what it names on main (a legal page whose version line says draft needs its final text), cut a new tag and deploy that, or set ${WWW_LIVE_KEY}=false to deploy the app alone."
      ;;
  esac
  if [ "$count" != 0 ]; then
    refuse "the site at ${tag} has ${count} unfilled placeholder(s) in its texts, and a --public build refuses them: www.ownpace.eu serves the tag's texts, the ones a tester accepts." \
      "Fill them on main (site/legal/README.md; workplan 0139 T0 and T1), cut a new tag and deploy that, or set ${WWW_LIVE_KEY}=false to deploy the app alone."
  fi
  say "the site at ${tag}: no www service in ${COMPOSE_PROJECT}, 0 unfilled placeholder(s), and a --public build that passed"
}

# site_test_build <commit> — the site at <commit>, built as the deploy will
# build it after the checkout, on the copy of site/ and package.json that git
# archive makes in a directory of its own, which is removed after. Nothing in
# the checkout is read or written; the build writes that directory's
# site/dist. Two runs there:
#
#   --public --check   for the count of unfilled placeholders, which it prints;
#   --public           the full build, run when that count is 0. Its exit code
#                      is the verdict: --check is not the build site_up runs.
#                      In site/build.mjs it prints the count and stops, so a
#                      refusal only the build makes (one --check does not
#                      repeat) would pass a dry run that ran --check alone,
#                      and fail the deploy after the checkout, the app moved.
#
# Prints the count. Fails 1, printing the build's last lines, when --check does
# not build or prints no count; 3, printing them, when the full build refuses.
site_test_build() {
  local commit="$1" tmp out rc=0 count='' line
  local re='^\[site\] [0-9]+ pages across [0-9]+ locales, ([0-9]+) unfilled placeholder\(s\)$'
  tmp="$(mktemp -d)" || return 1
  if ! git -C "$REPO_ROOT" archive --format=tar "$commit" site package.json | tar -x -C "$tmp"; then
    rm -rf "$tmp"
    echo "git archive of site/ and package.json at ${commit} failed (above)." >&2
    return 1
  fi
  out="$(cd "$tmp" && env -u OWNPACE_STATUS_URL OWNPACE_APP_URL="$WWW_LIVE_APP_URL" OWNPACE_STAGE="$SITE_STAGE" \
    GOOGLE_ACCOUNT_SCOPE_CLASS="$SITE_SCOPE_CLASS" OWNPACE_COUNTRY="$SITE_COUNTRY" GIT_SHA="$commit" node site/build.mjs --public --check 2>&1)" || rc=$?
  while IFS= read -r line; do
    if [[ "$line" =~ $re ]]; then count="${BASH_REMATCH[1]}"; fi
  done <<<"$out"
  if [ "$rc" -ne 0 ] || [ -z "$count" ]; then
    rm -rf "$tmp"
    tail -n 20 <<<"$out" >&2
    return 1
  fi
  # A count refuses by itself; the full build would only say it again.
  if [ "$count" = 0 ]; then
    out="$(cd "$tmp" && env -u OWNPACE_STATUS_URL OWNPACE_APP_URL="$WWW_LIVE_APP_URL" OWNPACE_STAGE="$SITE_STAGE" \
      GOOGLE_ACCOUNT_SCOPE_CLASS="$SITE_SCOPE_CLASS" OWNPACE_COUNTRY="$SITE_COUNTRY" GIT_SHA="$commit" node site/build.mjs --public 2>&1)" || rc=$?
    if [ "$rc" -ne 0 ]; then
      rm -rf "$tmp"
      tail -n 20 <<<"$out" >&2
      return 3
    fi
  fi
  rm -rf "$tmp"
  printf '%s' "$count"
}

# site_up <commit> <port> — builds the site in this checkout, now at the tag,
# brings it up as WWW_LIVE_PROJECT with live's .env, waits until it is healthy
# and asks it on loopback. Each failure goes into main's `failures` (bash's
# dynamic scope), so a site that is not served is a deploy that did not take.
site_up() {
  local commit="$1" port="$2" rc=0 state body code where='on loopback at WWW_PORT'
  local origin="http://127.0.0.1:${port}" rest link wrong=0 right=0
  local re='(https?://[^"'"'"'?#[:space:]<>]*/request-access)'
  say "the site: node site/build.mjs --public, at ${commit}"
  if ! (cd "$REPO_ROOT" && env -u OWNPACE_STATUS_URL OWNPACE_APP_URL="$WWW_LIVE_APP_URL" OWNPACE_STAGE="$SITE_STAGE" \
    GOOGLE_ACCOUNT_SCOPE_CLASS="$SITE_SCOPE_CLASS" OWNPACE_COUNTRY="$SITE_COUNTRY" GIT_SHA="$commit" node site/build.mjs --public); then
    failures+=("the site: node site/build.mjs --public failed (above), so ${WWW_LIVE_PROJECT} was not brought up.")
    return 0
  fi
  say "the site: docker compose -p ${WWW_LIVE_PROJECT} -f deploy/compose/www.yml --env-file <live's .env> up -d --force-recreate"
  # Compose's words can name WWW_BIND's address (a bind that failed does).
  "${WWW_COMPOSE[@]}" up -d --force-recreate 2>&1 | own_address_redact "$ENV_FILE" || rc=$?
  if [ "$rc" -ne 0 ]; then
    failures+=("the site: docker compose -p ${WWW_LIVE_PROJECT} -f deploy/compose/www.yml up -d --force-recreate failed (exit ${rc}, above). A WWW_PORT another container publishes is one reason: live's copy needs a port of its own. A build of the site's image that could not take its packages from Alpine's mirror is another, and leaves the running site as it was: deploy/compose/nginx/Dockerfile's message above says which, and what to do.")
    return 0
  fi
  if ! state="$(site_wait_healthy)"; then
    failures+=("the site: ${WWW_LIVE_PROJECT} is not healthy after ${SITE_WAIT} second(s): ${state}. Its log: docker compose -p ${WWW_LIVE_PROJECT} -f deploy/compose/www.yml --env-file deploy/compose/.env logs --tail 100")
    return 0
  fi
  say "  ${WWW_LIVE_PROJECT}: running healthy"
  if http_get "$origin" / body code "$where"; then
    if grep -qi 'noindex' <<<"$body"; then
      failures+=("the site's home page, ${where}, asks not to be indexed (noindex): that is a test build, not a --public one.")
    fi
    rest="$body"
    while [[ "$rest" =~ $re ]]; do
      link="${BASH_REMATCH[1]}"
      if [ "$link" = "${WWW_LIVE_APP_URL}/request-access" ]; then right=$((right + 1)); else wrong=$((wrong + 1)); fi
      rest="${rest#*"$link"}"
    done
    if [ "$wrong" -gt 0 ] || [ "$right" -eq 0 ]; then
      failures+=("the site's home page, ${where}: ${wrong} request-access link(s) lead somewhere other than ${WWW_LIVE_APP_URL}/request-access, and ${right} there.")
    fi
    if ! grep -qi 'noindex' <<<"$body" && [ "$wrong" -eq 0 ] && [ "$right" -gt 0 ]; then
      say "  /: 200, indexable, its request-access links lead to ${WWW_LIVE_APP_URL}"
    fi
  else
    failures+=("the site's home page, ${where}: ${code}.")
  fi
  if http_get "$origin" /robots.txt body code "$where"; then
    if grep -qx 'Allow: /' <<<"$body" && ! grep -q '^Disallow:[[:space:]]*/' <<<"$body"; then
      say "  /robots.txt: 200, Allow: /"
    else
      failures+=("the site's robots.txt, ${where}, does not allow the site (Allow: /, and no Disallow: /): that is a test build, not a --public one.")
    fi
  else
    failures+=("the site's robots.txt, ${where}: ${code}.")
  fi
}

# site_wait_healthy — waits until live's copy of the site is running and
# healthy, for at most SITE_WAIT seconds, asking every CHECK_INTERVAL. Prints
# what it last found, and fails when that is not `running healthy`.
site_wait_healthy() {
  local deadline=$((SECONDS + SITE_WAIT)) state=''
  while :; do
    if ! state="$(www_live_state)"; then
      printf 'docker could not be asked'
      return 1
    fi
    if [ "$state" = 'running healthy' ]; then
      printf '%s' "$state"
      return 0
    fi
    [ "$SECONDS" -lt "$deadline" ] || break
    sleep "$CHECK_INTERVAL"
  done
  state="${state//$'\n'/, }"
  printf '%s' "${state:-no container}"
  return 1
}

# ---- The images built on this machine (workplan 0132 T6, with 0119) --------------

# local_images — a compose file's text on stdin; every image it names that is
# built on this machine (`image: localhost/…`), one line each, tab-separated:
#
#   <image>  <build>  <profiled>
#
# <build> is what `build:` beside it says, `-` when there is none and
# `mapping` when it says nothing on its own line (a context, a Dockerfile or
# arguments below it); <profiled> is `profiled` when `profiles:` stands beside
# it, and `-` otherwise. Beside it, as YAML has it: the keys at the image
# line's own indentation, up to the first line indented less. It reads lines,
# not YAML: an image named in a flow mapping, or taken from an anchor, has no
# line of its own, is not listed, and is left as before.
#
# The services in no profile whose build is a path come first, then the rest,
# each in the file's order. One name can stand beside two services (alpha.17's
# database and its stopped plane's own): images_ready asks for a name once,
# at its first line, which is then the one a build can be made from.
local_images() {
  awk '
    function value(line,   v) {
      v = line
      sub(/^[a-z_]+:[ \t]*/, "", v)
      sub(/[ \t]+#.*$/, "", v)
      sub(/[ \t]+$/, "", v)
      if (v ~ /^".*"$/ || v ~ /^\047.*\047$/) v = substr(v, 2, length(v) - 2)
      return v
    }
    # The mappings indented more than this line have ended.
    function ended(indent,   i, row) {
      for (i in image) if (i + 0 > indent) {
        row = image[i] "\t" (i in build ? build[i] : "-") "\t" (i in profiled ? "profiled" : "-")
        if (!(i in profiled) && (i in build) && build[i] ~ /^\.\//) first[++firsts] = row
        else rest[++rests] = row
        delete image[i]
      }
      for (i in build) if (i + 0 > indent) delete build[i]
      for (i in profiled) if (i + 0 > indent) delete profiled[i]
    }
    /^[ \t]*(#|$)/ { next }
    {
      indent = match($0, /[^ ]/) - 1
      ended(indent)
      line = substr($0, indent + 1)
      if (line ~ /^image:[ \t]/) { v = value(line); if (v ~ /^localhost\//) image[indent] = v }
      else if (line ~ /^build:([ \t]|$)/) { v = value(line); build[indent] = (v == "" ? "mapping" : v) }
      else if (line ~ /^profiles:([ \t]|$)/) profiled[indent] = 1
    }
    END {
      ended(-1)
      for (n = 1; n <= firsts; n++) print first[n]
      for (n = 1; n <= rests; n++) print rest[n]
    }'
}

# images_ready <tag> <commit> <dry-run> <compose file>… — each image those
# files at <commit> name that is built on this machine, asked for by its name
# and, where the machine has none, built from the tag's own Dockerfile, read
# from git's objects and handed to docker build on standard input: nothing in
# the checkout is read or written. In a dry run it builds nothing and says
# what the deploy would build. Each name it found missing and would build
# goes into IMAGES_MISSING.
#
# It builds only what it reads as one Dockerfile's whole build, as Compose
# would make it from the directory after the checkout: a name written out in
# full, a service in no profile, `build: ./<directory>`, and a Dockerfile
# without COPY, ADD or a mount, which would read files the standard input
# does not carry. Anything else the machine does not have is left as before,
# to the `up` that starts its service after the checkout, and said, never
# refused: this script deploys tags cut after it, whose files it has not
# seen. And it never builds a name the machine has: a rebuild of a name both
# stacks run makes the other stack's next `up` restart its database, outside
# any hold (deploy/compose/postgres/Dockerfile's header).
#
# It refuses, before anything moves: a Docker that cannot be asked, which is
# never taken for a machine without the image (hard rule 9); a tag without
# the Dockerfile its build names; a build that fails, with Docker's last
# words, without this machine's own addresses; and a build after which the
# machine still has no image of that name.
images_ready() {
  local tag="$1" commit="$2" dry_run="$3" file text listed image build profiled dir path dockerfile has out rc kept named=0
  local left='As before, it is left to the up that starts its service, after the checkout.' where
  local -a files=() built=() why=()
  local -A asked=()
  shift 3
  files=("$@")
  where="${files[*]}"
  where="${where// / and }"
  IMAGES_MISSING=()
  say "the images ${tag} runs that are built on this machine (image: localhost/… in ${where}), each asked for by its name:"
  for file in "${files[@]}"; do
    text="$(git -C "$REPO_ROOT" show "${commit}:deploy/compose/${file}")" ||
      refuse "deploy/compose/${file} at ${tag} could not be read from git's objects (above), so this machine could not be asked for the images it builds here."
    listed="$(local_images <<<"$text")" ||
      refuse "deploy/compose/${file} at ${tag} could not be read for the images it builds on this machine (above)."
    while IFS=$'\t' read -r image build profiled; do
      [ -n "$image" ] || continue
      named=$((named + 1))
      # A name the environment fills in part is not one the machine can be
      # asked for: alpha.17's stopped plane has two, in a profile.
      if ! [[ "$image" =~ ^localhost/[a-z0-9][a-z0-9._/-]*:[A-Za-z0-9_][A-Za-z0-9._-]*$ ]]; then
        say "  ${image}: not asked for: its name is not written out in full in ${file}. ${left}"
        continue
      fi
      [ -z "${asked[$image]:-}" ] || continue
      asked[$image]=1
      has="$(docker image ls --quiet "$image")" ||
        refuse "docker could not be asked whether this machine has the image ${image} (above), which ${file} at ${tag} runs." \
          "A machine that cannot be asked is not one without the image, nor one that has it. Is Docker running, and may this account ask it? Then run this again."
      if [ -n "$has" ]; then
        say "  ${image}: here"
        continue
      fi
      if [ "$profiled" = profiled ]; then
        say "  ${image}: not here, and not built now: its service is in a profile. ${left}"
        continue
      fi
      if [ "$build" = - ]; then
        say "  ${image}: not here, and not built now: ${file} names no build beside it. ${left}"
        continue
      fi
      if ! [[ "$build" =~ ^\./([A-Za-z0-9][A-Za-z0-9._-]*)/?$ ]]; then
        say "  ${image}: not here, and not built now: its build is not one directory beside ${file} (build: ./<directory>). ${left}"
        continue
      fi
      dir="${BASH_REMATCH[1]}"
      path="deploy/compose/${dir}/Dockerfile"
      git -C "$REPO_ROOT" cat-file -e "${commit}:${path}" 2>/dev/null ||
        refuse "${image} is not on this machine, and ${tag} has no ${path} to build it from, where ${file} at ${tag} says build: ${build}." \
          "${tag}'s own deploy would stop at that build, after the checkout. Cut a tag from a main that carries the Dockerfile, and deploy that."
      dockerfile="$(git -C "$REPO_ROOT" show "${commit}:${path}")" ||
        refuse "${path} at ${tag} could not be read from git's objects (above), so ${image}, which this machine does not have, could not be built."
      # Comment lines are not instructions: each of the three says in its
      # header that it has no COPY, no ADD and no --mount.
      if grep -qiE '^[[:space:]]*(COPY|ADD)[[:space:]]|--mount([^[:alnum:]_-]|$)' <<<"$(grep -vE '^[[:space:]]*#' <<<"$dockerfile")"; then
        say "  ${image}: not here, and not built now: ${path} at ${tag} reads files from beside it (COPY, ADD or a mount), so it is not the whole build. ${left}"
        continue
      fi
      IMAGES_MISSING+=("$image")
      if [ -n "$dry_run" ]; then
        say "  ${image}: not here; the deploy would build it from ${path} at ${tag}, before anything moves"
        continue
      fi
      say "  ${image}: not here; building it from ${path} at ${tag}, read from git's objects"
      # Docker's words are shown only when the build fails, its last lines:
      # --progress=plain, so that they end with the failed step's own output,
      # the Dockerfile's message among it (site-visits.sh builds GoAccess so).
      rc=0
      out="$(docker build --progress=plain --tag "$image" - <<<"$dockerfile" 2>&1)" || rc=$?
      if [ "$rc" -ne 0 ]; then
        own_address_redact "$ENV_FILE" <<<"$(tail -n 40 <<<"$out")" >&2 ||
          say "  docker's words could not be filtered, and are not shown."
        why=(
          "If this machine could not reach Docker Hub or Alpine's mirror (dl-cdn.alpinelinux.org), let it and run this again."
          "If the Dockerfile's own message above says the mirror no longer serves a version it names, no machine without the image can build it: a pull request moves the versions ${path} names, and a new tag carries it."
        )
        if [ "${#built[@]}" -gt 0 ]; then
          printf -v kept '%s, ' "${built[@]}"
          if [ "${#built[@]}" -eq 1 ]; then
            why+=("Built in this run, and kept: ${kept%, }. The next run finds it here.")
          else
            why+=("Built in this run, and kept: ${kept%, }. The next run finds them here.")
          fi
        fi
        refuse "${image} could not be built on this machine (docker's last words above), from ${path} at ${tag}. The machine has no image of that name, and ${file} at ${tag} runs it." "${why[@]}"
      fi
      # Built is not here until Docker says so: a build that does not load its
      # result into the daemon's images ends well and leaves the name missing.
      has="$(docker image ls --quiet "$image")" ||
        refuse "docker could not be asked whether this machine has the image ${image} now, after its build (above)."
      [ -n "$has" ] ||
        refuse "docker built ${image}, and this machine still has no image of that name, so ${tag}'s own deploy would build it again after the checkout." \
          "The build did not load its result into the daemon's images. docker buildx ls says which driver builds here: only the default one, docker, keeps what docker build --tag makes. Select it (docker buildx use default) and run this again."
      say "  ${image}: built"
      built+=("$image")
    done <<<"$listed"
  done
  [ "$named" -gt 0 ] || say "  none is named there"
}

# ONE LINE, ON PURPOSE. The checkout above replaces this file with the tag's
# copy while it runs. Bash reads a script as it goes, so a line after `main`
# would be read from whatever is on disk by then; `exit` on the same line is
# read before `main` starts.
main "$@"; exit $?
