// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A MAIL IN TWO FOLDERS, WRITTEN OVER JMAP (0092 T13, 2026-12-31).
 *
 * A JMAP server knows a message in the whole account, and the writer asks it for a Message-ID
 * there: a message that is filed anywhere is not written again. A mail to oneself lies in *Inbox*
 * and in *Sent*, so the second copy was taken for the first. Told that the folder is to have a copy
 * of its own, the writer asks that folder alone.
 *
 * Not by a search for the header: at a real Stalwart that missed a message it had just taken in,
 * and a pass with an empty ledger made a second copy.
 *
 * RFC 8621 §4.8 lets a server keep each message once. That one refuses the second import and names
 * the message it has, which is then shown in both folders.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { RawMessage } from '@openmig/shared';
import { JmapTargetWriter } from './jmap-target.ts';

interface Kept {
  readonly id: string;
  readonly messageId: string;
  readonly mailboxIds: Record<string, true>;
  readonly date: string;
}

/** A mail account over JMAP: its messages, and what was asked of it. */
function account(
  how: { readonly keepsEachOnce?: boolean | 'and does not say which' | 'by its date as well'; readonly refusesASecondMailbox?: boolean; readonly findsNoHeader?: boolean } = {},
) {
  const kept: Kept[] = [];
  const asked: string[] = [];
  let uploaded = { messageId: '', date: '' };
  const answer = (method: string, args: Record<string, unknown>): unknown => {
    switch (method) {
      case 'Email/query': {
        const { header, inMailbox } = (args.filter ?? {}) as { header?: [string, string]; inMailbox?: string };
        const ids = kept
          .filter((one) => (header ? !how.findsNoHeader && one.messageId.includes(header[1]) : true))
          .filter((one) => (inMailbox ? one.mailboxIds[inMailbox] : true))
          .map((one) => one.id);
        const from = Number(args.position ?? 0);
        return { ids: ids.slice(from, from + 100) };
      }
      case 'Email/get':
        return {
          list: kept
            .filter((one) => (args.ids as string[]).includes(one.id))
            .map((one) => ({ id: one.id, mailboxIds: one.mailboxIds, headers: [{ name: 'Message-ID', value: one.messageId }, { name: 'Date', value: one.date }], size: 1 })),
        };
      case 'Email/import': {
        const { mailboxIds } = (args.emails as Record<string, { mailboxIds: Record<string, true> }>)['0']!;
        const there = kept.find((one) => one.messageId === uploaded.messageId && (how.keepsEachOnce !== 'by its date as well' || one.date === uploaded.date));
        if (how.keepsEachOnce && there) return { notCreated: { '0': { type: 'alreadyExists', ...(how.keepsEachOnce === true ? { existingId: there.id } : {}) } } };
        const id = `E${kept.length + 1}`;
        kept.push({ id, ...uploaded, mailboxIds });
        return { created: { '0': { id } } };
      }
      case 'Email/set': {
        const [[id, patch]] = Object.entries(args.update as Record<string, Record<string, unknown>>) as [[string, Record<string, unknown>]];
        if (how.refusesASecondMailbox) return { notUpdated: { [id]: { type: 'forbidden', description: 'one mailbox a message' } } };
        const one = kept.find((message) => message.id === id)!;
        for (const [path, value] of Object.entries(patch)) if (value === true) one.mailboxIds[path.replace('mailboxIds/', '')] = true;
        return { updated: { [id]: null } };
      }
      default:
        return {};
    }
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL, init?: RequestInit) => {
      const ok = (body: unknown) =>
        ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body), headers: new Map() }) as unknown as Response;
      if (String(url).includes('.well-known/jmap')) {
        return ok({
          accounts: { a1: { name: 'new@example.com' } },
          primaryAccounts: { 'urn:ietf:params:jmap:mail': 'a1' },
          apiUrl: 'https://mail.example.com/jmap',
        });
      }
      if (String(url).includes('/upload/')) {
        const says = await (init?.body as Blob).text();
        uploaded = { messageId: /^Message-ID:\s*(\S+)/im.exec(says)![1]!, date: /^Date:\s*(.+)$/im.exec(says)![1]! };
        return ok({ blobId: 'b1' });
      }
      const [method, args] = (JSON.parse(String(init?.body)) as { methodCalls: Array<[string, Record<string, unknown>, string]> }).methodCalls[0]!;
      asked.push(method);
      return ok({ methodResponses: [[method, answer(method, args), 'c1']] });
    }),
  );
  return { kept, imports: () => asked.filter((method) => method === 'Email/import').length };
}

