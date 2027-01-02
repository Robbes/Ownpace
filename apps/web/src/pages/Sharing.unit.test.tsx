// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The sharing checklist screen (ADR-0032, workplan 0052 T5/T6c).
 *
 * The server enforces every gate; these tests are about what is put in front
 * of a person: the progress line says how much is left, apply sends the
 * ADDRESS THE OWNER CONFIRMED (not blindly the source's), and one confirmed
 * correction prefills the same grantee's other rows — confirm once, not ten
 * times (§6).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AxiosError, AxiosHeaders } from 'axios';
import { A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING, type ShareGrantRow } from '@openmig/shared';

const { fetchSharing, decideSharing, rescanSharing, DecisionRefusedError } = vi.hoisted(() => {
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
    DecisionRefusedError,
  };
});

vi.mock('../services/operating-service', () => ({
  fetchSharing,
  decideSharing,
  rescanSharing,
  DecisionRefusedError,
}));

const { fetchAddressChanges } = vi.hoisted(() => ({ fetchAddressChanges: vi.fn() }));
vi.mock('../services/address-change-service', () => ({ fetchAddressChanges }));

import Sharing from './Sharing.tsx';
import { LocaleProvider } from '../i18n/index.tsx';
import { formatDateTime } from '../i18n/datetime.ts';

/**
 * The API's rate limit, in its own words (`api-rate-limit.ts`, held there by
 * `api.unit.test.ts`). It answers its 429 with the English as `message` and
 * its Dutch as `messageNl` (workplan 0182 T3), where it said the Dutch only as
 * `reasonNl` (0182 §2.4).
 */
const TOO_MANY_EN =
  'That is more requests than we expected from one place in a minute. Wait a moment, then try again. Nothing is lost.';
const TOO_MANY_NL =
  'Dat waren meer verzoeken dan wij in een minuut van één plek verwachten. Wacht even en probeer het dan opnieuw. Er gaat niets verloren.';
const TOO_MANY = { error: 'rate_limited', message: TOO_MANY_EN, messageNl: TOO_MANY_NL };

const row = (over: Partial<ShareGrantRow> & { id: string }): ShareGrantRow => ({
  grantHash: `hash-${over.id}`,
  subject: 'drive_item',
  onLabel: 'Projects/budget.xlsx',
  grantee: 'anna@old.example.nl',
  role: 'writer',
  viaLink: false,
  raw: '{"role":"writer"}',
  verdict: 'clean',
  verdictTarget: 'a person share on the target',
  state: 'open',
  scannedAt: '2026-08-16T12:00:00Z',
  ...over,
});

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/mappings/m1/sharing']}>
        <Routes>
          <Route path="/mappings/:mappingId/sharing" element={<Sharing />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchAddressChanges.mockResolvedValue({ rows: [], door: 'api', file: null });
});

