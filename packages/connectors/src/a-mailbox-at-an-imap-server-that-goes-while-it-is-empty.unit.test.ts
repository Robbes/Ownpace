// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT THE IMAP WRITER WOULD REMOVE, AND THE MAILBOXES THAT IT MADE (workplan 0190, 2027-01-02). The look answers what the removal does, and no message is
 * moved, flagged or expunged for it. A mailbox is told when the server said that it made it. It goes only while it holds no message and no other
 * mailbox, asked right before, for IMAP has no word with which a DELETE could be held to that.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canOnlyLook, hasPlaces, type MailFolder } from '@openmig/shared';

interface Box { flags: string[]; uids: number[] }
let boxes: Map<string, Box>;
let uidPlus: boolean;
let separator: string;
let changes: string[];
/** What the server does instead, by command. */
let instead: Record<string, () => unknown>;
let meanwhile: () => void;
const no = (text = 'no') => Object.assign(new Error('Command failed'), { responseStatus: 'NO', responseText: text });

vi.mock('imapflow', () => ({
  ImapFlow: class {
    mailbox: unknown = false;
    capabilities = new Map(uidPlus ? [['UIDPLUS', true]] : []);
    namespace = { prefix: '', delimiter: separator };
    on(): void {}
    async connect(): Promise<void> {}
    async logout(): Promise<void> {}
    async noop(): Promise<void> {}
    close(): void {}
    async list() {
      return instead.list ? instead.list() : [...boxes].map(([path, { flags }]) => ({ path, name: path.split(separator).at(-1), delimiter: separator, flags: new Set(flags) }));
    }
    async getMailboxLock(path: string) {
      if (!boxes.has(path)) throw Object.assign(no(), { serverResponseCode: 'NONEXISTENT', mailboxMissing: true });
      this.mailbox = { path, uidValidity: 7n };
      return { release: () => undefined };
    }
    async search({ uid }: { uid: string }) {
      return boxes.get((this.mailbox as { path: string }).path)!.uids.filter((one) => String(one) === uid);
    }
    async status(path: string) {
      return instead.status ? instead.status() : { path, messages: boxes.get(path)!.uids.length };
    }
    async mailboxCreate(path: string) {
      changes.push(`CREATE ${path}`);
      if (instead.create) return instead.create();
      const names = path.split(separator);
      // As RFC 3501 §6.3.3 has it: those above it as well, without a word.
      for (let at = 1; at <= names.length; at += 1) if (!boxes.has(names.slice(0, at).join(separator))) boxes.set(names.slice(0, at).join(separator), { flags: [], uids: [] });
      return { path, created: true };
    }
    async mailboxDelete(path: string) {
      meanwhile();
      changes.push(`DELETE ${path}`);
      if (instead.delete) return instead.delete();
      boxes.delete(path);
      return { path };
    }
    async mailboxUnsubscribe(path: string) {
      changes.push(`UNSUBSCRIBE ${path}`);
      return true;
    }
    async messageMove(uid: string, to: string) {
      changes.push(`MOVE ${uid} ${to}`);
      const box = boxes.get((this.mailbox as { path: string }).path)!;
      box.uids = box.uids.filter((one) => String(one) !== uid);
      return { destination: to };
    }
    async messageDelete(uid: string) {
      changes.push(`EXPUNGE ${uid}`);
      const box = boxes.get((this.mailbox as { path: string }).path)!;
      box.uids = box.uids.filter((one) => String(one) !== uid);
      return true;
    }
  },
}));
const { ImapFlowDavMailTarget } = await import('./imapflow-dav-target.ts');
const target = () => new ImapFlowDavMailTarget({ host: 'mail.example.test', port: 993, tls: true, username: 'ana', password: 'pw' });
const folder = (path: string, more: Partial<MailFolder> = {}): MailFolder => ({ path, name: path.split('/').at(-1)!, specialUse: 'normal', ...more });
const box = (path: string, uids: number[] = [], ...flags: string[]) => void boxes.set(path, { flags, uids });

beforeEach(() => {
  boxes = new Map();
  box('INBOX', [1]);
  box('Trash', [], '\\Trash');
  uidPlus = true;
  separator = '/';
  changes = [];
  instead = {};
  meanwhile = () => undefined;
});

describe('a look at a letter', () => {
  const OURS = { writtenIn: 'INBOX', expectedTargetVersion: '7' };

  it('says what the removal does, and changes nothing', async () => {
    expect([canOnlyLook(target()), hasPlaces(target())]).toEqual([true, true]);
    expect(await target().removeItem('1', { ...OURS, onlyLook: true })).toEqual({ kind: 'binned' });
    boxes.delete('Trash');
    expect(await target().removeItem('1', { ...OURS, onlyLook: true })).toEqual({ kind: 'deleted' });
    expect(changes).toEqual([]);
    expect(await target().removeItem('1', OURS)).toEqual({ kind: 'deleted' });
  });

  it('says what it cannot know of: a message, a mailbox or a numbering that is no more', async () => {
    const look = (uid: string, more: object = {}) => target().removeItem(uid, { ...OURS, ...more, onlyLook: true });
    expect(await look('2')).toEqual({});
    expect(await look('2', { goneCounts: true })).toEqual({ kind: 'binned', gone: true });
    expect(await look('1', { writtenIn: 'Renamed' })).toEqual({});
    expect(await look('1', { expectedTargetVersion: '6' })).toEqual({ unversioned: true });
    expect(await look('1', { expectedTargetVersion: undefined })).toEqual({ unversioned: true });
    expect(changes).toEqual([]);
    // And a press on a removal hears of each as it did.
    await expect(target().removeItem('1', { ...OURS, expectedTargetVersion: '6' })).rejects.toThrow('UIDVALIDITY');
    await expect(target().removeItem('1', { ...OURS, writtenIn: 'Renamed' })).rejects.toThrow();
  });

  it('meets the refusal that the removal meets, at a server that cannot take out one alone', async () => {
    uidPlus = false;
    for (const withBin of [true, false]) {
      if (!withBin) boxes.delete('Trash');
      for (const onlyLook of [true, false]) expect(await target().removeItem('1', { ...OURS, onlyLook })).toEqual({ othersWouldGo: true });
    }
    expect(changes).toEqual([]);
  });
});

