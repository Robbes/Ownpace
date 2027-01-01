// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL SERVER THAT PUTS A DOT BETWEEN A FOLDER AND THE ONE IT IS IN, and every
 * folder under `INBOX.`: as the new account, and as the old one (0092 T7,
 * 2026-12-31).
 *
 * Our paths have a `/` there. imapflow puts the server's prefix before a path and
 * sends the rest as it is, so `Reizen/2024` was asked for as one folder with a slash
 * in its name. Such a server refuses that name. The folder was not made, and the
 * mail in it stayed behind on every pass. And from such an old account a whole tree
 * arrived flat, as folders called `INBOX.Werk.2024`.
 *
 * This is such a server, made after what imapflow does with a path (`normalizePath`)
 * and what the server takes for a name. A real one is met in
 * `a-folder-tree-at-a-server-with-dots.integration.test.ts`.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MailFolder, RawMessage } from '@openmig/shared';

let namespace: { prefix: string; delimiter: string } | undefined;
/** The separator the server's own list of folders holds, where the namespace says another. */
let lists: string | undefined;
/** The folder the server marks as its archive (RFC 6154), if any. */
let marked: string | undefined;
/** Whether the server takes a name that holds a `/` it does not separate with. */
let takesASlash: boolean;
let boxes: Map<string, { uid: number; messageId: string }[]>;
let made: string[];
let listings: number;

vi.mock('imapflow', () => ({
  ImapFlow: class {
    mailbox: unknown = false;
    capabilities = new Map([['UIDPLUS', true]]);
    readonly namespace = namespace;
    on(): void {}
    async connect(): Promise<void> {}
    async noop(): Promise<void> {}
    async logout(): Promise<void> {}
    close(): void {}
    /** As imapflow's own `normalizePath`: the prefix before it, and nothing else. */
    named(path: string): string {
      if (path.toUpperCase() === 'INBOX') return 'INBOX';
      const prefix = namespace?.prefix ?? '';
      return path.startsWith(prefix) ? path : prefix + path;
    }
    async list() {
      listings += 1;
      const delimiter = lists ?? namespace?.delimiter ?? '/';
      return [...boxes.keys()].map((path) => ({
        path,
        name: path.split(delimiter).at(-1),
        delimiter,
        flags: new Set<string>(path === marked ? ['\\Archive'] : []),
      }));
    }
    async mailboxCreate(path: string) {
      const name = this.named(path);
      if (name.includes('/') && (namespace?.delimiter ?? '/') !== '/' && !takesASlash) {
        throw Object.assign(new Error('Command failed'), { responseStatus: 'NO', responseText: "Character not allowed in mailbox name: '/'" });
      }
      made.push(name);
      const created = !boxes.has(name);
      if (created) boxes.set(name, []);
      return { path: name, created };
    }
    async getMailboxLock(path: string) {
      const name = this.named(path);
      if (!boxes.has(name)) throw new Error(`NONEXISTENT ${name}`);
      this.mailbox = { path: name, uidValidity: 7n, uidNext: 1, exists: boxes.get(name)!.length };
      return { path: name, release: () => {} };
    }
    async fetchAll() {
      const at = (this.mailbox as { path: string }).path;
      return boxes.get(at)!.map((m) => ({ uid: m.uid, envelope: { messageId: m.messageId } }));
    }
    async append(path: string, source: Buffer) {
      const name = this.named(path);
      if (!boxes.has(name)) throw new Error(`TRYCREATE ${name}`);
      const uid = boxes.get(name)!.length + 1;
      boxes.get(name)!.push({ uid, messageId: /^Message-ID: (.*)$/m.exec(source.toString())![1]!.trim() });
      return { destination: name, uid, uidValidity: 7n };
    }
    async search(query: { uid: string }) {
      const at = (this.mailbox as { path: string }).path;
      return boxes.get(at)!.filter((m) => String(m.uid) === query.uid).map((m) => m.uid);
    }
    async status(path: string) {
      return { path: this.named(path), uidValidity: 7n };
    }
    async messageDelete(range: string) {
      const at = (this.mailbox as { path: string }).path;
      boxes.set(at, boxes.get(at)!.filter((m) => String(m.uid) !== range));
      return true;
    }
  },
}));

