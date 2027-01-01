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
 * What does not hold is who brought what. Two writes of one event or file at the same moment both hear that nothing was
 * there, and the second goes over the first (2027-01-01: five events of 24). So both passes can count it as theirs, and a
 * file can be refused once. Neither is told here as more than it is.
 *
 * The old accounts are in memory: nothing here is about them.
 *
 * UUID family: `00920038-e29b-41d4-a716-4466554439XX`, built from a prefix.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, type CalendarSource, type ContactSource, type FileSource, type MappingId } from '@openmig/shared';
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

  const theirs = (n: number): string[] => Array.from({ length: SHARED }, (_, i) => `both-${i}`).concat([`own-${n}-1`, `own-${n}-2`]);
  const all = [...new Set([...theirs(0), ...theirs(1)])].sort();
  const always = { tenantId: TENANT, sourceIsAuthorityOnExistence: true, stillTheAuthority: () => Promise.resolve(true), concurrency: 4 } as const;

  /** An old account's one folder of something, with these in it. */
  const folderOf = <T>(items: ReadonlyArray<T>) => ({
    listFolders: () => Promise.resolve([{ path: NAME, name: NAME }]),
    listSince: () => Promise.resolve({ items, nextCursor: { value: '1' } }),
  });
  const events = (n: number): CalendarSource =>
    folderOf(
      theirs(n).map((uid) => {
        const icalendar = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ownpace//Two at once//EN', 'BEGIN:VEVENT', `UID:${uid}`, 'DTSTAMP:20270101T000000Z', 'DTSTART:20270110T100000Z', 'DTEND:20270110T110000Z', `SUMMARY:${uid}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
        return { item: { uid, type: 'event', summary: uid, start: '2027-01-10T10:00:00Z', sourcePath: NAME, icalendar }, icalendar };
      }),
    ) as unknown as CalendarSource;
  const people = (n: number): ContactSource =>
    folderOf(
      theirs(n).map((uid) => {
        const vcard = ['BEGIN:VCARD', 'VERSION:4.0', `UID:${uid}`, `FN:${uid}`, 'END:VCARD', ''].join('\r\n');
        return { item: { uid, type: 'person', name: uid, sourcePath: NAME, vcard, version: '4.0' }, vcard };
      }),
    ) as unknown as ContactSource;
  const files = (n: number): FileSource => {
    const held = theirs(n).map((name) => {
      const content = new TextEncoder().encode(name);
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
    expect(sum('created') + sum('adopted') + sum('failed')).toBe(all.length + SHARED);
    return {
      next: async (): Promise<void> => {
        for (const [n, mappingId] of OLD.entries()) expect(await run(mappingId, n, ledger)).toMatchObject({ created: 0, failed: 0 });
      },
    };
  };

  describe('two old accounts at once, into one Nextcloud', () => {
    it('one calendar, and every event in it once', { timeout: 120_000 }, async () => {
      const { next } = await both((mappingId, n, ledger) =>
        runCalendarSync({ ...always, mappingId, source: events(n), target: new CalDAVTargetWriter(at, { domain: 'calendar', ledger, tenantId: TENANT, mappingId }), ledger, cursors: new MemoryCursorStore() }),
      );
      await next();
      const made = await collectionsOf(readCalendars());
      expect(made).toHaveLength(1);
      const { items } = await readCalendars().listSince(made[0] as Parameters<CalDAVSource['listSince']>[0]);
      expect(items.map((one) => one.item.uid).sort()).toEqual(all);
    });

    it('one address book, and everybody in it once', { timeout: 120_000 }, async () => {
      const { next } = await both((mappingId, n, ledger) =>
        runContactSync({ ...always, mappingId, source: people(n), target: new CardDAVTargetWriter(at, { ledger, tenantId: TENANT, mappingId }), ledger, cursors: new MemoryCursorStore() }),
      );
      await next();
      const made = await collectionsOf(readBooks());
      expect(made).toHaveLength(1);
      const { items } = await readBooks().listSince(made[0] as Parameters<CarddavSource['listSince']>[0]);
      expect(items.map((one) => one.item.uid).sort()).toEqual(all);
    });

    it('one folder in a folder, and every file in it once, whole', { timeout: 120_000 }, async () => {
      const { next } = await both((mappingId, n, ledger) =>
        runFileSync({ ...always, mappingId, source: files(n), target: new WebDAVTargetWriter({ ...at, url: `${NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '')}/files/${USER}` }, { ledger, tenantId: TENANT, mappingId }) as never, ledger, cursors: new MemoryCursorStore() }),
      );
      await next();
      for (const name of all) {
        const answer = await ask('GET', `files/${USER}/${encodeURIComponent(NAME)}/Below/${name}.txt`);
        expect([answer.status, await answer.text()]).toEqual([200, name]);
      }
    });
  });
}
