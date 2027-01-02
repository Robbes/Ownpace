// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PROGRAM THAT IS KILLED, at the nth thing that it does outside itself. What goes `through` it is counted, call by call, and from the nth
 * on nothing is ever answered any more: as if the process was gone there. `after it was done` is the worse of the two: the server or the
 * database did it, and nobody heard.
 */
export const LOST = ['before it was sent', 'after it was done'] as const;

export function killedAt(nth: number, lost: (typeof LOST)[number]) {
  let calls = 0;
  const never = new Promise<never>(() => undefined);
  let dead!: () => void;
  const isDead = new Promise<void>((done) => void (dead = done));
  /** What it did, in order, for whoever has to say where it went wrong. */
  const did: string[] = [];
  const through = <T extends object>(what: string, it: T): T =>
    new Proxy(it, {
      get(one, name) {
        const value = Reflect.get(one, name, one) as unknown;
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          calls += 1;
          did.push(`${what}.${String(name)}`);
          if (calls > nth) return never;
          const go = () => (value as (...given: unknown[]) => unknown).apply(one, args) as Promise<unknown>;
          if (calls < nth) return go();
          if (lost === 'before it was sent') dead();
          else void Promise.resolve(go()).finally(dead);
          return never;
        };
      },
    });
  return { through, isDead, did };
}