describe('the checklist', () => {
  it('shows the progress line and the manual-rows note', async () => {
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: 3, open: 2, applied: 1, doneManual: 0, skipped: 0, openManual: 1 },
      grants: [
        row({ id: 'g1' }),
        row({ id: 'g2', verdict: 'manual', verdictTarget: 'do it by hand' }),
        row({ id: 'g3', state: 'applied', decidedBy: 'owner', decidedAt: '2026-08-16T13:00:00Z' }),
      ],
    });
    renderScreen();

    expect(await screen.findByText(/1 \/ 3 settled/)).toBeInTheDocument();
    expect(
      screen.getByText('1 row needs a step from you in the new account; mark it done here afterwards.'),
    ).toBeInTheDocument();
  });

  it('says who settled a row, and when, beside it rather than in a hover (0145 T7 (b))', async () => {
    // The intro promises it: every settled row keeps who decided, and when.
    const when = '2026-08-16T13:00:00Z';
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: 1, open: 0, applied: 1, doneManual: 0, skipped: 0, openManual: 0 },
      grants: [row({ id: 'g3', state: 'applied', decidedBy: 'owner', decidedAt: when })],
    });
    renderScreen();
    const day = await waitFor(() => {
      const found = document.querySelector<HTMLElement>(`time[datetime="${when}"]`);
      expect(found).not.toBeNull();
      return found!;
    });
    expect(day.textContent).toBe(`(${formatDateTime(when, 'en')})`);
    expect(day.parentElement!.textContent).toMatch(/\bowner\b/);
    expect(screen.queryByTitle(/owner —/)).toBeNull();
  });

  it('apply sends the address the owner corrected, not the source address', async () => {
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: 1, open: 1, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
      grants: [row({ id: 'g1' })],
    });
    decideSharing.mockResolvedValue({ status: 'ok', grant: row({ id: 'g1', state: 'applied' }) });
    renderScreen();

    const input = (await screen.findByDisplayValue('anna@old.example.nl')) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'anna@new.example.nl' } });
    // Two-step: the first click arms, the second fires.
    const applyButton = screen.getByText('Share in the new account');
    fireEvent.click(applyButton);
    fireEvent.click(screen.getByRole('button', { name: 'Press again: this shares and sends an invitation' }));

    await waitFor(() =>
      expect(decideSharing).toHaveBeenCalledWith('m1', 'g1', {
        action: 'apply',
        grantee: 'anna@new.example.nl',
      }),
    );
  });

  it("a confirmed correction prefills the same grantee's other rows (§6: confirm once)", async () => {
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: 2, open: 2, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
      grants: [row({ id: 'g1' }), row({ id: 'g2', onLabel: 'Projects/notes.md' })],
    });
    decideSharing.mockResolvedValue({ status: 'ok', grant: row({ id: 'g1', state: 'applied' }) });
    renderScreen();

    const inputs = await screen.findAllByDisplayValue('anna@old.example.nl');
    expect(inputs).toHaveLength(2);
    fireEvent.change(inputs[0]!, { target: { value: 'anna@new.example.nl' } });
    const applyButtons = screen.getAllByText('Share in the new account');
    fireEvent.click(applyButtons[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Press again: this shares and sends an invitation' }));
    await waitFor(() => expect(decideSharing).toHaveBeenCalled());

    // The OTHER row now proposes the confirmed address — the owner still
    // presses apply per row; only the retyping is saved.
    await waitFor(() =>
      expect(screen.getByDisplayValue('anna@new.example.nl')).toBeInTheDocument(),
    );
  });

  it('the apply press is armed, but not dressed as a delete', async () => {
    // THE OWNER, ON SIGHT: "why is it red and has a trashcan icon on it?"
    // It was reaching for `DestructiveButton`, which hardcodes red styling
    // and a Trash2 glyph. The ceremony is owed — this shares AND emails a
    // real person, and that cannot be unsent — but the signifier said the
    // opposite of what the press does.
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: 1, open: 1, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
      grants: [row({ id: 'g1' })],
    });
    renderScreen();

    const press = (await screen.findByText('Share in the new account')).closest('button')!;
    expect(press.className).not.toMatch(/red/);
    // No bin, in either state. `lucide-react` renders its name into the
    // class, so this catches the icon coming back by any route.
    expect(press.querySelector('svg')?.getAttribute('class') ?? '').not.toMatch(/trash/i);

    // And the two presses survive: still armed, still not fired on one click.
    fireEvent.click(press);
    expect(screen.getByRole('button', { name: 'Press again: this shares and sends an invitation' })).toBeInTheDocument();
    expect(decideSharing).not.toHaveBeenCalled();
  });

  it('Done and Skip say which is which, because the labels cannot', async () => {
    // They settle a row the same way and record DIFFERENT things. After a
    // cutover, "we rebuilt it by hand" and "we decided to drop it" are
    // different answers to why somebody can no longer open something — and
    // nothing on the screen said so.
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: 1, open: 1, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
      grants: [row({ id: 'g1' })],
    });
    renderScreen();

    const done = (await screen.findByText('Mark done')).closest('button')!;
    const skip = screen.getByText('Skip').closest('button')!;
    expect(done.getAttribute('title')).toContain('re-established by hand');
    expect(skip.getAttribute('title')).toContain('not carried across');
    expect(done.getAttribute('title')).not.toBe(skip.getAttribute('title'));
  });

  it("a refusal renders the server's words verbatim and the row stays actionable", async () => {
    // Undone since the list was read, which said that nothing waits for the switch (0052 T10).
    fetchSharing.mockResolvedValue({
      migrationStatus: 'active',
      summary: { total: 1, open: 1, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
      beforeCutover: [],
      grants: [row({ id: 'g1' })],
    });
    decideSharing.mockRejectedValue(
      new DecisionRefusedError(
        { error: 'not_cut_over', message: 'Shares are applied at or after cutover, not before.' },
        409,
      ),
    );
    renderScreen();

    fireEvent.click(await screen.findByText('Share in the new account'));
    fireEvent.click(screen.getByRole('button', { name: 'Press again: this shares and sends an invitation' }));

    expect(
      await screen.findByText(/Shares are applied at or after cutover/),
    ).toBeInTheDocument();
  });
});

