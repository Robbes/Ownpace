// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * MIGRATIONS, ONE CARD PER PERSON (workplan 0153 T3; ADR-0050, amended by the
 * owner on 2026-09-28), and what the list has always held:
 *
 *  - a failed read is never an empty list (hard rule 9, 0033 T2), of the
 *    migrations or of the people;
 *  - a person's card: their name, one stage (the least advanced, the owner's
 *    *"One stage per person"*), where from and where to, what needs them, and
 *    a line per data type with its stage in words (0154 T1);
 *  - a migration with nobody can be added to a person in one press, and a
 *    person can be added;
 *  - every migration keeps its controls: a refused sync says so at the
 *    migration (0033 T3), and Free's pace in the reader's own words and
 *    clock (0157 T2), a draft leads to its green light (0037 T2), Delete
 *    takes two presses (0037 T5), a pause tells the migration's own page
 *    (2026-09-17);
 *  - `?status=` filters, and says so (0074).
 */
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, onTestFinished } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import { lifecycleCounts, type MappingAttention, type Person, type PersonMigration } from '@openmig/shared';
import Mappings from './Mappings.tsx';
import { connectionsApi, mappingApi, type MappingListItem } from '../services/mapping-service.ts';
import {
  addMigrationToPerson,
  createPerson,
  fetchAttention,
  fetchPeople,
} from '../services/operating-service.ts';
import { fetchProgress } from '../services/progress-service.ts';
import { formatDateTime } from '../i18n/datetime.ts';
import { fetchReportingAvailable } from '../services/problem-report-service.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { LocaleProvider } from '../i18n/index.tsx';

vi.mock('../services/mapping-service', () => ({
  mappingApi: { list: vi.fn(), triggerSync: vi.fn(), delete: vi.fn(), pause: vi.fn() },
  // The accounts list, which only a migration whose sign-in ended reads (0189 T2).
  connectionsApi: { list: vi.fn() },
}));
vi.mock('../services/operating-service', () => ({
  fetchPeople: vi.fn(),
  fetchAttention: vi.fn(),
  createPerson: vi.fn(),
  addMigrationToPerson: vi.fn(),
}));
vi.mock('../services/progress-service', () => ({ fetchProgress: vi.fn() }));
// Whether the service takes problem reports: the failure's *Send it to us*.
vi.mock('../services/problem-report-service', () => ({ fetchReportingAvailable: vi.fn() }));

const listMock = vi.mocked(mappingApi.list);
const syncMock = vi.mocked(mappingApi.triggerSync);
const deleteMock = vi.mocked(mappingApi.delete);
const pauseMock = vi.mocked(mappingApi.pause);
const peopleMock = vi.mocked(fetchPeople);
const attentionMock = vi.mocked(fetchAttention);
const createPersonMock = vi.mocked(createPerson);
const addMock = vi.mocked(addMigrationToPerson);
const progressMock = vi.mocked(fetchProgress);
const accountsMock = vi.mocked(connectionsApi.list);

const renderMappings = (path = '/mappings', queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})) => ({
  queryClient,
  ...render(
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <Mappings />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>
  ),
});

const sampleMapping = (over: Partial<MappingListItem> = {}): MappingListItem => ({
  id: 'm1',
  tenantId: 't1',
  name: 'Inbox',
  sourceType: 'o365',
  targetType: 'jmap',
  status: 'active',
  mode: 'mirror',
  domains: ['email'],
  createdAt: '2026-07-01T00:00:00Z',
  updatedAt: '2026-08-01T00:00:00Z',
  ...over,
});

