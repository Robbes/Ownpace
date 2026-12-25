// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A RUN THAT KEPT A TESTER'S WORDS (workplan 0134, open question 3, answered
 * (a) on 2026-09-27).
 *
 * Trigger.dev kept every run's error, output and logs in its own database,
 * with no limit, until alpha.18, and every dump of that database carried them
 * (0134 T1 (c)).
 * Three doors let a tester's words in: a failed run's error (the last item's
 * "Last error: …" names a file), discovery's output (each failed data type's
 * error, verbatim), and the run's logs (`log.*` names folders and files on
 * ordinary paths). The owner chose to keep the words out, not to stop the
 * dumps or prune them: each door lets through a reference and a category, and
 * the words go to the container's output under the same reference.
 *
 * Run where it can be: the error, the event and the log line of a failure;
 * discovery's outcomes. Read where it cannot: each task file, which builds a
 * database pool when it is imported (and, until alpha.18, `trigger.config.ts`,
 * which sat outside `src` and was read by the Trigger.dev CLI, not by this
 * runtime).
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PassAbortError } from '@openmig/core';
import { setAppEventSink, type AppEvent } from '@openmig/shared';
import { leavesAReference, outcomesForThePlane, planeErrorFor, RunNotRetried } from './what-a-run-leaves.ts';

const HERE = dirname(fileURLToPath(import.meta.url));

/** A tester's words, as a provider would hand them back. Invented. */
const FOLDER = 'Privé/Belastingdienst 2025';
const ADDRESS = 'jan.jansen@example.test';
const WORDS = `NO [NONEXISTENT] Folder '${FOLDER}' does not exist for ${ADDRESS}`;
const TENANT = '0f2b6a4e-6d4e-4c8e-9a51-7c3d2e1f0a01';
const MAPPING = '5b9c1d2e-3f4a-4b6c-8d7e-9f0a1b2c3d02';

const SAID = /^(.+) (failed|stopped itself after items failed in a row|ended, and is not retried) \(([a-z_]+)\)\. Reference ([0-9a-f]{8})\.$/;

/** What a failure recorded and wrote, around one call. */
function watch() {
  const events: AppEvent[] = [];
  setAppEventSink({ record: async (event) => void events.push(event) });
  const lines: string[] = [];
  const keep = (...args: unknown[]) =>
    void lines.push(args.map((a) => (a instanceof Error ? `${a.message}\n${a.stack}` : String(a))).join(' '));
  vi.spyOn(console, 'error').mockImplementation(keep);
  vi.spyOn(console, 'warn').mockImplementation(keep);
  return { events, lines };
}

afterEach(() => {
  setAppEventSink(undefined);
  vi.restoreAllMocks();
});

describe('a failed run’s error', () => {
  it('leaves with what was being done, a category and a reference, and none of the words', async () => {
    watch();
    const error = await planeErrorFor(new Error(WORDS), { task: 'run-discovery', tenantId: TENANT, mappingId: MAPPING });
    expect(error.message).toMatch(SAID);
    expect(error.message.startsWith('run-discovery failed (')).toBe(true);
    for (const text of [error.message, error.stack ?? '', JSON.stringify(error)]) {
      expect(text).not.toContain('Belastingdienst');
      expect(text).not.toContain(ADDRESS);
    }
    expect((error as { cause?: unknown }).cause).toBeUndefined();
  });

  it('writes the words to the container’s output, and records the event, under the same reference', async () => {
    const { events, lines } = watch();
    const error = await planeErrorFor(new Error(WORDS), { task: 'run-verification', tenantId: TENANT, mappingId: MAPPING });
    const [, , , category, reference] = SAID.exec(error.message)!;
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(`[ref ${reference}]`);
    expect(lines[0]).toContain(FOLDER);
    expect(events).toEqual([
      {
        level: 'error',
        event: 'task.run-verification.failed',
        reference,
        tenantId: TENANT,
        mappingId: MAPPING,
        category,
      },
    ]);
  });

  it('carries the reference a pass’s own catch recorded, and records nothing twice', async () => {
    const { events, lines } = watch();
    const error = await planeErrorFor(
      new Error(WORDS),
      { task: 'run-delta-sync', tenantId: TENANT, mappingId: MAPPING },
      { doing: 'email sync', reference: 'a1b2c3d4', category: 'source_refused' },
    );
    expect(error.message).toBe('email sync failed (source_refused). Reference a1b2c3d4.');
    expect(events).toEqual([]);
    expect(lines).toEqual([]);
  });

  it('keeps a task’s own verdict a verdict: not retried, recorded as a warning, and without its words', async () => {
    const { events } = watch();
    const error = await planeErrorFor(new RunNotRetried(`Cutover refused for ${ADDRESS}`), {
      task: 'run-cutover',
    });
    expect(error).toBeInstanceOf(RunNotRetried);
    expect(error.message).toMatch(/^run-cutover ended, and is not retried \([a-z_]+\)\. Reference [0-9a-f]{8}\.$/);
    expect(events.map((e) => [e.level, e.event])).toEqual([['warn', 'task.run-cutover.failed']]);
  });

  it('keeps a pass that stopped itself from being retried, and says so without the last item’s words', async () => {
    watch();
    const error = await planeErrorFor(new PassAbortError(`email: 25 items failed in a row. Last error: ${WORDS}`), {
      task: 'run-delta-sync',
    });
    expect(error).toBeInstanceOf(RunNotRetried);
    expect(error.message).toMatch(/^run-delta-sync stopped itself after items failed in a row /);
    expect(error.message).not.toContain('Belastingdienst');
  });
});

