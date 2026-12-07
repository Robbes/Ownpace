// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE TLS VERSION A TEST USED (workplan 0185 T2; ADR-0037 decision 5: "the
 * negotiated version is surfaced in connection checks rather than logged and
 * lost").
 *
 * A Test reaches a provider, a customer's mail server, their calendars, their
 * files, a token endpoint, through clients that do not hand a socket back.
 * So the versions are read where every one of those clients writes:
 *
 * - **HTTP, by undici's diagnostics channels**, which Node's own `fetch` and
 *   the undici in our lockfile (the floor's and the reachable-host rule's
 *   dispatchers) both publish on. `undici:request:create` fires in the
 *   request's own async context, so it says which Test a request belongs to;
 *   `undici:client:sendHeaders` names the socket the request is written to,
 *   so a connection kept alive from an earlier Test is read too, and an
 *   HTTP/2 stream reads its session's socket.
 * - **A client that opens its own socket** (imapflow) calls `noteTlsVersion`
 *   once it is connected.
 *
 * Each Test is its own `AsyncLocalStorage` store, so two Tests at once are
 * kept apart, and a request outside any Test records nothing. The host is
 * the one the request named, never the address it went to: with the
 * reachable-host rule on, that address is the service's business.
 *
 * NOT IN THE PACKAGE'S INDEX: Node code imports it as
 * `@openmig/shared/tls-versions-seen`. Subscribing is its only effect on
 * import, and it records only inside `tlsVersionsSeenDuring`.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { subscribe } from 'node:diagnostics_channel';
import type { TlsVersionSeen } from './tls-floor-hosts.ts';

/** What one Test has seen: `host version` → the entry, in the order seen. */
type Seen = Map<string, TlsVersionSeen>;

const seeing = new AsyncLocalStorage<Seen>();

/** Which Test a request belongs to, from its creation, for when it is written. */
const ofTest = new WeakMap<object, Seen>();

/** The version a socket negotiated: `null` for one without TLS. */
function versionOf(socket: unknown): string | null {
  const getProtocol = (socket as { getProtocol?: unknown } | null | undefined)?.getProtocol;
  if (typeof getProtocol !== 'function') return null;
  const version: unknown = getProtocol.call(socket);
  return typeof version === 'string' ? version : null;
}

function record(seen: Seen, host: string, socket: unknown): void {
  const version = versionOf(socket);
  const key = `${host} ${version ?? ''}`;
  if (!seen.has(key)) seen.set(key, { host, version });
}

/** The host of undici's `request.origin` (`https://host:port`), brackets off an IPv6 address. */
function hostOfOrigin(origin: unknown): string | undefined {
  try {
    const hostname = new URL(String(origin)).hostname;
    return hostname.startsWith('[') ? hostname.slice(1, -1) : hostname;
  } catch {
    return undefined;
  }
}

subscribe('undici:request:create', (message) => {
  const seen = seeing.getStore();
  const request = (message as { request?: object }).request;
  if (seen !== undefined && request !== undefined) ofTest.set(request, seen);
});

subscribe('undici:client:sendHeaders', (message) => {
  const { request, socket } = message as { request?: { origin?: unknown }; socket?: unknown };
  const seen = request === undefined ? undefined : ofTest.get(request);
  const host = hostOfOrigin(request?.origin);
  if (seen !== undefined && host !== undefined) record(seen, host, socket);
});

/**
 * Note a connection a client opened itself, by the host it was asked for.
 * Outside a Test it records nothing.
 */
export function noteTlsVersion(host: string, socket: unknown): void {
  const seen = seeing.getStore();
  if (seen !== undefined) record(seen, host, socket);
}

/**
 * Start a Test's work, and read what its connections have used so far at any
 * moment: a probe that runs out of time answers what it had reached by then.
 */
export function watchTlsVersions<T>(run: () => Promise<T>): {
  readonly done: Promise<T>;
  readonly seen: () => readonly TlsVersionSeen[];
} {
  const seen: Seen = new Map();
  return { done: seeing.run(seen, run), seen: () => [...seen.values()] };
}

/**
 * Run a Test's work and answer, beside what it answered, each host its
 * connections reached and the TLS version they used, in the order first seen.
 */
export async function tlsVersionsSeenDuring<T>(
  run: () => Promise<T>,
): Promise<{ readonly result: T; readonly tls: readonly TlsVersionSeen[] }> {
  const watched = watchTlsVersions(run);
  const result = await watched.done;
  return { result, tls: watched.seen() };
}
