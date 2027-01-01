// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT CAME BACK IS NOT OFFERED FOR REMOVAL (0092 T34, 2027-01-01).
 *
 * *Deleted in the old account* asks whether a copy may go too. Of something that is still there, the answer takes what
 * may be the only copy, and no later pass makes it again. Outlook, Google Calendar and a Nextcloud name what left a
 * folder, and they do so once. So when it was put back where it came from, and a worker was restarted before that was
 * written down, all that the next pass heard was that it had left the other place.
 *
 * So each of these is cut off at every write it makes, one after another, and then goes on. Over the real passes, with
 * every kind of account.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiscoveryDomain, MappingId, TenantId } from '@openmig/shared';
import { applyDeletion } from './apply-deletion.ts';
import { BOOK_KINDS, MAPPING as BOOK_MAPPING, migration as ofBooks, TENANT as BOOK_TENANT } from './__testing__/address-books.ts';
import { KINDS, MAPPING as CALENDAR_MAPPING, migration as ofCalendars, TASK_KINDS, TENANT as CALENDAR_TENANT } from './__testing__/calendars.ts';
import { MAPPING, migration as ofMail, TENANT } from './__testing__/mailboxes.ts';
import type { MemoryLedger } from './__testing__/memory.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

/** One pass can be after the switch, and one folder can refuse to be read in it, or be missing from the list. */
interface How {
  readonly switched?: boolean;
  readonly closed?: string;
  readonly away?: string;
}
interface Account {
  readonly of: readonly [TenantId, MappingId, DiscoveryDomain];
  /** Three places in the old account, in the order that they are listed. Mail has two, and its first is the third one too. */
  readonly places: readonly [string, string, string];
  readonly ledger: MemoryLedger;
  readonly cursors: object;
  readonly target: object;
  readonly put: (place: string, what?: string) => void;
  readonly remove: (place: string, what?: string) => void;
  readonly pass: (how: How) => Promise<unknown>;
  readonly copies: () => number;
  /** The place a row's copy was made from. */
  readonly nameOf: (path: string) => string | undefined;
}

/** What a folder source answers, with one folder that cannot be read, or that is not on the list. */
function disturbed(source: { listFolders: unknown; listSince: unknown }, now: { how: How }, nameOf: (path: string) => string | undefined): void {
  const listFolders = (source.listFolders as () => Promise<Array<{ path: string }>>).bind(source);
  const listSince = (source.listSince as (...asked: unknown[]) => Promise<unknown>).bind(source);
  source.listFolders = async () => (await listFolders()).filter(({ path }) => now.how.away === undefined || nameOf(path) !== now.how.away);
  source.listSince = async (...asked: unknown[]) => {
    if (now.how.closed !== undefined && nameOf((asked[0] as { path: string }).path) === now.how.closed) throw new Error('503 not now');
    return listSince(...asked);
  };
}

const ACCOUNTS: ReadonlyArray<readonly [string, () => Account]> = [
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
        nameOf: (path) => path,
      };
    };
    return [`mail at ${server === 'IMAP' ? 'an IMAP server' : 'Microsoft'}`, account] as const;
  }),
  ...[...KINDS, ...TASK_KINDS].map(([kind, make]) => {
    const account = (): Account => {
      const old = make();
      const m = ofCalendars(old);
      const now = { how: {} as How };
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
        nameOf,
      };
    };
    return [kind, account] as const;
  }),
  ...BOOK_KINDS.map(([kind, make]) => {
    const account = (): Account => {
      const old = make();
      const m = ofBooks(old);
      const now = { how: {} as How };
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
        nameOf,
      };
    };
    return [`people: ${kind}`, account] as const;
  }),
];

/** What its owner sees on *Deleted in the old account*, and can have removed. */
async function offers({ ledger, of }: Account): Promise<ReadonlyArray<string>> {
  const claims = await ledger.listDeletions(...of);
  return claims.filter((claim) => claim.decided === undefined && claim.acknowledgedAt === undefined && claim.evidence !== 'inferred').map((claim) => claim.naturalKeyHash);
}
/** Those of them that are wrong: the item is where that copy was made from, or the copy is the only one. */
async function wrongOffers(account: Account, isIn: ReadonlyArray<string>): Promise<ReadonlyArray<string>> {
  const wrong: string[] = [];
  for (const key of await offers(account)) {
    const place = account.nameOf((await account.ledger.find(...account.of, key))?.collection ?? '') ?? '?';
    if (isIn.includes(place) || account.copies() < 2) wrong.push(`the copy of ${place}, of ${account.copies()}`);
  }
  return wrong;
}
async function pressAll(account: Account): Promise<void> {
  const [tenantId, mappingId, domain] = account.of;
  for (const key of await offers(account)) {
    await applyDeletion(
      { tenantId, mappingId, domain, ledger: account.ledger, target: account.target, policy: 'apply_deletions', sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true } as Parameters<typeof applyDeletion>[0],
      key,
    );
  }
}

/** A worker that is restarted at its n-th write to what is kept. */
function restartedAt(stores: ReadonlyArray<object>) {
  const now = { at: 0, writes: 0 };
  const WRITES = /^(record|clear|set$|forget|resolve|supersede|mark|rename|end)/;
  for (const store of stores as ReadonlyArray<Record<string, unknown>>) {
    const names = new Set<string>();
    for (let of = store as object; of !== Object.prototype; of = Object.getPrototypeOf(of) as object) for (const name of Object.getOwnPropertyNames(of)) names.add(name);
    for (const name of names) {
      const was = store[name];
      if (!WRITES.test(name) || typeof was !== 'function') continue;
      store[name] = (...sent: unknown[]) => {
        if (now.at > 0 && (now.writes += 1) >= now.at) throw new Error('the worker was restarted here');
        return (was as (...all: unknown[]) => unknown).apply(store, sent);
      };
    }
  }
  return now;
}

