// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A TAKEN NAME, AS THE TWO ACCOUNTS CHANGE (0058 T23; 2027-01-01).
 *
 * `another-file-has-its-name.unit.test.ts` holds what is said of a file whose name another one has. Somebody reads that days
 * later, and the two accounts go on. They put the file there by hand, give one of the two another name, throw one away, or
 * switch. A server is busy for one question, a worker stops halfway, the release before this one has been there. Each of these
 * was said wrongly by the first version, was asked about for ever, or cost somebody the word on another file. All of them
 * were found by a second reading.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyRelocation, createRealVerificationDeps, runVerification } from '@openmig/core';
import { createLedgerVerificationReader, PgLedger, readFirstCopyCounts } from '@openmig/ledger';
import { bodyOfBytes, fileContentHash, fileNaturalKeyHash, naturalKeyHash } from '@openmig/shared';
import { bytes, clean, down, inDb, migration, newAccount, oldAccount, ONE, OURS, q, SPRING, TENANT, THEIRS, up } from './__testing__/accounts-with-files.ts';

/** As the release before this one wrote its rows: the id alone. */
const asBefore = () => q(`UPDATE item SET target_ref = jsonb_build_object('id', target_ref->>'id') WHERE tenant_id = $1`, [TENANT]);

beforeAll(up, 120_000);
afterAll(down);
beforeEach(async () => {
  vi.restoreAllMocks();
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  await clean();
});

describe('a file that is in the new account, whole, and is still called taken', () => {
  it.each(['all', 'what changed'] as const)('its owner put it there by hand, as the report asks (%s)', async (tells) => {
    const [from, to] = [oldAccount({ tells }), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    expect(await one.list()).toMatchObject({ 'cv.pdf': 'name-taken' });
    // "Take what is still needed from the old account by hand": they do, with its date.
    to.put('cv.pdf', OURS, new Date(SPRING));
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(to.says('cv.pdf')).toBe(OURS);
    expect((await one.report()).notCopied).toBeUndefined();
    expect(await one.list()).toMatchObject({ 'cv.pdf': 'yours' });
  });

  it('the worker stopped right after our copy was stored', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    to.rename('cv.pdf', 'mine.pdf');
    // Killed between the answer of the server and the row: nothing of it is written down.
    const died = new Error('killed');
    vi.spyOn(PgLedger.prototype, 'recordUpdate').mockRejectedValue(died);
    vi.spyOn(PgLedger.prototype, 'recordFailure').mockRejectedValue(died);
    await expect(one.pass()).rejects.toThrow();
    vi.restoreAllMocks();
    for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
    expect(to.says('cv.pdf')).toBe(OURS);
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(await one.list()).not.toMatchObject({ 'cv.pdf': 'name-taken' });
  });

  it.each([
    ['one whose files have numbers', { numbers: true }],
    ['one whose files have none', {}],
    ['one that says what changed, and not what it holds', { numbers: true, tells: 'what changed', keys: false }],
  ] as const)('after the switch it got another name in the old account, %s, and was copied under that', async (_which, kind) => {
    const [from, to] = [oldAccount(kind), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    from.rename('cv.pdf', 'my cv.pdf');
    for (let passes = 0; passes < 3; passes += 1) await one.pass('after the switch');
    expect(to.says('my cv.pdf')).toBe(OURS);
    expect((await one.report()).notCopied).toBeUndefined();
  });
});

describe('a file that is not in the new account, and nothing says so', () => {
  it('the one question that tells the two apart was not answered, once', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('budget.xls', 'rent 900');
    to.put('budget.xls', 'rent 950');
    let once = true;
    to.instead.answer = (method) => (method === 'GET' && once ? ((once = false), 503) : undefined);
    const one = migration(from, to);
    await one.pass();
    expect(await one.list(), 'asked once more after a moment').toEqual({ 'budget.xls': 'name-taken' });
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(to.says('budget.xls')).toBe('rent 950');
    expect(await one.list()).toEqual({ 'budget.xls': 'name-taken' });
  });

  // Busy, or the password was taken back just then. Neither says anything of this file.
  it.each([503, 401])('the new account did not hand over what stands there, for a whole pass (HTTP %i)', async (status) => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('budget.xls', 'rent 900');
    to.put('budget.xls', 'rent 950');
    to.instead.answer = (method) => (method === 'GET' ? status : undefined);
    const one = migration(from, to);
    // No failure: it is adopted, as it always was. Nobody has looked yet, so the next pass does.
    expect(await one.pass()).toMatchObject({ failed: 0, adopted: 1 });
    delete to.instead.answer;
    await one.pass();
    expect(to.says('budget.xls')).toBe('rent 950');
    expect(await one.list()).toEqual({ 'budget.xls': 'name-taken' });
  });

  it('thrown away in the old account, and put back there', async () => {
    const [from, to] = [oldAccount({ bin: false }), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    // As out of a bin: the very same file, with the version that it had.
    const kept = from.files.get('cv.pdf')!;
    from.throwAway('cv.pdf');
    await one.pass();
    expect((await one.report()).notCopied).toBeUndefined();
    from.files.set('cv.pdf', kept);
    await one.pass();
    expect(to.says('cv.pdf')).toBe(THEIRS);
    expect(await one.list()).toMatchObject({ 'cv.pdf': 'name-taken' });
    to.rename('cv.pdf', 'mine.pdf');
    for (let passes = 0; passes < 2; passes += 1) await one.pass();
    expect(to.says('cv.pdf')).toBe(OURS);
  });

  it('found there by the release before this one', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    // As the release before this one wrote the row: the id alone.
    await q(`UPDATE item SET target_ref = '{"id": "cv.pdf"}'::jsonb WHERE tenant_id = $1`, [TENANT]);
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(await one.list()).toEqual({ 'cv.pdf': 'name-taken' });
  });
});

