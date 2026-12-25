// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DEPLOY FROM A NAMED TAG (workplan 0132 T6 (a), with 0146 T5 (a)).
 *
 * `ownpace-live` is the stack testers use, beside the OTA stack on one
 * machine. The OTA stack follows `main` every night through the gate; live
 * moves only by hand, and only to a release tag (0132 T1g, 0146 T5). Until
 * `deploy/compose/deploy-live.sh`, the managed edition had three written
 * procedures for an update that disagreed with each other, and a `git pull`
 * in live's checkout would have put whatever `main` held in front of testers.
 *
 * The script runs T6's steps 3 and 5 to 7 and writes step 9, and each of
 * these can go wrong in a way nobody would see:
 *
 *   It deploys something that is not a release. A branch, a commit, a tag
 *   that exists only on this machine, a lightweight tag, a tag whose
 *   `package.json` says another version: each is refused before anything
 *   changes, with 0146's sentence, "live runs releases: name a release tag".
 *
 *   It deploys where it should not, or over work. A `.env` without live's
 *   marker (`stack_is_live`, `stack-kind.sh`), `COMPOSE_ENV_FILES` or
 *   `COMPOSE_FILE` in the shell, a project `docker compose config` reports
 *   that is not the one the checkout chooses, no open hold, a pass still in
 *   flight, a hold so new that a pass queued before it may not have started,
 *   a database it cannot read (never taken for "nothing in flight", hard
 *   rule 9), a working tree that is not clean, and `--with-demo` are all
 *   refused before the checkout moves. None of them may reach the bring-up.
 *   Nor may a live `.env` whose `NODE_ENV` is not `production` (0132 T4) or
 *   whose `ALERT_ENABLED` is not exactly `true` (0142 T0; the owner,
 *   2026-10-04, "Refuse to deploy"), or that sets a sign-in provider's
 *   `IDP_*` key, read from `managed.env.example` (live's sign-in page offers
 *   email and password only: privacy §4.4, §7 and §8; ops-social-signin
 *   (a)), or whose `OWNPACE_REACHABLE_HOSTS` names a host (live's list stays
 *   empty: 0136 T2), or that sets `MOLLIE_API_KEY` while its stage is the
 *   Alpha's (nothing is charged during the Alpha: 0131 §3 T3), the last three
 *   read as Compose hands them to the app, `KEY=""` empty: all are named at
 *   once, by key, before the fetch and before any
 *   docker call, in a dry run too. So is a line that
 *   sets any key in a form the check does not read and the bring-up does
 *   (indented, a space before `=`, `:` for `=`), by line and key: an
 *   indented `NODE_ENV` after a correct one would pass the check and run.
 *   Live's own `.env`, the Alpha's stage with both keys empty, still deploys.
 *   Nor may a live `.env` whose `API_URL`, `WEB_URL` or `CORS_ORIGIN` is not
 *   set, not `https://`, or localhost or a loopback address, or whose
 *   `API_URL` or `CORS_ORIGIN` is not the origin `WEB_URL` names (workplan
 *   0140, Status, 2026-11-20: live's `API_URL` kept `managed.env.example`'s
 *   localhost, the api built every consent's redirect from it, and Google
 *   refused live's first connect with `redirect_uri_mismatch`). They are
 *   named with the rest, by key, with the one line that sets them, and the
 *   dry run says the same, word for word.
 *
 *   Its dry run moves something, or refuses less. `--dry-run` is what the
 *   owner runs, with the hold on, to learn whether the deploy can be undone
 *   by another tag. It must refuse all that the deploy refuses, say the same
 *   one-way or reversible the deploy then logs, and stop: the checkout, the
 *   working tree and the deploy log (not even created) as they were, and no
 *   install, bring-up or check.
 *
 *   It moves live without a copy of what ran before (workplan 0139, the
 *   owner's answer rec-copies (a), 2026-09-28; 0132 T6 step 4). Right before
 *   the checkout, with the hold on and nothing in flight, it runs
 *   `copy-before-update.sh take <tag>`, and a take that fails refuses the
 *   deploy with nothing moved. The dry run asks the same question, `take
 *   --dry-run`, and takes nothing. What it says at the end names the delete
 *   step and day 6. Until alpha.18 it passed `--trigger` too, for the task
 *   runner's database, when the tag moved the Trigger.dev pin; alpha.18
 *   removed Trigger.dev (workplan 0167 T9), so it never does now, whatever
 *   the tag moves.
 *
 *   It moves live to a tag that cannot keep it. A tag without any of the
 *   scripts live is deployed, checked and kept by (release-tag.sh's list:
 *   deploy-live.sh, exposure-check.sh, box-duties.sh, stack-kind.sh and
 *   copy-before-update.sh) would leave live without its daily duties or the
 *   copy's backstop, and the next deploy without a copy: refused before
 *   anything moves, in stand-up-live.sh's words.
 *
 *   It installs the tag on a node below the one the tag asks for (workplan
 *   0119, the move to Node 26 in alpha.4). pnpm only warns when the node is
 *   below `engines` and installs all the same, and the script goes straight
 *   on from the install to the rebuild. So it reads `engines.node` from the
 *   TAG's package.json after the fetch, without node, and refuses before
 *   anything moves, in a dry run too, in release-tag.sh's words: a node on
 *   the PATH below it (">=N" and ">=N.N.N" read whole), no node at all, a
 *   `node -v` that fails, and an `engines.node` in a form it cannot read.
 *   A tag that asks for none is not checked. A read without node takes the
 *   first `"engines"` key and stops at the first `}`, so until #1767's third
 *   review an `engines` nested under another key before the root one, or an
 *   object inside `engines` before `node`, read as asking for no node, and a
 *   Node 24 went through where JSON.parse reads ">=26"; and of `node` given
 *   twice it took the first, where JSON keeps the last. Each is refused as
 *   unread now, with nothing moved.
 *
 *   It says a deploy took when it did not. After the bring-up it asks the app
 *   at the origin in `WEB_URL`: `/api/version` must name the tag's commit AND
 *   its version (0146 T5: a right commit with the wrong version is a deploy
 *   that did not take), `/api/ready` 200, `/api/auth/mode` `managed`, the api
 *   container's NODE_ENV `production` (0132 T4), and the exposure check must
 *   pass. Any failure says the deploy did not take, keeps the hold, and exits
 *   non-zero.
 *
 *   It lifts the hold. It must not: step 8 is the owner's, after looking. So
 *   no statement it sends the database writes anything.
 *
 *   It calls a one-way deploy reversible. A migration file added to either
 *   chain, or a Trigger.dev, identity-provider or ClickHouse pin moved in
 *   `managed.yml`, since the tag that is running, makes it one-way; none makes
 *   it reversible (0146 T5). ClickHouse joined on 2026-11-01 (0119 §3 item 9):
 *   26.3 and later write parts 26.2 cannot read (the stack's pin is 26.8 since
 *   the owner's decision of 2026-11-02), the verdict called a tag that moved
 *   only that pin reversible, and the copy before the update holds no
 *   ClickHouse volume, which it now says when that pin moves. "The tag that is running" is the last deploy the
 *   log says took. It is not the only thing compared: a deploy that did not
 *   take since may have run its bring-up, and its API applies its migrations
 *   when it starts, so going back to the running tag after one is one-way too
 *   (review of the first build). Every such deploy, and the checkout's HEAD,
 *   are compared as well; and with no deploy that took, what ran before the
 *   log's first line is named nowhere, and a first deploy that was one-way
 *   over it keeps the next one-way.
 *
 *   It lets the log decide the exit. A log that cannot be written at the end
 *   once made a deploy past the checkout exit 1, "refused, as they were",
 *   without saying it did not take or that the hold stays on. The log is
 *   checked before the checkout, and a line that still cannot be written is
 *   printed for the owner, after the outcome, with the outcome's exit.
 *
 *   It serves www.ownpace.eu wrong, or from the wrong project (workplan 0139
 *   T10, with 0132 T6). With `WWW_LIVE=true` in live's `.env` the script
 *   builds the tag's site with `--public` and brings it up under the project
 *   `ownpace-live-www` (live's, with `-www`), a name it builds from live's
 *   project. In live's checkout a bare
 *   `docker compose -f deploy/compose/www.yml` puts the site in live's own
 *   project (#1275's header), where one `--remove-orphans` removes live or the
 *   site. So, before the checkout moves and in a dry run too: a missing
 *   `WWW_PORT` or `WWW_BIND`, a `WWW_PORT` that is not one port from 1 to
 *   65535, a switch that is neither `true` nor `false`, a
 *   `www` service in live's project, a tag whose `www.yml` gives its
 *   container a fixed name or that has no
 *   site, a tag whose texts still carry placeholders, naming the count, a
 *   tag whose `--public --check` refuses by itself (a legal page marked
 *   draft, from 0139 T2's check on), saying `WWW_LIVE=false` deploys the app
 *   alone, and a tag whose full `--public` build refuses for any other reason
 *   (the tag's own site, test-built from git's objects: `--check` for the
 *   count, then the build the deploy runs after the checkout) are each
 *   refused. After the bring-up the site is built in the checkout, brought
 *   up with `-p ownpace-live-www` and live's `--env-file`, waited for until
 *   healthy, and asked on loopback: 200, no `noindex`, `robots.txt`
 *   allowing, and at least one request-access link, every one on the
 *   production app. Any of that failing is a deploy that did not take, with
 *   the hold on, like any other check. And with the switch off, nothing about
 *   the site runs at all.
 *
 *   It learns that an image cannot be built once the checkout has moved
 *   (workplan 0132 T6, with 0119). Three images are built on the machine
 *   itself, under names that end in the hash of their Dockerfile's
 *   instructions: the database's and the pooler's (`managed.yml`) and the
 *   site's nginx (`www.yml`). A release that changes one of those Dockerfiles
 *   is a name the machine does not have, and the script found that out late:
 *   the bring-up built the database's at its first step and the pooler's
 *   after it, both after the checkout and inside the hold, and the site step
 *   built the third after the release's migrations had been applied. Each
 *   takes exact Alpine package versions, and Alpine's mirror keeps only a
 *   package's newest build, so a build that passed on the day of the release
 *   can fail days later. Live's deploys of alpha.28 and alpha.30 built them
 *   by hand, by name, before the hold (0132's Status, R1b). Now the script
 *   does, among its refusals: for each `image: localhost/…` the tag's
 *   `managed.yml` names (and its `www.yml`, when the site is on) it asks the
 *   machine by that name, and builds what is missing from the tag's own
 *   Dockerfile, read from git's objects and handed to `docker build` on
 *   standard input, before the database is asked, the copy is taken or the
 *   checkout moves. A build that fails refuses the deploy, naming the image,
 *   with Docker's last words and nothing moved; so do a machine that cannot
 *   be asked (never taken for one without the image), a tag without the
 *   Dockerfile, and a build that leaves the machine without the name. A run
 *   that is then refused for the hold has built what was missing, so a run
 *   before the hold opens builds outside it. A dry run builds nothing: it
 *   names what the deploy would build, and says that it cannot say whether
 *   that build passes. What the script does not read as one Dockerfile's
 *   whole build (a name the environment fills in part, a service in a
 *   profile, no `build:` or one that is not one directory, a Dockerfile with
 *   COPY, ADD or a mount) it leaves as before, to the `up` after the
 *   checkout, and says so. A name two services run is built for the one a
 *   build can be made for, whichever stands first. And this checkout's three
 *   are read: a machine with none of them builds exactly the three.
 *
 * HOW IT RUNS. Every case builds a checkout of its own: a real git repository
 * with a bare `origin` beside it, whose commits carry the script under test,
 * the two helpers it sources, the real `managed.yml`, one file in each
 * migration chain, and three stand-ins committed beside the script:
 * `bootstrap-managed.sh`, which records its arguments and the commit checked
 * out when it was called, `exposure-check.sh`, which records its arguments
 * and exits as told, and `copy-before-update.sh`, which records its arguments
 * and the commit checked out when it was called, and fails when told. The
 * real one has a guard of its own (one-copy-before-each-update). The real check (0132 T3 (b)) is on `main` since #1271 and
 * has a guard of its own; this one asks only that the deploy runs it with
 * live's `.env` and fails when it fails. git is real,
 * so tags, `ls-remote` and the diff between two tags behave as they do on the
 * machine. `docker`, `psql`, `curl` and `pnpm` are stubs on the PATH. The
 * `docker` stub runs `compose exec postgres sh -c …` here, so the script's own
 * psql command line is what runs, against the `psql` stub; that stub answers
 * a fixture, or, in the last block, hands the SQL to PGlite with both
 * migration chains applied. `HOME` is the case's own directory, so the
 * deploy log lands in `~/.persistent/<project>` under it.
 *
 * For the site, every commit also carries `www.yml` (the real one, its
 * container named after its project as #1275 makes it) and a stand-in
 * `site/build.mjs` that keeps the real one's contract: `--public` with an app
 * URL that is not production refuses, `--check` prints the real summary line
 * with the count a release commits in `site/drafts` and stops, a `--public`
 * build with a count refuses, and one at a release that commits
 * `site/refuses` refuses with those words, its count 0. The `docker` stub answers `ps` and `inspect` for the
 * site and records `compose -p … up`; the `curl` stub serves the checkout's
 * `site/dist` on 127.0.0.1 once that `up` ran, as nginx would. One case builds
 * the real `site/` from its tag, with the real count, or the real full
 * build's verdict when that count is 0.
 *
 * For the images built on the machine, the `docker` stub answers
 * `image ls --quiet <name>` from a list of the names the machine has, which
 * starts as the running release's own, and records a `build`: its command
 * line, the Dockerfile it was handed on standard input and the commit checked
 * out while it ran. A build that passes adds its name to the list.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { PgliteEngine } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { APP_TEMPLATE, expectedAppHeaders } from './app-headers.mjs';
import { withoutSwitch, withoutWorker } from './job-runner-fixtures.ts';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE_DIR = join(REPO_ROOT, 'deploy', 'compose');
const SCRIPT = 'deploy-live.sh';
/** What reads the app's headers after a deploy (0158 T4), as every tag from it carries them. */
const HEADER_READER = ['scripts/app-headers.mjs', 'scripts/nginx-config.mjs'];

/** 0146 T5's sentence, which every refusal of a ref carries. */
const RELEASE_SENTENCE = 'live runs releases: name a release tag';

/** The running release and the one being deployed, as the cases name them. */
const RUNNING = { tag: 'v0.2.0-alpha.1', version: '0.2.0-alpha.1' };
const NEXT = { tag: 'v0.2.0-alpha.2', version: '0.2.0-alpha.2' };

/** The public origin in the fixture's `.env`. It must never be printed. */
const APP_HOST = 'app.example.test';
/** The sign-in service in the fixture's `.env`, which the app's policy names. */
const ISSUER = 'https://id.example.test';

const CASE_MS = 60_000;
const PGLITE_CASE_MS = 180_000;
const CLEANUP_MS = 120_000;

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
// The temp folders are many and full; under a loaded full run a synchronous
// rm of them all outlasted the 10 s hook timeout. Removed side by side, with
// room to finish.
afterAll(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true, maxRetries: 3 })));
}, CLEANUP_MS);

// PGlite for the `psql` stub, a separate node process. Resolved from the
// ledger package, which is where the dependency is declared.
// PostgreSQL 18, as live and the OTA stack run it: these rehearse SQL that runs there, so they
// stay on the old engine while the appliance's PGlite moves to 19 (workplan 0181 D5 (c);
// held by scripts/the-old-engine-only-carries-over.unit.test.ts).
const requireFromLedger = createRequire(join(REPO_ROOT, 'packages', 'ledger', 'package.json'));
const PGLITE_CJS = requireFromLedger.resolve('pglite-postgres18');
const PGCRYPTO_CJS = requireFromLedger.resolve('pglite-postgres18/contrib/pgcrypto');

interface PgliteLike {
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
}
type PgliteCtor = new (dir: string, opts: unknown) => PgliteLike;
const { PGlite } = requireFromLedger('pglite-postgres18') as { PGlite: PgliteCtor };
const { pgcrypto } = requireFromLedger('pglite-postgres18/contrib/pgcrypto') as { pgcrypto: unknown };
/** The same engine for the ledger's own driver, which migrates the rehearsal's database. */
const POSTGRESQL_18 = { PGlite, pgcrypto } as unknown as PgliteEngine;

// ---------------------------------------------------------------------------
// The stubs
// ---------------------------------------------------------------------------

/** The site's project, and the container id the stub gives it once it is up. */
const SITE_PROJECT = 'ownpace-live-www';
const SITE_ID = '5173e0001';
/** The id `compose ps -q api` answers for live's api container. */
const API_ID = 'a91e0001';

/**
 * docker: `compose config`, `compose exec -T postgres sh -c …`, for the api's
 * NODE_ENV `compose ps -q api` and `container inspect` of that id, and for the
 * site `ps` of a project's `www` containers (never the whole daemon),
 * `inspect` of the site's container, and `compose -p ownpace-live-www … up`.
 * And for the images built on the machine, `image ls --quiet <name>` and
 * `build --progress=plain --tag <name> -`.
 * Nothing else: an exec into the api is refused (0146 T13a).
 */
const DOCKER_STUB = `#!/usr/bin/env bash
printf 'docker %s\\n' "$*" >>"$STUB_LOG"
case "$1" in
  ps)
    shift
    project='' service='' name=''
    while [ "$#" -gt 0 ]; do
      case "$1" in
        -a | -q) shift ;;
        --filter)
          case "$2" in
            label=com.docker.compose.project=*) project="\${2#label=com.docker.compose.project=}" ;;
            label=com.docker.compose.service=*) service="\${2#label=com.docker.compose.service=}" ;;
            name=*) name="\${2#name=}" ;;
            *) echo "docker stub: unexpected filter: $2" >&2; exit 95 ;;
          esac
          shift 2
          ;;
        --format) shift 2 ;;
        *) echo "docker stub: unexpected ps argument: $1" >&2; exit 95 ;;
      esac
    done
    if [ -n "\${STUB_DOCKER_PS_FAIL:-}" ]; then echo 'Cannot connect to the Docker daemon' >&2; exit 1; fi
    # The worker, by the container name managed.yml gives it (workplan 0167 T7).
    if [ -n "$name" ]; then
      [ "$name" = '^ownpace-live-worker$' ] || { echo "docker stub: unexpected name filter: $name" >&2; exit 95; }
      [ -z "\${STUB_WORKER_ID:-}" ] || [ -f "$STUB_LOG.worker-gone" ] || echo "$STUB_WORKER_ID"
      exit 0
    fi
    [ -n "$project" ] || { echo "docker stub: a ps of the whole daemon: $*" >&2; exit 95; }
    [ "$service" = www ] || { echo "docker stub: unexpected service filter: $service" >&2; exit 95; }
    if [ "$project" = ${SITE_PROJECT} ]; then
      [ ! -f "$STUB_SITE_UP" ] || echo ${SITE_ID}
      exit 0
    fi
    # Another project's www service: STUB_WWW_IN is <project>:<name>.
    if [ -n "\${STUB_WWW_IN:-}" ] && [ "$project" = "\${STUB_WWW_IN%%:*}" ]; then echo "\${STUB_WWW_IN#*:}"; fi
    exit 0
    ;;
  inspect)
    [ "\${*: -1}" = ${SITE_ID} ] || { echo "docker stub: unexpected inspect: $*" >&2; exit 93; }
    printf '%s\\n' "\${STUB_SITE_STATE:-running healthy}"
    exit 0
    ;;
  container)
    # The api container's environment, read from Docker after the bring-up
    # (0132 T4; 0146 T13a: the distroless image has no printenv to exec).
    [ "$2" = inspect ] && [ "$3" = --format ] && [ "$4" = '{{range .Config.Env}}{{println .}}{{end}}' ] && [ "$5" = ${API_ID} ] ||
      { echo "docker stub: unexpected container call: $*" >&2; exit 93; }
    printf '%s\\n' PATH=/usr/local/sbin:/usr/local/bin "NODE_ENV=\${STUB_NODE_ENV:-production}"
    exit 0
    ;;
  stop | rm)
    [ "\${*: -1}" = ownpace-live-worker ] || { echo "docker stub: unexpected $1: $*" >&2; exit 92; }
    [ "$1" = stop ] || : >"$STUB_LOG.worker-gone"
    exit "\${STUB_WORKER_STOP_EXIT:-0}"
    ;;
  image)
    # Whether the machine has an image, asked by its whole name: the names in
    # STUB_IMAGES, one a line. Its id when it does, nothing when it does not;
    # a daemon that cannot be asked fails the call, which is neither.
    [ "$2" = ls ] && [ "$3" = --quiet ] && [ "$#" -eq 4 ] || { echo "docker stub: unexpected image call: $*" >&2; exit 91; }
    if [ -n "\${STUB_IMAGES_FAIL:-}" ]; then echo 'Cannot connect to the Docker daemon' >&2; exit 1; fi
    if grep -qxF -- "$4" "$STUB_IMAGES"; then echo 5ca1ab1e0001; fi
    exit 0
    ;;
  build)
    # An image built by name from the Dockerfile on standard input and nothing
    # else: no context, no file. The Dockerfile it was handed is kept under
    # the name, with the commit checked out while it ran. STUB_BUILD_FAIL
    # names the images whose build fails, saying STUB_BUILD_WORDS;
    # STUB_BUILD_NOT_KEPT builds and leaves the machine without the name.
    [ "$2" = --progress=plain ] && [ "$3" = --tag ] && [ "$5" = - ] && [ "$#" -eq 5 ] || { echo "docker stub: unexpected build: $*" >&2; exit 90; }
    kept="$STUB_BUILDS/\${4//\\//_}"
    cat >"$kept"
    git -C "$STUB_WORK" rev-parse HEAD >"$kept.head"
    case ",\${STUB_BUILD_FAIL:-}," in
      *",$4,"*)
        printf '%s\\n' "\${STUB_BUILD_WORDS:-ERROR: failed to solve: the build did not complete successfully: exit code: 1}" >&2
        exit 1
        ;;
    esac
    [ -n "\${STUB_BUILD_NOT_KEPT:-}" ] || printf '%s\\n' "$4" >>"$STUB_IMAGES"
    exit 0
    ;;
  compose) shift ;;
  *) echo "docker stub: unexpected call: $*" >&2; exit 98 ;;
esac
file='' env_file='' named=''
while [ "$#" -gt 0 ]; do
  case "$1" in
    -p) named="$2"; shift 2 ;;
    -f) file="$2"; shift 2 ;;
    --env-file) env_file="$2"; shift 2 ;;
    --profile) shift 2 ;;
    *) break ;;
  esac
done
[ -n "$env_file" ] || env_file="$(dirname "$file")/.env"
# The project, picked the way Compose picks it.
project="\${COMPOSE_PROJECT_NAME:-}"
[ -n "$project" ] || project="$(sed -n 's/^COMPOSE_PROJECT_NAME=//p' "$env_file" 2>/dev/null | tail -n 1)"
[ -n "$project" ] || project="$(sed -n 's/^name: *//p' "$file")"
project="\${STUB_PROJECT:-$project}"
[ -z "$named" ] || project="$named"
case "$1" in
  up)
    # Only the site is ever brought up by the script itself.
    [ "$project" = ${SITE_PROJECT} ] || { echo "docker stub: up in $project" >&2; exit 94; }
    bind="$(sed -n 's/^WWW_BIND=//p' "$env_file" | tail -n 1)"
    if [ -n "\${STUB_WWW_UP_EXIT:-}" ]; then
      echo "Error response from daemon: failed to bind host port for $bind: address already in use" >&2
      exit "$STUB_WWW_UP_EXIT"
    fi
    : >"$STUB_SITE_UP"
    echo " Container ${SITE_PROJECT}  Started, published on $bind"
    exit 0
    ;;
  config) printf 'name: %s\\nservices: {}\\n' "$project"; exit 0 ;;
  stop | rm)
    [ "\${*: -1}" = worker ] || { echo "docker stub: unexpected compose $1: $*" >&2; exit 97; }
    [ "$1" = stop ] || : >"$STUB_LOG.worker-gone"
    [ "$1" = stop ] || [ -z "\${STUB_LOCK_INDEX:-}" ] || : >"$STUB_LOCK_INDEX"
    exit "\${STUB_WORKER_STOP_EXIT:-0}"
    ;;
  ps)
    # The worker, when this managed.yml defines it (workplan 0167 T7).
    if [ "$2" = -a ] && [ "$3" = -q ] && [ "$4" = worker ]; then
      [ -z "\${STUB_WORKER_ID:-}" ] || [ -f "$STUB_LOG.worker-gone" ] || echo "$STUB_WORKER_ID"
      exit 0
    fi
    # The api container's id, for its NODE_ENV (above); none when it is not running.
    [ "$2" = -q ] && [ "$3" = api ] || { echo "docker stub: unexpected compose ps: $*" >&2; exit 97; }
    [ -n "\${STUB_API_NOT_RUNNING:-}" ] || echo ${API_ID}
    exit 0
    ;;
  exec)
    shift
    [ "$1" = -T ] && shift
    svc="$1"; shift
    # The api container is distroless (0146 T13): no shell, no printenv. An
    # exec of either fails as Docker fails it there, which is what a script
    # from before T13a met (the two-run deploy, below).
    if [ "$svc" = api ]; then
      echo "OCI runtime exec failed: exec failed: unable to start container process: exec: \\"$1\\": executable file not found in \\$PATH: unknown" >&2
      exit 126
    fi
    if [ "$svc" != postgres ] || [ "$1" != sh ] || [ "$2" != -c ]; then
      echo "docker stub: unexpected exec: $svc $*" >&2; exit 97
    fi
    export POSTGRES_USER=openmigrate POSTGRES_DB=openmigrate
    exec sh -c "$3"
    ;;
esac
echo "docker stub: unexpected compose call: $*" >&2
exit 96
`;

/** psql: a fixture answer, a failure, or PGlite when STUB_PGLITE names a data directory. */
const PSQL_STUB = (node: string) => `#!${node}
const fs = require('fs');
const args = process.argv.slice(2);
const ci = args.indexOf('-c');
const sql = ci >= 0 ? args[ci + 1] : fs.readFileSync(0, 'utf8');
fs.appendFileSync(process.env.STUB_LOG, 'psql ' + args.join(' ') + '\\n');
fs.appendFileSync(process.env.STUB_SQL_LOG, sql + '\\n-- (end of one psql call)\\n');
if (process.env.STUB_PSQL_FAIL) {
  process.stderr.write('psql: error: connection to server on socket failed\\n');
  process.exit(2);
}
if (!process.env.STUB_PGLITE) {
  process.stdout.write(process.env.STUB_PSQL_ANSWER || '');
  process.exit(0);
}
(async () => {
  const { PGlite } = require(${JSON.stringify(PGLITE_CJS)});
  const { pgcrypto } = require(${JSON.stringify(PGCRYPTO_CJS)});
  const db = new PGlite(process.env.STUB_PGLITE, { extensions: { pgcrypto } });
  let code = 0;
  try {
    // One statement, its columns by position, the way psql -At prints them.
    const r = await db.query(sql, [], { rowMode: 'array' });
    for (const row of r.rows) {
      process.stdout.write(row.map((v) => (v == null ? '' : String(v))).join('|') + '\\n');
    }
  } catch (e) {
    process.stderr.write('ERROR:  ' + (e && e.message ? e.message : String(e)) + '\\n');
    code = 3;
  } finally {
    await db.close();
  }
  process.exit(code);
})();
`;

/**
 * curl: answers from STUB_HTTP/<path with / as _>.code and .body, and with -D
 * its .headers (nothing when the case wrote none); no file, no connection.
 */
const CURL_STUB = `#!/usr/bin/env bash
out='' fmt='' url='' hdr=''
while [ "$#" -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    -w) fmt="$2"; shift 2 ;;
    -D) hdr="$2"; shift 2 ;;
    --max-time | -m | --connect-timeout) shift 2 ;;
    -*) shift ;;
    *) url="$1"; shift ;;
  esac
done
printf 'curl %s\\n' "$url" >>"$STUB_LOG"
host="\${url#*://}"
host="\${host%%/*}"
path="\${url#*://}"
path="\${path#*/}"
name="\${path//\\//_}"
case "$host" in
  127.0.0.1:*)
    # The site, on loopback: an answer the case wrote, or else nginx over the
    # checkout's site/dist once the site is up.
    name="site_\${name}"
    if [ ! -f "$STUB_HTTP/$name.code" ]; then
      [ -f "$STUB_SITE_UP" ] || exit 7
      file="$STUB_SITE_DIST/\${path:-index.html}"
      if [ -f "$file" ]; then code=200; else code=404; file=/dev/null; fi
      if [ -n "$out" ]; then cp "$file" "$out"; else cat "$file"; fi
      [ -z "$fmt" ] || printf '%s' "$code"
      exit 0
    fi
    ;;
esac
[ -f "$STUB_HTTP/$name.code" ] || exit 7
if [ -n "$out" ]; then cp "$STUB_HTTP/$name.body" "$out"; else cat "$STUB_HTTP/$name.body"; fi
if [ -n "$hdr" ]; then
  if [ -f "$STUB_HTTP/$name.headers" ]; then cp "$STUB_HTTP/$name.headers" "$hdr"; else : >"$hdr"; fi
fi
[ -n "$fmt" ] && cat "$STUB_HTTP/$name.code"
exit 0
`;

const PNPM_STUB = `#!/usr/bin/env bash
printf 'pnpm %s\\n' "$*" >>"$STUB_LOG"
exit "\${STUB_PNPM_EXIT:-0}"
`;

/** The bring-up, as a stand-in committed beside the script: what it was asked, and at which commit. */
const BOOTSTRAP_STUB = `#!/usr/bin/env bash
printf 'bootstrap %s head=%s\\n' "$*" "$(git -C "$(dirname "$0")/../.." rev-parse HEAD)" >>"$STUB_LOG"
# A tracked file changed: apps/worker/package.json without its last newline,
# as the task deploy leaves it on live, when told that file; RELEASE otherwise.
case "\${STUB_BOOTSTRAP_DIRTIES:-}" in
  '') ;;
  apps/worker/package.json)
    f="$(dirname "$0")/../../apps/worker/package.json"
    printf '%s' "$(cat "$f")" >"$f.stripped" && mv "$f.stripped" "$f" ;;
  *) printf 'changed by the deploy\\n' >>"$(dirname "$0")/../../RELEASE" ;;
esac
# The deploy log's directory made a file while the deploy runs, so that the
# line at the end cannot be written, whoever runs this.
if [ -n "\${STUB_BREAK_LOG_DIR:-}" ]; then
  rm -rf "$STUB_BREAK_LOG_DIR"
  mkdir -p "$(dirname "$STUB_BREAK_LOG_DIR")"
  printf 'not a directory\\n' >"$STUB_BREAK_LOG_DIR"
fi
exit "\${STUB_BOOTSTRAP_EXIT:-0}"
`;

/**
 * The copy before the update (0139), as a stand-in: what it was asked, at
 * which commit, and a refusal when told.
 */
const COPY_STUB = `#!/usr/bin/env bash
printf 'copy-before-update %s head=%s\\n' "$*" "$(git -C "$(dirname "$0")/../.." rev-parse HEAD)" >>"$STUB_LOG"
if [ -n "\${STUB_COPY_FAIL:-}" ]; then echo "[copy-before-update] refused: \${STUB_COPY_FAIL}" >&2; exit 1; fi
exit 0
`;

/** 0132 T3 (b)'s check, as a stand-in: what it was asked, and the exit it was told to give. */
const EXPOSURE_STUB = `#!/usr/bin/env bash
printf 'exposure-check %s\\n' "$*" >>"$STUB_LOG"
exit "\${STUB_EXPOSURE_EXIT:-0}"
`;

/** The production app, the one URL a `--public` build accepts (site/prices.mjs). */
const PUBLIC_APP = 'https://app.ownpace.eu';

/**
 * `site/build.mjs`, as a stand-in committed at each release: the real one's
 * contract, with the count of unfilled placeholders the release commits in
 * `site/drafts`. `--check` prints the count and stops, as the real one does,
 * before every other refusal: a release that commits `site/refuses` has a
 * `--public` build that throws its words with a count of 0, as the real one
 * does for a refusal beyond the count. A release that commits
 * `site/check-refuses` has a `--public --check` that prints those words, then
 * the count last, and exits 1, as the real one does from 0139 T2 on for a
 * legal page whose version line says draft. `STUB_SITE_BUILD_EXIT` fails only
 * the build in the checkout (a disk that filled, say), not the test build. It
 * records its arguments, the six settings it reads (the alpha's stage, which
 * renders the tester guide, among them: 0144 T1; Google's scope class, which
 * decides how many sign-ins Leaving Google says: the owner, 2026-10-18; and
 * the country the service runs in, which the home page names: 0176 D16 (a))
 * and the directory it lives in.
 */
const SITE_BUILD_STUB = `#!/usr/bin/env node
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const e = process.env;
appendFileSync(
  e.STUB_LOG,
  \`site-build \${args.join(' ')} app=\${e.OWNPACE_APP_URL ?? '-'} sha=\${e.GIT_SHA ?? '-'} status=\${e.OWNPACE_STATUS_URL ?? '-'} stage=\${e.OWNPACE_STAGE ?? '-'} scope=\${e.GOOGLE_ACCOUNT_SCOPE_CLASS ?? '-'} country=\${e.OWNPACE_COUNTRY ?? '-'} here=\${HERE}\\n\`,
);
const pub = args.includes('--public');
const app = (e.OWNPACE_APP_URL ?? '').trim();
if (!app) throw new Error('OWNPACE_APP_URL is not set');
if (pub && app !== '${PUBLIC_APP}') throw new Error('--public builds the site for ${PUBLIC_APP}');
const drafts = Number(readFileSync(join(HERE, 'drafts'), 'utf8').trim());
if (args.includes('--check')) {
  const refused = pub && existsSync(join(HERE, 'check-refuses'));
  if (refused) console.error(readFileSync(join(HERE, 'check-refuses'), 'utf8').trim());
  console.log(\`[site] 3 pages across 2 locales, \${drafts} unfilled placeholder(s)\`);
  process.exit(refused ? 1 : 0);
}
if (pub && drafts > 0) throw new Error(\`\${drafts} placeholder token(s) are still unfilled\`);
if (pub && existsSync(join(HERE, 'refuses'))) throw new Error(readFileSync(join(HERE, 'refuses'), 'utf8').trim());
const dist = join(HERE, 'dist');
if (e.STUB_SITE_BUILD_EXIT && dist === e.STUB_SITE_DIST) process.exit(Number(e.STUB_SITE_BUILD_EXIT));
mkdirSync(dist, { recursive: true });
for (const f of readdirSync(dist)) rmSync(join(dist, f), { recursive: true, force: true });
writeFileSync(
  join(dist, 'index.html'),
  \`<html><head>\${pub ? '' : '<meta name="robots" content="noindex, nofollow" />'}</head>\` +
    \`<body><a href="\${app}/request-access?tier=family">Request access</a></body></html>\\n\`,
);
writeFileSync(join(dist, 'robots.txt'), pub ? 'User-agent: *\\nAllow: /\\n' : 'User-agent: *\\nDisallow: /\\n');
console.log(pub ? '[site] PUBLIC build' : '[site] test build');
`;

// ---------------------------------------------------------------------------
// A checkout of its own
// ---------------------------------------------------------------------------

/** A release after the running one, and what it changes. */
interface Release {
  tag: string;
  /** The root package.json's version at this commit (default: the tag without its v). */
  version?: string;
  /** A migration file this commit adds to the shared chain. */
  ledger?: string;
  /** A migration file this commit adds to the managed chain. */
  managed?: string;
  /** Move the Trigger.dev pin in managed.yml to this version. */
  trigger?: string;
  /** Move the identity provider's pin in managed.yml to this version. */
  zitadel?: string;
  /** Move ClickHouse's pin in managed.yml to this tag (the digest stays; the verdict reads the line). */
  clickhouse?: string;
  /** Tag it without -a. */
  lightweight?: boolean;
  /** Push the tag to origin (default true). */
  push?: boolean;
  /** Remove these files from deploy/compose at this commit. */
  omit?: string[];
  /** Take the Trigger.dev image lines out of managed.yml at this commit, so its pin cannot be read. */
  noTriggerPin?: boolean;
  /** managed.yml changed further, after the pins (workplan 0167 T7). */
  yml?: (yml: string) => string;
  /** Files written at the tag, by path from the checkout's root. */
  files?: Record<string, string>;
  /** Change the hash in the Trigger.dev builds' names at this commit, the version kept: a change to their Dockerfiles alone (0146 T16). */
  triggerBuild?: boolean;
  /** Start this commit's managed.yml from the real file, whose Trigger.dev images are built here, after a running release that pulled them. */
  builtTrigger?: boolean;
  /** The count of unfilled placeholders the site at this commit has (default 0). */
  siteDrafts?: number;
  /** What the site's `--public` build at this commit refuses with, beyond the count (its `--check` passes). */
  siteRefuses?: string;
  /** What the site's `--public --check` at this commit refuses with, printing its count and exiting 1. */
  siteCheckRefuses?: string;
  /** Give www.yml's container a fixed name at this commit, as before #1275. */
  fixedSiteName?: boolean;
  /** Remove site/build.mjs at this commit. */
  noSite?: boolean;
  /** Put the real site/ at this commit, in place of the stand-in. */
  realSite?: boolean;
  /** User units this commit carries in deploy/compose/systemd/, by file name. */
  units?: Record<string, string>;
  /** deploy-live.sh at this commit, in place of the one the commit before it carries. */
  script?: string;
  /** The root package.json's engines.node at this commit (default: no engines at all). */
  engines?: unknown;
  /** The root package.json's whole text at this commit, given its version, in place of the one `version` and `engines` make. */
  packageText?: (version: string) => string;
  /** The app's nginx template at this commit, made from the one before it (workplan 0158 T4). */
  template?: (text: string) => string;
  /** Take scripts/app-headers.mjs and scripts/nginx-config.mjs out at this commit, as a tag cut before 0158 T4. */
  noHeaderReader?: boolean;
  /** www.yml changed at this commit, after its container's name. */
  www?: (yml: string) => string;
}

interface Stage {
  root: string;
  work: string;
  compose: string;
  log: string;
  sqlLog: string;
  http: string;
  deployLog: string;
  /** Made by the docker stub when the site is brought up. */
  siteUp: string;
  /** The names of the images the machine has, one a line: what the docker stub answers `image ls` from. */
  images: string;
  /** Where the docker stub keeps the Dockerfile each `build` was handed, and the commit checked out then. */
  builds: string;
  env: NodeJS.ProcessEnv;
  commit: Record<string, string>;
}

const LIVE_ENV = [
  'COMPOSE_PROJECT_NAME=ownpace-live',
  'STACK_KIND=production',
  // Live's three addresses from outside, one origin, as live has them since
  // 2026-11-20 (workplan 0140, Status): the deploy refuses any of them unset,
  // not https://, on localhost, or, for the last two, another origin.
  `WEB_URL=https://${APP_HOST}`,
  `API_URL=https://${APP_HOST}`,
  `CORS_ORIGIN=https://${APP_HOST}`,
  'POSTGRES_USER=openmigrate',
  'POSTGRES_DB=openmigrate',
  // Live names its mode (workplan 0132 T4) and has its alerts on (0142 T0):
  // the deploy refuses a .env without either (the owner, 2026-10-04).
  'NODE_ENV=production',
  'ALERT_ENABLED=true',
  // The address live's pages show a tester before and after sign-in (0144 T6
  // (a)): the deploy refuses it empty, or not one address (the owner,
  // 2026-11-29: "support yes").
  'VITE_SUPPORT_EMAIL=support@example.eu',
  // The issuer the web image was built with, which its policy names (0158 T4).
  `VITE_OIDC_ISSUER=${ISSUER}`,
  '',
].join('\n');

/** Live's copy of the site: its port, and the front's address (RFC 5737), never to be printed. */
const SITE_PORT = '20125';
const SITE_BIND = '192.0.2.10';
/** Live's `.env` with the site switched on. */
const SITE_ENV = `${LIVE_ENV}WWW_LIVE=true\nWWW_PORT=${SITE_PORT}\nWWW_BIND=${SITE_BIND}\n`;
/** A WWW_PORT of five digits that is no port: one past 65535. Never to be printed either. */
const PORT_PAST_THE_LAST = '65536';

/**
 * The output with every git object id taken out, for the checks that a value is never printed.
 * The fixture's commits are made afresh each run, so their ids differ every time, and a value of
 * five digits can turn up inside one by chance. On 2026-11-21 main's CI printed the tag's commit
 * `14c871106ed766553629…`, which holds `65536`, and failed a refusal that printed no port at all.
 * A port has at most five digits and an address has dots, so taking out runs of 7 to 40 hex
 * digits takes out no value these checks look for.
 */
function withoutObjectIds(out: string): string {
  return out.replace(/\b[0-9a-f]{7,40}\b/g, '<object id>');
}

/** www.yml as #1275 makes it: the container named after its project. Idempotent once #1275 is on main. */
function wwwYml(fixed = false): string {
  const real = readFileSync(join(COMPOSE_DIR, 'www.yml'), 'utf8');
  const derived = real.replace(/^(\s*container_name:\s*)ownpace-www\s*$/m, '$1${COMPOSE_PROJECT_NAME}');
  if (!/^\s*container_name:\s*\$\{COMPOSE_PROJECT_NAME\}\s*$/m.test(derived)) {
    throw new Error("www.yml's container_name is neither ownpace-www nor ${COMPOSE_PROJECT_NAME}: this fixture needs a look");
  }
  return fixed ? derived.replace(/^(\s*container_name:\s*).*$/m, '$1ownpace-www') : derived;
}

const gitEnv = (home: string): NodeJS.ProcessEnv => ({
  PATH: `${dirname(process.execPath)}:${process.env.PATH ?? ''}`,
  HOME: home,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Fixture',
  GIT_AUTHOR_EMAIL: 'fixture@example.test',
  GIT_COMMITTER_NAME: 'Fixture',
  GIT_COMMITTER_EMAIL: 'fixture@example.test',
  LANG: 'C',
});

function git(root: string, cwd: string, ...args: string[]): string {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: gitEnv(root) });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function writeExec(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  chmodSync(path, 0o755);
}

function packageJson(version: string, engines?: unknown): string {
  const pkg = engines === undefined ? { name: 'ownpace', version, private: true } : { name: 'ownpace', version, private: true, engines: { node: engines } };
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

/**
 * A node that answers `-v` with `version` and hands everything else to the
 * node running this test, first on a PATH of its own: the node the script
 * finds with `command -v node` (workplan 0119, the move to Node 26).
 */
function nodeSaying(s: Stage, version: string): { dir: string; node: string } {
  const dir = join(s.root, `node-${version}`);
  writeExec(
    join(dir, 'node'),
    `#!/usr/bin/env bash\nif [ "$#" -eq 1 ] && { [ "$1" = -v ] || [ "$1" = --version ]; }; then echo '${version}'; exit 0; fi\nexec '${process.execPath}' "$@"\n`,
  );
  return { dir, node: join(dir, 'node') };
}

/**
 * The case's PATH with no node on it: each directory that holds one is
 * replaced by a directory of links to everything else in it, so git, bash
 * and the stubs are all still there.
 */
function pathWithoutNode(s: Stage): string {
  return (s.env.PATH ?? '')
    .split(':')
    .filter(Boolean)
    .map((dir, i) => {
      if (!existsSync(join(dir, 'node')) && !existsSync(join(dir, 'nodejs'))) return dir;
      const shadow = join(s.root, `no-node-${i}`);
      mkdirSync(shadow, { recursive: true });
      for (const entry of readdirSync(dir)) {
        if (entry !== 'node' && entry !== 'nodejs') symlinkSync(join(dir, entry), join(shadow, entry));
      }
      return shadow;
    })
    .join(':');
}

/**
 * managed.yml with one of its pins moved. Fails the case if the pin was not
 * found. Trigger.dev's is the version default, in either form its image lines
 * have had: ghcr's image, or the build here since 0146 T16
 * (`localhost/trigger.dev:${TRIGGER_IMAGE_TAG:-v…}-<hash>`).
 */
function movePin(yml: string, which: 'trigger' | 'zitadel' | 'clickhouse', to: string): string {
  const moved =
    which === 'trigger'
      ? yml.replace(/((?:ghcr\.io\/triggerdotdev|localhost)\/(?:trigger\.dev|supervisor):\$\{TRIGGER_IMAGE_TAG:-)v[0-9.]+\}/g, `$1${to}}`)
      : which === 'zitadel'
        ? yml.replace(/(ghcr\.io\/zitadel\/zitadel:)v[0-9.]+/g, `$1${to}`)
        : yml.replace(/(clickhouse\/clickhouse-server:)[0-9.]+/g, `$1${to}`);
  if (moved === yml) throw new Error(`managed.yml carries no ${which} pin this fixture knows how to move`);
  return moved;
}

/**
 * managed.yml with Trigger.dev's plane put back, as alpha.16 and alpha.17 had
 * it (stopped, in profile `trigger`): its three image lines, the version
 * default in both Trigger.dev builds and ClickHouse's tag and digest, which
 * are what deploy-live.sh reads of it. alpha.18 removed the plane (workplan
 * 0167 T9); a release before it, or the way back to one, still has them.
 */
function withPlane(yml: string, version = 'v4.8.8', clickhouse = '26.8.37.168'): string {
  if (yml.includes('${TRIGGER_IMAGE_TAG:-')) return yml;
  const plane = [
    '  trigger-api:',
    `    image: localhost/trigger.dev:\${TRIGGER_IMAGE_TAG:-${version}}-c8ebb4044c16`,
    '    profiles: ["trigger"]',
    '  clickhouse:',
    `    image: clickhouse/clickhouse-server:${clickhouse}@sha256:${'a5'.repeat(32)}`,
    '    profiles: ["trigger"]',
    '  trigger-supervisor:',
    `    image: localhost/supervisor:\${TRIGGER_IMAGE_TAG:-${version}}-f21dbbd335dd`,
    '    profiles: ["trigger"]',
    '',
  ].join('\n');
  const out = yml.replace(/\nservices:\n/, `\nservices:\n${plane}`);
  if (out === yml) throw new Error('managed.yml has no services: line this fixture knows');
  return out;
}

/** managed.yml as alpha.3 has it: Trigger.dev pulled from ghcr at the same version default, before 0146 T16. */
function ghcrTrigger(yml: string): string {
  const back = yml.replace(/localhost\/(trigger\.dev|supervisor):(\$\{TRIGGER_IMAGE_TAG:-v[0-9.]+\})-[0-9a-f]{12}/g, 'ghcr.io/triggerdotdev/$1:$2');
  if (back === yml) throw new Error('managed.yml runs no Trigger.dev build this fixture knows how to turn back into the pulled image');
  return back;
}

/**
 * The images a compose file names that are built on the machine: its
 * `image: localhost/…` lines whose name is written out in full.
 */
function localImages(yml: string): string[] {
  return [...yml.matchAll(/^[ \t]*image:[ \t]*(localhost\/[a-z0-9._/-]+:[A-Za-z0-9._-]+)[ \t]*$/gm)].map((m) => m[1]!);
}

/** The one image of that repository a compose file names, `localhost/<repo>:…`. */
function localImage(yml: string, repo: string): string {
  const found = localImages(yml).filter((name) => name.startsWith(`localhost/${repo}:`));
  if (found.length !== 1) throw new Error(`the file names ${found.length} images localhost/${repo}:…, not one: this fixture needs a look`);
  return found[0]!;
}

/**
 * A compose file with one of its local builds under another name, as a
 * changed Dockerfile gives it: the twelve hex digits at the name's end, which
 * are the hash of that Dockerfile's instructions.
 */
function moveLocalImage(yml: string, repo: 'postgres' | 'pgbouncer' | 'nginx', hash: string): string {
  const moved = yml.replace(new RegExp(`^([ \\t]*image:[ \\t]*localhost/${repo}:\\S+-)[0-9a-f]{12}[ \\t]*$`, 'm'), `$1${hash}`);
  if (moved === yml) throw new Error(`the file has no image: localhost/${repo}:…-<12 hex> line this fixture knows how to move`);
  return moved;
}

/** managed.yml with another hash in the Trigger.dev builds' names: their Dockerfiles changed, the version did not. */
function moveTriggerBuild(yml: string): string {
  const moved = yml.replace(/(localhost\/(?:trigger\.dev|supervisor):\$\{TRIGGER_IMAGE_TAG:-v[0-9.]+\})-[0-9a-f]{12}/g, '$1-0123456789ab');
  if (moved === yml) throw new Error('managed.yml runs no Trigger.dev build whose name this fixture knows how to move');
  return moved;
}

interface StageOptions {
  releases?: Release[];
  /** The running release pulls Trigger.dev from ghcr, as alpha.3 does, instead of building it (0146 T16). */
  runningGhcrTrigger?: boolean;
  /** Which tag the checkout holds when the script starts (default the running one). */
  checkout?: string;
  dotEnv?: string;
  /** The running release's managed.yml, changed (workplan 0167 T7). */
  runningYml?: (yml: string) => string;
  /** Files the running release holds, by path from the checkout's root. */
  runningFiles?: Record<string, string>;
}

function stage(opts: StageOptions = {}): Stage {
  const root = tempDir('deploy-live-');
  const origin = join(root, 'origin.git');
  const work = join(root, 'ownpace-live');
  const compose = join(work, 'deploy', 'compose');
  const commit: Record<string, string> = {};

  git(root, root, 'init', '-q', '--bare', '-b', 'main', origin);
  git(root, root, 'init', '-q', '-b', 'main', work);
  git(root, work, 'remote', 'add', 'origin', origin);

  // The running release: the script under test, what it sources, the real
  // managed.yml and www.yml, one file in each migration chain, and the
  // stand-ins. site/dist is ignored, as the repository's .gitignore has it.
  writeFileSync(join(work, '.gitignore'), '.env\nsite/dist/\n');
  writeFileSync(join(work, 'package.json'), packageJson(RUNNING.version));
  // The file the task deploy changes on live (STUB_BOOTSTRAP_DIRTIES).
  mkdirSync(join(work, 'apps', 'worker'), { recursive: true });
  writeFileSync(join(work, 'apps', 'worker', 'package.json'), `${JSON.stringify({ name: '@ownpace/worker', private: true }, null, 2)}\n`);
  mkdirSync(compose, { recursive: true });
  for (const f of [SCRIPT, 'env-read.sh', 'stack-kind.sh', 'own-addresses.sh', 'www-live.sh', 'release-tag.sh', 'job-runner.sh']) {
    // A helper the script does not source yet is simply not there.
    if (!existsSync(join(COMPOSE_DIR, f))) continue;
    copyFileSync(join(COMPOSE_DIR, f), join(compose, f));
    chmodSync(join(compose, f), 0o755);
  }
  // The running release's managed.yml is this checkout's: pg-boss, and no
  // Trigger.dev plane since alpha.18 (workplan 0167 T9). A case about a
  // release that still had the plane puts it back with withPlane.
  copyFileSync(join(COMPOSE_DIR, 'managed.yml'), join(compose, 'managed.yml'));
  if (opts.runningGhcrTrigger) writeFileSync(join(compose, 'managed.yml'), ghcrTrigger(withPlane(readFileSync(join(compose, 'managed.yml'), 'utf8'))));
  if (opts.runningYml) writeFileSync(join(compose, 'managed.yml'), opts.runningYml(readFileSync(join(compose, 'managed.yml'), 'utf8')));
  for (const [rel, body] of Object.entries(opts.runningFiles ?? {})) {
    mkdirSync(dirname(join(work, rel)), { recursive: true });
    writeFileSync(join(work, rel), body);
  }
  writeFileSync(join(compose, 'www.yml'), wwwYml());
  // The machine runs this release, so it has each image the release builds on it.
  const machineHas = [...localImages(readFileSync(join(compose, 'managed.yml'), 'utf8')), ...localImages(wwwYml())];
  writeExec(join(compose, 'bootstrap-managed.sh'), BOOTSTRAP_STUB);
  writeExec(join(compose, 'exposure-check.sh'), EXPOSURE_STUB);
  writeExec(join(compose, 'copy-before-update.sh'), COPY_STUB);
  // What live's daily duties run from: here only so that a tag carries it.
  writeExec(join(compose, 'box-duties.sh'), '#!/usr/bin/env bash\nexit 0\n');
  const siteDir = join(work, 'site');
  writeExec(join(siteDir, 'build.mjs'), SITE_BUILD_STUB);
  writeFileSync(join(siteDir, 'drafts'), '0\n');
  // The app's template and the reader of its headers, the real ones (0158 T4).
  const templateFile = join(work, ...APP_TEMPLATE.split('/'));
  mkdirSync(dirname(templateFile), { recursive: true });
  copyFileSync(join(REPO_ROOT, APP_TEMPLATE), templateFile);
  mkdirSync(join(work, 'scripts'), { recursive: true });
  for (const f of HEADER_READER) copyFileSync(join(REPO_ROOT, f), join(work, f));
  const templates: Record<string, string> = {};
  mkdirSync(join(work, 'packages', 'ledger', 'migrations'), { recursive: true });
  mkdirSync(join(work, 'packages', 'managed', 'migrations'), { recursive: true });
  writeFileSync(join(work, 'packages', 'ledger', 'migrations', '0001_first.sql'), 'SELECT 1;\n');
  writeFileSync(join(work, 'packages', 'managed', 'migrations', '0001_managed.sql'), 'SELECT 1;\n');
  git(root, work, 'add', '-A');
  git(root, work, 'commit', '-q', '-m', 'the running release');
  git(root, work, 'tag', '-a', RUNNING.tag, '-m', `Ownpace ${RUNNING.tag}`);
  commit[RUNNING.tag] = git(root, work, 'rev-parse', 'HEAD');
  templates[RUNNING.tag] = readFileSync(templateFile, 'utf8');
  git(root, work, 'push', '-q', 'origin', 'main', `refs/tags/${RUNNING.tag}`);

  for (const r of opts.releases ?? []) {
    const version = r.version ?? r.tag.replace(/^v/, '');
    writeFileSync(join(work, 'package.json'), r.packageText ? r.packageText(version) : packageJson(version, r.engines));
    if (r.ledger) writeFileSync(join(work, 'packages', 'ledger', 'migrations', r.ledger), 'SELECT 2;\n');
    if (r.managed) writeFileSync(join(work, 'packages', 'managed', 'migrations', r.managed), 'SELECT 2;\n');
    let yml = r.builtTrigger
      ? withPlane(readFileSync(join(COMPOSE_DIR, 'managed.yml'), 'utf8'))
      : readFileSync(join(compose, 'managed.yml'), 'utf8');
    if (r.trigger) yml = movePin(yml, 'trigger', r.trigger);
    if (r.zitadel) yml = movePin(yml, 'zitadel', r.zitadel);
    if (r.clickhouse) yml = movePin(yml, 'clickhouse', r.clickhouse);
    if (r.triggerBuild) yml = moveTriggerBuild(yml);
    if (r.noTriggerPin) {
      // Every image line that carries the version default, in either form.
      const unpinned = yml.replace(/^[ \t]*image:.*\$\{TRIGGER_IMAGE_TAG:-v[^}]*\}.*\n/gm, '');
      if (unpinned === yml) throw new Error('managed.yml carries no Trigger.dev image line this fixture knows how to take out');
      yml = unpinned;
    }
    if (r.yml) yml = r.yml(yml);
    writeFileSync(join(compose, 'managed.yml'), yml);
    for (const [rel, body] of Object.entries(r.files ?? {})) {
      mkdirSync(dirname(join(work, rel)), { recursive: true });
      writeFileSync(join(work, rel), body);
    }
    for (const f of r.omit ?? []) rmSync(join(compose, f));
    writeFileSync(join(compose, 'www.yml'), r.www ? r.www(wwwYml(r.fixedSiteName)) : wwwYml(r.fixedSiteName));
    if (r.realSite) {
      rmSync(siteDir, { recursive: true, force: true });
      cpSync(join(REPO_ROOT, 'site'), siteDir, {
        recursive: true,
        filter: (src) => !/[\\/]site[\\/]dist(?:[\\/]|$)/.test(src),
      });
    } else {
      writeExec(join(siteDir, 'build.mjs'), SITE_BUILD_STUB);
      writeFileSync(join(siteDir, 'drafts'), `${r.siteDrafts ?? 0}\n`);
      rmSync(join(siteDir, 'refuses'), { force: true });
      if (r.siteRefuses) writeFileSync(join(siteDir, 'refuses'), `${r.siteRefuses}\n`);
      rmSync(join(siteDir, 'check-refuses'), { force: true });
      if (r.siteCheckRefuses) writeFileSync(join(siteDir, 'check-refuses'), `${r.siteCheckRefuses}\n`);
      if (r.noSite) rmSync(join(siteDir, 'build.mjs'));
    }
    if (r.script !== undefined) writeExec(join(compose, SCRIPT), r.script);
    if (r.template) writeFileSync(templateFile, r.template(readFileSync(templateFile, 'utf8')));
    templates[r.tag] = readFileSync(templateFile, 'utf8');
    for (const f of HEADER_READER) {
      if (r.noHeaderReader) rmSync(join(work, f), { force: true });
      else copyFileSync(join(REPO_ROOT, f), join(work, f));
    }
    for (const [unit, text] of Object.entries(r.units ?? {})) {
      mkdirSync(join(compose, 'systemd'), { recursive: true });
      writeFileSync(join(compose, 'systemd', unit), text);
    }
    // A release always changes something, so that it is a commit of its own.
    writeFileSync(join(work, 'RELEASE'), `${r.tag}\n`);
    git(root, work, 'add', '-A');
    git(root, work, 'commit', '-q', '-m', `release ${r.tag}`);
    if (r.lightweight) git(root, work, 'tag', r.tag);
    else git(root, work, 'tag', '-a', r.tag, '-m', `Ownpace ${r.tag}`);
    commit[r.tag] = git(root, work, 'rev-parse', 'HEAD');
    git(root, work, 'push', '-q', 'origin', 'main');
    if (r.push !== false) git(root, work, 'push', '-q', 'origin', `refs/tags/${r.tag}`);
  }

  git(root, work, 'checkout', '-q', '--detach', `refs/tags/${opts.checkout ?? RUNNING.tag}`);
  writeFileSync(join(compose, '.env'), opts.dotEnv ?? LIVE_ENV);

  const bin = join(root, 'bin');
  writeExec(join(bin, 'docker'), DOCKER_STUB);
  writeExec(join(bin, 'psql'), PSQL_STUB(process.execPath));
  writeExec(join(bin, 'curl'), CURL_STUB);
  writeExec(join(bin, 'pnpm'), PNPM_STUB);

  const log = join(root, 'calls.log');
  const sqlLog = join(root, 'sql.log');
  writeFileSync(log, '');
  writeFileSync(sqlLog, '');
  const http = join(root, 'http');
  mkdirSync(http);

  const persist = join(root, '.persistent', 'ownpace-live');
  const deployLog = join(persist, 'deploys.log');
  const siteUp = join(root, 'site-is-up');
  const images = join(root, 'images-on-the-machine');
  writeFileSync(images, machineHas.map((name) => `${name}\n`).join(''));
  const builds = join(root, 'builds');
  mkdirSync(builds);

  const env: NodeJS.ProcessEnv = {
    ...gitEnv(root),
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH ?? ''}`,
    STUB_LOG: log,
    STUB_SQL_LOG: sqlLog,
    STUB_HTTP: http,
    STUB_SITE_UP: siteUp,
    STUB_SITE_DIST: join(work, 'site', 'dist'),
    STUB_IMAGES: images,
    STUB_BUILDS: builds,
    STUB_WORK: work,
    // A superuser, one open hold fifteen minutes old, nothing in flight.
    STUB_PSQL_ANSWER: 'yes|1|900|0|-\n',
    DEPLOY_LIVE_CHECK_TRIES: '1',
    DEPLOY_LIVE_CHECK_INTERVAL: '0',
    DEPLOY_LIVE_SITE_WAIT: '0',
  };
  const s: Stage = { root, work, compose, log, sqlLog, http, deployLog, siteUp, images, builds, env, commit };

  // The app answers as the next release, when there is one: the API and the
  // web app's own build alike (0145).
  const next = opts.releases?.[0];
  if (next) answerAs(s, { tag: next.tag, version: next.version ?? next.tag.replace(/^v/, '') });
  // The app's page, with the headers the deployed tag's template states for
  // it (0158 T4), as nginx sends them over HTTP/2: names in lower case.
  answerPage(s, statedHeaders(templates[next?.tag ?? RUNNING.tag]!));
  answer(s, '/api/ready', 200, { status: 'ok', database: 'up', signIn: 'up' });
  answer(s, '/api/auth/mode', 200, { mode: 'managed', acceptsSeedToken: false });
  return s;
}

function answer(s: Stage, path: string, code: number, body: unknown): void {
  const name = path.replace(/^\//, '').replace(/\//g, '_');
  writeFileSync(join(s.http, `${name}.code`), String(code));
  writeFileSync(join(s.http, `${name}.body`), typeof body === 'string' ? body : JSON.stringify(body));
}

/**
 * The headers a template states for the app's page with the fixture's issuer,
 * as `[name, value]` pairs: all it states, even where it states too little for
 * the reader, whose refusal a case asks for.
 */
function statedHeaders(template: string): Array<[string, string]> {
  return expectedAppHeaders(template, ISSUER).headers.map((h): [string, string] => [h.name.toLowerCase(), h.value]);
}

/** The page answers with the headers the checkout's template states, changed by `change`. */
function changePage(s: Stage, change: (h: Array<[string, string]>) => Array<[string, string]>, code = 200): void {
  answerPage(s, change(statedHeaders(readFileSync(join(s.work, ...APP_TEMPLATE.split('/')), 'utf8'))), code);
}

/** The app's page, `/`: a status, a body and these headers, as `curl -D` writes them. */
function answerPage(s: Stage, headers: ReadonlyArray<readonly [string, string]>, code = 200): void {
  answer(s, '/', code, '<!doctype html><html><head></head><body><div id="root"></div></body></html>');
  const block = [`HTTP/2 ${code}`, 'content-type: text/html', ...headers.map(([n, v]) => `${n}: ${v}`), '', ''].join('\r\n');
  writeFileSync(join(s.http, '.headers'), block);
}

/** The app as a release: the API's `/api/version` and the web app's `/version.json` (0145). */
function answerAs(s: Stage, rel: { tag: string; version: string }): void {
  answer(s, '/api/version', 200, { version: rel.version, commit: s.commit[rel.tag] });
  answer(s, '/version.json', 200, { version: rel.version, commit: s.commit[rel.tag] });
}

function silence(s: Stage, path: string): void {
  const name = path.replace(/^\//, '').replace(/\//g, '_');
  rmSync(join(s.http, `${name}.code`), { force: true });
}

function run(s: Stage, args: string[], extra: NodeJS.ProcessEnv = {}) {
  const r = spawnSync(join(s.compose, SCRIPT), args, {
    encoding: 'utf8',
    env: { ...s.env, ...extra },
    cwd: s.work,
    timeout: 120_000,
  });
  return { status: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

const head = (s: Stage): string => git(s.root, s.work, 'rev-parse', 'HEAD');
const calls = (s: Stage): string[] => readFileSync(s.log, 'utf8').split('\n').filter(Boolean);
const called = (s: Stage, what: string): string[] => calls(s).filter((l) => l.startsWith(`${what} `));
const deployLines = (s: Stage): string[] =>
  existsSync(s.deployLog) ? readFileSync(s.deployLog, 'utf8').split('\n').filter(Boolean) : [];
const sqlSent = (s: Stage): string => readFileSync(s.sqlLog, 'utf8');

/** Nothing moved: the checkout, the stack and the log are as they were. */
function expectNothingChanged(s: Stage, out: string, docker: 'none' | 'reads' = 'none'): void {
  expect(head(s), `the checkout moved:\n${out}`).toBe(s.commit[RUNNING.tag]);
  expect(called(s, 'bootstrap'), 'the bring-up ran').toEqual([]);
  expect(called(s, 'pnpm'), 'dependencies were installed').toEqual([]);
  expect(called(s, 'curl'), 'the app was asked').toEqual([]);
  expect(called(s, 'exposure-check'), 'the exposure check ran').toEqual([]);
  expect(deployLines(s), 'a refusal is not a deploy, and is not logged as one').toEqual([]);
  if (docker === 'none') expect(called(s, 'docker'), 'docker was called before the refusal').toEqual([]);
  expect(sqlSent(s)).not.toMatch(/\b(UPDATE|INSERT|DELETE)\b/i);
}

// ---------------------------------------------------------------------------
// Refused before anything changes
// ---------------------------------------------------------------------------

describe('a ref that is not a release is refused, and nothing changes', () => {
  it(
    'a branch name',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, ['main']);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain("'main' is not a tag");
      expect(r.out).toContain(RELEASE_SENTENCE);
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a commit',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [s.commit[NEXT.tag]!]);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain('is not a tag');
      expect(r.out).toContain(RELEASE_SENTENCE);
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a name that is no tag here or on origin',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, ['v9.9.9']);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain('v9.9.9');
      expect(r.out).toContain(RELEASE_SENTENCE);
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a lightweight tag (0146 T5)',
    () => {
      const s = stage({ releases: [{ ...NEXT, lightweight: true }] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/lightweight/);
      expect(r.out).toMatch(/annotated/);
      expect(r.out).toContain(RELEASE_SENTENCE);
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a tag that is not on origin (0146 T5)',
    () => {
      const s = stage({ releases: [{ ...NEXT, push: false }] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain('not on origin');
      expect(r.out).toContain(RELEASE_SENTENCE);
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a tag whose name is not a release name',
    () => {
      const s = stage({ releases: [{ tag: 'alpha-2', version: '0.2.0-alpha.2' }] });
      const r = run(s, ['alpha-2']);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/does not start with v/);
      expect(r.out).toContain(RELEASE_SENTENCE);
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    "a tag whose package.json says another version, naming both (0146 T5)",
    () => {
      const s = stage({ releases: [{ ...NEXT, version: '0.2.0-alpha.1' }] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain("'0.2.0-alpha.1'");
      expect(r.out).toContain("'0.2.0-alpha.2'");
      expect(r.out).toContain('package.json');
      expect(r.out).toContain(RELEASE_SENTENCE);
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );
});

describe('a stack, a checkout or a moment that is not ready is refused, and nothing changes', () => {
  const NOT_LIVE = [
    ['no marker at all', LIVE_ENV.replace('STACK_KIND=production\n', '')],
    ['a kind that is not live', LIVE_ENV.replace('STACK_KIND=production', 'STACK_KIND=staging-q7')],
    ['the marker commented out', LIVE_ENV.replace('STACK_KIND=production', '# STACK_KIND=production')],
    ['the marker indented, which the reader does not read', LIVE_ENV.replace('STACK_KIND=production', '  STACK_KIND=production')],
  ] as const;

  it.each(NOT_LIVE)(
    "a .env without live's marker: %s",
    (_label, dotEnv) => {
      const s = stage({ releases: [NEXT], dotEnv });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain('STACK_KIND');
      expect(r.out, "the file's own value is never printed").not.toContain('staging-q7');
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a .env with no WEB_URL, the origin the checks ask',
    () => {
      const s = stage({ releases: [NEXT], dotEnv: LIVE_ENV.replace(`WEB_URL=https://${APP_HOST}\n`, '') });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain('WEB_URL');
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  // Live names its mode (workplan 0132 T4) and has its alerts on (0142 T0):
  // the owner, 2026-10-04, "Refuse to deploy". Both are read before the
  // checkout, the fetch or any docker call, and named by key, never by value.
  // [label, the .env, keys named, keys not named, a value that must not be printed]
  const WRONG_SETTINGS: Array<[string, string, string[], string[], string?]> = [
    ['NODE_ENV absent', LIVE_ENV.replace('NODE_ENV=production\n', ''), ['NODE_ENV'], ['ALERT_ENABLED']],
    ['NODE_ENV not production', LIVE_ENV.replace('NODE_ENV=production', 'NODE_ENV=staging-q8'), ['NODE_ENV'], ['ALERT_ENABLED'], 'staging-q8'],
    ['NODE_ENV left empty', LIVE_ENV.replace('NODE_ENV=production', 'NODE_ENV='), ['NODE_ENV'], ['ALERT_ENABLED']],
    ['ALERT_ENABLED absent', LIVE_ENV.replace('ALERT_ENABLED=true\n', ''), ['ALERT_ENABLED'], ['NODE_ENV:']],
    ['ALERT_ENABLED false, the example\'s value', LIVE_ENV.replace('ALERT_ENABLED=true', 'ALERT_ENABLED=false'), ['ALERT_ENABLED'], ['NODE_ENV:']],
    ['ALERT_ENABLED a word that is not true', LIVE_ENV.replace('ALERT_ENABLED=true', 'ALERT_ENABLED=yes-q9'), ['ALERT_ENABLED'], ['NODE_ENV:'], 'yes-q9'],
    ['ALERT_ENABLED in double quotes', LIVE_ENV.replace('ALERT_ENABLED=true', 'ALERT_ENABLED="true"'), ['ALERT_ENABLED'], ['NODE_ENV:']],
    [
      'both at once, each named',
      LIVE_ENV.replace('NODE_ENV=production\n', '').replace('ALERT_ENABLED=true\n', ''),
      ['NODE_ENV', 'ALERT_ENABLED'],
      [],
    ],
  ];

  it.each(WRONG_SETTINGS)(
    "a .env that is wrong for live: %s",
    (_label, dotEnv, named, notNamed, value) => {
      const s = stage({ releases: [NEXT], dotEnv });
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const r = run(s, args);
        expect(r.status, `${args.join(' ')}:\n${r.out}`).toBe(1);
        expect(r.out).toContain('[deploy-live] refused: ');
        for (const key of named) expect(r.out).toContain(`${key}:`);
        for (const key of notNamed) expect(r.out).not.toContain(key);
        if (named.includes('NODE_ENV')) {
          expect(r.out).toContain('env-upsert.sh deploy/compose/.env NODE_ENV=production');
          expect(r.out).toContain('0132 T4');
        }
        if (named.includes('ALERT_ENABLED')) {
          expect(r.out).toContain('ALERT_ENABLED=true');
          expect(r.out).toContain('0142 T0');
        }
        if (value) expect(r.out, "the file's own value is never printed").not.toContain(value);
        expect(r.out).toContain('The checkout and the stack are as they were.');
        expect(r.out, 'it fetched before refusing').not.toContain('fetching tags');
        expectNothingChanged(s, r.out);
        expect(called(s, 'copy-before-update'), 'a copy was taken for a deploy that is refused').toEqual([]);
      }
    },
    CASE_MS,
  );

  // A line the check above does not read, and the bring-up does. env_value
  // reads a key at the start of its line; bootstrap-managed.sh's
  // `set -a; . .env` takes an indented one too, and Compose also a space
  // before '=' and ':' for '='. The last one wins in both. So an indented
  // `NODE_ENV=staging-q7` after a correct line passed the check, and the
  // bring-up recreated live's api in it; an indented ALERT_ENABLED turned
  // live's alerts off with nothing noticing. Refused, any key, by line and
  // key, as stand-up-live.sh refuses it.
  // [label, the .env, the key, its line]
  const UNREAD: Array<[string, string, string, number]> = [
    [
      'an indented NODE_ENV after a correct one',
      LIVE_ENV.replace('NODE_ENV=production\n', 'NODE_ENV=production\n  NODE_ENV=staging-q7\n'),
      'NODE_ENV',
      LIVE_ENV.split('\n').indexOf('NODE_ENV=production') + 2,
    ],
    [
      'an indented ALERT_ENABLED after a correct one',
      LIVE_ENV.replace('ALERT_ENABLED=true\n', 'ALERT_ENABLED=true\n\tALERT_ENABLED=off-q6\n'),
      'ALERT_ENABLED',
      LIVE_ENV.split('\n').indexOf('ALERT_ENABLED=true') + 2,
    ],
    [
      "any other key, with ':' for '='",
      `${LIVE_ENV}OWNPACE_REACHABLE_HOSTS: nextcloud-q5\n`,
      'OWNPACE_REACHABLE_HOSTS',
      LIVE_ENV.split('\n').length,
    ],
  ];

  it.each(UNREAD)(
    'a .env with a line the check does not read: %s',
    (_label, dotEnv, key, line) => {
      const s = stage({ releases: [NEXT], dotEnv });
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const r = run(s, args);
        expect(r.status, `${args.join(' ')}:\n${r.out}`).toBe(1);
        expect(r.out).toContain('[deploy-live] refused: ');
        expect(r.out).toContain(`${key}: set on line ${line} in a form this script does not read`);
        for (const value of ['staging-q7', 'off-q6', 'nextcloud-q5']) {
          expect(r.out, "the file's own value is never printed").not.toContain(value);
        }
        expect(r.out).toContain('The checkout and the stack are as they were.');
        expect(r.out, 'it fetched before refusing').not.toContain('fetching tags');
        expectNothingChanged(s, r.out);
        expect(called(s, 'copy-before-update'), 'a copy was taken for a deploy that is refused').toEqual([]);
      }
    },
    CASE_MS,
  );

  // Live's sign-in page offers email and password only: privacy §4.4, §7 and
  // §8 say so, and the owner chose it (ops-social-signin (a); 0139 T0 fact 4,
  // 0140 T10). The bring-up's setup-zitadel.sh adds a provider whenever its
  // keys are set, so a pair copied into live's .env with the OTA stack's
  // Google client (0140 T11) is refused before the fetch, the checkout or any
  // docker call, in a dry run too. It deletes no provider: with every key
  // empty, the deploy's own run turns 'External IDP allowed' off, which hides
  // the buttons (docs/managed-bring-up.md, §8b), and the refusal says so
  // rather than sending the owner to delete one. The keys are
  // every IDP_* key managed.env.example declares but IDP_UPSTREAM_CALLBACK_URL,
  // which setup-zitadel.sh writes: a provider added there is refused the same
  // day.
  const SIGN_IN_KEYS = [...readFileSync(join(COMPOSE_DIR, 'managed.env.example'), 'utf8').matchAll(/^(IDP_[A-Z0-9_]+)=/gm)]
    .map((m) => m[1]!)
    .filter((key) => key !== 'IDP_UPSTREAM_CALLBACK_URL');

  it('the sign-in provider keys come from managed.env.example: all four providers', () => {
    for (const key of ['IDP_GOOGLE_CLIENT_ID', 'IDP_MICROSOFT_CLIENT_SECRET', 'IDP_MICROSOFT_TENANT', 'IDP_GITHUB_CLIENT_ID', 'IDP_APPLE_PRIVATE_KEY']) {
      expect(SIGN_IN_KEYS).toContain(key);
    }
  });

  it.each(SIGN_IN_KEYS.map((key, i) => [key, `signin-value-q${i}`] as const))(
    "a .env with a sign-in provider's key holding a value: %s, named by its key with the line that empties it",
    (key, value) => {
      const s = stage({ releases: [NEXT], dotEnv: `${LIVE_ENV}${key}=${value}\n` });
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const r = run(s, args);
        expect(r.status, `${args.join(' ')}:\n${r.out}`).toBe(1);
        expect(r.out).toContain('[deploy-live] refused: ');
        expect(r.out).toContain(`${key}: set.`);
        expect(r.out).toContain('email and password only');
        expect(r.out).toContain('privacy §4.4, §7 and §8');
        expect(r.out).toContain('ops-social-signin (a)');
        expect(r.out).toContain(`./deploy/compose/env-upsert.sh deploy/compose/.env ${key}=\n`);
        expect(r.out, "with every key empty the deploy's setup-zitadel.sh hides the buttons itself").toContain(
          "with every key empty, the deploy's setup-zitadel.sh turns 'External IDP allowed' off, which takes its button off the sign-in page (docs/managed-bring-up.md, §8b",
        );
        expect(r.out, 'no provider needs deleting, and a tester may be linked to one').not.toContain('stays until you remove');
        expect(r.out, "the file's own value is never printed").not.toContain(value);
        expect(r.out).toContain('The checkout and the stack are as they were.');
        expect(r.out, 'it fetched before refusing').not.toContain('fetching tags');
        expectNothingChanged(s, r.out);
        expect(called(s, 'copy-before-update'), 'a copy was taken for a deploy that is refused').toEqual([]);
      }
    },
    CASE_MS,
  );

  it(
    "a pair in double quotes, as the OTA client's might be copied, and empty double quotes, which setup-zitadel.sh's reader takes for a value, with NODE_ENV absent: every key named at once, one line empties them",
    () => {
      const dotEnv = `${LIVE_ENV.replace('NODE_ENV=production\n', '')}IDP_GOOGLE_CLIENT_ID="ota-client-q1.apps.example.test"\nIDP_GOOGLE_CLIENT_SECRET="ota-secret-q2"\nIDP_GITHUB_CLIENT_ID=""\n`;
      const s = stage({ releases: [NEXT], dotEnv });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain('NODE_ENV:');
      expect(r.out).toContain('IDP_GOOGLE_CLIENT_ID: set.');
      expect(r.out).toContain('IDP_GOOGLE_CLIENT_SECRET: set.');
      expect(r.out).toContain('IDP_GITHUB_CLIENT_ID: set.');
      expect(r.out).toContain(
        './deploy/compose/env-upsert.sh deploy/compose/.env IDP_GOOGLE_CLIENT_ID= IDP_GOOGLE_CLIENT_SECRET= IDP_GITHUB_CLIENT_ID=\n',
      );
      expect(r.out).not.toContain('ota-client-q1');
      expect(r.out).not.toContain('ota-secret-q2');
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'taken: every sign-in provider key empty or in empty single quotes, with IDP_UPSTREAM_CALLBACK_URL, which setup-zitadel.sh writes, and the two waits set',
    () => {
      const keys = SIGN_IN_KEYS.map((key, i) => `${key}=${i % 2 ? "''" : ''}\n`).join('');
      const dotEnv = `${LIVE_ENV}${keys}IDP_UPSTREAM_CALLBACK_URL=https://id.ownpace.eu/ui/login/login/externalidp/callback\nIDP_READY_TIMEOUT=600\nIDP_READ_ATTEMPTS=6\n`;
      const s = stage({ releases: [NEXT], dotEnv });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain(`dry run: a deploy of ${NEXT.tag} now would be reversible.`);
      expect(r.out).not.toMatch(/IDP_|sign-in provider/);
    },
    CASE_MS,
  );

  it(
    'a working tree with a changed file',
    () => {
      const s = stage({ releases: [NEXT] });
      writeFileSync(join(s.work, 'package.json'), packageJson('0.2.0-alpha.9'));
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain('not clean');
      expect(r.out).toContain('package.json');
      // Put back, so that the rest of the check reads the checkout as it was.
      git(s.root, s.work, 'checkout', '-q', '--', 'package.json');
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a working tree with a file git does not know',
    () => {
      const s = stage({ releases: [NEXT] });
      writeFileSync(join(s.work, 'stray.txt'), 'left behind\n');
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain('not clean');
      expect(r.out).toContain('stray.txt');
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it.each([[['--with-demo']], [[NEXT.tag, '--with-demo']], [['--with-demo', NEXT.tag]]])(
    '--with-demo, wherever it stands: %j',
    (args) => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, args);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain('refused: --with-demo');
      expect(r.out).toMatch(/never has the demo/);
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a shell that points Compose at another env file',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { COMPOSE_ENV_FILES: join(s.root, 'other.env') });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain('COMPOSE_ENV_FILES');
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a shell that points Compose at another compose file',
    () => {
      // The docker stub ignores COMPOSE_FILE, as the script's own `-f` would
      // not: without this refusal the deploy goes through.
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { COMPOSE_FILE: join(s.root, 'other', 'managed.yml') });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain('this shell has COMPOSE_FILE set');
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a project Compose reports that is not the one this checkout chooses, asked before the database',
    () => {
      // Whatever the reader did not see, Compose answering for the OTA
      // stack's project means the database read would go there.
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PROJECT: 'ownpace-managed' });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain("docker compose reports the project 'ownpace-managed', and this checkout chooses 'ownpace-live'");
      // Before it, the machine is asked for the images the tag builds on it,
      // each by its name: a question to the daemon, of no project.
      expect(called(s, 'docker')).toEqual([
        ...localImages(readFileSync(join(COMPOSE_DIR, 'managed.yml'), 'utf8')).map((name) => `docker image ls --quiet ${name}`),
        `docker compose -f ${join(s.compose, 'managed.yml')} --env-file ${join(s.compose, '.env')} config`,
      ]);
      expect(called(s, 'psql'), 'the database was read').toEqual([]);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it(
    'no open hold',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PSQL_ANSWER: 'yes|0|-1|0|-\n' });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/no hold is open/);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it(
    'passes still in flight',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PSQL_ANSWER: 'yes|1|900|3|-\n' });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/3 pass\(es\) still in flight/);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it(
    'a hold so new that a pass queued before it may not have started',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PSQL_ANSWER: 'yes|1|60|0|-\n' });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/the hold began 1 minute\(s\) ago/);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it.each([
    ['psql fails', { STUB_PSQL_FAIL: '1' }],
    ['psql answers nothing', { STUB_PSQL_ANSWER: '' }],
    ['psql answers something else', { STUB_PSQL_ANSWER: 'yes|1|900|?|-\n' }],
  ] as const)(
    'a database it cannot read is never taken for "nothing in flight": %s',
    (_label, extra) => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { ...extra });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/could not read/);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it(
    'a role that row security would bind, which would count no pass at all',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PSQL_ANSWER: 'no|1|900|0|-\n' });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/superuser/);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it(
    'a deploy log it cannot append to, which would leave a deploy nobody could read back',
    () => {
      const s = stage({ releases: [NEXT] });
      // A directory under a file: mkdir cannot make it, whoever runs this.
      const r = run(s, [NEXT.tag], { MANAGED_ENV_PERSIST_DIR: join(s.log, 'persist') });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toMatch(/cannot be appended to/);
      expect(r.out).toContain('MANAGED_ENV_PERSIST_DIR');
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );
});

