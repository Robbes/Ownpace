// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The move queue's aftermath section, pinned (0036 T2).
 *
 * Moves has rendered its "Already decided" half since #274 — the 0036 first
 * draft claimed otherwise and the fleet corrected it. This test exists so a
 * screen regressing to a silent success would be visible: each queue either
 * shows decided items or states why not, and this is Moves' proof.
 */
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import {
  APPLY_REFUSAL_CODES,
  MOVES_MEANING,
  MOVE_GUIDANCE,
  QUEUE_EFFECTS,
  decisionEffectFields,
  oldCopyRemovedEffect,
  type MovesResponse,
} from '@openmig/shared';

const { fetchMovesMock, keepMoveMock, applyMoveMock, fetchMoveApplyReceiptMock, isSelfHostMock, DecisionRefusedError } =
  vi.hoisted(() => {
    /** A refused press, as the service throws it: the server's refusal, and its status. */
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
      fetchMovesMock: vi.fn(),
      keepMoveMock: vi.fn(),
      applyMoveMock: vi.fn(),
      fetchMoveApplyReceiptMock: vi.fn(),
      isSelfHostMock: vi.fn(() => true),
      DecisionRefusedError,
    };
  });

vi.mock('../services/operating-service', () => ({
  fetchMoves: fetchMovesMock,
  keepMove: keepMoveMock,
  applyMove: applyMoveMock,
  fetchMoveApplyReceipt: fetchMoveApplyReceiptMock,
  DecisionRefusedError,
}));
vi.mock('../services/edition', () => ({ isSelfHost: isSelfHostMock }));

import Moves from './Moves.tsx';

const MOVE = {
  naturalKeyHash: 'h-m1',
  domain: 'email' as const,
  from: 'INBOX/Projects',
  to: 'Archive/2026',
};

const GUIDANCE = {
  keep: 'Leave the copy where it is.',
  byHand: 'Move it yourself in the new account.',
  doNothing: 'It stays listed here.',
};

function queue(over: Partial<MovesResponse['x']> = {}): MovesResponse {
  return {
    'acme-mail': {
      migrationStatus: 'active',
      // Before cutover: no kind is past it (the cases after it set their own).
      afterCutover: [],
      open: [],
      acknowledged: [],
      whatThisMeans: 'The old account reorganised these after we copied them.',
      howToResolve: GUIDANCE,
      ...over,
    },
  };
}

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Moves receiptPollMs={10} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  isSelfHostMock.mockReturnValue(true);
});

