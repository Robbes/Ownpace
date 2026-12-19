// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAPPING THE APPLIANCE NEVER SAW (workplan 0010, Status of 2026-12-19;
 * found on 2026-12-18, item 12 of the list the owner answered on 2026-12-19).
 *
 * The self-host quickstart told a person to copy the template to
 * `deploy/selfhost/config/mapping.json` on the host and edit it. Nothing took
 * that file into the appliance. `compose.yml` mounted the state volume alone,
 * and said the config was "baked into the image": `apps/selfhost/Dockerfile`
 * copies `deploy/selfhost/config/` into `/data/config` when the image is built.
 * The image a person pulls is built from the repository, whose folder holds
 * only `mapping.json.example`, which the appliance skips. So someone who
 * followed the quickstart got an appliance with no migration, and a `/status`
 * with no mapping in it.
 *
 * A read-only mount alone would not have been enough. The launcher of every
 * build from 2026-08-06 (`start.mjs`, from scripts/package-appliance.mjs)
 * wrote a probe file in its config directory and stopped when it could not.
 * Since 2026-12-19 it only reads there, as the appliance does, and
 * `scripts/package-appliance.unit.test.ts` holds that by a real start.
 *
 * So this file holds:
 *
 * 1. `compose.yml`'s `app` mounts a folder of the host (a path, not a named
 *    volume), read-only, at the directory the appliance reads: the
 *    `CONFIG_DIR` compose.yml sets, which is the image's `ENV CONFIG_DIR` and
 *    the appliance's own default.
 * 2. That folder is the one the quickstart, the self-host README and
 *    compose.yml's own header tell a person to copy `mapping.json` into, and
 *    the template they copy from is in it.
 * 3. The folder holds no secret: the env file the credentials are read from
 *    is outside it.
 * 4. The PGlite variant keeps the mount: compose merges a service's volumes by
 *    their target, and the override neither resets them nor names another
 *    `CONFIG_DIR`.
 * 5. The overrides that start a release from before 2026-12-19
 *    (`compose.drill.yml`, `compose.upgrade.yml`) give it a `CONFIG_DIR` that
 *    is not mounted read-only: that release's launcher writes its probe there.
 * 6. The quickstart's step 3 says where the folder goes in, that it is
 *    read-only, and the user that has to be able to read it.
 * 7. Every place that has a person copy the template also has them run
 *    `chmod 755` on the folder and `chmod 644` on the file. A clone made under
 *    a umask of 077 leaves the folder 0700 and the file 0600, and uid 10001,
 *    which is neither their owner nor in their group, can list neither: the
 *    appliance stops at its start. The first version of this change set the
 *    file's mode alone in the commands, and asked for the folder's only in
 *    prose (found on review, 2026-12-19).
 * 8. The control: `compose.yml`'s volumes as they were are refused by the
 *    same rule, and so are a named volume and a writable folder.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument, type Node as YamlNode } from 'yaml';
import { describe, expect, it } from 'vitest';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string): string => readFileSync(join(REPO, p), 'utf8');

const COMPOSE_DIR = 'deploy/selfhost';
const COMPOSE = `${COMPOSE_DIR}/compose.yml`;
const PGLITE = `${COMPOSE_DIR}/compose.pglite.yml`;
/** Overrides that start an appliance released before the launcher only read its config directory. */
const RELEASED_BEFORE = [`${COMPOSE_DIR}/compose.drill.yml`, `${COMPOSE_DIR}/compose.upgrade.yml`];
const QUICKSTART = 'docs/selfhost-quickstart.md';
/** Every place a self-hosting person is told to copy the template. */
const TOLD_WHERE = [QUICKSTART, `${COMPOSE_DIR}/README.md`, COMPOSE];
const DOCKERFILE = 'apps/selfhost/Dockerfile';
const DEFAULT_SOURCE = 'apps/selfhost/src/config-dir.ts';
/** The appliance's user (apps/selfhost/Dockerfile, `USER 10001:10001`). */
const APPLIANCE_UID = '10001';

interface Mount {
  /** As written; for a folder of the host, relative to the compose file's directory. */
  readonly source: string;
  readonly target: string;
  readonly readOnly: boolean;
  /** A folder or file of the host, as opposed to a named or anonymous volume. */
  readonly bind: boolean;
}

