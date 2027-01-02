// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT THE JMAP WRITERS OF FILES AND OF CONTACTS WOULD REMOVE, AND THE FOLDERS AND BOOKS THAT THEY MADE (workplan 0190, 2027-01-02). The look answers what the
 * removal does and sends nothing that changes anything. A folder or a book is told as it is made, and goes only while nothing is in it: the server is told to
 * take nothing along.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canOnlyLook, hasPlaces } from '@openmig/shared';
import { JmapContactTarget } from './jmap-contact-target.ts';
import { JmapFileTarget } from './jmap-file-target.ts';

type One = Record<string, unknown> & { id: string };
let held: Record<string, One[]>;
let asked: Array<{ readonly method: string; readonly args: Record<string, unknown> }>;
/** Instead of the server's own answer. */
let answers: (method: string, args: Record<string, unknown>) => unknown;
/** The newer FileNode draft, which says so in its session. */
let typed: boolean;
const LOGIN = { baseUrl: 'https://mail.example.com', username: 'ana@example.com', password: 'pw' };
const changing = () => asked.filter(({ method }) => method.endsWith('/set'));
/** What the server says of a thing that is to go and still has something in it, unless it is told to take that along. */
const INSIDE: Record<string, { readonly flag: string; readonly says: string; readonly has: (id: string) => boolean }> = {
  FileNode: { flag: 'onDestroyRemoveChildren', says: 'nodeHasChildren', has: (id) => held.FileNode!.some(({ parentId }) => parentId === id) },
  AddressBook: { flag: 'onDestroyRemoveContents', says: 'addressBookHasContents', has: (id) => held.ContactCard!.some(({ addressBookIds }) => (addressBookIds as Record<string, true>)[id]) },
};

beforeEach(() => {
  held = { FileNode: [], AddressBook: [{ id: 'own', name: 'Contacts', isDefault: true }], ContactCard: [] };
  asked = [];
  answers = () => undefined;
  typed = false;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('.well-known')) {
      return new Response(JSON.stringify({ accounts: { a: { email: LOGIN.username, accountCapabilities: { 'urn:ietf:params:jmap:filenode': typed ? { supportedNodeTypes: [] } : {} } } } }));
    }
    const [method, args] = (JSON.parse(String(init?.body)) as { methodCalls: [[string, Record<string, unknown>]] }).methodCalls[0];
    asked.push({ method, args });
    const [type, what] = method.split('/') as [string, string];
    const all = held[type]!;
    let says = answers(method, args) as Record<string, unknown> | undefined;
    if (says === undefined && what === 'get') {
      const ids = args.ids as string[] | null;
      says = { list: all.filter(({ id }) => ids === null || ids.includes(id)), notFound: (ids ?? []).filter((id) => !all.some((one) => one.id === id)) };
    } else if (says === undefined) {
      const made = Object.entries((args.create ?? {}) as Record<string, object>).map(([key, one]) => {
        const id = `n${all.length + 1}`;
        all.push({ id, ...(type === 'FileNode' && !typed ? { nodeType: 'directory' } : {}), ...one });
        return [key, { id }];
      });
      const notDestroyed: Record<string, { type: string }> = {};
      const destroyed = ((args.destroy ?? []) as string[]).filter((id) => {
        const inside = INSIDE[type];
        const why = !all.some((one) => one.id === id) ? 'notFound' : inside?.has(id) && args[inside.flag] !== true ? inside.says : undefined;
        if (why !== undefined) notDestroyed[id] = { type: why };
        else held[type] = held[type]!.filter((one) => one.id !== id);
        return why === undefined;
      });
      says = { created: Object.fromEntries(made), destroyed, notDestroyed };
    }
    return new Response(JSON.stringify({ methodResponses: [[says.refused ? 'error' : method, says.refused ? { type: says.refused } : says, 'c1']] }));
  });
});
afterEach(() => vi.unstubAllGlobals());

const KINDS = [
  ['a file', () => new JmapFileTarget(LOGIN), 'FileNode', { name: 'cv.pdf', parentId: null, nodeType: 'file', blobId: 'b1', size: 3 }, 'name'],
  ['a contact', () => new JmapContactTarget(LOGIN), 'ContactCard', { uid: 'u1', addressBookIds: { own: true }, name: { full: 'Bea' } }, 'notes'],
] as const;

