// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE THE COPY OF A SHARED FILE OR FOLDER IS (workplan 0055 T6), read off our
 * books, and the sharing list that a reading takes the place of (0052 T7).
 *
 * What it would cost if wrong: a press shares what has the name in the new
 * account. That can be another file, which had the name already and which the
 * person never had. And a list that keeps what it once read offers a press for
 * somebody whose access was taken back in the old account since.
 *
 * PGlite as `app_user`, under row security, on the real migration chain.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, fileNaturalKeyHash } from '@openmig/shared';
import { withTenant } from './db.ts';
import type { LedgerDriver } from './driver.ts';
import { readFilesAtTarget, readOpenFileShares, type SharedPath } from './files-at-target.ts';
import { PgLedger } from './ledger.ts';
import { runMigrations } from './migrate.ts';
import { pgliteDriver } from './pglite-driver.ts';

// UUID family 0055f900-…, unused elsewhere in the repo.
const TENANT = '0055f900-e29b-41d4-a716-446655440001';
const OTHER_TENANT = '0055f900-e29b-41d4-a716-446655440002';
const MAPPING = '0055f900-e29b-41d4-a716-446655440005';
const SECOND = '0055f900-e29b-41d4-a716-446655440006';
const THEIRS = '0055f900-e29b-41d4-a716-446655440007';

let driver: LedgerDriver;

async function query(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<Record<string, unknown>>(text, params)).rows;
  } finally {
    conn.release();
  }
}

/** One file's row: its name in the old account, where it went, and how. */
interface Kept {
  readonly status?: string;
  readonly at?: string;
  readonly taken?: string | false | null;
  readonly version?: string;
  /** What the old account calls the file, as a pass keeps it. */
  readonly number?: string;
  /** The folder of the old account that it went to since. */
  readonly wentTo?: string;
  readonly mapping?: string;
  readonly tenant?: string;
}
async function row(name: string, over: Kept = {}) {
  await query(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref, target_version, source_ref_href, moved_to_collection)
     VALUES ($1, $2, 'file', '', $3, $4, $5, $6::jsonb, $7, $8, $9)`,
    [
      over.tenant ?? TENANT,
      over.mapping ?? MAPPING,
      name,
      fileNaturalKeyHash(name),
      over.status ?? 'copied',
      JSON.stringify({ id: over.at ?? name, ...(over.taken === undefined ? {} : { taken: over.taken }) }),
      over.version ?? null,
      over.number ?? null,
      over.wentTo ?? null,
    ],
  );
}

const file = (path: string): SharedPath => ({ path, isContainer: false });
const folder = (path: string): SharedPath => ({ path, isContainer: true });
const where = async (one: SharedPath) => (await withTenant(driver, TENANT, (db) => readFilesAtTarget(db, TENANT, MAPPING, [one])))(one);

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  for (const [tenant, mappings] of [[TENANT, [MAPPING, SECOND]], [OTHER_TENANT, [THEIRS]]] as const) {
    await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'files', 'active')`, [tenant]);
    await query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config) VALUES ($1, $1, 'source', 'dropbox', 'fixture', 'connected', '{}'::jsonb)`,
      [tenant],
    );
    await query(`INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $1, $1, 'src', '')`, [tenant]);
    for (const mapping of mappings) {
      await query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $2, 'active')`, [mapping, tenant]);
    }
  }
}, 120_000);
beforeEach(async () => {
  await query('DELETE FROM item');
  await query('DELETE FROM share_grant');
});
afterAll(async () => {
  await driver?.end();
});

