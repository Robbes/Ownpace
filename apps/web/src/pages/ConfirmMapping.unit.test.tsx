// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The confirm/green-light screen at a real URL (0037 T2).
 *
 * What this pins: the route param reaches ConfirmMigration as its mappingId,
 * and starting navigates back to the list. The screen's own behaviour
 * (discovery kick-off, counts, the explicit start) lives in
 * ConfirmMigration.unit.test.tsx — here the component is a marker, because
 * the thing under test is that a PAUSED mapping's green light now survives a
 * refresh: create → refresh → this URL still renders the confirm screen.
 *
 * And a migration started from a person's card whose add to that person was
 * refused: the page says so in the server's words (0153 T3, hard rule 9).
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi } from 'vitest';
import ConfirmMapping from './ConfirmMapping.tsx';

vi.mock('../components/ConfirmMigration', () => ({
  ConfirmMigration: ({ mappingId, onStarted }: { mappingId: string; onStarted: () => void }) => (
    <div>
      <span>confirm-screen-for:{mappingId}</span>
      <button onClick={onStarted}>fake-start</button>
    </div>
  ),
}));

const startOver = vi.hoisted(() => ({ says: { offered: { ok: false, why: 'nothing_copied' } } as object }));
vi.mock('../services/operating-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/operating-service.ts')>()),
  fetchStartOver: async () => startOver.says,
}));

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/mappings/:mappingId/confirm" element={<ConfirmMapping />} />
          <Route path="/mappings" element={<div>mappings-list</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('ConfirmMapping — the green light has an address', () => {
  it('renders ConfirmMigration for the mapping in the URL (a paused mapping is startable after refresh)', () => {
    renderAt('/mappings/paused-one/confirm');

    expect(screen.getByText('confirm-screen-for:paused-one')).toBeInTheDocument();
  });

  it('has nothing to start while the migration is starting over, and says where that is (workplan 0190 T7)', async () => {
    startOver.says = { offered: { ok: true, kinds: ['email'] }, startOver: { state: 'removing', orderedAt: '2027-01-02T10:00:00.000Z', kinds: ['email'] } };
    renderAt('/mappings/paused-one/confirm');

    expect(await screen.findByText('This migration is starting over, so it copies nothing now.')).toBeInTheDocument();
    expect(screen.queryByText('fake-start')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See how far it is' })).toHaveAttribute('href', '/mappings/paused-one#start-over');
  });

  it('returns to the list once the migration is started', () => {
    renderAt('/mappings/paused-one/confirm');

    fireEvent.click(screen.getByText('fake-start'));
    expect(screen.getByText('mappings-list')).toBeInTheDocument();
  });
});
