// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The failure queue's honesty additions (workplan 0036).
 *
 * T4: what retry actually costs is SAID at the control — the sentence
 * tracks domain-sync.ts's own cursor comment (an operator retry clears the
 * mapping's cursors, forcing the full re-list that makes the item reachable
 * again), so the UI and the engine cannot disagree.
 * T2: accepted items genuinely leave the ledger's failed set — the screen
 * states the asymmetry instead of leaving "why is there no decided section
 * here?" unexplained.
 * T3: each mapping section links to the hub, where the pass that failed can
 * be read (RunsPanel).
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FAILURE_GUIDANCE, decisionEffectFields, failureEffect, failureGroupEffect, type FailuresResponse } from '@openmig/shared';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';

const { fetchFailuresMock, retryFailureMock, acceptFailureMock, acceptFailuresMock, decideFailureGroupMock } = vi.hoisted(() => ({
  fetchFailuresMock: vi.fn(),
  retryFailureMock: vi.fn(),
  acceptFailureMock: vi.fn(),
  acceptFailuresMock: vi.fn(),
  decideFailureGroupMock: vi.fn(),
}));

vi.mock('../services/operating-service', () => ({
  fetchFailures: fetchFailuresMock,
  retryFailure: retryFailureMock,
  acceptFailure: acceptFailureMock,
  acceptFailures: acceptFailuresMock,
  // The group press (2026-09-12). Listed here because the panel imports from
  // this same module, and a mock factory that omits an export hands the
  // component `undefined` — which reads as a render crash rather than as a
  // missing mock.
  decideFailureGroup: decideFailureGroupMock,
  DecisionRefusedError: class extends Error {},
}));

import Failures from './Failures.tsx';

const FAILURE = {
  naturalKeyHash: 'h-1',
  domain: 'email' as const,
  collection: 'INBOX/Archive',
  lastError: 'IMAP APPEND failed: 507 over quota',
  attempts: 5,
  needsDecision: true,
};

const GUIDANCE = {
  retry: 'Try the copy again on the next pass.',
  accept: 'Migrate without it.',
  doNothing: 'It stays here and blocks finishing.',
};

