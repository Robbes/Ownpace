#!/usr/bin/env node
// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVERY IMAGE THE STACKS RUN, SCANNED EVERY DAY (workplan 0146 T8, the scan
 * half; once a week, on Mondays, until 2026-12-02). Report only: what it reads
 * refuses a release, never a run (THE RELEASE GATE, below).
 *
 * Until 2026-10-22 no container image was scanned. Security Scan ran Trivy
 * with `scan-type: fs`, which reads the repository's lockfiles, and 0135 §1
 * already said so: it scans files, not images. So an operating system past its
 * end of life, or a CVE in an image whose tag never moved, was reported by
 * nothing. Redis's `7-alpine` runs on Alpine 3.21, which leaves support on
 * 2026-11-01, and a person reading release pages is what found it. The pin
 * watch (`idp-pin-watch.mjs`) says when a newer TAG exists; this says what is
 * inside the one that runs.
 *
 * TWO COMMANDS, both run by `.github/workflows/security-scan.yml` on its
 * daily schedule and on dispatch, on GitHub-hosted runners only:
 *
 *   list    every image the stacks run, as the matrix of the scan job. Read
 *           with the pin watch's reader (`readImages`, which resolves
 *           `${VAR:-default}` to its default and keeps a digest apart from
 *           its tag), never a second compose parser:
 *             - every `image:` line of the compose files the pin watch reads
 *               (managed.yml, dev.yml, www.yml) and the appliance's
 *               deploy/selfhost/compose.yml. One named `localhost/<name>`
 *               is built by compose from `<name>/Dockerfile` beside the file
 *               (its `build:`), and no registry serves it (Postgres without
 *               gosu since workplan 0146 T15, deploy/compose/postgres, and
 *               the appliance's since T15b, deploy/selfhost/postgres;
 *               Trigger.dev's five builds, its webapp, supervisor, socket
 *               proxy, TLS front and Redis, until alpha.18 removed them;
 *               the pooler, edoburu's image with Alpine
 *               packages at the versions that carry their fixes, since
 *               2026-11-13, deploy/compose/pgbouncer, under the name
 *               `pgbouncer` the pulled image had), so its leg builds that
 *               directory for linux/arm64 and scans what it built
 *               (`context`); the Dockerfile must be there;
 *             - every image a script in deploy/compose or deploy/selfhost
 *               names in a literal `…IMAGE=` assignment (GoAccess, Stalwart
 *               for the demo), deduplicated against the compose files of its
 *               stack. One named `localhost/<name>`
 *               is built by its script from `<name>/Dockerfile` beside it, and
 *               no registry serves it (GoAccess since #1675: upstream's image
 *               is on an Alpine past its end of life), so its leg builds that
 *               directory for linux/arm64 and scans what it built
 *               (`context`); the Dockerfile must be there;
 *             - (the tasks' image, `trigger-task-base`, until alpha.18
 *               removed Trigger.dev, workplan 0167 T9);
 *             - Ownpace's own three images, at `:edge` (what main publishes,
 *               which the OTA stack builds every night) and at the newest
 *               release tag, which live runs once it has deployed it. While
 *               live is on an older release, that release's images, and any
 *               pin of it that main has moved since, are read by no scan.
 *               That tag is read from the repository's own tags, the one
 *               request the list makes; since 2026-12-19 a request that
 *               fails is asked again, three tries in all (`repositoryTags`).
 *           The FROM bases of apps/*\/Dockerfile (node, distroless, nginx)
 *           are inside Ownpace's images and are not scanned twice.
 *           www.yml's nginx was, while the site ran it as it ships; since
 *           2026-12-02 it is a compose file's `localhost/nginx`, that nginx
 *           with Alpine's BusyBox and OpenSSL fixes (deploy/compose/nginx,
 *           workplan 0119), built by its leg under the name `nginx` the
 *           pulled image had.
 *           Each carries its `tier` (`IMAGE_TIERS`, below), and a name with
 *           none fails the list. One with findings already judged carries
 *           those as `judged` (`withJudged`), which its leg leaves out of
 *           what it sends to code scanning.
 *   report  reads the report each scan wrote, one per image. A missing or
 *           unreadable report is an error and fails the run: a scan that did
 *           not happen must never read like a day without findings. An
 *           image whose operating system Trivy calls past its end of life
 *           (`.Metadata.OS.EOSL`, which only the JSON report carries; SARIF
 *           never shows it) gets a `::warning::`, a line in the job summary,
 *           and one issue, kept open while it lasts and closed when it ends,
 *           by a run on main only (`ISSUES_REF`): a run dispatched on a pull
 *           request's branch scans that branch's images, and its report says
 *           what it found and touches no issue. Since 2026-12-18 a run on
 *           main also keeps one issue while a release from its commit would
 *           be refused (`refusalIssue`, `REFUSAL_ISSUE_TITLE`): for three
 *           days the refusal was a warning in a green run, and nobody read
 *           it (scripts/a-refusal-in-a-green-run.unit.test.ts).
 *           An issue is bookkeeping and fails nothing: each `gh` call that
 *           fails is asked again (`patient`), each issue is kept on its own
 *           (`keepReportIssues`), and one that still could not be kept is a
 *           `::warning::` and a line of the summary; the calls of one
 *           run have two minutes in all (`ISSUE_SECONDS`). Until 2026-12-18
 *           any error there failed the job, and Release's preflight reads a
 *           report job that failed as a report that is missing.
 *           Findings fail nothing: a CVE published upstream on a Sunday
 *           cannot turn main red. They go to code scanning as SARIF, one
 *           category per image, except a test-only image's (the tiers,
 *           below) and those already judged (`withJudged`). The log and the job summary lead with the totals of each
 *           tier, production first; then they name the critical ones one by
 *           one, and since 2026-11-03 every critical and high one by package
 *           where it sits: with a fix, the version that clears them; without
 *           one, a count (`inventoryLines`). Each list goes by tier, then in
 *           its own order.
 *
 *           Until 2026-11-06 a third command, `containerfile <base>`, wrote
 *           the `base` stage a task deploy built, from the config's own
 *           layers, and the tasks' leg built it before the scan (workplan
 *           0146 T10): every deploy then built a layer of its own on the
 *           API's Node image. Since the tasks run on the prebuilt base, a
 *           deploy builds nothing into it, and the base is scanned as GHCR
 *           serves it.
 *
 * Names are kept as steady as they can be, because a SARIF category that
 * stops being uploaded leaves its alerts open in code scanning for good. An
 * image is named after the last part of its repository (`redis`,
 * `clickhouse-server`), with its stack added when that name occurs in both
 * stacks (`postgres-managed`, `postgres-selfhost`), whether or not the two
 * references are the same. A stack is the directory, `managed` for
 * deploy/compose and `selfhost` for deploy/selfhost, and an image is listed
 * once per stack it runs in: so moving a pin keeps the name, and two pins
 * that converge on one reference, or part again, keep both. Ownpace's are
 * `ownpace-<image>-edge` and `ownpace-<image>-release`, whatever the release
 * is called.
 *
 * A name still changes when its image leaves the stacks, or when its short
 * name starts or stops occurring in both; and while one stack runs two
 * references of one image (a pin moved in one file and not yet in another),
 * the second has its file's name added (`postgres-managed-dev`) and drops it
 * when the two meet again. An old `trivy-image-<name>`
 * configuration then stays in code scanning with its alerts open, and the
 * owner deletes it on the code scanning tool status page (the Security tab,
 * Code scanning, Tool status). Its issue, if it had one, the report job
 * closes itself.
 *
 * EVERY IMAGE HAS A TIER, AND THE REPORT LEADS WITH PRODUCTION (the owner,
 * 2026-11-03, workplan 0119). The report weighed the demo's Nextcloud like
 * live's sign-in: five of the seven criticals of 2026-11-02 were in images
 * live never runs, Nextcloud's four and Stalwart's one, and code scanning
 * listed them beside live's. So each listed image carries one of `TIERS`, from
 * `IMAGE_TIERS` by its name, and the summary opens with each tier's totals,
 * production-public first and test-only last, said to be not in production.
 * A test-only image is still scanned and reported, its end of life included,
 * but security-scan.yml uploads no SARIF for it: its category stops, as above
 * for a name that changes, and the alerts it left open (`trivy-image-nextcloud`,
 * `-stalwart`, `-mailpit`) stay open until the owner dismisses them as used in tests.
 *
 * THE TASKS' IMAGE, `trigger-task-base`, was scanned here, under its own
 * SARIF category, until alpha.18 removed Trigger.dev (workplan 0167 T9).
 *
 * A floating tag (`busybox:1.38`) is scanned as the registry serves it
 * today, which need not be what the box pulled last. The summary says which.
 * A built image is the same kind of reading: its packages are its
 * distribution's on the day of the scan.
 *
 * `.mjs` for the reason `idp-pin-watch.mjs` gives: a CI step on a bare
 * checkout, no `node_modules`. Its guard,
 * `scripts/an-image-nobody-scanned.unit.test.ts`, runs it on the real
 * checkout with a stubbed network and a fake `gh`.
 */

import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { COMPOSE_FILES, keepIssue, openIssues, parseRef, readImages, realNet, repoReader, tagsOf } from './idp-pin-watch.mjs';
import { compareSemVer, parseSemVer } from './release-names-agree.mjs';
import { publishedAt } from './release-verify.mjs';

/** The compose files whose `image:` lines are scanned: the pin watch's, and the appliance's. */
export const SCAN_FILES = [...COMPOSE_FILES, 'deploy/selfhost/compose.yml'];

/** The directories whose scripts may name an image of their own. */
export const SCRIPT_DIRS = ['deploy/compose', 'deploy/selfhost'];

/** Where Ownpace's own images are published, and which: images.yml's matrix. */
export const OWNPACE_REGISTRY = 'ghcr.io/robbes';
export const OWNPACE_IMAGES = ['api', 'web', 'selfhost', 'worker'];

/** Every image issue's title starts with this, and ends with the image's name. */
export const ISSUE_PREFIX = "An image's operating system is past its end of life: ";

/**
 * The one issue a run on main keeps while a release from its commit would be
 * refused (`refusalIssue`; a refusal in a green run, workplan 0119,
 * 2026-12-18). It never starts with `ISSUE_PREFIX`, whose strays the same run
 * closes.
 */
export const REFUSAL_ISSUE_TITLE = 'A release from main would be refused by the image scan';

/**
 * The only ref whose run keeps the issues: main, where the schedule runs and
 * where the stacks take their images from. A run dispatched on a pull
 * request's branch scans the images that branch would bring, so its report
 * would close an issue for a fix main does not have yet, or open one for an
 * image main does not run (#1675 would have closed on a dispatch of the
 * branch that fixes it, before its merge, and the next scheduled run on main
 * would have opened it again under a new number).
 */
export const ISSUES_REF = 'refs/heads/main';

/**
 * The seconds between the tries of a request that is asked again when it
 * fails: three tries, then it has failed (2026-12-18). Two requests are asked
 * again: the repository's own tags, the one request the list makes
 * (`repositoryTags`), and each call that keeps an issue (`patient`). Seconds,
 * not minutes: the list job and the report job have five minutes each, and a
 * job that ends at its limit is cancelled, with no reason said.
 */
export const RETRY_PAUSES = [2, 5];

/**
 * The tags are asked for again only while the request has taken less than
 * this many seconds in all. A request the git host refuses is answered within
 * a second or two; one that hung has used two of the list job's five minutes
 * by the time the network gives it up (`realNet`'s limit for one `git`), and
 * two more like it would run past the job's limit.
 */
export const TAGS_SECONDS = 60;

/**
 * The seconds one run's issue calls may take in all: past them `patient`
 * starts no try, so the report job ends well inside its five minutes whatever
 * GitHub does. A job that ends at its limit is cancelled, and Release's
 * preflight refuses a tag over a report job that was cancelled as it does over
 * one that failed.
 */
export const ISSUE_SECONDS = 120;

/** The longest one `gh` may run, in seconds: it then counts as a call that failed. GitHub answers an issue call in one or two. */
export const GH_SECONDS = 20;

