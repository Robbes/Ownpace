// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LINE THAT SAYS ALL OF THEM, ON A PERSON'S OWN PAGE (workplan 0189 T18,
 * small finding e; the owner, 2026-12-29: *"Alle 412 gekopieerd" once a first
 * full pass is in*).
 *
 * A relative read *412 van ~412* under *Wordt bijgehouden*: about, beside two
 * equal numbers, of a copy that is complete. The rule is
 * `progress-totals.ts`'s (`allCopied`), held there and in `stage-line`'s
 * tests. This holds what the person reads, from their page's own rows: those
 * carry what failed, is tried again or waits, so the page needs nobody else's
 * count to say *all*.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';

const { readMock } = vi.hoisted(() => ({ readMock: vi.fn() }));

vi.mock('../services/link-report-service.ts', () => ({
  linkReportApi: { available: vi.fn(async () => false), send: vi.fn() },
}));
vi.mock('../services/view-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/view-service.ts')>()),
  viewApi: { read: readMock, withdraw: vi.fn(), withdrawAccount: vi.fn(), withdrawDestination: vi.fn() },
}));
vi.mock('../services/api.ts', () => ({ default: {}, serverMessage: () => 'a server sentence' }));

import View from './View.tsx';

const IN_A_MONTH = new Date(Date.now() + 30 * 86_400_000).toISOString();
const TWO_MINUTES_AGO = new Date(Date.now() - 120_000).toISOString();

const row = (over: Record<string, unknown> = {}) => ({
  domain: 'email' as const,
  state: 'completed' as const,
  itemsSynced: 412,
  itemsFailed: 0,
  bytesTransferred: 91_000_000,
  itemsRetrying: 0,
  itemsNeedingDecision: 0,
  itemsFound: 412,
  lastSyncedAt: TWO_MINUTES_AGO,
  stage: 'kept_in_step',
  ...over,
});

const person = (rows: ReadonlyArray<Record<string, unknown>>) => ({
  kind: 'person' as const,
  organisation: 'Example family',
  expiresAt: IN_A_MONTH,
  accounts: [{ ref: 'acct-1', grant: { state: 'granted' as const } }],
  migrations: [{ from: 'gmail', to: 'soverin', state: 'active' as const, started: true, domains: rows, account: 'acct-1' }],
  destinations: [],
});

function renderPage(locale: 'en' | 'nl') {
  window.localStorage.setItem('ownpace.locale', locale);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <MemoryRouter initialEntries={['/view/p.abc.def']}>
          <Routes>
            <Route path="/view/:link" element={<View />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

/** The line under a data type's stage. */
const lineOf = async (domain: string): Promise<string> => {
  await screen.findByText(/^(This page works until|Deze pagina werkt tot) /);
  const item = document.querySelector<HTMLElement>(`li[data-domain="${domain}"]`)!;
  return (item.querySelector('p')?.textContent ?? '').trim();
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('a data type whose copies are all of it, on a person’s own page', () => {
  it('says all of them in Dutch, with no about', async () => {
    readMock.mockResolvedValue(person([row()]));
    renderPage('nl');
    const line = await lineOf('email');
    expect(line).toMatch(/^Alle 412 gekopieerd( · |$)/);
    expect(line).not.toContain('~');
  });

  it('and in English, and one as one', async () => {
    readMock.mockResolvedValue(person([row(), row({ domain: 'calendar', itemsSynced: 1, itemsFound: 1 })]));
    renderPage('en');
    expect(await lineOf('email')).toMatch(/^All 412 copied( · |$)/);
    expect(await lineOf('calendar')).toMatch(/^1 copied( · |$)/);
  });

  it.each([
    ['one failed', { itemsFailed: 1 }],
    ['one is tried again', { itemsRetrying: 1 }],
    ['one waits for a decision', { itemsNeedingDecision: 1 }],
    ['one is still missing', { itemsSynced: 411 }],
  ])('keeps its two numbers while %s', async (_what, over) => {
    readMock.mockResolvedValue(person([row(over)]));
    renderPage('en');
    expect(await lineOf('email')).toMatch(/^41[12] of ~412/);
  });

  it('and while the first copy still runs', async () => {
    readMock.mockResolvedValue(person([row({ state: 'in_progress', stage: 'copying', lastSyncedAt: undefined })]));
    renderPage('en');
    expect(await lineOf('email')).toMatch(/^412 of ~412/);
  });
});
