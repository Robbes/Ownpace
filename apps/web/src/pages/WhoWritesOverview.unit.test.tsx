// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * SUBSCRIPTIONS/SERVICES: THE MENU'S PAGE (workplan 0188 §6.5).
 *
 * It names each mailbox the server offers and whether a list was made, and
 * leads to that mailbox's page. It holds no sender and no count. The three
 * answers that are not a list are each said as what they are (hard rule 9):
 * switched off here, no mailbox of the reader's, a read that failed.
 */
import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '../i18n/index.tsx';
import WhoWritesOverview from './WhoWritesOverview.tsx';
import { fetchWhoWritesOverview } from '../services/correspondent-service.ts';

vi.mock('../services/correspondent-service', () => ({ fetchWhoWritesOverview: vi.fn() }));

const renderPage = () =>
  render(
    <LocaleProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <WhoWritesOverview />
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.removeItem('ownpace.locale');
});

describe('the menu’s page', () => {
  it('names each mailbox, whether a list was made, and the way to its page', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({
      enabled: true,
      mailboxes: [
        { mappingId: 'm 1', mailbox: 'jan@old.example', consented: true, cannotStart: null, accountId: null },
        { mappingId: 'm-2', mailbox: 'jan2@old.example', consented: false, cannotStart: null, accountId: null },
      ],
      accounts: [],
    });
    renderPage();
    // One heading of the first level, the page's own (the bar's is a paragraph here).
    expect(await screen.findByRole('heading', { level: 1, name: 'Subscriptions/services' })).toBeInTheDocument();
    const rows = await screen.findAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByRole('link', { name: 'Who still writes to jan@old.example?' })).toHaveAttribute(
      'href',
      '/mappings/m%201/who-writes',
    );
    // What the server says of a mailbox is that a yes was given, not that a list was read.
    expect(rows[0]).toHaveTextContent('You said yes');
    expect(rows[0]).not.toHaveTextContent(/list made/i);
    expect(within(rows[1]!).getByRole('link', { name: 'Who still writes to jan2@old.example?' })).toHaveAttribute(
      'href',
      '/mappings/m-2/who-writes',
    );
    expect(rows[1]).toHaveTextContent('No list yet');
    // What the list is for, and when one can be made, each said once under the heading: two
    // things, so two paragraphs.
    expect(screen.getByText('See who still writes to your old address, and stop it or give them your new one.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'You can do this as soon as a mailbox is in a migration, also before its mail is copied, and until 90 days after its mail migration has finished. The old mailbox must still be there to read.',
      ),
    ).toBeInTheDocument();
    // The way by hand is one link away.
    expect(screen.getByRole('link', { name: /^Guide: / })).toHaveAttribute('href', '/docs/new-address#make-the-list');
  });

  // Where no list can be made for a mailbox any more, that is said beside
  // it, in the yes's place: no yes is taken once its 90 days are over.
  it('says beside a mailbox that its 90 days are over, whether or not a yes was given', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({
      enabled: true,
      mailboxes: [
        { mappingId: 'm-1', mailbox: 'jan@old.example', consented: true, cannotStart: 'term_over', accountId: null },
        { mappingId: 'm-2', mailbox: 'jan2@old.example', consented: false, cannotStart: 'term_over', accountId: null },
        { mappingId: 'm-3', mailbox: 'jan3@old.example', consented: false, cannotStart: null, accountId: null },
      ],
      accounts: [],
    });
    renderPage();
    const rows = await screen.findAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Finished more than 90 days ago');
    expect(rows[0]).not.toHaveTextContent('You said yes');
    expect(rows[1]).toHaveTextContent('Finished more than 90 days ago');
    expect(rows[2]).toHaveTextContent('No list yet');
    // Each still leads to its own page, which says the same in a sentence.
    expect(within(rows[0]!).getByRole('link')).toHaveAttribute('href', '/mappings/m-1/who-writes');
  });

  // The accounts that are in no migration yet (workplan 0188 §12): in the same
  // list, each leading to its own list's page, and the sentence under the
  // heading says that a list can be made before any migration.
  it('names the accounts a list can be made from before a migration, where the server offers them', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({
      enabled: true,
      mailboxes: [{ mappingId: 'm-1', mailbox: 'jan@old.example', consented: true, cannotStart: null, accountId: null }],
      accounts: [
        { accountId: 'a 1', mailbox: 'jan2@old.example', consented: false },
        { accountId: 'a-2', mailbox: 'jan3@old.example', consented: true },
      ],
    });
    renderPage();
    const rows = await screen.findAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByRole('link')).toHaveAttribute('href', '/mappings/m-1/who-writes');
    expect(within(rows[1]!).getByRole('link', { name: 'Who still writes to jan2@old.example?' })).toHaveAttribute(
      'href',
      '/who-writes/accounts/a%201',
    );
    expect(rows[1]).toHaveTextContent('No list yet');
    expect(within(rows[2]!).getByRole('link')).toHaveAttribute('href', '/who-writes/accounts/a-2');
    expect(rows[2]).toHaveTextContent('You said yes');
    expect(screen.getByText('See who still writes to your old address, and stop it or give them your new one.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'You can do this as soon as a mailbox is added under Accounts, also before it is in a migration, and until 90 days after its mail migration has finished. The old mailbox must still be there to read.',
      ),
    ).toBeInTheDocument();
    // A migration's sentence is not said beside it.
    expect(screen.queryByText(/as soon as a mailbox is in a migration,/)).not.toBeInTheDocument();
  });

  it('names an account alone where the reader has no migration of their own', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({
      enabled: true,
      mailboxes: [],
      accounts: [{ accountId: 'a-1', mailbox: 'jan@old.example', consented: false }],
    });
    renderPage();
    expect(await screen.findAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByText('There is no mailbox of yours here whose mail Ownpace copies.')).not.toBeInTheDocument();
  });

  it('says that the list is not turned on here, and names no mailbox', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({ enabled: false, mailboxes: [], accounts: [] });
    renderPage();
    expect(await screen.findByText('This list is not turned on here.')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.queryByText(/no mailbox of yours/)).not.toBeInTheDocument();
    // And nothing else of it: no description of what it does, and no way on.
    expect(screen.queryByText(/See who still writes/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('says that no mailbox here is the reader’s, which is not the same as switched off', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({ enabled: true, mailboxes: [], accounts: [] });
    renderPage();
    expect(await screen.findByText('There is no mailbox of yours here whose mail Ownpace copies.')).toBeInTheDocument();
    expect(screen.queryByText('This list is not turned on here.')).not.toBeInTheDocument();
  });

  it('says a read that failed as a failure, never as no mailboxes', async () => {
    vi.mocked(fetchWhoWritesOverview).mockRejectedValue(new Error('network'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('The list could not be read. network');
    expect(screen.queryByText('There is no mailbox of yours here whose mail Ownpace copies.')).not.toBeInTheDocument();
    expect(screen.queryByText('This list is not turned on here.')).not.toBeInTheDocument();
  });

  it('says to a screen reader that it is loading', async () => {
    vi.mocked(fetchWhoWritesOverview).mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
  });

  it('is in Dutch for a Dutch reader', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({
      enabled: true,
      mailboxes: [
        { mappingId: 'm-1', mailbox: 'jan@old.example', consented: false, cannotStart: null, accountId: null },
        { mappingId: 'm-2', mailbox: 'jan2@old.example', consented: true, cannotStart: null, accountId: null },
        { mappingId: 'm-3', mailbox: 'jan3@old.example', consented: false, cannotStart: 'term_over', accountId: null },
      ],
      accounts: [],
    });
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Abonnementen/diensten' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Wie schrijft er nog naar jan@old.example?' })).toBeInTheDocument();
    expect(screen.getByText('Nog geen lijst')).toBeInTheDocument();
    expect(screen.getByText('U zei ja')).toBeInTheDocument();
    expect(screen.getByText('Meer dan 90 dagen geleden afgerond')).toBeInTheDocument();
    expect(screen.getByText('Bekijk wie er nog naar uw oude adres schrijft, en stop het of geef uw nieuwe adres door.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Dat kan zodra een mailbox in een migratie staat, ook voordat de mail is gekopieerd, en tot 90 dagen nadat de mailmigratie is afgerond. De oude mailbox moet dan nog te lezen zijn.',
      ),
    ).toBeInTheDocument();
  });
});
