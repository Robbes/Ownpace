// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WORK THAT WAITS FOR ITS TURN (workplan 0136, 2026-12-23): at most so many at
 * once for one key, the rest in the order they were asked, and a place that is
 * handed on however the work ended.
 */

import { describe, expect, it } from 'vitest';
import { inTurn } from './in-turn.ts';

/** Work the case ends itself, and what has begun, in order. */
function workshop(atOnce: number): {
  readonly begun: string[];
  readonly ask: (key: string, name: string) => Promise<string>;
  readonly end: (name: string, failure?: Error) => Promise<void>;
} {
  const turn = inTurn(atOnce);
  const begun: string[] = [];
  const ends = new Map<string, (failure?: Error) => void>();
  return {
    begun,
    ask: (key, name) =>
      turn(key, () => {
        begun.push(name);
        return new Promise<string>((resolve, reject) =>
          ends.set(name, (failure) => (failure === undefined ? resolve(name) : reject(failure))),
        );
      }),
    end: async (name, failure) => {
      ends.get(name)!(failure);
      await new Promise((later) => setImmediate(later));
    },
  };
}

describe('work that waits for its turn', () => {
  it('begins two at once, and the rest in the order they were asked, as each place comes free', async () => {
    const { begun, ask, end } = workshop(2);
    const all = ['a', 'b', 'c', 'd'].map((name) => ask('one', name));
    await end('a');
    expect(begun).toEqual(['a', 'b', 'c']);
    await end('c');
    expect(begun).toEqual(['a', 'b', 'c', 'd']);
    await end('b');
    await end('d');

    expect(await Promise.all(all)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('is by key: another organisation does not wait', async () => {
    const { begun, ask, end } = workshop(1);
    const all = [ask('one', 'a'), ask('one', 'b'), ask('two', 'c')];
    expect(begun).toEqual(['a', 'c']);
    await end('a');
    await end('b');
    await end('c');
    await Promise.all(all);
  });

  it('work that failed hands its place on, and says why to the one who asked', async () => {
    const { begun, ask, end } = workshop(1);
    const failed = ask('one', 'a').catch((err: unknown) => err);
    const next = ask('one', 'b');
    await end('a', new Error('the server went away'));

    expect(await failed).toEqual(new Error('the server went away'));
    expect(begun).toEqual(['a', 'b']);
    await end('b');
    expect(await next).toBe('b');
  });

  it('a key at rest is forgotten, and starts afresh', async () => {
    const { begun, ask, end } = workshop(1);
    for (const name of ['a', 'b', 'c']) {
      const one = ask('one', name);
      await end(name);
      await one;
    }
    expect(begun).toEqual(['a', 'b', 'c']);
  });
});