describe('the aftermath section (0036 T2 pin)', () => {
  it('renders "Already decided" with the acknowledged items', async () => {
    fetchMovesMock.mockResolvedValue(
      queue({
        acknowledged: [{ ...MOVE, acknowledgedAt: '2026-08-01T00:00:00Z' }],
      }),
    );
    renderScreen();

    expect(
      await screen.findByRole('heading', { name: /Already decided\s*\(1\)/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('INBOX/Projects')).toBeInTheDocument();
  });

  it('states the empty aftermath instead of hiding the section', async () => {
    fetchMovesMock.mockResolvedValue(queue());
    renderScreen();

    expect(await screen.findByText('Nothing has been decided yet.')).toBeInTheDocument();
  });
});

/**
 * A row under *Already decided* says what was decided (workplan 0159 §6 item
 * 6): left where it is, or its old copy removed in the new account. The ledger
 * closes a move the same way for *Leave it where it is* and for *Remove the
 * old copy*, so only the server's `decided` can say which, and the heading
 * stays the owner's *Already decided*. With *the automatic removal of moved
 * files' old copies* on, a removal can be one nobody pressed, and the row is
 * the only place that says so.
 */
describe('a row already decided says what was decided', () => {
  const answered = () =>
    queue({
      acknowledged: [
        { ...MOVE, naturalKeyHash: 'h-left', acknowledgedAt: '2026-10-01T00:00:00Z', decided: 'kept' },
        {
          ...MOVE,
          naturalKeyHash: 'h-removed',
          from: 'Docs',
          to: 'Docs',
          toNaturalKeyHash: 'h-removed-new',
          acknowledgedAt: '2026-10-01T00:00:00Z',
          decided: 'applied',
        },
        { ...MOVE, naturalKeyHash: 'h-untold', acknowledgedAt: '2026-10-01T00:00:00Z' },
      ],
    });
  const rowOf = async (hash: string) => (await screen.findByText(hash)).closest('li')!;

  afterEach(() => {
    window.localStorage.removeItem('ownpace.locale');
  });

  it('says left where it is, or the old copy removed, each on its own row', async () => {
    fetchMovesMock.mockResolvedValue(answered());
    renderScreen();

    const LEFT = 'Left where it is in the new account';
    const REMOVED = 'Old copy removed in the new account';
    expect(within(await rowOf('h-left')).getByText(LEFT)).toBeInTheDocument();
    expect(within(await rowOf('h-removed')).getByText(REMOVED)).toBeInTheDocument();
    const untold = (await rowOf('h-untold')).textContent ?? '';
    for (const word of [LEFT, REMOVED]) expect(untold).not.toContain(word);
    expect(screen.getByRole('heading', { name: /Already decided\s*\(3\)/ })).toBeInTheDocument();
  });

  it('says it in Dutch', async () => {
    fetchMovesMock.mockResolvedValue(answered());
    window.localStorage.setItem('ownpace.locale', 'nl');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <Moves receiptPollMs={10} />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    expect(within(await rowOf('h-left')).getByText('Blijft staan in het nieuwe account')).toBeInTheDocument();
    expect(
      within(await rowOf('h-removed')).getByText('Oude kopie verwijderd in het nieuwe account'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Al besloten\s*\(3\)/ })).toBeInTheDocument();
  });
});

/**
 * On a phone the row is narrow, and a path that may only shrink shrank to a
 * letter or two (the UX sweep, 2026-10-17: 'INBOX/Projects → Archive/2026'
 * drew 43 px wide). The path wraps onto its own line now, at its slashes, and
 * keeps its whole value in the title. jsdom draws no layout, so this holds the
 * classes that decide it.
 */
describe('a path on a narrow screen', () => {
  it('wraps instead of being cut off, and still reads as the whole path', async () => {
    fetchMovesMock.mockResolvedValue(queue({ open: [MOVE] }));
    renderScreen();

    // The slashes are break points, and the path is still one text.
    const from = await screen.findByText('INBOX/Projects');
    const to = screen.getByText('Archive/2026');
    for (const path of [from, to]) {
      expect(path.className).not.toMatch(/\btruncate\b/);
      expect(path.className).toMatch(/\bbreak-words\b/);
      expect(path.querySelector('wbr')).not.toBeNull();
    }
    expect(from.getAttribute('title')).toBe('INBOX/Projects');
    // The pair takes a line of its own rather than shrinking beside the chips.
    const pair = from.parentElement!;
    expect(pair.className).toMatch(/min-w-\[12rem\]/);
    expect(pair.className).toMatch(/\bflex-wrap\b/);
    expect(pair.className).not.toMatch(/\bmin-w-0\b/);
  });

  it('prints the age of a report in a grey that can be read', async () => {
    // gray-400 is 2.5:1 on white; the queues' other small print is gray-500.
    fetchMovesMock.mockResolvedValue(
      queue({ open: [{ ...MOVE, recordedAt: '2026-08-01T00:00:00Z' }] }),
    );
    renderScreen();

    const row = (await screen.findByText('INBOX/Projects')).closest('li')!;
    // The age, with its day and time beside it (0145 T7 (b): they were its
    // title, which a finger cannot open).
    const day = row.querySelector<HTMLElement>('time[datetime="2026-08-01T00:00:00Z"]')!;
    expect(day).not.toBeNull();
    const age = day.parentElement!;
    expect(age.className).toMatch(/\btext-gray-500\b/);
    expect(age.className).not.toMatch(/\btext-gray-400\b/);
    expect([...row.querySelectorAll<HTMLElement>('span[title]')].filter((s) => s.title !== MOVE.from && s.title !== MOVE.to)).toEqual([]);
  });
});

/**
 * The destructive action, and — mostly — its absence (ADR-0030).
 *
 * `apply` removes the target's OLD copy, and it is admissible only for a
 * RELOCATION: a move that changed the item's natural key, so the same bytes are
 * already on the target under the new one. Every other move must not offer it
 * at all, because for those there is nothing to point at and removing the copy
 * would simply destroy it.
 */
describe('the relocation apply button', () => {
  const RELOCATION = {
    naturalKeyHash: 'Docs/report.pdf',
    domain: 'file' as const,
    from: 'Docs',
    to: 'Docs',
    toNaturalKeyHash: 'Docs/summary.pdf',
  };

  it('is offered for a relocation', async () => {
    fetchMovesMock.mockResolvedValue(queue({ open: [RELOCATION] }));
    renderScreen();

    expect(await screen.findByRole('button', { name: /Remove the old copy/ })).toBeInTheDocument();
  });

  it('is NOT offered for a move that kept its key — there is nothing to point at', async () => {
    // Every mail and calendar move. Removing the target copy on the strength of
    // one of these would destroy the only copy under our control.
    fetchMovesMock.mockResolvedValue(queue({ open: [MOVE] }));
    renderScreen();

    expect(await screen.findByRole('button', { name: /Leave it where it is/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove the old copy/ })).not.toBeInTheDocument();
  });

  it('is offered in the managed edition too, where the outcome arrives on a RECEIPT', async () => {
    // The queued job (`run-apply-relocation`) exists now, so the button does
    // too — and the row must track the receipt to its terminal state rather
    // than pretend the 202 was an outcome. The removal has not happened when
    // the response arrives; saying "removed" then would be a false report
    // about the one thing this product destroys.
    isSelfHostMock.mockReturnValue(false);
    fetchMovesMock.mockResolvedValue(queue({ open: [RELOCATION] }));
    applyMoveMock.mockResolvedValue({
      mode: 'queued',
      receipt: { state: 'queued', requestedAt: '2026-08-16T08:00:00Z' },
    });
    // DETERMINISTIC, not fast: the poll's answer is held until the queued
    // state has been asserted. A resolved mock raced testing-library's own
    // 50ms polling on a slow runner — the 10ms queued window slipped between
    // its ticks and the assertion found only the terminal state (CI-only
    // flake, first seen on this test's first CI run).
    let releaseReceipt!: (r: unknown) => void;
    fetchMoveApplyReceiptMock.mockImplementation(
      () => new Promise((resolve) => { releaseReceipt = resolve as (r: unknown) => void; }),
    );
    renderScreen();

    const button = await screen.findByRole('button', { name: /Remove the old copy/ });
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole('button', { name: /Confirm removal/ }));

    // Queued first — the honest state, held visible until asserted. The badge
    // renders from the 202 itself; the first POLL only fires after the seam's
    // 10ms, so wait for it before releasing its answer.
    expect(await screen.findByText(/Removal requested/)).toBeInTheDocument();
    await waitFor(() => expect(fetchMoveApplyReceiptMock).toHaveBeenCalled());
    releaseReceipt({
      state: 'applied',
      kind: 'deleted',
      requestedAt: '2026-08-16T08:00:00Z',
      finishedAt: '2026-08-16T08:00:02Z',
    });
    // The terminal sentence, not the requested one (which says *removed* too).
    expect(await screen.findByText(/^Removed for good\./)).toBeInTheDocument();
    expect(fetchMoveApplyReceiptMock).toHaveBeenCalledWith('acme-mail', 'Docs/report.pdf');
  });

  it('a refused receipt reaches the row in the gate\'s own words', async () => {
    // The refusals only the worker can produce (the target cannot confirm the
    // arrival; the owner edited our copy) land on the receipt — and the row
    // must show the sentence, not a generic failure.
    isSelfHostMock.mockReturnValue(false);
    fetchMovesMock.mockResolvedValue(queue({ open: [RELOCATION] }));
    applyMoveMock.mockResolvedValue({
      mode: 'queued',
      receipt: { state: 'queued', requestedAt: '2026-08-16T08:00:00Z' },
    });
    fetchMoveApplyReceiptMock.mockResolvedValue({
      state: 'refused',
      code: 'relocation_unconfirmed',
      reason: 'The target does not have the relocated copy, whatever the ledger says.',
      requestedAt: '2026-08-16T08:00:00Z',
      finishedAt: '2026-08-16T08:00:02Z',
    });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: /Remove the old copy/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm removal/ }));

    expect(
      await screen.findByText(/does not have the relocated copy/),
    ).toBeInTheDocument();
  });

  it("a refused press says the gate's sentence, `message`, never its bare code (0182 T3)", async () => {
    fetchMovesMock.mockResolvedValue(queue({ open: [RELOCATION] }));
    applyMoveMock.mockRejectedValue(
      new DecisionRefusedError(
        { error: 'item_not_found', message: "No migrated item under that natural key in any of this mapping's enabled domains." },
        404,
      ),
    );
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: /Remove the old copy/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm removal/ }));

    expect(await screen.findByText("No migrated item under that natural key in any of this mapping's enabled domains.")).toBeInTheDocument();
    expect(screen.queryByText('item_not_found')).not.toBeInTheDocument();
  });

  it('ARMS before it acts — one click never removes anything', async () => {
    // The server's own words come back on the decision and are shown verbatim,
    // so the mock resolves the real shape rather than `undefined`: a mock that
    // does not answer what the caller awaits proves the wrong thing, and here
    // it threw inside the click handler while the assertions still passed.
    applyMoveMock.mockResolvedValue({
      mode: 'immediate',
      result: {
        status: 'ok',
        action: 'apply',
        naturalKeyHash: 'Docs/report.pdf',
        effect: 'The old copy has been removed from the target.',
      },
    });
    fetchMovesMock.mockResolvedValue(queue({ open: [RELOCATION] }));
    renderScreen();

    const button = await screen.findByRole('button', { name: /Remove the old copy/ });
    fireEvent.click(button);

    expect(applyMoveMock, 'the first click only arms it').not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: /Confirm removal/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm removal/ }));
    expect(applyMoveMock).toHaveBeenCalledWith('acme-mail', 'Docs/report.pdf');
    // And the outcome reaches the screen — the row stops offering the action
    // and says what happened, in the server's words.
    expect(
      await screen.findByText('The old copy has been removed from the target.'),
    ).toBeInTheDocument();
  });

  it('says a rename is a rename, instead of printing a SHA-256 at the operator', async () => {
    // "Docs → Docs" says nothing about what changed, so this row used to render
    // `toNaturalKeyHash` in the destination's place. That is a sha256 of the new
    // path — `fileNaturalKeyHash` — not the new path, so the row read
    // `Docs → 9f2c…` and named nothing anybody could recognise.
    //
    // The old test could not see it, because its fixture put `Docs/summary.pdf`
    // in that field: a hash-shaped hole filled with a path-shaped string, which
    // made a row that prints a hex digest look like one that prints a filename.
    // This one uses what the field actually carries.
    const HASH = '9f2c1b6a4e7d0c3f8a5b2e9d6c1f4a7b0e3d6c9f2a5b8e1d4c7f0a3b6e9d2c5f';
    fetchMovesMock.mockResolvedValue(
      queue({ open: [{ ...RELOCATION, toNaturalKeyHash: HASH }] }),
    );
    renderScreen();

    expect(await screen.findByText('renamed')).toBeInTheDocument();
    expect(screen.queryByText(HASH), 'never the digest').not.toBeInTheDocument();
    expect(screen.queryByText(HASH.slice(0, 12), { exact: false })).not.toBeInTheDocument();
  });

  it('still shows the destination folder for a move that changed one', async () => {
    // The other half: a real move has somewhere to point at, and hiding it
    // would make the queue unusable for the case it was built for.
    fetchMovesMock.mockResolvedValue(
      queue({ open: [{ ...RELOCATION, to: 'Archive/2026', toNaturalKeyHash: 'h-new' }] }),
    );
    renderScreen();

    expect(await screen.findByText('Archive/2026')).toBeInTheDocument();
    expect(screen.queryByText('renamed')).not.toBeInTheDocument();
  });
});

