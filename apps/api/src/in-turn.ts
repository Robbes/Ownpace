// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WORK THAT WAITS FOR ITS TURN: at most so many at once for one key, and the
 * rest in the order they were asked (workplan 0136, 2026-12-23).
 *
 * For work nobody waits at a screen for. What somebody pressed is refused with
 * a sentence instead (`probe-limit.ts`), so that they know.
 */
export function inTurn(atOnce: number): <T>(key: string, work: () => Promise<T>) => Promise<T> {
  const lines = new Map<string, { going: number; readonly waiting: Array<() => void> }>();

  return async (key, work) => {
    const line = lines.get(key) ?? { going: 0, waiting: [] };
    lines.set(key, line);
    if (line.going < atOnce) line.going += 1;
    // Woken by the one before it, which hands its place on.
    else await new Promise<void>((goOn) => line.waiting.push(goOn));
    try {
      return await work();
    } finally {
      const next = line.waiting.shift();
      if (next !== undefined) next();
      else {
        line.going -= 1;
        if (line.going === 0) lines.delete(key);
      }
    }
  };
}