/** Milliseconds on a clock that only goes forward. */
const clock = () => performance.now();

/**
 * WHERE EACH IMAGE RUNS, AND SO WHAT ITS FINDINGS WEIGH (the owner, 2026-11-03,
 * workplan 0119). Every listed image has one tier, and the order here is the
 * report's: production first, test-only last.
 *
 *   production-public    the internet reaches it on live, through the mesh
 *                        provider's ingress to a routed port (managed.env.example,
 *                        "THE ROUTED PORTS NEED THEIRS"), or behind one that is;
 *   production-internal  live runs it, on the stack's own network or on a port
 *                        published on loopback or the mesh only;
 *   shipped              what self-hosters run: the appliance's images;
 *   test-only            development, the demo and CI only, never live. Its
 *                        findings are in the report and go to no code scanning
 *                        category (security-scan.yml skips its SARIF): the
 *                        owner's decision of 2026-11-03.
 */
export const TIERS = ['production-public', 'production-internal', 'shipped', 'test-only'];

/** What each tier means, as the report's headline says it. */
export const TIER_MEANS = {
  'production-public': 'what the internet reaches on live',
  'production-internal': 'live runs it, and nothing beyond its machine and the mesh reaches it',
  shipped: 'what self-hosters run: the appliance',
  'test-only': '**not in production**: development, the demo and CI only, and not sent to code scanning',
};

/**
 * EVERY IMAGE'S TIER, BY THE NAME THE LIST GIVES IT. A name with no tier here
 * fails the list, so a new image is placed before its first scan; a second
 * reference in one stack (`postgres-managed-dev`, the file's name added) takes
 * its first's. Where each runs, as read on 2026-11-03:
 */
export const IMAGE_TIERS = {
  // The site, www.ownpace.eu: www.yml, the name routed to WWW_PORT on WWW_BIND
  // (www.yml's header); live's copy is deploy-live.sh's. Built here since
  // 2026-12-02 (deploy/compose/nginx), under the name the pulled image had.
  nginx: 'production-public',
  // Sign-in, id.ownpace.eu: routed to live's ZITADEL_PORT on ZITADEL_BIND
  // (managed-bring-up.md, the routes before the bring-up; stand-up-live.sh's
  // LIVE_IDP).
  zitadel: 'production-public',
  // The status page, status.ownpace.eu: routed to live's STATUS_PORT on
  // STATUS_BIND, the same three routes (stand-up-live.sh's LIVE_STATUS,
  // docs/status-page.md).
  gatus: 'production-public',
  // The app, app.ownpace.eu, routed to WEB_PORT on WEB_BIND; its nginx proxies
  // /api/ to the API (apps/web/nginx.conf.template), whose own API_BIND stays
  // empty. Live builds the release tag it deploys; `:edge` is what main
  // publishes, what the OTA stack builds every night, and the next release.
  'ownpace-web-edge': 'production-public',
  'ownpace-web-release': 'production-public',
  'ownpace-api-edge': 'production-public',
  'ownpace-api-release': 'production-public',
  // The job worker (ADR-0054, workplan 0167 T7): managed.yml's `worker`, on
  // the stack's own network only, with no port. Its release is scanned from
  // the first release that publishes it (release-verify.mjs's FIRST_RELEASE).
  'ownpace-worker-edge': 'production-internal',
  'ownpace-worker-release': 'production-internal',
  // managed.yml's services that bootstrap-managed.sh's phase_app starts by name
  // on live, published on loopback or not at all: the ledger's database
  // (POSTGRES_BIND empty) and the pooler. (Trigger.dev's plane, its stores,
  // its registry, its socket proxy and its TLS front were scanned here until
  // alpha.18 removed them, workplan 0167 T9: redis, trigger.dev,
  // clickhouse-server, registry, docker-socket-proxy, supervisor, minio,
  // caddy, and the tasks' base, trigger-task-base. Their SARIF categories
  // stop being uploaded, and their alerts stay open in code scanning until
  // they are closed there: workplan 0166.)
  'postgres-managed': 'production-internal',
  pgbouncer: 'production-internal',
  // The identity provider's one-shot chown, which the bring-up runs with
  // `compose run` (managed.yml's zitadel-machinekey, profile `init`).
  busybox: 'production-internal',
  // site-visits.sh, the daily duty that counts the visits to live's site
  // (box-duties.sh): no network, no port.
  goaccess: 'production-internal',
  // The appliance: its image and its Postgres (deploy/selfhost/compose.yml).
  'postgres-selfhost': 'shipped',
  'ownpace-selfhost-edge': 'shipped',
  'ownpace-selfhost-release': 'shipped',
  // Never live (the owner, 2026-11-03). Mailpit catches the OTA stack's and the
  // demo's mail; live sends through a relay, and stand-up-live.sh refuses
  // SMTP_HOST=mailpit. Nextcloud is the demo's DAV backend and a test fixture;
  // phase_app starts it only with --with-demo, which live's scripts refuse.
  // Stalwart is a CI test fixture and the demo's mail backend (ADR-0022),
  // brought up by setup-stalwart.sh, never by live.
  mailpit: 'test-only',
  nextcloud: 'test-only',
  stalwart: 'test-only',
};

/** The tier of an image the list names `name`: IMAGE_TIERS's, or an error that says what to do. */
export function tierOf(name) {
  const tier = Object.hasOwn(IMAGE_TIERS, name) ? IMAGE_TIERS[name] : undefined;
  if (!TIERS.includes(tier)) {
    throw new Error(
      `${name} has no tier in image-scan.mjs's IMAGE_TIERS: say where it runs (${TIERS.join(', ')}) before it is scanned, since the report leads with production and a test-only image goes to no code scanning category`,
    );
  }
  return tier;
}

/** Where an image's tier puts it in the report: 0 for production-public. An image without a valid tier is an error. */
function tierRank(image) {
  const rank = TIERS.indexOf(image?.tier);
  if (rank < 0) throw new Error(`${image?.name ?? 'an image'} carries no tier the report knows (${TIERS.join(', ')})`);
  return rank;
}

/** What the report reads for a summary: the two severities the scan asks for. */
const SEVERITIES = ['CRITICAL', 'HIGH'];

/** A literal image in a script: `GOACCESS_IMAGE="localhost/goaccess:1.12"`, `IMAGE="stalwartlabs/stalwart:v0.16.10"`. */
const SCRIPT_IMAGE = /^\s*(?:readonly\s+|export\s+|local\s+)?(?:[A-Z][A-Z0-9_]*_)?IMAGE=(["'])([a-z0-9][^"'\s$]*)\1\s*(?:#.*)?$/gm;

const need = (repo, rel) => {
  const text = repo.read(rel);
  if (text === null) throw new Error(`${rel} is not in this checkout`);
  return text;
};

/** The stack each directory read here holds. */
export const STACKS = { 'deploy/compose': 'managed', 'deploy/selfhost': 'selfhost' };

/** The stack a file belongs to, by its directory: `managed` or `selfhost`. */
export function stackOf(file) {
  const stack = STACKS[dirname(file)];
  if (!stack) throw new Error(`${file} is in no stack this scan reads (${Object.keys(STACKS).join(', ')})`);
  return stack;
}

/** A tag that moves with its line: no digest, and fewer than three numbers (`7-alpine`, `1.38`, `34-apache`). */
export function isFloating(image) {
  return !image.digest && (image.tag.match(/\d+/g) ?? []).length < 3;
}

/**
 * The newest release tag, as the image tag images.yml gives it: `v0.2.0-alpha.1`
 * is published as `0.2.0-alpha.1`. Ordered by SemVer, so a pre-release comes
 * before its release and `alpha.10` after `alpha.9`. None is an error.
 */
export function newestReleaseTag(lsRemote) {
  const versions = tagsOf(lsRemote)
    .filter((tag) => tag.startsWith('v') && parseSemVer(tag.slice(1)))
    .map((tag) => tag.slice(1));
  if (versions.length === 0) throw new Error('the repository lists no v* release tag, so there is no release to scan');
  return versions.sort(compareSemVer).at(-1);
}

/** The registry no image is pulled from: an image named under it is built from a Dockerfile here. */
export const BUILT_HERE = 'localhost/';

/** The images a script names literally, each with its line. */
function scriptImages(text) {
  const images = [];
  for (const m of text.matchAll(SCRIPT_IMAGE)) {
    const image = parseRef(m[2]);
    if (!image.tag && !image.digest) continue;
    images.push({ line: text.slice(0, m.index).split('\n').length, ...image });
  }
  return images;
}

/**
 * Where a `localhost/<name>` image is built from: `<name>/` beside the file
 * that names it, which must hold a Dockerfile. Any other image is pulled: null.
 */
function buildContext(repo, dir, image) {
  if (!image.repo.startsWith(BUILT_HERE)) return null;
  const name = image.repo.slice(BUILT_HERE.length);
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) throw new Error(`${image.ref} names no directory a Dockerfile could be in`);
  const context = `${dir}/${name}`;
  if (repo.read(`${context}/Dockerfile`) === null) {
    throw new Error(`${image.ref} is built from ${context}/Dockerfile, which is not in this checkout: no registry serves it, so nothing could scan it`);
  }
  return context;
}

/**
 * Every image the stacks run, once each, in a stable order: the compose files,
 * the scripts, and Ownpace's own. Each has the name its
 * scan, its SARIF category, its artifact and its issue carry, the reference
 * Trivy pulls (or, for the one with `build`, the base its leg builds on and
 * the local tag it builds under), and where it comes from.
 */
/**
 * The images the stacks run that are not Ownpace's own: every compose file's
 * `image:` lines and the images the scripts name, once per stack and
 * reference, each named, tiered, and with the directory its leg builds it
 * from when no registry serves it. `imagesToScan`'s first half, and what a
 * pull request's list compares with its base's (`changedImages`).
 */
export function stackImages(repo) {
  const ownpace = `${OWNPACE_REGISTRY}/ownpace-`;
  // Once per stack and reference: one reference both stacks run is two scans,
  // so neither name moves when two pins converge.
  const byStackRef = new Map();
  const add = (image, where, context = null) => {
    if (image.repo.startsWith(ownpace)) return;
    const stack = stackOf(where);
    const key = `${stack}\n${image.ref}`;
    if (!byStackRef.has(key)) byStackRef.set(key, { ...image, stack, context, where: [] });
    if (!byStackRef.get(key).where.includes(where)) byStackRef.get(key).where.push(where);
  };
  for (const file of SCAN_FILES) {
    for (const image of readImages(need(repo, file))) add(image, file, buildContext(repo, dirname(file), image));
  }
  for (const dir of SCRIPT_DIRS) {
    for (const name of repo.list(dir).filter((n) => n.endsWith('.sh')).sort()) {
      for (const image of scriptImages(need(repo, `${dir}/${name}`))) add(image, `${dir}/${name}`, buildContext(repo, dir, image));
    }
  }

  // Named after the repository's last part, with the stack where both stacks
  // run that name. Where one stack runs two references of it (a pin moved in
  // one file and not yet in another), the first read keeps the name and the
  // other adds its file's (`postgres-managed-dev`), until they meet again.
  const images = [...byStackRef.values()];
  const short = (image) => image.repo.split('/').at(-1);
  const stacks = new Map();
  for (const image of images) stacks.set(short(image), new Set([...(stacks.get(short(image)) ?? []), image.stack]));
  const taken = new Set();
  const entries = images.map((image) => {
    const base = stacks.get(short(image)).size > 1 ? `${short(image)}-${image.stack}` : short(image);
    const name = taken.has(base) ? `${base}-${basename(image.where[0]).replace(/\.(ya?ml|sh)$/, '')}` : base;
    taken.add(base);
    // The tier is the short name's: a second reference in one stack is the same image.
    const tier = tierOf(base);
    // A built image's pins are its Dockerfile's, so its tag does not float.
    if (image.context) return { name, tier, ref: image.ref, where: image.where.join(', '), floating: false, context: image.context };
    return { name, tier, ref: image.ref, where: image.where.join(', '), floating: isFloating(image) };
  });
  assertNames(entries);
  return entries;
}

/**
 * Why a request failed, in one line: what the command said on stderr, as
 * `gh` and `git` say why there, or else the error's own first line. Never the
 * whole message: Node's names the command with its arguments, and those of a
 * `gh issue create` hold the issue's body.
 */
function whyOf(error, most = 200) {
  const stderr = typeof error?.stderr === 'string' ? error.stderr : '';
  const message = error instanceof Error ? error.message : String(error);
  const line = [...stderr.split('\n'), ...message.split('\n')].map((l) => l.trim()).find(Boolean);
  return plain(line ?? 'it gave no reason').slice(0, most);
}

/** How many tries a request took, as its failure says it. */
const triesSaid = (n) => `${n} ${n === 1 ? 'try' : 'tries'}`;

/**
 * The repository's tags, asked for again when the request fails: a pause
 * (`RETRY_PAUSES`) and the same request, three tries in all, while the
 * request has taken less than `TAGS_SECONDS`. It is the one request the list
 * makes, and on 2026-12-08 the git host refused it once, with an HTTP 403 for
 * a public repository: the list job failed within twenty seconds, and that
 * day's scheduled run scanned no image. Only the request is asked again. An
 * answer that names no release is an answer, and `newestReleaseTag` refuses
 * it as it is.
 */
async function repositoryTags(net, upstream, { pause, say, now }) {
  const tries = RETRY_PAUSES.length + 1;
  const started = now();
  for (let failed = 0; ; failed += 1) {
    try {
      return await net.lsRemote(upstream);
    } catch (error) {
      const why = whyOf(error);
      const seconds = (now() - started) / 1000;
      if (failed === RETRY_PAUSES.length) throw new Error(`the repository's tags could not be listed in ${triesSaid(tries)} (the last: ${why})`, { cause: error });
      if (seconds >= TAGS_SECONDS) {
        throw new Error(`the repository's tags could not be listed in ${triesSaid(failed + 1)}, and it took ${Math.round(seconds)} seconds, so it is not asked again (the last: ${why})`, { cause: error });
      }
      say(`the repository's tags could not be listed (try ${failed + 1} of ${tries}: ${why}); asking again in ${RETRY_PAUSES[failed]} seconds`);
      await pause(RETRY_PAUSES[failed] * 1000);
    }
  }
}

/**
 * Every image the list names: the stacks' (`stackImages`), then Ownpace's own
 * at `:edge` and at the newest release tag. `pause` (milliseconds), `say`
 * and `now` (milliseconds) serve the one request it makes, the repository's
 * tags (`repositoryTags`): the guard's to stub, so no case waits.
 */
export async function imagesToScan(repo, net, { upstream = 'origin', pause = wait, say = (line) => console.error(`image-scan: ${line}`), now = clock } = {}) {
  const ownpace = `${OWNPACE_REGISTRY}/ownpace-`;
  const entries = stackImages(repo);

  // Ownpace's own: what main publishes, and the newest release.
  const release = newestReleaseTag(await repositoryTags(net, upstream, { pause, say, now }));
  for (const image of OWNPACE_IMAGES) {
    const edge = `ownpace-${image}-edge`;
    const tagged = `ownpace-${image}-release`;
    entries.push({ name: edge, tier: tierOf(edge), ref: `${ownpace}${image}:edge`, where: 'main (images.yml)', floating: true });
    // An image newer than the newest release has no image at it to scan yet.
    if (!publishedAt(image, release)) continue;
    entries.push({ name: tagged, tier: tierOf(tagged), ref: `${ownpace}${image}:${release}`, where: `v${release}, the newest release tag (images.yml)`, floating: false });
  }

  assertNames(entries);
  return entries;
}

/** Two images of one name would share a category, and each upload would replace the other's. */
function assertNames(entries) {
  const seen = new Map();
  for (const { name, ref } of entries) {
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) throw new Error(`${name} cannot name a scan, a SARIF category and an artifact`);
    if (seen.has(name)) throw new Error(`two images would both be named ${name}: ${seen.get(name)} and ${ref}`);
    seen.set(name, ref);
  }
}

