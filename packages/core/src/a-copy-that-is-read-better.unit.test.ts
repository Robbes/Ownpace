// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A COPY WHOSE EVENT WAS READ WRONGLY IS WRITTEN AGAIN ONCE, AND NOTHING IS SAID TO HAVE
 * CHANGED (0058 T15, 2026-12-31).
 *
 * Copies made before then may have two words glued together, and their events did not
 * change since. The source gives such an event another version (`readBetter`), and a pass
 * writes its copy again as it does for one that changed: guarded, so that a copy which its
 * owner edited in the new account stays as they made it.
 *
 * What the ordinary change does not know is that nobody changed anything. An event that
 * stood in the new account already was never ours, and after the switch nothing is
 * written over. Neither may be told as *changed in the old account*, because it was not.
 */

import { describe, expect, it } from 'vitest';
import {
  asMappingId,
  asTenantId,
  calendarNaturalKeyHash,
  readBetter,
  type CalendarSource,
  type CalendarTargetWriter,
  type RawCalendarEvent,
  type UpsertOptions,
} from '@openmig/shared';
import { runCalendarSync } from './dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('00580015-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00580015-e29b-41d4-a716-446655440002');
const RIGHT = 'tot morgen';
const GLUED = 'totmorgen';

const ical = (uid: string, text: string): string => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:${uid}\r\nSUMMARY:${uid}\r\nDESCRIPTION:${text}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;

/** An old account with three events, of which two were read wrongly by the version before. */
const source = (reader: 'before' | 'now', edited: readonly string[] = []): CalendarSource =>
  ({
    listFolders: async () => [{ path: '/home/', name: 'Home' }],
    listSince: async () => ({
      items: ['meeting', 'party', 'lunch'].map((uid) => {
        const cut = uid !== 'lunch';
        const version = edited.includes(uid) ? `"${uid}-2"` : `"${uid}-1"`;
        const text = cut && reader === 'before' ? GLUED : RIGHT;
        return {
          item: { uid, type: 'event', summary: uid, etag: cut && reader === 'now' ? readBetter(version) : version, sourcePath: `/home/${uid}.ics` },
          icalendar: ical(uid, text),
        } as unknown as RawCalendarEvent;
      }),
      nextCursor: { value: 'token' },
      removed: [],
    }),
  }) as unknown as CalendarSource;

/** A new account that guards each copy by its version, as a DAV server does. */
function account() {
  const held = new Map<string, { text: string; version: number }>();
  const writes: string[] = [];
  const target = {
    ensureCalendar: async (folder: { path: string }) => folder.path,
    findCalendarByNaturalKey: async (_calendar: string, uid: string) => (held.has(uid) ? uid : undefined),
    upsertCalendarEvent: async (_calendar: string, raw: RawCalendarEvent, options?: UpsertOptions) => {
      const { uid } = raw.item;
      const there = held.get(uid);
      if (!options?.overwrite && there) return { targetId: uid, created: false, adopted: true };
      if (options?.overwrite && options.expectedTargetVersion !== `"${there!.version}"`) return { targetId: uid, created: false, conflicted: true };
      held.set(uid, { text: raw.icalendar, version: (there?.version ?? 0) + 1 });
      writes.push(uid);
      return { targetId: uid, created: !there, targetVersion: `"${held.get(uid)!.version}"` };
    },
  } as unknown as CalendarTargetWriter;
  const ledger = new MemoryLedger();
  const pass = (from: CalendarSource, afterTheSwitch = false) =>
    runCalendarSync({
      sourceIsAuthorityOnExistence: !afterTheSwitch,
      stillTheAuthority: async () => !afterTheSwitch,
      tenantId: TENANT,
      mappingId: MAPPING,
      source: from,
      target,
      ledger,
      // Kept by the source, which asks for a whole listing once: here it lists all each time.
      cursors: new MemoryCursorStore(),
    });
  return { held, writes, pass, row: (uid: string) => ledger.find(TENANT, MAPPING, 'calendar', calendarNaturalKeyHash(uid)) };
}

describe('a copy whose event was read wrongly before', () => {
  it('is written again once, and the others are left as they are', async () => {
    const { held, writes, pass } = account();
    await pass(source('before'));
    expect(held.get('meeting')!.text).toContain(GLUED);
    writes.length = 0;

    expect(await pass(source('now'))).toMatchObject({ created: 0, updated: 2, skipped: 1, failed: 0 });
    expect(writes.sort()).toEqual(['meeting', 'party']);
    for (const uid of ['meeting', 'party', 'lunch']) expect(held.get(uid)!.text).toBe(ical(uid, RIGHT));

    writes.length = 0;
    expect(await pass(source('now'))).toMatchObject({ created: 0, updated: 0, skipped: 3, failed: 0 });
    expect(writes).toEqual([]);
  });

  it('stays as its owner made it in the new account since', async () => {
    const { held, writes, pass } = account();
    await pass(source('before'));
    held.set('meeting', { text: 'their own words', version: 7 });
    writes.length = 0;
    expect(await pass(source('now'))).toMatchObject({ updated: 1, conflicted: 1, failed: 0 });
    expect(held.get('meeting')!.text).toBe('their own words');
    expect(writes).toEqual(['party']);
    // And is not tried again.
    expect(await pass(source('now'))).toMatchObject({ updated: 0, conflicted: 0 });
  });

  it('is not one that stood in the new account already, and nothing is said of that', async () => {
    const { held, writes, pass, row } = account();
    held.set('meeting', { text: 'as it stood there', version: 3 });
    await pass(source('before'));
    expect(await row('meeting')).toMatchObject({ status: 'adopted' });
    writes.length = 0;
    expect(await pass(source('now'))).toMatchObject({ updated: 1, changedButAdopted: 0 });
    expect(held.get('meeting')!.text).toBe('as it stood there');
    // One that did change there is still told.
    expect(await pass(source('now', ['meeting']))).toMatchObject({ changedButAdopted: 1 });
  });

  it('is left after the switch, and not said to have changed in the old account', async () => {
    const { held, writes, pass } = account();
    await pass(source('before'));
    writes.length = 0;
    expect(await pass(source('now'), true)).toMatchObject({ updated: 0, changedAfterCutover: 0, skipped: 3 });
    expect(writes).toEqual([]);
    expect(held.get('meeting')!.text).toContain(GLUED);
    // One that did change there is still counted.
    expect(await pass(source('now', ['party']), true)).toMatchObject({ updated: 0, changedAfterCutover: 1, skipped: 2 });
  });
});