const norm = (p: string): string => (p.length > 1 ? p.replace(/\/+$/, '') : p);

/** One `volumes:` entry, short syntax or long. A `${VAR:?message}` keeps its colons. */
function mountOf(entry: unknown): Mount | null {
  if (typeof entry === 'string') {
    // Split at the colons outside `${…}`.
    const parts = entry.match(/(?:\$\{[^}]*\}|[^:])+/g) ?? [];
    if (parts.length === 1) return { source: '', target: norm(parts[0]!), readOnly: false, bind: false };
    const [source = '', target = '', options = ''] = parts;
    const bind = /^[./~$]/.test(source);
    return { source, target: norm(target), readOnly: options.split(',').includes('ro'), bind };
  }
  if (entry !== null && typeof entry === 'object') {
    const o = entry as { type?: string; source?: string; target?: string; read_only?: boolean };
    return { source: o.source ?? '', target: norm(o.target ?? ''), readOnly: o.read_only === true, bind: o.type === 'bind' };
  }
  return null;
}

interface AppService {
  readonly volumes: Mount[];
  readonly env: Map<string, string>;
  readonly envFiles: string[];
}

/** A compose file's `app`, and the tag on its `volumes` (`!reset`, `!override`) when it carries one. */
function appOf(file: string): AppService & { volumesTag: string | undefined } {
  const doc = parseDocument(read(file), { logLevel: 'error' });
  const node = doc.getIn(['services', 'app', 'volumes'], true) as YamlNode | undefined;
  const app = (doc.toJSON() as { services?: { app?: Record<string, unknown> } }).services?.app ?? {};
  const env = new Map<string, string>();
  const raw = app.environment;
  if (Array.isArray(raw)) {
    for (const line of raw as string[]) {
      const at = line.indexOf('=');
      if (at > 0) env.set(line.slice(0, at), line.slice(at + 1));
    }
  } else if (raw !== null && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw)) env.set(k, String(v));
  }
  const files = app.env_file;
  return {
    volumes: ((app.volumes as unknown[] | undefined) ?? []).map(mountOf).filter((m): m is Mount => m !== null),
    env,
    envFiles: (Array.isArray(files) ? files : files === undefined ? [] : [files]).map((f) =>
      typeof f === 'string' ? f : String((f as { path?: string }).path),
    ),
    volumesTag: node?.tag,
  };
}

/**
 * What compose runs for `app` with `override` on top of `base`: volumes merged by their target
 * unless the override resets or replaces the list, the environment merged by name.
 */
function merged(base: AppService, override: ReturnType<typeof appOf>): AppService {
  let volumes: Mount[];
  if (override.volumesTag === '!reset') volumes = [];
  else if (override.volumesTag === '!override') volumes = override.volumes;
  else {
    const byTarget = new Map(base.volumes.map((m) => [m.target, m]));
    for (const m of override.volumes) byTarget.set(m.target, m);
    volumes = [...byTarget.values()];
  }
  return { volumes, env: new Map([...base.env, ...override.env]), envFiles: [...base.envFiles, ...override.envFiles] };
}

/**
 * Why `volumes` would leave the appliance without the host's mappings at `configDir`, or null
 * when they reach it: a folder of the host, mounted there read-only.
 */
function configMountProblem(volumes: readonly Mount[], configDir: string): string | null {
  const there = volumes.filter((m) => m.target === norm(configDir));
  if (there.length === 0) return `nothing is mounted at ${configDir}: the appliance reads the image's own config`;
  const m = there[0]!;
  if (!m.bind) return `${configDir} is a volume (${m.source || 'anonymous'}), not a folder of the host`;
  if (!m.readOnly) return `${configDir} is mounted writable: the appliance reads its mappings and writes none`;
  return null;
}

/** The host folder a mount names, relative to the repository. */
const hostFolder = (m: Mount): string => posix.normalize(posix.join(COMPOSE_DIR, m.source));
const under = (p: string, dir: string): boolean => p === dir || p.startsWith(`${dir}/`);

