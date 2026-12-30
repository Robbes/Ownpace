// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The finish checklist (ADR-0026).
 *
 * The property under test is ORDER, not the button. Finishing stops the shadow
 * sync, so doing it before mail delivery has moved means everything arriving on
 * the old system afterwards is never copied — and the appliance has stopped
 * watching, so nothing reports it. That is silent data loss caused by pressing
 * the right button at the wrong time, and it is the whole reason this screen is
 * a checklist.
 *
 * Since 0128 T5 slice 7b the last step lists the migration's data types, each
 * with its own End and Keep copying (the owner's D3 and D8), and step 4 asks
 * for mail only: only mail's buttons wait for it. Each is two presses, the
 * first saying what it does (End since 2026-12-23).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { PathEndingChoice, StatusReport } from '@openmig/shared';
import { A_TEST_IS_NOT_FINISHED } from '@openmig/shared';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';

const {
  fetchStatus,
  fetchMappingDataTypes,
  fetchFailures,
  fetchMoves,
  fetchDeletions,
  endOrKeepDataType,
  requestFinalPass,
  PathEndingRefusedError,
  fetchVerifyReport,
} = vi.hoisted(() => {
  class PathEndingRefusedError extends Error {
    constructor(
      readonly refusal: { error: string; refused: string; message: string; forceable?: true; count?: number },
    ) {
      super(refusal.message);
      this.name = 'PathEndingRefusedError';
    }
  }
  return {
    fetchStatus: vi.fn(),
    fetchMappingDataTypes: vi.fn(),
    fetchFailures: vi.fn(),
    fetchMoves: vi.fn(),
    fetchDeletions: vi.fn(),
    fetchVerifyReport: vi.fn(),
    endOrKeepDataType: vi.fn(),
    requestFinalPass: vi.fn(),
    PathEndingRefusedError,
  };
});

const editionFlag = vi.hoisted(() => ({ selfhost: false }));
vi.mock('../services/edition', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/edition.ts')>()),
  isSelfHost: () => editionFlag.selfhost,
}));

vi.mock('../services/operating-service', () => ({
  fetchVerifyReport,
  fetchStatus,
  fetchMappingDataTypes,
  fetchFailures,
  fetchMoves,
  fetchDeletions,
  endOrKeepDataType,
  requestFinalPass,
  PathEndingRefusedError,
}));

import Finish from './Finish.tsx';

type Lifecycle = StatusReport['mappings'][number]['migrationStatus'];

/** Mail's ending as the door's rule offers it in each lifecycle, with mail its only data type. */
const MAIL_ENDING: Record<Lifecycle, PathEndingChoice[]> = {
  paused: [],
  active: [{ domain: 'email', phase: 'active', stopped: false, offers: ['end', 'keep'] }],
  cutover: [{ domain: 'email', phase: 'cutover', stopped: false, offers: ['end', 'keep'] }],
  done: [{ domain: 'email', phase: 'done', stopped: false, offers: ['keep'] }],
  continuous: [{ domain: 'email', phase: 'continuous', stopped: false, offers: ['end'] }],
};

function statusReport(
  migrationStatus: Lifecycle,
  needingDecision = 0,
  endings: PathEndingChoice[] = MAIL_ENDING[migrationStatus],
): StatusReport {
  return {
    status: 'ok',
    mappings: [
      {
        mappingId: 'acme-mail',
        migrationStatus,
        endings,
        domains: [
          {
            domain: 'email',
            state: 'completed',
            itemsSynced: 100,
            itemsFailed: needingDecision,
            bytesTransferred: 1000,
            itemsRetrying: 0,
            itemsNeedingDecision: needingDecision,
          },
        ],
      },
    ],
  };
}

const emptyQueue = {
  'acme-mail': {
    migrationStatus: 'active' as const,
    confirmed: [],
    watching: [],
    acknowledged: [],
    open: [],
    needsDecision: [],
    retrying: [],
    whatThisMeans: '',
    howToResolve: {},
  },
};

/** The check of the one migration these tests draw, passed. */
const PASSED = {
  state: 'done',
  startedAt: '2026-08-09T10:00:00Z',
  finishedAt: '2026-08-09T10:05:00Z',
  report: { 'acme-mail': { overallStatus: 'PASS', canProceedToCutover: true, contentEvidence: 'checked' } },
} as const;

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Finish />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchFailures.mockResolvedValue(emptyQueue);
  fetchMoves.mockResolvedValue(emptyQueue);
  fetchDeletions.mockResolvedValue(emptyQueue);
  // A check that passed, so that End asks its plain question: what it asks
  // after any other check is its own group, at the end of this file.
  fetchVerifyReport.mockResolvedValue(PASSED);
  fetchMappingDataTypes.mockResolvedValue({ domains: [], endings: MAIL_ENDING.active });
});

const END_MAIL = /^End copying email$/;
/** End's second press, which is the one that ends it (2026-12-23). */
const confirmEnd = (kind = 'email') => fireEvent.click(screen.getByRole('button', { name: `Yes, end copying ${kind}` }));

describe('the migration state, said in words (workplan 0153 T1 (d))', () => {
  afterEach(() => {
    globalThis.localStorage.removeItem('ownpace.locale');
  });

  it.each([
    ['en', 'Active'],
    ['nl', 'Actief'],
  ] as const)('reads the state table word in %s, never the bare token', async (locale, word) => {
    // Finish printed `{m.lifecycle}`: "active", untranslated, beside a note
    // about the same state that was translated. The chip says what every other
    // screen says; the guard in StateChip.unit.test.tsx keeps it that way.
    globalThis.localStorage.setItem('ownpace.locale', locale);
    fetchStatus.mockResolvedValue(statusReport('active'));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <Finish />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );

    expect(STRINGS[locale]['state.lifecycle.active']).toBe(word);
    expect((await screen.findAllByText(word)).length).toBeGreaterThan(0);
    expect(screen.queryByText('active')).toBeNull();
  });
});

