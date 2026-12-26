// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHO STILL WRITES TO A MAILBOX, THE PAGE (ADR-0056; workplan 0188 §6, T6).
 *
 * - Before the yes the page shows the notice and two buttons, and asks the
 *   server for nothing but the list's own state. The yes names the notice the
 *   server handed the page, and starts the reading it was given for. *Not
 *   now* writes nothing.
 * - The list says which of the two it is, how far the reading came, and its
 *   senders in three groups, each by its name WITH its domain. It holds no
 *   link.
 * - A sender opened is read again at the press; a link is the server's, shown
 *   with its host and opened by the person; none is shown for a sender the
 *   old provider did not confirm, and the page says why.
 * - *I gave them my new address* is offered only where the address changes.
 * - *Delete this list* asks once.
 * - A failed read is said as one, with the server's sentence, never as an
 *   empty list. A reading that stopped says why, by category.
 * - A Dutch reader reads Dutch, and the appliance says who sees the list there.
 *
 * Senders are invented.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import { LocaleProvider } from '../i18n/index.tsx';
import WhoWrites from './WhoWrites.tsx';
import type { Sender, SenderDetail, WhoWritesList, WhoWritesScan } from '../services/correspondent-service.ts';

const { service, isSelfHostMock } = vi.hoisted(() => ({
  service: {
    fetchWhoWrites: vi.fn(),
    giveWhoWritesConsent: vi.fn(),
    startWhoWritesScan: vi.fn(),
    fetchSender: vi.fn(),
    markSender: vi.fn(),
    deleteWhoWrites: vi.fn(),
    fetchWhoWritesOverview: vi.fn(),
  },
  isSelfHostMock: vi.fn(() => false),
}));
vi.mock('../services/correspondent-service', () => service);
vi.mock('../services/edition', () => ({ isSelfHost: isSelfHostMock }));

const MAPPING = 'm-jan';
const NOTICE = '2026-12-25';

const scan = (over: Partial<WhoWritesScan> = {}): WhoWritesScan => ({
  state: 'finished',
  startedAt: '2026-12-01T12:00:00.000Z',
  endedAt: '2026-12-01T12:01:00.000Z',
  foldersTotal: 3,
  foldersRead: 3,
  messagesRead: 1234,
  stoppedBecause: null,
  periodFrom: '2025-12-01T12:00:00.000Z',
  ...over,
});

const sender = (over: Partial<Sender>): Sender => ({
  id: 's-shop',
  kind: 'list',
  name: 'The Shop',
  domain: 'shop.example',
  messages: 12,
  firstSeenAt: '2026-01-05T10:00:00.000Z',
  lastSeenAt: '2026-11-01T10:00:00.000Z',
  howOften: 'monthly',
  offers: { link: true, mail: true, oneClick: true },
  confirmed: true,
  mark: null,
  markedAt: null,
  ...over,
});

const SHOP = sender({});
const BANK = sender({ id: 's-bank', kind: 'automated', name: 'Bank', domain: 'bank.example', messages: 1, howOften: 'few' });
const CLUB = sender({ id: 's-club', kind: 'unsure', name: null, domain: 'club.example', confirmed: false, howOften: null });

const list = (over: Partial<WhoWritesList> = {}): WhoWritesList => ({
  of: 'migration',
  mappingId: MAPPING,
  accountId: null,
  mailbox: 'jan@old.example',
  notice: NOTICE,
  consent: { at: '2026-12-01T12:00:00.000Z', notice: NOTICE },
  scan: scan(),
  cannotStart: null,
  address: { changes: false },
  senders: [SHOP, BANK, CLUB],
  ...over,
});
const BEFORE_THE_YES = list({ consent: null, scan: null, senders: [] });
/** What the doors answer once a list's 90 days are over, and the page says beforehand. */
const TERM_OVER = "This mailbox's mail migration finished more than 90 days ago, so a list can no longer be made for it.";

