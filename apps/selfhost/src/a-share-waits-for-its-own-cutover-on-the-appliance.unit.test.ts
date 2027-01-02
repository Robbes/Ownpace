// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SHARE WAITS FOR ITS OWN DATA TYPE'S CUTOVER, ON THE APPLIANCE (ADR-0032
 * §5; workplan 0128 T5, slice 6, the owner's D8), on the real appliance on
 * PGlite.
 *
 * Its calendars are cut over on their own while its files keep running: a file
 * share waits for the files' own cutover, one row at a time and in the one-go
 * press. A calendar's share passes at the calendars' own (workplan 0171 T7),
 * and one stored before Ownpace knew which calendar it is on is a person's,
 * whatever is cut over. (The announcement of the shares carried by hand, one
 * wave per data type, is
 * `each-data-type-announced-once-on-the-appliance.unit.test.ts`'s.)
 *
 * The target points at port 1, so a share that passes the gate is refused by
 * the target (`target_refused`): what is under test is the gate, whose own
 * refusal is `not_cut_over`. The list names the kinds that wait
 * (`beforeCutover`, workplan 0052 T10) in the same words as managed's, in the
 * same three states.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NO_COPY_OF_IT_THERE, fileNaturalKeyHash } from '@openmig/shared';
import { pgliteDriver } from '@openmig/ledger';
import { notCutOverReason, notCutOverReasonNl } from '@openmig/core';
import { start, type SelfhostHandle } from './index.ts';
import { mappingSeed, uuidFromString } from './config-dir.ts';

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

// UUID family 0128f900-…, unused elsewhere in the repo.
const TENANT = '0128f900-e29b-41d4-a716-446655440001';
const MAPPING = '0128f900-e29b-41d4-a716-446655440002';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));
const CALENDAR_SHARE = '0128f900-e29b-41d4-a716-446655440011';
const KNOWN_CALENDAR = '0128f900-e29b-41d4-a716-446655440015';
const FILE_SHARE = '0128f900-e29b-41d4-a716-446655440012';
const FOLDER = '0128f900-e29b-41d4-a716-446655440013';
const IN_FOLDER = '0128f900-e29b-41d4-a716-446655440014';
/** A file in a folder whose name ends with a space, which a folder's name may. */
const IN_SPACED_FOLDER = '0128f900-e29b-41d4-a716-446655440016';
const TO_ANNA = { 'anna@example.invalid': 'anna@example.invalid' };

const side = (type: 'caldav' | 'webdav', user: string) => ({
  type,
  url: 'http://127.0.0.1:1/remote.php/dav',
  user,
  auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
});
const domain = (type: 'caldav' | 'webdav') => ({
  enabled: true,
  source: side(type, 'source'),
  target: side(type, 'target'),
});

/** Calendars and files, both on. */
function configDir(): string {
  const dir = tempDir('ownpace-share-cfg-');
  writeFileSync(
    join(dir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: side('caldav', 'source'),
      target: side('caldav', 'target'),
      domains: { calendar: domain('caldav'), files: domain('webdav') },
    }),
  );
  return dir;
}

async function boot(cfg: string, dataDir: string): Promise<{ handle: SelfhostHandle; base: string }> {
  const handle = await start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: '127.0.0.1' });
  return { handle, base: `http://127.0.0.1:${handle.port}` };
}

async function asTheDatabase(dataDir: string, text: string, params: unknown[] = []) {
  const driver = pgliteDriver({ dataDir });
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
    await driver.end();
  }
}

/** The migration's phases, written as a cutover of one data type leaves them. */
async function phases(dataDir: string, status: string, calendar: string, file: string): Promise<void> {
  await asTheDatabase(dataDir, `UPDATE mailbox_mapping SET status = $2 WHERE id = $1`, [ROW, status]);
  await asTheDatabase(dataDir, `UPDATE path_lifecycle SET state = $2 WHERE mapping_id = $1 AND domain = 'calendar'`, [
    ROW,
    calendar,
  ]);
  await asTheDatabase(dataDir, `UPDATE path_lifecycle SET state = $2 WHERE mapping_id = $1 AND domain = 'file'`, [
    ROW,
    file,
  ]);
}