// Live's list of hosts inside our own networks stays empty (workplan 0136 T2),
// whatever the stage: a name on it is let through for every organisation on
// live, and it is there for the demo, which live never has. And while live's
// stage is the Alpha, it sets no payment key (workplan 0131 §3 T3 and T5):
// nothing is charged, and Mollie's live key goes in with the switch that ends
// it (docs/ending-the-alpha.md, step 4). stand-up-live.sh refused the first at
// the first bring-up and nothing refused either at a deploy. Each is read as
// Compose hands it to the app, which takes one pair of double quotes off:
// `KEY=""` is empty, `OWNPACE_STAGE="alpha"` is the Alpha, and the stage is
// compared trimmed and in any case, as `alphaFrom` and `holdsAtCeiling` do.
// The list is read as `reachableHostsFrom` reads it: a name is whatever is
// left between the commas and the whitespace.
//
// Live's own .env, as it stands (0131 T5, 0136 T2): the Alpha's stage, and both
// keys empty on lines as managed.env.example writes them. Its next deploy must
// still take.
const AS_LIVE_HAS_IT = `${SITE_ENV}OWNPACE_STAGE=alpha\nOWNPACE_REACHABLE_HOSTS=\nMOLLIE_API_KEY=\n`;
/** The key and the host, never to be printed. */
const MOLLIE_VALUE = 'live_q3notakey';
const HOST_VALUE = 'nextcloud-q4';

