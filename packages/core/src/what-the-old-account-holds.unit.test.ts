// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHETHER THE OLD ACCOUNT STILL HAS AN ITEM (workplan 0190). A last copy hangs on this, so each answer that is not sure is no *there*. Read
 * through the real pass of each kind, which writes nothing while it is asked this.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asMappingId, asTenantId, fileNaturalKeyHash, naturalKeyForCalendar, naturalKeyForTask, naturalKeyHash, placeKeyHash,
  type CalendarSource, type DiscoveryDomain, type LedgerRecord, type MailFolder, type MailItem, type SourceConnector,
} from '@openmig/shared';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';
import { readTheOldAccount } from './what-the-old-account-holds.ts';

const TENANT = asTenantId('01900000-e29b-41d4-a716-446655440003');
const MAPPING = asMappingId('01900000-e29b-41d4-a716-446655440004');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

type Letter = readonly [id: string, sentAt?: number, more?: Partial<MailItem>];
const FOLDERS: ReadonlyArray<MailFolder> = [
  { path: 'INBOX', specialUse: 'inbox' }, { path: 'Sent', specialUse: 'sent' }, { path: 'Drafts', specialUse: 'drafts' }, { path: 'Trash', specialUse: 'trash' },
];

function mailbox(holds: Readonly<Record<string, readonly Letter[]>>, { refuses = [] }: { readonly refuses?: readonly string[] } = {}) {
  const cursorsAsked: unknown[] = [];
  const source: SourceConnector = {
    listFolders: async () => FOLDERS.filter(({ path }) => path in holds || refuses.includes(path)),
    listSince: async (folder, cursor) => {
      cursorsAsked.push(cursor);
      if (refuses.includes(folder.path)) throw new Error('NO not now');
      const items = (holds[folder.path] ?? []).map(([messageId, sentAt, more], n): MailItem => ({ messageId, folder, keywords: [], receivedAt: '2026-12-31T09:00:00Z', sourceRef: `${folder.path}:${n}`, ...(sentAt !== undefined ? { sentAt } : {}), ...more }));
      return { items, nextCursor: { value: '9' } };
    },
    fetch: async () => {
      throw new Error('nothing is fetched to look');
    },
  };
  const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
  const made = vi.spyOn(target, 'ensureMailbox');
  const deps = { tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };
  return { deps, made, cursorsAsked, cursors, read: (stops?: Parameters<typeof readTheOldAccount>[2]) => readTheOldAccount('email', deps, stops) };
}

const row = (id: string, collection: string | undefined, more: Partial<LedgerRecord> = {}): LedgerRecord => ({
  tenantId: TENANT, mappingId: MAPPING, itemType: 'email', naturalKeyHash: naturalKeyHash(id), contentHash: 'h', targetId: 'copy', createdAt: '2026-12-01T00:00:00Z', status: 'copied',
  ...(collection !== undefined ? { collection } : {}), ...more,
});

