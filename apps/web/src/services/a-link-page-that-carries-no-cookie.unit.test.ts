// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LINK PAGE CARRIES NO COOKIE (workplan 0158 T2).
 *
 * The sign-in is a cookie now, and a request to the same origin carries
 * cookies unless told otherwise. A link page's client promises to attach
 * nothing (`link-client.ts`): the person opening a link has no session, and
 * an owner testing their own link in a signed-in browser must not send their
 * sign-in with it. XMLHttpRequest, axios's default in a browser, cannot be
 * told; axios's `fetch` adapter can, and sends `credentials: 'omit'` for
 * `withCredentials: false`. This reads what the request actually carried.
 *
 * The URLs are whole on purpose. axios builds a `Request` before it calls
 * `fetch`, and the test's `Request` (Node's) cannot resolve `/api/...` against
 * a page the way a browser's does; a whole URL passes the base by, and what
 * is under test, the credentials mode, does not depend on it.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { linkClient } from './link-client.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a link page carries no cookie', () => {
  it("sends every request with credentials: 'omit' and no Authorization header", async () => {
    const seen: Array<{ credentials?: string; authorization: string | null }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const asRequest = typeof input === 'object' && 'credentials' in input ? input : undefined;
        seen.push({
          credentials: init?.credentials ?? asRequest?.credentials,
          authorization: asRequest?.headers.get('authorization') ?? null,
        });
        return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
      }),
    );

    await linkClient.get('https://app.example.test/api/grant/a-link-for-the-test');
    await linkClient.post('https://app.example.test/api/view/another-link/report', {});

    expect(seen).toEqual([
      { credentials: 'omit', authorization: null },
      { credentials: 'omit', authorization: null },
    ]);
  });
});