describe("live's .env admits no host inside our networks, and sets no payment key during the Alpha (workplan 0136 T2, 0131 §3 T3)", () => {
  it("managed.env.example writes the three lines live's .env was made from, the two keys empty", () => {
    const example = readFileSync(join(COMPOSE_DIR, 'managed.env.example'), 'utf8');
    for (const line of ['OWNPACE_STAGE=', 'OWNPACE_REACHABLE_HOSTS=', 'MOLLIE_API_KEY=']) {
      expect(example.split('\n'), `managed.env.example has no line ${line}`).toContain(line);
    }
  });

  it(
    "taken: live's .env as live has it, the Alpha's stage and both keys empty, and the deploy takes",
    () => {
      const s = stage({ releases: [NEXT], dotEnv: AS_LIVE_HAS_IT });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/the deploy took/);
      expect(head(s)).toBe(s.commit[NEXT.tag]);
      expect(deployLines(s).map((l) => l.split('\t')[3])).toEqual(['took']);
      expect(r.out).not.toMatch(/OWNPACE_REACHABLE_HOSTS|MOLLIE_API_KEY|refused/);
    },
    CASE_MS,
  );

  // [label, the .env]: each empty as the app reads it, or a key while the stage is not the Alpha's.
  const TAKEN: Array<[string, string]> = [
    ['both keys in empty double quotes, which Compose hands the app as empty', `${LIVE_ENV}OWNPACE_STAGE=alpha\nOWNPACE_REACHABLE_HOSTS=""\nMOLLIE_API_KEY=""\n`],
    ['both keys in empty single quotes', `${LIVE_ENV}OWNPACE_STAGE=alpha\nOWNPACE_REACHABLE_HOSTS=''\nMOLLIE_API_KEY=''\n`],
    ['a list of commas and spaces, which names no host', `${LIVE_ENV}OWNPACE_STAGE=alpha\nOWNPACE_REACHABLE_HOSTS=" , ,"\n`],
    ['neither key on any line', `${LIVE_ENV}OWNPACE_STAGE=alpha\n`],
    ["Mollie's key after the Alpha: the stage emptied, as ending-the-alpha.md's step 4 leaves it", `${LIVE_ENV}OWNPACE_STAGE=\nMOLLIE_API_KEY=${MOLLIE_VALUE}\n`],
    ["Mollie's key with no stage on any line", `${LIVE_ENV}MOLLIE_API_KEY=${MOLLIE_VALUE}\n`],
  ];

  it.each(TAKEN)(
    'taken by the dry run: %s',
    (_label, dotEnv) => {
      const s = stage({ releases: [NEXT], dotEnv });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain(`dry run: a deploy of ${NEXT.tag} now would be reversible.`);
      expect(r.out).not.toMatch(/OWNPACE_REACHABLE_HOSTS|MOLLIE_API_KEY/);
      expect(r.out, "the file's own value is never printed").not.toContain(MOLLIE_VALUE);
    },
    CASE_MS,
  );

  // [label, the .env, keys named]
  const REFUSED: Array<[string, string, string[]]> = [
    ['a host on the list during the Alpha', `${LIVE_ENV}OWNPACE_STAGE=alpha\nOWNPACE_REACHABLE_HOSTS=${HOST_VALUE}\n`, ['OWNPACE_REACHABLE_HOSTS']],
    ['a host on the list after the Alpha too: that rule is not the Alpha\'s', `${LIVE_ENV}OWNPACE_STAGE=\nOWNPACE_REACHABLE_HOSTS=${HOST_VALUE},stalwart\n`, ['OWNPACE_REACHABLE_HOSTS']],
    ['a host in double quotes, after a comma', `${LIVE_ENV}OWNPACE_REACHABLE_HOSTS=", ${HOST_VALUE}"\n`, ['OWNPACE_REACHABLE_HOSTS']],
    ["Mollie's key during the Alpha", `${LIVE_ENV}OWNPACE_STAGE=alpha\nMOLLIE_API_KEY=${MOLLIE_VALUE}\n`, ['MOLLIE_API_KEY']],
    ["Mollie's key in double quotes", `${LIVE_ENV}OWNPACE_STAGE=alpha\nMOLLIE_API_KEY="${MOLLIE_VALUE}"\n`, ['MOLLIE_API_KEY']],
    ['the stage in double quotes, which Compose hands the app as alpha', `${LIVE_ENV}OWNPACE_STAGE="alpha"\nMOLLIE_API_KEY=${MOLLIE_VALUE}\n`, ['MOLLIE_API_KEY']],
    ['the stage in single quotes and capitals, which the app takes in any case', `${LIVE_ENV}OWNPACE_STAGE='Alpha'\nMOLLIE_API_KEY=${MOLLIE_VALUE}\n`, ['MOLLIE_API_KEY']],
    ['the stage with spaces around it, which the app trims', `${LIVE_ENV}OWNPACE_STAGE=" ALPHA "\nMOLLIE_API_KEY=${MOLLIE_VALUE}\n`, ['MOLLIE_API_KEY']],
    [
      "both, as the AS_LIVE_HAS_IT lines would read with each filled, and NODE_ENV absent: every key named at once",
      AS_LIVE_HAS_IT.replace('NODE_ENV=production\n', '')
        .replace('OWNPACE_REACHABLE_HOSTS=\n', `OWNPACE_REACHABLE_HOSTS=${HOST_VALUE}\n`)
        .replace('MOLLIE_API_KEY=\n', `MOLLIE_API_KEY=${MOLLIE_VALUE}\n`),
      ['NODE_ENV', 'OWNPACE_REACHABLE_HOSTS', 'MOLLIE_API_KEY'],
    ],
  ];

  it.each(REFUSED)(
    'refused before the fetch and any docker call, in a dry run too, by key: %s',
    (_label, dotEnv, named) => {
      const s = stage({ releases: [NEXT], dotEnv });
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const r = run(s, args);
        expect(r.status, `${args.join(' ')}:\n${r.out}`).toBe(1);
        expect(r.out).toContain("[deploy-live] refused: live's .env is not ready for a deploy.");
        for (const key of named) expect(r.out).toContain(`${key}: `);
        for (const key of ['OWNPACE_REACHABLE_HOSTS', 'MOLLIE_API_KEY'].filter((k) => !named.includes(k))) {
          expect(r.out, `${key} is not set here, and is named`).not.toContain(key);
        }
        if (named.includes('OWNPACE_REACHABLE_HOSTS')) {
          expect(r.out).toContain("OWNPACE_REACHABLE_HOSTS: names a host. Live's list stays empty (workplan 0136 T2)");
          expect(r.out).toContain('  ./deploy/compose/env-upsert.sh deploy/compose/.env OWNPACE_REACHABLE_HOSTS=\n');
        }
        if (named.includes('MOLLIE_API_KEY')) {
          expect(r.out).toContain("MOLLIE_API_KEY: set, and live's stage is the Alpha (OWNPACE_STAGE=alpha).");
          expect(r.out).toContain('workplan 0131 §3 T3 and T5');
          expect(r.out).toContain('  ./deploy/compose/env-upsert.sh deploy/compose/.env MOLLIE_API_KEY=\n');
          expect(r.out).toContain('docs/ending-the-alpha.md, The switch, step 4');
        }
        for (const value of [MOLLIE_VALUE, HOST_VALUE]) {
          expect(r.out, "the file's own value is never printed").not.toContain(value);
        }
        expect(r.out).toContain('The checkout and the stack are as they were.');
        expect(r.out, 'it fetched before refusing').not.toContain('fetching tags');
        expectNothingChanged(s, r.out);
        expect(called(s, 'copy-before-update'), 'a copy was taken for a deploy that is refused').toEqual([]);
      }
    },
    CASE_MS,
  );
});

