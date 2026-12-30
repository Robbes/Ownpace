// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TEST SITE THAT STAYED BEHIND ITS APP (workplan 0132 T1g).
 *
 * The nightly managed gate replaces the OTA stack's app on every run. The site
 * beside it, www.ota.ownpace.eu, moved only when a person rebuilt it, and on
 * 2026-12-30 the owner, there to look at a release before it went to live,
 * found an older one. `deploy/compose/www-ota.sh` builds it from the gate's
 * own checkout and brings it up, and the gate runs that after its smoke.
 *
 * This runs the script as it is, with the site's real build, in a checkout of
 * its own. Two things stand in. `docker` answers what the script asks and
 * writes down what it was told to bring up. And a small web server is nginx:
 * from the moment `up` was called it serves the directory that the compose
 * file Docker was given mounts, found the way Compose finds it, beside that
 * file. So a site put where the container does not look answers nothing here
 * either.
 */
import { execFile, execFileSync } from 'node:child_process';
import {
  chmodSync,
  closeSync,
  constants,
  cpSync,
  existsSync,
  fstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
// Each run builds the whole site, and one case builds it five times.
vi.setConfig({ testTimeout: 60_000 });
const COMPOSE = join(REPO, 'deploy/compose');
/** An address nobody has (RFC 5737), where a front's would stand. */
const FRONT = '192.0.2.10';

interface Compose {
  readonly name: string;
  readonly services: { readonly www: { readonly build: string; readonly volumes: readonly string[] } };
}
const composeAt = (file: string) => parse(readFileSync(file, 'utf8')) as Compose;

let root = '';
let server: Server;
let port = 0;
/** What the web server serves as nginx would: the world under test. */
let served: World | undefined;
/** Pages the web server does not have, whatever the disk says. */
let lost: readonly string[] = [];

interface World {
  readonly at: string;
  readonly checkout: string;
  readonly persisted: string;
  readonly state: string;
}

/** The compose file that `up` was last called with, or nothing. */
const broughtUp = (w: World) => (existsSync(join(w.state, 'up')) ? readFileSync(join(w.state, 'up'), 'utf8').trim() : undefined);
const calls = (w: World) => (existsSync(join(w.state, 'calls')) ? readFileSync(join(w.state, 'calls'), 'utf8') : '');

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'www-ota-'));
  server = createServer((req, res) => {
    const file = served && broughtUp(served);
    const path = decodeURIComponent((req.url ?? '/').slice(1)) || 'index.html';
    if (!file || lost.includes(path)) return void res.writeHead(404).end('not here');
    const mount = composeAt(file).services.www.volumes.find((v) => v.includes(':/usr/share/nginx/html'))!;
    const page = join(resolve(dirname(file), mount.split(':')[0]!), path);
    if (!existsSync(page)) return void res.writeHead(404).end('not here');
    res.writeHead(200, { 'content-type': 'text/html' }).end(readFileSync(page));
  });
  await new Promise<void>((up) => server.listen(0, '127.0.0.1', up));
  port = (server.address() as AddressInfo).port;
});
afterAll(async () => {
  await new Promise((down) => server.close(down));
  rmSync(root, { recursive: true, force: true });
});

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim();

