// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A SIGN-IN THAT WAS SOMEBODY ELSE'S, AS THE PAGE HEARS IT (2026-12-23;
 * workplan 0108 T8 (e)).
 *
 * *Connect with …* took whatever came back from the provider's window and
 * saved it under the address in the form. Whoever prepared a relative's move
 * in a browser of their own could save their own sign-in under the relative's
 * address, and nothing on the page said so.
 *
 * Now the server compares (`apps/api/src/routes/migrations/own-sign-in.ts`),
 * and the window hands the page one of three answers. What is pinned, at the
 * form for a new account and at a row's *Reconnect*, for each provider:
 *
 * - the press names the account, and *Reconnect* the saved one it is for;
 * - **another account**: the page says the server's sentence, in the reader's
 *   language, and stores nothing;
 * - **the named account**: stored at once under that name, whatever was typed
 *   into the box while the window was open;
 * - **nobody can tell**: nothing is stored until the person presses the form's
 *   own button, and the page says whose sign-in it is, or that the provider
 *   did not say. Where they do not press it, the sign-in goes with the
 *   question, and that button cannot store it later;
 * - with several accounts open on the same page, each takes the answer to its
 *   own press and no other's (`an-answer-that-names-its-press`);
 * - a *Test* that finds another account's sign-in says so, and one on an
 *   account without an address of its own says whose it is.
 */

import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import React from 'react';
import type { ConnectionSummary } from '../services/mapping-service.ts';
import { LocaleProvider, type Locale, type StringKey } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

const { list, rotate, add, test, googleAuthorize, dropboxAuthorize, microsoftAuthorize } = vi.hoisted(() => ({
  list: vi.fn(),
  rotate: vi.fn(),
  add: vi.fn(),
  test: vi.fn(),
  googleAuthorize: vi.fn(),
  dropboxAuthorize: vi.fn(),
  microsoftAuthorize: vi.fn(),
}));

