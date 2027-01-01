// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The Verify screen on the start + poll pair (workplan 0017 T5).
 *
 * The behaviours worth pinning are the ones a passing typecheck cannot see:
 * nothing fires on mount (the scan is behind the button — the UI-smoke e2e
 * proves it for the built artefact, this proves it for the component), the
 * poll LOOP stops on every terminal state rather than spinning forever, and
 * `failed` renders as "not a result" with the reason — never as a clean page.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MemoryRouter, Route, Routes } from 'react-router';
const { editionFlag } = vi.hoisted(() => ({ editionFlag: { selfhost: false } }));
vi.mock('../services/edition', () => ({
  isSelfHost: () => editionFlag.selfhost,
}));

import Verify from './Verify.tsx';
import { LocaleProvider } from '../i18n/index.tsx';
import * as service from '../services/operating-service.ts';
import type { VerificationResult } from '@openmig/shared';
import { A_TEST_IS_NOT_SWITCHED_OVER, VERIFICATION_DOMAINS } from '@openmig/shared';
import { STRINGS } from '../i18n/strings.ts';
import { issueSentence } from '../i18n/verdict-words.ts';

vi.mock('../services/operating-service', () => ({
  startVerification: vi.fn(),
  fetchVerifyReport: vi.fn(),
}));

const started = vi.mocked(service.startVerification);
const fetched = vi.mocked(service.fetchVerifyReport);

// Each domain carries its OWN dataType, because that is what the screen looks
// its label up by. The fixture used to be one shared object with no dataType at
// all, spread across four hand-written keys — which is how the report gaining a
// fifth domain went unnoticed here: nothing named the domains, so nothing could
// be missing.
const domainFor = (dataType: string) =>
  ({
    dataType,
    status: 'PASS',
    sourceCount: 1,
    targetCount: 1,
    checksumSampled: 0,
    checksumMismatches: 0,
    totalBytesSource: 0,
    totalBytesTarget: null,
    issues: [],
  }) as never;

const RESULT: VerificationResult = {
  tenantId: 't' as never,
  mappingId: 'm' as never,
  timestamp: '2026-07-31T12:00:00Z',
  overallStatus: 'PASS',
  // Nothing in this fixture is hashed, so this is what the engine would say
  // about it. See `summariseContentEvidence`.
  contentEvidence: 'none',
  score: 1,
  ...(Object.fromEntries(
    VERIFICATION_DOMAINS.map((d) => [d, domainFor(d)]),
  ) as Record<(typeof VERIFICATION_DOMAINS)[number], never>),
  totalItemsSource: 1,
  totalItemsTarget: 1,
  totalDiscrepancies: 0,
  totalBytesTransferred: 0,
  canProceedToCutover: true,
  recommendations: [],
};

beforeEach(() => {
  editionFlag.selfhost = false;
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.removeItem('ownpace.locale');
});

