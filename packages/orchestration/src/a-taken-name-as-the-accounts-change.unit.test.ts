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
import { createRealVerificationDeps, runVerification } from '@openmig/core';
import { createLedgerVerificationReader, PgLedger, readFirstCopyCounts } from '@openmig/ledger';
import { bodyOfBytes, containerContentHash, fileContentHash, naturalKeyHash } from '@openmig/shared';
import { docx } from '../../shared/src/__testing__/a-rendered-document.ts';
import { bytes, clean, down, inDb, migration, newAccount, oldAccount, ONE, OTHER, OURS, q, SPRING, TENANT, THEIRS, up } from './__testing__/accounts-with-files.ts';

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
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(to.says('budget.xls')).toBe('rent 950');
    expect(await one.list()).toEqual({ 'budget.xls': 'name-taken' });
  });

  it('the new account did not hand over what stands there, for a whole pass', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('budget.xls', 'rent 900');
    to.put('budget.xls', 'rent 950');
    to.instead.answer = (method) => (method === 'GET' ? 503 : undefined);
    const one = migration(from, to);
    expect(await one.pass()).toMatchObject({ failed: 1 });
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
    await q(`UPDATE item SET target_ref = target_ref - 'taken' WHERE tenant_id = $1`, [TENANT]);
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
    await q(`UPDATE item SET target_ref = target_ref - 'taken' WHERE tenant_id = $1`, [TENANT]);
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

it('the same document twice is other bytes, as large, and the same parts', () => {
  const [one, two] = [docx('the plan', 1), docx('the plan', 2)];
  expect(one.byteLength).toBe(two.byteLength);
  expect(fileContentHash(one)).not.toBe(fileContentHash(two));
  expect(containerContentHash(one)).toBe(containerContentHash(two));
});

describe('a migration made anew, over the copies of Google Docs that the one before it made', () => {
  it('a copy from before copies got the date of their file is that very document still', async () => {
    let time = 0;
    const [from, to] = [oldAccount({ renders: () => docx('the plan', (time += 1)) }), newAccount()];
    from.put('Plan.docx', 'the plan', SPRING);
    // What an earlier release wrote, dated the day it was made (0058 T12 is of 2026-12-31).
    to.put('Plan.docx', docx('the plan', 99), new Date('2026-09-22T10:00:00Z'));
    const anew = migration(from, to, OTHER);
    await anew.pass();
    expect(await anew.list()).toEqual({ 'Plan.docx': 'yours' });
  });
});
