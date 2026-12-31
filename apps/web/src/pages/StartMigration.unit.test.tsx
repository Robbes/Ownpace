// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * START A MIGRATION (workplan 0153 T4, T7): who it is for, which accounts are
 * left, what moves, connecting them, and where each thing goes. Each screen
 * starts with focus on its heading, a Next that cannot be pressed says why
 * under it, a tile or a data type that has not met a real account says so,
 * and a limit is blamed on the side that has it. The account you already have
 * is the default; a new one shows only what a person must type, and is kept
 * only once its check passes.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, RouterProvider, Routes, createMemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, AxiosHeaders } from 'axios';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  DISCOVERY_DOMAINS,
  SCOPE_MANIFEST,
  addressKey,
  checkAddressChange,
  lifecycleCounts,
  sourceFaceIsExperimental,
  type Person,
} from '@openmig/shared';
import StartMigration, { CheckStep, ConnectStep, ToStep, WhoStep, type Accounts } from './StartMigration.tsx';
import { withoutSecrets } from './start-kept.ts';
import { connectableTypes, credentialFieldsFor } from '@openmig/shared';
import type { PlannedMigration } from '../services/start-plan.ts';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { personLinkApi } from '../services/grant-link-service.ts';
import { addMigrationToPerson, createPerson, fetchPeople } from '../services/operating-service.ts';
import {
  createAddressChange,
  deleteAddressChange,
  fetchAddressChanges,
  updateAddressChange,
} from '../services/address-change-service.ts';
import {
  connectionsApi,
  mappingApi,
  providerAccountsApi,
  providerClientsApi,
  scopeManifestApi,
  ScopeManifestSchema,
  type ConnectionSummary,
  type Mapping,
} from '../services/mapping-service.ts';

vi.mock('../services/grant-link-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/grant-link-service.ts')>()),
  personLinkApi: { list: vi.fn(), issue: vi.fn(), revoke: vi.fn(), awaiting: vi.fn() },
}));
vi.mock('../services/operating-service', () => ({
  fetchPeople: vi.fn(),
  createPerson: vi.fn(),
  addMigrationToPerson: vi.fn(),
}));
// The table of address changes is empty: an account at Google, being left,
// is asked about on the address step (0168 §6.2), and these tests answer No.
vi.mock('../services/address-change-service', () => ({
  fetchAddressChanges: vi.fn(async () => ({ rows: [], door: 'api', file: null })),
  createAddressChange: vi.fn(),
  updateAddressChange: vi.fn(),
  deleteAddressChange: vi.fn(),
}));
// What this deployment holds a migration to, as the server answers it.
vi.mock('../services/limits-service', () => ({
  fetchServiceLimits: vi.fn(async () => ({ largestFileBytes: 10 * 1024 ** 3, unfinishedMigrations: 12, copiedAtOnce: 2 })),
}));
vi.mock('../services/mapping-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/mapping-service.ts')>()),
  providerAccountsApi: { get: vi.fn() },
  providerClientsApi: { get: vi.fn() },
  connectionsApi: { list: vi.fn(), add: vi.fn(), addForPerson: vi.fn(), remove: vi.fn(), folders: vi.fn() },
  mappingApi: {
    create: vi.fn(),
    start: vi.fn(),
    discover: vi.fn(),
    getDiscovery: vi.fn(),
    get: vi.fn(),
    setNativeFilePolicies: vi.fn(),
  },
  scopeManifestApi: { get: vi.fn() },
}));

const peopleMock = vi.mocked(fetchPeople);

/**
 * A Google address is one nobody can take along (0168 §6.1), so after *Set
 * up* the address step asks first; *No, keep it as it is* goes on to the
 * check with nothing written.
 */
async function pastTheAddressStep(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await screen.findByRole('heading', { level: 2, name: 'Your new address' });
  await user.click(screen.getByRole('radio', { name: 'No, keep it as it is' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
}
const factsMock = vi.mocked(providerAccountsApi.get);
const clientsMock = vi.mocked(providerClientsApi.get);
const listMock = vi.mocked(connectionsApi.list);
const addMock = vi.mocked(connectionsApi.add);
const removeMock = vi.mocked(connectionsApi.remove);

const account = (over: Partial<ConnectionSummary>): ConnectionSummary => ({
  id: 'c-1',
  role: 'source',
  kind: 'imap',
  displayName: 'Anna mail',
  status: 'connected',
  createdAt: '2026-09-20T10:00:00.000Z',
  usedByMigrations: 0,
  ...over,
});

const ANNA: Person = {
  id: 'p-anna',
  implicit: false,
  displayName: 'Anna Jansen',
  email: null,
  createdAt: '2026-09-28T10:00:00.000Z',
  you: false,
  migrations: [],
  counts: lifecycleCounts([]),
};

/** What a deployment without Google's restricted scopes answers, which is the default. */
const NARROW = {
  google: { domains: ['calendar', 'contact', 'task'] as const, client: 'deployment' as const },
  microsoft: { domains: [...DISCOVERY_DOMAINS] as const },
};

const renderAt = (path = '/start') =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/start" element={<StartMigration />} />
          <Route path="/people/:personId" element={<p>The person’s page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const next = () => screen.getByRole('button', { name: 'Next' });
/** Leaving *Where does it go?* sets the migrations up, and the button says so. */
const setUp = () => screen.getByRole('button', { name: 'Set up' });

/** Walk to *What moves?* with these tiles ticked. */
async function toWhatMoves(user: ReturnType<typeof userEvent.setup>, tiles: string[]) {
  await user.type(await screen.findByLabelText('Name'), 'Anna Jansen');
  await user.click(next());
  for (const tile of tiles) await user.click(screen.getByRole('checkbox', { name: new RegExp(`^${tile}`) }));
  await user.click(next());
  await screen.findByRole('heading', { level: 2, name: 'What moves?' });
}

beforeEach(() => {
  vi.resetAllMocks();
  peopleMock.mockResolvedValue({ people: [], unassigned: [] });
  factsMock.mockResolvedValue(NARROW as never);
  clientsMock.mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' });
  listMock.mockResolvedValue([]);
});

/** Walk on from *What moves?* to the screen with this heading. */
async function onTo(user: ReturnType<typeof userEvent.setup>, heading: string) {
  await user.click(next());
  return screen.findByRole('heading', { level: 2, name: heading });
}

describe('Who is it for? (screen 1)', () => {
  it('asks for a name, and says why Next waits until there is one', async () => {
    const user = userEvent.setup();
    renderAt();
    expect(screen.getByRole('heading', { level: 1, name: 'Start a migration' })).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 6')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Who is it for?' })).toBeInTheDocument();
    expect(next()).toBeDisabled();
    expect(next()).toHaveAccessibleDescription('Type a name first.');

    await user.type(await screen.findByLabelText('Name'), 'Anna Jansen');
    expect(next()).toBeEnabled();
    await user.click(next());
    // A new screen starts with focus on its heading (0145 T3 (a)).
    expect(screen.getByRole('heading', { level: 2, name: 'Which account are you leaving or moving?' })).toHaveFocus();
    expect(screen.getByText('Step 2 of 6')).toBeInTheDocument();
  });

  it('offers the people already on Migrations, and a person’s page chooses its person', async () => {
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
    renderAt('/start?person=p-anna');
    expect(await screen.findByRole('radio', { name: 'Anna Jansen' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Someone new' })).not.toBeChecked();
    // No name to type for somebody who has one.
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    expect(next()).toBeEnabled();
  });

  it('chooses nobody for a ?person= that names nobody, and asks for a name', async () => {
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
    renderAt('/start?person=p-gone');
    expect(await screen.findByRole('radio', { name: 'Someone new' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Anna Jansen' })).not.toBeChecked();
    expect(next()).toHaveAccessibleDescription('Type a name first.');
  });

  it('still takes a new name when the people could not be read, and says so', async () => {
    peopleMock.mockRejectedValue(new Error('down'));
    renderAt();
    expect(await screen.findByRole('alert')).toHaveTextContent('The people you migrate for could not be read.');
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
  });
});

describe('Which account are you leaving or moving? (screen 2)', () => {
  // Nine since workplan 0169: the drawing's six, and the three DAV protocols.
  it('draws nine tiles with none ticked, and waits for one', async () => {
    const user = userEvent.setup();
    renderAt();
    await user.type(await screen.findByLabelText('Name'), 'Anna Jansen');
    await user.click(next());
    const tiles = screen.getAllByRole('checkbox');
    expect(tiles.map((c) => c.getAttribute('aria-checked') ?? String((c as HTMLInputElement).checked))).toEqual(
      Array(9).fill('false'),
    );
    expect(next()).toHaveAccessibleDescription('Tick at least one account.');
    await user.click(screen.getByRole('checkbox', { name: /^Google/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Dropbox/ }));
    expect(next()).toBeEnabled();
  });

  it('tags a tile that has not met a real account, and only such a tile (0131 D6)', async () => {
    const user = userEvent.setup();
    renderAt();
    await user.type(await screen.findByLabelText('Name'), 'Anna Jansen');
    await user.click(next());
    for (const tagged of ['Microsoft 365', 'Apple iCloud', 'Box']) {
      expect(screen.getByRole('checkbox', { name: `${tagged} Experimental` })).toBeInTheDocument();
    }
    // Dropbox met one on 2026-11-24 (0055 T3 (a)).
    for (const met of ['Google', 'Dropbox', 'Another mail provider']) {
      expect(screen.getByRole('checkbox', { name: met })).toBeInTheDocument();
    }
  });

  it('folds the why inside its own tile, and opening it does not tick the tile', async () => {
    const user = userEvent.setup();
    renderAt();
    await user.type(await screen.findByLabelText('Name'), 'Anna Jansen');
    await user.click(next());
    const box = screen.getByRole('checkbox', { name: 'Box Experimental' });
    const tile = box.closest('label')!.parentElement!;
    const why = within(tile).getByText('Why?');
    // The border drawn around the tile is the box that holds the fold too.
    expect(tile.className).toContain('border-2');
    await user.click(why);
    expect(box).not.toBeChecked();
    expect(why.closest('label')).toBeNull();
  });

  it('has no export line, and its fold names the source protocols, ticks Another mail provider, and leads to no wizard', async () => {
    // 0153 open question 5: every export has a provider (item 2). The source
    // protocols are IMAP and, since workplan 0169 (the owner, 2026-11-24),
    // CalDAV, CardDAV and WebDAV, each a tile; JMAP is a destination only.
    const user = userEvent.setup();
    peopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
    renderAt('/start?person=p-anna');
    await screen.findByRole('radio', { name: 'Anna Jansen' });
    await user.click(next());
    expect(screen.queryByText(/export archive/i)).not.toBeInTheDocument();
    await user.click(screen.getByText('Other ways to connect (IMAP, CalDAV, CardDAV, WebDAV)'));
    expect(screen.getByText(/Any other mail provider works: choose Another mail provider/)).toBeInTheDocument();
    // Calendars, contacts and files are read from any DAV server since workplan
    // 0169, a Nextcloud among them, through its tile: no Nextcloud card.
    expect(screen.getByText(/any server that speaks CalDAV, CardDAV or WebDAV, a Nextcloud among them/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /^Nextcloud/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add one migration by hand' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Choose Another mail provider' }));
    expect(screen.getByRole('checkbox', { name: 'Another mail provider' })).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Choose Another mail provider' })).not.toBeInTheDocument();
  });
});

describe('What moves? (screen 3)', () => {
  it('ticks everything a provider can give, and tags the faces that have not met a real account', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    const ticks = within(google).getAllByRole('checkbox');
    // The five data types, and its photos from a Takeout export, unticked
    // (0153 open question 5, item 2): that one costs the person a request.
    expect(ticks.map((c) => (c as HTMLInputElement).checked)).toEqual([true, true, true, true, true, false]);
    // Mail goes through the gmail card here, which has run against a real
    // account; Tasks through the account, whose tasks face has not.
    expect(within(google).getByRole('checkbox', { name: 'Email' })).toBeInTheDocument();
    expect(within(google).getByRole('checkbox', { name: 'Tasks Experimental' })).toBeInTheDocument();
  });

  it('tags every face of the Microsoft 365 account that has not met a real account, as the wizard did', async () => {
    // The wizard's data-type step held this until it retired (0153 D5): the
    // tag is part of the box's name, which a screen reader reads (0145 T2).
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Microsoft 365']);
    const microsoft = screen.getByRole('group', { name: /^From Microsoft/ });
    for (const face of ['calendar', 'contact', 'file', 'task'] as const) {
      expect(sourceFaceIsExperimental('microsoft', face), face).toBe(true);
    }
    for (const name of ['Calendar Experimental', 'Contacts Experimental', 'Files Experimental', 'Tasks Experimental']) {
      expect(within(microsoft).getByRole('checkbox', { name })).toBeInTheDocument();
    }
  });

  it('offers Google’s photos from a Takeout export, unticked and tagged, and says to ask now once ticked', async () => {
    // 0153 open question 5, item 2; the tag is the archive card's verdict (0148 D10).
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    const photos = within(google).getByRole('checkbox', { name: 'Photos: from a Takeout export Experimental' });
    expect(photos).not.toBeChecked();
    expect(
      within(google).getByText('You ask Google for the export yourself, and put it in your new files when it arrives.'),
    ).toBeInTheDocument();
    expect(within(google).queryByRole('link', { name: 'Google Takeout' })).not.toBeInTheDocument();
    await user.click(photos);
    expect(within(google).getByText('It can take a few days to prepare, so ask for it now:')).toBeInTheDocument();
    expect(within(google).getByRole('link', { name: 'Google Takeout' })).toHaveAttribute(
      'href',
      'https://takeout.google.com',
    );
  });

  it('offers Apple’s export under Apple with a tick box, no longer To be tested (0171 T1)', async () => {
    // Until alpha.20: *To be tested*, the cannot-read line and nothing to
    // tick (0148 D7). The reader landed; the screen follows the readers list.
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Apple iCloud']);
    const apple = screen.getByRole('group', { name: 'From Apple iCloud' });
    expect(within(apple).getByRole('checkbox', { name: /iCloud Drive/ })).toBeInTheDocument();
    expect(within(apple).queryByText('To be tested')).not.toBeInTheDocument();
    expect(
      within(apple).queryByText('We cannot read an Apple export yet. Request one only for your own records.'),
    ).not.toBeInTheDocument();
  });

  it('says under Apple’s export what Advanced Data Protection leaves out, before it is asked for (0171 T2)', async () => {
    // §2.4: with it on, Apple's export leaves photos and Drive out. Said
    // under the tick box, ticked or not, with its why in the fold.
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Apple iCloud']);
    const apple = screen.getByRole('group', { name: 'From Apple iCloud' });
    expect(within(apple).getByRole('checkbox', { name: /iCloud Drive.*Experimental/ })).not.toBeChecked();
    expect(
      within(apple).getByText('Advanced Data Protection on? Apple leaves photos and Drive out.'),
    ).toBeInTheDocument();
    expect(
      within(apple).getByText(
        'Apple cannot export what it cannot read. Turn Advanced Data Protection off before you request the export, and on again when it is downloaded.',
      ),
    ).toBeInTheDocument();
  });

  it('asks what Google Docs become under Files, and only while Files is ticked', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    expect(within(google).getAllByRole('combobox')).toHaveLength(4);
    await user.click(within(google).getByRole('checkbox', { name: 'Files' }));
    expect(within(google).queryAllByRole('combobox')).toHaveLength(0);
  });

  it('blames a missing data type on the provider, never on the destination (T7 (e))', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Apple iCloud', 'Dropbox']);
    expect(screen.getByText('Not from Apple iCloud: files.')).toBeInTheDocument();
    expect(screen.getByText('Not from Dropbox: email, calendar, contacts, and tasks.')).toBeInTheDocument();
    // Dropbox's Paper docs have no file either: their format is asked here.
    const dropbox = screen.getByRole('group', { name: 'From Dropbox' });
    expect(within(dropbox).getByRole('combobox')).toBeInTheDocument();
  });

  /** HOW MUCH (workplan 0170 §7.1): everything, selected, or only the last 90 days. */
  it('asks how much under the data types, Everything selected, with only the last 90 days beside it', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const howMuch = screen.getByRole('group', { name: 'How much?' });
    const all = within(howMuch).getByRole('radio', { name: 'Everything' });
    const recent = within(howMuch).getByRole('radio', { name: 'Only the last 90 days' });
    expect(all).toBeChecked();
    expect(recent).not.toBeChecked();
    expect(all).toHaveAccessibleDescription('The last 90 days come first, then everything older.');
    expect(recent).toHaveAccessibleDescription('To try a new provider with your current data.');
    // The rest under Why?, and the guide's section beside it.
    expect(within(howMuch).getByText(/Try as many providers as you like this way\./)).not.toBeVisible();
    expect(within(howMuch).getByRole('link', { name: /How a migration copies/ })).toHaveAttribute(
      'href',
      '/docs/start#last-90-days-only',
    );
    // Never a trial: the person tries the destination.
    expect(howMuch.textContent).not.toMatch(/trial/i);
    await user.click(recent);
    expect(recent).toBeChecked();
    expect(all).not.toBeChecked();
  });

  it('does not ask how much where only contacts and tasks move: they are copied whole', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const name of ['Email', 'Calendar', 'Files']) await user.click(within(google).getByRole('checkbox', { name }));
    expect(screen.queryByRole('group', { name: 'How much?' })).not.toBeInTheDocument();
    await user.click(within(google).getByRole('checkbox', { name: 'Calendar' }));
    expect(screen.getByRole('group', { name: 'How much?' })).toBeInTheDocument();
  });

  it('waits while nothing is ticked, and says why', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Another mail provider']);
    await user.click(screen.getByRole('checkbox', { name: 'Email' }));
    expect(next()).toBeDisabled();
    expect(next()).toHaveAccessibleDescription('Tick at least one thing to move.');
  });
});

describe('Connect your accounts (screen 4, what it will ask)', () => {
  it('says before the first sign-in that Google takes three here, and what each is for', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    await user.click(next());
    expect(screen.getByRole('heading', { level: 2, name: 'Connect your accounts' })).toHaveFocus();
    // It counted (*so this takes 3 sign-ins*) and gave no reason a person
    // could use. It says what each sign-in is for now (workplan 0189 T11, F6;
    // `one-address-for-the-google-cards.unit.test.tsx` holds the rest).
    expect(
      screen.getByText(
        'You sign in at Google three times: for calendar, contacts, and tasks, for email, and for files. It is the same account each time.',
      ),
    ).toBeInTheDocument();
  });

  it('asks Google once where the deployment declares the restricted scopes', async () => {
    factsMock.mockResolvedValue({
      google: { domains: [...DISCOVERY_DOMAINS], client: 'deployment' },
    } as never);
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    await user.click(next());
    expect(screen.queryByText(/You sign in at Google/)).not.toBeInTheDocument();
    expect(screen.getByText('One sign-in: email, calendar, contacts, files, and tasks')).toBeInTheDocument();
  });
});

