// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ENDING GATE'S OWN LOGIC, HELD OFF THE STACK (workplan 0179 T12): the gate
 * runs once a night on the self-hosted runner and deletes the appliance it is
 * given, so a mistake in it would show only there, as a red night, a green one
 * that tried nothing, or a database deleted before anything was withdrawn.
 *
 *  - it gives the four commands of `docs/selfhost-ending-the-service.md`, read
 *    from the page, in the page's order, with the compose files of the night;
 *    a page that no longer gives those four stops it before the first;
 *  - against a stand-in for compose and the appliance, on both databases, it
 *    passes as the product's rules say, and with one of them broken at a time
 *    it fails for that reason and gives nothing more: the data is deleted only
 *    after *Done*, and never past a Google token;
 *  - the words it waits for are the ones `forget-me` prints
 *    (`apps/selfhost/src/forget-me.ts`; `scripts/package-appliance.unit.test.ts`
 *    runs that program as it is packed);
 *  - nothing it prints or throws holds an address, a port, a name or a home
 *    folder of the machine it runs on. The ones used here are documentation's
 *    (RFC 5737, RFC 3849);
 *  - it runs in `e2e.yml` once, after every other gate and after the
 *    diagnostics that read the appliance it deletes, on both databases, and
 *    only there is it told that it may delete.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import {
  PAGE,
  SAID,
  followThePage,
  masked,
  runDocker,
  stepsOfThePage,
  theNight,
  type Backend,
  type Docker,
  type Ran,
} from './ending-gate-lib.ts';

const page = readFileSync(PAGE, 'utf8');

/** The page's four commands, written out: the page is held to these, and the gate gives the page's. */
const COMMANDS: Readonly<Record<Backend, readonly string[]>> = {
  postgres: [
    'docker compose -f deploy/selfhost/compose.yml stop app',
    'docker compose -f deploy/selfhost/compose.yml run --rm app forget-me.mjs --dry-run',
    'docker compose -f deploy/selfhost/compose.yml run --rm app forget-me.mjs',
    'docker compose -f deploy/selfhost/compose.yml down -v',
  ],
  pglite: [
    'docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.pglite.yml stop app',
    'docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.pglite.yml run --rm app forget-me.mjs --dry-run',
    'docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.pglite.yml run --rm app forget-me.mjs',
    'docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.pglite.yml down -v',
  ],
};

const BACKENDS: readonly Backend[] = ['postgres', 'pglite'];

/** The night's own list, as `e2e.yml` exports it: the development network's file among the page's. */
const FILES: Readonly<Record<Backend, string>> = {
  postgres: '-f deploy/selfhost/compose.yml -f deploy/selfhost/compose.dev.yml ',
  pglite: '-f deploy/selfhost/compose.yml -f deploy/selfhost/compose.dev.yml -f deploy/selfhost/compose.pglite.yml',
};
const OVERRIDE: Readonly<Record<Backend, string>> = { postgres: '', pglite: 'deploy/selfhost/compose.pglite.yml' };
const env = (backend: Backend): Record<string, string> => ({
  ENDING_GATE_DELETES_THE_DATA: 'yes',
  SELFHOST_COMPOSE_FILES: FILES[backend],
  SELFHOST_COMPOSE_OVERRIDE: OVERRIDE[backend],
});

/** What a machine leaves in what compose and a failed connection say. */
const MACHINE = { address: '192.0.2.17', address6: '2001:db8::17', port: '45873', home: '/home/somebody', id: 'c0ffee0123456789c0ffee01' };
const COMPOSE_SAYS =
  ` Container ownpace-selfhost-app-1  Running on ${MACHINE.address}:${MACHINE.port} and [${MACHINE.address6}]:${MACHINE.port}\n` +
  ` read ${MACHINE.home}/work/deploy/selfhost/.env, image sha256:${MACHINE.id}\n`;

