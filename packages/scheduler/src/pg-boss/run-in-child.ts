// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE PASS, ONE PROCESS (ADR-0054; workplan 0167, point 8).
 *
 * Trigger.dev runs every task run in a container of its own, capped at
 * `small-1x` (half a CPU, 512 MB), so a pass that runs away takes only itself
 * down. A pg-boss worker runs its handlers in its own process, so a runaway
 * pass would take the worker, and every other run on it, with it.
 *
 * This forks one Node process per run instead, with V8's heap capped. A pass
 * that outgrows the cap dies alone; the worker sees the child's exit, fails
 * that run as out of memory (not retried, as on Trigger.dev), and carries on.
 * A cancel kills the child outright.
 *
 * WHAT THE CHILD SAYS GOES TO THE CONTAINER'S OUTPUT, AND NOWHERE ELSE. Every
 * line the child writes to stdout or stderr is forwarded to the parent's own,
 * prefixed with `label` (the queue and the run id), because a job's
 * `log.error`/`log.warn` is the operator's only copy of those words
 * (`apps/worker/src/jobs/what-a-run-leaves.ts`). None of it is put into what
 * the run hands back: a child that dies is reported by a fixed sentence and a
 * `verdict`, read from its stderr line by line, never by the text itself. What
 * a run that fails on its own stores is the `{ name, message }` of the error it
 * threw, and the jobs' own wrapper already makes that a category and a
 * reference, without a tester's words.
 *
 * A CHILD NEVER OUTLIVES ITS PARENT. A worker killed outright leaves its run
 * `active` until the heartbeat lapses, and pg-boss then retries it; a child
 * still writing at that moment would be a second writer on one mapping. So the
 * child exits the moment its IPC channel to the parent closes, which the
 * kernel does when the parent dies, by any signal.
 *
 * TURNS, SAID OVER THE SAME CHANNEL (0092 T38). Two runs that write mail to one
 * new account must not both put the same letter there, and a list in memory is
 * no good to processes that share none. So a run asks its parent for its turn,
 * and the parent has the one list for all of them. A run that dies gives back
 * what it had.
 *
 * The CPU half of `small-1x` is not something a process can set on itself:
 * that stays the worker container's `cpus:` (Compose) or `resources.limits`
 * (Kubernetes), the same cgroup mechanism Trigger.dev's runner containers use.
 */

import { fork } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { takeTurnsFrom, turnsOfThisProcess, type TakeTurn, type Turn, type TurnAsked } from '@openmig/shared';

/** How a run's process ended without answering. */
export type ChildDeath = 'out-of-memory' | 'killed' | 'exited';

export class ChildRunDied extends Error {
  override name = 'ChildRunDied';
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly verdict: ChildDeath;
  constructor(code: number | null, signal: NodeJS.Signals | null, verdict: ChildDeath, maxOldSpaceMb: number) {
    const how =
      verdict === 'out-of-memory'
        ? `ran out of its ${maxOldSpaceMb} MB heap`
        : verdict === 'killed'
          ? 'was killed'
          : 'exited';
    super(`The run's process ${how} (code ${String(code)}, signal ${String(signal)}) before it answered.`);
    this.code = code;
    this.signal = signal;
    this.verdict = verdict;
  }
}

/**
 * A run whose process ran out of its heap. Not retried: the retry meets the
 * same heap, and Trigger.dev, whose behaviour the managed jobs keep, does not
 * retry an out-of-memory run unless a task asks it to, and none does.
 */
export class RunOutOfMemory extends ChildRunDied {
  override name = 'RunOutOfMemory';
  constructor(code: number | null, signal: NodeJS.Signals | null, maxOldSpaceMb: number) {
    super(code, signal, 'out-of-memory', maxOldSpaceMb);
  }
}

/**
 * A run whose process was killed by a SIGKILL the runner did not send. Once
 * the worker's container has a memory limit, the usual sender is the kernel's
 * out-of-memory killer, so it is not retried: Trigger.dev 4.8.8 reads the same
 * death as `TASK_PROCESS_MAYBE_OOM_KILLED` and does not retry it
 * (`shouldRetryError`). A run the runner killed itself (its time limit, a
 * cancel) is a plain `ChildRunDied`.
 */
export class RunPossiblyOutOfMemory extends ChildRunDied {
  override name = 'RunPossiblyOutOfMemory';
  constructor(code: number | null, signal: NodeJS.Signals | null, maxOldSpaceMb: number) {
    super(code, signal, 'killed', maxOldSpaceMb);
  }
}

/** The longest piece of one line forwarded at once: a longer line goes in pieces, never held whole. */
export const FORWARDED_PIECE_CHARS = 16_384;