const person = (id: string, displayName: string | null, migrations: PersonMigration[], implicit = false): Person => ({
  id,
  implicit,
  displayName,
  email: null,
  createdAt: implicit ? null : '2026-09-28T10:00:00.000Z',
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

/** An axios-shaped rejection carrying the JSON body `serverFault` sends (0081). */
const axiosError = (status: number, data: Record<string, string>): AxiosError => {
  const err = new AxiosError(`Request failed with status code ${status}`);
  err.response = {
    status,
    statusText: 'Error',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data,
  };
  return err;
};
const axios500 = (message: string) => axiosError(500, { error: 'list_failed', message });

beforeEach(() => {
  vi.resetAllMocks();
  peopleMock.mockResolvedValue({ people: [], unassigned: [] });
  attentionMock.mockResolvedValue({ mappings: [] });
  // Unread unless a case says otherwise: the lines then say what the list
  // carries, which is what every case before 0154 T1 (b) described.
  progressMock.mockRejectedValue(new Error('the progress read is not part of this case'));
});

describe('Migrations — a failed read is never an empty list (hard rule 9)', () => {
  it('renders the SERVER message when the migrations cannot be read, and no card or empty state', async () => {
    listMock.mockRejectedValue(
      axios500(
        'Something went wrong listing your migrations — this is a fault on our side, not ' +
          'something your input caused. Reference 1a2b3c4d: mention it when you contact us.',
      ),
    );

    renderMappings();

    // Our own words for a fault of ours, in the reader's language, with the
    // server's reference kept (the server's sentence is English only).
    expect(
      await screen.findByText(
        'Something went wrong on our side, not something your input caused. Try again in a moment. Reference 1a2b3c4d: mention it when you contact us.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Reference 1a2b3c4d/)).toBeInTheDocument();
    expect(screen.getByText('Could not load the migrations list.')).toBeInTheDocument();
    expect(screen.queryByText('No migrations yet')).not.toBeInTheDocument();
    expect(screen.queryByText('Not with a person yet')).not.toBeInTheDocument();
    expect(screen.queryByText('Name')).not.toBeInTheDocument();
    expect(screen.queryByText('Request failed with status code 500')).not.toBeInTheDocument();
  });

  it('says so when the people cannot be read, rather than showing everybody as nobody', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', name: 'Inbox' })]);
    peopleMock.mockRejectedValue(axios500('Something went wrong listing the people you are moving. Reference 9f8e7d6c.'));

    renderMappings();

    expect(await screen.findByText('Could not load who each migration is for.')).toBeInTheDocument();
    expect(screen.getByText(/Reference 9f8e7d6c/)).toBeInTheDocument();
    expect(screen.queryByText('Not with a person yet')).not.toBeInTheDocument();
    expect(screen.queryByText('Inbox')).not.toBeInTheDocument();
  });

  it('is not a dead end: Try again reads both again, and the list comes back', async () => {
    listMock
      .mockRejectedValueOnce(axios500('Something went wrong listing your migrations. Reference 1a2b3c4d: mention it.'))
      .mockResolvedValue([]);

    renderMappings();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('No migrations yet')).toBeInTheDocument();
    expect(listMock).toHaveBeenCalledTimes(2);
    expect(peopleMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Could not load the migrations list.')).not.toBeInTheDocument();
  });

  it('offers to send it to us, with the fault’s reference, where reports are taken', async () => {
    useAuthStore.setState({ isAuthenticated: true });
    try {
      vi.mocked(fetchReportingAvailable).mockResolvedValue(true);
      listMock.mockRejectedValue(axios500('Something went wrong listing your migrations. Reference 1a2b3c4d: mention it.'));

      renderMappings();

      const link = await screen.findByRole('link', { name: 'Send it to us' });
      const to = new URL(link.getAttribute('href')!, 'https://app.example');
      expect(to.pathname).toBe('/report');
      expect(to.searchParams.get('category')).toBe('unknown');
      expect(to.searchParams.get('reference')).toBe('1a2b3c4d');
    } finally {
      useAuthStore.setState({ isAuthenticated: false });
    }
  });

  it('offers no Send it to us where reports are not taken', async () => {
    useAuthStore.setState({ isAuthenticated: true });
    try {
      vi.mocked(fetchReportingAvailable).mockResolvedValue(false);
      listMock.mockRejectedValue(axios500('Something went wrong listing your migrations. Reference 1a2b3c4d: mention it.'));

      renderMappings();

      expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
      await waitFor(() => expect(fetchReportingAvailable).toHaveBeenCalled());
      expect(screen.queryByRole('link', { name: 'Send it to us' })).not.toBeInTheDocument();
    } finally {
      useAuthStore.setState({ isAuthenticated: false });
    }
  });

  it('is heard while it loads: a status that says Loading…', async () => {
    listMock.mockReturnValue(new Promise(() => {}));

    renderMappings();

    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
  });

  // ONE HEADING ON EVERY STATE (the UX sweep's follow-ups): the frame's bar is
  // a line of text on this page (`Layout`'s OWN_H1_PREFIXES), so the spinner
  // alone left the page with no heading while it loaded.
  it('while it loads, is under its title: one heading, Migrations', async () => {
    listMock.mockReturnValue(new Promise(() => {}));

    renderMappings();

    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Migrations']);
  });

  it('still shows the true empty state when there is nobody and nothing, with Start a migration', async () => {
    listMock.mockResolvedValue([]);

    renderMappings();

    expect(await screen.findByText('No migrations yet')).toBeInTheDocument();
    // An h2, straight under the page's h1 (axe: heading-order).
    expect(screen.getByRole('heading', { level: 2, name: 'No migrations yet' })).toBeInTheDocument();
    expect(screen.getByText('Start one: who it is for, where from, what, and where to.')).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Start a migration' })) {
      expect(link).toHaveAttribute('href', '/start');
    }
    // The one way in since the wizard retired (0153 D5).
    expect(screen.queryByRole('link', { name: 'Add one migration by hand' })).not.toBeInTheDocument();
    expect(screen.queryByText('Could not load the migrations list.')).not.toBeInTheDocument();
  });
});

describe('Migrations — one card per person (0153 T3)', () => {
  const MAIL = sampleMapping({
    id: 'm-mail',
    name: 'Anna — Gmail to Soverin',
    sourceType: 'gmail',
    targetType: 'soverin',
    domains: ['email'],
    lastSyncAt: new Date(Date.now() - 120_000).toISOString(),
  });
  const FILES = sampleMapping({
    id: 'm-files',
    name: 'Anna — Dropbox to Nextcloud',
    sourceType: 'dropbox',
    targetType: 'nextcloud',
    domains: ['file'],
  });
  const ANNA = person('p-anna', 'Anna', [
    { id: 'm-mail', status: 'active' },
    { id: 'm-files', status: 'active' },
  ]);

  it("shows the person's name, one stage (the least advanced), and where from and where to", async () => {
    listMock.mockResolvedValue([MAIL, FILES]);
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });

    renderMappings();

    const card = await screen.findByRole('region', { name: 'Anna' });
    expect(within(card).getByText('From Google and Dropbox to Soverin and Nextcloud')).toBeInTheDocument();
    // Mail is kept in step, Files is copying: the card says what holds them back.
    const heading = within(card).getByRole('heading', { name: 'Anna' }).parentElement!;
    expect(within(heading).getByText('Copying')).toBeInTheDocument();
    // A line per data type, each with its own stage.
    expect(within(card).getByText('Email')).toBeInTheDocument();
    expect(within(card).getByText('Files')).toBeInTheDocument();
    expect(within(card).getByText('Kept in step')).toBeInTheDocument();
    expect(within(card).getAllByText('Copying')).toHaveLength(2);
  });

  it('names a mail server in plain words on the card and its line, the protocol in brackets (the owner, 2026-10-18)', async () => {
    // Pieter's card read *From Microsoft 365 and IMAP to Nextcloud and JMAP*.
    const KPN = sampleMapping({
      id: 'm-kpn',
      name: 'Pieter — KPN',
      sourceType: 'imap',
      targetType: 'jmap',
      domains: ['email'],
      lastSyncAt: new Date(Date.now() - 120_000).toISOString(),
    });
    const OFFICE = sampleMapping({ id: 'm-office', name: 'Pieter — Office', sourceType: 'o365', targetType: 'nextcloud' });
    listMock.mockResolvedValue([OFFICE, KPN]);
    peopleMock.mockResolvedValue({
      people: [
        person('p-pieter', 'Pieter', [
          { id: 'm-office', status: 'active' },
          { id: 'm-kpn', status: 'active' },
        ]),
      ],
      unassigned: [],
    });

    renderMappings();

    const card = await screen.findByRole('region', { name: 'Pieter' });
    expect(
      within(card).getByText('From Microsoft 365 and Other mail provider (IMAP) to Nextcloud and Mail server (JMAP)'),
    ).toBeInTheDocument();
    expect(within(card).getAllByText('Other mail provider (IMAP)').length).toBeGreaterThan(0);
    expect(within(card).queryByText('IMAP')).toBeNull();
    expect(within(card).queryByText('JMAP')).toBeNull();
  });

  it('counts what needs the person and leads to it, and the top line counts people', async () => {
    listMock.mockResolvedValue([MAIL, FILES]);
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
    attentionMock.mockResolvedValue({
      mappings: [quiet('m-mail', { failuresWaiting: 2 }), quiet('m-files', { failuresWaiting: 1 })],
    });

    renderMappings();

    const count = await screen.findByRole('link', { name: 'Needs you: 3 →' });
    // To the person's own page, where their steps are (0153 T5).
    expect(count).toHaveAttribute('href', '/people/p-anna#before-you-switch');
    expect(screen.getByRole('link', { name: 'Anna' })).toHaveAttribute('href', '/people/p-anna');
    expect(screen.getByText(/1 person/)).toBeInTheDocument();
    expect(screen.getByText(/1 needs you/)).toBeInTheDocument();
  });

  it("counts a grace period nobody chose, and not the organisation's decisions, which are nobody's card", async () => {
    listMock.mockResolvedValue([MAIL, FILES]);
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
    attentionMock.mockResolvedValue({
      mappings: [
        quiet('m-mail', { pendingDecisions: 4, graceEnded: ['email'] }),
        quiet('m-files', { failuresWaiting: 1, readyForCutover: true }),
      ],
    });

    renderMappings();

    expect(await screen.findByRole('link', { name: 'Needs you: 2 →' })).toBeInTheDocument();
  });

  it('counts a migration that failed until somebody acts as one, and leads to where it stands (2026-12-23)', async () => {
    // The steps before switching say nothing of it: the migration's own line does.
    listMock.mockResolvedValue([MAIL, FILES]);
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
    attentionMock.mockResolvedValue({
      mappings: [quiet('m-mail', { failing: ['email', 'calendar'] }), quiet('m-files', { failuresWaiting: 1 })],
    });

    renderMappings();

    const count = await screen.findByRole('link', { name: 'Needs you: 2 →' });
    expect(count).toHaveAttribute('href', '/people/p-anna#migrations');
  });

  // Workplan 0189 T18, small finding d: a tidied mailbox is nobody's work.
  it.each([
    ['en', 'Anna', '3 deleted or moved items can wait →', /needs? you/i],
    ['nl', 'Anna', '3 verwijderde of verplaatste items kunnen wachten →', /wacht(en)? op u/i],
  ] as const)('says what stops nothing in quiet words, with no count and the way to it (%s)', async (locale, name, said, count) => {
    window.localStorage.setItem('ownpace.locale', locale);
    onTestFinished(() => window.localStorage.removeItem('ownpace.locale'));
    listMock.mockResolvedValue([MAIL, FILES]);
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
    attentionMock.mockResolvedValue({
      mappings: [quiet('m-mail', { deletionsWaiting: 2 }), quiet('m-files', { movesWaiting: 1 })],
    });

    renderMappings();

    const card = await screen.findByRole('region', { name });
    const link = await within(card).findByRole('link', { name: said });
    expect(link).toHaveAttribute('href', '/people/p-anna#before-you-switch');
    expect(link.className).not.toMatch(/amber|red|blue/);
    // Neither on the card nor in the line that counts people.
    expect(screen.queryByText(count)).not.toBeInTheDocument();
  });

  it('says both where both wait, the number apart from what can wait', async () => {
    listMock.mockResolvedValue([MAIL, FILES]);
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
    attentionMock.mockResolvedValue({
      mappings: [quiet('m-mail', { failing: ['email'] }), quiet('m-files', { movesWaiting: 1 })],
    });

    renderMappings();

    expect(await screen.findByRole('link', { name: 'Needs you: 1 →' })).toHaveAttribute('href', '/people/p-anna#migrations');
    // The steps say the moves, so this one leads there though a migration stopped.
    expect(screen.getByRole('link', { name: '1 deleted or moved item can wait →' })).toHaveAttribute(
      'href',
      '/people/p-anna#before-you-switch',
    );
  });

  it('says it could not count, never zero, when what needs the person cannot be read', async () => {
    listMock.mockResolvedValue([MAIL, FILES]);
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
    attentionMock.mockRejectedValue(axios500('Something went wrong. Reference 11112222.'));

    renderMappings();

    expect(await screen.findByText('Could not count what needs you.')).toBeInTheDocument();
    expect(screen.queryByText(/Needs you:/)).not.toBeInTheDocument();
  });

  it('offers Add a migration for the person, which Start a migration adds to them', async () => {
    listMock.mockResolvedValue([MAIL]);
    peopleMock.mockResolvedValue({ people: [person('p-anna', 'Anna', [{ id: 'm-mail', status: 'active' }])], unassigned: [] });

    renderMappings();

    const add = await screen.findByRole('link', { name: 'Add a migration' });
    expect(add).toHaveAttribute('href', '/start?person=p-anna');
  });

  it('says what a person with no migrations has: nothing yet', async () => {
    listMock.mockResolvedValue([]);
    peopleMock.mockResolvedValue({ people: [person('p-bram', 'Bram', [])], unassigned: [] });

    renderMappings();

    const card = await screen.findByRole('region', { name: 'Bram' });
    expect(within(card).getByText('Nothing for this person yet.')).toBeInTheDocument();
    expect(screen.queryByText('No migrations yet')).not.toBeInTheDocument();
  });

  it("names the appliance's one person, and offers no person to add or create", async () => {
    listMock.mockResolvedValue([MAIL]);
    peopleMock.mockResolvedValue({
      people: [person('implicit', null, [{ id: 'm-mail', status: 'active' }], true)],
      unassigned: [],
    });

    renderMappings();

    expect(await screen.findByRole('region', { name: 'Your migrations' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add a migration' })).not.toBeInTheDocument();
    expect(screen.queryByText('Add a person')).not.toBeInTheDocument();
  });

  it('shows stages in words, never the raw lifecycle', async () => {
    listMock.mockResolvedValue([
      sampleMapping({ id: 'a', status: 'active', name: 'A' }),
      sampleMapping({ id: 'b', status: 'paused', name: 'B' }),
      sampleMapping({ id: 'c', status: 'cutover', name: 'C' }),
      sampleMapping({ id: 'd', status: 'done', name: 'D' }),
    ]);

    renderMappings();

    expect(await screen.findByText('Copying')).toBeInTheDocument();
    expect(screen.getByText('Not started')).toBeInTheDocument();
    expect(screen.getByText('Switching')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.queryByText('active')).not.toBeInTheDocument();
  });
});

describe('Migrations — a migration with nobody, and a new person (ADR-0050 rule 2)', () => {
  it('lists it under Not with a person yet, chooses nobody, and adds it to the person chosen', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm2', name: 'Old one' })]);
    peopleMock.mockResolvedValue({
      people: [person('p-anna', 'Anna', [])],
      unassigned: [{ id: 'm2', status: 'active' }],
    });
    addMock.mockResolvedValue(person('p-anna', 'Anna', [{ id: 'm2', status: 'active' }]));

    renderMappings();

    const section = await screen.findByRole('region', { name: 'Not with a person yet' });
    expect(within(section).getByText('Old one')).toBeInTheDocument();
    // The first person in the list is not chosen for anybody (ADR-0050, amended 2026-11-19).
    expect(within(section).getByLabelText('Add to')).toHaveValue('');
    expect(within(section).getByRole('button', { name: 'Add' })).toBeDisabled();
    fireEvent.change(within(section).getByLabelText('Add to'), { target: { value: 'p-anna' } });
    fireEvent.click(within(section).getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(addMock).toHaveBeenCalledWith('p-anna', 'm2'));
  });

  it("renders the server's refusal when adding fails, and keeps the migration where it was", async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm2', name: 'Old one' })]);
    peopleMock.mockResolvedValue({ people: [person('p-anna', 'Anna', [])], unassigned: [{ id: 'm2', status: 'active' }] });
    addMock.mockRejectedValue(
      axiosError(409, {
        error: 'with_another_person',
        message: 'This migration is already somebody else’s. A migration belongs to one person at most.',
      }),
    );

    renderMappings();

    fireEvent.change(await screen.findByLabelText('Add to'), { target: { value: 'p-anna' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('The migration was not added.')).toBeInTheDocument();
    expect(screen.getByText(/belongs to one person at most/)).toBeInTheDocument();
    expect(screen.getByText('Old one')).toBeInTheDocument();
  });

  it('adds a person with a name, and no address when none is typed', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm2', name: 'Old one' })]);
    createPersonMock.mockResolvedValue(person('p-bram', 'Bram', []));

    renderMappings();

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Bram' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add person' }));

    await waitFor(() => expect(createPersonMock).toHaveBeenCalledWith({ displayName: 'Bram', email: null }));
  });

  // Five buttons went pale and gave no reason (workplan 0189 T7, small finding
  // g). Each says why under it, tied to it, until the reason is gone.
  it('says under a pale Add person that a name comes first, and stops once one is typed', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm2', name: 'Old one' })]);
    renderMappings();
    const name = await screen.findByLabelText('Name');
    const add = screen.getByRole('button', { name: 'Add person' });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription('Type a name first.');
    fireEvent.change(name, { target: { value: 'Bram' } });
    expect(add).toBeEnabled();
    expect(add).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText('Type a name first.')).toBeNull();
  });

  it("renders the server's refusal when a person cannot be added", async () => {
    listMock.mockResolvedValue([]);
    peopleMock.mockResolvedValue({ people: [person('p-anna', 'Anna', [])], unassigned: [] });
    createPersonMock.mockRejectedValue(
      axiosError(400, { error: 'invalid_body', message: 'That is not an email address.' }),
    );

    renderMappings();

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Bram' } });
    fireEvent.change(screen.getByLabelText('Email address, for their link (optional)'), {
      target: { value: 'bram@example.org' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add person' }));

    expect(await screen.findByText('The person was not added.')).toBeInTheDocument();
    expect(screen.getByText('That is not an email address.')).toBeInTheDocument();
  });
});

describe('Migrations — the person you are (ADR-0050, amended 2026-11-19)', () => {
  const you = (p: Person): Person => ({ ...p, you: true });

  it('offers a migration with nobody to the member’s own person, chosen already: one press adds it', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm2', name: 'Old one' })]);
    peopleMock.mockResolvedValue({
      people: [person('p-bram', 'Bram', []), you(person('p-anna', 'Anna', []))],
      unassigned: [{ id: 'm2', status: 'active' }],
    });
    addMock.mockResolvedValue(you(person('p-anna', 'Anna', [{ id: 'm2', status: 'active' }])));

    renderMappings();

    const section = await screen.findByRole('region', { name: 'Not with a person yet' });
    expect(within(section).getByLabelText('Add to')).toHaveValue('p-anna');
    fireEvent.click(within(section).getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(addMock).toHaveBeenCalledWith('p-anna', 'm2'));
  });

  it('adds a person as Myself: the server is asked to link the signed-in member, and sent no account', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm2', name: 'Old one' })]);
    createPersonMock.mockResolvedValue(you(person('p-anna', 'Anna', [])));

    renderMappings();

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Anna' } });
    expect(screen.getByRole('radio', { name: 'Someone else' })).toBeChecked();
    expect(screen.queryByText('When you start a migration, this person is then chosen first.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Myself' }));
    expect(screen.getByText('When you start a migration, this person is then chosen first.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add person' }));

    await waitFor(() => expect(createPersonMock).toHaveBeenCalledWith({ displayName: 'Anna', email: null, myself: true }));
    // The form is ready for the next one, who is somebody else again.
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Someone else' })).toBeChecked());
  });

  it('asks it in Dutch too', async () => {
    globalThis.localStorage.setItem('ownpace.locale', 'nl');
    try {
      listMock.mockResolvedValue([sampleMapping({ id: 'm2', name: 'Old one' })]);
      render(
        <LocaleProvider>
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter initialEntries={['/mappings']}>
              <Mappings />
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );

      expect(await screen.findByRole('group', { name: 'Wie is dit?' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Ikzelf' })).not.toBeChecked();
      expect(screen.getByRole('radio', { name: 'Iemand anders' })).toBeChecked();
      fireEvent.click(screen.getByRole('radio', { name: 'Ikzelf' }));
      expect(screen.getByText('Als u een migratie start, is deze persoon dan al gekozen.')).toBeInTheDocument();
    } finally {
      globalThis.localStorage.removeItem('ownpace.locale');
    }
  });
});

describe('Migrations — every migration keeps its controls', () => {
  it("renders the server's refusal of a sync under the migration (0033 T3)", async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'c1', status: 'cutover', name: 'Cutting over' })]);
    syncMock.mockRejectedValue(
      axiosError(409, {
        error: 'Conflict',
        message: 'Mapping is in cutover — the final sync is managed by the cutover task.',
      }),
    );

    renderMappings();

    fireEvent.click(await screen.findByTitle('Sync now'));

    expect(await screen.findByText(/Mapping is in cutover — the final sync/)).toBeInTheDocument();
    expect(screen.getByText('The sync request did not complete.')).toBeInTheDocument();
    expect(screen.queryByText('Request failed with status code 409')).not.toBeInTheDocument();
  });

  it("says Free's pace in the reader's words and clock when it holds a sync back (0157 T2)", async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'f1', status: 'active', name: 'On Free' })]);
    syncMock.mockRejectedValue(
      axiosError(409, {
        error: 'free_pace',
        message: "On Free a migration runs one pass a day, and this one's next pass starts at 2026-10-06T07:12:00.000Z.",
        nextPassAt: '2026-10-06T07:12:00.000Z',
      }),
    );

    renderMappings();

    fireEvent.click(await screen.findByTitle('Sync now'));

    const when = formatDateTime('2026-10-06T07:12:00.000Z', 'en');
    expect(
      await screen.findByText(
        `On Free a migration runs one pass a day. Its next pass starts at ${when}. A higher plan looks for changes as often as every 15 minutes.`,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/2026-10-06T07:12:00\.000Z/)).not.toBeInTheDocument();
  });

  it('offers no Sync now on a finished migration: nothing of it runs, so the press did nothing', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'd1', status: 'done', name: 'Finished one' })]);

    renderMappings();

    expect(await screen.findByRole('link', { name: 'Details →' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sync now' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('says each control’s word beside its icon, so a phone shows it too, not only a title', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', status: 'active', name: 'Inbox' })]);

    renderMappings();

    // The visible word is the name: no aria-label says something else.
    for (const word of ['Sync now', 'Pause', 'Delete']) {
      const button = await screen.findByRole('button', { name: word });
      expect(button).toHaveTextContent(word);
      expect(button).not.toHaveAttribute('aria-label');
    }
    // The two ▶ that did different things are one word and one colour now.
    expect(screen.getByRole('button', { name: 'Sync now' }).className).toContain('text-blue-700');
  });

  it('leads a draft to Review and start, and offers no sync that would be refused (0037 T2)', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'p1', status: 'paused', name: 'Paused one' })]);

    renderMappings();

    const link = await screen.findByRole('link', { name: 'Review and start' });
    expect(link).toHaveAttribute('href', '/mappings/p1/confirm');
    expect(screen.queryByTitle('Sync now')).not.toBeInTheDocument();
    expect(syncMock).not.toHaveBeenCalled();
  });

  it('opens the migration from anywhere on it, and a control never doubles as the way in (2026-08-11)', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', status: 'active', name: 'Inbox' })]);
    pauseMock.mockResolvedValue(undefined as never);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/mappings']}>
          <Routes>
            <Route path="/mappings" element={<Mappings />} />
            <Route path="/mappings/:id" element={<p>the migration page</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByTitle('Pause'));
    await waitFor(() => expect(pauseMock).toHaveBeenCalledWith('m1'));
    expect(screen.queryByText('the migration page')).not.toBeInTheDocument();

    // Its stage: inside the migration, outside every button and link, where
    // the owner clicked a row and nothing happened.
    fireEvent.click(screen.getByText('Copying'));
    expect(await screen.findByText('the migration page')).toBeInTheDocument();
  });

  /**
   * A LINK IN ITS LINES GOES ITS OWN WAY. The whole card opens the migration, so
   * a link inside it opened its page and then the migration's over it: *how to
   * make one*, of an export, led to the migration, and so would the way on
   * from one that stopped unconfirmed (0189 T21).
   */
  it.each([
    ['how an export is made', { sourceType: 'archive', status: 'paused' }, 'how to make one →', 'the guide'],
    ['the way on from one that stopped', { status: 'paused', stoppedUnconfirmed: '2028-03-01' }, 'Review and start', 'the review page'],
  ] as const)('leads from a link in its lines to where that link goes: %s', async (_what, over, name, there) => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', name: 'Inbox', ...over })]);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/mappings']}>
          <Routes>
            <Route path="/mappings" element={<Mappings />} />
            <Route path="/mappings/:id" element={<p>the migration page</p>} />
            <Route path="/mappings/:id/confirm" element={<p>the review page</p>} />
            <Route path="/docs/:guide" element={<p>the guide</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const links = await screen.findAllByRole('link', { name });
    fireEvent.click(links[links.length - 1]!);
    expect(await screen.findByText(/^the (migration page|review page|guide)$/)).toHaveTextContent(there);
  });

  it('opens a migration by a link that says Details, as the person page does, not a bare pencil', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', name: 'Inbox' })]);
    renderMappings();

    const open = await screen.findByRole('link', { name: 'Details →' });
    expect(open).toHaveAttribute('href', '/mappings/m1');
  });

  it('keeps the actions reachable on a phone: they wrap, and nothing clips them (0073)', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', name: 'Inbox' })]);
    renderMappings();

    let el: HTMLElement | null = (await screen.findByTitle('Delete')).parentElement;
    expect(el!.className, 'the actions do not wrap onto a line of their own').toContain('flex-wrap');
    for (; el; el = el.parentElement) {
      expect(el.className ?? '', 'an ancestor clips the actions off-screen').not.toContain('overflow-hidden');
    }
  });

  it('pauses, and marks the migration’s own cached page for re-reading (2026-09-17)', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', status: 'active', name: 'Inbox' })]);
    pauseMock.mockResolvedValue(undefined as never);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(['mapping', 'm1'], { id: 'm1', status: 'active' });

    renderMappings('/mappings', queryClient);
    fireEvent.click(await screen.findByTitle('Pause'));

    await waitFor(() => expect(pauseMock).toHaveBeenCalledWith('m1'));
    await waitFor(() => expect(queryClient.getQueryState(['mapping', 'm1'])?.isInvalidated).toBe(true));
  });
});

