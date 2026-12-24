// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A SAVED ACCOUNT'S ADDRESS, PUT RIGHT WHERE IT IS RECONNECTED (2026-12-24;
 * workplan 0108 T8 (e)).
 *
 * The panel of *Reconnect* and *Replace credentials* had a box for the
 * username that changed nothing for some accounts and, for others, moved every
 * migration on them to another login without a word. The server judges it now
 * (`apps/api/src/routes/saved-address.ts`). What the page owes the person is
 * pinned here, in English and in Dutch:
 *
 * - the panel opens with what the account is saved as, for every kind: a DAV
 *   login and a Microsoft 365 tenant came up empty, and had to be typed again;
 * - another address in the box is said under it, with when that is possible,
 *   and nothing is said while it is the same one;
 * - the provider's window is asked for the address in the box, and what is
 *   sent is that address;
 * - a refusal is the server's own sentence, in the reader's language, with the
 *   panel still open; and once it is stored, the page says what the account is
 *   saved as now;
 * - a Microsoft account's own app takes its directory along: its box is in the
 *   fold beside that app's pair, and empty means as it was.
 */

import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';
import { AxiosError, type AxiosResponse } from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { credentialFieldsFor, wizardTypeForConnectionKind } from '@openmig/shared';
import type { ConnectionSummary } from '../services/mapping-service.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

const { list, rotate, providerClients, googleAuthorize, microsoftAuthorize } = vi.hoisted(() => ({
  list: vi.fn(),
  rotate: vi.fn(),
  providerClients: vi.fn(),
  googleAuthorize: vi.fn(),
  microsoftAuthorize: vi.fn(),
}));

vi.mock('../services/mapping-service', () => ({
  connectionsApi: { list, test: vi.fn(), rotate, remove: vi.fn(), add: vi.fn() },
  providerClientsApi: { get: providerClients },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
  mappingApi: { googleAuthorize, dropboxAuthorize: vi.fn(), microsoftAuthorize },
}));

import Connections from './Connections.tsx';

type Locale = 'en' | 'nl';
const LOCALES: ReadonlyArray<Locale> = ['en', 'nl'];

/** A string with what goes in it, read without the compiler's help, so a missing one fails here. */
const words = (locale: Locale, key: string, vars: Record<string, string> = {}): string => {
  const s = (STRINGS[locale] as { readonly [key: string]: string })[key];
  expect(s, `${locale} has no '${key}'`).toBeTruthy();
  return Object.entries(vars).reduce((text, [k, v]) => text.split(`{${k}}`).join(v), s as string);
};

const NAME = 'The family’s account';
const SAVED = 'ana@example.org';
const TYPED = 'anna@example.org';

const conn = (role: 'source' | 'target', kind: string, savedAs: Record<string, string>, knownValues: Record<string, string> = {}): ConnectionSummary => ({
  id: 'c1',
  role,
  kind,
  displayName: NAME,
  status: 'error',
  createdAt: '2026-08-01T10:00:00Z',
  usedByMigrations: 1,
  knownValues,
  savedAs,
});

