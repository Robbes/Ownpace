// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The deletions screen (ADR-0026), which owns the only destructive button in
 * the product.
 *
 * Most of these assert what does NOT appear. That is the point: the screen's
 * job is to keep `apply` away from anything ADR-0024 says must not be acted on,
 * and a queue that renders correctly while offering one extra button is exactly
 * the failure worth a test.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { REPORTING_CLOSED, type DeletionsResponse, type EarlierExport, type ItemDeletion } from '@openmig/shared';
import {
  DELETE_BY_HAND_WARNING,
  DELETIONS_MEANING,
  DELETION_CONFIRMATIONS,
  DELETION_GUIDANCE,
  DISCOVERY_DOMAINS,
  QUEUE_EFFECTS,
  decisionEffectFields,
  deletionRemovedEffect,
  faultOnOurSide,
} from '@openmig/shared';

const {
  fetchDeletions,
  keepDeletion,
  keepDeletions,
  applyDeletion,
  fetchApplyReceipt,
  fetchApplyDeletionsFlag,
  setApplyDeletionsFlag,
  DecisionRefusedError,
} = vi.hoisted(() => {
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
      fetchDeletions: vi.fn(),
      keepDeletion: vi.fn(),
      keepDeletions: vi.fn(),
      applyDeletion: vi.fn(),
      fetchApplyReceipt: vi.fn(),
      fetchApplyDeletionsFlag: vi.fn(),
      setApplyDeletionsFlag: vi.fn(),
      DecisionRefusedError,
    };
  });

vi.mock('../services/operating-service', () => ({
  fetchDeletions,
  keepDeletion,
  keepDeletions,
  applyDeletion,
  fetchApplyReceipt,
  fetchApplyDeletionsFlag,
  setApplyDeletionsFlag,
  DecisionRefusedError,
}));

// The flag panel reads this on every render of the screen; a stable default
// keeps the queue tests focused on the queue (the panel has its own suite).
fetchApplyDeletionsFlag.mockResolvedValue({ autoApplyRelocations: false, source: 'mapping' });

import Deletions from './Deletions.tsx';

function deletion(over: Partial<ItemDeletion> & { naturalKeyHash: string }): ItemDeletion {
  return {
    domain: 'email',
    collection: 'INBOX',
    absentPasses: 0,
    confirmed: true,
    evidence: 'reported',
    ...over,
  };
}

function queue(over: Partial<DeletionsResponse['x']> = {}): DeletionsResponse {
  return {
    'acme-mail': {
      migrationStatus: 'active',
      // Before cutover: no kind is past it (the cases after it set their own).
      afterCutover: [],
      confirmed: [],
      watching: [],
      acknowledged: [],
      whatThisMeans: DELETIONS_MEANING,
      howToResolve: DELETION_GUIDANCE,
      earlierExports: { waiting: [], kept: [] },
      ...over,
    },
  };
}

function earlier(over: Partial<EarlierExport> & { naturalKeyHash: string }): EarlierExport {
  return { domain: 'file', collection: 'Reports', exportedAs: 'h-new', ...over };
}

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
    <QueryClientProvider client={qc}>
      <Deletions receiptPollMs={10} />
    </QueryClientProvider>
    </MemoryRouter>,
  );
}

/** The screen in Dutch, inside the real LocaleProvider. */
function renderDutch() {
  window.localStorage.setItem('ownpace.locale', 'nl');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <LocaleProvider>
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <Deletions receiptPollMs={10} />
        </QueryClientProvider>
      </MemoryRouter>
    </LocaleProvider>,
  );
}

afterEach(() => {
  window.localStorage.removeItem('ownpace.locale');
});

beforeEach(() => {
  vi.clearAllMocks();
});

/**
 * 0154 T6: nobody recognises an item by twelve hex digits. The row says what
 * and where; the digest is folded under *ID*, for a support ticket, and keeps
 * the whole value in its title to copy.
 */
describe('an item’s hash', () => {
  it('is folded under ID, closed, with the whole value to copy', async () => {
    const HASH = '9f2c1b6a4e7d0c3f8a5b2e9d6c1f4a7b0e3d6c9f2a5b8e1d4c7f0a3b6e9d2c5f';
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: HASH, evidence: 'reported' })] }));
    renderScreen();
    const digest = await screen.findByText(HASH.slice(0, 12));
    const fold = digest.closest('details');
    expect(fold).not.toBeNull();
    expect(fold).not.toHaveAttribute('open');
    expect(fold!.querySelector('summary')?.textContent).toBe('ID');
    expect(digest).toHaveAttribute('title', HASH);
  });

  it('opens from a target a finger can hit, not a 16 px line of text', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h-target' })] }));
    renderScreen();
    const summary = (await screen.findByText('h-target')).closest('details')!.querySelector('summary')!;
    expect(summary.className).toMatch(/\bpy-1\b/);
    // Still a list item, the display that draws the fold's triangle.
    expect(summary.className).not.toMatch(/\b(?:inline-block|inline-flex|flex|block|inline)\b/);
  });
});

/**
 * The chips say how we know an item is gone. They said the server's own
 * tokens, *reported*, *trashed* and *inferred*, in English on a Dutch screen,
 * until the owner chose words for them (2026-10-18): the chip says the
 * client's word, and the token stays in its title, where a support thread can
 * still quote it. A line above each list says what they mean, where a phone
 * can read it, and only above a list that has rows: a sentence about rows
 * that are not there explains nothing.
 */
