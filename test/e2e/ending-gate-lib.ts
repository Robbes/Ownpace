// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The ending gate's own logic (workplan 0179 T12), kept apart from its Docker
 * so that `ending-gate-lib.unit.test.ts` can hold it off the stack. Imports
 * nothing but Node's own modules and its neighbours, as every file of this
 * directory does.
 *
 * WHAT IT FOLLOWS is `docs/selfhost-ending-the-service.md` itself: the four
 * commands are read from the page's block for the night's database, and given
 * in the page's order. Until 0.2.0-alpha.43 nobody had followed that page on
 * the standard appliance, where it could not be followed: it ran `forget-me`
 * from a checkout, which reaches no database that compose keeps, and ended
 * WITHOUT THE DATA over a database that was there. Two things differ from what
 * an owner types. The `-f` list is the one the night's appliance was started
 * with, the development network's file among it, and `run` is told that there
 * is no terminal.
 *
 * IT DELETES THE APPLIANCE'S DATABASE FOR GOOD, as the page does, and as the
 * page does only after *Done*. So it is the last thing a run does to its
 * appliance, and it does nothing unless `ENDING_GATE_DELETES_THE_DATA=yes`
 * says that this appliance is one to delete.
 *
 * IT NEVER WITHDRAWS A REAL TOKEN. The night's appliance has no Google token,
 * so Google is not asked. Should one ever be set, the dry run names it, and the
 * gate stops there, before the run that would withdraw it.
 *
 * NOTHING OF THE MACHINE IS SHOWN. What a command says, compose's own lines
 * among it, is kept and never passed on. An error shows the end of it, with the
 * machine's addresses, ports, name and home folder taken out (`masked`).
 */

import { spawn } from 'node:child_process';
import { homedir, hostname } from 'node:os';
import { PGLITE_OVERRIDE, backendOf } from './upgrade-gate-lib.ts';

/** The page this gate follows. */
export const PAGE = 'docs/selfhost-ending-the-service.md';

export type Backend = 'postgres' | 'pglite';

/** The compose files the page names in every step, for each database. */
const PAGE_FILES: Readonly<Record<Backend, readonly string[]>> = {
  postgres: ['deploy/selfhost/compose.yml'],
  pglite: ['deploy/selfhost/compose.yml', PGLITE_OVERRIDE],
};

/** One command of the page: its line as an owner copies it, and its words after the compose files. */
export interface PageStep {
  readonly line: string;
  readonly words: readonly string[];
}

export interface PageSteps {
  readonly stop: PageStep;
  readonly dryRun: PageStep;
  readonly run: PageStep;
  readonly delete: PageStep;
}

/**
 * The page's four steps for one database, from the one block of commands that
 * names its compose files and no others. Refused when the page has no such
 * block, or its steps are not these four in this order: a gate that ran
 * something else would say nothing about the page.
 */
