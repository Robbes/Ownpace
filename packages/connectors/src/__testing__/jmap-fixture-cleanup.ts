// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TEST FIXTURES DESTROYED ON A JMAP SERVER, BY ID, NEVER THROUGH `removeItem`,
 * and the server asked for itself, past our writers.
 *
 * Since workplan 0149 T3 a target removes nothing without the version it
 * recorded when it wrote the item: removal fails closed (the owner's D1). An
 * integration suite that clears out what an earlier test, or an earlier run,
 * left behind has no such version, because it only listed what is there, and
 * the product is right to refuse it. A suite's own fixtures are not anybody's
 * data, so the cleanup asks the server itself, as a harness does, and the
 * product's removal path stays the only one, with its check.
 *
 * `askJmap` is that asking on its own (2026-12-24): what the server holds,
 * read without a helper that could be wrong the way our writer is, and an edit
 * made as somebody's own app would make it.
 *
 * Addressed exactly as the targets address the server: the account matched by
 * name before `primaryAccounts`, and `<base>/jmap` rather than the session's
 * `apiUrl`, which Stalwart advertises as an unroutable address.
 */

import { fetchWithRateLimitRetry } from '../http-rate-limit.ts';
import { loadJmapSession } from '../jmap-session.ts';

const CAPABILITY = {
  ContactCard: 'urn:ietf:params:jmap:contacts',
  FileNode: 'urn:ietf:params:jmap:filenode',
  Mailbox: 'urn:ietf:params:jmap:mail',
} as const;

/** The account asked, and the kind of thing asked about, which says the capability. */
export interface JmapFixtures {
  readonly baseUrl: string;
  readonly username: string;
  readonly password: string;
  readonly type: keyof typeof CAPABILITY;
}

/** One method, asked of the server itself. A refusal of the method throws; one of a single item is in the answer. */
export async function askJmap<T>(fixtures: JmapFixtures, method: string, args: Record<string, unknown>): Promise<T> {
  const capability = CAPABILITY[fixtures.type];
  const authorization = `Basic ${Buffer.from(`${fixtures.username}:${fixtures.password}`).toString('base64')}`;
  const session = (await loadJmapSession(`${fixtures.baseUrl}/.well-known/jmap`, authorization)) as {
    readonly accounts?: Record<string, { readonly name?: string; readonly email?: string }>;
    readonly primaryAccounts?: Record<string, string>;
  };
  const accountId =
    Object.entries(session.accounts ?? {}).find(
      ([, account]) => account.email === fixtures.username || account.name === fixtures.username,
    )?.[0] ?? session.primaryAccounts?.[capability];
  if (!accountId) throw new Error(`No JMAP account for ${fixtures.username} to ask ${method} of.`);

  const apiUrl = fixtures.baseUrl.endsWith('/') ? `${fixtures.baseUrl}jmap` : `${fixtures.baseUrl}/jmap`;
  // Waited out as the writers wait it out: every suite asks the same server, as the same account.
  const response = await fetchWithRateLimitRetry(apiUrl, {
    method: 'POST',
    headers: { Authorization: authorization, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      using: ['urn:ietf:params:jmap:core', capability],
      methodCalls: [[method, { accountId, ...args }, 'c1']],
    }),
  });
  if (!response.ok) throw new Error(`${method} failed: HTTP ${response.status}`);
  const [name, answer] = ((await response.json()) as { methodResponses: [[string, T]] }).methodResponses[0];
  if (name === 'error') throw new Error(`${method} was refused: ${JSON.stringify(answer)}`);
  return answer;
}

/** In the order given, a part at a time: a server takes only so many in one call. */
export async function destroyJmapFixtures(options: JmapFixtures & { readonly ids: readonly string[] }): Promise<void> {
  const { ids, ...fixtures } = options;
  for (let at = 0; at < ids.length; at += 200) {
    await askJmap(fixtures, `${fixtures.type}/set`, { destroy: ids.slice(at, at + 200) });
  }
}