// ------------------------------------------------------------ reports ----

/**
 * What one Trivy JSON report says: the operating system, whether its
 * distribution still supports it, and how many findings of each severity, and
 * how many of those a newer package fixes. Anything that is not a Trivy image
 * report is an error, never "nothing found".
 *
 * The critical findings are also listed one by one (2026-10-26): a count says
 * how many, and not whether a rebuild, a newer tag or only upstream can clear
 * them. Code scanning has the detail, but only for those with write access;
 * the run's summary is read by anyone who reads the run. A CVE counted once per
 * binary package of one source (util-linux's, say) is listed once per package.
 *
 * And every critical and high finding is grouped by package where it sits
 * (2026-11-03): with a fix, the version that clears them all; without one, a
 * count (`withFix`, `withoutFix`, and `inventoryLines` below).
 */
export function readReport(text) {
  let report;
  try {
    report = JSON.parse(text);
  } catch {
    throw new Error('the report is not JSON');
  }
  if (report?.SchemaVersion !== 2 || report?.ArtifactType !== 'container_image') {
    throw new Error('the report is not a Trivy image report (SchemaVersion 2, container_image)');
  }
  const os = report.Metadata?.OS;
  const osName = os?.Family ? `${os.Family} ${os.Name ?? ''}`.trim() : null;
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  let fixable = 0;
  const criticals = [];
  const groups = new Map();
  const blocking = new Map();
  for (const result of report.Results ?? []) {
    for (const vuln of result.Vulnerabilities ?? []) {
      if (SEVERITIES.includes(vuln.Severity)) addToGroup(groups, result, vuln, osName);
      if (SEVERITIES.includes(vuln.Severity) && String(vuln.FixedVersion ?? '').trim()) addFinding(blocking, result, vuln, osName);
      if (vuln.Severity in counts) counts[vuln.Severity] += 1;
      if (vuln.FixedVersion) fixable += 1;
      if (vuln.Severity === 'CRITICAL') {
        criticals.push({
          id: vuln.VulnerabilityID ?? 'an unnamed finding',
          pkg: vuln.PkgName ?? 'an unnamed package',
          installed: vuln.InstalledVersion ?? '',
          fixed: vuln.FixedVersion ?? '',
          // An OS package is the image's; anything else is named by its path.
          where: result.Class === 'os-pkgs' ? 'the OS packages' : (vuln.PkgPath ?? result.Target ?? 'the image'),
        });
      }
    }
  }
  const packages = [...groups.values()].map((g) => ({
    target: g.target,
    pkg: g.pkg,
    installed: g.installed,
    severity: g.severity,
    ids: [...g.ids.entries()].sort(([a, sa], [b, sb]) => bySeverity(sa, sb) || compareVersions(a, b)).map(([id]) => id),
    ...(g.fixed.length > 0 ? { fix: neededFix(g.installed, g.fixed) } : {}),
  }));
  const ordered = (list) => list.sort((a, b) => bySeverity(a.severity, b.severity) || byText(a.pkg, b.pkg) || byText(a.target, b.target) || compareVersions(a.installed, b.installed));
  return {
    os: osName,
    eosl: os?.EOSL === true,
    critical: counts.CRITICAL,
    high: counts.HIGH,
    fixable,
    criticals,
    withFix: ordered(packages.filter((p) => 'fix' in p)),
    withoutFix: ordered(packages.filter((p) => !('fix' in p))),
    findings: [...blocking.values()].sort(
      (a, b) => bySeverity(a.severity, b.severity) || compareVersions(a.id, b.id) || byText(a.pkg, b.pkg) || byText(a.target, b.target) || compareVersions(a.installed, b.installed),
    ),
  };
}

/**
 * One critical or high finding that names a fixed version, as a release reads
 * it (THE RELEASE GATE, below): one per id, package, version installed and
 * place, the worst severity Trivy gave it there, and the version that clears
 * it on the installed version's line.
 */
function addFinding(findings, result, vuln, osName) {
  const id = vuln.VulnerabilityID ?? 'an unnamed finding';
  const pkg = vuln.PkgName ?? 'an unnamed package';
  const installed = vuln.InstalledVersion ?? '';
  const target = targetOf(result, vuln, osName);
  const key = JSON.stringify([id, pkg, installed, target]);
  const fix = neededFix(installed, [String(vuln.FixedVersion)]);
  const seen = findings.get(key);
  if (!seen) findings.set(key, { id, pkg, installed, fix, severity: vuln.Severity, target });
  else if (bySeverity(vuln.Severity, seen.severity) < 0) seen.severity = vuln.Severity;
}

// ------------------------------------------ what a newer package fixes ---

/** The worse severity first: critical, then high. */
const bySeverity = (a, b) => SEVERITIES.indexOf(a) - SEVERITIES.indexOf(b);
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Where a finding sits, as the inventory names it: the operating system for
 * its packages (`debian 12.15`, never the image reference Trivy's target
 * starts with), the package's own file where Trivy names one, as the directory
 * for an npm package (`…/node_modules/tar`, not its `package.json`), and the
 * result's target otherwise (`usr/local/bin/goose`, a Go binary).
 */
function targetOf(result, vuln, osName) {
  if (result.Class === 'os-pkgs') return osName ?? 'the OS packages';
  return String(vuln.PkgPath || result.Target || 'the image').replace(/\/package\.json$/, '');
}

/**
 * One finding into the group of its package where it sits, one group with a
 * fix and one without: (target, package, version installed). Two binary
 * packages of one source are two groups, as code scanning shows them; one id
 * is counted once per group.
 */
function addToGroup(groups, result, vuln, osName) {
  const fixed = String(vuln.FixedVersion ?? '').trim();
  const target = targetOf(result, vuln, osName);
  const pkg = vuln.PkgName ?? 'an unnamed package';
  const installed = vuln.InstalledVersion ?? '';
  const key = JSON.stringify([fixed !== '', target, pkg, installed]);
  if (!groups.has(key)) groups.set(key, { target, pkg, installed, severity: vuln.Severity, ids: new Map(), fixed: [] });
  const group = groups.get(key);
  const id = vuln.VulnerabilityID ?? 'an unnamed finding';
  if (bySeverity(vuln.Severity, group.severity) < 0) group.severity = vuln.Severity;
  if (!group.ids.has(id) || bySeverity(vuln.Severity, group.ids.get(id)) < 0) group.ids.set(id, vuln.Severity);
  if (fixed) group.fixed.push(fixed);
}

/**
 * A version as compared here: Go's leading `v` dropped (Trivy writes a Go
 * module's installed version `v1.24.6` and its fix `1.24.13`), and a
 * pre-release's `-rc.3` (`1.26.0-rc.3`, among Go's fixes) written as Debian's
 * `~`, which sorts before the release.
 */
const comparable = (version) =>
  String(version)
    .trim()
    .replace(/^v(?=\d)/, '')
    .replace(/-(?=(?:alpha|beta|rc|pre|preview|dev)(?![a-z]))/gi, '~');

/**
 * Two versions in order, as dpkg orders them (its `verrevcmp`), which orders
 * Alpine's, Go's and npm's well enough to choose among one package's own
 * fixes: a run of digits by its number (`1.24.13` after `1.24.9`), `~` before
 * anything, the end included, and letters before other characters. Negative,
 * zero or positive.
 */
export function compareVersions(a, b) {
  const x = comparable(a);
  const y = comparable(b);
  const digit = (c) => c !== undefined && c >= '0' && c <= '9';
  const order = (c) => (c === undefined || digit(c) ? 0 : c === '~' ? -1 : /[A-Za-z]/.test(c) ? c.charCodeAt(0) : c.charCodeAt(0) + 256);
  let i = 0;
  let j = 0;
  while (i < x.length || j < y.length) {
    while ((i < x.length && !digit(x[i])) || (j < y.length && !digit(y[j]))) {
      const d = order(x[i]) - order(y[j]);
      if (d !== 0) return d;
      i += 1;
      j += 1;
    }
    while (x[i] === '0') i += 1;
    while (y[j] === '0') j += 1;
    let first = 0;
    while (digit(x[i]) && digit(y[j])) {
      if (first === 0) first = x.charCodeAt(i) - y.charCodeAt(j);
      i += 1;
      j += 1;
    }
    if (digit(x[i])) return 1;
    if (digit(y[j])) return -1;
    if (first !== 0) return first;
  }
  return 0;
}

