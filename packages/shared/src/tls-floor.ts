// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TLS 1.3 TO THE NAMED PROVIDERS, WHERE `fetch` CONNECTS (workplan 0185 T2;
 * ADR-0037 decision 5, its first half).
 *
 * Which hosts, and why, is `tls-floor-hosts.ts`. This is where the floor is
 * set for HTTP: a connector that opens a socket to a named provider's host
 * with `minVersion: 'TLSv1.3'` and every other socket as Node would, and
 * turns OpenSSL's refusal of an older server into ours
 * (`TlsOlderThanWeAccept`), which says nothing was sent.
 *
 * THE FLOOR RIDES THE REQUEST, as the reachable-host rule does, and for the
 * same reason (`reachable-host.ts`, NOT A GLOBAL DISPATCHER): the processes
 * call their own services by compose name, and those keep Node's own client,
 * unchanged. So:
 *
 * - `flooredFetch` is Node's own `fetch` for every host but a named
 *   provider's, and for those hands Node's `fetch` the floor's dispatcher.
 *   Every client of Microsoft, Google and Dropbox calls it instead of `fetch`
 *   (`scripts/a-client-that-reaches-a-tenant-host.unit.test.ts` holds that).
 * - `tenantFetch` is `flooredFetch` while its rule is off, and with the rule
 *   on its dispatcher is built on `flooredConnector` too, so a provider's host
 *   reached through it (Google's CalDAV, Graph through `http-rate-limit.ts`)
 *   keeps the floor.
 * - The connector decides per socket, by the host the socket is for: a
 *   redirect from a provider's host to a customer's keeps that customer at
 *   TLS 1.2, and one to another provider's host is held at 1.3.
 *
 * NOTHING HERE NAMES A KEY-EXCHANGE GROUP OR A CIPHER: a floor names neither,
 * and the hybrid post-quantum exchange OpenSSL offers by default stays the one
 * it offers (workplan 0185 T1).
 *
 * UNDICI BY ITS OWN PATHS, not its index, which would install its own Agent as
 * the process's global dispatcher (the imports of `reachable-host.ts` say
 * why, and why the wrapper). NOT IN THE PACKAGE'S INDEX either: Node code
 * imports it as `@openmig/shared/tls-floor`.
 */

import type { Dispatcher, buildConnector as UndiciBuildConnector } from 'undici';
import Agent from 'undici/lib/dispatcher/agent.js';
import buildConnector from 'undici/lib/core/connect.js';
import Dispatcher1Wrapper from 'undici/lib/dispatcher/dispatcher1-wrapper.js';
import { NAMED_PROVIDER_TLS_FLOOR, namedProviderOf, tlsBelowTheFloor, tlsOlderThanWeAcceptIn } from './tls-floor-hosts.ts';

/** What undici calls to open a socket, and calls back with it. */
export type Connector = ReturnType<typeof UndiciBuildConnector>;

/** TLS options every socket of a connector gets: none in a process, a lookup in a test. */
export type ConnectOptions = NonNullable<Parameters<typeof UndiciBuildConnector>[0]>;

/**
 * A connector that holds a named provider's host to TLS 1.3 and opens every
 * other socket at Node's default floor.
 *
 * `wrap` puts a connector of the caller's around each of the two, after the
 * choice is made on the host as the request named it: the reachable-host
 * rule's `checkedConnector`, which then replaces the host with the address it
 * checked. `tls` goes to both.
 */
export function flooredConnector(
  options: { readonly tls?: ConnectOptions; readonly wrap?: (connect: Connector) => Connector } = {},
): Connector {
  const wrap = options.wrap ?? ((connect: Connector) => connect);
  const atTheDefault = wrap(buildConnector({ ...options.tls }));
  const atTheFloor = wrap(buildConnector({ ...options.tls, minVersion: NAMED_PROVIDER_TLS_FLOOR }));
  return ((connectOptions, callback) => {
    const host = connectOptions.hostname;
    if (namedProviderOf(host) === undefined) {
      atTheDefault(connectOptions, callback);
      return;
    }
    atTheFloor(connectOptions, (...args) => {
      const [error] = args;
      const refusal = error === null ? undefined : tlsBelowTheFloor(host, error);
      if (refusal !== undefined) callback(refusal, null);
      else callback(...args);
    });
  }) as Connector;
}

/**
 * A dispatcher on `flooredConnector`. `tls` is a test's: a lookup that sends
 * a provider's name to a server on its own machine.
 */
export function tlsFloorDispatcher(tls?: ConnectOptions): Dispatcher {
  // Wrapped for a Node whose own `fetch` speaks undici's first handler API
  // (24 and before); Node 26's passes through it (`reachable-host.ts`).
  return new Dispatcher1Wrapper(new Agent({ connect: flooredConnector(tls === undefined ? {} : { tls }) }));
}

/** The host a request names, or `undefined` when it names none we can read. */
function hostOf(input: string | URL | Request): string | undefined {
  try {
    const url = typeof input === 'string' ? new URL(input) : input instanceof URL ? input : new URL(input.url);
    return url.hostname;
  } catch {
    return undefined;
  }
}

/**
 * `fetch` that hands a named provider's requests to `dispatcher()`, and every
 * other request to Node's own `fetch` as it is. A refusal of ours comes back
 * as itself rather than as `fetch failed`, the `TypeError` fetch wraps every
 * connection error in: its sentence is what the person is shown.
 */
export function flooredFetchThrough(
  dispatcher: () => Dispatcher,
): (input: string | URL | Request, init?: RequestInit) => Promise<Response> {
  return async (input, init) => {
    const host = hostOf(input);
    if (host === undefined || namedProviderOf(host) === undefined) return fetch(input, init);
    try {
      return await fetch(input, { ...init, dispatcher: dispatcher() } as RequestInit);
    } catch (error) {
      throw tlsOlderThanWeAcceptIn(error) ?? error;
    }
  };
}

let theFloor: Dispatcher | undefined;

/**
 * `fetch`, for a request that may reach Microsoft, Google or Dropbox: held to
 * TLS 1.3 there, and Node's own `fetch` everywhere else. One dispatcher for
 * the process, made on first use.
 */
export const flooredFetch = flooredFetchThrough(() => (theFloor ??= tlsFloorDispatcher()));
