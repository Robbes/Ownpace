// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PRESS ON THE SHARING CHECKLIST KEEPS THE KEYBOARD, AND ITS ANSWER IS SAID
 * (workplan 0189 T17, finding F35).
 *
 * Every press on this page took its own buttons away while it was on its way.
 * Focus was on a button that went, so it fell to the top of the page, and
 * somebody who settles forty shares with a keyboard started from the top forty
 * times. What a press did was plain text, which no screen reader says.
 *
 *  1. **A row.** Its buttons stay while its press is on its way: they say
 *     that they are working, and a second press sends nothing. Once the list
 *     says the row is settled its buttons go, and focus is on the row's own
 *     line, which says how. A refusal is an alert, and the button that was
 *     pressed has focus still.
 *  2. **A folder.** The same for its buttons. Once they go, focus is on the
 *     folder, by its name. A press for the whole folder that is refused says
 *     why at the folder: its rows are under the lid.
 *  3. **The folder's addresses.** The press that opens them puts focus in what
 *     it opened, and *Confirm* puts it on the word that says so.
 *  4. **How far the list is** is a line that is said, and so is what a refresh
 *     could not read.
 *
 * Nothing is taken from somebody who went on to something else before the
 * answer came, and a row that nobody pressed here moves nothing.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { ShareGrantRow } from '@openmig/shared';

const { fetchSharing, decideSharing, rescanSharing, applyShareFolder, DecisionRefusedError } = vi.hoisted(() => {
  class DecisionRefusedError extends Error {
    constructor(
      readonly refusal: { error: string; message?: string; messageNl?: string },
      readonly httpStatus: number,
    ) {
      super(refusal.message ?? refusal.error);
      this.name = 'DecisionRefusedError';
    }
  }
  return {
    fetchSharing: vi.fn(),
    decideSharing: vi.fn(),
    rescanSharing: vi.fn(),
    applyShareFolder: vi.fn(),
    DecisionRefusedError,
  };
});

vi.mock('../services/operating-service', () => ({
  fetchSharing,
  decideSharing,
  rescanSharing,
  applyShareFolder,
  DecisionRefusedError,
}));

const { fetchAddressChanges } = vi.hoisted(() => ({ fetchAddressChanges: vi.fn() }));
vi.mock('../services/address-change-service', () => ({ fetchAddressChanges }));

import Sharing from './Sharing.tsx';
import { LocaleProvider } from '../i18n/index.tsx';

const row = (over: Partial<ShareGrantRow> & { id: string }): ShareGrantRow => ({
  grantHash: `hash-${over.id}`,
  subject: 'drive_item',
  onLabel: `item-${over.id}`,
  grantee: 'anna@example.test',
  role: 'writer',
  viaLink: false,
  raw: '{"role":"writer"}',
  verdict: 'clean',
  verdictTarget: 'a person share on the target',
  state: 'open',
  scannedAt: '2026-12-28T12:00:00Z',
  ...over,
});

/** Two shares that sit in no folder: each is a row of its own. */
const BUDGET = row({ id: 'g1', onLabel: 'Budget.xlsx' });
const NOTES = row({ id: 'g2', onLabel: 'Notes.md', grantee: 'ben@example.test' });

/** A shared folder and `n` items that carry exactly its share: one card with a lid. */
const folderOf = (n: number): ShareGrantRow[] => [
  row({ id: 'folder', itemKey: 'F', parentKey: 'root', isContainer: true, onLabel: 'Foto shoot Emma' }),
  ...Array.from({ length: n }, (_, i) =>
    row({ id: `c${i}`, itemKey: `c${i}`, parentKey: 'F', isContainer: false, onLabel: `IMG_${i}.jpg` }),
  ),
];

const settled = (r: ShareGrantRow, state: 'applied' | 'done_manual' | 'skipped'): ShareGrantRow => ({
  ...r,
  state,
  decidedBy: 'pat',
  decidedAt: '2026-12-29T03:00:00Z',
});