function queue(over: Partial<FailuresResponse['x']> = {}): FailuresResponse {
  return {
    'acme-mail': {
      migrationStatus: 'active',
      needsDecision: [FAILURE],
      retrying: [],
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
        <Failures />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('what retry costs (0036 T4)', () => {
  it('says the next pass re-lists and takes longer, before the button is pressed', async () => {
    fetchFailuresMock.mockResolvedValue(queue());
    renderScreen();

    expect(
      await screen.findByText(/re-lists everything to reach this item again/),
    ).toBeInTheDocument();
    // And the button itself carries the sentence for hover/AT.
    expect(screen.getByRole('button', { name: 'Try again' }).getAttribute('title')).toContain(
      're-lists everything',
    );
  });

  it('shows no cost sentence when nothing is waiting', async () => {
    fetchFailuresMock.mockResolvedValue(queue({ needsDecision: [] }));
    renderScreen();

    await screen.findByText('acme-mail');
    expect(screen.queryByText(/re-lists everything/)).not.toBeInTheDocument();
  });
});

describe('the aftermath asymmetry is stated (0036 T2)', () => {
  it('says why this queue has no "Already decided" section', async () => {
    fetchFailuresMock.mockResolvedValue(queue());
    renderScreen();

    // Named by the button a person presses, which says "Migrate without it".
    expect(
      await screen.findByText(/When you choose Migrate without it, the item leaves this list/),
    ).toBeInTheDocument();
  });
});

/**
 * A list holds its items, and only its items (the UX sweep, 2026-10-17: axe
 * 'list', serious). The cost sentence and the button for every row sat INSIDE
 * the section's <ul>, flush against its border. Neither is inside it: the
 * sentence stands above the list, and the button under it (0189 T14).
 */
describe('the hint and the button for every row stand outside the list', () => {
  const SECOND = { ...FAILURE, naturalKeyHash: 'h-2', collection: 'INBOX/Sent' };

  it('puts neither inside the <ul>', async () => {
    fetchFailuresMock.mockResolvedValue(queue({ needsDecision: [FAILURE, SECOND] }));
    renderScreen();

    const hint = await screen.findByText(/re-lists everything to reach this item again/);
    expect(hint.closest('ul')).toBeNull();
    const all = screen.getByRole('button', { name: 'Migrate without all of these (2)' });
    expect(all.closest('ul')).toBeNull();
    // And the list that follows them holds rows only.
    const list = screen.getByText('INBOX/Sent').closest('ul')!;
    for (const child of list.children) expect(child.tagName).toBe('LI');
  });
});

/**
 * The provider's own message stays word for word (it says whether Retry has a
 * chance), but it is framed now and set in grey: it was unlabelled red under
 * the remedy, and the remedy itself was red, so a sentence that says what to
 * do read as one more error.
 */
describe('the remedy and the technical message', () => {
  it('sets the remedy in ordinary text, and frames the provider message as technical', async () => {
    fetchFailuresMock.mockResolvedValue(
      queue({ needsDecision: [{ ...FAILURE, category: 'quota_exceeded' as const }] }),
    );
    renderScreen();

    const remedy = await screen.findByText(/reached what its provider allows/i);
    expect(remedy.className).not.toMatch(/text-red-/);
    const message = screen.getByText('IMAP APPEND failed: 507 over quota');
    const line = message.parentElement!;
    expect(line.textContent).toMatch(/^Technical message: IMAP APPEND failed: 507 over quota$/);
    expect(line.className).not.toMatch(/text-red-/);
    expect(line.className).toMatch(/\btext-gray-500\b/);
  });

  it('frames it in Dutch too', () => {
    expect(STRINGS.nl['failures.technical']).toBe('Technische melding:');
  });

  it('lets a long name wrap on a phone instead of cutting it to a letter', async () => {
    fetchFailuresMock.mockResolvedValue(queue());
    renderScreen();

    const name = await screen.findByText('INBOX/Archive');
    expect(name.className).not.toMatch(/\btruncate\b/);
    expect(name.className).toMatch(/\bbreak-words\b/);
    expect(name.parentElement!.className).toMatch(/min-w-\[12rem\]/);
  });
});


/**
 * The group press's ONE page-level property (2026-09-12).
 *
 * The panel itself is covered in `FailureGroupPanel.unit.test.tsx`. What only
 * the page can get wrong is WHICH rows it hands over: `needsDecision` and
 * `retrying` are the same `status = 'failed'` rows to the server, so a panel
 * fed the parked half alone would preview three and change four. That is the
 * shape of mistake this repo has paid for before — a digest that said four
 * pointing at a queue that showed three.
 */
describe('the group panel is given every failed row, not just the parked ones', () => {
  const RETRYING = {
    naturalKeyHash: 'h-2',
    domain: 'file' as const,
    collection: '/Documents',
    lastError: 'MKCOL 404 on the parent collection',
    attempts: 1,
    needsDecision: false,
  };

  it('counts the parked and the still-trying together', async () => {
    fetchFailuresMock.mockResolvedValue(queue({ retrying: [RETRYING, RETRYING] }));
    renderScreen();

    await screen.findByText('Decide a whole group at once');
    // 'MKCOL' is the wording of the two STILL-TRYING rows; the parked one says
    // '507 over quota'. So both halves of the number are load-bearing: the
    // total is three only if `retrying` was handed over, and the match is two
    // only if those rows are the ones being matched.
    await userEvent.type(screen.getByLabelText('Error contains'), 'MKCOL');
    expect(screen.getByText('Matches 2 of the 3 here.')).toBeInTheDocument();
    const kinds = [...screen.getByLabelText('Kind').querySelectorAll('option')].map(
      (o) => o.textContent,
    );
    // And the kinds offered come from both sections: email is parked, file is
    // still trying.
    expect(kinds).toEqual(['Any kind', 'Email', 'Files']);
  });

  it('is not offered for a single failure, where the row’s own buttons say it better', async () => {
    fetchFailuresMock.mockResolvedValue(queue());
    renderScreen();

    await screen.findByText('acme-mail');
    expect(screen.queryByText('Decide a whole group at once')).not.toBeInTheDocument();
  });
});

/**
 * THE REMEDY, ON THE ROW THAT NEEDS IT.
 *
 * A domain-level failure has said what to do, in the reader's language, since
 * workplan 0110 T3. An ITEM-level one said whatever the provider said, in
 * English, with no remedy — and the item level is the common case and the whole
 * reason this queue exists. Migration 0049 gave the row a category; this is the
 * half that puts it on the screen, from the same map the domain strip and the
 * operator's support screen already share.
 */
describe("an account a person granted keeps their names and the provider's words (ADR-0035 decision 5)", () => {
  it('says why, and still says what to do', async () => {
    // The server withheld them (`withheldFailure`): the row arrives with its
    // category and an empty text, and no name.
    const { collection: _name, ...withheld } = FAILURE;
    fetchFailuresMock.mockResolvedValue(
      queue({
        needsDecision: [{ ...withheld, lastError: '', category: 'quota_exceeded' as const }],
        textWithheld: true,
      }),
    );
    renderScreen();

    expect(await screen.findByText(/the person connected this account themselves/i)).toBeVisible();
    expect(screen.getByText(/reached what its provider allows/i)).toBeVisible();
    expect(screen.queryByText('INBOX/Archive')).toBeNull();
  });

  it('says nothing about withholding where everything is shown', async () => {
    fetchFailuresMock.mockResolvedValue(queue());
    renderScreen();

    expect(await screen.findByText('IMAP APPEND failed: 507 over quota')).toBeVisible();
    expect(screen.queryByText(/the person connected this account themselves/i)).toBeNull();
  });
});

describe('a failed item says what to do about it', () => {
  it('shows the remedy for its category, above the provider prose', async () => {
    fetchFailuresMock.mockResolvedValue(
      queue({ needsDecision: [{ ...FAILURE, category: 'quota_exceeded' as const }] }),
    );
    renderScreen();

    // The remedy the customer can act on…
    expect(await screen.findByText(/reached what its provider allows/i)).toBeVisible();
    // …and the provider's own words, still there and still verbatim: the
    // category is coarse, this is what says whether Retry has a chance.
    expect(screen.getByText('IMAP APPEND failed: 507 over quota')).toBeVisible();
  });

  it('tells a source refusal from a target one, which is the point of the column', async () => {
    // The two remedies point at DIFFERENT accounts. Getting this wrong sends
    // somebody to audit a destination that was never sent the file — the live
    // defect migration 0048 was written about, one level up.
    fetchFailuresMock.mockResolvedValue(
      queue({
        needsDecision: [
          { ...FAILURE, naturalKeyHash: 'h-src', category: 'source_refused' as const },
        ],
      }),
    );
    renderScreen();

    await screen.findByText('acme-mail');
    // Names the SOURCE and says explicitly that the destination is not where
    // to look — the sentence that exists because the wrong one sent people to
    // the wrong account.
    expect(screen.getByText(/would not hand this over/i)).toBeVisible();
    expect(screen.getByText(/nothing to check there/i)).toBeVisible();
  });

  it('shows the prose alone when the row has no category', async () => {
    // Every row written before migration 0049, and any the classifier could not
    // reach. The screen behaves exactly as it did rather than inventing one.
    fetchFailuresMock.mockResolvedValue(queue());
    renderScreen();

    expect(await screen.findByText('IMAP APPEND failed: 507 over quota')).toBeVisible();
    expect(screen.queryByText(/reached what its provider allows/i)).not.toBeInTheDocument();
  });
});

/**
 * The queue whose whole purpose is being acted on could not say what it was
 * asking about.
 *
 * The owner, 2026-09-13: two contacts refused five times each, and this screen
 * identified them by a hash. Four days later, handed the UIDs instead: *"I can
 * not find these contacts, or atleast i do no know how."*
 */
describe('a failure says whose card it is', () => {
  const NAMED = {
    naturalKeyHash: 'h-card',
    domain: 'contact' as const,
    collection: 'Contacts',
    displayName: 'Jan Jansen',
    lastError: 'PUT failed with status 500: TypeError',
    attempts: 5,
    needsDecision: true,
  };

  it('leads with the name when the row has one', async () => {
    fetchFailuresMock.mockResolvedValue(queue({ needsDecision: [NAMED] }));
    renderScreen();

    expect(await screen.findByText('Jan Jansen')).toBeInTheDocument();
  });

  it('keeps the collection beside it, so the row is no taller', async () => {
    // Both on one line: the name says which item, the folder says where. A
    // second line per row is what the owner asked us to compress out of this
    // product the same afternoon.
    fetchFailuresMock.mockResolvedValue(queue({ needsDecision: [NAMED] }));
    renderScreen();

    const name = await screen.findByText('Jan Jansen');
    expect(name).toHaveTextContent('Contacts');
  });

  it('falls back to the collection alone for a row with no name', async () => {
    // A file, a mail message, and every row written before names were
    // recorded. Exactly what this screen showed before.
    fetchFailuresMock.mockResolvedValue(queue());
    renderScreen();

    expect(await screen.findByText('INBOX/Archive')).toBeInTheDocument();
  });
});

/**
 * *What this means and what you can do* showed the operator's guidance from
 * the API, word for word: `POST /mappings/{mappingId}/failures/…/retry` and
 * *"needsDecision"*, in English, under a Dutch heading (the UX sweep,
 * 2026-10-17). The owner chose words for the person reading it (2026-10-18),
 * kept beside the operator's in `@openmig/shared`; the API still serves its
 * own, as the fixture here does.
 */
describe('what this means and what you can do', () => {
  const API_WORDS = /POST |\/mappings\/|naturalKeyHash|needsDecision|"retrying"/;
  const served = () => queue({ howToResolve: FAILURE_GUIDANCE });

  afterEach(() => {
    window.localStorage.removeItem('ownpace.locale');
  });

  it('tells a Dutch reader what each button does, in Dutch', async () => {
    fetchFailuresMock.mockResolvedValue(served());
    window.localStorage.setItem('ownpace.locale', 'nl');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <Failures />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    const fold = (await screen.findByText('Wat dit betekent en wat u kunt doen')).closest('details')!;
    const text = fold.textContent ?? '';
    expect(text).toContain(
      'Probeer opnieuw: de volgende ronde probeert dit item opnieuw. Gebruik dit als de oorzaak is opgelost.',
    );
    expect(text).toContain(
      'Migreer zonder dit item: de migratie gaat verder zonder dit item, en het telt niet meer als mislukt. Dit kunt u niet terugdraaien.',
    );
    expect(text).toContain(
      'Wordt nog geprobeerd: deze worden elke ronde vanzelf opnieuw geprobeerd. U hoeft niets te doen.',
    );
    expect(text).not.toMatch(API_WORDS);
  });

  it('tells an English reader the same, and never the API’s paths', async () => {
    fetchFailuresMock.mockResolvedValue(served());
    renderScreen();

    const fold = (await screen.findByText('What this means and what you can do')).closest('details')!;
    const text = fold.textContent ?? '';
    expect(text).toContain('Try again: the next pass tries this item again. Use it once the cause is fixed.');
    expect(text).toContain(
      'Migrate without it: the migration goes on without this item, and it no longer counts as failed. This cannot be undone.',
    );
    expect(text).toContain('Still trying: these are tried again by themselves on every pass. You need not do anything.');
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

  function renderDutch() {
    window.localStorage.setItem('ownpace.locale', 'nl');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <Failures />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
  }

  afterEach(() => {
    window.localStorage.removeItem('ownpace.locale');
  });

  it('says a retry in Dutch', async () => {
    fetchFailuresMock.mockResolvedValue(queue());
    const said = decisionEffectFields(failureEffect('retry'));
    retryFailureMock.mockResolvedValue({ status: 'ok', action: 'retry', naturalKeyHash: FAILURE.naturalKeyHash, ...said });
    renderDutch();

    await userEvent.click(await screen.findByRole('button', { name: nl['failures.retry'] }));
    expect(retryFailureMock).toHaveBeenCalledWith('acme-mail', FAILURE.naturalKeyHash);
    expect(await screen.findByText(said.effectNl)).not.toHaveAttribute('lang');
    expect(screen.queryByText(said.effect)).not.toBeInTheDocument();
  });

  it('says a migration without the item in Dutch', async () => {
    fetchFailuresMock.mockResolvedValue(queue());
    const said = decisionEffectFields(failureEffect('accept'));
    acceptFailureMock.mockResolvedValue({ status: 'ok', action: 'accept', naturalKeyHash: FAILURE.naturalKeyHash, ...said });
    renderDutch();

    await userEvent.click(await screen.findByRole('button', { name: nl['failures.accept'] }));
    expect(await screen.findByText(said.effectNl)).not.toHaveAttribute('lang');
  });
});

/**
 * THE ANSWER FOR ALL ROWS IS UNDER THEM, AND TAKES TWO PRESSES (workplan 0189
 * T14, finding F17).
 *
 * *Migrate without all of these (3)* stood above the rows and was final in
 * one press, and *"This cannot be undone"* was in a closed fold at the foot.
 * So the page offered the answer that ends the matter before it had shown
 * what the matter was. It now stands under the rows, says beside it that it
 * cannot be undone, and asks a second press. One row's own *Migrate without
 * it* is one press, as it was: it destroys nothing, and the two red presses
 * stay for what deletes.
 */
describe('the answer for all rows is under them, and takes two presses (0189 T14, F17)', () => {
  const en = STRINGS.en;
  const three = () =>
    queue({
      needsDecision: [
        { ...FAILURE, displayName: 'Invoice March' },
        { ...FAILURE, naturalKeyHash: 'h-2', displayName: 'Invoice April' },
        { ...FAILURE, naturalKeyHash: 'h-3', displayName: 'Invoice May' },
      ],
    });
  const before = (first: Element, second: Element): boolean =>
    Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
  const all = () => screen.getByRole('button', { name: 'Migrate without all of these (3)' });

  beforeEach(() => {
    acceptFailureMock.mockResolvedValue({ status: 'ok', action: 'accept', ...decisionEffectFields(failureEffect('accept')) });
    acceptFailuresMock.mockResolvedValue(undefined);
  });

  it('stands under the last row, and says beside it that it cannot be undone', async () => {
    fetchFailuresMock.mockResolvedValue(three());
    renderScreen();

    const lastRow = await screen.findByText('Invoice May');
    expect(before(lastRow, all())).toBe(true);
    const final = screen.getByText(en['failures.acceptAll.final']);
    expect(en['failures.acceptAll.final']).toBe('This cannot be undone.');
    expect(before(lastRow, final)).toBe(true);
    // Not folded: it is read without a press.
    expect(final.closest('details')).toBeNull();
  });

  it('asks nothing of the server at the first press, and names what the second one does', async () => {
    fetchFailuresMock.mockResolvedValue(three());
    renderScreen();
    await screen.findByText('Invoice May');

    await userEvent.click(all());

    expect(acceptFailureMock).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Confirm for all 3' })).toBeInTheDocument();
  });

  it('answers for every row at the second press', async () => {
    fetchFailuresMock.mockResolvedValue(three());
    renderScreen();
    await screen.findByText('Invoice May');

    await userEvent.click(all());
    await userEvent.click(screen.getByRole('button', { name: 'Confirm for all 3' }));

    // In one request, however many they are (workplan 0164 T6).
    expect(acceptFailureMock).not.toHaveBeenCalled();
    expect(acceptFailuresMock).toHaveBeenCalledTimes(1);
    expect(acceptFailuresMock).toHaveBeenCalledWith('acme-mail', ['h-1', 'h-2', 'h-3'], expect.any(Function));
  });

  it('says of each row what became of it, and reads the list again once', async () => {
    fetchFailuresMock.mockResolvedValue(three());
    acceptFailuresMock.mockImplementation(async (_mapping: string, hashes: readonly string[], accepted: (piece: readonly string[], answer: object) => void) =>
      accepted(hashes, { status: 'ok', action: 'accept', matched: 3, ...decisionEffectFields(failureGroupEffect('accept', 3)) }),
    );
    renderScreen();
    await screen.findByText('Invoice May');
    const readBefore = fetchFailuresMock.mock.calls.length;

    await userEvent.click(all());
    await userEvent.click(screen.getByRole('button', { name: 'Confirm for all 3' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: /^Migrate without all of these \(/ })).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: en['failures.accept'] })).not.toBeInTheDocument();
    expect(screen.queryByText(en['failures.acceptAll.final'])).not.toBeInTheDocument();
    await waitFor(() => expect(fetchFailuresMock.mock.calls.length).toBe(readBefore + 1));
  });

  it('that stops on its way says so once, and gives the rest their buttons back', async () => {
    fetchFailuresMock.mockResolvedValue(three());
    acceptFailuresMock.mockImplementation(async (_mapping: string, _hashes: readonly string[], accepted: (piece: readonly string[], answer: object) => void) => {
      accepted(['h-1'], { status: 'ok', action: 'accept', matched: 1, ...decisionEffectFields(failureGroupEffect('accept', 1)) });
      throw new Error('Network Error');
    });
    renderScreen();
    await screen.findByText('Invoice May');

    await userEvent.click(all());
    await userEvent.click(screen.getByRole('button', { name: 'Confirm for all 3' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Recorded for 1 of 3. Then it stopped. Press again for the rest.');
    // The press is for the two that are left, and asks a second time again.
    expect(screen.getByRole('button', { name: 'Migrate without all of these (2)' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: en['failures.accept'] })).toHaveLength(2);
  });

  it('keeps one press for one row', async () => {
    fetchFailuresMock.mockResolvedValue(three());
    renderScreen();
    await screen.findByText('Invoice May');

    await userEvent.click(screen.getAllByRole('button', { name: en['failures.accept'] })[0]!);

    expect(acceptFailureMock).toHaveBeenCalledTimes(1);
    expect(acceptFailureMock).toHaveBeenCalledWith('acme-mail', 'h-1');
  });

  it('says under each row that it is still in the old account', async () => {
    fetchFailuresMock.mockResolvedValue(three());
    renderScreen();
    await screen.findByText('Invoice May');

    expect(en['failures.stillThere']).toBe('It is still in your old account.');
    expect(screen.getAllByText(en['failures.stillThere'])).toHaveLength(3);
    for (const line of screen.getAllByText(en['failures.stillThere'])) expect(line.closest('li')).not.toBeNull();
  });

  it('says both in Dutch', async () => {
    fetchFailuresMock.mockResolvedValue(three());
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter>
            <Failures />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
    await screen.findByText('Invoice May');

    expect(screen.getAllByText('Staat nog in uw oude account.')).toHaveLength(3);
    expect(screen.getByText('Dit kunt u niet terugdraaien.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Migreer zonder deze items (3)' }));
    expect(screen.getByRole('button', { name: 'Bevestig voor alle 3' })).toBeInTheDocument();
  });

  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  it('does not say it of a migration that is finished: its old account may be closed', async () => {
    fetchFailuresMock.mockResolvedValue({ 'acme-mail': { ...three()['acme-mail']!, migrationStatus: 'done' } });
    renderScreen();
    await screen.findByText('Invoice May');

    expect(screen.queryByText(en['failures.stillThere'])).toBeNull();
  });
});

/**
 * A ROW'S ANSWER IS SAID, AND FOCUS STAYS IN THE LIST (workplan 0189 T17,
 * finding F35). The shared part is held in `queues/primitives.unit.test.tsx`.
 * Here: that this page's rows are wired to it.
 */
describe('a row’s answer is said, and focus stays in the list (0189 T17, F35)', () => {
  const NAMED = { ...FAILURE, naturalKeyHash: 'h-2', displayName: 'Enquête zomerfeest' };

  it('names a row’s buttons after its item: its name, or its folder for one without', async () => {
    fetchFailuresMock.mockResolvedValue(queue({ needsDecision: [FAILURE, NAMED] }));
    renderScreen();

    expect(within(await screen.findByRole('group', { name: 'INBOX/Archive' })).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Enquête zomerfeest' })).getByRole('button', { name: 'Migrate without it' })).toBeInTheDocument();
  });

  it('after *Try again*, says what it did in the row’s line and moves focus to the next row’s buttons', async () => {
    fetchFailuresMock.mockResolvedValue(queue({ needsDecision: [FAILURE, NAMED] }));
    const said = decisionEffectFields(failureEffect('retry'));
    // The list is read again after the answer, and that read takes its time, as a door's does.
    let reread: (list: FailuresResponse) => void = () => undefined;
    retryFailureMock.mockImplementation(async () => {
      fetchFailuresMock.mockReturnValue(new Promise((resolve) => (reread = resolve)));
      return { status: 'ok', action: 'retry', naturalKeyHash: FAILURE.naturalKeyHash, ...said };
    });
    renderScreen();

    await userEvent.click(within(await screen.findByRole('group', { name: 'INBOX/Archive' })).getByRole('button', { name: 'Try again' }));
    const line = await screen.findByRole('status');
    await waitFor(() => expect(line).toHaveTextContent(said.effect));
    const next = screen.getByRole('group', { name: 'Enquête zomerfeest' });
    await waitFor(() => expect(next).toHaveFocus());
    // Read again, the row is among those tried again, and focus is where it was.
    reread(queue({ needsDecision: [NAMED], retrying: [{ ...FAILURE, needsDecision: false }] }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'INBOX/Archive' })).toBeNull());
    expect(next).toHaveFocus();
  });
});
