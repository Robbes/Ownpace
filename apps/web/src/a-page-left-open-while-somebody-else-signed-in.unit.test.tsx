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
 *  - the storage says that it is another sign-in and not whose (0189 T18), so
 *    the server is asked, and her page is out of sight until it has answered;
 *  - once another tab signed Daan in, a page to go on from stands in the place of
 *    hers, wherever she was signed in, the invitation's page too: it says who the
 *    browser is signed in as now, and offers both ways on;
 *  - a tab that slept through it looks when it is looked at;
 *  - the API's own refusal brings it up where the storage says nothing, without
 *    a name, and then no way on is offered as somebody nobody can name;
 *  - her page is back once she is signed in again, in whichever tab, and as she
 *    left it where nobody else was in between;
 *  - an answer that cannot be read is said, and is nobody's sign-in;
 *  - *Sign in as Marieke* signs Daan out, of the sign-in service too, and
 *    brings her back to the page she was on;
 *  - signed out in another tab is signed out in this one;
 *  - what nobody else's sign-in changed leaves the page alone, and so does the
 *    appliance, which has no accounts.
 */
import type { ReactNode } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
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
import apiClient, { signInClient } from './services/api.ts';
import { pageToReturnTo } from './services/sign-in-ended.ts';
import { useAuthStore } from './stores/auth-store.ts';
import { KEPT_SIGN_IN } from './stores/last-signed-in.ts';

const MARIEKE = { id: 'sub-marieke', email: 'marieke@example.org', name: 'marieke', role: 'owner' };
const DAAN = { id: 'sub-daan', email: 'daan@example.org', name: 'daan', role: 'owner' };

const markIn = (record: string): unknown => (JSON.parse(record) as { state: { signIn: unknown } }).state.signIn;
/** What the storage holds once Marieke signed in again: another mark than this tab's. */
const recordAgain = (): string => JSON.stringify({ state: { signIn: 'her-next-sign-in' }, version: 2 });

/** What the storage holds once `user` signed in, or nobody, as the store itself writes it. */
function recordOf(user: typeof MARIEKE | null): string {
  if (user) useAuthStore.getState().login(user, 'tenant', false, 1);
  else useAuthStore.getState().logout();
  return localStorage.getItem(KEPT_SIGN_IN)!;
}
/** Who the cookie signs in, which every tab sends: what `GET /me` answers. Null: nobody any more. */
let cookieOf: typeof MARIEKE | null;
/** Set to hold that answer back, or to have none come. */
let held: Promise<void> | null;
let asked: number;
signInClient.defaults.adapter = async (config) => {
  asked += 1;
  // Whose it is when it is asked, whenever the answer comes.
  const signedIn = cookieOf;
  await held;
  const response = { status: 200, statusText: '', headers: {}, config, data: {} as unknown };
  if (!signedIn) throw new AxiosError('refused', undefined, config, null, { ...response, status: 401 });
  const { id, email, role } = signedIn;
  return { ...response, data: { userId: id, email, role, tenantId: 'tenant', tenants: [{ tenantId: 'tenant', role }] } };
};

let daans = '';
let mariekes = '';
let nobodys = '';