describe('an email', () => {
  it('is there where it was, and where it was filed since', async () => {
    const { read } = mailbox({ INBOX: [['<a@example.test>', 100]], Sent: [['<b@example.test>', 100]] });
    const { has } = await read();
    expect(has(row('<a@example.test>', 'INBOX', { sentAt: 100 }))).toBe('there');
    expect(has(row('<b@example.test>', 'INBOX', { sentAt: 100 }))).toBe('there');
    expect(has(row('<c@example.test>', 'INBOX', { sentAt: 100 }))).toBe('not_there');
  });

  it('is not there in the bin', async () => {
    const { read } = mailbox({ INBOX: [], Trash: [['<a@example.test>']] });
    expect((await read()).has(row('<a@example.test>', 'INBOX'))).toBe('not_there');
  });

  it('of a folder that could not be read is not known, also where another folder has it', async () => {
    const { read } = mailbox({ Sent: [['<a@example.test>']] }, { refuses: ['INBOX'] });
    expect((await read()).has(row('<a@example.test>', 'INBOX'))).toBe('not_read');
  });

  it('nor of a folder that is out of scope now, or of a row that names none', async () => {
    const { read } = mailbox({ INBOX: [['<a@example.test>']], Trash: [] });
    const { has } = await read();
    expect(has(row('<a@example.test>', 'Trash'))).toBe('not_read');
    expect(has(row('<a@example.test>', undefined))).toBe('not_read');
  });

  it('with its copy in a second folder is known by the key of the email itself', async () => {
    const { read } = mailbox({ INBOX: [['<a@example.test>', 100]], Sent: [['<a@example.test>', 100]] });
    const key = naturalKeyHash('<a@example.test>');
    const second = row('<a@example.test>', 'Sent', { naturalKeyHash: placeKeyHash(key, 'Sent'), placeOf: key, sentAt: 100 });
    expect((await read()).has(second)).toBe('there');
  });

  it('that was a draft when it was copied, and was sent since, is not what our copy is of', async () => {
    const { read } = mailbox({ Drafts: [], Sent: [['<a@example.test>']] });
    expect((await read()).has(row('<a@example.test>', 'Drafts'))).toBe('not_there');
  });

  it('without an id can be any of those that the list could not name', async () => {
    const { read } = mailbox({ INBOX: [['']], Sent: [] });
    const { has } = await read();
    expect(has(row('<a@example.test>', 'INBOX'))).toBe('cannot_tell');
    expect(has(row('<a@example.test>', 'Sent'))).toBe('not_there');
  });

  it('is another one where its id is listed with another date alone', async () => {
    const { read } = mailbox({ INBOX: [['<a@example.test>', 200]] });
    const { has } = await read();
    expect(has(row('<a@example.test>', 'INBOX', { sentAt: 200 }))).toBe('there');
    expect(has(row('<a@example.test>', 'INBOX', { sentAt: 100 }))).not.toBe('there');
  });

  it('is another one where its id is listed with two other dates, and where a list without a date stands beside one', async () => {
    for (const second of [300, undefined]) {
      const { read, cursors } = mailbox({ INBOX: [['<a@example.test>', 200]], Sent: [['<a@example.test>', second]] });
      // What tells the two apart is lost with the cursors, and the first that is listed has the key of the id alone.
      await cursors.clear(TENANT, MAPPING);
      const { has } = await read();
      expect(has(row('<a@example.test>', 'INBOX', { sentAt: 100 })), `beside ${second}`).not.toBe('there');
      expect(has(row('<a@example.test>', 'INBOX', { sentAt: 200 })), `beside ${second}`).toBe('there');
    }
  });

  // A scanner gives each scan one Message-ID, and some write no date in it either. One of them was thrown away, and ours is the last of it.
  it.each([
    ['neither says when it was sent', undefined, undefined],
    ['the one that is listed does not say it', 100, undefined],
    ['our row does not say it', undefined, 100],
  ])('is no proof of ours where %s: nobody can tell it from another one with its id', async (_what, ofOurs, listed) => {
    const { read } = mailbox({ INBOX: [['<scan@printer.example>', listed]] });
    expect((await read()).has(row('<scan@printer.example>', 'INBOX', { ...(ofOurs !== undefined ? { sentAt: ofOurs } : {}) }))).toBe('cannot_tell');
  });

  it('of which only a draft is left under its id is gone: a draft says something else', async () => {
    const { read } = mailbox({ Drafts: [['<a@example.test>']], Sent: [] });
    expect((await read()).has(row('<a@example.test>', 'Sent', { sentAt: 100 }))).toBe('not_there');
  });

  it('that its owner marked as deleted is gone, though the server has not taken it away yet', async () => {
    const { read } = mailbox({ INBOX: [['<a@example.test>', 100, { deleted: true }], ['<b@example.test>', 100, { deleted: true }]], Sent: [['<b@example.test>', 100]] });
    const { has } = await read();
    expect(has(row('<a@example.test>', 'INBOX', { sentAt: 100 }))).toBe('not_there');
    // As a mail program moves one at a server without MOVE: put in the other folder, and marked here.
    expect(has(row('<b@example.test>', 'INBOX', { sentAt: 100 }))).toBe('there');
  });
});

