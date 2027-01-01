// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The confirmed list's screen (workplan 0117 T2, D10).
 *
 * The behaviours worth pinning are the ones a passing typecheck cannot see,
 * and on this page they are all about the same reader: somebody deciding
 * whether it is safe to empty their old account.
 *
 *  - The headline claims only `verified`, with the total beside it.
 *  - A blank identifier says it was never RECORDED, not that the item has no
 *    name — the distinction `natural_key` being `''` on every historical row
 *    made real.
 *  - `unchecked` and `missing` render as different words. They are different
 *    facts, and a list that blurs them is one somebody empties a folder on.
 *  - Truncation is stated, because silent truncation reads as "covered
 *    everything".
 *  - A pass that FAILED does not date the page with "checked at".
 *  - Pressing check polls the cheap `/runs` route, not the walk.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { editionFlag } = vi.hoisted(() => ({ editionFlag: { selfhost: false } }));
vi.mock('../services/edition', () => ({
  isSelfHost: () => editionFlag.selfhost,
}));
// The migration's name is read from the query cache the screen already holds;
// a read past it would be a request no test should make.
vi.mock('../services/mapping-service', () => ({
  mappingApi: { get: vi.fn(() => Promise.reject(new Error('not in this test'))) },
}));

import Confirmed from './Confirmed.tsx';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';
import * as service from '../services/operating-service.ts';
import { ROW_STATES } from '@openmig/shared';
import type { ConfirmedListQueue, ConfirmedRowView, RowState, RunReport } from '@openmig/shared';

vi.mock('../services/operating-service', () => ({
  fetchConfirmedList: vi.fn(),
  fetchConfirmedListExport: vi.fn(),
  startConfirmation: vi.fn(),
  fetchRuns: vi.fn(),
}));

const listed = vi.mocked(service.fetchConfirmedList);
const started = vi.mocked(service.startConfirmation);
const runs = vi.mocked(service.fetchRuns);

const row = (over: Partial<ConfirmedRowView> = {}): ConfirmedRowView => ({
  domain: 'file',
  collection: '/Documents',
  naturalKey: '/Documents/tax-2025.pdf',
  state: 'unchecked',
  claim: 'none',
  confirmedAt: null,
  ...over,
});

const queue = (over: Partial<ConfirmedListQueue> = {}): ConfirmedListQueue => {
  /**
   * The server's tally, derived from the SAME rows the fixture carries, so a
   * fixture cannot assert a breakdown its own rows contradict. `verified` rows
   * never reach the screen, so the headline count is added on top of them —
   * which is exactly the relationship the real server sends.
   */
  const byState = Object.fromEntries(ROW_STATES.map((s) => [s, 0])) as Record<RowState, number>;
  for (const r of over.rows ?? []) byState[r.state] += 1;
  byState.verified = over.verified ?? 0;
  return {
    migrationStatus: 'active',
    verified: 0,
    total: 0,
    rows: [],
    lastPass: { state: 'never-run' },
    byState,
    ...over,
  };
};

/**
 * One run as the wire carries it — `kind` included, which is the field that
 * lets this screen find its OWN pass among a mapping's other runs.
 */
const run = (over: Partial<RunReport> = {}): RunReport => ({
  id: 'run-1',
  mappingId: 'mapping-1',
  type: 'full',
  kind: 'confirm',
  status: 'running',
  startedAt: '2026-09-13T19:00:00.000Z',
  finishedAt: null,
  itemsProcessed: 0,
  errors: 0,
  createdAt: '2026-09-13T19:00:00.000Z',
  events: [],
  ...over,
});

const show = (q: ConfirmedListQueue) => {
  listed.mockResolvedValue({ 'mapping-1': q } as never);
  return render(
    <MemoryRouter>
      <Confirmed />
    </MemoryRouter>,
  );
};

