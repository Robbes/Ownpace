// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHO STILL WRITES TO A MAILBOX, THE PAGE (ADR-0056; workplan 0188 §6, T6).
 *
 * - Before the yes the page shows the notice and two buttons, and asks the
 *   server for nothing but the list's own state. The notice is five lines,
 *   each a label and what it says, in the privacy policy's order, with that
 *   policy linked beside the yes on managed. The yes names the notice these
 *   words are, and starts the reading it was given for. *Not now* writes
 *   nothing.
 * - The list says which of the two it is, how far the reading came, how many
 *   senders are settled, and its senders in three groups, each by its name
 *   WITH its domain. It holds no link.
 * - A row is one press that opens its sender, which is read again at that
 *   press; a link is the server's, shown with its host and opened by the
 *   person; none is shown for a sender the old provider did not confirm, and
 *   the page says why.
 * - *I gave them my new address* is offered only where the address changes.
 *   A mark settles its sender: the row closes, and says the mark at once.
 * - *Delete this list* asks once.
 * - A failed read is said as one, with the server's sentence, never as an
 *   empty list, and no heading names a mailbox the page does not know. A
 *   reading that stopped says why, by category.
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
import { CORRESPONDENT_ACCOUNT_NOTICE, CORRESPONDENT_NOTICE } from '@openmig/shared';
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
/** The notice the words of this build's yes are, which is also what the server of this build names. */
const NOTICE = CORRESPONDENT_NOTICE;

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
/**
 * A SENDER'S ROW IS ONE PRESS, named by what the row says: the sender with
 * its domain first, then what was marked and its facts. Found by that
 * beginning, whole: a row that named its sender without its domain would not
 * be found.
 */
