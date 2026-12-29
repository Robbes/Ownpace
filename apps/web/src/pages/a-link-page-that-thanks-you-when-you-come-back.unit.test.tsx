// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LINK PAGE THAT THANKS YOU WHEN YOU COME BACK (workplan 0189 T15, F24).
 *
 * Somebody with two accounts on their link signed in at the first provider
 * and ended on a page of the API's own, with two buttons: back to the link,
 * and their own page. That page could be shown once. They now land back on
 * their link, which answers as often as it is asked, and it says what that
 * page said: this account is connected, and how many are left.
 *
 * What this holds:
 *
 * - back on the link, the accounts' screen opens with the thanks on top:
 *   which account is connected, by its address, and how many are left, with
 *   one said as one;
 * - only where the server says the account was connected just now. Nothing
 *   in the address says it, and an account connected last week is thanked
 *   for by nobody;
 * - in the reader's language, and with *je* where their pages say *je*;
 * - in a status, so it is heard, and above the accounts, so it is read first.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';

const { readMock, reportAvailableMock } = vi.hoisted(() => ({
  readMock: vi.fn(),
  reportAvailableMock: vi.fn(async () => false),
}));

vi.mock('../services/grant-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/grant-service.ts')>()),
  grantApi: { read: readMock, authorize: vi.fn(), authorizeDrive: vi.fn(), password: vi.fn() },
}));
vi.mock('../services/link-report-service.ts', () => ({
  linkReportApi: { available: reportAvailableMock, send: vi.fn() },
}));
vi.mock('../services/api.ts', () => ({ default: {}, serverMessage: () => 'a server sentence' }));

import Grant from './Grant.tsx';

const LINK = 'p.a1b2c3.the-secret-part';
const IN_A_WEEK = new Date(Date.now() + 7 * 86_400_000).toISOString();

const account = (address: string, over: Record<string, unknown> = {}) => ({
  ref: `ref-${address}`,
  role: 'source',
  way: 'sign-in',
  provider: 'google',
  account: address,
  granted: false,
  again: false,
  domains: ['email'],
  scope: 'https://mail.google.com/ openid',
  readOnlyAtProvider: false,
  notReady: null,
  migrations: [
    { domains: ['email'], to: { provider: 'soverin', host: null, account: 'anna@soverin.net' }, granted: false, theOrganisationOpensIt: false },
  ],
  ...over,
});

/** Connected, and the server says within the hour. */
const justNow = (address: string) => account(address, { granted: true, justConnected: true });
/** Connected at some earlier time: the server says nothing more. */
const before = (address: string) => account(address, { granted: true });

const subject = (accounts: readonly unknown[], over: Record<string, unknown> = {}) => ({
  kind: 'person',
  organisation: 'Acme Families',
  checkedCompany: null,
  askedBy: 'owner@example.org',
  organisationPhone: '+31 20 123 4567',
  accounts,
  expiresAt: IN_A_WEEK,
  ...over,
});

function renderPage(locale: 'en' | 'nl' = 'en', entry = `/grant/${LINK}`) {
  window.localStorage.setItem('ownpace.locale', locale);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '/grant/:link', element: <Grant /> }], { initialEntries: [entry] });
  return render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <RouterProvider router={router} />
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