describe('Migrations — Delete takes two presses, and says what it does (0037 T5)', () => {
  it('arms on the first press and deletes on the second — no name to type', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', name: 'Inbox' })]);
    deleteMock.mockResolvedValue(undefined);

    renderMappings();

    fireEvent.click(await screen.findByTitle('Delete'));
    expect(deleteMock).not.toHaveBeenCalled();
    expect(screen.getByText(/settings and record/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing in the old account or the new account is touched/)).toBeInTheDocument();
    expect(screen.queryByText(/Type the migration name/)).not.toBeInTheDocument();

    const confirmButton = screen.getByRole('button', { name: 'Delete migration' });
    expect(confirmButton).toBeEnabled();
    fireEvent.click(confirmButton);

    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith('m1'));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Delete migration' })).not.toBeInTheDocument(),
    );
  });

  it('says what setting the same migration up again does, and what pausing keeps (2026-09-23)', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', name: 'Inbox' })]);
    renderMappings();

    fireEvent.click(await screen.findByTitle('Delete'));

    expect(screen.getByText(/copies only what is new/)).toBeInTheDocument();
    expect(screen.getByText(/no longer updated when it changes in the old account/)).toBeInTheDocument();
    expect(screen.getByText(/deleted or moved in the new account comes back/)).toBeInTheDocument();
    expect(screen.getByText(/pause the migration instead/)).toBeInTheDocument();
  });

  it('a name no placeholder could show still deletes — the owner’s own wall', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', name: 'Inbox ' })]);
    deleteMock.mockResolvedValue(undefined);

    renderMappings();
    fireEvent.click(await screen.findByTitle('Delete'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete migration' }));

    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith('m1'));
  });

  it('the first press can be taken back without deleting anything', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', name: 'Inbox' })]);
    renderMappings();

    fireEvent.click(await screen.findByTitle('Delete'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('button', { name: 'Delete migration' })).not.toBeInTheDocument();
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('a refused delete renders the server words and keeps the migration', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', name: 'Inbox' })]);
    deleteMock.mockRejectedValue(
      axiosError(500, {
        error: 'delete_failed',
        message:
          'Something went wrong deleting this migration — this is a fault on our side, not ' +
          'something your input caused. Reference 1a2b3c4d: mention it when you contact us.',
      }),
    );

    renderMappings();

    fireEvent.click(await screen.findByTitle('Delete'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete migration' }));

    expect(await screen.findByText('The migration was not deleted.')).toBeInTheDocument();
    // A fault of ours, in our words, with its reference.
    expect(screen.getByText(/Something went wrong on our side.*Reference 1a2b3c4d/)).toBeInTheDocument();
    expect(screen.getByText('Inbox')).toBeInTheDocument();
  });
});

/**
 * `?status=` — where the dashboard's counts land (workplan 0074). A URL, so it
 * survives a refresh; VISIBLE, because a list quietly showing a subset is how
 * somebody comes to report a missing migration.
 */
describe('Migrations — filtering by lifecycle state (0074)', () => {
  const three = () => [
    sampleMapping({ id: 'a', status: 'active', name: 'Active one' }),
    sampleMapping({ id: 'b', status: 'paused', name: 'Paused one' }),
    sampleMapping({ id: 'c', status: 'done', name: 'Finished one' }),
  ];

  it('shows every migration when nothing is filtered', async () => {
    listMock.mockResolvedValue(three());
    renderMappings();

    expect(await screen.findByText('Active one')).toBeInTheDocument();
    expect(screen.getByText('Paused one')).toBeInTheDocument();
    expect(screen.getByText('Finished one')).toBeInTheDocument();
  });

  it('shows only the asked-for state, and SAYS that it is filtering', async () => {
    listMock.mockResolvedValue(three());
    renderMappings('/mappings?status=paused');

    expect(await screen.findByText('Paused one')).toBeInTheDocument();
    expect(screen.queryByText('Active one')).toBeNull();
    expect(screen.queryByText('Finished one')).toBeNull();
    expect(screen.getByText(/Showing only:/)).toBeInTheDocument();
  });

  it('filters inside a card, and hides a card with nothing left', async () => {
    listMock.mockResolvedValue(three());
    peopleMock.mockResolvedValue({
      people: [
        person('p-anna', 'Anna', [{ id: 'a', status: 'active' }, { id: 'b', status: 'paused' }]),
        person('p-bram', 'Bram', [{ id: 'c', status: 'done' }]),
      ],
      unassigned: [],
    });
    renderMappings('/mappings?status=paused');

    const card = await screen.findByRole('region', { name: 'Anna' });
    expect(within(card).getByText('Paused one')).toBeInTheDocument();
    expect(within(card).queryByText('Active one')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Bram' })).toBeNull();
  });

  it('can be cleared back to the whole list', async () => {
    listMock.mockResolvedValue(three());
    renderMappings('/mappings?status=paused');

    fireEvent.click(await screen.findByText('Show all migrations'));

    expect(await screen.findByText('Active one')).toBeInTheDocument();
    expect(screen.queryByText(/Showing only:/)).toBeNull();
  });

  it('filters to NOTHING for a status nothing has, rather than showing everything', async () => {
    listMock.mockResolvedValue(three());
    renderMappings('/mappings?status=cutover');

    expect(await screen.findByText(/Showing only:/)).toBeInTheDocument();
    expect(screen.queryByText('Active one')).toBeNull();
    expect(screen.queryByText('Paused one')).toBeNull();
  });
});

/**
 * EACH LINE'S OWN STAGE, AND THE SENTENCE UNDER IT (workplan 0154 T1 (b) to
 * (d)), from the progress read. Without it the lines say what the list
 * carries, which the cases above hold.
 */
describe('Migrations — a line per data type says where it is (0154 T1 (b))', () => {
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  const MAIL = sampleMapping({
    id: 'm-mail',
    name: 'Anna — Google to Soverin',
    sourceType: 'google',
    targetType: 'soverin',
    domains: ['email', 'calendar'],
    lastSyncAt: ago(120_000),
  });
  const ANNA = person('p-anna', 'Anna', [{ id: 'm-mail', status: 'active' }]);
  const line = (over: Record<string, unknown>) => ({
    domain: 'email' as const,
    state: 'completed' as const,
    phase: 'active',
    itemsSynced: 18_234,
    itemsFound: 19_000,
    bytesTransferred: 3_000_000,
    lastSyncedAt: ago(120_000),
    ...over,
  });

  beforeEach(() => {
    listMock.mockResolvedValue([MAIL]);
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
    attentionMock.mockResolvedValue({ mappings: [quiet('m-mail')] });
  });

  const lineOf = async (domain: string) => {
    const card = await screen.findByRole('region', { name: 'Anna' });
    await waitFor(() => expect(card.querySelector(`[data-domain="${domain}"][data-stage]`)).not.toBeNull());
    return card.querySelector(`[data-domain="${domain}"]`) as HTMLElement;
  };

  it("gives each data type its own stage and how far it is, and the person the least advanced", async () => {
    progressMock.mockResolvedValue({
      mappings: [
        {
          mappingId: 'm-mail',
          domains: [line({}), line({ domain: 'calendar', state: 'in_progress', itemsSynced: 1_204, itemsFound: 2_000, lastSyncedAt: undefined })],
          check: { state: 'not_run' },
        },
      ],
    });

    renderMappings();

    const email = await lineOf('email');
    expect(within(email).getByText('Kept in step')).toBeInTheDocument();
    expect(within(email).getByText('18,234 of ~19,000 · last pass 2 minutes ago')).toBeInTheDocument();
    const calendar = await lineOf('calendar');
    expect(within(calendar).getByText('Copying')).toBeInTheDocument();
    expect(within(calendar).getByText('1,204 of ~2,000')).toBeInTheDocument();
    const card = screen.getByRole('region', { name: 'Anna' });
    const heading = within(card).getByRole('heading', { name: 'Anna' }).parentElement!;
    await waitFor(() => expect(within(heading).getByText('Copying')).toBeInTheDocument());
  });

  it('says Ready to switch, and when the check passed, once nothing blocks Finish', async () => {
    progressMock.mockResolvedValue({
      mappings: [{ mappingId: 'm-mail', domains: [line({}), line({ domain: 'calendar' })], check: { state: 'passed', at: ago(86_400_000) } }],
    });

    renderMappings();

    const email = await lineOf('email');
    await waitFor(() => expect(within(email).getByText('Ready to switch')).toBeInTheDocument());
    expect(within(email).getByText('The check passed yesterday')).toBeInTheDocument();
  });

  /** The owner's D8 (workplan 0170). Until 2026-12-23 the list said Ready to switch, and every door refused. */
  it('stays Kept in step for a migration of only the last 90 days, whatever its check said', async () => {
    progressMock.mockResolvedValue({
      mappings: [
        {
          mappingId: 'm-mail',
          domains: [line({}), line({ domain: 'calendar' })],
          check: { state: 'passed', at: ago(86_400_000) },
          recentOnly: true,
        },
      ],
    });

    renderMappings();

    const email = await lineOf('email');
    expect(within(email).getByText('Kept in step')).toBeInTheDocument();
    expect(screen.queryByText('Ready to switch')).not.toBeInTheDocument();
  });

  it('stays Kept in step while failures block Finish, or could not be counted', async () => {
    progressMock.mockResolvedValue({
      mappings: [{ mappingId: 'm-mail', domains: [line({}), line({ domain: 'calendar' })], check: { state: 'passed', at: ago(86_400_000) } }],
    });
    attentionMock.mockResolvedValue({ mappings: [quiet('m-mail', { failuresWaiting: 2 })] });

    renderMappings();

    const email = await lineOf('email');
    expect(within(email).getByText('Kept in step')).toBeInTheDocument();
    expect(within(email).queryByText(/The check passed/)).not.toBeInTheDocument();
  });

  it('says a stopped data type is paused, and the person with it', async () => {
    progressMock.mockResolvedValue({
      mappings: [{ mappingId: 'm-mail', domains: [line({}), line({ domain: 'calendar', stopped: true })], check: { state: 'not_run' } }],
    });

    renderMappings();

    const calendar = await lineOf('calendar');
    expect(within(calendar).getByText('Paused')).toBeInTheDocument();
    const card = screen.getByRole('region', { name: 'Anna' });
    const heading = within(card).getByRole('heading', { name: 'Anna' }).parentElement!;
    await waitFor(() => expect(within(heading).getByText('Paused')).toBeInTheDocument());
  });

  it('keeps what the list carries where the progress read failed, and claims nothing more', async () => {
    renderMappings();

    const card = await screen.findByRole('region', { name: 'Anna' });
    await waitFor(() => expect(within(card).getAllByText('Last pass 2 minutes ago')).toHaveLength(2));
    expect(within(card).queryByText(/of ~/)).not.toBeInTheDocument();
    expect(within(card).queryByText('Ready to switch')).not.toBeInTheDocument();
  });

  /** After Start the page said nothing (workplan 0189 T3, F12). */
  it('says once that a migration started, where a start landed here, and nothing on any other visit', async () => {
    const drawAt = (state: unknown) =>
      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter initialEntries={[{ pathname: '/mappings', state }]}>
            <Mappings />
          </MemoryRouter>
        </QueryClientProvider>,
      );

    const { unmount } = drawAt({ started: true });
    await screen.findByRole('region', { name: 'Anna' });
    expect(document.querySelector('[data-just-started]')!.textContent).toBe(
      'Started. Copying begins by itself, usually within a few minutes. This page keeps itself up to date.',
    );
    unmount();

    drawAt(null);
    await screen.findByRole('region', { name: 'Anna' });
    expect(document.querySelector('[data-just-started]')).toBeNull();
  });

  /**
   * A SIGN-IN THAT ENDED (workplan 0189 T2, F15; the owner's Q2, 2026-12-27).
   * The card said *Anna · Failed · Needs you: 1 →* and under it *Email ·
   * Failed*, with no reason: Google ends a sign-in after about seven days while
   * its application is in Testing, so a tester read that about once a week.
   */
  describe('a sign-in that ended', () => {
    const ENDED = {
      mappings: [
        {
          mappingId: 'm-mail',
          domains: [line({ state: 'failed', lastErrorCategory: 'auth_expired' }), line({ domain: 'calendar' })],
          check: { state: 'not_run' as const },
        },
      ],
    };
    const GOOGLE = {
      id: 'c-google',
      role: 'source' as const,
      kind: 'gmail',
      displayName: 'anna@example.test',
      status: 'connected' as const,
      createdAt: '2026-12-01T08:00:00.000Z',
      usedByMigrations: 1,
      standingFailures: [
        { mappingId: 'm-mail', mappingName: MAIL.name, category: 'auth_expired' as const, domains: ['email' as const], asOf: ago(3_600_000), side: 'source' as const },
      ],
    };
    const drawn = () =>
      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter initialEntries={['/mappings']}>
            <Routes>
              <Route path="/mappings" element={<Mappings />} />
              <Route path="/mappings/:id" element={<p>the migration page</p>} />
              <Route path="/connections" element={<p>the accounts page</p>} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );

    it('says Needs you on the line and on the person, and never Failed', async () => {
      progressMock.mockResolvedValue(ENDED);
      accountsMock.mockResolvedValue([GOOGLE]);

      drawn();

      const email = await lineOf('email');
      await waitFor(() => expect(within(email).getByText('Needs you')).toBeInTheDocument());
      const card = screen.getByRole('region', { name: 'Anna' });
      const heading = within(card).getByRole('heading', { name: 'Anna' }).parentElement!;
      expect(within(heading).getByText('Needs you')).toBeInTheDocument();
      expect(within(card).queryByText('Failed')).not.toBeInTheDocument();
      // The other data type is as it was.
      expect(within(await lineOf('calendar')).getByText('Kept in step')).toBeInTheDocument();
    });

    it('says under the migration what happened, and its link goes to Accounts, not into the migration', async () => {
      progressMock.mockResolvedValue(ENDED);
      accountsMock.mockResolvedValue([GOOGLE]);

      drawn();

      const card = await screen.findByRole('region', { name: 'Anna' });
      await waitFor(() => expect(card.querySelector('[data-sign-in-ended]')).not.toBeNull());
      expect(card.querySelector('[data-sign-in-ended]')!.textContent).toBe(
        'Google ended the sign-in, so copying has stopped for now. Nothing is lost. Reconnect and it carries on where it was. Reconnect',
      );
      // The whole migration opens its page when pressed; the link goes its own way.
      fireEvent.click(within(card).getByRole('link', { name: 'Reconnect' }));
      expect(await screen.findByText('the accounts page')).toBeInTheDocument();
      expect(screen.queryByText('the migration page')).not.toBeInTheDocument();
    });

    it('says Failed for the person where another data type did fail', async () => {
      progressMock.mockResolvedValue({
        mappings: [
          {
            ...ENDED.mappings[0]!,
            domains: [
              line({ state: 'failed', lastErrorCategory: 'auth_expired' }),
              line({ domain: 'calendar', state: 'failed', lastErrorCategory: 'target_full' }),
            ],
          },
        ],
      });
      accountsMock.mockResolvedValue([GOOGLE]);

      drawn();

      const calendar = await lineOf('calendar');
      await waitFor(() => expect(within(calendar).getByText('Failed')).toBeInTheDocument());
      expect(within(await lineOf('email')).getByText('Needs you')).toBeInTheDocument();
      const card = screen.getByRole('region', { name: 'Anna' });
      const heading = within(card).getByRole('heading', { name: 'Anna' }).parentElement!;
      expect(within(heading).getByText('Failed')).toBeInTheDocument();
    });

    it('reads no accounts for a page where no sign-in ended', async () => {
      progressMock.mockResolvedValue({
        mappings: [{ mappingId: 'm-mail', domains: [line({}), line({ domain: 'calendar' })], check: { state: 'not_run' } }],
      });

      drawn();

      await lineOf('email');
      expect(accountsMock).not.toHaveBeenCalled();
    });
  });
});