/**
 * The argument `runInChild` forks with, and the one `serveRuns` waits for. A
 * process with an IPC channel that was not forked by `runInChild` (a test
 * runner's worker, say) is never served, nor killed when its channel closes.
 */
export const RUN_IN_CHILD_MARKER = '--ownpace-run-in-child';

/**
 * V8's line when the heap is exhausted. Matched on every line, because V8
 * writes it as the process dies, after everything the run already said on the
 * same stream.
 */
const HEAP_DEATH = /^FATAL ERROR:.*heap/i;

/** What the forked run is told about itself, beside its payload. */
export interface ChildRunInfo {
  readonly queue: string;
  readonly runId: string;
  readonly attempt: number;
}

export interface RunInChildOptions {
  /** V8's old-space cap for the child, in MB. 410 is `small-1x`'s V8 share. */
  readonly maxOldSpaceMb: number;
  /** Which of the entry's `serveRuns` handlers to call. Default `run`. */
  readonly call?: string;
  /** Aborting kills the child with SIGKILL; the promise settles once it has exited. */
  readonly signal?: AbortSignal;
  /** Handed to the run as its second argument. */
  readonly run?: ChildRunInfo;
  /** Put before every line the child writes, as `[label] `. Default: the run's queue and id, when given. */
  readonly label?: string;
  /** Where the child's lines go. Default: this process's own stdout and stderr. */
  readonly output?: { readonly stdout: Writable; readonly stderr: Writable };
}

type RunFn = (payload: unknown, run: ChildRunInfo | undefined) => unknown;

interface Order {
  readonly call: string;
  readonly payload: unknown;
  readonly run?: ChildRunInfo;
}

type Answer =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly error: { readonly name: string; readonly message: string } };

/** What a run says of its turns, each by a number of its own, and the one thing its parent says back. */
type AboutATurn =
  | { readonly turn: 'asked'; readonly id: number; readonly asked: TurnAsked }
  | { readonly turn: 'over'; readonly id: number };
type YourTurn = { readonly turn: 'yours'; readonly id: number; readonly othersWrite: boolean };

/** The one list of every run this process starts. */
const turns = turnsOfThisProcess();

/** In a run's own process: its turns are its parent's to give. */
function turnsOfTheParent(): TakeTurn {
  const waiting = new Map<number, (turn: Turn) => void>();
  const say = (word: AboutATurn): void => void process.send?.(word);
  let asked = 0;
  process.on('message', (word: YourTurn | Order) => {
    if (!('turn' in word)) return;
    const { id, othersWrite } = word;
    waiting.get(id)?.({ othersWrite, over: () => say({ turn: 'over', id }) });
    waiting.delete(id);
  });
  return (which) =>
    new Promise((resolve) => {
      const id = (asked += 1);
      waiting.set(id, resolve);
      say({ turn: 'asked', id, asked: which });
    });
}

/**
 * Call this at the bottom of a module `runInChild` forks: it answers the one
 * order the parent sends, with the handler the order names, then exits. The
 * module is the process's entry, so nothing here imports a computed name.
 */
export function serveRuns(handlers: Readonly<Record<string, RunFn>>): void {
  if (typeof process.send !== 'function' || !process.argv.includes(RUN_IN_CHILD_MARKER)) return;
  // The parent is gone (killed, or crashed): so is the claim on this run.
  process.once('disconnect', () => process.kill(process.pid, 'SIGKILL'));
  takeTurnsFrom(turnsOfTheParent());
  process.once('message', (order: Order) => {
    void (async () => {
      let answer: Answer;
      try {
        const fn = handlers[order.call];
        if (typeof fn !== 'function') throw new Error(`This run process has no run named "${order.call}".`);
        answer = { ok: true, value: await fn(order.payload, order.run) };
      } catch (err) {
        // The name crosses the IPC so the parent can tell "do not retry" from a failure.
        const error =
          err instanceof Error ? { name: err.name, message: err.message } : { name: 'NonError', message: String(err) };
        answer = { ok: false, error };
      }
      // Exit only once what the run wrote has left this process: the pipes to the
      // parent do not block, and an exit drops whatever is still waiting in them.
      process.send?.(answer, () => {
        void Promise.all([drained(process.stdout), drained(process.stderr)]).finally(() =>
          process.exit(answer.ok ? 0 : 1),
        );
      });
    })();
  });
}

function drained(stream: NodeJS.WriteStream): Promise<void> {
  return new Promise((resolve) => stream.write('', () => resolve()));
}

/**
 * Forward `from` to `to` a line at a time, each prefixed. A line longer than
 * `FORWARDED_PIECE_CHARS` goes in pieces of that size, each prefixed too, so a
 * run that writes one endless line cannot fill the worker's memory with it.
 */