function renderPage(locale: Locale) {
  globalThis.localStorage.setItem('ownpace.locale', locale);
  const answer = { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' };
  providerClients.mockResolvedValue(answer);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['provider-clients'], answer);
  return render(
    <LocaleProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Connections />
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

/** Open the row's panel, by whichever of its two names the row has. */
const openPanel = async (locale: Locale): Promise<HTMLElement> => {
  const row = (await screen.findByText(NAME)).closest('li') as HTMLElement;
  const either = [words(locale, 'connections.reconnect'), words(locale, 'connections.rotate')];
  fireEvent.click(within(row).getAllByRole('button').find((b) => either.includes(b.textContent ?? ''))!);
  await within(row).findByRole('button', { name: words(locale, 'connections.rotate.save') });
  return row;
};
const boxFor = (row: HTMLElement, locale: Locale, role: 'source' | 'target', kind: string, key: string): HTMLInputElement => {
  const field = credentialFieldsFor(role, wizardTypeForConnectionKind(kind)).find((f) => f.key === key);
  expect(field, `${kind} has no '${key}' field`).toBeDefined();
  return within(row).getByLabelText(words(locale, field!.labelKey)) as HTMLInputElement;
};
const type = (box: HTMLInputElement, value: string) => fireEvent.change(box, { target: { value } });
const save = (row: HTMLElement, locale: Locale) =>
  fireEvent.click(within(row).getByRole('button', { name: words(locale, 'connections.rotate.save') }));
const refusal = (status: number, data: unknown) =>
  new AxiosError('refused', 'ERR', undefined, undefined, { status, data, statusText: '', headers: {}, config: {} as never } as AxiosResponse);

let opened: MockInstance<typeof window.open>;
beforeEach(() => {
  vi.clearAllMocks();
  googleAuthorize.mockResolvedValue({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=s' });
  microsoftAuthorize.mockResolvedValue({ url: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?state=s' });
  rotate.mockResolvedValue({ ok: true, rotated: true, detail: 'Listed 3 calendars.' });
  const popup = { location: { href: 'about:blank' }, closed: false, close: vi.fn() };
  opened = vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
});
afterEach(() => {
  opened.mockRestore();
  cleanup();
  globalThis.localStorage.removeItem('ownpace.locale');
});

describe('the panel opens with what the account is saved as', () => {
  it.each([
    ['source', 'google', { username: SAVED }],
    ['source', 'imap', { username: SAVED }],
    ['source', 'caldav', { username: SAVED }],
    ['source', 'o365', { username: SAVED, tenantId: 'contoso.example' }],
    ['source', 'box', { userId: '12345' }],
    ['target', 'nextcloud', { username: SAVED }],
    ['target', 'jmap', { username: SAVED }],
  ] as const)('%s %s', async (role, kind, savedAs) => {
    list.mockResolvedValue([conn(role, kind, savedAs)]);
    renderPage('en');
    const row = await openPanel('en');
    for (const [key, value] of Object.entries(savedAs)) {
      expect(boxFor(row, 'en', role, kind, key), key).toHaveValue(value);
    }
  });
});

describe.each(LOCALES)('another address typed in its place (%s)', (locale) => {
  const line = (to: string) => words(locale, 'connections.address.becomes', { from: SAVED, to });

  it('is said under the box while it is another one, and not while it is the same', async () => {
    list.mockResolvedValue([conn('target', 'nextcloud', { username: SAVED })]);
    renderPage(locale);
    const row = await openPanel(locale);
    const box = boxFor(row, locale, 'target', 'nextcloud', 'username');
    expect(within(row).queryByText(line(SAVED))).toBeNull();
    type(box, TYPED);
    const said = within(row).getByText(line(TYPED));
    // Read with the box, not only seen beside it.
    expect(box).toHaveAccessibleDescription(line(TYPED));
    for (const same of [SAVED, 'Ana@Example.org', ` ${SAVED} `, '']) {
      type(box, same);
      expect(said.isConnected && within(row).queryByText(/ana@example\.org.+anna@example\.org/), same).toBeFalsy();
      expect(box).not.toHaveAccessibleDescription();
    }
  });

  it('is asked of the provider’s window and sent with what it hands back, and then said to be the account’s', async () => {
    list.mockResolvedValue([conn('source', 'google', { username: SAVED }, { username: SAVED })]);
    renderPage(locale);
    const row = await openPanel(locale);
    type(boxFor(row, locale, 'source', 'google', 'username'), TYPED);
    // Here the provider can say that both are one account, and that is said too.
    expect(within(row).getByText(words(locale, 'connections.address.becomes.signIn', { from: SAVED, to: TYPED }))).toBeVisible();
    const connect = within(row).getByRole('button', { name: words(locale, 'account.google.connect') });
    await waitFor(() => expect(connect).toBeEnabled());
    fireEvent.click(connect);
    await waitFor(() => expect(googleAuthorize).toHaveBeenCalledTimes(1));
    expect(googleAuthorize.mock.calls[0]![0]).toMatchObject({ account: TYPED, connectionId: 'c1' });
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          data: { type: 'ownpace-google-consent', state: 's', refreshToken: '1//landed', same: true, named: TYPED, connectionId: 'c1' },
        }),
      );
    });
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    expect(rotate.mock.calls[0]![1]).toMatchObject({ username: TYPED, refreshToken: '1//landed' });
    expect(await within(row).findByText(words(locale, 'connections.address.changed', { to: TYPED }))).toBeVisible();
  });

  it('is refused in the server’s own words, with the panel open and the box as it was typed', async () => {
    const said = { en: 'This account is saved as ana@example.org, and …', nl: 'Dit account is opgeslagen als ana@example.org, en …' };
    rotate.mockRejectedValueOnce(refusal(409, { error: 'address_not_changed', message: said.en, messageNl: said.nl, fields: ['username'] }));
    list.mockResolvedValue([conn('target', 'nextcloud', { username: SAVED })]);
    renderPage(locale);
    const row = await openPanel(locale);
    type(boxFor(row, locale, 'target', 'nextcloud', 'username'), TYPED);
    save(row, locale);
    expect(await within(row).findByRole('alert')).toHaveTextContent(said[locale]);
    expect(boxFor(row, locale, 'target', 'nextcloud', 'username')).toHaveValue(TYPED);
    expect(within(row).queryByText(words(locale, 'connections.address.changed', { to: TYPED }))).toBeNull();
  });

  it('and nothing is said to have changed by a plain replacement', async () => {
    list.mockResolvedValue([conn('target', 'nextcloud', { username: SAVED })]);
    renderPage(locale);
    const row = await openPanel(locale);
    save(row, locale);
    expect(await within(row).findByRole('status')).toBeVisible();
    expect(row.textContent).not.toContain(words(locale, 'connections.address.changed', { to: SAVED }));
  });
});

describe.each(LOCALES)('a Microsoft account’s tenant (%s)', (locale) => {
  it('is said when it is another one, for an account read through an organisation’s own app', async () => {
    list.mockResolvedValue([conn('source', 'o365', { username: SAVED, tenantId: 'contoso.example' })]);
    renderPage(locale);
    const row = await openPanel(locale);
    const box = boxFor(row, locale, 'source', 'o365', 'tenantId');
    type(box, 'Contoso.Example');
    expect(box).not.toHaveAccessibleDescription();
    type(box, 'fabrikam.example');
    expect(box).toHaveAccessibleDescription(
      words(locale, 'connections.tenant.becomes', { from: 'contoso.example', to: 'fabrikam.example' }),
    );
  });

  it('has a box in the fold of one’s own app, empty, for an account that signs in', async () => {
    // Without it, an account whose tenant was stored in a form that is refused
    // now was told to fill in a box that was not there.
    list.mockResolvedValue([conn('source', 'microsoft', { username: SAVED }, { username: SAVED })]);
    renderPage(locale);
    const row = await openPanel(locale);
    const box = boxFor(row, locale, 'source', 'microsoft', 'tenantId');
    expect(box).toHaveValue('');
    const fold = box.closest('details');
    expect(fold).not.toBeNull();
    expect(fold).toBe(boxFor(row, locale, 'source', 'microsoft', 'clientId').closest('details'));
    type(boxFor(row, locale, 'source', 'microsoft', 'clientId'), 'own-client-id');
    type(boxFor(row, locale, 'source', 'microsoft', 'clientSecret'), 'own-secret');
    type(box, 'contoso.example');
    save(row, locale);
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    expect(rotate.mock.calls[0]![1]).toMatchObject({ username: SAVED, clientId: 'own-client-id', tenantId: 'contoso.example' });
  });
});