/**
 * THE BLIND SPOTS IN THE READER'S LANGUAGE (the owner, 2026-10-16). A Dutch
 * tester read them in English, under a heading that said *"Kon niet worden
 * geïnventariseerd"*. The server now sends each one's Dutch beside it, in the
 * same order, and the English where a sentence has no Dutch.
 */
describe('the blind spots after a rescan', () => {
  const answer = {
    open: 0,
    blindSpots: ['Who has access here was not read: x.'],
    blindSpotsNl: ['Wie hier toegang heeft, is niet gelezen: x.'],
  };
  const empty = {
    migrationStatus: 'done',
    summary: { total: 0, open: 0, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
    grants: [],
  };

  it('are said in English, under a plain heading', async () => {
    fetchSharing.mockResolvedValue(empty);
    rescanSharing.mockResolvedValue(answer);
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: /Refresh from the old account/ }));
    expect(await screen.findByText('Who has access here was not read: x.')).toBeInTheDocument();
    expect(screen.queryByText(/inventor/i)).not.toBeInTheDocument();
  });

  it('are said in Dutch to a Dutch reader', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      fetchSharing.mockResolvedValue(empty);
      rescanSharing.mockResolvedValue(answer);
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <LocaleProvider>
          <QueryClientProvider client={qc}>
            <MemoryRouter initialEntries={['/mappings/m1/sharing']}>
              <Routes>
                <Route path="/mappings/:mappingId/sharing" element={<Sharing />} />
              </Routes>
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );
      fireEvent.click(await screen.findByRole('button', { name: /opnieuw/i }));
      expect(await screen.findByText('Wie hier toegang heeft, is niet gelezen: x.')).toBeInTheDocument();
      expect(screen.queryByText(/geïnventariseerd/)).not.toBeInTheDocument();
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });
});

/**
 * A rescan the server refused, with a reason it wrote in both languages: a
 * test migration whose old system gave a share without saying what it is on
 * (workplan 0162), which saves nothing. The page says why, in its reader's
 * half, where it said "the request failed". Only a refusal, a 4xx: a fault of
 * ours, a 500, carries an English sentence only, and a Dutch reader is told
 * it in Dutch, with its reference (the review of #2011).
 */
