// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CHOICE ASKED WITH NOTHING TO CHOOSE WITH (workplan 0189 T13, finding F14).
 *
 * The count before Start names what a migration will not copy: *"412 Google
 * Docs will not be copied with this migration's export format. Choose one
 * that covers them, or accept leaving them behind."* On the last screen of
 * *Start a migration* that sentence stood over a tick-box and nothing else.
 * The format was chosen three screens earlier, and there is no way back to
 * that screen once the migration is set up. So the screen said to choose and
 * offered only the tick.
 *
 * What this holds:
 *
 *  1. Where the count names a kind that a format can carry, the chooser stands
 *     under it: the one chooser, with what the migration holds.
 *  2. A choice is saved on the migration, the count is taken again, and the
 *     rows of the count before are not its answer. Where the new count names
 *     nothing, no tick is asked.
 *  3. A tick given to the count before is not carried over to the new one.
 *  4. A save that did not land says so, and the count stands.
 *  5. Nothing is offered for files that no format carries, and nothing where
 *     nothing stays behind.
 *  6. A Dropbox migration is offered its one kind, Paper.
 *  7. A migration that copied before is told what a new format does to the
 *     copies it has. One that never ran is not.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GOOGLE_EDITOR_KINDS, type GoogleEditorKind } from '@openmig/shared';

vi.mock('../services/mapping-service', () => ({
  mappingApi: {
    discover: vi.fn(),
    getDiscovery: vi.fn(),
    start: vi.fn(),
    get: vi.fn(),
    setNativeFilePolicies: vi.fn(),
  },
  scopeManifestApi: {
    get: vi.fn().mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] }),
  },
}));

vi.mock('../services/platform-service', () => ({
  fetchPlatformPause: vi.fn().mockResolvedValue({ held: false }),
}));

import { ConfirmMigration } from './ConfirmMigration.tsx';
import { mappingApi, type Mapping } from '../services/mapping-service.ts';
import { nativeKindKey } from '../i18n/native-kind-key.ts';
import { STRINGS } from '../i18n/strings.ts';

const EN = STRINGS.en;

/** The migration was set up, its files were counted, and then a format is saved. */
const SET_UP = '2026-12-28T10:00:00Z';
const COUNTED = '2026-12-28T10:01:00Z';
const SAVED = '2026-12-28T10:05:00Z';
const COUNTED_AGAIN = '2026-12-28T10:06:00Z';

const ALL_LEFT = { document: 'refuse', spreadsheet: 'refuse', presentation: 'refuse', drawing: 'refuse' };
const ALL_OFFICE = {
  document: 'export-office',
  spreadsheet: 'export-office',
  presentation: 'export-office',
  drawing: 'export-office',
};

const drive = (over: Partial<Mapping> = {}): Mapping => ({
  id: 'm1',
  tenantId: 't1',
  name: 'Drive',
  // The source connection's kind, as the detail route answers it.
  sourceType: 'google_drive',
  targetType: 'nextcloud',
  sourceConfig: { nativeFilePolicies: ALL_LEFT },
  targetConfig: {},
  syncConfig: { domains: ['file'] },
  status: 'paused',
  mode: 'mirror',
  domainStatus: [],
  createdAt: SET_UP,
  updatedAt: SET_UP,
  ...over,
});

const files = (discoveredAt: string, over: Record<string, unknown> = {}) => ({
  mappingId: 'm1',
  discovered: true,
  domains: [{ domain: 'file', collections: 3, items: 900, discoveredAt, ...over }],
});

function renderScreen() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ConfirmMigration mappingId="m1" onStarted={vi.fn()} />
    </QueryClientProvider>,
  );
}

/** Long enough for the screen's next ask, which comes every two seconds. */
const NEXT_ASK = { timeout: 4000 };

const selectFor = (kind: GoogleEditorKind) => screen.getByLabelText(EN[nativeKindKey(kind)]) as HTMLSelectElement;
const save = () => screen.getByRole('button', { name: EN['settings.exportPolicy.save'] });
const start = () => screen.getByRole('button', { name: /start migration/i });