/** What happened until the pass that is cut off, and where the item is then. */
const DAYS: ReadonlyArray<readonly [string, (account: Account) => Promise<ReadonlyArray<string>>]> = [
  [
    'moved, told so, and put back',
    async ({ put, remove, pass, places: [home, other] }) => {
      put(home);
      await pass({});
      remove(home);
      put(other);
      await pass({});
      remove(other);
      put(home);
      return [home];
    },
  ],
  [
    'moved, told so, and put back, with one more left where it was',
    async ({ put, remove, pass, places: [home, other] }) => {
      put(home);
      await pass({});
      remove(home);
      put(other);
      await pass({});
      put(home);
      return [home, other];
    },
  ],
  [
    'put back in the first of two places, whose copy was removed on its owner’s word',
    async (account) => {
      const { put, remove, pass, places: [home, other] } = account;
      put(home);
      put(other);
      await pass({});
      remove(home);
      await pass({});
      await pressAll(account);
      remove(other);
      put(home);
      return [home];
    },
  ],
  [
    'put back in that one, while the other will not be read',
    async (account) => {
      const { put, remove, pass, places: [home, other] } = account;
      put(home);
      put(other);
      await pass({});
      remove(home);
      await pass({});
      await pressAll(account);
      remove(other);
      put(home);
      await pass({ closed: other });
      return [home];
    },
  ],
  [
    'put back in the first of three places, whose copy was removed, out of both others at once',
    async (account) => {
      const { put, remove, pass, places } = account;
      const there = new Set(places);
      for (const place of there) put(place);
      await pass({});
      const [home, ...others] = [...there];
      remove(home!);
      await pass({});
      await pressAll(account);
      for (const place of others) remove(place);
      put(home!);
      return [home!];
    },
  ],
  [
    'gone from one of two places after the switch, and put back after a way back',
    async ({ put, remove, pass, places: [home, other, third] }) => {
      put(other);
      put(home);
      await pass({});
      remove(home);
      await pass({ switched: true });
      await pass({});
      put(home);
      await pass({ closed: third });
      return [home, other];
    },
  ],
  [
    'put in a second place while the first was missing from the list, and taken out of it again',
    async ({ put, remove, pass, places: [home, other] }) => {
      put(home);
      await pass({});
      put(other);
      await pass({ away: home });
      await pass({});
      remove(other);
      return [home];
    },
  ],
];

it.each(['IMAP', 'Microsoft'] as const)('a mail in two folders, one of them missing from the list while the other’s went to the bin, is offered until that one is back: %s', async (server) => {
  const m = ofMail(server);
  const ID = '<one@example.org>';
  const offered = async () => {
    const claims = (await m.ledger.listDeletions(TENANT, MAPPING, 'email')).filter((claim) => claim.evidence !== 'inferred');
    return (await Promise.all(claims.map((claim) => m.ledger.find(TENANT, MAPPING, 'email', claim.naturalKeyHash)))).map((row) => row?.collection).sort();
  };
  m.put('INBOX', ID);
  m.put('Work', ID);
  await m.pass();
  m.move('INBOX', 'Trash', ID);
  m.state.away = 'Work';
  await m.pass();
  m.state.away = undefined;
  await m.pass();
  expect(await offered()).toEqual(['INBOX']);
});

describe.each(ACCOUNTS)('%s', (_kind, make) => {
  it.each(DAYS)('%s: its copy is not offered, wherever a pass is cut off', async (_what, day) => {
    for (let at = 0; ; at += 1) {
      const account = make();
      const restart = restartedAt([account.ledger, account.cursors]);
      const isIn = await day(account);
      restart.at = at;
      if (at > 0) await account.pass({}).catch(() => undefined);
      const wasCut = at === 0 || restart.writes >= at;
      restart.at = 0;
      for (let time = 0; time < 3; time += 1) {
        await account.pass({});
        expect(await wrongOffers(account, isIn), `cut off at write ${at}, pass ${time + 1} after it`).toEqual([]);
      }
      // Whoever has all that is offered removed, and that is allowed, has a copy left.
      await pressAll(account);
      for (let time = 0; time < 2; time += 1) await account.pass({});
      await pressAll(account);
      expect(account.copies(), `cut off at write ${at}`).toBeGreaterThan(0);
      if (!wasCut) break;
    }
  });

  it('a copy that was removed on its owner’s word stays away when the item is put back there, beside the one it has', async () => {
    const account = make();
    const { put, remove, pass, copies, places: [home, other] } = account;
    put(home);
    put(other);
    await pass({});
    expect(copies()).toBe(2);
    remove(home);
    for (let time = 0; time < 3; time += 1) await pass({});
    await pressAll(account);
    const left = copies();
    put(home);
    for (let time = 0; time < 3; time += 1) await pass({});
    expect(copies()).toBe(left);
    expect(await wrongOffers(account, [home, other])).toEqual([]);
  });

  it('a folder that has to be read again for one item is, though another came back to it in the same pass', async () => {
    const { put, remove, pass, copies, places: [home, other] } = make();
    put(home, 'one');
    put(other, 'two');
    await pass({});
    for (const [what, from, to] of [['one', home, other], ['two', other, home]] as const) {
      remove(from, what);
      put(to, what);
    }
    await pass({});
    expect(copies(), 'each was moved, and has the copy that it had').toBe(2);
    // The one is back and stays where it was, too. The other is back, and no more than that.
    put(home, 'one');
    remove(home, 'two');
    put(other, 'two');
    for (let time = 0; time < 3; time += 1) await pass({});
    expect(copies(), 'so the one has a copy in each').toBe(3);
  });
});