describe('the cutover order', () => {
  it('will not end mail until delivery has been confirmed moved', async () => {
    // The gate. Everything else on this screen the appliance can check itself;
    // this one is MX/DNS, outside the tool, and ending mail without it is the
    // silent-loss case. Keeping it copying is its cutover too, so it waits as well.
    fetchStatus.mockResolvedValue(statusReport('active'));
    renderScreen();

    const button = await screen.findByRole('button', { name: END_MAIL });
    expect(button).toBeDisabled();
    const keep = screen.getByRole('button', { name: 'Keep copying email' });
    expect(keep).toBeDisabled();

    // WHY, where a finger can read it (0145 T7 (a)): text under the row, not
    // a tooltip a phone never shows, and both buttons point at it.
    const reason = screen.getByRole('status');
    expect(reason).toHaveTextContent(STRINGS.en['finish.button.disabledTitle']);
    expect(reason).toBeVisible();
    for (const b of [button, keep]) {
      expect(b).not.toHaveAttribute('title');
      expect(b).toHaveAccessibleDescription(STRINGS.en['finish.button.disabledTitle']);
    }

    fireEvent.click(button);
    expect(endOrKeepDataType).not.toHaveBeenCalled();
  });

  it.each([
    [
      'en',
      'Make new email arrive at the new provider. With your own domain, change its mail settings (MX records) at your domain provider. With an address like @gmail.com, turn on forwarding to your new address. Then set up the mail app on your phone and computer for the new account.',
    ],
    [
      'nl',
      'Zorg dat nieuwe e-mail bij de nieuwe aanbieder aankomt. Hebt u een eigen domein, wijzig dan de mailinstellingen (MX-records) bij uw domeinaanbieder. Hebt u een adres als @gmail.com, zet dan doorsturen aan naar uw nieuwe adres. Stel daarna de mail-app op uw telefoon en computer in voor het nieuwe account.',
    ],
  ] as const)('says how delivery moves for an own domain and for an address like @gmail.com, in %s (owner, 2026-10-18)', async (locale, body) => {
    // 'Change MX/DNS and reconfigure clients' was jargon on the step whose
    // mistake loses mail, and wrong for an @gmail.com address, which has no
    // MX record of its own to change.
    globalThis.localStorage.setItem('ownpace.locale', locale);
    try {
      fetchStatus.mockResolvedValue(statusReport('active'));
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <LocaleProvider>
          <QueryClientProvider client={qc}>
            <MemoryRouter>
              <Finish />
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );

      expect(await screen.findByText(body)).toBeInTheDocument();
      expect(screen.queryByText(/MX\/DNS|clients/)).toBeNull();
    } finally {
      globalThis.localStorage.removeItem('ownpace.locale');
    }
  });

  it('says no reason once delivery is confirmed moved, and none on a data type that does not wait', async () => {
    fetchStatus.mockResolvedValue(
      statusReport('active', 0, [
        ...MAIL_ENDING.active,
        { domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] },
      ]),
    );
    renderScreen();

    expect(await screen.findByRole('status')).toHaveTextContent(STRINGS.en['finish.button.disabledTitle']);
    expect(screen.getByRole('button', { name: 'End copying calendar' })).not.toHaveAccessibleDescription();

    fireEvent.click(screen.getByLabelText(/New mail now arrives at the new provider/));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: END_MAIL })).not.toHaveAccessibleDescription();
  });

  it('gives each migration its own reason, so no id repeats on the all-migrations page', async () => {
    // The appliance's /finish lists every migration: two with mail waiting on
    // step 4 must not both draw id="waits-email" (duplicate-id-aria), and each
    // row's buttons must point at the reason under their own row.
    const one = statusReport('active').mappings[0]!;
    fetchStatus.mockResolvedValue({
      status: 'ok',
      mappings: [one, { ...one, mappingId: 'beta-mail' }],
    } satisfies StatusReport);
    const { container } = renderScreen();

    const ends = await screen.findAllByRole('button', { name: END_MAIL });
    expect(ends).toHaveLength(2);
    const reasons = screen.getAllByRole('status');
    expect(reasons).toHaveLength(2);
    const ids = reasons.map((r) => r.id);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(container.querySelectorAll(`[id="${id}"]`)).toHaveLength(1);
    for (const [i, b] of ends.entries()) {
      expect(b.getAttribute('aria-describedby')).toBe(ids[i]);
      expect(b.closest('li')).toContainElement(reasons[i]!);
    }
  });

  it('spells out what happens if you finish first, rather than assuming it is understood', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    renderScreen();

    expect(
      await screen.findByText(/is no longer copied to the new one\. Nobody is told either, because Ownpace no longer looks\./),
    ).toBeInTheDocument();
  });

  it('ends mail once delivery is confirmed', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    endOrKeepDataType.mockResolvedValue({ changed: true, migration: { from: 'active', to: 'done' } });
    renderScreen();

    fireEvent.click(await screen.findByLabelText(/New mail now arrives at the new provider/));
    const button = screen.getByRole('button', { name: END_MAIL });
    expect(button).toBeEnabled();

    fireEvent.click(button);
    confirmEnd();
    await waitFor(() => expect(endOrKeepDataType).toHaveBeenCalledWith('acme-mail', 'email', 'end', false));
  });

  // 2026-12-23: with the question open, the tick taken off again left its
  // button to press, and mail ended before its delivery had moved.
  it.each([
    ['end', END_MAIL, /^Yes, end copying email$/],
    ['keep', /^Keep copying email$/, STRINGS.en['lane.confirm']],
  ] as const)('the second press of %s waits for the delivery as the first does', async (ending, first, second) => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    endOrKeepDataType.mockResolvedValue({ changed: true });
    renderScreen();

    const tick = await screen.findByLabelText(/New mail now arrives at the new provider/);
    fireEvent.click(tick);
    fireEvent.click(screen.getByRole('button', { name: first }));
    expect(screen.getByRole('button', { name: second })).toBeEnabled();

    fireEvent.click(tick);
    const waiting = screen.getByRole('button', { name: second });
    expect(waiting).toBeDisabled();
    expect(waiting).toHaveAccessibleDescription(STRINGS.en['finish.button.disabledTitle']);
    fireEvent.click(waiting);
    expect(endOrKeepDataType).not.toHaveBeenCalled();

    fireEvent.click(tick);
    fireEvent.click(screen.getByRole('button', { name: second }));
    await waitFor(() => expect(endOrKeepDataType).toHaveBeenCalledWith('acme-mail', 'email', ending, false));
  });

  // 2026-12-23: End was one press, beside a Keep that asks twice, and nothing
  // brings a data type back from it.
  it('ends a data type in two presses, the first saying what ends and that it cannot be undone', async () => {
    fetchStatus.mockResolvedValue(
      statusReport('active', 0, [{ domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] }]),
    );
    endOrKeepDataType.mockResolvedValue({ changed: true });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'End copying calendar' }));
    expect(endOrKeepDataType).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        'This ends the copying of calendar from the old account. Nothing is deleted, in the old account or in the new ' +
          'one. What still arrives in the old account stays there. You cannot undo this. What you can do later is ' +
          'choose Keep copying calendar. Then new items come across again, and changes to items already copied do not.',
      ),
    ).toBeInTheDocument();

    // Not now takes it back to where it was, and Keep asks in its place, never beside it.
    fireEvent.click(screen.getByRole('button', { name: STRINGS.en['lane.cancel'] }));
    expect(screen.queryByText(/You cannot undo this/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'End copying calendar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep copying calendar' }));
    expect(screen.queryByText(/You cannot undo this/)).not.toBeInTheDocument();
    expect(screen.getByText(STRINGS.en['lane.intro'])).toBeInTheDocument();
    expect(endOrKeepDataType).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'End copying calendar' }));
    confirmEnd('calendar');
    await waitFor(() => expect(endOrKeepDataType).toHaveBeenCalledTimes(1));
    expect(endOrKeepDataType).toHaveBeenCalledWith('acme-mail', 'calendar', 'end', false);
  });

  it('says it in Dutch', async () => {
    globalThis.localStorage.setItem('ownpace.locale', 'nl');
    try {
      fetchStatus.mockResolvedValue(
        statusReport('active', 0, [{ domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] }]),
      );
      render(
        <LocaleProvider>
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter>
              <Finish />
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );
      fireEvent.click(await screen.findByRole('button', { name: 'Kopiëren van agenda beëindigen' }));
      expect(
        screen.getByText(
          'Hiermee eindigt het kopiëren van agenda uit het oude account. Er wordt niets verwijderd, niet in het oude ' +
            'account en niet in het nieuwe. Wat nog in het oude account binnenkomt, blijft daar staan. U kunt dit niet ' +
            'ongedaan maken. Wel kunt u later kiezen voor Agenda blijven kopiëren. Dan komen nieuwe items weer mee, en ' +
            'wijzigingen in wat al gekopieerd is niet.',
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Ja, kopiëren van agenda beëindigen' })).toBeInTheDocument();
      expect(endOrKeepDataType).not.toHaveBeenCalled();
    } finally {
      globalThis.localStorage.removeItem('ownpace.locale');
    }
  });

  it('asks step 4 for mail only: the calendars end and keep copying without it', async () => {
    fetchStatus.mockResolvedValue(
      statusReport('active', 0, [
        ...MAIL_ENDING.active,
        { domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] },
      ]),
    );
    endOrKeepDataType.mockResolvedValue({ changed: true });
    renderScreen();

    expect(await screen.findByRole('button', { name: END_MAIL })).toBeDisabled();
    const calendars = screen.getByRole('button', { name: 'End copying calendar' });
    expect(calendars).toBeEnabled();
    fireEvent.click(calendars);
    confirmEnd('calendar');
    await waitFor(() => expect(endOrKeepDataType).toHaveBeenCalledWith('acme-mail', 'calendar', 'end', false));
  });

  it('asks nothing of step 4 where there is no mail, and numbers the last step fourth', async () => {
    fetchStatus.mockResolvedValue(
      statusReport('active', 0, [
        { domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] },
        { domain: 'file', phase: 'active', stopped: false, offers: ['end', 'keep'] },
      ]),
    );
    renderScreen();

    expect(await screen.findByText(`4. ${STRINGS.en['finish.step5.title']}`)).toBeInTheDocument();
    expect(screen.queryByText(STRINGS.en['finish.step4.title'], { exact: false })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'End copying files' })).toBeEnabled();
  });

  it('says nothing of a delivery move in the panel on shares to a migration without mail', async () => {
    // A files-only migration has no delivery to move, and step 4 is rightly
    // absent; the permissions panel above it still said "before you move
    // delivery" (the UX sweep).
    fetchStatus.mockResolvedValue(
      statusReport('active', 0, [{ domain: 'file', phase: 'active', stopped: false, offers: ['end', 'keep'] }]),
    );
    renderScreen();

    expect(await screen.findByText(STRINGS.en['permissions.body.more.noMail'])).toBeInTheDocument();
    expect(screen.queryByText(/delivery/i)).not.toBeInTheDocument();
  });

  it('names calendars in that panel for a migration that carries mail', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    renderScreen();

    expect(await screen.findByText(STRINGS.en['permissions.body.more'])).toBeInTheDocument();
    expect(screen.queryByText(STRINGS.en['permissions.body.more.noMail'])).not.toBeInTheDocument();
  });

  it('says in step 4 to turn on an automatic reply at the old provider, and only where mail waits', async () => {
    // A migration sends nothing to anyone (workplan 0168 §2.1), so the reply is the
    // person's own to turn on: guidance, never a write.
    fetchStatus.mockResolvedValue(statusReport('active'));
    const { unmount } = renderScreen();
    expect(await screen.findByText(STRINGS.en['finish.step4.autoreply'])).toBeInTheDocument();
    unmount();

    fetchStatus.mockResolvedValue(
      statusReport('active', 0, [{ domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] }]),
    );
    renderScreen();
    expect(await screen.findByText(`4. ${STRINGS.en['finish.step5.title']}`)).toBeInTheDocument();
    expect(screen.queryByText(STRINGS.en['finish.step4.autoreply'])).not.toBeInTheDocument();
  });

  it('underlines the links inside a step’s sentence, so they are not told apart by colour alone', async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 2));
    renderScreen();

    for (const link of [
      await screen.findByRole('link', { name: STRINGS.en['finish.step1.link'] }),
      screen.getByRole('link', { name: /could not be copied/ }),
    ]) {
      expect(link.className.split(/\s+/)).toContain('underline');
    }
  });

  it('asks nothing of step 4 once mail is past its own cutover: its delivery moved then', async () => {
    fetchStatus.mockResolvedValue(
      statusReport('active', 0, [
        { domain: 'email', phase: 'cutover', stopped: false, offers: ['end', 'keep'] },
        { domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] },
      ]),
    );
    renderScreen();

    expect(await screen.findByRole('button', { name: END_MAIL })).toBeEnabled();
    expect(screen.queryByLabelText(/New mail now arrives at the new provider/)).not.toBeInTheDocument();
    expect(screen.getByText(STRINGS.en['finish.ending.phase.cutover'])).toBeInTheDocument();
  });

  it('says a data type in its cutover with the stage’s own Dutch word (owner, 2026-10-18)', () => {
    // 'Bezig met overstap' beside the stage everywhere else called 'Bezig met
    // overstappen' (`a-stage-with-no-word`): one stage, one word.
    expect(STRINGS.nl['finish.ending.phase.cutover']).toBe('Bezig met overstappen');
  });

  it('keeps a data type copying in two presses, the first saying what the lane costs', async () => {
    fetchStatus.mockResolvedValue(
      statusReport('active', 0, [{ domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] }]),
    );
    endOrKeepDataType.mockResolvedValue({ changed: true });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Keep copying calendar' }));
    expect(endOrKeepDataType).not.toHaveBeenCalled();
    expect(screen.getByText(STRINGS.en['lane.intro'])).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: STRINGS.en['lane.confirm'] }));
    await waitFor(() => expect(endOrKeepDataType).toHaveBeenCalledWith('acme-mail', 'calendar', 'keep', false));
  });

  it('offers a data type its owner stopped End only, and says how it is kept', async () => {
    fetchStatus.mockResolvedValue(
      statusReport('active', 0, [
        { domain: 'calendar', phase: 'active', stopped: true, offers: ['end'] },
        { domain: 'file', phase: 'active', stopped: false, offers: ['end', 'keep'] },
      ]),
    );
    renderScreen();

    expect(await screen.findByRole('button', { name: 'End copying calendar' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Keep copying calendar' })).not.toBeInTheDocument();
    expect(screen.getByText(/You stopped Calendar\. End its copying here, or resume it/)).toBeInTheDocument();
  });

  it('says plainly that nothing is added or removed, because "finish" reads destructive', async () => {
    // An operator who thinks this might delete something never presses it, and
    // leaves the appliance syncing a dead source forever.
    fetchStatus.mockResolvedValue(statusReport('active'));
    renderScreen();
    expect(
      await screen.findByText(/Nothing is added to or removed from either account/),
    ).toBeInTheDocument();
  });
});

describe('a grace period that ended while nobody chose (0128 D7)', () => {
  it('says so on the data type it ended for, beside its two presses', async () => {
    fetchStatus.mockResolvedValue(
      statusReport('cutover', 0, [
        {
          domain: 'email',
          phase: 'cutover',
          stopped: false,
          offers: ['end', 'keep'],
          graceEndedAt: '2026-09-23T10:00:00.000Z',
        },
        { domain: 'calendar', phase: 'cutover', stopped: false, offers: ['end', 'keep'] },
      ]),
    );
    renderScreen();

    expect(
      await screen.findByText(
        /^The grace period of Email ended on .+, and nobody chose, so it is no longer copied\. End its copying, or keep copying\.$/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/The grace period of Calendar/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: END_MAIL })).toBeEnabled();
  });
});

