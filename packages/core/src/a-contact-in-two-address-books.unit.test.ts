// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A CONTACT IN TWO ADDRESS BOOKS, AND ONE THAT WAS PUT IN ANOTHER (0092 T22, 2026-12-31).
 *
 * The rule of appointments (T14, T15) and of tasks (T18), for contacts. Somebody has Noor in *Contacts*
 * and in *Work*: she arrived in one of them, and the app said that she had moved. Somebody puts her in
 * *Work*, and later gives her another number: the new account kept the old number for good, and nothing
 * said so.
 *
 * WHERE THE NEW ACCOUNT HAS ONE ADDRESS BOOK, as at Cirrux, there is one place for both. So there a
 * contact that changes books did not move, and one that is in two is one card.
 *
 * Driven through the real reader, the real writer and the real pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contactNaturalKeyHash, placeKeyHash, type ContactTargetWriter, type RawContact, type UpsertOptions, type UpsertResult } from '@openmig/shared';
import { JmapContactTarget } from '../../connectors/src/jmap-contact-target.ts';
import { BOOK_KINDS, MAPPING, migration, OldBooks, OneBook, TENANT } from './__testing__/address-books.ts';
import { MemoryLedger } from './__testing__/memory.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

const NOOR = 'noor-1';
const key = contactNaturalKeyHash(NOOR);

describe.each(BOOK_KINDS)('a contact that was put in another address book, at %s', (_kind, account) => {
  /** Copied from Contacts, and put in Work. */
  const moved = async () => {
    const old = account();
    old.put('Contacts', NOOR, '06 1');
    old.put('Work', 'bas-1', '06 9');
    const m = migration(old);
    expect(await m.pass()).toMatchObject({ created: 2, failed: 0 });
    old.move(NOOR, 'Contacts', 'Work');
    expect(await m.pass()).toMatchObject({ created: 0, moved: 1, failed: 0 });
    expect(await m.moves()).toEqual(['Contacts to Work']);
    return { old, m };
  };

  it('has the new number in the new account, where its copy stands', async () => {
    const { old, m } = await moved();
    old.put('Work', NOOR, '06 2');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1, failed: 0, conflicted: 0 });
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 2']);
    expect(await m.pass(), 'and then there is nothing left to write').toMatchObject({ created: 0, updated: 0, failed: 0 });
    expect(await m.moves(), 'and its owner is still asked where they want it').toEqual(['Contacts to Work']);
    expect(m.account.asked.filter((one) => !one.includes('/addressbooks/')), 'nothing is asked outside the address books').toEqual([]);
  });

  it('has it too when the number changed before anybody looked', async () => {
    const old = account();
    old.put('Contacts', NOOR, '06 1');
    old.put('Work', 'bas-1', '06 9');
    const m = migration(old);
    await m.pass();
    old.move(NOOR, 'Contacts', 'Work');
    old.put('Work', NOOR, '06 2');
    await m.pass();
    await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 2']);
    expect(await m.moves()).toEqual(['Contacts to Work']);
  });

  it('and goes on having it once its owner left it where it is', async () => {
    const { old, m } = await moved();
    expect(await m.ledger.resolveMove(TENANT, MAPPING, key, 'keep')).toBe(true);
    old.put('Work', NOOR, '06 2');
    expect(await m.pass()).toMatchObject({ updated: 1, moved: 0 });
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 2']);
    expect(await m.moves(), 'and is not asked again').toEqual([]);
  });

  it('after the switch nothing is written over', async () => {
    const { old, m } = await moved();
    old.put('Work', NOOR, '06 2');
    expect(await m.pass(true)).toMatchObject({ updated: 0 });
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 1']);
  });
});