describe('the Verify screen', () => {
  it('STARTS nothing on mount — but reads the stored report once (0038 T6)', async () => {
    fetched.mockResolvedValue({ state: 'never-run' });
    render(<MemoryRouter><Verify /></MemoryRouter>);
    // The behind-a-button rationale applies to the SCAN, not to the safe
    // status read: navigation must not cost a re-scan, so mount reads the
    // report endpoint once (it starts nothing) and renders what is stored.
    expect(started).not.toHaveBeenCalled();
    await waitFor(() => expect(fetched).toHaveBeenCalledTimes(1));
    // And says what pressing it costs, before it is pressed.
    expect(screen.getByText(/takes minutes/i)).toBeInTheDocument();
  });

  it('renders a STORED done report on mount, labelled with its as-of', async () => {
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-07-31T12:00:00Z',
      finishedAt: '2026-07-31T12:03:00Z',
      report: { 'mapping-1': RESULT },
    });
    render(<MemoryRouter><Verify /></MemoryRouter>);

    // The operator who ran the minutes-long check, visited Deletions, and
    // came back used to find it GONE though both servers retain it.
    expect(await screen.findByRole('link', { name: 'mapping-1' })).toBeInTheDocument();
    expect(started).not.toHaveBeenCalled();
    expect(screen.getByText(/^Checked/)).toBeInTheDocument();
  });

  it('gives EVERY domain in the report a row, not just the four it used to list', async () => {
    // The screen's label map has been total since 0113 T5 — and the array it
    // rendered from listed four, so Tasks had a translated name and no row.
    // A domain the report measured and the operator cannot see is worse than an
    // unmeasured one: the page reads as complete.
    //
    // Asserted by NAME rather than by row count, so a fifth row appearing for
    // the wrong reason does not satisfy it.
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-07-31T12:00:00Z',
      finishedAt: '2026-07-31T12:03:00Z',
      report: { 'mapping-1': RESULT },
    });
    render(<MemoryRouter><Verify /></MemoryRouter>);
    await screen.findByRole('link', { name: 'mapping-1' });

    for (const label of ['Email', 'Calendar', 'Contacts', 'Files', 'Tasks']) {
      expect(
        screen.getByRole('cell', { name: label }),
        `the report carries ${VERIFICATION_DOMAINS.length} domains and the screen has no ${label} row`,
      ).toBeInTheDocument();
    }
  });

  it('says the gate opened on COUNTS when nothing could be compared', async () => {
    // The owner's decision of 2026-09-21, on the screen. A run that hashed
    // nothing reads PASS, score 1, ready to switch — and
    // `determineVerificationStatus` never sees the `CHECKSUM_UNAVAILABLE_*`
    // issue that would say why, because it is handed percentages and counts.
    // Since the owner's D2 of 2026-09-24 (workplan 0149 T4) that is only a
    // target with no way to hash, JMAP contacts; one that can hash and
    // answered nothing fails. This fixture is still that first, valid state.
    //
    // So the person about to delete their Google account sees a page that is
    // indistinguishable from one where every sampled item matched. This is the
    // line that makes it distinguishable, and it belongs in the SENTENCE they
    // act on, not only in the word beside the score.
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-07-31T12:00:00Z',
      finishedAt: '2026-07-31T12:03:00Z',
      report: { 'mapping-1': { ...RESULT, contentEvidence: 'none' } },
    });
    render(<MemoryRouter><Verify /></MemoryRouter>);
    await screen.findByRole('link', { name: 'mapping-1' });

    expect(screen.getByText('counts only')).toBeInTheDocument();
    // Beside the verdict, not instead of it: both facts, together.
    expect(screen.getByText(/ready to switch/i)).toBeInTheDocument();
    expect(screen.getByText(/No content was compared/)).toBeInTheDocument();
  });

  it('does not say it when the content really was compared', async () => {
    // The control. Without it, the sentence above could be unconditional and
    // every report would carry a caveat it had earned the right not to.
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-07-31T12:00:00Z',
      finishedAt: '2026-07-31T12:03:00Z',
      report: { 'mapping-1': { ...RESULT, contentEvidence: 'checked' } },
    });
    render(<MemoryRouter><Verify /></MemoryRouter>);
    await screen.findByRole('link', { name: 'mapping-1' });

    expect(screen.getByText('content checked')).toBeInTheDocument();
    expect(screen.queryByText(/No content was compared/)).not.toBeInTheDocument();
  });

  it('starts on click, polls to done, renders the report, and STOPS polling', async () => {
    vi.useFakeTimers();
    started.mockResolvedValue({
      started: true,
      report: { state: 'running', startedAt: '2026-07-31T12:00:00Z' },
    });
    fetched
      .mockResolvedValueOnce({ state: 'running', startedAt: '2026-07-31T12:00:00Z' })
      .mockResolvedValue({
        state: 'done',
        startedAt: '2026-07-31T12:00:00Z',
        finishedAt: '2026-07-31T12:03:00Z',
        report: { 'mapping-1': RESULT },
      });

    render(<MemoryRouter><Verify /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /run the check/i }));
    // Let the start promise settle and arm the interval, then run it once.
    await act(async () => {});
    expect(started).toHaveBeenCalledTimes(1);

    // First (immediate) poll says running; the interval's next says done.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    expect(screen.getByRole('link', { name: 'mapping-1' }).getAttribute('href')).toBe(
      '/mappings/mapping-1',
    );
    // The report says WHEN it was generated (0036 T1) — finishedAt was
    // served all along and discarded; a stale report read as current.
    expect(screen.getByText(/^Checked/)).toBeInTheDocument();

    // The loop is DEAD after a terminal state: minutes later, no more reads.
    const callsAtDone = fetched.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(fetched.mock.calls.length).toBe(callsAtDone);
  });

  it('renders failed as NOT-a-result, with the reason, and stops polling', async () => {
    vi.useFakeTimers();
    started.mockResolvedValue({
      started: true,
      report: { state: 'running', startedAt: '2026-07-31T12:00:00Z' },
    });
    fetched.mockResolvedValue({
      state: 'failed',
      startedAt: '2026-07-31T12:00:00Z',
      error: 'the scan fell over',
    });

    render(<MemoryRouter><Verify /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /run the check/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(screen.getByText(/the scan fell over/)).toBeInTheDocument();
    // The sentence that stops a red box being misread as a verdict.
    expect(screen.getByText(/not a result/i)).toBeInTheDocument();

    const callsAtFailure = fetched.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(fetched.mock.calls.length).toBe(callsAtFailure);
  });

  it('a run that is gone is said out loud, not polled against forever', async () => {
    vi.useFakeTimers();
    started.mockResolvedValue({
      started: true,
      report: { state: 'running', startedAt: '2026-07-31T12:00:00Z' },
    });
    // The appliance restarted and honestly forgot the run (its report lives in
    // memory — the contract documents this instead of hiding it), or managed's
    // was killed: one sentence, true of both.
    fetched.mockResolvedValue({ state: 'never-run' });

    render(<MemoryRouter><Verify /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /run the check/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(screen.getByText(/the check was cut off before it was done\. run it again\./i)).toBeInTheDocument();
  });

  it('a missed poll keeps polling — the run state is authoritative, not the network', async () => {
    vi.useFakeTimers();
    started.mockResolvedValue({
      started: true,
      report: { state: 'running', startedAt: '2026-07-31T12:00:00Z' },
    });
    fetched
      .mockRejectedValueOnce(new Error('laptop lid closed'))
      .mockResolvedValue({
        state: 'done',
        startedAt: '2026-07-31T12:00:00Z',
        finishedAt: '2026-07-31T12:03:00Z',
        report: { 'mapping-1': RESULT },
      });

    render(<MemoryRouter><Verify /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /run the check/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });

    // The rejected first poll did not kill the loop or the run.
    expect(screen.getByRole('link', { name: 'mapping-1' }).getAttribute('href')).toBe(
      '/mappings/mapping-1',
    );
  });

  it('hands the route mappingId to BOTH service calls on the managed per-mapping route', async () => {
    // The bare renders above have no router, so `useParams` yields nothing and
    // the service sees `undefined` — the appliance's flat shape. This is the
    // managed shape: the id in the URL must reach start AND report, or the
    // screen would start one mapping's scan and poll another's.
    vi.useFakeTimers();
    started.mockResolvedValue({
      started: true,
      report: { state: 'running', startedAt: '2026-07-31T12:00:00Z' },
    });
    fetched.mockResolvedValue({
      state: 'failed',
      startedAt: '2026-07-31T12:00:00Z',
      error: 'stopped here, deliberately — one poll is enough for this test',
    });

    render(
      <MemoryRouter initialEntries={['/mappings/m-42/verify']}>
        <Routes>
          <Route path="mappings/:mappingId/verify" element={<Verify />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /run the check/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(started).toHaveBeenCalledWith('m-42');
    expect(fetched).toHaveBeenCalledWith('m-42');
  });
});

describe('the appliance-wide scope is stated (0038 T6)', () => {
  it('selfhost says the check covers every configured migration', async () => {
    editionFlag.selfhost = true;
    fetched.mockResolvedValue({ state: 'never-run' });
    render(<MemoryRouter><Verify /></MemoryRouter>);

    expect(
      await screen.findByText(/covers every configured migration/),
    ).toBeInTheDocument();
  });

  it('managed says no such thing — its check IS per-mapping', async () => {
    fetched.mockResolvedValue({ state: 'never-run' });
    render(<MemoryRouter><Verify /></MemoryRouter>);

    await screen.findByText(/takes minutes/i);
    expect(screen.queryByText(/covers every configured migration/)).not.toBeInTheDocument();
  });
});

describe('the check on a phone, and in the reader’s numbers', () => {
  const DONE = {
    state: 'done',
    startedAt: '2026-07-31T12:00:00Z',
    finishedAt: '2026-07-31T12:03:00Z',
    report: { 'mapping-1': RESULT },
  } as const;
  const COLUMNS = ['In the old account', 'In the new account', 'Missing', 'Content sample', 'Size in the new account'];

  it('names its columns by the new account, the words the old one’s column already uses', async () => {
    fetched.mockResolvedValue(DONE);
    render(<MemoryRouter><Verify /></MemoryRouter>);
    await screen.findByRole('link', { name: 'mapping-1' });

    for (const name of ['Type', 'Result', ...COLUMNS]) {
      expect(screen.getByRole('columnheader', { name })).toBeInTheDocument();
    }
    // A size the new account does not give was not compared; it is not a mismatch.
    // Each row says so, and the fold under the table says why (0145 T7 (b)).
    expect(screen.getAllByText('not measured')).toHaveLength(VERIFICATION_DOMAINS.length);
    const fold = screen.getByText('What the results mean').closest('details')!;
    expect(within(fold).getByText('The new provider gives no size, so the size was not compared.', { exact: false })).toBeInTheDocument();
  });

  it('says each count’s column beside it, for a phone, where the header row is not drawn', async () => {
    // Below 640 pixels each data type is a block of its own: no count sits
    // behind a sideways scroll nobody can see, and each says what it counts.
    fetched.mockResolvedValue(DONE);
    render(<MemoryRouter><Verify /></MemoryRouter>);
    await screen.findByRole('link', { name: 'mapping-1' });

    const row = screen.getByRole('cell', { name: 'Email' }).closest('tr')!;
    for (const label of COLUMNS) {
      const said = within(row).getByText(label);
      expect(said.closest('td'), `${label} is said inside its own cell`).not.toBeNull();
      expect(said.className, `${label} is the phone's label, gone where the header says it`).toContain('sm:hidden');
    }
  });

  it('lets a keyboard reach the table’s box, named by its migration’s heading', async () => {
    // On the appliance the screen draws one report per migration, so a box
    // named by the screen's title would be several landmarks with one name.
    fetched.mockResolvedValue(DONE);
    render(<MemoryRouter><Verify /></MemoryRouter>);
    await screen.findByRole('link', { name: 'mapping-1' });

    const region = screen.getByRole('region', { name: 'mapping-1' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(within(region).getByRole('table')).toBeInTheDocument();
  });

  it('gives each migration’s box its own name when the appliance reports several', async () => {
    editionFlag.selfhost = true;
    fetched.mockResolvedValue({ ...DONE, report: { 'mapping-1': RESULT, 'mapping-2': RESULT } });
    render(<MemoryRouter><Verify /></MemoryRouter>);
    await screen.findByRole('link', { name: 'mapping-2' });

    // Two boxes, and each is found by its own migration's name alone.
    expect(screen.getAllByRole('region')).toHaveLength(2);
    for (const id of ['mapping-1', 'mapping-2']) {
      const region = screen.getByRole('region', { name: id });
      expect(within(region).getByRole('table')).toBeInTheDocument();
    }
  });

  it('says the score in the reader’s decimals', async () => {
    fetched.mockResolvedValue(DONE);
    window.localStorage.setItem('ownpace.locale', 'nl');
    const { unmount } = render(
      <LocaleProvider>
        <MemoryRouter><Verify /></MemoryRouter>
      </LocaleProvider>,
    );
    await screen.findByRole('link', { name: 'mapping-1' });
    expect(screen.getByText('score 100,0%')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'In het nieuwe account' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Grootte in het nieuwe account' })).toBeInTheDocument();
    unmount();

    window.localStorage.setItem('ownpace.locale', 'en');
    render(
      <LocaleProvider>
        <MemoryRouter><Verify /></MemoryRouter>
      </LocaleProvider>,
    );
    await screen.findByRole('link', { name: 'mapping-1' });
    expect(screen.getByText('score 100.0%')).toBeInTheDocument();
  });
});

/**
 * WHAT THE CHECK FOUND, IN THE READER'S WORDS (the owner, 2026-10-18, on
 * finish-verify-english-findings and words-verdict-evidence-english).
 *
 * A Dutch screen read `ERROR PROPFIND on / failed with 401 Unauthorized` and
 * `NOT_VERIFIABLE` beside `Geverifieerd`. The verdicts and the severities are
 * the client's words now, the server's token kept in the title, where a
 * support thread can still quote it. The four findings the client knows by
 * their id are the client's sentences; the server's own text stays, closed,
 * under *Technical details*, with the recommendations. A finding the client
 * does not know keeps the server's text, so nothing found is ever dropped.
 */
describe('what the check found, in the reader’s words (owner, 2026-10-18)', () => {
  const issue = (id: string, severity: 'ERROR' | 'WARNING', message: string) => ({ id, severity, message });
  const UNREAD = '811 contacts item(s) were copied, but the target could not be read for this domain: PROPFIND on / failed with 401 Unauthorized.';
  const GONE = 'The folder /Ownpace does not exist in the new account any more, so none of the 40 files item(s) copied into it are there.';
  const MISSING = '1234 mail item(s) missing on target';
  const DIFFERS = '2 mail item(s) have content mismatches';
  // An id this client has no sentence for: what a finding added to the check tomorrow would be.
  const EXTRA = '1 calendar item(s) were found in a way no sentence names yet';
  const RECOMMENDATION = 'Fix all errors before proceeding to cutover';

  /** One data type of the report, as `domainFor` draws it, with what this case changes. */
  const found = (dataType: string, change: Record<string, unknown>) =>
    ({ ...(domainFor(dataType) as object), ...change }) as never;

  const FOUND: VerificationResult = {
    ...RESULT,
    overallStatus: 'FAIL',
    canProceedToCutover: false,
    contentEvidence: 'partial',
    score: 0.5,
    mail: found('mail', {
      status: 'FAIL',
      missingOnTarget: 1234,
      checksumMismatches: 2,
      issues: [issue('MISSING_mail', 'ERROR', MISSING), issue('CHECKSUM_mail', 'ERROR', DIFFERS)],
    }),
    calendar: found('calendar', { status: 'WARN', issues: [issue('NOT_NAMED_YET_calendar', 'WARNING', EXTRA)] }),
    contacts: found('contacts', {
      status: 'NOT_VERIFIABLE',
      issues: [issue('TARGET_UNREAD_contacts', 'ERROR', UNREAD)],
    }),
    files: found('files', {
      status: 'FAIL',
      missingOnTarget: 40,
      issues: [issue('TARGET_FOLDER_MISSING_files', 'ERROR', GONE)],
    }),
    tasks: found('tasks', { status: 'SKIPPED' }),
    recommendations: [RECOMMENDATION],
  };

  async function renderIn(locale: 'en' | 'nl') {
    window.localStorage.setItem('ownpace.locale', locale);
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-07-31T12:00:00Z',
      finishedAt: '2026-07-31T12:03:00Z',
      report: { 'mapping-1': FOUND },
    });
    render(
      <LocaleProvider>
        <MemoryRouter><Verify /></MemoryRouter>
      </LocaleProvider>,
    );
    await screen.findByRole('link', { name: 'mapping-1' });
  }

  /** Outside the closed fold: what somebody reads without opening anything. */
  const shown = (text: string | RegExp) =>
    screen.queryAllByText(text).filter((el) => el.closest('details') === null);

  const WORDS = {
    en: {
      verdicts: { Email: ['Did not pass', 'FAIL'], Calendar: ['Passed, with warnings', 'WARN'], Contacts: ['Could not be checked', 'NOT_VERIFIABLE'], Files: ['Did not pass', 'FAIL'], Tasks: ['Not checked', 'SKIPPED'] },
      failed: 'Did not pass',
      problem: 'Problem',
      warning: 'Warning',
      fold: 'Technical details',
      sentences: [
        'The files folder is gone from the new account, so the copies in it are missing. Restore it (on Nextcloud: Deleted files), then check again.',
        'The new provider did not answer for contacts, so it could not be checked. Look at the account on the Accounts page, then check again.',
        '1,234 email items are in the old account but not in the new one. Let another pass run, then check again.',
        '2 sampled email items differ from the original. Confirmed shows which.',
      ],
    },
    nl: {
      verdicts: { 'E-mail': ['Niet geslaagd', 'FAIL'], Agenda: ['Geslaagd, met waarschuwingen', 'WARN'], Contacten: ['Niet te verifiëren', 'NOT_VERIFIABLE'], Bestanden: ['Niet geslaagd', 'FAIL'], Taken: ['Niet geverifieerd', 'SKIPPED'] },
      failed: 'Niet geslaagd',
      problem: 'Probleem',
      warning: 'Waarschuwing',
      fold: 'Technische details',
      sentences: [
        'De map voor bestanden staat niet meer in het nieuwe account, dus de kopieën daarin ontbreken. Zet de map terug (in Nextcloud: Verwijderde bestanden) en verifieer opnieuw.',
        'De nieuwe aanbieder gaf geen antwoord voor contacten, dus dit kon niet worden geverifieerd. Bekijk het account op de pagina Accounts en verifieer daarna opnieuw.',
        '1.234 items (e-mail) staan in het oude account maar niet in het nieuwe. Laat nog een ronde lopen en verifieer daarna opnieuw.',
        '2 items (e-mail) uit de steekproef wijken af van het origineel. Bevestigd laat zien welke.',
      ],
    },
  } as const;

  it.each(['en', 'nl'] as const)('says each verdict in words, the token kept in its title, in %s', async (locale) => {
    await renderIn(locale);
    const w = WORDS[locale];
    for (const [type, [word, token]] of Object.entries(w.verdicts)) {
      const row = screen.getByRole('cell', { name: type }).closest('tr')!;
      const said = within(row).getByText(word);
      expect(said.getAttribute('title'), `${type}'s verdict keeps ${token} to quote`).toContain(token);
    }
    // The migration's own verdict, beside its score.
    const overall = shown(w.failed).find((el) => el.closest('tr') === null);
    expect(overall?.getAttribute('title')).toContain('FAIL');
    for (const token of ['PASS', 'WARN', 'FAIL', 'SKIPPED', 'NOT_VERIFIABLE', 'ERROR', 'WARNING']) {
      expect(shown(token), `${token} is said outside the fold`).toEqual([]);
    }
  });

  it.each(['en', 'nl'] as const)('says what it found in sentences of its own, the server’s text closed under the fold, in %s', async (locale) => {
    await renderIn(locale);
    const w = WORDS[locale];
    for (const sentence of w.sentences) {
      expect(shown(sentence), sentence).toHaveLength(1);
    }
    // Each finding's severity in words, its token in the title.
    expect(shown(w.problem)).toHaveLength(4);
    for (const el of shown(w.problem)) expect(el).toHaveAttribute('title', 'ERROR');
    expect(shown(w.warning)).toHaveLength(1);
    expect(shown(w.warning)[0]).toHaveAttribute('title', 'WARNING');

    // The server's words for the four it knows: only in the fold, closed.
    const fold = screen.getByText(w.fold).closest('details')!;
    expect(fold).not.toBeNull();
    expect(fold).not.toHaveAttribute('open');
    for (const text of [UNREAD, GONE, MISSING, DIFFERS, RECOMMENDATION]) {
      expect(shown(new RegExp(text.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&'))), text).toEqual([]);
      expect(within(fold).getByText(new RegExp(text.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')))).toBeInTheDocument();
    }
    // The ids, for whoever quotes them.
    expect(within(fold).getByText(/TARGET_UNREAD_contacts/)).toBeInTheDocument();
  });

  /**
   * WHAT EACH RESULT MEANS, WITHOUT A MOUSE (workplan 0145 T7 (b)). It was each
   * chip's hover text, which a phone does not show, a keyboard cannot open and
   * a screen reader may not read: the accessibility statement's known gap. Now
   * a fold under the table says it, for the results this report shows and no
   * other, and no chip's title holds a sentence any more: only a token.
   */
  it.each(['en', 'nl'] as const)('says what each result means in a fold a finger opens, no help left in a title, in %s', async (locale) => {
    await renderIn(locale);
    const s = STRINGS[locale];
    const fold = screen.getByText(s['verify.meanings']).closest('details')!;
    expect(fold, 'the meanings are a fold').not.toBeNull();
    expect(fold).not.toHaveAttribute('open');

    // Its verdicts in the screen's order, how much was compared, then the
    // size not measured: each word with its meaning.
    const capital = (word: string) => word.charAt(0).toLocaleUpperCase(locale) + word.slice(1);
    const expected = [
      [s['verify.verdict.WARN'], s['verify.help.WARN']],
      [s['verify.verdict.FAIL'], s['verify.help.FAIL']],
      [s['verify.verdict.SKIPPED'], s['verify.help.SKIPPED']],
      [s['verify.verdict.NOT_VERIFIABLE'], s['verify.help.NOT_VERIFIABLE']],
      [capital(s['verify.evidence.partial']), s['verify.evidence.help.partial']],
      [capital(s['verify.notMeasured']), s['verify.notMeasured.help']],
    ];
    const pairs = [...fold.querySelectorAll('ul > li')].map((item) => item.textContent);
    expect(pairs).toEqual(expected.map(([word, help]) => `${word}: ${help}`));
    // Not a result this report does not show.
    expect(within(fold).queryByText(s['verify.help.PASS'], { exact: false })).toBeNull();

    // Closed, it is a fold; a press on its summary opens it, as a finger's.
    const meaning = within(fold).getByText(s['verify.help.FAIL'], { exact: false });
    expect(meaning).not.toBeVisible();
    fireEvent.click(fold.querySelector(':scope > summary')!);
    expect(fold.open).toBe(true);
    expect(meaning).toBeVisible();

    // And no title on the screen says a sentence: a chip's title is the
    // server's token, to quote, and the help is the fold's.
    for (const el of document.querySelectorAll('[title]')) {
      expect(el.getAttribute('title'), `the title on ${el.textContent}`).not.toMatch(/\s/);
    }
  });

  it('keeps the server’s text for a finding it has no sentence for, and says it once with the fold open', async () => {
    await renderIn('nl');
    // Nothing found is dropped: an unknown id says what the server said.
    expect(shown(EXTRA)).toHaveLength(1);
    // Open, the fold names it by its id and severity, and does not say the
    // same text a second time (0159 §6 item 15).
    const fold = screen.getByText('Technische details').closest('details')!;
    fold.open = true;
    expect(within(fold).getByText(/WARNING NOT_NAMED_YET_calendar/)).toBeInTheDocument();
    expect(screen.queryAllByText(EXTRA, { exact: false })).toHaveLength(1);
  });

  it('knows only ids the check really writes', () => {
    // The four sentences answer to ids `runVerification` builds. Renamed
    // there and not here, each would fall back to the server's English in
    // silence; so the source is read for each one.
    const core = readFileSync(join(__dirname, '../../../../packages/core/src/verification.ts'), 'utf8');
    expect(core).toContain("export const TARGET_UNREAD = 'TARGET_UNREAD';");
    expect(core).toContain("export const TARGET_FOLDER_MISSING = 'TARGET_FOLDER_MISSING';");
    expect(core).toContain('id: `${TARGET_FOLDER_MISSING}_${dataType}`');
    expect(core).toMatch(/'NOT_VERIFIABLE',[^;]*TARGET_UNREAD,\s*\);/);
    expect(core).toContain('id: `MISSING_${dataType}`');
    expect(core).toContain('id: `CHECKSUM_${dataType}`');
    // The two about a new address (workplan 0168).
    expect(core).toContain('id: `ADDRESS_OLDER_TABLE_${dataType}`');
    expect(core).toContain('id: `ADDRESS_NOT_COMPARED_${dataType}`');
    expect(core).toContain('id: `ADDRESS_UNGUARDED_${dataType}`');
    // The two about the old account's own count (the owner, 2026-11-24).
    expect(core).toContain('id: `NEVER_COPIED_${dataType}`');
    expect(core).toContain('id: `SOURCE_COUNT_OWN_RECORD_${dataType}`');
    // A data type our own database failed on (workplan 0182 T9).
    expect(core).toContain("export const FAULT_ON_OUR_SIDE = 'FAULT_ON_OUR_SIDE';");
    expect(core).toMatch(/'NOT_VERIFIABLE',[^;]*FAULT_ON_OUR_SIDE,\s*\);/);
  });
});

/**
 * A FAULT ON OUR SIDE IN WHAT THE CHECK FOUND (workplan 0182 T9, the owner's
 * D5 (a)).
 *
 * A data type our own database failed on while the check measured it was
 * found as `TARGET_UNREAD_<type>`, and this screen said what that id says: the
 * new system did not answer, look at its account. Neither was true. The check
 * now writes `FAULT_ON_OUR_SIDE_<type>`, with the sentence every fault on our
 * side is said in and its reference, which is English only. So the screen
 * says it as it says any fault of ours (`serverMessage`): `answer.fault`, in
 * the reader's language, the reference kept so it can be quoted to us; the
 * server's sentence stays in the fold.
 */
describe('a fault on our side in what the check found (workplan 0182 T9)', () => {
  const OURS =
    'Something went wrong checking the mail — this is a fault on our side, not something your input caused. ' +
    'Reference 1a2b3c4d: mention it when you contact us.';
  const ADVICE =
    'Cannot verify mail: something went wrong on our side, not at either account (reference 1a2b3c4d). Verify again.';
  const FOUND: VerificationResult = {
    ...RESULT,
    overallStatus: 'FAIL',
    canProceedToCutover: false,
    mail: {
      ...(domainFor('mail') as object),
      status: 'NOT_VERIFIABLE',
      issues: [{ id: 'FAULT_ON_OUR_SIDE_mail', severity: 'ERROR', message: OURS }],
    } as never,
    recommendations: [ADVICE],
  };

  async function renderIn(locale: 'en' | 'nl') {
    window.localStorage.setItem('ownpace.locale', locale);
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-12-02T12:00:00Z',
      finishedAt: '2026-12-02T12:03:00Z',
      report: { 'mapping-1': FOUND },
    });
    render(
      <LocaleProvider>
        <MemoryRouter><Verify /></MemoryRouter>
      </LocaleProvider>,
    );
    await screen.findByRole('link', { name: 'mapping-1' });
  }

  /** Outside the closed fold: what somebody reads without opening anything. */
  const shown = (text: string | RegExp) =>
    screen.queryAllByText(text).filter((el) => el.closest('details') === null);

  it.each(['en', 'nl'] as const)('says it as a fault of ours, with its reference, in %s', async (locale) => {
    await renderIn(locale);
    expect(shown(STRINGS[locale]['answer.fault'].replace('{reference}', '1a2b3c4d'))).toHaveLength(1);
    // Never the target's sentence: there is nothing to look at on its account.
    const targets = STRINGS[locale]['verify.issue.targetUnread'].split('{type}')[0]!;
    expect(shown(new RegExp(targets.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')))).toEqual([]);
    // The server's own sentence and advice, for whoever quotes them: only in the fold.
    const fold = screen.getByText(STRINGS[locale]['verify.technical']).closest('details')!;
    expect(within(fold).getByText(/FAULT_ON_OUR_SIDE_mail/)).toBeInTheDocument();
    for (const text of [OURS, ADVICE]) {
      expect(shown(text)).toEqual([]);
      expect(within(fold).getByText(new RegExp(text.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')))).toBeInTheDocument();
    }
  });

  it('keeps the server’s sentence for one that carries no reference', async () => {
    const withoutOne = 'Something went wrong checking the mail — this is a fault on our side.';
    FOUND.mail.issues[0] = { id: 'FAULT_ON_OUR_SIDE_mail', severity: 'ERROR', message: withoutOne };
    try {
      await renderIn('nl');
      // Nothing found is dropped: with no reference to keep, the server's words.
      expect(shown(withoutOne)).toHaveLength(1);
    } finally {
      FOUND.mail.issues[0] = { id: 'FAULT_ON_OUR_SIDE_mail', severity: 'ERROR', message: OURS };
    }
  });
});

/**
 * A NEW ADDRESS IN WHAT THE CHECK FOUND (workplan 0168; the screens' review
 * S11, S4). The finding about copies an address change waits for reached a
 * Dutch reader in English, with a decision's number in it. Now each of the
 * two is a client sentence in both languages, saying what the copies wait
 * for: the next pass, or past the switch the press.
 */
describe('a new address in what the check found (workplan 0168)', () => {
  const issue = (id: string, severity: 'ERROR' | 'WARNING', message: string) => ({ id, severity, message });
  const OLDER = '2 contacts item(s) wait for an address change to reach them, which past the switch happens only when somebody presses Apply the new addresses here too, on the migration\'s page. None of them is counted as a match.';
  const NOT_COMPARED = 'Every one of the 3 sampled calendar item(s) waits for an address change to reach it, so no content was compared. The cutover is held. Check again after the next pass.';
  const found = (dataType: string, change: Record<string, unknown>) =>
    ({ ...(domainFor(dataType) as object), ...change }) as never;
  const REPORT: VerificationResult = {
    ...RESULT,
    overallStatus: 'FAIL',
    canProceedToCutover: false,
    contacts: found('contacts', {
      status: 'PASS',
      addressChanges: { digest: null, changed: 1, older: 2, waitsFor: 'press' },
      issues: [issue('ADDRESS_OLDER_TABLE_contacts', 'WARNING', OLDER)],
    }),
    calendar: found('calendar', {
      status: 'FAIL',
      addressChanges: { digest: null, changed: 0, older: 3, waitsFor: 'pass' },
      issues: [issue('ADDRESS_NOT_COMPARED_calendar', 'ERROR', NOT_COMPARED)],
    }),
  };

  async function renderIn(locale: 'en' | 'nl') {
    window.localStorage.setItem('ownpace.locale', locale);
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-11-23T12:00:00Z',
      finishedAt: '2026-11-23T12:03:00Z',
      report: { 'mapping-1': REPORT },
    });
    render(
      <LocaleProvider>
        <MemoryRouter><Verify /></MemoryRouter>
      </LocaleProvider>,
    );
    await screen.findByRole('link', { name: 'mapping-1' });
  }

  const shown = (text: string) => screen.queryAllByText(text, { exact: false }).filter((el) => el.closest('details') === null);

  it.each([
    ['en', '2 contacts items wait for an address change. Past the switch it is made only when somebody presses Apply the new addresses here too', 'Every sampled calendar item waits for an address change'],
    ['nl', '2 items (contacten) wachten op een adreswijziging. Na de overstap gebeurt dat pas als iemand', 'Elk item (agenda) uit de steekproef wacht op een adreswijziging'],
  ] as const)('says both in %s, with what the copies wait for, and no decision’s number', async (locale, older, notCompared) => {
    await renderIn(locale);
    expect(shown(older)).toHaveLength(1);
    expect(shown(notCompared)).toHaveLength(1);
    // The server's English stays in the closed fold, where a support thread can quote it.
    expect(shown('None of them is counted as a match')).toEqual([]);
    expect(screen.queryAllByText(/ADR-\d{4}/).filter((el) => el.closest('details') === null)).toEqual([]);
  });


  // A data type that has ended is changed by no pass and no press: the check
  // told its reader to press all the same (2026-12-23).
  it.each([
    ['en', '2 contacts items keep the old address. This data type has ended, so no pass changes them. To change them, choose Keep copying contacts on the Finish page first.', 'Every sampled calendar item keeps an old address, so nothing was compared. This data type has ended'],
    ['nl', '2 items (contacten) houden het oude adres. Dit gegevenstype is beëindigd, dus geen ronde wijzigt ze nog. Wilt u ze wijzigen, kies dan eerst contacten blijven kopiëren op de pagina Afronden.', 'Elk item (agenda) uit de steekproef houdt een oud adres, dus is er niets vergeleken. Dit gegevenstype is beëindigd'],
  ] as const)('says in %s what comes first for a data type that has ended', async (locale, older, notCompared) => {
    const before = { contacts: REPORT.contacts, calendar: REPORT.calendar };
    REPORT.contacts = { ...before.contacts, addressChanges: { digest: null, changed: 1, older: 2, waitsFor: 'ended' } } as never;
    REPORT.calendar = { ...before.calendar, addressChanges: { digest: null, changed: 0, older: 3, waitsFor: 'ended' } } as never;
    try {
      await renderIn(locale);
      expect(shown(older)).toHaveLength(1);
      expect(shown(notCompared)).toHaveLength(1);
    } finally {
      Object.assign(REPORT, before);
    }
  });

  // Its grace period ended and nobody chose: no pass runs for it either, and the
  // check promised its reader the next one (2026-12-24).
  it.each([
    ['en', '2 contacts items keep the old address. This data type is copied again only once somebody chooses Keep copying contacts on the Finish page. Until then no pass changes them. None of them counts as a match.', 'Every sampled calendar item keeps an old address, so nothing was compared. This data type is copied again only once somebody chooses Keep copying calendar on the Finish page. Choose that first, then Apply the new addresses here too on the migration’s page, and check again after the next pass.'],
    ['nl', '2 items (contacten) houden het oude adres. Dit gegevenstype wordt pas weer gekopieerd als iemand contacten blijven kopiëren kiest op de pagina Afronden. Tot dan wijzigt geen ronde ze. Geen ervan telt als overeenkomend.', 'Elk item (agenda) uit de steekproef houdt een oud adres, dus is er niets vergeleken. Dit gegevenstype wordt pas weer gekopieerd als iemand agenda blijven kopiëren kiest op de pagina Afronden. Kies dat eerst, dan De nieuwe adressen hier ook toepassen op de pagina van de migratie, en verifieer opnieuw na de volgende ronde.'],
  ] as const)('says in %s what somebody must choose for a data type whose grace period is over', async (locale, older, notCompared) => {
    const before = { contacts: REPORT.contacts, calendar: REPORT.calendar };
    REPORT.contacts = { ...before.contacts, addressChanges: { digest: null, changed: 1, older: 2, waitsFor: 'choice' } } as never;
    REPORT.calendar = { ...before.calendar, addressChanges: { digest: null, changed: 0, older: 3, waitsFor: 'choice' } } as never;
    try {
      await renderIn(locale);
      expect(shown(older)).toHaveLength(1);
      expect(shown(notCompared)).toHaveLength(1);
    } finally {
      Object.assign(REPORT, before);
    }
  });

  /**
   * NO VERSION TO GUARD THE WRITE, AND CHANGED AFTER THE SWITCH (the owner,
   * 2026-11-23; ADR-0055 decisions 5 and 6). Neither waits for anything: they
   * keep the old address, are checked as copied, and are said apart, in the
   * person's language, never as waiting and never as holding the switch.
   */
  it.each([
    [
      'en',
      // One is said as one (0189 T18, r): this line held *1 contacts items wait*.
      '1 contacts item waits for an address change, which the next pass makes',
      '2 contacts items keep the old address. The new provider offers no safe way to update them',
      '3 calendar items were changed in your old account after the switch, and are not updated',
    ],
    [
      'nl',
      '1 item (contacten) wacht op een adreswijziging, die de volgende ronde doorvoert',
      '2 items (contacten) houden het oude adres. De nieuwe aanbieder biedt geen veilige manier om ze bij te werken',
      '3 items (agenda) zijn na de overstap in uw oude account gewijzigd en worden niet bijgewerkt',
    ],
  ] as const)('says the copies nothing changes apart from those that wait, in %s', async (locale, waiting, unguarded, left) => {
    const report: VerificationResult = {
      ...REPORT,
      contacts: found('contacts', {
        status: 'PASS',
        addressChanges: { digest: null, changed: 1, older: 3, unguarded: 2, waitsFor: 'pass' },
        issues: [issue('ADDRESS_OLDER_TABLE_contacts', 'WARNING', OLDER), issue('ADDRESS_UNGUARDED_contacts', 'WARNING', 'x')],
      }),
      calendar: found('calendar', {
        status: 'PASS',
        addressChanges: { digest: null, changed: 0, older: 3, left: 3 },
        issues: [issue('ADDRESS_LEFT_calendar', 'WARNING', 'y')],
      }),
    };
    window.localStorage.setItem('ownpace.locale', locale);
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-11-23T12:00:00Z',
      finishedAt: '2026-11-23T12:03:00Z',
      report: { 'mapping-1': report },
    });
    render(
      <LocaleProvider>
        <MemoryRouter><Verify /></MemoryRouter>
      </LocaleProvider>,
    );
    await screen.findByRole('link', { name: 'mapping-1' });
    expect(shown(waiting)).toHaveLength(1);
    expect(shown(unguarded)).toHaveLength(1);
    expect(shown(left)).toHaveLength(1);
    expect(shown(locale === 'en' ? 'Apply the new addresses here too' : 'De nieuwe adressen hier ook toepassen')).toEqual([]);
  });
});

/**
 * A TEST MIGRATION IS NEVER SWITCHED OVER (workplan 0162 §2 (e), T3).
 *
 * Its check is measured as any other's and may pass; its report carries the
 * marker and `canProceedToCutover: false`. The sentence a person acts on says
 * why, in the reader's language, from the shared sentence the cutover's doors
 * say, and not from the recommendation's English. Without a marker the same
 * passing report says it is ready.
 */
describe('a test migration’s check (workplan 0162 T3)', () => {
  const TEST: VerificationResult = {
    ...RESULT,
    canProceedToCutover: false,
    testMarker: '[Ownpace-test]',
    recommendations: [A_TEST_IS_NOT_SWITCHED_OVER.en],
  };

  async function renderIn(locale: 'en' | 'nl', result: VerificationResult) {
    window.localStorage.setItem('ownpace.locale', locale);
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-07-31T12:00:00Z',
      finishedAt: '2026-07-31T12:03:00Z',
      report: { 'mapping-1': result },
    });
    render(
      <LocaleProvider>
        <MemoryRouter><Verify /></MemoryRouter>
      </LocaleProvider>,
    );
    await screen.findByRole('link', { name: 'mapping-1' });
  }

  /** Outside the closed fold, where the recommendation's English stays. */
  const shown = (text: string) => screen.queryAllByText(text, { exact: false }).filter((el) => el.closest('details') === null);

  it.each(['en', 'nl'] as const)('says it is not switched over, in %s, though the check passed', async (locale) => {
    await renderIn(locale, TEST);

    expect(shown(A_TEST_IS_NOT_SWITCHED_OVER[locale])).toHaveLength(1);
    expect(shown(STRINGS[locale]['verify.ready'])).toEqual([]);
    expect(shown(STRINGS[locale]['verify.notReady'])).toEqual([]);
    // The verdict is still the check's own.
    expect(screen.getAllByText(STRINGS[locale]['verify.verdict.PASS']).length).toBeGreaterThan(0);
  });

  it('says the same passing report is ready, without a marker', async () => {
    await renderIn('en', RESULT);

    expect(shown(STRINGS.en['verify.ready'])).toHaveLength(1);
    expect(shown(A_TEST_IS_NOT_SWITCHED_OVER.en)).toEqual([]);
  });
});

/**
 * COUNTED BY THE OLD ACCOUNT ITSELF (the owner, 2026-11-24). What Gmail held
 * before the last completed pass started and no pass copied is said in the
 * reader's language, apart from copies the new account lost. Past the switch,
 * when the old account can no longer be asked, the screen says the count is
 * our own record.
 */
describe("the old account's own count (2026-11-24)", () => {
  const issue = (id: string, severity: 'ERROR' | 'WARNING', message: string) => ({ id, severity, message });
  const mail = (change: Record<string, unknown>) => ({ ...(domainFor('mail') as object), ...change }) as never;

  async function renderIn(locale: 'en' | 'nl', result: VerificationResult) {
    window.localStorage.setItem('ownpace.locale', locale);
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-11-24T12:00:00Z',
      finishedAt: '2026-11-24T12:03:00Z',
      report: { 'mapping-1': result },
    });
    render(
      <LocaleProvider>
        <MemoryRouter><Verify /></MemoryRouter>
      </LocaleProvider>,
    );
    await screen.findByRole('link', { name: 'mapping-1' });
  }

  const shown = (text: string) => screen.queryAllByText(text, { exact: false }).filter((el) => el.closest('details') === null);

  it.each([
    // One is said as one (0189 T18, r): these held *1 email items are* and *1 items (e-mail) staan*.
    ['en', '2 email items in your old account were never copied', '1 email item is in the old account but not in the new one'],
    ['nl', '2 items (e-mail) in uw oude account zijn nooit gekopieerd', '1 item (e-mail) staat in het oude account maar niet in het nieuwe'],
  ] as const)('says never copied apart from missing in the new account, in %s', async (locale, never, missing) => {
    await renderIn(locale, {
      ...RESULT,
      overallStatus: 'FAIL',
      canProceedToCutover: false,
      mail: mail({
        status: 'FAIL',
        missingOnTarget: 3,
        neverCopied: 2,
        issues: [issue('NEVER_COPIED_mail', 'ERROR', 'x'), issue('MISSING_mail', 'ERROR', 'y')],
      }),
    });
    expect(shown(never)).toHaveLength(1);
    expect(shown(missing)).toHaveLength(1);
  });

  it.each([
    ['en', 'Your old account could not be asked how many email items it holds'],
    ['nl', 'Uw oude account kon niet worden gevraagd hoeveel items (e-mail) het bevat'],
  ] as const)('says the count is our own record when the old account cannot be asked, in %s', async (locale, said) => {
    await renderIn(locale, {
      ...RESULT,
      mail: mail({ issues: [issue('SOURCE_COUNT_OWN_RECORD_mail', 'WARNING', 'Invalid credentials')] }),
    });
    expect(shown(said)).toHaveLength(1);
  });
});

/**
 * EVERY FINDING THE CHECK WRITES HAS A SENTENCE (workplan 0189 T1; the review
 * of 2026-12-27, F23).
 *
 * A Dutch check that had passed listed under *Problemen (2)*: *"2 calendar
 * item(s) exist on target but not source"* and *"20 of 20 sampled contacts
 * item(s) could not be content-verified: the target does not expose a content
 * hash. Count parity still applies."* Four findings the check writes had no
 * sentence of the client's, so they were shown in the server's English with
 * its own words for the two places. The first is what any new account that
 * was not empty gives. This is the page people trust because they can check
 * it, and a reader told to judge a warning could not read it.
 *
 * Each of the four has a sentence now, in both languages, and the last case
 * reads the check's own source: an id it writes that has no sentence here
 * fails, so the next finding does not arrive in English alone.
 */
describe('every finding the check writes has a sentence (workplan 0189 T1)', () => {
  const issue = (id: string, severity: 'ERROR' | 'WARNING', message: string) => ({ id, severity, message });
  const EXTRA = '2 calendar item(s) exist on target but not source';
  const UNAVAILABLE =
    '20 of 20 sampled contacts item(s) could not be content-verified: the target does not expose a content hash. Count parity still applies.';
  const NOT_SAMPLED =
    'No mail item could be sampled for content verification, though 50 item(s) are recorded. The checksum half of the gate did not run at all — this is an ABSENCE of content evidence, not evidence of a match. ';
  const NOT_COMPARED =
    'The new account can be asked for files content, and it answered nothing for any of the 12 sampled item(s), so no content was compared. The cutover is held. Check the connection to the new account and verify again.';

  const found = (dataType: string, change: Record<string, unknown>) =>
    ({ ...(domainFor(dataType) as object), ...change }) as never;

  const report = (mailHeld: boolean): VerificationResult => ({
    ...RESULT,
    overallStatus: 'FAIL',
    canProceedToCutover: false,
    mail: found('mail', {
      status: mailHeld ? 'FAIL' : 'WARN',
      sourceCount: 50,
      issues: [
        issue(
          'CHECKSUM_NOT_SAMPLED_mail',
          mailHeld ? 'ERROR' : 'WARNING',
          NOT_SAMPLED + (mailHeld ? 'The new account can be asked for content, so the cutover is held. Verify again.' : 'Count parity still applies.'),
        ),
      ],
    }),
    calendar: found('calendar', { status: 'WARN', extraOnTarget: 2, issues: [issue('EXTRA_calendar', 'WARNING', EXTRA)] }),
    contacts: found('contacts', {
      status: 'WARN',
      checksumSampleSize: 20,
      checksumUnavailable: 20,
      issues: [issue('CHECKSUM_UNAVAILABLE_contacts', 'WARNING', UNAVAILABLE)],
    }),
    files: found('files', {
      status: 'FAIL',
      checksumSampleSize: 12,
      issues: [issue('CHECKSUM_NOT_COMPARED_files', 'ERROR', NOT_COMPARED)],
    }),
  });

  async function renderIn(locale: 'en' | 'nl', mailHeld = true) {
    window.localStorage.setItem('ownpace.locale', locale);
    fetched.mockResolvedValue({
      state: 'done',
      startedAt: '2026-12-27T12:00:00Z',
      finishedAt: '2026-12-27T12:03:00Z',
      report: { 'mapping-1': report(mailHeld) },
    });
    render(
      <LocaleProvider>
        <MemoryRouter><Verify /></MemoryRouter>
      </LocaleProvider>,
    );
    await screen.findByRole('link', { name: 'mapping-1' });
  }
  /** Outside the closed fold: what somebody reads without opening anything. */
  const shown = (text: string) => screen.queryAllByText(text, { exact: false }).filter((el) => el.closest('details') === null);

  afterEach(() => {
    window.localStorage.removeItem('ownpace.locale');
  });

  const SAYS = {
    en: {
      extra:
        '2 calendar items are in the new account and not in the old one. They were there already, were added there, or were deleted in the old account after they were copied. This does not mean the copy is wrong.',
      unavailable:
        'The content of 20 sampled contacts items could not be compared, because the new provider gives no fingerprint of it. The counts were still compared.',
      notSampledHeld:
        'No email item could be sampled, though 50 are recorded, so no content was compared. That is no proof that they match. It holds the switch back. Run the check again.',
      notSampled:
        'No email item could be sampled, though 50 are recorded, so no content was compared. That is no proof that they match. The counts were still compared.',
      notCompared:
        'The new provider gave no content for any of the 12 sampled files items, so no content was compared. That holds the switch back. Check the connection to the new account and run the check again.',
    },
    nl: {
      extra:
        '2 items (agenda) staan in het nieuwe account en niet in het oude. Ze stonden er al, zijn er daar bijgekomen, of zijn in het oude account verwijderd nadat ze waren gekopieerd. Met de kopie is daardoor niets mis.',
      unavailable:
        'De inhoud van 20 items (contacten) uit de steekproef kon niet worden vergeleken, omdat de nieuwe aanbieder er geen vingerafdruk van geeft. De aantallen zijn wel vergeleken.',
      notSampledHeld:
        'Van e-mail kon geen enkel item in de steekproef worden genomen, terwijl er 50 zijn vastgelegd. Er is dus geen inhoud vergeleken, en dat is geen bewijs dat ze overeenkomen. Dit houdt de overstap tegen. Voer de verificatie opnieuw uit.',
      notSampled:
        'Van e-mail kon geen enkel item in de steekproef worden genomen, terwijl er 50 zijn vastgelegd. Er is dus geen inhoud vergeleken, en dat is geen bewijs dat ze overeenkomen. De aantallen zijn wel vergeleken.',
      notCompared:
        'De nieuwe aanbieder gaf van geen van de 12 items (bestanden) uit de steekproef de inhoud, dus is er geen inhoud vergeleken. Dat houdt de overstap tegen. Controleer de verbinding met het nieuwe account en voer de verificatie opnieuw uit.',
    },
  } as const;

  it.each(['en', 'nl'] as const)('says each of the four in the reader’s words, in %s, and keeps the server’s text under the fold', async (locale) => {
    await renderIn(locale);
    for (const which of ['extra', 'unavailable', 'notSampledHeld', 'notCompared'] as const) {
      expect(shown(SAYS[locale][which]), which).toHaveLength(1);
    }
    // The server's own English is under Technical details, closed, and nowhere else.
    for (const servers of [EXTRA, UNAVAILABLE, NOT_COMPARED]) expect(shown(servers), servers).toHaveLength(0);
    const fold = screen.getByText(STRINGS[locale]['verify.technical']).closest('details')!;
    expect(within(fold).getByText(EXTRA, { exact: false })).toBeInTheDocument();
  });

  it.each(['en', 'nl'] as const)('says that the counts were still compared where nothing sampled only warns, in %s', async (locale) => {
    await renderIn(locale, false);
    expect(shown(SAYS[locale].notSampled)).toHaveLength(1);
    expect(shown(SAYS[locale].notSampledHeld)).toHaveLength(0);
  });

  it('tells what came along from another old account apart from what gave no fingerprint (0092 T41)', () => {
    const d = found('mail', { checksumSampleSize: 20, checksumUnavailable: 7, cameAlong: 5 });
    const said = (prefix: string, more: object = {}) => issueSentence(issue(`${prefix}_mail`, 'WARNING', 'x') as never, { ...(d as object), ...more } as never);
    expect(said('CAME_ALONG')).toEqual({ key: 'verify.issue.cameAlong', n: 5 });
    expect(said('CHECKSUM_UNAVAILABLE')).toEqual({ key: 'verify.issue.contentUnavailable', n: 2 });
    expect(said('CAME_ALONG', { cameAlong: 1 })).toEqual({ key: 'verify.issue.cameAlong.one', n: 1 });
    expect(STRINGS.nl['verify.issue.cameAlong']).toContain('al meegekomen uit een ander oud account');
    expect(STRINGS.en['verify.issue.cameAlong']).toContain('already come along from another of your old accounts');
  });

  it('tells of files whose name another file has in the new account, and sends their owner to the list of them (0058 T23)', () => {
    const d = found('files', { namesTaken: 3 });
    const said = (more: object = {}) => issueSentence(issue('NAME_TAKEN_files', 'WARNING', 'x') as never, { ...(d as object), ...more } as never);
    expect(said()).toEqual({ key: 'verify.issue.nameTaken', n: 3 });
    expect(said({ namesTaken: 1 })).toEqual({ key: 'verify.issue.nameTaken.one', n: 1 });
    for (const locale of ['en', 'nl'] as const) {
      for (const key of ['verify.issue.nameTaken', 'verify.issue.nameTaken.one'] as const) expect(STRINGS[locale][key]).toContain(`“${STRINGS[locale]['confirmed.title']}”`);
    }
  });

  it('has a sentence for every id the check writes, read from the check’s own source', () => {
    const core = readFileSync(join(__dirname, '../../../../packages/core/src/verification.ts'), 'utf8');
    // Every finding is written as `id: `PREFIX_${dataType}``, the prefix a word or a constant of the same name.
    const prefixes = [...core.matchAll(/id: `(?:\$\{([A-Z_]+)\}|([A-Z_]+))_\$\{dataType\}`/g)].map((m) => m[1] ?? m[2]!);
    expect(new Set(prefixes).size, 'the check’s ids were not found in its source').toBeGreaterThanOrEqual(13);
    // One data type with something of everything, so that each id has what its sentence counts.
    const d = {
      ...(domainFor('mail') as object),
      sourceCount: 50,
      missingOnTarget: 5,
      neverCopied: 2,
      extraOnTarget: 3,
      checksumSampleSize: 20,
      checksumMismatches: 1,
      checksumUnavailable: 2,
      cameAlong: 1,
      namesTaken: 1,
      addressChanges: { digest: null, changed: 9, older: 6, unguarded: 1, left: 1 },
    } as never;
    const without = [...new Set(prefixes)].filter(
      (prefix) =>
        issueSentence({ id: `${prefix}_mail`, severity: 'WARNING', message: 'x. Reference 1a2b3c4d: mention it.' } as never, d) === null,
    );
    expect(without, 'a finding the check writes has no sentence of the client’s').toEqual([]);
  });
});
