// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DEPLOY IN ONE COMMAND (workplan 0187 T8; the owner, 2026-12-21: *"The
 * deployment now costs a lot of steps, that I copy paste. Can you perhaps merge
 * most of the steps into one or a few scripts"*).
 *
 * `deploy-day.sh` runs what stands between the hold and the runner: the check
 * before, the visits, the deploy, and the check after. Each is a script of its
 * own with tests of its own. What is held here is what this one adds: their
 * order, the two waits, and that nothing goes on after a STOP.
 *
 * It runs as an owner runs it: in a git checkout at the running release, with an
 * annotated tag on an origin, from the checkout or handed over by bash out of
 * git's objects. The four scripts are stand-ins that write down that they were
 * asked and answer what a case says, and so is `sleep`. The stand-in for the
 * deploy moves the checkout to the tag, as the real one does, and with it the
 * script that is running.
 *
 *  - all well: before, visits, deploy, ten minutes, after, and what is left to
 *    do by hand;
 *  - it waits for the hold, and for nothing else: any other STOP ends it with
 *    nothing moved, and so does a hold that is never ready;
 *  - a one-way deploy is not begun unless the command line says so;
 *  - a deploy that did not take is not checked, and an `after` that stops is
 *    asked once more;
 *  - outside tmux it does not begin.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy', 'compose', 'deploy-day.sh');
const source = readFileSync(SCRIPT, 'utf8');
const TAG = 'v0.2.0-alpha.99';

const ALL_OK = 'ALL OK (22 checks)';
const REVERSIBLE = 'ok   dry run: passes; a deploy now would be reversible';
const ONE_WAY = 'ok   dry run: passes; a deploy now would be one-way';
const NO_HOLD = ['STOP hold: none open: start it in the app', 'STOP dry run: refused: no hold is open', 'STOP: 2 of 22 checks failed'].join('\n');
const YOUNG = (minutes: number) =>
  [
    'ok   runner: off',
    `STOP hold: on for ${minutes} min; the deploy waits until 5`,
    `STOP dry run: refused: the hold began ${minutes} minute(s) ago`,
    'STOP: 2 of 22 checks failed',
  ].join('\n');

/** What a stand-in says, and its exit. A list is said in turn, its last one again and again. */
interface Says {
  readonly out: string;
  readonly exit?: number;
}
interface World {
  readonly before?: readonly Says[];
  readonly visits?: Says;
  readonly deploy?: Says;
  readonly after?: readonly Says[];
  readonly args?: readonly string[];
  readonly env?: Record<string, string | undefined>;
  /** Run from git's objects, in a checkout that has no copy of the script. */
  readonly fromTheTag?: boolean;
}

const FINE: Required<Pick<World, 'before' | 'visits' | 'deploy' | 'after'>> = {
  before: [{ out: `${REVERSIBLE}\n${ALL_OK}` }],
  visits: { out: '[site-visits] counted' },
  deploy: { out: `[deploy-live] ${TAG} took` },
  after: [{ out: 'ALL OK (21 checks)' }],
};

let origin: string;
let root: string;
let git: (cwd: string, ...args: string[]) => void;

/** A stand-in: it writes down that it was asked, and answers from the files a case wrote. */
const standIn = (name: string, extra = '') =>
  [
    '#!/usr/bin/env bash',
    `name="${name}"; [ -z "\${1:-}" ] || [ "${name}" != check ] || name="$1"`,
    'printf "%s %s\\n" "$name" "${2:-${1:-}}" >> "$WORLD/calls"',
    'n="$(cat "$WORLD/$name.next" 2>/dev/null || echo 1)"',
    '[ -f "$WORLD/$name.$n" ] || n=$((n - 1))',
    'echo $((n + 1)) > "$WORLD/$name.next"',
    extra,
    'tail -n +2 "$WORLD/$name.$n"',
    'exit "$(head -n 1 "$WORLD/$name.$n")"',
  ].join('\n');

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'deploy-day-'));
  git = (cwd, ...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  };
  origin = join(root, 'origin');
  const compose = join(origin, 'deploy', 'compose');
  mkdirSync(compose, { recursive: true });
  const write = (file: string, text: string) => {
    writeFileSync(join(compose, file), `${text}\n`);
    chmodSync(join(compose, file), 0o755);
  };
  git(root, 'init', '-q', '-b', 'main', origin);
  // The running release: it has the scripts, and not this one.
  write('site-visits.sh', standIn('visits'));
  write('deploy-check.sh', 'echo "the running release’s own check was asked" >> "$WORLD/calls"; exit 9');
  write('deploy-live.sh', standIn('deploy', `git checkout -q "$1"`));
  git(origin, 'add', '-A');
  git(origin, 'commit', '-q', '-m', 'the running release');
  git(origin, 'tag', '-a', 'v0.2.0-alpha.98', '-m', 'the running release');
  // The tag: this script, and the check that knows it.
  write('deploy-day.sh', source);
  write('deploy-check.sh', standIn('check'));
  git(origin, 'add', '-A');
  git(origin, 'commit', '-q', '-m', 'the release');
  git(origin, 'tag', '-a', TAG, '-m', 'the release');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Run a deploy in a world of its own, from live's checkout at the running release. */