/**
 * After cutover (2026-10-05): no remove button for a kind past its cutover.
 * See the same section of `Deletions.unit.test.tsx`; the owner chose "Refuse
 * after cutover (Recommended)".
 */
describe('after cutover', () => {
  const RELOCATION = {
    naturalKeyHash: 'Docs/report.pdf',
    domain: 'file' as const,
    from: 'Docs',
    to: 'Docs',
    toNaturalKeyHash: 'Docs/summary.pdf',
  };

  it('offers no remove for a relocation of a kind past its cutover, says why, and still offers leave', async () => {
    fetchMovesMock.mockResolvedValue(queue({ afterCutover: ['file'], open: [RELOCATION] }));
    renderScreen();

    // Names the data type whose rows lost the button, in its screen name.
    expect(
      await screen.findByText(STRINGS.en['queue.afterCutover'].replace('{dataTypes}', 'Files')),
    ).toBeInTheDocument();
    // No way back is promised: nobody who reads it can undo a cutover (2026-12-23).
    expect(STRINGS.en['queue.afterCutover']).toMatch(/delete it in the new account yourself\.$/);
    expect(STRINGS.en['queue.afterCutover']).not.toMatch(/undo/i);
    expect(STRINGS.nl['queue.afterCutover']).not.toMatch(/terug|ongedaan/i);
    expect(screen.getByRole('button', { name: /Leave it where it is/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove the old copy/ })).not.toBeInTheDocument();
  });

  it('still offers it for a kind that has not been cut over', async () => {
    fetchMovesMock.mockResolvedValue(queue({ afterCutover: ['email'], open: [RELOCATION] }));
    renderScreen();

    expect(await screen.findByRole('button', { name: /Remove the old copy/ })).toBeInTheDocument();
    // No row lost its button, so there is nothing to explain.
    expect(screen.queryByText(/You have switched over for/)).not.toBeInTheDocument();
  });
});

