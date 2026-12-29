// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A RELOAD ASKS THE SERVER WHO IS SIGNED IN (workplan 0189 T18, F31; the
 * owner, 2026-12-29: keep less).
 *
 * The browser's storage named the person, so a page opened again knew them
 * before it had asked anybody. It keeps a mark now, that somebody signed in,
 * and who that is comes from `GET /api/me`. This holds what is on the screen
 * between the two, through the real route table, clients and store:
 *
 *  - while the answer is out: neither the page, nor the sign-in page, nor a
 *    guide's public look, and nothing else is asked;
 *  - then the page, for the person the server names, with their role;
 *  - a sign-in that ended meanwhile goes to the sign-in page, which says so, and
 *    the page is kept for whoever signs in next in that tab;
 *  - an answer that cannot be read is said, with a way to ask again and a way
 *    out, and signs nobody out;
 *  - somebody else's sign-in, or a sign-out, while the answer was out: the page
 *    is never the first one's;
 *  - and nothing is asked where no mark is kept, nor on a page anybody may open.
 */
import type { ReactNode } from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { edition, leaveMock } = vi.hoisted(() => ({ edition: { selfhost: false }, leaveMock: vi.fn() }));
vi.mock('./services/edition.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./services/edition.ts')>()),
  isSelfHost: () => edition.selfhost,
}));
vi.mock('./services/oidc.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./services/oidc.ts')>()),
  leaveForIssuer: leaveMock,
}));
// Not this file's subject: the build stamp asks the server what it runs, and the layout reads for its menu.
vi.mock('./components/BuildStamp.tsx', () => ({ default: () => null }));
vi.mock('./components/AcceptanceGate.tsx', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('./components/Layout.tsx', async () => {
  const { Outlet } = await import('react-router');
  return { default: () => <Outlet /> };
});
const Page: React.FC<{ name: string }> = ({ name }) => {
  const { user, tenantId } = useAuthStore();
  return <div>{`page:${name} at:${useLocation().pathname} for:${user?.email} as:${user?.role} in:${tenantId}`}</div>;
};
vi.mock('./pages/Mappings.tsx', () => ({ default: () => <Page name="migrations" /> }));
vi.mock('./pages/Invitations.tsx', () => ({ default: () => <Page name="invitations" /> }));
vi.mock('./pages/AccessRequests.tsx', () => ({ default: () => <Page name="queue" /> }));
vi.mock('./pages/Docs.tsx', () => ({ default: () => <Page name="guide" /> }));
vi.mock('./pages/PublicDocs.tsx', () => ({ default: () => <div>page:public-guide</div> }));
vi.mock('./pages/Login.tsx', () => ({ default: () => <div>page:sign-in</div> }));
vi.mock('./pages/RequestAccess.tsx', () => ({ default: () => <div>page:request</div> }));
vi.mock('./pages/Confirm.tsx', () => ({ default: () => <div>page:confirm</div> }));

import AppRoutes from './AppRoutes.tsx';
import apiClient, { signInClient } from './services/api.ts';
import { pageToReturnTo, signInHasEnded } from './services/sign-in-ended.ts';
import { STRINGS } from './i18n/strings.ts';
import { LocaleProvider } from './i18n/index.tsx';
import { useAuthStore } from './stores/auth-store.ts';
import { KEPT_SIGN_IN } from './stores/last-signed-in.ts';

type Locale = 'en' | 'nl';
const ANNA = { userId: 'sub-anna', email: 'anna@example.org', tenantId: 't-1', role: 'admin', tenants: [{ tenantId: 't-1', role: 'admin' }] };
const DAAN = { ...ANNA, userId: 'sub-daan', email: 'daan@example.org', role: 'owner' };
const HERS = 'page:migrations at:/mappings for:anna@example.org as:admin in:t-1';

/** What was asked, in order, and what `GET /me` answers: each question waits for `answer`. */
let asked: string[];
let waiting: Array<(answer: { status: number; data?: unknown } | 'nothing') => void>;
const adapter = async (config: InternalAxiosRequestConfig) => {
  asked.push(`${(config.method ?? 'get').toUpperCase()} ${config.url}`);
  const answer = await new Promise<{ status: number; data?: unknown } | 'nothing'>((resolve) => waiting.push(resolve));
  if (answer === 'nothing') throw new AxiosError('Network Error', 'ERR_NETWORK', config);
  const response = { data: {}, ...answer, statusText: '', headers: {}, config };
  if (answer.status >= 400) throw new AxiosError('refused', 'ERR_BAD_REQUEST', config, {}, response as never);
  return response as never;
};
/** Answer the question that waits longest. */
async function answer(what: { status: number; data?: unknown } | 'nothing'): Promise<void> {
  await waitFor(() => expect(waiting.length, 'nothing was asked').toBeGreaterThan(0));
  await act(async () => {
    waiting.shift()!(what);
    await Promise.resolve();
  });
}

/** What a sign-in leaves in the storage, and then a page that knows no more than that. */
async function signedInAndLoadedAgain(): Promise<void> {
  const { login } = useAuthStore.getState();
  login({ id: ANNA.userId, email: ANNA.email, name: 'anna', role: ANNA.role }, ANNA.tenantId, false, 1);
  await loadedAgain();
}
async function loadedAgain(): Promise<void> {
  const kept = localStorage.getItem(KEPT_SIGN_IN)!;
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  localStorage.setItem(KEPT_SIGN_IN, kept);
  await useAuthStore.persist.rehydrate();
}

function open(path: string, locale: Locale = 'en') {
  localStorage.setItem('ownpace.locale', locale);
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}
const anyPage = () => screen.queryByText(/^page:/);

beforeEach(() => {
  edition.selfhost = false;
  leaveMock.mockReset();
  localStorage.clear();
  sessionStorage.clear();
  useAuthStore.getState().logout();
  asked = [];
  waiting = [];
  for (const client of [apiClient, signInClient] as AxiosInstance[]) client.defaults.adapter = adapter;
  // Where jsdom would say that it cannot navigate, which is the browser's part.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  useAuthStore.getState().logout();
  localStorage.clear();
  sessionStorage.clear();
});

describe('a page opened again by somebody who is signed in', () => {
  it.each(['en', 'nl'] as const)('shows no page and no sign-in page until the server said who, in %s', async (locale) => {
    await signedInAndLoadedAgain();
    open('/mappings', locale);
    expect(await screen.findByRole('status')).toHaveTextContent(STRINGS[locale]['acceptance.checking']);
    expect(anyPage(), 'a page before anybody knew whose').toBeNull();
    expect(asked).toEqual(['GET /me']);

    await answer({ status: 200, data: ANNA });
    expect(await screen.findByText(HERS)).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    expect(asked, 'asked who is signed in once').toEqual(['GET /me']);
  });

  it.each([
    ['a guide, which has a public look', '/docs/google', 'guide'],
    ['the invitation’s page, outside the layout', '/invitations', 'invitations'],
  ])('%s, too', async (_what, path, name) => {
    await signedInAndLoadedAgain();
    open(path);
    await screen.findByRole('status');
    expect(anyPage()).toBeNull();
    await answer({ status: 200, data: ANNA });
    expect(await screen.findByText(new RegExp(`^page:${name} .*for:anna@example.org`))).toBeInTheDocument();
  });

  it('lands an operator in no organisation on the queue, as the server says they are one', async () => {
    await signedInAndLoadedAgain();
    open('/');
    await answer({ status: 200, data: { userId: 'op', email: 'op@example.org', operator: true, tenants: [] } });
    expect(await screen.findByText('page:queue at:/access-requests for:op@example.org as: in:')).toBeInTheDocument();
  });

  it('leaves the mark as it is, so that no other tab is told of a sign-in', async () => {
    await signedInAndLoadedAgain();
    const before = localStorage.getItem(KEPT_SIGN_IN);
    open('/mappings');
    await answer({ status: 200, data: ANNA });
    await screen.findByText(HERS);
    expect(localStorage.getItem(KEPT_SIGN_IN)).toBe(before);
  });
});

describe('a sign-in that ended before the page was opened again', () => {
  it('goes to the sign-in page, which says that it ended, and the page is kept for whoever signs in next', async () => {
    await signedInAndLoadedAgain();
    window.history.replaceState(null, '', '/connections?side=target');
    open('/mappings');
    await answer({ status: 401, data: { error: 'not_signed_in', message: 'You are not signed in.' } });
    expect(await screen.findByText('page:sign-in')).toBeInTheDocument();
    expect(signInHasEnded()).toBe(true);
    expect(useAuthStore.getState()).toMatchObject({ signIn: null, isAuthenticated: false, user: null });
    expect(pageToReturnTo('whoever')).toBe('/connections?side=target');
  });

  it('says so on the page a sign-in lands on by itself too', async () => {
    await signedInAndLoadedAgain();
    window.history.replaceState(null, '', '/login');
    open('/mappings');
    await answer({ status: 401 });
    await screen.findByText('page:sign-in');
    expect(signInHasEnded()).toBe(true);
    expect(pageToReturnTo('whoever')).toBeNull();
  });
});

describe('an answer that cannot be read', () => {
  it.each(['en', 'nl'] as const)('is said, signs nobody out, and is asked again at a press, in %s', async (locale) => {
    await signedInAndLoadedAgain();
    open('/mappings', locale);
    await answer('nothing');
    expect(await screen.findByRole('alert')).toHaveTextContent(STRINGS[locale]['acceptance.readFailed']);
    expect(anyPage()).toBeNull();
    expect(signInHasEnded()).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: STRINGS[locale]['acceptance.retry'] }));
    expect(await screen.findByRole('status')).toBeInTheDocument();
    await answer({ status: 200, data: ANNA });
    expect(await screen.findByText(HERS)).toBeInTheDocument();
  });

  it('and has the way out', async () => {
    await signedInAndLoadedAgain();
    open('/mappings');
    await answer({ status: 500 });
    await userEvent.click(await screen.findByRole('button', { name: STRINGS.en['nav.signOut'] }));
    expect(leaveMock.mock.calls).toEqual([['/api/session/end']]);
    expect(useAuthStore.getState().signIn).toBeNull();
    expect(signInHasEnded(), 'signed out on purpose').toBe(false);
  });
});