describe('what the chips mean, said above the rows', () => {
  const EVIDENCE = STRINGS.en['deletions.evidence.lead'];
  const ASSUMED = STRINGS.en['deletions.evidence.lead.inferred'];
  const WATCHING = STRINGS.en['deletions.watching.lead'];

  it('explains the chips of the rows waiting on you, by the words on them', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'h-reported', evidence: 'reported' })] }),
    );
    renderScreen();

    const lead = await screen.findByText(EVIDENCE);
    expect(EVIDENCE).toMatch(/^Reported by the old provider: .* In the old account's bin: /);
    // Beside the list, not inside it: a <ul> holds list items only.
    expect(lead.closest('ul')).toBeNull();
    expect(screen.queryByText(WATCHING)).not.toBeInTheDocument();
    // No row is assumed, so nothing is said about one.
    expect(screen.queryByText(ASSUMED)).not.toBeInTheDocument();
  });

  it('says why an assumed row waiting on you has no delete button', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'h-inferred', evidence: 'inferred' })] }),
    );
    renderScreen();

    const lead = await screen.findByText(ASSUMED);
    expect(ASSUMED).toMatch(/^Assumed: /);
    expect(lead.closest('ul')).toBeNull();
    // Only the assumed row is there: the line about the others is not.
    expect(screen.queryByText(EVIDENCE)).not.toBeInTheDocument();
  });

  it('says it in Dutch, with the Dutch words on the chips', async () => {
    fetchDeletions.mockResolvedValue(
      queue({
        confirmed: [
          deletion({ naturalKeyHash: 'h-trashed', evidence: 'trashed' }),
          deletion({ naturalKeyHash: 'h-inferred', evidence: 'inferred' }),
        ],
      }),
    );
    renderDutch();

    expect(await screen.findByText(STRINGS.nl['deletions.evidence.lead'])).toBeInTheDocument();
    expect(screen.getByText(STRINGS.nl['deletions.evidence.lead.inferred'])).toBeInTheDocument();
    expect(screen.getByText('In de prullenbak van het oude account')).toBeInTheDocument();
    expect(screen.getByText('Vermoeden: ontbreekt in volledige scans')).toBeInTheDocument();
    expect(STRINGS.nl['deletions.evidence.lead']).toMatch(/^Gemeld door de oude aanbieder: .* In de prullenbak van het oude account: /);
    expect(STRINGS.nl['deletions.evidence.lead.inferred']).toMatch(/^Vermoeden: /);
  });

  it('says why a watched row has no button, above the watched rows', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ watching: [deletion({ naturalKeyHash: 'h-watch', confirmed: false, evidence: 'inferred' })] }),
    );
    renderScreen();

    const lead = await screen.findByText(WATCHING);
    expect(lead.closest('ul')).toBeNull();
    expect(screen.queryByText(EVIDENCE)).not.toBeInTheDocument();
    expect(screen.queryByText(ASSUMED)).not.toBeInTheDocument();
  });

  it('says neither when both lists are empty', async () => {
    fetchDeletions.mockResolvedValue(queue({}));
    renderScreen();

    expect(await screen.findByText('Nothing is being watched.')).toBeInTheDocument();
    expect(screen.queryByText(EVIDENCE)).not.toBeInTheDocument();
    expect(screen.queryByText(WATCHING)).not.toBeInTheDocument();
  });

  it('shows the client’s word on the chip, and keeps the server’s token in its title', async () => {
    fetchDeletions.mockResolvedValue(
      queue({
        confirmed: [
          deletion({ naturalKeyHash: 'h-reported', evidence: 'reported' }),
          deletion({ naturalKeyHash: 'h-trashed', evidence: 'trashed' }),
          deletion({ naturalKeyHash: 'h-inferred', evidence: 'inferred' }),
        ],
      }),
    );
    renderScreen();

    for (const [word, token] of [
      ['Reported by the old provider', 'reported'],
      ["In the old account's bin", 'trashed'],
      ['Assumed: missing from full scans', 'inferred'],
    ] as const) {
      const chip = await screen.findByText(word);
      expect(chip.getAttribute('title')).toMatch(new RegExp(`\\(${token}\\)$`));
      // The token is in the title only, never the chip's text.
      expect(screen.queryByText(token)).not.toBeInTheDocument();
    }
  });
});

/**
 * *What this means and what you can do* showed the operator's guidance from
 * the API, word for word: `POST /mappings/{mappingId}/deletions/…/apply`,
 * `allowApplyDeletions: true` and *"inferred" evidence*, in English, under a
 * Dutch heading (the UX sweep, 2026-10-17). The owner chose words for the
 * person reading it (2026-10-18), kept beside the operator's in
 * `@openmig/shared`; the API still serves its own.
 */
describe('what this means and what you can do', () => {
  const API_WORDS = /POST |\/mappings\/|naturalKeyHash|allowApplyDeletions|"inferred"/;

  it('tells a Dutch reader what the rows are and what each button does, in Dutch', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h-1' })] }));
    renderDutch();

    const fold = (await screen.findByText('Wat dit betekent en wat u kunt doen')).closest('details')!;
    const text = fold.textContent ?? '';
    expect(text).toContain(
      'Deze items zijn in het oude account verwijderd. Het nieuwe account heeft de kopie nog, en daar wordt niets verwijderd tenzij u daarvoor kiest.',
    );
    expect(text).toContain('Behoud de kopie: de kopie blijft in het nieuwe account staan. Meestal is dit het juiste antwoord.');
    expect(text).toContain(
      'Verwijder het hier ook: de kopie in het nieuwe account wordt ook verwijderd, nadat u dat hebt bevestigd. Dit kan nooit voor een item met het label Vermoeden.',
    );
    expect(text).toContain('Niets doen: de regel blijft hier staan en er gebeurt niets.');
    expect(text).not.toMatch(API_WORDS);
  });

  it('tells an English reader the same, and never the API’s paths', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h-1' })] }));
    renderScreen();

    const fold = (await screen.findByText('What this means and what you can do')).closest('details')!;
    const text = fold.textContent ?? '';
    expect(text).toContain(
      'These items were deleted in the old account. The new account still has its copy, and nothing is deleted there unless you choose so.',
    );
    expect(text).toContain('Keep our copy: the copy stays in the new account. This is usually the right answer.');
    expect(text).toContain(
      'Delete it here too: the copy in the new account is deleted as well, after you confirm it. This never works for an item marked Assumed.',
    );
    expect(text).toContain('Do nothing: the row stays here and nothing happens.');
    expect(text).not.toMatch(API_WORDS);
  });
});

/**
 * The card's heading on a phone (the UX sweep, 2026-10-17): the heading
 * squeezed the state chip into 'In / cutover' over two lines. The heading
 * wraps now, and the chip keeps its words on one line.
 */
describe('the card heading', () => {
  it('lets the name wrap and keeps the state chip on one line', async () => {
    fetchDeletions.mockResolvedValue(queue({ migrationStatus: 'cutover' }));
    renderScreen();

    const link = await screen.findByRole('link', { name: 'acme-mail' });
    const heading = link.closest('h3')!;
    expect(heading.className).toMatch(/\bmin-w-0\b/);
    expect(heading.className).toMatch(/\bbreak-words\b/);
    const chip = heading.parentElement!.lastElementChild as HTMLElement;
    expect(chip).not.toBe(heading);
    expect(chip.className).toMatch(/\bwhitespace-nowrap\b/);
    expect(chip.className).toMatch(/\bflex-shrink-0\b/);
  });
});

