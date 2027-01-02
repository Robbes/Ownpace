// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT THE SYNC TICK READS OF AN ORDER TO START OVER HAS NO NAME IN IT (workplan 0190 T10, 2027-01-02; managed 0085).
 *
 * The tick asks for the orders of every organisation, as a role that reads past row security. An order had the subjects of emails, the names of files and
 * of people, and the whole tree of somebody's folders beside its numbers, and the role was granted the column they stood in. So they stand under a key of
 * their own now, and the role reads a view with the three entries of an order and no other row. They are for the page alone, which reads
 * them as its organisation.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pgliteDriver, runMigrations, startOverOf, withTenant, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import {
  answerStartOverPlaces, confirmStartOver, noteStartOverCounted, noteStartOverRemoved, orderStartOver, readStartOver, START_OVER_COUNTED_KEY, START_OVER_NAMES_KEY, START_OVER_ORDERED_KEY,
  START_OVER_REMOVED_KEY, startOverOrdered, startOverRemoved, type StartOverOf,
} from '@openmig/shared';
import { ordersToStartOver } from './orders-to-start-over.ts';

const P = '0190a508-e29b-41d4-a716-4466554400';
const [TENANT, CONN, BOX, MAPPING] = [`${P}01`, `${P}11`, `${P}21`, `${P}31`];
const COUNTED_AT = '2027-01-02T10:05:00.000Z';
/** What is somebody's own, in everything that an order knows. */
const THEIRS = ['bloedonderzoek', 'Psychiater', 'Ontslag', 'jan@example.org'];
let owner: LedgerDriver;

async function as<T = Record<string, unknown>>(role: string | undefined, text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await owner.acquire();
  try {
    if (role) await conn.query(`SET ROLE ${role}`);
    return (await conn.query(text, params)).rows as T[];
  } finally {
    await conn.query('RESET ROLE');
    await conn.release();
  }
}
const asItsOrganisation = <T>(run: (of: StartOverOf) => Promise<T>): Promise<T> => withTenant({ ...owner, role: 'app_user' }, TENANT, (db) => run(startOverOf(db, TENANT, MAPPING)));

beforeAll(async () => {
  owner = pgliteDriver({});
  await runMigrations({ driver: owner, logger: () => {} });
  await runManagedMigrations({ driver: owner, logger: () => {} });
  await as(undefined, `INSERT INTO tenant (id, name, status) VALUES ($1, 't', 'active')`, [TENANT]);
  await as(undefined, `INSERT INTO connection (id, tenant_id, role, kind, display_name, status) VALUES ($1,$2,'source','imap','c','connected')`, [CONN, TENANT]);
  await as(undefined, `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`, [BOX, TENANT, CONN]);
  await as(undefined, `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'paused')`, [MAPPING, TENANT, BOX]);
  // Where the listing of a folder ended: no business of this role either.
  await as(undefined, `INSERT INTO cursor (tenant_id, mapping_id, folder_path, cursor_value) VALUES ($1,$2,'INBOX/Psychiater','7')`, [TENANT, MAPPING]);
  await anOrder();
}, 120_000);
afterAll(async () => void (await owner?.end?.()));

/** An order as the doors and the passes leave it at its very end: counted, confirmed, removed, and answered about the places. */
async function anOrder(): Promise<void> {
  await asItsOrganisation(async (of) => {
    const { orderedAt } = await orderStartOver(of, { kinds: ['email', 'file'] }, new Date('2027-01-02T10:00:00.000Z'));
    await noteStartOverCounted(of, {
      of: orderedAt, endedAt: COUNTED_AT,
      kinds: { email: { goes: 3, alreadyGone: 0, done: true, stays: { only_copy: { count: 1, names: ['INBOX / Uitslag van uw bloedonderzoek'] } } } },
      staying: { email: { only_copy: 'ab'.repeat(8) } },
      collections: { file: [{ place: { path: 'Psychiater', name: 'Psychiater' }, homes: ['/Psychiater'] }] },
    });
    await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 3 }, new Date('2027-01-02T10:10:00.000Z'));
    await noteStartOverRemoved(of, {
      of: (await startOverOrdered(of))!.confirmed!.at, endedAt: '2027-01-02T10:20:00.000Z',
      kinds: { email: { goes: 2, alreadyGone: 0, stays: { changed_there: { count: 1, names: ['Ontslag van jan@example.org'] } } } },
      places: { removed: 1, asked: [{ domain: 'file', id: '/Werk', name: 'Werk' }, { domain: 'file', id: '/Psychiater', name: 'Psychiater' }] },
      // What it knows halfway, when the tick asks most.
      witness: { email: { itemType: 'email', naturalKeyHash: 'cd'.repeat(32), collection: 'INBOX/Psychiater' } },
      looking: { domain: 'file', stayed: 0, asked: 1, there: [{ targetId: '/Psychiater', name: 'Psychiater', depth: 0 }], looked: 1, empty: ['/Psychiater'] },
    });
    await answerStartOverPlaces(of, [{ domain: 'file', id: '/Psychiater' }], new Date('2027-01-02T10:30:00.000Z'));
  });
}

describe('the role of the jobs that span organisations', () => {
  it('reads the three entries of an order, and nobody’s name, subject, path or address in them', async () => {
    const read = await as<{ folder_path: string; cursor_value: string }>('ownpace_system', 'SELECT folder_path, cursor_value FROM order_to_start_over ORDER BY folder_path');
    expect(read.map(({ folder_path }) => folder_path)).toEqual([START_OVER_COUNTED_KEY, START_OVER_ORDERED_KEY, START_OVER_REMOVED_KEY]);
    const said = JSON.stringify(read);
    for (const word of [...THEIRS, 'Werk']) expect(said).not.toContain(word);
    // So that the line above says something: there is an order, with its numbers in it, and the page has the names.
    expect(said).toContain('only_copy');
    const [names] = await as<{ v: string }>(undefined, 'SELECT cursor_value AS v FROM cursor WHERE folder_path = $1', [START_OVER_NAMES_KEY]);
    for (const word of THEIRS) expect(names!.v).toContain(word);
    expect(JSON.stringify(await asItsOrganisation(readStartOver))).toContain('bloedonderzoek');
    // And the pass has all of it back.
    const whole = await asItsOrganisation(async (of) => startOverRemoved(of, (await startOverOrdered(of))!));
    expect(whole).toMatchObject({ witness: { email: { collection: 'INBOX/Psychiater' } }, looking: { empty: ['/Psychiater'] }, places: { asked: [{ name: 'Werk' }, { name: 'Psychiater' }] } });
  });

  it('reads no cursor itself, of whatever key', async () => {
    for (const column of ['cursor_value', 'folder_path', 'mapping_id']) await expect(as('ownpace_system', `SELECT ${column} FROM cursor`)).rejects.toThrow(/permission denied/);
    await expect(as('ownpace_system', `UPDATE order_to_start_over SET cursor_value = ''`)).rejects.toThrow(/permission denied/);
  });

  it('has what the tick asks of an order all the same', async () => {
    const asTheTick = { query: async (text: string, params?: unknown[]) => ({ rows: await as('ownpace_system', text, params) }) } as never;
    expect((await ordersToStartOver(asTheTick, 7_200_000)).map(({ id, step }) => [id, step])).toEqual([[MAPPING, 'places']]);
  });
});

it('the view is nobody else’s: it reads past row security, so the role of the doors has none of it', async () => {
  for (const sql of ['SELECT 1 FROM order_to_start_over', 'DELETE FROM order_to_start_over']) await expect(as('app_user', sql)).rejects.toThrow(/permission denied/);
});
