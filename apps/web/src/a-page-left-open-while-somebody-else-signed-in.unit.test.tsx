// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PAGE LEFT OPEN WHILE SOMEBODY ELSE SIGNED IN (workplan 0099, 2026-12-24).
 *
 * Two people share a computer. Marieke leaves a page open; Daan signs in in
 * another tab. The sign-in is one cookie for the whole browser, so from then on
 * every press on Marieke's page was Daan's, and nothing on it said so. The API
 * refuses such a page now (`a-page-opened-by-somebody-else.unit.test.ts`); this
 * holds what the page does, through the route table, with the store and the
 * browser's storage as they are:
 *
 *  - once another tab signed Daan in, a page to go on from stands in the place of
 *    hers, wherever she was signed in, the invitation's page too: it says who the
 *    browser is signed in as now, and offers both ways on;
 *  - a tab that slept through it looks when it is looked at;
 *  - the API's own refusal brings it up where the storage says nothing, without
 *    a name, and then no way on is offered as somebody nobody can name;
 *  - her page is back once she is signed in again, in whichever tab;
 *  - *Sign in as Marieke* signs Daan out, of the sign-in service too, and
 *    brings her back to the page she was on;
 *  - signed out in another tab is signed out in this one;
 *  - what nobody else's sign-in changed leaves the page alone, and so does the
 *    appliance, which has no accounts.
 */
import type { ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LocaleProvider } from './i18n/index.tsx';

const { edition, leaveMock } = vi.hoisted(() => ({ edition: { selfhost: false }, leaveMock: vi.fn() }));

vi.mock('./services/edition.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./services/edition.ts')>()),
  isSelfHost: () => edition.selfhost,
}));
vi.mock('./services/oidc.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./services/oidc.ts')>()),
  leaveForIssuer: leaveMock,
}));
// Not this file's subject: the build stamp asks the server what it runs, the
// texts ask whether they are due, and the layout reads for its menu.
vi.mock('./components/BuildStamp.tsx', () => ({ default: () => null }));
vi.mock('./components/AcceptanceGate.tsx', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('./components/Layout.tsx', async () => {
  const { Outlet } = await import('react-router');
  return { default: () => <Outlet /> };
});
vi.mock('./pages/Mappings.tsx', () => ({ default: () => <div>page:migrations</div> }));
vi.mock('./pages/Invitations.tsx', () => ({ default: () => <div>page:invitations</div> }));
vi.mock('./pages/Docs.tsx', () => ({ default: () => <div>page:guide</div> }));
vi.mock('./pages/Confirm.tsx', () => ({ default: () => <div>page:confirm</div> }));
vi.mock('./pages/Login.tsx', () => ({ default: () => <div>page:sign-in</div> }));

import AppRoutes from './AppRoutes.tsx';
import apiClient from './services/api.ts';
import { pageToReturnTo } from './services/sign-in-ended.ts';
import { useAuthStore } from './stores/auth-store.ts';
import { KEPT_SIGN_IN } from './stores/last-signed-in.ts';

const MARIEKE = { id: 'sub-marieke', email: 'marieke@example.org', name: 'marieke', role: 'owner' };
const DAAN = { id: 'sub-daan', email: 'daan@example.org', name: 'daan', role: 'owner' };

/** What the storage holds once `user` signed in, or nobody, as the store itself writes it. */
function recordOf(user: typeof MARIEKE | null): string {
  if (user) useAuthStore.getState().login(user, 'tenant', false, 1);
  else useAuthStore.getState().logout();
  return localStorage.getItem(KEPT_SIGN_IN)!;
}
let daans = '';
let mariekes = '';
let nobodys = '';

/** Another tab wrote `record`, or cleared the storage (null); the browser tells this one, unless it slept. */
function inAnotherTab(record: string | null, told: 'told' | 'asleep' = 'told'): void {
  if (record === null) localStorage.clear();
  else localStorage.setItem(KEPT_SIGN_IN, record);
  if (told === 'told') tell(record === null ? null : KEPT_SIGN_IN);
}
const tell = (key: string | null): void =>
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key })));

