// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN IMAGE NOTHING EVER REMOVED (workplan 0143 T7).
 *
 * Every deploy of live builds the api, web and worker images again and builds
 * or pulls what else its tag names, and the nightly gate and CI do the same on
 * the same Docker. Nothing removed what they replaced: no prune was in
 * `deploy/compose`, in the systemd units or in a workflow, so the images and
 * the build cache grew on the disk both stacks' databases are on until a
 * person looked. A plain `docker image prune --all` in a timer would have been
 * worse than nothing: a rollback deploys the release before, whose databases,
 * pooler and site run on images built on this machine, and a build of an old
 * one can fail once Alpine's mirror has dropped a package version it names.
 *
 * `deploy/compose/image-prune.sh --remove` is the daily duty `images`.
 *
 * WHAT IS ASSERTED, with `docker`, `df` and `date` as stubs on PATH, in a
 * checkout of live that is a real git repository of five releases, each naming
 * images of its own:
 *
 *   What goes. An image without a name goes once two daily runs in a row found
 *   it unused; a version of an image that `deploy/` names goes once every run
 *   for 14 days did; the build cache by `docker builder prune` with
 *   `until=336h`. Docker keeps no date of an image's last use, so the clock is
 *   this script's own, and starts over when a container has the image again.
 *
 *   What stays. An image a container has, running or stopped, by its id and by
 *   every name of it; every image that a release a rollback could deploy
 *   names (the checkout's, the last three in `deploys.log`, and the one the
 *   copy before an update holds), whatever its age; and an image `deploy/` does
 *   not name, which is somebody else's. A release that cannot be read removes
 *   no image and fails the run (hard rule 9).
 *
 *   How it removes: by name, `docker image rm` and never `--force`, so Docker
 *   itself refuses an image a container took meanwhile, and that refusal is an
 *   image kept, not a failure. Over every call of every case here: no volume,
 *   no container, no network, no `system prune`, no `image prune`.
 *
 *   The switch: on with the tag that carries it; `IMAGE_PRUNE=false` removes
 *   nothing, and any other word is refused by its key. Without `--remove` it
 *   says what a run would remove, and changes nothing, its own notes included.
 *
 *   What it says: the last line and the record in
 *   `~/.persistent/<project>/image-prune/last` give what went and the free
 *   space before and after. `box-checks.sh`'s summary line is read from that
 *   record, and is asserted in `a-disk-that-says-it-is-filling`.
 *
 * That the duty runs last of box-duties.sh's is
 * `a-duty-the-gate-used-to-do.unit.test.ts`'s.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE_DIR = join(ROOT, 'deploy/compose');
const PRUNE_REL = 'deploy/compose/image-prune.sh';

const tempDirs: string[] = [];
afterAll(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true });
}, 60_000);

const REAL_DATE = (spawnSync('sh', ['-c', 'command -v date'], { encoding: 'utf8' }).stdout ?? '').trim() || '/usr/bin/date';

