// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FULL MAILBOX WITH 0 B TO COPY (workplan 0171 T14; the owner, 2027-01-02:
 * *"seems a bit empty, why not show size?"*).
 *
 * The last screen before a start, for a Microsoft account on its way to
 * Cirrux. Microsoft's listing of mail gives no size. So every size was a dash,
 * and under the table it said *there is 0 B to copy*. The table and the line
 * have their own tests. This one holds that each screen with a Start gives the
 * line the count it stands under: *Review and start*, the last step of *Start a
 * migration*, and the appliance's own page. One that did not would say nothing
 * of what has no size, and nothing would fail.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { DiscoveryRecord } from '@openmig/shared';

const counted: DiscoveryRecord[] = [
  { domain: 'email', collections: 24, items: 18_734, discoveredAt: '2027-01-02T09:05:00Z' },
  { domain: 'calendar', collections: 2, items: 412, discoveredAt: '2027-01-02T09:05:00Z' },
];

vi.mock('../services/mapping-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/mapping-service.ts')>()),
  mappingApi: { discover: vi.fn(), getDiscovery: vi.fn(), get: vi.fn(), start: vi.fn() },
  scopeManifestApi: { get: vi.fn().mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] }) },
}));
vi.mock('../services/operating-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/operating-service.ts')>()),
  // Cirrux keeps what is free to itself, and the need is the sum of the sizes there are: none.
  fetchDestinationSpace: vi.fn().mockResolvedValue([
    { pool: 'c', destination: 'Cirrux', dataTypes: ['email'], needBytes: 0, capacity: { known: false, why: 'not_offered' } },
  ]),
  fetchStatus: vi.fn().mockResolvedValue({ status: 'ok', mappings: [{ mappingId: 'm1', migrationStatus: 'paused', domains: [] }] }),
  fetchAllDiscovery: vi.fn(),
  fetchScopeManifest: vi.fn().mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] }),
  fetchSharedAddresses: vi.fn().mockResolvedValue({ addresses: [] }),
}));
vi.mock('../services/address-change-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/address-change-service.ts')>()),
  fetchAddressChanges: vi.fn(async () => ({ rows: [], door: 'page', file: null })),
}));
vi.mock('../services/platform-service', () => ({ fetchPlatformPause: vi.fn().mockResolvedValue({ held: false }) }));

import { ConfirmMigration } from '../components/ConfirmMigration.tsx';
import { fetchAllDiscovery } from '../services/operating-service.ts';
import { mappingApi } from '../services/mapping-service.ts';
import Confirm from './Confirm.tsx';
import { CheckStep } from './StartMigration.tsx';

const nothing = () => {};

beforeEach(() => {
  vi.mocked(mappingApi.discover).mockResolvedValue({} as never);
  vi.mocked(mappingApi.get).mockResolvedValue({
    id: 'm1', tenantId: 't1', name: 'Anna', sourceType: 'microsoft', targetType: 'cirrux', status: 'paused', mode: 'mirror',
    syncConfig: { domains: ['email', 'calendar'] }, sourceConfig: {}, targetConfig: {}, domainStatus: [],
    createdAt: '2027-01-02T09:00:00Z', updatedAt: '2027-01-02T09:00:00Z',
  } as never);
  vi.mocked(mappingApi.getDiscovery).mockResolvedValue({ mappingId: 'm1', discovered: true, domains: counted } as never);
  vi.mocked(fetchAllDiscovery).mockResolvedValue({ m1: counted });
});

const SCREENS: ReadonlyArray<readonly [string, () => ReactElement]> = [
  ['Review and start', () => <ConfirmMigration mappingId="m1" onStarted={nothing} />],
  [
    'the last step of Start a migration',
    () => (
      <CheckStep
        planned={[
          {
            provider: 'microsoft', sourceCard: 'microsoft', sourceConnectionId: 'c-old', sourceUsername: 'anna@example.org',
            targetCard: 'cirrux', targetConnectionId: 'c-new', types: ['email', 'calendar'],
          },
        ]}
        made={{ personId: undefined, migrations: { 'c-old→c-new': { id: 'm1' } } }}
        titles={{ 'c-old→c-new': 'Anna to Cirrux' }}
        onStarted={nothing}
      />
    ),
  ],
  ["the appliance's own page", () => <Confirm />],
];

describe('a Microsoft account whose mail has no size', () => {
  it.each(SCREENS)('%s: no empty column, where to look, what has no size, and never 0 B', async (_which, draw) => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>{draw()}</MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Your old account gives no size for this: Email.')).toBeInTheDocument();
    expect(screen.getByText('Cirrux does not tell us its free space.')).toBeInTheDocument();
    expect(screen.getByText('Check it at Cirrux before you start.')).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Type', 'Collections', 'Items']);
    expect(document.body.textContent).toContain('18,734');
    expect(document.body.textContent).not.toMatch(/\b0 B\b/);
  });
});
