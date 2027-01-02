// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * STARTING OVER TAKES OUT WHAT THIS MIGRATION PUT THERE, AND NOTHING ELSE (workplan 0190; ADR-0024, amended 2027-01-02).
 *
 * The real pass copies, the real order is kept, and the real removal goes by it. The new account is one that writes down what it is asked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answerStartOverPlaces, bytesToCopyAgain, copiedAgain, fileNaturalKeyHash, START_OVER_COUNTED_KEY, START_OVER_REMOVED_KEY, STARTED_OVER_KEY, type StartOver } from '@openmig/shared';
import { MAPPING, startingOver, TENANT } from './__testing__/start-over.ts';
import { SILENT_IN_A_ROW_STARTING_OVER, TRIES_OF_A_START_OVER } from './start-over.ts';
import { readTheOldAccount } from './what-the-old-account-holds.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const staysOf = (told: StartOver | undefined, step: 'counted' | 'removed' = 'counted') => Object.fromEntries((told?.[step]?.kinds[0]?.stays ?? []).map(({ why, count }) => [why, count]));

/** Thirty files in two folders, copied. */
async function copied(options?: Parameters<typeof startingOver>[0]) {
  const all = startingOver(options);
  for (let n = 0; n < 15; n += 1) for (const folder of ['Photos', 'Work/2024']) all.put(`${folder}/${n}.txt`);
  await all.pass();
  expect(all.there.size).toBe(30);
  return all;
}

describe('what goes', () => {
  it('is all that we copied, with the folders that we made, and then it is a draft that copies all of it again', async () => {
    const all = await copied();
    const told = await all.startsOver();
    expect(told).toMatchObject({ state: 'ended', counted: { goes: 30 }, removed: { goes: 30, places: 3 } });
    expect(told.because).toBeUndefined();
    expect([all.there.size, all.folders.size, all.ledger.rows.size]).toEqual([0, 0, 0]);
    expect(told.places).toBeUndefined();
    await all.pass();
    expect(all.there.size).toBe(30);
  });

  it('nothing goes, and nothing is sent that changes anything, before somebody confirmed it', async () => {
    const all = await copied();
    await all.press();
    await all.carryOut();
    expect(await all.told()).toMatchObject({ state: 'counted', counted: { goes: 30 } });
    expect(await all.carryOut()).toBe('waits_for_its_owner');
    expect(all.changes).toEqual([]);
    expect(all.asked.some((one) => one.startsWith('remove'))).toBe(false);
  });

  it('is counted and removed by one question, so the two numbers are one', async () => {
    const all = await copied();
    all.writes('Photos/3.txt', 'theirs now');
    all.old.delete('id:Photos/4.txt');
    all.state.guests.add('Photos/5.txt');
    const told = await all.startsOver();
    expect(told.counted?.goes).toBe(27);
    expect(told.removed?.goes).toBe(27);
    expect(staysOf(told, 'removed')).toEqual(staysOf(told));
    expect(staysOf(told)).toEqual({ changed_there: 1, only_copy: 1, guests: 1 });
    expect([...all.there.keys()].sort()).toEqual(['Photos/3.txt', 'Photos/4.txt', 'Photos/5.txt']);
    // With something in it, the folder stays, and the other ones went.
    expect([...all.folders]).toEqual(['Photos']);
  });
});

describe('what goes to a bin, and what is gone for good (0190 T10)', () => {
  it('is counted as the writer said it of each, so that somebody can read it before they confirm', async () => {
    const all = await copied();
    for (const path of ['Photos/1.txt', 'Photos/2.txt', 'Photos/3.txt']) all.state.forGood.add(path);
    // This one stays, so nothing is said of where it would go.
    all.writes('Photos/3.txt', 'theirs');
    const told = await all.startsOver();
    expect(told.counted?.kinds).toMatchObject([{ goes: 29, forGood: 2 }]);
    // Of what went nobody keeps it: the count told it.
    expect(told.removed?.kinds[0]).not.toHaveProperty('forGood');
  });

  it('is none where the new account has a bin for all of it, and that is a number as well', async () => {
    const all = await copied();
    await all.press();
    await all.carryOut();
    expect((await all.told())!.counted!.kinds).toMatchObject([{ goes: 30, forGood: 0 }]);
  });
});