const writer = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'new@example.com', password: 'pw' });
const toMyself = {
  rfc822: new TextEncoder().encode('Message-ID: <to-myself@example.org>\r\nDate: Thu, 31 Dec 2026 09:00:00 +0100\r\n\r\nbody\r\n'),
} as RawMessage;
const another = {
  rfc822: new TextEncoder().encode('Message-ID: <to-myself@example.org>\r\nDate: Thu, 31 Dec 2026 09:00:07 +0100\r\n\r\nbody\r\n'),
} as RawMessage;
const other = (name: string) => ({ rfc822: new TextEncoder().encode(`Message-ID: <${name}@example.org>\r\nDate: Thu, 31 Dec 2026 08:00:00 +0100\r\n\r\nbody\r\n`) }) as RawMessage;
const OWN = { ownCopyHere: true } as const;

afterEach(() => vi.unstubAllGlobals());

describe('a mail in two folders, over JMAP', () => {
  it.each([{}, { findsNoHeader: true }])('has a message of its own in each, and none is made twice (%o)', async (how) => {
    const server = account(how);
    const target = writer();
    const inbox = await target.upsertEmail('inbox', toMyself, []);
    const sent = await target.upsertEmail('sent', toMyself, ['$seen'], OWN);
    expect([inbox, sent]).toEqual([
      { targetId: 'E1', created: true },
      { targetId: 'E2', created: true },
    ]);
    expect(server.kept.map((one) => one.mailboxIds)).toEqual([{ inbox: true }, { sent: true }]);

    // The same two asked for once more, by this pass and by one that knows of neither.
    for (const again of [target, writer()]) {
      expect(await again.upsertEmail('inbox', toMyself, [])).toEqual({ targetId: 'E1', created: false, adopted: true });
      expect(await again.upsertEmail('sent', toMyself, [], OWN)).toEqual({ targetId: 'E2', created: false, adopted: true });
    }
    expect(server.imports()).toBe(2);
  });

  it('is written once for a folder that is to have no copy of its own: filed anywhere, it is there', async () => {
    const server = account();
    const target = writer();
    await target.upsertEmail('inbox', toMyself, []);
    expect(await target.upsertEmail('archive', toMyself, [])).toEqual({ targetId: 'E1', created: false, adopted: true });
    expect(server.imports()).toBe(1);
  });

  it('is one message shown in both on a server that keeps each message once', async () => {
    const server = account({ keepsEachOnce: true });
    const target = writer();
    await target.upsertEmail('inbox', toMyself, []);
    expect(await target.upsertEmail('sent', toMyself, [], OWN)).toEqual({ targetId: 'E1', created: true });
    expect(server.kept).toEqual([expect.objectContaining({ id: 'E1', mailboxIds: { inbox: true, sent: true } })]);
    // The account's list says one mailbox of it, and it is in both.
    for (const again of [target, writer()]) {
      expect(await again.upsertEmail('sent', toMyself, [], OWN)).toEqual({ targetId: 'E1', created: false, adopted: true });
    }
  });

  /** ANOTHER EMAIL WITH THE SAME MESSAGE-ID, as a scanner makes them (0092 T17). */
  it('has another email beside it that was sent at another moment, and finds each of them again', async () => {
    const server = account();
    const target = writer();
    for (const again of [target, writer()]) {
      const made = again === target;
      expect(await again.upsertEmail('inbox', toMyself, [])).toEqual({ targetId: 'E1', created: made, ...(made ? {} : { adopted: true }) });
      expect(await again.upsertEmail('inbox', another, [])).toEqual({ targetId: 'E2', created: made, ...(made ? {} : { adopted: true }) });
    }
    expect(server.imports()).toBe(2);
  });

  it.each([true, 'and does not say which'] as const)('a server that keeps one email for each Message-ID takes no other one, and that is said (it does: %s)', async (keepsEachOnce) => {
    const server = account({ keepsEachOnce });
    const target = writer();
    await target.upsertEmail('inbox', toMyself, []);
    for (const by of [target, writer()]) await expect(by.upsertEmail('inbox', another, [])).rejects.toThrow('keeps one email for each Message-ID, and has another email');
    expect(await target.upsertEmail('inbox', toMyself, [])).toEqual({ targetId: 'E1', created: false, adopted: true });
    expect(server.kept).toHaveLength(1);
  });

  it('a server that has this very one, and says no more than that, is asked which it is: by its date', async () => {
    const server = account({ keepsEachOnce: 'by its date as well' });
    const target = writer();
    await target.upsertEmail('inbox', other('first'), []);
    // Meanwhile somebody else put both there.
    await writer().upsertEmail('inbox', toMyself, []);
    await writer().upsertEmail('inbox', another, []);
    expect(await target.upsertEmail('inbox', another, [])).toEqual({ targetId: server.kept.at(-1)!.id, created: false, adopted: true });
  });

  it('is a failure, and says why, when that server will not show it in the second', async () => {
    account({ keepsEachOnce: true, refusesASecondMailbox: true });
    const target = writer();
    await target.upsertEmail('inbox', toMyself, []);
    await expect(target.upsertEmail('sent', toMyself, [], OWN)).rejects.toThrow('forbidden - one mailbox a message');
  });
});