/** The fixes one finding names, in order: Trivy writes one per line it was fixed on, comma-separated (`1.24.13, 1.25.7, 1.26.0-rc.3`). */
const fixesOf = (fixed) => [...new Set(fixed.split(',').map((f) => f.trim()).filter(Boolean))].sort(compareVersions);

/** Where a fix's line starts, after the fix before it in its list: `1.25` for `1.25.7` after `1.24.13`, `7` for `7.5.2` after `6.2.1`. */
function lineStart(fix, before) {
  const runs = [...comparable(fix).matchAll(/\d+/g)];
  const prior = comparable(before).match(/\d+/g) ?? [];
  const at = runs.findIndex((run, k) => Number(run[0]) !== Number(prior[k]));
  return at === -1 ? fix : comparable(fix).slice(0, runs[at].index + runs[at][0].length);
}

/**
 * Whether a version clears a finding with these fixes, one per line: below the
 * first it does not, nor on a later fix's line below that fix (`1.25.3`
 * against `1.24.13, 1.25.7`).
 */
function clears(version, fixes) {
  if (compareVersions(version, fixes[0]) < 0) return false;
  for (let k = 1; k < fixes.length; k += 1) {
    if (compareVersions(version, lineStart(fixes[k], fixes[k - 1])) >= 0 && compareVersions(version, fixes[k]) < 0) return false;
  }
  return true;
}

/**
 * The version a package must reach to clear every finding of it at once: the
 * lowest of the fixes they name, above the version installed, that clears them
 * all. So the highest fix they need, read per line: a Go binary on 1.24.6 with
 * `1.24.13, 1.25.7` needs 1.24.13, not 1.25.7; and with a second finding fixed
 * only in `1.25.2` it needs 1.25.7, since 1.25.2 is still below the first
 * finding's fix on that line.
 */
export function neededFix(installed, fixedVersions) {
  const lists = fixedVersions.map(fixesOf).filter((list) => list.length > 0);
  const all = [...new Set(lists.flat())].sort(compareVersions);
  const above = all.filter((v) => !installed || compareVersions(v, installed) > 0);
  const candidates = above.length > 0 ? above : all;
  return candidates.find((v) => lists.every((list) => clears(v, list))) ?? candidates.at(-1) ?? '';
}

/** At most this many lines of each list per image; the rest is counted on a line of its own, never dropped unsaid. */
export const INVENTORY_LINES = 60;

/** How many ids a line names; it counts them all. */
const IDS_SHOWN = 4;

