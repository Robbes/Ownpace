// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * CALENDARS OF ONE NAME (0092 T21, 2026-12-31).
 *
 * A calendar's place in the new account was made from its name at every pass, in lower case and with
 * plain letters and digits alone. So two called *Work* were one there. So were all those with a name in
 * another script, or of an emoji: nothing of it was left. One that was renamed halfway went on in a
 * second calendar, and the new one that took its name filled the first. And a list of tasks with the
 * name of a calendar went into that calendar, which takes no tasks, so every one of them failed.
 *
 * Now a calendar, a list of tasks or an address book stays where its copies are, and none goes into the one
 * of another. The writers and the pass are the real ones, over an account that refuses what a Nextcloud does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  type CalendarFolder,
  type CalendarsSetting,
  type CalendarSource,
  type ContactSource,
  type RawCalendarEvent,
  type RawContact,
} from '@openmig/shared';
import { CalDAVTargetWriter } from '../../engines/src/caldav-target-writer.ts';
import { CardDAVTargetWriter } from '../../engines/src/carddav-target-writer.ts';
import { DAV_ACCOUNT_URL, DavAccount } from './__testing__/dav-account.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';
import { runCalendarSync, runContactSync, runTaskSync } from './dav-sync.ts';

const TENANT = asTenantId('0092e210-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0092e210-e29b-41d4-a716-446655440002');
const EVENTS = ['VEVENT' as const];
const TASKS = ['VTODO' as const];

/** A calendar, a list of tasks or an address book of the old account, and what is in it. */
interface Old extends CalendarFolder {
  readonly holds: ReadonlyArray<string>;
  /** What of that was changed since. */
  readonly changed?: ReadonlyArray<string>;
}
const calendar = (path: string, name: string, holds: ReadonlyArray<string> = [], components = EVENTS): Old => ({ path, name, components, holds });
const list = (path: string, name: string, holds: ReadonlyArray<string> = []): Old => ({ path, name, components: TASKS, holds });

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => void vi.restoreAllMocks());

