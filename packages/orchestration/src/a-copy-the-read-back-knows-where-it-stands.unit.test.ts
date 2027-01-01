// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A COPY IS FOUND WHERE IT STANDS, BY THE CONFIRMED LIST TOO (0117 T2, 2026-12-31).
 *
 * The confirmed list is what somebody reads before they delete the originals. It looked for each copy by the
 * key of its item, and said *missing* of what it did not find under that. Not every copy is listed under it:
 *
 *  - a mail in two folders has a copy in each, under one Message-ID (0092 T13). So have an event in two
 *    calendars, a task in two lists and a contact in two address books;
 *  - a name with an accent that a Mac wrote is listed as the new account writes it (0058 T14);
 *  - a file in *photos*, where the account had a folder *Photos* and counts them as one (0058 T19).
 *
 * The check before the switch knew each of them. Now both ask one function whose copy a listed thing is
 * (`whose-copy-is-it.ts`). On the real schema, through the read-back as both editions run it.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ConfirmationStore, createPgliteDb, PgLedger, runMigrations, withTenant, type LedgerDriver, type OthersInto } from '@openmig/ledger';
import {
  asMappingId,
  asTenantId,
  calendarNaturalKeyHash,
  fileNaturalKeyHash,
  naturalKeyHash,
  type DiscoveryDomain,
  type LedgerRecord,
  type TargetEntry,
  type TargetReindexer,
} from '@openmig/shared';
import { readEverythingBack, runConfirmationOver } from './run-confirmation-pass.ts';

// UUID family 01170020-…, unused elsewhere in the repo.
const id = (n: number) => `01170020-e29b-41d4-a716-4466554400${String(n).padStart(2, '0')}`;
const TENANT = asTenantId(id(1));
const MAPPING = asMappingId(id(2));
/** Of another old account, into the same new one: an appliance knows that from its operator's files. */
const BESIDE = asMappingId(id(6));

let driver: LedgerDriver;
const q = async (sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> => {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
  }
};