describe('the check before the switch', () => {
  it('tells of the names also where every one of them is taken', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    const said = await one.check();
    expect(said.files).toMatchObject({ namesTaken: 1 });
    expect(said).toMatchObject({ overallStatus: 'WARN', canProceedToCutover: true });
  });
});

describe('a file that is not in the new account, told where the server is busy', () => {
  it('another file came there while this one was on its way, and the server was busy for one question', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    let [came, asked] = [false, 0];
    to.instead.answer = (method, path, o) => {
      if (method === 'PUT' && !came) {
        came = true;
        to.put('cv.pdf', THEIRS);
      }
      // The first look at what stands there is a question of its own, asked once.
      if (method === 'PROPFIND' && path === 'cv.pdf' && String(o.body ?? '').includes('getcontentlength')) return (asked += 1) === 1 ? 503 : undefined;
      return undefined;
    };
    const one = migration(from, to);
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(to.says('cv.pdf')).toBe(THEIRS);
    expect(await one.list()).toEqual({ 'cv.pdf': 'name-taken' });
  });

  it('the check before the switch tells it also where mail is well and every file has its name taken', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    const key = naturalKeyHash('<a@b>');
    await inDb((db) =>
      new PgLedger(db).recordIfAbsent({ tenantId: TENANT, mappingId: ONE, itemType: 'email', naturalKeyHash: key, naturalKey: '<a@b>', contentHash: 'aa', targetId: '1', createdAt: '', sizeBytes: 1, status: 'copied', collection: 'INBOX' } as never),
    );
    const mail = { async *listEntries() { yield { naturalKey: '<a@b>', targetId: '1', mailboxId: 'INBOX' }; }, async contentHashFor() { return 'aa'; } };
    const said = await inDb((db) =>
      runVerification(
        createRealVerificationDeps({
          tenantId: TENANT, mappingId: ONE, config: { checksumSamplePercentage: 0.05, minSampleSize: 10, maxSampleSize: 1000, requiredMatchPercentage: 0.99, maxDiscrepancyPercentage: 0.01, verifyMail: true, verifyCalendar: false, verifyContacts: false, verifyFiles: true, verifyTasks: false },
          verificationReader: createLedgerVerificationReader({ db }), targetReindexers: { mail: mail as never, files: one.writer(new PgLedger(db)) },
        }),
      ),
    );
    expect(said.mail).toMatchObject({ status: 'PASS' });
    expect(said.overallStatus).toBe('WARN');
    expect(said.files!.issues.map(({ id }) => id)).toContain('NAME_TAKEN_files');
  });

  it('the mail of the first copy counts it among what was not copied', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    to.put('cv.pdf', THEIRS);
    await migration(from, to).pass();
    expect(await inDb((db) => readFirstCopyCounts(db, TENANT, ONE))).toEqual({ file: { arrived: 1, leftAsIs: 0, notCopied: 1 } });
  });
});

describe('a file that its owner threw away in the new account', () => {
  it('after the switch, their own edit of our copy: the old version does not come back in its place', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('letter.txt', 'dear');
    const one = migration(from, to);
    await one.pass();
    to.put('letter.txt', 'dear you, as I wrote it here');
    from.put('letter.txt', 'dear Noor');
    for (let passes = 0; passes < 2; passes += 1) await one.pass();
    for (let passes = 0; passes < 2; passes += 1) await one.pass('after the switch');
    to.files.delete('letter.txt');
    for (let passes = 0; passes < 2; passes += 1) await one.pass('after the switch');
    expect(to.says('letter.txt')).toBeUndefined();
  });
});