const list = (grants: ShareGrantRow[]) => ({
  migrationStatus: 'done',
  summary: {
    total: grants.length,
    open: grants.filter((g) => g.state === 'open').length,
    applied: grants.filter((g) => g.state === 'applied').length,
    doneManual: grants.filter((g) => g.state === 'done_manual').length,
    skipped: grants.filter((g) => g.state === 'skipped').length,
    openManual: 0,
  },
  grants,
});

/** An answer that waits until the test lets it go. */
const held = <T,>(): { promise: Promise<T>; answer: (value: T) => Promise<void> } => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => (resolve = r));
  return {
    promise,
    answer: async (value) => {
      await act(async () => {
        resolve(value);
        await promise;
      });
    },
  };
};

const refusedWith = (message: string, messageNl?: string) =>
  new DecisionRefusedError({ error: 'refused', message, ...(messageNl ? { messageNl } : {}) }, 409);

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <MemoryRouter initialEntries={['/mappings/m1/sharing']}>
          <Routes>
            <Route path="/mappings/:mappingId/sharing" element={<Sharing />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

/** The card of one share, by what is shared. */
const cardOf = async (label: string): Promise<HTMLElement> => (await screen.findByText(label)).closest('li')!;
const press = (button: HTMLElement): void => {
  // As a keyboard does it: the button has focus when it is pressed.
  button.focus();
  fireEvent.click(button);
};

const ARMED = 'Press again: this shares and sends an invitation';

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.removeItem('ownpace.locale');
  fetchAddressChanges.mockResolvedValue({ rows: [], door: 'api', file: null });
});

