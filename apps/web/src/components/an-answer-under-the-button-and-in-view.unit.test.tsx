// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE ANSWER AFTER THE PROVIDER'S WINDOW: UNDER THE BUTTON, IN VIEW, AND SAID
 * AFTER A NO TOO (workplan 0189 T11, finding F9).
 *
 * A review on a phone pressed *Verbinden met Google*, signed in, and came back
 * to the screen it had left. *Aangemeld. Het account wordt opgeslagen en
 * getest.* stood 300 pixels under the button, under five lines about the
 * button, and the result of the test 470 pixels under it. "Did it work?" is
 * the question of that step, and its answer was out of sight. After a no at
 * the provider, or a window that was closed, the page said nothing at all.
 *
 * What is pinned, in English and in Dutch:
 *
 * - **The answer stands directly under the button.** The line that says a
 *   sign-in landed, the question whose sign-in it is, and the result of the
 *   test all come before the lines about the button, not after them.
 * - **It is brought into view when it lands.** Where the window already shows
 *   it, nothing moves (`block: 'nearest'`).
 * - **A window that went without an answer is said.** The page sees its own
 *   window closed while it still waits for that press, and says the plan's
 *   sentence as one alert. That covers a no at the provider too, once the
 *   person has closed the window, which the window's own last page asks.
 * - **It is said once, and only for the press that is waited for.** An answer
 *   that the window posted as its last act is taken, and nothing is said. A
 *   refusal that came back is the one alert, and the closing adds none. A
 *   press that was overtaken by a second one says nothing, and neither does a
 *   form that was closed.
 * - **Once the test has answered, the line that says it is being tested goes.**
 *   On *Add an account* it stayed, above a result that said it was done.
 * - **How it went is heard.** A sign-in that landed is stored with no press of
 *   the form's own button, so its result is a status, or an alert when the
 *   test refused it, as a row's *Reconnect* already said it.
 *
 * jsdom has no windows and no layout. `window.open` is spied and answers a
 * small object with `closed`, and `scrollIntoView` is spied to see what was
 * brought into view. Where a line is drawn is read from the order of the
 * document. The browser suite asks a real layout the same on a phone.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent, act, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';
import type { ConnectionSummary } from '../services/mapping-service.ts';

const { googleAuthorize, add, rotate, list, clients } = vi.hoisted(() => ({
  googleAuthorize: vi.fn(),
  add: vi.fn(),
  rotate: vi.fn(),
  list: vi.fn(),
  clients: vi.fn(),
}));

vi.mock('../services/mapping-service', () => ({
  mappingApi: {
    create: vi.fn(),
    googleAuthorize,
    dropboxAuthorize: vi.fn(),
    microsoftAuthorize: vi.fn(),
    listSharedDrives: vi.fn(),
    listSharedFolders: vi.fn(),
    listDropboxSharedFolders: vi.fn(),
  },
  connectionsApi: { list, add, rotate, test: vi.fn(), remove: vi.fn() },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
  providerClientsApi: { get: clients },
  setupApi: { get: vi.fn(), setStep: vi.fn() },
}));

import Connections from '../pages/Connections.tsx';

type Locale = 'en' | 'nl';
const LOCALES: ReadonlyArray<Locale> = ['en', 'nl'];

/** A key read without the compiler's help, so a missing string fails here, not in tsc. */
const words = (locale: Locale, key: string): string => {
  const s = (STRINGS[locale] as Record<string, string>)[key];
  expect(s, `${locale} has no '${key}'`).toBeTruthy();
  return s as string;
};

/** The plan's sentence, word for word, filled in for Google (0189 F9). */
const NOT_FINISHED: Readonly<Record<Locale, string>> = {
  en: 'The sign-in at Google was not finished. Nothing was saved. Press Connect with Google to try again.',
  nl: 'De aanmelding bij Google is niet afgerond. Er is niets opgeslagen. Druk op Verbinden met Google om het opnieuw te proberen.',
};

const CONSENT_URL = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=x&state=s';

