// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO OLD ACCOUNTS WITH THE SAME CALENDAR, ADDRESS BOOK AND FOLDER, COPIED INTO ONE NEXTCLOUD AT THE SAME TIME
 * (0092 T38, 2027-01-01).
 *
 * Mail needed turns for that (`two-old-accounts-at-once.integration.test.ts`): a mail server takes a second copy of a letter
 * without a word. Of the other data types each write says that nothing may be there yet, and both passes come to make the
 * same calendar, address book and folder. Here a real Nextcloud says whether that holds: each is made once, and everything
 * in it is there once, and whole. And the next passes write nothing and have nothing left to do.
 *
 * Two writes of one event or file at the same moment both heard that nothing was there, and the second went over the first
 * (2027-01-01: five events of 24). With the same content that was nothing. Where the two said something else under one name,
 * one of them was gone, and both passes had it on record as copied. Now they take turns for it (T43). So what the
 * first put there stays, and the other one knows that it is not its own: of a file, that another one has its name (0058
 * T23). And once that name is free, its own comes as well.
 *
 * The old accounts are in memory: nothing here is about them.
 *
 * UUID family: `00920038-e29b-41d4-a716-4466554439XX`, built from a prefix.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, calendarNaturalKeyHash, contactNaturalKeyHash, fileNaturalKeyHash, type CalendarSource, type ContactSource, type DiscoveryDomain, type FileSource, type LedgerRecord, type MappingId } from '@openmig/shared';
import { CalDAVSource } from '../../connectors/src/caldav-source.ts';
import { CarddavSource } from '../../connectors/src/carddav-source.ts';
import { CalDAVTargetWriter } from '../../engines/src/caldav-target-writer.ts';
import { CardDAVTargetWriter } from '../../engines/src/carddav-target-writer.ts';
import { WebDAVTargetWriter } from '../../engines/src/webdav-target-writer.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';
import { runCalendarSync, runContactSync, runFileSync } from './dav-sync.ts';

const NEXTCLOUD_WEBDAV_URL = process.env.NEXTCLOUD_WEBDAV_URL;
const USER = process.env.NEXTCLOUD_USERNAME || 'testadmin';
const PASSWORD = process.env.NEXTCLOUD_PASSWORD || 'testadmin_password';