describe.each(KINDS)('a look at %s', (_what, writer, type, one, somethingOfIt) => {
  /** Its version, as a removal would be told it: read from the writer itself, by what it refuses. */
  async function ours(): Promise<string> {
    const { storedNodeVersion, storedCardVersion } = writer() as unknown as Record<string, unknown>;
    const end = writer();
    await end.connect();
    return (await ((storedNodeVersion ?? storedCardVersion) as (id: string) => Promise<string>).call(end, 'x'))!;
  }
  beforeEach(() => void held[type]!.push({ id: 'x', ...one }));

  it('says what the removal does, and changes nothing', async () => {
    const expectedTargetVersion = await ours();
    expect([canOnlyLook(writer()), hasPlaces(writer())]).toEqual([true, true]);
    expect(await writer().removeItem('x', { expectedTargetVersion, onlyLook: true })).toEqual({ kind: 'deleted' });
    expect(await writer().removeItem('x', { onlyLook: true })).toEqual({ unversioned: true });
    held[type]!.find(({ id }) => id === 'x')![somethingOfIt] = 'changed by hand';
    expect(await writer().removeItem('x', { expectedTargetVersion, onlyLook: true })).toEqual({ conflicted: true });
    expect(changing()).toEqual([]);
  });

  it('says that it is gone where the server says so, and throws where it says neither', async () => {
    const expectedTargetVersion = await ours();
    held[type] = [];
    expect(await writer().removeItem('x', { expectedTargetVersion, onlyLook: true })).toEqual({ gone: true });
    expect(await writer().removeItem('x', { expectedTargetVersion, onlyLook: true, goneCounts: true })).toEqual({ kind: 'deleted', gone: true });
    answers = (method) => (method === `${type}/get` ? { list: [] } : undefined);
    await expect(writer().removeItem('x', { expectedTargetVersion, onlyLook: true })).rejects.toThrow('Nothing was removed');
    expect(changing()).toEqual([]);
  });
});

describe('a folder of files over JMAP', () => {
  const folder = (id: string, name: string, parentId: string | null = null, more: object = {}) => void held.FileNode!.push({ id, name, parentId, ...(typed ? { '@type': 'Directory' } : { nodeType: 'directory' }), ...more });

  it.each([false, true])('is told as it is made, with those above it, and not where it was there (newer draft: %s)', async (newer) => {
    typed = newer;
    folder('t', 'Trips');
    const end = new JmapFileTarget(LOGIN);
    const told: unknown[] = [];
    end.tellWhatYouMake(async (made) => void told.push(made));
    await end.ensureDirectory({ path: 'Trips/2024/May' } as never);
    await end.ensureDirectory({ path: 'Trips/2024/May' } as never);
    expect(told).toEqual([{ targetId: 'n2', name: '2024', depth: 1 }, { targetId: 'n3', name: 'May', depth: 2 }]);
    expect(await end.placesOf({ path: 'Trips/2024/June' })).toEqual([{ targetId: 't', name: 'Trips', depth: 0 }, told[0]]);
  });

  it('goes while it is empty, and the server is told to take nothing along', async () => {
    folder('t', 'Trips');
    expect(await new JmapFileTarget(LOGIN).removePlace('t', { onlyLook: true })).toEqual({ removed: 'deleted' });
    expect(changing()).toEqual([]);
    expect(await new JmapFileTarget(LOGIN).removePlace('t')).toEqual({ removed: 'deleted' });
    expect(changing()[0]!.args).toMatchObject({ destroy: ['t'], onDestroyRemoveChildren: false });
    expect(await new JmapFileTarget(LOGIN).removePlace('t')).toEqual({ stays: 'gone' });
  });

  it('stays where its id is that of another one by now: of an account that was set up anew, or with a name that its owner gave it', async () => {
    folder('t', 'Invoices 2027');
    for (const onlyLook of [true, false]) expect(await new JmapFileTarget(LOGIN).removePlace('t', { was: { name: 'Trips' }, onlyLook })).toEqual({ stays: 'another_one' });
    expect(changing()).toEqual([]);
    expect(await new JmapFileTarget(LOGIN).removePlace('t', { was: { name: 'Invoices 2027' } })).toEqual({ removed: 'deleted' });
  });

  it('stays with anything in it, by our look and by the server', async () => {
    folder('t', 'Trips');
    folder('y', '2024', 't');
    expect(await new JmapFileTarget(LOGIN).removePlace('t')).toEqual({ stays: 'not_empty', onlyPlaces: ['y'] });
    held.FileNode!.push({ id: 'f', name: 'a.txt', parentId: 't', nodeType: 'file' });
    expect(await new JmapFileTarget(LOGIN).removePlace('t')).toEqual({ stays: 'not_empty' });
    expect(changing()).toEqual([]);
    answers = (method) => void (method === 'FileNode/set' && folder('new', 'new', 'y'));
    expect(await new JmapFileTarget(LOGIN).removePlace('y')).toEqual({ stays: 'not_empty' });
    expect(held.FileNode).toHaveLength(4);
  });

  it("is never the account's own, nor the top, nor a file", async () => {
    typed = true;
    folder('bin', 'Trash', null, { role: 'trash' });
    held.FileNode!.push({ id: 'f', name: 'a.txt', parentId: null, '@type': 'File' });
    expect(await new JmapFileTarget(LOGIN).removePlace('bin')).toEqual({ stays: 'the_accounts_own' });
    await expect(new JmapFileTarget(LOGIN).removePlace('')).rejects.toThrow('Nothing was changed');
    await expect(new JmapFileTarget(LOGIN).removePlace('f')).rejects.toThrow('is a file');
    expect(changing()).toEqual([]);
  });
});

