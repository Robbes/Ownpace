// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE LINK THAT ASKS AND THEN SHOWS (ADR-0035, amended 2026-11-26; workplan
 * 0176 T4, §8; the owner: *"Yes, we work with one link."*).
 *
 * A person was sent two addresses. One asked for permission, and said *this
 * link will not work again* once it was used. The other showed how far the
 * copying was. Somebody kept the first, opened it a week later, and read that
 * it no longer worked.
 *
 * One address does both. What this holds of its page (`/link/…`):
 *
 * - **While an account waits, it shows the steps that ask.** Which, the
 *   server says with the person's page (`asks`), so the page asks no door
 *   that would refuse it.
 * - **Once nothing waits, it is their progress page**, and it never asks the
 *   door that asks: after the ask date that door refuses, and a refusal on
 *   every opening is noise that hides a real one.
 * - **Each half has a way to the other while both have something to say.**
 *   Somebody who connected one account of two can see how far it is. The
 *   progress page says how many accounts still wait, with the way to them.
 * - **The last account connected here turns the page into their own**, with
 *   no screen in between that speaks of another link.
 * - **A link that cannot be used says so once**, as the progress page does.
 * - **Everything on one page, which prints, is under the same address**, and
 *   goes back to it.
 * - In Dutch, with *u* and with *je*.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';

const { viewRead, grantRead, grantPassword, reportAvailableMock, stage } = vi.hoisted(() => ({
  viewRead: vi.fn(),
  grantRead: vi.fn(),
  grantPassword: vi.fn(),
  reportAvailableMock: vi.fn(async () => false),
  stage: { alpha: false },
}));

vi.mock('../components/AlphaNote.tsx', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../components/AlphaNote.tsx')>()),
  isAlpha: () => stage.alpha,
}));

vi.mock('../services/link-report-service.ts', () => ({
  linkReportApi: { available: reportAvailableMock, send: vi.fn() },
}));
vi.mock('../services/view-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/view-service.ts')>()),
  viewApi: { read: viewRead, withdraw: vi.fn(), withdrawAccount: vi.fn(), withdrawDestination: vi.fn() },
}));
vi.mock('../services/grant-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/grant-service.ts')>()),
  grantApi: { read: grantRead, authorize: vi.fn(), authorizeDrive: vi.fn(), putPassword: grantPassword },
}));
vi.mock('../services/api.ts', () => ({ default: {}, serverMessage: () => 'a server sentence' }));

import { ONE_LINK_ROUTES } from './OneLink.tsx';

const LINK = 'p.0176c4d0.TheSecretPartOfARealLinksShape0176';
const IN_A_MONTH = new Date(Date.now() + 30 * 86_400_000).toISOString();
const IN_THREE_MONTHS = new Date(Date.now() + 90 * 86_400_000).toISOString();

const row = {
  domain: 'email' as const,
  state: 'in_progress' as const,
  itemsSynced: 4211,
  itemsFailed: 0,
  bytesTransferred: 91_000_000,
  itemsRetrying: 0,
  itemsNeedingDecision: 0,
  itemsFound: 5000,
  stage: 'copying',
};

/** Their page, as the server answers it. `waiting`: how many accounts the link can still be pressed for. */
const page = (waiting: number | null, over: Record<string, unknown> = {}) => ({
  kind: 'person' as const,
  organisation: 'Example family',
  expiresAt: IN_THREE_MONTHS,
  accounts: [{ ref: 'acct-1', grant: { state: 'granted' as const } }],
  migrations: [{ from: 'gmail', to: 'soverin', state: 'active' as const, started: true, domains: [row], account: 'acct-1' }],
  destinations: [],
  ...(waiting === null ? {} : { asks: { until: IN_A_MONTH, accounts: waiting } }),
  ...over,
});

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

/** What the steps that ask read. */
const subject = (accounts: readonly unknown[], over: Record<string, unknown> = {}) => ({
  kind: 'person',
  organisation: 'Example family',
  checkedCompany: null,
  askedBy: 'owner@example.org',
  organisationPhone: '+31 20 123 4567',
  accounts,
  expiresAt: IN_A_MONTH,
  oneLink: { pageUntil: IN_THREE_MONTHS },
  ...over,
});

