// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A SIGN-IN THAT LANDS ON YOUR OWN PAGE (workplan 0189 T15, F24).
 *
 * A relative who signed in at their provider through a link ended on a page
 * of the API's own. It could be shown once. Pull to refresh, or come back to
 * a tab the phone had dropped, and it said the sign-in could not be
 * finished, just after saying it had worked and to keep an address only that
 * page had shown. The sign-in now ends here, on their own page.
 *
 * What this holds:
 *
 * - **The thanks on top**, above the title, while the server says the
 *   sign-in is recent: that it worked, that this is their own page, and to
 *   keep its address, with the address and a button that copies it. In the
 *   reader's language, and with *je* where their pages say *je*.
 * - **From the server's own record, and from nothing else.** Nothing in the
 *   address says it, so an address that asks for the thanks gets none.
 * - **It stays while the page is open.** The page reads itself again once a
 *   minute. A block that left under somebody's finger would take the button
 *   with it.
 * - **It does not outlast what it thanks for.** Somebody who stops the
 *   copying on this page, or removes their password, is not told above the
 *   title that their account is connected. From then on only what the server
 *   still says counts: another account of theirs, connected within the hour
 *   and still standing, is still thanked for.
 * - **The first line keeps its place**: the line right under the title still
 *   says whether anything is needed (0176 §10).
 * - **What the permission allows, for as long as the grant stands**, under
 *   *The access you gave*, by the provider that recorded it: read-only, a
 *   permission that also allows changes, or one the provider added. Nothing
 *   where the server does not know, and never *read-only* by default.
 * - Both pages: a person's, and a migration's own link.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';

const { readMock, withdrawMock, withdrawAccountMock, withdrawDestinationMock, reportAvailableMock } = vi.hoisted(() => ({
  readMock: vi.fn(),
  withdrawMock: vi.fn(),
  withdrawAccountMock: vi.fn(),
  withdrawDestinationMock: vi.fn(),
  reportAvailableMock: vi.fn(async () => false),
}));

vi.mock('../services/link-report-service.ts', () => ({
  linkReportApi: { available: reportAvailableMock, send: vi.fn() },
}));
vi.mock('../services/view-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/view-service.ts')>()),
  viewApi: {
    read: readMock,
    withdraw: withdrawMock,
    withdrawAccount: withdrawAccountMock,
    withdrawDestination: withdrawDestinationMock,
  },
}));
vi.mock('../services/api.ts', () => ({ default: {}, serverMessage: () => 'a server sentence' }));

import View from './View.tsx';

const IN_A_MONTH = new Date(Date.now() + 30 * 86_400_000).toISOString();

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

const person = (over: Record<string, unknown> = {}) => ({
  kind: 'person' as const,
  organisation: 'Example family',
  expiresAt: IN_A_MONTH,
  accounts: [{ ref: 'acct-1', grant: { state: 'granted' as const } }],
  migrations: [{ from: 'gmail', to: 'soverin', state: 'active' as const, started: true, domains: [row], account: 'acct-1' }],
  destinations: [],
  ...over,
});

/** A migration's own link, sent before a person's replaced it. */
const one = (over: Record<string, unknown> = {}) => ({
  organisation: 'Example family',
  state: 'active' as const,
  started: true,
  domains: [row],
  from: 'gmail',
  expiresAt: IN_A_MONTH,
  grant: { state: 'granted' as const },
  ...over,
});

/** A real link's shape: no hyphen in its secret, so nothing in it breaks a line by itself. */
const LINK = `p.0189abcd.${'S3cretOfARealLinksShapeWithNoHyphenInIt0189x'}`;

function renderPage(locale: 'en' | 'nl' = 'en', entry = `/view/${LINK}`) {
  window.localStorage.setItem('ownpace.locale', locale);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/view/:link" element={<View />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

/** The thanks, once the page has it. */
const thanks = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-thanks]');
/**
 * The page with what the server answered on it. Its title is there while it
 * still waits, so the title alone says nothing; the line that says until
 * when the page works is there only once it has been read.
 */