type Fault =
  | 'it does not refuse beside a running appliance'
  | 'the refusal gives the other database’s command'
  | 'the appliance does not stop'
  | 'the dry run is not done'
  | 'a Google token is set'
  | 'the run is not done'
  | 'the run gives the other database’s command'
  | 'the run finds no data'
  | 'the data is not deleted'
  | 'a volume outlives it'
  | 'it says Done without the data';

/**
 * Compose and the appliance, as the page's commands meet them: whether the
 * appliance runs, whether its data is there, and what `forget-me` says of each,
 * in the program's words. One rule broken at a time.
 */
function standIn(backend: Backend, fault?: Fault): { docker: Docker; calls: string[]; data: () => boolean } {
  let running = true;
  let data = true;
  const calls: string[] = [];
  const [stop, , , remove] = COMMANDS[backend];
  const other = COMMANDS[backend === 'pglite' ? 'postgres' : 'pglite'];

  const forgetMe = (dryRun: boolean): Ran => {
    if (backend === 'pglite' && running && fault !== 'it does not refuse beside a running appliance') {
      return {
        code: 1,
        out: `${SAID.itWaits} (/data/state/pglite.lock). Looking whether the appliance still runs.\n`,
        err:
          `${COMPOSE_SAYS}The database is open in process 1 on "0123456789ab". ${SAID.nothingWithdrawn}\n` +
          `The appliance has its database open for as long as it runs. ${SAID.stopIt}\n` +
          `  ${fault === 'the refusal gives the other database’s command' ? other[0] : stop}\n`,
      };
    }
    if (!data || (fault === 'the run finds no data' && !dryRun)) {
      const why = backend === 'pglite' ? `${SAID.noDirectory}/data/state/pglite (SELFHOST_PGLITE_DIR).` : SAID.noTables;
      const done = fault === 'it says Done without the data' ? `${SAID.done}${remove}\n` : '';
      return {
        code: 2,
        out: `=== The appliance's database: not read ===\n${why}\n${SAID.onlyYou} — they are in your own accounts:\n${SAID.withoutTheData} It could not read it.\n${done}`,
        err: COMPOSE_SAYS,
      };
    }
    const organisation = `=== Tenant 00000000 (an id), ${SAID.readTheDatabase} ===\n`;
    const google = fault === 'a Google token is set' ? `${SAID.googleTokens}\n  - GOOGLE_REFRESH_TOKEN (google_drive): skipped\n` : '';
    const list = `${SAID.onlyYou} — they are in your own accounts:\n`;
    if (dryRun) {
      return fault === 'the dry run is not done'
        ? { code: 1, out: `${organisation}Dry run complete. Nothing was revoked.\nNOT DONE. A real run could not withdraw 1.\n`, err: COMPOSE_SAYS }
        : { code: 0, out: `${organisation}${google}${list}${SAID.dryRunDone} to withdraw what can be withdrawn.\n`, err: COMPOSE_SAYS };
    }
    if (fault === 'the run is not done') {
      return { code: 1, out: `${organisation}${list}NOT DONE. 1 of the credentials above could not be withdrawn.\n`, err: COMPOSE_SAYS };
    }
    const command = fault === 'the run gives the other database’s command' ? other[3] : remove;
    return { code: 0, out: `${organisation}${google}${list}${SAID.done}${command}\n`, err: COMPOSE_SAYS };
  };

  const docker: Docker = (args) => {
    const words = args.join(' ');
    calls.push(words);
    const own = `compose ${FILES[backend].trim()} `;
    const given = words.startsWith(own) ? words.slice(own.length) : `not this appliance: ${words}`;
    const said = ((): Ran => {
      switch (given) {
        case 'stop app':
          if (fault === 'the appliance does not stop') return { code: 1, out: '', err: `${COMPOSE_SAYS}cannot stop it` };
          running = false;
          return { code: 0, out: '', err: COMPOSE_SAYS };
        case 'run -T --rm app forget-me.mjs --dry-run':
          return forgetMe(true);
        case 'run -T --rm app forget-me.mjs':
          return forgetMe(false);
        case 'down -v':
          if (fault === 'the data is not deleted') return { code: 1, out: '', err: `${COMPOSE_SAYS}volume is in use` };
          if (fault !== 'a volume outlives it') data = false;
          return { code: 0, out: '', err: COMPOSE_SAYS };
        default:
          return { code: 125, out: '', err: `the stand-in was not given a command of the page: ${given}` };
      }
    })();
    return Promise.resolve(said);
  };
  return { docker, calls, data: () => data };
}

