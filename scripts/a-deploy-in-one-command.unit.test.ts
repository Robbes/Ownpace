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
 *
 * WHAT THE CHECK SAYS IS IN THE CHECK'S OWN FORM. This script reads its lines, to
 * tell a hold that is not ready from anything else and a deploy with no way back
 * from one that has it. So the lines here are printed by `deploy-check.sh`'s own
 * functions, taken from it, and the words of its hold and of its dry run are
 * held to its source: a check that said them another way would leave this one
 * waiting for nothing, or beginning what it should ask about.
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

/** The check whose lines it reads, and the functions that print them, as they stand there. */
const theCheck = readFileSync(join(dirname(SCRIPT), 'deploy-check.sh'), 'utf8');
function printed(name: string): string {
  const block = new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}$`, 'm').exec(theCheck);
  if (!block) throw new Error(`deploy-check.sh no longer defines ${name}()`);
  return block[0];
}
const PRINTS = [/^MAX_LINE=.*$/m.exec(theCheck)![0], 'CHECKS=0; FAILS=0; VERBOSE=""; DETAIL=""; ERR_FILE=/dev/null', ...['emit', 'pass', 'fail', 'check', 'finish'].map(printed)].join('\n');

type Line = readonly ['ok' | 'stop', name: string, what: string];
/** What the check prints for these checks and what each found, and its exit. */
function checked(...lines: readonly Line[]): Says {
  const program = [
    PRINTS,
    ...lines.map(([verdict, , what], i) => `c${i}() { ${verdict === 'ok' ? 'pass' : 'fail'} ${JSON.stringify(what)}; }`),
    ...lines.map(([, name], i) => `check ${JSON.stringify(name)} c${i}`),
    'finish',
  ].join('\n');
  const r = spawnSync('bash', ['-c', program], { encoding: 'utf8' });
  if (r.stderr) throw new Error(r.stderr);
  return { out: r.stdout.trimEnd(), exit: r.status ?? -1 };
}
const DRY_RUN = (what: string): Says => checked(['ok', 'runner', 'off'], ['ok', 'dry run', what]);
const REVERSIBLE = DRY_RUN('passes; a deploy now would be reversible');
const NO_HOLD = checked(['stop', 'hold', 'none open: start it in the app'], ['stop', 'dry run', 'refused: no hold is open']);
const YOUNG = (minutes: number, ...before: readonly Line[]) =>
  checked(
    ...before,
    ['stop', 'hold', `on for ${minutes} min; the deploy waits until 5`],
    ['stop', 'dry run', `refused: the hold began ${minutes} minute(s) ago`],
  );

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
  before: [REVERSIBLE],
  visits: { out: '[site-visits] counted' },
  deploy: { out: `[deploy-live] ${TAG} took` },
  after: [checked(['ok', 'visits', 'counted since the deploy'])],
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
        NO_HOLD,
        NO_HOLD,
        YOUNG(1),
        checked(['stop', 'hold', 'on for 6 min, 1 pass(es) still in flight: wait'], ['stop', 'dry run', 'refused: a pass runs']),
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
    ['the runner is on', { before: [checked(['stop', 'runner', 'a CI runner is on'])] }, 'STOP runner: a CI runner is on'],
    [
      'the runner is on and the hold is young',
      { before: [YOUNG(2, ['stop', 'runner', 'a CI runner is on'])] },
      'STOP runner: a CI runner is on',
    ],
    [
      'the hold is fine and the dry run is not',
      { before: [checked(['ok', 'hold', 'on for 9 min, nothing in flight'], ['stop', 'dry run', 'refused: the disk is full'])] },
      'the disk is full',
    ],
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
    const { exit, out, calls } = deployDay({ before: [NO_HOLD] });
    expect(exit).toBe(1);
    expect(calls.filter((c) => c === 'sleep 60')).toHaveLength(30);
    expect(out).toContain('The hold was not ready in 30 tries, a minute apart.');
    expect(calls).not.toContain(`deploy ${TAG}`);
  });

  // Each way the check has of saying it.
  it.each([
    'passes; a deploy now would be one-way',
    'passes, one-way; it would build 2 image(s) first',
    'passes, one-way; it would build 1 image(s) first; way back: the kept copy',
    'passes; one-way, and its way back is the copy it keeps (11 h old)',
  ])('does not begin a deploy with no way back unless the command says so: %s', (what) => {
    const oneWay = { before: [DRY_RUN(what)] };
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
    const { exit, out, calls } = deployDay({ after: [checked(['stop', 'visits', 'no count since the deploy']), ...FINE.after] });
    expect(calls, out).toEqual([...WHOLE, 'sleep 300', `after ${TAG}`]);
    expect(exit).toBe(0);
  });

  it('says that live runs the tag when the check after stops twice, and does not say that it is done', () => {
    const { exit, out } = deployDay({ after: [checked(['stop', 'api and worker', 'not healthy'])] });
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

  it('knows the words of the check it waits on, as that check has them', () => {
    // Its hold, and why it is not ready.
    expect(theCheck).toContain("  check hold check_hold\n");
    expect(theCheck).toContain('fail "none open: start it in the app"');
    expect(theCheck).toContain('fail "on for $((age / 60)) min; the deploy waits until ${QUIET_MINUTES}"');
    // Its dry run: every pass of it names the verdict, and nothing else says whether there is a way back.
    const dryRun = printed('check_dry_run');
    expect(theCheck).toContain("  check 'dry run' check_dry_run\n");
    const passes = dryRun.split('\n').filter((l) => /\bpass "/.test(l)).map((l) => l.slice(l.indexOf('pass "')));
    expect(passes).toHaveLength(4);
    for (const l of passes) expect(l).toMatch(/one-way|\$\{verdict\}/);
  });

  it('is never handed the runner, the hold or a password: those stay with whoever deploys', () => {
    const commands = source.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    expect(commands).not.toMatch(/\bsudo\b|systemctl|operator\.sh/);
    expect(commands.trimEnd().endsWith('main "$@"\nexit $?')).toBe(true);
  });
});
