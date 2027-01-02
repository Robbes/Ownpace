// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHICH OTHER MIGRATIONS SHARE A COPY, against a real database (0092 T24, 2026-12-31).
 *
 * Two old accounts can hold one mail, and brought to one new account they have one copy for both. The rule is
 * held to in `packages/core/src/a-copy-for-two-accounts.unit.test.ts`, on a ledger in memory that is told which
 * migration goes where. Here the real one reads that from the accounts, on PGlite as `app_user`, through the
 * real migrations: what counts as one account, and what does not.
 *
 * UUID family 00920024-e29b-41d4-a716-4466554424XX, unused elsewhere in the repo.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { applyDeletion, runShadowPass } from '@openmig/core';
import { asMappingId, asTenantId, naturalKeyHash, placeKeyHash, type RemovalResult } from '@openmig/shared';
import { MemorySource, MemoryTarget } from '../../core/src/__testing__/memory.ts';
import { pgliteDriver, PgCursorStore, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';
import type { PgDatabase } from './db-types.ts';

const P = '00920024-e29b-41d4-a716-4466554424';
const TENANT = asTenantId(`${P}01`);
const OTHERS = asTenantId(`${P}02`);
const MINE = asMappingId(`${P}31`);
const MAIL = '<to-both-addresses@example.org>';
const KEY = naturalKeyHash(MAIL);

let driver: LedgerDriver;
const db = <T>(run: (handle: PgDatabase) => Promise<T>, tenant = TENANT): Promise<T> => withTenant(driver, tenant, run);
async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

/** The accounts: at which provider, and with what address. */
const PROVIDERS = { google: '11', microsoft: '12', google2: '13', soverin: '14', soverin2: '15', soverin3: '16', webdav: '17', webdav2: '18' } as const;
const ACCOUNTS = {
  private: ['21', 'google', 'anna@example.org'],
  work: ['22', 'google', 'a.bakker@example.com'],
  privateOnceMore: ['23', 'google2', 'Anna@Example.org'],
  privateElsewhere: ['24', 'microsoft', 'anna@example.org'],
  nameless: ['25', 'google2', null],
  new: ['26', 'soverin', 'anna@new.example'],
  newOnceMore: ['27', 'soverin2', 'Anna@new.example'],
  another: ['28', 'soverin3', 'bram@new.example'],
  // As the hosted edition writes one down whose sign-in names nobody: with an address that is empty.
  server: ['29', 'webdav', ''],
  anotherServer: ['2a', 'webdav2', ''],
} as const;

/** The migration beside `MINE`, which goes from *private* to *new*. */
async function besideMine(from: keyof typeof ACCOUNTS, to: keyof typeof ACCOUNTS | undefined) {
  const id = asMappingId(`${P}32`);
  // Two between the same two accounts put what they bring in folders of their own, or there is but one.
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, target_folder_prefix, status) VALUES ($1,$2,$3,$4,$5,'active')`, [
    id, TENANT, P + ACCOUNTS[from][0], to ? P + ACCOUNTS[to][0] : null, from === 'private' || from === 'nameless' ? 'Once more' : null,
  ]);
  return id;
}
const row = (mappingId: string, domain: string, key: string, more: Record<string, unknown> = {}) =>
  sql(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, place_of, status, target_ref) VALUES ($1,$2,$3,'A',$4,$5,$6,$7,$8)`,
    [TENANT, mappingId, domain, key, key, more.placeOf ?? null, more.status ?? 'adopted', JSON.stringify(more.target ?? { id: '7', in: 'INBOX' })],
  );

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2), ($3,$4)', [TENANT, 'one copy for two accounts', OTHERS, 'others']);
  for (const [name, id] of Object.entries(PROVIDERS))
    await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,$3,$4,$5,'{}'::jsonb,'connected')`, [
      P + id, TENANT, name.startsWith('soverin') ? 'target' : 'source', name.replace(/\d$/, ''), name,
    ]);
  for (const [id, at, address] of Object.values(ACCOUNTS))
    await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user',$4)`, [P + id, TENANT, P + PROVIDERS[at], address]);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status) VALUES ($1,$2,$3,$4,'active')`, [MINE, TENANT, P + ACCOUNTS.private[0], P + ACCOUNTS.new[0]]);
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
beforeEach(async () => {
  await sql('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
  await sql('DELETE FROM cursor WHERE tenant_id = $1', [TENANT]);
  await sql('DELETE FROM mailbox_mapping WHERE id = $1', [`${P}32`]);
});

const asked = (of: { itemKey: string; orKeys?: string[]; targetId?: string | string[]; sameOldAccountToo?: true }, domain: 'email' | 'file' = 'email') =>
  db((handle) => new PgLedger(handle).copiesOfOtherMigrations(TENANT, MINE, domain, of));

describe('a second migration into the same new account', () => {
  it.each([
    ['of another old account', 'work', 'new', 1],
    ['where the new account was connected twice', 'work', 'newOnceMore', 1],
    ['of an old account with the same address, at another provider', 'privateElsewhere', 'new', 1],
    ['of an old account whose address nobody knows', 'nameless', 'new', 1],
    ['of the same old account', 'private', 'new', 0],
    ['of the same old account, connected twice', 'privateOnceMore', 'new', 0],
    ['that goes to another new account', 'work', 'another', 0],
    ['that has no new account yet', 'work', undefined, 0],
  ] as const)('%s', async (_what, from, to, found) => {
    const other = await besideMine(from, to);
    await row(MINE, 'email', KEY, { status: 'copied' });
    await row(other, 'email', KEY);
    const rows = await asked({ itemKey: KEY });
    expect(rows.map((one) => [one.mappingId, one.targetId, one.targetCollection, one.status])).toEqual(found ? [[other, '7', 'INBOX', 'adopted']] : []);
  });

  it('that has the same email under another key, as the one of several with one Message-ID (0092 T17)', async () => {
    const other = await besideMine('work', 'new');
    await row(other, 'email', 'its own key');
    await row(other, 'email', 'its place', { placeOf: 'its own key', target: { id: '8', in: 'Scans' } });
    expect(await asked({ itemKey: KEY })).toEqual([]);
    expect((await asked({ itemKey: KEY, orKeys: ['its own key'] })).map((one) => one.targetId).sort()).toEqual(['7', '8']);
  });

  it('of the same old account, whose address nobody knows', async () => {
    await sql('UPDATE mailbox_mapping SET source_mailbox_id = $2 WHERE id = $1', [MINE, P + ACCOUNTS.nameless[0]]);
    try {
      const other = await besideMine('nameless', 'new');
      await row(other, 'email', KEY);
      expect(await asked({ itemKey: KEY })).toEqual([]);
    } finally {
      await sql('UPDATE mailbox_mapping SET source_mailbox_id = $2 WHERE id = $1', [MINE, P + ACCOUNTS.private[0]]);
    }
  });

  it('of two old accounts of one kind that were written down without an address', async () => {
    await sql('UPDATE mailbox_mapping SET source_mailbox_id = $2 WHERE id = $1', [MINE, P + ACCOUNTS.server[0]]);
    try {
      const other = await besideMine('anotherServer', 'new');
      await row(other, 'email', KEY);
      expect((await asked({ itemKey: KEY })).map((one) => one.mappingId)).toEqual([other]);
    } finally {
      await sql('UPDATE mailbox_mapping SET source_mailbox_id = $2 WHERE id = $1', [MINE, P + ACCOUNTS.private[0]]);
    }
  });

  it('as the caller says, where the accounts are in its files: for the data type that it is asked about', async () => {
    const other = await besideMine('work', 'another');
    await row(other, 'email', KEY);
    await row(other, 'file', 'a.txt');
    const told: unknown[] = [];
    const ask = (domain: 'email' | 'file') =>
      db((handle) =>
        new PgLedger(handle, (mappingId, of) => {
          told.push([mappingId, of]);
          return { mine: { id: mappingId }, others: of === 'file' ? [{ id: other }] : [] };
        }).copiesOfOtherMigrations(TENANT, MINE, domain, { itemKey: domain === 'file' ? 'a.txt' : KEY }),
      );
    expect(await ask('email')).toEqual([]);
    expect((await ask('file')).map((one) => one.mappingId)).toEqual([other]);
    expect(told).toEqual([[MINE, 'email'], [MINE, 'file']]);
  });

  it('gives the row of a further folder, and none of another item or kind', async () => {
    const other = await besideMine('work', 'new');
    await row(other, 'email', placeKeyHash(KEY, 'Projects'), { placeOf: KEY });
    await row(other, 'email', 'another-mail');
    await row(other, 'calendar', KEY);
    expect((await asked({ itemKey: KEY })).map((one) => one.naturalKeyHash)).toEqual([placeKeyHash(KEY, 'Projects')]);
  });

  it('gives a file by where its copy stands, when that is asked for', async () => {
    const other = await besideMine('work', 'new');
    await row(other, 'file', 'a.txt', { target: { id: 'work/a.txt' } });
    await row(other, 'file', 'b.txt', { target: { id: 'work/b.txt' } });
    expect(await asked({ itemKey: 'work/a.txt' }, 'file')).toEqual([]);
    expect((await asked({ itemKey: 'work/a.txt', targetId: 'work/a.txt' }, 'file')).map((one) => one.naturalKeyHash)).toEqual(['a.txt']);
  });

  describe('that brings its files into a folder of its own', () => {
    const into = (mappingId: string, folder: string | null) => sql('UPDATE mailbox_mapping SET target_folder_prefix = $2 WHERE id = $1', [mappingId, folder]);
    /** A copy of each, by the id that its own migration has for it, and what the first one is told of the second's. */
    async function two(folders: readonly [string | null, string | null], mine: string, theirs: string) {
      const other = await besideMine('work', 'new');
      await into(MINE, folders[0]);
      await into(other, folders[1]);
      try {
        await row(other, 'file', `theirs: ${theirs}`, { target: { id: theirs } });
        return (await asked({ itemKey: `mine: ${mine}`, targetId: mine }, 'file')).map((one) => one.targetId);
      } finally {
        await into(MINE, null);
      }
    }
    it.each([
      ['the first has that folder itself', [null, 'Work'], 'Work/a.txt', 'a.txt', ['Work/a.txt']],
      ['the second has the folder of the first', ['Work', null], 'a.txt', 'Work/a.txt', ['a.txt']],
      ['one folder is in the other', ['Work', 'Work/Old'], 'Old/a.txt', 'a.txt', ['Old/a.txt']],
      ['both bring theirs into one', ['Work', 'Work'], 'a.txt', 'a.txt', ['a.txt']],
      ['a server gives each file a number', [null, 'Work'], '7f0c2f4e-0000-4000-8000-000000000001', '7f0c2f4e-0000-4000-8000-000000000001', ['7f0c2f4e-0000-4000-8000-000000000001', 'Work/7f0c2f4e-0000-4000-8000-000000000001']],
      ['and a name that looks like a number is taken for both', [null, 'Work'], 'Work/Makefile', 'Makefile', ['Makefile', 'Work/Makefile']],
      ['two files of one name stand apart', [null, 'Work'], 'a.txt', 'a.txt', []],
      ['in two folders', ['Home', 'Work'], 'a.txt', 'a.txt', []],
      ['whose names begin alike', ['Work 2', 'Work'], 'a.txt', '2/a.txt', []],
    ] as const)('%s', async (_what, folders, mine, theirs, expected) => {
      expect(await two(folders, mine, theirs)).toEqual(expected);
    });

    it('and a file of the same name is told by where it stands', async () => {
      const other = await besideMine('work', 'new');
      await into(other, 'Work');
      await row(other, 'file', 'a.txt', { target: { id: 'a.txt' } });
      const told = async () => (await asked({ itemKey: 'a.txt', targetId: 'a.txt' }, 'file')).map((one) => one.targetId);
      expect(await told()).toEqual(['Work/a.txt']);
      await into(other, null);
      expect(await told()).toEqual(['a.txt']);
      // Outside the folder of this one it is left out, also where the other's name begins like it.
      await into(MINE, 'Work');
      await into(other, 'Work 2');
      try {
        expect(await told()).toEqual([]);
      } finally {
        await into(MINE, null);
      }
    });
  });

  it('gives many at once, each by its key or by where its copy stands, as it gives them one by one (workplan 0190)', async () => {
    const other = await besideMine('work', 'new');
    await sql(`UPDATE mailbox_mapping SET target_folder_prefix = 'Work' WHERE id = $1`, [other]);
    // With every sign in them that an array of texts has a meaning for.
    const names = ['a.txt', "it's, {so} \\ \"here\".txt", 'NULL', 'caf\u00e9.txt'];
    for (const name of names) await row(other, 'file', `theirs: ${name}`, { target: { id: name } });
    await row(other, 'file', 'by its key', { target: { id: 'somewhere.txt' } });
    await row(other, 'file', 'nobody asks', { target: { id: 'else.txt' } });
    const ids = [...names.map((name) => `Work/${name}`), 'a.txt', ''];
    const atOnce = await asked({ itemKey: 'x', orKeys: ['y', 'by its key'], targetId: ids }, 'file');
    const oneByOne = (await Promise.all([asked({ itemKey: 'by its key' }, 'file'), ...ids.map((targetId) => asked({ itemKey: 'x', targetId }, 'file'))])).flat();
    const said = (rows: typeof atOnce) => rows.map(({ naturalKeyHash, targetId }) => `${naturalKeyHash} at ${targetId}`).sort();
    expect(said(atOnce)).toEqual(said(oneByOne));
    // (One that could be a server's number for it is given as that as well.)
    expect(said(atOnce)).toEqual([...names.map((name) => `theirs: ${name} at Work/${name}`), 'theirs: NULL at NULL', 'by its key at Work/somewhere.txt'].sort());
  });

  /**
   * Starting over removes what the old account still has (workplan 0190, 2027-01-02). So a second migration of the same old account, which found
   * our copy and made none of its own, counts on it as another account's does.
   */
  describe('where one of the same old account is asked for as well', () => {
    it.each([
      ['of the same old account', 'private', 'new', 1],
      ['of the same old account, connected twice', 'privateOnceMore', 'new', 1],
      ['of another old account, as ever', 'work', 'new', 1],
      ['that goes to another new account', 'private', 'another', 0],
    ] as const)('%s', async (_what, from, to, found) => {
      const other = await besideMine(from, to);
      await row(other, 'email', KEY);
      expect((await asked({ itemKey: KEY, sameOldAccountToo: true })).map((one) => one.mappingId)).toEqual(found ? [other] : []);
    });

    it('a mail that both have under folders of their own is one copy, by the id that the new account gave it', async () => {
      const other = await besideMine('private', 'new');
      await row(MINE, 'email', KEY, { status: 'copied', target: { id: 'Mf00d' } });
      await row(other, 'email', KEY, { target: { id: 'Mf00d' } });
      const rows = await asked({ itemKey: KEY, sameOldAccountToo: true });
      expect(rows.map(({ mappingId, targetId, status }) => [mappingId, targetId, status])).toEqual([[other, 'Mf00d', 'adopted']]);
      expect(await asked({ itemKey: KEY })).toEqual([]);
    });

    it('a file that each brought into a folder of its own is two, and in one folder it is one', async () => {
      const other = await besideMine('private', 'new');
      const into = (mappingId: string, folder: string | null) => sql('UPDATE mailbox_mapping SET target_folder_prefix = $2 WHERE id = $1', [mappingId, folder]);
      await row(other, 'file', 'a.txt', { target: { id: 'a.txt' } });
      const standsWhereMineDoes = async () =>
        (await asked({ itemKey: 'a.txt', targetId: 'a.txt', sameOldAccountToo: true }, 'file')).filter(({ targetId }) => targetId === 'a.txt').length;
      try {
        await into(MINE, 'Mine');
        expect(await standsWhereMineDoes()).toBe(0);
        await into(other, 'Other');
        expect(await standsWhereMineDoes()).toBe(0);
        // The one that brings its files into the folder of this one names the same file by another path.
        await into(other, null);
        await sql(`UPDATE item SET target_ref = '{"id":"Mine/a.txt"}' WHERE mapping_id = $1`, [other]);
        expect(await standsWhereMineDoes()).toBe(1);
      } finally {
        // (There is one such migration without a folder between two accounts.)
        await into(other, 'Once more');
        await into(MINE, null);
      }
    });

    it('as the caller says, which is told what is asked', async () => {
      const told: unknown[] = [];
      await db((handle) => {
        const ledger = new PgLedger(handle, (mappingId, _domain, sameOldAccountToo) => {
          told.push(sameOldAccountToo);
          return { mine: { id: mappingId }, others: [] };
        });
        return ledger.copiesOfOtherMigrations(TENANT, MINE, 'email', { itemKey: KEY, sameOldAccountToo: true });
      });
      expect(told).toEqual([true]);
    });
  });

  it('and nothing to another organisation that asks', async () => {
    const other = await besideMine('work', 'new');
    await row(other, 'email', KEY);
    expect(await db((handle) => new PgLedger(handle).copiesOfOtherMigrations(TENANT, MINE, 'email', { itemKey: KEY }), OTHERS)).toEqual([]);
  });
});

describe('the press, from the pass to the row', () => {
  it('leaves the copy until the second old account has thrown the mail away as well', async () => {
    const other = await besideMine('work', 'new');
    const taken: string[] = [];
    const target = Object.assign(new MemoryTarget(), {
      removeItem: (id: string): Promise<RemovalResult> => {
        taken.push(id);
        return Promise.resolve({ removed: true, kind: 'binned' });
      },
    });
    const box = (mappingId: typeof MINE, own: string) => {
      const source = new MemorySource();
      const put = (folderPath: string, messageId: string) =>
        source.add({ folderPath, messageId, rfc822: `Message-ID: ${messageId}\r\nSubject: x\r\n\r\nbody`, ...(folderPath === 'Trash' ? { specialUse: 'trash' as const } : {}) });
      put('INBOX', MAIL);
      put('INBOX', own);
      put('Trash', `<bin-${own.slice(1)}`);
      return {
        throwAway: () => {
          source.expunge(MAIL, 'INBOX');
          put('Trash', MAIL);
        },
        pass: () =>
          db((handle) =>
            runShadowPass({ tenantId: TENANT, mappingId, source, target, ledger: new PgLedger(handle), cursors: new PgCursorStore(handle), sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, concurrency: 1 }),
          ),
      };
    };
    const [first, second] = [box(MINE, '<private@example.org>'), box(other, '<work@example.org>')];
    const press = () => db((handle) => applyDeletion({ tenantId: TENANT, mappingId: MINE, domain: 'email', ledger: new PgLedger(handle), target, stillTheAuthority: async () => true }, KEY));

    await first.pass();
    await second.pass();
    first.throwAway();
    await first.pass();
    await second.pass();
    expect(await press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
    expect(taken).toEqual([]);

    second.throwAway();
    await second.pass();
    expect(await press()).toMatchObject({ ok: true });
    expect(taken).toHaveLength(1);
    expect(await sql('SELECT status FROM item WHERE mapping_id = $1 AND natural_key_hash = $2', [MINE, KEY])).toEqual([{ status: 'tombstoned' }]);
  });
});
