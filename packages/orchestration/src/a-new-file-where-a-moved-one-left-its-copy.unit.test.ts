// Copyright 2027 The Ownpace authors (Apache-2.0)
/**
 * A NEW FILE WHERE A MOVED ONE LEFT ITS COPY (0058 T29; 2027-01-02).
 *
 * *cv.pdf* was copied, and then got another name in the old account. So the new one has it twice: under its new name, and the old
 * copy that somebody may have removed. They switched without an answer, and made another *cv.pdf* in the old account. After the
 * switch a new file is copied and a changed one is not, and we took this one for a change: its name was known. So it was not
 * copied, and no list said so. By the number that its provider gives it, it is another file.
 *
 * It gets a line of its own, and nothing else changes. A first version had the rows change places with their files. Then the switch
 * was undone, by which rows are found by their names again, and two files that had changed places were written over each other. A
 * reading by somebody else found that. Each of its stories is in here.
 *
 * Over the real tables, with the real WebDAV writer, and an old account that numbers its files.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmationStore, PgCursorStore, PgLedger } from '@openmig/ledger';
import { fileNaturalKeyHash } from '@openmig/shared';
import { clean, down, inDb, migration, newAccount, oldAccount, ONE, OURS, SPRING, TENANT, up } from './__testing__/accounts-with-files.ts';

const LATER = '2026-05-02T09:00:00.000Z';
const NEW = 'the cv of somebody else';

beforeAll(up, 120_000);
afterAll(down);
beforeEach(async () => {
  vi.restoreAllMocks();
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  await clean();
});

const failures = () => inDb((db) => new PgLedger(db).listFailures(TENANT, ONE, 'file'));
const why = async () => (await failures()).map(({ lastError }) => lastError);
/** What *Moved in the old account* says: from where, and to where. */
const moved = async () => {
  const names = new Map((await inDb(async (db) => [...(await new PgLedger(db).whereCopiesStand(TENANT, ONE, 'file'))])).map(({ targetId, naturalKeyHash }) => [naturalKeyHash, targetId]));
  return (await inDb((db) => new PgLedger(db).listMoves(TENANT, ONE, 'file'))).map(({ naturalKeyHash, toNaturalKeyHash }) => `${names.get(naturalKeyHash)} to ${names.get(toNaturalKeyHash ?? '')}`);
};
/** *Try again* and *Migrate without it* on the one line there is, as their doors do it: the first has the whole account read again. */
const answer = async (how: 'retry' | 'accept') => {
  const [line, more] = await failures();
  expect([line !== undefined, more]).toEqual([true, undefined]);
  return inDb(async (db) => {
    const answered = await new PgLedger(db).resolveFailure(TENANT, ONE, line!.naturalKeyHash, how);
    if (how === 'retry') await new PgCursorStore(db).startOver(TENANT, ONE);
    return answered;
  });
};

