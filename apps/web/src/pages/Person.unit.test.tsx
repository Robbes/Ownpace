// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PAGE PER PERSON (workplan 0153 T5): the person's name, where from and
 * where to, one stage, what waits on them, their migrations' lines with a way
 * to each migration's own page, and their steps before they switch as one
 * ordered list (0154 T4). A failed read is a failure on screen, and a count
 * that could not be read says so (hard rule 9). Beside a migration that waits
 * for their grant, what the grant does to it when it lands (start when granted,
 * per person).
 */
import { getConfig, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, onTestFinished } from 'vitest';
import { LocaleProvider } from '../i18n/index.tsx';
import { AxiosError, AxiosHeaders } from 'axios';
import {
  implicitPeople,
  lifecycleCounts,
  type DomainStatusReport,
  type MappingAttention,
  type Person as PersonShape,
  type PersonMigration,
  type StatusReport,
} from '@openmig/shared';
import Person from './Person.tsx';
import { connectionsApi, mappingApi, type MappingListItem } from '../services/mapping-service.ts';
import { STRINGS } from '../i18n/strings.ts';
import {
  fetchAttention,
  fetchPeople,
  fetchStatus,
  fetchVerifyReport,
  markMyself,
  unmarkMyself,
} from '../services/operating-service.ts';
import { personLinkApi } from '../services/grant-link-service.ts';
import { fetchAddressChanges } from '../services/address-change-service.ts';
import userEvent from '@testing-library/user-event';

vi.mock('../services/mapping-service', () => ({
  mappingApi: { list: vi.fn(), pace: vi.fn() },
  // The accounts list, which only a migration whose sign-in ended reads (0189 T2).
  connectionsApi: { list: vi.fn() },
}));
// The organisation's address changes (0168 §6.3) hold nothing here; their
// section has a test of its own (`components/AddressChanges.unit.test.tsx`).
vi.mock('../services/address-change-service', () => ({
  fetchAddressChanges: vi.fn(async () => ({ rows: [], door: 'api', file: null })),
}));
vi.mock('../services/operating-service', () => ({
  fetchPeople: vi.fn(),
  fetchAttention: vi.fn(),
  fetchStatus: vi.fn(),
  fetchVerifyReport: vi.fn(),
  markMyself: vi.fn(),
  unmarkMyself: vi.fn(),
  // Deleting a person has a test of its own (`a-person-you-can-delete.unit.test.tsx`).
  deletePerson: vi.fn(),
}));
// The progress read (0154 T1 (b)) runs for real: managed's through its client,
// whose GET is all that is replaced, and the appliance's from the status above.
const apiGet = vi.hoisted(() => vi.fn());
vi.mock('../services/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/api.ts')>()),
  default: { get: apiGet },
}));
// Which edition this is: managed, unless a case says the appliance (0153 T8).
const edition = vi.hoisted(() => ({ selfhost: false }));
vi.mock('../services/edition', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/edition.ts')>()),
  isSelfHost: () => edition.selfhost,
}));
vi.mock('../services/grant-link-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/grant-link-service.ts')>()),
  personLinkApi: { list: vi.fn(), issue: vi.fn(), revoke: vi.fn(), awaiting: vi.fn() },
}));

const listMock = vi.mocked(mappingApi.list);
const paceMock = vi.mocked(mappingApi.pace);
const peopleMock = vi.mocked(fetchPeople);
const attentionMock = vi.mocked(fetchAttention);

const migration = (over: Partial<MappingListItem>): MappingListItem => ({
  id: 'm1',
  tenantId: 't1',
  name: 'Inbox',
  sourceType: 'gmail',
  targetType: 'soverin',
  status: 'active',
  mode: 'mirror',
  domains: ['email'],
  createdAt: '2026-07-01T00:00:00Z',
  updatedAt: '2026-08-01T00:00:00Z',
  ...over,
});

const person = (id: string, displayName: string, migrations: PersonMigration[]): PersonShape => ({
  id,
  implicit: false,
  displayName,
  email: null,
  createdAt: '2026-09-28T10:00:00.000Z',
  you: false,
  migrations,
  counts: lifecycleCounts(migrations),
});

const quiet = (mappingId: string, over: Partial<MappingAttention> = {}): MappingAttention => ({
  mappingId,
  pendingDecisions: 0,
  deletionsWaiting: 0,
  movesWaiting: 0,
  failuresWaiting: 0,
  readyForCutover: false,
  autoApplied: 0,
  sharingOpen: 0,
  ...over,
});

const MAIL = migration({ id: 'm-mail', name: 'Anna mail', lastSyncAt: '2026-09-28T09:00:00Z' });
const FILES = migration({ id: 'm-files', name: 'Anna files', sourceType: 'dropbox', targetType: 'nextcloud', domains: ['file'] });
const ANNA = person('p-anna', 'Anna Jansen', [
  { id: 'm-mail', status: 'active' },
  { id: 'm-files', status: 'active' },
]);

/** The client of the page `renderAt` drew last, which `answered` reads. */
let client: QueryClient;

const renderAt = (
  path: string | { pathname: string; state: unknown } = '/people/p-anna',
  before?: (qc: QueryClient) => void,
) => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  before?.(client);
  return render(
    <QueryClientProvider client={client}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/people/:personId" element={<Person />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
};

/**
 * Until the two reads the page waits on before it draws anything have
 * answered, as React Query's cache holds them: the people, and each
 * migration's row (the list on managed, the status on the appliance). By the
 * time this returns, the page has drawn what they said.
 *
 * WHY A CASE WAITS FOR THIS BEFORE IT LOOKS. The first case here failed on
 * main's CI on 2026-10-28 and 2026-10-30: `findByRole` gave up on the person's
 * name with the spinner still up, though both reads had answered. A `findBy*`
 * starts its one-second clock and then looks once, at once. The mocked reads
 * answer in microtasks, which wait behind that look, and React Query hands an
 * answer to React in a `setTimeout(…, 0)` that it sets from there. In a fresh
 * file the look is a cold role query (103 ms on an idle machine), so on a busy
 * runner the hand-over was set more than a second after the clock and fell
 * due after it, and Node ran the wait's timer first. Here the look reads the
 * cache. The answers reach it before any timer can run, and its next look, at
 * its first interval, falls due before its timeout, so it cannot give up with
 * them in hand. It returns through one more `setTimeout(…, 0)`, set after the
 * hand-over, so the page is drawn by then, however slow the runner.
 */
const answered = () =>
  waitFor(() => {
    for (const queryKey of [['people'], edition.selfhost ? ['status'] : ['mappings']]) {
      const status = client.getQueryState(queryKey)?.status;
      if (status !== 'success' && status !== 'error') throw new Error(`the ${queryKey[0]} read has not answered: ${status ?? 'not asked'}`);
    }
  });

const step = (key: string) => document.querySelector(`[data-step="${key}"]`) as HTMLElement;

/** The progress read with these checks and no data types, as managed's route answers it. */
const checksRead = (checks: Record<string, object>) =>
  apiGet.mockImplementation(async (url: string) => {
    if (url !== '/migrations/progress') throw new Error(`unexpected ${url}`);
    return { data: { mappings: Object.entries(checks).map(([mappingId, check]) => ({ mappingId, domains: [], check })) } };
  });
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

beforeEach(() => {
  vi.resetAllMocks();
  edition.selfhost = false;
  listMock.mockResolvedValue([MAIL, FILES]);
  // A paid tier's pace unless a case says otherwise: nothing to say.
  paceMock.mockResolvedValue({ leastMinutesBetweenPasses: 0, nextPassAt: {} });
  peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
  vi.mocked(personLinkApi.list).mockResolvedValue([]);
  vi.mocked(personLinkApi.awaiting).mockResolvedValue([]);
  attentionMock.mockResolvedValue({
    mappings: [quiet('m-mail', { deletionsWaiting: 2, failuresWaiting: 1 }), quiet('m-files', { sharingOpen: 5 })],
  });
  // Unread unless a case says otherwise: the lines then say what the rows
  // carry, which is what every case before 0154 T1 (b) described.
  apiGet.mockRejectedValue(new Error('the progress read is not part of this case'));
  vi.mocked(fetchVerifyReport).mockRejectedValue(new Error('the progress read is not part of this case'));
});