describe('Connect your accounts (screen 4)', () => {
  it('takes the one saved account as the default, and draws no form for it', async () => {
    listMock.mockResolvedValue([
      account({ knownValues: { host: 'imap.example.nl', port: '993', username: 'anna@example.nl' } }),
    ]);
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Another mail provider']);
    await onTo(user, 'Connect your accounts');
    expect(await screen.findByRole('radio', { name: 'Anna mail (anna@example.nl)' })).toBeChecked();
    expect(screen.getByText('Connected as anna@example.nl')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check the sign-in' })).not.toBeInTheDocument();
    expect(next()).toBeEnabled();
    // Named by the card's own title, which is not repeated as "… account account".
    expect(screen.getByRole('group', { name: 'Which account: Another mail provider' })).toBeInTheDocument();
  });

  it('asks a new account for what its card asks, names it itself, and keeps it once its check passes', async () => {
    addMock.mockResolvedValue({ ok: true, id: 'c-new' });
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Another mail provider']);
    await onTo(user, 'Connect your accounts');
    await screen.findByRole('button', { name: 'Check the sign-in' });
    // The flow names the account: no box asks for a name.
    expect(screen.queryByLabelText('Name for this account')).not.toBeInTheDocument();
    expect(next()).toHaveAccessibleDescription('Connect each account first.');

    await user.type(screen.getByRole('textbox', { name: /^Host/ }), 'imap.example.nl');
    // The usual port is filled in, and nobody types it (the owner, 2026-10-04).
    expect(screen.getByRole('spinbutton', { name: /^Port/ })).toHaveValue(993);
    await user.type(screen.getByRole('textbox', { name: /^Username/ }), 'anna@example.nl');
    await user.type(screen.getByLabelText(/^Password/), 'secret');
    listMock.mockResolvedValue([
      account({ id: 'c-new', displayName: 'Anna Jansen · IMAP', knownValues: { username: 'anna@example.nl' } }),
    ]);
    await user.click(screen.getByRole('button', { name: 'Check the sign-in' }));

    expect(addMock).toHaveBeenCalledWith({
      role: 'source',
      type: 'imap',
      displayName: 'Anna Jansen · IMAP',
      values: { host: 'imap.example.nl', port: '993', username: 'anna@example.nl', password: 'secret' },
    });
    expect(await screen.findByText('Connected as anna@example.nl')).toBeInTheDocument();
    expect(next()).toBeEnabled();
  });

  it('offers Try again after a failed check, takes back the account it left, and keeps what was typed', async () => {
    addMock.mockResolvedValue({ ok: false, id: 'c-bad', reason: 'Login failed' });
    removeMock.mockResolvedValue(null);
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Another mail provider']);
    await onTo(user, 'Connect your accounts');
    await user.type(await screen.findByRole('textbox', { name: /^Username/ }), 'anna@example.nl');
    await user.click(screen.getByRole('button', { name: 'Check the sign-in' }));

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(removeMock).toHaveBeenCalledWith('c-bad');
    expect(screen.getByRole('button', { name: 'Check the sign-in' })).toBeEnabled();
    expect(screen.getByRole('textbox', { name: /^Username/ })).toHaveValue('anna@example.nl');
    expect(next()).toBeDisabled();
  });

  it('says plainly that the sign-in was refused, before the mail server’s own line', async () => {
    // It read *"The mail server answered: NO [AUTHENTICATIONFAILED] …"* alone, for
    // a password somebody had mistyped (2026-12-23).
    addMock.mockResolvedValue({
      ok: false,
      id: 'c-bad',
      reason: 'the served English',
      outcome: { code: 'providerRefused' },
      refusedLogin: true,
      said: {
        kind: 'answered',
        protocol: 'imap',
        providerWords: 'NO [AUTHENTICATIONFAILED] Invalid credentials',
        reference: '1a2b3c4d',
      },
    });
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Another mail provider']);
    await onTo(user, 'Connect your accounts');
    await user.type(await screen.findByRole('textbox', { name: /^Username/ }), 'anna@example.org');
    // Before the press, under the password box: which password many providers
    // want, and in its fold what an app password is (workplan 0189 T4, F8).
    expect(screen.getByText('Many providers want an app password here, not the normal password.')).toBeInTheDocument();
    expect(screen.getByText(/An app password is a separate password that you make for one app/)).toBeInTheDocument();
    expect(screen.queryByText(/Was this the account’s normal password\?/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Check the sign-in' }));

    expect(
      await screen.findByText(
        'The server did not accept these sign-in details. Check them and test again. ' +
          'The mail server answered: NO [AUTHENTICATIONFAILED] Invalid credentials. Reference 1a2b3c4d.',
      ),
    ).toBeInTheDocument();
    // And after it, what to do if that was the normal one. The frightened
    // answer was to type the same password again.
    expect(
      screen.getByText('Was this the account’s normal password? Then make an app password at the provider and type that one.'),
    ).toBeInTheDocument();
  });

  // The swallowed-error check of 2026-11-19 (workplan 0006 J): the removal's catch let
  // any failure go, a fault in the page's own code as well as a refused request.
  describe('when the account a failed check left is not removed', () => {
    async function pressTryAgain() {
      addMock.mockResolvedValue({ ok: false, id: 'c-bad', reason: 'Login failed' });
      const user = userEvent.setup();
      renderAt();
      await toWhatMoves(user, ['Another mail provider']);
      await onTo(user, 'Connect your accounts');
      await user.type(await screen.findByRole('textbox', { name: /^Username/ }), 'anna@example.nl');
      await user.click(screen.getByRole('button', { name: 'Check the sign-in' }));
      const button = await screen.findByRole('button', { name: 'Try again' });
      const readsBefore = listMock.mock.calls.length;
      await user.click(button);
      return readsBefore;
    }

    it('reads the accounts again when the server did not remove it, so the row it kept is listed', async () => {
      const gone = new AxiosError('Request failed with status code 404', AxiosError.ERR_BAD_REQUEST);
      gone.response = {
        status: 404,
        statusText: '',
        // As the API answers it since 0182 T3.
        data: { error: 'connection_not_found', message: 'No such connection.' },
        headers: {},
        config: { headers: new AxiosHeaders() },
      };
      removeMock.mockRejectedValue(gone);

      const readsBefore = await pressTryAgain();

      expect(removeMock).toHaveBeenCalledWith('c-bad');
      await vi.waitFor(() => expect(listMock.mock.calls.length).toBeGreaterThan(readsBefore));
    });

    it('throws a failure that is not the request’s, rather than dropping it', async () => {
      const fault = new TypeError('a fault in the page');
      removeMock.mockRejectedValue(fault);
      const thrown: unknown[] = [];
      const onUnhandled = (reason: unknown) => thrown.push(reason);
      process.on('unhandledRejection', onUnhandled);
      try {
        await pressTryAgain();
        await vi.waitFor(() => expect(thrown).toContain(fault));
      } finally {
        process.off('unhandledRejection', onUnhandled);
      }
    });
  });

  it('says the saved accounts could not be read, and still offers a new one', async () => {
    listMock.mockRejectedValue(new Error('down'));
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Another mail provider']);
    await onTo(user, 'Connect your accounts');
    expect(await screen.findByRole('alert')).toHaveTextContent('Your saved accounts could not be read.');
    expect(screen.getByRole('button', { name: 'Check the sign-in' })).toBeInTheDocument();
  });

  it('asks Google’s account for the ticked faces with no ticks of its own, and Gmail and Drive apart', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    await onTo(user, 'Connect your accounts');
    expect(await screen.findAllByRole('button', { name: 'Connect with Google' })).toHaveLength(3);
    // The faces were decided on *What moves?*: the consent draws none to tick.
    expect(screen.queryByText('What this account will serve')).not.toBeInTheDocument();
    expect(screen.getByText('One sign-in: calendar, contacts, and tasks')).toBeInTheDocument();
    expect(screen.getByText('One sign-in: email')).toBeInTheDocument();
    expect(screen.getByText('One sign-in: files')).toBeInTheDocument();
  });
});

describe('one way in first, the others folded under it (the owner, 2026-09-29)', () => {
  it('draws the address and Connect with Google, with the app password and one’s own client folded below', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const face of ['Calendar', 'Contacts', 'Files', 'Tasks Experimental']) {
      await user.click(within(google).getByRole('checkbox', { name: face }));
    }
    await onTo(user, 'Connect your accounts');
    const connect = await screen.findByRole('button', { name: 'Connect with Google' });
    const address = screen.getByRole('textbox', { name: /^Username/ });
    // The address comes first, then the one button.
    expect(address.compareDocumentPosition(connect) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Check the sign-in' })).not.toBeInTheDocument();

    const appPassword = screen.getByText('Use an app password instead').closest('details')!;
    expect(appPassword).not.toHaveAttribute('open');
    expect(connect.compareDocumentPosition(appPassword) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const ownClient = screen.getByText('Use your own Google client').closest('details')!;
    expect(ownClient).not.toHaveAttribute('open');

    // Typing an app password is using that way: its button appears.
    await user.click(screen.getByText('Use an app password instead'));
    await user.type(within(appPassword).getByLabelText(/^App password/), 'abcd efgh ijkl mnop');
    expect(screen.getByRole('button', { name: 'Check the sign-in' })).toBeInTheDocument();
  });
});

describe('Where does it go? (screen 5)', () => {
  /** Mail from another provider and files from Dropbox, both saved, so screen 4 is already done. */
  const SAVED_SOURCES = [
    account({ id: 'c-mail', knownValues: { username: 'anna@example.nl' } }),
    account({ id: 'c-dropbox', kind: 'dropbox', displayName: 'Anna Dropbox', knownValues: { username: 'anna@example.nl' } }),
  ];

  async function toWhereTo(user: ReturnType<typeof userEvent.setup>) {
    await toWhatMoves(user, ['Dropbox', 'Another mail provider']);
    await onTo(user, 'Connect your accounts');
    await screen.findAllByText('Connected as anna@example.nl');
    return onTo(user, 'Where does it go?');
  }

  it('suggests Soverin for mail and Nextcloud for files, and blames each limit on its side (T7 (e))', async () => {
    listMock.mockResolvedValue(SAVED_SOURCES);
    const user = userEvent.setup();
    renderAt();
    await toWhereTo(user);
    expect(screen.getByRole('combobox', { name: 'Where email goes' })).toHaveDisplayValue('Add Soverin');
    expect(screen.getByRole('combobox', { name: 'Where files goes' })).toHaveDisplayValue('Add Nextcloud');
    expect(screen.getByText('Soverin does not take files.')).toBeInTheDocument();
    expect(screen.getByText('Nextcloud does not take email.')).toBeInTheDocument();
    expect(setUp()).toHaveAccessibleDescription('Add each new account first.');
  });

  describe('a new account’s form stands under the row that asks for it (the owner, 2026-12-24)', () => {
    const row = (type: 'email' | 'files') => screen.getByRole('combobox', { name: `Where ${type} goes` });
    /** A form's name, without the letter its provider's tile draws before it. */
    const named = (h: HTMLElement) => /Add .+$/.exec(h.textContent ?? '')?.[0];
    /** The names on the forms a row's own list item holds. */
    const formsUnder = (type: 'email' | 'files') =>
      within(row(type).closest('li')!)
        .queryAllByRole('heading', { level: 3 })
        .map(named);
    const allForms = () => screen.queryAllByRole('heading', { level: 3 }).map(named);

    it('each under its own row, where they stood under all the rows', async () => {
      listMock.mockResolvedValue(SAVED_SOURCES);
      const user = userEvent.setup();
      renderAt();
      await toWhereTo(user);
      expect(formsUnder('email')).toEqual(['Add Soverin']);
      expect(formsUnder('files')).toEqual(['Add Nextcloud']);
      expect(allForms()).toEqual(['Add Soverin', 'Add Nextcloud']);
      // The row's own controls come first, then its form: the select is above it.
      const select = row('email');
      const form = within(select.closest('li')!).getByRole('heading', { level: 3 });
      expect(select.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // And files' row follows mail's form.
      expect(form.compareDocumentPosition(row('files')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('once for an account that two rows ask for: under the first, and the second says that it goes to that one', async () => {
      listMock.mockResolvedValue(SAVED_SOURCES);
      const user = userEvent.setup();
      renderAt();
      await toWhereTo(user);
      await user.selectOptions(row('email'), 'Add JMAP');
      await user.selectOptions(row('files'), 'Add JMAP');

      expect(allForms()).toEqual(['Add JMAP']);
      expect(formsUnder('email')).toEqual(['Add JMAP']);
      expect(formsUnder('files')).toEqual([]);
      const files = within(row('files').closest('li')!);
      expect(files.getByText('Goes to the account you add above: JMAP.')).toBeInTheDocument();
      // The first row says no such thing: its account is added under it.
      expect(within(row('email').closest('li')!).queryByText(/Goes to the account you add above/)).toBeNull();
    });

    it('moves with the first row that asks: when that one chooses another, the form stands under the next', async () => {
      listMock.mockResolvedValue(SAVED_SOURCES);
      const user = userEvent.setup();
      renderAt();
      await toWhereTo(user);
      await user.selectOptions(row('email'), 'Add JMAP');
      await user.selectOptions(row('files'), 'Add JMAP');
      await user.selectOptions(row('email'), 'Add Soverin');

      expect(formsUnder('email')).toEqual(['Add Soverin']);
      expect(formsUnder('files')).toEqual(['Add JMAP']);
      expect(screen.queryByText(/Goes to the account you add above/)).toBeNull();
    });

    it('the export’s row too: its own form under it, or the account a row above it adds', () => {
      const accounts = {
        saved: [],
        loading: false,
        failed: false,
        signed: () => undefined,
        keep: () => undefined,
        // What the form reads of an account being typed: nothing typed yet, nothing tried.
        values: (_key: string, initial: Record<string, string>) => initial,
        onValues: () => () => undefined,
        formKey: () => 0,
        failedCheck: () => undefined,
        tryAgain: () => undefined,
        onAdded: () => undefined,
        choice: () => undefined,
        choose: () => undefined,
        personName: 'Anna',
      } as unknown as Accounts;
      const drawn = (photos: string) => {
        const view = render(
          <LocaleProvider>
            <QueryClientProvider client={new QueryClient()}>
              <MemoryRouter>
                <ToStep
                  types={['file']}
                  accounts={accounts}
                  destinationOf={() => 'new:nextcloud'}
                  onDestination={() => undefined}
                  onAddedFor={() => undefined}
                  exportRow={{ choice: photos, onChoice: () => undefined, archives: ['google-takeout'] }}
                />
              </MemoryRouter>
            </QueryClientProvider>
          </LocaleProvider>,
        );
        const exportItem = view.container.querySelector<HTMLElement>('[data-export-row]')!;
        const under = within(exportItem).queryAllByRole('heading', { level: 3 }).map(named);
        const says = within(exportItem).queryByText(/Goes to the account you add above/)?.textContent;
        const all = allForms();
        view.unmount();
        return { under, says, all };
      };
      // The same new account as the files' row above it: no second form.
      expect(drawn('new:nextcloud')).toEqual({
        under: [],
        says: 'Goes to the account you add above: Nextcloud.',
        all: ['Add Nextcloud'],
      });
      // Another one: its form under the export's own row, after the files' form.
      expect(drawn('new:webdav')).toEqual({ under: ['Add WebDAV'], says: undefined, all: ['Add Nextcloud', 'Add WebDAV'] });
    });

    it('says it in Dutch with the provider’s name', () => {
      expect(STRINGS.nl['start.to.sameNew']).toBe('Gaat naar het account dat u hierboven toevoegt: {provider}.');
      expect(STRINGS.en['start.to.sameNew']).toContain('{provider}');
    });
  });

  it('asks Soverin for two fields, its servers filled in and folded (T7 (b))', async () => {
    listMock.mockResolvedValue(SAVED_SOURCES);
    const user = userEvent.setup();
    renderAt();
    await toWhereTo(user);
    const soverin = screen.getByRole('heading', { level: 3, name: 'Add Soverin' }).closest('section')!;
    const fold = within(soverin).getByText('Server settings (filled in for Soverin)').closest('details')!;
    expect(fold).not.toHaveAttribute('open');
    expect(within(fold).getByRole('textbox', { name: /^Host/ })).toHaveValue('caldav.soverin.net');
    // Outside the fold: the two a person must type.
    const shown = within(soverin)
      .getAllByRole('textbox')
      .filter((box) => !fold.contains(box));
    expect(shown.map((box) => box.getAttribute('autocomplete'))).toEqual(['username']);
    expect(within(soverin).getByLabelText(/^Password/)).toBeInTheDocument();
  });

  it('asks a Nextcloud for its address and derives its DAV root (T7 (c))', async () => {
    listMock.mockResolvedValue(SAVED_SOURCES);
    addMock.mockResolvedValue({ ok: true, id: 'c-cloud' });
    const user = userEvent.setup();
    renderAt();
    await toWhereTo(user);
    const nextcloud = screen.getByRole('heading', { level: 3, name: 'Add Nextcloud' }).closest('section')!;
    await user.type(within(nextcloud).getByLabelText(/Your Nextcloud’s address|Your Nextcloud's address/), 'cloud.example.eu');
    await user.type(within(nextcloud).getByRole('textbox', { name: /^Username/ }), 'anna');
    await user.type(within(nextcloud).getByLabelText(/^Password/), 'secret');
    await user.click(within(nextcloud).getByRole('button', { name: 'Check the sign-in' }));
    expect(addMock).toHaveBeenCalledWith(
      expect.objectContaining({
        role: 'target',
        type: 'nextcloud',
        values: expect.objectContaining({ url: 'https://cloud.example.eu/remote.php/dav', username: 'anna' }),
      }),
    );
  });

  it('fills in a protocol destination’s usual port, so only its server is typed (the owner, 2026-10-04)', async () => {
    listMock.mockResolvedValue(SAVED_SOURCES);
    const user = userEvent.setup();
    renderAt();
    await toWhereTo(user);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Where files goes' }), 'Add WebDAV');
    const webdav = screen.getByRole('heading', { level: 3, name: 'Add WebDAV' }).closest('section')!;
    expect(within(webdav).getByRole('spinbutton', { name: /^Port/ })).toHaveValue(443);
    expect(within(webdav).getByRole('textbox', { name: /^Host/ })).toHaveValue('');
  });

  /** A saved Soverin whose last test found it takes no mail: the measured no (0106 T3a). */
  const NO_MAIL_SOVERIN = account({
    id: 'c-soverin',
    role: 'target',
    kind: 'soverin',
    displayName: 'Anna Soverin',
    qualification: {
      domains: {
        mail: { answer: 'no', detail: 'No mail server answered at imap.soverin.net.' },
        calendar: { answer: 'yes', detail: '1 calendar' },
      },
    },
  });

  it('marks a saved destination whose last test found it does not take a type, suggests another, and says why (the owner: "4. C, without D")', async () => {
    listMock.mockResolvedValue([...SAVED_SOURCES, NO_MAIL_SOVERIN]);
    const user = userEvent.setup();
    renderAt();
    await toWhereTo(user);
    const mail = screen.getByRole('combobox', { name: 'Where email goes' });
    // Never suggested: a new Soverin is, as with none saved.
    expect(mail).toHaveDisplayValue('Add Soverin');
    const marked = within(mail).getByRole('option', { name: /^Anna Soverin/ }) as HTMLOptionElement;
    expect(marked.disabled).toBe(true);
    expect(marked.textContent).toContain('(does not take email)');
    expect(screen.getByText('Its last test found that Anna Soverin does not take email.')).toBeInTheDocument();
    // Its own evidence, in a fold.
    const fold = screen.getByText('What the test found').closest('details')!;
    expect(fold).not.toHaveAttribute('open');
    expect(within(fold).getByText('No mail server answered at imap.soverin.net.')).toBeInTheDocument();
    // Files go elsewhere, so mail can be left out in one press.
    await user.click(screen.getByRole('button', { name: 'Leave email out' }));
    expect(screen.queryByRole('combobox', { name: 'Where email goes' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Where files goes' })).toBeInTheDocument();
  });

  /** The same account, tested since the measure is kept in both languages (2026-12-24). */
  const MEASURED_IN_DUTCH = account({
    ...NO_MAIL_SOVERIN,
    qualification: {
      domains: {
        mail: {
          answer: 'no',
          detail: 'No mail server answered at imap.soverin.net.',
          detailNl: 'Op imap.soverin.net antwoordde geen mailserver.',
        },
      },
    },
  });

  it.each([
    ['tested since', MEASURED_IN_DUTCH, 'Op imap.soverin.net antwoordde geen mailserver.'],
    ['tested before, whose record has English alone', NO_MAIL_SOVERIN, 'No mail server answered at imap.soverin.net.'],
  ] as const)('says to a Dutch reader what the test found on an account %s', (_when, saved, said) => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      render(
        <LocaleProvider>
          <QueryClientProvider client={new QueryClient()}>
            <MemoryRouter>
              <ToStep
                types={['email']}
                accounts={{ saved: [saved], loading: false, failed: false, signed: () => undefined } as unknown as Accounts}
                destinationOf={() => saved.id}
                onDestination={() => undefined}
                onAddedFor={() => undefined}
              />
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );
      const fold = screen.getByText(STRINGS.nl['start.to.cannotTake.why']).closest('details')!;
      expect(within(fold).getByText(said)).toBeInTheDocument();
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  /** A saved Cirrux account, its Drive as its last test measured it (0160 T5). */
  const cirrux = (id: string, file?: { answer: 'yes' | 'no'; detail: string }) =>
    account({
      id,
      role: 'target',
      kind: 'cirrux',
      displayName: id === 'c-drive' ? 'Anna Cirrux' : 'Bob Cirrux',
      qualification: {
        domains: {
          mail: { answer: 'yes', detail: '1 mailbox' },
          ...(file ? { file } : {}),
        },
      },
    });

  it('offers a saved Cirrux account for files once its Drive is connected, and never a new one (0160 T5)', async () => {
    listMock.mockResolvedValue([
      ...SAVED_SOURCES,
      cirrux('c-drive', { answer: 'yes', detail: 'Cirrux Drive connected as anna.' }),
      cirrux('c-nodrive', { answer: 'no', detail: 'Cirrux Drive is not connected on this account.' }),
      cirrux('c-unmeasured'),
    ]);
    const user = userEvent.setup();
    renderAt();
    await toWhereTo(user);
    const files = screen.getByRole('combobox', { name: 'Where files goes' });
    // The connected one is offered, and suggested, there being no Nextcloud saved.
    expect(within(files).getByRole('option', { name: 'Anna Cirrux' })).toBeEnabled();
    expect(files).toHaveDisplayValue('Anna Cirrux');
    // One whose Drive is a measured no, or was never measured, is not a
    // destination for files at all: its kind takes none without the sign-in.
    expect(within(files).queryByRole('option', { name: /^Bob Cirrux/ })).not.toBeInTheDocument();
    expect(within(files).getAllByRole('option', { name: /Cirrux/ })).toHaveLength(1);
    // Never as a new account: a new Cirrux account has no Drive until it is connected.
    expect(within(files).queryByRole('option', { name: 'Add Cirrux' })).not.toBeInTheDocument();
    // And Cirrux is not blamed for files where one of its accounts takes them.
    expect(screen.queryByText('Cirrux does not take files.')).not.toBeInTheDocument();
    // Mail still takes any Cirrux account, saved (three) or new (one).
    expect(within(screen.getByRole('combobox', { name: 'Where email goes' })).getAllByRole('option', { name: /Cirrux/ })).toHaveLength(4);
  });

  it('says it in Dutch too, with the same names in each sentence', () => {
    const KEYS = [
      'start.to.cannotTake.option',
      'start.to.cannotTake',
      'start.to.cannotTake.why',
      'start.to.cannotTake.retest',
      'start.to.leaveOut',
      'start.to.cannotTakeChosen',
    ] as const;
    const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of KEYS) expect(names(STRINGS.nl[key]), key).toEqual(names(STRINGS.en[key]));
    const said = STRINGS.nl['start.to.cannotTake']
      .replace('{account}', 'Anna Soverin')
      .replace('{type}', 'e-mail');
    expect(said).toBe('Bij de laatste test bleek dat Anna Soverin geen e-mail aanneemt.');
  });

  it('keeps Set up from going on while the destination chosen does not take its type', async () => {
    // Files have a saved Nextcloud, so mail is all that waits.
    const cloud = account({ id: 'c-cloud', role: 'target', kind: 'nextcloud', displayName: 'Anna Nextcloud' });
    listMock.mockResolvedValue([...SAVED_SOURCES, cloud]);
    addMock.mockResolvedValue({ ok: true, id: 'c-soverin' });
    const user = userEvent.setup();
    renderAt();
    await toWhereTo(user);
    // A new Soverin, added here, whose first test finds it takes no mail.
    const soverin = screen.getByRole('heading', { level: 3, name: 'Add Soverin' }).closest('section')!;
    await user.type(within(soverin).getByRole('textbox', { name: /^Username/ }), 'anna@example.nl');
    await user.type(within(soverin).getByLabelText(/^Password/), 'secret');
    listMock.mockResolvedValue([...SAVED_SOURCES, cloud, NO_MAIL_SOVERIN]);
    await user.click(within(soverin).getByRole('button', { name: 'Check the sign-in' }));
    await screen.findByText('Its last test found that Anna Soverin does not take email.');
    expect(screen.getByRole('combobox', { name: 'Where email goes' })).toHaveValue('c-soverin');
    expect(setUp()).toHaveAccessibleDescription('Choose an account that takes email.');
  });

  it('says that leaving it sets the migrations up, paused, and that nothing is copied before Start', async () => {
    listMock.mockResolvedValue([
      ...SAVED_SOURCES,
      account({ id: 'c-soverin', role: 'target', kind: 'soverin', displayName: 'Anna Soverin' }),
      account({ id: 'c-cloud', role: 'target', kind: 'nextcloud', displayName: 'Anna Nextcloud' }),
    ]);
    const user = userEvent.setup();
    renderAt();
    await toWhereTo(user);
    // Leaving this screen makes the person and the migrations: the button says so (the UX sweep, 2026-10-17).
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    expect(setUp()).toBeEnabled();
    // And that there is no way back to these screens after it (workplan 0189 T13).
    expect(setUp()).toHaveAccessibleDescription(
      'This sets the migrations up, paused. Nothing is copied until you press Start. ' +
        'After this you cannot come back to these screens. If something is not right, delete the migration on the Migrations page and set it up again.',
    );
  });

  it('shows an account whose name already holds its address once, not twice', async () => {
    listMock.mockResolvedValue([
      ...SAVED_SOURCES,
      account({
        id: 'c-soverin',
        role: 'target',
        kind: 'soverin',
        displayName: 'Soverin (anna@jansen-partners.nl)',
        knownValues: { username: 'anna@jansen-partners.nl' },
      }),
      account({ id: 'c-cloud', role: 'target', kind: 'nextcloud', displayName: 'Anna Nextcloud', knownValues: { username: 'anna' } }),
    ]);
    const user = userEvent.setup();
    renderAt();
    await toWhereTo(user);
    expect(screen.getByRole('combobox', { name: 'Where email goes' })).toHaveDisplayValue(
      'Soverin (anna@jansen-partners.nl)',
    );
    // A name that does not hold it still gets the address beside it.
    expect(screen.getByRole('combobox', { name: 'Where files goes' })).toHaveDisplayValue('Anna Nextcloud (anna)');
  });

  it('takes a saved destination that can take the data type, and draws no form for it', async () => {
    listMock.mockResolvedValue([
      ...SAVED_SOURCES,
      account({ id: 'c-soverin', role: 'target', kind: 'soverin', displayName: 'Anna Soverin' }),
      account({ id: 'c-cloud', role: 'target', kind: 'nextcloud', displayName: 'Anna Nextcloud' }),
    ]);
    const user = userEvent.setup();
    renderAt();
    await toWhereTo(user);
    expect(screen.getByRole('combobox', { name: 'Where email goes' })).toHaveDisplayValue('Anna Soverin');
    expect(screen.getByRole('combobox', { name: 'Where files goes' })).toHaveDisplayValue('Anna Nextcloud');
    // No form for a new account: its heading names the one to add.
    expect(screen.queryByRole('heading', { level: 3, name: /^Add / })).not.toBeInTheDocument();
    expect(setUp()).toBeEnabled();
  });
});

describe('Check, then start (screen 6)', () => {
  /**
   * Mail from another provider to Soverin and files from Dropbox to
   * Nextcloud, every account saved. Anna's own domain comes along, so her
   * Soverin account signs in on it and *Your new address* asks nothing: a
   * login on another domain would ask about her address (0168, the owner's
   * decision (b)).
   */
  const SAVED = [
    account({ id: 'c-mail', knownValues: { username: 'anna@example.nl' } }),
    account({ id: 'c-dropbox', kind: 'dropbox', displayName: 'Anna Dropbox', knownValues: { username: 'anna@example.nl' } }),
    account({ id: 'c-soverin', role: 'target', kind: 'soverin', displayName: 'Anna Soverin', knownValues: { username: 'anna@example.nl' } }),
    account({ id: 'c-cloud', role: 'target', kind: 'nextcloud', displayName: 'Anna Nextcloud', knownValues: { username: 'anna' } }),
  ];
  const createMock = vi.mocked(mappingApi.create);
  const startMock = vi.mocked(mappingApi.start);
  const personMock = vi.mocked(createPerson);
  const addToPersonMock = vi.mocked(addMigrationToPerson);

  const detail = (id: string, domains: Mapping['syncConfig']['domains']): Mapping =>
    ({
      id,
      tenantId: 't1',
      name: id,
      sourceType: 'imap',
      targetType: 'soverin',
      status: 'paused',
      mode: 'mirror',
      syncConfig: { domains },
      sourceConfig: {},
      targetConfig: {},
      domainStatus: [],
      createdAt: '2026-09-29T08:00:00Z',
      updatedAt: '2026-09-29T08:00:00Z',
    }) as unknown as Mapping;

  beforeEach(() => {
    listMock.mockResolvedValue(SAVED);
    personMock.mockResolvedValue({ ...ANNA, id: 'p-new' });
    addToPersonMock.mockResolvedValue({ ...ANNA, id: 'p-new' });
    createMock.mockImplementation(async (input) => ({ id: input.targetType === 'soverin' ? 'm-mail' : 'm-files' }) as never);
    vi.mocked(mappingApi.discover).mockResolvedValue({} as never);
    vi.mocked(mappingApi.get).mockImplementation(async (id: string) =>
      detail(id, id === 'm-mail' ? ['email'] : ['file']),
    );
    vi.mocked(mappingApi.getDiscovery).mockImplementation(async (id: string) => ({
      mappingId: id,
      discovered: true,
      domains: [
        {
          domain: id === 'm-mail' ? 'email' : 'file',
          collections: 1,
          items: 10,
          bytes: 1024,
          discoveredAt: '2026-09-29T08:05:00Z',
        },
      ],
    }) as never);
    vi.mocked(scopeManifestApi.get).mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] });
    startMock.mockResolvedValue({ id: 'm', status: 'active' } as never);
  });

  async function toCheck(user: ReturnType<typeof userEvent.setup>) {
    await toWhatMoves(user, ['Dropbox', 'Another mail provider']);
    await onTo(user, 'Connect your accounts');
    await screen.findAllByText('Connected as anna@example.nl');
    await onTo(user, 'Where does it go?');
    await user.click(setUp());
  }

  it('sets up one paused migration per pair of accounts, for the new person, as it leaves Where does it go?', async () => {
    const user = userEvent.setup();
    renderAt();
    await toCheck(user);
    expect(await screen.findByRole('heading', { level: 2, name: 'Check, then start' })).toHaveFocus();
    expect(personMock).toHaveBeenCalledWith({ displayName: 'Anna Jansen', email: null });
    expect(createMock).toHaveBeenCalledTimes(2);
    expect(createMock).toHaveBeenCalledWith({
      name: 'Anna Jansen — example.nl to Soverin',
      sourceType: 'imap',
      targetType: 'soverin',
      sourceConnectionId: 'c-mail',
      targetConnectionId: 'c-soverin',
      sourceConfig: { username: 'anna@example.nl' },
      targetConfig: { username: 'anna@example.nl', password: '' },
      syncConfig: { domains: ['email'] },
      // Made for the person (0174 §8.2): the door's guard and its save read it.
      forPerson: 'p-new',
    });
    // Dropbox's Paper docs in the format chosen on *What moves?*.
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Anna Jansen — Dropbox to Nextcloud',
        sourceType: 'dropbox',
        sourceConfig: { username: 'anna@example.nl', nativeFilePolicies: { paper: 'markdown' } },
        syncConfig: { domains: ['file'] },
      }),
    );
    expect(addToPersonMock).toHaveBeenCalledWith('p-new', 'm-mail');
    expect(addToPersonMock).toHaveBeenCalledWith('p-new', 'm-files');
    expect(screen.getByText('Everything is set up. Nothing is copied until you press Start.')).toBeInTheDocument();
    // What is made cannot be unmade by going back.
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
  });

  it('starts every migration with one press once each count is in, and lands on the person’s page', async () => {
    const user = userEvent.setup();
    renderAt();
    await toCheck(user);
    await screen.findByRole('heading', { level: 3, name: 'Email: example.nl → Soverin' });
    expect(screen.getByRole('heading', { level: 3, name: 'Files: Dropbox → Nextcloud' })).toBeInTheDocument();
    const start = screen.getByRole('button', { name: 'Start' });
    await vi.waitFor(() => expect(start).toBeEnabled());
    await user.click(start);
    expect(startMock).toHaveBeenCalledWith('m-mail');
    expect(startMock).toHaveBeenCalledWith('m-files');
    expect(await screen.findByText('The person’s page')).toBeInTheDocument();
  });

  it('says the limits on the check screen, once for all it sets up (2026-12-23)', async () => {
    const user = userEvent.setup();
    renderAt();
    await toCheck(user);
    const list = (await screen.findByRole('heading', { level: 3, name: 'Limits' })).closest('section')!;
    expect([...list.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      STRINGS.en['limits.file'].replace('{size}', '10 GB'),
      STRINGS.en['limits.trashAndSpam'],
      STRINGS.en['limits.migrations'].replace('{n}', '12'),
      STRINGS.en['limits.turns'].replace('{n}', '2'),
    ]);
    expect(startMock).not.toHaveBeenCalled();
  });

  it('sets up only the last 90 days where that was chosen, and says it on the check screen', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Dropbox', 'Another mail provider']);
    await user.click(screen.getByRole('radio', { name: 'Only the last 90 days' }));
    await onTo(user, 'Connect your accounts');
    await screen.findAllByText('Connected as anna@example.nl');
    await onTo(user, 'Where does it go?');
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
    expect(createMock).toHaveBeenCalledTimes(2);
    for (const domains of [['email'], ['file']]) {
      expect(createMock).toHaveBeenCalledWith(expect.objectContaining({ syncConfig: { domains }, recentOnly: true }));
    }
    expect(document.querySelector('[data-recent-only]')).toHaveTextContent('Only the last 90 days');
  });

  it('sends nothing of the window for everything, the default, and says nothing of it', async () => {
    const user = userEvent.setup();
    renderAt();
    await toCheck(user);
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
    for (const [input] of createMock.mock.calls) expect(input).not.toHaveProperty('recentOnly');
    expect(document.querySelector('[data-recent-only]')).toBeNull();
  });

  it('lets the format be chosen under the count that names what stays behind, and asks no tick after (0189 T13, F14)', async () => {
    // The files migration was set up with its Paper docs left behind, and the
    // count names two of them.
    let counted = { discoveredAt: '2026-09-29T08:05:00Z', refusedNative: { paper: 2 } as Record<string, number> };
    vi.mocked(mappingApi.get).mockImplementation(async (id: string) =>
      id === 'm-mail'
        ? detail(id, ['email'])
        : ({
            ...detail(id, ['file']),
            sourceType: 'dropbox',
            sourceConfig: { nativeFilePolicies: { paper: 'refuse' } },
          } as Mapping),
    );
    vi.mocked(mappingApi.getDiscovery).mockImplementation(async (id: string) => ({
      mappingId: id,
      discovered: true,
      domains: [
        id === 'm-mail'
          ? { domain: 'email' as const, collections: 1, items: 10, bytes: 1024, discoveredAt: '2026-09-29T08:05:00Z' }
          : { domain: 'file' as const, collections: 1, items: 10, bytes: 1024, ...counted },
      ],
    }) as never);
    vi.mocked(mappingApi.setNativeFilePolicies).mockImplementation(async (id, nativeFilePolicies) => ({
      id,
      sourceConfig: { nativeFilePolicies: { ...nativeFilePolicies } },
      updatedAt: '2026-09-29T08:10:00Z',
    }));
    const user = userEvent.setup();
    renderAt();
    await toCheck(user);
    const filesCard = (await screen.findByRole('heading', { level: 3, name: 'Files: Dropbox → Nextcloud' })).closest(
      'section',
    )!;

    // The sentence that says to choose, the chooser under it, and the tick.
    const paper = await within(filesCard).findByLabelText('Dropbox Paper docs');
    expect(paper).toHaveValue('refuse');
    expect(within(filesCard).getByRole('checkbox', { name: /will not be copied/ })).not.toBeChecked();
    const start = screen.getByRole('button', { name: 'Start' });
    expect(start).toBeDisabled();
    // The mail migration has nothing to choose.
    const mailCard = screen.getByRole('heading', { level: 3, name: 'Email: example.nl → Soverin' }).closest('section')!;
    expect(within(mailCard).queryByRole('combobox')).toBeNull();

    await user.selectOptions(paper, 'markdown');
    counted = { discoveredAt: '2026-09-29T08:11:00Z', refusedNative: {} };
    await user.click(within(filesCard).getByRole('button', { name: 'Save this format' }));

    expect(mappingApi.setNativeFilePolicies).toHaveBeenCalledWith('m-files', { paper: 'markdown' });
    // Counted again, for the files migration alone.
    await vi.waitFor(() => expect(vi.mocked(mappingApi.discover).mock.calls.filter(([id]) => id === 'm-files')).toHaveLength(2));
    expect(vi.mocked(mappingApi.discover).mock.calls.filter(([id]) => id === 'm-mail')).toHaveLength(1);
    // The new count names nothing, so no tick is asked and Start opens.
    await vi.waitFor(() => expect(start).toBeEnabled(), { timeout: 4000 });
    expect(within(filesCard).queryByRole('checkbox', { name: /will not be copied/ })).toBeNull();
    expect(within(filesCard).getByLabelText('Dropbox Paper docs')).toHaveValue('markdown');
    expect(startMock).not.toHaveBeenCalled();
  });

  it('says a refused set-up under Set up, and asks again only for what was not made', async () => {
    createMock.mockImplementation(async (input) => {
      if (input.targetType === 'nextcloud') throw new Error('The Nextcloud said no');
      return { id: 'm-mail' } as never;
    });
    const user = userEvent.setup();
    renderAt();
    await toCheck(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not set up: Files: Dropbox → Nextcloud.');
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();

    createMock.mockClear();
    createMock.mockResolvedValue({ id: 'm-files' } as never);
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith(expect.objectContaining({ targetType: 'nextcloud' }));
    // The person was made once.
    expect(personMock).toHaveBeenCalledTimes(1);
  });
});

describe('someone else connects their own accounts, by a link where one reaches (T4, 0108)', () => {
  const createMock = vi.mocked(mappingApi.create);
  const linksMock = vi.mocked(personLinkApi.list);
  const awaitingMock = vi.mocked(personLinkApi.awaiting);
  /** The migration this screen sets up still waits for the person to connect. */
  const WAITS = [
    {
      mappingId: 'm-cal',
      then: 'review_and_start' as const,
      waitsFor: [{ role: 'source' as const, way: 'sign-in' as const, account: 'anna@gmail.com' }],
    },
  ];
  const SOVERIN = account({ id: 'c-soverin', role: 'target', kind: 'soverin', displayName: 'Anna Soverin', knownValues: { username: 'anna@soverin.net' } });

  beforeEach(() => {
    vi.mocked(createPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    vi.mocked(addMigrationToPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    createMock.mockResolvedValue({ id: 'm-cal' } as never);
    vi.mocked(mappingApi.discover).mockResolvedValue({} as never);
    vi.mocked(mappingApi.get).mockResolvedValue({
      id: 'm-cal', tenantId: 't1', name: 'm-cal', sourceType: 'google', targetType: 'soverin', status: 'paused',
      mode: 'mirror', syncConfig: { domains: ['calendar', 'contact'] }, sourceConfig: {}, targetConfig: {},
      domainStatus: [], createdAt: '2026-09-29T08:00:00Z', updatedAt: '2026-09-29T08:00:00Z',
    } as never);
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue({
      mappingId: 'm-cal', discovered: true,
      domains: [
        { domain: 'calendar', collections: 2, items: 2000, discoveredAt: '2026-09-29T08:05:00Z' },
        { domain: 'contact', collections: 1, items: 612, discoveredAt: '2026-09-29T08:05:00Z' },
      ],
    } as never);
    vi.mocked(scopeManifestApi.get).mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] });
    linksMock.mockResolvedValue([]);
    awaitingMock.mockResolvedValue(WAITS);
  });

  /** A new person whose accounts they sign in to themselves, leaving the given tiles. */
  async function someoneElse(user: ReturnType<typeof userEvent.setup>, tiles: string[]) {
    await user.type(await screen.findByLabelText('Name'), 'Anna Jansen');
    await user.click(screen.getByRole('radio', { name: 'They do, with a link' }));
    await user.click(next());
    for (const tile of tiles) await user.click(screen.getByRole('checkbox', { name: new RegExp(`^${tile}`) }));
    await user.click(next());
    await screen.findByRole('heading', { level: 2, name: 'What moves?' });
  }

  it('asks who signs in, and says a link reaches their own accounts', async () => {
    renderAt();
    expect(await screen.findByRole('radio', { name: 'I do' })).toBeChecked();
    expect(screen.getByText(/They connect their own accounts, so their passwords never reach you/)).toBeInTheDocument();
    // A question of its own, said on screen (the UX sweep, 2026-10-17): with
    // its legend for screen readers only, *I do* read as one more person to pick.
    const question = screen.getByRole('group', { name: 'Who signs in to the accounts?' });
    const legend = within(question).getByText('Who signs in to the accounts?');
    expect(legend).toBeVisible();
    expect(legend).not.toHaveClass('sr-only');
  });

  // *Zij zelf, met een link* stood on a screen that had just asked for one
  // name. Dutch has no *they* for one person, so it read as *she herself* or as
  // several people. The owner, 2026-12-27: *"Use the name"* (workplan 0189 T8,
  // question 9). English has a *they* for one person and keeps its words.
  describe('the choice names the person, in Dutch', () => {
    const drawn = (who: { personId: string | null; name: string; someoneElse: boolean }, locale: 'nl' | 'en' = 'nl') => {
      window.localStorage.setItem('ownpace.locale', locale);
      return render(
        <LocaleProvider>
          <WhoStep
            people={[{ id: 'p-bram', displayName: 'Bram' }] as never}
            peopleFailed={false}
            who={who}
            onWho={() => undefined}
          />
        </LocaleProvider>,
      );
    };
    afterEach(() => window.localStorage.removeItem('ownpace.locale'));
    const REST = 'verbindt de eigen accounts zelf, zodat u de wachtwoorden nooit in handen krijgt. Waar geen link werkt, meldt u zich samen aan.';

    it('with the name that was typed', () => {
      drawn({ personId: null, name: ' Anna ', someoneElse: true });
      expect(screen.getByRole('radio', { name: 'Anna zelf, met een link' })).toBeChecked();
      expect(screen.getByText(`Anna ${REST}`)).toBeInTheDocument();
    });

    it('with the name of somebody picked from the list', () => {
      drawn({ personId: 'p-bram', name: '', someoneElse: false });
      expect(screen.getByRole('radio', { name: 'Bram zelf, met een link' })).toBeInTheDocument();
      expect(screen.getByText(`Bram ${REST}`)).toBeInTheDocument();
    });

    it('and as that person until there is a name', () => {
      drawn({ personId: null, name: '', someoneElse: false });
      expect(screen.getByRole('radio', { name: 'Die persoon zelf, met een link' })).toBeInTheDocument();
      expect(screen.getByText(`Die persoon ${REST}`)).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/Zij zelf|hun eigen accounts/);
    });

    it('English keeps its words, with a name or without', () => {
      drawn({ personId: null, name: 'Anna', someoneElse: true }, 'en');
      expect(screen.getByRole('radio', { name: 'They do, with a link' })).toBeChecked();
      expect(screen.getByText(/^They connect their own accounts, so their passwords never reach you/)).toBeInTheDocument();
    });

    // *Hun adres bij Google* and *Typ eerst hun adres.* stood under a line
    // that had just said the person's name (F38). The screen knows the name,
    // so the field and the reason its button waits say it.
    it('and so do the address a link is for, and the reason its button waits', () => {
      window.localStorage.setItem('ownpace.locale', 'nl');
      const accounts = {
        saved: [],
        loading: false,
        failed: false,
        personName: 'Anna',
        choice: () => 'new',
        signed: () => undefined,
        keep: () => undefined,
        choose: () => undefined,
        // The address typed for a link is kept with the accounts (0189 T11).
        values: () => ({}),
        onValues: () => () => undefined,
      } as unknown as Accounts;
      render(
        <LocaleProvider>
          <QueryClientProvider client={new QueryClient()}>
            <MemoryRouter>
              <ConnectStep
                needs={[{ provider: 'google', card: 'google', types: ['calendar'] }]}
                accounts={accounts}
                someoneElse
                byLink={() => true}
              />
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );
      expect(screen.getByText('Anna verbindt zelf, met een link die u op het laatste scherm maakt.')).toBeInTheDocument();
      expect(screen.getByLabelText('Het adres van Anna bij Google')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Adres bewaren' })).toHaveAccessibleDescription('Typ eerst het adres van Anna.');
      expect(document.body.textContent).not.toMatch(/\bhun adres\b|van die persoon/i);
    });
  });

  it('asks for their Google address in place of a sign-in, and signs in together where no link reaches', async () => {
    addMock.mockResolvedValue({ ok: false, id: 'c-google', reason: 'No credential yet' });
    const user = userEvent.setup();
    renderAt();
    await someoneElse(user, ['Google']);
    await onTo(user, 'Connect your accounts');
    // Calendars, contacts and tasks by link; mail and files, whose scopes
    // this deployment has not declared, together (the narrow default).
    expect(await screen.findByText('Anna Jansen connects it themselves, with a link you make on the last screen.')).toBeInTheDocument();
    expect(screen.getByText('A link cannot be used for Gmail. Sign in there together with Anna Jansen.')).toBeInTheDocument();
    expect(screen.getByText('A link cannot be used for Google Drive. Sign in there together with Anna Jansen.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Connect with Google' })).toHaveLength(2);

    const save = screen.getByRole('button', { name: 'Save the email address' });
    expect(save).toHaveAccessibleDescription('Type their email address first.');
    await user.type(screen.getByLabelText('Their email address at Google'), 'anna@gmail.com');
    await user.click(save);
    expect(addMock).toHaveBeenCalledWith({
      role: 'source',
      type: 'google',
      displayName: 'Anna Jansen · Google account',
      values: { username: 'anna@gmail.com' },
    });
    expect(await screen.findByText('By link: anna@gmail.com')).toBeInTheDocument();
  });

  it('saves their iCloud and their own Soverin account without a password, for them to type with the link (0174 §8.1)', async () => {
    const forPersonMock = vi.mocked(connectionsApi.addForPerson);
    forPersonMock.mockResolvedValueOnce({ id: 'c-icloud' }).mockResolvedValueOnce({ id: 'c-soverin' });
    createMock.mockResolvedValue({ id: 'm-mail' } as never);
    // The migration this case sets up is the one that waits for them.
    awaitingMock.mockResolvedValue([{ ...WAITS[0]!, mappingId: 'm-mail' }]);
    const user = userEvent.setup();
    renderAt();
    await someoneElse(user, ['Apple']);
    const apple = screen.getByRole('group', { name: 'From Apple iCloud' });
    for (const face of ['Calendars', 'Contacts', 'Tasks Experimental']) {
      const box = within(apple).queryByRole('checkbox', { name: face });
      if (box) await user.click(box);
    }
    await onTo(user, 'Connect your accounts');

    // A password source: its account, and no password box. The person is made
    // when the first account is saved for them.
    const icloud = (await screen.findByText(/types the password themselves/)).closest('[data-for-person]') as HTMLElement;
    expect(within(icloud).getByText('Anna Jansen types the password themselves, on the page your link opens. It never reaches you.')).toBeInTheDocument();
    expect(within(icloud).queryByLabelText(/password/i)).not.toBeInTheDocument();
    const saveIcloud = within(icloud).getByRole('button', { name: 'Save for Anna Jansen' });
    expect(saveIcloud).toHaveAccessibleDescription('Fill in the server and the account first.');
    for (const box of within(icloud).getAllByRole('textbox')) await user.type(box, 'anna@icloud.invalid');
    await user.click(saveIcloud);
    expect(vi.mocked(createPerson)).toHaveBeenCalledTimes(1);
    expect(forPersonMock).toHaveBeenCalledWith({
      role: 'source',
      type: 'apple',
      displayName: 'Anna Jansen · Apple account (iCloud)',
      values: { username: 'anna@icloud.invalid' },
      forPerson: 'p-new',
    });
    expect(await screen.findByText('By link: anna@icloud.invalid')).toBeInTheDocument();

    // The destination: whose is it? Theirs is saved with its server and account.
    await onTo(user, 'Where does it go?');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Where email goes' }), 'new:soverin');
    const soverin = screen.getByRole('heading', { level: 3, name: 'Add Soverin' }).closest('section')!;
    const whose = within(soverin).getByRole('group', { name: 'Whose account is Soverin?' });
    expect(within(whose).getByRole('radio', { name: 'Mine, or the organisation’s: I connect it' })).toBeChecked();
    await user.click(within(whose).getByRole('radio', { name: 'Anna Jansen’s own: they connect it with the link' }));
    expect(within(soverin).queryByLabelText(/^Password/)).not.toBeInTheDocument();
    const theirs = soverin.querySelector('[data-for-person]') as HTMLElement;
    for (const box of within(theirs).getAllByRole('textbox')) {
      if ((box as HTMLInputElement).value === '') await user.type(box, 'anna@soverin.invalid');
    }
    await user.click(within(theirs).getByRole('button', { name: 'Save for Anna Jansen' }));
    expect(forPersonMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ role: 'target', type: 'soverin', forPerson: 'p-new' }),
    );
    expect(Object.keys(forPersonMock.mock.calls[1]![0].values)).not.toContain('password');
    // Made once, whoever asked first.
    expect(vi.mocked(createPerson)).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Anna Jansen connects it themselves, with a link you make on the last screen.')).toBeInTheDocument();

    // Set up: the migration names both, and the link asks for both accounts.
    await user.click(setUp());
    await pastTheAddressStep(user);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ sourceConnectionId: 'c-icloud', targetConnectionId: 'c-soverin' }),
    );
    expect(
      await screen.findByText(/^The link asks Anna Jansen for 2 accounts: Apple iCloud \(anna@icloud\.invalid\) and Soverin \(anna@soverin\.invalid\)\.$/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
  });

  it('leaves Infomaniak’s sync user name to the person when saved for them, as the door does (0174 §5.2, D2)', async () => {
    const forPersonMock = vi.mocked(connectionsApi.addForPerson);
    forPersonMock.mockResolvedValueOnce({ id: 'c-icloud' }).mockResolvedValueOnce({ id: 'c-infomaniak' });
    const user = userEvent.setup();
    renderAt();
    await someoneElse(user, ['Apple']);
    const apple = screen.getByRole('group', { name: 'From Apple iCloud' });
    for (const face of ['Calendars', 'Contacts', 'Tasks Experimental']) {
      const box = within(apple).queryByRole('checkbox', { name: face });
      if (box) await user.click(box);
    }
    await onTo(user, 'Connect your accounts');
    const icloud = (await screen.findByText(/types the password themselves/)).closest('[data-for-person]') as HTMLElement;
    for (const box of within(icloud).getAllByRole('textbox')) await user.type(box, 'anna@icloud.invalid');
    await user.click(within(icloud).getByRole('button', { name: 'Save for Anna Jansen' }));
    await screen.findByText('By link: anna@icloud.invalid');

    await onTo(user, 'Where does it go?');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Where email goes' }), 'new:infomaniak');
    const infomaniak = screen.getByRole('heading', { level: 3, name: 'Add Infomaniak' }).closest('section')!;
    await user.click(within(infomaniak).getByRole('radio', { name: 'Anna Jansen’s own: they connect it with the link' }));
    const theirs = infomaniak.querySelector('[data-for-person]') as HTMLElement;
    // Every server and account but the sync user name, which only Anna can read.
    const syncUser = within(theirs).getByLabelText('Username');
    for (const box of within(theirs).getAllByRole('textbox')) {
      if (box !== syncUser && (box as HTMLInputElement).value === '') await user.type(box, 'anna@infomaniak.invalid');
    }
    const save = within(theirs).getByRole('button', { name: 'Save for Anna Jansen' });
    expect(save).toBeEnabled();
    await user.click(save);
    expect(forPersonMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ role: 'target', type: 'infomaniak', forPerson: 'p-new' }),
    );
    expect(Object.keys(forPersonMock.mock.calls[1]![0].values)).not.toContain('username');
  });

  it('chooses none of the saved accounts for somebody else, since one may be the starter’s own', async () => {
    listMock.mockResolvedValue([account({ knownValues: { username: 'me@example.nl' } })]);
    const user = userEvent.setup();
    renderAt();
    await someoneElse(user, ['Another mail provider']);
    await onTo(user, 'Connect your accounts');
    expect(await screen.findByRole('radio', { name: 'Anna mail (me@example.nl)' })).not.toBeChecked();
    expect(next()).toBeDisabled();
  });

  async function toCheckByLink(user: ReturnType<typeof userEvent.setup>) {
    listMock.mockResolvedValue([SOVERIN]);
    addMock.mockResolvedValue({ ok: false, id: 'c-google', reason: 'No credential yet' });
    await someoneElse(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const face of ['Email', 'Files', 'Tasks Experimental']) {
      await user.click(within(google).getByRole('checkbox', { name: face }));
    }
    await onTo(user, 'Connect your accounts');
    await user.type(await screen.findByLabelText('Their email address at Google'), 'anna@gmail.com');
    await user.click(screen.getByRole('button', { name: 'Save the email address' }));
    await screen.findByText('By link: anna@gmail.com');
    await onTo(user, 'Where does it go?');
    await user.click(setUp());
    await pastTheAddressStep(user);
  }

  it('offers the link to send in place of the count, and Start waits for their grant', async () => {
    const user = userEvent.setup();
    renderAt();
    await toCheckByLink(user);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ sourceType: 'google', sourceConnectionId: 'c-google', sourceConfig: { username: 'anna@gmail.com' } }),
    );
    expect(await screen.findByText(/Waiting for Anna Jansen to connect/)).toBeInTheDocument();
    // ONE link for the person (ADR-0035, amended 2026-09-29), not one per
    // migration: the migration waits on it by name.
    expect(screen.getAllByRole('button', { name: 'Create link' })).toHaveLength(1);
    expect(screen.getByText('Its status and counts appear here once Anna Jansen has connected through the link above.')).toBeInTheDocument();
    expect(linksMock).toHaveBeenCalledWith(expect.any(String));
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    // Nothing of theirs is counted, so nothing could be started yet, and a
    // grant starts nothing of a move that does not run (start when granted,
    // the owner's answer of 2026-10-03): the sentence says where to start.
    expect(screen.getByText('You can start once Anna Jansen has connected and a count is in.')).toBeInTheDocument();
    expect(
      screen.getByText(/Anna Jansen's page keeps these migrations: once they have connected, start each one from its Details/),
    ).toBeInTheDocument();
    // The way out, without its line: the sentence above already says where they wait.
    expect(screen.getByRole('link', { name: 'Not now' })).toHaveAttribute('href', '/people/p-new');
    expect(screen.queryByText("They stay set up and paused on Anna Jansen's page.")).not.toBeInTheDocument();
  });

  const USED = {
    id: 'l1',
    purpose: 'grant' as const,
    state: 'used' as const,
    createdAt: '2026-09-29T08:00:00Z',
    createdBy: 'owner',
    expiresAt: '2026-10-06T08:00:00Z',
    usedAt: '2026-09-29T08:10:00Z',
    revokedAt: null,
  };

  it('shows the count once their link was used, and Start goes', async () => {
    linksMock.mockResolvedValue([]);
    vi.mocked(personLinkApi.issue).mockResolvedValue({
      id: 'l1',
      purpose: 'grant',
      url: 'https://ownpace.test/grant/p.l1.secret',
      expiresAt: USED.expiresAt,
      expiryDays: 7,
      distribution: 'Send this link to the person yourself.',
    });
    const user = userEvent.setup();
    renderAt();
    await toCheckByLink(user);
    // The link is made here, and the next read finds it used.
    linksMock.mockResolvedValue([USED]);
    // The tick before the button (0176 T8).
    await user.click(await screen.findByRole('checkbox', { name: /I have told Anna Jansen that a link is coming/ }));
    await user.click(await screen.findByRole('button', { name: 'Create link' }));
    await screen.findByText('2,000');
    expect(screen.queryByText(/Waiting for Anna Jansen to connect/)).not.toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled());
  });

  // THE ONE LINK is never used up (workplan 0176 T4): it stays the person's
  // page. So the screen reads what still waits for them, and goes on once
  // none of the migrations it set up does.
  const ONE = {
    id: 'l1',
    purpose: 'one' as const,
    state: 'live' as const,
    createdAt: '2026-09-29T08:00:00Z',
    createdBy: 'owner',
    expiresAt: '2026-12-28T08:00:00Z',
    asksUntil: '2026-10-29T08:00:00Z',
    usedAt: null,
    revokedAt: null,
  };
  const ONE_MADE = {
    id: 'l1',
    purpose: 'one' as const,
    url: 'https://ownpace.test/link/p.l1.secret',
    expiresAt: ONE.expiresAt,
    asksUntil: ONE.asksUntil,
    expiryDays: 30,
    distribution: 'Send this link to the person yourself.',
  };

  it('shows the count once every account is connected through the one link, which stays live', async () => {
    vi.mocked(personLinkApi.issue).mockResolvedValue(ONE_MADE);
    const user = userEvent.setup();
    renderAt();
    await toCheckByLink(user);
    expect(await screen.findByText(/Waiting for Anna Jansen to connect/)).toBeInTheDocument();
    expect(awaitingMock).toHaveBeenCalledWith('p-new');
    // The link is made here; the next read finds it live, and nothing waits.
    linksMock.mockResolvedValue([ONE]);
    awaitingMock.mockResolvedValue([]);
    await user.click(await screen.findByRole('checkbox', { name: /I have told Anna Jansen that a link is coming/ }));
    await user.click(await screen.findByRole('button', { name: 'Create link' }));
    await screen.findByText('2,000');
    expect(screen.queryByText(/Waiting for Anna Jansen to connect/)).not.toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled());
  });

  it('goes on waiting while the one link is live and a migration of this screen still waits', async () => {
    vi.mocked(personLinkApi.issue).mockResolvedValue(ONE_MADE);
    const user = userEvent.setup();
    renderAt();
    await toCheckByLink(user);
    await screen.findByText(/Waiting for Anna Jansen to connect/);
    linksMock.mockResolvedValue([ONE]);
    await user.click(await screen.findByRole('checkbox', { name: /I have told Anna Jansen that a link is coming/ }));
    await user.click(await screen.findByRole('button', { name: 'Create link' }));
    await screen.findByLabelText('The link');
    await vi.waitFor(() => expect(awaitingMock.mock.calls.length).toBeGreaterThan(1));
    expect(screen.getByText(/Waiting for Anna Jansen to connect/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
  });

  it('goes on waiting when what waits could not be read', async () => {
    awaitingMock.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    renderAt();
    await toCheckByLink(user);
    expect(await screen.findByText(/Waiting for Anna Jansen to connect/)).toBeInTheDocument();
    await vi.waitFor(() => expect(awaitingMock).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
  });

  it('does not take a link used before this screen for these migrations’ grant', async () => {
    // A person chosen from the list may have used a link before these
    // migrations were theirs; it granted none of them.
    linksMock.mockResolvedValue([USED]);
    const user = userEvent.setup();
    renderAt();
    await toCheckByLink(user);
    expect(await screen.findByText(/Waiting for Anna Jansen to connect/)).toBeInTheDocument();
    expect(screen.getByText('Its status and counts appear here once Anna Jansen has connected through the link above.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
  });

  it('writes their own new address as waiting for them at Start, and the check says it waits (0168 S1)', async () => {
    linksMock.mockResolvedValue([]);
    vi.mocked(personLinkApi.issue).mockResolvedValue({
      id: 'l1',
      purpose: 'grant',
      url: 'https://ownpace.test/grant/p.l1.secret',
      expiresAt: USED.expiresAt,
      expiryDays: 7,
      distribution: 'Send this link to the person yourself.',
    });
    listMock.mockResolvedValue([SOVERIN]);
    addMock.mockResolvedValue({ ok: false, id: 'c-google', reason: 'No credential yet' });
    const user = userEvent.setup();
    renderAt();
    await someoneElse(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const face of ['Email', 'Files', 'Tasks Experimental']) {
      await user.click(within(google).getByRole('checkbox', { name: face }));
    }
    await onTo(user, 'Connect your accounts');
    await user.type(await screen.findByLabelText('Their email address at Google'), 'anna@gmail.com');
    await user.click(screen.getByRole('button', { name: 'Save the email address' }));
    await screen.findByText('By link: anna@gmail.com');
    await onTo(user, 'Where does it go?');
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(next());
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
    // Only a confirmed row changes anything, and Anna confirms her own on her page.
    expect(
      screen.getByText(
        'anna@gmail.com → anna@soverin.net waits for Anna Jansen to confirm it, and changes nothing until then',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/anna@gmail\.com becomes/)).not.toBeInTheDocument();
    expect(vi.mocked(createAddressChange)).not.toHaveBeenCalled();

    linksMock.mockResolvedValue([USED]);
    // The tick before the button (0176 T8).
    await user.click(await screen.findByRole('checkbox', { name: /I have told Anna Jansen that a link is coming/ }));
    await user.click(await screen.findByRole('button', { name: 'Create link' }));
    const start = screen.getByRole('button', { name: 'Start' });
    await vi.waitFor(() => expect(start).toBeEnabled());
    await user.click(start);
    expect(vi.mocked(createAddressChange)).toHaveBeenCalledWith({
      oldAddress: 'anna@gmail.com',
      newAddress: 'anna@soverin.net',
      personId: 'p-new',
    });
    expect(vi.mocked(mappingApi.start)).toHaveBeenCalledWith('m-cal');
  });
});

/**
 * START WHEN GRANTED, PER PERSON (ADR-0035's amendment; the owner,
 * 2026-10-03: *"After preflight the start needs to be given at least once, the
 * grant may arrive later"*). With one migration counted and one waiting for
 * the person's link, *Start* goes: it starts the counted one, and the waiting
 * one starts by itself once they connect (`start-when-granted.ts`).
 */
describe('Start once one count is in, and the rest when they connect', () => {
  const plan = (sourceConnectionId: string, provider: PlannedMigration['provider']): PlannedMigration => ({
    provider,
    sourceCard: provider === 'google' ? 'google' : 'imap',
    sourceConnectionId,
    sourceUsername: 'anna@example.org',
    targetCard: 'soverin',
    targetConnectionId: 'c-soverin',
    types: ['calendar'],
  });
  const MAIL = plan('c-imap', 'imap');
  const GOOGLE = plan('c-google', 'google');
  const key = (m: PlannedMigration) => `${m.sourceConnectionId}→${m.targetConnectionId}`;

  beforeEach(() => {
    vi.mocked(mappingApi.start).mockReset().mockResolvedValue({} as never);
    vi.mocked(mappingApi.discover).mockResolvedValue({} as never);
    vi.mocked(mappingApi.get).mockResolvedValue({
      id: 'm-mail', tenantId: 't1', name: 'm-mail', sourceType: 'imap', targetType: 'soverin', status: 'paused',
      mode: 'mirror', syncConfig: { domains: ['calendar'] }, sourceConfig: {}, targetConfig: {},
      domainStatus: [], createdAt: '2026-10-03T08:00:00Z', updatedAt: '2026-10-03T08:00:00Z',
    } as never);
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue({
      mappingId: 'm-mail',
      discovered: true,
      domains: [{ domain: 'calendar', collections: 1, items: 40, discoveredAt: '2026-10-03T08:05:00Z' }],
    } as never);
    vi.mocked(scopeManifestApi.get).mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] });
    vi.mocked(personLinkApi.list).mockResolvedValue([]);
  });

  const renderCheck = (planned: PlannedMigration[], onStarted = vi.fn()) =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <CheckStep
            planned={planned}
            made={{
              personId: 'p-anna',
              migrations: { [key(MAIL)]: { id: 'm-mail' }, [key(GOOGLE)]: { id: 'm-google' } },
            }}
            titles={{ [key(MAIL)]: 'Old mail to Soverin', [key(GOOGLE)]: 'Google to Soverin' }}
            onStarted={onStarted}
            personName="Anna Jansen"
            awaitsGrant={(m) => m.provider === 'google'}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

  it('starts the counted one, and says the one waiting for the link starts by itself', async () => {
    const onStarted = vi.fn();
    const user = userEvent.setup();
    renderCheck([MAIL, GOOGLE], onStarted);

    expect(await screen.findByText('Once you have started, it starts by itself when Anna Jansen connects.')).toBeInTheDocument();
    const start = screen.getByRole('button', { name: 'Start' });
    await vi.waitFor(() => expect(start).toBeEnabled());
    await user.click(start);

    await vi.waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(vi.mocked(mappingApi.start).mock.calls).toEqual([['m-mail']]);
  });

  it('waits for a count when everything waits for the link', async () => {
    renderCheck([GOOGLE]);
    expect(await screen.findByText('You can start once Anna Jansen has connected and a count is in.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    expect(screen.queryByText(/starts by itself/)).not.toBeInTheDocument();
  });
});

/**
 * WHAT MIGRATES, FOR EACH SOURCE (workplan 0013, 2026-10-16). The check screen
 * shows the manifest's rows for the families of the cards it set up. Email,
 * Calendar and Contacts used to be shown to every source, so a Dropbox
 * migration was told its mail would move; and an Apple card had no family at
 * all, so once those rows named theirs it would have been told nothing.
 */
describe('what migrates, for each source on the check screen', () => {
  const plan = (provider: PlannedMigration['provider'], sourceCard: string, types: PlannedMigration['types']): PlannedMigration => ({
    provider,
    sourceCard,
    sourceConnectionId: `c-${sourceCard}`,
    sourceUsername: 'anna@example.org',
    targetCard: 'nextcloud',
    targetConnectionId: 'c-nextcloud',
    types,
  });
  const key = (m: PlannedMigration) => `${m.sourceConnectionId}→${m.targetConnectionId}`;

  beforeEach(() => {
    vi.mocked(mappingApi.discover).mockResolvedValue({} as never);
    vi.mocked(mappingApi.get).mockResolvedValue({
      id: 'm-1', tenantId: 't1', name: 'm-1', sourceType: 'dropbox', targetType: 'nextcloud', status: 'paused',
      mode: 'mirror', syncConfig: { domains: ['file'] }, sourceConfig: {}, targetConfig: {},
      domainStatus: [], createdAt: '2026-10-16T08:00:00Z', updatedAt: '2026-10-16T08:00:00Z',
    } as never);
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue({ mappingId: 'm-1', discovered: false, domains: [] } as never);
    // The manifest the server serves, through the schema the client reads it
    // with, so the rows and their families are the real ones.
    vi.mocked(scopeManifestApi.get).mockResolvedValue(ScopeManifestSchema.parse(SCOPE_MANIFEST));
    vi.mocked(personLinkApi.list).mockResolvedValue([]);
  });

  const renderCheck = (one: PlannedMigration | ReadonlyArray<PlannedMigration>) => {
    const all: ReadonlyArray<PlannedMigration> = 'provider' in one ? [one] : one;
    return render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <CheckStep
            planned={all}
            made={{ personId: 'p-anna', migrations: Object.fromEntries(all.map((m, i) => [key(m), { id: `m-${i + 1}` }])) }}
            titles={Object.fromEntries(all.map((m) => [key(m), `Anna to Nextcloud from ${m.sourceCard}`]))}
            onStarted={vi.fn()}
            personName="Anna Jansen"
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  const panel = () => screen.findByRole('region', { name: STRINGS.en['scope.title'] });

  it('tells a Dropbox migration about its files, and not about mail', async () => {
    renderCheck(plan('dropbox', 'dropbox', ['file']));
    const rows = within(await panel());
    expect(await rows.findByText(/— Files and folders\./)).toBeInTheDocument();
    expect(rows.queryByText(/Every folder but Trash and Spam/)).not.toBeInTheDocument();
    expect(rows.queryByText('Calendar')).not.toBeInTheDocument();
    expect(rows.queryByText('Mail without a message identifier')).not.toBeInTheDocument();
  });

  it('tells an Apple migration about its mail and its Reminders', async () => {
    renderCheck(plan('apple', 'apple', ['email', 'task']));
    const rows = within(await panel());
    expect(await rows.findByText(/Every folder but Trash and Spam/)).toBeInTheDocument();
    expect(rows.getByText(/upgraded Apple Reminders cannot be read/)).toBeInTheDocument();
    expect(rows.queryByText(/Microsoft To Do:/)).not.toBeInTheDocument();
  });

  it('tells an IMAP migration about its mail, and not about calendars, contacts, tasks or files', async () => {
    // An IMAP server holds mail only (2026-10-16); the card shared Apple's
    // family and was shown Apple's calendar, contacts and Reminders rows.
    renderCheck(plan('imap', 'imap', ['email']));
    const rows = within(await panel());
    expect(await rows.findByText(/Every folder but Trash and Spam/)).toBeInTheDocument();
    expect(rows.getByText('Mail without a message identifier')).toBeInTheDocument();
    for (const item of ['Calendar', 'Contacts', 'Tasks', 'Files']) {
      expect(rows.queryByText(item), item).not.toBeInTheDocument();
    }
    expect(rows.queryByText(/upgraded Apple Reminders cannot be read/)).not.toBeInTheDocument();
  });

  it('tells a Microsoft migration about Microsoft To Do', async () => {
    renderCheck(plan('microsoft', 'microsoft', ['email', 'task']));
    const rows = within(await panel());
    expect(await rows.findByText(/Microsoft To Do:/)).toBeInTheDocument();
    expect(rows.queryByText(/Google Tasks:/)).not.toBeInTheDocument();
  });

  it('tells a Google calendar-and-contacts migration nothing about mail, files or tasks, under What is copied', async () => {
    // Narrowed by family alone, it was told its mail, Drive and Google Tasks
    // would move, and that its Docs are converted (the UX sweep, 2026-10-17).
    renderCheck(plan('google', 'google', ['calendar', 'contact']));
    const region = await panel();
    const rows = within(region);
    expect(await rows.findByText(/Events, repeating ones included/)).toBeInTheDocument();
    expect(rows.getByText('Contacts')).toBeInTheDocument();
    expect(rows.queryByText(/Every folder but Trash and Spam/)).not.toBeInTheDocument();
    expect(rows.queryByText('Google-native files')).not.toBeInTheDocument();
    expect(rows.queryByText('Mail without a message identifier')).not.toBeInTheDocument();
    expect(rows.queryByText(/Google Tasks:/)).not.toBeInTheDocument();
    expect(rows.queryByText(/Google Drive: files and folders/)).not.toBeInTheDocument();
    // What does not migrate from Google is said whatever was ticked.
    expect(rows.getByText('Google Keep')).toBeInTheDocument();
    // Under its heading, as on Review and start.
    const heading = screen.getByRole('heading', { level: 3, name: 'What is copied' });
    expect(heading.closest('section')).toContainElement(region);
  });

  it('tells a Google calendar migration beside a Dropbox one nothing about Drive', async () => {
    // Narrowed by every family and every ticked type at once, Dropbox's files
    // let Google's Drive rows through: a Google migration that carries no
    // files was told about Drive, its documents and their versions (the
    // review of the UX sweep, 2026-10-17). Each migration is narrowed on its own.
    renderCheck([plan('google', 'google', ['calendar']), plan('dropbox', 'dropbox', ['file'])]);
    const rows = within(await panel());
    expect(await rows.findByText(/Events, repeating ones included/)).toBeInTheDocument();
    expect(rows.getByText(/— Files and folders\./)).toBeInTheDocument();
    expect(rows.queryByText(/Google Drive: files and folders/)).not.toBeInTheDocument();
    expect(rows.queryByText('Google-native files')).not.toBeInTheDocument();
    expect(rows.queryByText('Single files shared with you in Drive')).not.toBeInTheDocument();
    expect(rows.queryByText('Two files with the same name in one folder')).not.toBeInTheDocument();
    // A file's versions and comments stay behind at Dropbox too, and that row
    // is the Dropbox migration's (workplan 0189 T18, small finding c). It was
    // Google Drive's alone, and this case held that it was not shown.
    expect(rows.getByText('Earlier versions and comments')).toBeInTheDocument();
    // Google's own rows about no data type in particular still stand.
    expect(rows.getByText('Google Keep')).toBeInTheDocument();
  });

  it('offers Not now, to the person’s page, where the migrations wait set up and paused', async () => {
    renderCheck(plan('dropbox', 'dropbox', ['file']));
    const notNow = await screen.findByRole('link', { name: 'Not now' });
    expect(notNow).toHaveAttribute('href', '/people/p-anna');
    expect(screen.getByText("They stay set up and paused on Anna Jansen's page.")).toBeInTheDocument();
  });
});

/**
 * MAIL THROUGH A COMPANY'S OWN MICROSOFT APP (0153 open question 5; the owner,
 * 2026-10-04: *"go with the recommendations"*). Behind the company question
 * under Microsoft's mail, as Google's domain-wide key is in the account form:
 * an administrator's own Entra app, with application permissions, reads the
 * mail, through Graph or IMAP. The account's sign-in still carries the rest,
 * and a No changes nothing.
 */
describe('mail through a company’s own Microsoft app (0153 open question 5)', () => {
  const createMock = vi.mocked(mappingApi.create);
  const ORG = account({ id: 'c-org', kind: 'o365', displayName: 'Contoso mail app', knownValues: { username: 'info@contoso.example' } });
  // The company's domain comes along: its Soverin account signs in on it, so
  // *Your new address* asks nothing (0168, the owner's decision (b)).
  const SOVERIN = account({ id: 'c-soverin', role: 'target', kind: 'soverin', displayName: 'Contoso Soverin', knownValues: { username: 'info@contoso.example' } });

  /** *What moves?*'s Microsoft section, by its legend. */
  const microsoftSection = () => screen.getByRole('group', { name: /^From Microsoft 365/ });

  it('asks the company question under Microsoft’s mail, and a No changes nothing', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Microsoft 365']);
    const section = microsoftSection();
    const question = within(section).getByRole('group', { name: 'Is this a company account with an administrator?' });
    expect(within(question).getByRole('radio', { name: 'No' })).toBeChecked();
    expect(within(section).queryByRole('radio', { name: /Through your organisation's app/ })).not.toBeInTheDocument();

    await user.click(within(question).getByRole('radio', { name: 'Yes' }));
    expect(within(section).getByRole('radio', { name: 'With the Microsoft sign-in' })).toBeChecked();
    expect(within(section).getByRole('radio', { name: /^Through your organisation's app, with Microsoft Graph/ })).toBeInTheDocument();
    expect(within(section).getByRole('radio', { name: /^Through your organisation's app, with IMAP/ })).toBeInTheDocument();
    expect(within(section).getByText(/That is also how a shared mailbox is read/)).toBeInTheDocument();

    // Chosen, and taken back with a No: still the one sign-in.
    await user.click(within(section).getByRole('radio', { name: /^Through your organisation's app, with Microsoft Graph/ }));
    await user.click(within(question).getByRole('radio', { name: 'No' }));
    await onTo(user, 'Connect your accounts');
    expect(await screen.findByText('Microsoft 365 account')).toBeInTheDocument();
    expect(screen.queryByText('Microsoft 365 (Graph API)')).not.toBeInTheDocument();
  });

  it('asks the company question once: a No on What moves? folds the tenant under More options on the account', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Microsoft 365']);
    const section = microsoftSection();
    expect(within(section).getByRole('radio', { name: 'No' })).toBeChecked();
    await onTo(user, 'Connect your accounts');
    const row = (await screen.findByText('Microsoft 365 account')).closest('li')!;
    expect(
      within(row).queryByRole('group', { name: 'Is this a company account with an administrator?' }),
    ).not.toBeInTheDocument();
    // Still reachable (0068 T3: the question splits the fields and never hides them).
    const more = within(row).getByText('More options').closest('details')!;
    expect(more).not.toHaveAttribute('open');
    expect(within(more).getByRole('textbox', { name: /^Tenant ID/ })).toBeInTheDocument();
  });

  it('asks the company question once: a Yes on What moves? shows the tenant on the account', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Microsoft 365']);
    await user.click(within(microsoftSection()).getByRole('radio', { name: 'Yes' }));
    await onTo(user, 'Connect your accounts');
    const row = (await screen.findByText('Microsoft 365 account')).closest('li')!;
    expect(
      within(row).queryByRole('group', { name: 'Is this a company account with an administrator?' }),
    ).not.toBeInTheDocument();
    const tenant = within(row).getByRole('textbox', { name: /^Tenant ID/ });
    expect(tenant.closest('details')).toBeNull();
    // And the answer stands when the person goes back to look.
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { level: 2, name: 'What moves?' });
    expect(within(microsoftSection()).getByRole('radio', { name: 'Yes' })).toBeChecked();
  });

  it('asks the organisation’s app for the mail, with its tenant in view, and the account for the rest', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Microsoft 365']);
    const section = microsoftSection();
    await user.click(within(section).getByRole('radio', { name: 'Yes' }));
    await user.click(within(section).getByRole('radio', { name: /^Through your organisation's app, with Microsoft Graph/ }));
    await onTo(user, 'Connect your accounts');

    const rows = screen.getAllByRole('listitem');
    const org = rows.find((r) => within(r).queryByText('Microsoft 365 (Graph API)'))!;
    expect(org).toBeDefined();
    expect(within(org).getByText('One sign-in: email')).toBeInTheDocument();
    // The organisation's app IS the company's answer: its fields are shown, not asked about again.
    expect(within(org).getByRole('textbox', { name: /^Tenant ID/ })).toBeInTheDocument();
    expect(within(org).getByRole('textbox', { name: /^Client ID/ })).toBeInTheDocument();
    expect(within(org).getByLabelText(/^Client secret/)).toBeInTheDocument();
    expect(within(org).queryByRole('group', { name: 'Is this a company account with an administrator?' })).not.toBeInTheDocument();
    const account365 = rows.find((r) => within(r).queryByText('Microsoft 365 account'))!;
    expect(within(account365).getByText('One sign-in: calendar, contacts, files, and tasks')).toBeInTheDocument();
  });

  it('takes the saved organisation app as the mail’s account, and sets the mail up through it', async () => {
    listMock.mockResolvedValue([ORG, SOVERIN]);
    vi.mocked(createPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    vi.mocked(addMigrationToPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    createMock.mockResolvedValue({ id: 'm-mail' } as never);
    vi.mocked(mappingApi.discover).mockResolvedValue({} as never);
    vi.mocked(scopeManifestApi.get).mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] });
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Microsoft 365']);
    const section = microsoftSection();
    // Mail alone, through the company's own app with IMAP.
    for (const type of ['Calendar', 'Contacts', 'Files', 'Tasks']) {
      await user.click(within(section).getByRole('checkbox', { name: new RegExp(`^${type}`) }));
    }
    await user.click(within(section).getByRole('radio', { name: 'Yes' }));
    await user.click(within(section).getByRole('radio', { name: /^Through your organisation's app, with IMAP/ }));
    await onTo(user, 'Connect your accounts');
    // One kind whichever way its mail is read: the saved app is offered, and the one is the default.
    expect(await screen.findByRole('radio', { name: 'Contoso mail app (info@contoso.example)' })).toBeChecked();
    await onTo(user, 'Where does it go?');
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: 'oauth2',
        sourceConnectionId: 'c-org',
        targetConnectionId: 'c-soverin',
        sourceConfig: { username: 'info@contoso.example' },
        syncConfig: { domains: ['email'] },
      }),
    );
  });
});

describe('Google’s photos from a Takeout export (0153 open question 5, item 2)', () => {
  /** Files from Dropbox, and two destinations, every account saved. */
  const SAVED = [
    account({ id: 'c-dropbox', kind: 'dropbox', displayName: 'Anna Dropbox', knownValues: { username: 'anna@example.nl' } }),
    account({ id: 'c-soverin', role: 'target', kind: 'soverin', displayName: 'Anna Soverin', knownValues: { username: 'anna@soverin.net' } }),
    account({ id: 'c-cloud', role: 'target', kind: 'nextcloud', displayName: 'Anna Nextcloud', knownValues: { username: 'anna' } }),
  ];
  const createMock = vi.mocked(mappingApi.create);
  const startMock = vi.mocked(mappingApi.start);
  const discoverMock = vi.mocked(mappingApi.discover);

  beforeEach(() => {
    listMock.mockResolvedValue(SAVED);
    vi.mocked(createPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    vi.mocked(addMigrationToPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    createMock.mockImplementation(async (input) => ({ id: input.sourceType === 'archive' ? 'm-photos' : 'm-files' }) as never);
    discoverMock.mockResolvedValue({} as never);
    vi.mocked(mappingApi.get).mockImplementation(
      async (id: string) =>
        ({
          id,
          tenantId: 't1',
          name: id,
          sourceType: 'dropbox',
          targetType: 'nextcloud',
          status: 'paused',
          mode: 'mirror',
          syncConfig: { domains: ['file'] },
          sourceConfig: {},
          targetConfig: {},
          domainStatus: [],
          createdAt: '2026-09-29T08:00:00Z',
          updatedAt: '2026-09-29T08:00:00Z',
        }) as unknown as Mapping,
    );
    vi.mocked(mappingApi.getDiscovery).mockImplementation(async (id: string) => ({
      mappingId: id,
      discovered: true,
      domains: [{ domain: 'file', collections: 1, items: 10, bytes: 1024, discoveredAt: '2026-09-29T08:05:00Z' }],
    }) as never);
    vi.mocked(scopeManifestApi.get).mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] });
    startMock.mockResolvedValue({ id: 'm', status: 'active' } as never);
  });

  /** Google's photos and nothing else of Google's. */
  async function onlyPhotosFromGoogle(user: ReturnType<typeof userEvent.setup>) {
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const type of ['Email', 'Calendar', 'Contacts', 'Files', 'Tasks Experimental']) {
      await user.click(within(google).getByRole('checkbox', { name: type }));
    }
    await user.click(within(google).getByRole('checkbox', { name: 'Photos: from a Takeout export Experimental' }));
  }

  it('asks no sign-in for them, and reads them from a destination whose files can serve the export', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google', 'Dropbox']);
    await onlyPhotosFromGoogle(user);
    await onTo(user, 'Connect your accounts');
    expect(screen.getByText('Photos need no sign-in: they come from the Takeout export.')).toBeInTheDocument();
    await screen.findAllByText('Connected as anna@example.nl');
    await onTo(user, 'Where does it go?');
    const photos = screen.getByRole('combobox', { name: 'Where photos goes' });
    // The files go to a Nextcloud, which serves an export, so the photos follow them.
    expect(photos).toHaveValue('c-cloud');
    expect(within(photos).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Anna Nextcloud (anna)',
      'Add WebDAV',
      'Add Nextcloud',
    ]);
    expect(
      screen.getByText('Read from the folder Takeout in these files, once the export is put there.'),
    ).toBeInTheDocument();
  });

  it('sets them up as an export in the destination’s files, waiting for it, and Start leaves them', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google', 'Dropbox']);
    await onlyPhotosFromGoogle(user);
    await onTo(user, 'Connect your accounts');
    await screen.findAllByText('Connected as anna@example.nl');
    await onTo(user, 'Where does it go?');
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
    expect(createMock).toHaveBeenCalledWith({
      name: 'Anna Jansen — Google Takeout to Nextcloud',
      sourceType: 'archive',
      targetType: 'nextcloud',
      targetConnectionId: 'c-cloud',
      sourceConfig: { username: '', provider: 'google-takeout', path: 'Takeout', where: 'target' },
      targetConfig: { username: 'anna', password: '' },
      syncConfig: { domains: ['file'] },
      // The Dropbox files go to the same Nextcloud, so each gets a folder of
      // its own (0153 open question 5, item 4).
      targetFolderPrefix: 'Google Takeout',
      forPerson: 'p-new',
    });
    expect(vi.mocked(addMigrationToPerson)).toHaveBeenCalledWith('p-new', 'm-photos');
    const waits = screen.getByRole('heading', { level: 3, name: 'Photos: Google Takeout → Nextcloud' }).parentElement!;
    expect(within(waits).getByText('Set up, and waiting for the Takeout export:')).toBeInTheDocument();
    expect(
      within(waits).getByText(
        'When it arrives, put its .zip files, as Google sends them, in the folder Takeout of Nextcloud.',
      ),
    ).toBeInTheDocument();
    expect(within(waits).getByRole('link', { name: 'Google Takeout' })).toHaveAttribute('href', 'https://takeout.google.com');
    const start = screen.getByRole('button', { name: 'Start' });
    await vi.waitFor(() => expect(start).toBeEnabled());
    // There is nothing to count until the export is there, so no count is asked for.
    expect(discoverMock.mock.calls.map(([id]) => id)).not.toContain('m-photos');
    await user.click(start);
    expect(startMock).toHaveBeenCalledWith('m-files');
    expect(startMock).not.toHaveBeenCalledWith('m-photos');
    expect(await screen.findByText('The person’s page')).toBeInTheDocument();
  });

  /**
   * APPLE'S EXPORT, IN APPLE'S WORDS (workplan 0189, small finding s). Under
   * Apple's tile the tick box set up a migration that waited *for the Takeout
   * export*, said *Ask Google for it, with only Google Photos ticked* beside a
   * link to Apple, and named the folder *Takeout*. Somebody who leaves Google
   * and Apple ticks both, and both were sent to that one folder, where the
   * reader refuses two different exports.
   */
  describe('Apple’s export, in Apple’s words (0189, small finding s)', () => {
    /** Apple's export, and nothing else of Apple's. */
    async function onlyTheExportFromApple(user: ReturnType<typeof userEvent.setup>) {
      const apple = screen.getByRole('group', { name: 'From Apple iCloud' });
      for (const box of within(apple).getAllByRole('checkbox')) {
        if ((box as HTMLInputElement).checked) await user.click(box);
      }
      await user.click(within(apple).getByRole('checkbox', { name: /iCloud Drive and photos: from Apple's export/ }));
    }

    it('asks no sign-in for it, and reads it from a folder of its own', async () => {
      const user = userEvent.setup();
      renderAt();
      await toWhatMoves(user, ['Apple iCloud', 'Dropbox']);
      await onlyTheExportFromApple(user);
      await onTo(user, 'Connect your accounts');
      expect(
        screen.getByText("iCloud Drive and photos need no sign-in. They come from Apple's export."),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Takeout/)).not.toBeInTheDocument();
      await screen.findAllByText('Connected as anna@example.nl');
      await onTo(user, 'Where does it go?');
      // Apple's export holds iCloud Drive's files beside the photos, and the row says so.
      const row = screen.getByRole('combobox', { name: 'Where iCloud Drive and photos go' });
      expect(row).toHaveValue('c-cloud');
      expect(
        screen.getByText('Read from the folder Apple-export in these files, once the export is put there.'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Takeout/)).not.toBeInTheDocument();
    });

    it('sets it up in that folder, and the last screen says what to ask Apple for', async () => {
      const user = userEvent.setup();
      renderAt();
      await toWhatMoves(user, ['Apple iCloud', 'Dropbox']);
      await onlyTheExportFromApple(user);
      await onTo(user, 'Connect your accounts');
      await screen.findAllByText('Connected as anna@example.nl');
      await onTo(user, 'Where does it go?');
      await user.click(setUp());
      await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
      expect(createMock).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceType: 'archive',
          sourceConfig: { username: '', provider: 'apple-privacy', path: 'Apple-export', where: 'target' },
        }),
      );
      const waits = screen.getByRole('heading', { level: 3, name: /Apple Data & Privacy → Nextcloud/ }).parentElement!;
      expect(within(waits).getByText("Set up, and waiting for Apple's export:")).toBeInTheDocument();
      expect(within(waits).getByText('Ask Apple for it, with iCloud Drive and iCloud Photos ticked:')).toBeInTheDocument();
      expect(within(waits).getByRole('link', { name: 'Apple Data & Privacy' })).toHaveAttribute(
        'href',
        'https://privacy.apple.com',
      );
      expect(
        within(waits).getByText(
          'When it arrives, put its .zip files, as Apple sends them, in the folder Apple-export of Nextcloud.',
        ),
      ).toBeInTheDocument();
      // And the way to the guide's own part for Apple's export.
      expect(within(waits).getByRole('link', { name: /Asking Apple for its export, step by step/ })).toHaveAttribute(
        'href',
        '/docs/archive#apple-request',
      );
      expect(within(waits).queryByText(/Google|Takeout/)).not.toBeInTheDocument();
    });

    it('with both exports ticked, each is named with its own folder', async () => {
      const user = userEvent.setup();
      renderAt();
      await toWhatMoves(user, ['Google', 'Apple iCloud']);
      await onlyPhotosFromGoogle(user);
      await onlyTheExportFromApple(user);
      await onTo(user, 'Connect your accounts');
      expect(screen.getByText('Photos need no sign-in: they come from the Takeout export.')).toBeInTheDocument();
      expect(
        screen.getByText("iCloud Drive and photos need no sign-in. They come from Apple's export."),
      ).toBeInTheDocument();
      await onTo(user, 'Where does it go?');
      expect(screen.getByRole('combobox', { name: 'Where photos and iCloud Drive go' })).toBeInTheDocument();
      expect(
        screen.getByText('The Google Takeout export is read from the folder Takeout in these files, once it is put there.'),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          'The Apple Data & Privacy export is read from the folder Apple-export in these files, once it is put there.',
        ),
      ).toBeInTheDocument();
      await user.click(setUp());
      await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
      const folders = createMock.mock.calls
        .map(([input]) => input)
        .filter((input) => input.sourceType === 'archive')
        .map((input) => [input.sourceConfig.provider, input.sourceConfig.path]);
      expect(folders).toEqual([
        ['google-takeout', 'Takeout'],
        ['apple-privacy', 'Apple-export'],
      ]);
    });

    it('still says of Google’s the words it had', async () => {
      const user = userEvent.setup();
      renderAt();
      await toWhatMoves(user, ['Google', 'Dropbox']);
      await onlyPhotosFromGoogle(user);
      await onTo(user, 'Connect your accounts');
      await screen.findAllByText('Connected as anna@example.nl');
      await onTo(user, 'Where does it go?');
      expect(screen.getByRole('combobox', { name: 'Where photos goes' })).toBeInTheDocument();
      await user.click(setUp());
      await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
      const waits = screen.getByRole('heading', { level: 3, name: 'Photos: Google Takeout → Nextcloud' }).parentElement!;
      expect(within(waits).getByText('Ask Google for it, with only Google Photos ticked:')).toBeInTheDocument();
      expect(within(waits).getByRole('link', { name: /Asking for a Takeout, step by step/ })).toHaveAttribute(
        'href',
        '/docs/archive#from-the-flow',
      );
    });
  });

  it('ends with Done where the photos are all that moves, and Next waits for the tick alone', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const type of ['Email', 'Calendar', 'Contacts', 'Files', 'Tasks Experimental']) {
      await user.click(within(google).getByRole('checkbox', { name: type }));
    }
    expect(next()).toBeDisabled();
    await user.click(within(google).getByRole('checkbox', { name: 'Photos: from a Takeout export Experimental' }));
    expect(next()).toBeEnabled();
    await onTo(user, 'Connect your accounts');
    expect(next()).toBeEnabled();
    await onTo(user, 'Where does it go?');
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
    // Nothing waits to be started here, so there is no "not now" either.
    expect(screen.queryByRole('link', { name: 'Not now' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('The person’s page')).toBeInTheDocument();
    expect(startMock).not.toHaveBeenCalled();
  });
});

describe('a saved Google Calendar or Contacts account, on the Google tile (0153 open question 5, item 3)', () => {
  /** Their cards are retired for new migrations; an account saved with one keeps working. */
  const SAVED = [
    account({ id: 'c-gcal', kind: 'google_calendar', displayName: 'Anna Calendar', knownValues: { username: 'anna@gmail.com' } }),
    account({ id: 'c-soverin', role: 'target', kind: 'soverin', displayName: 'Anna Soverin', knownValues: { username: 'anna@soverin.net' } }),
  ];
  const createMock = vi.mocked(mappingApi.create);

  beforeEach(() => {
    listMock.mockResolvedValue(SAVED);
    vi.mocked(createPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    vi.mocked(addMigrationToPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    createMock.mockResolvedValue({ id: 'm-cal' } as never);
    vi.mocked(mappingApi.discover).mockResolvedValue({} as never);
    vi.mocked(scopeManifestApi.get).mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] });
  });

  /** Google, with only these of its data types left ticked. */
  async function googleWith(user: ReturnType<typeof userEvent.setup>, keep: string[]) {
    await toWhatMoves(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const type of ['Email', 'Calendar', 'Contacts', 'Files', 'Tasks Experimental']) {
      if (!keep.includes(type)) await user.click(within(google).getByRole('checkbox', { name: type }));
    }
  }

  it('is offered where only Calendar is ticked, and the migration is made through it', async () => {
    const user = userEvent.setup();
    renderAt();
    await googleWith(user, ['Calendar']);
    await onTo(user, 'Connect your accounts');
    // The one saved account that carries what was ticked is the default.
    expect(await screen.findByRole('radio', { name: 'Anna Calendar (anna@gmail.com)' })).toBeChecked();
    await onTo(user, 'Where does it go?');
    await user.click(setUp());
    await pastTheAddressStep(user);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: 'google-calendar',
        sourceConnectionId: 'c-gcal',
        targetConnectionId: 'c-soverin',
        syncConfig: { domains: ['calendar'] },
      }),
    );
  });

  it('is not offered where more is ticked than it carries', async () => {
    const user = userEvent.setup();
    renderAt();
    await googleWith(user, ['Calendar', 'Contacts']);
    await onTo(user, 'Connect your accounts');
    await screen.findAllByRole('radio');
    expect(screen.queryByRole('radio', { name: /Anna Calendar/ })).not.toBeInTheDocument();
  });
});

describe('where the copies land (0153 open question 5, item 4)', () => {
  /**
   * Mail from Gmail and from another provider, both into one Soverin: every
   * account saved. Anna's own domain comes along, so her Soverin account signs
   * in on it, and *Your new address* asks about her Gmail address alone (0168,
   * the owner's decision (b)).
   */
  const SAVED = [
    account({ id: 'c-gmail', kind: 'gmail', displayName: 'Anna Gmail', knownValues: { username: 'anna@gmail.com' } }),
    account({ id: 'c-mail', knownValues: { username: 'anna@example.nl' } }),
    account({ id: 'c-soverin', role: 'target', kind: 'soverin', displayName: 'Anna Soverin', knownValues: { username: 'anna@example.nl' } }),
  ];
  const createMock = vi.mocked(mappingApi.create);

  beforeEach(() => {
    listMock.mockResolvedValue(SAVED);
    vi.mocked(createPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    vi.mocked(addMigrationToPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    createMock.mockImplementation(async (input) => ({ id: `m-${input.sourceConnectionId}` }) as never);
    vi.mocked(mappingApi.discover).mockResolvedValue({} as never);
    vi.mocked(scopeManifestApi.get).mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] });
  });

  /** Gmail's mail alone from Google, and another provider's mail, to *Where does it go?*. */
  async function twoMailboxesIntoOne(user: ReturnType<typeof userEvent.setup>) {
    await toWhatMoves(user, ['Google', 'Another mail provider']);
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const type of ['Calendar', 'Contacts', 'Files', 'Tasks Experimental']) {
      await user.click(within(google).getByRole('checkbox', { name: type }));
    }
    await onTo(user, 'Connect your accounts');
    await screen.findAllByText(/^Connected as/);
    return onTo(user, 'Where does it go?');
  }

  it('gives each a folder of its own where two accounts’ mail goes into one mailbox, and says why', async () => {
    const user = userEvent.setup();
    renderAt();
    await twoMailboxesIntoOne(user);
    const folders = screen.getAllByLabelText('Folder');
    expect(folders.map((f) => (f as HTMLInputElement).value).sort()).toEqual(['anna@example.nl', 'anna@gmail.com']);
    expect(
      screen.getAllByText('Another migration sends the same kind of data here, so each gets a folder of its own.'),
    ).toHaveLength(2);
    // What is typed is what is sent.
    const gmail = folders.find((f) => (f as HTMLInputElement).value === 'anna@gmail.com')!;
    await user.clear(gmail);
    await user.type(gmail, 'Gmail');
    await user.click(setUp());
    await pastTheAddressStep(user);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ sourceConnectionId: 'c-gmail', targetFolderPrefix: 'Gmail' }),
    );
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ sourceConnectionId: 'c-mail', targetFolderPrefix: 'anna@example.nl' }),
    );
  });

  it('fills in a folder its own door takes where a login holds a backslash', async () => {
    // A mail server of one's own often asks for `DOMAIN\name`. The create door
    // refuses a backslash in a folder, in English and two screens on, and the
    // box may never have been looked at (2026-12-26).
    listMock.mockResolvedValue([
      SAVED[0]!,
      account({ id: 'c-mail', knownValues: { username: 'KANTOOR\\anna' } }),
      SAVED[2]!,
    ]);
    const user = userEvent.setup();
    renderAt();
    await twoMailboxesIntoOne(user);

    const folders = screen.getAllByLabelText('Folder').map((f) => (f as HTMLInputElement).value);
    expect(folders.sort()).toEqual(['KANTOOR-anna', 'anna@gmail.com']);
  });

  it('sends no folder where nothing else goes to the same place, and keeps the fold closed', async () => {
    listMock.mockResolvedValue([SAVED[1]!, SAVED[2]!]);
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Another mail provider']);
    await onTo(user, 'Connect your accounts');
    await screen.findAllByText(/^Connected as/);
    await onTo(user, 'Where does it go?');
    expect(screen.getByText('Put it in a folder of its own').closest('details')).not.toHaveAttribute('open');
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
    expect(createMock.mock.calls[0]![0]).not.toHaveProperty('targetFolderPrefix');
  });
});