const { ImapFlowDavMailTarget } = await import('./imapflow-dav-target.ts');
const { ImapFlowSource } = await import('./imapflow-source.ts');

const folder = (path: string, place?: ReadonlyArray<string>): MailFolder => ({
  path,
  name: path.split('/').at(-1)!,
  specialUse: 'normal',
  ...(place ? { place } : {}),
});
const target = () => new ImapFlowDavMailTarget({ host: 'mail.example.test', port: 993, tls: true, username: 'anna', password: 'pw' });
const mail = (at: MailFolder): RawMessage => ({
  rfc822: new TextEncoder().encode('Message-ID: <one@example.test>\r\nSubject: one\r\n\r\nhello\r\n'),
  item: { messageId: '<one@example.test>', folder: at, keywords: [], receivedAt: '2026-12-31T00:00:00Z', sourceRef: '1' },
});

beforeEach(() => {
  namespace = { prefix: 'INBOX.', delimiter: '.' };
  lists = undefined;
  marked = undefined;
  takesASlash = false;
  boxes = new Map([['INBOX', []]]);
  made = [];
  listings = 0;
});

describe('a folder at a server that separates with a dot, under INBOX.', () => {
  it.each([
    ['Werk', 'INBOX.Werk'],
    ['Reizen/2024', 'INBOX.Reizen.2024'],
    ['Reizen & vakantie/2024/Île d’Oléron', 'INBOX.Reizen & vakantie.2024.Île d’Oléron'],
    // A folder in the inbox itself, as other servers write one.
    ['INBOX/Werk', 'INBOX.Werk'],
    ['inbox', 'INBOX'],
    // A dot in a name would make a folder `2 concept` in a folder `v1`.
    ['Offertes/v1.2 concept', 'INBOX.Offertes.v1-2 concept'],
    ['v1.2 concept', 'INBOX.v1-2 concept'],
  ])('is made in its place: %s', async (ours, theirs) => {
    expect(await target().ensureMailbox(folder(ours))).toBe(theirs);
    expect([...boxes.keys()]).toContain(theirs);
  });

  it('is found again by the next pass, which asks for none', async () => {
    await target().ensureMailbox(folder('Reizen/2024'));
    await target().ensureMailbox(folder('Werk'));
    made = [];
    expect(await target().ensureMailbox(folder('Reizen/2024'))).toBe('INBOX.Reizen.2024');
    expect(await target().ensureMailbox(folder('Werk'))).toBe('INBOX.Werk');
    expect(made).toEqual([]);
  });

  it('holds the mail, and the removal of that copy opens the same one by our path', async () => {
    const at = folder('Reizen/2024');
    const end = target();
    const copy = await end.upsertEmail(await end.ensureMailbox(at), mail(at), []);
    expect(copy).toMatchObject({ created: true, targetId: '1', targetVersion: '7' });
    expect(boxes.get('INBOX.Reizen.2024')).toHaveLength(1);
    // The ledger knows our path alone (`apply-deletion.ts`).
    expect(await end.removeItem('1', { collection: 'Reizen/2024', expectedTargetVersion: '7' })).toEqual({ kind: 'deleted' });
    expect(boxes.get('INBOX.Reizen.2024')).toEqual([]);
  });

  it('stays the one in use where the server took the slash and an earlier pass made it so', async () => {
    takesASlash = true;
    boxes.set('INBOX.Reizen/2024', []);
    expect(await target().ensureMailbox(folder('Reizen/2024'))).toBe('INBOX.Reizen/2024');
    expect(made).toEqual([]);
  });
});

