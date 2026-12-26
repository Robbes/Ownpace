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
        { mappingId: 'm 1', mailbox: 'jan@old.example', consented: true },
        { mappingId: 'm-2', mailbox: 'jan2@old.example', consented: false },
      ],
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
    // The way by hand is one link away.
    expect(screen.getByRole('link', { name: /^Guide: / })).toHaveAttribute('href', '/docs/new-address#make-the-list');
  });

  it('says that the list is not turned on here, and names no mailbox', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({ enabled: false, mailboxes: [] });
    renderPage();
    expect(await screen.findByText('This list is not turned on here.')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.queryByText(/no mailbox of yours/)).not.toBeInTheDocument();
    // And nothing else of it: no description of what it does, and no way on.
    expect(screen.queryByText(/See who still writes/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('says that no mailbox here is the reader’s, which is not the same as switched off', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({ enabled: true, mailboxes: [] });
    renderPage();
    expect(await screen.findByText('There is no mailbox of yours here whose mail Ownpace copies.')).toBeInTheDocument();
    expect(screen.queryByText('This list is not turned on here.')).not.toBeInTheDocument();
  });

  it('says a read that failed as a failure, never as no mailboxes', async () => {
    vi.mocked(fetchWhoWritesOverview).mockRejectedValue(new Error('network'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('The list could not be read.');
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
      mailboxes: [{ mappingId: 'm-1', mailbox: 'jan@old.example', consented: false }],
    });
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Abonnementen/diensten' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Wie schrijft er nog naar jan@old.example?' })).toBeInTheDocument();
    expect(screen.getByText('Nog geen lijst')).toBeInTheDocument();
  });
});