export function stepsOfThePage(page: string, backend: Backend): PageSteps {
  const start = `docker compose ${PAGE_FILES[backend].map((f) => `-f ${f}`).join(' ')} `;
  const blocks = page
    .split('```sh\n')
    .slice(1)
    .map((rest) => rest.slice(0, rest.indexOf('```')))
    .map((block) => block.split('\n').map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#')))
    .filter((lines) => lines.length > 0 && lines.every((l) => l.startsWith(start) && !l.startsWith(`${start}-f `)));
  if (blocks.length !== 1) {
    throw new Error(`${PAGE} has ${blocks.length} blocks of commands that begin with "${start.trim()}", not one`);
  }
  const lines = blocks[0]!;
  const steps = lines.map((line): PageStep => ({ line, words: line.slice(start.length).split(' ') }));
  const rest = steps.map((s) => s.words.join(' '));
  const [stop, dryRun, run, last] = steps;
  const asExpected =
    steps.length === 4 &&
    rest[0]!.startsWith('stop ') &&
    rest[1] === `${rest[2]} --dry-run` &&
    rest[2]!.startsWith('run --rm ') &&
    rest[3] === 'down -v';
  // Words, never a shell's: this gate starts docker itself, with no shell between.
  const plain = steps.every((s) => s.words.every((w) => /^[A-Za-z0-9./-]+$/.test(w)));
  if (!asExpected || !plain) {
    throw new Error(
      `${PAGE} no longer gives these four steps for ${backend}: stop the appliance, a dry run, the same without ` +
        `--dry-run, and down -v. It gives:\n${lines.join('\n')}`,
    );
  }
  return { stop: stop!, dryRun: dryRun!, run: run!, delete: last! };
}

/**
 * Which appliance the run made, from what the workflow exports: its database,
 * and the compose files it was started with, the page's among them. Refused
 * without the word that it may be deleted, so that `pnpm test:e2e` on a machine
 * with an appliance of somebody's own leaves that one alone.
 */
export function theNight(env: Readonly<Record<string, string | undefined>>): {
  readonly backend: Backend;
  readonly files: readonly string[];
} {
  if (env.ENDING_GATE_DELETES_THE_DATA !== 'yes') {
    throw new Error(
      "this gate deletes the appliance's database for good, as the page it follows does. It runs only where " +
        'ENDING_GATE_DELETES_THE_DATA=yes says that this appliance is one to delete, as the last gate of e2e.yml does.',
    );
  }
  const backend = backendOf(env.SELFHOST_COMPOSE_OVERRIDE ?? '');
  const files = (env.SELFHOST_COMPOSE_FILES ?? '').split(/\s+/).filter((f) => f !== '');
  for (const file of PAGE_FILES[backend]) {
    if (files[files.indexOf(file) - 1] !== '-f') {
      throw new Error(`SELFHOST_COMPOSE_FILES does not name ${file}, which ${PAGE} gives in every step on ${backend}`);
    }
  }
  return { backend, files };
}

/** What a command gave: its exit code, none when it was stopped by a signal or never started, and each stream. */
export interface Ran {
  readonly code: number | null;
  readonly out: string;
  readonly err: string;
}

export type Docker = (args: readonly string[]) => Promise<Ran>;

/** Four minutes: a lock left by an appliance that was killed is watched for up to a minute and a half. */
const LIMIT_MS = 240_000;

/**
 * `docker` with these words, its output kept and never passed on. Not with a
 * synchronous call: one of these commands takes over a minute, and the test's
 * own process has to answer meanwhile. `program` and `limitMs` are for the test.
 */
export function runDocker(args: readonly string[], program = 'docker', limitMs = LIMIT_MS): Promise<Ran> {
  return new Promise((resolve) => {
    const child = spawn(program, args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: limitMs });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (out += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (err += chunk));
    child.on('error', (failed) => resolve({ code: null, out, err: `${err}\n${failed.message}` }));
    child.on('close', (code, signal) =>
      resolve({ code, out, err: signal === null ? err : `${err}\nstopped by ${signal}, after ${limitMs / 1000} s at most` }),
    );
  });
}

/**
 * A text without the marks of the machine it was printed on: its checkout and
 * home folder, its name, addresses, ports, and the long hexadecimal numbers
 * Docker names things by (a password this run made is one too). The log of a
 * run is public, and these say where it ran.
 */
