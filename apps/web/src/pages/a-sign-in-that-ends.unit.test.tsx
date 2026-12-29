// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A SIGN-IN THAT ENDS (2026-12-23).
 *
 * A sign-in lasts a day at most. The first request after that sent the browser
 * to the sign-in page with nothing on it to say why, and after signing in the
 * person was on the list of migrations, wherever they had been.
 *
 * What this holds, over the real clients, pages and store, with the wire stood
 * in for:
 *
 *  - the sign-in page says it, in the reader's language, and only after a
 *    sign-in that ended: not to somebody who signed out, or who never was in;
 *    and it says that what was not saved is to be filled in again, because the
 *    page comes back without it;
 *  - whoever signs in again comes back to the page they were on, its query and
 *    its place on the page too, by either door of the sign-in page; an open
 *    invitation is still asked first;
 *  - only the same person: somebody else on that computer lands where
 *    everybody lands;
 *  - only a page of this app, whatever stands in the browser's storage, and
 *    never the sign-in's own pages;
 *  - and a membership that ended is not a sign-in that ended: it has words of
 *    its own (2026-12-24), since signing in again would change nothing. Until
 *    then the browser went to the sign-in page without a word, and so did
 *    somebody whose organisation had been erased.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';
import { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

const { completeMock, leaveMock } = vi.hoisted(() => ({ completeMock: vi.fn(), leaveMock: vi.fn() }));
vi.mock('../services/oidc.ts', () => ({
  oidcConfig: () => ({ issuer: 'https://id.example.org', clientId: 'web' }),
  beginSignIn: vi.fn(),
  completeSignIn: completeMock,
  leaveForIssuer: leaveMock,
}));
vi.mock('../services/auth-mode.ts', () => ({
  fetchAuthMode: vi.fn(async () => ({ mode: 'local', acceptsSeedToken: true })),
}));
// The build stamp asks the server what it runs; not this file's subject.
vi.mock('../components/BuildStamp.tsx', () => ({ default: () => null }));

import apiClient, { signInClient } from '../services/api.ts';
import { belongedNowhere, ownPage, pageToReturnTo, signInHasEnded } from '../services/sign-in-ended.ts';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { useAuthStore } from '../stores/auth-store.ts';
import AuthCallback from './AuthCallback.tsx';
import Invitations from './Invitations.tsx';
import Login from './Login.tsx';

type Locale = 'en' | 'nl';
const WHERE = '/mappings/m-1?status=active#finish';
const MARIEKE = { userId: 'sub-1', email: 'marieke@example.org', tenants: [{ tenantId: 't-1', role: 'owner' }], tenantId: 't-1', role: 'owner' };
const INVITATION = { tenantId: 't-2', name: 'Family Jansen', role: 'member', invitedAt: null };

/** What the API answers, by method and path. */
let answers: Record<string, { status: number; data: unknown }>;
const adapter = async (config: InternalAxiosRequestConfig) => {
  const answer = answers[`${(config.method ?? 'get').toUpperCase()} ${config.url}`] ?? { status: 200, data: {} };
  const response = { ...answer, statusText: '', headers: {}, config };
  if (answer.status >= 400) throw new AxiosError(`Request failed with status code ${answer.status}`, 'ERR_BAD_REQUEST', config, {}, response as never);
  return response as never;
};

const realLocation = window.location;
/** The page the browser is on. Setting `href` is kept: jsdom does not navigate. */
function browserAt(path: string): { href: string } {
  const { origin, protocol, host, hostname, pathname, search, hash, href } = new URL(path, 'https://app.example.org');
  const at = { origin, protocol, host, hostname, pathname, search, hash, href };
  Object.defineProperty(globalThis, 'location', { configurable: true, writable: true, value: at });
  return at;
}

const signedIn = (userId = MARIEKE.userId) =>
  useAuthStore.getState().login({ id: userId, email: MARIEKE.email, name: 'marieke', role: 'owner' }, 't-1', false, 1);

/** Somebody on `path` whose next request answers `status`. */
async function onAPage(path: string, status: number, data: unknown = {}): Promise<{ href: string }> {
  const browser = browserAt(path);
  signedIn();
  answers['GET /mappings'] = { status, data };
  await expect(apiClient.get('/mappings')).rejects.toThrow();
  return browser;
}

const Here: React.FC = () => {
  const { pathname, search, hash } = useLocation();
  return <div>{`at:${pathname}${search}${hash}`}</div>;
};
function open(path: string, locale: Locale = 'en'): void {
  window.localStorage.setItem('ownpace.locale', locale);
  render(
    <LocaleProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/invitations" element={<Invitations />} />
          <Route path="*" element={<Here />} />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>,
  );
}
const ENDED = {
  en: 'Your sign-in has ended: please sign in again. Anything you had not saved yet has to be filled in again.',
  nl: 'Uw aanmelding is verlopen: meld u opnieuw aan. Wat u nog niet had opgeslagen, vult u opnieuw in.',
} as const;

const NOT_A_MEMBER = { error: 'not_a_member', message: 'No active membership for this tenant' };
const NOWHERE = {
  en: 'You were signed out, because this account does not belong to an organisation here, or no longer does. Sign in with another account, or ask whoever manages your organisation to invite you again.',
  nl: 'U bent afgemeld, want dit account hoort hier niet (meer) bij een organisatie. Meld u aan met een ander account, of vraag wie uw organisatie beheert om u opnieuw uit te nodigen.',
} as const;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  useAuthStore.getState().logout();
  completeMock.mockResolvedValue('the-token');
  answers = { 'GET /me': { status: 200, data: MARIEKE } };
  for (const client of [apiClient, signInClient] as AxiosInstance[]) client.defaults.adapter = adapter;
});
afterEach(() => {
  Object.defineProperty(globalThis, 'location', { configurable: true, writable: true, value: realLocation });
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('the sign-in page says it', () => {
  it.each(['en', 'nl'] as const)('after a sign-in that ended, in %s', async (locale) => {
    const browser = await onAPage(WHERE, 401);
    expect(browser.href).toBe('/login');
    open('/login', locale);
    expect(await screen.findByRole('status')).toHaveTextContent(ENDED[locale]);
  });

  it.each(['en', 'nl'] as const)('on the invitations page too, and not that nothing waits, in %s', async (locale) => {
    // It asks who is signed in for itself, and did so as the sign-in's own
    // pages do: the refusal stayed on the page, over *Nothing is waiting for
    // you*, for somebody who was invited.
    const browser = browserAt('/invitations');
    signedIn();
    answers['GET /me'] = { status: 401, data: { error: 'not_signed_in', message: 'You are not signed in.' } };
    open('/invitations', locale);
    await waitFor(() => expect(browser.href).toBe('/login'));
    expect(screen.queryByText(STRINGS[locale]['invite.none'])).toBeNull();
    expect(signInHasEnded()).toBe(true);
    cleanup();
    open('/login', locale);
    expect(await screen.findByRole('status')).toHaveTextContent(ENDED[locale]);
  });

  it('not to somebody who never was signed in, whose request answered 401', async () => {
    browserAt('/code');
    answers['GET /mappings'] = { status: 401, data: {} };
    await expect(apiClient.get('/mappings')).rejects.toThrow();
    expect(signInHasEnded()).toBe(false);
    open('/login');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(ENDED.en)).toBeNull();
  });

  it.each(['en', 'nl'] as const)('of a membership that ended, that it did and what to do, in %s', async (locale) => {
    const browser = await onAPage(WHERE, 403, NOT_A_MEMBER);
    expect(browser.href).toBe('/login');
    // Signing in again would not bring them back, so it is not said that the sign-in ended.
    expect(signInHasEnded()).toBe(false);
    open('/login', locale);
    expect(await screen.findByRole('status')).toHaveTextContent(NOWHERE[locale]);
    expect(screen.queryByText(ENDED[locale])).toBeNull();
  });

  it('and no longer once somebody has signed in, or signed out themselves', async () => {
    await onAPage(WHERE, 403, NOT_A_MEMBER);
    expect(belongedNowhere()).toBe(true);
    // Another account signs in: it lands where every one lands, and the words are gone.
    open('/auth/callback?code=c&state=s');
    expect(await screen.findByText('at:/mappings')).toBeInTheDocument();
    expect(belongedNowhere()).toBe(false);
  });

  it('nor to a platform operator, whose session goes on', async () => {
    const browser = browserAt('/mappings');
    useAuthStore.getState().login({ id: 'op-1', email: 'op@example.org', name: 'op', role: 'member' }, '', true, 0);
    answers['GET /mappings'] = { status: 403, data: NOT_A_MEMBER };
    await expect(apiClient.get('/mappings')).rejects.toThrow();
    expect(browser.href).not.toBe('/login');
    expect(belongedNowhere()).toBe(false);
  });

  it('not once they signed in again and out, before they were back on the page', async () => {
    // Somebody in no organisation, asked about an invitation: *Not now* signs
    // them out, and the page is still kept at that moment.
    await onAPage(WHERE, 401);
    answers['GET /me'] = { status: 200, data: { ...MARIEKE, tenants: [], invitations: [INVITATION] } };
    open('/auth/callback?code=c&state=s');
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(leaveMock).toHaveBeenCalled());
    expect(signInHasEnded()).toBe(false);
  });
});