const opened = () => screen.findByText(/^(This page works until|Deze pagina werkt tot) /);
/** The first thing the page says under its title. */
const firstLine = (): string => (screen.getByRole('heading', { level: 1 }).nextElementSibling?.textContent ?? '').trim();

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  // The language a person's page was offered is kept for the tab: not the next case's.
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the thanks, on the page a sign-in lands on', () => {
  it('stands above the title while the server says the sign-in is recent', async () => {
    readMock.mockResolvedValue(person({ justConnected: true }));
    renderPage();

    await opened();
    const title = screen.getByRole('heading', { level: 1, name: 'How far is the copying?' });
    const said = thanks()!;
    expect(said).not.toBeNull();
    // On top: before the title in the page's own order.
    expect(said.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(said).getByText('Thank you, that is done')).toBeInTheDocument();
    expect(within(said).getByText('Your account is connected.')).toBeInTheDocument();
    expect(within(said).getByText('This is your own page. Keep its address.')).toBeInTheDocument();
    // That it worked is in a status, so it is said where a screen reader is
    // listening. The address is not: read out, a link's secret is noise.
    const status = said.querySelector('[data-thanks-status]')!;
    expect(status.getAttribute('role')).toBe('status');
    expect(status.textContent).toBe('Thank you, that is doneYour account is connected.');
  });

  it('leaves the first line where it was: whether anything is needed, right under the title', async () => {
    readMock.mockResolvedValue(person({ justConnected: true }));
    renderPage();
    await opened();
    expect(firstLine()).toBe('You do not have to do anything now. You may close this page.');
  });

  it('says nothing where the server does not say so, whatever the address asks for', async () => {
    readMock.mockResolvedValue(person());
    renderPage('en', `/view/${LINK}?justConnected=true&connected=1&thanks=1#thanks`);
    await opened();
    expect(thanks()).toBeNull();
    expect(screen.queryByText(/Thank you/)).toBeNull();
    // The place it is said in is there all the same, and empty: a status that
    // is on the page before it speaks is one a screen reader hears.
    expect(document.querySelector('[data-thanks-status]')).not.toBeNull();
    expect(document.querySelector('[data-thanks-status]')!.textContent).toBe('');
  });

  it('in Dutch', async () => {
    readMock.mockResolvedValue(person({ justConnected: true }));
    renderPage('nl');
    await opened();
    const said = within(thanks()!);
    expect(said.getByText('Dank u, het is gelukt')).toBeInTheDocument();
    expect(said.getByText('Uw account is verbonden.')).toBeInTheDocument();
    expect(said.getByText('Dit is uw eigen pagina. Bewaar het adres.')).toBeInTheDocument();
    expect(
      said.getByText(
        'Zet deze pagina bij uw favorieten, of kopieer de link naar een veilige plek. Is de pagina in een andere app geopend, dan bewaart die app hem misschien niet.',
      ),
    ).toBeInTheDocument();
    expect(said.getByRole('button', { name: 'Link kopiëren' })).toBeInTheDocument();
  });

  it('with je, for a person whose pages say je', async () => {
    readMock.mockResolvedValue(person({ justConnected: true, language: 'nl', register: 'informal' }));
    renderPage('nl');
    await opened();
    const said = within(thanks()!);
    expect(said.getByText('Dank je, het is gelukt')).toBeInTheDocument();
    expect(said.getByText('Je account is verbonden.')).toBeInTheDocument();
    expect(said.getByText('Dit is je eigen pagina. Bewaar het adres.')).toBeInTheDocument();
    expect(thanks()!.textContent).not.toMatch(/\b(u|uw)\b/i);
  });

  it('on a migration’s own link too', async () => {
    readMock.mockResolvedValue(one({ justConnected: true }));
    renderPage();
    await opened();
    expect(screen.getByRole('heading', { level: 1, name: 'Your migration' })).toBeInTheDocument();
    expect(within(thanks()!).getByText('Thank you, that is done')).toBeInTheDocument();
  });
});

describe('the address to keep', () => {
  it('is shown, free to break anywhere, and is this page’s own', async () => {
    readMock.mockResolvedValue(person({ justConnected: true }));
    renderPage();
    await opened();
    const address = thanks()!.querySelector<HTMLElement>('[data-own-address]')!;
    expect(address.textContent).toBe(window.location.href);
    // A real link's secret has no hyphen: only this keeps a phone's page its own width.
    expect(address.className).toContain('[overflow-wrap:anywhere]');
  });

  it('Copy link copies it, and says so', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    readMock.mockResolvedValue(person({ justConnected: true }));
    renderPage();
    await opened();

    await userEvent.click(within(thanks()!).getByRole('button', { name: 'Copy link' }));

    expect(writeText).toHaveBeenCalledWith(window.location.href);
    expect(await within(thanks()!).findByText('Copied.')).toBeInTheDocument();
  });

  it('where the browser does not allow copying, selects the address and says to copy it from there', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn(async () => Promise.reject(new Error('no'))) } });
    readMock.mockResolvedValue(person({ justConnected: true }));
    renderPage();
    await opened();

    await userEvent.click(within(thanks()!).getByRole('button', { name: 'Copy link' }));

    expect(
      await within(thanks()!).findByText('This browser did not allow copying. The link is selected. Copy it from there.'),
    ).toBeInTheDocument();
    expect(window.getSelection()?.toString()).toBe(window.location.href);
  });

  it('and where the browser has no clipboard at all', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined });
    readMock.mockResolvedValue(person({ justConnected: true }));
    renderPage();
    await opened();

    await userEvent.click(within(thanks()!).getByRole('button', { name: 'Copy link' }));

    expect(await within(thanks()!).findByText(/The link is selected/)).toBeInTheDocument();
  });
});