describe.each(BOOK_KINDS)('a contact in two address books, at %s', (_kind, account) => {
  const inBoth = () => {
    const old = account();
    old.put('Contacts', NOOR, '06 1');
    old.put('Work', NOOR, '06 1');
    return old;
  };

  it('is in both in the new account, and each follows its own', async () => {
    const old = inBoth();
    const m = migration(old);
    await m.pass();
    await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 1', 'Work: 06 1']);
    old.put('Work', NOOR, '020 5');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1, failed: 0, conflicted: 0 });
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 1', 'Work: 020 5']);
    expect(await m.moves(), 'nobody moved it').toEqual([]);
    expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
  });

  it('is in both in a migration that ran before too, and the move nobody made is taken back', async () => {
    const old = inBoth();
    const ledger = new MemoryLedger();
    const m = migration(old, { ledger });
    // The builds before knew one row for a contact.
    const { placesOf, openMoves } = ledger;
    Object.assign(ledger, { placesOf: undefined, openMoves: undefined });
    await m.pass();
    await m.pass();
    expect(m.holds(NOOR)).toHaveLength(1);
    expect(await m.moves()).toEqual(['Contacts to Work']);

    Object.assign(ledger, { placesOf, openMoves });
    await m.pass();
    await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 1', 'Work: 06 1']);
    expect(await m.moves()).toEqual([]);
  });
});

it('one taken out of one of its two books is offered for removal from that book alone', async () => {
  const old = new OldBooks(true);
  old.put('Contacts', NOOR, '06 1');
  old.put('Work', NOOR, '06 1');
  const m = migration(old);
  await m.pass();
  await m.pass();
  old.remove('Work', NOOR);
  await m.pass();
  expect(await m.offered()).toEqual(['Work']);
  expect(await m.moves()).toEqual([]);
  expect(await m.press(placeKeyHash(key, old.pathOf('Work')))).toMatchObject({ ok: true });
  expect(m.holds(NOOR)).toEqual(['Contacts: 06 1']);
  expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
});

it('one taken out of the first of its two books, and changed in the other, is offered for the first', async () => {
  const old = new OldBooks(true);
  old.put('Contacts', NOOR, '06 1');
  old.put('Work', NOOR, '06 1');
  const m = migration(old);
  await m.pass();
  await m.pass();
  old.remove('Contacts', NOOR);
  old.put('Work', NOOR, '06 2');
  await m.pass();
  expect(await m.offered()).toEqual(['Contacts']);
  expect(await m.press(key)).toMatchObject({ ok: true });
  expect(m.holds(NOOR)).toEqual(['Work: 06 2']);
});

it('a listing that is whole although a cursor was given says so, or the pass would take what left for still there', async () => {
  const old = new OldBooks(false);
  old.put('Contacts', NOOR, '06 1');
  old.put('Work', NOOR, '06 1');
  const m = migration(old);
  await m.pass();
  await m.pass();
  old.remove('Contacts', NOOR);
  old.put('Work', NOOR, '06 3');
  await m.pass();
  expect(m.holds(NOOR), 'each copy goes by its own book').toEqual(['Contacts: 06 1', 'Work: 06 3']);
});

describe.each(BOOK_KINDS)('a new account with one address book, and contacts from %s', (_kind, account) => {
  const start = (...books: ReadonlyArray<'Contacts' | 'Work'>) => {
    const old = account();
    old.put('Work', 'bas-1', '06 9');
    for (const book of books) old.put(book, NOOR, '06 1');
    return { old, m: migration(old, { account: new OneBook() }) };
  };

  it('one that changes books did not move there: nobody is asked, and it is still followed', async () => {
    const { old, m } = start('Contacts');
    expect(await m.pass()).toMatchObject({ created: 2, failed: 0 });
    old.move(NOOR, 'Contacts', 'Work');
    expect(await m.pass()).toMatchObject({ created: 0, moved: 0, failed: 0 });
    old.put('Work', NOOR, '06 2');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1, moved: 0, failed: 0, conflicted: 0 });
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 2']);
    expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
    old.move(NOOR, 'Work', 'Contacts');
    old.put('Contacts', NOOR, '06 3');
    await m.pass();
    expect(m.holds(NOOR), 'and back').toEqual(['Contacts: 06 3']);
    expect(await m.moves()).toEqual([]);
  });

  it('one in two books is one card, that nothing goes on writing over', async () => {
    const { old, m } = start('Contacts', 'Work');
    expect(await m.pass()).toMatchObject({ created: 2, failed: 0 });
    for (const _again of [1, 2, 3]) expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0, conflicted: 0 });
    old.put('Contacts', NOOR, '06 2');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1, failed: 0, conflicted: 0 });
    for (const _again of [1, 2]) expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0, conflicted: 0 });
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 2']);
  });
});