interface Seen {
  readonly calls: string[];
  readonly answers: Ran[];
  readonly printed: string[];
  readonly thrown: string;
  readonly data: boolean;
}

/** The gate on a stand-in: what it gave, what each answered, what it printed and what it threw. `change` alters one answer. */
async function gate(backend: Backend, given: { fault?: Fault; on?: string; change?: (ran: Ran, call: number) => Ran } = {}): Promise<Seen> {
  const { docker, calls, data } = standIn(backend, given.fault);
  const answers: Ran[] = [];
  const printed: string[] = [];
  let thrown = '';
  const answering: Docker = async (args) => {
    const ran = await docker(args);
    answers.push(given.change?.(ran, answers.length) ?? ran);
    return answers.at(-1)!;
  };
  try {
    await followThePage({ ...theNight(env(backend)), page: given.on ?? page, docker: answering, say: (line) => printed.push(line) });
  } catch (err) {
    thrown = (err as Error).message;
  }
  return { calls: calls.map((c) => c.slice(`compose ${FILES[backend].trim()} `.length)), answers, printed, thrown, data: data() };
}

afterEach(() => vi.restoreAllMocks());

describe('the commands are the page’s own', () => {
  it.each(BACKENDS)('gives the four of the page on %s, in its order', (backend) => {
    const steps = stepsOfThePage(page, backend);
    expect([steps.stop, steps.dryRun, steps.run, steps.delete].map((s) => s.line)).toEqual(COMMANDS[backend]);
  });

  const [stop, dryRun, run, remove] = COMMANDS.postgres as [string, string, string, string];
  it.each([
    ['a step gone', (p: string) => p.replace(`${stop}\n`, '')],
    ['the data deleted before the run', (p: string) => p.replace(`${run}\n`, '@\n').replace(`${remove}\n`, `${run}\n`).replace('@\n', `${remove}\n`)],
    ['no dry run', (p: string) => p.replace(`${dryRun}\n`, `${run}\n`)],
    ['a volume left', (p: string) => p.replace(`${remove}\n`, `${remove.replace(' -v', '')}\n`)],
    ['a shell’s word', (p: string) => p.replace(`${stop}\n`, `${stop} && true\n`)],
    ['another compose file in one step', (p: string) => p.replace(`${run}\n`, `${run.replace('compose.yml', 'compose.other.yml')}\n`)],
    ['the steps twice', (p: string) => `${p}\n\`\`\`sh\n${COMMANDS.postgres.join('\n')}\n\`\`\`\n`],
  ])('stops before the first command when the page has %s', async (_what, change) => {
    const changed = change(page);
    expect(changed).not.toBe(page);
    const { calls, thrown } = await gate('postgres', { on: changed });
    expect(thrown).toContain(PAGE);
    expect(calls).toEqual([]);
  });
});