/** A field of the report as one plain line: no newline, no backtick to break the summary's Markdown. */
const plain = (value) => String(value).replace(/[\r\n`]+/g, ' ');

const findings = (n) => `${n} finding${n === 1 ? '' : 's'}`;

/** One package with a fix: what is installed, what clears it, the worst severity, and the ids. */
const fixLine = (p) =>
  `- \`${plain(p.pkg)}\`${p.installed ? ` ${plain(p.installed)}` : ''} → ${plain(p.fix)}, ${p.severity.toLowerCase()}, ${findings(p.ids.length)}: ${p.ids
    .slice(0, IDS_SHOWN)
    .map(plain)
    .join(', ')}${p.ids.length > IDS_SHOWN ? ` and ${p.ids.length - IDS_SHOWN} more` : ''} (${plain(p.target)})`;

/** One package without a fix: what is installed, the worst severity, and how many. */
const noFixLine = (p) => `- \`${plain(p.pkg)}\`${p.installed ? ` ${plain(p.installed)}` : ''}, ${p.severity.toLowerCase()}, ${findings(p.ids.length)} (${plain(p.target)})`;

/** A list of at most INVENTORY_LINES lines, and one more that counts the rest. */
function bounded(packages, line, kind, image) {
  const rest = packages.slice(INVENTORY_LINES);
  const more = rest.reduce((n, p) => n + p.ids.length, 0);
  return [
    ...packages.slice(0, INVENTORY_LINES).map(line),
    ...(rest.length > 0
      ? [`- … and ${rest.length} more package${rest.length === 1 ? '' : 's'} ${kind} (${findings(more)}), in the run's artifact \`trivy-image-${image.name}\``]
      : []),
  ];
}

/** An image's tier as a heading or a row names it: test-only says it is not in production. */
const tierNote = (tier) => (tier === 'test-only' ? 'test-only, not in production' : tier);

/**
 * The fixable inventory, image by image (2026-11-03): every critical and high
 * finding with a fix, by package where it sits, and those without one counted
 * by package. Code scanning shows each binary package of one source as an
 * alert of its own, and only to those with write access; the run's log and
 * summary are read by anyone who reads the run. Production first: by tier,
 * then the images with most to fix.
 */
export function inventoryLines(read) {
  const count = (packages) => packages.reduce((n, p) => n + p.ids.length, 0);
  const images = read
    .filter(({ report }) => report.withFix.length + report.withoutFix.length > 0)
    .sort(
      (a, b) =>
        tierRank(a.image) - tierRank(b.image) ||
        count(b.report.withFix) - count(a.report.withFix) ||
        count(b.report.withoutFix) - count(a.report.withoutFix),
    );
  if (images.length === 0) return [];
  const lines = [
    '',
    '### What a newer package fixes, image by image',
    '',
    `Each critical and high finding, by package where it sits: the version installed, the one that clears them all (the highest fix they need, on the installed version's line where Trivy names one fix per line, as \`1.24.13, 1.25.7\`), the worst severity, and the ids; then those no package fixes yet, counted by package. A CVE in a source package built into several binary packages is a line per package, as code scanning makes it an alert per package. The images come by tier, production first and test-only last, and within a tier those with most to fix first; at most ${INVENTORY_LINES} lines of each list are shown per image, the rest counted.`,
  ];
  for (const { image, report } of images) {
    lines.push('', `#### \`${image.name}\` (${tierNote(image.tier)})`);
    if (report.withFix.length > 0) {
      const ids = new Set(report.withFix.flatMap((p) => p.ids)).size;
      lines.push(
        '',
        `With a fix: ${findings(count(report.withFix))} in ${report.withFix.length} package${report.withFix.length === 1 ? '' : 's'}, ${ids} distinct id${ids === 1 ? '' : 's'}.`,
        '',
        ...bounded(report.withFix, fixLine, 'with a fix', image),
      );
    }
    if (report.withoutFix.length > 0) {
      lines.push(
        '',
        `No fix yet: ${findings(count(report.withoutFix))} in ${report.withoutFix.length} package${report.withoutFix.length === 1 ? '' : 's'}.`,
        '',
        ...bounded(report.withoutFix, noFixLine, 'with no fix yet', image),
      );
    }
  }
  return lines;
}

/** One critical finding as a line of the summary. */
const criticalLine = (name, c) =>
  `- \`${name}\`: ${c.id} in \`${c.pkg}\`${c.installed ? ` ${c.installed}` : ''}, ${c.fixed ? `fixed in ${c.fixed}` : '**no fix yet**'} (${c.where})`;

/** The issue for one image past its end of life, as `keepIssue` keeps it. */
export function eoslIssue(image, report) {
  const os = report.os ?? 'an operating system Trivy could not name';
  const body = [
    `\`${image.ref}\` (${image.where}) runs on **${os}**, which its distribution no longer supports: Trivy's report for it says \`EOSL\`, end of service life. Its packages get no more security fixes, so what the scan finds in them from now on stays open whatever else moves.`,
    '',
    image.context
      ? `This image is built here, from \`${image.context}/Dockerfile\`, and its base is the \`FROM\` there. The way out is a supported base in that file, by exact tag and digest. Dependabot moves that pin, a new line of the base included, in a pull request of its own (\`.github/dependabot.yml\`), and the pull request's checks build the image; read the base's release notes before merging it. An image of \`managed.yml\` takes E2E (managed) dispatched on its branch, and live takes it from a release tag. A major is the owner's call.`
      : 'The way out is the same image on a supported base: a newer tag of it once upstream has moved its base, or another variant of it. The pin watch (`.github/workflows/idp-pin-watch.yml`) says when a newer tag exists. The move goes in a pull request like any pin, with its release notes read; an image of `managed.yml` takes E2E (managed) dispatched on its branch, and live takes it from a release tag. A major is the owner\'s call.',
    ...(image.floating
      ? ['', 'The tag floats, so this is the image its registry serves today, which need not be the one the box pulled last.']
      : []),
    '',
    'This issue is kept by the image scan in `.github/workflows/security-scan.yml` (daily, and on dispatch). It is updated while the scan finds the operating system past its end of life, and closed when it does not.',
  ].join('\n');
  return {
    state: report.eosl ? 'behind' : 'current',
    pin: image.ref,
    newest: os,
    body,
    news: [`\`${image.ref}\``, `**${os}**`],
    update: `The scan now reads \`${image.ref}\` on **${os}**, still past its end of life.`,
    closing: `The scan reads \`${image.ref}\` on ${os}, which its distribution supports.`,
  };
}

const shortRef = (ref) => ref.replace(/@sha256:([0-9a-f]{12})[0-9a-f]+/, '@sha256:$1…');

/**
 * The headline (the owner, 2026-11-03): the critical, high and fixable findings
 * of each tier, production first and test-only last, so what live runs is read
 * before what only a test runs. A tier no image is in has no row. A tier with
 * an image whose report is missing says so in its count, since its totals are
 * then of fewer images than it has.
 */
function tierLines(images, read) {
  const rows = [];
  for (const tier of TIERS) {
    const listed = images.filter((image) => image.tier === tier).length;
    if (listed === 0) continue;
    const reports = read.filter(({ image }) => image.tier === tier).map(({ report }) => report);
    const sum = (field) => reports.reduce((n, report) => n + report[field], 0);
    const count = reports.length === listed ? `${listed}` : `${reports.length} of ${listed}, ${listed - reports.length} without a report`;
    rows.push(`| \`${tier}\`: ${TIER_MEANS[tier]} | ${count} | ${sum('critical')} | ${sum('high')} | ${sum('fixable')} |`);
  }
  return [
    '### By tier, production first',
    '',
    '| tier | images | critical | high | a newer package fixes |',
    '|---|---|---|---|---|',
    ...rows,
  ];
}

/**
 * Every listed image against the report its scan left in `dir`, as
 * `trivy-image-<name>.json`. Returns the summary's lines, the annotations, and
 * which images had no report it could read. The summary leads with the totals
 * by tier, and every list in it goes by tier, production first, then in the
 * list's own order. An image without a tier is an error.
 */
export function summarize(images, readFile) {
  const rows = [];
  const annotations = [];
  const missing = [];
  const read = [];
  // Every image's tier read first, so one alone is checked too; the sort is
  // stable, so within a tier the list's own order holds.
  const ordered = images
    .map((image) => ({ rank: tierRank(image), image }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ image }) => image);
  for (const image of ordered) {
    let report;
    try {
      const text = readFile(`trivy-image-${image.name}.json`);
      if (text === null || text.trim() === '') throw new Error('no report was written (or it is empty)');
      report = readReport(text);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      missing.push({ image, why });
      annotations.push(`::error::${image.name}: ${why}, for ${shortRef(image.ref)}. A scan that did not happen is not a scan without findings.`);
      rows.push(`| \`${image.name}\` | ${tierNote(image.tier)} | \`${shortRef(image.ref)}\` | **no report**: ${why} | | | | |`);
      continue;
    }
    read.push({ image, report });
    if (report.eosl) {
      annotations.push(`::warning::${image.name}: ${shortRef(image.ref)} runs ${report.os}, past its end of life (Trivy: EOSL). An issue is kept open for it.`);
    }
    rows.push(
      `| \`${image.name}\` | ${tierNote(image.tier)} | \`${shortRef(image.ref)}\`${image.floating ? ' (floats)' : ''}${image.context ? ` (built from \`${image.context}\`)` : ''} | ${report.os ?? 'not detected'} | ${report.eosl ? '**past its end of life**' : 'supported'} | ${report.critical} | ${report.high} | ${report.fixable} |`,
    );
  }
  const eosl = read.filter((r) => r.report.eosl).length;
  const lines = [
    '## Images the stacks run',
    '',
    `${images.length} listed, ${read.length} scanned, ${eosl} past their end of life, ${missing.length} without a report. Findings fail nothing; a missing report fails the run. They go to code scanning, one category per image (\`trivy-image-<name>\`), except a test-only image's and those \`${ACCEPT_FILE}\` has judged, which are in this report alone.`,
    '',
    ...tierLines(ordered, read),
    '',
    '### Image by image',
    '',
    '| image | tier | reference | operating system | support | critical | high | a newer package fixes |',
    '|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
    'A floating tag is scanned as its registry serves it today, which need not be what the box pulled last. An image built here is scanned as its Dockerfile builds today, which need not be what the box built last. The platform scanned is the one the stacks run on, linux/arm64.',
  ];
  const criticals = read.flatMap(({ image, report }) => report.criticals.map((c) => criticalLine(image.name, c)));
  if (criticals.length) {
    lines.push(
      '',
      '### The critical findings, one by one',
      '',
      'Where a fixed version is named, the fix exists: a newer tag, or a rebuild of the image (upstream\'s, or one made here), clears the finding. **No fix yet** waits on upstream.',
      '',
      ...criticals,
    );
  }
  lines.push(...inventoryLines(read));
  return { lines, annotations, missing, read };
}

/**
 * The end-of-life issues as jobs, each `[name, keep]`: one per image whose
 * report was read, kept as `eoslIssue` says; and, once every listed image was
 * read, one per open issue of an image no longer listed, which closes it. An
 * image with no report has no job, so nothing of it is touched. `listed` is
 * the open issues, read once for all the jobs: each has a title of its own,
 * so what one writes is never what another finds (the pin watch's
 * `keepIssues` says the same of its rows).
 */
function eoslJobs(images, summary, listed) {
  const jobs = summary.read.map(({ image, report }) => [image.name, (gh) => keepIssue(eoslIssue(image, report), gh, `${ISSUE_PREFIX}${image.name}`, listed)]);
  if (summary.missing.length > 0) return jobs;
  const names = new Set(images.map((i) => i.name));
  for (const issue of listed) {
    const name = issue.title.slice(ISSUE_PREFIX.length);
    if (!issue.title.startsWith(ISSUE_PREFIX) || names.has(name)) continue;
    jobs.push([
      name,
      (gh) => {
        gh(['issue', 'close', String(issue.number), '--comment', 'No image of this name is scanned any more: it left the stacks, or was renamed.']);
        return 'closed, no longer scanned';
      },
    ]);
  }
  return jobs;
}

/**
 * One issue per image past its end of life: opened, kept up to date, closed
 * when the scan no longer says so. An image with no report touches nothing.
 * Once every listed image was read, an open issue for an image no longer
 * listed is closed too. Each outcome is a line; a call that fails is thrown.
 */
export function keepIssues(images, summary, gh, listed = openIssues(gh)) {
  return eoslJobs(images, summary, listed).map(([name, keep]) => `${name}: ${keep(gh)}`);
}

/** A pause that blocks, as running `gh` does: milliseconds. */
const block = (ms) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * `gh`, asked again when a call fails: a pause (`RETRY_PAUSES`) and the same
 * call, three tries in all, so one call GitHub answers with a 5xx is not what
 * an issue was not kept for.
 *
 * A CREATE IS LOOKED FOR BEFORE IT IS SENT AGAIN. One that failed may have
 * happened all the same, its answer lost on the way back, and a second issue
 * under one title would stay open with the first's old words: `keepIssue`
 * edits the first it finds. (`release-github.mjs` sends no write twice, for
 * that reason. An edit, a comment and a close are sent again here: twice
 * leaves the same issue, at worst with a comment said twice. `keepIssue`
 * takes the same side between its own two calls: the comment before the
 * edit, so a comment may be said again and is never lost.)
 *
 * THE CALLS HAVE `ISSUE_SECONDS` IN ALL, counted from this point. Past them
 * no try is started: a call is not asked, and one that just failed is not
 * asked again. So the longest they can take is that, the longer pause, and
 * one try, which for a create is the look and the write.
 *
 * `pause` takes milliseconds and blocks, as `gh` does; `say` is told of each
 * try that failed and is asked again; `now` gives milliseconds. All three are
 * the guard's to stub.
 */
export function patient(gh, { pause = block, say = () => {}, now = clock } = {}) {
  const tries = RETRY_PAUSES.length + 1;
  const started = now();
  const late = () => now() - started >= ISSUE_SECONDS * 1000;
  const noTime = `this run's issue calls have used their ${ISSUE_SECONDS} seconds, so no more are asked`;
  return (args) => {
    const what = `gh ${args.slice(0, 2).join(' ')}`;
    if (late()) throw new Error(`${what} was not asked: ${noTime}`);
    const title = args[1] === 'create' && args.includes('--title') ? args[args.indexOf('--title') + 1] : null;
    for (let failed = 0; ; failed += 1) {
      try {
        if (failed > 0 && title !== null && openIssues(gh).some((issue) => issue.title === title)) return '';
        return gh(args);
      } catch (error) {
        const why = whyOf(error);
        if (failed === RETRY_PAUSES.length) throw new Error(`${what} failed in ${triesSaid(tries)} (the last: ${why})`, { cause: error });
        if (late()) throw new Error(`${what} failed in ${triesSaid(failed + 1)} (the last: ${why}), and ${noTime}`, { cause: error });
        say(`${what} failed (try ${failed + 1} of ${tries}: ${why}); asking again in ${RETRY_PAUSES[failed]} seconds`);
        pause(RETRY_PAUSES[failed] * 1000);
      }
    }
  };
}

// ------------------------------------------------------------ the run ----

/** The images the list job handed on, as the report job reads them from `IMAGES`. */
export function imagesFromEnv(text) {
  let images;
  try {
    images = JSON.parse(text ?? '');
  } catch {
    throw new Error('IMAGES is not the JSON the list job wrote');
  }
  if (!Array.isArray(images) || images.length === 0 || !images.every((i) => i?.name && i?.ref)) {
    throw new Error('IMAGES lists no image, so nothing can be said to be scanned');
  }
  const untiered = images.filter((i) => !TIERS.includes(i.tier)).map((i) => i.name);
  if (untiered.length > 0) {
    throw new Error(`IMAGES gives ${untiered.join(', ')} no tier the report knows (${TIERS.join(', ')}), so the report cannot say whether it runs in production`);
  }
  return images;
}

// ---------------------------------------------------- the release gate ----

/**
 * THE RELEASE GATE (the owner, 2026-12-02: "Scan 2: a", workplan 0119). The
 * scan stays report only, and what it reads decides whether a release may be
 * cut: Release's preflight (`release-preflight.mjs`, `image-scan-clear`)
 * refuses a tag while an image the release ships has a critical or high
 * finding with a fixed version that the owner's accept list does not accept.
 *
 *   - THE IMAGES IT READS: those of a production tier and the shipped tier
 *     (`GATED_TIERS`), not a test-only one, which live never runs, and not
 *     the newest release's own images (`ownpace-<image>-release`), which this
 *     release replaces. Ownpace's images at
 *     `:edge` are read: main publishes them from the commit a release is cut
 *     on, and the release builds them again from it.
 *   - THE FINDINGS THAT BLOCK: critical and high, with a fixed version
 *     (`readReport`'s `findings`). One with no fixed version blocks nothing
 *     and stays in the report; once somebody has read it, the same file says
 *     so (`UNFIXED_FIELDS`, below), which changes nothing for a release.
 *   - THE ACCEPT LIST (`ACCEPT_FILE`): one entry per finding (the image as
 *     the list names it, the id, the package), with the owner's reason, the
 *     day it was decided, who decided, and its last day, at most
 *     `ACCEPT_DAYS` after the decision. It holds through its last day (UTC);
 *     the day after, the finding blocks again and the entry is a refusal of
 *     its own, whether or not the scan still reads it. Only a reviewed pull
 *     request adds or extends one, quoting the owner.
 *
 * The report job writes what it read as `GATE_FILE` and keeps it as the run's
 * artifact `GATE_ARTIFACT`; the preflight reads that document back and judges
 * it against the candidate's own list, on the day of the preflight, so an
 * entry whose day passed between the scan and the tag refuses. A pull
 * request's leg judges the one image it changed by the same rule (`gate`).
 */
export const ACCEPT_FILE = 'scripts/image-scan-accepted.json';
/** The longest an entry holds: another month is another decision. */
export const ACCEPT_DAYS = 30;
/** Who decides an entry. */
export const ACCEPT_BY = 'the owner';
/** An entry's fields, each required, and no other. */
export const ACCEPT_FIELDS = ['image', 'id', 'package', 'reason', 'decided', 'by', 'expires'];
/**
 * THE FILE'S OTHER LIST, `unfixed` (2026-12-23): a finding with no fixed
 * version, which nobody can fix yet, that was read and found out of reach.
 * One entry per finding as above, with why it is out of reach, the day it was
 * read, and the last day that reading stands, at most `ACCEPT_DAYS` later. It
 * asks the owner nothing, since there is nothing to decide, and a release
 * never reads it. What it does is keep the finding off code scanning's list
 * (`withJudged`), until its last day or until a fixed version is named,
 * whichever comes first: then the finding is back on the list, and one with a
 * fix is the gate's.
 */
export const UNFIXED_FIELDS = ['image', 'id', 'package', 'reason', 'read', 'until'];
/** The tiers whose findings a release answers for: what live runs, and what self-hosters run. */
export const GATED_TIERS = ['production-public', 'production-internal', 'shipped'];
/** The file the report job writes, and the artifact the run keeps it under, for the preflight. */
export const GATE_FILE = 'image-gate.json';
export const GATE_ARTIFACT = 'image-gate';
export const GATE_SCHEMA = 1;

/** The newest release's own images, which a release replaces. */
const RELEASE_LEG = new RegExp(`^ownpace-(?:${OWNPACE_IMAGES.join('|')})-release$`);

/** Whether an image's findings can refuse a release: a gated tier, and not the newest release's own image. */
export function gatesRelease(image) {
  return GATED_TIERS.includes(image?.tier) && !RELEASE_LEG.test(String(image?.name ?? ''));
}

/** Today, or any instant, as the UTC day the list's dates are written in. */
export const utcDay = (now = new Date()) => now.toISOString().slice(0, 10);

const DAY_MS = 86_400_000;
/** A `YYYY-MM-DD` that is a real day, as milliseconds; NaN otherwise. */
function dayOf(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return Number.NaN;
  const ms = Date.parse(`${text}T00:00:00Z`);
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== text ? Number.NaN : ms;
}

/** A CVE, a GitHub advisory, Go's, or another database's upper-case id. */
const ADVISORY_ID = /^(?:CVE-\d{4}-\d{4,}|GHSA(?:-[23456789cfghjmpqrvwx]{4}){3}|GO-\d{4}-\d{4,}|[A-Z][A-Z0-9]{1,15}-[A-Za-z0-9][A-Za-z0-9:._-]{2,60})$/;
/** What a field printed into a summary, an annotation and a log line may not hold. */
const UNPRINTABLE = /[`@\p{Cc}\p{Cf}\u2028\u2029]/u;
/** A package's name may hold an "@": npm's scoped packages are named so (`@fastify/busboy`). */
const UNPRINTABLE_NAME = /[`\p{Cc}\p{Cf}\u2028\u2029]/u;

/** What both lists ask of an entry's image, id, package and reason (`why`, what that has to say); `said` tells what is wrong with it. */
function checkFinding(e, why, said) {
  const tier = Object.hasOwn(IMAGE_TIERS, e.image) ? IMAGE_TIERS[e.image] : undefined;
  if (!tier) said(`: ${e.image} is no image the scan lists (IMAGE_TIERS in scripts/image-scan.mjs)`);
  else if (tier === 'test-only') said(`: ${e.image} is test-only: its findings never block a release`);
  else if (!gatesRelease({ name: e.image, tier })) said(`: ${e.image} is the newest release's own image, which a release replaces and never reads`);
  if (!ADVISORY_ID.test(e.id)) said(`: id "${e.id}" is not a CVE or advisory id`);
  if (/[\r\n]/.test(e.package) || UNPRINTABLE_NAME.test(e.package) || e.package.length > 200) said(`: package "${plain(e.package)}" is not one plain line`);
  if (/[\r\n\u2028\u2029]/.test(e.reason)) said(': its reason is not one line');
  else if (UNPRINTABLE.test(e.reason)) said(': its reason holds a backtick, an "@" or a control character');
  else if (e.reason.trim().length < 20) said(`: its reason says too little (${e.reason.trim().length} characters): say why ${why}`);
  else if (e.reason.length > 600) said(`: its reason is ${e.reason.length} characters, more than 600`);
}

/** What both lists ask of an entry's two days: `from` (`was` that day), and `to`, its last, at most `ACCEPT_DAYS` later. */
function checkDays(e, { from, to, was, again }, today, said) {
  const first = dayOf(e[from]);
  const last = dayOf(e[to]);
  if (Number.isNaN(first)) said(`: ${from} "${plain(e[from])}" is not a day (YYYY-MM-DD)`);
  if (Number.isNaN(last)) said(`: ${to} "${plain(e[to])}" is not a day (YYYY-MM-DD)`);
  if (!Number.isNaN(first) && !Number.isNaN(last)) {
    const days = (last - first) / DAY_MS;
    if (days <= 0) said(`ends before or on the day it was ${was} (${e[from]} to ${e[to]})`);
    else if (days > ACCEPT_DAYS) said(`ends ${days} days after the day it was ${was}, more than ${ACCEPT_DAYS}: ${again}`);
  }
  if (!Number.isNaN(first) && e[from] > today) said(`was ${was} on ${e[from]}, after today (${today})`);
}

/**
 * The accept list's text, read: the entries that hold up, the findings with
 * no fix that were read (`unfixed`, `UNFIXED_FIELDS`), and what is wrong with
 * any that do not hold up, each said by name. An entry with a problem accepts
 * nothing. `today` (a UTC day) refuses a decision dated after it.
 *
 * What is wrong with the file or its decisions is in `problems`, and each is a
 * refusal at the preflight. What is wrong with the other list alone is in
 * `unfixedProblems`, which a release never reads: the scan's report warns of
 * it, and the guard fails on it before it merges.
 */
export function readAccepted(text, { today = utcDay() } = {}) {
  let doc;
  try {
    doc = JSON.parse(text ?? '');
  } catch {
    return { entries: [], unfixed: [], problems: ['the accept list is not JSON'], unfixedProblems: [] };
  }
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.accepted)) {
    return { entries: [], unfixed: [], problems: ['the accept list holds no "accepted" list'], unfixedProblems: [] };
  }
  const problems = [];
  const unfixedProblems = [];
  for (const key of Object.keys(doc)) {
    if (!['about', 'accepted', 'unfixed'].includes(key)) problems.push(`the accept list has a key it does not know: ${key}`);
  }
  const seen = new Set();
  /** The entries of one list that hold up: `name` says one, `why` what its reason gives, `fields` its fields, `wrong` where its problems go, and `check` what it alone asks. */
  const readList = (items, { name, why, fields, wrong }, check) => {
    const good = [];
    items.forEach((e, i) => {
      const said = (why) => wrong.push(`${name} ${i + 1} (${plain(e?.image ?? '?')} ${plain(e?.id ?? '?')})${why.startsWith(':') ? '' : ' '}${why}`);
      const before = wrong.length;
      if (!e || typeof e !== 'object' || Array.isArray(e)) {
        said('is not an object');
        return;
      }
      for (const key of Object.keys(e)) if (!fields.includes(key)) said(`has a field it does not know: ${key}`);
      for (const field of fields) {
        if (typeof e[field] !== 'string' || e[field].trim() === '') said(`has no ${field}`);
      }
      if (wrong.length > before) return;
      checkFinding(e, why, said);
      check(e, said);
      const key = `${e.image} ${e.id} ${e.package}`;
      if (seen.has(key)) said(`: ${key} is listed twice`);
      seen.add(key);
      if (wrong.length === before) good.push(e);
    });
    return good;
  };
  const entries = readList(doc.accepted, { name: 'entry', why: 'the owner accepts it', fields: ACCEPT_FIELDS, wrong: problems }, (e, said) => {
    if (e.by !== ACCEPT_BY) said(`is decided by "${plain(e.by)}", and only the owner decides`);
    checkDays(e, { from: 'decided', to: 'expires', was: 'decided', again: 'another month is another decision' }, today, said);
  });
  if (doc.unfixed !== undefined && !Array.isArray(doc.unfixed)) unfixedProblems.push('the accept list\'s "unfixed" is no list');
  const unfixed = readList(Array.isArray(doc.unfixed) ? doc.unfixed : [], { name: 'unfixed entry', why: 'it is out of reach', fields: UNFIXED_FIELDS, wrong: unfixedProblems }, (e, said) =>
    checkDays(e, { from: 'read', to: 'until', was: 'read', again: 'another month is another reading' }, today, said),
  );
  return { entries, unfixed, problems, unfixedProblems };
}

/**
 * WHAT CODE SCANNING IS NOT SENT (2026-12-23). Its list is where the owner
 * looks for what still needs somebody, and that day 18 of its 23 open findings
 * were images' that had been judged already: the scan sent them again every
 * morning, accepted or not. So each listed image carries, as `judged`, the
 * findings this file has judged and that hold on `today`, by id and package,
 * and its leg takes those out of the report it turns into SARIF
 * (security-scan.yml, "Turn the image report into SARIF"). An `unfixed` one is
 * taken out only while the report names no fixed version for it.
 *
 * Nothing else reads it. The leg's own report stays whole, and the run's
 * summary, the release gate and its issue read that one. After an entry's last
 * day its finding is sent again, and code scanning opens it again.
 *
 * The newest release's own image takes its `:edge` image's entries: the two
 * are one place in code scanning (`robbes/ownpace-api`), so a finding one of
 * them still sent would stay on the list.
 */
export function withJudged(images, { entries, unfixed }, today) {
  return images.map((image) => {
    const name = RELEASE_LEG.test(image.name) ? image.name.replace(/-release$/, '-edge') : image.name;
    const of = (list, last) => list.filter((e) => e.image === name && today <= e[last]).map((e) => ({ id: e.id, package: e.package }));
    const judged = [...of(entries, 'expires'), ...of(unfixed, 'until').map((e) => ({ ...e, unfixed: true }))];
    return judged.length > 0 ? { ...image, judged } : image;
  });
}

/** One finding as the gate's lines say it. */
const findingText = (f, { code = true } = {}) => {
  const q = (t) => (code ? `\`${plain(t)}\`` : plain(t));
  return `${plain(f.id)} in ${q(f.pkg)}${f.installed ? ` ${plain(f.installed)}` : ''}, ${String(f.severity).toLowerCase()}, fixed in ${plain(f.fix)} (${plain(f.target)})`;
};

/**
 * What the report job hands the preflight: every listed image, in the
 * report's order, whether its findings can refuse a release, whether its
 * report was read, and for one that gates, its findings that block before the
 * accept list; and the commit, ref and run it was read on.
 */
export function gateDocument(images, summary, { commit = '', ref = '', run = '', at = '' } = {}) {
  const ordered = images
    .map((image) => ({ rank: tierRank(image), image }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ image }) => image);
  return {
    schema: GATE_SCHEMA,
    commit,
    ref,
    run: String(run),
    at,
    images: ordered.map((image) => {
      const read = summary.read.find((r) => r.image.name === image.name);
      const gates = gatesRelease(image);
      return {
        name: image.name,
        tier: image.tier,
        ref: image.ref,
        gates,
        report: Boolean(read),
        findings: read && gates ? read.report.findings : [],
        noFix: read ? read.report.withoutFix.reduce((n, p) => n + p.ids.length, 0) : 0,
      };
    }),
  };
}

