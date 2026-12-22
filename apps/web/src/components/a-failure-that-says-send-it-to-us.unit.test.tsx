// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FAILURE THAT SAYS "SEND IT TO US" (workplan 0130 T3; the owner's D2: *"The
 * 'send it to us' failure line would then link to it."*).
 *
 * The `unknown` remedy ends *"send it to us and we will look"*, and until this
 * it did not say how. Now it links to the report form with the page, the
 * category and, where the screen has one, the failure's reference, and the
 * form states all three before anything is sent. This file holds:
 *
 *  - the link, on the progress strip, carrying the strip's reference;
 *  - following it fills the form in;
 *  - a failed item's line (no reference) links with its category only;
 *  - a fault of ours links the same way, since its remedy ends *"if it stays,
 *    send it to us with the reference"* (workplan 0182 T10, 2026-12-02), and a
 *    failed item's row on the Failures page with the reference its sentence
 *    carries;
 *  - no link for a failure somebody can act on themselves, when the service
 *    takes no reports, or on the appliance, which has no form.
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FAILURE_CATEGORIES, faultOnOurSide } from '@openmig/shared';
import { useAuthStore } from '../stores/auth-store.ts';
import { STRINGS } from '../i18n/strings.ts';
import LiveProgress, { type LiveProgressRow } from './LiveProgress.tsx';
import { SendItToUs } from './SendItToUs.tsx';
import ReportProblem from '../pages/ReportProblem.tsx';
import Failures from '../pages/Failures.tsx';

const EN = STRINGS.en;
const getMock = vi.fn();
vi.mock('../services/api.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api.ts')>();
  return { ...actual, default: { get: (...args: unknown[]) => getMock(...args), post: vi.fn() } };
});
// The Failures page's queue, read through its own client.
const fetchFailuresMock = vi.hoisted(() => vi.fn());
vi.mock('../services/operating-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/operating-service.ts')>()),
  fetchFailures: fetchFailuresMock,
}));
const edition = vi.hoisted(() => ({ selfhost: false }));
vi.mock('../services/edition.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/edition.ts')>()),
  isSelfHost: () => edition.selfhost,
}));

const FAILED: LiveProgressRow = {
  domain: 'contact',
  state: 'failed',
  itemsSynced: 12,
  itemsFailed: 0,
  itemsRetrying: 0,
  lastError: 'PUT failed with status 502',
  lastErrorCategory: 'unknown',
  lastErrorReference: '0a1b2c3d',
};

const at = (path: string, element: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/mappings/:id" element={element} />
          <Route path="/report" element={<ReportProblem />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  edition.selfhost = false;
  getMock.mockReset();
  getMock.mockResolvedValue({ data: { available: true } });
  useAuthStore.setState({
    isAuthenticated: true,
    user: { id: 'u1', email: 'someone@example.invalid', name: 'Someone', role: 'owner' },
  });
});

describe('the progress strip', () => {
  it('links an unknown failure to the form, with the page, the category and its reference', async () => {
    at('/mappings/acme', <LiveProgress domains={[FAILED]} />);

    const link = await screen.findByRole('link', { name: EN['failure.sendItToUs'] });
    // And its data type (0130 T6, Part B); no side, since the pass named none.
    expect(link).toHaveAttribute(
      'href',
      '/report?from=%2Fmappings%2Facme&category=unknown&reference=0a1b2c3d&dataType=contact',
    );
  });

  it('fills the form in when followed', async () => {
    at('/mappings/acme', <LiveProgress domains={[FAILED]} />);

    await userEvent.click(await screen.findByRole('link', { name: EN['failure.sendItToUs'] }));

    expect(
      await screen.findByText(EN['report.reference'].replace('{reference}', '0a1b2c3d')),
    ).toBeInTheDocument();
    expect(screen.getByText(EN['report.category'].replace('{category}', 'unknown'))).toBeInTheDocument();
    expect(screen.getByText(EN['report.page'].replace('{page}', '/mappings/acme'))).toBeInTheDocument();
  });

  /**
   * A FAULT OF OURS (workplan 0182 T10; the owner's words of 2026-12-02). Its
   * remedy ends *"if it stays, send it to us with the reference"*, so the
   * strip links the form with the reference, as it does for `unknown`.
   */
  it('links a fault of ours to the form, with its reference, as its remedy says', async () => {
    at('/mappings/acme', <LiveProgress domains={[{ ...FAILED, lastErrorCategory: 'fault_on_our_side' }]} />);

    expect(await screen.findByRole('link', { name: EN['failure.sendItToUs'] })).toHaveAttribute(
      'href',
      '/report?from=%2Fmappings%2Facme&category=fault_on_our_side&reference=0a1b2c3d&dataType=contact',
    );
  });

  it('offers nothing for a failure the person can act on themselves', async () => {
    at('/mappings/acme', <LiveProgress domains={[{ ...FAILED, lastErrorCategory: 'auth_expired' }]} />);

    await screen.findByText(EN['failure.authExpired']);
    expect(screen.queryByRole('link', { name: EN['failure.sendItToUs'] })).toBeNull();
  });
});