/**
 * *What this means and what you can do* showed the operator's guidance from
 * the API, word for word: `POST /mappings/{mappingId}/moves/…/keep` and
 * `toNaturalKeyHash`, in English, under a Dutch heading (the UX sweep,
 * 2026-10-17). The owner chose words for the person reading it (2026-10-18),
 * kept beside the operator's in `@openmig/shared`; the API still serves its
 * own, as the fixture here does.
 */
describe('what this means and what you can do', () => {
  const API_WORDS = /POST |\/mappings\/|naturalKeyHash|toNaturalKeyHash|apply/;
  const served = () => queue({ whatThisMeans: MOVES_MEANING, howToResolve: MOVE_GUIDANCE });

  afterEach(() => {
    window.localStorage.removeItem('ownpace.locale');
  });

  it('tells a Dutch reader what the rows are and what each button does, in Dutch', async () => {
    fetchMovesMock.mockResolvedValue(served());
    window.localStorage.setItem('ownpace.locale', 'nl');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <Moves receiptPollMs={10} />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    const fold = (await screen.findByText('Wat dit betekent en wat u kunt doen')).closest('details')!;
    const text = fold.textContent ?? '';
    expect(text).toContain(
      'Deze items hebben in het oude account een andere plek of naam dan onze kopie. In het nieuwe account staan ze nog waar wij ze neerzetten.',
    );
    expect(text).toContain('Laat staan: aan geen van beide kanten verandert iets.');
    expect(text).toContain(
      'Verwijder de oude kopie (alleen bestanden): het bestand staat al in de nieuwe map in het nieuwe account; dit verwijdert de kopie in de oude map.',
    );
    expect(text).toContain('Verwijder alle oude kopieën: hetzelfde voor elk bestand waarvan het nummer in het oude account');
    expect(text).toContain('Of verplaats het zelf in het nieuwe account en druk daarna op Laat staan.');
    expect(text).not.toMatch(API_WORDS);
  });

  it('tells an English reader the same, and never the API’s paths', async () => {
    fetchMovesMock.mockResolvedValue(served());
    renderScreen();

    const fold = (await screen.findByText('What this means and what you can do')).closest('details')!;
    const text = fold.textContent ?? '';
    expect(text).toContain(
      'These items have another place or name in the old account than our copy. In the new account they are still where we put them.',
    );
    expect(text).toContain('Leave it where it is: nothing changes on either side.');
    expect(text).toContain(
      'Remove the old copy (files only): the file is already in its new folder in the new account; this deletes the copy in the old folder.',
    );
    expect(text).toContain('Remove all old copies: the same for every file of which the number in the old account');
    expect(text).toContain('Or move it yourself in the new account, then press Leave it where it is.');
    expect(text).not.toMatch(API_WORDS);
  });
});