/** The gate document read back, as the preflight reads it from the artifact: anything else is an error, never "nothing blocks". */
export function readGateDocument(text) {
  let doc;
  try {
    doc = JSON.parse(text ?? '');
  } catch {
    throw new Error(`${GATE_FILE} is not JSON`);
  }
  if (doc?.schema !== GATE_SCHEMA) throw new Error(`${GATE_FILE} is not of schema ${GATE_SCHEMA}`);
  if (typeof doc.commit !== 'string' || !/^[0-9a-f]{40}$/.test(doc.commit)) throw new Error(`${GATE_FILE} names no commit`);
  for (const field of ['ref', 'run', 'at']) if (typeof doc[field] !== 'string') throw new Error(`${GATE_FILE} has no ${field}`);
  if (!Array.isArray(doc.images) || doc.images.length === 0) throw new Error(`${GATE_FILE} lists no image`);
  const strings = ['id', 'pkg', 'installed', 'fix', 'target'];
  for (const image of doc.images) {
    if (typeof image?.name !== 'string' || !TIERS.includes(image.tier) || typeof image.ref !== 'string') throw new Error(`${GATE_FILE} lists an image that is not one`);
    if (typeof image.gates !== 'boolean' || typeof image.report !== 'boolean' || !Number.isInteger(image.noFix) || !Array.isArray(image.findings)) {
      throw new Error(`${GATE_FILE}'s ${image.name} is not read as one`);
    }
    for (const f of image.findings) {
      if (!f || strings.some((k) => typeof f[k] !== 'string') || !SEVERITIES.includes(f.severity)) throw new Error(`a finding of ${image.name} is not one`);
    }
  }
  return doc;
}

/**
 * The gate document against the accept list on `today` (a UTC day): per
 * image, what blocks and what is accepted, and over all, the gated images
 * with no report, the entries past their last day (each a refusal of its
 * own), and those that match no finding any more (they can go). Whether an
 * image gates is decided here, by `gatesRelease`, not taken from the document.
 */
export function judgeGate(doc, entries, today) {
  const holds = (e) => today <= e.expires;
  const images = doc.images.map((image) => {
    const gates = gatesRelease(image);
    const blocking = [];
    const accepted = [];
    if (gates && image.report) {
      for (const finding of image.findings) {
        const e = entries.find((x) => x.image === image.name && x.id === finding.id && x.package === finding.pkg);
        if (e && holds(e)) accepted.push({ finding, entry: e });
        else blocking.push(finding);
      }
    }
    return { name: image.name, tier: image.tier, ref: image.ref, gates, report: image.report, blocking, accepted, noFix: image.noFix };
  });
  const matches = (e) => doc.images.some((i) => i.name === e.image && i.findings.some((f) => f.id === e.id && f.pkg === e.package));
  const expired = entries.filter((e) => !holds(e));
  const unused = entries.filter((e) => {
    if (!holds(e) || matches(e)) return false;
    const image = doc.images.find((i) => i.name === e.image);
    return !image || image.report;
  });
  const missing = images.filter((i) => i.gates && !i.report).map((i) => i.name);
  const blocking = images.flatMap((i) => i.blocking.map((finding) => ({ image: i.name, finding })));
  const accepted = images.flatMap((i) => i.accepted.map(({ finding, entry }) => ({ image: i.name, finding, entry })));
  return { clear: blocking.length === 0 && missing.length === 0 && expired.length === 0, images, blocking, accepted, missing, expired, unused };
}

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const listed = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** The verdict in one sentence's parts: what blocks, what has no report, what is past its day, what is accepted. */
function verdictParts(j) {
  const images = new Set(j.blocking.map((b) => b.image)).size;
  return [
    ...(j.blocking.length ? [`${count(j.blocking.length, 'finding')} in ${count(images, 'image')} ${j.blocking.length === 1 ? 'blocks' : 'block'} it`] : []),
    ...(j.missing.length ? [`${count(j.missing.length, 'image')} ${j.missing.length === 1 ? 'has' : 'have'} no report`] : []),
    ...(j.expired.length ? [`${count(j.expired.length, 'entry', 'entries')} of the accept list ${j.expired.length === 1 ? 'is' : 'are'} past ${j.expired.length === 1 ? 'its' : 'their'} last day`] : []),
    ...(j.accepted.length ? [`${count(j.accepted.length, 'finding')} ${j.accepted.length === 1 ? 'is' : 'are'} accepted`] : []),
  ];
}
const sentence = (parts) => (parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}`);

/** The verdict as the summary's line and an annotation say it. */
export function gateVerdict(j) {
  const parts = verdictParts(j);
  const head = j.clear ? 'Nothing blocks a release from this commit' : 'A release from this commit would be refused';
  return { head, said: parts.length ? `${head}: ${sentence(parts)}.` : `${head}.` };
}

const entryKey = (e) => `\`${plain(e.image)}\` ${plain(e.id)} \`${plain(e.package)}\``;

