// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * One migration's hub (workplan 0019 T4).
 *
 * The links ARE the deliverable: before this page, every per-mapping operating
 * screen was reachable only by typing an address. So these tests pin the five
 * destinations — and that the links survive the detail read failing, because
 * navigation degrading to a dead end would recreate the problem.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AxiosError } from 'axios';
import { ADDRESS_TABLE_MOVED, addressTablePressDigest } from '@openmig/shared';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';

const {
  mappingApiGet,
  mappingRenameMock,
  mappingPauseMock,
  mappingVisitMock,
  mappingCopyEverythingMock,
  mappingDiscoveryMock,
  fetchAllDiscoveryMock,
  fetchRunsMock,
  fetchStatusMock,
  fetchAttentionMock,
  fetchProgressMock,
  addressTableMock,
  applyHereMock,
  editionFlag,
} = vi.hoisted(() => ({
  addressTableMock: vi.fn(),
  applyHereMock: vi.fn(),
  mappingApiGet: vi.fn(),
  mappingRenameMock: vi.fn(),
  mappingPauseMock: vi.fn(),
  mappingVisitMock: vi.fn(),
  mappingCopyEverythingMock: vi.fn(),
  mappingDiscoveryMock: vi.fn(),
  fetchAllDiscoveryMock: vi.fn(),
  fetchRunsMock: vi.fn(),
  fetchStatusMock: vi.fn(),
  fetchAttentionMock: vi.fn(),
  fetchProgressMock: vi.fn(),
  editionFlag: { selfhost: false },
}));

vi.mock('../services/mapping-service', () => ({
  mappingApi: {
    get: mappingApiGet,
    getDiscovery: mappingDiscoveryMock,
    rename: mappingRenameMock,
    pause: mappingPauseMock,
    recordVisit: mappingVisitMock,
    copyEverything: mappingCopyEverythingMock,
  },
}));

// VITE_EDITION is baked in by vite `define` (edition.unit.test.ts explains why
// stubbing the env at runtime cannot work), so component-level edition tests
// mock the module — the edition helpers keep their own pure tests.
vi.mock('../services/edition', () => ({
  isSelfHost: () => editionFlag.selfhost,
}));

// The runs panel has its own tests (RunsPanel.unit.test.tsx); here it only
// needs to not fetch over the network while the hub's links are asserted.
vi.mock('../services/operating-service', () => ({
  fetchRuns: fetchRunsMock,
  fetchStatus: fetchStatusMock,
  // The steps' counts (0154 T4): what waits in each queue.
  fetchAttention: fetchAttentionMock,
  // What the count found, for how long before the first pass (0154 T3 (a)).
  fetchAllDiscovery: fetchAllDiscoveryMock,
  // The links panel asks whose migration this is, since a link is the
  // person's (0153 T5 (b)): nobody's, here.
  fetchPeople: vi.fn().mockResolvedValue({ people: [], unassigned: [] }),
  createPerson: vi.fn(),
  addMigrationToPerson: vi.fn(),
}));

// The organisation's address changes (0168 §6.3): none, unless a test says.
// The press digest is the service's own, so a test can say which one is sent.
vi.mock('../services/address-change-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/address-change-service.ts')>()),
  fetchAddressChanges: addressTableMock,
  applyAddressChangesHere: applyHereMock,
}));

// And the check, from the progress read a person's lines read (0154 T1 (b)).
vi.mock('../services/progress-service', () => ({ fetchProgress: fetchProgressMock }));

import MappingDetail, {
  progressRefetchInterval,
  PROGRESS_POLL_ACTIVE_MS,
  PROGRESS_POLL_IDLE_MS,
} from './MappingDetail.tsx';

/**
 * A detail payload the way the route actually answers one.
 *
 * The fixtures here were minimal — `{name, status}` and whatever the test under
 * it looked at — which was fine while the page read only those. It stopped
 * being fine when the page grew the export-policy panel (0125 T3): that asks
 * what the migration CARRIES, and `syncConfig` is a field `MappingSchema`
 * requires, so no real payload can arrive without it. A double thinner than the
 * schema is the test's defect and not the page's, and it shows up as a crash in
 * a screen that works.
 */
function aMapping(overrides: Record<string, unknown> = {}) {
  return {
    id: 'acme-mail',
    name: 'Acme mail',
    status: 'active',
    sourceType: 'imap',
    targetType: 'jmap',
    sourceConfig: {},
    targetConfig: {},
    syncConfig: { domains: ['email'] },
    domainStatus: [],
    ...overrides,
  };
}