describe('a refused rescan, in the reader’s language', () => {
  /** The page's own line where nothing of ours answered (`sharing.reading.noAnswer`). */
  const EN_NO_ANSWER = 'Reading the old account got no answer. Try again later.';
  const empty = {
    migrationStatus: 'active',
    summary: { total: 0, open: 0, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
    grants: [],
  };
  const refused = (data: Record<string, unknown>) =>
    Object.assign(new Error('Request failed with status code 409'), { response: { status: 409, data } });
  /** `serverFault`'s answer: an English sentence, with the reference it is logged under. */
  const FAULT =
    'Something went wrong rescanning sharing — this is a fault on our side, not something your input ' +
    'caused. Reference 0a1b2c3d: mention it when you contact us.';
  const faulted = () =>
    new AxiosError('Request failed with status code 500', 'ERR_BAD_RESPONSE', undefined, undefined, {
      status: 500,
      statusText: 'Internal Server Error',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { error: 'sharing_rescan_failed', message: FAULT },
    });
  /** The page for a Dutch reader, who presses its refresh. */
  const renderInDutch = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/mappings/m1/sharing']}>
            <Routes>
              <Route path="/mappings/:mappingId/sharing" element={<Sharing />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
  };

  it('says the server’s sentence to an English reader', async () => {
    fetchSharing.mockResolvedValue(empty);
    // As the managed API answers it since 0182 T3: a code, `message` and `messageNl`.
    rescanSharing.mockRejectedValue(
      refused({
        error: 'test_migration',
        message: A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING.en,
        messageNl: A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING.nl,
        code: 'test_migration',
      }),
    );
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: /Refresh from the old account/ }));
    expect(await screen.findByText(A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING.en)).toBeInTheDocument();
    expect(screen.queryByText(EN_NO_ANSWER)).not.toBeInTheDocument();
  });

  it('says the appliance’s refusal, in the one shape since 0182 T4', async () => {
    fetchSharing.mockResolvedValue(empty);
    const said = 'This mapping does not state which mailbox it reads, so its sharing cannot be inventoried.';
    rescanSharing.mockRejectedValue(refused({ error: 'address_unstated', message: said }));
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: /Refresh from the old account/ }));
    expect(await screen.findByText(said)).toBeInTheDocument();
  });

  it('says its Dutch half to a Dutch reader', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      fetchSharing.mockResolvedValue(empty);
      rescanSharing.mockRejectedValue(
        refused({
          error: 'test_migration',
          message: A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING.en,
          messageNl: A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING.nl,
          code: 'test_migration',
        }),
      );
      renderInDutch();
      fireEvent.click(await screen.findByRole('button', { name: /opnieuw/i }));
      expect(await screen.findByText(A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING.nl)).toBeInTheDocument();
      expect(screen.queryByText(A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING.en)).not.toBeInTheDocument();
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it("says the rate limit's 429 in Dutch to a Dutch reader: its `messageNl` (0182 §2.4)", async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      fetchSharing.mockResolvedValue(empty);
      rescanSharing.mockRejectedValue(
        Object.assign(new Error('Request failed with status code 429'), { response: { status: 429, data: TOO_MANY } }),
      );
      renderInDutch();
      fireEvent.click(await screen.findByRole('button', { name: /opnieuw/i }));
      expect(await screen.findByText(TOO_MANY_NL)).toBeInTheDocument();
      expect(screen.queryByText(TOO_MANY_EN)).not.toBeInTheDocument();
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it('says a fault of ours to a Dutch reader in Dutch, with its reference, not the English it was sent', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      fetchSharing.mockResolvedValue(empty);
      rescanSharing.mockRejectedValue(faulted());
      renderInDutch();
      fireEvent.click(await screen.findByRole('button', { name: /opnieuw/i }));
      expect(
        await screen.findByText(
          'Er ging bij ons iets mis, niet door iets wat u invoerde. Probeer het zo opnieuw. Referentie 0a1b2c3d: noem die als u contact met ons opneemt.',
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(FAULT)).not.toBeInTheDocument();
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  // It said *The request did not complete.*, on top of a page with a press on every row (0052 T10).
  it('says which request it was where something else than ours answered', async () => {
    fetchSharing.mockResolvedValue(empty);
    rescanSharing.mockRejectedValue(Object.assign(new Error('502'), { response: { status: 502, data: '<html>502 Bad Gateway</html>' } }));
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: /Refresh from the old account/ }));
    expect(await screen.findByText(EN_NO_ANSWER)).toBeInTheDocument();
  });

  /**
   * THE ANSWER THAT GOT LOST (0052 T10). A phone that shows another app for a moment cuts the request, and the server reads on. The
   * list says when it was last read, so the page finds out there, and says that it failed only where that stays the same.
   */
  describe.each([
    ['no answer at all', new Error('Network Error')],
    ['a proxy that gave up on it', Object.assign(new Error('504'), { response: { status: 504, data: '<html>504 Gateway Time-out</html>' } })],
  ])('a reading whose answer got lost: %s', (_what, failed) => {
    const READING = 'The old account is being read. This can take a few minutes.';
    const readAt = (at: string) => ({ ...empty, lastRead: { at, kindsRead: 1, fromOthers: false, apartInTheirs: false, notRead: [] } });
    beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => void vi.useRealTimers());

    const pressed = async () => {
      rescanSharing.mockRejectedValue(failed);
      renderScreen();
      const before = (await screen.findByText(/^Last read: /)).textContent;
      fireEvent.click(screen.getByRole('button', { name: /Refresh from the old account/ }));
      await waitFor(() => expect(rescanSharing).toHaveBeenCalledTimes(1));
      expect(await screen.findByText(READING)).toBeInTheDocument();
      return before;
    };

    it('the page shows what was read, once it was', async () => {
      fetchSharing.mockResolvedValue(readAt('2027-01-01T09:00:00Z'));
      const before = await pressed();
      await vi.advanceTimersByTimeAsync(25_000);
      expect(screen.getByText(READING)).toBeInTheDocument();
      fetchSharing.mockResolvedValue(readAt('2027-01-02T12:10:00Z'));
      await vi.advanceTimersByTimeAsync(10_000);
      await waitFor(() => expect(screen.queryByText(READING)).not.toBeInTheDocument());
      expect(screen.getByText(/^Last read: /).textContent).not.toBe(before);
      expect(screen.queryByText(EN_NO_ANSWER)).not.toBeInTheDocument();
    });

    it('and where it never was, it says so after five minutes, and asks no more', async () => {
      fetchSharing.mockResolvedValue(readAt('2027-01-01T09:00:00Z'));
      await pressed();
      await vi.advanceTimersByTimeAsync(320_000);
      expect(await screen.findByText(EN_NO_ANSWER)).toBeInTheDocument();
      expect(screen.queryByText(READING)).not.toBeInTheDocument();
      const asked = fetchSharing.mock.calls.length;
      await vi.advanceTimersByTimeAsync(60_000);
      expect(fetchSharing).toHaveBeenCalledTimes(asked);
    });
  });
});

