// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A START THAT SAYS WHAT IT DOES (workplan 0189 T3, F12), on *Review and
 * start*: the block stands above the button, and the press lands on a page
 * that says it worked. The block's own words and the landing page's are held
 * by `WhatStartDoes.unit.test.tsx` and `JustStarted.unit.test.tsx`; this holds
 * that the screen draws the one and hands over to the other. The check step of
 * *Start a migration* is walked by the browser suite.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';

vi.mock('../services/mapping-service', () => ({
  mappingApi: { discover: vi.fn(), getDiscovery: vi.fn(), start: vi.fn(), get: vi.fn() },
  scopeManifestApi: {
    get: vi.fn().mockResolvedValue({ version: 'v1', migrates: [], partial: [], doesNotMigrate: [] }),
  },
}));
vi.mock('../services/platform-service', () => ({
  fetchPlatformPause: vi.fn().mockResolvedValue({ held: false }),
}));

import ConfirmMapping from './ConfirmMapping.tsx';
import { JustStarted } from '../components/JustStarted.tsx';
import { mappingApi, type Mapping } from '../services/mapping-service.ts';

const migration = (domains: Mapping['syncConfig']['domains']): Mapping => ({
  id: 'm1',
  tenantId: 't1',
  name: 'Anna mail',
  sourceType: 'gmail',
  targetType: 'soverin',
  sourceConfig: {},
  targetConfig: {},
  syncConfig: { domains },
  status: 'paused',
  mode: 'mirror',
  domainStatus: [],
  createdAt: '2026-12-20T00:00:00Z',
  updatedAt: '2026-12-20T00:00:00Z',
});
const counted = (...domains: string[]) => ({
  mappingId: 'm1',
  discovered: true,
  domains: domains.map((domain) => ({ domain, collections: 3, items: 1_200, discoveredAt: new Date().toISOString() })),
});

const draw = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/mappings/m1/confirm']}>
        <Routes>
          <Route path="/mappings/:mappingId/confirm" element={<ConfirmMapping />} />
          <Route
            path="/mappings"
            element={
              <>
                <h1>Migrations</h1>
                <JustStarted />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.mocked(mappingApi.discover).mockReset().mockResolvedValue({} as never);
  vi.mocked(mappingApi.start).mockReset().mockResolvedValue({ id: 'm1', status: 'active' } as never);
});

describe('Review and start says what a start does', () => {
  it('above the button: what is copied, the old account, the mail, and the pause', async () => {
    vi.mocked(mappingApi.get).mockResolvedValue(migration(['email']));
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue(counted('email') as never);

    draw();

    const block = await screen.findByRole('region', { name: 'What happens when you start' });
    expect(block.textContent).toContain('Nothing is deleted in the old account, and it keeps working until you close it yourself.');
    expect(block.textContent).toContain('New mail keeps arriving there.');
    expect(block.textContent).toContain('You can pause whenever you like.');
    const start = screen.getByRole('button', { name: 'Start migration' });
    expect(block.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING, 'the block stands under the button').toBeTruthy();
  });

  it('says nothing of mail for a migration of files alone', async () => {
    vi.mocked(mappingApi.get).mockResolvedValue(migration(['file']));
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue(counted('file') as never);

    draw();

    const block = await screen.findByRole('region', { name: 'What happens when you start' });
    await waitFor(() => expect(block.textContent).not.toContain('New mail keeps arriving there.'));
  });

  it('and the press lands on a page that says it started', async () => {
    vi.mocked(mappingApi.get).mockResolvedValue(migration(['email']));
    vi.mocked(mappingApi.getDiscovery).mockResolvedValue(counted('email') as never);

    draw();

    const start = await screen.findByRole('button', { name: 'Start migration' });
    await waitFor(() => expect(start).toBeEnabled());
    fireEvent.click(start);

    expect(await screen.findByRole('heading', { name: 'Migrations' })).toBeInTheDocument();
    expect(screen.getByRole('status').textContent).toBe(
      'Started. Copying begins by itself, usually within a few minutes. This page keeps itself up to date.',
    );
  });
});
