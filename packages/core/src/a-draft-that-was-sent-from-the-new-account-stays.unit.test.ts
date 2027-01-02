// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DRAFT THAT WAS SENT FROM THE NEW ACCOUNT STAYS THERE (workplan 0190 T10, 2027-01-02).
 *
 * How a mail program can send our copy of a draft as it is, and how each writer sees that, is in the test of this name of the connectors. Here the real pass and
 * the real order go over that writer: starting over took the sent letter out of *Sent*, and the next start put the unfinished draft back. And here stands what makes
 * a copy one of a draft: what the books say it was marked with, and else the folder that it came from.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, type LedgerRecord } from '@openmig/shared';
import type { Imap } from './__testing__/mailboxes-with-letters.ts';
import { MemoryLedger } from './__testing__/memory.ts';
import { Dice, KINDS_OF_DATA } from './__testing__/two-accounts-that-live.ts';
import { booksInMemory, Life } from './__testing__/weeks-and-a-start-over.ts';
import { applyDeletion, whatBecomesOf, type CopyOfAStartOver } from './apply-deletion.ts';

beforeEach(() => {
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const MAIL = KINDS_OF_DATA((fetch) => vi.stubGlobal('fetch', fetch)).find(([name]) => name === 'mail from IMAP to JMAP')![1];

describe('two drafts that were copied, of which the owner sent one from the new account', () => {
  const copied = async () => {
    const life = new Life(MAIL, booksInMemory());
    const old = life.olds[0].source as Imap;
    for (const name of ['offer', 'answer']) old.put('Drafts', `<${name}@mail.example>`, `word${name.length}x`, ['$draft'], undefined, 'not said');
    await life.pass();
    const sends = (): void => life.does('in the new account somebody', { sends: life.anew.acts['sends a draft that came over']! }, new Dice(1));
    return { life, old, sends };
  };
  const WHY = { stays: [{ why: 'changed_there', count: 1 }] };

  it('the letter stays and the other draft goes, and after a new start that one is there again', async () => {
    const { life, sends } = await copied();
    sends();
    const over = await life.startsOver();
    expect(over).toMatchObject({ counted: { goes: 1, kinds: [WHY] }, removed: { goes: 1, kinds: [WHY] } });
    expect(life.anew.live()).toEqual(life.anew.theirs());
    await life.pass();
    await life.isAllThere();
  });

  it('also where it was sent after the count', async () => {
    const { life, sends } = await copied();
    await life.order();
    await life.run(0);
    await life.confirm();
    sends();
    await life.run(0);
    expect(await life.told()).toMatchObject({ counted: { goes: 2 }, removed: { goes: 1, kinds: [WHY] } });
    expect(life.anew.live()).toEqual(life.anew.theirs());
  });

  it('and its copy is not removed either on a press, where the draft was thrown away in the old account', async () => {
    const { life, old, sends } = await copied();
    sends();
    for (const handle of old.handles('Drafts')) old.move(handle, 'Trash');
    for (let n = 0; n < 2; n += 1) await life.pass();
    const { tenantId, mappings, ledger } = life.books;
    const came = [];
    for (const { naturalKeyHash } of await ledger.listDeletions(tenantId, mappings[0], 'email')) {
      const target = life.anew.target({ ledger, tenantId, mappingId: mappings[0] });
      const press = await applyDeletion({ tenantId, mappingId: mappings[0], domain: 'email', ledger, target, stillTheAuthority: async () => true }, naturalKeyHash);
      came.push(press.ok ? press.kind : press.code);
    }
    expect(came.sort()).toEqual(['binned', 'edited_on_target']);
    expect(life.anew.live()).toEqual(life.anew.theirs());
  });
});

describe('what a writer is told of a copy', () => {
  const OF = { tenantId: asTenantId('01900007-e29b-41d4-a716-446655440001'), mappingId: asMappingId('01900007-e29b-41d4-a716-446655440002') };
  const row = (its: Partial<LedgerRecord>): LedgerRecord => ({
    ...OF, itemType: 'email', naturalKeyHash: 'n'.repeat(64), contentHash: 'c'.repeat(64), status: 'copied', targetId: 'E1', naturalKey: 'offer@mail.org', createdAt: '2027-01-01T00:00:00Z',
    ...its,
  });
  /** The same question on both ways to a removal: a press on one, and the count of starting over. */
  async function told(its: Partial<LedgerRecord>, specialUse?: string): Promise<unknown[]> {
    const asked: unknown[] = [];
    const target = {
      looksBeforeItRemoves: true,
      removeItem: async (_id: string, how: { readonly ofADraft?: unknown }) => {
        asked.push(how.ofADraft);
        return { noDraftAnyMore: true };
      },
    };
    const ledger = new MemoryLedger();
    await ledger.recordIfAbsent(row({ ...its, deletionReportedAt: '2027-01-02T00:00:00Z' }));
    await applyDeletion({ ...OF, domain: 'email', ledger, target, stillTheAuthority: async () => true }, 'n'.repeat(64));
    const path = its.collection!;
    const copy: CopyOfAStartOver = { ledger, target, holds: { has: () => 'there', collections: [{ path, place: { path, ...(specialUse !== undefined ? { specialUse } : {}) } }] } };
    await whatBecomesOf(copy, row(its));
    return asked;
  }

  it.each([
    ['its mark', { sourceVersion: 'kw:$draft $seen', collection: 'Drafts' }, 'marked'],
    ['its mark, whatever its folder is called', { sourceVersion: 'kw:$draft', collection: 'INBOX' }, 'marked'],
    ['the name of its folder, where the old account gave it no mark', { sourceVersion: 'kw:$seen', collection: 'INBOX/Entwürfe' }, 'unmarked'],
    ['the name of its folder, where nobody wrote down what was on it', { collection: 'Concepten' }, 'marked'],
    ['none of these, so it is a letter as any other', { sourceVersion: 'kw:$seen', collection: 'INBOX' }, undefined],
    ['nothing at all', { collection: 'Work' }, undefined],
  ] as const)('that it was a draft, by %s', async (_by, its, draft) => {
    expect(await told(its)).toEqual([draft, draft]);
  });

  it('and, where the old account was just read, by the role that the folder has there', async () => {
    expect(await told({ sourceVersion: 'kw:', collection: 'Nog niet af' }, 'drafts')).toEqual([undefined, 'unmarked']);
  });
});