/**
 * A share the new account refused, in the reader's language (workplan 0136 T3,
 * a share's refusal on apply). On managed the API writes that refusal itself,
 * in both languages (`message` and `messageNl`, since 0182 T3), and never in
 * the server's words; the page shows the half in its language, and the
 * English as served when no Dutch half came. The appliance says it the same
 * way since 0182 T4, and since T7 a body in the old fields, `reason` and
 * `reasonNl`, is read no more: no server says them.
 */
describe('a refused share in the reader’s language', () => {
  const EN = 'The new account refused this share (status 403). Reference 0136f5aa.';
  const NL = 'Het nieuwe account weigerde dit delen (status 403). Referentie 0136f5aa.';

  async function refusedIn(
    locale: 'en' | 'nl',
    refusal: { error: string; message?: string; messageNl?: string },
    status = 409,
  ) {
    window.localStorage.setItem('ownpace.locale', locale);
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: 1, open: 1, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
      grants: [row({ id: 'g1' })],
    });
    decideSharing.mockRejectedValue(new DecisionRefusedError(refusal, status));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/mappings/m1/sharing']}>
            <Routes>
              <Route path="/mappings/:mappingId/sharing" element={<Sharing />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
    const apply = locale === 'nl' ? 'Delen in het nieuwe account' : 'Share in the new account';
    const armed =
      locale === 'nl'
        ? 'Druk nogmaals: dit deelt en stuurt een uitnodiging'
        : 'Press again: this shares and sends an invitation';
    fireEvent.click(await screen.findByText(apply));
    fireEvent.click(screen.getByRole('button', { name: armed }));
  }

  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  it('a Dutch reader reads the Dutch half', async () => {
    await refusedIn('nl', { error: 'target_refused', message: EN, messageNl: NL });
    expect(await screen.findByText(NL)).toBeInTheDocument();
    expect(screen.queryByText(EN)).toBeNull();
  });

  it('an English reader reads the English half', async () => {
    await refusedIn('en', { error: 'target_refused', message: EN, messageNl: NL });
    expect(await screen.findByText(EN)).toBeInTheDocument();
    expect(screen.queryByText(NL)).toBeNull();
  });

  it('a refusal with no Dutch half is shown as served, to a Dutch reader too', async () => {
    await refusedIn('nl', { error: 'not_cut_over', message: 'Shares are applied at or after cutover.' });
    expect(await screen.findByText('Shares are applied at or after cutover.')).toBeInTheDocument();
  });

  it('the appliance’s limit, in the one shape since 0182 T4: a Dutch reader reads its `messageNl`', async () => {
    await refusedIn('nl', { error: 'target_limited', message: EN, messageNl: NL });
    expect(await screen.findByText(NL)).toBeInTheDocument();
    expect(screen.queryByText(EN)).toBeNull();
  });

  it('a body in the old fields, `reason` and `reasonNl`, is read no more: it says its code (0182 T7)', async () => {
    const old: unknown = { error: 'target_refused', reason: EN, reasonNl: NL };
    await refusedIn('nl', old as { error: string });
    expect(await screen.findByText('target_refused')).toBeInTheDocument();
    expect(screen.queryByText(NL)).toBeNull();
    expect(screen.queryByText(EN)).toBeNull();
  });

  it("a Dutch reader reads the rate limit's 429 in Dutch: its `messageNl` (0182 §2.4)", async () => {
    await refusedIn('nl', TOO_MANY, 429);
    expect(await screen.findByText(TOO_MANY_NL)).toBeInTheDocument();
    expect(screen.queryByText(TOO_MANY_EN)).toBeNull();
  });
});