const rowOf = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} `) });
const findRowOf = async (name: string) => {
  await screen.findAllByRole('button', { expanded: false });
  return rowOf(name);
};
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
    // The bar above the page says its name; the page does not say it a second time.
    expect(screen.queryByText('Subscriptions/services')).not.toBeInTheDocument();
    // Five lines, each a label and what it says, in the order of the privacy policy's §4.7:
    // what is read, what is kept, who sees it, what is sent, and how long with how it is
    // taken back.
    expect(screen.getAllByRole('term').map((label) => label.textContent)).toEqual([
      'What Ownpace reads:',
      'What it keeps:',
      'Who sees the list:',
      'What it sends:',
      'How long:',
    ]);
    expect(screen.getAllByRole('definition').map((says) => says.textContent)).toEqual([
      'who sent each message in jan@old.example, when, and how to unsubscribe. Not the subject, and not the message itself.',
      'one line per sender (newsletters, shops, services and accounts). Not people who simply wrote to you.',
      'only you.',
      'nothing. You unsubscribe or change your address yourself; the list shows how.',
      "until you delete the list, which also takes back this yes; at the latest 90 days after this mailbox's mail migration has finished.",
    ]);
    // Nothing of the notice is under a fold: a yes is given to words that are on the page.
    expect(document.querySelector('details')).toBeNull();
    // The policy these lines are the short of, beside the yes, in a new tab: the page with
    // the yes on it stays (workplan 0139 T4).
    const policy = screen.getByRole('link', { name: /^Privacy policy/ });
    expect(policy).toHaveAttribute('href', 'https://www.ownpace.eu/privacy.html');
    expect(policy).toHaveAttribute('target', '_blank');
    expect(policy.closest('p')).toHaveTextContent(/^The full text: Privacy policy/);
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

  // A PAGE LEFT OPEN ACROSS A CHANGE OF THE NOTICE. Its words are its own build's, and
  // the server it asks again names the notice of a later build. The yes names the notice
  // these words are, so the server refuses it and the reader reads the new words after a
  // reload. Named from the server's answer instead, the row would say yes to words its
  // person never had in front of them.
  it('names the notice its own words are, also when the server names a later one', async () => {
    service.fetchWhoWrites.mockResolvedValue({ ...BEFORE_THE_YES, notice: 'the-notice-of-a-later-build' });
    const user = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Yes, make the list' }));
    await waitFor(() => expect(service.giveWhoWritesConsent).toHaveBeenCalled());
    expect(service.giveWhoWritesConsent).toHaveBeenCalledWith(MAPPING, CORRESPONDENT_NOTICE);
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
    expect(await screen.findByText('whoever can open the pages of this appliance.')).toBeInTheDocument();
    expect(screen.queryByText('only you.')).not.toBeInTheDocument();
    expect(screen.getAllByRole('term').map((label) => label.textContent)).toContain('Who sees the list:');
    // And links no policy: the appliance is its owner's, and that policy is not for them.
    expect(screen.queryByRole('link', { name: /Privacy policy/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/The full text/)).not.toBeInTheDocument();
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
    expect(screen.getByText('only you.')).toBeInTheDocument();
    expect(screen.getAllByRole('definition')).toHaveLength(5);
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
    // Each group's heading says how many it holds, as a queue's does.
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Newsletters and marketing (1)',
      'Accounts and services (1)',
      'Not sure (1)',
    ]);
    // And the page's own name is not said above its heading: the bar says it.
    expect(screen.queryByText('Subscriptions/services')).not.toBeInTheDocument();
  });

  // A LIST TO WORK DOWN, as the Sharing checklist is: how many senders are settled, of
  // all, and once, above them, what opening one is for. A row is one press, named by what
  // it says, and says what the person marked.
  it('counts the senders that are settled, and each row is one press that says its mark', async () => {
    service.fetchWhoWrites.mockResolvedValue(
      list({ senders: [sender({ mark: 'stopped', markedAt: '2026-12-02T10:00:00.000Z' }), BANK, sender({ ...CLUB, mark: 'kept' })] }),
    );
    renderPage();
    expect(await screen.findByText('2 / 3 settled')).toBeInTheDocument();
    expect(screen.getByText('Open a sender to see what you can do, and to mark what you did.')).toBeInTheDocument();
    // One press a row, and nothing else to aim at in the list.
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(within(row).getAllByRole('button')).toHaveLength(1);
    expect(rowOf('The Shop (shop.example)')).toHaveAccessibleName(
      'The Shop (shop.example) Stopped last on November 1, 2026 · 12 messages · about monthly',
    );
    expect(rowOf('Bank (bank.example)')).toHaveAccessibleName('Bank (bank.example) last on November 1, 2026 · 1 message');
    expect(rowOf('club.example')).toHaveAccessibleName('club.example Kept as it is last on November 1, 2026 · 12 messages');
    for (const row of rows) expect(within(row).getByRole('button')).toHaveAttribute('aria-expanded', 'false');
  });

  it('says nothing of settled senders, or of opening one, while the list holds none', async () => {
    service.fetchWhoWrites.mockResolvedValue(list({ senders: [] }));
    renderPage();
    await screen.findByText(/^Nothing found/);
    expect(screen.queryByText(/settled/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Open a sender/)).not.toBeInTheDocument();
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
    // No heading asks who writes to a mailbox the page does not know: it read *…* in the
    // address's place. Under a migration the bar names the screen.
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByText(/…/)).not.toBeInTheDocument();
  });

  // No confirmed row is not the news that the address stays: a mailbox that
  // leaves its provider has none either, until its new address is confirmed.
  // The owner's first reading on the OTA stack (2026-12-26) was told that
  // its address stays, of a mailbox that was leaving its provider.
  it('says that no new address is confirmed and where one is, and never that the address stays', async () => {
    renderPage();
    const said = await screen.findByText(
      'No new address is confirmed for this mailbox, so the list shows only how to stop a sender. Does your address change? Confirm the new one under Addresses on your own page.',
    );
    // Where a new address is confirmed is on the page, and under no fold.
    expect(said.closest('details')).toBeNull();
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
    // What it found so far can be worked on meanwhile.
    expect(screen.getByText('0 / 1 settled')).toBeInTheDocument();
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

  // A refusal is the product working, and a fault is not: the two are told apart as the
  // queues tell them, and neither is said as an empty list.
  it('says a refusal in amber, as the queues say one', async () => {
    service.fetchWhoWrites.mockRejectedValue(
      refusal(403, 'not_your_mailbox', 'This list is only for the person whose mailbox it is.', 'Deze lijst is alleen voor wie de mailbox heeft.'),
    );
    renderPage();
    const said = await screen.findByRole('alert');
    expect(said.className).toMatch(/amber/);
    expect(said.className).not.toMatch(/red/);
  });

  it.each([
    ['a fault of ours', refusal(500, 'internal', 'Something failed on our side.', 'Er ging iets mis aan onze kant.'), 'Something failed on our side.'],
    ['no answer at all', new Error('Network Error'), 'Network Error'],
  ])('says %s as a failure, in red, and never as an empty list', async (_what, error, words) => {
    service.fetchWhoWrites.mockRejectedValue(error);
    renderPage();
    const said = await screen.findByRole('alert');
    expect(said).toHaveTextContent(`The list could not be read. ${words}`);
    expect(said.className).toMatch(/red/);
    expect(said.className).not.toMatch(/amber/);
    expect(screen.queryByText(/^Nothing found/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yes, make the list' })).not.toBeInTheDocument();
  });
});

describe('one sender, opened', () => {
  it('is read again at the press, and shows what its own mail offers, opened by the person', async () => {
    const user = renderPage();
    const row = await findRowOf('The Shop (shop.example)');
    await user.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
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
    // Their mail offers a page to open, so the way through the mail itself is not said beside it.
    expect(screen.queryByText(/open their mail of/)).not.toBeInTheDocument();
    // The same press closes it again, and one sender is open at a time.
    await user.click(rowOf('Bank (bank.example)'));
    expect(row).toHaveAttribute('aria-expanded', 'false');
    await user.click(rowOf('Bank (bank.example)'));
    expect(screen.queryByRole('button', { expanded: true })).not.toBeInTheDocument();
  });

  // The mail's own link at its bottom is the way where its header lines offer no page to open:
  // an address to write to alone, or nothing at all.
  it('says the way through their mail itself where its lines offer no page to open', async () => {
    const IN_THEIR_MAIL = 'Or open their mail of November 1, 2026 in your old mailbox: a mail like this has its own link at the bottom.';
    service.fetchSender.mockResolvedValue(detail({ ways: [detail().ways[1]!] }));
    const user = renderPage();
    await user.click(await findRowOf('The Shop (shop.example)'));
    expect(await screen.findByRole('link', { name: 'Write to leave@shop.example from your own mail program' })).toBeInTheDocument();
    expect(screen.getByText(IN_THEIR_MAIL)).toBeInTheDocument();
    // And where they offer nothing.
    service.fetchSender.mockResolvedValue(detail({ sender: BANK, ways: [] }));
    await user.click(rowOf('Bank (bank.example)'));
    expect(await screen.findByText('Their mail offers no unsubscribe link that Ownpace can read.')).toBeInTheDocument();
    expect(screen.getByText(IN_THEIR_MAIL)).toBeInTheDocument();
  });

  it('shows no link for a sender the old provider did not confirm, and says why', async () => {
    service.fetchSender.mockResolvedValue(detail({ sender: CLUB, ways: [], withheld: 'not_confirmed' }));
    const user = renderPage();
    await user.click(await findRowOf('club.example'));
    expect(
      await screen.findByText(
        'No link is shown: your old provider did not confirm that this mail really came from club.example. Do not use a link in such a mail; go to their site yourself.',
      ),
    ).toBeInTheDocument();
    // Nor the way through a mail nobody confirmed.
    expect(screen.queryByText(/open their mail of/)).not.toBeInTheDocument();
    // No link anywhere on the page but the page's own two, and none in the list.
    expect(linksOut()).toEqual([]);
    expect(within(screen.getByRole('region', { name: 'Not sure' })).queryByRole('link')).not.toBeInTheDocument();
  });

  it('says so when the mail offers nothing Ownpace can read', async () => {
    service.fetchSender.mockResolvedValue(detail({ sender: BANK, ways: [] }));
    const user = renderPage();
    await user.click(await findRowOf('Bank (bank.example)'));
    expect(await screen.findByText('Their mail offers no unsubscribe link that Ownpace can read.')).toBeInTheDocument();
  });

  it('says the server’s sentence when the old mailbox cannot be read now', async () => {
    service.fetchSender.mockRejectedValue(
      refusal(409, 'mailbox_not_readable', 'The old mailbox could not be read just now.', 'De oude mailbox kon nu niet worden gelezen.'),
    );
    const user = renderPage();
    await user.click(await findRowOf('The Shop (shop.example)'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not read: The old mailbox could not be read just now.');
    expect(linksOut()).toEqual([]);
    expect(within(screen.getByRole('region', { name: 'Newsletters and marketing' })).queryByRole('link')).not.toBeInTheDocument();
    // What the person did can be marked all the same: a mark needs no reading.
    expect(screen.getByRole('button', { name: 'I stopped this' })).toBeInTheDocument();
  });

  it('marks what the person did, and offers the new address only where the address changes', async () => {
    const user = renderPage();
    await user.click(await findRowOf('The Shop (shop.example)'));
    await screen.findByText('Ownpace sends nothing. You do this yourself:');
    expect(screen.queryByRole('button', { name: 'I gave them my new address' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear my mark' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'I stopped this' }));
    expect(service.markSender).toHaveBeenCalledWith(MAPPING, 's-shop', 'stopped');
  });

  // A MARK SETTLES ITS SENDER. The row closes on it, so the next sender is the next press,
  // and says the mark at once: the row is the server's own answer to the mark, shown before
  // the list is read again. Focus goes to the row's press, which stays, and not to nothing
  // with the panel that held the button.
  it('closes the sender on its mark, says the mark at once, and keeps focus on the row', async () => {
    const STOPPED = sender({ mark: 'stopped', markedAt: '2026-12-02T10:00:00.000Z' });
    service.markSender.mockResolvedValue(STOPPED);
    const user = renderPage();
    await user.click(await findRowOf('The Shop (shop.example)'));
    await screen.findByText('Ownpace sends nothing. You do this yourself:');
    // The list is asked again after a mark, and here that answer never comes.
    service.fetchWhoWrites.mockReturnValue(new Promise(() => {}));
    await user.click(screen.getByRole('button', { name: 'I stopped this' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'I stopped this' })).not.toBeInTheDocument());
    const row = rowOf('The Shop (shop.example)');
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(row).toHaveAccessibleName('The Shop (shop.example) Stopped last on November 1, 2026 · 12 messages · about monthly');
    expect(row).toHaveFocus();
    expect(screen.getByText('1 / 3 settled')).toBeInTheDocument();
    expect(service.fetchWhoWrites.mock.calls.length).toBeGreaterThan(1);
  });

  it('keeps the sender open, with the server’s sentence, when a mark is refused', async () => {
    service.markSender.mockRejectedValue(
      refusal(409, 'nothing_to_move', 'No new address is confirmed for this mailbox.', 'Voor deze mailbox is geen nieuw adres bevestigd.'),
    );
    const user = renderPage();
    await user.click(await findRowOf('The Shop (shop.example)'));
    await user.click(await screen.findByRole('button', { name: 'I stopped this' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved: No new address is confirmed for this mailbox.');
    expect(rowOf('The Shop (shop.example)')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('0 / 3 settled')).toBeInTheDocument();
  });

  it('offers the new address where the address changes, with how to keep a sender', async () => {
    const changes = { changes: true, newAddress: 'jan@new.example' } as const;
    service.fetchWhoWrites.mockResolvedValue(list({ address: changes, senders: [sender({ mark: 'stopped', markedAt: '2026-12-02T10:00:00.000Z' })] }));
    service.fetchSender.mockResolvedValue(detail({ address: changes }));
    const user = renderPage();
    expect(await screen.findByText('Stopped')).toBeInTheDocument();
    await user.click(rowOf('The Shop (shop.example)'));
    expect(
      await screen.findByText(
        'Want to keep this? First give them your new address, jan@new.example, at their site or by answering them. When their mail arrives at the new address, stop the old one.',
      ),
    ).toBeInTheDocument();
    // A mark can be taken off.
    expect(screen.getByRole('button', { name: 'Clear my mark' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'I gave them my new address' }));
    expect(service.markSender).toHaveBeenCalledWith(MAPPING, 's-shop', 'moved');
  });

  // Taking a mark off settles nothing: the sender stays open, for the mark that comes instead.
  it('leaves the sender open when its mark is taken off', async () => {
    service.fetchWhoWrites.mockResolvedValue(list({ senders: [sender({ mark: 'kept', markedAt: '2026-12-02T10:00:00.000Z' })] }));
    service.markSender.mockResolvedValue(SHOP);
    const user = renderPage();
    await user.click(await findRowOf('The Shop (shop.example)'));
    service.fetchWhoWrites.mockResolvedValue(list({ senders: [SHOP] }));
    await user.click(await screen.findByRole('button', { name: 'Clear my mark' }));
    expect(service.markSender).toHaveBeenCalledWith(MAPPING, 's-shop', 'cleared');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Clear my mark' })).not.toBeInTheDocument());
    expect(rowOf('The Shop (shop.example)')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'I stopped this' })).toBeInTheDocument();
    expect(screen.getByText('0 / 1 settled')).toBeInTheDocument();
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
  const ACCOUNT_NOTICE = CORRESPONDENT_ACCOUNT_NOTICE;
  const ofAnAccount = (over: Partial<WhoWritesList> = {}): WhoWritesList =>
    list({ of: 'account', mappingId: null, accountId: ACCOUNT, notice: ACCOUNT_NOTICE, ...over });
  const BEFORE_ITS_YES = ofAnAccount({ consent: null, scan: null, senders: [] });
  const BACK_TO_ACCOUNTS = 'the Accounts page';
  const THE_MENUS_PAGE = 'the page of every mailbox';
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
              <Route path="/who-writes" element={<p>{THE_MENUS_PAGE}</p>} />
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
    expect(screen.getAllByRole('heading')).toHaveLength(1);
  });

  // No bar's arrow leads up from here, so the page has the way itself, above its heading,
  // as a person's page has to Migrations; and it is the page's one way to the menu's page.
  it('has the way back to the menu’s page above its heading', async () => {
    const user = renderAccountPage();
    const heading = await screen.findByRole('heading', { level: 1, name: 'Who still writes to jan@old.example?' });
    const back = screen.getByRole('link', { name: '← Subscriptions/services' });
    expect(back.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole('link').filter((a) => a.getAttribute('href') === '/who-writes')).toHaveLength(1);
    expect(screen.queryByRole('link', { name: 'All your mailboxes' })).not.toBeInTheDocument();
    await user.click(back);
    expect(await screen.findByText(THE_MENUS_PAGE)).toBeInTheDocument();
  });

  // Until the answer is in, the heading is the page's name: the one heading of the first
  // level either way, and none that asks who writes to a mailbox the page does not know.
  it('says the page’s name for its heading until it knows the mailbox', async () => {
    service.fetchWhoWrites.mockReturnValue(new Promise(() => {}));
    renderAccountPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Subscriptions/services' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText(/…\?/)).not.toBeInTheDocument();
  });

  it('says first that the yes is for the reader’s own mailbox, and that the list is kept 90 days from the yes', async () => {
    renderAccountPage();
    // The member's own word comes first, before the five lines of the notice.
    const yours = await screen.findByText('Say yes only for your own mailbox. With your yes you say that jan@old.example is yours.');
    const labels = screen.getAllByRole('term');
    expect(yours.compareDocumentPosition(labels[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(labels.map((label) => label.textContent)).toEqual([
      'What Ownpace reads:',
      'What it keeps:',
      'Who sees the list:',
      'What it sends:',
      'How long:',
    ]);
    const lines = screen.getAllByRole('definition').map((line) => line.textContent);
    expect(lines[0]).toBe('who sent each message in jan@old.example, when, and how to unsubscribe. Not the subject, and not the message itself.');
    expect(lines[4]).toBe(
      'until you delete the list, which also takes back this yes; at the latest 90 days after your yes. If this mailbox is in a migration by then, at the latest 90 days after its mail migration has finished.',
    );
    // A migration's words about how long are not an account's.
    expect(lines).not.toContain(
      "until you delete the list, which also takes back this yes; at the latest 90 days after this mailbox's mail migration has finished.",
    );
    expect(screen.getByRole('button', { name: 'Yes, this is my mailbox: make the list' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yes, make the list' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    // No policy is linked beside this yes: its §4.7 says a migration's term, and an account's
    // is not in it yet (workplan 0188 §12.6). Nothing here says that it is.
    expect(screen.queryByRole('link', { name: /Privacy policy/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/The full text/)).not.toBeInTheDocument();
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
        'This mailbox is in no migration yet, so the list shows only how to stop a sender. The list goes along into its migration; once a new address is confirmed there, it also shows how to give that to each sender.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/under Addresses on your own page/)).not.toBeInTheDocument();
    // Its heading is the page's first, so its groups are of the second level.
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Newsletters and marketing (1)',
      'Accounts and services (1)',
      'Not sure (1)',
    ]);
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    await user.click(await findRowOf('The Shop (shop.example)'));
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
    // The page's one heading is its name, and names no mailbox.
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Subscriptions/services']);
  });

  it('reads the account’s yes in Dutch', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    renderAccountPage();
    expect(await screen.findByText('Zeg alleen ja voor uw eigen mailbox. Met uw ja zegt u dat jan@old.example van u is.')).toBeInTheDocument();
    expect(screen.getAllByRole('term').map((label) => label.textContent)).toEqual([
      'Wat Ownpace leest:',
      'Wat het bewaart:',
      'Wie de lijst ziet:',
      'Wat het verstuurt:',
      'Hoe lang:',
    ]);
    expect(screen.getAllByRole('definition').map((line) => line.textContent)).toEqual([
      'wie elk bericht in jan@old.example stuurde, wanneer, en hoe u zich afmeldt. Niet het onderwerp, en niet het bericht zelf.',
      'één regel per afzender (nieuwsbrieven, winkels, diensten en accounts). Geen mensen die u gewoon schreven.',
      'alleen u.',
      'niets. Afmelden of uw adres wijzigen doet u zelf; de lijst laat zien hoe.',
      'tot u de lijst verwijdert, waarmee u ook dit ja intrekt; uiterlijk 90 dagen na uw ja. Staat deze mailbox dan in een migratie, dan uiterlijk 90 dagen nadat de mailmigratie is afgerond.',
    ]);
    expect(screen.getByRole('link', { name: '← Abonnementen/diensten' })).toHaveAttribute('href', '/who-writes');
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
    expect(screen.getByRole('region', { name: 'Nieuwsbrieven en marketing' })).toBeInTheDocument();
    expect(screen.getByText('laatst op 1 november 2026 · 12 berichten · ongeveer maandelijks')).toBeInTheDocument();
    expect(screen.getByText('0 / 3 afgewerkt')).toBeInTheDocument();
    expect(screen.getByText('Open een afzender om te zien wat u kunt doen, en om aan te geven wat u hebt gedaan.')).toBeInTheDocument();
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
        'Voor deze mailbox is geen nieuw adres bevestigd, dus de lijst laat alleen zien hoe u een afzender stopt. Verandert uw adres? Bevestig het nieuwe adres dan onder Adressen op uw eigen pagina.',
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