beforeAll(async () => {
  driver = (await createPgliteDb({})).driver;
  await runMigrations({ driver, logger: () => {} });
  await q(`INSERT INTO tenant (id, name, status) VALUES ($1, 'Where it stands', 'active')`, [TENANT]);
  await q(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','t','{}'::jsonb,'connected')`, [id(3), TENANT]);
  for (const box of [id(4), id(5)]) {
    await q(`INSERT INTO mailbox (id, tenant_id, connection_id, external_id, kind, primary_address, display_name, status) VALUES ($1,$2,$3,$4,'user',$4,$4,'active')`, [box, TENANT, id(3), `${box}@example.test`]);
  }
  await q(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, mode, status) VALUES ($1,$2,$3,'mirror','active')`, [BESIDE, TENANT, id(4)]);
  await q(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status) VALUES ($1,$2,$3,$4,'mirror','active')`, [MAPPING, TENANT, id(4), id(5)]);
}, 120_000);
afterAll(async () => {
  await driver?.end();
});
beforeEach(async () => {
  await q('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
  await q('DELETE FROM run WHERE mapping_id = $1', [MAPPING]);
});

const bytesOf = (what: string) => Buffer.from(what).toString('hex').padEnd(64, '0').slice(0, 64);

/** A copy on record: under this key, standing there, with these bytes. */
const copied = (itemType: DiscoveryDomain, naturalKeyHash: string, more: Partial<LedgerRecord>) =>
  withTenant(driver, TENANT, (db) =>
    new PgLedger(db).recordIfAbsent({
      tenantId: TENANT,
      mappingId: MAPPING,
      itemType,
      naturalKeyHash,
      contentHash: bytesOf('x'),
      targetId: '',
      createdAt: '2026-12-01T00:00:00Z',
      sizeBytes: 10,
      status: 'copied',
      ...more,
    }),
  );

/** One read-back of a data type, over an account that lists these. What the confirmed list then says, by name. */
async function readBack(domain: DiscoveryDomain, listed: ReadonlyArray<TargetEntry & { readonly bytes?: string }>, onAnAppliance?: { readonly othersInto: OthersInto }) {
  const target = {
    async *listEntries(): AsyncIterable<TargetEntry> {
      yield* listed;
    },
    contentHashFor: async (entry: TargetEntry) => bytesOf((entry as { bytes?: string }).bytes ?? 'x'),
  } as TargetReindexer;
  const what = { source: driver, tenantId: TENANT, mappingId: MAPPING, open: () => Promise.resolve({ target, close: () => Promise.resolve() }), wanted: [domain] };
  if (onAnAppliance) await readEverythingBack({ ...what, ...onAnAppliance });
  else await runConfirmationOver({
    ...what,
    readBackId: id(9),
    deadline: Number.POSITIVE_INFINITY,
    carryOn: () => Promise.reject(new Error('nothing here runs out of time')),
  });
  const rows = await withTenant(driver, TENANT, (db) => new ConfirmationStore(db).rowsFor({ tenantId: TENANT, mappingId: MAPPING }));
  return rows.map(({ naturalKey, collection, state }) => `${naturalKey} in ${collection}: ${state}`).sort();
}

describe('what the confirmed list says of a copy', () => {
  const LETTER = '<to-myself@example.org>';
  const inTwoFolders = async () => {
    const key = naturalKeyHash(LETTER);
    await copied('email', key, { naturalKey: LETTER, collection: 'Inbox', targetId: '7', targetCollection: 'INBOX' });
    await copied('email', `${key}-sent`, { naturalKey: LETTER, collection: 'Sent', targetId: '7', targetCollection: 'Sent', placeOf: key });
  };

  it('a mail in two folders: both are there, each by its own number', async () => {
    await inTwoFolders();
    expect(
      await readBack('email', [
        { naturalKey: LETTER, targetId: '7', mailboxId: 'Sent' },
        { naturalKey: LETTER, targetId: '7', mailboxId: 'INBOX' },
      ]),
    ).toEqual([`${LETTER} in Inbox: verified`, `${LETTER} in Sent: verified`]);
  });

  it('and where its owner threw one of the two away, that one is missing', async () => {
    await inTwoFolders();
    expect(await readBack('email', [{ naturalKey: LETTER, targetId: '7', mailboxId: 'Sent' }])).toEqual([`${LETTER} in Inbox: missing`, `${LETTER} in Sent: verified`]);
  });

  it('and one that its owner put in another folder there is the copy of one of the two, and not of both', async () => {
    await inTwoFolders();
    const said = await readBack('email', [{ naturalKey: LETTER, targetId: '9', mailboxId: 'Elsewhere' }]);
    expect(said.map((line) => line.split(': ')[1]).sort()).toEqual(['missing', 'verified']);
  });

  it('and on a server that keeps each mail once, the one is both', async () => {
    const key = naturalKeyHash(LETTER);
    await copied('email', key, { naturalKey: LETTER, collection: 'Inbox', targetId: 'M7' });
    await copied('email', `${key}-sent`, { naturalKey: LETTER, collection: 'Sent', targetId: 'M7', placeOf: key });
    expect(await readBack('email', [{ naturalKey: LETTER, targetId: 'M7', mailboxId: 'a' }])).toEqual([`${LETTER} in Inbox: verified`, `${LETTER} in Sent: verified`]);
  });

  it('a mail that came to two old accounts of an appliance: each is its own, whichever is listed last (0092 T41)', async () => {
    const key = naturalKeyHash(LETTER);
    await copied('email', key, { naturalKey: LETTER, collection: 'Inbox', targetId: 'E1' });
    await copied('email', key, { mappingId: BESIDE, naturalKey: LETTER, collection: 'Sent', targetId: 'E2', contentHash: bytesOf('as the other account has it') });
    const both = [
      { naturalKey: LETTER, targetId: 'E1', mailboxId: 'a' },
      { naturalKey: LETTER, targetId: 'E2', mailboxId: 'b', bytes: 'as the other account has it' },
    ];
    for (const listed of [both, [...both].reverse()]) {
      const othersInto: OthersInto = (mine) => ({ mine: { id: mine }, others: [{ id: BESIDE }] });
      expect(await readBack('email', listed, { othersInto })).toEqual([`${LETTER} in Inbox: verified`]);
    }
  });

  it('an event in two calendars: both are there', async () => {
    const key = calendarNaturalKeyHash('meeting');
    await copied('calendar', key, { naturalKey: 'meeting', collection: 'Mine', targetId: '/calendars/ana/mine/m.ics' });
    await copied('calendar', `${key}-team`, { naturalKey: 'meeting', collection: 'Team', targetId: '/calendars/ana/team/m.ics', placeOf: key });
    const said = await readBack('calendar', [
      { naturalKey: 'meeting', targetId: '/calendars/ana/mine/m.ics', mailboxId: '/calendars/ana/mine/' },
      { naturalKey: 'meeting', targetId: '/calendars/ana/team/m.ics', mailboxId: '/calendars/ana/team/' },
    ]);
    expect(said.filter((line) => line.endsWith('missing'))).toEqual([]);
    expect(said).toHaveLength(2);
  });

  it('a name with an accent, written by a Mac: there, as the new account writes it', async () => {
    // An e with an accent after it, which the account keeps as one sign.
    const mac = 'Cafe\u0301.txt';
    await copied('file', fileNaturalKeyHash(mac), { naturalKey: mac, collection: '/', targetId: '' });
    expect(await readBack('file', [{ naturalKey: 'Caf\u00e9.txt', targetId: '/Caf\u00e9.txt', mailboxId: '/' }])).toEqual([`${mac} in /: verified`]);
  });

  it('a file in photos, where the account had a folder Photos and counts them as one', async () => {
    await copied('file', fileNaturalKeyHash('photos/a.jpg'), { naturalKey: 'photos/a.jpg', collection: 'photos', targetId: 'n1' });
    expect(await readBack('file', [{ naturalKey: 'Photos/a.jpg', targetId: 'n1', mailboxId: 'Photos' }])).toEqual(['photos/a.jpg in photos: verified']);
  });

  it('a file that moved in the old account after the switch: there, under the name it was copied by (0058 T22)', async () => {
    await copied('file', fileNaturalKeyHash('Old/letter.txt'), { naturalKey: 'Old/letter.txt', collection: 'Old', targetId: '/letter.txt' });
    // And a new one that took the name it had, and could not be copied.
    await copied('file', fileNaturalKeyHash('letter.txt'), { naturalKey: 'letter.txt', collection: '/', targetId: '', status: 'failed', contentHash: bytesOf('another') });
    expect(await readBack('file', [{ naturalKey: 'letter.txt', targetId: '/letter.txt', mailboxId: '/' }])).toEqual(['Old/letter.txt in Old: verified', expect.stringMatching(/^letter\.txt in \/: (?!verified|missing)/)]);
  });

  it('two files that are one there: what is listed is the one that was copied, whatever name it has', async () => {
    await copied('file', fileNaturalKeyHash('photos/a.jpg'), { naturalKey: 'photos/a.jpg', collection: 'photos', targetId: 'n1' });
    await copied('file', fileNaturalKeyHash('Photos/a.jpg'), { naturalKey: 'Photos/a.jpg', collection: 'Photos', targetId: '', status: 'failed', contentHash: bytesOf('another') });
    expect(await readBack('file', [{ naturalKey: 'Photos/a.jpg', targetId: 'n1', mailboxId: 'Photos' }])).toEqual([expect.stringMatching(/^Photos\/a\.jpg in Photos: (?!verified|missing)/), 'photos/a.jpg in photos: verified']);
  });

  it('one that is gone is missing, and one that somebody changed there differs, as before', async () => {
    for (const name of ['gone.txt', 'changed.txt', 'kept.txt']) await copied('file', fileNaturalKeyHash(name), { naturalKey: name, collection: '/', targetId: `/${name}` });
    expect(
      await readBack('file', [
        { naturalKey: 'changed.txt', targetId: '/changed.txt', mailboxId: '/', bytes: 'y' },
        { naturalKey: 'kept.txt', targetId: '/kept.txt', mailboxId: '/' },
        { naturalKey: 'mine.txt', targetId: '/mine.txt', mailboxId: '/' },
      ]),
    ).toEqual(['changed.txt in /: differs', 'gone.txt in /: missing', 'kept.txt in /: verified']);
  });
});