if (!NEXTCLOUD_WEBDAV_URL) {
  console.warn('[two-old-accounts-at-once] Skipping: Nextcloud not available. Set NEXTCLOUD_WEBDAV_URL to enable.');
  describe.skip('two old accounts at once (Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '00920038-e29b-41d4-a716-4466554439';
  const TENANT = asTenantId(`${P}01`);
  const OLD = [asMappingId(`${P}02`), asMappingId(`${P}03`)];
  const NAME = 'Two at once';
  const SHARED = 24;
  const at = { url: NEXTCLOUD_WEBDAV_URL, username: USER, password: PASSWORD };
  const Authorization = `Basic ${Buffer.from(`${USER}:${PASSWORD}`).toString('base64')}`;

  /** Under one name in both, and not the same in the two. */
  const OTHERS = Array.from({ length: 12 }, (_, i) => `other-${i}`);
  const theirs = (n: number): string[] => Array.from({ length: SHARED }, (_, i) => `both-${i}`).concat(OTHERS, [`own-${n}-1`, `own-${n}-2`]);
  const all = [...new Set([...theirs(0), ...theirs(1)])].sort();
  /** What the thing of that name says in old account `n`. Of another length as well in the two. */
  const says = (name: string, n: number): string => (OTHERS.includes(name) ? `${name} as ${n === 0 ? 'it is at home' : 'the office has it'}` : name);
  const always = { tenantId: TENANT, sourceIsAuthorityOnExistence: true, stillTheAuthority: () => Promise.resolve(true), concurrency: 4 } as const;

  /** An old account's one folder of something, with these in it. */
  const folderOf = <T>(items: ReadonlyArray<T>) => ({
    listFolders: () => Promise.resolve([{ path: NAME, name: NAME }]),
    listSince: () => Promise.resolve({ items, nextCursor: { value: '1' } }),
  });
  const events = (n: number): CalendarSource =>
    folderOf(
      theirs(n).map((uid) => {
        const icalendar = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ownpace//Two at once//EN', 'BEGIN:VEVENT', `UID:${uid}`, 'DTSTAMP:20270101T000000Z', 'DTSTART:20270110T100000Z', 'DTEND:20270110T110000Z', `SUMMARY:${says(uid, n)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
        return { item: { uid, type: 'event', summary: uid, start: '2027-01-10T10:00:00Z', sourcePath: NAME, icalendar }, icalendar };
      }),
    ) as unknown as CalendarSource;
  const people = (n: number): ContactSource =>
    folderOf(
      theirs(n).map((uid) => {
        const vcard = ['BEGIN:VCARD', 'VERSION:4.0', `UID:${uid}`, `FN:${says(uid, n)}`, 'END:VCARD', ''].join('\r\n');
        return { item: { uid, type: 'person', name: uid, sourcePath: NAME, vcard, version: '4.0' }, vcard };
      }),
    ) as unknown as ContactSource;
  const files = (n: number): FileSource => {
    const held = theirs(n).map((name) => {
      const content = new TextEncoder().encode(says(name, n));
      return { item: { path: `${NAME}/Below/${name}.txt`, name: `${name}.txt`, isDirectory: false, size: content.length, modifiedAt: '2026-12-01T10:00:00Z', mimeType: 'text/plain', sourceRef: `id:${name}` }, content };
    });
    return {
      listFolders: () => Promise.resolve([{ path: `${NAME}/Below`, name: 'Below' }]),
      listSince: () => Promise.resolve({ items: held, nextCursor: { value: '1' } }),
      fetch: (item: { path: string }) => Promise.resolve(held.find((one) => one.item.path === item.path)!),
    } as unknown as FileSource;
  };

  const ask = (method: string, path: string, headers: Record<string, string> = {}): Promise<Response> =>
    fetch(`${NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '')}/${path}`, { method, headers: { Authorization, ...headers } });
  const readCalendars = () => new CalDAVSource(at);
  const readBooks = () => new CarddavSource(at as ConstructorParameters<typeof CarddavSource>[0]);
  const collectionsOf = async (source: { listFolders: () => Promise<ReadonlyArray<{ path: string; name?: string }>> }) => (await source.listFolders()).filter(({ name }) => name === NAME);
  const clean = async (): Promise<void> => {
    for (const source of [readCalendars(), readBooks()]) {
      for (const { path } of await collectionsOf(source)) {
        await fetch(new URL(path, NEXTCLOUD_WEBDAV_URL), { method: 'DELETE', headers: { Authorization, 'X-NC-CalDAV-No-Trashbin': '1' } });
      }
    }
    await ask('DELETE', `files/${USER}/${encodeURIComponent(NAME)}`);
  };
  beforeAll(clean, 60_000);
  afterAll(clean, 60_000);

  interface Result {
    readonly created: number;
    readonly adopted: number;
    readonly failed: number;
  }
  /** A pass of each at the same time, and then one of each after the other, with the same books. */
  const both = async (run: (mappingId: MappingId, n: number, ledger: MemoryLedger) => Promise<Result>) => {
    const ledger = new MemoryLedger();
    const passes = await Promise.all(OLD.map((mappingId, n) => run(mappingId, n, ledger)));
    const sum = (what: keyof Result) => passes.reduce((total, pass) => total + pass[what], 0);
    expect(sum('created') + sum('adopted') + sum('failed')).toBe(all.length + SHARED + OTHERS.length);
    return {
      run: (n: number) => run(OLD[n]!, n, ledger),
      /**
       * Of what is not the same in the two, in whose words it is there. One of the two made it, and the other one has it on record
       * as found there. Both had it as made by themselves, and then nobody knew that one of the two was gone.
       */
      whose: async (itemType: DiscoveryDomain, keyOf: (name: string) => string): Promise<ReadonlyArray<{ readonly name: string; readonly words: string; readonly other: LedgerRecord }>> =>
        Promise.all(
          OTHERS.map(async (name) => {
            const rows = await Promise.all(OLD.map((mappingId) => ledger.find(TENANT, mappingId, itemType, keyOf(name))));
            expect(rows.map((row) => row?.status === 'adopted').sort(), name).toEqual([false, true]);
            const by = rows.findIndex((row) => row?.status !== 'adopted');
            return { name, words: says(name, by), other: rows[1 - by]! };
          }),
        ),
      next: async (): Promise<void> => {
        for (const [n, mappingId] of OLD.entries()) expect(await run(mappingId, n, ledger)).toMatchObject({ created: 0, failed: 0 });
      },
    };
  };

  describe('two old accounts at once, into one Nextcloud', () => {
    it('one calendar, and every event in it once, as the first of the two has it', { timeout: 120_000 }, async () => {
      const { next, whose } = await both((mappingId, n, ledger) =>
        runCalendarSync({ ...always, mappingId, source: events(n), target: new CalDAVTargetWriter(at, { domain: 'calendar', ledger, tenantId: TENANT, mappingId }), ledger, cursors: new MemoryCursorStore() }),
      );
      await next();
      const made = await collectionsOf(readCalendars());
      expect(made).toHaveLength(1);
      const { items } = await readCalendars().listSince(made[0] as Parameters<CalDAVSource['listSince']>[0]);
      expect(items.map((one) => one.item.uid).sort()).toEqual(all);
      for (const { name, words } of await whose('calendar', calendarNaturalKeyHash)) expect(items.find((one) => one.item.uid === name)?.icalendar).toContain(`SUMMARY:${words}`);
    });

    it('one address book, and everybody in it once, as the first of the two has them', { timeout: 120_000 }, async () => {
      const { next, whose } = await both((mappingId, n, ledger) =>
        runContactSync({ ...always, mappingId, source: people(n), target: new CardDAVTargetWriter(at, { ledger, tenantId: TENANT, mappingId }), ledger, cursors: new MemoryCursorStore() }),
      );
      await next();
      const made = await collectionsOf(readBooks());
      expect(made).toHaveLength(1);
      const { items } = await readBooks().listSince(made[0] as Parameters<CarddavSource['listSince']>[0]);
      expect(items.map((one) => one.item.uid).sort()).toEqual(all);
      for (const { name, words } of await whose('contact', contactNaturalKeyHash)) expect(items.find((one) => one.item.uid === name)?.vcard).toContain(`FN:${words}`);
    });

    it('one folder in a folder, every file in it once, whole, and the other one of that name once its name is free', { timeout: 120_000 }, async () => {
      const { next, whose, run } = await both((mappingId, n, ledger) =>
        runFileSync({ ...always, mappingId, source: files(n), target: new WebDAVTargetWriter({ ...at, url: `${NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '')}/files/${USER}` }, { ledger, tenantId: TENANT, mappingId }) as never, ledger, cursors: new MemoryCursorStore() }),
      );
      await next();
      const pathOf = (name: string) => `files/${USER}/${encodeURIComponent(NAME)}/Below/${name}.txt`;
      const read = async (name: string) => {
        const answer = await ask('GET', pathOf(name));
        return [answer.status, await answer.text()];
      };
      for (const name of all.filter((one) => !OTHERS.includes(one))) expect(await read(name)).toEqual([200, name]);
      const there = await whose('file', (name) => fileNaturalKeyHash(`${NAME}/Below/${name}.txt`));
      for (const { name, words, other } of there) {
        expect(await read(name)).toEqual([200, words]);
        expect(other.nameTaken, `${name} was not copied for one of the two, and its row says which file has its name`).toMatch(/^\d+ bytes, 20\d\d-/);
      }
      // Its owner gives the one that is there another name, and the next pass of the other old account brings its own.
      const { name, words, other } = there[0]!;
      const moved = await ask('MOVE', pathOf(name), { Destination: `${NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '')}/${pathOf('the first one')}`.replaceAll(' ', '%20') });
      expect(moved.status).toBe(201);
      const n = OLD.indexOf(other.mappingId);
      expect(await run(n)).toMatchObject({ created: 1, failed: 0 });
      expect([await read(name), await read('the%20first%20one')]).toEqual([[200, says(name, n)], [200, words]]);
    });
  });
}