describe("a person's page (0153 T5)", () => {
  /** After Start the page said nothing (workplan 0189 T3, F12). */
  it('says once that a migration started, where a start landed here, and nothing on any other visit', async () => {
    const { unmount } = renderAt({ pathname: '/people/p-anna', state: { started: true } });
    await answered();
    expect(await screen.findByRole('heading', { level: 1, name: 'Anna Jansen' })).toBeInTheDocument();
    expect(document.querySelector('[data-just-started]')!.textContent).toBe(
      'Started. Copying begins by itself, usually within a few minutes. This page keeps itself up to date.',
    );
    unmount();

    renderAt();
    await answered();
    await screen.findByRole('heading', { level: 1, name: 'Anna Jansen' });
    expect(document.querySelector('[data-just-started]')).toBeNull();
  });

  it('says who, where from and where to, one stage, and what waits on them', async () => {
    renderAt();
    await answered();
    expect(await screen.findByRole('heading', { level: 1, name: 'Anna Jansen' })).toBeInTheDocument();
    expect(screen.getByText('From Google and Dropbox to Soverin and Nextcloud')).toBeInTheDocument();
    // One stage: the least advanced of the two.
    expect(screen.getAllByText('Copying').length).toBeGreaterThan(0);
    // The one failure. The two deletions stop nothing, and are said apart (0189 T18, d).
    const needs = await screen.findByRole('link', { name: 'Needs you: 1 →' });
    expect(needs).toHaveAttribute('href', '#before-you-switch');
    const rest = screen.getByRole('link', { name: '2 deleted or moved items can wait →' });
    expect(rest).toHaveAttribute('href', '#before-you-switch');
    expect(rest.className).not.toMatch(/amber|red|blue/);
    expect(screen.getByRole('link', { name: '← Migrations' })).toHaveAttribute('href', '/mappings');
  });

  it('says in Dutch what can wait, with no count beside it, when nothing needs them (0189 T18, d)', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    onTestFinished(() => window.localStorage.removeItem('ownpace.locale'));
    attentionMock.mockResolvedValue({ mappings: [quiet('m-mail', { deletionsWaiting: 1 }), quiet('m-files')] });
    renderAt();
    await answered();
    expect(await screen.findByRole('link', { name: '1 verwijderd of verplaatst item kan wachten →' })).toHaveAttribute(
      'href',
      '#before-you-switch',
    );
    expect(screen.queryByText(/Wacht op u/)).not.toBeInTheDocument();
    expect(step('deletions').textContent).toContain('Kan wachten');
  });

  it('leads to the migrations, not to the steps, when one of them failed until somebody acts (2026-12-23)', async () => {
    attentionMock.mockResolvedValue({
      mappings: [quiet('m-mail', { failing: ['email', 'calendar'] }), quiet('m-files', { failuresWaiting: 1 })],
    });
    renderAt();
    await answered();
    expect(await screen.findByRole('link', { name: 'Needs you: 2 →' })).toHaveAttribute('href', '#migrations');
    // The link's own end: the section with each migration's lines.
    const section = document.getElementById('migrations');
    expect(within(section!).getByText('Anna mail')).toBeInTheDocument();
  });

  it("draws each migration's lines, with Details to its own page", async () => {
    renderAt();
    await answered();
    await screen.findAllByText('Anna mail');
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('Files')).toBeInTheDocument();
    // Their report: each migration's, one section each (0154 T5).
    expect(screen.getByRole('link', { name: 'The report →' })).toHaveAttribute('href', '/people/p-anna/report');
    const details = screen.getAllByRole('link', { name: 'Details →' });
    expect(details.map((a) => a.getAttribute('href'))).toEqual(['/mappings/m-mail', '/mappings/m-files']);
    expect(screen.getByRole('link', { name: 'Add a migration' })).toHaveAttribute('href', '/start?person=p-anna');
    // The one way in since the wizard retired (0153 D5).
    expect(screen.queryByRole('link', { name: 'Add one migration by hand' })).not.toBeInTheDocument();
  });

  it('lists the steps before they switch, in cutover order, summed, with a state in words', async () => {
    checksRead({ 'm-mail': { state: 'not_run' }, 'm-files': { state: 'not_passed', at: daysAgo(1) } });
    renderAt();
    await answered();
    await screen.findByRole('heading', { name: 'Before you switch' });
    await vi.waitFor(() => expect(step('check').textContent).not.toContain('Could not be read'));
    const keys = [...document.querySelectorAll('[data-step]')].map((el) => el.getAttribute('data-step'));
    expect(keys).toEqual(['deletions', 'moves', 'failures', 'sharing', 'check', 'confirmed', 'finish']);

    expect(step('deletions').textContent).toContain('2 to look at');
    expect(step('deletions').textContent).toContain('Can wait');
    expect(step('deletions').textContent).not.toContain('Needs you');
    expect(step('moves').textContent).toContain('None');
    expect(step('moves').textContent).toContain('Done');
    expect(step('failures').textContent).toContain('1 could not be copied');
    expect(step('failures').textContent).toContain('Needs you');
    // A list of shares waits for the switch (ADR-0032; workplan 0189 T1).
    expect(step('sharing').textContent).toContain('5 for after the switch');
    expect(step('sharing').textContent).toContain('Not yet');
    expect(step('check').textContent).toContain('Not passed yet');
    expect(step('confirmed').textContent).toContain('Not needed to switch. Takes hours.');
    expect(step('confirmed').textContent).toContain('Optional');
    expect(step('finish').textContent).toContain('Switch mail delivery, then end');
  });

  it("opens each migration's own page for a step, when the person has several", async () => {
    renderAt();
    await answered();
    await screen.findByRole('heading', { name: 'Before you switch' });
    const links = within(step('check')).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/mappings/m-mail/verify', '/mappings/m-files/verify']);
  });

  it("says on each migration's link what that migration holds of a queue's step, so the work can be found", async () => {
    renderAt();
    await answered();
    await screen.findByRole('heading', { name: 'Before you switch' });
    const names = (key: string) => within(step(key)).queryAllByRole('link').map((a) => a.textContent);
    // Only the migrations with work in the queue: a (0) link points at none.
    expect(names('deletions')).toEqual(['Anna mail (2)']);
    expect(names('sharing')).toEqual(['Anna files (5)']);
    expect(names('moves')).toEqual([]);
    // The check is not a queue: its links name the migration alone.
    expect(names('check')).toEqual(['Anna mail', 'Anna files']);
  });

  it('says Finish without the mail for a person whose migrations move none, and not yet for queues nothing compared', async () => {
    const PAUSED_FILES = { ...FILES, status: 'paused' as const };
    listMock.mockResolvedValue([MAIL, PAUSED_FILES]);
    peopleMock.mockResolvedValue({
      people: [person('p-anna', 'Anna Jansen', [{ id: 'm-files', status: 'paused' }])],
      unassigned: [],
    });
    attentionMock.mockResolvedValue({ mappings: [quiet('m-files')] });
    renderAt();
    await answered();
    await vi.waitFor(() => expect(step('finish').textContent).toContain('Switch to the new account, then end'));
    // Never run: its empty queues are not yet done.
    expect(step('moves').textContent).toContain('None');
    expect(step('moves').textContent).toContain('Not yet');
  });

  it("says a migration's own count could not be read, rather than showing none (hard rule 9)", async () => {
    attentionMock.mockResolvedValue({
      mappings: [quiet('m-mail', { deletionsWaiting: 2 }), quiet('m-files', { blindSpots: ['the deletions queue: timeout'] })],
    });
    renderAt();
    await answered();
    await screen.findByRole('heading', { name: 'Before you switch' });
    const [mail, files] = within(step('deletions')).getAllByRole('link');
    expect(mail).toHaveAccessibleName('Anna mail (2)');
    expect(files).toHaveAccessibleName('Anna files (could not be read)');
  });

  it('links the step itself to the migration, when the person has one', async () => {
    peopleMock.mockResolvedValue({ people: [person('p-anna', 'Anna Jansen', [{ id: 'm-mail', status: 'active' }])], unassigned: [] });
    renderAt();
    await answered();
    await screen.findByRole('heading', { name: 'Before you switch' });
    expect(within(step('check')).getByRole('link', { name: 'Check' })).toHaveAttribute('href', '/mappings/m-mail/verify');
  });

  it('says the check of one migration as it last ran, and when (0154 T4)', async () => {
    peopleMock.mockResolvedValue({ people: [person('p-anna', 'Anna Jansen', [{ id: 'm-mail', status: 'active' }])], unassigned: [] });
    checksRead({ 'm-mail': { state: 'passed', at: daysAgo(2) } });
    renderAt();
    await answered();
    await vi.waitFor(() => expect(step('check').textContent).toContain('Passed 2 days ago'));
    expect(step('check').textContent).toContain('Done');
    // Nothing was read back, so Confirmed claims nothing of the kind.
    expect(step('confirmed').textContent).toContain('Optional');
  });

  // The app keeps an answer for five minutes: see the migration's own page.
  it('reads both answers again each time the list is opened, also when it has them', async () => {
    const report = (mappingId: string) => ({ mappingId, domains: [], check: { state: 'not_run' } });
    apiGet.mockResolvedValue({
      data: { mappings: ['m-mail', 'm-files'].map((id) => ({ ...report(id), readBack: true })) },
    });
    renderAt('/people/p-anna', (qc) => {
      qc.setDefaultOptions({ queries: { retry: false, staleTime: 5 * 60_000 } });
      qc.setQueryData(['attention'], { mappings: [quiet('m-mail', { sharingListEmpty: true }), quiet('m-files')] });
      qc.setQueryData(['progress'], { mappings: ['m-mail', 'm-files'].map(report) });
    });
    await answered();
    await vi.waitFor(() => expect(step('confirmed').textContent).toContain('Ready to read'));
    await vi.waitFor(() => expect(step('sharing').textContent).toContain('5 for after the switch'));
  });

  // Through the parser too, which keeps only the fields it names.
  it('says Confirmed is ready to read only once each of their migrations was read back (0189 T1)', async () => {
    const report = (mappingId: string, readBack: boolean) => ({
      mappingId,
      domains: [],
      check: { state: 'not_run' },
      ...(readBack ? { readBack: true } : {}),
    });
    apiGet.mockResolvedValue({ data: { mappings: [report('m-mail', true), report('m-files', false)] } });
    const { unmount } = renderAt();
    await answered();
    await vi.waitFor(() => expect(step('confirmed').textContent).toContain('Optional'));
    unmount();

    apiGet.mockResolvedValue({ data: { mappings: [report('m-mail', true), report('m-files', true)] } });
    renderAt();
    await answered();
    await vi.waitFor(() => expect(step('confirmed').textContent).toContain('Ready to read'));
    expect(step('confirmed').textContent).toContain('Done');
  });

  /** The owner's D8 (workplan 0170): "no, not before" Copy everything. */
  it('says a migration of only the last 90 days is kept in step, and that Finish comes after Copy everything', async () => {
    peopleMock.mockResolvedValue({ people: [person('p-anna', 'Anna Jansen', [{ id: 'm-mail', status: 'active' }])], unassigned: [] });
    attentionMock.mockResolvedValue({ mappings: [quiet('m-mail')] });
    const kept = (domain: string) => ({ domain, state: 'completed', phase: 'active', itemsSynced: 12, bytesTransferred: 0, lastSyncedAt: daysAgo(1) });
    const report = { mappingId: 'm-mail', domains: MAIL.domains.map(kept), check: { state: 'passed', at: daysAgo(1) } };
    apiGet.mockResolvedValue({ data: { mappings: [{ ...report, recentOnly: true }] } });
    const mailLine = () => document.querySelector('[data-migration="m-mail"] [data-domain="email"]')!;
    const { unmount } = renderAt();
    await answered();
    await vi.waitFor(() => expect(step('check').textContent).toContain('Passed yesterday'));
    expect(mailLine().getAttribute('data-stage')).toBe('kept_in_step');
    expect(step('finish').textContent).toContain('After Copy everything');
    expect(step('finish').textContent).toContain('Not yet');
    unmount();

    // The same facts of a migration of everything are the person's next step.
    apiGet.mockResolvedValue({ data: { mappings: [report] } });
    renderAt();
    await answered();
    await vi.waitFor(() => expect(mailLine().getAttribute('data-stage')).toBe('ready_to_switch'));
    expect(step('finish').textContent).toContain('Needs you');
  });

  it('says not run, rather than not passed, when no check ran on any of them (0154 T4)', async () => {
    checksRead({ 'm-mail': { state: 'not_run' }, 'm-files': { state: 'not_run' } });
    renderAt();
    await answered();
    await vi.waitFor(() => expect(step('check').textContent).toContain('Not run yet'));
    expect(step('check').textContent).toContain('Not yet');
  });

  /** Hard rule 9: a check nobody could ask about is not one that never ran. */
  it('says the check could not be read, and claims no state, when the progress read failed', async () => {
    renderAt();
    await answered();
    await screen.findByRole('heading', { name: 'Before you switch' });
    await vi.waitFor(() => expect(step('check').textContent).toContain('Could not be read'));
    expect(step('check').textContent).not.toContain('Not yet');
    expect(step('confirmed').textContent).toContain('Could not be read');
    // The queues have a read of their own, and say what it found.
    expect(step('deletions').textContent).toContain('2 to look at');
  });

  it('says nothing yet while what waits is still being read, rather than that it could not be', async () => {
    attentionMock.mockReturnValue(new Promise(() => undefined));
    renderAt();
    await answered();
    await screen.findByRole('heading', { name: 'Before you switch' });
    expect(step('deletions').textContent).not.toContain('Could not be read');
    expect(step('deletions').textContent).not.toContain('None');
    expect(within(step('deletions')).getByRole('link', { name: 'Anna mail' })).toHaveAttribute('href', '/mappings/m-mail/deletions');
  });

  it('says a count could not be read, and claims no state, when what waits cannot be read', async () => {
    attentionMock.mockRejectedValue(new Error('the database is unreachable'));
    renderAt();
    await answered();
    expect(await screen.findByText('Could not count what needs you.')).toBeInTheDocument();
    expect(step('deletions').textContent).toContain('Could not be read');
    expect(step('deletions').textContent).not.toContain('Done');
    expect(step('deletions').textContent).not.toContain('Needs you');
  });

  it('says the people could not be read, rather than that there is no such person (hard rule 9)', async () => {
    const err = new AxiosError('Request failed with status code 500');
    err.response = {
      status: 500,
      statusText: 'Error',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { error: 'list_failed', message: 'Something went wrong. Reference 1a2b3c4d.' },
    };
    peopleMock.mockRejectedValue(err);
    renderAt();
    await answered();
    expect(await screen.findByText('Could not load this person.')).toBeInTheDocument();
    expect(screen.getByText(/Reference 1a2b3c4d/)).toBeInTheDocument();
    expect(screen.queryByText('There is no such person here.')).not.toBeInTheDocument();
  });

  it('says there is no such person, for an address that names nobody here', async () => {
    renderAt('/people/p-nobody');
    await answered();
    expect(await screen.findByText('There is no such person here.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Before you switch' })).not.toBeInTheDocument();
  });
});

