// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT COULD NOT BE COPIED, AND WAS THROWN AWAY SINCE (0092 T28, 2026-12-31).
 *
 * An email that the new account refused, and that its owner then threw away, stayed on *Could not be copied*, and the
 * check before the switch went on calling it missing. For a file that was mended the same day (0058 T21), by a whole
 * listing. Of the other data types the old account says it otherwise: a mail is in its bin, a folder names what left
 * it, or a listing of the whole no longer has it. That was heard for what has a copy, and for nothing else.
 *
 * Over the real passes, with a mailbox at an IMAP server and at Microsoft, and every kind of calendar, list of tasks
 * and address book.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { naturalKeyHash } from '@openmig/shared';
import { googleTaskUid } from '../../connectors/src/google-tasks-source.ts';
import { ACCOUNTS } from './__testing__/any-account.ts';
import { BOOK_KINDS, MAPPING as BOOK_MAPPING, migration as ofBooks, OldBooks, TENANT as BOOK_TENANT } from './__testing__/address-books.ts';
import { KINDS, MAPPING as CALENDAR_MAPPING, migration as ofCalendars, TASK_KINDS, TENANT as CALENDAR_TENANT } from './__testing__/calendars.ts';
import { MAPPING, migration, type Server, TENANT } from './__testing__/mailboxes.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

const [KEPT, REFUSED] = ['<kept@example.org>', '<refused@example.org>'];

/** A mailbox that was read before, and one mail that the new account refuses since. */
async function withARefusedMail(server: Server) {
  const m = migration(server);
  m.put('INBOX', KEPT);
  await m.pass();
  m.put('INBOX', REFUSED);
  m.refuses.add(REFUSED);
  expect(await m.pass(), 'or this says nothing').toMatchObject({ created: 0 });
  expect(await m.notCopied()).toBe(1);
  return m;
}