describe('Only one folder (0153 open question 5, item 4)', () => {
  const foldersMock = vi.mocked(connectionsApi.folders);
  const createMock = vi.mocked(mappingApi.create);

  beforeEach(() => {
    listMock.mockResolvedValue([
      account({ id: 'c-drive', kind: 'google_drive', displayName: 'Anna Drive', knownValues: { username: 'anna@gmail.com' } }),
      account({ id: 'c-dropbox', kind: 'dropbox', displayName: 'Anna Dropbox', knownValues: { username: 'anna@example.nl' } }),
      account({ id: 'c-cloud', role: 'target', kind: 'nextcloud', displayName: 'Anna Nextcloud', knownValues: { username: 'anna' } }),
    ]);
    vi.mocked(createPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    // These cases read the create's body; they stop at it.
    createMock.mockRejectedValue(new Error('not made here'));
  });

  /** Google's files, and nothing else of Google's. */
  async function onlyFilesFromGoogle(user: ReturnType<typeof userEvent.setup>) {
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const type of ['Email', 'Calendar', 'Contacts', 'Tasks Experimental']) {
      await user.click(within(google).getByRole('checkbox', { name: type }));
    }
    return google;
  }

  it('offers all of the account or one folder under Files, and not where the files have no folder to start from', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google', 'Microsoft 365']);
    const google = screen.getByRole('group', { name: 'From Google' });
    expect(within(google).getByRole('radio', { name: 'All of My Drive' })).toBeChecked();
    await user.click(within(google).getByRole('radio', { name: 'Only one folder' }));
    expect(within(google).getByRole('radio', { name: 'Only one folder' })).toHaveAccessibleDescription(
      'You choose it once the account is connected.',
    );
    // Microsoft's files have no folder to start from yet.
    const microsoft = screen.getByRole('group', { name: /^From Microsoft/ });
    expect(within(microsoft).queryByRole('radio', { name: 'Only one folder' })).toBeNull();
  });

  it('asks for the folder once the account is chosen, lists what is shared with it, and sends the one picked', async () => {
    foldersMock.mockResolvedValue({
      ok: true,
      key: 'rootFolderId',
      folders: [
        { value: 'd-1', name: 'Family', kind: 'shared-drive' },
        { value: 'f-1', name: 'Holiday photos', kind: 'shared-folder', owner: 'sam@example.test' },
      ],
    });
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const google = await onlyFilesFromGoogle(user);
    await user.click(within(google).getByRole('radio', { name: 'Only one folder' }));
    await onTo(user, 'Connect your accounts');
    await screen.findByText('Connected as anna@gmail.com');
    const box = screen.getByLabelText('Which folder: its link or ID');
    expect(box).toHaveAccessibleDescription('Open the folder in Google Drive and copy its address.');
    expect(next()).toBeDisabled();
    expect(next()).toHaveAccessibleDescription('Say which folder, where only one folder moves.');

    await user.click(screen.getByRole('button', { name: 'Show shared drives and shared folders' }));
    expect(foldersMock).toHaveBeenCalledWith('c-drive');
    expect(await screen.findByRole('radio', { name: 'Family shared drive' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Holiday photos from sam@example.test' }));
    expect(box).toHaveValue('f-1');
    expect(next()).toBeEnabled();

    await onTo(user, 'Where does it go?');
    await user.click(setUp());
    await vi.waitFor(() => expect(createMock).toHaveBeenCalled());
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: 'google-drive',
        sourceConnectionId: 'c-drive',
        sourceConfig: expect.objectContaining({ username: 'anna@gmail.com', rootFolderId: 'f-1' }),
      }),
    );
  });

  it('takes a Dropbox path as typed, from the top, and says when the list cannot be read', async () => {
    foldersMock.mockResolvedValue({ ok: false, reason: 'Token has been revoked.' });
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Dropbox']);
    const dropbox = screen.getByRole('group', { name: 'From Dropbox' });
    expect(within(dropbox).getByRole('radio', { name: 'All of Dropbox' })).toBeChecked();
    await user.click(within(dropbox).getByRole('radio', { name: 'Only one folder' }));
    await onTo(user, 'Connect your accounts');
    await screen.findByText('Connected as anna@example.nl');
    await user.click(screen.getByRole('button', { name: 'Show shared folders' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The list could not be read: Token has been revoked.');
    await user.type(screen.getByLabelText('Which folder: its path'), 'Holiday/2019/');

    await onTo(user, 'Where does it go?');
    await user.click(setUp());
    await vi.waitFor(() => expect(createMock).toHaveBeenCalled());
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: 'dropbox',
        sourceConfig: { username: 'anna@example.nl', rootPath: '/Holiday/2019', nativeFilePolicies: { paper: 'markdown' } },
      }),
    );
  });

  it('draws no folder on a new account’s form, since the folder is the migration’s and asked after', async () => {
    listMock.mockResolvedValue([]);
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Dropbox']);
    await onTo(user, 'Connect your accounts');
    expect(screen.queryByText('More options')).toBeNull();
    expect(screen.queryByLabelText('Root folder path')).toBeNull();
  });
});

