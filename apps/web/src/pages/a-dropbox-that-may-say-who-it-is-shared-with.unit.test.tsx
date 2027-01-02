// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DROPBOX THAT MAY SAY WHO IT IS SHARED WITH (workplan 0055 T6; the owner,
 * 2027-01-01).
 *
 * Who somebody shares with has a permission of its own at Dropbox, and Dropbox
 * refuses the whole sign-in when it is asked for and the app's console does not
 * carry it. So beside *Connect with Dropbox* there is a tick box, and what it
 * would cost to get wrong is pinned here:
 *
 *  - it is off, on an account that is there and on one that is added, and
 *    whoever leaves it alone is asked what they were always asked;
 *  - ticked, and only then, the press says so to the server;
 *  - Google and Microsoft have none;
 *  - a panel that is closed and opened again starts with it off;
 *  - the Sharing page's link opens THIS account's *Reconnect* with the box
 *    ticked and the reader on it, once, and no other account's;
 *  - and an account that its own person signed in to has no *Reconnect*, so a
 *    link to it opens nothing.
 */

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { ConnectionSummary } from '../services/mapping-service.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { allowSharingPage } from '../services/allow-sharing-link.ts';

const { list, dropboxAuthorize } = vi.hoisted(() => ({ list: vi.fn(), dropboxAuthorize: vi.fn() }));
vi.mock('../services/mapping-service', () => ({
  connectionsApi: { list, test: vi.fn(), rotate: vi.fn(), remove: vi.fn(), add: vi.fn() },
  providerClientsApi: { get: vi.fn().mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' }) },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
  mappingApi: { googleAuthorize: vi.fn(), dropboxAuthorize, microsoftAuthorize: vi.fn() },
}));

import Connections from './Connections.tsx';

/** The words, as they were decided. */
const BOX = {
  nl: { says: 'Ownpace mag ook lezen met wie ik mappen en bestanden deel', hint: 'Alleen lezen. Dan staat het straks in uw deel-checklist.' },
  en: { says: 'Ownpace may also read who I share folders and files with', hint: 'Read-only. It will then be in your sharing checklist.' },
} as const;

const conn = (id: string, kind: string, over: Partial<ConnectionSummary> = {}): ConnectionSummary => ({
  id,
  role: 'source',
  kind,
  displayName: `Account ${id}`,
  status: 'connected',
  createdAt: '2026-12-01T10:00:00Z',
  usedByMigrations: 1,
  knownValues: { username: `${id}@example.org` },
  ...over,
});

function open(at = '/connections', locale: 'en' | 'nl' = 'en'): void {
  window.localStorage.setItem('ownpace.locale', locale);
  render(
    <LocaleProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[at]}>
          <Connections />
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}
const rowOf = async (id: string) => within((await screen.findByText(`Account ${id}`)).closest('li') as HTMLElement);
const reconnect = async (id: string) => fireEvent.click((await rowOf(id)).getByRole('button', { name: /^(Reconnect|Opnieuw verbinden)$/ }));
const boxIn = async (id: string) => (await rowOf(id)).queryByRole('checkbox', { name: /Ownpace m(ay|ag)/ });
const press = async (id: string) => {
  const button = (await rowOf(id)).getByRole('button', { name: 'Connect with Dropbox' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(dropboxAuthorize).toHaveBeenCalled());
  return dropboxAuthorize.mock.calls[dropboxAuthorize.mock.calls.length - 1]![0] as Record<string, unknown>;
};

let opened: MockInstance<typeof window.open>;
beforeEach(() => {
  vi.clearAllMocks();
  dropboxAuthorize.mockResolvedValue({ url: 'https://www.dropbox.com/oauth2/authorize?state=s', redirectUri: 'r' });
  opened = vi.spyOn(window, 'open').mockReturnValue({ location: { href: '' }, closed: false, close: vi.fn() } as unknown as Window);
  list.mockResolvedValue([
    conn('one', 'dropbox'),
    conn('two', 'dropbox'),
    conn('three', 'google'),
    conn('four', 'microsoft'),
    conn('five', 'dropbox', { connectedBy: { personId: 'p-1', name: 'Bram' } as ConnectionSummary['connectedBy'] }),
  ]);
});
afterEach(() => {
  cleanup();
  opened.mockRestore();
  window.localStorage.removeItem('ownpace.locale');
});

describe('the choice beside Connect with Dropbox', () => {
  it.each(['nl', 'en'] as const)('is there in the words that were decided, and off, in %s', async (locale) => {
    open('/connections', locale);
    await reconnect('one');
    const box = (await rowOf('one')).getByRole('checkbox', { name: BOX[locale].says });
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription(BOX[locale].hint);
  });

  it('left alone, asks Dropbox what it always asked', async () => {
    open();
    await reconnect('one');
    expect(await press('one')).toEqual({ account: 'one@example.org', connectionId: 'one', locale: 'en' });
  });

  it('ticked, says so, and only for that press’s account', async () => {
    open();
    await reconnect('one');
    await reconnect('two');
    fireEvent.click((await boxIn('one'))!);
    expect(await boxIn('two')).not.toBeChecked();
    expect(await press('one')).toEqual({ account: 'one@example.org', connectionId: 'one', readSharing: true, locale: 'en' });
  });

  it('is off on the form for a new account too, where it can be ticked at once', async () => {
    open();
    fireEvent.click(await screen.findByText('Add an account'));
    fireEvent.click(screen.getByRole('button', { name: /^Dropbox/ }));
    fireEvent.change(screen.getByPlaceholderText(/@/), { target: { value: 'ada@example.org' } });
    const box = await screen.findByRole('checkbox', { name: BOX.en.says });
    expect(box).not.toBeChecked();
    const button = screen.getByRole('button', { name: 'Connect with Dropbox' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(dropboxAuthorize).toHaveBeenCalledTimes(1));
    expect(dropboxAuthorize.mock.calls[0]![0]).toEqual({ account: 'ada@example.org', locale: 'en' });
    fireEvent.click(box);
    fireEvent.click(button);
    await waitFor(() => expect(dropboxAuthorize).toHaveBeenCalledTimes(2));
    expect(dropboxAuthorize.mock.calls[1]![0]).toEqual({ account: 'ada@example.org', readSharing: true, locale: 'en' });
  });

  it('is off again in a panel that was closed', async () => {
    open();
    await reconnect('one');
    fireEvent.click((await boxIn('one'))!);
    expect(await boxIn('one')).toBeChecked();
    await reconnect('one');
    expect(await boxIn('one')).toBeNull();
    await reconnect('one');
    expect(await boxIn('one')).not.toBeChecked();
  });

  it('is Dropbox’s alone', async () => {
    open();
    await reconnect('three');
    await reconnect('four');
    expect(await boxIn('three')).toBeNull();
    expect(await boxIn('four')).toBeNull();
  });
});

describe('the way from the Sharing page', () => {
  it('opens this account’s Reconnect with the box ticked, and the reader on it, and no other’s', async () => {
    open(allowSharingPage('two'));
    await waitFor(async () => expect(await boxIn('two')).toBeChecked());
    await waitFor(async () => expect(await boxIn('two')).toHaveFocus());
    expect(await boxIn('one')).toBeNull();
    expect(await press('two')).toMatchObject({ connectionId: 'two', readSharing: true });
  });

  it('once: whoever unticks it, or closes the panel, has decided', async () => {
    open(allowSharingPage('two'));
    await waitFor(async () => expect(await boxIn('two')).toBeChecked());
    fireEvent.click((await boxIn('two'))!);
    expect(await press('two')).not.toHaveProperty('readSharing');
    await reconnect('two');
    expect(await boxIn('two')).toBeNull();
    await reconnect('two');
    expect(await boxIn('two')).not.toBeChecked();
  });

  it('opens nothing on an account that its own person signed in to: it has no Reconnect', async () => {
    open(allowSharingPage('five'));
    await rowOf('five');
    await waitFor(() => expect(list).toHaveBeenCalled());
    expect(await boxIn('five')).toBeNull();
    expect((await rowOf('five')).queryByRole('button', { name: 'Connect with Dropbox' })).toBeNull();
  });
});