describe('it stays while the page is open', () => {
  it('a refresh that no longer says it leaves the thanks, and its button, where they were', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    readMock.mockResolvedValueOnce(person({ justConnected: true })).mockResolvedValue(person());
    renderPage();
    await opened();
    expect(thanks()).not.toBeNull();

    // The page reads itself again once a minute (0176 T6.4); the hour is over by then.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    expect(readMock.mock.calls.length).toBeGreaterThanOrEqual(2);

    expect(thanks()).not.toBeNull();
    expect(within(thanks()!).getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });
});

describe('it does not outlast what it thanks for', () => {
  const NOW = new Date().toISOString();
  const stopped = { state: 'withdrawn' as const, withdrawnAt: NOW };
  const title = () => screen.findByRole('heading', { level: 1, name: 'How far is the copying?' });

  async function stopTheCopying(): Promise<void> {
    await userEvent.click(await screen.findByRole('button', { name: 'Stop copying' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, stop' }));
    await screen.findByRole('heading', { name: 'Copying has stopped' });
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    await title();
  }

  it('after Yes, stop, the page they come back to no longer says the account is connected', async () => {
    readMock
      .mockResolvedValueOnce(person({ justConnected: true }))
      .mockResolvedValue(person({ accounts: [{ ref: 'acct-1', grant: stopped }] }));
    withdrawAccountMock.mockResolvedValue({ withdrawnAt: NOW, atGoogle: 'revoked' });
    renderPage();
    await opened();
    expect(thanks()).not.toBeNull();

    await stopTheCopying();

    expect(withdrawAccountMock).toHaveBeenCalledWith(LINK, 'acct-1');
    await waitFor(() => expect(thanks()).toBeNull());
    // The status it was said in stays on the page, empty: nothing is read out for its leaving.
    expect(document.querySelector('[data-thanks-status]')?.textContent).toBe('');
  });

  it('nor before the page has read itself again: what it knew before the stop does not count', async () => {
    let answer: (value: unknown) => void = () => {};
    readMock.mockResolvedValueOnce(person({ justConnected: true })).mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    withdrawAccountMock.mockResolvedValue({ withdrawnAt: NOW, atGoogle: 'revoked' });
    renderPage();
    await opened();

    await stopTheCopying();

    // The read after the stop has not come back, and the page still holds the one from before it.
    expect(thanks()).toBeNull();
    await act(async () => {
      answer(person({ accounts: [{ ref: 'acct-1', grant: stopped }] }));
    });
    expect(thanks()).toBeNull();
  });

  it('on a migration’s own link too', async () => {
    readMock.mockResolvedValueOnce(one({ justConnected: true })).mockResolvedValue(one({ grant: stopped }));
    withdrawMock.mockResolvedValue({ withdrawnAt: NOW, atGoogle: 'revoked' });
    renderPage('en', '/view/v.0189abcd.S3cretOfAMigrationsOwnLink0189');
    await screen.findByText(/^This page works until /);
    expect(thanks()).not.toBeNull();

    await userEvent.click(await screen.findByRole('button', { name: 'Stop copying' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, stop' }));
    await screen.findByRole('heading', { name: 'Copying has stopped' });
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));

    await waitFor(() => expect(thanks()).toBeNull());
  });

  it('after they remove their password from an account they connected', async () => {
    const destination = { ref: 'dest-1', provider: 'soverin', drive: false };
    readMock
      .mockResolvedValueOnce(person({ justConnected: true, destinations: [destination] }))
      .mockResolvedValue(person());
    withdrawDestinationMock.mockResolvedValue({ withdrawnAt: NOW, provider: 'soverin', drive: false });
    renderPage();
    await opened();
    expect(thanks()).not.toBeNull();

    const section = screen.getByRole('region', { name: 'Your account at Soverin' });
    await userEvent.click(within(section).getByRole('button', { name: 'Remove my password' }));
    await userEvent.click(within(section).getByRole('button', { name: 'Yes, remove it' }));

    await waitFor(() => expect(withdrawDestinationMock).toHaveBeenCalledWith(LINK, 'dest-1'));
    await waitFor(() => expect(thanks()).toBeNull());
  });

  it('still thanks for another account, connected within the hour, that stands', async () => {
    const two = (first: Record<string, unknown>) => ({
      accounts: [
        { ref: 'acct-1', grant: first },
        { ref: 'acct-2', grant: { state: 'granted' as const } },
      ],
      migrations: [
        { from: 'gmail', to: 'soverin', state: 'active' as const, started: true, domains: [row], account: 'acct-1' },
        { from: 'dropbox', to: 'nextcloud', state: 'active' as const, started: true, domains: [row], account: 'acct-2' },
      ],
    });
    readMock
      .mockResolvedValueOnce(person({ justConnected: true, ...two({ state: 'granted' as const }) }))
      // The server still says it: the second account was connected within the hour too, and stands.
      .mockResolvedValue(person({ justConnected: true, ...two(stopped) }));
    withdrawAccountMock.mockResolvedValue({ withdrawnAt: NOW, atGoogle: 'revoked' });
    renderPage();
    await opened();

    await userEvent.click((await screen.findAllByRole('button', { name: 'Stop copying' }))[0]!);
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, stop' }));
    await screen.findByRole('heading', { name: 'Copying has stopped' });
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    await title();

    await waitFor(() => expect(thanks()).not.toBeNull());
  });
});

describe('what the permission allows, under The access you gave', () => {
  const withPermission = (permission: string | undefined, from = 'gmail') =>
    person({
      accounts: [{ ref: 'acct-1', grant: { state: 'granted' as const, ...(permission ? { permission } : {}) } }],
      migrations: [{ from, to: 'soverin', state: 'active' as const, started: true, domains: [row], account: 'acct-1' }],
    });
  const access = async (): Promise<HTMLElement> =>
    (await screen.findByRole('heading', { name: 'The access you gave' })).closest('section')!;

  it('read-only, where the provider holds what it recorded to reading', async () => {
    readMock.mockResolvedValue(withPermission('read-only'));
    renderPage();
    expect(
      within(await access()).getByText('The access is read-only. Nothing is ever deleted or changed at your end.'),
    ).toBeInTheDocument();
  });

  it('a permission that also allows changes, by the provider that recorded it', async () => {
    readMock.mockResolvedValue(withPermission('allows-changes'));
    renderPage();
    expect(
      within(await access()).getByText(
        'Ownpace only reads. Nothing is ever deleted or changed at your end. The permission Google recorded also allows changes. Ownpace makes none.',
      ),
    ).toBeInTheDocument();
  });

  it('one the provider added: a permission this account had already given the same app', async () => {
    readMock.mockResolvedValue(withPermission('widened', 'microsoft'));
    renderPage();
    expect(
      within(await access()).getByText(
        'Ownpace only reads. Nothing is ever deleted or changed at your end. Microsoft 365 also added permissions this account had already given the same app. One of them allows changes. Ownpace makes none.',
      ),
    ).toBeInTheDocument();
  });

  it('in Dutch, and with je where their pages say je', async () => {
    readMock.mockResolvedValue(withPermission('allows-changes'));
    const first = renderPage('nl');
    expect(
      await screen.findByText(
        'Ownpace leest alleen. Aan uw kant wordt nooit iets verwijderd of gewijzigd. De toestemming die Google heeft vastgelegd, staat ook wijzigingen toe. Ownpace brengt er geen aan.',
      ),
    ).toBeInTheDocument();
    first.unmount();

    readMock.mockResolvedValue({ ...withPermission('read-only'), language: 'nl', register: 'informal' });
    renderPage('nl');
    expect(
      await screen.findByText('De toegang is alleen-lezen. Aan je kant wordt nooit iets verwijderd of gewijzigd.'),
    ).toBeInTheDocument();
  });

  it('nothing where the server does not know it, and never read-only by default', async () => {
    readMock.mockResolvedValue(withPermission(undefined));
    renderPage();
    const section = await access();
    expect(section.textContent).not.toMatch(/read-only|only reads|allows changes/i);
  });

  it('a word this page does not know is read as none, and the page still opens', async () => {
    readMock.mockResolvedValue(withPermission('something-newer'));
    renderPage();
    const section = await access();
    expect(section.textContent).not.toMatch(/read-only|only reads|something-newer/i);
  });

  it('on a migration’s own link too, and not once the access was taken back', async () => {
    readMock.mockResolvedValue(one({ grant: { state: 'granted', permission: 'read-only' } }));
    const first = renderPage();
    expect(await screen.findByText('The access is read-only. Nothing is ever deleted or changed at your end.')).toBeInTheDocument();
    first.unmount();

    readMock.mockResolvedValue(one({ grant: { state: 'withdrawn', withdrawnAt: new Date().toISOString() } }));
    renderPage();
    await opened();
    expect(screen.queryByText(/read-only/i)).toBeNull();
  });
});