/**
 * ONE HEADING ON EVERY STATE (the UX sweep's follow-ups). The frame's bar says
 * Migrations as a line of text on this page, because the page draws its own
 * `<h1>` (`Layout`'s OWN_H1_PREFIXES). While it loaded, when the read failed and
 * for an address that names nobody, it drew none, so the page had no heading
 * at all. Each state draws exactly one: the person's name, or the bar's words.
 */
describe('one heading on every state', () => {
  const h1s = () => screen.queryAllByRole('heading', { level: 1 });

  it('while it loads: Migrations, over the spinner', async () => {
    peopleMock.mockReturnValue(new Promise(() => {}));
    renderAt();
    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    expect(h1s().map((h) => h.textContent)).toEqual(['Migrations']);
  });

  it('when the people could not be read: Migrations, over what went wrong', async () => {
    peopleMock.mockRejectedValue(new Error('the people read failed'));
    renderAt();
    await answered();
    expect(await screen.findByText('Could not load this person.')).toBeInTheDocument();
    expect(h1s().map((h) => h.textContent)).toEqual(['Migrations']);
    // Not *← Migrations* just above the h1 *Migrations* (0159 §6 item 11): the
    // menu's Migrations is lit, and the h1 says where the reader is.
    expect(screen.queryByRole('link', { name: '← Migrations' })).not.toBeInTheDocument();
  });

  it('for an address that names nobody: Migrations, over the sentence', async () => {
    renderAt('/people/p-nobody');
    await answered();
    expect(await screen.findByText('There is no such person here.')).toBeInTheDocument();
    expect(h1s().map((h) => h.textContent)).toEqual(['Migrations']);
    expect(screen.queryByRole('link', { name: '← Migrations' })).not.toBeInTheDocument();
  });

  it('for a person: their name, and only that', async () => {
    renderAt();
    await answered();
    expect(await screen.findByRole('heading', { level: 1, name: 'Anna Jansen' })).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
  });
});