/**
 * THE ROWS IN THE READER'S LANGUAGE (UX sweep, 2026-10-17). A Dutch tester
 * read an English line under every row, a raw JSON tooltip on every name, and
 * "2 regel(s) op handmatig". The server now sends each row's line in Dutch
 * beside the English (`verdictTargetNl`); the page shows the half in its
 * language, and the English as served when no Dutch came.
 */
describe('the rows in the reader\u2019s language', () => {
  const NL_LINE = 'een Nextcloud-deling met bewerkrechten';

  function inDutch(grants: ShareGrantRow[], openManual = 0) {
    window.localStorage.setItem('ownpace.locale', 'nl');
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: {
        total: grants.length,
        open: grants.length,
        applied: 0,
        doneManual: 0,
        skipped: 0,
        openManual,
      },
      grants,
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/mappings/m1/sharing']}>
            <Routes>
              <Route path="/mappings/:mappingId/sharing" element={<Sharing />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
  }

  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  // The server gives the line without a capital and without a full stop, for it also stands inside the sentence of a
  // refusal. Here it is a sentence of its own (2027-01-02).
  const EN_SAID = 'A person share on the target.';
  const NL_SAID = `${NL_LINE.charAt(0).toUpperCase()}${NL_LINE.slice(1)}.`;

  it('a Dutch reader reads the Dutch line the server sent', async () => {
    inDutch([row({ id: 'g1', verdictTargetNl: NL_LINE })]);
    expect(await screen.findByText(NL_SAID)).toBeInTheDocument();
    expect(screen.queryByText(EN_SAID)).toBeNull();
  });

  it('a Dutch reader reads the English as served when no Dutch came, marked as English', async () => {
    inDutch([row({ id: 'g1' })]);
    const line = await screen.findByText(EN_SAID);
    expect(line.closest('[lang="en"]')).not.toBeNull();
  });

  it('an English reader reads the English line, never the Dutch', async () => {
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: 1, open: 1, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
      grants: [row({ id: 'g1', verdictTargetNl: NL_LINE })],
    });
    renderScreen();
    expect(await screen.findByText(EN_SAID)).toBeInTheDocument();
    expect(screen.queryByText(NL_SAID)).toBeNull();
  });

  it('a line that is a sentence already stays what it is', async () => {
    inDutch([row({ id: 'g1', verdictTargetNl: 'Beslis of deze link nog moet bestaan. Anders houdt iedereen toegang!' })]);
    expect(await screen.findByText('Beslis of deze link nog moet bestaan. Anders houdt iedereen toegang!')).toBeInTheDocument();
  });

  it('the item name carries no raw JSON tooltip', async () => {
    inDutch([row({ id: 'g1', verdictTargetNl: NL_LINE })]);
    const name = await screen.findByText('Projects/budget.xlsx');
    expect(name).not.toHaveAttribute('title');
  });

  it('one open manual row is one row, in Dutch', async () => {
    inDutch([row({ id: 'g1', verdict: 'manual', verdictTargetNl: NL_LINE })], 1);
    expect(
      await screen.findByText('1 regel vraagt een stap van u in het nieuwe account; vink die hier daarna af.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/regel\(s\)/)).toBeNull();
  });

  it('two open manual rows are two rows, in English', async () => {
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: 2, open: 2, applied: 0, doneManual: 0, skipped: 0, openManual: 2 },
      grants: [row({ id: 'g1', verdict: 'manual' }), row({ id: 'g2', verdict: 'manual', onLabel: 'b.txt' })],
    });
    renderScreen();
    expect(
      await screen.findByText('2 rows need a step from you in the new account; mark them done here afterwards.'),
    ).toBeInTheDocument();
  });

  it('a link share is a deellink in Dutch', async () => {
    inDutch([row({ id: 'g1', viaLink: true, grantee: undefined, verdict: 'manual' })]);
    expect(await screen.findByText('deellink')).toBeInTheDocument();
  });
});