function deployDay(world: World = {}) {
  const at = mkdtempSync(join(root, 'world-'));
  const live = join(at, 'live');
  git(root, 'clone', '-q', origin, live);
  git(live, 'checkout', '-q', 'v0.2.0-alpha.98');
  if (!world.fromTheTag) {
    cpSync(SCRIPT, join(live, 'deploy', 'compose', 'deploy-day.sh'));
    // Untracked here and tracked at the tag: git would refuse to move over it.
    git(live, 'update-index', '--add', '--', 'deploy/compose/deploy-day.sh');
    git(live, 'commit', '-q', '-m', 'live has it');
  }
  const say = (name: string, all: readonly Says[]) =>
    all.forEach(({ out, exit = 0 }, i) => writeFileSync(join(at, `${name}.${i + 1}`), `${exit}\n${out}\n`));
  say('before', world.before ?? FINE.before);
  say('visits', [world.visits ?? FINE.visits]);
  say('deploy', [world.deploy ?? FINE.deploy]);
  say('after', world.after ?? FINE.after);
  const bin = join(at, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'sleep'), '#!/usr/bin/env bash\nprintf "sleep %s\\n" "$1" >> "$WORLD/calls"\n');
  chmodSync(join(bin, 'sleep'), 0o755);
  const args = world.args ?? [TAG];
  const command = world.fromTheTag
    ? ['bash', '-c', `bash <(git show ${TAG}:deploy/compose/deploy-day.sh) "$@"`, 'bash', ...args]
    : ['./deploy/compose/deploy-day.sh', ...args];
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, WORLD: at, TMUX: '/tmp/tmux-1000/default,1,0', ...world.env };
  const r = spawnSync(command[0]!, command.slice(1), { cwd: live, encoding: 'utf8', env, timeout: 60_000 });
  const calls = existsSync(join(at, 'calls')) ? readFileSync(join(at, 'calls'), 'utf8').split('\n').filter(Boolean) : [];
  return { exit: r.status, out: r.stdout + r.stderr, calls };
}

const WHOLE = [`before ${TAG}`, 'visits ', `deploy ${TAG}`, 'sleep 600', `after ${TAG}`];