describe.each(['IMAP', 'Microsoft'] as const)('a mail that could not be copied, at %s', (server) => {
  it('and lies in the bin since, is on the list no more, and nobody is asked about a copy that never was', async () => {
    const m = await withARefusedMail(server);
    m.move('INBOX', 'Trash', REFUSED);
    await m.pass();
    // Microsoft names what changed and no more, so the next pass looks through everything first.
    if (server === 'Microsoft') {
      expect(await m.notCopied()).toBe(1);
      await m.pass();
    }
    expect([await m.notCopied(), await m.offered(), await m.holds()]).toEqual([0, 0, [KEPT]]);
  });

  it('and is gone for good, is on it until a second look found it nowhere', async () => {
    const m = await withARefusedMail(server);
    m.throwAway('INBOX', REFUSED);
    await m.pass();
    expect(await m.notCopied()).toBe(1);
    await m.pass();
    expect([await m.notCopied(), await m.offered()]).toEqual([0, 0]);
  });

  it('also after its fifth try, when it waited for an answer', async () => {
    const m = await withARefusedMail(server);
    await m.passes(6);
    expect(await m.ledger.listFailures(TENANT, MAPPING, 'email')).toMatchObject([{ needsDecision: true }]);
    m.throwAway('INBOX', REFUSED);
    await m.passes(2);
    expect(await m.notCopied()).toBe(0);
  });

  it('and is where it was, stays on the list, however many passes come', async () => {
    const m = await withARefusedMail(server);
    await m.passes(9);
    expect(await m.notCopied()).toBe(1);
  });

  it('is tried where it went, if it only moved', async () => {
    const m = await withARefusedMail(server);
    m.move('INBOX', 'Work', REFUSED);
    await m.passes(2);
    expect(await m.notCopied()).toBe(1);
    m.refuses.clear();
    await m.pass();
    expect([await m.notCopied(), await m.holds()]).toEqual([0, [KEPT, REFUSED]]);
  });

  it('is copied after all, once it comes out of the bin', async () => {
    const m = await withARefusedMail(server);
    m.move('INBOX', 'Trash', REFUSED);
    await m.pass();
    m.refuses.clear();
    m.move('Trash', 'INBOX', REFUSED);
    await m.pass();
    expect([await m.notCopied(), await m.holds()]).toEqual([0, [KEPT, REFUSED]]);
  });

  it('is not said to be gone while a folder could not be read, for it may be there', async () => {
    const m = await withARefusedMail(server);
    m.move('INBOX', 'Work', REFUSED);
    m.state.closed = 'Work';
    await m.passes(4);
    expect(await m.notCopied()).toBe(1);
  });

  it('nor in a test migration, which reads one folder and one name', async () => {
    const m = await withARefusedMail(server);
    m.throwAway('INBOX', REFUSED);
    Object.assign(m.source, { markedOnly: true });
    await m.passes(4);
    expect(await m.notCopied()).toBe(1);
  });

  it('stays on it while it is in its folder, when another of it lies in the bin', async () => {
    const m = await withARefusedMail(server);
    await m.passes(6);
    m.put('Trash', REFUSED);
    await m.passes(3);
    expect(await m.notCopied()).toBe(1);
  });

  it('is over when its folder is gone, and is tried again when that comes back', async () => {
    const m = migration(server);
    m.put('INBOX', KEPT);
    m.put('Work', REFUSED);
    m.refuses.add(REFUSED);
    await m.passes(6);
    m.state.away = 'Work';
    await m.pass();
    expect(await m.notCopied(), 'a folder that is missing once may be there the next time').toBe(1);
    await m.pass();
    expect(await m.notCopied()).toBe(0);
    m.state.away = undefined;
    m.refuses.clear();
    await m.pass();
    expect([await m.notCopied(), await m.holds()]).toEqual([0, [KEPT, REFUSED]]);
  });

  it('stays on the list after the switch, when somebody empties their old account', async () => {
    const m = await withARefusedMail(server);
    m.move('INBOX', 'Trash', REFUSED);
    for (const _pass of [1, 2, 3]) await m.pass({ sourceIsAuthorityOnExistence: false, stillTheAuthority: async () => false });
    expect(await m.notCopied()).toBe(1);
  });

  it('and has no number of its own, so that no folder says that it is there, stays on it for as long as it is', async () => {
    const m = migration(server);
    m.put('INBOX', KEPT);
    await m.pass();
    m.put('INBOX', '');
    await m.passes(9);
    expect(await m.notCopied()).toBe(1);
    // Gone, and nobody can say that it was this one. *Try again* reads its folder from the beginning.
    m.throwAway('INBOX', '');
    await m.passes(3);
    const [failure] = await m.ledger.listFailures(TENANT, MAPPING, 'email');
    expect(await m.ledger.resolveFailure(TENANT, MAPPING, failure!.naturalKeyHash, 'retry')).toBe(true);
    await m.cursors.clear(TENANT, MAPPING);
    await m.passes(3);
    expect(await m.notCopied()).toBe(0);
  });
});

/** And while it is somewhere, it stays on the list (0092 T32, 2027-01-01). Out of tries, nobody asks for it again. */
describe.each(['IMAP', 'Microsoft'] as const)('a mail that waits for an answer, at %s', (server) => {
  const waiting = async () => {
    const m = migration(server);
    m.put('INBOX', KEPT);
    m.put('Work', REFUSED);
    m.refuses.add(REFUSED);
    await m.passes(6);
    expect(await m.ledger.listFailures(TENANT, MAPPING, 'email'), 'or this says nothing').toMatchObject([{ needsDecision: true }]);
    return m;
  };

  it('is on the list when its folder has another name, and goes from it when that is thrown away', async () => {
    const m = await waiting();
    m.rename('Work', 'Work 2025');
    await m.passes(6);
    expect(await m.notCopied()).toBe(1);
    m.throwAway('Work 2025', REFUSED);
    await m.passes(3);
    expect(await m.notCopied()).toBe(0);
  });

  it('is on it in another folder, when the first one is gone', async () => {
    const m = await waiting();
    m.move('Work', 'INBOX', REFUSED);
    m.state.away = 'Work';
    await m.passes(6);
    expect(await m.notCopied()).toBe(1);
  });

  it('is on it while it lies in a second folder, when the first one is thrown away, or put in the bin', async () => {
    for (const [from, other] of [['INBOX', 'Work'], ['Work', 'INBOX']] as const) {
      for (const inTheBin of [false, true]) {
        const m = migration(server);
        m.put('INBOX', KEPT);
        await m.pass();
        m.put('INBOX', REFUSED);
        m.put('Work', REFUSED);
        m.refuses.add(REFUSED);
        await m.passes(6);
        if (inTheBin) m.move(from, 'Trash', REFUSED);
        else m.throwAway(from, REFUSED);
        await m.passes(6);
        expect(await m.notCopied(), `${from}, ${inTheBin ? 'in the bin' : 'for good'}`).toBe(1);
        // And when that one goes as well, it is over.
        m.throwAway(other, REFUSED);
        await m.passes(3);
        expect(await m.notCopied()).toBe(0);
      }
    }
  });

  it('is looked for once, and not on every pass', async () => {
    const m = await waiting();
    m.put('INBOX', REFUSED);
    m.move('Work', 'Trash', REFUSED);
    await m.passes(3);
    const before = m.state.readWhole;
    await m.passes(5);
    expect([m.state.readWhole - before, await m.notCopied()]).toEqual([0, 1]);
  });
});