beforeEach(() => {
  vi.mocked(mappingApi.discover).mockReset().mockResolvedValue({} as never);
  vi.mocked(mappingApi.getDiscovery).mockReset();
  vi.mocked(mappingApi.start).mockReset().mockResolvedValue({ id: 'm1', status: 'active' } as never);
  vi.mocked(mappingApi.get).mockReset().mockResolvedValue(drive());
  vi.mocked(mappingApi.setNativeFilePolicies)
    .mockReset()
    .mockImplementation(async (_id, nativeFilePolicies) => ({
      id: 'm1',
      sourceConfig: { nativeFilePolicies: { ...nativeFilePolicies } },
      updatedAt: SAVED,
    }));
});

describe('the count that says to choose a format', () => {
  it('stands over the chooser, with what the migration holds', async () => {
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue(
      files(COUNTED, { refusedNative: { document: 412, presentation: 3 } }) as never,
    );
    renderScreen();

    // The sentence, and the tick it asks for.
    expect(await screen.findByRole('checkbox')).not.toBeChecked();
    // One select per kind, each on what the migration was set up with.
    for (const kind of GOOGLE_EDITOR_KINDS) expect(selectFor(kind)).toHaveValue('refuse');
    // Nothing is saved until something is chosen.
    expect(save()).toBeDisabled();
    expect(mappingApi.setNativeFilePolicies).not.toHaveBeenCalled();
  });

  it('saves the choice, counts again, and asks no tick where the new count names nothing', async () => {
    // The first count names 412 Docs. After the save the server still answers
    // that count once, taken before the change, and then the new one.
    let answers = [files(COUNTED, { refusedNative: { document: 412 } })];
    vi.mocked(mappingApi.getDiscovery).mockImplementation(
      async () => (answers.length > 1 ? answers.shift() : answers[0]) as never,
    );
    renderScreen();
    await screen.findByRole('checkbox');
    expect(mappingApi.discover).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: EN['account.nativePolicy.editable'] }));
    expect(selectFor('document')).toHaveValue('export-office');
    expect(save()).toBeEnabled();
    answers = [files(COUNTED, { refusedNative: { document: 412 } }), files(COUNTED_AGAIN)];
    fireEvent.click(save());

    // Every kind is named, so nothing is left to a format the migration held before.
    await waitFor(() => expect(mappingApi.setNativeFilePolicies).toHaveBeenCalledWith('m1', ALL_OFFICE));
    // The count is asked for again, and Start waits for it.
    await waitFor(() => expect(mappingApi.discover).toHaveBeenCalledTimes(2));
    // Said beside the press, with why the numbers went.
    expect(
      await screen.findByText(`${EN['confirm.format.saved']} ${EN['confirm.format.countingAgain']}`),
    ).toHaveAttribute('role', 'status');
    // The count taken before the save is not the answer: its tick is gone.
    await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull());
    expect(start()).toBeDisabled();

    // The new count lands, names nothing, and Start opens without a tick.
    await waitFor(() => expect(start()).toBeEnabled(), NEXT_ASK);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(EN['discovery.refusedNative.strong'])).toBeNull();
    // The count is in, so nothing says any longer that it is being taken.
    expect(screen.getByText(EN['confirm.format.saved'])).toBeInTheDocument();
    // What was chosen stays on screen, with the chooser's own line for it.
    expect(selectFor('document')).toHaveValue('export-office');
    expect(screen.getByText(EN['account.nativePolicy.allEditable'])).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it('does not carry a tick over to the count that follows a choice', async () => {
    let answer = files(COUNTED, { refusedNative: { document: 412, presentation: 3 } });
    vi.mocked(mappingApi.getDiscovery).mockImplementation(async () => answer as never);
    renderScreen();
    fireEvent.click(await screen.findByRole('checkbox'));
    expect(start()).toBeEnabled();

    // Docs get a format. Slides stay behind.
    fireEvent.change(selectFor('document'), { target: { value: 'export-odf' } });
    answer = files(COUNTED_AGAIN, { refusedNative: { presentation: 3 } });
    fireEvent.click(save());

    await waitFor(() =>
      expect(mappingApi.setNativeFilePolicies).toHaveBeenCalledWith('m1', { ...ALL_LEFT, document: 'export-odf' }),
    );
    // The tick of the count before went with it. The new count asks its own.
    await waitFor(() => expect(screen.getByRole('checkbox')).not.toBeChecked(), NEXT_ASK);
    expect(start()).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(start()).toBeEnabled();
  });

  it('says so when the choice was not saved, and the count stands', async () => {
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue(files(COUNTED, { refusedNative: { document: 412 } }) as never);
    vi.mocked(mappingApi.setNativeFilePolicies).mockRejectedValue(new Error('The server did not answer.'));
    renderScreen();
    await screen.findByRole('checkbox');

    fireEvent.change(selectFor('document'), { target: { value: 'export-office' } });
    fireEvent.click(save());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(EN['settings.exportPolicy.failed']);
    expect(alert).toHaveTextContent('The server did not answer.');
    // Nothing was counted again, and the tick of the count that stands is still asked.
    expect(mappingApi.discover).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('checkbox')).toBeInTheDocument();
    expect(screen.queryByText(EN['confirm.format.saved'], { exact: false })).toBeNull();
    // The choice is still there to save again.
    expect(save()).toBeEnabled();
  });

  it('offers no format for files that no format carries', async () => {
    // Forms, Sites and My Maps: counted under `other`, and no choice helps.
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue(files(COUNTED, { refusedNative: { other: 3 } }) as never);
    renderScreen();

    expect(await screen.findByRole('checkbox')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: EN['settings.exportPolicy.save'] })).toBeNull();
  });

  it('offers nothing where nothing stays behind', async () => {
    vi.mocked(mappingApi.get).mockResolvedValue(drive({ sourceConfig: { nativeFilePolicies: ALL_OFFICE } }));
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue(files(COUNTED) as never);
    renderScreen();

    await waitFor(() => expect(start()).toBeEnabled());
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: EN['settings.exportPolicy.save'] })).toBeNull();
  });

  it('offers a Dropbox migration the format of its Paper docs', async () => {
    vi.mocked(mappingApi.get).mockResolvedValue(
      drive({ sourceType: 'dropbox', sourceConfig: { nativeFilePolicies: { paper: 'refuse' } } }),
    );
    let answer = files(COUNTED, { refusedNative: { paper: 2 } });
    vi.mocked(mappingApi.getDiscovery).mockImplementation(async () => answer as never);
    renderScreen();
    await screen.findByRole('checkbox');

    const paper = screen.getByLabelText(EN['account.paperFormat']) as HTMLSelectElement;
    expect(paper).toHaveValue('refuse');
    // Google's four kinds are not asked of a Dropbox migration.
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    fireEvent.change(paper, { target: { value: 'markdown' } });
    answer = files(COUNTED_AGAIN);
    fireEvent.click(save());

    await waitFor(() => expect(mappingApi.setNativeFilePolicies).toHaveBeenCalledWith('m1', { paper: 'markdown' }));
    await waitFor(() => expect(start()).toBeEnabled(), NEXT_ASK);
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('says what a new format does to copies only where the migration made some', async () => {
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue(files(COUNTED, { refusedNative: { document: 412 } }) as never);
    const first = renderScreen();
    await screen.findByRole('checkbox');
    fireEvent.change(selectFor('document'), { target: { value: 'export-office' } });
    // Set up and never started: there is no copy for a new format to leave beside.
    expect(screen.queryByText(EN['settings.exportPolicy.consequence'])).toBeNull();
    first.unmount();

    // *Review and start* on a migration that ran before. It is asked no tick
    // (0189 T14), and the chooser stands under its count all the same.
    vi.mocked(mappingApi.get).mockResolvedValue(drive({ lastSyncAt: '2026-12-20T09:00:00Z' }));
    renderScreen();
    await screen.findByLabelText(EN[nativeKindKey('document')]);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(EN['settings.exportPolicy.consequence'])).toBeNull();
    fireEvent.change(selectFor('document'), { target: { value: 'export-office' } });
    expect(screen.getByText(EN['settings.exportPolicy.consequence'])).toBeInTheDocument();
  });
});