describe('the failure queue', () => {
  it('warns about unresolved items before anything is clicked', async () => {
    // The server would refuse anyway, but discovering the count only after a
    // rejected click makes the product look broken rather than careful.
    fetchStatus.mockResolvedValue(statusReport('active', 3));
    renderScreen();

    expect(await screen.findByText(/3 could not be copied/)).toBeInTheDocument();
  });

  // WHAT REALLY HOLDS UP FINISHING (the UX sweep). Step 2 ended every count
  // with "Only the first blocks finishing; the new system's copy answers the
  // other two", whatever was open: over deletions and moves alone it named a
  // blocker that did not exist, and over failures alone it spoke of "the
  // other two". The ending door refuses over open failures only.
  it('says deletions and moves do not hold up finishing, and asks for no decision, when only they are open', async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 0));
    fetchDeletions.mockResolvedValue({ 'acme-mail': { ...emptyQueue['acme-mail'], confirmed: [{}, {}, {}] } });
    fetchMoves.mockResolvedValue({ 'acme-mail': { ...emptyQueue['acme-mail'], open: [{}, {}] } });
    renderScreen();

    expect(await screen.findByText(/Deletions and moves do not hold up finishing/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '3 deleted in the old account' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '2 moved' })).toBeInTheDocument();
    expect(screen.queryByText(/Decide about each one first/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Only the first blocks/)).not.toBeInTheDocument();
  });

  it('says only the blocking sentence when only failures are open', async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 3));
    renderScreen();

    expect(await screen.findByText(/hold up finishing\. Decide about each one first/)).toBeInTheDocument();
    expect(screen.queryByText(/do not hold up finishing/)).not.toBeInTheDocument();
    expect(screen.queryByText(/the other two/)).not.toBeInTheDocument();
  });

  it('says both, in Dutch too, when failures, deletions and moves are all open', async () => {
    globalThis.localStorage.setItem('ownpace.locale', 'nl');
    try {
      fetchStatus.mockResolvedValue(statusReport('active', 1));
      fetchDeletions.mockResolvedValue({ 'acme-mail': { ...emptyQueue['acme-mail'], confirmed: [{}] } });
      fetchMoves.mockResolvedValue({ 'acme-mail': { ...emptyQueue['acme-mail'], open: [{}] } });
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <LocaleProvider>
          <QueryClientProvider client={qc}>
            <MemoryRouter>
              <Finish />
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );

      const line = (await screen.findByRole('link', { name: '1 kon niet worden gekopieerd' })).parentElement!;
      expect(line).toHaveTextContent(
        `1 kon niet worden gekopieerd, 1 verwijderd in het oude account, 1 verplaatst. ${STRINGS.nl['finish.step2.blocks']} ${STRINGS.nl['finish.step2.doNotBlock']}`,
      );
    } finally {
      globalThis.localStorage.removeItem('ownpace.locale');
    }
  });

  it("offers force only AFTER the server has said what it would cost", async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 3));
    endOrKeepDataType.mockRejectedValueOnce(
      new PathEndingRefusedError({
        error: 'end_refused',
        refused: 'unresolved_failures',
        count: 3,
        message: '3 item(s) of email could not be migrated and are awaiting a decision.',
        forceable: true,
      }),
    );
    renderScreen();

    fireEvent.click(await screen.findByLabelText(/New mail now arrives at the new provider/));
    // No force option exists yet.
    expect(screen.queryByText(/anyway, and leave these items behind/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: END_MAIL }));
    confirmEnd();

    expect(
      await screen.findByText('3 item(s) of email could not be migrated and are awaiting a decision.'),
    ).toBeInTheDocument();
    // Now it does, with the cost stated above it.
    const force = screen.getByRole('button', { name: 'End copying email anyway, and leave these items behind' });
    // Which waits for the delivery too, should the tick be taken off (2026-12-23).
    const tick = screen.getByLabelText(/New mail now arrives at the new provider/);
    fireEvent.click(tick);
    expect(force).toBeDisabled();
    fireEvent.click(tick);
    endOrKeepDataType.mockResolvedValue({ changed: true, migration: { from: 'active', to: 'done' } });
    fireEvent.click(force);
    await waitFor(() => expect(endOrKeepDataType).toHaveBeenLastCalledWith('acme-mail', 'email', 'end', true));
  });
});