describe('signing in again brings them back', () => {
  it('to the page they were on, once', async () => {
    await onAPage(WHERE, 401);
    open('/auth/callback?code=c&state=s');
    expect(await screen.findByText(`at:${WHERE}`)).toBeInTheDocument();
    // The next sign-in lands where every one lands.
    cleanup();
    open('/auth/callback?code=c&state=s');
    expect(await screen.findByText('at:/mappings')).toBeInTheDocument();
  });

  it('by the token box too', async () => {
    await onAPage(WHERE, 401);
    open('/login');
    const payload = btoa(JSON.stringify({ sub: 'sub-1', email: MARIEKE.email, tenantId: 't-1', role: 'owner' }));
    await userEvent.click(await screen.findByText(STRINGS.en['login.pasteToggle']));
    await userEvent.type(screen.getByLabelText(STRINGS.en['login.tokenLabel']), `h.${payload}.s`);
    await userEvent.click(screen.getByRole('button', { name: STRINGS.en['login.submit'] }));
    expect(await screen.findByText(`at:${WHERE}`)).toBeInTheDocument();
  });

  it('after an open invitation, which is asked first', async () => {
    await onAPage(WHERE, 401);
    answers['GET /me'] = { status: 200, data: { ...MARIEKE, invitations: [INVITATION] } };
    open('/auth/callback?code=c&state=s');
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(await screen.findByText(`at:${WHERE}`)).toBeInTheDocument();
  });

  it('and after an answer to it', async () => {
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
    await onAPage(WHERE, 401);
    answers['GET /me'] = { status: 200, data: { ...MARIEKE, invitations: [INVITATION] } };
    open('/auth/callback?code=c&state=s');
    const decline = await screen.findByRole('button', { name: 'Decline' });
    answers['GET /me'] = { status: 200, data: MARIEKE };
    await userEvent.click(decline);
    expect(await screen.findByText(`at:${WHERE}`)).toBeInTheDocument();
  });

  it('but nobody else, who lands where everybody lands', async () => {
    await onAPage(WHERE, 401);
    answers['GET /me'] = { status: 200, data: { ...MARIEKE, userId: 'sub-2', email: 'daan@example.org' } };
    open('/auth/callback?code=c&state=s');
    expect(await screen.findByText('at:/mappings')).toBeInTheDocument();
    // And it is gone: the first person's page is not kept beside another's session.
    expect(signInHasEnded()).toBe(false);
  });
});

