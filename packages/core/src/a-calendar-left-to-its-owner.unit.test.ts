// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CALENDAR SOMEBODY ELSE SHARES IS LEFT TO ITS OWNER'S MIGRATION (workplan
 * 0171 T6), through the pass and the count before it.
 *
 * Over the real CalDAV source, the real reader of whose each calendar is, the
 * real `runCalendarSync` and `GoogleLikeCalDav`, whose sync reports name what
 * was removed: a pass concludes about an event from a report of the calendar
 * it stood in, so a calendar that stops being listed is where one could go
 * wrong. Held here:
 *
 *  1. such a calendar is not opened, nothing of it is written, and the pass
 *     says how many it left;
 *  2. one chosen is copied, and the others are still left;
 *  3. **no longer chosen, its copies stay**: no removal is proposed, nothing
 *     counts as absent, and the ledger's rows are as they were, whatever its
 *     owner deletes meanwhile. Chosen again, it goes on from where it was;
 *  4. a migration with no setting copies what it copied, and one whose source
 *     says nothing of owners does too;
 *  5. the count promises what the pass copies, whichever is chosen, and still
 *     counts what is left.
 */

import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, calendarNaturalKeyHash, notOwnedInTheCount } from '@openmig/shared';
import type {
  CalendarFolder,
  CalendarsSetting,
  CalendarTargetWriter,
  RawCalendarEvent,
  UpsertOptions,
  UpsertResult,
} from '@openmig/shared';
import { CalDAVSource } from '../../connectors/src/caldav-source.ts';
import { GoogleCalendarsWithOwners } from '../../connectors/src/google-calendar-owners.ts';
import type { DriveResponse } from '../../connectors/src/google-drive-source.types.ts';
import { FAKE_CALDAV_URL, FAKE_HOME, GoogleLikeCalDav } from '../../connectors/src/__testing__/google-like-caldav.ts';
import { runCalendarSync, runTaskSync } from './dav-sync.ts';
import { discoverSource } from './discovery.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('01710006-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('01710006-e29b-41d4-a716-446655440002');

/** A target that keeps what it is given, by the calendar it was given in. */
class KeepingTarget implements CalendarTargetWriter {
  readonly calendars: string[] = [];
  readonly events = new Map<string, string>();

  ensureCalendar({ name = '' }: CalendarFolder): Promise<string> {
    if (!this.calendars.includes(name)) this.calendars.push(name);
    return Promise.resolve(name);
  }

  upsertCalendarEvent(calendar: string, raw: RawCalendarEvent, options?: UpsertOptions): Promise<UpsertResult> {
    const targetId = options?.copyAt ?? `${calendar}/${raw.item.uid}`;
    this.events.set(targetId, /SUMMARY:(.*)/.exec(raw.icalendar)?.[1]?.trim() ?? '');
    return Promise.resolve(
      options?.overwrite ? { targetId, created: false, updated: true } : { targetId, created: true },
    );
  }

  findCalendarByNaturalKey(): Promise<string | undefined> {
    return Promise.resolve(undefined);
  }
}

/** Bea's account: a calendar of her own with three events, and two that colleagues share with her. */
function bea(roles: Readonly<Record<string, string | undefined>> = { bea: 'owner', team: 'writer', carl: 'reader' }) {
  const google = new GoogleLikeCalDav();
  const mine = google.addCalendar('bea', 'Bea');
  const team = google.addCalendar('team', 'Team');
  const carl = google.addCalendar('carl', 'Carl');
  for (const n of [1, 2, 3]) google.add(mine, `mine-${n}`);
  for (const n of [1, 2]) google.add(team, `team-${n}`);
  google.add(carl, 'carl-1');

  const list = {
    items: Object.entries(roles).map(([id, accessRole]) => ({
      id: `${id}@example.com`,
      ...(accessRole ? { accessRole } : {}),
      dataOwner: `${id === 'team' ? 'anna' : id}@example.com`,
    })),
  };
  const calDav = new CalDAVSource(
    { url: FAKE_CALDAV_URL, username: 'bea@example.com', password: 'app-password' },
    { httpClient: google.client },
  );
  (calDav as unknown as { calendarHomeSet: string }).calendarHomeSet = FAKE_HOME;
  const source = new GoogleCalendarsWithOwners(
    calDav,
    async () => ({ ok: true, status: 200, text: async () => JSON.stringify(list) }) as DriveResponse,
  );

  const target = new KeepingTarget();
  const ledger = new MemoryLedger();
  const deps = {
    tenantId: TENANT,
    mappingId: MAPPING,
    source,
    target,
    ledger,
    cursors: new MemoryCursorStore(),
    sourceIsAuthorityOnExistence: true as const,
    stillTheAuthority: async () => true,
  };
  return {
    google,
    mine,
    team,
    carl,
    target,
    ledger,
    deps,
    pass: (calendars?: CalendarsSetting) => runCalendarSync({ ...deps, ...(calendars ? { calendars } : {}) }),
    count: (calendars?: CalendarsSetting) =>
      discoverSource(source, { notOwned: (calendar) => notOwnedInTheCount(calendar, calendars) }),
    /** The calendars a pass or a count opened, by the reports it asked for. */
    opened: () => [...new Set(google.asked.flatMap((asked) => (asked.calendar ? [asked.calendar] : [])))],
  };
}

const NONE: CalendarsSetting = { copyNotOwned: [] };
const key = (uid: string): string => calendarNaturalKeyHash(uid);