it.each(['IMAP', 'Microsoft'] as const)('in a migration of the last ninety days it stays on the list, and nothing is read over and over for it, at %s', async (server) => {
  const m = migration(server);
  const window = { since: new Date('2026-10-01T00:00:00Z'), only: true };
  m.put('INBOX', KEPT);
  m.put('Work', REFUSED);
  m.refuses.add(REFUSED);
  for (let n = 0; n < 6; n += 1) await m.pass({ window });
  expect(await m.notCopied(), 'or this says nothing').toBe(1);
  m.state.away = 'Work';
  await m.pass({ window });
  const before = m.state.readWhole;
  for (let n = 0; n < 4; n += 1) await m.pass({ window });
  expect([m.state.readWhole - before, await m.notCopied()]).toEqual([0, 1]);
});

it('a mail without a number of its own, that was read and refused, stays on the list while it is there', async () => {
  const m = migration('IMAP');
  m.source.fetch = async (item) => ({ item, rfc822: new TextEncoder().encode('From: scanner@example.org\r\nSubject: a scan\r\n\r\nbody\r\n') });
  m.put('INBOX', '');
  m.refuses.add('');
  await m.passes(5);
  // No folder names it, and that is no reason to read them all from their beginning, on this pass or on a later one.
  const quiet = async () => {
    const before = m.state.readWhole;
    await m.passes(4);
    return [m.state.readWhole - before, await m.notCopied()];
  };
  expect(await quiet()).toEqual([0, 1]);
  // And in a folder that has another name since.
  m.rename('INBOX', 'Scans');
  await m.passes(3);
  expect(await quiet()).toEqual([0, 1]);
  // Gone, no folder says that it was this one. *Try again* reads everything from its beginning.
  m.throwAway('Scans', '');
  m.state.away = 'Scans';
  await m.passes(3);
  expect(await m.notCopied()).toBe(0);
});

it('two listings without it are two in a row: a mail that was seen in between is there', async () => {
  const m = await withARefusedMail('IMAP');
  await m.passes(5);
  for (const _time of [1, 2, 3]) {
    // Marked to be deleted, and then not after all: the folder does not name it that once.
    m.state.flagged.add(REFUSED);
    await m.pass();
    m.state.flagged.clear();
    await m.pass();
  }
  expect(await m.notCopied()).toBe(1);
});

it('a mail that came and went between two looks is asked for in the whole folder, before it goes from the list', async () => {
  const m = await withARefusedMail('Microsoft');
  m.state.forgets = true;
  m.throwAway('INBOX', REFUSED);
  await m.pass();
  expect(await m.notCopied(), 'Microsoft said nothing of it').toBe(1);
  await m.pass();
  expect(await m.notCopied()).toBe(0);
});

