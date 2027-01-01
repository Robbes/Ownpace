// Copyright 2026 The Ownpace authors (Apache-2.0)
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { RawMessage } from '@openmig/shared';
import { JmapTargetWriter } from './jmap-target.ts';

interface Kept { readonly id: string; readonly messageId: string; readonly mailboxIds: Record<string, true> }

function account() {
  const kept: Kept[] = [];
  const log: Array<{ id: string }> = [];
  const asked: string[] = [];
  let uploaded = '';
  const answer = (method: string, args: Record<string, unknown>): unknown => {
    switch (method) {
      case 'Email/query': {
        const from = Number(args.position ?? 0);
        return { ids: kept.map((one) => one.id).slice(from, from + 100) };
      }
      case 'Email/get':
        return {
          state: String(log.length),
          list: kept.filter((one) => (args.ids as string[]).includes(one.id)).map((one) => ({ id: one.id, mailboxIds: one.mailboxIds, headers: [{ name: 'Message-ID', value: one.messageId }], size: 1 })),
        };
      case 'Email/changes': {
        const since = Number(args.sinceState);
        return { oldState: args.sinceState, newState: String(log.length), hasMoreChanges: false, created: log.slice(since).map((one) => one.id), updated: [], destroyed: [] };
      }
      case 'Email/import': {
        const { mailboxIds } = (args.emails as Record<string, { mailboxIds: Record<string, true> }>)['0']!;
        return { created: { '0': { id: put(uploaded, mailboxIds) } } };
      }
      default:
        return {};
    }
  };
  const put = (messageId: string, mailboxIds: Record<string, true>): string => {
    const id = `E${kept.length + 1}`;
    kept.push({ id, messageId, mailboxIds });
    log.push({ id });
    return id;
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL, init?: RequestInit) => {
    const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body), headers: new Map() }) as unknown as Response;
    if (String(url).includes('.well-known/jmap')) return ok({ accounts: { a1: { name: 'new@example.com' } }, primaryAccounts: { 'urn:ietf:params:jmap:mail': 'a1' }, apiUrl: 'https://mail.example.com/jmap' });
    if (String(url).includes('/upload/')) { uploaded = /^Message-ID:\s*(\S+)/im.exec(await (init?.body as Blob).text())![1]!; return ok({ blobId: 'b1' }); }
    const [method, args] = (JSON.parse(String(init?.body)) as { methodCalls: Array<[string, Record<string, unknown>, string]> }).methodCalls[0]!;
    asked.push(method);
    return ok({ methodResponses: [[method, answer(method, args), 'c1']] });
  }));
  return { kept, asked, put };
}
const writer = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'new@example.com', password: 'pw' });
const letter = (n: string) => ({ rfc822: new TextEncoder().encode(`Message-ID: <${n}@example.org>\r\nDate: Thu, 31 Dec 2026 09:00:00 +0100\r\n\r\nbody\r\n`) }) as RawMessage;
afterEach(() => vi.unstubAllGlobals());

describe('a letter that came into the new account during the pass', () => {
  it('of a second old account', async () => {
    const server = account();
    const [one, other] = [writer(), writer()];
    await one.upsertEmail('inbox', letter('of-the-one'), []);
    await other.upsertEmail('inbox', letter('of-the-other'), []);
    await one.upsertEmail('inbox', letter('of-both'), []);
    const again = await other.upsertEmail('inbox', letter('of-both'), []);
    expect(server.kept.map((k) => k.messageId)).toEqual(['<of-the-one@example.org>', '<of-the-other@example.org>', '<of-both@example.org>']);
    expect(again.adopted).toBe(true);
  });
  it('forwarded by the old account', async () => {
    const server = account();
    const target = writer();
    await target.upsertEmail('inbox', letter('first'), []);
    server.put('<forwarded@example.org>', { inbox: true });
    const again = await target.upsertEmail('inbox', letter('forwarded'), []);
    expect(server.kept.length).toBe(2);
    expect(again.adopted).toBe(true);
  });
});