describe('a row of the sharing checklist, with a keyboard (0189 T17, F35)', () => {
  it('keeps its buttons while its press is on its way, and a second press sends nothing', async () => {
    fetchSharing.mockResolvedValue(list([BUDGET, NOTES]));
    const answer = held<{ status: string }>();
    decideSharing.mockReturnValue(answer.promise);
    renderScreen();
    const card = await cardOf('Budget.xlsx');
    const done = within(card).getByRole('button', { name: 'Mark done' });
    press(done);

    await waitFor(() => expect(done).toHaveAttribute('aria-disabled', 'true'));
    expect(done.isConnected, 'the button went while its press was on its way').toBe(true);
    expect(done, 'a disabled button loses focus in every browser').not.toBeDisabled();
    expect(done).toHaveFocus();
    // Every press of the row waits for the one that is on its way.
    const skip = within(card).getByRole('button', { name: 'Skip' });
    expect(skip).toHaveAttribute('aria-disabled', 'true');
    expect(within(card).getByRole('button', { name: 'Share in the new account' })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(done);
    fireEvent.click(skip);
    expect(decideSharing, 'a press on a working row was sent').toHaveBeenCalledTimes(1);
    // Another row is not held up by it.
    expect(within(await cardOf('Notes.md')).getByRole('button', { name: 'Mark done' })).not.toHaveAttribute('aria-disabled');

    await answer.answer({ status: 'ok' });
  });

  it('once the list says the row is settled, focus is on the line that says how', async () => {
    fetchSharing.mockResolvedValueOnce(list([BUDGET, NOTES])).mockResolvedValue(list([settled(BUDGET, 'done_manual'), NOTES]));
    decideSharing.mockResolvedValue({ status: 'ok' });
    renderScreen();
    const card = await cardOf('Budget.xlsx');
    press(within(card).getByRole('button', { name: 'Mark done' }));

    await within(card).findByText(/done by hand/);
    await waitFor(() => expect(document.activeElement?.textContent ?? '').toContain('done by hand'));
    const line = document.activeElement as HTMLElement;
    expect(card.contains(line), 'focus is in another row').toBe(true);
    // Not a button: a key held down a moment too long answers nothing.
    expect(line.tagName).not.toBe('BUTTON');
    expect(line).toHaveAttribute('tabindex', '-1');
    expect(within(card).queryByRole('button')).toBeNull();
  });

  it('a press that is refused says why as an alert, and the button that was pressed has focus still', async () => {
    fetchSharing.mockResolvedValue(list([BUDGET, NOTES]));
    decideSharing.mockRejectedValueOnce(refusedWith('The new account does not know this address.'));
    renderScreen();
    const card = await cardOf('Budget.xlsx');
    const skip = within(card).getByRole('button', { name: 'Skip' });
    press(skip);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The new account does not know this address.');
    expect(card.contains(alert), 'the refusal stands in another row').toBe(true);
    expect(skip.isConnected, 'the button was drawn anew, so focus was lost').toBe(true);
    expect(skip).toHaveFocus();
    await waitFor(() => expect(skip).not.toHaveAttribute('aria-disabled'));
    // And it can be pressed again from where the person is.
    decideSharing.mockResolvedValue({ status: 'ok' });
    fireEvent.click(skip);
    await waitFor(() => expect(decideSharing).toHaveBeenCalledTimes(2));
  });

  it('says the refusal in Dutch to a Dutch reader, as an alert', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    fetchSharing.mockResolvedValue(list([BUDGET]));
    decideSharing.mockRejectedValueOnce(
      refusedWith('The new account does not know this address.', 'Het nieuwe account kent dit adres niet.'),
    );
    renderScreen();
    const skip = within(await cardOf('Budget.xlsx')).getByRole('button', { name: 'Overslaan' });
    press(skip);
    expect(await screen.findByRole('alert')).toHaveTextContent('Het nieuwe account kent dit adres niet.');
    expect(skip).toHaveFocus();
  });

  it('a press that asks twice asks again after a refusal: one press sends nothing', async () => {
    fetchSharing.mockResolvedValue(list([BUDGET]));
    decideSharing.mockRejectedValueOnce(refusedWith('The new account does not know this address.'));
    renderScreen();
    const share = within(await cardOf('Budget.xlsx')).getByRole('button', { name: 'Share in the new account' });
    press(share);
    expect(share).toHaveTextContent(ARMED);
    fireEvent.click(share);
    await screen.findByRole('alert');

    // The same button, with the question taken back: it was answered.
    await waitFor(() => expect(share).toHaveTextContent('Share in the new account'));
    expect(share).toHaveFocus();
    fireEvent.click(share);
    expect(share).toHaveTextContent(ARMED);
    expect(decideSharing, 'the press after a refusal shared at once').toHaveBeenCalledTimes(1);
  });

  it('takes nothing from somebody who went on to another row before the answer came', async () => {
    fetchSharing.mockResolvedValueOnce(list([BUDGET, NOTES])).mockResolvedValue(list([settled(BUDGET, 'done_manual'), NOTES]));
    const answer = held<{ status: string }>();
    decideSharing.mockReturnValue(answer.promise);
    renderScreen();
    const card = await cardOf('Budget.xlsx');
    press(within(card).getByRole('button', { name: 'Mark done' }));
    const box = within(await cardOf('Notes.md')).getByLabelText('share with');
    box.focus();

    await answer.answer({ status: 'ok' });
    await within(card).findByText(/done by hand/);
    await waitFor(() => expect(within(card).queryByRole('button')).toBeNull());
    expect(box, 'focus was taken from the box somebody was typing in').toHaveFocus();
  });

  it('a row that is settled says nothing more of a press that was refused before', async () => {
    // Refused here, and settled by somebody else before the list is read again.
    fetchSharing.mockResolvedValueOnce(list([BUDGET, NOTES])).mockResolvedValue(list([settled(BUDGET, 'done_manual'), NOTES]));
    decideSharing.mockRejectedValueOnce(refusedWith('This share was already settled.'));
    rescanSharing.mockResolvedValue({ seen: 2, created: 0, open: 1, blindSpots: [] });
    renderScreen();
    const card = await cardOf('Budget.xlsx');
    press(within(card).getByRole('button', { name: 'Skip' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh from the old account…' }));

    await within(card).findByText(/done by hand/);
    expect(screen.queryByText('This share was already settled.'), 'a settled row kept what an earlier press was told').toBeNull();
  });

  it('a row that somebody else settled moves nothing', async () => {
    fetchSharing.mockResolvedValueOnce(list([BUDGET, NOTES])).mockResolvedValue(list([settled(BUDGET, 'skipped'), NOTES]));
    rescanSharing.mockResolvedValue({ seen: 2, created: 0, open: 1, blindSpots: [] });
    renderScreen();
    const card = await cardOf('Budget.xlsx');
    const refresh = screen.getByRole('button', { name: 'Refresh from the old account…' });
    press(refresh);

    await within(card).findByText(/skipped/);
    expect(refresh).toHaveFocus();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('a folder of the sharing checklist, with a keyboard (0189 T17, F35)', () => {
  it('Mark all done keeps its button while the rows are answered, and then focus is on the folder, by its name', async () => {
    const rows = folderOf(2);
    fetchSharing.mockResolvedValueOnce(list(rows)).mockResolvedValue(list(rows.map((r) => settled(r, 'done_manual'))));
    const first = held<{ status: string }>();
    decideSharing.mockReturnValueOnce(first.promise).mockResolvedValue({ status: 'ok' });
    renderScreen();
    const all = await screen.findByRole('button', { name: 'Mark all done (3)' });
    press(all);

    await waitFor(() => expect(all).toHaveAttribute('aria-disabled', 'true'));
    expect(all.isConnected, 'the button went while its press was on its way').toBe(true);
    expect(all).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Skip all (3)' })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(all);
    expect(decideSharing, 'a second press answered the rows again').toHaveBeenCalledTimes(1);

    await first.answer({ status: 'ok' });
    await waitFor(() => expect(decideSharing).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Mark all done/ })).toBeNull());
    // The folder, by its name, and not the lid: Enter held down opens and closes nothing.
    const folder = screen.getByRole('group', { name: 'Foto shoot Emma' });
    await waitFor(() => expect(folder).toHaveFocus());
    expect(folder.tagName).not.toBe('BUTTON');
    expect(within(folder).getByRole('button', { name: 'Foto shoot Emma' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('a press for a whole folder that is refused says why at the folder, once, and its button has focus still', async () => {
    fetchSharing.mockResolvedValue(list(folderOf(2)));
    decideSharing.mockRejectedValue(refusedWith('This organisation is closed. Nothing can be changed.'));
    renderScreen();
    const all = await screen.findByRole('button', { name: 'Skip all (3)' });
    press(all);

    // The rows are under the lid: without this the press seemed to do nothing.
    const alert = await screen.findByRole('alert');
    expect(alert.textContent!.match(/This organisation is closed\. Nothing can be changed\./g), 'said once for the folder').toHaveLength(1);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(all.isConnected).toBe(true);
    expect(all).toHaveFocus();
    await waitFor(() => expect(all).not.toHaveAttribute('aria-disabled'));
    expect(decideSharing).toHaveBeenCalledTimes(3);
  });

  it('the next press for the folder takes away what the last one was told', async () => {
    const rows = folderOf(1);
    // Read at the start and after the refused press with both rows open, and settled after the second.
    fetchSharing
      .mockResolvedValueOnce(list(rows))
      .mockResolvedValueOnce(list(rows))
      .mockResolvedValue(list(rows.map((r) => settled(r, 'skipped'))));
    decideSharing.mockRejectedValueOnce(refusedWith('Too many requests. Try again.')).mockRejectedValueOnce(refusedWith('Too many requests. Try again.'));
    renderScreen();
    const all = await screen.findByRole('button', { name: 'Skip all (2)' });
    press(all);
    await screen.findByRole('alert');
    await waitFor(() => expect(all).not.toHaveAttribute('aria-disabled'));
    decideSharing.mockResolvedValue({ status: 'ok' });
    fireEvent.click(all);
    // Gone at the press, and not only once the answer is there.
    expect(screen.queryByRole('alert'), 'the sentence of the press before stood while the next one was on its way').toBeNull();
    await waitFor(() => expect(screen.getByRole('group', { name: 'Foto shoot Emma' })).toHaveFocus());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a folder that is settled says nothing more of a press that was refused before', async () => {
    const [folder, item] = folderOf(1) as [ShareGrantRow, ShareGrantRow];
    // The press for both is refused for the item. Then the item is settled by its own press, under the lid.
    fetchSharing
      .mockResolvedValueOnce(list([folder, item]))
      .mockResolvedValueOnce(list([settled(folder, 'skipped'), item]))
      .mockResolvedValue(list([settled(folder, 'skipped'), settled(item, 'skipped')]));
    decideSharing.mockImplementation((_mapping: string, id: string) =>
      id === item.id ? Promise.reject(refusedWith('Too many requests. Try again.')) : Promise.resolve({ status: 'ok' }),
    );
    renderScreen();
    press(await screen.findByRole('button', { name: 'Skip all (2)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests. Try again.');
    const rest = await screen.findByRole('button', { name: 'Skip all (1)' });
    decideSharing.mockReset().mockResolvedValue({ status: 'ok' });
    fireEvent.click(screen.getByRole('button', { name: 'Foto shoot Emma' }));
    press(within(await cardOf('IMG_0.jpg')).getByRole('button', { name: 'Skip' }));

    await waitFor(() => expect(rest.isConnected).toBe(false));
    expect(screen.queryByText('Too many requests. Try again.'), 'a folder with nothing left to press kept the sentence').toBeNull();
  });

  it("the press that opens a folder's addresses puts focus in what it opened", async () => {
    fetchSharing.mockResolvedValue(list(folderOf(2)));
    renderScreen();
    press(await screen.findByRole('button', { name: 'Share this folder in the new account' }));

    const panel = screen.getByRole('group', { name: 'Share this folder in the new account' });
    expect(panel).toHaveFocus();
    expect(within(panel).getByLabelText('send to')).toBeInTheDocument();
  });

  it('Confirm puts focus on the word that says the address is confirmed', async () => {
    fetchSharing.mockResolvedValue(list(folderOf(2)));
    renderScreen();
    press(await screen.findByRole('button', { name: 'Share this folder in the new account' }));
    const panel = screen.getByRole('group', { name: 'Share this folder in the new account' });
    press(within(panel).getByRole('button', { name: 'Confirm' }));

    const mark = document.activeElement as HTMLElement;
    expect(mark).toHaveTextContent('confirmed');
    expect(panel.contains(mark), 'focus left the folder').toBe(true);
    expect(mark.tagName).not.toBe('BUTTON');
    expect(mark).toHaveAttribute('tabindex', '-1');
    // The address it is about stands right before it.
    expect(mark.closest('li')!.querySelector('input')).toHaveValue('anna@example.test');
  });

  it('the press that shares a whole folder stays while it works, and then focus is on the folder', async () => {
    const rows = folderOf(2);
    fetchSharing.mockResolvedValueOnce(list(rows)).mockResolvedValue(list(rows.map((r) => settled(r, 'applied'))));
    const answer = held<{ status: string; applied: { id: string }[]; refused: never[] }>();
    applyShareFolder.mockReturnValue(answer.promise);
    renderScreen();
    press(await screen.findByRole('button', { name: 'Share this folder in the new account' }));
    const panel = screen.getByRole('group', { name: 'Share this folder in the new account' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Confirm' }));
    const share = within(panel).getByRole('button', { name: 'Share this folder in the new account (1)' });
    press(share);
    fireEvent.click(share);

    await waitFor(() => expect(share).toHaveAttribute('aria-disabled', 'true'));
    expect(share.isConnected, 'the press went while it was on its way').toBe(true);
    expect(share).toHaveFocus();
    fireEvent.click(share);
    expect(applyShareFolder, 'a second press invited everybody again').toHaveBeenCalledTimes(1);

    await answer.answer({ status: 'ok', applied: rows.map((r) => ({ id: r.id })), refused: [] });
    const folder = screen.getByRole('group', { name: 'Foto shoot Emma' });
    await waitFor(() => expect(folder).toHaveFocus());
    expect(screen.queryByRole('group', { name: 'Share this folder in the new account' })).toBeNull();
  });

  it('a folder press that is refused as a whole is an alert, and its button has focus and asks again', async () => {
    fetchSharing.mockResolvedValue(list(folderOf(2)));
    applyShareFolder.mockRejectedValue(refusedWith('Shares are applied at or after cutover, not before.'));
    renderScreen();
    press(await screen.findByRole('button', { name: 'Share this folder in the new account' }));
    const panel = screen.getByRole('group', { name: 'Share this folder in the new account' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Confirm' }));
    const share = within(panel).getByRole('button', { name: 'Share this folder in the new account (1)' });
    press(share);
    fireEvent.click(share);

    expect(await screen.findByRole('alert')).toHaveTextContent('Shares are applied at or after cutover, not before.');
    expect(share.isConnected).toBe(true);
    expect(share).toHaveFocus();
    await waitFor(() => expect(share).toHaveTextContent('Share this folder in the new account (1)'));
    fireEvent.click(share);
    expect(applyShareFolder, 'the press after a refusal invited everybody at once').toHaveBeenCalledTimes(1);
  });
});

describe('what the sharing checklist says after a press (0189 T17, F35)', () => {
  it('how far the list is, is a line that is said: there before a press, with the new count after', async () => {
    fetchSharing.mockResolvedValueOnce(list([BUDGET, NOTES])).mockResolvedValue(list([settled(BUDGET, 'skipped'), NOTES]));
    decideSharing.mockResolvedValue({ status: 'ok' });
    renderScreen();
    const progress = (await screen.findByText(/0 \/ 2 settled/)).closest('[role="status"]');
    expect(progress, 'the count is no line that is said').not.toBeNull();
    press(within(await cardOf('Budget.xlsx')).getByRole('button', { name: 'Skip' }));

    await waitFor(() => expect(progress).toHaveTextContent('1 / 2 settled'));
    expect(progress!.isConnected, 'the line was replaced, so nothing is said').toBe(true);
  });

  it('the line is there on a list that is still empty, so that the first count is said', async () => {
    fetchSharing.mockResolvedValueOnce(list([])).mockResolvedValue(list([BUDGET]));
    rescanSharing.mockResolvedValue({ seen: 1, created: 1, open: 1, blindSpots: [] });
    renderScreen();
    const refresh = await screen.findByRole('button', { name: 'Refresh from the old account…' });
    await screen.findByText('Nothing is listed here yet. Refresh from the old account to see who you shared things with.');
    const before = screen.getAllByRole('status');
    press(refresh);

    const progress = (await screen.findByText(/0 \/ 1 settled/)).closest('[role="status"]') as HTMLElement;
    expect(before, 'the count arrived with its line, so nothing is said').toContain(progress);
    expect(refresh).toHaveFocus();
  });

  it('what a refresh could not read is said, in a line that was there before', async () => {
    fetchSharing.mockResolvedValue(list([BUDGET]));
    rescanSharing.mockResolvedValue({ seen: 1, created: 0, open: 1, blindSpots: ['Access to a mailbox is not read for this account.'] });
    renderScreen();
    const refresh = await screen.findByRole('button', { name: 'Refresh from the old account…' });
    const before = screen.getAllByRole('status');
    press(refresh);

    const said = await screen.findByText('Access to a mailbox is not read for this account.');
    const line = said.closest('[role="status"]') as HTMLElement;
    expect(line, 'what was not read is plain text').not.toBeNull();
    expect(before, 'the sentences arrived with their line, so nothing is said').toContain(line);
    expect(line).toHaveTextContent('Not read. Note this yourself before you switch over:');
    expect(refresh).toHaveFocus();
  });
});