/**
 * What a press did, in the reader's language (workplan 0159 §6 item 18): the
 * server says it in English as `effect` and in Dutch as `effectNl`, from
 * `QUEUE_EFFECTS`, and a Dutch page shows the Dutch where the buttons were.
 */
describe('what a press did, on a Dutch page', () => {
  const nl = STRINGS.nl;
  const RENAMED = {
    naturalKeyHash: 'Docs/report.pdf',
    domain: 'file' as const,
    from: 'Docs',
    to: 'Docs',
    toNaturalKeyHash: 'Docs/summary.pdf',
  };

  function renderDutch() {
    window.localStorage.setItem('ownpace.locale', 'nl');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <Moves receiptPollMs={10} />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
  }

  afterEach(() => {
    window.localStorage.removeItem('ownpace.locale');
  });

  it('says a move left where it is in Dutch', async () => {
    fetchMovesMock.mockResolvedValue(queue({ open: [MOVE] }));
    const said = decisionEffectFields(QUEUE_EFFECTS.moveKept);
    keepMoveMock.mockResolvedValue({ status: 'ok', action: 'keep', naturalKeyHash: MOVE.naturalKeyHash, ...said });
    renderDutch();

    fireEvent.click(await screen.findByRole('button', { name: nl['moves.keep'] }));
    await waitFor(() => expect(keepMoveMock).toHaveBeenCalledWith('acme-mail', MOVE.naturalKeyHash));
    expect(await screen.findByText(said.effectNl)).not.toHaveAttribute('lang');
    expect(screen.queryByText(said.effect)).not.toBeInTheDocument();
  });

  it('says the appliance’s removal of the old copy in Dutch, with the bin', async () => {
    fetchMovesMock.mockResolvedValue(queue({ open: [RENAMED] }));
    const said = decisionEffectFields(oldCopyRemovedEffect('binned'));
    applyMoveMock.mockResolvedValue({
      mode: 'immediate',
      result: { status: 'ok', action: 'apply', naturalKeyHash: RENAMED.naturalKeyHash, kind: 'binned', ...said },
    });
    renderDutch();

    fireEvent.click(await screen.findByRole('button', { name: new RegExp(nl['moves.apply']) }));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(nl['moves.applyArmed']) }));
    expect(await screen.findByText(said.effectNl)).not.toHaveAttribute('lang');
    expect(screen.queryByText(said.effect)).not.toBeInTheDocument();
  });
});