describe('what was counted as a first copy once (ADR-0014)', () => {
  it('may be copied again without being counted: what went, and what somebody had thrown away there, over two starts', async () => {
    const all = await copied();
    const bytes = [...all.there.values()].reduce((sum, { text }) => sum + text.length, 0);
    all.there.delete('Photos/2.txt');
    expect((await all.startsOver()).removed).toMatchObject({ goes: 29, kinds: [{ alreadyGone: 1 }] });
    expect(await bytesToCopyAgain(all.of)).toEqual({ file: bytes });

    // All of it came back but for ten bytes, which are still owed when the next order takes it out again.
    await all.pass();
    expect(await copiedAgain(all.of, 'file', bytes - 10)).toBe(0);
    await all.startsOver();
    expect(await bytesToCopyAgain(all.of)).toEqual({ file: bytes + 10 });
  });

  it('is not lost where the next order gets no answer before anything of it went', async () => {
    const all = await copied();
    const bytes = [...all.there.values()].reduce((sum, { text }) => sum + text.length, 0);
    await all.startsOver();
    await all.pass();
    await all.press();
    await all.carryOut();
    await all.confirm();
    // It writes its own entry over the earlier one's, before any pass asked what there is to copy again.
    expect(await all.carryOut({ open: async () => Promise.reject(new Error('away')) })).toMatchObject({ ended: 'goes_on', because: 'no_answer' });
    expect(await bytesToCopyAgain(all.of)).toEqual({ file: bytes });
  });

  it('is nothing where nothing went, and it is kept that the migration started over only once something may go', async () => {
    const all = await copied();
    await all.press();
    await all.carryOut();
    expect(await all.cursors.get(TENANT, MAPPING, STARTED_OVER_KEY)).toBeUndefined();
    await all.confirm();
    await all.carryOut({}, Date.now() - 1);
    expect(await all.cursors.get(TENANT, MAPPING, STARTED_OVER_KEY)).toBeUndefined();
  });
});

