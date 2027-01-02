// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE COPY FOR TWO OLD ACCOUNTS (0092 T24, 2026-12-31).
 *
 * Somebody brings two old mailboxes to one new account. A mail that was sent to both addresses lies in both,
 * and there is one copy for the two of them. Thrown away in the first old account, it was offered for removal
 * there, and the press took it from the new account, where the second old account still counted on it.
 *
 * Driven through the real mail pass and the real press, and for the other data types through the press alone.
 *
 * AND OVER TWO PROTOCOLS (workplan 0190, 2027-01-02). One migration reaches the new account over JMAP, and the other over IMAP. The one copy has an id of
 * another kind in the books of each, so they took it for two, and the copy that both counted on could go. What nobody can tell apart stays.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applyEachInTurn, asMappingId, asTenantId, naturalKeyHash, placeKeyHash, type DiscoveryDomain, type LedgerRecord, type MappingId, type RemovalResult } from '@openmig/shared';
import { applyDeletion, applyRelocation, evaluateApplyDeletion, evaluateApplyRelocation } from './apply-deletion.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource, MemoryTarget } from './__testing__/memory.ts';

const T = asTenantId('00920024-e29b-41d4-a716-446655440001');
const PRIVATE = asMappingId('00920024-e29b-41d4-a716-446655440002');
const WORK = asMappingId('00920024-e29b-41d4-a716-446655440003');
const BOTH = '<to-both-addresses@example.org>';
const KEY = naturalKeyHash(BOTH);