describe('the fingerprint of a large file (0058 T24)', () => {
  it('is on its row also where the answer to the write was lost, and the file had landed', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    const source = from.source.bind(from);
    from.source = (() => {
      const made = source();
      return { ...made, async fetch(item: { path: string }) { return { body: bodyOfBytes(from.files.get(item.path)!.bytes) }; } };
    }) as never;
    from.put('film.mov', 'the film');
    const one = migration(from, to);
    await one.pass();
    expect(await one.row('film.mov')).toMatchObject({ contentHash: fileContentHash(bytes('the film')) });
    from.put('film.mov', 'the film, cut', '2026-05-01T09:00:00Z');
    // Stored, and a proxy answers 504.
    let once = true;
    const answer = to.answer;
    (to as { answer: typeof answer }).answer = async (o) => {
      const said = await answer(o);
      if (o.method !== 'PUT' || !once) return said;
      once = false;
      return { ...said, status: 504 };
    };
    expect(await one.pass()).toMatchObject({ updated: 1 });
    expect(to.says('film.mov')).toBe('the film, cut');
    expect(await one.row('film.mov')).toMatchObject({ contentHash: fileContentHash(bytes('the film, cut')) });
  });
});

describe('a file of theirs, whatever happens in between', () => {
  it('a free name that somebody takes again between our question and our write: theirs stays, and it is told', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    to.rename('cv.pdf', 'mine.pdf');
    let came = false;
    to.instead.answer = (method) => {
      if (method === 'PUT' && !came) {
        came = true;
        to.put('cv.pdf', 'a third one of theirs');
      }
      return undefined;
    };
    await one.pass();
    expect(to.says('cv.pdf')).toBe('a third one of theirs');
    expect(await one.list()).toMatchObject({ 'cv.pdf': 'name-taken' });
    expect(await one.row('cv.pdf')).toMatchObject({ status: 'adopted', nameTaken: expect.any(String) });
  });

  it('a try that fails on a file of theirs, before and after the switch, never becomes a rewrite of it', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('letter.txt', 'dear', SPRING);
    to.put('letter.txt', 'dear', new Date(SPRING));
    const one = migration(from, to);
    await one.pass();
    from.put('letter.txt', 'dear Noor', '2026-05-01T09:00:00Z');
    const source = from.source.bind(from);
    let fails = true;
    from.source = (() => {
      const made = source();
      return { ...made, async fetch(item: { path: string }) { if (fails) throw new Error('503 from the old account'); return made.fetch(item); } };
    }) as never;
    expect(await one.pass()).toMatchObject({ failed: 1 });
    expect(await one.row('letter.txt')).toMatchObject({ status: 'failed', targetId: '' });
    fails = false;
    await one.pass();
    from.put('letter.txt', 'dear Noor, once more', '2026-06-01T09:00:00Z');
    await one.pass();
    await one.pass('after the switch');
    expect(to.says('letter.txt')).toBe('dear');
  });
});

describe('a taken file that the old account has no more', () => {
  it('thrown away there after the switch, and its name is free: its folder is read in full once, not on every pass', async () => {
    const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    await one.pass('after the switch');
    from.throwAway('cv.pdf');
    to.rename('cv.pdf', 'mine.pdf');
    for (let passes = 0; passes < 2; passes += 1) await one.pass('after the switch');
    from.readInFull.length = 0;
    for (let passes = 0; passes < 4; passes += 1) await one.pass('after the switch');
    expect(from.readInFull).toEqual([]);
  });

  it('one that has no bin: it is missed no more once it was not there for some passes', async () => {
    const [from, to] = [oldAccount({ bin: false }), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    from.throwAway('cv.pdf');
    for (let passes = 0; passes < 5; passes += 1) await one.pass();
    expect((await one.report()).notCopied).toBeUndefined();
  });

  it('it got another name that is taken as well: one file is not copied, and not two', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    to.put('cv.pdf', THEIRS);
    to.put('resume.pdf', 'a resume of theirs');
    const one = migration(from, to);
    await one.pass();
    from.rename('cv.pdf', 'resume.pdf');
    for (let passes = 0; passes < 5; passes += 1) await one.pass();
    expect((await one.report()).notCopied).toMatchObject([{ count: 1, items: [{ name: 'resume.pdf' }] }]);
  });
});