describe('a migration that cannot be finished', () => {
  /** Paused, with its mail as a pass left it: not one item, or half way. */
  const paused = (mail: Partial<StatusReport['mappings'][number]['domains'][number]>): StatusReport => {
    const report = statusReport('paused');
    const [m] = report.mappings;
    return { ...report, mappings: [{ ...m!, domains: [{ ...m!.domains[0]!, ...mail }] }] };
  };

  it('offers nothing for one that was never started', async () => {
    fetchStatus.mockResolvedValue(paused({ state: 'pending', itemsSynced: 0 }));
    renderScreen();

    expect(await screen.findByText(/Never started, so there is nothing to finish/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: END_MAIL })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Keep copying/ })).not.toBeInTheDocument();
  });

  // 2026-12-23: a migration paused at 900 of 3,000 messages was told it was
  // never started, and to remove it.
  it.each([
    ['between two passes', { state: 'in_progress', itemsSynced: 900 }],
    ['once its first copy was in', { state: 'completed', itemsSynced: 3000, lastSyncedAt: '2026-12-01T10:00:00.000Z' }],
  ] as const)('says one paused %s is paused, how it goes on, and nothing of removing it', async (_when, mail) => {
    fetchStatus.mockResolvedValue(paused(mail));
    renderScreen();

    expect(
      await screen.findByText(
        'Paused, so nothing is copied now. Choose Review and start on its page to go on, and finish it here after that.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Never started/)).not.toBeInTheDocument();
    expect(screen.queryByText(/[Rr]emove the migration/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: END_MAIL })).not.toBeInTheDocument();
  });

  it('shows a finished one as finished, with no checklist, and each data type it can keep copying', async () => {
    fetchStatus.mockResolvedValue(statusReport('done'));
    renderScreen();

    expect(await screen.findByText(/Nothing is copied any more/)).toBeInTheDocument();
    expect(screen.queryByText(/Run the check/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: END_MAIL })).not.toBeInTheDocument();
    expect(screen.getByText(STRINGS.en['finish.each.title'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep copying email' })).toBeEnabled();
  });
});

describe('the per-mapping mode (workplan 0019 T5)', () => {
  // Reached as `mappings/:mappingId/finish` in EITHER edition. The lifecycle
  // comes from the queue envelopes themselves — never from `/status`, which
  // the managed edition does not serve — and the checklist's links stay inside
  // the mapping.
  function renderPerMapping(id = 'acme-mail') {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[`/mappings/${id}/finish`]}>
          <Routes>
            <Route path="/mappings/:mappingId/finish" element={<Finish />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('renders the checklist from the queue envelopes and never asks /status', async () => {
    renderPerMapping();

    expect(await screen.findByRole('heading', { name: 'acme-mail' })).toBeInTheDocument();
    expect(screen.getByText(/Run the check/)).toBeInTheDocument();
    expect(fetchStatus).not.toHaveBeenCalled();
    // The queues were asked about THIS mapping, not everything.
    expect(fetchFailures).toHaveBeenCalledWith('acme-mail');
  });

  it('says a migration paused half way is paused, and so where its data types could not be read', async () => {
    fetchFailures.mockResolvedValue({ 'acme-mail': { ...emptyQueue['acme-mail'], migrationStatus: 'paused' } });
    const mail = { domain: 'email', itemsFailed: 0, bytesTransferred: 0, itemsRetrying: 0, itemsNeedingDecision: 0 };
    for (const [read, note] of [
      [() => Promise.resolve({ domains: [{ ...mail, state: 'in_progress', itemsSynced: 900 }] }), /^Paused, so/],
      [() => Promise.resolve({ domains: [{ ...mail, state: 'pending', itemsSynced: 0 }] }), /^Never started/],
      // Not known to be never started, so not told to remove it (hard rule 9).
      [() => Promise.reject(new Error('no')), /^Paused, so/],
    ] as const) {
      fetchMappingDataTypes.mockImplementation(read);
      const { unmount } = renderPerMapping();
      expect(await screen.findByText(note)).toBeInTheDocument();
      unmount();
    }
  });

  it('says neither while its data types are still being read', async () => {
    fetchFailures.mockResolvedValue({ 'acme-mail': { ...emptyQueue['acme-mail'], migrationStatus: 'paused' } });
    fetchMappingDataTypes.mockReturnValue(new Promise(() => {}));
    renderPerMapping();

    expect(await screen.findByRole('heading', { name: 'acme-mail' })).toBeInTheDocument();
    expect(screen.queryByText(/^Never started|^Paused, so/)).not.toBeInTheDocument();
  });

  // Terms §8, no bill beyond twelve months without a confirmation (0189 T21): its mail opens this page.
  it('says that the copying stopped because nobody confirmed it for a year, and how to take it up again here', async () => {
    fetchFailures.mockResolvedValue({ 'acme-mail': { ...emptyQueue['acme-mail'], migrationStatus: 'done' } });
    fetchMappingDataTypes.mockResolvedValue({
      domains: [],
      endings: [{ domain: 'email', phase: 'done', stopped: false, offers: ['keep'] }],
      stoppedUnconfirmed: '2028-03-01',
    });
    renderPerMapping();
    const said = await screen.findByText(/^Stopped on March 1, 2028\./);
    expect(said).toHaveTextContent(
      'You did not confirm this migration for twelve months, so it no longer counts for your plan. What was copied stays. To go on copying, choose Keep copying below.',
    );
    expect(within(said).queryByRole('link')).toBeNull();
  });

  it('offers each data type’s ending from this migration’s own payload', async () => {
    fetchMappingDataTypes.mockResolvedValue({
      domains: [],
      endings: [{ domain: 'file', phase: 'active', stopped: false, offers: ['end', 'keep'] }],
    });
    renderPerMapping();

    expect(await screen.findByRole('button', { name: 'End copying files' })).toBeEnabled();
    expect(fetchMappingDataTypes).toHaveBeenCalledWith('acme-mail');
  });

  it("keeps the checklist's links inside the mapping", async () => {
    renderPerMapping();

    const check = await screen.findByRole('link', { name: /Run the check/ });
    expect(check.getAttribute('href')).toBe('/mappings/acme-mail/verify');
  });

  it('says when no migration with that id answered — not the same as nothing to do', async () => {
    fetchFailures.mockResolvedValue({});
    fetchMoves.mockResolvedValue({});
    fetchDeletions.mockResolvedValue({});
    renderPerMapping('nope');

    expect(await screen.findByText(/No migration with id nope answered/)).toBeInTheDocument();
    expect(screen.queryByText(/Run the check/)).not.toBeInTheDocument();
  });

  it("reports the managed final pass as QUEUED — each edition's temporal shape, said not blurred", async () => {
    requestFinalPass.mockResolvedValue('queued');
    renderPerMapping();

    fireEvent.click(await screen.findByRole('button', { name: /Run a pass now/ }));
    await waitFor(() => expect(requestFinalPass).toHaveBeenCalledWith('acme-mail'));
    // Requested, not finished: the managed pass runs later and lands in the
    // run history (the owner's words, 2026-10-14, for "Queued as a job").
    expect(await screen.findByText(/The pass has been requested/)).toBeInTheDocument();
    expect(screen.getByText(/run history on the migration’s page/)).toBeInTheDocument();
  });
});

describe('the mapping id goes somewhere (0034 T1)', () => {
  it('links the per-mapping heading to the hub', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    renderScreen();

    const link = await screen.findByRole('link', { name: 'acme-mail' });
    expect(link.getAttribute('href')).toBe('/mappings/acme-mail');
  });
});

describe('force is offered only when the refusal explained it (0038 T1)', () => {
  it('a transport failure renders a plain error and a plain retry — NEVER force', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    endOrKeepDataType.mockRejectedValueOnce(new Error('network timeout'));
    renderScreen();

    fireEvent.click(await screen.findByLabelText(/New mail now arrives at the new provider/));
    fireEvent.click(screen.getByRole('button', { name: END_MAIL }));
    confirmEnd();

    expect(await screen.findByText(/network timeout/)).toBeInTheDocument();
    // The missing test the fleet named: clicking force after a timeout would
    // retry with force=true and silently skip the informed-refusal gate.
    expect(screen.queryByText(/anyway, and leave these items behind/)).not.toBeInTheDocument();
    // A plain retry, force=false.
    endOrKeepDataType.mockResolvedValue({ changed: true });
    fireEvent.click(screen.getByRole('button', { name: END_MAIL }));
    confirmEnd();
    await waitFor(() => expect(endOrKeepDataType).toHaveBeenLastCalledWith('acme-mail', 'email', 'end', false));
  });

  it('a refusal force cannot satisfy is said WITHOUT a force button', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    endOrKeepDataType.mockRejectedValueOnce(
      new PathEndingRefusedError({
        error: 'end_refused',
        refused: 'not_running',
        message: 'email is ended or kept once it has started, and it is paused now or has not started yet.',
      }),
    );
    renderScreen();

    fireEvent.click(await screen.findByLabelText(/New mail now arrives at the new provider/));
    fireEvent.click(screen.getByRole('button', { name: END_MAIL }));
    confirmEnd();

    expect(await screen.findByText(/once it has started/)).toBeInTheDocument();
    expect(screen.queryByText(/anyway, and leave these items behind/)).not.toBeInTheDocument();
  });
});

describe('a done mapping keeps its aftermath (0038 T2)', () => {
  it('shows the handover and the take-away links on a done mapping', async () => {
    fetchStatus.mockResolvedValue(statusReport('done'));
    renderScreen();

    expect(await screen.findByText('What remains available')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Verification report' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Run history/ }).getAttribute('href'),
    ).toBe('/mappings/acme-mail');
    // The mail that says it is finished sends the reader here for the report
    // (2026-12-30): the page of it, first in the list, and then its file.
    const remains = within(screen.getByText('What remains available').parentElement!).getAllByRole('listitem');
    expect(within(remains[0]!).getByRole('link', { name: 'The report' })).toHaveAttribute('href', '/mappings/acme-mail/report');
    expect(remains[remains.length - 1]).toHaveTextContent('Download the report');
  });

  it('step 3 failure keeps the server message and stops claiming nothing ran', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    requestFinalPass.mockRejectedValue(new Error('upstream timeout after 30s'));
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: /Run a pass now/ }));

    expect(await screen.findByText(/A pass may still be running/)).toBeInTheDocument();
    expect(screen.getByText('upstream timeout after 30s')).toBeInTheDocument();
    expect(screen.queryByText(/nothing ran/)).not.toBeInTheDocument();
  });
});

