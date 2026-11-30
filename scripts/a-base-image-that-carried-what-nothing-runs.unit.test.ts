// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A BASE IMAGE THAT CARRIED WHAT NOTHING RUNS (workplan 0146 T12).
 *
 * The api, selfhost and web images built `FROM node:24.22.1-slim`. The bare
 * `-slim` tag is Debian 12 ("bookworm"), and on 2026-10-25 Trivy 0.76.1 read 1
 * critical and 61 high findings in it, on amd64 and arm64 alike. Two things in
 * that count were never chosen:
 *
 * - **Which Debian.** `node:24.22.1-trixie-slim`, Debian 13.7, read 0 and 48
 *   the same day, and its `/usr/local/bin/node` is the same file, byte for byte
 *   (sha256 `e32e2d16…` on amd64, `c8c57216…` on arm64, read out of both
 *   images' layers). A tag without a codename is whichever Debian the Node
 *   images make their default, so the release under every image could move, or
 *   stay behind, without a line in a diff.
 * - **npm and corepack in the runtime.** Five of the highs were npm's own
 *   bundled undici, brace-expansion and http-cache-semantics, under
 *   `/usr/local/lib/node_modules/npm`. Nothing in the api or selfhost container
 *   runs a package manager: CMD and the HEALTHCHECK are `node`, the smoke
 *   gate's `docker exec` probes were `printenv` and `node -e` (until 0146 T13,
 *   which reads the variables from Docker instead), and no script or
 *   doc execs npm, npx, pnpm, yarn or corepack into either. Removed, the base
 *   reads 0/43 (the trixie image with a layer of the same removals, scanned
 *   from an OCI layout, both architectures), and none of the 43 has a Debian
 *   fix.
 *
 * So this file holds:
 *
 * 1. Every `FROM node:` line in `apps/*\/Dockerfile` is one string, tag and
 *    digest. The managed tasks' prebuilt base builds on the API's line
 *    (`apps/worker/task-image/Dockerfile`), the Windows payload ships the version of
 *    the selfhost's (`scripts/package-appliance.mjs`), and the web bundle is
 *    built on the third. Two of the three said "the same node tag and digest"
 *    in a comment, and nothing compared them.
 * 2. That string names its Debian release (`-<codename>-slim`), and the release
 *    is not bookworm. Dependabot keeps the suffix when it moves the tag, so a
 *    new Debian is an edit somebody makes.
 * 3. The selfhost runtime stage carries no package manager. Since 2026-11-06
 *    it is distroless (workplan 0119 §3 item 12), which ships none and can run
 *    no RUN to bring one; on the Node base, as until then, it removes every
 *    package manager the base image and the base stage's `corepack enable`
 *    put there, in one RUN before `USER` (as root, which owns them). Either
 *    way nothing after puts one back.
 * 4. What runs in that container runs `node` (by any path) and no package
 *    manager: the stage's ENTRYPOINT (else CMD) and HEALTHCHECK, and the
 *    `command`, `entrypoint` and `healthcheck` of every compose service built
 *    from its Dockerfile (`deploy/selfhost/compose.yml`'s `app`), in every
 *    compose file of its directory, overrides included. That is what makes 3
 *    safe.
 * 5. The one RUN that brings pnpm to the stage built FROM that line is one
 *    string in all three files: `npm install -g --omit=dev corepack@<x.y.z>
 *    && corepack enable`, the version exact. The Node image ships no corepack
 *    since Node 25 ("build: stop distributing Corepack", CHANGELOG_V25), so
 *    when the line moved to `node:26.13.0-trixie-slim` on 2026-10-31 (workplan
 *    0119 §2.4) the bare `RUN corepack enable` the three stages had stopped
 *    every build at `corepack: command not found`. The corepack that replaces
 *    it is a pin nothing else moves: Dependabot's docker updater reads FROM
 *    lines, never a RUN, and its npm updater never reads a Dockerfile. So it
 *    moves by hand, in all three at once (0119 §2.4), and three copies that
 *    drift would build three images with three package managers. `--omit=dev`
 *    is what `an-image-that-shipped-what-it-never-runs` asks of an npm install
 *    in a stage the API's runtime takes files from (corepack has no
 *    dependencies, so it installs the same thing). No runtime stage takes it
 *    from the base stage any more: the selfhost's removed it with the rest
 *    until 2026-11-06 (3).
 *
 * The api's runtime stage did the same until 0146 T13 put it on distroless
 * (`gcr.io/distroless/nodejs24-debian13:nonroot`), which carries Node and no
 * package manager at all, nor a shell to run a RUN with; its build stage still
 * builds FROM the Node line held by 1 and 2, and
 * `scripts/an-api-image-with-nothing-to-exec.unit.test.ts` holds the rest. The
 * selfhost's followed on 2026-11-06, on the same line
 * (`scripts/an-appliance-with-nothing-to-exec.unit.test.ts`).
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