/**
 * FOR ANNA (ADR-0035, amended 2026-09-29 and 2026-12-29; 0153 T5 (b);
 * workplan 0176 T4, §12): ONE LINK for the whole journey, made on their page,
 * its URL said once. It asks for each account of theirs once and is then
 * their own page, so the two sections that stood here are one.
 */
describe("a person's one link, on their page", () => {
  it('offers one link for all of their accounts, and says there is none yet', async () => {
    renderAt();
    await answered();
    const section = await screen.findByRole('region', { name: 'For Anna Jansen' });
    expect(within(section).getByRole('heading', { name: 'A link for Anna Jansen' })).toBeInTheDocument();
    expect(await within(section).findByText('No link yet for this person.')).toBeInTheDocument();
    expect(personLinkApi.list).toHaveBeenCalledWith('p-anna');
  });

  it('makes it with the chosen expiry, and shows the URL once', async () => {
    vi.mocked(personLinkApi.issue).mockResolvedValue({
      id: 'l-1',
      purpose: 'one',
      url: 'https://app.example/link/p.l-1.secret',
      expiresAt: '2026-12-28T00:00:00.000Z',
      asksUntil: '2026-10-29T00:00:00.000Z',
      expiryDays: 30,
      distribution: 'Send this to the person yourself.',
    });
    renderAt();
    await answered();
    const section = await screen.findByRole('region', { name: 'For Anna Jansen' });
    // The tick before the button (0176 T8): the link is made once the member says they told them.
    await userEvent.click(within(section).getByRole('checkbox', { name: /I have told Anna Jansen that a link is coming/ }));
    await userEvent.click(within(section).getByRole('button', { name: 'Create link' }));
    // Thirty days first for a person's link (2026-11-26, workplan 0176 D13 (a)), and the page in this
    // screen's language, with u, none having been chosen for Anna (T7).
    expect(personLinkApi.issue).toHaveBeenCalledWith('p-anna', 'one', 30, { voice: 'en' });
    expect(await within(section).findByDisplayValue('https://app.example/link/p.l-1.secret')).toBeInTheDocument();
    expect(within(section).queryByText(/asks them to connect each one again/)).not.toBeInTheDocument();
  });

  it('says so when the link asks every account again, because each is connected (managed migration 0036)', async () => {
    vi.mocked(personLinkApi.issue).mockResolvedValue({
      id: 'l-3',
      purpose: 'one',
      url: 'https://app.example/link/p.l-3.secret',
      expiresAt: '2026-12-28T00:00:00.000Z',
      asksUntil: '2026-10-29T00:00:00.000Z',
      expiryDays: 30,
      distribution: 'Send this to the person yourself.',
      asksAgain: true,
    });
    renderAt();
    await answered();
    const section = await screen.findByRole('region', { name: 'For Anna Jansen' });
    await userEvent.click(within(section).getByRole('checkbox', { name: /I have told Anna Jansen that a link is coming/ }));
    await userEvent.click(within(section).getByRole('button', { name: 'Create link' }));
    expect(
      await within(section).findByText(
        'Every Google account of theirs is connected, so this link asks them to connect each one again. Send it when a connection has stopped working.',
      ),
    ).toBeInTheDocument();
  });

  it('has one section where there were two: no second one that makes a progress link (0176 T4, §12)', async () => {
    renderAt();
    await answered();
    const section = await screen.findByRole('region', { name: 'For Anna Jansen' });
    await within(section).findByRole('heading', { name: 'A link for Anna Jansen' });
    expect(within(section).queryByRole('heading', { name: 'One progress link for everything' })).not.toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: 'Create progress link' })).not.toBeInTheDocument();
    expect(within(section).getAllByRole('button', { name: 'Create link' })).toHaveLength(1);
  });

  it('lists a progress link sent before in the one section, where it can still be revoked', async () => {
    vi.mocked(personLinkApi.list).mockResolvedValue([
      {
        id: 'l-old',
        purpose: 'view',
        state: 'live',
        createdAt: '2026-09-29T08:00:00.000Z',
        createdBy: 'owner@example.nl',
        expiresAt: '2026-12-28T00:00:00.000Z',
        usedAt: null,
        revokedAt: null,
      },
    ]);
    renderAt();
    await answered();
    const section = await screen.findByRole('region', { name: 'For Anna Jansen' });
    expect(await within(section).findByText(/^A progress link, sent before\./)).toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Revoke' })).toBeInTheDocument();
  });

  it('offers a progress link where nothing of theirs can be asked for through a link, made with its own expiry (slice 3)', async () => {
    // A Box account is connected on the Accounts page: no link asks for it.
    listMock.mockResolvedValue([migration({ id: 'm-mail', name: 'Anna files', sourceType: 'box', targetType: 'nextcloud', domains: ['file'] })]);
    vi.mocked(personLinkApi.issue).mockResolvedValue({
      id: 'l-2',
      purpose: 'view',
      url: 'https://app.example/view/p.l-2.secret',
      expiresAt: '2026-12-28T00:00:00.000Z',
      expiryDays: 90,
      distribution: 'Send this to the person yourself.',
    });
    renderAt();
    const section = await screen.findByRole('region', { name: 'For Anna Jansen' });
    expect(await within(section).findByRole('heading', { name: 'One progress link for everything' })).toBeInTheDocument();
    expect(within(section).queryByRole('heading', { name: 'A link for Anna Jansen' })).not.toBeInTheDocument();
    expect(await within(section).findByText('No progress link yet for this person.')).toBeInTheDocument();
    await userEvent.click(within(section).getByRole('button', { name: 'Create progress link' }));
    expect(personLinkApi.issue).toHaveBeenCalledWith('p-anna', 'view', 90);
    expect(await within(section).findByDisplayValue('https://app.example/view/p.l-2.secret')).toBeInTheDocument();
  });
});