it('and where no folder can be asked for from its beginning, it stays on it', async () => {
  const m = await withARefusedMail('Microsoft');
  Object.assign(m.cursors, { forget: undefined });
  m.state.forgets = true;
  m.throwAway('INBOX', REFUSED);
  await m.passes(4);
  expect(await m.notCopied()).toBe(1);
});

describe('of a mail with a copy in two folders', () => {
  it('the one that failed is over at once where the bin has the mail, and its folder has not', async () => {
    const m = migration('IMAP');
    m.put('INBOX', KEPT);
    await m.pass();
    m.put('Work', KEPT);
    m.refuses.add(KEPT);
    await m.pass();
    m.move('Work', 'Trash', KEPT);
    await m.pass();
    expect([await m.notCopied(), await m.offered(), await m.holds()]).toEqual([0, 0, [KEPT]]);
  });

  it('the one that failed is over when it leaves its own folder, and stays while it is there', async () => {
    const m = migration('IMAP');
    m.put('INBOX', KEPT);
    await m.pass();
    m.put('Work', KEPT);
    m.refuses.add(KEPT);
    await m.pass();
    expect([await m.notCopied(), await m.holds()]).toEqual([1, [KEPT]]);
    await m.pass();
    expect(await m.notCopied(), 'it is in both').toBe(1);
    m.throwAway('Work', KEPT);
    await m.passes(2);
    expect([await m.notCopied(), await m.offered(), await m.holds()]).toEqual([0, 0, [KEPT]]);
  });
});

/** The same for what has a calendar, a list or an address book of its own. */
const OTHERS = [
  ...[...KINDS, ...TASK_KINDS].map(([kind, make]) => {
    const account = () => {
      const old = make();
      const m = ofCalendars(old);
      const upsert = m.target.upsertCalendarEvent.bind(m.target);
      const refuses = { now: false };
      m.target.upsertCalendarEvent = async (...sent) => {
        if (refuses.now) throw new Error('PUT failed with status 403: not allowed here');
        return upsert(...sent);
      };
      const domain = old.tasks ? ('task' as const) : ('calendar' as const);
      return { ...m, refuses, places: ['Mine', 'Team', 'Club'], clear: () => m.cursors.clear(CALENDAR_TENANT, CALENDAR_MAPPING), retry: (key: string) => m.ledger.resolveFailure(CALENDAR_TENANT, CALENDAR_MAPPING, key, 'retry'), old, copies: () => m.target.copies.size, failures: () => m.ledger.listFailures(CALENDAR_TENANT, CALENDAR_MAPPING, domain), pass: (switched = false) => m.pass(undefined, switched) };
    };
    return [kind, account] as const;
  }),
  ...BOOK_KINDS.map(([kind, make]) => {
    const account = () => {
      const old = make();
      const m = ofBooks(old);
      const upsert = m.target.upsertContact.bind(m.target);
      const refuses = { now: false };
      m.target.upsertContact = async (...sent) => {
        if (refuses.now) throw new Error('PUT failed with status 403: not allowed here');
        return upsert(...sent);
      };
      return { ...m, refuses, places: ['Contacts', 'Work', 'Club'], clear: () => m.cursors.clear(BOOK_TENANT, BOOK_MAPPING), retry: (key: string) => m.ledger.resolveFailure(BOOK_TENANT, BOOK_MAPPING, key, 'retry'), old, copies: () => [...m.account.collections.values()].reduce((sum, { objects }) => sum + objects.size, 0), failures: () => m.ledger.listFailures(BOOK_TENANT, BOOK_MAPPING, 'contact'), pass: (switched = false) => m.pass(switched) };
    };
    return [`people: ${kind}`, account] as const;
  }),
];