describe("a failed item's line", () => {
  it('offers the form for unknown and a fault of ours alone: each of the others has its own way out', async () => {
    // The item, group and Connections lines pass whatever category they have,
    // so the component is the only thing standing between a customer with an
    // expired connection and a form they do not need. Every category is
    // drawn, so the check below runs once the service has answered, and not
    // before a link could have appeared. A fault of ours joined `unknown` on
    // 2026-12-02 (workplan 0182 T10): the fault is ours to put right, and its
    // remedy asks to be told if it stays.
    at(
      '/mappings/acme',
      <>
        {FAILURE_CATEGORIES.map((category) => (
          <SendItToUs key={category} category={category} />
        ))}
      </>,
    );

    const links = await screen.findAllByRole('link', { name: EN['failure.sendItToUs'] });
    expect(links.map((link) => new URLSearchParams(link.getAttribute('href')!.split('?')[1]).get('category'))).toEqual([
      'fault_on_our_side',
      'unknown',
    ]);
  });

  it('links with its category, and no reference it does not have', async () => {
    at('/mappings/acme', <SendItToUs category="unknown" />);

    expect(await screen.findByRole('link', { name: EN['failure.sendItToUs'] })).toHaveAttribute(
      'href',
      '/report?from=%2Fmappings%2Facme&category=unknown',
    );
  });
});

/**
 * A FAULT OF OURS ON THE FAILURES PAGE (workplan 0182 T10; the owner's "3 and
 * 4: yes", 2026-12-02). An item our own database failed on keeps the sentence
 * every fault on our side is said in, with the reference its error is logged
 * under, which the row shows as its technical message. Its remedy asks the
 * reader to send it to us with the reference, so the link carries it.
 */
describe("a failed item's row on the Failures page", () => {
  it('links a fault of ours with the reference its sentence carries', async () => {
    const kept = faultOnOurSide('copying this item', '0a1b2c3d');
    fetchFailuresMock.mockResolvedValue({
      acme: {
        migrationStatus: 'active',
        needsDecision: [
          { naturalKeyHash: 'h-1', domain: 'contact', attempts: 1, needsDecision: true, category: 'fault_on_our_side', lastError: kept },
        ],
        retrying: [],
        howToResolve: { retry: 'Try it again.', accept: 'Migrate without it.', doNothing: 'It stays here.' },
      },
    });
    at('/mappings/acme', <Failures />);

    expect(await screen.findByRole('link', { name: EN['failure.sendItToUs'] })).toHaveAttribute(
      'href',
      '/report?from=%2Fmappings%2Facme&category=fault_on_our_side&reference=0a1b2c3d&dataType=contact',
    );
    expect(screen.getByText(kept)).toBeInTheDocument();
  });
});

describe('where a report could not reach anybody', () => {
  it('offers nothing when the service takes no reports', async () => {
    getMock.mockResolvedValue({ data: { available: false } });
    at('/mappings/acme', <LiveProgress domains={[FAILED]} />);

    await waitFor(() => expect(getMock).toHaveBeenCalled());
    expect(screen.queryByRole('link', { name: EN['failure.sendItToUs'] })).toBeNull();
  });

  it('offers nothing on the appliance, which has no form', async () => {
    edition.selfhost = true;
    at('/mappings/acme', <LiveProgress domains={[FAILED]} />);

    await screen.findByText(EN['failure.unknown']);
    expect(screen.queryByRole('link', { name: EN['failure.sendItToUs'] })).toBeNull();
    expect(getMock).not.toHaveBeenCalled();
  });
});