describe('the apply gate', () => {
  it('offers apply for a reported deletion', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'h-reported', evidence: 'reported' })] }),
    );
    renderScreen();

    expect(await screen.findByText('Delete it here too')).toBeInTheDocument();
    expect(screen.getByText('Keep our copy')).toBeInTheDocument();
  });

  it('offers apply for a trashed deletion', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'h-trashed', evidence: 'trashed' })] }),
    );
    renderScreen();

    expect(await screen.findByText('Delete it here too')).toBeInTheDocument();
  });

  it('NEVER offers apply for an inferred deletion, however long it has been missing', async () => {
    // Confirmed — so it IS shown and IS decidable — but inferred, so the only
    // decision on offer is to keep. ADR-0024: an absence is never enough,
    // however many passes it repeats.
    fetchDeletions.mockResolvedValue(
      queue({
        confirmed: [
          deletion({
            naturalKeyHash: 'h-inferred',
            evidence: 'inferred',
            absentPasses: DELETION_CONFIRMATIONS * 50,
          }),
        ],
      }),
    );
    renderScreen();

    // It is listed, and it is actionable...
    expect(await screen.findByText('Keep our copy')).toBeInTheDocument();
    expect(screen.getByText('Assumed: missing from full scans')).toBeInTheDocument();
    // ...but there is no destructive option at all — not a disabled one.
    expect(screen.queryByText('Delete it here too')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm delete' })).not.toBeInTheDocument();
  });

  it('offers no actions at all for an item that is only being watched', async () => {
    fetchDeletions.mockResolvedValue(
      queue({
        watching: [deletion({ naturalKeyHash: 'h-watch', confirmed: false, evidence: 'inferred' })],
      }),
    );
    renderScreen();

    expect(
      await screen.findByRole('heading', { name: /Watching\s*\(1\)/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Keep our copy')).not.toBeInTheDocument();
    expect(screen.queryByText('Delete it here too')).not.toBeInTheDocument();
  });
});

describe('the apply button itself', () => {
  it('takes two clicks, and the first one does not delete anything', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'h1' })] }),
    );
    // The appliance's synchronous shape (workplan 0019 T1: the client now
    // carries the ONE permitted success-shape split).
    applyDeletion.mockResolvedValue({
      mode: 'immediate',
      result: {
        status: 'ok',
        action: 'apply',
        naturalKeyHash: 'h1',
        effect: 'Removed from the target.',
        kind: 'binned',
      },
    });
    renderScreen();

    fireEvent.click(await screen.findByText('Delete it here too'));
    // Armed, not fired.
    expect(applyDeletion).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Confirm delete' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    await waitFor(() => expect(applyDeletion).toHaveBeenCalledWith('acme-mail', 'h1'));
    expect(await screen.findByText('Removed from the target.')).toBeInTheDocument();
  });

  /**
   * DELETING BY HAND HAS NO SWITCH (alpha.21; ADR-0024, 2026-11-25). Until
   * then a `not_enabled` refusal was said by its code, with *press Turn on
   * deleting by hand above* (workplan 0160, T2b). The switch is gone, and so
   * are those words: a server from before alpha.21, or an old receipt, that
   * still says `not_enabled` is shown in its own words, like any code this
   * page has none for, and never sends anyone looking for a switch.
   */
  const SERVER_SENTENCE =
    'Removing items from the target is switched off for this mapping. Set ' +
    '`allowApplyDeletions: true` in its config to enable it, and read the runbook first.';

  it('says an old not_enabled refusal in the server\'s words, and names no switch on this page', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h2' })] }));
    applyDeletion.mockRejectedValue(new DecisionRefusedError({ error: 'not_enabled', message: SERVER_SENTENCE }, 403));
    renderScreen();

    fireEvent.click(await screen.findByText('Delete it here too'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByText(SERVER_SENTENCE)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Turn on deleting by hand/);
  });

  it('says what a delete does above the rows that offer one, in the shared words', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h5' })] }));
    renderScreen();
    expect(await screen.findByText(DELETE_BY_HAND_WARNING)).toBeInTheDocument();
  });

  it('says nothing about it where no row offers a delete', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'h6', evidence: 'inferred', absentPasses: 3 })] }),
    );
    renderScreen();
    expect((await screen.findAllByText(/Assumed/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(DELETE_BY_HAND_WARNING)).not.toBeInTheDocument();
  });

  it("keeps the server's own words for a refusal this page has no words for", async () => {
    // The gates the UI cannot see live on the server, so a refusal is a normal
    // outcome here, and its reason must survive rather than a generic failure.
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h4' })] }));
    applyDeletion.mockRejectedValue(
      new DecisionRefusedError({ error: 'a_gate_from_later', message: 'A gate this page does not know yet.' }, 403),
    );
    renderScreen();

    fireEvent.click(await screen.findByText('Delete it here too'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByText('A gate this page does not know yet.')).toBeInTheDocument();
  });

  it("says a managed refusal in its sentence, `message`, and never as its bare code (0182 T3)", async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h7' })] }));
    applyDeletion.mockRejectedValue(
      new DecisionRefusedError(
        { error: 'item_not_found', message: "No migrated item under that natural key in any of this mapping's enabled domains." },
        404,
      ),
    );
    renderScreen();

    fireEvent.click(await screen.findByText('Delete it here too'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(
      await screen.findByText("No migrated item under that natural key in any of this mapping's enabled domains."),
    ).toBeInTheDocument();
    expect(screen.queryByText('item_not_found')).not.toBeInTheDocument();
  });
});

/**
 * A REFUSED DELETE, IN THE READER'S LANGUAGE (2026-12-23). One press said the
 * server's English to a Dutch reader, though the server had the Dutch of some
 * refusals, and the dictionary has a sentence for the code of every other: the
 * one a *Delete all of these here too* run says of the same row.
 */
