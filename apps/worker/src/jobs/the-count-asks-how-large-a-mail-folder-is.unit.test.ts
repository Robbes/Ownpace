// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE COUNT BEFORE START ASKS HOW LARGE A MAIL FOLDER IS (workplan 0171 T14),
 * on managed.
 *
 * Microsoft's listing of mail gives no size with a message. So the last screen
 * before a start had none to show for a full mailbox, and told of 0 B to copy.
 * Its source can say how large a folder is as a whole, and the count asks it.
 * The appliance's half, with the product's own source and store, is
 * `a-size-for-microsofts-mail-before-start.unit.test.ts`; here is what the
 * managed job adds: that it asks for mail alone, and not where a migration
 * copies the last 90 days, which is less than a folder holds.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiscoveryDomain, RecentOnlySetting } from '@openmig/shared';

const FOLDERS = [
  { path: 'Inbox', name: 'Inbox', specialUse: 'inbox', items: 3, bytes: 3_000 },
  { path: 'Projects', name: 'Projects', specialUse: 'normal', items: 2, bytes: 400 },
  { path: 'Deleted Items', name: 'Deleted Items', specialUse: 'trash', items: 4, bytes: 900 },
];

const made = vi.hoisted(() => ({ recentOnly: undefined as unknown, asked: [] as string[] }));

vi.mock('@openmig/orchestration/build-deps-from-mapping', () => ({
  readRecentOnly: () => Promise.resolve(made.recentOnly),
  // A source that lists no sizes and can say how large a folder is, for every data type.
  buildDomainDepsFromMapping: () =>
    Promise.resolve({
      source: {
        listFolders: () => Promise.resolve(FOLDERS),
        listSince: (f: (typeof FOLDERS)[number]) =>
          Promise.resolve({
            items: Array.from({ length: f.items }, (_, n) => ({
              messageId: `<${n}@${f.specialUse}>`,
              receivedAt: '2026-12-30T10:00:00Z',
            })),
            nextCursor: { value: '' },
          }),
        bytesIn: (f: (typeof FOLDERS)[number]) => {
          made.asked.push(f.path);
          return Promise.resolve(f.bytes);
        },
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
const count = (domain: DiscoveryDomain) => buildTask({} as never, 't' as never, 'm' as never, domain).run();

beforeEach(() => {
  made.recentOnly = undefined;
  made.asked.length = 0;
});

describe('the managed count of mail whose listing gives no size', () => {
  it('adds up what its folders say, without one that stays behind', async () => {
    expect(await count('email')).toMatchObject({ items: 5, bytes: 3_400, excludedItems: 4 });
    expect(made.asked).toEqual(['Inbox', 'Projects']);
  });

  it('has no size where a migration copies the last 90 days alone, and asks no folder', async () => {
    made.recentOnly = { days: 90, anchor: '2027-01-02T00:00:00.000Z' } satisfies RecentOnlySetting;
    const counted = await count('email');
    expect(counted.items).toBe(5);
    expect(counted).not.toHaveProperty('bytes');
    expect(made.asked).toEqual([]);
  });

  it.each(['calendar', 'contact', 'task'] as const)('asks it of no %s', async (domain) => {
    const counted = await count(domain);
    expect(counted.items).toBe(9);
    expect(counted).not.toHaveProperty('bytes');
    expect(made.asked).toEqual([]);
  });
});