describe('a pass over an account that colleagues share calendars with', () => {
  it('copies the account’s own, opens none of theirs, and says how many it left', async () => {
    const w = bea();
    const result = await w.pass(NONE);

    expect(result).toMatchObject({ created: 3, failed: 0, collectionsListed: 1, leftToTheirOwner: 2 });
    expect(w.target.calendars).toEqual(['Bea']);
    expect([...w.target.events.keys()]).toEqual(['Bea/mine-1', 'Bea/mine-2', 'Bea/mine-3']);
    expect(w.opened()).toEqual([w.mine]);
  });

  it('copies the one that was chosen, and still leaves the other', async () => {
    const w = bea();
    const result = await w.pass({ copyNotOwned: [w.team] });

    expect(result).toMatchObject({ created: 5, collectionsListed: 2, leftToTheirOwner: 1 });
    expect(w.target.calendars).toEqual(['Bea', 'Team']);
    expect(w.opened()).toEqual([w.mine, w.team]);
  });

  it('copies all of them where all were chosen, and then has none to say', async () => {
    const w = bea();
    const result = await w.pass({ copyNotOwned: 'all' });
    expect(result).toMatchObject({ created: 6, collectionsListed: 3 });
    expect(result).not.toHaveProperty('leftToTheirOwner');
  });

  it('no longer chosen: its copies stay, and nothing is proposed, whatever its owner deletes', async () => {
    const w = bea();
    await w.pass({ copyNotOwned: [w.team] });
    w.google.remove(w.team, 'team-1');
    w.google.change(w.team, 'team-2', 'Another room');
    w.google.remove(w.mine, 'mine-3');

    for (const _pass of [1, 2, 3, 4]) {
      const result = await w.pass(NONE);
      expect(result.deletions.filter((d) => d.naturalKeyHash !== key('mine-3'))).toEqual([]);
      expect(result.updated).toBe(0);
    }
    // What the pass does conclude is the account's own, as ever.
    const proposed = await w.ledger.listDeletions(TENANT, MAPPING, 'calendar');
    expect(proposed.map((d) => [d.naturalKeyHash, d.evidence])).toEqual([[key('mine-3'), 'reported']]);
    expect(w.target.events.get('Team/team-1')).toBe('Event team-1');
    expect(w.target.events.get('Team/team-2')).toBe('Event team-2');
    for (const uid of ['team-1', 'team-2']) {
      expect((await w.ledger.find(TENANT, MAPPING, 'calendar', key(uid)))?.status).toBe('copied');
    }

    // Chosen again, it reads on from where its own cursor stood.
    const again = await w.pass({ copyNotOwned: [w.team] });
    expect(again).toMatchObject({ created: 0, updated: 1 });
    expect(again.deletions.map((d) => [d.naturalKeyHash, d.evidence])).toEqual([[key('team-1'), 'reported']]);
    expect(w.target.events.get('Team/team-2')).toBe('Another room');
    expect(w.target.events.has('Team/team-1'), 'nothing is removed until somebody applies it').toBe(true);
  });

  it('a migration with no setting copies what it copied, and says nothing of it', async () => {
    const w = bea();
    const result = await w.pass();
    expect(result).toMatchObject({ created: 6, collectionsListed: 3 });
    expect(result).not.toHaveProperty('leftToTheirOwner');
  });

  it('a calendar nobody says the owner of is copied', async () => {
    const w = bea({ bea: undefined, carl: 'reader' });
    expect(await w.pass(NONE)).toMatchObject({ created: 5, leftToTheirOwner: 1 });
    expect(w.target.calendars).toEqual(['Bea', 'Team']);
  });

  it('a task pass reads no such setting: a shared to-do list is copied as it was', async () => {
    const w = bea();
    const result = await runTaskSync({ ...w.deps, calendars: NONE });
    expect(result.collectionsListed).toBe(3);
  });
});

describe('the count before that pass', () => {
  it.each([
    ['none', NONE, 3],
    ['one', { copyNotOwned: ['/caldav/v2/team%40example.com/events'] }, 5],
    ['all', { copyNotOwned: 'all' }, 6],
    ['no setting', undefined, 6],
  ] as const)('promises what the pass copies, with %s of them chosen', async (_chosen, calendars, items) => {
    const w = bea();
    const counted = await w.count(calendars);
    expect(counted.items).toBe(items);
    expect(counted.collections).toBe(3);
    expect((await w.pass(calendars)).created).toBe(items);
  });

  it('lists and counts each one it leaves, with its owner, and nothing of the account’s own', async () => {
    const w = bea();
    const { perCollection } = await w.count({ copyNotOwned: [w.carl] });
    expect(perCollection).toEqual([
      { name: 'Bea', items: 3 },
      { name: 'Team', items: 2, notOwned: { path: w.team, owner: 'anna@example.com', copied: false } },
      { name: 'Carl', items: 1, notOwned: { path: w.carl, owner: 'carl@example.com', copied: true } },
    ]);
    expect((await w.count()).perCollection!.map((c) => c.notOwned)).toEqual([undefined, undefined, undefined]);
  });

  it('counts what the destination already holds only of what is copied', async () => {
    const w = bea();
    const keys: string[] = [];
    await discoverSource<CalendarFolder, RawCalendarEvent>(w.deps.source, {
      notOwned: (calendar) => notOwnedInTheCount(calendar, { copyNotOwned: [w.team] }),
      onNaturalKey: (event) => {
        keys.push(event.item.uid);
        return event.item.uid;
      },
    });
    expect(keys).toEqual(['mine-1', 'mine-2', 'mine-3', 'team-1', 'team-2']);
  });
});