describe('what stays', () => {
  it('what was there before us, also in a folder that we copied to', async () => {
    const all = startingOver();
    all.put('Photos/mine.txt');
    all.put('Photos/ours.txt');
    all.folders.add('Photos');
    all.writes('Photos/mine.txt', 'it was here');
    all.writes('Photos/never heard of.txt', 'and so was this');
    await all.pass();
    const told = await all.startsOver();
    expect(staysOf(told)).toEqual({ theirs: 1 });
    expect([...all.there.keys()].sort()).toEqual(['Photos/mine.txt', 'Photos/never heard of.txt']);
    expect([...all.folders]).toEqual(['Photos']);
  });

  it('the only copy left, by name', async () => {
    const all = await copied();
    all.old.delete('id:Photos/7.txt');
    const told = await all.startsOver();
    expect(told.counted?.kinds[0]?.stays).toEqual([{ why: 'only_copy', count: 1, names: ['Photos / 7.txt'] }]);
    expect([...all.there.keys()]).toEqual(['Photos/7.txt']);
    // From here on it is theirs: no row of ours says anything of it.
    expect(all.ledger.rows.size).toBe(0);
  });

  it('a file whose name another file has by now in the old account: by its number it is gone there', async () => {
    const all = await copied();
    all.old.delete('id:Photos/7.txt');
    all.old.set('id:another', { path: 'Photos/7.txt', text: 'another file' });
    expect(staysOf(await all.startsOver())).toEqual({ only_copy: 1 });
    expect(all.there.get('Photos/7.txt')?.text).toBe('Photos/7.txt');
  });

  it('and goes where the file only moved there, for it is there by its number', async () => {
    const all = await copied();
    all.old.get('id:Photos/7.txt')!.path = 'Elsewhere/7.txt';
    expect((await all.startsOver()).removed?.goes).toBe(30);
  });

  it('a file with no number on its row, at an account that gives one', async () => {
    const all = await copied();
    const row = (await all.row('Photos/1.txt'))!;
    const { sourceRef: _none, ...without } = row;
    for (const [key, one] of all.ledger.rows) if (one.naturalKeyHash === row.naturalKeyHash) all.ledger.rows.set(key, without);
    expect(staysOf(await all.startsOver())).toEqual({ cannot_tell: 1 });
  });

  it('what lies in a folder that could not be read, whatever was in it', async () => {
    const all = await copied();
    all.state.refuses.add('Photos');
    const told = await all.startsOver();
    expect(staysOf(told)).toEqual({ not_read: 15 });
    expect(all.there.size).toBe(15);
  });

  it('what lies at the top, where the top folder could not be read: nobody says that it is gone', async () => {
    const all = await copied();
    for (let n = 0; n < 15; n += 1) all.put(`${n}.txt`);
    await all.pass();
    all.state.refuses.add('');
    const told = await all.startsOver();
    expect([told.because, staysOf(told)]).toEqual([undefined, { not_read: 15 }]);
    expect([...all.there.keys()].every((path) => !path.includes('/'))).toBe(true);
  });

  it('and what was counted as staying stays, though it could go by the time of the removal', async () => {
    const all = await copied();
    all.state.refuses.add('Photos');
    const told = await all.startsOver(() => all.state.refuses.clear());
    expect(told.counted?.goes).toBe(15);
    expect(told.removed?.goes).toBe(15);
    expect([...all.there.keys()].every((path) => path.startsWith('Photos/'))).toBe(true);
  });

  it('a copy that another migration has as well, whatever its old account says', async () => {
    const all = await copied();
    const row = (await all.row('Photos/2.txt'))!;
    all.ledger.copiesOfOtherMigrations = async (_t, _m, _d, of) =>
      [of.targetId ?? []].flat().includes(row.targetId) && of.sameOldAccountToo ? [{ ...row, mappingId: 'another' as never, status: 'adopted', deletionReportedAt: '2027-01-01T00:00:00Z' }] : [];
    expect(staysOf(await all.startsOver())).toEqual({ another_migrations_too: 1 });
    expect([...all.there.keys()]).toEqual(['Photos/2.txt']);
  });

  it('and that is asked of many copies at once, and right before one goes by its key alone: to find an id, each row of the other migration is read', async () => {
    const all = await copied();
    const asked: string[] = [];
    const real = all.ledger.copiesOfOtherMigrations.bind(all.ledger);
    all.ledger.copiesOfOtherMigrations = async (...of) => {
      asked.push(of[3].targetId === undefined ? 'by a key' : `by ${[of[3].targetId].flat().length} ids`);
      return real(...of);
    };
    await all.startsOver();
    expect(asked).toEqual(['by 30 ids', 'by 30 ids', ...Array.from({ length: 30 }, () => 'by a key')]);
  });

  it('a copy of which no version was written down, and one of which the last try failed', async () => {
    const all = await copied();
    for (const [key, row] of all.ledger.rows) {
      const { targetVersion: _none, ...without } = row;
      if (row.naturalKey === 'Photos/1.txt') all.ledger.rows.set(key, without);
      if (row.naturalKey === 'Photos/2.txt') all.ledger.rows.set(key, { ...row, status: 'failed' });
    }
    expect(staysOf(await all.startsOver())).toEqual({ no_version: 2 });
  });

  it('what somebody changed between the look and the removal', async () => {
    const all = await copied();
    let once = true;
    all.state.before = (what, path) => {
      if (what === 'remove' && path === 'Photos/9.txt' && once) {
        once = false;
        all.writes(path, 'worked on a moment ago');
      }
    };
    const told = await all.startsOver();
    expect(staysOf(told, 'removed')).toEqual({ changed_there: 1 });
    expect(all.there.get('Photos/9.txt')?.text).toBe('worked on a moment ago');
  });

  it.each([
    [{ conflicted: true }, 'changed_there'],
    [{ noDraftAnyMore: true }, 'changed_there'],
    [{ keptForGuests: true }, 'guests'],
    [{ unversioned: true }, 'no_version'],
    [{ othersWouldGo: true }, 'others_go_too'],
    [{}, 'moved_there'],
  ] as const)('a copy that its writer leaves, for the reason that it says: %j', async (answer, why) => {
    for (const since of ['the count', 'the removal']) {
      const all = await copied();
      if (since === 'the count') all.state.leaves.set('Photos/9.txt', answer);
      const told = await all.startsOver(() => void all.state.leaves.set('Photos/9.txt', answer));
      expect([since, told.counted?.goes, staysOf(told, 'removed')]).toEqual([since, since === 'the count' ? 29 : 30, { [why]: 1 }]);
      expect([...all.there.keys()]).toEqual(['Photos/9.txt']);
    }
  });

  it('a copy that is gone already is no removal, and nothing that stays', async () => {
    const all = await copied();
    all.there.delete('Photos/9.txt');
    const told = await all.startsOver();
    expect(told.counted?.kinds[0]).toMatchObject({ goes: 29, alreadyGone: 1, stays: [] });
    expect(told.removed?.kinds[0]).toMatchObject({ goes: 29, alreadyGone: 1, stays: [] });
  });
});

