// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DATABASE CONTAINER STARTED AS ROOT, FOR ONE CHOWN, AND THE BINARY THAT
 * DROPPED IT (workplan 0146 T15; the image scan of 2026-10-26).
 *
 * The official `postgres:18.6-alpine` starts as root. Its entrypoint makes the
 * data directory uid 70's and then runs gosu (`/usr/local/bin/gosu`) once, to
 * become uid 70 for good. gosu 1.19 is built with Go 1.24.6, and Trivy v0.76.1
 * counts the Go standard library in it as the image's one critical
 * (CVE-2025-68121) and 25 of its 26 highs, arm64 and amd64 alike: the
 * `trivy-image-postgres-managed` category in code scanning was 1 critical and
 * 26 highs, and only Alpine's brotli-libs was not gosu's. The entrypoint
 * reaches gosu only when `id -u` is 0. Started as uid 70, it never does: it
 * makes PGDATA itself on a new volume (which takes the image's
 * `/var/lib/postgresql`, uid 70's and mode 1777), and finds it uid 70's
 * already on a volume the root entrypoint ever started on, because that
 * entrypoint chowns every file in PGDATA to uid 70 on every start.
 *
 * So `deploy/compose/postgres/Dockerfile` builds the same image, by the same
 * digest, without gosu and with `USER 70:70`, and every Postgres of the
 * deploy/compose stacks runs it: managed.yml's `postgres` (and its
 * `trigger-db` until alpha.18 removed Trigger.dev, workplan 0167 T9), and
 * dev.yml's `postgres`. The base stays Alpine and musl: a Debian base
 * collates text differently, and the indexes of a database made under one are
 * not to be trusted under the other. This holds:
 *
 *  - the Dockerfile: one FROM, the official image's exact version on Alpine,
 *    by tag and index digest; gosu removed with a plain `rm`, so a base
 *    without it fails the build and says the file has nothing left to do;
 *    `USER 70:70` after that, and no other USER; psql's and the shell's
 *    history kept in the container's /tmp, as root's were in /root, and not
 *    in the user's home, which is the data volume;
 *  - every Postgres the deploy/compose files run is that build, under
 *    `localhost/postgres:<builtTag>`, with `build: ./postgres`,
 *    `pull_policy: never` and no `user:` that puts root back. The tag carries
 *    the hash of the Dockerfile's instructions: `up` builds such an image only
 *    when the machine has none of that name, so a name that stayed when the
 *    Dockerfile moved would keep the old build running for good, on live and
 *    the OTA stack alike, and on one daemon the stack that built the new
 *    content would hand it to the other under the old name.
 *    `pull_policy: never` because no registry serves the name: without it
 *    `docker compose pull` failed on it, and the first `up` asked whatever
 *    answers on the host's own port 443 for it before building;
 *  - THE NAME IS THE CONTENT, AND NOTHING ELSE IS (asked again on
 *    2026-10-26). When the instructions change, one failure names every image
 *    line that still says the old name and the `sed` that writes the new one.
 *    And nothing the hash does not cover may change what is built: no parser
 *    directive (`# syntax=`, `# escape=`, `# check=`: a comment to the hash,
 *    an instruction to the builder), no COPY, ADD or `--mount` (they read
 *    files or images the hash does not cover), and `build:` is the bare
 *    directory (args, a target or a Dockerfile of its own would be inputs the
 *    name does not carry). The context holds the Dockerfile alone, and nothing
 *    reads it but the builder. What the build reads from outside it is the
 *    base, by its digest, and nothing else. From 2026-10-31 to 2026-11-13
 *    (workplan 0119) a RUN also took packages from Alpine's signed
 *    repository, for findings no digest of the base had fixed: brotli-libs
 *    and libcurl, and from 2026-11-12 krb5-libs and libxslt too. PostgreSQL
 *    18.7's base carries all four fixes, so that RUN went. Since 2026-11-21
 *    one RUN takes libxml2 2.13.9-r5 (workplan 0166 T3, the owner's D3; -r3,
 *    Alpine's fix, until its mirror served -r5 on 2026-11-26), since
 *    2026-12-01 a second takes libcrypto3 and libssl3 3.5.10-r0 (with the fix
 *    for CVE-2026-124709, workplan 0119), and since 2026-12-02 a third takes
 *    busybox, busybox-binsh and ssl_client 1.37.0-r32 (with the fix for
 *    CVE-2026-140044, workplan 0119), and since 2026-12-20 1.37.0-r32 or
 *    later; each refuses a base that already carries its fix, so it goes
 *    when the base moves. Since 2026-12-21 the base is the official image's
 *    Alpine 3.24 build, `18.7-alpine3.24`, its tag naming its Alpine line
 *    (the owner's option A), where the bare `18.7-alpine` had moved to
 *    Alpine 3.25: a move of the line is a decision, which this guard holds
 *    to ALPINE_LINE. With the move to that build, of 2026-12-16, the libxml2
 *    and OpenSSL RUNs went, as their WAY OUT says for a base that carries
 *    what they took; the builds and image scan of the pull request that made
 *    the move are the check that it does. The BusyBox RUN takes the three at
 *    1.37.0-r35 or later,
 *    the build that carries Alpine's fixes for CVE-2026-38754 and
 *    CVE-2026-124747 too;
 *    the documents say the build needs Alpine's mirror while it is there and
 *    Docker Hub alone once it has gone. Any `apk add` takes each package at the exact
 *    version its instruction line names, so the line still says what is
 *    built, or the build fails: `--no-cache` and `name=version-rN` and
 *    nothing else (no floor, no `--upgrade`, which moves the named packages'
 *    dependencies too, and no other repository or an unsigned one), and apk
 *    does nothing else here but compare versions (no `upgrade`, `update`,
 *    `del` or `fix`). The one exception is BusyBox's three, which an `apk
 *    add` takes at a floor, `'name>=1.37.0-r35'`, quoted so the shell hands
 *    apk the `>=`, and at nothing else (2026-12-20, workplan 0119): Alpine's
 *    mirror keeps only a package's newest build, and that day its x86_64
 *    index served 1.37.0-r35 of the three and no longer r32, while its
 *    aarch64 index still served r32, so no exact build installed on both
 *    platforms and the image scan of `main` left no report for either
 *    database. What a floor gives up: the name no longer says which BusyBox
 *    build the image holds, so the RUN prints it. Since 2026-12-21 the floor
 *    is r35, which both of Alpine's indexes serve since the evening of
 *    2026-12-20. This guard runs every RUN that asks apk for packages, in
 *    order, on a stand-in package database and a stand-in apk that serves one
 *    build of each package, as Alpine's mirror does: BusyBox's three take r35
 *    where the mirror serves r35 and a later build where it serves one, an
 *    older build, r32 among them, is refused, and nothing else is asked for.
 *    apk is read wherever the shell
 *    could run it, by its path, after `if`, `{`, `!`, `xargs` or a quote, and
 *    in a heredoc, not only where a command starts (the review of #1758,
 *    2026-10-31, got six such forms past the first reading);
 *  - Dependabot reads the Dockerfile, in a docker entry of its own that never
 *    offers a major (pg_upgrade is the owner's): a new digest or 18.x of the
 *    base arrives as its pull request, which fails here until the three names
 *    move with it, and says how;
 *  - NOTHING BUILDS IT AGAIN WHILE THE MACHINE HAS IT (the review of #1717,
 *    2026-10-26). `up --build` builds every service in its scope that has a
 *    `build:`, dependencies included (compose 5.1.1, cmd/compose/create.go and
 *    up.go), and api and web depend on both databases. The bring-up's app
 *    phase ran exactly that, so every bring-up rebuilt the image. Harmless
 *    while BuildKit kept its cache; from a pruned cache the same name got a
 *    new image ID, and the next `up` that reached a database recreated it, on
 *    a shared daemon live's as well, outside any hold. So the app phase builds
 *    `api web` by name and runs `up` without `--build`, and no script, compose
 *    comment or document gives a command that builds the databases' image:
 *    no `up --build` on managed.yml or dev.yml, no `build` naming no service
 *    or a database, nor any other service whose image is built here, read
 *    from the files (pgbouncer; Trigger.dev's six builds went with its plane
 *    in alpha.18, workplan 0167 T9);
 *  - a pull request that touches deploy/ builds the Dockerfile and starts the
 *    result (images.yml, `build (postgres, amd64)` and `build (postgres,
 *    arm64)`), so a FROM that does not resolve, or a base without gosu, is
 *    found there and not first by E2E (managed);
 *  - ON BOTH PLATFORMS, EACH ON A RUNNER OF ITS OWN (workplan 0119,
 *    2026-12-18). Until then that job was one leg, `build (postgres)`, on
 *    amd64, and of a pull request's checks only the image scan's legs built
 *    the two on arm64, to count findings. The packages a RUN takes are
 *    Alpine's builds for each platform, served from an index of each, and on
 *    2026-12-18 the aarch64 index did not yet serve a version the x86_64 index
 *    did. On #2401, which moved BusyBox and then krb5-libs, the job was green
 *    on amd64 at 16:32, 19:18 and 21:23 UTC, each time with every version the
 *    pull request then named installed, and each time the arm64 builds of the
 *    same two Dockerfiles could not select BusyBox's. For the databases that
 *    showed in the pull request's scan legs alone, and a build stops at the
 *    first RUN that fails: at 21:23 the RUN after BusyBox's, which takes
 *    krb5-libs, was never tried on arm64, so nothing said whether that
 *    platform's index served it. So the job has the pooler's and the site's
 *    two legs, amd64 and arm64, each on GitHub's runner of that platform;
 *    each leg checks that the image it started is its own platform's; and
 *    neither cancels the other when it fails, which a matrix does unless told
 *    not to. The step is run in this guard as well, against a stand-in docker:
 *    each leg must pass both builds of its own platform and fail an image of
 *    the other's. docs/testing.md names the two legs where it lists what not
 *    to require, and the one check nowhere: a ruleset that waited for a name
 *    nothing reports would wait for good;
 *  - THE APPLIANCE'S POSTGRES TOO (workplan 0146 T15b, 2026-10-26). Its image
 *    carried the same gosu: Trivy v0.76.1 read 1 critical (CVE-2025-68121) and
 *    26 highs in `postgres:18.6-alpine@sha256:77f58511…` on arm64, and the
 *    newest digest of the tag ships the same gosu. So
 *    `deploy/selfhost/compose.yml`'s postgres runs a build of its own,
 *    `deploy/selfhost/postgres/Dockerfile` (compose builds `localhost/<name>`
 *    from `<name>/Dockerfile` beside the file): the managed Dockerfile's
 *    instructions on the appliance's own base, held by every rule above, its
 *    name by its own hash and its own `sed`, its pin by its own Dependabot
 *    entry (the docker-compose entry that moved the old image line ignores
 *    the build's name outright, which it would otherwise ask Docker Hub for),
 *    and built by the same job, each of whose legs starts it on the volume
 *    every existing appliance has: one the official image initialised as
 *    root, with a row the build must read back (the review of T15b, the same
 *    day). That job is read statement by statement, so an `exit 0`, a
 *    `return`, an `|| true` or an `if false` cannot leave its lines in place
 *    and skip a proof. The appliance's override files may not put root, a
 *    pull or another build back on it. And no compose file under deploy/ runs
 *    the official image any more, which this used to allow for the appliance
 *    by name. E2E (self-hosted) builds `app` by name and runs `up` without
 *    `--build`, and no document, script or appliance E2E test gives a command
 *    that rebuilds the database's image, a command continued over several
 *    lines read whole: that runner's Docker is the managed stacks' too, and
 *    once the two FROMs meet, so do the two names;
 *  - the integration tests start the Dockerfile's base as uid 70, so every
 *    run initialises a new volume the way the stacks now do;
 *  - `db-roles.sh` and `stand-up-live.sh`, which ask the database over the
 *    stack's network with the image the stack's postgres runs, read the built
 *    image from managed.yml: their sed matched `image: postgres:` only, and a
 *    built image would have left them with nothing to ask with.
 */

import { describe, it, expect } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LineCounter, parse as parseYaml, parseDocument } from 'yaml';
import { COMPOSE_FILES, builtTag, dockerfileBase, parseRef, readImages } from './idp-pin-watch.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(REPO_ROOT, rel), 'utf8');

const DOCKERFILE = 'deploy/compose/postgres/Dockerfile';
/** The appliance's (0146 T15b): the same instructions on the appliance's own base. */
const APPLIANCE_DOCKERFILE = 'deploy/selfhost/postgres/Dockerfile';

/** Every Postgres service of the deploy/compose files, which run the build. */
const BUILT = ['deploy/compose/managed.yml:postgres', 'deploy/compose/dev.yml:postgres'];

/**
 * The appliance's compose files: `compose.yml` and every override layered on
 * it (`compose.dev.yml`, `compose.pglite.yml`, `compose.drill.yml`), read
 * from the directory, so a new override is read too.
 */
const APPLIANCE_FILES = readdirSync(join(REPO_ROOT, 'deploy/selfhost'))
  .filter((name) => /^compose(\.[\w-]+)?\.ya?ml$/.test(name))
  .sort()
  .map((name) => `deploy/selfhost/${name}`);

/** One build: its Dockerfile, the services that run it, and what else reads its name. */
interface Build {
  readonly dockerfile: string;
  readonly built: readonly string[];
  /** Said at the end of a stale-name failure: who else names the image, so the `sed` is all there is to do. */
  readonly readers: string;
}

const MANAGED: Build = {
  dockerfile: DOCKERFILE,
  built: BUILT,
  readers: "Nothing else names it: db-roles.sh and stand-up-live.sh read managed.yml's, and the image scan and the pin watch read the Dockerfile.",
};

const APPLIANCE: Build = {
  dockerfile: APPLIANCE_DOCKERFILE,
  built: ['deploy/selfhost/compose.yml:postgres'],
  readers:
    "Nothing else names it: the image scan reads the Dockerfile, and an appliance's next `up -d` builds the new name. Dispatch E2E (self-hosted) on the branch.",
};

interface Service {
  image?: string;
  build?: string | { context?: string; dockerfile?: string };
  pull_policy?: string;
  user?: string | number;
}

/** A compose file's services. `logLevel: 'error'`: compose.pglite.yml carries Compose's own `!reset` tag, unknown to YAML. */
function services(file: string, text = read(file)): Record<string, Service> {
  return ((parseYaml(text, { logLevel: 'error' }) as { services?: Record<string, Service | null> }).services ?? {}) as Record<string, Service>;
}

/**
 * The Alpine line both databases' base is built on, named in its tag
 * (`18.7-alpine3.24`) since 2026-12-21, the owner's option A: the bare
 * `18.7-alpine` follows Alpine's newest line, and moved to 3.25. Another line
 * is another musl and ICU under the existing databases' indexes: a decision
 * of its own, read against both first, which moves this with the FROMs.
 */
const ALPINE_LINE = '3.24';

/** What is wrong with the Dockerfile, in words; empty when it holds. */
function dockerfileProblems(text: string): string[] {
  const problems: string[] = [];
  let base: ReturnType<typeof dockerfileBase> | null = null;
  try {
    base = dockerfileBase(text);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  if (base) {
    if (base.repo !== 'postgres') problems.push(`it builds on ${base.repo}, not the official postgres image`);
    const line = /^\d+\.\d+-alpine(\d+\.\d+)?$/.exec(base.tag);
    if (!line) {
      problems.push(`its base is ${base.tag}: the exact version on Alpine (\`18.7-alpine${ALPINE_LINE}\`), whose musl collates as the existing databases were made`);
    } else if (line[1] === undefined) {
      problems.push(`its base is ${base.tag}, which names no Alpine line and follows Alpine's newest: name the line, \`-alpine${ALPINE_LINE}\` (the owner's option A, 2026-12-21)`);
    } else if (line[1] !== ALPINE_LINE) {
      problems.push(`its base is ${base.tag}, on Alpine ${line[1]}, not ${ALPINE_LINE}: another line is another musl and ICU under the existing databases, the owner's decision, and ALPINE_LINE moves with it`);
    }
  }
  const instructions = text.split('\n').filter((l) => !/^\s*(#|$)/.test(l));
  const rm = instructions.findIndex((l) => /^RUN\s+rm\s+\/usr\/local\/bin\/gosu\s*$/.test(l));
  if (rm < 0) problems.push('no `RUN rm /usr/local/bin/gosu` (a plain rm, so a base without gosu fails the build)');
  const users = instructions.map((l, i) => ({ l, i })).filter(({ l }) => /^USER\s/i.test(l));
  if (users.length !== 1 || !/^USER\s+70:70\s*$/.test(users[0]!.l)) {
    problems.push(`its USER lines are ${JSON.stringify(users.map((u) => u.l))}, not one \`USER 70:70\``);
  } else if (rm >= 0 && users[0]!.i < rm) {
    problems.push('USER 70:70 comes before the rm, which needs root');
  }
  for (const name of ['PSQL_HISTORY', 'HISTFILE']) {
    if (!instructions.some((l) => new RegExp(`^ENV\\s+${name}=/tmp/\\S+\\s*$`).test(l))) {
      problems.push(`no \`ENV ${name}=/tmp/…\`: uid 70's home is the data volume, where an interactive session would leave its history`);
    }
  }
  // The name hashes the instruction lines and nothing else (builtTag), so nothing else may change what is built.
  for (const line of text.split('\n')) {
    if (!/^\s*#\s*[a-z][a-z0-9]*\s*=/i.test(line)) break;
    problems.push(`\`${line}\` is a parser directive: it changes the build, and the image's name skips it as a comment. Remove it`);
  }
  for (const line of instructions) {
    if (/^(COPY|ADD)\s/i.test(line) || /--mount\b/i.test(line)) {
      problems.push(`\`${line}\` reads files or an image the image's name does not hash, so they could change under the same name. Write what it needs into an instruction line`);
    }
  }
  problems.push(...apkProblems(text));
  return problems;
}

/**
 * Each instruction, its continued lines joined as the builder joins them,
 * comment lines left out; a heredoc's lines come one by one, so whatever runs
 * in one is read too.
 */
function instructionLines(text: string): string[] {
  const lines: string[] = [];
  let current: string | null = null;
  for (const line of text.split('\n')) {
    if (/^\s*#/.test(line) || (current === null && !line.trim())) continue;
    const continued = /\\\s*$/.test(line);
    current = (current ?? '') + line.replace(/\\\s*$/, '');
    if (!continued) {
      lines.push(current);
      current = null;
    }
  }
  if (current !== null) lines.push(current);
  return lines;
}

/**
 * apk wherever the shell could run it: as a word of its own, bare or by its
 * path (`/sbin/apk`), after anything but a word, a dot or a hyphen, so after
 * `RUN`, `;`, `&&`, `|`, `(`, `{`, `!`, `if`, `xargs` or a quote alike. A
 * path through apk's own directories (`/lib/apk/db/installed`) is no command:
 * `apk` there is followed by a slash.
 */
const APK_COMMAND = /(?:^|[^\w.-])(?:\/[\w./-]*\/)?apk\s+(\S+)([^;&|)}]*)/g;

/**
 * The packages an `apk add` takes at a floor, `'name>=version'`, and at
 * nothing else: BusyBox's three, since 2026-12-20 (the header above). Every
 * other package is taken at one exact version.
 */
const FLOORED: ReadonlySet<string> = new Set(['busybox', 'busybox-binsh', 'ssl_client']);
/**
 * The floor of BusyBox's three: the build with Alpine's fixes for
 * CVE-2026-38754 and CVE-2026-124747 (and CVE-2026-140044 before them), since
 * 2026-12-21; 1.37.0-r32 from 2026-12-20.
 */
const FLOOR = '1.37.0-r35';
/** Why one of BusyBox's three is taken at a floor and at nothing else. */
const WHY_A_FLOOR =
  "Alpine's mirror keeps only a package's newest build, and on 2026-12-20 its x86_64 index served 1.37.0-r35 of BusyBox's three and its aarch64 index 1.37.0-r32, so no exact build installed on both platforms; a bare name keeps whatever the base has";

/**
 * What the Dockerfile asks of apk that the image's name would not say: a
 * package without its exact version, an option that reaches further than the
 * named versions, or a subcommand that changes what is installed by the day.
 * Anything the line does not let it read as one of the two forms it allows,
 * `apk add --no-cache name=1.2.3-r0 …`, with a quoted floor
 * (`'name>=1.2.3-r0'`) for FLOORED and for nothing else, and `apk version
 * -t`, is refused, so a message the RUN prints must not say "apk" before a
 * space.
 */
function apkProblems(text: string): string[] {
  const problems: string[] = [];
  for (const line of instructionLines(text)) {
    for (const m of line.matchAll(APK_COMMAND)) {
      const [subcommand, rest] = [m[1]!, m[2]!];
      if (subcommand === 'version') {
        if (!/^\s+(-t|--test)\s/.test(rest)) problems.push(`\`apk version${rest.trimEnd()}\`: apk compares versions here with \`-t\` and does nothing else`);
        continue;
      }
      if (subcommand.startsWith('-')) {
        problems.push(`\`apk ${subcommand}\`: an option before the subcommand, where this guard does not read it. Write \`apk add --no-cache name=1.2.3-r0\``);
        continue;
      }
      if (subcommand !== 'add') {
        problems.push(`\`apk ${subcommand}\` changes what is installed by what Alpine's mirror holds that day, which the image's name does not say. Name each package at its exact version in an \`apk add --no-cache\``);
        continue;
      }
      const unquoted = (w: string) => w.replace(/^(['"])(.*)\1$/, '$2');
      const raw = rest.trim().split(/\s+/).filter(Boolean);
      const options = raw.map(unquoted).filter((w) => w.startsWith('-'));
      const packages = raw.filter((w) => !unquoted(w).startsWith('-'));
      for (const option of options.filter((o) => o !== '--no-cache')) {
        problems.push(`\`apk add ${option}\`: an option beyond --no-cache reaches past the versions the line names (--upgrade moves their dependencies too; a repository of its own, or an unsigned one, is a source the name does not carry)`);
      }
      if (!options.includes('--no-cache')) problems.push('`apk add` without --no-cache leaves the index it fetched in the image');
      if (!packages.length) problems.push('`apk add` names no package on its line (a list piped or read in is one the name does not say)');
      for (const pkg of packages) {
        const word = unquoted(pkg);
        const floor = /^(['"])([a-z0-9][a-z0-9._+-]*)>=\d[0-9a-z._]*-r\d+\1$/.exec(pkg);
        const exact = /^([a-z0-9][a-z0-9._+-]*)=\d[0-9a-z._]*-r\d+$/.exec(word);
        const name = floor?.[2] ?? exact?.[1] ?? /^([a-z0-9][a-z0-9._+-]*)/.exec(word)?.[1] ?? word;
        if (FLOORED.has(name)) {
          if (floor) continue;
          if (/^[a-z0-9][a-z0-9._+-]*>=/.test(pkg)) problems.push(`\`apk add\` takes \`${pkg}\` unquoted: the shell reads its \`>\` as a redirection, and apk gets the bare name. Quote the floor (\`'${name}>=1.2.3-r0'\`)`);
          else problems.push(`\`apk add\` takes \`${word}\`, not a floor (\`'${name}>=1.2.3-r0'\`, quoted): ${WHY_A_FLOOR}`);
        } else if (!exact) {
          problems.push(`\`apk add\` takes \`${word}\`, not one exact version (\`name=1.2.3-r0\`): a floor, or no version, builds whatever Alpine's mirror holds that day under the same name`);
        }
      }
    }
  }
  return problems;
}

/**
 * The base's packages as the RUN reads them, from /lib/apk/db/installed: a
 * model of the base, `postgres:18.7-alpine3.24` of 2026-12-16 (`35e90594…`),
 * and not a reading of it. The three it moves, older than its floor, and five
 * it must leave alone: musl and ICU, which the collation rests on, at the
 * builds the 18.7 base carried before (the Dockerfiles' headers), and libxml2
 * and OpenSSL's two at the builds the Dockerfiles' RUNs took from Alpine's
 * mirror until 2026-12-21. The builds of the pull request that made the move
 * read the real base, on both platforms.
 */
const BASE_PACKAGES: Readonly<Record<string, string>> = {
  busybox: '1.37.0-r31',
  'busybox-binsh': '1.37.0-r31',
  'icu-libs': '78.1-r0',
  libcrypto3: '3.5.10-r0',
  libssl3: '3.5.10-r0',
  libxml2: '2.13.9-r5',
  musl: '1.2.6-r3',
  ssl_client: '1.37.0-r31',
};

/**
 * Alpine's mirror as the stand-in apk serves it: one build of each package,
 * its newest. `busybox` is the build of BusyBox's three, which is all a RUN
 * of the two Dockerfiles asks for since 2026-12-21; `rest` serves any other package a case asks.
 */
const served = (busybox: string, rest: Readonly<Record<string, string>> = {}): Record<string, string> => ({
  busybox,
  'busybox-binsh': busybox,
  ssl_client: busybox,
  ...rest,
});
/** Alpine's x86_64 and aarch64 indexes since the evening of 2026-12-20: BusyBox's three at 1.37.0-r35 (#2436's builds took it on both platforms). */
const SERVED = served('1.37.0-r35');
/** A later build than the floor, which the mirror will serve one day in r35's place: the floor takes it. */
const LATER = served('1.37.0-r36');
/** An index that serves only 1.37.0-r32, the floor until 2026-12-21, as Alpine's aarch64 index did on the morning of 2026-12-20: older than the floor. */
const BEHIND = served('1.37.0-r32');

/**
 * A stand-in for apk in a RUN's shell. `version -t` compares as apk does for
 * the versions these tests give it. `add` reads Alpine's mirror from APK_STUB_INDEX,
 * one build of each package, as the mirror keeps them: a package already
 * installed at what is asked stays, as apk keeps it without `--upgrade`;
 * otherwise `name=version` takes the mirror's build only if it is that
 * version, and `name>=version` only if it is that version or later. Anything
 * else fails as apk fails, in apk's words, before anything is installed. In
 * `stale` it says yes and installs nothing, an add that left the base's.
 */
const APK_STUB = String.raw`const fs = require('node:fs');
const [command, ...args] = process.argv.slice(2);
fs.appendFileSync(process.env.APK_STUB_LOG, [command, ...args].join(' ') + '\n');
const compare = (a, b) => a.localeCompare(b, 'en', { numeric: true });
if (command === 'version' && args[0] === '-t') {
  const c = compare(args[1], args[2]);
  process.stdout.write(c < 0 ? '<\n' : c > 0 ? '>\n' : '=\n');
  process.exit(0);
}
if (command === 'add') {
  const index = JSON.parse(process.env.APK_STUB_INDEX);
  const line = (name) => new RegExp('^(P:' + name.replace(/[.+]/g, '\\$&') + '\\nV:)(.*)$', 'm');
  let db = fs.readFileSync(process.env.APK_STUB_DB, 'utf8');
  const moves = [];
  const broken = [];
  for (const arg of args.filter((a) => !a.startsWith('-'))) {
    const asked = /^([a-z0-9][a-z0-9._+-]*)(>=|=)(.+)$/.exec(arg);
    if (!asked) {
      process.stderr.write('the stand-in apk takes name=version or name>=version, not ' + arg + '\n');
      process.exit(2);
    }
    const [, name, op, version] = asked;
    const fits = (v) => v !== undefined && (op === '=' ? v === version : compare(v, version) >= 0);
    const have = line(name).exec(db)?.[2];
    if (fits(have)) continue;
    if (fits(index[name])) moves.push([name, index[name]]);
    else broken.push('  ' + name + '-' + (have ?? index[name]) + ':\n    breaks: world[' + arg + ']\n');
  }
  if (broken.length) {
    process.stderr.write('ERROR: unable to select packages:\n' + broken.join(''));
    process.exit(1);
  }
  if (process.env.APK_STUB_MODE === 'stale') process.exit(0);
  for (const [name, version] of moves) db = db.replace(line(name), '$1' + version);
  fs.writeFileSync(process.env.APK_STUB_DB, db);
  process.exit(0);
}
process.stderr.write('the stand-in apk has no ' + command + '\n');
process.exit(2);
`;

/** Each RUN of the Dockerfile that asks apk to add, in order, as a build hands it to /bin/sh. */
function apkRunsOf(dockerfile: string): string[] {
  return instructionLines(dockerfile)
    .filter((l) => /^RUN\s/.test(l) && /\bapk add\b/.test(l))
    .map((l) => l.replace(/^RUN\s+/, ''));
}

/** The RUN that takes BusyBox's three: the one whose apk add names busybox. */
function busyboxRunOf(dockerfile: string): string {
  const runs = apkRunsOf(dockerfile).filter((r) => /\bapk add --no-cache [^;]*\bbusybox\b/.test(r));
  expect(runs, 'the Dockerfile has not one RUN that asks apk for busybox').toHaveLength(1);
  return runs[0]!;
}

/**
 * Runs `runs` in order on one package database of `base`, as a build does,
 * and stops at the first that fails, with the stand-in apk serving `index`
 * (in `stale` it installs nothing): what the last one run exited with, what
 * they said, what they asked apk and what they left installed. Each runs in
 * a directory of its own, so a RUN that writes a file writes it there.
 */
function runApk(runs: readonly string[], index: Readonly<Record<string, string>>, base: Readonly<Record<string, string>> = BASE_PACKAGES, mode: 'ok' | 'stale' = 'ok') {
  const dir = mkdtempSync(join(tmpdir(), 'database-apk-'));
  try {
    mkdirSync(join(dir, 'bin'));
    writeFileSync(join(dir, 'bin/package.json'), '{"type":"commonjs"}\n');
    writeFileSync(join(dir, 'bin/apk'), `#!${process.execPath}\n${APK_STUB}`, { mode: 0o755 });
    writeFileSync(join(dir, 'installed'), Object.entries(base).map(([name, version]) => `P:${name}\nV:${version}\nA:x86_64\n`).join('\n'));
    writeFileSync(join(dir, 'log'), '');
    const env = {
      PATH: `${join(dir, 'bin')}:${process.env['PATH'] ?? ''}`,
      LC_ALL: 'C',
      APK_STUB_MODE: mode,
      APK_STUB_INDEX: JSON.stringify(index),
      APK_STUB_DB: join(dir, 'installed'),
      APK_STUB_LOG: join(dir, 'log'),
    };
    let status: number | null = 0;
    let stdout = '';
    let stderr = '';
    for (const run of runs) {
      const script = run.replaceAll('/lib/apk/db/installed', join(dir, 'installed'));
      expect(script, 'a RUN reads a package database this test did not stand in for').not.toContain('/lib/apk/');
      const ran = spawnSync('sh', ['-c', script], { cwd: dir, encoding: 'utf8', env });
      status = ran.status;
      stdout += ran.stdout;
      stderr += ran.stderr;
      if (status !== 0) break;
    }
    const installed = Object.fromEntries([...readFileSync(join(dir, 'installed'), 'utf8').matchAll(/^P:(.+)\nV:(.+)$/gm)].map((m) => [m[1]!, m[2]!]));
    return { status, stdout, stderr, asked: readFileSync(join(dir, 'log'), 'utf8'), installed };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The 1-based line of a service's `image:` in a compose file's text. */
function imageLine(text: string, service: string): number {
  const lineCounter = new LineCounter();
  const node = parseDocument(text, { lineCounter }).getIn(['services', service, 'image'], true) as { range?: [number, number, number] } | undefined;
  return node?.range ? lineCounter.linePos(node.range[0]).line : 0;
}

const escapeForSed = (s: string) => s.replace(/[.[\]\\*^$#]/g, '\\$&');

/**
 * The one failure for a Dockerfile whose instructions moved past the name the
 * compose files give its build: which lines, and the command that moves them.
 */
function staleNames(stale: ReadonlyArray<{ key: string; line: number; image: string }>, want: string, build: Build): string {
  const files = [...new Set(stale.map((s) => s.key.split(':')[0]!))];
  const olds = [...new Set(stale.map((s) => s.image))];
  return [
    `${build.dockerfile}'s instructions changed, so the image it builds is named ${want} now, and ${stale.length} image line(s) still give the old name:`,
    ...stale.map((s) => `  ${s.key.split(':')[0]}:${s.line} (${s.key.split(':')[1]}): ${s.image}`),
    'Compose builds an image only where its name is missing, so under the old name every stack that has it keeps running the old build, and on a',
    "shared daemon one stack's build of the new Dockerfile would be the other's too. Write the new name on those lines, from the repository's root:",
    `  sed -i ${olds.map((o) => `-e 's#${escapeForSed(o)}#${want}#'`).join(' ')} ${files.join(' ')}`,
    build.readers,
    "The twelve hex digits are the SHA-256 of the Dockerfile's instruction lines, comments and blank lines left out:",
    `  grep -Ev '^[[:space:]]*(#|$)' ${build.dockerfile} | sha256sum | cut -c1-12`,
  ].join('\n');
}

/**
 * What is wrong with the Postgres services of one build's compose files (the
 * deploy/compose stacks', or the appliance's with `APPLIANCE`); empty when
 * they hold.
 */
function composeProblems(texts: Readonly<Record<string, string>>, dockerfile: string, build: Build = MANAGED): string[] {
  const problems: string[] = [];
  const want = `localhost/postgres:${builtTag(dockerfile)}`;
  const found: string[] = [];
  const stale: Array<{ key: string; line: number; image: string }> = [];
  // An override layered on a built service names no image of its own (compose.pglite.yml's
  // `profiles`), and may not put back what the build's name and USER stand for.
  const builtNames = new Set(build.built.map((k) => k.split(':')[1]!));
  for (const [file, text] of Object.entries(texts)) {
    for (const [name, svc] of Object.entries(services(file, text))) {
      const key = `${file}:${name}`;
      const image = svc.image ? parseRef(svc.image) : null;
      if (image?.repo === 'postgres') {
        problems.push(`${key} runs ${svc.image}, which starts as root and carries gosu: run ${want}, built from ./postgres`);
        continue;
      }
      if (!image && builtNames.has(name) && svc) {
        if (svc.user !== undefined && !/^70(:70)?$/.test(String(svc.user))) problems.push(`${key}, an override, runs ${name} as ${String(svc.user)}, not uid 70`);
        if (svc.build !== undefined) problems.push(`${key}, an override, gives ${name} a build of its own, which the name ${want} does not carry`);
        if (svc.pull_policy !== undefined) problems.push(`${key}, an override, sets ${name}'s pull_policy to ${String(svc.pull_policy)}: no registry serves ${want}`);
        continue;
      }
      if (image?.repo !== 'localhost/postgres') continue;
      found.push(key);
      if (svc.image !== want) stale.push({ key, line: imageLine(text, name), image: svc.image! });
      if (typeof svc.build === 'object' && svc.build !== null) {
        problems.push(
          `${key}'s build: is a mapping (${Object.keys(svc.build).join(', ')}): args, a target or a Dockerfile of its own are inputs the image's name does not carry. Write \`build: ./postgres\``,
        );
      } else if (svc.build !== './postgres') {
        problems.push(`${key} is built from ${String(svc.build)}, not ./postgres`);
      }
      if (svc.pull_policy !== 'never') {
        problems.push(`${key} has pull_policy ${String(svc.pull_policy)}, not never: no registry serves ${want}, so \`docker compose pull\` fails on it and \`up\` asks the host's own port 443 before it builds`);
      }
      if (svc.user !== undefined && !/^70(:70)?$/.test(String(svc.user))) problems.push(`${key} runs as ${String(svc.user)}, not uid 70`);
    }
  }
  if (stale.length) problems.push(staleNames(stale, want, build));
  const missing = build.built.filter((k) => !found.includes(k));
  const extra = found.filter((k) => !build.built.includes(k));
  if (missing.length) problems.push(`not built: ${missing.join(', ')}`);
  if (extra.length) problems.push(`built, and not in this guard's list: ${extra.join(', ')}`);
  return problems;
}

const composeTexts = Object.fromEntries(COMPOSE_FILES.map((f) => [f, read(f)]));
const applianceTexts = Object.fromEntries(APPLIANCE_FILES.map((f) => [f, read(f)]));

describe('the Postgres of the deploy/compose stacks starts as uid 70, from an image without gosu', () => {
  it('the Dockerfile builds the official image by digest, without gosu, as uid 70', () => {
    expect(dockerfileProblems(read(DOCKERFILE))).toEqual([]);
  });

  it('refuses each way the Dockerfile could go back', () => {
    const real = read(DOCKERFILE);
    const swap = (from: RegExp, to: string) => {
      const text = real.replace(from, to);
      expect(text, `${String(from)} matched nothing`).not.toBe(real);
      return dockerfileProblems(text);
    };
    expect(swap(/^RUN rm \/usr\/local\/bin\/gosu$/m, 'RUN rm -f /usr/local/bin/gosu')).toEqual([expect.stringContaining('RUN rm /usr/local/bin/gosu')]);
    expect(swap(/^USER 70:70$/m, 'USER root')).toEqual([expect.stringContaining('not one `USER 70:70`')]);
    expect(swap(/^USER 70:70$/m, '')).toEqual([expect.stringContaining('not one `USER 70:70`')]);
    expect(swap(/^ENV PSQL_HISTORY=.*$/m, '')).toEqual([expect.stringContaining('ENV PSQL_HISTORY')]);
    expect(swap(/^FROM postgres:(\d+\.\d+)-alpine3\.24@/m, 'FROM postgres:$1-trixie@')).toEqual([expect.stringContaining('on Alpine')]);
    // The tag without its Alpine line follows Alpine's newest, 3.25 since 2026-12; and another line is another decision (2026-12-21).
    expect(swap(/^FROM postgres:(\d+\.\d+)-alpine3\.24@/m, 'FROM postgres:$1-alpine@')).toEqual([expect.stringContaining('names no Alpine line')]);
    expect(swap(/^FROM postgres:(\d+\.\d+)-alpine3\.24@/m, 'FROM postgres:$1-alpine3.25@')).toEqual([expect.stringContaining('on Alpine 3.25, not 3.24')]);
    expect(swap(/^FROM (\S+)@sha256:[0-9a-f]{64}$/m, 'FROM $1')).toEqual([expect.stringContaining('carries no tag and digest')]);
    // What the builder reads and the name does not hash: a parser directive, the context, another image.
    expect(dockerfileProblems(`# syntax=docker/dockerfile:1\n${real}`)).toEqual([expect.stringContaining('`# syntax=docker/dockerfile:1` is a parser directive')]);
    expect(dockerfileProblems(`# escape=\`\n${real}`)).toEqual([expect.stringContaining('is a parser directive')]);
    expect(dockerfileProblems(`${real}\n# check=skip=all\n`), 'a directive below the first line is a comment, to the builder too').toEqual([]);
    for (const line of ['COPY postgresql.conf /etc/postgresql/', 'ADD https://example.org/x.tar.gz /tmp/', 'COPY --from=busybox:1.37 /bin/busybox /bin/', 'RUN --mount=type=bind,target=/src true']) {
      expect(dockerfileProblems(real.replace(/^(USER 70:70)$/m, `${line}\n$1`)), line).toEqual([expect.stringContaining(`\`${line}\` reads files or an image`)]);
    }
    // Alpine's packages (0119): the RUN that took four of them went with 18.7's base, which carries every
    // fix (2026-11-13). From 2026-11-21 one RUN took libxml2 again (workplan 0166 T3, D3), 2.13.9-r5 from 2026-11-26,
    // from 2026-12-01 a second took OpenSSL's two libraries, 3.5.10-r0 (0119, CVE-2026-124709), and since 2026-12-02
    // a third takes BusyBox's three packages (0119), at a floor since 2026-12-20, of 1.37.0-r35 since 2026-12-21. The
    // first two went on 2026-12-21, with the move to the base's 3.24 build of 2026-12-16. Whatever comes back takes
    // each package at the exact version its line names, BusyBox's three at their floor, and nothing that moves with the
    // day past them.
    const added = (run: string) => dockerfileProblems(real.replace(/^(USER 70:70)$/m, `${run}\n$1`));
    const apkRuns = instructionLines(real).filter((l) => /(?:^|[^\w.-])apk\s/.test(l));
    expect(
      apkRuns.map((l) => [...l.matchAll(/\bapk add --no-cache ([^;]+);/g)].flatMap((m) => m[1]!.trim().split(/\s+/))),
      "the Dockerfile takes Alpine's packages: the self-host quickstart, docs/testing.md, deploy/selfhost/README.md and docs/managed-bring-up.md say which, and this guard's header says what it reads. The libxml2 RUN and the OpenSSL RUN went on 2026-12-21, with the move to the base's 3.24 build; when it carries busybox, busybox-binsh and ssl_client 1.37.0-r35 or later, the BusyBox RUN goes (its THE WAY OUT), and so does its entry in this guard",
    ).toEqual([["'busybox>=1.37.0-r35'", "'busybox-binsh>=1.37.0-r35'", "'ssl_client>=1.37.0-r35'"]]);
    // The BusyBox RUN for each of its three packages, at a floor, as the web image's BusyBox RUN reads them: before the
    // add each must be older than 1.37.0-r35, after it 1.37.0-r35 or later, which it prints.
    expect(apkRuns[0], 'the BusyBox RUN reads the three versions before the add and refuses any not older than 1.37.0-r35').toMatch(
      /for pkg in busybox busybox-binsh ssl_client; do +was="\$\(installed "\$pkg"\)"; +if \[ -z "\$was" \] \|\| \[ "\$\(apk version -t "\$was" 1\.37\.0-r35\)" != '<' \]; then [^;]*; exit 1; fi; +done; +apk add --no-cache 'busybox>=1\.37\.0-r35' 'busybox-binsh>=1\.37\.0-r35' 'ssl_client>=1\.37\.0-r35';/,
    );
    expect(apkRuns[0], 'and the three after it, which must be 1.37.0-r35 or later, and says which it took').toMatch(
      /; +for pkg in busybox busybox-binsh ssl_client; do +now="\$\(installed "\$pkg"\)"; +if \[ -z "\$now" \] \|\| \[ "\$\(apk version -t "\$now" 1\.37\.0-r35\)" = '<' \]; then [^;]*; exit 1; fi; +echo "\$pkg \$now"; +done$/,
    );
    expect(apkRuns[0], "and reads them from apk's own database").toMatch(/\/lib\/apk\/db\/installed/);
    const pinned ='apk add --no-cache krb5-libs=1.22.3-r0 libxslt=1.1.43-r4';
    const apk = (to: string) => added(`RUN ${to}`);
    expect(apk(pinned), 'each package at its exact version, with --no-cache').toEqual([]);
    expect(apk(pinned.replace('krb5-libs=1.22.3-r0', "'krb5-libs>=1.22.3-r0'"))).toEqual([expect.stringContaining('takes `krb5-libs>=1.22.3-r0`, not one exact version')]);
    expect(apk(pinned.replace('libxslt=1.1.43-r4', 'libxslt'))).toEqual([expect.stringContaining('takes `libxslt`, not one exact version')]);
    expect(apk('apk add --no-cache krb5-libs=1.22.3-r0 libxslt~1.1')).toEqual([expect.stringContaining('takes `libxslt~1.1`, not one exact version')]);
    // BusyBox's three at their floor, quoted, and at nothing else (2026-12-20); every other package at one exact version.
    expect(apk(`apk add --no-cache 'busybox>=${FLOOR}' "ssl_client>=${FLOOR}"`), 'BusyBox at its floor, in either quotes').toEqual([]);
    const exactBusybox = apk(`apk add --no-cache busybox=${FLOOR}`);
    expect(exactBusybox).toEqual([expect.stringContaining(`takes \`busybox=${FLOOR}\`, not a floor`)]);
    expect(exactBusybox[0], 'and says why').toContain('no exact build installed on both platforms');
    expect(apk(`apk add --no-cache busybox-binsh>=${FLOOR}`)).toEqual([expect.stringContaining(`takes \`busybox-binsh>=${FLOOR}\` unquoted`)]);
    expect(apk('apk add --no-cache ssl_client')).toEqual([expect.stringContaining('takes `ssl_client`, not a floor')]);
    for (const option of ['--upgrade', '-u', '--repository=https://dl-cdn.alpinelinux.org/alpine/edge/main', '--allow-untrusted']) {
      expect(apk(`apk add --no-cache ${option} krb5-libs=1.22.3-r0`), option).toEqual([expect.stringContaining(`\`apk add ${option}\`: an option beyond --no-cache`)]);
    }
    expect(apk('apk add krb5-libs=1.22.3-r0')).toEqual(['`apk add` without --no-cache leaves the index it fetched in the image']);
    expect(apk('apk upgrade --no-cache')).toEqual([expect.stringContaining('`apk upgrade` changes what is installed')]);
    expect(apk(`apk update && ${pinned}`)).toEqual([expect.stringContaining('`apk update` changes what is installed')]);
    expect(apk('[ "$(apk version -t 1.22.2-r1 1.22.3-r0)" = "<" ]'), 'a comparison').toEqual([]);
    expect(apk('apk version krb5-libs'), 'a version that is no comparison').toEqual([expect.stringContaining('`apk version krb5-libs`: apk compares versions here with `-t`')]);
    // Every way the shell could run apk, in a RUN of its own (the review of #1758, 2026-10-31).
    for (const [run, problem] of [
      ['RUN apk add --no-cache zlib', 'takes `zlib`, not one exact version'],
      ['RUN /sbin/apk add --no-cache zlib', 'takes `zlib`, not one exact version'],
      ['RUN if apk add --no-cache zlib; then true; fi', 'takes `zlib`, not one exact version'],
      ['RUN { apk add --no-cache zlib; }', 'takes `zlib`, not one exact version'],
      ["RUN sh -c 'apk add --no-cache zlib'", "takes `zlib'`, not one exact version"],
      ['RUN ! apk upgrade --no-cache', '`apk upgrade` changes what is installed'],
      ['RUN echo zlib | xargs apk add --no-cache', '`apk add` names no package on its line'],
      ['RUN apk --no-cache add zlib', '`apk --no-cache`: an option before the subcommand'],
      ['RUN true && \\\n    apk del libcurl', '`apk del` changes what is installed'],
      ['RUN <<EOF\napk upgrade\nEOF', '`apk upgrade` changes what is installed'],
    ] as const) {
      expect(added(run), run).toEqual([expect.stringContaining(problem)]);
    }
    // Paths through apk's own directories are no command.
    expect(added('RUN test -s /lib/apk/db/installed && test -d /etc/apk/keys')).toEqual([]);
    // USER moved above the rm: the build's rm would run as uid 70, and fail.
    const moved = real.replace(/^USER 70:70\n/m, '').replace(/^(RUN rm \/usr\/local\/bin\/gosu)$/m, 'USER 70:70\n$1');
    expect(dockerfileProblems(moved)).toEqual(['USER 70:70 comes before the rm, which needs root']);
  });

  // THE INDEXES (2026-12-21). Alpine's mirror keeps only a package's newest build, and each platform's index is its own:
  // on the morning of 2026-12-20 x86_64's served BusyBox's three at 1.37.0-r35 and aarch64's still at r32, and since
  // that evening both serve r35. The floor is r35 since 2026-12-21, so an index that serves only r32 builds nothing.
  // Each RUN that asks apk for packages is run in order, as a build runs them, for both Dockerfiles, on the base's
  // packages as BASE_PACKAGES models its 3.24 build of 2026-12-16.
  for (const dockerfile of [DOCKERFILE, APPLIANCE_DOCKERFILE]) {
    it(`${dockerfile}: an index that serves 1.37.0-r35 of BusyBox's three, as both of Alpine's indexes do since 2026-12-20: the build takes r35 and nothing else`, () => {
      const both = runApk(apkRunsOf(read(dockerfile)), SERVED);
      expect(both.asked, 'apk is asked for the floor').toContain(`add --no-cache busybox>=${FLOOR} busybox-binsh>=${FLOOR} ssl_client>=${FLOOR}\n`);
      expect(both.asked.split('\n').filter((l) => l.startsWith('add ')), 'apk is asked to add once').toHaveLength(1);
      expect(both.stderr).toBe('');
      expect(both.status).toBe(0);
      expect(both.installed).toEqual({ ...BASE_PACKAGES, ...SERVED });
      for (const name of FLOORED) expect(both.stdout, `the RUN does not say which build of ${name} it took`).toContain(`${name} 1.37.0-r35\n`);
    });

    it(`${dockerfile}: an index that serves a later build than the floor, 1.37.0-r36: the same floor takes it`, () => {
      const later = runApk(apkRunsOf(read(dockerfile)), LATER);
      expect(later.stderr).toBe('');
      expect(later.status).toBe(0);
      expect(later.installed).toEqual({ ...BASE_PACKAGES, ...LATER });
      for (const name of FLOORED) expect(later.stdout, `the RUN does not say which build of ${name} it took`).toContain(`${name} 1.37.0-r36\n`);
    });

    it(`${dockerfile}: an index that serves only 1.37.0-r32, the floor until 2026-12-21: the BusyBox RUN is refused at the add, with the floor named`, () => {
      const behind = runApk(apkRunsOf(read(dockerfile)), BEHIND);
      expect(behind.status).not.toBe(0);
      for (const name of FLOORED) expect(behind.stderr, name).toContain(`breaks: world[${name}>=${FLOOR}]`);
      expect(behind.installed, "BusyBox's three stay the base's, and nothing else is taken").toEqual(BASE_PACKAGES);
      expect(behind.stdout).not.toMatch(/^busybox /m);
    });

    it(`${dockerfile}: a base that carries 1.37.0-r32 of the three, the floor until 2026-12-21: older than the floor, so the build takes r35`, () => {
      const r32 = { ...BASE_PACKAGES, busybox: '1.37.0-r32', 'busybox-binsh': '1.37.0-r32', ssl_client: '1.37.0-r32' };
      const moved = runApk(apkRunsOf(read(dockerfile)), SERVED, r32);
      expect(moved.stderr).toBe('');
      expect(moved.status).toBe(0);
      expect(moved.installed).toEqual({ ...r32, ...SERVED });
    });
  }

  it('the BusyBox RUN refuses a base that carries the fix and an add that left one below the floor', () => {
    for (const dockerfile of [DOCKERFILE, APPLIANCE_DOCKERFILE]) {
      const run = busyboxRunOf(read(dockerfile));
      for (const name of FLOORED) {
        // The base carries the fix already, at the floor or past it: the RUN goes (THE WAY OUT), before it adds anything.
        for (const carried of [FLOOR, '1.37.0-r36']) {
          const fixed = runApk([run], SERVED, { ...BASE_PACKAGES, [name]: carried });
          expect(fixed.status, `${dockerfile}: ${name} ${carried}`).toBe(1);
          expect(fixed.stderr, `${dockerfile}: ${name} ${carried}`).toContain(`${name} is '${carried}' in the base, not older than ${FLOOR}: the base carries the fix, so this RUN goes (THE WAY OUT, above)`);
          expect(fixed.asked, `${dockerfile}: ${name} ${carried}: it added before it refused`).not.toMatch(/^add /m);
        }
        // A base without it at all: refused too, rather than installing it.
        const { [name]: _gone, ...without } = BASE_PACKAGES;
        const missing = runApk([run], SERVED, without);
        expect(missing.status, `${dockerfile}: no ${name}`).toBe(1);
        expect(missing.stderr, `${dockerfile}: no ${name}`).toContain(`${name} is '' in the base`);
      }
      // An add that said yes and left the three where the base had them: below the floor, refused after it.
      const stale = runApk([run], SERVED, BASE_PACKAGES, 'stale');
      expect(stale.status, dockerfile).toBe(1);
      expect(stale.stderr, dockerfile).toContain(`busybox is '1.37.0-r31' after the add, older than ${FLOOR}`);
      // A check cut out lets what it was for through: the after-check, then the before-check.
      const unchecked = run.replace(`"$(apk version -t "$now" ${FLOOR})" = '<'`, `"$(apk version -t "$now" ${FLOOR})" = 'never'`);
      expect(unchecked, dockerfile).not.toBe(run);
      expect(runApk([unchecked], SERVED, BASE_PACKAGES, 'stale').status, `${dockerfile}: without its after-check the RUN takes an add that left the base's`).toBe(0);
      const unasked = run.replace(`"$(apk version -t "$was" ${FLOOR})" != '<'`, `"$(apk version -t "$was" ${FLOOR})" = 'never'`);
      expect(unasked, dockerfile).not.toBe(run);
      expect(runApk([unasked], SERVED, { ...BASE_PACKAGES, busybox: FLOOR }).stderr, `${dockerfile}: without its before-check the RUN adds on a base that has the fix`).not.toContain('carries the fix');
    }
  });

  it('every Postgres the deploy/compose files run is that build, by the name its instructions give it', () => {
    expect(COMPOSE_FILES).toEqual(['deploy/compose/managed.yml', 'deploy/compose/dev.yml', 'deploy/compose/www.yml']);
    expect(composeProblems(composeTexts, read(DOCKERFILE))).toEqual([]);
  });

  it('refuses the official image back, a name the Dockerfile moved past, another context, and a root user', () => {
    const dockerfile = read(DOCKERFILE);
    const managed = composeTexts['deploy/compose/managed.yml']!;
    const base = dockerfileBase(dockerfile).ref;
    const back = managed.replace(/^(\s*image:\s*)localhost\/postgres:\S+\n(\s*build:\s*\.\/postgres\n)/m, `$1${base}\n`);
    expect(back).not.toBe(managed);
    expect(composeProblems({ ...composeTexts, 'deploy/compose/managed.yml': back }, dockerfile)).toEqual([
      expect.stringContaining('deploy/compose/managed.yml:postgres runs postgres:'),
      'not built: deploy/compose/managed.yml:postgres',
    ]);
    // An instruction changed, and the names did not: compose would keep the old build.
    // One failure, naming every line and the command that moves them; that command is enough.
    const edited = dockerfile.replace(/^(ENV HISTFILE=\S+)$/m, '$1\nENV LANG=en_US.utf8');
    expect(edited).not.toBe(dockerfile);
    const [stale, ...more] = composeProblems(composeTexts, edited);
    expect(more).toEqual([]);
    const next = `localhost/postgres:${builtTag(edited)}`;
    expect(stale).toContain(`${DOCKERFILE}'s instructions changed, so the image it builds is named ${next} now, and ${BUILT.length} image line(s) still give the old name:`);
    const lines = Object.entries(composeTexts).flatMap(([file, text]) =>
      readImages(text)
        .filter((i) => i.repo === 'localhost/postgres')
        .map((i) => `${file}:${i.line} `),
    );
    expect(lines).toHaveLength(BUILT.length);
    for (const at of lines) expect(stale).toContain(at);
    const sed = /^ {2}(sed -i .*)$/m.exec(stale!)?.[1];
    expect(sed, 'the failure gives no sed').toBeTruthy();
    const scratch = mkdtempSync(join(tmpdir(), 'built-name-'));
    try {
      mkdirSync(join(scratch, 'deploy/compose'), { recursive: true });
      for (const [file, text] of Object.entries(composeTexts)) writeFileSync(join(scratch, file), text);
      const ran = spawnSync('sh', ['-c', sed!], { cwd: scratch, encoding: 'utf8' });
      expect(ran.status, ran.stderr).toBe(0);
      const moved = Object.fromEntries(Object.keys(composeTexts).map((file) => [file, readFileSync(join(scratch, file), 'utf8')]));
      expect(composeProblems(moved, edited), 'the sed the failure gives does not move every name').toEqual([]);
      for (const file of Object.keys(composeTexts)) {
        const changed = composeTexts[file]!.split('\n').filter((line, i) => moved[file]!.split('\n')[i] !== line);
        expect(changed.every((line) => /^\s*image:\s*localhost\/postgres:/.test(line)), `the sed changed more than image lines in ${file}`).toBe(true);
      }
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
    // A comment is no instruction, and moves no name.
    expect(composeProblems(composeTexts, `${dockerfile}\n# a note\n`)).toEqual([]);
    const elsewhere = managed.replace(/^(\s*build:\s*)\.\/postgres$/m, '$1./postgres-other');
    expect(composeProblems({ ...composeTexts, 'deploy/compose/managed.yml': elsewhere }, dockerfile)).toEqual([
      'deploy/compose/managed.yml:postgres is built from ./postgres-other, not ./postgres',
    ]);
    // Args, a target, a Dockerfile of its own: inputs the name does not carry.
    const mapped = managed.replace(/^(\s*)build:\s*\.\/postgres$/m, '$1build:\n$1  context: ./postgres\n$1  args:\n$1    PG_EXTRA: "1"');
    expect(mapped).not.toBe(managed);
    expect(composeProblems({ ...composeTexts, 'deploy/compose/managed.yml': mapped }, dockerfile)).toEqual([
      expect.stringContaining("deploy/compose/managed.yml:postgres's build: is a mapping (context, args)"),
    ]);
    const rooted = managed.replace(/^(\s*build:\s*\.\/postgres)$/m, '$1\n    user: root');
    expect(composeProblems({ ...composeTexts, 'deploy/compose/managed.yml': rooted }, dockerfile)).toEqual([
      'deploy/compose/managed.yml:postgres runs as root, not uid 70',
    ]);
    // Pulled, or pulled when missing (compose's default): a registry is asked for a name none serves.
    for (const policy of ['missing', 'always', 'build']) {
      const pulled = managed.replace(/^(\s*pull_policy:\s*)never$/m, `$1${policy}`);
      expect(pulled).not.toBe(managed);
      expect(composeProblems({ ...composeTexts, 'deploy/compose/managed.yml': pulled }, dockerfile)).toEqual([
        expect.stringContaining(`deploy/compose/managed.yml:postgres has pull_policy ${policy}, not never`),
      ]);
    }
    const unset = managed.replace(/^\s*pull_policy:\s*never\n/m, '');
    expect(composeProblems({ ...composeTexts, 'deploy/compose/managed.yml': unset }, dockerfile)).toEqual([
      expect.stringContaining('deploy/compose/managed.yml:postgres has pull_policy undefined, not never'),
    ]);
  });

  it('no compose file under deploy/ runs the official image, which starts as root and carries gosu (the appliance since 0146 T15b)', () => {
    const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'deploy'], { cwd: REPO_ROOT, encoding: 'utf8' })
      .split('\n')
      .filter((f) => /\.ya?ml$/.test(f));
    expect(files, 'the listing found none of the compose files').toEqual(expect.arrayContaining([...COMPOSE_FILES, ...APPLIANCE_FILES]));
    const official = files.flatMap((file) =>
      Object.entries(services(file))
        .filter(([, svc]) => typeof svc?.image === 'string' && parseRef(svc.image).repo === 'postgres')
        .map(([name, svc]) => `${file}:${name} runs ${svc.image}`),
    );
    expect(official).toEqual([]);
  });

  it("the integration tests start the Dockerfile's base as uid 70", () => {
    const setup = read('packages/testing/src/testcontainers-setup.ts');
    const started = [...setup.matchAll(/new GenericContainer\('(postgres:[^']+)'\)([\s\S]*?)\.start\(\)/g)];
    expect(started, 'testcontainers-setup.ts starts no single postgres').toHaveLength(1);
    expect(started[0]![1], "the integration tests' postgres is not the Dockerfile's base").toBe(dockerfileBase(read(DOCKERFILE)).ref);
    expect(started[0]![2], 'it starts as root, and initialises its volume the way no stack does any more').toMatch(/\.withUser\('70:70'\)/);
  });

  it("db-roles.sh and stand-up-live.sh ask with the build managed.yml's postgres runs", () => {
    const want = `localhost/postgres:${builtTag(read(DOCKERFILE))}`;
    for (const [script, variable] of [
      ['deploy/compose/db-roles.sh', 'DB_ROLES_CLIENT_IMAGE'],
      ['deploy/compose/stand-up-live.sh', 'PG_CHECK_IMAGE'],
    ] as const) {
      const program = new RegExp(`${variable}="\\$\\(sed -n '([^']+)' "\\$\\{SCRIPT_DIR\\}/managed\\.yml"`).exec(read(script))?.[1];
      expect(program, `${script} no longer reads ${variable} from managed.yml with sed`).toBeTruthy();
      const asked = spawnSync('sed', ['-n', program!, join(REPO_ROOT, 'deploy/compose/managed.yml')], { encoding: 'utf8' });
      expect(asked.status, asked.stderr).toBe(0);
      expect(asked.stdout, `${script} reads no image, or another one, from managed.yml`).toBe(`${want}\n`);
    }
  });
});

/** The instruction lines of a Dockerfile but its FROM, in order. */
const besidesFrom = (text: string) => text.split('\n').filter((l) => !/^\s*(#|$)/.test(l) && !/^FROM\s/i.test(l));

/**
 * What differs between the two Dockerfiles but their FROM; empty when nothing
 * does. One change made in one of them and not the other would leave a stack
 * on an image the other has stopped running, with nothing to say so.
 */
function driftProblems(managed: string, appliance: string): string[] {
  const [a, b] = [besidesFrom(managed), besidesFrom(appliance)];
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  return [
    `${APPLIANCE_DOCKERFILE}'s instructions are not ${DOCKERFILE}'s but for the FROM. Only in ${DOCKERFILE}: ${JSON.stringify(a.filter((l) => !b.includes(l)))}; ` +
      `only in ${APPLIANCE_DOCKERFILE}: ${JSON.stringify(b.filter((l) => !a.includes(l)))}${a.filter((l) => b.includes(l)).length === a.length && a.length === b.length ? ' (the same lines, in another order)' : ''}. ` +
      'Make the change in both: each moves its own image name, and this failure then prints the sed for each.',
  ];
}

describe("the appliance's Postgres starts as uid 70, from a build of its own without gosu (0146 T15b)", () => {
  it('reads the appliance\'s compose file and every override layered on it', () => {
    expect(APPLIANCE_FILES).toEqual(
      expect.arrayContaining(['deploy/selfhost/compose.yml', 'deploy/selfhost/compose.dev.yml', 'deploy/selfhost/compose.pglite.yml', 'deploy/selfhost/compose.drill.yml']),
    );
  });

  it("its Dockerfile builds the official image by digest, without gosu, as uid 70, and is the managed one's but for the FROM", () => {
    const appliance = read(APPLIANCE_DOCKERFILE);
    expect(dockerfileProblems(appliance)).toEqual([]);
    expect(driftProblems(read(DOCKERFILE), appliance)).toEqual([]);
    expect(besidesFrom(appliance), 'nothing to compare').toContain('USER 70:70');
  });

  it('refuses an appliance Dockerfile that goes back, or drifts from the managed one', () => {
    const real = read(APPLIANCE_DOCKERFILE);
    const swap = (from: RegExp, to: string) => {
      const text = real.replace(from, to);
      expect(text, `${String(from)} matched nothing`).not.toBe(real);
      return text;
    };
    expect(dockerfileProblems(swap(/^RUN rm \/usr\/local\/bin\/gosu$/m, 'RUN true'))).toEqual([expect.stringContaining('RUN rm /usr/local/bin/gosu')]);
    expect(dockerfileProblems(swap(/^USER 70:70$/m, 'USER 0'))).toEqual([expect.stringContaining('not one `USER 70:70`')]);
    expect(dockerfileProblems(swap(/^FROM (\S+)@sha256:[0-9a-f]{64}$/m, 'FROM $1'))).toEqual([expect.stringContaining('carries no tag and digest')]);
    const managed = read(DOCKERFILE);
    // One instruction more in one file: the stacks would part with nothing to say so.
    expect(driftProblems(managed, swap(/^(ENV HISTFILE=\S+)$/m, '$1\nENV LANG=en_US.utf8'))).toEqual([
      expect.stringContaining('Only in deploy/compose/postgres/Dockerfile: []; only in deploy/selfhost/postgres/Dockerfile: ["ENV LANG=en_US.utf8"]'),
    ]);
    expect(driftProblems(managed, swap(/^ENV PSQL_HISTORY=.*\n/m, ''))).toEqual([expect.stringContaining('Only in deploy/compose/postgres/Dockerfile: ["ENV PSQL_HISTORY=')]);
    const reordered = real.replace(/^(ENV PSQL_HISTORY=\S+)\n(ENV HISTFILE=\S+)$/m, '$2\n$1');
    expect(reordered).not.toBe(real);
    expect(driftProblems(managed, reordered)).toEqual([expect.stringContaining('(the same lines, in another order)')]);
    // Another FROM alone is the point of two files.
    expect(driftProblems(managed, swap(/@sha256:[0-9a-f]{64}$/m, `@sha256:${'0'.repeat(64)}`))).toEqual([]);
  });

  it('compose.yml runs that build, by the name its instructions give it, never pulled, as uid 70', () => {
    expect(composeProblems(applianceTexts, read(APPLIANCE_DOCKERFILE), APPLIANCE)).toEqual([]);
    const postgres = services('deploy/selfhost/compose.yml')['postgres']!;
    expect(postgres.image).toBe(`localhost/postgres:${builtTag(read(APPLIANCE_DOCKERFILE))}`);
  });

  it('refuses the official image back, a name the Dockerfile moved past, a pull, root, and an override that puts any of them back', () => {
    const dockerfile = read(APPLIANCE_DOCKERFILE);
    const file = 'deploy/selfhost/compose.yml';
    const compose = applianceTexts[file]!;
    const check = (text: string, at = file, from = dockerfile) => composeProblems({ ...applianceTexts, [at]: text }, from, APPLIANCE);
    const back = compose.replace(/^(\s*image:\s*)localhost\/postgres:\S+\n(\s*build:\s*\.\/postgres\n)/m, `$1${dockerfileBase(dockerfile).ref}\n`);
    expect(back).not.toBe(compose);
    expect(check(back)).toEqual([expect.stringContaining(`${file}:postgres runs postgres:18`), `not built: ${file}:postgres`]);
    // An instruction changed, and the name did not: an appliance would keep the old build for good.
    const edited = dockerfile.replace(/^(ENV HISTFILE=\S+)$/m, '$1\nENV LANG=en_US.utf8');
    const [stale, ...more] = composeProblems(applianceTexts, edited, APPLIANCE);
    expect(more).toEqual([]);
    const next = `localhost/postgres:${builtTag(edited)}`;
    expect(stale).toContain(`${APPLIANCE_DOCKERFILE}'s instructions changed, so the image it builds is named ${next} now, and 1 image line(s) still give the old name:`);
    const line = readImages(compose).find((i) => i.repo === 'localhost/postgres')!.line;
    expect(stale).toContain(`  ${file}:${line} (postgres): `);
    expect(stale).toContain(`grep -Ev '^[[:space:]]*(#|$)' ${APPLIANCE_DOCKERFILE} | sha256sum | cut -c1-12`);
    const sed = /^ {2}(sed -i .*)$/m.exec(stale!)?.[1];
    expect(sed, 'the failure gives no sed').toBeTruthy();
    expect(sed).toMatch(/ deploy\/selfhost\/compose\.yml$/);
    const scratch = mkdtempSync(join(tmpdir(), 'built-name-'));
    try {
      mkdirSync(join(scratch, 'deploy/selfhost'), { recursive: true });
      for (const [at, text] of Object.entries(applianceTexts)) writeFileSync(join(scratch, at), text);
      const ran = spawnSync('sh', ['-c', sed!], { cwd: scratch, encoding: 'utf8' });
      expect(ran.status, ran.stderr).toBe(0);
      const moved = Object.fromEntries(Object.keys(applianceTexts).map((at) => [at, readFileSync(join(scratch, at), 'utf8')]));
      expect(composeProblems(moved, edited, APPLIANCE), 'the sed the failure gives does not move the name').toEqual([]);
      const changed = compose.split('\n').filter((l, i) => moved[file]!.split('\n')[i] !== l);
      expect(changed).toHaveLength(1);
      expect(changed[0]).toMatch(/^\s*image:\s*localhost\/postgres:/);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
    // Pulled, or pulled when missing (compose's default), or as root.
    for (const policy of ['missing', 'always']) {
      expect(check(compose.replace(/^(\s*pull_policy:\s*)never$/m, `$1${policy}`))).toEqual([expect.stringContaining(`${file}:postgres has pull_policy ${policy}, not never`)]);
    }
    expect(check(compose.replace(/^\s*pull_policy:\s*never\n/m, ''))).toEqual([expect.stringContaining(`${file}:postgres has pull_policy undefined, not never`)]);
    expect(check(compose.replace(/^(\s*pull_policy:\s*never)$/m, '$1\n    user: "0:0"'))).toEqual([`${file}:postgres runs as 0:0, not uid 70`]);
    expect(check(compose.replace(/^(\s*build:\s*)\.\/postgres$/m, '$1../compose/postgres'))).toEqual([`${file}:postgres is built from ../compose/postgres, not ./postgres`]);
    // The overrides are merged onto it: none may put root, a pull or another build back.
    const override = 'deploy/selfhost/compose.dev.yml';
    const dev = applianceTexts[override]!;
    const layered = (lines: string) => dev.replace(/^services:\n/m, `services:\n  postgres:\n${lines}`);
    expect(check(layered('    user: root\n'), override)).toEqual([`${override}:postgres, an override, runs postgres as root, not uid 70`]);
    expect(check(layered('    pull_policy: always\n'), override)).toEqual([expect.stringContaining(`${override}:postgres, an override, sets postgres's pull_policy to always`)]);
    expect(check(layered('    build:\n      context: ./postgres\n      args:\n        X: "1"\n'), override)).toEqual([
      expect.stringContaining(`${override}:postgres, an override, gives postgres a build of its own`),
    ]);
    expect(check(layered(`    image: ${dockerfileBase(dockerfile).ref}\n`), override)).toEqual([expect.stringContaining(`${override}:postgres runs postgres:18`)]);
    expect(check(layered('    user: "70:70"\n'), override), 'uid 70 is what the image runs as anyway').toEqual([]);
    // compose.pglite.yml's postgres sets profiles alone, which is no override of these.
    expect(services('deploy/selfhost/compose.pglite.yml')['postgres']).toEqual({ profiles: ['never'] });
  });

  it('E2E (self-hosted) builds the app by name before its `up`, which builds the database only where its name is missing', () => {
    const e2e = parseYaml(read('.github/workflows/e2e.yml')) as { jobs: Record<string, { steps?: Array<{ name?: string; run?: string }> }> };
    const step = Object.values(e2e.jobs)
      .flatMap((j) => j.steps ?? [])
      .find((s) => s.name === 'Build + start the self-host appliance');
    expect(step, 'e2e.yml has no step that brings the appliance up').toBeDefined();
    const run = step!.run ?? '';
    const build = run.search(/^\s*docker compose \$SELFHOST_COMPOSE_FILES build app\s*$/m);
    const up = run.search(/^\s*docker compose \$SELFHOST_COMPOSE_FILES up -d --force-recreate --wait\b/m);
    expect(build, 'the app is not built by name').toBeGreaterThan(-1);
    expect(up, 'the appliance is not brought up without --build').toBeGreaterThan(-1);
    expect(build).toBeLessThan(up);
    expect(run.split('\n').flatMap(rebuilds)).toEqual([]);
  });
});

type Update = { 'package-ecosystem': string; directory?: string; directories?: string[]; ignore?: Array<Record<string, unknown>> };
const updates = (parseYaml(read('.github/dependabot.yml')) as { updates: Update[] }).updates;
const directoriesOf = (u: Update) => [...(u.directories ?? []), ...(u.directory ? [u.directory] : [])];

describe("Dependabot moves the Dockerfile's base", () => {
  for (const dockerfile of [DOCKERFILE, APPLIANCE_DOCKERFILE]) {
    const directory = `/${dirname(dockerfile)}`;
    it(`${dockerfile}: in a docker entry of its own, which never offers a major`, () => {
      const entries = updates.filter((u) => u['package-ecosystem'] === 'docker' && directoriesOf(u).includes(directory));
      expect(entries, `Dependabot does not read ${dockerfile}: nothing opens the pull request that moves its base`).toHaveLength(1);
      expect(entries[0]!.directories, 'it shares an entry, and its pull request, which fails here until the names move, would hold the others back').toBeUndefined();
      expect(entries[0]!.directory).toBe(directory);
      expect(entries[0]!.ignore, "a major is pg_upgrade, and the owner's decision").toContainEqual({
        'dependency-name': 'postgres',
        'update-types': ['version-update:semver-major'],
      });
    });
  }

  it("the docker-compose entry that reads the appliance's compose.yml never asks a registry for the build's name (0146 T15b)", () => {
    // Its parser takes a registry only from a host with a dot in it, so it reads
    // `localhost/postgres` as a Docker Hub repository; an ignore that names no
    // versions or update types is a dependency the updater never checks at all.
    const compose = updates.filter((u) => u['package-ecosystem'] === 'docker-compose' && directoriesOf(u).includes('/deploy/selfhost'));
    expect(compose).toHaveLength(1);
    expect(readImages(read('deploy/selfhost/compose.yml')).map((i) => i.repo)).toContain('localhost/postgres');
    expect(compose[0]!.ignore, 'Dependabot would ask Docker Hub for localhost/postgres every Monday').toContainEqual({ 'dependency-name': 'localhost/postgres' });
  });
});

// ---------------------------------------------------------------------------
// NOTHING BUILDS THE DATABASES' IMAGE AGAIN WHILE THE MACHINE HAS IT.

/** Global options of `docker compose` that take a value as the next word. */
const COMPOSE_OPTIONS_WITH_VALUE = new Set(['-f', '--file', '-p', '--project-name', '--env-file', '--profile', '--project-directory', '--ansi', '--progress', '--parallel']);
/** Options of `docker compose build` that take a value as the next word. */
const BUILD_OPTIONS_WITH_VALUE = new Set(['--build-arg', '--builder', '-m', '--memory', '--progress', '--ssh', '--provenance', '--sbom']);
/**
 * The compose files whose Postgres is a build: managed.yml and dev.yml, and
 * the appliance's compose.yml since 0146 T15b. A command naming only other
 * files is not this guard's.
 */
const BUILDS_THE_DATABASES = /(^|\/)(managed|dev)\.yml$|(^|\/)deploy\/selfhost\/compose\.yml$/;
/**
 * A word that expands to compose's options: E2E (self-hosted)'s
 * `$SELFHOST_COMPOSE_FILES` (the appliance's compose.yml and its overrides),
 * the quickstart's `$COMPOSE`. What it holds cannot be read here, so a command
 * that carries one is read as if it named a database's file.
 */
const COMPOSE_VARIABLE = /^"?\$\{?[A-Z_]*COMPOSE[A-Z_]*\}?"?$/;

/**
 * Every service of managed.yml and dev.yml that runs an image built here
 * (`localhost/…`), read from the files: the database (0146 T15) and the
 * pooler. (Trigger.dev's database and its five other builds were here until
 * alpha.18 removed the plane, workplan 0167 T9.)
 * None may be built by name: each is built where its name is missing, and only
 * then.
 */
const BUILT_HERE_SERVICES: ReadonlySet<string> = new Set(
  ['deploy/compose/managed.yml', 'deploy/compose/dev.yml'].flatMap((file) =>
    Object.entries(services(file))
      .filter(([, svc]) => typeof svc.image === 'string' && svc.image.startsWith('localhost/'))
      .map(([name]) => name),
  ),
);

/**
 * What is wrong with one line's compose commands, in words; empty when none
 * builds the databases' image. A command is `docker compose …` or the bring-up's
 * `"${COMPOSE[@]}" …`, up to the end of the line, a backtick, `&&`, `||`, `;`,
 * `|`, `)` or a comment. It builds that image when it is `up` with `--build`
 * (every service in scope that has a `build:`, dependencies included), or
 * `build` naming no service (all of them) or a database.
 */
function rebuilds(line: string): string[] {
  const problems: string[] = [];
  for (const m of line.matchAll(/(?:docker compose|docker-compose|"\$\{COMPOSE\[@\]\}")((?:[^`&|;)#\n]|#(?!\s))*)/g)) {
    const words = m[1]!.trim().split(/\s+/).filter((w) => w && w !== '\\');
    const files: string[] = [];
    let unread = false;
    let i = 0;
    while (i < words.length && (words[i]!.startsWith('-') || COMPOSE_VARIABLE.test(words[i]!))) {
      const word = words[i]!;
      if (COMPOSE_VARIABLE.test(word)) unread = true;
      else if (word === '-f' || word === '--file') files.push(words[i + 1] ?? '');
      else if (word.startsWith('--file=')) files.push(word.slice('--file='.length));
      i += COMPOSE_OPTIONS_WITH_VALUE.has(word) ? 2 : 1;
    }
    if (!unread && files.length > 0 && !files.some((f) => BUILDS_THE_DATABASES.test(f))) continue;
    const [command, ...rest] = words.slice(i);
    const said = m[0]!.trim();
    if (command === 'up' && rest.includes('--build')) {
      problems.push(`\`${said}\` builds every service in its scope that has a build:, the databases' image among them: build the images that carry code by name, then \`up\` without --build`);
    }
    if (command === 'build') {
      const named: string[] = [];
      for (let j = 0; j < rest.length; j += 1) {
        if (BUILD_OPTIONS_WITH_VALUE.has(rest[j]!)) j += 1;
        else if (!rest[j]!.startsWith('-')) named.push(rest[j]!);
      }
      if (named.length === 0) problems.push(`\`${said}\` builds every service, the databases' image among them: name the services (\`build api web\`)`);
      for (const db of named.filter((n) => BUILT_HERE_SERVICES.has(n))) {
        problems.push(`\`${said}\` builds ${db}'s image although the machine has it: an image built here is built when its name is missing, and only then`);
      }
    }
  }
  return problems;
}

/**
 * The files whose commands somebody runs on a stack: scripts, the compose
 * files' comments, workflows and the documents, and the E2E tests that drive
 * the appliance on E2E (self-hosted)'s runner (`docker compose
 * ${COMPOSE_FILES} up -d postgres` in the backup and restore drill), whose
 * Docker the managed stacks share (the review of T15b). Not the records of
 * what was once run (workplans, the ADR history, the design handoffs) and not
 * LESSONS.md, which is generated from these guards' headers.
 */
function filesWithCommands(): string[] {
  return execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', 'docs', 'deploy/compose', 'deploy/selfhost', '.github/workflows', 'README.md', 'CONTRIBUTING.md', 'scripts/*.sh', 'test/e2e'],
    { cwd: REPO_ROOT, encoding: 'utf8' },
  )
    .split('\n')
    .filter((f) => /\.(md|sh|ya?ml)$/.test(f) || /^test\/e2e\/.*\.(ts|m?js)$/.test(f))
    .filter((f) => !/^docs\/(workplans|adr\/history|design)\//.test(f) && f !== 'docs/LESSONS.md');
}

/**
 * A file's lines as the shell reads its commands: a line ending in a
 * backslash joined to the next (the quickstart writes its multi-file commands
 * so), each with the number of the line it starts on.
 */
function commandLines(text: string): Array<{ n: number; line: string }> {
  const out: Array<{ n: number; line: string }> = [];
  let start = 0;
  let joined = '';
  text.split('\n').forEach((line, i) => {
    if (!joined) start = i + 1;
    if (line.endsWith('\\')) {
      joined += `${line.slice(0, -1)} `;
      return;
    }
    out.push({ n: start, line: joined + line });
    joined = '';
  });
  if (joined) out.push({ n: start, line: joined });
  return out;
}

/** A run's lines outside every `name() { … }`, trimmed, comments and blank lines left out. */
function topLevel(run: string): string[] {
  const out: string[] = [];
  let inside = false;
  for (const line of run.split('\n')) {
    if (inside) {
      if (/^\}\s*$/.test(line)) inside = false;
      continue;
    }
    if (/^\w+\(\) \{\s*$/.test(line)) inside = true;
    else if (!/^\s*(#|$)/.test(line)) out.push(line.trim());
  }
  return out;
}

/** The lines of `name() { … }` in a run, trimmed, comments and blank lines left out; null when it has none. */
function functionBody(run: string, name: string): string[] | null {
  const lines = run.split('\n');
  const at = lines.indexOf(`${name}() {`);
  if (at < 0) return null;
  const end = lines.findIndex((l, i) => i > at && /^\}\s*$/.test(l));
  return lines
    .slice(at + 1, end < 0 ? undefined : end)
    .filter((l) => !/^\s*(#|$)/.test(l))
    .map((l) => l.trim());
}

interface ImagesWorkflow {
  on: { pull_request?: { paths?: string[] } };
  jobs: Record<
    string,
    {
      name?: string;
      if?: string;
      'runs-on'?: string;
      permissions?: unknown;
      strategy?: { 'fail-fast'?: boolean; matrix?: { include?: Array<{ arch?: string; runner?: string }> } };
      env?: Record<string, string>;
      steps?: Array<{ run?: string; uses?: string; env?: Record<string, string> }>;
    }
  >;
}

/** The name the job's legs report under: every-pr-check-is-classified names it, and docs/testing.md its two legs. */
const DATABASE_JOB_NAME = 'build (postgres, ${{ matrix.arch }})';
/** One leg per platform, each on GitHub's runner of that platform, as the pooler's and the site's builds have. */
const DATABASE_JOB_LEGS = ['amd64 on ubuntu-24.04', 'arm64 on ubuntu-24.04-arm'];

/**
 * What is wrong with images.yml's `build (postgres, <arch>)`, in words; empty
 * when it holds. It must build each database's image the way compose does on
 * a machine without it, start it, and check uid 70 and no gosu; and the
 * appliance's must start on a volume the official image initialised as root,
 * which every existing appliance has, and read back the row written there
 * (the review of T15b). Its statements are read as statements, not as lines
 * somewhere in the text: an `exit 0`, a `return`, an `|| true` or an `if
 * false` around a proof leaves every line in place and proves nothing. And it
 * must do all of that once per platform, on a runner of that platform, check
 * that the image it started is that platform's, and let neither leg cancel
 * the other (workplan 0119, 2026-12-18).
 */
function databaseJobProblems(text: string): string[] {
  const problems: string[] = [];
  const images = parseYaml(text) as ImagesWorkflow;
  if (!images.on.pull_request?.paths?.includes('deploy/**')) problems.push('images.yml no longer runs on a pull request that touches deploy/');
  const job = images.jobs['database'];
  if (!job) return [...problems, 'images.yml has no `database` job'];
  if (job.name !== DATABASE_JOB_NAME) problems.push(`its name is ${String(job.name)}, not ${DATABASE_JOB_NAME}, which every-pr-check-is-classified and docs/testing.md name`);
  if (job.if !== "github.event_name == 'pull_request'") problems.push(`the job runs on ${String(job.if)}, not on a pull request only`);
  // Each platform's packages come from an index of its own, and one can serve a version before the other does.
  const legs = (job.strategy?.matrix?.include ?? []).map((l) => `${String(l.arch)} on ${String(l.runner)}`);
  if (JSON.stringify(legs) !== JSON.stringify(DATABASE_JOB_LEGS)) {
    problems.push(`it builds ${JSON.stringify(legs)}, not amd64 and arm64, each natively on GitHub's runner of that platform: Alpine serves each platform's packages from an index of its own`);
  }
  if (job['runs-on'] !== '${{ matrix.runner }}') problems.push(`the job runs on ${String(job['runs-on'])}, not on its leg's own runner, GitHub's for that platform`);
  if (job.strategy?.['fail-fast'] !== false) problems.push('a leg that fails cancels the other (`fail-fast` is not false), and one platform that cannot build says nothing about the other');
  if (JSON.stringify(job.permissions) !== JSON.stringify({ contents: 'read' })) problems.push(`the job's permissions are ${JSON.stringify(job.permissions)}, not contents: read`);
  const steps = job.steps ?? [];
  if (/docker (?:image )?build\b|\bbuild api\b|compose[^\n]* build\b/.test(steps.map((s) => s.run ?? '').join('\n'))) {
    problems.push('it builds the image itself, which would hide a compose that does not');
  }
  const proving = steps.filter((s) => (s.run ?? '').split('\n').includes('prove() {'));
  if (proving.length !== 1) return [...problems, `${proving.length} steps define prove(), not one`];
  const run = proving[0]!.run!;
  for (const line of run.split('\n')) {
    if (/^\s*return\b|\bexit 0\b|\|\|\s*(true|:)\s*$/.test(line)) problems.push(`\`${line.trim()}\` can end the step, or a proof, before it proves anything`);
  }
  const prove = functionBody(run, 'prove') ?? [];
  if (prove[0] !== 'local file="$1" role="$2" db="$3"' || prove[1] !== 'docker compose -f "$file" up -d --wait postgres') {
    problems.push(`prove() does not begin by starting the file's postgres the way compose does, building it where it is missing: ${JSON.stringify(prove.slice(0, 2))}`);
  }
  if (!prove.some((l) => l.includes('{{.Config.User}}'))) problems.push('it does not check what built');
  // The image a leg started is its own platform's: the step is told the leg's, and fails on any other.
  if (proving[0]!.env?.['ARCH'] !== '${{ matrix.arch }}') problems.push(`the step's ARCH is ${String(proving[0]!.env?.['ARCH'])}, not its leg's platform`);
  const asked = prove.indexOf(`platform="$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$image")"`);
  const refused = prove.indexOf('if [ "$platform" != "linux/${ARCH}" ]; then');
  if (asked < 0 || refused < asked || !(prove[refused + 1] ?? '').startsWith('echo "::error::') || prove[refused + 2] !== 'exit 1' || prove[refused + 3] !== 'fi') {
    problems.push("prove() does not check that the image it started is its leg's own platform's");
  }
  if (!prove.some((l) => l.includes('/proc/1/status'))) problems.push('it does not check the server and the data are uid 70');
  if (!prove.some((l) => l.includes('/usr/local/bin/gosu'))) problems.push('it does not check gosu is gone');
  // The volume every existing appliance has: initialised by the Dockerfile's own base, as root, with a row in it.
  const root = (functionBody(run, 'root_initialised') ?? []).join('\n');
  const started = /^docker run -d --name root-initialised (.*) -v "\$\{volume\}:\/var\/lib\/postgresql" "\$base"$/m.exec(root);
  if (
    !root.startsWith('local file="$1" role="$2" db="$3"\nbase="$(awk \'/^FROM / { print $2 }\' "$(dirname "$file")/postgres/Dockerfile")"') ||
    !/^docker volume create .*"\$volume"$/m.test(root) ||
    !started ||
    /(^|\s)(-u|--user)\b/.test(started[1]!)
  ) {
    problems.push("root_initialised() does not start the Dockerfile's own FROM, as root, on the volume the compose file mounts");
  }
  if (!/insert into before_the_build/.test(root)) problems.push('root_initialised() writes no row for the build to read back');
  if (!/select note from before_the_build/.test((functionBody(run, 'read_back') ?? []).join('\n'))) {
    problems.push('read_back() does not read the row written as root');
  }
  // The step's own statements, in order: dev.yml's on a new volume, the appliance's on a root-initialised one.
  const env = Object.entries(job.env ?? {});
  const variable = (file: string) => env.find(([, value]) => value === file)?.[0];
  const [dev, appliance] = [variable('deploy/compose/dev.yml'), variable('deploy/selfhost/compose.yml')];
  if (!dev) problems.push('the job names no deploy/compose/dev.yml, so deploy/compose/postgres/Dockerfile is not built on a pull request');
  if (!appliance) problems.push('the job names no deploy/selfhost/compose.yml, so deploy/selfhost/postgres/Dockerfile is not built on a pull request');
  if (dev && appliance) {
    const want = [
      'set -euo pipefail',
      `prove "$${dev}" ownpace ownpace`,
      `root_initialised "$${appliance}" openmigrate openmigrate`,
      `prove "$${appliance}" openmigrate openmigrate`,
      `read_back "$${appliance}" openmigrate openmigrate`,
    ];
    const got = topLevel(run);
    if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`the step's own statements are ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
  }
  return problems;
}

/** Where the `database` job's text starts and ends in images.yml: from its key to the next job's, or the end of the file. */
function databaseJobSpan(text: string): { start: number; end: number } {
  const start = text.indexOf('\n  database:\n') + 1;
  const next = /^ {2}[\w-]+:\n/m.exec(text.slice(start + 1));
  return { start, end: next ? start + 1 + next.index : text.length };
}

/**
 * A stand-in `docker` for the job's step, as a shell function ahead of it.
 * Every call is logged. Compose brings the service up; the image it built is
 * PLATFORM's and runs as 70:70; every exec succeeds, and the row written as
 * root reads back. `sleep` returns. Anything else it is asked fails the step.
 */
const STUBS = String.raw`docker() {
  printf '%s\n' "$*" >> "$DOCKER_LOG"
  case "$*" in
    'compose -f '*' up -d --wait postgres') return 0 ;;
    'compose -f '*' ps -q postgres') echo 0123456789ab ;;
    'inspect --format {{.Config.Image}} 0123456789ab') echo localhost/postgres:stub ;;
    'image inspect --format {{.Config.User}} localhost/postgres:stub') echo 70:70 ;;
    'image inspect --format {{.Os}}/{{.Architecture}} localhost/postgres:stub') echo "$PLATFORM" ;;
    'compose -f '*' config --format json') echo '{"name":"stub","volumes":{"pgdata":{"name":"stub_pgdata"}}}' ;;
    'compose -f '*' exec -T postgres psql '*'select note from before_the_build') echo 'written as root' ;;
    'compose -f '*' exec -T postgres '*) return 0 ;;
    'volume create '*|'run -d --name root-initialised '*|'exec root-initialised '*|'stop root-initialised'|'rm root-initialised') return 0 ;;
    *) echo "unexpected: docker $*" >&2; return 3 ;;
  esac
}
sleep() { :; }
`;

/** Runs the job's step as GitHub runs it (bash -eo pipefail), in this checkout, after the stubs, with the job's own env. */
function runStep(text: string, answers: Record<string, string>): { status: number; out: string; docker: string[] } {
  const job = (parseYaml(text) as ImagesWorkflow).jobs['database'];
  const run = (job?.steps ?? []).find((s) => (s.run ?? '').split('\n').includes('prove() {'))?.run ?? '';
  const dir = mkdtempSync(join(tmpdir(), 'database-step-'));
  try {
    const script = join(dir, 'step.sh');
    writeFileSync(script, `${STUBS}${run}`);
    const log = join(dir, 'docker.log');
    writeFileSync(log, '');
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: { PATH: process.env['PATH'] ?? '/usr/bin:/bin', HOME: dir, CI: 'true', GITHUB_ACTIONS: 'true', BUILD_CHECK_POSTGRES_PASSWORD: 'stub', ...job?.env, DOCKER_LOG: log, ...answers },
    });
    return { status: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, docker: readFileSync(log, 'utf8').split('\n').filter(Boolean) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * What is wrong with the verdict of the job's step, in words; empty when it
 * holds. Each leg must pass an image of its own platform, both builds and
 * the row read back, and fail one of the other's, saying so, before it asks
 * that image anything; and a step that is not told its leg must not pass.
 */
function verdictProblems(text: string): string[] {
  const problems: string[] = [];
  for (const [arch, other] of [
    ['amd64', 'arm64'],
    ['arm64', 'amd64'],
  ] as const) {
    const own = runStep(text, { ARCH: arch, PLATFORM: `linux/${arch}` });
    const started = own.out.split('\n').filter((l) => l.includes(`: built and started localhost/postgres:stub, linux/${arch}, whose user is '70:70'`));
    if (own.status !== 0 || started.length !== 2 || !own.out.includes('the row written as root reads back as uid 70')) {
      problems.push(`on the ${arch} leg, with both builds of its own platform, the step exits ${own.status} and says:\n${own.out}`);
    }
    const others = runStep(text, { ARCH: arch, PLATFORM: `linux/${other}` });
    if (others.status === 0) problems.push(`on the ${arch} leg, with an image of linux/${other}, the step exits 0`);
    else if (!others.out.includes(`is linux/${other}, not linux/${arch}`)) problems.push(`on the ${arch} leg, with an image of linux/${other}, the step fails without saying why:\n${others.out}`);
    else if (others.docker.some((call) => / exec /.test(call))) problems.push(`on the ${arch} leg, the step asks an image of linux/${other} before it refuses it`);
  }
  const untold = runStep(text, { PLATFORM: 'linux/amd64' });
  if (untold.status === 0) problems.push("without its leg's platform (ARCH), the step exits 0");
  return problems;
}

/**
 * What docs/testing.md says wrongly of the job's checks, in words; empty when
 * it names them as they report. Its paragraph of what not to require is what
 * a person setting the ruleset reads: a check named there, or required from
 * it, that nothing reports leaves every pull request waiting for it.
 */
function checkNameProblems(doc: string): string[] {
  const problems: string[] = [];
  const named = (arch: string) => `\`${DATABASE_JOB_NAME.replace('${{ matrix.arch }}', arch)}\``;
  for (const arch of ['amd64', 'arm64']) {
    if (!doc.includes(named(arch))) problems.push(`docs/testing.md does not name ${named(arch)} where it says what images.yml runs`);
  }
  const paragraph = doc.slice(Math.max(0, doc.indexOf('Do **not** require'))).split('\n\n')[0] ?? '';
  if (!paragraph.startsWith('Do **not** require') || !paragraph.includes(named('amd64|arm64'))) {
    problems.push(`docs/testing.md's paragraph of what not to require does not name ${named('amd64|arm64')}`);
  }
  if (doc.includes('build (postgres)')) problems.push('docs/testing.md names `build (postgres)`, which nothing reports since 2026-12-18');
  return problems;
}

const bootstrap = read('deploy/compose/bootstrap-managed.sh');
const lift = (name: string): string => {
  const at = bootstrap.indexOf(`\n${name}() {`);
  return at < 0 ? '' : bootstrap.slice(at, bootstrap.indexOf('\n}\n', at) + 3);
};

describe("nothing builds the databases' image again while the machine has it", () => {
  it('knows every service that runs an image built here, from the compose files', () => {
    expect([...BUILT_HERE_SERVICES].sort()).toEqual([
      'pgbouncer',
      'postgres',
    ]);
  });

  it('reads the commands it means, and refuses each way of rebuilding it', () => {
    for (const line of [
      'docker compose -f deploy/compose/managed.yml up -d --build web',
      'GIT_SHA=$(git rev-parse --short HEAD) docker compose -f deploy/compose/managed.yml up -d --build --wait api web',
      '    "${COMPOSE[@]}" up -d --build --wait "${services[@]}" || explain_failure "${services[@]}"',
      'docker compose -f deploy/compose/dev.yml up -d --build',
      '#   GIT_SHA=$(git rev-parse HEAD) docker compose -f managed.yml build',
      'docker compose build --no-cache',
      'docker compose -f deploy/compose/managed.yml build postgres',
      'docker compose -f deploy/compose/managed.yml build --build-arg GIT_SHA=x postgres api',
      // The pooler is built where missing, and never by name either.
      'docker compose -f deploy/compose/managed.yml build pgbouncer',
      '"${COMPOSE[@]}" build pgbouncer',
      'run `docker compose -f deploy/compose/managed.yml -f override.yml up -d --build` first',
      // The appliance's database is a build too since 0146 T15b, and E2E (self-hosted) runs on a
      // Docker the managed stacks share.
      '          docker compose $SELFHOST_COMPOSE_FILES up -d --build --force-recreate --wait || \\',
      'docker compose -f deploy/selfhost/compose.yml up -d --build',
      'docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.dev.yml up -d --build --force-recreate',
      'docker compose -f deploy/selfhost/compose.yml build',
      'docker compose -f deploy/selfhost/compose.yml build postgres',
      'docker compose ${SELFHOST_COMPOSE_FILES} build --no-cache',
      // The backup and restore drill's own commands, on E2E (self-hosted)'s runner (the review of T15b).
      'sh(`docker compose ${COMPOSE_FILES} up -d --build postgres`);',
      'sh(`docker compose ${COMPOSE_FILES} build postgres`);',
    ]) {
      expect(rebuilds(line), line).not.toEqual([]);
    }
    // A command continued on the next line is read whole.
    const continued = 'docker compose -f deploy/selfhost/compose.yml \\\n  -f deploy/selfhost/compose.dev.yml \\\n  up -d --build\necho done';
    expect(commandLines(continued).map((l) => l.n)).toEqual([1, 4]);
    expect(commandLines(continued).flatMap((l) => rebuilds(l.line))).toEqual([expect.stringContaining('up -d --build')]);
    expect(continued.split('\n').flatMap(rebuilds), 'line by line, the continued command hides its --build').toEqual([]);
    for (const line of [
      'GIT_SHA=$(git rev-parse --short HEAD) docker compose -f deploy/compose/managed.yml build api web',
      'docker compose -f deploy/compose/managed.yml up -d --wait api web',
      'docker compose -f deploy/compose/managed.yml build --build-arg GIT_SHA=x --no-cache web && docker compose -f deploy/compose/managed.yml up -d web',
      'docker compose -f deploy/compose/managed.yml up -d --no-deps --no-build api',
      '          docker compose $SELFHOST_COMPOSE_FILES build app',
      '          docker compose $SELFHOST_COMPOSE_FILES up -d --force-recreate --wait || \\',
      'docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.dev.yml build app',
      'docker compose -f deploy/selfhost/compose.yml pull app',
      'docker compose -f deploy/selfhost/compose.yml up -d',
      'docker compose $COMPOSE stop app',
      'sh(`docker compose ${COMPOSE_FILES} up -d postgres`);',
      '"${COMPOSE[@]}" up -d --no-build app',
      'docker compose -p ownpace-live-www -f deploy/compose/www.yml --env-file deploy/compose/.env up -d --force-recreate',
      '# the app services used to need `--build` and a GIT_SHA',
    ]) {
      expect(rebuilds(line), line).toEqual([]);
    }
  });

  it('no script, compose file, workflow or document gives such a command', () => {
    const files = filesWithCommands();
    expect(files, 'the listing found none of the files it reads').toEqual(
      expect.arrayContaining([
        'deploy/compose/bootstrap-managed.sh',
        'deploy/compose/managed.yml',
        'docs/managed-bring-up.md',
        '.github/workflows/images.yml',
        '.github/workflows/e2e.yml',
        'deploy/selfhost/compose.dev.yml',
        'docs/selfhost-quickstart.md',
        'test/e2e/selfhost-backup-restore.e2e.test.ts',
        'scripts/upgrade-drill.sh',
      ]),
    );
    const found = files.flatMap((file) => commandLines(read(file)).flatMap(({ n, line }) => rebuilds(line).map((problem) => `${file}:${n}: ${problem}`)));
    expect(found).toEqual([]);
  });

  it('the app phase builds api, web and the worker by name, with the commit, before its `up`, which has no --build', () => {
    const app = lift('phase_app');
    expect(app, 'phase_app not found').toContain('local services=(');
    const build = app.search(/^\s*GIT_SHA="\$\(git -C "\$REPO_ROOT" rev-parse HEAD[^\n]*\\\n\s*"\$\{COMPOSE\[@\]\}" build api web worker \|\| die /m);
    const up = app.indexOf('up_wait "${services[@]}"');
    expect(build, 'phase_app does not build api, web and the worker by name, with GIT_SHA, and stop when they do not build').toBeGreaterThan(-1);
    expect(up, 'phase_app does not bring its services up through up_wait').toBeGreaterThan(-1);
    expect(build, 'the images that carry code are built after the `up` that runs them').toBeLessThan(up);
    expect(lift('up_wait'), 'up_wait builds what its services need').toMatch(/"\$\{COMPOSE\[@\]\}" up -d --wait "\$@"/);
  });

  it('a pull request that touches deploy/ builds both Dockerfiles with compose, on amd64 and on arm64, and starts each result as uid 70', () => {
    expect(databaseJobProblems(read('.github/workflows/images.yml'))).toEqual([]);
    // Each Dockerfile through a compose file that builds it: dev.yml's, and the appliance's (0146 T15b).
    for (const [build, file] of [
      [MANAGED, 'deploy/compose/dev.yml'],
      [APPLIANCE, 'deploy/selfhost/compose.yml'],
    ] as const) {
      expect(build.built.some((k) => k.startsWith(`${file}:`)), `${file} does not run ${build.dockerfile}`).toBe(true);
    }
  });

  it('refuses the job on one platform, a leg that cancels the other, and a leg that does not check whose packages it built (workplan 0119, 2026-12-18)', () => {
    const real = read('.github/workflows/images.yml');
    // Each change is made in the `database` job alone: the pooler's and the site's jobs after it carry the same lines.
    const { start, end } = databaseJobSpan(real);
    expect(real.slice(start, start + 12)).toBe('  database:\n');
    const swap = (from: RegExp, to: string) => {
      const hit = from.exec(real);
      if (!hit) throw new Error(`${String(from)} matched nothing`);
      expect(hit.index, `${String(from)} does not start at the database job`).toBe(start);
      expect(hit.index + hit[0].length, `${String(from)} reached past the database job`).toBeLessThanOrEqual(end);
      return databaseJobProblems(real.replace(from, to));
    };
    // The one amd64 leg the job was until 2026-12-18, under the name it had.
    expect(swap(/^( {2}database:\n(?:.*\n)*? {4}name: )build \(postgres, \$\{\{ matrix\.arch \}\}\)\n/m, '$1build (postgres)\n')).toEqual([expect.stringContaining('every-pr-check-is-classified')]);
    expect(swap(/^( {2}database:\n(?:.*\n)*? {10}- arch: amd64\n {12}runner: ubuntu-24\.04\n) {10}- arch: arm64\n {12}runner: ubuntu-24\.04-arm\n/m, '$1')).toEqual([expect.stringContaining('each natively')]);
    expect(swap(/^( {2}database:\n(?:.*\n)*? {4}runs-on: )\$\{\{ matrix\.runner \}\}\n/m, '$1ubuntu-24.04\n')).toEqual([expect.stringContaining("not on its leg's own runner")]);
    // A leg named for one platform on the other's runner, or on a machine that is not GitHub's.
    expect(swap(/^( {2}database:\n(?:.*\n)*? {10}- arch: arm64\n {12}runner: )ubuntu-24\.04-arm\n/m, '$1ubuntu-24.04\n')).toEqual([expect.stringContaining('each natively')]);
    expect(swap(/^( {2}database:\n(?:.*\n)*? {10}- arch: arm64\n {12}runner: )ubuntu-24\.04-arm\n/m, '$1self-hosted\n')).toEqual([expect.stringContaining('each natively')]);
    // GitHub cancels a matrix's other legs when one fails, unless it is told not to.
    expect(swap(/^( {2}database:\n(?:.*\n)*? {4}strategy:\n) {6}fail-fast: false\n/m, '$1')).toEqual([expect.stringContaining('cancels the other')]);
    expect(swap(/^( {2}database:\n(?:.*\n)*? {6}fail-fast: )false\n/m, '$1true\n')).toEqual([expect.stringContaining('cancels the other')]);
    // A leg that starts whatever was built, whoever's packages it took.
    expect(swap(/^( {2}database:\n(?:.*\n)*? {10}ARCH: )\$\{\{ matrix\.arch \}\}\n/m, '$1amd64\n')).toEqual([expect.stringContaining("not its leg's platform")]);
    expect(swap(/^( {2}database:\n(?:.*\n)*? {12})if \[ "\$platform" != "linux\/\$\{ARCH\}" \]; then\n/m, '$1if false; then\n')).toEqual([expect.stringContaining("its leg's own platform's")]);
    expect(swap(/^( {2}database:\n(?:.*\n)*? {12}if \[ "\$platform" != "linux\/\$\{ARCH\}" \]; then\n.*\n) {14}exit 1\n/m, '$1              true\n')).toEqual([expect.stringContaining("its leg's own platform's")]);
  });

  it("each leg passes an image of its own platform and fails one of the other's: the step run in this guard, against a stand-in docker", () => {
    const real = read('.github/workflows/images.yml');
    expect(verdictProblems(real)).toEqual([]);
    // The step without the check, and with one that asks for amd64 whichever leg runs it. The first such line in the file is this job's.
    const check = 'if [ "$platform" != "linux/${ARCH}" ]; then\n';
    const { start, end } = databaseJobSpan(real);
    expect(real.indexOf(check), 'the database job has no such check').toBeGreaterThan(start);
    expect(real.indexOf(check), 'the database job has no such check').toBeLessThan(end);
    expect(verdictProblems(real.replace(check, 'if false; then\n'))).toEqual([
      'on the amd64 leg, with an image of linux/arm64, the step exits 0',
      'on the arm64 leg, with an image of linux/amd64, the step exits 0',
      "without its leg's platform (ARCH), the step exits 0",
    ]);
    expect(verdictProblems(real.replace(check, 'if [ "$platform" != "linux/amd64" ]; then\n'))).toEqual([
      expect.stringMatching(/^on the arm64 leg, with both builds of its own platform, the step exits 1 and says:/),
      'on the arm64 leg, with an image of linux/amd64, the step exits 0',
      "without its leg's platform (ARCH), the step exits 0",
    ]);
  }, 60_000);

  it('docs/testing.md names the two legs, and nowhere the one check that reports no more', () => {
    const doc = read('docs/testing.md');
    expect(checkNameProblems(doc)).toEqual([]);
    const said = (from: string, to: string) => {
      expect(doc.split(from), `docs/testing.md does not say ${from} once`).toHaveLength(2);
      return checkNameProblems(doc.replace(from, to));
    };
    expect(said('`build (postgres, amd64|arm64)`', '`build (postgres)`')).toEqual([expect.stringContaining('what not to require'), expect.stringContaining('nothing reports')]);
    expect(said('`build (postgres, arm64)`', '`build (postgres)`')).toEqual([expect.stringContaining('does not name `build (postgres, arm64)`'), expect.stringContaining('nothing reports')]);
  });

  it('refuses a job that skips a proof, starts the appliance on a new volume only, or builds the image itself (the review of T15b)', () => {
    const real = read('.github/workflows/images.yml');
    const swap = (from: RegExp, to: string) => {
      const text = real.replace(from, to);
      expect(text, `${String(from)} matched nothing`).not.toBe(real);
      return databaseJobProblems(text);
    };
    const APPLIANCE_PROOF = /^( *)(prove "\$SELFHOST_COMPOSE_FILE" openmigrate openmigrate)$/m;
    // A proof that never runs reads, line by line, like one that does.
    expect(swap(APPLIANCE_PROOF, '$1exit 0\n$1$2')).toEqual(
      expect.arrayContaining([expect.stringContaining('`exit 0` can end the step'), expect.stringContaining("the step's own statements are")]),
    );
    expect(swap(APPLIANCE_PROOF, '$1if false; then\n$1  $2\n$1fi')).toEqual([expect.stringContaining("the step's own statements are")]);
    expect(swap(APPLIANCE_PROOF, '$1$2 || true')).toEqual(
      expect.arrayContaining([expect.stringContaining('`prove "$SELFHOST_COMPOSE_FILE" openmigrate openmigrate || true` can end the step')]),
    );
    expect(swap(/^( *)(prove\(\) \{)$/m, '$1$2\n$1  return 0')).toEqual(
      expect.arrayContaining([expect.stringContaining('`return 0` can end the step'), expect.stringContaining('prove() does not begin')]),
    );
    // The appliance's database on a new volume only: the volume every existing appliance has goes unproven.
    expect(swap(/^ *root_initialised "\$SELFHOST_COMPOSE_FILE" openmigrate openmigrate\n/m, '')).toEqual([expect.stringContaining("the step's own statements are")]);
    expect(swap(/^ *read_back "\$SELFHOST_COMPOSE_FILE" openmigrate openmigrate\n/m, '')).toEqual([expect.stringContaining("the step's own statements are")]);
    expect(swap(/(docker run -d --name root-initialised) /, '$1 --user 70:70 ')).toEqual([expect.stringContaining('root_initialised() does not start')]);
    expect(swap(/(\$\(dirname "\$file"\)\/postgres\/Dockerfile)/, '$1.other')).toEqual([expect.stringContaining('root_initialised() does not start')]);
    expect(swap(/insert into before_the_build/, 'select 1 from before_the_build')).toEqual([expect.stringContaining('root_initialised() writes no row')]);
    expect(swap(/select note from before_the_build/, 'select 1')).toEqual([expect.stringContaining('read_back() does not read')]);
    // The rest of what it held before.
    expect(swap(/^( *)(docker compose -f "\$file" up -d --wait postgres)$/m, '$1docker build -t x "$(dirname "$file")/postgres"\n$1$2')).toEqual(
      expect.arrayContaining([expect.stringContaining('builds the image itself')]),
    );
    expect(swap(/^( *)SELFHOST_COMPOSE_FILE: deploy\/selfhost\/compose\.yml$/m, '$1SELFHOST_COMPOSE_FILE: deploy/selfhost/compose.pglite.yml')).toEqual(
      expect.arrayContaining([expect.stringContaining('the job names no deploy/selfhost/compose.yml')]),
    );
    expect(swap(/if \[ -e \/usr\/local\/bin\/gosu \]; then[^\n]*\n/, '')).toEqual([expect.stringContaining('does not check gosu is gone')]);
  });
});