// Live's three addresses from outside (workplan 0140, Status, 2026-11-20).
// Live's .env was made from managed.env.example, whose WEB_URL, CORS_ORIGIN
// and API_URL name localhost, and the stand-up set the first two. API_URL kept
// the example's: the api built every consent's redirect from it, and Google
// refused live's first connect with redirect_uri_mismatch. Nothing in the
// deploy path noticed, and the api refuses a localhost API_URL only with
// MOLLIE_API_KEY set, which live keeps empty during the Alpha. So the deploy
// refuses, before the fetch and any docker call, each of the three not set or
// empty, not https://, or localhost or a loopback address, and an API_URL or
// CORS_ORIGIN that is not the origin WEB_URL names: from outside, live's api is
// reached at the app's origin alone (0158 D10). WEB_URL is read as the checks
// and setup-zitadel.sh read it, double quotes and all; the other two as
// Compose hands them to the api. By key, never the value, with one line that
// sets them; and the dry run says the same, word for word.
const ADDRESS_KEYS = ['WEB_URL', 'API_URL', 'CORS_ORIGIN'] as const;
type AddressKey = (typeof ADDRESS_KEYS)[number];
/** What the refusal says of a key, after `<KEY>: `. */
const UNSET = 'not set, or empty, so managed.yml hands the app its default, a localhost address.';
const LOOPBACK = "localhost or a loopback address (managed.env.example's value is one).";
const NOT_HTTPS = 'not an https:// address with a host.';
const OTHER_ORIGIN = 'not the origin WEB_URL names, with nothing after it.';
/** The OTA stack's app, a name live's .env could be copied from. Never to be printed. */
const OTA_APP = 'app.ota.example.test';

/** LIVE_ENV with one address line set to `value`, or taken out when it is undefined. */
function withAddress(key: AddressKey, value: string | undefined, dotEnv: string = LIVE_ENV): string {
  const line = `${key}=https://${APP_HOST}\n`;
  if (!dotEnv.includes(line)) throw new Error(`the fixture has no line ${line.trim()}`);
  return dotEnv.replace(line, value === undefined ? '' : `${key}=${value}\n`);
}

/** The line that sets the keys a refusal names, in the order it names them. */
const setLine = (keys: AddressKey[]): string =>
  `  ./deploy/compose/env-upsert.sh deploy/compose/.env ${keys.map((k) => `${k}=https://app.example.eu`).join(' ')}\n`;

describe("live's three addresses from outside: each https and not this machine, and API_URL and CORS_ORIGIN the origin in WEB_URL (workplan 0140, Status, 2026-11-20)", () => {
  it("managed.env.example writes the three, on localhost, which is what live's .env was made from", () => {
    const example = readFileSync(join(COMPOSE_DIR, 'managed.env.example'), 'utf8').split('\n');
    for (const key of ADDRESS_KEYS) {
      expect(example.filter((l) => l.startsWith(`${key}=http://localhost:`)), `managed.env.example: ${key}`).toHaveLength(1);
    }
  });

  // [label, the .env, [key, what is said of it] for each key named, values never to be printed]
  const REFUSED: Array<[string, string, Array<[AddressKey, string]>, string[]]> = [
    ['API_URL absent, as live had it until 2026-11-20', withAddress('API_URL', undefined), [['API_URL', UNSET]], []],
    ['API_URL left empty', withAddress('API_URL', ''), [['API_URL', UNSET]], []],
    ['API_URL in empty double quotes, which Compose hands the api as empty', withAddress('API_URL', '""'), [['API_URL', UNSET]], []],
    ["API_URL the example's, on localhost over http", withAddress('API_URL', 'http://localhost:3001'), [['API_URL', LOOPBACK]], ['localhost:3001']],
    ['API_URL on localhost over https, in capitals', withAddress('API_URL', 'https://LOCALHOST:3001/'), [['API_URL', LOOPBACK]], ['LOCALHOST']],
    ['API_URL on a loopback address', withAddress('API_URL', 'https://127.0.0.2'), [['API_URL', LOOPBACK]], ['127.0.0.2']],
    ['API_URL on the loopback address of IPv6', withAddress('API_URL', 'https://[::1]:3001'), [['API_URL', LOOPBACK]], ['[::1]']],
    ['API_URL a name under .localhost', withAddress('API_URL', 'https://api-q1.localhost'), [['API_URL', LOOPBACK]], ['api-q1']],
    ['API_URL the unspecified address, which reaches the machine it is asked on', withAddress('API_URL', 'https://0.0.0.0'), [['API_URL', LOOPBACK]], ['0.0.0.0']],
    ['API_URL over plain http', withAddress('API_URL', `http://${APP_HOST}`), [['API_URL', NOT_HTTPS]], [APP_HOST]],
    ['API_URL with no scheme', withAddress('API_URL', APP_HOST), [['API_URL', NOT_HTTPS]], [APP_HOST]],
    ['API_URL with no host', withAddress('API_URL', 'https:///api'), [['API_URL', NOT_HTTPS]], []],
    ["API_URL the OTA stack's app, whose Google client live shares", withAddress('API_URL', `https://${OTA_APP}`), [['API_URL', OTHER_ORIGIN]], [OTA_APP]],
    ['API_URL the app with /api after it, which the api adds itself', withAddress('API_URL', `https://${APP_HOST}/api`), [['API_URL', OTHER_ORIGIN]], [APP_HOST]],
    ['API_URL the app on another port', withAddress('API_URL', `https://${APP_HOST}:8443`), [['API_URL', OTHER_ORIGIN]], [APP_HOST]],
    ['CORS_ORIGIN absent', withAddress('CORS_ORIGIN', undefined), [['CORS_ORIGIN', UNSET]], []],
    ["CORS_ORIGIN the example's, on localhost", withAddress('CORS_ORIGIN', 'http://localhost:3123'), [['CORS_ORIGIN', LOOPBACK]], ['localhost:3123']],
    ['CORS_ORIGIN over plain http', withAddress('CORS_ORIGIN', `http://${APP_HOST}`), [['CORS_ORIGIN', NOT_HTTPS]], [APP_HOST]],
    ["CORS_ORIGIN the OTA stack's app", withAddress('CORS_ORIGIN', `https://${OTA_APP}`), [['CORS_ORIGIN', OTHER_ORIGIN]], [OTA_APP]],
    ['CORS_ORIGIN with a path, which no origin has', withAddress('CORS_ORIGIN', `https://${APP_HOST}/app`), [['CORS_ORIGIN', OTHER_ORIGIN]], [APP_HOST]],
    // WEB_URL wrong: named, and the other two not compared with it.
    ['WEB_URL absent', withAddress('WEB_URL', undefined), [['WEB_URL', UNSET]], []],
    ["WEB_URL the example's, on localhost", withAddress('WEB_URL', 'http://localhost:3123'), [['WEB_URL', LOOPBACK]], ['localhost:3123']],
    ['WEB_URL over plain http', withAddress('WEB_URL', `http://${APP_HOST}`), [['WEB_URL', NOT_HTTPS]], [APP_HOST]],
    ['WEB_URL in double quotes, which setup-zitadel.sh and the checks read as part of it', withAddress('WEB_URL', `"https://${APP_HOST}"`), [['WEB_URL', NOT_HTTPS]], [APP_HOST]],
    [
      'the three as managed.env.example ships them: each named, one line sets them',
      withAddress('WEB_URL', 'http://localhost:3123', withAddress('API_URL', 'http://localhost:3001', withAddress('CORS_ORIGIN', 'http://localhost:3123'))),
      [['WEB_URL', LOOPBACK], ['API_URL', LOOPBACK], ['CORS_ORIGIN', LOOPBACK]],
      ['localhost:3001', 'localhost:3123'],
    ],
    [
      'WEB_URL over plain http beside an API_URL of the same host: WEB_URL is named, and nothing is compared with it',
      withAddress('WEB_URL', `http://${OTA_APP}`, withAddress('API_URL', `https://${OTA_APP}`)),
      [['WEB_URL', NOT_HTTPS]],
      [OTA_APP],
    ],
  ];

  it.each(REFUSED)(
    'refused before the fetch and any docker call, by key, and the dry run says the same: %s',
    (_label, dotEnv, named, values) => {
      const s = stage({ releases: [NEXT], dotEnv });
      const deploy = run(s, [NEXT.tag]);
      const dry = run(s, ['--dry-run', NEXT.tag]);
      expect(dry.out, 'the dry run says what the deploy says').toBe(deploy.out);
      for (const r of [deploy, dry]) {
        expect(r.status, r.out).toBe(1);
        expect(r.out).toContain("[deploy-live] refused: live's .env is not ready for a deploy. Each line names a key, never its value:");
        for (const [key, said] of named) expect(r.out).toContain(`  ${key}: ${said}`);
        const keys = named.map(([key]) => key);
        for (const key of ADDRESS_KEYS.filter((k) => !keys.includes(k))) {
          expect(r.out, `${key} is as it should be, and is named`).not.toContain(`${key}:`);
        }
        // The one line that sets them, with a placeholder for live's name.
        expect(r.out).toContain(setLine(ADDRESS_KEYS.filter((k) => keys.includes(k))));
        expect(r.out).toContain('docs/managed-bring-up.md, §8e, step 4');
        for (const value of values) expect(r.out, "the file's own value is never printed").not.toContain(value);
        expect(r.out).toContain('The checkout and the stack are as they were.');
        expect(r.out, 'it fetched before refusing').not.toContain('fetching tags');
        expectNothingChanged(s, r.out);
        expect(called(s, 'copy-before-update'), 'a copy was taken for a deploy that is refused').toEqual([]);
      }
    },
    CASE_MS,
  );

  it(
    'named at once with the rest of the settings: API_URL absent and NODE_ENV absent',
    () => {
      const s = stage({ releases: [NEXT], dotEnv: withAddress('API_URL', undefined).replace('NODE_ENV=production\n', '') });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain(`  API_URL: ${UNSET}`);
      expect(r.out).toContain('  NODE_ENV: not production.');
      expect(r.out).toContain(setLine(['API_URL']));
      expect(r.out).toContain('env-upsert.sh deploy/compose/.env NODE_ENV=production');
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  // [label, the .env]: each the app's origin, as the api and a browser compare it.
  const TAKEN: Array<[string, string]> = [
    ['the three as live has them since 2026-11-20, one origin', LIVE_ENV],
    [
      'each with a trailing slash, which the api takes off API_URL',
      withAddress('WEB_URL', `https://${APP_HOST}/`, withAddress('API_URL', `https://${APP_HOST}/`, withAddress('CORS_ORIGIN', `https://${APP_HOST}/`))),
    ],
    [
      'API_URL and CORS_ORIGIN in double quotes, which Compose takes off before the api reads them',
      withAddress('API_URL', `"https://${APP_HOST}"`, withAddress('CORS_ORIGIN', `"https://${APP_HOST}"`)),
    ],
    [
      'each in single quotes, which every reader takes off',
      withAddress('WEB_URL', `'https://${APP_HOST}'`, withAddress('API_URL', `'https://${APP_HOST}'`, withAddress('CORS_ORIGIN', `'https://${APP_HOST}'`))),
    ],
    [
      "the host in capitals and https's own port written out, the same origin",
      withAddress('API_URL', `https://${APP_HOST.toUpperCase()}:443`, withAddress('CORS_ORIGIN', `https://${APP_HOST.toUpperCase()}`)),
    ],
    ['API_URL with a comment after it', withAddress('API_URL', `https://${APP_HOST}   # the app origin`)],
  ];

  it.each(TAKEN)(
    'taken by the dry run: %s',
    (_label, dotEnv) => {
      const s = stage({ releases: [NEXT], dotEnv });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain(`dry run: a deploy of ${NEXT.tag} now would be reversible.`);
      for (const key of ADDRESS_KEYS) expect(r.out).not.toContain(`${key}:`);
      expect(r.out, "the file's own value is never printed").not.toContain(APP_HOST);
      expect(r.out, "the file's own value is never printed").not.toContain(APP_HOST.toUpperCase());
    },
    CASE_MS,
  );

  it(
    "taken: the deploy goes through with the three as live has them, and asks the app at WEB_URL's origin",
    () => {
      const s = stage({ releases: [NEXT], dotEnv: withAddress('WEB_URL', `https://${APP_HOST}/`) });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/the deploy took/);
      expect(called(s, 'curl')[0]).toBe(`curl https://${APP_HOST}/api/version`);
      for (const key of ADDRESS_KEYS) expect(r.out).not.toContain(`${key}:`);
      expect(r.out).not.toContain(APP_HOST);
    },
    CASE_MS,
  );
});

// ---------------------------------------------------------------------------
// The deploy
// ---------------------------------------------------------------------------

// The node this shell installs the tag with (workplan 0119, the move to Node
// 26 in alpha.4). pnpm only warns when the node is below `engines`, and the
// deploy goes straight on from the install to the rebuild, so the script
// refuses it itself, before anything moves, in a dry run too. What it reads is
// the TAG's package.json, after the fetch: the checkout here (the running
// release) asks for no node at all.
describe("the node on this shell's PATH: what the tag's package.json asks for, or refused before anything moves (workplan 0119, Node 26)", () => {
  const ASKS = { ...NEXT, engines: '>=26' };

  it(
    'a node below the major the tag asks for: refused, naming its path, its version and the engines, with nothing moved',
    () => {
      const s = stage({ releases: [ASKS] });
      const old = nodeSaying(s, 'v24.11.1');
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const r = run(s, args, { PATH: `${old.dir}:${s.env.PATH}` });
        expect(r.status, `${args.join(' ')}:\n${r.out}`).toBe(1);
        expect(r.out).toContain(`[deploy-live] refused: the node first on this shell's PATH is v24.11.1 (${old.node}), and ${NEXT.tag} asks for Node >=26 (engines in its package.json).`);
        expect(r.out).toContain('pnpm only warns when that node is below engines (WARN Unsupported engine)');
        expect(r.out).toContain('Put a Node 26 first on the PATH of the shell you run this from, and read it there: command -v node; node -v');
        expect(r.out).toContain('docs/managed-bring-up.md, The Node in the shell you deploy from');
        expect(r.out).toContain('A system Node another service on the host uses can stay as it is.');
        expect(r.out).toContain('Run this as yourself, not under sudo');
        expect(r.out).toContain('The checkout and the stack are as they were.');
        // After the fetch, which reads the tag; before the version, the hold and the copy.
        expect(r.out).toContain('fetching tags');
        expect(r.out).not.toContain('is an annotated release tag on origin');
        expectNothingChanged(s, r.out);
        expect(called(s, 'copy-before-update'), 'a copy was taken for a deploy that is refused').toEqual([]);
      }
    },
    CASE_MS,
  );

  it.each(['v26.0.0', 'v27.1.0'])(
    'a node at or above the major the tag asks for (%s) passes, says so, and the deploy takes',
    (version) => {
      const s = stage({ releases: [ASKS] });
      const fine = nodeSaying(s, version);
      const r = run(s, [NEXT.tag], { PATH: `${fine.dir}:${s.env.PATH}` });
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain(`[deploy-live] Node: ${fine.node} is ${version}, and ${NEXT.tag} asks for >=26 (engines in its package.json)`);
      expect(r.out).not.toContain('refused');
      expect(head(s)).toBe(s.commit[NEXT.tag]);
      expect(called(s, 'pnpm')).toEqual(['pnpm install --frozen-lockfile']);
      expect(r.out).toMatch(/the deploy took/);
    },
    CASE_MS,
  );

  it.each([
    ['v26.0.9', '>=26.1.0', false],
    ['v26.1.0', '>=26.1.0', true],
    ['v25.99.99', '>=26.0.0', false],
    ['v26.2.0', '>=26.1.5', true],
  ] as const)(
    'the ">=N.N.N" form is read whole: %s against %s',
    (version, engines, passes) => {
      const s = stage({ releases: [{ ...NEXT, engines }] });
      const node = nodeSaying(s, version);
      const r = run(s, ['--dry-run', NEXT.tag], { PATH: `${node.dir}:${s.env.PATH}` });
      if (passes) {
        expect(r.status, r.out).toBe(0);
        expect(r.out).toContain(`[deploy-live] Node: ${node.node} is ${version}, and ${NEXT.tag} asks for ${engines}`);
      } else {
        expect(r.status, r.out).toBe(1);
        expect(r.out).toContain(`[deploy-live] refused: the node first on this shell's PATH is ${version} (${node.node}), and ${NEXT.tag} asks for Node ${engines}`);
        expectNothingChanged(s, r.out);
      }
    },
    CASE_MS,
  );

  it(
    'a tag whose package.json asks for no node: not checked, whatever the node, and the deploy takes',
    () => {
      const s = stage({ releases: [NEXT] });
      const old = nodeSaying(s, 'v24.11.1');
      const r = run(s, [NEXT.tag], { PATH: `${old.dir}:${s.env.PATH}` });
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain(`[deploy-live] Node: ${NEXT.tag} asks for none (no engines in its package.json), so the node on this shell's PATH is not checked`);
      expect(r.out).toMatch(/the deploy took/);
    },
    CASE_MS,
  );

  it.each([
    ['a range', '^26'],
    ['a major alone', '26'],
    ['two bounds', '>=26 <28'],
    ['a number, not a string', 26],
  ] as const)(
    'an engines.node it cannot read (%s): refused as unread, never guessed at, with nothing moved',
    (_label, engines) => {
      const s = stage({ releases: [{ ...NEXT, engines }] });
      const fine = nodeSaying(s, 'v26.13.0');
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const r = run(s, args, { PATH: `${fine.dir}:${s.env.PATH}` });
        expect(r.status, `${args.join(' ')}:\n${r.out}`).toBe(1);
        expect(r.out).toContain(`[deploy-live] refused: ${NEXT.tag}'s package.json asks for Node '${typeof engines === 'string' ? engines : 'not a string'}' (engines.node), a form this script cannot read`);
        expect(r.out).toContain('Write engines.node as ">=N" in the root package.json on main');
        expectNothingChanged(s, r.out);
      }
    },
    CASE_MS,
  );

  // A package.json whose root engines.node JSON.parse reads as ">=26", in
  // shapes a read without node could take for less: each refused as unread,
  // never let through (#1767's third review).
  const unreadEngines = (v: string, rest: string): string => `{"name":"ownpace","version":"${v}","private":true,${rest}}\n`;
  it.each([
    [
      'an engines nested under another key before the root one, without node',
      (v: string) => unreadEngines(v, '"pnpm":{"packageExtensions":{"foo":{"engines":{"pnpm":">=1"}}}},"engines":{"node":">=26"}'),
      'more than one "engines" key, and a read without node cannot tell which is the root one',
    ],
    [
      'an engines nested under another key before the root one, asking for less',
      (v: string) => unreadEngines(v, '"pnpm":{"packageExtensions":{"foo":{"engines":{"node":">=10"}}}},"engines":{"node":">=26"}'),
      'more than one "engines" key, and a read without node cannot tell which is the root one',
    ],
    [
      'an engines nested under another key after the root one',
      (v: string) => unreadEngines(v, '"engines":{"node":">=26"},"pnpm":{"packageExtensions":{"foo":{"engines":{"node":">=10"}}}}'),
      'more than one "engines" key, and a read without node cannot tell which is the root one',
    ],
    [
      'an object inside engines before node',
      (v: string) => unreadEngines(v, '"engines":{"vscode":{"a":"1"},"node":">=26"}'),
      'not an object of plain strings',
    ],
    ['an engines that is not an object', (v: string) => unreadEngines(v, '"engines":">=26"'), 'not an object of plain strings'],
    ['node given twice, where JSON keeps the last', (v: string) => unreadEngines(v, '"engines":{"node":">=20","node":">=26"}'), 'engines.node more than once'],
  ] as const)(
    'an engines it cannot read whole (%s): refused as unread, never let through, with nothing moved',
    (_label, packageText, why) => {
      const s = stage({ releases: [{ ...NEXT, packageText }] });
      const old = nodeSaying(s, 'v24.11.1');
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const r = run(s, args, { PATH: `${old.dir}:${s.env.PATH}` });
        expect(r.status, `${args.join(' ')}:\n${r.out}`).toBe(1);
        expect(r.out).toContain(`[deploy-live] refused: ${NEXT.tag}'s package.json has an engines this script cannot read (${why}), so it cannot say which Node the release asks for, and it does not guess.`);
        expect(r.out).toContain('Keep one engines in the root package.json on main, of plain strings, with engines.node written once as ">=N"');
        expect(r.out).not.toContain('asks for none');
        expectNothingChanged(s, r.out);
      }
    },
    CASE_MS,
  );

  it(
    'a "node" key in scripts and dependencies before engines does not confuse the read: engines.node is what it reads',
    () => {
      const packageText = (v: string) => unreadEngines(v, '"scripts":{"node":"node x.mjs"},"dependencies":{"node":"1.0.0"},"engines":{"node":">=26"}');
      const s = stage({ releases: [{ ...NEXT, packageText }] });
      const old = nodeSaying(s, 'v24.11.1');
      const below = run(s, ['--dry-run', NEXT.tag], { PATH: `${old.dir}:${s.env.PATH}` });
      expect(below.status, below.out).toBe(1);
      expect(below.out).toContain(`[deploy-live] refused: the node first on this shell's PATH is v24.11.1 (${old.node}), and ${NEXT.tag} asks for Node >=26 (engines in its package.json).`);
      const fine = nodeSaying(s, 'v26.13.0');
      const at = run(s, ['--dry-run', NEXT.tag], { PATH: `${fine.dir}:${s.env.PATH}` });
      expect(at.status, at.out).toBe(0);
      expect(at.out).toContain(`[deploy-live] Node: ${fine.node} is v26.13.0, and ${NEXT.tag} asks for >=26 (engines in its package.json)`);
    },
    CASE_MS,
  );

  it(
    'no node on the PATH at all: refused, saying so, with nothing moved',
    () => {
      const s = stage({ releases: [ASKS] });
      const r = run(s, ['--dry-run', NEXT.tag], { PATH: pathWithoutNode(s) });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain(`[deploy-live] refused: there is no node on this shell's PATH, and ${NEXT.tag} asks for Node >=26 (engines in its package.json).`);
      expect(r.out).toContain('Put a Node 26 first on the PATH of the shell you run this from');
      expect(r.out, 'the version was read, with a node that is not there').not.toContain("says version 'none'");
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );

  it(
    'a node that does not start (a Node 26 binary without libatomic1): refused with what it said, with nothing moved',
    () => {
      const s = stage({ releases: [ASKS] });
      const dir = join(s.root, 'node-without-libatomic');
      writeExec(
        join(dir, 'node'),
        "#!/usr/bin/env bash\necho 'node: error while loading shared libraries: libatomic.so.1: cannot open shared object file: No such file or directory' >&2\nexit 127\n",
      );
      const r = run(s, ['--dry-run', NEXT.tag], { PATH: `${dir}:${s.env.PATH}` });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain(`[deploy-live] refused: node -v failed (exit 127) for ${join(dir, 'node')}, the node first on this shell's PATH`);
      expect(r.out).toContain('It said: node: error while loading shared libraries: libatomic.so.1');
      expect(r.out).toContain('sudo apt-get install libatomic1');
      expectNothingChanged(s, r.out);
    },
    CASE_MS,
  );
});

describe('a deploy that took', () => {
  it(
    'checks out the tag, brings it up without the demo, checks it, logs it, and leaves the hold on',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      const tagCommit = s.commit[NEXT.tag]!;

      // The checkout: detached at the tag's commit (T6 step 5).
      expect(head(s)).toBe(tagCommit);
      expect(git(s.root, s.work, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('HEAD');

      // Dependencies for the tag, then the bring-up from `data`, never with the
      // demo, with the tag's commit checked out, so the images carry it as
      // GIT_SHA (T6 step 6, 0146 T5).
      expect(called(s, 'pnpm')).toEqual(['pnpm install --frozen-lockfile']);
      expect(called(s, 'bootstrap')).toEqual([`bootstrap --from data head=${tagCommit}`]);
      const order = calls(s).map((l) => l.split(' ')[0]);
      expect(order.indexOf('pnpm')).toBeLessThan(order.indexOf('bootstrap'));

      // The checks, at the origin in WEB_URL (T6 step 7).
      expect(called(s, 'curl')).toEqual([
        `curl https://${APP_HOST}/api/version`,
        `curl https://${APP_HOST}/version.json`,
        `curl https://${APP_HOST}/`,
        `curl https://${APP_HOST}/api/ready`,
        `curl https://${APP_HOST}/api/auth/mode`,
      ]);
      // The page carries what the tag's template states, each once (0158 T4).
      expect(r.out).toContain(
        "[deploy-live]   the app's page: Cache-Control, Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, as the template states them",
      );
      expect(called(s, 'exposure-check')).toEqual([`exposure-check --env-file ${join(s.compose, '.env')}`]);
      expect(r.out).toMatch(/the deploy took/);
      // The api container says production (0132 T4), asked as stand-up-live.sh asks it.
      expect(r.out).toContain('NODE_ENV in the api container: production');

      // The hold stays on: step 8 is the owner's, after looking.
      expect(r.out).toMatch(/The hold is still on/);
      expect(sqlSent(s)).toMatch(/platform_pause/);
      expect(sqlSent(s)).not.toMatch(/\b(UPDATE|INSERT|DELETE)\b/i);

      // One line in the deploy log (T6 step 9), under ~/.persistent/<project>.
      const lines = deployLines(s);
      expect(lines).toHaveLength(1);
      const fields = lines[0]!.split('\t');
      expect(fields).toHaveLength(5);
      expect(fields[0]).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
      expect(fields.slice(1)).toEqual([NEXT.tag, tagCommit, 'took', 'reversible']);

      // No address from the .env in what it printed.
      expect(r.out).not.toContain(APP_HOST);
    },
    CASE_MS,
  );

  it(
    'says so when the deploy left the working tree changed, which the next deploy would refuse',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_BOOTSTRAP_DIRTIES: '1' });
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/NOTE: the deploy left the working tree changed/);
      expect(r.out).toContain('RELEASE');
      // And the next deploy does refuse it.
      const again = run(s, [NEXT.tag]);
      expect(again.status, again.out).not.toBe(0);
      expect(again.out).toContain('not clean');
    },
    CASE_MS,
  );

  it(
    'a second deploy after it reads the first from the log',
    () => {
      const NEXT3 = { tag: 'v0.2.0-alpha.3', version: '0.2.0-alpha.3' };
      const s = stage({ releases: [NEXT, NEXT3] });
      expect(run(s, [NEXT.tag]).status).toBe(0);
      answerAs(s, NEXT3);
      const r = run(s, [NEXT3.tag]);
      expect(r.status, r.out).toBe(0);
      expect(head(s)).toBe(s.commit[NEXT3.tag]);
      expect(r.out).toContain(NEXT.tag);
      expect(deployLines(s).map((l) => l.split('\t').slice(1, 4).join(' '))).toEqual([
        `${NEXT.tag} ${s.commit[NEXT.tag]} took`,
        `${NEXT3.tag} ${s.commit[NEXT3.tag]} took`,
      ]);
    },
    CASE_MS,
  );
});