describe('what was gone when it was counted, and is back by the time of the removal', () => {
  it('stays, for the number that was confirmed did not hold it, and somebody took it out of the bin on purpose', async () => {
    const all = await copied();
    const binned = all.there.get('Photos/9.txt')!;
    all.there.delete('Photos/9.txt');
    const told = await all.startsOver(() => void all.there.set('Photos/9.txt', binned));
    expect([told.counted!.goes, told.counted!.kinds[0]!.alreadyGone]).toEqual([29, 1]);
    expect(told.removed).toMatchObject({ goes: 29, kinds: [{ alreadyGone: 0, stays: [{ why: 'changed_there', count: 1, names: ['Photos / 9.txt'] }] }] });
    expect([...all.there.keys()]).toEqual(['Photos/9.txt']);
  });

  it('each of them, and none of the others, among some hundreds', async () => {
    const all = startingOver();
    for (let n = 0; n < 1100; n += 1) all.put(`Photos/${n}.txt`);
    await all.pass();
    // Some here and there, and a good part of them.
    const binned = [...all.there].filter((_, n) => n % 7 === 0 || n > 600);
    for (const [path] of binned) all.there.delete(path);
    const told = await all.startsOver(() => {
      for (const [path, file] of binned) all.there.set(path, file);
    });
    expect([told.counted!.goes, told.removed!.goes, all.there.size]).toEqual([1100 - binned.length, 1100 - binned.length, binned.length]);
    expect([...all.there.keys()].sort()).toEqual(binned.map(([path]) => path).sort());
  });

  it('and of an account that its owner emptied by hand a few signs are kept, however many were in it', async () => {
    const all = startingOver();
    for (let n = 0; n < 2000; n += 1) all.put(`Photos/${n}.txt`);
    await all.pass();
    const binned = [...all.there];
    all.there.clear();
    await all.press();
    await all.carryOut();
    expect((await all.told())!.counted).toMatchObject({ goes: 0, kinds: [{ alreadyGone: 2000 }] });
    expect((await all.cursors.get(TENANT, MAPPING, START_OVER_COUNTED_KEY))!.value.length).toBeLessThan(1000);
    await all.confirm();
    for (const [path, file] of binned.slice(0, 3)) all.there.set(path, file);
    await all.carryOut();
    expect([(await all.told())!.removed, all.there.size]).toMatchObject([{ goes: 0, kinds: [{ alreadyGone: 1997, stays: [{ count: 3 }] }] }, 3]);
  });
});

it('with everything gone already, a confirmed nought makes it a draft that copies it all again', async () => {
  const all = await copied();
  all.there.clear();
  const told = await all.startsOver();
  expect(told).toMatchObject({ state: 'ended', counted: { goes: 0 }, removed: { goes: 0, kinds: [{ alreadyGone: 30 }] } });
  expect(all.changes).toEqual([]);
  await all.pass();
  expect(all.there.size).toBe(30);
});

describe('an old account that is not itself', () => {
  it('has far less than we copied: nothing is counted, and nothing goes', async () => {
    const all = await copied();
    for (let n = 0; n < 7; n += 1) all.old.delete(`id:Photos/${n}.txt`);
    await all.press();
    await all.carryOut();
    expect(await all.told()).toMatchObject({ state: 'ended', because: 'old_account_has_less' });
    expect(all.changes).toEqual([]);
  });

  it('has it at the removal alone: nothing goes either', async () => {
    const all = await copied();
    const told = await all.startsOver(() => {
      for (const id of [...all.old.keys()]) if (id.startsWith('id:Photos')) all.old.delete(id);
    });
    expect(told).toMatchObject({ state: 'ended', because: 'old_account_has_less' });
    expect(all.changes).toEqual([]);
    expect(all.ledger.rows.size).toBe(30);
  });

  it('but what its owner said may stay is not missing', async () => {
    const all = await copied();
    for (let n = 0; n < 7; n += 1) {
      all.old.delete(`id:Photos/${n}.txt`);
      for (const [key, row] of all.ledger.rows) if (row.naturalKey === `Photos/${n}.txt`) all.ledger.rows.set(key, { ...row, deletionAcknowledgedAt: '2027-01-01T00:00:00Z' });
    }
    expect(staysOf(await all.startsOver())).toEqual({ only_copy: 7 });
  });

  it('refuses each folder: that is no answer, and after enough of them the order ends with nothing gone', async () => {
    const all = await copied();
    await all.press();
    for (const folder of ['', 'Photos', 'Work/2024']) all.state.refuses.add(folder);
    for (let n = 1; n < TRIES_OF_A_START_OVER; n += 1) expect(await all.carryOut()).toMatchObject({ ended: 'goes_on', because: 'no_answer' });
    await all.carryOut();
    expect(await all.told()).toMatchObject({ state: 'ended', because: 'no_answer' });
    expect(all.changes).toEqual([]);
  });
});

