// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO A CALENDAR WAS SHARED WITH, CARRIED OVER (workplan 0171 T7), on the
 * appliance: the managed edition's rules
 * (`apps/api/src/routes/migrations/a-calendar-shared-again.unit.test.ts`), on
 * the real appliance on PGlite, between two stand-in Nextclouds.
 *
 * What is the appliance's own is where it reads things from: the source and
 * the destination of its calendars stand in the mapping file, a Nextcloud is
 * known there by its address alone, and a mapping whose file copies no
 * calendars says so.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import { shareRefusalSaid } from '@openmig/shared';
import {
  FakeNextcloudCalendars,
  calendarOf,
  onLoopback,
} from '../../../packages/connectors/src/__testing__/nextcloud-calendars-fake.ts';
import { start, type SelfhostHandle } from './index.ts';
import { mappingSeed, uuidFromString } from './config-dir.ts';

// UUID family 0171a800-…, unused elsewhere in the repo.
const TENANT = '0171a800-e29b-41d4-a716-446655440001';
const MAPPING = '0171a800-e29b-41d4-a716-446655440002';
const FILES_ONLY = '0171a800-e29b-41d4-a716-446655440003';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

const old = new FakeNextcloudCalendars(
  [{ name: 'bea' }, { name: 'anna' }, { name: 'carl' }],
  [
    calendarOf('bea', 'family', { 'users/anna': 'read-write', 'users/carl': 'read' }, 'Family'),
    calendarOf('anna', 'rota', { 'users/bea': 'read' }, 'Rota'),
  ],
);
const there = calendarOf('bea', 'gezin-2', {}, 'Gezin');
const cloud = new FakeNextcloudCalendars([{ name: 'bea' }, { name: 'anna' }], [there]);
let oldSite: Awaited<ReturnType<typeof onLoopback>>;
let newSite: Awaited<ReturnType<typeof onLoopback>>;

beforeAll(async () => {
  vi.stubEnv('OWNPACE_TEST_CLOUD_PASSWORD', old.password);
  oldSite = await onLoopback(old);
  newSite = await onLoopback(cloud);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await oldSite.close();
  await newSite.close();
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

const side = (type: 'caldav' | 'webdav', origin: string, path = '/remote.php/dav') => ({
  type,
  url: `${origin}${path}`,
  user: 'bea',
  auth: { kind: 'login', passwordFromEnv: 'OWNPACE_TEST_CLOUD_PASSWORD' },
});

/** The calendars from the old Nextcloud to the new one; and a second mapping of files alone. */
function configDir(): string {
  const dir = tempDir('ownpace-calendars-cfg-');
  const write = (mappingId: string, domains: object, type: 'caldav' | 'webdav') =>
    writeFileSync(
      join(dir, `${mappingId}.json`),
      JSON.stringify({
        tenantId: TENANT,
        mappingId,
        schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
        source: side(type, oldSite.origin),
        target: side(type, newSite.origin),
        domains,
      }),
    );
  write(MAPPING, { calendar: { enabled: true, source: side('caldav', oldSite.origin), target: side('caldav', newSite.origin) } }, 'caldav');
  const files = (origin: string) => side('webdav', origin, '/remote.php/dav/files/bea/');
  write(FILES_ONLY, { files: { enabled: true, source: files(oldSite.origin), target: files(newSite.origin) } }, 'webdav');
  return dir;
}

async function boot(cfg: string, dataDir: string): Promise<{ handle: SelfhostHandle; base: string }> {
  const handle = await start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: '127.0.0.1' });
  return { handle, base: `http://127.0.0.1:${handle.port}` };
}

async function asTheDatabase(dataDir: string, statements: ReadonlyArray<readonly [string, unknown[]]>) {
  const driver = pgliteDriver({ dataDir });
  const conn = await driver.acquire();
  try {
    for (const [text, params] of statements) await conn.query(text, params);
  } finally {
    conn.release();
    await driver.end();
  }
}

interface Row {
  id: string;
  onLabel: string;
  grantee?: string;
  verdict: string;
  verdictTarget: string;
  verdictTargetNl: string;
  state: string;
}

describe('who a calendar was shared with, on the appliance', () => {
  it('is read when asked, judged by where it goes, and shared again on a press after the switch', async () => {
    const cfg = configDir();
    const dataDir = tempDir('ownpace-calendars-db-');
    let booted = await boot(cfg, dataDir);
    const ask = async (path: string, body?: object) => {
      const res = await fetch(`${booted.base}${path}`, {
        method: body ? 'POST' : 'GET',
        ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    };
    const rows = async () => (await ask(`/mappings/${MAPPING}/sharing`)).body.grants as Row[];
    /** What the list says waits, so that the page offers no such press (workplan 0052 T10). */
    const waiting = async () => (await ask(`/mappings/${MAPPING}/sharing`)).body.beforeCutover;
    const rowOf = async (grantee: string) => (await rows()).find((r) => r.grantee === grantee)!;
    const apply = async (row: Row, body: object = {}) => ask(`/mappings/${MAPPING}/sharing/${row.id}/decision`, { action: 'apply', ...body });

    try {
      // Never started, so that no pass runs beside the test: the list is read all the same.
      const scanned = await ask(`/mappings/${MAPPING}/sharing/rescan`, {});
      expect(scanned.status).toBe(200);
      expect((scanned.body.blindSpots as string[]).join(' ')).not.toMatch(/calendar/i);
      // Bea's own calendar alone: nobody asked her to share Anna's.
      expect((await rows()).map((r) => [r.onLabel, r.grantee, r.verdict, r.verdictTargetNl]).sort()).toEqual([
        ['Family', 'anna', 'clean', 'een Nextcloud-deling van deze agenda, met schrijfrechten'],
        ['Family', 'carl', 'clean', 'een Nextcloud-deling van deze agenda, alleen lezen'],
      ]);
      expect((await apply(await rowOf('anna'))).body.error).toBe('not_cut_over');
      expect(await waiting()).toEqual(['calendar']);

      const none = await ask(`/mappings/${FILES_ONLY}/sharing/rescan`, {});
      expect((none.body.blindSpots as string[]).join(' ')).toContain('This migration does not copy calendars');

      const report = await (await fetch(`${booted.base}/permissions/report?mailbox=bea@example.org`)).text();
      expect(report).toContain('calendar sharing is read for one migration');
    } finally {
      await booted.handle.stop();
    }

    await asTheDatabase(dataDir, [
      [
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref)
         VALUES ($1, $2, 'calendar', '/remote.php/dav/calendars/bea/family/', 'uid-1', 'uid-1', 'copied', '{"id": "/calendars/bea/gezin-2/uid-1.ics"}'::jsonb)`,
        [TENANT, ROW],
      ],
      [`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [ROW]],
    ]);
    booted = await boot(cfg, dataDir);
    try {
      expect(await waiting()).toEqual([]);
      expect(await apply(await rowOf('anna'))).toMatchObject({ status: 200, body: { grant: { state: 'applied', decidedBy: 'operator' } } });
      expect([...there.shares]).toEqual([['users/anna', 'read-write']]);

      // Nobody there by that name: in our words, in both languages, here too.
      const said = shareRefusalSaid({ kind: 'calendar', why: 'calendarNoAccount' });
      const all = await ask(`/mappings/${MAPPING}/sharing/apply-all`, {});
      expect(all.body).toMatchObject({ applied: [], refused: [{ on: 'Family', grantee: 'carl', reason: said.en, reasonNl: said.nl }] });
      expect((await rowOf('carl')).state).toBe('open');
    } finally {
      await booted.handle.stop();
    }
  }, 120_000);
});
