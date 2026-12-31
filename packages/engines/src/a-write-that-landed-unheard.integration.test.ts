// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A WRITE THAT LANDED, AND WHOSE ANSWER NOBODY HEARD, at a real Nextcloud (workplan 0149 T8).
 *
 * The unit tests hold the writers to a stand-in. What the proof rests on is Nextcloud's: that a file keeps the date it
 * was given, to the second, that it answers a second MOVE of the same pieces with a refusal, and that it gives back an event and a card word for word as they were sent.
 * The client here makes each request, and then throws away what was answered to the first write, as a proxy does that has
 * waited long enough.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { FileBody, Ledger, MappingId, RawCalendarEvent, RawContact, RawFileItem, TenantId } from '@openmig/shared';
import { CalDAVTargetWriter } from './caldav-target-writer.ts';
import { CardDAVTargetWriter } from './carddav-target-writer.ts';
import { WebDAVTargetWriter } from './webdav-target-writer.ts';

const NEXTCLOUD_WEBDAV_URL = process.env.NEXTCLOUD_WEBDAV_URL;
const USERNAME = process.env.NEXTCLOUD_USERNAME || 'testadmin';
const PASSWORD = process.env.NEXTCLOUD_PASSWORD || 'testadmin_password';

if (!NEXTCLOUD_WEBDAV_URL) {
  console.warn('[a-write-that-landed-unheard] Skipping: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
  describe.skip('a write that landed unheard (real Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const migration = {
    tenantId: '01490008-e29b-41d4-a716-446655440005' as unknown as TenantId,
    mappingId: '01490008-e29b-41d4-a716-446655440006' as unknown as MappingId,
    ledger: { find: async () => undefined, recordIfAbsent: async () => undefined } as unknown as Ledger,
  };
  const root = NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '');
  const Authorization = `Basic ${Buffer.from(`${USERNAME}:${PASSWORD}`).toString('base64')}`;
  const run = randomUUID().slice(0, 8);
  const FOLDER = `openmig-unheard-${run}`;
  /** Above the 5 MB that Nextcloud asks of a piece. */
  const PIECE = 6 * 1024 * 1024;

  /** Makes every request. The first write after `loseNext` is answered with a 504, whatever the server said. */
  function behindAProxy() {
    let loses = false;
    const answers: string[] = [];
    return {
      answers,
      loseNext: () => void (loses = true),
      async request({ method, url, headers, body }: { method: string; url: string; headers?: Record<string, string>; body?: unknown }) {
        const said = await fetch(url, { method, headers, body, ...(body instanceof ReadableStream ? { duplex: 'half' } : {}) } as RequestInit);
        const text = await said.text();
        const writes = method === 'MOVE' || (method === 'PUT' && !url.includes('/uploads/'));
        if (writes) answers.push(`${method} ${said.status}`);
        if (writes && loses) {
          loses = false;
          return { status: 504, headers: {}, body: 'Gateway Time-out' };
        }
        return { status: said.status, headers: Object.fromEntries(said.headers), body: text };
      },
    };
  }

  const contentOf = (seed: number, size: number): Uint8Array => new Uint8Array(size).map((_, i) => (i * 31 + seed * 7 + (i >> 12)) % 251);
  const streamed = (content: Uint8Array): FileBody => ({ sizeBytes: content.byteLength, open: async () => new Blob([content as Uint8Array<ArrayBuffer>]).stream() as ReadableStream<Uint8Array> });
  const etagOf = async (url: string): Promise<string | undefined> =>
    (await fetch(url, { method: 'HEAD', headers: { Authorization } })).headers.get('etag')?.replace(/^W\//, '').replace(/"/g, '');

  describe('a write that landed unheard (real Nextcloud)', () => {
    beforeAll(async () => {
      expect((await fetch(`${root}/files/${USERNAME}/${FOLDER}`, { method: 'MKCOL', headers: { Authorization } })).status).toBe(201);
    });
    afterAll(async () => {
      await fetch(`${root}/files/${USERNAME}/${FOLDER}`, { method: 'DELETE', headers: { Authorization } });
    });

    it.each([
      ['whole', 5_000, false, ['PUT 201', 'PUT 412'], ['PUT 204', 'PUT 412']],
      ['as a stream', 5_000, true, ['PUT 201', 'PUT 412'], ['PUT 204', 'PUT 412']],
      ['in pieces', PIECE + 12_345, true, ['MOVE 201'], ['MOVE 204']],
    ] as const)('a file that goes up %s is ours, and so it stays when it is changed', async (way, size, asAStream, first, second) => {
      const proxy = behindAProxy();
      const writer = new WebDAVTargetWriter({ url: `${root}/files/${USERNAME}`, username: USERNAME, password: PASSWORD, uploadChunkBytes: PIECE }, { ...migration, httpClient: proxy as never });
      const path = `${FOLDER}/${way}.mp4`;
      const file = (seed: number, modifiedAt: string): RawFileItem => {
        const content = contentOf(seed, size + seed);
        const item = { path, isDirectory: false, size: content.byteLength, modifiedAt, sourceRef: way, mimeType: 'video/mp4' } as RawFileItem['item'];
        return asAStream ? { item, body: streamed(content) } : { item, content };
      };
      const url = `${root}/files/${USERNAME}/${path.split('/').map(encodeURIComponent).join('/')}`;

      proxy.loseNext();
      const made = await writer.upsertFile('', file(1, '2019-07-14T12:00:01Z'));
      expect(proxy.answers.slice(0, first.length)).toEqual(first);
      expect(made).toMatchObject({ created: true, targetVersion: await etagOf(url) });

      proxy.answers.length = 0;
      proxy.loseNext();
      const changed = await writer.upsertFile('', file(2, '2020-01-02T03:04:05Z'), { overwrite: true, expectedTargetVersion: made.targetVersion! });
      expect(proxy.answers.slice(0, second.length)).toEqual(second);
      expect(changed).toMatchObject({ updated: true, targetVersion: await etagOf(url) });
      const there = await fetch(url, { headers: { Authorization } });
      expect(Buffer.from(await there.arrayBuffer()).equals(Buffer.from(contentOf(2, size + 2)))).toBe(true);
    });

    it('an event is ours, and so it stays when it is changed', async () => {
      const uid = `unheard-${run}@example.org`;
      const proxy = behindAProxy();
      const writer = new CalDAVTargetWriter({ url: root, username: USERNAME, password: PASSWORD }, { ...migration, domain: 'calendar', httpClient: proxy as never });
      const calendar = await writer.ensureCalendar({ path: `/unheard-${run}/`, name: `Unheard ${run}` });
      const event = (title: string): RawCalendarEvent => ({
        item: { uid, summary: title, start: '2026-12-01T10:00:00Z', end: '2026-12-01T11:00:00Z', calendar: { path: calendar, name: 'x' }, sourceRef: uid } as unknown as RawCalendarEvent['item'],
        icalendar: `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Ownpace//test//EN\r\nBEGIN:VEVENT\r\nUID:${uid}\r\nDTSTAMP:20261201T090000Z\r\nDTSTART:20261201T100000Z\r\nDTEND:20261201T110000Z\r\nSUMMARY:${title}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`,
      });
      try {
        proxy.loseNext();
        const made = await writer.upsertCalendarEvent(calendar, event('lunch'));
        expect(made).toMatchObject({ created: true });
        expect(made.targetVersion).toBeDefined();
        proxy.loseNext();
        expect(await writer.upsertCalendarEvent(calendar, event('a later lunch'), { overwrite: true, expectedTargetVersion: made.targetVersion! })).toMatchObject({ updated: true });
      } finally {
        // Without this header a deleted calendar keeps its address for a month.
        await fetch(new URL(calendar, root), { method: 'DELETE', headers: { Authorization, 'X-NC-CalDAV-No-Trashbin': '1' } });
      }
    });

    it('a card is ours, and so it stays when it is changed', async () => {
      const uid = `unheard-card-${run}`;
      const proxy = behindAProxy();
      const writer = new CardDAVTargetWriter({ url: root, username: USERNAME, password: PASSWORD }, { ...migration, httpClient: proxy as never });
      const book = await writer.ensureContactFolder({ path: `/unheard-${run}/`, name: `Unheard ${run}` });
      const card = (name: string): RawContact => ({
        item: { uid, fullName: name, sourceRef: uid } as unknown as RawContact['item'],
        vcard: `BEGIN:VCARD\r\nVERSION:3.0\r\nUID:${uid}\r\nFN:${name}\r\nN:${name};;;;\r\nEND:VCARD\r\n`,
      });
      try {
        proxy.loseNext();
        const made = await writer.upsertContact(book, card('Noor'));
        expect(made).toMatchObject({ created: true });
        proxy.loseNext();
        expect(await writer.upsertContact(book, card('Noor Bakker'), { overwrite: true, expectedTargetVersion: made.targetVersion! })).toMatchObject({ updated: true });
      } finally {
        await fetch(new URL(book, root), { method: 'DELETE', headers: { Authorization } });
      }
    });
  });
}