describe('how much is missing in the old account is measured against what was copied', () => {
  /** A hundred files, of which the old account lost some without anybody being asked about them. */
  const aHundred = async (gone: number) => {
    const all = startingOver();
    for (let n = 0; n < 100; n += 1) all.put(`Photos/${n}.txt`);
    await all.pass();
    loses(all, gone);
    return all;
  };
  type All = ReturnType<typeof startingOver>;
  const loses = (all: All, many: number) => {
    for (const id of [...all.old.keys()].slice(0, many)) all.old.delete(id);
  };
  /** Ordered, counted and confirmed, and stopped once so many went. */
  const stoppedAfter = async (all: All, many: number) => {
    await all.press();
    await all.carryOut();
    await all.confirm();
    const before = all.changes.length;
    all.state.before = async (what) => {
      if (what === 'remove' && all.changes.length === before + many - 1) await all.stop();
    };
    await all.carryOut();
    all.state.before = undefined;
    expect(all.changes.length - before).toBe(many);
  };
  const counted = async (all: All) => {
    await all.press();
    await all.carryOut();
    return (await all.told())!;
  };

  it('so a few that are gone do not end an order near its tail, where they are many of what is left', async () => {
    const all = await aHundred(0);
    await all.press();
    await all.carryOut();
    await all.confirm();
    loses(all, 5);
    vi.useFakeTimers({ toFake: ['Date'] });
    // A minute for each, and an hour for each run.
    all.state.before = (what) => void (what === 'remove' && vi.setSystemTime(Date.now() + 60_000));
    for (let runs = 0; runs < 10 && (await all.told())!.state === 'removing'; runs += 1) await all.carryOut({}, Date.now() + 3_600_000);
    expect([(await all.told())!.because, all.there.size]).toEqual([undefined, 5]);
  });

  it('and one that was stopped can be ordered once more, and after that again', async () => {
    const all = await aHundred(10);
    await stoppedAfter(all, 60);
    expect(await counted(all)).toMatchObject({ state: 'counted', counted: { goes: 30 } });
    await all.stop();
    await stoppedAfter(all, 20);
    expect(await counted(all)).toMatchObject({ state: 'counted', counted: { goes: 10 } });
  });

  it('but what came back since is on the books again, and is not counted twice', async () => {
    const all = await aHundred(0);
    await stoppedAfter(all, 60);
    await all.pass();
    expect(all.there.size).toBe(100);
    loses(all, 25);
    expect(await counted(all)).toMatchObject({ state: 'ended', because: 'old_account_has_less' });
  });

  it('nor is what an order took out that came to its end: that one left a draft', async () => {
    const all = await aHundred(0);
    await all.startsOver();
    await all.pass();
    loses(all, 25);
    expect(await counted(all)).toMatchObject({ state: 'ended', because: 'old_account_has_less' });
  });
});

describe('an old account that somebody empties while the copies go', () => {
  /** Each removal takes a minute, by the clock that the run goes by. */
  const eachTakesAMinute = (all: ReturnType<typeof startingOver>, and: (removed: number) => void = () => undefined) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let removed = 0;
    all.state.before = (what) => {
      if (what !== 'remove') return;
      vi.setSystemTime(Date.now() + 60_000);
      and((removed += 1));
    };
  };
  const copied = async (many: number) => {
    const all = startingOver();
    for (let n = 0; n < many; n += 1) all.put(`${n}.txt`);
    await all.pass();
    return all;
  };
  it('is read again after five minutes: what is gone there by then stays here', async () => {
    const all = await copied(18);
    eachTakesAMinute(all, (removed) => {
      if (removed === 2) all.old.clear();
    });
    const over = await all.startsOver();
    // Those of the first five minutes went by the first reading.
    expect([all.changes.length, all.there.size, over.removed!.kinds[0]!.stays]).toEqual([5, 13, [expect.objectContaining({ why: 'only_copy', count: 13 })]]);
  });

  it('and of more than a few, where far less is there than was counted, nothing more goes', async () => {
    const all = await copied(40);
    eachTakesAMinute(all, (removed) => {
      if (removed === 2) for (let n = 0; n < 20; n += 1) all.old.delete(`id:${n}.txt`);
    });
    expect((await all.startsOver()).because).toBe('old_account_has_less');
    expect(all.there.size).toBe(35);
  });

  it('a reading that took long holds for five times as long', async () => {
    const all = await copied(18);
    eachTakesAMinute(all);
    let readings = 0;
    const open = async () => ({
      target: all.target, close: async () => undefined,
      read: async (until: number, which?: { readonly alone?: string }) => {
        // To ask for the first one that went takes no time here.
        if (which?.alone === undefined) {
          readings += 1;
          vi.setSystemTime(Date.now() + 2 * 60_000);
        }
        return readTheOldAccount('file', all.passDeps, { until, ...which });
      },
    });
    await all.press();
    await all.carryOut({ open });
    await all.confirm();
    await all.carryOut({ open });
    expect((await all.told())!.because).toBeUndefined();
    // For the count, for the removal, and once more after ten minutes.
    expect([all.there.size, readings]).toEqual([0, 3]);
  });

  it('and any holds from when the books were gone through as well: they can have very many rows, and then that takes longer than five minutes', async () => {
    const all = await copied(30);
    await all.press();
    await all.carryOut();
    await all.confirm();
    vi.useFakeTimers({ toFake: ['Date'] });
    const rowsAfter = all.ledger.rowsAfter.bind(all.ledger);
    vi.spyOn(all.ledger, 'rowsAfter').mockImplementation(async (...asked) => {
      // Once through them is one page here and an empty one.
      vi.setSystemTime(Date.now() + 3 * 60_000);
      return rowsAfter(...asked);
    });
    const list = vi.spyOn(all.passDeps.source, 'listFolders');
    all.state.before = (what) => void (what === 'remove' && vi.setSystemTime(Date.now() + 10_000));
    await all.carryOut({}, Date.now() + 50 * 60_000);
    // Two readings, and the two questions about the first one that went.
    expect([all.there.size, list.mock.calls.length]).toEqual([0, 4]);
  });
});

