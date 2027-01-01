// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A COPY ITS OWNER TOOK AWAY IN THE NEW ACCOUNT, AND THE ITEM CHANGES IN THE OLD ONE (0092 T29, 2027-01-01).
 *
 * People use the new account while the copying still goes on. They throw an appointment away there, or file an
 * email in another folder. Such a copy is not made again (arch §11.1), and no change is written to it. But
 * that was written down nowhere. An old account that lists everything on every pass showed the same change each
 * time, and each time the whole file was fetched there and sent here, to be refused once more. Of an email it was
 * *read* or *flagged*, and then the folder's cursor was held as well, for good.
 *
 * So one change is asked for once. Over the real passes and the real writers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, type FileSource, type RawFileItem } from '@openmig/shared';
import { CalDAVTargetWriter } from '../../engines/src/caldav-target-writer.ts';
import { BOOK_KINDS, BOOKS, migration as ofBooks } from './__testing__/address-books.ts';
import { KINDS, MAPPING, TASK_KINDS, TENANT } from './__testing__/calendars.ts';
import { DAV_ACCOUNT_URL, DavAccount } from './__testing__/dav-account.ts';
import { cirruxDrive, webdavFiles } from './__testing__/file-accounts.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';
import { runCalendarSync, runFileSync, runTaskSync } from './dav-sync.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** What is sent to the new account, rather than asked of it. */
const writes = (asked: ReadonlyArray<string>) => asked.filter((request) => request.startsWith('PUT '));

/** Its owner throws everything away there. */
function emptied(account: DavAccount): void {
  for (const { objects } of account.collections.values()) objects.clear();
}

/** One migration of appointments, tasks or contacts, with one item in it that has its copy. */
const kinds = [
  ...[...KINDS, ...TASK_KINDS].map(
    ([kind, make]) =>
      [
        make().tasks ? `tasks at ${kind}` : `appointments at ${kind}`,
        () => {
          const old = make();
          const [ledger, cursors, account] = [new MemoryLedger(), new MemoryCursorStore(), new DavAccount()];
          // As the real ledger has it: a row that names no status is of a copy we made.
          const recordIfAbsent = ledger.recordIfAbsent.bind(ledger);
          ledger.recordIfAbsent = (record) => recordIfAbsent({ status: 'copied', ...record });
          const domain = old.tasks ? ('task' as const) : ('calendar' as const);
          const pass = () =>
            (old.tasks ? runTaskSync : runCalendarSync)({
              tenantId: TENANT,
              mappingId: MAPPING,
              source: old.source,
              target: new CalDAVTargetWriter(
                { url: DAV_ACCOUNT_URL, username: 'noor', password: 'app-password' },
                { ledger, tenantId: TENANT, mappingId: MAPPING, httpClient: account, domain },
              ),
              ledger,
              cursors,
              sourceIsAuthorityOnExistence: true,
              stillTheAuthority: async () => true,
            });
          return { account, pass, put: () => old.put('Mine', 'one', 'first'), change: (to: string) => old.change('Mine', 'one', to) };
        },
      ] as const,
  ),
  ...BOOK_KINDS.map(
    ([kind, make]) =>
      [
        `contacts at ${kind}`,
        () => {
          const old = make();
          const { account, pass } = ofBooks(old);
          return { account, pass: () => pass(), put: () => old.put(BOOKS[0]!, 'one', '01'), change: (to: string) => old.put(BOOKS[0]!, 'one', to) };
        },
      ] as const,
  ),
];