describe('an address book over JMAP', () => {
  const OLD = { path: '/old/family/', name: 'Family' };
  it('is told as it is made, and not where it was there', async () => {
    const end = new JmapContactTarget(LOGIN);
    const told: unknown[] = [];
    end.tellWhatYouMake(async (made) => void told.push(made));
    const id = await end.ensureContactFolder(OLD as never);
    expect(await end.ensureContactFolder(OLD as never)).toBe(id);
    expect(told).toEqual([{ targetId: id, name: 'Family', depth: 0 }]);
    expect(await end.placesOf(OLD)).toEqual(told);
    expect(await end.placesOf(OLD, ['own'])).toMatchObject([{ targetId: 'own' }]);
    expect(await end.placesOf({ path: '/old/work/', name: 'Work' })).toEqual([]);
  });

  it('stays where its id is that of another one by now, and goes by its own name', async () => {
    held.AddressBook!.push({ id: 'f', name: 'Choir' });
    for (const onlyLook of [true, false]) expect(await new JmapContactTarget(LOGIN).removePlace('f', { was: { name: 'Family' }, onlyLook })).toEqual({ stays: 'another_one' });
    expect(changing()).toEqual([]);
    expect(await new JmapContactTarget(LOGIN).removePlace('f', { was: { name: 'Choir' } })).toEqual({ removed: 'deleted' });
  });

  it('goes while it is empty, and the server is told to take no card along', async () => {
    held.AddressBook!.push({ id: 'f', name: 'Family' });
    expect(await new JmapContactTarget(LOGIN).removePlace('f', { onlyLook: true })).toEqual({ removed: 'deleted' });
    expect(changing()).toEqual([]);
    expect(await new JmapContactTarget(LOGIN).removePlace('f')).toEqual({ removed: 'deleted' });
    expect(changing()[0]!.args).toMatchObject({ destroy: ['f'], onDestroyRemoveContents: false });
    expect(await new JmapContactTarget(LOGIN).removePlace('f')).toEqual({ stays: 'gone' });
  });

  it("stays with a card in it, also one that is in another book too or came in meanwhile, and where it is the account's own", async () => {
    held.AddressBook!.push({ id: 'f', name: 'Family' });
    const card = { id: 'c', uid: 'u', addressBookIds: { own: true, f: true } };
    answers = (method) => void (method === 'AddressBook/set' && held.ContactCard!.push(card));
    expect(await new JmapContactTarget(LOGIN).removePlace('f')).toEqual({ stays: 'not_empty' });
    asked = [];
    expect(await new JmapContactTarget(LOGIN).removePlace('f')).toEqual({ stays: 'not_empty' });
    expect(await new JmapContactTarget(LOGIN).removePlace('own')).toEqual({ stays: 'the_accounts_own' });
    await expect(new JmapContactTarget(LOGIN).removePlace(' ')).rejects.toThrow('Nothing was changed');
    expect(changing()).toEqual([]);
  });
});

describe.each([
  ['a folder', () => new JmapFileTarget(LOGIN), 'FileNode', 'FileNode'],
  ['an address book', () => new JmapContactTarget(LOGIN), 'AddressBook', 'ContactCard'],
] as const)('%s at a server that', (_what, writer, type, listed) => {
  beforeEach(() => void held[type]!.push({ id: 't', name: 'Trips', parentId: null, nodeType: 'directory' }));
  it('does not know the word, or refuses, stays', async () => {
    answers = (method) => (method === `${type}/set` ? { refused: 'invalidArguments' } : undefined);
    expect(await writer().removePlace('t')).toEqual({ stays: 'refused' });
    answers = (method) => (method === `${type}/set` ? { notDestroyed: { t: { type: 'forbidden' } } } : undefined);
    expect(await writer().removePlace('t')).toEqual({ stays: 'refused' });
  });
  it('gives no list, or confirms nothing, makes it throw', async () => {
    answers = (method) => (method === `${listed}/get` ? {} : undefined);
    await expect(writer().removePlace('t')).rejects.toThrow('nobody knows what is there');
    expect(changing()).toEqual([]);
    answers = (method) => (method === `${type}/set` ? {} : undefined);
    await expect(writer().removePlace('t')).rejects.toThrow('did not confirm');
  });
});