const DEPLOYMENT = { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' } as const;

vi.mock('../services/mapping-service', () => ({
  connectionsApi: { list, test, rotate, remove: vi.fn(), add },
  providerClientsApi: { get: vi.fn().mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' }) },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
  mappingApi: { googleAuthorize, dropboxAuthorize, microsoftAuthorize },
}));

import Connections from './Connections.tsx';
import { AccountForm } from '../components/AccountForm.tsx';

const PROVIDERS = ['google', 'microsoft', 'dropbox'] as const;
type Provider = (typeof PROVIDERS)[number];
const NAME: Readonly<Record<Provider, string>> = { google: 'Google', microsoft: 'Microsoft', dropbox: 'Dropbox' };
/** The provider's card as a new account's form is picked, by its name on the page. */
const CARD: Readonly<Record<Provider, { type: string; name: RegExp }>> = {
  google: { type: 'gmail', name: /^Gmail/ },
  microsoft: { type: 'microsoft', name: /^Microsoft/ },
  dropbox: { type: 'dropbox', name: /^Dropbox/ },
};
const CONSENT: Readonly<Record<Provider, string>> = {
  google: 'https://accounts.google.com/o/oauth2/v2/auth?x=1',
  dropbox: 'https://www.dropbox.com/oauth2/authorize?x=1',
  microsoft: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?x=1',
};
const ask: Readonly<Record<Provider, typeof googleAuthorize>> = {
  google: googleAuthorize,
  dropbox: dropboxAuthorize,
  microsoft: microsoftAuthorize,
};

const NAMED = 'anna@example.org';
const SELF = 'kim@example.org';
const TOKEN = 'given-by-the-window';
const REFUSED = {
  message: `You signed in as ${SELF}, but the username you filled in is ${NAMED}.`,
  messageNl: `U hebt zich aangemeld als ${SELF}, maar als gebruikersnaam hebt u ${NAMED} ingevuld.`,
};

/** A page sentence with its blanks filled in, as the reader meets it. */
const said = (locale: Locale, key: StringKey, vars: Record<string, string> = {}): string =>
  Object.entries(vars).reduce((text, [k, v]) => text.split(`{${k}}`).join(v), STRINGS[locale][key]);

const conn = (kind: string, over: Partial<ConnectionSummary> = {}): ConnectionSummary => ({
  id: 'the-saved-account',
  role: 'source',
  kind,
  displayName: 'Anna’s account',
  status: 'connected',
  createdAt: '2026-12-01T10:00:00Z',
  usedByMigrations: 1,
  knownValues: { username: NAMED },
  ...over,
});

function shown(what: React.ReactNode, locale: Locale): void {
  window.localStorage.setItem('ownpace.locale', locale);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['provider-clients'], DEPLOYMENT);
  render(
    <LocaleProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter>{what}</MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

/** One of the two doors on the Accounts page, open and named for Anna, and what each stores with. */
interface Door {
  readonly at: HTMLElement;
  readonly stores: typeof rotate;
  /** What was sent to be stored, at one press. */
  readonly sent: (press?: number) => Record<string, string>;
  readonly button: string;
  readonly account: () => HTMLInputElement;
}

const DOORS = {
  'a new account': async (provider: Provider, locale: Locale, username: string): Promise<Door> => {
    list.mockResolvedValue([]);
    shown(<Connections />, locale);
    fireEvent.click(await screen.findByRole('button', { name: said(locale, 'connections.add') }));
    const at = (await screen.findByRole('region', { name: said(locale, 'connections.add') })) as HTMLElement;
    fireEvent.click(within(at).getByRole('button', { name: said(locale, 'account.moreWays') }));
    fireEvent.click(within(at).getByRole('button', { name: CARD[provider].name }));
    // The example is in the reader's language (workplan 0189 T11).
    const account = () => within(at).getByPlaceholderText(said(locale, 'account.address.placeholder')) as HTMLInputElement;
    fireEvent.change(account(), { target: { value: username } });
    return {
      at,
      stores: add,
      sent: (press = 0) => (add.mock.calls[press]![0] as { values: Record<string, string> }).values,
      button: said(locale, 'connections.addAndTest'),
      account,
    };
  },
  Reconnect: async (provider: Provider, locale: Locale, username: string): Promise<Door> => {
    const kind = CARD[provider].type;
    list.mockResolvedValue([conn(kind, username === '' ? { knownValues: {} } : { knownValues: { username } })]);
    shown(<Connections />, locale);
    const at = (await screen.findByText('Anna’s account')).closest('li') as HTMLElement;
    fireEvent.click(within(at).getByRole('button', { name: said(locale, 'connections.reconnect') }));
    return {
      at,
      stores: rotate,
      sent: (press = 0) => rotate.mock.calls[press]![1] as Record<string, string>,
      button: said(locale, 'connections.rotate.save'),
      account: () => within(at).getByPlaceholderText(said(locale, 'account.address.placeholder')) as HTMLInputElement,
    };
  },
} as const;
type DoorName = keyof typeof DOORS;
const EVERY_DOOR = (Object.keys(DOORS) as DoorName[]).flatMap((door) => PROVIDERS.map((p) => [door, p] as const));

/** The state each press was given, by the door it was made at. */
const pressed = new Map<HTMLElement, string>();
let presses = 0;
/** The address the server gives a press, with a state no other press has. */
const given = (provider: Provider) => async () => ({ url: `${CONSENT[provider]}&state=press-${++presses}` });

/** Press *Connect with …*, and wait until the server was asked. */
const connect = async (door: { readonly at: HTMLElement }, provider: Provider, locale: Locale = 'en'): Promise<unknown> => {
  const before = ask[provider].mock.calls.length;
  const button = within(door.at).getByRole('button', { name: said(locale, `account.${provider}.connect` as StringKey) });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(ask[provider]).toHaveBeenCalledTimes(before + 1));
  pressed.set(door.at, `press-${presses}`);
  return ask[provider].mock.calls[before]![0];
};

/** What the provider's window posts to the page that opened it, for the last press at this door. */
const hears = (provider: Provider, answer: Record<string, unknown>, door: { readonly at: HTMLElement }) =>
  act(async () => {
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: {
          type: `ownpace-${provider}-consent`,
          state: pressed.get(door.at),
          ...answer,
        },
      }),
    );
  });