describe('two runs of one order at once, as where an appliance was started twice', () => {
  it('each copy goes once, what is somebody else\'s stays, and after the next run it is a draft that copies all again', async () => {
    const all = await copied();
    all.writes('Photos/3.txt', 'theirs');
    all.old.delete('id:Photos/4.txt');
    await all.press();
    await Promise.all([all.carryOut(), all.carryOut()]);
    await all.confirm();
    await Promise.all([all.carryOut(), all.carryOut()]);
    expect([all.there.get('Photos/3.txt')?.text, all.there.has('Photos/4.txt'), new Set(all.changes).size === all.changes.length]).toEqual(['theirs', true, true]);
    // The one that finds the other's row gone ends the order, and then somebody orders it once more.
    if ((await all.told())!.because !== undefined) await all.startsOver();
    await all.pass();
    expect([...all.there.keys()].sort()).toEqual([...new Set([...[...all.old.values()].map(({ path }) => path), 'Photos/4.txt'])].sort());
  });
});

describe('an end that is an end', () => {
  it('a switch ends it, and undoing the switch does not bring it back', async () => {
    const all = await copied();
    await all.press();
    await all.carryOut();
    await all.confirm();
    let asked = 0;
    await all.carryOut({ beforeEverySwitch: async () => (asked += 1) < 12 });
    const told = await all.told();
    expect(told).toMatchObject({ state: 'ended', because: 'after_cutover' });
    const left = all.there.size;
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(30);
    expect(await all.carryOut()).toBeUndefined();
    expect(all.there.size).toBe(left);
  });

  it('Stop is heard between two, and what stayed is left with its row, so a start goes on from there', async () => {
    const all = await copied();
    await all.press();
    await all.carryOut();
    await all.confirm();
    all.state.before = async (what) => {
      if (what === 'remove' && all.changes.length === 9) await all.stop();
    };
    expect(await all.carryOut()).toMatchObject({ ended: 'by_hand', went: 10 });
    expect([all.there.size, all.ledger.rows.size]).toEqual([20, 20]);
    expect(await all.told()).toMatchObject({ state: 'ended', because: 'stopped_by_hand', removed: { goes: 10 } });
    all.state.before = undefined;
    await all.pass();
    expect(all.there.size).toBe(30);
  });

  it('a count that is lost is nothing that somebody confirmed', async () => {
    const all = await copied();
    const told = await all.startsOver(async () => {
      const confirm = all.confirm.bind(all);
      all.confirm = async () => {
        const order = await confirm();
        await all.cursors.set(TENANT, MAPPING, START_OVER_COUNTED_KEY, { value: '{' });
        return order;
      };
    });
    expect(told).toMatchObject({ state: 'ended', because: 'count_lost' });
    expect(all.changes).toEqual([]);
  });

  it('a permission that was taken back ends it, and a hold does not', async () => {
    const all = await copied();
    await all.press();
    expect(await all.carryOut({ whyItStops: async () => 'organisation_held' })).toMatchObject({ ended: 'goes_on' });
    expect((await all.told())?.state).toBe('counting');
    await all.carryOut({ whyItStops: async () => 'grant_withdrawn' });
    expect(await all.told()).toMatchObject({ state: 'ended', because: 'grant_withdrawn' });
  });

  it('a kind that somebody switched off since ends it before any account is asked, also while it waits for its owner', async () => {
    const all = await copied();
    await all.press();
    await all.carryOut();
    expect((await all.told())?.state).toBe('counted');
    expect(await all.carryOut({ whyItStops: async () => 'switched_off', open: () => Promise.reject(new Error('not enabled')) })).toMatchObject({ ended: 'stopped', because: 'switched_off' });
    expect(await all.told()).toMatchObject({ state: 'ended', because: 'switched_off' });
    expect(all.changes).toEqual([]);
  });
});

