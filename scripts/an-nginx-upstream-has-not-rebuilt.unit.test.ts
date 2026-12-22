// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN NGINX UPSTREAM HAS NOT REBUILT (workplan 0119, 2026-12-02, for alpha.28;
 * the owner's decision of that day, "Scan 1: a"): the website's nginx carried
 * seven high findings, every one fixed in Alpine, because it ran upstream's
 * image as it ships and upstream had not rebuilt the tag.
 *
 * `deploy/compose/www.yml`'s `www` ran `nginx:1.31.10-alpine-slim` at the
 * digest the web image's runtime stage pins. The image scan of main on
 * 2026-12-02 (Security Scan run 46872284145) read it at 0 critical and 7 high,
 * all with a fix, in five packages of its Alpine 3.24.4: busybox,
 * busybox-binsh and ssl_client 1.37.0-r31 (CVE-2026-140044, fixed in
 * 1.37.0-r32) and libcrypto3 and libssl3 3.5.9-r1 (CVE-2026-107494 and
 * CVE-2026-124709, two denial-of-service flaws in OpenSSL's QUIC, both fixed
 * in 3.5.10-r0). Neither is within reach there: www-nginx.conf serves plain
 * HTTP on port 80 behind the front, with no QUIC, and nothing starts
 * BusyBox's web server. The web image took the same fixes in its own build;
 * the site could not, being no build at all.
 *
 * So `deploy/compose/nginx/Dockerfile` builds upstream's image with those
 * five at the versions Alpine's 3.24 serves, as the pooler's build does
 * (`a-rebuild-upstream-has-not-made`), until upstream's image carries them.
 * Its header says what was read, the risk taken and the way out.
 *
 * A FLOOR FOR BUSYBOX'S THREE (2026-12-20, for alpha.34). The RUN took
 * busybox, busybox-binsh and ssl_client at exactly 1.37.0-r32 until then.
 * Alpine's mirror keeps only a package's newest build, and that day its
 * x86_64 index served 1.37.0-r35 of the three and no longer r32, while its
 * aarch64 index still served r32: no exact build installed on both
 * platforms, and the image scan of `main` left no report for this image
 * (workplan 0119, 2026-12-20). So the RUN takes the three at 1.37.0-r32 or
 * later, as the web image does, and OpenSSL's two still at their exact
 * version. What a floor gives up: the image's name no longer says which
 * BusyBox build it holds. The RUN prints what it took, and images.yml's job
 * reads it back.
 *
 * UPSTREAM'S 1.31.11, AND THE FLOOR AT 1.37.0-r35 (2026-12-21, for alpha.35).
 * The build of `nginx:1.31.11-alpine-slim` (its index `16e1ee26…`,
 * Dependabot's #2420) stopped at the RUN's check of libcrypto3 on both
 * platforms, as THE WAY OUT says it would: the base carries libcrypto3
 * 3.5.10-r0, the version the RUN named, and busybox and busybox-binsh older
 * than 1.37.0-r32 (Images run 50486289810). So OpenSSL's two left the RUN,
 * PINS and images.yml's check, libssl3 with libcrypto3, and the RUN takes
 * BusyBox's three alone; the builds and image scan of the pull request that
 * made the move are the check on libssl3. And since the evening of
 * 2026-12-20 both of Alpine's indexes serve 1.37.0-r35 of the three, which
 * also carries Alpine's fixes for CVE-2026-38754 and CVE-2026-124747: the
 * floor is r35, so every build carries them, and an index that serves only
 * r32 is refused at the add. This holds:
 *
 *  - THE DOCKERFILE IS UPSTREAM'S IMAGE, THE PACKAGES' RUN, AND NGINX'S OWN
 *    USER. One FROM, the slim variant of an exact nginx release by tag and
 *    index digest (`an-nginx-that-carries-only-what-it-loads`); the packages'
 *    RUN, as the image's own user, root; then one RUN that makes nginx's own
 *    user, uid and gid 101, the one it runs as, as the web image's runtime
 *    stage does (since alpha.29: an outside, read-only check of 2026-12-05,
 *    GEN-21, workplan 0006 §Z), and `USER 101:101`. No other instruction: no
 *    parser directive, no COPY, ADD or `--mount` (the name hashes the
 *    instruction lines and nothing else), and no SHELL, ENTRYPOINT, CMD, ENV,
 *    STOPSIGNAL or HEALTHCHECK, which would make the image's interface other
 *    than upstream's. Neither RUN pipes anything, so neither needs a SHELL to
 *    fail on a pipe (`a-dockerfile-that-ends-as-root`, pipefail). The user's
 *    RUN is run here too, on a stand-in nginx.conf: it takes out
 *    `user  nginx;`, moves the pid file to /tmp, makes /var/cache/nginx uid
 *    101's, and refuses a base whose nginx.conf or nginx user moved;
 *  - THE RUN TAKES BUSYBOX'S THREE AT A FLOOR, AND NOTHING ELSE (and
 *    OpenSSL's two at their exact version until 2026-12-21). apk is asked
 *    for `add --no-cache name=version …` and `version -t` and nothing else:
 *    never an upgrade or another repository, and a floor, `'name>=version'`,
 *    quoted, for busybox, busybox-binsh and ssl_client alone. This guard runs
 *    the RUN on a stand-in package database and a stand-in apk that serves
 *    one build of each package, as Alpine's mirror does: it takes the three
 *    and nothing else, at whichever build at or past 1.37.0-r35 the mirror
 *    serves (r35, as both indexes do since 2026-12-20, or a later one),
 *    refuses one that serves only an older build (r32, as aarch64's still
 *    did on the morning of 2026-12-20), refuses a base that already carries
 *    any one of the three at or past its floor before it installs
 *    (upstream's image has that fix, and the RUN is on its way out), says
 *    what to do when apk cannot install them, and refuses an install that
 *    moved anything else, OpenSSL's two among them, or left one of the three
 *    below its floor;
 *  - www.yml runs it as `localhost/nginx:<builtTag>`, with `build: ./nginx`
 *    and `pull_policy: never`, no `user:` (the image's USER is nginx's own),
 *    `net.ipv4.ip_unprivileged_port_start=0` so that uid 101 binds port 80,
 *    and its healthcheck, busybox's wget, unchanged; no other service runs
 *    nginx, pulled or built. A name the
 *    Dockerfile moved past is one failure that prints the `sed` that moves
 *    it, and the `sed` is run here to show that it does. The name keeps the
 *    image scan's name for the site, `nginx`, so its code scanning category
 *    and the alerts in it stay the ones the pulled image had
 *    (`an-image-nobody-scanned`);
 *  - images.yml's `build (nginx, <arch>)` builds this directory under that
 *    name on a pull request, on both platforms, holds the image's
 *    configuration to upstream's and its user to 101:101, starts it as
 *    www.yml runs www (no capability, no new privileges, port 80 open to an
 *    ordinary user, its www-nginx.conf) and asks it with www.yml's
 *    healthcheck, word for word. Its verdict is the checks': the step is run
 *    here against a stub docker that answers as the build should, and then
 *    wrongly in turn (another user, upstream's root among them, another
 *    command, entrypoint or stop signal, another platform, a site that never
 *    answers, a package at its old version, one of BusyBox's three below its
 *    floor, r32 among them, an apk that compares nothing, process 1 not nginx
 *    or as root, workers that are not uid 101), and must fail each, and must
 *    pass BusyBox's three at a later build than their floor as at the floor;
 *  - Dependabot reads the directory in an entry of its own, the one way out
 *    it proposes (upstream's rebuild: a new digest of the tag, or a newer
 *    nginx). The web image's base moves in the apps' entry, and the pin
 *    watch says when the two differ (`a-pin-that-knows-it-is-behind`).
 *
 * TAKING A PACKAGE OUT, once upstream's image carries it (the Dockerfile's
 * header, THE WAY OUT): out of the RUN and out of PINS below in one change
 * (and out of FLOORED, for one of BusyBox's three).
 * With the RUN alone changed, the Dockerfile's checks here ask for the
 * package back; they say so now. Once the RUN names none, it goes, with PINS,
 * this file's reading of it and images.yml's check of the three; the build
 * stays, for nginx's own user.
 */

import { describe, it, expect } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LineCounter, parse as parseYaml, parseDocument } from 'yaml';
import { COMPOSE_FILES, builtTag, dockerfileBase, parseRef, readImages } from './idp-pin-watch.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(REPO_ROOT, rel), 'utf8');

const CONTEXT = 'deploy/compose/nginx';
const DOCKERFILE = `${CONTEXT}/Dockerfile`;
const WWW = 'deploy/compose/www.yml';
const IMAGES_WORKFLOW = '.github/workflows/images.yml';
const SERVICE = 'www';
const UPSTREAM = 'nginx';
const NAME = 'localhost/nginx';
/** nginx's own user and group in the base's /etc/passwd, which the image runs as (the Dockerfile's header, AS NGINX'S OWN USER). */
const OWN_USER = '101:101';
/** What lets an ordinary user bind port 80, set by www.yml as by managed.yml's web app. */
const PORT_SYSCTL = 'net.ipv4.ip_unprivileged_port_start';
/** The Dockerfile's instructions, in order. */
const KINDS = ['FROM', 'RUN', 'RUN', 'USER'] as const;

/**
 * What the RUN installs, each at the version that carries its fix, which its
 * list `for pin in` names and images.yml reads too (the Dockerfile's header,
 * WHAT IT IS): at exactly that version, or at it or later for FLOORED.
 */
const PINS: Readonly<Record<string, string>> = {
  busybox: '1.37.0-r35',
  'busybox-binsh': '1.37.0-r35',
  ssl_client: '1.37.0-r35',
};
/**
 * The packages of PINS the RUN takes at their version or later, a floor, and
 * not at one exact version: BusyBox's three, since 2026-12-20, and at
 * 1.37.0-r35 since 2026-12-21 (the Dockerfile's header, A FLOOR FOR
 * BUSYBOX'S THREE). Every package of PINS since 2026-12-21, when OpenSSL's
 * two, the last taken at one exact version, left the RUN.
 */
const FLOORED: ReadonlySet<string> = new Set(['busybox', 'busybox-binsh', 'ssl_client']);
const NAMED = Object.entries(PINS).map(([name, version]) => `${name}=${version}`);
/** The RUN's apk add, as the line writes it: a floor quoted, so the shell hands apk the `>=`. */
const ASKED = Object.entries(PINS).map(([name, version]) => (FLOORED.has(name) ? `'${name}>=${version}'` : `${name}=${version}`));
/** Said where the RUN and PINS disagree: the way out changes both, and so does a moved version. */
const PINS_MOVE_TOO =
  "Where the RUN is right (a package upstream's image carries now was taken out, or a version moved), PINS in this file names the same packages and versions, and FLOORED those of them taken at a floor: change them with the RUN, and then the cases in this file that name that package";
/** Why one of BusyBox's three is taken at a floor and at nothing else. */
const WHY_A_FLOOR =
  "Alpine's mirror keeps only a package's newest build, and on 2026-12-20 its x86_64 index served 1.37.0-r35 of BusyBox's three and its aarch64 index 1.37.0-r32, so no exact build installed on both platforms; a bare name keeps whatever the base has";

/**
 * Alpine's mirror as the stand-in apk serves it: one build of each package,
 * its newest. `busybox` is the build of BusyBox's three, which is all the
 * RUN names since 2026-12-21; `rest` serves any other package a case asks.
 */
const served = (busybox: string, rest: Readonly<Record<string, string>> = {}): Record<string, string> => ({
  ...PINS,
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
 * The base's packages as the RUN reads them, from /lib/apk/db/installed: a
 * model of `16e1ee26…`, upstream's 1.31.11-alpine-slim, and not a reading of
 * it. The 21 are those `c293b287…`, upstream's 1.31.10, which the build took
 * until 2026-12-21, carried on both platforms (each blob read and checked
 * against its digest on 2026-12-02), with nginx at a 1.31.11 build and
 * OpenSSL's two at 3.5.10-r0: libcrypto3's version, and busybox and
 * busybox-binsh older than 1.37.0-r32, are what 1.31.11's build read on both
 * platforms (Images run 50486289810, 2026-12-19).
 */
const BASE_PACKAGES: Readonly<Record<string, string>> = {
  'alpine-baselayout': '3.7.2-r1',
  'alpine-baselayout-data': '3.7.2-r1',
  'alpine-keys': '2.6-r0',
  'alpine-release': '3.24.4-r0',
  'apk-tools': '3.0.9-r0',
  busybox: '1.37.0-r31',
  'busybox-binsh': '1.37.0-r31',
  'ca-certificates-bundle': '20261020-r0',
  'gettext-envsubst': '1.0-r0',
  libapk: '3.0.9-r0',
  libcrypto3: '3.5.10-r0',
  libintl: '1.0-r0',
  libssl3: '3.5.10-r0',
  musl: '1.2.6-r3',
  'musl-utils': '1.2.6-r3',
  nginx: '1.31.11-r1',
  pcre2: '10.49-r0',
  scanelf: '1.3.9-r1',
  ssl_client: '1.37.0-r31',
  tzdata: '2026f-r0',
  zlib: '1.3.2-r1',
};

const isInstruction = (line: string) => !/^\s*(#|$)/.test(line);
const escapeForSed = (s: string) => s.replace(/[.[\]\\*^$#]/g, '\\$&');

/** The Dockerfile's instructions, each continued line joined to its first. */
function instructionsOf(text: string): string[] {
  const out: string[] = [];
  let current = '';
  for (const line of text.split('\n')) {
    if (!current && !isInstruction(line)) continue;
    current += `${current ? '\n' : ''}${line}`;
    if (!/\\\s*$/.test(line)) {
      out.push(current);
      current = '';
    }
  }
  if (current) out.push(current);
  return out;
}

const APK_COMMAND = /(?:^|[^\w.-])(?:\/[\w./-]*\/)?apk\s+(\S+)([^;&|)}]*)/g;

/**
 * What the Dockerfile asks of apk that its line would not say. Only
 * `apk add --no-cache name=1.2.3-r0 …`, with a quoted floor
 * (`'name>=1.2.3-r0'`) for FLOORED and for nothing else, and `apk version
 * -t` pass, so a message the RUN prints must not say "apk" before a space.
 */
function apkProblems(instructions: readonly string[]): string[] {
  const problems: string[] = [];
  for (const instruction of instructions) {
    for (const m of instruction.matchAll(APK_COMMAND)) {
      const [subcommand, rest] = [m[1]!, m[2]!];
      if (subcommand === 'version') {
        if (!/^\s+(-t|--test)\s/.test(rest)) problems.push(`\`apk version${rest.trimEnd()}\`: apk compares versions here with \`-t\` and does nothing else`);
        continue;
      }
      if (subcommand !== 'add') {
        problems.push(`\`apk ${subcommand}\` changes what is installed by what Alpine's mirror holds that day, which the image's name does not say. Name each package at its exact version in an \`apk add --no-cache\``);
        continue;
      }
      const words = rest.trim().split(/\s+/).filter(Boolean);
      const options = words.filter((w) => w.startsWith('-'));
      const packages = words.filter((w) => !w.startsWith('-'));
      for (const option of options.filter((o) => o !== '--no-cache')) problems.push(`\`apk add ${option}\`: an option beyond --no-cache reaches past the versions the line names`);
      if (!options.includes('--no-cache')) problems.push('`apk add` without --no-cache');
      if (!packages.length) problems.push('`apk add` names no package on its line');
      for (const pkg of packages) {
        const floor = /^(['"])([a-z0-9][a-z0-9._+-]*)>=\d[0-9a-z._]*-r\d+\1$/.exec(pkg);
        const exact = /^([a-z0-9][a-z0-9._+-]*)=\d[0-9a-z._]*-r\d+$/.exec(pkg);
        const name = floor?.[2] ?? exact?.[1] ?? /^['"]?([a-z0-9][a-z0-9._+-]*)/.exec(pkg)?.[1] ?? pkg;
        if (FLOORED.has(name)) {
          if (floor) continue;
          if (/^[a-z0-9][a-z0-9._+-]*>=/.test(pkg)) problems.push(`\`apk add\` takes \`${pkg}\` unquoted: the shell reads its \`>\` as a redirection, and apk gets the bare name. Quote the floor (\`'${name}>=1.2.3-r0'\`)`);
          else problems.push(`\`apk add\` takes \`${pkg}\`, not a floor (\`'${name}>=1.2.3-r0'\`, quoted): ${WHY_A_FLOOR}`);
        } else if (!exact) {
          problems.push(`\`apk add\` takes \`${pkg}\`, not one exact version (\`name=1.2.3-r0\`): a floor, or no version, builds whatever Alpine's mirror holds that day under the same name, and only BusyBox's three are taken at a floor`);
        }
      }
    }
  }
  return problems;
}

/** What is wrong with the Dockerfile; empty when it holds. */
function dockerfileProblems(text: string): string[] {
  const problems: string[] = [];
  let base: ReturnType<typeof dockerfileBase> | null = null;
  try {
    base = dockerfileBase(text);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  if (base) {
    if (base.repo !== UPSTREAM) problems.push(`it builds on ${base.repo}, not ${UPSTREAM}`);
    if (!/^\d+\.\d+\.\d+-alpine-slim$/.test(base.tag)) problems.push(`its base is ${base.tag}, not an exact release of upstream's -alpine-slim (\`1.31.11-alpine-slim\`)`);
  }
  for (const line of text.split('\n')) {
    if (!/^\s*#\s*[a-z][a-z0-9]*\s*=/i.test(line)) break;
    problems.push(`\`${line}\` is a parser directive: it changes the build, and the image's name skips it as a comment. Remove it`);
  }
  const instructions = instructionsOf(text);
  const kinds = instructions.map((i) => /^\s*(\S+)/.exec(i)?.[1]?.toUpperCase() ?? '');
  if (JSON.stringify(kinds) !== JSON.stringify(KINDS)) {
    return [...problems, `its instructions are ${JSON.stringify(kinds)}, not ${KINDS.join(', ')}: anything else reads files the name does not cover, or changes upstream's interface or the user nginx runs as`];
  }
  const [, packages, user, last] = instructions as [string, string, string, string];
  for (const run of [packages, user]) {
    if (/--mount\b/i.test(run)) problems.push(`\`${run.split('\n')[0]}\` mounts something the name does not cover`);
  }
  // nginx's own user (the Dockerfile's header, AS NGINX'S OWN USER): the RUN that makes it so, run below, and the USER after it.
  if (!/^RUN set -eu;/.test(user)) problems.push("nginx's user's RUN does not start with `set -eu;`: a check that fails could be passed by");
  if (!user.includes(`sed -i -e '/^user  nginx;$/d' -e 's|^pid        /run/nginx\\.pid;$|pid        /tmp/nginx.pid;|' "$conf"`)) problems.push("nginx's user's RUN does not take `user  nginx;` out of nginx.conf and move its pid file to /tmp, and nothing else, as the web image's does");
  const chowns = [...user.matchAll(/\bchown\b[^;\n]*/g)].map((m) => m[0].trim());
  if (JSON.stringify(chowns) !== JSON.stringify([`chown ${OWN_USER} /var/cache/nginx`])) problems.push(`nginx's user's RUN chowns ${JSON.stringify(chowns)}, not /var/cache/nginx alone to ${OWN_USER}: nginx writes its temp directories there and nowhere else here`);
  if (last.trim() !== `USER ${OWN_USER}`) problems.push(`its last instruction is \`${last.trim()}\`, not \`USER ${OWN_USER}\`: nginx's own user, by number (the Dockerfile's header, AS NGINX'S OWN USER)`);
  problems.push(...apkProblems(instructions));
  // The RUN names the five once in its checks and once in its apk add, BusyBox's three there at their floor.
  if (!/^RUN set -eu;/.test(packages)) problems.push("the packages' RUN does not start with `set -eu;`: a check that fails could be passed by");
  const listed = /\bfor pin in ([^;]*); do\b/.exec(packages)?.[1]?.trim().split(/\s+/) ?? [];
  if (JSON.stringify(listed) !== JSON.stringify(NAMED)) problems.push(`the RUN checks ${JSON.stringify(listed)} against the base, not ${NAMED.join(' ')}. ${PINS_MOVE_TOO}`);
  if (!packages.includes(`apk add --no-cache ${ASKED.join(' ')} ||`)) problems.push(`the RUN's apk add does not take ${ASKED.join(' ')}, BusyBox's three at their floor and the rest at their exact version. ${PINS_MOVE_TOO}`);
  return problems;
}

/**
 * A stand-in for apk in the RUN's shell. `version -t` compares as apk does
 * for the versions the tests give it. `add` reads Alpine's mirror from
 * APK_STUB_INDEX, one build of each package, its newest, as the mirror keeps
 * them: `name=version` takes that build only if it is that version, and
 * `name>=version` only if it is that version or later. Anything else fails
 * as apk fails, in apk's words, before anything is installed. In `more` it
 * also moves one package more (APK_STUB_MORE, `name=version`), and in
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
    const build = index[name];
    if (build !== undefined && (op === '=' ? build === version : compare(build, version) >= 0)) moves.push([name, build]);
    else broken.push('  ' + name + '-' + (line(name).exec(db)?.[2] ?? build) + ':\n    breaks: world[' + arg + ']\n');
  }
  if (broken.length) {
    process.stderr.write('ERROR: unable to select packages:\n' + broken.join(''));
    process.exit(1);
  }
  if (process.env.APK_STUB_MODE === 'stale') process.exit(0);
  if (process.env.APK_STUB_MODE === 'more') moves.push(process.env.APK_STUB_MORE.split('='));
  for (const [name, version] of moves) db = db.replace(line(name), '$1' + version);
  fs.writeFileSync(process.env.APK_STUB_DB, db);
  process.exit(0);
}
process.stderr.write('the stand-in apk has no ' + command + '\n');
process.exit(2);
`;

/** The Dockerfile's RUN that asks apk for the five, as a build hands it to the base's /bin/sh. */
function runOf(dockerfile: string): string {
  const runs = instructionsOf(dockerfile).filter((i) => /^RUN\s/.test(i) && /\bapk add\b/.test(i)).map((i) => i.replace(/^RUN\s+/, ''));
  expect(runs, 'the Dockerfile has not one RUN that asks apk for the packages').toHaveLength(1);
  return runs[0]!;
}

/** The Dockerfile's RUN that makes nginx's own user the one it runs as: the one that names nginx.conf. */
function userRunOf(dockerfile: string): string {
  const runs = instructionsOf(dockerfile).filter((i) => /^RUN\s/.test(i) && i.includes('/etc/nginx/nginx.conf')).map((i) => i.replace(/^RUN\s+/, ''));
  expect(runs, 'the Dockerfile has not one RUN that names nginx.conf').toHaveLength(1);
  return runs[0]!;
}

/**
 * The base's /etc/nginx/nginx.conf, upstream's for the slim variant. The RUN
 * reads two of its lines, `user  nginx;` and `pid        /run/nginx.pid;`,
 * which the web image's runtime stage reads on the same digest
 * (apps/web/Dockerfile) and every build of it proves are there.
 */
const BASE_NGINX_CONF = [
  'user  nginx;',
  'worker_processes  auto;',
  '',
  'error_log  /var/log/nginx/error.log notice;',
  'pid        /run/nginx.pid;',
  '',
  '',
  'events {',
  '    worker_connections  1024;',
  '}',
  '',
  '',
  'http {',
  '    include       /etc/nginx/mime.types;',
  '    default_type  application/octet-stream;',
  '',
  "    log_format  main  '$remote_addr - $remote_user [$time_local] \"$request\" '",
  "                      '$status $body_bytes_sent \"$http_referer\" '",
  "                      '\"$http_user_agent\" \"$http_x_forwarded_for\"';",
  '',
  '    access_log  /var/log/nginx/access.log  main;',
  '',
  '    sendfile        on;',
  '',
  '    keepalive_timeout  65;',
  '',
  '    include /etc/nginx/conf.d/*.conf;',
  '}',
  '',
].join('\n');

/**
 * Runs nginx's user's RUN on a stand-in nginx.conf and /var/cache/nginx, with
 * `id` answering `ids` for nginx and `chown` written down, not done: what it
 * exited with, what it said, the nginx.conf it left and what it chowned.
 */
function runUser(dockerfile: string, conf: string = BASE_NGINX_CONF, ids: readonly [string, string] = ['101', '101']) {
  const dir = mkdtempSync(join(tmpdir(), 'site-user-'));
  try {
    mkdirSync(join(dir, 'etc/nginx'), { recursive: true });
    mkdirSync(join(dir, 'var/cache/nginx'), { recursive: true });
    writeFileSync(join(dir, 'etc/nginx/nginx.conf'), conf);
    writeFileSync(join(dir, 'chowned'), '');
    const stubs = [
      `id() { case "$1 $2" in '-u nginx') echo ${ids[0]} ;; '-g nginx') echo ${ids[1]} ;; *) echo "unexpected: id $*" >&2; return 2 ;; esac; }`,
      `chown() { printf '%s\\n' "$*" >> '${join(dir, 'chowned')}'; }`,
    ].join('\n');
    const script = userRunOf(dockerfile).replaceAll('/etc/nginx/', `${join(dir, 'etc/nginx')}/`).replaceAll('/var/cache/nginx', join(dir, 'var/cache/nginx'));
    const ran = spawnSync('sh', ['-c', `${stubs}\n${script}`], { encoding: 'utf8', env: { PATH: process.env['PATH'] ?? '/usr/bin:/bin', LC_ALL: 'C' } });
    return {
      status: ran.status,
      stderr: ran.stderr,
      conf: readFileSync(join(dir, 'etc/nginx/nginx.conf'), 'utf8'),
      chowned: readFileSync(join(dir, 'chowned'), 'utf8').split('\n').filter(Boolean).map((l) => l.replaceAll(dir, '')),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Runs the RUN on a package database of `base` and the stand-in apk, which
 * serves `index` (SERVED unless given; in `more` it also moves `more`, in
 * `stale` it installs nothing): what it exited with, what it said, what it
 * asked apk and what it left installed. This machine's sh and sort run it,
 * in the C locale, which orders bytes as busybox's sort does.
 */
function runPackages(
  dockerfile: string,
  mode: 'ok' | 'more' | 'stale',
  base: Readonly<Record<string, string>> = BASE_PACKAGES,
  more = 'musl=1.2.6-r4',
  index: Readonly<Record<string, string>> = SERVED,
) {
  const dir = mkdtempSync(join(tmpdir(), 'site-apk-'));
  try {
    mkdirSync(join(dir, 'bin'));
    mkdirSync(join(dir, 'tmp'));
    writeFileSync(join(dir, 'bin/package.json'), '{"type":"commonjs"}\n');
    writeFileSync(join(dir, 'bin/apk'), `#!${process.execPath}\n${APK_STUB}`, { mode: 0o755 });
    writeFileSync(join(dir, 'installed'), Object.entries(base).map(([name, version]) => `P:${name}\nV:${version}\nA:aarch64\n`).join('\n'));
    const script = runOf(dockerfile).replaceAll('/tmp/', `${join(dir, 'tmp')}/`).replaceAll('/lib/apk/db/installed', join(dir, 'installed'));
    expect(script, 'the RUN reads a package database this test did not stand in for').not.toContain('/lib/apk/');
    writeFileSync(join(dir, 'log'), '');
    const ran = spawnSync('sh', ['-c', script], {
      encoding: 'utf8',
      env: {
        PATH: `${join(dir, 'bin')}:${process.env['PATH'] ?? ''}`,
        LC_ALL: 'C',
        APK_STUB_MODE: mode,
        APK_STUB_MORE: more,
        APK_STUB_INDEX: JSON.stringify(index),
        APK_STUB_DB: join(dir, 'installed'),
        APK_STUB_LOG: join(dir, 'log'),
      },
    });
    const installed = Object.fromEntries([...readFileSync(join(dir, 'installed'), 'utf8').matchAll(/^P:(.+)\nV:(.+)$/gm)].map((m) => [m[1]!, m[2]!]));
    return { status: ran.status, stdout: ran.stdout, stderr: ran.stderr, asked: readFileSync(join(dir, 'log'), 'utf8'), installed, left: readdirSync(join(dir, 'tmp')) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

interface Service {
  image?: string;
  build?: string | { context?: string };
  pull_policy?: string;
  user?: string | number;
  read_only?: boolean;
  tmpfs?: string[];
  security_opt?: string[];
  cap_drop?: string[];
  cap_add?: string[];
  sysctls?: Record<string, string | number> | string[];
  healthcheck?: { test?: string | string[] };
  volumes?: string[];
}

const servicesOf = (text: string) => (parseYaml(text) as { services: Record<string, Service> }).services;

/** A service's value of one sysctl, in either of Compose's forms, as text; undefined where it sets none. */
function sysctlOf(svc: Service, name: string): string | undefined {
  const set = svc.sysctls;
  if (Array.isArray(set)) {
    const entry = set.find((s) => s.split('=')[0]?.trim() === name);
    return entry === undefined ? undefined : entry.slice(entry.indexOf('=') + 1).trim();
  }
  const value = set?.[name];
  return value === undefined ? undefined : String(value);
}

/** The words of www's healthcheck, as the container runs them, without the `CMD` before them; null for any other form. */
function healthcheckOf(svc: Service): string[] | null {
  const test = svc.healthcheck?.test;
  return Array.isArray(test) && test[0] === 'CMD' && test.length > 1 ? test.slice(1) : null;
}

/** What is wrong with www.yml's site and the other compose files; empty when it holds. */
function composeProblems(www: string, dockerfile: string, others: Readonly<Record<string, string>> = {}): string[] {
  const problems: string[] = [];
  const want = `${NAME}:${builtTag(dockerfile)}`;
  const services = servicesOf(www);
  const svc = services[SERVICE];
  if (!svc) return [`${WWW} has no ${SERVICE}`];
  for (const [file, text] of [[WWW, www] as const, ...Object.entries(others)]) {
    for (const [name, other] of Object.entries(servicesOf(text) ?? {})) {
      const repo = other.image ? parseRef(other.image).repo : '';
      if (file === WWW && name === SERVICE) continue;
      if (repo === UPSTREAM || repo === NAME) problems.push(`${file}:${name} runs ${String(other.image)}: only ${WWW}'s ${SERVICE} runs the site's nginx, and it runs ${want}, built from ./nginx`);
    }
  }
  if (svc.image !== want) {
    if (svc.image && parseRef(svc.image).repo === NAME) {
      const lineCounter = new LineCounter();
      const node = parseDocument(www, { lineCounter }).getIn(['services', SERVICE, 'image'], true) as { range?: [number, number, number] } | undefined;
      const line = node?.range ? lineCounter.linePos(node.range[0]).line : 0;
      problems.push(
        [
          `${DOCKERFILE}'s instructions changed, so the image it builds is named ${want} now, and ${WWW}:${line} (${SERVICE}) still gives ${svc.image}.`,
          'Compose builds an image only where its name is missing, so under the old name every machine that has it keeps running the old build. Move the line, from the repository root:',
          `  sed -i -e 's#${escapeForSed(svc.image)}#${want}#' ${WWW}`,
          'Nothing else names it: the image scan, the pin watch and images.yml read www.yml and the Dockerfile.',
          "The twelve hex digits are the SHA-256 of the Dockerfile's instruction lines, comments and blank lines left out:",
          `  grep -Ev '^[[:space:]]*(#|$)' ${DOCKERFILE} | sha256sum | cut -c1-12`,
        ].join('\n'),
      );
    } else if (svc.image && parseRef(svc.image).repo === UPSTREAM) {
      problems.push(`${WWW}:${SERVICE} runs ${svc.image}, upstream's image, on packages Alpine has fixed since: run ${want}, built from ./nginx, or take the whole build out as the Dockerfile's header says (THE WAY OUT)`);
    } else {
      problems.push(`${SERVICE} runs ${String(svc.image)}, not ${want}, built from ./nginx`);
    }
  }
  if (svc.build !== './nginx') problems.push(`${SERVICE}'s build: is ${JSON.stringify(svc.build)}, not the bare \`./nginx\`: args, a target or a Dockerfile of its own are inputs the name does not carry`);
  if (svc.pull_policy !== 'never') problems.push(`${SERVICE} has pull_policy ${String(svc.pull_policy)}, not never: no registry serves ${want}`);
  if (svc.user !== undefined) problems.push(`${SERVICE} sets user: ${String(svc.user)}; the image's own user is nginx's, ${OWN_USER}, its Dockerfile's USER, which images.yml's job reads: a user here would run something else`);
  const port = sysctlOf(svc, PORT_SYSCTL);
  if (port !== '0') problems.push(`${SERVICE} sets ${PORT_SYSCTL} to ${String(port)}, not 0: nginx runs as uid 101 and binds port 80 by it. Docker's default is the same, and the file says it so that port 80 does not rest on a daemon default`);
  const check = healthcheckOf(svc);
  if (!check || check[0] !== 'wget') problems.push(`${SERVICE}'s healthcheck is not an exec-form busybox wget any more: images.yml's job asks the build with it, word for word`);
  return problems;
}

interface Step {
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
}
interface Job {
  name?: string;
  if?: string;
  permissions?: Record<string, string>;
  strategy?: { matrix?: { include?: Array<{ arch?: string; runner?: string }> } };
  steps: Step[];
}

const jobOf = (workflow: string) => (parseYaml(workflow) as { jobs: Record<string, Job> }).jobs['nginx'];
/** The step that builds and asks the site's nginx. */
const stepOf = (workflow: string) => jobOf(workflow)?.steps.find((s) => s.run?.includes('docker build'))?.run ?? '';

/** What is wrong with images.yml's build of the site's nginx; empty when it holds. */
function workflowProblems(workflow: string, www: string): string[] {
  const problems: string[] = [];
  const job = jobOf(workflow);
  if (!job) return ["images.yml has no nginx job: nothing builds the site's nginx before a machine does, on either platform"];
  if (job.name !== 'build (nginx, ${{ matrix.arch }})') problems.push(`its name is ${String(job.name)}, not build (nginx, \${{ matrix.arch }}), which every-pr-check-is-classified and docs/testing.md name among the checks not to require`);
  if (job.if !== "github.event_name == 'pull_request'") problems.push(`it runs ${String(job.if)}, not on a pull request only`);
  if (JSON.stringify(job.permissions) !== JSON.stringify({ contents: 'read' })) problems.push(`its permissions are ${JSON.stringify(job.permissions)}, not contents: read`);
  const legs = (job.strategy?.matrix?.include ?? []).map((l) => `${String(l.arch)} on ${String(l.runner)}`);
  if (JSON.stringify(legs) !== JSON.stringify(['amd64 on ubuntu-24.04', 'arm64 on ubuntu-24.04-arm'])) problems.push(`it builds ${JSON.stringify(legs)}, not amd64 and arm64, each natively: Alpine builds the packages per platform`);
  const checkout = job.steps.find((s) => s.uses?.startsWith('actions/checkout@'));
  if (checkout?.with?.['persist-credentials'] !== false) problems.push('its checkout keeps a credential');
  const step = job.steps.find((s) => s.run?.includes('docker build'));
  if (JSON.stringify(step?.env) !== JSON.stringify({ ARCH: '${{ matrix.arch }}' })) problems.push(`its step's env is ${JSON.stringify(step?.env)}, not ARCH from the matrix alone`);
  const run = stepOf(workflow);
  if (!/^set -euo pipefail$/m.test(run)) problems.push('its script does not start with set -euo pipefail');
  if (!run.includes(`docker build --pull --progress=plain --tag "$ref" ${CONTEXT}\n`)) problems.push(`it does not build ${CONTEXT} under the name it read`);
  if (!run.includes(`\\(${NAME.replace('/', '\\/')}:[^[:space:]]*\\)`)) problems.push(`it does not read the name from www.yml's ${NAME} line`);
  const svc = servicesOf(www)[SERVICE];
  if (!svc) return [...problems, `${WWW} has no ${SERVICE}`];
  // www.yml's healthcheck, word for word.
  const asked = /^\s*healthcheck=\((.*)\)$/m.exec(run)?.[1]?.trim().split(/\s+/);
  const healthcheck = healthcheckOf(svc);
  if (!healthcheck || JSON.stringify(asked) !== JSON.stringify(healthcheck)) problems.push(`it asks the site with \`${String(asked?.join(' '))}\`, and ${SERVICE}'s healthcheck is \`${String(healthcheck?.join(' '))}\`: the two move together`);
  if (!run.includes('if docker exec site-built "${healthcheck[@]}" >/dev/null; then')) problems.push('it does not run that command in the container');
  // The container as www.yml runs it.
  const start = /docker run -d --name site-built \\\n([\s\S]*?)"\$ref" >\/dev\/null\n/.exec(run)?.[1] ?? '';
  const flags = [
    [svc.read_only === true, '--read-only'],
    [(svc.tmpfs ?? []).length > 0, '--tmpfs'],
    [JSON.stringify(svc.security_opt) === '["no-new-privileges:true"]', '--security-opt no-new-privileges:true'],
    [JSON.stringify(svc.cap_drop) === '["ALL"]', '--cap-drop ALL'],
    [sysctlOf(svc, PORT_SYSCTL) === '0', `--sysctl ${PORT_SYSCTL}=0`],
  ] as const;
  for (const [inCompose, flag] of flags) {
    if (inCompose !== start.includes(`${flag} `)) problems.push(`it starts the site ${start.includes(`${flag} `) ? 'with' : 'without'} ${flag}, and ${SERVICE} in www.yml does the other: the two move together`);
  }
  const added = [...start.matchAll(/--cap-add (\S+)/g)].map((m) => m[1]!).sort();
  if (JSON.stringify(added) !== JSON.stringify([...(svc.cap_add ?? [])].sort())) problems.push(`it starts the site with the capabilities ${JSON.stringify(added)}, and ${SERVICE} in www.yml keeps ${JSON.stringify(svc.cap_add)}: the two move together`);
  if (/--privileged\b|--user\b|\s-u\s/.test(start)) problems.push(`it starts the site with privileges or a user ${SERVICE} does not have`);
  const conf = (svc.volumes ?? []).find((v) => v.endsWith(':/etc/nginx/conf.d/default.conf:ro'));
  if (!conf || !start.includes(`-v "$PWD/deploy/compose/${conf.replace(/^\.\//, '')}" `)) problems.push(`it does not mount ${SERVICE}'s www-nginx.conf (${String(conf)}) as www.yml does`);
  if (!(svc.volumes ?? []).some((v) => v.endsWith(':/usr/share/nginx/html:ro')) || !/-v "[^"]+:\/usr\/share\/nginx\/html:ro" /.test(start)) problems.push('it mounts no page, read-only, where www.yml mounts the site');
  const commands = run.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
  for (const line of commands) {
    if (/(^|[\s;&|(])exit\b/.test(line) && !/(^|[\s;&|(])exit 1"?$/.test(line)) problems.push(`\`${line}\` exits, and not to fail`);
  }
  return problems;
}

/**
 * The stubs the step runs against, as shell functions ahead of it. `docker`:
 * every call is logged; the pull, the build and the run succeed; `image
 * inspect` answers upstream's configuration for the base, and for the build
 * too unless WRONG_FIELD names a field, and the platform PLATFORM names;
 * `exec` answers the healthcheck with HEALTH, the package database with
 * PACKAGES, process 1 with PID1_UID and PID1_COMM, every process's status
 * with nginx's master and a worker for each uid in WORKER_UIDS, and the
 * image's own `apk version -t` as apk compares (sort -V, which agrees with
 * it on every version these tests give it), or with nothing unless
 * APK_ANSWERS is yes.
 * `sleep` returns.
 */
const STUBS = String.raw`docker() {
  printf '%s\n' "$*" >> "$DOCKER_LOG"
  case "$1" in
    pull|build) return 0 ;;
    run) echo 0123456789ab ;;
    image)
      case "$4" in
        '{{.Os}}/{{.Architecture}}') echo "$PLATFORM" ;;
        '{{.Id}}, user "{{.Config.User}}"') echo 'sha256:stub, user "101:101"' ;;
        '{{json .Config.'*'}}')
          field="$(printf '%s' "$4" | sed -e 's/^{{json \.Config\.//' -e 's/}}$//')"
          case "$5" in localhost/*) if [ "$field" = "$WRONG_FIELD" ]; then echo '"not upstream"'; return 0; fi ;; esac
          case "$field" in
            User) case "$5" in localhost/*) echo "$BUILT_USER" ;; *) echo '""' ;; esac ;;
            Entrypoint) echo '["/docker-entrypoint.sh"]' ;;
            Cmd) echo '["nginx","-g","daemon off;"]' ;;
            StopSignal) echo '"SIGQUIT"' ;;
            WorkingDir) echo '"/"' ;;
            ExposedPorts) echo '{"80/tcp":{}}' ;;
            Env) echo '["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin","NGINX_VERSION=1.31.11"]' ;;
            *) echo "unexpected field: $field" >&2; return 3 ;;
          esac ;;
        *) echo "unexpected: docker $*" >&2; return 3 ;;
      esac ;;
    exec)
      shift 2
      case "$*" in
        'wget -q -O - http://127.0.0.1:80/') return "$HEALTH" ;;
        awk*' /lib/apk/db/installed') printf '%s\n' "$PACKAGES" ;;
        awk*' /proc/1/status') echo "$PID1_UID" ;;
        'cat /proc/1/comm') echo "$PID1_COMM" ;;
        'sh -c cat /proc/[0-9]*/status')
          printf 'Name:\tnginx\nPid:\t1\nPPid:\t0\nUid:\t%s\t%s\t%s\t%s\n' "$PID1_UID" "$PID1_UID" "$PID1_UID" "$PID1_UID"
          n=30
          for uid in $WORKER_UIDS; do
            n=$((n + 1))
            printf 'Name:\tnginx\nPid:\t%s\nPPid:\t1\nUid:\t%s\t%s\t%s\t%s\n' "$n" "$uid" "$uid" "$uid" "$uid"
          done
          printf 'Name:\tsh\nPid:\t40\nPPid:\t0\nUid:\t0\t0\t0\t0\nName:\tcat\nPid:\t41\nPPid:\t40\nUid:\t0\t0\t0\t0\n' ;;
        'apk version -t '*)
          [ "$APK_ANSWERS" = yes ] || return 0
          if [ "$4" = "$5" ]; then echo '='; return 0; fi
          first="$(printf '%s\n%s\n' "$4" "$5" | sort -V | sed -n 1p)"
          if [ "$first" = "$4" ]; then echo '<'; else echo '>'; fi ;;
        *) echo "unexpected: docker exec $*" >&2; return 3 ;;
      esac ;;
    *) echo "unexpected: docker $*" >&2; return 3 ;;
  esac
}
sleep() { :; }
`;

/** What the stub docker answers when the build is as it should be. */
const RIGHT: Readonly<Record<string, string>> = {
  WRONG_FIELD: '',
  BUILT_USER: `"${OWN_USER}"`,
  PLATFORM: 'linux/amd64',
  HEALTH: '0',
  PACKAGES: [...Object.entries({ ...BASE_PACKAGES, ...PINS })].map(([name, version]) => `${name}=${version}`).join('\n'),
  APK_ANSWERS: 'yes',
  PID1_UID: '101',
  PID1_COMM: 'nginx',
  WORKER_UIDS: '101 101',
};

/** RIGHT's packages with BusyBox's three at 1.37.0-r36, a later build than their floor, which the mirror will serve one day. */
const BUSYBOX_LATER = RIGHT['PACKAGES']!.replace(/^(busybox|busybox-binsh|ssl_client)=1\.37\.0-r35$/gm, '$1=1.37.0-r36');

/** Wrong answers, each given to the step in a run of its own: none may pass. */
const WRONG: ReadonlyArray<readonly [what: string, answers: Record<string, string>]> = [
  ['a build whose user is another', { WRONG_FIELD: 'User' }],
  ["a build that keeps upstream's user, root", { BUILT_USER: '""' }],
  ["a build whose command is not upstream's", { WRONG_FIELD: 'Cmd' }],
  ["a build whose entrypoint is not upstream's", { WRONG_FIELD: 'Entrypoint' }],
  ["a build whose stop signal is not upstream's", { WRONG_FIELD: 'StopSignal' }],
  ['a build for another platform', { PLATFORM: 'linux/arm64' }],
  ['a site that never passes the healthcheck', { HEALTH: '1' }],
  ["a package still at the base's version", { PACKAGES: RIGHT['PACKAGES']!.replace('busybox-binsh=1.37.0-r35', 'busybox-binsh=1.37.0-r31') }],
  ["one of BusyBox's three below its floor", { PACKAGES: RIGHT['PACKAGES']!.replace('busybox=1.37.0-r35', 'busybox=1.37.0-r31') }],
  ["one of BusyBox's three at 1.37.0-r32, the floor until 2026-12-21", { PACKAGES: RIGHT['PACKAGES']!.replace('ssl_client=1.37.0-r35', 'ssl_client=1.37.0-r32') }],
  ["one of BusyBox's three the image does not carry", { PACKAGES: RIGHT['PACKAGES']!.replace(/^ssl_client=.*\n?/m, '') }],
  ['an exec that reads no package database', { PACKAGES: '' }],
  ['an image whose apk compares nothing', { APK_ANSWERS: 'no' }],
  ['process 1 as root', { PID1_UID: '0' }],
  ['process 1 a shell, not nginx', { PID1_COMM: 'sh' }],
  ['a worker as root', { WORKER_UIDS: '101 0' }],
  ['no worker at all', { WORKER_UIDS: '' }],
];

/** Runs the step as GitHub runs it (bash -eo pipefail), in this checkout, after the stubs. */
function runStep(run: string, answers: Record<string, string> = {}): { status: number; out: string; docker: string[] } {
  const dir = mkdtempSync(join(tmpdir(), 'site-step-'));
  try {
    const script = join(dir, 'step.sh');
    writeFileSync(script, `${STUBS}${run}`);
    const log = join(dir, 'docker.log');
    writeFileSync(log, '');
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: { PATH: process.env['PATH'] ?? '/usr/bin:/bin', HOME: dir, CI: 'true', GITHUB_ACTIONS: 'true', RUNNER_TEMP: dir, ARCH: 'amd64', DOCKER_LOG: log, ...RIGHT, ...answers },
    });
    return { status: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, docker: readFileSync(log, 'utf8').split('\n').filter(Boolean) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** What is wrong with the job's verdict; empty when it holds. */
function verdictProblems(workflow: string, dockerfile: string): string[] {
  const run = stepOf(workflow);
  const want = `${NAME}:${builtTag(dockerfile)}`;
  const right = runStep(run);
  if (right.status !== 0 || /^::error::/m.test(right.out)) return [`with a build as it should be, the step exits ${right.status}:\n${right.out}`];
  // BusyBox's three past their floor, as a build takes them once the mirror serves a later one: what the floor is for, and the step says which build it read.
  const later = runStep(run, { PACKAGES: BUSYBOX_LATER });
  if (later.status !== 0 || /^::error::/m.test(later.out)) return [`with BusyBox's three at 1.37.0-r36, the step exits ${later.status}: their floor takes a later build\n${later.out}`];
  if (!later.out.includes('busybox=1.37.0-r36') || !right.out.includes('busybox=1.37.0-r35')) return [`the step does not say which build of BusyBox the image carries:\n${later.out}`];
  if (!right.docker.includes(`build --pull --progress=plain --tag ${want} ${CONTEXT}`)) return [`the step does not build ${CONTEXT} as ${want}: ${JSON.stringify(right.docker)}`];
  if (!right.docker.includes(`pull --quiet ${dockerfileBase(dockerfile).ref}`)) return [`the step does not pull the Dockerfile's base to compare with: ${JSON.stringify(right.docker)}`];
  for (const [what, answers] of WRONG) {
    const r = runStep(run, answers);
    if (r.status === 0 || !/^::error::/m.test(r.out)) return [`with ${what}, the step exits ${r.status} without an error: its verdict is not the checks'\n${r.out}`];
  }
  return [];
}

describe("the site's nginx is upstream's image with BusyBox's three Alpine packages at a floor, and nothing else changed", () => {
  const dockerfile = read(DOCKERFILE);
  const swap = (from: RegExp | string, to: string) => {
    const text = dockerfile.replace(from, to);
    expect(text, `${String(from)} matched nothing`).not.toBe(dockerfile);
    return text;
  };

  it("the Dockerfile is a FROM by tag and digest, the packages' RUN as the image's own user, and nginx's own user after it", () => {
    expect(dockerfileProblems(dockerfile)).toEqual([]);
  });

  it("nginx's user's RUN takes the user line out, moves the pid file to /tmp and gives uid 101 nginx's cache, and refuses a base that moved", () => {
    const ok = runUser(dockerfile);
    expect(ok.stderr).toBe('');
    expect(ok.status).toBe(0);
    // nginx.conf as the base has it, but for those two lines.
    expect(ok.conf).toBe(BASE_NGINX_CONF.replace('user  nginx;\n', '').replace('pid        /run/nginx.pid;', 'pid        /tmp/nginx.pid;'));
    expect(ok.chowned).toEqual([`${OWN_USER} /var/cache/nginx`]);
    // A base whose nginx.conf no longer has either line, or names a second user: refused before anything is chowned.
    for (const [conf, said] of [
      [BASE_NGINX_CONF.replace('user  nginx;\n', ''), "has no line 'user  nginx;'"],
      [BASE_NGINX_CONF.replace('pid        /run/nginx.pid;', 'pid        /var/run/nginx.pid;'), "has no line 'pid        /run/nginx.pid;'"],
      [`user  www-data;\n${BASE_NGINX_CONF}`, 'still names a user'],
    ] as const) {
      const moved = runUser(dockerfile, conf);
      expect(moved.status, said).toBe(1);
      expect(moved.stderr, said).toContain(said);
      expect(moved.chowned, said).toEqual([]);
    }
    // A base whose nginx is another uid or gid: refused too.
    for (const ids of [['102', '101'], ['101', '102']] as const) {
      const other = runUser(dockerfile, BASE_NGINX_CONF, ids);
      expect(other.status, ids.join(':')).toBe(1);
      expect(other.stderr).toContain(`the image's nginx is ${ids.join(':')}, not 101:101`);
      expect(other.chowned).toEqual([]);
    }
  });

  it('refuses each way the Dockerfile could drift from its name, from upstream, or from what it names', () => {
    const problems = (from: RegExp | string, to: string) => dockerfileProblems(swap(from, to));
    const base = dockerfileBase(dockerfile);
    // Another image, a variant that is not slim, a tag that is no exact release, a tag without its digest.
    expect(problems(/^FROM nginx:/m, 'FROM nginxinc/nginx-unprivileged:')).toEqual([expect.stringContaining(`not ${UPSTREAM}`)]);
    expect(problems(/^FROM nginx:(\d+\.\d+\.\d+)-alpine-slim@/m, 'FROM nginx:$1-alpine@')).toEqual([expect.stringContaining('not an exact release')]);
    expect(problems(/^FROM nginx:\d+\.\d+\.\d+-alpine-slim@/m, 'FROM nginx:mainline-alpine-slim@')).toEqual([expect.stringContaining('not an exact release')]);
    expect(problems(base.ref, `${UPSTREAM}:${base.tag}`)).toEqual([expect.stringContaining('carries no tag and digest')]);
    // What a build reads that the name does not cover, and an interface, or a user, that is no longer upstream's.
    expect(dockerfileProblems(`# syntax=docker/dockerfile:1\n${dockerfile}`)).toEqual([expect.stringContaining('is a parser directive')]);
    for (const line of [
      'COPY www-nginx.conf /etc/nginx/conf.d/default.conf',
      'ADD https://example.org/x /tmp/',
      'USER 101:101',
      'SHELL ["/bin/ash", "-o", "pipefail", "-c"]',
      'ENTRYPOINT ["nginx"]',
      'CMD ["nginx", "-g", "daemon off;"]',
      'ENV NGINX_ENTRYPOINT_QUIET_LOGS=1',
      'STOPSIGNAL SIGTERM',
      'HEALTHCHECK CMD ["wget", "-qO", "/dev/null", "http://127.0.0.1:80/"]',
      'RUN nginx -t',
    ]) {
      expect(dockerfileProblems(`${dockerfile}${line}\n`), line).toEqual([expect.stringContaining('not FROM, RUN')]);
    }
    expect(problems(/^RUN set -eu; \\$/m, 'RUN --mount=type=bind,target=/src set -eu; \\')).toEqual(expect.arrayContaining([expect.stringContaining('mounts something')]));
    // nginx's own user: gone, another, by name, or root's; its RUN changed past what it is for.
    expect(problems(/^USER 101:101\n/m, '')).toEqual([expect.stringContaining('not FROM, RUN, RUN, USER')]);
    for (const user of ['USER nginx', 'USER 101', 'USER 0:0']) {
      expect(problems(/^USER 101:101$/m, user), user).toEqual([expect.stringContaining('not `USER 101:101`')]);
    }
    expect(problems('    chown 101:101 /var/cache/nginx\n', '    chown -R 101:101 /etc/nginx /var/cache/nginx\n')).toEqual([expect.stringContaining('not /var/cache/nginx alone')]);
    expect(problems(" -e 's|^pid        /run/nginx\\.pid;$|pid        /tmp/nginx.pid;|'", '')).toEqual([expect.stringContaining('move its pid file to /tmp')]);
    // apk asked for more than the versions the line names: an option, a bare name, a floor for anything but BusyBox's three.
    expect(problems("apk add --no-cache 'busybox>=", "apk add --no-cache --upgrade 'busybox>=")).toEqual(expect.arrayContaining([expect.stringContaining('an option beyond --no-cache')]));
    expect(problems(/(apk add --no-cache [^|]*)'ssl_client>=1\.37\.0-r35' \|\|/, '$1ssl_client ||')).toEqual(expect.arrayContaining([expect.stringContaining('takes `ssl_client`, not a floor')]));
    expect(problems(/(apk add --no-cache [^|]*)'ssl_client>=1\.37\.0-r35' \|\|/, "$1'ssl_client>=1.37.0-r35' 'libssl3>=3.5.10-r0' ||")).toEqual(expect.arrayContaining([expect.stringContaining("takes `'libssl3>=3.5.10-r0'`, not one exact version")]));
    // BusyBox at one exact version again: what stopped every amd64 build on 2026-12-20.
    const exact = problems(/(apk add --no-cache [^|]*)'ssl_client>=1\.37\.0-r35' \|\|/, '$1ssl_client=1.37.0-r35 ||');
    expect(exact).toEqual(expect.arrayContaining([expect.stringContaining('takes `ssl_client=1.37.0-r35`, not a floor')]));
    expect(exact.join('\n')).toContain('no exact build installed on both platforms');
    // Unquoted, the shell takes the floor's `>` for a redirection, and apk gets the bare name.
    expect(problems(/(apk add --no-cache [^|]*)'ssl_client>=1\.37\.0-r35' \|\|/, '$1ssl_client>=1.37.0-r35 ||')).toEqual(expect.arrayContaining([expect.stringContaining('takes `ssl_client>=1.37.0-r35` unquoted')]));
    expect(problems('    installed /tmp/apk-before; \\\n', '    apk upgrade --no-cache; \\\n    installed /tmp/apk-before; \\\n')).toEqual([expect.stringContaining('`apk upgrade` changes what is installed')]);
    // A package dropped from one list and not the other, or the floor moved on one side.
    expect(problems(/\bfor pin in busybox=\S+ /, 'for pin in ')).toEqual([expect.stringContaining('against the base, not')]);
    expect(problems(/(apk add --no-cache [^|]*)'busybox-binsh>=\S+ /, '$1')).toEqual([expect.stringContaining("apk add does not take")]);
    expect(problems(/(apk add --no-cache )'busybox>=1\.37\.0-r35' /, "$1'busybox>=1.37.0-r32' ")).toEqual([expect.stringContaining("apk add does not take")]);
    // OpenSSL's two back in the RUN, at the version it took until 2026-12-21: PINS names them no more (THE WAY OUT).
    const openssl = problems(/\bfor pin in (busybox=\S+ busybox-binsh=\S+) (ssl_client=\S+); do/, 'for pin in $1 libcrypto3=3.5.10-r0 libssl3=3.5.10-r0 $2; do');
    expect(openssl).toEqual([expect.stringContaining('against the base, not busybox=1.37.0-r35 busybox-binsh=1.37.0-r35 ssl_client=1.37.0-r35')]);
  });

  // THE INDEXES (2026-12-21). Alpine's mirror keeps only a package's newest build, and each platform's index is its own:
  // on the morning of 2026-12-20 x86_64's served BusyBox's three at 1.37.0-r35 and aarch64's still at r32, and since
  // that evening both serve r35. The floor is r35 since 2026-12-21, so an index that serves only r32 builds nothing.
  it("an index that serves 1.37.0-r35 of BusyBox's three, as both of Alpine's indexes do since 2026-12-20: the RUN builds on 1.31.11's base, and takes r35 alone", () => {
    const both = runPackages(dockerfile, 'ok', BASE_PACKAGES, undefined, SERVED);
    expect(both.asked, 'apk is asked for the floor').toContain(`add --no-cache ${ASKED.map((w) => w.replaceAll("'", '')).join(' ')}\n`);
    expect(both.stderr).toBe('');
    expect(both.status).toBe(0);
    expect(both.installed).toEqual({ ...BASE_PACKAGES, ...SERVED });
    expect(both.stdout).toContain("Taken from Alpine's mirror: busybox-binsh=1.37.0-r35 busybox=1.37.0-r35 ssl_client=1.37.0-r35\n");
    expect(both.left, 'the RUN leaves files in /tmp').toEqual([]);
  });

  it('an index that serves a later build than the floor, 1.37.0-r36: the same floor takes it', () => {
    const later = runPackages(dockerfile, 'ok', BASE_PACKAGES, undefined, LATER);
    expect(later.stderr).toBe('');
    expect(later.status).toBe(0);
    expect(later.installed).toEqual({ ...BASE_PACKAGES, ...LATER });
    expect(later.stdout).toContain("Taken from Alpine's mirror: busybox-binsh=1.37.0-r36 busybox=1.37.0-r36 ssl_client=1.37.0-r36\n");
  });

  it("an index that serves only 1.37.0-r32, the floor until 2026-12-21, as aarch64's did on the morning of 2026-12-20: refused at the add, with the floor named, and nothing installed", () => {
    const behind = runPackages(dockerfile, 'ok', BASE_PACKAGES, undefined, BEHIND);
    expect(behind.status).toBe(1);
    for (const name of FLOORED) expect(behind.stderr, name).toContain(`breaks: world[${name}>=1.37.0-r35]`);
    expect(behind.stderr).toContain("Alpine's busybox, busybox-binsh and ssl_client 1.37.0-r35 or later could not be installed (the error above)");
    expect(behind.installed, 'nothing installed').toEqual(BASE_PACKAGES);
    expect(behind.stdout).not.toContain('Taken from');
  });

  it("the RUN takes BusyBox's three at their floor and nothing else, refuses a base that carries one, and says what to do when it cannot", () => {
    const ok = runPackages(dockerfile, 'ok');
    expect(ok.stderr).toBe('');
    expect(ok.status).toBe(0);
    expect(ok.asked).toContain(`add --no-cache ${ASKED.map((w) => w.replaceAll("'", '')).join(' ')}\n`);
    expect(ok.asked.split('\n').filter((l) => l.startsWith('add ')), 'apk is asked to add once').toHaveLength(1);
    expect(ok.installed).toEqual({ ...BASE_PACKAGES, ...PINS });
    expect(ok.left, 'the RUN leaves files in /tmp').toEqual([]);
    // Alpine's mirror serves no build at the floor, or cannot be reached: apk's error, then the build's own words.
    const unserved = runPackages(dockerfile, 'ok', BASE_PACKAGES, undefined, BEHIND);
    expect(unserved.status).toBe(1);
    expect(unserved.stderr).toContain('breaks: world[busybox>=1.37.0-r35]');
    expect(unserved.installed, 'nothing installed').toEqual(BASE_PACKAGES);
    const said = unserved.stderr.slice(unserved.stderr.indexOf('breaks: world'));
    for (const words of [
      "Alpine's busybox, busybox-binsh and ssl_client 1.37.0-r35 or later could not be installed",
      "cannot reach Alpine's mirror, dl-cdn.alpinelinux.org",
      'the mirror no longer serves those versions',
      'a machine that has the image keeps running it',
      `a pull request moves the versions ${DOCKERFILE} names`,
    ]) {
      expect(said, `the failure does not say "${words}"`).toContain(words);
    }
    expect(unserved.stderr).not.toContain('changed more than');
    // Anything else moved: the C library under every program in the image, or nginx itself; or OpenSSL, which the RUN no longer takes since 1.31.11.
    for (const extra of ['musl=1.2.6-r4', 'nginx=1.31.11-r2', 'zlib=1.4-r0', 'libssl3=3.5.10-r1']) {
      const more = runPackages(dockerfile, 'more', BASE_PACKAGES, extra);
      expect(more.status, extra).toBe(1);
      expect(more.stderr, extra).toContain('The install changed more than busybox, busybox-binsh and ssl_client');
      expect(more.stderr, extra).toContain(` ${extra}`);
    }
    // One of BusyBox's three below its floor after the add, everything else as named: only the check of the floor sees it.
    const short = runPackages(dockerfile, 'more', BASE_PACKAGES, 'busybox=1.37.0-r32');
    expect(short.status).toBe(1);
    expect(short.stderr).toContain('Below 1.37.0-r35: busybox=1.37.0-r32.');
    // An add that said yes and left the three where the base had them: below their floor too.
    const stale = runPackages(dockerfile, 'stale');
    expect(stale.status).toBe(1);
    expect(stale.stderr).toContain('Below 1.37.0-r35: busybox=1.37.0-r31 busybox-binsh=1.37.0-r31 ssl_client=1.37.0-r31.');
    // A base that carries 1.37.0-r32 of the three, the floor until 2026-12-21: older than the floor, so the RUN takes r35.
    const r32 = { ...BASE_PACKAGES, busybox: '1.37.0-r32', 'busybox-binsh': '1.37.0-r32', ssl_client: '1.37.0-r32' };
    const moved = runPackages(dockerfile, 'ok', r32);
    expect(moved.stderr).toBe('');
    expect(moved.installed).toEqual({ ...r32, ...PINS });
    // The base carries a fix already, any of the three, at its floor or past it: refused before anything is installed, with the way out.
    for (const [name, version] of Object.entries(PINS)) {
      for (const carried of FLOORED.has(name) ? [version, '1.37.0-r36'] : [version]) {
        const fixed = runPackages(dockerfile, 'ok', { ...BASE_PACKAGES, [name]: carried });
        expect(fixed.status, `${name} ${carried}`).toBe(1);
        expect(fixed.stderr, `${name} ${carried}`).toContain(`The base's ${name} is '${carried}', not older than ${version}: upstream's image carries that fix. Take ${name} out of this RUN, and the RUN itself once it names none`);
        expect(fixed.asked, `${name} ${carried}: it installed before it refused`).not.toMatch(/^add /m);
      }
    }
    // A base without one of the three at all: refused too, rather than installing it.
    const { ssl_client: _gone, ...without } = BASE_PACKAGES;
    const missing = runPackages(dockerfile, 'ok', without);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("The base's ssl_client is '', not older than 1.37.0-r35");
    // A check cut out lets what it was for through: the after-check, its floor alone, then the before-check.
    const unchecked = swap(/if \[ "\$added" != [^\n]*; then \\$/m, 'if false; then \\');
    expect(runPackages(unchecked, 'more').status, 'without its after-check the RUN takes an install that moved more').toBe(0);
    expect(runPackages(unchecked, 'stale').status, 'without its after-check the RUN takes an add that left BusyBox below its floor').toBe(0);
    const unfloored = swap(' || [ -n "$below" ]; then', '; then');
    expect(runPackages(unfloored, 'more', BASE_PACKAGES, 'busybox=1.37.0-r30').status, 'without the check of the floor the RUN takes busybox below it').toBe(0);
    const unasked = swap(`!= '<' ]; then`, `= 'never' ]; then`);
    expect(runPackages(unasked, 'ok', { ...BASE_PACKAGES, ssl_client: PINS['ssl_client']! }).stderr, 'without its before-check the RUN installs on a base that has the fix').not.toContain('carries that fix');
  });
});

describe('www.yml runs that build, by the name its instructions give it', () => {
  const dockerfile = read(DOCKERFILE);
  const www = read(WWW);
  const others = Object.fromEntries(COMPOSE_FILES.filter((f) => f !== WWW).map((f) => [f, read(f)]));

  it('runs it as localhost/nginx:<builtTag>, built here and never pulled, and nothing else runs the site\'s nginx', () => {
    expect(composeProblems(www, dockerfile, others)).toEqual([]);
    const site = readImages(www).filter((i) => i.repo === NAME);
    expect(site.map((i) => i.tag)).toEqual([builtTag(dockerfile)]);
    expect(readImages(www).filter((i) => i.repo === UPSTREAM)).toEqual([]);
    // The tag starts with the base's own, so the pin watch and the image scan read which nginx it is.
    expect(builtTag(dockerfile).startsWith(`${dockerfileBase(dockerfile).tag}-`)).toBe(true);
  });

  it('prints the sed that moves a name the Dockerfile moved past, and the sed moves it', () => {
    const edited = dockerfile.replace("    rm /tmp/apk-before /tmp/apk-after; \\\n", "    rm -f /tmp/apk-before /tmp/apk-after; \\\n");
    expect(edited).not.toBe(dockerfile);
    const problems = composeProblems(www, edited);
    expect(problems).toHaveLength(1);
    const sed = /^ {2}(sed -i -e '[^']+') deploy\/compose\/www\.yml$/m.exec(problems[0]!)?.[1];
    expect(sed, problems[0]).toBeDefined();
    expect(problems[0]).toMatch(new RegExp(`deploy/compose/www\\.yml:\\d+ \\(${SERVICE}\\)`));
    const dir = mkdtempSync(join(tmpdir(), 'site-name-'));
    try {
      const file = join(dir, 'www.yml');
      writeFileSync(file, www);
      const args = sed!.replace(/^sed -i -e '/, '').replace(/'$/, '');
      const ran = spawnSync('sed', ['-i', '-e', args, file], { encoding: 'utf8' });
      expect(ran.status, ran.stderr).toBe(0);
      const moved = readFileSync(file, 'utf8');
      expect(composeProblems(moved, edited)).toEqual([]);
      const changed = moved.split('\n').filter((line, i) => line !== www.split('\n')[i]);
      expect(changed).toEqual([`    image: ${NAME}:${builtTag(edited)}`]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses upstream's image beside the build, another build, a pull, a user, a healthcheck that is not wget, and a second site", () => {
    const problems = (from: RegExp, to: string) => {
      const text = www.replace(from, to);
      expect(text, `${String(from)} matched nothing`).not.toBe(www);
      return composeProblems(text, dockerfile, others);
    };
    const base = dockerfileBase(dockerfile);
    // The image line back to upstream's with the build left in: half of the way out.
    expect(problems(/^(\s*image:\s*)localhost\/nginx:\S+$/m, `$1${base.ref}`)).toEqual([expect.stringContaining("upstream's image, on packages Alpine has fixed since")]);
    expect(problems(/^(\s*)build: \.\/nginx$/m, '$1build:\n$1  context: ./nginx')).toEqual([expect.stringContaining('not the bare `./nginx`')]);
    expect(problems(/^(\s*build: \.\/nginx\n)\s*pull_policy: never\n/m, '$1')).toEqual([expect.stringContaining('not never')]);
    expect(problems(/^(\s*build: \.\/nginx\n)/m, '$1    user: "101"\n')).toEqual([expect.stringContaining('sets user: 101')]);
    expect(problems(/^\s*sysctls:\n\s*net\.ipv4\.ip_unprivileged_port_start: 0\n/m, '')).toEqual([expect.stringContaining('sets net.ipv4.ip_unprivileged_port_start to undefined, not 0')]);
    expect(problems(/(net\.ipv4\.ip_unprivileged_port_start:) 0$/m, '$1 1024')).toEqual([expect.stringContaining('to 1024, not 0')]);
    expect(problems(/test: \["CMD", "wget", [^\n]*\]/, 'test: ["CMD-SHELL", "wget -q -O - http://127.0.0.1:80/ || exit 1"]')).toEqual([expect.stringContaining('not an exec-form busybox wget')]);
    const second = { ...others, 'deploy/compose/managed.yml': others['deploy/compose/managed.yml']!.replace(/^services:\n/m, `services:\n  site:\n    image: ${base.ref}\n`) };
    expect(composeProblems(www, dockerfile, second)).toEqual([expect.stringContaining("deploy/compose/managed.yml:site runs nginx:")]);
  });
});

describe('images.yml builds it on a pull request, on both platforms, and asks it as the healthcheck does', () => {
  const workflow = read(IMAGES_WORKFLOW);
  const www = read(WWW);
  const dockerfile = read(DOCKERFILE);
  const swapped = (text: string, from: RegExp | string, to: string) => {
    const out = text.replace(from, to);
    expect(out, `${String(from)} matched nothing`).not.toBe(text);
    return out;
  };
  /** The workflow with one replacement made inside the nginx job: the pooler's job before it has lines of the same words. */
  const inJob = (from: RegExp | string, to: string) => {
    const at = workflow.indexOf('\n  nginx:\n');
    expect(at, 'images.yml has no nginx job').toBeGreaterThan(0);
    return workflow.slice(0, at) + swapped(workflow.slice(at), from, to);
  };

  it("builds this directory under www.yml's name and starts it as www.yml runs the site", () => {
    expect(workflowProblems(workflow, www)).toEqual([]);
  });

  it("the job's verdict is the checks'", () => {
    expect(verdictProblems(workflow, dockerfile)).toEqual([]);
  }, 120_000);

  it('refuses a job that drifted from www.yml, or stopped asking', () => {
    const problems = (wf: string, w = www) => workflowProblems(wf, w);
    expect(problems(workflow, swapped(www, '"http://127.0.0.1:80/"]', '"http://127.0.0.1:80/index.html"]'))).toEqual([expect.stringContaining('the two move together')]);
    expect(problems(workflow, swapped(www, 'cap_add: []', 'cap_add: [NET_BIND_SERVICE]'))).toEqual([expect.stringContaining('the capabilities')]);
    expect(problems(inJob('            --sysctl net.ipv4.ip_unprivileged_port_start=0 \\\n', '            --sysctl net.ipv4.ip_unprivileged_port_start=0 --cap-add NET_BIND_SERVICE \\\n'))).toEqual([expect.stringContaining('the capabilities')]);
    expect(problems(inJob('            --sysctl net.ipv4.ip_unprivileged_port_start=0 \\\n', ''))).toEqual([expect.stringContaining('without --sysctl net.ipv4.ip_unprivileged_port_start=0')]);
    expect(problems(workflow, swapped(www, /^\s*sysctls:\n\s*net\.ipv4\.ip_unprivileged_port_start: 0\n/m, ''))).toEqual([expect.stringContaining('with --sysctl net.ipv4.ip_unprivileged_port_start=0')]);
    expect(problems(inJob('            --security-opt no-new-privileges:true --cap-drop ALL \\\n', '            --cap-drop ALL \\\n'))).toEqual([expect.stringContaining('without --security-opt no-new-privileges:true')]);
    expect(problems(inJob('            --security-opt no-new-privileges:true --cap-drop ALL \\\n', '            --security-opt no-new-privileges:true --cap-drop ALL --read-only \\\n'))).toEqual([expect.stringContaining('with --read-only')]);
    expect(problems(inJob('            --security-opt no-new-privileges:true --cap-drop ALL \\\n', '            --security-opt no-new-privileges:true --cap-drop ALL --user 0:0 \\\n'))).toEqual([expect.stringContaining('privileges or a user')]);
    expect(problems(inJob('/deploy/compose/www-nginx.conf:/etc/nginx/conf.d/default.conf:ro', '/deploy/compose/www-nginx.conf:/etc/nginx/conf.d/default.conf'))).toEqual([expect.stringContaining("does not mount www's www-nginx.conf")]);
    expect(problems(inJob(`--tag "$ref" ${CONTEXT}\n`, '--tag "$ref" deploy/compose/goaccess\n'))).toHaveLength(1);
    expect(problems(inJob('name: build (nginx, ${{ matrix.arch }})', 'name: build (www, ${{ matrix.arch }})'))).toEqual([expect.stringContaining('docs/testing.md')]);
    expect(problems(inJob(/( {2}nginx:\n(?:.*\n)*? {10}- arch: amd64\n {12}runner: ubuntu-24\.04\n) {10}- arch: arm64\n {12}runner: ubuntu-24\.04-arm\n/, '$1'))).toEqual([expect.stringContaining('each natively')]);
    expect(problems(inJob('          # The three packages, as the running image', '          exit 0\n          # The three packages, as the running image'))).toEqual([expect.stringContaining('`exit 0` exits, and not to fail')]);
  });

  it('refuses a step that passes a build it should not', () => {
    const verdict = (wf: string) => verdictProblems(wf, dockerfile);
    expect(verdict(inJob(`if [ "$user" != '"101:101"' ]; then`, 'if false; then'))).toEqual([expect.stringMatching(/^with a build whose user is another, the step exits 0/)]);
    expect(verdict(inJob('for field in Entrypoint Cmd StopSignal WorkingDir ExposedPorts Env; do', 'for field in Entrypoint StopSignal WorkingDir ExposedPorts Env; do'))).toEqual([
      expect.stringMatching(/^with a build whose command is not upstream's, the step exits 0/),
    ]);
    expect(verdict(inJob('if [ "$uid" != 101 ] || [ "$comm" != nginx ]; then', 'if [ "$comm" != nginx ]; then'))).toEqual([expect.stringMatching(/^with process 1 as root, the step exits 0/)]);
    // The packages' check: BusyBox's three at their floor or later. No package of the RUN is taken at an exact version
    // since 2026-12-21, so the step's check of one, which the pooler's job shares and a-rebuild-upstream-has-not-made
    // runs, has nothing to read in this job; the floor's check refuses the base's build and the floor's old one.
    expect(verdict(inJob(`if [ "$order" != '>' ] && [ "$order" != '=' ]; then`, 'if false; then'))).toEqual([expect.stringMatching(/^with a package still at the base's version, the step exits 0/)]);
    expect(verdict(inJob(`if [ "$order" != '>' ] && [ "$order" != '=' ]; then`, `if [ "$order" = '<' ]; then`))).toEqual([expect.stringMatching(/^with one of BusyBox's three the image does not carry, the step exits 0/)]);
    expect(verdict(inJob('if [ "$healthy" != yes ]; then', 'if false; then'))).toEqual([expect.stringMatching(/^with a site that never passes the healthcheck, the step exits 0/)]);
    expect(verdict(inJob('if [ -z "$workers" ] || grep -qvxF 101 <<<"$workers"; then', 'if [ -z "$workers" ]; then'))).toEqual([expect.stringMatching(/^with a worker as root, the step exits 0/)]);
  }, 120_000);
});

describe("Dependabot reads the Dockerfile's base, in a pull request of its own", () => {
  it("reads the directory alone, in an entry that groups no app's image", () => {
    type Update = {
      'package-ecosystem': string;
      directory?: string;
      directories?: string[];
      groups?: unknown;
      'commit-message'?: { prefix?: string };
    };
    const updates = (parseYaml(read('.github/dependabot.yml')) as { updates: Update[] }).updates;
    const entries = updates.filter((u) => [...(u.directories ?? []), ...(u.directory ? [u.directory] : [])].includes(`/${CONTEXT}`));
    expect(entries, 'one Dependabot entry reads the directory').toHaveLength(1);
    const [entry] = entries;
    expect(entry!['package-ecosystem']).toBe('docker');
    expect(entry!.directories, "an entry of its own: a shared one would hold the apps' images back while this build is read again").toBeUndefined();
    expect(entry!.groups).toBeUndefined();
    expect(entry!['commit-message']?.prefix).not.toBe('chore(images)');
  });
});
