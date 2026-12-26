// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE WAY TO *WHO STILL WRITES TO A MAILBOX* (workplan 0188 §6, §6.4).
 *
 * Drawn only for a mailbox the server names: so nothing where the list is
 * switched off, nothing for a migration that is not the reader's or copies no
 * mail, and nothing when the question could not be asked. Never a link to a
 * page that would refuse whoever follows it.
 */
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WhoWritesAccountLink, WhoWritesEntry, whoWritesAccountPath, whoWritesPath } from './WhoWritesEntry.tsx';
import { fetchWhoWritesOverview } from '../services/correspondent-service.ts';

vi.mock('../services/correspondent-service', () => ({ fetchWhoWritesOverview: vi.fn() }));

const renderWith = (mappingIds: string[], as?: 'card' | 'lines', level?: 2 | 3) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <WhoWritesEntry mappingIds={mappingIds} as={as} level={level} />
        <p>the page around it</p>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const MINE = { mappingId: 'm 1', mailbox: 'jan@old.example', consented: false, cannotStart: null, accountId: null };

beforeEach(() => vi.resetAllMocks());

describe('the entry', () => {
  it('links each of the reader’s own mailboxes among these migrations to its page', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({ enabled: true, mailboxes: [MINE, { ...MINE, mappingId: 'm-2', mailbox: 'jan2@old.example' }], accounts: [] });
    renderWith(['m 1', 'm-3']);
    expect(await screen.findByRole('heading', { name: 'Subscriptions/services' })).toBeInTheDocument();
    // What it is for, and when it can be done: as soon as a mailbox is in a migration, also
    // before its mail is copied (the owner, 2026-12-26: *"That should be made more clear"*).
    // On the page, not under a fold: it is what the owner asked to be clear.
    const said = screen.getByText(
      'See who still writes to your old address, and stop it or give them your new one. ' +
        'You can do this as soon as a mailbox is in a migration, also before its mail is copied, and until 90 days after its mail migration has finished. The old mailbox must still be there to read.',
    );
    expect(said).toBeVisible();
    expect(said.closest('details')).toBeNull();
    const link = screen.getByRole('link', { name: 'Who still writes to jan@old.example?' });
    expect(link).toHaveAttribute('href', '/mappings/m%201/who-writes');
    expect(whoWritesPath('m 1')).toBe('/mappings/m%201/who-writes');
    // The other mailbox is the reader's too, and not among these migrations.
    expect(screen.queryByText(/jan2@old\.example/)).not.toBeInTheDocument();
  });

  // A person's page has `h2` sections; a migration's own page has `h3`.
  it.each([
    [undefined, 2],
    [3 as const, 3],
  ])('is a card whose heading is of the level of the page around it (%s)', async (level, expected) => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({ enabled: true, mailboxes: [MINE], accounts: [] });
    renderWith(['m 1'], 'card', level);
    expect(await screen.findByRole('heading', { name: 'Subscriptions/services', level: expected })).toBeInTheDocument();
  });

  it('is lines inside a step on Finish, with no heading of its own', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({ enabled: true, mailboxes: [MINE], accounts: [] });
    renderWith(['m 1'], 'lines');
    expect(await screen.findByRole('link', { name: 'Who still writes to jan@old.example?' })).toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByText(/also before its mail is copied, and until 90 days after its mail migration has finished/)).toBeInTheDocument();
  });

  it.each([
    ['the list is switched off here', { enabled: false, mailboxes: [], accounts: [] }],
    ['none of these migrations is a mailbox of the reader’s own', { enabled: true, mailboxes: [{ ...MINE, mappingId: 'somebody-elses' }], accounts: [] }],
  ])('draws nothing where %s', async (_why, overview) => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue(overview);
    renderWith(['m 1']);
    await screen.findByText('the page around it');
    await vi.waitFor(() => expect(fetchWhoWritesOverview).toHaveBeenCalled());
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText('Subscriptions/services')).not.toBeInTheDocument();
  });

  it('draws nothing when the question could not be asked, and says nothing false', async () => {
    vi.mocked(fetchWhoWritesOverview).mockRejectedValue(new Error('network'));
    renderWith(['m 1']);
    await vi.waitFor(() => expect(fetchWhoWritesOverview).toHaveBeenCalled());
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('the page around it')).toBeInTheDocument();
  });
});