/**
 * The summary's section on the release gate: the verdict, a row per gated
 * image (what blocks, what is accepted and to when, what has no fix yet),
 * what blocks and what is accepted one by one, what the accept list says of
 * itself, and which images a release does not read. `problems` are the
 * accept list's own (`readAccepted`), each a refusal at the preflight.
 */
export function gateLines(j, problems = [], { title = '### What a release from this commit would refuse' } = {}) {
  const { head, said } = gateVerdict({ ...j, clear: j.clear && problems.length === 0 });
  const rows = j.images
    .filter((i) => i.gates)
    .map((i) => {
      if (!i.report) return `| \`${i.name}\` | ${i.tier} | **no report** | | |`;
      const until = i.accepted.map((a) => a.entry.expires).sort()[0];
      const accepted = i.accepted.length ? `${i.accepted.length}, to ${until}` : '0';
      return `| \`${i.name}\` | ${i.tier} | ${i.blocking.length ? `**${i.blocking.length}**` : '0'} | ${accepted} | ${i.noFix} |`;
    });
  const lines = [
    title,
    '',
    "Release's preflight refuses a tag while an image it ships has a critical or high finding with a fixed version that `scripts/image-scan-accepted.json` does not accept to a day not yet past (docs/release.md, section 1). It reads the production tiers and the shipped one. This run fails nothing for a finding.",
    '',
    `**${head}**${said.slice(head.length)}`,
  ];
  if (rows.length) lines.push('', '| image | tier | blocks | accepted, to | no fix yet |', '|---|---|---|---|---|', ...rows);
  if (j.blocking.length) lines.push('', 'What blocks, one by one:', '', ...j.blocking.map((b) => `- \`${b.image}\`: ${findingText(b.finding)}`));
  if (j.accepted.length) {
    lines.push(
      '',
      'Accepted, one by one:',
      '',
      ...j.accepted.map((a) => `- \`${a.image}\`: ${findingText(a.finding)}: accepted by ${plain(a.entry.by)} on ${a.entry.decided}, to ${a.entry.expires}. ${plain(a.entry.reason)}`),
    );
  }
  const list = [
    ...problems.map((p) => `- The accept list: ${plain(p)}`),
    ...j.expired.map((e) => `- The accept list's entry for ${entryKey(e)} held to ${e.expires}, and that day has passed: a refusal of its own until a pull request removes it or extends it in the owner's words.`),
    ...j.unused.map((e) => `- The accept list's entry for ${entryKey(e)} matches no finding of this scan: it can go.`),
  ];
  if (list.length) lines.push('', ...list);
  const releases = j.images.filter((i) => !i.gates && RELEASE_LEG.test(i.name)).map((i) => `\`${i.name}\``);
  const tests = j.images.filter((i) => !i.gates && i.tier === 'test-only').map((i) => `\`${i.name}\``);
  const not = [
    ...(releases.length ? [`${listed(releases)} (the newest release, which this one replaces)`] : []),
    ...(tests.length ? [`${listed(tests)} (test-only)`] : []),
  ];
  if (not.length) lines.push('', `Not read for a release: ${not.join(' and ')}.`);
  return lines;
}

/**
 * The `unfixed` entries (`UNFIXED_FIELDS`) that say nothing any more, each
 * with why: this scan read their image and found no such finding without a
 * fix, or their last day has passed.
 */
export function staleUnfixed(unfixed, summary, today) {
  const found = (e) => {
    const read = summary.read.find((r) => r.image.name === e.image);
    return !read || read.report.withoutFix.some((p) => p.pkg === e.package && p.ids.includes(e.id));
  };
  return unfixed.flatMap((entry) => {
    if (!found(entry)) return [{ entry, why: 'this scan reads no such finding without a fix, so the entry can go.' }];
    if (today > entry.until) return [{ entry, why: `it was read on ${entry.read}, to ${entry.until}, and that day has passed: code scanning lists it again. Read it again, or take the entry out.` }];
    return [];
  });
}

/**
 * The summary's section on the findings with no fix that were read: each with
 * why it is out of reach and to when that stands, or why its entry says
 * nothing any more (`staleUnfixed`). Nothing for a list with none.
 */
export function unfixedLines(unfixed, summary, today) {
  if (unfixed.length === 0) return [];
  const stale = new Map(staleUnfixed(unfixed, summary, today).map(({ entry, why }) => [entry, why]));
  return [
    '',
    '### Read, and no fix to take yet',
    '',
    'No package fixes these, so a release does not wait for them. Each was read and found out of reach, and is not sent to code scanning until its last day, or until a fix is named.',
    '',
    ...unfixed.map((e) => `- ${entryKey(e)}: ${stale.get(e) ?? `read on ${e.read}, to ${e.until}. ${plain(e.reason)}`}`),
  ];
}

/** The summary's lines with the gate's section first, before the tiers' totals. */
export function withGate(lines, gate) {
  const at = lines.indexOf('### By tier, production first');
  return at < 0 ? [...lines, '', ...gate] : [...lines.slice(0, at), ...gate, '', ...lines.slice(at)];
}

/**
 * The release gate's issue, as `keepIssue` keeps it (a refusal in a green run,
 * workplan 0119, 2026-12-18): `behind` while a release from the commit would be
 * refused, by a finding that blocks, an entry of the accept list past its last
 * day, or a problem of the list itself; `current` once nothing refuses; and
 * `error`, which touches nothing, while a gated image has no report and nothing
 * else refuses: that run fails already, and a scan that did not happen proves
 * nothing either way. What refuses, one by one, is also its `news`, so one that
 * the open issue's body does not hold yet is a comment, which notifies, where
 * an edit does not; the comment goes before the edit, so one that failed is
 * still news to the next run. `problems` are the accept list's own
 * (`readAccepted`); `commit` is the commit the run read, `run` its address.
 */
export function refusalIssue(j, problems = [], { commit = '', run = '' } = {}) {
  const at = commit ? `\`${plain(commit).slice(0, 12)}\`` : 'its commit';
  const from = `the image scan of \`main\` at ${at}${run ? ` (${plain(run)})` : ''}`;
  const refusing = [
    ...j.blocking.map((b) => `- \`${b.image}\`: ${findingText(b.finding)}`),
    ...j.expired.map((e) => `- The accept list's entry for ${entryKey(e)} held to ${e.expires}, and that day has passed.`),
    ...problems.map((p) => `- The accept list: ${plain(p)}`),
  ];
  const missing = j.missing.map((name) => `- \`${name}\` has no report.`);
  const closing = `Closed: ${from} reads nothing a release would refuse.`;
  if (refusing.length === 0) {
    return missing.length
      ? { state: 'error', pin: commit, newest: commit, error: `${count(missing.length, 'gated image')} without a report`, closing }
      : { state: 'current', pin: commit, newest: commit, closing };
  }
  const { said } = gateVerdict({ ...j, clear: false });
  const body = [
    `**${said}**`,
    '',
    `So says ${from}. Release's preflight refuses a tag while an image it ships has a critical or high finding with a fixed version that \`scripts/image-scan-accepted.json\` does not accept to a day not yet past, and while an entry of that list is past its last day (docs/release.md, section 1). The scan's run stays green whatever it finds, so between releases this issue is where a refusal is said.`,
    '',
    'What refuses it, one by one:',
    '',
    ...refusing,
    ...(missing.length ? ['', 'Not read by this run, which fails for it:', '', ...missing] : []),
    '',
    'Each goes one of two ways, in a pull request:',
    '',
    "- **A fix**: the pin or the floor that takes the fixed version. A move that clears a finding the scan reads on the current pin is taken under the three-day floor's exception for a security fix (`docs/security-fix-fast-path.md`, switch 2), with no waiver.",
    "- **The owner's acceptance**, while nothing of ours can fix it: an entry of `scripts/image-scan-accepted.json` in the owner's words, to a day at most 30 days after the decision. An entry past its last day goes, or is extended in the owner's new words.",
    '',
    'This issue is kept by the image scan in `.github/workflows/security-scan.yml` (daily, and on dispatch), from runs on `main` only. It is updated while a release from `main` would be refused, with a comment when something new refuses it, and closed when nothing does.',
  ].join('\n');
  return {
    state: 'behind',
    pin: commit,
    newest: commit,
    body,
    news: refusing,
    update: (fresh) => [`New since this issue was written, by ${from}:`, '', ...fresh].join('\n'),
    closing,
  };
}

/**
 * Every issue a run on main keeps (`--issue`): the release gate's
 * (`refusalIssue`), under `REFUSAL_ISSUE_TITLE` and the name `release gate`,
 * and one per image past its end of life (`eoslJobs`). The gate's comes
 * first: it is the one that says a release would be refused, and the calls
 * have a limit in all (`patient`, `ISSUE_SECONDS`).
 *
 * EACH IS KEPT ON ITS OWN, from one read of the open issues, and none is
 * thrown (2026-12-18): the outcome of each is `{ name, outcome }`, or
 * `{ name, error }` for one that could not be kept, which ends nothing for
 * the issues after it. Open issues that cannot be read, or an answer that is
 * no list of them, are one error, for `every issue`. Until then the first
 * call that failed ended the keeping and failed the report job, though every
 * report had been read: the scan of a release's commit, which has only to
 * close the gate's issue, would have had the preflight refuse the tag over
 * one call GitHub answered with a 5xx.
 */
export function keepReportIssues(images, summary, judged, problems, gh, where = {}) {
  let jobs;
  try {
    const listed = openIssues(gh);
    if (!Array.isArray(listed)) throw new Error('gh issue list answered something that is no list of issues');
    const gate = ['release gate', (ask) => keepIssue(refusalIssue(judged, problems, where), ask, REFUSAL_ISSUE_TITLE, listed)];
    jobs = [gate, ...eoslJobs(images, summary, listed)];
  } catch (error) {
    return [{ name: 'every issue', error: whyOf(error, 400) }];
  }
  return jobs.map(([name, keep]) => {
    try {
      return { name, outcome: keep(gh) };
    } catch (error) {
      return { name, error: whyOf(error, 400) };
    }
  });
}

/**
 * What a run says of an issue it could not keep, after the issue's name and
 * why: in its annotation. THE NEXT RUN KEEPS IT, whichever call failed,
 * because each leaves the issue as the next run needs to find it: one that
 * was not opened, edited or closed is as it was, and a comment that failed
 * was sent before the body's edit (`keepIssue`), so the body does not hold
 * the news yet and the next run says it. The other order lost that comment
 * for good (scripts/a-refusal-in-a-green-run.unit.test.ts).
 */
const UNKEPT_FAILS_NOTHING = 'An issue that was not kept fails nothing, only a report that is missing does; the next run on main keeps it.';

/**
 * The job summary's section on the issues a run could not keep, each by its
 * name and why. A name is an image's, or what follows `ISSUE_PREFIX` in an
 * open issue's title, which anybody may have written: it is printed as code.
 */
const unkeptLines = (unkept) => [
  '### Issues this run could not keep',
  '',
  `Each call that keeps an issue is tried ${RETRY_PAUSES.length + 1} times, and the calls of one run have ${ISSUE_SECONDS} seconds in all. An issue that was not kept fails nothing: only a report that is missing fails this run, and the next run on \`main\` keeps what this one could not.`,
  '',
  ...unkept.map(({ name, error }) => `- \`${plain(name)}\`: not kept. ${error}`),
];