describe.each([
  ['lists all its files on every pass', 'all'],
  ['tells only what changed', 'what changed'],
] as const)('where the old account %s', (_which, tells) => {
  /** *cv.pdf* was copied, went to *my cv.pdf*, and was copied there; then the switch, and another *cv.pdf*. */
  async function untilTheNewOne(answered?: 'left where it is') {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    const one = migration(from, to);
    await one.pass();
    from.rename('cv.pdf', 'my cv.pdf');
    for (let passes = 0; passes < 2; passes += 1) await one.pass();
    if (answered) expect(await inDb((db) => new PgLedger(db).resolveMove(TENANT, ONE, fileNaturalKeyHash('cv.pdf'), 'keep'))).toBe(true);
    await one.pass('after the switch');
    from.put('cv.pdf', NEW, LATER);
    return { from, to, one };
  }
  const passes = async (one: ReturnType<typeof migration>, many: number, phase?: 'after the switch') => {
    for (let n = 0; n < many; n += 1) await one.pass(phase);
  };

  it.each([undefined, 'left where it is'] as const)('it is said that it was not copied, and why (the old copy: %s)', async (answered) => {
    const { to, one } = await untilTheNewOne(answered);
    const before = await one.row('cv.pdf');
    expect(await one.pass('after the switch')).toMatchObject({ failed: 1, changedAfterCutover: 0 });
    await passes(one, 2, 'after the switch');
    expect(await failures()).toMatchObject([{ needsDecision: true, lastError: expect.stringContaining('“cv.pdf” was not copied. In the new account that name belongs to the copy of “my cv.pdf”') }]);
    // Nothing was written over, both copies of the first one are there, and its row is what it was.
    expect([to.says('cv.pdf'), to.says('my cv.pdf')]).toEqual([OURS, OURS]);
    expect(await one.row('cv.pdf')).toEqual(before);
  });

  it('under another name in the old account it is copied, as the sentence says', async () => {
    const { from, to, one } = await untilTheNewOne();
    await one.pass('after the switch');
    from.rename('cv.pdf', 'their cv.pdf');
    await passes(one, 2, 'after the switch');
    expect([to.says('cv.pdf'), to.says('my cv.pdf'), to.says('their cv.pdf')]).toEqual([OURS, OURS, NEW]);
    expect(await failures()).toEqual([]);
  });

  it('and back under that name it keeps the copy that it got, and nothing is said of it', async () => {
    const { from, to, one } = await untilTheNewOne();
    await one.pass('after the switch');
    from.rename('cv.pdf', 'their cv.pdf');
    await passes(one, 2, 'after the switch');
    from.rename('their cv.pdf', 'cv.pdf');
    await passes(one, 2, 'after the switch');
    expect([to.files.size, to.says('cv.pdf'), to.says('their cv.pdf'), await failures()]).toEqual([4, OURS, NEW, []]);
    expect(await one.row('their cv.pdf')).toMatchObject({ status: 'copied', targetId: 'their cv.pdf' });
    // Once the switch is undone a name is the name of one file: it takes the place of the old copy, and the one under the other name is over.
    await passes(one, 3);
    expect([to.says('cv.pdf'), await moved()]).toEqual([NEW, ['their cv.pdf to cv.pdf']]);
  });

  it('where the old copy got another name in the new account, it is copied once somebody presses Try again', async () => {
    const { to, one } = await untilTheNewOne();
    await one.pass('after the switch');
    to.rename('cv.pdf', 'old cv.pdf');
    expect(await answer('retry')).toBe(true);
    await passes(one, 2, 'after the switch');
    expect([to.says('cv.pdf'), to.says('old cv.pdf'), to.says('my cv.pdf')]).toEqual([NEW, OURS, OURS]);
    expect(await failures()).toEqual([]);
    // Nor does the confirmed list name the try that is over, as *Never placed* beside the copy.
    const states = (await inDb((db) => new ConfirmationStore(db).rowsFor({ tenantId: TENANT, mappingId: ONE }))).map(({ state }) => state);
    expect(states).not.toContain('never-placed');
  });

  it('where the old copy is still there, Try again says the same once more', async () => {
    const { to, one } = await untilTheNewOne();
    await one.pass('after the switch');
    expect(await answer('retry')).toBe(true);
    await passes(one, 3, 'after the switch');
    expect(await failures()).toMatchObject([{ needsDecision: true, attempts: 1, lastError: expect.stringContaining('belongs to the copy of “my cv.pdf”') }]);
    expect(to.says('cv.pdf')).toBe(OURS);
  });

  it('left behind by its owner it stays so, and the copies stay, also once the switch is undone', async () => {
    const { to, one } = await untilTheNewOne();
    await one.pass('after the switch');
    expect(await answer('accept')).toBe(true);
    for (const phase of ['after the switch', undefined] as const) {
      await passes(one, 2, phase);
      expect([await failures(), to.says('cv.pdf'), to.says('my cv.pdf')]).toEqual([[], OURS, OURS]);
    }
    expect(await moved()).toEqual(['cv.pdf to my cv.pdf']);
  });

  // A line for each time it was saved, and after the presses the report named it as many times.
  it('a program that saves it as a new file each time gets one line, and one in the report after Migrate without it', async () => {
    const { from, to, one } = await untilTheNewOne();
    const named = async () => ((await one.report('cutover')).notCopied ?? []).flatMap(({ items }) => items.map(({ name }) => name));
    const savedAnew = (n: number) => {
      from.throwAway('cv.pdf');
      from.put('cv.pdf', `${NEW}, version ${n}`, LATER);
    };
    for (let n = 1; n <= 3; n += 1) {
      await passes(one, 2, 'after the switch');
      expect(await failures(), String(n)).toMatchObject([{ needsDecision: true }]);
      savedAnew(n);
    }
    await one.pass('after the switch');
    for (let n = 4; n <= 6; n += 1) {
      // The press is for the one that they see: that one stays behind, and the next one is asked about again.
      expect(await answer('accept')).toBe(true);
      await passes(one, 2, 'after the switch');
      expect([await failures(), await named()], String(n)).toEqual([[], ['cv.pdf']]);
      savedAnew(n);
      await passes(one, 2, 'after the switch');
      expect(await failures(), String(n)).toHaveLength(1);
      expect(await named(), String(n)).toEqual([]);
    }
    expect([to.says('cv.pdf'), to.says('my cv.pdf')]).toEqual([OURS, OURS]);
  });

  it('once the switch is undone it takes the place of the old copy by itself, as any file does then', async () => {
    const { to, one } = await untilTheNewOne();
    await one.pass('after the switch');
    await passes(one, 3);
    expect([to.says('cv.pdf'), to.says('my cv.pdf')]).toEqual([NEW, OURS]);
    expect([await failures(), await moved()]).toEqual([[], []]);
  });

  // The press took the copy under the file's own name, and left the other one.
  it('where the first one gets its name back, and the switch is undone, the copy under the other name is the old one', async () => {
    const { from, to, one } = await untilTheNewOne();
    await one.pass('after the switch');
    from.rename('cv.pdf', 'their cv.pdf');
    await one.pass('after the switch');
    from.rename('my cv.pdf', 'cv.pdf');
    await one.pass('after the switch');
    await passes(one, 3);
    expect([to.says('cv.pdf'), to.says('my cv.pdf'), to.says('their cv.pdf')]).toEqual([OURS, OURS, NEW]);
    expect(await moved()).toEqual(['my cv.pdf to cv.pdf']);
  });

  // The new one was seen before the one that had its name had gone on. So it counted as a change of that one, and an account that tells
  // only what changed never named it again.
  it.each(['first', 'last'] as const)('at the end of a chain of files that each took the next one’s name, and listed %s', async (when) => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('one.txt', 'the first');
    from.put('two.txt', 'the second');
    const one = migration(from, to);
    await one.pass();
    await one.pass('after the switch');
    from.rename('two.txt', 'three.txt');
    from.rename('one.txt', 'two.txt');
    from.put('one.txt', 'a new one', LATER);
    const listed = [...from.files].sort(([a], [b]) => (a < b ? -1 : 1) * (when === 'first' ? 1 : -1));
    from.files.clear();
    for (const [path, file] of listed) from.files.set(path, file);
    await passes(one, 2, 'after the switch');
    expect(await why()).toEqual([expect.stringContaining('“one.txt” was not copied. In the new account that name belongs to the copy of “two.txt”')]);
    expect([await one.row('two.txt'), await one.row('three.txt')]).toMatchObject([{ sourceRef: 'id-1', targetId: 'one.txt' }, { sourceRef: 'id-2', targetId: 'two.txt' }]);
    expect([to.files.size, to.says('one.txt'), to.says('two.txt')]).toEqual([2, 'the first', 'the second']);
  });

  it('where the one that had the name was theirs already, the name is told as taken, and theirs stays', async () => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', OURS, new Date(SPRING));
    const one = migration(from, to);
    await one.pass();
    expect(await one.list()).toEqual({ 'cv.pdf': 'yours' });
    from.rename('cv.pdf', 'my cv.pdf');
    await passes(one, 2);
    await one.pass('after the switch');
    from.put('cv.pdf', NEW, LATER);
    await passes(one, 3, 'after the switch');
    expect([to.says('cv.pdf'), to.says('my cv.pdf')]).toEqual([OURS, OURS]);
    expect(await one.list()).toMatchObject({ 'cv.pdf': 'name-taken' });
  });

  it.each(['the old copy, which was ours', 'theirs'] as const)('where nothing has its name there any more, it is copied (%s was there before)', async (which) => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('cv.pdf', OURS);
    if (which === 'theirs') to.put('cv.pdf', OURS, new Date(SPRING));
    const one = migration(from, to);
    await one.pass();
    from.rename('cv.pdf', 'my cv.pdf');
    await passes(one, 2);
    to.files.delete('cv.pdf');
    await one.pass('after the switch');
    from.put('cv.pdf', NEW, LATER);
    await passes(one, 2, 'after the switch');
    expect([to.says('cv.pdf'), to.says('my cv.pdf')]).toEqual([NEW, OURS]);
    expect(await failures()).toEqual([]);
  });

  it('and where the worker stopped right after that copy was stored, it is found there, and not told as missing', async () => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('cv.pdf', OURS);
    const one = migration(from, to);
    await one.pass();
    from.rename('cv.pdf', 'my cv.pdf');
    await passes(one, 2);
    to.files.delete('cv.pdf');
    await one.pass('after the switch');
    from.put('cv.pdf', NEW, LATER);
    // Killed between the answer of the server and the row: nothing of it is written down.
    const died = new Error('killed');
    for (const write of ['recordIfAbsent', 'recordUpdate', 'recordFailure'] as const) vi.spyOn(PgLedger.prototype, write).mockRejectedValue(died);
    await expect(one.pass('after the switch')).rejects.toThrow();
    vi.restoreAllMocks();
    for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
    expect(to.says('cv.pdf')).toBe(NEW);
    await passes(one, 2, 'after the switch');
    expect([await failures(), to.says('cv.pdf')]).toEqual([[], NEW]);
    expect(Object.values(await one.list())).not.toContain('name-taken');
  });

  it('where the new account does not say what stands there, the next pass asks again, and the old copy is no failure for it', async () => {
    const { to, one } = await untilTheNewOne();
    to.instead.answer = (method, path) => (method === 'PROPFIND' && path === 'cv.pdf' ? 503 : undefined);
    await one.pass('after the switch');
    expect((await one.row('cv.pdf'))?.status).toBe('copied');
    delete to.instead.answer;
    await inDb((db) => new PgCursorStore(db).startOver(TENANT, ONE));
    await passes(one, 2, 'after the switch');
    expect(await why()).toEqual([expect.stringContaining('belongs to the copy of “my cv.pdf”')]);
    expect([to.says('cv.pdf'), (await one.row('cv.pdf'))?.status]).toEqual([OURS, 'copied']);
  });
});

