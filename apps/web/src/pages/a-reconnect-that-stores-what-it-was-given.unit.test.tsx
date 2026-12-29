// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A RECONNECT THAT STORES WHAT IT WAS GIVEN (2026-12-23).
 *
 * *Reconnect*, then *Connect with Google*: the consent landed, and the page said
 * *"Consent received — saving and testing this connection."* It had saved
 * nothing. The token was in a box behind a fold, and the connection stayed as
 * dead as it was until somebody found a second button, *Check and replace*. A
 * tester whose Google connection ends every seven days meets that every week.
 *
 * What is pinned, for each provider whose consent lands in the page:
 *
 * - the consent that lands is stored and tested at once, with no second press,
 *   as a new account's is (`AccountForm`);
 * - when that fails the page says so, no longer says that it is saving, and
 *   offers what it offered before: the token in its box, and the button;
 * - **only the row that asked.** Every row with a consent button listens for
 *   the window's answer. Filling a hidden box on each of them was harmless;
 *   storing on each would give every Google account on the page one person's
 *   sign-in. The window is one per provider, so its answer is the last door's
 *   that sent it anywhere, by its button or by its link;
 * - a panel that was closed asks for nothing any more.
 */

import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { ConnectionSummary } from '../services/mapping-service.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

const { list, rotate, add, googleAuthorize, dropboxAuthorize, microsoftAuthorize } = vi.hoisted(() => ({
  list: vi.fn(),
  rotate: vi.fn(),
  add: vi.fn(),
  googleAuthorize: vi.fn(),
  dropboxAuthorize: vi.fn(),
  microsoftAuthorize: vi.fn(),
}));

const DEPLOYMENT = { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' } as const;

vi.mock('../services/mapping-service', () => ({
  connectionsApi: { list, test: vi.fn(), rotate, remove: vi.fn(), add },
  providerClientsApi: { get: vi.fn().mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' }) },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
  mappingApi: { googleAuthorize, dropboxAuthorize, microsoftAuthorize },
}));

import Connections from './Connections.tsx';

const CONSENT = {
  google: 'https://accounts.google.com/o/oauth2/v2/auth?x=1',
  dropbox: 'https://www.dropbox.com/oauth2/authorize?x=1',
  microsoft: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?x=1',
} as const;
type Provider = keyof typeof CONSENT;

/** The press an answer is for, here named after the account it was pressed for; a new one has no id. */
const pressFor = (connectionId: string | null | undefined): string => `for-${connectionId ?? 'a-new-account'}`;
/** The address the server gives a press, with the state that names it. */
const given = (provider: Provider) => async (asked: { readonly connectionId?: string }) => ({
  url: `${CONSENT[provider]}&state=${pressFor(asked.connectionId)}`,
});

const conn = (id: string, kind: string, over: Partial<ConnectionSummary> = {}): ConnectionSummary => ({
  id,
  role: 'source',
  kind,
  displayName: `Account ${id}`,
  status: 'error',
  createdAt: '2026-12-01T10:00:00Z',
  usedByMigrations: 1,
  knownValues: { username: `${id}@example.org` },
  ...over,
});

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['provider-clients'], DEPLOYMENT);
  render(
    <LocaleProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Connections />
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

const rowOf = async (id: string): Promise<HTMLElement> => (await screen.findByText(`Account ${id}`)).closest('li') as HTMLElement;

/** Press the row's Reconnect: opens its panel, or closes it. */
const toggle = async (id: string): Promise<HTMLElement> => {
  const row = await rowOf(id);
  fireEvent.click(within(row).getByRole('button', { name: STRINGS.en['connections.reconnect'] }));
  return row;
};

/** Press *Connect with …* in the row's open panel, and wait until the server was asked. */
const connect = async (row: HTMLElement, provider: Provider): Promise<void> => {
  const ask = { google: googleAuthorize, dropbox: dropboxAuthorize, microsoft: microsoftAuthorize }[provider];
  const before = ask.mock.calls.length;
  const button = within(row).getByRole('button', { name: STRINGS.en[`account.${provider}.connect`] });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(ask).toHaveBeenCalledTimes(before + 1));
};

/**
 * The provider's window hands its answer back to the page that opened it: the
 * named account's, for the press that was for this saved account, or for a new
 * one (null).
 */
const lands = (provider: Provider, connectionId: string | null, refreshToken = 'given-now') =>
  act(async () => {
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: {
          type: `ownpace-${provider}-consent`,
          state: pressFor(connectionId),
          refreshToken,
          same: true,
        },
      }),
    );
  });