const detail = (over: Partial<SenderDetail> = {}): SenderDetail => ({
  sender: SHOP,
  ways: [
    { kind: 'link', url: 'https://shop.example/u/4', host: 'shop.example' },
    { kind: 'mail', href: 'mailto:leave@shop.example?subject=unsubscribe', address: 'leave@shop.example', subject: 'unsubscribe' },
  ],
  withheld: null,
  address: { changes: false },
  ...over,
});

/** A refusal as either edition answers it. */
const refusal = (status: number, error: string, message: string, messageNl: string): AxiosError =>
  new AxiosError('refused', undefined, undefined, null, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { error, message, messageNl },
  });

const BACK = 'the page before';
const HUB = "the migration's own page";
/**
 * THE LINKS THAT LEAD OUT OF THE APP. The list holds no link (0188 §6.2): a
 * sender's link is the server's, shown only once that sender is opened, and
 * it is always an address outside the app (`https:`, `mailto:`). So every
 * link on the page but the page's own two, by their exact addresses: to the
 * guide and to every mailbox, which their own case below holds.
 */
const THE_PAGES_OWN = ['/docs/new-address#tell-them', '/who-writes'];
const linksOut = () => screen.queryAllByRole('link').filter((a) => !THE_PAGES_OWN.includes(a.getAttribute('href') ?? ''));
function renderPage() {
  const user = userEvent.setup();
  render(
    <LocaleProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/before', `/mappings/${MAPPING}/who-writes`]} initialIndex={1}>
          <Routes>
            <Route path="/before" element={<p>{BACK}</p>} />
            <Route path="/mappings/:mappingId" element={<p>{HUB}</p>} />
            <Route path="/mappings/:mappingId/who-writes" element={<WhoWrites />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
  return user;
}

beforeEach(() => {
  vi.resetAllMocks();
  isSelfHostMock.mockReturnValue(false);
  service.fetchWhoWrites.mockResolvedValue(list());
  service.fetchSender.mockResolvedValue(detail());
  service.markSender.mockResolvedValue(SHOP);
  service.startWhoWritesScan.mockResolvedValue(scan({ state: 'queued' }));
  service.giveWhoWritesConsent.mockResolvedValue(list({ scan: null, senders: [] }));
  service.deleteWhoWrites.mockResolvedValue(BEFORE_THE_YES);
});
afterEach(() => {
  window.localStorage.removeItem('ownpace.locale');
});

describe('before the yes', () => {
  beforeEach(() => service.fetchWhoWrites.mockResolvedValue(BEFORE_THE_YES));

  it('shows the notice and two buttons, and has asked for nothing else', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Who still writes to jan@old.example?' })).toBeInTheDocument();
    expect(screen.getByText('Subscriptions/services')).toBeInTheDocument();
    for (const said of [
      'To make this list, Ownpace reads jan@old.example once more: who sent each message, when, and its unsubscribe lines. Not the subject, and not the message itself.',
      'It keeps one line per sender: newsletters, shops, services and accounts. Not people who simply wrote to you.',
      'Only you see the list.',
      'You can delete the list at any time. That also takes back this yes.',
      'Ownpace sends nothing. You unsubscribe or change your address yourself; the list shows how.',
      "The list is deleted at the latest 90 days after this mailbox's mail migration has finished.",
    ]) {
      expect(screen.getByText(said)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Yes, make the list' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeInTheDocument();
    // Nothing is ticked beforehand: there is nothing to tick.
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete this list' })).not.toBeInTheDocument();
    expect(service.startWhoWritesScan).not.toHaveBeenCalled();
    expect(service.fetchSender).not.toHaveBeenCalled();
  });

  it('gives the yes for the notice it was shown, and starts the reading it was given for', async () => {
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Yes, make the list' }));
    await waitFor(() => expect(service.startWhoWritesScan).toHaveBeenCalledWith(MAPPING));
    expect(service.giveWhoWritesConsent).toHaveBeenCalledWith(MAPPING, NOTICE);
    expect(service.giveWhoWritesConsent.mock.invocationCallOrder[0]!).toBeLessThan(
      service.startWhoWritesScan.mock.invocationCallOrder[0]!,
    );
  });

  // Up to the migration's own page, as the bar's arrow goes: never back in
  // history, which for a link opened from a mail is out of the product.
  it("writes nothing on Not now, and goes up to the migration's page, not back in history", async () => {
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(await screen.findByText(HUB)).toBeInTheDocument();
    expect(screen.queryByText(BACK)).not.toBeInTheDocument();
    expect(service.giveWhoWritesConsent).not.toHaveBeenCalled();
    expect(service.startWhoWritesScan).not.toHaveBeenCalled();
  });

  it('says the server’s sentence when the yes is refused, and starts no reading', async () => {
    service.giveWhoWritesConsent.mockRejectedValue(
      refusal(409, 'wrong_notice', 'The notice has changed. Read it again.', 'De tekst is gewijzigd. Lees hem opnieuw.'),
    );
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Yes, make the list' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved: The notice has changed. Read it again.');
    expect(service.startWhoWritesScan).not.toHaveBeenCalled();
  });

  it('says who sees the list on the appliance, where nobody signs in', async () => {
    isSelfHostMock.mockReturnValue(true);
    renderPage();
    expect(await screen.findByText('Whoever can open the pages of this appliance sees the list.')).toBeInTheDocument();
    expect(screen.queryByText('Only you see the list.')).not.toBeInTheDocument();
  });

  // The owner's first reading on the OTA stack (2026-12-26): a yes was asked
  // and given, and the reading it was given for was then refused, because it
  // still waited for the first copy of the mailbox's mail. It no longer
  // waits (the owner: *"Maybe one likes to cleanup first?"*), so a mailbox
  // whose mail is still being copied is asked its yes like any other, and
  // nothing on the page speaks of a first copy.
  it('asks the yes of a mailbox whose mail is still being copied, like any other', async () => {
    renderPage();
    expect(await screen.findByRole('button', { name: 'Yes, make the list' })).toBeInTheDocument();
    expect(screen.queryByText(/first copy/)).not.toBeInTheDocument();
  });

  // A list is deleted at the latest 90 days after its mailbox's mail
  // migration finished, so none is made after that day. Nothing is asked
  // that cannot be done: the notice is there to read, and no yes.
  it('asks no yes once the 90 days after the mail migration are over, and says so', async () => {
    service.fetchWhoWrites.mockResolvedValue(list({ consent: null, scan: null, senders: [], cannotStart: 'term_over' }));
    renderPage();
    expect(await screen.findByText(TERM_OVER)).toBeInTheDocument();
    expect(screen.getByText('Only you see the list.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yes, make the list' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Not now' })).not.toBeInTheDocument();
    // Said as a fact of the page, not as a refusal: nothing was pressed.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(service.giveWhoWritesConsent).not.toHaveBeenCalled();
    expect(service.startWhoWritesScan).not.toHaveBeenCalled();
  });
});

describe('the list', () => {
  it('names each sender with its domain, in three groups, and holds no link', async () => {
    renderPage();
    const newsletters = await screen.findByRole('region', { name: 'Newsletters and marketing' });
    expect(within(newsletters).getByText('The Shop (shop.example)')).toBeInTheDocument();
    expect(within(newsletters).getByText('last on November 1, 2026 · 12 messages · about monthly')).toBeInTheDocument();
    const accounts = screen.getByRole('region', { name: 'Accounts and services' });
    expect(within(accounts).getByText('Bank (bank.example)')).toBeInTheDocument();
    expect(within(accounts).getByText('last on November 1, 2026 · 1 message')).toBeInTheDocument();
    // A sender with no name is its domain, and never a name alone.
    expect(within(screen.getByRole('region', { name: 'Not sure' })).getByText('club.example')).toBeInTheDocument();
    for (const group of ['Newsletters and marketing', 'Accounts and services', 'Not sure']) {
      expect(within(screen.getByRole('region', { name: group })).queryByRole('link')).not.toBeInTheDocument();
    }
    expect(linksOut()).toEqual([]);
    expect(service.fetchSender).not.toHaveBeenCalled();
  });

  // The page's own two links, both to pages of the app: the guide for the way
  // by hand, in a new tab as every guide link, and every mailbox of the reader's.
  it('links the guide it is the tool for, and the page of every mailbox', async () => {
    renderPage();
    await screen.findByRole('region', { name: 'Newsletters and marketing' });
    const links = screen.getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/docs/new-address#tell-them', '/who-writes']);
    expect(links[0]).toHaveAttribute('target', '_blank');
    expect(links[1]).toHaveTextContent('All your mailboxes');
  });

  it('says to a screen reader that it is loading', async () => {
    service.fetchWhoWrites.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    // And offers nothing yet.
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  // Switched off here, or somebody else's mailbox: the refusal is said, and the page offers nothing.
  it('offers no link at all on a page that was refused', async () => {
    service.fetchWhoWrites.mockRejectedValue(
      refusal(404, 'not_enabled', 'This list is not turned on here.', 'Deze lijst staat hier niet aan.'),
    );
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('The list could not be read. This list is not turned on here.');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  // No confirmed row is not the news that the address stays: a mailbox that
  // leaves its provider has none either, until its new address is confirmed.
  // The owner's first reading on the OTA stack (2026-12-26) was told that
  // its address stays, of a mailbox that was leaving its provider.
  it('says that no new address is confirmed and where one is, and never that the address stays', async () => {
    renderPage();
    expect(
      await screen.findByText(
        'No new address is confirmed for this mailbox, so the list shows only how to stop a sender. Does your address change? Confirm the new address first, under Addresses on your own page. The list then also shows how to give it to each sender.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/stays the same/)).not.toBeInTheDocument();
  });

  it('says what the address changes to', async () => {
    service.fetchWhoWrites.mockResolvedValue(list({ address: { changes: true, newAddress: 'jan@new.example' } }));
    renderPage();
    expect(await screen.findByText('Your address changes to jan@new.example: tell each sender, or stop it.')).toBeInTheDocument();
  });

  it('says when it was read, and offers to look again', async () => {
    const user = renderPage();
    expect(await screen.findByText(/^Read on .*: 1,234 messages since December 1, 2025\.$/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Look again' }));
    expect(service.startWhoWritesScan).toHaveBeenCalledWith(MAPPING);
  });

  it('says how far a reading under way came, and offers no second one', async () => {
    service.fetchWhoWrites.mockResolvedValue(list({ scan: scan({ state: 'reading', foldersRead: 1, endedAt: null }), senders: [SHOP] }));
    renderPage();
    expect(await screen.findByText('Reading: 1 of 3 folders, 1,234 messages so far.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Look again' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Go on' })).not.toBeInTheDocument();
    // Nothing found is said only after a reading that finished.
    expect(screen.queryByText(/^Nothing found/)).not.toBeInTheDocument();
  });

  it('says why a reading stopped, by its category, and offers to go on', async () => {
    service.fetchWhoWrites.mockResolvedValue(
      list({ scan: scan({ state: 'stopped', foldersRead: 2, stoppedBecause: 'access_ended' }), senders: [] }),
    );
    renderPage();
    expect(await screen.findByText('Stopped at 2 of 3 folders: Ownpace no longer has access to this mailbox.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go on' })).toBeInTheDocument();
    expect(screen.queryByText(/^Nothing found/)).not.toBeInTheDocument();
  });

  // The two stops of 2026-12-26: an operator's hold, where the next part
  // could not be put back by itself, and a reading a restart cut short.
  it.each([
    ['held', 'Ownpace is paused at the moment. Go on later.'],
    ['interrupted', 'the reading was interrupted. Nothing is lost: go on where it stopped.'],
  ])('says a reading stopped as %s in its own words', async (stoppedBecause, words) => {
    service.fetchWhoWrites.mockResolvedValue(list({ scan: scan({ state: 'stopped', foldersRead: 1, stoppedBecause }), senders: [] }));
    renderPage();
    expect(await screen.findByText(`Stopped at 1 of 3 folders: ${words}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go on' })).toBeInTheDocument();
  });

  it('says a category it does not know as a failure, never as nothing', async () => {
    service.fetchWhoWrites.mockResolvedValue(list({ scan: scan({ state: 'stopped', stoppedBecause: 'a_new_one' }), senders: [] }));
    renderPage();
    expect(await screen.findByText('Stopped at 3 of 3 folders: something went wrong. Try again later.')).toBeInTheDocument();
  });

  it('says that nothing was found only after a reading that finished', async () => {
    service.fetchWhoWrites.mockResolvedValue(list({ senders: [] }));
    renderPage();
    expect(
      await screen.findByText('Nothing found: no newsletter, shop, service or account wrote to this mailbox in the last 12 months.'),
    ).toBeInTheDocument();
  });

  // A list in its last hours, before the nightly clean-up deletes it: it is
  // still there to read and to delete, and reads no more. The start gives
  // way to why, said as a fact of the page and not as a refusal.
  it('offers no new reading of a list whose 90 days are over, and still shows and deletes it', async () => {
    service.fetchWhoWrites.mockResolvedValue(list({ cannotStart: 'term_over' }));
    renderPage();
    expect(await screen.findByText(TERM_OVER)).toBeInTheDocument();
    for (const name of ['Start reading', 'Go on', 'Look again']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('The Shop (shop.example)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete this list' })).toBeInTheDocument();
    expect(service.startWhoWritesScan).not.toHaveBeenCalled();
  });

  it('offers the start of a list that was never read, inside its 90 days', async () => {
    service.fetchWhoWrites.mockResolvedValue(list({ scan: scan({ state: 'never' }), senders: [] }));
    renderPage();
    expect(await screen.findByRole('button', { name: 'Start reading' })).toBeInTheDocument();
    expect(screen.queryByText(TERM_OVER)).not.toBeInTheDocument();
  });

  it('says the server’s sentence when a reading cannot start yet, and keeps the list', async () => {
    service.startWhoWritesScan.mockRejectedValue(
      refusal(
        409,
        'scan_pace',
        'On Free this mailbox is read for the list once a day at most. You can look again later.',
        'Met Gratis wordt deze mailbox hooguit één keer per dag voor de lijst gelezen. U kunt later opnieuw kijken.',
      ),
    );
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Look again' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Not started: On Free this mailbox is read for the list once a day at most. You can look again later.',
    );
    expect(screen.getByText('The Shop (shop.example)')).toBeInTheDocument();
  });
});

describe('a read that failed', () => {
  it('is said as one, with the server’s sentence, and never as an empty list', async () => {
    service.fetchWhoWrites.mockRejectedValue(
      refusal(403, 'not_your_mailbox', 'This list is only for the person whose mailbox it is.', 'Deze lijst is alleen voor wie de mailbox heeft.'),
    );
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The list could not be read. This list is only for the person whose mailbox it is.',
    );
    expect(screen.queryByText(/^Nothing found/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yes, make the list' })).not.toBeInTheDocument();
  });
});

describe('one sender, opened', () => {
  it('is read again at the press, and shows what its own mail offers, opened by the person', async () => {
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'What can I do about The Shop (shop.example)?' }));
    expect(service.fetchSender).toHaveBeenCalledWith(MAPPING, 's-shop');
    expect(await screen.findByText('Ownpace sends nothing. You do this yourself:')).toBeInTheDocument();
    const page = screen.getByRole('link', { name: 'Open their unsubscribe page at shop.example' });
    expect(page).toHaveAttribute('href', 'https://shop.example/u/4');
    expect(page).toHaveAttribute('target', '_blank');
    expect(page.getAttribute('rel')).toContain('noopener');
    expect(page.getAttribute('rel')).toContain('noreferrer');
    expect(screen.getByRole('link', { name: 'Write to leave@shop.example from your own mail program' })).toHaveAttribute(
      'href',
      'mailto:leave@shop.example?subject=unsubscribe',
    );
    expect(
      screen.getByText('Or open their mail of November 1, 2026 in your old mailbox: a mail like this has its own link at the bottom.'),
    ).toBeInTheDocument();
  });

  it('shows no link for a sender the old provider did not confirm, and says why', async () => {
    service.fetchSender.mockResolvedValue(detail({ sender: CLUB, ways: [], withheld: 'not_confirmed' }));
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'What can I do about club.example?' }));
    expect(
      await screen.findByText(
        'No link is shown: your old provider did not confirm that this mail really came from club.example. Do not use a link in such a mail; go to their site yourself.',
      ),
    ).toBeInTheDocument();
    // No link anywhere on the page but the page's own two, and none in the list.
    expect(linksOut()).toEqual([]);
    expect(within(screen.getByRole('region', { name: 'Not sure' })).queryByRole('link')).not.toBeInTheDocument();
  });

  it('says so when the mail offers nothing Ownpace can read', async () => {
    service.fetchSender.mockResolvedValue(detail({ sender: BANK, ways: [] }));
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'What can I do about Bank (bank.example)?' }));
    expect(await screen.findByText('Their mail offers no unsubscribe link that Ownpace can read.')).toBeInTheDocument();
  });

  it('says the server’s sentence when the old mailbox cannot be read now', async () => {
    service.fetchSender.mockRejectedValue(
      refusal(409, 'mailbox_not_readable', 'The old mailbox could not be read just now.', 'De oude mailbox kon nu niet worden gelezen.'),
    );
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'What can I do about The Shop (shop.example)?' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not read: The old mailbox could not be read just now.');
    expect(linksOut()).toEqual([]);
    expect(within(screen.getByRole('region', { name: 'Newsletters and marketing' })).queryByRole('link')).not.toBeInTheDocument();
  });

  it('marks what the person did, and offers the new address only where the address changes', async () => {
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'What can I do about The Shop (shop.example)?' }));
    await screen.findByText('Ownpace sends nothing. You do this yourself:');
    expect(screen.queryByRole('button', { name: 'I gave them my new address' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear my mark' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'I stopped this' }));
    expect(service.markSender).toHaveBeenCalledWith(MAPPING, 's-shop', 'stopped');
  });

  it('offers the new address where the address changes, with how to keep a sender', async () => {
    const changes = { changes: true, newAddress: 'jan@new.example' } as const;
    service.fetchWhoWrites.mockResolvedValue(list({ address: changes, senders: [sender({ mark: 'stopped', markedAt: '2026-12-02T10:00:00.000Z' })] }));
    service.fetchSender.mockResolvedValue(detail({ address: changes }));
    const user = renderPage();
    expect(await screen.findByText('Stopped')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'What can I do about The Shop (shop.example)?' }));
    expect(
      await screen.findByText(
        'Want to keep this? First give them your new address, jan@new.example, at their site or by answering them. When their mail arrives at the new address, stop the old one.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'I gave them my new address' }));
    expect(service.markSender).toHaveBeenCalledWith(MAPPING, 's-shop', 'moved');
    // A mark can be taken off.
    expect(screen.getByRole('button', { name: 'Clear my mark' })).toBeInTheDocument();
  });
});

describe('deleting the list', () => {
  it('asks once, and deletes only on the yes', async () => {
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Delete this list' }));
    expect(service.deleteWhoWrites).not.toHaveBeenCalled();
    expect(screen.getByText('Delete the list and take back your yes?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'No, keep it' }));
    expect(service.deleteWhoWrites).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete this list' }));
    service.fetchWhoWrites.mockResolvedValue(BEFORE_THE_YES);
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    expect(service.deleteWhoWrites).toHaveBeenCalledWith(MAPPING);
    // The page is the yes again: the list and the yes are gone together.
    expect(await screen.findByRole('button', { name: 'Yes, make the list' })).toBeInTheDocument();
  });
});

/**
 * A LIST MADE FROM AN ACCOUNT (workplan 0188 §12). The owner: *"I want to use
 * this new features after a mailbox was added as an account. So, even before
 * it was added within a migration."* The same page, at an address of its own,
 * asking the account's doors; what differs is what the yes says.
 */
describe('a list made from an account', () => {
  const ACCOUNT = 'acc 1';
  const ACCOUNT_NOTICE = '2026-12-26-account';
  const ofAnAccount = (over: Partial<WhoWritesList> = {}): WhoWritesList =>
    list({ of: 'account', mappingId: null, accountId: ACCOUNT, notice: ACCOUNT_NOTICE, ...over });
  const BEFORE_ITS_YES = ofAnAccount({ consent: null, scan: null, senders: [] });
  const BACK_TO_ACCOUNTS = 'the Accounts page';
  const ITS_MIGRATIONS_LIST = 'the list on its migration’s page';
  function renderAccountPage() {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter initialEntries={['/before', `/who-writes/accounts/${encodeURIComponent(ACCOUNT)}`]} initialIndex={1}>
            <Routes>
              <Route path="/before" element={<p>{BACK}</p>} />
              <Route path="/connections" element={<p>{BACK_TO_ACCOUNTS}</p>} />
              <Route path="/mappings/:mappingId/who-writes" element={<p>{ITS_MIGRATIONS_LIST}</p>} />
              <Route path="/who-writes/accounts/:accountId" element={<WhoWrites />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
    return user;
  }
  beforeEach(() => {
    service.fetchWhoWrites.mockResolvedValue(BEFORE_ITS_YES);
    service.giveWhoWritesConsent.mockResolvedValue(ofAnAccount({ scan: null, senders: [] }));
  });

  it('asks the account’s own doors, and its heading is the page’s first: no migration’s bar stands above it', async () => {
    renderAccountPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Who still writes to jan@old.example?' })).toBeInTheDocument();
    expect(service.fetchWhoWrites).toHaveBeenCalledWith({ accountId: ACCOUNT });
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });

  it('says first that the yes is for the reader’s own mailbox, and that the list is kept 90 days from the yes', async () => {
    renderAccountPage();
    const lines = (await screen.findAllByRole('listitem')).map((line) => line.textContent);
    expect(lines[0]).toBe('Say yes only for your own mailbox. With your yes you say that jan@old.example is yours.');
    expect(lines).toContain(
      'The list is deleted at the latest 90 days after your yes. If this mailbox is in a migration by then, at the latest 90 days after its mail migration has finished.',
    );
    // A migration's words about how long are not an account's.
    expect(lines).not.toContain("The list is deleted at the latest 90 days after this mailbox's mail migration has finished.");
    expect(screen.getByRole('button', { name: 'Yes, this is my mailbox: make the list' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yes, make the list' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('gives the yes for the account’s notice, to the account’s door, and starts the reading there', async () => {
    const user = renderAccountPage();
    await user.click(await screen.findByRole('button', { name: 'Yes, this is my mailbox: make the list' }));
    await waitFor(() => expect(service.startWhoWritesScan).toHaveBeenCalledWith({ accountId: ACCOUNT }));
    expect(service.giveWhoWritesConsent).toHaveBeenCalledWith({ accountId: ACCOUNT }, ACCOUNT_NOTICE);
  });

  it('writes nothing on Not now, and goes back to Accounts', async () => {
    const user = renderAccountPage();
    await user.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(await screen.findByText(BACK_TO_ACCOUNTS)).toBeInTheDocument();
    expect(service.giveWhoWritesConsent).not.toHaveBeenCalled();
  });

  it('shows its senders, opens one and marks it through the account’s doors, and deletes it there', async () => {
    service.fetchWhoWrites.mockResolvedValue(ofAnAccount());
    const user = renderAccountPage();
    // No new address can be confirmed for a mailbox in no migration: the list says so, and
    // sends nobody to a page of Addresses that this mailbox does not have.
    expect(
      await screen.findByText(
        'This mailbox is in no migration yet, so no new address is known for it and the list shows only how to stop a sender. Once the mailbox is in a migration and its new address is confirmed there, the list goes along and also shows how to give it to each sender.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/under Addresses on your own page/)).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'What can I do about The Shop (shop.example)?' }));
    await waitFor(() => expect(service.fetchSender).toHaveBeenCalledWith({ accountId: ACCOUNT }, 's-shop'));
    await user.click(await screen.findByRole('button', { name: 'I stopped this' }));
    expect(service.markSender).toHaveBeenCalledWith({ accountId: ACCOUNT }, 's-shop', 'stopped');
    await user.click(screen.getByRole('button', { name: 'Delete this list' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    expect(service.deleteWhoWrites).toHaveBeenCalledWith({ accountId: ACCOUNT });
  });

  // The account was put into a migration since: its list is that migration's now.
  it('goes to the migration’s list when the account is in a migration now', async () => {
    const inAMigration = refusal(409, 'in_a_migration', 'This mailbox is in a migration.', 'Deze mailbox staat in een migratie.');
    (inAMigration.response!.data as Record<string, unknown>).mappingId = MAPPING;
    service.fetchWhoWrites.mockRejectedValue(inAMigration);
    renderAccountPage();
    expect(await screen.findByText(ITS_MIGRATIONS_LIST)).toBeInTheDocument();
  });

  it('says the server’s sentence where a list from an account is not turned on, and offers nothing', async () => {
    service.fetchWhoWrites.mockRejectedValue(
      refusal(
        409,
        'accounts_not_enabled',
        'Making this list from an account that is in no migration is not turned on here.',
        'Deze lijst maken van een account dat in geen migratie staat, staat hier niet aan.',
      ),
    );
    renderAccountPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The list could not be read. Making this list from an account that is in no migration is not turned on here.',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('reads the account’s yes in Dutch', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    renderAccountPage();
    const lines = (await screen.findAllByRole('listitem')).map((line) => line.textContent);
    expect(lines[0]).toBe('Zeg alleen ja voor uw eigen mailbox. Met uw ja zegt u dat jan@old.example van u is.');
    expect(lines).toContain(
      'De lijst wordt uiterlijk 90 dagen na uw ja verwijderd. Staat deze mailbox dan in een migratie, dan uiterlijk 90 dagen na het afronden van de mailmigratie.',
    );
    expect(screen.getByRole('button', { name: 'Ja, dit is mijn mailbox: maak de lijst' })).toBeInTheDocument();
  });
});

describe('a Dutch reader', () => {
  it('reads the page in Dutch, the server’s refusal included', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    service.startWhoWritesScan.mockRejectedValue(
      refusal(
        409,
        'scan_pace',
        'On Free this mailbox is read for the list once a day at most. You can look again later.',
        'Met Gratis wordt deze mailbox hooguit één keer per dag voor de lijst gelezen. U kunt later opnieuw kijken.',
      ),
    );
    const user = renderPage();
    expect(await screen.findByRole('heading', { name: 'Wie schrijft er nog naar jan@old.example?' })).toBeInTheDocument();
    expect(screen.getByText('Abonnementen/diensten')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Nieuwsbrieven en marketing' })).toBeInTheDocument();
    expect(screen.getByText('laatst op 1 november 2026 · 12 berichten · ongeveer maandelijks')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Kijk opnieuw' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Niet gestart: Met Gratis wordt deze mailbox hooguit één keer per dag voor de lijst gelezen. U kunt later opnieuw kijken.',
    );
  });

  it('reads in Dutch that no new address is confirmed, and that the 90 days are over', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    service.fetchWhoWrites.mockResolvedValue(list({ scan: scan({ state: 'never' }), senders: [], cannotStart: 'term_over' }));
    renderPage();
    expect(
      await screen.findByText(
        'Voor deze mailbox is geen nieuw adres bevestigd. De lijst laat daarom alleen zien hoe u een afzender stopt. Verandert uw adres? Bevestig dan eerst het nieuwe adres, onder Adressen op uw eigen pagina. Daarna laat de lijst ook zien hoe u het aan elke afzender doorgeeft.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'De mailmigratie van deze mailbox is meer dan 90 dagen geleden afgerond. Daarom kan er geen lijst meer voor worden gemaakt.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/blijft hetzelfde/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Begin met lezen' })).not.toBeInTheDocument();
  });
});
