// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * CALENDARS, TASKS AND CONTACTS OF AN ACCOUNT WHOSE NAME IS A MAIL ADDRESS, at a
 * real Nextcloud (2026-12-30).
 *
 * With files, an `@` in a user name was enough to make the check miss every copy
 * (0058 T10): our end and the server spell such an address in two ways, and they
 * were compared as text. Calendars, tasks and contacts go through the same reading
 * of a multistatus. Their sources use the server's own addresses throughout, and no
 * test had tried one of them with such a name: every one against the real server
 * signs in as `testadmin`.
 *
 * So this asks a Nextcloud: two accounts of its own, each with a mail address for a
 * user name, and in the old one a calendar, a task list and an address book whose
 * own names hold a space, an `&` and an accent, beside the ones Nextcloud makes. All
 * of it goes over, the next pass finds nothing left to do, the check finds each copy,
 * and an event that is deleted in the old account goes from the new one on its
 * owner's word.
 *
 * Its first run found something else (2026-12-31). One contact has a birthday, and
 * Nextcloud makes a calendar of those by itself. The old account does not offer that
 * one, and the check of the new one counted it: for each birthday an event "in the new
 * account and not in the old one" (`isKeptByNextcloud`). The example event and the
 * example contact that Nextcloud puts in a new account are taken out first, because
 * what they are differs between its versions.
 *
 * UUID family: `00580001-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId } from '@openmig/shared';
import { applyDeletion } from '../../core/src/apply-deletion.ts';
import { runCalendarSync, runContactSync, runTaskSync } from '../../core/src/dav-sync.ts';
import { runVerification } from '../../core/src/verification.ts';
import { createRealVerificationDeps } from '../../core/src/verification-implementations.ts';
import { CalDAVTargetWriter } from '../../engines/src/caldav-target-writer.ts';
import { CardDAVTargetWriter } from '../../engines/src/carddav-target-writer.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { createLedgerVerificationReader } from '../../ledger/src/verification-queries.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { davEndpointFromCreds } from './dav-endpoint.ts';
import { buildCalendarSource, buildContactSource, buildTaskSource } from './dav-factories.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

const NEXTCLOUD_WEBDAV_URL = process.env.NEXTCLOUD_WEBDAV_URL;
const ADMIN = process.env.NEXTCLOUD_USERNAME || 'testadmin';
const ADMIN_PASSWORD = process.env.NEXTCLOUD_PASSWORD || 'testadmin_password';

if (!NEXTCLOUD_WEBDAV_URL) {
  console.warn('[calendars-and-contacts-of-a-mail-address] Skipping: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
  describe.skip('calendars, tasks and contacts, between accounts named after a mail address (real Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '00580001-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);
  const DAV = NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '');

  const RUN = randomUUID().slice(0, 8);
  const OLD = `old-${RUN}@example.test`;
  const NEW = `new-${RUN}@example.test`;
  /** Long and mixed, for the password policy app Nextcloud ships enabled. */
  const PASSWORD = `${randomBytes(18).toString('base64url')}-Aa1`;

  /** Each item by its UID, with the collection it stands in: Nextcloud's own, and one with a name of its own. */
  const EVENTS = { [`dentist-${RUN}`]: 'personal', [`walk with Zoë & Ömer-${RUN}`]: 'thuis & één' } as const;
  const TASKS = { [`paint-${RUN}`]: 'klussen & één' } as const;
  const CARDS = { [`anna-${RUN}`]: 'contacts', [`Zoë & co-${RUN}`]: 'familie & één' } as const;

  const basic = (user: string): string =>
    `Basic ${Buffer.from(`${user}:${user === ADMIN ? ADMIN_PASSWORD : PASSWORD}`).toString('base64')}`;

  /** One call to Nextcloud's user API as the test admin; it throws when the server does not take it. */
  async function asAdmin(method: string, path: string, form?: Record<string, string>): Promise<void> {
    const answer = await fetch(`${new URL(DAV).origin}/ocs/v2.php/cloud/users${path}?format=json`, {
      method,
      headers: {
        Authorization: basic(ADMIN),
        'OCS-APIRequest': 'true',
        Accept: 'application/json',
        ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      ...(form ? { body: new URLSearchParams(form).toString() } : {}),
    });
    const body = await answer.text();
    if (answer.status !== 200 || !body.includes('"status":"ok"')) {
      throw new Error(`Nextcloud's user API answered ${method} ${path || '/'} with ${answer.status}: ${body.slice(0, 300)}`);
    }
  }

  /** A DAV call of the test's own, as one of the two accounts, at a path under the DAV root. */
  async function dav(user: string, method: string, path: string, type?: string, body?: string): Promise<{ status: number; text: string }> {
    const answer = await fetch(`${DAV}/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method,
      headers: { Authorization: basic(user), ...(type === undefined ? {} : { 'Content-Type': type }) },
      ...(body === undefined ? {} : { body }),
    });
    return { status: answer.status, text: await answer.text() };
  }

  /** What stands in one of an account's collections, by its address: every one but the collection's own, which ends in a `/`. */
  async function objectsIn(user: string, collection: string): Promise<string[]> {
    const listing = await fetch(`${DAV}/${collection.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'PROPFIND',
      headers: { Authorization: basic(user), Depth: '1' },
    });
    expect(listing.status, collection).toBe(207);
    return [...(await listing.text()).matchAll(/<(?:\w+:)?href>([^<]*[^/<])<\//gi)].map(([, href]) => href!);
  }

  /**
   * What Nextcloud puts in a new account by itself, taken out of one of its collections. By no ending
   * in `.ics` or `.vcf`: version 34 calls its example contact by a name without one.
   */
  async function emptied(user: string, collection: string): Promise<void> {
    for (const href of await objectsIn(user, collection)) {
      const gone = await fetch(new URL(href, DAV), { method: 'DELETE', headers: { Authorization: basic(user) } });
      expect(gone.status, href).toBe(204);
    }
    expect(await objectsIn(user, collection), collection).toEqual([]);
  }

  const ics = (component: 'VEVENT' | 'VTODO', uid: string): string =>
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Ownpace//test//EN',
      `BEGIN:${component}`,
      `UID:${uid}`,
      'DTSTAMP:20261230T100000Z',
      ...(component === 'VEVENT' ? ['DTSTART:20270105T090000Z', 'DTEND:20270105T100000Z'] : ['STATUS:NEEDS-ACTION']),
      `SUMMARY:${uid}`,
      `END:${component}`,
      'END:VCALENDAR',
      '',
    ].join('\r\n');
  const vcf = (uid: string): string =>
    ['BEGIN:VCARD', 'VERSION:3.0', `UID:${uid}`, `FN:${uid}`, `N:${uid};;;;`, ...(uid.startsWith('anna') ? ['BDAY:1980-05-01'] : []), 'END:VCARD', ''].join('\r\n');

  const madeCalendar = (component: 'VEVENT' | 'VTODO', name: string): string =>
    `<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>${name.replace('&', '&amp;')}</d:displayname><c:supported-calendar-component-set><c:comp name="${component}"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`;
  const madeBook = (name: string): string =>
    `<?xml version="1.0"?><d:mkcol xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:set><d:prop><d:resourcetype><d:collection/><c:addressbook/></d:resourcetype><d:displayname>${name.replace('&', '&amp;')}</d:displayname></d:prop></d:set></d:mkcol>`;

  describe('calendars, tasks and contacts, between accounts named after a mail address (real Nextcloud)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);
    const from = davEndpointFromCreds('source', { url: `${DAV}/` }, { username: OLD, password: PASSWORD });
    const to = davEndpointFromCreds('target', { url: `${DAV}/` }, { username: NEW, password: PASSWORD }, 'nextcloud');
    const written = { ledger, tenantId: TENANT, mappingId: MAPPING };
    /** The new account's three ends, as `dav-factories.ts` builds them, by class so that the check can read them back. */
    const ends = () => ({
      calendar: new CalDAVTargetWriter(to, { ...written, domain: 'calendar' }),
      tasks: new CalDAVTargetWriter(to, { ...written, domain: 'task' }),
      contacts: new CardDAVTargetWriter(to, written),
    });

    /** One pass of the three data types, each as a deployment puts it together. */
    async function pass() {
      const shared = { ...written, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };
      const end = ends();
      return {
        calendar: await runCalendarSync({ ...shared, source: buildCalendarSource(from), target: end.calendar }),
        tasks: await runTaskSync({ ...shared, source: buildTaskSource(from), target: end.tasks }),
        contacts: await runContactSync({ ...shared, source: buildContactSource(from), target: end.contacts }),
      };
    }

    const check = () =>
      runVerification(
        createRealVerificationDeps({
          tenantId: TENANT,
          mappingId: MAPPING,
          config: {
            checksumSamplePercentage: 100,
            minSampleSize: 10,
            maxSampleSize: 1000,
            requiredMatchPercentage: 0.99,
            maxDiscrepancyPercentage: 0.01,
            verifyMail: false,
            verifyCalendar: true,
            verifyContacts: true,
            verifyFiles: false,
            verifyTasks: true,
          },
          verificationReader: createLedgerVerificationReader({ db }),
          targetReindexers: ends(),
        }),
      );

    beforeAll(async () => {
      await seedMigration(db.$pool, P, { source: { kind: 'caldav' }, target: { kind: 'nextcloud' } });
      for (const user of [OLD, NEW]) {
        await asAdmin('POST', '', { userid: user, password: PASSWORD });
        // Its first request makes the account, its calendar and its address book.
        expect((await dav(user, 'PROPFIND', `principals/users/${user}/`)).status, user).toBe(207);
        await emptied(user, `calendars/${user}/personal/`);
        await emptied(user, `addressbooks/users/${user}/contacts/`);
      }
      expect((await dav(OLD, 'MKCALENDAR', `calendars/${OLD}/thuis & één/`, 'application/xml', madeCalendar('VEVENT', 'Thuis & één'))).status).toBe(201);
      expect((await dav(OLD, 'MKCALENDAR', `calendars/${OLD}/klussen & één/`, 'application/xml', madeCalendar('VTODO', 'Klussen & één'))).status).toBe(201);
      expect((await dav(OLD, 'MKCOL', `addressbooks/users/${OLD}/familie & één/`, 'application/xml', madeBook('Familie & één'))).status).toBe(201);
      for (const [uid, where] of Object.entries(EVENTS)) expect((await dav(OLD, 'PUT', `calendars/${OLD}/${where}/${uid}.ics`, 'text/calendar', ics('VEVENT', uid))).status, uid).toBe(201);
      for (const [uid, where] of Object.entries(TASKS)) expect((await dav(OLD, 'PUT', `calendars/${OLD}/${where}/${uid}.ics`, 'text/calendar', ics('VTODO', uid))).status, uid).toBe(201);
      for (const [uid, where] of Object.entries(CARDS)) expect((await dav(OLD, 'PUT', `addressbooks/users/${OLD}/${where}/${uid}.vcf`, 'text/vcard', vcf(uid))).status, uid).toBe(201);
    }, 120_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      for (const user of [OLD, NEW]) await asAdmin('DELETE', `/${encodeURIComponent(user)}`);
    }, 120_000);

    it('go over whole, and the next pass finds nothing left to do', async () => {
      const first = await pass();
      expect(first.calendar).toMatchObject({ created: 2, failed: 0 });
      expect(first.tasks).toMatchObject({ created: 1, failed: 0 });
      expect(first.contacts).toMatchObject({ created: 2, failed: 0 });
      for (const done of Object.values(first)) expect(done.unreadCollections ?? []).toEqual([]);
      const next = await pass();
      for (const done of Object.values(next)) expect(done).toMatchObject({ created: 0, updated: 0, failed: 0, moves: [], deletions: [] });
    }, 120_000);

    it('are all found again by the check, and nobody is kept from switching over', async () => {
      const result = await check();
      expect(result.calendar).toMatchObject({ sourceCount: 2, targetCount: 2, missingOnTarget: 0, extraOnTarget: 0 });
      expect(result.tasks).toMatchObject({ sourceCount: 1, targetCount: 1, missingOnTarget: 0, extraOnTarget: 0 });
      expect(result.contacts).toMatchObject({ sourceCount: 2, targetCount: 2, missingOnTarget: 0, extraOnTarget: 0 });
      expect(result.canProceedToCutover).toBe(true);
    }, 120_000);

    it('lose an event in the new account when it was deleted in the old one and its owner says so', async () => {
      const [, uid] = Object.keys(EVENTS);
      expect((await dav(OLD, 'DELETE', `calendars/${OLD}/thuis & één/${uid}.ics`)).status).toBe(204);
      const { deletions } = (await pass()).calendar;
      expect(deletions).toHaveLength(1);
      expect(deletions[0]).toMatchObject({ evidence: 'reported', confirmed: true });
      const removed = await applyDeletion(
        { tenantId: TENANT, mappingId: MAPPING, domain: 'calendar', ledger, target: ends().calendar, stillTheAuthority: async () => true },
        deletions[0]!.naturalKeyHash,
      );
      expect(removed).toMatchObject({ ok: true });
      const left: string[] = [];
      for await (const entry of ends().calendar.listEntries()) left.push(entry.naturalKey);
      expect(left).toHaveLength(1);
      expect(left[0]).toContain('dentist');
    }, 120_000);
  });
}