const thanks = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-thanks]');
const accountsScreen = (name = 'Your accounts') => screen.findByRole('heading', { level: 1, name });

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('back on the link, with another account still to connect', () => {
  it('opens on the accounts, with the thanks on top: which is connected, and that one is left', async () => {
    readMock.mockResolvedValue(subject([justNow('anna@gmail.com'), account('anna@work.example')]));
    renderPage();

    const title = await accountsScreen();
    const said = thanks()!;
    expect(said).not.toBeNull();
    expect(said.textContent).toBe('Thank you, anna@gmail.com is connected. There is one more.');
    // A status, so it is heard, and read before the accounts under it.
    expect(said.getAttribute('role')).toBe('status');
    expect(title.compareDocumentPosition(said) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const firstCard = document.querySelector('[data-card-role]')!;
    expect(said.compareDocumentPosition(firstCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The account still waiting has its button, as before.
    expect(screen.getByRole('button', { name: 'Connect anna@work.example' })).toBeInTheDocument();
  });

  it('says how many are left where it is more than one', async () => {
    readMock.mockResolvedValue(
      subject([justNow('anna@gmail.com'), account('anna@work.example'), account('anna@school.example')]),
    );
    renderPage();
    await accountsScreen();
    expect(thanks()!.textContent).toBe('Thank you, anna@gmail.com is connected. There are 2 more.');
  });

  it('counts an account that was connected before as done, and thanks for it no more', async () => {
    readMock.mockResolvedValue(
      subject([before('anna@old.example'), justNow('anna@gmail.com'), account('anna@work.example')]),
    );
    renderPage();
    await accountsScreen();
    expect(thanks()!.textContent).toBe('Thank you, anna@gmail.com is connected. There is one more.');
  });

  it('two connected just now are both named', async () => {
    readMock.mockResolvedValue(
      subject([justNow('anna@gmail.com'), justNow('anna@work.example'), account('anna@school.example')]),
    );
    renderPage();
    await accountsScreen();
    expect(thanks()!.textContent).toBe('Thank you, anna@gmail.com and anna@work.example are connected. There is one more.');
  });

  it('in Dutch', async () => {
    readMock.mockResolvedValue(
      subject([justNow('anna@gmail.com'), account('anna@work.example'), account('anna@school.example')]),
    );
    const first = renderPage('nl');
    await accountsScreen('Uw accounts');
    expect(thanks()!.textContent).toBe('Dank u, anna@gmail.com is verbonden. Er zijn nog 2 accounts.');
    first.unmount();

    readMock.mockResolvedValue(subject([justNow('anna@gmail.com'), account('anna@work.example')]));
    renderPage('nl');
    await accountsScreen('Uw accounts');
    expect(thanks()!.textContent).toBe('Dank u, anna@gmail.com is verbonden. Er is nog één account.');
  });

  it('with je, for a person whose pages say je', async () => {
    readMock.mockResolvedValue(
      subject([justNow('anna@gmail.com'), account('anna@work.example')], { language: 'nl', register: 'informal' }),
    );
    renderPage('nl');
    await accountsScreen('Je accounts');
    expect(thanks()!.textContent).toBe('Dank je, anna@gmail.com is verbonden. Er is nog één account.');
  });

  it('lets a long address break, so the page stays as wide as a phone', async () => {
    const long = `${'een-heel-lang-adres'.repeat(4)}@voorbeeld.example`;
    readMock.mockResolvedValue(subject([justNow(long), account('anna@work.example')]));
    renderPage();
    await accountsScreen();
    expect(thanks()!.className).toContain('[overflow-wrap:anywhere]');
  });
});

describe('only where the server says it was connected just now', () => {
  it('an account connected at some earlier time is thanked for by nobody', async () => {
    readMock.mockResolvedValue(subject([before('anna@gmail.com'), account('anna@work.example')]));
    renderPage();
    await accountsScreen();
    expect(thanks()).toBeNull();
    expect(screen.queryByText(/Thank you/)).toBeNull();
  });

  it('nothing in the address asks for it', async () => {
    readMock.mockResolvedValue(subject([before('anna@gmail.com'), account('anna@work.example')]));
    renderPage('en', `/grant/${LINK}?justConnected=true&connected=1#thanks`);
    await accountsScreen();
    expect(thanks()).toBeNull();
  });

  it('a link nobody signed in through yet opens on its first screen, as before', async () => {
    readMock.mockResolvedValue(subject([account('anna@gmail.com'), account('anna@work.example')]));
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'owner@example.org asks for your permission' })).toBeInTheDocument();
    expect(thanks()).toBeNull();
  });
});