describe('the checklist checks what it claims to check (0038 T3)', () => {
  it('step 1 renders PASSED from a done report that can proceed', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    fetchVerifyReport.mockResolvedValue({
      state: 'done',
      startedAt: '2026-08-09T10:00:00Z',
      finishedAt: '2026-08-09T10:05:00Z',
      report: {
        'acme-mail': { overallStatus: 'PASS', canProceedToCutover: true, contentEvidence: 'checked' },
      },
    });
    renderScreen();

    expect(await screen.findByText('The check passed.')).toBeInTheDocument();
    expect(screen.queryByText(/No content was compared/)).not.toBeInTheDocument();
  });

  it('step 1 says WHAT it passed on when no content could be compared', async () => {
    // The last screen before the button nobody can un-press. A green "The
    // check passed." over a run that hashed nothing is the same sentence as a
    // run that compared every sampled item, and the person reading it is about
    // to delete the account the data came from.
    //
    // The verdict does not change — the owner's decision of 2026-09-21 is that
    // count parity still opens the gate — so this is added BESIDE it, in
    // amber, rather than turning the line red.
    fetchStatus.mockResolvedValue(statusReport('active'));
    fetchVerifyReport.mockResolvedValue({
      state: 'done',
      startedAt: '2026-08-09T10:00:00Z',
      finishedAt: '2026-08-09T10:05:00Z',
      report: {
        'acme-mail': { overallStatus: 'PASS', canProceedToCutover: true, contentEvidence: 'none' },
      },
    });
    renderScreen();

    expect(await screen.findByText('The check passed.')).toBeInTheDocument();
    expect(screen.getByText(/No content was compared/)).toBeInTheDocument();
  });

  function renderVerdict(locale: 'en' | 'nl', token: string) {
    globalThis.localStorage.setItem('ownpace.locale', locale);
    fetchStatus.mockResolvedValue(statusReport('active'));
    fetchVerifyReport.mockResolvedValue({
      state: 'done',
      startedAt: '2026-08-09T10:00:00Z',
      finishedAt: '2026-08-09T10:05:00Z',
      report: { 'acme-mail': { overallStatus: token, canProceedToCutover: false } },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <Finish />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
  }

  it.each([
    ['en', 'WARN', 'Passed, with warnings'],
    ['nl', 'WARN', 'Geslaagd, met waarschuwingen'],
    ['en', 'SKIPPED', 'Not checked'],
    ['nl', 'NOT_VERIFIABLE', 'Niet te verifiëren'],
  ] as const)('step 1 says a not-ready verdict in words, in %s, its token %s kept in the title', async (locale, token, word) => {
    // It said the token, `WARN`, after a translated sentence; the owner's
    // answer of 2026-10-18 is the word Verify says, the token to quote. The
    // lead says the result is not enough to finish, not that the check
    // "did not pass": "did not pass: Passed, with warnings" contradicted itself.
    try {
      renderVerdict(locale, token);
      const line = (await screen.findByText(STRINGS[locale]['finish.step1.notPassed'], { exact: false })).closest('p')!;
      expect(line).toHaveTextContent(`${STRINGS[locale]['finish.step1.notPassed']} ${word}`);
      expect(screen.getByText(word)).toHaveAttribute('title', token);
      expect(line).not.toHaveTextContent(token);
      expect(line).not.toHaveTextContent(STRINGS[locale]['finish.step1.failed']);
    } finally {
      globalThis.localStorage.removeItem('ownpace.locale');
    }
  });

  it.each([
    ['en', 'Did not pass'],
    ['nl', 'Niet geslaagd'],
  ] as const)('step 1 says a FAIL once, as a sentence, in %s', async (locale, word) => {
    // "The check did not pass: Did not pass" said it twice.
    try {
      renderVerdict(locale, 'FAIL');
      const said = await screen.findByText(STRINGS[locale]['finish.step1.failed']);
      expect(said).toHaveAttribute('title', 'FAIL');
      const line = said.closest('p')!;
      expect(line.textContent!.startsWith(STRINGS[locale]['finish.step1.failed'])).toBe(true);
      expect(line.textContent).not.toContain(word);
      expect(line).not.toHaveTextContent('FAIL');
      expect(line).not.toHaveTextContent(STRINGS[locale]['finish.step1.notPassed']);
    } finally {
      globalThis.localStorage.removeItem('ownpace.locale');
    }
  });

  it('step 1 says no check has run when none has', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    fetchVerifyReport.mockResolvedValue({ state: 'never-run' });
    renderScreen();

    expect(await screen.findByText('No check has run yet.')).toBeInTheDocument();
  });

  it('a failed moves read surfaces its error — never eternal "Reading…"', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    fetchMoves.mockRejectedValue(new Error('moves table unreachable'));
    renderScreen();

    expect(await screen.findByText(/moves table unreachable/)).toBeInTheDocument();
    expect(screen.getByText(/not the same as nothing waiting/)).toBeInTheDocument();
    expect(screen.queryByText('Reading…')).not.toBeInTheDocument();
    // The End stays usable — the server re-checks anyway.
    expect(screen.getByRole('button', { name: END_MAIL })).toBeInTheDocument();
  });
});


/**
 * THE DATA TYPE THE FINAL PASS LEAVES OUT (workplan 0125 T7).
 *
 * Step 3 promises the new system reflects the old one "as of right now", and
 * a data type switched off after copying is the exception: its copies stay as
 * they were when it stopped. The owner: the Finish checklist names it, *"so
 * nobody finishes believing those copies are current"*.
 */
describe('a stopped data type is named where the final pass is', () => {
  const calendar = (state: 'stopped' | 'skipped' | 'completed', itemsSynced: number) => ({
    domain: 'calendar' as const,
    state,
    itemsSynced,
    itemsFailed: 0,
    bytesTransferred: 0,
    itemsRetrying: 0,
    itemsNeedingDecision: 0,
  });

  function withCalendar(row: ReturnType<typeof calendar>): StatusReport {
    const report = statusReport('active');
    return {
      ...report,
      mappings: [{ ...report.mappings[0]!, domains: [...report.mappings[0]!.domains, row] }],
    };
  }

  it('names it, with how many copies stay as they were', async () => {
    fetchStatus.mockResolvedValue(withCalendar(calendar('stopped', 412)));
    renderScreen();
    expect(
      await screen.findByText(
        'Calendar is stopped and not in this pass. Its 412 copies stay as they were.',
      ),
    ).toBeInTheDocument();
  });

  it('says one copy as one copy', async () => {
    fetchStatus.mockResolvedValue(withCalendar(calendar('stopped', 1)));
    renderScreen();
    expect(
      await screen.findByText('Calendar is stopped and not in this pass. Its one copy stays as it was.'),
    ).toBeInTheDocument();
  });

  for (const [state, synced, what] of [
    ['skipped', 0, 'a data type the migration never had'],
    ['completed', 412, 'one that ran'],
  ] as const) {
    it(`says nothing of ${what}`, async () => {
      fetchStatus.mockResolvedValue(withCalendar(calendar(state, synced)));
      renderScreen();
      await screen.findByText(/Run one final pass/);
      expect(screen.queryByText(/is stopped and not in this pass/)).not.toBeInTheDocument();
    });
  }

  function renderPerMapping(id = 'acme-mail') {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[`/mappings/${id}/finish`]}>
          <Routes>
            <Route path="/mappings/:mappingId/finish" element={<Finish />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('names it in the per-mapping checklist too, from this migration’s own rows', async () => {
    fetchMappingDataTypes.mockResolvedValue({ domains: [calendar('stopped', 7)] });
    renderPerMapping();
    expect(
      await screen.findByText('Calendar is stopped and not in this pass. Its 7 copies stay as they were.'),
    ).toBeInTheDocument();
    expect(fetchMappingDataTypes).toHaveBeenCalledWith('acme-mail');
  });

  // One its owner stopped (0128 T4, slice 3c) is the same exception with a
  // different way back: Resume on the migration's page, not the mapping file.
  it('points one its owner stopped at Resume, and one switched off at switching it back on', async () => {
    fetchMappingDataTypes.mockResolvedValue({
      domains: [
        { ...calendar('stopped', 7), stoppedByOwner: true as const },
        { ...calendar('stopped', 3), domain: 'contact' as const },
      ],
    });
    renderPerMapping();
    expect(await screen.findByText(STRINGS.en['finish.step3.stoppedByYou.why'])).toBeInTheDocument();
    expect(screen.getByText(STRINGS.en['finish.step3.stopped.why'])).toBeInTheDocument();
  });

  it('says it could not read them, rather than implying none is stopped', async () => {
    fetchMappingDataTypes.mockRejectedValue(new Error('the status read timed out'));
    renderPerMapping();
    expect(
      await screen.findByText(/Could not read whether a data type is stopped: the status read timed out/),
    ).toBeInTheDocument();
  });
});

/**
 * A TEST MIGRATION IS NEVER FINISHED (workplan 0162 §2 (e), T3).
 *
 * Its check may pass, and its report carries the marker with
 * `canProceedToCutover: false`: step 1 says why, in the reader's language,
 * from the sentence the Finish door says. Its End and Keep are offered as any
 * data type's, and the managed door refuses them in both languages: the
 * reader's half is shown, with no force.
 */
describe('a test migration on the Finish page (workplan 0162 T3)', () => {
  const NOT_FINISHED = A_TEST_IS_NOT_FINISHED;

  function renderIn(locale: 'en' | 'nl') {
    globalThis.localStorage.setItem('ownpace.locale', locale);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <Finish />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
  }

  afterEach(() => {
    globalThis.localStorage.removeItem('ownpace.locale');
  });

  it.each(['en', 'nl'] as const)('step 1 says it is not finished, in %s, though its check passed', async (locale) => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    fetchVerifyReport.mockResolvedValue({
      state: 'done',
      startedAt: '2026-08-09T10:00:00Z',
      finishedAt: '2026-08-09T10:05:00Z',
      report: {
        'acme-mail': {
          overallStatus: 'PASS',
          canProceedToCutover: false,
          contentEvidence: 'checked',
          testMarker: '[Ownpace-test]',
        },
      },
    });
    renderIn(locale);

    expect(await screen.findByText(NOT_FINISHED[locale], { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(STRINGS[locale]['finish.step1.passed'])).not.toBeInTheDocument();
    expect(screen.queryByText(STRINGS[locale]['finish.step1.notPassed'], { exact: false })).not.toBeInTheDocument();
  });

  it('step 1 says the same passing check passed, without a marker', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    fetchVerifyReport.mockResolvedValue({
      state: 'done',
      startedAt: '2026-08-09T10:00:00Z',
      finishedAt: '2026-08-09T10:05:00Z',
      report: { 'acme-mail': { overallStatus: 'PASS', canProceedToCutover: true, contentEvidence: 'checked' } },
    });
    renderIn('en');

    expect(await screen.findByText(STRINGS.en['finish.step1.passed'])).toBeInTheDocument();
    expect(screen.queryByText(NOT_FINISHED.en, { exact: false })).not.toBeInTheDocument();
  });

  it.each(['en', 'nl'] as const)('an End refused for the test says the %s half, with no force', async (locale) => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    endOrKeepDataType.mockRejectedValueOnce(
      new PathEndingRefusedError({
        error: 'end_refused',
        refused: 'test_migration',
        message: NOT_FINISHED.en,
        messageNl: NOT_FINISHED.nl,
      } as never),
    );
    renderIn(locale);

    fireEvent.click(await screen.findByLabelText(STRINGS[locale]['finish.step4.checkbox']));
    fireEvent.click(
      screen.getByRole('button', { name: locale === 'en' ? END_MAIL : /^Kopiëren van e-mail beëindigen$/ }),
    );
    fireEvent.click(screen.getByRole('button', { name: locale === 'en' ? 'Yes, end copying email' : 'Ja, kopiëren van e-mail beëindigen' }));

    expect(await screen.findByText(NOT_FINISHED[locale])).toBeInTheDocument();
    expect(screen.queryByText(NOT_FINISHED[locale === 'en' ? 'nl' : 'en'])).not.toBeInTheDocument();
    expect(screen.queryByText(/anyway|toch beëindigen/)).not.toBeInTheDocument();
  });
});