describe.each(kinds)('%s', (_kind, make) => {
  it('asks the new account once for a change of what is not there any more, and does not make it again', async () => {
    const { account, pass, put, change } = make();
    put();
    expect((await pass()).created).toBe(1);
    emptied(account);

    change('02');
    account.asked.length = 0;
    expect((await pass()).goneFromTarget).toBe(1);
    expect(writes(account.asked)).toHaveLength(1);

    // And is quiet from then on, whatever its old account lists.
    account.asked.length = 0;
    for (let time = 0; time < 3; time += 1) expect(await pass()).toMatchObject({ failed: 0, created: 0, updated: 0 });
    expect(writes(account.asked)).toEqual([]);
    expect(account.asked.some((request) => request.startsWith('HEAD '))).toBe(false);

    // The next change is a question of its own.
    change('03');
    expect((await pass()).goneFromTarget).toBe(1);
    expect(writes(account.asked)).toHaveLength(1);
    expect([...account.collections.values()].flatMap(({ objects }) => [...objects.keys()])).toEqual([]);
  });

  it('goes on writing the changes of a copy that is there', async () => {
    const { account, pass, put, change } = make();
    put();
    await pass();
    for (const to of ['02', '03']) {
      change(to);
      expect((await pass()).updated).toBe(1);
      expect([...account.collections.values()].flatMap(({ objects }) => [...objects.values()]).map(({ data }) => data.includes(to))).toEqual([true]);
    }
  });
});

describe('a file', () => {
  const T = asTenantId('00920029-e29b-41d4-a716-446655440011');
  const M = asMappingId('00920029-e29b-41d4-a716-446655440012');

  /** An old account with no cursor, as most of them: it lists everything each time. What is fetched of it is counted. */
  function oldAccount() {
    const files = new Map<string, { text: string; version: number }>();
    const fetched: string[] = [];
    const source = {
      listFolders: async () => [{ path: '' }],
      listSince: async () => ({
        items: [...files].map(([path, { text, version }]) => ({
          item: { path, name: path, isDirectory: false, size: text.length, modifiedAt: '2026-06-19T09:00:00Z', sourceRef: `id-${path}`, etag: `${version}` },
        })),
        nextCursor: { value: '1' },
      }),
      listKeys: async () => [...files.keys()],
      fetch: async (item: RawFileItem['item']) => {
        fetched.push(item.path);
        return { item, content: new TextEncoder().encode(files.get(item.path)!.text) };
      },
    } as unknown as FileSource;
    return { source, files, fetched };
  }

  const accounts = {
    'a WebDAV server': (ledger: MemoryLedger) => {
      const files = webdavFiles({ ledger, tenantId: T, mappingId: M }, { keepsAccents: 'in one way' });
      return { ...files, loses: (path: string) => void files.loses(path) };
    },
    // In its trash only, it is the person's from then on, which was never asked for twice (0160 T2b).
    'Cirrux Drive, its trash emptied,': () => cirruxDrive(),
  };

  it.each(Object.keys(accounts) as Array<keyof typeof accounts>)('is not fetched again on every pass for a copy that is not at %s any more', async (where) => {
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    const { source, files, fetched } = oldAccount();
    const account = accounts[where](ledger);
    const pass = () =>
      runFileSync({ tenantId: T, mappingId: M, source, target: account.target(), ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true });

    files.set('report.txt', { text: 'the report of May', version: 1 });
    files.set('photo.jpg', { text: 'a photo', version: 1 });
    await pass();
    expect(fetched).toEqual(['report.txt', 'photo.jpg']);

    account.loses('report.txt');
    files.set('report.txt', { text: 'the report of June', version: 2 });
    fetched.length = 0;
    const written = vi.spyOn(ledger, 'recordUpdate');
    expect((await pass()).goneFromTarget).toBe(1);
    for (let time = 0; time < 3; time += 1) expect(await pass()).toMatchObject({ failed: 0, created: 0, updated: 0 });
    expect(fetched).toEqual(['report.txt']);
    expect(written, 'the usage meter reads a row that is written again as a copy').not.toHaveBeenCalled();
    expect(account.holds()).toEqual({ 'photo.jpg': 'a photo' });

    // And the other one is followed as ever.
    files.set('photo.jpg', { text: 'a better photo', version: 2 });
    expect((await pass()).updated).toBe(1);
    expect(account.holds()).toEqual({ 'photo.jpg': 'a better photo' });
  });
});
