// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A NUMBER IN THE BOOKS THAT NAMES ANOTHER LETTER BY NOW (workplan 0190 T8, 2027-01-02). A mail server gives each message a number, and begins with the
 * same small ones in every account. So where an account was set up anew, or another one signs in under the same connection, the number in our
 * books is that of somebody else's letter. It went to the bin for ours. Now the letter has to be the one that the books mean.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { RawMessage } from '@openmig/shared';
import { mailAccountOverJmap } from './__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const moved: string[] = [];
const box = [{ uid: 1, messageId: '<theirs@mail.org>', date: new Date('2026-12-02T10:00:00Z') }];
vi.mock('imapflow', () => ({
  ImapFlow: class {
    mailbox: unknown = false;
    capabilities = new Map([['UIDPLUS', true]]);
    on(): void {}
    async connect(): Promise<void> {}
    async noop(): Promise<void> {}
    async list() {
      return ['INBOX', 'Trash'].map((path) => ({ path, name: path, delimiter: '/', flags: new Set(path === 'Trash' ? ['\\Trash'] : []) }));
    }
    async getMailboxLock(path: string) {
      this.mailbox = { path, uidValidity: 1n };
      return { release: () => undefined };
    }
    async search({ uid }: { uid: string }) {
      return box.filter((one) => String(one.uid) === uid && !moved.includes(uid)).map((one) => one.uid);
    }
    async fetchAll(range: string) {
      return box.filter((one) => String(one.uid) === range).map(({ uid, messageId, date }) => ({ uid, envelope: { messageId, date } }));
    }
    async messageMove(uid: string) {
      moved.push(uid);
      return { destination: 'Trash' };
    }
  },
}));
const { ImapFlowDavMailTarget } = await import('./imapflow-dav-target.ts');

const letter = (name: string, date = 'Wed, 02 Dec 2026 10:00:00 +0000'): RawMessage =>
  ({ rfc822: new TextEncoder().encode(`Message-ID: <${name}@mail.org>\r\nDate: ${date}\r\nSubject: x\r\n\r\n${name}`), item: { receivedAt: '2026-12-02T10:00:00Z' } }) as RawMessage;
const sentAt = Date.parse('2026-12-02T10:00:00Z') / 1000;
let logins = 0;

beforeEach(() => {
  moved.length = 0;
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const BOTH = [{ onlyLook: true }, { goneCounts: true }];

it('over JMAP: an account with the same numbers and other letters keeps them all', async () => {
  const signsIn = () => {
    const username = `number${(logins += 1)}@example.com`;
    const server = mailAccountOverJmap({ login: username });
    vi.stubGlobal('fetch', server.fetch);
    return { server, writer: new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username, password: 'pw' }) };
  };
  const { targetId } = await signsIn().writer.upsertEmail('inbox', letter('mine'), []);
  const { server, writer } = signsIn();
  expect((await writer.upsertEmail('inbox', letter('theirs'), [])).targetId, 'the same number').toBe(targetId);

  for (const how of BOTH) expect(await writer.removeItem(targetId, { naturalKey: 'mine@mail.org', sentAt, ...how })).toEqual({});
  // One Message-ID, and another scan.
  for (const how of BOTH) expect(await writer.removeItem(targetId, { naturalKey: 'theirs@mail.org', sentAt: sentAt + 60, ...how })).toEqual({});
  expect([server.holds('inbox'), server.times('Email/set')]).toEqual([['<theirs@mail.org>'], 0]);
  expect(await writer.removeItem(targetId, { naturalKey: 'theirs@mail.org', sentAt })).toEqual({ kind: 'binned' });
});

it('over IMAP: a mailbox with the same numbering and other letters keeps them all', async () => {
  const writer = new ImapFlowDavMailTarget({ host: 'mail.example.test', port: 993, tls: true, username: 'ana', password: 'pw' });
  const at = { writtenIn: 'INBOX', expectedTargetVersion: '1' };
  for (const how of BOTH) expect(await writer.removeItem('1', { ...at, naturalKey: 'mine@mail.org', sentAt, ...how })).toEqual({});
  for (const how of BOTH) expect(await writer.removeItem('1', { ...at, naturalKey: 'theirs@mail.org', sentAt: sentAt + 60, ...how })).toEqual({});
  expect(moved).toEqual([]);
  expect(await writer.removeItem('1', { ...at, naturalKey: 'theirs@mail.org', sentAt })).toEqual({ kind: 'binned' });
});
