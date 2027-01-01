// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AFTER THE SWITCH AN UPDATE BRINGS NOTHING BACK (0092 T35, 2027-01-01).
 *
 * An item has a copy for each of its folders, calendars, lists or address books. Earlier versions gave it one, and told it
 * as moved to the other place, so after an update the missing copies are made (T30). But not for somebody who is past their
 * switch. They live in the new account by then, and may have thrown that one copy away. It came back, in the other place.
 *
 * All that is new after the switch is copied to each of its places, as before, also where that takes more than one pass.
 * And an old account that says on every pass all that it holds does not say what is news. There the missing copies are made
 * in the first pass after the update, as before. Tasks at a Nextcloud are read from their beginning once as well (T31).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type LedgerRecord, oldMovesAskedKey, ownCursorKey } from '@openmig/shared';
import { ACCOUNTS, type Account } from './__testing__/any-account.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

const passes = async ({ pass }: Account, times: number, how: Parameters<Account['pass']>[0] = {}): Promise<void> => {
  for (let time = 0; time < times; time += 1) await pass(how);
};
const AFTER = { switched: true } as const;
const rowsOf = ({ ledger }: Account): Map<string, LedgerRecord> => (ledger as unknown as { rows: Map<string, LedgerRecord> }).rows;
/** The rows of copies that an item has in a second place. */
const inASecondPlace = (account: Account): number => [...rowsOf(account).values()].filter((row) => row.placeOf !== undefined).length;

/** One item in two places as an earlier version left it: with one copy, told as moved to the second place. */
async function asBefore(account: Account): Promise<void> {
  const { put, ledger, cursors, of: [tenantId, mappingId, domain], places: [home, other] } = account;
  put(home);
  await passes(account, 1);
  put(other);
  await passes(account, 2);
  const rows = rowsOf(account);
  const [[at, second]] = [...rows].filter(([, row]) => row.placeOf !== undefined) as [[string, LedgerRecord]];
  rows.delete(at);
  await ledger.recordMove(tenantId, mappingId, domain, second.placeOf!, second.collection!);
  await cursors.forget(tenantId, mappingId, oldMovesAskedKey(domain));
  // Tasks had their cursor under the path alone, like all the others.
  for (const { collection } of [...rows.values(), second]) {
    const own = ownCursorKey(domain, collection!);
    const cursor = own === collection ? undefined : await cursors.get(tenantId, mappingId, own);
    if (!cursor) continue;
    await cursors.set(tenantId, mappingId, collection!, cursor);
    await cursors.forget(tenantId, mappingId, own);
  }
}

/** A new account that refuses everything for a while. */
function refusing({ target }: Account): { refuses: boolean } {
  const now = { refuses: false };
  const writers = target as Record<string, unknown>;
  for (const name of ['upsertEmail', 'upsertCalendarEvent', 'upsertContact']) {
    const was = writers[name] as ((...sent: unknown[]) => unknown) | undefined;
    if (typeof was !== 'function') continue;
    writers[name] = async (...sent: unknown[]) => {
      if (now.refuses) throw new Error('PUT failed with status 403: not allowed here');
      return was.apply(target, sent);
    };
  }
  return now;
}

const SAYS_ALL_AFTER_AN_UPDATE = [
  'mail at an IMAP server',
  'a calendar server that lists the whole calendar every time',
  'Microsoft',
  'a Nextcloud, which names what changed and what left',
  'a server that lists the whole list every time',
  'Google Tasks',
  'people: a server that lists the whole address book every time',
];

describe.each(ACCOUNTS)('%s', (kind, make) => {
  it('what has one copy from before gets no second one by an update after the switch, and after a way back it does', async () => {
    const account = make();
    const { cursors, of: [tenantId, mappingId, domain] } = account;
    await asBefore(account);
    await passes(account, 4, AFTER);
    expect(inASecondPlace(account)).toBe(SAYS_ALL_AFTER_AN_UPDATE.includes(kind) ? 1 : 0);
    expect(await cursors.get(tenantId, mappingId, oldMovesAskedKey(domain)), 'nor is everything read once more for it').toBeUndefined();
    await passes(account, 4);
    expect(inASecondPlace(account)).toBe(1);
  });

  it('and before the switch it gets it by the update', async () => {
    const account = make();
    await asBefore(account);
    await passes(account, 4);
    expect(inASecondPlace(account)).toBe(1);
  });

  it('what arrives after the switch in two places is copied to both, at once or one after the other', async () => {
    const account = make();
    const { put, copies, places: [home, other] } = account;
    await passes(account, 2);
    await passes(account, 1, AFTER);
    put(home, 'two');
    put(other, 'two');
    await passes(account, 2, AFTER);
    expect(copies()).toBe(2);
    put(home, 'three');
    await passes(account, 2, AFTER);
    put(other, 'three');
    await passes(account, 2, AFTER);
    expect(copies()).toBe(4);
  });

  it.each([
    ['was refused before it', { closed: false, refuses: true }],
    ['lay in two places by then, of which the last pass could not read the second', { closed: true, refuses: false }],
  ])('what %s is copied to both after it', async (_what, how) => {
    const account = make();
    const { put, pass, copies, places: [home, other] } = account;
    const now = refusing(account);
    await passes(account, 1);
    put(home, 'two');
    put(other, 'two');
    now.refuses = how.refuses;
    await pass(how.closed ? { closed: other } : {});
    await passes(account, 1, AFTER);
    now.refuses = false;
    await pass({ ...AFTER, closed: other });
    await passes(account, 3, AFTER);
    expect(copies()).toBe(2);
  });

  it('and what was copied since the switch, when *Try again* has everything read from its beginning', async () => {
    const account = make();
    const { put, copies, cursors, of: [tenantId, mappingId], places: [home, other] } = account;
    await passes(account, 2);
    await passes(account, 1, AFTER);
    put(home, 'two');
    await passes(account, 1, AFTER);
    await cursors.clear(tenantId, mappingId);
    put(other, 'two');
    await passes(account, 3, AFTER);
    expect(copies()).toBe(2);
  });
});