// ------------------------------------- a pull request that changes an image --

/**
 * A reader of the repository at a git revision, shaped as `repoReader`:
 * `read` gives a file's text or null, `list` a directory's names. A pull
 * request's list reads its merge commit and the base it merges into this way.
 */
export function gitReader(root, rev) {
  const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  return {
    read: (rel) => {
      try {
        return git(['show', `${rev}:${rel}`]);
      } catch {
        return null;
      }
    },
    list: (rel) => git(['ls-tree', '--name-only', `${rev}:${rel}`]).split('\n').filter(Boolean),
  };
}

/**
 * The images a pull request changes (the owner's "Scan 2: a", 2026-12-02):
 * each image the stacks run whose reference moved or that is new to the
 * stacks, read from `head` and `base` with the list's own reader, so a pin's
 * move keeps the image's name; each image built here whose build context
 * holds a changed file, though its reference did not move (a script's
 * `localhost/goaccess:1.12`); and each of Ownpace's images whose Dockerfile
 * changed, built from the repository's root and named as main's `:edge` is
 * scanned (`ownpace-<image>-edge`). A change to an app's sources alone moves
 * no package the image scan reads that the advisory gate does not already
 * read from the lockfile. Each says `why`, and a built one names the
 * `dockerfile` its leg builds. An image with no tier fails here, naming it,
 * as the daily list does.
 */
export function changedImages(head, base, changedFiles) {
  const files = new Set(changedFiles);
  const before = new Map(stackImages(base).map((image) => [image.name, image]));
  const changed = [];
  for (const image of stackImages(head)) {
    const was = before.get(image.name);
    const why = [];
    if (!was) why.push('new to the stacks');
    else if (was.ref !== image.ref) why.push(`its pin moved from ${was.ref}`);
    if (image.context && changedFiles.some((f) => f.startsWith(`${image.context}/`))) why.push(`its build context ${image.context} changed`);
    if (why.length === 0) continue;
    changed.push({ ...image, ...(image.context ? { dockerfile: `${image.context}/Dockerfile` } : {}), why: why.join('; ') });
  }
  for (const app of OWNPACE_IMAGES) {
    const dockerfile = `apps/${app}/Dockerfile`;
    if (!files.has(dockerfile)) continue;
    const name = `ownpace-${app}-edge`;
    changed.push({ name, tier: tierOf(name), ref: `localhost/ownpace-${app}:pull-request`, where: dockerfile, floating: false, context: '.', dockerfile, why: `${dockerfile} changed` });
  }
  assertNames(changed);
  return changed;
}

/** The accept list's text at `path`, or null when the checkout has none. */
const readText = (path) => (existsSync(path) && statSync(path).isFile() ? readFileSync(path, 'utf8') : null);

/** `report` and `gate`'s arguments: a positional or two, flags, and the flags that take a value. */
function parseArgs(rest, withValue = ['--gate', '--accepted']) {
  const flags = new Set();
  const values = {};
  const positional = [];
  for (let i = 0; i < rest.length; i += 1) {
    const a = rest[i];
    if (withValue.includes(a)) {
      if (i + 1 >= rest.length) throw new Error(`${a} needs a value`);
      values[a] = rest[(i += 1)];
    } else if (a.startsWith('--')) flags.add(a);
    else positional.push(a);
  }
  return { flags, values, positional };
}

/** The GitHub CLI, as the report job runs it: a call that hangs ends after `GH_SECONDS`, and is a call that failed. */
const realGh = (args) => execFileSync('gh', args, { encoding: 'utf8', timeout: GH_SECONDS * 1000 });

/** The accept list a command reads: `--accepted`, or the repository's own. */
function acceptedFor(values, root, today) {
  const path = values['--accepted'] ?? join(root, ACCEPT_FILE);
  const text = readText(path);
  return text === null ? { entries: [], unfixed: [], problems: [`${ACCEPT_FILE} is not in this checkout`], unfixedProblems: [] } : readAccepted(text, { today });
}

/**
 * The commands. `gh`, the network, the two pauses between tries (`pause`,
 * which blocks, for an issue call; `wait` for the tags) and the clock are the
 * guard's to stub; left out, they are the real ones.
 */
export async function main(argv, env, { gh = realGh, net = realNet(), pause, wait: waitFor, now } = {}) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const [command, ...rest] = argv;
  if (command === 'list') {
    const upstream = env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}.git` : 'origin';
    const { values } = parseArgs(rest);
    const today = utcDay();
    const images = withJudged(await imagesToScan(repoReader(root), net, { upstream, pause: waitFor, now }), acceptedFor(values, root, today), today);
    for (const image of images) console.error(`${image.name.padEnd(28)} ${image.tier.padEnd(20)} ${shortRef(image.ref)}  (${image.where})`);
    console.log(`images=${JSON.stringify(images)}`);
    return 0;
  }
  if (command === 'report') {
    const { flags, values, positional } = parseArgs(rest);
    const dir = positional[0];
    if (!dir) throw new Error('report needs the directory the reports were downloaded to');
    const images = imagesFromEnv(env.IMAGES);
    const readFile = (name) => readText(join(dir, name));
    const summary = summarize(images, readFile);
    // The release gate (above): what a release from this commit would refuse, said first, and
    // written for the preflight. Report only: it adds a warning, never a failure.
    const today = utcDay();
    const { entries, unfixed, problems, unfixedProblems } = acceptedFor(values, root, today);
    const doc = gateDocument(images, summary, { commit: env.GITHUB_SHA ?? '', ref: env.GITHUB_REF ?? '', run: env.GITHUB_RUN_ID ?? '', at: new Date().toISOString() });
    const judged = judgeGate(doc, entries, today);
    const lines = withGate(summary.lines, [...gateLines(judged, problems), ...unfixedLines(unfixed, summary, today)]);
    const clear = judged.clear && problems.length === 0;
    const warnings = [
      ...(clear ? [] : [`::warning::${gateVerdict({ ...judged, clear }).said} See the summary's first section.`]),
      ...[...problems, ...unfixedProblems].map((p) => `::warning::The accept list (${ACCEPT_FILE}): ${plain(p)}`),
      // An entry that matches nothing is done with, or it names its package wrongly: said on the run's page too.
      ...staleUnfixed(unfixed, summary, today).map(({ entry, why }) => `::notice::${ACCEPT_FILE}, unfixed, ${plain(entry.image)} ${plain(entry.id)} ${plain(entry.package)}: ${why}`),
    ];
    for (const line of [...summary.annotations, ...warnings]) console.log(line);
    console.log(lines.join('\n'));
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
    if (values['--gate']) {
      const text = `${JSON.stringify(doc, null, 2)}\n`;
      writeFileSync(values['--gate'], text);
      console.log(`::group::${GATE_FILE}, what Release's preflight reads`);
      console.log(text.trimEnd());
      console.log('::endgroup::');
    }
    if (flags.has('--issue') && env.GITHUB_REF !== ISSUES_REF) {
      const line = `Issues are kept by a run on main only. This run is on ${env.GITHUB_REF || 'no ref'}, so no issue was opened, updated or closed.`;
      console.log(`issue, none: ${line}`);
      if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `\n${line}\n`);
    } else if (flags.has('--issue')) {
      const run = env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : '';
      // AN ISSUE THAT COULD NOT BE KEPT FAILS NOTHING (2026-12-18). The reports are read and the
      // gate's document is written by now, and an issue is bookkeeping: each call is asked again
      // (`patient`), and one that still fails is a ::warning:: and a line of the summary.
      const ask = patient(gh, { pause, now, say: (line) => console.log(`issue: ${line}`) });
      const unkept = [];
      for (const kept of keepReportIssues(images, summary, judged, problems, ask, { commit: env.GITHUB_SHA ?? '', run })) {
        if ('error' in kept) unkept.push(kept);
        else console.log(`issue, ${kept.name}: ${kept.outcome}`);
      }
      for (const { name, error } of unkept) console.log(`::warning::issue, ${plain(name)}: not kept. ${error}. ${UNKEPT_FAILS_NOTHING}`);
      if (unkept.length > 0 && env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `\n${unkeptLines(unkept).join('\n')}\n`);
    }
    // A report that is missing or cannot be read fails the run. An issue never does.
    return summary.missing.length > 0 ? 1 : 0;
  }
  if (command === 'changed') {
    // A pull request's list (security-scan.yml, pr-image-list): the images its merge commit
    // changes against the base it merges into, as the matrix of its scan and a count.
    const [base, head = 'HEAD'] = rest;
    if (!base) throw new Error('changed needs the base revision, and takes the head (HEAD by default)');
    const files = execFileSync('git', ['diff', '--name-only', '--no-renames', base, head], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
      .split('\n')
      .filter(Boolean);
    const images = changedImages(gitReader(root, head), gitReader(root, base), files);
    for (const image of images) console.error(`${image.name.padEnd(28)} ${image.tier.padEnd(20)} ${shortRef(image.ref)}: ${image.why}`);
    if (images.length === 0) console.error(`This pull request changes no image (${files.length} file${files.length === 1 ? '' : 's'} changed): nothing to scan.`);
    console.log(`images=${JSON.stringify(images)}`);
    console.log(`count=${images.length}`);
    return 0;
  }
  if (command === 'gate') {
    // A pull request's leg (security-scan.yml, pr-image-scan): the one image it changed, read by
    // the release's rule against the accept list as the pull request has it. Its findings fail
    // the leg where a release would refuse them; a test-only image's are said and fail nothing.
    const { values, positional } = parseArgs(rest);
    const file = positional[0];
    if (!file) throw new Error('gate needs the report the scan wrote');
    const image = imageFromEnv(env.IMAGE);
    let report;
    try {
      const text = readText(file);
      if (text === null || text.trim() === '') throw new Error('no report was written (or it is empty)');
      report = readReport(text);
    } catch (error) {
      console.log(`::error::${image.name}: ${error instanceof Error ? error.message : String(error)}, for ${shortRef(image.ref)}. A scan that did not happen is not a pass.`);
      return 1;
    }
    const today = utcDay();
    const { entries, problems } = acceptedFor(values, root, today);
    const own = entries.filter((e) => e.image === image.name);
    const doc = gateDocument([image], { read: [{ image, report }] }, { at: new Date().toISOString() });
    const judged = judgeGate(doc, own, today);
    const lines = [
      ...gateLines(judged, problems, { title: `### What a release would refuse in \`${image.name}\`` }),
      ...(gatesRelease(image) ? [] : ['', `${image.name} is ${image.tier}: its findings never block a release, so this leg fails on none of them.`]),
      ...inventoryLines([{ image, report }]),
    ];
    const errors = [
      ...judged.blocking.map((b) => `::error::${image.name}: ${findingText(b.finding, { code: false })}: a release would refuse it, and no entry of ${ACCEPT_FILE} accepts it to a day not yet past.`),
      ...judged.expired.map((e) => `::error::${image.name}: the accept list's entry for ${plain(e.id)} in ${plain(e.package)} held to ${e.expires}: it is past its last day, and a release refuses it until a pull request removes it or extends it in the owner's words.`),
      ...problems.map((p) => `::error::The accept list (${ACCEPT_FILE}): ${plain(p)}`),
    ];
    for (const line of errors) console.log(line);
    console.log(lines.join('\n'));
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
    return errors.length === 0 ? 0 : 1;
  }
  throw new Error('usage: image-scan.mjs list [--accepted <file>] | report <dir> [--issue] [--gate <file>] [--accepted <file>] | changed <base> [<head>] | gate <report> [--accepted <file>]');
}

/** The one image a pull request's leg scanned, as its matrix entry hands it on in `IMAGE`. */
export function imageFromEnv(text) {
  let image;
  try {
    image = JSON.parse(text ?? '');
  } catch {
    throw new Error('IMAGE is not the JSON of one image');
  }
  if (!image?.name || !image?.ref || !TIERS.includes(image.tier)) throw new Error('IMAGE names no image, reference and tier the report knows');
  return image;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exitCode = await main(process.argv.slice(2), process.env);
  } catch (error) {
    console.error(`image-scan: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