describe('a folder of an old account that separates with a dot', () => {
  // What `ImapFlowSource` says of one: its path as the server wrote it, and its place.
  const theirs = folder('INBOX.Werk.2024', ['Werk', '2024']);

  it.each([
    ['at a server with slashes', { prefix: '', delimiter: '/' }, 'Werk/2024'],
    ['at a server with slashes and a prefix', { prefix: 'INBOX/', delimiter: '/' }, 'INBOX/Werk/2024'],
    ['at a server of its own kind', { prefix: 'INBOX.', delimiter: '.' }, 'INBOX.Werk.2024'],
    ['at one that keeps folders in no other', { prefix: '', delimiter: '.' }, 'Werk.2024'],
  ])('is made at its place %s', async (_where, itsOwn, path) => {
    namespace = itsOwn;
    expect(await target().ensureMailbox(theirs)).toBe(path);
    expect(made).toEqual([path]);
    made = [];
    expect(await target().ensureMailbox(theirs)).toBe(path);
    expect(made).toEqual([]);
  });

  it('stays the one folder that an earlier version made of it', async () => {
    namespace = { prefix: '', delimiter: '/' };
    boxes.set('INBOX.Werk.2024', []);
    boxes.set('INBOX.Archive', []);
    marked = 'Archief';
    boxes.set('Archief', []);
    expect(await target().ensureMailbox(theirs)).toBe('INBOX.Werk.2024');
    expect(await target().ensureMailbox(folder('INBOX.Archive', ['Archive']))).toBe('INBOX.Archive');
    expect(made).toEqual([]);
  });

  it("goes to the server's own archive when it is the old account's, as a path called Archive does", async () => {
    namespace = { prefix: '', delimiter: '/' };
    marked = 'Archief';
    boxes.set('Archief', []);
    expect(await target().ensureMailbox(folder('INBOX.Archive', ['Archive']))).toBe('Archief');
    expect(await target().ensureMailbox(folder('Archive'))).toBe('Archief');
    // One in another folder is no archive of the account's.
    expect(await target().ensureMailbox(folder('INBOX.Werk.Archive', ['Werk', 'Archive']))).toBe('Werk/Archive');
  });

  it('holds a name with a slash in it as one folder, at a server with slashes', async () => {
    namespace = { prefix: '', delimiter: '/' };
    expect(await target().ensureMailbox(folder('INBOX.Reizen/vakantie', ['Reizen/vakantie']))).toBe('Reizen-vakantie');
  });

  it('is removed from the folder that was written down with it, whatever its path says', async () => {
    namespace = { prefix: '', delimiter: '/' };
    const end = target();
    const mailbox = await end.ensureMailbox(theirs);
    await end.upsertEmail(mailbox, mail(theirs), []);
    // Another folder by the old path, with a message of the same number: not that one.
    boxes.set('INBOX.Werk.2024', [{ uid: 1, messageId: '<somebody-elses@example.test>' }]);
    expect(
      await end.removeItem('1', { collection: 'INBOX.Werk.2024', writtenIn: mailbox, expectedTargetVersion: '7' }),
    ).toEqual({ kind: 'deleted' });
    expect(boxes.get('Werk/2024')).toEqual([]);
    expect(boxes.get('INBOX.Werk.2024')).toHaveLength(1);
    expect(end.idsWithinMailbox).toBe(true);
  });
});

// 0092 T12: Outlook takes a slash in a name, so its path reads as a folder in a folder.
describe('a folder of Outlook with a slash in its name', () => {
  const theirs = folder('Auto/Motor', ['Auto-Motor']);

  it.each([
    ['with slashes', { prefix: '', delimiter: '/' }, 'Auto-Motor', 'Auto/Motor'],
    ['with dots, under INBOX.', { prefix: 'INBOX.', delimiter: '.' }, 'INBOX.Auto-Motor', 'INBOX.Auto.Motor'],
  ])('is one folder at a server %s, and stays two where an earlier version made those', async (_which, itsOwn, one, two) => {
    namespace = itsOwn;
    expect(await target().ensureMailbox(theirs)).toBe(one);
    expect(await target().ensureMailbox(theirs)).toBe(one);
    expect(made).toEqual([one]);

    boxes = new Map([['INBOX', []], [two, []]]);
    made = [];
    expect(await target().ensureMailbox(theirs)).toBe(two);
    expect(made).toEqual([]);
  });
});

