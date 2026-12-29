// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A SIGN-OUT FORGETS WHAT WAS TYPED IN *START A MIGRATION* (workplan 0189 T18,
 * F31; the owner, 2026-12-29: *"forget the Start a migration answers at sign
 * out"*).
 *
 * The flow keeps its answers in the tab, so that a reload and the phone's Back
 * lose nothing (T13). Among them are a new person's name and the addresses of
 * accounts, and they stood there after somebody had signed out, for whoever
 * used the tab next. What this holds, over the real store and storage:
 *
 *  - *Sign out* takes them away;
 *  - a sign-in that ends by itself does not: they come back to the page, and to
 *    what they had typed;
 *  - nor does signing in again where somebody else had signed in since, which
 *    brings them back too.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { leaveMock } = vi.hoisted(() => ({ leaveMock: vi.fn() }));
vi.mock('../services/oidc.ts', () => ({ leaveForIssuer: leaveMock }));

import { onUnauthorized } from '../services/api.ts';
import { readKept, useKept } from '../pages/start-kept.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { useSignInAgain, useSignOut } from './SignOut.tsx';

const FLOW = 'the-flow';
const TYPED = { 'target:soverin': { username: 'anna@example.org' } };

beforeEach(() => {
  leaveMock.mockReset();
  sessionStorage.clear();
  localStorage.clear();
  useAuthStore.getState().login({ id: 'sub-anna', email: 'anna@example.org', name: 'anna', role: 'owner' }, 't-1', false, 1);
  // As the flow itself keeps them.
  renderHook(() => useKept(FLOW, null)('accounts.typed', TYPED));
  expect(readKept(FLOW), 'the case itself').toEqual({ 'accounts.typed': TYPED });
  // Where jsdom would say that it cannot navigate, which is the browser's part.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.getState().logout();
  sessionStorage.clear();
});

describe('what was typed in Start a migration', () => {
  it('is gone once somebody signs out', () => {
    const { result } = renderHook(() => useSignOut());
    act(() => result.current());
    expect(leaveMock).toHaveBeenCalledTimes(1);
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain('anna@example.org');
    expect(readKept(FLOW)).toBeNull();
  });

  it('is there still when the sign-in ended by itself, for when they are back', () => {
    act(() => onUnauthorized());
    expect(useAuthStore.getState().user).toBeNull();
    expect(readKept(FLOW)).toEqual({ 'accounts.typed': TYPED });
  });

  it('and when they sign in again in place of somebody else', () => {
    const { result } = renderHook(() => useSignInAgain());
    act(() => result.current());
    expect(leaveMock).toHaveBeenCalledTimes(1);
    expect(readKept(FLOW)).toEqual({ 'accounts.typed': TYPED });
  });
});
