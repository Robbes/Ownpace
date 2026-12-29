// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PERSON'S REPORT (workplan 0154 T5): each of their migrations in the
 * section a migration's own report draws, each with its own download and its
 * own page. One report that could not be read says so in its section, and the
 * others still stand; a person nobody holds is said as that (hard rule 9).
 */
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '../i18n/index.tsx';
import { lifecycleCounts, type Person } from '@openmig/shared';
import type { ReadReport } from '../services/report-service.ts';

const { fetchReportMock, fetchVerifyReportMock, fetchPeopleMock } = vi.hoisted(() => ({
  fetchReportMock: vi.fn(),
  fetchVerifyReportMock: vi.fn(),
  fetchPeopleMock: vi.fn(),
}));
vi.mock('../services/report-service', () => ({ fetchReport: fetchReportMock }));
vi.mock('../services/operating-service', () => ({
  fetchVerifyReport: fetchVerifyReportMock,
  fetchPeople: fetchPeopleMock,
  fetchCompletionReport: vi.fn(),
}));

import PersonReport from './PersonReport.tsx';

const report = (mappingId: string, name: string): ReadReport => ({
  mappingId,
  name,
  sourceType: 'gmail',
  targetType: 'soverin',
  lifecycle: 'active',
  generatedAt: '2026-10-03T21:00:00.000Z',
  domains: [{ domain: 'email', state: 'completed', itemsSynced: 12, itemsFailed: 0, bytesTransferred: 0, itemsFound: 12 }],
  queues: { movesOpen: 0, movesAcknowledged: 0, relocationsOpen: 0, deletionsOpen: 0, deletionsAcknowledged: 0, failuresNeedingDecision: 0 },
  verdict: 'complete',
});

const ANNA: Person = {
  id: 'p-anna',
  implicit: false,
  displayName: 'Anna Jansen',
  email: null,
  createdAt: '2026-09-28T10:00:00.000Z',
  you: false,
  migrations: [
    { id: 'm-mail', status: 'active' },
    { id: 'm-files', status: 'active' },
  ],
  counts: lifecycleCounts([
    { id: 'm-mail', status: 'active' },
    { id: 'm-files', status: 'active' },
  ]),
};

const renderAt = (path = '/people/p-anna/report') =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/people/:personId/report" element={<PersonReport />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );

afterEach(() => {
  window.localStorage.removeItem('ownpace.locale');
});

beforeEach(() => {
  vi.resetAllMocks();
  fetchPeopleMock.mockResolvedValue({ people: [ANNA], unassigned: [] });
  fetchVerifyReportMock.mockResolvedValue({ state: 'never-run' });
  fetchReportMock.mockImplementation(async (id: string) =>
    id === 'm-mail'
      ? { report: report('m-mail', 'Anna — Gmail to Soverin'), markdown: '' }
      : Promise.reject(new Error('the files report could not be assembled')),
  );
});