describe('a file that has a copy, and comes to the name of another one after the switch', () => {
  const given = async (at: Record<string, string>) => {
    const [from, to] = [oldAccount({ numbers: true }), newAccount()];
    for (const [path, text] of Object.entries(at)) from.put(path, text);
    const one = migration(from, to);
    await one.pass();
    return { from, to, one };
  };
  const swap = (from: ReturnType<typeof oldAccount>, a: string, b: string) => {
    from.rename(a, 'aside.txt');
    from.rename(b, a);
    from.rename('aside.txt', b);
  };

  // Their rows had changed places with them. Once the switch was undone each was found by its name, and was written over the copy of the other.
  it.each(['stay so', 'change back'])('two that change places, and %s once the switch is undone, end up each under its own name', async (then) => {
    const { from, to, one } = await given({ 'plan.txt': 'the plan', 'Work/plan.txt': 'the plan of the work' });
    await one.pass('after the switch');
    swap(from, 'plan.txt', 'Work/plan.txt');
    for (let n = 0; n < 2; n += 1) expect(await one.pass('after the switch')).toMatchObject({ created: 0, failed: 0 });
    expect([to.says('plan.txt'), to.says('Work/plan.txt')], 'nothing is written after the switch').toEqual(['the plan', 'the plan of the work']);
    for (let n = 0; n < 2; n += 1) await one.pass();
    if (then === 'change back') swap(from, 'plan.txt', 'Work/plan.txt');
    for (let n = 0; n < 3; n += 1) await one.pass();
    for (const path of ['plan.txt', 'Work/plan.txt']) expect(to.says(path), path).toBe(new TextDecoder().decode(from.files.get(path)!.bytes));
  });

  it('one that goes to the name of one that is gone is not copied a second time, nor where theirs was there', async () => {
    for (const theirs of ['there', 'thrown away', undefined] as const) {
      await clean();
      const [from, to] = [oldAccount({ numbers: true }), newAccount()];
      from.put('a.txt', 'the first');
      from.put('b.txt', 'the second');
      if (theirs) to.put('a.txt', 'the first', new Date(SPRING));
      const one = migration(from, to);
      await one.pass();
      await one.pass('after the switch');
      if (theirs === 'thrown away') to.files.delete('a.txt');
      from.throwAway('a.txt');
      from.rename('b.txt', 'a.txt');
      for (let n = 0; n < 2; n += 1) expect(await one.pass('after the switch'), theirs).toMatchObject({ created: 0, failed: 0 });
      expect([to.says('a.txt'), to.says('b.txt')], theirs).toEqual([theirs === 'thrown away' ? undefined : 'the first', 'the second']);
      expect(Object.values(await one.list()), theirs).not.toContain('name-taken');
    }
  });
});

