// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * STARTING OVER, THE WHOLE STORY WITH THE REAL PARTS (workplan 0190 T8, 2027-01-02): each kind's own pass, its own writer over a server in memory, and the
 * order as core carries it out. What is thrown with dice is in `weeks-and-then-it-starts-over.unit.test.ts`, and the same on a real
 * PostgreSQL in `a-start-over-in-real-books.integration.test.ts`. Here is what was found that way, each by itself.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { applyDeletion } from './apply-deletion.ts';
import { verificationReaderOf, type MemoryLedger } from './__testing__/memory.ts';
import { KINDS_OF_DATA, type Act, type KindOfData } from './__testing__/two-accounts-that-live.ts';
import { booksInMemory, Life } from './__testing__/weeks-and-a-start-over.ts';
import { createRealVerificationDeps } from './verification-implementations.ts';
import { runVerification } from './verification.ts';

beforeEach(() => {
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const serves = (fetch: typeof globalThis.fetch) => vi.stubGlobal('fetch', fetch);
const KINDS = KINDS_OF_DATA(serves);
const kind = (name: string): KindOfData => KINDS.find(([its]) => its === name)![1];

/** Dice that give the first of everything, or the one that is asked for. */
const first = { one: <T>(of: ReadonlyArray<T>) => of[0], chance: () => false, below: () => 0, next: () => 0 } as never;
const last = { one: <T>(of: ReadonlyArray<T>) => of.at(-1), chance: () => false, below: () => 0, next: () => 0 } as never;
const does = (acts: Readonly<Record<string, Act>>, name: string, dice = first): string => {
  const did = acts[name]!(dice);
  if (did === undefined) throw new Error(`nothing to do that with: ${name}`);
  return did;
};
const sorted = (words: readonly string[]): string[] => [...words].sort();

describe.each(KINDS)('%s', (_name, its) => {
  it('goes, and comes back once, with what was theirs in its place', async () => {
    const life = new Life(its, booksInMemory());
    const [old] = life.olds;
    const puts = Object.keys(old.acts).find((name) => /^puts (a file|one) there$|^gets a letter$/.test(name))!;
    for (const dice of [first, last]) does(old.acts, puts, dice);
    await life.pass();
    const copied = life.anew.live();
    expect(sorted(copied)).toEqual(sorted(old.live()));
    const own = Object.keys(life.anew.acts).find((name) => /of (its|their) own/.test(name))!;
    does(life.anew.acts, own);
    const theirs = life.anew.theirs();
    expect(theirs).toHaveLength(1);

    const over = await life.startsOver();
    expect([over.state, over.because, over.counted!.goes, over.removed!.goes, over.removed!.kinds[0]!.stays]).toEqual(['ended', undefined, 2, 2, []]);
    expect([life.anew.live(), await life.rows()]).toEqual([theirs, []]);

    for (let n = 0; n < 2; n += 1) await life.pass();
    expect(sorted(life.anew.live())).toEqual(sorted([...old.live(), ...theirs]));
  });
});

describe('an appointment that lies in two calendars', () => {
  const inTwo = async () => {
    const life = new Life(kind('calendars'), booksInMemory());
    const [old] = life.olds;
    does(old.acts, 'puts one there');
    does(old.acts, 'has one in a second one as well', last);
    await life.pass();
    expect(life.anew.live()).toHaveLength(2);
    return { life, old };
  };

  it('its copy of the one stays, where only the other still has it and says something else by now', async () => {
    const { life, old } = await inTwo();
    const [word] = old.live();
    does(old.acts, 'changes one', last);
    await life.pass();
    does(old.acts, 'throws one away');
    const over = await life.startsOver();
    expect(over.removed!.kinds[0]).toMatchObject({ goes: 1, stays: [{ why: 'cannot_tell', count: 1 }] });
    expect(life.anew.live()).toEqual([word]);
  });

  it('comes back where the old account has it, though its copy of the first was removed on a press', async () => {
    const { life, old } = await inTwo();
    does(old.acts, 'throws one away');
    for (let n = 0; n < 2; n += 1) await life.pass();
    const { tenantId, mappings, ledger } = life.books;
    const [gone] = await ledger.listDeletions(tenantId, mappings[0], 'calendar');
    const target = life.anew.target({ ledger, tenantId, mappingId: mappings[0] });
    expect(await applyDeletion({ tenantId, mappingId: mappings[0], domain: 'calendar', ledger, target, stillTheAuthority: async () => true }, gone!.naturalKeyHash)).toMatchObject({ ok: true });
    expect(life.anew.live()).toHaveLength(1);

    await life.startsOver();
    expect(life.anew.live()).toEqual([]);
    for (let n = 0; n < 2; n += 1) await life.pass();
    expect(life.anew.live()).toEqual(old.live());
  });
});

describe('a file that two migrations brought', () => {
  it('stays, also where the two old accounts write its accent in another way', async () => {
    const life = new Life(kind('files with a number, to a Nextcloud'), booksInMemory());
    const named = (path: string) => (of: readonly unknown[]) => of.find((one) => one === path) ?? of[0];
    const put = (which: 0 | 1, name: string) => does(life.olds[which].acts, 'puts a file there', { one: named(name), chance: () => false } as never);
    put(0, 'cafe\u0301.txt');
    await life.pass(0);
    put(1, 'caf\u00e9.txt');
    await life.pass(1);
    expect(life.anew.live()).toHaveLength(1);
    const over = await life.startsOver(0);
    expect(over.removed!.kinds[0]).toMatchObject({ goes: 0, stays: [{ why: 'another_migrations_too', count: 1 }] });
    expect(life.anew.live()).toHaveLength(1);
  });
});

describe('a letter that a second migration found there, which reaches the new account over IMAP', () => {
  it('stays, with the reason: our books have its JMAP id, and the other one’s a number in its mailbox', async () => {
    const life = new Life(kind('mail from IMAP to JMAP'), booksInMemory());
    for (let n = 0; n < 2; n += 1) does(life.olds[0].acts, 'gets a letter');
    await life.pass(0);
    const [both] = await life.rows(0);
    // As the IMAP writer and the loop leave it: the number of the message in its mailbox, that mailbox, and its UIDVALIDITY.
    await life.books.ledger.recordIfAbsent({ ...both!, mappingId: life.books.mappings[1], targetId: '7', targetCollection: 'INBOX', targetVersion: '1788000000', status: 'adopted' });
    const over = await life.startsOver(0);
    for (const told of [over.counted!, over.removed!]) expect(told.kinds[0]).toMatchObject({ goes: 1, stays: [{ why: 'another_migrations_too', count: 1 }] });
    expect(life.anew.ids()).toEqual([both!.targetId]);
  });
});

it('an email that was gone when it was counted, and that its owner takes out of the bin over JMAP before they confirm, stays', async () => {
  const life = new Life(kind('mail from IMAP to JMAP'), booksInMemory());
  for (let n = 0; n < 3; n += 1) does(life.olds[0].acts, 'gets a letter');
  await life.pass(0);
  does(life.anew.acts, 'throws one away');
  await life.order(0);
  await life.run(0);
  const counted = (await life.told(0))!.counted!;
  expect([counted.goes, counted.kinds[0]!.alreadyGone]).toEqual([2, 1]);
  const rescued = does(life.anew.acts, 'takes one out of the bin');
  await life.confirm(0);
  await life.run(0);
  expect((await life.told(0))!.removed!.goes).toBe(2);
  expect(life.anew.live()).toHaveLength(1);
  expect(rescued).toContain(life.anew.live()[0]!);
});

describe('mail that starts over into an account over JMAP, where our copies lie in the bin after that', () => {
  const overAndOut = async (sameOldAccount: boolean) => {
    const life = new Life(kind('mail from IMAP to JMAP'), booksInMemory({ sameOldAccount }), { sameOldAccount });
    for (let n = 0; n < 3; n += 1) does(life.olds[0].acts, 'gets a letter');
    await life.pass(0);
    await life.startsOver(0);
    expect(life.anew.live()).toEqual([]);
    return life;
  };

  it('a new migration of the same old account brings it all back, and the bin can empty itself', async () => {
    const life = await overAndOut(true);
    for (let n = 0; n < 2; n += 1) await life.pass(1);
    expect(sorted(life.anew.live())).toEqual(sorted(life.olds[1].live()));
    does(life.anew.acts, 'has a bin that empties itself');
    expect(sorted(life.anew.live())).toEqual(sorted(life.olds[1].live()));
  });

  /**
   * The books of another migration can say of a letter that it is there, which a removal took since. The check before the switch is the last that tells anybody.
   * It counted what lies in the bin, and said that nothing was missing of an account in which five of six letters lay there alone.
   */
  it('the check before the switch says of each that it is missing, and counts what its owner threw away as it did', async () => {
    const life = new Life(kind('mail from IMAP to JMAP'), booksInMemory({ sameOldAccount: true }), { sameOldAccount: true });
    for (let n = 0; n < 3; n += 1) does(life.olds[0].acts, 'gets a letter');
    for (const which of [0, 1] as const) await life.pass(which);
    const { tenantId, mappings, ledger } = life.books;
    const target = life.anew.target({ ledger, tenantId, mappingId: mappings[1] }) as JmapTargetWriter;
    const config = {
      checksumSamplePercentage: 1, minSampleSize: 1, maxSampleSize: 10, requiredMatchPercentage: 0.99, maxDiscrepancyPercentage: 0.01,
      verifyMail: true, verifyCalendar: false, verifyContacts: false, verifyFiles: false, verifyTasks: false,
    };
    const check = async () => {
      const deps = { tenantId, mappingId: mappings[1], config, verificationReader: verificationReaderOf(ledger as MemoryLedger), targetReindexers: { mail: target } };
      const { mail, canProceedToCutover } = await runVerification(createRealVerificationDeps(deps));
      return { missing: mail?.missingOnTarget, canProceedToCutover };
    };
    does(life.anew.acts, 'throws one away');
    expect(await check()).toEqual({ missing: 0, canProceedToCutover: true });
    await target.removeItem(life.anew.ids()[0]!, { comesAgain: true });
    expect(await check()).toEqual({ missing: 1, canProceedToCutover: false });
  });

  it('and so does the same one, after the old account was put right and all that was kept with the cursors went', async () => {
    const life = await overAndOut(false);
    await life.books.cursors.clear(life.books.tenantId, life.books.mappings[0]);
    await life.pass(0);
    expect(sorted(life.anew.live())).toEqual(sorted(life.olds[0].live()));
  });
});
