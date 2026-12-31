// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A JMAP SERVER THAT WILL NOT MAKE ONE FOLDER, AND ONE THAT IS IN TROUBLE
 * (2026-12-24; workplan 0055 T3 (e)).
 *
 * The pass leaves out what a destination refuses for itself and goes on, and
 * ends after three in a row that may be the destination (`wouldNotMakeIt`).
 * Over JMAP the server's own word for the first is `notCreated`: it took the
 * request, and says no to this one object. A request it answered with an error,
 * or with nothing, is the server.
 *
 * The IMAP writer's cases stand beside its other refusals
 * (`a-full-mailbox-that-said-only-command-failed`), and Cirrux Drive's in its
 * own test.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classifyFailure,
  isAboutOneFolder,
  loggableWords,
  resetLogLevel,
  setLogLevel,
  statedFailureCategoryOf,
} from '@openmig/shared';
import { JmapContactTarget } from './jmap-contact-target.ts';
import { JmapFileTarget } from './jmap-file-target.ts';
import { JmapTargetWriter } from './jmap-target.ts';

/** What the server answers a `/set`: its result, or an HTTP error with these words. */
let made: Record<string, unknown> | { readonly http: number; readonly words: string };
/** What the account holds already, for a writer that looks first. */
let holds: ReadonlyArray<Record<string, unknown>>;

beforeEach(() => {
  setLogLevel('error');
  holds = [];
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
    const say = (body: unknown, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    if (String(url).includes('/.well-known/jmap')) {
      return say({
        accounts: { a1: { name: 'sam@example.com' } },
        primaryAccounts: {
          'urn:ietf:params:jmap:mail': 'a1',
          'urn:ietf:params:jmap:contacts': 'a1',
          'urn:ietf:params:jmap:filenode': 'a1',
        },
        capabilities: { 'urn:ietf:params:jmap:core': {} },
        apiUrl: 'http://jmap.test/jmap/',
      });
    }
    const { methodCalls } = JSON.parse(String(init?.body)) as { methodCalls: Array<[string]> };
    const method = methodCalls[0]![0];
    if (!method.endsWith('/set')) return say({ methodResponses: [[method, { accountId: 'a1', list: holds }, 'c1']] });
    if ('http' in made) return say(String(made.words), Number(made.http));
    return say({ methodResponses: [[method, made, 'c1']] });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetLogLevel();
});

const config = { baseUrl: 'http://jmap.test', username: 'sam@example.com', password: 'pw' };
const WRITERS: ReadonlyArray<readonly [string, () => Promise<unknown>]> = [
  ['a mail folder', () => new JmapTargetWriter(config).ensureMailbox({ path: 'Tax returns', name: 'Tax returns', specialUse: 'normal' } as never)],
  ['an address book', () => new JmapContactTarget(config).ensureContactFolder({ path: '/books/x/', name: 'Tax returns' } as never)],
  ['a file folder', () => new JmapFileTarget(config).ensureDirectory({ path: 'Tax returns' } as never)],
];

async function refusalOf(write: () => Promise<unknown>): Promise<Error> {
  const failure: unknown = await write().then(
    () => undefined,
    (err: unknown) => err,
  );
  expect(failure, 'it was made').toBeInstanceOf(Error);
  return failure as Error;
}

describe.each(WRITERS)('%s the server will not make', (_what, write) => {
  it.each([
    [{ type: 'invalidProperties', properties: ['name'], description: 'The name Tax returns is too long.' }, 'target_refused'],
    [{ type: 'overQuota', description: 'There are too many of these.' }, 'target_full'],
  ] as const)('is an answer about that one: %o', async (refusal, category) => {
    made = { notCreated: { '0': refusal } };

    const failure = await refusalOf(write);

    expect(isAboutOneFolder(failure)).toBe(true);
    expect(classifyFailure(failure.message, 'target', statedFailureCategoryOf(failure))).toBe(category);
    expect(failure.message).toContain(refusal.description);
    expect(loggableWords(failure)).not.toMatch(/tax returns/i);
  });

  it.each([
    ['an error for the whole request', { http: 500, words: 'internal error' }],
    ['an answer that makes nothing and refuses nothing', { created: null }],
  ] as const)('is not, for %s: that may be the server', async (_which, answer) => {
    made = answer;

    const failure = await refusalOf(write);

    expect(isAboutOneFolder(failure)).toBe(false);
    expect(loggableWords(failure)).not.toMatch(/tax returns/i);
  });
});

describe('a file folder, where the account holds a file of that name', () => {
  it('is an answer about that one, with no name in the operator’s words', async () => {
    holds = [{ id: 'n1', parentId: null, name: 'Tax returns', nodeType: 'file', blobId: 'b1', size: 3 }];

    const failure = await refusalOf(WRITERS[2]![1]);

    expect(failure.message).toContain('a file has that name in the new account');
    expect(isAboutOneFolder(failure)).toBe(true);
    expect(loggableWords(failure)).not.toMatch(/tax returns/i);
  });
});