describe('only a page of this app', () => {
  beforeEach(() => void browserAt('/login'));

  it('takes its own pages, with their query and their place', () => {
    for (const page of ['/', '/mappings', WHERE, '/start?person=p-1', '/docs/google#gmail', '/support/tenants/t-1', '/docs/%E0%A4%A', '/authors']) {
      expect(ownPage(page), page).toBe(page);
    }
  });

  it('takes no address of another site, however it is written, and none of the sign-in’s own', () => {
    for (const page of [
      'https://evil.example/mappings',
      '//evil.example/mappings',
      '/\\evil.example',
      '/\t/evil.example',
      // Read by the browser as this site's, and then written back as another's.
      '/.//evil.example',
      '/mappings/..//evil.example',
      '/mappings/%2e%2e//evil.example',
      '\\\\evil.example',
      'javascript:alert(1)',
      'mappings',
      '',
      '/login',
      '/login?locale=nl#register=a%40example.org',
      '/auth/callback?code=c&state=s',
      '/invitations',
      // The router opens a page whatever its capitals, and reads its letters decoded.
      '/Auth/callback',
      '/%61uth/callback',
      '/LOGIN',
      '/invitation%73?x=1',
    ]) {
      expect(ownPage(page), JSON.stringify(page)).toBeNull();
    }
  });

  it('whatever stands in the browser’s storage', async () => {
    await onAPage(WHERE, 401);
    const [key] = Object.keys(window.sessionStorage);
    for (const put of [
      JSON.stringify({ why: 'ended', whose: null, page: '//evil.example' }),
      JSON.stringify({ why: 'ended', whose: null, page: 7 }),
      JSON.stringify({ why: 'ended', whose: 'sub-1', page: '/mappings' }),
      JSON.stringify(null),
      'not json',
    ]) {
      window.sessionStorage.setItem(key!, put);
      expect(pageToReturnTo('sub-1'), put).toBeNull();
    }
  });

  it('and where the browser refuses storage, nothing breaks', async () => {
    const kept = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (this === window.sessionStorage) throw new Error('refused');
      kept.call(this, key, value);
    });
    const browser = await onAPage(WHERE, 401);
    expect(browser.href).toBe('/login');
    expect(signInHasEnded()).toBe(false);
  });
});