describe('an old account that names once what was deleted in it, as OneDrive does', () => {
  const deletionOf = async (path: string) => {
    const { fileNaturalKeyHash } = await import('@openmig/shared');
    const all = await inDb((db) => new PgLedger(db).listDeletions(TENANT, ONE, 'file', { everyClaim: true }));
    return all.find(({ naturalKeyHash }) => naturalKeyHash === fileNaturalKeyHash(path))?.evidence;
  };
  const kind = { saysWhatLeft: true, bin: false, numbers: true } as const;

  it('without a taken name a deletion there is its own word', async () => {
    const [from, to] = [oldAccount(kind), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('old.txt', 'old');
    const one = migration(from, to);
    await one.pass();
    from.throwAway('old.txt');
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(await deletionOf('old.txt')).toBe('reported');
  });

  it('and where a taken name became free between the same two passes, it still is', async () => {
    const [from, to] = [oldAccount(kind), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('old.txt', 'old');
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    from.throwAway('old.txt');
    to.rename('cv.pdf', 'mine.pdf');
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(await deletionOf('old.txt')).toBe('reported');
  });

  it('and the taken one was thrown away there itself: what is deleted there ever after, it still is', async () => {
    const [from, to] = [oldAccount(kind), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('old.txt', 'old');
    from.put('older.txt', 'older');
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    // They keep theirs, under a better name, and throw the old one away.
    from.throwAway('cv.pdf');
    to.rename('cv.pdf', 'mine.pdf');
    for (let passes = 0; passes < 4; passes += 1) await one.pass();
    from.throwAway('old.txt');
    for (let passes = 0; passes < 4; passes += 1) await one.pass();
    expect(await deletionOf('old.txt')).toBe('reported');
  });
});

describe('what a pass asks for it', () => {
  /** What the new account was asked for the bytes of, since the last time. */
  const readThere = (to: ReturnType<typeof newAccount>) => to.asked.splice(0).filter((one) => one.startsWith('GET '));

  it('nothing is read again on a pass where the same file still stands there', async () => {
    const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
    from.put('budget.xls', 'rent 900');
    to.put('budget.xls', 'rent 950');
    const one = migration(from, to);
    await one.pass();
    expect(readThere(to)).toEqual(['GET budget.xls']);
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(readThere(to)).toEqual([]);
  });

  it('of what an earlier release found there, a part is read on each pass until all were looked at', async () => {
    const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
    const names = Array.from({ length: 205 }, (_, n) => `bill ${n}.txt`);
    for (const name of names) {
      from.put(name, `of ${name}`);
      to.put(name, `OF ${name}`);
    }
    const one = migration(from, to);
    await one.pass();
    await asBefore();
    const passes: number[] = [];
    for (let n = 0; n < 3; n += 1) {
      readThere(to);
      await one.pass();
      passes.push(readThere(to).length);
    }
    expect(passes).toEqual([200, 5, 0]);
    expect((await one.report()).notCopied).toMatchObject([{ count: 205 }]);
  });

  it('and what its owner threw away since does not come back, nor is its folder read from the beginning for it', async () => {
    const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    await asBefore();
    to.files.delete('cv.pdf');
    from.readInFull.length = 0;
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(to.says('cv.pdf')).toBeUndefined();
    expect(from.readInFull).toEqual([]);
  });
});

describe('two folders with a taken name each', () => {
  it('one that the server will not answer for does not keep the other from being asked about', async () => {
    const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
    from.put('Admin/cv.pdf', OURS);
    from.put('Home/letter.txt', 'dear Noor');
    for (const folder of ['Admin', 'Home']) to.folders.add(folder);
    to.put('Admin/cv.pdf', THEIRS);
    to.put('Home/letter.txt', 'another letter');
    const one = migration(from, to);
    expect(await one.pass()).toMatchObject({ namesTaken: 2 });
    // A storage of its own that is gone: Nextcloud refuses what is in it, on every pass.
    to.instead.answer = (_method, path) => (path.startsWith('Admin') ? 403 : undefined);
    to.rename('Home/letter.txt', 'Home/my letter.txt');
    from.readInFull.length = 0;
    for (let passes = 0; passes < 4; passes += 1) await one.pass();
    expect(to.says('Home/letter.txt')).toBe('dear Noor');
    // No answer is no free name: of the two folders only the other one is read from its beginning, and once. (An empty one,
    // as the top is here, always is.)
    expect(from.readInFull.filter((folder) => folder !== '')).toEqual(['Home']);
  });
});

describe('at the data ceiling', () => {
  it('a file that is not to be copied waits for nobody', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('letter.txt', 'dear');
    to.put('letter.txt', 'dear');
    const one = migration(from, to);
    await one.pass();
    from.put('letter.txt', 'dear Noor');
    const reached = { firstCopyAllowed: () => false };
    expect(await one.pass('before the switch', reached)).toMatchObject({ heldAtCeiling: 0 });
    expect(await one.list()).toEqual({ 'letter.txt': 'name-taken' });
  });
});

describe('a server with a word of its own for busy', () => {
  it('a Nextcloud whose database was locked for one question (a 500, and not a 503)', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('budget.xls', 'rent 900');
    to.put('budget.xls', 'rent 950');
    let once = true;
    to.instead.answer = (method) => (method === 'GET' && once ? ((once = false), 500) : undefined);
    const one = migration(from, to);
    for (let passes = 0; passes < 4; passes += 1) await one.pass();
    expect(to.says('budget.xls')).toBe('rent 950');
    expect(await one.list()).toEqual({ 'budget.xls': 'name-taken' });
  });

  it('and one that was told as taken until then, when its owner touched theirs', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('budget.xls', 'rent 900');
    to.put('budget.xls', 'rent 950');
    const one = migration(from, to);
    await one.pass();
    expect(await one.list()).toEqual({ 'budget.xls': 'name-taken' });
    to.put('budget.xls', 'rent 975', new Date('2026-07-01T10:00:00Z'));
    let once = true;
    to.instead.answer = (method) => (method === 'GET' && once ? ((once = false), 500) : undefined);
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect((await one.report()).notCopied).toMatchObject([{ category: 'name_taken', count: 1 }]);
  });
});