describe('the copy of a shared file', () => {
  it.each([
    ['one that we copied', { status: 'copied' }],
    ['one that we copied and wrote again', { status: 'updated' }],
    ['one that is gone in the old account since', { status: 'deleted_source' }],
    ['the very file, which its owner had there already', { status: 'adopted', taken: false as const }],
    ['our copy, which its owner changed since', { status: 'adopted', version: '"5e1f"' }],
  ])('is where its row says: %s', async (_what, how) => {
    await row('Clients/Plan.pdf', how);
    expect(await where(file('Clients/Plan.pdf'))).toBe('Clients/Plan.pdf');
  });

  it.each([
    ['another file has its name', { status: 'adopted', taken: '"6a4f"' }],
    ['another file has its name, and the old account has it no more', { status: 'adopted', taken: '' }],
    ['a file has its name, and nobody looked which', { status: 'adopted' }],
    ['a pass looked, and nothing has its name there any more', { status: 'adopted', taken: null }],
    ['it could not be copied', { status: 'failed' }],
    ['it was left behind', { status: 'left_behind' }],
    ['it was removed again', { status: 'tombstoned' }],
    ['it has another name since', { status: 'superseded' }],
    ['its copy has no place', { status: 'copied', at: '' }],
  ])('is nowhere where %s', async (_why, how) => {
    await row('Clients/Plan.pdf', how);
    expect(await where(file('Clients/Plan.pdf'))).toBeUndefined();
    expect(await where(folder('Clients'))).toBeUndefined();
  });

  it('is nowhere without a row, and not where another migration or another organisation has one', async () => {
    await row('Plan.pdf', { mapping: SECOND });
    await row('Plan.pdf', { mapping: THEIRS, tenant: OTHER_TENANT });
    expect(await where(file('Plan.pdf'))).toBeUndefined();
  });

  it('stands under the old name where the file was renamed after the switch', async () => {
    await row('Clients/Plan 2027.pdf', { at: 'Clients/Plan.pdf' });
    expect(await where(file('Clients/Plan 2027.pdf'))).toBe('Clients/Plan.pdf');
  });

  it('is that of another file where the old account has two numbers for the one name', async () => {
    await row('Agenda.pdf', { number: 'd-ada' });
    const ask = (one: SharedPath) =>
      withTenant(driver, TENANT, async (db) => {
        const at = await readFilesAtTarget(db, TENANT, MAPPING, [one]);
        return [at(one), at.anotherHasItsName(one)];
      });
    expect(await ask({ ...file('Agenda.pdf'), number: 'd-erik' })).toEqual([undefined, true]);
    expect(await ask({ path: 'Agenda.pdf', number: 'd-erik' })).toEqual([undefined, true]);
    for (const same of [{ ...file('Agenda.pdf'), number: 'd-ada' }, file('Agenda.pdf')]) expect(await ask(same)).toEqual(['Agenda.pdf', false]);
    // Of what has no copy it is not said, and of a folder there is no number.
    expect(await ask({ ...file('Will.pdf'), number: 'd-erik' })).toEqual([undefined, false]);
    await row('Choir/Songs.pdf', { number: 'd-songs' });
    expect(await ask({ ...folder('Choir'), number: 'd-erik' })).toEqual(['Choir', false]);
  });

  it.each([
    ['none', undefined],
    ['its path, as an early release kept it', 'Choir/Agenda.pdf'],
    ['its path at the top of the account', 'Agenda.pdf'],
    ['the address of a file on a WebDAV', '/remote.php/dav/files/ada/Agenda.pdf'],
  ])('is told by the name alone where our books have no number of it: %s', async (_what, number) => {
    await row('Agenda.pdf', number === undefined ? {} : { number });
    expect(await where({ ...file('Agenda.pdf'), number: 'd-erik' })).toBe('Agenda.pdf');
  });
});

