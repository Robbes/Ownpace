// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE COUNT BEFORE START LEAVES OUT TRASH AND SPAM, AND SAYS SO (2026-12-23),
 * on managed.
 *
 * Its passes never copied the folders the provider marks as Trash and Spam,
 * and its count promised them. The appliance's half, held against the pass
 * itself, is `mail-in-trash-and-spam-is-not-promised.unit.test.ts`; here is
 * what the managed job adds: that it asks for mail, by the same default its
 * passes use, and for no other data type, where a folder has no such role.
 */

import { describe, it, expect, vi } from 'vitest';

const FOLDERS = [
  { path: 'INBOX', name: 'Inbox', specialUse: 'inbox', messages: 3 },
  { path: 'Deleted Items', name: 'Deleted Items', specialUse: 'trash', messages: 4 },
  { path: 'Junk', name: 'Junk', specialUse: 'junk', messages: 1 },
];

vi.mock('@openmig/orchestration/build-deps-from-mapping', () => ({
  readRecentOnly: () => Promise.resolve(undefined),
  buildDomainDepsFromMapping: () =>
    Promise.resolve({
      source: {
        listFolders: () => Promise.resolve(FOLDERS),
        listSince: (f: (typeof FOLDERS)[number]) =>
          Promise.resolve({
            items: Array.from({ length: f.messages }, (_, n) => ({ messageId: `<${n}@${f.specialUse}>`, size: 10 })),
            nextCursor: { value: '' },
          }),
      },
      close: () => Promise.resolve(),
    }),
}));

// The job opens its pools at module load and refuses without either URL;
// nothing here connects.
process.env.APP_DATABASE_URL ??= 'postgres://discovery.test.invalid/none';
process.env.SYSTEM_DATABASE_URL ??= 'postgres://discovery.test.invalid/none';

vi.mock('@openmig/ledger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/ledger')>()),
  // Asked before each folder: here the organisation is open and the grant holds.
  accessEndedNow: () => () => Promise.resolve(null),
}));

const { buildTask } = await import('./run-discovery.ts');
const count = (domain: 'email' | 'file') => buildTask({} as never, 't' as never, 'm' as never, domain).run();

describe('the managed count', () => {
  it('counts mail in Trash and Spam apart from what will be copied, by folder', async () => {
    const counted = await count('email');
    expect(counted).toMatchObject({ items: 3, bytes: 30, excludedItems: 5 });
    expect((counted.perCollection ?? []).map((c) => [c.name, c.items, c.excluded])).toEqual([
      ['Inbox', 3, undefined],
      ['Deleted Items', 4, 'trash'],
      ['Junk', 1, 'junk'],
    ]);
  });

  it('leaves out nothing of a data type that has no such folders', async () => {
    const counted = await count('file');
    expect(counted.items).toBe(8);
    expect(counted.excludedItems).toBeUndefined();
  });
});