describe('only the last 90 days is not switched over (workplan 0170, D8)', () => {
  // The owner, 2026-11-24: "D8: no, not before". While a migration copies only
  // the last 90 days, the server refuses its switch-over, so the page offers
  // none: no step 4, no End or Keep. It says the switch-over comes after Copy
  // everything, and links to where that is chosen. Once broadened, the page is
  // as it was.
  const windowOf = (recentOnly: boolean) => ({
    recentOnly,
    since: recentOnly ? '2026-08-26T00:00:00.000Z' : null,
    in: [],
    copying: [],
  });

  function renderPerMapping(id = 'acme-mail') {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[`/mappings/${id}/finish`]}>
          <Routes>
            <Route path="/mappings/:mappingId/finish" element={<Finish />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  afterEach(() => {
    editionFlag.selfhost = false;
  });

  it('offers no switch-over while recent-only, and links to Copy everything on the migration’s page', async () => {
    fetchMappingDataTypes.mockResolvedValue({ domains: [], endings: MAIL_ENDING.active, window: windowOf(true) });
    renderPerMapping();

    expect(
      await screen.findByText(
        'This migration copies only the last 90 days. Switching over comes after Copy everything.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('4. Copy everything first')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: "Copy everything is on the migration's page." });
    expect(link.getAttribute('href')).toBe('/mappings/acme-mail');
    // No switch-over, in any of its forms.
    expect(screen.queryByRole('button', { name: END_MAIL })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Keep copying/ })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(/End or keep copying each data type/)).toBeNull();
  });

  it('is the page as it was once broadened', async () => {
    fetchMappingDataTypes.mockResolvedValue({ domains: [], endings: MAIL_ENDING.active, window: windowOf(false) });
    renderPerMapping();

    expect(await screen.findByRole('button', { name: END_MAIL })).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toBeInTheDocument();
    expect(screen.getByText(/5\. End or keep copying each data type/)).toBeInTheDocument();
    expect(screen.queryByText(/Switching over comes after Copy everything/)).toBeNull();
    expect(document.querySelector('[data-finish-recent-only]')).toBeNull();
  });

  it('links the appliance to its guide’s section on the mapping file, in per-mapping mode', async () => {
    editionFlag.selfhost = true;
    fetchMappingDataTypes.mockResolvedValue({ domains: [], endings: MAIL_ENDING.active, window: windowOf(true) });
    renderPerMapping();

    const link = await screen.findByRole('link', { name: 'How to copy everything on a self-hosted appliance' });
    expect(link.getAttribute('href')).toBe('/docs/start#self-hosted');
    expect(screen.queryByRole('button', { name: END_MAIL })).toBeNull();
  });

  it('reads the window from /status in the whole-appliance mode', async () => {
    fetchStatus.mockResolvedValue({
      ...statusReport('active'),
      mappings: [{ ...statusReport('active').mappings[0]!, window: windowOf(true) }],
    });
    renderScreen();

    const link = await screen.findByRole('link', { name: 'How to copy everything on a self-hosted appliance' });
    expect(link.getAttribute('href')).toBe('/docs/start#self-hosted');
    expect(screen.queryByRole('button', { name: END_MAIL })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  /**
   * PAST ITS CUTOVER (2026-12-23): the server offers its data types neither
   * End nor Keep, for the same reason, and the list stood there with no press
   * and no word on why.
   */
  describe('past its cutover, says why no data type has a press', () => {
    const past = (lifecycle: 'done' | 'continuous') => {
      const endings = MAIL_ENDING[lifecycle].map((e) => ({ ...e, offers: [] }));
      fetchFailures.mockResolvedValue({ 'acme-mail': { ...emptyQueue['acme-mail'], migrationStatus: lifecycle } });
      fetchMappingDataTypes.mockResolvedValue({ domains: [], endings, window: windowOf(true) });
      fetchStatus.mockResolvedValue({
        ...statusReport(lifecycle, 0, endings),
        mappings: [{ ...statusReport(lifecycle, 0, endings).mappings[0]!, window: windowOf(true) }],
      });
    };
    const box = () => document.querySelector('[data-finish-recent-only]') as HTMLElement;

    it('in the lane: Copy everything comes first, with where it is', async () => {
      past('continuous');
      renderPerMapping();
      expect(
        await screen.findByText('This migration copies only the last 90 days. Ending it comes after Copy everything.'),
      ).toBeInTheDocument();
      expect(within(box()).getByRole('link')).toHaveAttribute('href', '/mappings/acme-mail');
      expect(screen.queryByRole('button', { name: END_MAIL })).toBeNull();
    });

    it('in the lane on the appliance: the guide’s section on its mapping file', async () => {
      editionFlag.selfhost = true;
      past('continuous');
      renderScreen();
      await screen.findByText(/Ending it comes after Copy everything/);
      expect(within(box()).getByRole('link')).toHaveAttribute('href', '/docs/start#self-hosted');
    });

    it('finished: it copies nothing more, so everything takes a new migration, and no link to press', async () => {
      past('done');
      renderPerMapping();
      expect(
        await screen.findByText(
          'This migration finished with only the last 90 days. To copy everything, start a new migration.',
        ),
      ).toBeInTheDocument();
      expect(within(box()).queryByRole('link')).toBeNull();
      expect(STRINGS.nl['finish.recentOnly.done']).toBe(
        'Deze migratie is afgerond met alleen de afgelopen 90 dagen. Begin een nieuwe migratie om alles te kopiëren.',
      );
    });

    it('says nothing of it once broadened: the presses are there', async () => {
      fetchFailures.mockResolvedValue({ 'acme-mail': { ...emptyQueue['acme-mail'], migrationStatus: 'continuous' } });
      fetchMappingDataTypes.mockResolvedValue({ domains: [], endings: MAIL_ENDING.continuous, window: windowOf(false) });
      renderPerMapping();
      expect(await screen.findByRole('button', { name: END_MAIL })).toBeInTheDocument();
      expect(box()).toBeNull();
    });
  });

  it('says it in Dutch to a Dutch reader', async () => {
    globalThis.localStorage.setItem('ownpace.locale', 'nl');
    try {
      fetchMappingDataTypes.mockResolvedValue({ domains: [], endings: MAIL_ENDING.active, window: windowOf(true) });
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <LocaleProvider>
          <QueryClientProvider client={qc}>
            <MemoryRouter initialEntries={['/mappings/acme-mail/finish']}>
              <Routes>
                <Route path="/mappings/:mappingId/finish" element={<Finish />} />
              </Routes>
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );

      expect(
        await screen.findByText('Deze migratie kopieert alleen de afgelopen 90 dagen. Overstappen komt na Alles kopiëren.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Alles kopiëren staat op de pagina van de migratie.' })).toBeInTheDocument();
    } finally {
      globalThis.localStorage.removeItem('ownpace.locale');
    }
  });
});

/**
 * SWITCHING OVER, SAID WHERE IT HAPPENS (workplan 0189 T1; the review of
 * 2026-12-27, F19 to F21).
 *
 * For weeks a card says *Ready to switch*. On the page where it happens no
 * button said the word, and the two that did the work were named after the
 * machinery: *End email* reads as ending the mail to somebody afraid of losing
 * it. A data type could be ended while its check had failed or had never run,
 * and the question was the same sentence as after a pass. After the press one
 * grey word changed, at the moment of greatest doubt.
 *
 * So the page says what switching over means before its first step. Each
 * press names what it ends or keeps: the copying. The question says when the
 * check did not pass, runs or never ran, and the yes is then *End copying …
 * anyway*, outlined and not filled: said, and not blocked (the owner,
 * 2026-12-27). And an ending says what stays and what is left to do.
 */
describe('switching over, said where it happens (workplan 0189 T1)', () => {
  const PASSED_CHECK = {
    state: 'done',
    startedAt: '2026-12-27T10:00:00Z',
    finishedAt: '2026-12-27T10:05:00Z',
    report: { 'acme-mail': { overallStatus: 'PASS', canProceedToCutover: true, contentEvidence: 'checked' } },
  } as const;
  const report = (overallStatus: string) => ({
    ...PASSED_CHECK,
    report: { 'acme-mail': { overallStatus, canProceedToCutover: false } },
  });
  const CALENDAR: PathEndingChoice[] = [{ domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] }];

  function renderIn(locale: 'en' | 'nl') {
    globalThis.localStorage.setItem('ownpace.locale', locale);
    return render(
      <LocaleProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter>
            <Finish />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
  }
  afterEach(() => {
    globalThis.localStorage.removeItem('ownpace.locale');
  });

  it.each([
    [
      'en',
      'What switching over means',
      'You start using the new account. From then on the apps on the phone and the computer point at the new provider. ' +
        'Nothing is deleted in the old account, and it keeps working until you close it yourself. ' +
        'Take as long as you like between the steps.',
    ],
    [
      'nl',
      'Wat overstappen betekent',
      'U gaat het nieuwe account gebruiken. Vanaf dan wijzen de apps op de telefoon en de computer naar de nieuwe aanbieder. ' +
        'In het oude account wordt niets verwijderd, en het blijft werken tot u het zelf opzegt. ' +
        'Neem tussen de stappen zo veel tijd als u wilt.',
    ],
  ] as const)('says what switching over means before the first step, in %s', async (locale, title, body) => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    const { container } = renderIn(locale);

    const box = (await screen.findByText(title)).closest('[data-finish-switch]')!;
    expect(box).toHaveTextContent(body);
    // Before the first step, and once on the page.
    const steps = container.querySelector('ol')!;
    expect(box.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelectorAll('[data-finish-switch]')).toHaveLength(1);
  });

  it('does not explain switching over to a migration that is finished', async () => {
    fetchStatus.mockResolvedValue(statusReport('done'));
    renderIn('en');
    await screen.findByText(STRINGS.en['finish.each.title']);
    expect(screen.queryByText('What switching over means')).toBeNull();
  });

  it.each([
    ['en', 'End copying calendar', 'Keep copying calendar', 'Yes, end copying calendar'],
    ['nl', 'Kopiëren van agenda beëindigen', 'Agenda blijven kopiëren', 'Ja, kopiëren van agenda beëindigen'],
  ] as const)('names each press after what it does to the copying, in %s', async (locale, end, keep, yes) => {
    fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
    fetchVerifyReport.mockResolvedValue(PASSED_CHECK);
    renderIn(locale);

    fireEvent.click(await screen.findByRole('button', { name: end }));
    expect(screen.getByRole('button', { name: keep })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: yes })).toBeInTheDocument();
    // Nothing on the page still ends "the calendar" itself.
    expect(screen.queryByRole('button', { name: /^(End calendar|Agenda beëindigen)$/ })).toBeNull();
  });

  describe('a data type ended while its check is not a pass (F20)', () => {
    const SAYS = {
      noRun: {
        en: 'No check has run yet, so nobody has compared the two accounts. Run the check first (step 1).',
        nl: 'Er is nog geen verificatie uitgevoerd. Niemand heeft de twee accounts dus vergeleken. Voer eerst de verificatie uit (stap 1).',
      },
      running: {
        en: 'A check is running now, so nobody has compared the two accounts yet. Wait for its result (step 1).',
        nl: 'Er loopt nu een verificatie. De twee accounts zijn dus nog niet vergeleken. Wacht op de uitkomst (stap 1).',
      },
      failed: {
        en: 'The last check did not pass. Look at what it found first (step 1). If you end the copying now, whatever did not arrive stays only in the old account.',
        nl: 'De laatste verificatie is niet geslaagd. Bekijk eerst wat er is gevonden (stap 1). Beëindigt u het kopiëren nu, dan staat wat niet is aangekomen alleen nog in het oude account.',
      },
      notEnough: {
        en: 'The result of the last check is not enough to finish yet. Look at what it found first (step 1). If you end the copying now, whatever did not arrive stays only in the old account.',
        nl: 'De uitkomst van de laatste verificatie is nog niet genoeg om af te ronden. Bekijk eerst wat er is gevonden (stap 1). Beëindigt u het kopiëren nu, dan staat wat niet is aangekomen alleen nog in het oude account.',
      },
    } as const;
    const CHECKS = {
      noRun: { state: 'never-run' },
      running: { state: 'running', startedAt: '2026-12-27T10:00:00Z' },
      failed: report('FAIL'),
      // Passed, with warnings, under the score finishing needs: "did not pass" would contradict it.
      notEnough: report('WARN'),
    } as const;

    for (const locale of ['en', 'nl'] as const) {
      it.each(Object.keys(SAYS) as Array<keyof typeof SAYS>)(
        `says so in the question and makes the yes an "anyway", in ${locale}: %s`,
        async (which) => {
          fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
          fetchVerifyReport.mockResolvedValue(CHECKS[which]);
          endOrKeepDataType.mockResolvedValue({ changed: true });
          renderIn(locale);

          const end = locale === 'en' ? 'End copying calendar' : 'Kopiëren van agenda beëindigen';
          const anyway = locale === 'en' ? 'End copying calendar anyway' : 'Kopiëren van agenda toch beëindigen';
          // The check's own answer is in before the question is opened.
          await screen.findByText(STRINGS[locale][which === 'running' ? 'finish.step1.running' : which === 'noRun' ? 'finish.step1.noRun' : which === 'failed' ? 'finish.step1.failed' : 'finish.step1.notPassed'], { exact: false });
          fireEvent.click(screen.getByRole('button', { name: end }));

          const warning = screen.getByText(SAYS[which][locale]);
          expect(warning).toBeVisible();
          // The yes says that it goes against the check, and is outlined, not filled.
          const yes = screen.getByRole('button', { name: anyway });
          expect(yes.className).toMatch(/border-amber-600/);
          expect(yes.className).not.toMatch(/bg-blue-700/);
          expect(screen.queryByRole('button', { name: /^(Yes, end copying calendar|Ja, kopiëren van agenda beëindigen)$/ })).toBeNull();
          // What ends and what stays is still said under it.
          expect(warning.closest('div')).toHaveTextContent(locale === 'en' ? 'You cannot undo this.' : 'U kunt dit niet ongedaan maken.');

          // Said, and not blocked (the owner, 2026-12-27): the press goes through.
          fireEvent.click(yes);
          await waitFor(() => expect(endOrKeepDataType).toHaveBeenCalledWith('acme-mail', 'calendar', 'end', false));
        },
      );
    }

    it('says nothing of the check, and keeps the plain yes, after a check that passed', async () => {
      fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
      fetchVerifyReport.mockResolvedValue(PASSED_CHECK);
      renderIn('en');

      await screen.findByText('The check passed.');
      fireEvent.click(screen.getByRole('button', { name: 'End copying calendar' }));
      for (const said of Object.values(SAYS)) expect(screen.queryByText(said.en)).toBeNull();
      const yes = screen.getByRole('button', { name: 'Yes, end copying calendar' });
      expect(yes.className).toMatch(/bg-blue-700/);
      expect(screen.queryByRole('button', { name: /anyway/ })).toBeNull();
    });

    it('says nothing of a check it could not read: not known is not failed', async () => {
      fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
      fetchVerifyReport.mockRejectedValue(new Error('report unreachable'));
      renderIn('en');

      await screen.findByText(/Could not read the check status/);
      fireEvent.click(screen.getByRole('button', { name: 'End copying calendar' }));
      for (const said of Object.values(SAYS)) expect(screen.queryByText(said.en)).toBeNull();
      expect(screen.getByRole('button', { name: 'Yes, end copying calendar' })).toBeInTheDocument();
    });

    it('asks nothing of the check where a test migration is never finished', async () => {
      fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
      fetchVerifyReport.mockResolvedValue({
        ...PASSED_CHECK,
        report: { 'acme-mail': { overallStatus: 'PASS', canProceedToCutover: false, testMarker: '[OP-TEST]' } },
      });
      renderIn('en');

      await screen.findByText(A_TEST_IS_NOT_FINISHED.en, { exact: false });
      fireEvent.click(screen.getByRole('button', { name: 'End copying calendar' }));
      for (const said of Object.values(SAYS)) expect(screen.queryByText(said.en)).toBeNull();
    });
  });

  describe('after the press (F21)', () => {
    it.each([
      [
        'en',
        'Finished. Nothing is copied any more, and nothing more is reported for this migration. The old account is as it was. Ownpace deleted nothing there.',
        'Three things are still yours to do for mail. Tell people the new address. Set up the mail app on the phone and the computer. Leave forwarding on for a while.',
        'Do not close the old account yet. Wait until you are sure that nothing is missing. Ownpace can still read it until you take that access back. The report says how.',
      ],
      [
        'nl',
        'Afgerond. Er wordt niets meer gekopieerd, en over deze migratie wordt niets meer gemeld. Het oude account is zoals het was. Ownpace heeft daar niets verwijderd.',
        'Voor e-mail doet u zelf nog drie dingen. Geef het nieuwe adres door. Stel de mail-app op de telefoon en de computer in. Laat het doorsturen nog een tijd aanstaan.',
        'Zeg het oude account nog niet op. Wacht tot u zeker weet dat er niets ontbreekt. Ownpace kan het nog lezen tot u die toegang intrekt. In het rapport staat hoe.',
      ],
    ] as const)('a finished migration says what stays, what is left to do, and not to close the old account yet, in %s', async (locale, note, mail, oldAccount) => {
      fetchStatus.mockResolvedValue(statusReport('done'));
      renderIn(locale);

      expect(await screen.findByText(note)).toBeInTheDocument();
      expect(screen.getByText(mail)).toBeInTheDocument();
      expect(screen.getByText(oldAccount)).toBeInTheDocument();
      // The report that says how is on the same page.
      expect(screen.getByText(STRINGS[locale]['finish.aftermath.title'])).toBeInTheDocument();
    });

    it('says nothing of mail to a finished migration that carried none', async () => {
      fetchStatus.mockResolvedValue(
        statusReport('done', 0, [{ domain: 'file', phase: 'done', stopped: false, offers: ['keep'] }]),
      );
      renderIn('en');

      await screen.findByText(/Do not close the old account yet/);
      expect(screen.queryByText(/still yours to do for mail/)).toBeNull();
    });

    it.each([
      ['en', 'Copying email has ended. What was copied stays, and nothing was deleted in the old account.'],
      ['nl', 'Het kopiëren van e-mail is beëindigd. Wat gekopieerd is, blijft staan, en in het oude account is niets verwijderd.'],
    ] as const)('a data type whose copying has ended says so under its row while another goes on, in %s', async (locale, ended) => {
      fetchStatus.mockResolvedValue(
        statusReport('active', 0, [
          { domain: 'email', phase: 'done', stopped: false, offers: ['keep'] },
          { domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] },
        ]),
      );
      renderIn(locale);

      const said = await screen.findByText(ended);
      const row = said.closest('li')!;
      expect(within(row).getByText(STRINGS[locale]['finish.ending.phase.done'])).toBeInTheDocument();
      // And only under the one that ended.
      expect(screen.getAllByText(ended)).toHaveLength(1);
    });
  });
});

