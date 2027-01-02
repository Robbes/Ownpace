// Copyright 2027 The Ownpace authors (Apache-2.0)
/**
 * WHAT ITS OWNER DID WITH A COPY WAS DONE TO THAT FILE, AND NOT TO ITS NAME (0058 T30; 2027-01-02).
 *
 * Somebody throws the copy of *report.pdf* away in the new account, by hand. In the old one they throw *report.pdf* away too, and make a
 * new one a month later. We found nothing to write over, took that for their wish, and wrote *copied* in our books. The new report was
 * nowhere, and only the check before the switch said *Missing*. Since T26 a new file under the name of one that was removed on a press
 * is copied, by the number that its provider gives it. So is this one now. And where they had worked on the copy, the new file is told
 * as *Name taken*, and no longer as *Yours already*.
 *
 * And a file whose copy stands under another name, which a switch that was undone leaves behind, has its copy written over no more by
 * the file that got its name.
 *
 * Over the real tables, with the real WebDAV writer, and an old account that numbers its files.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmationStore, PgCursorStore, PgLedger } from '@openmig/ledger';
import { clean, down, inDb, migration, newAccount, oldAccount, ONE, TENANT, up } from './__testing__/accounts-with-files.ts';

const LATER = '2026-05-02T09:00:00.000Z';
const MARCH = 'the report of March';
const APRIL = 'the report of April, which is another one';
const THEIRS = 'the report of March, worked on in the new account';

beforeAll(up, 120_000);
afterAll(down);
beforeEach(async () => {
  vi.restoreAllMocks();
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  await clean();
});

const passes = async (one: ReturnType<typeof migration>, many: number, phase?: 'after the switch') => {
  for (let n = 0; n < many; n += 1) await one.pass(phase);
};
/** What the confirmed list says of each name, before anything is read back. */
const said = async () =>
  Object.fromEntries((await inDb((db) => new ConfirmationStore(db).rowsFor({ tenantId: TENANT, mappingId: ONE }))).map(({ naturalKey, state }) => [naturalKey, state]));
const failures = () => inDb((db) => new PgLedger(db).listFailures(TENANT, ONE, 'file'));
const moved = async () => (await inDb((db) => new PgLedger(db).listMoves(TENANT, ONE, 'file'))).filter(({ acknowledgedAt }) => acknowledgedAt === undefined);
const deleted = async () => (await inDb((db) => new PgLedger(db).listDeletions(TENANT, ONE, 'file'))).filter(({ confirmed }) => confirmed);