/**
 * The images whose runtime runs our code with Node, held here: the selfhost's,
 * distroless since 2026-11-06, and so with no package manager to remove; on
 * the Node image it would have to remove them. The api's runtime is distroless
 * since 0146 T13 and held by scripts/an-api-image-with-nothing-to-exec.unit.test.ts.
 */
const NODE_RUNTIMES = ['apps/selfhost/Dockerfile'];

/**
 * Distroless at its `nonroot` tag by digest: no shell or package manager.
 * `base-nossl` since 2026-11-30, which carries no Node either: the runtime's is
 * the build stage's binary alone, copied in from the `node-runtime` stage
 * (apps/api/Dockerfile), with no npm or corepack beside it.
 */
const DISTROLESS = /^gcr\.io\/distroless\/base-nossl-debian\d+:nonroot@sha256:[0-9a-f]{64}$/;

/**
 * What the base image and `corepack enable` install that runs a package manager.
 * Read out of `node:24.22.1-trixie-slim`'s layers on 2026-10-25: npm and corepack
 * under /usr/local/lib/node_modules, the npm, npx, corepack, yarn and yarnpkg
 * links in /usr/local/bin, and yarn 1 in /opt/yarn-v1.22.22. `corepack enable`
 * adds the pnpm and pnpx links and points yarn's at itself. `nodejs` is a link
 * to node, and stays. `node:26.13.0-trixie-slim` (read 2026-10-31, both
 * architectures) has only npm under /usr/local/lib/node_modules and the npm
 * and npx links, no corepack and no yarn; the base stage's
 * `npm install -g --omit=dev corepack@…` puts corepack there, with its
 * corepack, pnpm, pnpx, yarn and yarnpkg links, so the list is the same.
 *
 * The global-modules directory is removed whole, not npm and corepack in it by
 * name. Named, a base stage that installs a package manager with
 * `npm install -g` (the way to get one once the Node image ships no corepack,
 * from Node 25) left its package there while every line here still held:
 * `RUN npm install -g pnpm@…` in place of `corepack enable` kept this file
 * green with `/usr/local/lib/node_modules/pnpm` in the runtime image.
 */
const PACKAGE_MANAGERS = [
  '/usr/local/lib/node_modules',
  '/usr/local/bin/npm',
  '/usr/local/bin/npx',
  '/usr/local/bin/corepack',
  '/usr/local/bin/pnpm',
  '/usr/local/bin/pnpx',
  '/usr/local/bin/yarn',
  '/usr/local/bin/yarnpkg',
  '/opt/yarn-v*',
];

