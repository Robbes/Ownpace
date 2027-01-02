// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT WE PUT IN A NEW ACCOUNT, TAKEN OUT OF IT AGAIN, at a real Stalwart and a real Dovecot (workplan 0190, 2027-01-02).
 *
 * The unit tests beside this one have servers that do as the standards say. What only a real one can say:
 *
 *  1. a letter that we took out lies in the bin, and is called there already by whoever does not know that. After starting over it is written
 *     again, in its folder, where the owner sees it;
 *  2. a folder, a mailbox and an address book that we made are told once, and go when they are empty. With something in them they stay, and the
 *     SERVER keeps them by the word that we send with the removal: asked of it here without our own look before it;
 *  3. a look changes nothing: after it everything is where it was;
 *  4. at a server that separates with a dot a mailbox goes by the name that it has there, and by the numbering that it was made with: one that somebody
 *     makes under that name later has another, and stays. Over JMAP what has the id of ours and another name stays;
 *  5. a draft that is sent as it is keeps the id that we have for it. By the mark and the folder that the server then tells, it stays. And the server
 *     does nothing where it is held to what was read, and something in the account changed since.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MailFolder, PlaceMade, RawContact, RawFileItem, RawMessage, TargetPlaces } from '@openmig/shared';
import { startDovecotWithDots, type DovecotWithDots } from '../../testing/src/dovecot-with-dots.ts';
import { listMailboxPaths, purgeAllMailboxes, withImapTestClient, type ImapTestClientConfig } from '../../testing/src/imap-test-client.ts';
import { askJmap } from './__testing__/jmap-fixture-cleanup.ts';
import { ImapFlowDavMailTarget } from './imapflow-dav-target.ts';
import { JmapContactTarget } from './jmap-contact-target.ts';
import { JmapFileTarget } from './jmap-file-target.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const IMAP_PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
const JMAP_URL = process.env.STALWART_JMAP_URL;