describe('a refused *Delete it here too*, in the reader’s language', () => {
  const EDITED = 'Somebody has edited this item in the new account since we copied it, so it was left alone.';
  const CLOSED = { en: 'This organisation was closed on 2026-12-01.', nl: 'Deze organisatie is op 2026-12-01 gesloten.' };
  afterEach(() => window.localStorage.clear());

  const pressIt = async (locale: 'en' | 'nl') => {
    window.localStorage.setItem('ownpace.locale', locale);
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'hr1' })] }));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <Deletions receiptPollMs={10} />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
    fireEvent.click(await screen.findByText(STRINGS[locale]['deletions.apply']));
    fireEvent.click(await screen.findByRole('button', { name: STRINGS[locale]['deletions.applyArmed'] }));
  };

  it.each([
    ['en', EDITED],
    ['nl', STRINGS.nl['deletions.refused.editedOnTarget']],
  ] as const)('says a gate’s refusal in %s: as served in English, from the dictionary in Dutch', async (locale, said) => {
    applyDeletion.mockRejectedValue(new DecisionRefusedError({ error: 'edited_on_target', message: EDITED }, 409));
    await pressIt(locale);
    expect(await screen.findByText(said)).toBeInTheDocument();
  });

  it.each(['en', 'nl'] as const)('says the server’s own sentence in %s where it sent both', async (locale) => {
    applyDeletion.mockRejectedValue(
      new DecisionRefusedError({ error: 'account_closed', message: CLOSED.en, messageNl: CLOSED.nl }, 409),
    );
    await pressIt(locale);
    expect(await screen.findByText(CLOSED[locale])).toBeInTheDocument();
  });

  it.each([
    ['everybody', 'platform_held', 'Wij werken Ownpace bij tot 15:00.'],
    ['this organisation alone', 'organisation_held', 'Your calendar was read wrongly. We are repairing it.'],
  ])('says what an operator typed for a hold on %s as they typed it', async (_whom, code, typed) => {
    applyDeletion.mockRejectedValue(new DecisionRefusedError({ error: code, message: typed }, 409));
    await pressIt('nl');
    expect(await screen.findByText(typed)).toBeInTheDocument();
  });

  it('says a fault of ours in Dutch with its reference, which the dictionary’s sentence for the code has not', async () => {
    applyDeletion.mockRejectedValue(
      new DecisionRefusedError(
        { error: 'removal_not_queued', message: faultOnOurSide('queuing this removal', '0a1b2c3d') },
        502,
      ),
    );
    await pressIt('nl');
    expect(await screen.findByText(STRINGS.nl['answer.fault'].replace('{reference}', '0a1b2c3d'))).toBeInTheDocument();
  });

  it('says a code this page has no words for as served, in Dutch too', async () => {
    applyDeletion.mockRejectedValue(new DecisionRefusedError({ error: 'a_gate_from_later', message: EDITED }, 409));
    await pressIt('nl');
    expect(await screen.findByText(EDITED)).toBeInTheDocument();
  });

  it.each([
    ['en', EDITED],
    ['nl', STRINGS.nl['deletions.refused.editedOnTarget']],
  ] as const)('says what the job refused later in %s, with the code to quote', async (locale, said) => {
    applyDeletion.mockResolvedValue({ mode: 'queued', receipt: { state: 'queued', requestedAt: '2026-12-23T12:00:00Z' } });
    fetchApplyReceipt.mockResolvedValue({
      state: 'refused',
      requestedAt: '2026-12-23T12:00:00Z',
      finishedAt: '2026-12-23T12:00:03Z',
      code: 'edited_on_target',
      reason: EDITED,
    });
    await pressIt(locale);
    expect(await screen.findByText(`${said} (edited_on_target)`)).toBeInTheDocument();
  });
});

describe('the managed receipt lifecycle (workplan 0019 T2)', () => {
  // On managed, "apply" is queued → terminal: the ledger gates answered on the
  // request, the target's half lands on a receipt the screen polls. Stop on
  // EVERY terminal state; render each in its own character.

  it('polls a queued receipt to `applied` and reports how final the removal was', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'hq1' })] }),
    );
    applyDeletion.mockResolvedValue({
      mode: 'queued',
      receipt: { state: 'queued', requestedAt: '2026-08-01T12:00:00Z' },
    });
    fetchApplyReceipt
      .mockResolvedValueOnce({ state: 'queued', requestedAt: '2026-08-01T12:00:00Z' })
      .mockResolvedValue({
        state: 'applied',
        requestedAt: '2026-08-01T12:00:00Z',
        finishedAt: '2026-08-01T12:00:06Z',
        kind: 'binned',
      });
    renderScreen();

    fireEvent.click(await screen.findByText('Delete it here too'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    // The queued state is shown while the job runs...
    expect(await screen.findByText(/Removal requested/)).toBeInTheDocument();
    // ...and the poll lands on the terminal state, kind included.
    expect(
      await screen.findByText(/It is in the new account’s bin/),
    ).toBeInTheDocument();
    await waitFor(() => expect(fetchApplyReceipt).toHaveBeenCalledWith('acme-mail', 'hq1'));
  });

  it("renders a `refused` receipt as the gates' own words with the code — never as an error", async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'hq2' })] }),
    );
    applyDeletion.mockResolvedValue({
      mode: 'queued',
      receipt: { state: 'queued', requestedAt: '2026-08-01T12:00:00Z' },
    });
    fetchApplyReceipt.mockResolvedValue({
      state: 'refused',
      requestedAt: '2026-08-01T12:00:00Z',
      finishedAt: '2026-08-01T12:00:03Z',
      code: 'edited_on_target',
      reason: 'Somebody has edited the target copy since it was written; it is theirs now.',
    });
    renderScreen();

    fireEvent.click(await screen.findByText('Delete it here too'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(
      await screen.findByText(/Somebody has edited the target copy.*\(edited_on_target\)/),
    ).toBeInTheDocument();
  });

  it('renders a `failed` receipt as a FAILURE with its reason — never as silence or a refusal', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'hq3' })] }),
    );
    applyDeletion.mockResolvedValue({
      mode: 'queued',
      receipt: { state: 'queued', requestedAt: '2026-08-01T12:00:00Z' },
    });
    fetchApplyReceipt.mockResolvedValue({
      state: 'failed',
      requestedAt: '2026-08-01T12:00:00Z',
      finishedAt: '2026-08-01T12:00:03Z',
      error: 'buildDepsFromMapping currently only supports imap-oauth2, got: undefined',
    });
    renderScreen();

    fireEvent.click(await screen.findByText('Delete it here too'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByText(/The removal failed:/)).toBeInTheDocument();
    expect(screen.getByText(/imap-oauth2/)).toBeInTheDocument();
  });

  it('a missed poll keeps polling instead of stranding the outcome as forever-queued', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'hq4' })] }),
    );
    applyDeletion.mockResolvedValue({
      mode: 'queued',
      receipt: { state: 'queued', requestedAt: '2026-08-01T12:00:00Z' },
    });
    fetchApplyReceipt
      .mockRejectedValueOnce(new Error('transient read failure'))
      .mockResolvedValue({
        state: 'applied',
        requestedAt: '2026-08-01T12:00:00Z',
        finishedAt: '2026-08-01T12:00:06Z',
        kind: 'deleted',
      });
    renderScreen();

    fireEvent.click(await screen.findByText('Delete it here too'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(
      await screen.findByText(/Removed for good\. Ownpace cannot bring it back\./),
    ).toBeInTheDocument();
  });
});