describe('a folder that will not say what is in it', () => {
  it.each(['all', 'what changed'] as const)('a folder above its own would not say what is in it, for one pass (%s)', async (tells) => {
    const [from, to] = [oldAccount({ tells }), newAccount()];
    from.folders.add('Work');
    from.put('Work/2024/cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    for (const folder of ['Work', 'Work/2024']) to.folders.add(folder);
    to.put('Work/2024/cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    // A source that walks its tree never comes to what is in a folder that it may not read. It names the folder, and not those in it.
    const source = from.source.bind(from);
    let closed = true;
    from.source = (() => {
      const made = source();
      return {
        ...made,
        async listFolders() { return closed ? [{ path: '', name: '' }, { path: 'Work', name: 'Work' }] : made.listFolders(); },
        async listSince(folder: { path: string }, cursor?: never) {
          if (closed && folder.path === 'Work') throw new Error('PROPFIND failed: HTTP 403');
          return made.listSince(folder, cursor);
        },
      };
    }) as never;
    await one.pass();
    const atOnce = (await one.report()).notCopied;
    closed = false;
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect({ atOnce: atOnce?.length ?? 0, later: (await one.report()).notCopied?.length ?? 0 }).toEqual({ atOnce: 1, later: 1 });
  });
});

describe('what an earlier release found there', () => {
  it('found by the release before, in a folder with one file that the new account cannot hand over', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('a broken one.xls', 'rent 900');
    from.put('cv.pdf', OURS);
    to.put('a broken one.xls', 'rent 900');
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    await asBefore();
    to.instead.answer = (method, path) => (method === 'GET' && path === 'a broken one.xls' ? 503 : undefined);
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(await one.list()).toMatchObject({ 'cv.pdf': 'name-taken' });
  });

  it('found there before names were written down on rows, and changed in the old account since', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('letter.txt', 'dear');
    to.put('letter.txt', 'dear');
    const one = migration(from, to);
    await one.pass();
    await q(`UPDATE item SET natural_key = '' WHERE tenant_id = $1`, [TENANT]);
    from.put('letter.txt', 'dear Noor');
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect((await one.row('letter.txt'))?.nameTaken).toEqual(expect.any(String));
  });

  it('a large one that the release before found there, and whose row has the fingerprint of an empty file (0058 T24)', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('film.mov', 'the film');
    to.put('film.mov', 'the film');
    const one = migration(from, to);
    await one.pass();
    await asBefore();
    await q(`UPDATE item SET content_hash = encode(sha256(''::bytea), 'hex') WHERE tenant_id = $1`, [TENANT]);
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(await one.list()).toEqual({ 'film.mov': 'yours' });
  });
});