/**
 * GOOGLE'S OWN DOCUMENTS COME ALONG UNLESS A PERSON SAYS OTHERWISE (workplan
 * 0189 T13, finding F14; the owner, 2026-12-27: *"Yes, editable by default"*).
 *
 * Every kind of data is ticked by default, by the owner's rule. Inside *Files*
 * the flow did the opposite: four selects that each read *Leave behind, and
 * report each one*. A family's Docs, Sheets and Slides stayed in Google unless
 * somebody found the four boxes. The flow now starts each kind on a format
 * that can be edited, and leaving a kind behind is still there to choose.
 */
describe('Google Docs, Sheets and Slides start on a format that can be edited (0189 T13, F14)', () => {
  const createMock = vi.mocked(mappingApi.create);
  const EDITABLE = {
    document: 'export-office',
    spreadsheet: 'export-office',
    presentation: 'export-office',
    drawing: 'export-office',
  };

  beforeEach(() => {
    listMock.mockResolvedValue([
      account({ id: 'c-drive', kind: 'google_drive', displayName: 'Anna Drive', knownValues: { username: 'anna@gmail.com' } }),
      account({ id: 'c-cloud', role: 'target', kind: 'nextcloud', displayName: 'Anna Nextcloud', knownValues: { username: 'anna' } }),
    ]);
    vi.mocked(createPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    // These cases read the create's body; they stop at it.
    createMock.mockRejectedValue(new Error('not made here'));
  });

  /** Google's files, and nothing else of Google's. */
  async function onlyFilesFromGoogle(user: ReturnType<typeof userEvent.setup>) {
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const type of ['Email', 'Calendar', 'Contacts', 'Tasks Experimental']) {
      await user.click(within(google).getByRole('checkbox', { name: type }));
    }
    return google;
  }

  async function setUpTheDrive(user: ReturnType<typeof userEvent.setup>) {
    await onTo(user, 'Connect your accounts');
    await screen.findByText('Connected as anna@gmail.com');
    await onTo(user, 'Where does it go?');
    await user.click(setUp());
    await vi.waitFor(() => expect(createMock).toHaveBeenCalled());
  }

  it('shows each kind on a format, says they can all be edited, and sends that', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const google = await onlyFilesFromGoogle(user);
    expect(within(google).getByLabelText('Google Docs')).toHaveDisplayValue('Microsoft Office (.docx)');
    expect(within(google).getByLabelText('Google Sheets')).toHaveDisplayValue('Microsoft Office (.xlsx)');
    expect(within(google).getByLabelText('Google Slides')).toHaveDisplayValue('Microsoft Office (.pptx)');
    expect(within(google).getByLabelText('Google Drawings')).toHaveDisplayValue('Image (.svg)');
    expect(within(google).getByText('All four kinds arrive as files you can edit.')).toBeInTheDocument();
    // Nothing on the screen says that a kind stays behind.
    expect(within(google).queryByText(/stay behind in Google/)).toBeNull();

    await setUpTheDrive(user);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: 'google-drive',
        sourceConfig: expect.objectContaining({ nativeFilePolicies: EDITABLE }),
      }),
    );
  });

  it('still leaves a kind behind where a person chooses that, and says which', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const google = await onlyFilesFromGoogle(user);
    await user.selectOptions(within(google).getByLabelText('Google Slides'), 'Leave behind, and report each one');
    expect(within(google).getByText('Google Slides stay behind in Google, each reported by name.')).toBeInTheDocument();

    await setUpTheDrive(user);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceConfig: expect.objectContaining({ nativeFilePolicies: { ...EDITABLE, presentation: 'refuse' } }),
      }),
    );
  });

  it('says in one line what happens to them, and folds the rest', async () => {
    const user = userEvent.setup();
    renderAt();
    await toWhatMoves(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    expect(within(google).getByText('These are not files, so we make a file of each one.')).toBeVisible();
    // The old line called it a rendering, and its fold called leaving them behind the default.
    expect(within(google).queryByText('They have no file format to copy, only a rendering Google makes.')).toBeNull();
    expect(google).not.toHaveTextContent(/and default/);
  });
});