let opened: MockInstance<typeof window.open>;

beforeEach(() => {
  vi.clearAllMocks();
  for (const p of PROVIDERS) ask[p].mockImplementation(given(p));
  rotate.mockResolvedValue({ ok: true, rotated: true, detail: 'Listed 3 folders.' });
  add.mockResolvedValue({ ok: true, id: 'new', detail: 'Listed 3 folders.' });
  const popup = { location: { href: 'about:blank' }, closed: false, close: vi.fn() };
  opened = vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
});
afterEach(() => {
  opened.mockRestore();
  cleanup();
  window.localStorage.clear();
});

describe('the press names the account the sign-in is for', () => {
  it.each(EVERY_DOOR)('%s, with %s', async (name, provider) => {
    const door = await DOORS[name](provider, 'en', ` ${NAMED} `);
    const asked = await connect(door, provider);
    expect(asked).toMatchObject({ account: NAMED });
    if (name === 'Reconnect') expect(asked).toMatchObject({ connectionId: 'the-saved-account' });
    else expect(asked).not.toHaveProperty('connectionId');
  });
});

describe.each(['en', 'nl'] as const)('another account signed in, read in %s', (locale) => {
  it.each(EVERY_DOOR)('%s, with %s: the page says so and stores nothing', async (name, provider) => {
    const door = await DOORS[name](provider, locale, NAMED);
    await connect(door, provider, locale);
    await hears(provider, { refused: REFUSED }, door);

    const alert = await within(door.at).findByRole('alert');
    expect(alert).toHaveTextContent(locale === 'nl' ? REFUSED.messageNl : REFUSED.message);
    expect(door.stores).not.toHaveBeenCalled();
    // What it was is not kept anywhere: the button is there to try again.
    expect(within(door.at).queryByText(said(locale, 'account.consent.received'))).toBeNull();
    await connect(door, provider, locale);
    expect(within(door.at).queryByRole('alert'), 'the old refusal is still drawn').toBeNull();
  });
});

describe('the named account signed in', () => {
  it.each(EVERY_DOOR)('%s, with %s: stored at once, under the account that was compared', async (name, provider) => {
    const door = await DOORS[name](provider, 'en', NAMED);
    await connect(door, provider);
    // Typed while the window was open: what signed in is still Anna's.
    fireEvent.change(door.account(), { target: { value: SELF } });
    await hears(provider, { refreshToken: TOKEN, same: true, signedInAs: NAMED, named: NAMED }, door);
    await waitFor(() => expect(door.stores).toHaveBeenCalledTimes(1));
    expect(door.sent()).toMatchObject({ username: NAMED, refreshToken: TOKEN });
  });
});