/** The window the browser opened: where it was sent, and whether it is still there. */
interface OpenedWindow {
  location: { href: string };
  closed: boolean;
  close: ReturnType<typeof vi.fn>;
}
const aWindow = (): OpenedWindow => {
  const w: OpenedWindow = {
    location: { href: 'about:blank' },
    closed: false,
    close: vi.fn(() => {
      w.closed = true;
    }),
  };
  return w;
};

function wrap(locale: Locale, node: React.ReactNode, path: string) {
  globalThis.localStorage.setItem('ownpace.locale', locale);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <LocaleProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={path} element={node} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

/** *Connect with Google* once it is live. */
const liveConnect = async (locale: Locale, at: HTMLElement = document.body): Promise<HTMLElement> => {
  const connect = await within(at).findByRole('button', { name: words(locale, 'account.google.connect') });
  await waitFor(() => expect(connect).toBeEnabled());
  return connect;
};

/** *Add an account* with the Gmail card picked and its address typed. */
const theAddForm = async (locale: Locale): Promise<HTMLElement> => {
  wrap(locale, <Connections />, '/connections');
  fireEvent.click(await screen.findByRole('button', { name: words(locale, 'connections.add') }));
  const form = await screen.findByRole('region', { name: words(locale, 'connections.add') });
  fireEvent.click(within(form).getByRole('button', { name: words(locale, 'account.moreWays') }));
  fireEvent.click(within(form).getByRole('button', { name: /^Gmail/ }));
  fireEvent.change(within(form).getByPlaceholderText(words(locale, 'account.address.placeholder')), {
    target: { value: 'owner@gmail.com' },
  });
  return form;
};

/** A Gmail account the page lists, with its *Reconnect* panel open. */
const gmailRow: ConnectionSummary = {
  id: 'conn-gmail',
  role: 'source',
  kind: 'gmail',
  displayName: 'Owner mail',
  status: 'error',
  createdAt: '2026-08-01T10:00:00Z',
  usedByMigrations: 1,
  knownValues: { username: 'owner@gmail.com' },
};
const theReconnectPanel = async (locale: Locale): Promise<HTMLElement> => {
  list.mockResolvedValue([gmailRow]);
  wrap(locale, <Connections />, '/connections');
  const row = (await screen.findByText('Owner mail')).closest('li') as HTMLElement;
  fireEvent.click(within(row).getByRole('button', { name: words(locale, 'connections.reconnect') }));
  return row;
};

let open: MockInstance<typeof window.open>;
let intoView: MockInstance<Element['scrollIntoView']>;

/** Press Connect, with the browser opening a window and the server sending it to Google. */
const press = async (connect: HTMLElement): Promise<OpenedWindow> => {
  const opened = aWindow();
  open.mockReturnValue(opened as unknown as Window);
  googleAuthorize.mockResolvedValue({ url: CONSENT_URL });
  fireEvent.click(connect);
  await waitFor(() => expect(opened.location.href).toBe(CONSENT_URL));
  return opened;
};

/** What the window posts to the page behind it, for the press `CONSENT_URL` was given to. */
const theWindowSays = async (answer: Record<string, unknown>): Promise<void> => {
  await act(async () => {
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'ownpace-google-consent', state: 's', ...answer },
      }),
    );
  });
};
const signedIn = () => theWindowSays({ refreshToken: '1//landed', same: true, named: 'owner@gmail.com' });

/** Time goes by on the page: long enough for it to look at its window, and to wait for a last answer. */
const aWhile = async (ms = 3000): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