it('with one address book in the new account a contact is offered for removal once it is out of the old one, and not before', async () => {
  const old = new OldBooks(true);
  for (const book of ['Contacts', 'Work'] as const) old.put(book, NOOR, '06 1');
  old.put('Work', 'bas-1', '06 9');
  const m = migration(old, { account: new OneBook() });
  await m.pass();
  await m.pass();
  old.remove('Contacts', NOOR);
  await m.pass();
  await m.pass();
  expect(await m.offered(), 'Noor is in Work').toEqual([]);

  // One that changed books, and was thrown away later.
  old.move('bas-1', 'Work', 'Contacts');
  await m.pass();
  expect(await m.offered()).toEqual([]);
  old.remove('Contacts', 'bas-1');
  await m.pass();
  expect(await m.offered()).toEqual(['Contacts']);
  expect(await m.press(contactNaturalKeyHash('bas-1'))).toMatchObject({ ok: true });
  expect(m.holds('bas-1')).toEqual([]);
  expect(m.holds(NOOR)).toEqual(['Contacts: 06 1']);
});

it('one that changed books while the first could not be read is followed from the next pass on, and not taken for gone', async () => {
  const old = new OldBooks(true);
  old.put('Contacts', NOOR, '06 1');
  old.put('Work', 'bas-1', '06 9');
  const m = migration(old, { account: new OneBook() });
  await m.pass();
  old.move(NOOR, 'Contacts', 'Work');
  const { listSince } = m.source;
  m.source.listSince = (folder, cursor) =>
    folder.path === old.pathOf('Contacts') ? Promise.reject(new Error('503 Service Unavailable')) : listSince.call(m.source, folder, cursor);
  await m.pass();
  m.source.listSince = listSince;
  await m.pass();
  expect(await m.offered()).toEqual([]);
  expect(await m.moves()).toEqual([]);
  old.put('Work', NOOR, '06 2');
  await m.pass();
  expect(m.holds(NOOR)).toEqual(['Contacts: 06 2']);
});

describe.each(BOOK_KINDS)('a contact in two books, where the new account has one, and contacts from %s (T37)', (_kind, account) => {
  const inBoth = async () => {
    const old = account();
    for (const book of ['Contacts', 'Work'] as const) old.put(book, NOOR, '06 1');
    old.put('Work', 'bas-1', '06 9');
    const m = migration(old, { account: new OneBook() });
    for (const _again of [1, 2]) await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 1']);
    return { old, m };
  };

  it('is followed in the second one, once it is out of the first', async () => {
    const { old, m } = await inBoth();
    old.remove('Contacts', NOOR);
    for (const _again of [1, 2]) await m.pass();
    old.put('Work', NOOR, '06 2');
    for (const _again of [1, 2]) await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 2']);
    expect([await m.offered(), await m.moves()], 'nobody is asked about somebody who is there').toEqual([[], []]);
    // Put in a third one, and out of the second: there too.
    old.put('Club', NOOR, '06 2');
    await m.pass();
    old.remove('Work', NOOR);
    for (const _again of [1, 2]) await m.pass();
    old.put('Club', NOOR, '06 3');
    for (const _again of [1, 2]) await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 3']);
  });

  it('is followed there also when that book holds nobody else', async () => {
    const { old, m } = await inBoth();
    old.remove('Work', 'bas-1');
    await m.pass();
    old.remove('Contacts', NOOR);
    for (const _again of [1, 2]) await m.pass();
    old.put('Work', NOOR, '06 2');
    for (const _again of [1, 2]) await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 2']);
  });

  it('is not offered for removal by any pass in between, also when she is in three, or when a book will not be read', async () => {
    const { old, m } = await inBoth();
    old.put('Club', NOOR, '06 1');
    await m.pass();
    const { listSince } = m.source;
    for (const book of ['Contacts', 'Work'] as const) {
      old.remove(book, NOOR);
      m.source.listSince = (folder, cursor) =>
        folder.path === old.pathOf('Club') ? Promise.reject(new Error('503 Service Unavailable')) : listSince.call(m.source, folder, cursor);
      for (const isClosed of [true, true, false, false, false]) {
        if (!isClosed) m.source.listSince = listSince;
        await m.pass();
        expect(await m.offered(), `out of ${book}`).toEqual([]);
      }
    }
    old.put('Club', NOOR, '06 2');
    for (const _again of [1, 2]) await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 2']);
  });

  it('is changed and out of the first in one go: the same', async () => {
    const { old, m } = await inBoth();
    old.remove('Contacts', NOOR);
    old.put('Work', NOOR, '06 2');
    for (const _again of [1, 2, 3]) await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 2']);
  });

  it('stays as the first has it, while it is in both', async () => {
    const { old, m } = await inBoth();
    old.put('Work', NOOR, '06 2');
    for (const _again of [1, 2]) await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 1']);
    old.put('Contacts', NOOR, '06 3');
    for (const _again of [1, 2]) await m.pass();
    expect(m.holds(NOOR)).toEqual(['Contacts: 06 3']);
  });
});