describe('a person’s report', () => {
  it('draws each migration in its own section, each linking its own page, and back to the person', async () => {
    renderAt();
    expect(await screen.findByRole('heading', { level: 1, name: 'Report: Anna Jansen' })).toBeInTheDocument();
    const mail = await screen.findByRole('link', { name: 'Anna — Gmail to Soverin' });
    expect(mail).toHaveAttribute('href', '/mappings/m-mail/report');
    expect(
      screen.getByText('The copy is done. Arrived: 12. Nothing failed, and nothing waits on a decision.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Anna Jansen' })).toHaveAttribute('href', '/people/p-anna');
    expect(screen.getAllByRole('button', { name: 'Download the report' })).toHaveLength(2);
  });

  it('says one report could not be read in its own section, and the other still stands', async () => {
    renderAt();
    const failed = await screen.findByText(/the files report could not be assembled/);
    const section = failed.closest('section') as HTMLElement;
    expect(within(section).getByText(/Could not read this report\./)).toBeInTheDocument();
    expect(await screen.findByText('Not run yet')).toBeInTheDocument();
  });

  /**
   * The page is in the reader's language and each file is in English. It was
   * said beside every download, once per migration: two of them, two times.
   * The owner, 2026-12-29: once, at the top of a person's report.
   */
  describe('that the files are in English', () => {
    it('is said once in Dutch, at the top, before the first download, and beside none', async () => {
      window.localStorage.setItem('ownpace.locale', 'nl');
      renderAt();
      const downloads = await screen.findAllByRole('button', { name: 'Download het rapport' });
      expect(downloads).toHaveLength(2);
      const said = screen.getAllByText('Wat u downloadt, is in het Engels.');
      expect(said).toHaveLength(1);
      // Under the title, before the first migration's own download.
      const title = screen.getByRole('heading', { level: 1 });
      expect(title.compareDocumentPosition(said[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(said[0]!.compareDocumentPosition(downloads[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.queryByText('Het bestand is in het Engels.')).not.toBeInTheDocument();
      // It is about the downloads, which paper does not have.
      expect(said[0]!.closest('[data-not-on-paper]')).not.toBeNull();
    });

    it('is not said in English, for whom it is no news', async () => {
      renderAt();
      await screen.findAllByRole('button', { name: 'Download the report' });
      expect(screen.queryByText(/in English/)).not.toBeInTheDocument();
    });

    it('nor of a person with nothing to download', async () => {
      window.localStorage.setItem('ownpace.locale', 'nl');
      fetchPeopleMock.mockResolvedValue({
        people: [{ ...ANNA, migrations: [], counts: lifecycleCounts([]) }],
        unassigned: [],
      });
      renderAt();
      await screen.findByRole('heading', { level: 1 });
      expect(screen.queryByText(/in het Engels/)).not.toBeInTheDocument();
    });
  });

  it('says there is no such person, rather than a report of nothing', async () => {
    renderAt('/people/p-nobody/report');
    expect(await screen.findByText('There is no such person here.')).toBeInTheDocument();
    expect(fetchReportMock).not.toHaveBeenCalled();
  });
});

/**
 * ONE HEADING ON EVERY STATE (the UX sweep's follow-ups). The frame's bar is a
 * line of text on this page, because the page draws its own `<h1>` (`Layout`'s
 * OWN_H1_PREFIXES); while it loaded, when the people could not be read and for
 * an address that names nobody, it drew none. Each state draws exactly one.
 */
// PRINTED, OR SAVED AS A PDF (workplan 0189 T16, finding F23): every
// migration's report of one person on paper, in one go.
describe('a person’s report on paper', () => {
  it('offers the press, prints the reports alone while the page is open, and keeps its own presses off the paper', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    try {
      const page = renderAt();
      const press = await screen.findByRole('button', { name: 'Print or save as PDF' });
      press.click();
      expect(print).toHaveBeenCalledTimes(1);
      expect(document.body.classList.contains('printing-report')).toBe(true);
      expect(document.querySelector('[data-report-page]')).not.toBeNull();

      const offPaper = (el: Element) => el.closest('[data-not-on-paper]') !== null;
      expect(offPaper(press)).toBe(true);
      expect(offPaper(screen.getByRole('link', { name: '← Anna Jansen' }))).toBe(true);
      for (const download of screen.getAllByRole('button', { name: 'Download the report' })) expect(offPaper(download)).toBe(true);
      // The person's name and each report are for the paper.
      expect(offPaper(screen.getByRole('heading', { level: 1 }))).toBe(false);
      expect(offPaper(await screen.findByRole('heading', { level: 2, name: 'Anna — Gmail to Soverin' }))).toBe(false);

      page.unmount();
      expect(document.body.classList.contains('printing-report')).toBe(false);
    } finally {
      print.mockRestore();
    }
  });
});

describe('one heading on every state', () => {
  const h1s = () => screen.queryAllByRole('heading', { level: 1 }).map((h) => h.textContent);

  it('while it loads: Report, over the spinner', async () => {
    fetchPeopleMock.mockReturnValue(new Promise(() => {}));
    renderAt();
    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    expect(h1s()).toEqual(['Report']);
  });

  it('when the people could not be read: Report, over what went wrong', async () => {
    fetchPeopleMock.mockRejectedValue(new Error('the people read failed'));
    renderAt();
    expect(await screen.findByText('Could not load this person.')).toBeInTheDocument();
    expect(h1s()).toEqual(['Report']);
  });

  it('for an address that names nobody: Report, over the sentence', async () => {
    renderAt('/people/p-nobody/report');
    expect(await screen.findByText('There is no such person here.')).toBeInTheDocument();
    expect(h1s()).toEqual(['Report']);
  });

  it('for a person: theirs, and only that', async () => {
    renderAt();
    expect(await screen.findByRole('heading', { level: 1, name: 'Report: Anna Jansen' })).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
  });
});