describe.each(OTHERS)('what could not be copied from %s', (kind, account) => {
  type Put = (place: string, uid: string, text: string) => void;
  const there = async () => {
    const m = account();
    const [home, other] = m.places as [string, string];
    const [put, remove] = [m.old.put.bind(m.old) as Put, m.old.remove.bind(m.old) as (place: string, uid: string) => void];
    put(home, 'one', 'lunch');
    put(other, 'two', 'the plans');
    await m.pass();
    return { ...m, home, other, put, remove };
  };

  it('and was thrown away since, is on the list no more', async () => {
    const m = await there();
    m.put(m.home, 'new', 'refused');
    m.refuses.now = true;
    await m.pass();
    expect(await m.failures(), 'or this says nothing').toHaveLength(1);
    m.refuses.now = false;
    m.remove(m.home, 'new');
    for (const _pass of [1, 2, 3]) await m.pass();
    expect([await m.failures(), await m.offered(), m.copies()]).toEqual([[], [], 2]);
  });

  it('nor a change of what was thrown away since: its copy is one like any other', async () => {
    const m = await there();
    m.put(m.home, 'one', 'a later lunch');
    m.refuses.now = true;
    await m.pass();
    expect(await m.failures(), 'or this says nothing').toHaveLength(1);
    m.refuses.now = false;
    m.remove(m.home, 'one');
    for (const _pass of [1, 2, 3]) await m.pass();
    expect([await m.failures(), m.copies()]).toEqual([[], 2]);
  });

  it('is tried where it went, if it only moved', async () => {
    const m = await there();
    m.put(m.home, 'new', 'refused');
    m.refuses.now = true;
    await m.pass();
    m.refuses.now = false;
    m.remove(m.home, 'new');
    m.put(m.other, 'new', 'moved');
    await m.pass();
    expect([await m.failures(), m.copies()]).toEqual([[], 3]);
  });

  it('is on the list still where a change of it waits for an answer, when it goes to a third place', async () => {
    const m = await there();
    const [, , third] = m.places as [string, string, string];
    m.put(m.other, 'one', 'lunch');
    await m.pass();
    // Once in each of two places, and a change of the one in the second is refused until nobody tries it any more.
    m.refuses.now = true;
    m.put(m.other, 'one', 'a later lunch');
    for (let n = 0; n < 6; n += 1) await m.pass();
    expect(await m.failures(), 'or this says nothing').toMatchObject([{ needsDecision: true }]);
    m.refuses.now = false;
    m.remove(m.other, 'one');
    m.put(third, 'one', 'a later lunch');
    for (let n = 0; n < 4; n += 1) await m.pass();
    expect([(await m.failures()).length, await m.offered(), await m.moves()]).toEqual([1, [], [`${m.other} to ${third}`]]);

    // *Try again*: it is written where its copy stands, and that is the one in the second place.
    const [failure] = await m.failures();
    expect(await m.retry(failure!.naturalKeyHash)).toBe(true);
    await m.clear();
    for (let n = 0; n < 3; n += 1) await m.pass();
    // Google gives a task no more than a number of its own.
    const uid = kind === 'Google Tasks' ? googleTaskUid('one') : 'one';
    expect([await m.failures(), m.holds(uid)]).toEqual([[], [`${m.home}: lunch`, `${m.other}: a later lunch`]]);
  });

  it('stays on the list after the switch', async () => {
    const m = await there();
    m.put(m.home, 'new', 'refused');
    m.refuses.now = true;
    await m.pass();
    m.remove(m.home, 'new');
    for (const _pass of [1, 2, 3]) await m.pass(true);
    expect(await m.failures()).toHaveLength(1);
  });
});

describe.each([KINDS[0]!, TASK_KINDS[0]!])('a change that waits for an answer, of one that moved, at %s', (_kind, make) => {
  it('is looked for where that went, when the calendar it came from is gone', async () => {
    const old = make();
    const m = ofCalendars(old);
    for (const [at, uid] of [['Mine', 'one'], ['Team', 'two'], ['Club', 'three']] as const) old.put(at, uid, uid);
    await m.pass();
    const upsert = m.target.upsertCalendarEvent.bind(m.target);
    m.target.upsertCalendarEvent = async (...sent) => {
      if (sent[1].icalendar.includes('a later lunch')) throw new Error('PUT failed with status 403: not allowed here');
      return upsert(...sent);
    };
    old.change('Mine', 'one', 'a later lunch');
    for (let n = 0; n < 6; n += 1) await m.pass();
    old.remove('Mine', 'one');
    old.put('Team', 'one', 'a later lunch');
    await m.pass();

    const [listFolders, listSince] = [old.source.listFolders.bind(old.source), old.source.listSince.bind(old.source)];
    const listedWhole: string[] = [];
    old.source.listFolders = async () => (await listFolders()).filter(({ path }) => path !== old.pathOf('Mine'));
    old.source.listSince = async (...asked) => (asked[1] === undefined && listedWhole.push(asked[0].path), listSince(...asked));
    for (let n = 0; n < 5; n += 1) await m.pass();
    expect([(await m.ledger.listFailures(CALENDAR_TENANT, CALENDAR_MAPPING, old.tasks ? 'task' : 'calendar')).length, listedWhole]).toEqual([1, []]);
  });
});

