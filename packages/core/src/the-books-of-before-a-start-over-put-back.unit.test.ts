// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE BOOKS OF BEFORE A START OVER, PUT BACK (workplan 0190 T10, 2027-01-02).
 *
 * An update is taken back, or an appliance's backup is restored. Since that copy of the books was made, somebody had a migration start over. Then its
 * books say that everything was copied, and the new account is empty.
 *
 * What the runbook (*A migration that started over since the copy*) and the appliance's quickstart (*Backup*) say of that is held here, with the real
 * passes and writers over an account of each kind: no pass puts anything back, and starting over once more does. An older release has no button
 * for that, and there those two say to leave the migration as it is until one that has it runs again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copiedAgain } from '@openmig/shared';
import type { MemoryLedger } from './__testing__/memory.ts';
import { KINDS_OF_DATA, type KindOfData } from './__testing__/two-accounts-that-live.ts';
import { booksInMemory, Life, passOf } from './__testing__/weeks-and-a-start-over.ts';

beforeEach(() => {
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const sorted = (words: readonly string[]): string[] => [...words].sort();
/** Dice that give the first of everything, or the last. */
const diceOf = (which: 'first' | 'last') => ({ one: <T>(of: ReadonlyArray<T>) => of[which === 'first' ? 0 : of.length - 1], chance: () => false, below: () => 0, next: () => 0 }) as never;

/** A pass, and how many of its bytes count as a first copy. */
async function countedOf(life: Life): Promise<number> {
  const { tenantId, mappings, cursors } = life.books;
  const { firstCopyBytes = 0 } = (await passOf(life.kind, life.depsOf(0))) as { readonly firstCopyBytes?: number };
  return copiedAgain({ cursors, tenantId, mappingId: mappings[0] }, life.kind.domain, firstCopyBytes);
}
/** One whose two things were copied, with the books as they were then to put back. */
async function copied(kind: KindOfData) {
  const life = new Life(kind, booksInMemory());
  const [old] = life.olds;
  const puts = Object.keys(old.acts).find((name) => /^puts (a file|one) there$|^gets a letter$/.test(name))!;
  for (const which of ['first', 'last'] as const) old.acts[puts]!(diceOf(which));
  expect(await countedOf(life), 'the first time all of it counts').toBeGreaterThan(0);
  expect(sorted(life.anew.live())).toEqual(sorted(old.live()));

  const { rows } = life.books.ledger as MemoryLedger;
  const { m } = life.books.cursors as unknown as { readonly m: Map<string, { readonly value: string }> };
  const [then, places] = [new Map([...rows].map(([key, row]) => [key, { ...row }])), new Map(m)];
  const putBack = (): void => {
    rows.clear();
    m.clear();
    for (const [key, row] of then) rows.set(key, { ...row });
    for (const [key, value] of places) m.set(key, value);
  };
  return { life, old, putBack };
}

describe.each(KINDS_OF_DATA((fetch) => vi.stubGlobal('fetch', fetch)))('%s', (_name, kind) => {
  it('no pass puts back what went, and starting over once more does, and counts nothing for it', async () => {
    const { life, old, putBack } = await copied(kind);
    await life.startsOver();
    putBack();
    for (let n = 0; n < 3; n += 1) await life.pass();
    expect([life.anew.live(), (await life.rows()).map(({ status }) => status)]).toEqual([[], ['copied', 'copied']]);

    const over = await life.startsOver();
    expect([over.state, over.because, over.counted!.goes, over.counted!.kinds]).toEqual(['ended', undefined, 0, [{ domain: kind.domain, goes: 0, alreadyGone: 2, stays: [] }]]);
    expect(await life.rows(), 'a draft again').toEqual([]);
    expect([await countedOf(life), await countedOf(life)]).toEqual([0, 0]);
    expect(sorted(life.anew.live())).toEqual(sorted(old.live()));
  });

  it('also where it was copied again before the books were put back: nothing is there twice', async () => {
    const { life, old, putBack } = await copied(kind);
    await life.startsOver();
    await life.pass();
    putBack();
    for (let n = 0; n < 2; n += 1) await life.pass();
    const over = await life.startsOver();
    expect([over.state, over.because]).toEqual(['ended', undefined]);
    for (let n = 0; n < 2; n += 1) await life.pass();
    expect(sorted(life.anew.live())).toEqual(sorted(old.live()));
  });

  it('and where somebody had stopped it halfway: what is gone comes back, and what is left is not written twice', async () => {
    const { life, old, putBack } = await copied(kind);
    await life.order();
    await life.run(0);
    await life.confirm();
    // As a worker that is cut off right after the first.
    for (let steps = 1; life.anew.live().length === 2; steps += 1) await life.run(0, { killedAfter: steps });
    await life.stop();
    expect(life.anew.live()).toHaveLength(1);
    putBack();
    const over = await life.startsOver();
    expect([over.state, over.because, over.counted!.goes, over.counted!.kinds[0]!.alreadyGone]).toEqual(['ended', undefined, 1, 1]);
    for (let n = 0; n < 2; n += 1) await life.pass();
    expect(sorted(life.anew.live())).toEqual(sorted(old.live()));
  });
});