/**
 * THE LINK ON AN ACCOUNT'S ROW (workplan 0188 §12). The owner: *"having the
 * option to start the read on a mailbox added through Accounts tab"*. Drawn
 * for an account the server names, and for no other row of the page.
 */
describe('the link on the Accounts page', () => {
  const onARow = (accountId: string) =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <p>
            added last week
            <WhoWritesAccountLink accountId={accountId} before={<span> · </span>} />
          </p>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  const OFFERED = { enabled: true, mailboxes: [], accounts: [{ accountId: 'a 1', mailbox: 'jan@old.example', consented: false }] };

  it('leads from an account the server offers to that account’s own list', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue(OFFERED);
    onARow('a 1');
    const link = await screen.findByRole('link', { name: 'Who still writes to this mailbox?' });
    expect(link).toHaveAttribute('href', '/who-writes/accounts/a%201');
    expect(whoWritesAccountPath('a 1')).toBe('/who-writes/accounts/a%201');
    // With what stands before it on the row's line.
    expect(screen.getByText(/added last week/)).toHaveTextContent('added last week · Who still writes to this mailbox?');
  });

  // The owner: *"Why not include mailboxes that also are already in a migration?"* Such a
  // mailbox has its list already, under its migration: the row leads there, to the one list.
  it('leads from an account that is in a migration of the reader’s own to that migration’s list', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({
      enabled: true,
      mailboxes: [{ ...MINE, accountId: 'a 1' }, { ...MINE, mappingId: 'm-2', accountId: 'a-other' }],
      accounts: [],
    });
    onARow('a 1');
    const link = await screen.findByRole('link', { name: 'Who still writes to this mailbox?' });
    expect(link).toHaveAttribute('href', '/mappings/m%201/who-writes');
    expect(screen.getByText(/added last week/)).toHaveTextContent('added last week · Who still writes to this mailbox?');
  });

  it('leads to the page that names each, where several of the reader’s migrations read the one account', async () => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({
      enabled: true,
      mailboxes: [{ ...MINE, accountId: 'a 1' }, { ...MINE, mappingId: 'm-2', accountId: 'a 1' }],
      accounts: [],
    });
    onARow('a 1');
    expect(await screen.findByRole('link', { name: 'Who still writes to this mailbox?' })).toHaveAttribute('href', '/who-writes');
  });

  it('never offers a second list for a mailbox that has its migration’s: the migration’s wins', async () => {
    // What a server would not send, and what the page would do with it: one link, to the migration's list.
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue({ ...OFFERED, mailboxes: [{ ...MINE, accountId: 'a 1' }] });
    onARow('a 1');
    const links = await screen.findAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', '/mappings/m%201/who-writes');
  });

  it.each([
    ['another account of the organisation', OFFERED, 'a-2'],
    ['a list from an account is not turned on here', { enabled: true, mailboxes: [MINE], accounts: [] }, 'a 1'],
    ['an account a colleague’s mailbox is read from, and none of the reader’s', { enabled: true, mailboxes: [{ ...MINE, accountId: 'a-mine' }], accounts: [] }, 'a 1'],
    ['the list is switched off here', { enabled: false, mailboxes: [], accounts: [] }, 'a 1'],
  ])('draws nothing, and no separator, for %s', async (_why, overview, accountId) => {
    vi.mocked(fetchWhoWritesOverview).mockResolvedValue(overview);
    onARow(accountId);
    await vi.waitFor(() => expect(fetchWhoWritesOverview).toHaveBeenCalled());
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText(/added last week/).textContent).toBe('added last week');
  });

  it('draws nothing when the read fails: an offer, not a state', async () => {
    vi.mocked(fetchWhoWritesOverview).mockRejectedValue(new Error('network'));
    onARow('a 1');
    await vi.waitFor(() => expect(fetchWhoWritesOverview).toHaveBeenCalled());
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
