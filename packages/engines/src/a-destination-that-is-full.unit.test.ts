// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DAV DESTINATION THAT ANSWERS 507 IS FULL (2026-12-23).
 *
 * The calendar and contacts writers state the category of a refused PUT, so
 * the words cannot correct it, and they stated `target_refused` for every
 * status. A 507 (RFC 4918 §11.5, "Insufficient Storage") is a destination with
 * no room left, `target_full`, whose sentence says to make room there. The
 * files writer states none, and its sentence is read for it.
 *
 * Read here as the ledger reads a failed item: the message, the target side,
 * and whatever category the writer stated. And sent once: a 507 is no more a
 * busy server than a 501 is (`dav-retry.ts`).
 */

import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, classifyFailure, statedFailureCategoryOf, type Ledger } from '@openmig/shared';
import { CalDAVTargetWriter, type HttpClient } from './caldav-target-writer.ts';
import { CardDAVTargetWriter } from './carddav-target-writer.ts';
import { WebDAVTargetWriter } from './webdav-target-writer.ts';

const TENANT = asTenantId('0a420000-e29b-41d4-a716-446655440021');
const MAPPING = asMappingId('0a420000-e29b-41d4-a716-446655440022');
const AT = { url: 'https://cloud.example.org/remote.php/dav', username: 'ana', password: 'app-password' };

const emptyLedger = { find: async () => undefined, recordIfAbsent: async () => undefined } as unknown as Ledger;

/** Nextcloud's answer when an account has no room left. */
const NO_ROOM =
  '<?xml version="1.0" encoding="utf-8"?><d:error xmlns:d="DAV:" xmlns:s="http://sabredav.org/ns">' +
  '<s:exception>Sabre\\DAV\\Exception\\InsufficientStorage</s:exception>' +
  '<s:message>Insufficient space in /ana, 5242880 required, 1024 available</s:message></d:error>';

/** The PUTs sent, for the count of them. */
let puts = 0;

/** A DAV server whose every create is answered `status`, and which holds nothing yet. */
function refusing(status: number, body: string): HttpClient {
  puts = 0;
  return {
    request: async ({ method }: { method: string }) => {
      if (method === 'PUT') puts += 1;
      if (method === 'PUT' || method === 'MKCOL') return { status, body, headers: {} };
      if (method === 'HEAD') return { status: 404, body: '', headers: {} };
      return { status: 207, body: '<d:multistatus xmlns:d="DAV:"></d:multistatus>', headers: {} };
    },
  } as HttpClient;
}

const deps = (httpClient: HttpClient) => ({ ledger: emptyLedger, tenantId: TENANT, mappingId: MAPPING, httpClient });
const ICS = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:e1\r\nSUMMARY:s\r\nEND:VEVENT\r\nEND:VCALENDAR';
const VCF = 'BEGIN:VCARD\r\nVERSION:3.0\r\nUID:c1\r\nFN:Ada Example\r\nEND:VCARD';

const WRITES: ReadonlyArray<readonly [string, (client: HttpClient) => Promise<unknown>]> = [
  [
    'an event',
    (client) =>
      new CalDAVTargetWriter(AT, { domain: 'calendar', ...deps(client) }).upsertCalendarEvent('calendars/ana/personal/', {
        item: { uid: 'e1', type: 'event', summary: 's', start: '', sourcePath: '', icalendar: ICS },
        icalendar: ICS,
      }),
  ],
  [
    'a contact',
    (client) =>
      new CardDAVTargetWriter(AT, deps(client)).upsertContact('addressbooks/users/ana/contacts/', {
        item: { uid: 'c1', type: 'person', name: 'Ada Example', sourcePath: '', vcard: VCF, version: '3.0' },
        vcard: VCF,
      } as never),
  ],
  [
    'a file',
    (client) =>
      new WebDAVTargetWriter({ ...AT, url: `${AT.url}/files/ana` }, deps(client)).upsertFile('', {
        item: { path: 'a.txt', isDirectory: false, size: 3, modifiedAt: '2026-12-01T09:00:00Z', sourceRef: 'f1' },
        content: new TextEncoder().encode('abc'),
      }),
  ],
];

async function filedAs(write: (client: HttpClient) => Promise<unknown>, status: number, body: string): Promise<string> {
  const failure: unknown = await write(refusing(status, body)).then(
    () => undefined,
    (err: unknown) => err,
  );
  expect(failure, 'the write went through').toBeInstanceOf(Error);
  return classifyFailure((failure as Error).message, 'target', statedFailureCategoryOf(failure));
}

describe.each(WRITES)('%s the destination has no room for', (_what, write) => {
  it('is filed as a destination that is full, with Nextcloud’s words or none', async () => {
    expect(await filedAs(write, 507, NO_ROOM)).toBe('target_full');
    expect(await filedAs(write, 507, '')).toBe('target_full');
  });

  it('is sent once: the same bytes do not fit a second later', async () => {
    await filedAs(write, 507, NO_ROOM);
    expect(puts).toBe(1);
  });

  it('is told from one the destination refused for another reason', async () => {
    expect(await filedAs(write, 403, '')).toBe('target_refused');
  });
});