describe('a task’s run', () => {
  it('lets nothing it throws leave but the plane’s error, with the payload’s ids', async () => {
    const { events } = watch();
    const run = leavesAReference('run-apply-deletion', async (_payload: unknown, _context: unknown) => {
      throw new Error(WORDS);
    });
    const thrown = await run({ tenantId: TENANT, mappingId: MAPPING, other: 'x' }, {}).catch((e: unknown) => e);
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toMatch(/^run-apply-deletion failed \([a-z_]+\)\. Reference [0-9a-f]{8}\.$/);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ event: 'task.run-apply-deletion.failed', tenantId: TENANT, mappingId: MAPPING });
  });

  it('hands back what a run returns, untouched', async () => {
    const output = { success: true, counts: { created: 3 } };
    const run = leavesAReference('run-verification', async (_payload: unknown, _context: unknown) => output);
    expect(await run({}, {})).toBe(output);
  });

  it('ends what the run opened only after its failure is recorded, since the event goes to that pool', async () => {
    // run-cutover and run-rollback open their pools per run, and the operator's
    // log page is on the tenant pool (task-pools.ts). Ended in the run's own
    // `finally`, the pool was gone before this wrapper recorded the failure,
    // and the event was lost to "Cannot use a pool after calling end on the
    // pool" (0138 T1 step 2's review).
    const order: string[] = [];
    setAppEventSink({ record: async (event) => void order.push(`recorded ${event.event}`) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const run = leavesAReference('run-cutover', async (_payload: unknown, _context: unknown, afterwards) => {
      afterwards(async () => void order.push('ended'));
      throw new Error(WORDS);
    });
    const thrown = await run({ tenantId: TENANT, mappingId: MAPPING }, {}).catch((e: unknown) => e);
    expect((thrown as Error).message).toMatch(SAID);
    expect(order).toEqual(['recorded task.run-cutover.failed', 'ended']);
  });

  it('ends it when the run succeeds too, once the run is over, last opened first', async () => {
    const order: string[] = [];
    const run = leavesAReference('run-rollback', async (_payload: unknown, _context: unknown, afterwards) => {
      afterwards(async () => void order.push('first opened, ended last'));
      afterwards(async () => void order.push('last opened, ended first'));
      order.push('ran');
      return 'done';
    });
    expect(await run({}, {})).toBe('done');
    expect(order).toEqual(['ran', 'last opened, ended first', 'first opened, ended last']);
  });

  it('says so when ending fails, and changes neither the plane’s error nor what the run returned', async () => {
    const { events, lines } = watch();
    const ending = 'Called end on pool more than once';
    const failed = leavesAReference('run-rollback', async (_payload: unknown, _context: unknown, afterwards) => {
      afterwards(async () => {
        throw new Error(ending);
      });
      throw new Error(WORDS);
    });
    const thrown = await failed({}, {}).catch((e: unknown) => e);
    expect((thrown as Error).message).toMatch(SAID);
    expect(events.map((e) => e.event)).toEqual(['task.run-rollback.failed']);
    expect(lines.filter((l) => l.includes(ending))).toHaveLength(1);

    const succeeded = leavesAReference('run-rollback', async (_payload: unknown, _context: unknown, afterwards) => {
      afterwards(async () => {
        throw new Error(ending);
      });
      return 'done';
    });
    expect(await succeeded({}, {})).toBe('done');
    expect(lines.filter((l) => l.includes(ending))).toHaveLength(2);
  });
});