/** Another tab wrote `record`, or cleared the storage (null); the browser tells this one, unless it slept. */
function inAnotherTab(record: string | null, told: 'told' | 'asleep' = 'told'): void {
  if (record === daans) cookieOf = DAAN;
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
/** Her page where it can be seen: one that is only out of sight is not. */
const hers = () => {
  const page = screen.queryByText('page:migrations');
  return page && page.parentElement?.style.display !== 'none' ? page : null;
};
const inItsPlace = (locale: 'en' | 'nl' = 'en') => screen.queryByRole('heading', { level: 1, name: TITLE[locale] });
const comesInItsPlace = (locale: 'en' | 'nl' = 'en') => screen.findByRole('heading', { level: 1, name: TITLE[locale] });
/** Whatever was asked is answered, and drawn. */
const settled = (): Promise<void> => act(async () => void (await new Promise((done) => setTimeout(done, 20))));

beforeEach(() => {
  edition.selfhost = false;
  leaveMock.mockReset();
  sessionStorage.clear();
  localStorage.clear();
  daans = recordOf(DAAN);
  nobodys = recordOf(null);
  mariekes = recordOf(MARIEKE);
  cookieOf = MARIEKE;
  held = null;
  asked = 0;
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
  ] as const)('in %s: whose sign-in it is now stands in the place of the page, with both ways on', async (locale, now, goOn, back, help) => {
    open('/mappings', locale);
    expect(hers()).toBeInTheDocument();
    inAnotherTab(daans);

    // Out of sight at once, before the server has said whose sign-in it is.
    expect(hers(), 'the page of somebody who is not signed in any more').toBeNull();
    // It comes with an answer now, and focus right after it is drawn.
    const heading = await comesInItsPlace(locale);
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.queryByText('page:migrations')).toBeNull();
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
  ])('on %s too', async (_what, path, marker) => {
    open(path);
    expect(screen.getByText(marker)).toBeInTheDocument();
    inAnotherTab(daans);
    expect(await comesInItsPlace()).toBeInTheDocument();
    expect(screen.queryByText(marker)).toBeNull();
  });

  it('while this tab slept: it is seen when the tab is looked at, and not before', async () => {
    open('/mappings');
    inAnotherTab(daans, 'asleep');
    look('hidden');
    await settled();
    expect(hers()).toBeInTheDocument();
    look('visible');
    expect(hers()).toBeNull();
    expect(await comesInItsPlace()).toBeInTheDocument();
  });

  it('while the browser kept the page to put back at Back', async () => {
    open('/mappings');
    inAnotherTab(daans, 'asleep');
    act(() => void window.dispatchEvent(new Event('pageshow')));
    expect(await comesInItsPlace()).toBeInTheDocument();
  });

  it('before this page came up: it does not come up at all', async () => {
    inAnotherTab(daans, 'asleep');
    open('/mappings');
    expect(hers()).toBeNull();
    expect(await comesInItsPlace()).toBeInTheDocument();
  });

  it('and Marieke again, in whichever tab: her page is back', async () => {
    open('/mappings');
    inAnotherTab(daans);
    await comesInItsPlace();
    cookieOf = MARIEKE;
    inAnotherTab(recordAgain());
    expect(hers(), 'before anybody said that it is her').toBeNull();
    expect(inItsPlace(), 'gone before it is known who is signed in').toBeInTheDocument();
    await settled();
    expect(hers()).toBeInTheDocument();
    expect(inItsPlace()).toBeNull();
  });

  it('and he signed in while it was asked about an earlier sign-in: the page is not hers for a moment', async () => {
    open('/mappings');
    let answer = (): void => {};
    held = new Promise((resolve) => {
      answer = resolve;
    });
    inAnotherTab(recordAgain());
    // Daan's sign-in, which the browser does not tell this tab of.
    held = null;
    inAnotherTab(daans, 'asleep');
    answer();
    expect(await comesInItsPlace()).toBeInTheDocument();
    expect(useAuthStore.getState().signIn, 'his mark was taken for hers').not.toBe(markIn(daans));
  });

  it('*Sign in as* signs him out, of the sign-in service too, and brings her back to the page she was on', async () => {
    window.history.replaceState(null, '', '/mappings?sort=name');
    open('/mappings');
    inAnotherTab(daans);
    await comesInItsPlace();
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
  it('and the server does not say whose: it is said without a name, and nobody can go on as them', async () => {
    open('/mappings');
    // No answer to who is signed in, for as long as it takes.
    held = new Promise(() => undefined);
    await refused();
    expect(inItsPlace()).toBeInTheDocument();
    expect(hers()).toBeNull();
    expect(
      screen.getByText('You were signed in as marieke@example.org. This browser is signed in as somebody else now, so this page has stopped.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Go on as/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in as marieke@example.org' })).toBeEnabled();

    // His sign-in finished in the other tab.
    held = null;
    inAnotherTab(daans);
    expect(await screen.findByRole('link', { name: 'Go on as daan@example.org' })).toBeInTheDocument();
  });

  it('and the question whose it is fails: still without a name, and her page stays away', async () => {
    open('/mappings');
    held = Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK'));
    await refused();
    await settled();
    expect(inItsPlace()).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Go on as/ })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('before his own page wrote its mark: with his name, as the server says it', async () => {
    open('/mappings');
    cookieOf = DAAN;
    await refused();
    expect(await screen.findByRole('link', { name: 'Go on as daan@example.org' })).toBeInTheDocument();
  });

  it('and the browser refuses its storage: the refusal is enough', async () => {
    open('/mappings');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused');
    });
    look('visible');
    expect(hers(), 'not known is not somebody else, nor nobody').toBeInTheDocument();
    cookieOf = DAAN;
    await refused();
    expect(await screen.findByRole('link', { name: 'Go on as daan@example.org' })).toBeInTheDocument();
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

describe('the same person signed in again in another tab', () => {
  it('has her page back as she left it, and this tab goes by the new mark', async () => {
    open('/mappings');
    const page = hers();
    const again = recordAgain();
    inAnotherTab(again);
    expect(hers(), 'shown before the server said that it is her').toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Checking your account…');
    await settled();
    expect(hers(), 'another page than the one she left').toBe(page);
    expect(screen.queryByRole('status')).toBeNull();
    expect(useAuthStore.getState().signIn).toBe(markIn(again));
    look('visible');
    await settled();
    expect(asked, 'asked again about a sign-in it knows').toBe(1);
  });

  it('and a tab still open on an older version writes the storage: what it wrote of her goes', async () => {
    open('/mappings');
    inAnotherTab(JSON.stringify({ state: { isAuthenticated: true, user: MARIEKE, tenantId: 'tenant' }, version: 1 }));
    await settled();
    expect(hers()).toBeInTheDocument();
    expect(localStorage.getItem(KEPT_SIGN_IN)).toBe(mariekes);
  });

  it('and the server cannot be asked: it is said, and her page comes at the next answer', async () => {
    open('/mappings');
    held = Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK'));
    inAnotherTab(recordAgain());
    expect(await screen.findByRole('alert')).toHaveTextContent('Your account could not be read.');
    expect(hers()).toBeNull();
    expect(useAuthStore.getState().user, 'signed out by a failed question').toMatchObject({ id: MARIEKE.id });
    held = null;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await settled();
    expect(hers()).toBeInTheDocument();
  });

  it('and the sign-in is over by the time it is asked: to the sign-in page', async () => {
    open('/mappings');
    const again = recordAgain();
    cookieOf = null;
    localStorage.setItem(KEPT_SIGN_IN, again);
    tell(KEPT_SIGN_IN);
    expect(await screen.findByText('page:sign-in')).toBeInTheDocument();
    expect(useAuthStore.getState()).toMatchObject({ signIn: null, user: null });
  });
});

describe('the page is left alone', () => {
  it('by a change to something else in the storage, and by a look with nothing changed', async () => {
    open('/mappings');
    localStorage.setItem('ownpace.locale', 'nl');
    tell('ownpace.locale');
    inAnotherTab(mariekes);
    look('visible');
    expect(hers()).toBeInTheDocument();
    await settled();
    expect(asked, 'the server was asked for nothing').toBe(0);
  });

  it('by a record that cannot be read', async () => {
    open('/mappings');
    inAnotherTab('not json');
    expect(hers()).toBeInTheDocument();
    await settled();
    expect(asked).toBe(0);
  });

  it('on the appliance, which has no accounts', async () => {
    edition.selfhost = true;
    localStorage.setItem(KEPT_SIGN_IN, daans);
    open('/confirm');
    inAnotherTab(nobodys);
    await refused();
    expect(screen.getByText('page:confirm')).toBeInTheDocument();
    expect(asked).toBe(0);
  });
});
