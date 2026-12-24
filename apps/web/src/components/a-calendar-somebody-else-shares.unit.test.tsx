// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A CALENDAR SOMEBODY ELSE SHARES (workplan 0171 T6, D1 (a); the owner's "yes
 * to all", 2026-12-24).
 *
 * It is left to its owner's migration, so a person has to be told before
 * *Start*, and be able to say otherwise for the one whose owner is not moving.
 * A calendar nobody mentioned is one somebody misses after the switch.
 *
 * What this holds:
 *
 *  1. Each such calendar stands under the count, with its owner and how much is
 *     in it, and with its own *Copy anyway*, which a screen reader hears with
 *     the calendar's name. Nothing stands there where there is none.
 *  2. A press sends the whole choice, since that is what the route takes, and
 *     nothing else. The count follows it without being taken again.
 *  3. A press while another is being saved is let go: it would send a list that
 *     lacks the other. The tick keeps the keyboard's place.
 *  4. A save that failed puts the tick back and says why, never *Saved*.
 *  5. An account a person connected themselves: how many, without names, and
 *     one tick for all of them (ADR-0035 decision 5).
 *  6. On a migration already running the list stands on its page, until no pass
 *     reads its calendars any more.
 *  7. The appliance's list names each path, and where to write it.
 *  8. The client keeps what the count says of a calendar, which `z.object`
 *     would drop, and its save asks for this one thing.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AxiosError, AxiosHeaders } from 'axios';
import { countedAsChosen, type DiscoveryCollection, type DiscoveryRecord } from '@openmig/shared';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';

const { put, editionFlag, statusMock, allDiscoveryMock } = vi.hoisted(() => ({
  put: vi.fn(),
  editionFlag: { selfhost: false },
  statusMock: vi.fn(),
  allDiscoveryMock: vi.fn(),
}));

vi.mock('../services/edition', () => ({ isSelfHost: () => editionFlag.selfhost }));
vi.mock('../services/platform-service', () => ({ fetchPlatformPause: vi.fn().mockResolvedValue({ held: false }) }));
vi.mock('../services/operating-service', () => ({
  fetchRuns: vi.fn().mockResolvedValue({ runs: [] }),
  fetchStatus: statusMock,
  fetchAttention: vi.fn().mockResolvedValue({ mappings: [] }),
  fetchAllDiscovery: allDiscoveryMock,
  fetchPeople: vi.fn().mockResolvedValue({ people: [], unassigned: [] }),
  fetchDestinationSpace: vi.fn().mockResolvedValue([]),
  fetchScopeManifest: vi.fn().mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] }),
  fetchSharedAddresses: vi.fn().mockResolvedValue({ addresses: [] }),
  fetchFailures: vi.fn(),
  startMigration: vi.fn(),
}));
vi.mock('../services/progress-service', () => ({ fetchProgress: vi.fn().mockResolvedValue({ mappings: [] }) }));
vi.mock('../services/address-change-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/address-change-service.ts')>()),
  fetchAddressChanges: vi.fn(async () => ({ rows: [], door: 'page', file: null })),
}));
// The one call this is about goes through the real client; the reads are the
// double's below.
vi.mock('../services/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../services/api.ts')>();
  return { ...real, default: { ...real.default, put } };
});

import { DiscoveryResponseSchema, mappingApi, scopeManifestApi, type Mapping } from '../services/mapping-service.ts';
import { ConfirmMigration } from './ConfirmMigration.tsx';
import MappingDetail from '../pages/MappingDetail.tsx';
import Confirm from '../pages/Confirm.tsx';
import { sharedCalendarsOf } from './SharedCalendars.tsx';

const NL = STRINGS.nl;
const EN = STRINGS.en;
const TEAM = '/remote.php/dav/calendars/anna/team_shared_by_bram/';
const CHOIR = '/remote.php/dav/calendars/anna/choir_shared_by_carla/';

const team: DiscoveryCollection = { name: 'Team planning', items: 412, notOwned: { path: TEAM, owner: 'Bram Visser', copied: false } };
const choir: DiscoveryCollection = { name: 'Choir', items: 1, notOwned: { path: CHOIR, copied: false } };