/** The browser says whether this tab is in front. */
function look(state: 'visible' | 'hidden'): void {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

/** The API refuses a request of this page, with `status` and `error`. */
async function refused(error = 'somebody_else_signed_in', status = 409): Promise<void> {
  const adapter = async (config: InternalAxiosRequestConfig): Promise<never> => {
    const response = { status, statusText: '', headers: {}, config, data: { error, message: 'No.' } };
    throw new AxiosError('refused', undefined, config, null, response);
  };
  await act(async () => {
    // The refusal still reaches whoever asked: it is this one, and nothing else.
    await expect(apiClient.get('/anything', { adapter, headers: new AxiosHeaders() })).rejects.toMatchObject({
      response: { status, data: { error } },
    });
  });
}

function open(path: string, locale: 'en' | 'nl' = 'en') {
  localStorage.setItem('ownpace.locale', locale);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

const TITLE = { en: 'Somebody else has signed in', nl: 'Iemand anders heeft zich aangemeld' } as const;
const hers = () => screen.queryByText('page:migrations');
const inItsPlace = (locale: 'en' | 'nl' = 'en') => screen.queryByRole('heading', { level: 1, name: TITLE[locale] });

beforeEach(() => {
  edition.selfhost = false;
  leaveMock.mockReset();
  sessionStorage.clear();
  localStorage.clear();
  daans = recordOf(DAAN);
  nobodys = recordOf(null);
  mariekes = recordOf(MARIEKE);
  // Where jsdom would say that it cannot navigate, which is the browser's part.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.getState().logout();
  localStorage.clear();
});

describe('Daan signed in in another tab', () => {
  it.each([
    [
      'en',
      'You were signed in as marieke@example.org. This browser is signed in as daan@example.org now, so this page has stopped.',
      'Go on as daan@example.org',
      'Sign in as marieke@example.org',
      'That signs daan@example.org out in this browser.',
    ],
    [
      'nl',
      'U was aangemeld als marieke@example.org. Deze browser is nu aangemeld als daan@example.org, dus deze pagina is gestopt.',
      'Verder als daan@example.org',
      'Aanmelden als marieke@example.org',
      'Daarmee meldt u daan@example.org af in deze browser.',
    ],
  ] as const)('in %s: whose sign-in it is now stands in the place of the page, with both ways on', (locale, now, goOn, back, help) => {
    open('/mappings', locale);
    expect(hers()).toBeInTheDocument();
    inAnotherTab(daans);

    expect(hers(), 'the page of somebody who is not signed in any more').toBeNull();
    expect(inItsPlace(locale)).toHaveFocus();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByText(now)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: goOn })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: back })).toBeEnabled();
    expect(screen.getByText(help)).toBeInTheDocument();
    // This tab signed nobody out, and is not his.
    expect(useAuthStore.getState().user).toMatchObject({ id: MARIEKE.id });
    expect(localStorage.getItem(KEPT_SIGN_IN)).toBe(daans);
  });

  it.each([
    ['the invitation’s page, outside the layout', '/invitations', 'page:invitations'],
    ['a guide she read signed in', '/docs/google', 'page:guide'],
  ])('on %s too', (_what, path, marker) => {
    open(path);
    expect(screen.getByText(marker)).toBeInTheDocument();
    inAnotherTab(daans);
    expect(screen.queryByText(marker)).toBeNull();
    expect(inItsPlace()).toBeInTheDocument();
  });

  it('while this tab slept: it is seen when the tab is looked at, and not before', () => {
    open('/mappings');
    inAnotherTab(daans, 'asleep');
    look('hidden');
    expect(hers()).toBeInTheDocument();
    look('visible');
    expect(inItsPlace()).toBeInTheDocument();
    expect(hers()).toBeNull();
  });

  it('while the browser kept the page to put back at Back', () => {
    open('/mappings');
    inAnotherTab(daans, 'asleep');
    act(() => void window.dispatchEvent(new Event('pageshow')));
    expect(inItsPlace()).toBeInTheDocument();
  });

  it('before this page came up: it does not come up at all', () => {
    localStorage.setItem(KEPT_SIGN_IN, daans);
    open('/mappings');
    expect(hers()).toBeNull();
    expect(inItsPlace()).toBeInTheDocument();
  });

  it('and Marieke again, in whichever tab: her page is back', () => {
    open('/mappings');
    inAnotherTab(daans);
    inAnotherTab(mariekes);
    expect(hers()).toBeInTheDocument();
    expect(inItsPlace()).toBeNull();
  });

  it('*Sign in as* signs him out, of the sign-in service too, and brings her back to the page she was on', async () => {
    window.history.replaceState(null, '', '/mappings?sort=name');
    open('/mappings');
    inAnotherTab(daans);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in as marieke@example.org' }));

    expect(leaveMock.mock.calls).toEqual([['/api/session/end']]);
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: false, user: null });
    expect(localStorage.getItem(KEPT_SIGN_IN), 'his other tabs are not told').toBe(nobodys);
    expect(screen.getByText('page:sign-in')).toBeInTheDocument();
    expect(pageToReturnTo(MARIEKE.id)).toBe('/mappings?sort=name');
    window.history.replaceState(null, '', '/');
  });
});