describe('keep', () => {
  it('posts keep and reports what it did', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ confirmed: [deletion({ naturalKeyHash: 'h3' })] }),
    );
    keepDeletion.mockResolvedValue({
      status: 'ok',
      action: 'keep',
      naturalKeyHash: 'h3',
      effect: 'Choice recorded. The copy stays in the new account.',
    });
    renderScreen();

    fireEvent.click(await screen.findByText('Keep our copy'));
    await waitFor(() => expect(keepDeletion).toHaveBeenCalledWith('acme-mail', 'h3'));
    expect(await screen.findByText('Choice recorded. The copy stays in the new account.')).toBeInTheDocument();
  });

  it("says a refused keep in its sentence, `message`, and never as its bare code (0182 T3)", async () => {
    const gone =
      'No confirmed, open disappearance under that natural key. It may have reappeared on the source, already ' +
      'been acknowledged, or — for an inferred deletion — not yet been missing for enough consecutive scans.';
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h8' })] }));
    keepDeletion.mockRejectedValue(new DecisionRefusedError({ error: 'deletion_not_found', message: gone }, 404));
    renderScreen();

    fireEvent.click(await screen.findByText('Keep our copy'));

    expect(await screen.findByText(gone)).toBeInTheDocument();
    expect(screen.queryByText('deletion_not_found')).not.toBeInTheDocument();
  });
});

/**
 * What a press did, in the reader's language (workplan 0159 §6 item 18): the
 * server says it in English as `effect` and in Dutch as `effectNl`, from
 * `QUEUE_EFFECTS`, and a Dutch page shows the Dutch where the buttons were.
 */
describe('what a press did, on a Dutch page', () => {
  const nl = STRINGS.nl;

  it('says a kept copy in Dutch', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h-nl' })] }));
    const said = decisionEffectFields(QUEUE_EFFECTS.deletionKept);
    keepDeletion.mockResolvedValue({ status: 'ok', action: 'keep', naturalKeyHash: 'h-nl', ...said });
    renderDutch();

    fireEvent.click(await screen.findByText(nl['deletions.keep']));
    expect(await screen.findByText(said.effectNl)).not.toHaveAttribute('lang');
    expect(screen.queryByText(said.effect)).not.toBeInTheDocument();
  });

  it('says the appliance’s removal in Dutch, and how final it was', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h-bin' })] }));
    const said = decisionEffectFields(deletionRemovedEffect('binned'));
    applyDeletion.mockResolvedValue({
      mode: 'immediate',
      result: { status: 'ok', action: 'apply', naturalKeyHash: 'h-bin', kind: 'binned', ...said },
    });
    renderDutch();

    fireEvent.click(await screen.findByText(nl['deletions.apply']));
    fireEvent.click(screen.getByRole('button', { name: nl['deletions.applyArmed'] }));
    expect(await screen.findByText(said.effectNl)).not.toHaveAttribute('lang');
    expect(screen.queryByText(said.effect)).not.toBeInTheDocument();
  });

  it('says an older appliance’s English as served, marked English', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h-old' })] }));
    keepDeletion.mockResolvedValue({
      status: 'ok',
      action: 'keep',
      naturalKeyHash: 'h-old',
      effect: QUEUE_EFFECTS.deletionKept.en,
    });
    renderDutch();

    fireEvent.click(await screen.findByText(nl['deletions.keep']));
    expect(await screen.findByText(QUEUE_EFFECTS.deletionKept.en)).toHaveAttribute('lang', 'en');
  });
});

describe('when the queue cannot be read', () => {
  it('says so instead of rendering an empty queue', async () => {
    // An empty decision queue means "nothing needs you". Showing that when we
    // could not ask is the failure hard rule 9 exists to prevent.
    fetchDeletions.mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:8081'));
    renderScreen();

    expect(await screen.findByText('Could not load this list.')).toBeInTheDocument();
    expect(screen.getByText(/ECONNREFUSED/)).toBeInTheDocument();
    // Still a failure and not an empty queue: nothing says nobody is waiting.
    expect(screen.queryByText('Nobody is waiting.')).not.toBeInTheDocument();
  });
});

describe('a finished migration', () => {
  // Every queue draws it in the one frame they share (`QueueScreen`), and a Dutch
  // page printed the server's English (the owner, 2027-01-01).
  it('says that it is in Dutch to a Dutch reader, whom the server told in English', async () => {
    fetchDeletions.mockResolvedValue(queue({ migrationStatus: 'done', reportingClosed: REPORTING_CLOSED }));
    renderDutch();
    expect(
      await screen.findByText(
        'Deze migratie is afgerond, dus hier wordt niets meer bijgehouden. Wat er staat, was nog open toen ze eindigde, en blijft ter informatie staan.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(REPORTING_CLOSED)).not.toBeInTheDocument();
  });

  it('keeps its items but stops presenting them as work to do', async () => {
    fetchDeletions.mockResolvedValue(
      queue({
        migrationStatus: 'done',
        reportingClosed: REPORTING_CLOSED,
        acknowledged: [deletion({ naturalKeyHash: 'h4', acknowledgedAt: '2026-07-01T00:00:00Z' })],
      }),
    );
    renderScreen();

    expect(await screen.findByText(REPORTING_CLOSED)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Already decided\s*\(1\)/ }),
    ).toBeInTheDocument();
  });
});

/**
 * A row under *Already decided* says what was decided (workplan 0159 §6 item
 * 6).
 *
 * The ledger closes an entry the same way for *Keep our copy* and for *Delete
 * it here too*, so the section's heading cannot say which: the sweep titled it
 * *Kept in the new account*, and its review took that back, because after a
 * delete it named the opposite of what happened. Each row says it instead,
 * from the server's `decided`: kept, deleted in the new account too, or the old
 * copy of an item that moved, removed there. A row the server says nothing
 * about says nothing more than it did.
 */