describe('while the answer was out', () => {
  it('somebody else signed in in another tab: the server is asked again, and the page is theirs', async () => {
    await signedInAndLoadedAgain();
    open('/mappings');
    await waitFor(() => expect(waiting).toHaveLength(1));
    localStorage.setItem(KEPT_SIGN_IN, JSON.stringify({ state: { signIn: 'another-tabs' }, version: 2 }));
    await answer({ status: 200, data: ANNA });
    expect(anyPage(), 'a page of somebody who is not signed in any more').toBeNull();
    await answer({ status: 200, data: DAAN });
    expect(await screen.findByText(/for:daan@example.org as:owner/)).toBeInTheDocument();
    expect(useAuthStore.getState().signIn).toBe('another-tabs');
  });

  it('she signed out in another tab: this one is signed out too', async () => {
    await signedInAndLoadedAgain();
    open('/mappings');
    await waitFor(() => expect(waiting).toHaveLength(1));
    localStorage.setItem(KEPT_SIGN_IN, JSON.stringify({ state: { signIn: null }, version: 2 }));
    await answer({ status: 200, data: ANNA });
    expect(await screen.findByText('page:sign-in')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(KEPT_SIGN_IN)!)).toMatchObject({ state: { signIn: null } });
  });
});

describe('nothing is asked', () => {
  it('where nobody signed in: the sign-in page at once, and a guide in its public look', () => {
    open('/mappings');
    expect(screen.getByText('page:sign-in')).toBeInTheDocument();
    cleanup();
    open('/docs/google');
    expect(screen.getByText('page:public-guide')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('on a page anybody may open', async () => {
    await signedInAndLoadedAgain();
    open('/request-access');
    expect(screen.getByText('page:request')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('on the appliance, which has no accounts', async () => {
    edition.selfhost = true;
    await signedInAndLoadedAgain();
    open('/confirm');
    expect(screen.getByText('page:confirm')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });
});