async function post(base: string, path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${base}/mappings/${MAPPING}/sharing/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const apply = (base: string, id: string) => post(base, `${id}/decision`, { action: 'apply' });
/** The kinds of share that the list says wait. */
const waiting = async (base: string): Promise<unknown> =>
  ((await (await fetch(`${base}/mappings/${MAPPING}/sharing`)).json()) as { beforeCutover?: unknown }).beforeCutover;

describe('a share waits for its own data type’s cutover on the appliance', () => {
  it('a file share at the files’ own cutover, a calendar’s at the calendars’, and one of no known calendar never', async () => {
    const cfg = configDir();
    const dataDir = tempDir('ownpace-share-db-');
    let booted = await boot(cfg, dataDir);
    try {
      expect((await fetch(`${booted.base}/mappings/${MAPPING}/start`, { method: 'POST' })).status).toBe(200);
    } finally {
      await booted.handle.stop();
    }
    for (const [id, subject, on, grantee] of [
      [CALENDAR_SHARE, 'calendar', 'Team planning', 'cas@example.invalid'],
      [FILE_SHARE, 'drive_item', 'Projects/budget.xlsx', 'anna@example.invalid'],
    ] as const) {
      await asTheDatabase(
        dataDir,
        `INSERT INTO share_grant (id, tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, raw, verdict, verdict_target)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'read', '{}', 'clean', 'a Nextcloud share')`,
        [id, TENANT, ROW, `hash-${subject}`, subject, on, grantee],
      );
    }
    // Read since: the row says which calendar it is on.
    await asTheDatabase(
      dataDir,
      `INSERT INTO share_grant (id, tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, raw, verdict, verdict_target, item_key)
       VALUES ($1, $2, $3, 'hash-known', 'calendar', 'Family', 'cas@example.invalid', 'read', '{}', 'clean', 'a Nextcloud share', '/family/')`,
      [KNOWN_CALENDAR, TENANT, ROW],
    );
    // A shared folder and a file in it, shared with the same person: one folder press.
    for (const [id, on, itemKey, parentKey, container] of [
      [FOLDER, 'Shared/Photos', 'F', 'root', true],
      [IN_FOLDER, 'Shared/Photos/one.jpg', 'c1', 'F', false],
    ] as const) {
      await asTheDatabase(
        dataDir,
        `INSERT INTO share_grant (id, tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, raw, verdict,
           verdict_target, item_key, parent_key, is_container)
         VALUES ($1, $2, $3, $4, 'drive_item', $5, 'anna@example.invalid', 'read', '{}', 'clean', 'a Nextcloud share',
           $6, $7, $8)`,
        [id, TENANT, ROW, `hash-${itemKey}`, on, itemKey, parentKey, container],
      );
    }
    booted = await boot(cfg, dataDir);
    try {
      expect(await waiting(booted.base), 'nothing is cut over yet').toEqual(['calendar', 'drive_item']);
    } finally {
      await booted.handle.stop();
    }
    // Calendars cut over on their own; the files still run; the migration is active.
    await phases(dataDir, 'active', 'cutover', 'active');

    booted = await boot(cfg, dataDir);
    try {
      expect(await waiting(booted.base)).toEqual(['drive_item']);
      // Its row was stored as one the tool applies, before 2026-12-23, and it is
      // served, counted and refused as a person's.
      const list = (await (await fetch(`${booted.base}/mappings/${MAPPING}/sharing`)).json()) as {
        summary: { openManual: number };
        grants: Array<{ id: string; verdict: string; verdictTargetNl: string }>;
      };
      expect(list.summary.openManual).toBe(1);
      expect(list.grants.find((g) => g.id === CALENDAR_SHARE)).toMatchObject({
        verdict: 'manual',
        verdictTargetNl:
          'lees deze lijst eerst opnieuw in uit het oude account: Ownpace weet nog niet welke agenda dit is. ' +
          'Of deel deze agenda zelf in het nieuwe account, alleen lezen',
      });
      const calendar = await apply(booted.base, CALENDAR_SHARE);
      expect(calendar.status).toBe(409);
      expect(calendar.body.error).toBe('manual_only');
      // In the one shape (workplan 0182 T4): the refusal as `message`.
      expect(calendar.body.message).toContain('share this calendar yourself in the new account, read-only');
      expect(calendar.body).not.toHaveProperty('reason');
      const known = await apply(booted.base, KNOWN_CALENDAR);
      expect(known).toMatchObject({ status: 409, body: { error: 'target_refused' } });

      const file = await apply(booted.base, FILE_SHARE);
      expect(file).toEqual({
        status: 409,
        body: { error: 'not_cut_over', message: notCutOverReason(['drive_item']), messageNl: notCutOverReasonNl(['drive_item']) },
      });

      // The one-go press takes the calendars, whose cutover it is, and leaves the files.
      const press = await post(booted.base, 'apply-all', {});
      expect(press).toMatchObject({ status: 200, body: { applied: [], waitingForCutover: 3 } });
      expect((press.body.refused as Array<{ id: string }>).map((r) => r.id)).toEqual([KNOWN_CALENDAR]);

      const folder = await post(booted.base, 'apply-folder', { parentKey: 'F', confirmed: TO_ANNA });
      expect(folder).toEqual({ status: 409, body: { error: 'not_cut_over', message: notCutOverReason(['drive_item']), messageNl: notCutOverReasonNl(['drive_item']) } });
    } finally {
      await booted.handle.stop();
    }

    // The files cut over too: the migration is in its cutover, not yet done.
    await phases(dataDir, 'cutover', 'cutover', 'cutover');
    // And a share found since, in a folder whose name ends with a space: for a
    // WebDAV source the container's key is that folder's path, space and all.
    await asTheDatabase(
      dataDir,
      `INSERT INTO share_grant (id, tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, raw, verdict,
         verdict_target, item_key, parent_key, is_container)
       VALUES ($1, $2, $3, 'hash-spaced', 'drive_item', 'Team /plan.odt', 'anna@example.invalid', 'read', '{}', 'clean',
         'a Nextcloud share', 'Team /plan.odt', 'Team ', false)`,
      [IN_SPACED_FOLDER, TENANT, ROW],
    );
    // Their copies, as our books have them: only a copy is shared (workplan 0055 T6).
    for (const name of ['Projects/budget.xlsx', 'Shared/Photos/one.jpg', 'Team /plan.odt']) {
      await asTheDatabase(
        dataDir,
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref)
         VALUES ($1, $2, 'file', '', $3, $4, 'copied', jsonb_build_object('id', $3::text))`,
        [TENANT, ROW, name, fileNaturalKeyHash(name)],
      );
    }
    booted = await boot(cfg, dataDir);
    try {
      expect(await waiting(booted.base)).toEqual([]);
      const file = await apply(booted.base, FILE_SHARE);
      expect(file.body.error).toBe('target_refused');
      // The new account was asked, which is nowhere here. It is not our books that have no copy.
      expect(file.body.message).not.toBe(NO_COPY_OF_IT_THERE.en);
      // In the new account's own words, which a Dutch page reads behind a sentence of ours.
      expect(file.body.messageNl).toBe(`Er is niets gedeeld, en de regel blijft open. Het antwoord was: ${file.body.message as string}`);
      const folder = await post(booted.base, 'apply-folder', { parentKey: 'F', confirmed: TO_ANNA });
      expect(folder.status).toBe(200);
      expect((folder.body.refused as Array<{ code: string }>).map((r) => r.code)).toEqual(['target_refused', 'target_refused']);
      // THE KEY AS IT IS STORED (2026-12-27): this door trimmed it, and looked
      // for a group under a key no row has, `no_such_folder` at every press.
      const spaced = await post(booted.base, 'apply-folder', { parentKey: 'Team ', confirmed: TO_ANNA });
      expect(spaced.status, JSON.stringify(spaced.body)).toBe(200);
      expect((spaced.body.refused as Array<{ id: string; code: string }>).map((r) => [r.id, r.code])).toEqual([
        [IN_SPACED_FOLDER, 'target_refused'],
      ]);
      // Without its space it is another folder, which this migration does not have.
      expect(await post(booted.base, 'apply-folder', { parentKey: 'Team', confirmed: TO_ANNA })).toMatchObject({
        status: 404,
        body: { error: 'no_such_folder' },
      });
      expect(await post(booted.base, 'apply-folder', { parentKey: '', confirmed: TO_ANNA })).toMatchObject({
        status: 400,
        body: { error: 'parent_key_required' },
      });
      const press = await post(booted.base, 'apply-all', {});
      expect(press.status).toBe(200);
      expect(press.body).toMatchObject({ applied: [], leftForChecklist: { links: 0, manual: 1 } });
      expect((press.body.refused as Array<{ id: string }>).map((r) => r.id)).not.toContain(CALENDAR_SHARE);
    } finally {
      await booted.handle.stop();
    }
  }, 120_000);
});