describe('nobody can tell whose sign-in it is', () => {
  it.each(EVERY_DOOR)('%s, with %s: says who signed in, and stores it on the person’s own press', async (name, provider) => {
    const door = await DOORS[name](provider, 'en', NAMED);
    await connect(door, provider);
    await hears(provider, { refreshToken: TOKEN, same: false, signedInAs: '+31 6 12345678', named: NAMED }, door);

    const line = await within(door.at).findByText(
      said('en', 'account.consent.whose', {
        account: '+31 6 12345678',
        button: door.button,
        connect: said('en', `account.${provider}.connect` as StringKey),
      }),
    );
    expect(line).toHaveAttribute('role', 'status');
    expect(door.stores, 'saved before anybody looked').not.toHaveBeenCalled();
    expect(within(door.at).queryByText(said('en', 'account.consent.received'))).toBeNull();

    fireEvent.click(within(door.at).getByRole('button', { name: door.button }));
    await waitFor(() => expect(door.stores).toHaveBeenCalledTimes(1));
    expect(door.sent()).toMatchObject({ username: NAMED, refreshToken: TOKEN });
    expect(within(door.at).queryByText(/Nothing is saved yet/), 'untrue once it is saved').toBeNull();
  });

  it.each([
    ['it did not say', { same: false, signedInAs: null, named: NAMED }],
    // An answer without the new fields is not one that says it is the same.
    ['the answer does not say either', {}],
  ])('says that the provider did not say: %s', async (_when, answer) => {
    for (const name of Object.keys(DOORS) as DoorName[]) {
      const door = await DOORS[name]('microsoft', 'nl', NAMED);
      await connect(door, 'microsoft', 'nl');
      await hears('microsoft', { refreshToken: TOKEN, ...answer }, door);
      expect(
        await within(door.at).findByText(
          said('nl', 'account.consent.whoseUnknown', {
            provider: NAME.microsoft,
            account: NAMED,
            button: door.button,
            connect: said('nl', 'account.microsoft.connect'),
          }),
        ),
      ).toBeVisible();
      expect(door.stores).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it.each(EVERY_DOOR)('%s, with %s: a name that is no address gives way to the address that signed in', async (name, provider) => {
    const door = await DOORS[name](provider, 'en', 'Anna');
    await connect(door, provider);
    await hears(provider, { refreshToken: TOKEN, same: false, signedInAs: NAMED, named: 'Anna' }, door);
    await waitFor(() => expect(door.account().value).toBe(NAMED));
    expect(door.stores).not.toHaveBeenCalled();
    fireEvent.click(within(door.at).getByRole('button', { name: door.button }));
    await waitFor(() => expect(door.stores).toHaveBeenCalledTimes(1));
    expect(door.sent()).toMatchObject({ username: NAMED });
  });

  it('asks again from the start when the person presses Connect again', async () => {
    const door = await DOORS.Reconnect('dropbox', 'en', NAMED);
    await connect(door, 'dropbox');
    await hears('dropbox', { refreshToken: 'the-first', same: false, signedInAs: null, named: NAMED }, door);
    await connect(door, 'dropbox');
    expect(within(door.at).queryByText(/Nothing is saved yet/)).toBeNull();
    await hears('dropbox', { refreshToken: TOKEN, same: true, signedInAs: NAMED, named: NAMED }, door);
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    expect(door.sent()).toMatchObject({ refreshToken: TOKEN });
  });

  /** A sign-in lands that nobody can vouch for, and the page asks. */
  const asks = async (door: Door, provider: Provider) => {
    await connect(door, provider);
    await hears(provider, { refreshToken: 'the-first', same: false, signedInAs: '+31 6 12345678', named: NAMED }, door);
    expect(await within(door.at).findByText(/Nothing is saved yet/)).toBeVisible();
  };
  /** The form’s own button, pressed: what it sends carries no sign-in nobody said yes to. */
  const storesWithoutIt = async (door: Door) => {
    fireEvent.click(within(door.at).getByRole('button', { name: door.button }));
    await waitFor(() => expect(door.stores).toHaveBeenCalledTimes(1));
    expect(door.sent().refreshToken ?? '').toBe('');
  };

  it.each(EVERY_DOOR)('%s, with %s: once another account signed in after it, it is not there to be stored', async (name, provider) => {
    const door = await DOORS[name](provider, 'en', NAMED);
    await asks(door, provider);
    await connect(door, provider);
    await hears(provider, { refused: REFUSED }, door);
    expect(await within(door.at).findByRole('alert')).toHaveTextContent(REFUSED.message);
    await storesWithoutIt(door);
  });

  it('Reconnect: closing the panel takes the question away, and the sign-in with it', async () => {
    const door = await DOORS.Reconnect('microsoft', 'en', NAMED);
    await asks(door, 'microsoft');
    const reconnect = within(door.at).getByRole('button', { name: said('en', 'connections.reconnect') });
    fireEvent.click(reconnect);
    fireEvent.click(reconnect);
    expect(within(door.at).queryByText(/Nothing is saved yet/), 'an old question, asked again').toBeNull();
    await storesWithoutIt(door);
  });

  it('a new account: Cancel keeps what was typed for the next opening, and not the sign-in', async () => {
    const door = await DOORS['a new account']('dropbox', 'en', NAMED);
    await asks(door, 'dropbox');
    fireEvent.click(within(door.at).getByRole('button', { name: said('en', 'common.cancel') }));
    expect(screen.queryByRole('region', { name: said('en', 'connections.add') })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: said('en', 'connections.add') }));
    const at = (await screen.findByRole('region', { name: said('en', 'connections.add') })) as HTMLElement;
    expect(within(at).getByPlaceholderText(said('en', 'account.address.placeholder'))).toHaveValue(NAMED);
    expect(within(at).queryByText(/Nothing is saved yet/)).toBeNull();
    await storesWithoutIt({ ...door, at });
  });

  it('a new account: another card’s form is sent nothing of it', async () => {
    const door = await DOORS['a new account']('dropbox', 'en', NAMED);
    await asks(door, 'dropbox');
    // A picked card stands alone: the list comes back for the other card.
    fireEvent.click(within(door.at).getByRole('button', { name: 'Choose another provider' }));
    fireEvent.click(within(door.at).getByRole('button', { name: /^Another mail provider/ }));
    fireEvent.click(within(door.at).getByRole('button', { name: door.button }));
    await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
    expect(door.sent()).not.toHaveProperty('refreshToken');
  });

  it('a sign-in pasted over it is the person’s own, and stays', async () => {
    const door = await DOORS.Reconnect('google', 'en', NAMED);
    await asks(door, 'google');
    fireEvent.change(within(door.at).getByPlaceholderText('1//…'), { target: { value: 'pasted' } });
    await connect(door, 'google');
    fireEvent.click(within(door.at).getByRole('button', { name: door.button }));
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    expect(door.sent()).toMatchObject({ refreshToken: 'pasted' });
  });

  it('on Start a migration, names that form’s own button, and opens no fold of one’s own client', async () => {
    const Flow: React.FC = () => {
      const [values, setValues] = React.useState<Record<string, string>>({ username: NAMED });
      return (
        <AccountForm
          role="source"
          type="gmail"
          values={values}
          onValues={setValues}
          displayName="Anna"
          onDisplayName={() => {}}
          onAdded={() => {}}
          domains={['email']}
          variant="flow"
        />
      );
    };
    shown(<Flow />, 'en');
    const at = document.body;
    expect(screen.queryByRole('button', { name: said('en', 'start.connect.check') })).toBeNull();
    await connect({ at }, 'google');
    await hears('google', { refreshToken: TOKEN, same: false, signedInAs: null, named: NAMED }, { at });
    expect(await screen.findByText(new RegExp(said('en', 'start.connect.check')), { selector: 'p' })).toBeVisible();
    expect(screen.getByText(said('en', 'account.google.ownClient')).closest('details')).not.toHaveAttribute('open');
    expect(add).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: said('en', 'start.connect.check') }));
    await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
  });
});