const object = (kind: string, uid: string, title = uid) =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:${kind}\r\nUID:${uid}\r\nDTSTAMP:20261201T100000Z\r\nDTSTART:20261201T100000Z\r\nSUMMARY:${title}\r\nEND:${kind}\r\nEND:VCALENDAR\r\n`;
const card = (uid: string, name = uid) => `BEGIN:VCARD\r\nVERSION:3.0\r\nUID:${uid}\r\nFN:${name}\r\nN:${name};;;;\r\nEND:VCARD\r\n`;
/** What an item says now, and its version there. */
const now = ({ changed }: Old, uid: string) => (changed?.includes(uid) ? { says: `${uid} changed`, etag: '2' } : { says: uid, etag: '1' });

/** An old account that says of each collection what it holds, whole on every pass. */
function source<Item>(old: ReadonlyArray<Old>, itemOf: (folder: Old, uid: string) => Item) {
  return {
    listFolders: async () => old.map(({ holds: _, ...folder }) => folder),
    listSince: async ({ path }: { path: string }) => {
      const folder = old.find((one) => one.path === path)!;
      return { items: folder.holds.map((uid) => itemOf(folder, uid)), nextCursor: { value: 'read' }, startedOver: true };
    },
  };
}
const objects = (old: ReadonlyArray<Old>, kind: 'VEVENT' | 'VTODO') =>
  source(old, (folder, uid) => {
    const { says, etag } = now(folder, uid);
    const icalendar = object(kind, uid, says);
    return { item: { uid, type: kind === 'VTODO' ? 'todo' : 'event', icalendar, sourcePath: `${folder.path}${uid}.ics`, etag }, icalendar } as unknown as RawCalendarEvent;
  }) as unknown as CalendarSource;
const cards = (old: ReadonlyArray<Old>) =>
  source(old, (folder, uid) => {
    const { says, etag } = now(folder, uid);
    const vcard = card(uid, says);
    return { item: { uid, vcard, sourcePath: `${folder.path}${uid}.vcf`, etag }, vcard } as unknown as RawContact;
  }) as unknown as ContactSource;

function migration(account = new DavAccount()) {
  let ledger = new MemoryLedger();
  let cursors = new MemoryCursorStore();
  const config = { url: DAV_ACCOUNT_URL, username: 'anna', password: 'app-password' };
  const said = { tenantId: TENANT, mappingId: MAPPING, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };
  const writer = (domain: 'calendar' | 'task') => new CalDAVTargetWriter(config, { ledger, tenantId: TENANT, mappingId: MAPPING, domain, httpClient: account });
  return {
    account,
    holds: () => account.holds(),
    /** As the versions before it, which looked for a place by the name alone; or as this one again. */
    goesByTheName(yes: boolean): void {
      const own = ledger as { collectionHomes?: unknown };
      if (yes) own.collectionHomes = undefined;
      else delete own.collectionHomes;
    },
    /** What its copies say, each with the address of the calendar it stands in. */
    says: () => [...account.collections].flatMap(([at, { objects: held }]) => [...held.values()].map(({ data }) => `${at.split('/').at(-2)}: ${/(?:SUMMARY|FN):([^\r]*)/.exec(data)![1]}`)).sort(),
    /** Its tables are lost, and made again from what the new account holds (ADR-0020). */
    forget(): void {
      ledger = new MemoryLedger();
      cursors = new MemoryCursorStore();
    },
    events: (old: ReadonlyArray<Old>, calendars?: CalendarsSetting) =>
      runCalendarSync({ ...said, ledger, cursors, source: objects(old, 'VEVENT'), target: writer('calendar'), ...(calendars ? { calendars } : {}) }),
    tasks: (old: ReadonlyArray<Old>) => runTaskSync({ ...said, ledger, cursors, source: objects(old, 'VTODO'), target: writer('task') }),
    people: (old: ReadonlyArray<Old>) =>
      runContactSync({
        ...said,
        ledger,
        cursors,
        source: cards(old),
        target: new CardDAVTargetWriter(config, { ledger, tenantId: TENANT, mappingId: MAPPING, httpClient: account }),
      }),
  };
}
/** What stands together, whatever the address: the name shown and what is in it. */
const together = (held: Record<string, ReadonlyArray<string>>) => Object.entries(held).map(([at, uids]) => `${at.replace(/ \([^)]*\)$/, '')}: ${uids.join(' ')}`).sort();

describe('two calendars of the old account', () => {
  it('that have one name are two in the new one, on every pass and in whatever order they come', async () => {
    const m = migration();
    const one = calendar('/c/one/', 'Work', ['a', 'b']);
    const two = calendar('/c/two/', 'Work', ['c']);
    await m.events([one, two]);
    expect(together(m.holds())).toEqual(['Work: a b', 'Work: c']);
    expect(Object.keys(m.holds()), 'the first has the address its name leads to').toContain('Work (work)');

    await m.events([{ ...two, holds: ['c', 'd'] }, { ...one, holds: ['a', 'b', 'e'] }]);
    expect(together(m.holds())).toEqual(['Work: a b e', 'Work: c d']);
  });

  it('with names that no address can hold each have their own', async () => {
    const m = migration();
    await m.events([calendar('/c/1/', 'Робота', ['a']), calendar('/c/2/', 'Родина', ['b']), calendar('/c/3/', '🎂', ['c'])]);
    expect(together(m.holds())).toEqual(['Робота: a', 'Родина: b', '🎂: c']);
  });

  it('that are both empty stay two, when the second is the first to be written in', async () => {
    const m = migration();
    const one = calendar('/c/one/', 'Work');
    const two = calendar('/c/two/', 'Work');
    await m.events([one, two]);
    await m.events([one, { ...two, holds: ['c'] }]);
    await m.events([{ ...one, holds: ['a'] }, { ...two, holds: ['c'] }]);
    expect(together(m.holds())).toEqual(['Work: a', 'Work: c']);
  });

  it('are found again when our own tables are lost, and nothing is copied twice', async () => {
    const m = migration();
    const one = calendar('/c/one/', 'Work', ['a']);
    const two = calendar('/c/two/', 'Work', ['c']);
    await m.events([one, two]);
    m.forget();
    expect(await m.events([two, one])).toMatchObject({ created: 0, adopted: 2, failed: 0 });
    expect(together(m.holds())).toEqual(['Work: a', 'Work: c']);
  });

  it('that an earlier version put in one stay there, and get nothing twice', async () => {
    const m = migration();
    // One name at the time, and so one calendar.
    await m.events([calendar('/c/one/', 'Work', ['a']), calendar('/c/two/', 'Family')]);
    const row = (await m.events([calendar('/c/one/', 'Work', ['a']), calendar('/c/two/', 'Family', ['c'])])) && m.holds();
    expect(together(row)).toEqual(['Family: c', 'Work: a']);
    // Renamed to the name of the other: it goes on where its copies are.
    await m.events([calendar('/c/one/', 'Work', ['a']), calendar('/c/two/', 'Work', ['c', 'd'])]);
    expect(together(m.holds())).toEqual(['Family: c d', 'Work: a']);
  });
});

describe('a calendar that is renamed halfway', () => {
  it('goes on where its copies are, and the new one that takes its name gets its own', async () => {
    const m = migration();
    await m.events([calendar('/c/one/', 'Work', ['a'])]);
    await m.events([calendar('/c/one/', 'Work 2025', ['a', 'b']), calendar('/c/new/', 'Work', ['n'])]);
    expect(Object.values(m.holds()).map((uids) => uids.join(' ')).sort()).toEqual(['a b', 'n']);
  });

  it('is not made a second time while nobody can say whether the first is there', async () => {
    const m = migration();
    await m.events([calendar('/c/one/', 'Work', ['a'])]);
    m.account.troubled = '/calendars/anna/work/';
    await expect(m.events([calendar('/c/one/', 'Work 2025', ['a', 'b'])])).rejects.toThrow('503');
    expect(m.holds()).toEqual({ 'Work (work)': ['a'] });
    m.account.troubled = undefined;
    expect(await m.events([calendar('/c/one/', 'Work 2025', ['a', 'b'])])).toMatchObject({ created: 1, failed: 0 });
    expect(m.holds()).toEqual({ 'Work (work)': ['a', 'b'] });
  });

  it('is made again by its name, when its owner deleted it in the new account', async () => {
    const m = migration();
    await m.events([calendar('/c/one/', 'Work', ['a'])]);
    m.account.collections.delete('/calendars/anna/work/');
    await m.events([calendar('/c/one/', 'Work 2025', ['a', 'b'])]);
    expect(m.holds()).toEqual({ 'Work 2025 (work-2025)': ['b'] });
  });
});

describe.each([
  ['a calendar', 'events', calendar],
  ['a list of tasks', 'tasks', list],
  ['an address book', 'people', calendar],
] as const)('%s that an earlier version followed to its new name (0092 T33)', (_what, kind, make) => {
  const renamed = async () => {
    const m = migration();
    m.goesByTheName(true);
    await m[kind]([make('/c/one/', 'Work', ['a', 'b', 'c'])]);
    await m[kind]([make('/c/one/', 'Work 2025', ['a', 'b', 'c', 'd'])]);
    expect(m.says(), 'or this says nothing').toEqual(['work-2025: d', 'work: a', 'work: b', 'work: c']);
    m.goesByTheName(false);
    return m;
  };

  it('has copies in two places, and each of them is followed', async () => {
    const m = await renamed();
    const since = { ...make('/c/one/', 'Work 2025', ['a', 'b', 'c', 'd']), changed: ['b', 'd'] };
    const pass = await m[kind]([since]);
    expect(pass).toMatchObject({ created: 0, updated: 2, failed: 0 });
    expect(pass).not.toHaveProperty('goneFromTarget');
    expect(m.says()).toEqual(['work-2025: d changed', 'work: a', 'work: b changed', 'work: c']);
  });

  it('is not made again for a change of what its owner threw away with it', async () => {
    const m = await renamed();
    for (const at of [...m.account.collections.keys()].filter((path) => path.includes('/work'))) m.account.collections.delete(at);
    const since = { ...make('/c/one/', 'Work 2025', ['a', 'b', 'c', 'd']), changed: ['b', 'd'] };
    expect(await m[kind]([since])).toMatchObject({ created: 0, goneFromTarget: 2, failed: 0 });
    expect([...m.account.collections.keys()].filter((path) => path.includes('/work'))).toEqual([]);
  });
});

describe('a calendar whose address in the old account is another one since', () => {
  it('goes on in the calendar of its name', async () => {
    const m = migration();
    await m.events([calendar('/c/one/', 'Work', ['a'])]);
    await m.events([calendar('/dav/c/one/', 'Work', ['a', 'b'])]);
    expect(m.holds()).toEqual({ 'Work (work)': ['a', 'b'] });
  });
});

describe('what the new account has already', () => {
  it('is joined by a calendar of that name, as before', async () => {
    const m = migration();
    m.account.has('/calendars/anna/personal/', 'Persoonlijk');
    await m.events([calendar('/c/one/', 'Personal', ['a'])]);
    expect(m.holds()).toEqual({ 'Persoonlijk (personal)': ['a'] });
  });

  it('is not taken for a calendar whose name it does not show', async () => {
    const m = migration();
    m.account.has('/calendars/anna/calendar/', 'Verjaardagen');
    await m.events([calendar('/c/one/', 'Робота', ['a'])]);
    expect(together(m.holds())).toEqual(['Verjaardagen: ', 'Робота: a']);
  });

  it('is not written in once it is in the bin', async () => {
    const m = migration();
    await m.events([calendar('/c/one/', 'Work', ['a'])]);
    m.account.bin('/calendars/anna/work/');
    await m.events([calendar('/c/one/', 'Work', ['a', 'b'])]);
    expect(together(m.holds())).toEqual(['Work: b']);
  });

  it('nor is one that has an address of its own', async () => {
    const m = migration();
    const one = calendar('/c/one/', 'Work', ['a']);
    await m.events([one, calendar('/c/two/', 'Work', ['c'])]);
    const [own] = [...m.account.collections.keys()].filter((path) => path.startsWith('/calendars/anna/work-'));
    m.account.bin(own!);
    await m.events([one, calendar('/c/two/', 'Work', ['c', 'd'])]);
    await m.events([one, calendar('/c/two/', 'Work', ['c', 'd', 'e'])]);
    expect(together(m.holds())).toEqual(['Work: a', 'Work: d e']);
  });
});

describe('a list of tasks with the name of a calendar', () => {
  it('has its own in the new account, and each task arrives', async () => {
    const m = migration();
    await m.events([calendar('/c/one/', 'Work', ['a'])]);
    expect(await m.tasks([list('/l/one/', 'Work', ['t', 'u'])])).toMatchObject({ created: 2, failed: 0 });
    expect(together(m.holds())).toEqual(['Work: a', 'Work: t u']);
    await m.tasks([list('/l/one/', 'Work', ['t', 'u', 'v'])]);
    await m.events([calendar('/c/one/', 'Work', ['a', 'b'])]);
    expect(together(m.holds())).toEqual(['Work: a b', 'Work: t u v']);
  });

  it('stands with the appointments where one calendar holds both, as in the old account', async () => {
    const m = migration();
    const both = { ...calendar('/c/one/', 'Work'), components: ['VEVENT' as const, 'VTODO' as const] };
    await m.events([{ ...both, holds: ['a'] }]);
    await m.tasks([{ ...both, holds: ['t'] }]);
    expect(m.holds()).toEqual({ 'Work (work)': ['a', 't'] });
  });
});

describe('address books', () => {
  it('of one name are two as well, and one that is renamed goes on where it is', async () => {
    const m = migration();
    await m.people([calendar('/b/one/', 'Friends', ['a']), calendar('/b/two/', 'Friends', ['b'])]);
    expect(together(m.holds())).toEqual(['Friends: a', 'Friends: b']);
    await m.people([calendar('/b/one/', 'Old friends', ['a', 'c']), calendar('/b/two/', 'Friends', ['b', 'd'])]);
    expect(together(m.holds())).toEqual(['Friends: a c', 'Friends: b d']);
  });
});