describe('the API refused this page as somebody else’s', () => {
  it('and the storage names nobody else: it is said without a name, and nobody can go on as them', async () => {
    open('/mappings');
    await refused();
    expect(inItsPlace()).toBeInTheDocument();
    expect(hers()).toBeNull();
    expect(
      screen.getByText('You were signed in as marieke@example.org. This browser is signed in as somebody else now, so this page has stopped.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Go on as/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in as marieke@example.org' })).toBeEnabled();

    // His sign-in finished in the other tab.
    inAnotherTab(daans);
    expect(screen.getByRole('link', { name: 'Go on as daan@example.org' })).toBeInTheDocument();
  });

  it('and the storage names him already, though nobody told this tab: with his name', async () => {
    open('/mappings');
    inAnotherTab(daans, 'asleep');
    await refused();
    expect(screen.getByRole('link', { name: 'Go on as daan@example.org' })).toBeInTheDocument();
  });

  it('and the browser refuses its storage: the refusal is enough', async () => {
    open('/mappings');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused');
    });
    look('visible');
    expect(hers(), 'not known is not somebody else, nor nobody').toBeInTheDocument();
    await refused();
    expect(inItsPlace()).toBeInTheDocument();
  });

  it.each([
    ['a refusal of another kind', 'conditions_not_accepted', 409],
    ['the same word with another status', 'somebody_else_signed_in', 400],
  ])('and not for %s', async (_what, error, status) => {
    open('/mappings');
    await refused(error, status);
    expect(hers()).toBeInTheDocument();
  });
});

describe('signed out in another tab', () => {
  it.each([
    ['by Marieke', () => nobodys],
    ['by the browser, which cleared all it kept', () => null],
  ])('%s: this tab is signed out too, and her page is kept for her', (_who, record) => {
    window.history.replaceState(null, '', '/mappings');
    open('/mappings');
    inAnotherTab(record());
    expect(hers()).toBeNull();
    expect(inItsPlace()).toBeNull();
    expect(screen.getByText('page:sign-in')).toBeInTheDocument();
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: false, user: null });
    expect(pageToReturnTo(MARIEKE.id)).toBe('/mappings');
    window.history.replaceState(null, '', '/');
  });
});

describe('the page is left alone', () => {
  it('by a change to something else in the storage, and by the same person signing in again', () => {
    open('/mappings');
    localStorage.setItem('ownpace.locale', 'nl');
    tell('ownpace.locale');
    inAnotherTab(mariekes);
    look('visible');
    expect(hers()).toBeInTheDocument();
  });

  it('by a record that cannot be read', () => {
    open('/mappings');
    for (const record of ['not json', '{"state":{"user":{"id":7}}}']) {
      inAnotherTab(record);
      expect(hers(), record).toBeInTheDocument();
    }
  });

  it('on the appliance, which has no accounts', async () => {
    edition.selfhost = true;
    localStorage.setItem(KEPT_SIGN_IN, daans);
    open('/confirm');
    inAnotherTab(nobodys);
    await refused();
    expect(screen.getByText('page:confirm')).toBeInTheDocument();
  });
});