describe.each(PROVIDERS)('two saved accounts at %s, both open', (provider) => {
  const two = async () => {
    const kind = CARD[provider].type;
    // Anna’s was saved without its address, so nothing on the server could tell the two apart.
    list.mockResolvedValue([
      conn(kind, { id: 'annas', displayName: 'Anna’s account', knownValues: {} }),
      conn(kind, { id: 'kims', displayName: 'Kim’s account', knownValues: { username: SELF } }),
    ]);
    shown(<Connections />, 'en');
    const open = async (name: string, username: string) => {
      const at = (await screen.findByText(name)).closest('li') as HTMLElement;
      fireEvent.click(within(at).getByRole('button', { name: said('en', 'connections.reconnect') }));
      fireEvent.change(within(at).getByPlaceholderText(said('en', 'account.address.placeholder')), { target: { value: username } });
      return { at };
    };
    return { kims: await open('Kim’s account', SELF), annas: await open('Anna’s account', NAMED) };
  };

  it('the answer for the first is stored on the first, not on the second, which asked last', async () => {
    const { kims, annas } = await two();
    await connect(kims, provider);
    await connect(annas, provider);
    await hears(provider, { refreshToken: 'kims-sign-in', same: true, signedInAs: SELF, named: SELF }, kims);
    expect(within(annas.at).queryByText(said('en', 'account.consent.received'))).toBeNull();
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
    expect(rotate.mock.calls[0]).toEqual(['kims', expect.objectContaining({ refreshToken: 'kims-sign-in', username: SELF })]);

    // And its own is stored on the second.
    await hears(provider, { refreshToken: TOKEN, same: true, signedInAs: NAMED, named: NAMED }, annas);
    await waitFor(() => expect(rotate).toHaveBeenCalledTimes(2));
    expect(rotate.mock.calls[1]).toEqual(['annas', expect.objectContaining({ refreshToken: TOKEN, username: NAMED })]);
  });

  it('and a refusal for the first is said on the first, not on the second', async () => {
    const { kims, annas } = await two();
    await connect(kims, provider);
    await connect(annas, provider);
    await hears(provider, { refused: REFUSED }, kims);
    expect(await within(kims.at).findByRole('alert')).toHaveTextContent(REFUSED.message);
    expect(within(annas.at).queryByRole('alert')).toBeNull();
    await hears(provider, { refused: REFUSED }, annas);
    expect(await within(annas.at).findByRole('alert')).toHaveTextContent(REFUSED.message);
    expect(rotate).not.toHaveBeenCalled();
  });

  it('nor does the form for a new account take a saved one’s', async () => {
    const door = await DOORS['a new account'](provider, 'en', NAMED);
    await connect(door, provider);
    // Begun at the same provider, for no press of this form.
    await hears(provider, { state: 'another-press', refreshToken: TOKEN, same: true, signedInAs: NAMED, named: NAMED }, door);
    expect(add).not.toHaveBeenCalled();
    // One that names no press at all is nobody's either.
    await hears(provider, { state: undefined, refreshToken: TOKEN, same: true, signedInAs: NAMED, named: NAMED }, door);
    expect(add).not.toHaveBeenCalled();
    // And its own still lands, after both.
    await hears(provider, { refreshToken: TOKEN, same: true, signedInAs: NAMED, named: NAMED }, door);
    await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
  });
});