describe('a row already decided says what was decided', () => {
  const decided = (naturalKeyHash: string, outcome?: ItemDeletion['decided']): ItemDeletion =>
    deletion({
      naturalKeyHash,
      acknowledgedAt: '2026-10-01T00:00:00Z',
      ...(outcome ? { decided: outcome } : {}),
    });
  const answered = () =>
    queue({
      acknowledged: [
        decided('h-kept', 'kept'),
        decided('h-applied', 'applied'),
        decided('h-relocated', 'relocated'),
        decided('h-untold'),
      ],
      earlierExports: {
        waiting: [],
        kept: [earlier({ naturalKeyHash: 'h-earlier', acknowledgedAt: '2026-10-01T00:00:00Z' })],
      },
    });
  const rowOf = async (hash: string) => (await screen.findByText(hash)).closest('li')!;

  it('says kept, deleted there too, or moved, each on its own row', async () => {
    fetchDeletions.mockResolvedValue(answered());
    renderScreen();

    const KEPT = 'Kept in the new account';
    const APPLIED = 'Deleted in the new account too';
    const RELOCATED = 'Moved: the old copy was removed in the new account';
    expect(within(await rowOf('h-kept')).getByText(KEPT)).toBeInTheDocument();
    expect(within(await rowOf('h-applied')).getByText(APPLIED)).toBeInTheDocument();
    // An item that MOVED is not called deleted: its new copy is still there.
    const relocated = await rowOf('h-relocated');
    expect(within(relocated).getByText(RELOCATED)).toBeInTheDocument();
    expect(within(relocated).queryByText(APPLIED)).not.toBeInTheDocument();
    // Nothing from the server, nothing claimed.
    const untold = (await rowOf('h-untold')).textContent ?? '';
    for (const word of [KEPT, APPLIED, RELOCATED]) expect(untold).not.toContain(word);
    // An earlier export is only ever kept: nothing removes one for you.
    expect(within(await rowOf('h-earlier')).getByText(KEPT)).toBeInTheDocument();
    // The section keeps the owner's heading.
    expect(screen.getByRole('heading', { name: /Already decided\s*\(5\)/ })).toBeInTheDocument();
  });

  it('says it in Dutch', async () => {
    fetchDeletions.mockResolvedValue(answered());
    renderDutch();

    expect(within(await rowOf('h-kept')).getByText('Behouden in het nieuwe account')).toBeInTheDocument();
    expect(
      within(await rowOf('h-applied')).getByText('Ook verwijderd in het nieuwe account'),
    ).toBeInTheDocument();
    expect(
      within(await rowOf('h-relocated')).getByText('Verplaatst: de oude kopie is verwijderd in het nieuwe account'),
    ).toBeInTheDocument();
    expect(within(await rowOf('h-earlier')).getByText('Behouden in het nieuwe account')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Al besloten\s*\(5\)/ })).toBeInTheDocument();
  });

  it('says it on the row a delete just moved there, after the queue is read again', async () => {
    // The appliance's answer to *Delete it here too*: the row resolves, the
    // queue is read again, and the row is under *Already decided*. Before,
    // it said nothing there, so the one question after a destructive press
    // went unanswered once the list was read again.
    fetchDeletions
      .mockResolvedValueOnce(queue({ confirmed: [deletion({ naturalKeyHash: 'h-pressed' })] }))
      .mockResolvedValue(queue({ acknowledged: [decided('h-pressed', 'applied')] }));
    applyDeletion.mockResolvedValue({
      mode: 'immediate',
      result: { status: 'ok', action: 'apply', naturalKeyHash: 'h-pressed', effect: 'Removed.' },
    });
    renderScreen();

    fireEvent.click(await screen.findByText('Delete it here too'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByRole('heading', { name: /Already decided\s*\(1\)/ })).toBeInTheDocument();
    expect(within(await rowOf('h-pressed')).getByText('Deleted in the new account too')).toBeInTheDocument();
  });
});

describe('the mapping id goes somewhere (0034 T1)', () => {
  it('links the section heading to the mapping hub', async () => {
    fetchDeletions.mockResolvedValue(queue({}));
    renderScreen();

    const link = await screen.findByRole('link', { name: 'acme-mail' });
    expect(link.getAttribute('href')).toBe('/mappings/acme-mail');
  });
});

describe('the as-of label (0036 T1)', () => {
  it('says when the queue was read and offers a manual refresh', async () => {
    fetchDeletions.mockResolvedValue(queue({}));
    renderScreen();

    expect(await screen.findByText(/^Updated/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Refresh/ })).toBeInTheDocument();
  });
});


/**
 * Copies an earlier export policy left (workplan 0042 T8 (b), second half; the
 * owner, 2026-09-23: *"Deletions lists it as 'an earlier export', not as
 * 'deleted in Google'."*).
 */
describe('earlier exports', () => {
  it('are listed under their own heading, never as a deletion, and never with a delete button', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ earlierExports: { waiting: [earlier({ naturalKeyHash: 'h-old-docx' })], kept: [] } }),
    );
    renderScreen();

    expect(await screen.findByText('Earlier exports')).toBeInTheDocument();
    expect(screen.getByText(/The documents were not deleted in Google/)).toBeInTheDocument();
    expect(screen.getByText('earlier export')).toBeInTheDocument();
    // What the badge means folds under the intro, where a finger opens it
    // (0145 T7 (b)): it was the badge's hover text.
    expect(screen.getByText('earlier export')).not.toHaveAttribute('title');
    expect(screen.getByText(STRINGS.en['deletions.earlierExports.why']).closest('details')).not.toBeNull();
    // No evidence word: nothing was deleted at the source.
    for (const word of [
      'reported',
      'trashed',
      'inferred',
      'Reported by the old provider',
      "In the old account's bin",
      'Assumed: missing from full scans',
    ]) {
      expect(screen.queryByText(word)).not.toBeInTheDocument();
    }
    expect(screen.getByText('Keep our copy')).toBeInTheDocument();
    expect(screen.queryByText('Delete it here too')).not.toBeInTheDocument();
  });

  it('are kept through the same keep call as a deletion', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ earlierExports: { waiting: [earlier({ naturalKeyHash: 'h-old-docx' })], kept: [] } }),
    );
    keepDeletion.mockResolvedValue({ status: 'ok', action: 'keep', naturalKeyHash: 'h-old-docx', effect: 'Kept.' });
    renderScreen();

    fireEvent.click(await screen.findByText('Keep our copy'));

    await waitFor(() => expect(keepDeletion).toHaveBeenCalledWith('acme-mail', 'h-old-docx'));
  });

  it('show no section at all when there are none', async () => {
    fetchDeletions.mockResolvedValue(queue());
    renderScreen();

    expect(await screen.findByText('Nothing is waiting on a decision.')).toBeInTheDocument();
    expect(screen.queryByText('Earlier exports')).not.toBeInTheDocument();
  });

  it('once kept, appear under what was already decided', async () => {
    fetchDeletions.mockResolvedValue(
      queue({
        earlierExports: {
          waiting: [],
          kept: [earlier({ naturalKeyHash: 'h-kept-docx', acknowledgedAt: '2026-09-23T12:00:00Z' })],
        },
      }),
    );
    renderScreen();

    expect(await screen.findByText('earlier export')).toBeInTheDocument();
    expect(screen.queryByText('Earlier exports')).not.toBeInTheDocument();
    // The intro, and what the badge means, also where the only ones are kept.
    expect(screen.getByText(/The documents were not deleted in Google/)).toBeInTheDocument();
    expect(screen.getByText(STRINGS.en['deletions.earlierExports.why'])).toBeInTheDocument();
    expect(screen.queryByText('Nothing has been decided yet.')).not.toBeInTheDocument();
    expect(screen.queryByText('Keep our copy')).not.toBeInTheDocument();
  });
});

