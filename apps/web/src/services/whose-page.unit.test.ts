// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * EVERY REQUEST OF A SIGNED-IN PAGE SAYS WHOSE PAGE IT IS (workplan 0099,
 * 2026-12-24), by the four clients the pages read with, and each passes on the
 * API's refusal of somebody else's page. The calls that start, read and end a
 * sign-in say nothing: they are about whoever signs in. Nor does a link's.
 *
 * And `last-signed-in.ts` reads what the store writes: the mark of the last
 * sign-in in any tab, nobody, or not known, which is neither.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { SIGNED_IN_AS_HEADER } from '@openmig/shared';
import { useAuthStore } from '../stores/auth-store.ts';
import { KEPT_SIGN_IN, lastSignedIn } from '../stores/last-signed-in.ts';
import { onSomebodyElse } from './whose-page.ts';

/** What was asked, and as whose page. */
const asked: Array<{ readonly url: string | undefined; readonly page: unknown }> = [];
let refusal: { status: number; error: string } | null = null;
const adapter = async (config: InternalAxiosRequestConfig) => {
  asked.push({ url: config.url, page: config.headers.get(SIGNED_IN_AS_HEADER) ?? undefined });
  const response = { status: 200, statusText: '', headers: {}, config, data: { mappings: [] } as unknown };
  if (refusal) {
    const { status, error } = refusal;
    throw new AxiosError('refused', undefined, config, null, { ...response, status, data: { error, message: 'No.' } });
  }
  return response;
};
// `axios.create` takes the adapter that stands when a client's module is first read.
axios.defaults.adapter = adapter;
const { default: apiClient, signInClient } = await import('./api.ts');
const { fetchAttention } = await import('./operating-service.ts');
const { fetchAddressChanges } = await import('./address-change-service.ts');
const { fetchWhoWritesOverview } = await import('./correspondent-service.ts');
const { linkClient } = await import('./link-client.ts');

const MARIEKE = { id: 'sub-marieke', email: 'marieke@example.org', name: 'marieke', role: 'owner' };
const signIn = (): void => useAuthStore.getState().login(MARIEKE, 'tenant', false, 1);

/** The clients a signed-in page reads with, each by a call of its own. */
const SIGNED_IN: ReadonlyArray<readonly [string, () => Promise<unknown>]> = [
  ['api.ts', () => apiClient.get('/anything')],
  ['operating-service.ts', () => fetchAttention()],
  ['address-change-service.ts', () => fetchAddressChanges()],
  ['correspondent-service.ts', () => fetchWhoWritesOverview()],
];

beforeEach(() => {
  asked.length = 0;
  refusal = null;
  localStorage.clear();
  signIn();
});
afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.getState().logout();
});

describe.each(SIGNED_IN)('the client of %s', (_name, call) => {
  it('says whose page asks, and nobody’s where nobody signed in', async () => {
    await call().catch(() => undefined);
    useAuthStore.getState().logout();
    await call().catch(() => undefined);
    expect(asked.map(({ page }) => page)).toEqual([MARIEKE.id, undefined]);
  });

  it('passes on that the page is somebody else’s, and the refusal still reaches whoever asked', async () => {
    const told = vi.fn();
    const stop = onSomebodyElse(told);
    refusal = { status: 409, error: 'somebody_else_signed_in' };
    await expect(call()).rejects.toMatchObject({ response: { status: 409, data: { error: 'somebody_else_signed_in' } } });
    expect(told).toHaveBeenCalledTimes(1);

    for (const other of [{ status: 409, error: 'conditions_not_accepted' }, { status: 400, error: 'somebody_else_signed_in' }]) {
      refusal = other;
      await expect(call()).rejects.toMatchObject({ response: other.status === 409 ? { status: 409 } : { status: 400 } });
    }
    expect(told, 'told of another refusal').toHaveBeenCalledTimes(1);

    stop();
    refusal = { status: 409, error: 'somebody_else_signed_in' };
    await expect(call()).rejects.toBeInstanceOf(AxiosError);
    expect(told, 'told after it stopped listening').toHaveBeenCalledTimes(1);
  });
});

it('the calls about a sign-in, and a link’s, say nothing of whose page it is', async () => {
  await signInClient.get('/me');
  await linkClient.get('/grant/a-link', { adapter });
  expect(asked).toEqual([
    { url: '/me', page: undefined },
    { url: '/grant/a-link', page: undefined },
  ]);
});

describe('the last sign-in in this browser', () => {
  it('is the mark the store wrote, and nobody once they signed out', () => {
    expect(lastSignedIn()).toBe(useAuthStore.getState().signIn);
    expect(lastSignedIn()).toMatch(/^[0-9a-f]{32}$/);
    useAuthStore.getState().logout();
    expect(lastSignedIn()).toBeNull();
    localStorage.clear();
    expect(lastSignedIn()).toBeNull();
  });

  it('is not known where it cannot be read, which is not nobody', () => {
    localStorage.setItem(KEPT_SIGN_IN, 'not json');
    expect(lastSignedIn()).toBeUndefined();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused');
    });
    expect(lastSignedIn()).toBeUndefined();
  });

  it('is a mark of no sign-in where a tab on an older version wrote the record, so it is asked about', () => {
    for (const kept of ['{"state":{"user":{"id":"sub","email":"m@example.org"}},"version":1}', '{"state":{"user":null}}', '{}', '{"state":{"signIn":7}}']) {
      localStorage.setItem(KEPT_SIGN_IN, kept);
      expect(lastSignedIn(), kept).toBe('');
    }
  });
});