describe("the units live's checkout carries are copied, not linked: a deploy says which the tag changed (0142 T3)", () => {
  const UNITS = {
    'ownpace-box-duties.service': '[Service]\nExecStart=%h/ownpace-live/deploy/compose/box-duties.sh\n',
    'ownpace-box-duties.timer': '[Timer]\nOnCalendar=*-*-* 13:17:00 UTC\n',
    'ownpace-box-checks.timer': '[Timer]\nOnCalendar=*:0/10\n',
  };
  const installed = (s: Stage): string => join(s.root, '.config', 'systemd', 'user');

  it(
    'names each unit installed otherwise than the tag has it, or not installed, says how to copy them, and copies none',
    () => {
      const s = stage({ releases: [{ ...NEXT, units: UNITS }] });
      mkdirSync(installed(s), { recursive: true });
      writeFileSync(join(installed(s), 'ownpace-box-duties.service'), '[Service]\nTimeoutStartSec=150min\n');
      writeFileSync(join(installed(s), 'ownpace-box-duties.timer'), UNITS['ownpace-box-duties.timer']);
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      const note = r.out.slice(r.out.indexOf('the deploy took'));
      expect(note).toMatch(/NOTE: [^\n]*not the tag's/);
      expect(note).toContain(
        'cp deploy/compose/systemd/ownpace-box-duties.service deploy/compose/systemd/ownpace-box-checks.timer ~/.config/systemd/user/',
      );
      expect(note).toContain('systemctl --user daemon-reload');
      expect(note).toContain('enable --now');
      // Told, not done: the owner copies them.
      expect(readFileSync(join(installed(s), 'ownpace-box-duties.service'), 'utf8')).toBe('[Service]\nTimeoutStartSec=150min\n');
      expect(existsSync(join(installed(s), 'ownpace-box-checks.timer'))).toBe(false);
    },
    CASE_MS,
  );

  it(
    'says nothing of the units when every one is installed as the tag has it',
    () => {
      const s = stage({ releases: [{ ...NEXT, units: UNITS }] });
      mkdirSync(installed(s), { recursive: true });
      for (const [unit, text] of Object.entries(UNITS)) writeFileSync(join(installed(s), unit), text);
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).not.toMatch(/not the tag's/);
    },
    CASE_MS,
  );
});

describe('a deploy that did not take keeps the hold and exits non-zero', () => {
  type Breakage = (s: Stage) => NodeJS.ProcessEnv | void;
  const BREAKAGES: Array<[string, Breakage, RegExp]> = [
    [
      '/api/version names the right commit and another version (0146 T5)',
      (s) => answer(s, '/api/version', 200, { version: '0.2.0-alpha.1', commit: s.commit[NEXT.tag] }),
      /version '0\.2\.0-alpha\.1'/,
    ],
    [
      '/api/version names another commit',
      (s) => answer(s, '/api/version', 200, { version: NEXT.version, commit: s.commit[RUNNING.tag] }),
      /commit/,
    ],
    [
      '/api/version answers unknown',
      (s) => answer(s, '/api/version', 200, { version: NEXT.version, commit: 'unknown' }),
      /commit/,
    ],
    ['/api/version is not reachable', (s) => silence(s, '/api/version'), /\/api\/version/],
    // The web app's own build (0145): an API on the tag beside a web image
    // that did not move is a deploy that did not take.
    [
      '/version.json names another commit: the web image did not move',
      (s) => answer(s, '/version.json', 200, { version: NEXT.version, commit: s.commit[RUNNING.tag] }),
      /\/version\.json names commit .*the web app is not the release's/,
    ],
    [
      '/version.json names the right commit and another version',
      (s) => answer(s, '/version.json', 200, { version: '0.2.0-alpha.1', commit: s.commit[NEXT.tag] }),
      /\/version\.json names version '0\.2\.0-alpha\.1'/,
    ],
    [
      '/version.json is not there, as in a tag from before it',
      (s) => answer(s, '/version.json', 404, 'Not found'),
      /\/version\.json: answered HTTP 404/,
    ],
    [
      '/version.json is the page in its place',
      (s) => answer(s, '/version.json', 200, '<!doctype html><html><body></body></html>'),
      /\/version\.json names commit 'none'/,
    ],
    ['/api/ready answers 503', (s) => answer(s, '/api/ready', 503, { status: 'down' }), /\/api\/ready/],
    [
      '/api/auth/mode answers another mode',
      (s) => answer(s, '/api/auth/mode', 200, { mode: 'dev', acceptsSeedToken: true }),
      /\/api\/auth\/mode/,
    ],
    // The app's page as a tester's browser gets it (0158 T4): each header the
    // tag's template states, once, with the template's value.
    [
      "the app's page carries no policy",
      (s) => changePage(s, (h) => h.filter(([n]) => n !== 'content-security-policy')),
      /the app's page at the origin in WEB_URL: Content-Security-Policy: not sent \(workplan 0158 T4\)/,
    ],
    [
      "the app's page carries a second policy beside the template's",
      (s) => changePage(s, (h) => [...h, ['content-security-policy', "default-src 'self'"]]),
      /Content-Security-Policy: sent 2 times, where the template states it once/,
    ],
    [
      "the app's policy names another issuer than the one the image was built with",
      (s) =>
        changePage(s, (h) =>
          h.map(([n, v]): [string, string] => [n, n === 'content-security-policy' ? v.replace(ISSUER, 'https://id.ota.example.test') : v]),
        ),
      /Content-Security-Policy: not the value the template states/,
    ],
    [
      "HSTS arrives without includeSubDomains",
      (s) => changePage(s, (h) => h.map(([n, v]): [string, string] => [n, n === 'strict-transport-security' ? 'max-age=31536000' : v])),
      /Strict-Transport-Security: not the value the template states/,
    ],
    [
      'the front drops HSTS',
      (s) => changePage(s, (h) => h.filter(([n]) => n !== 'strict-transport-security')),
      /Strict-Transport-Security: not sent/,
    ],
    ["the app's page is not reachable", (s) => silence(s, '/'), /the app's page: not reached at the origin in WEB_URL/],
    ["the app's page answers 404", (s) => changePage(s, (h) => h, 404), /the app's page: answered HTTP 404, not 200/],
    ['the exposure check finds a port', () => ({ STUB_EXPOSURE_EXIT: '1' }), /exposure/],
    // The api container's own NODE_ENV (0132 T4). Not a shell export: the
    // bring-up sources the .env with `set -a`, which overrides one. A line
    // the check does not read, or a container the bring-up did not recreate.
    ['the api container does not run production', () => ({ STUB_NODE_ENV: 'development' }), /NODE_ENV in the api container is not production[\s\S]*grep -n NODE_ENV/],
    ['the api container cannot be asked its NODE_ENV', () => ({ STUB_API_NOT_RUNNING: '1' }), /NODE_ENV: the api container could not be asked/],
    ['the bring-up fails', () => ({ STUB_BOOTSTRAP_EXIT: '1' }), /bootstrap-managed\.sh/],
    ['the bring-up stops for the owner', () => ({ STUB_BOOTSTRAP_EXIT: '2' }), /bootstrap-managed\.sh/],
    ['the dependencies do not install', () => ({ STUB_PNPM_EXIT: '1' }), /pnpm install/],
  ];

  it.each(BREAKAGES)(
    '%s',
    (_label, breakage, why) => {
      const s = stage({ releases: [NEXT] });
      const extra = breakage(s) ?? {};
      const r = run(s, [NEXT.tag], extra);
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/the deploy did not take/);
      expect(r.out).toMatch(why);
      expect(r.out).toMatch(/The hold stays on/);
      expect(r.out).not.toMatch(/the deploy took/);
      expect(sqlSent(s)).not.toMatch(/\b(UPDATE|INSERT|DELETE)\b/i);
      const lines = deployLines(s);
      expect(lines).toHaveLength(1);
      expect(lines[0]!.split('\t').slice(1)).toEqual([NEXT.tag, s.commit[NEXT.tag], 'did-not-take', 'reversible']);
      expect(r.out).not.toContain(APP_HOST);
    },
    CASE_MS,
  );

  // 0158 T4: the tag's template is what the page is held to, and a tag cut
  // before the reader (the way back to alpha.6) is still read.
  it(
    "the page is held to the TAG's template: one HSTS it moves takes when the page carries it, and does not take with the running release's",
    () => {
      const longer = (t: string): string => {
        const moved = t.replaceAll('max-age=31536000; includeSubDomains', 'max-age=63072000; includeSubDomains');
        if (moved === t) throw new Error("the template's HSTS is not where this fixture moves it");
        return moved;
      };
      const s = stage({ releases: [{ ...NEXT, template: longer }] });
      const took = run(s, [NEXT.tag]);
      expect(took.status, took.out).toBe(0);
      expect(took.out).toContain("the app's page: Cache-Control, Content-Security-Policy, Strict-Transport-Security");

      const t = stage({ releases: [{ ...NEXT, template: longer }] });
      answerPage(t, statedHeaders(readFileSync(join(t.work, ...APP_TEMPLATE.split('/')), 'utf8')));
      const not = run(t, [NEXT.tag]);
      expect(not.status, not.out).toBe(3);
      expect(not.out).toContain("the app's page at the origin in WEB_URL: Strict-Transport-Security: not the value the template states (workplan 0158 T4).");
    },
    CASE_MS,
  );

  it(
    "a tag cut before the reader is read with the copy of the release the deploy started from, so the way back is checked and not refused",
    () => {
      const s = stage({ releases: [{ ...NEXT, noHeaderReader: true }] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(existsSync(join(s.work, 'scripts', 'app-headers.mjs')), 'the tag has no reader of its own').toBe(false);
      expect(r.out).toContain(
        "the app's page: Cache-Control, Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, as the template states them",
      );
      expect(r.out).toMatch(/the deploy took/);
    },
    CASE_MS,
  );

  it(
    'a template that states no policy for the page is not a page that passes: the reader refuses it',
    () => {
      const bare = (t: string): string => {
        const cut = t.replace(/^\s*add_header Content-Security-Policy .*\n/gm, '');
        if (cut === t) throw new Error("the template's policy lines are not where this fixture cuts them");
        return cut;
      };
      const s = stage({ releases: [{ ...NEXT, template: bare }] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(3);
      expect(r.out).toContain("the app's page: its headers could not be held to the tag's template (node exited 2)");
      expect(r.out).toContain("states no Content-Security-Policy for the app's page, so an answer without one would pass");
    },
    CASE_MS,
  );

  it.each(['exposure-check.sh', 'box-duties.sh', 'copy-before-update.sh', 'stack-kind.sh', 'deploy-live.sh'])(
    'a tag without %s is refused before anything moves: live would lose what deploys, checks or keeps it',
    (file) => {
      const s = stage({ releases: [{ ...NEXT, omit: [file] }] });
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const r = run(s, args);
        expect(r.status, `${args.join(' ')}:\n${r.out}`).toBe(1);
        expect(r.out).toContain(`${NEXT.tag} does not carry deploy/compose/${file}`);
        expect(r.out).toContain('The checkout and the stack are as they were.');
        expectNothingChanged(s, r.out);
        expect(called(s, 'copy-before-update'), 'a copy was taken for a tag that is refused').toEqual([]);
      }
    },
    CASE_MS,
  );

  it(
    'a bring-up that stops before the checks asks nothing of the app',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_BOOTSTRAP_EXIT: '1' });
      expect(r.status, r.out).not.toBe(0);
      expect(called(s, 'curl')).toEqual([]);
      expect(called(s, 'exposure-check')).toEqual([]);
    },
    CASE_MS,
  );
});

/**
 * What deploy-live.sh asked the api container after the bring-up, from 0132 T4
 * to workplan 0146 T13a: its NODE_ENV, by running `printenv` in it. Word for
 * word the lines `v0.2.0-alpha.2` and every tag before it carry.
 */
const PRINTENV_CHECK = `  local node_env
  if node_env="$("\${COMPOSE[@]}" exec -T api printenv NODE_ENV 2>/dev/null)"; then
    if [ "$node_env" = production ]; then
      say "  NODE_ENV in the api container: production"
    else
      failures+=("NODE_ENV in the api container is not production (workplan 0132 T4). Its value is not printed. The .env said production before the checkout. Look for a NODE_ENV line in a form the check does not read (indented, a space before '=', or ':' for '='), with: grep -n NODE_ENV deploy/compose/.env. Or this bring-up did not recreate the api container: docker compose -f deploy/compose/managed.yml ps api says how long it has been up.")
    fi
  else
    failures+=("NODE_ENV: the api container could not be asked (docker compose exec -T api printenv NODE_ENV).")
  fi
`;

/** The line that check fails a deploy of the distroless API with: the one the procedures quote. */
const PRINTENV_FAILURE = 'NODE_ENV: the api container could not be asked (docker compose exec -T api printenv NODE_ENV).';

/**
 * What alpha.2's `did_not_take` prints last, the tag and the home directory
 * filled in: its printf strings and `log_deploy`'s line, word for word as
 * `main` at f62bcbe2 (the release commit) has them. The procedures quote
 * them; `an-api-image-with-nothing-to-exec` (section 6) holds them to the same
 * words.
 */
function alpha2DidNotTake(tag: string, home: string): string[] {
  return [
    `[deploy-live] the deploy did not take: ${tag} is checked out, and`,
    `    ${PRINTENV_FAILURE}`,
    `[deploy-live] The hold stays on. Nothing was lifted. Fix the cause and run this again with ${tag}, or name another tag; the next deploy is compared with ${tag} too.`,
    '[deploy-live] The copy before this update is kept (copy-before-update.sh): it is of what ran before, and the next deploy keeps it too, until its last day, when only the rollback, a deploy of the release it holds, may go. Not proven by day 6: roll back from it (docs/operator-runbook.md, The copy before an update, which starts with copy-before-update.sh since).',
    `[deploy-live] Logged as did-not-take in ${home}/.persistent/ownpace-live/deploys.log.`,
  ];
}

/**
 * deploy-live.sh as a tag before T13a carries it: today's, with its NODE_ENV
 * read from Docker put back to PRINTENV_CHECK. The rest of the script is
 * `v0.2.0-alpha.2`'s too (T13a changed that check and added `api_env`, which
 * nothing then calls; checked against the tag's own file on 2026-10-26, and
 * this case passed the same way on it). Should the script's own words change
 * later, this case goes red: the procedures still quote alpha.2's, which do
 * not change, so keep PRINTENV_FAILURE and alpha2DidNotTake as they are.
 */
function scriptBeforeT13a(): string {
  const now = readFileSync(join(COMPOSE_DIR, SCRIPT), 'utf8');
  const fromDocker = / {2}# Read from Docker \(api_env, workplan 0146 T13a\)[\s\S]*?\n {2}fi\n(?= {2}# The site \(0139 T10\))/;
  if (!fromDocker.test(now)) throw new Error(`${SCRIPT}: the NODE_ENV check read from Docker is not where this case puts the old one back`);
  return now.replace(fromDocker, PRINTENV_CHECK);
}

describe("from a checkout before T13a to a tag with the distroless API, the deploy runs twice (0146 T13; the owner's decision of 2026-10-26)", () => {
  // deploy-live.sh runs the copy the checkout had before it moved to the tag
  // (its header, *Like every step*). T13a (the readers) and T13 (the
  // distroless API) ship together in alpha.3, so the deploy from alpha.2 runs
  // alpha.2's script, whose NODE_ENV question the new image cannot answer.
  // The procedures tell the owner what that run says and what to run next;
  // this is that run and the next one.
  const ALPHA2 = { tag: 'v0.2.0-alpha.2', version: '0.2.0-alpha.2' };
  const ALPHA3 = { tag: 'v0.2.0-alpha.3', version: '0.2.0-alpha.3' };

  it(
    "the first run says it did not take, with live at the tag and nothing rolled back; the second, the tag's own script, takes",
    () => {
      const s = stage({
        releases: [
          { ...ALPHA2, script: scriptBeforeT13a() },
          { ...ALPHA3, script: readFileSync(join(COMPOSE_DIR, SCRIPT), 'utf8') },
        ],
        checkout: ALPHA2.tag,
      });
      answerAs(s, ALPHA3);
      const commit = s.commit[ALPHA3.tag]!;
      // Live runs alpha.2: the last deploy that took.
      mkdirSync(dirname(s.deployLog), { recursive: true });
      writeFileSync(s.deployLog, `2026-10-27T10:00:00Z\t${ALPHA2.tag}\t${s.commit[ALPHA2.tag]}\ttook\treversible\n`);
      const outcomes = () => deployLines(s).map((l) => l.split('\t').slice(1, 5).join(' '));

      // The first run, alpha.2's script. The task deploy strips
      // apps/worker/package.json's last newline, as it does on live.
      const first = run(s, [ALPHA3.tag], { STUB_BOOTSTRAP_DIRTIES: 'apps/worker/package.json' });
      expect(first.status, first.out).toBe(3);
      // Every other check answered: the stack runs the tag.
      expect(first.out).toContain(`/api/version: ${commit}, ${ALPHA3.version}`);
      expect(first.out).toContain(`/version.json: ${commit}, ${ALPHA3.version}`);
      // The only failure is the question the image cannot answer, and these
      // are the run's last lines, word for word as the procedures quote them
      // (the home directory is where the docs write <home>).
      expect(first.out.endsWith(`${alpha2DidNotTake(ALPHA3.tag, s.root).join('\n')}\n`), first.out).toBe(true);
      expect(called(s, 'docker').filter((l) => / exec -T api /.test(l))).toHaveLength(1);
      // Nothing rolled back: the checkout at the tag, brought up once, the
      // hold not lifted, a copy taken before the checkout, and logged.
      expect(head(s)).toBe(commit);
      expect(called(s, 'bootstrap')).toEqual([`bootstrap --from data head=${commit}`]);
      expect(called(s, 'copy-before-update')).toEqual([`copy-before-update take ${ALPHA3.tag} head=${s.commit[ALPHA2.tag]}`]);
      expect(sqlSent(s)).not.toMatch(/\b(UPDATE|INSERT|DELETE)\b/i);
      expect(outcomes()).toEqual([`${ALPHA2.tag} ${s.commit[ALPHA2.tag]} took reversible`, `${ALPHA3.tag} ${commit} did-not-take reversible`]);

      // Run again as the tree is: refused before anything moves, naming the
      // file. The sentence that said the task deploy strips its newline went
      // with the task deploy (alpha.18 removed Trigger.dev, workplan 0167 T9);
      // the procedures put the file back by name.
      const dirty = run(s, [ALPHA3.tag]);
      expect(dirty.status, dirty.out).toBe(1);
      expect(dirty.out).toContain(' M apps/worker/package.json');
      expect(dirty.out).toContain('Look at each (git status, git diff).');
      expect(dirty.out).not.toMatch(/task deploy/);
      expect(called(s, 'bootstrap')).toHaveLength(1);

      // Put back what the task deploy changed, by the procedures' own command,
      // and the tree is clean; then the second run: the checkout is at the
      // tag, so the tag's script runs, and reads from Docker.
      git(s.root, s.work, 'checkout', '--', 'apps/worker/package.json');
      expect(git(s.root, s.work, 'status', '--porcelain', '--untracked-files=normal')).toBe('');
      const second = run(s, [ALPHA3.tag]);
      expect(second.status, second.out).toBe(0);
      expect(second.out).toContain('NODE_ENV in the api container: production');
      expect(second.out).toContain(`the deploy took: ${ALPHA3.tag} (${commit}) runs, and answered every check.`);
      expect(called(s, 'docker').filter((l) => / exec -T api /.test(l))).toHaveLength(1);
      expect(head(s)).toBe(commit);
      expect(called(s, 'bootstrap')).toEqual([`bootstrap --from data head=${commit}`, `bootstrap --from data head=${commit}`]);
      // The copy's take is asked again; the real one keeps the copy of alpha.2,
      // its update not proven (one-copy-before-each-update).
      expect(called(s, 'copy-before-update')).toEqual([
        `copy-before-update take ${ALPHA3.tag} head=${s.commit[ALPHA2.tag]}`,
        `copy-before-update take ${ALPHA3.tag} head=${commit}`,
      ]);
      expect(sqlSent(s)).not.toMatch(/\b(UPDATE|INSERT|DELETE)\b/i);
      expect(outcomes()).toEqual([
        `${ALPHA2.tag} ${s.commit[ALPHA2.tag]} took reversible`,
        `${ALPHA3.tag} ${commit} did-not-take reversible`,
        `${ALPHA3.tag} ${commit} took reversible`,
      ]);
    },
    CASE_MS,
  );
});

describe('a deploy log that cannot be written at the end changes neither the exit nor what it says', () => {
  // The log was writable when the script checked, before the checkout; the
  // bring-up stand-in makes its directory a file, as a full or lost disk
  // might. Exit 1 would say "refused, the checkout and the stack as they
  // were", which is false once the checkout has moved.
  it(
    'a deploy that took still says so, exits 0, keeps the hold, and prints the line to add by hand',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_BREAK_LOG_DIR: dirname(s.deployLog) });
      expect(r.status, r.out).toBe(0);
      expect(called(s, 'bootstrap')).toHaveLength(1);
      expect(r.out).toMatch(/the deploy took/);
      expect(r.out).toMatch(/The hold is still on/);
      expect(r.out).toMatch(/could not append to/);
      expect(r.out).toContain([NEXT.tag, s.commit[NEXT.tag], 'took', 'reversible'].join('\t'));
    },
    CASE_MS,
  );

  it(
    'a deploy that did not take still says so and which check failed, exits 3, and keeps the hold',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_BREAK_LOG_DIR: dirname(s.deployLog), STUB_EXPOSURE_EXIT: '1' });
      expect(r.status, r.out).toBe(3);
      expect(r.out).toMatch(/the deploy did not take/);
      expect(r.out).toMatch(/the exposure check did not pass/);
      expect(r.out).toMatch(/The hold stays on/);
      expect(r.out).toMatch(/could not append to/);
      expect(r.out).toContain([NEXT.tag, s.commit[NEXT.tag], 'did-not-take', 'reversible'].join('\t'));
      expect(r.out).not.toMatch(/the deploy took/);
    },
    CASE_MS,
  );
});

// ---------------------------------------------------------------------------
// One-way or reversible (0146 T5)
// ---------------------------------------------------------------------------