function renderHub(id = 'acme-mail', qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/mappings/${id}`]}>
        <Routes>
          <Route path="/mappings/:id" element={<MappingDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** What waits on this migration, as the server answers `?all=true`: listed, with nothing waiting unless given. */
const attention = (over: Record<string, unknown> = {}) => ({
  mappings: [
    {
      mappingId: 'acme-mail',
      pendingDecisions: 0,
      deletionsWaiting: 0,
      movesWaiting: 0,
      failuresWaiting: 0,
      readyForCutover: false,
      autoApplied: 0,
      sharingOpen: 0,
      ...over,
    },
  ],
});

beforeEach(() => {
  vi.clearAllMocks();
  editionFlag.selfhost = false;
  mappingApiGet.mockResolvedValue(aMapping());
  mappingVisitMock.mockResolvedValue(undefined);
  fetchStatusMock.mockResolvedValue({ status: 'ok', mappings: [] });
  fetchAttentionMock.mockResolvedValue(attention());
  fetchProgressMock.mockResolvedValue({ mappings: [{ mappingId: 'acme-mail', domains: [], check: { state: 'not_run' } }] });
  mappingDiscoveryMock.mockResolvedValue({ mappingId: 'acme-mail', discovered: false, domains: [] });
  fetchAllDiscoveryMock.mockResolvedValue({});
  fetchRunsMock.mockResolvedValue({ runs: [] });
  addressTableMock.mockResolvedValue({ rows: [], door: 'api', file: null });
  applyHereMock.mockResolvedValue({});
});

const step = (key: string) => document.querySelector(`[data-step="${key}"]`) as HTMLElement;

describe('the per-mapping navigation', () => {
  it('links every operating screen for THIS mapping, in the cutover order', async () => {
    renderHub();

    // Numbered since 0034 T4 — the list IS the cutover sequence and says so,
    // and since 0154 T4 it is one list with a person's page.
    expect(await screen.findByRole('heading', { name: 'Before you switch' })).toBeInTheDocument();
    expect(screen.getByText('Work them from the top, in this order.')).toBeInTheDocument();
    const keys = [...document.querySelectorAll('[data-step]')].map((el) => el.getAttribute('data-step'));
    expect(keys).toEqual(['deletions', 'moves', 'failures', 'sharing', 'check', 'confirmed', 'finish']);
    expect(step('deletions').textContent).toMatch(/^1\.Deletions/);
    expect(step('finish').textContent).toMatch(/^7\.Finish/);
    const expected: Record<string, string> = {
      Deletions: '/mappings/acme-mail/deletions',
      Moves: '/mappings/acme-mail/moves',
      Failures: '/mappings/acme-mail/failures',
      Check: '/mappings/acme-mail/verify',
      Sharing: '/mappings/acme-mail/sharing',
      Confirmed: '/mappings/acme-mail/confirmed',
      Finish: '/mappings/acme-mail/finish',
    };
    for (const [name, href] of Object.entries(expected)) {
      const link = screen.getByRole('link', { name });
      expect(link.getAttribute('href')).toBe(href);
    }
  });

  it('shows the mapping name when the detail read succeeds', async () => {
    renderHub();
    expect(await screen.findByRole('heading', { name: 'Acme mail' })).toBeInTheDocument();
    // The report, as a page and as a download (0154 T5).
    expect(screen.getByRole('link', { name: 'The report →' })).toHaveAttribute('href', '/mappings/acme-mail/report');
    expect(screen.getByRole('button', { name: 'Download the report' })).toBeInTheDocument();
  });

  it('keeps every link working when the detail read fails — navigation never dead-ends', async () => {
    mappingApiGet.mockRejectedValue(new Error('boom'));
    renderHub();

    expect(
      await screen.findByText(/Could not read this migration's details/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Finish/ }).getAttribute('href')).toBe(
      '/mappings/acme-mail/finish',
    );
  });
});

/**
 * A PAGE THAT CANNOT BE READ SAYS WHICH CAUSE (workplan 0189 T16, finding F33).
 *
 * *"Could not read this migration's details. Try again"* was said for three
 * things that ask three different things of the reader. A migration that is
 * not there: nothing to try again, and the page went on offering its report,
 * its rename and its seven steps. A fault of ours: the server's sentence has a
 * reference to quote, and the page dropped it. No network: the reader's own
 * connection, and nothing said so.
 */
describe('a page that cannot be read says which cause (0189 T16, F33)', () => {
  /** A refusal as the door answers it. */
  const refused = (status: number, body: Record<string, unknown>) => {
    const err = new AxiosError(`Request failed with status code ${status}`);
    Object.assign(err, { response: { status, data: body } });
    return err;
  };
  const NOT_HERE = refused(404, {
    error: 'migration_not_found',
    message: 'There is no such migration here.',
    messageNl: 'Deze migratie bestaat hier niet.',
  });

  it('a migration that is not here: says that, with the way back, and offers nothing of it', async () => {
    mappingApiGet.mockRejectedValue(NOT_HERE);
    renderHub();

    expect(
      await screen.findByText(
        'This migration is not here. It may have been deleted, or it belongs to another organisation. Nothing was changed.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Migrations' })).toHaveAttribute('href', '/mappings');
    // Nothing to try again, and nothing of a migration that is not there.
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'The report →' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Download the report' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Before you switch' })).toBeNull();
    expect(screen.queryByRole('link', { name: /Finish/ })).toBeNull();
    expect(document.body.textContent).not.toContain('acme-mail');
  });

  it('in Dutch', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      mappingApiGet.mockRejectedValue(NOT_HERE);
      render(
        <LocaleProvider>
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter initialEntries={['/mappings/acme-mail']}>
              <Routes>
                <Route path="/mappings/:id" element={<MappingDetail />} />
              </Routes>
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );
      expect(
        await screen.findByText(
          'Deze migratie staat hier niet. Misschien is die verwijderd, of hoort die bij een andere organisatie. Er is niets veranderd.',
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Terug naar Migraties' })).toHaveAttribute('href', '/mappings');
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it('a fault of ours: the server’s own sentence, with the reference to quote, and the way to ask again', async () => {
    mappingApiGet.mockRejectedValue(
      refused(500, {
        error: 'migration_read_failed',
        message:
          'Something went wrong reading the migration — this is a fault on our side, not something your input caused. Reference a1b2c3d4: mention it when you contact us.',
      }),
    );
    renderHub();

    const said = await screen.findByText(/Could not read this migration's details\./);
    expect(said.textContent).toContain('Reference a1b2c3d4: mention it when you contact us.');
    expect(within(said).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    // The migration may well be there: its links stay.
    expect(screen.getByRole('link', { name: /Finish/ })).toHaveAttribute('href', '/mappings/acme-mail/finish');
  });

  it('no network: says that the service could not be reached', async () => {
    mappingApiGet.mockRejectedValue(new AxiosError('Network Error', AxiosError.ERR_NETWORK));
    renderHub();

    const said = await screen.findByText(/Could not read this migration's details\./);
    expect(said.textContent).toContain('The service could not be reached. Check your connection and try again.');
    expect(within(said).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('a refusal for any other reason: the server’s own sentence', async () => {
    mappingApiGet.mockRejectedValue(refused(403, { error: 'not_a_member', message: 'You are no member of this organisation.' }));
    renderHub();

    const said = await screen.findByText(/Could not read this migration's details\./);
    expect(said.textContent).toContain('You are no member of this organisation.');
  });
});

/**
 * EACH STEP'S COUNT AND STATE, FOR THIS MIGRATION (workplan 0154 T4): the
 * person's page's list, of one migration. The queues come from the read the
 * queue pages share, the check from the progress read, and a step whose read
 * failed says so and claims no state (hard rule 9).
 */
describe('the steps before a switch, with their counts (0154 T4)', () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  it('says what waits in each queue, with its state in words', async () => {
    fetchAttentionMock.mockResolvedValue(attention({ deletionsWaiting: 3, failuresWaiting: 12, sharingOpen: 4 }));
    renderHub();
    await vi.waitFor(() => expect(step('deletions').textContent).toContain('3 to look at'));
    expect(step('deletions').textContent).toContain('Can wait');
    expect(step('failures').textContent).toContain('Needs you');
    expect(step('moves').textContent).toContain('None');
    expect(step('moves').textContent).toContain('Done');
    expect(step('failures').textContent).toContain('12 could not be copied');
    // A list of shares waits for the switch (ADR-0032; workplan 0189 T1).
    expect(step('sharing').textContent).toContain('4 for after the switch');
    expect(step('sharing').textContent).toContain('Not yet');
    expect(step('finish').textContent).toContain('Switch mail delivery, then end');
  });

  it('says the check as it last ran, and when, and Confirmed is a choice all the same', async () => {
    fetchProgressMock.mockResolvedValue({
      mappings: [{ mappingId: 'acme-mail', domains: [], check: { state: 'passed', at: daysAgo(2) } }],
    });
    renderHub();
    await vi.waitFor(() => expect(step('check').textContent).toContain('Passed 2 days ago'));
    expect(step('check').textContent).toContain('Done');
    expect(step('confirmed').textContent).toContain('Optional');
    expect(step('confirmed').textContent).toContain('Not needed to switch. Takes hours.');
    expect(step('confirmed').textContent).not.toContain('Done');
  });

  it('says Confirmed is done and ready to read once the progress read says that it was read back', async () => {
    fetchProgressMock.mockResolvedValue({
      mappings: [{ mappingId: 'acme-mail', domains: [], check: { state: 'passed', at: daysAgo(2) }, readBack: true }],
    });
    renderHub();
    await vi.waitFor(() => expect(step('confirmed').textContent).toContain('Ready to read'));
    expect(step('confirmed').textContent).toContain('Done');
  });

  it('asks for the sharing list where nobody read it yet', async () => {
    fetchAttentionMock.mockResolvedValue(attention({ sharingListEmpty: true }));
    renderHub();
    await vi.waitFor(() => expect(step('sharing').textContent).toContain('No list yet'));
    expect(step('sharing').textContent).toContain('Needs you');
  });

  // The app keeps an answer for five minutes. Back from a step's page, the list
  // went on asking for what was just done there.
  it('reads both answers again each time the list is opened, also when it has them', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 5 * 60_000 } } });
    const passed = { mappingId: 'acme-mail', domains: [], check: { state: 'passed', at: daysAgo(2) } };
    qc.setQueryData(['attention'], attention({ sharingListEmpty: true }));
    qc.setQueryData(['progress'], { mappings: [passed] });
    fetchAttentionMock.mockResolvedValue(attention());
    fetchProgressMock.mockResolvedValue({ mappings: [{ ...passed, readBack: true }] });
    renderHub('acme-mail', qc);
    await vi.waitFor(() => expect(step('confirmed').textContent).toContain('Ready to read'));
    await vi.waitFor(() => expect(step('sharing').textContent).toContain('Done'));
    expect(step('sharing').textContent).not.toContain('No list yet');
  });

  it('says a check nobody ran as not run, never as one that failed', async () => {
    renderHub();
    await vi.waitFor(() => expect(step('check').textContent).toContain('Not run yet'));
    expect(step('check').textContent).toContain('Not yet');
    expect(step('confirmed').textContent).toContain('Optional');
  });

  it('says a check that could not run as that, with when', async () => {
    fetchProgressMock.mockResolvedValue({
      mappings: [{ mappingId: 'acme-mail', domains: [], check: { state: 'could_not_run', at: daysAgo(1) } }],
    });
    renderHub();
    await vi.waitFor(() => expect(step('check').textContent).toContain('Could not run yesterday'));
  });

  it('says a count could not be read, and claims no state, where its read failed', async () => {
    fetchAttentionMock.mockRejectedValue(new Error('the database is unreachable'));
    fetchProgressMock.mockRejectedValue(new Error('the database is unreachable'));
    renderHub();
    await vi.waitFor(() => expect(step('deletions').textContent).toContain('Could not be read'));
    for (const key of ['deletions', 'moves', 'failures', 'sharing', 'check', 'confirmed']) {
      expect(step(key).textContent, key).toContain('Could not be read');
      expect(step(key).textContent, key).not.toMatch(/Done|Needs you|Not yet/);
    }
    // The links are the deliverable, whatever loads.
    expect(screen.getByRole('link', { name: 'Check' }).getAttribute('href')).toBe('/mappings/acme-mail/verify');
  });

  it('says Finish could not be read when the migration itself could not be', async () => {
    mappingApiGet.mockRejectedValue(new Error('boom'));
    renderHub();
    await vi.waitFor(() => expect(step('finish').textContent).toContain('Could not be read'));
    expect(step('finish').textContent).not.toMatch(/Done|Needs you|Not yet/);
  });

  it('says nothing yet while the counts are still being read', async () => {
    fetchAttentionMock.mockReturnValue(new Promise(() => undefined));
    renderHub();
    await screen.findByRole('heading', { name: 'Acme mail' });
    expect(step('failures').textContent).not.toMatch(/Could not be read|None/);
  });

  it('selfhost: reads the lifecycle from /status, and the check from its last report', async () => {
    editionFlag.selfhost = true;
    fetchStatusMock.mockResolvedValue({
      status: 'ok',
      mappings: [{ mappingId: 'acme-mail', migrationStatus: 'cutover', domains: [] }],
    });
    renderHub();
    // In its cutover: past its check, and Finish needs the person.
    await vi.waitFor(() => expect(step('finish').textContent).toContain('Needs you'));
    expect(step('check').textContent).toContain('Passed');
    expect(step('check').textContent).toContain('Done');
    expect(mappingApiGet).not.toHaveBeenCalled();
  });
});

/**
 * The live per-domain strip (0033 T5): one component, two data sources —
 * managed from GET /migrations/{id}'s domainStatus, selfhost from the
 * appliance-wide /status filtered to this mapping. Both payloads are
 * DomainStatusReport rows built by the same shared function; the managed
 * test pins the RETRYING count specifically, because raw MigrationStatus
 * rows lacked it and the strip silently rendered nothing there before.
 */
describe('a grant the person took back (0108 T8 (c))', () => {
  it('says so above the progress, with the day, and what brings the migration back', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ grantWithdrawnAt: '2026-09-24T06:00:00.000Z' }));
    renderHub();

    expect(await screen.findByText(/The person being migrated withdrew their permission on /)).toBeInTheDocument();
    // One verb for a source and a destination alike (the owner, 2026-11-25).
    expect(screen.getByText(/so this migration copies nothing\.$/)).toBeInTheDocument();
    expect(screen.queryByText(/Nothing reads/)).not.toBeInTheDocument();
    expect(screen.getByText(/If they agree to continue, press Ask again on their link, or make them a new link\. Links are per person: see Links below/)).toBeInTheDocument();
  });

  it('says nothing about a migration whose grant stands', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ grantWithdrawnAt: null }));
    renderHub();

    expect(await screen.findByRole('heading', { name: 'Acme mail' })).toBeInTheDocument();
    expect(screen.queryByText(/withdrew their permission/)).not.toBeInTheDocument();
  });
});

/**
 * THE EXPORT FORMAT, ON THE PAGE OF A MIGRATION THROUGH THE DRIVE CARD
 * (2026-12-27). The detail route says what a migration reads from in the
 * source connection's kind, and the Drive card's is `google_drive`. The
 * section asked a list written in the wizard's types, `google-drive`, and
 * drew nothing for it: the card that carries Google's files by default had
 * no place to change the format on its own page. The section's own tests
 * tried the wizard's word, which this page never hands it.
 */
describe('the export format, in the word the detail route says (0153 T1)', () => {
  it.each([
    ['the Drive card', 'google_drive'],
    ['the account card', 'google'],
  ])('is offered for a migration whose files come through %s', async (_card, sourceType) => {
    mappingApiGet.mockResolvedValue(
      aMapping({ sourceType, targetType: 'nextcloud', syncConfig: { domains: ['file'] }, sourceConfig: {} }),
    );
    renderHub();
    expect(await screen.findByText('Export format for Google files')).toBeInTheDocument();
  });

  it('is not offered where no Google files are carried: a Drive migration without files, and a calendar’s card', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ sourceType: 'google_drive', syncConfig: { domains: ['calendar'] } }));
    const first = renderHub();
    // The page is drawn: its migration is named.
    await screen.findAllByText(/Acme mail/);
    expect(screen.queryByText('Export format for Google files')).not.toBeInTheDocument();
    first.unmount();
    mappingApiGet.mockResolvedValue(aMapping({ sourceType: 'google_calendar', syncConfig: { domains: ['calendar', 'file'] } }));
    renderHub();
    await screen.findAllByText(/Acme mail/);
    expect(screen.queryByText('Export format for Google files')).not.toBeInTheDocument();
  });
});

describe('whose account, on each side (owner, 2026-09-17)', () => {
  /**
   * *"in the migration overview or 'Migration Details' view ... it doesnt list
   * the username within the source and username within target ... please that
   * those in this overview."*
   *
   * The name is what somebody typed and can be anything — "G to Sov", "test".
   * The address is the fact: which mailbox is read, which account is written
   * to. It was already on the wire and no screen printed it.
   */
  it('prints the connection name AND the account beside it', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        sourceType: 'google',
        targetType: 'nextcloud',
        sourceConnection: { id: 'c1', name: 'Acme Google', kind: 'google' },
        targetConnection: { id: 'c2', name: 'Anna’s Nextcloud', kind: 'nextcloud' },
        sourceConfig: { username: 'owner@acme.example' },
        targetConfig: { username: 'anna@nc.example' },
      }),
    );
    renderHub();
    expect(
      await screen.findByText(
        /From Acme Google \(owner@acme\.example\) to Anna’s Nextcloud \(anna@nc\.example\)/,
      ),
    ).toBeInTheDocument();
  });

  it('prints no empty brackets where the account is not known', async () => {
    // An older row, or a kind that stores neither. "Acme Google ()" would read
    // as a connection with no account rather than a page that cannot say.
    mappingApiGet.mockResolvedValue(
      aMapping({
        sourceType: 'google',
        targetType: 'nextcloud',
        sourceConnection: { id: 'c1', name: 'Acme Google', kind: 'google' },
      }),
    );
    renderHub();
    // And a side with no name is its provider's, never the kind (0154 T6).
    expect(await screen.findByText(/From Acme Google to Nextcloud$/)).toBeInTheDocument();
    expect(screen.queryByText(/\(\)/)).toBeNull();
  });

  /** 0154 T6: *From gmail · anna@gmail.com (anna@gmail.com)* said the account twice. */
  it('says the provider’s name, not a name made from the account, and the account once', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        sourceType: 'gmail',
        targetType: 'soverin',
        sourceConnection: { id: 'c1', name: 'gmail · anna@gmail.com', kind: 'gmail' },
        targetConnection: { id: 'c2', name: 'soverin', kind: 'soverin' },
        sourceConfig: { username: 'anna@gmail.com' },
        targetConfig: { username: 'anna@soverin.example' },
      }),
    );
    renderHub();
    expect(
      await screen.findByText('From Gmail (anna@gmail.com) to Soverin (anna@soverin.example)'),
    ).toBeInTheDocument();
  });
});

/** 0154 T6: the ID is for a support ticket, folded under Details, no longer under the title. */
describe('the migration’s ID', () => {
  it('sits folded under Details, where a support ticket can copy it', async () => {
    renderHub();
    await screen.findByRole('heading', { name: 'Acme mail' });
    const id = screen.getByText('acme-mail', { selector: 'code' });
    const fold = id.closest('details');
    expect(fold).not.toBeNull();
    expect(fold).not.toHaveAttribute('open');
    expect(within(fold!).getByText('Details')).toBeInTheDocument();
    expect(fold!.textContent).toContain('Migration ID: acme-mail');
    // And nowhere else: not under the title, where it was.
    expect(screen.getAllByText('acme-mail')).toHaveLength(1);
  });
});

/**
 * THE SCREEN BEHIND THE REMEDY IS ON THIS PAGE (0125 T3).
 *
 * The panel has its own tests; this one is about the wiring, which is the half
 * that was missing for a month: `nativeFilePolicy` existed, the engine read it,
 * the create door stored it — and the only screen that could set it was the
 * creation wizard. A component nobody renders is the same defect one file
 * along, so the page asserts it renders one, with the policy the mapping holds.
 */
describe('the export-policy panel', () => {
  it('shows the policy this migration is running under', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        sourceType: 'google',
        syncConfig: { domains: ['file', 'email'] },
        sourceConfig: { username: 'owner@acme.test', nativeFilePolicy: 'export-pdf' },
      }),
    );
    renderHub();
    const select = await screen.findByLabelText('Google Docs');
    expect((select as HTMLSelectElement).value).toBe('export-pdf');
  });

  /**
   * THE WHOLE SOURCE CONFIG REACHES THE PANEL (workplan 0042 T9), not the
   * single format alone: handed only that, the panel would show "Office" for
   * decks the migration exports as `.odp`.
   */
  it('shows a kind’s own format where the migration has one', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        sourceType: 'google',
        syncConfig: { domains: ['file'] },
        sourceConfig: {
          username: 'owner@acme.test',
          nativeFilePolicy: 'export-office',
          nativeFilePolicies: { presentation: 'export-odf' },
        },
      }),
    );
    renderHub();
    const slides = await screen.findByLabelText('Google Slides');
    expect((slides as HTMLSelectElement).value).toBe('export-odf');
    expect((screen.getByLabelText('Google Docs') as HTMLSelectElement).value).toBe(
      'export-office',
    );
  });

  it('is absent from a migration with no Google files to decide about', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ sourceType: 'imap' }));
    renderHub();
    // The hub's own content still arrives, so this is "the panel is not here"
    // rather than "nothing rendered".
    expect(await screen.findByRole('heading', { name: 'Before you switch' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Google Docs')).toBeNull();
  });
});

describe('the schedule panel (the owner, 2026-09-28)', () => {
  it('shows the schedule this migration runs on, from the detail read', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ syncConfig: { domains: ['email'], schedule: '0 */6 * * *' } }));
    renderHub();
    const sixHourly = await screen.findByRole('button', { name: /^Every 6 hours/ });
    expect(sixHourly).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Hourly/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('is not on the appliance, whose schedule is its owner’s mapping file', async () => {
    editionFlag.selfhost = true;
    renderHub();
    expect(await screen.findByRole('heading', { name: 'Before you switch' })).toBeInTheDocument();
    expect(screen.queryByText(STRINGS.en['settings.schedule'])).toBeNull();
    expect(mappingApiGet).not.toHaveBeenCalled();
    expect(mappingVisitMock).not.toHaveBeenCalled();
  });

  it('records a visit as the page opens, which brings a migration on Automatic back to every hour (0157 T7)', async () => {
    renderHub();
    await vi.waitFor(() => expect(mappingVisitMock).toHaveBeenCalledWith('acme-mail'));
    expect(mappingVisitMock).toHaveBeenCalledTimes(1);
  });

  it('shows the page as it would without the visit, when the visit is not recorded', async () => {
    // What axios rejects with when the network is down.
    mappingVisitMock.mockRejectedValue(new AxiosError('Network Error', AxiosError.ERR_NETWORK));
    renderHub();
    expect(await screen.findByRole('heading', { name: 'Before you switch' })).toBeInTheDocument();
    expect(document.querySelector('[data-cadence="brought-back"]')).toBeNull();
  });

  // The swallowed-error check of 2026-11-19 (workplan 0006 J): the catch let any
  // failure go, a fault in the page's own code as well as a request that failed.
  it('throws a failure that is not the request’s, rather than dropping it', async () => {
    const fault = new TypeError('a fault in the page');
    mappingVisitMock.mockRejectedValue(fault);
    const thrown: unknown[] = [];
    const onUnhandled = (reason: unknown) => thrown.push(reason);
    process.on('unhandledRejection', onUnhandled);
    try {
      renderHub();
      expect(await screen.findByRole('heading', { name: 'Before you switch' })).toBeInTheDocument();
      await vi.waitFor(() => expect(thrown).toContain(fault));
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('says once that the visit brought back the hour, when the morning mail had said a slower step (0157 T7)', async () => {
    mappingVisitMock.mockResolvedValue({ broughtBackFrom: 'six-hourly' });
    renderHub();
    const line = await screen.findByText(STRINGS.en['cadence.broughtBack.sixHourly'], { exact: false });
    expect(line.textContent).toBe(
      `${STRINGS.en['cadence.broughtBack.sixHourly']} ${STRINGS.en['cadence.broughtBack.keep']}`,
    );
  });

  it('says once a day for a migration that had slowed that far', async () => {
    mappingVisitMock.mockResolvedValue({ broughtBackFrom: 'daily' });
    renderHub();
    expect(await screen.findByText(STRINGS.en['cadence.broughtBack.daily'], { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(STRINGS.en['cadence.broughtBack.sixHourly'], { exact: false })).toBeNull();
  });

  it('says nothing of a cadence when the visit ended no slower step', async () => {
    mappingVisitMock.mockResolvedValue({ broughtBackFrom: null });
    renderHub();
    expect(await screen.findByRole('heading', { name: 'Before you switch' })).toBeInTheDocument();
    await vi.waitFor(() => expect(mappingVisitMock).toHaveBeenCalled());
    expect(document.querySelector('[data-cadence="brought-back"]')).toBeNull();
  });

  it("says Free's pace and this migration's next pass by it, with the way to more (0157 T5)", async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({ pace: { leastMinutesBetweenPasses: 1440, nextPassAt: '2026-10-06T07:12:00.000Z' } }),
    );
    renderHub();
    const line = await screen.findByText(STRINGS.en['pace.free.oneMigration'], { exact: false });
    expect(line.closest('p')!.textContent).toContain('Next pass:');
    expect(screen.getByRole('link', { name: STRINGS.en['pace.free.higher'] })).toHaveAttribute('href', '/billing');
  });

  it('says no pace on a paid tier', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ pace: { leastMinutesBetweenPasses: 0, nextPassAt: null } }));
    renderHub();
    expect(await screen.findByRole('heading', { name: 'Before you switch' })).toBeInTheDocument();
    expect(screen.queryByText(STRINGS.en['pace.free.oneMigration'], { exact: false })).toBeNull();
  });

  it("says Free's pace and this migration's next pass by it, with the way to more (0157 T5)", async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({ pace: { leastMinutesBetweenPasses: 1440, nextPassAt: '2026-10-06T07:12:00.000Z' } }),
    );
    renderHub();
    const line = await screen.findByText(STRINGS.en['pace.free.oneMigration'], { exact: false });
    expect(line.closest('p')!.textContent).toContain('Next pass:');
    expect(screen.getByRole('link', { name: STRINGS.en['pace.free.higher'] })).toHaveAttribute('href', '/billing');
  });

  it('says no pace on a paid tier', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ pace: { leastMinutesBetweenPasses: 0, nextPassAt: null } }));
    renderHub();
    expect(await screen.findByRole('heading', { name: 'Before you switch' })).toBeInTheDocument();
    expect(screen.queryByText(STRINGS.en['pace.free.oneMigration'], { exact: false })).toBeNull();
  });

  it('selects Automatic for a migration with no schedule of its own (0157 T7)', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ syncConfig: { domains: ['email'] } }));
    renderHub();
    const automatic = await screen.findByRole('button', { name: /^Automatic/ });
    expect(automatic).toHaveAttribute('aria-pressed', 'true');
  });
});

/**
 * WHY A STARTED MIGRATION DOES NOT MOVE (2026-12-23): as many passes run as
 * may, and its own starts by itself later. Said from the progress read, for
 * this migration only.
 */
describe('a migration that waits its turn for a pass', () => {
  const waits = (mappingId: string) => ({
    mappings: [
      { mappingId: 'acme-mail', domains: [], check: { state: 'not_run' } },
      { mappingId: 'acme-files', domains: [], check: { state: 'not_run' } },
    ].map((m) => (m.mappingId === mappingId ? { ...m, waitsForItsTurn: true } : m)),
  });

  it('says so, and that the next pass starts by itself', async () => {
    fetchProgressMock.mockResolvedValue(waits('acme-mail'));
    renderHub();
    expect(await screen.findByText(STRINGS.en['people.line.waitsForItsTurn'])).toBeInTheDocument();
  });

  it('says nothing of another migration that waits', async () => {
    fetchProgressMock.mockResolvedValue(waits('acme-files'));
    renderHub();
    await vi.waitFor(() => expect(step('check').textContent).toContain('Not run yet'));
    expect(document.querySelector('[data-waits="turn"]')).toBeNull();
  });
});

describe('where the copies land (0153 open question 5, item 4)', () => {
  it('names the folder they land in, where one was chosen', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ targetFolderPrefix: 'anna@gmail.com' }));
    renderHub();
    expect(
      await screen.findByText('The copies land in the folder anna@gmail.com of the new account.'),
    ).toBeInTheDocument();
  });

  it('says they merge into the destination’s own folders where none was', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ targetFolderPrefix: null }));
    renderHub();
    expect(await screen.findByText("The copies land in the new account's own folders.")).toBeInTheDocument();
  });

  it('says nothing where the read does not say', async () => {
    renderHub();
    await screen.findByRole('heading', { level: 2, name: 'Acme mail' });
    expect(screen.queryByText(/The copies land/)).toBeNull();
  });
});

/**
 * THE OWNER'S WORDS OF 2026-10-18, on a migration's own page. An email-only
 * Gmail migration read *De bestanden komen in de eigen mappen van de
 * bestemming*: mail and appointments are not files, and the English says *The
 * copies land*. Finish was *De cutover-checklist*, the only *cutover* left in
 * the Dutch, where the glossary says *overstap*; Moves said *uw doelsysteem*.
 */
describe('the owner’s words of 2026-10-18 on a migration’s page', () => {
  function renderHubIn(locale: 'en' | 'nl') {
    window.localStorage.setItem('ownpace.locale', locale);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <LocaleProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/mappings/acme-mail']}>
            <Routes>
              <Route path="/mappings/:id" element={<MappingDetail />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
  }

  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  it('nl: the copies land, not the files, with or without a folder', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ targetFolderPrefix: null }));
    const merged = renderHubIn('nl');
    expect(await screen.findByText('De kopieën komen in de eigen mappen van het nieuwe account.')).toBeInTheDocument();
    expect(screen.queryByText(/De bestanden komen/)).toBeNull();
    merged.unmount();

    mappingApiGet.mockResolvedValue(aMapping({ targetFolderPrefix: 'anna@gmail.com' }));
    renderHubIn('nl');
    expect(
      await screen.findByText('De kopieën komen in de map anna@gmail.com van het nieuwe account.'),
    ).toBeInTheDocument();
  });

  // 2026-12-28 (workplan 0189 T10, §11): the Dutch joined two thoughts with a
  // semicolon. *De checklist voor de overstap* is the owner's and stays. The
  // second half is a sentence of its own. Changed under the owner's answer of
  // 2026-12-27, *"Change them, list them"*, and listed in that pull request.
  it.each([
    ['en', 'The checklist for switching over, to end the migration.'],
    ['nl', 'De checklist voor de overstap. Daarmee beëindigt u de migratie.'],
  ] as const)('%s: Finish is the checklist for switching over, never the cutover checklist', async (locale, blurb) => {
    renderHubIn(locale);
    await vi.waitFor(() => expect(step('finish')).toBeTruthy());
    expect(step('finish').textContent).toContain(blurb);
    expect(step('finish').textContent).not.toMatch(/cutover/i);
  });

  it('nl: Moves speaks of the new account, not a doelsysteem', async () => {
    renderHubIn('nl');
    await vi.waitFor(() => expect(step('moves')).toBeTruthy());
    // 2026-12-28 (workplan 0189 T10, §11): it read *Een bestand in het nieuwe
    // account dat had moeten meeverplaatsen, kunt u handmatig verwijderen*. It
    // says the same of *de oude kopie*, as the English does. Listed in that
    // pull request.
    expect(step('moves').textContent).toContain('De oude kopie in het nieuwe account verwijdert u zelf');
    expect(step('moves').textContent).not.toContain('doelsysteem');
  });
});

describe('where its files start (0153 open question 5, item 4)', () => {
  const files = (kind: string, sourceConfig: Record<string, unknown>, domains = ['file']) =>
    aMapping({ sourceConnection: { id: 'c-1', name: 'Anna', kind }, sourceConfig, syncConfig: { domains } });

  it('names the one folder they are read from: a Dropbox path, and a Google folder by its id', async () => {
    mappingApiGet.mockResolvedValue(files('dropbox', { rootPath: '/Holiday/2019' }));
    const { unmount } = renderHub();
    expect(await screen.findByText('Its files are read from /Holiday/2019 only.')).toBeInTheDocument();
    unmount();
    mappingApiGet.mockResolvedValue(files('google', { rootFolderId: 'f-1' }));
    renderHub('acme-mail', new QueryClient({ defaultOptions: { queries: { retry: false } } }));
    expect(await screen.findByText('Its files are read from one folder only: f-1.')).toBeInTheDocument();
  });

  it('says all of the account where no folder was chosen, as a person names it', async () => {
    mappingApiGet.mockResolvedValue(files('google_drive', {}));
    renderHub();
    // The whole of My Drive, named as the person names it; the lines for one
    // folder say "only" (the owner's text review of 2026-10-10 dropped "all of").
    expect(await screen.findByText('Its files are read from My Drive.')).toBeInTheDocument();
  });

  it('says nothing for a migration with no files, or from a source with no folder to start from', async () => {
    mappingApiGet.mockResolvedValue(files('google', {}, ['calendar']));
    const { unmount } = renderHub();
    await screen.findByRole('heading', { level: 2, name: 'Acme mail' });
    expect(screen.queryByText(/Its files are read/)).toBeNull();
    unmount();
    mappingApiGet.mockResolvedValue(files('microsoft', {}));
    renderHub('acme-mail', new QueryClient({ defaultOptions: { queries: { retry: false } } }));
    await screen.findByRole('heading', { level: 2, name: 'Acme mail' });
    expect(screen.queryByText(/Its files are read/)).toBeNull();
  });
});

describe('Rename, beside the title (0153 open question 5, item 4)', () => {
  it('renames from beside the title, and the heading reads the stored name', async () => {
    mappingRenameMock.mockResolvedValue({ id: 'acme-mail', name: 'Anna’s mail', updatedAt: '2026-10-04T08:00:00Z' });
    renderHub();
    expect(await screen.findByRole('heading', { level: 2, name: 'Acme mail' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const box = screen.getByLabelText('Name of this migration');
    expect(box).toHaveValue('Acme mail');
    fireEvent.change(box, { target: { value: '  Anna’s mail  ' } });
    mappingApiGet.mockResolvedValue(aMapping({ name: 'Anna’s mail' }));
    fireEvent.click(within(box.closest('form')!).getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Anna’s mail' })).toBeInTheDocument();
    expect(mappingRenameMock).toHaveBeenCalledWith('acme-mail', 'Anna’s mail');
  });

  it('says why a rename did not land, and keeps the box with what was typed', async () => {
    mappingRenameMock.mockRejectedValue(new Error('The service is down.'));
    renderHub();
    fireEvent.click(await screen.findByRole('button', { name: 'Rename' }));
    const box = screen.getByLabelText('Name of this migration');
    fireEvent.change(box, { target: { value: 'Anna’s mail' } });
    fireEvent.click(within(box.closest('form')!).getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not renamed:');
    expect(screen.getByLabelText('Name of this migration')).toHaveValue('Anna’s mail');
  });

  it('waits for a name, and Cancel leaves the title as it was', async () => {
    renderHub();
    fireEvent.click(await screen.findByRole('button', { name: 'Rename' }));
    const box = screen.getByLabelText('Name of this migration');
    fireEvent.change(box, { target: { value: '   ' } });
    const form = within(box.closest('form')!);
    expect(form.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.click(form.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Acme mail' })).toBeInTheDocument();
    expect(mappingRenameMock).not.toHaveBeenCalled();
  });

  it('is not offered on the appliance, whose names are its mapping files’', async () => {
    editionFlag.selfhost = true;
    renderHub();
    expect(await screen.findByRole('heading', { name: 'Before you switch' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename' })).toBeNull();
  });
});

describe('Pause, where a pause is possible (0128)', () => {
  it('is offered on an active migration', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ status: 'active' }));
    renderHub();
    expect(await screen.findByRole('button', { name: /^Pause/ })).toBeInTheDocument();
  });

  it('says what it does under the bar, a sentence and a fold, not in a hover a finger cannot open (0145 T7 (b))', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ status: 'active' }));
    renderHub();
    const pause = await screen.findByRole('button', { name: /^Pause/ });
    expect(pause).not.toHaveAttribute('title');
    expect(screen.getByText(STRINGS.en['mappings.action.pause.hint'])).toBeVisible();
    const why = screen.getByText(STRINGS.en['mappings.action.pause.why']);
    expect(why.closest('details')).not.toBeNull();
    expect(why).not.toBeVisible();
  });

  // A PRESS THAT SAYS WHAT IT DID, AND KEEPS THE KEYBOARD (workplan 0189 T17,
  // finding F35). Pause went pale and lost focus, and then took itself away:
  // focus fell to the top of the page, and only a chip changed its word.
  describe('after the press (0189 T17, F35)', () => {
    const PAUSED = 'Paused. Nothing is copied until you start again. What was copied stays.';

    it('keeps focus while it works, and a second press asks nothing', async () => {
      mappingApiGet.mockResolvedValue(aMapping({ status: 'active' }));
      mappingPauseMock.mockReturnValue(new Promise(() => undefined));
      renderHub();

      const pause = await screen.findByRole('button', { name: /^Pause/ });
      pause.focus();
      fireEvent.click(pause);
      await waitFor(() => expect(pause).toHaveAttribute('aria-disabled', 'true'));
      // Not `disabled`: a browser takes focus from a button that is.
      expect(pause).toBeEnabled();
      expect(pause).toHaveFocus();
      fireEvent.click(pause);
      expect(mappingPauseMock).toHaveBeenCalledTimes(1);
    });

    it('says that it is paused and what that means, and the line takes focus where the button went', async () => {
      mappingApiGet.mockResolvedValue(aMapping({ status: 'active' }));
      // From the press on, the page reads a paused migration.
      mappingPauseMock.mockImplementation(async () => {
        mappingApiGet.mockResolvedValue(aMapping({ status: 'paused' }));
      });
      renderHub();

      // Nothing says so before the press: a migration that was paused earlier has its own lines.
      const pause = await screen.findByRole('button', { name: /^Pause/ });
      expect(screen.queryByText(PAUSED)).toBeNull();
      pause.focus();
      fireEvent.click(pause);

      const line = await screen.findByText(PAUSED);
      expect(line).toHaveAttribute('role', 'status');
      await waitFor(() => expect(screen.queryByRole('button', { name: /^Pause/ })).toBeNull());
      await waitFor(() => expect(line).toHaveFocus());
      // What it offers now stands where the button stood.
      expect(screen.getByRole('link', { name: STRINGS.en['mappings.action.reviewAndStart'] })).toBeInTheDocument();
    });

    it('takes no focus from somebody who went on before it landed', async () => {
      mappingApiGet.mockResolvedValue(aMapping({ status: 'active' }));
      let land: () => void = () => undefined;
      mappingPauseMock.mockReturnValue(
        new Promise<void>((resolve) => {
          land = () => {
            mappingApiGet.mockResolvedValue(aMapping({ status: 'paused' }));
            resolve();
          };
        }),
      );
      renderHub();

      fireEvent.click(await screen.findByRole('button', { name: /^Pause/ }));
      const elsewhere = screen.getAllByRole('link')[0]!;
      elsewhere.focus();
      await act(async () => land());
      await screen.findByText(PAUSED);
      expect(elsewhere).toHaveFocus();
    });

    it('a refused pause is an alert, and the button keeps the keyboard', async () => {
      mappingApiGet.mockResolvedValue(aMapping({ status: 'active' }));
      mappingPauseMock.mockRejectedValue(new Error('The service could not be reached.'));
      renderHub();

      const pause = await screen.findByRole('button', { name: /^Pause/ });
      pause.focus();
      fireEvent.click(pause);
      const refusal = await screen.findByRole('alert');
      expect(refusal).not.toBeEmptyDOMElement();
      expect(screen.getByRole('button', { name: /^Pause/ })).toHaveFocus();
      expect(screen.queryByText(PAUSED)).toBeNull();
    });
  });

  it('is not offered in the continuous lane, where no update brings a migration back before its cutover', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ status: 'continuous' }));
    renderHub();
    // The page has read the migration: its state chip is there.
    expect(await screen.findByRole('heading', { name: 'Before you switch' })).toBeInTheDocument();
    await screen.findByText('Acme mail');
    expect(screen.queryByRole('button', { name: /^Pause/ })).not.toBeInTheDocument();
    // Nor what it would do.
    expect(screen.queryByText(STRINGS.en['mappings.action.pause.hint'])).not.toBeInTheDocument();
  });
});

describe('the live progress strip', () => {
  const emailDomain = {
    domain: 'email',
    state: 'in_progress',
    itemsSynced: 42,
    itemsFailed: 3,
    bytesTransferred: 1024,
    itemsRetrying: 2,
    itemsNeedingDecision: 1,
    lastSyncedAt: '2026-08-09T10:00:00.000Z',
    lastError: 'IMAP LIST failed: connection reset',
    // What discovery found (0154 T2), on both editions' rows.
    itemsFound: 50,
  };

  it('managed: renders the strip from the detail payload, retrying count included', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ domainStatus: [emailDomain] }));
    renderHub();

    expect(await screen.findByText('42 of ~50')).toBeInTheDocument();
    expect(screen.getByText('3 failed')).toBeInTheDocument();
    expect(screen.getByText('2 retrying')).toBeInTheDocument();
    // The per-domain as-of (0036 T1) — must render from BOTH editions'
    // payloads or the strip becomes a single-edition feature (hard rule 5).
    expect(screen.getByText(/last pass/)).toBeInTheDocument();
    // The error verbatim — the prose boundary.
    expect(screen.getByText('IMAP LIST failed: connection reset')).toBeInTheDocument();
    expect(fetchStatusMock).not.toHaveBeenCalled();
  });

  it('selfhost: renders the strip from /status filtered to THIS mapping', async () => {
    editionFlag.selfhost = true;
    fetchStatusMock.mockResolvedValue({
      status: 'ok',
      mappings: [
        { mappingId: 'other-mapping', migrationStatus: 'active', domains: [{ ...emailDomain, itemsSynced: 999 }] },
        { mappingId: 'acme-mail', migrationStatus: 'active', domains: [emailDomain] },
      ],
    });
    renderHub();

    expect(await screen.findByText('42 of ~50')).toBeInTheDocument();
    expect(screen.getByText(/last pass/)).toBeInTheDocument();
    // The other mapping's numbers must not leak into this hub.
    expect(screen.queryByText(/^999 /)).not.toBeInTheDocument();
    expect(mappingApiGet).not.toHaveBeenCalled();
  });
});

/**
 * WHERE IT IS, IN A PERSON'S WORDS (workplan 0154 T1, a migration's own page):
 * what a person's card says of this migration, from the same facts and the
 * same functions. Beside the name, the migration's stage: the least advanced
 * of its data types, the card's data types. On each row of the strip, that
 * data type's own, and a failed pass keeps its word beside it.
 */
describe('where it is, in a person’s words (0154 T1)', () => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString();
  /** A row of the strip, as both editions serve it. */
  const stripRow = (domain: string, state: string, over: Record<string, unknown> = {}) => ({
    domain,
    state,
    itemsSynced: 12,
    itemsFailed: 0,
    bytesTransferred: 0,
    itemsRetrying: 0,
    itemsNeedingDecision: 0,
    ...over,
  });
  /** The same data type, as the progress read has it. */
  const progressRow = (domain: string, state: string, over: Record<string, unknown> = {}) => ({
    domain,
    state,
    phase: 'active',
    itemsSynced: 12,
    bytesTransferred: 0,
    ...over,
  });
  const progressOf = (domains: unknown[], check: Record<string, unknown> = { state: 'not_run' }) => ({
    mappings: [{ mappingId: 'acme-mail', domains, check }],
  });
  const kept = { lastSyncedAt: yesterday };
  /** What sits beside the migration's name. */
  const header = async (name = 'Acme mail') => (await screen.findByRole('heading', { name })).parentElement!;
  /** One data type's row of the strip. */
  const row = (domain: string) => {
    const rows = document.querySelectorAll(`li[data-domain="${domain}"]`);
    expect(rows).toHaveLength(1);
    return rows[0]!.textContent ?? '';
  };

  it('says the least advanced beside the name, and each data type’s own on its row', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        syncConfig: { domains: ['email', 'calendar'] },
        domainStatus: [stripRow('email', 'completed', kept), stripRow('calendar', 'in_progress')],
      }),
    );
    fetchProgressMock.mockResolvedValue(
      progressOf([progressRow('email', 'completed', kept), progressRow('calendar', 'in_progress')]),
    );
    renderHub();
    const beside = await header();
    await vi.waitFor(() => expect(beside.textContent).toContain('Copying'));
    expect(beside.textContent).not.toContain('Active');
    expect(row('email')).toContain('Kept in step');
    expect(row('email')).not.toContain('Completed');
    expect(row('calendar')).toContain('Copying');
    expect(row('calendar')).not.toContain('Syncing');
  });

  /** The card draws a line for each data type the migration carries, touched by a pass or not. */
  it('counts a data type no pass has touched yet, as the card does', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({ syncConfig: { domains: ['email', 'calendar'] }, domainStatus: [stripRow('email', 'completed', kept)] }),
    );
    fetchProgressMock.mockResolvedValue(progressOf([progressRow('email', 'completed', kept)]));
    renderHub();
    const beside = await header();
    await vi.waitFor(() => expect(row('email')).toContain('Kept in step'));
    expect(beside.textContent).toContain('Copying');
    expect(beside.textContent).not.toContain('Kept in step');
  });

  /** Hard rule 9: Ready to switch needs the check passed and the failures that block Finish counted. */
  it('says Ready to switch only once the check passed and nothing counted blocks Finish', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({ syncConfig: { domains: ['email'] }, domainStatus: [stripRow('email', 'completed', kept)] }),
    );
    fetchProgressMock.mockResolvedValue(
      progressOf([progressRow('email', 'completed', kept)], { state: 'passed', at: yesterday }),
    );
    fetchAttentionMock.mockResolvedValue({
      mappings: [
        {
          mappingId: 'acme-mail',
          pendingDecisions: 0,
          deletionsWaiting: 0,
          movesWaiting: 0,
          failuresWaiting: 0,
          readyForCutover: true,
          autoApplied: 0,
          sharingOpen: 0,
        },
      ],
    });
    const { unmount } = renderHub();
    const beside = await header();
    await vi.waitFor(() => expect(beside.textContent).toContain('Ready to switch'));
    expect(row('email')).toContain('Ready to switch');
    // And Finish says it is the person's next step, as the stage does.
    expect(step('finish').textContent).toContain('Needs you');
    unmount();

    // The failures could not be counted: it stays kept in step.
    fetchAttentionMock.mockRejectedValue(new Error('the database is unreachable'));
    renderHub();
    const again = await header();
    await vi.waitFor(() => expect(row('email')).toContain('Kept in step'));
    expect(again.textContent).toContain('Kept in step');
    expect(again.textContent).not.toContain('Ready to switch');
    expect(step('finish').textContent).toContain('Not yet');
  });

  it('keeps a failed pass’s word beside the stage', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        syncConfig: { domains: ['email'] },
        domainStatus: [stripRow('email', 'failed', { ...kept, itemsFailed: 3 })],
      }),
    );
    fetchProgressMock.mockResolvedValue(progressOf([progressRow('email', 'failed', kept)]));
    renderHub();
    await header();
    await vi.waitFor(() => expect(row('email')).toContain('Kept in step'));
    expect(row('email')).toContain('Failed');
  });

  /** The owner's Q2 of workplan 0189 (2026-12-27): nothing failed where a sign-in ended. */
  it('says Needs you beside the name and on the row where a sign-in ended, and Failed nowhere (workplan 0189 T2)', async () => {
    const ended = { ...kept, lastErrorCategory: 'auth_expired' };
    mappingApiGet.mockResolvedValue(
      aMapping({ syncConfig: { domains: ['email'] }, domainStatus: [stripRow('email', 'failed', ended)] }),
    );
    fetchProgressMock.mockResolvedValue(progressOf([progressRow('email', 'failed', ended)]));
    renderHub();
    const head = await header();
    await vi.waitFor(() => expect(head.textContent).toContain('Needs you'));
    expect(row('email')).toContain('Needs you');
    expect(row('email')).not.toContain('Failed');
    expect(head.textContent).not.toContain('Failed');
  });

  it('says what the card says until the progress read has it, and each row its pass', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({ syncConfig: { domains: ['email'] }, domainStatus: [stripRow('email', 'completed', kept)] }),
    );
    // Still being read, and failed.
    for (const read of [() => new Promise(() => undefined), () => Promise.reject(new Error('the database is unreachable'))]) {
      fetchProgressMock.mockImplementation(read);
      const { unmount } = renderHub();
      const beside = await header();
      await vi.waitFor(() => expect(row('email')).toContain('Completed'));
      // A migration that has finished a pass, as the list reads it.
      expect(beside.textContent).toContain('Kept in step');
      expect(row('email')).not.toContain('Kept in step');
      unmount();
    }
  });

  it('selfhost: reads the data types and their passes from /status, and says the same', async () => {
    editionFlag.selfhost = true;
    fetchStatusMock.mockResolvedValue({
      status: 'ok',
      mappings: [
        {
          mappingId: 'acme-mail',
          migrationStatus: 'active',
          domains: [stripRow('email', 'completed', kept), stripRow('contact', 'in_progress')],
        },
      ],
    });
    fetchProgressMock.mockResolvedValue(
      progressOf([progressRow('email', 'completed', kept), progressRow('contact', 'in_progress')]),
    );
    renderHub();
    const beside = await header('Migration');
    await vi.waitFor(() => expect(beside.textContent).toContain('Copying'));
    expect(row('email')).toContain('Kept in step');
    expect(row('contact')).toContain('Copying');
    expect(mappingApiGet).not.toHaveBeenCalled();
  });
});

/**
 * STOP AND RESUME ONE DATA TYPE, ON BOTH EDITIONS (workplan 0128 T4, slice
 * 3c; the owner's D4: the appliance gets the same choice). One panel, two
 * payloads: managed's detail carries `stopChoices`, the appliance's `/status`
 * carries each mapping's `stops`. And the strip says whose stop it is.
 */
describe('a data type stopped from this page', () => {
  const row = (domain: string, state: string, extra: Record<string, unknown> = {}) => ({
    domain,
    state,
    itemsSynced: 12,
    itemsFailed: 0,
    bytesTransferred: 0,
    itemsRetrying: 0,
    itemsNeedingDecision: 0,
    ...extra,
  });

  it('managed: offers Stop from the detail payload, and says a switched-off one as switched off', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        syncConfig: { domains: ['email', 'calendar'] },
        domainStatus: [row('email', 'in_progress'), row('calendar', 'stopped')],
        kindChoices: [
          { domain: 'email', state: 'on' },
          { domain: 'calendar', state: 'on' },
        ],
        stopChoices: [
          { domain: 'email', stopped: false, offer: 'stop' },
          { domain: 'calendar', stopped: false, offer: 'stop' },
        ],
      }),
    );
    renderHub();

    expect(await screen.findByRole('button', { name: 'Stop email' })).toBeInTheDocument();
    expect(screen.getByText(STRINGS.en['confirm.progress.stopped'])).toBeInTheDocument();
    expect(screen.queryByText(STRINGS.en['confirm.progress.stoppedByYou'])).not.toBeInTheDocument();
  });

  it('selfhost: offers Resume from /status, THIS mapping’s stops only, and says the stop is yours', async () => {
    editionFlag.selfhost = true;
    fetchStatusMock.mockResolvedValue({
      status: 'ok',
      mappings: [
        {
          mappingId: 'other-mapping',
          migrationStatus: 'active',
          domains: [],
          stops: [{ domain: 'file', stopped: false, offer: 'stop' }],
        },
        {
          mappingId: 'acme-mail',
          migrationStatus: 'active',
          domains: [row('calendar', 'stopped', { stoppedByOwner: true }), row('contact', 'in_progress')],
          stops: [
            { domain: 'calendar', stopped: true, offer: 'resume' },
            { domain: 'contact', stopped: false, offer: null, held: 'last_one_copying' },
          ],
        },
      ],
    });
    renderHub();

    expect(await screen.findByRole('button', { name: 'Resume calendar' })).toBeInTheDocument();
    expect(screen.getByText(STRINGS.en['settings.kinds.held.lastOne'])).toBeInTheDocument();
    expect(screen.getByText(STRINGS.en['confirm.progress.stoppedByYou'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop files' })).not.toBeInTheDocument();
    expect(mappingApiGet).not.toHaveBeenCalled();
  });
});

/**
 * HOW FAST THE LIVE STRIP ASKS AGAIN.
 *
 * `a-live-progress-that-needed-f5` holds that every source the strip reads
 * HAS an interval; this holds what that interval is. The two halves are
 * deliberately apart: the guard reads the page's wiring and would still pass
 * if the rate were nonsense, and these cases would still pass if the rate
 * were never wired to anything.
 */
describe('the live strip\'s refresh rate', () => {
  it('runs fast while any domain is still moving', () => {
    for (const moving of ['pending', 'in_progress']) {
      expect(
        progressRefetchInterval([{ state: 'completed' }, { state: moving }]),
        `one ${moving} domain should have earned the fast rate`,
      ).toBe(PROGRESS_POLL_ACTIVE_MS);
    }
  });

  it('drops to the idle rate when nothing is moving', () => {
    expect(
      progressRefetchInterval([{ state: 'completed' }, { state: 'failed' }, { state: 'skipped' }]),
    ).toBe(PROGRESS_POLL_IDLE_MS);
  });

  it('keeps asking when there is nothing to show yet', () => {
    // NOT `false`. A migration started from another screen has to appear here
    // without a reload too — that is the same bug one step further out, and
    // stopping on an empty list is how it would come back.
    for (const nothing of [undefined, []]) {
      expect(progressRefetchInterval(nothing)).toBe(PROGRESS_POLL_IDLE_MS);
    }
  });

  it('polls faster when active than when idle, whatever the numbers become', () => {
    expect(PROGRESS_POLL_ACTIVE_MS).toBeLessThan(PROGRESS_POLL_IDLE_MS);
  });
});

/**
 * HOW LONG, UNTIL THE FIRST PASS REPORTS (workplan 0154 T3 (a)): what the
 * review screen said, from the same count, and nothing once a pass has
 * reported, when the pass's own rate is the better answer.
 */
describe('how long, before the first pass reports (0154 T3 (a))', () => {
  const counted = (bytes: number) => ({
    domain: 'email',
    collections: 4,
    items: 18_000,
    bytes,
    discoveredAt: '2026-10-03T09:00:00.000Z',
  });

  it('says the days Gmail’s ceiling takes, and why, for a Gmail migration', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ status: 'paused', sourceType: 'gmail' }));
    mappingDiscoveryMock.mockResolvedValue({ mappingId: 'acme-mail', discovered: true, domains: [counted(10.4e9)] });
    renderHub();
    expect(
      await screen.findByText('About 4 to 5 days, because Google lets a mailbox download 2.3 GB a day.'),
    ).toBeInTheDocument();
    expect(screen.getByText('How long:')).toBeInTheDocument();
  });

  it('says it will know after the first hour, for a provider with no published ceiling', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ status: 'paused', sourceType: 'imap', sourceConfig: { host: 'mail.example.com' } }));
    mappingDiscoveryMock.mockResolvedValue({ mappingId: 'acme-mail', discovered: true, domains: [counted(30e9)] });
    renderHub();
    expect(await screen.findByText('Depends on the provider; we will know after the first hour.')).toBeInTheDocument();
  });

  it('says nothing once a pass has reported, and does not ask for the count', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        sourceType: 'gmail',
        domainStatus: [
          {
            domain: 'email',
            state: 'completed',
            itemsSynced: 12,
            itemsFailed: 0,
            bytesTransferred: 0,
            itemsRetrying: 0,
            itemsNeedingDecision: 0,
            lastSyncedAt: '2026-10-03T09:00:00.000Z',
          },
        ],
      }),
    );
    mappingDiscoveryMock.mockResolvedValue({ mappingId: 'acme-mail', discovered: true, domains: [counted(10.4e9)] });
    // The count as the page read it before the pass, still in the cache.
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(['mapping-discovery', 'acme-mail'], {
      mappingId: 'acme-mail',
      discovered: true,
      domains: [counted(10.4e9)],
    });
    renderHub('acme-mail', qc);
    await screen.findByRole('heading', { name: 'Acme mail' });
    expect(screen.queryByText('How long:')).not.toBeInTheDocument();
    expect(mappingDiscoveryMock).not.toHaveBeenCalled();
  });

  it('selfhost: reads the appliance’s count, keyed by this migration', async () => {
    editionFlag.selfhost = true;
    fetchStatusMock.mockResolvedValue({
      status: 'ok',
      mappings: [{ mappingId: 'acme-mail', migrationStatus: 'paused', sourceType: 'gmail', domains: [] }],
    });
    fetchAllDiscoveryMock.mockResolvedValue({ 'acme-mail': [counted(1.2e9)], other: [counted(99e9)] });
    renderHub();
    expect(
      await screen.findByText('Within a day, because this mailbox holds less than the 2.3 GB Google lets one download a day.'),
    ).toBeInTheDocument();
  });
});

/**
 * HOW LONG, DURING THE COPY (workplan 0154 T3 (b)): once anything was copied,
 * from the last passes' own pace and what is left of T2's totals, in place of
 * the count's estimate; nothing once nothing is left. Only while a first copy
 * runs: kept in step, ready to switch, switching, done or held say nothing
 * (UX sweep, 2026-10-17).
 */
describe('how long, during the copy (0154 T3 (b))', () => {
  const DAY = 86_400_000;
  const T0 = Date.parse('2026-10-01T02:00:00.000Z');
  /** Newest first: a pass a day, each 50 minutes. */
  const passes = (...items: number[]) =>
    items.map((n, i) => {
      const start = T0 + (items.length - 1 - i) * DAY;
      return {
        id: `r-${i}`,
        mappingId: 'acme-mail',
        type: 'delta',
        kind: 'initial_copy',
        status: 'success',
        startedAt: new Date(start).toISOString(),
        finishedAt: new Date(start + 50 * 60_000).toISOString(),
        itemsProcessed: n,
        errors: 0,
        createdAt: new Date(start).toISOString(),
        events: [],
      };
    });
  /** A data type still in its first copy: no pass over it has completed. */
  const row = (over: Record<string, unknown> = {}) => ({
    domain: 'email',
    state: 'in_progress',
    itemsSynced: 10_000,
    itemsFound: 19_000,
    itemsFailed: 0,
    bytesTransferred: 0,
    itemsRetrying: 0,
    itemsNeedingDecision: 0,
    ...over,
  });
  const LAST_PASS = '2026-10-03T02:50:00.000Z';
  const counted = {
    mappingId: 'acme-mail',
    discovered: true,
    domains: [{ domain: 'email', collections: 4, items: 19_000, bytes: 10.4e9, discoveredAt: '2026-10-01T00:00:00.000Z' }],
  };

  it('says the range the last passes’ pace gives, in place of the count’s estimate', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ sourceType: 'gmail', domainStatus: [row()] }));
    fetchRunsMock.mockResolvedValue({ runs: passes(2_000, 1_500, 1_200) });
    renderHub();
    expect(await screen.findByText('About 4 to 8 days more, from the last 3 passes.')).toBeInTheDocument();
    expect(mappingDiscoveryMock).not.toHaveBeenCalled();
  });

  /**
   * A FIRST COPY CUT SHORT AT EACH PASS'S DEADLINE completes nothing for days:
   * what was copied decides when the passes' pace replaces the count's
   * estimate, not a completed pass.
   */
  it('keeps the count’s estimate until something is copied, then says the range in its place', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ sourceType: 'gmail', domainStatus: [row({ itemsSynced: 0 })] }));
    mappingDiscoveryMock.mockResolvedValue(counted);
    fetchRunsMock.mockResolvedValue({ runs: passes(2_000, 1_500, 1_200) });
    const { unmount } = renderHub();
    expect(
      await screen.findByText('About 4 to 5 days, because Google lets a mailbox download 2.3 GB a day.'),
    ).toBeInTheDocument();
    expect(document.querySelector('[data-time-while-copying]')).toBeNull();
    unmount();

    // Copied, and no pass has completed yet.
    mappingApiGet.mockResolvedValue(aMapping({ sourceType: 'gmail', domainStatus: [row()] }));
    renderHub();
    expect(await screen.findByText('About 4 to 8 days more, from the last 3 passes.')).toBeInTheDocument();
    expect(screen.queryByText(/because Google lets a mailbox download/)).not.toBeInTheDocument();
  });

  it('says it will know after three passes, and how many it has', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ sourceType: 'gmail', domainStatus: [row()] }));
    fetchRunsMock.mockResolvedValue({ runs: passes(2_000) });
    renderHub();
    expect(await screen.findByText('We will know after three passes; 1 so far.')).toBeInTheDocument();
  });

  it('names the provider that slowed it, first', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({ sourceType: 'o365', domainStatus: [row({ lastErrorCategory: 'rate_limited' })] }),
    );
    fetchRunsMock.mockResolvedValue({ runs: passes(2_000, 1_500, 1_200) });
    renderHub();
    expect(
      await screen.findByText('Slowed by Microsoft 365. About 4 to 8 days more, from the last 3 passes.'),
    ).toBeInTheDocument();
  });

  /** Kept in step has no time left; a total nobody counted has no remainder (hard rule 9). */
  it('says nothing once nothing is left, or where a total is not known', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({ sourceType: 'gmail', domainStatus: [row({ state: 'completed', itemsSynced: 19_000 })] }),
    );
    fetchRunsMock.mockResolvedValue({ runs: passes(2_000, 1_500, 1_200) });
    const { unmount } = renderHub();
    // The run history has landed, so the line had what it needed.
    await screen.findByText('2,000 items this pass');
    expect(screen.queryByText('How long:')).not.toBeInTheDocument();
    unmount();

    mappingApiGet.mockResolvedValue(aMapping({ sourceType: 'gmail', domainStatus: [row({ itemsFound: undefined })] }));
    renderHub();
    await screen.findByText('2,000 items this pass');
    expect(screen.queryByText('How long:')).not.toBeInTheDocument();
  });

  /**
   * GLOSSARY T3 (b): *Kept in step has no time left.* The gap between what the
   * count found and what a completed pass copied is not a copy still to come;
   * divided by the small passes that keep it in step, it read *Up to 4 days
   * more* beside *Ready to switch*.
   */
  it('says nothing for a data type kept in step, however far its count is from what was found', async () => {
    const kept = row({ state: 'completed', lastSyncedAt: LAST_PASS });
    mappingApiGet.mockResolvedValue(aMapping({ sourceType: 'gmail', domainStatus: [kept] }));
    fetchRunsMock.mockResolvedValue({ runs: passes(2_000, 1_500, 1_200) });
    // With the progress read, which says Kept in step, and before it, from the row itself.
    for (const progress of [
      () =>
        Promise.resolve({
          mappings: [
            {
              mappingId: 'acme-mail',
              domains: [{ domain: 'email', state: 'completed', phase: 'active', itemsSynced: 10_000, itemsFound: 19_000, bytesTransferred: 0, lastSyncedAt: LAST_PASS }],
              check: { state: 'not_run' },
            },
          ],
        }),
      () => new Promise(() => undefined),
    ]) {
      fetchProgressMock.mockImplementation(progress);
      const { unmount } = renderHub();
      await screen.findByText('2,000 items this pass');
      expect(screen.queryByText('How long:')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('says nothing while it switches, or held after it copied something', async () => {
    fetchRunsMock.mockResolvedValue({ runs: passes(2_000, 1_500, 1_200) });
    mappingDiscoveryMock.mockResolvedValue(counted);
    for (const status of ['cutover', 'paused']) {
      mappingApiGet.mockResolvedValue(aMapping({ status, sourceType: 'gmail', domainStatus: [row()] }));
      const { unmount } = renderHub();
      await screen.findByText('2,000 items this pass');
      expect(screen.queryByText('How long:'), status).not.toBeInTheDocument();
      // Nor the count's estimate: something was copied.
      expect(mappingDiscoveryMock, status).not.toHaveBeenCalled();
      unmount();
    }
  });
});

/**
 * WHEN THE DETAILS CANNOT BE READ, a way to ask again now (UX sweep,
 * 2026-10-17). The read comes again by itself within half a minute; the
 * page said only an amber sentence until then.
 */
describe('a detail read that failed', () => {
  it('offers to try again, and reads the details again when pressed', async () => {
    mappingApiGet.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(aMapping());
    renderHub();
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByText(/Could not read this migration's details/)).toBeInTheDocument();
    // It shares a line with that sentence, so colour alone would hide it:
    // underlined always, not only on hover (a11y-prose-links-invisible).
    expect(retry.className.split(/\s+/)).toContain('underline');
    fireEvent.click(retry);
    expect(await screen.findByRole('heading', { name: 'Acme mail' })).toBeInTheDocument();
    expect(mappingApiGet).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});

/**
 * THE STEPS SAY WHAT IS TRUE OF THIS MIGRATION (UX sweep, 2026-10-17): a
 * migration that moves no mail has no mail delivery to switch, and one that
 * has never run has compared nothing, so its empty queues are not done.
 */
describe('the steps, of this migration’s own facts', () => {
  it('says Finish without the mail for a migration that moves none', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ syncConfig: { domains: ['file'] } }));
    renderHub();
    await vi.waitFor(() => expect(step('finish').textContent).toContain('Switch to the new account, then end'));
    expect(step('finish').textContent).not.toContain('mail');
  });

  it('says the empty queues of a migration that never ran are not yet, not done', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ status: 'paused' }));
    renderHub();
    await vi.waitFor(() => expect(step('moves').textContent).toContain('Not yet'));
    for (const key of ['deletions', 'moves', 'failures']) {
      expect(step(key).textContent, key).toContain('None');
      expect(step(key).textContent, key).not.toContain('Done');
    }
  });
});

describe('the new address, on a migration’s page (0168 §6.3, D5)', () => {
  const CONFIRMED = {
    oldAddress: 'name@gmail.com',
    oldKey: 'name@gmail.com',
    newAddress: 'first@example.org',
    state: 'confirmed',
    setBy: null,
    setByYou: true,
    confirmedBy: null,
    confirmedByYou: true,
    confirmedByThePerson: false,
    createdAt: '2026-11-22T10:00:00.000Z',
    confirmedAt: '2026-11-22T10:00:00.000Z',
    person: null,
  };
  /** A contacts row whose last pass said these address counts. */
  const contactRow = (lastPass?: Record<string, number>) => ({
    domain: 'contact',
    state: 'completed',
    itemsSynced: 12,
    itemsFailed: 0,
    bytesTransferred: 0,
    itemsRetrying: 0,
    itemsNeedingDecision: 0,
    ...(lastPass === undefined ? {} : { lastPass: { items: 12, ...lastPass } }),
  });
  /** A contacts migration in this lifecycle, as managed's detail reads it. */
  const contacts = (status: string, lastPass?: Record<string, number>) =>
    aMapping({ status, syncConfig: { domains: ['contact'] }, domainStatus: [contactRow(lastPass)] });
  /**
   * The same migration in the edition the test runs: the detail on managed,
   * the status on the appliance, which reads no detail.
   */
  const onEdition = (selfhost: boolean, status: string, lastPass?: Record<string, number>) => {
    editionFlag.selfhost = selfhost;
    if (selfhost) {
      fetchStatusMock.mockResolvedValue({
        status: 'ok',
        mappings: [{ mappingId: 'acme-mail', migrationStatus: status, domains: [contactRow(lastPass)] }],
      });
    } else {
      mappingApiGet.mockResolvedValue(contacts(status, lastPass));
    }
  };
  const PRESS = 'Apply the new addresses here too';

  it('says nothing where no copy carries a change and none waits', async () => {
    mappingApiGet.mockResolvedValue(contacts('active'));
    renderHub();
    await screen.findByRole('heading', { level: 2, name: 'Acme mail' });
    expect(screen.queryByText(/Your new address is used/)).toBeNull();
  });

  it('says nothing on a migration the table does not change, though the organisation confirmed a row (S12)', async () => {
    // The child's address changed; nothing on Dad's migration names it.
    addressTableMock.mockResolvedValue({ rows: [CONFIRMED], door: 'api', file: null });
    mappingApiGet.mockResolvedValue(contacts('active', { addressChanged: 0, addressChangesCarried: 0 }));
    renderHub();
    await screen.findByRole('heading', { level: 2, name: 'Acme mail' });
    expect(screen.queryByText(/Your new address is used/)).toBeNull();
  });

  it('says the new address is used, and the last pass’s count, where its copies carry a change', async () => {
    addressTableMock.mockResolvedValue({ rows: [CONFIRMED], door: 'api', file: null });
    mappingApiGet.mockResolvedValue(contacts('active', { addressChanged: 3, addressChangesCarried: 3 }));
    renderHub();
    expect(
      await screen.findByText('Your new address is used in contacts, calendars and tasks · Changed in the last pass: 3'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: PRESS })).toBeNull();
  });

  it('says how many copies keep the old address for want of a version to guard the write (S1)', async () => {
    mappingApiGet.mockResolvedValue(contacts('active', { addressChangesUnguarded: 2 }));
    renderHub();
    expect(
      await screen.findByText(/^Keep the old address: 2\. The new provider offers no safe way to update them/),
    ).toBeInTheDocument();
  });

  it('says the copies changed in the old account after the switch apart, and never offers the press for them', async () => {
    // The owner, 2026-11-23: "2) b." (ADR-0055 decision 6).
    mappingApiGet.mockResolvedValue(contacts('cutover', { addressChangesCarried: 1, addressChangesLeft: 2 }));
    renderHub();
    expect(
      await screen.findByText(/^Changed in your old account after the switch, not updated: 2\./),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: PRESS })).toBeNull();
  });

  it.each([false, true])(
    'past the switch, offers the press where copies wait, on the appliance %s too, and sends the table it showed',
    async (selfhost) => {
      addressTableMock.mockResolvedValue({ rows: [CONFIRMED], door: selfhost ? 'page' : 'api', file: null });
      onEdition(selfhost, 'cutover', { addressChangesCarried: 1, addressChangesWaiting: 2 });
      renderHub();
      expect(await screen.findByText(/Waiting for it: 2\./)).toBeInTheDocument();
      fireEvent.click(await screen.findByRole('button', { name: PRESS }));
      expect(await screen.findByRole('status')).toHaveTextContent('The next pass applies the new addresses here.');
      expect(applyHereMock).toHaveBeenCalledWith('acme-mail', addressTablePressDigest([CONFIRMED]));
    },
  );

  // Each data type ends on its own (0128 D8). The offer counted the last pass
  // of one that had ended, and a press on it changed nothing (2026-12-23).
  it.each([false, true])(
    'counts only the data types a press reaches, and says what comes first for one that has ended, on the appliance %s too',
    async (selfhost) => {
      const ending = (domain: string, phase: string) => ({ domain, phase, stopped: false, offers: ['keep'] });
      const waitingRow = (domain: string, waiting: number) => ({ ...contactRow({ addressChangesWaiting: waiting }), domain });
      const answer = (contact: string) => {
        const endings = [ending('contact', contact), ending('calendar', 'cutover')];
        const rows = [waitingRow('contact', 2), waitingRow('calendar', contact === 'done' ? 5 : 0)];
        editionFlag.selfhost = selfhost;
        if (selfhost) {
          fetchStatusMock.mockResolvedValue({
            status: 'ok',
            mappings: [{ mappingId: 'acme-mail', migrationStatus: 'cutover', domains: rows, endings }],
          });
        } else {
          mappingApiGet.mockResolvedValue(
            aMapping({
              status: 'cutover',
              syncConfig: { domains: ['contact', 'calendar'] },
              domainStatus: rows,
              endingChoices: endings,
            } as never),
          );
        }
      };
      const ENDED = /^Keep the old address: 2\. Their data type has ended here, so no pass changes them\. To change them, choose Keep copying on the Finish page first\.$/;
      addressTableMock.mockResolvedValue({ rows: [CONFIRMED], door: selfhost ? 'page' : 'api', file: null });

      answer('done');
      const { unmount } = renderHub();
      expect(await screen.findByText(ENDED)).toBeInTheDocument();
      // The five of the calendars are offered, and not the two of the contacts.
      expect(await screen.findByText(/Waiting for it: 5\./)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: PRESS })).toBeInTheDocument();
      unmount();

      // Kept, a press reaches it: the way back the line names.
      answer('continuous');
      renderHub();
      expect(await screen.findByText(/Waiting for it: 2\./)).toBeInTheDocument();
      expect(screen.queryByText(/^Keep the old address/)).toBeNull();
    },
  );

  // Past its grace period with nobody choosing, a data type copies nothing
  // (0128 D7): the press said *the next pass applies the new addresses here*,
  // and none came (2026-12-24).
  it.each([false, true])(
    'offers no press for a data type whose grace period ended with nobody choosing, on the appliance %s too',
    async (selfhost) => {
      const ending = (domain: string, over: object = {}) => ({ domain, phase: 'cutover', stopped: false, offers: ['end', 'keep'], ...over });
      const endings = [ending('contact', { graceEndedAt: '2026-12-20T09:00:00.000Z' }), ending('calendar')];
      const rows = [
        { ...contactRow({ addressChangesWaiting: 2 }), domain: 'contact' },
        { ...contactRow({ addressChangesWaiting: 5 }), domain: 'calendar' },
      ];
      editionFlag.selfhost = selfhost;
      if (selfhost) {
        fetchStatusMock.mockResolvedValue({
          status: 'ok',
          mappings: [{ mappingId: 'acme-mail', migrationStatus: 'cutover', domains: rows, endings }],
        });
      } else {
        mappingApiGet.mockResolvedValue(
          aMapping({
            status: 'cutover',
            syncConfig: { domains: ['contact', 'calendar'] },
            domainStatus: rows,
            endingChoices: endings,
          } as never),
        );
      }
      addressTableMock.mockResolvedValue({ rows: [CONFIRMED], door: selfhost ? 'page' : 'api', file: null });
      renderHub();
      expect(
        await screen.findByText(
          'Keep the old address: 2. The grace period of their data type ended and nobody chose, so no pass changes them. To change them, choose Keep copying on the Finish page first.',
        ),
      ).toBeInTheDocument();
      // The five of the calendars, still in their grace period, are offered, and not the two of the contacts.
      expect(await screen.findByText(/Waiting for it: 5\./)).toBeInTheDocument();
    },
  );

  it('offers no press where all that waits has ended', async () => {
    addressTableMock.mockResolvedValue({ rows: [CONFIRMED], door: 'api', file: null });
    mappingApiGet.mockResolvedValue(contacts('done', { addressChangesWaiting: 1 }));
    renderHub();
    expect(await screen.findByText(/^Keep the old address: 1\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: PRESS })).toBeNull();
  });

  it('offers no press where nothing waits, past the switch', async () => {
    addressTableMock.mockResolvedValue({ rows: [CONFIRMED], door: 'api', file: null });
    mappingApiGet.mockResolvedValue(contacts('cutover', { addressChangesCarried: 1, addressChangesWaiting: 0 }));
    renderHub();
    await screen.findByText(/Your new address is used/);
    expect(screen.queryByRole('button', { name: PRESS })).toBeNull();
  });

  it.each([false, true])(
    'offers no press once the migration is done, on the appliance %s too: no pass runs to apply it',
    async (selfhost) => {
      addressTableMock.mockResolvedValue({ rows: [CONFIRMED], door: selfhost ? 'page' : 'api', file: null });
      onEdition(selfhost, 'done', { addressChangesCarried: 1, addressChangesWaiting: 2 });
      renderHub();
      await screen.findByText(/Your new address is used/);
      expect(screen.queryByRole('button', { name: PRESS })).toBeNull();
    },
  );

  it('keeps the press when the last row is gone and copies still carry it, and sends the digest of no rows (S5 (c))', async () => {
    mappingApiGet.mockResolvedValue(contacts('cutover', { addressChangesCarried: 2, addressChangesWaiting: 2 }));
    renderHub();
    fireEvent.click(await screen.findByRole('button', { name: PRESS }));
    await screen.findByRole('status');
    expect(applyHereMock).toHaveBeenCalledWith('acme-mail', addressTablePressDigest([]));
  });

  it('says the refusal of a table that moved since, and reads the table again (S5 (d))', async () => {
    addressTableMock.mockResolvedValue({ rows: [CONFIRMED], door: 'api', file: null });
    applyHereMock.mockRejectedValue(
      new AxiosError('Request failed with status code 409', AxiosError.ERR_BAD_REQUEST, undefined, undefined, {
        status: 409,
        data: { error: 'address_table_moved', message: ADDRESS_TABLE_MOVED.en, messageNl: ADDRESS_TABLE_MOVED.nl },
      } as never),
    );
    mappingApiGet.mockResolvedValue(contacts('cutover', { addressChangesWaiting: 1 }));
    renderHub();
    // The press is offered once the table is read: a read after it is the refetch.
    const button = await screen.findByRole('button', { name: PRESS });
    const asked = addressTableMock.mock.calls.length;
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent(ADDRESS_TABLE_MOVED.en);
    await vi.waitFor(() => expect(addressTableMock.mock.calls.length).toBeGreaterThan(asked));
  });
});

/**
 * THE LAST 90 DAYS FIRST (workplan 0170 §7.2, §7.3): each state of a
 * migration's window, as its page draws it. A migration of only the last 90
 * days, before and after *Copy everything*; one of everything while its last
 * 90 days are copied (phase A), and once they are in and the older items come
 * (phase B).
 */
describe('the last 90 days first (0170)', () => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString();
  const stripRow = (domain: string, state: string, over: Record<string, unknown> = {}) => ({
    domain,
    state,
    itemsSynced: 12,
    itemsFailed: 0,
    bytesTransferred: 0,
    itemsRetrying: 0,
    itemsNeedingDecision: 0,
    ...over,
  });
  const progressRow = (domain: string, state: string, over: Record<string, unknown> = {}) => ({
    domain,
    state,
    phase: 'active',
    itemsSynced: 12,
    bytesTransferred: 0,
    ...over,
  });
  const kept = { lastSyncedAt: yesterday };
  const windowOf = (over: Record<string, unknown> = {}) => ({
    recentOnly: false,
    since: '2026-08-26T00:00:00.000Z',
    in: [],
    copying: [],
    ...over,
  });
  const line = () => document.querySelector('[data-window-line]')?.textContent;
  const chip = () => document.querySelector('[data-chip="last-90-days"]');
  /** The progress read says a 90-day migration is one, as the window does: each line reads it there. */
  const progressOf = (
    domains: unknown[],
    check: Record<string, unknown> = { state: 'not_run' },
    over: Record<string, unknown> = {},
  ) => ({
    mappings: [{ mappingId: 'acme-mail', domains, check, ...over }],
  });

  /** Kept in step, the check passed and nothing blocks Finish: ready to switch, but for D8. */
  function aRecentOnlyMigrationReadyButForD8(recentOnly = true) {
    mappingApiGet.mockResolvedValue(
      aMapping({
        syncConfig: { domains: ['email', 'contact'] },
        domainStatus: [stripRow('email', 'completed', kept), stripRow('contact', 'completed', kept)],
        window: windowOf({ recentOnly, in: ['email'] }),
      }),
    );
    fetchProgressMock.mockResolvedValue(
      progressOf(
        [progressRow('email', 'completed', kept), progressRow('contact', 'completed', kept)],
        { state: 'passed', at: yesterday },
        recentOnly ? { recentOnly: true } : {},
      ),
    );
    fetchAttentionMock.mockResolvedValue({
      mappings: [
        {
          mappingId: 'acme-mail',
          pendingDecisions: 0,
          deletionsWaiting: 0,
          movesWaiting: 0,
          failuresWaiting: 0,
          readyForCutover: true,
          autoApplied: 0,
          sharingOpen: 0,
        },
      ],
    });
  }

  it('a 90-day migration: its chip, kept in step for the window, and Copy everything where the switch would be', async () => {
    aRecentOnlyMigrationReadyButForD8();
    renderHub();
    await vi.waitFor(() => expect(chip()).not.toBeNull());
    expect(chip()!.textContent).toBe('Last 90 days');
    expect(chip()!.getAttribute('href')).toBe('/docs/start#last-90-days-only');
    // D8: never Ready to switch, whatever the check says.
    await vi.waitFor(() => expect(line()).toBe('Kept in step for the last 90 days.'));
    const header = screen.getByRole('heading', { name: 'Acme mail' }).parentElement!;
    expect(header.textContent).toContain('Kept in step');
    expect(header.textContent).not.toContain('Ready to switch');
    // Finish waits for Copy everything, and is not the next step.
    await vi.waitFor(() => expect(step('finish').textContent).toContain('After Copy everything'));
    expect(step('finish').textContent).toContain('Not yet');
    expect(step('finish').textContent).not.toContain('Needs you');
    expect(screen.getByRole('button', { name: 'Copy everything' })).toBeInTheDocument();
  });

  it('Copy everything asks once, then broadens it; nothing is sent before the second press', async () => {
    aRecentOnlyMigrationReadyButForD8();
    mappingCopyEverythingMock.mockResolvedValue({ id: 'acme-mail', updatedAt: yesterday });
    renderHub();
    fireEvent.click(await screen.findByRole('button', { name: 'Copy everything' }));
    expect(screen.getByText('Copy everything older too? What is there stays.')).toBeInTheDocument();
    expect(mappingCopyEverythingMock).not.toHaveBeenCalled();

    // Cancel closes it, and sends nothing.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Copy everything older too? What is there stays.')).toBeNull();
    expect(mappingCopyEverythingMock).not.toHaveBeenCalled();

    await vi.waitFor(() => expect(step('check').textContent).toContain('Passed'));
    const progressReads = fetchProgressMock.mock.calls.length;
    // The server forgot the check with the 90 days it was over, and the older items come.
    fetchProgressMock.mockResolvedValue(progressOf([progressRow('email', 'in_progress'), progressRow('contact', 'completed', kept)]));

    fireEvent.click(screen.getByRole('button', { name: 'Copy everything' }));
    const group = screen.getByRole('group', { name: 'Copy everything' });
    fireEvent.click(within(group).getByRole('button', { name: 'Copy everything' }));
    await vi.waitFor(() => expect(mappingCopyEverythingMock).toHaveBeenCalledWith('acme-mail'));
    // The page reads the migration again rather than guess its new state.
    await vi.waitFor(() => expect(mappingApiGet.mock.calls.length).toBeGreaterThan(1));
    // And its progress and check, which said *Passed* until the poll came round (2026-12-23).
    expect(fetchProgressMock.mock.calls.length).toBeGreaterThan(progressReads);
    await vi.waitFor(() => expect(step('check').textContent).toContain('Not run yet'));
    expect(step('finish').textContent).toContain('Not yet');
  });

  it('is not offered of a finished one: no pass runs over it, and the server refuses it', async () => {
    aRecentOnlyMigrationReadyButForD8();
    mappingApiGet.mockResolvedValue(
      aMapping({
        status: 'done',
        syncConfig: { domains: ['email'] },
        domainStatus: [stripRow('email', 'completed', kept)],
        window: windowOf({ recentOnly: true, in: ['email'] }),
      }),
    );
    renderHub();
    // Still said to be of the last 90 days: that is what it copied.
    await vi.waitFor(() => expect(chip()).not.toBeNull());
    expect(screen.queryByRole('button', { name: 'Copy everything' })).toBeNull();
  });

  it('says the server’s refusal beside the button', async () => {
    aRecentOnlyMigrationReadyButForD8();
    mappingCopyEverythingMock.mockRejectedValue(new Error('This migration is being switched over.'));
    renderHub();
    fireEvent.click(await screen.findByRole('button', { name: 'Copy everything' }));
    const group = screen.getByRole('group', { name: 'Copy everything' });
    fireEvent.click(within(group).getByRole('button', { name: 'Copy everything' }));
    expect(await screen.findByText(/^Not changed:/)).toHaveTextContent('This migration is being switched over.');
  });

  it('broadened: no chip, no Copy everything, and Finish as for any migration', async () => {
    aRecentOnlyMigrationReadyButForD8(false);
    renderHub();
    const header = (await screen.findByRole('heading', { name: 'Acme mail' })).parentElement!;
    await vi.waitFor(() => expect(header.textContent).toContain('Ready to switch'));
    expect(chip()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy everything' })).toBeNull();
    // Its older items are in too: the milestone has nothing more to say.
    expect(line()).toBeUndefined();
    expect(step('finish').textContent).not.toContain('After Copy everything');
    expect(step('finish').textContent).toContain('Needs you');
  });

  it('phase A running: Copying your last 90 days first', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        syncConfig: { domains: ['email', 'file'] },
        domainStatus: [stripRow('email', 'in_progress'), stripRow('file', 'in_progress')],
        window: windowOf({ in: ['email'], copying: ['file'] }),
      }),
    );
    fetchProgressMock.mockResolvedValue(
      progressOf([progressRow('email', 'in_progress'), progressRow('file', 'in_progress')]),
    );
    renderHub();
    await vi.waitFor(() => expect(line()).toBe('Copying your last 90 days first.'));
    expect(chip()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy everything' })).toBeNull();
  });

  it('phase A done, phase B running: the milestone, and older items still coming', async () => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        syncConfig: { domains: ['email', 'calendar', 'contact'] },
        domainStatus: [stripRow('email', 'in_progress'), stripRow('calendar', 'completed', kept)],
        window: windowOf({ in: ['email', 'calendar'] }),
      }),
    );
    fetchProgressMock.mockResolvedValue(
      progressOf([
        progressRow('email', 'in_progress'),
        progressRow('calendar', 'completed', kept),
        progressRow('contact', 'completed', kept),
      ]),
    );
    renderHub();
    await vi.waitFor(() => expect(line()).toBe('Your last 90 days are in. Older items are still coming.'));
  });

  // Both rows carry a category; only one of them will never finish a pass.
  it.each([
    ['a folder that was left out: no older items are promised', { lastErrorCategory: 'target_refused', leftOut: true }, undefined],
    [
      'a pass the provider slowed down: the older items do come',
      { lastErrorCategory: 'rate_limited' },
      'Your last 90 days are in. Older items are still coming.',
    ],
  ])('phase B, with %s', async (_what, over, words) => {
    mappingApiGet.mockResolvedValue(
      aMapping({
        syncConfig: { domains: ['file'] },
        domainStatus: [stripRow('file', 'in_progress', over)],
        window: windowOf({ in: ['file'] }),
      }),
    );
    fetchProgressMock.mockResolvedValue(progressOf([progressRow('file', 'in_progress')]));
    renderHub();
    const header = (await screen.findByRole('heading', { name: 'Acme mail' })).parentElement!;
    await vi.waitFor(() => expect(header.textContent).toContain('Copying'));
    expect(line()).toBe(words);
  });

  it('on the appliance: the chip and the D8 rule from /status, and no button, as its mapping file broadens it', async () => {
    editionFlag.selfhost = true;
    fetchStatusMock.mockResolvedValue({
      status: 'ok',
      mappings: [
        {
          mappingId: 'acme-mail',
          migrationStatus: 'active',
          domains: [stripRow('email', 'completed', kept)],
          window: windowOf({ recentOnly: true, in: ['email'] }),
        },
      ],
    });
    // Its check passed, over the 90 days it has: that is not ready to switch.
    fetchProgressMock.mockResolvedValue(
      progressOf([progressRow('email', 'completed', kept)], { state: 'passed', at: yesterday }, { recentOnly: true }),
    );
    fetchAttentionMock.mockResolvedValue({
      mappings: [
        {
          mappingId: 'acme-mail',
          pendingDecisions: 0,
          deletionsWaiting: 0,
          movesWaiting: 0,
          failuresWaiting: 0,
          readyForCutover: false,
          autoApplied: 0,
          sharingOpen: 0,
        },
      ],
    });
    renderHub();
    await vi.waitFor(() => expect(chip()).not.toBeNull());
    expect(chip()!.getAttribute('href')).toBe('/docs/start#self-hosted');
    await vi.waitFor(() => expect(line()).toBe('Kept in step for the last 90 days.'));
    await vi.waitFor(() => expect(step('finish').textContent).toContain('After Copy everything'));
    expect(step('finish').textContent).toContain('Not yet');
    expect(screen.queryByRole('button', { name: 'Copy everything' })).toBeNull();
    expect(mappingApiGet).not.toHaveBeenCalled();
  });

  it('says nothing of a window the server does not report', async () => {
    renderHub();
    await screen.findByRole('heading', { name: 'Acme mail' });
    await vi.waitFor(() => expect(step('finish').textContent).toContain('Not yet'));
    expect(line()).toBeUndefined();
    expect(chip()).toBeNull();
  });
});

describe('nothing left to do (terms §8; 0189 T21)', () => {
  it('asks whether to keep it or finish it, by its name, where the mail opens this page', async () => {
    fetchAttentionMock.mockResolvedValue(attention({ keepOrFinish: { why: 'copied', since: '2026-11-28T12:00:00Z' } }));
    renderHub();
    const asked = await screen.findByRole('group', { name: 'Acme mail: keep it, or finish it?' });
    expect(asked.textContent).toContain('Everything has been copied since November 28, 2026.');
    expect(within(asked).getByRole('link', { name: 'Finish' }).getAttribute('href')).toBe('/mappings/acme-mail/finish');
    // Above the steps, which it is about.
    expect(asked.compareDocumentPosition(step('deletions')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('asks nothing where no question stands', async () => {
    renderHub();
    await screen.findByRole('heading', { name: 'Acme mail' });
    await vi.waitFor(() => expect(step('deletions').textContent).toContain('None'));
    expect(screen.queryByRole('group', { name: /keep it, or finish it/ })).toBeNull();
  });

  // Nobody pressed Pause, so its chip alone would puzzle whoever comes back to it.
  it('says why it stands still once it stopped because nobody confirmed it, and leads to the way on', async () => {
    mappingApiGet.mockResolvedValue(aMapping({ status: 'paused', stoppedUnconfirmed: '2028-03-01' }));
    renderHub();
    const said = await screen.findByText(/^Stopped on March 1, 2028\./);
    expect(within(said).getByRole('link', { name: 'Review and start' }).getAttribute('href')).toBe('/mappings/acme-mail/confirm');
  });
});