describe('discovery’s output', () => {
  it('keeps a failed data type’s category and a reference, and not its words', async () => {
    const { events, lines } = watch();
    const kept = await outcomesForThePlane(
      [
        { domain: 'email', ok: true },
        {
          domain: 'calendar',
          ok: false,
          error: `401 Unauthorized for ${ADDRESS} at /calendars/jan/${FOLDER}`,
          errorWithoutNames: `401 Unauthorized for ${ADDRESS} at /calendars/jan/[name left out]`,
        },
      ],
      { task: 'run-discovery', tenantId: TENANT, mappingId: MAPPING },
    );
    expect(kept[0]).toEqual({ domain: 'email', ok: true });
    expect(kept[1]).toMatchObject({ domain: 'calendar', ok: false });
    const failed = kept[1] as { category: string; reference: string };
    expect(failed.reference).toMatch(/^[0-9a-f]{8}$/);
    expect(JSON.stringify(kept)).not.toContain(ADDRESS);
    expect(JSON.stringify(kept)).not.toContain('Belastingdienst');
    expect(events).toEqual([
      {
        level: 'error',
        event: 'discovery.calendar.failed',
        reference: failed.reference,
        tenantId: TENANT,
        mappingId: MAPPING,
        category: failed.category,
      },
    ]);
    expect(lines.join('\n')).toContain(`[ref ${failed.reference}]`);
    // The source's words are in the operator's log, and the folder's name is not.
    expect(lines.join('\n')).toContain(`401 Unauthorized for ${ADDRESS}`);
    expect(lines.join('\n')).not.toContain('Belastingdienst');
  });
});

