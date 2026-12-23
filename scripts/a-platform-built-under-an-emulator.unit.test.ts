// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PLATFORM BUILT UNDER AN EMULATOR: the published images' linux/arm64 halves were built under
 * QEMU on an amd64 runner, and from Node 26.14.0 the emulator killed `pnpm install` now and then
 * (`main`, 2026-12-05 and 06; the owner's yes of 2026-12-06 to building each platform on its own).
 *
 * ## What happened
 *
 * `images.yml` built each image in one leg, linux/amd64 and linux/arm64 together on an amd64
 * runner, the arm64 half under QEMU (`docker/setup-qemu-action`, binfmt `qemu-v10.2.3`). After
 * #2330 moved the four `FROM node:` lines to 26.14.0, three of `main`'s Images runs went red in an
 * arm64 `pnpm install`, "qemu: uncaught target signal 4 (Illegal instruction)", exit 132: #3451
 * (web, its first attempt; the second was green), #3452 (worker) and #3458 (api and web). amd64,
 * never emulated, did not fail, and a pull request built amd64 alone, so none of it showed before a
 * merge. The emulator, not the Dockerfile: the same commit built on a re-run.
 *
 * ## What changed
 *
 * - Each image builds once per platform, on a runner of that platform (`ubuntu-24.04`,
 *   `ubuntu-24.04-arm`), on a pull request too, so the arm64 half is proven before the merge that
 *   publishes it. On the publish path a leg pushes its platform by digest alone, with no tag, and
 *   hands the digest on as an artifact; each platform keeps a registry cache of its own.
 * - `publish`, one leg per image once every leg of `build` is done, joins the two digests under the
 *   image's tags (`docker buildx imagetools create`), refuses an index without both platforms, reads
 *   it back by its digest, then signs it and reads its SBOMs back
 *   (an-image-that-carries-no-list-of-itself). One platform that did not build leaves every
 *   image's tags where they were.
 * - No workflow sets up an emulator any more, and the pin watch's binfmt row went with the pin.
 *
 * ## The index that was signed is the one the tags name (workplan 0146 T2, 2026-12-23)
 *
 * Until 2026-12-23 `publish` read the index back by its `sha-<commit>` tag and signed the digest
 * that answered. `main`'s run publishes that tag for every commit, so on a release it existed
 * already, and on `v0.2.0-alpha.41` (Images #3714) ghcr still answered it with `main`'s index a
 * second or two after the push, for `api`, `web` and `selfhost`. `main`'s index was signed a second
 * time, its SBOMs were attached to the release, and what the version tag names had no signature:
 * Release's verify refused it (#89). `worker`'s first read failed and its second came 30 seconds
 * later, which is why it alone was right. Now the digest is the sum of the index's own bytes, which
 * `imagetools create --dry-run` prints; nothing takes a digest from a tag; and the last step asks
 * every tag which index it names, until it is the one that was signed.
 *
 * ## What this test holds
 *
 * No workflow runs `docker/setup-qemu-action`, a binfmt image or qemu-user-static, and the step
 * images.yml ran until 2026-12-06 is refused when put back. images.yml's legs build one platform
 * each, on the runner of that platform, for exactly the platforms the SBOM files are named after,
 * and push by digest only; `publish` joins the digests `build` hands over, for the same images.
 * The hand-off, the join and the check of the tags run here, by bash, against a stand-in `docker`,
 * the last two against a registry that still answers a tag with the index before.
 */

import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { SBOM_PLATFORMS } from './image-sbom.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const WORKFLOWS = readdirSync(join(ROOT, '.github/workflows'))
  .filter((f) => /\.ya?ml$/.test(f))
  .map((f) => `.github/workflows/${f}`);

type Step = { name?: string; id?: string; if?: string; uses?: string; run?: string; env?: Record<string, string>; with?: Record<string, unknown> };
type Matrix = { image?: string[]; arch?: string[]; include?: Array<Record<string, string>> };
type Job = { needs?: string | string[]; if?: string; 'runs-on'?: string; steps: Step[]; strategy?: { matrix?: Matrix } };
const workflow = parse(read('.github/workflows/images.yml')) as { jobs: Record<string, Job> };
const build = workflow.jobs['build']!;
const publish = workflow.jobs['publish']!;
const stepNamed = (job: Job, name: RegExp): Step => {
  const step = job.steps.find((s) => name.test(s.name ?? ''));
  expect(step, String(name)).toBeDefined();
  return step!;
};

/** What sets up an emulator for another platform: the action, and the images that register QEMU. */
const EMULATORS: ReadonlyArray<RegExp> = [/\bdocker\/setup-qemu-action@/, /\btonistiigi\/binfmt\b/, /\bqemu-user-static\b/];

/** Each line of a workflow, comments aside, that sets up an emulator. */
function emulators(file: string, text: string): string[] {
  return text
    .split('\n')
    .map((line, i) => ({ line, at: i + 1 }))
    .filter(({ line }) => !/^\s*#/.test(line) && EMULATORS.some((e) => e.test(line)))
    .map(({ line, at }) => `${file}:${at}: ${line.trim()}`);
}

describe('no workflow builds a platform under an emulator', () => {
  it('found the workflows, and none sets one up', () => {
    expect(WORKFLOWS.length).toBeGreaterThan(10);
    expect(
      WORKFLOWS.flatMap((file) => emulators(file, read(file))),
      'QEMU killed `pnpm install` in an arm64 build on main (Images #3451, #3452, #3458): build that platform on a runner of its own',
    ).toEqual([]);
  });

  it('refuses the step images.yml ran until 2026-12-06, put back before its BuildKit', () => {
    const before = read('.github/workflows/images.yml');
    const buildx = /\n( +)- uses: docker\/setup-buildx-action@/;
    expect(buildx.test(before), 'images.yml has no setup-buildx-action step').toBe(true);
    const qemu = (indent: string): string =>
      `\n${indent}- uses: docker/setup-qemu-action@99012661954931238ded8c8b007157a8430204e1 # v4.4.0\n` +
      `${indent}  with:\n` +
      `${indent}    image: docker.io/tonistiigi/binfmt:qemu-v10.2.3@sha256:400a4873b838d1b89194d982c45e5fb3cda4593fbfd7e08a02e76b03b21166f0`;
    const after = before.replace(buildx, (all, indent: string) => `${qemu(indent)}${all}`);
    expect(after).not.toBe(before);
    expect(emulators('images.yml', after).map((l) => l.replace(/^images\.yml:\d+: /, ''))).toEqual([
      '- uses: docker/setup-qemu-action@99012661954931238ded8c8b007157a8430204e1 # v4.4.0',
      'image: docker.io/tonistiigi/binfmt:qemu-v10.2.3@sha256:400a4873b838d1b89194d982c45e5fb3cda4593fbfd7e08a02e76b03b21166f0',
    ]);
    // A comment that names it is history, not a step.
    expect(emulators('images.yml', '      # docker/setup-qemu-action@… ran tonistiigi/binfmt until 2026-12-06\n')).toEqual([]);
  });
});

describe('images.yml: each platform on a runner of its own, joined under the tags by `publish`', () => {
  it('builds one platform per leg, on the runner of that platform, for the platforms the SBOM files are named after', () => {
    const matrix = build.strategy?.matrix ?? {};
    expect(matrix.arch).toEqual(SBOM_PLATFORMS.map((p) => p.replace(/^linux\//, '')));
    expect(matrix.include).toEqual([
      { arch: 'amd64', runner: 'ubuntu-24.04' },
      { arch: 'arm64', runner: 'ubuntu-24.04-arm' },
    ]);
    expect(build['runs-on']).toBe('${{ matrix.runner }}');
    const builds = build.steps.filter((s) => (s.uses ?? '').startsWith('docker/build-push-action@'));
    expect(builds).toHaveLength(2);
    for (const s of builds) {
      expect(s.with?.['platforms']).toBe('linux/${{ matrix.arch }}');
      // Pushed by digest on the publish path, never under a tag: `publish` names it.
      expect(s.with?.['tags']).toBeUndefined();
      expect(s.with?.['push']).toBeUndefined();
      expect(s.with?.['outputs']).toBe(
        "${{ github.event_name != 'pull_request' && format('type=image,name=ghcr.io/robbes/ownpace-{0},push-by-digest=true,name-canonical=true,push=true', matrix.image) || '' }}",
      );
      // A cache per platform, so the two legs never overwrite each other's.
      expect(s.with?.['cache-from']).toBe('type=registry,ref=ghcr.io/robbes/ownpace-${{ matrix.image }}:buildcache-${{ matrix.arch }}');
      expect(String(s.with?.['cache-to'])).toContain("buildcache-{1},mode=max', matrix.image, matrix.arch)");
    }
  });

  it('joins exactly what the legs hand over: every image, both platforms, after every leg, on the publish path only', () => {
    expect(publish.needs).toBe('build');
    expect(publish.if).toBe("github.event_name != 'pull_request'");
    expect(publish.strategy?.matrix?.image).toEqual(build.strategy?.matrix?.image);
    const keep = stepNamed(build, /^Keep this platform's digest/);
    const hand = stepNamed(build, /^Hand the digest to the join/);
    for (const s of [keep, hand]) expect(s.if).toBe("github.event_name != 'pull_request'");
    expect(keep.env).toMatchObject({ BUILT_DIGEST: '${{ steps.build_retry.outputs.digest || steps.build_attempt.outputs.digest }}', ARCH: '${{ matrix.arch }}' });
    expect(hand.with).toMatchObject({
      name: 'image-digest-${{ matrix.image }}-${{ matrix.arch }}-${{ github.sha }}',
      path: '${{ runner.temp }}/digests/${{ matrix.arch }}',
      'if-no-files-found': 'error',
      overwrite: true,
    });
    const take = publish.steps.find((s) => (s.uses ?? '').startsWith('actions/download-artifact@'));
    expect(take?.with).toMatchObject({ pattern: 'image-digest-${{ matrix.image }}-*-${{ github.sha }}', path: '${{ runner.temp }}/digests', 'merge-multiple': true });
    const join = stepNamed(publish, /^Join the two platforms/);
    expect(join.id).toBe('join');
    expect(join.env).toMatchObject({ IMAGE: '${{ matrix.image }}', META_JSON: '${{ steps.meta.outputs.json }}' });
    expect(publish.steps.findIndex((s) => s === take)).toBeLessThan(publish.steps.indexOf(join));
  });

  const AMD = `sha256:${'a1'.repeat(32)}`;
  const ARM = `sha256:${'b2'.repeat(32)}`;
  /** The index `main`'s run published for the same commit, which a registry that lags still answers. */
  const BEFORE = `sha256:${'c3'.repeat(32)}`;
  const REPO = 'ghcr.io/robbes/ownpace-api';
  const ON_MAIN = { tags: [`${REPO}:edge`, `${REPO}:sha-7711a05`], labels: {} };
  const ON_A_TAG = { tags: [`${REPO}:0.2.0-alpha.41`, `${REPO}:sha-7711a05`], labels: {} };
  /** The bytes of an index as buildx makes it, and prints with a newline under `--dry-run`: each platform's image and its attestation. */
  const index = (arches: string[]): string =>
    JSON.stringify(
      {
        schemaVersion: 2,
        mediaType: 'application/vnd.oci.image.index.v1+json',
        manifests: arches.flatMap((arch, i) => [
          { mediaType: 'application/vnd.oci.image.manifest.v1+json', digest: `sha256:${String(i).repeat(64)}`, size: 1000, platform: { architecture: arch, os: 'linux' } },
          { mediaType: 'application/vnd.oci.image.manifest.v1+json', digest: `sha256:${String(i + 5).repeat(64)}`, size: 800, platform: { architecture: 'unknown', os: 'unknown' } },
        ]),
      },
      null,
      2,
    );
  const sum = (bytes: string): string => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
  const BOTH = index(['amd64', 'arm64']);

  /** The hand-off, run by bash: what it writes for the join, and what it says. */
  function keep(digest: string, arch: string) {
    const dir = mkdtempSync(join(tmpdir(), 'image-digest-keep-'));
    try {
      const run = spawnSync('bash', ['-c', stepNamed(build, /^Keep this platform's digest/).run!], {
        cwd: ROOT,
        encoding: 'utf8',
        env: { PATH: process.env.PATH ?? '', RUNNER_TEMP: dir, BUILT_DIGEST: digest, ARCH: arch },
      });
      let written: string | null = null;
      try {
        written = readFileSync(join(dir, 'digests', arch), 'utf8');
      } catch {
        written = null;
      }
      return { status: run.status, said: `${run.stdout}${run.stderr}`, written };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  /**
   * A step of `publish`, run by bash with a stand-in `docker` and `sleep` that log what they are asked. `docker`
   * prints `bytes` for a dry-run create, and for an inspect by digest the digest asked, as a registry does for
   * content it holds. A tag answers the digests of `answers` in turn, the last of them from then on: '' is a read
   * that fails.
   */
  function published(step: RegExp, { digests = {}, bytes = BOTH, answers = [BEFORE], meta = ON_MAIN, env = {} }: { digests?: Record<string, string>; bytes?: string; answers?: string[]; meta?: object; env?: Record<string, string> }) {
    const dir = mkdtempSync(join(tmpdir(), 'image-publish-'));
    try {
      const bin = join(dir, 'bin');
      mkdirSync(bin);
      writeFileSync(join(dir, 'index.json'), `${bytes}\n`);
      writeFileSync(join(dir, 'answers'), `${answers.join('\n')}\n`);
      writeFileSync(
        join(bin, 'docker'),
        [
          '#!/bin/bash',
          `echo "$*" >> "${dir}/docker.log"`,
          'case "$*" in',
          `  *"imagetools create --dry-run"*) cat "${dir}/index.json" ;;`,
          '  *"imagetools inspect"*"@sha256:"*) ref="$4"; echo "{\\"digest\\":\\"${ref#*@}\\"}" ;;',
          '  *"imagetools inspect"*)',
          `    answer="$(head -n 1 "${dir}/answers")"`,
          `    if [ "$(wc -l < "${dir}/answers")" -gt 1 ]; then sed -i 1d "${dir}/answers"; fi`,
          '    if [ -z "$answer" ]; then echo "not found" >&2; exit 1; fi',
          '    echo "{\\"digest\\":\\"${answer}\\"}" ;;',
          'esac',
          '',
        ].join('\n'),
      );
      writeFileSync(join(bin, 'sleep'), `#!/bin/sh\necho "$1" >> "${dir}/sleep.log"\n`);
      for (const tool of ['docker', 'sleep']) chmodSync(join(bin, tool), 0o755);
      mkdirSync(join(dir, 'digests'));
      for (const [arch, digest] of Object.entries(digests)) writeFileSync(join(dir, 'digests', arch), `${digest}\n`);
      writeFileSync(join(dir, 'output'), '');
      const run = spawnSync('bash', ['-c', stepNamed(publish, step).run!], {
        cwd: ROOT,
        encoding: 'utf8',
        env: { PATH: `${bin}:${process.env.PATH ?? ''}`, RUNNER_TEMP: dir, IMAGE: 'api', META_JSON: JSON.stringify(meta), GITHUB_OUTPUT: join(dir, 'output'), ...env },
      });
      const logged = (file: string): string[] => {
        try {
          return readFileSync(join(dir, file), 'utf8').trim().split('\n');
        } catch {
          return [];
        }
      };
      return { status: run.status, said: `${run.stdout}${run.stderr}`, docker: logged('docker.log'), slept: logged('sleep.log'), output: readFileSync(join(dir, 'output'), 'utf8') };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const JOIN = /^Join the two platforms/;
  const TAGS = /^Every tag names the index that was signed$/;

  it('hands on the digest its leg pushed, and refuses anything that is not one', () => {
    expect(keep(AMD, 'amd64')).toMatchObject({ status: 0, written: `${AMD}\n` });
    for (const wrong of ['', 'sha256:a1a1', `${ARM} `, `sha512:${'a'.repeat(128)}`]) {
      const got = keep(wrong, 'arm64');
      expect(got.status, JSON.stringify(wrong)).toBe(1);
      expect(got.said).toMatch(/::error::No image digest from either build attempt .*nothing was pushed for linux\/arm64/);
      expect(got.written).toBeNull();
    }
  });

  it('joins the two platforms under every tag the metadata names, and hands on the sum of the index it pushed', () => {
    const got = published(JOIN, { digests: { amd64: AMD, arm64: ARM } });
    expect(got.status, got.said).toBe(0);
    const tags = `--tag ${REPO}:edge --tag ${REPO}:sha-7711a05 ${REPO}@${AMD} ${REPO}@${ARM}`;
    expect(got.docker).toEqual([
      `buildx imagetools create --dry-run ${tags}`,
      `buildx imagetools create ${tags}`,
      `buildx imagetools inspect ${REPO}@${sum(BOTH)} --format {{json .Manifest}}`,
    ]);
    expect(got.output).toBe(`digest=${sum(BOTH)}\n`);
    // On a tag: the version and the sha- tag, never `latest` (metadata-action withholds it from a pre-release).
    const tag = published(JOIN, { digests: { amd64: AMD, arm64: ARM }, meta: ON_A_TAG });
    expect(tag.status, tag.said).toBe(0);
    expect(tag.docker[1]).toBe(`buildx imagetools create --tag ${REPO}:0.2.0-alpha.41 --tag ${REPO}:sha-7711a05 ${REPO}@${AMD} ${REPO}@${ARM}`);
  });

  it('takes no digest from a tag: a registry that still answers sha-<commit> with main’s index changes nothing that is signed (alpha.41)', () => {
    const got = published(JOIN, { digests: { amd64: AMD, arm64: ARM }, meta: ON_A_TAG, answers: [BEFORE] });
    expect(got.status, got.said).toBe(0);
    expect(got.output).toBe(`digest=${sum(BOTH)}\n`);
    expect(got.output).not.toContain(BEFORE);
    // Nor does any step before the last: a digest that a later step signs or reads is the join's output.
    const last = publish.steps.indexOf(stepNamed(publish, TAGS));
    for (const s of publish.steps.slice(0, last)) expect(s.run ?? '', s.name).not.toMatch(/imagetools inspect "\$(own|tag)"/);
    for (const name of [/^Sign the published image/, /^Read the image's own SBOM back/, TAGS]) {
      expect(stepNamed(publish, name).env, String(name)).toMatchObject({ BUILT_DIGEST: '${{ steps.join.outputs.digest }}' });
    }
  });

  it('refuses to join without both digests, without one sha- tag, or into an index short of a platform, before a tag moves', () => {
    const half = published(JOIN, { digests: { amd64: AMD } });
    expect(half.status).toBe(1);
    expect(half.said).toMatch(/::error::build handed over no linux\/arm64 digest for ownpace-api/);
    expect(half.docker).toEqual([]);
    const garbled = published(JOIN, { digests: { amd64: AMD, arm64: 'sha256:b2' } });
    expect(garbled.status).toBe(1);
    expect(garbled.docker).toEqual([]);
    const untagged = published(JOIN, { digests: { amd64: AMD, arm64: ARM }, meta: { tags: [`${REPO}:edge`] } });
    expect(untagged.status).toBe(1);
    expect(untagged.said).toMatch(/::error::the metadata names no tag, or not one sha- tag, for ownpace-api/);
    expect(untagged.docker).toEqual([]);
    const short = published(JOIN, { digests: { amd64: AMD, arm64: ARM }, bytes: index(['amd64']) });
    expect(short.status).toBe(1);
    expect(short.said).toMatch(/::error::the index of ownpace-api would hold 'linux\/amd64', not both platforms: nothing was pushed under a tag\./);
    expect(short.docker.filter((c) => !c.includes('--dry-run'))).toEqual([]);
    expect(short.output).toBe('');
  });

  it('asks every tag which index it names, last, and waits while the registry still answers the one before', () => {
    expect(publish.steps.at(-1)).toBe(stepNamed(publish, TAGS));
    expect(stepNamed(publish, TAGS).env).toEqual({ BUILT_DIGEST: '${{ steps.join.outputs.digest }}', META_JSON: '${{ steps.meta.outputs.json }}' });
    const signed = sum(BOTH);
    const fresh = published(TAGS, { answers: [signed], env: { BUILT_DIGEST: signed } });
    expect(fresh.status, fresh.said).toBe(0);
    expect(fresh.docker).toEqual(ON_MAIN.tags.map((t) => `buildx imagetools inspect ${t} --format {{json .Manifest}}`));
    expect(fresh.slept).toEqual([]);
    // The first tag answers the index before, then nothing, then the one that was signed; the second at once.
    const lagging = published(TAGS, { answers: [BEFORE, '', signed], meta: ON_A_TAG, env: { BUILT_DIGEST: signed } });
    expect(lagging.status, lagging.said).toBe(0);
    expect(lagging.slept).toEqual(['10', '20']);
    expect(lagging.docker).toHaveLength(4);
    expect(lagging.said).toContain(`${REPO}:sha-7711a05 is ${signed}`);
  });

  it('fails when a tag still names another index after three minutes: whoever pulls it gets that one, unsigned here', () => {
    const signed = sum(BOTH);
    const stale = published(TAGS, { answers: [BEFORE], meta: ON_A_TAG, env: { BUILT_DIGEST: signed } });
    expect(stale.status).toBe(1);
    expect(stale.slept.map(Number).reduce((a, b) => a + b, 0)).toBe(180);
    expect(stale.said).toContain(`::error::${REPO}:0.2.0-alpha.41 names '${BEFORE}' three minutes after the join, not ${signed}, which was signed.`);
    // An empty digest from the join is no match for a tag that cannot be read.
    expect(published(TAGS, { answers: [''], env: { BUILT_DIGEST: '' } }).status).toBe(1);
  });
});