describe('a new account that answers for none of its folders', () => {
  it.each([
    // The password is not taken any more. Some servers shut out who goes on guessing.
    [401, ['folder 10']],
    [403, ['folder 10', 'folder 11', 'folder 12']],
  ])('is not asked about every folder that has a taken name (HTTP %i)', async (status, folders) => {
    const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
    for (let n = 10; n < 40; n += 1) {
      from.put(`folder ${n}/cv.pdf`, OURS);
      to.folders.add(`folder ${n}`);
      to.put(`folder ${n}/cv.pdf`, THEIRS);
    }
    const one = migration(from, to);
    await one.pass();
    to.instead.answer = () => status;
    to.asked.length = 0;
    await one.pass().catch(() => undefined);
    const askedAbout = to.asked.flatMap((line) => /folder \d+/.exec(line)?.[0] ?? []);
    expect([...new Set(askedAbout)]).toEqual(folders);
  });

  it('nor about every file of one such folder, in an old account that names them all on every pass', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    for (let n = 0; n < 40; n += 1) {
      from.put(`Work/cv ${n}.pdf`, OURS);
      to.put(`Work/cv ${n}.pdf`, THEIRS);
    }
    const one = migration(from, to);
    await one.pass();
    to.instead.answer = (_method, path) => (path.startsWith('Work') ? 403 : undefined);
    to.asked.length = 0;
    await one.pass();
    expect(to.asked.filter((line) => line.includes('Work')).length).toBeLessThan(12);
    // And the next pass that gets an answer goes on with all of them.
    delete to.instead.answer;
    to.rename('Work/cv 39.pdf', 'Work/mine.pdf');
    await one.pass();
    expect(to.says('Work/cv 39.pdf')).toBe(OURS);
  });
});

describe('ordinary files, with no name taken at all', () => {
  it('a folder is asked for once in a pass, also while something in the account could not be copied yet', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    for (const path of ['bad.txt', 'Photos/a.jpg', 'Work/b.odt']) from.put(path, path);
    const source = from.source.bind(from);
    const listed: string[] = [];
    from.source = (() => {
      const made = source();
      return {
        ...made,
        async listSince(folder: { path: string }, cursor?: never) { listed.push(folder.path); return made.listSince(folder, cursor); },
        async fetch(item: { path: string }) { if (item.path === 'bad.txt') throw new Error('this one cannot be read'); return made.fetch(item); },
      };
    }) as never;
    const one = migration(from, to);
    await one.pass();
    expect([...listed].sort()).toEqual(['', 'Photos', 'Work']);
    listed.length = 0;
    await one.pass();
    expect([...listed].sort()).toEqual(['', 'Photos', 'Work']);
  });
});

it('a pass that is stopped before it lists anything, or anywhere on the way, calls no taken file gone', async () => {
  const [from, to] = [oldAccount(), newAccount()];
  from.put('a.txt', 'a');
  from.put('Work/b.txt', 'b');
  from.put('Zoo/cv.pdf', OURS);
  to.folders.add('Zoo');
  to.put('Zoo/cv.pdf', THEIRS);
  const one = migration(from, to);
  await one.pass();
  for (const phase of ['before the switch', 'after the switch'] as const) {
    for (let stopsAfter = 0; stopsAfter < 12; stopsAfter += 1) {
      let read = 0;
      await one.pass(phase, { deadline: 100, now: () => ((read += 1) > stopsAfter ? 200 : 1) });
      expect(await one.list(), `${phase}, stopped after ${stopsAfter}`).toMatchObject({ 'Zoo/cv.pdf': 'name-taken' });
    }
  }
});

it.each(['all', 'what changed'] as const)('a name that we had a copy under, which moved away, then a file of theirs, and is free now: the new file with that name comes, and its folder is not read on every pass (%s)', async (tells) => {
  const [from, to] = [oldAccount({ tells }), newAccount()];
  from.put('cv.pdf', 'the cv of 2024');
  from.put('notes.txt', 'notes');
  const one = migration(from, to);
  await one.pass();
  from.rename('cv.pdf', 'cv 2024.pdf');
  await one.pass();
  // Its owner has the old copy removed, with the press on Moves.
  to.instead.answer = (method, path) => (method === 'DELETE' ? (to.files.delete(path) ? 204 : 404) : undefined);
  const removed = await inDb((db) => {
    const ledger = new PgLedger(db);
    return applyRelocation({ tenantId: TENANT, mappingId: ONE, domain: 'file', ledger, target: one.writer(ledger), stillTheAuthority: async () => true } as never, fileNaturalKeyHash('cv.pdf'));
  });
  expect(removed).toMatchObject({ ok: true });
  expect(to.says('cv.pdf')).toBeUndefined();
  // Both accounts get a new cv.pdf, each another one.
  to.put('cv.pdf', THEIRS);
  from.put('cv.pdf', OURS);
  await one.pass();
  expect(await one.list()).toMatchObject({ 'cv.pdf': 'name-taken' });
  to.rename('cv.pdf', 'mine.pdf');
  for (let passes = 0; passes < 2; passes += 1) await one.pass();
  from.readInFull.length = 0;
  for (let passes = 0; passes < 3; passes += 1) await one.pass();
  expect({ cv: to.says('cv.pdf'), readInFull: from.readInFull.length }).toEqual({ cv: OURS, readInFull: 0 });
});