export function masked(
  text: string,
  machine: { readonly checkout: string; readonly home: string; readonly name: string } = {
    checkout: process.cwd(),
    home: homedir(),
    name: hostname(),
  },
): string {
  let left = text;
  // The longest first: a checkout is most often inside the home folder.
  for (const [value, mark] of [
    [machine.checkout, '<checkout>'],
    [machine.home, '<home>'],
    [machine.name, '<machine>'],
  ] as const) {
    if (value.length > 1) left = left.replaceAll(value, mark);
  }
  return left
    .replace(/\/(?:home|Users)\/[^/\s'"`]+/g, '<home>')
    .replace(/(?<![0-9A-Za-z:.])\[?(?:[0-9A-Fa-f]{0,4}:){2,7}[0-9A-Fa-f]{0,4}\]?(?![0-9A-Za-z])/g, '<address>')
    .replace(/(?<![0-9.])\d{1,3}(?:\.\d{1,3}){3}(?![0-9.]*\d)/g, '<address>')
    // Three digits at least: a time of day has two between its colons.
    .replace(/(?<=[A-Za-z0-9\]>]):\d{3,5}(?![0-9A-Za-z])/g, ':<port>')
    .replace(/(?<![0-9A-Za-z])[0-9a-f]{12,}(?![0-9A-Za-z])/g, '<id>');
}

/** The words this gate waits for, each printed by `apps/selfhost/src/forget-me.ts`; its unit test holds the two together. */
export const SAID = {
  nothingWithdrawn: 'Nothing has been withdrawn.',
  itWaits: "The appliance's lock on its database is there",
  stopIt: 'Stop it, and run forget-me again:',
  readTheDatabase: 'credentials kept in the database',
  onlyYou: 'Only you can remove these',
  dryRunDone: 'Dry run complete. Nothing was revoked. Re-run without --dry-run',
  googleTokens: "=== Google refresh tokens in this command's environment ===",
  done: 'Done. You may now delete the data: ',
  withoutTheData: 'WITHOUT THE DATA.',
  noTables: "The database holds none of the appliance's tables.",
  noDirectory: 'There is no database in ',
} as const;

/** The end of a long answer, for an error: its last lines are how it ended. */
const lastLines = (text: string, n = 40): string => text.trim().split('\n').slice(-n).join('\n');

/**
 * The page followed to its end on the appliance the run made. Throws at the
 * first step that does not end as the page says, with what it said instead,
 * and does nothing after it: the data is deleted only once a run said *Done*.
 *
 *  1. On PGlite, a dry run while the appliance still runs, which the page says
 *     to stop first: refused, from the other container, with the page's own
 *     command to stop it. It takes over a minute, which is how long it watches
 *     the lock. On PostgreSQL nothing refuses, and it is not tried.
 *  2. The appliance stopped, and the dry run: it reads the organisation in the
 *     database and the mapping files, and names no Google token.
 *  3. The run without `--dry-run`: *Done*, exit 0, and the page's own command
 *     to delete the data.
 *  4. The data deleted, and the same run again, as after a wipe: it finds the
 *     database gone, ends WITHOUT THE DATA, exit 2, and never says *Done*. Had
 *     a volume outlived `down -v`, it would find the organisation in it again.
 *  5. `down -v` once more, for what compose made to run it.
 */
export async function followThePage(gate: {
  readonly page: string;
  readonly backend: Backend;
  readonly files: readonly string[];
  readonly docker: Docker;
  readonly say: (line: string) => void;
}): Promise<void> {
  const { page, backend, files, docker, say } = gate;
  const steps = stepsOfThePage(page, backend);

  /** One step given, and held to its exit code and what it must say. Gives back what it said. */
  const give = async (what: string, step: PageStep, code: number, says: readonly string[] = []): Promise<string> => {
    const [verb, ...rest] = step.words;
    const started = Date.now();
    const ran = await docker(['compose', ...files, verb!, ...(verb === 'run' ? ['-T'] : []), ...rest]);
    const said = `${ran.out}\n${ran.err}`;
    say(`[ending] ${what}: exit ${ran.code ?? 'none'}, ${((Date.now() - started) / 1000).toFixed(1)} s`);
    const wrong = [
      ...(ran.code === code ? [] : [`it ended with exit ${ran.code ?? 'none'}, not ${code}`]),
      ...says.filter((words) => !said.includes(words)).map((words) => `it never said "${words}"`),
      // Said after a wipe, this is the one sentence that would do harm: it is `forget-me`'s whole rule.
      ...(code === 2 && said.includes(SAID.done) ? [`it said "${SAID.done}"`] : []),
    ];
    if (wrong.length > 0) {
      throw new Error(
        `${what} (the page's "${step.words.join(' ')}", on ${backend}): ${wrong.join('; ')}. ` +
          `Nothing after it was run. The end of what it said:\n${lastLines(masked(said))}`,
      );
    }
    return said;
  };

  const mayDelete = `${SAID.done}${steps.delete.line}`;

  if (backend === 'pglite') {
    await give('a dry run while the appliance runs', steps.dryRun, 1, [
      SAID.itWaits,
      SAID.nothingWithdrawn,
      `${SAID.stopIt}\n  ${steps.stop.line}`,
    ]);
  }
  await give('the appliance stopped', steps.stop, 0);
  const dryRun = await give('the dry run', steps.dryRun, 0, [SAID.readTheDatabase, SAID.onlyYou, SAID.dryRunDone]);
  if (dryRun.includes(SAID.googleTokens)) {
    throw new Error(
      "the dry run names a Google token in the appliance's environment. The run would withdraw it at Google, for good, " +
        'so this gate stops here: nothing was withdrawn, and nothing deleted.',
    );
  }
  await give('the run', steps.run, 0, [SAID.readTheDatabase, SAID.onlyYou, mayDelete]);
  await give('the data deleted', steps.delete, 0);
  await give('the run again, without the data', steps.run, 2, [
    backend === 'pglite' ? SAID.noDirectory : SAID.noTables,
    SAID.onlyYou,
    SAID.withoutTheData,
  ]);
  await give('what compose made for it, taken away', steps.delete, 0);
}