beforeEach(() => {
  editionFlag.selfhost = false;
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the confirmed list screen', () => {
  /** 0154 T5: what is verified, and what happened, point at each other. */
  it('links the report of what happened, for the migration its address names', async () => {
    listed.mockResolvedValue({ 'mapping-1': queue() } as never);
    render(
      <MemoryRouter initialEntries={['/mappings/mapping-1/confirmed']}>
        <Routes>
          <Route path="/mappings/:mappingId/confirmed" element={<Confirmed />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: 'What happened: the report →' })).toHaveAttribute(
      'href',
      '/mappings/mapping-1/report',
    );
  });

  it('claims only VERIFIED in the headline, with the total beside it', async () => {
    // `yours` and `present` are not in `verified`, by D10 — and the total is
    // what stops the number reading as the whole account.
    show(queue({ verified: 6079, total: 7468, rows: [row()] }));
    expect(await screen.findByText('6,079')).toBeInTheDocument();
    expect(screen.getByText(/7,468/)).toBeInTheDocument();
    expect(screen.getByText(/items in your new account were read back and match\./)).toBeInTheDocument();
  });

  it.each([
    ['en', 'items in your new account were read back and match.', 'The rest of the account:'],
    ['nl', 'items in uw nieuwe account zijn teruggelezen en komen overeen.', 'De rest van het account:'],
  ] as const)(
    'says what the headline counts without saying how it was compared, in %s (owner, 2026-10-18)',
    async (locale, headline, rest) => {
      // It said "verified by hash" over every verified row, and a calendar or
      // contact row is verified by FINGERPRINT (the guard
      // a-list-somebody-deletes-on-the-strength-of, its third case). How each
      // row was compared stays in the Compared column, row by row.
      expect(STRINGS[locale]['confirmed.headline.rest']).toBe(headline);
      expect(STRINGS[locale]['confirmed.headline.rest']).not.toMatch(/hash/i);
      window.localStorage.setItem('ownpace.locale', locale);
      try {
        listed.mockResolvedValue({
          'mapping-1': queue({
            verified: 2,
            total: 3,
            rows: [row({ domain: 'contact', claim: 'none', state: 'unchecked' })],
          }),
        } as never);
        render(
          <LocaleProvider>
            <MemoryRouter>
              <Confirmed />
            </MemoryRouter>
          </LocaleProvider>,
        );
        expect(await screen.findByText(new RegExp(headline.replace('.', '\\.')))).toBeInTheDocument();
        expect(screen.getByText(rest)).toBeInTheDocument();
      } finally {
        window.localStorage.removeItem('ownpace.locale');
      }
    },
  );

  it('says in Dutch that a missing item was not found when read back, not that it is gone (0006 §X, RSK-01 F2; the owner, 2026-12-01)', async () => {
    // `missing` is an item the ledger placed whose key the destination's
    // listing does not hold. A file moved or renamed there lands here too, so
    // "het is weg" said more than reading back knows. The English stays.
    expect(STRINGS.nl['confirmed.help.missing']).toBe(
      'Wij hebben het geplaatst, maar bij het teruglezen is het niet gevonden. Bewaar uw origineel.',
    );
    expect(STRINGS.en['confirmed.help.missing']).toBe('We placed it and the re-read cannot find it. Keep your original.');
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      listed.mockResolvedValue({
        'mapping-1': queue({ verified: 0, total: 1, rows: [row({ state: 'missing' })] }),
      } as never);
      render(
        <LocaleProvider>
          <MemoryRouter>
            <Confirmed />
          </MemoryRouter>
        </LocaleProvider>,
      );
      expect(await screen.findByText(/niet gevonden/)).toBeInTheDocument();
      // Its hover on the row and in the breakdown too, not only the legend's line.
      expect(document.body.innerHTML).not.toMatch(/het is weg/);
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it('reads the list on mount but starts NO pass', async () => {
    show(queue());
    await waitFor(() => expect(listed).toHaveBeenCalledTimes(1));
    expect(started).not.toHaveBeenCalled();
    // And says what pressing it costs, before it is pressed.
    expect(screen.getByText(/On a large account this takes hours/i)).toBeInTheDocument();
  });

  it('says an identifier was NOT RECORDED rather than rendering an empty cell', async () => {
    // `item.natural_key` was `''` on every row written before 2026-09-12, and
    // those rows cannot be backfilled. A blank cell on THIS page would read as
    // "this item has no name", which is a frightening thing to read here.
    show(queue({ verified: 0, total: 1, rows: [row({ naturalKey: '' })] }));
    const table = within(await screen.findByRole('table'));
    expect(table.getByText(/name not recorded/i)).toBeInTheDocument();
    // What it means is the legend's, where a finger opens it (0145 T7 (b)):
    // it was the cell's hover text.
    const legend = screen.getByText(STRINGS.en['confirmed.legend']).closest('details')!;
    expect(within(legend).getByText(STRINGS.en['confirmed.noKey.help'], { exact: false })).toBeInTheDocument();
    expect(screen.queryByTitle(/a later pass/i)).toBeNull();
  });

  it('shows the NAME when the row has one, not the UID', async () => {
    // The owner, on sight (2026-09-17): *"Why not show calander item names and
    // contact names?"* A calendar row's identifier is a UID, and a UID is not
    // something anybody has ever seen.
    show(
      queue({
        verified: 0,
        total: 1,
        rows: [
          row({
            domain: 'calendar',
            collection: 'Agenda',
            naturalKey: 'urn:uuid:8f2bc0de-1111-4222-8333-444455556666',
            displayName: 'Tandarts',
          }),
        ],
      }),
    );
    const table = within(await screen.findByRole('table'));
    expect(table.getByText('Tandarts')).toBeInTheDocument();
    expect(table.queryByText(/urn:uuid:8f2bc0de/)).not.toBeInTheDocument();
  });

  it('keeps the identifier reachable, because it is what searches the old account', async () => {
    // Off the row and into its hover: dropping it would take away the one
    // string somebody can paste into Google's own search box. The CSV export
    // carries both in two columns, which is where a reconciliation belongs.
    show(
      queue({
        verified: 0,
        total: 1,
        rows: [
          row({
            domain: 'contact',
            collection: 'Contacts',
            naturalKey: '926caf98adce563',
            displayName: 'Jan Jansen',
          }),
        ],
      }),
    );
    const table = within(await screen.findByRole('table'));
    expect(table.getByText('Jan Jansen')).toHaveAttribute('title', '926caf98adce563');
  });

  it('falls back to the identifier for a row with no name', async () => {
    // A file (whose identifier IS its name), a mail message, and every row
    // written before names were recorded. Exactly what this page showed
    // before, so an old row loses nothing.
    show(queue({ verified: 0, total: 1, rows: [row({ naturalKey: '/Documents/tax-2025.pdf' })] }));
    const table = within(await screen.findByRole('table'));
    expect(table.getByText('/Documents/tax-2025.pdf')).toBeInTheDocument();
  });

  it('renders unchecked and missing as DIFFERENT words', async () => {
    // The whole argument of `confirmed-list.ts`: "we did not check" and "we
    // checked and it is gone" are different facts, and a list that renders
    // them alike is a list somebody empties the wrong folder on.
    show(
      queue({
        verified: 0,
        total: 2,
        rows: [
          row({ state: 'unchecked', naturalKey: '/a.pdf' }),
          row({ state: 'missing', naturalKey: '/b.pdf', confirmedAt: '2026-09-13T09:00:00Z' }),
        ],
      }),
    );
    // Scoped to the TABLE, because each state word now appears twice: once in
    // the breakdown line that accounts for the whole list, once on the row it
    // belongs to. What this test is about is the row.
    const table = within(await screen.findByRole('table'));
    expect(table.getByText('Not checked')).toBeInTheDocument();
    expect(table.getByText('Missing')).toBeInTheDocument();
  });

  it('accounts for the items the headline does not claim (owner 2026-09-17)', async () => {
    /**
     * The owner's first real migration, in miniature. His destination already
     * held a previous run's calendars, so most of the account came back
     * `adopted` — `yours` on this page, never `verified` by design — and he
     * read a headline of nought over a progress line saying six thousand had
     * been checked. *"This seems double."* Both numbers were right; the page
     * simply never said where the other six thousand were.
     */
    show(
      queue({
        verified: 2,
        total: 10,
        rows: [
          row({ state: 'yours', claim: 'none', naturalKey: 'uid-1' }),
          row({ state: 'never-placed', naturalKey: '/c.pdf' }),
        ],
        byState: {
          verified: 2,
          differs: 0,
          present: 0,
          yours: 6,
          'name-taken': 0,
          missing: 0,
          'never-placed': 1,
          removed: 0,
          unchecked: 1,
        },
      }),
    );
    expect(await screen.findByText('The rest of the account:')).toBeInTheDocument();
    // The matched element IS the line: testing-library matches an element by
    // its own text nodes, and the counts hang off child spans.
    const rest = screen.getByText('The rest of the account:');
    // Every non-verified state that HAS items, with its own count — counted by
    // the server over the whole account, never from the rows on screen: there
    // are two rows here and seven other items.
    expect(within(rest).getByText('Yours already')).toBeInTheDocument();
    expect(within(rest).getByText('6')).toBeInTheDocument();
    expect(within(rest).getByText('Never placed')).toBeInTheDocument();
    expect(within(rest).getByText('Not checked')).toBeInTheDocument();
    // And nothing about the states with no items in them: seven zeroes would
    // bury the one number that is not nought.
    expect(within(rest).queryByText('Differs')).toBeNull();
    expect(within(rest).queryByText('Present')).toBeNull();
    expect(within(rest).queryByText('Removed')).toBeNull();
    // The headline is still the read-back claim alone. It must never widen
    // to include `yours`: nobody re-read those bytes.
    expect(within(rest).queryByText('Verified')).toBeNull();
    expect(
      screen.getByText(/items in your new account were read back and match/),
    ).toBeInTheDocument();
  });

  it('reads worst-first, so a lost item is not buried under six thousand kept ones', async () => {
    show(
      queue({
        verified: 0,
        total: 3,
        rows: [row({ state: 'missing', naturalKey: '/gone.pdf' })],
        byState: {
          verified: 0,
          differs: 0,
          present: 0,
          yours: 6000,
          'name-taken': 0,
          missing: 1,
          'never-placed': 0,
          removed: 0,
          unchecked: 0,
        },
      }),
    );
    const rest = await screen.findByText('The rest of the account:');
    const text = rest.textContent ?? '';
    expect(
      text.indexOf('Missing'),
      'one missing item asks something of the reader; six thousand kept ones ask nothing',
    ).toBeLessThan(text.indexOf('Yours already'));
  });

  it('names a file whose name another file has in the new account, and never as one that is there (0058 T23)', async () => {
    show(
      queue({
        verified: 2,
        total: 6,
        rows: [row({ state: 'name-taken', claim: 'none', naturalKey: 'Documents/cv.pdf' }), row({ state: 'yours', claim: 'none', naturalKey: 'Documents/notes.txt' })],
        byState: { verified: 2, differs: 0, present: 0, yours: 3, 'name-taken': 1, missing: 0, 'never-placed': 0, removed: 0, unchecked: 0 },
      }),
    );
    const text = (await screen.findByText('The rest of the account:')).textContent ?? '';
    expect(text).toContain('Name taken');
    expect(text.indexOf('Name taken')).toBeLessThan(text.indexOf('Yours already'));
    const line = screen.getByText('Documents/cv.pdf').closest('tr')!;
    expect(within(line).getByText('Name taken')).toHaveAttribute('title', expect.stringMatching(/^Not copied\. The new account has another file with this name/));
    expect(within(line).queryByText('Yours already')).toBeNull();
  });

  it('says nothing at all when every item is verified', async () => {
    // The line is an account of what the headline does not claim. With nothing
    // left over there is nothing to account for, and a lead-in followed by
    // white space reads as a page that failed to load.
    show(queue({ verified: 4, total: 4, rows: [] }));
    await waitFor(() => expect(screen.getByText(/were read back and match/)).toBeInTheDocument());
    expect(screen.queryByText('The rest of the account:')).toBeNull();
  });

  it('names what was compared without scoring it', async () => {
    // A claim is a QUESTION that was answered, never a confidence level: a
    // calendar row compared by fingerprint is not a worse `byte-hash`.
    show(
      queue({
        verified: 0,
        total: 2,
        rows: [
          row({ domain: 'calendar', claim: 'fingerprint', state: 'present' }),
          row({ domain: 'file', claim: 'byte-hash', state: 'differs' }),
        ],
      }),
    );
    expect(await screen.findByText('by fingerprint')).toBeInTheDocument();
    expect(screen.getByText('by hash')).toBeInTheDocument();
  });

  it('states truncation, because silent truncation reads as "covered everything"', async () => {
    show(queue({ verified: 3, total: 90_000, rows: [row(), row()], truncated: true }));
    expect(await screen.findByText(/Showing the first/)).toBeInTheDocument();
    expect(screen.getByText(/The download has every one of them/)).toBeInTheDocument();
  });

  it('does NOT date the page with "checked at" when the pass failed', async () => {
    // A failed pass is not a result. Dating the document by the moment it
    // stopped being trustworthy would be the worst kind of almost-honest.
    show(
      queue({
        verified: 0,
        total: 5,
        lastPass: {
          state: 'failed',
          startedAt: '2026-09-13T09:00:00Z',
          finishedAt: '2026-09-13T09:04:00Z',
          error: 'the target refused',
        },
      }),
    );
    expect(await screen.findByText(/Reading back stopped at/)).toBeInTheDocument();
    expect(screen.queryByText(/^Read back/)).not.toBeInTheDocument();
    expect(screen.getByText(/the target refused/)).toBeInTheDocument();
  });

  it('says the close stopped a pass, and neither dates the page as checked nor calls it failed', async () => {
    // Workplan 0139 T7: a pass stopped because the organisation was closed
    // read nothing more. Its members can still read this page until the purge
    // and after a reopen; "checked" would claim a finished check, and
    // "stopped" in the failure's amber would claim something went wrong.
    show(
      queue({
        verified: 2,
        total: 5,
        lastPass: {
          state: 'stopped',
          startedAt: '2026-09-13T09:00:00Z',
          finishedAt: '2026-09-13T09:04:00Z',
          because: 'organisation-closed',
        },
      }),
    );
    const line = await screen.findByText(/This organisation was closed, so reading back stopped at/);
    expect(line).toBeInTheDocument();
    expect(line.className).not.toContain('amber');
    expect(screen.queryByText(/^Read back/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Reading back stopped at/)).not.toBeInTheDocument();
  });

  it('says the person took their permission back, in the same two halves: not checked, not failed', async () => {
    // 2026-12-23: a read-back stops for a grant taken back as it does for the
    // close, and the owner reads which of the two it was.
    show(
      queue({
        verified: 2,
        total: 5,
        lastPass: {
          state: 'stopped',
          startedAt: '2026-12-23T09:00:00Z',
          finishedAt: '2026-12-23T09:04:00Z',
          because: 'grant-withdrawn',
        },
      }),
    );
    const line = await screen.findByText(/The person being migrated withdrew their permission, so reading back stopped at/);
    expect(line.className).not.toContain('amber');
    expect(screen.queryByText(/This organisation was closed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Read back/)).not.toBeInTheDocument();
  });

  it('says a read-back was cut off, when it began and what to press, and leaves the button free', async () => {
    // Its process was killed (2026-12-23). The page used to say it was still
    // going, with a button that joined it and did nothing.
    show(
      queue({
        verified: 2,
        total: 5,
        lastPass: {
          state: 'stopped',
          startedAt: '2026-12-23T09:00:00Z',
          finishedAt: '2026-12-23T09:50:00Z',
          because: 'cut-off',
        },
      }),
    );
    const line = await screen.findByText(/Reading back was cut off before it was done\. What was read back is kept\./);
    expect(line).toHaveTextContent(/Press Read everything back to start again\. It began at .*9:00/);
    // Nobody saw it end, so no moment is given for that.
    expect(line).not.toHaveTextContent('9:50');
    expect(screen.getByRole('button', { name: /Read everything back/i })).toBeEnabled();
  });

  it('says WHY only part of the account was checked, when a pass was paused', async () => {
    // Without it, "12 of 50 000" reads as a bad result rather than as a day's
    // budget spent — §7c's own warning about misleading by omission.
    show(
      queue({
        verified: 12,
        total: 50_000,
        rows: [row()],
        pausedAt: { kind: 'daily-download-ceiling' } as never,
      }),
    );
    expect(await screen.findByText(/Only part of the account was read back/)).toBeInTheDocument();
  });

  it('polls the cheap RUNS route while a pass runs, and re-reads the walk once', async () => {
    vi.useFakeTimers();
    listed.mockResolvedValue({ 'mapping-1': queue() } as never);
    started.mockResolvedValue({ 'mapping-1': { started: true } } as never);
    // Before the press there is no pass at all — the worker opens its row a
    // moment after.
    runs.mockResolvedValue({ runs: [] } as never);

    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(listed).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Read everything back/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(started).toHaveBeenCalledTimes(1);

    runs.mockResolvedValue({ runs: [run()] } as never);

    // While the run is open the expensive walk is NOT re-read.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(runs).toHaveBeenCalled();
    expect(listed).toHaveBeenCalledTimes(1);

    // When it closes, exactly one more read.
    runs.mockResolvedValue({ runs: [run({ status: 'success' })] } as never);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(listed).toHaveBeenCalledTimes(2);
  });

  it('shows how far the pass has got, so a long one is not mistaken for a hung one', async () => {
    // Rob, watching a live pass over 7,468 items on 2026-09-13: *"I just don't
    // see some indicator that it's still running/in progress."* The start time
    // was on screen and never moved, and nothing else did either.
    vi.useFakeTimers();
    listed.mockResolvedValue({
      'mapping-1': queue({ total: 7468, lastPass: { state: 'running', startedAt: '2026-09-13T19:00:00.000Z' } }),
    } as never);
    started.mockResolvedValue({ 'mapping-1': { started: true } } as never);
    runs.mockResolvedValue({ runs: [run({ itemsProcessed: 3500 })] } as never);

    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    // TWO STAGES, deliberately. The list read has to land before the watch
    // exists, so a single advance spends the five seconds BEFORE there is an
    // interval to fire — and the test would report a missing number that the
    // screen shows perfectly well.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });

    expect(screen.getByText(/3,500/)).toBeInTheDocument();
    expect(screen.getByText(/read back so far/)).toBeInTheDocument();
  });

  it('picks the watch back up on a page loaded MID-pass, with nothing pressed', async () => {
    // A pass belongs to the server, not to this tab. Somebody who starts one,
    // shuts the laptop and comes back is still owed the sight of it working —
    // and `checking` was client state alone, so a reload showed a still page
    // with an enabled button whose only effect was to join the pass already
    // under way.
    vi.useFakeTimers();
    listed.mockResolvedValue({
      'mapping-1': queue({ total: 7468, lastPass: { state: 'running', startedAt: '2026-09-13T19:00:00.000Z' } }),
    } as never);
    runs.mockResolvedValue({ runs: [run({ itemsProcessed: 500 })] } as never);

    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });

    expect(started).not.toHaveBeenCalled();
    expect(runs).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Read everything back/i })).toBeDisabled();
  });

  it('goes on through the parts of a large read-back, and says how far the whole of it is', async () => {
    // One job reads some 30,000 items at most, and the next one reads on
    // (2026-12-23). A part that ends is not the end: the walk is not read
    // again, and the number carries on from where the part before it was.
    vi.useFakeTimers();
    listed.mockResolvedValue({
      'mapping-1': queue({ total: 100_000, lastPass: { state: 'running', startedAt: '2026-12-23T09:00:00.000Z' } }),
    } as never);
    const part = (id: string, before: number, own: number, over: Partial<RunReport>) =>
      ({ runs: [run({ id, itemsProcessed: own, readBack: { before }, ...over })] }) as never;
    runs.mockResolvedValue(part('one', 0, 30_000, { status: 'success', readBack: { before: 0, continues: true } }));

    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    const tick = () =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });
    await tick();
    expect(screen.getByText(/30,000 of 100,000/)).toBeInTheDocument();
    expect(listed).toHaveBeenCalledTimes(1);

    runs.mockResolvedValue(part('two', 30_000, 400, { status: 'running' }));
    await tick();
    expect(screen.getByText(/30,400 of 100,000/)).toBeInTheDocument();

    // The last part continues in none, and only then is the list read again.
    runs.mockResolvedValue(part('two', 30_000, 70_000, { status: 'success' }));
    await tick();
    expect(listed).toHaveBeenCalledTimes(2);
  });

  it('is not ended by somebody ELSE\'s run — only the confirm pass decides', async () => {
    // THE REVERSAL. Until 2026-09-13 this watch asked "is ANY run open", which
    // is why it needed a five-minute timer to escape a continuous lane's
    // endless sync runs — and why it gave up with a 7,468-item pass a fifth
    // done. Now the CONFIRM run's own status ends it, so a sync run beside it
    // is neither a reason to stop nor a reason to carry on.
    vi.useFakeTimers();
    listed.mockResolvedValue({ 'mapping-1': queue() } as never);
    started.mockResolvedValue({ 'mapping-1': { started: true } } as never);
    runs.mockResolvedValue({ runs: [] } as never);

    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.click(screen.getByRole('button', { name: /Read everything back/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    // A continuous-lane sync is RUNNING beside the pass, and keeps running.
    const sync = run({ id: 'sync-1', kind: 'incremental', type: 'delta', status: 'running' });
    runs.mockResolvedValue({ runs: [sync, run({ itemsProcessed: 1000 })] } as never);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(listed).toHaveBeenCalledTimes(1);

    // The pass closes. The sync run is STILL OPEN — and under the old rule
    // that alone kept the watch alive, until a timer cut it off five minutes
    // in with the account a fifth checked. The confirm run decides now.
    runs.mockResolvedValue({
      runs: [sync, run({ status: 'success', itemsProcessed: 7468 })],
    } as never);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(listed).toHaveBeenCalledTimes(2);
  });

  it('does not read the PREVIOUS pass as this one, in the gap before the worker opens its row', async () => {
    // The press and the run row are not simultaneous: the worker opens it a
    // moment later. A poll landing in that gap finds the pass that finished
    // last week, and reading its `success` as this one's would declare the new
    // pass done before it had started. The guard is the prior run's ID, read
    // before the press — not a timestamp, so the two clocks never have to
    // agree.
    vi.useFakeTimers();
    listed.mockResolvedValue({ 'mapping-1': queue() } as never);
    started.mockResolvedValue({ 'mapping-1': { started: true } } as never);
    const lastWeek = run({ id: 'run-old', status: 'success', itemsProcessed: 7000 });
    runs.mockResolvedValue({ runs: [lastWeek] } as never);

    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.click(screen.getByRole('button', { name: /Read everything back/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });

    // Three polls have all seen `run-old` finished. No re-read: this pass has
    // not started, let alone ended.
    expect(listed).toHaveBeenCalledTimes(1);

    // Now the worker opens its own row, and the watch is on it.
    runs.mockResolvedValue({ runs: [run({ id: 'run-new', status: 'success' }), lastWeek] } as never);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(listed).toHaveBeenCalledTimes(2);
  });

  it('stops watching at the cap, so a run row that never closes cannot spin for ever', async () => {
    // THE CAP IS NOW A SAFETY NET, not the mechanism. It used to be the only
    // thing that could end this watch, and at five minutes it expired with a
    // real pass a fifth done. The confirm run's status ends it now; this
    // catches only a row that never closes at all.
    vi.useFakeTimers();
    listed.mockResolvedValue({ 'mapping-1': queue() } as never);
    started.mockResolvedValue({ 'mapping-1': { started: true } } as never);
    runs.mockResolvedValue({ runs: [] } as never);

    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.click(screen.getByRole('button', { name: /Read everything back/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    runs.mockResolvedValue({ runs: [run()] } as never);

    // 720 polls at 5s is an hour, plus one more tick to cross the cap.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(721 * 5_000);
    });
    expect(listed).toHaveBeenCalledTimes(2);

    // THE BOUND IS THE ASSERTION, and it is advanced rather than waited for.
    // A guard that looped until the watch stopped would HANG on the very bug
    // it exists to catch — 0117 slice 8 met exactly that shape and recorded
    // it: a test that cannot finish reports nothing and holds a runner.
    const pollsAtCap = runs.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60 * 5_000);
    });
    expect(runs.mock.calls.length).toBe(pollsAtCap);
  });

  it('says a pass it JOINED was already running, rather than claiming it started one', async () => {
    listed.mockResolvedValue({ 'mapping-1': queue() } as never);
    started.mockResolvedValue({ 'mapping-1': { started: false } } as never);
    runs.mockResolvedValue({ runs: [] } as never);

    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    // WAIT FOR THE BUTTON, NOT FOR THE CALL. `listed` having been CALLED says
    // only that the read started; the mapping this press needs comes from the
    // read's RESULT, a microtask or two later. Waiting on the call let the
    // click land in that gap, where `start` found no mapping and returned in
    // silence — an intermittent failure on this assertion, roughly one run in
    // eighteen, and never when the test ran alone.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Read everything back/i })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: /Read everything back/i }));
    expect(await screen.findByText(/already running/i)).toBeInTheDocument();
  });

  it('says a read of the runs that failed, and presses nothing, rather than watching blind', async () => {
    // The swallowed-error check of 2026-11-19 (workplan 0006 J). The read before the
    // press was caught and dropped, so a failure read as "no pass before this
    // one", the press went ahead, and the watch could take the last pass for
    // this one: the gap `priorRunId` exists to close.
    listed.mockResolvedValue({ 'mapping-1': queue() } as never);
    runs.mockRejectedValue(new Error('the runs could not be read'));

    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    const button = screen.getByRole('button', { name: /Read everything back/i });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    expect(await screen.findByText('the runs could not be read')).toBeInTheDocument();
    expect(started).not.toHaveBeenCalled();
    expect(button).toBeEnabled();
  });

  it('does not offer a press it would silently drop', async () => {
    // The appliance's screen is flat, so until the list lands there is no
    // mapping to start a pass on. The button used to be live throughout that
    // window: pressing it did nothing, said nothing, and left somebody
    // waiting on a pass that was never asked for.
    let land: (v: unknown) => void = () => {};
    listed.mockReturnValue(
      new Promise((res) => {
        land = res;
      }) as never,
    );

    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    const button = screen.getByRole('button', { name: /Read everything back/i });
    expect(button).toBeDisabled();

    land({ 'mapping-1': queue() });
    await waitFor(() => expect(button).toBeEnabled());
  });

  it('shows the read failure rather than an empty, reassuring page', async () => {
    listed.mockRejectedValue(new Error('the database is not reachable'));
    render(
      <MemoryRouter>
        <Confirmed />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/The list could not be read/)).toBeInTheDocument();
    expect(screen.getByText(/not reachable/)).toBeInTheDocument();
  });

  it('distinguishes an empty account from a fully verified one', async () => {
    const { unmount } = show(queue({ verified: 0, total: 0 }));
    expect(await screen.findByText(/no items yet/i)).toBeInTheDocument();
    unmount();

    show(queue({ verified: 40, total: 40 }));
    expect(await screen.findByText(/Every item was re-read and matched/)).toBeInTheDocument();
  });
});