function open(locale: 'en' | 'nl' = 'en', entry = `/link/${LINK}`) {
  window.localStorage.setItem('ownpace.locale', locale);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([...ONE_LINK_ROUTES], { initialEntries: [entry] });
  render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <RouterProvider router={router} />
      </LocaleProvider>
    </QueryClientProvider>,
  );
  return router;
}

const progressTitle = (name = 'How far is the copying?') => screen.findByRole('heading', { level: 1, name });
/** The line that says accounts still wait. The page's title is there before its answer, so this waits for the answer. */
const stillWaiting = async (): Promise<HTMLElement> => {
  await waitFor(() => expect(document.querySelector('[data-to-asking]')).not.toBeNull());
  return document.querySelector<HTMLElement>('[data-to-asking]')!;
};
/** The page has its answer: the copying it shows is drawn. */
const answered = () => waitFor(() => expect(document.body.textContent).toContain('4,211'));
const steps = () => document.querySelector('[data-step]');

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

describe('while an account waits', () => {
  it('shows the steps that ask, for the accounts the door that asks names', async () => {
    viewRead.mockResolvedValue(page(2, { accounts: [], migrations: [] }));
    grantRead.mockResolvedValue(subject([account('anna@gmail.com'), account('anna@work.example')]));
    open();
    await waitFor(() => expect(steps()).not.toBeNull());
    expect(grantRead).toHaveBeenCalledWith(LINK);
    expect(screen.queryByRole('heading', { level: 1, name: 'How far is the copying?' })).toBeNull();
    // Nothing is connected, so there is no copying to go and look at yet.
    expect(document.querySelector('[data-to-progress]')).toBeNull();
  });
});

describe('once nothing waits', () => {
  it('is their progress page, and never asks the door that asks', async () => {
    viewRead.mockResolvedValue(page(0));
    open();
    await progressTitle();
    await answered();
    expect(steps()).toBeNull();
    expect(grantRead).not.toHaveBeenCalled();
    expect(document.querySelector('[data-to-asking]')).toBeNull();
  });

  it('is their progress page after the ask date too, when the server says nothing of asking', async () => {
    viewRead.mockResolvedValue(page(null));
    open();
    await progressTitle();
    await answered();
    expect(grantRead).not.toHaveBeenCalled();
    expect(document.querySelector('[data-to-asking]')).toBeNull();
  });
});

describe('with one account connected and one still waiting', () => {
  const half = () => {
    viewRead.mockResolvedValue(page(1));
    grantRead.mockResolvedValue(subject([account('anna@gmail.com', { granted: true }), account('anna@work.example')]));
  };

  it('asks first, and offers the way to how far the copying is', async () => {
    half();
    const router = open();
    await waitFor(() => expect(steps()).not.toBeNull());
    const way = await screen.findByRole('link', { name: 'See how far the copying is' });
    expect(way).toHaveAttribute('data-to-progress');
    await userEvent.click(way);
    await progressTitle();
    expect(router.state.location.pathname).toBe(`/link/${LINK}/progress`);
  });

  it('says on the progress page that one account is not connected yet, with the way back to it', async () => {
    half();
    const router = open('en', `/link/${LINK}/progress`);
    await progressTitle();
    const said = await stillWaiting();
    expect(said.textContent).toContain('1 account is not connected yet.');
    await userEvent.click(screen.getByRole('link', { name: 'Connect it now' }));
    await waitFor(() => expect(steps()).not.toBeNull());
    expect(router.state.location.pathname).toBe(`/link/${LINK}`);
  });

  it('says it of several, as several', async () => {
    viewRead.mockResolvedValue(page(3));
    open('en', `/link/${LINK}/progress`);
    await progressTitle();
    expect((await stillWaiting()).textContent).toContain('3 accounts are not connected yet.');
    expect(screen.getByRole('link', { name: 'Connect them now' })).toBeInTheDocument();
  });

  it.each([
    ['nl', 'Hoe ver is het kopiëren?', '1 account is nog niet verbonden.', 'Nu verbinden'],
    ['en', 'How far is the copying?', '1 account is not connected yet.', 'Connect it now'],
  ] as const)('says it in the reader’s language (%s)', async (locale, title, line, press) => {
    half();
    open(locale, `/link/${LINK}/progress`);
    await progressTitle(title);
    expect((await stillWaiting()).textContent).toContain(line);
    expect(screen.getByRole('link', { name: press })).toBeInTheDocument();
  });

  it('offers the way to the copying in Dutch, on the steps', async () => {
    half();
    open('nl');
    await waitFor(() => expect(steps()).not.toBeNull());
    expect(await screen.findByRole('link', { name: 'Bekijk hoe ver het kopiëren is' })).toBeInTheDocument();
  });
});