/**
 * After cutover (2026-10-05): no delete button for a kind past its cutover.
 *
 * The servers refuse such an apply (`after_cutover`), and a button refused
 * every time is one people try to make work. The owner, 2026-10-05, asked
 * *"should pressing Apply on a deletion or move that was queued before cutover
 * be refused?"*: "Refuse after cutover (Recommended)". The queue names the
 * kinds past their cutover (`afterCutover`), and the screen says why their
 * rows have no delete button.
 */
describe('after cutover', () => {
  it('offers no delete for a kind past its cutover, says why, and still offers keep', async () => {
    fetchDeletions.mockResolvedValue(
      queue({
        afterCutover: ['email'],
        confirmed: [
          deletion({ naturalKeyHash: 'h-mail', domain: 'email', evidence: 'trashed' }),
          deletion({ naturalKeyHash: 'h-cal', domain: 'calendar', collection: 'Personal' }),
        ],
      }),
    );
    renderScreen();

    // Names only the data type whose rows lost the button: Email, not Calendar.
    expect(
      await screen.findByText(STRINGS.en['queue.afterCutover'].replace('{dataTypes}', 'Email')),
    ).toBeInTheDocument();
    // The calendar is still before its cutover: its row keeps the button.
    expect(screen.getAllByText('Delete it here too')).toHaveLength(1);
    expect(screen.getAllByText('Keep our copy')).toHaveLength(2);
  });

  it('says nothing about it while every kind still follows the old account', async () => {
    fetchDeletions.mockResolvedValue(
      queue({ afterCutover: [], confirmed: [deletion({ naturalKeyHash: 'h-mail', evidence: 'trashed' })] }),
    );
    renderScreen();

    expect(await screen.findByText('Delete it here too')).toBeInTheDocument();
    expect(screen.queryByText(/You have switched over for/)).not.toBeInTheDocument();
  });

  it('says nothing when the data types past their cutover have no row that would have offered it', async () => {
    // Past its cutover, but its only waiting row is inferred: it had no button to lose.
    fetchDeletions.mockResolvedValue(
      queue({
        afterCutover: [...DISCOVERY_DOMAINS],
        confirmed: [deletion({ naturalKeyHash: 'h-mail', evidence: 'inferred' })],
      }),
    );
    renderScreen();

    expect(await screen.findByText('Keep our copy')).toBeInTheDocument();
    expect(screen.queryByText(/You have switched over for/)).not.toBeInTheDocument();
  });
});

/**
 * THE SAFE ANSWER IS CHEAP, AND THE ROWS COME FIRST (workplan 0189 T14,
 * finding F17).
 *
 * On a phone this page opened with the red-edged press for the automatic
 * removal, about 120 words in amber and the red-edged *Delete all of these
 * here too*, all before the first row. There was no *keep all*, and that
 * keeping is usually the right answer stood in a closed fold at the foot.
 * People delete mail every day during a move of weeks, so this list grows,
 * and the cheapest way to empty it was the only act in the product that
 * deletes. Nobody meant that. Effort steers anyway.
 *
 * What this holds: the rows stand before every press that deletes and before
 * the long text. Keeping every copy is one press, which never calls a delete.
 * The page says that doing nothing is safe. And what a delete does is a fold
 * beside the press for all rows, which the first press on a delete opens.
 */
describe('the safe answer is cheap, and the rows come first (0189 T14, F17)', () => {
  const EN = STRINGS.en;
  const three = () =>
    queue({
      confirmed: [
        deletion({ naturalKeyHash: 'h-a', displayName: 'Invoice March' }),
        deletion({ naturalKeyHash: 'h-b', displayName: 'Invoice April' }),
        deletion({ naturalKeyHash: 'h-c', displayName: 'A guess', evidence: 'inferred', absentPasses: 3 }),
      ],
    });
  /** Whether `first` stands before `second` on the page. */
  const before = (first: Element, second: Element): boolean =>
    Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

  beforeEach(() => {
    keepDeletion.mockResolvedValue(decisionEffectFields(QUEUE_EFFECTS.deletionKept));
    keepDeletions.mockResolvedValue(undefined);
  });

  it('says that doing nothing is safe, above the rows', async () => {
    fetchDeletions.mockResolvedValue(three());
    renderScreen();

    const safe = await screen.findByText(EN['deletions.safe']);
    expect(EN['deletions.safe']).toBe('Doing nothing is safe. The copy stays.');
    expect(before(safe, screen.getByText('Invoice March'))).toBe(true);
  });

  it('says it in Dutch', async () => {
    fetchDeletions.mockResolvedValue(three());
    renderDutch();

    expect(await screen.findByText('Niets doen is veilig. De kopie blijft staan.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Behoud alle kopieën (3)' })).toBeInTheDocument();
  });

  it('keeps every copy in one press, the assumed row included, and never calls a delete', async () => {
    fetchDeletions.mockResolvedValue(three());
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Keep all copies (3)' }));

    // All three by their keys, in one call since 0164 T6: what is sent is
    // `many-left-with-one-press.unit.test.tsx`'s.
    await waitFor(() => expect(keepDeletions).toHaveBeenCalledTimes(1));
    expect(keepDeletions).toHaveBeenCalledWith('acme-mail', ['h-a', 'h-b', 'h-c'], expect.any(Function));
    expect(keepDeletion).not.toHaveBeenCalled();
    expect(applyDeletion).not.toHaveBeenCalled();
  });

  it('is the first press of the list: before every row, and so before every delete', async () => {
    fetchDeletions.mockResolvedValue(three());
    renderScreen();

    const keepAll = await screen.findByRole('button', { name: 'Keep all copies (3)' });
    const buttons = screen.getAllByRole('button');
    const deletes = buttons.filter((b) => /Delete/.test(b.textContent ?? ''));
    expect(deletes.length).toBeGreaterThan(0);
    for (const press of deletes) expect(before(keepAll, press)).toBe(true);
    expect(before(keepAll, screen.getByText('Invoice March'))).toBe(true);
  });

  it('offers no Keep all where one row waits: its own button says it', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [deletion({ naturalKeyHash: 'h-one' })] }));
    renderScreen();

    expect(await screen.findByText('Keep our copy')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Keep all copies/ })).toBeNull();
  });

  it('draws the rows before the press for all rows, before the long text and before the automatic removal', async () => {
    fetchDeletions.mockResolvedValue(three());
    renderScreen();

    const lastRow = await screen.findByText('A guess');
    expect(before(lastRow, screen.getByRole('button', { name: EN['deletions.all'] }))).toBe(true);
    expect(before(lastRow, screen.getByText(DELETE_BY_HAND_WARNING))).toBe(true);
    expect(before(lastRow, await screen.findByText(EN['autoApply.off']))).toBe(true);
  });

  it('folds what a delete does, closed, and the first press on a delete opens it', async () => {
    fetchDeletions.mockResolvedValue(three());
    renderScreen();

    const fold = (await screen.findByText(DELETE_BY_HAND_WARNING)).closest('details')!;
    expect(fold).not.toBeNull();
    expect(fold.querySelector('summary')?.textContent).toBe(EN['deletions.whatADeleteDoes']);
    expect(fold).not.toHaveAttribute('open');

    // The first press on a row's delete arms it, as before, and opens the fold.
    fireEvent.click(screen.getAllByText('Delete it here too')[0]!);
    expect(screen.getByRole('button', { name: 'Confirm delete' })).toBeInTheDocument();
    expect(fold).toHaveAttribute('open');
    expect(applyDeletion).not.toHaveBeenCalled();
  });

  it('opens it too at the press for all rows', async () => {
    fetchDeletions.mockResolvedValue(three());
    renderScreen();

    const fold = (await screen.findByText(DELETE_BY_HAND_WARNING)).closest('details')!;
    expect(fold).not.toHaveAttribute('open');
    fireEvent.click(screen.getByRole('button', { name: EN['deletions.all'] }));
    expect(fold).toHaveAttribute('open');
    expect(applyDeletion).not.toHaveBeenCalled();
  });

  it('leaves it closed for a press that keeps', async () => {
    fetchDeletions.mockResolvedValue(three());
    renderScreen();

    const fold = (await screen.findByText(DELETE_BY_HAND_WARNING)).closest('details')!;
    fireEvent.click(screen.getAllByText('Keep our copy')[0]!);
    await waitFor(() => expect(keepDeletion).toHaveBeenCalledTimes(1));
    expect(fold).not.toHaveAttribute('open');
  });
});