beforeEach(() => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

/** The new mailbox, which can take a mail out again. */
class NewMailbox extends MemoryTarget {
  removeItem(targetId: string): Promise<RemovalResult> {
    const store = (this as unknown as { store: Map<string, { targetId: string }> }).store;
    for (const [key, mail] of store) if (mail.targetId === targetId) store.delete(key);
    return Promise.resolve({ removed: true, kind: 'binned' });
  }
  async holds(): Promise<string[]> {
    const there: string[] = [];
    for await (const { naturalKey } of this.listEntries()) there.push(naturalKey);
    return there.sort();
  }
}

/** Two old mailboxes, and what each migration does with them. */
function twoOldMailboxes(accounts = { [PRIVATE]: { from: 'private', to: 'new' }, [WORK]: { from: 'work', to: 'new' } } as Record<string, { from: string; to: string }>) {
  const ledger = new MemoryLedger();
  for (const [id, goes] of Object.entries(accounts)) ledger.accountsOf.set(id, goes);
  const target = new NewMailbox();
  const box = (mappingId: MappingId, ...mails: string[]) => {
    const source = new MemorySource();
    const cursors = new MemoryCursorStore();
    const put = (folderPath: string, messageId: string) =>
      source.add({ folderPath, messageId, rfc822: `Message-ID: ${messageId}\r\nSubject: x\r\n\r\nbody`, ...(folderPath === 'Trash' ? { specialUse: 'trash' as const } : {}) });
    put('Trash', `<${mappingId}@seed>`);
    source.expunge(`<${mappingId}@seed>`, 'Trash');
    for (const mail of mails) put('INBOX', mail);
    return {
      pass: () => runShadowPass({ tenantId: T, mappingId, source, target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, concurrency: 1 }),
      throwAway: (mail: string) => {
        source.expunge(mail, 'INBOX');
        put('Trash', mail);
      },
      press: (key = KEY) => applyDeletion({ tenantId: T, mappingId, domain: 'email', ledger, target, stillTheAuthority: async () => true }, key),
      before: (key = KEY) => evaluateApplyDeletion({ tenantId: T, mappingId, domain: 'email', ledger, stillTheAuthority: async () => true }, key),
      offered: async () => (await ledger.listDeletions(T, mappingId, 'email')).filter((one) => one.acknowledgedAt === undefined).map((one) => one.naturalKeyHash),
      row: () => ledger.find(T, mappingId, 'email', KEY),
      keep: (key = KEY) => ledger.resolveDeletion(T, mappingId, key, 'keep'),
    };
  };
  return { ledger, target, first: box(PRIVATE, BOTH, '<private@example.org>'), second: box(WORK, BOTH, '<work@example.org>') };
}

describe('a mail that lies in two old mailboxes', () => {
  it('has one copy, which is not removed while the other old mailbox has the mail', async () => {
    const { target, first, second } = twoOldMailboxes();
    await first.pass();
    await second.pass();
    expect(await target.holds()).toHaveLength(3);
    expect([(await first.row())?.status, (await second.row())?.status]).toEqual(['copied', 'adopted']);

    first.throwAway(BOTH);
    await first.pass();
    await second.pass();
    expect(await first.offered()).toEqual([KEY]);
    expect(await second.offered()).toEqual([]);

    // The page asks before it orders, and the removal asks once more.
    expect(await first.before()).toMatchObject({ ok: false, code: 'another_migrations_too' });
    expect(await first.press()).toMatchObject({ ok: false, code: 'another_migrations_too', reason: expect.stringContaining('one copy for both') });
    expect(await target.holds()).toHaveLength(3);
    expect((await first.row())?.status).toBe('copied');
  });

  it('goes once it was thrown away in both', async () => {
    const { target, first, second } = twoOldMailboxes();
    await first.pass();
    await second.pass();
    first.throwAway(BOTH);
    second.throwAway(BOTH);
    await first.pass();
    expect(await first.press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
    await second.pass();
    expect(await first.before()).toMatchObject({ ok: true });
    expect(await first.press()).toMatchObject({ ok: true });
    expect(await target.holds()).toEqual(['<private@example.org>', '<work@example.org>']);
  });

  it('stays where its owner chose to keep the copy, for the other old mailbox', async () => {
    const { target, first, second } = twoOldMailboxes();
    await first.pass();
    await second.pass();
    first.throwAway(BOTH);
    second.throwAway(BOTH);
    await first.pass();
    await second.pass();
    expect(await second.keep()).toBe(true);
    expect(await first.press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
    expect(await target.holds()).toHaveLength(3);
  });

  it('is found in the folder it lies in at the second one, too', async () => {
    const { ledger, target, first, second } = twoOldMailboxes();
    await first.pass();
    await second.pass();
    first.throwAway(BOTH);
    await first.pass();
    // At the second it is in a further folder, so its row has another key, and the item's own beside it.
    const row = (await second.row())!;
    const rows = (ledger as unknown as { rows: Map<string, LedgerRecord> }).rows;
    for (const [at, one] of rows) if (one === row || (one.mappingId === WORK && one.naturalKeyHash === KEY)) rows.delete(at);
    rows.set('further', { ...row, naturalKeyHash: placeKeyHash(KEY, 'Projects'), placeOf: KEY, collection: 'Projects' });
    expect(await first.press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
    expect(await target.holds()).toHaveLength(3);
  });

  it.each([
    ['another new account', { [PRIVATE]: { from: 'private', to: 'new' }, [WORK]: { from: 'work', to: 'another' } }],
    ['the same old account, brought by two migrations', { [PRIVATE]: { from: 'private', to: 'new' }, [WORK]: { from: 'private', to: 'new' } }],
  ])('and is removed where the second one is of %s', async (_what, accounts) => {
    const { target, first, second } = twoOldMailboxes(accounts as Record<string, { from: string; to: string }>);
    await first.pass();
    await second.pass();
    first.throwAway(BOTH);
    await first.pass();
    expect(await first.press()).toMatchObject({ ok: true });
    expect(await target.holds()).toHaveLength(2);
  });

  it('and a run over many goes on with the next one', async () => {
    const { target, first, second } = twoOldMailboxes();
    await first.pass();
    await second.pass();
    first.throwAway(BOTH);
    first.throwAway('<private@example.org>');
    await first.pass();
    const chosen = [KEY, naturalKeyHash('<private@example.org>')].map((key) => ({ naturalKeyHash: key, domain: 'email' as const }));
    const answers = await applyEachInTurn(chosen, (item) => first.press(item.naturalKeyHash));
    expect(answers.map((one) => ('answered' in one ? (one.answered.ok ? 'removed' : one.answered.code) : 'not tried'))).toEqual(['another_migrations_too', 'removed']);
    expect(await target.holds()).toEqual([BOTH, '<work@example.org>']);
  });
});

describe('any other copy that two old accounts share', () => {
  const removed: string[] = [];
  const target = {
    removeItem: (id: string): Promise<RemovalResult> => {
      removed.push(id);
      return Promise.resolve({ removed: true, kind: 'deleted' });
    },
    hasItem: () => Promise.resolve(true),
  };
  beforeEach(() => void removed.splice(0));

  /** One row of each migration, whose copy stands at one place unless said otherwise. */
  async function shared(domain: DiscoveryDomain, mine: Partial<LedgerRecord>, theirs: Partial<LedgerRecord>) {
    const ledger = new MemoryLedger();
    ledger.accountsOf.set(PRIVATE, { from: 'private', to: 'new' });
    ledger.accountsOf.set(WORK, { from: 'work', to: 'new' });
    const row = (mappingId: MappingId, status: 'copied' | 'adopted', more: Partial<LedgerRecord>): LedgerRecord =>
      ({ tenantId: T, mappingId, itemType: domain, collection: 'A', naturalKeyHash: 'the-item', sourceHash: 's', contentHash: 'c', targetId: '/new/1', targetVersion: '"1"', status, ...more }) as LedgerRecord;
    await ledger.recordIfAbsent(row(PRIVATE, 'copied', mine));
    await ledger.recordIfAbsent(row(WORK, 'adopted', theirs));
    await ledger.recordReportedDeletion(T, PRIVATE, domain, mine.naturalKeyHash ?? 'the-item');
    const press = () => applyDeletion({ tenantId: T, mappingId: PRIVATE, domain, ledger, target, stillTheAuthority: async () => true }, mine.naturalKeyHash ?? 'the-item');
    return { ledger, press };
  }

  it.each(['calendar', 'contact', 'task', 'file'] as const)('is not removed: %s', async (domain) => {
    const { press } = await shared(domain, {}, {});
    expect(await press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
    expect(removed).toEqual([]);
  });

  it('is found by where it stands, where the two old accounts have it under names of their own', async () => {
    // The second one brings its files into a folder of its own, and the first has that folder itself.
    const { press } = await shared('file', { naturalKeyHash: 'work/a.txt', targetId: 'work/a.txt' }, { naturalKeyHash: 'a.txt', targetId: 'work/a.txt' });
    expect(await press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
  });

  it('is not removed: a contact that is one card in two address books, of another name in each old account', async () => {
    const { press } = await shared('contact', { targetId: 'card-1', targetCollection: 'private' }, { targetId: 'card-1', targetCollection: 'work' });
    expect(await press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
    expect(removed).toEqual([]);
  });

  it('is another one, where the file of that name stands in the folder of the other migration', async () => {
    // As the ledger tells it: the other one's *a.txt*, in the folder that its files are brought into.
    const { press } = await shared('file', { naturalKeyHash: 'a.txt', targetId: 'a.txt' }, { naturalKeyHash: 'a.txt', targetId: 'Work/a.txt', status: 'copied' });
    expect(await press()).toMatchObject({ ok: true });
    expect(removed).toEqual(['a.txt']);
  });

  it('is another one, where each old account has a copy of its own', async () => {
    const { press } = await shared('calendar', {}, { targetId: '/new/2', status: 'copied' });
    expect(await press()).toMatchObject({ ok: true });
    expect(removed).toEqual(['/new/1']);
  });

  it('is found from its further folder too, by the item itself', async () => {
    const inProjects = placeKeyHash('the-item', 'Projects');
    const { press } = await shared('calendar', { naturalKeyHash: inProjects, placeOf: 'the-item', targetId: '/projects/1' }, { targetId: '/projects/1' });
    expect(await press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
    const mail = await shared('email', { naturalKeyHash: inProjects, placeOf: 'the-item' }, {});
    expect(await mail.press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
  });

  it('is told by its folder too, at a mail server whose numbers count within one', async () => {
    const { press } = await shared('email', { targetId: '5', targetCollection: 'INBOX' }, { targetId: '5', targetCollection: 'Archive' });
    expect(await press()).toMatchObject({ ok: true });
    const again = await shared('email', { targetId: '5' }, { targetId: '5', targetCollection: 'INBOX' });
    expect(await again.press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
    // Two mails with one number in two folders, in rows from before the folder was written down.
    const others = await shared('email', { targetId: '5' }, { naturalKeyHash: 'another-mail', targetId: '5' });
    expect(await others.press()).toMatchObject({ ok: true });
  });

  it('is not the other one’s any more once that one could not be copied, or was removed', async () => {
    for (const theirs of [{ status: 'failed', targetId: '' }, { status: 'left_behind', targetId: '' }, { status: 'tombstoned' }] as const) {
      const { press } = await shared('calendar', {}, theirs);
      expect(await press(), theirs.status).toMatchObject({ ok: true });
    }
    // A change that could not be written left the copy as it was, and that one is there.
    const { press } = await shared('calendar', {}, { status: 'failed' });
    expect(await press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
  });

  describe('where the two reach the new account over two protocols', () => {
    const [overImap, overJmap] = [{ targetId: '7', targetCollection: 'INBOX', targetVersion: '1788000000' }, { targetId: 'Mf00d', targetVersion: undefined }];
    const OF_EACH: ReadonlyArray<readonly [DiscoveryDomain, Partial<LedgerRecord>, Partial<LedgerRecord>]> = [
      ['email', overJmap, overImap],
      ['calendar', { targetId: 'b17' }, { targetId: '/calendars/anna/personal/1.ics' }],
      ['contact', { targetId: 'b17' }, { targetId: '/addressbooks/anna/contacts/1.vcf' }],
      ['file', { targetId: 'b17', naturalKey: 'Photos/a.txt' }, { targetId: 'Photos/a.txt', naturalKey: 'Photos/a.txt' }],
      ['file', { targetId: 'b17', naturalKey: 'README' }, { targetId: 'README', naturalKey: 'README' }],
    ];
    it.each([...OF_EACH, ...OF_EACH.map(([domain, one, other]) => [domain, other, one] as const)])('it is taken for one copy, of %s as %o and as %o', async (domain, mine, theirs) => {
      const { ledger, press } = await shared(domain, mine, theirs);
      expect(await press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
      // Once the other old account has it no more either, it goes.
      await ledger.recordReportedDeletion(T, WORK, domain, 'the-item');
      expect(await press()).toMatchObject({ ok: true });
      expect(removed).toEqual([mine.targetId]);
    });

    it('and another item of the other one is no reason to keep it', async () => {
      for (const [domain, mine, theirs] of OF_EACH) {
        const { press } = await shared(domain, mine, { ...theirs, naturalKeyHash: 'another-item' });
        expect(await press(), domain).toMatchObject({ ok: true });
      }
    });

    it('a letter over JMAP is found by its id as well, where the other one has it under another key', async () => {
      const { press } = await shared('email', overJmap, { ...overJmap, naturalKeyHash: 'another-key' });
      expect(await press()).toMatchObject({ ok: false, code: 'another_migrations_too' });
    });
  });

  it('nor is the old copy of a file that moved in the first one, by hand or by itself', async () => {
    const { ledger } = await shared('file', { naturalKeyHash: 'old/a.txt', targetId: 'old/a.txt' }, { naturalKeyHash: 'old/a.txt', targetId: 'old/a.txt' });
    await ledger.recordIfAbsent({ tenantId: T, mappingId: PRIVATE, itemType: 'file', collection: 'new', naturalKeyHash: 'new/a.txt', sourceHash: 's', contentHash: 'c', targetId: 'new/a.txt', targetVersion: '"1"', status: 'copied', createdAt: '2026-12-31T00:00:00Z' } as LedgerRecord);
    await ledger.recordMove(T, PRIVATE, 'file', 'old/a.txt', 'new', 'new/a.txt');
    const how = { tenantId: T, mappingId: PRIVATE, domain: 'file' as const, ledger, target, stillTheAuthority: async () => true };
    expect(await evaluateApplyRelocation(how, 'old/a.txt')).toMatchObject({ ok: false, code: 'another_migrations_too' });
    expect(await applyRelocation(how, 'old/a.txt')).toMatchObject({ ok: false, code: 'another_migrations_too' });
    expect(removed).toEqual([]);
  });
});
