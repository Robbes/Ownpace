// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PAUSE THAT TOOK A COUNT TO UNDO (workplan 0189 T14, finding F18).
 *
 * *Pause* on the list is one press and acts at once. The way back was *Review
 * and start*: a page headed *Review & confirm your migration*, with Start
 * greyed out under *"You can start once the count is in, or after 15 minutes
 * at most."* What one press does, about one press should undo, and Pause is
 * what the app recommends in place of deleting.
 *
 * The owner's rule is that a start follows a count (2026-09-28, 2026-10-03):
 * the count names what a format would leave behind while that can still be
 * chosen, and its tick-box says somebody read it. That guards the first start.
 * A migration that copied before has been through it, and what it left behind
 * stands on its Failures page by name. The owner, 2026-12-27: a migration that
 * copied before starts again at once.
 *
 * What this holds:
 *
 *  1. A migration that copied before is headed *Continue this migration*, and
 *     Start is open at once, while its count is still coming.
 *  2. A count that lands afterwards with files a format leaves behind closes
 *     nothing: the sentence is shown, and no tick is asked.
 *  3. The first start is as it was: Start waits for the count and for the
 *     tick.
 *  4. Until the migration has answered, the screen does not know which of the
 *     two it is: it says neither heading, and Start waits.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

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
import { STRINGS } from '../i18n/strings.ts';

const EN = STRINGS.en;

const PAUSED = '2026-12-28T10:00:00Z';
const COUNTED = '2026-12-28T10:01:00Z';

const drive = (over: Partial<Mapping> = {}): Mapping => ({
  id: 'm1',
  tenantId: 't1',
  name: 'Drive',
  sourceType: 'google_drive',
  targetType: 'nextcloud',
  sourceConfig: { nativeFilePolicies: { document: 'refuse' } },
  targetConfig: {},
  syncConfig: { domains: ['file'] },
  status: 'paused',
  mode: 'mirror',
  domainStatus: [],
  createdAt: '2026-12-20T00:00:00Z',
  updatedAt: PAUSED,
  ...over,
});

/** One that ran for a week and was paused. */
const ranBefore = (over: Partial<Mapping> = {}): Mapping => drive({ lastSyncAt: '2026-12-27T09:00:00Z', ...over });

const notCountedYet = { mappingId: 'm1', discovered: false, domains: [] };
const counted = (over: Record<string, unknown> = {}) => ({
  mappingId: 'm1',
  discovered: true,
  domains: [{ domain: 'file', collections: 3, items: 900, discoveredAt: COUNTED, ...over }],
});

const onStarted = vi.fn();

function renderScreen() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ConfirmMigration mappingId="m1" onStarted={onStarted} />
    </QueryClientProvider>,
  );
}

const start = () => screen.getByRole('button', { name: EN['confirm.start'] });

beforeEach(() => {
  onStarted.mockReset();
  vi.mocked(mappingApi.discover).mockReset().mockResolvedValue({} as never);
  vi.mocked(mappingApi.getDiscovery).mockReset().mockResolvedValue(notCountedYet as never);
  vi.mocked(mappingApi.start).mockReset().mockResolvedValue({ id: 'm1', status: 'active' } as never);
  vi.mocked(mappingApi.get).mockReset().mockResolvedValue(ranBefore());
});

describe('a migration that copied before', () => {
  it('is continued at once: Start is open while its count is still coming', async () => {
    renderScreen();

    expect(await screen.findByRole('heading', { level: 2, name: EN['confirm.titleResume'] })).toBeInTheDocument();
    expect(screen.getByText(EN['confirm.introResume'])).toBeInTheDocument();
    // The count is still being taken, and says so.
    expect(screen.getByText(EN['discovery.scanning'])).toBeInTheDocument();
    // Start does not wait for it, and nothing says that it does.
    expect(start()).toBeEnabled();
    expect(start()).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(EN['confirm.startWaits'])).toBeNull();
    expect(screen.queryByRole('heading', { name: EN['confirm.title'] })).toBeNull();

    fireEvent.click(start());
    await waitFor(() => expect(mappingApi.start).toHaveBeenCalledWith('m1'));
    await waitFor(() => expect(onStarted).toHaveBeenCalled());
  });

  it('counts as that by what it copied, where it has no time of a last pass', async () => {
    vi.mocked(mappingApi.get).mockResolvedValue(
      drive({
        domainStatus: [
          {
            domain: 'file',
            state: 'in_progress',
            itemsSynced: 412,
            itemsFailed: 0,
            bytesTransferred: 12_400_000,
            itemsRetrying: 0,
            itemsNeedingDecision: 0,
          },
        ],
      }),
    );
    renderScreen();

    expect(await screen.findByRole('heading', { level: 2, name: EN['confirm.titleResume'] })).toBeInTheDocument();
    expect(start()).toBeEnabled();
  });

  it('is asked no tick when its count lands with files a format leaves behind, and Start stays open', async () => {
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue(counted({ refusedNative: { document: 412 } }) as never);
    renderScreen();

    // The count says what stays behind, as it does before a first start.
    expect(await screen.findByText(EN['discovery.refusedNative.strong'])).toBeInTheDocument();
    // It was told so before its first start, and each file is on its Failures page by name.
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(start()).toBeEnabled();
  });
});

describe('a migration that never copied', () => {
  it('still waits for its count: the first start follows one', async () => {
    vi.mocked(mappingApi.get).mockResolvedValue(drive());
    renderScreen();

    expect(await screen.findByRole('heading', { level: 2, name: EN['confirm.title'] })).toBeInTheDocument();
    expect(screen.getByText(EN['confirm.intro'])).toBeInTheDocument();
    expect(start()).toBeDisabled();
    expect(screen.getByText(EN['confirm.startWaits'])).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: EN['confirm.titleResume'] })).toBeNull();
  });

  it('still waits for the tick, once its count names files a format leaves behind', async () => {
    vi.mocked(mappingApi.get).mockResolvedValue(drive());
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue(counted({ refusedNative: { document: 412 } }) as never);
    renderScreen();

    const tick = await screen.findByRole('checkbox');
    expect(start()).toBeDisabled();
    fireEvent.click(tick);
    expect(start()).toBeEnabled();
  });
});

describe('before the migration has answered', () => {
  it('says neither heading, and Start waits', async () => {
    vi.mocked(mappingApi.get).mockReturnValue(new Promise<never>(() => {}));
    renderScreen();

    await waitFor(() => expect(mappingApi.discover).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(start()).toBeDisabled();
  });
});