describe('before the hold is lifted it says whether the deploy can be undone (0146 T5)', () => {
  it(
    'no migration file and no pin moved: reversible',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/reversible/);
      expect(r.out).not.toMatch(/one-way/);
      expect(r.out).toContain(RUNNING.tag);
    },
    CASE_MS,
  );

  const ONE_WAY: Array<[string, Release, RegExp]> = [
    ['a migration file in the shared chain', { ...NEXT, ledger: '0002_a_column.sql' }, /packages\/ledger\/migrations\/0002_a_column\.sql/],
    ['a migration file in the managed chain', { ...NEXT, managed: '0002_a_table.sql' }, /packages\/managed\/migrations\/0002_a_table\.sql/],
    ['the Trigger.dev pin moved, between two releases that both have the plane', { ...NEXT, trigger: 'v4.9.9' }, /Trigger\.dev[\s\S]*v4\.9\.9/],
    ['the identity provider pin moved', { ...NEXT, zitadel: 'v4.99.1' }, /identity provider[\s\S]*v4\.99\.1/],
    ['the ClickHouse pin moved, between two releases that both have the plane', { ...NEXT, clickhouse: '26.99.1.1' }, /moves the ClickHouse pin in managed\.yml: clickhouse\/clickhouse-server:[0-9.]+@sha256:[0-9a-f]{64} -> clickhouse\/clickhouse-server:26\.99\.1\.1@/],
  ];

  it.each(ONE_WAY)(
    '%s: one-way',
    (_label, release, names) => {
      // The plane's pins are read only where both releases have it (alpha.16, alpha.17).
      const s = stage({ releases: [release], runningYml: release.trigger || release.clickhouse ? withPlane : undefined });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/one-way/);
      expect(r.out).not.toMatch(/\breversible\b/);
      expect(r.out).toMatch(names);
      expect(deployLines(s)[0]!.split('\t')[4]).toBe('one-way');
      // The copy before the update holds no ClickHouse volume (0119 §3 item 9): said when, and only when, that pin moved.
      const handCopy = /That copy holds no ClickHouse volume, and this tag moves the ClickHouse pin: copy the volume by hand before this deploy/;
      if (release.clickhouse) expect(r.out).toMatch(handCopy);
      else expect(r.out).not.toMatch(handCopy);
    },
    CASE_MS,
  );

  it(
    'the running tag is the last deploy that took, not only what a deploy that did not take left checked out',
    () => {
      // alpha.2 added a migration and did not take; the checkout holds it.
      // Deploying alpha.3, which adds nothing over alpha.2, is still one-way
      // over alpha.1, the tag that is running.
      const NEXT3 = { tag: 'v0.2.0-alpha.3', version: '0.2.0-alpha.3' };
      const s = stage({ releases: [{ ...NEXT, ledger: '0002_a_column.sql' }, NEXT3], checkout: NEXT.tag });
      answerAs(s, NEXT3);
      mkdirSync(dirname(s.deployLog), { recursive: true });
      writeFileSync(
        s.deployLog,
        `2026-09-27T10:00:00Z\t${RUNNING.tag}\t${s.commit[RUNNING.tag]}\ttook\treversible\n` +
          `2026-09-28T10:00:00Z\t${NEXT.tag}\t${s.commit[NEXT.tag]}\tdid-not-take\tone-way\n`,
      );

      const r = run(s, [NEXT3.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/one-way/);
      expect(r.out).toContain('0002_a_column.sql');
      expect(r.out).toContain(RUNNING.tag);
    },
    CASE_MS,
  );

  /** Deploy `tag` with the app answering as it, and return the run. */
  const deployAs = (s: Stage, rel: { tag: string; version: string }, extra: NodeJS.ProcessEnv = {}) => {
    answerAs(s, rel);
    return run(s, [rel.tag], extra);
  };
  const logged = (s: Stage): string[] => deployLines(s).map((l) => l.split('\t').slice(1).join(' '));

  it(
    'and a deploy that did not take since: A took, B with a migration did not take after its bring-up ran, and A again is one-way',
    () => {
      // B's API applied 0002 when it started; the exposure check failed after.
      // Going back to A meets a database A's API refuses (migrate.ts).
      const s = stage({ releases: [{ ...NEXT, ledger: '0002_a_column.sql' }] });
      expect(deployAs(s, RUNNING).status).toBe(0);
      const b = deployAs(s, NEXT, { STUB_EXPOSURE_EXIT: '1' });
      expect(b.status, b.out).toBe(3);
      expect(called(s, 'bootstrap')).toHaveLength(2);

      const r = deployAs(s, RUNNING);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/one-way/);
      expect(r.out).not.toMatch(/\breversible\b/);
      expect(r.out).toContain('packages/ledger/migrations/0002_a_column.sql');
      // Both are named: the release that took, and the one that did not.
      expect(r.out).toContain(`${RUNNING.tag}: the last deploy that took`);
      expect(r.out).toContain(`${NEXT.tag}: a deploy that did not take`);
      expect(logged(s)).toEqual([
        `${RUNNING.tag} ${s.commit[RUNNING.tag]} took reversible`,
        `${NEXT.tag} ${s.commit[NEXT.tag]} did-not-take one-way`,
        `${RUNNING.tag} ${s.commit[RUNNING.tag]} took one-way`,
      ]);
    },
    CASE_MS,
  );

  it(
    'every deploy that did not take since, not only the one checked out: A took, B with a migration and then C without it did not take, and A again is one-way over B',
    () => {
      // alpha.2 adds nothing; alpha.3 adds a migration. Deployed alpha.3 and
      // then alpha.2, the checkout ends at a tag without it.
      const THREE = { tag: 'v0.2.0-alpha.3', version: '0.2.0-alpha.3' };
      const s = stage({ releases: [NEXT, { ...THREE, ledger: '0002_a_column.sql' }] });
      expect(deployAs(s, RUNNING).status).toBe(0);
      expect(deployAs(s, THREE, { STUB_EXPOSURE_EXIT: '1' }).status).toBe(3);
      expect(deployAs(s, NEXT, { STUB_EXPOSURE_EXIT: '1' }).status).toBe(3);
      expect(head(s)).toBe(s.commit[NEXT.tag]);

      const r = deployAs(s, RUNNING);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/one-way/);
      expect(r.out).not.toMatch(/\breversible\b/);
      expect(r.out).toContain('0002_a_column.sql');
      expect(r.out).toContain(`over ${THREE.tag}`);
      expect(deployLines(s).at(-1)!.split('\t')[4]).toBe('one-way');
    },
    CASE_MS,
  );

  it(
    'and the checkout, when no line names it: A took, B with a migration checked out by hand, and A again is one-way over B',
    () => {
      // The procedures before this script checked out and brought up by hand.
      const s = stage({ releases: [{ ...NEXT, ledger: '0002_a_column.sql' }], checkout: NEXT.tag });
      mkdirSync(dirname(s.deployLog), { recursive: true });
      writeFileSync(s.deployLog, `2026-09-27T10:00:00Z\t${RUNNING.tag}\t${s.commit[RUNNING.tag]}\ttook\treversible\n`);
      const r = deployAs(s, RUNNING);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/one-way/);
      expect(r.out).not.toMatch(/\breversible\b/);
      expect(r.out).toContain(`${NEXT.tag}: this checkout's HEAD`);
      expect(r.out).toContain('removes packages/ledger/migrations/0002_a_column.sql');
    },
    CASE_MS,
  );

  it(
    'with no deploy that took in the log, and the first that did not one-way over what ran before it, retrying it is one-way',
    () => {
      // A first deploy on live can fail a check: the exposure check, say,
      // before EXPOSURE_ALLOW in live's .env names every address published
      // on purpose. What ran before the first is in no line of the log.
      const s = stage({ releases: [{ ...NEXT, ledger: '0002_a_column.sql' }] });
      const b = deployAs(s, NEXT, { STUB_EXPOSURE_EXIT: '1' });
      expect(b.status, b.out).toBe(3);
      expect(b.out).toContain('packages/ledger/migrations/0002_a_column.sql');

      const r = deployAs(s, NEXT);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/one-way/);
      expect(r.out).not.toMatch(/\breversible\b/);
      expect(r.out).toMatch(/deploys\.log does not name it/);
      expect(logged(s)).toEqual([
        `${NEXT.tag} ${s.commit[NEXT.tag]} did-not-take one-way`,
        `${NEXT.tag} ${s.commit[NEXT.tag]} took one-way`,
      ]);
    },
    CASE_MS,
  );

  it(
    'with no deploy that took in the log, and the first that did not reversible over what ran before it, retrying it is reversible',
    () => {
      const s = stage({ releases: [NEXT] });
      expect(deployAs(s, NEXT, { STUB_EXPOSURE_EXIT: '1' }).status).toBe(3);
      const r = deployAs(s, NEXT);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/reversible/);
      expect(r.out).not.toMatch(/one-way/);
      expect(logged(s)).toEqual([
        `${NEXT.tag} ${s.commit[NEXT.tag]} did-not-take reversible`,
        `${NEXT.tag} ${s.commit[NEXT.tag]} took reversible`,
      ]);
    },
    CASE_MS,
  );

  it('compares the two chains and the two pins the repository has', () => {
    // Vacuity: a list naming a directory that is not there compares nothing,
    // and every deploy would come out reversible.
    const script = readFileSync(join(COMPOSE_DIR, SCRIPT), 'utf8');
    const chains = /^MIGRATION_CHAINS=\(([^)]*)\)$/m.exec(script)?.[1]?.trim().split(/\s+/) ?? [];
    expect(chains.sort()).toEqual(['packages/ledger/migrations', 'packages/managed/migrations']);
    for (const chain of chains) {
      expect(readdirSync(join(REPO_ROOT, chain)).filter((f) => f.endsWith('.sql')).length, chain).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// A dry run: every refusal, the verdict, and nothing moved
// ---------------------------------------------------------------------------

describe('a dry run refuses what the deploy refuses, says one-way or reversible, and moves nothing', () => {
  /** What a dry run must leave as it found it. */
  interface Before {
    head: string;
    tree: string;
    log: string | null;
    logDir: boolean;
    calls: number;
    sql: number;
  }
  const tree = (s: Stage): string => git(s.root, s.work, 'status', '--porcelain', '--untracked-files=all');
  const before = (s: Stage): Before => ({
    head: head(s),
    tree: tree(s),
    log: existsSync(s.deployLog) ? readFileSync(s.deployLog, 'utf8') : null,
    logDir: existsSync(dirname(s.deployLog)),
    calls: calls(s).length,
    sql: sqlSent(s).length,
  });
  function expectMovedNothing(s: Stage, was: Before, out: string): void {
    expect(head(s), `the checkout moved:\n${out}`).toBe(was.head);
    expect(tree(s), 'the working tree changed').toBe(was.tree);
    expect(existsSync(s.deployLog) ? readFileSync(s.deployLog, 'utf8') : null, 'the deploy log changed').toBe(was.log);
    expect(existsSync(dirname(s.deployLog)), "the deploy log's directory was made").toBe(was.logDir);
    const since = calls(s).slice(was.calls);
    for (const what of ['bootstrap', 'pnpm', 'curl', 'exposure-check']) {
      expect(
        since.filter((l) => l.startsWith(`${what} `)),
        `${what} ran during a dry run`,
      ).toEqual([]);
    }
    expect(sqlSent(s).slice(was.sql)).not.toMatch(/\b(UPDATE|INSERT|DELETE)\b/i);
    expect(out).not.toMatch(/checking out|the deploy took|the deploy did not take/);
  }
  const STOPPED = /dry run: stopped before the checkout\. Nothing was checked out, installed or deployed, nothing was built in the checkout/;

  it.each([[['--dry-run', NEXT.tag]], [[NEXT.tag, '--dry-run']]])(
    'on a tag that agrees, %j: every refusal passed, the verdict, a line that nothing moved, exit 0; the checkout, the tree and the log as they were, and no bring-up',
    (args) => {
      const s = stage({ releases: [NEXT] });
      const was = before(s);
      const r = run(s, args);
      expect(r.status, r.out).toBe(0);
      // It got as far as the real run does before the checkout.
      expect(r.out).toContain(`${NEXT.tag} is an annotated release tag on origin, at ${s.commit[NEXT.tag]}`);
      expect(r.out).toMatch(/the hold is on and nothing is in flight/);
      expect(sqlSent(s)).toMatch(/platform_pause/);
      // The verdict, compared with what runs, by the same function.
      expect(r.out).toContain(`${RUNNING.tag}: this checkout's HEAD`);
      expect(r.out).toContain(`dry run: a deploy of ${NEXT.tag} now would be reversible.`);
      expect(r.out).not.toMatch(/one-way/);
      expect(r.out).toMatch(STOPPED);
      expect(r.out).toContain('without --dry-run');
      expectMovedNothing(s, was, r.out);
      expect(existsSync(s.deployLog), 'a dry run made the deploy log').toBe(false);
      expect(called(s, 'bootstrap')).toEqual([]);
      expect(r.out).not.toContain(APP_HOST);
    },
    CASE_MS,
  );

  it(
    'after a deploy that took: compared with it from the log, and the log, the checkout and the bring-up count as they were',
    () => {
      const NEXT3 = { tag: 'v0.2.0-alpha.3', version: '0.2.0-alpha.3' };
      const s = stage({ releases: [NEXT, { ...NEXT3, managed: '0002_a_table.sql' }] });
      expect(run(s, [NEXT.tag]).status).toBe(0);
      expect(called(s, 'bootstrap')).toHaveLength(1);
      const was = before(s);
      expect(was.log).not.toBeNull();

      const r = run(s, ['--dry-run', NEXT3.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain(`${NEXT.tag}: the last deploy that took (deploys.log)`);
      expect(r.out).toContain(`over ${NEXT.tag}, ${NEXT3.tag}`);
      expect(r.out).toContain('adds packages/managed/migrations/0002_a_table.sql');
      expect(r.out).toContain(`dry run: a deploy of ${NEXT3.tag} now would be one-way.`);
      expect(r.out).toMatch(STOPPED);
      expectMovedNothing(s, was, r.out);
      expect(head(s)).toBe(s.commit[NEXT.tag]);
      expect(called(s, 'bootstrap')).toHaveLength(1);
    },
    CASE_MS,
  );

  type Setup = {
    releases?: Release[];
    dotEnv?: string;
    extra?: (s: Stage) => NodeJS.ProcessEnv;
    prep?: (s: Stage) => void;
    args?: string[];
  };
  const REFUSED: Array<[string, Setup, RegExp]> = [
    ['no open hold', { extra: () => ({ STUB_PSQL_ANSWER: 'yes|0|-1|0|-\n' }) }, /no hold is open/],
    ['a pass still in flight', { extra: () => ({ STUB_PSQL_ANSWER: 'yes|1|900|3|-\n' }) }, /3 pass\(es\) still in flight/],
    ['a hold under five minutes old', { extra: () => ({ STUB_PSQL_ANSWER: 'yes|1|60|0|-\n' }) }, /the hold began 1 minute\(s\) ago/],
    ['a database it cannot read', { extra: () => ({ STUB_PSQL_FAIL: '1' }) }, /could not read the hold/],
    ['a role row security would bind', { extra: () => ({ STUB_PSQL_ANSWER: 'no|1|900|0|-\n' }) }, /not a superuser/],
    ['a lightweight tag', { releases: [{ ...NEXT, lightweight: true }] }, /is a lightweight tag/],
    ['a tag not on origin', { releases: [{ ...NEXT, push: false }] }, /is not on origin/],
    [
      "a tag whose package.json says another version",
      { releases: [{ ...NEXT, version: '0.2.0-alpha.1' }] },
      /the root package\.json at v0\.2\.0-alpha\.2 says version '0\.2\.0-alpha\.1'/,
    ],
    [
      "a .env without live's marker",
      { dotEnv: LIVE_ENV.replace('STACK_KIND=production\n', '') },
      /does not carry STACK_KIND=production/,
    ],
    ['a working tree that is not clean', { prep: (s) => writeFileSync(join(s.work, 'stray.txt'), 'x\n') }, /the working tree is not clean/],
    ['COMPOSE_FILE in the shell', { extra: (s) => ({ COMPOSE_FILE: join(s.root, 'other.yml') }) }, /this shell has COMPOSE_FILE set/],
    ['a project Compose reports differently', { extra: () => ({ STUB_PROJECT: 'ownpace-managed' }) }, /docker compose reports the project 'ownpace-managed'/],
    [
      'a deploy log it cannot append to',
      { extra: (s) => ({ MANAGED_ENV_PERSIST_DIR: join(s.log, 'persist') }) },
      /deploys\.log cannot be appended to/,
    ],
    ['--with-demo', { args: ['--with-demo'] }, /refused: --with-demo/],
  ];

  it.each(REFUSED)(
    'still refused in a dry run: %s',
    (_label, setup, why) => {
      const s = stage({ releases: setup.releases ?? [NEXT], ...(setup.dotEnv ? { dotEnv: setup.dotEnv } : {}) });
      setup.prep?.(s);
      const was = before(s);
      const r = run(s, ['--dry-run', NEXT.tag, ...(setup.args ?? [])], setup.extra?.(s) ?? {});
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain('[deploy-live] refused: ');
      expect(r.out).toMatch(why);
      expect(r.out).not.toMatch(/would be (one-way|reversible)/);
      expect(r.out).not.toMatch(STOPPED);
      expectMovedNothing(s, was, r.out);
      expect(existsSync(s.deployLog), 'a refused dry run made the deploy log').toBe(false);
    },
    CASE_MS,
  );

  const VERDICTS: Array<[string, 'one-way' | 'reversible', Release, RegExp]> = [
    [
      'a tag that adds a migration to the shared chain',
      'one-way',
      { ...NEXT, ledger: '0002_a_column.sql' },
      /adds packages\/ledger\/migrations\/0002_a_column\.sql/,
    ],
    [
      'a tag that adds a migration to the managed chain',
      'one-way',
      { ...NEXT, managed: '0002_a_table.sql' },
      /adds packages\/managed\/migrations\/0002_a_table\.sql/,
    ],
    [
      'a tag that adds no migration and moves no pin',
      'reversible',
      NEXT,
      /over each of those, v0\.2\.0-alpha\.2 adds, changes or removes no migration file/,
    ],
  ];

  const WAY_BACK =
    "The copy this script takes right before its checkout, or the one it keeps while the update before this one is not proven (copy-before-update.sh says which, below), is the only other, until that copy's day 6.";

  it.each(VERDICTS)(
    '%s: the dry run says %s, and the deploy after it logs the same',
    (_label, verdict, release, names) => {
      const s = stage({ releases: [release] });
      const was = before(s);
      const dry = run(s, ['--dry-run', NEXT.tag]);
      expect(dry.status, dry.out).toBe(0);
      expect(dry.out).toContain(`dry run: a deploy of ${NEXT.tag} now would be ${verdict}.`);
      expect(dry.out).not.toMatch(verdict === 'one-way' ? /\breversible\b/ : /one-way/);
      expect(dry.out).toMatch(names);
      // The copy that is the way back is the one the deploy takes, or the one
      // it keeps while the update before this one is not proven (2026-12-25:
      // live's deploy of alpha.46 kept the copy taken before alpha.45). Said
      // before the take is asked, which says which, and after it in a dry run.
      const TAKE = 'the copy before the update: copy-before-update.sh take';
      if (verdict === 'one-way') {
        expect(dry.out).toContain(
          "the way back is forward, or the copy the deploy takes right before its checkout, or keeps while the update before this one is not proven (above), until that copy's day 6",
        );
        expect(dry.out).toContain(WAY_BACK);
        expect(dry.out.indexOf(WAY_BACK)).toBeLessThan(dry.out.indexOf(TAKE));
        expect(dry.out.indexOf(TAKE)).toBeLessThan(dry.out.indexOf('the way back is forward, or the copy the deploy takes'));
      } else {
        expect(dry.out).not.toMatch(/the way back is forward/);
        expect(dry.out).not.toContain('is the only other');
      }
      expect(dry.out).toMatch(STOPPED);
      expectMovedNothing(s, was, dry.out);

      // The deploy it stood in for comes to the same verdict.
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      if (verdict === 'one-way') {
        expect(r.out).toContain(WAY_BACK);
        expect(r.out.indexOf(WAY_BACK)).toBeLessThan(r.out.indexOf(TAKE));
      } else {
        expect(r.out).not.toContain('is the only other');
      }
      expect(deployLines(s)).toHaveLength(1);
      expect(deployLines(s)[0]!.split('\t')[4]).toBe(verdict);
    },
    CASE_MS,
  );
});

// ---------------------------------------------------------------------------
// The copy before the update (workplan 0139, rec-copies (a); 0132 T6 step 4)
// ---------------------------------------------------------------------------

describe('a copy is made before the update: copy-before-update.sh, right before the checkout (0139, rec-copies (a))', () => {
  const copies = (s: Stage): string[] => called(s, 'copy-before-update');

  it(
    'a deploy takes it at the running release, after the hold and the drain were read, before the install and the bring-up',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(copies(s)).toEqual([`copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`]);
      const order = calls(s).map((l) => l.split(' ')[0]);
      const at = order.indexOf('copy-before-update');
      expect(order.indexOf('psql'), 'the copy came before the hold and the drain were read').toBeLessThan(at);
      expect(order.indexOf('psql')).toBeGreaterThan(-1);
      expect(at, 'the copy came after the install').toBeLessThan(order.indexOf('pnpm'));
      expect(at, 'the copy came after the bring-up').toBeLessThan(order.indexOf('bootstrap'));
    },
    CASE_MS,
  );

  it(
    "a tag that moves the Trigger.dev pin, from a release that has the plane: one-way, and still no --trigger (alpha.18 copies no task runner's database)",
    () => {
      const s = stage({ runningYml: withPlane, releases: [{ ...NEXT, trigger: 'v4.9.99' }] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/moves the Trigger\.dev pin in managed\.yml: v4\.8\.8 -> v4\.9\.99/);
      expect(copies(s)).toEqual([`copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`]);
      expect(r.out).not.toMatch(/--trigger/);
    },
    CASE_MS,
  );

  it.each([
    ['a migration', { ...NEXT, ledger: '0002_a_column.sql' }],
    ["the identity provider's pin", { ...NEXT, zitadel: 'v4.99.0' }],
  ] as const)(
    'a tag that moves %s: the copy, and no --trigger',
    (_label, release) => {
      const s = stage({ releases: [release] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(copies(s)).toEqual([`copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`]);
    },
    CASE_MS,
  );

  it(
    'a retry after a first deploy that did not take, one-way over what ran before it: one-way, and no --trigger',
    () => {
      const s = stage({ releases: [{ ...NEXT, ledger: '0002_a_column.sql' }] });
      const first = run(s, [NEXT.tag], { STUB_EXPOSURE_EXIT: '1' });
      expect(first.status, first.out).toBe(3);
      const retry = run(s, [NEXT.tag]);
      expect(retry.status, retry.out).toBe(0);
      expect(copies(s)).toEqual([
        `copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`,
        `copy-before-update take ${NEXT.tag} head=${s.commit[NEXT.tag]}`,
      ]);
    },
    CASE_MS,
  );

  it(
    'a deploys.log naming a commit this clone does not have: cannot be compared, so one-way, and no --trigger',
    () => {
      const s = stage({ releases: [NEXT] });
      mkdirSync(dirname(s.deployLog), { recursive: true });
      writeFileSync(s.deployLog, `2026-09-27T10:00:00Z\t${RUNNING.tag}\t${'c0ffee'.padEnd(40, '0')}\ttook\treversible\n`);
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/cannot be compared with it: c0ffee0+ is not in this clone/);
      expect(copies(s)).toEqual([`copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`]);
    },
    CASE_MS,
  );

  it(
    'the last deploy that took ran another Trigger.dev pin than HEAD: every base is compared, not only HEAD',
    () => {
      const OTHER = { tag: 'v0.2.0-alpha.3', version: '0.2.0-alpha.3' };
      const s = stage({ runningYml: withPlane, releases: [NEXT, { ...OTHER, trigger: 'v4.9.99' }] });
      mkdirSync(dirname(s.deployLog), { recursive: true });
      writeFileSync(s.deployLog, `2026-09-27T10:00:00Z\t${OTHER.tag}\t${s.commit[OTHER.tag]}\ttook\tone-way\n`);
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/moves the Trigger\.dev pin in managed\.yml: v4\.9\.99 -> v4\.8\.8/);
      expect(copies(s)).toEqual([`copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`]);
    },
    CASE_MS,
  );

  // THE PIN IS THE VERSION, NOT THE IMAGE LINE (0146 T16). What migrated
  // triggerdb was the Trigger.dev version; the build here changed no schema.
  // Read between two releases that both have the plane (alpha.16, alpha.17).
  it(
    'a change to the Trigger.dev builds alone, the version kept: reversible',
    () => {
      const s = stage({ runningYml: withPlane, releases: [{ ...NEXT, triggerBuild: true }] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/reversible/);
      expect(r.out).not.toMatch(/one-way/);
      expect(copies(s)).toEqual([`copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`]);
    },
    CASE_MS,
  );

  it(
    "ghcr's images replaced by the builds at the same version: reversible",
    () => {
      const s = stage({ runningGhcrTrigger: true, releases: [{ ...NEXT, builtTrigger: true }] });
      expect(git(s.root, s.work, 'show', `${RUNNING.tag}:deploy/compose/managed.yml`)).toContain(
        'image: ghcr.io/triggerdotdev/trigger.dev:${TRIGGER_IMAGE_TAG:-',
      );
      expect(git(s.root, s.work, 'show', `${NEXT.tag}:deploy/compose/managed.yml`)).toContain('image: localhost/trigger.dev:${TRIGGER_IMAGE_TAG:-');
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/reversible/);
      expect(r.out).not.toMatch(/one-way/);
      expect(copies(s)).toEqual([`copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`]);
    },
    CASE_MS,
  );

  it(
    "ghcr's images replaced by the builds at a new version: one-way, and no --trigger",
    () => {
      const s = stage({ runningGhcrTrigger: true, releases: [{ ...NEXT, builtTrigger: true, trigger: 'v4.9.99' }] });
      expect(git(s.root, s.work, 'show', `${NEXT.tag}:deploy/compose/managed.yml`)).toContain('image: localhost/trigger.dev:${TRIGGER_IMAGE_TAG:-v4.9.99}-');
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/one-way/);
      expect(r.out).toMatch(/moves the Trigger\.dev pin in managed\.yml: v[0-9.]+ -> v4\.9\.99/);
      expect(copies(s)).toEqual([`copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`]);
    },
    CASE_MS,
  );

  it(
    "a tag that keeps ClickHouse's line and names no Trigger.dev image: its pin cannot be read, so one-way",
    () => {
      const s = stage({ runningYml: withPlane, releases: [{ ...NEXT, noTriggerPin: true }] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/cannot be compared with it on the Trigger\.dev pin: managed\.yml at one of the two has no image line naming it/);
      expect(r.out).toMatch(/one-way/);
      expect(copies(s)).toEqual([`copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`]);
    },
    CASE_MS,
  );

  it(
    'a copy that cannot be taken refuses the deploy: nothing moved, not logged',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_COPY_FAIL: 'the copy of an update that is proven is still there' });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain('[deploy-live] refused: ');
      expect(r.out).toContain('the copy of an update that is proven is still there');
      expect(r.out).toContain('The checkout and the stack are as they were.');
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it(
    'a refusal before it takes no copy',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PSQL_ANSWER: 'yes|0|-1|0|-\n' });
      expect(r.status, r.out).toBe(1);
      expect(copies(s)).toEqual([]);
    },
    CASE_MS,
  );

  it(
    'a dry run asks the same question and takes nothing: take --dry-run, and its refusal is the dry run\'s',
    () => {
      const s = stage({ runningYml: withPlane, releases: [{ ...NEXT, trigger: 'v4.9.99' }] });
      const dry = run(s, ['--dry-run', NEXT.tag]);
      expect(dry.status, dry.out).toBe(0);
      expect(copies(s)).toEqual([`copy-before-update take --dry-run ${NEXT.tag} head=${s.commit[RUNNING.tag]}`]);

      const refused = stage({ releases: [NEXT] });
      const r = run(refused, ['--dry-run', NEXT.tag], { STUB_COPY_FAIL: 'a proven copy is still there' });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain('[deploy-live] refused: ');
      expect(existsSync(refused.deployLog)).toBe(false);
    },
    CASE_MS,
  );

  it(
    'the deploy that took says how the copy goes: a pass on demand, deleted once proven by the box checks or the owner, rolled back from by day 6',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      const after = r.out.slice(r.out.indexOf('the deploy took'));
      expect(after).toContain('./deploy/compose/copy-before-update.sh delete');
      expect(after).toMatch(/day 6/);
      expect(after).toContain('./deploy/compose/live-pass-check.sh');
      expect(after).toContain('delete-if-proven');
    },
    CASE_MS,
  );

  it(
    'a deploy that did not take keeps the copy, and says so',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_EXPOSURE_EXIT: '1' });
      expect(r.status, r.out).toBe(3);
      expect(r.out.slice(r.out.indexOf('the deploy did not take'))).toMatch(/copy before this update .*kept/);
    },
    CASE_MS,
  );
});

// ---------------------------------------------------------------------------
// The database read, against the real schema
// ---------------------------------------------------------------------------

describe('the hold and the drain, read from a database with both chains applied', () => {
  let dataDir = '';
  const TENANT = 'd0000000-0000-4000-8000-000000000001';

  const withDb = async (fn: (db: PgliteLike) => Promise<void>) => {
    const db = new PGlite(dataDir, { extensions: { pgcrypto } });
    try {
      await fn(db);
    } finally {
      await db.close();
    }
  };

  /** The database as each case needs it: every hold and every run replaced. */
  const setState = (sql: string) =>
    withDb(async (db) => {
      await db.exec(`DELETE FROM run; DELETE FROM platform_pause; ${sql}`);
    });
  const HOLD_TEN_MINUTES = `
    INSERT INTO platform_pause (started_at, message, started_by)
      VALUES (now() - interval '10 minutes', 'We werken het platform bij.', 'owner-subject');`;

  beforeAll(async () => {
    dataDir = join(tempDir('deploy-live-db-'), 'pg');
    const driver = pgliteDriver({ dataDir, engine: POSTGRESQL_18 });
    await runMigrations({ driver, logger: () => {} });
    await runManagedMigrations({ driver, logger: () => {} });
    await driver.end();
    await withDb(async (db) => {
      await db.exec(`INSERT INTO tenant (id, name) VALUES ('${TENANT}', 'A tester');`);
    });
  }, PGLITE_CASE_MS);

  it(
    'no hold: refused',
    async () => {
      await setState('');
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PGLITE: dataDir });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/no hold is open/);
      expectNothingChanged(s, r.out, 'reads');
    },
    PGLITE_CASE_MS,
  );

  // Rows accumulate (managed migration 0023, "A log, not a switch"): after the
  // first hold is lifted, the table is never empty again.
  const LIFTED_TWO_HOURS_AGO = `
    INSERT INTO platform_pause (started_at, ended_at, message, started_by, ended_by)
      VALUES (now() - interval '3 hours', now() - interval '2 hours', 'We werkten het platform bij.',
              'owner-subject', 'owner-subject');`;

  it(
    'only a hold that was lifted: refused, as no hold at all',
    async () => {
      await setState(LIFTED_TWO_HOURS_AGO);
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PGLITE: dataDir });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/no hold is open/);
      expectNothingChanged(s, r.out, 'reads');
    },
    PGLITE_CASE_MS,
  );

  it(
    'a hold lifted long ago and one opened two minutes ago: refused on the open one, as too new',
    async () => {
      // The state live is in before most deploys. It does not pin the age's
      // own `ended_at IS NULL`: while a hold is open, the partial unique index
      // (0023) means every lifted one began before it, so the newest
      // `started_at` of all rows is the open one's either way.
      await setState(`${LIFTED_TWO_HOURS_AGO}
        INSERT INTO platform_pause (started_at, message, started_by)
          VALUES (now() - interval '2 minutes', 'We werken het platform bij.', 'owner-subject');`);
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PGLITE: dataDir });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/the hold began 2 minute\(s\) ago/);
      expectNothingChanged(s, r.out, 'reads');
    },
    PGLITE_CASE_MS,
  );

  it(
    'a hold ten minutes old and a pass that started five minutes ago: refused',
    async () => {
      await setState(`${HOLD_TEN_MINUTES}
        INSERT INTO run (tenant_id, kind, status, started_at)
          VALUES ('${TENANT}', 'incremental', 'running', now() - interval '5 minutes');`);
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PGLITE: dataDir });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toMatch(/1 pass\(es\) still in flight/);
      expectNothingChanged(s, r.out, 'reads');
    },
    PGLITE_CASE_MS,
  );

  it(
    "a `running` row older than the tick's window is a pass that died, and is not waited for",
    async () => {
      await setState(`${HOLD_TEN_MINUTES}
        INSERT INTO run (tenant_id, kind, status, started_at)
          VALUES ('${TENANT}', 'incremental', 'running', now() - interval '3 hours'),
                 ('${TENANT}', 'incremental', 'succeeded', now() - interval '5 minutes');`);
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PGLITE: dataDir });
      expect(r.status, r.out).toBe(0);
      expect(head(s)).toBe(s.commit[NEXT.tag]);
      // And the hold is still open in the database afterwards.
      await withDb(async (db) => {
        const res = (await db.exec(`SELECT count(*)::int AS n FROM platform_pause WHERE ended_at IS NULL`)) as Array<{
          rows: Array<{ n: number }>;
        }>;
        expect(res[0]!.rows[0]!.n).toBe(1);
      });
    },
    PGLITE_CASE_MS,
  );

  it(
    "pg-boss's queue (workplan 0167 T7): a job waiting outside the schedule queues is refused; the tick's own minute is not waited for, nor a job that waits for its time",
    async () => {
      // pg-boss's two tables as far as the drain reads them: a job's queue
      // name and state and when it may start, and the queues that have a schedule.
      await setState(HOLD_TEN_MINUTES);
      await withDb(async (db) => {
        await db.exec(`
          CREATE SCHEMA IF NOT EXISTS pgboss;
          CREATE TABLE pgboss.job (id uuid NOT NULL DEFAULT gen_random_uuid(), name text NOT NULL, state text NOT NULL, start_after timestamptz NOT NULL DEFAULT now());
          CREATE TABLE pgboss.schedule (name text NOT NULL, key text NOT NULL DEFAULT '', PRIMARY KEY (name, key));
          INSERT INTO pgboss.schedule (name) VALUES ('managed-sync-tick'), ('retention');
          INSERT INTO pgboss.job (name, state) VALUES
            ('managed-sync-tick', 'created'), ('managed-sync-tick', 'active'), ('retention', 'retry'),
            ('run-delta-sync', 'completed'), ('run-delta-sync', 'failed'), ('run-delta-sync', 'cancelled'),
            -- pg-boss's timekeeper's own queue: a send-it job every minute, hold or not.
            ('__pgboss__send-it', 'created'), ('__pgboss__send-it', 'active');
          -- A read-back under the hold: its next part, put back for five minutes every
          -- time it comes up. Counted, the deploy waited for ever (2026-12-23).
          INSERT INTO pgboss.job (name, state, start_after) VALUES ('run-confirmation', 'created', now() + interval '5 minutes');`);
      });
      try {
        const quiet = stage({ releases: [NEXT] });
        const took = run(quiet, [NEXT.tag], { STUB_PGLITE: dataDir });
        expect(took.status, took.out).toBe(0);
        expect(took.out).toMatch(/the hold is on and nothing is in flight\n\[deploy-live\] {3}in the ledger, and in pg-boss's queues outside the schedule queues/);
        await withDb(async (db) => {
          // Still counted: a job whose time has come, and an attempt that failed
          // and is tried again in a few seconds, whenever that is.
          await db.exec(`INSERT INTO pgboss.job (name, state) VALUES ('run-delta-sync', 'retry'), ('purge-closed', 'created');
            INSERT INTO pgboss.job (name, state, start_after) VALUES
              ('run-confirmation', 'created', now() - interval '1 second'), ('run-discovery', 'retry', now() + interval '10 minutes');`);
        });
        const s = stage({ releases: [NEXT] });
        const r = run(s, [NEXT.tag], { STUB_PGLITE: dataDir });
        expect(r.status, r.out).toBe(1);
        expect(r.out).toMatch(/refused: 4 pg-boss job\(s\) still created, retrying or active outside the schedule queues/);
        // The query it names to look for oneself finds the same four, and the schedules'.
        const hint = /They are counted in the schema pgboss: (SELECT .*;)/.exec(r.out)?.[1];
        expect(hint, r.out).toBeDefined();
        await withDb(async (db) => {
          const res = (await db.exec(hint!)) as unknown as Array<{ rows: Array<{ name: string; state: string; count: unknown }> }>;
          expect(res[0]!.rows.map((row) => `${row.name} ${row.state} ${row.count}`).filter((l) => !/^(?:managed-sync-tick|retention|__pgboss__)/.test(l)).sort()).toEqual([
            'purge-closed created 1', 'run-confirmation created 1', 'run-delta-sync retry 1', 'run-discovery retry 1',
          ]);
        });
        expectNothingChanged(s, r.out, 'reads');
      } finally {
        await withDb(async (db) => {
          await db.exec('DROP SCHEMA pgboss CASCADE');
        });
      }
    },
    PGLITE_CASE_MS,
  );

  it(
    "an empty schema pgboss, as the bring-up makes it before the worker's first start, reads as no pg-boss yet",
    async () => {
      await setState(HOLD_TEN_MINUTES);
      await withDb(async (db) => {
        await db.exec('CREATE SCHEMA IF NOT EXISTS pgboss');
      });
      try {
        const s = stage({ releases: [NEXT] });
        const r = run(s, [NEXT.tag], { STUB_PGLITE: dataDir });
        expect(r.status, r.out).toBe(0);
        expect(r.out).toMatch(/nothing is in flight\n\[deploy-live\] {3}\(the schema pgboss holds no pg-boss queue yet\)/);
      } finally {
        await withDb(async (db) => {
          await db.exec('DROP SCHEMA pgboss CASCADE');
        });
      }
    },
    PGLITE_CASE_MS,
  );

  it(
    'counts a pass in flight with the same window the tick uses',
    async () => {
      // Importing the tick opens a Pool; it is never used here.
      process.env.SYSTEM_DATABASE_URL ??= 'postgres://unused:unused@127.0.0.1:5432/none';
      // And the pass it triggers, run-delta-sync, opens its pools at import
      // through openTaskPools, which refuses without APP_DATABASE_URL (0138 T1).
      process.env.APP_DATABASE_URL ??= 'postgres://unused:unused@tick.test.invalid/none';
      const { STALE_RUN_AFTER_MS } = await import('../apps/worker/src/jobs/managed-sync-tick.ts');
      const script = readFileSync(join(COMPOSE_DIR, SCRIPT), 'utf8');
      const seconds = Number(/^STALE_RUN_AFTER_SECONDS=(\d+)$/m.exec(script)?.[1]);
      expect(seconds * 1000).toBe(STALE_RUN_AFTER_MS);
    },
    PGLITE_CASE_MS,
  );
});

// ---------------------------------------------------------------------------
// The site: www.ownpace.eu, from the tag (workplan 0139 T10, with 0132 T6)
// ---------------------------------------------------------------------------

