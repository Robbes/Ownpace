#!/usr/bin/env node
// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE RELEASE AN UPGRADE STARTS FROM, named the same way every night (workplan
 * 0179 T5). The upgrade gate in `.github/workflows/e2e.yml` starts the release
 * this prints, by digest and signature, and upgrades it to the build it runs on.
 * `scripts/the-release-an-upgrade-starts-from.unit.test.ts` holds the rules:
 *
 *  - the releases are `CHANGELOG.md`'s `## [x.y.z]` headings, newest first;
 *  - a release counts once its tag `v<x.y.z>` is published on the repository
 *    (`git ls-remote --tags origin`), so a changelog folded before its tag is
 *    passed over, not guessed at;
 *  - a release whose tag is this very commit is this build: on the night after
 *    a release, on the tagged commit, the gate starts from the release before
 *    it, and never upgrades a build onto itself;
 *  - a release whose image was published without a signature is named in
 *    `PUBLISHED_UNSIGNED`, with the reason, and passed over: the check of the
 *    signature refuses its image, for an operator as for the gate;
 *  - the image is named after the repository's name at that release (ADR-0040).
 *
 * Nothing here reads a clock or a registry listing: the same checkout and the
 * same tags give the same answer.
 *
 * Usage, from any directory:
 *
 *   node scripts/previous-release.mjs
 *
 * With `--last-on-postgresql-18` it names instead the release the carry-over
 * leg starts from (workplan 0181 T9): the last release whose appliance wrote
 * PostgreSQL 18, by name, refused once `scripts/release-line.json` no longer
 * supports an upgrade from it (D4 (a)), when the leg goes with the carry-over.
 *
 * Prints one line of JSON: `{ version, tag, commit, image, skipped }`. Exit 1,
 * naming every release it passed over and why, when none is left. The tags and
 * the head can be given in PREVIOUS_RELEASE_TAGS (ls-remote's output) and
 * PREVIOUS_RELEASE_HEAD; otherwise they are asked of git, and the head is
 * GITHUB_SHA where the workflow sets it.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** A released heading: `## [x.y.z]` or `## [x.y.z-pre]`, at the start of a line. */
const RELEASED = /^## \[(\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)\]/gm;

/** The versions a changelog has released, newest first, as it lists them. */
export function releasesIn(changelog) {
  return [...changelog.matchAll(RELEASED)].map((m) => m[1]);
}

/**
 * Each tag's commit, from `git ls-remote --tags` output: an annotated tag's
 * peeled line (`^{}`) wins over the tag object's own.
 */
export function tagCommitsFrom(lsRemote) {
  const tags = new Map();
  const peeled = new Map();
  for (const line of lsRemote.split('\n')) {
    const m = /^([0-9a-f]{40})\s+refs\/tags\/(.+?)(\^\{\})?$/.exec(line.trim());
    if (!m) continue;
    (m[3] ? peeled : tags).set(m[2], m[1]);
  }
  for (const [tag, commit] of peeled) tags.set(tag, commit);
  return tags;
}

/** The image a release was published as: renamed after 0.1.0-rc (ADR-0040). */
export function registryFor(version) {
  return /^0\.1\.0-rc\./.test(version) ? 'ghcr.io/robbes/open-migrate-selfhost' : 'ghcr.io/robbes/ownpace-selfhost';
}

/**
 * THE RELEASES WHOSE APPLIANCE IMAGE WAS PUBLISHED WITHOUT A SIGNATURE, by
 * version, each with the reason. `deploy/selfhost/README.md` has an operator
 * check the signature before anything runs, and the gate does the same, so no
 * upgrade starts from one of these. The gate starts from the release before
 * it, and says so. The migrations of the one passed over run all the same:
 * they are in this build's chain.
 *
 * Named by hand, and never found out by asking the registry. A release without
 * a signature is a fault, which Release's own `verify` reports; a gate that
 * walked round it unasked would hide the next one.
 *
 * An entry is for nothing once a newer release is published, and the guard asks
 * for it to go when two have followed.
 */
export const PUBLISHED_UNSIGNED = {
  '0.2.0-alpha.41':
    "images.yml read the index back by the commit's own tag, which main's run had written, and signed that older index a second time (0146 T2)",
};

/**
 * The newest release whose tag is published, is not `head` and has a signed image.
 * Throws, naming what it passed over, when none is left.
 */
export function previousRelease({ versions, tags, head, unsigned = PUBLISHED_UNSIGNED }) {
  const skipped = [];
  for (const version of versions) {
    const tag = `v${version}`;
    const commit = tags.get(tag);
    if (!commit) {
      skipped.push({ version, why: 'no tag published' });
      continue;
    }
    if (commit === head) {
      skipped.push({ version, why: 'its tag is this build' });
      continue;
    }
    if (Object.hasOwn(unsigned, version)) {
      skipped.push({ version, why: `its image was published unsigned: ${unsigned[version]}` });
      continue;
    }
    return { version, tag, commit, image: `${registryFor(version)}:${version}`, skipped };
  }
  const passed = skipped.map((s) => `${s.version}: ${s.why}`).join('; ') || 'the changelog names none';
  throw new Error(`There is no published release before this build to upgrade from (${passed}).`);
}

/**
 * The last release whose appliance wrote PostgreSQL 18 (PGlite 0.5); alpha.28,
 * on PGlite 0.6, carries its directory over to 19 at its first start (0181).
 */
export const LAST_RELEASE_ON_POSTGRESQL_18 = '0.2.0-alpha.27';

/**
 * The release the carry-over leg starts from (workplan 0181 T9): the last
 * release on PostgreSQL 18, whatever the newest release is, for as long as D4
 * keeps the carry-over, that is while the release line's oldest supported
 * ledger release is that one or older. Throws once the line has moved past
 * it, or when its tag is not published.
 */
export function carryOverRelease({ tags, head, line }) {
  const version = LAST_RELEASE_ON_POSTGRESQL_18;
  const tag = `v${version}`;
  const last = line.releases.indexOf(tag);
  if (last < 0) throw new Error(`The release line does not name ${tag}, the last release on PostgreSQL 18.`);
  const oldest = line.releases.indexOf(line.oldestSupported.ledger);
  if (oldest < 0) throw new Error(`The release line does not name its oldest supported ledger release, ${line.oldestSupported.ledger}.`);
  if (oldest > last) {
    throw new Error(
      `D4 has ended the carry-over: the release line's oldest supported ledger release is ${line.oldestSupported.ledger}, ` +
        `after ${tag}, the last release on PostgreSQL 18. No supported upgrade starts on 18, so remove this leg with ` +
        'the carry-over itself (workplan 0181 T8).',
    );
  }
  const commit = tags.get(tag);
  if (!commit) throw new Error(`${tag}, the last release on PostgreSQL 18, is not published as a tag, so there is nothing to start from.`);
  if (commit === head) throw new Error(`${tag} is this build, so it cannot be upgraded onto itself.`);
  return { version, tag, commit, image: `${registryFor(version)}:${version}`, skipped: [] };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const lsRemote =
      process.env.PREVIOUS_RELEASE_TAGS ??
      execFileSync('git', ['ls-remote', '--tags', 'origin', 'refs/tags/v*'], { cwd: root, encoding: 'utf8' });
    const head =
      process.env.PREVIOUS_RELEASE_HEAD ??
      process.env.GITHUB_SHA ??
      execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    const tags = tagCommitsFrom(lsRemote);
    const release = process.argv.includes('--last-on-postgresql-18')
      ? carryOverRelease({ tags, head, line: JSON.parse(readFileSync(join(root, 'scripts', 'release-line.json'), 'utf8')) })
      : previousRelease({ versions: releasesIn(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')), tags, head });
    process.stdout.write(`${JSON.stringify(release)}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
}
