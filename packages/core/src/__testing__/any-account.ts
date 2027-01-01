// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN OLD ACCOUNT OF ANY KIND, and the new one beside it, behind the real passes: mail at two kinds of servers, calendars
 * and lists of tasks at six, and address books at two. For what holds for all of them alike (0092 T34, T35).
 */
import type { DiscoveryDomain, MappingId, TenantId } from '@openmig/shared';
import { BOOK_KINDS, MAPPING as BOOK_MAPPING, migration as ofBooks, TENANT as BOOK_TENANT } from './address-books.ts';
import { KINDS, MAPPING as CALENDAR_MAPPING, migration as ofCalendars, TASK_KINDS, TENANT as CALENDAR_TENANT } from './calendars.ts';
import { MAPPING, migration as ofMail, TENANT } from './mailboxes.ts';
import type { MemoryCursorStore, MemoryLedger } from './memory.ts';

/** One pass can be after the switch, and one folder can refuse to be read in it, or be missing from the list. */
export interface How {
  readonly switched?: boolean;
  readonly closed?: string;
  readonly away?: string;
}
export interface Account {
  readonly of: readonly [TenantId, MappingId, DiscoveryDomain];
  /** Three places in the old account, in the order that they are listed. Mail has two, and its first is the third one too. */
  readonly places: readonly [string, string, string];
  readonly ledger: MemoryLedger;
  readonly cursors: MemoryCursorStore;
  readonly target: object;
  readonly put: (place: string, what?: string) => void;
  readonly remove: (place: string, what?: string) => void;
  readonly pass: (how: How) => Promise<unknown>;
  readonly copies: () => number;
  /** How many times a place was read from its beginning. */
  readonly readWhole: () => number;
  /** The place a row's copy was made from. */
  readonly nameOf: (path: string) => string | undefined;
}

/** What a folder source answers, with one folder that cannot be read, or that is not on the list. */
function disturbed(source: { listFolders: unknown; listSince: unknown }, now: { how: How; readWhole: number }, nameOf: (path: string) => string | undefined): void {
  const listFolders = (source.listFolders as () => Promise<Array<{ path: string }>>).bind(source);
  const listSince = (source.listSince as (...asked: unknown[]) => Promise<unknown>).bind(source);
  source.listFolders = async () => (await listFolders()).filter(({ path }) => now.how.away === undefined || nameOf(path) !== now.how.away);
  source.listSince = async (...asked: unknown[]) => {
    if (now.how.closed !== undefined && nameOf((asked[0] as { path: string }).path) === now.how.closed) throw new Error('503 not now');
    if (asked[1] === undefined) now.readWhole += 1;
    return listSince(...asked);
  };
}

export const ACCOUNTS: ReadonlyArray<readonly [string, () => Account]> = [
  ...(['IMAP', 'Microsoft'] as const).map((server) => {
    const account = (): Account => {
      const m = ofMail(server);
      const mail = (what: string) => `<${what}@example.org>`;
      const target = m.target as unknown as { store: Map<string, { targetId: string }>; removeItem: (id: string) => Promise<{ kind: string }> };
      target.removeItem = async (id) => {
        for (const [at, { targetId }] of [...target.store]) if (targetId === id) target.store.delete(at);
        return { kind: 'binned' };
      };
      return {
        of: [TENANT, MAPPING, 'email'],
        places: ['INBOX', 'Work', 'INBOX'],
        ledger: m.ledger,
        cursors: m.cursors,
        target: m.target,
        put: (place, what = 'one') => m.put(place, mail(what)),
        remove: (place, what = 'one') => m.throwAway(place, mail(what)),
        pass: async ({ switched, closed, away }) => {
          Object.assign(m.state, { closed, away });
          await m.pass(switched ? { sourceIsAuthorityOnExistence: false, stillTheAuthority: async () => false } : {});
        },
        copies: () => target.store.size,
        readWhole: () => m.state.readWhole,
        nameOf: (path) => path,
      };
    };
    return [`mail at ${server === 'IMAP' ? 'an IMAP server' : 'Microsoft'}`, account] as const;
  }),
  ...[...KINDS, ...TASK_KINDS].map(([kind, make]) => {
    const account = (): Account => {
      const old = make();
      const m = ofCalendars(old);
      const now = { how: {} as How, readWhole: 0 };
      const places = ['Mine', 'Team', 'Club'] as const;
      const nameOf = (path: string) => places.find((place) => old.pathOf(place) === path);
      disturbed(old.source, now, nameOf);
      return {
        of: [CALENDAR_TENANT, CALENDAR_MAPPING, old.tasks ? 'task' : 'calendar'],
        places,
        ledger: m.ledger,
        cursors: m.cursors,
        target: m.target,
        put: (place, what = 'one') => old.put(place, what, 'lunch'),
        remove: (place, what = 'one') => old.remove(place, what),
        pass: (how) => ((now.how = how), m.pass(undefined, how.switched === true)),
        copies: () => m.target.copies.size,
        readWhole: () => now.readWhole,
        nameOf,
      };
    };
    return [kind, account] as const;
  }),
  ...BOOK_KINDS.map(([kind, make]) => {
    const account = (): Account => {
      const old = make();
      const m = ofBooks(old);
      const now = { how: {} as How, readWhole: 0 };
      const places = ['Contacts', 'Work', 'Club'] as const;
      const nameOf = (path: string) => places.find((place) => old.pathOf(place) === path);
      disturbed(m.source, now, nameOf);
      return {
        of: [BOOK_TENANT, BOOK_MAPPING, 'contact'],
        places,
        ledger: m.ledger,
        cursors: m.cursors,
        target: m.target,
        put: (place, what = 'one') => old.put(place as (typeof places)[number], what, '06 1'),
        remove: (place, what = 'one') => old.remove(place as (typeof places)[number], what),
        pass: (how) => ((now.how = how), m.pass(how.switched === true)),
        copies: () => [...m.account.collections.values()].reduce((sum, { objects }) => sum + objects.size, 0),
        readWhole: () => now.readWhole,
        nameOf,
      };
    };
    return [`people: ${kind}`, account] as const;
  }),
];