describe("the site, www.ownpace.eu: built from the tag and served as ownpace-live-www, only when live's .env switches it on (0139 T10)", () => {
  const esc = (x: string): string => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /** Every call the stubs recorded that is about the site. */
  const siteCalls = (s: Stage): string[] =>
    calls(s).filter(
      (l) =>
        l.startsWith('site-build ') ||
        (/^docker (ps|inspect)\b/.test(l) && !l.includes('name=^ownpace-live-worker$')) ||
        l.includes(`-p ${SITE_PROJECT}`) ||
        l.startsWith('curl http://127.0.0.1'),
    );
  /** The site's own build in the checkout, not the test build in a directory of its own. */
  const buildsInCheckout = (s: Stage): string[] =>
    called(s, 'site-build').filter((l) => l.endsWith(`here=${join(s.work, 'site')}`));
  const broughtUp = (s: Stage): string[] => calls(s).filter((l) => l.includes(`-p ${SITE_PROJECT}`));
  const upLine = (s: Stage): string =>
    `docker compose -p ${SITE_PROJECT} -f ${join(s.compose, 'www.yml')} --env-file ${join(s.compose, '.env')} up -d --force-recreate`;
  /** An answer from the site on loopback, in place of what its site/dist holds. */
  const siteAnswer = (s: Stage, path: string, code: number, body: string): void => {
    const name = `site_${path.replace(/^\//, '').replace(/\//g, '_')}`;
    writeFileSync(join(s.http, `${name}.code`), String(code));
    writeFileSync(join(s.http, `${name}.body`), body);
  };
  const LIVE_WWW = /^docker ps -a --filter label=com\.docker\.compose\.project=ownpace-live --filter label=com\.docker\.compose\.service=www\b/;

  it.each([
    ['no WWW_LIVE at all', LIVE_ENV],
    ['WWW_LIVE=false', `${LIVE_ENV}WWW_LIVE=false\nWWW_PORT=${SITE_PORT}\nWWW_BIND=${SITE_BIND}\n`],
  ])(
    'switched off (%s): nothing about the site runs, and a tag with placeholders still deploys',
    (_label, dotEnv) => {
      const s = stage({ releases: [{ ...NEXT, siteDrafts: 22 }], dotEnv });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/the deploy took/);
      expect(siteCalls(s), 'the site was built, asked about or brought up').toEqual([]);
      expect(r.out).not.toMatch(/ownpace-live-www|WWW_|unfilled placeholder/);
      expect(existsSync(join(s.work, 'site', 'dist')), 'the site was built').toBe(false);
    },
    CASE_MS,
  );

  type SiteSetup = { dotEnv?: string; release?: Partial<Release>; extra?: NodeJS.ProcessEnv };
  const REFUSED: Array<[string, SiteSetup, RegExp]> = [
    ['no WWW_PORT', { dotEnv: SITE_ENV.replace(`WWW_PORT=${SITE_PORT}\n`, '') }, /WWW_PORT is not set/],
    ['no WWW_BIND', { dotEnv: SITE_ENV.replace(`WWW_BIND=${SITE_BIND}\n`, '') }, /WWW_BIND is not set/],
    ['a WWW_PORT that is not a port number', { dotEnv: SITE_ENV.replace(`WWW_PORT=${SITE_PORT}`, 'WWW_PORT=20x25') }, /WWW_PORT .*not one port number/],
    // Five digits, as the pattern allows, and one past the last port there is.
    ['a WWW_PORT above 65535', { dotEnv: SITE_ENV.replace(`WWW_PORT=${SITE_PORT}`, `WWW_PORT=${PORT_PAST_THE_LAST}`) }, /WWW_PORT .*not one port number \(1 to 65535\)/],
    ['a switch that is neither true nor false', { dotEnv: SITE_ENV.replace('WWW_LIVE=true', 'WWW_LIVE=yes') }, /WWW_LIVE .*neither true nor false/],
    [
      "a www service in live's project (option 4)",
      { extra: { STUB_WWW_IN: 'ownpace-live:ownpace-live' } },
      /a container of ownpace-live has the compose service www: ownpace-live\b/,
    ],
    ['docker that cannot be asked', { extra: { STUB_DOCKER_PS_FAIL: '1' } }, /docker could not be asked/],
    ['a tag whose texts still have placeholders, naming the count', { release: { siteDrafts: 22 } }, /22 unfilled placeholder\(s\)/],
    [
      "a tag whose --public build refuses for another reason, though its --check counts 0: the full build's verdict, not the count's",
      { release: { siteRefuses: '--public makes this site indexable, and 4 legal page(s) say on their version line that they are a draft' } },
      /no unfilled placeholder, and its --public build refused it all the same[\s\S]*4 legal page\(s\) say on their version line that they are a draft|4 legal page\(s\) say on their version line that they are a draft[\s\S]*no unfilled placeholder, and its --public build refused it all the same/,
    ],
    [
      // A legal page marked draft, as a --public --check from 0139 T2 on refuses it: the build's
      // words, then the refusal, and a way on that lets the app deploy without the site.
      'a tag whose --public --check refuses by itself, with its words and a way on: WWW_LIVE=false deploys the app alone',
      { release: { siteCheckRefuses: '--public makes this site indexable, and 4 legal page(s) say on their version line that they are a draft' } },
      /4 legal page\(s\) say on their version line that they are a draft[\s\S]*did not build with --public --check \(its last words above\)\.\n {2}Fix what it names on main[^\n]*or set WWW_LIVE=false to deploy the app alone\./,
    ],
    ['a tag with no site', { release: { noSite: true } }, /site\/build\.mjs/],
    ["a tag whose www.yml gives the site's container a fixed name (before #1275)", { release: { fixedSiteName: true } }, /container_name/],
  ];

  it.each(REFUSED.flatMap(([label, setup, why]) => [[label, 'deploy', setup, why] as const, [label, 'dry run', setup, why] as const]))(
    'refused before the checkout: %s (%s)',
    (_label, mode, setup, why) => {
      const s = stage({ releases: [{ ...NEXT, ...setup.release }], dotEnv: setup.dotEnv ?? SITE_ENV });
      const r = run(s, mode === 'dry run' ? ['--dry-run', NEXT.tag] : [NEXT.tag], setup.extra ?? {});
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain('[deploy-live] refused: ');
      expect(r.out).toMatch(why);
      expect(r.out).not.toMatch(/would be (one-way|reversible)/);
      expectNothingChanged(s, r.out, 'reads');
      expect(buildsInCheckout(s), 'the site was built in the checkout').toEqual([]);
      expect(broughtUp(s), 'the site was brought up').toEqual([]);
      // A refusal names the key, never the value. The commit ids it prints are taken out first,
      // since a fresh one can hold a value's digits (withoutObjectIds).
      const printed = withoutObjectIds(r.out);
      expect(printed).not.toContain(SITE_BIND);
      expect(printed).not.toContain(SITE_PORT);
      expect(printed).not.toContain('20x25');
      expect(printed).not.toContain(PORT_PAST_THE_LAST);
    },
    CASE_MS,
  );

  it('a commit id that holds the digits of a value never to be printed is not that value printed; the value itself still is', () => {
    // The tag's commit main's CI printed on 2026-11-21.
    const id = '14c871106ed766553629fba425afb20fec17a71d';
    expect(id).toContain(PORT_PAST_THE_LAST);
    expect(withoutObjectIds(`v0.2.0-alpha.2 is an annotated release tag on origin, at ${id}, version 0.2.0-alpha.2`)).not.toContain(PORT_PAST_THE_LAST);
    // A short id is seven hex digits or more, and goes too.
    expect(withoutObjectIds('its short id 7665536')).not.toContain(PORT_PAST_THE_LAST);
    expect(withoutObjectIds(`WWW_PORT=${PORT_PAST_THE_LAST} is not one port number`)).toContain(PORT_PAST_THE_LAST);
    expect(withoutObjectIds(`bound to ${SITE_BIND}:${SITE_PORT}`)).toContain(`${SITE_BIND}:${SITE_PORT}`);
  });

  it(
    "the real site at this commit: a tag that carries it is refused with the count the site's own --check gives, or else with what its own --public build refuses, or passes when that build does",
    () => {
      const env = { PATH: process.env.PATH ?? '', OWNPACE_APP_URL: PUBLIC_APP };
      const check = spawnSync(process.execPath, ['site/build.mjs', '--public', '--check'], { cwd: REPO_ROOT, encoding: 'utf8', env });
      const count = Number(/, (\d+) unfilled placeholder\(s\)$/m.exec(check.stdout)?.[1] ?? NaN);
      expect(Number.isInteger(count), `site/build.mjs --public --check printed no count:\n${check.stdout}${check.stderr}`).toBe(true);
      // With no count, the full --public build decides, which writes site/dist:
      // run it on a copy, never in this checkout.
      let refusal: string | undefined;
      if (check.status === 0 && count === 0) {
        const scratch = mkdtempSync(join(tmpdir(), 'real-site-public-'));
        try {
          cpSync(join(REPO_ROOT, 'site'), join(scratch, 'site'), {
            recursive: true,
            filter: (src) => !/[\\/]site[\\/]dist(?:[\\/]|$)/.test(src),
          });
          copyFileSync(join(REPO_ROOT, 'package.json'), join(scratch, 'package.json'));
          const full = spawnSync(process.execPath, ['site/build.mjs', '--public'], { cwd: scratch, encoding: 'utf8', env });
          if (full.status !== 0) refusal = /^Error: (.+)$/m.exec(full.stderr)?.[1] ?? `exit ${full.status}`;
        } finally {
          rmSync(scratch, { recursive: true, force: true });
        }
      }
      const s = stage({ releases: [{ ...NEXT, realSite: true }], dotEnv: SITE_ENV });
      const r = run(s, ['--dry-run', NEXT.tag]);
      if (check.status !== 0) {
        // --check under --public refuses by itself: so does the dry run, with a way on.
        expect(r.status, r.out).toBe(1);
        expect(r.out).toContain('did not build with --public --check');
        expect(r.out).toContain('or set WWW_LIVE=false to deploy the app alone.');
      } else if (count > 0) {
        expect(r.status, r.out).toBe(1);
        expect(r.out).toContain(`has ${count} unfilled placeholder(s)`);
      } else if (refusal !== undefined) {
        expect(r.status, r.out).toBe(1);
        expect(r.out).toContain('its --public build refused it all the same');
        expect(r.out).toContain(refusal);
      } else {
        expect(r.status, r.out).toBe(0);
        expect(r.out).toContain('0 unfilled placeholder(s), and a --public build that passed');
      }
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it(
    "switched on: the tag's site test-built before the checkout, then built in the checkout after the bring-up, brought up as ownpace-live-www with live's .env, found healthy and asked, all before the exposure check",
    () => {
      const s = stage({ releases: [NEXT], dotEnv: SITE_ENV });
      // A status address a shell exported for another site does not reach this build,
      // and neither does a stage, a scope class or a country: live's .env says none
      // here (0144 T1, 0176 D16 (a)).
      const r = run(s, [NEXT.tag], {
        OWNPACE_STATUS_URL: 'https://status.ota.ownpace.eu',
        OWNPACE_STAGE: 'alpha',
        GOOGLE_ACCOUNT_SCOPE_CLASS: 'restricted',
        OWNPACE_COUNTRY: 'FR',
      });
      expect(r.status, r.out).toBe(0);
      const tagCommit = s.commit[NEXT.tag]!;
      const log = calls(s);
      const at = (line: string | RegExp, what: string): number => {
        const i = log.findIndex((l) => (typeof line === 'string' ? l === line : line.test(l)));
        expect(i, `${what} is not in the calls:\n${log.join('\n')}`).toBeGreaterThanOrEqual(0);
        return i;
      };

      // Before the checkout: the tag's own site, from git's objects, in a
      // directory of its own that is gone afterwards: --check for the count,
      // then the full --public build the deploy runs after the checkout.
      const builds = called(s, 'site-build');
      expect(builds, log.join('\n')).toHaveLength(3);
      const pre = new RegExp(`^site-build --public --check app=${esc(PUBLIC_APP)} sha=${tagCommit} status=- stage= scope= country= here=(.+)$`).exec(builds[0]!);
      expect(pre, builds[0]).not.toBeNull();
      expect(pre![1]).not.toBe(join(s.work, 'site'));
      expect(builds[1]).toBe(`site-build --public app=${PUBLIC_APP} sha=${tagCommit} status=- stage= scope= country= here=${pre![1]}`);
      expect(existsSync(dirname(pre![1]!)), 'the test build left its directory behind').toBe(false);
      // After the bring-up: the build in the checkout, stamped with the tag's commit.
      expect(builds[2]).toBe(`site-build --public app=${PUBLIC_APP} sha=${tagCommit} status=- stage= scope= country= here=${join(s.work, 'site')}`);

      const preBuild = at(builds[1]!, 'the full test build');
      const liveWww = at(LIVE_WWW, "the question whether live's project holds a www service");
      const bootstrap = at(/^bootstrap /, 'the bring-up');
      const build = at(builds[2]!, 'the build');
      const up = at(upLine(s), "the site's up, with -p ownpace-live-www and live's .env");
      const healthy = at(new RegExp(`^docker inspect .*${SITE_ID}$`), "the site's health");
      const home = at(`curl http://127.0.0.1:${SITE_PORT}/`, 'the home page on loopback');
      const robots = at(`curl http://127.0.0.1:${SITE_PORT}/robots.txt`, 'robots.txt on loopback');
      const exposure = at(/^exposure-check /, 'the exposure check');
      expect(Math.max(preBuild, liveWww)).toBeLessThan(bootstrap);
      expect(bootstrap).toBeLessThan(build);
      expect(build).toBeLessThan(up);
      expect(up).toBeLessThan(healthy);
      expect(healthy).toBeLessThan(home);
      expect(Math.max(home, robots)).toBeLessThan(exposure);
      // The only thing it ever brings up itself is the site, under its own project.
      expect(log.filter((l) => /^docker compose .* up\b/.test(l))).toEqual([upLine(s)]);

      expect(r.out).toMatch(/the deploy took/);
      expect(r.out).toContain(SITE_PROJECT);
      expect(deployLines(s).map((l) => l.split('\t')[3])).toEqual(['took']);
      // site/dist is ignored, so the next deploy's clean-tree refusal is not tripped.
      expect(r.out).not.toMatch(/NOTE: the deploy left the working tree changed/);
      // Compose's own words went through the address filter.
      expect(r.out).toContain('<WWW_BIND>');
      expect(r.out).not.toContain(SITE_BIND);
      expect(r.out).not.toContain(APP_HOST);
    },
    CASE_MS,
  );

  it(
    "live's .env decides whether the site is built for the alpha: its OWNPACE_STAGE reaches all three builds, so the tester guide is on the site while live runs the alpha (0144 T1)",
    () => {
      const s = stage({ releases: [NEXT], dotEnv: `${SITE_ENV}OWNPACE_STAGE=alpha\n` });
      // A shell that exported something else does not decide it either.
      const r = run(s, [NEXT.tag], { OWNPACE_STAGE: 'beta' });
      expect(r.status, r.out).toBe(0);
      const builds = called(s, 'site-build');
      expect(builds, calls(s).join('\n')).toHaveLength(3);
      for (const line of builds) expect(line, 'a site build without the stage live runs').toMatch(/ stage=alpha scope=/);
    },
    CASE_MS,
  );

  it(
    "live's .env decides how many Google sign-ins the site says: its GOOGLE_ACCOUNT_SCOPE_CLASS reaches all three builds, so Leaving Google says one where live's app asks once (the owner, 2026-10-18)",
    () => {
      const s = stage({ releases: [NEXT], dotEnv: `${SITE_ENV}GOOGLE_ACCOUNT_SCOPE_CLASS=restricted\n` });
      // A shell that exported something else does not decide it either.
      const r = run(s, [NEXT.tag], { GOOGLE_ACCOUNT_SCOPE_CLASS: 'sensitive' });
      expect(r.status, r.out).toBe(0);
      const builds = called(s, 'site-build');
      expect(builds, calls(s).join('\n')).toHaveLength(3);
      for (const line of builds) {
        expect(line, "a site build without the scope class live's .env declares").toMatch(/ scope=restricted country=/);
      }
    },
    CASE_MS,
  );

  it(
    "live's .env decides the country the site says the service runs in: its OWNPACE_COUNTRY reaches all three builds, as it reaches live's web build (0176 D16 (a))",
    () => {
      // An example code, not any stack's: what is held is that live's value arrives.
      const s = stage({ releases: [NEXT], dotEnv: `${SITE_ENV}OWNPACE_COUNTRY=BE\n` });
      // A shell that exported another does not decide it either.
      const r = run(s, [NEXT.tag], { OWNPACE_COUNTRY: 'FR' });
      expect(r.status, r.out).toBe(0);
      const builds = called(s, 'site-build');
      expect(builds, calls(s).join('\n')).toHaveLength(3);
      for (const line of builds) {
        expect(line, "a site build without the country live's .env sets").toMatch(/ country=BE here=/);
      }
    },
    CASE_MS,
  );

  it(
    'a dry run with the site on: the site checks and the test build pass and are said, then it stops; nothing built in the checkout, nothing brought up',
    () => {
      const s = stage({ releases: [NEXT], dotEnv: SITE_ENV });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain('0 unfilled placeholder(s)');
      expect(r.out).toContain(`dry run: a deploy of ${NEXT.tag} now would be reversible.`);
      // --check for the count, then the full --public build, both in a directory of their own.
      expect(called(s, 'site-build').map((l) => l.split(' app=')[0])).toEqual(['site-build --public --check', 'site-build --public']);
      expect(buildsInCheckout(s)).toEqual([]);
      expect(broughtUp(s)).toEqual([]);
      expect(existsSync(s.siteUp)).toBe(false);
      expect(existsSync(join(s.work, 'site', 'dist'))).toBe(false);
      expectNothingChanged(s, r.out, 'reads');
      expect(r.out).not.toContain(SITE_BIND);
    },
    CASE_MS,
  );

  const BREAKAGES: Array<[string, (s: Stage) => NodeJS.ProcessEnv | void, RegExp]> = [
    ["the site's build in the checkout fails, though its test build passed", () => ({ STUB_SITE_BUILD_EXIT: '1' }), /site\/build\.mjs --public/],
    ['the site cannot be brought up', () => ({ STUB_WWW_UP_EXIT: '1' }), /-p ownpace-live-www/],
    ['the site never becomes healthy', () => ({ STUB_SITE_STATE: 'running unhealthy' }), /not healthy/],
    ['its home page answers 500', (s) => siteAnswer(s, '/', 500, 'oops'), /home page/],
    [
      'its home page asks not to be indexed',
      (s) => siteAnswer(s, '/', 200, `<meta name="robots" content="noindex" /><a href="${PUBLIC_APP}/request-access">x</a>`),
      /noindex/,
    ],
    ['its robots.txt disallows', (s) => siteAnswer(s, '/robots.txt', 200, 'User-agent: *\nDisallow: /\n'), /robots\.txt/],
    [
      'a request-access link leads to another app',
      (s) => siteAnswer(s, '/', 200, '<a href="https://app.ota.ownpace.eu/request-access?tier=family">x</a>'),
      /request-access/,
    ],
    [
      // None wrong is not all right: a home page a tester cannot ask from is not the site.
      'its home page has no request-access link at all',
      (s) => siteAnswer(s, '/', 200, '<html><head></head><body><h1>Ownpace</h1></body></html>'),
      /0 request-access link\(s\) lead somewhere other than https:\/\/app\.ownpace\.eu\/request-access, and 0 there/,
    ],
  ];

  it.each(BREAKAGES)(
    '%s: the deploy did not take, the hold stays, it is logged, and the exposure check still ran',
    (_label, breakage, why) => {
      const s = stage({ releases: [NEXT], dotEnv: SITE_ENV });
      const extra = breakage(s) ?? {};
      const r = run(s, [NEXT.tag], extra);
      expect(r.status, r.out).toBe(3);
      expect(r.out).toMatch(/the deploy did not take/);
      expect(r.out).toMatch(why);
      expect(r.out).toMatch(/The hold stays on/);
      expect(r.out).not.toMatch(/the deploy took/);
      expect(deployLines(s).map((l) => l.split('\t').slice(1, 4))).toEqual([[NEXT.tag, s.commit[NEXT.tag], 'did-not-take']]);
      expect(called(s, 'exposure-check')).toHaveLength(1);
      expect(r.out).not.toContain(SITE_BIND);
    },
    CASE_MS,
  );

  it("site/dist is ignored in the repository, so the site's build leaves the tree the next deploy reads clean", () => {
    const r = spawnSync('git', ['check-ignore', '-q', 'site/dist/index.html'], { cwd: REPO_ROOT });
    expect(r.status).toBe(0);
  });

  it('the switch, the port and the commands are where the owner reads them', () => {
    const example = readFileSync(join(COMPOSE_DIR, 'managed.env.example'), 'utf8');
    expect(example, 'managed.env.example lists WWW_PORT').toMatch(/^WWW_PORT=$/m);
    expect(example, 'managed.env.example lists the switch, off').toMatch(/^WWW_LIVE=false$/m);
    const exact = `docker compose -p ${SITE_PROJECT} -f deploy/compose/www.yml --env-file deploy/compose/.env`;
    for (const doc of ['docs/managed-bring-up.md', 'docs/incident-runbook.md']) {
      expect(readFileSync(join(REPO_ROOT, doc), 'utf8'), `${doc} gives live's copy's commands with its -p`).toContain(exact);
    }
    const header = readFileSync(join(COMPOSE_DIR, SCRIPT), 'utf8').split(/^set -euo pipefail$/m)[0]!;
    for (const word of ['WWW_LIVE', 'WWW_PORT', 'WWW_BIND', '-p <project>-www', 'unfilled placeholder']) {
      expect(header, `the header of ${SCRIPT} says ${word}`).toContain(word);
    }
  });
});

// ---------------------------------------------------------------------------
// The images built on the machine (workplan 0132 T6, with 0119)
// ---------------------------------------------------------------------------

/**
 * THE IMAGES A TAG BUILDS ON THE MACHINE, BUILT BEFORE ANYTHING MOVES. The
 * database's, the pooler's and the site's nginx are built here, each under a
 * name that ends in the hash of its Dockerfile's instructions, so a changed
 * Dockerfile is a name the machine does not have. The bring-up and the site
 * step built such an image where they first needed it: inside the hold, and
 * for the site after the migrations. The script now asks for each by name
 * among its refusals and builds what is missing from the tag's Dockerfile,
 * out of git's objects; a build that fails is a refusal, with nothing moved.
 */
describe('the images a tag builds on this machine: built before anything moves, or the deploy is refused (0132 T6, with 0119)', () => {
  const REAL_MANAGED = readFileSync(join(COMPOSE_DIR, 'managed.yml'), 'utf8');
  /** The hash a changed Dockerfile gives its image's name, in these cases. */
  const HASH = '0a1b2c3d4e5f';
  /** A Dockerfile as the three are: a base by its digest and RUN lines, and nothing read from beside it. */
  const dockerfile = (what: string): string =>
    `# ${what}. No COPY, no ADD and no --mount: the name is the content.\nFROM alpine:3.24.4@sha256:${'5a'.repeat(32)}\nRUN echo '${what}'\nUSER 70:70\n`;
  const DB_NEW = localImage(moveLocalImage(REAL_MANAGED, 'postgres', HASH), 'postgres');
  const POOLER_NEW = localImage(moveLocalImage(REAL_MANAGED, 'pgbouncer', HASH), 'pgbouncer');
  const SITE_NEW = localImage(moveLocalImage(wwwYml(), 'nginx', HASH), 'nginx');
  const DB_DOCKERFILE = 'deploy/compose/postgres/Dockerfile';
  /** A release whose database Dockerfile changed, and its image's name with it. */
  const DB_MOVED: Release = {
    ...NEXT,
    yml: (y) => moveLocalImage(y, 'postgres', HASH),
    files: { [DB_DOCKERFILE]: dockerfile("the tag's database") },
  };
  const MODES: Array<[string, string[]]> = [
    ['deploy', [NEXT.tag]],
    ['dry run', ['--dry-run', NEXT.tag]],
  ];
  /** The names the machine was asked for, in order. */
  const asked = (s: Stage): string[] =>
    called(s, 'docker')
      .filter((l) => l.startsWith('docker image '))
      .map((l) => l.replace(/^docker image ls --quiet /, ''));
  const builds = (s: Stage): string[] => called(s, 'docker').filter((l) => l.startsWith('docker build '));
  const buildLine = (name: string): string => `docker build --progress=plain --tag ${name} -`;
  /** The Dockerfile the build of that image was handed on standard input, and the commit checked out while it ran. */
  const handed = (s: Stage, name: string): { dockerfile: string; head: string } => {
    const kept = join(s.builds, name.replace(/\//g, '_'));
    return { dockerfile: readFileSync(kept, 'utf8'), head: readFileSync(`${kept}.head`, 'utf8').trim() };
  };
  const firstCall = (s: Stage, what: string): number => calls(s).findIndex((l) => l.startsWith(`${what} `));

  it(
    'a machine that has each of them: asked for by name before the database is, none built, and the deploy takes',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      // The database's and the pooler's, as managed.yml names them.
      expect(asked(s)).toEqual(localImages(REAL_MANAGED));
      expect(asked(s).map((name) => name.replace(/:.*$/, ''))).toEqual(['localhost/postgres', 'localhost/pgbouncer']);
      expect(builds(s)).toEqual([]);
      expect(r.out).toContain('(image: localhost/… in managed.yml), each asked for by its name:');
      for (const name of asked(s)) expect(r.out).toContain(`[deploy-live]   ${name}: here`);
      const lastAsked = calls(s).reduce((at, l, i) => (l.startsWith('docker image ') ? i : at), -1);
      expect(lastAsked).toBeLessThan(firstCall(s, 'psql'));
      expect(r.out).toMatch(/the deploy took/);
      expect(r.out).not.toMatch(/no image was built|not built now|not asked for/);
    },
    CASE_MS,
  );

  it(
    "the site's image is the site's: with the switch off it is not asked for, and a machine without it deploys the app",
    () => {
      // www.yml at the tag names an image the machine does not have, and the tag has no Dockerfile for it.
      const s = stage({ releases: [{ ...NEXT, www: (y) => moveLocalImage(y, 'nginx', HASH) }] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(asked(s)).toEqual(localImages(REAL_MANAGED));
      expect(builds(s)).toEqual([]);
      expect(r.out).not.toContain('localhost/nginx');
      expect(r.out).toMatch(/the deploy took/);
    },
    CASE_MS,
  );

  it(
    "a tag whose database Dockerfile changed: its image is built by name from the tag's Dockerfile, on standard input, before the database is asked, the copy taken or the checkout moved",
    () => {
      const s = stage({
        runningFiles: { [DB_DOCKERFILE]: dockerfile("the running release's database") },
        releases: [DB_MOVED],
      });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(builds(s)).toEqual([buildLine(DB_NEW)]);
      // The tag's Dockerfile, out of git's objects: the checkout still held the running release's.
      const was = handed(s, DB_NEW);
      expect(was.dockerfile).toBe(dockerfile("the tag's database"));
      expect(was.head, 'the checkout had moved when the image was built').toBe(s.commit[RUNNING.tag]);
      const built = calls(s).indexOf(buildLine(DB_NEW));
      for (const later of ['psql', 'copy-before-update', 'pnpm', 'bootstrap']) {
        expect(firstCall(s, later), `${later} was never called`).toBeGreaterThan(-1);
        expect(built, `the image was built after ${later}`).toBeLessThan(firstCall(s, later));
      }
      expect(r.out).toContain(
        `[deploy-live]   ${DB_NEW}: not here; building it from ${DB_DOCKERFILE} at ${NEXT.tag}, read from git's objects`,
      );
      expect(r.out).toContain(`[deploy-live]   ${DB_NEW}: built`);
      expect(r.out).toContain(`[deploy-live]   ${localImage(REAL_MANAGED, 'pgbouncer')}: here`);
      expect(r.out).toMatch(/the deploy took/);
      // The machine has it now: run again, the deploy builds nothing.
      const again = run(s, [NEXT.tag]);
      expect(again.status, again.out).toBe(0);
      expect(again.out).toContain(`[deploy-live]   ${DB_NEW}: here`);
      expect(builds(s)).toEqual([buildLine(DB_NEW)]);
    },
    CASE_MS,
  );

  it(
    'the dry run of that tag builds nothing: it names the image the deploy would build, and says that it cannot say whether the build passes',
    () => {
      const s = stage({ releases: [DB_MOVED] });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(builds(s)).toEqual([]);
      expect(asked(s)).toEqual([DB_NEW, localImage(REAL_MANAGED, 'pgbouncer')]);
      expect(r.out).toContain(
        `[deploy-live]   ${DB_NEW}: not here; the deploy would build it from ${DB_DOCKERFILE} at ${NEXT.tag}, before anything moves`,
      );
      expect(r.out).toContain(
        `[deploy-live] dry run: no image was built. This machine does not have 1 of the images ${NEXT.tag} builds here (above). The deploy builds each before anything moves, and refuses, with nothing moved, when a build fails; whether one would fail, this dry run cannot say.`,
      );
      expect(r.out).toContain(`dry run: a deploy of ${NEXT.tag} now would be reversible.`);
      expectNothingChanged(s, r.out, 'reads');
      // A build that would fail is not found by it either: the deploy refuses it (below).
      const failing = stage({ releases: [DB_MOVED] });
      const dry = run(failing, ['--dry-run', NEXT.tag], { STUB_BUILD_FAIL: DB_NEW });
      expect(dry.status, dry.out).toBe(0);
      expect(builds(failing)).toEqual([]);
    },
    CASE_MS,
  );

  it(
    "a build that fails refuses the deploy, naming the image, with docker's last words and nothing moved",
    () => {
      // A machine address in the .env, which docker's words may name and the refusal may not.
      const s = stage({ releases: [DB_MOVED], dotEnv: `${LIVE_ENV}WEB_BIND=${SITE_BIND}\n` });
      const words = [
        ...Array.from({ length: 60 }, (_, i) => `#7 0.${String(i + 1).padStart(3, '0')} step ${i + 1} of the build`),
        `#7 1.204 fetching through ${SITE_BIND}: connection refused`,
        "#7 1.310 Alpine's libxml2 2.13.9-r5 could not be installed: the mirror no longer serves those versions",
        'ERROR: failed to solve: the build did not complete successfully: exit code: 1',
      ].join('\n');
      const r = run(s, [NEXT.tag], { STUB_BUILD_FAIL: DB_NEW, STUB_BUILD_WORDS: words });
      expect(r.status, r.out).toBe(1);
      expect(builds(s)).toEqual([buildLine(DB_NEW)]);
      expect(r.out).toContain(
        `[deploy-live] refused: ${DB_NEW} could not be built on this machine (docker's last words above), from ${DB_DOCKERFILE} at ${NEXT.tag}.`,
      );
      // Docker's own last lines, the Dockerfile's message among them, and not the whole build.
      expect(r.out).toContain('the mirror no longer serves those versions');
      expect(r.out).toContain('step 60 of the build');
      expect(r.out).not.toContain('step 1 of the build');
      // Without the machine's own address.
      expect(r.out).toContain('fetching through <WEB_BIND>: connection refused');
      expect(r.out).not.toContain(SITE_BIND);
      // What to do, for either cause.
      expect(r.out).toContain('dl-cdn.alpinelinux.org');
      expect(r.out).toContain(`a pull request moves the versions ${DB_DOCKERFILE} names, and a new tag carries it`);
      expect(r.out).toContain('[deploy-live] The checkout and the stack are as they were.');
      expect(r.out).not.toMatch(/Built in this run/);
      // Nothing moved, and nothing was asked of the database or copied.
      expect(called(s, 'psql'), 'the database was read').toEqual([]);
      expect(called(s, 'copy-before-update'), 'a copy was taken').toEqual([]);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it(
    'two images to build and the second fails: the refusal says the first was built and is kept, and the next run builds only the second',
    () => {
      const both: Release = {
        ...NEXT,
        yml: (y) => moveLocalImage(moveLocalImage(y, 'postgres', HASH), 'pgbouncer', HASH),
        files: {
          [DB_DOCKERFILE]: dockerfile("the tag's database"),
          'deploy/compose/pgbouncer/Dockerfile': dockerfile("the tag's pooler"),
        },
      };
      const s = stage({ releases: [both] });
      const r = run(s, [NEXT.tag], { STUB_BUILD_FAIL: POOLER_NEW });
      expect(r.status, r.out).toBe(1);
      expect(builds(s)).toEqual([buildLine(DB_NEW), buildLine(POOLER_NEW)]);
      expect(handed(s, POOLER_NEW).dockerfile).toBe(dockerfile("the tag's pooler"));
      expect(r.out).toContain(`[deploy-live] refused: ${POOLER_NEW} could not be built on this machine`);
      expect(r.out).toContain(`Built in this run, and kept: ${DB_NEW}. The next run finds it here.`);
      expectNothingChanged(s, r.out, 'reads');
      const again = run(s, [NEXT.tag]);
      expect(again.status, again.out).toBe(0);
      expect(builds(s)).toEqual([buildLine(DB_NEW), buildLine(POOLER_NEW), buildLine(POOLER_NEW)]);
    },
    CASE_MS,
  );

  it(
    "with the site on, www.yml's image too: named by the dry run, and built by the deploy before the checkout, so the site step's up finds it",
    () => {
      const release: Release = {
        ...NEXT,
        www: (y) => moveLocalImage(y, 'nginx', HASH),
        files: { 'deploy/compose/nginx/Dockerfile': dockerfile("the tag's nginx") },
      };
      const s = stage({ releases: [release], dotEnv: SITE_ENV });
      const dry = run(s, ['--dry-run', NEXT.tag]);
      expect(dry.status, dry.out).toBe(0);
      expect(asked(s)).toEqual([...localImages(REAL_MANAGED), SITE_NEW]);
      expect(dry.out).toContain('(image: localhost/… in managed.yml and www.yml)');
      expect(dry.out).toContain(
        `[deploy-live]   ${SITE_NEW}: not here; the deploy would build it from deploy/compose/nginx/Dockerfile at ${NEXT.tag}, before anything moves`,
      );
      expect(builds(s)).toEqual([]);

      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(builds(s)).toEqual([buildLine(SITE_NEW)]);
      const was = handed(s, SITE_NEW);
      expect(was.dockerfile).toBe(dockerfile("the tag's nginx"));
      expect(was.head, 'the checkout had moved when the image was built').toBe(s.commit[RUNNING.tag]);
      expect(calls(s).indexOf(buildLine(SITE_NEW))).toBeLessThan(firstCall(s, 'bootstrap'));
      expect(r.out).toContain(`[deploy-live]   ${SITE_NEW}: built`);
      expect(r.out).toMatch(/the deploy took/);
    },
    CASE_MS,
  );

  it.each<[string, string, RegExp]>([
    ['before the hold opens', 'yes|0|-1|0|-\n', /no hold is open/],
    ['under a hold a minute old', 'yes|1|60|0|-\n', /the hold began 1 minute\(s\) ago/],
  ])(
    'a run that is then refused for the hold has built what was missing, outside the hold, and the next run finds it here (%s)',
    (_when, answer, refusal) => {
      const s = stage({ releases: [DB_MOVED] });
      // The database is asked after the images.
      const r = run(s, [NEXT.tag], { STUB_PSQL_ANSWER: answer });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toMatch(refusal);
      expect(r.out).toContain(`[deploy-live]   ${DB_NEW}: built`);
      expect(builds(s)).toEqual([buildLine(DB_NEW)]);
      expect(calls(s).indexOf(buildLine(DB_NEW))).toBeLessThan(firstCall(s, 'psql'));
      expectNothingChanged(s, r.out, 'reads');
      const again = run(s, [NEXT.tag]);
      expect(again.status, again.out).toBe(0);
      expect(again.out).toContain(`[deploy-live]   ${DB_NEW}: here`);
      expect(builds(s)).toEqual([buildLine(DB_NEW)]);
    },
    CASE_MS,
  );

  it(
    'a tag that builds no image here, as a release from before these builds: nothing is asked for, and it says so',
    () => {
      const pulled = (y: string): string => {
        const out = y
          .replace(/^([ \t]*image:[ \t]*)localhost\/postgres:\S+$/m, '$1postgres:18.6-alpine')
          .replace(/^([ \t]*image:[ \t]*)localhost\/pgbouncer:\S+$/m, '$1edoburu/pgbouncer:v1.25.0-p0');
        if (localImages(out).length !== 0) throw new Error('managed.yml names an image built here that this fixture does not know');
        return out;
      };
      const s = stage({ releases: [{ ...NEXT, yml: pulled }] });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(asked(s)).toEqual([]);
      expect(builds(s)).toEqual([]);
      expect(r.out).toContain('[deploy-live]   none is named there');
    },
    CASE_MS,
  );

  it.each(MODES)(
    'a machine that cannot be asked is never taken for one without the image (%s)',
    (_mode, args) => {
      const s = stage({ releases: [DB_MOVED] });
      const r = run(s, args, { STUB_IMAGES_FAIL: '1' });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain(`[deploy-live] refused: docker could not be asked whether this machine has the image ${DB_NEW} (above)`);
      expect(r.out).not.toMatch(/not here|would build|building it/);
      expect(builds(s)).toEqual([]);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it.each(MODES)(
    'a tag whose build names a directory without a Dockerfile: refused, naming the image and the path (%s)',
    (_mode, args) => {
      const s = stage({ releases: [{ ...NEXT, yml: (y) => moveLocalImage(y, 'postgres', HASH) }] });
      const r = run(s, args);
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain(
        `[deploy-live] refused: ${DB_NEW} is not on this machine, and ${NEXT.tag} has no ${DB_DOCKERFILE} to build it from`,
      );
      expect(builds(s)).toEqual([]);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it(
    'docker says it built, and the machine still has no image of that name: refused, since the bring-up would build it again inside the hold',
    () => {
      const s = stage({ releases: [DB_MOVED] });
      const r = run(s, [NEXT.tag], { STUB_BUILD_NOT_KEPT: '1' });
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain(`[deploy-live] refused: docker built ${DB_NEW}, and this machine still has no image of that name`);
      expect(r.out).not.toContain(`${DB_NEW}: built`);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  /** managed.yml changed at one exact place, or the fixture needs a look. */
  const swap = (yml: string, from: string, to: string): string => {
    if (yml.split(from).length !== 2) throw new Error(`managed.yml does not hold ${JSON.stringify(from)} exactly once`);
    return yml.replace(from, to);
  };
  const copies = (line: string): Release => ({ ...DB_MOVED, files: { [DB_DOCKERFILE]: `${dockerfile("the tag's database")}${line}\n` } });
  // [what, the release, what the script says of it, whether the machine is asked for the name]
  const LEFT: Array<[string, Release, RegExp, boolean]> = [
    [
      'a name the environment fills in part',
      { ...NEXT, yml: (y) => y.replace(/^([ \t]*image:[ \t]*localhost\/postgres:)\S+$/m, `$1\${POSTGRES_BUILD:-18.7}-${HASH}`) },
      /localhost\/postgres:\$\{POSTGRES_BUILD:-18\.7\}-0a1b2c3d4e5f: not asked for: its name is not written out in full in managed\.yml\./,
      false,
    ],
    [
      'a service in a profile, which the bring-up starts only when asked',
      { ...DB_MOVED, yml: (y) => swap(moveLocalImage(y, 'postgres', HASH), '    build: ./postgres\n', '    build: ./postgres\n    profiles: ["demo"]\n') },
      /: not here, and not built now: its service is in a profile\./,
      true,
    ],
    [
      'an image with no build beside it',
      { ...DB_MOVED, yml: (y) => swap(moveLocalImage(y, 'postgres', HASH), '    build: ./postgres\n', '') },
      /: not here, and not built now: managed\.yml names no build beside it\./,
      true,
    ],
    [
      'a build that is a mapping, not one directory',
      { ...DB_MOVED, yml: (y) => swap(moveLocalImage(y, 'postgres', HASH), '    build: ./postgres\n', '    build:\n      context: ./postgres\n') },
      /: not here, and not built now: its build is not one directory beside managed\.yml \(build: \.\/<directory>\)\./,
      true,
    ],
    ['a Dockerfile that copies a file from beside it', copies('COPY postgresql.conf /etc/postgresql/'), /: not here, and not built now: deploy\/compose\/postgres\/Dockerfile at v0\.2\.0-alpha\.2 reads files from beside it \(COPY, ADD or a mount\), so it is not the whole build\./, true],
    ['a Dockerfile that adds one', copies('add extra.tar.gz /opt/'), /reads files from beside it/, true],
    ['a Dockerfile that mounts its directory', copies('RUN --mount=type=bind,target=/src cp /src/x /x'), /reads files from beside it/, true],
  ];

  it.each(LEFT)(
    'what is not one Dockerfile, read whole, is left as before, to the up after the checkout, and said: %s',
    (_label, release, said, askedFor) => {
      for (const [, args] of MODES) {
        const s = stage({ releases: [release] });
        const r = run(s, args);
        expect(r.status, r.out).toBe(0);
        expect(r.out).toMatch(said);
        expect(r.out).toContain('As before, it is left to the up that starts its service, after the checkout.');
        expect(asked(s).some((name) => name.startsWith('localhost/postgres:'))).toBe(askedFor);
        expect(builds(s)).toEqual([]);
        // It is not among what a dry run says the deploy would build.
        expect(r.out).not.toMatch(/no image was built/);
      }
    },
    CASE_MS,
  );

  it(
    'a name two services run, the first of them in a profile: built once, for the service the bring-up starts',
    () => {
      // alpha.17's stopped plane ran the database's image too, in a profile, after the database. Here it comes first.
      const release: Release = {
        ...DB_MOVED,
        yml: (y) =>
          swap(
            moveLocalImage(y, 'postgres', HASH),
            '\nservices:\n',
            `\nservices:\n  archive:\n    image: ${DB_NEW}\n    build: ./postgres\n    profiles: ["archive"]\n`,
          ),
      };
      const s = stage({ releases: [release] });
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      // Asked for once before its build and once after it, and not a third time for the second service.
      expect(asked(s)).toEqual([DB_NEW, DB_NEW, localImage(REAL_MANAGED, 'pgbouncer')]);
      expect(builds(s)).toEqual([buildLine(DB_NEW)]);
      expect(r.out).toContain(`[deploy-live]   ${DB_NEW}: built`);
      expect(r.out).not.toMatch(/not built now|not asked for/);
      expect(r.out).toMatch(/the deploy took/);
    },
    CASE_MS,
  );

  it(
    "this checkout's own three: a machine with none of them builds exactly the database's, the pooler's and the site's, each from its Dockerfile as it is here",
    () => {
      const real = (dir: string): string => readFileSync(join(COMPOSE_DIR, dir, 'Dockerfile'), 'utf8');
      const dirs = ['postgres', 'pgbouncer', 'nginx'];
      const names = [...localImages(REAL_MANAGED), ...localImages(wwwYml())];
      expect(names.map((name) => name.replace(/:.*$/, ''))).toEqual(dirs.map((dir) => `localhost/${dir}`));
      // Every line that names such an image is one the fixture reads too.
      for (const yml of [REAL_MANAGED, wwwYml()]) {
        expect(yml.match(/^\s*image:\s*["']?localhost\//gm) ?? []).toHaveLength(localImages(yml).length);
      }
      const s = stage({
        releases: [{ ...NEXT, files: Object.fromEntries(dirs.map((dir) => [`deploy/compose/${dir}/Dockerfile`, real(dir)])) }],
        dotEnv: SITE_ENV,
      });
      writeFileSync(s.images, '');
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(builds(s)).toEqual(names.map(buildLine));
      names.forEach((name, i) => expect(handed(s, name).dockerfile, name).toBe(real(dirs[i]!)));
      expect(r.out).not.toMatch(/not built now|not asked for/);
      expect(r.out).toMatch(/the deploy took/);
    },
    CASE_MS,
  );
});

describe('the script survives its own checkout', () => {
  it('ends with `main "$@"; exit` on one line, so nothing after main is read from the tag\'s copy', () => {
    // `git checkout --detach <tag>` replaces deploy-live.sh on disk while it
    // runs, and bash reads a script as it goes: a line after `main` would come
    // from whatever file is there by then.
    const lines = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy/compose', SCRIPT), 'utf8')
      .split('\n')
      .filter((line) => line.trim() !== '' && !/^\s*#/.test(line));
    expect(lines.at(-1)).toMatch(/^main "\$@"; exit\b/);
  });
});

// ---------------------------------------------------------------------------
// The runner, and Trigger.dev's plane (workplan 0167 T7 and T9)
// ---------------------------------------------------------------------------

/**
 * THE DEPLOY ON ONE RUNNER (workplan 0167 T7 and T9). alpha.16 and alpha.17
 * ran the managed edition's jobs on Trigger.dev's plane or on the worker
 * (pg-boss), by `OWNPACE_JOB_RUNNER`, read by `job-runner.sh`. alpha.18 removed
 * Trigger.dev: pg-boss is the one runner, and the deploy refuses, before
 * anything is read or moved, an `.env` that still says `trigger` (Trigger.dev
 * was removed in alpha.18) and a tag from before alpha.16, whose managed.yml
 * names no switch and whose bring-up would start the plane. A tag that takes
 * the plane's lines out of managed.yml (alpha.18 over alpha.17) or puts them
 * back (the way back to alpha.17, where the plane is stopped) is not one-way
 * by itself; pg-boss's own queue is part of the drain; and a move of pg-boss's
 * version or schema version is one-way.
 */
describe('the deploy on one runner, and the plane it removed (0167 T7, T9)', () => {
  const pgboss = (version: string, schema: number): Record<string, string> => ({
    'packages/scheduler/package.json': `{ "name": "@openmig/scheduler", "dependencies": { "pg-boss": "${version}" } }\n`,
    'pnpm-lock.yaml': `lockfileVersion: '9.0'\n\npackages:\n\n  pg-boss@${version}:\n    resolution: {integrity: sha512-x}\n\nsnapshots:\n\n  pg-boss@${version}(@opentelemetry/api@1.9.1):\n    dependencies: {}\n`,
    'packages/scheduler/src/pg-boss/job-runner.ts': `// stand-in\nconst PG_BOSS_SCHEMA_VERSION = ${schema};\n`,
  });
  const copyCalls = (s: Stage) => called(s, 'copy-before-update');
  const REMOVED = /refused: OWNPACE_JOB_RUNNER in .* is trigger, but Trigger\.dev was removed in alpha\.18, so remove the key from the \.env or set it to pg-boss; nothing has run\./;

  it(
    'the runner line: pg-boss here and at the tag, each said with where it came from',
    () => {
      const s = stage({ releases: [NEXT], dotEnv: `${LIVE_ENV}OWNPACE_JOB_RUNNER=pg-boss\n` });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/the jobs run on pg-boss here now \(from .*\/\.env\); v0\.2\.0-alpha\.2's bring-up will run them on pg-boss \(from .*\/\.env\)/);
      const d = stage({ releases: [NEXT] });
      const dr = run(d, ['--dry-run', NEXT.tag]);
      expect(dr.out).toMatch(/the jobs run on pg-boss here now \(from .*managed\.yml's default\); v0\.2\.0-alpha\.2's bring-up will run them on pg-boss \(from managed\.yml at [0-9a-f]+'s default\)/);
    },
    CASE_MS,
  );

  it(
    "OWNPACE_JOB_RUNNER=trigger in live's .env: refused before anything is read or moved, in a dry run too (Trigger.dev was removed in alpha.18)",
    () => {
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const s = stage({ releases: [NEXT], dotEnv: `${LIVE_ENV}OWNPACE_JOB_RUNNER=trigger\n` });
        const r = run(s, args);
        expect(r.status, r.out).toBe(1);
        expect(r.out).toMatch(REMOVED);
        expectNothingChanged(s, r.out);
        expect(called(s, 'docker')).toEqual([]);
        expect(copyCalls(s)).toEqual([]);
      }
    },
    CASE_MS,
  );

  it(
    'a value of the switch that is not pg-boss is refused before anything is read or moved, and not printed',
    () => {
      const s = stage({ releases: [NEXT], dotEnv: `${LIVE_ENV}OWNPACE_JOB_RUNNER=both\n` });
      const r = run(s, [NEXT.tag]);
      expect(r.status).toBe(1);
      expect(r.out).toMatch(/refused: OWNPACE_JOB_RUNNER in .*\.env is not pg-boss \(its value is not printed\)/);
      expect(r.out).not.toMatch(/\bboth\b/);
      expectNothingChanged(s, r.out);
      expect(called(s, 'docker')).toEqual([]);
    },
    CASE_MS,
  );

  it(
    "a tag from before alpha.16, whose managed.yml has no switch: refused before anything moves, since its bring-up would start Trigger.dev's plane",
    () => {
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const s = stage({ releases: [{ ...NEXT, yml: (y) => withoutSwitch(withoutWorker(withPlane(y))) }] });
        const r = run(s, args);
        expect(r.status, r.out).toBe(1);
        expect(r.out).toMatch(
          /refused: v0\.2\.0-alpha\.2: managed\.yml at [0-9a-f]+ names no OWNPACE_JOB_RUNNER: it is a release from before alpha\.16, whose jobs run on Trigger\.dev, which this checkout removed \(alpha\.18\); nothing has run\./,
        );
        expectNothingChanged(s, r.out, 'reads');
        expect(copyCalls(s)).toEqual([]);
      }
    },
    CASE_MS,
  );

  it(
    "alpha.17 to alpha.18, the plane taken out of managed.yml: a note, not one-way by itself, the copy without --trigger, logged reversible",
    () => {
      // The running release has the plane, as alpha.17 does; the tag is this
      // checkout's managed.yml, as alpha.18 has it.
      const s = stage({ runningYml: withPlane, releases: [{ ...NEXT, yml: () => readFileSync(join(COMPOSE_DIR, 'managed.yml'), 'utf8') }] });
      expect(git(s.root, s.work, 'show', `${NEXT.tag}:deploy/compose/managed.yml`)).not.toMatch(/TRIGGER_IMAGE_TAG|clickhouse-server/);
      const dry = run(s, ['--dry-run', NEXT.tag]);
      expect(dry.status, dry.out).toBe(0);
      expect(dry.out).toMatch(/would be reversible/);
      const r = run(s, [NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(
        /not one-way by itself \(workplan 0167 T7\):\n {4}over v0\.2\.0-alpha\.1, v0\.2\.0-alpha\.2 removes the Trigger\.dev plane from managed\.yml; the bring-up removes its stopped containers, and its volumes stay until remove-trigger-plane\.sh removes them/,
      );
      expect(r.out).toMatch(/reversible: over each of those/);
      expect(r.out).not.toMatch(/one-way: after/);
      // The plane's pins are not compared once the tag has none.
      expect(r.out).not.toMatch(/on the (Trigger\.dev|ClickHouse) pin|moves the (Trigger\.dev|ClickHouse) pin/);
      expect(deployLines(s).at(-1)).toMatch(/\ttook\treversible$/);
      expect(copyCalls(s)).toEqual([
        `copy-before-update take --dry-run ${NEXT.tag} head=${s.commit[RUNNING.tag]}`,
        `copy-before-update take ${NEXT.tag} head=${s.commit[RUNNING.tag]}`,
      ]);
      expect(called(s, 'bootstrap')).toEqual([`bootstrap --from data head=${s.commit[NEXT.tag]}`]);
    },
    CASE_MS,
  );

  it(
    'the way back, alpha.18 to alpha.17, the plane put back stopped: a note, not one-way by itself',
    () => {
      const s = stage({ releases: [{ ...NEXT, yml: withPlane }] });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(
        /over v0\.2\.0-alpha\.1, v0\.2\.0-alpha\.2 puts Trigger\.dev's plane back in managed\.yml, in profile trigger and stopped; its bring-up runs the jobs on pg-boss and starts none of it/,
      );
      expect(r.out).toMatch(/would be reversible/);
    },
    CASE_MS,
  );

  it(
    'two tags that both have no plane compare nothing on it: reversible',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/would be reversible/);
      expect(r.out).not.toMatch(/on the (Trigger\.dev|ClickHouse) pin|moves the (Trigger\.dev|ClickHouse) pin|Trigger\.dev plane|plane back/);
    },
    CASE_MS,
  );

  it.each([
    ['its version', pgboss('12.39.0', 46), /moves pg-boss in pnpm-lock\.yaml: 12\.38\.2 -> 12\.39\.0/],
    ['its schema version', pgboss('12.38.2', 47), /moves pg-boss's schema version \(PG_BOSS_SCHEMA_VERSION\): 46 -> 47/],
  ])('a tag that moves pg-boss, %s: one-way', (_label, files, line) => {
    const s = stage({ runningFiles: pgboss('12.38.2', 46), releases: [{ ...NEXT, files }] });
    const r = run(s, ['--dry-run', NEXT.tag]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(line);
    expect(r.out).toMatch(/would be one-way/);
  }, CASE_MS);

  it.each([
    ['the same pg-boss', pgboss('12.38.2', 46)],
    // A release from before pg-boss: its scheduler depends on no pg-boss.
    ['none (the way back to alpha.14)', { 'packages/scheduler/package.json': '{ "name": "@openmig/scheduler" }\n' }],
  ])('a tag with %s: reversible', (_label, files) => {
    const s = stage({ runningFiles: pgboss('12.38.2', 46), releases: [{ ...NEXT, files }] });
    const r = run(s, ['--dry-run', NEXT.tag]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).not.toMatch(/moves pg-boss/);
    expect(r.out).toMatch(/would be reversible/);
  }, CASE_MS);

  it.each([
    ['a lockfile that resolves no pg-boss', { 'pnpm-lock.yaml': "lockfileVersion: '9.0'\n" }, /cannot be compared with it on pg-boss's version: pnpm-lock\.yaml at one of the two resolves no pg-boss/],
    [
      'a runner with no schema version line',
      { 'packages/scheduler/src/pg-boss/job-runner.ts': '// stand-in\n' },
      /cannot be compared with it on pg-boss's schema version: .*no PG_BOSS_SCHEMA_VERSION line/,
    ],
  ])('a tag that carries pg-boss with %s: cannot be compared, so one-way', (_label, files, line) => {
    const s = stage({ runningFiles: pgboss('12.38.2', 46), releases: [{ ...NEXT, files }] });
    const r = run(s, ['--dry-run', NEXT.tag]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(line);
    expect(r.out).toMatch(/would be one-way/);
  }, CASE_MS);

  // THE FORMAT STORED CREDENTIALS ARE WRITTEN IN (workplan 0186 §8, T5):
  // alpha.32 writes format 2, which no earlier release reads, so a deploy
  // that moves `secrets.ts`'s VERSION is one-way, either way round.
  const secretsAt = (version: number) => ({
    'packages/core/src/secrets.ts': `// stand-in\n/** The format every write makes. */\nconst VERSION = ${version};\n`,
  });

  it('a tag that writes stored credentials in a later format: one-way, naming the format (0186 T5)', () => {
    const s = stage({ runningFiles: secretsAt(1), releases: [{ ...NEXT, files: secretsAt(2) }] });
    const r = run(s, ['--dry-run', NEXT.tag]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(/writes stored credentials in format 2, which .* does not read/);
    expect(r.out).toMatch(/would be one-way/);
  }, CASE_MS);

  it('a tag that goes back to an earlier format: one-way, and says what the way back is (0186 T5)', () => {
    const s = stage({ runningFiles: secretsAt(2), releases: [{ ...NEXT, files: secretsAt(1) }] });
    const r = run(s, ['--dry-run', NEXT.tag]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(/reads stored credentials only up to format 1, and .* writes format 2/);
    expect(r.out).toMatch(/would be one-way/);
  }, CASE_MS);

  it('a tag that writes the same format: reversible (0186 T5)', () => {
    const s = stage({ runningFiles: secretsAt(2), releases: [{ ...NEXT, files: secretsAt(2) }] });
    const r = run(s, ['--dry-run', NEXT.tag]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).not.toMatch(/stored credentials/);
    expect(r.out).toMatch(/would be reversible/);
  }, CASE_MS);

  it(
    'the deploy stops and removes no worker before the checkout: the tag\'s bring-up recreates it',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_WORKER_ID: 'w0rk3r' });
      expect(r.status, r.out).toBe(0);
      expect(calls(s).filter((l) => /worker/.test(l))).toEqual([]);
    },
    CASE_MS,
  );

  it(
    "pg-boss jobs created, retrying or active outside the schedule queues: refused, as a pass in flight is",
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_PSQL_ANSWER: 'yes|1|900|0|2\n' });
      expect(r.status).toBe(1);
      expect(r.out).toMatch(/refused: 2 pg-boss job\(s\) still created, retrying or active outside the schedule queues/);
      expectNothingChanged(s, r.out, 'reads');
    },
    CASE_MS,
  );

  it(
    "pg-boss's count that is not one, or is missing, is not nothing waiting",
    () => {
      for (const answer of ['yes|1|900|0|?\n', 'yes|1|900|0\n']) {
        const s = stage({ releases: [NEXT] });
        const r = run(s, [NEXT.tag], { STUB_PSQL_ANSWER: answer });
        expect(r.status, answer).toBe(1);
        expect(r.out).toMatch(/the database answered something that is not a count/);
      }
    },
    CASE_MS,
  );

  it(
    'no sentence names the task deploy, the plane or set-task-env.sh, even where the tree is left changed',
    () => {
      const s = stage({ releases: [NEXT] });
      const r = run(s, [NEXT.tag], { STUB_BOOTSTRAP_DIRTIES: 'apps/worker/package.json' });
      expect(r.status, r.out).toBe(0);
      expect(r.out).toMatch(/NOTE: the deploy left the working tree changed/);
      expect(r.out).not.toMatch(/task deploy|set-task-env|--profile trigger|trigger-api/);
    },
    CASE_MS,
  );
});

// A person to write to (workplan 0144 T6 (a); the owner, 2026-11-29: "support yes").
// VITE_SUPPORT_EMAIL is the address live's pages show a tester before and after sign-in, and the
// one the sign-in mails name. Empty as the web reads it (one pair of double quotes off, then
// trimmed: supportAddressFrom, SupportLine.tsx), the pages show nobody to write to, and nothing
// refused that at a deploy. Not one address as setup-zitadel.sh reads it, double quotes and all,
// the bring-up stopped on it, after the hold and the copy. Both are refused now, before the fetch
// or any docker call, by key, never by value.
const SUPPORT_LINE = 'VITE_SUPPORT_EMAIL=support@example.eu';
/** An address in live's .env, never to be printed. */
const SUPPORT_VALUE = 'helpdesk-q2@example.eu';

describe("live's .env names a person to write to (workplan 0144 T6 (a); the owner, 2026-11-29: \"support yes\")", () => {
  it('the fixture carries the line, so every other case here gets past it', () => {
    expect(LIVE_ENV.split('\n')).toContain(SUPPORT_LINE);
  });

  it('setup-zitadel.sh reads the shape the deploy and the first bring-up hold it to, from one place', () => {
    const shape = /^SUPPORT_ADDRESS_SHAPE='(.+)'$/m.exec(readFileSync(join(COMPOSE_DIR, 'stack-kind.sh'), 'utf8'));
    expect(shape, 'stack-kind.sh defines SUPPORT_ADDRESS_SHAPE').not.toBeNull();
    const zitadel = readFileSync(join(COMPOSE_DIR, 'setup-zitadel.sh'), 'utf8');
    const fn = zitadel.slice(zitadel.indexOf('sign_in_mail_support() {'), zitadel.indexOf('\n}\n', zitadel.indexOf('sign_in_mail_support() {')));
    expect(fn).toContain('shape="$SUPPORT_ADDRESS_SHAPE"');
    expect(fn, 'a second copy of the shape').not.toContain("shape='");
  });

  // [label, the line in place of live's, the words that say why]
  const REFUSED: Array<[string, string, string]> = [
    ['the key on no line', '', 'nobody to write to'],
    ['the key empty, as managed.env.example writes it', 'VITE_SUPPORT_EMAIL=', 'nobody to write to'],
    ['empty double quotes, which Compose hands the web as empty', 'VITE_SUPPORT_EMAIL=""', 'nobody to write to'],
    ['empty single quotes', "VITE_SUPPORT_EMAIL=''", 'nobody to write to'],
    ['spaces in double quotes, which the web trims away', 'VITE_SUPPORT_EMAIL="   "', 'nobody to write to'],
    ['an address in double quotes, which setup-zitadel.sh reads with them', `VITE_SUPPORT_EMAIL="${SUPPORT_VALUE}"`, 'not one address'],
    ['two addresses', `VITE_SUPPORT_EMAIL=${SUPPORT_VALUE},support@example.eu`, 'not one address'],
    ['a name without a domain', 'VITE_SUPPORT_EMAIL=helpdesk-q2', 'not one address'],
    ['a variable a mail would read', 'VITE_SUPPORT_EMAIL=helpdesk-q2{{.Code}}@example.eu', 'not one address'],
  ];

  it.each(REFUSED)(
    'refused: %s',
    (_label, line, why) => {
      const dotEnv = LIVE_ENV.replace(`${SUPPORT_LINE}\n`, line ? `${line}\n` : '');
      const s = stage({ releases: [NEXT], dotEnv });
      for (const args of [[NEXT.tag], ['--dry-run', NEXT.tag]]) {
        const r = run(s, args);
        expect(r.status, `${args.join(' ')}:\n${r.out}`).toBe(1);
        expect(r.out).toContain('[deploy-live] refused: ');
        expect(r.out).toContain('VITE_SUPPORT_EMAIL:');
        expect(r.out).toContain(why);
        expect(r.out).toContain('0144 T6 (a)');
        expect(r.out).toContain('env-upsert.sh deploy/compose/.env VITE_SUPPORT_EMAIL=support@ownpace.eu');
        expect(r.out, "the file's own value is never printed").not.toContain('helpdesk-q2');
        expect(r.out).toContain('The checkout and the stack are as they were.');
        expect(r.out, 'it fetched before refusing').not.toContain('fetching tags');
        expectNothingChanged(s, r.out);
        expect(called(s, 'copy-before-update'), 'a copy was taken for a deploy that is refused').toEqual([]);
      }
    },
    CASE_MS,
  );

  // [label, the line in place of live's]
  const TAKEN: Array<[string, string]> = [
    ['one address, as live has it', SUPPORT_LINE],
    ['one address in single quotes, which every reader takes off', `VITE_SUPPORT_EMAIL='${SUPPORT_VALUE}'`],
    ['one address and a comment after it', `VITE_SUPPORT_EMAIL=${SUPPORT_VALUE}   # the support mailbox`],
  ];

  it.each(TAKEN)(
    'taken by the dry run: %s',
    (_label, line) => {
      const s = stage({ releases: [NEXT], dotEnv: LIVE_ENV.replace(`${SUPPORT_LINE}\n`, `${line}\n`) });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(0);
      expect(r.out).toContain(`dry run: a deploy of ${NEXT.tag} now would be reversible.`);
      expect(r.out).not.toContain('VITE_SUPPORT_EMAIL');
      expect(r.out, "the file's own value is never printed").not.toContain('helpdesk-q2');
    },
    CASE_MS,
  );

  it(
    'named with the other settings at once, not one per run',
    () => {
      const dotEnv = LIVE_ENV.replace(`${SUPPORT_LINE}\n`, '').replace('ALERT_ENABLED=true\n', '');
      const s = stage({ releases: [NEXT], dotEnv });
      const r = run(s, ['--dry-run', NEXT.tag]);
      expect(r.status, r.out).toBe(1);
      expect(r.out).toContain('ALERT_ENABLED:');
      expect(r.out).toContain('VITE_SUPPORT_EMAIL:');
    },
    CASE_MS,
  );
});