/**
 * ON A PHONE, A MIGRATION DRAWS ITS TWO TILES ONCE, UNDER ITS NAME (the owner,
 * 2026-10-19, workplan 0159 round 2; `MigrationLines.tsx`'s header). Every
 * migration, whether it moves one data type or several: its pair right under
 * its name, before its actions and lines, below `sm` only; each line's own pair
 * from `sm` up only. jsdom applies no CSS, so this reads the classes. The pair
 * sits in the name's row, outside the actions that stop the click, so tapping
 * it opens the migration as the rest of it does.
 */
describe('Migrations — on a phone, a migration draws its two tiles once, under its name (2026-10-19)', () => {
  const MAIL = sampleMapping({ id: 'm-mail', name: 'Anna — Gmail to Soverin', sourceType: 'gmail', targetType: 'soverin', domains: ['email'] });
  const GOOGLE = sampleMapping({
    id: 'm-google',
    name: 'Anna — Google to Soverin',
    sourceType: 'google',
    targetType: 'soverin',
    domains: ['calendar', 'contact'],
  });
  const LOOSE = sampleMapping({ id: 'm-loose', name: 'Inbox', sourceType: 'o365', targetType: 'nextcloud', domains: ['email', 'file'] });
  /** Every pair of tiles in `root`: the arrow's parent. */
  const pairsIn = (root: ParentNode) =>
    [...root.querySelectorAll('span[aria-hidden="true"]')].filter((a) => a.textContent === '→').map((a) => a.parentElement!);
  const before = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) && !a.contains(b);

  it('draws one pair per migration under its name, before its actions and lines, and each line’s from sm up only', async () => {
    listMock.mockResolvedValue([MAIL, GOOGLE, LOOSE]);
    peopleMock.mockResolvedValue({
      people: [
        person('p-anna', 'Anna', [
          { id: 'm-mail', status: 'active' },
          { id: 'm-google', status: 'active' },
        ]),
      ],
      unassigned: [{ id: 'm-loose', status: 'active' }],
    });

    renderMappings();
    await screen.findByRole('region', { name: 'Anna' });

    for (const m of [MAIL, GOOGLE, LOOSE]) {
      const block = document.querySelector<HTMLElement>(`[data-migration="${m.id}"]`)!;
      const pairs = pairsIn(block);
      const once = pairs.filter((p) => p.classList.contains('sm:hidden'));
      const perLine = pairs.filter((p) => p.classList.contains('hidden') && p.classList.contains('sm:flex'));
      expect(once, `${m.name}: not one pair on a phone`).toHaveLength(1);
      expect(perLine, `${m.name}: a line draws its pair on a phone`).toHaveLength(m.domains.length);
      expect(pairs).toHaveLength(m.domains.length + 1);
      const [tiles] = once;
      // A row of its own in the name's wrapping row: under the name, above the actions.
      expect(tiles!.classList).toContain('w-full');
      const name = within(block).getByRole('link', { name: m.name });
      const actions = within(block).getByTitle('Delete').parentElement!;
      expect(before(name, tiles!), `${m.name}: the pair is above the name`).toBe(true);
      expect(before(tiles!, actions), `${m.name}: the pair is below the actions`).toBe(true);
      expect(before(tiles!, block.querySelector('[data-domain]')!), `${m.name}: the pair is below the lines`).toBe(true);
      // In the name's own row, not inside the actions, which stop the click.
      expect(tiles!.parentElement, `${m.name}: the pair is not in the name's row`).toBe(name.parentElement);
      expect(actions.contains(tiles!), `${m.name}: the pair is inside the actions`).toBe(false);
    }
  });

  it('opens the migration when its pair is tapped, as the rest of it does (2026-08-11)', async () => {
    listMock.mockResolvedValue([MAIL]);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/mappings']}>
          <Routes>
            <Route path="/mappings" element={<Mappings />} />
            <Route path="/mappings/:id" element={<p>the migration page</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByRole('link', { name: MAIL.name });
    const block = document.querySelector<HTMLElement>('[data-migration="m-mail"]')!;
    const [tiles] = pairsIn(block).filter((p) => p.classList.contains('sm:hidden'));
    fireEvent.click(tiles!);
    expect(await screen.findByText('the migration page')).toBeInTheDocument();
  });
});

