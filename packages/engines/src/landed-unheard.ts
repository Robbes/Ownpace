// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A WRITE THAT LANDED, AND WHOSE ANSWER NOBODY HEARD (workplan 0149 T8, 2026-12-31).
 *
 * What stands in front of a server stops waiting after a minute and answers 504, and the server goes on and stores
 * the object. Nextcloud takes that long to put a large file together from its pieces. Or a connection breaks right
 * before the answer. Asked again, the server refuses, because something is in its place, and nothing in a refusal says whose
 * that is (T1). So our own copy went on record as one that the person had already: what changed in it later at the
 * source never came over, and nobody could have it removed here.
 *
 * T1 stands: a refusal is no proof. But a write with a try that nobody heard of (`saysNeither`, or a request that threw)
 * first asks what is there. Only an object that is what we sent counts as sent, by a proof of each writer's own: of a
 * file, its size and the date we gave it; of an event or a card, its text. Without one, everything is as it was.
 */

import type { DavRetryOptions } from './dav-retry.ts';
import { readVersion } from './dav-target-version.ts';

/** What this needs of a writer's client. Each of the three writers has a type of its own for it. */
interface Reads {
  request(options: { method: string; url: string; headers: Record<string, string> }): Promise<{ status: number; headers: Record<string, string>; body: unknown }>;
}

/** The tries of one write, and whether one of them ended without a clear answer. */
export interface Tries {
  unheard: boolean;
}

export const noneYet = (): Tries => ({ unheard: false });

/** For `requestWithDavRetry`: remember it. */
export const heardBy = (tries?: Tries): DavRetryOptions => (tries ? { unheard: () => void (tries.unheard = true) } : {});

/** The answer to a write, or what it left there when none of its answers was clear. */
export async function orWhatLanded<R extends { readonly status: number }, L extends object>(
  answer: Promise<R>,
  tries: Tries,
  landed: () => Promise<L | undefined>,
): Promise<R | L> {
  try {
    const heard = await answer;
    if (!tries.unheard || heard.status === 201 || heard.status === 204) return heard;
    return (await landed()) ?? heard;
  } catch (err) {
    const there = tries.unheard ? await landed() : undefined;
    if (there) return there;
    throw err;
  }
}

/**
 * The event or the card at an address, when it is word for word what we sent. A server that writes an object anew in
 * words of its own proves nothing by it, and neither does one that cannot answer.
 */
export async function theTextAt(
  httpClient: Reads,
  url: string,
  { username, password }: { readonly username: string; readonly password: string },
  path: string,
  sent: string,
): Promise<{ path: string; etag?: string } | undefined> {
  const plain = (text: string): string => text.replace(/\r\n/g, '\n').trimEnd();
  try {
    const there = await httpClient.request({ method: 'GET', url, headers: { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}` } });
    if (there.status !== 200 || typeof there.body !== 'string' || plain(there.body) !== plain(sent)) return undefined;
    const version = readVersion(there);
    return { path, ...(version !== undefined ? { etag: version } : {}) };
  } catch {
    return undefined;
  }
}