describe('a deploy in one command', () => {
  it('asks before, counts the visits, deploys, waits ten minutes, asks after, and says what is left by hand', () => {
    const { exit, out, calls } = deployDay();
    expect(calls, out).toEqual(WHOLE);
    expect(exit).toBe(0);
    expect(out).toContain(`DONE: live runs ${TAG}, and the check after said ALL OK.`);
    const left = out.slice(out.indexOf('Left for you'));
    for (const by of ['The CI runner on', 'The check from outside', 'The hold off', `deploy-check.sh afternoon ${TAG}`]) expect(left).toContain(by);
    expect(left.indexOf('The check from outside')).toBeLessThan(left.indexOf('The hold off'));
  });

  it('runs the same out of git’s objects, in a checkout that has no copy of it', () => {
    const { exit, out, calls } = deployDay({ fromTheTag: true });
    expect(calls, out).toEqual(WHOLE);
    expect(exit).toBe(0);
  });

  it('waits a minute at a time for a hold that is not on yet, too young, or not drained, and says each once', () => {
    const { exit, out, calls } = deployDay({
      before: [
        { out: NO_HOLD, exit: 1 },
        { out: NO_HOLD, exit: 1 },
        { out: YOUNG(1), exit: 1 },
        { out: 'STOP hold: on for 6 min, 1 pass(es) still in flight: wait\nSTOP dry run: refused: a pass runs\nSTOP: 2 of 22 checks failed', exit: 1 },
        ...FINE.before,
      ],
    });
    expect(calls).toEqual([
      ...Array.from({ length: 4 }, () => [`before ${TAG}`, 'sleep 60']).flat(),
      ...WHOLE,
    ]);
    expect(exit, out).toBe(0);
    expect(out.match(/waiting for the hold: none open: start it in the app/g)).toHaveLength(1);
    expect(out).toContain('waiting for the hold: on for 1 min; the deploy waits until 5');
    expect(out).toContain('waiting for the hold: on for 6 min, 1 pass(es) still in flight: wait');
  });

  it.each<[string, World, string]>([
    ['the runner is on', { before: [{ out: 'STOP runner: a CI runner is on\nSTOP: 1 of 22 checks failed', exit: 1 }] }, 'STOP runner: a CI runner is on'],
    [
      'the runner is on and the hold is young',
      { before: [{ out: `STOP runner: a CI runner is on\n${YOUNG(2)}`, exit: 1 }] },
      'STOP runner: a CI runner is on',
    ],
    ['the hold is fine and the dry run is not', { before: [{ out: 'ok   hold: on for 9 min\nSTOP dry run: refused: the disk is full', exit: 1 }] }, 'the disk is full'],
    ['the check cannot run at all', { before: [{ out: 'deploy-check: no .env here', exit: 2 }] }, 'the check before said STOP'],
    ['the visits cannot be counted', { visits: { out: 'GoAccess is not here', exit: 1 } }, 'the visits could not be counted'],
  ])('moves nothing when %s, and says so', (_what, world, said) => {
    const { exit, out, calls } = deployDay(world);
    expect(exit, out).toBe(1);
    expect(out).toContain(said);
    expect(out).toContain('Nothing was moved.');
    expect(calls.filter((c) => c.startsWith('deploy') || c.startsWith('sleep'))).toEqual([]);
  });

  it('gives up on a hold that is not ready after thirty tries, with nothing moved', () => {
    const { exit, out, calls } = deployDay({ before: [{ out: NO_HOLD, exit: 1 }] });
    expect(exit).toBe(1);
    expect(calls.filter((c) => c === 'sleep 60')).toHaveLength(30);
    expect(out).toContain('The hold was not ready in 30 tries, a minute apart.');
    expect(calls).not.toContain(`deploy ${TAG}`);
  });

  it('does not begin a deploy with no way back unless the command says so', () => {
    const oneWay = { before: [{ out: `${ONE_WAY}\n${ALL_OK}` }] };
    const without = deployDay(oneWay);
    expect(without.exit).toBe(1);
    expect(without.out).toContain('this deploy is one-way');
    expect(without.out).toContain('--one-way');
    expect(without.calls).toEqual([`before ${TAG}`]);

    const said = deployDay({ ...oneWay, args: ['--one-way', TAG] });
    expect(said.calls, said.out).toEqual(WHOLE);
    expect(said.exit).toBe(0);
    // Said of a deploy that has a way back, it changes nothing.
    expect(deployDay({ args: [TAG, '--one-way'] }).exit).toBe(0);
  });

  it('does not check a deploy that did not take, and leaves the hold where it is', () => {
    const { exit, out, calls } = deployDay({ deploy: { out: '[deploy-live] did not take: the api did not come up', exit: 1 } });
    expect(exit).toBe(3);
    expect(out).toContain('the deploy did not take (exit 1)');
    expect(out).toContain('The hold is still on');
    expect(calls).toEqual([`before ${TAG}`, 'visits ', `deploy ${TAG}`]);
  });

  it('asks the check after once more, five minutes later, when it stopped', () => {
    const { exit, out, calls } = deployDay({ after: [{ out: 'STOP visits: no count since the deploy', exit: 1 }, ...FINE.after] });
    expect(calls, out).toEqual([...WHOLE, 'sleep 300', `after ${TAG}`]);
    expect(exit).toBe(0);
  });

  it('says that live runs the tag when the check after stops twice, and does not say that it is done', () => {
    const { exit, out } = deployDay({ after: [{ out: 'STOP api and worker: not healthy', exit: 1 }] });
    expect(exit).toBe(4);
    expect(out).toContain(`STOPPED: live runs ${TAG}`);
    expect(out).not.toContain('DONE');
  });

  it('does not begin outside tmux, without a tag, or with one that is not there', () => {
    const bare = deployDay({ env: { TMUX: undefined } });
    expect(bare.exit).toBe(2);
    expect(bare.out).toContain('run it inside tmux');
    expect(bare.calls).toEqual([]);
    expect(deployDay({ args: [] }).exit).toBe(2);
    expect(deployDay({ args: ['main'] }).exit).toBe(2);
    const gone = deployDay({ args: ['v0.2.0-alpha.100'] });
    expect(gone.exit).toBe(1);
    expect(gone.out).toContain('there is no v0.2.0-alpha.100 here');
    expect(gone.calls).toEqual([]);
  });

  it('is never handed the runner, the hold or a password: those stay with whoever deploys', () => {
    const commands = source.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    expect(commands).not.toMatch(/\bsudo\b|systemctl|operator\.sh/);
    expect(commands.trimEnd().endsWith('main "$@"\nexit $?')).toBe(true);
  });
});
