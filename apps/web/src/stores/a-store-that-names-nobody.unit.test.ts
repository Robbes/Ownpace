// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE BROWSER'S STORAGE NAMES NOBODY (workplan 0189 T18, F31; the owner,
 * 2026-12-29: keep less).
 *
 * The store wrote who was signed in to `localStorage`, with name, address and
 * role, and it stood there until somebody signed out. On a computer a family
 * shares that outlives the visit. What this holds, over the real store and the
 * real storage:
 *
 *  - after a sign-in, and after everything the store does later, the storage
 *    has one mark, drawn at random, and nothing of the person or the
 *    organisation;
 *  - the mark is another one at each sign-in, the same person's too, so it says
 *    nothing about who it was;
 *  - what an older version kept is gone once the new one has loaded, and nobody
 *    is signed out by that;
 *  - the tab's own storage names nobody either: a sign-in that ended there
 *    leaves no id behind, whichever version wrote it.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const ANNA = { id: 'sub-anna-1', email: 'anna.jansen@example.org', name: 'anna.jansen', role: 'owner' };
const TENANT = 'tenant-of-anna';
const KEY = 'auth-storage';
const ENDED = 'ownpace.signInEnded';

/** Everything the browser keeps for this site, keys and values. */
const everything = (): string => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);
/** What is kept of the person or the organisation, by its name; empty when nothing is. */
const named = (): string[] =>
  Object.entries({ ...ANNA, tenant: TENANT })
    .filter(([, value]) => everything().includes(value))
    .map(([what]) => what);
const kept = (): { state: Record<string, unknown>; version: number } =>
  JSON.parse(localStorage.getItem(KEY) ?? 'null') as { state: Record<string, unknown>; version: number };

/** The browser's bar, which this file is typed without. */
const bar = globalThis as unknown as { history: { replaceState(state: null, title: string, url: string): void } };

const load = async () => (await import('./auth-store.ts')).useAuthStore;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.resetModules();
});

describe('what the store keeps', () => {
  it('is one mark after a sign-in, and nothing that names a person or an organisation', async () => {
    const store = await load();
    store.getState().login(ANNA, TENANT, true, 2);
    expect(named()).toEqual([]);
    expect(Object.keys(kept().state)).toEqual(['signIn']);
    expect(kept().state.signIn).toMatch(/^[0-9a-f]{32}$/);
    // And the page itself knows her.
    expect(store.getState()).toMatchObject({ isAuthenticated: true, user: ANNA, tenantId: TENANT, operator: true, tenantCount: 2 });
  });

  it('stays that when where she belongs changes', async () => {
    const store = await load();
    store.getState().login(ANNA, '', false, 0);
    const before = kept();
    store.getState().belongsNow({ userId: ANNA.id, tenantId: TENANT, role: 'admin', operator: false, tenants: [{}] });
    expect(store.getState().tenantId).toBe(TENANT);
    expect(kept()).toEqual(before);
    expect(named()).toEqual([]);
  });

  it('is another mark at each sign-in, the same person’s too, and none once they signed out', async () => {
    const store = await load();
    store.getState().login(ANNA, TENANT);
    const first = kept().state.signIn;
    store.getState().login(ANNA, TENANT);
    expect(kept().state.signIn).not.toBe(first);
    store.getState().logout();
    expect(kept().state).toEqual({ signIn: null });
  });
});

describe('what an older version kept', () => {
  const older = (version: number) =>
    JSON.stringify({ state: { isAuthenticated: true, user: ANNA, tenantId: TENANT, operator: false, tenantCount: 1 }, version });

  it.each([0, 1])('of version %i is gone once this one has loaded, and the sign-in is not', async (version) => {
    localStorage.setItem(KEY, older(version));
    expect(named(), 'the case itself').toEqual(['id', 'email', 'name', 'role', 'tenant']);
    const store = await load();
    expect(named()).toEqual([]);
    expect(kept().state.signIn).toMatch(/^[0-9a-f]{32}$/);
    // Somebody is signed in, and who is the server's to say.
    expect(store.getState()).toMatchObject({ signIn: kept().state.signIn, isAuthenticated: false, user: null, tenantId: null });
  });

  it('of nobody stays nobody', async () => {
    localStorage.setItem(KEY, JSON.stringify({ state: { isAuthenticated: false, user: null, tenantId: null }, version: 1 }));
    const store = await load();
    expect(store.getState().signIn).toBeNull();
    expect(kept().state).toEqual({ signIn: null });
  });
});

describe('a sign-in that ended, in the tab’s own storage', () => {
  it('keeps the page for her alone, and does not say who she is', async () => {
    const ended = await import('../services/sign-in-ended.ts');
    bar.history.replaceState(null, '', '/connections');
    ended.keepThePage(ANNA.id);
    expect(sessionStorage.getItem(ENDED)).toContain('/connections');
    expect(named()).toEqual([]);
    // Written twice, it is not the same twice: nothing in it stands for her.
    const first = sessionStorage.getItem(ENDED);
    ended.keepThePage(ANNA.id);
    expect(sessionStorage.getItem(ENDED)).not.toBe(first);

    expect(ended.pageToReturnTo('sub-daan')).toBeNull();
    ended.keepThePage(ANNA.id);
    expect(ended.pageToReturnTo(ANNA.id)).toBe('/connections');
    bar.history.replaceState(null, '', '/');
  });

  it('loses the id an older version kept when this one loads, and still brings her back', async () => {
    sessionStorage.setItem(ENDED, JSON.stringify({ userId: ANNA.id, page: '/connections' }));
    const ended = await import('../services/sign-in-ended.ts');
    expect(named()).toEqual([]);
    expect(ended.signInHasEnded()).toBe(true);
    expect(ended.pageToReturnTo(ANNA.id)).toBe('/connections');
  });

  it.each([
    ['a page asked for while nobody was signed in', { userId: null, page: '/connections' }, 'aPageWasAskedFor'],
    ['somebody who belongs nowhere', { userId: ANNA.id, page: null, nowhere: true }, 'belongedNowhere'],
  ] as const)('and still says it of %s', async (_what, old, says) => {
    sessionStorage.setItem(ENDED, JSON.stringify(old));
    const ended = await import('../services/sign-in-ended.ts');
    expect(named()).toEqual([]);
    expect(ended[says]()).toBe(true);
    expect(ended.signInHasEnded()).toBe(false);
  });
});