/**
 * A ROW'S ANSWER IS SAID, AND FOCUS STAYS IN THE LIST (workplan 0189 T17,
 * finding F35). The shared part is held in `queues/primitives.unit.test.tsx`.
 * Here: that this page's rows are wired to it. Which item a row's buttons are
 * of, which answers take a row off the list, and that a queued removal moves
 * focus on only once it is done.
 */
describe('a row’s answer is said, and focus stays in the list (0189 T17, F35)', () => {
  const TWO = [
    deletion({ naturalKeyHash: 'h1', displayName: 'Factuur maart' }),
    deletion({ naturalKeyHash: 'h2', displayName: 'Factuur april' }),
  ];
  const KEPT = 'Choice recorded. The copy stays in the new account.';
  const buttonsOf = (item: string) => screen.findByRole('group', { name: item });

  it('names each row’s buttons after its item, and a folder where the item has no name', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: [TWO[0]!, deletion({ naturalKeyHash: 'h9', collection: 'Archief/2019' })] }));
    renderScreen();

    expect(within(await buttonsOf('Factuur maart')).getByRole('button', { name: 'Keep our copy' })).toBeInTheDocument();
    expect(within(await buttonsOf('Archief/2019')).getByRole('button', { name: 'Keep our copy' })).toBeInTheDocument();
  });

  it('after a keep, says what it did in the row’s own line and moves focus to the next row’s buttons', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: TWO }));
    let land: (answer: unknown) => void = () => undefined;
    keepDeletion.mockReturnValue(new Promise((resolve) => (land = resolve)));
    renderScreen();

    const keep = within(await buttonsOf('Factuur maart')).getByRole('button', { name: 'Keep our copy' });
    keep.focus();
    fireEvent.click(keep);
    // Working: in focus, and the row's line is a status line, still empty.
    await waitFor(() => expect(keep).toHaveAttribute('aria-disabled', 'true'));
    expect(keep).toHaveFocus();
    const line = screen.getByRole('status');
    expect(line).toBeEmptyDOMElement();

    // From the answer on, the list is read without the row that was kept.
    fetchDeletions.mockResolvedValue(queue({ confirmed: [TWO[1]!], acknowledged: [{ ...TWO[0]!, decided: 'kept' }] }));
    await act(async () => land({ status: 'ok', action: 'keep', naturalKeyHash: 'h1', effect: KEPT }));
    expect(line).toHaveTextContent(KEPT);
    const next = await buttonsOf('Factuur april');
    await waitFor(() => expect(next).toHaveFocus());
    // And focus is still there once the list was read again and the row went down the page.
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Factuur maart' })).toBeNull());
    expect(next).toHaveFocus();
  });

  it('a refused keep takes focus itself: the row stays, and has no button left', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: TWO }));
    keepDeletion.mockRejectedValue(
      new DecisionRefusedError({ error: 'deletion_not_found', message: 'No confirmed, open disappearance under that natural key.' }, 404),
    );
    renderScreen();

    fireEvent.click(within(await buttonsOf('Factuur maart')).getByRole('button', { name: 'Keep our copy' }));
    const line = await screen.findByRole('status');
    await waitFor(() => expect(line).toHaveTextContent('No confirmed, open disappearance under that natural key.'));
    expect(line).toHaveFocus();
  });

  it('a queued removal takes focus as it says so, and moves it on once the item is deleted', async () => {
    fetchDeletions.mockResolvedValue(queue({ confirmed: TWO }));
    applyDeletion.mockResolvedValue({ mode: 'queued', receipt: { state: 'queued', requestedAt: '2026-08-01T12:00:00Z' } });
    let finish: (receipt: unknown) => void = () => undefined;
    fetchApplyReceipt.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderScreen();

    const row = await buttonsOf('Factuur maart');
    fireEvent.click(within(row).getByRole('button', { name: 'Delete it here too' }));
    fireEvent.click(within(row).getByRole('button', { name: 'Confirm delete' }));

    const line = await screen.findByRole('status');
    await waitFor(() => expect(line).toHaveTextContent(/Removal requested/));
    expect(line).toHaveFocus();

    await act(async () =>
      finish({ state: 'applied', requestedAt: '2026-08-01T12:00:00Z', finishedAt: '2026-08-01T12:00:06Z', kind: 'binned' }),
    );
    await waitFor(() => expect(line).toHaveTextContent(/It is in the new account’s bin/));
    await waitFor(async () => expect(await buttonsOf('Factuur april')).toHaveFocus());
  });
});