describe('a grantee from the address changes (workplan 0168 T6, §2.4)', () => {
  const change = (state: 'proposed' | 'confirmed') => ({
    oldAddress: 'Anna@Old.example.nl',
    oldKey: 'anna@old.example.nl',
    newAddress: 'anna@example.org',
    state,
    setBy: null,
    setByYou: true,
    confirmedBy: state === 'confirmed' ? 'admin@example.org' : null,
    confirmedByYou: false,
    confirmedByThePerson: false,
    createdAt: '2026-11-22T10:00:00Z',
    confirmedAt: state === 'confirmed' ? '2026-11-22T10:00:00Z' : null,
    person: null,
  });
  const oneRow = () =>
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: 1, open: 1, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
      grants: [row({ id: 'g1' })],
    });

  it('pre-fills a confirmed row, says where it came from, and the press still sends the address', async () => {
    fetchAddressChanges.mockResolvedValue({ rows: [change('confirmed')], door: 'api', file: null });
    oneRow();
    decideSharing.mockResolvedValue({ status: 'ok', grant: row({ id: 'g1', state: 'applied' }) });
    renderScreen();
    expect(await screen.findByDisplayValue('anna@example.org')).toBeInTheDocument();
    expect(screen.getByText('From your address changes')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Share in the new account'));
    fireEvent.click(screen.getByRole('button', { name: 'Press again: this shares and sends an invitation' }));
    await waitFor(() =>
      expect(decideSharing).toHaveBeenCalledWith('m1', 'g1', { action: 'apply', grantee: 'anna@example.org' }),
    );
  });

  it('pre-fills nothing from a row nobody has confirmed', async () => {
    fetchAddressChanges.mockResolvedValue({ rows: [change('proposed')], door: 'api', file: null });
    oneRow();
    renderScreen();
    await waitFor(() => expect(fetchAddressChanges).toHaveBeenCalled());
    expect(await screen.findByDisplayValue('anna@old.example.nl')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('anna@example.org')).toBeNull();
    expect(screen.queryByText('From your address changes')).toBeNull();
  });
});

/**
 * A CALENDAR IN THE LIST (workplan 0171 T7). It is no item of a folder, so the
 * page does not say that the old account did not say where it sits. And its
 * press is another one than a file's: no invitation goes out by mail, the
 * person needs an account at the new provider, and they see all of the calendar.
 */