describe('an appointment that lies in two calendars', () => {
  const inTwo = async (holds: Readonly<Record<string, string | null>>) => {
    const item = (path: string, etag: string | null | undefined) => ({ uid: 'u1', sourcePath: `${path}u1.ics`, ...(etag !== null ? { etag } : {}) }) as never;
    const source = {
      listFolders: async () => ['/mine/', '/team/'].map((path) => ({ path, name: path })),
      listSince: async ({ path }: { path: string }) => ({ items: holds[path] === undefined ? [] : [{ item: item(path, holds[path]), icalendar: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n' }], nextCursor: { value: '1' } }),
    } as unknown as CalendarSource;
    const deps = { tenantId: TENANT, mappingId: MAPPING, source, target: {}, ledger: new MemoryLedger(), sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true } as never;
    const { has } = await readTheOldAccount('calendar', deps);
    return (more: Partial<LedgerRecord> = {}) => has(row('u1', '/mine/', { itemType: 'calendar', naturalKeyHash: naturalKeyForCalendar({ uid: 'u1', sourcePath: '/mine/u1.ics' } as never), sourceVersion: 'one', ...more }));
  };

  it('is there in its own calendar, whatever became of it there', async () => {
    expect((await inTwo({ '/mine/': 'another', '/team/': 'one' }))()).toBe('there');
  });
  it('gone from its own, it is there where the other has the very same one, or where a pass saw it go', async () => {
    expect((await inTwo({ '/team/': 'one' }))()).toBe('there');
    expect((await inTwo({ '/team/': 'another' }))({ movedToCollection: '/team/' })).toBe('there');
  });
  it('and not where the one in the other says something else: ours can be the last that says it', async () => {
    expect((await inTwo({ '/team/': 'another' }))()).toBe('cannot_tell');
    expect((await inTwo({ '/team/': 'another' }))({ sourceVersion: undefined })).toBe('cannot_tell');
  });
  it('nor where its server gives neither of them a version: that is two times nothing, and not the same one', async () => {
    expect((await inTwo({ '/team/': null }))({ sourceVersion: undefined })).toBe('cannot_tell');
    expect((await inTwo({ '/team/': '' }))({ sourceVersion: '' })).toBe('cannot_tell');
  });
});

describe('a file at a server that gives it no number', () => {
  const found = async (etag: string | undefined, copied: string | undefined) => {
    const source = {
      listFolders: async () => [{ path: 'work', name: 'work' }],
      listSince: async () => ({ items: [{ item: { path: 'work/plan.txt', name: 'plan.txt', isDirectory: false, size: 1, ...(etag !== undefined ? { etag } : {}), modifiedAt: '2026-11-01T00:00:00Z' } }], nextCursor: { value: '1' } }),
    };
    const deps = { tenantId: TENANT, mappingId: MAPPING, source, target: {}, ledger: new MemoryLedger(), sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true } as never;
    return (await readTheOldAccount('file', deps)).has(row('x', 'work', { itemType: 'file', naturalKeyHash: fileNaturalKeyHash('work/plan.txt'), ...(copied !== undefined ? { sourceVersion: copied } : {}) }));
  };
  it('is there as it was copied, and another one can have its name by now', async () => {
    expect(await found('one', 'one')).toBe('there');
    expect(await found('another', 'one')).toBe('cannot_tell');
  });
  // As a WebDAV server without `getetag`, whose files the source hands over with an empty one. The file was thrown away, and another has its name.
  it.each([['', ''], [undefined, undefined], ['one', undefined], ['', 'one']])('with the version %j there, and %j on our row, nobody can tell', async (there, copied) => {
    expect(await found(there, copied)).toBe('cannot_tell');
  });
});

it('the top folder is one folder, whatever its source calls it: refused, what lies in it was not read, and is not gone', async () => {
  for (const top of [{ path: '', name: '' }, { path: '/', name: '/' }, {}]) {
    let refuses = false;
    const source = {
      refStaysWithFile: true,
      listFolders: async () => [top, { path: 'work', name: 'work' }],
      listSince: async (folder: object) => {
        if (folder !== top) return { items: [], nextCursor: { value: '1' } };
        if (refuses) throw new Error('503 not now');
        return { items: [{ item: { path: 'plan.txt', name: 'plan.txt', isDirectory: false, size: 1, modifiedAt: '2026-11-01T00:00:00Z', sourceRef: 'n1' } }], nextCursor: { value: '1' } };
      },
    };
    const deps = { tenantId: TENANT, mappingId: MAPPING, source, target: {}, ledger: new MemoryLedger(), sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true } as never;
    const ours = row('x', '/', { itemType: 'file', naturalKeyHash: fileNaturalKeyHash('plan.txt'), sourceRef: 'n1' });
    expect((await readTheOldAccount('file', deps)).has(ours), JSON.stringify(top)).toBe('there');
    refuses = true;
    expect((await readTheOldAccount('file', deps)).has(ours), JSON.stringify(top)).toBe('not_read');
  }
});

describe('the reading', () => {
  it('begins at the beginning, makes nothing in the new account, and keeps no place', async () => {
    const { read, made, cursorsAsked, cursors } = mailbox({ INBOX: [['<a@example.test>']] });
    await cursors.set(TENANT, MAPPING, 'INBOX', { value: '5' });
    const { collections } = await read();
    expect(cursorsAsked).toEqual([undefined]);
    expect(made).not.toHaveBeenCalled();
    expect(await cursors.get(TENANT, MAPPING, 'INBOX')).toEqual({ value: '5' });
    expect(collections).toEqual([{ path: 'INBOX', place: expect.objectContaining({ path: 'INBOX', specialUse: 'inbox' }) }]);
  });

  it('that runs out of time knows nothing of the collections that had no turn', async () => {
    const { read } = mailbox({ INBOX: [['<a@example.test>', 100]], Sent: [['<b@example.test>', 100]] });
    let clock = 0;
    const { has } = await read({ until: 1, now: () => clock++ });
    expect(has(row('<a@example.test>', 'INBOX', { sentAt: 100 }))).toBe('there');
    expect(has(row('<b@example.test>', 'Sent', { sentAt: 100 }))).toBe('not_read');
  });

  it('of an account that refuses every folder is no answer', async () => {
    await expect(mailbox({}, { refuses: ['INBOX', 'Sent'] }).read()).rejects.toThrow('not now');
  });
});

it.each([['calendar', naturalKeyForCalendar], ['task', naturalKeyForTask]] as const)('a %s goes by its own key, and nothing is measured at the new account', async (domain: DiscoveryDomain, keyOf) => {
  const item = { uid: 'u1', sourcePath: '/c/u1.ics' } as never;
  const source = {
    listFolders: async () => [{ path: '/c/', name: 'C' }],
    listSince: async () => ({ items: [{ item, icalendar: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n' }], nextCursor: { value: '1' }, unreadable: 0 }),
  } as unknown as CalendarSource;
  const recordTargetScheduling = vi.fn();
  const deps = { tenantId: TENANT, mappingId: MAPPING, source, target: {}, ledger: new MemoryLedger(), sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, recordTargetScheduling } as never;
  const { has } = await readTheOldAccount(domain, deps);
  expect(has(row('x', '/c/', { itemType: domain, naturalKeyHash: keyOf(item) }))).toBe('there');
  expect(has(row('x', '/c/', { itemType: domain, naturalKeyHash: 'another' }))).toBe('not_there');
  expect(recordTargetScheduling).not.toHaveBeenCalled();
});