/** A checkout with the site and this script in it, its `.env`, and a machine to run it on. */
function world(env: Record<string, string>, machine: { runs?: boolean; publishes?: string; docker?: 'down' } = {}): World {
  const at = mkdtempSync(join(root, 'world-'));
  const checkout = join(at, 'checkout');
  const compose = join(checkout, 'deploy/compose');
  mkdirSync(compose, { recursive: true });
  cpSync(join(REPO, 'site'), join(checkout, 'site'), {
    recursive: true,
    filter: (from) => !/\.test\.ts$/.test(from) && relative(REPO, from) !== join('site', 'dist'),
  });
  cpSync(join(REPO, 'package.json'), join(checkout, 'package.json'));
  for (const file of ['www-ota.sh', 'env-read.sh', 'stack-kind.sh', 'own-addresses.sh', 'managed.yml', 'www.yml', 'www-nginx.conf']) {
    cpSync(join(COMPOSE, file), join(compose, file));
  }
  cpSync(join(COMPOSE, 'nginx'), join(compose, 'nginx'), { recursive: true });
  writeFileSync(join(checkout, '.gitignore'), 'site/dist\ndeploy/compose/.env\n');
  writeFileSync(
    join(compose, '.env'),
    Object.entries({ WEB_URL: 'https://app.test.example', WWW_PORT: String(port), WWW_BIND: FRONT, ...env })
      .map(([key, value]) => `${key}=${value}\n`)
      .join(''),
  );
  git(checkout, 'init', '-q');
  git(checkout, 'add', '-A');
  git(checkout, 'commit', '-qm', 'one');

  const state = join(at, 'state');
  const bin = join(at, 'bin');
  mkdirSync(state);
  mkdirSync(bin);
  writeFileSync(
    join(bin, 'docker'),
    `#!/usr/bin/env bash
echo "docker $*" >> '${state}/calls'
${machine.docker === 'down' ? "echo 'Cannot connect to the Docker daemon' >&2; exit 1" : ''}
case "$1" in
  ps) ${machine.runs ? 'echo c0ffee' : ':'} ;;
  inspect) echo '${machine.publishes ?? `127.0.0.1 ${FRONT}`} ' ;;
  compose)
    while [ $# -gt 0 ]; do [ "$1" != -f ] || file="$2"; [ "$1" != up ] || up=1; shift; done
    [ -z "\${up:-}" ] || echo "$file" > '${state}/up'
    echo 'Container ownpace-www  Started on ${FRONT}' ;;
esac
`,
  );
  chmodSync(join(bin, 'docker'), 0o755);
  return { at, checkout, persisted: join(at, 'home/.persistent'), state };
}

/** Run the script there, with the web server serving that machine. */
async function run(w: World, env: Record<string, string> = {}): Promise<{ code: number; said: string }> {
  served = w;
  return new Promise((done) => {
    execFile(
      join(w.checkout, 'deploy/compose/www-ota.sh'),
      {
        env: {
          PATH: `${join(w.at, 'bin')}:${process.env.PATH}`,
          HOME: join(w.at, 'home'),
          NO_PROXY: '127.0.0.1',
          no_proxy: '127.0.0.1',
          WWW_OTA_WAITS: '2',
          ...env,
        },
      },
      (error, out, err) => done({ code: error ? Number(error.code) : 0, said: `${out}${err}` }),
    );
  });
}
const siteOf = (w: World, project = 'ownpace-managed') => join(w.persisted, project, 'www');
const page = (w: World, path: string) => readFileSync(join(siteOf(w), 'site/dist', path), 'utf8');

