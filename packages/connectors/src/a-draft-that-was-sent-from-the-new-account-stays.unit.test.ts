// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DRAFT THAT WAS SENT FROM THE NEW ACCOUNT STAYS THERE (workplan 0190 T10, 2027-01-02).
 *
 * Who begins to work in the new account can finish a draft there that we copied, and send it. Over JMAP a mail program sends the draft as it is: that very
 * message goes to *Sent* and loses the mark of a draft (RFC 8621 §7.5), and it keeps the id that our books have. So starting over took the letter that its owner had
 * sent out of *Sent*, and put an unfinished one in its place. Now a copy of a draft goes only while it still is one. Over IMAP a number holds in one
 * mailbox alone, so there it is the mark that says it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RawMessage } from '@openmig/shared';
import { mailAccountOverImap, SENT_AT } from './__testing__/mail-account-over-imap.ts';
import { mailAccountOverJmap } from './__testing__/mail-account-over-jmap.ts';
import { ImapFlowDavMailTarget } from './imapflow-dav-target.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const OFFER = '<offer@mail.org>';
const draft = { rfc822: new TextEncoder().encode(`Message-ID: ${OFFER}\r\nSubject: The offer\r\n\r\nnot finished`), item: { receivedAt: '2026-12-02T10:00:00Z' } } as RawMessage;
/** The count of starting over, its removal, and a press on one under Deletions. */
const EACH = [{ onlyLook: true, comesAgain: true }, { goneCounts: true, comesAgain: true }, {}] as const;

beforeEach(() => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('over JMAP', () => {
  let logins = 0;
  /** A draft that we copied: into the account's own folder for them, or into one that we made because it has none. */
  async function copied(hasDrafts: boolean, more: Partial<Parameters<typeof mailAccountOverJmap>[0]> = {}) {
    const username = `draft${(logins += 1)}@example.com`;
    const server = mailAccountOverJmap({ login: username, hasDrafts, ...more });
    vi.stubGlobal('fetch', server.fetch);
    const writer = new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username, password: 'pw' });
    const folder = { path: 'Concepten', specialUse: hasDrafts ? 'drafts' : 'normal' } as const;
    const box = await writer.ensureMailbox(folder);
    const { targetId } = await writer.upsertEmail(box, draft, ['$draft']);
    const how = { naturalKey: 'offer@mail.org', sizeBytes: draft.rfc822.byteLength, otherCopies: [], collection: folder.path, folder, ofADraft: 'marked' as const };
    const asked = server.times('Email/set');
    return { server, writer, targetId, box, how, changed: () => server.times('Email/set') - asked };
  }

  describe.each([['in its own folder for them', true], ['in one that we made', false]])('a draft %s', (_where, hasDrafts) => {
    it('goes while it is one', async () => {
      const { server, writer, targetId, how, box } = await copied(hasDrafts);
      expect(await writer.removeItem(targetId, { ...how, onlyLook: true })).toEqual({ kind: 'binned' });
      expect(server.holds(box)).toEqual([OFFER]);
      expect(await writer.removeItem(targetId, how)).toEqual({ kind: 'binned' });
      expect(server.holds('trash')).toEqual([OFFER]);
    });

    it('stays once its owner sent it: it has the same id, and it is theirs', async () => {
      const { server, writer, targetId, how, changed } = await copied(hasDrafts);
      server.file(targetId, 'sent');
      server.mark(targetId, '$seen');
      for (const more of EACH) expect(await writer.removeItem(targetId, { ...how, ...more })).toEqual({ noDraftAnyMore: true });
      expect([server.holds('sent'), changed()]).toEqual([[OFFER], 0]);
    });
  });

  it('stays as well where only one of the two says so: the mark is gone, or it lies where no drafts are', async () => {
    const { server, writer, targetId, how, box, changed } = await copied(true);
    server.mark(targetId, '$seen');
    for (const more of EACH) expect(await writer.removeItem(targetId, { ...how, ...more })).toEqual({ noDraftAnyMore: true });
    server.mark(targetId, '$draft');
    server.file(targetId, 'inbox');
    for (const more of EACH) expect(await writer.removeItem(targetId, { ...how, ...more })).toEqual({ noDraftAnyMore: true });
    server.file(targetId, 'inbox', box);
    expect([await writer.removeItem(targetId, { ...how, onlyLook: true }), changed()]).toEqual([{ kind: 'binned' }, 0]);
  });

  describe.each([['with a bin', {}], ['without one', { hasNoBin: true }]])('in the moment that it is removed, in an account %s', (_what, more) => {
    /** What happens right before the server hears what to remove: the first time, or each time. */
    async function copiedAnd(does: (it: Awaited<ReturnType<typeof copied>>) => void, each = false) {
      let happens: (() => void) | undefined;
      const all = await copied(true, { ...more, onTheWay: async (method) => void (method === 'Email/set' && happens?.()) });
      happens = () => {
        if (!each) happens = undefined;
        does(all);
      };
      return all;
    }

    it('its owner sends it: the server is held to what we read, and it stays', async () => {
      const { server, writer, targetId, how } = await copiedAnd((all) => {
        all.server.file(all.targetId, 'sent');
        all.server.mark(all.targetId, '$seen');
      });
      expect(await writer.removeItem(targetId, how)).toEqual({ noDraftAnyMore: true });
      expect(server.holds('sent')).toEqual([OFFER]);
    });

    it('something else comes in: then it is read once more, and it goes', async () => {
      const { server, writer, targetId, how } = await copiedAnd((all) => void all.server.put('<another@mail.org>', 'inbox'));
      expect(await writer.removeItem(targetId, how)).toHaveProperty('kind');
      expect([server.holds('drafts'), server.times('Email/set')]).toEqual([[], 2]);
    });

    it('and where something comes in each time, that is no answer, and it stays', async () => {
      const { server, writer, targetId, how } = await copiedAnd((all) => void all.server.put('<another@mail.org>', 'inbox'), true);
      await expect(writer.removeItem(targetId, how)).rejects.toThrow('stateMismatch');
      expect(server.holds('drafts')).toEqual([OFFER]);
    });
  });

  it('where the old account gave it no mark, the folder says it alone', async () => {
    const { server, writer, targetId, how, box, changed } = await copied(true);
    server.mark(targetId, '$seen');
    const unmarked = { ...how, ofADraft: 'unmarked' } as const;
    expect(await writer.removeItem(targetId, { ...unmarked, onlyLook: true })).toEqual({ kind: 'binned' });
    server.file(targetId, 'sent');
    for (const more of EACH) expect(await writer.removeItem(targetId, { ...unmarked, ...more })).toEqual({ noDraftAnyMore: true });
    server.file(targetId, box);
    expect([changed(), await writer.removeItem(targetId, unmarked)]).toEqual([0, { kind: 'binned' }]);
  });

  it('what lies in the bin is gone, sent or not', async () => {
    const { server, writer, targetId, how } = await copied(true);
    server.mark(targetId, '$seen');
    server.file(targetId, 'trash');
    expect(await writer.removeItem(targetId, { ...how, onlyLook: true })).toEqual({ kind: 'binned', gone: true });
  });

  it.each(['keywords', 'mailboxIds'])('at a server that does not say its %s, nothing is removed', async (unsaid) => {
    const { server, writer, targetId, how, changed } = await copied(true);
    vi.stubGlobal('fetch', (async (...asked: Parameters<typeof fetch>) => {
      const said = (await (await server.fetch(...asked)).json()) as { methodResponses?: Array<[string, { list?: Array<Record<string, unknown>> }]> };
      const [[method, answer] = ['', {}]] = said.methodResponses ?? [];
      if (method === 'Email/get') for (const one of answer!.list!) delete one[unsaid];
      return { ok: true, status: 200, json: async () => said, text: async () => '', headers: new Map() };
    }) as unknown as typeof fetch);
    for (const more of EACH) await expect(writer.removeItem(targetId, { ...how, ...more })).rejects.toThrow('still is a draft');
    expect(changed()).toBe(0);
  });

  it('one that is not there under its id is never taken for ours: its owner can have gone on with it, and the books say no date', async () => {
    const { server, writer, targetId, how } = await copied(true);
    server.renumber(targetId);
    for (const more of EACH.slice(0, 2)) expect(await writer.removeItem(targetId, { ...how, ...more })).toEqual({ unsure: true });
    expect([server.holds('drafts'), server.holds('trash')]).toEqual([[OFFER], []]);
  });
});