describe.each([
  ['lists all its files on every pass', 'all'],
  ['tells only what changed', 'what changed'],
] as const)('where the old account %s', (_which, tells) => {
  async function copied() {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('report.pdf', MARCH);
    from.put('notes.txt', 'notes');
    const one = migration(from, to);
    await passes(one, 2);
    return { from, to, one };
  }

  it.each(['thrown away as well', 'put in another folder'] as const)('the copy was thrown away by hand: another file under its name is copied (the first one was %s)', async (what) => {
    const { from, to, one } = await copied();
    to.files.delete('report.pdf');
    if (what === 'thrown away as well') from.throwAway('report.pdf');
    else from.rename('report.pdf', 'March/report.pdf');
    from.put('report.pdf', APRIL, LATER);
    await one.pass();
    expect(to.says('report.pdf')).toBe(APRIL);
    await passes(one, 2);
    expect([to.says('report.pdf'), await failures(), await deleted()]).toEqual([APRIL, [], []]);
    if (what === 'put in another folder') expect(to.says('March/report.pdf')).toBe(MARCH);
    expect(await one.check()).toMatchObject({ files: { missingOnTarget: 0, checksumMismatches: 0 } });
    // And it is a file like any other from there on.
    from.put('report.pdf', `${APRIL}, and more`, '2026-05-03T09:00:00.000Z');
    await passes(one, 2);
    expect(to.says('report.pdf')).toBe(`${APRIL}, and more`);
  });

  // The first one was gone for some passes, and told as thrown away in the old account, before another one had its name.
  it('a first file that was told as gone before the new one came is on no list after that', async () => {
    const { from, to, one } = await copied();
    from.throwAway('report.pdf');
    await passes(one, 3);
    expect(await deleted()).toHaveLength(1);
    to.files.delete('report.pdf');
    from.put('report.pdf', APRIL, LATER);
    await passes(one, 3);
    expect([to.says('report.pdf'), await deleted(), await moved(), await failures(), await said()]).toEqual([APRIL, [], [], [], { 'notes.txt': 'unchecked', 'report.pdf': 'unchecked' }]);
  });

  it('the very same file, changed, is not made again: they threw its copy away', async () => {
    const { from, to, one } = await copied();
    to.files.delete('report.pdf');
    from.put('report.pdf', 'the report of March, second version', LATER);
    await passes(one, 3);
    expect(to.says('report.pdf')).toBeUndefined();
  });

  it('the copy was worked on: theirs stays, and the new file is told as Name taken, until that name is free', async () => {
    const { from, to, one } = await copied();
    to.put('report.pdf', THEIRS);
    from.throwAway('report.pdf');
    from.put('report.pdf', APRIL, LATER);
    await passes(one, 2);
    expect([to.says('report.pdf'), await said()]).toEqual([THEIRS, { 'notes.txt': 'unchecked', 'report.pdf': 'name-taken' }]);
    to.rename('report.pdf', 'our report of March.pdf');
    from.put('report.pdf', APRIL, '2026-05-03T09:00:00.000Z');
    await passes(one, 2);
    expect([to.says('report.pdf'), to.says('our report of March.pdf')]).toEqual([APRIL, THEIRS]);
  });

  // The old copy of a file that moved, which they threw away themselves. Its line stayed on *Moved*, for a press that could only be refused,
  // and the check missed it.
  it.each(['thrown away', 'given another name'] as const)('after the switch a new file where the old copy of a moved one was (%s): it is copied, and nobody is asked about the old copy', async (how) => {
    const { from, to, one } = await copied();
    from.rename('report.pdf', 'March/report.pdf');
    await passes(one, 2);
    expect(await moved()).toHaveLength(1);
    if (how === 'thrown away') to.files.delete('report.pdf');
    else to.rename('report.pdf', 'our report of March.pdf');
    await one.pass('after the switch');
    from.put('report.pdf', APRIL, LATER);
    await passes(one, 2, 'after the switch');
    for (const phase of ['after the switch', 'before the switch'] as const) {
      await passes(one, 2, phase === 'after the switch' ? phase : undefined);
      expect([to.says('report.pdf'), to.says('March/report.pdf'), await moved(), await deleted(), await failures()], phase).toEqual([APRIL, MARCH, [], [], []]);
      expect(await said(), phase).toEqual({ 'notes.txt': 'unchecked', 'March/report.pdf': 'unchecked', 'report.pdf': 'unchecked' });
      expect(await one.check(), phase).toMatchObject({ files: { missingOnTarget: 0, checksumMismatches: 0 } });
    }
    // And back under its first name it has a copy there again, as any file that only moved.
    from.throwAway('report.pdf');
    from.rename('March/report.pdf', 'report.pdf');
    await passes(one, 2);
    expect(to.says('report.pdf')).toBe(MARCH);
  });

  // Theirs all along, or a copy of ours that they had worked on before the first file changed: the next file of that name was *Yours already*.
  it.each([
    ['theirs from the beginning', 'before the new one came'],
    ['theirs from the beginning', 'after that'],
    ['a copy that they worked on', 'before the new one came'],
    ['a copy that they worked on', 'after that'],
  ] as const)('%s, and thrown away %s: another file under that name is copied', async (whose, when) => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('report.pdf', MARCH);
    if (whose === 'theirs from the beginning') to.put('report.pdf', MARCH, new Date('2026-04-01T09:00:00.000Z'));
    const one = migration(from, to);
    await passes(one, 2);
    if (whose === 'a copy that they worked on') {
      to.put('report.pdf', THEIRS);
      from.put('report.pdf', 'the report of March, second version', LATER);
      await passes(one, 2);
      expect([to.says('report.pdf'), await said()]).toEqual([THEIRS, { 'report.pdf': 'yours' }]);
    }
    if (when === 'before the new one came') to.files.delete('report.pdf');
    from.throwAway('report.pdf');
    from.put('report.pdf', APRIL, '2026-05-03T09:00:00.000Z');
    await passes(one, 2);
    if (when === 'after that') {
      expect((await said())['report.pdf']).toBe('name-taken');
      to.files.delete('report.pdf');
      await passes(one, 2);
    }
    expect([to.says('report.pdf'), (await said())['report.pdf']]).toEqual([APRIL, 'unchecked']);
  });

  // The row said *Yours already* of it, with nothing there. And the folder was read from its beginning on every pass.
  it('where it has to wait, for first copies are held, it waits as any new file does, and comes over later', async () => {
    const { from, to, one } = await copied();
    to.files.delete('report.pdf');
    from.throwAway('report.pdf');
    from.put('report.pdf', APRIL, LATER);
    for (let n = 0; n < 3; n += 1) expect(await one.pass('before the switch', { firstCopyAllowed: () => false })).toMatchObject({ heldAtCeiling: 1, created: 0 });
    expect([to.says('report.pdf'), await said()]).toEqual([undefined, { 'notes.txt': 'unchecked' }]);
    expect(from.readInFull.filter((folder) => folder === '')).toHaveLength(1);
    await passes(one, 2);
    expect(to.says('report.pdf')).toBe(APRIL);
  });

  // It lost the one sign that the copy was theirs to throw away. *Name taken* was said of their own version, and the file came back.
  it.each([
    ['worked on, and thrown away later', 'the other one is there too'],
    ['thrown away', 'the other one is there too'],
    ['thrown away', 'the other one waited, for first copies are held'],
  ] as const)('the first file is back under its name (its copy: %s; %s): it is not made again', async (how, other) => {
    const { from, to, one } = await copied();
    const first = from.files.get('report.pdf')!;
    if (how === 'thrown away') to.files.delete('report.pdf');
    else to.put('report.pdf', THEIRS);
    from.throwAway('report.pdf');
    from.put('report.pdf', APRIL, LATER);
    const held = other === 'the other one is there too' ? {} : { firstCopyAllowed: () => false };
    for (let n = 0; n < 2; n += 1) await one.pass('before the switch', held);
    from.throwAway('report.pdf');
    from.files.set('report.pdf', { ...first, change: 1000 });
    await passes(one, 2);
    // What stands there by now is theirs, or the copy of the other one that went.
    if (how !== 'thrown away') expect((await said())['report.pdf']).not.toBe('unchecked');
    to.files.delete('report.pdf');
    await passes(one, 3);
    expect([to.says('report.pdf'), await failures()]).toEqual([undefined, []]);
  });

  // What they did was done under that name. After the switch a file that is back under another one is as new as it was.
  it.each(['worked on', 'theirs from the beginning', 'thrown away'] as const)('after the switch the first file is back under another name (its copy: %s): it is copied there', async (how) => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('report.pdf', MARCH);
    from.put('notes.txt', 'notes');
    if (how === 'theirs from the beginning') to.put('report.pdf', MARCH, new Date('2026-04-01T09:00:00.000Z'));
    const one = migration(from, to);
    await passes(one, 2);
    const first = from.files.get('report.pdf')!;
    if (how === 'worked on') to.put('report.pdf', THEIRS);
    if (how === 'thrown away') to.files.delete('report.pdf');
    from.throwAway('report.pdf');
    from.put('report.pdf', APRIL, LATER);
    await passes(one, 2);
    await one.pass('after the switch');
    from.files.set('March/report.pdf', { ...first, change: 1000 });
    from.put('March/report.pdf', `${MARCH}, second version`, LATER);
    await passes(one, 2, 'after the switch');
    expect([to.says('March/report.pdf'), await failures()]).toEqual([`${MARCH}, second version`, []]);
  });

  // It only moved, so it has a copy of its own, and is not kept away from its first name for what they did with the old one.
  it('the old copy of a moved file was thrown away, another file had its name, and the first one is back there, changed: it is copied', async () => {
    const { from, to, one } = await copied();
    from.rename('report.pdf', 'March/report.pdf');
    await passes(one, 2);
    to.files.delete('report.pdf');
    from.put('report.pdf', APRIL, LATER);
    await passes(one, 2);
    expect(to.says('report.pdf')).toBe(APRIL);
    from.throwAway('report.pdf');
    from.rename('March/report.pdf', 'report.pdf');
    from.put('report.pdf', `${MARCH}, second version`, '2026-05-03T09:00:00.000Z');
    await passes(one, 2);
    expect(to.says('report.pdf')).toBe(`${MARCH}, second version`);
    expect((await one.check()).files).toMatchObject({ missingOnTarget: 0, checksumMismatches: 0 });
  });

  // Asking what stands there was done outside the file's own try, and ended the pass for every folder after that one.
  it.each([500, 403])('a folder that does not say what is in it (%s) keeps no other folder waiting', async (status) => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('Work/plan.txt', 'the plan');
    from.put('Zoo/animals.txt', 'animals');
    const one = migration(from, to);
    await passes(one, 2);
    from.throwAway('Work/plan.txt');
    from.put('Work/plan.txt', 'another plan', LATER);
    from.put('Zoo/more animals.txt', 'more animals', LATER);
    from.put('Later/holiday.txt', 'a holiday', LATER);
    to.instead.answer = (method, path) => (method === 'PROPFIND' && (path === 'Work' || path.startsWith('Work/')) ? status : undefined);
    await passes(one, 2);
    expect([to.says('Zoo/more animals.txt'), to.says('Later/holiday.txt')]).toEqual(['more animals', 'a holiday']);
    delete to.instead.answer;
    await passes(one, 2);
    expect(to.says('Work/plan.txt')).toBe('another plan');
  }, 60_000);

  it('after the switch a file that has a copy gets no second one where a name that was taken is free again', async () => {
    const { from, to, one } = await copied();
    from.put('other.pdf', 'the other one');
    to.put('report.pdf', THEIRS);
    from.throwAway('report.pdf');
    from.put('report.pdf', APRIL, LATER);
    await passes(one, 2);
    await one.pass('after the switch');
    from.throwAway('report.pdf');
    from.rename('other.pdf', 'report.pdf');
    await one.pass('after the switch');
    to.rename('report.pdf', 'our report of March.pdf');
    await passes(one, 3, 'after the switch');
    expect([to.says('report.pdf'), to.says('other.pdf'), to.says('our report of March.pdf')]).toEqual([undefined, 'the other one', THEIRS]);
  });

  // For a day it waited for the end of the pass in every migration. In the first weeks of a large account no pass has one.
  it('where every pass is cut off, a file in the place of another one is written in its turn', async () => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    for (const folder of ['A', 'B']) from.folders.add(folder);
    from.put('A/plan.txt', 'the plan');
    for (let n = 0; n < 30; n += 1) from.put(`B/${n}.txt`, `file ${n}`);
    const one = migration(from, to);
    await passes(one, 2);
    from.throwAway('A/plan.txt');
    from.put('A/plan.txt', 'another plan', LATER);
    for (let n = 0; n < 30; n += 1) from.put(`B/${n}.txt`, `file ${n}, changed`, LATER);
    const before = from.fetched.length;
    await one.pass('before the switch', { concurrency: 1, deadline: 1000, now: () => (from.fetched.length - before >= 4 ? 2000 : 0) });
    expect([to.says('A/plan.txt'), to.says('B/29.txt')]).toEqual(['another plan', 'file 29']);
  });

  // The copy of *plan.txt* was written over by the file that got the name it had after the switch.
  it.each([
    ['in one pass', 1],
    ['with a pass in between', 1],
    ['in one pass', 5],
    ['in one pass, after everything was read again', 5],
  ] as const)('a switch that was undone: a file that is back under its name keeps its copy (%s, %i after that)', async (when, many) => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('plan.txt', 'the plan');
    from.put('Work/notes.txt', 'notes');
    const one = migration(from, to);
    await passes(one, 2);
    from.rename('plan.txt', 'Work/plan.txt');
    await passes(one, 2, 'after the switch');
    await passes(one, many);
    // *Try again* has the whole account read from its beginning.
    if (when.endsWith('read again')) await inDb((db) => new PgCursorStore(db).startOver(TENANT, ONE));
    from.rename('Work/plan.txt', 'plan.txt');
    if (when === 'with a pass in between') await one.pass();
    from.put('Work/plan.txt', 'something new', LATER);
    await passes(one, 3);
    expect([to.says('plan.txt'), to.says('Work/plan.txt'), await failures()]).toEqual(['the plan', 'something new', []]);
    expect(await one.row('plan.txt')).toMatchObject({ targetId: 'plan.txt' });
    expect(await one.row('Work/plan.txt')).toMatchObject({ targetId: 'Work/plan.txt' });
  });

  it('the same where the folder that the new one is in gives no answer in that pass: nothing is written over', async () => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('B/plan.txt', 'the plan');
    from.put('A/notes.txt', 'notes');
    const one = migration(from, to);
    await passes(one, 2);
    from.rename('B/plan.txt', 'A/plan.txt');
    await passes(one, 2, 'after the switch');
    await one.pass();
    from.rename('A/plan.txt', 'B/plan.txt');
    from.put('A/plan.txt', 'something new', LATER);
    to.instead.answer = (method, path) => (method === 'PROPFIND' && (path === 'A' || path.startsWith('A/')) ? 403 : undefined);
    await one.pass();
    delete to.instead.answer;
    await passes(one, 2);
    expect([to.says('B/plan.txt'), to.says('A/plan.txt')]).toEqual(['the plan', 'something new']);
  });

  // And where the new one stood on the list, for the old copy had its name (T29), that line kept the first one from its own copy.
  it.each(['they change places', 'the new one goes elsewhere'] as const)('the same with a new file that was told in between: both are there (%s)', async (what) => {
    const [from, to] = [oldAccount({ numbers: true, tells }), newAccount()];
    from.put('plan.txt', 'the plan');
    from.put('Work/notes.txt', 'notes');
    const one = migration(from, to);
    await passes(one, 2);
    from.rename('plan.txt', 'Work/plan.txt');
    from.put('plan.txt', 'something new', LATER);
    await passes(one, 2, 'after the switch');
    expect(await failures()).toHaveLength(1);
    await one.pass();
    from.rename('plan.txt', 'aside.txt');
    from.rename('Work/plan.txt', 'plan.txt');
    const goes = what === 'they change places' ? 'Work/plan.txt' : 'another plan.txt';
    from.rename('aside.txt', goes);
    await passes(one, 3);
    expect([to.says('plan.txt'), to.says(goes), await failures()]).toEqual(['the plan', 'something new', []]);
  });
});