describe('a run that is cut off', () => {
  /** Killed at the n-th write of how far it is. */
  async function killedAt(all: Awaited<ReturnType<typeof copied>>, write: number) {
    const real = all.cursors.set.bind(all.cursors);
    let n = 0;
    const dies = vi.spyOn(all.cursors, 'set').mockImplementation(async (...args) => {
      if (args[2] === START_OVER_REMOVED_KEY && (n += 1) === write) throw new Error('killed');
      return real(...args);
    });
    await all.carryOut().catch(() => undefined);
    dies.mockRestore();
  }

  it.each(Array.from({ length: 12 }, (_, n) => [n + 1]))('at write %i: the next one goes on, and the number is right', async (write) => {
    const all = await copied();
    await all.press();
    await all.carryOut();
    await all.confirm();
    await killedAt(all, write);
    await all.carryOut();
    expect(await all.told()).toMatchObject({ state: 'ended', removed: { goes: 30 } });
    expect([all.there.size, all.ledger.rows.size]).toEqual([0, 0]);
  });

  it('right after the removal: the copy that is gone is the one that we removed', async () => {
    const all = await copied();
    await all.press();
    await all.carryOut();
    await all.confirm();
    const real = all.ledger.forgetCopy.bind(all.ledger);
    const forget = vi.spyOn(all.ledger, 'forgetCopy').mockImplementationOnce(real).mockImplementation(() => new Promise(() => undefined));
    void all.carryOut();
    await vi.waitFor(() => expect(forget).toHaveBeenCalledTimes(2));
    forget.mockRestore();
    expect([all.there.size, all.ledger.rows.size]).toEqual([28, 29]);
    // And the file goes from the old account too, before the next run. It went, and nobody is told that it stayed.
    all.old.delete(`id:${all.changes[1]!}`);
    await all.carryOut();
    expect(await all.told()).toMatchObject({ removed: { goes: 30, kinds: [{ alreadyGone: 0, stays: [] }] } });
  });

  it.each([[{ othersWouldGo: true }, 'others_go_too'], [{ keptForGuests: true }, 'guests']] as const)('right before it: a copy that its writer leaves by then is not the one that went: %j', async (answer, why) => {
    const all = await copied();
    await all.press();
    await all.carryOut();
    await all.confirm();
    let on = '';
    all.state.before = (what, path) => {
      if (what !== 'remove') return undefined;
      on = path;
      return new Promise(() => undefined);
    };
    void all.carryOut();
    await vi.waitFor(() => expect(on).not.toBe(''));
    all.state.before = undefined;
    all.state.leaves.set(on, answer);
    await all.carryOut();
    expect(staysOf(await all.told(), 'removed')).toEqual({ [why]: 1 });
    expect([...all.there.keys()]).toEqual([on]);
  });

  it('a removal that cannot be written down ends the run', async () => {
    const all = await copied();
    await all.press();
    await all.carryOut();
    await all.confirm();
    vi.spyOn(all.ledger, 'forgetCopy').mockRejectedValue(new Error('no write now'));
    vi.useFakeTimers();
    const run = all.carryOut();
    await vi.advanceTimersByTimeAsync(60_000);
    await run;
    expect(await all.told()).toMatchObject({ state: 'ended', because: 'not_written_down' });
    expect(all.changes).toHaveLength(1);
  });

  it('a count in two runs is the count of one', async () => {
    const all = await copied();
    all.writes('Photos/3.txt', 'theirs now');
    await all.press();
    expect(await all.carryOut({}, Date.now() - 1)).toMatchObject({ ended: 'goes_on' });
    await all.carryOut();
    expect((await all.told())?.counted?.goes).toBe(29);
  });
});

describe('a new account that gives no answer', () => {
  it('about one copy: that one stays, and the others go', async () => {
    const all = await copied();
    all.state.before = (_what, path) => {
      if (path === 'Photos/5.txt') throw new Error('502');
    };
    const told = await all.startsOver();
    expect(staysOf(told)).toEqual({ no_answer: 1 });
    expect([...all.there.keys()]).toEqual(['Photos/5.txt']);
  });

  it('about many in a row: this run ends, and the next one asks the same ones again', async () => {
    const all = await copied();
    await all.press();
    let n = 0;
    all.state.before = () => {
      if ((n += 1) <= SILENT_IN_A_ROW_STARTING_OVER + 5) throw new Error('502');
    };
    expect(await all.carryOut()).toMatchObject({ ended: 'goes_on', because: 'no_answer' });
    all.state.before = undefined;
    await all.carryOut();
    expect((await all.told())?.counted?.goes).toBe(30);
  });

  it('to a removal that it did carry out: that one went', async () => {
    const all = await copied();
    const real = all.target as unknown as { removeItem: (path: string, options: { onlyLook?: boolean }) => Promise<unknown> };
    const removeItem = real.removeItem;
    real.removeItem = async (path, options) => {
      const came = await removeItem(path, options);
      if (!options.onlyLook && path === 'Photos/5.txt') throw new Error('the line went');
      return came;
    };
    expect(await all.startsOver()).toMatchObject({ removed: { goes: 30, kinds: [{ stays: [] }] } });
  });
});