it.each([
  ['the first and then the second', ['Contacts', 'Work']],
  ['the second and then the first', ['Work', 'Contacts']],
] as const)('a contact that is thrown out of two books, %s, is asked about, where the new account has one book (T37)', async (_what, books) => {
  const old = new OldBooks(true);
  for (const book of ['Contacts', 'Work'] as const) old.put(book, NOOR, '06 1');
  old.put('Work', 'bas-1', '06 9');
  const m = migration(old, { account: new OneBook() });
  for (const _again of [1, 2]) await m.pass();
  old.remove(books[0], NOOR);
  for (const _again of [1, 2, 3]) await m.pass();
  expect(await m.offered(), 'Noor is in the other').toEqual([]);
  old.remove(books[1], NOOR);
  for (const _again of [1, 2, 3]) await m.pass();
  expect(await m.offered()).toHaveLength(1);
  expect(await m.press(contactNaturalKeyHash(NOOR))).toMatchObject({ ok: true });
  expect(m.holds(NOOR)).toEqual([]);
  for (const _again of [1, 2]) expect(await m.pass()).toMatchObject({ created: 0 });
});

it('everything is read once for somebody who left the first of two books, and not over and over, when one book is empty and one will not be read (T37)', async () => {
  const old = new OldBooks(true);
  for (const book of ['Contacts', 'Club'] as const) old.put(book, NOOR, '06 1');
  old.put('Work', 'bas-1', '06 9');
  const m = migration(old, { account: new OneBook() });
  await m.pass();
  old.move(NOOR, 'Club', 'Work');
  old.remove('Contacts', NOOR);
  await m.pass();
  old.remove('Work', NOOR);
  const { listSince } = m.source;
  let fromTheBeginning = 0;
  let isClosed = true;
  m.source.listSince = (folder, cursor) => {
    if (isClosed && folder.path === old.pathOf('Club')) return Promise.reject(new Error('503 Service Unavailable'));
    if (cursor === undefined) fromTheBeginning += 1;
    return listSince.call(m.source, folder, cursor);
  };
  await m.pass();
  isClosed = false;
  for (const _again of [1, 2, 3, 4]) await m.pass();
  expect(await m.offered()).toHaveLength(1);
  fromTheBeginning = 0;
  for (const _again of [1, 2, 3]) await m.pass();
  expect(fromTheBeginning).toBe(0);
});