if (!IMAP_HOST || !JMAP_URL) {
  console.warn('[folders-that-go] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
  describe.skip('what we put in a new account, taken out of it again (Stalwart, Dovecot)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const AT: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'target@dev.local', password: 'target_password' };
  const LOGIN = { baseUrl: JMAP_URL, username: AT.user, password: AT.password };
  const RUN = `${process.pid}-${Math.floor(Math.random() * 1e6)}`;
  /** Everything is in one folder of this run's own, at each of the two servers. */
  const ROOT = `Ownpace-IT-over-${RUN}`;

  const folder = (path: string): MailFolder => ({ path, name: path.split('/').at(-1)!, specialUse: 'normal' });
  const letter = (n: number, at: MailFolder): RawMessage => ({
    rfc822: new TextEncoder().encode(
      [`Message-ID: <${n}.${RUN}@over.test>`, 'Date: Tue, 01 Dec 2026 10:00:00 +0000', 'From: Noor <noor@dev.local>', `Subject: Letter ${n} ${RUN}`, '', 'Hello', ''].join('\r\n'),
    ),
    item: { messageId: `<${n}.${RUN}@over.test>`, folder: at, keywords: [], receivedAt: '2026-12-01T10:00:00.000Z', sourceRef: String(n) },
  });
  /** What a writer tells of the places that it makes. */
  function listening<W extends TargetPlaces>(writer: W): { writer: W; told: PlaceMade[] } {
    const told: PlaceMade[] = [];
    writer.tellWhatYouMake(async (made) => void told.push(made));
    return { writer, told };
  }
  /** In which folders an IMAP client sees this letter. */
  const seenIn = (n: number): Promise<string[]> =>
    withImapTestClient(AT, async (client) => {
      const where: string[] = [];
      for (const box of await client.list()) {
        if (box.flags.has('\\Noselect')) continue;
        const lock = await client.getMailboxLock(box.path);
        try {
          for (const one of await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true })) {
            if (one.envelope?.messageId === `<${n}.${RUN}@over.test>`) where.push(box.flags.has('\\Trash') ? 'bin' : box.path);
          }
        } finally {
          lock.release();
        }
      }
      return where.sort();
    });

  describe('mail over JMAP (Stalwart)', () => {
    const TRIPS = folder(`${ROOT}/Trips`);
    // What went lies in the account's bin, and the next file counts what is there.
    afterAll(async () => withImapTestClient(AT, purgeAllMailboxes), 60_000);

    it('a letter that we took out is written again after starting over, and not called there in the bin', { timeout: 180_000 }, async () => {
      const { writer, told } = listening(new JmapTargetWriter(LOGIN));
      const trips = await writer.ensureMailbox(TRIPS);
      expect(told.map(({ name, depth }) => [name, depth])).toEqual([[ROOT, 0], ['Trips', 1]]);
      const { targetId } = await writer.upsertEmail(trips, letter(1, TRIPS), []);

      expect(await writer.removeItem(targetId, { onlyLook: true })).toEqual({ kind: 'binned' });
      expect(await seenIn(1), 'a look leaves it where it is').toEqual([`${ROOT}/Trips`]);
      expect(await writer.removePlace(trips), 'and with a letter in it the mailbox stays').toEqual({ stays: 'not_empty' });

      expect(await writer.removeItem(targetId)).toEqual({ kind: 'binned' });
      expect(await seenIn(1)).toEqual(['bin']);
      expect(await writer.removeItem(targetId, { onlyLook: true })).toEqual({ kind: 'binned', gone: true });

      // The trap itself, so that this says it when a server one day no longer has it.
      expect(await new JmapTargetWriter(LOGIN).upsertEmail(trips, letter(1, TRIPS), [])).toMatchObject({ adopted: true, targetId });
      expect(await seenIn(1)).toEqual(['bin']);

      const after = new JmapTargetWriter(LOGIN);
      expect(await after.upsertEmail(trips, letter(1, TRIPS), [], { notFromTheBin: true })).toMatchObject({ created: true });
      expect(await seenIn(1)).toEqual([`${ROOT}/Trips`, 'bin'].sort());
      expect(await new JmapTargetWriter(LOGIN).upsertEmail(trips, letter(1, TRIPS), [], { notFromTheBin: true }), 'and once').toMatchObject({ adopted: true });
    });

    it('a mailbox goes while it is empty, and the server itself keeps one with a letter or a mailbox in it', { timeout: 180_000 }, async () => {
      const { writer } = listening(new JmapTargetWriter(LOGIN));
      const [root, trips] = (await writer.placesOf(TRIPS)).map(({ targetId }) => targetId) as [string, string];
      const asked = (id: string) =>
        askJmap<{ notDestroyed?: Record<string, { type: string }> }>({ ...LOGIN, type: 'Mailbox' }, 'Mailbox/set', { destroy: [id], onDestroyRemoveEmails: false });
      expect((await asked(trips)).notDestroyed?.[trips]?.type).toBe('mailboxHasEmail');
      expect((await asked(root)).notDestroyed?.[root]?.type).toBe('mailboxHasChild');
      expect(await writer.removePlace(root)).toEqual({ stays: 'not_empty', onlyPlaces: [trips] });

      const copy = await writer.upsertEmail(trips, letter(1, TRIPS), [], { notFromTheBin: true });
      await writer.removeItem(copy.targetId);
      expect(await writer.removePlace(trips, { was: { name: 'Another name' } })).toEqual({ stays: 'another_one' });
      expect(await writer.removePlace(trips, { was: { name: 'Trips' }, onlyLook: true })).toEqual({ removed: 'deleted' });
      expect(await withImapTestClient(AT, listMailboxPaths)).toContain(`${ROOT}/Trips`);
      for (const id of [trips, root]) expect(await writer.removePlace(id)).toEqual({ removed: 'deleted' });
      expect((await withImapTestClient(AT, listMailboxPaths)).filter((path) => path.includes(ROOT))).toEqual([]);
      expect(await writer.removePlace(trips)).toEqual({ stays: 'gone' });
      const [bin] = await askJmap<{ list: Array<{ id: string; role?: string }> }>({ ...LOGIN, type: 'Mailbox' }, 'Mailbox/get', { ids: null }).then(({ list }) => list.filter(({ role }) => role === 'trash'));
      expect(await writer.removePlace(bin!.id)).toEqual({ stays: 'the_accounts_own' });
    });

    it('a draft goes while it is one, and a letter that was sent from it stays', { timeout: 180_000 }, async () => {
      const writer = new JmapTargetWriter(LOGIN);
      const MAIL = { ...LOGIN, type: 'Mailbox' } as const;
      const DRAFTS: MailFolder = { path: 'Drafts', name: 'Drafts', specialUse: 'drafts' };
      const [drafts, out] = [await writer.ensureMailbox(DRAFTS), await writer.ensureMailbox({ path: 'Sent', name: 'Sent', specialUse: 'sent' })];
      const how = (n: number) => ({ naturalKey: `${n}.${RUN}@over.test`, sizeBytes: letter(n, DRAFTS).rfc822.byteLength, otherCopies: [], collection: 'Drafts', folder: DRAFTS, ofADraft: 'marked' as const });
      const draft = (await writer.upsertEmail(drafts, letter(3, DRAFTS), ['$draft'])).targetId;
      const sent = (await writer.upsertEmail(drafts, letter(4, DRAFTS), ['$draft'])).targetId;
      // As a mail program sends one (RFC 8621 §7.5).
      const { notUpdated } = await askJmap<{ notUpdated?: object | null }>(MAIL, 'Email/set', { update: { [sent]: { [`mailboxIds/${drafts}`]: null, [`mailboxIds/${out}`]: true, 'keywords/$draft': null } } });
      expect(notUpdated ?? {}).toEqual({});

      for (const onlyLook of [true, false]) expect(await writer.removeItem(sent, { ...how(4), onlyLook })).toEqual({ noDraftAnyMore: true });
      for (const onlyLook of [true, false]) expect(await writer.removeItem(draft, { ...how(3), onlyLook })).toEqual({ kind: 'binned' });
      const [whereTheLetterIs] = await seenIn(4);
      expect([await seenIn(3), whereTheLetterIs === 'bin']).toEqual([['bin'], false]);

      const { state } = await askJmap<{ state: string }>(MAIL, 'Email/get', { ids: [] });
      await writer.updateKeywords(out, sent, { add: ['$flagged'], remove: [] });
      await expect(askJmap(MAIL, 'Email/set', { ifInState: state, destroy: [sent] })).rejects.toThrow('stateMismatch');
      expect(await seenIn(4)).toEqual([whereTheLetterIs]);
    });
  });

  describe('files and contacts over JMAP (Stalwart)', () => {
    it('a folder goes while it is empty, and the server itself keeps one with something in it', { timeout: 180_000 }, async () => {
      const { writer, told } = listening(new JmapFileTarget(LOGIN));
      await writer.ensureDirectory({ path: `${ROOT}/Trips`, name: 'Trips' } as never);
      await writer.ensureDirectory({ path: `${ROOT}/Trips`, name: 'Trips' } as never);
      expect(told.map(({ name, depth }) => [name, depth])).toEqual([[ROOT, 0], ['Trips', 1]]);
      const [root, trips] = told.map(({ targetId }) => targetId) as [string, string];
      const path = `${ROOT}/Trips/plan.txt`;
      const file = await writer.upsertFile('', { item: { path, name: 'plan.txt', isDirectory: false, size: 6, modifiedAt: '2026-12-01T10:00:00.000Z', mimeType: 'text/plain', sourceRef: path }, content: new TextEncoder().encode('A plan') } as RawFileItem);

      const { notDestroyed } = await askJmap<{ notDestroyed?: Record<string, { type: string }> }>({ ...LOGIN, type: 'FileNode' }, 'FileNode/set', { destroy: [trips], onDestroyRemoveChildren: false });
      expect(notDestroyed?.[trips]?.type).toBe('nodeHasChildren');
      expect(await writer.removePlace(trips)).toEqual({ stays: 'not_empty' });
      expect(await writer.removePlace(root)).toEqual({ stays: 'not_empty', onlyPlaces: [trips] });

      const ours = { expectedTargetVersion: file.targetVersion! };
      expect(await writer.removeItem(file.targetId, { ...ours, onlyLook: true })).toEqual({ kind: 'deleted' });
      expect(await writer.hasItem(file.targetId)).toBe(true);
      expect(await writer.removeItem(file.targetId, ours)).toEqual({ kind: 'deleted' });
      expect(await writer.removeItem(file.targetId, { ...ours, onlyLook: true })).toEqual({ gone: true });
      expect(await writer.placesOf({ path: `${ROOT}/Trips` })).toEqual(told);
      expect(await writer.removePlace(trips, { was: { name: 'Another name' } })).toEqual({ stays: 'another_one' });
      for (const was of [...told].reverse()) expect(await writer.removePlace(was.targetId, { was })).toEqual({ removed: 'deleted' });
      expect(await writer.placesOf({ path: `${ROOT}/Trips` })).toEqual([]);
    });

    it('an address book goes while it is empty, and the server itself keeps one with a card in it', { timeout: 180_000 }, async () => {
      const { writer, told } = listening(new JmapContactTarget(LOGIN));
      const OLD = { path: `/old/${ROOT}/`, name: ROOT };
      const book = await writer.ensureContactFolder(OLD as never);
      await writer.ensureContactFolder(OLD as never);
      expect(told).toEqual([{ targetId: book, name: ROOT, depth: 0 }]);
      const vcard = ['BEGIN:VCARD', 'VERSION:3.0', `UID:over-${RUN}`, 'FN:Noor', 'N:;Noor;;;', 'END:VCARD', ''].join('\r\n');
      const card = await writer.upsertContact(book, { item: { uid: `over-${RUN}` }, vcard } as RawContact);

      const { notDestroyed } = await askJmap<{ notDestroyed?: Record<string, { type: string }> }>({ ...LOGIN, type: 'ContactCard' }, 'AddressBook/set', { destroy: [book], onDestroyRemoveContents: false });
      expect(notDestroyed?.[book]?.type).toBe('addressBookHasContents');
      expect(await writer.removePlace(book)).toEqual({ stays: 'not_empty' });

      const ours = { expectedTargetVersion: card.targetVersion! };
      expect(await writer.removeItem(card.targetId, { ...ours, onlyLook: true })).toEqual({ kind: 'deleted' });
      expect(await writer.removeItem(card.targetId, ours)).toEqual({ kind: 'deleted' });
      expect(await writer.removeItem(card.targetId, { ...ours, onlyLook: true })).toEqual({ gone: true });
      expect(await writer.removePlace(book, { was: { name: 'Another name' } })).toEqual({ stays: 'another_one' });
      expect(await writer.removePlace(book, { was: told[0]! })).toEqual({ removed: 'deleted' });
      expect(await writer.placesOf(OLD)).toEqual([]);
    });
  });

  describe('mail over IMAP (Dovecot, which separates with a dot)', () => {
    let dovecot: DovecotWithDots;
    beforeAll(async () => {
      dovecot = await startDovecotWithDots();
    }, 300_000);
    afterAll(async () => dovecot?.stop(), 60_000);

    it('a mailbox that we made goes while it is empty, and one with a letter in it stays', { timeout: 180_000 }, async () => {
      const at = dovecot.account(`over-${RUN}@dots.test`);
      const make = () => listening(new ImapFlowDavMailTarget({ host: at.host, port: at.port, username: at.user, password: at.password, tls: false }));
      const { writer, told } = make();
      try {
        const TRIPS = folder('Trips/2024');
        const trips = await writer.ensureMailbox(TRIPS);
        await writer.ensureMailbox(TRIPS);
        expect(trips).toBe('INBOX.Trips.2024');
        expect(told).toEqual([{ targetId: trips, name: '2024', depth: 2, madeAs: expect.stringMatching(/^\d+$/) }]);

        const copy = await writer.upsertEmail(trips, letter(2, TRIPS), []);
        const ours = { writtenIn: trips, expectedTargetVersion: copy.targetVersion! };
        // This server says which mailbox is its bin, so that is where it goes.
        expect(await writer.removeItem(copy.targetId, { ...ours, onlyLook: true })).toEqual({ kind: 'binned' });
        expect(await writer.removePlace(trips)).toEqual({ stays: 'not_empty' });
        expect(await writer.removeItem(copy.targetId, ours)).toEqual({ kind: 'binned' });
        expect(await writer.removeItem(copy.targetId, { ...ours, onlyLook: true })).toEqual({});

        expect(await writer.removePlace(trips, { onlyLook: true })).toEqual({ removed: 'deleted' });
        expect(await withImapTestClient(at, listMailboxPaths)).toContain(trips);
        expect(await writer.removePlace(trips)).toEqual({ removed: 'deleted' });
        expect(await withImapTestClient(at, listMailboxPaths)).not.toContain(trips);
        expect(await writer.removePlace(trips)).toEqual({ stays: 'gone' });
        expect(await writer.removePlace('INBOX')).toEqual({ stays: 'the_accounts_own' });
        // And it can be made again.
        expect(await make().writer.ensureMailbox(TRIPS)).toBe(trips);
      } finally {
        await writer.disconnect();
      }
    });

    it('one that somebody threw away and made anew has another numbering, and stays', { timeout: 180_000 }, async () => {
      const at = dovecot.account(`anew-${RUN}@dots.test`);
      const { writer, told } = listening(new ImapFlowDavMailTarget({ host: at.host, port: at.port, username: at.user, password: at.password, tls: false }));
      try {
        const garden = await writer.ensureMailbox(folder('Garden'));
        const was = told[0]!;
        expect(await writer.removePlace(garden, { was, onlyLook: true })).toEqual({ removed: 'deleted' });
        await withImapTestClient(at, async (client) => {
          await client.mailboxDelete(garden);
          await client.mailboxCreate(garden);
        });
        for (const onlyLook of [true, false]) expect(await writer.removePlace(garden, { was, onlyLook })).toEqual({ stays: 'another_one' });
        expect(await withImapTestClient(at, listMailboxPaths)).toContain(garden);
        expect(await writer.removePlace(garden, { was: { name: 'Garden' } })).toEqual({ removed: 'deleted' });
      } finally {
        await writer.disconnect();
      }
    });
  });
}
