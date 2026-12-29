// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PAGE ASKED FOR WHILE NOBODY WAS SIGNED IN (workplan 0189, F32; 2026-12-27).
 *
 * The mail *a migration needs you* links Accounts, a person's page or a
 * migration's page. Opened on a phone where nobody was signed in, it went to
 * the sign-in page without a word and, after the sign-in, to the list of
 * migrations: the route table kept nothing. A sign-in that ENDED on a page was
 * brought back to it since 2026-12-23 (`pages/a-sign-in-that-ends`); this is
 * the other half, for the device that never was signed in.
 *
 * What this holds, over the real route table, sign-in pages, clients and
 * store, with the wire stood in for:
 *
 *  - the page that was asked for is kept, its query and its place too, the
 *    sign-in page says why the reader is there, in their language, and whoever
 *    signs in next in that tab goes to that page, once, by either door;
 *  - nothing is kept, and nothing said, for the page a sign-in lands on by
 *    itself, for the sign-in's own pages, or for an address of another site;
 *  - somebody who signs out from a page is not brought back to it, and neither
 *    is the next person: only a page that was OPENED signed out is kept;
 *  - a sign-in that ended keeps its own sentence and its own page: a page
 *    asked for afterwards is never written over it;
 *  - and what stands in the browser's storage is not this module's word.
 */