/**
 * A REFUSED REMOVAL, IN THE READER'S LANGUAGE (2026-12-24), as *Deletions*
 * says one since the day before. The gates say why in English, and a Dutch
 * reader read that English on the row: after the press, and on the receipt.
 */
describe('a refused *Remove the old copy*, in the reader’s language', () => {
  const EDITED = 'Somebody has edited this item in the new account since we copied it, so it was left alone.';
  const CLOSED = { en: 'This organisation was closed on 2026-12-01.', nl: 'Deze organisatie is op 2026-12-01 gesloten.' };
  const RENAMED = {
    naturalKeyHash: 'Docs/report.pdf',
    domain: 'file' as const,
    from: 'Docs',
    to: 'Docs',
    toNaturalKeyHash: 'Docs/summary.pdf',
  };
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  const pressIt = async (locale: 'en' | 'nl') => {
    window.localStorage.setItem('ownpace.locale', locale);
    fetchMovesMock.mockResolvedValue(queue({ open: [RENAMED] }));
    render(
      <LocaleProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter>
            <Moves receiptPollMs={10} />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
    fireEvent.click(await screen.findByText(STRINGS[locale]['moves.apply']));
    fireEvent.click(await screen.findByRole('button', { name: STRINGS[locale]['moves.applyArmed'] }));
  };
  /** The job refused it later, on a receipt. */
  const refusedLater = (code: string, reason: string) => {
    applyMoveMock.mockResolvedValue({ mode: 'queued', receipt: { state: 'queued', requestedAt: '2026-12-24T12:00:00Z' } });
    fetchMoveApplyReceiptMock.mockResolvedValue({
      state: 'refused',
      requestedAt: '2026-12-24T12:00:00Z',
      finishedAt: '2026-12-24T12:00:03Z',
      code,
      reason,
    });
  };

  it.each([
    ['en', EDITED],
    ['nl', STRINGS.nl['moves.refused.editedOnTarget']],
  ] as const)('says a gate’s refusal in %s: as served in English, from the dictionary in Dutch', async (locale, said) => {
    applyMoveMock.mockRejectedValue(new DecisionRefusedError({ error: 'edited_on_target', message: EDITED }, 403));
    await pressIt(locale);
    expect(await screen.findByText(said)).toBeInTheDocument();
  });

  it.each([
    ['en', EDITED],
    ['nl', STRINGS.nl['moves.refused.editedOnTarget']],
  ] as const)('says what the job refused later in %s, with the code to quote', async (locale, said) => {
    refusedLater('edited_on_target', EDITED);
    await pressIt(locale);
    expect(await screen.findByText(`${said} (edited_on_target)`)).toBeInTheDocument();
  });

  it('has a Dutch sentence of its own for every reason a gate refuses to remove an old copy', async () => {
    // A deletion's two about its evidence are never a move's.
    const codes = APPLY_REFUSAL_CODES.filter((code) => code !== 'not_confirmed' && code !== 'weak_evidence');
    const sentences = Object.entries(STRINGS.nl).flatMap(([key, text]) => (key.startsWith('moves.refused.') ? [text] : []));
    const said = new Map<string, string>();
    for (const code of codes) {
      applyMoveMock.mockRejectedValue(new DecisionRefusedError({ error: code, message: `In English: ${code}` }, 403));
      await pressIt('nl');
      await waitFor(() => expect(screen.queryByRole('button', { name: STRINGS.nl['moves.applyArmed'] })).not.toBeInTheDocument());
      const text = sentences.find((sentence) => screen.queryByText(sentence) !== null) ?? document.body.textContent!;
      expect(text, code).not.toContain('In English');
      said.set(text, code);
      cleanup();
    }
    expect(said.size).toBe(codes.length);
  });

  it('says an item no data type of the migration holds in Dutch too: the door’s own code', async () => {
    applyMoveMock.mockRejectedValue(
      new DecisionRefusedError({ error: 'item_not_found', message: 'No migrated item under that natural key.' }, 404),
    );
    await pressIt('nl');
    expect(await screen.findByText(STRINGS.nl['moves.refused.notFound'])).toBeInTheDocument();
  });

  it('says the server’s own Dutch where it sent it, and a code this page has no words for as served', async () => {
    applyMoveMock.mockRejectedValue(
      new DecisionRefusedError({ error: 'account_closed', message: CLOSED.en, messageNl: CLOSED.nl }, 409),
    );
    await pressIt('nl');
    expect(await screen.findByText(CLOSED.nl)).toBeInTheDocument();
    cleanup();

    applyMoveMock.mockRejectedValue(new DecisionRefusedError({ error: 'a_gate_from_later', message: EDITED }, 403));
    await pressIt('nl');
    expect(await screen.findByText(EDITED)).toBeInTheDocument();
  });
});

/**
 * A ROW'S ANSWER IS SAID, AND FOCUS STAYS IN THE LIST (workplan 0189 T17,
 * finding F35). The shared part is held in `queues/primitives.unit.test.tsx`.
 * Here: that this page's rows are wired to it.
 */
describe('a row’s answer is said, and focus stays in the list (0189 T17, F35)', () => {
  const NAMED = { ...MOVE, naturalKeyHash: 'h-m2', displayName: 'Offerte dakgoot' };
  const KEPT = 'Choice recorded. The copy stays where it is in the new account.';

  it('names a row’s buttons after its item: its name, or where it was for one without', async () => {
    fetchMovesMock.mockResolvedValue(queue({ open: [MOVE, NAMED] }));
    renderScreen();

    expect(within(await screen.findByRole('group', { name: 'INBOX/Projects' })).getByRole('button', { name: 'Leave it where it is' })).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Offerte dakgoot' })).getByRole('button', { name: 'Leave it where it is' })).toBeInTheDocument();
  });

  it('after *Leave it where it is*, says what it did in the row’s line and moves focus to the next row’s buttons', async () => {
    fetchMovesMock.mockResolvedValue(queue({ open: [MOVE, NAMED] }));
    // The list is read again after the answer, and that read takes its time, as a door's does.
    let reread: (list: MovesResponse) => void = () => undefined;
    keepMoveMock.mockImplementation(async () => {
      fetchMovesMock.mockReturnValue(new Promise((resolve) => (reread = resolve)));
      return { status: 'ok', action: 'keep', naturalKeyHash: 'h-m1', effect: KEPT };
    });
    renderScreen();

    const keep = within(await screen.findByRole('group', { name: 'INBOX/Projects' })).getByRole('button', { name: 'Leave it where it is' });
    keep.focus();
    fireEvent.click(keep);
    // The row's own line: the one above the list is for all of them (0058 T31), and has nothing to say here.
    const line = await within(screen.getAllByRole('listitem')[0]!).findByRole('status');
    await waitFor(() => expect(line).toHaveTextContent(KEPT));
    const next = screen.getByRole('group', { name: 'Offerte dakgoot' });
    await waitFor(() => expect(next).toHaveFocus());
    // Read again, the row is under *Already decided*, and focus is where it was.
    reread(queue({ open: [NAMED], acknowledged: [{ ...MOVE, decided: 'kept' as const }] }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'INBOX/Projects' })).toBeNull());
    expect(next).toHaveFocus();
  });
});