const SAVING = STRINGS.en['account.consent.received'];
const CHECK_AND_REPLACE = STRINGS.en['connections.rotate.save'];

let opened: MockInstance<typeof window.open>;

beforeEach(() => {
  vi.clearAllMocks();
  googleAuthorize.mockImplementation(given('google'));
  dropboxAuthorize.mockImplementation(given('dropbox'));
  microsoftAuthorize.mockImplementation(given('microsoft'));
  rotate.mockResolvedValue({ ok: true, rotated: true, detail: 'Listed 3 folders.' });
  const popup = { location: { href: 'about:blank' }, closed: false, close: vi.fn() };
  opened = vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
});
afterEach(() => {
  opened.mockRestore();
  cleanup();
});

describe('a consent that lands on Reconnect is stored and tested at once', () => {
  it.each([
    ['google', 'google'],
    ['gmail', 'google'],
    ['google_drive', 'google'],
    ['dropbox', 'dropbox'],
    ['microsoft', 'microsoft'],
  ] as const)('a %s row, with no second press', async (kind, provider) => {
    list.mockResolvedValue([conn('one', kind)]);
    renderPage();
    const row = await toggle('one');
    await connect(row, provider);
    expect(rotate, 'stored before anything was given').not.toHaveBeenCalled();
    list.mockClear();

    await lands(provider, 'one');

    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    expect(rotate.mock.calls[0]![0]).toBe('one');
    expect(rotate.mock.calls[0]![1]).toMatchObject({ username: 'one@example.org', refreshToken: 'given-now' });
    // Done: the panel is closed, what the test found is said, and the row is read again.
    await waitFor(() => expect(screen.queryByRole('button', { name: CHECK_AND_REPLACE })).toBeNull());
    expect(await screen.findByText('Listed 3 folders.')).toBeVisible();
    expect(list).toHaveBeenCalled();
  });

  it('says that it is saving while it is, and not before', async () => {
    let answer: (a: unknown) => void = () => {};
    rotate.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    list.mockResolvedValue([conn('one', 'google')]);
    renderPage();
    await connect(await toggle('one'), 'google');
    expect(screen.queryByText(SAVING)).toBeNull();
    await lands('google', 'one');
    expect(await screen.findByText(SAVING)).toBeVisible();
    await act(async () => answer({ ok: true, rotated: true, detail: 'Listed 3 folders.' }));
    expect(screen.queryByText(SAVING)).toBeNull();
  });
});

describe('when it could not be stored', () => {
  it.each([
    ['the test refused it', () => rotate.mockResolvedValue({ ok: false, rotated: false, reason: 'Google refused this sign-in.' }), 'Google refused this sign-in.'],
    ['the request itself failed', () => rotate.mockRejectedValue(new Error('Network Error')), undefined],
  ] as const)('says so and offers what it offered: %s', async (_what, given, sentence) => {
    given();
    list.mockResolvedValue([conn('one', 'google')]);
    renderPage();
    const row = await toggle('one');
    await connect(row, 'google');
    await lands('google', 'one');

    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    if (sentence !== undefined) expect(await within(row).findByText(sentence)).toBeVisible();
    // Said to a screen reader too: nothing was pressed to be told it by.
    expect(await within(row).findByRole('alert')).toBeVisible();
    // No longer *saving and testing*: that is over, and it did not work.
    await waitFor(() => expect(within(row).queryByText(SAVING)).toBeNull());
    // The token is where it was put, and the button sends it again.
    expect(within(row).getByDisplayValue('given-now')).toBeTruthy();
    fireEvent.click(within(row).getByRole('button', { name: CHECK_AND_REPLACE }));
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(2));
    expect(rotate.mock.calls[1]![1]).toMatchObject({ refreshToken: 'given-now' });
  });
});

