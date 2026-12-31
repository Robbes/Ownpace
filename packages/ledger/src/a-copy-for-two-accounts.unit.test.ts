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
const PROVIDERS = { google: '11', microsoft: '12', google2: '13', soverin: '14', soverin2: '15', soverin3: '16' } as const;
const ACCOUNTS = {
  private: ['21', 'google', 'anna@example.org'],
  work: ['22', 'google', 'a.bakker@example.com'],
  privateOnceMore: ['23', 'google2', 'Anna@Example.org'],
  privateElsewhere: ['24', 'microsoft', 'anna@example.org'],
  nameless: ['25', 'google2', null],
  new: ['26', 'soverin', 'anna@new.example'],
  newOnceMore: ['27', 'soverin2', 'Anna@new.example'],
  another: ['28', 'soverin3', 'bram@new.example'],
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

const asked = (of: { itemKey: string; targetId?: string }, domain: 'email' | 'file' = 'email') =>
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