/** The account's own 30 events, and whatever is shared with it, as a stored count holds them. */
const calendarRow = (...shared: DiscoveryCollection[]): DiscoveryRecord => ({
  domain: 'calendar',
  collections: 1 + shared.length,
  items: 30 + shared.reduce((sum, c) => sum + (c.notOwned?.copied ? c.items : 0), 0),
  perCollection: [{ name: 'Personal', items: 30 }, ...shared],
  discoveredAt: '2026-12-24T10:00:00Z',
});

const migration = (over: Partial<Mapping> = {}): Mapping => ({
  id: 'm1',
  tenantId: 't1',
  name: 'Anna — agenda',
  sourceType: 'nextcloud',
  targetType: 'nextcloud',
  sourceConfig: {},
  targetConfig: {},
  syncConfig: { domains: ['calendar'] },
  status: 'paused',
  mode: 'mirror',
  domainStatus: [],
  createdAt: '2026-12-24T08:00:00Z',
  updatedAt: '2026-12-24T09:00:00Z',
  ...over,
});

/**
 * The server, as far as this reaches it: the stored count, read by the choice
 * on the migration with the function the server reads it with, and the update
 * door, which keeps the choice.
 */
let stored: DiscoveryRecord;
let choice: 'all' | string[];
const reads = vi.fn();
/** One count, as the client reads it off the wire. */
const answerOf = (...domains: DiscoveryRecord[]) =>
  DiscoveryResponseSchema.parse({ mappingId: 'm1', discovered: true, domains });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem('ownpace.locale', 'nl');
  editionFlag.selfhost = false;
  stored = calendarRow(team, choir);
  choice = [];
  vi.spyOn(mappingApi, 'discover').mockResolvedValue({} as never);
  vi.spyOn(mappingApi, 'recordVisit').mockResolvedValue({ broughtBackFrom: null });
  vi.spyOn(mappingApi, 'get').mockResolvedValue(migration());
  vi.spyOn(mappingApi, 'getDiscovery').mockImplementation(async (mappingId) => {
    reads(mappingId);
    return answerOf(countedAsChosen(stored, { copyNotOwned: choice }));
  });
  vi.spyOn(scopeManifestApi, 'get').mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] });
  put.mockImplementation(async (_url: string, body: { calendars: { copyNotOwned: 'all' | string[] } }) => {
    choice = body.calendars.copyNotOwned;
    return { data: { id: 'm1', ...body, updatedAt: '2026-12-24T09:00:00Z' } };
  });
});

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