describe.each([...KINDS, ...TASK_KINDS].filter(([kind]) => kind !== 'Google Tasks'))('an event or a task that could not be read, at %s', (_kind, make) => {
  it('stays on the list for as long as it is there, and no longer', async () => {
    const old = make();
    old.put('Mine', 'one', 'lunch');
    const m = ofCalendars(old);
    const domain = old.tasks ? ('task' as const) : ('calendar' as const);
    const failures = () => m.ledger.listFailures(CALENDAR_TENANT, CALENDAR_MAPPING, domain);
    const listSince = old.source.listSince.bind(old.source);
    old.source.listSince = async (...asked) => {
      const listing = await listSince(...asked);
      const bad = listing.items.filter(({ item }) => item.uid === 'bad');
      return { ...listing, items: listing.items.filter(({ item }) => item.uid !== 'bad'), unreadableItems: bad.map(({ item }) => ({ ref: item.sourcePath!, error: new Error('it is no event as we know them') })) };
    };
    await m.pass();
    old.put('Mine', 'bad', 'x');
    for (let i = 0; i < 9; i += 1) await m.pass();
    expect(await failures()).toMatchObject([{ needsDecision: true }]);
    old.remove('Mine', 'bad');
    for (const _pass of [1, 2, 3]) await m.pass();
    expect(await failures()).toEqual([]);
  });
});

