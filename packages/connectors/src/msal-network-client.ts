// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * MICROSOFT'S SIGN-IN LIBRARY, HELD TO TLS 1.3 (workplan 0185 T2; ADR-0037
 * decision 5).
 *
 * msal-node 7 reaches Microsoft (its token endpoint, its instance discovery)
 * through Node's own `fetch`, with no agent of ours anywhere; the
 * `customAgentOptions` its earlier versions read are gone. What it does take
 * is `system.networkClient`, an object with its two calls. This one makes
 * them as msal's own does (the headers as given, the body for a POST, the
 * answer's headers, JSON body and status) through `flooredFetch`, so a sign-in
 * is held to TLS 1.3 as every other request to Microsoft is, and refused in
 * our sentence when Microsoft ever answers below it.
 *
 * `MsalTokenProvider` hands it to both of msal's applications. Microsoft's
 * own errors keep reaching the caller as msal makes them: msal reads the
 * status and body this returns, exactly as it read its own client's.
 */

import type { INetworkModule, NetworkRequestOptions, NetworkResponse } from '@azure/msal-node';
import { flooredFetch } from '@openmig/shared/tls-floor';

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** msal's network calls, through `send`. A test hands its own; a process takes `flooredFetch`. */
export function msalNetworkClient(send: Fetch): INetworkModule {
  const request = async <T>(
    url: string,
    method: 'GET' | 'POST',
    options?: NetworkRequestOptions,
    timeout?: number,
  ): Promise<NetworkResponse<T>> => {
    const response = await send(url, {
      method,
      headers: { ...options?.headers },
      ...(method === 'POST' ? { body: options?.body ?? '' } : {}),
      ...(timeout ? { signal: AbortSignal.timeout(timeout) } : {}),
    });
    const headers: Record<string, string> = {};
    response.headers.forEach((value, name) => {
      headers[name] = value;
    });
    return { headers, body: (await response.json()) as T, status: response.status };
  };
  return {
    sendGetRequestAsync: <T>(url: string, options?: NetworkRequestOptions, timeout?: number) =>
      request<T>(url, 'GET', options, timeout),
    sendPostRequestAsync: <T>(url: string, options?: NetworkRequestOptions) => request<T>(url, 'POST', options),
  };
}

/** The one every msal application here is given. */
export const FLOORED_MSAL_NETWORK_CLIENT: INetworkModule = msalNetworkClient(flooredFetch);