describe.each(['en', 'nl'] as const)('a Test says whose sign-in a saved account holds, read in %s', (locale) => {
  const pressed = async (signIn: Record<string, string> | undefined) => {
    list.mockResolvedValue([conn('google_drive')]);
    test.mockResolvedValue({ ok: true, detail: 'Listed 3 folders.', ...(signIn ? { signIn } : {}) });
    shown(<Connections />, locale);
    const row = (await screen.findByText('Anna’s account')).closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: said(locale, 'connections.test') }));
    await waitFor(() => expect(test).toHaveBeenCalledTimes(1));
    return row;
  };

  it('when it is another account’s, and what to press', async () => {
    const row = await pressed({ signedInAs: SELF, named: NAMED });
    const line = await within(row).findByText(
      said(locale, 'connections.signIn.another', {
        named: NAMED,
        account: SELF,
        button: said(locale, 'connections.reconnect'),
      }),
    );
    expect(line).toBeVisible();
    // It is not drawn as good news.
    expect(line.closest('p')?.className).not.toContain('green');
  });

  it('when the account has no address of its own', async () => {
    const row = await pressed({ signedInAs: SELF });
    expect(await within(row).findByText(said(locale, 'connections.signIn.whose', { account: SELF }))).toBeVisible();
  });

  it('and nothing when that is no news', async () => {
    const row = await pressed(undefined);
    await within(row).findByRole('status');
    expect(within(row).queryByText(new RegExp(SELF))).toBeNull();
  });
});

describe('a Reconnect the server refuses, though its window did not', () => {
  it('says the server’s sentence and keeps the panel open', async () => {
    const refusal = Object.assign(new Error('409'), {
      isAxiosError: true,
      response: { status: 409, data: { error: 'another_account', ...REFUSED } },
    });
    rotate.mockRejectedValue(refusal);
    const door = await DOORS.Reconnect('dropbox', 'nl', NAMED);
    await connect(door, 'dropbox', 'nl');
    await hears('dropbox', { refreshToken: TOKEN, same: false, signedInAs: null, named: NAMED }, door);
    fireEvent.click(within(door.at).getByRole('button', { name: door.button }));
    expect(await within(door.at).findByRole('alert')).toHaveTextContent(REFUSED.messageNl);
    expect(within(door.at).getByRole('button', { name: door.button })).toBeVisible();
  });
});