describe('with an account that is connected and asked for again', () => {
  // A link made while every account is connected asks for each again. The
  // copying may be running all the while, and their page is where *Stop
  // copying* stands: the steps must not be the only thing the link shows.
  it('asks first, and still offers the way to their own page', async () => {
    viewRead.mockResolvedValue(page(1));
    grantRead.mockResolvedValue(subject([account('anna@gmail.com', { granted: true, again: true })]));
    open();
    await waitFor(() => expect(steps()).not.toBeNull());
    const way = await screen.findByRole('link', { name: 'See how far the copying is' });
    expect(way).toHaveAttribute('data-to-progress');
    expect(way).toHaveAttribute('href', `/link/${LINK}/progress`);
  });

  it('offers nothing to look at while no account has ever been connected', async () => {
    viewRead.mockResolvedValue(page(1, { accounts: [], migrations: [] }));
    grantRead.mockResolvedValue(subject([account('anna@gmail.com')]));
    open();
    await waitFor(() => expect(steps()).not.toBeNull());
    expect(document.querySelector('[data-to-progress]')).toBeNull();
  });
});

describe('the last account connected on the steps themselves, by a password', () => {
  /** An IMAP mailbox the person gives a password for: what the owner saved, and the one box that is theirs. */
  const mailbox = account('anna@old.example', {
    ref: 'ref-old-mail',
    way: 'password',
    provider: 'imap',
    scope: null,
    server: { hosts: ['imap.old.example'], published: false, domains: ['old.example'] },
    fields: [
      { key: 'host', labelKey: 'account.host', who: 'owner', secret: false, value: 'imap.old.example' },
      { key: 'username', labelKey: 'account.username', who: 'owner', secret: false, value: 'anna@old.example' },
      { key: 'password', labelKey: 'account.password', who: 'person', secret: true },
    ],
    tries: { left: 5, locked: false },
  });

  it('turns the page into their own: no ending that speaks of a link, and no second address to keep', async () => {
    viewRead.mockResolvedValueOnce(page(1)).mockResolvedValue(page(0, { justConnected: true }));
    grantRead.mockResolvedValue(subject([account('anna@gmail.com', { granted: true }), mailbox]));
    grantPassword.mockResolvedValue({ kind: 'connected', faces: ['email'], progressUrl: `https://app.example/link/${LINK}` });
    open();

    // Through the first screen and the accounts, to the mailbox's own step.
    await screen.findByRole('heading', { level: 1 });
    const yes = screen.queryByRole('button', { name: 'Yes, that is right' });
    if (yes) await userEvent.click(yes);
    if (!screen.queryByRole('heading', { level: 2, name: 'anna@old.example' })) {
      await userEvent.click(await screen.findByRole('button', { name: 'Connect anna@old.example' }));
    }
    const card = (await screen.findByRole('heading', { level: 2, name: 'anna@old.example' })).closest('section') as HTMLElement;
    fireEvent.change(card.querySelector('input[type="password"]') as HTMLInputElement, {
      target: { value: 'placeholder-not-a-password' },
    });
    fireEvent.click(within(card).getByRole('button', { name: 'Check and connect' }));
    await waitFor(() => expect(grantPassword).toHaveBeenCalledTimes(1));

    // Their own page, read again, with nothing left of the steps.
    await progressTitle();
    await answered();
    expect(steps()).toBeNull();
    expect(viewRead.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(document.querySelector('[data-progress-link]')).toBeNull();
    expect(document.body.textContent).not.toContain('Every account is connected');
    expect(document.querySelector('[data-to-asking]')).toBeNull();
  });
});

// §8.4 (D4): the person's own stop is never undone by a page that asks by
// itself. The server lists the account they stopped with why it has no
// button; the page then draws none, and what else waits decides the rest.
describe('with an account they stopped themselves', () => {
  const WHY =
    'You stopped the copying for this account. This page asks nothing for it. Want to continue later? Ask the person who sent you the link.';
  const stoppedOne = account('anna@gmail.com', { stopped: true, notReady: { reason: WHY, reasonNl: 'U heeft het kopiëren voor dit account gestopt.' } });
  const mailbox = account('anna@old.example', {
    ref: 'ref-old-mail',
    way: 'password',
    provider: 'imap',
    scope: null,
    server: { hosts: ['imap.old.example'], published: false, domains: ['old.example'] },
    fields: [
      { key: 'host', labelKey: 'account.host', who: 'owner', secret: false, value: 'imap.old.example' },
      { key: 'username', labelKey: 'account.username', who: 'owner', secret: false, value: 'anna@old.example' },
      { key: 'password', labelKey: 'account.password', who: 'person', secret: true },
    ],
    tries: { left: 5, locked: false },
  });

  it('is their page when that is the only one: nothing waits, so nothing is asked', async () => {
    viewRead.mockResolvedValue(page(0, { accounts: [{ ref: 'acct-1', grant: { state: 'none' } }] }));
    open();
    await progressTitle();
    await answered();
    expect(steps()).toBeNull();
    expect(grantRead).not.toHaveBeenCalled();
    expect(document.querySelector('[data-to-asking]')).toBeNull();
  });

  it('lists it without a button and says why, beside the one that still waits', async () => {
    viewRead.mockResolvedValue(page(1));
    grantRead.mockResolvedValue(subject([stoppedOne, mailbox]));
    open();
    // Nothing on the link is connected, so the first screen asks whether they were told.
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, that is right' }));
    expect(await screen.findByText(WHY)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect anna@gmail.com' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect anna@old.example' })).toBeInTheDocument();
  });

  it('turns into their page once the one that still waited is connected here: the stopped one holds nothing up', async () => {
    viewRead.mockResolvedValueOnce(page(1)).mockResolvedValue(page(0, { justConnected: true }));
    grantRead.mockResolvedValue(subject([stoppedOne, mailbox]));
    grantPassword.mockResolvedValue({ kind: 'connected', faces: ['email'], progressUrl: `https://app.example/link/${LINK}` });
    open();
    // Nothing on the link is connected, so the first screen asks whether they were told.
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, that is right' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Connect anna@old.example' }));
    const card = (await screen.findByRole('heading', { level: 2, name: 'anna@old.example' })).closest('section') as HTMLElement;
    fireEvent.change(card.querySelector('input[type="password"]') as HTMLInputElement, {
      target: { value: 'placeholder-not-a-password' },
    });
    fireEvent.click(within(card).getByRole('button', { name: 'Check and connect' }));
    await waitFor(() => expect(grantPassword).toHaveBeenCalledTimes(1));
    await progressTitle();
    await answered();
    expect(steps()).toBeNull();
  });
});