/** A Nextcloud whose database is locked for every second question (500), as with SQLite while somebody writes. */
const busyForEverySecond = (to: ReturnType<typeof newAccount>) => {
  let n = 0;
  to.instead.answer = (method) => (method === 'PROPFIND' && (n += 1) % 2 === 1 ? 500 : undefined);
};

describe('the new account is busy for some questions of one pass', () => {
  it('what the port promises: whatStandsAt throws where the server does not say, and never answers that nothing stands there', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    to.put('cv.pdf', THEIRS);
    busyForEverySecond(to);
    const there = inDb(async (db) => migration(from, to).writer(new PgLedger(db)).whatStandsAt('cv.pdf'));
    // Either the file, or an error. Undefined is "nothing stands there".
    const said = await there.then((file) => (file === undefined ? 'nothing stands there' : 'a file'), () => 'the server did not say');
    expect(said).not.toBe('nothing stands there');
  });

  it('a file that the release before this one found there: told as taken by the next pass that can ask', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    await asBefore();
    busyForEverySecond(to);
    await one.pass();
    to.instead.answer = undefined;
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(to.says('cv.pdf')).toBe(THEIRS);
    expect(await one.list()).toEqual({ 'cv.pdf': 'name-taken' });
  });

  it('a file that is told as taken already stays so, over two passes with the busy server', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    expect(await one.list()).toEqual({ 'cv.pdf': 'name-taken' });
    for (let passes = 0; passes < 2; passes += 1) {
      busyForEverySecond(to);
      await one.pass();
    }
    to.instead.answer = undefined;
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(to.says('cv.pdf')).toBe(THEIRS);
    expect((await one.report()).notCopied).toBeDefined();
    expect(await one.list()).toEqual({ 'cv.pdf': 'name-taken' });
  });

  it('a migration of this release, whose first two passes met the busy server', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    for (let passes = 0; passes < 2; passes += 1) {
      busyForEverySecond(to);
      await one.pass();
    }
    to.instead.answer = undefined;
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(to.says('cv.pdf')).toBe(THEIRS);
    expect(await one.list()).toEqual({ 'cv.pdf': 'name-taken' });
  });
});

describe('folders that will not say what stands in them, for as long as it lasts', () => {
  const folders = ['Disk/2019', 'Disk/2020', 'Disk/2021', 'Disk/2022', 'Disk/2023', 'Work'];
  /** A share without the right to read, or a disk that is away. */
  const closed = (to: ReturnType<typeof newAccount>, which: readonly string[]) => {
    to.instead.answer = (_method, path) => (which.some((folder) => path === folder || path.startsWith(`${folder}/`)) ? 403 : undefined);
  };
  const bed = () => {
    const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
    for (const folder of ['Disk', ...folders]) to.folders.add(folder);
    for (const folder of folders) {
      from.put(`${folder}/cv.pdf`, OURS);
      to.put(`${folder}/cv.pdf`, THEIRS);
    }
    return { from, to, one: migration(from, to) };
  };

  it.each([2, 3, 5])('a name that is free in another folder, while %i others will not say: ours comes', async (many) => {
    const { to, one } = bed();
    await one.pass();
    to.rename('Work/cv.pdf', 'Work/mine.pdf');
    closed(to, folders.slice(0, many));
    for (let passes = 0; passes < 6; passes += 1) await one.pass();
    expect(to.says('Work/cv.pdf')).toBe(OURS);
  });

  it.each([2, 3, 5])('what the release before this one found in another folder, while %i others will not say: it is told', async (many) => {
    const { to, one } = bed();
    await one.pass();
    await asBefore();
    closed(to, folders.slice(0, many));
    for (let passes = 0; passes < 6; passes += 1) await one.pass();
    expect(await one.list()).toMatchObject({ 'Work/cv.pdf': 'name-taken' });
  });
});

/** Of these folders alone, as the release before this one wrote its rows: the id alone. */
const asBeforeIn = (folder: string) =>
  q(`UPDATE item SET target_ref = jsonb_build_object('id', target_ref->>'id') WHERE tenant_id = $1 AND collection = $2`, [TENANT, folder]);