/** *Review and start*, on a migration that waits. */
const reviewAndStart = () =>
  render(
    <LocaleProvider>
      <QueryClientProvider client={client()}>
        <MemoryRouter>
          <ConfirmMigration mappingId="m1" onStarted={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );

/** The migration's own page. */
const itsOwnPage = () =>
  render(
    <LocaleProvider>
      <QueryClientProvider client={client()}>
        <MemoryRouter initialEntries={['/mappings/m1']}>
          <Routes>
            <Route path="/mappings/:id" element={<MappingDetail />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );

const list = () => screen.findByRole('region', { name: NL['start.check.notOwned.title'] });
const tick = (calendar: string) => screen.getByRole('checkbox', { name: `${calendar} ${NL['start.check.notOwned.copy']}` });

describe('before Start (0171 T6)', () => {
  it('names each calendar that stays behind, whose it is, how much is in it, and its own tick', async () => {
    reviewAndStart();
    const region = within(await list());
    expect(region.getByText(NL['start.check.notOwned.hint'])).toBeInTheDocument();
    const [first, second] = region.getAllByRole('listitem');
    expect(first).toHaveTextContent('Team planning');
    expect(first).toHaveTextContent('Eigenaar: Bram Visser · 412 afspraken');
    // No owner was said, so none is made up; and one event is one.
    expect(second).toHaveTextContent('Choir');
    expect(second).not.toHaveTextContent('Eigenaar');
    expect(second).toHaveTextContent('1 afspraak');
    expect(tick('Team planning')).not.toBeChecked();
    expect(tick('Choir')).not.toBeChecked();
    // The account's own calendar is not one of them, and only it is counted.
    expect(region.queryByText('Personal')).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^Agenda / })).toHaveTextContent('30');
  });

  it('says why behind the fold, and nothing about taking a tick away while there is none', async () => {
    localStorage.setItem('ownpace.locale', 'en');
    reviewAndStart();
    const region = within(await screen.findByRole('region', { name: EN['start.check.notOwned.title'] }));
    expect(region.getByText(EN['start.check.notOwned.why'])).not.toBeVisible();
    await userEvent.click(region.getByText('Why?'));
    expect(region.getByText(EN['start.check.notOwned.why'])).toBeVisible();
    expect(region.queryByText(EN['start.check.notOwned.untick'])).not.toBeInTheDocument();
    // The sentence about a calendar shared later is for a page that does not count.
    expect(region.queryByText(EN['start.check.notOwned.later'])).not.toBeInTheDocument();
  });

  it('draws nothing where nobody shares one, and for a migration made before the choice', async () => {
    stored = calendarRow();
    reviewAndStart();
    expect(await screen.findByRole('row', { name: /^Agenda / })).toHaveTextContent('30');
    expect(screen.queryByRole('region', { name: NL['start.check.notOwned.title'] })).not.toBeInTheDocument();
    expect(sharedCalendarsOf([{ domain: 'calendar' }])).toEqual([]);
  });

  it('sends the whole choice with every press and nothing else, and the count follows it', async () => {
    reviewAndStart();
    await list();
    await userEvent.click(tick('Team planning'));
    expect(put).toHaveBeenLastCalledWith('/migrations/m1', { calendars: { copyNotOwned: [TEAM] } });
    expect(await screen.findByText(NL['start.check.notOwned.saved'])).toBeInTheDocument();
    expect(tick('Team planning')).toBeChecked();
    expect(screen.getByRole('row', { name: /^Agenda / })).toHaveTextContent('442');
    // Said now, so it is read before the tick is taken away.
    expect(screen.getByText(NL['start.check.notOwned.untick'])).toBeInTheDocument();

    await userEvent.click(tick('Choir'));
    expect(put).toHaveBeenLastCalledWith('/migrations/m1', { calendars: { copyNotOwned: [TEAM, CHOIR] } });
    await waitFor(() => expect(screen.getByRole('row', { name: /^Agenda / })).toHaveTextContent('443'));

    await userEvent.click(tick('Team planning'));
    expect(put).toHaveBeenLastCalledWith('/migrations/m1', { calendars: { copyNotOwned: [CHOIR] } });
    await waitFor(() => expect(screen.getByRole('row', { name: /^Agenda / })).toHaveTextContent('31'));
    expect(tick('Team planning')).not.toBeChecked();
    expect(tick('Choir')).toBeChecked();
    // Its numbers were read again, and the account was counted once.
    expect(mappingApi.discover).toHaveBeenCalledTimes(1);
  });

  it('lets a press go while another is being saved, and the box keeps the keyboard’s place', async () => {
    let answer: (value: unknown) => void = () => {};
    put.mockImplementationOnce(
      (_url: string, body: { calendars: { copyNotOwned: string[] } }) =>
        new Promise((resolve) => {
          answer = () => {
            choice = body.calendars.copyNotOwned;
            resolve({ data: { id: 'm1' } });
          };
        }),
    );
    reviewAndStart();
    await list();
    await userEvent.click(tick('Team planning'));
    // Shown at once, and said to be on its way.
    expect(tick('Team planning')).toBeChecked();
    expect(within(await list()).getByRole('status')).toHaveTextContent(NL['start.check.notOwned.saving']);
    expect(tick('Team planning')).toHaveFocus();
    expect(tick('Team planning')).toBeEnabled();
    expect(tick('Team planning')).toHaveAttribute('aria-disabled', 'true');

    await userEvent.click(tick('Choir'));
    expect(put).toHaveBeenCalledTimes(1);
    expect(tick('Choir')).not.toBeChecked();

    answer(undefined);
    expect(await screen.findByText(NL['start.check.notOwned.saved'])).toBeInTheDocument();
    await userEvent.click(tick('Choir'));
    expect(put).toHaveBeenLastCalledWith('/migrations/m1', { calendars: { copyNotOwned: [TEAM, CHOIR] } });
  });

  it('puts the tick back when the save failed, and says why', async () => {
    const refused = new AxiosError('Request failed with status code 409');
    refused.response = {
      status: 409,
      statusText: 'Conflict',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { error: 'lifecycle_refused', message: 'This migration is finished.' },
    };
    put.mockRejectedValueOnce(refused);
    reviewAndStart();
    await list();
    await userEvent.click(tick('Team planning'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Niet gewijzigd: This migration is finished.');
    expect(tick('Team planning')).not.toBeChecked();
    expect(screen.queryByText(NL['start.check.notOwned.saved'])).not.toBeInTheDocument();
    // The next press starts afresh.
    await userEvent.click(tick('Team planning'));
    expect(await screen.findByText(NL['start.check.notOwned.saved'])).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps showing what was saved when the count could not be read again', async () => {
    reviewAndStart();
    await list();
    vi.mocked(mappingApi.getDiscovery).mockRejectedValue(new Error('the network went away'));
    await userEvent.click(tick('Team planning'));
    expect(await screen.findByText(NL['start.check.notOwned.saved'])).toBeInTheDocument();
    expect(tick('Team planning')).toBeChecked();
  });
});

describe('an account a person connected themselves (ADR-0035 decision 5)', () => {
  const unnamed = (copied: boolean, calendars: number, items: number): DiscoveryCollection => ({
    name: '',
    items,
    notOwned: { copied, calendars },
  });
  /** As the server answers it: with no path to choose by, the choice moves the whole row. */
  const answers = (...rows: DiscoveryCollection[]) =>
    vi.mocked(mappingApi.getDiscovery).mockImplementation(async () =>
      answerOf(calendarRow(...rows.map((r) => (choice === 'all' ? { ...r, notOwned: { ...r.notOwned!, copied: true } } : r)))),
    );

  it('says how many and how much, not which, with one tick for all of them', async () => {
    answers(unnamed(false, 3, 512));
    reviewAndStart();
    const region = within(await list());
    expect(region.getByText("3 agenda's · 512 afspraken")).toBeInTheDocument();
    expect(region.getByText(NL['start.check.notOwned.unnamed'])).toBeInTheDocument();
    expect(region.queryAllByRole('listitem')).toHaveLength(0);
    const all = region.getByRole('checkbox', { name: NL['start.check.notOwned.copyAll'] });
    expect(all).not.toBeChecked();
    await userEvent.click(all);
    expect(put).toHaveBeenLastCalledWith('/migrations/m1', { calendars: { copyNotOwned: 'all' } });
    await waitFor(() => expect(screen.getByRole('row', { name: /^Agenda / })).toHaveTextContent('542'));
    expect(all).toBeChecked();
    await userEvent.click(all);
    expect(put).toHaveBeenLastCalledWith('/migrations/m1', { calendars: { copyNotOwned: [] } });
  });

  it('says one as one', async () => {
    answers(unnamed(false, 1, 1));
    reviewAndStart();
    const region = within(await list());
    expect(region.getByText('1 agenda · 1 afspraak')).toBeInTheDocument();
    expect(region.getByRole('checkbox', { name: NL['start.check.notOwned.copy'] })).toBeInTheDocument();
  });

  it('shows a half tick where some are copied and some are not, which a press completes', async () => {
    answers(unnamed(false, 2, 40), unnamed(true, 1, 7));
    reviewAndStart();
    const region = within(await list());
    expect(region.getByText("3 agenda's · 47 afspraken")).toBeInTheDocument();
    const all = region.getByRole('checkbox', { name: NL['start.check.notOwned.copyAll'] });
    expect(all).toBePartiallyChecked();
    expect(all).not.toBeChecked();
    await userEvent.click(all);
    expect(put).toHaveBeenLastCalledWith('/migrations/m1', { calendars: { copyNotOwned: 'all' } });
  });
});

describe('on a migration that is already running', () => {
  const running = (over: Partial<Mapping> = {}) =>
    migration({
      status: 'active',
      domainStatus: [
        {
          domain: 'calendar',
          state: 'completed',
          itemsSynced: 30,
          itemsFailed: 0,
          bytesTransferred: 0,
          itemsRetrying: 0,
          itemsNeedingDecision: 0,
          lastSyncedAt: '2026-12-24T09:30:00Z',
        },
      ],
      ...over,
    } as Partial<Mapping>);

  it('lists them on its page, where a tick still counts, and says how a later one gets there', async () => {
    vi.mocked(mappingApi.get).mockResolvedValue(running());
    itsOwnPage();
    const region = within(await list());
    expect(region.getByText('Team planning')).toBeInTheDocument();
    expect(region.getByText(NL['start.check.notOwned.later'])).toBeInTheDocument();
    await userEvent.click(tick('Team planning'));
    expect(put).toHaveBeenLastCalledWith('/migrations/m1', { calendars: { copyNotOwned: [TEAM] } });
    await waitFor(() => expect(tick('Team planning')).toBeChecked());
    expect(await screen.findByText(NL['start.check.notOwned.saved'])).toBeInTheDocument();
  });

  it.each([
    ['finished', running({ status: 'done' })],
    [
      'switched over for its calendars alone',
      running({
        endingChoices: [{ domain: 'calendar', phase: 'done', end: { allowed: false }, keep: { allowed: false } }],
      } as unknown as Partial<Mapping>),
    ],
    ['one that moves no calendars', running({ syncConfig: { domains: ['email'] } } as Partial<Mapping>)],
  ])('lists none once no pass reads them: %s', async (_, held) => {
    vi.mocked(mappingApi.get).mockResolvedValue(held);
    itsOwnPage();
    await screen.findByRole('heading', { name: 'Anna — agenda' });
    await waitFor(() => expect(mappingApi.get).toHaveBeenCalled());
    expect(screen.queryByRole('region', { name: NL['start.check.notOwned.title'] })).not.toBeInTheDocument();
    // And does not ask for a count it would draw nothing from.
    expect(reads).not.toHaveBeenCalled();
  });
});

describe('the appliance, whose choice stands in the mapping file', () => {
  const page = (migrationStatus: string) => {
    editionFlag.selfhost = true;
    statusMock.mockResolvedValue({
      status: 'ok',
      mappings: [{ mappingId: 'anna-agenda', migrationStatus, sourceType: 'nextcloud', domains: [] }],
    });
    allDiscoveryMock.mockResolvedValue({
      'anna-agenda': [calendarRow(team, { ...choir, notOwned: { ...choir.notOwned!, copied: true } })],
    });
    return render(
      <LocaleProvider>
        <QueryClientProvider client={client()}>
          <MemoryRouter>
            <Confirm />
          </MemoryRouter>
        </QueryClientProvider>
      </LocaleProvider>,
    );
  };

  it('names each path, says where it goes, and offers no tick', async () => {
    page('paused');
    const region = within(await list());
    expect(region.getByText(NL['start.check.notOwned.file'])).toBeInTheDocument();
    const [first, second] = region.getAllByRole('listitem');
    expect(within(first!).getByText(TEAM)).toBeInTheDocument();
    expect(first).toHaveTextContent('Eigenaar: Bram Visser · 412 afspraken');
    expect(first).not.toHaveTextContent(NL['start.check.notOwned.file.copied']);
    expect(second).toHaveTextContent(NL['start.check.notOwned.file.copied']);
    expect(region.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('keeps the list with the count once it runs, folded', async () => {
    page('active');
    const fold = (await screen.findByText(new RegExp(NL['confirm.snapshot.heading'].replace(/[()]/g, '\\$&')))).closest(
      'details',
    )!;
    expect(within(fold).getByText('Team planning')).toBeInTheDocument();
  });
});

describe('what the client keeps of a count', () => {
  it('keeps what is said of a calendar, named and unnamed', () => {
    const answer = {
      mappingId: 'm1',
      discovered: true,
      domains: [calendarRow(team, { name: '', items: 9, notOwned: { copied: true, calendars: 2 } })],
    };
    expect(DiscoveryResponseSchema.parse(answer)).toEqual(answer);
  });
});