/** A job's id, as its run names it to leavesAReference. */
const ID = /\nexport const \w+Run = leavesAReference\(\n {2}'([a-z-]+)',/;

/** Every task file under src/jobs, without its comment lines. */
function taskFiles(): Array<{ file: string; code: string }> {
  return readdirSync(HERE)
    .filter((f) => f.endsWith('.ts') && !f.includes('.test.'))
    .map((file) => ({
      file,
      code: readFileSync(join(HERE, file), 'utf8')
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
        .join('\n'),
    }))
    .filter(({ code }) => ID.test(code));
}

/**
 * A task's run, by its id, as each task file exports it for either runner
 * (workplan 0167 T6): `managed-sync-tick` runs as `managedSyncTickRun`.
 */
const runNameOf = (id: string): string => `${id.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())}Run`;

/** A task file's run, from its declaration to the end of the statement. */
function runBodyOf(code: string): string {
  const id = ID.exec(code)![1]!;
  const from = code.indexOf(`\nexport const ${runNameOf(id)} = leavesAReference(`);
  return from === -1 ? '' : code.slice(from, code.indexOf('\n);\n', from));
}

describe('every task', () => {
  const tasks = taskFiles();

  it('is found, all eighteen of them', () => {
    // The fifteenth, managed-cadence-email.ts: the morning's slower cadences (0157 T7).
    // The sixteenth, managed-month-invoices.ts: each month invoiced in advance (0111, slice 4).
    // The seventeenth, managed-invoice-push.ts: each draft numbered by Moneybird (0111, slice 5).
    // The eighteenth, run-correspondent-scan.ts: the list of who writes to a mailbox (0188 T4).
    expect(tasks.map((t) => t.file).sort()).toHaveLength(18);
  });

  it.each(tasks.map((t) => [t.file, t.code] as const))('%s runs inside leavesAReference, under its own id', (_file, code) => {
    const id = ID.exec(code)![1]!;
    // Its run (workplan 0167 T6) is the file's one leavesAReference, which the
    // worker's entry for its queue serves (`the-catalog-is-the-jobs`).
    const run = runNameOf(id);
    expect(code).toContain(`\nexport const ${run} = leavesAReference(\n  '${id}',\n  async (`);
    expect(code.split('leavesAReference(')).toHaveLength(2);
  });

  it.each(tasks.map((t) => [t.file, t.code] as const))('%s uses no runner’s logger, only the shared log', (_file, code) => {
    expect(code).not.toMatch(/@trigger\.dev\//);
    expect(code).not.toMatch(/\blogger\.(log|info|warn|error|debug)\(/);
  });

  it.each(tasks.map((t) => [t.file, t.code] as const))('%s points its errors at the operator’s log page', (_file, code) => {
    // Itself, on its own pool (a job that spans organisations), or through
    // openTaskPools (a per-tenant one, 0138 T1), which points it at the
    // tenant pool: the case below.
    expect(
      code.includes('setAppEventSink(appEventSinkOn(pgDriver(pool)));') || code.includes('openTaskPools()'),
    ).toBe(true);
  });

  it('a task that opens its pools in its run opens them before anything it throws, and ends them afterwards', () => {
    // Until it opens them, the log page has no sink in a fresh process, and a
    // refusal thrown first (run-rollback's notify check) left a reference that
    // named no event. And ended anywhere but in afterwards, a failure's event
    // lost its pool (0138 T1 step 2's review). The jobs split in two
    // open theirs in their run too (0138 T2): a daily or hourly job holds no pool
    // between runs, and its first act, the list of organisations, can fail.
    const perRun = tasks.filter(({ code }) => /\bopenTaskPools\(\)/.test(runBodyOf(code)));
    expect(perRun.map((t) => t.file).sort()).toEqual([
      'managed-cadence-email.ts',
      'managed-digest.ts',
      'managed-drift-detect.ts',
      'managed-group-discovery.ts',
      'managed-invoice-push.ts',
      'managed-month-invoices.ts',
      'run-cutover.ts',
      'run-rollback.ts',
    ]);
    for (const { file, code } of perRun) {
      const body = runBodyOf(code);
      const opens = body.indexOf('openTaskPools()');
      expect(opens, file).toBeGreaterThan(0);
      // Before anything it throws, and before anything it awaits: the list, the
      // first thing a split job asks, fails like anything else.
      for (const first of [body.search(/\bthrow\b/), body.search(/\bawait\b/)]) {
        if (first >= 0) expect(opens, `${file} throws or waits before it opens its pools`).toBeLessThan(first);
      }
      expect(body, file).toContain('afterwards(() => pools.end());');
    }
  });

  it('openTaskPools points a per-tenant task’s errors at its tenant pool, where app_user may insert them', () => {
    const code = readFileSync(join(HERE, 'task-pools.ts'), 'utf8');
    expect(code).toContain('setAppEventSink(appEventSinkOn(pgDriver(tenant)));');
  });
});

describe('the two tasks that hand words on themselves', () => {
  it('run-discovery returns what outcomesForThePlane kept', () => {
    const code = readFileSync(join(HERE, 'run-discovery.ts'), 'utf8');
    expect(code).toMatch(/const outcomes = await outcomesForThePlane\(\s*await discoverDomains\(/);
    expect(code).toMatch(/return \{ outcomes \};/);
  });

  it('run-delta-sync’s data types fail with the references their catch recorded, once each has had its turn', () => {
    // Since 2026-11-19 (0143 T5) the catch keeps a failure and the pass goes on
    // to the next data type; the pass fails after the loop, naming every one.
    // `a-failed-type-ends-no-pass` runs it.
    const code = readFileSync(join(HERE, 'run-delta-sync.ts'), 'utf8');
    expect(code).toMatch(
      /await recordAppEvent\(failed\);[\s\S]{0,600}?failures\.push\(\{[\s\S]{0,120}?recorded: \{ doing: `\$\{domain\} sync`, reference: failed\.reference,/,
    );
    expect(code).toMatch(/throw planeErrorForEach\(\[firstFailed, \.\.\.alsoFailed\]\);/);
    // Whatever else ends the pass leaves with them, not in their place.
    expect(code).toMatch(
      /throw await planeErrorFor\(error, \{ task: 'run-delta-sync', tenantId, mappingId \}, undefined, failures\);/,
    );
    expect(code).not.toMatch(/^\s*throw error;/m);
  });
});