import type { ReactNode } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { completeMock } = vi.hoisted(() => ({ completeMock: vi.fn() }));
vi.mock('./services/oidc.ts', () => ({
  oidcConfig: () => ({ issuer: 'https://id.example.org', clientId: 'web' }),
  beginSignIn: vi.fn(),
  completeSignIn: completeMock,
  leaveForIssuer: vi.fn(),
}));
vi.mock('./services/auth-mode.ts', () => ({
  fetchAuthMode: vi.fn(async () => ({ mode: 'local', acceptsSeedToken: true })),
}));
// The build stamp asks the server what it runs; not this file's subject.
vi.mock('./components/BuildStamp.tsx', () => ({ default: () => null }));
// Markers, not screens: where the reader ends up is what is under test. The
// frame around the pages and the texts' own gate ask the API questions of
// their own, and the marker says the address it stands at.
const { Where } = vi.hoisted(() => ({ Where: { name: '' } }));
vi.mock('./components/Layout.tsx', async () => {
  const { Outlet } = await import('react-router');
  return { default: () => <Outlet /> };
});
vi.mock('./components/AcceptanceGate.tsx', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
const At: React.FC<{ screen: string }> = ({ screen: name }) => {
  const { pathname, search, hash } = useLocation();
  Where.name = name;
  return <div>{`screen:${name} at:${pathname}${search}${hash}`}</div>;
};
vi.mock('./pages/Mappings.tsx', () => ({ default: () => <At screen="mappings" /> }));
vi.mock('./pages/Connections.tsx', () => ({ default: () => <At screen="connections" /> }));
vi.mock('./pages/Person.tsx', () => ({ default: () => <At screen="person" /> }));
vi.mock('./pages/Invitations.tsx', () => ({ default: () => <At screen="invitations" /> }));

import apiClient, { signInClient } from './services/api.ts';
import { aPageWasAskedFor, keepThePage, keepThePageAskedFor, pageToReturnTo, signInHasEnded } from './services/sign-in-ended.ts';
import { STRINGS } from './i18n/strings.ts';
import { LocaleProvider } from './i18n/index.tsx';
import { useAuthStore } from './stores/auth-store.ts';
import AppRoutes from './AppRoutes.tsx';

type Locale = 'en' | 'nl';
const KEY = 'ownpace.signInEnded';
const MARIEKE = { userId: 'sub-1', email: 'marieke@example.org', tenants: [{ tenantId: 't-1', role: 'owner' }], tenantId: 't-1', role: 'owner' };
const ASKED = {
  en: 'Sign in to open the page you asked for.',
  nl: 'Meld u aan om de pagina te openen waar u om vroeg.',
} as const;
/** Not this file's sentence: whatever the sign-in page says of a sign-in that ended. */
const ENDED = STRINGS.en['login.ended'];

/** What the API answers, by method and path. */
let answers: Record<string, { status: number; data: unknown }>;
const adapter = async (config: InternalAxiosRequestConfig) => {
  const answer = answers[`${(config.method ?? 'get').toUpperCase()} ${config.url}`] ?? { status: 200, data: {} };
  const response = { ...answer, statusText: '', headers: {}, config };
  if (answer.status >= 400) throw new AxiosError(`Request failed with status code ${answer.status}`, 'ERR_BAD_REQUEST', config, {}, response as never);
  return response as never;
};

const signedIn = (userId = MARIEKE.userId) =>
  useAuthStore.getState().login({ id: userId, email: MARIEKE.email, name: 'marieke', role: 'owner' }, 't-1', false, 1);

/** The app, opened at `path` as a link opens it. */
function open(path: string, locale: Locale = 'en'): void {
  window.localStorage.setItem('ownpace.locale', locale);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

/** The sign-in page, once it has asked which doors it has. */
async function atTheSignInPage(): Promise<void> {
  await screen.findByText(STRINGS.en['login.pasteToggle'], {}, { timeout: 5000 });
}

/** Sign in by the token box, as the paste-a-token door does. */
async function signInByToken(userId: string = MARIEKE.userId): Promise<void> {
  const payload = btoa(JSON.stringify({ sub: userId, email: MARIEKE.email, tenantId: 't-1', role: 'owner' }));
  await userEvent.click(await screen.findByText(STRINGS.en['login.pasteToggle']));
  await userEvent.type(screen.getByLabelText(STRINGS.en['login.tokenLabel']), `h.${payload}.s`);
  await userEvent.click(screen.getByRole('button', { name: STRINGS.en['login.submit'] }));
}

const kept = (): unknown => JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null');

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  useAuthStore.getState().logout();
  completeMock.mockResolvedValue('the-token');
  answers = { 'GET /me': { status: 200, data: MARIEKE } };
  for (const client of [apiClient, signInClient] as AxiosInstance[]) client.defaults.adapter = adapter;
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('a page of the app, opened while nobody is signed in', () => {
  it.each(['en', 'nl'] as const)('goes to the sign-in page, which says why, in %s', async (locale) => {
    open('/connections?side=target#google', locale);
    expect(await screen.findByRole('status')).toHaveTextContent(ASKED[locale]);
    expect(kept()).toEqual({ why: 'asked', whose: null, page: '/connections?side=target#google' });
    expect(aPageWasAskedFor()).toBe(true);
    // Not the sentence of a sign-in that ended: nothing ended, and nothing typed was lost.
    expect(signInHasEnded()).toBe(false);
  });

  it('and whoever signs in next, by the token box, goes to that page, once', async () => {
    open('/connections?side=target#google');
    await screen.findByText(ASKED.en);
    await signInByToken();
    expect(await screen.findByText('screen:connections at:/connections?side=target#google')).toBeInTheDocument();
    expect(kept()).toBeNull();
    expect(pageToReturnTo(MARIEKE.userId)).toBeNull();
  });

  it('and by the sign-in service, which brings them back to the app first', async () => {
    open('/people/p-1');
    await screen.findByText(ASKED.en);
    cleanup();
    // The browser has been to the sign-in service and is back: a new document, the same tab.
    open('/auth/callback?code=c&state=s');
    expect(await screen.findByText('screen:person at:/people/p-1')).toBeInTheDocument();
    expect(kept()).toBeNull();
  });

  it('a list that was asked something is a page that was asked for', async () => {
    open('/mappings?status=failed');
    await screen.findByText(ASKED.en);
    expect(kept()).toEqual({ why: 'asked', whose: null, page: '/mappings?status=failed' });
  });
});

describe('nothing is kept, and nothing said', () => {
  it.each(['/', '/mappings', '/mappings/', '/Mappings'])('for %s, where a sign-in lands by itself', async (path) => {
    open(path);
    await atTheSignInPage();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(kept()).toBeNull();
    await signInByToken();
    expect(await screen.findByText(/^screen:mappings at:\/mappings/i)).toBeInTheDocument();
  });

  it('for the invitation’s page, which a sign-in opens by itself while one waits', async () => {
    open('/invitations');
    await atTheSignInPage();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(kept()).toBeNull();
  });

  it('for an address of another site, however it is written', () => {
    for (const page of ['//evil.example/x', '/\\evil.example', 'https://evil.example/', '/login', '/auth/callback?code=1', 'connections', '']) {
      keepThePageAskedFor(page);
      expect(kept(), page).toBeNull();
    }
    expect(aPageWasAskedFor()).toBe(false);
  });

  it('whatever stands in the browser’s storage', async () => {
    for (const stored of [
      { why: 'asked', whose: null, page: '//evil.example/x' },
      { why: 'asked', whose: null, page: '/login' },
      { why: 'asked', whose: null },
      { why: 'asked', whose: null, page: 7 },
      { why: 'asked', whose: 0, page: '/connections' },
      { why: 'because', whose: null, page: '/connections' },
    ]) {
      window.sessionStorage.setItem(KEY, JSON.stringify(stored));
      expect(aPageWasAskedFor(), JSON.stringify(stored)).toBe(false);
      expect(pageToReturnTo(MARIEKE.userId), JSON.stringify(stored)).toBeNull();
    }
    window.sessionStorage.setItem(KEY, JSON.stringify({ why: 'asked', whose: null, page: '//evil.example/x' }));
    open('/login');
    await atTheSignInPage();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('and where the browser refuses storage, nothing breaks', async () => {
    const set = Storage.prototype.setItem;
    const get = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (this === window.sessionStorage) throw new Error('refused');
      set.call(this, key, value);
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
      if (this === window.sessionStorage) throw new Error('refused');
      return get.call(this, key);
    });
    open('/connections');
    await atTheSignInPage();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    // And they land where they always did.
    await signInByToken();
    expect(await screen.findByText('screen:mappings at:/mappings')).toBeInTheDocument();
  });
});

describe('only a page that was opened signed out', () => {
  it('somebody who signs out from a page is not brought back to it, and neither is the next person', async () => {
    signedIn();
    open('/connections');
    expect(await screen.findByText('screen:connections at:/connections')).toBeInTheDocument();
    // What the sign-out does to this page before the browser leaves for the sign-in service.
    act(() => useAuthStore.getState().logout());
    await atTheSignInPage();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(kept()).toBeNull();
    await signInByToken();
    expect(await screen.findByText('screen:mappings at:/mappings')).toBeInTheDocument();
  });
});

describe('a sign-in that ended keeps its own say', () => {
  it('its sentence stands, and a page asked for afterwards is not written over its page', async () => {
    // Marieke's sign-in ended on a page of hers: the browser was there, so the page is hers.
    const realLocation = window.location;
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      writable: true,
      value: { origin: realLocation.origin, pathname: '/mappings/m-1', search: '?status=active', hash: '#finish' },
    });
    try {
      keepThePage(MARIEKE.userId);
    } finally {
      Object.defineProperty(globalThis, 'location', { configurable: true, writable: true, value: realLocation });
    }
    open('/connections');
    expect(await screen.findByRole('status')).toHaveTextContent(ENDED);
    expect(kept()).toEqual({ why: 'ended', whose: expect.any(String), page: '/mappings/m-1?status=active#finish' });
    expect(JSON.stringify(kept()), 'the storage says who she is').not.toContain(MARIEKE.userId);
    expect(aPageWasAskedFor()).toBe(false);

    // And it is still hers alone: somebody else lands where everybody lands.
    answers['GET /me'] = { status: 200, data: { ...MARIEKE, userId: 'sub-2' } };
    await signInByToken('sub-2');
    expect(await screen.findByText('screen:mappings at:/mappings')).toBeInTheDocument();
  });
});