describe('Migrations — a test migration carries a Test badge (workplan 0162 T1)', () => {
  it('beside its name, with its marker as the title, and none beside one that is not a test', async () => {
    const TEST = sampleMapping({ id: 'm-test', name: 'Anna — the test', testMarker: '[Ownpace-test]' });
    const REAL = sampleMapping({ id: 'm-real', name: 'Anna — the real one' });
    listMock.mockResolvedValue([TEST, REAL]);
    peopleMock.mockResolvedValue({
      people: [
        person('p-anna', 'Anna', [
          { id: 'm-test', status: 'active' },
          { id: 'm-real', status: 'active' },
        ]),
      ],
      unassigned: [],
    });
    renderMappings();
    await screen.findByRole('region', { name: 'Anna' });
    const badgeOf = (id: string) => document.querySelector(`[data-migration="${id}"] [data-test-badge]`);
    expect(badgeOf('m-test')).toHaveTextContent('Test');
    expect(badgeOf('m-test')).toHaveAttribute('title', '[Ownpace-test]');
    expect(badgeOf('m-real')).toBeNull();
  });
});

/**
 * A PRESS ON A MIGRATION SAYS WHAT IT DID, AND KEEPS THE KEYBOARD (workplan
 * 0189 T17, finding F35). *Sync now* went pale, lost the keyboard's focus, and
 * then said nothing at all: nobody could tell that anything was asked for.
 * *Pause* took both buttons away, and focus fell to the top of the page.
 *
 * A working button keeps focus. *Sync now* says that a pass was asked for, in
 * a line under the migration that was a status line from the press on. *Pause*
 * says that it is paused and what that means, in the sentence a paused card
 * already has, and that line takes focus where the buttons went. A refusal is
 * an alert.
 */