describe('the look through everything that a failure asks for comes to an end (0092 T35)', () => {
  it.each(['IMAP', 'Microsoft'] as const)('in an account that no pass can read to its end, at %s', async (server) => {
    const m = migration(server);
    let clock = 0;
    const fromTheBeginning: string[] = [];
    const listSince = m.source.listSince.bind(m.source);
    m.source.listSince = async (folder, cursor, options) => {
      const listed = await listSince(folder, cursor, options);
      // Each mail that it hands over takes a while, and after seven of them the pass is over.
      clock += listed.items.length;
      if (cursor === undefined && listed.items.length > 0) fromTheBeginning.push(folder.path);
      return listed;
    };
    const pass = () => m.pass({ now: () => clock, deadline: clock + 7 });
    for (const n of [1, 2, 3, 4, 5]) for (const folder of ['INBOX', 'Work']) m.put(folder, `<${folder}-${n}@example.org>`);
    m.put('Work', REFUSED);
    m.refuses.add(REFUSED);
    for (let time = 0; time < 6; time += 1) await pass();
    expect(await m.notCopied(), 'or this says nothing').toBe(1);
    m.throwAway('Work', REFUSED);
    for (let time = 0; time < 12; time += 1) await pass();
    fromTheBeginning.length = 0;
    for (let time = 0; time < 6; time += 1) await pass();
    expect(fromTheBeginning).toEqual([]);
  });

  it('and it is looked for a second time, when a folder could not be read at the first look', async () => {
    const m = migration('Microsoft');
    m.put('INBOX', KEPT);
    m.put('Work', REFUSED);
    m.refuses.add(REFUSED);
    for (let time = 0; time < 2; time += 1) await m.pass();
    m.throwAway('Work', REFUSED);
    await m.pass();
    m.state.closed = 'INBOX';
    await m.pass();
    m.state.closed = undefined;
    expect(await m.notCopied(), 'it may be in the one that was closed').toBe(1);
    for (let time = 0; time < 3; time += 1) await m.pass();
    expect(await m.notCopied()).toBe(0);
  });

  // It is missed in the place where it went, for which everything is read, and that meets it in a third place.
  it.each(ACCOUNTS.filter(([, make]) => new Set(make().places).size === 3))('for what lies in a third place as well, at %s (T36)', async (_kind, make) => {
    const { put, remove, pass, target, readWhole, ledger, of: [tenantId, mappingId, domain], places: [home, other, third] } = make();
    const passes = async (times: number) => {
      for (let time = 0; time < times; time += 1) await pass({});
    };
    put(home);
    put(home, 'two');
    await passes(1);
    const writers = target as Record<string, unknown>;
    for (const name of ['upsertCalendarEvent', 'upsertContact']) {
      if (typeof writers[name] === 'function') writers[name] = async () => Promise.reject(new Error('PUT failed with status 403: not allowed here'));
    }
    remove(home);
    put(other);
    put(third);
    await passes(1);
    remove(other);
    await passes(8);
    const before = readWhole();
    await passes(8);
    expect(readWhole() - before).toBe(0);
    // And once it is out of that one too, what waited for it is over.
    remove(third);
    await passes(4);
    expect(await ledger.listFailures(tenantId, mappingId, domain)).toEqual([]);
  });

  it('of a change that was refused, where its contact was put back and taken out again', async () => {
    const old = new OldBooks(true);
    const m = ofBooks(old);
    let isBusy = false;
    const upsert = m.target.upsertContact.bind(m.target);
    m.target.upsertContact = async (...sent) => {
      if (isBusy) throw new Error('PUT failed with status 403: not allowed here');
      return upsert(...sent);
    };
    let fromTheBeginning = 0;
    const listSince = m.source.listSince.bind(m.source);
    m.source.listSince = async (book, cursor) => {
      const listed = await listSince(book, cursor);
      if (cursor === undefined && listed.items.length > 0) fromTheBeginning += 1;
      return listed;
    };
    const passes = async (times: number) => {
      for (let time = 0; time < times; time += 1) await m.pass();
    };
    old.put('Work', 'noor', '1');
    await passes(2);
    old.move('noor', 'Work', 'Club');
    await passes(2);
    isBusy = true;
    old.put('Work', 'noor', '2');
    old.put('Club', 'noor', '2');
    await passes(1);
    old.remove('Work', 'noor');
    isBusy = false;
    await passes(8);
    fromTheBeginning = 0;
    await passes(5);
    expect(fromTheBeginning).toBe(0);
  });
});

it('of a calendar that is left to its owner nothing is said, nor of its failures', async () => {
  const [, make] = KINDS[0]!;
  const old = make();
  const m = ofCalendars(old);
  old.put('Mine', 'one', 'lunch');
  const upsert = m.target.upsertCalendarEvent.bind(m.target);
  m.target.upsertCalendarEvent = async (...sent) => {
    if (sent[1].item.uid === 'theirs') throw new Error('PUT failed with status 403: not allowed here');
    return upsert(...sent);
  };
  old.put('Team', 'theirs', 'the plans');
  await m.pass({ copyNotOwned: 'all' });
  const failures = () => m.ledger.listFailures(CALENDAR_TENANT, CALENDAR_MAPPING, 'calendar');
  expect(await failures(), 'or this says nothing').toHaveLength(1);
  const listFolders = old.source.listFolders.bind(old.source);
  old.source.listFolders = async () => (await listFolders()).map((calendar) => (calendar.path === old.pathOf('Team') ? { ...calendar, ownership: { owned: false, owner: 'the team' } } : calendar));
  for (const _pass of [1, 2, 3, 4]) await m.pass({ copyNotOwned: [] });
  expect(await failures()).toHaveLength(1);
});

it('the row of one that is over says so, and is no copy', async () => {
  const m = await withARefusedMail('IMAP');
  m.move('INBOX', 'Trash', REFUSED);
  expect(await m.pass()).toMatchObject({ created: 0 });
  expect(await m.ledger.find(TENANT, MAPPING, 'email', naturalKeyHash(REFUSED))).toMatchObject({ status: 'superseded', targetId: '' });
});