describe('a calendar in the list', () => {
  const calendar = row({
    id: 'c1',
    subject: 'calendar',
    onLabel: 'Family',
    grantee: 'anna',
    role: 'read-write',
    itemKey: '/calendars/bea/family/',
    verdictTarget: 'a Nextcloud share of this calendar, with write access',
    verdictTargetNl: 'een Nextcloud-deling van deze agenda, met schrijfrechten',
  });
  const shown = async (grants: ShareGrantRow[], locale: 'en' | 'nl' = 'en') => {
    window.localStorage.setItem('ownpace.locale', locale);
    fetchSharing.mockResolvedValue({
      migrationStatus: 'done',
      summary: { total: grants.length, open: grants.length, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
      grants,
    });
    render(
      <LocaleProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter initialEntries={['/mappings/m1/sharing']}>
            <Routes>
              <Route path="/mappings/:mappingId/sharing" element={<Sharing />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
    await screen.findByText(grants[0]!.onLabel);
  };
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  it('says that it is one, and what its press does, in both languages', async () => {
    decideSharing.mockResolvedValue({});
    for (const [locale, word, note, press, again] of [
      [
        'en',
        'Calendar',
        'They need an account at the new provider: enter its name or address. They will then see the whole calendar there, also what was already in it.',
        'Share in the new account',
        'Press again: this shares the whole calendar',
      ],
      [
        'nl',
        'Agenda',
        'Deze persoon heeft een account bij de nieuwe aanbieder nodig. Vul de naam of het adres daarvan in. Daarna ziet deze persoon de hele agenda, ook wat er al in stond.',
        'Delen in het nieuwe account',
        'Druk nogmaals: dit deelt de hele agenda',
      ],
    ] as const) {
      await shown([calendar], locale);
      expect(screen.getByText(word)).toBeInTheDocument();
      expect(screen.getByText(note)).toBeInTheDocument();
      expect(screen.queryByText(/invitation|uitnodiging/)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: press }));
      fireEvent.click(screen.getByRole('button', { name: again }));
      await waitFor(() => expect(decideSharing).toHaveBeenLastCalledWith('m1', 'c1', { action: 'apply', grantee: 'anna' }));
      cleanup();
    }
  });

  // A Dutch page showed `read-write` and `reader (group)` (workplan 0189 T7,
  // small finding j). A calendar's right is read apart by the code that judges
  // the row (`calendarShareIn`), so the row says it in words, and keeps the old
  // system's own word beside them. A word that reading does not know stays as
  // it came, and so does a file's: nothing here says more than the app reads.
  it.each([
    ['read-write', 'anna', 'en', 'may change (read-write)'],
    ['read-write', 'anna', 'nl', 'mag wijzigen (read-write)'],
    ['reader (group)', 'team@example.test', 'nl', 'mag lezen, als groep (reader)'],
    ['reader (domain)', 'example.test', 'en', 'may read, everyone in the organisation (reader)'],
    ['read (not answered)', 'bob', 'nl', 'mag lezen, nog niet beantwoord (read)'],
    ['freeBusyReader', 'carl@example.test', 'nl', 'ziet alleen een deel (freeBusyReader)'],
    ['somethingNew', 'dee', 'nl', 'somethingNew'],
  ] as const)('%s, held by %s, in %s: %s', async (role, grantee, locale, said) => {
    await shown([{ ...calendar, role, grantee }], locale);
    expect(screen.getByText(said)).toBeInTheDocument();
  });

  it('leaves a file’s right in the old account’s own word', async () => {
    await shown([row({ id: 'f9', onLabel: 'budget.xlsx', role: 'writer' })], 'nl');
    expect(screen.getByText('writer')).toBeInTheDocument();
  });

  it('is never said to sit nowhere, alone or beside files that the old account did place', async () => {
    const inFolder = row({ id: 'f1', onLabel: 'Plans', itemKey: 'F', parentKey: 'root', isContainer: true });
    const file = row({ id: 'f2', onLabel: 'loose.odt' });
    await shown([calendar]);
    expect(screen.queryByText(/did not say/)).toBeNull();
    cleanup();
    await shown([calendar, inFolder]);
    expect(screen.queryByText(/did not say/)).toBeNull();
    cleanup();
    // A file it did not place still says so.
    await shown([calendar, inFolder, file]);
    expect(screen.getAllByText(/did not say where this sits/)).toHaveLength(1);
  });
});
