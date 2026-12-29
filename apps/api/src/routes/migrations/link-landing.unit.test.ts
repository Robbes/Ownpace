// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE A LINK HOLDER LANDS AFTER THE PROVIDER (workplan 0189 T15, F24).
 *
 * A stored sign-in ends with a redirect to an address that can be asked
 * again. This holds which address, and that the redirect can only lead to
 * this deployment's own web address: one that could be pointed elsewhere
 * would lend the service's name to whatever page it led to.
 */

import { describe, it, expect } from 'vitest';
import type { Response } from 'express';
import { landOn, whereALinkHolderLands } from './link-landing.ts';
import { progressPageUrl } from './progress-page-url.ts';

const ENV = { WEB_URL: 'https://app.example' } as NodeJS.ProcessEnv;
const OWN = progressPageUrl('https://app.example', 'p.0189.a-secret-of-forty-three-characters-no-hyphen');
const BACK = 'https://app.example/grant/p.0189.the-link-they-came-through';

describe('where a stored sign-in lands', () => {
  it('on the person’s own page, when nothing is left to connect', () => {
    expect(whereALinkHolderLands({ progressUrl: OWN }, ENV)).toBe(OWN);
  });

  it('back on their link while accounts are left on it, whether or not a page was made', () => {
    expect(whereALinkHolderLands({ more: { left: 1, backUrl: BACK } }, ENV)).toBe(BACK);
    expect(whereALinkHolderLands({ progressUrl: OWN, more: { left: 2, backUrl: BACK } }, ENV)).toBe(BACK);
  });

  it('nowhere when no page could be made: the callback’s own page says what it always said', () => {
    expect(whereALinkHolderLands({}, ENV)).toBeNull();
    expect(whereALinkHolderLands({ progressUrl: null }, ENV)).toBeNull();
  });

  it('nowhere on a deployment that names no web address', () => {
    expect(whereALinkHolderLands({ progressUrl: OWN }, {} as NodeJS.ProcessEnv)).toBeNull();
    expect(whereALinkHolderLands({ progressUrl: OWN }, { WEB_URL: '' } as NodeJS.ProcessEnv)).toBeNull();
  });

  it('takes a web address with a path, and with a slash at its end', () => {
    const env = { WEB_URL: 'https://example.org/ownpace/' } as NodeJS.ProcessEnv;
    const own = progressPageUrl('https://example.org/ownpace', 'p.1.s');
    expect(whereALinkHolderLands({ progressUrl: own }, env)).toBe(own);
    // Beside the path, not under it.
    expect(whereALinkHolderLands({ more: { left: 1, backUrl: 'https://example.org/elsewhere/grant/x' } }, env)).toBeNull();
    expect(whereALinkHolderLands({ more: { left: 1, backUrl: 'https://example.org/ownpace-other/grant/x' } }, env)).toBeNull();
  });

  it.each([
    ['another host', 'https://evil.example/grant/x'],
    ['a host that only starts like ours', 'https://app.example.evil.example/grant/x'],
    ['our host as somebody’s user name', 'https://app.example@evil.example/grant/x'],
    ['another scheme on our host', 'http://app.example/grant/x'],
    ['another port', 'https://app.example:8443/grant/x'],
    ['a script', 'javascript:alert(1)'],
    ['a path with no host', '/grant/x'],
    ['nothing', ''],
  ])('never to %s: the callback’s own page is shown in its place', (_what, address) => {
    expect(whereALinkHolderLands({ more: { left: 1, backUrl: address } }, ENV)).toBeNull();
  });
});

describe('the redirect itself', () => {
  it('is a 303 to the address, with no body and never kept by a cache', () => {
    const sent: { status?: number; headers?: Record<string, string>; ended?: unknown[] } = {};
    const res = {
      status(code: number) {
        sent.status = code;
        return this;
      },
      set(headers: Record<string, string>) {
        sent.headers = headers;
        return this;
      },
      end(...body: unknown[]) {
        sent.ended = body;
      },
    } as unknown as Response;

    landOn(res, OWN);

    expect(sent.status).toBe(303);
    expect(sent.headers).toEqual({ Location: OWN, 'Cache-Control': 'no-store' });
    // The address holds a link's secret: no body says it a second time.
    expect(sent.ended).toEqual([]);
  });
});