describe('the places', () => {
  /** It started over, with every folder from before anybody wrote that down. */
  async function asked() {
    const all = await copied();
    await all.nobodyWroteItDown();
    const { places } = await all.startsOver();
    return { all, places: places! };
  }

  it('that somebody ticked go at the next run, and the others stay', async () => {
    const { all, places } = await asked();
    expect(await all.carryOut()).toBeUndefined();
    await answerStartOverPlaces(all.of, places.filter(({ id }) => id !== 'Photos'), all.now());
    expect(await all.told()).toMatchObject({ state: 'removing', placesGoing: 2 });
    expect(await all.carryOut()).toMatchObject({ step: 'places', ended: 'done' });
    expect([...all.folders]).toEqual(['Photos']);
    expect(await all.told()).toMatchObject({ state: 'ended', removed: { goes: 30, places: 2 } });
    expect((await all.told())?.places).toBeUndefined();
    expect(await all.carryOut()).toBeUndefined();
  });

  it('with something in it by then, one that was ticked stays', async () => {
    const { all, places } = await asked();
    await answerStartOverPlaces(all.of, places, all.now());
    all.writes('Photos/new.txt', 'put there just now');
    await all.carryOut();
    expect([...all.folders]).toEqual(['Photos']);
    expect(all.there.get('Photos/new.txt')?.text).toBe('put there just now');
  });

  it('no place goes after a switch, nor after Stop, and neither comes back', async () => {
    for (const end of ['switch', 'stop'] as const) {
      const { all, places } = await asked();
      await answerStartOverPlaces(all.of, places, all.now());
      if (end === 'stop') await all.stop();
      await all.carryOut({ beforeEverySwitch: async () => end !== 'switch' });
      expect(await all.told()).toMatchObject({ state: 'ended', because: end === 'switch' ? 'after_cutover' : 'stopped_by_hand' });
      expect(await all.carryOut()).toBeUndefined();
      expect(all.folders.size).toBe(3);
    }
  });

  it('a new account that gives no answer ends the asking, and what was removed before is told as it was', async () => {
    const { all, places } = await asked();
    await answerStartOverPlaces(all.of, places, all.now());
    const open = async () => { throw new Error('502'); };
    for (let n = 0; n < TRIES_OF_A_START_OVER; n += 1) await all.carryOut({ open });
    expect(await all.told()).toMatchObject({ state: 'ended', removed: { goes: 30 } });
    expect(await all.carryOut()).toBeUndefined();
  });

  it('one that we made is asked about with the one in it that nobody wrote down', async () => {
    const all = await copied();
    await all.ledger.forgetPlaceMade(TENANT, MAPPING, 'file', 'Work/2024');
    const told = await all.startsOver();
    expect(told.removed?.places).toBe(1);
    expect(told.places?.map(({ id }) => id)).toEqual(['Work/2024', 'Work']);
  });
  it('with a folder in it that is not empty, one is not asked about', async () => {
    const all = await copied();
    await all.nobodyWroteItDown();
    all.writes('Work/2024/theirs.txt', 'x');
    expect((await all.startsOver()).places?.map(({ id }) => id)).toEqual(['Photos']);
  });

  it('that nobody wrote down who made are asked about while they are empty, the folder around them too', async () => {
    const all = await copied();
    await all.nobodyWroteItDown();
    all.folders.add('Left alone');
    const told = await all.startsOver();
    expect(told.removed?.places).toBe(0);
    expect(told.places?.map(({ id }) => id).sort()).toEqual(['Photos', 'Work', 'Work/2024']);
    expect(all.folders.size).toBe(4);
  });

  it('one that we found is never ours to remove, and is asked about only when empty', async () => {
    const all = startingOver();
    all.folders.add('Photos');
    all.put('Photos/a.txt');
    await all.pass();
    const told = await all.startsOver();
    expect(told.places).toEqual([{ domain: 'file', id: 'Photos', name: 'Photos' }]);
    expect([...all.folders]).toEqual(['Photos']);
  });
});

it('a row that was removed on a press stays known as one, and is not copied again', async () => {
  const all = await copied();
  for (const [key, row] of all.ledger.rows) {
    if (row.naturalKey === 'Photos/8.txt') all.ledger.rows.set(key, { ...row, status: 'tombstoned', deletionAppliedAt: '2027-01-01T00:00:00Z', deletionReportedAt: '2027-01-01T00:00:00Z', deletionAcknowledgedAt: '2027-01-01T00:00:00Z' });
  }
  all.there.delete('Photos/8.txt');
  await all.startsOver();
  expect([...all.ledger.rows.values()].map(({ naturalKeyHash }) => naturalKeyHash)).toEqual([fileNaturalKeyHash('Photos/8.txt')]);
  await all.pass();
  expect(all.there.has('Photos/8.txt')).toBe(false);
  expect(all.there.size).toBe(29);
});