describe('over IMAP', () => {
  async function copied(...flags: string[]) {
    const account = await mailAccountOverImap('MOVE');
    account.mailbox('Drafts', '\\Drafts');
    account.mailbox('Trash', '\\Trash');
    const uid = String(account.put('Drafts', OFFER, ...flags));
    const writer = new ImapFlowDavMailTarget({ host: '127.0.0.1', port: account.port, tls: false, username: 'noor', password: 'app-password' });
    const how = { writtenIn: 'Drafts', expectedTargetVersion: account.validityOf('Drafts'), naturalKey: OFFER, ofADraft: 'marked' as const };
    const ends = async () => {
      await writer.disconnect();
      await account.close();
    };
    return { account, writer, uid, how, ends };
  }

  it('goes while it has the mark of a draft', async () => {
    const { account, writer, uid, how, ends } = await copied('\\Draft', '\\Seen');
    expect(await writer.removeItem(uid, { ...how, onlyLook: true })).toEqual({ kind: 'binned' });
    expect(await writer.removeItem(uid, how)).toEqual({ kind: 'binned' });
    expect([account.holds('Drafts'), account.holds('Trash')]).toEqual([[], [`${OFFER} \\Draft \\Seen`]]);
    await ends();
  });

  it('stays once it has not, and goes where it never had it: its number says that it lies among the drafts', async () => {
    const { account, writer, uid, how, ends } = await copied('\\Seen');
    for (const more of EACH) expect(await writer.removeItem(uid, { ...how, ...more })).toEqual({ noDraftAnyMore: true });
    const { naturalKey: _notSaid, ...withoutItsId } = how;
    for (const more of EACH) expect(await writer.removeItem(uid, { ...withoutItsId, ...more })).toEqual({ noDraftAnyMore: true });
    expect(account.asked.some((one) => one.startsWith('UID MOVE'))).toBe(false);
    expect(await writer.removeItem(uid, { ...how, ofADraft: 'unmarked' })).toEqual({ kind: 'binned' });
    await ends();
  });

  it('is asked what it is before it is asked whether it is a draft', async () => {
    const { writer, uid, how, ends } = await copied('\\Seen');
    expect(await writer.removeItem(uid, { ...how, sentAt: SENT_AT + 60 })).toEqual({});
    await ends();
  });
});