function forwardLines(
  from: Readable | null,
  to: Writable,
  prefix: string,
  onLine: (line: string) => void = () => undefined,
): Promise<void> {
  if (!from) return Promise.resolve();
  from.setEncoding('utf8');
  let pending = '';
  const emit = (line: string): void => {
    const text = line.endsWith('\r') ? line.slice(0, -1) : line;
    to.write(`${prefix}${text}\n`);
    onLine(text);
  };
  from.on('data', (chunk: string) => {
    pending += chunk;
    for (;;) {
      const nl = pending.indexOf('\n');
      if (nl >= 0 && nl <= FORWARDED_PIECE_CHARS) {
        emit(pending.slice(0, nl));
        pending = pending.slice(nl + 1);
      } else if (pending.length > FORWARDED_PIECE_CHARS) {
        emit(pending.slice(0, FORWARDED_PIECE_CHARS));
        pending = pending.slice(FORWARDED_PIECE_CHARS);
      } else break;
    }
  });
  return new Promise((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      if (pending.length > 0) emit(pending);
      pending = '';
      resolve();
    };
    from.once('end', finish);
    from.once('close', finish);
  });
}

/**
 * Fork `entryUrl` (a module ending in `serveRuns(...)`), hand it the payload,
 * and resolve with what the named run returns. Settles only once the child has
 * exited and its output has been forwarded, so a caller that settles the run
 * next never does so beside a child still running.
 */
export function runInChild(entryUrl: string, payload: unknown, opts: RunInChildOptions): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(entryUrl), [RUN_IN_CHILD_MARKER], {
      execArgv: [`--max-old-space-size=${opts.maxOldSpaceMb}`],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      serialization: 'advanced',
    });
    const label = opts.label ?? (opts.run ? `${opts.run.queue} ${opts.run.runId}` : undefined);
    const prefix = label === undefined ? '' : `[${label}] `;
    const out = opts.output ?? { stdout: process.stdout, stderr: process.stderr };
    // V8's verdict ("FATAL ERROR: … heap limit …") is read from the lines as
    // they pass, for the verdict below, and never handed on.
    let heapDeath = false;
    const forwarded = Promise.all([
      forwardLines(child.stdout, out.stdout, prefix),
      forwardLines(child.stderr, out.stderr, prefix, (line) => {
        if (HEAP_DEATH.test(line)) heapDeath = true;
      }),
    ]);

    let answer: Answer | null = null;
    let spawnError: Error | null = null;
    // Whether the SIGKILL that ends the child was ours (a cancel, the limit) or came from outside.
    let killedByUs = false;
    const onAbort = (): void => {
      killedByUs = true;
      child.kill('SIGKILL');
    };
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    if (opts.signal?.aborted) onAbort();
    // The turns this run has. Its death ends them, and one that comes up for it afterwards is over at once.
    const itsTurns = new Map<number, Turn>();
    let gone = false;
    child.on('message', (msg: Answer | AboutATurn) => {
      if (!('turn' in msg)) {
        answer ??= msg;
      } else if (msg.turn === 'over') {
        itsTurns.get(msg.id)?.over();
        itsTurns.delete(msg.id);
      } else {
        void turns(msg.asked).then((turn) => {
          if (gone) return turn.over();
          itsTurns.set(msg.id, turn);
          const yours: YourTurn = { turn: 'yours', id: msg.id, othersWrite: turn.othersWrite };
          // A run that is on its way out hears nothing any more: its exit ends the turn.
          child.send(yours, () => undefined);
        });
      }
    });
    child.on('exit', () => {
      gone = true;
      for (const turn of itsTurns.values()) turn.over();
      itsTurns.clear();
    });
    child.on('error', (err) => {
      spawnError ??= err;
    });
    child.on('close', (code, signal) => {
      opts.signal?.removeEventListener('abort', onAbort);
      void forwarded.then(() => {
        if (answer?.ok) return resolve(answer.value);
        if (answer) {
          const err = new Error(answer.error.message);
          err.name = answer.error.name;
          return reject(err);
        }
        if (spawnError) return reject(spawnError);
        // V8 aborts on a heap it cannot grow; its FATAL line can be lost when the pipe was not
        // drained in time, so SIGABRT alone is read the same way.
        if (heapDeath || signal === 'SIGABRT') return reject(new RunOutOfMemory(code, signal, opts.maxOldSpaceMb));
        if (signal === 'SIGKILL' && !killedByUs) {
          return reject(new RunPossiblyOutOfMemory(code, signal, opts.maxOldSpaceMb));
        }
        reject(new ChildRunDied(code, signal, signal !== null ? 'killed' : 'exited', opts.maxOldSpaceMb));
      });
    });
    const order: Order = { call: opts.call ?? 'run', payload, ...(opts.run ? { run: opts.run } : {}) };
    child.send(order);
  });
}