describe('the page followed, on a stand-in', () => {
  it('on PostgreSQL: stopped, the dry run, the run, the data deleted, the run again, and compose’s own taken away', async () => {
    const { calls, printed, thrown, data } = await gate('postgres');
    expect(thrown).toBe('');
    expect(calls).toEqual([
      'stop app',
      'run -T --rm app forget-me.mjs --dry-run',
      'run -T --rm app forget-me.mjs',
      'down -v',
      'run -T --rm app forget-me.mjs',
      'down -v',
    ]);
    expect(data).toBe(false);
    expect(printed.map((l) => l.replace(/, \d+\.\d s$/, ''))).toEqual([
      '[ending] the appliance stopped: exit 0',
      '[ending] the dry run: exit 0',
      '[ending] the run: exit 0',
      '[ending] the data deleted: exit 0',
      '[ending] the run again, without the data: exit 2',
      '[ending] what compose made for it, taken away: exit 0',
    ]);
  });

  it('on PGlite: the same, after a dry run beside the running appliance, which refuses', async () => {
    const { calls, printed, thrown, data } = await gate('pglite');
    expect(thrown).toBe('');
    expect(calls.slice(0, 3)).toEqual(['run -T --rm app forget-me.mjs --dry-run', 'stop app', 'run -T --rm app forget-me.mjs --dry-run']);
    expect(calls).toHaveLength(7);
    expect(printed[0]).toMatch(/^\[ending\] a dry run while the appliance runs: exit 1, /);
    expect(data).toBe(false);
  });

  /** What the gate says of each broken rule, and the command it was that failed: none is given after it. */
  const RED: ReadonlyArray<readonly [Fault, readonly Backend[], string, string]> = [
    ['it does not refuse beside a running appliance', ['pglite'], 'it ended with exit 0, not 1', 'a dry run while the appliance runs'],
    ['the refusal gives the other database’s command', ['pglite'], `it never said "${SAID.stopIt}\n  ${COMMANDS.pglite[0]}"`, 'a dry run while the appliance runs'],
    ['the appliance does not stop', BACKENDS, 'it ended with exit 1, not 0', 'the appliance stopped'],
    ['the dry run is not done', BACKENDS, 'it ended with exit 1, not 0', 'the dry run'],
    ['a Google token is set', BACKENDS, 'the dry run names a Google token', 'the dry run'],
    ['the run is not done', BACKENDS, 'it ended with exit 1, not 0', 'the run'],
    ['the run gives the other database’s command', BACKENDS, 'it never said "Done. You may now delete the data: docker compose', 'the run'],
    ['the run finds no data', BACKENDS, 'it ended with exit 2, not 0', 'the run'],
    ['the data is not deleted', BACKENDS, 'it ended with exit 1, not 0', 'the data deleted'],
    ['a volume outlives it', BACKENDS, 'it ended with exit 0, not 2', 'the run again, without the data'],
    ['it says Done without the data', BACKENDS, `it said "${SAID.done}"`, 'the run again, without the data'],
  ];

  it.each(RED.flatMap(([fault, on, says, last]) => on.map((backend) => [fault, backend, says, last] as const)))(
    'is red, and does nothing more, when %s, on %s',
    async (fault, backend, says, last) => {
      const seen = await gate(backend, { fault });
      expect(seen.thrown).toContain(says);
      expect(seen.printed.at(-1)).toMatch(new RegExp(`^\\[ending\\] ${last}: exit `));
      expect(seen.calls).toHaveLength(seen.printed.length);
    },
  );

  it.each(BACKENDS)('is red at the step itself when an exit code is another, or a sentence is gone, on %s', async (backend) => {
    const green = await gate(backend);
    expect(green.thrown).toBe('');
    const wrong: Array<readonly [number, string, (ran: Ran) => Ran]> = green.answers.flatMap((ran, call) => [
      [call, `it ended with exit ${ran.code === 1 ? 3 : 1}, not ${ran.code}`, (r: Ran): Ran => ({ ...r, code: r.code === 1 ? 3 : 1 })] as const,
      ...Object.values(SAID)
        .filter((words) => `${ran.out}${ran.err}`.includes(words))
        .map((words) => [call, `it never said "${words}`, (r: Ran): Ran => ({ ...r, out: r.out.replaceAll(words, '-'), err: r.err.replaceAll(words, '-') })] as const),
    ]);
    // Every step's code, and the three sentences of each run of forget-me.
    expect(wrong).toHaveLength(backend === 'pglite' ? 7 + 4 * 3 : 6 + 3 * 3);
    for (const [call, says, change] of wrong) {
      const seen = await gate(backend, { change: (ran, at) => (at === call ? change(ran) : ran) });
      expect(seen.thrown).toContain(says);
      expect(seen.calls).toHaveLength(call + 1);
      // Deleted only after a run that said Done and ended so.
      expect(seen.data).toBe(call <= green.calls.indexOf('run -T --rm app forget-me.mjs'));
    }
  });
});