describe('read on a phone, by keyboard and by finger (the UX sweep)', () => {
  it('lets the table be scrolled by keyboard: its wrapper is a named, focusable region', async () => {
    show(queue({ verified: 0, total: 1, rows: [row()] }));
    const table = await screen.findByRole('table');
    const region = screen.getByRole('region', { name: 'What can the new provider confirm?' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toContainElement(table);
  });

  it('says what each result means in a fold a finger can open, listing only the results on the page', async () => {
    // The words explained themselves only on a mouse's hover, on the page a
    // tester decides from whether their originals can go.
    show(
      queue({
        verified: 2,
        total: 4,
        rows: [row({ state: 'missing', naturalKey: '/gone.pdf' }), row({ state: 'unchecked', naturalKey: '/a.pdf' })],
      }),
    );
    const table = await screen.findByRole('table');
    const summary = screen.getByText('What the results mean');
    const fold = summary.closest('details');
    expect(fold, 'the legend is not a fold').not.toBeNull();
    // Outside the table and outside the breakdown line, which their own
    // tests read the state words inside of.
    expect(table).not.toContainElement(fold);
    expect(screen.getByText('The rest of the account:')).not.toContainElement(fold);

    const legend = within(fold!);
    expect(legend.getByText('Verified')).toBeInTheDocument();
    expect(legend.getByText(/matched what we wrote/)).toBeInTheDocument();
    expect(legend.getByText('Missing')).toBeInTheDocument();
    expect(legend.getByText(/Keep your original/)).toBeInTheDocument();
    expect(legend.getByText('Not checked')).toBeInTheDocument();
    for (const absent of ['Differs', 'Present', 'Yours already', 'Never placed', 'Removed']) {
      expect(legend.queryByText(absent)).toBeNull();
    }
    // Worst first, as the breakdown reads.
    const said = fold!.textContent ?? '';
    expect(said.indexOf('Missing')).toBeLessThan(said.indexOf('Not checked'));
  });

  it('says of an unchecked item both that it may have been copied since, and that nothing is known', async () => {
    // It said only that the destination could not be asked, over a document
    // that was copied again after a read-back that reached everything.
    show(queue({ verified: 1, total: 2, rows: [row({ state: 'unchecked', naturalKey: '/a.pdf', confirmedAt: null })] }));
    const fold = (await screen.findByText('What the results mean')).closest('details')!;
    expect(within(fold).getByText(/Not read back since it was last copied/)).toHaveTextContent(
      /or the new provider could not be asked\. Nothing is known either way/,
    );
    expect(STRINGS.nl['confirmed.help.unchecked']).toMatch(
      /^Niet teruggelezen sinds het voor het laatst is gekopieerd, of de nieuwe aanbieder kon niet worden bevraagd\./,
    );
  });

  it('has no legend where there is no result to explain', async () => {
    show(queue({ verified: 0, total: 0 }));
    expect(await screen.findByText(/no items yet/i)).toBeInTheDocument();
    expect(screen.queryByText('What the results mean')).toBeNull();
  });
});

/**
 * AN ACCOUNT ITS PERSON CONNECTED (ADR-0035 decision 5; the owner, 2026-12-24).
 * The server sends numbers, and one row without a name for each result, which
 * is for a page from before this one. This page says why, and shows the numbers.
 */
describe('an account that the person being migrated connected themselves', () => {
  const none = Object.fromEntries(ROW_STATES.map((s) => [s, 0])) as Record<RowState, number>;
  const nameless = { collection: '', naturalKey: '' };
  const counted = (over: Partial<ConfirmedListQueue> = {}): ConfirmedListQueue =>
    queue({
      verified: 4820,
      total: 4835,
      rows: [
        row({ ...nameless, domain: 'email', state: 'missing' }),
        row({ ...nameless, domain: 'email', state: 'unchecked' }),
        row({ ...nameless, domain: 'file', state: 'unchecked' }),
      ],
      byState: { ...none, verified: 4820, missing: 3, unchecked: 12 },
      namesWithheld: [
        { domain: 'email', byState: { ...none, verified: 4610, missing: 3, unchecked: 2 } },
        { domain: 'file', byState: { ...none, verified: 210, unchecked: 10 } },
      ],
      ...over,
    });

  it('says why no item is named, and how many of each type have which result', async () => {
    show(counted());
    expect(await screen.findByText(/^Item names are not shown: the person connected this account themselves/)).toBeVisible();
    const cells = within(screen.getByRole('table'))
      .getAllByRole('row')
      .map((r) => [...r.children].map((c) => c.textContent));
    expect(cells).toEqual([
      ['Type', 'Result', 'Items'],
      ['Email', 'Verified', '4,610'],
      ['Email', 'Missing', '3'],
      ['Email', 'Not checked', '2'],
      ['Files', 'Verified', '210'],
      ['Files', 'Not checked', '10'],
    ]);
    // Not a name that was lost: it was never sent, and no later pass fills it in.
    expect(screen.queryByText(/name not recorded/)).toBeNull();
    // What the results mean is said as for any account.
    const fold = screen.getByText('What the results mean').closest('details')!;
    expect(within(fold).getAllByRole('listitem').map((li) => li.textContent?.split(':')[0])).toEqual([
      'Verified',
      'Missing',
      'Not checked',
    ]);
  });

  it('offers the counts to download, never a full list it does not have', async () => {
    show(counted());
    expect(await screen.findByRole('button', { name: 'Download the counts' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Download the full list' })).toBeNull();
  });

  it('says that everything matched where it did, with nothing to count', async () => {
    show(
      counted({
        total: 4820,
        rows: [],
        byState: { ...none, verified: 4820 },
        namesWithheld: [{ domain: 'email', byState: { ...none, verified: 4820 } }],
      }),
    );
    expect(await screen.findByText(/Every item was re-read and matched/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('names the items of any other account, as before', async () => {
    show(queue({ total: 1, rows: [row({ state: 'missing' })] }));
    expect(await screen.findByText('/Documents/tax-2025.pdf')).toBeInTheDocument();
    expect(screen.queryByText(/Item names are not shown/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Download the full list' })).toBeInTheDocument();
  });
});

describe('the full list is saved under a name a person can read (the UX sweep)', () => {
  let names: string[];
  beforeEach(() => {
    names = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    vi.mocked(service.fetchConfirmedListExport).mockResolvedValue({
      blob: new Blob(['a,b\n']),
      filename: 'confirmed-mapping-1.csv',
    } as never);
    listed.mockResolvedValue({ 'mapping-1': queue() } as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const atItsAddress = (client?: QueryClient) => {
    const page = (
      <MemoryRouter initialEntries={['/mappings/mapping-1/confirmed']}>
        <Routes>
          <Route path="/mappings/:mappingId/confirmed" element={<Confirmed />} />
        </Routes>
      </MemoryRouter>
    );
    return render(client ? <QueryClientProvider client={client}>{page}</QueryClientProvider> : page);
  };

  it('names the migration and the day, not its id', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['mapping', 'mapping-1'], { id: 'mapping-1', name: 'Goog2NC' });
    atItsAddress(client);
    fireEvent.click(await screen.findByRole('button', { name: 'Download the full list' }));
    await waitFor(() => expect(names).toHaveLength(1));
    expect(names[0]).toMatch(/^Ownpace confirmed items - Goog2NC - \d{4}-\d{2}-\d{2}\.csv$/);
  });

  it('keeps the server’s name where no name is known', async () => {
    atItsAddress();
    fireEvent.click(await screen.findByRole('button', { name: 'Download the full list' }));
    await waitFor(() => expect(names).toEqual(['confirmed-mapping-1.csv']));
  });
});

describe('a declared address change, never a silent one (workplan 0168 §3.1, T5)', () => {
  it('never says Matches beside a row that does not match, whatever its address mark (the review’s B2)', async () => {
    show(
      queue({
        verified: 0,
        total: 4,
        rows: [
          row({ domain: 'contact', naturalKey: 'uid-1', state: 'missing', address: 'changed' }),
          row({ domain: 'contact', naturalKey: 'uid-2', state: 'differs', address: 'changed' }),
          row({ domain: 'contact', naturalKey: 'uid-3', state: 'present', address: 'changed' }),
          row({ domain: 'contact', naturalKey: 'uid-4', state: 'differs', address: 'older' }),
        ],
      }),
    );
    await screen.findByText('uid-1');
    expect(screen.queryByText('Matches, with your new address')).toBeNull();
    expect(screen.queryByText(/Waiting for the next pass/)).toBeNull();
  });

  it('says the account’s address changes as counts beside the headline, from the list’s own counts', async () => {
    show(
      queue({
        verified: 7,
        total: 8,
        rows: [row({ domain: 'contact', naturalKey: 'uid-4', state: 'differs', address: 'older' })],
        addressChanges: { digest: 'd1', changed: 6, older: 1 },
      }),
    );
    const counts = await screen.findByText((_, el) => el?.hasAttribute('data-address-counts') === true);
    expect(counts).toHaveTextContent('Copies with a new address: 6 · Copies from before the latest address change: 1');
  });

  it('says the copies that keep the old address apart from those that wait, never as older (the owner, 2026-11-23)', async () => {
    show(
      queue({
        verified: 9,
        total: 10,
        rows: [row({ domain: 'contact', naturalKey: 'uid-4', state: 'differs', address: 'older' })],
        addressChanges: { digest: 'd1', changed: 6, older: 4, unguarded: 2, left: 1 },
      }),
    );
    const counts = await screen.findByText((_, el) => el?.hasAttribute('data-address-counts') === true);
    expect(counts).toHaveTextContent(
      'Copies with a new address: 6 · Copies from before the latest address change: 1 · ' +
        'Keep the old address: 2. The new provider offers no safe way to update them. · ' +
        'Changed in your old account after the switch, not updated: 1',
    );
  });

  it('says no count where no copy carries a change, and none where no table was read', async () => {
    show(queue({ verified: 1, total: 1, addressChanges: { digest: null, changed: 0, older: 0 } }));
    await screen.findByText('Every item was re-read and matched. Nothing needs your attention.');
    expect(screen.queryByText(/Copies with a new address/)).toBeNull();
    expect(screen.queryByText(/Copies from before/)).toBeNull();
  });

  it('says Matches, with your new address, on a verified row should the server ever send one', async () => {
    show(
      queue({
        verified: 1,
        total: 1,
        rows: [row({ domain: 'contact', naturalKey: 'uid-5', state: 'verified', claim: 'fingerprint', address: 'changed' })],
      }),
    );
    expect(await screen.findByText('Matches, with your new address')).toBeInTheDocument();
  });

  it('says nothing of an address where the row carries no change', async () => {
    show(queue({ verified: 0, total: 1, rows: [row({ naturalKey: 'uid-3' })] }));
    await screen.findByText('uid-3');
    expect(screen.queryByText('Matches, with your new address')).toBeNull();
    expect(screen.queryByText(/Copies with a new address/)).toBeNull();
  });
});