/** A package manager named as a command. */
const RUNS_A_PACKAGE_MANAGER = /(?:^|[\s"'[,;&|(/])(?:npm|npx|pnpm|pnpx|yarn|yarnpkg|corepack)(?=$|[\s"',;&|)\]])/;

type Instruction = { op: string; args: string };
type Stage = { name: string; base: string; body: Instruction[] };

/**
 * A Dockerfile's stages, in order, each with its instructions. Comment lines go
 * first, as Docker drops them before it joins continued lines.
 */
function stagesOf(text: string): Stage[] {
  const logical = text
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n')
    .replace(/\\\r?\n/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const out: Stage[] = [];
  for (const line of logical) {
    const [, keyword = '', args = ''] = /^(\S+)\s*(.*)$/.exec(line) ?? [];
    const op = keyword.toUpperCase();
    if (op === 'FROM') {
      const words = args.split(/\s+/).filter((w) => !w.startsWith('--'));
      const as = words.findIndex((w) => w.toUpperCase() === 'AS');
      out.push({ name: as >= 0 ? words[as + 1]! : String(out.length), base: words[0]!, body: [] });
      continue;
    }
    out.at(-1)?.body.push({ op, args });
  }
  return out;
}

/** Every `FROM node:…` image in every app's Dockerfile, found rather than listed. */
function nodeBases(): ReadonlyArray<{ dockerfile: string; image: string }> {
  return readdirSync(join(ROOT, 'apps'))
    .map((app) => `apps/${app}/Dockerfile`)
    .filter((p) => existsSync(join(ROOT, p)))
    .flatMap((dockerfile) =>
      stagesOf(read(dockerfile))
        .filter((s) => s.base.startsWith('node:'))
        .map((s) => ({ dockerfile, image: s.base })),
    );
}

/** The paths one RUN removes with `rm`, or none. */
function removedBy(run: string): string[] {
  return run
    .split(/&&|\|\||;/)
    .map((command) => command.trim().split(/\s+/))
    .filter((words) => words[0] === 'rm')
    .flatMap((words) => words.slice(1).filter((w) => !w.startsWith('-')));
}

/** The program an exec-form (`["node", …]`) or shell-form (`node …`) command starts. */
function programOf(command: string): string | undefined {
  const trimmed = command.trim();
  if (trimmed.startsWith('[')) return (JSON.parse(trimmed) as string[])[0];
  return trimmed.split(/\s+/)[0];
}

describe('one Node base, on a named Debian release', () => {
  const bases = nodeBases();

  it('the api, selfhost, web and worker images all build FROM node (vacuity)', () => {
    expect(new Set(bases.map((b) => b.dockerfile))).toEqual(
      new Set(['apps/api/Dockerfile', 'apps/selfhost/Dockerfile', 'apps/web/Dockerfile', 'apps/worker/Dockerfile']),
    );
  });

  it('every FROM node line is the same image, tag and digest', () => {
    // The tasks take the API's Node, the Windows zip the selfhost's version;
    // three lines that drift apart ship three Nodes on three Debians.
    expect(new Set(bases.map((b) => b.image)), JSON.stringify(bases, null, 2)).toHaveProperty('size', 1);
  });

  it('the tag names its Debian release, and it is not bookworm', () => {
    for (const { dockerfile, image } of bases) {
      const m = /^node:\d+\.\d+\.\d+-([a-z]+)-slim@sha256:[0-9a-f]{64}$/.exec(image);
      expect(m, `${dockerfile}: ${image} names no Debian release (node:<x.y.z>-<codename>-slim@sha256:<digest>)`).not.toBeNull();
      // Debian 12's `node:24.22.1-slim` read 1 critical and 61 high on
      // 2026-10-25, Debian 13's 0 and 48, with the same Node binary in both.
      expect(m![1], `${dockerfile}: ${image} is Debian 12`).not.toBe('bookworm');
    }
  });
});

/** The RUN, in the stage built FROM the Node line, that brings corepack and enables it. */
const COREPACK_SETUP = /^npm install -g --omit=dev corepack@(\d+\.\d+\.\d+) && corepack enable$/;

describe('one pnpm, brought one way, where the Node image ships no corepack', () => {
  const setups = readdirSync(join(ROOT, 'apps'))
    .map((app) => `apps/${app}/Dockerfile`)
    .filter((p) => existsSync(join(ROOT, p)))
    .flatMap((dockerfile) =>
      stagesOf(read(dockerfile))
        .filter((s) => s.base.startsWith('node:'))
        .map((s) => ({
          dockerfile,
          runs: s.body.filter((i) => i.op === 'RUN' && /\bcorepack\b/.test(i.args)).map((i) => i.args),
        })),
    );

  it('each stage built FROM the Node line has one RUN that names corepack (vacuity)', () => {
    expect(setups.map((s) => s.dockerfile).sort()).toEqual(['apps/api/Dockerfile', 'apps/selfhost/Dockerfile', 'apps/web/Dockerfile', 'apps/worker/Dockerfile']);
    for (const { dockerfile, runs } of setups) expect(runs, dockerfile).toHaveLength(1);
  });

  it('installs corepack from npm at an exact version, then enables it, in one string in all three', () => {
    for (const { dockerfile, runs } of setups) {
      // A bare `corepack enable` is a command the Node 26 image has not got.
      expect(runs[0], `${dockerfile}: corepack comes from npm, at x.y.z, with --omit=dev`).toMatch(COREPACK_SETUP);
    }
    expect(new Set(setups.map((s) => s.runs[0])), JSON.stringify(setups, null, 2)).toHaveProperty('size', 1);
  });

  it('refuses the shapes that slip', () => {
    for (const run of [
      'corepack enable',
      'npm install -g corepack && corepack enable',
      'npm install -g corepack@latest && corepack enable',
      'npm install -g corepack@0.36.0 && corepack enable',
      'npm install -g --omit=dev corepack@^0.36.0 && corepack enable',
      'npm install -g --omit=dev corepack@0.36.0',
    ]) {
      expect(run, run).not.toMatch(COREPACK_SETUP);
    }
    expect('npm install -g --omit=dev corepack@0.36.0 && corepack enable').toMatch(COREPACK_SETUP);
  });
});

describe.each(NODE_RUNTIMES)('%s carries no package manager at runtime', (dockerfile) => {
  const stages = stagesOf(read(dockerfile));
  const runtime = stages.at(-1)!;
  // The image the runtime stage runs on, through a stage it names.
  const base = stages.find((s) => s.name === runtime.base)?.base ?? runtime.base;
  const distroless = DISTROLESS.test(base);
  const at = runtime.body.findIndex((i) => i.op === 'RUN' && PACKAGE_MANAGERS.every((p) => removedBy(i.args).includes(p)));
  const user = runtime.body.findIndex((i) => i.op === 'USER');

  it('its last stage is the runtime, on distroless Node or the Node base, and it sets a USER (vacuity)', () => {
    expect(runtime.name).toBe('runtime');
    expect(distroless || base.startsWith('node:'), `${dockerfile}: the runtime runs on ${base}`).toBe(true);
    expect(user, 'no USER in the runtime stage').toBeGreaterThanOrEqual(0);
  });

  it('has none to remove (distroless, and no RUN to bring one), or one RUN removes every one, before USER', () => {
    if (distroless) {
      // Distroless ships Node and no package manager, and has no shell, so a
      // RUN in this stage could not run; the files come in by COPY alone.
      expect(runtime.body.filter((i) => i.op === 'RUN').map((i) => i.args), `${dockerfile}: RUN on distroless`).toEqual([]);
      // Its Node comes from the node-runtime stage, which stages the binary
      // and three libraries, and nothing of npm's or corepack's.
      for (const i of stages.find((s) => s.name === 'node-runtime')?.body ?? []) {
        if (i.op === 'RUN') expect(i.args, `${dockerfile}: node-runtime stages a package manager`).not.toMatch(/node_modules|\/usr\/local\/bin\/(?:npm|npx|corepack|yarn|pnpm)\b/);
      }
      return;
    }
    const missing = PACKAGE_MANAGERS.filter(
      (p) => !runtime.body.some((i) => i.op === 'RUN' && removedBy(i.args).includes(p)),
    );
    expect(missing, 'not removed in the runtime stage').toEqual([]);
    expect(at, 'the removals are not one RUN').toBeGreaterThanOrEqual(0);
    // After USER the files are root's and the removal would fail the build;
    // before it, they are gone for the user the container runs as.
    expect(at, 'the removal comes after USER').toBeLessThan(user);
  });

  it('nothing after the removal (or, on distroless, at all) puts one back', () => {
    for (const i of runtime.body.slice(at + 1)) {
      if (i.op === 'RUN') expect(i.args, `${i.op} ${i.args}`).not.toMatch(RUNS_A_PACKAGE_MANAGER);
      if (i.op === 'COPY' || i.op === 'ADD') {
        const target = i.args.split(/\s+/).at(-1)!;
        expect(target, `${i.op} ${i.args}`).not.toMatch(/^\/(?:usr\/local|opt|nodejs)(?:\/|$)/);
      }
    }
  });

  it('what it starts (ENTRYPOINT, else CMD) and its HEALTHCHECK run node, and no package manager', () => {
    // On distroless Node is /nodejs/bin/node, off the PATH, and the ENTRYPOINT
    // names it; CMD is then its argument.
    const isNode = (program: string | undefined) => program !== undefined && /(?:^|\/)node$/.test(program);
    const entrypoint = runtime.body.filter((i) => i.op === 'ENTRYPOINT');
    const cmd = runtime.body.filter((i) => i.op === 'CMD');
    expect(cmd, 'no CMD in the runtime stage').toHaveLength(1);
    expect(entrypoint.length, 'more than one ENTRYPOINT').toBeLessThanOrEqual(1);
    expect(distroless ? entrypoint.length : 1, `${dockerfile}: distroless's own ENTRYPOINT is its node; name it`).toBe(1);
    const started = programOf((entrypoint[0] ?? cmd[0])!.args);
    expect(isNode(started), `${dockerfile} starts ${started}`).toBe(true);
    for (const i of runtime.body.filter((x) => x.op === 'HEALTHCHECK')) {
      const command = /\bCMD\s+(.*)$/.exec(i.args)?.[1];
      expect(command, `HEALTHCHECK ${i.args}`).toBeDefined();
      expect(isNode(programOf(command!)), `HEALTHCHECK ${i.args}`).toBe(true);
    }
    for (const i of runtime.body.filter((x) => ['CMD', 'HEALTHCHECK', 'ENTRYPOINT'].includes(x.op))) {
      expect(i.args, `${i.op} ${i.args}`).not.toMatch(RUNS_A_PACKAGE_MANAGER);
    }
  });
});

describe('no compose service built from those images runs a package manager', () => {
  /** Every compose file under deploy/, found rather than listed. */
  const composeFiles = ['deploy/compose', 'deploy/selfhost'].flatMap((dir) =>
    readdirSync(join(ROOT, dir))
      .filter((f) => /\.ya?ml$/.test(f))
      .map((f) => `${dir}/${f}`),
  );
  type Service = { build?: { dockerfile?: string }; command?: unknown; entrypoint?: unknown; healthcheck?: { test?: unknown } };
  const services = composeFiles.flatMap((file) => {
    // As Compose reads it: merge keys applied, and its own `!reset` tag
    // (compose.pglite.yml) kept as a value rather than warned about.
    const doc = (parseYaml(read(file), { merge: true, logLevel: 'error' }) ?? {}) as { services?: Record<string, Service | null> };
    return Object.entries(doc.services ?? {}).map(([name, service]) => ({ file, name, service: service ?? {} }));
  });
  // A service built from one of the images, in its base file; an override file
  // names the same service in the same directory without a build.
  const built = services.filter((s) => NODE_RUNTIMES.includes(s.service.build?.dockerfile ?? ''));

  it('finds the selfhost service (vacuity)', () => {
    expect(built.map((s) => s.service.build!.dockerfile).sort()).toEqual([...NODE_RUNTIMES].sort());
  });

  it('their command, entrypoint and healthcheck, in every file that names them', () => {
    for (const b of built) {
      const dir = dirname(b.file);
      for (const s of services.filter((x) => x.name === b.name && dirname(x.file) === dir)) {
        for (const value of [s.service.command, s.service.entrypoint, s.service.healthcheck?.test]) {
          if (value === undefined) continue;
          expect(JSON.stringify(value), `${s.file}: ${s.name}`).not.toMatch(RUNS_A_PACKAGE_MANAGER);
        }
      }
    }
  });
});
