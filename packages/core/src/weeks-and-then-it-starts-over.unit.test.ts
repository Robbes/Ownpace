// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHOLE WEEKS THROWN WITH DICE, AND THEN THE MIGRATION STARTS OVER (workplan 0190 T8, 2027-01-02): see `__testing__/weeks-and-a-start-over.ts` for what
 * happens in them and for what has to hold. A few seeds of each kind here, always the same ones. `START_OVER_SEEDS=from-to` runs others.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KINDS_OF_DATA } from './__testing__/two-accounts-that-live.ts';
import { stoppedHalfway, weeks } from './__testing__/weeks-and-a-start-over.ts';

const KINDS = KINDS_OF_DATA((fetch) => vi.stubGlobal('fetch', fetch));
const [from, to] = (process.env.START_OVER_SEEDS ?? '1-6').split('-').map(Number) as [number, number];

beforeEach(() => {
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  // Nothing here waits for a server: the pauses between two tries are not what this is about.
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((then: () => void, ms?: number) => real(then, Math.min(ms ?? 0, 1))) as never);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(KINDS)('%s', (_name, kind) => {
  const holds = async (story: typeof weeks | typeof stoppedHalfway): Promise<void> => {
    const wrong: string[] = [];
    for (let seed = from; seed <= to; seed += 1) await story(seed, kind).catch((err: unknown) => void wrong.push(`seed ${seed}: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`));
    expect(wrong.length, wrong.slice(0, 3).join('\n\n')).toBe(0);
  };
  it(`nothing is lost, and nothing that is somebody else's goes (seeds ${from} to ${to})`, () => holds(weeks), 600_000);
  it(`and what went comes back where the order is cut off and stopped (seeds ${from} to ${to})`, () => holds(stoppedHalfway), 600_000);
});