it('a new file with the very bytes of the old copy is not told: nothing of it is missing', async () => {
  const [from, to] = [oldAccount({ numbers: true }), newAccount()];
  from.put('cv.pdf', OURS);
  const one = migration(from, to);
  await one.pass();
  from.rename('cv.pdf', 'my cv.pdf');
  for (let passes = 0; passes < 2; passes += 1) await one.pass();
  await one.pass('after the switch');
  // As a source that goes by what a file holds says it: the same version.
  from.files.set('cv.pdf', { ...from.files.get('my cv.pdf')!, id: 'id-9', change: 1 });
  for (let passes = 0; passes < 2; passes += 1) expect(await one.pass('after the switch')).toMatchObject({ failed: 0, changedAfterCutover: 0 });
  expect(to.says('cv.pdf')).toBe(OURS);
});

it('a file that was put in the place of one that is gone is what became of that one, and counts as a change', async () => {
  const [from, to] = [oldAccount({ numbers: true }), newAccount()];
  from.put('cv.pdf', OURS);
  const one = migration(from, to);
  await one.pass();
  await one.pass('after the switch');
  from.throwAway('cv.pdf');
  from.put('cv.pdf', NEW, LATER);
  expect(await one.pass('after the switch')).toMatchObject({ failed: 0, changedAfterCutover: 1 });
  expect(to.says('cv.pdf')).toBe(OURS);
  expect(await failures()).toEqual([]);
});
