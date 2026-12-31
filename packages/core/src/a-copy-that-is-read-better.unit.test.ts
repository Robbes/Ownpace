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
 * What the ordinary change does not know is that nobody changed anything. So it is told
 * to nobody as *changed in the old account*, and a copy that is left stays what it was in
 * the ledger: one its owner edited, one whose version we never learned, one that a rewrite
 * would mail guests about, one that stood there already, and all of them after the switch.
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
import { classifyKnownItem } from './domain-sync.ts';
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

/**
 * A new account that guards each copy by its version, as a DAV server does. `silent`: it
 * tells no version, and writes over what is there. `guests`: whose rewrite it would mail.
 * `away`: it refuses every rewrite for now.
 */
function account(kind: { silent?: boolean; guests?: readonly string[]; away?: boolean } = {}) {
  const held = new Map<string, { text: string; version: number }>();
  const asked: string[] = [];
  const writes: string[] = [];
  const target = {
    ensureCalendar: async (folder: { path: string }) => folder.path,
    findCalendarByNaturalKey: async (_calendar: string, uid: string) => (held.has(uid) ? uid : undefined),
    upsertCalendarEvent: async (_calendar: string, raw: RawCalendarEvent, options?: UpsertOptions) => {
      const { uid } = raw.item;
      const there = held.get(uid);
      asked.push(uid);
      if (!options?.overwrite && there) return { targetId: uid, created: false, adopted: true };
      if (options?.overwrite && kind.away) throw new Error('try again later');
      if (options?.overwrite && kind.guests?.includes(uid)) return { targetId: uid, created: false, keptForGuests: true };
      if (options?.overwrite && !there) return { targetId: uid, created: false, goneFromTarget: true };
      if (options?.overwrite && !kind.silent && options.expectedTargetVersion !== `"${there!.version}"`) return { targetId: uid, created: false, conflicted: true };
      held.set(uid, { text: raw.icalendar, version: (there?.version ?? 0) + 1 });
      writes.push(uid);
      return { targetId: uid, created: !there, ...(kind.silent ? {} : { targetVersion: `"${held.get(uid)!.version}"` }) };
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
  return { held, asked, writes, pass, row: (uid: string) => ledger.find(TENANT, MAPPING, 'calendar', calendarNaturalKeyHash(uid)) };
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

  it('stays as its owner made it in the new account since, and is asked for once', async () => {
    const { held, asked, writes, pass, row } = account();
    await pass(source('before'));
    const was = await row('meeting');
    held.set('meeting', { text: 'their own words', version: 7 });
    writes.length = 0;
    // Nothing changed in the old account, so nothing is said to be in conflict with it.
    expect(await pass(source('now'))).toMatchObject({ updated: 1, conflicted: 0, skipped: 2, failed: 0 });
    expect(held.get('meeting')!.text).toBe('their own words');
    expect(writes).toEqual(['party']);
    expect(await row('meeting')).toMatchObject({ status: 'copied', targetId: was!.targetId, targetVersion: was!.targetVersion, sourceVersion: readBetter('"meeting-1"') });
    asked.length = 0;
    expect(await pass(source('now'))).toMatchObject({ updated: 0, conflicted: 0, skipped: 3 });
    expect(asked).toEqual([]);
    // A change in the old account is told as it always was.
    expect(await pass(source('now', ['meeting']))).toMatchObject({ updated: 0, conflicted: 1 });
  });

  it('is not made again where its owner deleted it, nor asked for twice', async () => {
    const { held, asked, pass } = account();
    await pass(source('before'));
    held.delete('meeting');
    const { goneFromTarget = 0, ...rest } = await pass(source('now'));
    expect(goneFromTarget, 'nobody changed anything, so nobody is told').toBe(0);
    expect(rest).toMatchObject({ created: 0, updated: 1, skipped: 2, failed: 0 });
    asked.length = 0;
    await pass(source('now'));
    expect(asked).toEqual([]);
    expect(held.has('meeting')).toBe(false);
  });

  it('is written the next time where the new account refused it, and is its owner’s where they edited it meanwhile', async () => {
    const kind = { away: false };
    const { held, pass, row } = account(kind);
    await pass(source('before'));
    kind.away = true;
    expect(await pass(source('now'))).toMatchObject({ updated: 0, failed: 2 });
    kind.away = false;
    held.set('meeting', { text: 'their own words', version: 7 });
    expect(await pass(source('now'))).toMatchObject({ created: 0, updated: 1, conflicted: 0, failed: 0 });
    expect(held.get('party')!.text).toBe(ical('party', RIGHT));
    expect(held.get('meeting')!.text).toBe('their own words');
    // Not one that failed any more, so nobody is asked what to do with it.
    expect(await row('meeting')).toMatchObject({ status: 'updated', sourceVersion: readBetter('"meeting-1"') });
  });

  it('is left where no version tells whether its owner edited it', async () => {
    const { held, asked, pass } = account({ silent: true });
    await pass(source('before'));
    held.set('meeting', { text: 'their own words', version: 7 });
    asked.length = 0;
    expect(await pass(source('now'))).toMatchObject({ updated: 0, skipped: 3, failed: 0 });
    expect(asked).toEqual([]);
    expect(held.get('meeting')!.text).toBe('their own words');
  });

  it('is left where a rewrite would mail its guests, and nothing is said of a change', async () => {
    const { held, asked, pass } = account({ guests: ['meeting'] });
    await pass(source('before'));
    expect(await pass(source('now'))).toMatchObject({ updated: 1, keptForGuests: 0, skipped: 2 });
    expect(held.get('meeting')!.text).toContain(GLUED);
    asked.length = 0;
    await pass(source('now'));
    expect(asked).toEqual([]);
    expect(await pass(source('now', ['meeting']))).toMatchObject({ updated: 0, keptForGuests: 1 });
  });

  it('goes the way of an address change where its addresses change as well', () => {
    const known = { status: 'copied', sourceVersion: '"1"', addressDigest: null } as const;
    expect(classifyKnownItem(known, readBetter('"1"'), undefined, 'a-digest')).toBe('rewrite-addresses');
    expect(classifyKnownItem(known, '"2"', undefined, 'a-digest')).toBe('rewrite');
    expect(classifyKnownItem(known, readBetter('"2"'), undefined, 'a-digest')).toBe('rewrite');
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