/** 2026-10-21T13:17:00Z, the hour of the daily duties. */
const START = Date.UTC(2026, 9, 21, 13, 17, 0) / 1000;
const DAY = 86_400;
const iso = (epoch: number): string => new Date(epoch * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');

const SENTINEL = 'sentinel-3b90fe';
const LIVE_ENV = ['COMPOSE_PROJECT_NAME=ownpace-live', 'STACK_KIND=production', `POSTGRES_PASSWORD=${SENTINEL}`, ''].join('\n');
const OTA_ENV = `POSTGRES_PASSWORD=${SENTINEL}\n`;

/**
 * Docker, kept in two files. `images`: `<id> <name,name> <digest,digest>`, `-`
 * for none. `containers`: `<id> <image id> <the name it was started from>`.
 * `image rm` does what Docker does: it refuses an image a container has, and
 * the last name takes the image with it. Each call is logged.
 */
const DOCKER_STUB = `#!/usr/bin/env bash
echo "docker $*" >>"$STUB_LOG"
[ -z "\${STUB_DOCKER_FAIL:-}" ] || { echo "Cannot connect to the Docker daemon. Is the docker daemon running?" >&2; exit 1; }
gained() { echo $(( $(cat "$STUB_FREE") + $1 )) >"$STUB_FREE"; }
case "$1 $2" in
  "info --format") echo /var/lib/docker ;;
  "ps --all") awk '{ print $1 }' "$STUB_CONTAINERS" ;;
  "container inspect")
    id="\${@: -1}"
    [ "$id" != "\${STUB_GONE_CONTAINER:-}" ] || { echo "Error response from daemon: No such container: $id" >&2; exit 1; }
    awk -v id="$id" '$1 == id { print $2 "|" $3; f = 1 } END { exit f ? 0 : 1 }' "$STUB_CONTAINERS" ;;
  "image ls") awk '{ print $1 }' "$STUB_IMAGES" ;;
  "image inspect")
    id="\${@: -1}"
    line="$(awk -v id="$id" '$1 == id' "$STUB_IMAGES")"
    [ -n "$line" ] || { echo "Error response from daemon: No such image: $id" >&2; exit 1; }
    read -r _ names digests <<<"$line"
    [ "$names" != - ] || names=''; [ "$digests" != - ] || digests=''
    printf '%s|%s\\n' "$(tr , ' ' <<<"$names")\${names:+ }" "$(tr , ' ' <<<"$digests")\${digests:+ }" ;;
  "image rm")
    ref="$3"
    [ "$ref" != "\${STUB_RM_BREAKS:-}" ] || { echo "Error response from daemon: open /var/lib/docker/image: input/output error" >&2; exit 1; }
    line="$(awk -v r="$ref" '$1 == r { print; exit } { n = split($2 "," $3, a, ","); for (i = 1; i <= n; i++) if (a[i] == r) { print; exit } }' "$STUB_IMAGES")"
    [ -n "$line" ] || { echo "Error response from daemon: No such image: $ref" >&2; exit 1; }
    read -r id names digests <<<"$line"
    if [ "$id" = "\${STUB_TAKEN:-}" ] || awk -v i="$id" '$2 == i { f = 1 } END { exit f ? 0 : 1 }' "$STUB_CONTAINERS"; then
      echo "Error response from daemon: conflict: unable to remove repository reference \\"$ref\\" (must force) - container 0123456789ab is using its referenced image \${id#sha256:}" >&2; exit 1
    fi
    left="$(tr , '\\n' <<<"$names" | grep -vxF -- "$ref" | paste -sd , -)"
    grep -vF -- "$id " "$STUB_IMAGES" >"$STUB_IMAGES.new"; mv "$STUB_IMAGES.new" "$STUB_IMAGES"
    if [ -n "$left" ] && [ "$left" != - ] && [ "$left" != "$names" ]; then echo "$id $left $digests" >>"$STUB_IMAGES"; echo "Untagged: $ref"
    else gained 1048576; echo "Deleted: $id"; fi ;;
  "builder prune")
    [ -z "\${STUB_CACHE_FAIL:-}" ] || { echo "ERROR: failed to prune" >&2; exit 1; }
    gained 2097152
    printf 'ID\\t\\t\\t\\tRECLAIMABLE\\tSIZE\\t\\tLAST ACCESSED\\nk1x2\\t\\t\\t\\ttrue\\t\\t4.2GB\\t\\t3 weeks ago\\n%s\\n' "\${STUB_CACHE_TOTAL-Total:	4.2GB}" ;;
  *) echo "docker stub: not expected: $*" >&2; exit 99 ;;
esac
`;
const DF_STUB = `#!/usr/bin/env bash
[ -z "\${STUB_DF_FAIL:-}" ] || { echo "df: \${@: -1}: Input/output error" >&2; exit 1; }
echo "Filesystem     1024-blocks      Used Available Capacity Mounted on"
echo "/dev/stub        999999999         1 $(cat "$STUB_FREE")        1% /var/lib/docker"
`;
const DATE_STUB = `#!/usr/bin/env bash
for a in "$@"; do case "$a" in -d | -d* | --date | --date=*) exec ${REAL_DATE} "$@" ;; esac; done
exec ${REAL_DATE} -d "@\${STUB_NOW}" "$@"
`;

/** What a release's compose files name: a postgres and a pooler built on the machine, a provider and a site. */
const managedYml = (n: number): string =>
  [
    'name: ownpace-managed',
    'services:',
    '  # image: somebody/commented-out:1',
    '  postgres:',
    `    image: localhost/postgres:18-${n}aaaaaaaaaaa # a build of our own`,
    '  zitadel:',
    `    image: ghcr.io/zitadel/zitadel:v4.${n}.0`,
    '  mailpit:',
    `    image: axllent/mailpit:v1.${n}.0@sha256:${String(n).repeat(64)}`,
    '',
  ].join('\n');
const wwwYml = (n: number): string => ['services:', '  www:', `    image: localhost/nginx:1.31-${n}bbbbbbbbbbb`, ''].join('\n');

interface Img {
  id: string;
  names?: string[];
  digests?: string[];
}
interface Stage {
  root: string;
  compose: string;
  persist: string;
  commits: string[];
  log: string;
  images: (list?: Img[]) => Img[];
  containers: (list: Array<{ id: string; image: string; name: string }>) => void;
  env: NodeJS.ProcessEnv;
}
const sha = (n: number | string): string => `sha256:${String(n).padStart(64, '0')}`;

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim();

/** Live's checkout, five releases deep, at the fifth. */
function stage(dotEnv = LIVE_ENV): Stage {
  if (!existsSync(join(ROOT, PRUNE_REL))) throw new Error(`${PRUNE_REL} does not exist`);
  const root = mkdtempSync(join(tmpdir(), 'image-prune-'));
  tempDirs.push(root);
  const checkout = join(root, 'ownpace-live');
  const compose = join(checkout, 'deploy', 'compose');
  mkdirSync(join(checkout, 'deploy', 'selfhost'), { recursive: true });
  mkdirSync(compose, { recursive: true });
  for (const f of ['image-prune.sh', 'env-read.sh', 'stack-kind.sh', 'copy-before-update.sh']) copyFileSync(join(COMPOSE_DIR, f), join(compose, f));
  chmodSync(join(compose, 'image-prune.sh'), 0o755);
  writeFileSync(join(compose, 'site-visits.sh'), 'GOACCESS_IMAGE="localhost/goaccess:1.12"\n');
  writeFileSync(join(checkout, 'deploy', 'selfhost', 'compose.yml'), 'services:\n  app:\n    image: ${SELFHOST_IMAGE:-ghcr.io/example/ownpace-selfhost:edge}\n');
  writeFileSync(join(checkout, '.gitignore'), '.env\n');
  git(checkout, 'init', '-q');
  const commits: string[] = [];
  for (let n = 1; n <= 5; n++) {
    writeFileSync(join(compose, 'managed.yml'), managedYml(n));
    writeFileSync(join(compose, 'www.yml'), wwwYml(n));
    git(checkout, 'add', '-A');
    git(checkout, 'commit', '-qm', `release ${n}`);
    commits.push(git(checkout, 'rev-parse', 'HEAD'));
  }
  writeFileSync(join(compose, '.env'), dotEnv);

  const bin = join(root, 'bin');
  mkdirSync(bin);
  for (const [name, text] of [
    ['docker', DOCKER_STUB],
    ['df', DF_STUB],
    ['date', DATE_STUB],
  ] as const) {
    writeFileSync(join(bin, name), text);
    chmodSync(join(bin, name), 0o755);
  }
  const f = (name: string): string => join(root, name);
  for (const name of ['calls.log', 'images', 'containers']) writeFileSync(f(name), '');
  writeFileSync(f('free'), String(40 * 1024 * 1024));
  const persist = join(root, '.persistent', 'ownpace-live');
  mkdirSync(persist, { recursive: true });
  return {
    root,
    compose,
    persist,
    commits,
    log: f('calls.log'),
    images: (list) => {
      if (list) writeFileSync(f('images'), list.map((i) => `${i.id} ${i.names?.join(',') || '-'} ${i.digests?.join(',') || '-'}\n`).join(''));
      return readFileSync(f('images'), 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => {
          const [id = '', names = '-', digests = '-'] = l.split(' ');
          return { id, names: names === '-' ? [] : names.split(','), digests: digests === '-' ? [] : digests.split(',') };
        });
    },
    containers: (list) => writeFileSync(f('containers'), list.map((c) => `${c.id} ${c.image} ${c.name}\n`).join('')),
    env: {
      PATH: `${bin}:${process.env.PATH ?? '/usr/bin:/bin'}`,
      HOME: root,
      STUB_LOG: f('calls.log'),
      STUB_IMAGES: f('images'),
      STUB_CONTAINERS: f('containers'),
      STUB_FREE: f('free'),
    },
  };
}

/** deploys.log as deploy-live.sh writes it, oldest first. */
function deployed(s: Stage, ...releases: Array<number | [number, 'took' | 'did-not-take']>): void {
  const lines = releases.map((r, i) => {
    const [n, outcome] = typeof r === 'number' ? [r, 'took'] : r;
    return [iso(START - (releases.length - i) * DAY), `v0.${n}.0`, s.commits[n - 1], outcome, 'reversible'].join('\t');
  });
  writeFileSync(join(s.persist, 'deploys.log'), `# a comment\n${lines.join('\n')}\n`);
}

const ALL_CALLS: string[] = [];
function prune(s: Stage, opts: { day?: number; args?: string[]; env?: NodeJS.ProcessEnv } = {}) {
  writeFileSync(s.log, '');
  const r = spawnSync(join(s.compose, 'image-prune.sh'), opts.args ?? ['--remove'], {
    encoding: 'utf8',
    env: { ...s.env, STUB_NOW: String(START + (opts.day ?? 0) * DAY), ...opts.env },
    cwd: s.root,
    timeout: 60_000,
  });
  const calls = readFileSync(s.log, 'utf8').split('\n').filter(Boolean);
  ALL_CALLS.push(...calls);
  return { status: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, calls };
}
/** A run on each of these days, each expected to pass; the last one's answer. The clock is by date, not by number of runs. */
function runs(s: Stage, ...days: number[]) {
  const answers = days.map((day) => prune(s, { day }));
  for (const r of answers) expect(r.status, r.out).toBe(0);
  return answers.at(-1)!;
}
const ids = (s: Stage): string[] => s.images().map((i) => i.id).sort();
const record = (s: Stage): string[] => {
  const f = join(s.persist, 'image-prune', 'last');
  return existsSync(f) ? readFileSync(f, 'utf8').trim().split(' ') : [];
};

/** Old versions of what `deploy/` names, from a release long before the ones kept. */
const OLD_POSTGRES: Img = { id: sha(901), names: ['localhost/postgres:17-0ddddddddddd'] };
const OLD_ZITADEL: Img = { id: sha(902), names: ['ghcr.io/zitadel/zitadel:v3.9.9'], digests: [`ghcr.io/zitadel/zitadel@sha256:${'9'.repeat(64)}`] };
const UNNAMED: Img = { id: sha(903) };
/** Pulled by digest, as `name:tag@sha256:…` leaves it: no name, and not without one either. */
const OLD_MAILPIT: Img = { id: sha(904), digests: [`axllent/mailpit@sha256:${'a'.repeat(64)}`] };
/** Somebody else's, on the same Docker. */
const THEIRS: Img = { id: sha(905), names: ['someone/their-own-tool:latest'] };

describe('what goes, and when', () => {
  it('the first run removes no image: it writes down what it found unused, and prunes the build cache', () => {
    const s = stage();
    s.images([UNNAMED, OLD_POSTGRES]);
    const r = prune(s);
    expect(r.status, r.out).toBe(0);
    expect(ids(s)).toEqual([OLD_POSTGRES.id, UNNAMED.id].sort());
    expect(r.calls).toContain('docker builder prune --force --filter until=336h');
    expect(r.calls.filter((c) => c.startsWith('docker image rm'))).toEqual([]);
  });

  it('an image without a name goes at the second daily run that finds it unused, one that starts a little early included', () => {
    const s = stage();
    s.images([UNNAMED, OLD_POSTGRES]);
    prune(s);
    const again = prune(s, { day: 0.5 });
    expect(again.status, again.out).toBe(0);
    expect(ids(s), 'a run by hand the same day removed it').toContain(UNNAMED.id);
    const next = prune(s, { day: 0.98 });
    expect(next.status, next.out).toBe(0);
    expect(ids(s)).toEqual([OLD_POSTGRES.id]);
    expect(next.calls).toContain(`docker image rm ${UNNAMED.id}`);
  });

  it('an old version of an image deploy/ names goes once every run for 14 days found it unused, by its name, or by its digest where it has none', () => {
    const s = stage();
    s.images([OLD_POSTGRES, OLD_ZITADEL, OLD_MAILPIT]);
    runs(s, 0, 13);
    expect(ids(s), 'gone before its 14 days').toEqual([OLD_POSTGRES.id, OLD_ZITADEL.id, OLD_MAILPIT.id].sort());
    const r = prune(s, { day: 14 });
    expect(r.status, r.out).toBe(0);
    expect(ids(s)).toEqual([]);
    expect(r.calls.filter((c) => c.startsWith('docker image rm')).sort()).toEqual(
      [`docker image rm ${OLD_MAILPIT.digests![0]}`, `docker image rm ${OLD_POSTGRES.names![0]}`, `docker image rm ${OLD_ZITADEL.names![0]}`].sort(),
    );
  });

  it('a container that has it again starts its 14 days over, a stopped one too', () => {
    const s = stage();
    s.images([OLD_POSTGRES]);
    runs(s, 0, 10);
    s.containers([{ id: 'c1', image: OLD_POSTGRES.id, name: OLD_POSTGRES.names![0]! }]);
    runs(s, 11);
    s.containers([]);
    runs(s, 12, 25);
    expect(ids(s), 'the days before the container had it were counted').toEqual([OLD_POSTGRES.id]);
    runs(s, 26);
    expect(ids(s)).toEqual([]);
  });

  it('an image of two names goes with both', () => {
    const s = stage();
    const two: Img = { id: sha(906), names: ['localhost/postgres:16-1', 'localhost/postgres:16-2'] };
    s.images([two]);
    const r = runs(s, 0, 14);
    expect(ids(s)).toEqual([]);
    expect(r.calls.filter((c) => c.startsWith('docker image rm'))).toEqual(two.names!.map((n) => `docker image rm ${n}`));
  });
});

describe('what stays', () => {
  it('an image a container has stays, whatever its age, by its id and by every name of it', () => {
    const s = stage();
    const shared: Img = { id: sha(907), names: ['localhost/postgres:17-one', 'localhost/postgres:17-two'] };
    s.images([shared, UNNAMED]);
    s.containers([
      { id: 'c1', image: shared.id, name: 'localhost/postgres:17-one' },
      { id: 'c2', image: UNNAMED.id, name: UNNAMED.id },
    ]);
    const r = runs(s, 0, 20);
    expect(ids(s)).toEqual([UNNAMED.id, shared.id].sort());
    expect(s.images().find((i) => i.id === shared.id)?.names, 'a name of an image in use went').toEqual(shared.names);
    expect(r.calls.filter((c) => c.startsWith('docker image rm'))).toEqual([]);
  });

  it('every image of a release a rollback could deploy stays: the checkout, the last three deployed, and the one the copy holds', () => {
    const s = stage();
    // Each release's four images, none in a container: the stack is down.
    const of = (n: number): Img[] => [
      { id: sha(n * 10 + 1), names: [`localhost/postgres:18-${n}aaaaaaaaaaa`] },
      { id: sha(n * 10 + 2), names: [`ghcr.io/zitadel/zitadel:v4.${n}.0`] },
      { id: sha(n * 10 + 3), digests: [`axllent/mailpit@sha256:${String(n).repeat(64)}`] },
      { id: sha(n * 10 + 4), names: [`localhost/nginx:1.31-${n}bbbbbbbbbbb`] },
    ];
    const goaccess: Img = { id: sha(77), names: ['localhost/goaccess:1.12'] };
    const appliance: Img = { id: sha(78), names: ['ghcr.io/example/ownpace-selfhost:edge'] };
    const releases = [1, 2, 3, 4, 5].flatMap(of);
    s.images([...releases, goaccess, appliance]);
    // The fourth was tried twice, which is one release, not two; the second is long past.
    deployed(s, 1, 2, 3, [4, 'did-not-take'], [4, 'did-not-take'], 5);
    const copy = join(s.persist, 'copy-before-update');
    mkdirSync(copy, { recursive: true });
    writeFileSync(join(copy, 'copy-before-update.txt'), `taken=${iso(START)}\ntaken_epoch=${START}\nbefore=v0.5.0\nfrom=v0.1.0 (${s.commits[0]})\n\nfrom=v0.2.0 (${s.commits[1]})\n`);
    const r = runs(s, 0, 20);
    const kept = [...of(1), ...of(3), ...of(4), ...of(5), goaccess, appliance].map((i) => i.id).sort();
    expect(ids(s), 'an image a way back needs went, or the second release stayed').toEqual(kept);
    expect(r.status).toBe(0);

    // The copy gone, its release is one nobody rolls back to: its 14 days begin.
    rmSync(copy, { recursive: true });
    runs(s, 21, 34);
    expect(ids(s)).toEqual(kept);
    runs(s, 35);
    expect(ids(s)).toEqual([...of(3), ...of(4), ...of(5), goaccess, appliance].map((i) => i.id).sort());
  });

  it('a name in quotes is a name, and a container started by tag and digest has the image that digest names', () => {
    const s = stage();
    writeFileSync(join(s.compose, 'www.yml'), "services:\n  www:\n    image: 'localhost/nginx:1.31-quoted'\n  other:\n    image: \"localhost/nginx:1.31-double\"\n");
    git(join(s.root, 'ownpace-live'), 'commit', '-qam', 'release 6');
    const quoted: Img = { id: sha(910), names: ['localhost/nginx:1.31-quoted'] };
    const double: Img = { id: sha(911), names: ['localhost/nginx:1.31-double'] };
    s.images([quoted, double, OLD_MAILPIT]);
    // Under Docker's containerd image store a container can name its image by another id than the list does.
    s.containers([{ id: 'c1', image: sha(999), name: `axllent/mailpit:v1.0.0@${OLD_MAILPIT.digests![0]!.split('@')[1]}` }]);
    const r = runs(s, 0, 20);
    expect(ids(s)).toEqual([quoted.id, double.id, OLD_MAILPIT.id].sort());
    expect(r.calls.filter((c) => c.startsWith('docker image rm')), 'only Docker\'s own refusal kept one').toEqual([]);
  });

  it("somebody else's image stays, counted and not named", () => {
    const s = stage();
    s.images([THEIRS, { id: sha(908), names: ['localhost/postgres:17-x', 'someone/a-copy-of-it:1'] }]);
    const r = runs(s, 0, 20);
    expect(ids(s)).toHaveLength(2);
    expect(r.out).toMatch(/2 that deploy\/ does not name/);
    expect(r.out).not.toContain('someone/');
  });

  it('an image a container took between the look and the removal is Docker\'s to refuse: kept, and the run passes', () => {
    const s = stage();
    s.images([OLD_POSTGRES, UNNAMED]);
    runs(s, 0, 13);
    s.images([OLD_POSTGRES]);
    const r = prune(s, { day: 14, env: { STUB_TAKEN: OLD_POSTGRES.id } });
    expect(r.status, r.out).toBe(0);
    expect(ids(s)).toEqual([OLD_POSTGRES.id]);
    // And its clock starts over: the next day does not try again.
    expect(prune(s, { day: 15 }).calls.filter((c) => c.startsWith('docker image rm'))).toEqual([]);
  });
});

describe('what it cannot read removes no image (hard rule 9)', () => {
  const old = (s: Stage): void => {
    s.images([OLD_POSTGRES, UNNAMED]);
    runs(s, 0);
  };

  it('Docker that cannot be asked: nothing removed, a failed run, with its words', () => {
    const s = stage();
    old(s);
    const r = prune(s, { day: 14, env: { STUB_DOCKER_FAIL: '1' } });
    expect(r.status).toBe(1);
    expect(r.out).toContain('Cannot connect to the Docker daemon');
    expect(ids(s)).toHaveLength(2);
    expect(record(s)[2]).toBe('failed');
  });

  it.each([
    ['a deploy logged of a commit this clone does not have', (s: Stage) => writeFileSync(join(s.persist, 'deploys.log'), `${iso(START)}\tv0.9.0\t${'f'.repeat(40)}\ttook\treversible\n`)],
    [
      "a copy's note whose from= cannot be read",
      (s: Stage) => {
        mkdirSync(join(s.persist, 'copy-before-update'), { recursive: true });
        writeFileSync(join(s.persist, 'copy-before-update', 'copy-before-update.txt'), 'taken=x\nfrom=unknown\n\n');
      },
    ],
  ])('%s: no image removed, a failed run', (_what, break_) => {
    const s = stage();
    old(s);
    break_(s);
    const r = prune(s, { day: 14 });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toMatch(/no image was removed/);
    expect(ids(s)).toHaveLength(2);
  });

  it('an image Docker cannot remove is named, the rest still go, and the run fails', () => {
    const s = stage();
    s.images([OLD_POSTGRES, OLD_ZITADEL]);
    runs(s, 0, 13);
    const r = prune(s, { day: 14, env: { STUB_RM_BREAKS: OLD_POSTGRES.names![0] } });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain(OLD_POSTGRES.names![0]);
    expect(r.out).toContain('input/output error');
    expect(ids(s)).toEqual([OLD_POSTGRES.id]);
  });

  it('a build cache that cannot be pruned fails the run, and the images still go', () => {
    const s = stage();
    s.images([UNNAMED]);
    prune(s);
    const r = prune(s, { day: 1, env: { STUB_CACHE_FAIL: '1' } });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toContain('failed to prune');
    expect(ids(s)).toEqual([]);
  });

  it('a container that went away meanwhile is no failure', () => {
    const s = stage();
    s.images([UNNAMED]);
    s.containers([{ id: 'c1', image: sha(1), name: 'x' }]);
    const r = prune(s, { env: { STUB_GONE_CONTAINER: 'c1' } });
    expect(r.status, r.out).toBe(0);
  });
});

describe('the switch, and a look without removing', () => {
  it.each(['', 'IMAGE_PRUNE=\n', 'IMAGE_PRUNE=true\n'])('on with the tag that carries it (%j)', (line) => {
    const s = stage(`${LIVE_ENV}${line}`);
    const r = prune(s);
    expect(r.status, r.out).toBe(0);
    expect(r.calls).toContain('docker builder prune --force --filter until=336h');
  });

  it('IMAGE_PRUNE=false: Docker is not asked, nothing goes, and the record says so', () => {
    const s = stage(`${LIVE_ENV}IMAGE_PRUNE=false\n`);
    s.images([UNNAMED]);
    const r = prune(s, { day: 5 });
    expect(r.status, r.out).toBe(0);
    expect(r.calls).toEqual([]);
    expect(record(s)[2]).toBe('off');
  });

  it('any other word is refused by its key, never printed, and nothing goes', () => {
    const s = stage(`${LIVE_ENV}IMAGE_PRUNE=weekly-please\n`);
    const r = prune(s);
    expect(r.status).toBe(2);
    expect(r.out).toContain('IMAGE_PRUNE');
    expect(r.out).not.toContain('weekly-please');
    expect(r.calls).toEqual([]);
  });

  it.each(['  IMAGE_PRUNE=false\n', 'IMAGE_PRUNE =false\n', 'IMAGE_PRUNE: false\n'])(
    'a line this does not read (%j) is refused, not taken for a line that is not there',
    (line) => {
      const r = prune(stage(`${LIVE_ENV}${line}`));
      expect(r.status, r.out).toBe(2);
      expect(r.out).toContain('IMAGE_PRUNE');
      expect(r.calls).toEqual([]);
    },
  );

  it('without --remove it names what a run would remove, removes nothing, and leaves its own notes as they were', () => {
    const s = stage();
    s.images([UNNAMED, OLD_POSTGRES]);
    runs(s, 0, 13);
    s.images([UNNAMED, OLD_POSTGRES]);
    const notes = readFileSync(join(s.persist, 'image-prune', 'unused'), 'utf8');
    const last = record(s);
    const r = prune(s, { day: 14, args: [] });
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain(OLD_POSTGRES.names![0]);
    expect(r.out).toMatch(/nothing was removed/);
    expect(ids(s)).toHaveLength(2);
    expect(r.calls.filter((c) => /image rm|builder prune/.test(c))).toEqual([]);
    expect(readFileSync(join(s.persist, 'image-prune', 'unused'), 'utf8')).toBe(notes);
    expect(record(s)).toEqual(last);
  });

  it("refuses the OTA stack's .env, a missing one, and an argument it does not know, before Docker is asked", () => {
    const ota = prune(stage(OTA_ENV));
    expect(ota.status).toBe(2);
    expect(ota.out).toContain('STACK_KIND');
    const none = stage();
    rmSync(join(none.compose, '.env'));
    expect(prune(none).status).toBe(2);
    const arg = prune(stage(), { args: ['--all'] });
    expect(arg.status).toBe(2);
    expect([...ota.calls, ...arg.calls]).toEqual([]);
  });
});

describe('what it says', () => {
  it('the last line and the record give what went and the free space before and after', () => {
    const s = stage();
    s.images([UNNAMED, OLD_POSTGRES, THEIRS]);
    runs(s, 0, 13);
    s.images([UNNAMED, OLD_POSTGRES, THEIRS]);
    writeFileSync(join(s.persist, 'image-prune', 'unused'), `${UNNAMED.id} ${START}\n${OLD_POSTGRES.id} ${START}\n`);
    writeFileSync(s.env.STUB_FREE!, String(40 * 1024 * 1024));
    const r = prune(s, { day: 14 });
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain('1 image(s) without a name, 1 old version(s) and 4.2GB of build cache removed');
    expect(r.out).toContain('free space on Docker\'s disk 40.0 GB before, 44.0 GB after');
    expect(r.out).toContain(OLD_POSTGRES.names![0]);
    expect(record(s)).toEqual([String(START + 14 * DAY), iso(START + 14 * DAY), 'removed', '1', '1', '4.2GB', '40.0', '44.0']);
    for (const f of ['last', 'unused']) expect(statSync(join(s.persist, 'image-prune', f)).mode & 0o077, f).toBe(0);
    expect(r.out).not.toContain(SENTINEL);
  });

  it("a total Docker's prune did not give, and a disk that cannot be read, are left out, never made up", () => {
    const s = stage();
    s.images([UNNAMED]);
    const r = prune(s, { env: { STUB_CACHE_TOTAL: 'nothing this knows', STUB_DF_FAIL: '1' } });
    expect(r.status, r.out).toBe(0);
    expect(record(s).slice(2)).toEqual(['removed', '0', '0', '-', '-', '-']);
    expect(r.out).toMatch(/free space on Docker's disk not read/);
    // The plugin's other way to say it, "Total reclaimed space".
    prune(s, { env: { STUB_CACHE_TOTAL: 'Total reclaimed space: 512MB' } });
    expect(record(s)[5]).toBe('512MB');
  });
});

describe('never a volume, a container or a prune of images', () => {
  it('over every call of every case above, Docker was asked only what the rule needs', () => {
    expect(ALL_CALLS.length, 'no call was seen: this checks nothing').toBeGreaterThan(100);
    const allowed =
      /^docker (?:info --format|ps --all --quiet --no-trunc$|container inspect --format|image ls --all --quiet --no-trunc$|image inspect --format|image rm [^-\s]\S*$|builder prune --force --filter until=336h$)/;
    expect([...new Set(ALL_CALLS.filter((c) => !allowed.test(c)))]).toEqual([]);
    // Nor does a path no case above took: every docker command in its code.
    const code = readFileSync(join(ROOT, PRUNE_REL), 'utf8')
      .split('\n')
      .filter((l) => !/^\s*#/.test(l) && /\bdocker\b/.test(l));
    expect(code.length).toBeGreaterThan(5);
    expect(code.filter((l) => /\bdocker (?:volume|system|network|rm|stop|kill|compose)\b|image prune|image rm [^"]|--volumes/.test(l))).toEqual([]);
  });
});