describe('the copy of a shared folder', () => {
  it('is the folder of its name, where at least one file in it or below it has a copy there', async () => {
    await row('Clients/Ada/2026/Plan.pdf');
    await row('Clients/Notes.txt', { status: 'failed' });
    expect(await where(folder('Clients'))).toBe('Clients');
    expect(await where(folder('Clients/Ada/2026'))).toBe('Clients/Ada/2026');
  });

  it('is nowhere for one that only begins with the same letters, or that holds nothing of ours', async () => {
    await row('Clients 2026/Plan.pdf');
    for (const name of ['Clients', 'Clients 20', 'Choir', 'clients 2026']) expect(await where(folder(name))).toBeUndefined();
  });

  it('and it is said which of the two it is: none of that name, or one that holds other files', async () => {
    const holdsOthers = (one: SharedPath) =>
      withTenant(driver, TENANT, async (db) => {
        const at = await readFilesAtTarget(db, TENANT, MAPPING, [one]);
        return [at(one), at.holdsOtherFiles(one)];
      });
    await row('Choir/Songs.pdf');
    expect(await holdsOthers(folder('Choir'))).toEqual(['Choir', false]);
    expect(await holdsOthers(folder('Attic'))).toEqual([undefined, false]);
    await row('Board/Minutes.pdf', { at: 'Choir/Minutes.pdf' });
    expect(await holdsOthers(folder('Choir'))).toEqual([undefined, true]);
    expect(await holdsOthers(file('Choir'))).toEqual([undefined, false]);
  });

  it('is nowhere where it was renamed after the switch: its copies stand under the old name, and that can be another folder’s by now', async () => {
    await row('Choir 2027/Songs.pdf', { at: 'Choir/Songs.pdf' });
    for (const name of ['Choir 2027', 'Choir']) expect(await where(folder(name))).toBeUndefined();
    // A new one with the old name: whoever had the one never had what is in the other.
    await row('Choir/Board only.pdf');
    for (const name of ['Choir 2027', 'Choir']) expect(await where(folder(name))).toBeUndefined();
  });

  it('is nowhere where a part of it stands elsewhere: a press would share the rest alone', async () => {
    await row('Choir 2027/Songs.pdf', { at: 'Choir/Songs.pdf' });
    await row('Choir 2027/Programme.pdf');
    expect(await where(folder('Choir 2027'))).toBeUndefined();
    await query('DELETE FROM item');
    await row('Choir/Songs.pdf');
    await row('Choir/Old/Notes.pdf', { at: 'Attic/Notes.pdf' });
    expect(await where(folder('Choir'))).toBeUndefined();
  });

  it('is nowhere where the copy of a file from another folder stands in it, also of one that went there since', async () => {
    await row('Choir/Songs.pdf');
    await row('Board/Minutes.pdf', { at: 'Choir/Minutes.pdf' });
    expect(await where(folder('Choir'))).toBeUndefined();
    // Nor where the last try to write that one over failed: the copy of before stands there.
    await query(`UPDATE item SET status = 'failed' WHERE natural_key = 'Board/Minutes.pdf'`);
    expect(await where(folder('Choir'))).toBeUndefined();
    // What we took away there ourselves is no more in it, and what another file's name kept out never was.
    await query(`UPDATE item SET status = 'tombstoned' WHERE natural_key = 'Board/Minutes.pdf'`);
    await row('Board/Cv.pdf', { status: 'adopted', taken: '"6a4f"', at: 'Choir/Cv.pdf' });
    expect(await where(folder('Choir'))).toBe('Choir');
    await query('DELETE FROM item');
    await row('Choir/Songs.pdf');
    await row('Choir/Minutes.pdf', { wentTo: 'Board' });
    expect(await where(folder('Choir'))).toBeUndefined();
    // Within the folder itself it goes where it likes, and a name within it is its own.
    await query(`UPDATE item SET moved_to_collection = 'Choir/Old' WHERE natural_key = 'Choir/Minutes.pdf'`);
    await row('Choir/Songs 2027.pdf', { at: 'Choir/Songs of May.pdf' });
    expect(await where(folder('Choir'))).toBe('Choir');
  });

  it('is one folder however the accents of its name are written, in the old account or there', async () => {
    const [letter, two] = ['Caf\u00e9', 'Cafe\u0301'];
    await row(`${two}/Menu.pdf`, { at: `${letter}/Menu.pdf` });
    await row(`${two}/Wine.pdf`);
    expect(await where(folder(two))).toBe(two);
    await row('Kitchen/Salaries.pdf', { at: `${letter}/Salaries.pdf` });
    expect(await where(folder(two))).toBeUndefined();
  });

  it('is looked for as a file and as a folder where the old account did not say which', async () => {
    await row('Songs/One.pdf');
    await row('Plan.pdf');
    expect([await where({ path: 'Songs' }), await where({ path: 'Plan.pdf' }), await where({ path: 'Will.pdf' })]).toEqual(['Songs', 'Plan.pdf', undefined]);
  });
});