describe('what waits for their grant, on their page (start when granted, per person)', () => {
  const row = (id: string) => document.querySelector(`[data-migration="${id}"]`) as HTMLElement;

  it.each([
    ['starts_by_itself', 'Waits for Anna Jansen to connect, then starts by itself: another migration of theirs has been started.'],
    ['review_and_start', 'Waits for Anna Jansen to connect. Once they have, open Details to review and start it.'],
    ['ran_before', 'Waits for Anna Jansen to connect again.'],
  ] as const)('says beside the migration what their grant does to it: %s', async (then, words) => {
    vi.mocked(personLinkApi.awaiting).mockResolvedValue([{ mappingId: 'm-mail', then, waitsFor: [] }]);
    renderAt();
    await answered();
    expect(await within(await waitForRow('m-mail')).findByText(words)).toBeInTheDocument();
    expect(personLinkApi.awaiting).toHaveBeenCalledWith('p-anna');
    // Only beside the one that waits.
    expect(row('m-files').querySelector('[data-awaiting-grant]')).toBeNull();
  });

  it('says the four lines of a link that asks for passwords (0174 §4.6): what it does, the destination, the tries, the lock', async () => {
    vi.mocked(personLinkApi.awaiting).mockResolvedValue([
      {
        mappingId: 'm-mail',
        then: 'starts_by_itself',
        waitsFor: [
          { role: 'source', way: 'password', account: 'anna@icloud.invalid', tries: { refused: 2, left: 3, locked: false } },
          { role: 'target', way: 'password', account: 'anna@soverin.invalid', tries: { refused: 5, left: 0, locked: true } },
        ],
      },
    ]);
    renderAt();
    await answered();
    const mail = within(await waitForRow('m-mail'));
    expect(
      await mail.findByText('Waits for Anna Jansen to connect, then starts by itself: another migration of theirs has been started.'),
    ).toBeInTheDocument();
    expect(mail.getByText('Waits for Anna Jansen to connect the new account anna@soverin.invalid.')).toBeInTheDocument();
    expect(mail.getByText('Wrong passwords for anna@icloud.invalid on this link: 2. Tries left: 3.')).toBeInTheDocument();
    expect(
      mail.getByText('anna@soverin.invalid is locked on this link after five tries. Make Anna Jansen a new link.'),
    ).toBeInTheDocument();
    // A locked card says the lock, not its count as well; nothing beside the one that does not wait.
    expect(mail.queryByText(/Wrong passwords for anna@soverin/)).not.toBeInTheDocument();
    expect(row('m-files').querySelector('[data-waits-for]')).toBeNull();
  });

  it('says nothing more of a source not yet tried, or one signed in to', async () => {
    vi.mocked(personLinkApi.awaiting).mockResolvedValue([
      {
        mappingId: 'm-mail',
        then: 'review_and_start',
        waitsFor: [
          { role: 'source', way: 'sign-in', account: 'anna@gmail.invalid' },
          { role: 'source', way: 'password', account: 'anna@icloud.invalid', tries: { refused: 0, left: 5, locked: false } },
        ],
      },
    ]);
    renderAt();
    await answered();
    expect(await within(await waitForRow('m-mail')).findByText(/Once they have, open Details/)).toBeInTheDocument();
    expect(row('m-mail').querySelector('[data-waits-for]')).toBeNull();
  });

  it('says nothing when nothing of theirs waits', async () => {
    renderAt();
    await answered();
    await screen.findByRole('heading', { level: 1, name: 'Anna Jansen' });
    await vi.waitFor(() => expect(personLinkApi.awaiting).toHaveBeenCalled());
    expect(document.querySelector('[data-awaiting-grant]')).toBeNull();
    expect(screen.queryByText(/could not be read/)).not.toBeInTheDocument();
  });

  it('says it could not read what waits, rather than that nothing does (hard rule 9)', async () => {
    vi.mocked(personLinkApi.awaiting).mockRejectedValue(new Error('down'));
    renderAt();
    await answered();
    expect(await screen.findByText('Which of these wait for Anna Jansen to connect could not be read.')).toBeInTheDocument();
    expect(document.querySelector('[data-awaiting-grant]')).toBeNull();
  });

  async function waitForRow(id: string): Promise<HTMLElement> {
    await screen.findByRole('heading', { level: 1, name: 'Anna Jansen' });
    return row(id);
  }
});