/**
 * A QUESTION THAT IS HEARD BEFORE ITS YES (workplan 0189 T17, finding F35).
 *
 * The first press took its own button away and drew the question under the
 * row. Focus was on the button that went, so it fell to the top of the page,
 * and nothing said the question: a screen-reader user could reach *Yes, end
 * copying email* without having heard *You cannot undo this.* After the yes
 * the question went the same way, and the page said that it worked to nobody.
 *
 * Built as the question on *Close this organisation* is. The question takes
 * focus when it is asked, and is named by what it says. *Not now* gives focus
 * back to the button that asked. After the yes focus goes to what the page now
 * says: the data type's line, or the migration's own line once it is finished.
 * A refusal and a failure are alerts. And the yes keeps focus while it works.
 */
describe('a question that is heard before its yes (0189 T17, F35)', () => {
  const CALENDAR: PathEndingChoice[] = [{ domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] }];
  const ASKS =
    'This ends the copying of calendar from the old account. Nothing is deleted, in the old account or in the new ' +
    'one. What still arrives in the old account stays there. You cannot undo this. What you can do later is ' +
    'choose Keep copying calendar. Then new items come across again, and changes to items already copied do not.';
  const NO_CHECK = 'No check has run yet, so nobody has compared the two accounts. Run the check first (step 1).';

  it('End’s question takes focus when it is asked, named by all that it says', async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'End copying calendar' }));
    const question = screen.getByRole('group', { name: ASKS });
    expect(question).toHaveFocus();
    // The yes and the way out are inside it, after what it says.
    expect(within(question).getByRole('button', { name: 'Yes, end copying calendar' })).toBeInTheDocument();
    expect(within(question).getByRole('button', { name: STRINGS.en['lane.cancel'] })).toBeInTheDocument();
  });

  it('says what the check said first, where the yes goes against it', async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
    fetchVerifyReport.mockResolvedValue({ state: 'never-run' });
    renderScreen();

    await screen.findByText(STRINGS.en['finish.step1.noRun'], { exact: false });
    fireEvent.click(screen.getByRole('button', { name: 'End copying calendar' }));
    const question = screen.getByRole('group', { name: `${NO_CHECK} ${ASKS}` });
    expect(question).toHaveFocus();
    expect(within(question).getByRole('button', { name: 'End copying calendar anyway' })).toBeInTheDocument();
  });

  it('Keep’s question takes focus too, named by what staying costs', async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Keep copying calendar' }));
    const question = screen.getByRole('group', { name: STRINGS.en['lane.intro'] });
    expect(question).toHaveFocus();
    expect(within(question).getByRole('button', { name: STRINGS.en['lane.confirm'] })).toBeInTheDocument();
  });

  it.each([
    ['End copying calendar', /You cannot undo this/],
    ['Keep copying calendar', STRINGS.en['lane.intro']],
  ] as const)('Not now gives focus back to %s, which asked', async (asked, question) => {
    fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: asked }));
    expect(screen.getByRole('group', { name: question })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: STRINGS.en['lane.cancel'] }));
    expect(screen.queryByRole('group', { name: question })).toBeNull();
    expect(screen.getByRole('button', { name: asked })).toHaveFocus();
  });

  it('one question at a time: asking the other moves focus into it', async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'End copying calendar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep copying calendar' }));
    expect(screen.getByRole('group', { name: STRINGS.en['lane.intro'] })).toHaveFocus();
    expect(screen.queryByText(/You cannot undo this/)).toBeNull();
  });

  it('after the yes the data type’s own line takes focus, with what happened, while another goes on', async () => {
    const before: PathEndingChoice[] = [
      { domain: 'email', phase: 'active', stopped: false, offers: ['end', 'keep'] },
      { domain: 'calendar', phase: 'active', stopped: false, offers: ['end', 'keep'] },
    ];
    const after: PathEndingChoice[] = [before[0]!, { domain: 'calendar', phase: 'done', stopped: false, offers: ['keep'] }];
    fetchStatus.mockResolvedValue(statusReport('active', 0, before));
    endOrKeepDataType.mockImplementation(async () => {
      // From the press on, the page reads a calendar whose copying has ended.
      fetchStatus.mockResolvedValue(statusReport('active', 0, after));
      return { changed: true };
    });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'End copying calendar' }));
    confirmEnd('calendar');

    // The sentence that says what happened, which names the data type itself.
    const ended = await screen.findByText('Copying calendar has ended. What was copied stays, and nothing was deleted in the old account.');
    await waitFor(() => expect(ended).toHaveFocus());
    expect(screen.queryByText(/You cannot undo this/)).toBeNull();
  });

  it('after a yes that keeps a data type copying, its name with what it is now takes focus', async () => {
    const after: PathEndingChoice[] = [{ domain: 'calendar', phase: 'continuous', stopped: false, offers: ['end'] }];
    fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
    endOrKeepDataType.mockImplementation(async () => {
      fetchStatus.mockResolvedValue(statusReport('continuous', 0, after));
      return { changed: true };
    });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Keep copying calendar' }));
    fireEvent.click(screen.getByRole('button', { name: STRINGS.en['lane.confirm'] }));

    const now = await screen.findByText(STRINGS.en['finish.ending.phase.continuous']);
    const line = now.parentElement!;
    await waitFor(() => expect(line).toHaveFocus());
    // One element, so that both are read: the data type and what it is now.
    expect(line).toHaveTextContent(`Calendar${STRINGS.en['finish.ending.phase.continuous']}`);
    expect(line).not.toHaveAttribute('role');
  });

  it('after a yes that finished the migration, the line that says so takes focus', async () => {
    fetchStatus.mockResolvedValue(statusReport('active'));
    endOrKeepDataType.mockImplementation(async () => {
      fetchStatus.mockResolvedValue(statusReport('done'));
      return { changed: true, migration: { from: 'active', to: 'done' } };
    });
    renderScreen();

    fireEvent.click(await screen.findByLabelText(/New mail now arrives at the new provider/));
    fireEvent.click(screen.getByRole('button', { name: END_MAIL }));
    confirmEnd();

    const finished = await screen.findByText(STRINGS.en['finish.note.done']);
    await waitFor(() => expect(finished).toHaveFocus());
    // What is left to do stands right under it.
    expect(screen.getByText(/Do not close the old account yet/)).toBeInTheDocument();
  });

  it('opens on a finished migration without taking focus: nobody pressed', async () => {
    fetchStatus.mockResolvedValue(statusReport('done'));
    renderScreen();

    const finished = await screen.findByText(STRINGS.en['finish.note.done']);
    expect(finished).not.toHaveFocus();
    expect(document.body).toHaveFocus();
  });

  it('a refusal is an alert, and focus goes back to the button that asked', async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
    endOrKeepDataType.mockRejectedValue(
      new PathEndingRefusedError({
        error: 'path_ending_refused',
        refused: 'failures_open',
        message: '2 items still need your decision. Ending now leaves them uncopied.',
        forceable: true,
        count: 2,
      }),
    );
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'End copying calendar' }));
    confirmEnd('calendar');

    const refusal = await screen.findByRole('alert');
    expect(refusal).toHaveTextContent('2 items still need your decision. Ending now leaves them uncopied.');
    await waitFor(() => expect(screen.getByRole('button', { name: 'End copying calendar' })).toHaveFocus());
  });

  it('a failure is an alert, with the server’s words', async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
    endOrKeepDataType.mockRejectedValue(new Error('The service could not be reached.'));
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'End copying calendar' }));
    confirmEnd('calendar');

    const failure = await screen.findByRole('alert');
    expect(failure).toHaveTextContent(STRINGS.en['finish.ending.failed']);
    await waitFor(() => expect(screen.getByRole('button', { name: 'End copying calendar' })).toHaveFocus());
  });

  it('the yes keeps focus while it works, and a second press sends nothing', async () => {
    fetchStatus.mockResolvedValue(statusReport('active', 0, CALENDAR));
    let land: (answer: { changed: boolean }) => void = () => undefined;
    endOrKeepDataType.mockReturnValue(new Promise((resolve) => (land = resolve)));
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'End copying calendar' }));
    const yes = screen.getByRole('button', { name: 'Yes, end copying calendar' });
    yes.focus();
    fireEvent.click(yes);
    await waitFor(() => expect(yes).toHaveAttribute('aria-disabled', 'true'));
    // Not `disabled`: a browser takes focus from a button that is.
    expect(yes).toBeEnabled();
    expect(yes).toHaveFocus();
    fireEvent.click(yes);
    expect(endOrKeepDataType).toHaveBeenCalledTimes(1);
    land({ changed: true });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Yes, end copying calendar' })).toBeNull());
  });
});
