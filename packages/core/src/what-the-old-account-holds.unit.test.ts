// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHETHER THE OLD ACCOUNT STILL HAS AN ITEM (workplan 0190). A last copy hangs on this, so each answer that is not sure is no *there*. Read
 * through the real pass of each kind, which writes nothing while it is asked this.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asMappingId, asTenantId, naturalKeyForCalendar, naturalKeyForTask, naturalKeyHash, placeKeyHash,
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

type Letter = readonly [id: string, sentAt?: number];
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
      const items = (holds[folder.path] ?? []).map(([messageId, sentAt], n): MailItem => ({ messageId, folder, keywords: [], receivedAt: '2026-12-31T09:00:00Z', sourceRef: `${folder.path}:${n}`, ...(sentAt !== undefined ? { sentAt } : {}) }));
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
    const { read } = mailbox({ INBOX: [['<a@example.test>']], Sent: [['<b@example.test>']] });
    const { has } = await read();
    expect(has(row('<a@example.test>', 'INBOX'))).toBe('there');
    expect(has(row('<b@example.test>', 'INBOX'))).toBe('there');
    expect(has(row('<c@example.test>', 'INBOX'))).toBe('not_there');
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
    const { read } = mailbox({ INBOX: [['<a@example.test>']], Sent: [['<a@example.test>']] });
    const key = naturalKeyHash('<a@example.test>');
    const second = row('<a@example.test>', 'Sent', { naturalKeyHash: placeKeyHash(key, 'Sent'), placeOf: key });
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
    const { read } = mailbox({ INBOX: [['<a@example.test>']], Sent: [['<b@example.test>']] });
    let clock = 0;
    const { has } = await read({ until: 1, now: () => clock++ });
    expect(has(row('<a@example.test>', 'INBOX'))).toBe('there');
    expect(has(row('<b@example.test>', 'Sent'))).toBe('not_read');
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