describe('this is me (ADR-0050, amended 2026-11-19)', () => {
  const markMock = vi.mocked(markMyself);
  const unmarkMock = vi.mocked(unmarkMyself);
  const YOU = { ...ANNA, you: true };

  it('offers This is me on a person who is not the member, and says it is them once pressed', async () => {
    const user = userEvent.setup();
    markMock.mockImplementation(async () => {
      peopleMock.mockResolvedValue({ people: [YOU], unassigned: [] });
      return YOU;
    });
    renderAt();
    await answered();

    expect(screen.queryByText('This is you.')).not.toBeInTheDocument();
    expect(screen.getByText('When you start a migration, this person is then chosen first.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'This is me' }));

    expect(markMock).toHaveBeenCalledWith('p-anna');
    expect(await screen.findByText('This is you.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'This is not me' })).toBeInTheDocument();
    expect(unmarkMock).not.toHaveBeenCalled();
  });

  it('offers This is not me on the member’s own person, and undoes it once pressed', async () => {
    const user = userEvent.setup();
    peopleMock.mockResolvedValue({ people: [YOU], unassigned: [] });
    unmarkMock.mockImplementation(async () => {
      peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
      return ANNA;
    });
    renderAt();
    await answered();

    expect(screen.getByText('This is you.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'This is not me' }));

    expect(unmarkMock).toHaveBeenCalledWith('p-anna');
    expect(await screen.findByRole('button', { name: 'This is me' })).toBeInTheDocument();
    expect(screen.queryByText('This is you.')).not.toBeInTheDocument();
    expect(markMock).not.toHaveBeenCalled();
  });

  it('says the server’s refusal in its own words, and stays as it was', async () => {
    const user = userEvent.setup();
    const err = new AxiosError('Request failed with status code 409');
    err.response = {
      status: 409,
      statusText: 'Conflict',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: {
        error: 'another_members',
        message: 'This person is already another member’s own. Only they can say it is not them.',
      },
    };
    markMock.mockRejectedValue(err);
    renderAt();
    await answered();

    await user.click(screen.getByRole('button', { name: 'This is me' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not save whether this is you.');
    expect(alert).toHaveTextContent('This person is already another member’s own. Only they can say it is not them.');
    expect(screen.getByRole('button', { name: 'This is me' })).toBeEnabled();
  });

  it('sits outside the head and the card the home page photographs', async () => {
    renderAt();
    await answered();

    const press = screen.getByRole('button', { name: 'This is me' });
    expect(press.closest('[data-app-screen]')).toBeNull();
  });

  it('is not on the appliance’s page: nobody signs in there', async () => {
    edition.selfhost = true;
    peopleMock.mockResolvedValue(implicitPeople([{ id: 'mail', status: 'active' }]));
    vi.mocked(fetchStatus).mockResolvedValue({
      status: 'ok',
      mappings: [{ mappingId: 'mail', migrationStatus: 'active', sourceType: 'gmail', targetType: 'jmap', domains: [] }],
    });
    attentionMock.mockResolvedValue({ mappings: [quiet('mail')] });
    renderAt('/people/implicit');
    await answered();

    expect(await screen.findByRole('heading', { level: 1, name: 'Your migrations' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'This is me' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'This is not me' })).not.toBeInTheDocument();
  });
});

/**
 * A PERSON CAN BE DELETED FROM THEIR OWN PAGE (workplan 0189 T18, finding
 * F31). The privacy policy says a person's name, address and form of address
 * are kept until the person is deleted, and no screen could. What the card
 * asks and does is held by `a-person-you-can-delete.unit.test.tsx`. Here:
 * where it stands, and for whom.
 */
describe('delete this person, on their page (0189 T18, F31)', () => {
  it('is the last card of a person’s page, outside what the home page photographs', async () => {
    renderAt();
    await answered();

    const card = screen.getByRole('region', { name: 'Delete this person' });
    const press = within(card).getByRole('button', { name: 'Delete Anna Jansen…' });
    expect(press.closest('[data-app-screen]')).toBeNull();
    // Under every other card: the migrations, the steps and the links come first.
    const cards = [...document.querySelectorAll('section')];
    expect(cards[cards.length - 1]).toBe(card);
    // Both of her migrations stay, and the question says so.
    await userEvent.setup().click(press);
    expect(within(card).getByText('The migrations stay as they are. You find them under Not with a person yet.')).toBeVisible();
    // No link was made for her, so nothing is said of links that stop.
    expect(within(card).queryByText(/^Every link you made/)).not.toBeInTheDocument();
  });

  it.each([
    ['live', true],
    ['used', true],
    ['revoked', false],
    ['expired', false],
  ] as const)('a link of theirs that is %s: the question says links stop working = %s', async (state, said) => {
    vi.mocked(personLinkApi.list).mockResolvedValue([
      {
        id: 'l1',
        purpose: 'view',
        state,
        createdAt: '2026-12-01T10:00:00.000Z',
        createdBy: 'karin',
        expiresAt: '2027-03-01T10:00:00.000Z',
        usedAt: null,
        revokedAt: state === 'revoked' ? '2026-12-02T10:00:00.000Z' : null,
      },
    ]);
    renderAt();
    await answered();
    const card = screen.getByRole('region', { name: 'Delete this person' });
    await userEvent.setup().click(within(card).getByRole('button', { name: 'Delete Anna Jansen…' }));
    const line = within(card).queryByText(
      'Every link you made for Anna Jansen stops working. Anna Jansen can then no longer follow the migrations, or take back access.',
    );
    if (said) expect(line).toBeVisible();
    else expect(line).not.toBeInTheDocument();
  });

  it('is not on the appliance’s page, which keeps no people', async () => {
    edition.selfhost = true;
    peopleMock.mockResolvedValue(implicitPeople([{ id: 'mail', status: 'active' }]));
    vi.mocked(fetchStatus).mockResolvedValue({
      status: 'ok',
      mappings: [{ mappingId: 'mail', migrationStatus: 'active', sourceType: 'gmail', targetType: 'jmap', domains: [] }],
    });
    attentionMock.mockResolvedValue({ mappings: [quiet('mail')] });
    renderAt('/people/implicit');
    await answered();

    expect(await screen.findByRole('heading', { level: 1, name: 'Your migrations' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Delete this person' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete / })).not.toBeInTheDocument();
  });
});

describe('the appliance’s one person (0153 T8)', () => {
  const row = (id: string) => document.querySelector(`[data-migration="${id}"]`) as HTMLElement;
  const domain = (over: Partial<DomainStatusReport>): DomainStatusReport => ({
    domain: 'email',
    state: 'pending',
    itemsSynced: 0,
    itemsFailed: 0,
    bytesTransferred: 0,
    itemsRetrying: 0,
    itemsNeedingDecision: 0,
    ...over,
  });
  // What the appliance's /status answers: one migration its file names, one it does not.
  const STATUS: StatusReport = {
    status: 'ok',
    mappings: [
      {
        mappingId: 'mail',
        migrationStatus: 'active',
        sourceType: 'gmail',
        targetType: 'jmap',
        name: 'Mail',
        domains: [domain({ domain: 'email', state: 'completed', lastSyncedAt: '2026-09-28T09:00:00Z' })],
      },
      { mappingId: 'files', migrationStatus: 'active', sourceType: 'dropbox', targetType: 'webdav', domains: [domain({ domain: 'file' })] },
    ],
  };

  beforeEach(() => {
    edition.selfhost = true;
    peopleMock.mockResolvedValue(
      implicitPeople([
        { id: 'mail', status: 'active' },
        { id: 'files', status: 'active' },
      ]),
    );
    vi.mocked(fetchStatus).mockResolvedValue(STATUS);
    attentionMock.mockResolvedValue({ mappings: [quiet('mail'), quiet('files')] });
  });

  it('shows every migration it is configured with, from its status, named by its file or by where it goes', async () => {
    renderAt('/people/implicit');
    await answered();
    expect(await screen.findByRole('heading', { level: 1, name: 'Your migrations' })).toBeInTheDocument();
    expect(within(row('mail')).getByText('Mail')).toBeInTheDocument();
    expect(within(row('files')).getByText('Dropbox to WebDAV')).toBeInTheDocument();
    expect(within(row('mail')).getByRole('link', { name: 'Details →' })).toHaveAttribute('href', '/mappings/mail');
    // The last pass is the latest any of its data types completed.
    expect(within(row('mail')).getByText(/^Last pass/)).toBeInTheDocument();
    expect(within(row('files')).getByText('No pass yet')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-step]')).toHaveLength(7);
    // The appliance has no list of migrations to read (ADR-0034).
    expect(fetchStatus).toHaveBeenCalled();
    expect(listMock).not.toHaveBeenCalled();
  });

  it('has no Migrations page to go back to, no Add a migration, and no links', async () => {
    renderAt('/people/implicit');
    await answered();
    await screen.findByRole('heading', { level: 1, name: 'Your migrations' });
    expect(screen.queryByRole('link', { name: '← Migrations' })).not.toBeInTheDocument();
    expect(screen.queryByText('Add a migration')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^For / })).not.toBeInTheDocument();
    expect(personLinkApi.list).not.toHaveBeenCalled();
    expect(personLinkApi.awaiting).not.toHaveBeenCalled();
  });

  it('heads its address changes Addresses, as every person’s page is, with no Person and no Not right? (0168 N13, S7)', async () => {
    vi.mocked(fetchAddressChanges).mockResolvedValue({
      rows: [
        {
          oldAddress: 'name@gmail.com',
          oldKey: 'name@gmail.com',
          newAddress: 'first@example.org',
          state: 'confirmed',
          setBy: 'operator',
          setByYou: false,
          confirmedBy: 'operator',
          confirmedByYou: false,
          confirmedByThePerson: false,
          createdAt: '2026-11-22T10:00:00.000Z',
          confirmedAt: '2026-11-22T10:00:00.000Z',
          person: null,
        },
      ],
      door: 'page',
      file: null,
    });
    renderAt('/people/implicit');
    await answered();
    const section = (await screen.findByRole('heading', { level: 2, name: 'Addresses' })).closest('section')!;
    expect(await within(section).findByText('name@gmail.com → first@example.org')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Address changes' })).not.toBeInTheDocument();
    expect(within(section).queryByText(/Person:/)).not.toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: /Not right\?/ })).not.toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Delete name@gmail.com' })).toBeInTheDocument();
  });

  it('says its status could not be read, rather than that it has no migrations (hard rule 9)', async () => {
    vi.mocked(fetchStatus).mockRejectedValue(new Error('down'));
    renderAt('/people/implicit');
    await answered();
    expect(await screen.findByText('Could not load this person.')).toBeInTheDocument();
    expect(document.querySelector('[data-migration]')).toBeNull();
  });
});

/**
 * EACH LINE'S OWN STAGE, AND THE SENTENCE UNDER IT (workplan 0154 T1 (b) and
 * (d)), from the progress read, on both editions: managed's route, parsed as
 * the page reads it, and the appliance's status with its last check.
 */
describe('a person’s lines say where each data type is (0154 T1 (b))', () => {
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  const row = (id: string) => document.querySelector(`[data-migration="${id}"]`) as HTMLElement;
  const line = (migrationId: string, domain: string) =>
    row(migrationId).querySelector(`[data-domain="${domain}"]`) as HTMLElement;

  /**
   * A SIGN-IN THAT ENDED (workplan 0189 T2; the owner's Q2, 2026-12-27). It
   * said *Failed* since 2026-12-23, and a green *Kept in step* before that.
   */
  const failed = (mappingId: string, domain: string, lastErrorCategory: string) => ({
    mappingId,
    domains: [{ domain, state: 'failed', phase: 'active', lastErrorCategory, itemsSynced: 5, itemsFound: 9, bytesTransferred: 0, lastSyncedAt: ago(120_000) }],
    check: { state: 'not_run' },
  });
  const GOOGLE = {
    id: 'c-google',
    role: 'source' as const,
    kind: 'gmail',
    displayName: 'anna@example.test',
    status: 'connected' as const,
    createdAt: '2026-12-01T08:00:00.000Z',
    usedByMigrations: 1,
    standingFailures: [
      { mappingId: 'm-mail', mappingName: 'Mail', category: 'auth_expired' as const, domains: ['email' as const], asOf: ago(3_600_000), side: 'source' as const },
    ],
  };

  it('managed: Needs you, for a data type whose sign-in ended, and for a cause this page does not know what the rest says', async () => {
    // Through the page's own parse: `z.object` strips what it does not name, so
    // a schema that forgot the category would leave a green *Kept in step*.
    apiGet.mockResolvedValue({
      data: { mappings: [failed('m-mail', 'email', 'auth_expired'), failed('m-files', 'file', 'a_cause_from_a_newer_server')] },
    });
    vi.mocked(connectionsApi.list).mockResolvedValue([GOOGLE]);

    renderAt();
    await answered();

    await vi.waitFor(() => expect(line('m-mail', 'email').getAttribute('data-stage')).toBe('failed'));
    expect(within(line('m-mail', 'email')).getByText('Needs you')).toBeInTheDocument();
    expect(screen.queryByText('Failed')).not.toBeInTheDocument();
    expect(line('m-files', 'file').getAttribute('data-stage')).toBe('kept_in_step');
    // And the person: what holds them back is said first.
    const heading = screen.getByRole('heading', { level: 1, name: 'Anna Jansen' }).parentElement!;
    expect(within(heading).getByText('Needs you')).toBeInTheDocument();
  });

  it('managed: says under that migration what happened, with the way to Accounts', async () => {
    apiGet.mockResolvedValue({ data: { mappings: [failed('m-mail', 'email', 'auth_expired')] } });
    vi.mocked(connectionsApi.list).mockResolvedValue([GOOGLE]);

    renderAt();
    await answered();

    await vi.waitFor(() => expect(row('m-mail').querySelector('[data-sign-in-ended]')).not.toBeNull());
    const said = row('m-mail').querySelector<HTMLElement>('[data-sign-in-ended]')!;
    expect(said.textContent).toBe(
      'Google ended the sign-in, so copying has stopped for now. Nothing is lost. Reconnect and it carries on where it was. Reconnect',
    );
    expect(within(said).getByRole('link', { name: 'Reconnect' })).toHaveAttribute('href', '/connections');
    expect(row('m-files').querySelector('[data-sign-in-ended]')).toBeNull();
  });

  it('managed: an account they signed in to themselves is mended by a new link, made further down this page', async () => {
    apiGet.mockResolvedValue({ data: { mappings: [failed('m-mail', 'email', 'auth_expired')] } });
    vi.mocked(connectionsApi.list).mockResolvedValue([
      { ...GOOGLE, signInOnMigrations: true as const, connectedBy: { personId: 'p-anna', name: 'Anna Jansen' } },
    ]);

    renderAt();
    await answered();

    await vi.waitFor(() => expect(row('m-mail').querySelector('[data-sign-in-ended]')).not.toBeNull());
    const said = row('m-mail').querySelector<HTMLElement>('[data-sign-in-ended]')!;
    expect(said.textContent).toContain('Anna Jansen signed in to this account themselves, through their link. Tell Anna Jansen to open that link and sign in again there.');
    expect(within(said).getByRole('link', { name: 'The link for Anna Jansen' })).toHaveAttribute(
      'href',
      '/people/p-anna#for-them',
    );
    // Where that link lands: the card that makes their link, by its heading.
    const card = document.getElementById('for-them')!.closest('section')!;
    expect(card.className).toContain('scroll-mt-20');
    expect(document.getElementById('for-them')).toHaveAttribute('tabindex', '-1');
  });

  it('managed: Failed stays for what did fail', async () => {
    apiGet.mockResolvedValue({ data: { mappings: [failed('m-mail', 'email', 'target_full')] } });

    renderAt();
    await answered();

    await vi.waitFor(() => expect(line('m-mail', 'email').getAttribute('data-stage')).toBe('failed'));
    expect(within(line('m-mail', 'email')).getByText('Failed')).toBeInTheDocument();
    const heading = screen.getByRole('heading', { level: 1, name: 'Anna Jansen' }).parentElement!;
    expect(within(heading).getByText('Failed')).toBeInTheDocument();
    expect(document.querySelector('[data-sign-in-ended]')).toBeNull();
  });

  it('managed: from the progress route, files by their bytes, and the person the least advanced', async () => {
    apiGet.mockImplementation(async (url: string) => {
      if (url !== '/migrations/progress') throw new Error(`unexpected ${url}`);
      return {
        data: {
          mappings: [
            {
              mappingId: 'm-mail',
              domains: [
                { domain: 'email', state: 'completed', phase: 'active', itemsSynced: 18234, itemsFound: 19000, bytesTransferred: 0, lastSyncedAt: ago(120_000) },
              ],
              check: { state: 'not_run' },
            },
            {
              mappingId: 'm-files',
              domains: [
                { domain: 'file', state: 'in_progress', phase: 'active', itemsSynced: 900, itemsFound: 3000, bytesTransferred: 12.4 * 1024 ** 3, bytesFound: 38 * 1024 ** 3 },
              ],
              check: { state: 'not_run' },
            },
          ],
        },
      };
    });

    renderAt();
    await answered();

    await screen.findByRole('heading', { level: 1, name: 'Anna Jansen' });
    await vi.waitFor(() => expect(line('m-mail', 'email').getAttribute('data-stage')).toBe('kept_in_step'));
    expect(within(line('m-mail', 'email')).getByText('18,234 of ~19,000 · last pass 2 minutes ago')).toBeInTheDocument();
    expect(within(line('m-files', 'file')).getByText('Copying')).toBeInTheDocument();
    expect(within(line('m-files', 'file')).getByText('12.4 of ~38.0 GB')).toBeInTheDocument();
    const heading = screen.getByRole('heading', { level: 1, name: 'Anna Jansen' }).parentElement!;
    expect(within(heading).getByText('Copying')).toBeInTheDocument();
  });

  describe('on the appliance', () => {
    const STATUS: StatusReport = {
      status: 'ok',
      mappings: [
        {
          mappingId: 'mail',
          migrationStatus: 'active',
          sourceType: 'gmail',
          targetType: 'jmap',
          name: 'Mail',
          domains: [
            {
              domain: 'email',
              state: 'completed',
              itemsSynced: 412,
              itemsFailed: 0,
              bytesTransferred: 0,
              itemsRetrying: 0,
              itemsNeedingDecision: 0,
              itemsFound: 412,
              lastSyncedAt: ago(3_600_000),
            },
          ],
        },
      ],
    };

    beforeEach(() => {
      edition.selfhost = true;
      peopleMock.mockResolvedValue(implicitPeople([{ id: 'mail', status: 'active' }]));
      vi.mocked(fetchStatus).mockResolvedValue(STATUS);
      attentionMock.mockResolvedValue({ mappings: [quiet('mail')] });
    });

    it('says Ready to switch from its status and its last check, and when the check passed', async () => {
      vi.mocked(fetchVerifyReport).mockResolvedValue({
        state: 'done',
        startedAt: ago(86_400_000 + 60_000),
        finishedAt: ago(86_400_000),
        report: { mail: { canProceedToCutover: true } } as never,
      });

      renderAt('/people/implicit');
      await answered();

      await screen.findByRole('heading', { level: 1, name: 'Your migrations' });
      await vi.waitFor(() => expect(line('mail', 'email').getAttribute('data-stage')).toBe('ready_to_switch'));
      expect(within(line('mail', 'email')).getByText('The check passed yesterday')).toBeInTheDocument();
    });

    it('of the last 90 days only: Kept in step, whatever its check said (0170, D8)', async () => {
      vi.mocked(fetchStatus).mockResolvedValue({
        ...STATUS,
        mappings: STATUS.mappings.map((m) => ({
          ...m,
          window: { recentOnly: true, since: ago(90 * 86_400_000), in: ['email' as const], copying: [] },
        })),
      });
      vi.mocked(fetchVerifyReport).mockResolvedValue({
        state: 'done',
        startedAt: ago(86_400_000 + 60_000),
        finishedAt: ago(86_400_000),
        report: { mail: { canProceedToCutover: true } } as never,
      });

      renderAt('/people/implicit');
      await answered();

      await screen.findByRole('heading', { level: 1, name: 'Your migrations' });
      await vi.waitFor(() => expect(step('check').textContent).toContain('Passed'));
      expect(line('mail', 'email').getAttribute('data-stage')).toBe('kept_in_step');
      expect(step('finish').textContent).toContain('Not yet');
    });

    it('says Kept in step, with how far, when no check is held, as after a restart', async () => {
      vi.mocked(fetchVerifyReport).mockResolvedValue({ state: 'never-run' });

      renderAt('/people/implicit');
      await answered();

      await screen.findByRole('heading', { level: 1, name: 'Your migrations' });
      await vi.waitFor(() => expect(line('mail', 'email').getAttribute('data-stage')).toBe('kept_in_step'));
      // Every one of them, a pass completed and nothing waits: all of them, with
      // no *about* beside two equal numbers (workplan 0189 T18, small finding e).
      expect(within(line('mail', 'email')).getByText('All 412 copied · last pass 1 hour ago')).toBeInTheDocument();
    });
  });
});

/**
 * THE PACE OF THEIR MIGRATIONS (workplan 0157 T5): on Free, outside the alpha,
 * one pass a day for each, said once under their name, with the way to more.
 */
describe("the pace of their migrations (0157 T5)", () => {
  it('on Free: one pass a day for each migration, and a link to the tiers', async () => {
    paceMock.mockResolvedValue({ leastMinutesBetweenPasses: 1440, nextPassAt: { 'm-mail': '2026-10-06T07:12:00.000Z' } });
    renderAt();
    await answered();
    const line = await screen.findByText(STRINGS.en['pace.free.eachMigration'], { exact: false });
    expect(line.closest('p')).toHaveAttribute('data-pace', 'free');
    expect(screen.getByRole('link', { name: STRINGS.en['pace.free.higher'] })).toHaveAttribute('href', '/billing');
    // One time is not said for several migrations.
    expect(screen.queryByText(/Next pass:/)).toBeNull();
  });

  it('says nothing of a pace on a paid tier, or during the alpha', async () => {
    renderAt();
    await answered();
    // Their page, not any level-1 heading: the spinner draws one too
    // (*Migrations*), with no pace under it either.
    expect(await screen.findByRole('heading', { level: 1, name: 'Anna Jansen' })).toBeInTheDocument();
    await vi.waitFor(() => expect(paceMock).toHaveBeenCalled());
    expect(screen.queryByText(STRINGS.en['pace.free.eachMigration'], { exact: false })).toBeNull();
  });
});

/**
 * ON A PHONE, A MIGRATION DRAWS ITS TWO TILES ONCE, UNDER ITS NAME (the owner,
 * 2026-10-19, workplan 0159 round 2; `MigrationLines.tsx`'s header). Every
 * migration, whether it moves one data type or several: its pair under its
 * name and Details, before what waits for the grant and its lines, below `sm`
 * only; each line's own pair from `sm` up only. jsdom applies no CSS, so this
 * reads the classes.
 */
describe('on a phone, a migration draws its two tiles once, under its name (2026-10-19)', () => {
  /** Every pair of tiles in `root`: the arrow's parent. */
  const pairsIn = (root: ParentNode) =>
    [...root.querySelectorAll('span[aria-hidden="true"]')].filter((a) => a.textContent === '→').map((a) => a.parentElement!);
  const before = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) && !a.contains(b);

  it('draws one pair per migration under its name, before its lines, and each line’s from sm up only', async () => {
    const CALENDAR = migration({ id: 'm-cal', name: 'Anna calendar', sourceType: 'google', domains: ['calendar', 'contact'] });
    listMock.mockResolvedValue([MAIL, FILES, CALENDAR]);
    peopleMock.mockResolvedValue({
      people: [
        person('p-anna', 'Anna Jansen', [
          { id: 'm-mail', status: 'active' },
          { id: 'm-files', status: 'active' },
          { id: 'm-cal', status: 'active' },
        ]),
      ],
      unassigned: [],
    });
    vi.mocked(personLinkApi.awaiting).mockResolvedValue([{ mappingId: 'm-mail', then: 'ran_before', waitsFor: [] }]);

    renderAt();
    await answered();
    await screen.findByText('Waits for Anna Jansen to connect again.');

    for (const m of [MAIL, FILES, CALENDAR]) {
      const block = document.querySelector<HTMLElement>(`[data-app-screen="migrations"] [data-migration="${m.id}"]`)!;
      const pairs = pairsIn(block);
      const once = pairs.filter((p) => p.classList.contains('sm:hidden'));
      const perLine = pairs.filter((p) => p.classList.contains('hidden') && p.classList.contains('sm:flex'));
      expect(once, `${m.name}: not one pair on a phone`).toHaveLength(1);
      expect(perLine, `${m.name}: a line draws its pair on a phone`).toHaveLength(m.domains.length);
      expect(pairs).toHaveLength(m.domains.length + 1);
      const [tiles] = once;
      expect(before(within(block).getByText(m.name), tiles!), `${m.name}: the pair is above the name`).toBe(true);
      expect(before(within(block).getByRole('link', { name: 'Details →' }), tiles!), `${m.name}: the pair is above Details`).toBe(true);
      expect(before(tiles!, block.querySelector('[data-domain]')!), `${m.name}: the pair is below the lines`).toBe(true);
    }
    const mail = document.querySelector('[data-app-screen="migrations"] [data-migration="m-mail"]')!;
    const [tiles] = pairsIn(mail).filter((p) => p.classList.contains('sm:hidden'));
    expect(before(tiles!, mail.querySelector('[data-awaiting-grant]')!), 'the pair is below what waits for the grant').toBe(true);
  });
});

/**
 * THE WAIT HOLDS ON A RUNNER THAT STALLS (2026-10-31). What failed on main's
 * CI, made certain: the page is asked for, its wait begins, and then nothing
 * else runs for longer than the wait's second, as the cold first look did on a
 * busy runner. `answered` still sees the page drawn. With
 * `findByRole('heading', …)` in its place, the case fails every time.
 */
describe('waiting for the page', () => {
  /** Holds the event loop, as a slow look on a busy runner did. */
  const stall = (ms: number) => {
    const until = performance.now() + ms;
    while (performance.now() < until) {
      // nothing else runs
    }
  };

  it('finds the person drawn though the runner stalls past the wait’s own second', async () => {
    renderAt();
    const ready = answered();
    stall(getConfig().asyncUtilTimeout + 200);
    await ready;
    expect(screen.getByRole('heading', { level: 1, name: 'Anna Jansen' })).toBeInTheDocument();
  });

  /**
   * And it waits on each of the two reads, not only on the people. Every mock
   * above answers in the same turn, so no case before this one would see the
   * rows' read dropped from `answered`, and a case whose list or status
   * answered after the people would then look at a page still drawing (#1760's
   * review). Here one read never answers, and the wait must say which.
   */
  it.each([
    ['people', '/people/p-anna', () => peopleMock.mockReturnValue(new Promise(() => undefined))],
    ['mappings', '/people/p-anna', () => listMock.mockReturnValue(new Promise(() => undefined))],
    [
      'status',
      '/people/implicit',
      () => {
        edition.selfhost = true;
        peopleMock.mockResolvedValue(implicitPeople([{ id: 'mail', status: 'active' }]));
        vi.mocked(fetchStatus).mockReturnValue(new Promise(() => undefined));
      },
    ],
  ] as const)('fails, and names it, while the %s read has not answered', async (read, path, holdIt) => {
    holdIt();
    renderAt(path);
    await expect(answered()).rejects.toThrow(`the ${read} read has not answered: pending`);
  });
});

describe("a person's page: a test migration carries a Test badge (workplan 0162 T1)", () => {
  it('beside its name, with its marker as the title, and none beside one that is not a test', async () => {
    listMock.mockResolvedValue([{ ...MAIL, testMarker: '[Ownpace-test]' }, FILES]);
    renderAt();
    await answered();
    await screen.findAllByText('Anna mail');
    const badgeOf = (id: string) => document.querySelector(`[data-migration="${id}"] [data-test-badge]`);
    expect(badgeOf('m-mail')).toHaveTextContent('Test');
    expect(badgeOf('m-mail')).toHaveAttribute('title', '[Ownpace-test]');
    expect(badgeOf('m-files')).toBeNull();
  });
});

describe('nothing left to do in one of theirs (terms §8; 0189 T21)', () => {
  it('is asked under that migration, by its name, and under no other', async () => {
    attentionMock.mockResolvedValue({
      mappings: [
        quiet('m-mail', { keepOrFinish: { why: 'copied', since: '2026-11-28T12:00:00Z' } }),
        quiet('m-files'),
      ],
    });
    renderAt();
    await answered();
    const asked = await screen.findByRole('group', { name: 'Anna mail: keep it, or finish it?' });
    expect(asked.closest('[data-migration]')).toHaveAttribute('data-migration', 'm-mail');
    expect(screen.queryByRole('group', { name: /^Anna files: keep it/ })).toBeNull();
  });
});