// §8.4 (D4, the owner's answer (a)): when a connection stopped by itself,
// the person's own link offers the same steps again for that account. Nobody
// has to make or send anything, and the page does not say that anybody asks.
describe('with a connection that stopped by itself', () => {
  /** Their page: the sign-in to the Google account ended, and the link asks for it again. */
  const endedPage = (over: Record<string, unknown> = {}) =>
    page(1, {
      asks: { until: IN_A_MONTH, accounts: 1, again: 1 },
      migrations: [
        {
          from: 'gmail',
          to: 'soverin',
          state: 'active' as const,
          started: true,
          domains: [{ ...row, state: 'failed' as const, lastErrorCategory: 'auth_expired', failedSide: 'source' }],
          account: 'acct-1',
        },
      ],
      ...over,
    });
  const ended = account('anna@gmail.com', { granted: true, again: true, ended: true });

  afterEach(() => {
    stage.alpha = false;
  });

  it('says on their page that it stopped and that it is mended here, with the press to it', async () => {
    viewRead.mockResolvedValue(endedPage());
    open('en', `/link/${LINK}/progress`);
    await progressTitle();
    const line = await stillWaiting();
    expect(document.body.textContent).toContain(
      'The connection to your Google account has stopped. You can connect it again on this page.',
    );
    expect(document.body.textContent).not.toContain('can send you a new link');
    expect(within(line).getByText('1 account must be connected again.')).toBeInTheDocument();
    expect(within(line).getByRole('link', { name: 'Connect it again' })).toHaveAttribute('href', `/link/${LINK}`);
    expect(within(line).queryByText(/not connected yet/)).not.toBeInTheDocument();
  });

  it('says it of several, and in the plain words when one was never connected too', async () => {
    viewRead.mockResolvedValue(endedPage({ asks: { until: IN_A_MONTH, accounts: 3, again: 3 } }));
    open('en', `/link/${LINK}/progress`);
    let line = await stillWaiting();
    expect(within(line).getByText('3 accounts must be connected again.')).toBeInTheDocument();
    expect(within(line).getByRole('link', { name: 'Connect them again' })).toBeInTheDocument();
    cleanup();

    viewRead.mockResolvedValue(endedPage({ asks: { until: IN_A_MONTH, accounts: 2, again: 1 } }));
    open('en', `/link/${LINK}/progress`);
    line = await stillWaiting();
    expect(within(line).getByText('2 accounts are not connected yet.')).toBeInTheDocument();
    expect(within(line).getByRole('link', { name: 'Connect them now' })).toBeInTheDocument();
  });

  it('opens on the steps, which say that the connection stopped, and not that anybody asks', async () => {
    viewRead.mockResolvedValue(endedPage());
    grantRead.mockResolvedValue(subject([ended]));
    open();
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() =>
      expect(document.body.textContent).toContain(
        'The connection to this account has stopped. Connect it again, and the copying carries on.',
      ),
    );
    expect(document.body.textContent).not.toContain('asks you to connect it again');
  });

  it('says Google’s own reason during the Alpha, in the plan’s words', async () => {
    stage.alpha = true;
    viewRead.mockResolvedValue(endedPage());
    grantRead.mockResolvedValue(subject([ended]));
    open();
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() =>
      expect(document.body.textContent).toContain(
        'Google asks for your permission again. During the Alpha that happens about once a week.',
      ),
    );
  });

  it('says it in Dutch, with u and with je', async () => {
    viewRead.mockResolvedValue(endedPage());
    open('nl', `/link/${LINK}/progress`);
    const line = await stillWaiting();
    expect(document.body.textContent).toContain(
      'De verbinding met uw Google-account is gestopt. U kunt het op deze pagina opnieuw verbinden.',
    );
    expect(within(line).getByText('1 account moet opnieuw worden verbonden.')).toBeInTheDocument();
    expect(within(line).getByRole('link', { name: 'Opnieuw verbinden' })).toBeInTheDocument();
    cleanup();

    viewRead.mockResolvedValue(endedPage({ language: 'nl', register: 'informal' }));
    open('nl', `/link/${LINK}/progress`);
    await stillWaiting();
    expect(document.body.textContent).toContain(
      'De verbinding met je Google-account is gestopt. Je kunt het op deze pagina opnieuw verbinden.',
    );
  });

  it('keeps the old sentence on a progress link sent before, which cannot ask', async () => {
    viewRead.mockResolvedValue(endedPage({ asks: undefined }));
    open('en', `/link/${LINK}/progress`);
    await progressTitle();
    await answered();
    expect(document.body.textContent).toContain('can send you a new link');
  });
});