describe.each(['/', '.'])('a mailbox that we made, at a server that separates with %s', (between) => {
  beforeEach(() => void (separator = between));
  const at = (path: string) => path.replaceAll('/', between);
  const listening = () => {
    const end = target();
    const told: unknown[] = [];
    end.tellWhatYouMake(async (made) => void told.push(made));
    return { end, told };
  };

  it('is told once, and the one above it, which the server made by itself, is not', async () => {
    const { end, told } = listening();
    await end.ensureMailbox(folder('Trips/2024'));
    await end.ensureMailbox(folder('Trips/2024'));
    expect(told).toEqual([{ targetId: at('Trips/2024'), name: '2024', depth: 1 }]);
    expect(await end.placesOf(folder('Trips/2024'))).toEqual([{ targetId: 'Trips', name: 'Trips', depth: 0 }, told[0]]);
    expect(await end.placesOf(folder('Trips/2025'))).toEqual([{ targetId: 'Trips', name: 'Trips', depth: 0 }]);
  });

  it('is not told where another program made it in the same moment', async () => {
    instead.create = () => ({ path: 'Trips', created: false });
    const { end, told } = listening();
    expect(await end.ensureMailbox(folder('Trips'))).toBe('Trips');
    expect(told).toEqual([]);
  });

  it('goes while it is empty, and no mail program shows it any more', async () => {
    box(at('Trips/2024'));
    expect(await target().removePlace(at('Trips/2024'), { onlyLook: true })).toEqual({ removed: 'deleted' });
    expect(changes).toEqual([]);
    expect(await target().removePlace(at('Trips/2024'))).toEqual({ removed: 'deleted' });
    expect(changes).toEqual([`DELETE ${at('Trips/2024')}`, `UNSUBSCRIBE ${at('Trips/2024')}`]);
    expect(await target().removePlace(at('Trips/2024'))).toEqual({ stays: 'gone' });
  });

  it('stays with a letter or a mailbox in it', async () => {
    box('Trips');
    for (const path of ['Trips/2024', 'Trips/2024/May', 'Trips/2025/June', 'Tripsies']) box(at(path));
    expect(await target().removePlace('Trips')).toEqual({ stays: 'not_empty', onlyPlaces: [at('Trips/2024'), at('Trips/2025/June')] });
    box('Trips', [4]);
    expect(await target().removePlace('Trips')).toEqual({ stays: 'not_empty' });
    box('Full', [], '\\HasChildren');
    expect(await target().removePlace('Full'), 'one that the server says it has and does not list').toEqual({ stays: 'not_empty' });
    expect(changes).toEqual([]);
  });
});

describe('a mailbox', () => {
  it("of the account's own stays, and no name is no mailbox", async () => {
    box('Verzonden', [], '\\Sent');
    for (const own of ['INBOX', 'Trash', 'Verzonden']) {
      boxes.get(own)!.uids = [];
      expect(await target().removePlace(own), own).toEqual({ stays: 'the_accounts_own' });
    }
    await expect(target().removePlace(' ')).rejects.toThrow('Nothing was changed');
    expect(changes).toEqual([]);
  });

  it('that only holds others goes once those went, without being asked for its messages', async () => {
    box('Trips', [], '\\Noselect');
    instead.status = () => false;
    expect(await target().removePlace('Trips')).toEqual({ removed: 'deleted' });
  });

  it('of which the server does not say how many messages it has is not taken for empty', async () => {
    box('Trips');
    for (const says of [false, { path: 'Trips' }]) {
      instead.status = () => says;
      await expect(target().removePlace('Trips')).rejects.toThrow('did not say how many');
    }
    instead.list = () => undefined;
    await expect(target().removePlace('Trips')).rejects.toThrow('did not list');
    expect(changes).toEqual([]);
  });

  it('that the server will not remove stays, with what came into it', async () => {
    box('Trips');
    instead.delete = () => {
      throw no();
    };
    expect(await target().removePlace('Trips')).toEqual({ stays: 'refused' });
    meanwhile = () => box('Trips', [9]);
    expect(await target().removePlace('Trips')).toEqual({ stays: 'not_empty' });
    instead.delete = () => {
      throw Object.assign(new Error('gone away'), { code: 'NoConnection' });
    };
    meanwhile = () => undefined;
    box('Trips');
    await expect(target().removePlace('Trips')).rejects.toThrow('gone away');
  });

  it('is found where its copies are, and under the name it had, once mail for it goes to the one of its role', async () => {
    box('Sent', [], '\\Sent');
    box('Sent items');
    const its = folder('Sent items', { specialUse: 'sent' });
    expect(await target().ensureMailbox(its)).toBe('Sent');
    expect((await target().placesOf(its)).map(({ targetId }) => targetId)).toEqual(['Sent', 'Sent items']);
    expect((await target().placesOf(its, ['Sent items'])).map(({ targetId }) => targetId)).toEqual(['Sent items']);
    expect(changes).toEqual([]);
  });
});