describe('the site beside the test stack’s app', () => {
  it('is built from this checkout, brought up, and answers with every page it has', async () => {
    const w = world({ OWNPACE_STAGE: 'alpha' }, { runs: true });
    const { code, said } = await run(w);
    expect(said).toMatch(/the site beside this stack's app is at v\S+ · [0-9a-f]{7}, and all \d{2,} pages answer\./);
    expect(code).toBe(0);
    const commit = git(w.checkout, 'rev-parse', 'HEAD').slice(0, 7);
    const { version } = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')) as { version: string };
    expect(page(w, 'index.html')).toContain(`v${version} · ${commit}`);
  });

  it('sends people to the app beside it, and is not for a search engine', async () => {
    const w = world({});
    expect((await run(w)).code).toBe(0);
    expect(page(w, 'index.html')).toContain('https://app.test.example/');
    expect(page(w, 'index.html')).not.toContain('https://app.ownpace.eu');
    expect(page(w, 'index.html')).toMatch(/<meta name="robots" content="noindex/);
  });

  it('says what that app says of its stage, its country and its Google scopes', async () => {
    // Builds that differ in one setting alone; the commit in the stamp is each checkout's own.
    const built = async (env: Record<string, string>) => {
      const w = world(env);
      expect((await run(w)).code).toBe(0);
      return (path: string) =>
        existsSync(join(siteOf(w), 'site/dist', path)) ? page(w, path).replace(/( · )[0-9a-f]{7}/g, '$1') : 'no such page';
    };
    const [plain, again] = [await built({}), await built({})];
    for (const [setting, value, path] of [
      ['OWNPACE_STAGE', 'alpha', 'alpha-guide.html'],
      ['OWNPACE_COUNTRY', 'NL', 'index.html'],
      ['GOOGLE_ACCOUNT_SCOPE_CLASS', 'restricted', 'leaving-google.html'],
    ] as const) {
      expect(again(path), 'two builds of the same settings read the same').toBe(plain(path));
      expect((await built({ [setting]: value }))(path), `${setting} did not reach the build`).not.toBe(plain(path));
    }
  });

  it('stands on its own directory: a checkout cleaned by the next job takes nothing from it', async () => {
    const w = world({}, { runs: true });
    expect((await run(w)).code).toBe(0);
    const file = broughtUp(w)!;
    expect(file).toBe(join(siteOf(w), 'deploy/compose/www.yml'));
    const { build, volumes } = composeAt(file).services.www;
    const needs = [build, ...volumes.map((v) => v.split(':')[0]!)].map((path) => resolve(dirname(file), path));
    expect(needs.length).toBe(3);
    git(w.checkout, 'clean', '-qffdx');
    for (const path of needs) {
      expect(relative(siteOf(w), path), `${basename(path)} is outside the site’s own directory`).not.toMatch(/^\.\./);
      expect(existsSync(path), `${path} is gone with the checkout's`).toBe(true);
    }
    expect(existsSync(join(needs[0]!, 'Dockerfile'))).toBe(true);
    expect((await fetch(`http://127.0.0.1:${port}/nl/prijzen.html`)).status).toBe(200);
  });

  it('keeps the directory a running nginx looks into, and leaves nothing of the build before', async () => {
    const w = world({}, { runs: true });
    expect((await run(w)).code).toBe(0);
    const dist = join(siteOf(w), 'site/dist');
    // Held open, as a mount holds it: a directory made anew cannot get its number back.
    const held = openSync(dist, constants.O_RDONLY | constants.O_DIRECTORY);
    writeFileSync(join(dist, 'a-page-that-went.html'), 'old');
    writeFileSync(join(siteOf(w), 'deploy/compose/www.yml'), 'old');
    try {
      expect((await run(w)).code).toBe(0);
      expect(statSync(dist).ino, 'the running nginx looks into a directory that is gone').toBe(fstatSync(held).ino);
    } finally {
      closeSync(held);
    }
    expect(existsSync(join(dist, 'a-page-that-went.html'))).toBe(false);
    expect(readFileSync(join(siteOf(w), 'deploy/compose/www.yml'), 'utf8')).toBe(readFileSync(join(COMPOSE, 'www.yml'), 'utf8'));
  });

  it('is brought up under the name www.yml gives it, and another stack’s under that stack’s', async () => {
    const w = world({}, { runs: true });
    await run(w);
    expect(calls(w)).toMatch(/^docker compose -p ownpace-www -f \S+ --env-file \S+ up -d --force-recreate$/m);
    const second = world({ COMPOSE_PROJECT_NAME: 'second' });
    expect((await run(second)).code).toBe(0);
    expect(calls(second)).toMatch(/^docker compose -p second-www /m);
    expect(broughtUp(second)).toBe(join(siteOf(second, 'second'), 'deploy/compose/www.yml'));
  });

  it('goes where the gate keeps the stack’s settings, when that is somewhere else', async () => {
    const w = world({});
    const elsewhere = join(w.at, 'elsewhere');
    expect((await run(w, { MANAGED_ENV_PERSIST_DIR: elsewhere })).code).toBe(0);
    expect(broughtUp(w)).toBe(join(elsewhere, 'www/deploy/compose/www.yml'));
  });
});

describe('what it refuses, with the site that runs left as it is', () => {
  const untouched = (w: World) => {
    expect(broughtUp(w), 'something was brought up').toBeUndefined();
    expect(existsSync(siteOf(w)), 'something was written').toBe(false);
  };

  it('live’s .env, before it asks Docker anything', async () => {
    const w = world({ STACK_KIND: 'production', COMPOSE_PROJECT_NAME: 'ownpace-live' }, { runs: true });
    const { code, said } = await run(w);
    expect(code).toBe(1);
    expect(said).toContain('STOPPED: this checkout\'s .env is live\'s. Live\'s copy of the site moves with deploy-live.sh alone.');
    expect(calls(w)).toBe('');
    untouched(w);
  });

  it('an empty WWW_BIND, when the running site answers on more than the machine itself', async () => {
    for (const publishes of [`127.0.0.1 ${FRONT}`, 'everywhere']) {
      const w = world({ WWW_BIND: '' }, { runs: true, publishes });
      const { code, said } = await run(w);
      expect(code, publishes).toBe(1);
      expect(said).toContain('its public name would stop answering. Set WWW_BIND to the value WEB_BIND has');
      expect(said).not.toContain(FRONT);
      untouched(w);
    }
  });

  it('and no other empty WWW_BIND: a site on the machine alone, or none yet', async () => {
    for (const machine of [{ runs: true, publishes: '127.0.0.1' }, { runs: false }]) {
      expect((await run(world({ WWW_BIND: '' }, machine))).code, JSON.stringify(machine)).toBe(0);
    }
  });

  it('a site that does not build, saying why', async () => {
    const w = world({ WEB_URL: 'http://localhost:3123' }, { runs: true });
    const { code, said } = await run(w);
    expect(code).toBe(1);
    expect(said).toContain('Cannot derive a status URL');
    expect(said).toContain('The one that runs is as it was.');
    untouched(w);
  });

  it('no app to send people to, no .env, and a Docker that does not answer', async () => {
    const noApp = world({ WEB_URL: '' });
    expect((await run(noApp)).said).toContain('STOPPED: WEB_URL is empty');
    untouched(noApp);
    const noEnv = world({});
    rmSync(join(noEnv.checkout, 'deploy/compose/.env'));
    expect((await run(noEnv)).said).toContain('STOPPED: there is no .env beside this script');
    untouched(noEnv);
    const noDocker = world({ WWW_BIND: '' }, { docker: 'down' });
    expect((await run(noDocker)).said).toContain('STOPPED: Docker could not be asked which site runs');
    untouched(noDocker);
  });
});

describe('what it does not take for a site at this commit', () => {
  it('one that did not come up', async () => {
    const { code, said } = await run(world({}, { docker: 'down' }));
    expect(code).toBe(1);
    expect(said).toContain('STOPPED: the site did not come up (above).');
  });

  it('one that still says another version', async () => {
    const w = world({});
    lost = ['index.html'];
    try {
      const { code, said } = await run(w);
      expect(code).toBe(1);
      expect(said).toMatch(/STOPPED: the site does not say v\S+ · [0-9a-f]{7} on its home page/);
    } finally {
      lost = [];
    }
  });

  it('one with a page that does not answer, which it names', async () => {
    const w = world({});
    lost = ['nl/prijzen.html'];
    try {
      const { code, said } = await run(w);
      expect(code).toBe(1);
      expect(said).toMatch(/STOPPED: 1 of \d+ pages do not answer: nl\/prijzen\.html \(404\)/);
    } finally {
      lost = [];
    }
  });

  it('and it never prints the address its public name leads to', async () => {
    const { said } = await run(world({}, { runs: true }));
    expect(said).toContain('Container ownpace-www  Started on <WWW_BIND>');
    expect(said).not.toContain(FRONT);
  });
});

describe('the nightly gate moves it', () => {
  interface Step {
    readonly name?: string;
    readonly run?: string;
    readonly if?: string;
  }
  const workflows = join(REPO, '.github/workflows');
  const steps = (parse(readFileSync(join(workflows, 'e2e-managed.yml'), 'utf8')) as { jobs: { 'e2e-managed': { steps: Step[] } } }).jobs[
    'e2e-managed'
  ].steps;
  const at = (script: string) => steps.findIndex((s) => s.run?.includes(script));

  it('after the smoke and the drill, so only when the app beside it is proven', () => {
    expect(at('./deploy/compose/www-ota.sh')).toBeGreaterThan(at('./deploy/compose/restore-drill.sh'));
    expect(at('./deploy/compose/restore-drill.sh')).toBeGreaterThan(at('./deploy/compose/smoke-managed.sh'));
    expect(at('./deploy/compose/smoke-managed.sh')).toBeGreaterThan(0);
    expect(steps[at('./deploy/compose/www-ota.sh')]!.if, 'it runs only when every step before it passed').toBeUndefined();
  });

  it('and no workflow brings www.yml up in another way', () => {
    const others = readdirSync(workflows).filter((f) =>
      readFileSync(join(workflows, f), 'utf8')
        .split('\n')
        .some((line) => !/^\s*#/.test(line) && /docker compose\b[^#]*www\.yml[^#]*\bup\b/.test(line)),
    );
    expect(others).toEqual([]);
  });
});