describe('Migrations: a press on a migration says what it did, and keeps the keyboard (0189 T17, F35)', () => {
  const ASKED = {
    en: 'Asked for. The next pass starts by itself as soon as there is room.',
    nl: 'Aangevraagd. De volgende ronde begint vanzelf zodra er plaats is.',
  };
  const PAUSED = {
    en: 'Paused. Nothing is copied until you start again. What was copied stays.',
    nl: 'Gepauzeerd. Er wordt niets gekopieerd tot u weer start. Wat al gekopieerd is, blijft staan.',
  };
  const ACTIVE = sampleMapping({ id: 'm1', status: 'active', name: 'Inbox' });

  it('Sync now keeps focus while it works, and then says that a pass was asked for', async () => {
    listMock.mockResolvedValue([ACTIVE]);
    let land: () => void = () => undefined;
    syncMock.mockReturnValue(new Promise<never>((resolve) => (land = () => resolve(undefined as never))));
    renderMappings();

    const sync = await screen.findByRole('button', { name: 'Sync now' });
    expect(screen.queryByRole('status'), 'a migration is a status line before anybody pressed').toBeNull();
    sync.focus();
    fireEvent.click(sync);
    await waitFor(() => expect(sync).toHaveAttribute('aria-disabled', 'true'));
    // Not `disabled`: a browser takes focus from a button that is.
    expect(sync).toBeEnabled();
    expect(sync).toHaveFocus();
    // The line that will say it is there already, empty.
    const line = screen.getByRole('status');
    expect(line).toBeEmptyDOMElement();
    // A second press while the first is on its way asks nothing.
    fireEvent.click(sync);
    expect(syncMock).toHaveBeenCalledTimes(1);

    await act(async () => land());
    await waitFor(() => expect(line).toHaveTextContent(ASKED.en));
    // The button is still there, ready again, with the keyboard still on it.
    const again = screen.getByRole('button', { name: 'Sync now' });
    await waitFor(() => expect(again).not.toHaveAttribute('aria-disabled'));
    expect(again).toHaveFocus();
  });

  it('Pause says that it is paused and what that means, and the line takes focus where the buttons went', async () => {
    // From the press on, the list reads a paused migration.
    listMock.mockResolvedValue([ACTIVE]);
    pauseMock.mockImplementation(async () => {
      listMock.mockResolvedValue([{ ...ACTIVE, status: 'paused' }]);
      return undefined as never;
    });
    renderMappings();

    const pause = await screen.findByRole('button', { name: 'Pause' });
    pause.focus();
    fireEvent.click(pause);

    const line = await screen.findByText(PAUSED.en);
    expect(line).toHaveAttribute('role', 'status');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull());
    await waitFor(() => expect(line).toHaveFocus());
    // What it offers now is one Shift+Tab away, and was not pressed for anybody.
    expect(screen.getByRole('link', { name: 'Review and start' })).toBeInTheDocument();
  });

  it('takes no focus from somebody who went on before the pause landed', async () => {
    listMock.mockResolvedValue([ACTIVE]);
    let land: () => void = () => undefined;
    pauseMock.mockReturnValue(
      new Promise<never>((resolve) => {
        land = () => {
          listMock.mockResolvedValue([{ ...ACTIVE, status: 'paused' }]);
          resolve(undefined as never);
        };
      }),
    );
    renderMappings();

    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }));
    const elsewhere = screen.getByRole('link', { name: 'Details →' });
    elsewhere.focus();
    await act(async () => land());
    await screen.findByText(PAUSED.en);
    expect(elsewhere).toHaveFocus();
  });

  it('a refusal is an alert, and the button keeps the keyboard', async () => {
    listMock.mockResolvedValue([ACTIVE]);
    syncMock.mockRejectedValue(axiosError(409, { error: 'Conflict', message: 'A pass is already running for this migration.' }));
    renderMappings();

    const sync = await screen.findByRole('button', { name: 'Sync now' });
    sync.focus();
    fireEvent.click(sync);
    const refusal = await screen.findByRole('alert');
    expect(refusal).toHaveTextContent('A pass is already running for this migration.');
    expect(screen.getByRole('button', { name: 'Sync now' })).toHaveFocus();
    // And the status line says nothing: nothing was asked for.
    expect(screen.queryByText(ASKED.en)).toBeNull();
  });

  it('says both in Dutch', async () => {
    globalThis.localStorage.setItem('ownpace.locale', 'nl');
    try {
      listMock.mockResolvedValue([ACTIVE]);
      syncMock.mockResolvedValue(undefined as never);
      pauseMock.mockImplementation(async () => {
        listMock.mockResolvedValue([{ ...ACTIVE, status: 'paused' }]);
        return undefined as never;
      });
      const { LocaleProvider } = await import('../i18n/index.tsx');
      render(
        <LocaleProvider>
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter initialEntries={['/mappings']}>
              <Routes>
                <Route path="/mappings" element={<Mappings />} />
              </Routes>
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );
      fireEvent.click(await screen.findByRole('button', { name: 'Synchroniseer nu' }));
      expect(await screen.findByText(ASKED.nl)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Pauzeren' }));
      expect(await screen.findByText(PAUSED.nl)).toBeInTheDocument();
    } finally {
      globalThis.localStorage.removeItem('ownpace.locale');
    }
  });
});

describe('Migrations, nothing left to do in one (terms §8; 0189 T21)', () => {
  it('says so in one line, with a link to its own page, and counts nothing more', async () => {
    listMock.mockResolvedValue([sampleMapping({ id: 'm1', name: 'Inbox' }), sampleMapping({ id: 'm2', name: 'Files' })]);
    attentionMock.mockResolvedValue({
      mappings: [quiet('m1', { keepOrFinish: { why: 'paused', since: '2026-11-28T12:00:00Z' } }), quiet('m2')],
    });
    renderMappings();
    const link = await screen.findByRole('link', { name: 'Inbox: keep it, or finish it?' });
    expect(link).toHaveAttribute('href', '/mappings/m1');
    expect(link.closest('p')).toHaveTextContent(
      'Paused since November 28, 2026. Nothing is copied, and the migration keeps its place. Keep it, or finish it?',
    );
    expect(screen.queryByRole('link', { name: 'Files: keep it, or finish it?' })).toBeNull();
    expect(screen.queryByText(/Needs you:/)).toBeNull();
  });
});