describe('only where it is told that it may delete', () => {
  it('refuses without the word, whatever else is set', () => {
    for (const word of [undefined, '', 'no', 'true']) {
      expect(() => theNight({ ...env('postgres'), ENDING_GATE_DELETES_THE_DATA: word })).toThrow(/deletes the appliance's database for good/);
    }
    expect(theNight(env('postgres'))).toEqual({
      backend: 'postgres',
      files: ['-f', 'deploy/selfhost/compose.yml', '-f', 'deploy/selfhost/compose.dev.yml'],
    });
  });

  it('refuses a list without the files the page gives, and an override it does not know', () => {
    expect(() => theNight({ ...env('pglite'), SELFHOST_COMPOSE_FILES: FILES.postgres })).toThrow(/does not name deploy\/selfhost\/compose\.pglite\.yml/);
    expect(() => theNight({ ...env('postgres'), SELFHOST_COMPOSE_FILES: undefined })).toThrow(/does not name deploy\/selfhost\/compose\.yml/);
    expect(() => theNight({ ...env('postgres'), SELFHOST_COMPOSE_OVERRIDE: 'deploy/selfhost/compose.drill.yml' })).toThrow(/compose\.drill\.yml/);
  });
});

describe('the words it waits for are the program’s', () => {
  it('prints each of them in apps/selfhost/src/forget-me.ts', () => {
    // A sentence there is written in pieces over several lines; read as one.
    const source = readFileSync('apps/selfhost/src/forget-me.ts', 'utf8').replace(/['"`] \+\n\s*['"`]/g, '');
    for (const words of Object.values(SAID)) expect(source, words).toContain(words);
  });
});

describe('nothing of the machine is shown', () => {
  it.each(BACKENDS)('neither in what it prints nor in what it throws, on %s', async (backend) => {
    const green = await gate(backend);
    const red = await gate(backend, { fault: 'the run is not done' });
    const shown = [...green.printed, ...red.printed, red.thrown].join('\n');
    for (const mark of Object.values(MACHINE)) expect(shown).not.toContain(mark);
    // And what is left still says what happened.
    expect(red.thrown).toContain('NOT DONE. 1 of the credentials above could not be withdrawn.');
    expect(red.thrown).toContain('Running on <address>:<port> and <address>:<port>');
    expect(red.thrown).toContain('read <home>/work/deploy/selfhost/.env, image sha256:<id>');
  });

  const machine = { checkout: '/srv/runner/work/checkout', home: '/srv/runner', name: 'a-machine' };
  it.each([
    ['connect ECONNREFUSED 192.0.2.4:5432.', 'connect ECONNREFUSED <address>:<port>.'],
    ['http://192.0.2.4:8081/status and http://[2001:db8::1]:8081/', 'http://<address>:<port>/status and http://<address>:<port>/'],
    ['getaddrinfo ENOTFOUND postgres:5432', 'getaddrinfo ENOTFOUND postgres:<port>'],
    ['open /srv/runner/work/checkout/deploy/selfhost/.env', 'open <checkout>/deploy/selfhost/.env'],
    ['open /srv/runner/.docker/config.json on a-machine', 'open <home>/.docker/config.json on <machine>'],
    ['open /home/somebody/x and /Users/somebody/y', 'open <home>/x and <home>/y'],
    ['container 0123456789ab of image 00112233445566778899aabbccddeeff', 'container <id> of image <id>'],
    // What it leaves alone: a version, a time, a path of the repository, the page's own command.
    ['0.2.0-alpha.43 since 2026-12-24T09:12:32.671Z', '0.2.0-alpha.43 since 2026-12-24T09:12:32.671Z'],
    [COMMANDS.pglite[3], COMMANDS.pglite[3]],
  ] as ReadonlyArray<readonly [string, string]>)('reads %j as %j', (text, left) => {
    expect(masked(text, machine)).toBe(left);
  });

  it('knows the machine it runs on by itself', () => {
    expect(masked(`${process.cwd()}/deploy/selfhost/.env`)).toBe('<checkout>/deploy/selfhost/.env');
  });
});

describe('a command’s answer, from a real process', () => {
  it('has its exit code and both streams, and passes neither on', async () => {
    const out = vi.spyOn(process.stdout, 'write');
    const err = vi.spyOn(process.stderr, 'write');
    const ran = await runDocker(['-e', "process.stdout.write('kept');process.stderr.write('and kept');process.exitCode=2"], process.execPath);
    expect(ran).toEqual({ code: 2, out: 'kept', err: 'and kept' });
    expect([...out.mock.calls, ...err.mock.calls].join('\n')).not.toContain('kept');
  });

  it('ends at its limit, and says so rather than hang the night', async () => {
    const ran = await runDocker(['-e', "process.stdout.write('begun');setTimeout(()=>{},20000)"], process.execPath, 1_500);
    expect(ran.code).toBeNull();
    expect(ran.err).toContain('stopped by SIGTERM, after 1.5 s at most');
  });

  it('says that there is no docker, rather than nothing', async () => {
    const ran = await runDocker(['compose'], 'a-docker-that-is-not-there');
    expect(ran.code).toBeNull();
    expect(ran.err).toContain('ENOENT');
  });
});

type Step = { name?: string; if?: unknown; run?: string; env?: Record<string, unknown>; 'continue-on-error'?: unknown };
type Workflow = { jobs?: Record<string, { steps?: Step[] }> };

describe('its step in e2e.yml', () => {
  const FILE = 'test/e2e/selfhost-ending.e2e.test.ts';
  const workflow = parseYaml(readFileSync('.github/workflows/e2e.yml', 'utf8')) as Workflow;
  const steps = workflow.jobs?.['e2e-selfhost']?.steps ?? [];
  /** A script as it runs: whole-line comments left out, so a step commented out reads as gone. */
  const code = (s: Step): string => (s.run ?? '').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  const at = steps.findIndex((s) => code(s).includes(FILE));

  it('is there once, on both databases, only when every gate before it passed, and may fail the run', () => {
    expect(steps.filter((s) => code(s).includes(FILE))).toHaveLength(1);
    expect(code(steps[at]!).trim()).toBe(`pnpm test:e2e ${FILE}`);
    // No `if:` is GitHub's success(): every step before it passed, on either night.
    expect(steps[at]!.if).toBeUndefined();
    expect(steps[at]!['continue-on-error']).toBeUndefined();
  });

  it('comes after every other gate, and after the diagnostics, which read the appliance it deletes', () => {
    const gates = steps.flatMap((s, i) => (code(s).includes('test:e2e') ? [i] : []));
    expect(gates.length).toBeGreaterThan(10);
    expect(gates.at(-1)).toBe(at);
    const reads = steps.flatMap((s, i) => (code(s).includes('logs app') || code(s).includes('/status"') ? [i] : []));
    expect(reads.length).toBeGreaterThan(0);
    for (const i of reads) expect(i, steps[i]!.name).toBeLessThan(at);
    const diagnostics = steps.findIndex((s) => /diagnostics$/.test(s.name ?? '') && code(s).includes('diagnostics/'));
    expect(diagnostics).toBeGreaterThan(0);
    expect(steps[diagnostics]!.if).toBe('always()');
    expect(diagnostics).toBeLessThan(at);
    expect(steps.findIndex((s) => s.name === 'Cleanup')).toBeGreaterThan(at);
  });

  it('is the only place that says it may delete', () => {
    expect(steps[at]!.env).toEqual({ ENDING_GATE_DELETES_THE_DATA: 'yes' });
    for (const file of readdirSync('.github/workflows')) {
      const said = readFileSync(`.github/workflows/${file}`, 'utf8').split('\n').filter((l) => /^\s*ENDING_GATE_DELETES_THE_DATA:/.test(l));
      expect(said, file).toHaveLength(file === 'e2e.yml' ? 1 : 0);
    }
  });
});