describe('the list that a reading takes the place of', () => {
  const grant = (on: string, over: { grantee?: string; hash?: string; subject?: string; itemKey?: string; role?: string } = {}) => ({
    grantHash: over.hash ?? `hash of ${on}`,
    subject: over.subject ?? 'drive_item',
    onLabel: on,
    grantee: over.grantee ?? 'bram@example.org',
    role: over.role ?? 'editor',
    viaLink: false,
    raw: '{}',
    verdict: 'clean' as const,
    verdictTarget: 'a share',
    ...(over.itemKey === undefined ? {} : { itemKey: over.itemKey }),
  });
  const reading = (grants: ReadonlyArray<ReturnType<typeof grant>>, replaced?: string[], mapping = MAPPING, notCopied?: string[]) =>
    withTenant(driver, TENANT, (db) => new PgLedger(db).upsertShareGrants(asTenantId(TENANT), asMappingId(mapping), grants, replaced, notCopied));
  const settle = (on: string, state = 'done_manual') =>
    query(`UPDATE share_grant SET state = $2, decided_by = 'ada', decided_at = now() WHERE on_label = $1`, [on, state]);
  const list = async (mapping = MAPPING) =>
    (await query(`SELECT on_label, state FROM share_grant WHERE mapping_id = $1 ORDER BY on_label`, [mapping])).map((r) => `${r['on_label']}: ${r['state']}`);

  it('loses the open rows that this reading did not bring, and keeps each that somebody answered', async () => {
    await reading([grant('Choir'), grant('Plan.pdf'), grant('Will.pdf'), grant('Notes.txt')]);
    await settle('Will.pdf');
    await settle('Notes.txt', 'skipped');
    expect(await reading([grant('Choir')], ['drive_item'])).toBe(1);
    expect(await list()).toEqual(['Choir: open', 'Notes.txt: skipped', 'Will.pdf: done_manual']);
  });

  it('loses all of them where nothing is shared any more', async () => {
    await reading([grant('Choir'), grant('Plan.pdf')]);
    expect(await reading([], ['drive_item'])).toBe(0);
    expect(await list()).toEqual([]);
  });

  it('loses none of a data type that has switched by the time it is written: each stays as it was called, and what is new is added', async () => {
    await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'file', true), ($1, $2, 'calendar', true)`, [TENANT, MAPPING]);
    await query(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1, $2, 'file', 'cutover', now()), ($1, $2, 'calendar', 'active', now())`,
      [TENANT, MAPPING],
    );
    try {
      await reading([grant('Choir'), grant('Plan.pdf', { itemKey: 'd-1' }), grant('Work', { subject: 'calendar' }), grant('Home', { subject: 'calendar' })]);
      // The old account is being cleared out: one file left, under another name, and one that is new on the list.
      await reading([grant('Old/Plan.pdf', { itemKey: 'd-1' }), grant('Will.pdf'), grant('Work', { subject: 'calendar' })], ['drive_item', 'calendar']);
      expect(await list()).toEqual(['Choir: open', 'Plan.pdf: open', 'Will.pdf: open', 'Work: open']);
      // What the migration does not copy has no switch. It goes at any time.
      await reading([], [], MAPPING, ['calendar']);
      expect(await list()).toEqual(['Choir: open', 'Plan.pdf: open', 'Will.pdf: open']);
    } finally {
      await query('DELETE FROM path_lifecycle');
      await query('DELETE FROM scope_selection');
    }
  });

  it('loses none of a kind that was not read whole, nor of another migration', async () => {
    await reading([grant('Choir'), grant('Work', { subject: 'calendar' })]);
    await reading([grant('Choir')], undefined, SECOND);
    await reading([], ['calendar']);
    expect([await list(), await list(SECOND)]).toEqual([['Choir: open'], ['Choir: open']]);
  });

  it('knows a thing under its new name by what the old account calls it, so an answer stays an answer', async () => {
    // As an earlier release stored a file of Google Drive, by its bare name.
    await reading([grant('Budget', { itemKey: 'd-1' }), grant('Minutes', { itemKey: 'd-2' })]);
    await settle('Budget');
    expect(await reading([grant('Work/Budget', { itemKey: 'd-1' }), grant('Work/Minutes', { itemKey: 'd-2' })], ['drive_item'])).toBe(1);
    expect(await list()).toEqual(['Work/Budget: done_manual', 'Work/Minutes: open']);
  });

  it('and by its word, where this release says more behind it', async () => {
    await reading([grant('Work', { itemKey: 'd-1', grantee: 'example.org', role: 'reader' })]);
    await settle('Work', 'skipped');
    const now = { itemKey: 'd-1', grantee: 'example.org', role: 'reader (domain)', hash: 'another' };
    expect(await reading([grant('Work', now)], ['drive_item'])).toBe(0);
    expect(await query('SELECT role, state FROM share_grant')).toEqual([{ role: 'reader (domain)', state: 'skipped' }]);
    // Another right of the same person is another row.
    expect(await reading([grant('Work', now), grant('Work', { ...now, role: 'writer', hash: 'a third' })], ['drive_item'])).toBe(1);
  });

  it('asks a press only for what is open, a file or a folder, and no link', async () => {
    await reading([grant('Choir', { itemKey: '/choir' }), grant('Plan.pdf'), grant('Work', { subject: 'calendar' })]);
    await settle('Plan.pdf');
    const [{ id }] = (await query(`SELECT id FROM share_grant WHERE on_label = 'Choir'`)) as [{ id: string }];
    const open = (only?: string) => withTenant(driver, TENANT, (db) => readOpenFileShares(db, TENANT, MAPPING, only));
    expect(await open()).toEqual([{ onLabel: 'Choir', raw: '{}', itemKey: '/choir' }]);
    expect(await open(id)).toEqual([{ onLabel: 'Choir', raw: '{}', itemKey: '/choir' }]);
    expect(await open('no such row')).toEqual([]);
  });
});