const disks = ['Disk/2019', 'Disk/2020', 'Disk/2021', 'Work'];
describe('folders that do not say, each with a file that is told as taken', () => {
  it.each([2, 3])('%i of them: what an earlier release found in another folder is told', async (many) => {
    const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
    for (const folder of ['Disk', ...disks]) to.folders.add(folder);
    for (const folder of disks) {
      from.put(`${folder}/cv.pdf`, OURS);
      to.put(`${folder}/cv.pdf`, THEIRS);
    }
    const one = migration(from, to);
    await one.pass();
    await asBeforeIn('Work');
    const closed = disks.slice(0, many);
    to.instead.answer = (_method, path) => (closed.some((folder) => path === folder || path.startsWith(`${folder}/`)) ? 403 : undefined);
    for (let passes = 0; passes < 8; passes += 1) await one.pass();
    expect(await one.list()).toMatchObject({ 'Work/cv.pdf': 'name-taken' });
  });
});

describe('a file that is the very same in both accounts', () => {
  it('is no failure where the server was busy for one look at it', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('notes.txt', 'notes', SPRING);
    to.put('notes.txt', 'notes', new Date(SPRING));
    let n = 0;
    to.instead.answer = (method) => (method === 'PROPFIND' && (n += 1) % 2 === 1 ? 500 : undefined);
    const one = migration(from, to);
    const said = await one.pass();
    expect({ failures: said.failures.length, status: (await one.row('notes.txt'))?.status }).toEqual({ failures: 0, status: 'adopted' });
  });
});

/** In the words of an error the name of a file can read as a refused sign-in. */
const names = ['cv.pdf', '401k plan.pdf', 'status 401.pdf', 'quota 2026.xlsx', 'rate limit.txt', 'invalid_grant.txt', 'Unauthorized.pdf', 'too many requests.txt', 'token expired.txt'];
it.each(names)('one closed folder, with %s in it, does not keep the next folder from being asked about', async (name) => {
  const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
  for (const folder of ['Disk', 'Work']) to.folders.add(folder);
  from.put(`Disk/${name}`, OURS);
  to.put(`Disk/${name}`, THEIRS);
  from.put('Work/cv.pdf', OURS);
  to.put('Work/cv.pdf', THEIRS);
  const one = migration(from, to);
  await one.pass();
  to.rename('Work/cv.pdf', 'Work/mine.pdf');
  to.instead.answer = (_method, path) => (path === 'Disk' || path.startsWith('Disk/') ? 403 : undefined);
  for (let passes = 0; passes < 4; passes += 1) await one.pass();
  expect(to.says('Work/cv.pdf')).toBe(OURS);
});

describe('an old account that names a change once, and a new one that did not answer just then', () => {
  it.each([0, 1, 3])('files that were the same in both, and changed in the old account since: each is told, also where nobody could ask of %i of them', async (many) => {
    const names = ['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt'];
    const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
    for (const name of names) {
      from.put(name, 'the first text', SPRING);
      to.put(name, 'the first text', new Date(SPRING));
    }
    const one = migration(from, to);
    await one.pass();
    for (const name of names) from.put(name, 'the second text, which is longer', '2026-10-01T09:00:00.000Z');
    const shut = names.slice(0, many);
    to.instead.answer = (method, path, asked) =>
      method === 'PROPFIND' && ((path === '' && (asked.headers as Record<string, string>).Depth === '1') || shut.includes(path)) ? 403 : undefined;
    // What is new there is copied all the same, for as long as it takes.
    from.put('new.txt', 'something new');
    for (let passes = 0; passes < 2; passes += 1) await one.pass();
    expect(to.says('new.txt')).toBe('something new');
    delete to.instead.answer;
    await one.pass();
    const list = await one.list();
    expect(names.map((name) => list[name])).toEqual(names.map(() => 'name-taken'));
  });
});

it('a closed folder with a thousand that nobody looked at does not keep the one after it waiting, also where a later folder has a taken name', async () => {
  const [from, to] = [oldAccount({ tells: 'what changed' }), newAccount()];
  for (const folder of ['Archive', 'Middle', 'Zoo']) to.folders.add(folder);
  for (let n = 0; n < 1000; n += 1) {
    from.put(`Archive/${n}.txt`, OURS);
    to.put(`Archive/${n}.txt`, THEIRS);
  }
  for (const folder of ['Middle', 'Zoo']) {
    from.put(`${folder}/cv.pdf`, OURS);
    to.put(`${folder}/cv.pdf`, THEIRS);
  }
  const one = migration(from, to);
  await one.pass();
  await asBeforeIn('Archive');
  await asBeforeIn('Middle');
  to.instead.answer = (_method, path) => (path === 'Archive' || path.startsWith('Archive/') ? 403 : undefined);
  for (let passes = 0; passes < 2; passes += 1) await one.pass();
  expect((await one.list())['Middle/cv.pdf']).toBe('name-taken');
}, 90_000);
