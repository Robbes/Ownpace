#!/usr/bin/env node
// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PIN THAT KNOWS IT IS BEHIND (workplan 0135 T7 (b); the owner's answer of
 * 2026-09-28, "a+b, 7 days"), and since 0146 T8 every pin Dependabot cannot
 * see.
 *
 * The identity provider is pinned in `deploy/compose/managed.yml`, and
 * Dependabot does not move it: it reads no file in `deploy/compose` (below),
 * and an upgrade is the owner's call, because Zitadel moves its schema one
 * way when it boots on the persistent stack (0119 §3 item 2). So nothing said
 * when upstream moved on. v4.18.0 fixed
 * GHSA-4hgj-wm6c-q7p2 on 2026-09-21, a rename of any account through login v1,
 * which this stack serves. A week later the stack still ran v4.17.3, and a
 * person reading release notes is what found it.
 *
 * EVERY PIN DEPENDABOT CANNOT SEE (0146 T8, 2026-10-21). The identity
 * provider was not the only one. Dependabot's compose fetcher reads only files
 * named like `compose.yml`, and none in `deploy/compose` is, so the images of
 * both managed stacks were moved by hand or not at all: pgbouncer fell two
 * releases and two CVEs behind, and Trigger.dev four patch releases. The
 * tasks ran a Node two security releases old, `packageManager` sat six pnpm
 * releases back, and nothing would say when the TypeScript split can go.
 * Each of those was found by somebody reading, which is the failure this file
 * exists to end. `a-dependabot-directory-with-nothing-to-read` holds the
 * other half: Dependabot is not given a directory it cannot read.
 *
 * WHAT IT COMPARES, once a week, each row on its own:
 *
 *   identity provider  managed.yml's pin against upstream's newest release of
 *                      the same major (`git ls-remote`). Its own issue, under
 *                      the title it has always had.
 *   Trigger.dev,       rows of their own until alpha.18 removed Trigger.dev
 *   ClickHouse and     (workplan 0167 T9). Each is `current` since, with a
 *   the tasks' Node    sentence that says why (`removedRow`), so a run closes
 *                      the issue of one still open, once.
 *   pnpm               `packageManager` against the newest pnpm of its major.
 *                      Its own issue; a newer major is a line in it.
 *   TypeScript split   a cleanup notice, opened when typescript-eslint's
 *                      latest release admits a stable TypeScript 7.1 or later.
 *   routine pins       ONE summary issue: every other image line of
 *                      managed.yml, dev.yml and www.yml against its registry's
 *                      tag list (Docker Hub and ghcr, anonymous tokens), or,
 *                      for a tag with no number held by its digest, against
 *                      the digest its registry names for that tag today (MinIO's
 *                      was one until alpha.18); an image built
 *                      here (`localhost/postgres`, 0146 T15) by its
 *                      Dockerfile's FROM, the tag its own name starts with,
 *                      its line saying that Dependabot reads that one too; the
 *                      busybox copies in the scripts, www.yml's nginx against
 *                      apps/web/Dockerfile's, Stalwart's copies and the newest
 *                      release of their build (`-alpine` since 2026-11-23) and
 *                      major (their minor line while 0.x), the GoAccess release
 *                      site-visits.sh builds against upstream's git tags,
 *                      the Trivy the Security
 *                      Scan installs from its GitHub release and checks by
 *                      its sha256 (2026-11-04), every copy together, the
 *                      osv-scanner it installs the same way, beside it, to
 *                      read the lockfile (2026-11-20), the gitleaks
 *                      ci.yml's `gitleaks` job installs the same way, from
 *                      an archive, to read a pull request's commits
 *                      (2026-11-21), the squawk the Migration locks
 *                      workflow installs the same way, to read the
 *                      migrations (2026-11-21), the
 *                      cosign the workflows name, every
 *                      copy together, and the Atlas release ci.yml's
 *                      migration-lint downloads and checks by its sha256
 *                      (2026-11-01), against the community image's tags on
 *                      Docker Hub (`ATLAS_WORKFLOW` says why not git's); the
 *                      stalwart-cli release the integration tests and both
 *                      E2E gates install the same way, its three copies
 *                      together, against upstream's git tags; and the BuildKit
 *                      and SBOM generator images images.yml's build job names
 *                      in its actions' inputs (binfmt's too until 2026-12-06,
 *                      when the emulator left), each against the digest of the
 *                      channel its action ran before (`ACTION_IMAGES`); and the
 *                      hadolint image hadolint.yml lints every Dockerfile
 *                      with (`HADOLINT_IMAGE`, 2026-11-19), against Docker
 *                      Hub's tags of its shape and major; and the
 *                      Semgrep image semgrep.yml scans the tree with
 *                      (`SEMGREP_IMAGE`, 2026-11-21), the same way; and the
 *                      Schemathesis image schemathesis.yml scans the
 *                      running API with (`SCHEMATHESIS_IMAGE`, 2026-11-26),
 *                      the same way; and the
 *                      zizmor image zizmor.yml audits the workflows with
 *                      (`ZIZMOR_IMAGE`, 2026-11-20), against ghcr.io's tags
 *                      of its shape and major; and the
 *                      github/codeql-action codeql.yml analyses with and two
 *                      other workflows upload with, every copy together, and
 *                      the CodeQL bundle it ships, against upstream's git
 *                      tags (`CODEQL_FILES`, 2026-11-26); and the
 *                      Node.js release keyring the Windows payload's
 *                      `node.exe` check reads (`NODE_RELEASE_KEYS` in
 *                      scripts/package-appliance.mjs, 2026-11-01), the file
 *                      at nodejs/release-keys' newest commit against the git
 *                      blob id it records, so a key retired, revoked, added
 *                      or given a new expiry upstream is named here. (The
 *                      docker-socket-proxy release and the tasks' prebuilt
 *                      base were rows here until alpha.18 removed them with
 *                      Trigger.dev.)
 *                      cosign-installer's default is a status line only. Any
 *                      other image a script in deploy/compose runs is not
 *                      compared; today there is none (db-roles.sh reads its
 *                      client from managed.yml since 2026-10-22), and the
 *                      rest are in comments.
 *
 * A tag is compared with the tags shaped like it (the same letters and
 * separators, numbers where the digits are) that keep its major, since a major
 * is a decision. So `v1.25.2-p0` is compared with `v1.26.1-p0` and never with
 * `latest`, `1.38` with `1.39` and never with `1.38.0-glibc`, and a floating
 * `18-alpine` is current within its line by construction. A tag that names
 * its Alpine line, `18.7-alpine3.24` (the stacks' Postgres since 2026-12-21,
 * the owner's option A), is compared with that line's tags alone, as
 * Dependabot compares it: `18.7-alpine3.25` is another line, a decision, and
 * never newer for it. That is why
 * floating tags need no exclusion here, and why pinning them exactly (by
 * digest) makes them watched without a change to this file, as the stores and
 * the TLS front were on 2026-10-22. A digest is not compared against a
 * registry: a rebuild under the same tag is the image scan's to report
 * (`image-scan.mjs`). The one row that compares a digest is www.yml's nginx,
 * held to apps/web/Dockerfile's FROM by tag and digest, so a digest-only move
 * of the web image's base by Dependabot lists www.yml too. Since 2026-12-02
 * www.yml's nginx is a build here (deploy/compose/nginx, workplan 0119), and
 * the row reads its Dockerfile's FROM, which Dependabot moves in an entry of
 * its own.
 *
 * Each own-issue row keeps one issue open while it is behind: opened, brought
 * up to date (with a comment when its newest moved, since an edit notifies
 * nobody), and closed when the pin catches up. A row that cannot read its
 * upstream touches nothing and fails the run, so a broken read never reads as
 * "current" and never closes an issue.
 *
 * WHAT IT DOES NOT DO. It opens no pull request. Moving a pin is the owner's
 * call, by the route each issue spells out. It reads no advisories either. A
 * newer release is reason enough to read the notes, and a security release of
 * the identity provider is applied within seven days.
 *
 * `.mjs` for the reason `audit-advisories.mjs` gives: it runs in a CI step on
 * a bare checkout, with no `node_modules`, and needs no type stripping. So it
 * parses its YAML with regular expressions, and leaves semver ranges to npm.
 * Its guard, `scripts/a-pin-that-knows-it-is-behind.unit.test.ts`, runs the
 * functions below with stubbed registries, npm, nodejs.org's index and `gh`.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const COMPOSE = 'deploy/compose/managed.yml';
export const UPSTREAM = 'https://github.com/zitadel/zitadel.git';
/** Unchanged since 0135 T7: issue #1643 carries it, and a new title would open a second. */
export const ISSUE_TITLE = 'The identity provider pin is behind its newest release';
/** 0135 T7: a security release is applied within this many days. */
export const WINDOW_DAYS = 7;

/** One issue per row that is the owner's call, and one for the routine pins. */
export const TITLES = {
  zitadel: ISSUE_TITLE,
  trigger: 'The Trigger.dev pin is behind its newest release',
  clickhouse: 'The ClickHouse pin differs from the one Trigger.dev pins',
  taskNode: "The tasks' Node is below Node's newest security release",
  pnpm: 'The pnpm pin is behind its newest release',
  typescript: 'The TypeScript split can go',
  routine: 'Pins Dependabot cannot see are behind',
};

/** The compose files whose images this reads, since Dependabot reads none of them. */
export const COMPOSE_FILES = ['deploy/compose/managed.yml', 'deploy/compose/dev.yml', 'deploy/compose/www.yml'];

/**
 * Images in those files that the registry comparison leaves to another row,
 * each with the reason. Every other image line is compared with its registry;
 * the guard holds that nothing falls between the two.
 */
export const COMPARED_ELSEWHERE = {
  'ghcr.io/zitadel/zitadel': 'the identity provider row',
};

/**
 * Said beside a digest-only pin that is behind: its tag is the only one the
 * image publishes free, so a new digest is a rebuild, and nothing else says
 * what changed in it.
 */
export const REBUILD_NOTE =
  'a rebuild of the same tag: move the digest in a pull request of its own, with the image scan of the new one read and E2E (managed) on its branch';

/**
 * Said beside an image built here that is behind (`localhost/postgres`, 0146
 * T15): Dependabot reads its Dockerfile too (its entry in
 * .github/dependabot.yml), so the pull request that moves it is Dependabot's.
 */
export const builtNote = (dockerfile) =>
  `Dependabot reads this one too, in \`${dockerfile}\`: take its pull request, and push to it the \`sed\` its failing test prints for the image lines`;

/**
 * How a tag ends after its version, where that starts with a letter: `-p0` of
 * `v1.26.1-p0`, `-alpine` of `18.7-alpine`, nothing of `v4.8.5`. Dependabot
 * proposes a newer tag only when it ends as the pinned one does (read in
 * dependabot-core at 6f880ece on 2026-11-13: docker/lib/dependabot/docker/tag.rb
 * splits a tag into version and suffix, `comparable_to?` wants the suffixes
 * equal, and update_checker.rb keeps only comparable tags).
 */
export const endingOf = (tag) => /-[a-z][a-z0-9.-]*$/i.exec(tag)?.[0] ?? '';

/** A tag's ending that names an Alpine line, `-alpine3.24`: such a pin is compared within that line alone. */
export const ALPINE_LINE = /-alpine\d+\.\d+$/;

/**
 * Said instead of `builtNote` where the newest tag ends otherwise than the
 * pin, so Dependabot opens no pull request for it. edoburu/pgbouncer tags a
 * rebuild of the same PgBouncer this way: v1.24.1-p0 and then v1.24.1-p1,
 * v1.23.1-p0 and then -p1, -p2 and -p3 (Docker Hub's tag list, 2026-11-13).
 * For `v1.26.1-p0` Dependabot proposes `v1.26.2-p0`, never `v1.26.1-p1`, and
 * where upstream lists both `v1.26.2-p0` and `v1.26.2-p1` it proposes the
 * older. That rebuild is the way out of the pooler's build
 * (deploy/compose/pgbouncer/Dockerfile), so this line must not point at a
 * pull request nobody opens.
 */
export const byHandNote = (dockerfile, pin, newest) =>
  `Dependabot reads \`${dockerfile}\` and proposes only tags that end as the pin does, \`${endingOf(pin)}\`, so never this one, which ends \`${endingOf(newest)}\`: move the FROM to it by tag and digest by hand, in a pull request of its own or on the one Dependabot opened for an older tag, and push to it the \`sed\` its failing test prints for the image lines`;

/** How Stalwart moves, said beside its line in the summary issue: AGENTS.md forbids moving it otherwise. */
export const STALWART_RULE =
  "the owner's call: it moves only by docs/stalwart-integration-fix.md and ADR-0022, every copy together (AGENTS.md)";

/**
 * The second Nextcloud major's leg (workplan 0119 T5): the suites that talk to
 * Nextcloud, against the major the demo does not run, by the one image its
 * `NEXTCLOUD_IMAGE:` names. Dependabot reads no workflow env, so this row is
 * what says a patch of that major is out (34.0.6 was due 2026-11-12).
 */
export const NEXTCLOUD_SECOND_MAJOR_WORKFLOW = '.github/workflows/nextcloud-second-major.yml';

/** Said beside the second major's row when it is behind. */
export const NEXTCLOUD_SECOND_MAJOR_NOTE =
  "move `NEXTCLOUD_IMAGE` by tag and index digest in a pull request of its own, three days after the tag's push, and read that workflow's run on it: a skipped suite is not a proof";

/**
 * The image the second major's leg runs: its one `NEXTCLOUD_IMAGE:` line, as
 * `nextcloud:<tag>@sha256:…`. None, two, or another image is an error, never
 * "current".
 */
export function secondMajorPin(text) {
  const named = [...text.matchAll(/^\s*NEXTCLOUD_IMAGE:\s*(\S+)\s*$/gm)].map((m) => parseRef(m[1]));
  if (named.length !== 1) throw new Error(`${NEXTCLOUD_SECOND_MAJOR_WORKFLOW} sets NEXTCLOUD_IMAGE ${named.length} times, not once`);
  const [image] = named;
  if (image.repo !== 'nextcloud' || !/\d/.test(image.tag) || !/^sha256:[0-9a-f]{64}$/.test(image.digest)) {
    throw new Error(`${NEXTCLOUD_SECOND_MAJOR_WORKFLOW} names ${image.ref}, not nextcloud by a numbered tag and its index digest`);
  }
  return image;
}

/**
 * The hadolint `hadolint.yml` lints every Dockerfile with, blocking since
 * alpha.31 (workplan 0119, the owner's decisions of 2026-11-19): its job's one
 * `HADOLINT_IMAGE:` line. Dependabot reads no workflow env, so this row is
 * what says a newer release is tagged.
 */
export const HADOLINT_WORKFLOW = '.github/workflows/hadolint.yml';

/** Said beside the hadolint row when it is behind. */
export const HADOLINT_NOTE =
  "move `HADOLINT_IMAGE` in hadolint.yml by tag and index digest, with the comment above it and `HADOLINT` in a-dockerfile-that-ends-as-root saying what was read, in a pull request of its own three days after the tag's push; a newer hadolint can bring new rules, so read the job's summary on that pull request";

/**
 * The image `hadolint.yml` runs: its one `HADOLINT_IMAGE:` line, as
 * `hadolint/hadolint:v<x.y.z>@sha256:…`. None, two, another image or no
 * digest is an error, never "current".
 */
export function hadolintPin(text) {
  const named = [...text.matchAll(/^\s*HADOLINT_IMAGE:\s*(\S+)\s*$/gm)].map((m) => parseRef(m[1]));
  if (named.length !== 1) throw new Error(`${HADOLINT_WORKFLOW} sets HADOLINT_IMAGE ${named.length} times, not once`);
  const [image] = named;
  if (image.repo !== 'hadolint/hadolint' || !/^v\d+\.\d+\.\d+$/.test(image.tag) || !/^sha256:[0-9a-f]{64}$/.test(image.digest)) {
    throw new Error(`${HADOLINT_WORKFLOW} names ${image.ref}, not hadolint/hadolint by a release tag and its index digest`);
  }
  return image;
}

/**
 * The Semgrep `semgrep.yml` scans the tree with, one rule blocking (workplan
 * 0163 T3 and T5, the owner's decision D3 of 2026-11-20): its job's one `SEMGREP_IMAGE:`
 * line. Dependabot reads no workflow env, so this row is what says a newer
 * release is tagged.
 */
export const SEMGREP_WORKFLOW = '.github/workflows/semgrep.yml';

/** Said beside the Semgrep row when it is behind. */
export const SEMGREP_NOTE =
  "move `SEMGREP_IMAGE` in semgrep.yml by tag and index digest, with the comment above it and `SEMGREP` in a-finding-only-an-outside-check-saw saying what was read, in a pull request of its own three days after the tag's push; a newer Semgrep can read more or fewer spots with the same rules, so read the job's summary on that pull request";

/**
 * The image `semgrep.yml` runs: its one `SEMGREP_IMAGE:` line, as
 * `semgrep/semgrep:<x.y.z>@sha256:…`. None, two, another image or no digest
 * is an error, never "current".
 */
export function semgrepPin(text) {
  const named = [...text.matchAll(/^\s*SEMGREP_IMAGE:\s*(\S+)\s*$/gm)].map((m) => parseRef(m[1]));
  if (named.length !== 1) throw new Error(`${SEMGREP_WORKFLOW} sets SEMGREP_IMAGE ${named.length} times, not once`);
  const [image] = named;
  if (image.repo !== 'semgrep/semgrep' || !/^\d+\.\d+\.\d+$/.test(image.tag) || !/^sha256:[0-9a-f]{64}$/.test(image.digest)) {
    throw new Error(`${SEMGREP_WORKFLOW} names ${image.ref}, not semgrep/semgrep by a release tag and its index digest`);
  }
  return image;
}

/**
 * The Schemathesis `schemathesis.yml` scans the running API with, two of its
 * checks failing a pull request since 2026-12-19 (workplan 0178 T7 and T8,
 * the owner's decisions D3 and D4 of 2026-11-26): its job's one
 * `SCHEMATHESIS_IMAGE:` line. Dependabot reads no workflow env, so this row
 * is what says a newer release is tagged.
 */
export const SCHEMATHESIS_WORKFLOW = '.github/workflows/schemathesis.yml';

/** Said beside the Schemathesis row when it is behind. */
export const SCHEMATHESIS_NOTE =
  "move `SCHEMATHESIS_IMAGE` in schemathesis.yml by tag and index digest, with the comment above it and `SCHEMATHESIS` in a-scan-that-tried-the-running-api saying what was read, in a pull request of its own three days after the tag's push; a newer Schemathesis can generate other cases and name its failures by other codes (`CODES` in scripts/schemathesis-report.mjs), and a code this script does not know blocks nothing, so read the summary of that pull request's own run, which scans with the new image";

/**
 * The image `schemathesis.yml` runs: its one `SCHEMATHESIS_IMAGE:` line, as
 * `schemathesis/schemathesis:<x.y.z>@sha256:…`. None, two, another image or
 * no digest is an error, never "current".
 */
export function schemathesisPin(text) {
  const named = [...text.matchAll(/^\s*SCHEMATHESIS_IMAGE:\s*(\S+)\s*$/gm)].map((m) => parseRef(m[1]));
  if (named.length !== 1) throw new Error(`${SCHEMATHESIS_WORKFLOW} sets SCHEMATHESIS_IMAGE ${named.length} times, not once`);
  const [image] = named;
  if (image.repo !== 'schemathesis/schemathesis' || !/^\d+\.\d+\.\d+$/.test(image.tag) || !/^sha256:[0-9a-f]{64}$/.test(image.digest)) {
    throw new Error(`${SCHEMATHESIS_WORKFLOW} names ${image.ref}, not schemathesis/schemathesis by a release tag and its index digest`);
  }
  return image;
}

/**
 * The zizmor `zizmor.yml` audits the workflows with, blocking (workplan 0119,
 * 2026-11-20): its job's one `ZIZMOR_IMAGE:` line. Dependabot reads no
 * workflow env, so this row is what says a newer release is tagged.
 */
export const ZIZMOR_WORKFLOW = '.github/workflows/zizmor.yml';

/** Said beside the zizmor row when it is behind. */
export const ZIZMOR_NOTE =
  "zizmor.yml's zizmor moves on purpose, not with the outside check of GEN-26 (1.30.1): move `ZIZMOR_IMAGE` in zizmor.yml by tag and index digest, with the comment above it and `ZIZMOR` in a-workflow-zizmor-would-flag saying what was read, in a pull request of its own three days after the release; a newer zizmor brings new audits, and the job is blocking, so fix what it finds in the same pull request";

/**
 * The image `zizmor.yml` runs: its one `ZIZMOR_IMAGE:` line, as
 * `ghcr.io/zizmorcore/zizmor:<x.y.z>@sha256:…`. None, two, another image, a
 * release candidate or no digest is an error, never "current".
 */
export function zizmorPin(text) {
  const named = [...text.matchAll(/^\s*ZIZMOR_IMAGE:\s*(\S+)\s*$/gm)].map((m) => parseRef(m[1]));
  if (named.length !== 1) throw new Error(`${ZIZMOR_WORKFLOW} sets ZIZMOR_IMAGE ${named.length} times, not once`);
  const [image] = named;
  if (image.repo !== 'ghcr.io/zizmorcore/zizmor' || !/^\d+\.\d+\.\d+$/.test(image.tag) || !/^sha256:[0-9a-f]{64}$/.test(image.digest)) {
    throw new Error(`${ZIZMOR_WORKFLOW} names ${image.ref}, not ghcr.io/zizmorcore/zizmor by a release tag and its index digest`);
  }
  return image;
}

/** The visit count's GoAccess, built here (#1675). */
export const GOACCESS_DOCKERFILE = 'deploy/compose/goaccess/Dockerfile';

/**
 * Images whose line is more of their tag than its first number, by how many
 * numbers it is: compared with the newest tag that keeps them, never across
 * lines. None since alpha.18: HAProxy, under the Docker socket proxy, was the
 * one, and went with Trigger.dev's plane (workplan 0167 T9).
 */
export const LINES = {};

/** Every copy of the Stalwart pin. The fixture's Dockerfile may go; a missing file is skipped. */
export const STALWART_FILES = [
  'packages/testing/src/testcontainers-setup.ts',
  'deploy/selfhost/setup-stalwart.sh',
  'packages/testing/fixtures/stalwart/Dockerfile',
  'scripts/a-service-that-phones-home.unit.test.ts',
];

/**
 * The workflows that install cosign: images.yml signs every published image
 * with it, release.yml's verify job checks those signatures with it, and
 * e2e.yml's upgrade gate checks the previous release's with it (workplan 0179
 * T5) before it runs that release.
 */
export const COSIGN_FILES = ['.github/workflows/images.yml', '.github/workflows/release.yml', '.github/workflows/e2e.yml'];

/**
 * The Atlas CLI `migration-lint` downloads (workplan 0119, 2026-11-01): a
 * named release, with a SHA-256 for each architecture the job runs on, set in
 * the `env:` of its install step. Until that day the step fetched
 * `atlas-community-linux-<arch>-latest`, which is a canary build of upstream's
 * master branch and not a release, with no checksum, and ran it, on the
 * owner's machine for a main push. Upstream's git tags miss most of its
 * releases (v1.3.1 to v1.3.10 have none; v1.4.0, of 2026-11-17, has one), so
 * the release list this row reads is the community image's tags on Docker
 * Hub, `<version>-community`, which carry every release. Dependabot cannot
 * see a URL in a `run:`.
 */
export const ATLAS_WORKFLOW = '.github/workflows/ci.yml';
export const ATLAS_HOST = 'https://atlasbinaries.com/';
export const ATLAS_IMAGE = 'arigaio/atlas';
export const ATLAS_ARCHES = ['amd64', 'arm64'];
/** Said beside the Atlas row when it is behind: the three values move together. */
export const ATLAS_NOTE =
  "move ATLAS_VERSION and both ATLAS_SHA256_* in ci.yml's install step together (it says where each sum is read), once the release is three days old";

/**
 * The stalwart-cli the integration tests and both E2E gates install (workplan
 * 0119, 2026-11-01): a named release, with a SHA-256 for each architecture a
 * runner here has, set in the `env:` of one step that the three workflows
 * carry word for word. Until that day each piped
 * `releases/latest/download/stalwart-cli-installer.sh` to `sh`, which named no
 * version until it ran. Upstream tags every release in git, so the row
 * compares the release with upstream's git tags. Dependabot cannot see a URL
 * in a `run:`. The server is another pin, and the owner's (STALWART_RULE).
 */
export const STALWART_CLI_FILES = ['.github/workflows/ci.yml', '.github/workflows/e2e.yml', '.github/workflows/e2e-managed.yml'];
export const STALWART_CLI_HOST = 'https://github.com/stalwartlabs/cli/releases/download/';
export const STALWART_CLI_UPSTREAM = 'https://github.com/stalwartlabs/cli';
/** Each architecture's sum, by the name `uname -m` gives it, which is the release's own. */
export const STALWART_CLI_ARCHES = { AMD64: 'x86_64', ARM64: 'aarch64' };
/**
 * Where a developer reads how to install stalwart-cli by hand: each names the
 * release CI runs, by that release's own installer (`releases/download/<v>/`),
 * and moves with it. Until 2026-11-01 the last two still piped
 * `releases/latest`'s installer to `sh` after the workflows had stopped.
 */
export const STALWART_CLI_HINTS = ['docs/stalwart-integration-fix.md', 'deploy/selfhost/setup-stalwart.sh', 'packages/testing/src/testcontainers-setup.ts'];
/** Said beside the stalwart-cli row when it is behind: the three values move together, in all three files, and the hints with them. */
export const STALWART_CLI_NOTE =
  "move STALWART_CLI_VERSION and both STALWART_CLI_SHA256_* together in the install step of ci.yml, e2e.yml and e2e-managed.yml (ci.yml's says where each sum is read), and the release in the install line of docs/stalwart-integration-fix.md, deploy/selfhost/setup-stalwart.sh and packages/testing/src/testcontainers-setup.ts, once the release is three days old";

/**
 * The Trivy the Security Scan runs (workplan 0146, 2026-11-04): a named
 * release from its GitHub release page, with a SHA-256 for each architecture
 * a runner here has, set in the `env:` of one step that the repository scan
 * and every image leg carry word for word. Until that day trivy-action's
 * setup-trivy installed it by Trivy's `contrib/install.sh`, which takes the
 * archive from `get.trivy.dev`; that name stopped resolving on 2026-11-04
 * and every scan that installed afresh failed. The `version:` of each
 * trivy-action step stays, equal to the step's, and installs nothing
 * (`skip-setup-trivy: true`). Upstream tags every release in git.
 */
export const TRIVY_WORKFLOW = '.github/workflows/security-scan.yml';
/**
 * The jobs of TRIVY_WORKFLOW that run Trivy, each with its own copy of the
 * step: the repository scan, the image scan's legs, and since 2026-12-02 the
 * legs that scan an image a pull request changes (the owner's "Scan 2: a").
 */
export const TRIVY_JOBS = ['security-scan', 'image-scan', 'pr-image-scan'];
export const TRIVY_HOST = 'https://github.com/aquasecurity/trivy/releases/download/';
export const TRIVY_UPSTREAM = 'https://github.com/aquasecurity/trivy';
/** Each architecture's sum, by the name the release gives its archive. */
export const TRIVY_ARCHES = { AMD64: '64bit', ARM64: 'ARM64' };
/** Said beside the Trivy row when it is behind: the values move together, in every copy, with every `version:`. */
export const TRIVY_NOTE =
  "move INSTALL_TRIVY_VERSION and both INSTALL_TRIVY_SHA256_* together in every copy of security-scan.yml's install step (it says where each sum is read), and `version:` on every trivy-action step, once the release is three days old";

/**
 * The osv-scanner the Security Scan reads the lockfile with (workplan 0163 T2,
 * 2026-11-20): a named release from its GitHub release page, a bare binary for
 * each architecture a runner here has, with a SHA-256 for each set in the
 * `env:` of its one install step, in the shape of the Atlas step. It FAILS
 * the build on a malicious package (scripts/osv-report.mjs). Upstream tags
 * every release in git. Dependabot cannot see a URL in a `run:`.
 */
export const OSV_SCANNER_WORKFLOW = '.github/workflows/security-scan.yml';
export const OSV_SCANNER_HOST = 'https://github.com/google/osv-scanner/releases/download/';
export const OSV_SCANNER_UPSTREAM = 'https://github.com/google/osv-scanner';
export const OSV_SCANNER_ARCHES = ['amd64', 'arm64'];
/** Said beside the osv-scanner row when it is behind: the three values move together. */
export const OSV_SCANNER_NOTE =
  "move OSV_SCANNER_VERSION and both OSV_SCANNER_SHA256_* in security-scan.yml's install step together, each sum from the release's osv-scanner_SHA256SUMS, once the release is three days old";

/**
 * The gitleaks ci.yml's `gitleaks` job reads a pull request's commits with
 * (workplan 0163 T6, 2026-11-21): a named release from its GitHub release
 * page, an archive for each architecture a runner here has, with a SHA-256
 * for each set in the `env:` of its one install step, in the shape of the
 * stalwart-cli step. It FAILS the pull request on a finding
 * (scripts/gitleaks-report.mjs). Upstream tags every release in git, and its
 * archives name the version without the `v`. Dependabot cannot see a URL in a
 * `run:`.
 */
export const GITLEAKS_WORKFLOW = '.github/workflows/ci.yml';
export const GITLEAKS_HOST = 'https://github.com/gitleaks/gitleaks/releases/download/';
export const GITLEAKS_UPSTREAM = 'https://github.com/gitleaks/gitleaks';
export const GITLEAKS_ARCHES = ['x64', 'arm64'];
/** Said beside the gitleaks row when it is behind: the three values move together. */
export const GITLEAKS_NOTE =
  "move GITLEAKS_VERSION and both GITLEAKS_SHA256_* in ci.yml's gitleaks install step together, each sum from the release's checksums file, once the release is three days old; a newer gitleaks can bring new rules, so read that pull request's own gitleaks run";

/**
 * The squawk the Migration locks workflow reads every migration with (workplan
 * 0165, 2026-11-21): a named release from its GitHub release page, the static
 * musl build for each architecture a runner here has, with a SHA-256 for each
 * set in the `env:` of its one install step, in the shape of the osv-scanner
 * step. It is report only and fails nothing (scripts/migration-locks-report.mjs).
 * Upstream tags every release in git. Dependabot cannot see a URL in a `run:`.
 */
export const SQUAWK_WORKFLOW = '.github/workflows/migration-locks.yml';
export const SQUAWK_HOST = 'https://github.com/sbdchd/squawk/releases/download/';
export const SQUAWK_UPSTREAM = 'https://github.com/sbdchd/squawk';
/** The architectures as squawk's release names its assets (`squawk-linux-musl-<arch>`). */
export const SQUAWK_ARCHES = ['x64', 'arm64'];
/** Said beside the squawk row when it is behind: the three values move together. */
export const SQUAWK_NOTE =
  "move SQUAWK_VERSION and both SQUAWK_SHA256_* in migration-locks.yml's install step together, each sum the one GitHub's release page shows for squawk-linux-musl-x64 and -arm64 and the sum of the downloaded bytes, once the release is three days old";

/**
 * The github/codeql-action CodeQL runs with (workplan 0178 T5, 2026-11-26):
 * codeql.yml's `init` and `analyze`, and the `upload-sarif` semgrep.yml and
 * security-scan.yml send their SARIF with, every copy at one commit, since one
 * release of the action both runs the analysis and takes its upload. Dependabot's
 * `github-actions` entry moves the action, and it reads no CodeQL bundle: the
 * bundle is the one that release ships (its `src/defaults.json`), since
 * codeql.yml names none (`tools:`). So the row names the bundle beside the
 * release, against upstream's git tags of the same major, and says when the
 * copies disagree.
 */
export const CODEQL_FILES = ['.github/workflows/codeql.yml', '.github/workflows/semgrep.yml', '.github/workflows/security-scan.yml'];
export const CODEQL_UPSTREAM = 'https://github.com/github/codeql-action';
/** The action's parts that a workflow here runs, in the order codeql.yml runs them. */
export const CODEQL_ACTIONS = ['github/codeql-action/init', 'github/codeql-action/analyze', 'github/codeql-action/upload-sarif'];
/** Said beside the CodeQL row when it is behind. */
export const CODEQL_NOTE =
  "Dependabot's github-actions entry proposes the move, every copy of github/codeql-action in one pull request, once the release is three days old; codeql.yml runs the CodeQL bundle that release ships, and a newer bundle can report more or fewer alerts with the same queries, so read codeql.yml's next run on main";

/** Every step of `workflow` that runs a part of github/codeql-action: the part, its commit and its release. */
export function codeqlPins(workflow) {
  return CODEQL_ACTIONS.flatMap((action) => stepsUsing(workflow, action).map((step) => ({ action, sha: step.sha, version: step.version })));
}

/**
 * The images actions in images.yml run, named in their inputs (workplan 0119,
 * 2026-11-01), each with the channel it ran before it was named: buildx starts
 * BuildKit from `buildx-stable-1` for the `docker-container` driver when no
 * `image=` driver option names one (buildx's own default, so no action.yml
 * says it). setup-qemu-action's binfmt, `latest` by default, had a row here
 * until 2026-12-06, when images.yml stopped emulating a platform and began to
 * build each on a runner of its own (a-platform-built-under-an-emulator).
 * Dependabot moves the actions and never an image in their inputs.
 * The row compares the pin's digest with the one the channel names today, as
 * the `latest` of a store is compared, because the channel is what says which
 * build upstream stands behind.
 */
export const ACTION_IMAGES_WORKFLOW = '.github/workflows/images.yml';
export const ACTION_IMAGES = [
  { action: 'docker/setup-buildx-action', input: 'driver-opts', option: 'image', repo: 'moby/buildkit', channel: 'buildx-stable-1' },
  // The SBOM generator BuildKit runs for build-push-action's `sbom:` (SBOM-1,
  // 2026-11-24): `stable-1` is BuildKit's default when no `generator=` names
  // one, so it is the channel the row compares with.
  { action: 'docker/build-push-action', input: 'sbom', option: 'generator', repo: 'docker/buildkit-syft-scanner', channel: 'stable-1' },
];
/** Said beside an action's image whose channel names another build. */
export const channelNote = (spec) =>
  `\`${spec.channel}\`, the channel ${spec.action} ran before its image was named, names another build: find the release tag that carries that digest, three days old, and move \`${spec.input}\` in images.yml, tag and digest, in a pull request whose build legs run it`;

/**
 * The Node.js release keyring the Windows payload's `node.exe` check reads
 * (workplan 0119 §2.5, 2026-11-01; #1780's review): `NODE_RELEASE_KEYS` in
 * scripts/package-appliance.mjs names the nodejs/release-keys commit, path and
 * git blob id of `scripts/node-release/release-keys.kbx`. A build notices only
 * a releaser the file does not hold. Upstream also retires keys and moves
 * expiry dates in it (twice in the ten days before the pin), and nothing else
 * would say so, so the row compares the file at upstream's newest commit with
 * the blob id recorded.
 */
export const NODE_RELEASE_KEYS_FILE = 'scripts/package-appliance.mjs';
/** Said beside the release keys row when upstream's file differs. */
export const NODE_RELEASE_KEYS_NOTE =
  "read what that commit changed, then take its gpg-only-active-keys/pubring.kbx into scripts/node-release/release-keys.kbx and move NODE_RELEASE_KEYS' commit and blob with it (docs/windows-appliance-runbook.md); a-runtime-only-its-own-host-vouched-for then checks the committed SHASUMS256.txt with it";

/** The identity provider's image line: its tag, and the index digest beside it (since 2026-12-23), which is not compared. */
const IMAGE_LINE = /^\s*image:\s*ghcr\.io\/zitadel\/zitadel:([^\s@]+)(?:@sha256:[0-9a-f]{64})?\s*$/gm;
const RELEASE = /^v(\d+)\.(\d+)\.(\d+)$/;

/** A release tag's three numbers, or null for anything else (a pre-release, a name). */
function numbersOf(tag) {
  const m = RELEASE.exec(tag);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Orders two release tags by their numbers, never by their text: v4.9.0 comes before v4.10.0. */
export function compareTags(a, b) {
  const x = numbersOf(a);
  const y = numbersOf(b);
  if (!x || !y) throw new Error(`not a release tag: ${!x ? a : b}`);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** The tag `managed.yml` runs, from its one `image:` line for the identity provider. */
export function readPin(compose) {
  const lines = [...compose.matchAll(IMAGE_LINE)];
  if (lines.length !== 1) {
    throw new Error(`${COMPOSE} names the identity provider's image ${lines.length} times, not once`);
  }
  const tag = lines[0][1];
  if (!numbersOf(tag)) throw new Error(`${COMPOSE} pins the identity provider at ${tag}, which is not a release tag`);
  return tag;
}

/** Every tag in `git ls-remote --tags --refs` output. */
export function tagsOf(lsRemote) {
  return lsRemote
    .split('\n')
    .map((line) => line.trim().split(/\s+/)[1] ?? '')
    .filter((ref) => ref.startsWith('refs/tags/'))
    .map((ref) => ref.slice('refs/tags/'.length));
}

/**
 * The newest release of `major`, from `git ls-remote --tags --refs` output. A
 * pre-release (`v4.20.0-rc.1`) and another major are not releases of it. None
 * at all is an error, never "current".
 */
export function newestRelease(major, lsRemote) {
  const releases = tagsOf(lsRemote).filter((tag) => numbersOf(tag)?.[0] === major);
  if (releases.length === 0) {
    throw new Error(`upstream lists no v${major} release, so the pin cannot be called current`);
  }
  return releases.sort(compareTags).at(-1);
}

/** The pin against the newest release of its major: current, behind, or ahead of every release. */
export function comparePin(pin, lsRemote) {
  const major = numbersOf(pin)?.[0];
  if (major === undefined) throw new Error(`not a release tag: ${pin}`);
  const newest = newestRelease(major, lsRemote);
  const order = compareTags(pin, newest);
  return { pin, newest, state: order === 0 ? 'current' : order < 0 ? 'behind' : 'ahead' };
}

/** The line `dump-idp.sh` prints too, so the dump and the issue agree on when it goes. */
const DUMP_GOES = "Delete the OTA dump once main's first scheduled E2E (managed) on the new pin is green.";

/** What the issue says: the two versions, the window, and the route an upgrade takes. */
export function issueBody({ pin, newest }) {
  return [
    `The identity provider runs **${pin}** (\`${COMPOSE}\`), and upstream's newest release of that major is **${newest}**.`,
    '',
    `Read the notes of every release after ${pin}, up to https://github.com/zitadel/zitadel/releases/tag/${newest}. A release that fixes a security issue in something this stack uses is applied within ${WINDOW_DAYS} days (workplan 0135 T7), by the route 0119 §3 item 2 sets:`,
    '',
    "1. Dump the OTA instance's `zitadel` database by hand first: `./deploy/compose/dump-idp.sh` in its checkout, which reads the dump back and writes the way back beside it. The gate's restore drill (`dump-idp.sh --drill`, since alpha.18) proves such a dump restores, but removes its own dump when the drill ends: the dump by hand is the way back.",
    '2. Its own pull request moves the pin, its tag and its index digest together, with the notes read.',
    "3. E2E (managed) on that branch applies it to the OTA instance, whose schema then moves one way.",
    '4. Live takes it from a release tag.',
    `5. ${DUMP_GOES} The dump holds the provider's accounts. On live, the copy before the update holds its dump, and the copy's own rules delete it.`,
    '',
    'This issue is kept by `.github/workflows/idp-pin-watch.yml`. It is updated while the two differ, and closed when the pin catches up.',
  ].join('\n');
}

// ------------------------------------------------------------- tags ------

/** A tag with every run of digits replaced, so tags of one scheme compare: `v1.25.2-p0` is `v#.#.#-p#`. */
const shapeOf = (tag) => tag.replace(/\d+/g, '#');
const partsOf = (tag) => (tag.match(/\d+/g) ?? []).map(Number);

/** Orders two tags of one shape by their numbers, never by their text. */
export function compareParts(a, b) {
  const x = partsOf(a);
  const y = partsOf(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * The newest of `tags` shaped like `pin` that keeps its first `keep` numbers:
 * its major by default, its 0.x line with 2. None is an error, never
 * "current": a tag list read wrong would otherwise close an issue.
 */
export function newestLike(pin, tags, keep = 1) {
  const shape = shapeOf(pin);
  if (!shape.includes('#')) throw new Error(`${pin} has no version number to compare`);
  const head = partsOf(pin).slice(0, keep);
  const alike = tags.filter(
    (tag) => shapeOf(tag) === shape && partsOf(tag).slice(0, keep).every((n, i) => n === head[i]),
  );
  if (alike.length === 0) throw new Error(`no tag shaped like ${pin} was listed, so it cannot be called current`);
  return alike.sort(compareParts).at(-1);
}

/** current, behind, or ahead of the newest listed. */
export function stateOf(pin, newest) {
  const order = compareParts(pin, newest);
  return order === 0 ? 'current' : order < 0 ? 'behind' : 'ahead';
}

// ----------------------------------------------------------- images ------

/** An image reference in its three parts: `axllent/mailpit:v1.34.0@sha256:…`. */
export function parseRef(ref) {
  const at = ref.indexOf('@');
  const digest = at >= 0 ? ref.slice(at + 1) : '';
  const named = at >= 0 ? ref.slice(0, at) : ref;
  const colon = named.lastIndexOf(':');
  const tagged = colon > named.lastIndexOf('/');
  return { ref, repo: tagged ? named.slice(0, colon) : named, tag: tagged ? named.slice(colon + 1) : '', digest };
}

/**
 * Every `image:` line of a compose file, with its line number, and a
 * `${VAR:-default}` read as its default: what the stack runs when `.env`
 * leaves the variable unset.
 */
export function readImages(text) {
  const images = [];
  text.split('\n').forEach((line, i) => {
    const m = /^\s*image:\s*["']?([^\s"'#]+)["']?\s*(?:#.*)?$/.exec(line);
    if (!m) return;
    images.push({ line: i + 1, ...parseRef(m[1].replace(/\$\{[A-Za-z0-9_]+:-([^}]*)\}/g, '$1')) });
  });
  return images;
}

/**
 * The outside image a Dockerfile builds on: its one FROM, as a reference.
 * A Dockerfile built beside a compose file builds on one image, so a second
 * FROM, or one without a tag and a digest, is an error rather than a guess.
 */
export function dockerfileBase(text) {
  const froms = [...text.matchAll(/^FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+\S+)?\s*$/gim)].map((m) => m[1]);
  if (froms.length !== 1) throw new Error(`a Dockerfile built beside a compose file has one FROM; this one has ${froms.length}`);
  const base = parseRef(froms[0]);
  if (!base.tag || !/^sha256:[0-9a-f]{64}$/.test(base.digest)) throw new Error(`FROM ${froms[0]} carries no tag and digest`);
  return base;
}

/**
 * The tag a compose file gives an image it builds (2026-10-26): the base's tag
 * and the first twelve hex digits of the SHA-256 of the Dockerfile's
 * instruction lines, each with its newline, comments and blank lines left out:
 * `18.6-alpine-0123456789ab`. `up` builds such an image only when the machine
 * has none of that name (nothing here asks it to build one it has: no `up
 * --build`, no bare `build`), so a name that did not change when the Dockerfile
 * did would keep the old build running for good, and nothing would say so. The
 * shell gives the same digits:
 *   grep -Ev '^[[:space:]]*(#|$)' <Dockerfile> | sha256sum | cut -c1-12
 */
export function builtTag(text) {
  const instructions = text.split('\n').filter((line) => !/^\s*(#|$)/.test(line));
  const digits = createHash('sha256').update(instructions.map((line) => `${line}\n`).join('')).digest('hex').slice(0, 12);
  return `${dockerfileBase(text).tag}-${digits}`;
}

/**
 * A compose file's image that is built here, not pulled (2026-10-26):
 * `localhost/<name>:<tag>`, a name no registry serves, built by compose from
 * `<name>/Dockerfile` beside the file. Its pins are that Dockerfile's FROM.
 * Null for an image a registry serves; an error when the Dockerfile is not
 * there, since nothing could then say what the image is.
 */
export function builtImage(repo, file, image) {
  if (!image.repo.startsWith('localhost/')) return null;
  const name = image.repo.slice('localhost/'.length);
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) throw new Error(`${file} runs ${image.ref}, which names no directory a Dockerfile could be in`);
  const context = `${dirname(file)}/${name}`;
  const text = repo.read(`${context}/Dockerfile`);
  if (text === null) throw new Error(`${file} runs ${image.ref}, built from ${context}/Dockerfile, which is not in this checkout`);
  return { context, dockerfile: `${context}/Dockerfile`, base: dockerfileBase(text), tag: builtTag(text) };
}

/** Where an image's tag list is: ghcr, or Docker Hub (with `library/` for an official image). */
export function registryOf(repo) {
  const [first, ...rest] = repo.split('/');
  if (first === 'ghcr.io') return { host: 'ghcr.io', name: rest.join('/') };
  if (rest.length > 0 && /[.:]/.test(first) && first !== 'docker.io') {
    throw new Error(`${repo} is on ${first}, whose tag list this watch does not read`);
  }
  const name = first === 'docker.io' ? rest.join('/') : repo;
  return { host: 'registry-1.docker.io', name: name.includes('/') ? name : `library/${name}` };
}

async function registryToken(net, host, name) {
  const url =
    host === 'ghcr.io'
      ? `https://ghcr.io/token?scope=repository:${name}:pull&service=ghcr.io`
      : `https://auth.docker.io/token?service=registry.docker.io&scope=repository:${name}:pull`;
  const token = (await net.json(url))?.token;
  if (!token) throw new Error(`${host} gave no pull token for ${name}`);
  return token;
}

/**
 * An image's tags, from the registry's own list with an anonymous pull token.
 * Docker Hub and ghcr return these repositories' lists whole in one page.
 * Trigger.dev's ghcr list is the one that is not whole, which is why its row
 * asks manifests instead.
 */
export async function registryTags(net, repo) {
  const { host, name } = registryOf(repo);
  const token = await registryToken(net, host, name);
  const listed = await net.json(`https://${host}/v2/${name}/tags/list?n=10000`, { Authorization: `Bearer ${token}` });
  if (!Array.isArray(listed?.tags) || listed.tags.length === 0) throw new Error(`${host} listed no tags for ${name}`);
  return listed.tags;
}

const INDEX_TYPES = 'application/vnd.oci.image.index.v1+json,application/vnd.docker.distribution.manifest.list.v2+json';
const MANIFEST_TYPES = 'application/vnd.oci.image.manifest.v1+json,application/vnd.docker.distribution.manifest.v2+json';

/**
 * The digest a tag names today: the registry's `Docker-Content-Digest` for the
 * tag's manifest, the index when there is one, which is the digest a compose
 * file pins. Asked with a HEAD, which Docker Hub does not count against its
 * anonymous pull limit, as it counts a GET, but does refuse with a 429 once an
 * address shared with others has used that limit up (seen 2026-10-24, with
 * `ratelimit-remaining: 0`). That throws in `net.digest`, and the row reads
 * as not read that week, as any other unreadable row does. Anything but a
 * sha256 is an error, never "current".
 */
export async function registryDigest(net, repo, tag) {
  const { host, name } = registryOf(repo);
  const token = await registryToken(net, host, name);
  const digest = await net.digest(`https://${host}/v2/${name}/manifests/${tag}`, {
    Authorization: `Bearer ${token}`,
    Accept: `${INDEX_TYPES},${MANIFEST_TYPES}`,
  });
  if (!/^sha256:[0-9a-f]{64}$/.test(digest ?? '')) throw new Error(`${host} named no digest for ${name}:${tag}`);
  return digest;
}

// -------------------------------------------------------- workflows ------

/** An action's name as a workflow's `uses:` gives it: no `@` and no space. */
const ACTION_NAME = /^[^@\s]+$/;

/**
 * A `uses:` line: its indentation, the action, the commit and the version its
 * comment names. The action is compared afterwards, not built into the
 * pattern (JS-04); an action's name holds no `@` and no space, so this finds
 * the lines `^(\s*(?:- )?)uses:\s*<action>@([0-9a-f]{40})(?:\s*#\s*(\S+))?`
 * found.
 */
const USES_LINE = /^(\s*(?:- )?)uses:\s*([^@\s]*)@([0-9a-f]{40})(?:\s*#\s*(\S+))?/;

/**
 * Every step of a workflow that uses `action`: its pinned commit, the version
 * its comment names, and its `with:` inputs. Read by indentation, since a bare
 * checkout has no YAML parser: the step's keys sit at the column of `uses:`,
 * and the step ends at the first line left of it.
 */
export function stepsUsing(workflow, action) {
  if (!ACTION_NAME.test(action)) throw new Error(`not an action's name: ${action}`);
  const lines = workflow.split('\n');
  // A key's column, with a list item's `- ` counted as indentation.
  const columnOf = (text) => text.replace(/^(\s*)- /, (_all, space) => `${space}  `).search(/\S/);
  const quiet = (text) => text.trim() === '' || text.trim().startsWith('#');
  const steps = [];
  lines.forEach((line, i) => {
    const m = USES_LINE.exec(line);
    if (!m || m[2] !== action || m[1].length < 2) return;
    const column = m[1].length;
    const opens = (text) => text.startsWith(`${' '.repeat(column - 2)}- `);
    let start = i;
    while (!opens(lines[start]) && start > 0 && (quiet(lines[start - 1]) || columnOf(lines[start - 1]) >= column)) start--;
    let end = i + 1;
    while (end < lines.length && !opens(lines[end]) && (quiet(lines[end]) || columnOf(lines[end]) >= column)) end++;
    const inputs = {};
    let inWith = false;
    for (const text of lines.slice(start, end)) {
      const key = quiet(text) ? null : /^\s*(?:- )?([A-Za-z0-9_-]+):\s*(.*)$/.exec(text);
      if (!key) continue;
      if (columnOf(text) === column) inWith = key[1] === 'with';
      else if (inWith && columnOf(text) > column) {
        inputs[key[1]] = key[2].replace(/\s+#.*$/, '').trim().replace(/^(['"])(.*)\1$/, '$2');
      }
    }
    steps.push({ sha: m[3], version: m[4] ?? '', with: inputs });
  });
  return steps;
}

/** The start of an environment variable's name `downloadStep` reads: capitals, digits and `_`. */
const ENV_PREFIX = /^[A-Z0-9_]+$/;

/**
 * An `env:` line: a name, then its value, quoted or not, then perhaps a
 * comment. The name's prefix is compared afterwards, not built into the
 * pattern (JS-04); a prefix of capitals, digits and `_` finds the lines
 * `^\s+(<prefix>[A-Z0-9_]+):\s*['"]?([^'"\s#]+)['"]?\s*(?:#.*)?$` found.
 */
const ENV_LINE = /^\s+([A-Z0-9_]+):\s*['"]?([^'"\s#]+)['"]?\s*(?:#.*)?$/;

/**
 * The one step of `workflow` whose code downloads from `host` (a pinned
 * download, workplan 0119, 2026-11-01): its first line's index, its code
 * lines (no blank line, no comment), the same with each `\\`-continued line
 * joined to the next, and the values its `env:` gives the names that start
 * with `prefix`. Read by indentation, as `stepsUsing` is: the step runs from
 * its `- ` opener to the next one at that column. Throws when no step, or more
 * than one, downloads from `host`.
 */
function downloadStep(workflow, host, prefix, tool) {
  const lines = workflow.split('\n');
  const isCode = (text) => text.trim() !== '' && !text.trim().startsWith('#');
  const urls = lines.flatMap((text, i) => (isCode(text) && text.includes(host) ? [i] : []));
  if (urls.length === 0) throw new Error(`no step downloads from ${host}`);
  // The step around the first download: up to its `- ` opener, down to the next one at that column.
  let start = urls[0];
  while (start > 0 && !/^\s*- (?:name|uses|run|id):/.test(lines[start])) start--;
  const indent = /^(\s*)- /.exec(lines[start])?.[1] ?? '';
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith(`${indent}- `) && !(isCode(lines[end]) && lines[end].search(/\S/) < indent.length)) end++;
  if (urls.some((i) => i >= end)) throw new Error(`more than one step downloads from ${host}; one installs ${tool}`);
  const code = lines.slice(start, end).filter(isCode);
  if (!ENV_PREFIX.test(prefix)) throw new Error(`not a prefix of an environment variable's name: ${prefix}`);
  const env = Object.fromEntries(
    code.flatMap((text) => {
      const m = ENV_LINE.exec(text);
      return m && m[1].startsWith(prefix) && m[1].length > prefix.length ? [[m[1], m[2]]] : [];
    }),
  );
  const logical = [];
  for (const text of code) {
    const last = logical.length - 1;
    if (last >= 0 && logical[last].endsWith('\\')) logical[last] = `${logical[last].slice(0, -1).trimEnd()} ${text.trim()}`;
    else logical.push(text.trim());
  }
  return { start, code, logical, env };
}

/**
 * The Atlas `migration-lint` installs, read from the one step of `workflow`
 * that downloads from ATLAS_HOST: `{ version, sha256: { amd64, arm64 }, line }`.
 * Throws for a step not of the shape it must have (workplan 0119,
 * 2026-11-01): a download whose name carries no `${ATLAS_VERSION}`, or says
 * `latest`; a fetch from anywhere but ATLAS_HOST, or into anything but the
 * file it hashes; a version that is not a release (`v1.3.6`); an architecture
 * with no 64-digit sum; a sum compared with anything but the pinned one in
 * `env:`; a file made executable (`chmod`, `install -m`) that is not the one
 * hashed, or before a `sha256sum` has read it with an `exit 1` between; or no
 * check that the binary calls itself the release named. This reads the
 * step's TEXT, so it cannot see whether a mismatch really stops it: the guard
 * also runs the step's `run:` under bash for that. The Atlas row reads its
 * version with this.
 */
export function atlasPin(workflow) {
  const { start, code, logical, env } = downloadStep(workflow, ATLAS_HOST, 'ATLAS_', 'Atlas');
  const version = env.ATLAS_VERSION;
  if (!/^v\d+\.\d+\.\d+$/.test(version ?? '')) {
    throw new Error(`the Atlas step names no release in ATLAS_VERSION (${version ?? 'unset'}); a release is v<major>.<minor>.<patch>`);
  }
  for (const text of code.filter((t) => t.includes(ATLAS_HOST))) {
    if (/latest/i.test(text) || !/-\$\{ATLAS_VERSION\}["']?\s*$/.test(text)) {
      throw new Error(`the Atlas step downloads a name with no version: ${text.trim()} (it must end in -\${ATLAS_VERSION})`);
    }
  }
  const sha256 = {};
  for (const arch of ATLAS_ARCHES) {
    const sum = env[`ATLAS_SHA256_${arch.toUpperCase()}`];
    if (!/^[0-9a-f]{64}$/.test(sum ?? '')) throw new Error(`the Atlas step pins no sha256 for linux/${arch} (ATLAS_SHA256_${arch.toUpperCase()})`);
    sha256[arch] = sum;
  }
  if (sha256.amd64 === sha256.arm64) throw new Error('the Atlas step pins one sha256 for two architectures');
  // Every fetch is the release from ATLAS_HOST, into the file the loop hashes;
  // the sum it is compared with is the pinned one; and what is made
  // executable is that same file, for the native architecture.
  for (const text of code) {
    for (const [url] of text.matchAll(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`]+/gi)) {
      if (!url.startsWith(ATLAS_HOST)) throw new Error(`the Atlas step fetches from somewhere other than ${ATLAS_HOST}: ${url}`);
    }
  }
  const hashed = '"$RUNNER_TEMP/atlas-$ATLAS_VERSION-linux-$arch"';
  const native = hashed.replace('$arch', '$native');
  const has = (statement) => logical.some((text) => text === statement || text.startsWith(`${statement};`));
  if (!has(`download=${hashed}`)) throw new Error(`the Atlas step does not download each architecture to download=${hashed}`);
  for (const text of logical.filter((t) => /\b(?:curl|wget)\b/.test(t))) {
    if (!text.includes(ATLAS_HOST) || !/\s-o "\$download"\s/.test(text)) {
      throw new Error(`the Atlas step fetches something that is not the release into "$download": ${text}`);
    }
  }
  for (const text of logical.filter((t) => /\bsha256sum\b/.test(t))) {
    if (text !== 'seen="$(sha256sum "$download")"') throw new Error(`the Atlas step hashes something other than "$download": ${text}`);
  }
  const pins = [...code.join('\n').matchAll(/\bpinned=([^\s;]*)/g)].map((m) => m[1]);
  const fromEnv = ATLAS_ARCHES.map((arch) => `"$ATLAS_SHA256_${arch.toUpperCase()}"`);
  if (pins.some((value) => !fromEnv.includes(value)) || !fromEnv.every((value) => pins.includes(value))) {
    throw new Error(`the Atlas step's pinned sum is not only ${fromEnv.join(' or ')}: pinned=${pins.join(', pinned=') || 'nothing'}`);
  }
  if (!has('if [ "$seen" = "$pinned" ]; then')) throw new Error('the Atlas step never compares the sum it read ("$seen") with the pinned one ("$pinned")');
  for (const text of logical.filter((t) => /\bchmod\b|\binstall\s+-m\b/.test(t))) {
    const made = /\bchmod\s+\S+\s+(\S+)/.exec(text)?.[1] ?? /\binstall\s+-m\s+\S+\s+(\S+)/.exec(text)?.[1];
    if (made !== native) throw new Error(`the Atlas step makes executable something other than the file it hashed, ${native}: ${text}`);
  }
  const first = (re) => code.findIndex((text) => re.test(text));
  const read = first(/\bsha256sum\b/);
  const runnable = first(/\bchmod\b|\binstall\s+-m\b/);
  if (read < 0) throw new Error('the Atlas step never reads a sha256 of what it downloads');
  if (runnable < 0) throw new Error('the Atlas step makes nothing executable, so it cannot be what installs Atlas');
  if (!(read < runnable && code.slice(read, runnable).some((text) => /\bexit 1\b/.test(text)))) {
    throw new Error('the Atlas step makes its download executable before its sha256 is read and a mismatch has stopped it');
  }
  if (!code.some((text) => text.includes('atlas community version $ATLAS_VERSION'))) {
    throw new Error('the Atlas step never checks that what it installed calls itself the release named');
  }
  return { version, sha256, line: start + 1 };
}

/**
 * The stalwart-cli a workflow installs, read from its one step that downloads
 * from STALWART_CLI_HOST: `{ version, sha256: { amd64, arm64 }, line }`
 * (workplan 0119, 2026-11-01). Throws for a step not of the shape it must
 * have: an installer piped to a shell, or anything from `releases/latest`; a
 * fetch from anywhere but STALWART_CLI_HOST, of a name without
 * `${STALWART_CLI_VERSION}`, or into anything but the file it hashes; a
 * version that is not a release (`v1.0.14`); an architecture with no 64-digit
 * sum, or one sum for both; a sum compared with anything but the pinned one in
 * `env:`; an archive unpacked that is not the native one hashed, or a file
 * made executable (`chmod`, `install -m`) that is not the binary unpacked from
 * it; anything unpacked or made executable before a `sha256sum` has read the
 * downloads with an `exit 1` between; or no check that the binary calls itself
 * the release named. Text only, like `atlasPin`: the guard also runs the
 * step's `run:` under bash. The stalwart-cli row reads its version with this.
 */
export function stalwartCliPin(workflow) {
  // An installer piped to a shell, or `releases/latest`, anywhere in the file: what this replaced.
  for (const text of workflow.split('\n').filter((line) => !/^\s*#/.test(line))) {
    if (/stalwartlabs\/cli\/releases\/latest\b|stalwart-cli-installer/.test(text)) {
      throw new Error(`stalwart-cli is installed from its newest release or by its installer, not a named release checked by its sha256: ${text.trim()}`);
    }
  }
  const { start, code, logical, env } = downloadStep(workflow, STALWART_CLI_HOST, 'STALWART_CLI_', 'stalwart-cli');
  const version = env.STALWART_CLI_VERSION;
  if (!/^v\d+\.\d+\.\d+$/.test(version ?? '')) {
    throw new Error(`the stalwart-cli step names no release in STALWART_CLI_VERSION (${version ?? 'unset'}); a release is v<major>.<minor>.<patch>`);
  }
  const sha256 = {};
  for (const [name, arch] of Object.entries(STALWART_CLI_ARCHES)) {
    const sum = env[`STALWART_CLI_SHA256_${name}`];
    if (!/^[0-9a-f]{64}$/.test(sum ?? '')) throw new Error(`the stalwart-cli step pins no sha256 for linux/${arch} (STALWART_CLI_SHA256_${name})`);
    sha256[name.toLowerCase()] = sum;
  }
  if (sha256.amd64 === sha256.arm64) throw new Error('the stalwart-cli step pins one sha256 for two architectures');
  for (const text of logical) {
    if (/\|\s*(?:sudo\s+)?(?:ba|da|z)?sh\b/.test(text)) throw new Error(`the stalwart-cli step pipes something to a shell: ${text}`);
    for (const [url] of text.matchAll(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`]+/gi)) {
      if (!url.startsWith(STALWART_CLI_HOST)) throw new Error(`the stalwart-cli step fetches from somewhere other than ${STALWART_CLI_HOST}: ${url}`);
      if (!url.startsWith(`${STALWART_CLI_HOST}\${STALWART_CLI_VERSION}/`)) {
        throw new Error(`the stalwart-cli step downloads a name with no version: ${url} (it must be under ${STALWART_CLI_HOST}\${STALWART_CLI_VERSION}/)`);
      }
    }
  }
  const archive = (arch) => `"$RUNNER_TEMP/stalwart-cli-$STALWART_CLI_VERSION-$${arch}-unknown-linux-gnu.tar.xz"`;
  const has = (statement) => logical.some((text) => text === statement || text.startsWith(`${statement};`));
  if (!has(`download=${archive('arch')}`)) throw new Error(`the stalwart-cli step does not download each architecture to download=${archive('arch')}`);
  for (const text of logical.filter((t) => /\b(?:curl|wget)\b/.test(t))) {
    if (!text.includes(STALWART_CLI_HOST) || !/\s-o "\$download"\s/.test(text)) {
      throw new Error(`the stalwart-cli step fetches something that is not the release into "$download": ${text}`);
    }
  }
  for (const text of logical.filter((t) => /\bsha256sum\b/.test(t))) {
    if (text !== 'seen="$(sha256sum "$download")"') throw new Error(`the stalwart-cli step hashes something other than "$download": ${text}`);
  }
  const pins = [...code.join('\n').matchAll(/\bpinned=([^\s;]*)/g)].map((m) => m[1]);
  const fromEnv = Object.keys(STALWART_CLI_ARCHES).map((name) => `"$STALWART_CLI_SHA256_${name}"`);
  if (pins.some((value) => !fromEnv.includes(value)) || !fromEnv.every((value) => pins.includes(value))) {
    throw new Error(`the stalwart-cli step's pinned sum is not only ${fromEnv.join(' or ')}: pinned=${pins.join(', pinned=') || 'nothing'}`);
  }
  if (!has('if [ "$seen" = "$pinned" ]; then')) throw new Error('the stalwart-cli step never compares the sum it read ("$seen") with the pinned one ("$pinned")');
  // `tar` as a command: the archive's own name ends in `.tar.xz`.
  const TAR = /(?:^|[;&|(]\s*)tar\s/;
  for (const text of logical.filter((t) => TAR.test(t.trim()))) {
    if (!text.startsWith(`tar -xJf ${archive('native')} `)) throw new Error(`the stalwart-cli step unpacks something other than the archive it hashed, ${archive('native')}: ${text}`);
  }
  for (const text of logical.filter((t) => /\bchmod\b|\binstall\s+-m\b/.test(t))) {
    const made = /\bchmod\s+\S+\s+(\S+)/.exec(text)?.[1] ?? /\binstall\s+-m\s+\S+\s+(\S+)/.exec(text)?.[1];
    if (made !== '"$unpacked/stalwart-cli"') throw new Error(`the stalwart-cli step makes executable something other than the binary it unpacked from the archive it hashed: ${text}`);
  }
  const first = (re) => code.findIndex((text) => re.test(text));
  const read = first(/\bsha256sum\b/);
  const unpacked = code.findIndex((text) => TAR.test(text.trim()) || /\bchmod\b|\binstall\s+-m\b/.test(text));
  if (read < 0) throw new Error('the stalwart-cli step never reads a sha256 of what it downloads');
  if (unpacked < 0) throw new Error('the stalwart-cli step unpacks nothing, so it cannot be what installs stalwart-cli');
  if (!(read < unpacked && code.slice(read, unpacked).some((text) => /\bexit 1\b/.test(text)))) {
    throw new Error('the stalwart-cli step unpacks or makes executable its download before its sha256 is read and a mismatch has stopped it');
  }
  if (!code.some((text) => text.includes('"stalwart-cli ${STALWART_CLI_VERSION#v}"'))) {
    throw new Error('the stalwart-cli step never checks that what it installed calls itself the release named');
  }
  return { version, sha256, line: start + 1 };
}

/**
 * The text of one job of `workflow`, from its `  <job>:` line to the next job.
 * Throws when the workflow has no such job.
 */
function jobText(workflow, job) {
  const lines = workflow.split('\n');
  const start = lines.findIndex((text) => text === `  ${job}:` || text.startsWith(`  ${job}: `));
  if (start < 0) throw new Error(`the workflow has no job ${job}`);
  let end = start + 1;
  while (end < lines.length && !/^ {2}[A-Za-z0-9_-]+:/.test(lines[end]) && !/^\S/.test(lines[end])) end++;
  return lines.slice(start, end).join('\n');
}

/**
 * The Trivy a job of TRIVY_WORKFLOW installs, read from its one step that
 * downloads from TRIVY_HOST: `{ version, sha256: { amd64, arm64 }, line }`
 * (workplan 0146, 2026-11-04). Throws for a step not of the shape it must
 * have, as `stalwartCliPin` does: anything from `get.trivy.dev` or by an
 * install script; a fetch from anywhere but TRIVY_HOST, of a name without
 * `${INSTALL_TRIVY_VERSION}`, or into anything but the file it hashes; a
 * version that is not a release (`v0.76.1`); an architecture with no 64-digit
 * sum, or one sum for both; a sum compared with anything but the pinned one;
 * an archive unpacked that is not the native one hashed, or a file made
 * executable that is not the binary unpacked from it; anything unpacked or
 * made executable before a `sha256sum` has read the downloads with an
 * `exit 1` between; or no check that the binary calls itself the release.
 * And for the job around it: a trivy-action step that does not skip
 * setup-trivy, names another `version:`, or comes before the install step.
 * Text only: the guard also runs the step's `run:` under bash. The Trivy row
 * reads its version with this.
 */
export function trivyPin(workflow, job) {
  const text = jobText(workflow, job);
  const lineOffset = workflow.split('\n').indexOf(text.split('\n')[0]);
  for (const line of text.split('\n').filter((l) => !/^\s*#/.test(l))) {
    if (/get\.trivy\.dev|contrib\/install\.sh/.test(line)) {
      throw new Error(`job ${job} installs Trivy from get.trivy.dev or by its install script, not a named release checked by its sha256: ${line.trim()}`);
    }
  }
  const { start, code, logical, env } = downloadStep(text, TRIVY_HOST, 'INSTALL_TRIVY_', 'Trivy');
  const version = env.INSTALL_TRIVY_VERSION;
  if (!/^v\d+\.\d+\.\d+$/.test(version ?? '')) {
    throw new Error(`job ${job}'s Trivy step names no release in INSTALL_TRIVY_VERSION (${version ?? 'unset'}); a release is v<major>.<minor>.<patch>`);
  }
  const sha256 = {};
  for (const [name, arch] of Object.entries(TRIVY_ARCHES)) {
    const sum = env[`INSTALL_TRIVY_SHA256_${name}`];
    if (!/^[0-9a-f]{64}$/.test(sum ?? '')) throw new Error(`job ${job}'s Trivy step pins no sha256 for Linux-${arch} (INSTALL_TRIVY_SHA256_${name})`);
    sha256[name.toLowerCase()] = sum;
  }
  if (sha256.amd64 === sha256.arm64) throw new Error(`job ${job}'s Trivy step pins one sha256 for two architectures`);
  for (const line of logical) {
    if (/\|\s*(?:sudo\s+)?(?:ba|da|z)?sh\b/.test(line)) throw new Error(`job ${job}'s Trivy step pipes something to a shell: ${line}`);
    for (const [url] of line.matchAll(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`]+/gi)) {
      if (!url.startsWith(TRIVY_HOST)) throw new Error(`job ${job}'s Trivy step fetches from somewhere other than ${TRIVY_HOST}: ${url}`);
      if (!url.startsWith(`${TRIVY_HOST}\${INSTALL_TRIVY_VERSION}/`)) {
        throw new Error(`job ${job}'s Trivy step downloads a name with no version: ${url} (it must be under ${TRIVY_HOST}\${INSTALL_TRIVY_VERSION}/)`);
      }
    }
  }
  const archive = (arch) => `"$RUNNER_TEMP/trivy_\${INSTALL_TRIVY_VERSION#v}_Linux-$${arch}.tar.gz"`;
  const has = (statement) => logical.some((line) => line === statement || line.startsWith(`${statement};`));
  if (!has(`download=${archive('arch')}`)) throw new Error(`job ${job}'s Trivy step does not download each architecture to download=${archive('arch')}`);
  for (const line of logical.filter((t) => /\b(?:curl|wget)\b/.test(t))) {
    if (!line.includes(TRIVY_HOST) || !/\s-o "\$download"\s/.test(line)) {
      throw new Error(`job ${job}'s Trivy step fetches something that is not the release into "$download": ${line}`);
    }
  }
  for (const line of logical.filter((t) => /\bsha256sum\b/.test(t))) {
    if (line !== 'seen="$(sha256sum "$download")"') throw new Error(`job ${job}'s Trivy step hashes something other than "$download": ${line}`);
  }
  const pins = [...code.join('\n').matchAll(/\bpinned=([^\s;]*)/g)].map((m) => m[1]);
  const fromEnv = Object.keys(TRIVY_ARCHES).map((name) => `"$INSTALL_TRIVY_SHA256_${name}"`);
  if (pins.some((value) => !fromEnv.includes(value)) || !fromEnv.every((value) => pins.includes(value))) {
    throw new Error(`job ${job}'s Trivy step's pinned sum is not only ${fromEnv.join(' or ')}: pinned=${pins.join(', pinned=') || 'nothing'}`);
  }
  if (!has('if [ "$seen" = "$pinned" ]; then')) throw new Error(`job ${job}'s Trivy step never compares the sum it read ("$seen") with the pinned one ("$pinned")`);
  const TAR = /(?:^|[;&|(]\s*)tar\s/;
  for (const line of logical.filter((t) => TAR.test(t.trim()))) {
    if (!line.startsWith(`tar -xzf ${archive('native')} `)) throw new Error(`job ${job}'s Trivy step unpacks something other than the archive it hashed, ${archive('native')}: ${line}`);
  }
  for (const line of logical.filter((t) => /\bchmod\b|\binstall\s+-m\b/.test(t))) {
    const made = /\bchmod\s+\S+\s+(\S+)/.exec(line)?.[1] ?? /\binstall\s+-m\s+\S+\s+(\S+)/.exec(line)?.[1];
    if (made !== '"$unpacked/trivy"') throw new Error(`job ${job}'s Trivy step makes executable something other than the binary it unpacked from the archive it hashed: ${line}`);
  }
  const first = (re) => code.findIndex((line) => re.test(line));
  const read = first(/\bsha256sum\b/);
  const unpacked = code.findIndex((line) => TAR.test(line.trim()) || /\bchmod\b|\binstall\s+-m\b/.test(line));
  if (read < 0) throw new Error(`job ${job}'s Trivy step never reads a sha256 of what it downloads`);
  if (unpacked < 0) throw new Error(`job ${job}'s Trivy step unpacks nothing, so it cannot be what installs Trivy`);
  if (!(read < unpacked && code.slice(read, unpacked).some((line) => /\bexit 1\b/.test(line)))) {
    throw new Error(`job ${job}'s Trivy step unpacks or makes executable its download before its sha256 is read and a mismatch has stopped it`);
  }
  if (!code.some((line) => line.includes('"Version: ${INSTALL_TRIVY_VERSION#v}"'))) {
    throw new Error(`job ${job}'s Trivy step never checks that what it installed calls itself the release named`);
  }
  // The job's Trivy runs that binary: every trivy-action step after the
  // install, skipping setup-trivy, and naming the same release.
  const actions = stepsUsing(text, 'aquasecurity/trivy-action');
  if (actions.length === 0) throw new Error(`job ${job} installs Trivy and runs no trivy-action`);
  const lines = text.split('\n');
  const opened = lines.flatMap((line, i) => (/^\s*uses:\s*aquasecurity\/trivy-action@/.test(line.replace(/^(\s*)- /, '$1')) ? [i] : []));
  if (opened.some((i) => i < start)) throw new Error(`job ${job} runs trivy-action before the step that installs Trivy`);
  for (const step of actions) {
    if (step.with['skip-setup-trivy'] !== 'true') {
      throw new Error(`job ${job} runs trivy-action without skip-setup-trivy: true, so setup-trivy installs its own Trivy from get.trivy.dev`);
    }
    if (step.with.version !== version) throw new Error(`job ${job} runs trivy-action with version: ${step.with.version || 'none'}, and installs ${version}`);
  }
  return { version, sha256, line: lineOffset + start + 1 };
}

/**
 * The osv-scanner OSV_SCANNER_WORKFLOW installs, read from its one step that
 * downloads from OSV_SCANNER_HOST: `{ version, sha256: { amd64, arm64 }, line }`
 * (workplan 0163 T2, 2026-11-20). Throws for a step not of the shape it must
 * have, as `atlasPin` does: a fetch from anywhere but OSV_SCANNER_HOST, of a
 * name not under `${OSV_SCANNER_VERSION}/`, or into anything but the file it
 * hashes; a version that is not a release (`v2.7.1`); an architecture with no
 * 64-digit sum, or one sum for both; a sum compared with anything but the
 * pinned one in `env:`; a file made executable that is not the native one
 * hashed, or before a `sha256sum` has read the downloads with an `exit 1`
 * between; or no check that the binary calls itself the release named. Text
 * only: the guard also runs the step's `run:` under bash. The osv-scanner row
 * reads its version with this.
 */
export function osvScannerPin(workflow) {
  const { start, code, logical, env } = downloadStep(workflow, OSV_SCANNER_HOST, 'OSV_SCANNER_', 'osv-scanner');
  const version = env.OSV_SCANNER_VERSION;
  if (!/^v\d+\.\d+\.\d+$/.test(version ?? '')) {
    throw new Error(`the osv-scanner step names no release in OSV_SCANNER_VERSION (${version ?? 'unset'}); a release is v<major>.<minor>.<patch>`);
  }
  const sha256 = {};
  for (const arch of OSV_SCANNER_ARCHES) {
    const sum = env[`OSV_SCANNER_SHA256_${arch.toUpperCase()}`];
    if (!/^[0-9a-f]{64}$/.test(sum ?? '')) throw new Error(`the osv-scanner step pins no sha256 for linux/${arch} (OSV_SCANNER_SHA256_${arch.toUpperCase()})`);
    sha256[arch] = sum;
  }
  if (sha256.amd64 === sha256.arm64) throw new Error('the osv-scanner step pins one sha256 for two architectures');
  // Every fetch is the release from OSV_SCANNER_HOST, by a name under the
  // version, into the file the loop hashes; the sum it is compared with is the
  // pinned one; and what is made executable is that same file, for the native
  // architecture.
  for (const text of logical) {
    if (/\|\s*(?:sudo\s+)?(?:ba|da|z)?sh\b/.test(text)) throw new Error(`the osv-scanner step pipes something to a shell: ${text}`);
    for (const [url] of text.matchAll(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`]+/gi)) {
      if (!url.startsWith(OSV_SCANNER_HOST)) throw new Error(`the osv-scanner step fetches from somewhere other than ${OSV_SCANNER_HOST}: ${url}`);
      if (/latest/i.test(url) || !url.startsWith(`${OSV_SCANNER_HOST}\${OSV_SCANNER_VERSION}/`)) {
        throw new Error(`the osv-scanner step downloads a name with no version: ${url} (it must be under ${OSV_SCANNER_HOST}\${OSV_SCANNER_VERSION}/)`);
      }
    }
  }
  // Under names of its own (`binary`, `sum`, `expected`), not the Atlas and
  // Trivy steps' `download`, `seen` and `pinned`: the guard's mutations of the
  // Trivy step in the same file read its first copy of each statement.
  const hashed = '"$RUNNER_TEMP/osv-scanner-$OSV_SCANNER_VERSION-linux-$arch"';
  const native = hashed.replace('$arch', '$native');
  const has = (statement) => logical.some((text) => text === statement || text.startsWith(`${statement};`));
  if (!has(`binary=${hashed}`)) throw new Error(`the osv-scanner step does not download each architecture to binary=${hashed}`);
  for (const text of logical.filter((t) => /\b(?:curl|wget)\b/.test(t))) {
    if (!text.includes(OSV_SCANNER_HOST) || !/\s-o "\$binary"\s/.test(text)) {
      throw new Error(`the osv-scanner step fetches something that is not the release into "$binary": ${text}`);
    }
  }
  for (const text of logical.filter((t) => /\bsha256sum\b/.test(t))) {
    if (text !== 'sum="$(sha256sum "$binary")"') throw new Error(`the osv-scanner step hashes something other than "$binary": ${text}`);
  }
  const pins = [...code.join('\n').matchAll(/\bexpected=([^\s;]*)/g)].map((m) => m[1]);
  const fromEnv = OSV_SCANNER_ARCHES.map((arch) => `"$OSV_SCANNER_SHA256_${arch.toUpperCase()}"`);
  if (pins.some((value) => !fromEnv.includes(value)) || !fromEnv.every((value) => pins.includes(value))) {
    throw new Error(`the osv-scanner step's expected sum is not only ${fromEnv.join(' or ')}: expected=${pins.join(', expected=') || 'nothing'}`);
  }
  if (!has('if [ "$sum" = "$expected" ]; then')) throw new Error('the osv-scanner step never compares the sum it read ("$sum") with the pinned one ("$expected")');
  for (const text of logical.filter((t) => /\bchmod\b|\binstall\s+-m\b/.test(t))) {
    const made = /\bchmod\s+\S+\s+(\S+)/.exec(text)?.[1] ?? /\binstall\s+-m\s+\S+\s+(\S+)/.exec(text)?.[1];
    if (made !== native) throw new Error(`the osv-scanner step makes executable something other than the file it hashed, ${native}: ${text}`);
  }
  const first = (re) => code.findIndex((text) => re.test(text));
  const read = first(/\bsha256sum\b/);
  const runnable = first(/\bchmod\b|\binstall\s+-m\b/);
  if (read < 0) throw new Error('the osv-scanner step never reads a sha256 of what it downloads');
  if (runnable < 0) throw new Error('the osv-scanner step makes nothing executable, so it cannot be what installs osv-scanner');
  if (!(read < runnable && code.slice(read, runnable).some((text) => /\bexit 1\b/.test(text)))) {
    throw new Error('the osv-scanner step makes its download executable before its sha256 is read and a mismatch has stopped it');
  }
  if (!code.some((text) => text.includes('"osv-scanner version: ${OSV_SCANNER_VERSION#v}"'))) {
    throw new Error('the osv-scanner step never checks that what it installed calls itself the release named');
  }
  return { version, sha256, line: start + 1 };
}

/**
 * The gitleaks GITLEAKS_WORKFLOW installs, read from its one step that
 * downloads from GITLEAKS_HOST: `{ version, sha256: { x64, arm64 }, line }`
 * (workplan 0163 T6, 2026-11-21). Throws for a step not of the shape it must
 * have, as `stalwartCliPin` does: a fetch from anywhere but GITLEAKS_HOST, of
 * a name not under `${GITLEAKS_VERSION}/`, or into anything but the archive it
 * hashes; anything piped to a shell; a version that is not a release
 * (`v8.30.1`); an architecture with no 64-digit sum, or one sum for both; a
 * sum compared with anything but the pinned one in `env:`; an archive
 * unpacked that is not the native one hashed, or anything unpacked before a
 * `sha256sum` has read the downloads with an `exit 1` between; anything made
 * executable by the step itself; or no check that the binary calls itself the
 * release named. Under names of its own (`archive`, `got`, `pin`), not the
 * Atlas and stalwart-cli steps' `download`, `seen` and `pinned` in the same
 * file. Text only: the guard also runs the step's `run:` under bash. The
 * gitleaks row reads its version with this.
 */
export function gitleaksPin(workflow) {
  const { start, code, logical, env } = downloadStep(workflow, GITLEAKS_HOST, 'GITLEAKS_', 'gitleaks');
  const version = env.GITLEAKS_VERSION;
  if (!/^v\d+\.\d+\.\d+$/.test(version ?? '')) {
    throw new Error(`the gitleaks step names no release in GITLEAKS_VERSION (${version ?? 'unset'}); a release is v<major>.<minor>.<patch>`);
  }
  const sha256 = {};
  for (const arch of GITLEAKS_ARCHES) {
    const sum = env[`GITLEAKS_SHA256_${arch.toUpperCase()}`];
    if (!/^[0-9a-f]{64}$/.test(sum ?? '')) throw new Error(`the gitleaks step pins no sha256 for linux/${arch} (GITLEAKS_SHA256_${arch.toUpperCase()})`);
    sha256[arch] = sum;
  }
  if (sha256.x64 === sha256.arm64) throw new Error('the gitleaks step pins one sha256 for two architectures');
  for (const text of logical) {
    if (/\|\s*(?:sudo\s+)?(?:ba|da|z)?sh\b/.test(text)) throw new Error(`the gitleaks step pipes something to a shell: ${text}`);
    for (const [url] of text.matchAll(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`]+/gi)) {
      if (!url.startsWith(GITLEAKS_HOST)) throw new Error(`the gitleaks step fetches from somewhere other than ${GITLEAKS_HOST}: ${url}`);
      if (/latest/i.test(url) || !url.startsWith(`${GITLEAKS_HOST}\${GITLEAKS_VERSION}/`)) {
        throw new Error(`the gitleaks step downloads a name with no version: ${url} (it must be under ${GITLEAKS_HOST}\${GITLEAKS_VERSION}/)`);
      }
    }
  }
  const archive = (arch) => `"$RUNNER_TEMP/gitleaks-$GITLEAKS_VERSION-linux-$${arch}.tar.gz"`;
  const has = (statement) => logical.some((text) => text === statement || text.startsWith(`${statement};`));
  if (!has(`archive=${archive('arch')}`)) throw new Error(`the gitleaks step does not download each architecture to archive=${archive('arch')}`);
  for (const text of logical.filter((t) => /\b(?:curl|wget)\b/.test(t))) {
    if (!text.includes(GITLEAKS_HOST) || !/\s-o "\$archive"\s/.test(text)) {
      throw new Error(`the gitleaks step fetches something that is not the release into "$archive": ${text}`);
    }
  }
  for (const text of logical.filter((t) => /\bsha256sum\b/.test(t))) {
    if (text !== 'got="$(sha256sum "$archive")"') throw new Error(`the gitleaks step hashes something other than "$archive": ${text}`);
  }
  const pins = [...code.join('\n').matchAll(/\bpin=([^\s;]*)/g)].map((m) => m[1]);
  const fromEnv = GITLEAKS_ARCHES.map((arch) => `"$GITLEAKS_SHA256_${arch.toUpperCase()}"`);
  if (pins.some((value) => !fromEnv.includes(value)) || !fromEnv.every((value) => pins.includes(value))) {
    throw new Error(`the gitleaks step's pinned sum is not only ${fromEnv.join(' or ')}: pin=${pins.join(', pin=') || 'nothing'}`);
  }
  if (!has('if [ "$got" = "$pin" ]; then')) throw new Error('the gitleaks step never compares the sum it read ("$got") with the pinned one ("$pin")');
  // `tar` as a command: the archive's own name ends in `.tar.gz`.
  const TAR = /(?:^|[;&|(]\s*)tar\s/;
  for (const text of logical.filter((t) => TAR.test(t.trim()))) {
    if (!text.startsWith(`tar -xzf ${archive('wanted')} `)) {
      throw new Error(`the gitleaks step unpacks something other than the archive it hashed, ${archive('wanted')}: ${text}`);
    }
  }
  for (const text of logical.filter((t) => /\bchmod\b|\binstall\s+-m\b/.test(t))) {
    throw new Error(`the gitleaks step makes something executable itself, where the archive's own gitleaks already is: ${text}`);
  }
  const first = (re) => code.findIndex((text) => re.test(text));
  const read = first(/\bsha256sum\b/);
  const unpacked = code.findIndex((text) => TAR.test(text.trim()));
  if (read < 0) throw new Error('the gitleaks step never reads a sha256 of what it downloads');
  if (unpacked < 0) throw new Error('the gitleaks step unpacks nothing, so it cannot be what installs gitleaks');
  if (!(read < unpacked && code.slice(read, unpacked).some((text) => /\bexit 1\b/.test(text)))) {
    throw new Error('the gitleaks step unpacks its download before its sha256 is read and a mismatch has stopped it');
  }
  if (!code.some((text) => text.includes('if [ "$answer" != "${GITLEAKS_VERSION#v}" ]; then'))) {
    throw new Error('the gitleaks step never checks that what it installed calls itself the release named');
  }
  return { version, sha256, line: start + 1 };
}

/**
 * The squawk SQUAWK_WORKFLOW installs, read from its one step that downloads
 * from SQUAWK_HOST: `{ version, sha256: { x64, arm64 }, line }` (workplan
 * 0165, 2026-11-21). Throws for a step not of the shape it must have, as
 * `osvScannerPin` does: a fetch from anywhere but SQUAWK_HOST, of a name not
 * under `${SQUAWK_VERSION}/`, or into anything but the file it hashes; a
 * version that is not a release (`v2.73.0`); an architecture with no 64-digit
 * sum, or one sum for both; a sum compared with anything but the pinned one in
 * `env:`; a file made executable that is not the native one hashed, or before
 * a `sha256sum` has read the downloads with an `exit 1` between; or no check
 * that the binary calls itself the release named. Text only: the guard also
 * runs the step's `run:` under bash. The squawk row reads its version with
 * this.
 */
export function squawkPin(workflow) {
  const { start, code, logical, env } = downloadStep(workflow, SQUAWK_HOST, 'SQUAWK_', 'squawk');
  const version = env.SQUAWK_VERSION;
  if (!/^v\d+\.\d+\.\d+$/.test(version ?? '')) {
    throw new Error(`the squawk step names no release in SQUAWK_VERSION (${version ?? 'unset'}); a release is v<major>.<minor>.<patch>`);
  }
  const sha256 = {};
  for (const arch of SQUAWK_ARCHES) {
    const sum = env[`SQUAWK_SHA256_${arch.toUpperCase()}`];
    if (!/^[0-9a-f]{64}$/.test(sum ?? '')) throw new Error(`the squawk step pins no sha256 for linux-musl/${arch} (SQUAWK_SHA256_${arch.toUpperCase()})`);
    sha256[arch] = sum;
  }
  if (sha256.x64 === sha256.arm64) throw new Error('the squawk step pins one sha256 for two architectures');
  for (const text of logical) {
    if (/\|\s*(?:sudo\s+)?(?:ba|da|z)?sh\b/.test(text)) throw new Error(`the squawk step pipes something to a shell: ${text}`);
    for (const [url] of text.matchAll(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`]+/gi)) {
      if (!url.startsWith(SQUAWK_HOST)) throw new Error(`the squawk step fetches from somewhere other than ${SQUAWK_HOST}: ${url}`);
      if (/latest/i.test(url) || !url.startsWith(`${SQUAWK_HOST}\${SQUAWK_VERSION}/`)) {
        throw new Error(`the squawk step downloads a name with no version: ${url} (it must be under ${SQUAWK_HOST}\${SQUAWK_VERSION}/)`);
      }
    }
  }
  // Under names of its own (`asset`, `got`, `want`, `differs`), as the
  // osv-scanner step has its own.
  const hashed = '"$RUNNER_TEMP/squawk-$SQUAWK_VERSION-linux-musl-$arch"';
  const native = hashed.replace('$arch', '$native');
  const has = (statement) => logical.some((text) => text === statement || text.startsWith(`${statement};`));
  if (!has(`asset=${hashed}`)) throw new Error(`the squawk step does not download each architecture to asset=${hashed}`);
  for (const text of logical.filter((t) => /\b(?:curl|wget)\b/.test(t))) {
    if (!text.includes(SQUAWK_HOST) || !/\s-o "\$asset"\s/.test(text)) {
      throw new Error(`the squawk step fetches something that is not the release into "$asset": ${text}`);
    }
  }
  for (const text of logical.filter((t) => /\bsha256sum\b/.test(t))) {
    if (text !== 'got="$(sha256sum "$asset")"') throw new Error(`the squawk step hashes something other than "$asset": ${text}`);
  }
  const pins = [...code.join('\n').matchAll(/\bwant=([^\s;]*)/g)].map((m) => m[1]);
  const fromEnv = SQUAWK_ARCHES.map((arch) => `"$SQUAWK_SHA256_${arch.toUpperCase()}"`);
  if (pins.some((value) => !fromEnv.includes(value)) || !fromEnv.every((value) => pins.includes(value))) {
    throw new Error(`the squawk step's wanted sum is not only ${fromEnv.join(' or ')}: want=${pins.join(', want=') || 'nothing'}`);
  }
  if (!has('if [ "$got" = "$want" ]; then')) throw new Error('the squawk step never compares the sum it read ("$got") with the pinned one ("$want")');
  for (const text of logical.filter((t) => /\bchmod\b|\binstall\s+-m\b/.test(t))) {
    const made = /\bchmod\s+\S+\s+(\S+)/.exec(text)?.[1] ?? /\binstall\s+-m\s+\S+\s+(\S+)/.exec(text)?.[1];
    if (made !== native) throw new Error(`the squawk step makes executable something other than the file it hashed, ${native}: ${text}`);
  }
  const first = (re) => code.findIndex((text) => re.test(text));
  const read = first(/\bsha256sum\b/);
  const runnable = first(/\bchmod\b|\binstall\s+-m\b/);
  if (read < 0) throw new Error('the squawk step never reads a sha256 of what it downloads');
  if (runnable < 0) throw new Error('the squawk step makes nothing executable, so it cannot be what installs squawk');
  if (!(read < runnable && code.slice(read, runnable).some((text) => /\bexit 1\b/.test(text)))) {
    throw new Error('the squawk step makes its download executable before its sha256 is read and a mismatch has stopped it');
  }
  if (!code.some((text) => text.includes('"squawk ${SQUAWK_VERSION#v}"'))) {
    throw new Error('the squawk step never checks that what it installed calls itself the release named');
  }
  return { version, sha256, line: start + 1 };
}

/** A tag that names a release: three numbers, and no channel word. */
const RELEASE_TAG = /\d+\.\d+\.\d+/;
const CHANNEL_WORD = /(?:^|[-_.])(?:latest|stable|nightly|master|main|edge|dev|rc\d*|beta|alpha)(?=$|[-_.\d])/i;

/**
 * Every image an action in `workflow` runs from an input (workplan 0119,
 * 2026-11-01): ACTION_IMAGES' actions, and any other step whose `with:` has an
 * `image` input or an `image=` in `driver-opts`. Each as
 * `{ action, input, ref, repo, tag, digest }`. Throws for one of those actions
 * left to its default (setup-buildx-action's only when its driver is the
 * default `docker-container`), and for any image not named by a release tag
 * and its digest: `latest`, `buildx-stable-1` or a bare digest are channels,
 * which run whatever upstream pushed under them last.
 */
export function actionImages(workflow) {
  const found = [];
  const uses = [...new Set([...workflow.matchAll(/^\s*(?:- )?uses:\s*([A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+)@[0-9a-f]{40}/gm)].map((m) => m[1]))];
  for (const action of uses) {
    const spec = ACTION_IMAGES.find((s) => s.action === action);
    for (const step of stepsUsing(workflow, action)) {
      const opts = (step.with['driver-opts'] ?? '').split(/[,\n]/).map((o) => o.trim());
      // build-push-action's `sbom:` may be an expression (`… && 'generator=<ref>' || ''`):
      // every `generator=` in it, and an SBOM asked for with none is the default.
      const pushes = action === 'docker/build-push-action';
      const sbom = pushes ? (step.with.sbom ?? '').trim() : '';
      const generators = [...sbom.matchAll(/generator=([^\s,'"}]+)/g)].map((m) => ({ input: 'sbom', ref: m[1] }));
      const asked = pushes && sbom !== '' && sbom !== 'false';
      const named = pushes
        ? generators
        : [
            ...(step.with.image !== undefined ? [{ input: 'image', ref: step.with.image }] : []),
            ...opts.filter((o) => o.startsWith('image=')).map((o) => ({ input: 'driver-opts', ref: o.slice('image='.length) })),
          ];
      if (pushes && /type=sbom/.test(step.with.attests ?? '') && !/generator=/.test(step.with.attests ?? '')) {
        throw new Error(`${action} asks for an SBOM in \`attests\` with no generator, so BuildKit runs its default, \`docker/buildkit-syft-scanner:stable-1\``);
      }
      const defaulted =
        spec &&
        named.length === 0 &&
        (pushes ? asked : spec.action !== 'docker/setup-buildx-action' || ['', 'docker-container'].includes(step.with.driver ?? ''));
      if (defaulted) throw new Error(`${action} names no image in \`${spec.input}\`, so it runs its default, \`${spec.repo}:${spec.channel}\``);
      for (const { input, ref } of named) {
        const image = parseRef(ref);
        if (!/^sha256:[0-9a-f]{64}$/.test(image.digest) || !RELEASE_TAG.test(image.tag) || CHANNEL_WORD.test(image.tag)) {
          throw new Error(`${action} runs ${ref} (\`${input}\`), which is not a release tag and its digest: <image>:<x.y.z>@sha256:<64 hex>`);
        }
        found.push({ action, input, ...image });
      }
    }
  }
  return found;
}

/** An input's name in an `action.yml`: letters, digits, `_` and `-`. */
const INPUT_NAME = /^[A-Za-z0-9_-]+$/;
/**
 * A key two columns in, alone on its line. The name is compared afterwards,
 * not built into the pattern (JS-04); for a name of `INPUT_NAME`'s shape this
 * finds the lines `^\s{2}<input>:\s*$` found.
 */
const INPUT_KEY = /^\s{2}([^\s:]+):\s*$/;

/** The default an action's `action.yml` gives one of its `inputs:`. */
export function actionDefault(actionYml, input) {
  if (!INPUT_NAME.test(input)) throw new Error(`not an input's name: ${input}`);
  const lines = actionYml.split('\n');
  const inputs = lines.findIndex((l) => /^inputs:\s*$/.test(l));
  const at = inputs < 0 ? -1 : lines.findIndex((l, i) => i > inputs && INPUT_KEY.exec(l)?.[1] === input);
  const ends = lines.findIndex((l, i) => i > inputs && /^\S/.test(l));
  if (at < 0 || (ends > 0 && at > ends)) throw new Error(`the action declares no input ${input}`);
  for (const line of lines.slice(at + 1)) {
    if (line.trim() !== '' && line.search(/\S/) <= 2) break;
    const m = /^\s+default:\s*['"]?([^'"\s]+)['"]?\s*$/.exec(line);
    if (m) return m[1];
  }
  throw new Error(`the action gives ${input} no default`);
}

// ------------------------------------------------------------- npm -------

// ------------------------------------------------------------- rows ------

/** One part of a path between slashes. */
const PATH_PART = /^[\w.-]+$/;

/**
 * `NODE_RELEASE_KEYS` as scripts/package-appliance.mjs writes it:
 * `{ repo, commit, path, blob }`, read as text like `atlasPin`, or a refusal
 * for one that is missing or malformed.
 */
export function releaseKeysPin(text) {
  const block = /^export const NODE_RELEASE_KEYS = \{$([\s\S]*?)^\};$/m.exec(text ?? '');
  if (!block) throw new Error(`${NODE_RELEASE_KEYS_FILE} has no NODE_RELEASE_KEYS`);
  const field = (pattern) => pattern.exec(block[1])?.[1];
  const pin = {
    repo: field(/^ {2}repo: '([^']*)',?$/m),
    commit: field(/^ {2}commit: '([^']*)',?$/m),
    path: field(/^ {2}path: '([^']*)',?$/m),
    blob: field(/^ {2}blob: '([^']*)',?$/m),
  };
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(pin.repo ?? '')) throw new Error(`NODE_RELEASE_KEYS names no GitHub repository: ${pin.repo}`);
  if (!/^[0-9a-f]{40}$/.test(pin.commit ?? '')) throw new Error(`NODE_RELEASE_KEYS names no commit: ${pin.commit}`);
  if (!/^[0-9a-f]{40}$/.test(pin.blob ?? '')) throw new Error(`NODE_RELEASE_KEYS names no git blob id: ${pin.blob}`);
  // Parts of `[\w.-]+` between slashes, each matched alone (JS-04): what `^[\w.-]+(\/[\w.-]+)*$` took.
  if (!(pin.path ?? '').split('/').every((part) => PATH_PART.test(part)) || pin.path.split('/').includes('..')) throw new Error(`NODE_RELEASE_KEYS names no path: ${pin.path}`);
  return pin;
}

/** A file's git blob id, as `git hash-object` gives it. */
export function gitBlobId(bytes) {
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

const need = (repo, rel) => {
  const text = repo.read(rel);
  if (text === null) throw new Error(`${rel} is not in this checkout`);
  return text;
};

const closingOf = (pin) => `The pin is current again: ${pin}.`;

export async function zitadelRow(repo, net) {
  const result = comparePin(readPin(need(repo, COMPOSE)), await net.lsRemote(UPSTREAM));
  return { ...result, where: COMPOSE, body: issueBody(result) };
}

const refText = (image) => `${image.tag}${image.digest ? `@${image.digest}` : ''}`;

export async function pnpmRow(repo, net) {
  const declared = JSON.parse(need(repo, 'package.json')).packageManager ?? '';
  const pin = /^pnpm@(\d+\.\d+\.\d+)(?:\+\S+)?$/.exec(declared)?.[1];
  if (!pin) throw new Error(`package.json's packageManager is '${declared}', not pnpm@x.y.z`);
  const major = partsOf(pin)[0];
  const tags = JSON.parse(await net.npm(['view', 'pnpm', 'dist-tags', '--json']));
  const newest = tags?.[`latest-${major}`];
  if (!/^\d+\.\d+\.\d+$/.test(newest ?? '')) throw new Error(`npm has no latest-${major} tag for pnpm`);
  const notes = [];
  if (/^\d+\./.test(tags.latest ?? '') && partsOf(tags.latest)[0] > major) {
    notes.push(`pnpm ${partsOf(tags.latest)[0]} is npm's latest (${tags.latest}); a new major is the owner's call`);
  }
  const body = [
    `\`package.json\` declares \`packageManager: pnpm@${pin}\`, and the newest pnpm ${major} is **${newest}** (npm's \`latest-${major}\`). CI and the images take pnpm from that field.`,
    '',
    `Take it once it is three days old (\`minimumReleaseAge\` in \`pnpm-workspace.yaml\`): set \`packageManager\` to \`pnpm@${newest}\`, run \`pnpm install\`, and check the lockfile did not change, in a pull request of its own.`,
    ...notes.map((note) => `\n${note}.`),
    '',
    'This issue is kept by `.github/workflows/idp-pin-watch.yml`. It is updated while the two differ, and closed when the pin catches up.',
  ].join('\n');
  return {
    pin,
    newest,
    state: stateOf(pin, newest),
    where: 'package.json packageManager',
    notes,
    body,
    update: `The pin is ${pin}, and the newest pnpm ${major} is now **${newest}**.`,
  };
}

export async function typescriptRow(repo, net) {
  const manifest = JSON.parse(need(repo, 'package.json'));
  const all = { ...manifest.dependencies, ...manifest.devDependencies };
  if (!all['@typescript/native']) {
    return {
      pin: 'no split',
      newest: '-',
      state: 'current',
      notes: ['package.json has no @typescript/native: the split is gone'],
      closing: 'The split is gone: `package.json` has no `@typescript/native` any more.',
    };
  }
  const eslint = JSON.parse(await net.npm(['view', 'typescript-eslint@latest', 'version', 'peerDependencies', '--json']));
  const range = eslint?.peerDependencies?.typescript;
  if (!range) throw new Error("typescript-eslint's latest declares no typescript peer range");
  const listed = (await net.npm(['view', `typescript@${range}`, 'version', '--json'])).trim();
  const versions = listed ? [].concat(JSON.parse(listed)) : [];
  const admitted = versions.filter((v) => /^\d+\.\d+\.\d+$/.test(v) && compareParts(v, '7.1.0') >= 0).sort(compareParts);
  const newest = admitted.at(-1);
  const body = [
    `typescript-eslint ${eslint.version}'s peer range, \`typescript ${range}\`, admits TypeScript **${newest}**, a stable 7.1 or later. So the two-TypeScript split AGENTS.md describes can go. This is a cleanup, not a security lag: TypeScript checks types here and ships in no image.`,
    '',
    'In one pull request:',
    '',
    '1. Delete the `typescript` semver-major ignore in `.github/dependabot.yml`.',
    `2. Set \`"typescript"\` back to plain \`^${newest}\` and drop \`"@typescript/native"\` in \`package.json\`, \`apps/api/package.json\` and \`apps/web/package.json\`.`,
    '3. Remove the `typecheck:legacy` script, and delete `scripts/toolchain-split.unit.test.ts`.',
    '4. Rewrite the "two TypeScripts" paragraph of AGENTS.md, and record the outcome in workplan 0026 row 22.',
    '5. `pnpm install`, a cold `pnpm lint` (no cache), `pnpm typecheck` and the full gate. If typescript-eslint supports 7.1 only behind a flag, wait, or name the flag in `eslint.config.js`.',
    '',
    'This issue is kept by `.github/workflows/idp-pin-watch.yml`.',
  ].join('\n');
  return {
    pin: `typescript-eslint ${eslint.version}: typescript ${range}`,
    newest: newest ?? 'no stable 7.1 admitted',
    state: newest ? 'behind' : 'current',
    shown: newest ? 'can go' : 'not yet',
    where: 'package.json (two TypeScripts)',
    body,
    news: newest ? `**${newest}**` : undefined,
    update: `typescript-eslint ${eslint.version} now admits TypeScript **${newest}**.`,
    closing: `typescript-eslint ${eslint.version}'s peer range no longer admits a stable TypeScript 7.1.`,
  };
}

// -------------------------------------------------- routine pins ---------

/**
 * Every routine pin, each compared on its own, and the status lines that
 * never open the summary issue. A row that cannot be read is an `error` row,
 * listed and never "current".
 */
export async function routineRows(repo, net) {
  const tagLists = new Map();
  const tagsFor = (name) => {
    if (!tagLists.has(name)) tagLists.set(name, registryTags(net, name));
    return tagLists.get(name);
  };
  const jobs = [];

  // Every image line of the compose files, but for those another row compares
  // and www.yml's nginx, which follows the web image.
  // An image built here (`localhost/postgres`, 2026-10-26) is compared by its
  // Dockerfile's FROM: its own tag is this repository's, and no registry lists it.
  // www.yml's nginx is one since 2026-12-02 (deploy/compose/nginx, workplan 0119).
  const images = new Map();
  let siteBuild = null;
  for (const file of COMPOSE_FILES) {
    for (const line of readImages(need(repo, file))) {
      const built = builtImage(repo, file, line);
      const image = built ? { ...built.base, line: line.line } : line;
      if (image.repo in COMPARED_ELSEWHERE) continue;
      if (file === 'deploy/compose/www.yml' && image.repo === 'nginx') {
        if (built) siteBuild = built.dockerfile;
        continue;
      }
      const key = `${image.repo}:${image.tag}`;
      if (!images.has(key)) images.set(key, { ...image, where: [] });
      if (built) images.get(key).dockerfile = built.dockerfile;
      for (const where of built ? [built.dockerfile, file] : [file]) {
        if (!images.get(key).where.includes(where)) images.get(key).where.push(where);
      }
    }
  }
  for (const image of images.values()) {
    jobs.push([image.repo, image.where.join(', '), async () => {
      if (!image.tag) throw new Error(`${image.repo} is pinned by no tag`);
      // A tag with no number to compare, held by its digest: what moves is the
      // digest the registry names for it (Chainguard's free `latest`, 0146 T7).
      if (!/\d/.test(image.tag) && image.digest) {
        const now = await registryDigest(net, image.repo, image.tag);
        const state = now === image.digest ? 'current' : 'behind';
        return {
          pin: `${image.tag}@${image.digest}`,
          newest: `${image.tag}@${now}`,
          state,
          ...(state === 'behind' ? { notes: [REBUILD_NOTE] } : {}),
        };
      }
      const listed = await tagsFor(image.repo);
      // A pin that names its Alpine line is compared with that line's tags alone (the header above).
      const alike = ALPINE_LINE.test(image.tag) ? listed.filter((tag) => endingOf(tag) === endingOf(image.tag)) : listed;
      const newest = newestLike(image.tag, alike, LINES[image.repo] ?? 1);
      const state = stateOf(image.tag, newest);
      if (state !== 'behind' || !image.dockerfile) return { pin: image.tag, newest, state };
      // Whose pull request moves an image built here: Dependabot's, unless the newest tag ends otherwise than the pin.
      const note = endingOf(newest) === endingOf(image.tag) ? builtNote(image.dockerfile) : byHandNote(image.dockerfile, image.tag, newest);
      return { pin: image.tag, newest, state, notes: [note] };
    }]);
  }

  // busybox: the scripts run the same image by hand, so they keep the compose file's tag.
  jobs.push(['busybox in the scripts', 'deploy/compose/*.sh', async () => {
    const own = readImages(need(repo, COMPOSE)).filter((i) => i.repo === 'busybox');
    if (own.length === 0) throw new Error(`${COMPOSE} runs no busybox to compare the scripts with`);
    const tags = new Set();
    for (const name of repo.list('deploy/compose').filter((n) => n.endsWith('.sh'))) {
      for (const m of need(repo, `deploy/compose/${name}`).matchAll(/\bbusybox:([0-9][\w.-]*)/g)) tags.add(m[1]);
    }
    if (tags.size === 0) throw new Error('no script in deploy/compose names busybox');
    const pin = [...tags].sort(compareParts);
    const stray = pin.filter((t) => t !== own[0].tag);
    return { pin: pin.join(' / '), newest: own[0].tag, state: stray.length ? 'behind' : 'current' };
  }]);

  // nginx: www.yml runs the line the web image runs, and Dependabot moves the web image. Since 2026-12-02 the
  // site's nginx is a build here (deploy/compose/nginx, workplan 0119), compared by its Dockerfile's FROM, which
  // Dependabot moves too, in an entry of its own: a row behind then says so, as for any image built here.
  const www = 'deploy/compose/www.yml';
  jobs.push(['nginx in www.yml', [...(siteBuild ? [siteBuild] : []), www, 'apps/web/Dockerfile'].join(', '), async () => {
    const site = readImages(need(repo, www)).map((i) => builtImage(repo, www, i)?.base ?? i).filter((i) => i.repo === 'nginx');
    const from = /^FROM\s+(nginx:\S+)/m.exec(need(repo, 'apps/web/Dockerfile'))?.[1];
    if (site.length !== 1 || !from) throw new Error('www.yml or apps/web/Dockerfile names no single nginx');
    const pin = refText(site[0]);
    const newest = refText(parseRef(from));
    const state = pin === newest ? 'current' : 'behind';
    return { pin, newest, state, ...(state === 'behind' && siteBuild ? { notes: [builtNote(siteBuild)] } : {}) };
  }]);

  // Stalwart: a test fixture, never on live, but its copies drift together.
  // Since 2026-11-23 its Alpine build (ADR-0022): the tag ends in `-alpine`,
  // and the row compares it with the newest tag of that shape, never the
  // Debian build's, within its major (within its minor while it was 0.x).
  jobs.push(['stalwartlabs/stalwart', 'the testing fixtures, setup-stalwart.sh', async () => {
    const pins = new Set();
    for (const file of STALWART_FILES) {
      for (const m of (repo.read(file) ?? '').matchAll(/stalwartlabs\/stalwart:(v\d+\.\d+\.\d+(?:-alpine)?)/g)) pins.add(m[1]);
    }
    if (pins.size === 0) throw new Error('no file names a Stalwart pin');
    const pin = [...pins].sort(compareParts);
    const newest = newestLike(pin[0], await tagsFor('stalwartlabs/stalwart'), /^v0\./.test(pin[0]) ? 2 : 1);
    const state = pin.length > 1 ? 'behind' : stateOf(pin[0], newest);
    // AGENTS.md: "Change the pinned Stalwart version only on the owner's
    // decision, recorded in ADR-0022". An agent reading the summary issue is
    // told whose call it is, and by which document.
    const notes = [...(pin.length > 1 ? ['the copies disagree'] : []), ...(state === 'behind' ? [STALWART_RULE] : [])];
    return { pin: pin.join(' / '), newest, state, notes };
  }]);

  // The second Nextcloud major (0119 T5): the leg's own pin, against its major's
  // newest tag of the same shape. The compose files' Nextcloud is the demo's
  // major, which the image rows above compare.
  jobs.push(['nextcloud, the second major', NEXTCLOUD_SECOND_MAJOR_WORKFLOW, async () => {
    const image = secondMajorPin(need(repo, NEXTCLOUD_SECOND_MAJOR_WORKFLOW));
    const newest = newestLike(image.tag, await tagsFor(image.repo));
    const state = stateOf(image.tag, newest);
    return { pin: `${image.tag}@${image.digest}`, newest, state, ...(state === 'behind' ? { notes: [NEXTCLOUD_SECOND_MAJOR_NOTE] } : {}) };
  }]);

  // hadolint (0119, 2026-11-19): the image hadolint.yml lints every Dockerfile
  // with, against Docker Hub's newest tag of its shape and major (a `v<x.y.z>`,
  // never that release's `-debian` or `-alpine` build, or a commit's tag).
  jobs.push(['hadolint/hadolint', HADOLINT_WORKFLOW, async () => {
    const image = hadolintPin(need(repo, HADOLINT_WORKFLOW));
    const newest = newestLike(image.tag, await tagsFor(image.repo));
    const state = stateOf(image.tag, newest);
    return { pin: `${image.tag}@${image.digest}`, newest, state, ...(state === 'behind' ? { notes: [HADOLINT_NOTE] } : {}) };
  }]);

  // Semgrep (0163 T3, 2026-11-21): the image semgrep.yml scans the tree with,
  // against Docker Hub's newest tag of its shape and major (an `<x.y.z>`, never
  // a `-nonroot` build, `latest`, `canary` or a commit's tag).
  jobs.push(['semgrep/semgrep', SEMGREP_WORKFLOW, async () => {
    const image = semgrepPin(need(repo, SEMGREP_WORKFLOW));
    const newest = newestLike(image.tag, await tagsFor(image.repo));
    const state = stateOf(image.tag, newest);
    return { pin: `${image.tag}@${image.digest}`, newest, state, ...(state === 'behind' ? { notes: [SEMGREP_NOTE] } : {}) };
  }]);

  // Schemathesis (0178 T7, 2026-11-26): the image schemathesis.yml scans the
  // running API with, against Docker Hub's newest tag of its shape and major
  // (an `<x.y.z>`, never a `v`-prefixed copy, a `-trixie` build, `stable` or
  // `latest`).
  jobs.push(['schemathesis/schemathesis', SCHEMATHESIS_WORKFLOW, async () => {
    const image = schemathesisPin(need(repo, SCHEMATHESIS_WORKFLOW));
    const newest = newestLike(image.tag, await tagsFor(image.repo));
    const state = stateOf(image.tag, newest);
    return { pin: `${image.tag}@${image.digest}`, newest, state, ...(state === 'behind' ? { notes: [SCHEMATHESIS_NOTE] } : {}) };
  }]);

  // zizmor (0119, 2026-11-20): the image zizmor.yml audits the workflows with,
  // against ghcr.io's newest tag of its shape and major (an `<x.y.z>`, never a
  // release candidate or `latest`).
  jobs.push(['ghcr.io/zizmorcore/zizmor', ZIZMOR_WORKFLOW, async () => {
    const image = zizmorPin(need(repo, ZIZMOR_WORKFLOW));
    const newest = newestLike(image.tag, await tagsFor(image.repo));
    const state = stateOf(image.tag, newest);
    return { pin: `${image.tag}@${image.digest}`, newest, state, ...(state === 'behind' ? { notes: [ZIZMOR_NOTE] } : {}) };
  }]);

  // GoAccess: the visit count's image, built here since #1675 from the commit
  // of a release (deploy/compose/goaccess/Dockerfile, whose Alpine Dependabot
  // moves). So its release is compared with upstream's git tags, the two-part
  // and the three-part alike (1.10.1 followed 1.10), and the name the script
  // runs must be that release's.
  jobs.push(['allinurl/goaccess', 'deploy/compose/site-visits.sh, deploy/compose/goaccess/Dockerfile', async () => {
    const ref = /GOACCESS_IMAGE="([^"]+)"/.exec(need(repo, 'deploy/compose/site-visits.sh'))?.[1];
    if (!ref) throw new Error('site-visits.sh names no GOACCESS_IMAGE');
    const release = /^# GoAccess (v\d+(?:\.\d+)+)$/m.exec(need(repo, GOACCESS_DOCKERFILE))?.[1];
    if (!release) throw new Error(`${GOACCESS_DOCKERFILE} names no GoAccess release ("# GoAccess v1.12") above the commit it builds`);
    const { tag } = parseRef(ref);
    if (`v${tag}` !== release) throw new Error(`site-visits.sh runs ${ref}, and ${GOACCESS_DOCKERFILE} builds GoAccess ${release}`);
    const tags = tagsOf(await net.lsRemote('https://github.com/allinurl/goaccess'));
    const candidates = [];
    for (const shape of [release, `${release}.0`]) {
      try {
        candidates.push(newestLike(shape, tags));
      } catch {
        // No tag of that shape: the other shape still answers, and none at all fails below.
      }
    }
    if (candidates.length === 0) throw new Error(`no tag shaped like ${release} was listed, so it cannot be called current`);
    const newest = candidates.sort(compareParts).at(-1);
    return { pin: release, newest, state: stateOf(release, newest) };
  }]);

  // Trivy: the binary the Security Scan runs, from its GitHub release by its
  // sha256 (2026-11-04), every copy together, against upstream's git tags.
  jobs.push(['Trivy', TRIVY_WORKFLOW, async () => {
    const workflow = need(repo, TRIVY_WORKFLOW);
    const pins = TRIVY_JOBS.map((job) => trivyPin(workflow, job));
    const versions = [...new Set(pins.map((p) => p.version))].sort(compareParts);
    const disagree = versions.length > 1 || new Set(pins.map((p) => `${p.sha256.amd64} ${p.sha256.arm64}`)).size > 1;
    const newest = newestLike(versions[0], tagsOf(await net.lsRemote(TRIVY_UPSTREAM)));
    const state = disagree ? 'behind' : stateOf(versions[0], newest);
    const notes = [...(disagree ? ['the copies disagree'] : []), ...(state === 'behind' ? [TRIVY_NOTE] : [])];
    return { pin: versions.join(' / '), newest, state, ...(notes.length ? { notes } : {}) };
  }]);

  // osv-scanner (0163 T2, 2026-11-20): the binary the Security Scan reads the
  // lockfile with, from its GitHub release by its sha256, against upstream's
  // git tags of the same major.
  jobs.push(['osv-scanner', OSV_SCANNER_WORKFLOW, async () => {
    const { version } = osvScannerPin(need(repo, OSV_SCANNER_WORKFLOW));
    const newest = newestLike(version, tagsOf(await net.lsRemote(OSV_SCANNER_UPSTREAM)));
    const state = stateOf(version, newest);
    return { pin: version, newest, state, ...(state === 'behind' ? { notes: [OSV_SCANNER_NOTE] } : {}) };
  }]);

  // gitleaks (0163 T6, 2026-11-21): the binary ci.yml's gitleaks job reads a
  // pull request's commits with, from its GitHub release by its archive's
  // sha256, against upstream's git tags of the same major.
  jobs.push(['gitleaks', GITLEAKS_WORKFLOW, async () => {
    const { version } = gitleaksPin(need(repo, GITLEAKS_WORKFLOW));
    const newest = newestLike(version, tagsOf(await net.lsRemote(GITLEAKS_UPSTREAM)));
    const state = stateOf(version, newest);
    return { pin: version, newest, state, ...(state === 'behind' ? { notes: [GITLEAKS_NOTE] } : {}) };
  }]);

  // squawk (0165, 2026-11-21): the binary the Migration locks workflow reads
  // every migration with, report only, from its GitHub release by its sha256,
  // against upstream's git tags of the same major.
  jobs.push(['squawk', SQUAWK_WORKFLOW, async () => {
    const { version } = squawkPin(need(repo, SQUAWK_WORKFLOW));
    const newest = newestLike(version, tagsOf(await net.lsRemote(SQUAWK_UPSTREAM)));
    const state = stateOf(version, newest);
    return { pin: version, newest, state, ...(state === 'behind' ? { notes: [SQUAWK_NOTE] } : {}) };
  }]);

  // CodeQL (0178 T5, 2026-11-26): github/codeql-action, every copy at one
  // commit, with the bundle that commit ships, against upstream's git tags of
  // the same major.
  jobs.push(['CodeQL', CODEQL_FILES.join(', '), async () => {
    const pins = CODEQL_FILES.flatMap((file) => {
      const found = codeqlPins(need(repo, file));
      if (found.length === 0) throw new Error(`${file} runs no github/codeql-action`);
      return found;
    });
    const copies = [...new Set(pins.map((p) => `${p.sha} ${p.version}`))];
    const versions = [...new Set(pins.map((p) => p.version))].sort(compareParts);
    if (versions.some((v) => !/^v\d+\.\d+\.\d+$/.test(v))) throw new Error(`a github/codeql-action step names no release beside its commit: ${versions.join(', ')}`);
    const defaults = JSON.parse(await net.text(`https://raw.githubusercontent.com/github/codeql-action/${pins[0].sha}/src/defaults.json`));
    const bundle = /^codeql-bundle-v(\d+\.\d+\.\d+)$/.exec(String(defaults?.bundleVersion ?? ''))?.[1];
    if (!bundle) throw new Error(`github/codeql-action ${versions[0]} names no CodeQL bundle in its src/defaults.json`);
    const newest = newestLike(versions[0], tagsOf(await net.lsRemote(CODEQL_UPSTREAM)));
    const disagree = copies.length > 1;
    const state = disagree ? 'behind' : stateOf(versions[0], newest);
    const notes = [...(disagree ? ['the copies disagree'] : []), ...(state === 'behind' ? [CODEQL_NOTE] : [])];
    return { pin: `${versions.join(' / ')} (bundle ${bundle})`, newest, state, ...(notes.length ? { notes } : {}) };
  }]);

  // cosign: what signs the images and what checks them. Named in a step
  // (`cosign-release:`), it is a pin nothing else moves, as Trivy's is, and a
  // row, its copies held together. Left to cosign-installer's default,
  // Dependabot moves it with the installer, and it is a status line only.
  const status = [];
  const cosignSteps = [];
  try {
    for (const file of COSIGN_FILES) {
      const steps = stepsUsing(need(repo, file), 'sigstore/cosign-installer');
      if (steps.length === 0) throw new Error(`${file} runs no cosign-installer`);
      cosignSteps.push(...steps);
    }
  } catch (error) {
    status.push(`cosign: could not be read (${error instanceof Error ? error.message : String(error)})`);
  }
  const installs = async (step) =>
    step.with['cosign-release'] ??
    actionDefault(await net.text(`https://raw.githubusercontent.com/sigstore/cosign-installer/${step.sha}/action.yml`), 'cosign-release');
  const cosignNewest = async (pin) => newestLike(pin, tagsOf(await net.lsRemote('https://github.com/sigstore/cosign')));
  const named = status.length === 0 && cosignSteps.some((step) => step.with['cosign-release']);
  if (named) {
    jobs.push(['cosign', COSIGN_FILES.join(', '), async () => {
      const pins = new Set();
      for (const step of cosignSteps) pins.add(await installs(step));
      const pin = [...pins].sort(compareParts);
      const newest = await cosignNewest(pin[0]);
      const state = pin.length > 1 ? 'behind' : stateOf(pin[0], newest);
      return { pin: pin.join(' / '), newest, state, notes: pin.length > 1 ? ['the copies disagree'] : [] };
    }]);
  }

  // Atlas: the CLI migration-lint downloads by release and checks by its
  // sha256 (2026-11-01). Its release list is the community image's tags on
  // Docker Hub, since upstream's git tags miss most releases (ATLAS_WORKFLOW).
  jobs.push(['Atlas', ATLAS_WORKFLOW, async () => {
    const { version } = atlasPin(need(repo, ATLAS_WORKFLOW));
    const tag = `${version.slice(1)}-community`;
    const newest = `v${newestLike(tag, await tagsFor(ATLAS_IMAGE)).replace(/-community$/, '')}`;
    const state = stateOf(version, newest);
    return { pin: version, newest, state, ...(state === 'behind' ? { notes: [ATLAS_NOTE] } : {}) };
  }]);

  // stalwart-cli: what the integration tests and both E2E gates install, by
  // release and its sha256 (2026-11-01), every copy together, against
  // upstream's git tags.
  jobs.push(['stalwart-cli', STALWART_CLI_FILES.join(', '), async () => {
    const pins = STALWART_CLI_FILES.map((file) => stalwartCliPin(need(repo, file)));
    const versions = [...new Set(pins.map((p) => p.version))].sort(compareParts);
    const disagree = versions.length > 1 || new Set(pins.map((p) => `${p.sha256.amd64} ${p.sha256.arm64}`)).size > 1;
    const newest = newestLike(versions[0], tagsOf(await net.lsRemote(STALWART_CLI_UPSTREAM)));
    const state = disagree ? 'behind' : stateOf(versions[0], newest);
    const notes = [...(disagree ? ['the copies disagree'] : []), ...(state === 'behind' ? [STALWART_CLI_NOTE] : [])];
    return { pin: versions.join(' / '), newest, state, ...(notes.length ? { notes } : {}) };
  }]);

  // BuildKit and the SBOM generator: the images images.yml's build job runs
  // through its actions' inputs (2026-11-01; binfmt's too until 2026-12-06),
  // against the build the channel each action ran before names today.
  for (const spec of ACTION_IMAGES) {
    jobs.push([spec.repo, ACTION_IMAGES_WORKFLOW, async () => {
      const named = actionImages(need(repo, ACTION_IMAGES_WORKFLOW)).filter((i) => i.action === spec.action && registryOf(i.repo).name === spec.repo);
      if (named.length === 0) throw new Error(`${ACTION_IMAGES_WORKFLOW} runs no ${spec.action} that names ${spec.repo}`);
      const pins = [...new Set(named.map((i) => `${i.tag}@${i.digest}`))];
      if (pins.length > 1) throw new Error(`${ACTION_IMAGES_WORKFLOW} names ${spec.repo} as ${pins.join(' and ')}; one build`);
      const now = await registryDigest(net, spec.repo, spec.channel);
      const state = now === named[0].digest ? 'current' : 'behind';
      return { pin: pins[0], newest: `${spec.channel}@${now}`, state, ...(state === 'behind' ? { notes: [channelNote(spec)] } : {}) };
    }]);
  }

  // The Node.js release keyring the Windows payload's node.exe check reads
  // (2026-11-01, #1780's review): the file at upstream's newest commit against
  // the blob id NODE_RELEASE_KEYS records.
  jobs.push(['Node.js release keys', NODE_RELEASE_KEYS_FILE, async () => {
    const pin = releaseKeysPin(need(repo, NODE_RELEASE_KEYS_FILE));
    const head = /^([0-9a-f]{40})\tHEAD$/m.exec(await net.head(pin.repo))?.[1];
    if (!head) throw new Error(`${pin.repo} named no commit for HEAD`);
    const blob = gitBlobId(await net.bytes(`https://raw.githubusercontent.com/${new URL(pin.repo).pathname.slice(1)}/${head}/${pin.path}`));
    const state = blob === pin.blob ? 'current' : 'behind';
    return {
      pin: `${pin.commit} (${pin.path}, blob ${pin.blob.slice(0, 12)})`,
      newest: `${head} (blob ${blob.slice(0, 12)})`,
      state,
      ...(state === 'behind' ? { notes: [NODE_RELEASE_KEYS_NOTE] } : {}),
    };
  }]);

  const rows = [];
  for (const [name, where, job] of jobs) rows.push(await settle(job, { name, where }));

  if (status.length === 0 && !named) {
    try {
      const [step] = cosignSteps;
      const pin = await installs(step);
      status.push(
        `cosign: cosign-installer ${step.version || step.sha.slice(0, 7)} installs ${pin} (its default), and the newest cosign is ${await cosignNewest(pin)}`,
      );
    } catch (error) {
      status.push(`cosign: could not be read (${error instanceof Error ? error.message : String(error)})`);
    }
  }
  return { rows, status };
}

const lineOf = (row) => `- \`${row.name}\` (${row.where}): ${row.pin}, newest **${row.newest}**${row.notes?.length ? `; ${row.notes.join('; ')}` : ''}`;
const failedLineOf = (row) =>
  row.state === 'ahead'
    ? `- \`${row.name}\` (${row.where}): ${row.pin} is ahead of every listed tag (newest listed ${row.newest}): a tag withdrawn upstream, or a list read short`
    : `- \`${row.name}\` (${row.where}): ${row.error}`;

/**
 * The one issue for the routine pins: open while any is behind, closed when
 * none is and every row was read. A pin ahead of every listed tag is a read
 * this cannot trust, like an error: it never lets the issue close.
 */
export function summaryOf(rows, status) {
  const behind = rows.filter((r) => r.state === 'behind');
  const failed = rows.filter((r) => r.state === 'error' || r.state === 'ahead');
  const body = [
    "Dependabot does not read these pins, but for an image built here, whose line says so: its compose fetcher reads only files named like `compose.yml`, and no file in `deploy/compose` is (`a-dependabot-directory-with-nothing-to-read`). So this watch reads them, each against its own registry's tags of the same major, or of its line where `LINES` names one, and a release built here from upstream's files (GoAccess) against upstream's git tags. Behind:",
    '',
    ...behind.map(lineOf),
    '',
    'Each moves in a pull request with its release notes read, and with what it phones home re-read where `scripts/a-service-that-phones-home.unit.test.ts` pins it. An image of `managed.yml` takes E2E (managed) dispatched on its branch, and live takes it from a release tag. A release younger than three days waits (CONTRIBUTING.md). A major is the owner\'s call, and is never offered here.',
    ...(failed.length ? ['', 'Could not be read this week:', '', ...failed.map(failedLineOf)] : []),
    ...(status.length ? ['', 'Also known, and no reason for this issue on its own:', '', ...status.map((s) => `- ${s}`)] : []),
    '',
    'This issue is kept by `.github/workflows/idp-pin-watch.yml`. It is updated while any is behind, and closed when none is.',
  ].join('\n');
  return {
    pin: `${behind.length} behind`,
    newest: `${rows.length} read`,
    state: behind.length ? 'behind' : failed.length ? 'error' : 'current',
    error: failed.length && !behind.length ? `${failed.length} could not be read` : undefined,
    where: 'the routine pins',
    body,
    news: behind.map(lineOf),
    update: (fresh) => ['Newly behind, or behind a newer release:', '', ...fresh].join('\n'),
    closing: 'Every pin this issue lists is current again.',
  };
}

// ---------------------------------------------------------- issues -------

/** Two issue bodies are the same text, whatever line endings GitHub hands back. */
function sameText(a, b) {
  const plain = (text) => String(text ?? '').replace(/\r\n/g, '\n').trim();
  return plain(a) === plain(b);
}

/** The repository's open issues, one request to GitHub. */
export function openIssues(gh) {
  return JSON.parse(gh(['issue', 'list', '--state', 'open', '--limit', '1000', '--json', 'number,title,body']) || '[]');
}

/**
 * Keeps one issue open, under `title`, while a row is behind: opens it, or
 * brings the one already open up to date; closes it once the row is current.
 * `gh` takes the arguments of the GitHub CLI and returns its output.
 *
 * An edit notifies nobody, so when the newest moved while the issue was open
 * that is also said in a comment. A reworded body with nothing new is edited
 * quietly, and a week with nothing new writes nothing. A row in error, or
 * ahead of every release, touches nothing.
 *
 * THE COMMENT IS SENT BEFORE THE EDIT (2026-12-18). What is new is told from
 * the open issue's body, so the body is the record of what has been said, and
 * it is brought up to date only once the comment has been taken. Edited
 * first, a body whose comment then failed already held the news: the next run
 * found nothing new and sent no comment, and nobody was ever told. A comment
 * that failed now leaves the body as it was, and the next run says it. One
 * that was taken before an edit that failed is said again by the next run:
 * twice, where the other order said it never.
 *
 * `listed` is the open issues; left out, they are read here.
 */
export function keepIssue(result, gh, title = ISSUE_TITLE, listed = openIssues(gh)) {
  const open = listed.filter((issue) => issue.title === title);
  if (result.state === 'behind') {
    const body = result.body ?? issueBody(result);
    if (open.length === 0) {
      gh(['issue', 'create', '--title', title, '--body', body]);
      return 'opened';
    }
    const [issue] = open;
    if (sameText(issue.body, body)) return 'unchanged';
    const number = String(issue.number);
    const news = [].concat(result.news ?? `**${result.newest}**`).filter(Boolean);
    const fresh = news.filter((n) => !String(issue.body ?? '').includes(n));
    if (fresh.length > 0) {
      const update =
        typeof result.update === 'function'
          ? result.update(fresh)
          : (result.update ?? `The pin is ${result.pin}, and upstream's newest release is now **${result.newest}**.`);
      gh(['issue', 'comment', number, '--body', update]);
    }
    gh(['issue', 'edit', number, '--body', body]);
    return 'updated';
  }
  if (result.state === 'current' && open.length > 0) {
    for (const issue of open) {
      gh(['issue', 'close', String(issue.number), '--comment', result.closing ?? closingOf(result.pin)]);
    }
    return 'closed';
  }
  return 'untouched';
}

/**
 * Keeps every row's issue, from one read of the open issues (an outside,
 * read-only check, PERF-4: each row used to list them again). One list
 * serves all because every row has a title of its own: what one row opens,
 * edits or closes is never under another row's title, so no row's writes
 * change what the next one finds. Two rows under one title would break
 * that, and are refused. A list that cannot be read is each row's error,
 * as it was when each row read it.
 */
export function keepIssues(rows, gh) {
  const titles = rows.map((row) => row.title ?? ISSUE_TITLE);
  const twice = titles.find((title, i) => titles.indexOf(title) !== i);
  if (twice !== undefined) throw new Error(`two rows keep the issue titled "${twice}"`);
  let listed;
  try {
    listed = openIssues(gh);
  } catch (error) {
    return rows.map((row) => ({ name: row.name, error: error instanceof Error ? error.message : String(error) }));
  }
  return rows.map((row, i) => {
    try {
      return { name: row.name, outcome: keepIssue(row, gh, titles[i], listed) };
    } catch (error) {
      return { name: row.name, error: error instanceof Error ? error.message : String(error) };
    }
  });
}

// ------------------------------------------------------------ the run ----

async function settle(job, meta) {
  try {
    return { ...meta, ...(await job()) };
  } catch (error) {
    return { ...meta, state: 'error', error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * A row for a pin that went with Trigger.dev (workplan 0167 T9): nothing to
 * watch, and `current`, so `keepIssue` closes the row's issue, if one is
 * still open, with a sentence that says why, once, and then leaves it.
 */
export function removedRow(what) {
  return {
    pin: 'removed in alpha.18',
    newest: '-',
    state: 'current',
    closing: `${what} was removed with Trigger.dev in alpha.18 (workplan 0167 T9): the managed edition's jobs run on pg-boss, so there is no pin left to watch.`,
  };
}

/** Every row, in the order the table prints them. */
export async function watch(repo, net) {
  const own = (key, name) => ({ key, name, title: TITLES[key] });
  const zitadel = await settle(() => zitadelRow(repo, net), own('zitadel', 'identity provider'));
  const trigger = { ...own('trigger', 'Trigger.dev'), ...removedRow('Trigger.dev') };
  const clickhouse = { ...own('clickhouse', 'ClickHouse'), ...removedRow("ClickHouse, Trigger.dev's event store,") };
  const taskNode = { ...own('taskNode', "the tasks' Node"), ...removedRow("The tasks' Trigger.dev base, and its Node,") };
  const pnpm = await settle(() => pnpmRow(repo, net), own('pnpm', 'pnpm'));
  const typescript = await settle(() => typescriptRow(repo, net), own('typescript', 'TypeScript split'));
  // The routine rows settle one by one; this catches only a checkout that lacks a compose file.
  const { rows, status } = await routineRows(repo, net).catch((error) => ({
    rows: [{ name: 'the compose files', where: COMPOSE_FILES.join(', '), state: 'error', error: error instanceof Error ? error.message : String(error) }],
    status: [],
  }));
  const summary = { ...own('routine', 'routine pins'), ...summaryOf(rows, status) };
  return { issues: [zitadel, trigger, clickhouse, taskNode, pnpm, typescript, summary], routine: rows, status };
}

const short = (text) => String(text ?? '').replace(/@sha256:([0-9a-f]{8})[0-9a-f]+/g, '@sha256:$1…');

/** The report as the job's log shows it: one line per row, notes indented under it. */
export function table(report) {
  const entries = [{ cells: ['', 'pinned', 'newest', 'state'], notes: [] }];
  const add = (row, name = row.name) =>
    entries.push({
      cells: [name, short(row.pin), short(row.newest), row.state === 'error' ? 'ERROR' : (row.shown ?? row.state)],
      notes: [...(row.notes ?? []), ...(row.state === 'error' ? [row.error] : [])],
    });
  for (const row of report.issues) if (row.key !== 'routine') add(row);
  const summary = report.issues.find((row) => row.key === 'routine');
  entries.push({ cells: ['routine pins, one issue', '', '', summary?.state ?? ''], notes: [] });
  for (const row of report.routine) add(row, `  ${row.name}`);
  const width = [0, 1, 2].map((i) => Math.max(...entries.map((e) => e.cells[i].length)));
  const out = [];
  for (const { cells, notes } of entries) {
    out.push(cells.map((cell, i) => (i < 3 ? cell.padEnd(width[i]) : cell)).join('  ').trimEnd());
    for (const note of notes) out.push(`      ${short(note)}`);
  }
  for (const line of report.status) out.push(`status: ${line}`);
  return out.join('\n');
}

/** The real network: fetch, git and npm. */
export function realNet() {
  const get = async (url, headers = {}) => {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ownpace-pin-watch', ...headers },
      signal: globalThis.AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status} for ${new URL(url).pathname}`);
    return res;
  };
  const run = (command, args, stdio) => execFileSync(command, args, { encoding: 'utf8', timeout: 120_000, stdio });
  return {
    text: async (url, headers) => (await get(url, headers)).text(),
    json: async (url, headers) => (await get(url, headers)).json(),
    bytes: async (url, headers) => Buffer.from(await (await get(url, headers)).arrayBuffer()),
    // A 404 is an answer, nothing by that tag or digest; registryDigest
    // still refuses it as "named no digest". Any other failure throws.
    digest: async (url, headers = {}) => {
      const res = await fetch(url, {
        method: 'HEAD',
        headers: { 'User-Agent': 'ownpace-pin-watch', ...headers },
        signal: globalThis.AbortSignal.timeout(30_000),
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status} for ${new URL(url).pathname}`);
      return res.headers.get('docker-content-digest') ?? '';
    },
    lsRemote: async (url) => run('git', ['ls-remote', '--tags', '--refs', url]),
    head: async (url) => run('git', ['ls-remote', url, 'HEAD']),
    npm: async (args) => run('npm', args, ['ignore', 'pipe', 'inherit']),
  };
}

/** The checkout, read: a file's text or null, and a directory's names. */
export function repoReader(root) {
  return {
    read: (rel) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), 'utf8') : null),
    list: (rel) => readdirSync(join(root, rel)),
  };
}

async function main(argv) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const report = await watch(repoReader(root), realNet());
  console.log(table(report));
  if (argv.includes('--issue')) {
    const gh = (args) => execFileSync('gh', args, { encoding: 'utf8' });
    for (const kept of keepIssues(report.issues, gh)) {
      if ('error' in kept) {
        console.error(`issue, ${kept.name}: ${kept.error}`);
        process.exitCode = 1;
      } else {
        console.log(`issue, ${kept.name}: ${kept.outcome}`);
      }
    }
  }
  // A row that could not be read says nothing about its pin, and a pin newer
  // than every release is a pre-release, or a tag list read wrong.
  if ([...report.issues, ...report.routine].some((r) => r.state === 'error' || r.state === 'ahead')) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(`idp-pin-watch: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