describe('only the row that asked hears the answer', () => {
  it('stores it on that account alone, with another Google row’s panel open beside it', async () => {
    list.mockResolvedValue([conn('hers', 'google'), conn('his', 'google'), conn('mail', 'gmail')]);
    renderPage();
    const his = await toggle('his');
    const hers = await toggle('hers');
    await connect(hers, 'google');
    await lands('google', 'hers', 'her-sign-in');

    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    expect(rotate.mock.calls[0]![0]).toBe('hers');
    expect(within(his).queryByDisplayValue('her-sign-in'), 'her sign-in is in his box').toBeNull();
    expect(within(his).queryByText(SAVING)).toBeNull();
  });

  it('is the one the answer names, with another one’s asked before it', async () => {
    list.mockResolvedValue([conn('hers', 'google'), conn('his', 'google')]);
    renderPage();
    await connect(await toggle('hers'), 'google');
    await connect(await toggle('his'), 'google');
    await lands('google', 'his', 'his-sign-in');
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    expect(rotate.mock.calls[0]![0]).toBe('his');
  });

  it('is the one whose link was tapped, where the browser opened no window', async () => {
    opened.mockReturnValue(null);
    list.mockResolvedValue([conn('hers', 'google'), conn('his', 'google')]);
    renderPage();
    const hers = await toggle('hers');
    await connect(hers, 'google');
    const link = await within(hers).findByRole('link', { name: /accounts\.google\.com/ });
    await connect(await toggle('his'), 'google');
    fireEvent.click(link);
    await lands('google', 'hers', 'her-sign-in');
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    expect(rotate.mock.calls[0]![0]).toBe('hers');
  });

  /** The form for a new account, on Gmail, ready for its own consent. */
  const aNewAccount = async (): Promise<HTMLElement> => {
    fireEvent.click(screen.getByRole('button', { name: STRINGS.en['connections.add'] }));
    const form = (await screen.findByRole('region', { name: STRINGS.en['connections.add'] })) as HTMLElement;
    fireEvent.click(within(form).getByRole('button', { name: STRINGS.en['account.moreWays'] }));
    fireEvent.click(within(form).getByRole('button', { name: /^Gmail/ }));
    fireEvent.change(within(form).getByPlaceholderText('someone@example.com'), { target: { value: 'new@example.org' } });
    return form;
  };

  it('is not the form for a new account, open on the same page', async () => {
    list.mockResolvedValue([conn('hers', 'google')]);
    renderPage();
    const hers = await toggle('hers');
    await aNewAccount();
    await connect(hers, 'google');
    await lands('google', 'hers');
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    expect(add, 'a second account was made of the same sign-in').not.toHaveBeenCalled();
  });

  it('nor is a new account’s consent any row’s: it keeps its form, and stores as it did', async () => {
    add.mockResolvedValue({ ok: true, id: 'new', detail: 'reachable' });
    list.mockResolvedValue([conn('hers', 'google')]);
    renderPage();
    await toggle('hers');
    await connect(await aNewAccount(), 'google');
    await lands('google', null, 'new-sign-in');
    await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
    expect(add.mock.calls[0]![0]).toMatchObject({ type: 'gmail', values: { username: 'new@example.org', refreshToken: 'new-sign-in' } });
    expect(rotate, 'the new account’s sign-in was stored on an account that exists').not.toHaveBeenCalled();
  });

  it('stores one answer once', async () => {
    list.mockResolvedValue([conn('one', 'google')]);
    rotate.mockResolvedValue({ ok: false, rotated: false, reason: 'refused' });
    renderPage();
    await connect(await toggle('one'), 'google');
    await lands('google', 'one');
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    await lands('google', 'one');
    expect(rotate).toHaveBeenCalledTimes(1);
  });

  it('is nobody once the panel was closed', async () => {
    list.mockResolvedValue([conn('one', 'google')]);
    renderPage();
    await connect(await toggle('one'), 'google');
    await toggle('one');
    await lands('google', 'one');
    expect(rotate).not.toHaveBeenCalled();
  });
});