describe('a link that cannot be used', () => {
  it('says so once, as the progress page does, and asks the other door nothing', async () => {
    viewRead.mockRejectedValue({ response: { status: 401, data: { error: 'link_unusable', message: 'This link no longer works.' } } });
    open();
    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0));
    expect(grantRead).not.toHaveBeenCalled();
    expect(steps()).toBeNull();
  });
});

describe('everything on one page, under the same address', () => {
  it('opens under the one link, and goes back to it', async () => {
    viewRead.mockResolvedValue(page(2, { accounts: [], migrations: [] }));
    grantRead.mockResolvedValue(subject([account('anna@gmail.com'), account('anna@work.example')]));
    open('en', `/link/${LINK}/all`);
    const back = await waitFor(() => {
      const found = document.querySelector<HTMLAnchorElement>('[data-back]');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(back.getAttribute('href')).toBe(`/link/${LINK}`);
  });

  it('is offered from the steps at the one link’s own address', async () => {
    viewRead.mockResolvedValue(page(2, { accounts: [], migrations: [] }));
    grantRead.mockResolvedValue(subject([account('anna@gmail.com'), account('anna@work.example')]));
    open();
    const offered = await waitFor(() => {
      const found = document.querySelector<HTMLAnchorElement>('[data-one-page-link]');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(offered.getAttribute('href')).toBe(`/link/${LINK}/all`);
  });
});