describe('an old account that separates with a dot', () => {
  /** Each folder's path, and the place the source says beside it. */
  const read = async (): Promise<Record<string, ReadonlyArray<string> | undefined>> => {
    const source = new ImapFlowSource({ host: 'mail.example.test', port: 993, tls: true, auth: { user: 'anna', password: 'pw' } });
    return Object.fromEntries((await source.listFolders()).map((f) => [f.path, f.place]));
  };

  it('says where each folder stands, and keeps the path the server gave', async () => {
    for (const path of ['INBOX.Werk', 'INBOX.Werk.2024', 'INBOX.Sent', 'INBOX.Reizen/vakantie']) boxes.set(path, []);
    expect(await read()).toEqual({
      INBOX: undefined,
      'INBOX.Werk': ['Werk'],
      'INBOX.Werk.2024': ['Werk', '2024'],
      'INBOX.Sent': ['Sent'],
      'INBOX.Reizen/vakantie': ['Reizen/vakantie'],
    });
  });

  it('leaves the inbox around a folder that is in it, where the server has no prefix', async () => {
    namespace = { prefix: '', delimiter: '.' };
    for (const path of ['Werk', 'Werk.2024', 'INBOX.Facturen']) boxes.set(path, []);
    expect(await read()).toEqual({
      INBOX: undefined,
      Werk: undefined,
      'Werk.2024': ['Werk', '2024'],
      'INBOX.Facturen': ['INBOX', 'Facturen'],
    });
  });

  it('says nothing at a server whose paths are as ours, and takes off a prefix there too', async () => {
    namespace = { prefix: '', delimiter: '/' };
    boxes.set('Werk/v1.2', []);
    expect(await read()).toEqual({ INBOX: undefined, 'Werk/v1.2': undefined });
    namespace = { prefix: 'INBOX/', delimiter: '/' };
    boxes = new Map([['INBOX', []], ['INBOX/Werk', []], ['INBOX/Werk/2024', []]]);
    expect(await read()).toEqual({ INBOX: undefined, 'INBOX/Werk': ['Werk'], 'INBOX/Werk/2024': ['Werk', '2024'] });
  });
});

describe('a server whose namespace says a dot, and whose folders have a slash', () => {
  // imapflow's own answer for a server that names no namespace of the account's.
  it('is asked for a folder as its list shows them', async () => {
    namespace = { prefix: '', delimiter: '.' };
    lists = '/';
    takesASlash = true;
    expect(await target().ensureMailbox(folder('Reizen/2024'))).toBe('Reizen/2024');
    expect(await target().ensureMailbox(folder('v1.2 concept'))).toBe('v1.2 concept');
  });
});

describe('a folder at a server that separates as we do', () => {
  it.each([
    [undefined, 'Reizen/2024', 'Reizen/2024'],
    [{ prefix: '', delimiter: '/' }, 'Reizen/2024', 'Reizen/2024'],
    [{ prefix: '', delimiter: '/' }, 'v1.2 concept', 'v1.2 concept'],
    [{ prefix: 'INBOX/', delimiter: '/' }, 'Reizen/2024', 'INBOX/Reizen/2024'],
  ])('keeps its path (%j): %s', async (itsOwn, ours, theirs) => {
    namespace = itsOwn;
    expect(await target().ensureMailbox(folder(ours))).toBe(theirs);
    expect(made).toEqual([theirs]);
  });

  it('is not listed for once more before a removal', async () => {
    namespace = { prefix: '', delimiter: '/' };
    boxes.set('Reizen/2024', [{ uid: 1, messageId: '<one@example.test>' }]);
    await target().removeItem('1', { collection: 'Reizen/2024', expectedTargetVersion: '7' });
    // The bin is looked for, and nothing else.
    expect(listings).toBe(1);
  });
});