/** Every `cp <template> <mapping>` a text tells a person to run, a line break and `#` allowed between the two. */
function copiesOf(text: string): Array<{ from: string; to: string }> {
  const re = /\bcp\s+(\S+\/mapping\.json\.example)\s*\\?\s*\n?[#\s]*?(\S+\/mapping\.json)(?![.\w])/g;
  return [...text.matchAll(re)].map((m) => ({ from: m[1]!, to: m[2]! }));
}

/** Whether a text has a person run `chmod <mode> <path>` on exactly that path, not on one below it. */
function chmods(text: string, mode: string, path: string): boolean {
  const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\bchmod ${mode} ${escaped}(?![\\w./-])`).test(text);
}

const base = appOf(COMPOSE);
const CONFIG_DIR = base.env.get('CONFIG_DIR') ?? '';
const configMount = base.volumes.find((m) => m.target === norm(CONFIG_DIR));

describe('a mapping the appliance never saw (workplan 0010, 2026-12-19)', () => {
  it(`${COMPOSE} names the directory the appliance reads, the image's and the appliance's own`, () => {
    expect(CONFIG_DIR, `${COMPOSE} sets no CONFIG_DIR for app`).not.toBe('');
    expect(/^ENV CONFIG_DIR=(\S+)$/m.exec(read(DOCKERFILE))?.[1], `${DOCKERFILE}'s ENV CONFIG_DIR`).toBe(CONFIG_DIR);
    expect(/DEFAULT_CONFIG_DIR = '([^']+)'/.exec(read(DEFAULT_SOURCE))?.[1], `${DEFAULT_SOURCE}'s DEFAULT_CONFIG_DIR`).toBe(
      CONFIG_DIR,
    );
  });

  it(`${COMPOSE} mounts a folder of the host there, read-only`, () => {
    expect(configMountProblem(base.volumes, CONFIG_DIR) ?? 'reaches it').toBe('reaches it');
  });

  it('that folder is where the quickstart, the README and the compose file tell a person to put mapping.json', () => {
    expect(configMount, `no mount at ${CONFIG_DIR}`).toBeDefined();
    const folder = hostFolder(configMount!);
    for (const doc of TOLD_WHERE) {
      const copies = copiesOf(read(doc));
      expect(copies.length, `${doc} never says where mapping.json goes`).toBeGreaterThan(0);
      for (const { from, to } of copies) {
        expect(posix.dirname(to), `${doc}: cp ${from} ${to}`).toBe(folder);
        expect(existsSync(join(REPO, from)), `${doc}: the template ${from} is not in the repository`).toBe(true);
      }
    }
  });

  it('that folder holds no secret: the env file the credentials come from is outside it', () => {
    expect(base.envFiles.length, `${COMPOSE} reads no env file for app`).toBeGreaterThan(0);
    expect(configMount, `no mount at ${CONFIG_DIR}`).toBeDefined();
    const folder = hostFolder(configMount!);
    for (const f of base.envFiles) {
      expect(under(posix.normalize(posix.join(COMPOSE_DIR, f)), folder), `${f} is inside the mounted ${folder}`).toBe(false);
    }
  });

  it(`the PGlite variant (${PGLITE}) keeps the mount and the directory`, () => {
    const pglite = merged(base, appOf(PGLITE));
    const dir = pglite.env.get('CONFIG_DIR') ?? '';
    expect(dir).toBe(CONFIG_DIR);
    expect(configMountProblem(pglite.volumes, dir) ?? 'reaches it').toBe('reaches it');
  });

  it('an override that starts a release from before gives it a CONFIG_DIR that is not read-only', () => {
    for (const file of RELEASED_BEFORE) {
      const app = merged(base, appOf(file));
      const dir = norm(app.env.get('CONFIG_DIR') ?? CONFIG_DIR);
      const readOnly = app.volumes.filter((m) => m.readOnly && m.target === dir);
      expect(
        readOnly.map((m) => `${m.source}:${m.target}`),
        `${file}: the released launcher writes a probe in ${dir} and stops when it cannot`,
      ).toEqual([]);
    }
  });

  it("the quickstart's step 3 says where the folder goes in, read-only, and who reads it", () => {
    const text = read(QUICKSTART);
    const step = /^## 3\. Add a mapping$([\s\S]*?)^## /m.exec(text)?.[1] ?? '';
    expect(step, `${QUICKSTART} has no "## 3. Add a mapping"`).not.toBe('');
    expect(step.includes(`\`${CONFIG_DIR}\``), `step 3 never names \`${CONFIG_DIR}\`, where the folder goes in`).toBe(true);
    expect(/read-only/.test(step), 'step 3 never says the folder is mounted read-only').toBe(true);
    expect(step.includes(`uid ${APPLIANCE_UID}`), `step 3 never says uid ${APPLIANCE_UID} has to read the files`).toBe(true);
  });

  it(`every place that has a person copy the template opens the folder and the file to uid ${APPLIANCE_UID}`, () => {
    expect(configMount, `no mount at ${CONFIG_DIR}`).toBeDefined();
    const folder = hostFolder(configMount!);
    for (const doc of TOLD_WHERE) {
      const text = read(doc);
      expect(
        chmods(text, '755', folder),
        `${doc}: no \`chmod 755 ${folder}\`; a clone made under umask 077 leaves it 0700, and uid ${APPLIANCE_UID} cannot list it`,
      ).toBe(true);
      for (const { to } of copiesOf(text)) {
        expect(chmods(text, '644', to), `${doc}: no \`chmod 644 ${to}\` after the copy`).toBe(true);
      }
    }
  });

  it('would have caught the volumes that were there (the control)', () => {
    // compose.yml's `app` until 2026-12-19: the state volume, and nothing at /data/config.
    const was = ['appdata:/data/state'].map(mountOf).filter((m): m is Mount => m !== null);
    expect(configMountProblem(was, '/data/config')).toMatch(/nothing is mounted at \/data\/config/);
    const named = ['appdata:/data/state', 'config:/data/config:ro'].map(mountOf) as Mount[];
    expect(configMountProblem(named, '/data/config')).toMatch(/is a volume/);
    const writable = ['./config:/data/config'].map(mountOf) as Mount[];
    expect(configMountProblem(writable, '/data/config')).toMatch(/mounted writable/);
    expect(configMountProblem(['./config:/data/config:ro'].map(mountOf) as Mount[], '/data/config')).toBeNull();
    // A drill that merged rather than replaced would put the read-only folder under its release.
    const drill = mountOf('${DRILL_CONFIG_DIR:?the drill sets this}/mapping.json:/data/config/mapping.json:ro')!;
    expect(drill).toEqual({
      source: '${DRILL_CONFIG_DIR:?the drill sets this}/mapping.json',
      target: '/data/config/mapping.json',
      readOnly: true,
      bind: true,
    });
    const asIf = merged(
      { volumes: ['./config:/data/config:ro'].map(mountOf) as Mount[], env: new Map(), envFiles: [] },
      { volumes: [drill], env: new Map(), envFiles: [], volumesTag: undefined },
    );
    expect(asIf.volumes.some((m) => m.readOnly && m.target === '/data/config')).toBe(true);
    // The quickstart's copy, as it reads.
    expect(
      copiesOf('cp deploy/selfhost/config/mapping.json.example \\\n   deploy/selfhost/config/mapping.json\n'),
    ).toEqual([{ from: 'deploy/selfhost/config/mapping.json.example', to: 'deploy/selfhost/config/mapping.json' }]);
    expect(copiesOf('#   cp a/mapping.json.example \\\n#      a/mapping.json   # then edit\n')).toEqual([
      { from: 'a/mapping.json.example', to: 'a/mapping.json' },
    ]);
    // The commands as this change first wrote them: the file's mode, and not the folder's.
    const fileOnly = 'chmod 644 deploy/selfhost/config/mapping.json   # the appliance must be able to read it\n';
    expect(chmods(fileOnly, '644', 'deploy/selfhost/config/mapping.json')).toBe(true);
    expect(chmods(fileOnly, '755', 'deploy/selfhost/config')).toBe(false);
    expect(chmods('chmod 755 deploy/selfhost/config   # and the folder\n', '755', 'deploy/selfhost/config')).toBe(true);
  });
});