it('one whose first book was missing from the list for a pass is not taken for gone once it is out of the second one', async () => {
  const old = new OldBooks(true);
  old.put('Contacts', NOOR, '06 1');
  const m = migration(old, { account: new OneBook() });
  await m.pass();
  old.put('Work', NOOR, '06 1');
  const { listFolders } = m.source;
  m.source.listFolders = async () => (await listFolders.call(m.source)).filter(({ path }) => path !== old.pathOf('Contacts'));
  await m.pass();
  m.source.listFolders = listFolders;
  await m.pass();
  old.remove('Work', NOOR);
  for (const _again of [1, 2, 3]) await m.pass();
  expect(await m.offered(), 'Noor is in Contacts').toEqual([]);
  expect(m.holds(NOOR)).toEqual(['Contacts: 06 1']);
});

it('and a contact in two books there does not have the next pass miss what was thrown away', async () => {
  // Such a pair is told as a move. The one question about the moves of an earlier version has each of the
  // books read from its beginning, and then nobody names what left it. There is no second copy to make here.
  const old = new OldBooks(true);
  for (const book of ['Contacts', 'Work'] as const) old.put(book, NOOR, '06 1');
  old.put('Work', 'bas-1', '06 9');
  const m = migration(old, { account: new OneBook() });
  await m.pass();
  old.remove('Work', 'bas-1');
  await m.pass();
  expect(await m.offered()).toEqual(['Work']);
});

it('one that was seen in a second book does not go along with the third: the old account may still have it there', async () => {
  const old = new OldBooks(true);
  old.put('Contacts', NOOR, '06 1');
  const m = migration(old, { account: new OneBook() });
  await m.pass();
  old.put('Work', NOOR, '06 1');
  await m.pass();
  old.move(NOOR, 'Contacts', 'Club');
  await m.pass();
  old.remove('Club', NOOR);
  await m.pass();
  await m.pass();
  expect(await m.offered(), 'Noor is in Work').toEqual([]);
  expect(m.holds(NOOR)).toEqual(['Contacts: 06 1']);
});

/** An account over JMAP: a card names its books, and its UID is there once. */
class OneCard implements ContactTargetWriter {
  readonly oneCardInAllBooks = true as const;
  readonly cards = new Map<string, string>();
  /** The book that each change of a card was sent with: none, and the server refuses it. */
  readonly changedIn: string[] = [];
  asked = 0;
  ensureContactFolder = ({ name = '' }: { name?: string }) => Promise.resolve(name);
  findContactByNaturalKey = () => Promise.resolve(undefined);
  upsertContact(book: string, raw: RawContact, options?: UpsertOptions): Promise<UpsertResult> {
    this.asked += 1;
    if (options?.overwrite) {
      this.changedIn.push(book);
      return Promise.resolve({ targetId: raw.item.uid, created: false, updated: true });
    }
    const adopted = this.cards.has(raw.item.uid);
    if (!adopted) this.cards.set(raw.item.uid, book);
    return Promise.resolve({ targetId: raw.item.uid, created: !adopted, ...(adopted ? { adopted } : {}) });
  }
}

it('over JMAP a contact in two books keeps its one card, and is not tried again and again', async () => {
  expect(new JmapContactTarget({ baseUrl: 'https://mail.example.org', username: 'noor', password: 'p' }).oneCardInAllBooks).toBe(true);
  const old = new OldBooks(true);
  old.put('Contacts', NOOR, '06 1');
  old.put('Work', NOOR, '06 1');
  const writer = new OneCard();
  const m = migration(old, { writer });
  await m.pass();
  await m.pass();
  expect([...writer.cards]).toEqual([[NOOR, 'Contacts']]);
  expect(writer.asked).toBe(1);
});

it('and a change of it is written with the book it is in, which such a server has to be told (0092 T33)', async () => {
  const old = new OldBooks(true);
  old.put('Contacts', NOOR, '06 1');
  const writer = new OneCard();
  const m = migration(old, { writer });
  await m.pass();
  old.put('Contacts', NOOR, '06 2');
  expect(await m.pass()).toMatchObject({ created: 0, updated: 1 });
  expect(writer.changedIn).toEqual(['Contacts']);
});
