// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * JMAP's `updateKeywords` (workplan 0171 §5.3): the source's change to a
 * message's keywords, patched onto the copy with `Email/set`.
 *
 * The one thing worth getting wrong is the SHAPE of the update: a patch per
 * keyword (`keywords/$seen: true | null`), never `keywords` as one whole
 * value. The whole value would take off every keyword the person set at the
 * destination, which is exactly what keeping in step must not do.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { JmapTargetWriter } from './jmap-target.ts';

const CONFIG = {
  baseUrl: 'https://mail.example.com',
  username: 'target@example.com',
  password: 'pw',
};

const SESSION = {
  accounts: { a1: { name: 'target@example.com' } },
  primaryAccounts: { 'urn:ietf:params:jmap:mail': 'a1' },
  apiUrl: 'https://mail.example.com/jmap',
};

interface MethodCall {
  method: string;
  args: Record<string, unknown>;
}

/** Each single-method JMAP request answered by name, every call recorded. */
function mockJmap(handlers: Record<string, (args: Record<string, unknown>) => unknown>) {
  const calls: MethodCall[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL, init?: RequestInit) => {
      const respond = (body: unknown) =>
        ({
          ok: true,
          status: 200,
          json: async () => body,
          text: async () => JSON.stringify(body),
          headers: new Map(),
        }) as unknown as Response;

      if (String(url).includes('.well-known/jmap')) return respond(SESSION);

      const parsed = JSON.parse(String(init?.body ?? '{}')) as {
        methodCalls: Array<[string, Record<string, unknown>, string]>;
      };
      const [method, args] = parsed.methodCalls[0]!;
      calls.push({ method, args });
      const handler = handlers[method];
      if (!handler) throw new Error(`unmocked JMAP method: ${method}`);
      return respond({ methodResponses: [[method, handler(args), 'c1']] });
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('JmapTargetWriter.updateKeywords', () => {
  it('patches each keyword the source changed, true for set and null for taken off, and names no other', async () => {
    const calls = mockJmap({
      'Email/set': () => ({ accountId: 'a1', updated: { 'email-1': null } }),
    });
    const writer = new JmapTargetWriter(CONFIG as never);
    await writer.updateKeywords('mb-inbox', 'email-1', { add: ['$seen', '$forwarded'], remove: ['$flagged'] });

    const set = calls.filter((c) => c.method === 'Email/set');
    expect(set).toHaveLength(1);
    expect(set[0]!.args).toEqual({
      accountId: 'a1',
      update: { 'email-1': { 'keywords/$seen': true, 'keywords/$forwarded': true, 'keywords/$flagged': null } },
    });
    // Never the whole set: a `keywords` value would replace the person's own.
    expect(Object.keys((set[0]!.args.update as Record<string, object>)['email-1']!)).not.toContain('keywords');
  });

  it('sends nothing for a change with nothing in it', async () => {
    const calls = mockJmap({});
    const writer = new JmapTargetWriter(CONFIG as never);
    await writer.updateKeywords('mb-inbox', 'email-1', { add: [], remove: [] });
    expect(calls).toEqual([]);
  });

  it('throws when the server refuses the change, so the copy and its record stay as they were', async () => {
    mockJmap({
      'Email/set': () => ({ accountId: 'a1', notUpdated: { 'email-1': { type: 'tooManyKeywords' } } }),
    });
    const writer = new JmapTargetWriter(CONFIG as never);
    await expect(writer.updateKeywords('mb-inbox', 'email-1', { add: ['$seen'], remove: [] })).rejects.toThrow(
      /refused to change the keywords of email-1: tooManyKeywords/,
    );
  });

  it('answers that the copy is out of reach when its owner threw it away for good (0092 T29)', async () => {
    mockJmap({
      'Email/set': () => ({ accountId: 'a1', notUpdated: { 'email-1': { type: 'notFound' } } }),
    });
    const writer = new JmapTargetWriter(CONFIG as never);
    expect(await writer.updateKeywords('mb-inbox', 'email-1', { add: ['$seen'], remove: [] })).toEqual({ outOfReach: true });
  });

  it('throws when the server does not confirm the change', async () => {
    mockJmap({ 'Email/set': () => ({ accountId: 'a1' }) });
    const writer = new JmapTargetWriter(CONFIG as never);
    await expect(writer.updateKeywords('mb-inbox', 'email-1', { add: ['$seen'], remove: [] })).rejects.toThrow(
      /did not confirm/,
    );
  });
});
