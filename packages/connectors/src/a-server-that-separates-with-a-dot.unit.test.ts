// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL SERVER THAT PUTS A DOT BETWEEN A FOLDER AND THE ONE IT IS IN, and every
 * folder under `INBOX.` (0092 T6, 2026-12-31).
 *
 * Our paths have a `/` there. imapflow puts the server's prefix before a path and
 * sends the rest as it is, so `Reizen/2024` was asked for as one folder with a slash
 * in its name. Such a server refuses that name. The folder was not made, and the
 * mail in it stayed behind on every pass. No server in CI separates with a dot, so
 * this is one, made after what imapflow does with a path (`normalizePath`) and what
 * such a server takes for a name.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MailFolder, RawMessage } from '@openmig/shared';

let namespace: { prefix: string; delimiter: string } | undefined;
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
      return [...boxes.keys()].map((path) => ({ path, name: path.split(namespace?.delimiter ?? '/').at(-1), flags: new Set<string>() }));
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

const folder = (path: string): MailFolder => ({ path, name: path.split('/').at(-1)!, specialUse: 'normal' });
const target = () => new ImapFlowDavMailTarget({ host: 'mail.example.test', port: 993, tls: true, username: 'anna', password: 'pw' });
const mail = (at: MailFolder): RawMessage => ({
  rfc822: new TextEncoder().encode('Message-ID: <one@example.test>\r\nSubject: one\r\n\r\nhello\r\n'),
  item: { messageId: '<one@example.test>', folder: at, keywords: [], receivedAt: '2026-12-31T00:00:00Z', sourceRef: '1' },
});

beforeEach(() => {
  namespace = { prefix: 'INBOX.', delimiter: '.' };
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
    // One from a server of the same kind keeps its place.
    ['INBOX.Werk.2024', 'INBOX.Werk.2024'],
    ['inbox', 'INBOX'],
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