/** `a` stands before `b` in the document. */
const before = (a: Element, b: Element): boolean =>
  (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

/** What was brought into view, and how. */
const broughtIntoView = (el: Element): unknown[][] =>
  intoView.mock.calls.filter((_, i) => intoView.mock.contexts[i] === el);

beforeEach(() => {
  vi.clearAllMocks();
  globalThis.sessionStorage.clear();
  clients.mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' });
  list.mockResolvedValue([]);
  // A landed sign-in saves and tests at once. Held, so the line that says so stays drawn.
  add.mockReturnValue(new Promise(() => {}));
  rotate.mockReturnValue(new Promise(() => {}));
  open = vi.spyOn(window, 'open');
  intoView = vi.spyOn(Element.prototype, 'scrollIntoView');
  // The clock runs with real time too, so the page's own waits still work.
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
  open.mockRestore();
  intoView.mockRestore();
  cleanup();
  globalThis.localStorage.removeItem('ownpace.locale');
});

describe('the answer after the provider’s window (0189 T11, F9)', () => {
  for (const locale of LOCALES) {
    describe(locale, () => {
      it('says the plan’s sentence, word for word', () => {
        const said = words(locale, 'account.consent.notFinished')
          .replace('{provider}', 'Google')
          .replace('{button}', words(locale, 'account.google.connect'));
        expect(said).toBe(NOT_FINISHED[locale]);
      });

      describe('Add an account', () => {
        it('a sign-in that landed is said directly under the button, before the lines about it, and brought into view', async () => {
          const form = await theAddForm(locale);
          const connect = await liveConnect(locale, form);
          await press(connect);
          await signedIn();

          const landed = within(form).getByText(words(locale, 'account.consent.received'));
          expect(landed).toHaveAttribute('role', 'status');
          const aboutTheButton = within(form).getByText(words(locale, 'account.google.connect.hint'));
          expect(before(connect, landed), 'the line stands above the button').toBe(true);
          expect(before(landed, aboutTheButton), 'the line stands under the lines about the button').toBe(true);
          // Nothing but a reason for a grey button may stand between the two.
          expect(connect.nextElementSibling, 'something stands between the button and its answer').toBe(landed);
          expect(broughtIntoView(landed)).toEqual([[{ block: 'nearest' }]]);
        });

        it('the result of the test takes that line’s place, under the button and in view', async () => {
          let answer: (value: unknown) => void = () => {};
          add.mockReturnValue(new Promise((resolve) => (answer = resolve)));
          const form = await theAddForm(locale);
          const connect = await liveConnect(locale, form);
          await press(connect);
          await signedIn();
          await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
          await act(async () => answer({ ok: true }));

          const result = await within(form).findByText(words(locale, 'connections.ok'));
          const aboutTheButton = within(form).getByText(words(locale, 'account.google.connect.hint'));
          expect(before(connect, result)).toBe(true);
          expect(before(result, aboutTheButton), 'the result stands under the lines about the button').toBe(true);
          expect(broughtIntoView(result.closest('p')!)).toEqual([[{ block: 'nearest' }]]);
          // It is done, so nothing says any more that it is being done.
          expect(within(form).queryByText(words(locale, 'account.consent.received'))).toBeNull();
          // Heard too: it was stored with no press of the form's own button.
          expect(result.closest('p')).toHaveAttribute('role', 'status');
          expect(screen.queryByRole('alert')).toBeNull();
        });

        it('a sign-in that landed and could not be used is one alert, under the button', async () => {
          add.mockResolvedValue({ ok: false, reason: 'The server said no.' });
          const form = await theAddForm(locale);
          const connect = await liveConnect(locale, form);
          await press(connect);
          await signedIn();

          const alert = await within(form).findByRole('alert');
          expect(alert).toHaveTextContent('The server said no.');
          expect(screen.getAllByRole('alert')).toHaveLength(1);
          expect(connect.nextElementSibling).toBe(alert);
        });

        it('a result of the form’s own button stays by that button', async () => {
          add.mockResolvedValue({ ok: false, reason: 'The server said no.' });
          const form = await theAddForm(locale);
          await liveConnect(locale, form);
          fireEvent.click(within(form).getByRole('button', { name: words(locale, 'connections.addAndTest') }));

          const result = await within(form).findByText(/The server said no\./);
          const aboutTheButton = within(form).getByText(words(locale, 'account.google.connect.hint'));
          expect(before(aboutTheButton, result), 'the result left the button that was pressed').toBe(true);
        });

        it('a window that went without an answer is said, as one alert under the button, and nothing is saved', async () => {
          const form = await theAddForm(locale);
          const connect = await liveConnect(locale, form);
          const opened = await press(connect);

          // While the window is there, the page waits and says nothing.
          await aWhile(20_000);
          expect(screen.queryByRole('alert')).toBeNull();

          opened.closed = true;
          await aWhile();
          const alerts = screen.getAllByRole('alert');
          expect(alerts).toHaveLength(1);
          expect(alerts[0]).toHaveTextContent(NOT_FINISHED[locale]);
          expect(connect.nextElementSibling).toBe(alerts[0]);
          expect(broughtIntoView(alerts[0]!)).toEqual([[{ block: 'nearest' }]]);
          expect(add).not.toHaveBeenCalled();

          // Said once: more time adds nothing.
          await aWhile(20_000);
          expect(screen.getAllByRole('alert')).toHaveLength(1);

          // The next press starts clean.
          await press(connect);
          expect(screen.queryByRole('alert')).toBeNull();
        });

        it('an answer the window posted as its last act is taken, and nothing is said', async () => {
          const form = await theAddForm(locale);
          const opened = await press(await liveConnect(locale, form));
          // The page has seen the window gone, and the answer is still on its way.
          opened.closed = true;
          await aWhile(550);
          await signedIn();
          await aWhile();

          expect(screen.queryByRole('alert')).toBeNull();
          expect(within(form).getByText(words(locale, 'account.consent.received'))).toBeVisible();
          await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
        });

        it('a refusal that came back is the one alert, and the closing adds none', async () => {
          const form = await theAddForm(locale);
          const opened = await press(await liveConnect(locale, form));
          await theWindowSays({ refused: { message: 'Another account signed in.', messageNl: 'Een ander account meldde zich aan.' } });
          opened.closed = true;
          await aWhile();

          const alerts = screen.getAllByRole('alert');
          expect(alerts).toHaveLength(1);
          expect(alerts[0]).toHaveTextContent(locale === 'nl' ? 'Een ander account meldde zich aan.' : 'Another account signed in.');
        });

        it('a press that a second one overtook says nothing when its window goes', async () => {
          const form = await theAddForm(locale);
          const connect = await liveConnect(locale, form);
          const first = await press(connect);
          const second = await press(connect);
          first.closed = true;
          await aWhile();
          expect(screen.queryByRole('alert'), 'the first press’s window spoke for the second').toBeNull();

          second.closed = true;
          await aWhile();
          expect(screen.getAllByRole('alert')).toHaveLength(1);
        });

        it('a form that was closed says nothing, then or when it is opened again', async () => {
          const form = await theAddForm(locale);
          const opened = await press(await liveConnect(locale, form));
          fireEvent.click(within(form).getByRole('button', { name: words(locale, 'common.cancel') }));
          opened.closed = true;
          await aWhile();
          expect(screen.queryByRole('alert')).toBeNull();

          fireEvent.click(screen.getByRole('button', { name: words(locale, 'connections.add') }));
          await screen.findByRole('region', { name: words(locale, 'connections.add') });
          await aWhile();
          expect(screen.queryByRole('alert')).toBeNull();
        });
      });

      describe('Reconnect', () => {
        it('a sign-in that landed is said directly under the button, and a window that went is said there too', async () => {
          const row = await theReconnectPanel(locale);
          const connect = await liveConnect(locale, row);
          const opened = await press(connect);
          opened.closed = true;
          await aWhile();
          const alert = within(row).getByRole('alert');
          expect(alert).toHaveTextContent(NOT_FINISHED[locale]);
          expect(connect.nextElementSibling).toBe(alert);
          expect(rotate).not.toHaveBeenCalled();

          await press(connect);
          await signedIn();
          const landed = within(row).getByText(words(locale, 'account.consent.received'));
          expect(connect.nextElementSibling).toBe(landed);
          expect(broughtIntoView(landed)).toEqual([[{ block: 'nearest' }]]);
        });

        it('the result of a sign-in that could not be stored is brought into view', async () => {
          rotate.mockRejectedValue(new Error('offline'));
          const row = await theReconnectPanel(locale);
          await press(await liveConnect(locale, row));
          await signedIn();

          const result = await within(row).findByRole('alert');
          expect(broughtIntoView(result)).toEqual([[{ block: 'nearest' }]]);
        });
      });
    });
  }
});