describe('Your new address (workplan 0168 §6.2)', () => {
  const createMock = vi.mocked(mappingApi.create);
  const startMock = vi.mocked(mappingApi.start);
  const addMock = vi.mocked(createAddressChange);
  const updateMock = vi.mocked(updateAddressChange);
  const deleteMock = vi.mocked(deleteAddressChange);
  const tableMock = vi.mocked(fetchAddressChanges);
  const ROW = {
    oldAddress: 'name@gmail.com',
    oldKey: 'name@gmail.com',
    newAddress: 'first@example.org',
    state: 'confirmed' as const,
    setBy: 'admin@example.org',
    setByYou: false,
    confirmedBy: 'admin@example.org',
    confirmedByYou: false,
    confirmedByThePerson: false,
    createdAt: '2026-11-22T10:00:00.000Z',
    confirmedAt: '2026-11-22T10:00:00.000Z',
    person: null,
  };
  type Row = Awaited<ReturnType<typeof createAddressChange>>;

  /** A refusal as the server answers one: its words in both languages. */
  const refusal = (message: string, messageNl: string) =>
    new AxiosError('409', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 409,
      statusText: 'Conflict',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { error: 'already_changed', message, messageNl },
    });

  /**
   * A SERVER THAT KEEPS WHAT IS WRITTEN (the review's B1): the table answers
   * what was added, changed and deleted, so a step that reads it again sees
   * its own rows. One that always answers an empty table is how the bug of
   * a row deleted by a second Next went unseen. `refuse` names old addresses
   * the server refuses to add, with its words.
   */
  function server(initial: Row[] = [], refuse: Record<string, string> = {}, rules = false) {
    const state = { rows: [...initial] };
    // WITH THE TABLE'S OWN RULE, where a case asks for it: `checkAddressChange`
    // is what the ledger asks before every write, so a chain this stand-in
    // would have taken is refused as the server refuses it, in its words. A
    // stand-in with a rule of its own answers what its writer believes.
    const held = (candidate: { oldAddress: string; newAddress: string }, replacing?: string) => {
      const checked = rules ? checkAddressChange(state.rows as never, candidate, replacing) : { ok: true as const };
      if (!checked.ok) throw refusal(checked.refusal.message, checked.refusal.messageNl);
    };
    tableMock.mockImplementation(async () => ({ rows: [...state.rows], door: 'api' as const, file: null }));
    addMock.mockImplementation(async (input) => {
      const why = refuse[input.oldAddress];
      if (why !== undefined) throw refusal(why, `NL: ${why}`);
      held(input);
      const key = addressKey(input.oldAddress);
      const there = state.rows.find((r) => r.oldKey === key);
      if (there) return there;
      const row: Row = {
        ...ROW,
        oldAddress: input.oldAddress,
        oldKey: key,
        newAddress: input.newAddress,
        state: input.confirm ? 'confirmed' : 'proposed',
        setBy: 'me@example.org',
        setByYou: true,
        confirmedBy: input.confirm ? 'me@example.org' : null,
        confirmedByYou: input.confirm === true,
        confirmedByThePerson: false,
        confirmedAt: input.confirm ? '2026-11-23T10:00:00.000Z' : null,
        person: input.personId ? { id: input.personId, displayName: 'Anna Jansen' } : null,
      };
      state.rows.push(row);
      return row;
    });
    updateMock.mockImplementation(async (key, input) => {
      const i = state.rows.findIndex((r) => r.oldKey === key);
      if (i < 0) throw new Error(`no row ${key}`);
      const was = state.rows[i]!;
      const readdressed = input.newAddress !== undefined && input.newAddress !== was.newAddress;
      if (readdressed) held({ oldAddress: was.oldAddress, newAddress: input.newAddress! }, key);
      const next = input.state ?? (readdressed ? 'proposed' : was.state);
      const row: Row = {
        ...was,
        newAddress: input.newAddress ?? was.newAddress,
        state: next,
        confirmedBy: next === 'confirmed' ? (was.state === 'confirmed' && !readdressed ? was.confirmedBy : 'me@example.org') : null,
        ...(input.personId !== undefined
          ? { person: input.personId === null ? null : { id: input.personId, displayName: 'Anna Jansen' } }
          : {}),
      };
      state.rows[i] = row;
      return row;
    });
    deleteMock.mockImplementation(async (key) => {
      const row = state.rows.find((r) => r.oldKey === key);
      if (!row) throw new Error(`no row ${key}`);
      state.rows = state.rows.filter((r) => r.oldKey !== key);
      return row;
    });
    return state;
  }

  /** A Google calendar being left at `from`, to a Soverin account signed in as `to`. */
  function accounts(from: string, target: Partial<ConnectionSummary> = {}) {
    listMock.mockResolvedValue([
      account({ id: 'c-gcal', kind: 'google_calendar', displayName: 'Old calendar', knownValues: { username: from } }),
      account({
        id: 'c-new',
        role: 'target',
        kind: 'soverin',
        displayName: 'New account',
        knownValues: { username: 'first@example.org' },
        ...target,
      }),
    ]);
  }

  beforeEach(() => {
    server();
    vi.mocked(createPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    vi.mocked(addMigrationToPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
    createMock.mockResolvedValue({ id: 'm-cal' } as never);
    vi.mocked(mappingApi.discover).mockResolvedValue({} as never);
    // The calendar's count, so Start can be pressed.
    vi.mocked(mappingApi.get).mockResolvedValue({
      id: 'm-cal',
      tenantId: 't1',
      name: 'm-cal',
      sourceType: 'google_calendar',
      targetType: 'soverin',
      status: 'paused',
      mode: 'mirror',
      syncConfig: { domains: ['calendar'] },
      sourceConfig: {},
      targetConfig: {},
      domainStatus: [],
      createdAt: '2026-11-23T08:00:00Z',
      updatedAt: '2026-11-23T08:00:00Z',
    } as never);
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue({
      mappingId: 'm-cal',
      discovered: true,
      domains: [{ domain: 'calendar', collections: 1, items: 3, bytes: 300, discoveredAt: '2026-11-23T08:05:00Z' }],
    } as never);
    startMock.mockResolvedValue({ id: 'm-cal', status: 'active' } as never);
    vi.mocked(scopeManifestApi.get).mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] });
  });

  /** Walk to *Where does it go?* with Google's calendar alone ticked. */
  async function toWhere(user: ReturnType<typeof userEvent.setup>) {
    await toWhatMoves(user, ['Google']);
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const type of ['Email', 'Contacts', 'Files', 'Tasks Experimental']) {
      await user.click(within(google).getByRole('checkbox', { name: type }));
    }
    await onTo(user, 'Connect your accounts');
    await screen.findByRole('radio', { name: /Old calendar/ });
    await onTo(user, 'Where does it go?');
    await vi.waitFor(() => expect(setUp()).toBeEnabled());
  }

  /** On to *Check, then start* from the step. */
  async function toCheckFromStep(user: ReturnType<typeof userEvent.setup>) {
    await user.click(next());
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
  }

  /** Press Start once the count is in. */
  async function pressStart(user: ReturnType<typeof userEvent.setup>) {
    const start = await screen.findByRole('button', { name: 'Start' });
    await vi.waitFor(() => expect(start).toBeEnabled());
    await user.click(start);
  }

  it('asks about an address Google keeps, says where it goes and where not, and writes the Yes only at Start', async () => {
    const table = server();
    accounts('name@gmail.com');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    expect(screen.getByText('Step 5 of 7')).toBeInTheDocument();
    await user.click(setUp());
    expect(await screen.findByRole('heading', { level: 2, name: 'Your new address' })).toHaveFocus();
    expect(screen.getByText('Step 6 of 7')).toBeInTheDocument();
    expect(
      screen.getByText(
        "You are leaving name@gmail.com. Google keeps that address, so it cannot come with you. Your new account's address is first@example.org.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Use first@example.org in place of name@gmail.com?' })).toBeInTheDocument();
    expect(screen.getByText(/the Sharing checklist suggests first@example\.org for you/)).toBeInTheDocument();
    // A pass changes tasks as it changes events (0168 T4), and the step says so.
    expect(screen.getByText('tasks you organised list you as first@example.org, as your events do.')).toBeInTheDocument();
    expect(screen.getByText(/every message stays exactly as it was sent/)).toBeInTheDocument();
    // What is already over keeps the old address (the owner, 2026-11-23; ADR-0055), and the step says so.
    expect(screen.getByText('Events that are already over:')).toBeInTheDocument();
    expect(
      screen.getByText(
        'they keep the old address, as a record of what happened. So do tasks completed or cancelled before the migration starts; a task you finish later still gets the new address.',
      ),
    ).toBeInTheDocument();
    expect(next()).toHaveAccessibleDescription('Answer the question first.');

    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await toCheckFromStep(user);
    // Next writes nothing: "You can change this until you press Start" (S5).
    expect(addMock).not.toHaveBeenCalled();
    expect(table.rows).toEqual([]);
    // Anna is a new person, so whoever signs in confirms it for her (D6).
    expect(
      screen.getByText(
        'name@gmail.com becomes first@example.org in contacts, calendars, tasks and shares, confirmed by you for Anna Jansen',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('The address changes are saved only when you press Start.')).toBeInTheDocument();

    await pressStart(user);
    expect(addMock).toHaveBeenCalledWith({
      oldAddress: 'name@gmail.com',
      newAddress: 'first@example.org',
      confirm: true,
      personId: 'p-new',
    });
    // Written before the migration starts, so its first pass reads it.
    expect(addMock.mock.invocationCallOrder[0]!).toBeLessThan(startMock.mock.invocationCallOrder[0]!);
    expect(startMock).toHaveBeenCalledWith('m-cal');
    expect(table.rows.map((r) => [r.oldKey, r.state])).toEqual([['name@gmail.com', 'confirmed']]);
    expect(await screen.findByText('The person’s page')).toBeInTheDocument();
  });

  it('says it becomes the new address, unattributed, for the member’s own person', async () => {
    peopleMock.mockResolvedValue({ people: [{ ...ANNA, id: 'p-me', you: true }], unassigned: [] });
    accounts('name@gmail.com');
    const user = userEvent.setup();
    renderAt();
    // The member's own person is chosen first.
    expect(await screen.findByRole('radio', { name: 'Anna Jansen' })).toBeChecked();
    await user.click(next());
    await user.click(screen.getByRole('checkbox', { name: /^Google/ }));
    await user.click(next());
    await screen.findByRole('heading', { level: 2, name: 'What moves?' });
    const google = screen.getByRole('group', { name: 'From Google' });
    for (const type of ['Email', 'Contacts', 'Files', 'Tasks Experimental']) {
      await user.click(within(google).getByRole('checkbox', { name: type }));
    }
    await onTo(user, 'Connect your accounts');
    await screen.findByRole('radio', { name: /Old calendar/ });
    await onTo(user, 'Where does it go?');
    await vi.waitFor(() => expect(setUp()).toBeEnabled());
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await toCheckFromStep(user);
    expect(
      screen.getByText('name@gmail.com becomes first@example.org in contacts, calendars, tasks and shares'),
    ).toBeInTheDocument();
  });

  it('keeps the question when the person comes back, and a second Next deletes nothing (B1, a server that keeps rows)', async () => {
    const table = server();
    accounts('name@gmail.com');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await toCheckFromStep(user);

    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
    await toCheckFromStep(user);
    expect(screen.getAllByText(/becomes first@example\.org in contacts/)).toHaveLength(1);
    expect(addMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();

    await pressStart(user);
    expect(addMock).toHaveBeenCalledTimes(1);
    expect(deleteMock).not.toHaveBeenCalled();
    expect(table.rows).toHaveLength(1);
  });

  it('starts nothing when a row cannot be written, says which and why, and Start again changes the row it wrote', async () => {
    const table = server([], { 'child@gmail.com': 'child@gmail.com already becomes kid@example.org.' });
    accounts('name@gmail.com');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(screen.getByRole('button', { name: 'Add an address change' }));
    await user.type(screen.getByLabelText('Old address'), 'child@gmail.com');
    await user.type(screen.getByLabelText('New address'), 'child@example.org');
    await toCheckFromStep(user);

    await pressStart(user);
    const alert = await screen.findByText(
      (_, el) => el?.hasAttribute('data-address-failures') === true,
    );
    expect(alert).toHaveAttribute('role', 'alert');
    expect(within(alert).getByText(/^Not saved: child@gmail\.com\./).closest('p')).toHaveTextContent(
      'Not saved: child@gmail.com. child@gmail.com already becomes kid@example.org.',
    );
    expect(within(alert).getByText('Nothing was started. Press Back to change it on Your new address.')).toBeInTheDocument();
    expect(startMock).not.toHaveBeenCalled();
    // The row it could write is written; nothing else.
    expect(table.rows.map((r) => r.oldKey)).toEqual(['name@gmail.com']);

    // Back to the step: the question it wrote is still asked, as answered,
    // and the refused row says why beside its boxes.
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await vi.waitFor(() => expect(tableMock.mock.calls.length).toBeGreaterThan(1));
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
    expect(screen.queryByText('Already in your organisation’s address changes')).not.toBeInTheDocument();
    const oldBox = screen.getByLabelText('Old address');
    expect(oldBox).toHaveAttribute('aria-invalid', 'true');
    expect(oldBox).toHaveAccessibleDescription('Not saved: child@gmail.com. child@gmail.com already becomes kid@example.org.');

    await user.clear(screen.getByLabelText('New address'));
    await user.type(screen.getByLabelText('New address'), 'kid@example.org');
    await toCheckFromStep(user);
    addMock.mockImplementation(async (input) => ({ ...ROW, oldAddress: input.oldAddress, oldKey: input.oldAddress, newAddress: input.newAddress, state: 'proposed' as const }));
    await pressStart(user);
    // Its own row is changed, never added twice; the other is added; then it starts.
    expect(updateMock).toHaveBeenCalledWith('name@gmail.com', { newAddress: 'first@example.org', state: 'confirmed' });
    expect(addMock).toHaveBeenLastCalledWith({ oldAddress: 'child@gmail.com', newAddress: 'kid@example.org' });
    expect(addMock.mock.calls.filter(([c]) => c.oldAddress === 'name@gmail.com')).toHaveLength(1);
    expect(deleteMock).not.toHaveBeenCalled();
    expect(startMock).toHaveBeenCalledWith('m-cal');
  });

  it('deletes a row it wrote only when the person answers No to it', async () => {
    const table = server([], { 'child@gmail.com': 'Refused.' });
    accounts('name@gmail.com');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await user.click(screen.getByRole('radio', { name: 'Another address…' }));
    await user.type(screen.getByLabelText('New address'), 'name@example.org');
    await user.click(screen.getByRole('button', { name: 'Add an address change' }));
    await user.type(screen.getAllByLabelText('Old address')[0]!, 'child@gmail.com');
    await user.type(screen.getAllByLabelText('New address')[1]!, 'child@example.org');
    await toCheckFromStep(user);
    await pressStart(user);
    await screen.findByText(/Nothing was started/);
    expect(table.rows.map((r) => [r.oldKey, r.newAddress])).toEqual([['name@gmail.com', 'name@example.org']]);

    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await user.click(screen.getByRole('radio', { name: 'No, keep it as it is' }));
    await user.click(screen.getByRole('button', { name: 'Remove child@gmail.com' }));
    // The pressed button went with its row: the focus is on *Add* (N10).
    expect(screen.getByRole('button', { name: 'Add an address change' })).toHaveFocus();
    await toCheckFromStep(user);
    expect(deleteMock).not.toHaveBeenCalled();
    await pressStart(user);
    expect(deleteMock).toHaveBeenCalledWith('name@gmail.com');
    expect(deleteMock).toHaveBeenCalledTimes(1);
    expect(table.rows).toEqual([]);
    expect(startMock).toHaveBeenCalledWith('m-cal');
  });

  // The new login is on the old address's own domain, which comes along: the
  // step's reason for asking by itself (the owner's decision (b)) is not met.
  it('is not there where the address can move, and the flow keeps its six steps', async () => {
    accounts('name@example.org');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    expect(screen.getByText('Step 5 of 6')).toBeInTheDocument();
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
    expect(screen.queryByText(/becomes .* in contacts/)).not.toBeInTheDocument();
    await pressStart(user);
    expect(addMock).not.toHaveBeenCalled();
  });

  // The tick works as before: an address on the new login's own domain is
  // asked about once the person says it changes, with no line about another
  // domain.
  it('is there for an address the step cannot tell is changing, once the person says so', async () => {
    accounts('name@example.org');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    expect(screen.getByText('Step 5 of 6')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'I am also changing my email address' }));
    expect(screen.getByText('Step 5 of 7')).toBeInTheDocument();
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    expect(screen.getByText("You are leaving name@example.org. Your new account's address is first@example.org.")).toBeInTheDocument();
    expect(screen.queryByText(/on another domain/)).not.toBeInTheDocument();
  });

  // The owner, 2026-11-24 ("yes to all, build them"): the box says when to
  // tick it, in one line under it that a screen reader reads with the box,
  // and what follows behind *Why?*, as 0118's hints fold the rest.
  it('says under the box when to tick it, a screen reader hears it with the box, and Why? opens the rest', async () => {
    accounts('name@example.org');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    const hint = 'Only when you leave an email address of your own behind.';
    const line = screen.getByText(hint);
    expect(screen.getByRole('checkbox', { name: 'I am also changing my email address' })).toHaveAccessibleDescription(
      hint,
    );
    const rest =
      'For example an old company’s domain. The next step asks what replaces it in your contacts, calendars, tasks and shares. Mail and content are never changed.';
    const fold = within(line.parentElement!);
    expect(fold.getByText(rest)).not.toBeVisible();
    await user.click(fold.getByText('Why?'));
    expect(fold.getByText(rest)).toBeVisible();
  });

  // The owner, 2026-11-23, decision (b): "Ask by itself when the new account's
  // login is on another domain than the old address; never for a
  // .onmicrosoft.com login; no default answer; hint: 'Choose No if ‹new› is
  // only temporary, until your own domain moves.'"
  it('asks by itself about an own-domain address when the new login is on another domain, with the hint, and answers nothing', async () => {
    accounts('name@example.org', { knownValues: { username: 'first@example.net' } });
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    expect(screen.getByRole('checkbox', { name: 'I am also changing my email address' })).not.toBeChecked();
    expect(screen.getByText('Step 5 of 7')).toBeInTheDocument();
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    expect(screen.getByText("You are leaving name@example.org. Your new account's address is first@example.net.")).toBeInTheDocument();
    const line =
      'first@example.net is on another domain than name@example.org. Choose No if first@example.net is only temporary, until your own domain moves.';
    expect(screen.getByText(line)).toBeInTheDocument();
    const question = screen.getByRole('group', { name: 'Use first@example.net in place of name@example.org?' });
    expect(question).toHaveAccessibleDescription(line);
    // No answer is chosen for the person, and Next waits for one.
    for (const radio of within(question).getAllByRole('radio')) expect(radio).not.toBeChecked();
    expect(next()).toHaveAccessibleDescription('Answer the question first.');

    // The new login is only temporary: No writes nothing.
    await user.click(screen.getByRole('radio', { name: 'No, keep it as it is' }));
    await toCheckFromStep(user);
    expect(screen.queryByText(/becomes/)).not.toBeInTheDocument();
    await pressStart(user);
    expect(addMock).not.toHaveBeenCalled();
    expect(startMock).toHaveBeenCalledWith('m-cal');
  });

  it('is not there by itself when the new login is under onmicrosoft.com', async () => {
    accounts('name@example.org', { knownValues: { username: 'first@contoso.onmicrosoft.com' } });
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    expect(screen.getByText('Step 5 of 6')).toBeInTheDocument();
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
  });

  // The owner, 2026-11-23: "Yes, any .onmicrosoft.com". The guide no longer
  // sends anybody to the box for one.
  it('asks about an address under onmicrosoft.com with no box ticked, as one Microsoft keeps', async () => {
    accounts('name@contoso.onmicrosoft.com');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    expect(screen.getByRole('checkbox', { name: 'I am also changing my email address' })).not.toBeChecked();
    expect(screen.getByText('Step 5 of 7')).toBeInTheDocument();
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    expect(
      screen.getByText(
        "You are leaving name@contoso.onmicrosoft.com. Microsoft keeps that address, so it cannot come with you. Your new account's address is first@example.org.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/on another domain/)).not.toBeInTheDocument();
  });

  // Not Google's alone since 2026-11-23: Microsoft's, Apple's, Yahoo's and the
  // Dutch and Belgian internet providers' domains are on the list too, so the
  // step comes without the box being ticked.
  it.each([
    ['name@hotmail.com', 'Microsoft'],
    ['name@live.nl', 'Microsoft'],
    ['name@ziggo.nl', 'Ziggo'],
  ])('asks about %s, an address %s keeps, with no box ticked', async (from, provider) => {
    accounts(from);
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    expect(screen.getByRole('checkbox', { name: 'I am also changing my email address' })).not.toBeChecked();
    expect(screen.getByText('Step 5 of 7')).toBeInTheDocument();
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    expect(
      screen.getByText(
        `You are leaving ${from}. ${provider} keeps that address, so it cannot come with you. Your new account's address is first@example.org.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('group', { name: `Use first@example.org in place of ${from}?` })).toBeInTheDocument();
  });

  // The new login is on the lookalike's own domain, so the step's other
  // reason, a login on another domain, does not ask either.
  it.each(['name@hotmail.example.com', 'name@notgmail.com', 'name@notonmicrosoft.com'])(
    'is not there for %s, which only looks like a domain on the list',
    async (from) => {
      accounts(from, { knownValues: { username: `first@${from.split('@')[1]!}` } });
      const user = userEvent.setup();
      renderAt();
      await toWhere(user);
      expect(screen.getByText('Step 5 of 6')).toBeInTheDocument();
      await user.click(setUp());
      await screen.findByRole('heading', { level: 2, name: 'Check, then start' });
    },
  );

  it('takes another address, waits for one typed, and writes nothing on No', async () => {
    accounts('name@gmail.com');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await user.click(screen.getByRole('radio', { name: 'Another address…' }));
    // Nothing typed is no answer yet.
    expect(next()).toHaveAccessibleDescription('Type each new address as an address, like name@example.org.');
    await user.type(screen.getByLabelText('New address'), 'not an address');
    expect(next()).toHaveAccessibleDescription('Type each new address as an address, like name@example.org.');
    await user.clear(screen.getByLabelText('New address'));
    await user.type(screen.getByLabelText('New address'), 'name@example.org');
    await toCheckFromStep(user);
    expect(screen.getByText(/name@gmail\.com becomes name@example\.org/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await user.click(screen.getByRole('radio', { name: 'No, keep it as it is' }));
    await toCheckFromStep(user);
    expect(screen.queryByText(/becomes/)).not.toBeInTheDocument();
    await pressStart(user);
    expect(addMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('adds the changes of others moving along as waiting, and says they wait for a confirmation (S1)', async () => {
    const table = server();
    accounts('name@gmail.com');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await user.click(screen.getByRole('radio', { name: 'No, keep it as it is' }));
    await user.click(screen.getByRole('button', { name: 'Add an address change' }));
    // A new row takes the focus, in its first box (N10).
    expect(screen.getByLabelText('Old address')).toHaveFocus();
    await user.type(screen.getByLabelText('Old address'), 'child.name');
    await user.type(screen.getByLabelText('New address'), 'child@example.org');
    // The old address typed wrong is said as an old one (N3).
    expect(next()).toHaveAccessibleDescription('Type each old address as an address, like name@example.org.');
    await user.clear(screen.getByLabelText('Old address'));
    await user.type(screen.getByLabelText('Old address'), 'child@gmail.com');
    await toCheckFromStep(user);
    expect(addMock).not.toHaveBeenCalled();
    expect(
      screen.getByText('child@gmail.com → child@example.org waits for a confirmation, and changes nothing until then'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/child@gmail\.com becomes/)).not.toBeInTheDocument();
    await pressStart(user);
    expect(addMock).toHaveBeenCalledWith({ oldAddress: 'child@gmail.com', newAddress: 'child@example.org' });
    expect(table.rows.map((r) => [r.oldKey, r.state])).toEqual([['child@gmail.com', 'proposed']]);
  });

  it('reads the mail login at a provider whose sync login is a short username', async () => {
    accounts('name@gmail.com', {
      kind: 'infomaniak',
      knownValues: { username: 'first', mailUsername: 'first@example.org' },
    });
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    expect(screen.getByRole('group', { name: 'Use first@example.org in place of name@gmail.com?' })).toBeInTheDocument();
  });

  it('proposes nothing where the new login is not an address, and asks with the box already there (N11)', async () => {
    accounts('name@gmail.com', { kind: 'infomaniak', knownValues: { username: 'first' } });
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    expect(screen.getByText(/Your new account signs in as first, which is not an address/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Yes' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Which address takes the place of name@gmail.com?' })).toBeInTheDocument();
    // The box is there before anything is picked, and typing in it is the answer.
    await user.type(screen.getByLabelText('New address'), 'first@example.org');
    expect(screen.getByRole('radio', { name: 'This address' })).toBeChecked();
    await toCheckFromStep(user);
    expect(screen.getByText(/name@gmail\.com becomes first@example\.org/)).toBeInTheDocument();
  });

  it('is there where the table already holds this address, and asks nothing again', async () => {
    server([ROW]);
    accounts('name@gmail.com');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    expect(screen.getByText('Already in your organisation’s address changes')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Yes' })).not.toBeInTheDocument();
    await toCheckFromStep(user);
    expect(
      screen.getByText('name@gmail.com becomes first@example.org in contacts, calendars, tasks and shares'),
    ).toBeInTheDocument();
    // Nothing of the step's own to save.
    expect(screen.queryByText('The address changes are saved only when you press Start.')).not.toBeInTheDocument();
    await pressStart(user);
    expect(addMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('confirms with Start a row of the table that waits for this person, when ticked (N12)', async () => {
    const table = server([{ ...ROW, state: 'proposed', confirmedBy: null, confirmedAt: null }]);
    accounts('name@gmail.com');
    const user = userEvent.setup();
    renderAt();
    await toWhere(user);
    await user.click(setUp());
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    const box = screen.getByRole('checkbox', { name: 'Confirm name@gmail.com → first@example.org when I press Start' });
    expect(box).not.toBeChecked();
    await toCheckFromStep(user);
    expect(
      screen.getByText('name@gmail.com → first@example.org waits for a confirmation, and changes nothing until then'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    await user.click(screen.getByRole('checkbox', { name: 'Confirm name@gmail.com → first@example.org when I press Start' }));
    await toCheckFromStep(user);
    expect(
      screen.getByText(
        'name@gmail.com becomes first@example.org in contacts, calendars, tasks and shares, confirmed by you for Anna Jansen',
      ),
    ).toBeInTheDocument();
    expect(updateMock).not.toHaveBeenCalled();
    await pressStart(user);
    // Confirmed, and linked to the person whose address it is.
    expect(updateMock).toHaveBeenCalledWith('name@gmail.com', { state: 'confirmed', personId: 'p-new' });
    expect(addMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();
    expect(table.rows.map((r) => r.state)).toEqual(['confirmed']);
  });

  /**
   * A SECOND MOVE (2026-12-26). Somebody who went from an older address to
   * Gmail, and now leaves Gmail, has a row *older becomes Gmail* in the table.
   * The table takes no chain, so *Gmail becomes new* beside it was refused at
   * Start, with a sentence that says to change the first row instead: the
   * step proposed what its own door refuses. It moves that row on itself now,
   * says so before the answer, and puts it back when the answer is withdrawn.
   *
   * The table here refuses as the server does (`checkAddressChange`), so a
   * write in the wrong order fails these cases as it would fail a person.
   */
  describe('a second move: a row of the table ends at the address being left', () => {
    const EARLIER: Row = {
      ...ROW,
      oldAddress: 'old@provider.example',
      oldKey: 'old@provider.example',
      newAddress: 'name@gmail.com',
    };
    const SAID =
      'old@provider.example now becomes name@gmail.com. If name@gmail.com gets a new address, old@provider.example gets it too: each old address goes straight to its new one.';
    const moved = (table: { rows: Row[] }) => table.rows.map((r) => [r.oldKey, r.newAddress, r.state]);

    async function toStep(user: ReturnType<typeof userEvent.setup>) {
      accounts('name@gmail.com');
      renderAt();
      await toWhere(user);
      await user.click(setUp());
      await screen.findByRole('heading', { level: 2, name: 'Your new address' });
    }

    it('says before the answer that the earlier change moves on, writes it first, and then the new one', async () => {
      const table = server([EARLIER], {}, true);
      const user = userEvent.setup();
      await toStep(user);
      expect(screen.getByText(SAID)).toBeInTheDocument();
      expect(screen.getByRole('group', { name: 'Use first@example.org in place of name@gmail.com?' })).toHaveAccessibleDescription(
        SAID,
      );

      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      await toCheckFromStep(user);
      expect(
        screen.getByText(
          'old@provider.example becomes first@example.org in contacts, calendars, tasks and shares, confirmed by you for Anna Jansen',
        ),
      ).toBeInTheDocument();
      // Next writes nothing, here as anywhere.
      expect(updateMock).not.toHaveBeenCalled();
      expect(moved(table)).toEqual([['old@provider.example', 'name@gmail.com', 'confirmed']]);

      await pressStart(user);
      // It was confirmed and is nobody's row, so whoever presses Start keeps it confirmed.
      expect(updateMock).toHaveBeenCalledWith('old@provider.example', { newAddress: 'first@example.org', state: 'confirmed' });
      expect(addMock).toHaveBeenCalledWith({
        oldAddress: 'name@gmail.com',
        newAddress: 'first@example.org',
        confirm: true,
        personId: 'p-new',
      });
      // First the row that ends there, or the table refuses the new one as a chain.
      expect(updateMock.mock.invocationCallOrder[0]!).toBeLessThan(addMock.mock.invocationCallOrder[0]!);
      expect(moved(table)).toEqual([
        ['old@provider.example', 'first@example.org', 'confirmed'],
        ['name@gmail.com', 'first@example.org', 'confirmed'],
      ]);
      expect(screen.queryByText(/Not saved/)).not.toBeInTheDocument();
      expect(startMock).toHaveBeenCalledWith('m-cal');
    });

    it('moves it on to another address typed, too', async () => {
      const table = server([EARLIER], {}, true);
      const user = userEvent.setup();
      await toStep(user);
      await user.click(screen.getByRole('radio', { name: 'Another address…' }));
      await user.type(screen.getByLabelText('New address'), 'name@example.org');
      // Still said while the address was being typed, and for the one typed.
      expect(screen.getByText(SAID)).toBeInTheDocument();
      await toCheckFromStep(user);
      await pressStart(user);
      expect(moved(table)).toEqual([
        ['old@provider.example', 'name@example.org', 'confirmed'],
        ['name@gmail.com', 'name@example.org', 'confirmed'],
      ]);
    });

    it('says it once on the check screen where the row is the person’s own, which the step lists as already there', async () => {
      peopleMock.mockResolvedValue({ people: [{ ...ANNA, id: 'p-me', you: true }], unassigned: [] });
      const table = server([{ ...EARLIER, person: { id: 'p-me', displayName: 'Anna Jansen' } }], {}, true);
      accounts('name@gmail.com');
      const user = userEvent.setup();
      renderAt();
      expect(await screen.findByRole('radio', { name: 'Anna Jansen' })).toBeChecked();
      await user.click(next());
      await user.click(screen.getByRole('checkbox', { name: /^Google/ }));
      await user.click(next());
      await screen.findByRole('heading', { level: 2, name: 'What moves?' });
      const google = screen.getByRole('group', { name: 'From Google' });
      for (const type of ['Email', 'Contacts', 'Files', 'Tasks Experimental']) {
        await user.click(within(google).getByRole('checkbox', { name: type }));
      }
      await onTo(user, 'Connect your accounts');
      await screen.findByRole('radio', { name: /Old calendar/ });
      await onTo(user, 'Where does it go?');
      await vi.waitFor(() => expect(setUp()).toBeEnabled());
      await user.click(setUp());
      await screen.findByRole('heading', { level: 2, name: 'Your new address' });
      expect(screen.getByText('Already in your organisation’s address changes')).toBeInTheDocument();
      expect(screen.getByText(SAID)).toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      await toCheckFromStep(user);
      // As what it becomes, and not beside it as what it was.
      expect(screen.getAllByText(/^old@provider\.example/)).toHaveLength(1);
      expect(
        screen.getByText('old@provider.example becomes first@example.org in contacts, calendars, tasks and shares'),
      ).toBeInTheDocument();
      await pressStart(user);
      expect(moved(table)).toEqual([
        ['old@provider.example', 'first@example.org', 'confirmed'],
        ['name@gmail.com', 'first@example.org', 'confirmed'],
      ]);
    });

    it.each([
      {
        what: 'one that waits stays waiting',
        row: { ...EARLIER, state: 'proposed' as const, confirmedBy: null, confirmedAt: null },
        line: 'old@provider.example → first@example.org waits for a confirmation, and changes nothing until then',
      },
      {
        what: 'one of somebody else goes back to waiting for them, and is not confirmed here',
        row: { ...EARLIER, person: { id: 'p-other', displayName: 'Ben Jansen' } },
        line: 'old@provider.example → first@example.org waits for Ben Jansen to confirm it, and changes nothing until then',
      },
    ])('$what', async ({ row, line }) => {
      const table = server([row], {}, true);
      const user = userEvent.setup();
      await toStep(user);
      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      await toCheckFromStep(user);
      expect(screen.getByText(line)).toBeInTheDocument();
      await pressStart(user);
      // No confirmation sent: the table sends a row whose address changes back to waiting.
      expect(updateMock).toHaveBeenCalledWith('old@provider.example', { newAddress: 'first@example.org' });
      expect(moved(table)).toEqual([
        ['old@provider.example', 'first@example.org', 'proposed'],
        ['name@gmail.com', 'first@example.org', 'confirmed'],
      ]);
    });

    it('keeps the moved row where it is at a second Start, while the answer stands', async () => {
      const table = server([EARLIER], { 'child@gmail.com': 'Refused.' }, true);
      const user = userEvent.setup();
      await toStep(user);
      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      await user.click(screen.getByRole('button', { name: 'Add an address change' }));
      await user.type(screen.getByLabelText('Old address'), 'child@gmail.com');
      await user.type(screen.getByLabelText('New address'), 'child@example.org');
      await toCheckFromStep(user);
      await pressStart(user);
      await screen.findByText(/Nothing was started/);
      expect(moved(table)).toEqual([
        ['old@provider.example', 'first@example.org', 'confirmed'],
        ['name@gmail.com', 'first@example.org', 'confirmed'],
      ]);

      // The table no longer says that the row ended at the address being left:
      // what this flow wrote does, or the second Start would put it back.
      await user.click(screen.getByRole('button', { name: 'Back' }));
      await screen.findByRole('heading', { level: 2, name: 'Your new address' });
      await vi.waitFor(() => expect(tableMock.mock.calls.length).toBeGreaterThan(1));
      expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
      await user.click(screen.getByRole('button', { name: 'Remove child@gmail.com' }));
      await toCheckFromStep(user);
      expect(
        screen.getByText(
          'old@provider.example becomes first@example.org in contacts, calendars, tasks and shares, confirmed by you for Anna Jansen',
        ),
      ).toBeInTheDocument();
      await pressStart(user);
      expect(updateMock).not.toHaveBeenCalledWith('old@provider.example', expect.objectContaining({ newAddress: 'name@gmail.com' }));
      expect(addMock.mock.calls.filter(([c]) => c.oldAddress === 'name@gmail.com')).toHaveLength(1);
      expect(deleteMock).not.toHaveBeenCalled();
      expect(moved(table)).toEqual([
        ['old@provider.example', 'first@example.org', 'confirmed'],
        ['name@gmail.com', 'first@example.org', 'confirmed'],
      ]);
      expect(startMock).toHaveBeenCalledWith('m-cal');
    });

    it('takes its own row away first and then puts the earlier one back, when the answer becomes No', async () => {
      const table = server([EARLIER], { 'child@gmail.com': 'Refused.' }, true);
      const user = userEvent.setup();
      await toStep(user);
      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      await user.click(screen.getByRole('button', { name: 'Add an address change' }));
      await user.type(screen.getByLabelText('Old address'), 'child@gmail.com');
      await user.type(screen.getByLabelText('New address'), 'child@example.org');
      await toCheckFromStep(user);
      await pressStart(user);
      await screen.findByText(/Nothing was started/);

      await user.click(screen.getByRole('button', { name: 'Back' }));
      await screen.findByRole('heading', { level: 2, name: 'Your new address' });
      await user.click(screen.getByRole('radio', { name: 'No, keep it as it is' }));
      await user.click(screen.getByRole('button', { name: 'Remove child@gmail.com' }));
      await toCheckFromStep(user);
      updateMock.mockClear();
      await pressStart(user);
      expect(deleteMock).toHaveBeenCalledWith('name@gmail.com');
      // Confirmed again, as it was: this flow had kept it so.
      expect(updateMock).toHaveBeenCalledWith('old@provider.example', { newAddress: 'name@gmail.com', state: 'confirmed' });
      // The other way round the table refuses the way back as a chain.
      expect(deleteMock.mock.invocationCallOrder[0]!).toBeLessThan(updateMock.mock.invocationCallOrder[0]!);
      expect(moved(table)).toEqual([['old@provider.example', 'name@gmail.com', 'confirmed']]);
      expect(screen.queryByText(/Not saved/)).not.toBeInTheDocument();
      expect(startMock).toHaveBeenCalledWith('m-cal');
    });

    it('puts it back where it ended before the first Start, however many Starts went no further', async () => {
      const table = server([EARLIER], { 'child@gmail.com': 'Refused.' }, true);
      const user = userEvent.setup();
      await toStep(user);
      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      await user.click(screen.getByRole('button', { name: 'Add an address change' }));
      await user.type(screen.getByLabelText('Old address'), 'child@gmail.com');
      await user.type(screen.getByLabelText('New address'), 'child@example.org');
      await toCheckFromStep(user);
      await pressStart(user);
      await screen.findByText(/Nothing was started/);
      // A second Start that goes no further either: the row is where this flow moved it.
      await pressStart(user);
      await vi.waitFor(() => expect(addMock.mock.calls.filter(([c]) => c.oldAddress === 'child@gmail.com')).toHaveLength(2));
      expect(moved(table)).toEqual([
        ['old@provider.example', 'first@example.org', 'confirmed'],
        ['name@gmail.com', 'first@example.org', 'confirmed'],
      ]);

      await user.click(screen.getByRole('button', { name: 'Back' }));
      await screen.findByRole('heading', { level: 2, name: 'Your new address' });
      await user.click(screen.getByRole('radio', { name: 'No, keep it as it is' }));
      await user.click(screen.getByRole('button', { name: 'Remove child@gmail.com' }));
      await toCheckFromStep(user);
      await pressStart(user);
      // Where it ended before this flow touched it, not where the last Start left it.
      expect(moved(table)).toEqual([['old@provider.example', 'name@gmail.com', 'confirmed']]);
      expect(startMock).toHaveBeenCalledWith('m-cal');
    });

    it('confirms a row that waited and was ticked as it moves, in one change', async () => {
      peopleMock.mockResolvedValue({ people: [{ ...ANNA, id: 'p-me', you: true }], unassigned: [] });
      const waiting = {
        ...EARLIER,
        state: 'proposed' as const,
        confirmedBy: null,
        confirmedAt: null,
        person: { id: 'p-me', displayName: 'Anna Jansen' },
      };
      const table = server([waiting], {}, true);
      accounts('name@gmail.com');
      const user = userEvent.setup();
      renderAt();
      expect(await screen.findByRole('radio', { name: 'Anna Jansen' })).toBeChecked();
      await user.click(next());
      await user.click(screen.getByRole('checkbox', { name: /^Google/ }));
      await user.click(next());
      await screen.findByRole('heading', { level: 2, name: 'What moves?' });
      const google = screen.getByRole('group', { name: 'From Google' });
      for (const type of ['Email', 'Contacts', 'Files', 'Tasks Experimental']) {
        await user.click(within(google).getByRole('checkbox', { name: type }));
      }
      await onTo(user, 'Connect your accounts');
      await screen.findByRole('radio', { name: /Old calendar/ });
      await onTo(user, 'Where does it go?');
      await vi.waitFor(() => expect(setUp()).toBeEnabled());
      await user.click(setUp());
      await screen.findByRole('heading', { level: 2, name: 'Your new address' });
      await user.click(screen.getByRole('checkbox', { name: 'Confirm old@provider.example → name@gmail.com when I press Start' }));
      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      await toCheckFromStep(user);
      // One line for it, as what it becomes: the tick and the move are one change.
      expect(screen.getAllByText(/^old@provider\.example/)).toHaveLength(1);
      expect(
        screen.getByText('old@provider.example becomes first@example.org in contacts, calendars, tasks and shares'),
      ).toBeInTheDocument();
      await pressStart(user);
      expect(updateMock.mock.calls.filter(([key]) => key === 'old@provider.example')).toEqual([
        ['old@provider.example', { newAddress: 'first@example.org', state: 'confirmed' }],
      ]);
      expect(moved(table)).toEqual([
        ['old@provider.example', 'first@example.org', 'confirmed'],
        ['name@gmail.com', 'first@example.org', 'confirmed'],
      ]);
    });

    it('does not write the new change when the earlier one could not be moved on, and says which', async () => {
      const table = server([EARLIER], {}, true);
      const user = userEvent.setup();
      await toStep(user);
      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      await toCheckFromStep(user);
      updateMock.mockImplementationOnce(async () => {
        throw refusal('Not this one.', 'Deze niet.');
      });
      await pressStart(user);
      const alert = await screen.findByText((_, el) => el?.hasAttribute('data-address-failures') === true);
      expect(within(alert).getByText(/^Not saved: old@provider\.example\./).closest('p')).toHaveTextContent(
        'Not saved: old@provider.example. Not this one.',
      );
      // Not said a second time by the table, as a chain, for the address it ends at.
      expect(within(alert).queryByText(/^Not saved: name@gmail\.com\./)).not.toBeInTheDocument();
      expect(addMock).not.toHaveBeenCalled();
      expect(moved(table)).toEqual([['old@provider.example', 'name@gmail.com', 'confirmed']]);
      expect(startMock).not.toHaveBeenCalled();
    });

    // GOING BACK (2026-12-27). The new account's address is the old one of
    // the row that ends here. Until this day the step said nothing, and the
    // table answered Start with a chain's sentence, *use name@gmail.com as the
    // new address*, for a change whose old address is name@gmail.com.
    describe('somebody going back to the address they left', () => {
      const BACK: Row = { ...EARLIER, oldAddress: 'first@example.org', oldKey: 'first@example.org' };
      const BEFORE =
        'first@example.org now becomes name@gmail.com. To go back to first@example.org, first remove that change under Address changes.';
      const REFUSED =
        'Not saved: name@gmail.com. first@example.org already becomes name@gmail.com, and this would turn that around. ' +
        'To go back to first@example.org, remove that address change first.';

      it('is told before the answer what stands and the way out, and the row does not move on', async () => {
        server([BACK], {}, true);
        const user = userEvent.setup();
        await toStep(user);
        // That row would say an address becomes itself; taking it away is not this step's to do.
        expect(screen.queryByText(/gets it too/)).not.toBeInTheDocument();
        expect(screen.getByText(BEFORE)).toBeInTheDocument();
        expect(screen.getByRole('group')).toHaveAccessibleDescription(expect.stringContaining(BEFORE));
        for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked();
      });

      it('hears the same from the table when Start writes the change all the same, and nothing is written or started', async () => {
        const table = server([BACK], {}, true);
        const user = userEvent.setup();
        await toStep(user);
        await user.click(screen.getByRole('radio', { name: 'Yes' }));
        await toCheckFromStep(user);
        await pressStart(user);
        const alert = await screen.findByText((_, el) => el?.hasAttribute('data-address-failures') === true);
        expect(within(alert).getByText(/^Not saved: name@gmail\.com\./).closest('p')).toHaveTextContent(REFUSED);
        expect(updateMock).not.toHaveBeenCalled();
        expect(moved(table)).toEqual([['first@example.org', 'name@gmail.com', 'confirmed']]);
        expect(startMock).not.toHaveBeenCalled();
      });

      it('is taken at the next Start once that row is gone, which is the way out the two sentences name', async () => {
        const table = server([BACK], {}, true);
        const user = userEvent.setup();
        await toStep(user);
        await user.click(screen.getByRole('radio', { name: 'Yes' }));
        await toCheckFromStep(user);
        await pressStart(user);
        await screen.findByText((_, el) => el?.hasAttribute('data-address-failures') === true);
        // Removed where the table is listed, as the sentence says: on another page, by this person or an admin.
        table.rows.splice(0, table.rows.length);
        await pressStart(user);
        await vi.waitFor(() => expect(moved(table)).toEqual([['name@gmail.com', 'first@example.org', 'confirmed']]));
        expect(updateMock).not.toHaveBeenCalled();
      });
    });
  });
});

/**
 * START A MIGRATION REMEMBERS (workplan 0189 T13, finding F13).
 *
 * The step and every answer lived in the page's memory. A reload on the third
 * screen showed the first one again, empty. The phone's own Back left for
 * Migrations without a question, and threw away up to five screens. On a phone
 * the system's Back is the way back.
 *
 * What is pinned:
 *
 * - **Each screen is an entry in the browser's history.** Its Back goes one
 *   screen back, with the answers that were given there. The page's own Back
 *   is the browser's, and adds no entry.
 * - **A reload stays on the screen it was on,** with its answers.
 * - **Never a password.** What the tab keeps of an account's form holds no
 *   secret, for any card of the field table, and no box the table does not
 *   know. A reload brings back the server and the address, and an empty
 *   password box.
 * - **A fresh arrival begins at the first screen, empty,** whatever an earlier
 *   flow left in the tab. So does an address that names a screen with no flow
 *   behind it.
 * - **After *Set up* the screens before it leave the history,** and the screen
 *   says so before the press. The browser's Back then leaves the flow.
 *
 * A real reload, and the browser's own Back, are asked of a browser in
 * `test/ui`.
 */
describe('Start a migration remembers (0189 T13)', () => {
  const routes = [
    { path: '/mappings', element: <p>The migrations list</p> },
    { path: '/start', element: <StartMigration /> },
    { path: '/people/:personId', element: <p>The person’s page</p> },
  ];
  type Entry = string | { pathname: string; search?: string; state?: unknown };
  /** The page in a browser's history: Migrations first, as a person comes from it. */
  const opened = (entries: Entry[] = ['/mappings', '/start']) => {
    const router = createMemoryRouter(routes, { initialEntries: entries, initialIndex: entries.length - 1 });
    const view = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    return { router, view };
  };
  /** A reload: the page is drawn anew, at the address and with the entry's own state it had. */
  const reloaded = (before: ReturnType<typeof opened>) => {
    const { pathname, search, state } = before.router.state.location;
    before.view.unmount();
    return opened(['/mappings', { pathname, search, state }]);
  };
  const heading = (name: string) => screen.findByRole('heading', { level: 2, name });
  const goes = async (router: ReturnType<typeof opened>['router'], delta: number) => {
    await act(async () => {
      await router.navigate(delta);
    });
  };
  beforeEach(() => window.sessionStorage.clear());

  it('says itself where a screen opens: the browser puts no scroll back while the flow is open, and does again after', async () => {
    // A browser puts an entry's scroll back when it returns to it. Each screen
    // is an entry, left from its bottom, so the browser's Back opened the
    // screen before at its bottom, and the check after *Set up* opened
    // scrolled down. The browser suite holds where each screen opens. This
    // holds the setting, and that leaving the flow hands it back. jsdom's
    // history has no such setting, so the test gives it one, as a browser's has.
    Object.defineProperty(window.history, 'scrollRestoration', { configurable: true, writable: true, value: 'auto' });
    try {
      const { router } = opened();
      await screen.findByLabelText('Name');
      expect(window.history.scrollRestoration).toBe('manual');
      await goes(router, -1);
      await screen.findByText('The migrations list');
      expect(window.history.scrollRestoration).toBe('auto');
    } finally {
      delete (window.history as { scrollRestoration?: unknown }).scrollRestoration;
    }
  });

  it('makes each screen an entry in the history: the browser’s Back goes one screen back, with the answers given there', async () => {
    const user = userEvent.setup();
    const { router } = opened();
    await toWhatMoves(user, ['Google']);
    expect(router.state.location.search).toBe('?step=what');

    await goes(router, -1);
    await heading('Which account are you leaving or moving?');
    expect(router.state.location.search).toBe('?step=from');
    expect(screen.getByRole('checkbox', { name: /^Google/ })).toBeChecked();

    await goes(router, -1);
    await heading('Who is it for?');
    expect(router.state.location.pathname + router.state.location.search).toBe('/start');
    expect(screen.getByLabelText('Name')).toHaveValue('Anna Jansen');

    await goes(router, 1);
    await heading('Which account are you leaving or moving?');
  });

  it('the page’s own Back is the browser’s: it adds no entry, so Forward still leads on', async () => {
    const user = userEvent.setup();
    const { router } = opened();
    await toWhatMoves(user, ['Google']);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await heading('Which account are you leaving or moving?');
    await goes(router, 1);
    await heading('What moves?');
    // And from the first of its screens, the browser's Back leaves the flow.
    await goes(router, -2);
    await heading('Who is it for?');
    await goes(router, -1);
    expect(await screen.findByText('The migrations list')).toBeInTheDocument();
  });

  it('stays on its screen after a reload, with the answers', async () => {
    const user = userEvent.setup();
    const first = opened();
    await toWhatMoves(user, ['Google']);
    // An answer of this screen too: only the last 90 days.
    await user.click(within(screen.getByRole('group', { name: 'How much?' })).getByRole('radio', { name: 'Only the last 90 days' }));

    reloaded(first);
    await heading('What moves?');
    expect(screen.getByText('Step 3 of 6')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'From Google' })).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'How much?' })).getByRole('radio', { name: 'Only the last 90 days' })).toBeChecked();
  });

  it('begins at the first screen, empty, on a fresh arrival, whatever an earlier flow left in the tab', async () => {
    const user = userEvent.setup();
    const first = opened();
    await toWhatMoves(user, ['Google']);
    first.view.unmount();

    opened();
    await heading('Who is it for?');
    expect(await screen.findByLabelText('Name')).toHaveValue('');
  });

  it('begins at the first screen for an address that names a later one with no flow behind it', async () => {
    const { router } = opened(['/mappings', '/start?step=what']);
    await heading('Who is it for?');
    expect(router.state.location.search).toBe('');
    // A person in the address stays: that is how Migrations hands one over.
    const withPerson = opened(['/mappings', '/start?person=p-anna&step=connect']);
    await waitFor(() => expect(withPerson.router.state.location.search).toBe('?person=p-anna'));
  });

  it('keeps no password for the tab, and none comes back after a reload', async () => {
    const user = userEvent.setup();
    const first = opened();
    await toWhatMoves(user, ['Another mail provider']);
    await onTo(user, 'Connect your accounts');
    await user.type(screen.getByLabelText(/^Host/), 'imap.example.org');
    await user.type(screen.getByLabelText(/^Username/), 'anna@example.org');
    await user.type(screen.getByLabelText(/^Password/), 'the-app-password');

    const kept = window.sessionStorage.getItem('ownpace.start') ?? '';
    expect(kept).toContain('imap.example.org');
    expect(kept).toContain('anna@example.org');
    expect(kept, 'the tab keeps a password').not.toContain('the-app-password');

    reloaded(first);
    await heading('Connect your accounts');
    expect(await screen.findByLabelText(/^Host/)).toHaveValue('imap.example.org');
    expect(screen.getByLabelText(/^Username/)).toHaveValue('anna@example.org');
    expect(screen.getByLabelText(/^Password/)).toHaveValue('');
  });

  it('keeps no secret of any card, and no box the field table does not know', () => {
    let secrets = 0;
    for (const role of ['source', 'target'] as const) {
      for (const card of connectableTypes(role)) {
        const fields = credentialFieldsFor(role, card);
        const typed = { ...Object.fromEntries(fields.map((f) => [f.key, `typed in ${f.key}`])), somethingNew: 'not in the table' };
        const kept = withoutSecrets({ [`${role}:${card}`]: typed })[`${role}:${card}`]!;
        for (const field of fields) {
          if (field.secret === true) {
            secrets += 1;
            expect(kept, `${role} ${card} keeps ${field.key}`).not.toHaveProperty(field.key);
          } else {
            expect(kept[field.key], `${role} ${card} loses ${field.key}`).toBe(`typed in ${field.key}`);
          }
        }
        expect(kept, `${role} ${card} keeps a box the table does not know`).not.toHaveProperty('somethingNew');
      }
    }
    // The walk met secrets, so an empty walk cannot pass.
    expect(secrets).toBeGreaterThan(20);
    expect(withoutSecrets({ 'elsewhere:imap': { password: 'x' } })).toEqual({});
  });

  describe('after Set up', () => {
    const SAVED = [
      account({ id: 'c-mail', knownValues: { username: 'anna@example.nl' } }),
      account({ id: 'c-soverin', role: 'target', kind: 'soverin', displayName: 'Anna Soverin', knownValues: { username: 'anna@example.nl' } }),
    ];
    beforeEach(() => {
      listMock.mockResolvedValue(SAVED);
      vi.mocked(createPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
      vi.mocked(addMigrationToPerson).mockResolvedValue({ ...ANNA, id: 'p-new' });
      vi.mocked(mappingApi.create).mockResolvedValue({ id: 'm-mail' } as never);
      vi.mocked(mappingApi.discover).mockResolvedValue({} as never);
      vi.mocked(mappingApi.get).mockResolvedValue({
        id: 'm-mail',
        tenantId: 't1',
        name: 'm-mail',
        sourceType: 'imap',
        targetType: 'soverin',
        status: 'paused',
        mode: 'mirror',
        syncConfig: { domains: ['email'] },
        sourceConfig: {},
        targetConfig: {},
        domainStatus: [],
        createdAt: '2026-09-29T08:00:00Z',
        updatedAt: '2026-09-29T08:00:00Z',
      } as unknown as Mapping);
      vi.mocked(mappingApi.getDiscovery).mockResolvedValue({ mappingId: 'm-mail', discovered: true, domains: [] } as never);
      vi.mocked(scopeManifestApi.get).mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] });
    });
    const toWhereItGoes = async (user: ReturnType<typeof userEvent.setup>) => {
      await toWhatMoves(user, ['Another mail provider']);
      await onTo(user, 'Connect your accounts');
      await screen.findByText('Connected as anna@example.nl');
      await onTo(user, 'Where does it go?');
    };

    it('says before the press that there is no way back to these screens', async () => {
      const user = userEvent.setup();
      opened();
      await toWhereItGoes(user);
      // Not the plan's second sentence, that the kinds of data can be changed
      // later on the migration's page: they cannot. What a person can do is said.
      expect(
        screen.getByText(
          'After this you cannot come back to these screens. If something is not right, delete the migration on the Migrations page and set it up again.',
        ),
      ).toBeVisible();
      expect(STRINGS.nl['start.to.setUp.noBack']).toBe(
        'Hierna kunt u niet meer terug naar deze schermen. Klopt er iets niet? Verwijder dan de migratie op de pagina Migraties en zet die opnieuw klaar.',
      );
    });

    it('takes the screens before it out of the history: the browser’s Back leaves the flow, and a reload stays on Check', async () => {
      const user = userEvent.setup();
      const first = opened();
      await toWhereItGoes(user);
      await user.click(setUp());
      await heading('Check, then start');
      await waitFor(() => expect(first.router.state.location.search).toBe('?step=check'));

      const again = reloaded(first);
      await heading('Check, then start');
      // Set up once: the reload made nothing a second time.
      expect(vi.mocked(mappingApi.create)).toHaveBeenCalledTimes(1);

      await goes(again.router, -1);
      expect(await screen.findByText('The migrations list')).toBeInTheDocument();
    });

    it('shows no earlier screen once the migrations are set up, whatever the address says', async () => {
      const user = userEvent.setup();
      const first = opened();
      await toWhereItGoes(user);
      await user.click(setUp());
      await heading('Check, then start');
      // Forward to an entry of before, should the browser still hold one.
      await act(async () => {
        await first.router.navigate('/start?step=from', { state: first.router.state.location.state });
      });
      await heading('Check, then start');
    });
  });
});

